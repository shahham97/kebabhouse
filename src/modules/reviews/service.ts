import 'server-only';
import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { encryptSecret, decryptSecret, getResolvedMailSecrets } from '@/lib/secrets';
import { parseStoreFeatureConfig } from '@/lib/store-config';
import { sendResendEmail } from '@/lib/email/resend';
import { escapeHtml, resolveAssetUrl, resolvePublicSiteUrl } from '@/lib/email/templates';
import { getPublicSiteUrlFromEnv } from '@/modules/mail/service';
import { safeRevalidateTag, CACHE_TAGS } from '@/lib/cache';

export const REVIEW_DELAY_MS = 20 * 60 * 1000; // 20 minutes (within 15–30 min window)
export const REVIEW_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function hashReviewToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
}

export function generateReviewTokenPair(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  return { rawToken, tokenHash: hashReviewToken(rawToken) };
}

export function renderReviewRequestEmail(args: {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  customerName: string;
  orderNumber: string;
  reviewUrl: string;
  siteUrl?: string;
}): { subject: string; html: string; text: string } {
  const publicBase = resolvePublicSiteUrl(args.siteUrl);
  const logoUrl = resolveAssetUrl('/images/logo-transparent.png', args.siteUrl || publicBase);
  const greetingName = args.customerName.trim() || 'Valued Guest';
  const subject = `How was your ${args.storeName} order ${args.orderNumber}?`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F3ECE0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2E2622;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F3ECE0;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #E5DAC7;">
          <tr>
            <td style="background:#1D1815;padding:24px 28px;color:#FAF6EE;text-align:center;">
              <img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(args.storeName)}" width="96" style="display:inline-block;height:auto;margin-bottom:10px;border:0;" /><br />
              <span style="display:inline-block;background:#F4A62A;color:#1D1815;font-size:11px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;padding:5px 12px;border-radius:999px;">
                Order ${escapeHtml(args.orderNumber)} · Share Your Feedback
              </span>
              <h1 style="margin:12px 0 6px 0;font-size:24px;line-height:1.25;color:#FAF6EE;">
                How Was Your Meal, ${escapeHtml(greetingName)}?
              </h1>
              <p style="margin:0;font-size:14px;color:#E7DFD1;">
                We hope you enjoyed your fresh order from ${escapeHtml(args.storeName)}.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 30px;text-align:center;">
              <p style="margin:0 0 18px 0;font-size:15px;line-height:1.65;color:#3A312C;">
                Your feedback helps our kitchen keep every kebab, HSP, and stone-baked pide at its very best. It only takes 30 seconds to leave a rating and short review.
              </p>
              <div style="margin:24px 0;">
                <a href="${escapeHtml(args.reviewUrl)}" style="display:inline-block;background:#C8401E;color:#FAF6EE;text-decoration:none;font-size:15px;font-weight:700;padding:14px 28px;border-radius:999px;">
                  Leave Your Review &rarr;
                </a>
              </div>
              <p style="margin:16px 0 0 0;font-size:12px;color:#6B5E55;">
                This private, single-use link is unique to order <strong>${escapeHtml(args.orderNumber)}</strong> and expires in 7 days.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#FAF6EE;border-top:1px solid #E5DAC7;padding:16px 28px;text-align:center;font-size:12px;color:#6B5E55;">
              <strong style="color:#1D1815;">${escapeHtml(args.storeName)}</strong><br />
              ${escapeHtml(args.storeAddress)} &middot; ${escapeHtml(args.storePhone)}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `Hi ${greetingName},`,
    '',
    `Thank you for ordering from ${args.storeName} (Order ${args.orderNumber}).`,
    'We would love to hear how your meal was!',
    '',
    `Leave your review here (single-use link, expires in 7 days):`,
    args.reviewUrl,
    '',
    `${args.storeName} | ${args.storeAddress} | ${args.storePhone}`,
  ].join('\n');

  return { subject, html, text };
}

/**
 * Schedules a single-use, 7-day-expiring review invite 20 minutes after an order
 * reaches its final delivered/picked-up status. Idempotent per orderId.
 */
