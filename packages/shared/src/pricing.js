import { getMonth, eachDayOfInterval, startOfDay } from 'date-fns';
import { parseSafeDate } from './dateUtils';

export const MONTHS = [
  { id: 0, name: 'Enero', short: 'Ene' },
  { id: 1, name: 'Febrero', short: 'Feb' },
  { id: 2, name: 'Marzo', short: 'Mar' },
  { id: 3, name: 'Abril', short: 'Abr' },
  { id: 4, name: 'Mayo', short: 'May' },
  { id: 5, name: 'Junio', short: 'Jun' },
  { id: 6, name: 'Julio', short: 'Jul' },
  { id: 7, name: 'Agosto', short: 'Ago' },
  { id: 8, name: 'Septiembre', short: 'Sep' },
  { id: 9, name: 'Octubre', short: 'Oct' },
  { id: 10, name: 'Noviembre', short: 'Nov' },
  { id: 11, name: 'Diciembre', short: 'Dic' }
];

/**
 * Determines whether a date falls within the configured high-season months.
 *
 * @param {string|Date|null|undefined} date - Date to evaluate.
 * @param {{highSeasonMonths?: number[]}} [seasonConfig] - Zero-indexed high-season months (0=Jan..11=Dec).
 * @returns {boolean} True if date belongs to high season.
 */
export function isHighSeason(date, seasonConfig) {
  if (!date) return false;
  const parsedDate = typeof date === 'string' ? parseSafeDate(date) : date;
  if (isNaN(parsedDate)) return false;
  const month = getMonth(parsedDate);
  const highMonths = seasonConfig?.highSeasonMonths || [11, 0, 1, 2, 3];
  return highMonths.includes(month);
}

/**
 * Formats the configured high-season months as a human-readable Spanish list.
 *
 * @param {{highSeasonMonths?: number[]}} [seasonConfig] - Season configuration.
 * @returns {string} Comma-separated month names or summary label.
 */
export function getHighSeasonText(seasonConfig) {
  const highMonths = seasonConfig?.highSeasonMonths || [11, 0, 1, 2, 3];
  if (highMonths.length === 0) return 'Sin meses asignados';
  if (highMonths.length === 12) return 'Todo el año';

  return MONTHS
    .filter(m => highMonths.includes(m.id))
    .map(m => m.name)
    .join(', ');
}

/**
 * Formats the configured low-season months as a human-readable Spanish list.
 *
 * @param {{highSeasonMonths?: number[]}} [seasonConfig] - Season configuration.
 * @returns {string} Comma-separated month names or summary label.
 */
export function getLowSeasonText(seasonConfig) {
  const highMonths = seasonConfig?.highSeasonMonths || [11, 0, 1, 2, 3];
  const lowMonths = MONTHS.filter(m => !highMonths.includes(m.id));
  if (lowMonths.length === 0) return 'Sin meses asignados';
  if (lowMonths.length === 12) return 'Todo el año';

  return lowMonths.map(m => m.name).join(', ');
}

/**
 * Computes exact cabin stay cost night by night across season boundaries,
 * applying optional group and long-stay duration discounts.
 *
 * @param {string|Date} startDate - Check-in date (YYYY-MM-DD or Date).
 * @param {string|Date} endDate - Check-out date (exclusive night).
 * @param {number} adultsCount - Number of paying adults (> 15 years).
 * @param {number} childrenCount - Number of children (7-15 years).
 * @param {{highSeasonAdult: number, lowSeasonAdult: number, child: number}} prices - Active price table.
 * @param {{highSeasonMonths?: number[]}} [seasonConfig] - High-season month configuration.
 * @param {object} [discountConfig] - Group and duration discount rules.
 * @returns {number} Rounded total cost in CLP (0 when dates/prices are invalid).
 */
export function calculateReservationCost(startDate, endDate, adultsCount, childrenCount, prices, seasonConfig, discountConfig) {
  if (!startDate || !endDate || !prices) return 0;

  const start = startOfDay(parseSafeDate(startDate));
  const end = startOfDay(parseSafeDate(endDate));

  if (start >= end) return 0;

  const days = eachDayOfInterval({ start, end });
  if (days.length > 1) {
    days.pop(); // Remove checkout day
  }

  const nights = days.length;
  const totalGuests = Number(adultsCount || 0) + Number(childrenCount || 0);

  let totalCost = 0;

  days.forEach(day => {
    let adultPrice = isHighSeason(day, seasonConfig) ? Number(prices.highSeasonAdult) : Number(prices.lowSeasonAdult);

    if (
      discountConfig?.enableGroupDiscount &&
      totalGuests >= Number(discountConfig.groupMinGuests || 10) &&
      Number(discountConfig.groupRatePerAdult) > 0
    ) {
      adultPrice = Number(discountConfig.groupRatePerAdult);
    }

    totalCost += adultsCount * adultPrice;
    totalCost += childrenCount * Number(prices.child);
  });

  if (
    discountConfig?.enableDurationDiscount &&
    nights >= Number(discountConfig.durationMinNights || 7) &&
    Number(discountConfig.durationDiscountPercent) > 0
  ) {
    const discountAmount = (totalCost * Number(discountConfig.durationDiscountPercent)) / 100;
    totalCost = Math.max(0, totalCost - discountAmount);
  }

  return Math.round(totalCost);
}

/**
 * Estimates cabin stay cost for a fixed number of nights within a single season
 * (used in season-only estimate mode when exact dates are not yet chosen).
 *
 * @param {object} params - Quote parameters.
 * @param {number} params.nights - Number of nights.
 * @param {number} params.adults - Number of adults.
 * @param {number} params.children - Number of children.
 * @param {boolean} params.isHighSeason - Whether to apply high-season adult rate.
 * @param {{highSeasonAdult: number, lowSeasonAdult: number, child: number}} params.prices - Price table.
 * @param {object} [params.discountConfig] - Group and duration discount rules.
 * @returns {number} Rounded estimated cost in CLP.
 */
export function calculateQuoteCabinCost({
  nights,
  adults,
  children,
  isHighSeason: highSeason,
  prices,
  discountConfig
}) {
  const totalGuests = Number(adults || 0) + Number(children || 0);
  let adultPrice = highSeason ? Number(prices.highSeasonAdult) : Number(prices.lowSeasonAdult);

  if (
    discountConfig?.enableGroupDiscount &&
    totalGuests >= Number(discountConfig.groupMinGuests || 10) &&
    Number(discountConfig.groupRatePerAdult) > 0
  ) {
    adultPrice = Number(discountConfig.groupRatePerAdult);
  }

  let subtotal = (adults * adultPrice * nights) + (children * Number(prices.child) * nights);

  if (
    discountConfig?.enableDurationDiscount &&
    nights >= Number(discountConfig.durationMinNights || 7) &&
    Number(discountConfig.durationDiscountPercent) > 0
  ) {
    const discount = (subtotal * Number(discountConfig.durationDiscountPercent)) / 100;
    subtotal = Math.max(0, subtotal - discount);
  }

  return Math.round(subtotal);
}
