import { Home, MapPin, Plane, ArrowUpRight } from 'lucide-react';

/**
 * Displays location map embed and proximity landmarks in Hanga Roa.
 */
export default function LocationSection({ brandName }) {
  return (
    <section id="ubicacion" className="editorial-band" aria-labelledby="location-heading">
      <div className="container">
        <header className="section-bar">
          <div>
            <p className="eyebrow">Hanga Roa</p>
            <h2 id="location-heading" className="section-heading">Dónde estamos ubicados</h2>
          </div>
          <a
            href="https://www.google.com/maps/search/?api=1&query=Caba%C3%B1as+Manuara+Hanga+Roa+Rapa+Nui"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-editorial-link"
          >
            <span>Abrir en Google Maps</span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </header>

        <div className="location-split">
          <div className="map-frame">
            <iframe
              title={`Mapa de ubicación de ${brandName} en Hanga Roa, Rapa Nui`}
              src="https://maps.google.com/maps?q=Caba%C3%B1as%20Manuara%2C%20Avareipua%2C%20Hanga%20Roa%2C%20Isla%20de%20Pascua&t=&z=16&ie=UTF8&iwloc=&output=embed"
              width="600"
              height="420"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>

          <dl className="proximity-ledger">
            <div className="proximity-row">
              <dt><Plane size={18} aria-hidden="true" /><span>Aeropuerto Mataveri</span></dt>
              <dd>A 3 minutos del recinto, con traslado gratuito incluido.</dd>
            </div>
            <div className="proximity-row">
              <dt><MapPin size={18} aria-hidden="true" /><span>Caleta Hanga Piko</span></dt>
              <dd>A pocos minutos a pie para ver el atardecer y actividades marinas.</dd>
            </div>
            <div className="proximity-row">
              <dt><Home size={18} aria-hidden="true" /><span>Centro de Hanga Roa</span></dt>
              <dd>Acceso cercano a restaurantes, supermercados y feria artesanal.</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
