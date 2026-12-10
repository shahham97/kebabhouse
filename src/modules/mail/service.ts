import 'server-only';
import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { getResolvedMailSecrets } from '@/lib/secrets';
import { parseStoreFeatureConfig } from '@/lib/store-config';
import {
  sendResendBatch,
  sendResendEmail,
  type ResendEmailPayload,
} from '@/lib/email/resend';
import {
  DEFAULT_OFFER_TEMPLATES,
  DEFAULT_PUBLIC_SITE_URL,
  DEFAULT_REPLY_TEMPLATES,
  renderInquiryReplyEmail,
  renderOfferEmail,
  renderSupportForwardEmail,
  resolvePublicSiteUrl,
  type OfferDesignConfig,
} from '@/lib/email/templates';

export function normalizeEmail(raw: string): string {
  return (raw || '').trim().toLowerCase();
}

function makeSnippet(text: string, maxLen = 240): string {
  const collapsed = (text || '').replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxLen) return collapsed;
  return `${collapsed.slice(0, maxLen - 1)}…`;
}

export function getPublicSiteUrlFromEnv(): string {
  return resolvePublicSiteUrl(
    process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || DEFAULT_PUBLIC_SITE_URL
  );
}

/**
 * Idempotently records or enriches an email subscriber without ever overriding an explicit UNSUBSCRIBED opt-out
 * unless `forceResubscribe` is true (e.g. explicit newsletter signup or admin re-enable).
 */
