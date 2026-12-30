import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@4';
import {
  buildCorsHeaders,
  generateIcalFeed,
  timingSafeEqual
} from '../_shared/icalCore.ts';

const querySchema = z.object({
  cabinId: z.string().trim().min(1).max(80),
  token: z.string().trim().min(16).max(128),
  excludeSource: z
    .enum(['expedia', 'booking', 'airbnb', 'vrbo', 'google', 'other'])
    .optional()
});

interface ReservationRow {
  id: string;
  startDate: string;
  endDate: string;
  status: string | null;
  external_source: string | null;
}

Deno.serve(async (req: Request): Promise<Response> => {
  const corsHeaders = buildCorsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== 'GET') {
    return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
  }

  const url = new URL(req.url);
  const parsed = querySchema.safeParse({
    cabinId: url.searchParams.get('cabinId') ?? '',
    token: url.searchParams.get('token') ?? '',
    excludeSource: url.searchParams.get('excludeSource') ?? undefined
  });

  if (!parsed.success) {
    return new Response('Parámetros de calendario inválidos.', {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response('Servicio de calendario no configurado.', {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { cabinId, token, excludeSource } = parsed.data;

  const { data: settingsRow, error: settingsError } = await supabase
    .from('cabin_ical_settings')
    .select('cabin_id, export_token')
    .eq('cabin_id', cabinId)
    .maybeSingle();

  if (settingsError || !settingsRow || !timingSafeEqual(settingsRow.export_token, token)) {
    return new Response('Enlace de calendario no autorizado.', {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }

  const { data: cabinRow } = await supabase
    .from('cabins')
    .select('id, name')
    .eq('id', cabinId)
    .maybeSingle();

  const { data: reservations, error: resError } = await supabase
    .from('reservations')
    .select('id, startDate, endDate, status, external_source')
    .eq('cabinId', cabinId);

  if (resError) {
    return new Response('No se pudo generar el calendario en este momento.', {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }

  const inactiveStatuses = new Set(['archived', 'cancelled', 'rejected']);
  const slots = ((reservations || []) as ReservationRow[])
    .filter((row) => !row.status || !inactiveStatuses.has(row.status))
    .filter((row) => !excludeSource || row.external_source !== excludeSource)
    .map((row) => ({ id: row.id, startDate: row.startDate, endDate: row.endDate }));

  const icsBody = generateIcalFeed({
    cabinId,
    cabinName: cabinRow?.name || `Cabaña ${cabinId}`,
    slots,
    businessName: 'Cabañas Manuara'
  });

  const safeFileCabin = cabinId.replace(/[^a-zA-Z0-9_-]/g, '');
  return new Response(icsBody, {
    status: 200,
    headers: {
      ...corsHeaders,
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `inline; filename="cabanas-manuara-${safeFileCabin}.ics"`,
      'Cache-Control': 'no-cache, no-store, must-revalidate'
    }
  });
});
