import crypto from 'crypto';
import { expect, test } from '@playwright/test';
import { PrismaClient } from '@prisma/client';

const RUN_ID = Date.now();
const SQ_SECRET = `e2e_sq_secret_${RUN_ID}`;
const DLV_SECRET = `e2e_dlv_secret_${RUN_ID}`;
const UBER_EXT_ORDER_ID = `e2e_sq_ue_${RUN_ID}`;
const UBER_DISPLAY_ID = `UE${String(RUN_ID).slice(-3)}`;
const DD_EXT_ORDER_ID = `e2e_dlv_dd_${RUN_ID}`;
const DD_DISPLAY_ID = `DD${String(RUN_ID).slice(-3)}`;

function signSquareBody(rawBody: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('base64');
}

function signDeliverectBody(rawBody: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

test.describe('Phase 5 — Uber Eats & DoorDash Unified Delivery Integrations', () => {
  test.afterAll(async () => {
    const db = new PrismaClient();
    try {
      const orders = await db.order.findMany({
        where: {
          externalOrderId: { in: [UBER_EXT_ORDER_ID, DD_EXT_ORDER_ID] },
        },
        select: { id: true },
      });
      const orderIds = orders.map((o) => o.id);

      if (orderIds.length > 0) {
        await db.stationTicketLine.deleteMany({
          where: { ticket: { orderId: { in: orderIds } } },
        });
        await db.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
        await db.stationTicket.deleteMany({ where: { orderId: { in: orderIds } } });
        await db.payment.deleteMany({ where: { orderId: { in: orderIds } } });
        await db.orderStatusHistory.deleteMany({ where: { orderId: { in: orderIds } } });
        await db.order.deleteMany({ where: { id: { in: orderIds } } });
      }

      await db.financialTransaction.deleteMany({
        where: {
          sourceId: {
            in: [
              `ext_pay_UBER_EATS_${UBER_EXT_ORDER_ID}`,
              `ext_pay_DOORDASH_${DD_EXT_ORDER_ID}`,
            ],
          },
        },
      });

      await db.externalWebhookEvent.deleteMany({
        where: {
          eventId: {
            in: [`evt_${UBER_EXT_ORDER_ID}`, `evt_${DD_EXT_ORDER_ID}`],
          },
        },
      });
    } finally {
      await db.$disconnect();
    }
  });

  test('configures Square Bridge & Deliverect in Admin, ingests Uber Eats & DoorDash webhooks idempotently, and displays platform badges on KDS', async ({
    page,
    request,
  }) => {
    // 1. Sign in to Admin Portal
    await page.goto('/admin/login');
    await page.locator('#admin-email').fill('admin@starkebab.com.au');
    await page.locator('#admin-password').fill('StarAdmin123!');
    await page.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: 45000 });

    // 2. Open Delivery Integrations page
    await page.goto('/admin/integrations');
    await expect(
      page.getByRole('heading', { name: /Uber Eats & DoorDash Integrations/i })
    ).toBeVisible();
    await expect(page.locator('input[readonly]').first()).toHaveValue(
      /\/api\/webhooks\/delivery\/square$/
    );

    // 3. Configure & enable SQUARE_BRIDGE
    const enableCheckbox = page.getByLabel(/Enable Webhook Ingestion/i);
    if (!(await enableCheckbox.isChecked())) {
      await enableCheckbox.check();
    }
    await page.locator('input[type="password"]').first().fill(SQ_SECRET);
    await page.getByRole('button', { name: /Save Integration/i }).click();
    await expect(page.getByText(/settings saved/i)).toBeVisible({ timeout: 15000 });

    // 4. Configure & enable DELIVERECT
    await page.getByRole('button', { name: /Deliverect Generic POS/i }).click();
    await expect(page.locator('input[readonly]').first()).toHaveValue(
      /\/api\/webhooks\/delivery\/deliverect$/
    );
    const dlvEnable = page.getByLabel(/Enable Webhook Ingestion/i);
    if (!(await dlvEnable.isChecked())) {
      await dlvEnable.check();
    }
    await page.locator('input[type="password"]').first().fill(DLV_SECRET);
    await page.getByRole('button', { name: /Save Integration/i }).click();
    await expect(page.getByText(/Deliverect Generic POS settings saved/i)).toBeVisible({
      timeout: 15000,
    });

    // 5. Reject invalid HMAC signature with 401
    const uberPayload = {
      event_id: `evt_${UBER_EXT_ORDER_ID}`,
      type: 'order.created',
      data: {
        id: UBER_EXT_ORDER_ID,
        object: {
          order: {
            id: UBER_EXT_ORDER_ID,
            reference_id: UBER_DISPLAY_ID,
            state: 'OPEN',
            source: { name: 'Uber Eats' },
            total_money: { amount: 2390, currency: 'AUD' },
            line_items: [
              {
                uid: 'li_ue_1',
                catalog_object_id: 'UNMAPPED-UE-HSP',
                name: 'Uber Eats Mixed HSP',
                quantity: '1',
                base_price_money: { amount: 2390, currency: 'AUD' },
                modifiers: [{ name: 'Garlic Sauce', base_price_money: { amount: 0 } }],
              },
            ],
            fulfillments: [
              {
                type: 'DELIVERY',
                delivery_details: {
                  recipient: {
                    display_name: 'E2E Uber Guest',
                    phone_number: '+61400111222',
                  },
                },
              },
            ],
          },
        },
      },
    };
    const uberRawBody = JSON.stringify(uberPayload);

    const badSigRes = await request.post('/api/webhooks/delivery/square', {
      data: uberRawBody,
      headers: {
        'content-type': 'application/json',
        'x-square-hmacsha256-signature': 'invalid-sig',
      },
    });
    expect(badSigRes.status()).toBe(401);

    // 6. Ingest valid Square Bridge Uber Eats webhook
    const sqSig = signSquareBody(uberRawBody, SQ_SECRET);
    const ueRes1 = await request.post('/api/webhooks/delivery/square', {
      data: uberRawBody,
      headers: {
        'content-type': 'application/json',
        'x-square-hmacsha256-signature': sqSig,
      },
    });
    expect(ueRes1.status()).toBe(200);
    const ueJson1 = await ueRes1.json();
    expect(ueJson1.ok).toBe(true);
    expect(ueJson1.channel).toBe('UBER_EATS');
    expect(ueJson1.deduplicated).toBe(false);
    expect(ueJson1.unmappedCount).toBe(1);

    // 7. Re-send duplicate Uber Eats webhook -> must deduplicate cleanly
    const ueRes2 = await request.post('/api/webhooks/delivery/square', {
      data: uberRawBody,
      headers: {
        'content-type': 'application/json',
        'x-square-hmacsha256-signature': sqSig,
      },
    });
    expect(ueRes2.status()).toBe(200);
    const ueJson2 = await ueRes2.json();
    expect(ueJson2.deduplicated).toBe(true);
    expect(ueJson2.orderId).toBe(ueJson1.orderId);

    // 8. Ingest valid Deliverect DoorDash webhook
    const ddPayload = {
      _id: DD_EXT_ORDER_ID,
      eventId: `evt_${DD_EXT_ORDER_ID}`,
      channel: 14,
      channelName: 'DoorDash',
      channelOrderDisplayId: DD_DISPLAY_ID,
      orderType: 2,
      status: 'NEW',
      customer: { name: 'E2E DoorDash Guest', phoneNumber: '+61400333444' },
      payment: { amount: 1890 },
      items: [
        {
          plu: 'UNMAPPED-DD-ROLL',
          name: 'DoorDash Lamb Kebab Roll',
          price: 1890,
          quantity: 1,
          subItems: [{ name: 'Chilli Sauce', price: 0, quantity: 1 }],
        },
      ],
    };
    const ddRawBody = JSON.stringify(ddPayload);
    const dlvSig = signDeliverectBody(ddRawBody, DLV_SECRET);

    const ddRes = await request.post('/api/webhooks/delivery/deliverect', {
      data: ddRawBody,
      headers: {
        'content-type': 'application/json',
        'x-deliverect-signature': dlvSig,
      },
    });
    expect(ddRes.status()).toBe(200);
    const ddJson = await ddRes.json();
    expect(ddJson.ok).toBe(true);
    expect(ddJson.channel).toBe('DOORDASH');
    expect(ddJson.deduplicated).toBe(false);

    // 9. Verify both orders appear on /station/all with prominent UBER EATS & DOORDASH badges
    await page.goto('/station/all');
    await expect(page.getByText(`UBER EATS · ${UBER_DISPLAY_ID}`).first()).toBeVisible({
      timeout: 20000,
    });
    await expect(page.getByText(`DOORDASH · ${DD_DISPLAY_ID}`).first()).toBeVisible({
      timeout: 20000,
    });
    await expect(page.getByText('Uber Eats Mixed HSP').first()).toBeVisible();
    await expect(page.getByText('DoorDash Lamb Kebab Roll').first()).toBeVisible();
  });
});
