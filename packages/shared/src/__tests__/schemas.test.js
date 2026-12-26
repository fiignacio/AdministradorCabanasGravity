import { describe, it, expect } from 'vitest';
import {
  publicBookingRequestSchema,
  cabinReservationSchema,
  validateWithSchema
} from '../schemas.js';

describe('Zod validation schemas', () => {
  it('accepts a valid public booking request payload', () => {
    const result = validateWithSchema(publicBookingRequestSchema, {
      cabinId: 'CAB-1',
      clientName: 'Camila Rapa',
      clientPhone: '+56 9 1234 5678',
      startDate: '2027-11-30',
      endDate: '2027-12-02',
      adults: 2,
      childrenCount: 1,
      babiesCount: 0,
      totalCost: 160000,
      depositAmount: 80000
    });
    expect(result.success).toBe(true);
  });

  it('rejects inverted dates, empty contact details, or missing resource', () => {
    const inverted = validateWithSchema(publicBookingRequestSchema, {
      cabinId: 'CAB-1',
      clientName: 'Camila',
      clientPhone: '+56912345678',
      startDate: '2027-12-05',
      endDate: '2027-12-02',
      adults: 2
    });
    expect(inverted.success).toBe(false);
    expect(inverted.error).toContain('posterior');

    const noResource = validateWithSchema(publicBookingRequestSchema, {
      cabinId: null,
      carId: 'none',
      clientName: 'Camila',
      clientPhone: '+56912345678',
      startDate: '2027-12-01',
      endDate: '2027-12-03',
      adults: 2
    });
    expect(noResource.success).toBe(false);
  });

  it('validates admin cabin reservations including historical dates and statuses', () => {
    const valid = validateWithSchema(cabinReservationSchema, {
      cabinId: 'CAB-1',
      clientName: 'Reserva Histórica',
      startDate: '2025-01-10',
      endDate: '2025-01-15',
      adults: 2,
      totalCost: 300000,
      status: 'confirmed'
    });
    expect(valid.success).toBe(true);

    const badStatus = validateWithSchema(cabinReservationSchema, {
      cabinId: 'CAB-1',
      clientName: 'Test',
      startDate: '2025-01-10',
      endDate: '2025-01-15',
      adults: 2,
      totalCost: 100000,
      status: 'auto_approved'
    });
    expect(badStatus.success).toBe(false);
  });
});
