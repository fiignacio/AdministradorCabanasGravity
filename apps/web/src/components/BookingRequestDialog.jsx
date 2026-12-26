import { useEffect, useId } from 'react';
import { format } from 'date-fns';
import { AlertCircle, Send, Info, X, FileCheck } from 'lucide-react';

/**
 * Native <dialog> modal for submitting pending public booking requests.
 */
export default function BookingRequestDialog({ dialogRef, onClose, quote }) {
  const dialogTitleId = useId();
  const phoneHintId = useId();
  const {
    activeCabin,
    activeCar,
    sDate,
    eDate,
    nights,
    carDays,
    grandTotal,
    clientName,
    setClientName,
    reqClientPhone,
    setReqClientPhone,
    reqEmail,
    setReqEmail,
    reqNotes,
    setReqNotes,
    isSubmitting,
    submitError,
    requestSuccess,
    handleConfirmRequest
  } = quote;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
    };
    dialog.addEventListener('close', handleClose);

    if ('closedBy' in HTMLDialogElement.prototype) {
      return () => dialog.removeEventListener('close', handleClose);
    }

    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onPointerDown = (e) => { pressedOutside = isOutside(e); };
    const onPointerUp = (e) => { if (pressedOutside && isOutside(e)) dialog.close(); };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [dialogRef]);

  return (
    <dialog ref={dialogRef} className="booking-dialog" {...{ closedby: 'any' }} aria-labelledby={dialogTitleId}>
      <div className="dialog-surface">
        <header className="dialog-header">
          <h1 id={dialogTitleId} className="dialog-title">
            {requestSuccess ? 'Solicitud registrada' : 'Completar solicitud de pre-reserva'}
          </h1>
          <button type="button" className="dialog-close-btn" onClick={onClose} aria-label="Cerrar ventana">
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        {requestSuccess ? (
          <div className="dialog-success">
            <FileCheck size={44} className="dialog-success-icon" aria-hidden="true" />
            <p className="dialog-success-lead">
              Tu solicitud quedó registrada en estado <strong>pendiente de aprobación</strong>.
              Abrimos WhatsApp con el resumen para acelerar el contacto con administración.
            </p>
            <div className="dialog-info-box">
              <Info size={18} aria-hidden="true" />
              <p>
                <strong>Confirmación manual:</strong> revisaremos la disponibilidad y te contactaremos
                por WhatsApp para coordinar el abono del 50% y emitir tu reserva definitiva.
              </p>
            </div>
            <button type="button" className="btn-booking-submit" onClick={onClose}>Entendido</button>
          </div>
        ) : (
          <form onSubmit={handleConfirmRequest} className="dialog-form" noValidate>
            {submitError && (
              <div className="dialog-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            <dl className="dialog-recap">
              <div><dt>Alojamiento</dt><dd>{activeCabin ? activeCabin.name : 'Cabaña'}</dd></div>
              <div>
                <dt>Estadía</dt>
                <dd>{format(sDate, 'dd/MM/yyyy')} al {format(eDate, 'dd/MM/yyyy')} ({nights} {nights === 1 ? 'noche' : 'noches'})</dd>
              </div>
              {activeCar && (
                <div><dt>Vehículo</dt><dd>{activeCar.name} ({carDays} {carDays === 1 ? 'día' : 'días'})</dd></div>
              )}
              <div className="dialog-recap-total">
                <dt>Total estimado</dt>
                <dd>${grandTotal.toLocaleString('es-CL')}</dd>
              </div>
            </dl>

            <div className="field">
              <label htmlFor="req-name" className="field-label">Nombre y apellido <span aria-hidden="true">*</span></label>
              <input id="req-name" type="text" className="field-input" autoComplete="name" autoFocus required placeholder="Ej: Camila Rapa" value={clientName} onChange={(e) => setClientName(e.target.value)} />
            </div>

            <div className="field">
              <label htmlFor="req-phone" className="field-label">Teléfono o WhatsApp <span aria-hidden="true">*</span></label>
              <span id={phoneHintId} className="field-hint">Incluye código de país para coordinar tu llegada y abono.</span>
              <input id="req-phone" type="tel" className="field-input" autoComplete="tel" aria-describedby={phoneHintId} required placeholder="+56 9 1234 5678" value={reqClientPhone} onChange={(e) => setReqClientPhone(e.target.value)} />
            </div>

            <div className="field">
              <label htmlFor="req-email" className="field-label">Correo electrónico (opcional)</label>
              <input id="req-email" type="email" className="field-input" autoComplete="email" placeholder="correo@ejemplo.com" value={reqEmail} onChange={(e) => setReqEmail(e.target.value)} />
            </div>

            <div className="field">
              <label htmlFor="req-notes" className="field-label">Notas o vuelo de llegada (opcional)</label>
              <textarea id="req-notes" className="field-input field-textarea" rows={2} placeholder="Ej: Vuelo LATAM LA841, necesitamos cuna de bebé..." value={reqNotes} onChange={(e) => setReqNotes(e.target.value)} />
            </div>

            <p className="dialog-notice">
              Esta solicitud guarda una pre-reserva en estado <strong>pendiente</strong>. No se realiza ningún cobro ni aprobación automática.
            </p>

            <div className="dialog-actions">
              <button type="button" className="btn-dialog-cancel" onClick={onClose} disabled={isSubmitting}>Cancelar</button>
              <button type="submit" className="btn-booking-submit" disabled={isSubmitting}>
                <Send size={17} aria-hidden="true" />
                <span>{isSubmitting ? 'Registrando...' : 'Enviar solicitud por WhatsApp'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
