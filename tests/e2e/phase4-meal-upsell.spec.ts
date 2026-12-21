import { expect, test } from '@playwright/test';

test.describe('Phase 4: Admin-Configurable "Make It a Meal?" Cart Pop-up', () => {
  test('Storefront: adding an eligible item triggers Make It a Meal pop-up, adding from pop-up does not re-trigger, and beverages do not trigger', async ({
    page,
  }) => {
    await page.goto('/menu');

    // 1. Add a Kebab Roll WITHOUT selecting a meal deal modifier -> pop-up should appear
    await page.getByRole('button', { name: 'Kebab Rolls', exact: true }).click();
    const kebabCard = page.locator('article', { hasText: 'Chicken Kebab Roll' }).first();
    await expect(kebabCard).toBeVisible({ timeout: 20000 });
    await kebabCard.click();

    const addToOrderBtn = page.getByRole('button', { name: /Add to Order/i });
    await expect(addToOrderBtn).toBeVisible();
    await addToOrderBtn.click();

    // Verify "Make It a Meal?" modal appears with Chips, Drink, and Water options
    const mealModal = page.getByTestId('make-it-a-meal-modal');
    await expect(mealModal).toBeVisible({ timeout: 10000 });
    await expect(mealModal).toContainText(/Make It a Meal\?/i);
    await expect(mealModal).toContainText(/Hot Chips/i);
    await expect(mealModal).toContainText(/Can Drink/i);
    await expect(mealModal).toContainText(/Water/i);

    // 2. Select an option in the pop-up -> click Add Selected -> modal closes and does NOT re-trigger
    const firstOption = mealModal.getByTestId('meal-upsell-option').first();
    await firstOption.click();
    await expect(firstOption).toHaveAttribute('aria-pressed', 'true');

    await mealModal.getByTestId('meal-upsell-add-btn').click();
    await expect(mealModal).toBeHidden();

    // Cart floating button should show multiple items (Kebab Roll + selected meal add-on)
    await expect(page.getByRole('button', { name: /Open basket with/i })).toBeVisible();

    // 3. Add a Beverage (excluded category) -> pop-up must NOT appear
    await page.getByRole('button', { name: 'Beverages', exact: true }).click();
    const waterCard = page.locator('article', { hasText: 'Water Bottle' }).first();
    await expect(waterCard).toBeVisible({ timeout: 15000 });
    const quickAddBtn = waterCard.getByRole('button', { name: /Add|Quick Add|\+/i }).first();
    await quickAddBtn.click();

    // Brief wait to ensure pop-up stays hidden
    await page.waitForTimeout(400);
    await expect(page.getByTestId('make-it-a-meal-modal')).toBeHidden();
  });

  test('Admin Portal: /admin/deals Make-a-Meal Pop-up tab displays settings and seeded options', async ({
    page,
  }) => {
    await page.goto('/admin/login');
    await page.locator('#admin-email').fill('admin@starkebab.com.au');
    await page.locator('#admin-password').fill('StarAdmin123!');
    await page.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: 45000 });

    await page.goto('/admin/deals?tab=meal-popup');
    const manager = page.getByTestId('meal-upsell-manager');
    await expect(manager).toBeVisible({ timeout: 15000 });
    await expect(manager).toContainText(/Make-It-a-Meal Cart Pop-up Settings/i);
    await expect(manager).toContainText(/Make It a Meal \(Chips \+ Can Drink\)/i);
    await expect(manager).toContainText(/Add Water Bottle/i);
    await expect(manager.getByTestId('admin-meal-upsell-row')).toHaveCount(5);
  });
});
