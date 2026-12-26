/**
 * Editorial hospitality section describing arrival, cabins, and mobility services.
 */
export default function HospitalitySection({ brandName }) {
  return (
    <section className="editorial-section container" aria-labelledby="hospitality-heading">
      <div className="editorial-split">
        <div className="editorial-split-lead">
          <p className="eyebrow">Hospitalidad pascuense</p>
          <h2 id="hospitality-heading" className="section-heading">
            Un espacio sereno para descansar después de recorrer la isla
          </h2>
          <p className="editorial-body">
            En {brandName} cuidamos cada detalle de tu llegada: desde el recibimiento en pista con el tradicional collar de flores hasta una estadía cómoda y tranquila en el corazón de Hanga Roa.
          </p>
        </div>

        <ol className="hospitality-ledger">
          <li>
            <span className="ledger-num" aria-hidden="true">01</span>
            <div>
              <h3>Recepción según tu vuelo LATAM</h3>
              <p>
                Te esperamos al aterrizar en el Aeropuerto Mataveri con collar de flores y te llevamos directo a tu cabaña, a solo tres minutos de distancia.
              </p>
            </div>
          </li>
          <li>
            <span className="ledger-num" aria-hidden="true">02</span>
            <div>
              <h3>Privacidad y entorno de jardín</h3>
              <p>
                Cabañas independientes en un sector tranquilo de Hanga Roa, con cocina equipada, agua caliente continua, terraza privada y estacionamiento.
              </p>
            </div>
          </li>
          <li>
            <span className="ledger-num" aria-hidden="true">03</span>
            <div>
              <h3>Atención directa y flexible</h3>
              <p>
                Cotiza en vivo sin intermediarios y coordina directamente con administración cada detalle de tu llegada y estadía en la isla.
              </p>
            </div>
          </li>
        </ol>
      </div>
    </section>
  );
}
