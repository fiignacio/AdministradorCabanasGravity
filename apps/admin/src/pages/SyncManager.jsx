import { useState, useEffect, useCallback } from 'react';
import { Database, Key, Link as LinkIcon, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import { useStore, getSupabase } from '../store/useStore';
import { getSafeErrorMessage } from '@cabanas/shared';
import {
  fetchIcalConfiguration,
  createIcalFeed,
  updateIcalFeedActive,
  deleteIcalFeed,
  regenerateCabinExportToken,
  triggerIcalSync
} from '../services/icalSyncService';
import IcalExportCard from '../components/IcalExportCard';
import IcalImportCard from '../components/IcalImportCard';
import './SyncManager.css';

export default function SyncManager() {
  const { syncConfig, updateSyncConfig, cabins } = useStore();

  const envUrl = import.meta.env.VITE_SUPABASE_URL;
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  const hasEnvVars = Boolean(envUrl && envKey);

  const [supabaseUrl, setSupabaseUrl] = useState(envUrl || syncConfig.supabaseUrl || '');
  const [supabaseKey, setSupabaseKey] = useState(envKey || syncConfig.supabaseKey || '');
  const [supabaseStatus, setSupabaseStatus] = useState('checking');
  const [supabaseMessage, setSupabaseMessage] = useState('');

  const [icalSchemaPending, setIcalSchemaPending] = useState(false);
  const [exportTokens, setExportTokens] = useState({});
  const [icalFeeds, setIcalFeeds] = useState([]);
  const [syncingId, setSyncingId] = useState('');
  const [syncFeedback, setSyncFeedback] = useState(null);

  const activeSupabaseUrl = envUrl || syncConfig.supabaseUrl || '';
  const activeSupabaseKey = envKey || syncConfig.supabaseKey || '';

  const loadIcalData = useCallback(async (client) => {
    try {
      const config = await fetchIcalConfiguration(client);
      setIcalSchemaPending(config.schemaPending);
      setExportTokens(config.exportTokens);
      setIcalFeeds(config.feeds);
    } catch (err) {
      setSyncFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo cargar la configuración iCal.'
      });
    }
  }, []);

  useEffect(() => {
    const testConnection = async () => {
      if (!activeSupabaseUrl || !activeSupabaseKey) {
        setSupabaseStatus('disconnected');
        return;
      }

      try {
        setSupabaseStatus('checking');
        const supabase = getSupabase({
          supabaseUrl: activeSupabaseUrl,
          supabaseKey: activeSupabaseKey
        });
        if (!supabase) {
          setSupabaseStatus('disconnected');
          return;
        }

        const { error } = await supabase.from('reservations').select('id').limit(1);
        if (error && error.code !== '42P01' && error.code !== 'PGRST205') {
          throw error;
        }

        setSupabaseStatus('connected');
        setSupabaseMessage('Conectado exitosamente a Supabase.');
        await loadIcalData(supabase);
      } catch (err) {
        console.error('Supabase connection error:', err);
        setSupabaseStatus('error');
        setSupabaseMessage(
          getSafeErrorMessage(err, 'No se pudo conectar con Supabase. Verifica tus credenciales.')
        );
      }
    };

    testConnection();
  }, [activeSupabaseUrl, activeSupabaseKey, loadIcalData]);

  const getActiveClient = () =>
    getSupabase({ supabaseUrl: activeSupabaseUrl, supabaseKey: activeSupabaseKey });

  const handleSaveSupabase = (e) => {
    e.preventDefault();
    updateSyncConfig({
      supabaseUrl: supabaseUrl.trim(),
      supabaseKey: supabaseKey.trim()
    });
    setTimeout(() => {
      useStore.getState().fetchFromSupabase();
    }, 500);
  };

  const handleRegenerateToken = async (cabinId) => {
    const sb = getActiveClient();
    if (!sb) return;
    try {
      const nextToken = await regenerateCabinExportToken(sb, cabinId);
      setExportTokens((prev) => ({ ...prev, [cabinId]: nextToken }));
      setSyncFeedback({
        type: 'ok',
        message: 'Enlace secreto regenerado. Recuerda actualizar la URL en Expedia u otros portales.'
      });
    } catch (err) {
      setSyncFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo regenerar el enlace.'
      });
    }
  };

  const handleAddFeed = async (payload) => {
    const sb = getActiveClient();
    const created = await createIcalFeed(sb, payload);
    setIcalFeeds((prev) => [created, ...prev]);
    setSyncFeedback({
      type: 'ok',
      message: `Calendario "${created.label}" conectado. Pulsa "Sincronizar ahora" para importar sus fechas.`
    });
  };

  const handleToggleFeed = async (feedId, isActive) => {
    const sb = getActiveClient();
    if (!sb) return;
    try {
      await updateIcalFeedActive(sb, feedId, isActive);
      setIcalFeeds((prev) =>
        prev.map((feed) => (feed.id === feedId ? { ...feed, is_active: isActive } : feed))
      );
    } catch (err) {
      setSyncFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo actualizar el estado.'
      });
    }
  };

  const handleDeleteFeed = async (feedId) => {
    const sb = getActiveClient();
    if (!sb) return;
    try {
      await deleteIcalFeed(sb, feedId);
      setIcalFeeds((prev) => prev.filter((feed) => feed.id !== feedId));
      setSyncFeedback({ type: 'ok', message: 'Calendario externo eliminado.' });
    } catch (err) {
      setSyncFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo eliminar el calendario.'
      });
    }
  };

  const handleSyncNow = async (feedId = '') => {
    const sb = getActiveClient();
    if (!sb) return;
    setSyncingId(feedId || 'all');
    setSyncFeedback(null);
    try {
      const summary = await triggerIcalSync(sb, feedId ? { feedId } : {});
      await loadIcalData(sb);
      await useStore.getState().fetchFromSupabase();
      const created = Number(summary?.created || 0);
      const updated = Number(summary?.updated || 0);
      const cancelled = Number(summary?.cancelled || 0);
      const conflicts = Number(summary?.conflicts || 0);
      setSyncFeedback({
        type: conflicts > 0 ? 'error' : 'ok',
        message: `Sincronización completada: +${created} nuevas, ${updated} actualizadas, ${cancelled} canceladas${
          conflicts > 0 ? `, ${conflicts} conflictos (revisa notificaciones)` : ''
        }.`
      });
    } catch (err) {
      setSyncFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo sincronizar los calendarios.'
      });
    } finally {
      setSyncingId('');
    }
  };

  const icalDisabled = supabaseStatus !== 'connected' || icalSchemaPending;

  return (
    <div className="sync-page">
      <div className="page-header">
        <h1>Sincronización de Datos y Calendarios</h1>
        <p className="text-secondary">
          Conecta Supabase y sincroniza tus cabañas de forma bidireccional con Expedia, Booking y Airbnb vía iCal (.ics).
        </p>
      </div>

      {icalSchemaPending && (
        <div className="card glass-panel ical-banner-warning" role="alert">
          <AlertCircle size={20} />
          <div>
            <strong>Actualización de base de datos pendiente:</strong> Ejecuta el script actualizado{' '}
            <code>supabase/schema.sql</code> en el SQL Editor de Supabase y despliega las Edge Functions{' '}
            <code>ical-export</code> e <code>ical-sync</code> para habilitar la sincronización con Expedia.
          </div>
        </div>
      )}

      <div className="sync-grid">
        <IcalExportCard
          cabins={cabins}
          supabaseUrl={activeSupabaseUrl}
          exportTokens={exportTokens}
          disabled={icalDisabled}
          onRegenerateToken={handleRegenerateToken}
        />

        <IcalImportCard
          cabins={cabins}
          feeds={icalFeeds}
          disabled={icalDisabled}
          syncingId={syncingId}
          syncFeedback={syncFeedback}
          onAddFeed={handleAddFeed}
          onToggleFeed={handleToggleFeed}
          onDeleteFeed={handleDeleteFeed}
          onSyncNow={handleSyncNow}
        />

        {/* Supabase Card */}
        <div className="card glass-panel sync-card sync-card-full">
          <div className="sync-card-header">
            <Database size={24} color="#3ECF8E" />
            <h2 style={{ flex: 1 }}>Base de Datos (Supabase)</h2>
            {supabaseStatus === 'connected' && (
              <span className="status-badge connected"><CheckCircle2 size={14} /> Conectado</span>
            )}
            {supabaseStatus === 'error' && (
              <span className="status-badge disconnected"><AlertCircle size={14} /> Error</span>
            )}
            {supabaseStatus === 'disconnected' && (
              <span className="status-badge disconnected">Desconectado</span>
            )}
            {supabaseStatus === 'checking' && (
              <span className="status-badge"><RefreshCw size={14} className="spin" /> Verificando...</span>
            )}
          </div>

          <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            Supabase permite guardar las reservas y cabañas en la nube, para que todos tus dispositivos y canales OTA estén sincronizados.
          </div>

          <form onSubmit={handleSaveSupabase} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="ical-form-row">
              <div className="form-group">
                <label className="form-label">
                  <LinkIcon size={16} style={{ display: 'inline', verticalAlign: 'text-bottom' }} /> Supabase Project URL
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="https://xyzcompany.supabase.co"
                  value={hasEnvVars ? '*********************** (Por Entorno)' : supabaseUrl}
                  onChange={(e) => setSupabaseUrl(e.target.value)}
                  disabled={hasEnvVars}
                />
              </div>

              <div className="form-group">
                <label className="form-label">
                  <Key size={16} style={{ display: 'inline', verticalAlign: 'text-bottom' }} /> Supabase Anon Key
                </label>
                <input
                  type="password"
                  className="form-input"
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5c..."
                  value={hasEnvVars ? '**************************************************************' : supabaseKey}
                  onChange={(e) => setSupabaseKey(e.target.value)}
                  disabled={hasEnvVars}
                />
              </div>
            </div>

            {supabaseMessage && (
              <div style={{ fontSize: '0.85rem', color: supabaseStatus === 'error' ? 'var(--danger)' : 'var(--success)' }}>
                {supabaseMessage}
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              style={{ marginTop: '0.25rem', alignSelf: 'flex-start' }}
              disabled={hasEnvVars}
            >
              {hasEnvVars ? 'Bloqueado (Seguridad de Variables de Entorno Activa)' : 'Guardar Credenciales de Supabase'}
            </button>
          </form>

          <div className="help-text" style={{ borderTop: '1px solid var(--glass-border)', paddingTop: '1rem' }}>
            {hasEnvVars ? (
              <span>
                <strong>¡Seguridad Máxima!</strong> Las credenciales están protegidas y gestionadas por variables de entorno en el servidor de despliegue.
              </span>
            ) : (
              <span>
                <strong>¿No tienes claves?</strong> Crea un proyecto gratuito en{' '}
                <a href="https://supabase.com/" target="_blank" rel="noreferrer" style={{ color: 'var(--primary-color)' }}>
                  supabase.com
                </a>
                , ve a Project Settings &gt; API y copia la URL y la llave &apos;anon public&apos;.
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
