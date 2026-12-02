import { expect, test } from '@playwright/test';

const AUDIO_SPY_INIT_SCRIPT = () => {
  const w = window as unknown as {
    __skAudioCalls?: number;
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  w.__skAudioCalls = 0;

  const patchCtor = (Ctor?: typeof AudioContext) => {
    if (!Ctor || !Ctor.prototype) return;
    const orig = Ctor.prototype.createOscillator;
    Ctor.prototype.createOscillator = function (...args: Parameters<typeof orig>) {
      w.__skAudioCalls = (w.__skAudioCalls ?? 0) + 1;
      return orig.apply(this, args);
    };
  };

  patchCtor(w.AudioContext);
  patchCtor(w.webkitAudioContext);
};

test.describe('Audit Trail (Admin-Only), Cart/Order Sounds & Live Staff Order Notifications', () => {
  test('Admin-only audit trail displays username, role, date, time, color categories, exports CSV/JSON, and is mobile responsive', async ({
    page,
    request,
  }) => {
    // 1. Unauthenticated access to audit page redirects to /admin/login
    await page.goto('/admin/audit');
    await expect(page).toHaveURL(/\/admin\/login/);

    // 2. Unauthenticated access to audit export API returns 401
    const unauthExport = await request.get('/api/admin/audit/export?format=csv');
    expect(unauthExport.status()).toBe(401);

    // 3. Sign in as Admin (this also records a staff.login audit event!)
    await page.locator('#admin-email').fill('admin@starkebab.com.au');
    await page.locator('#admin-password').fill('StarAdmin123!');
    await page.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: 45000 });

    // 4. Open Audit Trail in Admin Portal
    await page.goto('/admin/audit');
    await expect(page.getByRole('heading', { name: /Audit Trail/i })).toBeVisible();

    // Verify required tabular headers
    for (const col of ['Username', 'User Role', 'Exact Date', 'Time', 'Action Performed']) {
      await expect(page.getByRole('columnheader', { name: col })).toBeVisible();
    }

    // Verify color legend keys exist
    await expect(page.getByText(/Green = Created \/ Added/i)).toBeVisible();
    await expect(page.getByText(/Orange = Payment Settings & Sensitive Info/i)).toBeVisible();
    await expect(page.getByText(/Red = Disabled \/ Deleted/i)).toBeVisible();

    // Verify admin's own login action is recorded
    await expect(page.getByText(/staff\.login/i).first()).toBeVisible();

    // 5. Verify CSV & JSON download endpoints with authenticated session cookies
    const csvRes = await page.request.get('/api/admin/audit/export?format=csv');
    expect(csvRes.status()).toBe(200);
    expect(csvRes.headers()['content-type']).toContain('text/csv');
    const csvText = await csvRes.text();
    expect(csvText).toContain('Exact Date,Time,Username,User Role,Category,Action Done');

    const jsonRes = await page.request.get('/api/admin/audit/export?format=json');
    expect(jsonRes.status()).toBe(200);
    const jsonData = (await jsonRes.json()) as { total: number; entries: unknown[] };
    expect(jsonData.total).toBeGreaterThan(0);
    expect(Array.isArray(jsonData.entries)).toBe(true);

    // Reload and verify admin's own export action was recorded
    await page.reload();
    await expect(page.getByText(/admin\.audit\.export/i).first()).toBeVisible();

    // 6. Verify mobile responsiveness (390px) with no horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow, 'Mobile /admin/audit horizontal overflow').toBeLessThanOrEqual(4);
  });

  test('Customer hears cart & order sounds and logged-in staff receives live popup + distinct sound on incoming order', async ({
    browser,
  }) => {
    const staffCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const custCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    await staffCtx.addInitScript(AUDIO_SPY_INIT_SCRIPT);
    await custCtx.addInitScript(AUDIO_SPY_INIT_SCRIPT);

    const staffPage = await staffCtx.newPage();
    const custPage = await custCtx.newPage();

    try {
      // 1. Staff signs in (Counter Staff role — proving ANY logged-in staff role receives notifications!)
      await staffPage.goto('/staff/login');
      await staffPage.locator('#staff-email').fill('staff@starkebab.com.au');
      await staffPage.locator('#staff-password').fill('StarStaff123!');
      await staffPage.getByRole('button', { name: /Sign In to Till \/ Kitchen/i }).click();
      await expect(staffPage).toHaveURL(/\/(till|station)/, { timeout: 45000 });

      // Click once on the staff page to unlock Web Audio API like a real user session
      await staffPage.mouse.click(20, 20);
      // Give SSE connection a moment to subscribe to store:<id>:till
      await staffPage.waitForTimeout(1200);

      const staffCallsBefore = await staffPage.evaluate(
        () => (window as unknown as { __skAudioCalls?: number }).__skAudioCalls ?? 0
      );

      // 2. Customer adds an item to cart on /menu -> triggers add-to-cart sound
      await custPage.goto('/menu');
      const quickAddBtn = custPage.getByRole('button', { name: /Quick Add/i }).first();
      await expect(quickAddBtn).toBeVisible({ timeout: 20000 });
      await quickAddBtn.click();

      const custCallsAfterCart = await custPage.evaluate(
        () => (window as unknown as { __skAudioCalls?: number }).__skAudioCalls ?? 0
      );
      expect(custCallsAfterCart, 'Add-to-cart must trigger Web Audio sound').toBeGreaterThan(0);

      // 3. Customer proceeds to /checkout and places a Pay-on-Pickup (Cash) order -> triggers order sound
      await custPage.goto('/checkout');
      await expect(custPage.getByText(/1\. Fulfilment & Timing/i)).toBeVisible({ timeout: 20000 });
      await custPage.getByRole('button', { name: /Pickup \(Free\)/i }).click();
      await custPage.getByPlaceholder('Charlotte Taylor').fill('E2E Sound Tester');
      await custPage.getByPlaceholder('0412 345 678').fill('0412 345 678');
      await custPage
        .getByPlaceholder('charlotte.taylor@example.com.au')
        .fill('e2e-sound@example.com.au');

      // Select Pay Cash on Pickup so order is immediately IN_KITCHEN & broadcasts order.created
      const cashTab = custPage.getByRole('button', { name: /Cash/i }).first();
      if (await cashTab.isVisible()) {
        await cashTab.click();
      }

      const submitBtn = custPage.getByRole('button', { name: /Place Order/i }).first();
      await submitBtn.click();

      await expect(custPage).toHaveURL(/\/order\/ord_/, { timeout: 45000 });

      const custCallsAfterOrder = await custPage.evaluate(
        () => (window as unknown as { __skAudioCalls?: number }).__skAudioCalls ?? 0
      );
      expect(
        custCallsAfterOrder,
        'Placing an order must trigger Web Audio order sound'
      ).toBeGreaterThan(custCallsAfterCart);

      // 4. Staff page automatically displays the live incoming order popup + fires distinct alert sound
      const popup = staffPage.getByTestId('incoming-order-popup').first();
      await expect(popup).toBeVisible({ timeout: 20000 });
      await expect(popup).toContainText(/New Order Incoming/i);
      await expect(popup).toContainText(/#SK-\d+/);

      const staffCallsAfterOrder = await staffPage.evaluate(
        () => (window as unknown as { __skAudioCalls?: number }).__skAudioCalls ?? 0
      );
      expect(
        staffCallsAfterOrder,
        'Incoming order must trigger distinct staff alert sound'
      ).toBeGreaterThan(staffCallsBefore);
    } finally {
      await staffCtx.close();
      await custCtx.close();
    }
  });
});
