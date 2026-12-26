# Registro de Errores y Correcciones (BUGS_LOG)

Registro histórico de bugs no triviales y vulnerabilidades resueltas en **Cabañas Manuara**, indicando causa raíz, solución implementada y test de regresión asociado (Regla 6 de `RULES.md`).

---

## [2026-12-26] SEC-01: RLS sin rol administrador y RPC pública manipulable/concurrente (Fase 1)
- **Causa raíz:** Las políticas RLS en `supabase/schema.sql` permitían acceso total a cualquier usuario `authenticated` (`USING (true)`), y `create_public_booking_request` confiaba en montos/fechas de vehículos enviados por el cliente sin recálculo server-side ni lock contra concurrencia (TOCTOU). Además, los PDFs con PII se subían a un bucket público.
- **Solución:** Se creó `public.admin_users` + `public.is_admin()` para restringir RLS, se implementó recálculo server-side (`calculate_cabin_booking_cost` y `calculate_car_booking_cost`), validación estricta de fechas/capacidad, `pg_advisory_xact_lock` + `EXCLUDE USING gist`, FKs con triggers de normalización y bucket `'quotes'` privado con Signed URLs (`documentStorageService.js`).
- **Test de regresión asociado:** `packages/shared/src/__tests__/errorUtils.test.js` (mapeo seguro de códigos `23P01`/`42501`/`23503`) y `e2e/public-booking.spec.js` (envío atómico pendiente).

## [2026-12-26] SEC-02: Stored XSS en exportación PDF de Referentes y CSV Formula Injection (Fase 2)
- **Causa raíz:** `Referrers.jsx` concatenaba `res.clientName` (ingresable anónimamente desde la web pública) y campos de referentes dentro de `element.innerHTML` para generar PDFs, y exportaba CSV sin neutralizar fórmulas (`=`, `+`, `-`, `@`).
- **Solución:** Se migró la exportación PDF a `jsPDF` + `jspdf-autotable` (`referrerExportService.js`) eliminando `innerHTML`, y se agregó `sanitizeCsvCell()` con neutralización de fórmulas y escape RFC 4180.
- **Test de regresión asociado:** `apps/admin/src/services/__tests__/referrerExportService.test.js`.

## [2026-12-26] SEC-03: Persistencia de PII/sesión en `localStorage`, bypass demo y `xlsx` vulnerable (Fase 2)
- **Causa raíz:** `useStore.js` persistía todo el store en `localStorage` sin `partialize` ni purga en `logout()`, permitía login demo sin restricción de entorno cuando faltaban env vars, y `apps/admin` usaba `xlsx@0.18.5` (Prototype Pollution / ReDoS sin parche).
- **Solución:** Se agregó `partialize` excluyendo PII/sesión/claves, limpieza total en `logout()`, validación `rpc('is_admin')`, restricción `DEV && VITE_ALLOW_LOCAL_DEMO === 'true'`, eliminación de fallbacks pre-RPC y reemplazo de `xlsx` por `read-excel-file/browser` + parser CSV seguro (`spreadsheetImportService.js`).
- **Test de regresión asociado:** `apps/admin/src/services/__tests__/spreadsheetImportService.test.js` y `e2e/admin-flows.spec.js` (verificación de `localStorage` vacío tras `Cerrar Sesión`).

## [2026-12-26] BIZ-01: Error de cobro en cruce de temporadas, envío desde modo estimado y doble clic (Fase 3)
- **Causa raíz:** `PublicAvailability.jsx` y `QuoteGenerator.jsx` calculaban estadías con `calculateQuoteCabinCost` usando únicamente la temporada del día de llegada; además `PublicAvailability.jsx` permitía abrir el modal de reserva desde `"Estimar por temporada"` enviando fechas de 2 noches con precio de N noches y sin bloqueo síncrono de doble clic.
- **Solución:** Se usa `calculateReservationCost` noche por noche en fechas exactas, se redirige el CTA de modo estimado a selección de fechas exactas, se añadió `isSubmittingRef` contra doble clic y se validó capacidad real de cabaña en asignación automática.
- **Test de regresión asociado:** `packages/shared/src/__tests__/pricing.test.js` (cruce 30 Nov → 02 Dic) y `e2e/public-booking.spec.js` (cálculo `$130.000`, modo estimado y doble clic).

