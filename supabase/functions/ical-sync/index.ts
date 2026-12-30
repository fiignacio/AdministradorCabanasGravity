import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@4';
import {
  buildCorsHeaders,
  formatExternalReservationName,
  parseIcalEvents,
  PROVIDER_LABELS,
  timingSafeEqual,
  validateIcalUrl,
  type IcalProvider
} from '../_shared/icalCore.ts';

const MAX_ICS_BYTES = 2 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 10_000;
const INACTIVE_STATUSES = new Set(['archived', 'cancelled', 'rejected']);

const requestBodySchema = z
  .object({
    feedId: z.string().trim().min(1).max(100).optional(),
    cabinId: z.string().trim().min(1).max(80).optional(),
    source: z.string().trim().max(40).optional()
  })
  .optional();

interface IcalFeedRow {
  id: string;
  cabin_id: string;
  provider: IcalProvider;
  label: string;
  ical_url: string;
  is_active: boolean;
}

interface ExistingReservationRow {
  id: string;
  cabinId: string;
  startDate: string;
  endDate: string;
  status: string | null;
  external_uid: string | null;
  external_feed_id: string | null;
}

interface FeedSyncSummary {
  feedId: string;
  label: string;
  provider: IcalProvider;
  status: 'ok' | 'error';
  created: number;
  updated: number;
  cancelled: number;
  conflicts: number;
  eventsCount: number;
  message: string;
}

const authorizeCaller = async (
  req: Request,
  supabase: SupabaseClient
): Promise<{ authorized: boolean; status: number; message: string }> => {
  const cronSecret = Deno.env.get('ICAL_CRON_SECRET') || '';
  const providedCronSecret = req.headers.get('x-cron-secret') || '';
  if (cronSecret && providedCronSecret && timingSafeEqual(cronSecret, providedCronSecret)) {
    return { authorized: true, status: 200, message: 'cron' };
  }

  const authHeader = req.headers.get('authorization') || '';
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  if (!bearerToken) {
    return { authorized: false, status: 401, message: 'Autenticación requerida.' };
  }

  const { data: userData, error: userError } = await supabase.auth.getUser(bearerToken);
  if (userError || !userData?.user) {
    return { authorized: false, status: 401, message: 'Sesión inválida o expirada.' };
  }

  const isRoleAdmin = userData.user.app_metadata?.role === 'admin';
  if (isRoleAdmin) {
    return { authorized: true, status: 200, message: 'admin-jwt' };
  }

  const { data: adminRow } = await supabase
    .from('admin_users')
    .select('user_id')
    .eq('user_id', userData.user.id)
    .maybeSingle();

  if (!adminRow) {
    return { authorized: false, status: 403, message: 'Permisos de administrador requeridos.' };
  }

  return { authorized: true, status: 200, message: 'admin-table' };
};

const fetchRemoteIcs = async (rawUrl: string): Promise<string> => {
  const urlCheck = validateIcalUrl(rawUrl);
  if (!urlCheck.valid) {
    throw new Error(urlCheck.error);
  }

  const response = await fetch(urlCheck.url, {
    method: 'GET',
    redirect: 'follow',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: {
      Accept: 'text/calendar, text/plain;q=0.9, */*;q=0.1',
      'User-Agent': 'CabanasManuara-iCalSync/1.0'
    }
  });

  if (!response.ok) {
    throw new Error(`El portal externo respondió con código HTTP ${response.status}.`);
  }

  const finalCheck = validateIcalUrl(response.url || urlCheck.url);
  if (!finalCheck.valid) {
    throw new Error('Redirección hacia una dirección no permitida.');
  }

  const rawText = await response.text();
  if (new TextEncoder().encode(rawText).length > MAX_ICS_BYTES) {
    throw new Error('El archivo de calendario excede el tamaño máximo permitido (2 MB).');
  }

  if (!rawText.includes('BEGIN:VCALENDAR')) {
    throw new Error('La respuesta recibida no corresponde a un calendario iCal (.ics) válido.');
  }

  return rawText;
};

const hasOverlap = (
  rows: ExistingReservationRow[],
  startDate: string,
  endDate: string,
  ignoreReservationId?: string
): boolean =>
  rows.some((row) => {
    if (ignoreReservationId && row.id === ignoreReservationId) return false;
    if (row.status && INACTIVE_STATUSES.has(row.status)) return false;
    return row.startDate < endDate && row.endDate > startDate;
  });

