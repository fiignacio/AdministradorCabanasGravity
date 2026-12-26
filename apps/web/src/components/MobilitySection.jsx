import { Car, Compass } from 'lucide-react';

/**
 * Displays active rental vehicles and guided tours synchronized from Supabase.
 */
export default function MobilitySection({ cars, tours }) {
  return (
    <section id="movilidad" className="editorial-band" aria-labelledby="mobility-heading">
      <div className="container">
        <header className="section-bar">
          <div>
            <p className="eyebrow">Explora la isla</p>
            <h2 id="mobility-heading" className="section-heading">
              Arriendo de vehículos y excursiones
            </h2>
          </div>
          <p className="section-aside">
            Entrega directa en tus cabañas o en el aeropuerto, sin traslados extra.
          </p>
        </header>

        <div className="mobility-columns">
          <div className="mobility-block">
            <div className="mobility-block-head">
              <Car size={20} aria-hidden="true" />
              <h3>Flota disponible para arriendo</h3>
            </div>
            <p className="mobility-intro">
              Vehículos revisados y aptos para los caminos de Rapa Nui. Puedes añadir cualquiera directamente en tu cotización.
            </p>

            {cars.length > 0 ? (
              <ul className="catalog-ledger" role="list">
                {cars.map((car) => (
                  <li key={car.id} className="catalog-ledger-row">
                    <div>
                      <strong>{car.name}</strong>
                      <span className="catalog-sub">
                        {car.promoThresholdDays > 0 && car.promoDailyRate > 0
                          ? `Desde ${car.promoThresholdDays} días: $${Number(car.promoDailyRate).toLocaleString('es-CL')}/día`
                          : 'Entrega en cabaña o aeropuerto'}
                      </span>
                    </div>
                    <div className="catalog-price-col">
                      <span className="catalog-price">
                        ${Number(car.dailyRate || 0).toLocaleString('es-CL')}
                      </span>
                      <span className="catalog-unit">/ día</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mobility-empty">
                Consulta disponibilidad de vehículos al enviar tu pre-reserva.
              </p>
            )}
          </div>

          <div className="mobility-block">
            <div className="mobility-block-head">
              <Compass size={20} aria-hidden="true" />
              <h3>Excursiones con guías locales</h3>
            </div>
            <p className="mobility-intro">
              Recorre Ahu Tongariki, la cantera de Rano Raraku, la aldea ceremonial de Orongo y playa Anakena acompañado por guías acreditados.
            </p>

            {tours.length > 0 ? (
              <ul className="catalog-ledger" role="list">
                {tours.slice(0, 4).map((tour) => (
                  <li key={tour.id} className="catalog-ledger-row">
                    <div>
                      <strong>{tour.name}</strong>
                      <span className="catalog-sub">
                        {tour.duration || 'Consultar duración'}
                        {tour.description ? ` · ${tour.description}` : ''}
                      </span>
                    </div>
                    <div className="catalog-price-col">
                      <span className="catalog-price">
                        ${Number(tour.price || 0).toLocaleString('es-CL')}
                      </span>
                      <span className="catalog-unit">/ persona</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="tour-editorial-note">
                <p>
                  Coordinamos recorridos privados o grupales según los días de tu estadía y las condiciones climáticas de la isla.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
