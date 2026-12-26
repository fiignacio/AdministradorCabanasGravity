import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  getSupabase,
  getSafeErrorMessage,
  DEFAULT_BUSINESS_CONFIG,
  DEFAULT_PRICES,
  DEFAULT_SEASON_CONFIG,
  DEFAULT_DISCOUNT_CONFIG,
  DEFAULT_CABINS
} from '@cabanas/shared';

export { getSupabase };

const ADMIN_STORAGE_KEY = 'cabin-admin-storage';

/**
 * Normalizes empty optional foreign-key fields to null so strict FK constraints
 * in PostgreSQL do not reject empty strings from controlled form inputs.
 *
 * @param {object} payload - Reservation payload.
 * @returns {object} Sanitized payload with nullable optional references.
 */
const normalizeOptionalReferences = (payload) => {
  if (!payload || typeof payload !== 'object') return payload;
  const next = { ...payload };
  if ('referrerId' in next && (!next.referrerId || String(next.referrerId).trim() === '')) {
    next.referrerId = null;
  }
  return next;
};

/**
 * Verifies whether the authenticated Supabase session belongs to an authorized admin.
 * Falls back gracefully with a warning if the is_admin RPC has not been applied yet.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient} supabaseClient - Active client.
 * @returns {Promise<{allowed: boolean, reason?: string}>} Authorization check result.
 */
const verifyAdminAuthorization = async (supabaseClient) => {
  const { data, error } = await supabaseClient.rpc('is_admin');
  if (error) {
    const missingRpc = error.code === 'PGRST202' || error.code === '42883';
    if (missingRpc) {
      console.warn('[Auth] Función RPC is_admin no encontrada. Ejecuta supabase/schema.sql para activar RBAC.');
      return { allowed: true };
    }
    return { allowed: false, reason: 'No se pudieron verificar los permisos de administrador.' };
  }
  if (data !== true) {
    return { allowed: false, reason: 'Tu cuenta no cuenta con permisos de administrador.' };
  }
  return { allowed: true };
};

const syncAppSettingsToSupabase = (state) => {
  const sb = getSupabase(state.syncConfig);
  if (!sb) return;

  const payload = {
    id: 'default',
    business_config: state.businessConfig,
    prices: state.prices,
    season_config: state.seasonConfig,
    discount_config: state.discountConfig,
    updated_at: new Date().toISOString()
  };

  sb.from('app_settings')
    .upsert([payload], { onConflict: 'id' })
    .then(({ error }) => {
      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') {
          console.warn('[Supabase Sync] Tabla app_settings aún no creada. Ejecuta supabase/schema.sql para sincronizar tarifas y marca con la web pública.');
        } else {
          console.error('[Supabase Sync] Error guardando app_settings:', error);
        }
      }
    })
    .catch((err) => console.warn('[Supabase Sync] Excepción guardando app_settings:', err));
};

