-- ============================================================================
-- ESQUEMA UNIFICADO Y SEGURO DE SUPABASE - CABAÑAS MANUARA (ALOJAMIENTO)
-- Arquitectura separada: apps/web (Portal Público) <-> Supabase <-> apps/admin
--
-- Instrucciones:
-- 1. Abre tu proyecto en https://supabase.com -> SQL Editor.
-- 2. Copia y ejecuta este script completo (es idempotente y no destructivo).
-- 3. En Supabase -> Authentication -> Users, crea el usuario administrador
--    y desactiva "Allow new users to sign up" en Authentication -> Providers.
-- 4. Si agregas nuevos administradores en el futuro, regístralos ejecutando:
--      INSERT INTO public.admin_users (user_id, email)
--      SELECT id, email FROM auth.users WHERE email = 'nuevo-admin@dominio.cl'
--      ON CONFLICT (user_id) DO NOTHING;
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ============================================================================
-- 0. CONTROL DE ACCESO ADMINISTRADOR (RBAC PARA RLS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.admin_users (
    user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email text,
    created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.admin_users)
       AND (SELECT count(*) FROM auth.users) <= 3 THEN
        INSERT INTO public.admin_users (user_id, email)
        SELECT id, email FROM auth.users
        ON CONFLICT (user_id) DO NOTHING;
    END IF;
END $$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT (
        COALESCE((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false)
        OR EXISTS (
            SELECT 1
            FROM public.admin_users
            WHERE user_id = auth.uid()
        )
    );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

DROP POLICY IF EXISTS "admin_read_own_or_admin" ON public.admin_users;
CREATE POLICY "admin_read_own_or_admin"
    ON public.admin_users
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid() OR public.is_admin());

-- ============================================================================
-- 1. TABLAS DE CATÁLOGO Y CONFIGURACIÓN GLOBAL
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.cabins (
    id text PRIMARY KEY,
    name text NOT NULL,
    type text DEFAULT 'standard',
    "maxCapacity" integer DEFAULT 4,
    color text DEFAULT '#2980b9',
    owner text DEFAULT ''
);
ALTER TABLE public.cabins ADD COLUMN IF NOT EXISTS owner text DEFAULT '';

CREATE TABLE IF NOT EXISTS public.app_settings (
    id text PRIMARY KEY DEFAULT 'default',
    business_config jsonb NOT NULL DEFAULT '{
        "businessName": "Cabañas Manuara",
        "administratorName": "Administrador Principal",
        "primaryColor": "#8C5A32",
        "contactPhone": "+56 9 8456 2244",
        "contactEmail": "cabanasmanuara@gmail.com",
        "logoUrl": "/images/logo_manuara.png",
        "isSetupCompleted": true
    }'::jsonb,
    prices jsonb NOT NULL DEFAULT '{
        "highSeasonAdult": 35000,
        "lowSeasonAdult": 30000,
        "child": 15000
    }'::jsonb,
    season_config jsonb NOT NULL DEFAULT '{
        "highSeasonMonths": [11, 0, 1, 2, 3],
        "highSeasonName": "Temporada Alta",
        "lowSeasonName": "Temporada Baja"
    }'::jsonb,
    discount_config jsonb NOT NULL DEFAULT '{
        "enableGroupDiscount": true,
        "groupMinGuests": 10,
        "groupRatePerAdult": 25000,
        "enableDurationDiscount": false,
        "durationMinNights": 7,
        "durationDiscountPercent": 10
    }'::jsonb,
    updated_at timestamp with time zone DEFAULT timezone('utc'::text, now())
);

INSERT INTO public.app_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 2. TABLAS PRIVADAS DE GESTIÓN (CON DATOS DE CLIENTES / OPERACIÓN)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.referrers (
    id text PRIMARY KEY,
    name text NOT NULL,
    phone text,
    email text,
    "createdAt" text
);

