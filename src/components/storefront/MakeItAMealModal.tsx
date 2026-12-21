'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Check, CupSoda, Droplets, Flame, Plus, Sparkles, Utensils, X } from 'lucide-react';
import { formatAUD } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { MealUpsellPopupConfig } from '@/lib/store-config';
import type { MealUpsellGroupTag, PublicMealUpsellOption } from '@/modules/meal-upsell/types';

export interface MakeItAMealAddedItemSummary {
  productName: string;
  variantName: string;
  quantity: number;
}

interface MakeItAMealModalProps {
  config: MealUpsellPopupConfig;
  options: PublicMealUpsellOption[];
  addedItem: MakeItAMealAddedItemSummary;
  onConfirm: (selectedOptions: PublicMealUpsellOption[]) => void;
  onDismiss: () => void;
}

const GROUP_TAG_META: Record<
  MealUpsellGroupTag,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  MEAL: { label: 'Meal Combo', icon: Utensils },
  CHIPS: { label: 'Hot Chips', icon: Flame },
  DRINK: { label: 'Cold Drink', icon: CupSoda },
  WATER: { label: 'Water', icon: Droplets },
  EXTRA: { label: 'Extra', icon: Plus },
};

export function MakeItAMealModal({
  config,
  options,
  addedItem,
  onConfirm,
  onDismiss,
}: MakeItAMealModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onDismiss();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onDismiss]);

  const selectedOptions = useMemo(
    () => options.filter((o) => selectedIds.includes(o.id)),
    [options, selectedIds]
  );

  const selectedTotalCents = useMemo(
    () => selectedOptions.reduce((sum, o) => sum + o.offerPriceCents, 0),
    [selectedOptions]
  );

  function toggleOption(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="make-it-a-meal-title"
      data-testid="make-it-a-meal-modal"
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-char/70 p-0 sm:p-4 backdrop-blur-[2px]"
    >
      <div className="fixed inset-0" onClick={onDismiss} aria-hidden="true" />

      <div className="relative z-10 flex max-h-[90vh] w-full sm:max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-border-warm bg-cream shadow-2xl">
        {/* Header */}
        <div className="relative bg-char px-5 py-5 text-cream border-b border-saffron/20">
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close Make It a Meal pop-up"
            className="absolute right-4 top-4 rounded-full p-1.5 text-cream/70 transition hover:bg-char-soft hover:text-cream cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-saffron/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-saffron">
            <Sparkles className="h-3.5 w-3.5" />
            {config.badgeText}
          </div>

          <h2
            id="make-it-a-meal-title"
            className="mt-2 font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-cream"
          >
            {config.title}
          </h2>
          {config.subtitle && (
            <p className="mt-1 text-xs sm:text-sm text-cream/80">{config.subtitle}</p>
          )}

          <div className="mt-3 inline-flex items-center gap-2 rounded-xl bg-char-soft/90 px-3 py-1.5 text-xs text-cream/90 border border-cream/10">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-herb text-cream">
              <Check className="h-3 w-3" />
            </span>
            <span>
              Added:{' '}
              <strong className="font-semibold text-saffron">
                {addedItem.quantity > 1 ? `${addedItem.quantity}× ` : ''}
                {addedItem.productName}
              </strong>{' '}
              <span className="text-cream/70">({addedItem.variantName})</span>
            </span>
          </div>
        </div>

        {/* Options list */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5">
          {options.map((opt) => {
            const isSelected = selectedIds.includes(opt.id);
            const meta = GROUP_TAG_META[opt.groupTag] ?? GROUP_TAG_META.MEAL;
            const Icon = meta.icon;

            return (
              <button
                key={opt.id}
                type="button"
                data-testid="meal-upsell-option"
                data-group-tag={opt.groupTag}
                aria-pressed={isSelected}
                onClick={() => toggleOption(opt.id)}
                className={cn(
                  'group flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition cursor-pointer',
                  isSelected
                    ? 'border-ember bg-ember/5 ring-2 ring-ember/25 shadow-xs'
                    : 'border-border-warm bg-white hover:border-ember/50 hover:bg-cream-deep/40'
                )}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={cn(
                      'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition',
                      isSelected
                        ? 'border-ember bg-ember text-cream'
                        : 'border-border-warm bg-cream-deep text-ember'
                    )}
                  >
                    {isSelected ? <Check className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-cream-deep px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-smoke">
                        {meta.label}
                      </span>
                      {opt.badgeText && (
                        <span className="rounded-md bg-saffron px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-char">
                          {opt.badgeText}
                        </span>
                      )}
                    </div>

                    <p className="mt-1 font-display text-base font-bold text-char leading-snug">
                      {opt.label}
                    </p>

                    {opt.description && (
                      <p className="mt-0.5 text-xs text-smoke line-clamp-2">{opt.description}</p>
                    )}

                    {opt.secondaryVariant && (
                      <p className="mt-1 text-[11px] font-medium text-smoke">
                        Includes {opt.primaryVariant.productName} ({opt.primaryVariant.variantName})
                        {' + '}
                        {opt.secondaryVariant.productName} ({opt.secondaryVariant.variantName})
                      </p>
                    )}
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  {opt.savingsCents > 0 && (
                    <p className="font-mono text-xs text-smoke line-through tabular-nums">
                      {formatAUD(opt.regularPriceCents)}
                    </p>
                  )}
                  <p className="font-mono text-base font-extrabold text-ember tabular-nums">
                    +{formatAUD(opt.offerPriceCents)}
                  </p>
                  {opt.savingsCents > 0 && (
                    <p className="text-[10px] font-bold uppercase text-herb">
                      Save {formatAUD(opt.savingsCents)}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="border-t border-border-warm bg-white px-5 py-4 space-y-2.5">
          <button
            type="button"
            data-testid="meal-upsell-add-btn"
            disabled={selectedOptions.length === 0}
            onClick={() => onConfirm(selectedOptions)}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-ember px-5 py-3 text-sm font-bold text-cream shadow-md shadow-ember/25 transition hover:bg-ember-dark disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {selectedOptions.length > 0
              ? `Add Selected to Order (+${formatAUD(selectedTotalCents)})`
              : 'Select an Option Above to Add'}
          </button>

          <button
            type="button"
            data-testid="meal-upsell-dismiss-btn"
            onClick={onDismiss}
            className="w-full rounded-full border border-border-warm bg-cream px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-smoke transition hover:border-char hover:text-char cursor-pointer"
          >
            No Thanks, Just My Item
          </button>
        </div>
      </div>
    </div>
  );
}
