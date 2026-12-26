import { describe, it, expect } from 'vitest';
import {
  parseVehicleNote,
  formatVehicleNoteLine,
  applyVehicleNote,
  calculateVehicleDays,
  calculateVehicleCost,
  buildClientCostSummaryText
} from '../reservationNotes';

describe('reservationNotes (vehículo, fechas, tarifas y resumen desglosado)', () => {
  it('maneja notas vacías, nulas o no textuales sin lanzar errores', () => {
    expect(parseVehicleNote('')).toMatchObject({
      hasVehicle: false,
      scope: 'full_stay',
      totalCost: null,
      vehicleDetail: '',
      cleanNotes: ''
    });
    expect(parseVehicleNote(null).hasVehicle).toBe(false);
    expect(parseVehicleNote(undefined).hasVehicle).toBe(false);
    expect(applyVehicleNote(null, false)).toBe('');
  });

  it('calcula días y costo del vehículo correctamente incluyendo casos borde', () => {
    expect(calculateVehicleDays('2026-02-10', '2026-02-13')).toBe(3);
    expect(calculateVehicleDays('2026-02-10', '2026-02-10')).toBe(0);
    expect(calculateVehicleDays('2026-02-13', '2026-02-10')).toBe(0);
    expect(calculateVehicleDays('invalid', '2026-02-13')).toBe(0);
    expect(calculateVehicleCost(3, 40000)).toBe(120000);
    expect(calculateVehicleCost(0, 40000)).toBe(0);
    expect(calculateVehicleCost(3, -5000)).toBe(0);
  });

  it('mantiene compatibilidad con notas legacy simples de vehículo', () => {
    expect(formatVehicleNoteLine('')).toBe('🚗 Vehículo: Sí');
    expect(formatVehicleNoteLine('  Suzuki   Jimny\n4x4  ')).toBe(
      '🚗 Vehículo: Sí — Suzuki Jimny 4x4'
    );
    expect(parseVehicleNote('🚗 Vehículo: Sí — Jimny blanco\nLlegan temprano')).toMatchObject({
      hasVehicle: true,
      scope: 'full_stay',
      totalCost: null,
      vehicleDetail: 'Jimny blanco',
      cleanNotes: 'Llegan temprano'
    });
  });

  it('guarda y recupera estancia completa con días, monto editable y detalle sin pérdida ni duplicados', () => {
    const firstSave = applyVehicleNote('Llegan en LA841', {
      hasVehicle: true,
      scope: 'full_stay',
      days: 3,
      totalCost: 120000,
      vehicleDetail: 'Suzuki Jimny'
    });
    expect(firstSave).toContain('🚗 Vehículo: Sí | Estancia completa (3 días) | $120.000 — Suzuki Jimny');
    expect(firstSave).toContain('Llegan en LA841');

    const parsed = parseVehicleNote(firstSave);
    expect(parsed).toEqual({
      hasVehicle: true,
      scope: 'full_stay',
      startDate: '',
      endDate: '',
      days: 3,
      totalCost: 120000,
      vehicleDetail: 'Suzuki Jimny',
      cleanNotes: 'Llegan en LA841'
    });

    const secondSave = applyVehicleNote(firstSave, parsed);
    expect(secondSave).toBe(firstSave);
  });

  it('guarda y recupera rango específico de fechas para el vehículo', () => {
    const saved = applyVehicleNote('Petición especial', {
      hasVehicle: true,
      scope: 'custom_range',
      startDate: '2026-02-11',
      endDate: '2026-02-13',
      days: 2,
      totalCost: 90000,
      vehicleDetail: 'Patente ABCD12'
    });

    expect(saved).toBe(
      '🚗 Vehículo: Sí | 2026-02-11 al 2026-02-13 (2 días) | $90.000 — Patente ABCD12\nPetición especial'
    );
    expect(parseVehicleNote(saved)).toEqual({
      hasVehicle: true,
      scope: 'custom_range',
      startDate: '2026-02-11',
      endDate: '2026-02-13',
      days: 2,
      totalCost: 90000,
      vehicleDetail: 'Patente ABCD12',
      cleanNotes: 'Petición especial'
    });
  });

  it('elimina la línea de vehículo al desmarcar conservando las demás notas', () => {
    const storedNotes = '🚗 Vehículo: Sí | 2026-02-11 al 2026-02-13 (2 días) | $80.000\nPetición especial';
    expect(applyVehicleNote(storedNotes, { hasVehicle: false })).toBe('Petición especial');
  });

  it('genera resumen desglosado (cabaña + vehículo + total) y versión solo cabaña', () => {
    const withVehicle = buildClientCostSummaryText({
      clientName: 'María',
      cabinName: 'Cabaña Grande',
      startDate: '2026-02-10',
      endDate: '2026-02-13',
      nights: 3,
      cabinTotal: 210000,
      depositAmount: 100000,
      vehicleInfo: {
        hasVehicle: true,
        scope: 'custom_range',
        startDate: '2026-02-11',
        endDate: '2026-02-13',
        days: 2,
        totalCost: 80000,
        vehicleDetail: 'Jimny'
      },
      includeVehicle: true
    });

    expect(withVehicle).toContain('CABAÑAS MANUARA');
    expect(withVehicle).toContain('Valor Cabaña:* $210.000');
    expect(withVehicle).toContain('Valor Vehículo (2026-02-11 al 2026-02-13, 2 días):* $80.000');
    expect(withVehicle).toContain('Total General a Pagar:* $290.000');
    expect(withVehicle).toContain('Saldo pendiente:* $190.000');

    const cabinOnly = buildClientCostSummaryText({
      clientName: 'María',
      cabinName: 'Cabaña Grande',
      cabinTotal: 210000,
      depositAmount: 100000,
      vehicleInfo: { hasVehicle: true, totalCost: 80000 },
      includeVehicle: false
    });
    expect(cabinOnly).toContain('Total a Pagar:* $210.000');
    expect(cabinOnly).not.toContain('Valor Vehículo');
  });

  it('maneja vehículo cortesía ($0) y abono igual o mayor al total sin saldos negativos', () => {
    const courtesyNote = applyVehicleNote('', {
      hasVehicle: true,
      scope: 'full_stay',
      days: 2,
      totalCost: 0,
      vehicleDetail: 'Cortesía'
    });
    expect(courtesyNote).toBe('🚗 Vehículo: Sí | Estancia completa (2 días) | $0 — Cortesía');
    expect(parseVehicleNote(courtesyNote)).toMatchObject({
      hasVehicle: true,
      scope: 'full_stay',
      days: 2,
      totalCost: 0,
      vehicleDetail: 'Cortesía'
    });

    const overpaid = buildClientCostSummaryText({
      cabinTotal: 100000,
      depositAmount: 150000,
      vehicleInfo: { hasVehicle: true, days: 1, totalCost: 40000 },
      includeVehicle: true
    });
    expect(overpaid).toContain('Total General a Pagar:* $140.000');
    expect(overpaid).toContain('Saldo pendiente:* $0');
  });
});
