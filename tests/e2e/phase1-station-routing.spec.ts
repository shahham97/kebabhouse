import 'dotenv/config';
import { expect, test } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { loginStaffForKds } from './helpers/auth';

const db = new PrismaClient();

async function cleanupTestOrder(publicId: string) {
  const order = await db.order.findUnique({
    where: { publicId },
    select: { id: true },
  });
  if (!order) return;

  await db.notificationLog.deleteMany({ where: { orderId: order.id } });
  await db.orderStatusHistory.deleteMany({ where: { orderId: order.id } });
  await db.loyaltyTransaction.deleteMany({ where: { orderId: order.id } });
  await db.couponRedemption.deleteMany({ where: { orderId: order.id } });
  await db.payment.deleteMany({ where: { orderId: order.id } });
  await db.orderItem.deleteMany({ where: { orderId: order.id } });
  await db.stationTicket.deleteMany({ where: { orderId: order.id } });
  await db.inventoryTransaction.deleteMany({
    where: { sourceType: 'ORDER', sourceId: order.id },
  });
  await db.order.delete({ where: { id: order.id } });
}

test.describe('Phase 1: Station Routing Fix + Lunch Boxes Tab + Visible Homemade Dips', () => {
  test.afterAll(async () => {
    await db.$disconnect();
  });

  test('Lunch Boxes tab appears on /station/all and items route to exact stations with visible Homemade Dips', async ({
    page,
  }) => {
    // 1. Verify DB catalog routing configuration directly
    const store = await db.store.findUniqueOrThrow({ where: { slug: 'star-kebab' } });
    const stations = await db.station.findMany({ where: { storeId: store.id } });
    const stationById = new Map(stations.map((s) => [s.id, s]));

    const expectedBySlug: Record<string, { code: string; name: string; autoComplete: boolean }> = {
      'chicken-kebab-roll': { code: 'kebab', name: 'Kebab Station', autoComplete: false },
      'pide-spinach-feta': { code: 'pizza', name: 'Pizza & Pide Oven', autoComplete: false },
      'bread-plain': { code: 'pizza', name: 'Pizza & Pide Oven', autoComplete: false },
      'kids-chicken-nuggets': { code: 'fryer', name: 'Fryer & Entrées', autoComplete: false },
      'lunch-box-chicken': { code: 'lunch-box', name: 'Lunch Boxes', autoComplete: false },
      'dip-hummus': { code: 'fryer', name: 'Fryer & Entrées', autoComplete: false },
    };

    const products = await db.product.findMany({
      where: { storeId: store.id, slug: { in: Object.keys(expectedBySlug) } },
      include: {
        category: true,
        variants: { where: { active: true }, orderBy: { sortOrder: 'asc' } },
      },
    });

    for (const [slug, expected] of Object.entries(expectedBySlug)) {
      const prod = products.find((p) => p.slug === slug);
      expect(prod, `Product ${slug} should exist`).toBeTruthy();
      const firstVariant = prod!.variants[0];
      expect(firstVariant, `Product ${slug} should have an active variant`).toBeTruthy();
      expect(firstVariant!.stationId, `Variant for ${slug} should not hardcode stationId`).toBeNull();

      const resolvedId =
        firstVariant!.stationId ??
        prod!.stationId ??
        prod!.category.defaultStationId ??
        store.defaultStationId;
      const station = resolvedId ? stationById.get(resolvedId) : null;
      expect(station?.code, `${slug} should route to ${expected.code}`).toBe(expected.code);
      expect(station?.name, `${slug} should route to ${expected.name}`).toBe(expected.name);
      expect(station?.autoComplete, `${slug} station autoComplete`).toBe(expected.autoComplete);
    }

    // 2. Log in as staff and verify Lunch Boxes tab appears on /station/all
    await loginStaffForKds(page);

    await page.goto('/station/all');
    const lunchBoxTab = page.locator('a[href="/station/lunch-box"]');
    await expect(lunchBoxTab).toBeVisible({ timeout: 20000 });
    await expect(lunchBoxTab).toContainText('Lunch Boxes');

    // 3. Place a real multi-station pickup order via storefront and verify KDS tickets
    let createdPublicId: string | null = null;
    try {
      await page.goto('/menu');

      const addItem = async (categoryName: string, productName: string) => {
        await page.getByRole('button', { name: categoryName, exact: true }).click();
        const card = page.locator('article', { hasText: productName }).first();
        await expect(card).toBeVisible({ timeout: 20000 });
        await card.click();
        await page.getByRole('button', { name: /Add to Order/i }).click();
        const mealDismiss = page.getByRole('button', { name: /No Thanks/i });
        if (await mealDismiss.isVisible({ timeout: 2500 }).catch(() => false)) {
          await mealDismiss.click();
          await expect(page.getByTestId('make-it-a-meal-modal')).toBeHidden({ timeout: 5000 });
        }
        const closeBasket = page.getByRole('button', { name: 'Close basket' });
        if (await closeBasket.isVisible().catch(() => false)) {
          await closeBasket.click();
        }
      };

      await addItem('Kebab Rolls', 'Chicken Kebab Roll');
      await addItem('Turkish Pides', 'Spinach & Feta Pide');
      await addItem('Bread & Kids Menu', 'Plain Turkish Bread');
      await addItem('Lunch Boxes', 'Chicken Lunch Box');
      await addItem('Homemade Dips', 'Hummus Dip');

      await page.goto('/checkout');
      await page.getByRole('button', { name: /Pickup \(Free\)/i }).click();
      await page.getByPlaceholder('Your full name').fill('Phase1 Routing Test');
      await page.getByPlaceholder('0412 345 678').fill('0412 345 678');
      await page.getByPlaceholder('you@example.com.au').fill('phase1-test@starkebab.com.au');

      // Advance to Step 2 (Payment), select Pay on Pickup, then submit
      const continueBtn = page.getByRole('button', { name: /Proceed to Payment|Continue to Payment/i });
      if (await continueBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
        await continueBtn.click();
      }
      const payOnPickupBtn = page.getByRole('radio', { name: /Pay on Pickup/i }).first();
      await expect(payOnPickupBtn).toBeVisible({ timeout: 15000 });
      await payOnPickupBtn.click();
      await page.getByRole('button', { name: /Place Order/i }).click();
      await expect(page).toHaveURL(/\/order\/ord_/, { timeout: 45000 });

      const match = page.url().match(/\/order\/(ord_[a-zA-Z0-9]+)/);
      createdPublicId = match?.[1] ?? null;
      expect(createdPublicId).toBeTruthy();

      const order = await db.order.findUniqueOrThrow({
        where: { publicId: createdPublicId! },
        include: {
          items: true,
          tickets: { include: { station: true } },
        },
      });

      const stationByProductName = new Map(order.items.map((i) => [i.productName, i.stationName]));
      expect(stationByProductName.get('Chicken Kebab Roll')).toBe('Kebab Station');
      expect(stationByProductName.get('Spinach & Feta Pide')).toBe('Pizza & Pide Oven');
      expect(stationByProductName.get('Plain Turkish Bread')).toBe('Pizza & Pide Oven');
      expect(stationByProductName.get('Chicken Lunch Box')).toBe('Lunch Boxes');
      expect(stationByProductName.get('Hummus Dip')).toBe('Fryer & Entrées');

      const ticketCodes = new Set(order.tickets.map((t) => t.station.code));
      expect(ticketCodes.has('kebab')).toBe(true);
      expect(ticketCodes.has('pizza')).toBe(true);
      expect(ticketCodes.has('lunch-box')).toBe(true);
      expect(ticketCodes.has('fryer')).toBe(true);
      expect(ticketCodes.has('grill')).toBe(false);

      // Homemade Dip ticket on fryer must be NEW (visible on KDS, NOT auto-completed)
      const fryerTicket = order.tickets.find((t) => t.station.code === 'fryer');
      expect(fryerTicket?.status).toBe('NEW');

      // Verify visibility on /station/lunch-box and /station/fryer KDS screens
      await page.goto('/station/lunch-box');
      await expect(page.getByText(order.number).first()).toBeVisible({ timeout: 20000 });
      await expect(page.getByText('Chicken Lunch Box').first()).toBeVisible();

      await page.goto('/station/fryer');
      await expect(page.getByText(order.number).first()).toBeVisible({ timeout: 20000 });
      await expect(page.getByText('Hummus Dip').first()).toBeVisible();
    } finally {
      if (createdPublicId) {
        await cleanupTestOrder(createdPublicId);
      }
    }
  });
});
