import { Users, Check, ArrowUpRight } from 'lucide-react';

/**
 * Displays the real-time synced catalog of cabins with quick selection into the calculator.
 */
export default function CabinsSection({ cabins, onSelectCabin }) {
  return (
    <section id="cabanas" className="editorial-section container" aria-labelledby="cabins-heading">
      <header className="section-bar">
        <div>
          <p className="eyebrow">Alojamientos</p>
          <h2 id="cabins-heading" className="section-heading">
            Nuestras cabañas en Hanga Roa
          </h2>
        </div>
        <p className="section-aside">
          {cabins.length} {cabins.length === 1 ? 'unidad disponible' : 'unidades independientes'} para parejas, familias y grupos.
        </p>
      </header>

      <ul className="cabins-editorial-grid" role="list">
        {cabins.map((cabin) => (
          <li key={cabin.id} className="cabin-editorial-card">
            <div
              className="cabin-accent-rule"
              style={{ '--cabin-tint': cabin.color || 'var(--accent-primary)' }}
              aria-hidden="true"
            />
            <div className="cabin-card-top">
              <span className="cabin-capacity-tag">
                <Users size={14} aria-hidden="true" />
                <span>Hasta {cabin.maxCapacity} huéspedes</span>
              </span>
            </div>

            <h3 className="cabin-title">{cabin.name}</h3>
            <p className="cabin-summary">
              Espacio independiente rodeado de vegetación con terraza privada, estacionamiento y equipamiento completo para estadías cortas o prolongadas.
            </p>

            <ul className="cabin-perks" role="list">
              <li><Check size={15} aria-hidden="true" /><span>Cocina equipada y agua caliente continua</span></li>
              <li><Check size={15} aria-hidden="true" /><span>Traslado gratuito Aeropuerto Mataveri</span></li>
              <li><Check size={15} aria-hidden="true" /><span>WiFi y estacionamiento privado</span></li>
            </ul>

            <div className="cabin-card-cta">
              <a
                href="#cotizador"
                className="btn-card-select"
                onClick={() => onSelectCabin(cabin)}
              >
                <span>Cotizar {cabin.name}</span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
