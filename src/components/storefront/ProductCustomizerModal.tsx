'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import {
  X,
  Plus,
  Minus,
  Flame,
  Leaf,
  ShieldCheck,
  AlertTriangle,
  Check,
  Tag,
  Users,
} from 'lucide-react';
import { formatAUD } from '@/lib/money';
import { cn } from '@/lib/utils';
import {
  computeScaledModifierLimits,
  MAX_BANQUET_GUESTS,
  sanitizeGuestCountInput,
} from '@/modules/catalog/banquet';
import { computeEffectiveModifierPriceCents } from '@/modules/catalog/modifier-pricing';
import type { PublicModifierGroup, PublicProduct } from '@/modules/storefront/queries';
import { useCart, type CartModifier } from './CartProvider';

interface ProductCustomizerModalProps {
  product: PublicProduct | null;
  onClose: () => void;
}

export function ProductCustomizerModal({ product, onClose }: ProductCustomizerModalProps) {
  const { addItem } = useCart();

  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [selectedByGroup, setSelectedByGroup] = useState<Record<string, string[]>>({});
  const [selectedUpsellIds, setSelectedUpsellIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [guestInput, setGuestInput] = useState('1');

  const minQty = Math.max(1, product?.minQuantity ?? 1);
  const isPerPerson = product?.pricingMode === 'PER_PERSON';
  const baseGroupSize = Math.max(1, product?.baseGroupSize ?? 1);
  const maxQty = isPerPerson ? MAX_BANQUET_GUESTS : 30;

  useEffect(() => {
    if (!product) return;
    const defaultVariant = product.variants.find((v) => !v.soldOut) ?? product.variants[0];
    setSelectedVariantId(defaultVariant?.id ?? '');

    const initialQty = Math.max(1, product.minQuantity ?? 1);
    const initialGroups: Record<string, string[]> = {};
    for (const g of product.modifierGroups) {
      const limits = computeScaledModifierLimits({
        minSelect: g.minSelect,
        maxSelect: g.maxSelect,
        required: g.required,
        scaleWithGuests: g.scaleWithGuests,
        quantity: initialQty,
        baseGroupSize: product.baseGroupSize ?? 1,
      });
      const defaults = g.options
        .filter((o) => o.isDefault && !o.soldOut)
        .slice(0, limits.effectiveMax)
        .map((o) => o.id);
      initialGroups[g.id] = defaults;
    }
    setSelectedByGroup(initialGroups);
    setSelectedUpsellIds([]);
    setNotes('');
    setQuantity(initialQty);
    setGuestInput(String(initialQty));
  }, [product]);

  // If guest count decreases, trim any scaled modifier groups that now exceed effectiveMax
  useEffect(() => {
    if (!product) return;
    setSelectedByGroup((prev) => {
      let changed = false;
      const next: Record<string, string[]> = { ...prev };
      for (const g of product.modifierGroups) {
        if (!g.scaleWithGuests) continue;
        const limits = computeScaledModifierLimits({
          minSelect: g.minSelect,
          maxSelect: g.maxSelect,
          required: g.required,
          scaleWithGuests: g.scaleWithGuests,
          quantity,
          baseGroupSize,
        });
        const cur = prev[g.id] ?? [];
        if (cur.length > limits.effectiveMax) {
          next[g.id] = cur.slice(0, limits.effectiveMax);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [product, quantity, baseGroupSize]);

  const selectedVariant = useMemo(() => {
    if (!product) return null;
    return product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0] ?? null;
  }, [product, selectedVariantId]);

  const selectedModifiers = useMemo<CartModifier[]>(() => {
    if (!product) return [];
    const list: CartModifier[] = [];
    for (const group of product.modifierGroups) {
      const ids = selectedByGroup[group.id] ?? [];
      const optMap = new Map(group.options.map((o) => [o.id, o]));
      let idxInGroup = 0;
      for (const id of ids) {
        const opt = optMap.get(id);
        if (opt) {
          const effectiveDelta = computeEffectiveModifierPriceCents(
            group,
            opt.priceDeltaCents,
            idxInGroup
          );
          idxInGroup += 1;
          list.push({
            optionId: opt.id,
            groupId: group.id,
            groupName: group.name,
            optionName: opt.name,
            priceDeltaCents: effectiveDelta,
          });
        }
      }
    }
    return list;
  }, [product, selectedByGroup]);

  const groupValidation = useMemo(() => {
    if (!product) return { allValid: false, missingGroups: [] as string[] };
    const missingGroups: string[] = [];
    for (const g of product.modifierGroups) {
      const limits = computeScaledModifierLimits({
        minSelect: g.minSelect,
        maxSelect: g.maxSelect,
        required: g.required,
        scaleWithGuests: g.scaleWithGuests,
        quantity,
        baseGroupSize,
      });
      const count = (selectedByGroup[g.id] ?? []).length;
      if (count < limits.effectiveMin) {
        missingGroups.push(`${g.name} (pick ${limits.effectiveMin})`);
      }
    }
    return { allValid: missingGroups.length === 0, missingGroups };
  }, [product, selectedByGroup, quantity, baseGroupSize]);

  const unitCents = useMemo(() => {
    const base = selectedVariant?.priceCents ?? 0;
    const mods = selectedModifiers.reduce((s, m) => s + m.priceDeltaCents, 0);
    return base + mods;
  }, [selectedVariant, selectedModifiers]);

  const upsellTotalCents = useMemo(() => {
    if (!product) return 0;
    return product.upsellRules
      .filter((u) => selectedUpsellIds.includes(u.id))
      .reduce((sum, u) => sum + u.offerPriceCents, 0);
  }, [product, selectedUpsellIds]);

  const totalCents = unitCents * quantity + upsellTotalCents;

  if (!product) return null;

  const isSoldOut = product.soldOut || !selectedVariant || selectedVariant.soldOut;

  function toggleOption(group: PublicModifierGroup, optionId: string) {
    const limits = computeScaledModifierLimits({
      minSelect: group.minSelect,
      maxSelect: group.maxSelect,
      required: group.required,
      scaleWithGuests: group.scaleWithGuests,
      quantity,
      baseGroupSize,
    });

    setSelectedByGroup((prev) => {
      const current = prev[group.id] ?? [];
      const exists = current.includes(optionId);

      if (limits.effectiveMax === 1) {
        if (exists) {
          return { ...prev, [group.id]: limits.effectiveMin >= 1 ? current : [] };
        }
        return { ...prev, [group.id]: [optionId] };
      }

      if (exists) {
        return { ...prev, [group.id]: current.filter((id) => id !== optionId) };
      }
      if (current.length >= limits.effectiveMax) {
        return prev;
      }
      return { ...prev, [group.id]: [...current, optionId] };
    });
  }

  function adjustDuplicateOption(group: PublicModifierGroup, optionId: string, delta: 1 | -1) {
    const limits = computeScaledModifierLimits({
      minSelect: group.minSelect,
      maxSelect: group.maxSelect,
      required: group.required,
      scaleWithGuests: group.scaleWithGuests,
      quantity,
      baseGroupSize,
    });

    setSelectedByGroup((prev) => {
      const current = prev[group.id] ?? [];
      if (delta === 1) {
        if (current.length >= limits.effectiveMax) return prev;
        return { ...prev, [group.id]: [...current, optionId] };
      }
      const idx = current.lastIndexOf(optionId);
      if (idx === -1) return prev;
      const next = [...current];
      next.splice(idx, 1);
      return { ...prev, [group.id]: next };
    });
  }

  function toggleUpsell(ruleId: string) {
    setSelectedUpsellIds((prev) =>
      prev.includes(ruleId) ? prev.filter((id) => id !== ruleId) : [...prev, ruleId]
    );
  }

  function handleAddToOrder(e: React.MouseEvent<HTMLButtonElement>) {
    if (
      !product ||
      !selectedVariant ||
      isSoldOut ||
      !selectedVariant.isOrderable ||
      !groupValidation.allValid
    ) {
      return;
    }

    const btnRect = e.currentTarget.getBoundingClientRect();
    const origin = {
      x: btnRect.left + btnRect.width / 2,
      y: btnRect.top + btnRect.height / 2,
    };
    const orderableVariants = product.variants
      .filter((v) => v.isOrderable)
      .map((v) => ({ id: v.id, name: v.name, priceCents: v.priceCents }));

    const finalQuantity = isPerPerson
      ? sanitizeGuestCountInput(guestInput, minQty)
      : quantity;

    addItem(
      {
        variantId: selectedVariant.id,
        productId: product.id,
        categoryId: product.categoryId,
        productName: product.name,
        variantName: isPerPerson
          ? `${selectedVariant.name} (${formatAUD(selectedVariant.priceCents)} pp)`
          : selectedVariant.name,
        imageUrl: product.imageUrl,
        basePriceCents: selectedVariant.priceCents,
        modifiers: selectedModifiers,
        quantity: finalQuantity,
        minQuantity: minQty,
        pricingMode: product.pricingMode,
        notes: notes.trim(),
        availableVariants: orderableVariants,
      },
      { origin }
    );

    // Add any selected paired upsell companion items at their special offer price
    for (const rule of product.upsellRules) {
      if (!selectedUpsellIds.includes(rule.id)) continue;
      addItem(
        {
          variantId: rule.offerVariantId,
          productId: rule.offerProductId,
          productName: rule.offerProductName,
          variantName: `${rule.offerVariantName} (${rule.badgeText})`,
          imageUrl: rule.offerImageUrl,
          basePriceCents: rule.offerPriceCents,
          modifiers: [],
          quantity: 1,
          notes: `Paired deal with ${product.name}`,
        },
        { skipMealPopup: true }
      );
    }

    onClose();
  }

  const isHalal = product.tags.includes('halal');
  const isVeg = product.tags.includes('veg');

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-char/75 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-border-warm bg-cream shadow-2xl">
        {/* Hero Image Header */}
        <div className="relative h-52 sm:h-60 w-full shrink-0 bg-char">
          <Image
            src={product.imageUrl || '/images/kebab-wrap.jpg'}
            alt={product.name}
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 672px"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-char via-char/35 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-char/80 text-cream hover:bg-char transition cursor-pointer"
            aria-label="Close customiser"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="absolute bottom-4 left-5 right-5">
            <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
              {isHalal && (
                <span className="inline-flex items-center gap-1 rounded-full bg-herb px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-cream">
                  <ShieldCheck className="h-3 w-3" /> 100% Halal
                </span>
              )}
              {isVeg && (
                <span className="inline-flex items-center gap-1 rounded-full bg-herb/90 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-cream">
                  <Leaf className="h-3 w-3" /> Veg
                </span>
              )}
              {isPerPerson && (
                <span className="inline-flex items-center gap-1 rounded-full bg-saffron px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-char">
                  <Users className="h-3 w-3" /> Min {minQty} People
                </span>
              )}
              {product.spicyLevel > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-chilli px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-cream">
                  {Array.from({ length: Math.min(3, product.spicyLevel) }).map((_, idx) => (
                    <Flame key={idx} className="h-3 w-3" />
                  ))}
                  <span>
                    {product.spicyLevel === 1
                      ? 'Mild Heat'
                      : product.spicyLevel === 2
                        ? 'Medium Heat'
                        : 'Hot'}
                  </span>
                </span>
              )}
              {product.soldOut && (
                <span className="rounded-full bg-char px-2.5 py-0.5 text-[11px] font-bold uppercase text-saffron border border-saffron/40">
                  86 · Sold Out
                </span>
              )}
            </div>
            <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-cream drop-shadow">
              {product.name}
            </h2>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {product.description && (
            <p className="text-sm leading-relaxed text-smoke">{product.description}</p>
          )}

          {product.allergens.length > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-saffron/40 bg-saffron/10 px-3.5 py-2 text-xs text-char">
              <AlertTriangle className="h-4 w-4 shrink-0 text-ember" />
              <span>
                <strong className="font-semibold">Allergens:</strong>{' '}
                {product.allergens.join(', ')}
              </span>
            </div>
          )}

          {/* Per-Person Banquet Guest Counter Callout */}
          {isPerPerson && selectedVariant && (
            <div
              data-testid="banquet-guest-selector"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-saffron/60 bg-saffron/10 px-4 py-3"
            >
              <div>
                <div className="flex items-center gap-1.5 font-display text-base font-extrabold uppercase tracking-wide text-char">
                  <Users className="h-4 w-4 text-ember" />
                  Number of Guests
                  <span className="ml-1 rounded-full bg-ember/15 px-2 py-0.5 font-mono text-xs font-extrabold text-ember normal-case">
                    {formatAUD(selectedVariant.priceCents)} pp
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-semibold text-char tabular-nums">
                  <span data-testid="banquet-guest-count">
                    {quantity} {quantity === 1 ? 'person' : 'people'}
                  </span>{' '}
                  × {formatAUD(selectedVariant.priceCents)} pp ={' '}
                  <span className="font-mono font-extrabold text-ember">
                    {formatAUD(unitCents * quantity)}
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-smoke">
                  Min {minQty} · Max {MAX_BANQUET_GUESTS} guests. Included choices scale
                  automatically with guests.
                </p>
                {guestInput.length > 0 &&
                  (Number.parseInt(guestInput, 10) < minQty ||
                    Number.parseInt(guestInput, 10) > MAX_BANQUET_GUESTS) && (
                    <p
                      data-testid="banquet-guest-hint"
                      className="mt-1 text-[11px] font-semibold text-chilli"
                    >
                      Please enter between {minQty} and {MAX_BANQUET_GUESTS} guests.
                    </p>
                  )}
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-border-warm bg-white px-2 py-1.5">
                <button
                  type="button"
                  disabled={quantity <= minQty}
                  onClick={() => {
                    const next = Math.max(minQty, quantity - 1);
                    setQuantity(next);
                    setGuestInput(String(next));
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-cream text-char hover:bg-cream-deep disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  aria-label="Decrease guests"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  data-testid="banquet-guest-input"
                  aria-label="Guest count"
                  value={guestInput}
                  onChange={(e) => {
                    const digitsOnly = e.target.value.replace(/\D+/g, '').slice(0, 3);
                    setGuestInput(digitsOnly);
                    if (digitsOnly.length > 0) {
                      const parsed = Number.parseInt(digitsOnly, 10);
                      if (parsed >= minQty && parsed <= MAX_BANQUET_GUESTS) {
                        setQuantity(parsed);
                      }
                    }
                  }}
                  onBlur={() => {
                    const safe = sanitizeGuestCountInput(guestInput, minQty);
                    setQuantity(safe);
                    setGuestInput(String(safe));
                  }}
                  className="w-16 rounded-lg border border-border-warm bg-cream/60 px-2 py-1 text-center font-mono text-sm font-bold text-char tabular-nums focus:border-ember focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  disabled={quantity >= MAX_BANQUET_GUESTS}
                  onClick={() => {
                    const next = Math.min(MAX_BANQUET_GUESTS, quantity + 1);
                    setQuantity(next);
                    setGuestInput(String(next));
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-cream text-char hover:bg-cream-deep disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  aria-label="Increase guests"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Variant Selector (hidden when item has only a single locked size/option) */}
          {product.variants.length > 1 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold uppercase tracking-wide text-char">
                  Choose Size / Option
                </h3>
                <span className="rounded-full bg-char px-2.5 py-0.5 text-[11px] font-semibold text-saffron">
                  Required
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {product.variants.map((v) => {
                  const active = v.id === selectedVariant?.id;
                  const unavailable = !v.isOrderable;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={unavailable}
                      onClick={() => setSelectedVariantId(v.id)}
                      className={cn(
                        'flex items-center justify-between rounded-xl border-2 px-4 py-3 text-left transition',
                        unavailable
                          ? 'opacity-55 cursor-not-allowed border-border-warm bg-cream-deep/60'
                          : 'cursor-pointer',
                        !unavailable && active
                          ? 'border-ember bg-ember/10 text-char shadow-xs'
                          : !unavailable &&
                              'border-border-warm bg-white hover:border-ember/50 text-char'
                      )}
                    >
                      <div>
                        <span className={cn('font-semibold text-sm', unavailable && 'line-through')}>
                          {v.name}
                        </span>
                        {v.status === 'COMING_SOON' && (
                          <span className="ml-2 rounded-full bg-saffron/30 px-2 py-0.5 text-[10px] font-bold uppercase text-char">
                            Coming Soon
                          </span>
                        )}
                        {v.status === 'UNAVAILABLE' && (
                          <span className="ml-2 rounded-full bg-char/10 px-2 py-0.5 text-[10px] font-bold uppercase text-smoke">
                            Unavailable
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-sm font-bold tabular-nums">
                        {formatAUD(v.priceCents)}
                        {isPerPerson && <span className="text-[11px] text-smoke"> pp</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Modifier Groups (Salads, Sauces, Paid Extras, & Scaled Banquet Choices) */}
          {product.modifierGroups.map((group) => {
            const selectedIds = selectedByGroup[group.id] ?? [];
            const limits = computeScaledModifierLimits({
              minSelect: group.minSelect,
              maxSelect: group.maxSelect,
              required: group.required,
              scaleWithGuests: group.scaleWithGuests,
              quantity,
              baseGroupSize,
            });
            const satisfied = selectedIds.length >= limits.effectiveMin;
            const useStepCounters = group.allowDuplicates || (group.scaleWithGuests && limits.effectiveMax > 1);

            const hasTieredFree =
              group.freeSelectCount > 0 && group.extraOptionPriceCents > 0;
            const badgeText = hasTieredFree
              ? `Up to ${group.freeSelectCount} free · +${formatAUD(group.extraOptionPriceCents)} each extra · ${selectedIds.length} selected`
              : limits.effectiveMin > 0
                ? limits.effectiveMin === limits.effectiveMax
                  ? `Required · Pick ${limits.effectiveMin} · ${selectedIds.length}/${limits.effectiveMax}`
                  : `Required · Pick ${limits.effectiveMin}–${limits.effectiveMax} · ${selectedIds.length} selected`
                : `Optional · Up to ${limits.effectiveMax} · ${selectedIds.length} selected`;

            return (
              <div key={group.id} className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-lg font-bold uppercase tracking-wide text-char">
                      {group.name}
                    </h3>
                    {group.scaleWithGuests && limits.multiplier > 1 && (
                      <span className="rounded-full bg-saffron/25 px-2 py-0.5 font-mono text-[10px] font-bold text-ember">
                        {limits.multiplier}× scaled
                      </span>
                    )}
                  </div>
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                      limits.effectiveMin > 0 && !satisfied
                        ? 'bg-chilli/15 text-chilli'
                        : satisfied && selectedIds.length > 0
                          ? 'bg-herb/15 text-herb'
                          : 'bg-cream-deep text-smoke'
                    )}
                  >
                    {badgeText}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {group.options.map((opt) => {
                    const countForOpt = selectedIds.filter((id) => id === opt.id).length;
                    const isChecked = countForOpt > 0;
                    const atLimit = selectedIds.length >= limits.effectiveMax;

                    if (useStepCounters) {
                      return (
                        <div
                          key={opt.id}
                          className={cn(
                            'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm transition',
                            opt.soldOut && 'opacity-45 line-through',
                            isChecked
                              ? 'border-ember bg-ember/10 font-semibold text-char'
                              : 'border-border-warm bg-white text-char'
                          )}
                        >
                          <div className="min-w-0">
                            <div className="truncate">{opt.name}</div>
                            {opt.priceDeltaCents > 0 && (
                              <div className="font-mono text-[11px] text-smoke">
                                +{formatAUD(opt.priceDeltaCents)}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={opt.soldOut || countForOpt === 0}
                              onClick={() => adjustDuplicateOption(group, opt.id, -1)}
                              aria-label={`Remove one ${opt.name}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-border-warm bg-cream text-char disabled:opacity-35 cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-5 text-center font-mono text-xs font-bold tabular-nums">
                              {countForOpt}
                            </span>
                            <button
                              type="button"
                              disabled={opt.soldOut || atLimit}
                              onClick={() => adjustDuplicateOption(group, opt.id, 1)}
                              aria-label={`Add one ${opt.name}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-ember text-cream disabled:opacity-35 cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={opt.soldOut || (limits.effectiveMax > 1 && !isChecked && atLimit)}
                        onClick={() => toggleOption(group, opt.id)}
                        className={cn(
                          'flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition cursor-pointer',
                          opt.soldOut && 'opacity-45 cursor-not-allowed line-through',
                          limits.effectiveMax > 1 && !isChecked && atLimit && 'opacity-50 cursor-not-allowed',
                          isChecked
                            ? 'border-ember bg-ember/10 font-semibold text-char'
                            : 'border-border-warm bg-white text-char hover:border-ember/40'
                        )}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={cn(
                              'flex h-4 w-4 shrink-0 items-center justify-center rounded border text-cream',
                              limits.effectiveMax === 1 ? 'rounded-full' : 'rounded-sm',
                              isChecked ? 'border-ember bg-ember' : 'border-smoke/40 bg-white'
                            )}
                          >
                            {isChecked && <Check className="h-3 w-3 stroke-[3]" />}
                          </span>
                          <span className="truncate">{opt.name}</span>
                        </span>
                        {(() => {
                          const selectedPos = selectedIds.indexOf(opt.id);
                          const displayDelta =
                            hasTieredFree && isChecked
                              ? computeEffectiveModifierPriceCents(
                                  group,
                                  opt.priceDeltaCents,
                                  selectedPos
                                )
                              : hasTieredFree && !isChecked && selectedIds.length >= group.freeSelectCount
                                ? opt.priceDeltaCents + group.extraOptionPriceCents
                                : opt.priceDeltaCents;
                          if (displayDelta <= 0) return null;
                          return (
                            <span className="ml-2 shrink-0 font-mono text-xs font-semibold text-ember tabular-nums">
                              +{formatAUD(displayDelta)}
                            </span>
                          );
                        })()}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Dynamic Paired Upsell Deals (e.g., Dip -> Save $2 and add Bread for just $5) */}
          {product.upsellRules.length > 0 && (
            <div className="space-y-2.5" data-testid="paired-upsell-section">
              <div className="flex items-center gap-1.5 font-display text-lg font-bold uppercase tracking-wide text-char">
                <Tag className="h-4 w-4 text-ember" />
                Pair &amp; Save
              </div>
              <div className="space-y-2">
                {product.upsellRules.map((rule) => {
                  const checked = selectedUpsellIds.includes(rule.id);
                  return (
                    <button
                      key={rule.id}
                      type="button"
                      data-testid="paired-upsell-option"
                      onClick={() => toggleUpsell(rule.id)}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-2xl border-2 p-3.5 text-left transition cursor-pointer',
                        checked
                          ? 'border-ember bg-ember/10 shadow-xs'
                          : 'border-saffron/60 bg-saffron/10 hover:border-ember/60'
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={cn(
                            'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 text-cream transition',
                            checked ? 'border-ember bg-ember' : 'border-ember/50 bg-white'
                          )}
                        >
                          {checked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-ember px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase text-cream">
                              {rule.badgeText}
                            </span>
                            <span className="text-sm font-bold text-char">{rule.title}</span>
                          </div>
                          <p className="mt-0.5 text-xs text-smoke">
                            Add {rule.offerProductName}
                            {rule.savingsCents > 0
                              ? ` · Save ${formatAUD(rule.savingsCents)} today`
                              : ''}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono tabular-nums">
                        <div className="text-sm font-extrabold text-ember">
                          +{formatAUD(rule.offerPriceCents)}
                        </div>
                        {rule.regularPriceCents > rule.offerPriceCents && (
                          <div className="text-[11px] text-smoke line-through">
                            {formatAUD(rule.regularPriceCents)}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Special Notes */}
          <div className="space-y-1.5">
            <label className="block font-display text-base font-bold uppercase tracking-wide text-char">
              Special Instructions
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={250}
              placeholder="Any allergies or cooking preferences? (e.g. extra garlic sauce on the side)"
              className="w-full rounded-xl border border-border-warm bg-white px-3.5 py-2.5 text-sm text-char placeholder:text-smoke/70 focus:border-ember focus:outline-none"
            />
          </div>
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="border-t border-border-warm bg-white px-5 py-4">
          {!groupValidation.allValid && (
            <p className="mb-2 text-xs font-semibold text-chilli">
              Please complete required selection: {groupValidation.missingGroups.join(', ')}
            </p>
          )}
          <div className="flex items-center gap-3">
            {/* Quantity Stepper */}
            <div className="flex items-center gap-2 rounded-xl border border-border-warm bg-cream px-2 py-1.5">
              <button
                type="button"
                disabled={quantity <= minQty}
                onClick={() => {
                  const next = Math.max(minQty, quantity - 1);
                  setQuantity(next);
                  setGuestInput(String(next));
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-char hover:bg-cream-deep disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                aria-label="Decrease quantity"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="min-w-7 text-center font-mono text-base font-bold tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                disabled={quantity >= maxQty}
                onClick={() => {
                  const next = Math.min(maxQty, quantity + 1);
                  setQuantity(next);
                  setGuestInput(String(next));
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-char hover:bg-cream-deep disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                aria-label="Increase quantity"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            {/* Sticky Add Button */}
            <button
              type="button"
              disabled={isSoldOut || !groupValidation.allValid}
              onClick={handleAddToOrder}
              className="flex-1 flex items-center justify-between rounded-xl bg-ember px-5 py-3.5 text-cream shadow-lg shadow-ember/25 transition hover:bg-ember-dark disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <span className="font-display text-lg font-bold uppercase tracking-wide">
                {isSoldOut
                  ? 'Currently Sold Out'
                  : isPerPerson
                    ? `Add for ${quantity} People`
                    : 'Add to Order'}
              </span>
              {!isSoldOut && (
                <span className="font-mono text-base font-bold tabular-nums">
                  {formatAUD(totalCents)}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
