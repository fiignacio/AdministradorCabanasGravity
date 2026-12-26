import { describe, it, expect } from 'vitest';
import { getSafeErrorMessage } from '../errorUtils.js';

describe('getSafeErrorMessage', () => {
  it('maps known PostgreSQL constraint and permission error codes safely', () => {
    expect(getSafeErrorMessage({ code: '23505', message: 'duplicate key value violates unique constraint' }))
      .toBe('Ya existe un registro duplicado con estos datos.');
    expect(getSafeErrorMessage({ code: '23503', message: 'violates foreign key constraint fk_reservations_cabin' }))
      .toBe('No se puede completar la operación porque existen registros relacionados.');
    expect(getSafeErrorMessage({ code: '23P01', message: 'conflicting key value violates exclusion constraint' }))
      .toBe('El recurso seleccionado ya se encuentra ocupado en esas fechas.');
    expect(getSafeErrorMessage({ code: '42501', message: 'new row violates row-level security policy' }))
      .toBe('No tienes permisos suficientes para realizar esta operación.');
  });

  it('allows whitelisted Spanish RPC business messages', () => {
    expect(
      getSafeErrorMessage({
        code: 'P0001',
        message: 'La cabaña seleccionada ya no está disponible en esas fechas.'
      })
    ).toBe('La cabaña seleccionada ya no está disponible en esas fechas.');
  });

  it('never leaks raw SQL, table names, or stack traces for unknown errors', () => {
    const rawSqlError = {
      code: '42703',
      message: 'column "secret_internal_col" of relation "reservations" does not exist'
    };
    const result = getSafeErrorMessage(rawSqlError, 'Error controlado.');
    expect(result).toBe('Error controlado.');
    expect(result).not.toContain('reservations');
    expect(result).not.toContain('secret_internal_col');
  });

  it('handles network failures and null errors gracefully', () => {
    expect(getSafeErrorMessage(new Error('TypeError: Failed to fetch'))).toContain('No hay conexión');
    expect(getSafeErrorMessage(null, 'Fallback')).toBe('Fallback');
  });
});
