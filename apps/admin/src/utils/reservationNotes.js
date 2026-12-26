const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const VEHICLE_NOTE_PREFIX_REGEX = /^🚗\s*Vehículo:\s*Sí(?:\s*(.*))?$/i;
const CUSTOM_RANGE_REGEX = /^(\d{4}-\d{2}-\d{2})\s+al\s+(\d{4}-\d{2}-\d{2})(?:\s*\((\d+)\s*d[ií]as?\))?$/i;
const FULL_STAY_REGEX = /^Estancia completa(?:\s*\((\d+)\s*d[ií]as?\))?$/i;
const CURRENCY_AMOUNT_REGEX = /^\$\s*([\d.,]+)$/;

const EMPTY_VEHICLE_STATE = {
  hasVehicle: false,
  scope: 'full_stay',
  startDate: '',
  endDate: '',
  days: null,
  totalCost: null,
  vehicleDetail: '',
  cleanNotes: ''
};

/**
 * Parses an ISO YYYY-MM-DD date string into a local midnight Date without UTC shift.
 *
 * @param {string | null | undefined} dateStr - ISO date string.
 * @returns {Date | null} Valid local Date or null if invalid.
 */
const parseIsoDateLocal = (dateStr) => {
  if (typeof dateStr !== 'string') return null;
  const match = dateStr.trim().match(ISO_DATE_REGEX);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
};

/**
 * Calculates vehicle rental days using date difference (endDate - startDate),
 * matching cabin nights semantics with a minimum of 1 day when dates are valid.
 *
 * @param {string | null | undefined} startDate - Start date in YYYY-MM-DD format.
 * @param {string | null | undefined} endDate - End date in YYYY-MM-DD format.
 * @returns {number} Positive day count, or 0 if range is incomplete or invalid.
 */
export const calculateVehicleDays = (startDate, endDate) => {
  const start = parseIsoDateLocal(startDate);
  const end = parseIsoDateLocal(endDate);
  if (!start || !end || end <= start) return 0;
  const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays);
};

/**
 * Calculates the automatic vehicle cost from day count and daily rate.
 *
 * @param {number} days - Number of vehicle days.
 * @param {number} dailyRate - Admin-configured or overridden daily rate.
 * @returns {number} Rounded non-negative total cost.
 */
export const calculateVehicleCost = (days, dailyRate) => {
  const safeDays = Number(days);
  const safeRate = Number(dailyRate);
  if (!Number.isFinite(safeDays) || !Number.isFinite(safeRate) || safeDays <= 0 || safeRate <= 0) {
    return 0;
  }
  return Math.round(safeDays * safeRate);
};

/**
 * Extracts structured vehicle metadata from a single matched vehicle note line.
 *
 * @param {string} remainder - Text immediately following "🚗 Vehículo: Sí".
 * @returns {Omit<typeof EMPTY_VEHICLE_STATE, 'cleanNotes'>} Parsed vehicle properties.
 */
const parseVehicleNoteRemainder = (remainder) => {
  const result = {
    hasVehicle: true,
    scope: 'full_stay',
    startDate: '',
    endDate: '',
    days: null,
    totalCost: null,
    vehicleDetail: ''
  };

  if (!remainder) return result;

  if (!remainder.startsWith('|')) {
    const legacyDetail = remainder.replace(/^(?:—|-|:)\s*/, '').trim();
    result.vehicleDetail = legacyDetail;
    return result;
  }

  const segments = remainder
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean);

  for (const segment of segments) {
    const [headPart, ...detailParts] = segment.split(/\s+—\s+/);
    const trimmedHead = headPart.trim();
    if (detailParts.length > 0) {
      result.vehicleDetail = detailParts.join(' — ').trim();
    }

    const customMatch = trimmedHead.match(CUSTOM_RANGE_REGEX);
    if (customMatch) {
      result.scope = 'custom_range';
      result.startDate = customMatch[1];
      result.endDate = customMatch[2];
      result.days = customMatch[3]
        ? Number(customMatch[3])
        : calculateVehicleDays(customMatch[1], customMatch[2]);
      continue;
    }

    const fullMatch = trimmedHead.match(FULL_STAY_REGEX);
    if (fullMatch) {
      result.scope = 'full_stay';
      result.days = fullMatch[1] ? Number(fullMatch[1]) : null;
      continue;
    }

    const priceMatch = trimmedHead.match(CURRENCY_AMOUNT_REGEX);
    if (priceMatch) {
      const digits = priceMatch[1].replace(/[^\d]/g, '');
      result.totalCost = digits ? Number(digits) : 0;
    }
  }

  return result;
};

