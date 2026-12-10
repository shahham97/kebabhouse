import { expect, test } from '@playwright/test';
import { PrismaClient } from '@prisma/client';

const TEST_EMAIL = `e2e.mail.${Date.now()}@example.com`;

test.describe('Mail & Campaigns Center End-to-End Flow', () => {
  test.afterAll(async () => {
    const db = new PrismaClient();
    try {
      const threads = await db.mailThread.findMany({
        where: { customerEmail: TEST_EMAIL.toLowerCase() },
        select: { id: true },
      });
      const threadIds = threads.map((t) => t.id);
      if (threadIds.length > 0) {
        await db.mailMessage.deleteMany({ where: { threadId: { in: threadIds } } });
        await db.mailThread.deleteMany({ where: { id: { in: threadIds } } });
      }
      await db.emailSubscriber.deleteMany({
        where: { email: TEST_EMAIL.toLowerCase() },
      });
      const e2eCampaigns = await db.mailCampaign.findMany({
        where: { name: { startsWith: 'E2E Offer Campaign' } },
        select: { id: true },
      });
      const campIds = e2eCampaigns.map((c) => c.id);
      if (campIds.length > 0) {
        await db.mailCampaignRecipient.deleteMany({ where: { campaignId: { in: campIds } } });
        await db.mailCampaign.deleteMany({ where: { id: { in: campIds } } });
      }
    } finally {
      await db.$disconnect();
    }
  });

  test('Contact inquiry groups under one customer email, admin replies via template, designs offer, and preserves existing routes', async ({
    page,
  }) => {
    // 1. Unauthenticated /admin/mail redirects to login
    await page.goto('/admin/mail');
    await expect(page).toHaveURL(/\/admin\/login/);

    // 2. Storefront /contact shows support@starkebabhouse.com.au & lets customer send 2 messages
    await page.goto('/contact');
    await expect(page.getByText(/support@starkebabhouse\.com\.au/i).first()).toBeVisible();

    await page.locator('#contact-name').fill('E2E Mail Guest');
    await page.locator('#contact-email').fill(TEST_EMAIL);
    await page.locator('#contact-subject').fill('First Inquiry: Allergens');
    await page.locator('#contact-message').fill('Are your chicken skewers gluten-free?');
    await page.getByRole('button', { name: /Send Message/i }).click();
    await expect(page.getByText(/Message received!/i)).toBeVisible({ timeout: 20000 });

    // Send a 2nd message from the same email to verify thread grouping
    await page.locator('#contact-subject').fill('Second Inquiry: Banquet Timing');
    await page.locator('#contact-message').fill('Can we book a banquet pickup for 7pm?');
    await page.getByRole('button', { name: /Send Message/i }).click();
    await expect(page.getByText(/Message received!/i)).toBeVisible({ timeout: 20000 });

    // 3. Sign in to Admin Portal
    await page.goto('/admin/login');
    await page.locator('#admin-email').fill('admin@starkebab.com.au');
    await page.locator('#admin-password').fill('StarAdmin123!');
    await page.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: 45000 });

    // 4. Open Mail & Campaigns from sidebar
    await page.getByRole('link', { name: /Mail & Campaigns/i }).click();
    await expect(page).toHaveURL(/\/admin\/mail/);
    await expect(page.getByRole('heading', { name: /Mail & Campaigns/i })).toBeVisible();

    // Verify customer thread grouped both messages under TEST_EMAIL
    const threadBtn = page.locator('button', { hasText: TEST_EMAIL }).first();
    await expect(threadBtn).toBeVisible({ timeout: 15000 });
    await threadBtn.click();

    await expect(page.getByText('Are your chicken skewers gluten-free?').first()).toBeVisible();
    await expect(page.getByText('Can we book a banquet pickup for 7pm?').last()).toBeVisible();

    // Select pre-built reply template and send reply via team@
    const tplSelect = page.locator('#reply-template-select');
    await expect(tplSelect).toBeVisible();
    const firstOptionVal = await tplSelect.locator('option').nth(1).getAttribute('value');
    if (firstOptionVal) {
      await tplSelect.selectOption(firstOptionVal);
    }
    await page.getByRole('button', { name: /Send Reply via team@/i }).click();
    await expect(page.getByText(/Reply (sent|saved)/i)).toBeVisible({ timeout: 20000 });

    // 5. Switch to Offers & Campaigns tab, check Live Preview iframe & send campaign
    await page.getByRole('button', { name: /Offers & Campaigns/i }).click();
    await expect(page.getByRole('heading', { name: /Offer Campaign Designer/i })).toBeVisible();
    await expect(page.locator('iframe[title="Offer email live preview"]')).toBeVisible();

    await page.locator('input[required]').first().fill(`E2E Offer Campaign ${Date.now()}`);
    await page.getByRole('button', { name: /Send Offer to/i }).click();
    await expect(page.getByText(/Campaign saved|Offer campaign sent/i)).toBeVisible({
      timeout: 20000,
    });

    // 6. Verify Subscribers, Templates, and Mail Settings tabs render cleanly
    await page.getByRole('button', { name: /^Subscribers/i }).click();
    await expect(page.getByText(TEST_EMAIL).first()).toBeVisible();

    await page.getByRole('button', { name: /^Templates/i }).click();
    await expect(page.getByText(/General Friendly Reply/i)).toBeVisible();

    await page.getByRole('button', { name: /Mail Settings/i }).click();
    await expect(page.getByText(/Resend Domain, Aliases & Automation Settings/i)).toBeVisible();
    await expect(page.getByText(/\/api\/webhooks\/resend\/inbound/)).toBeVisible();

    // 7. Mobile viewport responsiveness check (390px)
    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow, 'Mobile /admin/mail horizontal overflow').toBeLessThanOrEqual(4);

    // 8. Verify existing storefront & admin routes still load cleanly
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/menu');
    await expect(page.getByRole('heading').first()).toBeVisible();
    await page.goto('/admin/customers');
    await expect(page.getByRole('heading', { name: /Customers & Loyalty/i })).toBeVisible();
  });
});
