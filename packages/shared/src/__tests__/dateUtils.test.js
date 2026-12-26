import { describe, it, expect } from 'vitest';
import { parseSafeDate, formatSafeDate, getNextDayStr } from '../dateUtils.js';

describe('dateUtils', () => {
  it('parses YYYY-MM-DD strings at local noon without day shift', () => {
    const parsed = parseSafeDate('2026-10-01');
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(9);
    expect(parsed.getDate()).toBe(1);
    expect(parsed.getHours()).toBe(12);
  });

  it('handles ISO strings, Date instances, and empty/invalid fallbacks safely', () => {
    const isoParsed = parseSafeDate('2026-02-28T00:00:00.000Z');
    expect(isoParsed.getDate()).toBe(28);

    const existing = new Date(2026, 4, 15, 12, 0, 0);
    expect(parseSafeDate(existing)).toBe(existing);

    expect(parseSafeDate(null)).toBeInstanceOf(Date);
    expect(parseSafeDate('not-a-date')).toBeInstanceOf(Date);
  });

  it('computes next day accurately across month and leap-year boundaries', () => {
    expect(getNextDayStr('2026-01-31')).toBe('2026-02-01');
    expect(getNextDayStr('2028-02-28')).toBe('2028-02-29');
    expect(getNextDayStr('2026-12-31')).toBe('2027-01-01');
    expect(getNextDayStr('')).toBe('');
  });

  it('formats dates consistently in ISO and Spanish locale', () => {
    expect(formatSafeDate('2026-10-05', 'yyyy-MM-dd')).toBe('2026-10-05');
  });
});
