import { describe, it, expect } from 'vitest';
import {
  parseVehicleNote,
  formatVehicleNoteLine,
  applyVehicleNote
} from '../reservationNotes';

describe('reservationNotes (opción tiene vehículo en notas de reserva)', () => {
  it('maneja notas vacías, nulas o no textuales sin lanzar errores', () => {
    expect(parseVehicleNote('')).toEqual({ hasVehicle: false, vehicleDetail: '', cleanNotes: '' });
    expect(parseVehicleNote(null)).toEqual({ hasVehicle: false, vehicleDetail: '', cleanNotes: '' });
    expect(parseVehicleNote(undefined)).toEqual({ hasVehicle: false, vehicleDetail: '', cleanNotes: '' });
    expect(applyVehicleNote(null, false)).toBe('');
  });

  it('agrega la nota de vehículo cuando se marca sin detalle adicional', () => {
    expect(formatVehicleNoteLine('')).toBe('🚗 Vehículo: Sí');
    expect(applyVehicleNote('', true, '')).toBe('🚗 Vehículo: Sí');
    expect(applyVehicleNote('Necesitan cuna', true, '')).toBe('🚗 Vehículo: Sí\nNecesitan cuna');
  });

  it('agrega la nota con detalle sanitizando saltos de línea y espacios extra', () => {
    expect(formatVehicleNoteLine('  Suzuki   Jimny\n4x4  ')).toBe(
      '🚗 Vehículo: Sí — Suzuki Jimny 4x4'
    );
    expect(applyVehicleNote('Llegan en LA841', true, 'Suzuki Jimny 4x4')).toBe(
      '🚗 Vehículo: Sí — Suzuki Jimny 4x4\nLlegan en LA841'
    );
  });

  it('extrae correctamente el estado de vehículo al editar una reserva existente', () => {
    const storedNotes = '🚗 Vehículo: Sí — Jimny blanco\nLlegan temprano\nTraen equipaje extra';
    expect(parseVehicleNote(storedNotes)).toEqual({
      hasVehicle: true,
      vehicleDetail: 'Jimny blanco',
      cleanNotes: 'Llegan temprano\nTraen equipaje extra'
    });
  });

  it('es idempotente y no duplica la línea al re-guardar múltiples veces', () => {
    const firstSave = applyVehicleNote('Petición especial', true, 'Patente AB1234');
    const secondSave = applyVehicleNote(firstSave, true, 'Patente AB1234');
    expect(secondSave).toBe('🚗 Vehículo: Sí — Patente AB1234\nPetición especial');
  });

  it('elimina la línea de vehículo al desmarcar conservando las demás notas', () => {
    const storedNotes = '🚗 Vehículo: Sí — 4x4\nPetición especial';
    expect(applyVehicleNote(storedNotes, false, '4x4')).toBe('Petición especial');
  });
});
