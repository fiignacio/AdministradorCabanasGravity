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

const MOCK_TOKEN = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

test.describe('Sincronización Bidireccional iCal (Expedia / OTAs - Aislado)', () => {
  test('exporta enlace .ics para Expedia, valida URL anti-SSRF, guarda feed y ejecuta sincronización manual', async ({ page }) => {
    let feeds = [];
    const syncCalls = [];

    await page.addInitScript(() => {
      window.__COPIED_ICAL__ = '';
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text) => {
            window.__COPIED_ICAL__ = text;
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
      await route.fulfill({ json: [] });
    });
    await page.route(`${MOCK_SUPABASE}/rest/v1/referrers*`, async (route) => {
      await route.fulfill({ json: [] });
    });
    await page.route(`${MOCK_SUPABASE}/rest/v1/admin_notifications*`, async (route) => {
      await route.fulfill({ json: [] });
    });
    await page.route(`${MOCK_SUPABASE}/rest/v1/cabin_ical_settings*`, async (route) => {
      await route.fulfill({
        json: [{ cabin_id: 'CAB-1', export_token: MOCK_TOKEN }]
      });
    });
    await page.route(`${MOCK_SUPABASE}/rest/v1/ical_feeds*`, async (route) => {
      const method = route.request().method();
      if (method === 'POST') {
        const body = route.request().postDataJSON();
        const record = Array.isArray(body) ? body[0] : body;
        const created = {
          id: 'feed-expedia-1',
          ...record,
          last_synced_at: null,
          last_sync_status: 'never',
          last_sync_message: '',
          last_events_count: 0
        };
        feeds = [created, ...feeds];
        await route.fulfill({ json: created });
        return;
      }
      await route.fulfill({ json: feeds });
    });
    await page.route(`${MOCK_SUPABASE}/functions/v1/ical-sync*`, async (route) => {
      const payload = route.request().postDataJSON();
      syncCalls.push(payload);
      feeds = feeds.map((f) => ({
        ...f,
        last_synced_at: new Date().toISOString(),
        last_sync_status: 'ok',
        last_sync_message: 'Sincronizado: +1 nuevas, 0 actualizadas, 0 canceladas.',
        last_events_count: 1
      }));
      await route.fulfill({
        json: {
          syncedFeeds: 1,
          created: 1,
          updated: 0,
          cancelled: 0,
          conflicts: 0,
          results: []
        }
      });
    });

    await page.goto('http://localhost:5174/login');
    await page.locator('input[type="email"]').fill('admin@manuaracabanas.cl');
    await page.locator('input[type="password"]').fill('PasswordSeguro123!');
    await page.getByRole('button', { name: /Iniciar Sesión/i }).click();
    await expect(page.getByRole('heading', { name: /Dashboard Operativo/i })).toBeVisible();

    await page.getByRole('link', { name: /Sincronización/i }).click();
    await expect(page.getByRole('heading', { name: /Exportar a Expedia/i })).toBeVisible();

    // 1. Verificar enlace .ics exportable para Expedia y botón copiar
    const exportInput = page.getByLabel(/Enlace iCal de Cabaña Grande/i);
    await expect(exportInput).toHaveValue(
      `${MOCK_SUPABASE}/functions/v1/ical-export?cabinId=CAB-1&token=${MOCK_TOKEN}&excludeSource=expedia`
    );
    await page.getByRole('button', { name: /Copiar \.ics/i }).click();
    const copied = await page.evaluate(() => window.__COPIED_ICAL__);
    expect(copied).toContain('excludeSource=expedia');

    // 2. Validar rechazo anti-SSRF al intentar conectar URL privada
    await page.locator('input[name="feedLabel"]').fill('Expedia Cabaña Grande');
    await page.locator('input[name="feedUrl"]').fill('https://127.0.0.1/expedia.ics');
    await page.getByRole('button', { name: /Conectar calendario externo/i }).click();
    await expect(page.getByRole('alert')).toContainText(/local o privada no permitida/i);

    // 3. Conectar URL HTTPS válida de Expedia
    await page.locator('input[name="feedUrl"]').fill('https://www.expediapartnercentral.com/ical/cab1.ics');
    await page.getByRole('button', { name: /Conectar calendario externo/i }).click();
    await expect(page.getByText('Expedia Cabaña Grande', { exact: true })).toBeVisible();

    // 4. Ejecutar sincronización manual y verificar respuesta
    await page.getByRole('button', { name: /Sincronizar ahora/i }).click();
    await expect.poll(() => syncCalls.length).toBe(1);
    expect(syncCalls[0]).toMatchObject({ feedId: 'feed-expedia-1', source: 'admin_manual' });
    await expect(page.getByRole('status')).toContainText('+1 nuevas');
  });
});
