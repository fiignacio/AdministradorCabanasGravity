# Cabañas Manuara — Arquitectura Monorepo Separada

Este repositorio separa la **Página Web Pública** y el **Panel Administrador** en dos proyectos independientes que se comunican en tiempo real a través de **Supabase**, cumpliendo con los estándares definidos en `RULES.md` y `.agents/AGENTS.md`.

## Estructura del Proyecto

```text
├── apps/
│   ├── web/              # Sitio Web Público de Cabañas Manuara (puerto 5173)
│   │   └── src/
│   │       ├── components/  # Secciones editoriales, cotizador y diálogo nativo
│   │       ├── hooks/       # useBookingQuote (cotización, disponibilidad y pre-reserva)
│   │       ├── pages/       # PublicAvailability (orquestador de página)
│   │       └── store/       # usePublicStore (Supabase Realtime + validación Zod)
│   └── admin/            # Panel Administrador PWA (puerto 5174)
│       └── src/
│           ├── components/  # Modales, Sidebar, Layout, AdminNotifications
│           ├── config/      # Constantes compartidas, features y publicUrl
│           ├── hooks/       # useTimelineScroll (pan, rueda horizontal, auto-scroll)
│           ├── pages/       # Dashboard, Calendarios, Reservas, Reportes, Referentes
│           ├── services/    # Storage privado, exportación PDF/CSV segura, importación XLSX/CSV
│           └── store/       # useStore (Zustand con partialize sin PII + rollback optimista)
├── packages/
│   └── shared/           # @cabanas/shared: Supabase, precios, fechas, WhatsApp, errores y esquemas Zod
├── e2e/                  # Pruebas End-to-End con Playwright (entorno 100% aislado con mocks)
├── supabase/
│   ├── schema.sql        # Esquema unificado, RBAC admin_users, FKs, RPC segura, Storage privado y RLS
│   └── qa_entities_seed.sql
├── RULES.md              # Estándares obligatorios de ingeniería y seguridad
└── BUGS_LOG.md           # Registro de causa raíz, solución y tests de regresión
```

## Cómo se Comunican Ambos Proyectos

1. **Catálogos y Configuración (`Admin → Web`)**:
   - Cabañas (`cabins`) y la configuración global (`app_settings`: marca, teléfono, email, logo, tarifas, temporadas alta/baja y descuentos) se guardan en Supabase y se sincronizan vía **Realtime** hacia `apps/web`.
2. **Disponibilidad Segura sin Datos Personales (`Admin → Web`)**:
   - Triggers en PostgreSQL replican automáticamente solo los rangos de fechas ocupadas hacia `availability_slots` (sin nombres, teléfonos, pagos ni notas). `apps/web` consulta y escucha cambios en tiempo real únicamente desde esa tabla.
3. **Solicitudes de Pre-Reserva y Notificaciones (`Web → Admin`)**:
   - Cuando un visitante envía una solicitud en `apps/web`, se invoca la RPC `create_public_booking_request`, que:
     - Valida fechas ISO futuras, existencia/actividad de recursos y capacidad máxima.
     - Recalcula todas las tarifas y el abono del 50% en el servidor (ignorando montos manipulados desde el cliente).
     - Usa `pg_advisory_xact_lock` + restricción `EXCLUDE USING gist` para prevenir dobles reservas simultáneas.
     - Inserta la reserva **siempre** en estado `pending` (aprobación manual obligatoria) y registra una alerta en `admin_notifications`.
4. **Documentos Privados (Cotizaciones y Cartas de Invitación)**:
   - Los PDFs generados en `apps/admin` se almacenan en el bucket privado `quotes` (`public = false`) bajo rutas UUID no predecibles y se comparten mediante **Signed URLs temporales (7 días)**.

## Configuración Inicial y Hardening en Supabase

