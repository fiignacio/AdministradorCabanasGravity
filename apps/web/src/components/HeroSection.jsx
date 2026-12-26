import { Calendar, ArrowUpRight } from 'lucide-react';

/**
 * Full-bleed editorial hero banner for Cabañas Manuara.
 */
export default function HeroSection() {
  return (
    <section className="hero-editorial" aria-labelledby="hero-heading">
      <img
        src="/images/hero.jpg"
        alt="Cabaña de madera rodeada de vegetación tropical frente al océano y los moais al atardecer en Rapa Nui"
        width="1408"
        height="768"
        {...{ fetchpriority: 'high' }}
        className="hero-photo"
      />
      <div className="hero-scrim" aria-hidden="true" />

      <div className="hero-inner container">
        <div className="hero-copy">
          <p className="eyebrow eyebrow-light">Hanga Roa · Isla de Pascua</p>
          <h1 id="hero-heading" tabIndex={-1} className="hero-headline">
            Tu refugio tranquilo en el corazón de Rapa Nui
          </h1>
          <p className="hero-lead">
            Cabañas independientes completamente equipadas en un entorno tranquilo de Hanga Roa, con recepción y traslado gratuito desde el Aeropuerto Mataveri.
          </p>

          <div className="hero-cta-group">
            <a href="#cotizador" className="btn-editorial-primary">
              <Calendar size={18} aria-hidden="true" />
              <span>Cotizar estadía</span>
            </a>
            <a href="#cabanas" className="btn-editorial-ghost">
              <span>Ver cabañas</span>
              <ArrowUpRight size={17} aria-hidden="true" />
            </a>
          </div>
        </div>

        <dl className="hero-facts">
          <div className="hero-fact">
            <dt>Aeropuerto Mataveri</dt>
            <dd>Traslado ida y vuelta incluido</dd>
          </div>
          <div className="hero-fact">
            <dt>Alojamiento</dt>
            <dd>Cocina equipada, terraza y WiFi</dd>
          </div>
          <div className="hero-fact">
            <dt>Ubicación</dt>
            <dd>Hanga Roa, a 3 min del aeropuerto</dd>
          </div>
          <div className="hero-fact">
            <dt>Atención directa</dt>
            <dd>Confirmación sin intermediarios</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
