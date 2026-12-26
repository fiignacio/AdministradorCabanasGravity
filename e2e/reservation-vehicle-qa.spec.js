import { test, expect } from '@playwright/test';

const MOCK_SUPABASE = 'http://127.0.0.1:54321';

const MOCK_ADMIN_USER = {
  id: '00000000-0000-0000-0000-000000000001',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'admin@manuaracabanas.cl',
  app_metadata: { role: 'admin' }
};

const MOCK_CABINS = [
  { id: 'CAB-1', name: 'Cabaña Grande', type: 'large', maxCapacity: 6, color: '#D35400', owner: 'Dueño 1' }
];

const INITIAL_RESERVATIONS = [
  {
    id: 'RES-EDIT-FULL',
    cabinId: 'CAB-1',
    clientName: 'Cliente Edición Estándar',
    clientPhone: '+56912345678',
    startDate: '2026-06-10',
    endDate: '2026-06-13',
    adults: 2,
    childrenCount: 0,
    babiesCount: 0,
    totalCost: 180000,
    depositAmount: 0,
    status: 'confirmed',
    isBlock: false,
    notes: '🚗 Vehículo: Sí | Estancia completa (3 días) | $120.000 — Suzuki Jimny\nPetición original'
  },
  {
    id: 'RES-EDIT-NEGOTIATED',
    cabinId: 'CAB-1',
    clientName: 'Cliente Tarifa Negociada',
    clientPhone: '+56987654321',
    startDate: '2026-07-10',
    endDate: '2026-07-13',
    adults: 2,
    childrenCount: 0,
    babiesCount: 0,
    totalCost: 180000,
    depositAmount: 100000,
    status: 'confirmed',
    isBlock: false,
    notes: '🚗 Vehículo: Sí | Estancia completa (3 días) | $100.000 — Descuento especial\nCheck-in tarde'
  }
];

const setupQaMocks = async (page, { postCalls, patchCalls, settingsCalls }) => {
  await page.addInitScript(() => {
    window.__COPIED_TEXT__ = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.__COPIED_TEXT__ = text;
        }
      }
    });
  });

  await page.route(`${MOCK_SUPABASE}/auth/v1/token*`, async (route) => {
    await route.fulfill({
      json: {
        access_token: 'mock-jwt-token',
        token_type: 'bearer',
        expires_in: 3600,
        refresh_token: 'mock-refresh-token',
        user: MOCK_ADMIN_USER
      }
    });
  });
  await page.route(`${MOCK_SUPABASE}/auth/v1/user*`, async (route) => {
    await route.fulfill({ json: MOCK_ADMIN_USER });
  });
  await page.route(`${MOCK_SUPABASE}/rest/v1/rpc/is_admin`, async (route) => {
    await route.fulfill({ json: true });
  });
  await page.route(`${MOCK_SUPABASE}/rest/v1/app_settings*`, async (route) => {
    if (route.request().method() === 'POST' || route.request().method() === 'PATCH') {
      settingsCalls.push(route.request().postDataJSON());
      await route.fulfill({ json: [] });
      return;
    }
    await route.fulfill({
      json: {
        id: 'default',
        business_config: {
          businessName: 'Cabañas Manuara',
          isSetupCompleted: true,
          primaryColor: '#8C5A32'
        },
        prices: {
          highSeasonAdult: 35000,
          lowSeasonAdult: 30000,
          child: 15000,
          vehicleDailyRate: 40000
        }
      }
    });
  });
  await page.route(`${MOCK_SUPABASE}/rest/v1/cabins*`, async (route) => {
    await route.fulfill({ json: MOCK_CABINS });
  });
  await page.route(`${MOCK_SUPABASE}/rest/v1/reservations*`, async (route) => {
    const method = route.request().method();
    if (method === 'POST') {
      postCalls.push(route.request().postDataJSON());
      await route.fulfill({ json: [] });
      return;
    }
    if (method === 'PATCH') {
      patchCalls.push(route.request().postDataJSON());
      await route.fulfill({ json: [] });
      return;
    }
    await route.fulfill({ json: INITIAL_RESERVATIONS });
  });
  await page.route(`${MOCK_SUPABASE}/rest/v1/referrers*`, async (route) => {
    await route.fulfill({ json: [] });
  });
  await page.route(`${MOCK_SUPABASE}/rest/v1/admin_notifications*`, async (route) => {
    await route.fulfill({ json: [] });
  });
};