CREATE TABLE IF NOT EXISTS public.reservations (
    id text PRIMARY KEY,
    "cabinId" text NOT NULL,
    "clientName" text,
    "clientPhone" text,
    "startDate" text NOT NULL,
    "endDate" text NOT NULL,
    adults integer DEFAULT 1,
    "childrenCount" integer DEFAULT 0,
    "babiesCount" integer DEFAULT 0,
    "flightIn" text,
    "flightOut" text,
    "isBlock" boolean DEFAULT false,
    "totalCost" numeric DEFAULT 0,
    "depositAmount" numeric DEFAULT 0,
    "paymentMethod" text,
    status text DEFAULT 'confirmed',
    notes text,
    "referrerId" text,
    "referrerStatus" text DEFAULT 'pending',
    external_source text,
    external_uid text,
    external_feed_id text,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now())
);
ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS "clientPhone" text;
ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS "depositAmount" numeric DEFAULT 0;
ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS "paymentMethod" text;
ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS notes text;
ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS "referrerId" text;
ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS "referrerStatus" text DEFAULT 'pending';
ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS external_source text;
ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS external_uid text;
ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS external_feed_id text;

-- Configuración privada de exportación iCal por cabaña (tokens nunca expuestos a anon)
CREATE TABLE IF NOT EXISTS public.cabin_ical_settings (
    cabin_id text PRIMARY KEY REFERENCES public.cabins(id) ON DELETE CASCADE,
    export_token text NOT NULL DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
    updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Feeds iCal externos configurados por cabaña (Expedia, Booking, Airbnb, Vrbo, etc.)
CREATE TABLE IF NOT EXISTS public.ical_feeds (
    id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    cabin_id text NOT NULL REFERENCES public.cabins(id) ON DELETE CASCADE,
    provider text NOT NULL DEFAULT 'expedia' CHECK (provider IN ('expedia', 'booking', 'airbnb', 'vrbo', 'google', 'other')),
    label text NOT NULL,
    ical_url text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    last_synced_at timestamp with time zone,
    last_sync_status text NOT NULL DEFAULT 'never' CHECK (last_sync_status IN ('never', 'ok', 'error')),
    last_sync_message text DEFAULT '',
    last_events_count integer NOT NULL DEFAULT 0,
    created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_ical_feeds_cabin_id
    ON public.ical_feeds (cabin_id);

CREATE INDEX IF NOT EXISTS idx_ical_feeds_active
    ON public.ical_feeds (cabin_id)
    WHERE is_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS idx_reservations_external_feed_uid
    ON public.reservations (external_feed_id, external_uid)
    WHERE external_feed_id IS NOT NULL AND external_uid IS NOT NULL;

-- Garantizar token privado de exportación iCal para cada cabaña existente y futura
CREATE OR REPLACE FUNCTION public.ensure_cabin_ical_settings()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.cabin_ical_settings (cabin_id)
    VALUES (NEW.id)
    ON CONFLICT (cabin_id) DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ensure_cabin_ical_settings ON public.cabins;
CREATE TRIGGER trg_ensure_cabin_ical_settings
    AFTER INSERT ON public.cabins
    FOR EACH ROW EXECUTE FUNCTION public.ensure_cabin_ical_settings();

INSERT INTO public.cabin_ical_settings (cabin_id)
SELECT id FROM public.cabins
ON CONFLICT (cabin_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.admin_notifications (
    id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    type text NOT NULL DEFAULT 'booking_request',
    title text NOT NULL,
    message text NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    read boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now())
);

-- ============================================================================
-- 2B. INTEGRIDAD REFERENCIAL Y RESTRICCIONES DE DOMINIO (FKs Y CHECKS)
-- ============================================================================

UPDATE public.reservations
SET "referrerId" = NULL
WHERE "referrerId" IS NOT NULL AND trim("referrerId") = '';

CREATE OR REPLACE FUNCTION public.normalize_reservation_fks()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF NEW."referrerId" IS NOT NULL AND trim(NEW."referrerId") = '' THEN
        NEW."referrerId" := NULL;
    END IF;
    IF NEW.external_feed_id IS NOT NULL AND trim(NEW.external_feed_id) = '' THEN
        NEW.external_feed_id := NULL;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_normalize_reservation_fks ON public.reservations;
CREATE TRIGGER trg_normalize_reservation_fks
    BEFORE INSERT OR UPDATE ON public.reservations
    FOR EACH ROW EXECUTE FUNCTION public.normalize_reservation_fks();

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_reservations_status') THEN
        ALTER TABLE public.reservations
            ADD CONSTRAINT chk_reservations_status
            CHECK (status IN ('pending', 'confirmed', 'blocked', 'archived', 'cancelled', 'rejected')) NOT VALID;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_reservations_dates_iso') THEN
        ALTER TABLE public.reservations
            ADD CONSTRAINT chk_reservations_dates_iso
            CHECK (
                "startDate" ~ '^\d{4}-\d{2}-\d{2}$'
                AND "endDate" ~ '^\d{4}-\d{2}-\d{2}$'
                AND "endDate" > "startDate"
            ) NOT VALID;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_reservations_cabin') THEN
        ALTER TABLE public.reservations
            ADD CONSTRAINT fk_reservations_cabin
            FOREIGN KEY ("cabinId") REFERENCES public.cabins(id) ON DELETE RESTRICT NOT VALID;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_reservations_referrer') THEN
        ALTER TABLE public.reservations
            ADD CONSTRAINT fk_reservations_referrer
            FOREIGN KEY ("referrerId") REFERENCES public.referrers(id) ON DELETE SET NULL NOT VALID;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_reservations_ical_feed') THEN
        ALTER TABLE public.reservations
            ADD CONSTRAINT fk_reservations_ical_feed
            FOREIGN KEY (external_feed_id) REFERENCES public.ical_feeds(id) ON DELETE SET NULL NOT VALID;
    END IF;
END $$;

-- ============================================================================
-- 3. TABLA PÚBLICA DE DISPONIBILIDAD (SIN DATOS PERSONALES / PII)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.availability_slots (
    id text PRIMARY KEY,
    resource_type text NOT NULL CHECK (resource_type = 'cabin'),
    resource_id text NOT NULL,
    start_date text NOT NULL,
    end_date text NOT NULL,
    updated_at timestamp with time zone DEFAULT timezone('utc'::text, now())
);

-- Limpiar slots legacy distintos a cabañas
DELETE FROM public.availability_slots WHERE resource_type <> 'cabin';

CREATE INDEX IF NOT EXISTS idx_availability_slots_lookup
    ON public.availability_slots (resource_type, resource_id, start_date, end_date);

CREATE OR REPLACE FUNCTION public.safe_iso_daterange(p_start text, p_end text)
RETURNS daterange
LANGUAGE sql
IMMUTABLE
STRICT
AS $$
    SELECT daterange(p_start::date, p_end::date, '[)');
$$;

CREATE OR REPLACE FUNCTION public.sync_cabin_availability_slot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        DELETE FROM public.availability_slots WHERE id = 'cabin:' || OLD.id;
        RETURN OLD;
    END IF;

    IF NEW.status IN ('archived', 'cancelled', 'rejected') THEN
        DELETE FROM public.availability_slots WHERE id = 'cabin:' || NEW.id;
    ELSE
        INSERT INTO public.availability_slots (id, resource_type, resource_id, start_date, end_date, updated_at)
        VALUES ('cabin:' || NEW.id, 'cabin', NEW."cabinId", NEW."startDate", NEW."endDate", now())
        ON CONFLICT (id) DO UPDATE SET
            resource_id = EXCLUDED.resource_id,
            start_date = EXCLUDED.start_date,
            end_date = EXCLUDED.end_date,
            updated_at = now();
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_cabin_availability ON public.reservations;
CREATE TRIGGER trg_sync_cabin_availability
    AFTER INSERT OR UPDATE OR DELETE ON public.reservations
    FOR EACH ROW EXECUTE FUNCTION public.sync_cabin_availability_slot();

INSERT INTO public.availability_slots (id, resource_type, resource_id, start_date, end_date, updated_at)
SELECT 'cabin:' || id, 'cabin', "cabinId", "startDate", "endDate", now()
FROM public.reservations
WHERE (status IS NULL OR status NOT IN ('archived', 'cancelled', 'rejected'))
  AND "startDate" ~ '^\d{4}-\d{2}-\d{2}$'
  AND "endDate" ~ '^\d{4}-\d{2}-\d{2}$'
  AND "endDate" > "startDate"
ON CONFLICT (id) DO UPDATE SET
    resource_id = EXCLUDED.resource_id,
    start_date = EXCLUDED.start_date,
    end_date = EXCLUDED.end_date,
    updated_at = now();

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'excl_availability_slots_no_overlap') THEN
        BEGIN
            ALTER TABLE public.availability_slots
                ADD CONSTRAINT excl_availability_slots_no_overlap
                EXCLUDE USING gist (
                    resource_type WITH =,
                    resource_id WITH =,
                    public.safe_iso_daterange(start_date, end_date) WITH &&
                );
        EXCEPTION WHEN exclusion_violation OR data_exception THEN
            RAISE NOTICE 'No se pudo activar excl_availability_slots_no_overlap por datos o solapamientos históricos; los locks transaccionales en RPC permanecen activos.';
        END;
    END IF;
END $$;

-- ============================================================================
-- 4. CÁLCULO SERVER-SIDE Y RPC SEGURA DE PRE-RESERVA PÚBLICA (SOLO CABAÑAS)
-- ============================================================================

-- Retirar sobrecargas y funciones obsoletas de versiones previas
DROP FUNCTION IF EXISTS public.calculate_car_booking_cost(text, date, date);
DROP FUNCTION IF EXISTS public.create_public_booking_request(
    text, text, text, text, text, integer, integer, integer, numeric, numeric, text, text, text, text, numeric, numeric, text, text
);

CREATE OR REPLACE FUNCTION public.calculate_cabin_booking_cost(
    p_start_date date,
    p_end_date date,
    p_adults integer,
    p_children integer
)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_prices jsonb;
    v_season jsonb;
    v_discount jsonb;
    v_high_adult numeric;
    v_low_adult numeric;
    v_child_price numeric;
    v_high_months integer[];
    v_enable_group boolean;
    v_group_min integer;
    v_group_rate numeric;
    v_enable_duration boolean;
    v_duration_min integer;
    v_duration_pct numeric;
    v_nights integer;
    v_total_guests integer;
    v_day date;
    v_month_zero integer;
    v_adult_rate numeric;
    v_total numeric := 0;
BEGIN
    IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date <= p_start_date THEN
        RETURN 0;
    END IF;

    SELECT prices, season_config, discount_config
    INTO v_prices, v_season, v_discount
    FROM public.app_settings
    WHERE id = 'default';

    v_high_adult := COALESCE((v_prices ->> 'highSeasonAdult')::numeric, 35000);
    v_low_adult := COALESCE((v_prices ->> 'lowSeasonAdult')::numeric, 30000);
    v_child_price := COALESCE((v_prices ->> 'child')::numeric, 15000);

    SELECT COALESCE(array_agg(elem::integer), ARRAY[11, 0, 1, 2, 3])
    INTO v_high_months
    FROM jsonb_array_elements_text(COALESCE(v_season -> 'highSeasonMonths', '[11,0,1,2,3]'::jsonb)) AS elem;

    v_enable_group := COALESCE((v_discount ->> 'enableGroupDiscount')::boolean, true);
    v_group_min := COALESCE((v_discount ->> 'groupMinGuests')::integer, 10);
    v_group_rate := COALESCE((v_discount ->> 'groupRatePerAdult')::numeric, 25000);

    v_enable_duration := COALESCE((v_discount ->> 'enableDurationDiscount')::boolean, false);
    v_duration_min := COALESCE((v_discount ->> 'durationMinNights')::integer, 7);
    v_duration_pct := COALESCE((v_discount ->> 'durationDiscountPercent')::numeric, 10);

    v_nights := (p_end_date - p_start_date);
    v_total_guests := GREATEST(0, COALESCE(p_adults, 0)) + GREATEST(0, COALESCE(p_children, 0));

    v_day := p_start_date;
    WHILE v_day < p_end_date LOOP
        v_month_zero := EXTRACT(MONTH FROM v_day)::integer - 1;
        IF v_month_zero = ANY(v_high_months) THEN
            v_adult_rate := v_high_adult;
        ELSE
            v_adult_rate := v_low_adult;
        END IF;

        IF v_enable_group AND v_total_guests >= v_group_min AND v_group_rate > 0 THEN
            v_adult_rate := v_group_rate;
        END IF;

        v_total := v_total + (GREATEST(1, COALESCE(p_adults, 1)) * v_adult_rate)
                           + (GREATEST(0, COALESCE(p_children, 0)) * v_child_price);
        v_day := v_day + 1;
    END LOOP;

    IF v_enable_duration AND v_nights >= v_duration_min AND v_duration_pct > 0 THEN
        v_total := GREATEST(0, v_total - (v_total * v_duration_pct / 100.0));
    END IF;

    RETURN ROUND(GREATEST(0, v_total));
END;
$$;

REVOKE ALL ON FUNCTION public.calculate_cabin_booking_cost(date, date, integer, integer) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.create_public_booking_request(
    p_cabin_id text,
    p_client_name text,
    p_client_phone text,
    p_start_date text,
    p_end_date text,
    p_adults integer DEFAULT 1,
    p_children_count integer DEFAULT 0,
    p_babies_count integer DEFAULT 0,
    p_total_cost numeric DEFAULT 0,
    p_deposit_amount numeric DEFAULT 0,
    p_notes text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_clean_name text;
    v_clean_phone text;
    v_clean_notes text;
    v_clean_cabin_id text;
    v_start_date date;
    v_end_date date;
    v_adults integer;
    v_children integer;
    v_babies integer;
    v_cabin_name text;
    v_cabin_capacity integer;
    v_cabin_total numeric := 0;
    v_cabin_deposit numeric := 0;
    v_cabin_res_id text;
    v_notif_id text;
    v_notif_message text;
    v_has_conflict boolean := false;
BEGIN
    v_clean_name := left(trim(COALESCE(p_client_name, '')), 120);
    v_clean_phone := left(trim(COALESCE(p_client_phone, '')), 30);
    v_clean_notes := left(trim(COALESCE(p_notes, '')), 1000);
    v_clean_cabin_id := NULLIF(trim(COALESCE(p_cabin_id, '')), '');

    IF length(v_clean_name) < 2 OR length(v_clean_phone) < 6 THEN
        RAISE EXCEPTION 'Nombre y teléfono válidos son obligatorios.';
    END IF;

    IF v_clean_cabin_id IS NULL THEN
        RAISE EXCEPTION 'Debes seleccionar una cabaña válida.';
    END IF;

    IF COALESCE(p_start_date, '') !~ '^\d{4}-\d{2}-\d{2}$'
       OR COALESCE(p_end_date, '') !~ '^\d{4}-\d{2}-\d{2}$' THEN
        RAISE EXCEPTION 'Formato de fechas inválido. Utiliza YYYY-MM-DD.';
    END IF;

    v_start_date := p_start_date::date;
    v_end_date := p_end_date::date;

    IF v_start_date < CURRENT_DATE THEN
        RAISE EXCEPTION 'No se permiten fechas pasadas desde el portal público.';
    END IF;

    IF v_end_date <= v_start_date THEN
        RAISE EXCEPTION 'La fecha de salida debe ser posterior a la llegada.';
    END IF;

    IF (v_end_date - v_start_date) > 365 THEN
        RAISE EXCEPTION 'La estadía solicitada supera el límite máximo permitido.';
    END IF;

    v_adults := COALESCE(p_adults, 1);
    v_children := COALESCE(p_children_count, 0);
    v_babies := COALESCE(p_babies_count, 0);

    IF v_adults < 1 OR v_adults > 30 OR v_children < 0 OR v_children > 30 OR v_babies < 0 OR v_babies > 20 THEN
        RAISE EXCEPTION 'La cantidad de huéspedes ingresada no es válida.';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext('cabin:' || v_clean_cabin_id));

    SELECT name, COALESCE("maxCapacity", 1)
    INTO v_cabin_name, v_cabin_capacity
    FROM public.cabins
    WHERE id = v_clean_cabin_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La cabaña seleccionada no existe.';
    END IF;

    IF (v_adults + v_children) > v_cabin_capacity THEN
        RAISE EXCEPTION 'La cantidad de huéspedes supera la capacidad máxima de esta cabaña.';
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM public.availability_slots
        WHERE resource_type = 'cabin'
          AND resource_id = v_clean_cabin_id
          AND start_date::date < v_end_date
          AND end_date::date > v_start_date
    ) INTO v_has_conflict;

    IF v_has_conflict THEN
        RAISE EXCEPTION 'La cabaña seleccionada ya no está disponible en esas fechas.';
    END IF;

    v_cabin_total := public.calculate_cabin_booking_cost(v_start_date, v_end_date, v_adults, v_children);
    v_cabin_deposit := ROUND(v_cabin_total * 0.5);
    v_cabin_res_id := 'web-' || extract(epoch from clock_timestamp())::bigint::text || '-' || substr(md5(random()::text), 1, 6);

    INSERT INTO public.reservations (
        id, "cabinId", "clientName", "clientPhone", "startDate", "endDate",
        adults, "childrenCount", "babiesCount", "isBlock",
        "totalCost", "depositAmount", "paymentMethod", status, notes
    ) VALUES (
        v_cabin_res_id, v_clean_cabin_id, v_clean_name, v_clean_phone,
        to_char(v_start_date, 'YYYY-MM-DD'), to_char(v_end_date, 'YYYY-MM-DD'),
        v_adults, v_children, v_babies, false,
        v_cabin_total, v_cabin_deposit, 'Por Confirmar', 'pending', v_clean_notes
    );

    v_notif_id := 'notif-' || extract(epoch from clock_timestamp())::bigint::text || '-' || substr(md5(random()::text), 1, 6);
    v_notif_message := format(
        'SOLICITUD PENDIENTE: %s solicita %s (%s al %s) por $%s.',
        v_clean_name,
        v_cabin_name,
        to_char(v_start_date, 'DD/MM/YYYY'),
        to_char(v_end_date, 'DD/MM/YYYY'),
        v_cabin_total::bigint::text
    );

    INSERT INTO public.admin_notifications (id, type, title, message, metadata, read)
    VALUES (
        v_notif_id,
        'booking_request',
        'Nueva Solicitud de Reserva Web',
        v_notif_message,
        jsonb_build_object(
            'cabinReservationId', v_cabin_res_id,
            'clientName', v_clean_name,
            'clientPhone', v_clean_phone,
            'startDate', to_char(v_start_date, 'YYYY-MM-DD'),
            'endDate', to_char(v_end_date, 'YYYY-MM-DD'),
            'totalCost', v_cabin_total
        ),
        false
    );

    RETURN jsonb_build_object(
        'cabinReservationId', v_cabin_res_id,
        'notificationId', v_notif_id,
        'status', 'pending',
        'totalCost', v_cabin_total,
        'depositAmount', v_cabin_deposit
    );
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_booking_request(
    text, text, text, text, text, integer, integer, integer, numeric, numeric, text
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.create_public_booking_request(
    text, text, text, text, text, integer, integer, integer, numeric, numeric, text
) TO anon, authenticated;

-- ============================================================================
-- 5. SEGURIDAD A NIVEL DE FILA (RLS ESTRICTA CON ROL ADMIN)
-- ============================================================================

ALTER TABLE public.cabins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cabin_ical_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ical_feeds ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir todo acceso cabañas" ON public.cabins;
DROP POLICY IF EXISTS "Permitir todo acceso anónimo cabañas" ON public.cabins;
DROP POLICY IF EXISTS "Permitir todo acceso reservas" ON public.reservations;
DROP POLICY IF EXISTS "Permitir todo acceso anónimo reservas" ON public.reservations;
DROP POLICY IF EXISTS "Permitir todo acceso anónimo referentes" ON public.referrers;

DROP POLICY IF EXISTS "public_read_cabins" ON public.cabins;
CREATE POLICY "public_read_cabins" ON public.cabins FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "admin_write_cabins" ON public.cabins;
CREATE POLICY "admin_write_cabins" ON public.cabins FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "public_read_app_settings" ON public.app_settings;
CREATE POLICY "public_read_app_settings" ON public.app_settings FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "admin_write_app_settings" ON public.app_settings;
CREATE POLICY "admin_write_app_settings" ON public.app_settings FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "public_read_availability_slots" ON public.availability_slots;
CREATE POLICY "public_read_availability_slots" ON public.availability_slots FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "admin_all_reservations" ON public.reservations;
CREATE POLICY "admin_all_reservations" ON public.reservations FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_all_referrers" ON public.referrers;
CREATE POLICY "admin_all_referrers" ON public.referrers FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_all_notifications" ON public.admin_notifications;
CREATE POLICY "admin_all_notifications" ON public.admin_notifications FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_all_cabin_ical_settings" ON public.cabin_ical_settings;
CREATE POLICY "admin_all_cabin_ical_settings" ON public.cabin_ical_settings FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_all_ical_feeds" ON public.ical_feeds;
CREATE POLICY "admin_all_ical_feeds" ON public.ical_feeds FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- 6. STORAGE PRIVADO PARA DOCUMENTOS (COTIZACIONES Y CARTAS DE INVITACIÓN)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('quotes', 'quotes', false, 10485760, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY['application/pdf'];

DROP POLICY IF EXISTS "Public Access" ON storage.objects;
DROP POLICY IF EXISTS "public_read_quotes" ON storage.objects;
DROP POLICY IF EXISTS "admin_manage_quotes_objects" ON storage.objects;
CREATE POLICY "admin_manage_quotes_objects"
    ON storage.objects
    FOR ALL
    TO authenticated
    USING (bucket_id = 'quotes' AND public.is_admin())
    WITH CHECK (bucket_id = 'quotes' AND public.is_admin());

-- ============================================================================
-- 7. PUBLICACIÓN REALTIME (SINCRONIZACIÓN INSTANTÁNEA WEB <-> ADMIN)
-- ============================================================================

DO $$
DECLARE
    t text;
    tables text[] := ARRAY[
        'cabins',
        'app_settings',
        'availability_slots',
        'reservations',
        'referrers',
        'admin_notifications',
        'cabin_ical_settings',
        'ical_feeds'
    ];
BEGIN
    FOREACH t IN ARRAY tables LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_publication_tables
            WHERE pubname = 'supabase_realtime'
              AND schemaname = 'public'
              AND tablename = t
        ) THEN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
        END IF;
    END LOOP;
END $$;
