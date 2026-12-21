'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Power, Save, Trash2, Utensils } from 'lucide-react';
import { formatAUD } from '@/lib/money';
import {
  createMealUpsellOptionAction,
  deleteMealUpsellOptionAction,
  saveMealUpsellConfigAction,
  toggleMealUpsellOptionAction,
} from '@/modules/meal-upsell/actions';
import {
  MEAL_UPSELL_GROUP_TAGS,
  type AdminMealUpsellData,
  type MealUpsellGroupTag,
} from '@/modules/meal-upsell/types';

interface MealUpsellManagerProps {
  data: AdminMealUpsellData;
}

export function MealUpsellManager({ data }: MealUpsellManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Config form state
  const [enabled, setEnabled] = useState(data.config.enabled);
  const [badgeText, setBadgeText] = useState(data.config.badgeText);
  const [title, setTitle] = useState(data.config.title);
  const [subtitle, setSubtitle] = useState(data.config.subtitle);
  const [frequency, setFrequency] = useState<'EVERY_ELIGIBLE_ADD' | 'ONCE_PER_SESSION'>(
    data.config.frequency
  );
  const [excludedCategoryIds, setExcludedCategoryIds] = useState<string[]>(
    data.config.excludedCategoryIds
  );
  const [mealModifierGroupIds, setMealModifierGroupIds] = useState<string[]>(
    data.config.mealModifierGroupIds
  );

  // New option form state
  const allVariantOptions = useMemo(
    () =>
      data.products.flatMap((p) =>
        p.variants.map((v) => ({
          id: v.id,
          label: `${p.name} (${v.name}) — Reg ${formatAUD(v.priceCents)}`,
          priceCents: v.priceCents,
        }))
      ),
    [data.products]
  );

  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [optBadgeText, setOptBadgeText] = useState('');
  const [groupTag, setGroupTag] = useState<MealUpsellGroupTag>('MEAL');
  const [offerVariantId, setOfferVariantId] = useState(allVariantOptions[0]?.id ?? '');
  const [secondaryVariantId, setSecondaryVariantId] = useState('');
  const [offerPriceDollars, setOfferPriceDollars] = useState('5.00');

  const selectedPrimary = allVariantOptions.find((v) => v.id === offerVariantId);
  const selectedSecondary = allVariantOptions.find((v) => v.id === secondaryVariantId);
  const previewRegularCents =
    (selectedPrimary?.priceCents ?? 0) + (selectedSecondary?.priceCents ?? 0);
  const previewOfferCents = Math.max(0, Math.round((Number(offerPriceDollars) || 0) * 100));
  const previewSavingsCents = Math.max(0, previewRegularCents - previewOfferCents);

  function toggleCategoryId(id: string) {
    setExcludedCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleModifierGroupId(id: string) {
    setMealModifierGroupIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveMealUpsellConfigAction({
        enabled,
        badgeText,
        title,
        subtitle,
        frequency,
        excludedCategoryIds,
        excludedProductIds: data.config.excludedProductIds,
        mealModifierGroupIds,
      });
      if (res.ok) {
        setFeedback({ type: 'ok', text: 'Make-It-a-Meal pop-up settings saved.' });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  }

  function handleCreateOption(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createMealUpsellOptionAction({
        label,
        description,
        badgeText: optBadgeText,
        groupTag,
        offerVariantId,
        secondaryVariantId: secondaryVariantId || null,
        offerPriceCents: previewOfferCents,
        active: true,
      });
      if (res.ok) {
        setLabel('');
        setDescription('');
        setOptBadgeText('');
        setSecondaryVariantId('');
        setFeedback({ type: 'ok', text: `Created pop-up option "${res.data.label}".` });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  }

  function handleToggleOption(id: string) {
    startTransition(async () => {
      const res = await toggleMealUpsellOptionAction({ id });
      if (res.ok) {
        setFeedback({
          type: 'ok',
          text: `"${res.data.label}" is now ${res.data.active ? 'active' : 'disabled'}.`,
        });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  }

  function handleDeleteOption(id: string) {
    startTransition(async () => {
      const res = await deleteMealUpsellOptionAction({ id });
      if (res.ok) {
        setFeedback({ type: 'ok', text: `Deleted option "${res.data.label}".` });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  }

  return (
    <div className="space-y-6" data-testid="meal-upsell-manager">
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

      {/* 1. Pop-up Settings */}
      <section className="space-y-5 rounded-2xl border border-border-warm bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2.5 border-b border-border-warm pb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-saffron/20 text-ember">
            <Utensils className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold text-char">
              Make-It-a-Meal Cart Pop-up Settings
            </h2>
            <p className="text-xs text-smoke">
              Automatically prompt customers to add hot chips, drinks, or water whenever they add an
              eligible main item without a meal deal.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveConfig} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="flex items-center justify-between rounded-xl border border-border-warm bg-cream/60 px-4 py-3 cursor-pointer">
              <div>
                <p className="text-sm font-bold text-char">Enable Cart Pop-up</p>
                <p className="text-xs text-smoke">Show modal after adding eligible menu items</p>
              </div>
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="h-5 w-5 accent-ember cursor-pointer"
              />
            </label>

            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
                Trigger Frequency
              </label>
              <select
                value={frequency}
                onChange={(e) =>
                  setFrequency(e.target.value as 'EVERY_ELIGIBLE_ADD' | 'ONCE_PER_SESSION')
                }
                className="w-full rounded-xl border border-border-warm bg-white px-3 py-2.5 text-xs font-semibold text-char"
              >
                <option value="EVERY_ELIGIBLE_ADD">Every Eligible Item Added (Recommended)</option>
                <option value="ONCE_PER_SESSION">Once Per Browser Session</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-3 space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
                Badge Text
              </label>
              <input
                type="text"
                required
                value={badgeText}
                onChange={(e) => setBadgeText(e.target.value)}
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-xs text-char"
              />
            </div>

            <div className="md:col-span-4 space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
                Pop-up Headline
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-xs text-char"
              />
            </div>

            <div className="md:col-span-5 space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
                Pop-up Subtitle
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-xs text-char"
              />
            </div>
          </div>

          {/* Excluded Categories */}
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-smoke">
              Excluded Categories (Adding items from these categories will NOT trigger the pop-up)
            </p>
            <div className="flex flex-wrap gap-2">
              {data.categories.map((cat) => {
                const checked = excludedCategoryIds.includes(cat.id);
                return (
                  <label
                    key={cat.id}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer transition ${
                      checked
                        ? 'border-char bg-char text-cream'
                        : 'border-border-warm bg-cream/60 text-char hover:border-char'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCategoryId(cat.id)}
                      className="sr-only"
                    />
                    <span>{cat.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Meal Modifier Groups */}
          {data.modifierGroups.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-smoke">
                Meal Modifier Groups (Skip pop-up if customer already selected an option from these
                groups)
              </p>
              <div className="flex flex-wrap gap-2">
                {data.modifierGroups.map((mg) => {
                  const checked = mealModifierGroupIds.includes(mg.id);
                  return (
                    <label
                      key={mg.id}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer transition ${
                        checked
                          ? 'border-ember bg-ember text-cream'
                          : 'border-border-warm bg-cream/60 text-char hover:border-ember'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleModifierGroupId(mg.id)}
                        className="sr-only"
                      />
                      <span>{mg.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-char px-4 py-2 text-xs font-bold text-cream hover:bg-char-soft disabled:opacity-50 transition cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              Save Pop-up Settings
            </button>
          </div>
        </form>
      </section>

      {/* 2. Meal Upsell Options */}
      <section className="space-y-5 rounded-2xl border border-border-warm bg-white p-5 shadow-xs">
        <div className="border-b border-border-warm pb-3">
          <h3 className="font-display text-xl font-bold text-char">
            Pop-up Add-On &amp; Meal Options ({data.options.length})
          </h3>
          <p className="text-xs text-smoke">
            Configure single add-ons (Chips, Water, Can Drink) or 2-item meal combos (Primary +
            Secondary variant) with server-enforced promo pricing.
          </p>
        </div>

        <form
          onSubmit={handleCreateOption}
          className="rounded-xl border border-border-warm bg-cream/60 p-4 space-y-3"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
                Display Label
              </label>
              <input
                type="text"
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Make It a Meal (Chips + Can Drink)"
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-xs text-char"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
                Group Tag
              </label>
              <select
                value={groupTag}
                onChange={(e) => setGroupTag(e.target.value as MealUpsellGroupTag)}
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-xs font-semibold text-char"
              >
                {MEAL_UPSELL_GROUP_TAGS.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
                Badge Text (Optional)
              </label>
              <input
                type="text"
                value={optBadgeText}
                onChange={(e) => setOptBadgeText(e.target.value)}
                placeholder="BEST VALUE"
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-xs text-char"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
                Primary Variant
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

            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
                Secondary Variant (Optional — for 2-Item Combos)
              </label>
              <select
                value={secondaryVariantId}
                onChange={(e) => setSecondaryVariantId(e.target.value)}
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-xs font-semibold text-char"
              >
                <option value="">None (Single Item Add-On)</option>
                {allVariantOptions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12 items-end">
            <div className="md:col-span-6 space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
                Short Description (Optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Crispy regular hot chips paired with an ice-cold drink."
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-xs text-char"
              />
            </div>

            <div className="md:col-span-3 space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
                Promo Price (AUD)
              </label>
              <input
                type="number"
                step="0.50"
                min="0"
                required
                value={offerPriceDollars}
                onChange={(e) => setOfferPriceDollars(e.target.value)}
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 font-mono text-xs font-bold text-char"
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={isPending || !offerVariantId}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-ember px-4 py-2 text-xs font-bold text-cream hover:bg-ember-dark disabled:opacity-50 transition cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Option
              </button>
            </div>
          </div>

          {previewRegularCents > 0 && (
            <p className="text-[11px] text-smoke">
              Regular value: <strong className="font-mono">{formatAUD(previewRegularCents)}</strong>{' '}
              · Promo price:{' '}
              <strong className="font-mono text-ember">{formatAUD(previewOfferCents)}</strong>
              {previewSavingsCents > 0 && (
                <>
                  {' '}
                  · Customer saves{' '}
                  <strong className="font-mono text-herb">{formatAUD(previewSavingsCents)}</strong>
                </>
              )}
            </p>
          )}
        </form>

        {/* Configured options list */}
        <div className="space-y-2.5">
          {data.options.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border-warm p-6 text-center text-xs text-smoke">
              No Make-It-a-Meal pop-up options configured yet. Add one above to activate the pop-up.
            </p>
          ) : (
            data.options.map((opt) => (
              <div
                key={opt.id}
                data-testid="admin-meal-upsell-row"
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 ${
                  opt.active
                    ? 'border-border-warm bg-white'
                    : 'border-border-warm/60 bg-cream/50 opacity-70'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-char px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-saffron">
                      {opt.groupTag}
                    </span>
                    {opt.badgeText && (
                      <span className="rounded-md bg-saffron/25 px-2 py-0.5 text-[10px] font-bold uppercase text-ember-dark">
                        {opt.badgeText}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        opt.active ? 'bg-herb/15 text-herb' : 'bg-smoke/15 text-smoke'
                      }`}
                    >
                      {opt.active ? 'Active' : 'Paused'}
                    </span>
                  </div>

                  <p className="font-display text-base font-bold text-char">{opt.label}</p>
                  <p className="text-xs text-smoke">
                    {opt.primaryLabel}
                    {opt.secondaryLabel ? ` + ${opt.secondaryLabel}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    {opt.savingsCents > 0 && (
                      <p className="font-mono text-[11px] text-smoke line-through">
                        {formatAUD(opt.regularPriceCents)}
                      </p>
                    )}
                    <p className="font-mono text-sm font-extrabold text-ember">
                      {formatAUD(opt.offerPriceCents)}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleToggleOption(opt.id)}
                    title={opt.active ? 'Pause option' : 'Activate option'}
                    className="rounded-lg border border-border-warm bg-cream px-2.5 py-1.5 text-xs font-semibold text-char hover:border-char transition cursor-pointer"
                  >
                    <Power className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleDeleteOption(opt.id)}
                    title="Delete option"
                    className="rounded-lg border border-chilli/30 bg-chilli/5 px-2.5 py-1.5 text-xs font-semibold text-chilli hover:bg-chilli/15 transition cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
