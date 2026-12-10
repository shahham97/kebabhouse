'use server';

import { revalidatePath } from 'next/cache';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { defineAction } from '@/lib/action';
import { verifySecret, type StaffActor } from '@/lib/auth';
import { CACHE_TAGS, safeRevalidateTag } from '@/lib/cache';
import { ForbiddenError, UnauthorizedError } from '@/lib/errors';
import {
  deleteMailSecret,
  getResolvedMailSecrets,
  MAIL_SECRET_KEYS,
  upsertMailSecret,
} from '@/lib/secrets';
import { mergeStoreFeatureConfig, parseStoreFeatureConfig } from '@/lib/store-config';
import { sendResendEmail } from '@/lib/email/resend';
import {
  ensureSubscriber,
  ingestInboundEmail,
  sendOfferCampaign,
  sendThreadReply,
  startOutboundThread,
  syncSubscribersFromStore,
} from './service';

function requireStaffActor(actor: { type: string }): StaffActor {
  if (actor.type !== 'staff') {
    throw new ForbiddenError('Staff session required');
  }
  return actor as StaffActor;
}

const offerDesignSchema = z.object({
  badgeText: z.string().trim().max(80).default('SPECIAL OFFER'),
  headline: z.string().trim().min(1, 'Headline is required').max(180),
  subheadline: z.string().trim().max(260).default(''),
  body: z.string().trim().min(1, 'Offer body is required').max(5000),
  couponCode: z.string().trim().max(40).default(''),
  couponNote: z.string().trim().max(180).default(''),
  ctaLabel: z.string().trim().max(80).default('Order Online Now'),
  ctaHref: z.string().trim().max(300).default('/menu'),
  heroImageUrl: z.string().trim().max(300).default('/images/hero-grill.jpg'),
  theme: z.enum(['charcoal', 'cream', 'ember']).default('charcoal'),
  showLogo: z.boolean().default(true),
  footerNote: z.string().trim().max(400).default(''),
});

const replyDesignSchema = z.object({
  greeting: z.string().trim().max(160).default('Hi {{customerName}},'),
  body: z.string().trim().min(1, 'Body is required').max(6000),
  calloutTitle: z.string().trim().max(160).default(''),
  calloutText: z.string().trim().max(500).default(''),
  signOff: z.string().trim().max(240).default('Warm regards,\nStar Kebab House Team'),
  showLogo: z.boolean().default(true),
});

export const replyToMailThreadAction = defineAction({
  name: 'admin.mail.replyThread',
  permission: 'mail.manage',
  schema: z.object({
    threadId: z.string().min(1),
    subject: z.string().trim().min(1, 'Subject is required').max(300),
    bodyText: z.string().trim().min(1, 'Reply message cannot be empty').max(10000),
    templateId: z.string().optional().nullable(),
    calloutTitle: z.string().trim().max(160).optional().default(''),
    calloutText: z.string().trim().max(500).optional().default(''),
    signOff: z.string().trim().max(240).optional().default(''),
    showLogo: z.boolean().optional().default(true),
  }),
  handler: async (input, { actor }) => {
    const staff = requireStaffActor(actor);
    const result = await sendThreadReply({
      storeId: staff.storeId,
      threadId: input.threadId,
      subject: input.subject,
      bodyText: input.bodyText,
      templateId: input.templateId,
      calloutTitle: input.calloutTitle,
      calloutText: input.calloutText,
      signOff: input.signOff,
      showLogo: input.showLogo,
      staffId: staff.id,
      staffName: staff.name,
    });
    revalidatePath('/admin/mail');
    return {
      messageId: result.message.id,
      status: result.status,
      errorDetail: result.errorDetail,
    };
  },
});

export const startMailThreadAction = defineAction({
  name: 'admin.mail.startThread',
  permission: 'mail.manage',
  schema: z.object({
    customerEmail: z.string().trim().email('Enter a valid customer email'),
    customerName: z.string().trim().max(120).optional().default(''),
    subject: z.string().trim().min(1, 'Subject is required').max(300),
    bodyText: z.string().trim().min(1, 'Message cannot be empty').max(10000),
    templateId: z.string().optional().nullable(),
    calloutTitle: z.string().trim().max(160).optional().default(''),
    calloutText: z.string().trim().max(500).optional().default(''),
    signOff: z.string().trim().max(240).optional().default(''),
    showLogo: z.boolean().optional().default(true),
  }),
  handler: async (input, { actor }) => {
    const staff = requireStaffActor(actor);
    const result = await startOutboundThread({
      storeId: staff.storeId,
      customerEmail: input.customerEmail,
      customerName: input.customerName,
      subject: input.subject,
      bodyText: input.bodyText,
      templateId: input.templateId,
      calloutTitle: input.calloutTitle,
      calloutText: input.calloutText,
      signOff: input.signOff,
      showLogo: input.showLogo,
      staffId: staff.id,
      staffName: staff.name,
    });
    revalidatePath('/admin/mail');
    return {
      threadId: result.message.threadId,
      messageId: result.message.id,
      status: result.status,
      errorDetail: result.errorDetail,
    };
  },
});