export async function scheduleReviewInviteForOrder(orderId: string): Promise<void> {
  try {
    const order = await db.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        storeId: true,
        number: true,
        customerEmail: true,
        customerName: true,
      },
    });
    if (!order) return;

    const cleanEmail = (order.customerEmail || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) return;

    const { rawToken, tokenHash } = generateReviewTokenPair();
    const now = Date.now();
    const scheduledFor = new Date(now + REVIEW_DELAY_MS);
    const expiresAt = new Date(now + REVIEW_DELAY_MS + REVIEW_EXPIRY_MS);
    const rawTokenEnc = encryptSecret(rawToken);

    try {
      await db.reviewInvite.create({
        data: {
          storeId: order.storeId,
          orderId: order.id,
          orderNumber: order.number,
          customerEmail: cleanEmail,
          customerName: order.customerName || '',
          tokenHash,
          rawTokenEnc,
          status: 'SCHEDULED',
          scheduledFor,
          expiresAt,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return; // Already scheduled for this order
      }
      throw err;
    }

    // On persistent Node.js server (Hostinger VPS), schedule an in-process timer
    // to dispatch right after the 20-minute delay; DB status guarantees idempotency.
    if (process.env.NODE_ENV !== 'test') {
      const timer = setTimeout(() => {
        void processDueReviewInvites(10).catch(() => {});
      }, REVIEW_DELAY_MS + 5000);
      if (typeof timer.unref === 'function') timer.unref();
    }
  } catch (err) {
    console.error('[review-invite] Non-fatal schedule error:', err);
  }
}

/**
 * Processes due scheduled review invites and dispatches branded emails via Resend.
 */
