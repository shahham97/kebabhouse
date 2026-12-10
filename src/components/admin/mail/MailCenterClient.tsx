'use client';

import React, { useMemo, useState } from 'react';
import {
  Inbox,
  Sparkles,
  Users,
  FileText,
  Settings,
  CheckCircle2,
  AlertCircle,
  Mail,
} from 'lucide-react';
import type { AdminMailData } from '@/modules/mail/queries';
import { AdminSubTabs, useAdminTab, type AdminSubTabItem } from '../AdminSubTabs';
import { InquiriesTab } from './InquiriesTab';
import { OffersDesignerTab } from './OffersDesignerTab';
import { SubscribersTab } from './SubscribersTab';
import { TemplatesTab } from './TemplatesTab';
import { MailSettingsTab } from './MailSettingsTab';

const MAIL_TAB_KEYS = ['inquiries', 'offers', 'subscribers', 'templates', 'settings'] as const;
type MailTabKey = (typeof MAIL_TAB_KEYS)[number];

interface MailCenterClientProps {
  data: AdminMailData;
  initialTab?: string;
  initialThreadId?: string;
}

export function MailCenterClient({
  data,
  initialTab,
  initialThreadId,
}: MailCenterClientProps) {
  const [activeTab, setActiveTab] = useAdminTab<MailTabKey>(
    MAIL_TAB_KEYS,
    'inquiries',
    initialTab
  );
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const unreadCount = useMemo(
    () => data.threads.reduce((sum, t) => sum + t.unreadCount, 0),
    [data.threads]
  );
  const activeSubscribersCount = useMemo(
    () => data.subscribers.filter((s) => s.status === 'SUBSCRIBED').length,
    [data.subscribers]
  );

  const tabs: AdminSubTabItem[] = [
    { key: 'inquiries', label: 'Inquiries Inbox', icon: Inbox, badge: unreadCount, badgeTone: unreadCount > 0 ? 'warn' : 'default' },
    { key: 'offers', label: 'Offers & Campaigns', icon: Sparkles },
    { key: 'subscribers', label: 'Subscribers', icon: Users, badge: activeSubscribersCount, badgeTone: 'ok' },
    { key: 'templates', label: 'Templates', icon: FileText },
    { key: 'settings', label: 'Mail Settings', icon: Settings },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Alias Strip */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-ember">
            Growth &amp; Communications
          </p>
          <h1 className="font-display text-3xl font-bold text-char">Mail &amp; Campaigns</h1>
          <p className="mt-1 text-sm text-smoke">
            Manage customer support threads, reply via <span className="font-mono">team@</span>, design &amp; send offers via <span className="font-mono">info@</span>, and configure <span className="font-mono">order@</span> automation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
          <span className="inline-flex items-center gap-1 rounded-full border border-border-warm bg-white px-2.5 py-1 text-char">
            <Mail className="h-3 w-3 text-ember" />
            {data.mailConfig.supportEmail}
          </span>
          <span className="rounded-full border border-border-warm bg-white px-2.5 py-1 text-smoke">
            Reply: {data.mailConfig.teamFromEmail}
          </span>
          <span className="rounded-full border border-border-warm bg-white px-2.5 py-1 text-smoke">
            Offers: {data.mailConfig.infoFromEmail}
          </span>
          <span
            className={`rounded-full px-2.5 py-1 font-bold ${
              data.mailSecretsMasked.hasResendApiKey
                ? 'bg-herb/15 text-herb'
                : 'bg-saffron/25 text-char'
            }`}
          >
            {data.mailSecretsMasked.hasResendApiKey ? 'Resend Live' : 'Resend Key Pending'}
          </span>
        </div>
      </div>

      {/* First-Row Sub-Tab Navigation */}
      <AdminSubTabs
        tabs={tabs}
        activeTab={activeTab}
        onChange={(key) => {
          setActiveTab(key as MailTabKey);
          setFeedback(null);
        }}
        ariaLabel="Mail and campaigns tabs"
        itemRole="button"
      />

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border-warm bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-smoke">
            Unread Inquiries
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-ember tabular-nums">
            {unreadCount}
          </div>
        </div>
        <div className="rounded-2xl border border-border-warm bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-smoke">
            Customer Threads
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-char tabular-nums">
            {data.threads.length}
          </div>
        </div>
        <div className="rounded-2xl border border-border-warm bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-smoke">
            Active Subscribers
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-herb tabular-nums">
            {activeSubscribersCount}
          </div>
        </div>
        <div className="rounded-2xl border border-border-warm bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-smoke">
            Offer Campaigns Sent
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-char tabular-nums">
            {data.campaigns.length}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'ok'
              ? 'border-herb/30 bg-herb/10 text-herb'
              : 'border-chilli/30 bg-chilli/10 text-chilli'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Active Tab Content */}
      {activeTab === 'inquiries' && (
        <InquiriesTab
          threads={data.threads}
          replyTemplates={data.replyTemplates}
          store={data.store}
          siteUrl={data.siteUrl}
          supportEmail={data.mailConfig.supportEmail}
          teamFromEmail={data.mailConfig.teamFromEmail}
          initialThreadId={initialThreadId}
          onFeedback={setFeedback}
        />
      )}

      {activeTab === 'offers' && (
        <OffersDesignerTab
          offerTemplates={data.offerTemplates}
          subscribers={data.subscribers}
          campaigns={data.campaigns}
          activeCoupons={data.activeCoupons}
          store={data.store}
          siteUrl={data.siteUrl}
          infoFromEmail={data.mailConfig.infoFromEmail}
          onFeedback={setFeedback}
        />
      )}

      {activeTab === 'subscribers' && (
        <SubscribersTab
          subscribers={data.subscribers}
          timezone={data.store.timezone}
          onFeedback={setFeedback}
        />
      )}

      {activeTab === 'templates' && (
        <TemplatesTab
          offerTemplates={data.offerTemplates}
          replyTemplates={data.replyTemplates}
          store={data.store}
          siteUrl={data.siteUrl}
          onFeedback={setFeedback}
        />
      )}

      {activeTab === 'settings' && (
        <MailSettingsTab
          mailConfig={data.mailConfig}
          mailSecretsMasked={data.mailSecretsMasked}
          siteUrl={data.siteUrl}
          onFeedback={setFeedback}
        />
      )}
    </div>
  );
}
