import { test, expect, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { adminUrl, loginAdminPortal } from './helpers/auth';

const STORE_SLUG = 'star-kebab';
const prisma = new PrismaClient();

let originalBrandingJson: unknown = null;
let originalOnlinePaused = false;
let originalPauseMessage: string | null = null;
let originalPauseResumeAt: Date | null = null;

function formatLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

async function addOneItemToCart(page: Page) {
  await page.goto('/menu');
  const card = page.locator('article').first();
  await expect(card).toBeVisible({ timeout: 20000 });
  await card.click();

  await page.getByRole('button', { name: /Add to Order/i }).click();
  const mealDismiss = page.getByRole('button', { name: /No Thanks/i });
  if (await mealDismiss.isVisible({ timeout: 2500 }).catch(() => false)) {
    await mealDismiss.click();
  }
}

async function dismissCheckoutPromoIfPresent(page: Page) {
  const promoClose = page.getByRole('button', { name: /No thanks|Close|Skip|Got It/i }).first();
  if (await promoClose.isVisible({ timeout: 2500 }).catch(() => false)) {
    await promoClose.click();
  }
}

async function resetStoreOrderingToOriginal() {
  const store = await prisma.store.findUnique({ where: { slug: STORE_SLUG } });
  if (!store) return;
  await prisma.store.update({
    where: { id: store.id },
    data: {
      brandingJson: (originalBrandingJson ?? {}) as object,
      onlinePaused: originalOnlinePaused,
      pauseMessage: originalPauseMessage,
      pauseResumeAt: originalPauseResumeAt,
    },
  });
}

async function clearOrderingControlInDb() {
  const store = await prisma.store.findUnique({ where: { slug: STORE_SLUG } });
  if (!store) return;
  const base =
    store.brandingJson && typeof store.brandingJson === 'object' && !Array.isArray(store.brandingJson)
      ? { ...(store.brandingJson as Record<string, unknown>) }
      : {};
  delete base.onlineOrderingControl;
  await prisma.store.update({
    where: { id: store.id },
    data: {
      brandingJson: base as object,
      onlinePaused: false,
      pauseMessage: null,
      pauseResumeAt: null,
    },
  });
}

test.describe.serial('Dynamic Online Ordering Control (Admin + Storefront + Checkout)', () => {
  test.beforeAll(async () => {
    const store = await prisma.store.findUniqueOrThrow({ where: { slug: STORE_SLUG } });
    originalBrandingJson = store.brandingJson;
    originalOnlinePaused = store.onlinePaused;
    originalPauseMessage = store.pauseMessage;
    originalPauseResumeAt = store.pauseResumeAt;
    await clearOrderingControlInDb();
  });

  test.afterAll(async () => {
    await resetStoreOrderingToOriginal();
    await prisma.$disconnect();
  });

  test('1. Admin can open Online Ordering tab via sidebar and see all controls', async ({ page }) => {
    await loginAdminPortal(page);
    await page.getByRole('link', { name: 'Online Ordering' }).click();
    await expect(page).toHaveURL(/\/online-ordering$/, { timeout: 20000 });
    await expect(page.getByRole('heading', { name: /Online Ordering Control/i })).toBeVisible();

    for (const key of ['allOnline', 'delivery', 'pickup', 'asap', 'preOrder', 'preOrderMinLimit']) {
      await expect(page.getByTestId(`ordering-status-${key}`)).toBeVisible();
    }
    await expect(page.getByTestId('collective-card')).toBeVisible();
    await expect(page.getByTestId('channel-card-delivery')).toBeVisible();
    await expect(page.getByTestId('channel-card-pickup')).toBeVisible();
    await expect(page.getByTestId('channel-card-asap')).toBeVisible();
    await expect(page.getByTestId('channel-card-preOrder')).toBeVisible();
    await expect(page.getByTestId('preorder-limit-card')).toBeVisible();
  });

  test('2. Collective disable blocks only /checkout while / and /menu stay completely visible as-is', async ({
    page,
  }) => {
    await loginAdminPortal(page);
    await page.goto(adminUrl('online-ordering'));

    await page.getByTestId('collective-card').getByRole('button', { name: '+2h' }).click();
    await page
      .getByTestId('collective-message-input')
      .fill('E2E Collective Pause — Back soon for kebabs!');
    await page.getByTestId('collective-disable-btn').click();
    await expect(page.getByText(/All online ordering disabled until/i)).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByTestId('ordering-status-allOnline')).toContainText('OFF');

    // Home page stays normal
    await page.goto('/');
    await expect(page.locator('main')).toBeVisible({ timeout: 20000 });
    await expect(page.getByText(/E2E Collective Pause/i)).toHaveCount(0);

    // Menu stays completely normal with NO pause banner & items can still be added to basket
    await addOneItemToCart(page);
    await expect(page.getByText(/ASAP Online Orders Temporarily Paused/i)).toHaveCount(0);
    await expect(page.getByText(/E2E Collective Pause/i)).toHaveCount(0);

    // Checkout shows unavailable screen with custom message and expected resume time
    await page.goto('/checkout');
    const disabledCard = page.getByTestId('checkout-ordering-disabled');
    await expect(disabledCard).toBeVisible({ timeout: 15000 });
    await expect(disabledCard).toContainText('Online Ordering Temporarily Unavailable');
    await expect(disabledCard).toContainText('E2E Collective Pause — Back soon for kebabs!');
    await expect(disabledCard).toContainText(/Expected back online:/i);
    await expect(disabledCard).toContainText(/Your basket/i);
  });

  test('3. Early manual re-enable restores /checkout immediately before scheduled resume time', async ({
    page,
  }) => {
    await loginAdminPortal(page);
    await page.goto(adminUrl('online-ordering'));
    await page.getByTestId('collective-enable-all-btn').click();
    await expect(page.getByText(/All online ordering channels are now ENABLED/i)).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByTestId('ordering-status-allOnline')).toContainText('ON');

    await addOneItemToCart(page);
    await page.goto('/checkout');
    await dismissCheckoutPromoIfPresent(page);
    await expect(page.getByTestId('checkout-ordering-disabled')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Pickup \(Free\)/i })).toBeEnabled();
    await expect(page.getByRole('button', { name: /^Delivery$/i })).toBeEnabled();
  });

  test('4. Individual Delivery disable restricts only Delivery and auto-switches checkout to Pickup', async ({
    page,
  }) => {
    await loginAdminPortal(page);
    await page.goto(adminUrl('online-ordering'));

    await page.getByTestId('channel-toggle-delivery').check();
    await page.getByTestId('channel-message-delivery').fill('E2E Delivery paused tonight.');
    await page.getByTestId('channel-save-delivery').click();
    await expect(page.getByText(/Delivery disabled/i)).toBeVisible({ timeout: 15000 });

    await addOneItemToCart(page);
    await page.goto('/checkout');
    await dismissCheckoutPromoIfPresent(page);
    await expect(page.getByTestId('checkout-ordering-disabled')).toHaveCount(0);
    await expect(page.getByTestId('checkout-fulfilment-notice')).toContainText(
      'E2E Delivery paused tonight.'
    );
    await expect(page.getByRole('button', { name: /Delivery \(Unavailable\)/i })).toBeDisabled();
    await expect(page.getByRole('button', { name: /Pickup \(Free\)/i })).toBeEnabled();

    // Re-enable Delivery
    await page.goto(adminUrl('online-ordering'));
    await page.getByTestId('channel-enable-now-delivery').click();
    await expect(page.getByText(/Delivery enabled live/i)).toBeVisible({ timeout: 15000 });
  });

  test('5. Individual Pickup disable restricts only Pickup and auto-switches checkout to Delivery', async ({
    page,
  }) => {
    await loginAdminPortal(page);
    await page.goto(adminUrl('online-ordering'));

    await page.getByTestId('channel-toggle-pickup').check();
    await page.getByTestId('channel-message-pickup').fill('E2E Pickup paused briefly.');
    await page.getByTestId('channel-save-pickup').click();
    await expect(page.getByText(/Pickup disabled/i)).toBeVisible({ timeout: 15000 });

    await addOneItemToCart(page);
    await page.goto('/checkout');
    await dismissCheckoutPromoIfPresent(page);
    await expect(page.getByTestId('checkout-fulfilment-notice')).toContainText(
      'E2E Pickup paused briefly.'
    );
    await expect(page.getByRole('button', { name: /Pickup \(Unavailable\)/i })).toBeDisabled();
    await expect(page.getByRole('button', { name: /^Delivery$/i })).toBeEnabled();

    // Re-enable Pickup
    await page.goto(adminUrl('online-ordering'));
    await page.getByTestId('channel-enable-now-pickup').click();
    await expect(page.getByText(/Pickup enabled live/i)).toBeVisible({ timeout: 15000 });
  });

  test('6. Individual ASAP disable restricts ASAP and auto-switches checkout to Pre-Order', async ({
    page,
  }) => {
    await loginAdminPortal(page);
    await page.goto(adminUrl('online-ordering'));

    await page.getByTestId('channel-toggle-asap').check();
    await page.getByTestId('channel-message-asap').fill('E2E ASAP paused — book ahead.');
    await page.getByTestId('channel-save-asap').click();
    await expect(page.getByText(/ASAP Orders disabled/i)).toBeVisible({ timeout: 15000 });

    // Menu must NOT show legacy pause banner!
    await addOneItemToCart(page);
    await expect(page.getByText(/ASAP Online Orders Temporarily Paused/i)).toHaveCount(0);

    await page.goto('/checkout');
    await dismissCheckoutPromoIfPresent(page);
    await expect(page.getByTestId('checkout-asap-notice')).toContainText(
      'E2E ASAP paused — book ahead.'
    );
    await expect(page.getByRole('button', { name: /ASAP \(Unavailable\)/i })).toBeDisabled();
    await expect(page.getByTestId('checkout-scheduled-input')).toBeVisible();

    // Re-enable ASAP
    await page.goto(adminUrl('online-ordering'));
    await page.getByTestId('channel-enable-now-asap').click();
    await expect(page.getByText(/ASAP Orders enabled live/i)).toBeVisible({ timeout: 15000 });
  });

  test('7. Individual Pre-Order disable restricts Pre-Order and keeps ASAP available', async ({
    page,
  }) => {
    await loginAdminPortal(page);
    await page.goto(adminUrl('online-ordering'));

    await page.getByTestId('channel-toggle-preOrder').check();
    await page.getByTestId('channel-message-preOrder').fill('E2E Pre-Order closed for now.');
    await page.getByTestId('channel-save-preOrder').click();
    await expect(page.getByText(/Pre-Orders disabled/i)).toBeVisible({ timeout: 15000 });

    await addOneItemToCart(page);
    await page.goto('/checkout');
    await dismissCheckoutPromoIfPresent(page);
    await expect(page.getByTestId('checkout-preorder-notice')).toContainText(
      'E2E Pre-Order closed for now.'
    );
    await expect(page.getByRole('button', { name: /Pre-Order \(Unavailable\)/i })).toBeDisabled();
    await expect(page.getByRole('button', { name: /ASAP \(~20 mins\)/i })).toBeEnabled();

    // Re-enable Pre-Order
    await page.goto(adminUrl('online-ordering'));
    await page.getByTestId('channel-enable-now-preOrder').click();
    await expect(page.getByText(/Pre-Orders enabled live/i)).toBeVisible({ timeout: 15000 });
  });

  test('8. Pre-Order lower limit blocks earlier slots and allows slots at/after the limit', async ({
    page,
  }) => {
    await loginAdminPortal(page);
    await page.goto(adminUrl('online-ordering'));

    await page.getByTestId('preorder-limit-toggle').check();
    await page
      .getByTestId('preorder-limit-card')
      .getByRole('button', { name: 'Tomorrow 11:00 AM' })
      .click();
    await page
      .getByTestId('preorder-limit-message-input')
      .fill('E2E Pre-orders open from tomorrow morning.');
    await page.getByTestId('preorder-limit-save-btn').click();
    await expect(page.getByText(/Pre-order lower limit set to/i)).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('ordering-status-preOrderMinLimit')).toContainText('LIMIT');

    await addOneItemToCart(page);
    await page.goto('/checkout');
    await dismissCheckoutPromoIfPresent(page);
    await page.getByRole('button', { name: /Pickup \(Free\)/i }).click();
    await page.getByRole('button', { name: /Schedule Pre-Order/i }).click();

    await expect(page.getByTestId('checkout-preorder-min-notice')).toContainText(
      'E2E Pre-orders open from tomorrow morning.'
    );

    // Fill contact details
    await page.getByPlaceholder('Your full name').fill('E2E Lower Limit Tester');
    await page.getByPlaceholder('0412 345 678').fill('0412345678');
    await page.getByPlaceholder('you@example.com.au').fill('e2e-limit@starkebab.com.au');

    // Enter a time earlier than tomorrow 11:00 AM (e.g. 2 hours from now)
    const tooEarly = formatLocalDateTimeInput(new Date(Date.now() + 2 * 60 * 60 * 1000));
    await page.getByTestId('checkout-scheduled-input').fill(tooEarly);
    await page.getByRole('button', { name: /Proceed to Payment/i }).click();
    await expect(page.getByTestId('checkout-scheduled-error')).toContainText(
      'E2E Pre-orders open from tomorrow morning.'
    );

    // Click "Use earliest available" and verify checkout advances to Step 2
    await page.getByRole('button', { name: /Use earliest available/i }).click();
    await page.getByRole('button', { name: /Proceed to Payment/i }).click();
    await expect(page.getByRole('heading', { name: /Secure Payment/i })).toBeVisible({
      timeout: 15000,
    });

    // Clear the lower limit
    await page.goto(adminUrl('online-ordering'));
    await page.getByTestId('preorder-limit-clear-btn').click();
    await expect(page.getByText(/Pre-order date & time lower limit cleared/i)).toBeVisible({
      timeout: 15000,
    });
  });

  test('9. Auto-resume automatically unlocks /checkout once scheduled resumeAt passes (zero manual action)', async ({
    page,
  }) => {
    await loginAdminPortal(page);
    await page.goto(adminUrl('online-ordering'));

    // Pick the next whole minute at least 15s ahead in Australia/Sydney store timezone
    const storeTz = 'Australia/Sydney';
    const targetMs = Math.ceil((Date.now() + 15_000) / 60_000) * 60_000;
    const waitBudgetMs = Math.max(25_000, targetMs - Date.now() + 15_000);

    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: storeTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(targetMs));
    const pick = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
    const hh = pick('hour') === '24' ? '00' : pick('hour');
    const targetLocal = `${pick('year')}-${pick('month')}-${pick('day')}T${hh}:${pick('minute')}`;

    await page.getByTestId('collective-resume-input').fill(targetLocal);
    await page.getByTestId('collective-message-input').fill('E2E Auto-Resume Countdown');
    await page.getByTestId('collective-disable-btn').click();
    await expect(page.getByText(/All online ordering disabled until/i)).toBeVisible({
      timeout: 15000,
    });

    await addOneItemToCart(page);
    await page.goto('/checkout');
    await expect(page.getByTestId('checkout-ordering-disabled')).toContainText(
      'E2E Auto-Resume Countdown',
      { timeout: 10000 }
    );

    // Wait passively — checkout MUST auto-unlock on the scheduled timestamp without clicking or reloading
    await expect(page.getByTestId('checkout-ordering-disabled')).toHaveCount(0, {
      timeout: waitBudgetMs,
    });
    await dismissCheckoutPromoIfPresent(page);
    await expect(page.getByRole('button', { name: /Pickup \(Free\)/i })).toBeEnabled();

    // Reload to verify server-side evaluation agrees and stays unlocked
    await page.reload();
    await dismissCheckoutPromoIfPresent(page);
    await expect(page.getByTestId('checkout-ordering-disabled')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Pickup \(Free\)/i })).toBeEnabled();
  });
});