export async function processDueReviewInvites(limit = 25): Promise<{
  processed: number;
  sent: number;
  failed: number;
}> {
  const now = new Date();
  const due = await db.reviewInvite.findMany({
    where: {
      status: 'SCHEDULED',
      scheduledFor: { lte: now },
      expiresAt: { gt: now },
    },
    orderBy: { scheduledFor: 'asc' },
    take: limit,
    include: {
      store: {
        select: {
          id: true,
          name: true,
          address: true,
          phone: true,
          brandingJson: true,
        },
      },
    },
  });

  let sent = 0;
  let failed = 0;
  const siteUrl = getPublicSiteUrlFromEnv();
  const publicBase = resolvePublicSiteUrl(siteUrl);

  for (const invite of due) {
    // Atomically claim this invite so concurrent workers never double-send
    const claimed = await db.reviewInvite.updateMany({
      where: { id: invite.id, status: 'SCHEDULED' },
      data: { status: 'SENDING' },
    });
    if (claimed.count !== 1) continue;

    try {
      if (!invite.rawTokenEnc) {
        await db.reviewInvite.update({
          where: { id: invite.id },
          data: { status: 'FAILED', errorDetail: 'Missing encrypted review token' },
        });
        failed++;
        continue;
      }

      const rawToken = decryptSecret(invite.rawTokenEnc);
      const secrets = await getResolvedMailSecrets(invite.storeId);
      const { mailConfig } = parseStoreFeatureConfig(invite.store.brandingJson);

      if (!secrets.resendApiKey) {
        await db.reviewInvite.update({
          where: { id: invite.id },
          data: { status: 'FAILED', errorDetail: 'Email delivery service unavailable' },
        });
        failed++;
        continue;
      }

      const reviewUrl = `${publicBase}/review/${encodeURIComponent(rawToken)}`;
      const rendered = renderReviewRequestEmail({
        storeName: invite.store.name,
        storeAddress: invite.store.address,
        storePhone: invite.store.phone,
        customerName: invite.customerName,
        orderNumber: invite.orderNumber,
        reviewUrl,
        siteUrl,
      });

      const res = await sendResendEmail(secrets.resendApiKey, {
        from: `${invite.store.name} <${mailConfig.orderFromEmail}>`,
        to: invite.customerEmail,
        reply_to: mailConfig.supportEmail,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      });

      if (res.ok) {
        await db.reviewInvite.update({
          where: { id: invite.id },
          data: {
            status: 'SENT',
            sentAt: new Date(),
            rawTokenEnc: null, // Clear plaintext-recoverable token once emailed
            errorDetail: null,
          },
        });
        sent++;
      } else {
        await db.reviewInvite.update({
          where: { id: invite.id },
          data: {
            status: 'FAILED',
            errorDetail: res.error.slice(0, 480),
          },
        });
        failed++;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected send error';
      await db.reviewInvite
        .update({
          where: { id: invite.id },
          data: { status: 'FAILED', errorDetail: msg.slice(0, 480) },
        })
        .catch(() => {});
      failed++;
    }
  }

  return { processed: due.length, sent, failed };
}

export type ReviewTokenStatus =
  | {
      valid: true;
      inviteId: string;
      orderId: string;
      orderNumber: string;
      customerName: string;
      storeName: string;
      expiresAt: string;
    }
  | { valid: false; reason: 'invalid' | 'expired' | 'used' };

export async function validateReviewInviteToken(rawToken: string): Promise<ReviewTokenStatus> {
  const clean = (rawToken || '').trim();
  if (!clean || clean.length < 16) {
    return { valid: false, reason: 'invalid' };
  }

  const tokenHash = hashReviewToken(clean);
  const invite = await db.reviewInvite.findUnique({
    where: { tokenHash },
    include: {
      store: { select: { name: true } },
      order: { select: { review: { select: { id: true } } } },
    },
  });

  if (!invite) {
    return { valid: false, reason: 'invalid' };
  }
  if (invite.usedAt || invite.status === 'USED' || invite.order.review) {
    return { valid: false, reason: 'used' };
  }
  if (invite.expiresAt.getTime() <= Date.now() || invite.status === 'EXPIRED') {
    return { valid: false, reason: 'expired' };
  }

  return {
    valid: true,
    inviteId: invite.id,
    orderId: invite.orderId,
    orderNumber: invite.orderNumber,
    customerName: invite.customerName,
    storeName: invite.store.name,
    expiresAt: invite.expiresAt.toISOString(),
  };
}

export async function submitReviewWithToken(args: {
  token: string;
  rating: number;
  title?: string;
  comment: string;
  customerName?: string;
}): Promise<{ reviewId: string; orderNumber: string }> {
  const cleanToken = args.token.trim();
  const tokenHash = hashReviewToken(cleanToken);
  const now = new Date();

  const created = await db.$transaction(async (tx) => {
    const invite = await tx.reviewInvite.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        storeId: true,
        orderId: true,
        orderNumber: true,
        customerEmail: true,
        customerName: true,
        status: true,
        usedAt: true,
        expiresAt: true,
      },
    });

    if (!invite) {
      throw new Error('INVALID_TOKEN');
    }
    if (invite.usedAt || invite.status === 'USED') {
      throw new Error('ALREADY_USED');
    }
    if (invite.expiresAt.getTime() <= now.getTime() || invite.status === 'EXPIRED') {
      throw new Error('EXPIRED_TOKEN');
    }

    // Atomic single-use claim
    const claimed = await tx.reviewInvite.updateMany({
      where: {
        id: invite.id,
        usedAt: null,
        status: { not: 'USED' },
      },
      data: {
        status: 'USED',
        usedAt: now,
        rawTokenEnc: null,
      },
    });

    if (claimed.count !== 1) {
      throw new Error('ALREADY_USED');
    }

    const review = await tx.customerReview.create({
      data: {
        storeId: invite.storeId,
        orderId: invite.orderId,
        orderNumber: invite.orderNumber,
        customerEmail: invite.customerEmail,
        customerName: (args.customerName || invite.customerName || 'Verified Customer').trim(),
        rating: Math.max(1, Math.min(5, Math.round(args.rating))),
        title: (args.title || '').trim().slice(0, 200),
        comment: args.comment.trim().slice(0, 2000),
        status: 'PENDING',
      },
      select: { id: true, orderNumber: true },
    });

    return review;
  });

  safeRevalidateTag(CACHE_TAGS.cms);
  return { reviewId: created.id, orderNumber: created.orderNumber };
}
