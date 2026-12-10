import crypto from 'crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
process.env.NOTIFY_AWAIT_EMAILS = '1';
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
  headers: async () => new Headers(),
}));
vi.mock('@/lib/db', async () => {
  const { PrismaClient } = await import('@prisma/client');
  const db = new PrismaClient({
    transactionOptions: { maxWait: 20000, timeout: 30000 },
  });
  return { db };
});

import { db } from '@/lib/db';
import { notifyOrder } from '@/lib/notify';
import { DEFAULT_OFFER_TEMPLATES } from '@/lib/email/templates';
import { createOrder } from '@/modules/orders/service';
import {
  ensureDefaultMailTemplates,
  ensureSubscriber,
  ingestInboundEmail,
  sendOfferCampaign,
  sendThreadReply,
} from '@/modules/mail/service';

describe('Mail & Notification Integration Lifecycle (TiDB)', () => {
  const runId = crypto.randomBytes(4).toString('hex');
  const customerEmail = `mailtest.${runId}@example.com`;
  const createdThreadIds: string[] = [];
  const createdCampaignIds: string[] = [];
  const createdOrderIds: string[] = [];

  let storeId = '';
  let adminId = '';
  let adminName = '';
  let kebabVariantId = '';

  beforeAll(async () => {
    const store = await db.store.findUniqueOrThrow({ where: { slug: 'star-kebab' } });
    const admin = await db.staffUser.findUniqueOrThrow({
      where: { email: 'admin@starkebab.com.au' },
    });
    const activeVariant = await db.variant.findFirstOrThrow({
      where: {
        active: true,
        soldOut: false,
        comingSoon: false,
        product: {
          storeId: store.id,
          active: true,
          soldOut: false,
          minQuantity: 1,
        },
      },
    });

    storeId = store.id;
    adminId = admin.id;
    adminName = admin.name;
    kebabVariantId = activeVariant.id;
  });

  afterAll(async () => {
    if (createdCampaignIds.length > 0) {
      await db.mailCampaignRecipient.deleteMany({
        where: { campaignId: { in: createdCampaignIds } },
      });
      await db.mailCampaign.deleteMany({
        where: { id: { in: createdCampaignIds } },
      });
    }
    if (createdThreadIds.length > 0) {
      await db.mailMessage.deleteMany({
        where: { threadId: { in: createdThreadIds } },
      });
      await db.mailThread.deleteMany({
        where: { id: { in: createdThreadIds } },
      });
    }
    await db.emailSubscriber.deleteMany({
      where: { storeId, email: customerEmail.toLowerCase() },
    });
    if (createdOrderIds.length > 0) {
      await db.notificationLog.deleteMany({ where: { orderId: { in: createdOrderIds } } });
      await db.inventoryTransaction.deleteMany({
        where: { sourceType: 'ORDER', sourceId: { in: createdOrderIds } },
      });
      await db.orderStatusHistory.deleteMany({ where: { orderId: { in: createdOrderIds } } });
      await db.orderItem.deleteMany({ where: { orderId: { in: createdOrderIds } } });
      await db.stationTicket.deleteMany({ where: { orderId: { in: createdOrderIds } } });
      await db.payment.deleteMany({ where: { orderId: { in: createdOrderIds } } });
      await db.order.deleteMany({ where: { id: { in: createdOrderIds } } });
    }
    await db.$disconnect();
  });

  it('groups multiple inbound messages from same customer email (any case) into ONE thread and appends admin replies', async () => {
    const first = await ingestInboundEmail({
      storeId,
      fromEmail: customerEmail.toUpperCase(),
      fromName: 'Zara Test',
      toEmail: 'support@starkebabhouse.com.au',
      subject: 'Question 1: Halal Certification',
      textBody: 'Hi, is your chicken kebab 100% halal?',
      resendEmailId: `resend_${runId}_1`,
      skipAdminForward: true,
    });
    expect(first.ignored).toBe(false);
    if (first.ignored) return;
    createdThreadIds.push(first.threadId);

    // Duplicate resendEmailId is idempotent
    const dup = await ingestInboundEmail({
      storeId,
      fromEmail: customerEmail,
      subject: 'Question 1: Halal Certification',
      textBody: 'Hi, is your chicken kebab 100% halal?',
      resendEmailId: `resend_${runId}_1`,
      skipAdminForward: true,
    });
    expect(dup.ignored).toBe(false);
    if (!dup.ignored) {
      expect(dup.duplicate).toBe(true);
      expect(dup.threadId).toBe(first.threadId);
    }

    // Second message from the same customer email (different subject & casing)
    const second = await ingestInboundEmail({
      storeId,
      fromEmail: `  ${customerEmail} `,
      subject: 'Question 2: Catering for 10 people',
      textBody: 'Also, can we schedule a group banquet for Friday 7pm?',
      channel: 'CONTACT_FORM',
      skipAdminForward: true,
    });
    expect(second.ignored).toBe(false);
    if (!second.ignored) {
      expect(second.duplicate).toBe(false);
      expect(second.threadId).toBe(first.threadId);
    }

    // Admin replies via team@
    const reply = await sendThreadReply({
      storeId,
      threadId: first.threadId,
      subject: 'Re: Question 2: Catering for 10 people',
      bodyText: 'Yes! All meats are 100% Halal and we can prepare a Friday 7pm banquet.',
      staffId: adminId,
      staffName: adminName,
    });
    expect(reply.message.direction).toBe('OUTBOUND');
    expect(reply.message.fromEmail).toContain('@');

    const thread = await db.mailThread.findUniqueOrThrow({
      where: { id: first.threadId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    expect(thread.customerEmail).toBe(customerEmail.toLowerCase());
    expect(thread.unreadCount).toBe(0);
    expect(thread.messageCount).toBe(3);
    expect(thread.messages).toHaveLength(3);
    expect(thread.messages.map((m) => m.direction)).toEqual(['INBOUND', 'INBOUND', 'OUTBOUND']);
  }, 60_000);

  it('respects unsubscribe opt-outs, creates default templates, and records offer campaigns', async () => {
    await ensureDefaultMailTemplates(storeId);
    const tplCount = await db.mailTemplate.count({ where: { storeId, active: true } });
    expect(tplCount).toBeGreaterThanOrEqual(8);

    const sub = await ensureSubscriber(storeId, {
      email: customerEmail,
      name: 'Zara Test',
      source: 'MANUAL',
      forceResubscribe: true,
    });
    expect(sub?.status).toBe('SUBSCRIBED');

    // Run offer campaign targeting this subscriber
    const campRes = await sendOfferCampaign({
      storeId,
      name: `Integration Offer ${runId}`,
      subject: 'Weekend Special Offer',
      design: DEFAULT_OFFER_TEMPLATES[0]!.design,
      recipientIds: [sub!.id],
      selectAll: false,
      staffId: adminId,
      staffName: adminName,
    });
    createdCampaignIds.push(campRes.campaign.id);
    expect(campRes.recipientCount).toBe(1);
    expect(['SENT', 'DRY_RUN']).toContain(campRes.campaign.status);

    // Unsubscribe and confirm implicit ORDER source does NOT override opt-out
    await db.emailSubscriber.update({
      where: { id: sub!.id },
      data: { status: 'UNSUBSCRIBED', unsubscribedAt: new Date() },
    });
    const afterOrderEnsure = await ensureSubscriber(storeId, {
      email: customerEmail,
      source: 'ORDER',
    });
    expect(afterOrderEnsure?.status).toBe('UNSUBSCRIBED');
  }, 60_000);

  it('logs idempotent LIVE, EMAIL, and ADMIN_EMAIL notifications on order placement', async () => {
    const order = await createOrder({
      storeId,
      channel: 'TILL',
      fulfilment: 'PICKUP',
      timing: 'ASAP',
      customerName: 'Order Email Test',
      customerEmail,
      customerPhone: '0400 999 888',
      idempotencyKey: `mail_ord_${runId}`,
      createdById: adminId,
      createdByName: adminName,
      items: [{ variantId: kebabVariantId, quantity: 1 }],
    });
    createdOrderIds.push(order.id);

    // Replay notifyOrder to confirm idempotency
    await notifyOrder('RECEIVED', order);

    const logs = await db.notificationLog.findMany({
      where: { orderId: order.id, event: 'RECEIVED' },
    });
    const channels = logs.map((l) => l.channel).sort();
    expect(channels).toEqual(['ADMIN_EMAIL', 'EMAIL', 'LIVE']);
  }, 60_000);
});
