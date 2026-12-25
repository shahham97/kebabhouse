'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Save, Truck } from 'lucide-react';
import { evaluateFreeDelivery, type FreeDeliveryConfig } from '@/lib/free-delivery';
import { formatAUD } from '@/lib/money';
import { updateFeatureConfigAction } from '@/modules/admin/actions';

export function FreeDeliverySettingsCard({
  initialConfig,
}: {
  initialConfig: FreeDeliveryConfig;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [enabled, setEnabled] = useState(initialConfig.enabled);
  const [thresholdDollars, setThresholdDollars] = useState(
    (initialConfig.thresholdCents / 100).toFixed(2)
  );
  const [bannerLine, setBannerLine] = useState(initialConfig.bannerLine);
  const [unlockedLine, setUnlockedLine] = useState(initialConfig.unlockedLine);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const parsedThresholdCents = Math.max(0, Math.round((Number(thresholdDollars) || 0) * 100));
  const previewConfig: FreeDeliveryConfig = {
    enabled: true,
    thresholdCents: parsedThresholdCents || 5000,
    bannerLine: bannerLine.trim() || initialConfig.bannerLine,
    unlockedLine: unlockedLine.trim() || initialConfig.unlockedLine,
  };
  const midPreview = evaluateFreeDelivery(
    previewConfig,
    Math.round(previewConfig.thresholdCents * 0.55)
  );
  const unlockedPreview = evaluateFreeDelivery(previewConfig, previewConfig.thresholdCents);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (enabled && parsedThresholdCents <= 0) {
      setFeedback({ type: 'err', text: 'Enter a free delivery threshold greater than $0.' });
      return;
    }

    startTransition(async () => {
      const res = await updateFeatureConfigAction({
        freeDelivery: {
          enabled,
          thresholdCents: parsedThresholdCents,
          bannerLine: bannerLine.trim() || initialConfig.bannerLine,
          unlockedLine: unlockedLine.trim() || initialConfig.unlockedLine,
        },
      });
      if (res.ok) {
        setFeedback({
          type: 'ok',
          text: enabled
            ? `Free delivery enabled for orders over ${formatAUD(parsedThresholdCents)}. Progress bar is now live.`
            : 'Free delivery threshold disabled. Header progress bar hidden.',
        });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  }

  return (
    <form
      onSubmit={handleSave}
      data-testid="free-delivery-card"
      className="rounded-2xl border border-border-warm bg-white p-6 shadow-xs space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-ember" />
            <h2 className="font-display text-xl font-bold text-char">
              Free Delivery Threshold &amp; Header Progress Bar
            </h2>
          </div>
          <p className="text-xs text-smoke">
            When enabled, a sleek progress bar appears right below the site header as soon as a
            customer adds any item to their basket. Once their subtotal reaches the threshold,
            delivery automatically becomes FREE in both the cart and checkout.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 rounded-xl border border-border-warm bg-cream/70 px-3.5 py-2 text-xs font-bold text-char cursor-pointer">
          <input
            type="checkbox"
            data-testid="free-delivery-enabled"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-4 w-4 accent-ember"
          />
          {enabled ? 'Enabled' : 'Disabled'}
        </label>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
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

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="free-delivery-threshold"
            className="block text-xs font-semibold text-smoke"
          >
            Free Delivery Threshold (AUD $)
          </label>
          <input
            id="free-delivery-threshold"
            data-testid="free-delivery-threshold"
            type="number"
            step="0.50"
            min="0"
            value={thresholdDollars}
            onChange={(e) => setThresholdDollars(e.target.value)}
            placeholder="50.00"
            className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-sm text-char focus:border-ember focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="free-delivery-banner-line"
            className="block text-xs font-semibold text-smoke"
          >
            Progress Bar Line (supports <code className="font-mono text-ember">{'{remaining}'}</code>{' '}
            &amp; <code className="font-mono text-ember">{'{threshold}'}</code>)
          </label>
          <input
            id="free-delivery-banner-line"
            data-testid="free-delivery-banner-line"
            type="text"
            maxLength={240}
            value={bannerLine}
            onChange={(e) => setBannerLine(e.target.value)}
            placeholder="Add {remaining} more for FREE delivery (orders over {threshold})!"
            className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char focus:border-ember focus:outline-none"
          />
        </div>

        <div className="sm:col-span-3">
          <label
            htmlFor="free-delivery-unlocked-line"
            className="block text-xs font-semibold text-smoke"
          >
            Unlocked Message (shown when threshold is met)
          </label>
          <input
            id="free-delivery-unlocked-line"
            data-testid="free-delivery-unlocked-line"
            type="text"
            maxLength={240}
            value={unlockedLine}
            onChange={(e) => setUnlockedLine(e.target.value)}
            placeholder="You unlocked FREE delivery!"
            className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char focus:border-ember focus:outline-none"
          />
        </div>
      </div>

      {/* Live Preview */}
      <div className="rounded-xl border border-border-warm bg-cream/60 p-3.5 space-y-2.5">
        <p className="text-[10px] font-bold uppercase tracking-widest text-smoke">
          Live Header Progress Bar Preview
        </p>
        <div className="space-y-2">
          <div className="rounded-lg border border-border-warm bg-white px-3.5 py-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-char">
              <span className="flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 text-ember shrink-0" />
                {midPreview.formattedLine}
              </span>
              <span className="font-mono text-[11px] font-bold text-smoke tabular-nums">
                {formatAUD(Math.round(previewConfig.thresholdCents * 0.55))} /{' '}
                {formatAUD(previewConfig.thresholdCents)}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-cream-deep">
              <div
                className="h-full rounded-full bg-gradient-to-r from-ember to-saffron transition-all"
                style={{ width: `${midPreview.progressPct}%` }}
              />
            </div>
          </div>

          <div className="rounded-lg border border-herb/30 bg-herb/10 px-3.5 py-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-herb">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {unlockedPreview.formattedLine}
              </span>
              <span className="rounded-full bg-herb px-2 py-0.5 font-mono text-[10px] text-cream uppercase">
                FREE
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-herb/20">
              <div className="h-full w-full rounded-full bg-herb" />
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          data-testid="free-delivery-save-btn"
          disabled={isPending}
          className="inline-flex items-center gap-2 rounded-xl bg-ember px-5 py-2.5 text-sm font-semibold text-cream hover:bg-ember-dark disabled:opacity-60 cursor-pointer"
        >
          <Save className="h-4 w-4" />
          {isPending ? 'Saving…' : 'Save Free Delivery Settings'}
        </button>
      </div>
    </form>
  );
}
