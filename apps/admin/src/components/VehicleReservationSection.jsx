import { getNextDayStr } from '../utils/dateUtils';

/**
 * Modular section inside ReservationModal to configure optional vehicle inclusion,
 * stay scope (full stay vs. custom date range), daily rate, and editable final cost.
 */
const VehicleReservationSection = ({
  hasVehicle,
  onToggleHasVehicle,
  vehicleScope,
  onChangeScope,
  stayStartDate,
  stayEndDate,
  vehicleStartDate,
  vehicleEndDate,
  onChangeStartDate,
  onChangeEndDate,
  vehicleDays,
  vehicleDailyRate,
  onChangeDailyRate,
  calculatedVehicleCost,
  vehicleTotalCost,
  isManualVehicleCost,
  onChangeManualVehicleCost,
  onResetManualVehicleCost,
  vehicleDetail,
  onChangeDetail
}) => (
  <div
    className="form-group"
    style={{
      marginTop: '1.5rem',
      borderTop: '1px solid var(--glass-border)',
      paddingTop: '1rem'
    }}
  >
    <label
      className="form-label"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        cursor: 'pointer',
        fontSize: '1rem',
        fontWeight: 600,
        marginBottom: '0.25rem'
      }}
    >
      <input
        type="checkbox"
        name="hasVehicle"
        checked={hasVehicle}
        onChange={(e) => onToggleHasVehicle(e.target.checked)}
      />
      <span>🚗 ¿Tiene vehículo?</span>
    </label>
    <small
      style={{
        color: 'var(--text-secondary)',
        display: 'block',
        marginBottom: hasVehicle ? '0.85rem' : '0'
      }}
    >
      Quedará registrado automáticamente como nota en esta misma reserva (no altera el monto de cabaña en reportes).
    </small>

    {hasVehicle && (
      <div
        style={{
          background: 'rgba(59, 130, 246, 0.05)',
          border: '1px solid rgba(59, 130, 246, 0.2)',
          borderRadius: '10px',
          padding: '1rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.9rem'
        }}
      >
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">Período del vehículo</label>
          <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
              <input
                type="radio"
                name="vehicleScope"
                value="full_stay"
                checked={vehicleScope === 'full_stay'}
                onChange={() => onChangeScope('full_stay')}
              />
              <span>
                Estancia completa
                {stayStartDate && stayEndDate ? ` (${stayStartDate} al ${stayEndDate})` : ''}
              </span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
              <input
                type="radio"
                name="vehicleScope"
                value="custom_range"
                checked={vehicleScope === 'custom_range'}
                onChange={() => onChangeScope('custom_range')}
              />
              <span>Rango específico de fechas</span>
            </label>
          </div>
        </div>

        {vehicleScope === 'custom_range' && (
          <>
            <div className="form-row">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label htmlFor="vehicle-start-date" className="form-label">Inicio Vehículo</label>
                <input
                  id="vehicle-start-date"
                  type="date"
                  name="vehicleStartDate"
                  className="form-input"
                  value={vehicleStartDate}
                  onChange={(e) => onChangeStartDate(e.target.value)}
                  required
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label htmlFor="vehicle-end-date" className="form-label">Fin Vehículo</label>
                <input
                  id="vehicle-end-date"
                  type="date"
                  name="vehicleEndDate"
                  className="form-input"
                  value={vehicleEndDate}
                  min={vehicleStartDate ? getNextDayStr(vehicleStartDate) : undefined}
                  onChange={(e) => onChangeEndDate(e.target.value)}
                  required
                />
              </div>
            </div>
            {stayStartDate &&
              stayEndDate &&
              vehicleStartDate &&
              vehicleEndDate &&
              (vehicleStartDate < stayStartDate || vehicleEndDate > stayEndDate) && (
                <small
                  role="status"
                  style={{
                    color: '#b7950b',
                    background: 'rgba(241, 196, 15, 0.14)',
                    border: '1px solid rgba(241, 196, 15, 0.35)',
                    borderRadius: '6px',
                    padding: '0.4rem 0.6rem',
                    fontWeight: 600
                  }}
                >
                  ⚠️ Las fechas del vehículo están fuera del rango de la estadía de la cabaña.
                </small>
              )}
          </>
        )}

        <div className="form-row">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="vehicle-daily-rate" className="form-label">Valor Diario ($)</label>
            <input
              id="vehicle-daily-rate"
              type="number"
              name="vehicleDailyRate"
              min="0"
              className="form-input"
              value={vehicleDailyRate}
              onChange={(e) => onChangeDailyRate(Math.max(0, Number(e.target.value) || 0))}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="vehicle-total-cost" className="form-label">Valor Final Vehículo ($)</label>
            <input
              id="vehicle-total-cost"
              type="number"
              name="vehicleTotalCost"
              min="0"
              className="form-input"
              style={{ fontWeight: 'bold', color: 'var(--accent-primary)' }}
              value={vehicleTotalCost}
              onChange={(e) => onChangeManualVehicleCost(Math.max(0, Number(e.target.value) || 0))}
            />
          </div>
        </div>

        <small style={{ color: 'var(--text-secondary)', display: 'block', marginTop: '-0.35rem' }}>
          Cálculo automático:{' '}
          <strong>
            {vehicleDays} {vehicleDays === 1 ? 'día' : 'días'}
          </strong>{' '}
          × ${Number(vehicleDailyRate || 0).toLocaleString('es-CL')} ={' '}
          <strong>${calculatedVehicleCost.toLocaleString('es-CL')}</strong>
          {isManualVehicleCost && (
            <span style={{ marginLeft: '8px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <strong style={{ color: 'var(--success)' }}>🏷️ Valor editado</strong>
              <button
                type="button"
                onClick={onResetManualVehicleCost}
                className="btn btn-sm btn-secondary"
                style={{ padding: '2px 8px', fontSize: '0.75rem' }}
              >
                Restaurar cálculo
              </button>
            </span>
          )}
        </small>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label htmlFor="vehicle-detail-input" className="form-label">
            Detalle del vehículo (opcional)
          </label>
          <input
            id="vehicle-detail-input"
            type="text"
            name="vehicleDetail"
            className="form-input"
            maxLength={120}
            placeholder="Ej: Suzuki Jimny, patente, traslado..."
            value={vehicleDetail}
            onChange={(e) => onChangeDetail(e.target.value)}
          />
        </div>
      </div>
    )}
  </div>
);

export default VehicleReservationSection;
