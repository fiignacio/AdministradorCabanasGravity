const SAFE_RPC_ERROR_PREFIXES = [
  'Nombre y teléfono',
  'Debes seleccionar al menos',
  'Formato de fechas',
  'No se permiten fechas pasadas',
  'La fecha de salida debe ser posterior',
  'La estadía solicitada supera',
  'La cantidad de huéspedes',
  'La cabaña seleccionada',
  'El vehículo seleccionado',
  'Las fechas del vehículo'
];

const ERROR_CODE_MAP = {
  '23505': 'Ya existe un registro duplicado con estos datos.',
  '23503': 'No se puede completar la operación porque existen registros relacionados.',
  '23514': 'Algunos datos ingresados no cumplen con el formato o rango permitido.',
  '23P01': 'El recurso seleccionado ya se encuentra ocupado en esas fechas.',
  '42501': 'No tienes permisos suficientes para realizar esta operación.',
  PGRST301: 'Tu sesión expiró. Vuelve a iniciar sesión para continuar.'
};

/**
 * Checks whether a PostgreSQL user-raised exception (P0001) contains an
 * intentional Spanish business validation message safe to display in UI.
 *
 * @param {string} message - Raw error message from Supabase/PostgreSQL.
 * @returns {boolean} True when the message matches a known business validation rule.
 */
const isWhitelistedBusinessMessage = (message) =>
  SAFE_RPC_ERROR_PREFIXES.some((prefix) => message.startsWith(prefix));

/**
 * Translates raw Supabase, PostgreSQL, Storage, or network errors into
 * user-safe Spanish messages without leaking table names, SQL, or stack traces.
 *
 * @param {unknown} error - Caught exception or Supabase error object.
 * @param {string} [fallbackMessage] - Default message when no specific mapping matches.
 * @returns {string} Safe, human-readable error message for UI display.
 */
export const getSafeErrorMessage = (
  error,
  fallbackMessage = 'Ocurrió un error inesperado. Intenta nuevamente.'
) => {
  if (!error) return fallbackMessage;

  const code = typeof error === 'object' && error !== null ? String(error.code || '') : '';
  const rawMessage =
    typeof error === 'string'
      ? error
      : typeof error === 'object' && error !== null && typeof error.message === 'string'
        ? error.message
        : '';

  if (code && ERROR_CODE_MAP[code]) {
    return ERROR_CODE_MAP[code];
  }

  if (code === 'P0001' && isWhitelistedBusinessMessage(rawMessage)) {
    return rawMessage;
  }

  if (isWhitelistedBusinessMessage(rawMessage)) {
    return rawMessage;
  }

  if (rawMessage.includes('Failed to fetch') || rawMessage.includes('NetworkError')) {
    return 'No hay conexión con el servidor. Verifica tu internet e intenta nuevamente.';
  }

  if (rawMessage === 'Invalid login credentials') {
    return 'Credenciales inválidas. Verifica tu correo y contraseña.';
  }

  return fallbackMessage;
};
