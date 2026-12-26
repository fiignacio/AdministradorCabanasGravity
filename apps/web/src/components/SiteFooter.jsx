import { Phone, Mail, MapPin } from 'lucide-react';

/**
 * Editorial dark basalt footer with direct WhatsApp, email, and section links.
 */
export default function SiteFooter({ brandName, brandLogo, brandPhone, brandEmail, cleanPhoneDigits }) {
  return (
    <footer id="contacto" className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <img src={brandLogo} alt="" width="52" height="52" loading="lazy" className="footer-logo" />
            <h2 className="footer-brand-heading">{brandName}</h2>
            <p className="footer-description">
              Alojamiento independiente, arriendo de vehículos y hospitalidad local en Hanga Roa, Rapa Nui.
            </p>
          </div>

          <div className="footer-col">
            <h3>Contacto directo</h3>
            <ul className="footer-links" role="list">
              <li>
                <a href={`https://wa.me/${cleanPhoneDigits}`} target="_blank" rel="noopener noreferrer">
                  <Phone size={16} aria-hidden="true" />
                  <span>WhatsApp: {brandPhone}</span>
                </a>
              </li>
              <li>
                <a href={`mailto:${brandEmail}`}>
                  <Mail size={16} aria-hidden="true" />
                  <span>{brandEmail}</span>
                </a>
              </li>
              <li className="footer-address">
                <MapPin size={16} aria-hidden="true" />
                <span>Avareipua, Hanga Roa, Rapa Nui, Chile</span>
              </li>
            </ul>
          </div>

          <div className="footer-col">
            <h3>Navegación</h3>
            <ul className="footer-links" role="list">
              <li><a href="#cabanas">Nuestras cabañas</a></li>
              <li><a href="#movilidad">Vehículos y tours</a></li>
              <li><a href="#cotizador">Cotizador en vivo</a></li>
              <li><a href="#ubicacion">Ubicación en Hanga Roa</a></li>
            </ul>
          </div>
        </div>

        <div className="footer-legal">
          <p>© {new Date().getFullYear()} {brandName}. Todos los derechos reservados.</p>
        </div>
      </div>
    </footer>
  );
}
