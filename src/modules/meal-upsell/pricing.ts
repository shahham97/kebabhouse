import type { Tx } from '@/lib/db';
import type { MealUpsellPopupConfig } from '@/lib/store-config';
import { splitMealUpsellComboPrice } from './types';

export interface MealUpsellPricingRawItem {
  variantId: string;
  quantity: number;
  modifierOptionIds?: string[];
}

export interface MealUpsellPricingVariant {
  id: string;
  productId: string;
  priceCents: number;
  product: {
    categoryId: string;
  };
}

/**
 * Server-side validation of Make-It-a-Meal promo pricing.
 *
 * If the order contains at least one eligible (non-excluded) main item, any
 * active MealUpsellOption primary (and optional secondary) variant present in
 * the order receives its server-enforced promo `offerPriceCents`, preventing
 * client-side price tampering.
 *
 * Returns a map of `variantId -> promoBasePriceCents` (always <= regular price).
 */
export async function resolveMealUpsellPriceOverrides(
  tx: Tx,
  storeId: string,
  rawItems: MealUpsellPricingRawItem[],
  variantMap: Map<string, MealUpsellPricingVariant>,
  config: MealUpsellPopupConfig
): Promise<Map<string, number>> {
  const overrides = new Map<string, number>();
  if (!config.enabled || rawItems.length === 0) {
    return overrides;
  }

  const excludedCatSet = new Set(config.excludedCategoryIds);
  const excludedProdSet = new Set(config.excludedProductIds);

  const presentVariantIds = new Set<string>();
  const eligibleItemVariantIds = new Set<string>();

  for (const raw of rawItems) {
    const v = variantMap.get(raw.variantId);
    if (!v) continue;
    presentVariantIds.add(v.id);
    if (!excludedCatSet.has(v.product.categoryId) && !excludedProdSet.has(v.productId)) {
      eligibleItemVariantIds.add(v.id);
    }
  }

  if (eligibleItemVariantIds.size === 0) {
    return overrides;
  }

  const activeOptions = await tx.mealUpsellOption.findMany({
    where: {
      storeId,
      active: true,
      offerVariantId: { in: [...presentVariantIds] },
    },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });

  if (activeOptions.length === 0) {
    return overrides;
  }

  const applyLowerOverride = (variantId: string, regularPriceCents: number, nextCents: number) => {
    const capped = Math.max(0, Math.min(regularPriceCents, nextCents));
    const current = overrides.get(variantId);
    if (current === undefined || capped < current) {
      overrides.set(variantId, capped);
    }
  };

  for (const opt of activeOptions) {
    const primary = variantMap.get(opt.offerVariantId);
    if (!primary) continue;

    if (opt.secondaryVariantId) {
      const secondary = variantMap.get(opt.secondaryVariantId);
      if (!secondary) continue;

      // Ensure at least one eligible item exists outside this combo's variants
      const hasDistinctTrigger = [...eligibleItemVariantIds].some(
        (id) => id !== primary.id && id !== secondary.id
      );
      if (!hasDistinctTrigger) continue;

      const { primaryPriceCents, secondaryPriceCents } = splitMealUpsellComboPrice(
        opt.offerPriceCents,
        primary.priceCents,
        true
      );
      applyLowerOverride(primary.id, primary.priceCents, primaryPriceCents);
      applyLowerOverride(secondary.id, secondary.priceCents, secondaryPriceCents);
    } else {
      // Single-variant add-on: ensure at least one distinct eligible item exists
      const hasDistinctTrigger = [...eligibleItemVariantIds].some((id) => id !== primary.id);
      if (!hasDistinctTrigger) continue;

      applyLowerOverride(primary.id, primary.priceCents, opt.offerPriceCents);
    }
  }

  return overrides;
}
