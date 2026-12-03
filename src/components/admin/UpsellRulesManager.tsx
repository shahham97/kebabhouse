'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles, Plus, Power, Trash2 } from 'lucide-react';
import {
  createUpsellRuleAction,
  toggleUpsellRuleAction,
  deleteUpsellRuleAction,
} from '@/modules/admin/actions';
import { formatAUD } from '@/lib/money';

export interface AdminUpsellRuleItem {
  id: string;
  title: string;
  badgeText: string;
  triggerCategoryId: string | null;
  triggerCategoryName: string | null;
  triggerProductId: string | null;
  triggerProductName: string | null;
  offerVariantId: string;
  offerLabel: string;
  regularPriceCents: number;
  offerPriceCents: number;
  savingsCents: number;
  active: boolean;
}

interface UpsellRulesManagerProps {
  upsellRules: AdminUpsellRuleItem[];
  categories: Array<{ id: string; name: string }>;
  products: Array<{
    id: string;
    name: string;
    categoryId: string;
    variants: Array<{ id: string; name: string; priceCents: number }>;
  }>;
}

export function UpsellRulesManager({
  upsellRules,
  categories,
  products,
}: UpsellRulesManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const allVariantOptions = useMemo(
    () =>
      products.flatMap((p) =>
        p.variants.map((v) => ({
          id: v.id,
          label: `${p.name} (${v.name}) — Reg ${formatAUD(v.priceCents)}`,
          priceCents: v.priceCents,
        }))
      ),
    [products]
  );

  const [triggerMode, setTriggerMode] = useState<'category' | 'product'>('category');
  const [triggerCategoryId, setTriggerCategoryId] = useState(categories[0]?.id ?? '');
  const [triggerProductId, setTriggerProductId] = useState(products[0]?.id ?? '');
  const [offerVariantId, setOfferVariantId] = useState(allVariantOptions[0]?.id ?? '');
  const [offerPriceDollars, setOfferPriceDollars] = useState('5.00');
  const [title, setTitle] = useState('Save $2 and add a Bread for just $5');
  const [badgeText, setBadgeText] = useState('SAVE $2');

  const selectedOffer = allVariantOptions.find((v) => v.id === offerVariantId);
  const previewSavingsCents = selectedOffer
    ? Math.max(0, selectedOffer.priceCents - Math.round((Number(offerPriceDollars) || 0) * 100))
    : 0;

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createUpsellRuleAction({
        title,
        badgeText,
        triggerCategoryId: triggerMode === 'category' ? triggerCategoryId : null,
        triggerProductId: triggerMode === 'product' ? triggerProductId : null,
        offerVariantId,
        offerPriceCents: Math.max(0, Math.round((Number(offerPriceDollars) || 0) * 100)),
        active: true,
      });
      if (res.ok) {
        setFeedback({ type: 'ok', text: `Paired upsell "${res.data.name}" created.` });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  }

  function handleToggle(id: string) {
    startTransition(async () => {
      const res = await toggleUpsellRuleAction({ id });
      if (res.ok) {
        setFeedback({
          type: 'ok',
          text: `"${res.data.name}" is now ${res.data.active ? 'active' : 'disabled'}.`,
        });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      const res = await deleteUpsellRuleAction({ id });
      if (res.ok) {
        setFeedback({ type: 'ok', text: `Deleted upsell "${res.data.name}".` });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  }

  return (
    <section
      id="paired-upsells"
      className="space-y-5 rounded-2xl border border-border-warm bg-white p-5 shadow-xs"
    >
      <div className="flex items-center gap-2.5 border-b border-border-warm pb-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-saffron/20 text-ember">
          <Sparkles className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-display text-2xl font-bold text-char">
            Paired Item Add-On Upsells (e.g., Dip → Bread for $5)
          </h2>
          <p className="text-xs text-smoke">
            Prompt customers with a discounted companion item right when they open a qualifying
            category or product. Discount is enforced server-side at checkout.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'border-herb/30 bg-herb/10 text-herb'
              : 'border-chilli/30 bg-chilli/10 text-chilli'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-border-warm bg-cream/60 p-4 space-y-3"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="space-y-1">
            <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
              Trigger Type
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setTriggerMode('category')}
                className={`rounded-lg py-1.5 text-xs font-semibold cursor-pointer ${
                  triggerMode === 'category'
                    ? 'bg-char text-cream'
                    : 'border border-border-warm bg-white text-char'
                }`}
              >
                Whole Category
              </button>
              <button
                type="button"
                onClick={() => setTriggerMode('product')}
                className={`rounded-lg py-1.5 text-xs font-semibold cursor-pointer ${
                  triggerMode === 'product'
                    ? 'bg-char text-cream'
                    : 'border border-border-warm bg-white text-char'
                }`}
              >
                Single Product
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
              When Customer Selects
            </label>
            {triggerMode === 'category' ? (
              <select
                value={triggerCategoryId}
                onChange={(e) => setTriggerCategoryId(e.target.value)}
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-xs font-semibold text-char"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={triggerProductId}
                onChange={(e) => setTriggerProductId(e.target.value)}
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-xs font-semibold text-char"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
              Offer Companion Add-On
            </label>
            <select
              value={offerVariantId}
              onChange={(e) => setOfferVariantId(e.target.value)}
              className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-xs font-semibold text-char"
            >
              {allVariantOptions.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-6 space-y-1">
            <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
              Offer Prompt Headline
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Save $2 and add a Bread for just $5"
              className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-xs text-char"
            />
          </div>
          <div className="md:col-span-3 space-y-1">
            <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
              Promo Price (AUD)
            </label>
            <input
              type="number"
              step="0.10"
              min="0"
              required
              value={offerPriceDollars}
              onChange={(e) => setOfferPriceDollars(e.target.value)}
              className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 font-mono text-xs text-char"
            />
          </div>
          <div className="md:col-span-3 space-y-1">
            <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
              Badge Text
            </label>
            <input
              type="text"
              value={badgeText}
              onChange={(e) => setBadgeText(e.target.value)}
              placeholder="SAVE $2"
              className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-xs text-char"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="font-mono text-xs text-herb font-semibold">
            {previewSavingsCents > 0
              ? `Customer saves ${formatAUD(previewSavingsCents)} automatically when paired.`
              : 'Set promo price lower than regular price to show savings.'}
          </span>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center gap-1.5 rounded-xl bg-ember px-4 py-2 text-xs font-semibold text-cream hover:bg-ember-dark disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Upsell Deal
          </button>
        </div>
      </form>

      {/* Active & Inactive Rules List */}
      {upsellRules.length === 0 ? (
        <p className="text-center text-xs text-smoke py-4">No paired upsell rules configured yet.</p>
      ) : (
        <div className="space-y-2.5">
          {upsellRules.map((rule) => (
            <div
              key={rule.id}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 ${
                rule.active
                  ? 'border-border-warm bg-cream/40'
                  : 'border-red-200 bg-red-50/40 opacity-75'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-saffron px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase text-char">
                    {rule.badgeText}
                  </span>
                  <span className="font-semibold text-sm text-char">{rule.title}</span>
                </div>
                <div className="font-mono text-xs text-smoke">
                  Trigger:{' '}
                  <strong className="text-char">
                    {rule.triggerProductName
                      ? `Product: ${rule.triggerProductName}`
                      : `Category: ${rule.triggerCategoryName}`}
                  </strong>{' '}
                  → Offer: <strong className="text-char">{rule.offerLabel}</strong> at{' '}
                  <strong className="text-ember">{formatAUD(rule.offerPriceCents)}</strong>{' '}
                  <span className="line-through opacity-70">
                    {formatAUD(rule.regularPriceCents)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleToggle(rule.id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                    rule.active
                      ? 'border-herb/40 bg-herb/10 text-herb'
                      : 'border-border-warm bg-white text-smoke'
                  }`}
                >
                  <Power className="h-3.5 w-3.5" />
                  {rule.active ? 'Active' : 'Disabled'}
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleDelete(rule.id)}
                  aria-label={`Delete ${rule.title}`}
                  className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