## [2026-12-26] BIZ-02: Auto-confirmación al editar `pending`, WhatsApp de cabañas con plantilla de autos y calendarios históricos bloqueados (Fase 3)
- **Causa raíz:** `ReservationModal.jsx` sobrescribía `status: 'confirmed'` al editar una solicitud `pending` y hardcodeaba temporada alta `[11,0,1,2]`; `WhatsAppModal.jsx` no manejaba `type="cabin"` cayendo en `generateCarMessage`; `Calendar.jsx` y `CarCalendar.jsx` bloqueaban fechas pasadas (violando Regla #2 de `.agents/AGENTS.md`) y `CarCalendar.jsx` mostraba `{car.brand} {car.model}` inexistentes.
- **Solución:** Se preservó `reservationToEdit.status`, se integró `isHighSeason()` compartido, se implementó `generateCabinMessage` en `@cabanas/shared` + `WhatsAppModal.jsx`, se habilitaron reservas históricas en calendarios admin con duración DST-safe (`differenceInCalendarDays`/`addDays`) y se corrigió `car.name` y el ID de auto-scroll.
- **Test de regresión asociado:** `packages/shared/src/__tests__/whatsapp.test.js` y `e2e/admin-flows.spec.js` (aprobación manual explícita y badge histórico `📜`).

## [2026-12-26] BIZ-03: Reportes financieros inflados, KPIs con pendientes y parser de fechas roto (Fase 3)
- **Causa raíz:** `Reports.jsx` ignoraba `selectedYear` cuando `selectedMonth === 'all'`, sumaba reservas `pending`/`cancelled`/`archived` y omitía arriendos de vehículos; `Dashboard.jsx` incluía `pending` en ocupación actual; `PassengerRegistration.jsx` nunca invocaba `formatDateForInput()`.
- **Solución:** Se filtraron métricas e ingresos estrictamente a reservas confirmadas, se aplicó `selectedYear` siempre, se agregó sección de vehículos en reportes, y se conectó `formatDateForInput(foundDates[0/1])`.
- **Test de regresión asociado:** `packages/shared/src/__tests__/dateUtils.test.js` y `e2e/admin-flows.spec.js`.

## [2026-12-26] ARCH-01: Importación Excel descartaba históricos < mayo 2026 y omitía `seasonConfig`/`discountConfig` (Fase 5)
- **Causa raíz:** `processExcelData` en `Reservations.jsx` tenía un filtro hardcodeado `endD <= abril 2026` que omitía reservas históricas en silencio y llamaba a `calculateReservationCost` sin pasar `seasonConfig` ni `discountConfig`.
- **Solución:** Se extrajo la lógica a `apps/admin/src/services/reservationImportService.js`, respetando las reglas de temporada/descuento configuradas, permitiendo históricos e informando cuántas filas inválidas fueron omitidas.
- **Test de regresión asociado:** `apps/admin/src/services/__tests__/reservationImportService.test.js`.

## [2026-12-26] ARCH-02: Fuga global `window.popoverTimeout`, renders en cascada React 19 y falta de cupos/edición en `TourCalendar` (Fase 5)
- **Causa raíz:** `CarCalendar.jsx` y `TourCalendar.jsx` mutaban `window.popoverTimeout` sin cleanup al desmontar; múltiples `useEffect` en `ReservationModal`, `Admin`, `WhatsAppModal`, `CarCalendar` y `TourCalendar` disparaban `setState` síncrono (50 errores/warnings ESLint); y `TourCalendar` no verificaba `maxCapacity` diario ni permitía editar/eliminar reservas.
- **Solución:** Se introdujo `useTimelineScroll`, refs locales con cleanup, estado derivado con `useMemo` / borradores controlados, validación de `maxCapacity` diario + edición/eliminación en `TourCalendar`, validación Zod (`schemas.js`) y modularización de `PublicAvailability.jsx`.
- **Test de regresión asociado:** `packages/shared/src/__tests__/schemas.test.js`, `npm run lint` (0 errores/0 warnings globales) y `e2e/public-booking.spec.js` + `e2e/admin-flows.spec.js`.

## [2026-12-26] QA-01: Inconsistencia entre Abono 50% / Saldo Pendiente y Total General al incluir vehículo en `ReservationModal`
- **Causa raíz:** En `ReservationModal.jsx`, el botón «50% Abono» y el subtítulo «Saldo Pendiente» operaban únicamente sobre `totalCost` (cabaña), contradiciendo el saldo calculado sobre `grandTotal` en `ReservationCostSummary.jsx` e incluso mostrando saldos negativos cuando el cliente abonaba sobre cabaña + vehículo. Además, el input de precio de cabaña aceptaba valores negativos antes de enviar.
- **Solución:** Se unificó `grandTotalCost = totalCost + (hasVehicle ? vehicleTotalCost : 0)` para el cálculo de «50% Abono» y «Saldo Pendiente» (nunca negativo, con aviso explícito si el abono supera el total), se renombró el campo a «Precio Total Cabaña ($)» con `min="0"` y se aclaró el botón de copiado en `ReservationCostSummary.jsx` (`Cabaña + Vehículo` vs `Solo Cabaña`).
- **Test de regresión asociado:** `e2e/reservation-vehicle-qa.spec.js` (`TC-02`, `TC-05`, `TC-06`) y `apps/admin/src/utils/__tests__/reservationNotes.test.js`.

## [2026-12-26] QA-02: Distorsión de tarifa diaria al reabrir un monto de vehículo negociado y congelamiento al extender noches
- **Causa raíz:** Al editar una reserva con vehículo en `ReservationModal.jsx`, `vehicleDailyRate` se recalculaba como `Math.round(totalCost / days)` (distorsionando ej. `$100.000 / 3 = $33.333` y haciendo que «Restaurar cálculo» devolviera `$99.999` en lugar de `$120.000`). Además, `manualVehicleCost` y `manualTotalCost` se fijaban siempre en modo edición aunque coincidieran con la tarifa automática, impidiendo el recálculo automático al extender fechas de estadía.
- **Solución:** Se conserva `defaultVehicleDailyRate` como tarifa base y solo se activa override manual (`manualVehicleCost` / `manualTotalCost`) cuando el valor guardado difiere del cálculo automático esperado; se agregó además advertencia no bloqueante cuando un rango específico de vehículo excede la estadía de la cabaña.
- **Test de regresión asociado:** `e2e/reservation-vehicle-qa.spec.js` (`TC-03`, `TC-04`, `TC-04b`, `TC-07`, `TC-08`).
