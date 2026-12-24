import { test, expect } from '@playwright/test';

test.describe('Advance Payment Enforcement & 6-Digit Order Number Verification', () => {
  test('Storefront footer and checkout (Pickup & Delivery) enforce advance online payment with no Pay on Pickup', async ({
    page,
  }) => {
    // 1. Storefront home & footer must NOT display Pay on Pickup badge
    await page.goto('/');
    await expect(page.locator('footer')).toBeVisible({ timeout: 20000 });
    await expect(page.locator('footer').getByText(/Pay on Pickup/i)).toHaveCount(0);

    // 2. Add an item from /menu
    await page.goto('/menu');
    const card = page.locator('article').first();
    await expect(card).toBeVisible({ timeout: 20000 });
    await card.click();

    await page.getByRole('button', { name: /Add to Order/i }).click();
    const mealDismiss = page.getByRole('button', { name: /No Thanks/i });
    if (await mealDismiss.isVisible({ timeout: 2500 }).catch(() => false)) {
      await mealDismiss.click();
    }

    // 3. Go to /checkout
    await page.goto('/checkout');
    const promoClose = page.getByRole('button', { name: /No thanks|Close|Skip/i }).first();
    if (await promoClose.isVisible({ timeout: 2500 }).catch(() => false)) {
      await promoClose.click();
    }

    // Fill details for Pickup
    await page.getByRole('button', { name: /Pickup \(Free\)/i }).click();
    await page.getByPlaceholder('Your full name').fill('E2E Advance Pay Check');
    await page.getByPlaceholder('0412 345 678').fill('0412345678');
    await page.getByPlaceholder('you@example.com.au').fill('e2e-check@starkebab.com.au');

    // Advance to Step 2 (Payment)
    const proceedBtn = page.getByRole('button', { name: /Proceed to Payment|Continue to Payment/i }).first();
    await expect(proceedBtn).toBeVisible({ timeout: 10000 });
    await proceedBtn.click();

    // Verify Card & Afterpay are present, and Pay on Pickup is completely gone
    await expect(page.getByRole('radio', { name: /Card/i }).first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('radio', { name: /afterpay/i }).first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('radio', { name: /Pay on Pickup/i })).toHaveCount(0);
    await expect(page.getByText(/Pay on Pickup/i)).toHaveCount(0);
    await expect(
      page.getByText(/Advance online payment is required for both Pickup and Delivery orders/i)
    ).toBeVisible();
  });

  test('Track Order page accepts 6-digit placeholder and can look up legacy #SK-0001 order', async ({
    page,
  }) => {
    await page.goto('/track');
    const input = page.locator('#track-number');
    await expect(input).toBeVisible({ timeout: 15000 });
    await expect(input).toHaveAttribute('placeholder', /^\d{6}$/);

    // Verify legacy order #SK-0001 (Bradley Farmer) is still trackable
    await input.fill('SK-0001');
    await page.getByRole('button', { name: /Track Order/i }).click();
    await expect(page).toHaveURL(/\/order\/ord_/, { timeout: 20000 });
    await expect(page.getByRole('heading', { level: 1 })).toContainText('#SK-0001');
  });
});
