-- ============================================================================
-- PROGRAMACIÓN AUTOMÁTICA DE SINCRONIZACIÓN iCal (pg_cron + pg_net + Vault)
-- Cabañas Manuara — Expedia / Booking / Airbnb / Vrbo
--
-- Instrucciones (ejecutar una sola vez en Supabase -> SQL Editor):
-- 1. Primero ejecuta supabase/schema.sql y despliega las Edge Functions:
--      supabase functions deploy ical-export
--      supabase functions deploy ical-sync
-- 2. Configura el secreto ICAL_CRON_SECRET en Supabase Edge Functions:
--      supabase secrets set ICAL_CRON_SECRET="<TU_SECRETO_LARGO_ALEATORIO>"
-- 3. Reemplaza los dos placeholders de abajo (<PROJECT_URL> y <TU_SECRETO_LARGO_ALEATORIO>)
--    y ejecuta este script en el SQL Editor de Supabase.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Guardar URL del proyecto y secreto de cron en Supabase Vault (sin exponerlos en código)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'manuara_project_url') THEN
        PERFORM vault.create_secret('https://<PROJECT_REF>.supabase.co', 'manuara_project_url');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'manuara_ical_cron_secret') THEN
        PERFORM vault.create_secret('<TU_SECRETO_LARGO_ALEATORIO>', 'manuara_ical_cron_secret');
    END IF;
END $$;

-- Reemplazar job previo si existía (idempotente)
DO $$
DECLARE
    v_job_id bigint;
BEGIN
    SELECT jobid INTO v_job_id
    FROM cron.job
    WHERE jobname = 'manuara-ical-sync-every-15m';

    IF v_job_id IS NOT NULL THEN
        PERFORM cron.unschedule(v_job_id);
    END IF;
END $$;

-- Sincronizar automáticamente todos los calendarios externos activos cada 15 minutos
SELECT cron.schedule(
    'manuara-ical-sync-every-15m',
    '*/15 * * * *',
    $$
    SELECT net.http_post(
        url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'manuara_project_url') || '/functions/v1/ical-sync',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'manuara_ical_cron_secret')
        ),
        body := '{"source":"pg_cron"}'::jsonb,
        timeout_milliseconds := 25000
    ) AS request_id;
    $$
);
