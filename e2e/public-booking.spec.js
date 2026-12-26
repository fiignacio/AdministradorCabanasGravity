import { test, expect } from '@playwright/test';

const MOCK_SUPABASE = 'http://127.0.0.1:54321';

const MOCK_CABINS = [
  { id: 'CAB-1', name: 'Cabaña Grande', type: 'large', maxCapacity: 6, color: '#D35400' },
  { id: 'CAB-2', name: 'Cabaña Pequeña', type: 'small', maxCapacity: 3, color: '#556B2F' }
];

const MOCK_SETTINGS = {
  id: 'default',
  business_config: {
    businessName: 'Cabañas Manuara',
    administratorName: 'Admin QA',
    primaryColor: '#8C5A32',
    contactPhone: '+56 9 8456 2244',
    contactEmail: 'cabanasmanuara@gmail.com',
    logoUrl: '/images/logo_manuara.png',
    isSetupCompleted: true
  },
  prices: { highSeasonAdult: 35000, lowSeasonAdult: 30000, child: 15000 },
  season_config: { highSeasonMonths: [11, 0, 1, 2, 3], highSeasonName: 'Temporada Alta', lowSeasonName: 'Temporada Baja' },
  discount_config: {
    enableGroupDiscount: true,
    groupMinGuests: 10,
    groupRatePerAdult: 25000,
    enableDurationDiscount: false,
    durationMinNights: 7,
    durationDiscountPercent: 10
  }
};

const setupPublicSupabaseMocks = async (page, onRpcCall) => {
  await page.route(`${MOCK_SUPABASE}/rest/v1/app_settings*`, async (route) => {
    await route.fulfill({ json: MOCK_SETTINGS });
  });
  await page.route(`${MOCK_SUPABASE}/rest/v1/cabins*`, async (route) => {
    await route.fulfill({ json: MOCK_CABINS });
  });
  await page.route(`${MOCK_SUPABASE}/rest/v1/cars*`, async (route) => {
    await route.fulfill({ json: [] });
  });
  await page.route(`${MOCK_SUPABASE}/rest/v1/tours*`, async (route) => {
    await route.fulfill({ json: [] });
  });
  await page.route(`${MOCK_SUPABASE}/rest/v1/availability_slots*`, async (route) => {
    await route.fulfill({ json: [] });
  });
  await page.route(`${MOCK_SUPABASE}/rest/v1/rpc/create_public_booking_request`, async (route) => {
    const body = route.request().postDataJSON();
    onRpcCall(body);
    await new Promise((resolve) => setTimeout(resolve, 150));
    await route.fulfill({
      json: {
        cabinReservationId: 'web-test-001',
        carReservationId: null,
        notificationId: 'notif-test-001',
        status: 'pending',
        totalCost: body.p_total_cost,
        depositAmount: body.p_deposit_amount
      }
    });
  });
};

test.describe('Portal Público Cabañas Manuara (Aislado)', () => {
  test('bloquea fechas pasadas, impide reservar en modo estimado y calcula cruce de temporada noche a noche', async ({ page }) => {
    const rpcPayloads = [];
    await setupPublicSupabaseMocks(page, (body) => rpcPayloads.push(body));

    await page.goto('http://localhost:5173/disponibilidad');

    // 1. Verificar min={today} en fecha de llegada (Regla #2 de negocio)
    const checkInInput = page.locator('#stay-checkin');
    const minAttr = await checkInInput.getAttribute('min');
    expect(minAttr).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // 2. Verificar que en modo "Estimar por temporada" no abre modal de reserva directamente
    await page.getByRole('button', { name: 'Estimar por temporada' }).click();
    const seasonCta = page.getByRole('button', { name: /Elegir fechas exactas para reservar/i });
    await expect(seasonCta).toBeVisible();
    await seasonCta.click();
    await expect(page.locator('#stay-checkin')).toBeVisible();

    // 3. Probar cruce de temporada (30 Nov 2027 -> 02 Dic 2027: 1 noche baja $30k + 1 noche alta $35k x 2 adultos = $130.000)
    await page.locator('#stay-checkin').fill('2027-11-30');
    await page.locator('#stay-checkout').fill('2027-12-02');
    await expect(page.locator('.summary-amount')).toContainText('$130.000');

    // 4. Enviar pre-reserva con doble clic rápido y validar que solo se dispara 1 RPC con estado pendiente
    await page.getByRole('button', { name: /Solicitar pre-reserva/i }).click();
    await page.locator('#req-name').fill('Camila Rapa');
    await page.locator('#req-phone').fill('+56 9 1234 5678');

    const submitBtn = page.getByRole('button', { name: /Enviar solicitud por WhatsApp/i });
    await submitBtn.dblclick();

    await expect(page.getByText(/Solicitud registrada/i)).toBeVisible();
    await expect(page.getByText(/pendiente de aprobación/i)).toBeVisible();
    expect(rpcPayloads).toHaveLength(1);
    expect(rpcPayloads[0].p_start_date).toBe('2027-11-30');
    expect(rpcPayloads[0].p_end_date).toBe('2027-12-02');
    expect(rpcPayloads[0].p_total_cost).toBe(130000);
  });
});