const loginAsAdmin = async (page) => {
  await page.goto('http://localhost:5174/login');
  await page.locator('input[type="email"]').fill('admin@manuaracabanas.cl');
  await page.locator('input[type="password"]').fill('PasswordSeguro123!');
  await page.getByRole('button', { name: /Iniciar Sesión/i }).click();
  await expect(page.getByRole('heading', { name: /Dashboard Operativo/i })).toBeVisible();
};

test.describe('Plan de Pruebas QA: Creación de Reservas, Vehículo y Montos al Cliente', () => {
  test('TC-01 a TC-06: creación sin vehículo, estancia completa, rango específico, edición manual, abono 50% y copia/WhatsApp', async ({ page }) => {
    const postCalls = [];
    const patchCalls = [];
    const settingsCalls = [];
    await setupQaMocks(page, { postCalls, patchCalls, settingsCalls });
    await loginAsAdmin(page);

    // Ir a Gestión de Reservas
    await page.getByRole('link', { name: /Reservas Cabañas/i }).click();
    await expect(page.getByRole('heading', { name: /Gestión de Reservas/i })).toBeVisible();

    // --- TC-01: Reserva SIN vehículo ---
    await page.getByRole('button', { name: /Nueva Reserva/i }).click();
    await page.locator('input[name="startDate"]').fill('2026-08-01');
    await page.locator('input[name="endDate"]').fill('2026-08-04'); // 3 noches temp. baja = 3 * 30.000 * 2 = 180.000
    await page.locator('input[name="clientName"]').fill('Cliente Solo Cabaña');
    await page.locator('input[name="adults"]').fill('2');

    const summary = page.getByTestId('reservation-cost-summary');
    await expect(summary).toContainText('Valor Cabaña:');
    await expect(summary).toContainText('$180.000');
    await expect(summary).toContainText('Total a Pagar:');
    await expect(summary).not.toContainText('Valor Vehículo');

    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect.poll(() => postCalls.length).toBe(1);
    const tc01Record = Array.isArray(postCalls[0]) ? postCalls[0][0] : postCalls[0];
    expect(Number(tc01Record.totalCost)).toBe(180000);
    expect(tc01Record.notes || '').not.toContain('Vehículo');

    // --- TC-02 + TC-05 + TC-06: Reserva CON vehículo (Estancia completa), Abono 50% y Copiar Resumen ---
    await page.getByRole('button', { name: /Nueva Reserva/i }).click();
    await page.locator('input[name="startDate"]').fill('2026-08-10');
    await page.locator('input[name="endDate"]').fill('2026-08-13'); // 3 noches temp. baja, 2 adultos = 180.000
    await page.locator('input[name="clientName"]').fill('Cliente Estancia Completa');
    await page.locator('input[name="adults"]').fill('2');
    await page.locator('input[name="hasVehicle"]').check();

    // 3 días x $40.000 = $120.000; Total General = $300.000
    await expect(page.locator('input[name="vehicleDailyRate"]')).toHaveValue('40000');
    await expect(page.locator('input[name="vehicleTotalCost"]')).toHaveValue('120000');
    await expect(summary).toContainText('Valor Cabaña:');
    await expect(summary).toContainText('$180.000');
    await expect(summary).toContainText('Valor Vehículo (Estancia completa, 3 días):');
    await expect(summary).toContainText('$120.000');
    await expect(summary).toContainText('Total General a Pagar:');
    await expect(summary).toContainText('$300.000');

    // TC-05: 50% Abono sobre Total General ($300.000 -> $150.000), saldo consistente ($150.000)
    await page.locator('input[name="depositHalfToggle"]').check();
    await expect(page.locator('input[name="depositAmount"]')).toHaveValue('150000');
    await expect(page.getByText(/Saldo Pendiente \(Total General\):/i)).toBeVisible();
    await expect(summary).toContainText('Abono: $150.000');
    await expect(summary).toContainText('Saldo pendiente: $150.000');

    // TC-06a: Copiar resumen (Cabaña + Vehículo)
    await page.getByRole('button', { name: /Copiar resumen \(Cabaña \+ Vehículo\)/i }).click();
    const copiedFull = await page.evaluate(() => window.__COPIED_TEXT__);
    expect(copiedFull).toContain('Valor Cabaña:* $180.000');
    expect(copiedFull).toContain('Valor Vehículo (Estancia completa, 3 días):* $120.000');
    expect(copiedFull).toContain('Total General a Pagar:* $300.000');
    expect(copiedFull).toContain('Saldo pendiente:* $150.000');

    // TC-06b: Desmarcar incluir vehículo al copiar -> solo cabaña
    await summary.locator('input[type="checkbox"]').uncheck();
    await page.getByRole('button', { name: /Copiar resumen \(Solo Cabaña\)/i }).click();
    const copiedCabinOnly = await page.evaluate(() => window.__COPIED_TEXT__);
    expect(copiedCabinOnly).toContain('Valor Cabaña:* $180.000');
    expect(copiedCabinOnly).toContain('Total a Pagar:* $180.000');
    expect(copiedCabinOnly).not.toContain('Valor Vehículo');

    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect.poll(() => postCalls.length).toBe(2);
    const tc02Record = Array.isArray(postCalls[1]) ? postCalls[1][0] : postCalls[1];
    expect(Number(tc02Record.totalCost)).toBe(180000); // Reportes de cabaña intactos
    expect(Number(tc02Record.depositAmount)).toBe(150000);
    expect(tc02Record.notes).toContain('🚗 Vehículo: Sí | Estancia completa (3 días) | $120.000');

    // --- TC-03 + TC-04: Rango específico, advertencia fuera de rango, edición manual y Restaurar ---
    await page.getByRole('button', { name: /Nueva Reserva/i }).click();
    await page.locator('input[name="startDate"]').fill('2026-09-01');
    await page.locator('input[name="endDate"]').fill('2026-09-06'); // 5 noches temp. baja, 1 adulto = 150.000
    await page.locator('input[name="clientName"]').fill('Cliente Rango Específico');
    await page.locator('input[name="hasVehicle"]').check();
    await page.locator('input[name="vehicleScope"][value="custom_range"]').check();

    // Fechas fuera del rango de estadía muestran advertencia no bloqueante
    await page.locator('input[name="vehicleStartDate"]').fill('2026-09-05');
    await page.locator('input[name="vehicleEndDate"]').fill('2026-09-08');
    await expect(page.getByText(/fechas del vehículo están fuera del rango/i)).toBeVisible();

    // Ajustar a rango dentro de la estadía (2 días) y tarifa diaria $50.000 -> $100.000
    await page.locator('input[name="vehicleStartDate"]').fill('2026-09-02');
    await page.locator('input[name="vehicleEndDate"]').fill('2026-09-04');
    await page.locator('input[name="vehicleDailyRate"]').fill('50000');
    await expect(page.locator('input[name="vehicleTotalCost"]')).toHaveValue('100000');
    await expect(summary).toContainText('Total General a Pagar:');
    await expect(summary).toContainText('$250.000');

    // Edición manual del valor final del vehículo a $85.000
    await page.locator('input[name="vehicleTotalCost"]').fill('85000');
    await expect(page.getByText(/Valor editado/i)).toBeVisible();
    await expect(summary).toContainText('$235.000');

    // Restaurar cálculo automático vuelve exactamente a $100.000
    await page.getByRole('button', { name: /Restaurar cálculo/i }).click();
    await expect(page.locator('input[name="vehicleTotalCost"]')).toHaveValue('100000');
    await expect(summary).toContainText('$250.000');

    // Volver a negociar en $85.000 y guardar
    await page.locator('input[name="vehicleTotalCost"]').fill('85000');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect.poll(() => postCalls.length).toBe(3);
    const tc03Record = Array.isArray(postCalls[2]) ? postCalls[2][0] : postCalls[2];
    expect(Number(tc03Record.totalCost)).toBe(150000);
    expect(tc03Record.notes).toContain('🚗 Vehículo: Sí | 2026-09-02 al 2026-09-04 (2 días) | $85.000');
  });

  test('TC-04b, TC-06c, TC-07, TC-08 y TC-09: edición, extensión de noches, tarifa negociada, desmarcar, WhatsApp y bloqueo', async ({ page }) => {
    const postCalls = [];
    const patchCalls = [];
    const settingsCalls = [];
    await setupQaMocks(page, { postCalls, patchCalls, settingsCalls });
    await loginAsAdmin(page);

    await page.getByRole('link', { name: /Reservas Cabañas/i }).click();

    // --- TC-04b: Reabrir reserva con tarifa negociada ($100.000 vs $120.000 lista) ---
    const negotiatedRow = page.locator('tr', { hasText: 'Cliente Tarifa Negociada' });
    await negotiatedRow.locator('button[title="Editar"]').click();

    await expect(page.locator('input[name="hasVehicle"]')).toBeChecked();
    await expect(page.locator('input[name="vehicleDailyRate"]')).toHaveValue('40000');
    await expect(page.locator('input[name="vehicleTotalCost"]')).toHaveValue('100000');
    await expect(page.getByText(/Valor editado/i)).toBeVisible();

    // Restaurar cálculo debe volver exactamente a $120.000 (3 días x $40.000), nunca $99.999
    await page.getByRole('button', { name: /Restaurar cálculo/i }).click();
    await expect(page.locator('input[name="vehicleTotalCost"]')).toHaveValue('120000');
    await page.getByRole('button', { name: 'Cancelar' }).click();

    // --- TC-06c: WhatsAppModal con selector incluir/excluir vehículo ---
    await negotiatedRow.locator('button[title="Enviar WhatsApp"]').click();
    const waIncludeToggle = page.locator('input[name="includeVehicleInWhatsApp"]');
    await expect(waIncludeToggle).toBeChecked();
    const waTextarea = page.locator('.modal-content textarea');
    await expect(waTextarea).toContainText('Valor Cabaña:* $180.000');
    await expect(waTextarea).toContainText('Valor Vehículo (Estancia completa, 3 días):* $100.000');
    await expect(waTextarea).toContainText('Total General a Pagar:* $280.000');
    await expect(waTextarea).toContainText('Saldo pendiente:* $180.000');

    // Desmarcar para control interno -> mensaje solo cabaña
    await waIncludeToggle.uncheck();
    await expect(waTextarea).not.toContainText('Valor Vehículo');
    await expect(waTextarea).toContainText('Total:* $180.000');
    await expect(waTextarea).toContainText('Saldo pendiente:* $80.000');
    await page.getByRole('button', { name: 'Cancelar' }).click();

    // --- TC-07: Extender estadía en edición (3 -> 5 noches) recalcula cabaña y vehículo automáticamente ---
    const standardRow = page.locator('tr', { hasText: 'Cliente Edición Estándar' });
    await standardRow.locator('button[title="Editar"]').click();
    await expect(page.locator('input[name="vehicleTotalCost"]')).toHaveValue('120000');
    await page.locator('input[name="endDate"]').fill('2026-06-15'); // 5 noches
    await expect(page.locator('input[name="cabinTotalCost"]')).toHaveValue('300000'); // 5 * 2 * 30.000
    await expect(page.locator('input[name="vehicleTotalCost"]')).toHaveValue('200000'); // 5 * 40.000
    await page.getByRole('button', { name: 'Guardar' }).click();

    await expect.poll(() => patchCalls.length).toBe(1);
    expect(Number(patchCalls[0].totalCost)).toBe(300000);
    expect(patchCalls[0].notes).toBe(
      '🚗 Vehículo: Sí | Estancia completa (5 días) | $200.000 — Suzuki Jimny\nPetición original'
    );

    // --- TC-08: Desmarcar vehículo elimina la nota del vehículo conservando notas originales ---
    await standardRow.locator('button[title="Editar"]').click();
    await page.locator('input[name="hasVehicle"]').uncheck();
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect.poll(() => patchCalls.length).toBe(2);
    expect(patchCalls[1].notes).toBe('Petición original');

    // --- TC-09: Bloqueo de mantenimiento oculta sección de vehículo y resumen ---
    await page.getByRole('button', { name: /Nueva Reserva/i }).click();
    await page.locator('input[name="isBlock"]').check();
    await expect(page.locator('input[name="hasVehicle"]')).toHaveCount(0);
    await expect(page.getByTestId('reservation-cost-summary')).toHaveCount(0);
    await page.getByRole('button', { name: 'Cancelar' }).click();
  });
});
