import { describe, it, expect } from 'vitest';
import { sanitizeCsvCell } from '../referrerExportService.js';

describe('referrerExportService.sanitizeCsvCell', () => {
  it('neutralizes CSV formula injection payloads (=, +, -, @, leading spaces/tabs)', () => {
    expect(sanitizeCsvCell('=CMD|\' /C calc\'!A0')).toBe('"\'=CMD|\' /C calc\'!A0"');
    expect(sanitizeCsvCell('+1+1')).toBe('"\'+1+1"');
    expect(sanitizeCsvCell('-2+3')).toBe('"\'-2+3"');
    expect(sanitizeCsvCell('@SUM(A1:A10)')).toBe('"\'@SUM(A1:A10)"');
    expect(sanitizeCsvCell('  =HYPERLINK("http://evil")')).toBe('"\'  =HYPERLINK(""http://evil"")"');
  });

  it('escapes double quotes according to RFC 4180 and handles null/undefined', () => {
    expect(sanitizeCsvCell('Agencia "Moai"')).toBe('"Agencia ""Moai"""');
    expect(sanitizeCsvCell(null)).toBe('""');
    expect(sanitizeCsvCell(undefined)).toBe('""');
    expect(sanitizeCsvCell(150000)).toBe('"150000"');
  });
});
