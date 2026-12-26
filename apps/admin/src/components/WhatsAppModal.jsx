import { useState, useMemo } from 'react';
import { X, MessageCircle, RefreshCw } from 'lucide-react';
import { generateWhatsAppLink, generateCabinMessage } from '../utils/whatsapp';
import { parseVehicleNote } from '../utils/reservationNotes';
import { useStore } from '../store/useStore';

const WhatsAppModal = ({ isOpen, onClose, reservation, contextName }) => {
  const { businessConfig } = useStore();
  const [template, setTemplate] = useState('confirmation');
  const [includeVehicle, setIncludeVehicle] = useState(true);
  const [customDraft, setCustomDraft] = useState({ key: '', text: null });

  const bName = businessConfig?.businessName || 'Cabañas Manuara';
  const vehicleInfo = useMemo(
    () => parseVehicleNote(reservation?.notes),
    [reservation?.notes]
  );
  const hasVehicleCost = Boolean(vehicleInfo.hasVehicle && Number(vehicleInfo.totalCost) > 0);
  const draftKey = `${reservation?.id || ''}:${template}:${contextName || ''}:${includeVehicle}`;

  const defaultMessage = useMemo(() => {
    if (!reservation) return '';
    return generateCabinMessage(reservation, contextName, template, bName, {
      includeVehicle: hasVehicleCost && includeVehicle,
      vehicleInfo
    });
  }, [reservation, contextName, template, bName, hasVehicleCost, includeVehicle, vehicleInfo]);

  if (!isOpen || !reservation) return null;

  const message = customDraft.key === draftKey && customDraft.text !== null
    ? customDraft.text
    : defaultMessage;

  const handleSend = () => {
    const link = generateWhatsAppLink(reservation.clientPhone, message);
    if (!link) {
      alert('El cliente no tiene un número de teléfono válido registrado.');
      return;
    }
    window.open(link, '_blank', 'noopener,noreferrer');
    onClose();
  };

  const handleRefresh = () => {
    setCustomDraft({ key: draftKey, text: null });
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content glass-panel" style={{ maxWidth: '600px' }}>
        <div className="modal-header">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
            <MessageCircle size={24} color="#25D366" />
            Enviar WhatsApp
          </h2>
          <button className="btn-icon" onClick={onClose}><X size={24} /></button>
        </div>

        <div style={{ marginBottom: '1.5rem', background: 'rgba(37, 211, 102, 0.05)', padding: '1rem', borderRadius: '12px', border: '1px solid rgba(37, 211, 102, 0.2)' }}>
          <div className="form-group" style={{ marginBottom: '0' }}>
            <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between', margin: 0 }}>
              Destinatario: <strong>{reservation.clientName} ({reservation.clientPhone || 'Sin número registrado'})</strong>
            </label>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Elegir Plantilla de Notificación</label>
          <select
            className="form-input"
            value={template}
            onChange={(e) => {
              setTemplate(e.target.value);
              setCustomDraft({ key: '', text: null });
            }}
          >
            <option value="confirmation">🏡 Confirmación de Estadía en Cabaña</option>
            <option value="checkin">✈️ Recordatorio de Check-In y Traslado</option>
            <option value="checkout">🏁 Recordatorio de Check-Out</option>
            <option value="payment">💰 Cobro de Saldo Pendiente</option>
          </select>
        </div>

        {hasVehicleCost && (template === 'confirmation' || template === 'payment') && (
          <div
            className="form-group"
            style={{
              background: 'rgba(59, 130, 246, 0.06)',
              border: '1px solid rgba(59, 130, 246, 0.2)',
              borderRadius: '10px',
              padding: '0.75rem 0.9rem'
            }}
          >
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                cursor: 'pointer',
                fontSize: '0.9rem',
                fontWeight: 600
              }}
            >
              <input
                type="checkbox"
                name="includeVehicleInWhatsApp"
                checked={includeVehicle}
                onChange={(e) => {
                  setIncludeVehicle(e.target.checked);
                  setCustomDraft({ key: '', text: null });
                }}
              />
              <span>
                🚗 Incluir valor del vehículo (${Number(vehicleInfo.totalCost).toLocaleString('es-CL')}) y total general en el mensaje
              </span>
            </label>
            <small className="text-secondary" style={{ display: 'block', marginTop: '4px' }}>
              Desmarca esta opción si el registro del vehículo es solo para control interno.
            </small>
          </div>
        )}

        <div className="form-group" style={{ position: 'relative' }}>
          <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            Mensaje a enviar
            <button
              type="button"
              className="btn-icon"
              style={{ padding: '4px' }}
              title="Restaurar texto original de la plantilla"
              onClick={handleRefresh}
            >
              <RefreshCw size={14} />
            </button>
          </label>
          <textarea
            className="form-input"
            rows={9}
            value={message}
            onChange={(e) => setCustomDraft({ key: draftKey, text: e.target.value })}
            style={{ fontFamily: 'inherit', resize: 'vertical' }}
          />
          <small className="text-secondary" style={{ display: 'block', marginTop: '0.5rem' }}>
            Puedes editar este texto libremente antes de enviarlo por WhatsApp.
          </small>
        </div>

        <div className="modal-footer" style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1.5rem' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
          <button
            type="button"
            className="btn btn-primary"
            style={{ backgroundColor: '#25D366', borderColor: '#25D366', color: 'white', display: 'flex', alignItems: 'center', gap: '8px' }}
            onClick={handleSend}
          >
            <MessageCircle size={18} />
            Abrir WhatsApp
          </button>
        </div>
      </div>
    </div>
  );
};

export default WhatsAppModal;
