import { describe, it, expect } from 'vitest';
import { parseSpreadsheetFile } from '../spreadsheetImportService.js';

const createMockFile = (name, content) => ({
  name,
  text: async () => content
});

describe('spreadsheetImportService.parseSpreadsheetFile', () => {
  it('parses semicolon-delimited UTF-8 CSV with BOM (Chilean Excel format)', async () => {
    const csv = '\uFEFFNombre;CheckIn;CheckOut;Adultos\r\n"Pérez, Juan";01/10/2026;05/10/2026;2\r\n';
    const rows = await parseSpreadsheetFile(createMockFile('reservas.csv', csv));

    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      Nombre: 'Pérez, Juan',
      CheckIn: '01/10/2026',
      CheckOut: '05/10/2026',
      Adultos: '2'
    });
  });

  it('parses comma-delimited CSV with quoted commas and skips blank lines', async () => {
    const csv = 'Cliente,Notas,Total\n"Ana ""Gomez""","Cuna, traslado",320000\n\n  ,  ,  \n';
    const rows = await parseSpreadsheetFile(createMockFile('ventas.csv', csv));

    expect(rows).toHaveLength(1);
    expect(rows[0].Cliente).toBe('Ana "Gomez"');
    expect(rows[0].Notas).toBe('Cuna, traslado');
    expect(rows[0].Total).toBe('320000');
  });

  it('rejects legacy .xls files and unsupported formats with user-safe errors', async () => {
    await expect(parseSpreadsheetFile(createMockFile('old.xls', ''))).rejects.toThrow(
      'formato antiguo .xls'
    );
    await expect(parseSpreadsheetFile(createMockFile('doc.pdf', ''))).rejects.toThrow(
      'Formato no soportado'
    );
    await expect(parseSpreadsheetFile(null)).rejects.toThrow('No se seleccionó ningún archivo');
  });
});