### 1. Base de Datos, RBAC y Storage Privado
1. Abre **Supabase → SQL Editor** y ejecuta completo [supabase/schema.sql](supabase/schema.sql) (idempotente y no destructivo).
2. Abre **Supabase → Authentication → Users** y crea el usuario administrador (correo y contraseña).
3. En **Supabase → Authentication → Providers → Email**, desactiva **"Allow new users to sign up"** para impedir registros públicos.
4. Verifica que tu usuario quedó autorizado en `public.admin_users`:
   ```sql
   SELECT * FROM public.admin_users;
   ```
   Para autorizar administradores adicionales en el futuro:
   ```sql
   INSERT INTO public.admin_users (user_id, email)
   SELECT id, email FROM auth.users WHERE email = 'nuevo-admin@dominio.cl'
   ON CONFLICT (user_id) DO NOTHING;
   ```

### 2. Variables de Entorno Locales
Crea los archivos `.env` a partir de sus ejemplos (nunca los subas a Git):

- **`apps/web/.env`** (copia de `apps/web/.env.example`):
  ```env
  VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
  VITE_SUPABASE_ANON_KEY=tu-anon-key-publica
  ```
- **`apps/admin/.env`** (copia de `apps/admin/.env.example`):
  ```env
  VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
  VITE_SUPABASE_ANON_KEY=tu-anon-key-publica
  VITE_PUBLIC_SITE_URL=http://localhost:5173
  # Solo desarrollo sin Supabase (NUNCA usar en producción):
  # VITE_ALLOW_LOCAL_DEMO=false
  ```

### 3. Ejecución Local
```bash
npm install

# Terminal 1: Sitio Web Público (http://localhost:5173)
npm run dev:web

# Terminal 2: Panel Administrador (http://localhost:5174)
npm run dev:admin
```

### 4. Importación de Planillas en Admin
- La importación masiva de reservas en `apps/admin` utiliza `read-excel-file/browser` y un parser CSV RFC 4180 seguro (soporta `.xlsx` y `.csv` con delimitador `,` o `;`; el formato legacy `.xls` fue deshabilitado por seguridad).

### 5. Testing y QA Aislado
> **Regla crítica:** Nunca ejecutes `supabase/qa_entities_seed.sql` ni pruebas automatizadas contra la base de datos de producción. Utiliza siempre un proyecto Staging dedicado o los mocks locales incluidos.

```bash
# Pruebas unitarias (Vitest)
npm run test:unit

# Pruebas E2E aisladas con Supabase interceptado (Playwright)
npm run test:e2e

# Verificación de compilación y lint
npm run build
npm run lint
```

## Despliegue Separado (Vercel / Netlify)

Conecta este repositorio como **dos proyectos independientes**:

| Proyecto | Root Directory | Build Command | Output Directory | Variables de Entorno |
|---|---|---|---|---|
| **Sitio Web Público** | `apps/web` | `npm run build` | `dist` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |
| **Panel Administrador** | `apps/admin` | `npm run build` | `dist` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_PUBLIC_SITE_URL` *(URL del sitio web desplegado)* |

## Sincronización Bidireccional de Calendarios iCal (Expedia, Booking, Airbnb)

El proyecto incluye sincronización bidireccional RFC 5545 (`.ics`) mediante **Supabase Edge Functions** y **pg_cron** sin exponer datos personales (PII):

1. **Base de datos:** Ejecuta [supabase/schema.sql](supabase/schema.sql) en Supabase → SQL Editor (crea `cabin_ical_settings`, `ical_feeds`, columnas OTA en `reservations` y políticas RLS exclusivas de administrador).
2. **Desplegar Edge Functions (Supabase CLI):**
   ```bash
   supabase login
   supabase link --project-ref <TU_PROJECT_REF>
   supabase secrets set ICAL_CRON_SECRET="<TU_SECRETO_LARGO_ALEATORIO>"
   supabase functions deploy ical-export
   supabase functions deploy ical-sync
   ```
3. **Activar sincronización automática cada 15 minutos:** Edita los dos placeholders en [supabase/ical_cron_setup.sql](supabase/ical_cron_setup.sql) (`<PROJECT_REF>` y `<TU_SECRETO_LARGO_ALEATORIO>`) y ejecútalo una vez en el SQL Editor de Supabase.
4. **Conectar Expedia Partner Central:** En el Panel Administrador → **Sincronización**, copia el enlace `.ics` de cada cabaña (destino *«Para Expedia»*) y pégalo en Expedia; luego pega la URL `.ics` de Expedia en **Importar desde Expedia / OTAs** y pulsa **Sincronizar ahora**.
