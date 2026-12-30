import { useState } from 'react';
import { CalendarArrowUp, Copy, Check, RefreshCw } from 'lucide-react';
import { buildCabinExportUrl } from '../services/icalSyncService';

const EXPORT_TARGETS = [
  { id: 'expedia', label: 'Para Expedia (evita eco de Expedia)' },
  { id: 'booking', label: 'Para Booking.com (evita eco de Booking)' },
  { id: 'airbnb', label: 'Para Airbnb (evita eco de Airbnb)' },
  { id: '', label: 'Enlace general (todas las reservas)' }
];

/**
 * Displays per-cabin `.ics` export URLs for Expedia Partner Central and other OTAs,
 * with copy feedback and secure token rotation.
 */
export default function IcalExportCard({
  cabins,
  supabaseUrl,
  exportTokens,
  disabled,
  onRegenerateToken
}) {
  const [excludeSource, setExcludeSource] = useState('expedia');
  const [copiedCabinId, setCopiedCabinId] = useState('');
  const [rotatingId, setRotatingId] = useState('');

  const handleCopy = async (cabinId, url) => {
    if (!url) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      setCopiedCabinId(cabinId);
      setTimeout(() => setCopiedCabinId(''), 2500);
    } catch {
      window.prompt('Copia este enlace iCal (.ics):', url);
    }
  };

  const handleRotate = async (cabin) => {
    const confirmed = window.confirm(
      `¿Regenerar el enlace secreto de "${cabin.name}"? Deberás actualizar la URL en Expedia u otros portales donde la hayas pegado.`
    );
    if (!confirmed) return;
    setRotatingId(cabin.id);
    try {
      await onRegenerateToken(cabin.id);
    } finally {
      setRotatingId('');
    }
  };

  return (
    <div className="card glass-panel sync-card">
      <div className="sync-card-header">
        <CalendarArrowUp size={24} color="var(--accent-primary)" />
        <h2 style={{ flex: 1 }}>Exportar a Expedia / OTAs (.ics)</h2>
      </div>

      <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', margin: 0 }}>
        Copia el enlace de cada cabaña y pégalo en <strong>Expedia Partner Central</strong> para que tus fechas ocupadas en Cabañas Manuara se bloqueen automáticamente (sin exponer datos personales de huéspedes).
      </p>

      <div className="form-group" style={{ marginBottom: 0 }}>
        <label htmlFor="ical-export-target" className="form-label">
          Destino del enlace a copiar
        </label>
        <select
          id="ical-export-target"
          className="form-input"
          value={excludeSource}
          onChange={(e) => setExcludeSource(e.target.value)}
        >
          {EXPORT_TARGETS.map((target) => (
            <option key={target.id || 'all'} value={target.id}>
              {target.label}
            </option>
          ))}
        </select>
      </div>

      <div className="ical-list">
        {cabins.map((cabin) => {
          const token = exportTokens[cabin.id] || '';
          const exportUrl = buildCabinExportUrl(supabaseUrl, cabin.id, token, excludeSource);
          const isCopied = copiedCabinId === cabin.id;

          return (
            <div key={cabin.id} className="ical-row">
              <div className="ical-row-header">
                <strong>{cabin.name}</strong>
                {!token && (
                  <span className="status-badge disconnected">Pendiente de token</span>
                )}
              </div>
              <div className="ical-url-actions">
                <input
                  type="text"
                  readOnly
                  className="form-input ical-url-input"
                  value={exportUrl || 'Ejecuta supabase/schema.sql para generar el enlace secreto'}
                  aria-label={`Enlace iCal de ${cabin.name}`}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={disabled || !exportUrl}
                  onClick={() => handleCopy(cabin.id, exportUrl)}
                  style={{ whiteSpace: 'nowrap' }}
                >
                  {isCopied ? <Check size={16} color="var(--success)" /> : <Copy size={16} />}
                  {isCopied ? '¡Copiado!' : 'Copiar .ics'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={disabled || rotatingId === cabin.id}
                  onClick={() => handleRotate(cabin)}
                  title="Regenerar token secreto del enlace"
                  aria-label={`Regenerar enlace de ${cabin.name}`}
                >
                  <RefreshCw size={16} className={rotatingId === cabin.id ? 'spin' : ''} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="help-text" style={{ borderTop: '1px solid var(--glass-border)', paddingTop: '0.85rem' }}>
        <strong>¿Cómo conectarlo en Expedia Partner Central?</strong> Entra a{' '}
        <em>Tarifas y disponibilidad → Calendario → Sincronizar calendarios → Importar calendario</em> y pega el enlace de cada cabaña. Luego copia la URL de exportación de Expedia y agrégala en la tarjeta de <strong>Importar Calendarios Externos</strong>.
      </div>
    </div>
  );
}