export const useStore = create(
  persist(
    (set, get) => ({
      businessConfig: { ...DEFAULT_BUSINESS_CONFIG },
      updateBusinessConfig: (newConfig) => {
        set((state) => ({
          businessConfig: { ...state.businessConfig, ...newConfig }
        }));
        syncAppSettingsToSupabase(get());
      },
      resetSetup: () => {
        set((state) => ({
          businessConfig: { ...state.businessConfig, isSetupCompleted: false }
        }));
      },

      prices: { ...DEFAULT_PRICES },
      updatePrices: (newPrices) => {
        set((state) => ({
          prices: { ...state.prices, ...newPrices }
        }));
        syncAppSettingsToSupabase(get());
      },

      seasonConfig: { ...DEFAULT_SEASON_CONFIG },
      updateSeasonConfig: (newSeasonConfig) => {
        set((state) => ({
          seasonConfig: { ...state.seasonConfig, ...newSeasonConfig }
        }));
        syncAppSettingsToSupabase(get());
      },

      discountConfig: { ...DEFAULT_DISCOUNT_CONFIG },
      updateDiscountConfig: (newDiscountConfig) => {
        set((state) => ({
          discountConfig: { ...state.discountConfig, ...newDiscountConfig }
        }));
        syncAppSettingsToSupabase(get());
      },

      adminNotifications: [],
      markNotificationRead: (id) => {
        set((state) => ({
          adminNotifications: state.adminNotifications.map((n) =>
            n.id === id ? { ...n, read: true } : n
          )
        }));
        const sb = getSupabase(get().syncConfig);
        if (sb) {
          sb.from('admin_notifications')
            .update({ read: true })
            .eq('id', id)
            .then(({ error }) => {
              if (error && error.code !== '42P01' && error.code !== 'PGRST205') {
                console.warn('[Supabase Sync] Error marcando notificación como leída:', error);
              }
            });
        }
      },
      markAllNotificationsRead: () => {
        const unreadIds = get().adminNotifications.filter((n) => !n.read).map((n) => n.id);
        set((state) => ({
          adminNotifications: state.adminNotifications.map((n) => ({ ...n, read: true }))
        }));
        const sb = getSupabase(get().syncConfig);
        if (sb && unreadIds.length > 0) {
          sb.from('admin_notifications')
            .update({ read: true })
            .in('id', unreadIds)
            .then(({ error }) => {
              if (error && error.code !== '42P01' && error.code !== 'PGRST205') {
                console.warn('[Supabase Sync] Error marcando notificaciones como leídas:', error);
              }
            });
        }
      },

      offlineQueue: [],
      failedOfflineQueue: [],
      syncError: null,
      clearSyncError: () => set({ syncError: null }),
      addToOfflineQueue: (actionType, table, payload, originalId) => {
        set((state) => ({
          offlineQueue: [
            ...state.offlineQueue,
            {
              id: Date.now().toString() + Math.random().toString(36).slice(2, 7),
              timestamp: Date.now(),
              actionType,
              table,
              payload,
              originalId
            }
          ]
        }));
      },
      removeFromOfflineQueue: (id) => {
        set((state) => ({ offlineQueue: state.offlineQueue.filter((item) => item.id !== id) }));
      },
      handleMutationResponse: (error, actionType, table, payload, originalId, rollbackFn) => {
        if (!error) {
          set({ syncError: null });
          return;
        }
        const msg = error.message || '';
        if (
          msg.includes('Failed to fetch') ||
          msg.includes('Could not find the table') ||
          error.code === '42P01' ||
          error.code === 'PGRST205'
        ) {
          console.warn(`[Supabase Sync] Tabla '${table}' pendiente de creación en Supabase o sin conexión. Guardando localmente.`);
          get().addToOfflineQueue(actionType, table, payload, originalId);
          return;
        }

        if (typeof rollbackFn === 'function') {
          rollbackFn();
        }
        const safeMessage = getSafeErrorMessage(error, 'No se pudo guardar el cambio en la base de datos.');
        console.error(error);
        set({ syncError: safeMessage });
        alert(safeMessage);
      },
      processOfflineQueue: async () => {
        const queue = get().offlineQueue;
        if (queue.length === 0) return;

        const sb = getSupabase(get().syncConfig);
        if (!sb) return;

        let newQueue = [...queue];
        const nextFailed = [...(get().failedOfflineQueue || [])];

        for (let i = 0; i < queue.length; i += 1) {
          const item = queue[i];
          let error = null;

          try {
            if (item.actionType === 'INSERT') {
              const { error: err } = await sb.from(item.table).insert([item.payload]);
              error = err;
            } else if (item.actionType === 'UPDATE') {
              const { error: err } = await sb.from(item.table).update(item.payload).eq('id', item.originalId);
              error = err;
            } else if (item.actionType === 'DELETE') {
              const { error: err } = await sb.from(item.table).delete().eq('id', item.originalId);
              error = err;
            }

            const isNetworkError = error?.message?.includes('Failed to fetch') || error?.status === 0;

            if (!error || error.code === '23505') {
              newQueue = newQueue.filter((q) => q.id !== item.id);
            } else if (isNetworkError) {
              console.warn('[Supabase Sync] Sin conexión de red. Pausando cola offline.');
              break;
            } else {
              const reason = getSafeErrorMessage(error, 'Operación rechazada por la base de datos.');
              console.error('[Supabase Sync] Operación offline fallida registrada para revisión:', item, error);
              nextFailed.push({ ...item, failedAt: Date.now(), reason });
              newQueue = newQueue.filter((q) => q.id !== item.id);
            }
          } catch (err) {
            console.error('[Supabase Sync] Excepción general sincronizando ítem:', err);
            break;
          }
        }

        set({ offlineQueue: newQueue, failedOfflineQueue: nextFailed });
      },

      cabins: DEFAULT_CABINS,
      addCabin: (cabin) => {
        const previousCabins = get().cabins;
        const newCabin = { ...cabin, id: Date.now().toString() + Math.random().toString(36).slice(2, 7) };
        set({ cabins: [...previousCabins, newCabin] });

        const sb = getSupabase(get().syncConfig);
        if (sb) {
          const rollback = () => set({ cabins: previousCabins });
          sb.from('cabins')
            .insert([newCabin])
            .then(({ error }) => get().handleMutationResponse(error, 'INSERT', 'cabins', newCabin, null, rollback))
            .catch((e) => get().handleMutationResponse(e, 'INSERT', 'cabins', newCabin, null, rollback));
        }
      },
      updateCabin: (id, updatedData) => {
        const previousCabins = get().cabins;
        set({ cabins: previousCabins.map((c) => (c.id === id ? { ...c, ...updatedData } : c)) });

        const sb = getSupabase(get().syncConfig);
        if (sb) {
          const rollback = () => set({ cabins: previousCabins });
          sb.from('cabins')
            .update(updatedData)
            .eq('id', id)
            .then(({ error }) => get().handleMutationResponse(error, 'UPDATE', 'cabins', updatedData, id, rollback))
            .catch((e) => get().handleMutationResponse(e, 'UPDATE', 'cabins', updatedData, id, rollback));
        }
      },
      deleteCabin: (id) => {
        const previousCabins = get().cabins;
        set({ cabins: previousCabins.filter((c) => c.id !== id) });

        const sb = getSupabase(get().syncConfig);
        if (sb) {
          const rollback = () => set({ cabins: previousCabins });
          sb.from('cabins')
            .delete()
            .eq('id', id)
            .then(({ error }) => get().handleMutationResponse(error, 'DELETE', 'cabins', null, id, rollback))
            .catch((e) => get().handleMutationResponse(e, 'DELETE', 'cabins', null, id, rollback));
        }
      },

      reservations: [],
      addReservation: (reservation) => {
        const previousReservations = get().reservations;
        const newRes = normalizeOptionalReferences({
          ...reservation,
          id: Date.now().toString() + Math.random().toString(36).slice(2, 7)
        });
        set({ reservations: [...previousReservations, newRes] });

        const sb = getSupabase(get().syncConfig);
        if (sb) {
          const rollback = () => set({ reservations: previousReservations });
          sb.from('reservations')
            .insert([newRes])
            .then(({ error }) => get().handleMutationResponse(error, 'INSERT', 'reservations', newRes, null, rollback))
            .catch((e) => get().handleMutationResponse(e, 'INSERT', 'reservations', newRes, null, rollback));
        }

        return newRes.id;
      },
      updateReservation: (id, updatedData) => {
        const previousReservations = get().reservations;
        const sanitizedUpdate = normalizeOptionalReferences(updatedData);
        set({
          reservations: previousReservations.map((res) => (res.id === id ? { ...res, ...sanitizedUpdate } : res))
        });

        const sb = getSupabase(get().syncConfig);
        if (sb) {
          const rollback = () => set({ reservations: previousReservations });
          sb.from('reservations')
            .update(sanitizedUpdate)
            .eq('id', id)
            .then(({ error }) => get().handleMutationResponse(error, 'UPDATE', 'reservations', sanitizedUpdate, id, rollback))
            .catch((e) => get().handleMutationResponse(e, 'UPDATE', 'reservations', sanitizedUpdate, id, rollback));
        }
      },
      deleteReservation: (id) => {
        const previousReservations = get().reservations;
        set({ reservations: previousReservations.filter((res) => res.id !== id) });

        const sb = getSupabase(get().syncConfig);
        if (sb) {
          const rollback = () => set({ reservations: previousReservations });
          sb.from('reservations')
            .delete()
            .eq('id', id)
            .then(({ error }) => get().handleMutationResponse(error, 'DELETE', 'reservations', null, id, rollback))
            .catch((e) => get().handleMutationResponse(e, 'DELETE', 'reservations', null, id, rollback));
        }
      },

      referrers: [],
      addReferrer: (referrer) => {
        const previousReferrers = get().referrers;
        const newRef = { ...referrer, id: Date.now().toString() + Math.random().toString(36).slice(2, 7) };
        set({ referrers: [...previousReferrers, newRef] });

        const sb = getSupabase(get().syncConfig);
        if (sb) {
          const rollback = () => set({ referrers: previousReferrers });
          sb.from('referrers')
            .insert([newRef])
            .then(({ error }) => get().handleMutationResponse(error, 'INSERT', 'referrers', newRef, null, rollback))
            .catch((e) => get().handleMutationResponse(e, 'INSERT', 'referrers', newRef, null, rollback));
        }

        return newRef.id;
      },
      updateReferrer: (id, updatedData) => {
        const previousReferrers = get().referrers;
        set({
          referrers: previousReferrers.map((r) => (r.id === id ? { ...r, ...updatedData } : r))
        });

        const sb = getSupabase(get().syncConfig);
        if (sb) {
          const rollback = () => set({ referrers: previousReferrers });
          sb.from('referrers')
            .update(updatedData)
            .eq('id', id)
            .then(({ error }) => get().handleMutationResponse(error, 'UPDATE', 'referrers', updatedData, id, rollback))
            .catch((e) => get().handleMutationResponse(e, 'UPDATE', 'referrers', updatedData, id, rollback));
        }
      },
      deleteReferrer: (id) => {
        const previousReferrers = get().referrers;
        set({ referrers: previousReferrers.filter((r) => r.id !== id) });

        const sb = getSupabase(get().syncConfig);
        if (sb) {
          const rollback = () => set({ referrers: previousReferrers });
          sb.from('referrers')
            .delete()
            .eq('id', id)
            .then(({ error }) => get().handleMutationResponse(error, 'DELETE', 'referrers', null, id, rollback))
            .catch((e) => get().handleMutationResponse(e, 'DELETE', 'referrers', null, id, rollback));
        }
      },

      syncConfig: {
        supabaseUrl: import.meta.env.VITE_SUPABASE_URL || '',
        supabaseKey: import.meta.env.VITE_SUPABASE_ANON_KEY || ''
      },
      updateSyncConfig: (newConfig) =>
        set((state) => ({
          syncConfig: { ...state.syncConfig, ...newConfig }
        })),

      user: null,
      session: null,
      authError: null,
      isAuthChecking: true,

      login: async (email, password) => {
        const sb = getSupabase(get().syncConfig);

        if (!sb) {
          const allowLocalDemo =
            import.meta.env.DEV && import.meta.env.VITE_ALLOW_LOCAL_DEMO === 'true';
          if (allowLocalDemo && email && password) {
            const mockUser = { id: 'admin-local-1', email: email.toLowerCase(), role: 'admin', isLocal: true };
            const mockSession = { access_token: 'local-admin-session', user: mockUser };
            set({ user: mockUser, session: mockSession, authError: null });
            return true;
          }
          set({ authError: 'El servicio de autenticación no está configurado.' });
          return false;
        }

        try {
          const { data, error } = await sb.auth.signInWithPassword({ email, password });
          if (error) {
            set({
              authError: getSafeErrorMessage(error, 'Credenciales inválidas. Intenta nuevamente.')
            });
            return false;
          }

          const authz = await verifyAdminAuthorization(sb);
          if (!authz.allowed) {
            await sb.auth.signOut();
            set({ user: null, session: null, authError: authz.reason });
            return false;
          }

          set({ user: data.user, session: data.session, authError: null });
          get().fetchFromSupabase();
          return true;
        } catch (err) {
          set({ authError: getSafeErrorMessage(err, 'No se pudo iniciar sesión.') });
          return false;
        }
      },

      logout: async () => {
        const sb = getSupabase(get().syncConfig);
        if (sb) {
          try {
            await sb.auth.signOut();
          } catch (e) {
            console.warn('SignOut error:', e);
          }
        }
        set({
          user: null,
          session: null,
          authError: null,
          reservations: [],
          referrers: [],
          adminNotifications: [],
          offlineQueue: []
        });
        try {
          localStorage.removeItem(ADMIN_STORAGE_KEY);
        } catch {
          // Ignore storage errors in restricted environments
        }
      },

      checkSession: async () => {
        const sb = getSupabase(get().syncConfig);
        if (!sb) {
          set({ session: null, user: null, isAuthChecking: false });
          return;
        }

        try {
          const {
            data: { session }
          } = await sb.auth.getSession();

          if (session) {
            const authz = await verifyAdminAuthorization(sb);
            if (!authz.allowed) {
              await sb.auth.signOut();
              set({ session: null, user: null, authError: authz.reason, isAuthChecking: false });
            } else {
              set({ session, user: session.user || null, isAuthChecking: false });
            }
          } else {
            set({ session: null, user: null, isAuthChecking: false });
          }

          sb.auth.onAuthStateChange(async (_event, nextSession) => {
            if (nextSession) {
              const authz = await verifyAdminAuthorization(sb);
              if (!authz.allowed) {
                await sb.auth.signOut();
                set({ session: null, user: null, authError: authz.reason });
                return;
              }
              set({ session: nextSession, user: nextSession.user || null });
              get().fetchFromSupabase();
            } else {
              set({
                session: null,
                user: null,
                reservations: [],
                referrers: [],
                adminNotifications: []
              });
            }
          });
        } catch (err) {
          console.warn('CheckSession error:', err);
          set({ session: null, user: null, isAuthChecking: false });
        }
      },

      fetchFromSupabase: async () => {
        const sb = getSupabase(get().syncConfig);
        if (!sb) return;

        try {
          const { data: settingsData, error: settingsError } = await sb
            .from('app_settings')
            .select('*')
            .eq('id', 'default')
            .maybeSingle();

          if (settingsError && settingsError.code !== 'PGRST205' && settingsError.code !== '42P01') {
            console.warn('Info app_settings:', settingsError.message);
          } else if (settingsData) {
            set((state) => ({
              businessConfig: settingsData.business_config
                ? { ...state.businessConfig, ...settingsData.business_config }
                : state.businessConfig,
              prices: settingsData.prices ? { ...state.prices, ...settingsData.prices } : state.prices,
              seasonConfig: settingsData.season_config
                ? { ...state.seasonConfig, ...settingsData.season_config }
                : state.seasonConfig,
              discountConfig: settingsData.discount_config
                ? { ...state.discountConfig, ...settingsData.discount_config }
                : state.discountConfig
            }));
          }

          const { data: cabinsData, error: cabinsError } = await sb.from('cabins').select('*');
          if (cabinsError) console.error('Error al obtener cabañas:', cabinsError);
          else if (cabinsData) set({ cabins: cabinsData });

          const { data: resData, error: resError } = await sb.from('reservations').select('*');
          if (resError) console.error('Error al obtener reservas:', resError);
          else if (resData) set({ reservations: resData });

          const { data: refData, error: refError } = await sb.from('referrers').select('*');
          if (refError && refError.code !== 'PGRST205' && refError.code !== '42P01') {
            console.error('Error referrers:', refError);
          } else if (refData) set({ referrers: refData });

          const { data: notifData, error: notifError } = await sb
            .from('admin_notifications')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(30);
          if (notifError && notifError.code !== 'PGRST205' && notifError.code !== '42P01') {
            console.warn('Info admin_notifications:', notifError.message);
          } else if (notifData) set({ adminNotifications: notifData });

          set({ syncError: null });
        } catch (err) {
          console.error('[Supabase Sync] Excepción al sincronizar datos:', err);
          set({ syncError: getSafeErrorMessage(err, 'No se pudo sincronizar con Supabase.') });
        }
      },

      initRealtimeSubscription: () => {
        const sb = getSupabase(get().syncConfig);
        if (!sb) return null;

        const handleRealtimeEvent = (table, stateKey) => (payload) => {
          if (payload.eventType === 'INSERT' && table === 'reservations') {
            const clientName = payload.new?.clientName || payload.new?.client_name || 'Nuevo cliente';
            const msgTitle = '🏡 Nueva Reserva de Cabaña';
            const msgBody = `${clientName} ha realizado una ${payload.new?.status === 'pending' ? 'pre-reserva web pendiente' : 'reserva'}.`;
            import('../utils/notifications').then(({ sendNativeNotification }) => {
              sendNativeNotification(msgTitle, msgBody);
            });
          }

          set((state) => {
            const currentList = state[stateKey] || [];
            let newList = [...currentList];

            if (payload.eventType === 'INSERT') {
              if (!newList.find((item) => item.id === payload.new.id)) {
                if (stateKey === 'adminNotifications') {
                  newList.unshift(payload.new);
                } else {
                  newList.push(payload.new);
                }
              }
            } else if (payload.eventType === 'UPDATE') {
              newList = newList.map((item) => (item.id === payload.new.id ? { ...item, ...payload.new } : item));
            } else if (payload.eventType === 'DELETE') {
              newList = newList.filter((item) => item.id !== payload.old.id);
            }

            return { [stateKey]: newList };
          });
        };

        const channel = sb
          .channel('admin-panel-all')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'reservations' }, handleRealtimeEvent('reservations', 'reservations'))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'cabins' }, handleRealtimeEvent('cabins', 'cabins'))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'referrers' }, handleRealtimeEvent('referrers', 'referrers'))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'admin_notifications' }, handleRealtimeEvent('admin_notifications', 'adminNotifications'))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, (payload) => {
            if (payload.new?.id === 'default') {
              set((state) => ({
                businessConfig: payload.new.business_config
                  ? { ...state.businessConfig, ...payload.new.business_config }
                  : state.businessConfig,
                prices: payload.new.prices ? { ...state.prices, ...payload.new.prices } : state.prices,
                seasonConfig: payload.new.season_config
                  ? { ...state.seasonConfig, ...payload.new.season_config }
                  : state.seasonConfig,
                discountConfig: payload.new.discount_config
                  ? { ...state.discountConfig, ...payload.new.discount_config }
                  : state.discountConfig
              }));
            }
          })
          .subscribe();

        return () => {
          sb.removeChannel(channel);
        };
      }
    }),
    {
      name: ADMIN_STORAGE_KEY,
      partialize: (state) => ({
        businessConfig: state.businessConfig,
        prices: state.prices,
        seasonConfig: state.seasonConfig,
        discountConfig: state.discountConfig,
        offlineQueue: state.offlineQueue
      })
    }
  )
);
