'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  Flame,
  Leaf,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Users,
} from 'lucide-react';
import { formatAUD } from '@/lib/money';
import { cn } from '@/lib/utils';
import { computeScaledModifierLimits } from '@/modules/catalog/banquet';
import { computeEffectiveModifierPriceCents } from '@/modules/catalog/modifier-pricing';
import type { PublicModifierGroup, PublicProduct } from '@/modules/storefront/queries';
import { useCart, type CartModifier } from './CartProvider';

interface ProductDetailClientProps {
  product: PublicProduct;
  categorySlug: string;
  relatedProducts: PublicProduct[];
}

export function ProductDetailClient({
  product,
  categorySlug,
  relatedProducts,
}: ProductDetailClientProps) {
  const { addItem } = useCart();

  const defaultVariant = product.variants.find((v) => !v.soldOut) ?? product.variants[0] ?? null;
  const minQty = Math.max(1, product.minQuantity ?? 1);
  const isPerPerson = product.pricingMode === 'PER_PERSON';
  const baseGroupSize = Math.max(1, product.baseGroupSize ?? 1);

  const [selectedVariantId, setSelectedVariantId] = useState<string>(defaultVariant?.id ?? '');
  const [selectedByGroup, setSelectedByGroup] = useState<Record<string, string[]>>(() => {
    const initial: Record<string, string[]> = {};
    for (const g of product.modifierGroups) {
      const limits = computeScaledModifierLimits({
        minSelect: g.minSelect,
        maxSelect: g.maxSelect,
        required: g.required,
        scaleWithGuests: g.scaleWithGuests,
        quantity: minQty,
        baseGroupSize,
      });
      initial[g.id] = g.options
        .filter((o) => o.isDefault && !o.soldOut)
        .slice(0, limits.effectiveMax)
        .map((o) => o.id);
    }
    return initial;
  });
  const [selectedUpsellIds, setSelectedUpsellIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [quantity, setQuantity] = useState(minQty);

  useEffect(() => {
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

  const selectedVariant = useMemo(
    () => product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0] ?? null,
    [product.variants, selectedVariantId]
  );

  const selectedModifiers = useMemo<CartModifier[]>(() => {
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
  }, [product.modifierGroups, selectedByGroup]);

  const groupValidation = useMemo(() => {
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
  }, [product.modifierGroups, selectedByGroup, quantity, baseGroupSize]);

  const unitCents = useMemo(() => {
    const base = selectedVariant?.priceCents ?? 0;
    const mods = selectedModifiers.reduce((s, m) => s + m.priceDeltaCents, 0);
    return base + mods;
  }, [selectedVariant, selectedModifiers]);

  const upsellTotalCents = useMemo(
    () =>
      product.upsellRules
        .filter((u) => selectedUpsellIds.includes(u.id))
        .reduce((sum, u) => sum + u.offerPriceCents, 0),
    [product.upsellRules, selectedUpsellIds]
  );

  const totalCents = unitCents * quantity + upsellTotalCents;
  const isSoldOut = product.soldOut || !selectedVariant || selectedVariant.soldOut;
  const imgSrc = product.imageUrl || '/images/kebab-wrap.jpg';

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
      if (current.length >= limits.effectiveMax) return prev;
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

  function handleAddToOrder(e: React.MouseEvent<HTMLButtonElement>) {
    if (!selectedVariant || isSoldOut || !selectedVariant.isOrderable || !groupValidation.allValid) {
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

    addItem(
      {
        variantId: selectedVariant.id,
        productId: product.id,
        categoryId: product.categoryId,
        productName: product.name,
        variantName: isPerPerson
          ? `${selectedVariant.name} (${formatAUD(selectedVariant.priceCents)}/person)`
          : selectedVariant.name,
        imageUrl: product.imageUrl,
        basePriceCents: selectedVariant.priceCents,
        modifiers: selectedModifiers,
        quantity,
        minQuantity: minQty,
        pricingMode: product.pricingMode,
        notes: notes.trim(),
        availableVariants: orderableVariants,
      },
      { origin }
    );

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
          notes: `Paired with ${product.name}`,
        },
        { skipMealPopup: true }
      );
    }
  }

  return (
    <div className="bg-cream text-char">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-12 space-y-12">
        {/* Breadcrumb */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-smoke">
          <Link
            href={`/menu?category=${categorySlug}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-border-warm bg-white px-3.5 py-1.5 text-char hover:border-ember hover:text-ember transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to {product.categoryName}
          </Link>
          <span>/</span>
          <span className="text-ember font-bold">{product.name}</span>
        </div>

        {/* Main 2-column Product Showcase & Order Builder */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          {/* Left: Product Photo & Info */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl border border-border-warm bg-char shadow-lg">
              <Image
                src={imgSrc}
                alt={product.name}
                fill
                priority
                unoptimized={imgSrc.startsWith('/api/uploads/')}
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 42vw"
              />
              <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-char/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-saffron">
                  {product.categoryName}
                </span>
                {product.isFeaturedHero && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-ember px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-cream">
                    Featured
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-herb/15 px-3 py-1 font-bold text-herb">
                <ShieldCheck className="h-3.5 w-3.5" /> 100% Halal
              </span>
              {product.tags.includes('veg') && (
                <span className="inline-flex items-center gap-1 rounded-full bg-herb/15 px-3 py-1 font-bold text-herb">
                  <Leaf className="h-3.5 w-3.5" /> Vegetarian
                </span>
              )}
              {product.spicyLevel > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-chilli/15 px-3 py-1 font-bold text-chilli">
                  <Flame className="h-3.5 w-3.5" />
                  {'🌶'.repeat(Math.min(3, product.spicyLevel))} Spicy
                </span>
              )}
            </div>
          </div>

          {/* Right: Interactive Customizer & Add to Order */}
          <div className="lg:col-span-7 rounded-3xl border border-border-warm bg-white p-5 sm:p-7 shadow-sm space-y-6">
            <div>
              <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase tracking-wide text-char leading-none">
                {product.name}
              </h1>
              {product.description && (
                <p className="mt-3 text-sm sm:text-base leading-relaxed text-smoke">
                  {product.description}
                </p>
              )}
              {selectedVariant && (
                <p className="mt-3 font-mono text-2xl font-extrabold text-ember tabular-nums">
                  {formatAUD(selectedVariant.priceCents)}
                  {isPerPerson && <span className="ml-1 text-sm font-semibold text-smoke">/ person</span>}
                </p>
              )}
            </div>

            {/* Size / Variant Selector */}
            {product.variants.length > 1 && (
              <div className="space-y-2.5">
                <h2 className="font-display text-lg font-bold uppercase tracking-wide text-char">
                  Choose Size / Option
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {product.variants.map((v) => {
                    const active = v.id === selectedVariant?.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        disabled={!v.isOrderable}
                        onClick={() => setSelectedVariantId(v.id)}
                        className={cn(
                          'flex items-center justify-between rounded-xl border px-4 py-3 text-left transition cursor-pointer',
                          !v.isOrderable && 'opacity-45 cursor-not-allowed line-through',
                          active
                            ? 'border-ember bg-ember/10 font-bold text-char ring-1 ring-ember/40'
                            : 'border-border-warm bg-cream/40 text-char hover:border-ember/50'
                        )}
                      >
                        <span className="text-sm">{v.name}</span>
                        <span className="font-mono text-sm font-bold tabular-nums">
                          {formatAUD(v.priceCents)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Modifier Groups */}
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
              const useStepCounters =
                group.allowDuplicates || (group.scaleWithGuests && limits.effectiveMax > 1);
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
                <div key={group.id} className="space-y-2.5 border-t border-border-warm/60 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-bold uppercase tracking-wide text-char">
                      {group.name}
                    </h2>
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
                              'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm',
                              opt.soldOut && 'opacity-45 line-through',
                              isChecked
                                ? 'border-ember bg-ember/10 font-semibold text-char'
                                : 'border-border-warm bg-cream/30 text-char'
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
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-border-warm bg-white text-char disabled:opacity-35 cursor-pointer"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-5 text-center font-mono text-xs font-bold">
                                {countForOpt}
                              </span>
                              <button
                                type="button"
                                disabled={opt.soldOut || atLimit}
                                onClick={() => adjustDuplicateOption(group, opt.id, 1)}
                                className="flex h-7 w-7 items-center justify-center rounded-lg bg-ember text-cream disabled:opacity-35 cursor-pointer"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      }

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

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={opt.soldOut || (limits.effectiveMax > 1 && !isChecked && atLimit)}
                          onClick={() => toggleOption(group, opt.id)}
                          className={cn(
                            'flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition cursor-pointer',
                            opt.soldOut && 'opacity-45 cursor-not-allowed line-through',
                            isChecked
                              ? 'border-ember bg-ember/10 font-semibold text-char'
                              : 'border-border-warm bg-cream/30 text-char hover:border-ember/40'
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
                          {displayDelta > 0 && (
                            <span className="ml-2 shrink-0 font-mono text-xs font-semibold text-ember tabular-nums">
                              +{formatAUD(displayDelta)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* Paired Upsell Offers */}
            {product.upsellRules.length > 0 && (
              <div className="space-y-2.5 border-t border-border-warm/60 pt-5">
                <div className="flex items-center gap-1.5 font-display text-lg font-bold uppercase tracking-wide text-char">
                  <Tag className="h-4 w-4 text-ember" /> Pair &amp; Save
                </div>
                <div className="space-y-2">
                  {product.upsellRules.map((rule) => {
                    const checked = selectedUpsellIds.includes(rule.id);
                    return (
                      <button
                        key={rule.id}
                        type="button"
                        onClick={() =>
                          setSelectedUpsellIds((prev) =>
                            prev.includes(rule.id)
                              ? prev.filter((id) => id !== rule.id)
                              : [...prev, rule.id]
                          )
                        }
                        className={cn(
                          'flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition cursor-pointer',
                          checked
                            ? 'border-ember bg-ember/10 font-semibold text-char'
                            : 'border-border-warm bg-cream/30 text-char hover:border-ember/40'
                        )}
                      >
                        <div>
                          <span className="rounded bg-saffron/30 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-ember mr-2">
                            {rule.badgeText}
                          </span>
                          <span>{rule.title}</span>
                        </div>
                        <span className="font-mono text-sm font-bold text-ember">
                          +{formatAUD(rule.offerPriceCents)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Special Notes */}
            <div className="border-t border-border-warm/60 pt-5 space-y-1.5">
              <label
                htmlFor="product-notes"
                className="block text-xs font-bold uppercase tracking-wider text-smoke"
              >
                Special Instructions (Optional)
              </label>
              <textarea
                id="product-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. No onions, extra crispy, cut in half..."
                className="w-full rounded-xl border border-border-warm bg-cream/40 px-3.5 py-2.5 text-sm text-char"
              />
            </div>

            {/* Quantity & Add to Order */}
            <div className="flex flex-wrap items-center gap-3 border-t border-border-warm pt-5">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border-warm bg-cream px-3 py-2">
                {isPerPerson && <Users className="h-4 w-4 text-ember" />}
                <button
                  type="button"
                  disabled={quantity <= minQty}
                  onClick={() => setQuantity((q) => Math.max(minQty, q - 1))}
                  aria-label="Decrease quantity"
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-white border border-border-warm text-char disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-8 text-center font-mono text-base font-bold tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  aria-label="Increase quantity"
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-white border border-border-warm text-char cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={isSoldOut || !groupValidation.allValid}
                onClick={handleAddToOrder}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-ember px-6 py-4 font-display text-xl font-extrabold uppercase tracking-wide text-cream shadow-lg shadow-ember/25 hover:bg-ember-dark disabled:opacity-50 transition cursor-pointer"
              >
                <ShoppingBag className="h-5 w-5" />
                {isSoldOut
                  ? 'Sold Out'
                  : !groupValidation.allValid
                    ? `Select: ${groupValidation.missingGroups[0]}`
                    : `Add to Order · ${formatAUD(totalCents)}`}
              </button>
            </div>
          </div>
        </div>

        {/* Related Products from Same Category */}
        {relatedProducts.length > 0 && (
          <section className="space-y-5 pt-4 border-t border-border-warm">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-char">
              More From {product.categoryName}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {relatedProducts.map((rel) => {
                const relImg = rel.imageUrl || '/images/kebab-wrap.jpg';
                const relPrice = rel.variants[0]?.priceCents ?? 0;
                return (
                  <Link
                    key={rel.id}
                    href={`/menu/${rel.slug}`}
                    className="group overflow-hidden rounded-2xl border border-border-warm bg-white shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="relative aspect-[4/3] bg-char">
                      <Image
                        src={relImg}
                        alt={rel.name}
                        fill
                        unoptimized={relImg.startsWith('/api/uploads/')}
                        className="object-cover transition duration-300 group-hover:scale-105"
                        sizes="(max-width: 640px) 100vw, 25vw"
                      />
                    </div>
                    <div className="p-3.5">
                      <p className="font-display text-lg font-bold uppercase tracking-wide text-char truncate">
                        {rel.name}
                      </p>
                      <p className="mt-1 font-mono text-sm font-bold text-ember">
                        {formatAUD(relPrice)}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
