'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Flame,
  Leaf,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { formatAUD } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { ResolvedDealChoice, ResolvedDealPlan, ResolvedDealStep } from '@/lib/deal-builder';
import { useCartActions } from './CartProvider';

interface DealBuilderModalProps {
  plan: ResolvedDealPlan | null;
  onClose: () => void;
}

type ChoiceFilter = 'ALL' | 'BEST_SELLERS' | 'VEG' | 'SPICY';

export function DealBuilderModal({ plan, onClose }: DealBuilderModalProps) {
  const { addDealBundle } = useCartActions();
  const [stepIndex, setStepIndex] = useState(0);
  // Map of step.id -> array of selected choiceIds (length === count selected, supports duplicates)
  const [selectionsByStep, setSelectionsByStep] = useState<Record<string, string[]>>({});
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ChoiceFilter>('ALL');

  useEffect(() => {
    if (!plan) return;
    setStepIndex(0);
    setSearch('');
    setFilter('ALL');
    const initial: Record<string, string[]> = {};
    for (const step of plan.allSteps) {
      if (step.isAutoIncluded && step.choices[0]) {
        initial[step.id] = Array.from({ length: step.requiredQty }, () => step.choices[0]!.choiceId);
      } else {
        initial[step.id] = [];
      }
    }
    setSelectionsByStep(initial);
  }, [plan]);

  useEffect(() => {
    if (!plan) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [plan, onClose]);

  const interactiveSteps = plan?.interactiveSteps ?? [];
  const autoIncludedSteps = plan?.autoIncludedSteps ?? [];
  const currentStep: ResolvedDealStep | null = interactiveSteps[stepIndex] ?? null;

  const filteredChoices = useMemo(() => {
    if (!currentStep) return [];
    const q = search.trim().toLowerCase();
    return currentStep.choices.filter((choice) => {
      if (filter === 'BEST_SELLERS' && !choice.isBestSeller) return false;
      if (filter === 'VEG' && !choice.tags.includes('veg')) return false;
      if (filter === 'SPICY' && choice.spicyLevel <= 0 && !choice.tags.includes('spicy')) return false;
      if (!q) return true;
      return (
        choice.displayLabel.toLowerCase().includes(q) ||
        choice.displaySubtitle.toLowerCase().includes(q) ||
        choice.productName.toLowerCase().includes(q) ||
        choice.variantName.toLowerCase().includes(q)
      );
    });
  }, [currentStep, search, filter]);

  if (!plan) return null;

  const showSearchAndFilters = Boolean(currentStep && currentStep.choices.length > 8);
  const currentSelected = currentStep ? (selectionsByStep[currentStep.id] ?? []) : [];
  const currentStepComplete = !currentStep || currentSelected.length === currentStep.requiredQty;
  const isLastStep = interactiveSteps.length === 0 || stepIndex >= interactiveSteps.length - 1;

  const allStepsComplete = plan.allSteps.every((step) => {
    const picked = selectionsByStep[step.id] ?? [];
    return picked.length === step.requiredQty;
  });

  function selectSingleChoice(step: ResolvedDealStep, choiceId: string) {
    setSelectionsByStep((prev) => ({
      ...prev,
      [step.id]: [choiceId],
    }));
  }

  function adjustChoiceCount(step: ResolvedDealStep, choiceId: string, delta: 1 | -1) {
    setSelectionsByStep((prev) => {
      const current = prev[step.id] ?? [];
      if (delta === 1) {
        if (current.length >= step.requiredQty) return prev;
        if (!step.allowDuplicates && current.includes(choiceId)) return prev;
        return { ...prev, [step.id]: [...current, choiceId] };
      }
      const idx = current.lastIndexOf(choiceId);
      if (idx === -1) return prev;
      const next = [...current];
      next.splice(idx, 1);
      return { ...prev, [step.id]: next };
    });
  }

  function toggleMultiChoiceCard(step: ResolvedDealStep, choiceId: string) {
    if (step.requiredQty === 1) {
      selectSingleChoice(step, choiceId);
      return;
    }
    const current = selectionsByStep[step.id] ?? [];
    if (!step.allowDuplicates) {
      if (current.includes(choiceId)) {
        adjustChoiceCount(step, choiceId, -1);
      } else if (current.length < step.requiredQty) {
        adjustChoiceCount(step, choiceId, 1);
      }
      return;
    }
    // With duplicates allowed, tapping card adds 1 up to limit
    if (current.length < step.requiredQty) {
      adjustChoiceCount(step, choiceId, 1);
    }
  }

  function handleNextOrFinish(e: React.MouseEvent<HTMLButtonElement>) {
    if (!plan) return;
    if (!isLastStep) {
      if (!currentStepComplete) return;
      setSearch('');
      setFilter('ALL');
      setStepIndex((i) => Math.min(interactiveSteps.length - 1, i + 1));
      return;
    }

    if (!allStepsComplete) return;

    const lines: Array<{
      variantId: string;
      productId: string;
      categoryId?: string;
      productName: string;
      variantName: string;
      imageUrl: string | null;
      basePriceCents: number;
      modifiers: [];
      quantity: number;
      notes: string;
      hideSizeLabel?: boolean;
      portionNote?: string;
    }> = [];

    for (const step of plan.allSteps) {
      const choiceMap = new Map<string, ResolvedDealChoice>(
        step.choices.map((c) => [c.choiceId, c])
      );
      const pickedIds = selectionsByStep[step.id] ?? [];
      for (const cid of pickedIds) {
        const choice = choiceMap.get(cid);
        if (!choice) continue;
        lines.push({
          variantId: choice.variantId,
          productId: choice.productId,
          categoryId: choice.categoryId,
          productName: choice.displayLabel,
          variantName: choice.hideSizeLabel
            ? step.lockedSizeLabel || choice.variantName
            : choice.variantName,
          imageUrl: choice.imageUrl || plan.dealImageUrl || '/images/turkish-pizza.jpg',
          basePriceCents: choice.regularPriceCents,
          modifiers: [],
          quantity: 1,
          notes: choice.portionNote ? `${choice.portionNote}` : '',
        });
      }
    }

    const btnRect = e.currentTarget.getBoundingClientRect();
    addDealBundle(
      {
        dealId: plan.dealId,
        dealName: plan.dealName,
        dealPriceCents: plan.dealPriceCents,
        imageUrl: plan.dealImageUrl || '/images/turkish-pizza.jpg',
        lines,
      },
      {
        origin: {
          x: btnRect.left + btnRect.width / 2,
          y: btnRect.top + btnRect.height / 2,
        },
        skipMealPopup: true,
      }
    );
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-char/75 sm:items-center sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="deal-builder-title"
      data-testid="deal-builder-modal"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-saffron/40 bg-cream shadow-2xl">
        {/* Header */}
        <div className="relative shrink-0 bg-char px-4 sm:px-6 pt-4 sm:pt-5 pb-4 text-cream border-b border-saffron/25">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close deal builder"
            className="absolute right-3.5 top-3.5 flex h-9 w-9 items-center justify-center rounded-full bg-char-soft text-cream/80 hover:bg-ember hover:text-cream transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="flex items-start gap-3.5 pr-10">
            {plan.dealImageUrl && (
              <div className="relative hidden sm:block h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-saffron/35 bg-char-soft">
                <Image
                  src={plan.dealImageUrl}
                  alt={plan.dealName}
                  fill
                  className="object-cover"
                  sizes="64px"
                />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-saffron px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-char">
                  <Sparkles className="h-3 w-3" /> {plan.dealBadgeText}
                </span>
                <span className="font-mono text-base font-extrabold text-saffron tabular-nums">
                  {formatAUD(plan.dealPriceCents)}
                </span>
              </div>
              <h2
                id="deal-builder-title"
                className="mt-1 font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-cream leading-tight"
              >
                {plan.dealName}
              </h2>
              {plan.dealDescription && (
                <p className="mt-0.5 text-xs sm:text-sm text-cream/75 line-clamp-2">
                  {plan.dealDescription}
                </p>
              )}
            </div>
          </div>

          {/* Step progress tabs */}
          {interactiveSteps.length > 0 && (
            <div className="mt-4 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {interactiveSteps.map((step, idx) => {
                const pickedCount = (selectionsByStep[step.id] ?? []).length;
                const done = pickedCount === step.requiredQty;
                const active = idx === stepIndex;
                const canJump = idx <= stepIndex || interactiveSteps.slice(0, idx).every((s) => (selectionsByStep[s.id] ?? []).length === s.requiredQty);
                return (
                  <button
                    key={step.id}
                    type="button"
                    disabled={!canJump}
                    onClick={() => {
                      setSearch('');
                      setFilter('ALL');
                      setStepIndex(idx);
                    }}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition',
                      active
                        ? 'bg-ember text-cream shadow-sm'
                        : done
                          ? 'bg-herb/25 text-cream border border-herb/50 cursor-pointer'
                          : 'bg-char-soft text-cream/60 border border-cream/10',
                      !canJump && 'opacity-50 cursor-not-allowed'
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-extrabold',
                        done ? 'bg-herb text-cream' : active ? 'bg-saffron text-char' : 'bg-cream/15 text-cream'
                      )}
                    >
                      {done ? <Check className="h-2.5 w-2.5 stroke-[3]" /> : idx + 1}
                    </span>
                    <span className="max-w-[140px] truncate">{step.title}</span>
                    <span className="font-mono text-[10px] opacity-85 tabular-nums">
                      {pickedCount}/{step.requiredQty}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Auto-included strip */}
          {autoIncludedSteps.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {autoIncludedSteps.map((st) => {
                const item = st.choices[0];
                if (!item) return null;
                return (
                  <span
                    key={st.id}
                    className="inline-flex items-center gap-1 rounded-full bg-cream/10 border border-cream/15 px-2.5 py-0.5 text-[11px] font-semibold text-cream/90"
                  >
                    <Check className="h-3 w-3 text-saffron" />
                    Included: {st.requiredQty}× {item.displayLabel}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {/* Step Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          {currentStep ? (
            <>
              {/* Step Title & Counter */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-widest text-ember">
                    Step {stepIndex + 1} of {interactiveSteps.length}
                  </p>
                  <h3 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-char">
                    {currentStep.title}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  {currentStep.lockedSizeLabel && (
                    <span className="rounded-full border border-border-warm bg-white px-2.5 py-1 text-[11px] font-bold text-smoke">
                      {currentStep.lockedSizeLabel} · Included
                    </span>
                  )}
                  <span
                    data-testid="deal-step-counter"
                    className={cn(
                      'rounded-full px-3 py-1 font-mono text-xs font-extrabold tabular-nums',
                      currentStepComplete
                        ? 'bg-herb text-cream'
                        : 'bg-saffron/30 text-char'
                    )}
                  >
                    {currentSelected.length} / {currentStep.requiredQty} Selected
                  </span>
                </div>
              </div>

              {/* Search + Dietary filter chips inside large steps (e.g. 30 pizzas) */}
              {showSearchAndFilters && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-smoke" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={`Search flavours in ${currentStep.title.toLowerCase()}...`}
                      className="w-full rounded-full border border-border-warm bg-white pl-9 pr-4 py-2 text-sm text-char placeholder:text-smoke/65 focus:border-ember focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {(
                      [
                        { id: 'ALL', label: 'All' },
                        { id: 'BEST_SELLERS', label: 'Popular' },
                        { id: 'VEG', label: 'Veg' },
                        { id: 'SPICY', label: 'Spicy' },
                      ] as Array<{ id: ChoiceFilter; label: string }>
                    ).map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setFilter(chip.id)}
                        className={cn(
                          'shrink-0 rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer',
                          filter === chip.id
                            ? 'border-ember bg-ember text-cream'
                            : 'border-border-warm bg-white text-smoke hover:border-char hover:text-char'
                        )}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Choices Grid — sizes and individual prices intentionally hidden when locked in deal */}
              {filteredChoices.length === 0 ? (
                <div className="rounded-2xl border border-border-warm bg-white p-8 text-center text-sm text-smoke">
                  No options match your search.{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setFilter('ALL');
                    }}
                    className="font-bold text-ember hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredChoices.map((choice) => {
                    const countForChoice = currentSelected.filter((id) => id === choice.choiceId).length;
                    const isSelected = countForChoice > 0;
                    const atStepLimit = currentSelected.length >= currentStep.requiredQty;
                    const disableAdd =
                      atStepLimit || (!currentStep.allowDuplicates && isSelected);
                    const isSingleMode = currentStep.requiredQty === 1;

                    return (
                      <div
                        key={choice.choiceId}
                        data-testid="deal-choice-card"
                        onClick={() => {
                          if (isSingleMode) {
                            selectSingleChoice(currentStep, choice.choiceId);
                          } else if (!disableAdd) {
                            toggleMultiChoiceCard(currentStep, choice.choiceId);
                          }
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            if (isSingleMode) selectSingleChoice(currentStep, choice.choiceId);
                            else if (!disableAdd) toggleMultiChoiceCard(currentStep, choice.choiceId);
                          }
                        }}
                        className={cn(
                          'flex items-center gap-3 rounded-2xl border-2 p-2.5 sm:p-3 transition text-left select-none',
                          isSelected
                            ? 'border-ember bg-ember/5 shadow-sm ring-1 ring-ember/25'
                            : disableAdd && !isSingleMode
                              ? 'border-border-warm/60 bg-cream-deep/40 opacity-55 cursor-not-allowed'
                              : 'border-border-warm bg-white hover:border-ember/50 cursor-pointer'
                        )}
                      >
                        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-char">
                          <Image
                            src={choice.imageUrl || plan.dealImageUrl || '/images/turkish-pizza.jpg'}
                            alt={choice.displayLabel}
                            fill
                            className="object-cover"
                            sizes="56px"
                          />
                          {isSelected && (
                            <span className="absolute inset-0 flex items-center justify-center bg-ember/60 text-cream">
                              <Check className="h-5 w-5 stroke-[3]" />
                            </span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start gap-1.5">
                            <p className="font-display text-base font-bold uppercase tracking-wide text-char leading-tight line-clamp-2">
                              {choice.displayLabel}
                            </p>
                          </div>
                          {choice.displaySubtitle && (
                            <p className="mt-0.5 text-[11px] text-smoke line-clamp-2">
                              {choice.displaySubtitle}
                            </p>
                          )}
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            {choice.isBestSeller && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-saffron/30 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-char">
                                <Star className="h-2.5 w-2.5 fill-char" /> Popular
                              </span>
                            )}
                            {choice.tags.includes('halal') && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-herb/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-herb">
                                <ShieldCheck className="h-2.5 w-2.5" /> Halal
                              </span>
                            )}
                            {choice.tags.includes('veg') && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-herb/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-herb">
                                <Leaf className="h-2.5 w-2.5" /> Veg
                              </span>
                            )}
                            {choice.spicyLevel > 0 && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-chilli/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-chilli">
                                <Flame className="h-2.5 w-2.5" /> Spicy
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Controls */}
                        <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                          {isSingleMode ? (
                            <button
                              type="button"
                              onClick={() => selectSingleChoice(currentStep, choice.choiceId)}
                              aria-label={`Select ${choice.displayLabel}`}
                              className={cn(
                                'flex h-8 w-8 items-center justify-center rounded-full border-2 transition cursor-pointer',
                                isSelected
                                  ? 'border-ember bg-ember text-cream'
                                  : 'border-smoke/35 bg-white text-transparent hover:border-ember'
                              )}
                            >
                              <Check className="h-4 w-4 stroke-[3]" />
                            </button>
                          ) : (
                            <div className="flex items-center gap-1 rounded-full border border-border-warm bg-cream px-1 py-1">
                              <button
                                type="button"
                                disabled={countForChoice === 0}
                                onClick={() => adjustChoiceCount(currentStep, choice.choiceId, -1)}
                                aria-label={`Remove one ${choice.displayLabel}`}
                                className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-char hover:bg-cream-deep disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-5 text-center font-mono text-xs font-extrabold text-char tabular-nums">
                                {countForChoice}
                              </span>
                              <button
                                type="button"
                                disabled={disableAdd}
                                onClick={() => adjustChoiceCount(currentStep, choice.choiceId, 1)}
                                aria-label={`Add one ${choice.displayLabel}`}
                                className="flex h-7 w-7 items-center justify-center rounded-full bg-ember text-cream hover:bg-ember-dark disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="rounded-2xl border border-border-warm bg-white p-6 text-center space-y-2">
              <p className="font-display text-xl font-bold uppercase text-char">
                Ready To Add To Your Order
              </p>
              <p className="text-sm text-smoke">
                All items in this combo are pre-selected and included at {formatAUD(plan.dealPriceCents)}.
              </p>
            </div>
          )}
        </div>

        {/* Sticky Footer Actions */}
        <div className="shrink-0 border-t border-border-warm bg-white px-4 sm:px-6 py-3.5 space-y-2">
          {currentStep && !currentStepComplete && (
            <p className="text-xs font-semibold text-ember text-center sm:text-left">
              Select {currentStep.requiredQty - currentSelected.length} more{' '}
              {currentStep.requiredQty - currentSelected.length === 1 ? 'item' : 'items'} to continue.
            </p>
          )}
          <div className="flex items-center gap-2.5">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setFilter('ALL');
                  setStepIndex((i) => Math.max(0, i - 1));
                }}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-border-warm bg-cream px-4 py-2.5 text-sm font-bold text-char hover:border-ember transition cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
            )}

            <button
              type="button"
              data-testid="deal-builder-submit-btn"
              disabled={isLastStep ? !allStepsComplete : !currentStepComplete}
              onClick={handleNextOrFinish}
              className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-ember px-5 py-3 font-display text-lg font-extrabold uppercase tracking-wide text-cream shadow-lg shadow-ember/25 hover:bg-ember-dark disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
            >
              {isLastStep ? (
                <>
                  <ShoppingBag className="h-4 w-4" />
                  Add Deal to Order · {formatAUD(plan.dealPriceCents)}
                </>
              ) : (
                <>
                  Next: {interactiveSteps[stepIndex + 1]?.title}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
