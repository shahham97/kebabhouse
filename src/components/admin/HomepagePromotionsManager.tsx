'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  BadgePercent,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  Power,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  resolvePromotionStatus,
  type HomepagePromotionItem,
} from '@/lib/homepage-promotions';
import { formatAUD } from '@/lib/money';
import {
  formatDateTimeLocalInTz,
  formatStoreDateTime,
  parseDateTimeLocalInTz,
} from '@/lib/time';
import {
  deleteHomepagePromotionAction,
  toggleHomepagePromotionAction,
  upsertHomepagePromotionAction,
} from '@/modules/admin/actions';
import { AdminImageUploadField } from './AdminImageUploadField';

const PROMO_IMAGE_PRESETS = [
  { label: 'Grill Feast', url: '/images/hero-grill.jpg' },
  { label: 'Kebab Roll', url: '/images/kebab-wrap.jpg' },
  { label: 'Snack Pack', url: '/images/hsp-box.jpg' },
  { label: 'Pizza / Pide', url: '/images/turkish-pizza.jpg' },
  { label: 'Grill Plate', url: '/images/grill-plate.jpg' },
];

export interface PromoProductOption {
  id: string;
  name: string;
  imageUrl?: string | null;
  variants: Array<{
    id: string;
    name: string;
    priceCents: number;
  }>;
}