const recordAdminNotification = async (
  supabase: SupabaseClient,
  type: 'ical_sync' | 'ical_conflict',
  title: string,
  message: string,
  metadata: Record<string, unknown>
): Promise<void> => {
  await supabase.from('admin_notifications').insert([
    {
      id: `notif-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
      type,
      title,
      message,
      metadata,
      read: false
    }
  ]);
};

const syncSingleFeed = async (
  supabase: SupabaseClient,
  feed: IcalFeedRow,
  cabinName: string,
  todayIso: string
): Promise<FeedSyncSummary> => {
  const providerLabel = PROVIDER_LABELS[feed.provider] || 'Canal Externo';
  let created = 0;
  let updated = 0;
  let cancelled = 0;
  let conflicts = 0;

  try {
    const rawIcs = await fetchRemoteIcs(feed.ical_url);
    const remoteEvents = parseIcalEvents(rawIcs, todayIso);

    const { data: cabinReservations, error: fetchResError } = await supabase
      .from('reservations')
      .select('id, cabinId, startDate, endDate, status, external_uid, external_feed_id')
      .eq('cabinId', feed.cabin_id);

    if (fetchResError) {
      throw new Error('No se pudieron leer las reservas locales de la cabaña.');
    }

    const activeRows = (cabinReservations || []) as ExistingReservationRow[];
    const seenUids = new Set<string>();

    for (const ev of remoteEvents) {
      seenUids.add(ev.uid);
      const existing = activeRows.find(
        (row) => row.external_feed_id === feed.id && row.external_uid === ev.uid
      );

      if (existing) {
        const datesChanged = existing.startDate !== ev.startDate || existing.endDate !== ev.endDate;
        const wasCancelled = existing.status === 'cancelled';
        if (datesChanged || wasCancelled) {
          if (hasOverlap(activeRows, ev.startDate, ev.endDate, existing.id)) {
            conflicts += 1;
            continue;
          }
          const { error: updErr } = await supabase
            .from('reservations')
            .update({ startDate: ev.startDate, endDate: ev.endDate, status: 'confirmed' })
            .eq('id', existing.id);
          if (!updErr) {
            existing.startDate = ev.startDate;
            existing.endDate = ev.endDate;
            existing.status = 'confirmed';
            updated += 1;
          }
        }
        continue;
      }

      if (hasOverlap(activeRows, ev.startDate, ev.endDate)) {
        conflicts += 1;
        await recordAdminNotification(
          supabase,
          'ical_conflict',
          `Conflicto de fechas desde ${providerLabel}`,
          `${cabinName}: evento de ${providerLabel} (${ev.startDate} al ${ev.endDate}) se superpone con una reserva existente.`,
          { feedId: feed.id, cabinId: feed.cabin_id, startDate: ev.startDate, endDate: ev.endDate }
        );
        continue;
      }

      const newId = `ical-${crypto.randomUUID().slice(0, 12)}`;
      const newRecord = {
        id: newId,
        cabinId: feed.cabin_id,
        clientName: formatExternalReservationName(feed.provider, ev.summary),
        clientPhone: '',
        startDate: ev.startDate,
        endDate: ev.endDate,
        adults: 1,
        childrenCount: 0,
        babiesCount: 0,
        isBlock: false,
        totalCost: 0,
        depositAmount: 0,
        paymentMethod: providerLabel,
        status: 'confirmed',
        notes: `Sincronizado automáticamente vía iCal (${providerLabel} · ${feed.label}).`,
        external_source: feed.provider,
        external_uid: ev.uid,
        external_feed_id: feed.id
      };

      const { error: insErr } = await supabase.from('reservations').insert([newRecord]);
      if (insErr) {
        conflicts += 1;
        continue;
      }

      activeRows.push({
        id: newId,
        cabinId: feed.cabin_id,
        startDate: ev.startDate,
        endDate: ev.endDate,
        status: 'confirmed',
        external_uid: ev.uid,
        external_feed_id: feed.id
      });
      created += 1;

      await recordAdminNotification(
        supabase,
        'ical_sync',
        `Nueva reserva desde ${providerLabel}`,
        `${cabinName}: fechas bloqueadas automáticamente del ${ev.startDate} al ${ev.endDate}.`,
        { reservationId: newId, feedId: feed.id, cabinId: feed.cabin_id }
      );
    }

    for (const row of activeRows) {
      if (
        row.external_feed_id === feed.id &&
        row.external_uid &&
        !seenUids.has(row.external_uid) &&
        row.endDate >= todayIso &&
        (!row.status || !INACTIVE_STATUSES.has(row.status))
      ) {
        const { error: cancelErr } = await supabase
          .from('reservations')
          .update({ status: 'cancelled' })
          .eq('id', row.id);
        if (!cancelErr) {
          cancelled += 1;
          await recordAdminNotification(
            supabase,
            'ical_sync',
            `Fechas liberadas desde ${providerLabel}`,
            `${cabinName}: la reserva externa (${row.startDate} al ${row.endDate}) ya no figura en ${providerLabel} y fue cancelada.`,
            { reservationId: row.id, feedId: feed.id, cabinId: feed.cabin_id }
          );
        }
      }
    }

    const summaryMsg = `Sincronizado: +${created} nuevas, ${updated} actualizadas, ${cancelled} canceladas${conflicts > 0 ? `, ${conflicts} conflictos` : ''}.`;
    await supabase
      .from('ical_feeds')
      .update({
        last_synced_at: new Date().toISOString(),
        last_sync_status: 'ok',
        last_sync_message: summaryMsg,
        last_events_count: remoteEvents.length,
        updated_at: new Date().toISOString()
      })
      .eq('id', feed.id);

    return {
      feedId: feed.id,
      label: feed.label,
      provider: feed.provider,
      status: 'ok',
      created,
      updated,
      cancelled,
      conflicts,
      eventsCount: remoteEvents.length,
      message: summaryMsg
    };
  } catch (err) {
    const safeMsg =
      err instanceof Error ? err.message.slice(0, 240) : 'Error desconocido al sincronizar.';
    await supabase
      .from('ical_feeds')
      .update({
        last_synced_at: new Date().toISOString(),
        last_sync_status: 'error',
        last_sync_message: safeMsg,
        updated_at: new Date().toISOString()
      })
      .eq('id', feed.id);

    return {
      feedId: feed.id,
      label: feed.label,
      provider: feed.provider,
      status: 'error',
      created,
      updated,
      cancelled,
      conflicts,
      eventsCount: 0,
      message: safeMsg
    };
  }
};

Deno.serve(async (req: Request): Promise<Response> => {
  const corsHeaders = buildCorsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: 'Entorno Supabase incompleto.' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const auth = await authorizeCaller(req, supabase);
  if (!auth.authorized) {
    return new Response(JSON.stringify({ error: auth.message }), {
      status: auth.status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }

  let rawBody: unknown = undefined;
  try {
    const text = await req.text();
    if (text.trim()) rawBody = JSON.parse(text);
  } catch {
    return new Response(JSON.stringify({ error: 'JSON inválido en la solicitud.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }

  const bodyParsed = requestBodySchema.safeParse(rawBody);
  if (!bodyParsed.success) {
    return new Response(JSON.stringify({ error: 'Parámetros de sincronización inválidos.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }

  const filter = bodyParsed.data || {};
  let query = supabase.from('ical_feeds').select('*');
  if (filter.feedId) {
    query = query.eq('id', filter.feedId);
  } else {
    query = query.eq('is_active', true);
    if (filter.cabinId) {
      query = query.eq('cabin_id', filter.cabinId);
    }
  }

  const { data: feeds, error: feedsError } = await query;
  if (feedsError) {
    return new Response(
      JSON.stringify({ error: 'No se pudieron consultar los calendarios configurados.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const { data: cabins } = await supabase.from('cabins').select('id, name');
  const cabinNameById = new Map<string, string>(
    ((cabins || []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name])
  );

  const todayIso = new Date().toISOString().slice(0, 10);
  const results: FeedSyncSummary[] = [];

  for (const feed of (feeds || []) as IcalFeedRow[]) {
    const cabinName = cabinNameById.get(feed.cabin_id) || `Cabaña ${feed.cabin_id}`;
    const result = await syncSingleFeed(supabase, feed, cabinName, todayIso);
    results.push(result);
  }

  const totals = results.reduce(
    (acc, item) => ({
      created: acc.created + item.created,
      updated: acc.updated + item.updated,
      cancelled: acc.cancelled + item.cancelled,
      conflicts: acc.conflicts + item.conflicts
    }),
    { created: 0, updated: 0, cancelled: 0, conflicts: 0 }
  );

  return new Response(
    JSON.stringify({
      syncedFeeds: results.length,
      ...totals,
      results
    }),
    { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
});
