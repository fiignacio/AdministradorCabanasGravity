import { readSheet } from 'read-excel-file/browser';

/**
 * Splits a single CSV line into cells honoring quoted values and escaped quotes.
 *
 * @param {string} line - Raw CSV line.
 * @param {string} delimiter - Field separator (',' or ';').
 * @returns {string[]} Parsed cell strings.
 */
const parseCsvLine = (line, delimiter) => {
  const cells = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
};

/**
 * Parses a UTF-8 CSV string into a 2D array of rows, auto-detecting semicolon
 * (standard in Spanish Excel exports) vs. comma delimiters.
 *
 * @param {string} csvText - Raw CSV file text.
 * @returns {string[][]} Parsed rows matrix.
 */
const parseCsvText = (csvText) => {
  const normalized = csvText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n').filter((line) => line.trim().length > 0);
  if (lines.length === 0) return [];

  const firstLine = lines[0];
  const semicolonCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = semicolonCount > commaCount ? ';' : ',';

  return lines.map((line) => parseCsvLine(line, delimiter));
};

/**
 * Maps a 2D spreadsheet matrix (header row + data rows) into plain objects
 * keyed by column header names.
 *
 * @param {Array<Array<unknown>>} rows - Spreadsheet rows starting with headers.
 * @returns {Array<Record<string, unknown>>} Array of row objects.
 */
const rowsMatrixToObjects = (rows) => {
  if (!Array.isArray(rows) || rows.length < 2) return [];
  const headers = rows[0].map((cell, index) => {
    const label = cell === null || cell === undefined ? '' : String(cell).trim();
    return label || `col_${index}`;
  });

  return rows.slice(1).reduce((acc, row) => {
    const hasValue = row.some((cell) => cell !== null && cell !== undefined && String(cell).trim() !== '');
    if (!hasValue) return acc;

    const record = {};
    headers.forEach((header, index) => {
      if (row[index] !== null && row[index] !== undefined) {
        record[header] = row[index];
      }
    });
    acc.push(record);
    return acc;
  }, []);
};

/**
 * Safely parses an uploaded `.xlsx` or `.csv` spreadsheet file in the browser
 * without using vulnerable SheetJS (`xlsx`) parsers.
 *
 * @param {File} file - Browser File object selected by the administrator.
 * @returns {Promise<Array<Record<string, unknown>>>} Parsed reservation row objects.
 * @throws {Error} Throws a user-safe Spanish error for unsupported formats or unreadable files.
 */
export const parseSpreadsheetFile = async (file) => {
  if (!file) {
    throw new Error('No se seleccionó ningún archivo.');
  }

  const lowerName = (file.name || '').toLowerCase();
  if (lowerName.endsWith('.xls')) {
    throw new Error(
      'El formato antiguo .xls no está soportado por seguridad. Guarda la planilla como .xlsx o .csv e intenta nuevamente.'
    );
  }

  if (lowerName.endsWith('.csv')) {
    const text = await file.text();
    return rowsMatrixToObjects(parseCsvText(text));
  }

  if (lowerName.endsWith('.xlsx')) {
    const rows = await readSheet(file);
    return rowsMatrixToObjects(rows);
  }

  throw new Error('Formato no soportado. Sube un archivo .xlsx o .csv.');
};
