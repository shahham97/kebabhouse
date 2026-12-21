import type { MealUpsellPopupConfig } from '@/lib/store-config';

export const MEAL_UPSELL_GROUP_TAGS = ['MEAL', 'CHIPS', 'DRINK', 'WATER', 'EXTRA'] as const;
export type MealUpsellGroupTag = (typeof MEAL_UPSELL_GROUP_TAGS)[number];

export interface PublicMealUpsellVariant {
  id: string;
  productId: string;
  productName: string;
  variantName: string;
  categoryId: string;
  imageUrl: string | null;
  regularPriceCents: number;
}

export interface PublicMealUpsellOption {
  id: string;
  label: string;
  description: string;
  badgeText: string;
  groupTag: MealUpsellGroupTag;
  offerPriceCents: number;
  regularPriceCents: number;
  savingsCents: number;
  sortOrder: number;
  primaryVariant: PublicMealUpsellVariant;
  secondaryVariant: PublicMealUpsellVariant | null;
}

export interface PublicMealUpsellData {
  config: MealUpsellPopupConfig;
  options: PublicMealUpsellOption[];
}

export interface AdminMealUpsellOptionItem {
  id: string;
  label: string;
  description: string;
  badgeText: string;
  groupTag: MealUpsellGroupTag;
  offerVariantId: string;
  primaryLabel: string;
  secondaryVariantId: string | null;
  secondaryLabel: string | null;
  regularPriceCents: number;
  offerPriceCents: number;
  savingsCents: number;
  active: boolean;
  sortOrder: number;
}

export interface AdminMealUpsellData {
  config: MealUpsellPopupConfig;
  options: AdminMealUpsellOptionItem[];
  categories: Array<{ id: string; name: string; slug: string }>;
  products: Array<{
    id: string;
    name: string;
    categoryId: string;
    variants: Array<{ id: string; name: string; priceCents: number }>;
  }>;
  modifierGroups: Array<{ id: string; name: string }>;
}

/**
 * Splits a combo option's promo price deterministically across its primary and
 * optional secondary line items so cart subtotals and server-side checkout
 * pricing match to the exact cent.
 */
export function splitMealUpsellComboPrice(
  offerPriceCents: number,
  primaryRegularPriceCents: number,
  hasSecondary: boolean
): { primaryPriceCents: number; secondaryPriceCents: number } {
  const safeOffer = Math.max(0, Math.round(offerPriceCents));
  if (!hasSecondary) {
    return { primaryPriceCents: safeOffer, secondaryPriceCents: 0 };
  }
  const primaryPriceCents = Math.min(Math.max(0, primaryRegularPriceCents), safeOffer);
  const secondaryPriceCents = Math.max(0, safeOffer - primaryPriceCents);
  return { primaryPriceCents, secondaryPriceCents };
}

export function normalizeMealUpsellGroupTag(raw: string): MealUpsellGroupTag {
  const upper = raw.trim().toUpperCase();
  if (
    upper === 'MEAL' ||
    upper === 'CHIPS' ||
    upper === 'DRINK' ||
    upper === 'WATER' ||
    upper === 'EXTRA'
  ) {
    return upper;
  }
  return 'MEAL';
}
