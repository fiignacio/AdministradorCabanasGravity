import { useId } from 'react';
import { format, addDays, parseISO } from 'date-fns';
import { CheckCircle2, AlertCircle, Send, ShieldCheck, Moon, Info } from 'lucide-react';
import { getHighSeasonText, getLowSeasonText } from '@cabanas/shared';

/**
 * Interactive real-time availability and pricing calculator section.
 */
export default function BookingSection({ quote, brandName }) {
  const carHintId = useId();
  const {
    today,
    cabins,
    cars,
    seasonConfig,
    dateMode,
    setDateMode,
    seasonType,
    setSeasonType,
    customNights,
    setCustomNights,
    startDateStr,
    setStartDateStr,
    endDateStr,
    setEndDateStr,
    sDate,
    nights,
    adults,
    setAdults,
    childrenCount,
    setChildrenCount,
    babiesCount,
    setBabiesCount,
    payingGuests,
    totalGuests,
    selectedCabinId,
    setSelectedCabinId,
    selectedCarId,
    setSelectedCarId,
    carRentalMode,
    setCarRentalMode,
    carStartDateStr,
    setCarStartDateStr,
    carEndDateStr,
    setCarEndDateStr,
    carSDate,
    carEffectiveStartStr,
    carEffectiveEndStr,
    carDays,
    isHighSeason,
    isCabinAvailable,
    isCarAvailable,
    activeCabin,
    activeCabinIsAvailable,
    activeCabinExceedsCapacity,
    cabinTotalCost,
    activeCar,
    activeCarIsAvailable,
    carTotalCost,
    grandTotal,
    deposit50,
    clientName,
    setClientName,
    handleOpenRequestModal
  } = quote;

  return (
    <section id="cotizador" className="editorial-section container" aria-labelledby="booking-heading">
      <header className="section-bar">
        <div>
          <p className="eyebrow">Reserva directa</p>
          <h2 id="booking-heading" className="section-heading">
            Disponibilidad y cotización en vivo
          </h2>
        </div>
        <p className="section-aside">
          Tarifas sincronizadas en tiempo real. Sin cobro automático ni comisiones de plataformas.
        </p>
      </header>

      <div className="booking-desk">
        <div className="booking-controls-panel">
          <div className="booking-step">
            <h3 className="step-heading">
              <span className="step-index">1</span>
              <span>Fechas y pasajeros</span>
            </h3>

            <div className="segmented-control" role="group" aria-label="Modo de cotización">
              <button
                type="button"
                className={`segment-btn ${dateMode === 'dates' ? 'is-active' : ''}`}
                aria-pressed={dateMode === 'dates'}
                onClick={() => setDateMode('dates')}
              >
                Fechas exactas
              </button>
              <button
                type="button"
                className={`segment-btn ${dateMode === 'season' ? 'is-active' : ''}`}
                aria-pressed={dateMode === 'season'}
                onClick={() => setDateMode('season')}
              >
                Estimar por temporada
              </button>
            </div>

            {dateMode === 'dates' ? (
              <div className="field-pair">
                <div className="field">
                  <label htmlFor="stay-checkin" className="field-label">Llegada (Check-In)</label>
                  <input
                    id="stay-checkin"
                    type="date"
                    className="field-input"
                    value={startDateStr}
                    min={today}
                    onChange={(e) => {
                      const newStart = e.target.value;
                      if (!newStart) return;
                      setStartDateStr(newStart);
                      if (newStart >= endDateStr) {
                        const newEnd = format(addDays(parseISO(newStart), 1), 'yyyy-MM-dd');
                        setEndDateStr(newEnd);
                        if (carRentalMode === 'stay') {
                          setCarStartDateStr(newStart);
                          setCarEndDateStr(newEnd);
                        }
                      } else if (carRentalMode === 'stay') {
                        setCarStartDateStr(newStart);
                      }
                    }}
                  />
                </div>

                <div className="field">
                  <label htmlFor="stay-checkout" className="field-label">Salida (Check-Out)</label>
                  <input
                    id="stay-checkout"
                    type="date"
                    className="field-input"
                    value={endDateStr}
                    min={format(addDays(sDate, 1), 'yyyy-MM-dd')}
                    onChange={(e) => {
                      const newEnd = e.target.value;
                      if (!newEnd) return;
                      setEndDateStr(newEnd);
                      if (carRentalMode === 'stay') setCarEndDateStr(newEnd);
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="field-pair">
                <div className="field">
                  <label htmlFor="season-select" className="field-label">Temporada estimada</label>
                  <select
                    id="season-select"
                    className="field-input"
                    value={seasonType}
                    onChange={(e) => setSeasonType(e.target.value)}
                  >
                    <option value="low">Temporada Baja ({getLowSeasonText(seasonConfig)})</option>
                    <option value="high">Temporada Alta ({getHighSeasonText(seasonConfig)})</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="custom-nights" className="field-label">Cantidad de noches</label>
                  <div className="stepper-inline">
                    <button
                      type="button"
                      className="stepper-btn"
                      aria-label="Disminuir noches"
                      onClick={() => setCustomNights(Math.max(1, customNights - 1))}
                    >
                      −
                    </button>
                    <input
                      id="custom-nights"
                      type="number"
                      className="field-input stepper-number-input"
                      value={customNights}
                      min={1}
                      onChange={(e) => setCustomNights(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    />
                    <button
                      type="button"
                      className="stepper-btn"
                      aria-label="Aumentar noches"
                      onClick={() => setCustomNights(customNights + 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            )}

            <p className="stay-meta-pill">
              <Moon size={15} aria-hidden="true" />
              <span>
                <strong>{nights}</strong> {nights === 1 ? 'noche' : 'noches'} ·{' '}
                {isHighSeason
                  ? seasonConfig?.highSeasonName || 'Temporada Alta'
                  : seasonConfig?.lowSeasonName || 'Temporada Baja'}
              </span>
            </p>

            <fieldset className="pax-fieldset">
              <legend className="field-label">Huéspedes</legend>
              <div className="pax-grid">
                <div className="pax-tile">
                  <span className="pax-name">Adultos</span>
                  <div className="pax-controls">
                    <button type="button" className="stepper-btn" aria-label="Disminuir adultos" onClick={() => setAdults(Math.max(1, adults - 1))}>−</button>
                    <span className="pax-count" aria-live="polite">{adults}</span>
                    <button type="button" className="stepper-btn" aria-label="Aumentar adultos" onClick={() => setAdults(adults + 1)}>+</button>
                  </div>
                </div>
                <div className="pax-tile">
                  <span className="pax-name">Niños</span>
                  <div className="pax-controls">
                    <button type="button" className="stepper-btn" aria-label="Disminuir niños" onClick={() => setChildrenCount(Math.max(0, childrenCount - 1))}>−</button>
                    <span className="pax-count" aria-live="polite">{childrenCount}</span>
                    <button type="button" className="stepper-btn" aria-label="Aumentar niños" onClick={() => setChildrenCount(childrenCount + 1)}>+</button>
                  </div>
                </div>
                <div className="pax-tile">
                  <span className="pax-name">Bebés</span>
                  <div className="pax-controls">
                    <button type="button" className="stepper-btn" aria-label="Disminuir bebés" onClick={() => setBabiesCount(Math.max(0, babiesCount - 1))}>−</button>
                    <span className="pax-count" aria-live="polite">{babiesCount}</span>
                    <button type="button" className="stepper-btn" aria-label="Aumentar bebés" onClick={() => setBabiesCount(babiesCount + 1)}>+</button>
                  </div>
                </div>
              </div>
            </fieldset>
          </div>

          <hr className="editorial-rule" />

          <div className="booking-step">
            <h3 className="step-heading">
              <span className="step-index">2</span>
              <span>Alojamiento</span>
            </h3>

            <div className="field">
              <label htmlFor="cabin-select" className="field-label">Elegir cabaña</label>
              <select
                id="cabin-select"
                className="field-input"
                value={selectedCabinId}
                onChange={(e) => setSelectedCabinId(e.target.value)}
              >
                <option value="all">Asignar la mejor cabaña disponible automáticamente</option>
                {cabins.map((cabin) => {
                  const avail = isCabinAvailable(cabin.id);
                  return (
                    <option key={cabin.id} value={cabin.id}>
                      {cabin.name} (hasta {cabin.maxCapacity} pax) — {avail ? 'Disponible' : 'Sin disponibilidad'}
                    </option>
                  );
                })}
              </select>
            </div>

            {activeCabin && (
              <div
                className={`availability-banner ${activeCabinIsAvailable ? 'is-available' : 'is-unavailable'}`}
                role="status"
                aria-live="polite"
              >
                {activeCabinIsAvailable ? (
                  <>
                    <CheckCircle2 size={20} aria-hidden="true" />
                    <div>
                      <strong>Disponible para tus fechas</strong>
                      <p>{activeCabin.name} · Capacidad recomendada de hasta {activeCabin.maxCapacity} personas.</p>
                    </div>
                  </>
                ) : (
                  <>
                    <AlertCircle size={20} aria-hidden="true" />
                    <div>
                      <strong>Sin disponibilidad en ese rango</strong>
                      <p>Prueba con otra cabaña de la lista o ajusta las fechas de llegada y salida.</p>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          <hr className="editorial-rule" />

          <div className="booking-step">
            <h3 className="step-heading">
              <span className="step-index">3</span>
              <span>Arriendo de vehículo (opcional)</span>
            </h3>

            {cars.length > 0 ? (
              <div className="field">
                <label htmlFor="car-select" className="field-label">Agregar vehículo a tu estadía</label>
                <span id={carHintId} className="field-hint">
                  La disponibilidad final del vehículo se confirma junto a tu solicitud.
                </span>
                <select
                  id="car-select"
                  className="field-input"
                  aria-describedby={carHintId}
                  value={selectedCarId}
                  onChange={(e) => setSelectedCarId(e.target.value)}
                >
                  <option value="none">Sin arriendo de vehículo</option>
                  {cars.map((car) => {
                    const avail = isCarAvailable(car.id, carEffectiveStartStr, carEffectiveEndStr);
                    return (
                      <option key={car.id} value={car.id} disabled={!avail}>
                        {car.name} — ${Number(car.dailyRate || 0).toLocaleString('es-CL')}/día
                        {avail ? ' (Disponible)' : ' (Ocupado en esas fechas)'}
                      </option>
                    );
                  })}
                </select>

                {selectedCarId !== 'none' && (
                  <div className="car-dates-box">
                    <fieldset className="radio-group">
                      <legend className="field-label">Período del vehículo</legend>
                      <div className="radio-options">
                        <label className="radio-option">
                          <input type="radio" name="carMode" value="stay" checked={carRentalMode === 'stay'} onChange={() => setCarRentalMode('stay')} />
                          <span>Toda la estadía ({nights} {nights === 1 ? 'día' : 'días'})</span>
                        </label>
                        <label className="radio-option">
                          <input
                            type="radio"
                            name="carMode"
                            value="custom"
                            checked={carRentalMode === 'custom'}
                            onChange={() => {
                              setCarRentalMode('custom');
                              setCarStartDateStr(startDateStr);
                              setCarEndDateStr(endDateStr);
                            }}
                          />
                          <span>Fechas específicas</span>
                        </label>
                      </div>
                    </fieldset>

                    {carRentalMode === 'custom' && (
                      <div className="field-pair">
                        <div className="field">
                          <label htmlFor="car-start" className="field-label">Retiro del vehículo</label>
                          <input
                            id="car-start"
                            type="date"
                            className="field-input"
                            value={carStartDateStr}
                            min={today}
                            onChange={(e) => {
                              const newCarStart = e.target.value;
                              if (!newCarStart) return;
                              setCarStartDateStr(newCarStart);
                              if (newCarStart >= carEndDateStr) {
                                setCarEndDateStr(format(addDays(parseISO(newCarStart), 1), 'yyyy-MM-dd'));
                              }
                            }}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor="car-end" className="field-label">Devolución del vehículo</label>
                          <input
                            id="car-end"
                            type="date"
                            className="field-input"
                            value={carEndDateStr}
                            min={format(addDays(carSDate, 1), 'yyyy-MM-dd')}
                            onChange={(e) => { if (e.target.value) setCarEndDateStr(e.target.value); }}
                          />
                        </div>
                      </div>
                    )}

                    {activeCar && !activeCarIsAvailable && (
                      <p className="inline-error" role="alert">
                        <AlertCircle size={16} aria-hidden="true" />
                        <span>{activeCar.name} ya está reservado para las fechas indicadas.</span>
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <p className="field-hint">No hay vehículos registrados por el momento.</p>
            )}
          </div>
        </div>

        <aside className="booking-summary-panel" aria-label="Resumen de cotización">
          <div className="summary-card">
            <p className="eyebrow">Resumen estimado</p>
            <h3 className="summary-heading">
              {activeCabin ? activeCabin.name : 'Selecciona disponibilidad'}
            </h3>

            <dl className="summary-ledger">
              <div className="summary-line">
                <dt>
                  Alojamiento ({nights} {nights === 1 ? 'noche' : 'noches'}, {totalGuests}{' '}
                  {totalGuests === 1 ? 'persona' : 'personas'})
                </dt>
                <dd>${cabinTotalCost.toLocaleString('es-CL')}</dd>
              </div>
              {activeCar && (
                <div className="summary-line">
                  <dt>{activeCar.name} ({carDays} {carDays === 1 ? 'día' : 'días'})</dt>
                  <dd>${carTotalCost.toLocaleString('es-CL')}</dd>
                </div>
              )}
              <div className="summary-line summary-line-muted">
                <dt>Traslado Aeropuerto Mataveri</dt>
                <dd>Incluido</dd>
              </div>
            </dl>

            <div className="summary-total-block" aria-live="polite">
              <div className="summary-total-row">
                <span>Total estimado</span>
                <strong className="summary-amount">${grandTotal.toLocaleString('es-CL')}</strong>
              </div>
              <p className="summary-deposit">
                Abono sugerido del 50% al confirmar: <strong>${deposit50.toLocaleString('es-CL')}</strong>
              </p>
            </div>

            <div className="field">
              <label htmlFor="quick-client-name" className="field-label">Tu nombre (opcional)</label>
              <input
                id="quick-client-name"
                type="text"
                className="field-input"
                autoComplete="name"
                placeholder="Ej: Camila Rapa"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
              />
            </div>

            <button
              type="button"
              className="btn-booking-submit"
              onClick={handleOpenRequestModal}
              disabled={
                dateMode === 'dates' &&
                (!activeCabinIsAvailable ||
                  activeCabinExceedsCapacity ||
                  (selectedCarId !== 'none' && !activeCarIsAvailable))
              }
            >
              <Send size={18} aria-hidden="true" />
              <span>
                {dateMode === 'season' ? 'Elegir fechas exactas para reservar' : 'Solicitar pre-reserva'}
              </span>
            </button>

            {dateMode === 'season' && (
              <p className="summary-warning" role="status">
                <Info size={15} aria-hidden="true" />
                <span>
                  Modo estimativo: define fechas exactas de Check-In y Check-Out para registrar tu pre-reserva.
                </span>
              </p>
            )}

            {dateMode === 'dates' && activeCabinExceedsCapacity && (
              <p className="summary-warning" role="status">
                <AlertCircle size={15} aria-hidden="true" />
                <span>
                  Esta cabaña admite hasta {activeCabin?.maxCapacity} huéspedes (adultos + niños). Ajusta la cantidad o selecciona otra cabaña.
                </span>
              </p>
            )}

            {dateMode === 'dates' && !activeCabinIsAvailable && !activeCabinExceedsCapacity && (
              <p className="summary-warning" role="status">
                <AlertCircle size={15} aria-hidden="true" />
                <span>No hay cabañas disponibles con capacidad para {payingGuests} huéspedes en esas fechas.</span>
              </p>
            )}

            <p className="summary-guarantee">
              <ShieldCheck size={16} aria-hidden="true" />
              <span>Tu solicitud queda pendiente de confirmación manual por el equipo de {brandName}.</span>
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}
