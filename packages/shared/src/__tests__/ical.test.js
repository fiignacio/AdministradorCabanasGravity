import { describe, it, expect } from 'vitest';
import {
  validateIcalUrl,
  parseIcalDate,
  parseIcalEvents,
  formatExternalReservationName,
  generateIcalFeed
} from '../ical.js';

describe('ical utilities (RFC 5545 + anti-SSRF)', () => {
  it('accepts valid HTTPS OTA URLs and blocks HTTP, credentials, ports, and private hosts (SSRF)', () => {
    expect(
      validateIcalUrl('https://www.expediapartnercentral.com/calendar/export/abc123.ics')
    ).toEqual({
      valid: true,
      url: 'https://www.expediapartnercentral.com/calendar/export/abc123.ics'
    });

    expect(validateIcalUrl('').valid).toBe(false);
    expect(validateIcalUrl('http://expedia.com/cal.ics').valid).toBe(false);
    expect(validateIcalUrl('https://user:pass@expedia.com/cal.ics').valid).toBe(false);
    expect(validateIcalUrl('https://expedia.com:8443/cal.ics').valid).toBe(false);
    expect(validateIcalUrl('https://localhost/cal.ics').valid).toBe(false);
    expect(validateIcalUrl('https://127.0.0.1/cal.ics').valid).toBe(false);
    expect(validateIcalUrl('https://192.168.1.50/cal.ics').valid).toBe(false);
    expect(validateIcalUrl('https://10.0.0.5/cal.ics').valid).toBe(false);
    expect(validateIcalUrl('https://169.254.169.254/latest/meta-data/').valid).toBe(false);
    expect(validateIcalUrl('https://metadata.internal/cal.ics').valid).toBe(false);
  });

  it('parses DATE and DATETIME values strictly into YYYY-MM-DD', () => {
    expect(parseIcalDate('20260510')).toBe('2026-05-10');
    expect(parseIcalDate('20260510T150000Z')).toBe('2026-05-10');
    expect(parseIcalDate('20260510T110000')).toBe('2026-05-10');
    expect(parseIcalDate('20260230')).toBeNull();
    expect(parseIcalDate('invalid')).toBeNull();
  });

  it('parses RFC 5545 VEVENT blocks with line folding, TZID, cancelled skip, and minEndDate filter', () => {
    const sampleIcs = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:expedia-12345',
      'DTSTART;VALUE=DATE:20261110',
      'DTEND;VALUE=DATE:20261114',
      'SUMMARY:Expedia Reserva ',
      ' Confirmada\\, Familia Silva',
      'STATUS:CONFIRMED',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:expedia-cancelled',
      'DTSTART;VALUE=DATE:20261201',
      'DTEND;VALUE=DATE:20261203',
      'STATUS:CANCELLED',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:expedia-old',
      'DTSTART;TZID=Pacific/Easter:20250101T140000',
      'DTEND;TZID=Pacific/Easter:20250103T110000',
      'SUMMARY:Old Stay',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:expedia-single-day',
      'DTSTART:20261120T150000Z',
      'SUMMARY:Not Available',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const events = parseIcalEvents(sampleIcs, { minEndDate: '2026-01-01' });
    expect(events).toHaveLength(2);
    expect(events[0]).toEqual({
      uid: 'expedia-12345',
      startDate: '2026-11-10',
      endDate: '2026-11-14',
      summary: 'Expedia Reserva Confirmada, Familia Silva'
    });
    expect(events[1]).toEqual({
      uid: 'expedia-single-day',
      startDate: '2026-11-20',
      endDate: '2026-11-21',
      summary: 'Not Available'
    });
  });

  it('formats external OTA names cleanly without duplicating provider label', () => {
    expect(formatExternalReservationName('expedia', 'Not Available')).toBe(
      'Expedia (Reserva externa)'
    );
    expect(formatExternalReservationName('expedia', 'Juan Perez')).toBe('Expedia — Juan Perez');
    expect(formatExternalReservationName('expedia', 'Expedia Reservation #99')).toBe(
      'Expedia Reservation #99'
    );
  });

  it('generates RFC 5545 CRLF .ics output with zero guest PII', () => {
    const ics = generateIcalFeed({
      cabinId: 'CAB-1',
      cabinName: 'Cabaña Grande',
      businessName: 'Cabañas Manuara',
      now: new Date('2026-10-01T12:00:00.000Z'),
      slots: [
        {
          id: 'res-1',
          startDate: '2026-11-10',
          endDate: '2026-11-14',
          clientName: 'PII SECRETO',
          clientPhone: '+56999999999'
        },
        {
          id: 'res-invalid',
          startDate: '2026-11-14',
          endDate: '2026-11-10'
        }
      ]
    });

    expect(ics).toContain('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n');
    expect(ics).toContain('UID:CAB-1-res-1@cabanasmanuara.cl\r\n');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261110\r\n');
    expect(ics).toContain('DTEND;VALUE=DATE:20261114\r\n');
    expect(ics).toContain('SUMMARY:No disponible - Cabañas Manuara\r\n');
    expect(ics).not.toContain('PII SECRETO');
    expect(ics).not.toContain('+56999999999');
    expect(ics).not.toContain('res-invalid');
    expect(ics).not.toContain('Gravity');
  });
});
