import { describe, it, expect } from 'vitest';
import { mapSpreadsheetRowsToReservations } from '../reservationImportService.js';
import {
  DEFAULT_CABINS,
  DEFAULT_PRICES,
  DEFAULT_SEASON_CONFIG,
  DEFAULT_DISCOUNT_CONFIG
} from '@cabanas/shared';

describe('reservationImportService.mapSpreadsheetRowsToReservations', () => {
  it('maps valid rows including historical dates and calculates cost with seasonConfig', () => {
    const { reservations, skippedCount } = mapSpreadsheetRowsToReservations({
      rows: [
        {
          Nombre: 'Histórico 2025',
          CheckIn: '10/01/2025',
          CheckOut: '12/01/2025',
          Adultos: 2,
          Niños: 0,
          Cabaña: 'Cabaña Pequeña',
          Abono: '$50.000'
        },
        {
          Nombre: 'Fila inválida sin fechas',
          CheckIn: '',
          CheckOut: ''
        }
      ],
      cabins: DEFAULT_CABINS,
      prices: DEFAULT_PRICES,
      seasonConfig: DEFAULT_SEASON_CONFIG,
      discountConfig: DEFAULT_DISCOUNT_CONFIG
    });

    expect(skippedCount).toBe(1);
    expect(reservations).toHaveLength(1);
    expect(reservations[0].clientName).toBe('Histórico 2025');
    expect(reservations[0].cabinId).toBe('2');
    expect(reservations[0].startDate).toBe('2025-01-10');
    expect(reservations[0].endDate).toBe('2025-01-12');
    expect(reservations[0].totalCost).toBe(140000);
    expect(reservations[0].depositAmount).toBe(50000);
  });
});
