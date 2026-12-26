const VEHICLE_NOTE_LINE_REGEX = /^🚗\s*Vehículo:\s*Sí(?:\s*(?:—|-|:)\s*(.*))?$/i;

/**
 * Extracts the structured vehicle note line from a reservation's notes field.
 *
 * Keeps the "has vehicle" form state in sync when editing an existing reservation
 * without duplicating the generated line inside the free-text notes area.
 *
 * @param {string | null | undefined} notes - Raw reservation notes stored in the database.
 * @returns {{ hasVehicle: boolean, vehicleDetail: string, cleanNotes: string }} Parsed vehicle state and remaining notes.
 */
export const parseVehicleNote = (notes) => {
  if (typeof notes !== 'string' || !notes.trim()) {
    return { hasVehicle: false, vehicleDetail: '', cleanNotes: '' };
  }

  let hasVehicle = false;
  let vehicleDetail = '';
  const remainingLines = [];

  for (const rawLine of notes.split(/\r?\n/)) {
    const match = rawLine.trim().match(VEHICLE_NOTE_LINE_REGEX);
    if (match) {
      hasVehicle = true;
      const detail = (match[1] || '').trim();
      if (detail) {
        vehicleDetail = detail;
      }
      continue;
    }
    remainingLines.push(rawLine);
  }

  return {
    hasVehicle,
    vehicleDetail,
    cleanNotes: remainingLines.join('\n').trim()
  };
};

/**
 * Builds the canonical single-line vehicle note for a cabin reservation.
 *
 * @param {string | null | undefined} vehicleDetail - Optional vehicle description (model, plate, notes).
 * @returns {string} Formatted vehicle note line.
 */
export const formatVehicleNoteLine = (vehicleDetail) => {
  const normalizedDetail =
    typeof vehicleDetail === 'string' ? vehicleDetail.replace(/\s+/g, ' ').trim() : '';
  return normalizedDetail ? `🚗 Vehículo: Sí — ${normalizedDetail}` : '🚗 Vehículo: Sí';
};

/**
 * Merges or removes the structured vehicle note line inside a reservation's notes text.
 *
 * Idempotent: strips any prior vehicle note line before applying the requested state
 * so repeated edits never duplicate lines.
 *
 * @param {string | null | undefined} notes - Free-text reservation notes.
 * @param {boolean} hasVehicle - Whether the guest has a vehicle.
 * @param {string | null | undefined} [vehicleDetail=''] - Optional detail about the vehicle.
 * @returns {string} Combined notes text ready to persist in `reservations.notes`.
 */
export const applyVehicleNote = (notes, hasVehicle, vehicleDetail = '') => {
  const { cleanNotes } = parseVehicleNote(notes);
  if (!hasVehicle) {
    return cleanNotes;
  }

  const vehicleLine = formatVehicleNoteLine(vehicleDetail);
  return cleanNotes ? `${vehicleLine}\n${cleanNotes}` : vehicleLine;
};