export async function ensureSubscriber(
  storeId: string,
  args: {
    email: string;
    name?: string;
    phone?: string;
    source: 'FOOTER' | 'CUSTOMER' | 'ORDER' | 'INQUIRY' | 'MANUAL';
    forceResubscribe?: boolean;
  }
) {
  const email = normalizeEmail(args.email);
  if (!email || !email.includes('@')) return null;

  const cleanName = (args.name || '').trim().slice(0, 120);
  const cleanPhone = (args.phone || '').trim().slice(0, 40);

  const existing = await db.emailSubscriber.findUnique({
    where: { storeId_email: { storeId, email } },
  });

  if (existing) {
    const updateData: Prisma.EmailSubscriberUpdateInput = {};
    if (!existing.name && cleanName) updateData.name = cleanName;
    if (!existing.phone && cleanPhone) updateData.phone = cleanPhone;
    if (args.forceResubscribe && existing.status !== 'SUBSCRIBED') {
      updateData.status = 'SUBSCRIBED';
      updateData.subscribedAt = new Date();
      updateData.unsubscribedAt = null;
    }
    if (Object.keys(updateData).length === 0) return existing;
    return db.emailSubscriber.update({
      where: { id: existing.id },
      data: updateData,
    });
  }

  try {
    return await db.emailSubscriber.create({
      data: {
        storeId,
        email,
        name: cleanName,
        phone: cleanPhone,
        source: args.source,
        status: 'SUBSCRIBED',
        unsubscribeToken: crypto.randomBytes(24).toString('hex'),
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return db.emailSubscriber.findUnique({
        where: { storeId_email: { storeId, email } },
      });
    }
    throw err;
  }
}

/**
 * Syncs all registered Customer rows, Order customerEmails, and Inquiry threads into EmailSubscriber.
 * Never overrides existing UNSUBSCRIBED statuses.
 */
export async function syncSubscribersFromStore(storeId: string): Promise<{
  added: number;
  total: number;
}> {
  const [customers, orders, threads, existing] = await Promise.all([
    db.customer.findMany({
      select: { email: true, name: true, phone: true },
    }),
    db.order.findMany({
      where: { storeId, customerEmail: { not: '' } },
      select: { customerEmail: true, customerName: true, customerPhone: true },
      orderBy: { createdAt: 'desc' },
    }),
    db.mailThread.findMany({
      where: { storeId },
      select: { customerEmail: true, customerName: true },
    }),
    db.emailSubscriber.findMany({
      where: { storeId },
      select: { email: true },
    }),
  ]);

  const seen = new Set(existing.map((e) => e.email.toLowerCase()));
  const toCreate: Prisma.EmailSubscriberCreateManyInput[] = [];

  const queueCandidate = (
    rawEmail: string,
    name: string,
    phone: string,
    source: 'CUSTOMER' | 'ORDER' | 'INQUIRY'
  ) => {
    const email = normalizeEmail(rawEmail);
    if (!email || !email.includes('@') || seen.has(email)) return;
    seen.add(email);
    toCreate.push({
      storeId,
      email,
      name: (name || '').trim().slice(0, 120),
      phone: (phone || '').trim().slice(0, 40),
      source,
      status: 'SUBSCRIBED',
      unsubscribeToken: crypto.randomBytes(24).toString('hex'),
    });
  };

  for (const c of customers) queueCandidate(c.email, c.name, c.phone, 'CUSTOMER');
  for (const o of orders) queueCandidate(o.customerEmail, o.customerName, o.customerPhone, 'ORDER');
  for (const t of threads) queueCandidate(t.customerEmail, t.customerName, '', 'INQUIRY');

  if (toCreate.length > 0) {
    await db.emailSubscriber.createMany({
      data: toCreate,
      skipDuplicates: true,
    });
  }

  const total = await db.emailSubscriber.count({ where: { storeId } });
  return { added: toCreate.length, total };
}

/**
 * Ensures each store has starter Offer and Inquiry Reply templates ready out-of-the-box.
 */
export async function ensureDefaultMailTemplates(storeId: string): Promise<void> {
  const [offerCount, replyCount] = await Promise.all([
    db.mailTemplate.count({ where: { storeId, kind: 'OFFER', active: true } }),
    db.mailTemplate.count({ where: { storeId, kind: 'INQUIRY_REPLY', active: true } }),
  ]);

  const rows: Prisma.MailTemplateCreateManyInput[] = [];
  if (offerCount === 0) {
    for (const tpl of DEFAULT_OFFER_TEMPLATES) {
      rows.push({
        storeId,
        kind: 'OFFER',
        name: tpl.name,
        description: tpl.description,
        subject: tpl.subject,
        previewText: tpl.previewText,
        designJson: tpl.design as unknown as Prisma.InputJsonValue,
        isDefault: tpl.isDefault,
        active: true,
      });
    }
  }
  if (replyCount === 0) {
    for (const tpl of DEFAULT_REPLY_TEMPLATES) {
      rows.push({
        storeId,
        kind: 'INQUIRY_REPLY',
        name: tpl.name,
        description: tpl.description,
        subject: tpl.subject,
        previewText: tpl.previewText,
        designJson: tpl.design as unknown as Prisma.InputJsonValue,
        isDefault: tpl.isDefault,
        active: true,
      });
    }
  }

  if (rows.length > 0) {
    await db.mailTemplate.createMany({ data: rows });
  }
}

export interface IngestInboundArgs {
  storeId: string;
  fromEmail: string;
  fromName?: string;
  toEmail?: string;
  subject?: string;
  textBody: string;
  htmlBody?: string | null;
  channel?: 'EMAIL' | 'CONTACT_FORM';
  resendEmailId?: string | null;
  messageIdHeader?: string | null;
  skipAdminForward?: boolean;
}

export type IngestInboundResult =
  | { ignored: true; reason: string }
  | { ignored: false; duplicate: boolean; threadId: string; messageId: string };

/**
 * Ingests an inbound customer email or contact form message, strictly grouping all messages
 * from the same customer email address into one continuous `MailThread`.
 */
export async function ingestInboundEmail(
  args: IngestInboundArgs
): Promise<IngestInboundResult> {
  const customerEmail = normalizeEmail(args.fromEmail);
  if (!customerEmail || !customerEmail.includes('@')) {
    return { ignored: true, reason: 'invalid-sender-email' };
  }

  if (args.resendEmailId) {
    const existingMsg = await db.mailMessage.findUnique({
      where: { resendEmailId: args.resendEmailId },
      select: { id: true, threadId: true },
    });
    if (existingMsg) {
      return {
        ignored: false,
        duplicate: true,
        threadId: existingMsg.threadId,
        messageId: existingMsg.id,
      };
    }
  }

  const store = await db.store.findUniqueOrThrow({
    where: { id: args.storeId },
    select: { id: true, name: true, brandingJson: true },
  });
  const featureConfig = parseStoreFeatureConfig(store.brandingJson);
  const { mailConfig } = featureConfig;

  // Prevent email auto-responder loops from our own sending aliases
  const ownAliases = new Set([
    mailConfig.orderFromEmail.toLowerCase(),
    mailConfig.supportEmail.toLowerCase(),
    mailConfig.teamFromEmail.toLowerCase(),
    mailConfig.infoFromEmail.toLowerCase(),
  ]);
  if (ownAliases.has(customerEmail)) {
    return { ignored: true, reason: 'own-alias-loop' };
  }

  const cleanName = (args.fromName || '').trim().slice(0, 120);
  const cleanSubject = (args.subject || '').trim().slice(0, 500) || 'Customer Inquiry';
  const cleanText = (args.textBody || '').trim() || '(No message body)';
  const toEmail = normalizeEmail(args.toEmail || mailConfig.supportEmail) || mailConfig.supportEmail;
  const channel = args.channel ?? 'EMAIL';
  const snippet = makeSnippet(cleanText);
  const now = new Date();

  const { thread, message } = await db.$transaction(async (tx) => {
    const existingThread = await tx.mailThread.findUnique({
      where: { storeId_customerEmail: { storeId: store.id, customerEmail } },
    });

    const upsertedThread = existingThread
      ? await tx.mailThread.update({
          where: { id: existingThread.id },
          data: {
            customerName: existingThread.customerName || cleanName,
            lastSubject: cleanSubject,
            lastSnippet: snippet,
            status: 'OPEN',
            unreadCount: { increment: 1 },
            messageCount: { increment: 1 },
            lastMessageAt: now,
          },
        })
      : await tx.mailThread.create({
          data: {
            storeId: store.id,
            customerEmail,
            customerName: cleanName,
            lastSubject: cleanSubject,
            lastSnippet: snippet,
            status: 'OPEN',
            unreadCount: 1,
            messageCount: 1,
            lastMessageAt: now,
          },
        });

    const createdMessage = await tx.mailMessage.create({
      data: {
        threadId: upsertedThread.id,
        storeId: store.id,
        direction: 'INBOUND',
        channel,
        fromEmail: customerEmail,
        fromName: cleanName,
        toEmail,
        replyToEmail: customerEmail,
        subject: cleanSubject,
        textBody: cleanText,
        htmlBody: args.htmlBody ?? null,
        resendEmailId: args.resendEmailId ?? null,
        messageIdHeader: args.messageIdHeader ?? null,
        status: 'RECEIVED',
        forwardedToAdmin: false,
      },
    });

    return { thread: upsertedThread, message: createdMessage };
  });

  // Add customer to subscriber list silently (respecting any prior UNSUBSCRIBED opt-out)
  try {
    await ensureSubscriber(store.id, {
      email: customerEmail,
      name: cleanName,
      source: 'INQUIRY',
    });
  } catch {
    // Non-fatal
  }

  // Forward a copy to the configured admin Gmail (outside transaction)
  if (
    !args.skipAdminForward &&
    mailConfig.forwardSupportToAdminGmail &&
    mailConfig.adminNotificationEmail &&
    customerEmail !== mailConfig.adminNotificationEmail.toLowerCase()
  ) {
    const secrets = await getResolvedMailSecrets(store.id);
    if (secrets.resendApiKey) {
      const siteUrl = getPublicSiteUrlFromEnv();
      const rendered = renderSupportForwardEmail({
        fromEmail: customerEmail,
        fromName: cleanName,
        subject: cleanSubject,
        textBody: cleanText,
        channel,
        adminMailUrl: `${siteUrl}/admin/mail?thread=${encodeURIComponent(thread.id)}`,
        storeName: store.name,
      });
      const fwdRes = await sendResendEmail(secrets.resendApiKey, {
        from: `${store.name} Support <${mailConfig.supportEmail}>`,
        to: mailConfig.adminNotificationEmail,
        reply_to: customerEmail,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      });
      if (fwdRes.ok) {
        await db.mailMessage
          .update({
            where: { id: message.id },
            data: { forwardedToAdmin: true },
          })
          .catch(() => {});
      }
    }
  }

  return {
    ignored: false,
    duplicate: false,
    threadId: thread.id,
    messageId: message.id,
  };
}

export interface SendThreadReplyArgs {
  storeId: string;
  threadId: string;
  subject: string;
  bodyText: string;
  templateId?: string | null;
  calloutTitle?: string;
  calloutText?: string;
  signOff?: string;
  showLogo?: boolean;
  staffId: string;
  staffName: string;
}

export async function sendThreadReply(args: SendThreadReplyArgs) {
  const [store, thread, latestInbound] = await Promise.all([
    db.store.findUniqueOrThrow({
      where: { id: args.storeId },
      select: { id: true, name: true, phone: true, email: true, address: true, abn: true, timezone: true, brandingJson: true },
    }),
    db.mailThread.findUnique({
      where: { id: args.threadId },
    }),
    db.mailMessage.findFirst({
      where: { threadId: args.threadId, direction: 'INBOUND', messageIdHeader: { not: null } },
      orderBy: { createdAt: 'desc' },
      select: { messageIdHeader: true },
    }),
  ]);

  if (!thread || thread.storeId !== args.storeId) {
    throw new NotFoundError('Conversation thread not found');
  }

  const cleanSubject = args.subject.trim() || `Re: ${thread.lastSubject}`;
  const cleanBody = args.bodyText.trim();
  if (!cleanBody) {
    throw new ValidationError('Reply message cannot be empty');
  }

  const { mailConfig } = parseStoreFeatureConfig(store.brandingJson);
  const secrets = await getResolvedMailSecrets(store.id);
  const siteUrl = getPublicSiteUrlFromEnv();

  const rendered = renderInquiryReplyEmail({
    subject: cleanSubject,
    bodyText: cleanBody,
    customerName: thread.customerName || 'Valued Guest',
    store,
    siteUrl,
    calloutTitle: args.calloutTitle,
    calloutText: args.calloutText,
    signOff: args.signOff,
    showLogo: args.showLogo ?? true,
  });

  const headers: Record<string, string> = {};
  if (latestInbound?.messageIdHeader) {
    headers['In-Reply-To'] = latestInbound.messageIdHeader;
    headers['References'] = latestInbound.messageIdHeader;
  }

  let status: 'SENT' | 'SKIPPED' | 'FAILED' = 'SKIPPED';
  let resendEmailId: string | null = null;
  let errorDetail: string | null = null;

  if (!secrets.resendApiKey) {
    status = 'SKIPPED';
    errorDetail = 'RESEND_API_KEY not configured — saved reply in conversation history';
  } else {
    const sendRes = await sendResendEmail(secrets.resendApiKey, {
      from: `${store.name} Team <${mailConfig.teamFromEmail}>`,
      to: thread.customerEmail,
      reply_to: mailConfig.supportEmail,
      subject: cleanSubject,
      html: rendered.html,
      text: rendered.text,
      headers: Object.keys(headers).length > 0 ? headers : undefined,
    });
    if (sendRes.ok) {
      status = 'SENT';
      resendEmailId = sendRes.id || null;
    } else {
      status = 'FAILED';
      errorDetail = sendRes.error.slice(0, 900);
    }
  }

  const now = new Date();
  const snippet = makeSnippet(cleanBody);

  const message = await db.$transaction(async (tx) => {
    const msg = await tx.mailMessage.create({
      data: {
        threadId: thread.id,
        storeId: store.id,
        direction: 'OUTBOUND',
        channel: 'EMAIL',
        fromEmail: mailConfig.teamFromEmail,
        fromName: `${store.name} Team`,
        toEmail: thread.customerEmail,
        replyToEmail: mailConfig.supportEmail,
        subject: cleanSubject,
        textBody: cleanBody,
        htmlBody: rendered.html,
        resendEmailId,
        templateId: args.templateId || null,
        sentByStaffId: args.staffId,
        sentByStaffName: args.staffName,
        status,
        errorDetail,
      },
    });

    await tx.mailThread.update({
      where: { id: thread.id },
      data: {
        lastSubject: cleanSubject,
        lastSnippet: snippet,
        unreadCount: 0,
        messageCount: { increment: 1 },
        lastMessageAt: now,
      },
    });

    return msg;
  });

  return {
    message,
    status,
    errorDetail,
  };
}

export async function startOutboundThread(args: {
  storeId: string;
  customerEmail: string;
  customerName?: string;
  subject: string;
  bodyText: string;
  templateId?: string | null;
  calloutTitle?: string;
  calloutText?: string;
  signOff?: string;
  showLogo?: boolean;
  staffId: string;
  staffName: string;
}) {
  const email = normalizeEmail(args.customerEmail);
  if (!email || !email.includes('@')) {
    throw new ValidationError('Enter a valid recipient email address');
  }

  const cleanName = (args.customerName || '').trim().slice(0, 120);
  const existing = await db.mailThread.findUnique({
    where: { storeId_customerEmail: { storeId: args.storeId, customerEmail: email } },
  });

  const thread =
    existing ??
    (await db.mailThread.create({
      data: {
        storeId: args.storeId,
        customerEmail: email,
        customerName: cleanName,
        lastSubject: args.subject.trim() || 'Message from Star Kebab House',
        lastSnippet: '',
        status: 'OPEN',
        unreadCount: 0,
        messageCount: 0,
      },
    }));

  await ensureSubscriber(args.storeId, {
    email,
    name: cleanName,
    source: 'INQUIRY',
  });

  return sendThreadReply({
    storeId: args.storeId,
    threadId: thread.id,
    subject: args.subject,
    bodyText: args.bodyText,
    templateId: args.templateId,
    calloutTitle: args.calloutTitle,
    calloutText: args.calloutText,
    signOff: args.signOff,
    showLogo: args.showLogo,
    staffId: args.staffId,
    staffName: args.staffName,
  });
}

export async function sendOfferCampaign(args: {
  storeId: string;
  name: string;
  subject: string;
  design: OfferDesignConfig;
  recipientIds?: string[];
  selectAll?: boolean;
  templateId?: string | null;
  staffId: string;
  staffName: string;
}) {
  const store = await db.store.findUniqueOrThrow({
    where: { id: args.storeId },
    select: { id: true, name: true, phone: true, email: true, address: true, abn: true, timezone: true, brandingJson: true },
  });

  const whereSubscribers: Prisma.EmailSubscriberWhereInput = {
    storeId: store.id,
    status: 'SUBSCRIBED',
  };
  if (!args.selectAll) {
    const ids = (args.recipientIds ?? []).filter(Boolean);
    if (ids.length === 0) {
      throw new ValidationError('Select at least one subscriber or choose "Select All"');
    }
    whereSubscribers.id = { in: ids };
  }

  const targets = await db.emailSubscriber.findMany({
    where: whereSubscribers,
    orderBy: { createdAt: 'desc' },
  });

  if (targets.length === 0) {
    throw new ValidationError('No active subscribed recipients matched your selection');
  }

  const { mailConfig } = parseStoreFeatureConfig(store.brandingJson);
  const secrets = await getResolvedMailSecrets(store.id);
  const siteUrl = getPublicSiteUrlFromEnv();

  const previewRender = renderOfferEmail({
    design: args.design,
    store,
    siteUrl,
  });

  const campaign = await db.mailCampaign.create({
    data: {
      storeId: store.id,
      templateId: args.templateId || null,
      name: args.name.trim() || args.design.headline,
      subject: args.subject.trim(),
      fromEmail: mailConfig.infoFromEmail,
      designJson: args.design as unknown as Prisma.InputJsonValue,
      htmlSnapshot: previewRender.html,
      recipientCount: targets.length,
      status: 'SENDING',
      sentByStaffId: args.staffId,
      sentByStaffName: args.staffName,
    },
  });

  if (!secrets.resendApiKey) {
    await db.mailCampaignRecipient.createMany({
      data: targets.map((t) => ({
        campaignId: campaign.id,
        email: t.email,
        name: t.name,
        status: 'SKIPPED',
        errorDetail: 'RESEND_API_KEY not configured (saved as dry-run preview)',
      })),
    });

    const updated = await db.mailCampaign.update({
      where: { id: campaign.id },
      data: {
        status: 'DRY_RUN',
        sentCount: 0,
        failedCount: 0,
      },
    });

    return {
      campaign: updated,
      dryRun: true,
      recipientCount: targets.length,
    };
  }

  const payloads: ResendEmailPayload[] = targets.map((sub) => {
    const unsubUrl = `${siteUrl}/api/mail/unsubscribe?token=${encodeURIComponent(sub.unsubscribeToken)}`;
    const rendered = renderOfferEmail({
      design: args.design,
      store,
      siteUrl,
      unsubscribeUrl: unsubUrl,
      recipientName: sub.name,
    });
    return {
      from: `${store.name} <${mailConfig.infoFromEmail}>`,
      to: sub.email,
      reply_to: mailConfig.supportEmail,
      subject: args.subject.trim(),
      html: rendered.html,
      text: rendered.text,
      headers: {
        'List-Unsubscribe': `<${unsubUrl}>`,
      },
    };
  });

  const batchResults = await sendResendBatch(secrets.resendApiKey, payloads);
  let sentCount = 0;
  let failedCount = 0;

  const recipientRows: Prisma.MailCampaignRecipientCreateManyInput[] = targets.map((sub, idx) => {
    const res = batchResults[idx];
    if (res?.ok) {
      sentCount += 1;
      return {
        campaignId: campaign.id,
        email: sub.email,
        name: sub.name,
        status: 'SENT',
        resendEmailId: res.id || null,
      };
    }
    failedCount += 1;
    return {
      campaignId: campaign.id,
      email: sub.email,
      name: sub.name,
      status: 'FAILED',
      errorDetail: (res?.error || 'Failed to send').slice(0, 480),
    };
  });

  await db.mailCampaignRecipient.createMany({ data: recipientRows });

  const finalStatus =
    sentCount === targets.length
      ? 'SENT'
      : sentCount > 0
        ? 'PARTIAL'
        : 'FAILED';

  const updated = await db.mailCampaign.update({
    where: { id: campaign.id },
    data: {
      status: finalStatus,
      sentCount,
      failedCount,
    },
  });

  return {
    campaign: updated,
    dryRun: false,
    recipientCount: targets.length,
  };
}
