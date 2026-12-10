'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Send,
  Save,
  Monitor,
  Smartphone,
  Sparkles,
  Users,
  Search,
  CheckSquare,
  Loader2,
  Eye,
  X,
} from 'lucide-react';
import {
  saveMailTemplateAction,
  sendOfferCampaignAction,
} from '@/modules/mail/actions';
import type {
  AdminCampaignDto,
  AdminMailTemplateDto,
  AdminSubscriberDto,
} from '@/modules/mail/queries';
import {
  DEFAULT_OFFER_TEMPLATES,
  renderOfferEmail,
  type OfferDesignConfig,
  type StoreEmailContext,
} from '@/lib/email/templates';
import { formatStoreDateTime } from '@/lib/time';

const HERO_PRESETS = [
  { label: 'Charcoal Grill Hero', value: '/images/hero-grill.jpg' },
  { label: 'Kebab Wrap', value: '/images/kebab-wrap.jpg' },
  { label: 'Halal Snack Pack (HSP)', value: '/images/hsp-box.jpg' },
  { label: 'Turkish Pide & Pizza', value: '/images/turkish-pizza.jpg' },
  { label: 'Charcoal Grill Plate', value: '/images/grill-plate.jpg' },
  { label: 'Crispy Chips & Sides', value: '/images/sides-chips.jpg' },
  { label: 'No Hero Banner', value: '' },
];

interface OffersDesignerTabProps {
  offerTemplates: AdminMailTemplateDto[];
  subscribers: AdminSubscriberDto[];
  campaigns: AdminCampaignDto[];
  activeCoupons: Array<{ id: string; code: string; kind: string; value: number; minSpendCents: number }>;
  store: StoreEmailContext;
  siteUrl: string;
  infoFromEmail: string;
  onFeedback: (fb: { type: 'ok' | 'err'; text: string } | null) => void;
}

