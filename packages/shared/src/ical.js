export const ICAL_PROVIDERS = [
  { id: 'expedia', label: 'Expedia' },
  { id: 'booking', label: 'Booking.com' },
  { id: 'airbnb', label: 'Airbnb' },
  { id: 'vrbo', label: 'Vrbo' },
  { id: 'google', label: 'Google Calendar' },
  { id: 'other', label: 'Otro portal iCal' }
];

export const ICAL_PROVIDER_LABELS = Object.fromEntries(
  ICAL_PROVIDERS.map((provider) => [provider.id, provider.label])
);

const PRIVATE_IPV4_PATTERNS = [
  /^0\./,
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^192\.168\./,
  /^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./
];

const BLOCKED_HOST_SUFFIXES = ['.local', '.internal', '.localhost', '.home', '.lan'];

/**
 * Checks whether a hostname resolves syntactically to a private, loopback, or metadata IP/host.
 *
 * @param {string} hostname - Lowercased URL hostname without port.
 * @returns {boolean} True when the host must be blocked for SSRF protection.
 */
const isDisallowedHost = (hostname) => {
  const clean = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!clean || clean === 'localhost' || clean === '::1' || clean === '0.0.0.0') {
    return true;
  }
  if (BLOCKED_HOST_SUFFIXES.some((suffix) => clean.endsWith(suffix))) {
    return true;
  }
  if (PRIVATE_IPV4_PATTERNS.some((pattern) => pattern.test(clean))) {
    return true;
  }
  if (clean.includes(':') && (/^(fc|fd|fe80|::ffff:127\.|::ffff:10\.|::ffff:192\.168\.)/i.test(clean))) {
    return true;
  }
  return false;
};

/**
 * Validates an external iCal URL against HTTPS, credential, port, and SSRF rules.
 *
 * @param {string | null | undefined} rawUrl - Candidate external iCal feed URL.
 * @returns {{ valid: true, url: string } | { valid: false, error: string }} Validation result.
 */
export const validateIcalUrl = (rawUrl) => {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, error: 'Ingresa una URL de calendario iCal (.ics).' };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, error: 'La URL de calendario iCal no tiene un formato válido.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'La URL iCal debe utilizar protocolo seguro HTTPS.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'La URL iCal no puede incluir credenciales embebidas.' };
  }

  if (parsed.port && parsed.port !== '443') {
    return { valid: false, error: 'Solo se permite el puerto HTTPS estándar (443).' };
  }

  if (isDisallowedHost(parsed.hostname)) {
    return { valid: false, error: 'La URL apunta a una dirección local o privada no permitida.' };
  }

  return { valid: true, url: parsed.toString() };
};

/**
 * Unfolds RFC 5545 folded lines (CRLF/LF followed by a single space or horizontal tab).
 *
 * @param {string} rawIcs - Raw `.ics` calendar text.
 * @returns {string[]} Unfolded non-empty content lines.
 */
export const unfoldIcalLines = (rawIcs) => {
  if (typeof rawIcs !== 'string' || !rawIcs) return [];
  return rawIcs
    .replace(/\r\n[ \t]/g, '')
    .replace(/\n[ \t]/g, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
};

/**
 * Parses an RFC 5545 DATE or DATE-TIME value into a strict `YYYY-MM-DD` string.
 *
 * @param {string | null | undefined} rawValue - Raw DTSTART or DTEND property value.
 * @returns {string | null} Calendar date in `YYYY-MM-DD` format or null when invalid.
 */
export const parseIcalDate = (rawValue) => {
  if (typeof rawValue !== 'string') return null;
  const match = rawValue.trim().match(/^(\d{4})(\d{2})(\d{2})(?:T\d{6}Z?)?$/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  return `${match[1]}-${match[2]}-${match[3]}`;
};

/**
 * Returns the next calendar day in `YYYY-MM-DD` format (UTC-safe, no DST drift).
 *
 * @param {string} isoDate - Date in `YYYY-MM-DD` format.
 * @returns {string} Next day in `YYYY-MM-DD` format.
 */
const getNextIsoDay = (isoDate) => {
  const [y, m, d] = isoDate.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return next.toISOString().slice(0, 10);
};

/**
 * Unescapes RFC 5545 TEXT escapes (`\,`, `\;`, `\\`, `\n`) and strips control characters.
 *
 * @param {string} text - Raw iCal text value.
 * @param {number} [maxLength=120] - Maximum length of returned string.
 * @returns {string} Sanitized plain text.
 */
const sanitizeIcalText = (text, maxLength = 120) => {
  if (typeof text !== 'string') return '';
  const unescaped = text.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1');
  const printable = Array.from(unescaped)
    .map((ch) => {
      const code = ch.charCodeAt(0);
      return code < 32 || code === 127 ? ' ' : ch;
    })
    .join('');
  return printable.replace(/\s+/g, ' ').trim().slice(0, maxLength);
};

/**
 * Escapes RFC 5545 TEXT characters for safe `.ics` serialization.
 *
 * @param {string} text - Plain text string.
 * @returns {string} Escaped iCal TEXT value.
 */
const escapeIcalText = (text) =>
  String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');

/**
 * Parses an RFC 5545 `.ics` calendar string into normalized non-cancelled stay events.
 *
 * @param {string} rawIcs - Raw `.ics` payload downloaded from Expedia or another OTA.
 * @param {{ minEndDate?: string }} [options={}] - Optional filter to omit historical events ending before `minEndDate`.
 * @returns {Array<{ uid: string, startDate: string, endDate: string, summary: string }>} Normalized VEVENT list.
 */
export const parseIcalEvents = (rawIcs, options = {}) => {
  const lines = unfoldIcalLines(rawIcs);
  const events = [];
  let current = null;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      current = { uid: '', startDate: null, endDate: null, summary: '', status: '' };
      continue;
    }
    if (line === 'END:VEVENT') {
      if (current && current.startDate && current.status !== 'CANCELLED') {
        const endDate =
          current.endDate && current.endDate > current.startDate
            ? current.endDate
            : getNextIsoDay(current.startDate);
        const uid = current.uid || `${current.startDate}_${endDate}`;
        if (!options.minEndDate || endDate >= options.minEndDate) {
          events.push({
            uid: uid.slice(0, 180),
            startDate: current.startDate,
            endDate,
            summary: current.summary
          });
        }
      }
      current = null;
      continue;
    }
    if (!current) continue;

    const colonIndex = line.indexOf(':');
    if (colonIndex === -1) continue;
    const propName = line.slice(0, colonIndex).split(';')[0].toUpperCase();
    const value = line.slice(colonIndex + 1);

    if (propName === 'UID') current.uid = sanitizeIcalText(value, 180);
    else if (propName === 'DTSTART') current.startDate = parseIcalDate(value);
    else if (propName === 'DTEND') current.endDate = parseIcalDate(value);
    else if (propName === 'SUMMARY') current.summary = sanitizeIcalText(value, 120);
    else if (propName === 'STATUS') current.status = value.trim().toUpperCase();
  }

  return events;
};

