import { Prisma } from '@prisma/client';
import { db } from './db';
import { getResolvedMailSecrets } from './secrets';
import { parseStoreFeatureConfig } from './store-config';
import { sendResendEmail } from './email/resend';
import { renderOrderEmail, renderSecurityLockoutEmail } from './email/templates';
import { formatLockoutDuration, resolveAdminPortalOrigin } from './security-policy';
import { formatStoreDateTime } from './time';
import { ensureSubscriber, getPublicSiteUrlFromEnv } from '@/modules/mail/service';

export type NotifyEvent =
  | 'RECEIVED'
  | 'SCHEDULED'
  | 'PREPARING'
  | 'READY'
  | 'OUT_FOR_DELIVERY'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REFUNDED';

const EMAIL_EVENTS = new Set<NotifyEvent>([
  'RECEIVED',
  'SCHEDULED',
  'READY',
  'OUT_FOR_DELIVERY',
  'CANCELLED',
  'REFUNDED',
]);

const ADMIN_ALERT_EVENTS = new Set<NotifyEvent>(['RECEIVED', 'SCHEDULED']);

async function claimNotificationChannel(args: {
  orderId: string;
  event: NotifyEvent;
  channel: string;
  recipient: string;
  detail: string;
}): Promise<string | null> {
  try {
    const row = await db.notificationLog.create({
      data: {
        orderId: args.orderId,
        event: args.event,
        channel: args.channel,
        recipient: args.recipient,
        status: 'PENDING',
        detail: args.detail,
      },
      select: { id: true },
    });
    return row.id;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return null;
    }
    return null;
  }
}

/**
 * Single notification dispatcher with DB-enforced idempotency on (orderId, event, channel).
 * Sends branded customer order emails via order@ and new-order alerts to admin Gmail.
 * Never throws so order placement and payment webhooks are never interrupted.
 */
export async function notifyOrder(
  event: NotifyEvent,
  order: { id: string; number: string; publicId: string; customerEmail: string; customerName: string }
): Promise<void> {
  // 1. Live tracker log (idempotent)
  try {
    await db.notificationLog.create({
      data: {
        orderId: order.id,
        event,
        channel: 'LIVE',
        recipient: order.publicId,
        status: 'SENT',
        detail: `Order ${order.number} — ${event}`,
      },
    });
  } catch {
    // Unique constraint (orderId, event, channel) -> already logged
  }

  if (!EMAIL_EVENTS.has(event)) {
    return;
  }

  // Email delivery runs in the background so checkout / payment / kitchen responses
  // never wait on Resend or extra DB reads (persistent Node server on the VPS).
  const job = sendOrderEmails(event, order);
  if (process.env.NOTIFY_AWAIT_EMAILS === '1') {
    await job;
  }
}

async function sendOrderEmails(
  event: NotifyEvent,
  order: { id: string; number: string; publicId: string; customerEmail: string; customerName: string }
): Promise<void> {
  try {
    const fullOrder = await db.order.findUnique({
      where: { id: order.id },
      include: {
        items: true,
        store: true,
      },
    });
    if (!fullOrder) return;

    const cleanCustomerEmail = (fullOrder.customerEmail || '').trim().toLowerCase();
    if (cleanCustomerEmail) {
      await ensureSubscriber(fullOrder.storeId, {
        email: cleanCustomerEmail,
        name: fullOrder.customerName,
        phone: fullOrder.customerPhone,
        source: 'ORDER',
      }).catch(() => {});
    }

    const { mailConfig } = parseStoreFeatureConfig(fullOrder.store.brandingJson);
    const secrets = await getResolvedMailSecrets(fullOrder.storeId);
    const siteUrl = getPublicSiteUrlFromEnv();
    const storeCtx = {
      name: fullOrder.store.name,
      phone: fullOrder.store.phone,
      email: fullOrder.store.email,
      address: fullOrder.store.address,
      abn: fullOrder.store.abn,
      timezone: fullOrder.store.timezone,
    };

    // 2. Customer email via order@starkebabhouse.com.au
    if (cleanCustomerEmail && mailConfig.sendCustomerOrderEmails) {
      const logId = await claimNotificationChannel({
        orderId: fullOrder.id,
        event,
        channel: 'EMAIL',
        recipient: cleanCustomerEmail,
        detail: `Order ${fullOrder.number} — ${event}`,
      });

      if (logId) {
        if (!secrets.resendApiKey) {
          await db.notificationLog
            .update({
              where: { id: logId },
              data: { status: 'SKIPPED', detail: 'RESEND_API_KEY not configured' },
            })
            .catch(() => {});
        } else {
          const rendered = renderOrderEmail({
            event,
            order: fullOrder,
            store: storeCtx,
            siteUrl,
            recipientRole: 'customer',
          });
          const res = await sendResendEmail(secrets.resendApiKey, {
            from: `${fullOrder.store.name} Orders <${mailConfig.orderFromEmail}>`,
            to: cleanCustomerEmail,
            reply_to: mailConfig.supportEmail,
            subject: rendered.subject,
            html: rendered.html,
            text: rendered.text,
          });
          await db.notificationLog
            .update({
              where: { id: logId },
              data: res.ok
                ? { status: 'SENT', detail: `Resend ID: ${res.id || 'ok'}` }
                : { status: 'FAILED', detail: res.error.slice(0, 240) },
            })
            .catch(() => {});
        }
      }
    }

    // 3. Admin Gmail alert via order@starkebabhouse.com.au (on RECEIVED / SCHEDULED)
    const adminEmail = (mailConfig.adminNotificationEmail || '').trim().toLowerCase();
    if (
      ADMIN_ALERT_EVENTS.has(event) &&
      mailConfig.sendAdminOrderEmails &&
      adminEmail &&
      adminEmail.includes('@')
    ) {
      const adminLogId = await claimNotificationChannel({
        orderId: fullOrder.id,
        event,
        channel: 'ADMIN_EMAIL',
        recipient: adminEmail,
        detail: `Admin alert ${fullOrder.number} — ${event}`,
      });

      if (adminLogId) {
        if (!secrets.resendApiKey) {
          await db.notificationLog
            .update({
              where: { id: adminLogId },
              data: { status: 'SKIPPED', detail: 'RESEND_API_KEY not configured' },
            })
            .catch(() => {});
        } else {
          const rendered = renderOrderEmail({
            event,
            order: fullOrder,
            store: storeCtx,
            siteUrl,
            recipientRole: 'admin',
          });
          const res = await sendResendEmail(secrets.resendApiKey, {
            from: `${fullOrder.store.name} Orders <${mailConfig.orderFromEmail}>`,
            to: adminEmail,
            reply_to: cleanCustomerEmail || mailConfig.supportEmail,
            subject: rendered.subject,
            html: rendered.html,
            text: rendered.text,
          });
          await db.notificationLog
            .update({
              where: { id: adminLogId },
              data: res.ok
                ? { status: 'SENT', detail: `Resend ID: ${res.id || 'ok'}` }
                : { status: 'FAILED', detail: res.error.slice(0, 240) },
            })
            .catch(() => {});
        }
      }
    }
  } catch (err) {
    console.error('[notifyOrder] Non-fatal notification error:', err);
  }
}

