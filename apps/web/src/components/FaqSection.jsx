const FAQ_ITEMS = [
  {
    q: '¿El traslado desde el Aeropuerto Mataveri está incluido?',
    a: 'Sí. Te recibimos directamente en el Aeropuerto Mataveri con el tradicional collar de flores de bienvenida y te trasladamos sin costo adicional hasta tu cabaña, tanto a tu llegada como al regreso.'
  },
  {
    q: '¿Cuáles son los horarios de Check-In y Check-Out?',
    a: 'El Check-In estándar es a partir de las 14:00 hrs y el Check-Out hasta las 11:00 hrs. Coordinamos la recepción en función de tu vuelo LATAM para darte la mayor comodidad.'
  },
  {
    q: '¿Qué requisitos se solicitan para ingresar a Rapa Nui?',
    a: 'Debes portar cédula de identidad o pasaporte vigente, completar el Formulario Único de Ingreso (FUI) del Ministerio del Interior y presentar tu reserva de alojamiento confirmada, documento que te enviamos al concretar tu estadía.'
  },
  {
    q: '¿Cómo se confirma definitivamente una reserva?',
    a: 'Al enviar tu solicitud desde el cotizador, tu reserva queda registrada en estado pendiente. Nuestro equipo revisa la disponibilidad y te contacta por WhatsApp para coordinar el abono del 50% vía transferencia o tarjeta.'
  }
];

/**
 * Accessible native <details>/<summary> FAQ accordion section.
 */
export default function FaqSection() {
  return (
    <section id="preguntas" className="editorial-section container" aria-labelledby="faq-heading">
      <div className="faq-split">
        <div>
          <p className="eyebrow">Información práctica</p>
          <h2 id="faq-heading" className="section-heading">Preguntas frecuentes antes de viajar</h2>
          <p className="editorial-body">
            Resolvemos las consultas habituales sobre traslados, horarios, requisitos de ingreso a la isla y el proceso de reserva.
          </p>
        </div>

        <div className="faq-accordion">
          {FAQ_ITEMS.map((item) => (
            <details key={item.q} className="faq-item">
              <summary className="faq-summary">{item.q}</summary>
              <div className="faq-answer">
                <p>{item.a}</p>
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
