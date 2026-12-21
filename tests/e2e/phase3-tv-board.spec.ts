import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

const prisma = new PrismaClient();

test.describe('Phase 3: Dedicated 4-Column Big-Screen TV Live Order Board', () => {
  const createdOrderIds: string[] = [];
  let createdDeviceId: string | null = null;

  test.afterAll(async () => {
    if (createdOrderIds.length > 0) {
      await prisma.stationTicket.deleteMany({
        where: { orderId: { in: createdOrderIds } },
      });
      await prisma.orderItem.deleteMany({
        where: { orderId: { in: createdOrderIds } },
      });
      await prisma.orderStatusHistory.deleteMany({
        where: { orderId: { in: createdOrderIds } },
      });
      await prisma.order.deleteMany({
        where: { id: { in: createdOrderIds } },
      });
    }
    if (createdDeviceId) {
      await prisma.device.deleteMany({ where: { id: createdDeviceId } });
    }
    await prisma.$disconnect();
  });

  test('renders 4 mutually exclusive columns without login, truncates 6-item order with uniform card height, and live-updates status', async ({
    browser,
  }) => {
    const store = await prisma.store.findFirstOrThrow();
    const station = await prisma.station.findFirstOrThrow({
      where: { storeId: store.id, active: true },
      orderBy: { sortOrder: 'asc' },
    });

    // 1. Provision a TV_BOARD device token directly
    const rawToken = `tv_e2e_${crypto.randomBytes(16).toString('hex')}`;
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const device = await prisma.device.create({
      data: {
        storeId: store.id,
        name: 'E2E Main TV Board',
        kind: 'TV_BOARD',
        tokenHash,
        active: true,
      },
    });
    createdDeviceId = device.id;

    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const makeBaseOrderData = (tag: string) => ({
      publicId: `ord_tv_${tag}_${suffix}`,
      number: `#TV-${tag}-${suffix.slice(0, 3)}`,
      storeId: store.id,
      idempotencyKey: `idem_tv_${tag}_${suffix}`,
      trackingToken: `trk_tv_${tag}_${suffix}`,
      status: 'IN_KITCHEN',
      paymentStatus: 'PAID',
      sentToKitchenAt: new Date(),
    });

    // 2. Seed 4 active orders covering all 4 columns (Pickup has 6 items to verify truncation)
    const dineInOrder = await prisma.order.create({
      data: {
        ...makeBaseOrderData('DI'),
        channel: 'TILL',
        fulfilment: 'DINE_IN',
        tableNumber: '12',
        customerName: 'Table 12 Guest',
        items: {
          create: [
            {
              stationId: station.id,
              stationName: station.name,
              productName: 'Mixed Grill Platter',
              variantName: 'Regular',
              quantity: 1,
              unitPriceCents: 2800,
              lineTotalCents: 2800,
            },
          ],
        },
        tickets: {
          create: [{ stationId: station.id, round: 1, status: 'NEW' }],
        },
      },
    });
    createdOrderIds.push(dineInOrder.id);

    const onlineOrder = await prisma.order.create({
      data: {
        ...makeBaseOrderData('ON'),
        channel: 'WEB',
        fulfilment: 'DELIVERY',
        customerName: 'Aisha Khan',
        items: {
          create: [
            {
              stationId: station.id,
              stationName: station.name,
              productName: 'Lamb HSP',
              variantName: 'Large',
              quantity: 2,
              unitPriceCents: 1950,
              lineTotalCents: 3900,
            },
          ],
        },
        tickets: {
          create: [{ stationId: station.id, round: 1, status: 'PREPARING' }],
        },
      },
    });
    createdOrderIds.push(onlineOrder.id);

    const pickupOrder = await prisma.order.create({
      data: {
        ...makeBaseOrderData('PK'),
        channel: 'WEB',
        fulfilment: 'PICKUP',
        customerName: 'Liam Pickup',
        items: {
          create: Array.from({ length: 6 }, (_, i) => ({
            stationId: station.id,
            stationName: station.name,
            productName: `Pickup Kebab Item ${i + 1}`,
            variantName: 'Regular',
            quantity: 1,
            unitPriceCents: 1200,
            lineTotalCents: 1200,
          })),
        },
        tickets: {
          create: [{ stationId: station.id, round: 1, status: 'NEW' }],
        },
      },
    });
    createdOrderIds.push(pickupOrder.id);

    const uberOrder = await prisma.order.create({
      data: {
        ...makeBaseOrderData('UB'),
        channel: 'UBER_EATS',
        fulfilment: 'DELIVERY',
        customerName: 'Uber Courier',
        externalProvider: 'UBER_EATS',
        externalOrderId: `ue_${suffix}`,
        externalDisplayId: `UE-${suffix.slice(0, 4)}`,
        items: {
          create: [
            {
              stationId: station.id,
              stationName: station.name,
              productName: 'Chicken Kebab Roll',
              variantName: 'Jumbo',
              quantity: 2,
              unitPriceCents: 1750,
              lineTotalCents: 3500,
            },
          ],
        },
        tickets: {
          create: [{ stationId: station.id, round: 1, status: 'NEW' }],
        },
      },
    });
    createdOrderIds.push(uberOrder.id);

    // 3. Open /tv/orders/<token> in a fresh unauthenticated context (zero cookies)
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
    });
    const page = await context.newPage();

    try {
      await page.goto(`/tv/orders/${rawToken}`, { waitUntil: 'networkidle' });

      // Must NOT redirect to login
      await expect(page).toHaveURL(new RegExp(`/tv/orders/${rawToken}`));

      // Verify all 4 column headings render
      const colDineIn = page.getByTestId('tv-column-DINE_IN');
      const colOnline = page.getByTestId('tv-column-ONLINE');
      const colPickup = page.getByTestId('tv-column-PICKUP');
      const colExternal = page.getByTestId('tv-column-EXTERNAL');

      await expect(colDineIn.getByRole('heading', { name: 'DINE-IN' })).toBeVisible();
      await expect(colOnline.getByRole('heading', { name: 'ONLINE' })).toBeVisible();
      await expect(colPickup.getByRole('heading', { name: 'PICKUP' })).toBeVisible();
      await expect(
        colExternal.getByRole('heading', { name: 'UBER EATS & DOORDASH' })
      ).toBeVisible();

      // Verify each order is in its exact column with ONLY Order Number, Order Name, and Status (no item details)
      await expect(colDineIn).toContainText(dineInOrder.number);
      await expect(colDineIn).toContainText('Table 12 Guest');
      await expect(colDineIn).not.toContainText('Mixed Grill Platter');

      await expect(colOnline).toContainText(onlineOrder.number);
      await expect(colOnline).toContainText('Aisha Khan');
      await expect(colOnline).not.toContainText('Lamb HSP');

      await expect(colPickup).toContainText(pickupOrder.number);
      await expect(colPickup).toContainText('Liam Pickup');
      await expect(colPickup).not.toContainText('Pickup Kebab Item 1');

      await expect(colExternal).toContainText(`UE-${suffix.slice(0, 4)}`);
      await expect(colExternal).toContainText('UBER EATS');
      await expect(colExternal).not.toContainText('Chicken Kebab Roll');

      // Verify screen does NOT drag out / overflow viewport height
      const overflowCheck = await page.evaluate(() => ({
        scrollH: document.documentElement.scrollHeight,
        innerH: window.innerHeight,
      }));
      expect(overflowCheck.scrollH).toBeLessThanOrEqual(overflowCheck.innerH + 2);

      // Verify uniform compact fixed card height across 1-item order and 6-item order
      const dineInCard = page.locator(
        `[data-testid="tv-order-card"][data-order-number="${dineInOrder.number}"]`
      );
      const pickupCard = page.locator(
        `[data-testid="tv-order-card"][data-order-number="${pickupOrder.number}"]`
      );

      const dineBox = await dineInCard.boundingBox();
      const pickupBox = await pickupCard.boundingBox();
      expect(dineBox).not.toBeNull();
      expect(pickupBox).not.toBeNull();
      expect(Math.abs((dineBox?.height ?? 0) - (pickupBox?.height ?? 0))).toBeLessThanOrEqual(2);
      expect(pickupBox?.height ?? 0).toBeLessThanOrEqual(70);

      // 4. Update dineInOrder status to READY in DB and verify live auto-refresh (no manual reload)
      await prisma.stationTicket.updateMany({
        where: { orderId: dineInOrder.id },
        data: { status: 'READY', readyAt: new Date() },
      });
      await prisma.order.update({
        where: { id: dineInOrder.id },
        data: { status: 'READY', readyAt: new Date() },
      });

      await expect(dineInCard.getByTestId('tv-order-status-pill')).toHaveText(/READY/i, {
        timeout: 15_000,
      });

      // 5. Verify overflow auto-rotation (5s) + notification icon above column on a shorter viewport
      const extraIds: string[] = [];
      for (let i = 1; i <= 5; i++) {
        const extra = await prisma.order.create({
          data: {
            ...makeBaseOrderData(`P${i}`),
            channel: 'WEB',
            fulfilment: 'PICKUP',
            customerName: `Overflow Guest ${i}`,
            tickets: { create: [{ stationId: station.id, round: 1, status: 'NEW' }] },
          },
        });
        extraIds.push(extra.id);
        createdOrderIds.push(extra.id);
      }

      await page.setViewportSize({ width: 1600, height: 420 });
      await page.reload({ waitUntil: 'networkidle' });

      const overflowBanner = page.getByTestId('tv-column-overflow-PICKUP');
      await expect(overflowBanner).toBeVisible({ timeout: 10_000 });
      await expect(overflowBanner).toContainText(/Auto 5s/i);
      await expect(colPickup).toHaveAttribute('data-page-index', '0');

      // Wait for automatic 5-second rotation to advance to page 1
      await expect(colPickup).toHaveAttribute('data-page-index', '1', { timeout: 8_500 });
    } finally {
      await context.close();
    }
  });
});