export interface SecurityLockoutNotifyInput {
  lockoutId: string;
  ip: string;
  deviceLabel: string;
  deviceKey: string;
  userAgent: string;
  durationMinutes: number;
  lockoutLevel: number;
  lockedUntil: Date;
  occurredAt: Date;
  wrongPasswordCount: number;
  wrongPinCount: number;
  failureBreakdown: string;
  portal: string;
  attemptedEmails: string[];
}

/**
 * Automated Admin email alert when a device is locked out after collective wrong entries.
 * Mirrors notifyOrder's Resend + store mailConfig pipeline and updates AuthDeviceLockout
 * with delivery status so Security Audit displays full confirmation.
 */
export async function notifySecurityLockout(
  input: SecurityLockoutNotifyInput
): Promise<{ status: 'SENT' | 'SKIPPED' | 'FAILED'; detail: string }> {
  try {
    const store = await db.store.findFirst({ orderBy: { createdAt: 'asc' } });
    if (!store) {
      return { status: 'SKIPPED', detail: 'No store record configured' };
    }

    const { mailConfig } = parseStoreFeatureConfig(store.brandingJson);
    const adminEmail = (
      mailConfig.adminNotificationEmail ||
      process.env.ADMIN_NOTIFICATION_EMAIL ||
      ''
    )
      .trim()
      .toLowerCase();

    if (!adminEmail || !adminEmail.includes('@')) {
      const detail = 'Admin notification email not configured';
      await db.authDeviceLockout
        .update({
          where: { id: input.lockoutId },
          data: { lastEmailStatus: 'SKIPPED', lastEmailDetail: detail },
        })
        .catch(() => {});
      return { status: 'SKIPPED', detail };
    }

    const secrets = await getResolvedMailSecrets(store.id);
    const adminOrigin = resolveAdminPortalOrigin();
    const securityAuditUrl = `${adminOrigin}/admin/security-audit?tab=lockouts`;
    const durationLabel = formatLockoutDuration(input.durationMinutes);
    const rendered = renderSecurityLockoutEmail({
      storeName: store.name,
      ip: input.ip,
      deviceLabel: input.deviceLabel,
      deviceKeyShort: input.deviceKey.slice(0, 14),
      userAgent: input.userAgent,
      durationLabel,
      lockoutLevel: input.lockoutLevel,
      lockedUntilFormatted: formatStoreDateTime(input.lockedUntil),
      occurredAtFormatted: formatStoreDateTime(input.occurredAt),
      wrongPasswordCount: input.wrongPasswordCount,
      wrongPinCount: input.wrongPinCount,
      failureBreakdown: input.failureBreakdown,
      portal: input.portal,
      attemptedEmails: input.attemptedEmails,
      securityAuditUrl,
    });

    if (!secrets.resendApiKey) {
      const detail = `Alert prepared for ${adminEmail} (RESEND_API_KEY not configured in this environment)`;
      await db.authDeviceLockout
        .update({
          where: { id: input.lockoutId },
          data: { lastEmailStatus: 'SKIPPED', lastEmailDetail: detail.slice(0, 480) },
        })
        .catch(() => {});
      return { status: 'SKIPPED', detail };
    }

    const res = await sendResendEmail(secrets.resendApiKey, {
      from: `${store.name} Security <${mailConfig.orderFromEmail}>`,
      to: adminEmail,
      reply_to: mailConfig.supportEmail,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });

    const status = res.ok ? 'SENT' : 'FAILED';
    const detail = res.ok
      ? `Emailed ${adminEmail} (Resend ID: ${res.id || 'ok'})`
      : `Failed emailing ${adminEmail}: ${res.error}`.slice(0, 480);

    await db.authDeviceLockout
      .update({
        where: { id: input.lockoutId },
        data: { lastEmailStatus: status, lastEmailDetail: detail },
      })
      .catch(() => {});

    return { status, detail };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Unexpected email error';
    await db.authDeviceLockout
      .update({
        where: { id: input.lockoutId },
        data: { lastEmailStatus: 'FAILED', lastEmailDetail: detail.slice(0, 480) },
      })
      .catch(() => {});
    console.error('[notifySecurityLockout] Non-fatal notification error:', err);
    return { status: 'FAILED', detail };
  }
}
