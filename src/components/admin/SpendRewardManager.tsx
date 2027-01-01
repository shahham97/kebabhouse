'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Gift, Save, Sparkles, Clock } from 'lucide-react';
import {
  resolveSpendRewardStatus,
  type SpendRewardClaimMode,
  type SpendRewardConfig,
} from '@/lib/spend-reward';
import { formatAUD } from '@/lib/money';
import {
  formatDateTimeLocalInTz,
  parseDateTimeLocalInTz,
} from '@/lib/time';
import { updateSpendRewardAction } from '@/modules/admin/actions';

interface RewardProductOption {
  id: string;
  name: string;
  variants: Array<{
    id: string;
    name: string;
    priceCents: number;
  }>;
}

export function SpendRewardManager({
  initialConfig,
  products,
  storeTimezone,
  serverNowIso,
}: {
  initialConfig: SpendRewardConfig;
  products: RewardProductOption[];
  storeTimezone: string;
  serverNowIso: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const variantOptions = useMemo(() => {
    const out: Array<{ variantId: string; label: string; productName: string; priceCents: number }> = [];
    for (const p of products) {
      for (const v of p.variants) {
        out.push({
          variantId: v.id,
          productName: p.name,
          priceCents: v.priceCents,
          label: `${p.name} — ${v.name} (${formatAUD(v.priceCents)})`,
        });
      }
    }
    return out;
  }, [products]);

  const [enabled, setEnabled] = useState(initialConfig.enabled);
  const [badgeText, setBadgeText] = useState(initialConfig.badgeText);
  const [title, setTitle] = useState(initialConfig.title);
  const [subtitle, setSubtitle] = useState(initialConfig.subtitle);
  const [minSpendDollars, setMinSpendDollars] = useState(
    (initialConfig.minSpendCents / 100).toFixed(2)
  );
  const [rewardVariantId, setRewardVariantId] = useState(initialConfig.rewardVariantId);
  const [claimMode, setClaimMode] = useState<SpendRewardClaimMode>(initialConfig.claimMode);
  const [startsAtLocal, setStartsAtLocal] = useState(
    initialConfig.startsAt ? formatDateTimeLocalInTz(initialConfig.startsAt, storeTimezone) : ''
  );
  const [endsAtLocal, setEndsAtLocal] = useState(
    initialConfig.endsAt ? formatDateTimeLocalInTz(initialConfig.endsAt, storeTimezone) : ''
  );

  const selectedVariant = variantOptions.find((v) => v.variantId === rewardVariantId);
  const runtimeStatus = resolveSpendRewardStatus(
    {
      enabled,
      rewardVariantId,
      minSpendCents: Math.max(0, Math.round((Number(minSpendDollars) || 0) * 100)),
      startsAt: startsAtLocal
        ? (parseDateTimeLocalInTz(startsAtLocal, storeTimezone)?.toISOString() ?? null)
        : null,
      endsAt: endsAtLocal
        ? (parseDateTimeLocalInTz(endsAtLocal, storeTimezone)?.toISOString() ?? null)
        : null,
    },
    new Date(serverNowIso)
  );

  function applyPreset(hours: number | 'today' | 'clear') {
    if (hours === 'clear') {
      setStartsAtLocal('');
      setEndsAtLocal('');
      return;
    }
    const now = new Date();
    if (hours === 'today') {
      const end = new Date(now);
      end.setHours(23, 59, 0, 0);
      setStartsAtLocal(formatDateTimeLocalInTz(now, storeTimezone));
      setEndsAtLocal(formatDateTimeLocalInTz(end, storeTimezone));
      return;
    }
    setStartsAtLocal(formatDateTimeLocalInTz(now, storeTimezone));
    setEndsAtLocal(
      formatDateTimeLocalInTz(new Date(now.getTime() + hours * 3_600_000), storeTimezone)
    );
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const minSpendCents = Math.max(0, Math.round((Number(minSpendDollars) || 0) * 100));
    const startsAt = startsAtLocal
      ? (parseDateTimeLocalInTz(startsAtLocal, storeTimezone)?.toISOString() ?? null)
      : null;
    const endsAt = endsAtLocal
      ? (parseDateTimeLocalInTz(endsAtLocal, storeTimezone)?.toISOString() ?? null)
      : null;

    startTransition(async () => {
      const res = await updateSpendRewardAction({
        enabled,
        badgeText,
        title,
        subtitle,
        minSpendCents,
        rewardVariantId,
        claimMode,
        startsAt,
        endsAt,
      });
      if (res.ok) {
        setFeedback({
          type: 'ok',
          text: res.data.enabled
            ? 'Spend & Get Free offer saved and LIVE on the storefront!'
            : 'Spend & Get Free offer saved (currently disabled).',
        });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'ok'
              ? 'border-herb/30 bg-herb/10 text-herb'
              : 'border-chilli/30 bg-chilli/10 text-chilli'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Live Preview Banner */}
      <div className="overflow-hidden rounded-2xl border border-saffron/40 bg-gradient-to-r from-ember via-ember-dark to-char px-5 py-3.5 text-cream shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="flex items-center gap-2">
            <Gift className="h-4 w-4 shrink-0 text-saffron" />
            <span className="rounded-full bg-saffron px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-char">
              {badgeText || 'SPECIAL OFFER'}
            </span>
            <span className="font-bold">{title || 'Spend $50 & Get a FREE Gift!'}</span>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-extrabold uppercase ${
              runtimeStatus === 'LIVE'
                ? 'bg-herb text-cream'
                : runtimeStatus === 'COMING_SOON'
                  ? 'bg-saffron text-char'
                  : 'bg-cream/20 text-cream/85'
            }`}
          >
            Preview · {runtimeStatus.replace('_', ' ')}
          </span>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-border-warm bg-white p-5 sm:p-6 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-warm pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-herb/15 text-herb">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-char">
                Spend &amp; Get Free Item (No Promo Code Needed)
              </h2>
              <p className="text-xs text-smoke">
                Display a prominent banner and automatically reward customers once their basket hits the target spend.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 rounded-full border border-border-warm bg-cream px-4 py-2 text-xs font-bold text-char cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-herb"
            />
            {enabled ? 'Offer Enabled' : 'Offer Disabled'}
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-smoke">
              Minimum Spend (AUD $) *
            </label>
            <input
              type="number"
              step="0.50"
              min="1"
              required
              value={minSpendDollars}
              onChange={(e) => setMinSpendDollars(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 font-mono text-sm font-bold text-char"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-smoke">
              Free Reward Item *
            </label>
            <select
              value={rewardVariantId}
              onChange={(e) => setRewardVariantId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm text-char"
            >
              <option value="">Select a menu item...</option>
              {variantOptions.map((opt) => (
                <option key={opt.variantId} value={opt.variantId}>
                  {opt.label}
                </option>
              ))}
            </select>
            {selectedVariant && (
              <p className="mt-1 text-[11px] text-smoke">
                Normal price: {formatAUD(selectedVariant.priceCents)} → Charged at{' '}
                <strong className="text-herb">$0.00 (FREE)</strong> when threshold is met (max 1 per order).
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-smoke">
              When Customer Hits Minimum Spend
            </label>
            <select
              value={claimMode}
              onChange={(e) => setClaimMode(e.target.value as SpendRewardClaimMode)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm text-char"
            >
              <option value="PROMPT">Prompt customer (&ldquo;Claim Your Free Gift?&rdquo;)</option>
              <option value="AUTO_ADD">Auto-add directly to basket at $0.00</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-smoke">
              Badge Label
            </label>
            <input
              type="text"
              maxLength={40}
              value={badgeText}
              onChange={(e) => setBadgeText(e.target.value)}
              placeholder="NEW YEAR SPECIAL"
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm text-char"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-smoke">
              Prominent Banner Headline *
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="New Year Special: Spend $50 & Get a FREE Cheese Garlic Bread!"
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm font-semibold text-char"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-smoke">
              Description (shown in unlock prompt)
            </label>
            <input
              type="text"
              maxLength={320}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Spend $50 or more today and claim a Cheese Garlic Bread free — no code needed."
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm text-char"
            />
          </div>
        </div>

        {/* Schedule Window */}
        <div className="rounded-xl border border-border-warm bg-cream/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-char">
              <Clock className="h-3.5 w-3.5 text-ember" /> Optional Schedule ({storeTimezone})
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => applyPreset('today')}
                className="rounded-lg border border-border-warm bg-white px-2.5 py-1 text-[11px] font-bold text-char hover:border-ember cursor-pointer"
              >
                Today Only
              </button>
              <button
                type="button"
                onClick={() => applyPreset(24)}
                className="rounded-lg border border-border-warm bg-white px-2.5 py-1 text-[11px] font-bold text-char hover:border-ember cursor-pointer"
              >
                Next 24h
              </button>
              <button
                type="button"
                onClick={() => applyPreset(168)}
                className="rounded-lg border border-border-warm bg-white px-2.5 py-1 text-[11px] font-bold text-char hover:border-ember cursor-pointer"
              >
                Next 7 Days
              </button>
              <button
                type="button"
                onClick={() => applyPreset('clear')}
                className="rounded-lg border border-border-warm bg-white px-2.5 py-1 text-[11px] font-semibold text-smoke hover:text-char cursor-pointer"
              >
                Always On
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold text-smoke">Starts At</label>
              <input
                type="datetime-local"
                value={startsAtLocal}
                onChange={(e) => setStartsAtLocal(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-xs text-char"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-smoke">Ends At</label>
              <input
                type="datetime-local"
                value={endsAtLocal}
                onChange={(e) => setEndsAtLocal(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-xs text-char"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-xl bg-ember px-5 py-2.5 text-sm font-bold text-cream hover:bg-ember-dark disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            Save Spend &amp; Get Free Offer
          </button>
        </div>
      </form>
    </div>
  );
}
