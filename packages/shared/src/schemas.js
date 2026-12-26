import { z } from 'zod';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates strict YYYY-MM-DD calendar date strings.
 */
export const isoDateSchema = z
  .string()
  .regex(ISO_DATE_REGEX, 'La fecha debe tener formato YYYY-MM-DD.');

/**
 * Validates incoming booking request payloads from the public web portal
 * before invoking the Supabase RPC.
 */
export const publicBookingRequestSchema = z
  .object({
    cabinId: z.string().trim().min(1).nullable().optional(),
    clientName: z
      .string()
      .trim()
      .min(2, 'Ingresa tu nombre completo.')
      .max(120, 'El nombre es demasiado largo.'),
    clientPhone: z
      .string()
      .trim()
      .min(6, 'Ingresa un teléfono o WhatsApp válido.')
      .max(30, 'El teléfono es demasiado largo.'),
    startDate: isoDateSchema,
    endDate: isoDateSchema,
    adults: z.coerce.number().int().min(1).max(30),
    childrenCount: z.coerce.number().int().min(0).max(30).default(0),
    babiesCount: z.coerce.number().int().min(0).max(20).default(0),
    totalCost: z.coerce.number().min(0).default(0),
    depositAmount: z.coerce.number().min(0).default(0),
    notes: z.string().max(1000).optional().default(''),
    carId: z.string().trim().nullable().optional(),
    carStartDate: isoDateSchema.nullable().optional(),
    carEndDate: isoDateSchema.nullable().optional(),
    carTotalCost: z.coerce.number().min(0).optional().default(0),
    carDepositAmount: z.coerce.number().min(0).optional().default(0),
    notificationTitle: z.string().max(160).optional(),
    notificationMessage: z.string().max(1000).optional()
  })
  .refine((data) => data.endDate > data.startDate, {
    message: 'La fecha de salida debe ser posterior a la llegada.',
    path: ['endDate']
  })
  .refine(
    (data) => Boolean(data.cabinId || (data.carId && data.carId !== 'none')),
    {
      message: 'Debes seleccionar al menos una cabaña o un vehículo.',
      path: ['cabinId']
    }
  )
  .refine(
    (data) => {
      if (!data.carId || data.carId === 'none') return true;
      const carStart = data.carStartDate || data.startDate;
      const carEnd = data.carEndDate || data.endDate;
      return carEnd > carStart;
    },
    {
      message: 'La devolución del vehículo debe ser posterior al retiro.',
      path: ['carEndDate']
    }
  );

/**
 * Validates cabin reservation payloads created or edited in the Admin Panel.
 */
export const cabinReservationSchema = z
  .object({
    cabinId: z.string().trim().min(1, 'Seleccione una cabaña válida.'),
    clientName: z.string().trim().min(1, 'El nombre del cliente es obligatorio.').max(120),
    clientPhone: z.string().trim().max(30).optional().default(''),
    startDate: isoDateSchema,
    endDate: isoDateSchema,
    adults: z.coerce.number().int().min(0).max(30),
    childrenCount: z.coerce.number().int().min(0).max(30).default(0),
    babiesCount: z.coerce.number().int().min(0).max(20).default(0),
    isBlock: z.boolean().default(false),
    totalCost: z.coerce.number().min(0),
    depositAmount: z.coerce.number().min(0).default(0),
    status: z
      .enum(['pending', 'confirmed', 'blocked', 'archived', 'cancelled', 'rejected'])
      .default('confirmed')
  })
  .refine((data) => data.endDate > data.startDate, {
    message: 'La fecha de salida debe ser posterior a la de entrada.',
    path: ['endDate']
  });

/**
 * Validates a payload against a Zod schema and returns the first Spanish error message on failure.
 *
 * @template T
 * @param {import('zod').ZodType<T>} schema - Zod schema to apply.
 * @param {unknown} payload - Untrusted input data.
 * @returns {{success: true, data: T} | {success: false, error: string}} Validation result.
 */
export const validateWithSchema = (schema, payload) => {
  const parsed = schema.safeParse(payload);
  if (parsed.success) {
    return { success: true, data: parsed.data };
  }
  const firstIssue = parsed.error.issues?.[0];
  return {
    success: false,
    error: firstIssue?.message || 'Los datos ingresados no son válidos.'
  };
};
