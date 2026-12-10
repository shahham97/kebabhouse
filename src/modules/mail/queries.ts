import 'server-only';
import { db } from '@/lib/db';
import { getMaskedMailSettings, type MaskedMailSettings } from '@/lib/secrets';
import { parseStoreFeatureConfig, type MailConfig } from '@/lib/store-config';
import type { OfferDesignConfig, ReplyTemplateDesign } from '@/lib/email/templates';
import { ensureDefaultMailTemplates, getPublicSiteUrlFromEnv } from './service';

export interface AdminMailMessageDto {
  id: string;
  threadId: string;
  direction: string;
  channel: string;
  fromEmail: string;
  fromName: string;
  toEmail: string;
  replyToEmail: string;
  subject: string;
  textBody: string;
  htmlBody: string | null;
  status: string;
  errorDetail: string | null;
  sentByStaffName: string | null;
  forwardedToAdmin: boolean;
  createdAt: string;
}

export interface AdminMailThreadDto {
  id: string;
  customerEmail: string;
  customerName: string;
  lastSubject: string;
  lastSnippet: string;
  status: string;
  unreadCount: number;
  messageCount: number;
  lastMessageAt: string;
  messages: AdminMailMessageDto[];
}

export interface AdminMailTemplateDto {
  id: string;
  kind: 'OFFER' | 'INQUIRY_REPLY';
  name: string;
  description: string;
  subject: string;
  previewText: string;
  designJson: OfferDesignConfig | ReplyTemplateDesign;
  isDefault: boolean;
  updatedAt: string;
}

export interface AdminSubscriberDto {
  id: string;
  email: string;
  name: string;
  phone: string;
  source: string;
  status: string;
  subscribedAt: string;
  unsubscribedAt: string | null;
}

export interface AdminCampaignDto {
  id: string;
  name: string;
  subject: string;
  fromEmail: string;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  status: string;
  sentByStaffName: string | null;
  sentAt: string;
  htmlSnapshot: string;
}

export interface AdminMailData {
  store: {
    id: string;
    name: string;
    phone: string;
    email: string;
    address: string;
    abn: string;
    timezone: string;
  };
  siteUrl: string;
  mailConfig: MailConfig;
  mailSecretsMasked: MaskedMailSettings;
  threads: AdminMailThreadDto[];
  offerTemplates: AdminMailTemplateDto[];
  replyTemplates: AdminMailTemplateDto[];
  subscribers: AdminSubscriberDto[];
  campaigns: AdminCampaignDto[];
  activeCoupons: Array<{ id: string; code: string; kind: string; value: number; minSpendCents: number }>;
}

const defaultTemplatesChecked = new Set<string>();

async function ensureDefaultTemplatesOnce(storeId: string): Promise<void> {
  if (defaultTemplatesChecked.has(storeId)) return;
  await ensureDefaultMailTemplates(storeId);
  defaultTemplatesChecked.add(storeId);
}

export async function getAdminMailData(storeId: string): Promise<AdminMailData> {
  await ensureDefaultTemplatesOnce(storeId);

  const [store, threads, templates, subscribers, campaigns, activeCoupons, mailSecretsMasked] =
    await Promise.all([
      db.store.findUniqueOrThrow({
        where: { id: storeId },
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          address: true,
          abn: true,
          timezone: true,
          brandingJson: true,
        },
      }),
      db.mailThread.findMany({
        where: { storeId },
        orderBy: { lastMessageAt: 'desc' },
        take: 100,
        include: {
          messages: {
            orderBy: { createdAt: 'asc' },
            take: 60,
          },
        },
      }),
      db.mailTemplate.findMany({
        where: { storeId, active: true },
        orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
      }),
      db.emailSubscriber.findMany({
        where: { storeId },
        orderBy: { createdAt: 'desc' },
      }),
      db.mailCampaign.findMany({
        where: { storeId },
        orderBy: { sentAt: 'desc' },
        take: 20,
      }),
      db.coupon.findMany({
        where: { storeId, active: true },
        orderBy: { createdAt: 'desc' },
        select: { id: true, code: true, kind: true, value: true, minSpendCents: true },
      }),
      getMaskedMailSettings(storeId),
    ]);

  const { mailConfig } = parseStoreFeatureConfig(store.brandingJson);

  const mappedTemplates: AdminMailTemplateDto[] = templates.map((t) => ({
    id: t.id,
    kind: t.kind === 'OFFER' ? 'OFFER' : 'INQUIRY_REPLY',
    name: t.name,
    description: t.description,
    subject: t.subject,
    previewText: t.previewText,
    designJson: t.designJson as unknown as OfferDesignConfig | ReplyTemplateDesign,
    isDefault: t.isDefault,
    updatedAt: t.updatedAt.toISOString(),
  }));

  return {
    store: {
      id: store.id,
      name: store.name,
      phone: store.phone,
      email: store.email,
      address: store.address,
      abn: store.abn,
      timezone: store.timezone,
    },
    siteUrl: getPublicSiteUrlFromEnv(),
    mailConfig,
    mailSecretsMasked,
    threads: threads.map((t) => ({
      id: t.id,
      customerEmail: t.customerEmail,
      customerName: t.customerName,
      lastSubject: t.lastSubject,
      lastSnippet: t.lastSnippet,
      status: t.status,
      unreadCount: t.unreadCount,
      messageCount: t.messageCount,
      lastMessageAt: t.lastMessageAt.toISOString(),
      messages: t.messages.map((m) => ({
        id: m.id,
        threadId: m.threadId,
        direction: m.direction,
        channel: m.channel,
        fromEmail: m.fromEmail,
        fromName: m.fromName,
        toEmail: m.toEmail,
        replyToEmail: m.replyToEmail,
        subject: m.subject,
        textBody: m.textBody,
        htmlBody: m.htmlBody,
        status: m.status,
        errorDetail: m.errorDetail,
        sentByStaffName: m.sentByStaffName,
        forwardedToAdmin: m.forwardedToAdmin,
        createdAt: m.createdAt.toISOString(),
      })),
    })),
    offerTemplates: mappedTemplates.filter((t) => t.kind === 'OFFER'),
    replyTemplates: mappedTemplates.filter((t) => t.kind === 'INQUIRY_REPLY'),
    subscribers: subscribers.map((s) => ({
      id: s.id,
      email: s.email,
      name: s.name,
      phone: s.phone,
      source: s.source,
      status: s.status,
      subscribedAt: s.subscribedAt.toISOString(),
      unsubscribedAt: s.unsubscribedAt?.toISOString() ?? null,
    })),
    campaigns: campaigns.map((c) => ({
      id: c.id,
      name: c.name,
      subject: c.subject,
      fromEmail: c.fromEmail,
      recipientCount: c.recipientCount,
      sentCount: c.sentCount,
      failedCount: c.failedCount,
      status: c.status,
      sentByStaffName: c.sentByStaffName,
      sentAt: c.sentAt.toISOString(),
      htmlSnapshot: c.htmlSnapshot,
    })),
    activeCoupons,
  };
}
