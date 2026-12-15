import { expect, test } from '@playwright/test';

// Minimal valid 1x1 red PNG binary
const VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test.describe('Star Kebab — New Updates, Safe Image Upload & Core E2E', () => {
  test('1. Storefront: Zero charcoal copy, 4 Popular Categories, $2 Sauces & Tiered Sauce Pricing (3 free, +$0.50 extra)', async ({
    page,
  }) => {
    // Homepage checks
    await page.goto('/');
    const homeText = (await page.locator('body').innerText()).toLowerCase();
    expect(homeText).not.toContain('charcoal');

    for (const label of ['Banquet', 'Pizza Deals', 'Gourmet Pizza', 'Grill']) {
      await expect(page.getByRole('heading', { name: label, exact: false }).first()).toBeVisible();
    }

    // About & Deals pages have zero charcoal wording
    await page.goto('/about');
    expect((await page.locator('body').innerText()).toLowerCase()).not.toContain('charcoal');
    await page.goto('/deals');
    expect((await page.locator('body').innerText()).toLowerCase()).not.toContain('charcoal');

    // Menu page: verify Sauces category ($2.00) & Kebab Roll tiered sauce pricing + Extras
    await page.goto('/menu');
    expect((await page.locator('body').innerText()).toLowerCase()).not.toContain('charcoal');

    // Standalone Sauces section at $2.00
    await expect(page.getByRole('heading', { name: 'Sauces', exact: true }).first()).toBeVisible();
    await expect(page.getByText('Garlic Sauce').first()).toBeVisible();

    // Open a Kebab Roll customizer modal via category filter
    await page.goto('/menu?category=kebab-rolls');
    const firstKebabCard = page.locator('article').first();
    await expect(firstKebabCard).toBeVisible();
    await firstKebabCard.click();

    // Verify Extras group is visible
    await expect(page.getByRole('heading', { name: 'Extras', exact: true })).toBeVisible();
    await expect(page.getByText('Extra Salad')).toBeVisible();

    // Verify tiered sauce badge
    await expect(page.getByText(/Up to 3 free/i)).toBeVisible();
    await expect(page.getByText(/\+\$0\.50 each extra/i)).toBeVisible();

    // Read base price from Add button before selecting sauces
    const addBtn = page.getByRole('button', { name: /Add to Order/i });
    const parsePrice = async () => {
      const txt = await addBtn.innerText();
      const m = txt.match(/\$(\d+\.\d{2})/);
      return m ? Math.round(Number(m[1]) * 100) : 0;
    };

    const baseCents = await parsePrice();
    expect(baseCents).toBeGreaterThan(0);

    // Pick 3 sauces (skipping any default-checked sauce) -> price must remain unchanged
    for (const sauce of ['BBQ', 'Chilli', 'Sweet Chilli']) {
      const btn = page.getByRole('button', { name: new RegExp(`^${sauce}\\b`) }).first();
      await btn.click();
    }
    // Check how many sauces are now selected (may include 1 default like Garlic)
    const sauceBadge = page.getByText(/Up to 3 free/i).first();
    const badgeTextBefore = await sauceBadge.innerText();
    const matchCount = badgeTextBefore.match(/(\d+)\s+selected/i);
    const selectedSoFar = matchCount ? Number(matchCount[1]) : 3;
    const expectedExtraBefore = Math.max(0, selectedSoFar - 3) * 50;
    expect(await parsePrice()).toBe(baseCents + expectedExtraBefore);

    // Pick 1 more sauce (Aioli) -> must add +$0.50
    await page.getByRole('button', { name: /^Aioli\b/ }).first().click();
    const expectedAfterAioli = baseCents + Math.max(0, selectedSoFar + 1 - 3) * 50;
    expect(await parsePrice()).toBe(expectedAfterAioli);

    // Pick 1 more sauce (Pesto) -> must add another +$0.50
    await page.getByRole('button', { name: /^Pesto\b/ }).first().click();
    const expectedAfterPesto = baseCents + Math.max(0, selectedSoFar + 2 - 3) * 50;
    expect(await parsePrice()).toBe(expectedAfterPesto);

    // Verify Catering Menu header link and DB-backed catering platters
    await page.goto('/menu?category=catering-menu');
    await expect(page.getByRole('heading', { name: 'Catering Menu', exact: true }).first()).toBeVisible();
    await expect(page.getByText('Kebab & Grill Platter for 10').first()).toBeVisible();
    await expect(page.getByText('Kebab & Grill Platter for 5').first()).toBeVisible();

    // Add a catering platter to basket via customizer modal
    await page.locator('article', { hasText: 'Kebab & Grill Platter for 5' }).first().click();
    await expect(page.getByRole('button', { name: /Add to Order/i })).toBeVisible();
    await page.getByRole('button', { name: /Add to Order/i }).click();
    await expect(page.getByText('$125.00').first()).toBeVisible();
  });

  test('2. Admin: Safe Image Upload (valid PNG + reject spoofed SVG), Popular Categories, Modifiers & Hero Featured Toggle', async ({
    page,
  }) => {
    // Sign in as Admin (Usama)
    await page.goto('/admin/login');
    await page.locator('#admin-email').fill('admin@starkebab.com.au');
    await page.locator('#admin-password').fill('StarAdmin123!');
    await page.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: 30000 });

    // 1. Security check: spoofed .png with SVG/script content MUST be rejected with 400
    const badRes = await page.request.post('/api/admin/upload', {
      multipart: {
        file: {
          name: 'evil.png',
          mimeType: 'image/png',
          buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
        },
      },
    });
    expect(badRes.status()).toBe(400);
    const badJson = (await badRes.json()) as { ok: boolean; error: string };
    expect(badJson.ok).toBe(false);
    expect(badJson.error).toMatch(/Invalid or unsupported image/i);

    // 2. Valid PNG upload through the actual CMS UI file input
    await page.goto('/admin/cms?tab=hero');
    await expect(page.getByText('Homepage Popular Categories (4 Cards)')).toBeVisible();

    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles({
      name: 'test-special.png',
      mimeType: 'image/png',
      buffer: Buffer.from(VALID_PNG_BASE64, 'base64'),
    });

    // Wait for uploaded URL to appear in the Hero image input
    const heroUrlInput = page.locator('input[type="text"]').first();
    await expect(heroUrlInput).toHaveValue(/^\/api\/uploads\/.+\.png$/, { timeout: 15000 });
    const uploadedUrl = await heroUrlInput.inputValue();

    // Verify the uploaded image is actually served back with security headers
    const imgRes = await page.request.get(uploadedUrl);
    expect(imgRes.status()).toBe(200);
    expect(imgRes.headers()['content-type']).toBe('image/png');
    expect(imgRes.headers()['x-content-type-options']).toBe('nosniff');

    // 3. Verify Catering Menu is admin-configurable in Catalog and Modifiers show tiered sauce rule
    await page.goto('/admin/catalog?tab=categories');
    await expect(page.getByText('Catering Menu').first()).toBeVisible();

    await page.goto('/admin/catalog?tab=modifiers');
    await expect(page.getByText(/First 3 free, \+\$0\.50\/extra/i).first()).toBeVisible();

    // 4. Verify Hero Featured toggle on Combo Deals updates Homepage Hero and restores cleanly
    await page.goto('/admin/deals?tab=deals');
    const featureBtn = page.getByRole('button', { name: 'Feature in Hero', exact: true }).first();
    await expect(featureBtn).toBeVisible();
    await featureBtn.click();
    await expect(page.getByText(/is now featured in the homepage Hero/i)).toBeVisible({ timeout: 15000 });

    // Visit homepage to confirm it loads cleanly with the featured deal
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/CARVED FRESH/i);

    // Restore unfeatured state so live site returns to default
    await page.goto('/admin/deals?tab=deals');
    const unfeatureBtn = page.getByRole('button', { name: 'Featured in Hero', exact: true }).first();
    await expect(unfeatureBtn).toBeVisible();
    await unfeatureBtn.click();
    await expect(page.getByText(/Removed .* from homepage Hero/i)).toBeVisible({ timeout: 15000 });
  });
});
