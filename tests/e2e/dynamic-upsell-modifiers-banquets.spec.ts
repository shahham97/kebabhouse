import { expect, test } from '@playwright/test';

test.describe('Dynamic Client Features: Dips Upsell, Paid Salads & Lunch Boxes, Per-Person Banquets', () => {
  test('Storefront: Dip->Bread $5 upsell, Tabouli +$0.50 on Kebabs & Lunch Boxes, and Banquet per-person scaling', async ({
    page,
  }) => {
    await page.goto('/menu');

    // 1. VIDEO 1: Dips -> "Save $2 and add a Bread for just $5"
    await page.getByRole('button', { name: 'Homemade Dips', exact: true }).click();
    const garlicDipCard = page.locator('article', { hasText: 'Garlic Dip' }).first();
    await expect(garlicDipCard).toBeVisible({ timeout: 20000 });
    await garlicDipCard.click();

    const upsellBtn = page.getByTestId('paired-upsell-option').first();
    await expect(upsellBtn).toBeVisible();
    await expect(upsellBtn).toContainText(/Save \$2/i);
    await expect(upsellBtn).toContainText(/\$5\.00/);
    await upsellBtn.click();

    // $7.00 Dip + $5.00 paired Bread = $12.00
    await expect(page.getByRole('button', { name: /Add to Order/i })).toContainText('$12.00');
    await page.getByRole('button', { name: /Add to Order/i }).click();

    // 2. VIDEO 2: Kebab Roll has Tabouli +$0.50 & Choice of Sauces (Max 3); Lunch Boxes have Choice of Salads
    await page.getByRole('button', { name: 'Kebab Rolls', exact: true }).click();
    await page.locator('article', { hasText: 'Chicken Kebab Roll' }).first().click();
    await expect(page.getByText(/Tabouli/i).first()).toBeVisible();
    await expect(page.getByText(/\+\$0\.50/).first()).toBeVisible();
    await expect(page.getByText(/Choice of Sauces \(Max 3\)/i)).toBeVisible();
    await page.getByRole('button', { name: 'Close customiser' }).click();

    await page.getByRole('button', { name: 'Lunch Boxes', exact: true }).click();
    await page.locator('article', { hasText: 'Chicken Lunch Box' }).first().click();
    await expect(page.getByText(/Choice of Salads/i)).toBeVisible();
    await expect(page.getByText(/Tabouli/i).first()).toBeVisible();
    await page.getByRole('button', { name: 'Close customiser' }).click();

    // 3. VIDEO 3: Banquet 1 starts at 2 people ($70), scales to 4 people ($140) with 2 Pides & 4 Dips
    await page.getByRole('button', { name: 'Banquets', exact: true }).click();
    await page.locator('article', { hasText: 'Banquet 1' }).first().click();

    await expect(page.getByTestId('banquet-guest-count')).toHaveText('2 people');
    await expect(page.getByRole('button', { name: 'Decrease guests' })).toBeDisabled();
    await expect(page.getByRole('button', { name: /Add for 2 People/i })).toContainText('$70.00');
    await expect(page.getByRole('button', { name: /Add for 2 People/i })).toBeDisabled();

    // Increase guests from 2 -> 4 people ($140.00) -> 2x scaled choices
    await page.getByRole('button', { name: 'Increase guests' }).click();
    await expect(page.getByTestId('banquet-guest-count')).toHaveText('3 people');
    await expect(page.getByRole('button', { name: /Add for 3 People/i })).toContainText('$105.00');

    await page.getByRole('button', { name: 'Increase guests' }).click();
    await expect(page.getByTestId('banquet-guest-count')).toHaveText('4 people');
    await expect(page.getByRole('button', { name: /Add for 4 People/i })).toContainText('$140.00');
    await expect(page.getByText(/2× scaled/i).first()).toBeVisible();
    await expect(page.getByText(/Pick 2 · 0\/2/i)).toBeVisible();
    await expect(page.getByText(/Pick 4 · 0\/4/i)).toBeVisible();

    await page.getByRole('button', { name: 'Close customiser' }).click();

    // Banquet 2 starts at min 4 people ($180.00)
    await page.locator('article', { hasText: 'Banquet 2' }).first().click();
    await expect(page.getByTestId('banquet-guest-count')).toHaveText('4 people');
    await expect(page.getByRole('button', { name: 'Decrease guests' })).toBeDisabled();
    await expect(page.getByRole('button', { name: /Add for 4 People/i })).toContainText('$180.00');
    await page.getByRole('button', { name: 'Close customiser' }).click();
  });

  test('Admin Portal: Modifiers Manager (/admin/catalog) & Paired Upsell Rules (/admin/deals) load cleanly', async ({
    page,
  }) => {
    await page.goto('/admin/login');
    await page.locator('#admin-email').fill('admin@starkebab.com.au');
    await page.locator('#admin-password').fill('StarAdmin123!');
    await page.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: 45000 });

    await page.goto('/admin/catalog');
    await page.getByRole('tab', { name: /Modifiers & Extras/i }).click();
    await expect(page.getByText(/Modifiers, Salads, Sauces & Paid Extras/i)).toBeVisible();
    await expect(page.getByText(/Bulk Assign Group to Category/i)).toBeVisible();

    await page.goto('/admin/deals');
    await expect(page.getByText(/Paired Item Add-On Upsells/i)).toBeVisible();
    await expect(page.getByText(/Save \$2 and add a Bread for just \$5/i)).toBeVisible();
  });
});
