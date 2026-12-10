'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  KeyRound,
  Lock,
  Save,
  Send,
  Copy,
  Check,
  Inbox,
  Loader2,
} from 'lucide-react';
import {
  saveMailSettingsAction,
  sendTestEmailAction,
  simulateInboundInquiryAction,
} from '@/modules/mail/actions';
import type { MaskedMailSettings } from '@/lib/secrets';
import type { MailConfig } from '@/lib/store-config';

interface MailSettingsTabProps {
  mailConfig: MailConfig;
  mailSecretsMasked: MaskedMailSettings;
  siteUrl: string;
  onFeedback: (fb: { type: 'ok' | 'err'; text: string } | null) => void;
}

export function MailSettingsTab({
  mailConfig,
  mailSecretsMasked,
  siteUrl,
  onFeedback,
}: MailSettingsTabProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [domain, setDomain] = useState(mailConfig.domain);
  const [orderFromEmail, setOrderFromEmail] = useState(mailConfig.orderFromEmail);
  const [supportEmail, setSupportEmail] = useState(mailConfig.supportEmail);
  const [teamFromEmail, setTeamFromEmail] = useState(mailConfig.teamFromEmail);
  const [infoFromEmail, setInfoFromEmail] = useState(mailConfig.infoFromEmail);
  const [adminNotificationEmail, setAdminNotificationEmail] = useState(
    mailConfig.adminNotificationEmail
  );
  const [sendCustomerOrderEmails, setSendCustomerOrderEmails] = useState(
    mailConfig.sendCustomerOrderEmails
  );
  const [sendAdminOrderEmails, setSendAdminOrderEmails] = useState(
    mailConfig.sendAdminOrderEmails
  );
  const [forwardSupportToAdminGmail, setForwardSupportToAdminGmail] = useState(
    mailConfig.forwardSupportToAdminGmail
  );

  const [resendApiKey, setResendApiKey] = useState('');
  const [resendWebhookSecret, setResendWebhookSecret] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [origin, setOrigin] = useState(siteUrl);
  const [copied, setCopied] = useState(false);

  // Test tools
  const [testAlias, setTestAlias] = useState<'order' | 'support' | 'team' | 'info'>('team');
  const [testToEmail, setTestToEmail] = useState(mailConfig.adminNotificationEmail);
  const [simFromEmail, setSimFromEmail] = useState('test.guest@example.com');
  const [simFromName, setSimFromName] = useState('Test Customer');
  const [simSubject, setSimSubject] = useState('Catering inquiry for Saturday');
  const [simBody, setSimBody] = useState(
    'Hi team, do you offer group platters for 12 people for Saturday evening pickup?'
  );

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  const webhookUrl = `${origin.replace(/\/$/, '')}/api/webhooks/resend/inbound`;

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onFeedback(null);

    if ((resendApiKey.trim() || resendWebhookSecret.trim()) && !adminPassword.trim()) {
      onFeedback({
        type: 'err',
        text: 'Enter your Admin password to save or update Resend API secrets.',
      });
      return;
    }

    startTransition(async () => {
      const res = await saveMailSettingsAction({
        domain,
        orderFromEmail,
        supportEmail,
        teamFromEmail,
        infoFromEmail,
        adminNotificationEmail,
        sendCustomerOrderEmails,
        sendAdminOrderEmails,
        forwardSupportToAdminGmail,
        resendApiKey: resendApiKey.trim(),
        resendWebhookSecret: resendWebhookSecret.trim(),
        adminPassword,
      });

      setAdminPassword('');
      if (res.ok) {
        setResendApiKey('');
        setResendWebhookSecret('');
        onFeedback({
          type: 'ok',
          text: 'Mail aliases, automation toggles, and Resend credentials saved.',
        });
        router.refresh();
      } else {
        onFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  const handleSendTest = (e: React.FormEvent) => {
    e.preventDefault();
    onFeedback(null);
    startTransition(async () => {
      const res = await sendTestEmailAction({
        alias: testAlias,
        toEmail: testToEmail,
      });
      if (res.ok) {
        onFeedback({
          type: 'ok',
          text: `Test email sent from ${res.data.from} to ${res.data.to} (Resend ID: ${res.data.id}).`,
        });
      } else {
        onFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  const handleSimulateInbound = (e: React.FormEvent) => {
    e.preventDefault();
    onFeedback(null);
    startTransition(async () => {
      const res = await simulateInboundInquiryAction({
        fromEmail: simFromEmail,
        fromName: simFromName,
        subject: simSubject,
        textBody: simBody,
      });
      if (res.ok) {
        onFeedback({
          type: 'ok',
          text: `Simulated inbound email grouped into thread for ${simFromEmail}. Switch to Inquiries tab to view & reply.`,
        });
        router.refresh();
      } else {
        onFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-border-warm bg-white p-6 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-ember" />
              <h2 className="font-display text-xl font-bold text-char">
                Resend Domain, Aliases &amp; Automation Settings
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-smoke">
              Configure your sending/receiving aliases and Resend API credentials (encrypted with AES-256-GCM).
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
            <span
              className={`rounded-full px-2.5 py-0.5 font-bold ${
                mailSecretsMasked.hasResendApiKey
                  ? 'bg-herb/15 text-herb'
                  : 'bg-saffron/25 text-char'
              }`}
            >
              Resend Key: {mailSecretsMasked.hasResendApiKey ? 'CONFIGURED' : 'NOT SET'}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 font-bold ${
                mailSecretsMasked.hasResendWebhookSecret
                  ? 'bg-herb/15 text-herb'
                  : 'bg-cream-deep text-smoke'
              }`}
            >
              Webhook Secret: {mailSecretsMasked.hasResendWebhookSecret ? 'SIGNED' : 'OPTIONAL'}
            </span>
          </div>
        </div>

        {/* Aliases Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-smoke">Primary Domain</label>
            <input
              type="text"
              required
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-smoke">
              Order Automation Alias (order@)
            </label>
            <input
              type="email"
              required
              value={orderFromEmail}
              onChange={(e) => setOrderFromEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-smoke">
              Customer Support Inbound (support@)
            </label>
            <input
              type="email"
              required
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-smoke">
              Admin Replies Alias (team@)
            </label>
            <input
              type="email"
              required
              value={teamFromEmail}
              onChange={(e) => setTeamFromEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-smoke">
              Offers &amp; Campaigns Alias (info@)
            </label>
            <input
              type="email"
              required
              value={infoFromEmail}
              onChange={(e) => setInfoFromEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-smoke">
              Admin Gmail Notification Inbox
            </label>
            <input
              type="email"
              required
              value={adminNotificationEmail}
              onChange={(e) => setAdminNotificationEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char"
            />
          </div>
        </div>

        {/* Automation toggles */}
        <div className="grid gap-3 border-t border-border-warm pt-4 sm:grid-cols-3">
          <label className="flex items-center gap-2.5 rounded-xl border border-border-warm bg-cream/60 p-3 text-xs font-semibold text-char">
            <input
              type="checkbox"
              checked={sendCustomerOrderEmails}
              onChange={(e) => setSendCustomerOrderEmails(e.target.checked)}
              className="h-4 w-4 accent-ember"
            />
            Send order confirmation &amp; status emails to customers (from order@)
          </label>
          <label className="flex items-center gap-2.5 rounded-xl border border-border-warm bg-cream/60 p-3 text-xs font-semibold text-char">
            <input
              type="checkbox"
              checked={sendAdminOrderEmails}
              onChange={(e) => setSendAdminOrderEmails(e.target.checked)}
              className="h-4 w-4 accent-ember"
            />
            Send every new order copy to Admin Gmail
          </label>
          <label className="flex items-center gap-2.5 rounded-xl border border-border-warm bg-cream/60 p-3 text-xs font-semibold text-char">
            <input
              type="checkbox"
              checked={forwardSupportToAdminGmail}
              onChange={(e) => setForwardSupportToAdminGmail(e.target.checked)}
              className="h-4 w-4 accent-ember"
            />
            Forward incoming support@ emails to Admin Gmail
          </label>
        </div>

        {/* Encrypted Resend Credentials */}
        <div className="grid gap-4 border-t border-border-warm pt-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-smoke">
              Resend API Key{' '}
              {mailSecretsMasked.resendApiKeyMasked && (
                <span className="font-mono text-herb">
                  ({mailSecretsMasked.resendApiKeyMasked})
                </span>
              )}
            </label>
            <input
              type="password"
              value={resendApiKey}
              onChange={(e) => setResendApiKey(e.target.value)}
              placeholder="re_... (leave blank to keep existing)"
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-smoke">
              Resend Inbound Webhook Secret{' '}
              {mailSecretsMasked.resendWebhookSecretMasked && (
                <span className="font-mono text-herb">
                  ({mailSecretsMasked.resendWebhookSecretMasked})
                </span>
              )}
            </label>
            <input
              type="password"
              value={resendWebhookSecret}
              onChange={(e) => setResendWebhookSecret(e.target.value)}
              placeholder="whsec_... (leave blank to keep existing)"
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char"
            />
          </div>
        </div>

        {/* Webhook URL Helper */}
        <div className="rounded-xl border border-border-warm bg-cream/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-smoke">
              Resend Inbound Webhook URL (Event: email.received)
            </div>
            <div className="mt-0.5 truncate font-mono text-xs font-semibold text-char">
              {webhookUrl}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyWebhook}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-warm bg-white px-3 py-1.5 text-xs font-semibold text-char hover:bg-cream"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-herb" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy URL'}
          </button>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-border-warm pt-4">
          <div className="w-full sm:max-w-xs">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-smoke">
              <Lock className="h-3.5 w-3.5 text-ember" />
              Admin Password (required only when changing keys)
            </label>
            <input
              type="password"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              placeholder="Enter admin password"
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs text-char"
            />
          </div>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-xl bg-ember px-5 py-2.5 text-sm font-bold text-cream hover:bg-ember-dark disabled:opacity-60"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Mail Settings
          </button>
        </div>
      </form>

      {/* Diagnostic / Verification Tools */}
      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSendTest}
          className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs space-y-3"
        >
          <div className="flex items-center gap-2">
            <Send className="h-4 w-4 text-ember" />
            <h3 className="font-display text-lg font-bold text-char">Send Test Email</h3>
          </div>
          <p className="text-xs text-smoke">
            Verify live Resend delivery from any of your configured aliases.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-smoke">From Alias</label>
              <select
                value={testAlias}
                onChange={(e) =>
                  setTestAlias(e.target.value as 'order' | 'support' | 'team' | 'info')
                }
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs font-semibold text-char"
              >
                <option value="order">{orderFromEmail}</option>
                <option value="support">{supportEmail}</option>
                <option value="team">{teamFromEmail}</option>
                <option value="info">{infoFromEmail}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-smoke">Destination Email</label>
              <input
                type="email"
                required
                value={testToEmail}
                onChange={(e) => setTestToEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs text-char"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-char px-4 py-2 text-xs font-bold text-cream hover:bg-char-soft disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" /> Send Test
            </button>
          </div>
        </form>

        <form
          onSubmit={handleSimulateInbound}
          className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs space-y-3"
        >
          <div className="flex items-center gap-2">
            <Inbox className="h-4 w-4 text-ember" />
            <h3 className="font-display text-lg font-bold text-char">
              Simulate Inbound Support Email
            </h3>
          </div>
          <p className="text-xs text-smoke">
            Test customer email grouping &amp; inbox threading immediately without waiting for external mail.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="email"
              required
              value={simFromEmail}
              onChange={(e) => setSimFromEmail(e.target.value)}
              placeholder="Customer email"
              className="rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs text-char"
            />
            <input
              type="text"
              value={simFromName}
              onChange={(e) => setSimFromName(e.target.value)}
              placeholder="Customer name"
              className="rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs text-char"
            />
          </div>
          <input
            type="text"
            required
            value={simSubject}
            onChange={(e) => setSimSubject(e.target.value)}
            placeholder="Subject"
            className="w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs text-char"
          />
          <textarea
            rows={2}
            required
            value={simBody}
            onChange={(e) => setSimBody(e.target.value)}
            className="w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs text-char"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-char px-4 py-2 text-xs font-bold text-cream hover:bg-char-soft disabled:opacity-60"
            >
              <Inbox className="h-3.5 w-3.5" /> Simulate Inbound Mail
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
