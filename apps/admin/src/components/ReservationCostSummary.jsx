import { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { buildClientCostSummaryText } from '../utils/reservationNotes';

/**
 * Displays the itemized cost summary (cabin + optional vehicle + grand total)
 * for internal admin visibility or one-click clipboard copy for the guest.
 */
const ReservationCostSummary = ({
  businessName,
  clientName,
  cabinName,
  startDate,
  endDate,
  nights,
  cabinTotal,
  depositAmount,
  vehicleInfo
}) => {
  const [includeVehicleInCopy, setIncludeVehicleInCopy] = useState(true);
  const [copied, setCopied] = useState(false);

  const hasVehicle = Boolean(vehicleInfo?.hasVehicle);
  const vehicleTotal = hasVehicle ? Math.max(0, Number(vehicleInfo?.totalCost || 0)) : 0;
  const grandTotal = Math.max(0, Number(cabinTotal || 0)) + vehicleTotal;
  const safeDeposit = Math.max(0, Number(depositAmount || 0));
  const pendingBalance = Math.max(0, grandTotal - safeDeposit);

  const vehiclePeriodLabel =
    vehicleInfo?.scope === 'custom_range' && vehicleInfo?.startDate && vehicleInfo?.endDate
      ? `${vehicleInfo.startDate} al ${vehicleInfo.endDate}`
      : 'Estancia completa';

  const handleCopySummary = async () => {
    const summaryText = buildClientCostSummaryText({
      businessName,
      clientName,
      cabinName,
      startDate,
      endDate,
      nights,
      cabinTotal,
      depositAmount: safeDeposit,
      vehicleInfo,
      includeVehicle: hasVehicle && includeVehicleInCopy
    });

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summaryText);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Copia el resumen para el cliente:', summaryText);
    }
  };

  const copyButtonLabel = copied
    ? '¡Resumen copiado!'
    : !hasVehicle
      ? 'Copiar resumen para cliente'
      : includeVehicleInCopy
        ? 'Copiar resumen (Cabaña + Vehículo)'
        : 'Copiar resumen (Solo Cabaña)';

  return (
    <div
      data-testid="reservation-cost-summary"
      style={{
        marginTop: '1.5rem',
        background: 'var(--bg-secondary)',
        padding: '1rem',
        borderRadius: '10px',
        border: '1px solid var(--border-color)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.55rem'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
        <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-primary)' }}>
          Resumen de la Reserva
        </h3>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleCopySummary}
          style={{ padding: '4px 10px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
        >
          {copied ? <Check size={14} color="var(--success)" /> : <Copy size={14} />}
          {copyButtonLabel}
        </button>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1rem', color: 'var(--text-primary)' }}>
        <span>Valor Cabaña:</span>
        <strong>${Number(cabinTotal || 0).toLocaleString('es-CL')}</strong>
      </div>

      {hasVehicle && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.98rem', color: 'var(--text-primary)' }}>
            <span>
              🚗 Valor Vehículo ({vehiclePeriodLabel}
              {Number(vehicleInfo?.days) > 0
                ? `, ${vehicleInfo.days} ${Number(vehicleInfo.days) === 1 ? 'día' : 'días'}`
                : ''}
              ):
            </span>
            <strong>${vehicleTotal.toLocaleString('es-CL')}</strong>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '1.15rem',
              color: 'var(--success)',
              borderTop: '1px solid var(--border-color)',
              paddingTop: '0.5rem',
              marginTop: '0.15rem'
            }}
          >
            <span><strong>Total General a Pagar:</strong></span>
            <strong>${grandTotal.toLocaleString('es-CL')}</strong>
          </div>
        </>
      )}

      {!hasVehicle && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '1.15rem',
            color: 'var(--success)',
            borderTop: '1px solid var(--border-color)',
            paddingTop: '0.5rem',
            marginTop: '0.15rem'
          }}
        >
          <span><strong>Total a Pagar:</strong></span>
          <strong>${Number(cabinTotal || 0).toLocaleString('es-CL')}</strong>
        </div>
      )}

      {safeDeposit > 0 && grandTotal > 0 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '0.88rem',
            color: 'var(--text-secondary)'
          }}
        >
          <span>Abono: ${safeDeposit.toLocaleString('es-CL')}</span>
          <span>
            Saldo pendiente:{' '}
            <strong style={{ color: 'var(--danger)' }}>
              ${pendingBalance.toLocaleString('es-CL')}
            </strong>
          </span>
        </div>
      )}

      {hasVehicle && (
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            fontSize: '0.82rem',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            marginTop: '0.25rem'
          }}
        >
          <input
            type="checkbox"
            checked={includeVehicleInCopy}
            onChange={(e) => setIncludeVehicleInCopy(e.target.checked)}
          />
          <span>Incluir valor del vehículo al copiar el resumen para el cliente (desmarca para control interno)</span>
        </label>
      )}
    </div>
  );
};

export default ReservationCostSummary;
