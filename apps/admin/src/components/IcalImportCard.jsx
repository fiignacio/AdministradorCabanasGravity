import { useState } from 'react';
import {
  CalendarArrowDown,
  Plus,
  RefreshCw,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Clock
} from 'lucide-react';
import { ICAL_PROVIDERS, ICAL_PROVIDER_LABELS } from '@cabanas/shared';

const formatLastSync = (iso) => {
  if (!iso) return 'Sin sincronizar aún';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Sin sincronizar aún';
  return date.toLocaleString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
};

/**
 * Manages external OTA `.ics` feed URLs (Expedia, Booking, Airbnb, Vrbo, etc.)
 * and triggers on-demand synchronization via the `ical-sync` Supabase Edge Function.
 */
export default function IcalImportCard({
  cabins,
  feeds,
  disabled,
  syncingId,
  syncFeedback,
  onAddFeed,
  onToggleFeed,
  onDeleteFeed,
  onSyncNow
}) {
  const [cabinId, setCabinId] = useState(cabins[0]?.id || '');
  const [provider, setProvider] = useState('expedia');
  const [label, setLabel] = useState('');
  const [icalUrl, setIcalUrl] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedCabinId = cabinId || cabins[0]?.id || '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      const targetCabin = cabins.find((c) => c.id === selectedCabinId);
      const fallbackLabel = `${ICAL_PROVIDER_LABELS[provider] || 'OTA'} ${targetCabin?.name || ''}`.trim();
      await onAddFeed({
        cabinId: selectedCabinId,
        provider,
        label: label.trim() || fallbackLabel,
        icalUrl: icalUrl.trim()
      });
      setLabel('');
      setIcalUrl('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo agregar el calendario.');
    } finally {
      setSubmitting(false);
    }
  };

  const getCabinName = (id) => cabins.find((c) => c.id === id)?.name || id;

  return (
    <div className="card glass-panel sync-card">
      <div className="sync-card-header">
        <CalendarArrowDown size={24} color="#2563eb" />
        <h2 style={{ flex: 1 }}>Importar desde Expedia / OTAs (.ics)</h2>
        <button
          type="button"
          className="btn btn-primary"
          disabled={disabled || feeds.length === 0 || Boolean(syncingId)}
          onClick={() => onSyncNow()}
          style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
        >
          <RefreshCw size={15} className={syncingId === 'all' ? 'spin' : ''} />
          {syncingId === 'all' ? 'Sincronizando...' : 'Sincronizar todos'}
        </button>
      </div>

      <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', margin: 0 }}>
        Pega la URL de exportación <code>.ics</code> que te entrega Expedia para cada cabaña. Las reservas importadas bloquearán disponibilidad al instante y podrás editar sus montos o datos del huésped cuando quieras.
      </p>

      {syncFeedback && (
        <div
          role="status"
          className={`ical-feedback ${syncFeedback.type === 'error' ? 'error' : 'ok'}`}
        >
          {syncFeedback.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{syncFeedback.message}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="ical-add-form">
        {formError && (
          <div className="ical-feedback error" role="alert">
            <AlertCircle size={16} />
            <span>{formError}</span>
          </div>
        )}

        <div className="ical-form-row">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="ical-feed-cabin" className="form-label">Cabaña</label>
            <select
              id="ical-feed-cabin"
              name="feedCabinId"
              className="form-input"
              value={selectedCabinId}
              onChange={(e) => setCabinId(e.target.value)}
              disabled={disabled}
            >
              {cabins.map((cabin) => (
                <option key={cabin.id} value={cabin.id}>
                  {cabin.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="ical-feed-provider" className="form-label">Portal</label>
            <select
              id="ical-feed-provider"
              name="feedProvider"
              className="form-input"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              disabled={disabled}
            >
              {ICAL_PROVIDERS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label htmlFor="ical-feed-label" className="form-label">Nombre identificador (opcional)</label>
          <input
            id="ical-feed-label"
            type="text"
            name="feedLabel"
            className="form-input"
            maxLength={80}
            placeholder="Ej: Expedia Cabaña Grande"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            disabled={disabled}
          />
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label htmlFor="ical-feed-url" className="form-label">URL iCal de Expedia / Portal (HTTPS)</label>
          <input
            id="ical-feed-url"
            type="url"
            name="feedUrl"
            className="form-input"
            placeholder="https://www.expediapartnercentral.com/..."
            value={icalUrl}
            onChange={(e) => setIcalUrl(e.target.value)}
            disabled={disabled}
            required
          />
        </div>

        <button
          type="submit"
          className="btn btn-primary"
          disabled={disabled || submitting}
          style={{ alignSelf: 'flex-start' }}
        >
          <Plus size={16} />
          {submitting ? 'Guardando...' : 'Conectar calendario externo'}
        </button>
      </form>

      <div className="ical-list">
        {feeds.length === 0 ? (
          <div className="ical-empty">
            Aún no hay calendarios externos conectados. Agrega tu primer enlace de Expedia arriba.
          </div>
        ) : (
          feeds.map((feed) => (
            <div key={feed.id} className="ical-row">
              <div className="ical-row-header">
                <div>
                  <strong>{feed.label}</strong>
                  <div className="ical-meta">
                    <span>🏡 {getCabinName(feed.cabin_id)}</span>
                    <span>•</span>
                    <span>🌐 {ICAL_PROVIDER_LABELS[feed.provider] || feed.provider}</span>
                  </div>
                </div>
                <span
                  className={`status-badge ${
                    feed.last_sync_status === 'ok'
                      ? 'connected'
                      : feed.last_sync_status === 'error'
                        ? 'disconnected'
                        : ''
                  }`}
                >
                  {feed.last_sync_status === 'ok' && <CheckCircle2 size={13} />}
                  {feed.last_sync_status === 'error' && <AlertCircle size={13} />}
                  {feed.last_sync_status === 'never' && <Clock size={13} />}
                  {feed.last_sync_status === 'ok'
                    ? 'Sincronizado'
                    : feed.last_sync_status === 'error'
                      ? 'Error'
                      : 'Pendiente'}
                </span>
              </div>

              <div className="ical-meta">
                <span>Última sync: {formatLastSync(feed.last_synced_at)}</span>
                {feed.last_sync_message && <span>• {feed.last_sync_message}</span>}
              </div>

              <div className="ical-feed-actions">
                <label className="ical-active-toggle">
                  <input
                    type="checkbox"
                    checked={Boolean(feed.is_active)}
                    onChange={(e) => onToggleFeed(feed.id, e.target.checked)}
                    disabled={disabled}
                  />
                  <span>{feed.is_active ? 'Activo (auto cada 15 min)' : 'Pausado'}</span>
                </label>

                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={disabled || Boolean(syncingId)}
                    onClick={() => onSyncNow(feed.id)}
                    style={{ padding: '0.35rem 0.7rem', fontSize: '0.8rem' }}
                  >
                    <RefreshCw size={14} className={syncingId === feed.id ? 'spin' : ''} />
                    Sincronizar ahora
                  </button>
                  <button
                    type="button"
                    className="btn-icon danger"
                    disabled={disabled}
                    onClick={() => {
                      if (window.confirm(`¿Eliminar el calendario "${feed.label}"?`)) {
                        onDeleteFeed(feed.id);
                      }
                    }}
                    title="Eliminar calendario externo"
                    aria-label={`Eliminar ${feed.label}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
