export type IcalProvider = 'expedia' | 'booking' | 'airbnb' | 'vrbo' | 'google' | 'other';

export interface ParsedIcalEvent {
  uid: string;
  startDate: string;
  endDate: string;
  summary: string;
}

export interface ExportSlot {
  id: string;
  startDate: string;
  endDate: string;
}

export const PROVIDER_LABELS: Record<IcalProvider, string> = {
  expedia: 'Expedia',
  booking: 'Booking.com',
  airbnb: 'Airbnb',
  vrbo: 'Vrbo',
  google: 'Google Calendar',
  other: 'Canal Externo'
};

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
 * Builds standard CORS headers for Supabase Edge Functions invoked by the Admin Panel.
 */
export const buildCorsHeaders = (origin: string | null): Record<string, string> => ({
  'Access-Control-Allow-Origin': origin || '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
});

/**
 * Compares two secrets in constant time to prevent timing side-channel leaks.
 */
export const timingSafeEqual = (left: string, right: string): boolean => {
  const encoder = new TextEncoder();
  const leftBytes = encoder.encode(left);
  const rightBytes = encoder.encode(right);
  if (leftBytes.length !== rightBytes.length || leftBytes.length === 0) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < leftBytes.length; i += 1) {
    diff |= leftBytes[i] ^ rightBytes[i];
  }
  return diff === 0;
};

/**
 * Validates an external iCal URL against HTTPS, credential, port, and SSRF rules.
 */
export const validateIcalUrl = (
  rawUrl: string
): { valid: true; url: string } | { valid: false; error: string } => {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, error: 'La URL iCal no tiene un formato válido.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'La URL iCal debe utilizar HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: 'La URL iCal no puede contener credenciales.' };
  }
  if (parsed.port && parsed.port !== '443') {
    return { valid: false, error: 'Solo se permite el puerto HTTPS estándar (443).' };
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const isPrivateHost =
    !host ||
    host === 'localhost' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix)) ||
    PRIVATE_IPV4_PATTERNS.some((pattern) => pattern.test(host)) ||
    (host.includes(':') && /^(fc|fd|fe80|::ffff:127\.|::ffff:10\.|::ffff:192\.168\.)/i.test(host));

  if (isPrivateHost) {
    return { valid: false, error: 'La URL apunta a una dirección local o privada no permitida.' };
  }

  return { valid: true, url: parsed.toString() };
};

const parseIcalDate = (rawValue: string): string | null => {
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

const getNextIsoDay = (isoDate: string): string => {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
};

const sanitizeIcalText = (text: string, maxLength = 120): string => {
  const unescaped = text.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1');
  const printable = Array.from(unescaped)
    .map((ch) => {
      const code = ch.charCodeAt(0);
      return code < 32 || code === 127 ? ' ' : ch;
    })
    .join('');
  return printable.replace(/\s+/g, ' ').trim().slice(0, maxLength);
};

const escapeIcalText = (text: string): string =>
  text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');

/**
 * Parses RFC 5545 `.ics` text into normalized non-cancelled stay events.
 */
export const parseIcalEvents = (rawIcs: string, minEndDate?: string): ParsedIcalEvent[] => {
  const lines = rawIcs
    .replace(/\r\n[ \t]/g, '')
    .replace(/\n[ \t]/g, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const events: ParsedIcalEvent[] = [];
  let current: {
    uid: string;
    startDate: string | null;
    endDate: string | null;
    summary: string;
    status: string;
  } | null = null;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      current = { uid: '', startDate: null, endDate: null, summary: '', status: '' };
      continue;
    }
    if (line === 'END:VEVENT') {
      if (current?.startDate && current.status !== 'CANCELLED') {
        const endDate =
          current.endDate && current.endDate > current.startDate
            ? current.endDate
            : getNextIsoDay(current.startDate);
        if (!minEndDate || endDate >= minEndDate) {
          events.push({
            uid: (current.uid || `${current.startDate}_${endDate}`).slice(0, 180),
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
 * Formats an external OTA reservation's display name for Admin views.
 */
export const formatExternalReservationName = (
  provider: IcalProvider,
  summary = ''
): string => {
  const providerLabel = PROVIDER_LABELS[provider] || 'Canal Externo';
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
 * Generates an RFC 5545 `.ics` feed for a cabin without exposing any guest PII.
 */
export const generateIcalFeed = (params: {
  cabinId: string;
  cabinName: string;
  slots: ExportSlot[];
  businessName?: string;
}): string => {
  const businessName = params.businessName || 'Cabañas Manuara';
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const calendarName = escapeIcalText(`${params.cabinName} - ${businessName}`);
  const summaryText = escapeIcalText(`No disponible - ${businessName}`);
  const safeCabinId = params.cabinId.replace(/[^a-zA-Z0-9._-]/g, '');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Cabanas Manuara//Calendar Sync 1.0//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${calendarName}`
  ];

  for (const slot of params.slots) {
    if (!slot.startDate || !slot.endDate || slot.endDate <= slot.startDate) continue;
    const dtStart = slot.startDate.replace(/-/g, '');
    const dtEnd = slot.endDate.replace(/-/g, '');
    const safeId = slot.id.replace(/[^a-zA-Z0-9._-]/g, '');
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
