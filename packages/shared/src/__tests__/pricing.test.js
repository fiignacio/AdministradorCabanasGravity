import { describe, it, expect } from 'vitest';
import {
  isHighSeason,
  getHighSeasonText,
  getLowSeasonText,
  calculateReservationCost,
  calculateQuoteCabinCost
} from '../pricing.js';
import { DEFAULT_PRICES, DEFAULT_SEASON_CONFIG, DEFAULT_DISCOUNT_CONFIG } from '../defaults.js';

describe('pricing utilities', () => {
  it('detects high and low season months using seasonConfig', () => {
    expect(isHighSeason('2026-12-15', DEFAULT_SEASON_CONFIG)).toBe(true);
    expect(isHighSeason('2026-04-01', DEFAULT_SEASON_CONFIG)).toBe(true);
    expect(isHighSeason('2026-08-10', DEFAULT_SEASON_CONFIG)).toBe(false);
    expect(isHighSeason(null, DEFAULT_SEASON_CONFIG)).toBe(false);
  });

  it('calculates night-by-night cost accurately across a season boundary (Nov 30 -> Dec 2)', () => {
    // 1 noche Nov (baja: $30.000) + 1 noche Dic (alta: $35.000) para 2 adultos = $130.000
    const cost = calculateReservationCost(
      '2026-11-30',
      '2026-12-02',
      2,
      0,
      DEFAULT_PRICES,
      DEFAULT_SEASON_CONFIG,
      { enableGroupDiscount: false, enableDurationDiscount: false }
    );
    expect(cost).toBe(130000);
  });

  it('applies group discount when adults + children reach groupMinGuests', () => {
    const cost = calculateReservationCost(
      '2026-01-10',
      '2026-01-12',
      8,
      2,
      DEFAULT_PRICES,
      DEFAULT_SEASON_CONFIG,
      DEFAULT_DISCOUNT_CONFIG
    );
    // 2 noches: 8 adultos * 25.000 + 2 niños * 15.000 = 230.000/noche -> 460.000
    expect(cost).toBe(460000);
  });

  it('applies duration discount on long stays', () => {
    const cost = calculateReservationCost(
      '2026-06-01',
      '2026-06-08',
      2,
      0,
      DEFAULT_PRICES,
      DEFAULT_SEASON_CONFIG,
      {
        enableGroupDiscount: false,
        enableDurationDiscount: true,
        durationMinNights: 7,
        durationDiscountPercent: 10
      }
    );
    // 7 noches * 2 * 30.000 = 420.000 - 10% = 378.000
    expect(cost).toBe(378000);
  });

  it('returns 0 for inverted, equal, or missing dates', () => {
    expect(calculateReservationCost('', '2026-10-05', 2, 0, DEFAULT_PRICES)).toBe(0);
    expect(calculateReservationCost('2026-10-05', '2026-10-05', 2, 0, DEFAULT_PRICES)).toBe(0);
    expect(calculateReservationCost('2026-10-08', '2026-10-05', 2, 0, DEFAULT_PRICES)).toBe(0);
    expect(calculateReservationCost('2026-10-05', '2026-10-08', 2, 0, null)).toBe(0);
  });

  it('formats season text helpers and quote estimation', () => {
    expect(getHighSeasonText({ highSeasonMonths: [] })).toBe('Sin meses asignados');
    expect(getLowSeasonText({ highSeasonMonths: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] })).toBe(
      'Sin meses asignados'
    );
    const quote = calculateQuoteCabinCost({
      nights: 3,
      adults: 2,
      children: 1,
      isHighSeason: true,
      prices: DEFAULT_PRICES,
      discountConfig: { enableGroupDiscount: false, enableDurationDiscount: false }
    });
    expect(quote).toBe((2 * 35000 + 15000) * 3);
  });
});
