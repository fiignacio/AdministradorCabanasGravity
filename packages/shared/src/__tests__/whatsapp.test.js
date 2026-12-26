import { describe, it, expect } from 'vitest';
import {
  formatWhatsAppNumber,
  generateWhatsAppLink,
  generateCabinMessage,
  generateQuoteMessage,
  generateInvitationMessage,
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

  it('generates cabin-specific messages for all templates', () => {
    const reservation = {
      clientName: 'Camila Rapa',
      startDate: '2026-11-01',
      endDate: '2026-11-05',
      totalCost: 240000,
      depositAmount: 120000
    };

    const confirmMsg = generateCabinMessage(reservation, 'Cabaña Grande', 'confirmation');
    expect(confirmMsg).toContain('estadía en *Cabaña Grande*');
    expect(confirmMsg).toContain('Saldo pendiente');

    expect(generateCabinMessage(reservation, 'Cabaña Grande', 'checkin')).toContain('Aeropuerto Mataveri');
    expect(generateCabinMessage(reservation, 'Cabaña Grande', 'checkout')).toContain('Check-Out');
    expect(generateCabinMessage(reservation, 'Cabaña Grande', 'payment')).toContain('120.000');

    const withVehicleConfirm = generateCabinMessage(
      reservation,
      'Cabaña Grande',
      'confirmation',
      'Cabañas Manuara',
      {
        includeVehicle: true,
        vehicleInfo: {
          hasVehicle: true,
          scope: 'custom_range',
          startDate: '2026-11-02',
          endDate: '2026-11-04',
          days: 2,
          totalCost: 80000,
          vehicleDetail: 'Jimny 4x4'
        }
      }
    );
    expect(withVehicleConfirm).toContain('Valor Cabaña:* $240.000');
    expect(withVehicleConfirm).toContain('Valor Vehículo (2026-11-02 al 2026-11-04, 2 días):* $80.000');
    expect(withVehicleConfirm).toContain('Total General a Pagar:* $320.000');
    expect(withVehicleConfirm).toContain('Saldo pendiente:* $200.000');

    const withoutVehicleConfirm = generateCabinMessage(
      reservation,
      'Cabaña Grande',
      'confirmation',
      'Cabañas Manuara',
      {
        includeVehicle: false,
        vehicleInfo: { hasVehicle: true, totalCost: 80000 }
      }
    );
    expect(withoutVehicleConfirm).not.toContain('Valor Vehículo');
  });

  it('generates quote, invitation, and public booking request messages with Cabañas Manuara branding', () => {
    expect(generateQuoteMessage('Luis', 'https://signed.example/q.pdf')).toContain('Cabañas Manuara');
    expect(generateInvitationMessage('Ana', 'https://signed.example/inv.pdf')).toContain('Carta de Invitación');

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
      grandTotal: 225000,
      deposit50: 112500,
      notes: 'Vuelo LA841'
    });
    expect(reqMsg).toContain('CABAÑAS MANUARA');
    expect(reqMsg).toContain('Pendiente de Confirmación');
    expect(reqMsg).not.toContain('Gravity');
  });
});
