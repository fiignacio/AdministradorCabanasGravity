import {
  getSafeErrorMessage,
  icalFeedInputSchema,
  validateWithSchema
} from '@cabanas/shared';

const MISSING_TABLE_CODES = new Set(['42P01', 'PGRST205']);

/**
 * Generates a cryptographically strong 64-character hex token in the browser.
 *
 * @returns {string} Random hex token suitable for private iCal export URLs.
 */
const generateSecureHexToken = () => {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

/**
 * Builds the public HTTPS `.ics` export URL for a specific cabin hosted on Supabase Edge Functions.
 *
 * @param {string} supabaseUrl - Base Supabase project URL.
 * @param {string} cabinId - Cabin identifier.
 * @param {string} exportToken - Private per-cabin token from `cabin_ical_settings`.
 * @param {string} [excludeSource=''] - Optional OTA provider key to exclude (prevents echo loops).
 * @returns {string} Complete `.ics` export URL or empty string when parameters are incomplete.
 */
export const buildCabinExportUrl = (supabaseUrl, cabinId, exportToken, excludeSource = '') => {
  if (!supabaseUrl || !cabinId || !exportToken) return '';
  const cleanBase = String(supabaseUrl).replace(/\/+$/, '');
  const params = new URLSearchParams({
    cabinId: String(cabinId),
    token: String(exportToken)
  });
  if (excludeSource) {
    params.set('excludeSource', String(excludeSource));
  }
  return `${cleanBase}/functions/v1/ical-export?${params.toString()}`;
};

/**
 * Loads per-cabin export tokens and external iCal feed configurations from Supabase.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient | null} supabase - Active Supabase client.
 * @returns {Promise<{
 *   schemaPending: boolean,
 *   exportTokens: Record<string, string>,
 *   feeds: Array<object>
 * }>} Current iCal configuration state.
 * @throws {Error} When Supabase rejects the query for reasons other than missing tables.
 */
export const fetchIcalConfiguration = async (supabase) => {
  if (!supabase) {
    return { schemaPending: false, exportTokens: {}, feeds: [] };
  }

  const [tokensRes, feedsRes] = await Promise.all([
    supabase.from('cabin_ical_settings').select('cabin_id, export_token'),
    supabase.from('ical_feeds').select('*').order('created_at', { ascending: false })
  ]);

  if (
    MISSING_TABLE_CODES.has(tokensRes.error?.code) ||
    MISSING_TABLE_CODES.has(feedsRes.error?.code)
  ) {
    return { schemaPending: true, exportTokens: {}, feeds: [] };
  }

  if (tokensRes.error) {
    throw new Error(getSafeErrorMessage(tokensRes.error, 'No se pudieron cargar los enlaces iCal.'));
  }
  if (feedsRes.error) {
    throw new Error(getSafeErrorMessage(feedsRes.error, 'No se pudieron cargar los calendarios externos.'));
  }

  const exportTokens = {};
  for (const row of tokensRes.data || []) {
    exportTokens[row.cabin_id] = row.export_token;
  }

  return {
    schemaPending: false,
    exportTokens,
    feeds: feedsRes.data || []
  };
};

/**
 * Validates and registers a new external iCal feed (e.g., Expedia) for a cabin.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase - Active Supabase client.
 * @param {{ cabinId: string, provider: string, label: string, icalUrl: string }} input - Form payload.
 * @returns {Promise<object>} Newly created `ical_feeds` row.
 * @throws {Error} When validation fails or Supabase rejects the insert.
 */
export const createIcalFeed = async (supabase, input) => {
  const validation = validateWithSchema(icalFeedInputSchema, input);
  if (!validation.success) {
    throw new Error(validation.error);
  }
  if (!supabase) {
    throw new Error('Conecta Supabase primero para guardar calendarios externos.');
  }

  const { cabinId, provider, label, icalUrl } = validation.data;
  const { data, error } = await supabase
    .from('ical_feeds')
    .insert([
      {
        cabin_id: cabinId,
        provider,
        label,
        ical_url: icalUrl,
        is_active: true,
        last_sync_status: 'never'
      }
    ])
    .select()
    .single();

  if (error) {
    throw new Error(getSafeErrorMessage(error, 'No se pudo guardar el calendario externo.'));
  }

  return data;
};

/**
 * Toggles whether an external iCal feed is included in automatic sync runs.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase - Active Supabase client.
 * @param {string} feedId - Feed identifier.
 * @param {boolean} isActive - Next active status.
 * @returns {Promise<void>}
 * @throws {Error} When the update fails.
 */
export const updateIcalFeedActive = async (supabase, feedId, isActive) => {
  const { error } = await supabase
    .from('ical_feeds')
    .update({ is_active: Boolean(isActive), updated_at: new Date().toISOString() })
    .eq('id', feedId);

  if (error) {
    throw new Error(getSafeErrorMessage(error, 'No se pudo actualizar el estado del calendario.'));
  }
};

/**
 * Permanently removes an external iCal feed configuration.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase - Active Supabase client.
 * @param {string} feedId - Feed identifier.
 * @returns {Promise<void>}
 * @throws {Error} When the deletion fails.
 */
export const deleteIcalFeed = async (supabase, feedId) => {
  const { error } = await supabase.from('ical_feeds').delete().eq('id', feedId);
  if (error) {
    throw new Error(getSafeErrorMessage(error, 'No se pudo eliminar el calendario externo.'));
  }
};

/**
 * Rotates the private export token for a cabin, immediately invalidating old `.ics` links.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase - Active Supabase client.
 * @param {string} cabinId - Cabin identifier.
 * @returns {Promise<string>} Newly generated export token.
 * @throws {Error} When the upsert fails.
 */
export const regenerateCabinExportToken = async (supabase, cabinId) => {
  const nextToken = generateSecureHexToken();
  const { error } = await supabase
    .from('cabin_ical_settings')
    .upsert(
      [{ cabin_id: cabinId, export_token: nextToken, updated_at: new Date().toISOString() }],
      { onConflict: 'cabin_id' }
    );

  if (error) {
    throw new Error(getSafeErrorMessage(error, 'No se pudo regenerar el enlace de calendario.'));
  }

  return nextToken;
};

/**
 * Invokes the `ical-sync` Supabase Edge Function to synchronize one or all active feeds.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase - Active Supabase client.
 * @param {{ feedId?: string, cabinId?: string }} [options={}] - Optional sync filter.
 * @returns {Promise<{
 *   syncedFeeds: number,
 *   created: number,
 *   updated: number,
 *   cancelled: number,
 *   conflicts: number,
 *   results: Array<object>
 * }>} Sync execution summary.
 * @throws {Error} When invocation fails or Edge Function is not deployed.
 */
export const triggerIcalSync = async (supabase, options = {}) => {
  if (!supabase) {
    throw new Error('Conecta Supabase primero para ejecutar la sincronización.');
  }

  const { data, error } = await supabase.functions.invoke('ical-sync', {
    body: {
      ...(options.feedId ? { feedId: options.feedId } : {}),
      ...(options.cabinId ? { cabinId: options.cabinId } : {}),
      source: 'admin_manual'
    }
  });

  if (error) {
    const rawMsg = error.message || '';
    if (/not found|404|failed to send a request/i.test(rawMsg)) {
      throw new Error(
        'La Edge Function "ical-sync" aún no está desplegada en Supabase. Revisa las instrucciones en README.md.'
      );
    }
    throw new Error(getSafeErrorMessage(error, 'No se pudo completar la sincronización iCal.'));
  }

  return data;
};
