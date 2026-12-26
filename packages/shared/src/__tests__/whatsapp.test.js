import { describe, it, expect } from 'vitest';
import {
  formatWhatsAppNumber,
  generateWhatsAppLink,
  generateCabinMessage,
  generateCarMessage,
  generateTourMessage,
  generatePublicRequestMessage
} from '../whatsapp.js';

describe('whatsapp utilities', () => {
  it('normalizes Chilean phone formats and returns empty string for empty input', () => {
    expect(formatWhatsAppNumber('+56 9 8456 2244')).toBe('56984562244');
    expect(formatWhatsAppNumber('984562244')).toBe('56984562244');
    expect(formatWhatsAppNumber('0984562244')).toBe('56984562244');
    expect(formatWhatsAppNumber('')).toBe('');
    expect(generateWhatsAppLink('', 'Hola')).toBe('');
  });

  it('generates cabin-specific messages (never car rental text) for all templates', () => {
    const reservation = {
      clientName: 'Camila Rapa',
      startDate: '2026-11-01',
      endDate: '2026-11-05',
      totalCost: 240000,
      depositAmount: 120000
    };

    const confirmMsg = generateCabinMessage(reservation, 'Cabaña Grande', 'confirmation');
    expect(confirmMsg).toContain('estadía en *Cabaña Grande*');
    expect(confirmMsg).not.toContain('arriendo del vehículo');
    expect(confirmMsg).toContain('Saldo pendiente');

    expect(generateCabinMessage(reservation, 'Cabaña Grande', 'checkin')).toContain('Aeropuerto Mataveri');
    expect(generateCabinMessage(reservation, 'Cabaña Grande', 'checkout')).toContain('Check-Out');
    expect(generateCabinMessage(reservation, 'Cabaña Grande', 'payment')).toContain('120.000');
  });

  it('generates car, tour, and public booking request messages with Cabañas Manuara branding', () => {
    const carMsg = generateCarMessage(
      { clientName: 'Luis', startDate: '2026-11-01', endDate: '2026-11-03', totalCost: 90000 },
      'Suzuki Jimny'
    );
    expect(carMsg).toContain('Cabañas Manuara');
    expect(carMsg).toContain('Suzuki Jimny');

    const tourMsg = generateTourMessage(
      { clientName: 'Ana', date: '2026-11-02', time: '09:00', paxCount: 3, totalCost: 195000 },
      'Tour Rapa Nui',
      'reminder'
    );
    expect(tourMsg).toContain('Tour Rapa Nui');

    const reqMsg = generatePublicRequestMessage({
      clientName: 'Carlos',
      clientPhone: '+56912345678',
      cabinName: 'Cabaña Grande',
      startDate: '01/11/2026',
      endDate: '04/11/2026',
      nights: 3,
      adults: 2,
      childrenCount: 1,
      babiesCount: 0,
      carName: null,
      carDays: 0,
      grandTotal: 225000,
      deposit50: 112500,
      notes: 'Vuelo LA841'
    });
    expect(reqMsg).toContain('CABAÑAS MANUARA');
    expect(reqMsg).toContain('Pendiente de Confirmación');
    expect(reqMsg).not.toContain('Gravity');
  });
});