export const updateMailThreadStatusAction = defineAction({
  name: 'admin.mail.updateThreadStatus',
  permission: 'mail.manage',
  schema: z.object({
    threadId: z.string().min(1),
    status: z.enum(['OPEN', 'RESOLVED']),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    await db.mailThread.updateMany({
      where: { id: input.threadId, storeId: staff.storeId },
      data: {
        status: input.status,
        unreadCount: 0,
      },
    });
    revalidatePath('/admin/mail');
    return { id: input.threadId, status: input.status };
  },
});

export const markThreadReadAction = defineAction({
  name: 'admin.mail.markThreadRead',
  permission: 'mail.manage',
  audit: false,
  schema: z.object({
    threadId: z.string().min(1),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    await db.mailThread.updateMany({
      where: { id: input.threadId, storeId: staff.storeId },
      data: { unreadCount: 0 },
    });
    revalidatePath('/admin/mail');
    return { id: input.threadId, read: true };
  },
});

export const simulateInboundInquiryAction = defineAction({
  name: 'admin.mail.simulateInbound',
  permission: 'mail.manage',
  schema: z.object({
    fromEmail: z.string().trim().email('Enter a valid sender email'),
    fromName: z.string().trim().max(120).optional().default('Test Customer'),
    subject: z.string().trim().min(1).max(300),
    textBody: z.string().trim().min(1).max(5000),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const store = await db.store.findUniqueOrThrow({
      where: { id: staff.storeId },
      select: { brandingJson: true },
    });
    const { mailConfig } = parseStoreFeatureConfig(store.brandingJson);

    const res = await ingestInboundEmail({
      storeId: staff.storeId,
      fromEmail: input.fromEmail,
      fromName: input.fromName,
      toEmail: mailConfig.supportEmail,
      subject: input.subject,
      textBody: input.textBody,
      channel: 'EMAIL',
      skipAdminForward: true,
    });
    revalidatePath('/admin/mail');
    return res;
  },
});

export const saveMailTemplateAction = defineAction({
  name: 'admin.mail.saveTemplate',
  permission: 'mail.manage',
  schema: z.object({
    id: z.string().optional(),
    kind: z.enum(['OFFER', 'INQUIRY_REPLY']),
    name: z.string().trim().min(2, 'Template name is required').max(120),
    description: z.string().trim().max(300).optional().default(''),
    subject: z.string().trim().min(1, 'Subject is required').max(300),
    previewText: z.string().trim().max(300).optional().default(''),
    designJson: z.union([offerDesignSchema, replyDesignSchema]),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    const parsedDesign =
      input.kind === 'OFFER'
        ? offerDesignSchema.parse(input.designJson)
        : replyDesignSchema.parse(input.designJson);

    if (input.id) {
      const existing = await db.mailTemplate.findFirst({
        where: { id: input.id, storeId: staff.storeId },
      });
      if (!existing) throw new ForbiddenError('Template not found');

      const updated = await db.mailTemplate.update({
        where: { id: existing.id },
        data: {
          name: input.name,
          description: input.description,
          subject: input.subject,
          previewText: input.previewText,
          designJson: parsedDesign as unknown as Prisma.InputJsonValue,
        },
      });
      revalidatePath('/admin/mail');
      return { id: updated.id, name: updated.name };
    }

    const created = await db.mailTemplate.create({
      data: {
        storeId: staff.storeId,
        kind: input.kind,
        name: input.name,
        description: input.description,
        subject: input.subject,
        previewText: input.previewText,
        designJson: parsedDesign as unknown as Prisma.InputJsonValue,
        isDefault: false,
        active: true,
      },
    });
    revalidatePath('/admin/mail');
    return { id: created.id, name: created.name };
  },
});

export const archiveMailTemplateAction = defineAction({
  name: 'admin.mail.archiveTemplate',
  permission: 'mail.manage',
  schema: z.object({
    id: z.string().min(1),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    await db.mailTemplate.updateMany({
      where: { id: input.id, storeId: staff.storeId },
      data: { active: false },
    });
    revalidatePath('/admin/mail');
    return { id: input.id, active: false };
  },
});

export const sendOfferCampaignAction = defineAction({
  name: 'admin.mail.sendCampaign',
  permission: 'mail.manage',
  schema: z.object({
    name: z.string().trim().min(2, 'Campaign name is required').max(140),
    subject: z.string().trim().min(2, 'Email subject is required').max(300),
    design: offerDesignSchema,
    selectAll: z.boolean().default(false),
    recipientIds: z.array(z.string()).default([]),
    templateId: z.string().optional().nullable(),
  }),
  handler: async (input, { actor }) => {
    const staff = requireStaffActor(actor);
    const result = await sendOfferCampaign({
      storeId: staff.storeId,
      name: input.name,
      subject: input.subject,
      design: input.design,
      selectAll: input.selectAll,
      recipientIds: input.recipientIds,
      templateId: input.templateId,
      staffId: staff.id,
      staffName: staff.name,
    });
    revalidatePath('/admin/mail');
    return {
      campaignId: result.campaign.id,
      status: result.campaign.status,
      recipientCount: result.recipientCount,
      sentCount: result.campaign.sentCount,
      failedCount: result.campaign.failedCount,
      dryRun: result.dryRun,
    };
  },
});

export const addSubscriberAction = defineAction({
  name: 'admin.mail.addSubscriber',
  permission: 'mail.manage',
  schema: z.object({
    email: z.string().trim().email('Enter a valid email address'),
    name: z.string().trim().max(120).optional().default(''),
    phone: z.string().trim().max(40).optional().default(''),
  }),
  handler: async (input, { actor }) => {
    const staff = requireStaffActor(actor);
    const sub = await ensureSubscriber(staff.storeId, {
      email: input.email,
      name: input.name,
      phone: input.phone,
      source: 'MANUAL',
      forceResubscribe: true,
    });
    revalidatePath('/admin/mail');
    return { id: sub?.id ?? '', email: input.email.toLowerCase() };
  },
});

export const toggleSubscriberStatusAction = defineAction({
  name: 'admin.mail.toggleSubscriber',
  permission: 'mail.manage',
  schema: z.object({
    id: z.string().min(1),
    status: z.enum(['SUBSCRIBED', 'UNSUBSCRIBED']),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    await db.emailSubscriber.updateMany({
      where: { id: input.id, storeId: staff.storeId },
      data: {
        status: input.status,
        ...(input.status === 'SUBSCRIBED'
          ? { subscribedAt: new Date(), unsubscribedAt: null }
          : { unsubscribedAt: new Date() }),
      },
    });
    revalidatePath('/admin/mail');
    return { id: input.id, status: input.status };
  },
});

export const syncSubscribersAction = defineAction({
  name: 'admin.mail.syncSubscribers',
  permission: 'mail.manage',
  schema: z.object({}).optional(),
  handler: async (_input, { actor }) => {
    const staff = requireStaffActor(actor);
    const result = await syncSubscribersFromStore(staff.storeId);
    revalidatePath('/admin/mail');
    return result;
  },
});

export const saveMailSettingsAction = defineAction({
  name: 'admin.mail.saveSettings',
  permission: 'mail.manage',
  schema: z.object({
    domain: z.string().trim().min(3).max(160),
    orderFromEmail: z.string().trim().email('Enter a valid order@ alias'),
    supportEmail: z.string().trim().email('Enter a valid support@ alias'),
    teamFromEmail: z.string().trim().email('Enter a valid team@ alias'),
    infoFromEmail: z.string().trim().email('Enter a valid info@ alias'),
    adminNotificationEmail: z.string().trim().email('Enter a valid admin notification email'),
    sendCustomerOrderEmails: z.boolean(),
    sendAdminOrderEmails: z.boolean(),
    forwardSupportToAdminGmail: z.boolean(),
    resendApiKey: z.string().trim().optional().default(''),
    resendWebhookSecret: z.string().trim().optional().default(''),
    clearResendApiKey: z.boolean().optional().default(false),
    clearResendWebhookSecret: z.boolean().optional().default(false),
    adminPassword: z.string().optional().default(''),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    const touchingSecrets =
      Boolean(input.resendApiKey) ||
      Boolean(input.resendWebhookSecret) ||
      input.clearResendApiKey ||
      input.clearResendWebhookSecret;

    if (touchingSecrets) {
      if (!input.adminPassword.trim()) {
        throw new UnauthorizedError(
          'Enter your Admin password to update or clear Resend API secrets.'
        );
      }
      const user = await db.staffUser.findUniqueOrThrow({
        where: { id: staff.id },
        select: { passwordHash: true, active: true },
      });
      if (!user.active || !(await verifySecret(input.adminPassword, user.passwordHash))) {
        throw new UnauthorizedError('Invalid Admin password — mail secrets were not updated.');
      }

      if (input.clearResendApiKey) {
        await deleteMailSecret(staff.storeId, MAIL_SECRET_KEYS.RESEND_API_KEY);
      } else if (input.resendApiKey) {
        await upsertMailSecret(staff.storeId, MAIL_SECRET_KEYS.RESEND_API_KEY, input.resendApiKey);
      }

      if (input.clearResendWebhookSecret) {
        await deleteMailSecret(staff.storeId, MAIL_SECRET_KEYS.RESEND_WEBHOOK_SECRET);
      } else if (input.resendWebhookSecret) {
        await upsertMailSecret(
          staff.storeId,
          MAIL_SECRET_KEYS.RESEND_WEBHOOK_SECRET,
          input.resendWebhookSecret
        );
      }
    }

    const store = await db.store.findUniqueOrThrow({
      where: { id: staff.storeId },
      select: { brandingJson: true },
    });

    const nextBranding = mergeStoreFeatureConfig(store.brandingJson, {
      mailConfig: {
        domain: input.domain.toLowerCase(),
        orderFromEmail: input.orderFromEmail.toLowerCase(),
        supportEmail: input.supportEmail.toLowerCase(),
        teamFromEmail: input.teamFromEmail.toLowerCase(),
        infoFromEmail: input.infoFromEmail.toLowerCase(),
        adminNotificationEmail: input.adminNotificationEmail.toLowerCase(),
        sendCustomerOrderEmails: input.sendCustomerOrderEmails,
        sendAdminOrderEmails: input.sendAdminOrderEmails,
        forwardSupportToAdminGmail: input.forwardSupportToAdminGmail,
      },
    });

    await db.store.update({
      where: { id: staff.storeId },
      data: {
        brandingJson: nextBranding as unknown as Prisma.InputJsonValue,
      },
    });

    safeRevalidateTag(CACHE_TAGS.settings);
    safeRevalidateTag(CACHE_TAGS.cms);
    revalidatePath('/admin/mail');
    revalidatePath('/contact');

    return { saved: true, domain: input.domain.toLowerCase() };
  },
});

export const sendTestEmailAction = defineAction({
  name: 'admin.mail.sendTestEmail',
  permission: 'mail.manage',
  schema: z.object({
    alias: z.enum(['order', 'support', 'team', 'info']),
    toEmail: z.string().trim().email('Enter a valid destination email'),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const store = await db.store.findUniqueOrThrow({
      where: { id: staff.storeId },
      select: { name: true, brandingJson: true },
    });
    const { mailConfig } = parseStoreFeatureConfig(store.brandingJson);
    const secrets = await getResolvedMailSecrets(staff.storeId);

    if (!secrets.resendApiKey) {
      throw new ForbiddenError(
        'RESEND_API_KEY is not configured yet. Save your Resend API key above first.'
      );
    }

    const fromAddress =
      input.alias === 'order'
        ? mailConfig.orderFromEmail
        : input.alias === 'support'
          ? mailConfig.supportEmail
          : input.alias === 'team'
            ? mailConfig.teamFromEmail
            : mailConfig.infoFromEmail;

    const res = await sendResendEmail(secrets.resendApiKey, {
      from: `${store.name} <${fromAddress}>`,
      to: input.toEmail,
      reply_to: mailConfig.supportEmail,
      subject: `[Test] ${store.name} Email Alias Verification (${fromAddress})`,
      html: `<div style="font-family:sans-serif;padding:24px;background:#FAF6EE;color:#1D1815;border-radius:12px;">
        <h2 style="margin:0 0 8px 0;color:#C8401E;">${store.name} — Alias Test Successful</h2>
        <p style="margin:0 0 12px 0;">This test email was sent from <strong>${fromAddress}</strong> via Resend.</p>
        <p style="margin:0;font-size:13px;color:#6B5E55;">Replies go to ${mailConfig.supportEmail} and appear in your Admin Portal Mail Center.</p>
      </div>`,
      text: `${store.name} Alias Test Successful.\nSent from: ${fromAddress}\nReply-To: ${mailConfig.supportEmail}`,
    });

    if (!res.ok) {
      throw new ForbiddenError(`Resend delivery error: ${res.error}`);
    }

    return { ok: true, id: res.id, from: fromAddress, to: input.toEmail };
  },
});