/**
 * Extracts the structured vehicle note line from a reservation's notes field.
 *
 * Preserves backward compatibility with legacy lines (`🚗 Vehículo: Sí — detalle`)
 * while decoding scope, date range, day count, and vehicle total when present.
 *
 * @param {string | null | undefined} notes - Raw reservation notes stored in the database.
 * @returns {typeof EMPTY_VEHICLE_STATE} Parsed vehicle state and remaining free-text notes.
 */
export const parseVehicleNote = (notes) => {
  if (typeof notes !== 'string' || !notes.trim()) {
    return { ...EMPTY_VEHICLE_STATE };
  }

  let parsedVehicle = null;
  const remainingLines = [];

  for (const rawLine of notes.split(/\r?\n/)) {
    const match = rawLine.trim().match(VEHICLE_NOTE_PREFIX_REGEX);
    if (match) {
      parsedVehicle = parseVehicleNoteRemainder((match[1] || '').trim());
      continue;
    }
    remainingLines.push(rawLine);
  }

  const cleanNotes = remainingLines.join('\n').trim();
  if (!parsedVehicle) {
    return { ...EMPTY_VEHICLE_STATE, cleanNotes };
  }

  return { ...parsedVehicle, cleanNotes };
};

/**
 * Formats the canonical single-line vehicle note for a cabin reservation.
 *
 * Accepts either a plain detail string (legacy) or a structured vehicle configuration.
 *
 * @param {string | {
 *   scope?: 'full_stay' | 'custom_range',
 *   startDate?: string,
 *   endDate?: string,
 *   days?: number | null,
 *   totalCost?: number | null,
 *   vehicleDetail?: string
 * } | null | undefined} input - Vehicle detail string or structured configuration.
 * @returns {string} Formatted vehicle note line ready to persist inside `reservations.notes`.
 */
export const formatVehicleNoteLine = (input) => {
  if (typeof input === 'string' || input == null) {
    const normalizedDetail =
      typeof input === 'string' ? input.replace(/\s+/g, ' ').trim() : '';
    return normalizedDetail ? `🚗 Vehículo: Sí — ${normalizedDetail}` : '🚗 Vehículo: Sí';
  }

  const normalizedDetail =
    typeof input.vehicleDetail === 'string'
      ? input.vehicleDetail.replace(/\s+/g, ' ').trim()
      : '';
  const hasStructuredPricing =
    typeof input.totalCost === 'number' && Number.isFinite(input.totalCost) && input.totalCost >= 0;
  const hasStructuredScope = input.scope === 'custom_range' || Number(input.days) > 0;

  if (!hasStructuredPricing && !hasStructuredScope) {
    return normalizedDetail ? `🚗 Vehículo: Sí — ${normalizedDetail}` : '🚗 Vehículo: Sí';
  }

  const safeDays = Number(input.days) > 0 ? Math.round(Number(input.days)) : 0;
  const daysSuffix = safeDays > 0 ? ` (${safeDays} ${safeDays === 1 ? 'día' : 'días'})` : '';
  const scopeLabel =
    input.scope === 'custom_range' && input.startDate && input.endDate
      ? `${input.startDate} al ${input.endDate}${daysSuffix}`
      : `Estancia completa${daysSuffix}`;

  const segments = ['🚗 Vehículo: Sí', scopeLabel];
  if (hasStructuredPricing) {
    segments.push(`$${Math.round(input.totalCost).toLocaleString('es-CL')}`);
  }

  const line = segments.join(' | ');
  return normalizedDetail ? `${line} — ${normalizedDetail}` : line;
};

/**
 * Merges or removes the structured vehicle note line inside a reservation's notes text.
 *
 * Idempotent: strips any prior vehicle note line before applying the requested state
 * so repeated edits never duplicate lines.
 *
 * @param {string | null | undefined} notes - Free-text reservation notes.
 * @param {boolean | {
 *   hasVehicle: boolean,
 *   scope?: 'full_stay' | 'custom_range',
 *   startDate?: string,
 *   endDate?: string,
 *   days?: number | null,
 *   totalCost?: number | null,
 *   vehicleDetail?: string
 * }} vehicleInput - Boolean flag (legacy) or full structured vehicle state.
 * @param {string | null | undefined} [vehicleDetail=''] - Optional detail when using boolean signature.
 * @returns {string} Combined notes text ready to persist in `reservations.notes`.
 */
