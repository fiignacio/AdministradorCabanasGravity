import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

const FORMULA_PREFIX_PATTERN = /^[\t\r ]*[=+\-@]/;

/**
 * Neutralizes spreadsheet formula injection (DDE/Excel) and escapes quotes
 * according to RFC 4180 for safe CSV cell serialization.
 *
 * @param {unknown} value - Raw cell value from reservation or referrer data.
 * @returns {string} Safely quoted CSV cell string.
 */
export const sanitizeCsvCell = (value) => {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = FORMULA_PREFIX_PATTERN.test(raw) ? `'${raw}` : raw;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
};

/**
 * Resolves the display name of a cabin from the catalog without throwing.
 *
 * @param {Array<{id: string, name: string}>} cabins - Cabin catalog.
 * @param {string} cabinId - Reservation cabin identifier.
 * @returns {string} Cabin display name or fallback label.
 */
const resolveCabinName = (cabins, cabinId) => {
  const found = (cabins || []).find((cabin) => String(cabin.id) === String(cabinId));
  return found?.name || 'Sin asignar';
};

/**
 * Formats a numeric CLP amount for PDF tables.
 *
 * @param {number|string} amount - Amount to format.
 * @returns {string} Formatted Chilean Peso string.
 */
const formatClp = (amount) => `$${Number(amount || 0).toLocaleString('es-CL')}`;

/**
 * Exports referrer settlements as a UTF-8 CSV file safe against CSV Formula Injection.
 *
 * @param {object} params - Export parameters.
 * @param {Array<object>} params.referrers - Referrers list.
 * @param {Array<object>} params.reservations - Filtered reservations list.
 * @param {Array<object>} params.cabins - Cabins catalog.
 * @param {string} params.selectedMonth - Selected month key.
 * @param {string} params.selectedYear - Selected year string.
 * @returns {void}
 */
export const exportReferrersCsv = ({
  referrers,
  reservations,
  cabins,
  selectedMonth,
  selectedYear
}) => {
  const headers = ['Referente', 'Cliente', 'Cabaña', 'Fecha Inicio', 'Fecha Fin', 'Monto Total', 'Estado'];
  const rows = [];

  (referrers || []).forEach((referrer) => {
    const referrerBookings = (reservations || []).filter((res) => res.referrerId === referrer.id);
    referrerBookings.forEach((res) => {
      rows.push(
        [
          sanitizeCsvCell(referrer.name),
          sanitizeCsvCell(res.clientName),
          sanitizeCsvCell(resolveCabinName(cabins, res.cabinId)),
          sanitizeCsvCell(res.startDate),
          sanitizeCsvCell(res.endDate),
          sanitizeCsvCell(Number(res.totalCost || 0)),
          sanitizeCsvCell(res.referrerStatus === 'paid' ? 'Cobrado' : 'Pendiente')
        ].join(',')
      );
    });
  });

  const csvBody = `\uFEFF${[headers.map(sanitizeCsvCell).join(','), ...rows].join('\r\n')}`;
  const blob = new Blob([csvBody], { type: 'text/csv;charset=utf-8;' });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = `Referentes_${selectedMonth}_${selectedYear}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(blobUrl);
};

/**
 * Renders a single referrer section inside a jsPDF document without using HTML/innerHTML,
 * completely eliminating Stored XSS vectors from untrusted client names.
 *
 * @param {jsPDF} doc - Target jsPDF instance.
 * @param {object} referrer - Referrer record.
 * @param {Array<object>} referrerBookings - Reservations associated with this referrer.
 * @param {Array<object>} cabins - Cabins catalog.
 * @param {number} startY - Current Y coordinate on the page.
 * @returns {number} Next Y coordinate after rendering this section.
 */
const renderReferrerPdfSection = (doc, referrer, referrerBookings, cabins, startY) => {
  let cursorY = startY;
  if (cursorY > 235) {
    doc.addPage();
    cursorY = 20;
  }

  const totalCollected = referrerBookings
    .filter((res) => res.referrerStatus === 'paid')
    .reduce((sum, res) => sum + Number(res.totalCost || 0), 0);
  const totalPending = referrerBookings
    .filter((res) => res.referrerStatus !== 'paid')
    .reduce((sum, res) => sum + Number(res.totalCost || 0), 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(44, 62, 80);
  doc.text(String(referrer.name || 'Referente'), 14, cursorY);

  cursorY += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  const contactLine = `Contacto: ${referrer.phone || 'S/T'}${referrer.email ? ` | ${referrer.email}` : ''}`;
  doc.text(contactLine, 14, cursorY);

  cursorY += 5;
  doc.setTextColor(22, 163, 74);
  doc.text(`Cobrado: ${formatClp(totalCollected)}`, 14, cursorY);
  doc.setTextColor(211, 84, 0);
  doc.text(`Pendiente: ${formatClp(totalPending)}`, 75, cursorY);

  const tableRows =
    referrerBookings.length > 0
      ? referrerBookings.map((res) => [
          String(res.clientName || 'Sin nombre'),
          resolveCabinName(cabins, res.cabinId),
          `${res.startDate || ''} al ${res.endDate || ''}`,
          formatClp(res.totalCost),
          res.referrerStatus === 'paid' ? 'Cobrado' : 'Pendiente'
        ])
      : [['Sin reservas en este período.', '', '', '', '']];

  autoTable(doc, {
    startY: cursorY + 3,
    head: [['Cliente', 'Cabaña', 'Fechas', 'Monto', 'Estado Pago']],
    body: tableRows,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [140, 90, 50], textColor: 255 },
    margin: { left: 14, right: 14 }
  });

  return (doc.lastAutoTable?.finalY || cursorY + 15) + 10;
};

/**
 * Generates and downloads a vector PDF settlement report for one or all referrers
 * using jsPDF + jspdf-autotable (zero innerHTML / zero XSS surface).
 *
 * @param {object} params - PDF report parameters.
 * @param {Array<object>} params.referrers - Referrers catalog.
 * @param {Array<object>} params.reservations - Filtered reservations list.
 * @param {Array<object>} params.cabins - Cabins catalog.
 * @param {string} params.monthName - Human-readable period month label.
 * @param {string} params.selectedMonth - Selected month key.
 * @param {string} params.selectedYear - Selected year string.
 * @param {string|null} [params.referrerId] - Optional referrer ID for individual export.
 * @returns {void}
 */
export const exportReferrersPdf = ({
  referrers,
  reservations,
  cabins,
  monthName,
  selectedMonth,
  selectedYear,
  referrerId = null
}) => {
  const doc = new jsPDF({ unit: 'mm', format: 'letter', orientation: 'portrait' });
  const targetReferrers = referrerId
    ? (referrers || []).filter((ref) => ref.id === referrerId)
    : referrers || [];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(140, 90, 50);
  doc.text('Cabañas Manuara — Cuadre de Referentes y Agencias', 14, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Período: ${monthName} ${selectedYear}`, 14, 24);
  doc.setDrawColor(140, 90, 50);
  doc.line(14, 27, 202, 27);

  let cursorY = 34;
  if (targetReferrers.length === 0) {
    doc.text('No hay referentes registrados para exportar.', 14, cursorY);
  } else {
    targetReferrers.forEach((referrer) => {
      const bookings = (reservations || []).filter((res) => res.referrerId === referrer.id);
      cursorY = renderReferrerPdfSection(doc, referrer, bookings, cabins, cursorY);
    });
  }

  const scopeLabel = referrerId ? 'Individual' : 'General';
  doc.save(`Referentes_${scopeLabel}_${selectedMonth}_${selectedYear}.pdf`);
};
