-- =================================================================
-- SCRIPT DE ENTIDADES DE QA / SEED DATA - ADMINISTRADOR DE CABAÑAS
-- Proyecto: Cabañas Manuara
-- Descripción: Conjunto de datos de prueba para validación QA en entorno aislado
--
-- PROTECCIÓN CONTRA EJECUCIÓN ACCIDENTAL EN PRODUCCIÓN:
-- Para ejecutar este script en un entorno LOCAL o STAGING, ejecuta
-- dentro de la misma transacción:
--   BEGIN;
--   SET LOCAL app.allow_qa_seed = 'true';
--   ... (contenido de este script) ...
--   COMMIT;
-- =================================================================

DO $$
BEGIN
    IF COALESCE(current_setting('app.allow_qa_seed', true), '') <> 'true' THEN
        RAISE EXCEPTION 'Bloqueado por seguridad: qa_entities_seed.sql requiere SET LOCAL app.allow_qa_seed = ''true'' en un entorno aislado (nunca producción).';
    END IF;
END $$;

-- 1. CABAÑAS
INSERT INTO public.cabins (id, name, type, "maxCapacity", color) VALUES
('CAB-101', 'Cabaña Volcán Rano Raraku', 'large', 8, '#D35400'),
('CAB-102', 'Cabaña Anakena Sun', 'small', 3, '#556B2F'),
('CAB-103', 'Cabaña Moai Sunset', 'medium', 5, '#B8860B'),
('CAB-104', 'Cabaña Tahai Wave', 'medium', 4, '#CD853F')
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    type = EXCLUDED.type,
    "maxCapacity" = EXCLUDED."maxCapacity",
    color = EXCLUDED.color;

-- 2. REFERENTES / AGENCIAS
INSERT INTO public.referrers (id, name, phone, email, "createdAt") VALUES
('REF-601', 'Agencia Viajes Rapa Nui Travel', '+56987654321', 'contacto@rapanuitravel.cl', '2026-08-01T10:00:00.000Z'),
('REF-602', 'Guía Independiente Hitori', '+56955512345', 'hitori.contacto@gmail.com', '2026-08-15T14:30:00.000Z')
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    phone = EXCLUDED.phone,
    email = EXCLUDED.email;

-- 3. RESERVAS DE CABAÑAS (Confirmada, Bloqueada, Con Referente, Abono Parcial)
INSERT INTO public.reservations (
    id, "cabinId", "clientName", "clientPhone", "startDate", "endDate",
    adults, "childrenCount", "babiesCount", "flightIn", "flightOut",
    "isBlock", "totalCost", "depositAmount", "paymentMethod", status, notes, "referrerId", "referrerStatus"
) VALUES
(
    'RES-1001', 'CAB-101', 'Carlos Mendoza', '+56912345678', '2026-10-01', '2026-10-06',
    4, 2, 0, 'LA841', 'LA842',
    false, 450000, 150000, 'Transferencia', 'confirmed', 'Pasajeros solicitan cuna adicional para bebé', 'REF-601', 'pending'
),
(
    'RES-1002', 'CAB-102', 'Mantenimiento Fontanería', NULL, '2026-10-10', '2026-10-12',
    0, 0, 0, NULL, NULL,
    true, 0, 0, NULL, 'blocked', 'Bloqueo técnico por mantenimiento programado de cañerías', NULL, 'none'
),
(
    'RES-1003', 'CAB-103', 'María José Silva', '+56998765432', '2026-10-03', '2026-10-08',
    2, 1, 1, 'LA843', 'LA844',
    false, 320000, 320000, 'Efectivo', 'confirmed', 'Pagado 100% al check-in por adelantado', 'REF-602', 'paid'
)
ON CONFLICT (id) DO UPDATE SET
    "clientName" = EXCLUDED."clientName",
    "startDate" = EXCLUDED."startDate",
    "endDate" = EXCLUDED."endDate",
    "totalCost" = EXCLUDED."totalCost",
    "depositAmount" = EXCLUDED."depositAmount";