export const applyVehicleNote = (notes, vehicleInput, vehicleDetail = '') => {
  const { cleanNotes } = parseVehicleNote(notes);

  if (typeof vehicleInput === 'boolean') {
    if (!vehicleInput) return cleanNotes;
    const legacyLine = formatVehicleNoteLine(vehicleDetail);
    return cleanNotes ? `${legacyLine}\n${cleanNotes}` : legacyLine;
  }

  if (!vehicleInput?.hasVehicle) {
    return cleanNotes;
  }

  const vehicleLine = formatVehicleNoteLine(vehicleInput);
  return cleanNotes ? `${vehicleLine}\n${cleanNotes}` : vehicleLine;
};

/**
 * Builds a clean, client-ready or internal cost summary separating cabin and vehicle amounts
 * plus their combined total when applicable.
 *
 * @param {object} params - Summary parameters.
 * @param {string} [params.businessName='Cabañas Manuara'] - Official business name.
 * @param {string} [params.clientName=''] - Guest name.
 * @param {string} [params.cabinName='Cabaña'] - Selected cabin name.
 * @param {string} [params.startDate=''] - Cabin stay start date.
 * @param {string} [params.endDate=''] - Cabin stay end date.
 * @param {number} [params.nights=0] - Stay night count.
 * @param {number} [params.cabinTotal=0] - Cabin negotiated total.
 * @param {number} [params.depositAmount=0] - Deposit recorded.
 * @param {object | null} [params.vehicleInfo=null] - Structured vehicle data.
 * @param {boolean} [params.includeVehicle=true] - Whether to include vehicle breakdown in output.
 * @returns {string} Plain-text formatted summary suitable for clipboard or WhatsApp.
 */
export const buildClientCostSummaryText = ({
  businessName = 'Cabañas Manuara',
  clientName = '',
  cabinName = 'Cabaña',
  startDate = '',
  endDate = '',
  nights = 0,
  cabinTotal = 0,
  depositAmount = 0,
  vehicleInfo = null,
  includeVehicle = true
}) => {
  const safeCabinTotal = Math.max(0, Number(cabinTotal || 0));
  const safeDeposit = Math.max(0, Number(depositAmount || 0));
  const showVehicle = Boolean(includeVehicle && vehicleInfo?.hasVehicle);
  const safeVehicleTotal = showVehicle ? Math.max(0, Number(vehicleInfo?.totalCost || 0)) : 0;
  const grandTotal = safeCabinTotal + safeVehicleTotal;
  const balance = Math.max(0, grandTotal - safeDeposit);

  const lines = [`*RESUMEN DE RESERVA - ${businessName.toUpperCase()}*`];
  if (clientName) lines.push(`👤 *Cliente:* ${clientName}`);
  lines.push(`🏡 *Alojamiento:* ${cabinName}`);
  if (startDate && endDate) {
    const nightsText = nights > 0 ? ` (${nights} ${nights === 1 ? 'noche' : 'noches'})` : '';
    lines.push(`📅 *Estadía:* ${startDate} al ${endDate}${nightsText}`);
  }
  lines.push('');
  lines.push(`🏡 *Valor Cabaña:* $${safeCabinTotal.toLocaleString('es-CL')}`);

  if (showVehicle) {
    const periodLabel =
      vehicleInfo.scope === 'custom_range' && vehicleInfo.startDate && vehicleInfo.endDate
        ? `${vehicleInfo.startDate} al ${vehicleInfo.endDate}`
        : 'Estancia completa';
    const daysText =
      Number(vehicleInfo.days) > 0
        ? `, ${vehicleInfo.days} ${Number(vehicleInfo.days) === 1 ? 'día' : 'días'}`
        : '';
    const detailText = vehicleInfo.vehicleDetail ? ` — ${vehicleInfo.vehicleDetail}` : '';
    lines.push(
      `🚗 *Valor Vehículo (${periodLabel}${daysText}):* $${safeVehicleTotal.toLocaleString('es-CL')}${detailText}`
    );
    lines.push(`💰 *Total General a Pagar:* $${grandTotal.toLocaleString('es-CL')}`);
  } else {
    lines.push(`💰 *Total a Pagar:* $${safeCabinTotal.toLocaleString('es-CL')}`);
  }

  if (safeDeposit > 0) {
    lines.push(`✅ *Abono registrado:* $${safeDeposit.toLocaleString('es-CL')}`);
    lines.push(`⏳ *Saldo pendiente:* $${balance.toLocaleString('es-CL')}`);
  }

  return lines.join('\n');
};
