import { create } from 'zustand';
import {
  getSupabase,
  getSafeErrorMessage,
  publicBookingRequestSchema,
  validateWithSchema,
  DEFAULT_BUSINESS_CONFIG,
  DEFAULT_PRICES,
  DEFAULT_SEASON_CONFIG,
  DEFAULT_DISCOUNT_CONFIG,
  DEFAULT_CABINS
} from '@cabanas/shared';

const normalizeSlotRow = (row) => ({
  id: row.id,
  resourceType: row.resource_type,
  resourceId: String(row.resource_id),
  startDate: row.start_date,
  endDate: row.end_date
});

export const usePublicStore = create((set, get) => ({
  businessConfig: { ...DEFAULT_BUSINESS_CONFIG },
  prices: { ...DEFAULT_PRICES },
  seasonConfig: { ...DEFAULT_SEASON_CONFIG },
  discountConfig: { ...DEFAULT_DISCOUNT_CONFIG },

  cabins: DEFAULT_CABINS,

  // Solo rangos de fechas ocupadas de cabañas (sin nombres, teléfonos ni datos personales)
  occupiedCabinSlots: [],

  isLoading: false,
  isConnected: false,

  applySettingsRow: (row) => {
    if (!row) return;
    set((state) => ({
      businessConfig: row.business_config
        ? { ...state.businessConfig, ...row.business_config }
        : state.businessConfig,
      prices: row.prices ? { ...state.prices, ...row.prices } : state.prices,
      seasonConfig: row.season_config
        ? { ...state.seasonConfig, ...row.season_config }
        : state.seasonConfig,
      discountConfig: row.discount_config
        ? { ...state.discountConfig, ...row.discount_config }
        : state.discountConfig
    }));
  },

  fetchPublicData: async () => {
    const sb = getSupabase();
    if (!sb) return;

    set({ isLoading: true });

    try {
      const { data: settingsData, error: settingsError } = await sb
        .from('app_settings')
        .select('*')
        .eq('id', 'default')
        .maybeSingle();

      if (!settingsError && settingsData) {
        get().applySettingsRow(settingsData);
      }

      const { data: cabinsData, error: cabinsError } = await sb
        .from('cabins')
        .select('id, name, type, "maxCapacity", color');
      if (!cabinsError && cabinsData && cabinsData.length > 0) {
        set({ cabins: cabinsData });
      }

      const { data: slotsData, error: slotsError } = await sb
        .from('availability_slots')
        .select('id, resource_type, resource_id, start_date, end_date')
        .eq('resource_type', 'cabin');

      if (!slotsError && slotsData) {
        set({
          occupiedCabinSlots: slotsData.map(normalizeSlotRow),
          isConnected: true
        });
      } else if (slotsError) {
        console.warn('[Web Pública] No se pudo consultar availability_slots:', slotsError.code);
      }
    } catch (err) {
      console.error('[Web Pública] Error al sincronizar con Supabase:', err);
    } finally {
      set({ isLoading: false });
    }
  },

  initRealtimeSubscription: () => {
    const sb = getSupabase();
    if (!sb) return null;

    const upsertItem = (list, item) => {
      const idx = list.findIndex((x) => String(x.id) === String(item.id));
      if (idx === -1) return [...list, item];
      return list.map((x) => (String(x.id) === String(item.id) ? { ...x, ...item } : x));
    };

    const removeItem = (list, id) => list.filter((x) => String(x.id) !== String(id));

    const channel = sb
      .channel('public-portal-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_settings' },
        (payload) => {
          if (payload.new?.id === 'default') {
            get().applySettingsRow(payload.new);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'cabins' },
        (payload) => {
          set((state) => {
            if (payload.eventType === 'DELETE') {
              return { cabins: removeItem(state.cabins, payload.old.id) };
            }
            return { cabins: upsertItem(state.cabins, payload.new) };
          });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'availability_slots' },
        (payload) => {
          set((state) => {
            if (payload.eventType === 'DELETE') {
              return { occupiedCabinSlots: removeItem(state.occupiedCabinSlots, payload.old.id) };
            }
            const slot = normalizeSlotRow(payload.new);
            if (slot.resourceType === 'cabin') {
              return { occupiedCabinSlots: upsertItem(state.occupiedCabinSlots, slot) };
            }
            return {};
          });
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          set({ isConnected: true });
        }
      });

    return () => {
      sb.removeChannel(channel);
    };
  },

  /**
   * Envía una pre-reserva de cabaña siempre en estado 'pending' (requiere aprobación manual en Admin).
   */
  submitBookingRequest: async (rawPayload) => {
    const validation = validateWithSchema(publicBookingRequestSchema, rawPayload);
    if (!validation.success) {
      return { ok: false, error: validation.error };
    }

    const {
      cabinId,
      clientName,
      clientPhone,
      startDate,
      endDate,
      adults,
      childrenCount,
      babiesCount,
      totalCost,
      depositAmount,
      notes
    } = validation.data;

    const sb = getSupabase();

    if (!sb) {
      if (!import.meta.env.DEV) {
        return {
          ok: false,
          error: 'El sistema de reservas no está disponible temporalmente. Contáctanos por WhatsApp.'
        };
      }
      const demoId = `demo-${Date.now()}`;
      set((state) => ({
        occupiedCabinSlots: [
          ...state.occupiedCabinSlots,
          { id: `cabin:${demoId}`, resourceType: 'cabin', resourceId: String(cabinId), startDate, endDate }
        ]
      }));
      return { ok: true, data: { cabinReservationId: demoId, status: 'pending' } };
    }

    const { data, error } = await sb.rpc('create_public_booking_request', {
      p_cabin_id: cabinId,
      p_client_name: clientName,
      p_client_phone: clientPhone,
      p_start_date: startDate,
      p_end_date: endDate,
      p_adults: Number(adults),
      p_children_count: Number(childrenCount),
      p_babies_count: Number(babiesCount),
      p_total_cost: Number(totalCost),
      p_deposit_amount: Number(depositAmount),
      p_notes: notes || ''
    });

    if (!error) {
      set((state) => {
        const nextCabinSlots = data?.cabinReservationId
          ? [
              ...state.occupiedCabinSlots.filter((s) => s.id !== `cabin:${data.cabinReservationId}`),
              {
                id: `cabin:${data.cabinReservationId}`,
                resourceType: 'cabin',
                resourceId: String(cabinId),
                startDate,
                endDate
              }
            ]
          : state.occupiedCabinSlots;
        return { occupiedCabinSlots: nextCabinSlots };
      });
      return { ok: true, data };
    }

    return {
      ok: false,
      error: getSafeErrorMessage(
        error,
        'No se pudo registrar tu solicitud. Intenta nuevamente o contáctanos por WhatsApp.'
      )
    };
  }
}));
