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
  await db.stationTicketLine.deleteMany({
    where: { ticket: { orderId: order.id } },
  });
  await db.orderItem.deleteMany({ where: { orderId: order.id } });
  await db.stationTicket.deleteMany({ where: { orderId: order.id } });
  await db.inventoryTransaction.deleteMany({
    where: { sourceType: 'ORDER', sourceId: order.id },
  });
  await db.order.delete({ where: { id: order.id } });
}

test.describe('Phase 2: Banquet pp Pricing, Safe Guest Input & Multi-Station KDS Splitting', () => {
  test.afterAll(async () => {
    await db.$disconnect();
  });

  test('Banquet 2 shows $45.00 pp, sanitizes guest input, and splits KDS tickets across Grill, Pizza & Fryer', async ({
    page,
  }) => {
    let createdPublicId: string | null = null;
    try {
      // 1. Storefront: verify Banquet 2 shows "$45.00 pp" and sanitizes guest input
      await page.goto('/menu');
      await page.getByRole('button', { name: 'Banquets', exact: true }).click();
      const banquet2Card = page.locator('article', { hasText: 'Banquet 2' }).first();
      await expect(banquet2Card).toBeVisible({ timeout: 20000 });
      await banquet2Card.click();

      const guestSelector = page.getByTestId('banquet-guest-selector');
      await expect(guestSelector).toBeVisible();
      await expect(guestSelector).toContainText('$45.00 pp');
      await expect(page.getByTestId('banquet-guest-count')).toHaveText('4 people');

      // Type a SQL-injection / non-numeric string into guest input -> non-digits stripped immediately
      const guestInput = page.getByTestId('banquet-guest-input');
      await expect(guestInput).toBeVisible();
      await guestInput.fill('8; DROP TABLE Order;--');
      await expect(guestInput).toHaveValue('8');
      await guestInput.blur();
      await expect(page.getByTestId('banquet-guest-count')).toHaveText('8 people');
      await expect(guestSelector).toContainText('8 people × $45.00 pp = $360.00');

      // 8 guests on Banquet 2 (base 4) => 2x scaled: Pick 4 Pides & Pick 8 Dips
      await expect(page.getByText(/Pick 4 · 0\/4/i)).toBeVisible();
      await expect(page.getByText(/Pick 8 · 0\/8/i)).toBeVisible();

      // Select 4 Pides (first "+" button in Choice of Large Turkish Pides section)
      const pidePlusBtn = page
        .locator('button[aria-label^="Add one "]')
        .first();
      for (let i = 0; i < 4; i++) {
        await pidePlusBtn.click();
      }

      // Select 8 Dips (first "+" button in Choice of Dips section)
      const dipsHeading = page.getByRole('heading', { name: /Choice of Dips/i });
      const dipsSection = dipsHeading.locator('xpath=ancestor::div[contains(@class, "space-y-2.5")]').first();
      const dipPlusBtn = dipsSection.locator('button[aria-label^="Add one "]').first();
      for (let i = 0; i < 8; i++) {
        await dipPlusBtn.click();
      }

      const addBtn = page.getByRole('button', { name: /Add for 8 People/i });
      await expect(addBtn).toBeEnabled();
      await expect(addBtn).toContainText('$360.00');
      await addBtn.click();

      // 2. Place Pickup Order
      await page.goto('/checkout');
      const checkoutPromoClose = page.getByRole('button', { name: /Continue to Checkout/i });
      if (await checkoutPromoClose.isVisible({ timeout: 3000 }).catch(() => false)) {
        await checkoutPromoClose.click();
      }
      await page.getByRole('button', { name: /Pickup \(Free\)/i }).click();
      await page.getByPlaceholder('Your full name').fill('Phase2 Banquet Test');
      await page.getByPlaceholder('0412 345 678').fill('0412 345 678');
      await page
        .getByPlaceholder('you@example.com.au')
        .fill('phase2-banquet@starkebab.com.au');

      const proceedBtn = page.getByRole('button', { name: /Proceed to Payment|Continue to Payment/i });
      if (await proceedBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
        await proceedBtn.click();
      }
      const payOnPickupBtn = page.getByRole('radio', { name: /Pay on Pickup/i }).first();
      await expect(payOnPickupBtn).toBeVisible({ timeout: 15000 });
      await payOnPickupBtn.click();
      await page.getByRole('button', { name: /Place Order/i }).click();
      await expect(page).toHaveURL(/\/order\/ord_/, { timeout: 45000 });

      const match = page.url().match(/\/order\/(ord_[a-zA-Z0-9]+)/);
      createdPublicId = match?.[1] ?? null;
      expect(createdPublicId).toBeTruthy();

      // 3. Verify DB state: 1 single billing OrderItem, 3 StationTickets (grill, pizza, fryer) with StationTicketLines
      const order = await db.order.findUniqueOrThrow({
        where: { publicId: createdPublicId! },
        include: {
          items: true,
          tickets: {
            include: {
              station: true,
              lines: { orderBy: { sortOrder: 'asc' } },
            },
          },
        },
      });

      expect(order.items).toHaveLength(1);
      expect(order.items[0]!.quantity).toBe(8);
      expect(order.items[0]!.lineTotalCents).toBe(36000);

      const ticketByCode = new Map(order.tickets.map((t) => [t.station.code, t]));
      expect(ticketByCode.has('grill')).toBe(true);
      expect(ticketByCode.has('pizza')).toBe(true);
      expect(ticketByCode.has('fryer')).toBe(true);

      const grillLabels = ticketByCode.get('grill')!.lines.map((l) => `${l.quantity}x ${l.label}`);
      expect(grillLabels).toContain('8x Chicken Skewers');
      expect(grillLabels).toContain('8x Lamb Skewers');
      expect(grillLabels).toContain('2x Turkish Rice & Veg');

      const pizzaLines = ticketByCode.get('pizza')!.lines;
      expect(pizzaLines.some((l) => l.label === 'Plain Turkish Bread' && l.quantity === 2 && l.isImplicit)).toBe(true);
      expect(pizzaLines.some((l) => !l.isImplicit && l.quantity === 4)).toBe(true);

      const fryerLines = ticketByCode.get('fryer')!.lines;
      expect(fryerLines.some((l) => l.label === 'Parma Chicken' && l.quantity === 8 && l.isImplicit)).toBe(true);
      expect(fryerLines.some((l) => l.label === 'Feta Rolls' && l.quantity === 8 && l.isImplicit)).toBe(true);
      expect(fryerLines.some((l) => !l.isImplicit && l.quantity === 8)).toBe(true);

      // 4. Verify KDS screens render the split lines with FROM & INCLUDED badges
      await loginStaffForKds(page);

      await page.goto('/station/grill');
      await expect(page.getByText(order.number).first()).toBeVisible({ timeout: 20000 });
      await expect(page.getByText('Chicken Skewers').first()).toBeVisible();
      await expect(page.getByText(/FROM:.*Banquet 2/i).first()).toBeVisible();
      await expect(page.getByText('INCLUDED').first()).toBeVisible();

      await page.goto('/station/pizza');
      await expect(page.getByText(order.number).first()).toBeVisible({ timeout: 20000 });
      await expect(page.getByText('Plain Turkish Bread').first()).toBeVisible();

      await page.goto('/station/fryer');
      await expect(page.getByText(order.number).first()).toBeVisible({ timeout: 20000 });
      await expect(page.getByText('Parma Chicken').first()).toBeVisible();
    } finally {
      if (createdPublicId) {
        await cleanupTestOrder(createdPublicId);
      }
    }
  });
});
