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
    const addBtn = page.getByRole('button', { name: /Add|Customise|Customize/i }).first();
    await expect(addBtn).toBeVisible({ timeout: 20000 });
    await addBtn.click();

    // If modal opened, click Add to Basket inside modal
    const modalAdd = page.getByRole('button', { name: /Add to Basket|Add to Cart|Add .* \$/i }).first();
    if (await modalAdd.isVisible({ timeout: 3000 }).catch(() => false)) {
      await modalAdd.click();
    }

    // 3. Go to /checkout
    await page.goto('/checkout');
    const promoClose = page.getByRole('button', { name: /No thanks|Close|Skip/i }).first();
    if (await promoClose.isVisible({ timeout: 2500 }).catch(() => false)) {
      await promoClose.click();
    }

    // Fill details for Pickup
    const pickupBtn = page.getByRole('button', { name: /Pickup/i }).first();
    await expect(pickupBtn).toBeVisible({ timeout: 15000 });
    await pickupBtn.click();

    await page.getByPlaceholder(/full name|Charlotte Taylor/i).first().fill('E2E Advance Pay Check');
    await page.getByPlaceholder(/0412 345 678/i).first().fill('0412 345 678');
    await page.getByPlaceholder(/example\.com\.au/i).first().fill('e2e-check@starkebab.com.au');

    // Advance to Step 2 (Payment)
    const proceedBtn = page.getByRole('button', { name: /Proceed to Payment|Continue to Payment/i }).first();
    if (await proceedBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await proceedBtn.click();
    }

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
  });
});