export function OffersDesignerTab({
  offerTemplates,
  subscribers,
  campaigns,
  activeCoupons,
  store,
  siteUrl,
  infoFromEmail,
  onFeedback,
}: OffersDesignerTabProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const starter = offerTemplates[0];
  const initialDesign: OfferDesignConfig =
    (starter?.designJson as OfferDesignConfig | undefined) ??
    DEFAULT_OFFER_TEMPLATES[0]!.design;

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(starter?.id ?? '');
  const [campaignName, setCampaignName] = useState(starter?.name ?? 'Weekend Charcoal Feast');
  const [subject, setSubject] = useState(
    starter?.subject ?? DEFAULT_OFFER_TEMPLATES[0]!.subject
  );
  const [design, setDesign] = useState<OfferDesignConfig>(initialDesign);
  const [previewWidth, setPreviewWidth] = useState<'desktop' | 'mobile'>('desktop');
  const [templateSaveName, setTemplateSaveName] = useState('');

  // Audience selection
  const activeSubscribers = useMemo(
    () => subscribers.filter((s) => s.status === 'SUBSCRIBED'),
    [subscribers]
  );
  const [selectAll, setSelectAll] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    activeSubscribers.map((s) => s.id)
  );
  const [recipientSearch, setRecipientSearch] = useState('');

  // Campaign HTML snapshot modal
  const [inspectCampaign, setInspectCampaign] = useState<AdminCampaignDto | null>(null);

  const filteredSubscribers = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    if (!q) return activeSubscribers;
    return activeSubscribers.filter(
      (s) => s.email.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
    );
  }, [activeSubscribers, recipientSearch]);

  const effectiveRecipientCount = selectAll ? activeSubscribers.length : selectedIds.length;

  const previewHtml = useMemo(
    () =>
      renderOfferEmail({
        design,
        store,
        siteUrl,
        recipientName: 'Valued Guest',
      }).html,
    [design, store, siteUrl]
  );

  const handleLoadTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    const tpl = offerTemplates.find((t) => t.id === tplId);
    if (!tpl) return;
    setCampaignName(tpl.name);
    setSubject(tpl.subject);
    setDesign(tpl.designJson as OfferDesignConfig);
  };

  const handleToggleRecipient = (id: string) => {
    setSelectAll(false);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAll = (checked: boolean) => {
    setSelectAll(checked);
    setSelectedIds(checked ? activeSubscribers.map((s) => s.id) : []);
  };

  const handleApplyCoupon = (code: string) => {
    const found = activeCoupons.find((c) => c.code === code);
    if (!found) {
      setDesign((d) => ({ ...d, couponCode: code }));
      return;
    }
    const discountLabel =
      found.kind === 'PERCENT'
        ? `${found.value}% OFF`
        : `$${(found.value / 100).toFixed(2)} OFF`;
    const minNote =
      found.minSpendCents > 0
        ? ` on orders over $${(found.minSpendCents / 100).toFixed(0)}`
        : '';
    setDesign((d) => ({
      ...d,
      couponCode: found.code,
      couponNote: `${discountLabel}${minNote} when ordering direct at starkebabhouse.com.au`,
    }));
  };

  const handleSaveAsTemplate = () => {
    const name = (templateSaveName || campaignName).trim();
    if (!name) {
      onFeedback({ type: 'err', text: 'Enter a template name before saving.' });
      return;
    }
    onFeedback(null);
    startTransition(async () => {
      const res = await saveMailTemplateAction({
        kind: 'OFFER',
        name,
        description: design.subheadline.slice(0, 200),
        subject,
        previewText: design.subheadline.slice(0, 200),
        designJson: design,
      });
      if (res.ok) {
        setTemplateSaveName('');
        onFeedback({ type: 'ok', text: `Offer template "${res.data.name}" saved.` });
        router.refresh();
      } else {
        onFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  const handleSendCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    onFeedback(null);
    if (effectiveRecipientCount === 0) {
      onFeedback({
        type: 'err',
        text: 'Select at least one active subscriber before sending an offer.',
      });
      return;
    }

    startTransition(async () => {
      const res = await sendOfferCampaignAction({
        name: campaignName,
        subject,
        design,
        selectAll,
        recipientIds: selectAll ? [] : selectedIds,
        templateId: selectedTemplateId || null,
      });
      if (res.ok) {
        onFeedback({
          type: 'ok',
          text: res.data.dryRun
            ? `Campaign saved as DRY RUN for ${res.data.recipientCount} subscriber(s). Add RESEND_API_KEY in Mail Settings to deliver live via ${infoFromEmail}.`
            : `Offer campaign sent from ${infoFromEmail} to ${res.data.sentCount}/${res.data.recipientCount} subscriber(s)!`,
        });
        router.refresh();
      } else {
        onFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSendCampaign} className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Designer Controls */}
        <div className="xl:col-span-5 rounded-2xl border border-border-warm bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-char">
                Offer Campaign Designer
              </h2>
              <p className="text-xs text-smoke">
                Sent from <span className="font-mono font-semibold text-char">{infoFromEmail}</span> with Star Kebab logo.
              </p>
            </div>
            <Sparkles className="h-5 w-5 text-ember shrink-0" />
          </div>

          <div>
            <label className="block text-xs font-semibold text-smoke">Load Starter Template</label>
            <select
              value={selectedTemplateId}
              onChange={(e) => handleLoadTemplate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm font-semibold text-char"
            >
              <option value="">Custom Design</option>
              {offerTemplates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-smoke">Campaign Name</label>
              <input
                type="text"
                required
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-smoke">Theme Preset</label>
              <select
                value={design.theme}
                onChange={(e) =>
                  setDesign((d) => ({
                    ...d,
                    theme: e.target.value as 'charcoal' | 'cream' | 'ember',
                  }))
                }
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              >
                <option value="charcoal">Charcoal &amp; Saffron</option>
                <option value="ember">Ember Grill Red</option>
                <option value="cream">Warm Cream Invitation</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-smoke">Email Subject Line</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm font-semibold text-char"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-smoke">Top Badge Text</label>
              <input
                type="text"
                value={design.badgeText}
                onChange={(e) => setDesign((d) => ({ ...d, badgeText: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-smoke">Banner Photo</label>
              <select
                value={design.heroImageUrl}
                onChange={(e) => setDesign((d) => ({ ...d, heroImageUrl: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              >
                {HERO_PRESETS.map((p) => (
                  <option key={p.label} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-smoke">Offer Headline</label>
            <input
              type="text"
              required
              value={design.headline}
              onChange={(e) => setDesign((d) => ({ ...d, headline: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm font-semibold text-char"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-smoke">Subheadline</label>
            <input
              type="text"
              value={design.subheadline}
              onChange={(e) => setDesign((d) => ({ ...d, subheadline: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-smoke">Offer Details Body</label>
            <textarea
              required
              rows={4}
              value={design.body}
              onChange={(e) => setDesign((d) => ({ ...d, body: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-smoke">
                Promo Code{' '}
                {activeCoupons.length > 0 && (
                  <select
                    aria-label="Quick insert active coupon"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) handleApplyCoupon(e.target.value);
                    }}
                    className="ml-1 rounded border border-border-warm bg-cream px-1.5 py-0.5 text-[10px] font-mono text-ember"
                  >
                    <option value="">Insert coupon…</option>
                    {activeCoupons.map((c) => (
                      <option key={c.id} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                )}
              </label>
              <input
                type="text"
                value={design.couponCode}
                onChange={(e) =>
                  setDesign((d) => ({ ...d, couponCode: e.target.value.toUpperCase() }))
                }
                placeholder="e.g. STAR10"
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-sm uppercase text-char"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-smoke">Coupon Note</label>
              <input
                type="text"
                value={design.couponNote}
                onChange={(e) => setDesign((d) => ({ ...d, couponNote: e.target.value }))}
                placeholder="e.g. Orders over $35"
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-smoke">Button Label</label>
              <input
                type="text"
                value={design.ctaLabel}
                onChange={(e) => setDesign((d) => ({ ...d, ctaLabel: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-smoke">Button Link</label>
              <input
                type="text"
                value={design.ctaHref}
                onChange={(e) => setDesign((d) => ({ ...d, ctaHref: e.target.value }))}
                placeholder="/menu"
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-sm text-char"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-smoke">Footer Note</label>
            <input
              type="text"
              value={design.footerNote}
              onChange={(e) => setDesign((d) => ({ ...d, footerNote: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs text-char"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-char">
            <input
              type="checkbox"
              checked={design.showLogo}
              onChange={(e) => setDesign((d) => ({ ...d, showLogo: e.target.checked }))}
              className="h-4 w-4 accent-ember"
            />
            Include Star Kebab House Logo in Email Header
          </label>

          {/* Save as reusable template */}
          <div className="flex flex-wrap items-center gap-2 border-t border-border-warm pt-3">
            <input
              type="text"
              value={templateSaveName}
              onChange={(e) => setTemplateSaveName(e.target.value)}
              placeholder="New template name (optional)…"
              className="min-w-0 flex-1 rounded-xl border border-border-warm bg-cream px-3 py-1.5 text-xs text-char"
            />
            <button
              type="button"
              disabled={isPending}
              onClick={handleSaveAsTemplate}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-warm bg-white px-3 py-1.5 text-xs font-semibold text-char hover:bg-cream transition"
            >
              <Save className="h-3.5 w-3.5" /> Save Template
            </button>
          </div>
        </div>

        {/* Right: Live Preview + Subscriber Selection */}
        <div className="xl:col-span-7 space-y-5">
          {/* Live Preview */}
          <div className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-smoke">
                Live Branded Email Preview (with Star Kebab Logo)
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-border-warm bg-cream p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewWidth('desktop')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                    previewWidth === 'desktop' ? 'bg-char text-cream' : 'text-smoke'
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" /> Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewWidth('mobile')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                    previewWidth === 'mobile' ? 'bg-char text-cream' : 'text-smoke'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" /> Mobile
                </button>
              </div>
            </div>

            <div className="flex justify-center rounded-xl border border-border-warm bg-cream/60 p-3">
              <iframe
                title="Offer email live preview"
                srcDoc={previewHtml}
                sandbox="allow-same-origin"
                className={`h-[480px] rounded-xl border border-border-warm bg-white transition-all ${
                  previewWidth === 'mobile' ? 'w-[375px]' : 'w-full'
                }`}
              />
            </div>
          </div>

          {/* Recipient Picker + Send */}
          <div className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-ember" />
                <h3 className="font-display text-lg font-bold text-char">
                  Recipients ({effectiveRecipientCount} selected)
                </h3>
              </div>

              <label className="inline-flex items-center gap-2 rounded-xl border border-ember/30 bg-ember/10 px-3 py-1.5 text-xs font-bold text-ember cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectAll}
                  onChange={(e) => handleToggleSelectAll(e.target.checked)}
                  className="h-4 w-4 accent-ember"
                />
                <CheckSquare className="h-3.5 w-3.5" />
                Select All Active Subscribers ({activeSubscribers.length})
              </label>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-smoke" />
              <input
                type="search"
                value={recipientSearch}
                onChange={(e) => setRecipientSearch(e.target.value)}
                placeholder="Filter subscribers by email or name…"
                className="w-full rounded-xl border border-border-warm bg-cream py-2 pl-8 pr-3 text-xs text-char"
              />
            </div>

            <div className="max-h-48 overflow-y-auto rounded-xl border border-border-warm divide-y divide-border-warm/60">
              {filteredSubscribers.length === 0 ? (
                <div className="p-4 text-center text-xs text-smoke">
                  No active subscribers found. Go to the Subscribers tab to sync customers or add subscribers.
                </div>
              ) : (
                filteredSubscribers.map((sub) => {
                  const checked = selectAll || selectedIds.includes(sub.id);
                  return (
                    <label
                      key={sub.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-cream/50 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleRecipient(sub.id)}
                          className="h-4 w-4 accent-ember shrink-0"
                        />
                        <span className="truncate font-semibold text-char">{sub.email}</span>
                        {sub.name && <span className="truncate text-smoke">({sub.name})</span>}
                      </div>
                      <span className="shrink-0 rounded bg-cream-deep px-1.5 py-0.5 font-mono text-[10px] text-smoke">
                        {sub.source}
                      </span>
                    </label>
                  );
                })
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="font-mono text-xs text-smoke">
                Sending from <strong className="text-char">{infoFromEmail}</strong>
              </span>
              <button
                type="submit"
                disabled={isPending || effectiveRecipientCount === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-ember px-5 py-2.5 text-sm font-bold text-cream hover:bg-ember-dark disabled:opacity-60 transition"
              >
                {isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {isPending
                  ? 'Sending Offer…'
                  : `Send Offer to ${effectiveRecipientCount} Subscriber${effectiveRecipientCount === 1 ? '' : 's'}`}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Past Campaigns History */}
      <div className="rounded-2xl border border-border-warm bg-white shadow-xs">
        <div className="border-b border-border-warm px-5 py-3.5">
          <h3 className="font-display text-lg font-bold text-char">
            Campaign History ({campaigns.length})
          </h3>
        </div>
        {campaigns.length === 0 ? (
          <div className="p-6 text-center text-sm text-smoke">
            No offer campaigns sent yet. Design your first promo above!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border-warm bg-cream/70 text-xs font-semibold uppercase tracking-wider text-smoke">
                  <th className="px-4 py-3">Campaign</th>
                  <th className="px-4 py-3">From</th>
                  <th className="px-4 py-3 text-right">Delivered</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Sent At</th>
                  <th className="px-4 py-3 text-right">Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm/60">
                {campaigns.map((c) => (
                  <tr key={c.id} className="hover:bg-cream/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-char">{c.name}</div>
                      <div className="text-xs text-smoke">{c.subject}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-smoke">{c.fromEmail}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      {c.sentCount}/{c.recipientCount}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                          c.status === 'SENT'
                            ? 'bg-herb/15 text-herb'
                            : c.status === 'DRY_RUN'
                              ? 'bg-saffron/25 text-char'
                              : 'bg-chilli/15 text-chilli'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-smoke">
                      {formatStoreDateTime(c.sentAt, store.timezone)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setInspectCampaign(c)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border-warm px-2.5 py-1 text-xs font-semibold text-char hover:bg-cream"
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inspect Snapshot Modal */}
      {inspectCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-char/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-border-warm bg-white p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-display text-lg font-bold text-char">
                  {inspectCampaign.name}
                </h4>
                <p className="text-xs text-smoke">{inspectCampaign.subject}</p>
              </div>
              <button
                type="button"
                onClick={() => setInspectCampaign(null)}
                className="rounded-lg p-1 text-smoke hover:bg-cream hover:text-char"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <iframe
              title="Sent campaign HTML snapshot"
              srcDoc={inspectCampaign.htmlSnapshot}
              sandbox="allow-same-origin"
              className="h-[520px] w-full rounded-xl border border-border-warm bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
}