/**
 * Formats an external OTA reservation's display name for Admin views without raw clutter.
 *
 * @param {string} provider - Provider key (`expedia`, `booking`, `airbnb`, etc.).
 * @param {string} [summary=''] - Sanitized VEVENT SUMMARY from the OTA feed.
 * @returns {string} Clean display name (editable later by admin).
 */
export const formatExternalReservationName = (provider, summary = '') => {
  const providerLabel = ICAL_PROVIDER_LABELS[provider] || 'Canal Externo';
  const cleanSummary = sanitizeIcalText(summary, 80);
  if (
    !cleanSummary ||
    /^(not available|unavailable|reserved|closed|blocked|no disponible)$/i.test(cleanSummary)
  ) {
    return `${providerLabel} (Reserva externa)`;
  }
  if (cleanSummary.toLowerCase().includes(providerLabel.toLowerCase())) {
    return cleanSummary.slice(0, 120);
  }
  return `${providerLabel} — ${cleanSummary}`.slice(0, 120);
};

/**
 * Generates an RFC 5545 compliant `.ics` feed for a cabin without exposing any guest PII.
 *
 * Only non-cancelled date ranges are serialized with generic availability summaries.
 *
 * @param {object} params - Feed generation input.
 * @param {string} params.cabinId - Cabin identifier.
 * @param {string} params.cabinName - Cabin display name.
 * @param {Array<{ id: string, startDate: string, endDate: string }>} params.slots - Occupied date ranges.
 * @param {string} [params.businessName='Cabañas Manuara'] - Official brand name.
 * @param {Date} [params.now=new Date()] - Timestamp for DTSTAMP (injectable for deterministic tests).
 * @returns {string} CRLF-delimited `.ics` calendar string.
 */
export const generateIcalFeed = ({
  cabinId,
  cabinName,
  slots = [],
  businessName = 'Cabañas Manuara',
  now = new Date()
}) => {
  const dtStamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const calendarName = escapeIcalText(`${cabinName || 'Cabaña'} - ${businessName}`);
  const summaryText = escapeIcalText(`No disponible - ${businessName}`);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Cabanas Manuara//Calendar Sync 1.0//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${calendarName}`
  ];

  const safeCabinId = String(cabinId || 'cabin').replace(/[^a-zA-Z0-9._-]/g, '');

  for (const slot of slots) {
    if (!slot?.startDate || !slot?.endDate || slot.endDate <= slot.startDate) continue;
    const dtStart = slot.startDate.replace(/-/g, '');
    const dtEnd = slot.endDate.replace(/-/g, '');
    const safeId = String(slot.id || `${dtStart}-${dtEnd}`).replace(/[^a-zA-Z0-9._-]/g, '');

    lines.push(
      'BEGIN:VEVENT',
      `UID:${safeCabinId}-${safeId}@cabanasmanuara.cl`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${summaryText}`,
      'STATUS:CONFIRMED',
      'TRANSP:OPAQUE',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR', '');
  return lines.join('\r\n');
};
