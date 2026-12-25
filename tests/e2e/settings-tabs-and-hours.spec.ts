import { test, expect } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { adminUrl, loginAdminPortal } from './helpers/auth';

const STORE_SLUG = 'star-kebab';
const prisma = new PrismaClient();

let originalHours: Array<{
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}> = [];

test.describe.serial('Settings Sub-Tabs Overflow Fix & Editable Opening Hours', () => {
  test.beforeAll(async () => {
    const store = await prisma.store.findUniqueOrThrow({
      where: { slug: STORE_SLUG },
      include: { openingHours: { orderBy: { dayOfWeek: 'asc' } } },
    });
    originalHours = store.openingHours.map((h) => ({
      dayOfWeek: h.dayOfWeek,
      openTime: h.openTime,
      closeTime: h.closeTime,
      isClosed: h.isClosed,
    }));
  });

  test.afterAll(async () => {
    const store = await prisma.store.findUnique({ where: { slug: STORE_SLUG } });
    if (store && originalHours.length > 0) {
      for (const h of originalHours) {
        await prisma.openingHours.upsert({
          where: { storeId_dayOfWeek: { storeId: store.id, dayOfWeek: h.dayOfWeek } },
          create: { storeId: store.id, ...h },
          update: { openTime: h.openTime, closeTime: h.closeTime, isClosed: h.isClosed },
        });
      }
    }
    await prisma.$disconnect();
  });

  test('1. All 7 Settings sub-tabs including Hours, Slots & Receipts are visible without clipping at 1280x800', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await loginAdminPortal(page);
    await page.goto(adminUrl('settings'));

    const tablist = page.getByRole('tablist', { name: /Store and backend settings tabs/i });
    await expect(tablist).toBeVisible({ timeout: 15000 });

    const tabs = tablist.getByRole('tab');
    await expect(tabs).toHaveCount(7);

    for (let i = 0; i < 7; i++) {
      const box = await tabs.nth(i).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(1280);
    }

    await expect(tablist.getByRole('tab', { name: /Hours, Slots & Receipts/i })).toBeVisible();
  });

  test('2. Admin can edit Opening Hours, persist across reload, and update live storefront', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await loginAdminPortal(page);
    await page.goto(adminUrl('settings'));

    // Click the previously-clipped 7th tab
    await page.getByRole('tab', { name: /Hours, Slots & Receipts/i }).click();
    await expect(page.getByTestId('opening-hours-editor')).toBeVisible({ timeout: 15000 });

    // Edit Monday (day 1): 10:30 - 22:30, and mark Sunday (day 0) closed
    await page.getByTestId('hours-open-1').fill('10:30');
    await page.getByTestId('hours-close-1').fill('22:30');
    const sunClosed = page.getByTestId('hours-closed-0');
    if (!(await sunClosed.isChecked())) {
      await sunClosed.check();
    }

    await page.getByTestId('save-opening-hours-btn').click();
    await expect(page.getByText(/Opening hours saved and updated/i)).toBeVisible({
      timeout: 15000,
    });

    // Reload and confirm DB persistence
    await page.reload();
    await expect(page.getByTestId('hours-open-1')).toHaveValue('10:30');
    await expect(page.getByTestId('hours-close-1')).toHaveValue('22:30');
    await expect(page.getByTestId('hours-closed-0')).toBeChecked();

    // Verify storefront homepage Trading Hours & Footer reflect the update
    await page.goto('/');
    await expect(page.locator('main')).toContainText('10:30 – 22:30', { timeout: 15000 });
    await expect(page.locator('footer')).toContainText('10:30am – 10:30pm');
    await expect(page.locator('footer')).toContainText('Closed');
  });
});
