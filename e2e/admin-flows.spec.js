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

const MOCK_REFERRERS = [
  { id: 'REF-1', name: 'Agencia Rapa Nui Travel', phone: '+56987654321', email: 'agencia@test.cl' }
];

const MOCK_RESERVATIONS = [
  {
    id: 'RES-PENDING-1',
    cabinId: 'CAB-1',
    clientName: 'Visitante Pendiente',
    clientPhone: '+56911112222',
    startDate: '2027-10-10',
    endDate: '2027-10-14',
    adults: 2,
    childrenCount: 0,
    babiesCount: 0,
    totalCost: 240000,
    depositAmount: 120000,
    status: 'pending',
    isBlock: false
  },
  {
    id: 'RES-REF-1',
    cabinId: 'CAB-1',
    clientName: 'Cliente Referido',
    clientPhone: '+56933334444',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10),
    adults: 2,
    childrenCount: 0,
    babiesCount: 0,
    totalCost: 140000,
    depositAmount: 70000,
    status: 'confirmed',
    isBlock: false,
    referrerId: 'REF-1',
    referrerStatus: 'pending'
  }
];

const setupAdminSupabaseMocks = async (page, patchCalls, postCalls) => {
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
  await page.route(`${MOCK_SUPABASE}/auth/v1/logout*`, async (route) => {
    await route.fulfill({ status: 204, body: '' });
  });
  await page.route(`${MOCK_SUPABASE}/rest/v1/rpc/is_admin`, async (route) => {
    await route.fulfill({ json: true });
  });
  await page.route(`${MOCK_SUPABASE}/rest/v1/app_settings*`, async (route) => {
    await route.fulfill({
      json: {
        id: 'default',
        business_config: { businessName: 'Cabañas Manuara', isSetupCompleted: true, primaryColor: '#8C5A32' }
      }
    });
  });
  await page.route(`${MOCK_SUPABASE}/rest/v1/cabins*`, async (route) => {
    await route.fulfill({ json: MOCK_CABINS });
  });
  await page.route(`${MOCK_SUPABASE}/rest/v1/reservations*`, async (route) => {
    if (route.request().method() === 'PATCH') {
      patchCalls.push(route.request().postDataJSON());
      await route.fulfill({ json: [] });
      return;
    }
    if (route.request().method() === 'POST') {
      postCalls.push(route.request().postDataJSON());
      await route.fulfill({ json: [] });
      return;
    }
    await route.fulfill({ json: MOCK_RESERVATIONS });
  });
  await page.route(`${MOCK_SUPABASE}/rest/v1/referrers*`, async (route) => route.fulfill({ json: MOCK_REFERRERS }));
  await page.route(`${MOCK_SUPABASE}/rest/v1/admin_notifications*`, async (route) => route.fulfill({ json: [] }));
};

test.describe('Panel Administrador Cabañas Manuara (Aislado)', () => {
  test('aprobación manual, distintivo referido 🤝, reserva histórica 📜, opción tiene vehículo en notas, sin menús de vehículos/tours y limpieza PII en logout', async ({ page }) => {
    const patchCalls = [];
    const postCalls = [];
    await setupAdminSupabaseMocks(page, patchCalls, postCalls);

    await page.goto('http://localhost:5174/login');
    await page.locator('input[type="email"]').fill('admin@manuaracabanas.cl');
    await page.locator('input[type="password"]').fill('PasswordSeguro123!');
    await page.getByRole('button', { name: /Iniciar Sesión/i }).click();

    // Verificar ausencia de navegación de vehículos y tours
    await expect(page.getByRole('link', { name: /Vehículos/i })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Tours/i })).toHaveCount(0);

    // 1. Verificar aprobación manual obligatoria en Dashboard (Regla #3)
    await expect(page.getByText(/Solicitudes de Reserva Web Pendientes/i)).toBeVisible();
    await expect(page.getByText('Visitante Pendiente')).toBeVisible();
    await page.getByRole('button', { name: /Confirmar Reserva/i }).click();
    expect(patchCalls.some((payload) => payload?.status === 'confirmed')).toBe(true);

    // 2. Verificar distintivo visual de referidos 🤝 y reserva histórica 📜 en Calendario (Reglas #2 y #4)
    await page.getByRole('link', { name: /Cal\. Cabañas/i }).click();
    await expect(page.getByText(/🤝 Cliente Referido/)).toBeVisible();

    await page.getByRole('button', { name: /Crear Reserva/i }).click();
    await page.locator('input[name="startDate"]').fill('2025-01-10');
    await page.locator('input[name="endDate"]').fill('2025-01-14');
    await expect(
      page.getByText(/📜 Modo Administrador: Registrando reserva histórica/i)
    ).toBeVisible();
    await page.locator('input[name="clientName"]').fill('Pasajero Con Vehículo');
    await page.locator('input[name="hasVehicle"]').check();
    await page.locator('input[name="vehicleScope"][value="custom_range"]').check();
    await page.locator('input[name="vehicleStartDate"]').fill('2025-01-11');
    await page.locator('input[name="vehicleEndDate"]').fill('2025-01-13');
    await page.locator('input[name="vehicleDailyRate"]').fill('45000');
    await expect(page.locator('input[name="vehicleTotalCost"]')).toHaveValue('90000');
    await page.locator('input[name="vehicleDetail"]').fill('Suzuki Jimny 4x4');
    await expect(page.getByText(/Total General a Pagar:/i)).toBeVisible();
    await page.locator('textarea[name="notes"]').fill('Llega en vuelo LA841');
    await page.getByRole('button', { name: 'Guardar' }).click();

    await expect
      .poll(() =>
        postCalls.some((payload) => {
          const record = Array.isArray(payload) ? payload[0] : payload;
          return (
            record?.notes?.includes('🚗 Vehículo: Sí | 2025-01-11 al 2025-01-13 (2 días) | $90.000 — Suzuki Jimny 4x4') &&
            record?.notes?.includes('Llega en vuelo LA841') &&
            Number(record?.totalCost) === 140000
          );
        })
      )
      .toBe(true);

    // 3. Verificar que localStorage no persiste PII ni sesión tras cerrar sesión (P0-04)
    await page.getByRole('button', { name: /Cerrar Sesión/i }).click();
    await expect(page).toHaveURL(/\/login/);

    const storageAfterLogout = await page.evaluate(() => localStorage.getItem('cabin-admin-storage'));
    expect(storageAfterLogout).toBeNull();
  });
});
