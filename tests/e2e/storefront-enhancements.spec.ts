import { test, expect, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { adminUrl, loginAdminPortal } from './helpers/auth';

const STORE_SLUG = 'star-kebab';
const prisma = new PrismaClient();

let originalBrandingJson: unknown = null;

async function restoreBrandingJson() {
  const store = await prisma.store.findUnique({ where: { slug: STORE_SLUG } });
  if (!store) return;
  await prisma.store.update({
    where: { id: store.id },
    data: { brandingJson: (originalBrandingJson ?? {}) as object },
  });
}

async function dismissMealModal(page: Page) {
  const mealDismiss = page.getByRole('button', { name: /No Thanks/i });
  if (await mealDismiss.isVisible({ timeout: 2000 }).catch(() => false)) {
    await mealDismiss.click();
  }
}

async function dismissPromoModal(page: Page) {
  const promoClose = page.getByRole('button', { name: /No thanks|Close|Skip|Got It/i }).first();
  if (await promoClose.isVisible({ timeout: 2000 }).catch(() => false)) {
    await promoClose.click();
  }
}

test.describe.serial('Storefront Enhancements E2E (Coin-Flip Logo, Free Delivery Bar, Timed Promos, Spice Level)', () => {
  test.beforeAll(async () => {
    const store = await prisma.store.findUniqueOrThrow({ where: { slug: STORE_SLUG } });
    originalBrandingJson = store.brandingJson;
  });

  test.afterAll(async () => {
    await restoreBrandingJson();
    await prisma.$disconnect();
  });

  test('1. Star Kebab logo has 360-degree coin-toss flip animation in header and footer', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('header')).toBeVisible({ timeout: 20000 });
    await expect(page.locator('footer')).toBeVisible({ timeout: 20000 });

    const headerAnim = await page
      .locator('header img[src*="logo-transparent.png"]')
      .first()
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return {
          hasClass: el.classList.contains('logo-coin-flip'),
          name: s.animationName,
          duration: s.animationDuration,
        };
      });
    expect(headerAnim.hasClass).toBe(true);
    expect(headerAnim.name).toBe('logoCoinFlip');
    expect(headerAnim.duration).toBe('2.75s');

    const footerAnim = await page
      .locator('footer img[src*="logo-transparent.png"]')
      .first()
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return {
          hasClass: el.classList.contains('logo-coin-flip'),
          name: s.animationName,
          duration: s.animationDuration,
        };
      });
    expect(footerAnim.hasClass).toBe(true);
    expect(footerAnim.name).toBe('logoCoinFlip');
    expect(footerAnim.duration).toBe('2.75s');
  });

  test('2. Free delivery threshold config drives dynamic header progress bar and $0 delivery at checkout', async ({
    page,
  }) => {
    await loginAdminPortal(page);
    await page.goto(adminUrl('settings?tab=delivery'));

    await page.getByTestId('free-delivery-enabled').check();
    await page.getByTestId('free-delivery-threshold').fill('40.00');
    await page
      .getByTestId('free-delivery-banner-line')
      .fill('Free delivery over {threshold} — add {remaining} more!');
    await page.getByTestId('free-delivery-unlocked-line').fill('Awesome! Free delivery unlocked!');
    await page.getByTestId('free-delivery-save-btn').click();
    await expect(page.getByText(/Free delivery enabled for orders over/i)).toBeVisible({
      timeout: 15000,
    });

    // Empty cart -> progress bar must NOT be rendered
    await page.goto('/menu');
    await expect(page.getByTestId('free-delivery-progress-bar')).toHaveCount(0);

    // Add 1 item (< $40) -> progress bar appears below header with partial fill
    const firstCard = page.locator('article').first();
    await expect(firstCard).toBeVisible({ timeout: 20000 });
    await firstCard.click();
    await page.getByRole('button', { name: /Add to Order/i }).click();
    await dismissMealModal(page);

    const bar = page.getByTestId('free-delivery-progress-bar');
    await expect(bar).toBeVisible({ timeout: 10000 });
    await expect(bar).toContainText(/Free delivery over \$40\.00 — add \$/i);

    const midProgress = Number(
      await bar.getByRole('progressbar').getAttribute('aria-valuenow')
    );
    expect(midProgress).toBeGreaterThan(0);
    expect(midProgress).toBeLessThan(100);

    // Add 3 more of the same item to surpass $40 threshold
    for (let i = 0; i < 3; i++) {
      await firstCard.click();
      await page.getByRole('button', { name: /Add to Order/i }).click();
      await dismissMealModal(page);
    }

    await expect(bar).toContainText('Awesome! Free delivery unlocked!');
    await expect(bar).toContainText('FREE');
    const fullProgress = Number(
      await bar.getByRole('progressbar').getAttribute('aria-valuenow')
    );
    expect(fullProgress).toBe(100);

    // Go to Checkout -> select Delivery + postcode 2912 -> delivery fee must be FREE
    await page.goto('/checkout');
    await dismissPromoModal(page);
    await page.getByRole('button', { name: /^Delivery$/i }).click();
    await page.locator('#checkout-postcode-select').selectOption('2912');
    await expect(page.getByTestId('checkout-delivery-fee')).toContainText('FREE');

    // Disable Free Delivery in Admin -> progress bar disappears
    await page.goto(adminUrl('settings?tab=delivery'));
    await page.getByTestId('free-delivery-enabled').uncheck();
    await page.getByTestId('free-delivery-save-btn').click();
    await expect(page.getByText(/Free delivery threshold disabled/i)).toBeVisible({
      timeout: 15000,
    });

    await page.goto('/menu');
    await expect(page.getByTestId('free-delivery-progress-bar')).toHaveCount(0);
  });

  test('3. Timed Homepage Promotion shows Coming Soon below Hero/above Featured, flips LIVE automatically, and adds directly to cart at promo price', async ({
    page,
  }) => {
    await loginAdminPortal(page);
    await page.goto(adminUrl('deals?tab=promotions'));

    // First verify +5h -> +10h window shows "Coming Soon" on homepage
    // Delete any stale test promo from a previous interrupted run
    while ((await page.getByTestId('promo-delete-btn').count()) > 0) {
      await page.getByTestId('promo-delete-btn').first().click();
      await expect(page.getByText(/Promotion removed/i)).toBeVisible({ timeout: 15000 });
    }

    await page.getByTestId('promo-title-input').fill('E2E Future Flash Promo');
    await page.getByTestId('promo-subtitle-input').fill('Starts in 5 hours!');
    await page.getByTestId('promo-price-input').fill('1.50');
    await page.getByRole('button', { name: '+5h → +10h' }).click();
    await page.getByTestId('promo-save-btn').click();
    await expect(page.getByText(/Created promotion "E2E Future Flash Promo"/i)).toBeVisible({
      timeout: 15000,
    });

    await page.goto('/');
    const promoSection = page.getByRole('region', { name: 'Limited-time promotions' });
    await expect(promoSection).toBeVisible({ timeout: 15000 });
    await expect(promoSection).toContainText('E2E Future Flash Promo');
    await expect(promoSection).toContainText('Coming Soon');
    await expect(promoSection.getByTestId('promo-coming-soon-btn')).toBeDisabled();
    await expect(promoSection.getByTestId('promo-countdown')).toContainText(/Starts in/i);

    // Verify animated PromoKebabMascot + dynamic waving SAVE tag on desktop (1280x800)
    const mascot = promoSection.getByTestId('promo-kebab-mascot');
    const saveTag = promoSection.getByTestId('promo-waving-save-tag');
    await expect(mascot).toBeVisible();
    await expect(saveTag).toBeVisible();

    const saveTagText = (await saveTag.textContent()) ?? '';
    expect(saveTagText).toMatch(/SAVE/);
    const cardPrices = await promoSection
      .locator('.font-mono')
      .allTextContents();
    const regularPriceMatch = cardPrices
      .map((t) => t.match(/^\$(\d+\.\d{2})$/))
      .find((m) => m && m[1] !== '1.50');
    expect(regularPriceMatch).toBeTruthy();
    const regCents = Math.round(Number(regularPriceMatch![1]) * 100);
    const savingsCents = Math.max(0, regCents - 150);
    expect(savingsCents).toBeGreaterThan(0);
    const expectedSaveLabel =
      savingsCents % 100 === 0
        ? `$${savingsCents / 100}`
        : `$${(savingsCents / 100).toFixed(2)}`;
    expect(saveTagText).toContain(expectedSaveLabel);

    const waveAnimName = await saveTag.evaluate((el) => getComputedStyle(el).animationName);
    expect(waveAnimName).toBe('skPromoTagWave');

    await promoSection.scrollIntoViewIfNeeded();
    await promoSection.screenshot({ path: 'test-results/mascot-desktop.png' });

    // Verify mascot + waving SAVE tag fit cleanly inside mobile viewport (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(mascot).toBeVisible();
    await expect(saveTag).toBeVisible();
    const mobileBox = await mascot.boundingBox();
    expect(mobileBox).not.toBeNull();
    expect(mobileBox!.x).toBeGreaterThanOrEqual(0);
    expect(mobileBox!.x + mobileBox!.width).toBeLessThanOrEqual(390);
    await promoSection.scrollIntoViewIfNeeded();
    await promoSection.screenshot({ path: 'test-results/mascot-mobile.png' });
    await page.setViewportSize({ width: 1280, height: 800 });

    // Verify DOM placement: promoSection is strictly BELOW Hero and strictly ABOVE Featured
    const orderCheck = await page.evaluate(() => {
      const hero = document.querySelector('main section');
      const promo = document.querySelector('[data-testid="homepage-promotions-section"]');
      const featured = Array.from(document.querySelectorAll('main section')).find(
        (s) => /featured/i.test(s.textContent || '') && s !== promo
      );
      if (!hero || !promo) return { ok: false, reason: 'missing hero or promo' };
      const heroBeforePromo = Boolean(
        hero.compareDocumentPosition(promo) & Node.DOCUMENT_POSITION_FOLLOWING
      );
      const promoBeforeFeatured = featured
        ? Boolean(promo.compareDocumentPosition(featured) & Node.DOCUMENT_POSITION_FOLLOWING)
        : true;
      return { ok: heroBeforePromo && promoBeforeFeatured, heroBeforePromo, promoBeforeFeatured };
    });
    expect(orderCheck.ok).toBe(true);

    // Now edit that promotion to start at the next whole minute (~15-75s ahead) and watch it flip LIVE automatically!
    await page.goto(adminUrl('deals?tab=promotions'));
    await page.getByRole('button', { name: /Edit/i }).first().click();

    const storeTz = 'Australia/Sydney';
    const startMs = Math.ceil((Date.now() + 10_000) / 60_000) * 60_000;
    const endMs = startMs + 2 * 3_600_000;
    const fmt = (ms: number) => {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: storeTz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(new Date(ms));
      const p = (t: string) => parts.find((x) => x.type === t)?.value ?? '00';
      const hh = p('hour') === '24' ? '00' : p('hour');
      return `${p('year')}-${p('month')}-${p('day')}T${hh}:${p('minute')}`;
    };

    await page.getByTestId('promo-starts-input').fill(fmt(startMs));
    await page.getByTestId('promo-ends-input').fill(fmt(endMs));
    await page.getByTestId('promo-save-btn').click();
    await expect(page.getByText(/Updated promotion "E2E Future Flash Promo"/i)).toBeVisible({
      timeout: 15000,
    });

    await page.goto('/');
    const activePromoRegion = page.getByRole('region', { name: 'Limited-time promotions' });
    await expect(activePromoRegion.getByTestId('promo-coming-soon-btn')).toBeVisible({
      timeout: 10000,
    });

    // Wait passively for the live countdown to flip Coming Soon -> Add to Cart!
    const waitBudget = Math.max(25_000, startMs - Date.now() + 15_000);
    const addBtn = activePromoRegion.getByTestId('promo-add-to-cart-btn');
    await expect(addBtn).toBeVisible({ timeout: waitBudget });
    await addBtn.click();
    await dismissMealModal(page);

    // Go to Checkout and confirm item added at promotional price $1.50
    await page.goto('/checkout');
    await dismissPromoModal(page);
    await expect(page.locator('aside').first()).toContainText('E2E Future Flash Promo');
    await expect(page.locator('aside').first()).toContainText('$1.50');

    // Clean up promotion and verify section disappears from homepage
    await page.goto(adminUrl('deals?tab=promotions'));
    await page.getByTestId('promo-delete-btn').first().click();
    await expect(page.getByText(/Promotion removed/i)).toBeVisible({ timeout: 15000 });

    await page.goto('/');
    await expect(page.getByRole('region', { name: 'Limited-time promotions' })).toHaveCount(0);
  });

  test('4. Spice Level modifier (Normal, Less Spicy, Spicy, Extra Spicy) appears on Pide/Pizza/Meat items and persists to checkout', async ({
    page,
  }) => {
    // Open a Pide/Pizza item on /menu
    await page.goto('/menu');
    const pideCard = page.locator('article', { hasText: /Pide|Pizza/i }).first();
    await expect(pideCard).toBeVisible({ timeout: 20000 });
    await pideCard.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Spice Level')).toBeVisible({ timeout: 10000 });
    await expect(dialog.getByRole('button', { name: 'Normal', exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Less Spicy', exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Spicy', exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Extra Spicy', exact: true })).toBeVisible();

    await dialog.getByRole('button', { name: 'Extra Spicy', exact: true }).click();
    await dialog.getByRole('button', { name: /Add to Order/i }).click();
    await dismissMealModal(page);

    await page.goto('/checkout');
    await dismissPromoModal(page);
    await expect(page.locator('aside').first()).toContainText('Extra Spicy');

    // Also verify a Grill/Meat item shows Spice Level
    await page.goto('/menu');
    const grillCard = page.locator('article', { hasText: /Grill|Kebab/i }).first();
    await expect(grillCard).toBeVisible({ timeout: 20000 });
    await grillCard.click();
    await expect(page.getByRole('dialog').getByText('Spice Level')).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Extra Spicy', exact: true })).toBeVisible();
  });
});
