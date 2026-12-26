import { formatSafeDate } from '../utils/dateUtils';
import { calculateReservationCost } from '../utils/pricing';

/**
 * Looks up a column value in a spreadsheet row object using normalized accent/symbol-insensitive matching.
 *
 * @param {Record<string, unknown>} row - Spreadsheet row object.
 * @param {string} targetKey - Normalized key substring to match.
 * @returns {unknown} Matched cell value or null.
 */
const findRowValue = (row, targetKey) => {
  const normalizedTarget = targetKey.toLowerCase().replace(/[^a-z0-9]/gi, '');
  for (const key of Object.keys(row || {})) {
    const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/gi, '');
    if (normalizedKey === normalizedTarget || normalizedKey.includes(normalizedTarget)) {
      return row[key];
    }
  }
  return null;
};

/**
 * Parses a date cell coming from Excel serial numbers, Date instances, or DD/MM/YYYY strings.
 *
 * @param {unknown} raw - Raw spreadsheet date value.
 * @returns {Date|null} Parsed local-noon Date or null if invalid.
 */
const parseSpreadsheetDate = (raw) => {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return new Date(raw.getFullYear(), raw.getMonth(), raw.getDate(), 12, 0, 0);
  }
  if (typeof raw === 'number' && !Number.isNaN(raw)) {
    const utcDate = new Date(Math.round((raw - 25569) * 86400 * 1000));
    return new Date(utcDate.getTime() + utcDate.getTimezoneOffset() * 60000 + 12 * 3600 * 1000);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    const parts = trimmed.split(/[/-]/);
    if (parts.length === 3) {
      if (parts[2].length === 4) {
        const parsed = new Date(`${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}T12:00:00`);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
      }
      if (parts[0].length === 4) {
        const parsed = new Date(`${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}T12:00:00`);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
      }
    }
  }
  return null;
};

/**
 * Resolves the best matching cabin ID for a raw cabin label from a spreadsheet.
 *
 * @param {unknown} cabinRaw - Raw cabin column value.
 * @param {Array<{id: string, name: string}>} cabins - Cabins catalog.
 * @returns {string|undefined} Matched cabin ID or first cabin fallback.
 */
const matchCabinId = (cabinRaw, cabins) => {
  const defaultId = cabins[0]?.id;
  if (!cabinRaw) return defaultId;

  const cleanRaw = String(cabinRaw).toLowerCase().replace(/[^a-z0-9]/gi, '');
  const sortedCabins = [...cabins].sort((a, b) => b.name.length - a.name.length);
  const matched = sortedCabins.find((cabin) => {
    const cleanName = cabin.name.toLowerCase().replace(/[^a-z0-9]/gi, '');
    return cleanName.length >= 4 && (cleanRaw.includes(cleanName) || cleanName.includes(cleanRaw));
  });
  return matched ? matched.id : defaultId;
};

/**
 * Parses raw numeric currency text (e.g. "$150.000") into a non-negative number.
 *
 * @param {unknown} rawValue - Raw cell value.
 * @returns {number} Parsed non-negative numeric value.
 */
const parseClpCell = (rawValue) => {
  if (!rawValue) return 0;
  const parsed = parseFloat(String(rawValue).replace(/\./g, '').replace(/[^0-9-]/g, ''));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

/**
 * Maps spreadsheet row objects into validated cabin reservation payloads without
 * silently discarding historical rows.
 *
 * @param {object} params - Mapping parameters.
 * @param {Array<Record<string, unknown>>} params.rows - Parsed spreadsheet rows.
 * @param {Array<object>} params.cabins - Cabin catalog.
 * @param {object} params.prices - Active pricing config.
 * @param {object} params.seasonConfig - Active season config.
 * @param {object} params.discountConfig - Active discount config.
 * @returns {{reservations: Array<object>, skippedCount: number}} Mapped reservations and skipped row count.
 */
export const mapSpreadsheetRowsToReservations = ({
  rows,
  cabins,
  prices,
  seasonConfig,
  discountConfig
}) => {
  const reservations = [];
  let skippedCount = 0;

  (rows || []).forEach((row) => {
    const startD = parseSpreadsheetDate(
      findRowValue(row, 'checkin') || findRowValue(row, 'llegada') || findRowValue(row, 'ingreso')
    );
    const endD = parseSpreadsheetDate(findRowValue(row, 'checkout') || findRowValue(row, 'salida'));

    if (!startD || !endD || endD <= startD) {
      skippedCount += 1;
      return;
    }

    const startDate = formatSafeDate(startD, 'yyyy-MM-dd');
    const endDate = formatSafeDate(endD, 'yyyy-MM-dd');
    const adults = Math.max(1, parseInt(findRowValue(row, 'adultos'), 10) || 1);
    const childrenCount = Math.max(
      0,
      parseInt(findRowValue(row, 'ninos') || findRowValue(row, 'ni'), 10) || 0
    );
    const babiesCount = Math.max(
      0,
      parseInt(findRowValue(row, 'bebes') || findRowValue(row, 'beb'), 10) || 0
    );

    const sheetPrice = parseClpCell(
      findRowValue(row, 'preciototal') || findRowValue(row, 'precio') || findRowValue(row, 'costo')
    );
    const calculatedCost = calculateReservationCost(
      startDate,
      endDate,
      adults,
      childrenCount,
      prices,
      seasonConfig,
      discountConfig
    );

    reservations.push({
      clientName:
        String(
          findRowValue(row, 'nombre') ||
            findRowValue(row, 'pasajero') ||
            findRowValue(row, 'cliente') ||
            'Importado desde planilla'
        ).trim(),
      cabinId: matchCabinId(
        findRowValue(row, 'tipodecabaa') || findRowValue(row, 'caba') || findRowValue(row, 'tipo'),
        cabins
      ),
      startDate,
      endDate,
      adults,
      childrenCount,
      babiesCount,
      flightIn: String(findRowValue(row, 'vuelodellegada') || findRowValue(row, 'vuelollegada') || ''),
      flightOut: String(findRowValue(row, 'vuelodesalida') || findRowValue(row, 'vuelosalida') || ''),
      totalCost: calculatedCost > 0 ? calculatedCost : sheetPrice,
      depositAmount: parseClpCell(findRowValue(row, 'abonopagado') || findRowValue(row, 'abono')),
      paymentMethod: String(findRowValue(row, 'estadodepago') || findRowValue(row, 'mediopago') || ''),
      status: 'confirmed',
      isBlock: false
    });
  });

  return { reservations, skippedCount };
};