export function HomepagePromotionsManager({
  initialPromotions,
  products,
  storeTimezone,
  serverNowIso,
}: {
  initialPromotions: HomepagePromotionItem[];
  products: PromoProductOption[];
  storeTimezone: string;
  serverNowIso: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [promotions, setPromotions] = useState<HomepagePromotionItem[]>(initialPromotions);
  const [clockTickMs, setClockTickMs] = useState(() => new Date(serverNowIso).getTime());
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const variantOptions = useMemo(() => {
    const out: Array<{
      variantId: string;
      productName: string;
      variantName: string;
      priceCents: number;
      imageUrl: string;
      label: string;
    }> = [];
    for (const p of products) {
      for (const v of p.variants) {
        out.push({
          variantId: v.id,
          productName: p.name,
          variantName: v.name,
          priceCents: v.priceCents,
          imageUrl: p.imageUrl ?? '',
          label: `${p.name} — ${v.name} (${formatAUD(v.priceCents)})`,
        });
      }
    }
    return out;
  }, [products]);

  const variantById = useMemo(
    () => new Map(variantOptions.map((v) => [v.variantId, v])),
    [variantOptions]
  );

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [variantId, setVariantId] = useState(variantOptions[0]?.variantId ?? '');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [badgeText, setBadgeText] = useState('FLASH PROMO');
  const [promoPriceDollars, setPromoPriceDollars] = useState('12.99');
  const [quantity, setQuantity] = useState('1');
  const [imageUrl, setImageUrl] = useState('');
  const [startsAtLocal, setStartsAtLocal] = useState('');
  const [endsAtLocal, setEndsAtLocal] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => setClockTickMs(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const selectedVariant = variantById.get(variantId);
  const parsedPromoCents = Math.max(0, Math.round((Number(promoPriceDollars) || 0) * 100));
  const savingsCents = selectedVariant
    ? Math.max(0, selectedVariant.priceCents - parsedPromoCents)
    : 0;

  function resetForm() {
    setEditingId(null);
    setEnabled(true);
    setTitle('');
    setSubtitle('');
    setBadgeText('FLASH PROMO');
    setPromoPriceDollars(
      selectedVariant ? Math.max(1, selectedVariant.priceCents / 100 - 3).toFixed(2) : '12.99'
    );
    setQuantity('1');
    setImageUrl('');
    setStartsAtLocal('');
    setEndsAtLocal('');
  }

  function startEdit(p: HomepagePromotionItem) {
    setEditingId(p.id);
    setEnabled(p.enabled);
    setVariantId(p.variantId);
    setTitle(p.title);
    setSubtitle(p.subtitle);
    setBadgeText(p.badgeText);
    setPromoPriceDollars((p.promoPriceCents / 100).toFixed(2));
    setQuantity(String(p.quantity));
    setImageUrl(p.imageUrl);
    setStartsAtLocal(p.startsAt ? formatDateTimeLocalInTz(p.startsAt, storeTimezone) : '');
    setEndsAtLocal(p.endsAt ? formatDateTimeLocalInTz(p.endsAt, storeTimezone) : '');
    setFeedback(null);
  }

  function applyWindowPreset(startOffsetHours: number, endOffsetHours: number) {
    const now = Date.now();
    setStartsAtLocal(
      formatDateTimeLocalInTz(new Date(now + startOffsetHours * 3_600_000), storeTimezone)
    );
    setEndsAtLocal(
      formatDateTimeLocalInTz(new Date(now + endOffsetHours * 3_600_000), storeTimezone)
    );
  }

  function handleSelectVariant(nextVariantId: string) {
    setVariantId(nextVariantId);
    const meta = variantById.get(nextVariantId);
    if (meta && !editingId) {
      if (!title.trim()) setTitle(meta.productName);
      if (!imageUrl.trim() && meta.imageUrl) setImageUrl(meta.imageUrl);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!variantId) {
      setFeedback({ type: 'err', text: 'Please select a menu item variant.' });
      return;
    }

    const startDate = startsAtLocal.trim()
      ? parseDateTimeLocalInTz(startsAtLocal, storeTimezone)
      : null;
    if (startsAtLocal.trim() && !startDate) {
      setFeedback({ type: 'err', text: 'Invalid promotion start date & time.' });
      return;
    }

    const endDate = endsAtLocal.trim()
      ? parseDateTimeLocalInTz(endsAtLocal, storeTimezone)
      : null;
    if (endsAtLocal.trim() && !endDate) {
      setFeedback({ type: 'err', text: 'Invalid promotion end date & time.' });
      return;
    }

    if (startDate && endDate && endDate.getTime() <= startDate.getTime()) {
      setFeedback({ type: 'err', text: 'End date & time must be after the start date & time.' });
      return;
    }

    startTransition(async () => {
      const res = await upsertHomepagePromotionAction({
        id: editingId ?? undefined,
        enabled,
        title: title.trim() || selectedVariant?.productName || 'Special Promotion',
        subtitle: subtitle.trim(),
        badgeText: badgeText.trim() || 'FLASH PROMO',
        imageUrl: imageUrl.trim(),
        variantId,
        promoPriceCents: parsedPromoCents,
        quantity: Math.min(20, Math.max(1, Number(quantity) || 1)),
        startsAt: startDate ? startDate.toISOString() : null,
        endsAt: endDate ? endDate.toISOString() : null,
      });

      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error.message });
        return;
      }

      setPromotions(res.data.promotions);
      setClockTickMs(Date.now());
      resetForm();
      setFeedback({
        type: 'ok',
        text: editingId
          ? `Updated promotion "${res.data.promotion.title}".`
          : `Created promotion "${res.data.promotion.title}" live for the homepage.`,
      });
      router.refresh();
    });
  }

  function handleToggle(id: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await toggleHomepagePromotionAction({ id });
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error.message });
        return;
      }
      setPromotions(res.data.promotions);
      setClockTickMs(Date.now());
      setFeedback({
        type: 'ok',
        text: res.data.promotion.enabled
          ? `Enabled "${res.data.promotion.title}".`
          : `Disabled "${res.data.promotion.title}" — hidden from homepage.`,
      });
      router.refresh();
    });
  }

  function handleDelete(id: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteHomepagePromotionAction({ id });
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error.message });
        return;
      }
      setPromotions(res.data.promotions);
      if (editingId === id) resetForm();
      setFeedback({ type: 'ok', text: 'Promotion removed.' });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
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

      {/* Create / Edit Form */}
      <form
        onSubmit={handleSubmit}
        data-testid="promo-form"
        className="rounded-2xl border border-border-warm bg-white p-6 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BadgePercent className="h-5 w-5 text-ember" />
              <h2 className="font-display text-xl font-bold text-char">
                {editingId ? 'Edit Homepage Promotion' : 'Create Timed Homepage Promotion'}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-smoke">
              Displayed directly below the homepage Hero and above the Featured carousel when
              enabled. If the start time is in the future, it automatically shows{' '}
              <strong>Coming Soon</strong> with a live countdown until the timer window opens, then
              enables direct <strong>Add to Cart</strong> at the promotional price.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 rounded-lg border border-border-warm bg-cream px-3 py-1.5 text-xs font-bold text-smoke hover:text-char cursor-pointer"
            >
              <X className="h-3.5 w-3.5" /> Cancel Edit
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2">
            <label htmlFor="promo-variant-select" className="block text-xs font-semibold text-smoke">
              Linked Menu Item / Variant *
            </label>
            <select
              id="promo-variant-select"
              data-testid="promo-variant-select"
              required
              value={variantId}
              onChange={(e) => handleSelectVariant(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char focus:border-ember focus:outline-none"
            >
              {variantOptions.map((opt) => (
                <option key={opt.variantId} value={opt.variantId}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="promo-price-input" className="block text-xs font-semibold text-smoke">
              Promotional Price (AUD $) *
            </label>
            <input
              id="promo-price-input"
              data-testid="promo-price-input"
              type="number"
              step="0.01"
              min="0"
              required
              value={promoPriceDollars}
              onChange={(e) => setPromoPriceDollars(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-sm text-char focus:border-ember focus:outline-none"
            />
            {selectedVariant && savingsCents > 0 && (
              <p className="mt-1 text-[11px] font-bold text-herb">
                Regular {formatAUD(selectedVariant.priceCents)} · Saves {formatAUD(savingsCents)}
              </p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="promo-title-input" className="block text-xs font-semibold text-smoke">
              Promotion Title *
            </label>
            <input
              id="promo-title-input"
              data-testid="promo-title-input"
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Late-Night Flash Deal: Mixed Kebab Roll"
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char focus:border-ember focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="promo-badge-input" className="block text-xs font-semibold text-smoke">
              Stamp / Badge Text
            </label>
            <input
              id="promo-badge-input"
              data-testid="promo-badge-input"
              type="text"
              maxLength={40}
              value={badgeText}
              onChange={(e) => setBadgeText(e.target.value)}
              placeholder="FLASH PROMO"
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs uppercase text-char focus:border-ember focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="promo-subtitle-input" className="block text-xs font-semibold text-smoke">
              Subtitle / Description
            </label>
            <input
              id="promo-subtitle-input"
              data-testid="promo-subtitle-input"
              type="text"
              maxLength={320}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Limited-time drop — tap to add straight to your order while the timer lasts!"
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char focus:border-ember focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="promo-qty-input" className="block text-xs font-semibold text-smoke">
              Quantity Added
            </label>
            <input
              id="promo-qty-input"
              type="number"
              min="1"
              max="20"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-sm text-char focus:border-ember focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="promo-starts-input" className="block text-xs font-semibold text-smoke">
              Start Date &amp; Time ({storeTimezone})
            </label>
            <input
              id="promo-starts-input"
              data-testid="promo-starts-input"
              type="datetime-local"
              value={startsAtLocal}
              onChange={(e) => setStartsAtLocal(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char focus:border-ember focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="promo-ends-input" className="block text-xs font-semibold text-smoke">
              End Date &amp; Time ({storeTimezone})
            </label>
            <input
              id="promo-ends-input"
              data-testid="promo-ends-input"
              type="datetime-local"
              value={endsAtLocal}
              onChange={(e) => setEndsAtLocal(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char focus:border-ember focus:outline-none"
            />
          </div>

          <div className="flex flex-col justify-end">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => applyWindowPreset(0, 6)}
                className="rounded-lg border border-border-warm bg-cream px-2.5 py-1.5 text-[11px] font-semibold text-char hover:border-ember cursor-pointer"
              >
                Now → +6h
              </button>
              <button
                type="button"
                onClick={() => applyWindowPreset(5, 10)}
                className="rounded-lg border border-border-warm bg-cream px-2.5 py-1.5 text-[11px] font-semibold text-char hover:border-ember cursor-pointer"
              >
                +5h → +10h
              </button>
              <button
                type="button"
                onClick={() => applyWindowPreset(0, 24)}
                className="rounded-lg border border-border-warm bg-cream px-2.5 py-1.5 text-[11px] font-semibold text-char hover:border-ember cursor-pointer"
              >
                24h Flash
              </button>
              {(startsAtLocal || endsAtLocal) && (
                <button
                  type="button"
                  onClick={() => {
                    setStartsAtLocal('');
                    setEndsAtLocal('');
                  }}
                  className="rounded-lg border border-border-warm bg-white px-2.5 py-1.5 text-[11px] font-semibold text-smoke hover:text-chilli cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <AdminImageUploadField
              label="Promotion Photo"
              value={imageUrl}
              onChange={setImageUrl}
              presets={PROMO_IMAGE_PRESETS}
              disabled={isPending}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-warm pt-4">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-char cursor-pointer">
            <input
              type="checkbox"
              data-testid="promo-enabled-checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-ember"
            />
            Enable &amp; show on homepage (shows &ldquo;Coming Soon&rdquo; before start time)
          </label>

          <button
            type="submit"
            data-testid="promo-save-btn"
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-xl bg-ember px-5 py-2.5 text-sm font-bold text-cream hover:bg-ember-dark disabled:opacity-60 cursor-pointer"
          >
            {editingId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {isPending ? 'Saving…' : editingId ? 'Save Promotion' : 'Add Homepage Promotion'}
          </button>
        </div>
      </form>

      {/* Promotions List */}
      <div className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-char">
            Homepage Promotions ({promotions.length})
          </h2>
          <span className="text-xs text-smoke">
            Store time: {formatStoreDateTime(new Date(clockTickMs), storeTimezone)}
          </span>
        </div>

        {promotions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border-warm bg-cream/40 p-6 text-center text-sm text-smoke">
            No homepage promotions yet. Create one above to display a timed promotion stamp below
            the homepage Hero.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {promotions.map((p) => {
              const status = resolvePromotionStatus(p, new Date(clockTickMs));
              const vMeta = variantById.get(p.variantId);
              return (
                <div
                  key={p.id}
                  data-testid={`promo-list-card-${p.id}`}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-border-warm bg-cream/40"
                >
                  <div>
                    <div className="relative h-32 w-full bg-char">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.imageUrl || vMeta?.imageUrl || '/images/hero-grill.jpg'}
                        alt={p.title}
                        className="h-full w-full object-cover"
                      />
                      <span
                        className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-extrabold uppercase ${
                          status === 'LIVE'
                            ? 'bg-herb text-cream'
                            : status === 'COMING_SOON'
                              ? 'bg-saffron text-char'
                              : status === 'EXPIRED'
                                ? 'bg-char/85 text-cream/80'
                                : 'bg-smoke text-cream'
                        }`}
                      >
                        {status === 'LIVE'
                          ? 'LIVE NOW'
                          : status === 'COMING_SOON'
                            ? 'COMING SOON'
                            : status}
                      </span>
                      <span className="absolute bottom-2 right-2 rounded-lg bg-char/90 px-2.5 py-1 font-mono text-sm font-extrabold text-saffron tabular-nums">
                        {formatAUD(p.promoPriceCents)}
                      </span>
                    </div>

                    <div className="p-4 space-y-1.5">
                      <p className="font-mono text-[10px] font-bold uppercase text-ember">
                        {p.badgeText}
                      </p>
                      <h3 className="font-display text-lg font-bold text-char leading-tight">
                        {p.title}
                      </h3>
                      {vMeta && (
                        <p className="text-xs font-medium text-smoke">
                          {p.quantity}× {vMeta.productName} ({vMeta.variantName}) · Regular{' '}
                          <span className="line-through">{formatAUD(vMeta.priceCents)}</span>
                        </p>
                      )}
                      {(p.startsAt || p.endsAt) && (
                        <p className="flex items-start gap-1 text-[11px] text-smoke pt-1">
                          <Clock className="h-3.5 w-3.5 shrink-0 text-ember mt-0.5" />
                          <span>
                            {p.startsAt ? formatStoreDateTime(p.startsAt, storeTimezone) : 'Now'} →{' '}
                            {p.endsAt ? formatStoreDateTime(p.endsAt, storeTimezone) : 'No end'}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-warm bg-white px-3.5 py-2.5 text-xs">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleToggle(p.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                        p.enabled
                          ? 'bg-herb/15 text-herb hover:bg-herb/25'
                          : 'bg-char/10 text-smoke hover:bg-char/20'
                      }`}
                    >
                      <Power className="h-3 w-3" />
                      {p.enabled ? 'Enabled' : 'Paused'}
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => startEdit(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border-warm bg-cream px-2 py-1 font-semibold text-char hover:border-ember cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" /> Edit
                      </button>
                      <button
                        type="button"
                        data-testid="promo-delete-btn"
                        disabled={isPending}
                        onClick={() => handleDelete(p.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-chilli/30 bg-chilli/5 px-2 py-1 font-semibold text-chilli hover:bg-chilli/15 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
