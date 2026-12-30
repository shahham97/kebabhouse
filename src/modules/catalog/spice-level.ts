export const SPICE_LEVEL_GROUP_NAME = 'Spice Level';

export interface SpiceLevelOptionDef {
  name: string;
  priceDeltaCents: number;
  isDefault: boolean;
}

export const SPICE_LEVEL_OPTIONS: readonly SpiceLevelOptionDef[] = [
  { name: 'Normal', priceDeltaCents: 0, isDefault: true },
  { name: 'Less Spicy', priceDeltaCents: 0, isDefault: false },
  { name: 'Spicy', priceDeltaCents: 0, isDefault: false },
  { name: 'Extra Spicy', priceDeltaCents: 0, isDefault: false },
] as const;

const EXCLUDED_CATEGORY_SLUGS = new Set([
  'beverages',
  'drinks',
  'desserts',
  'homemade-dips',
  'sauces',
  'sides',
  'sides-entrees',
  'bread-and-kids',
  'banquets',
  'kebab-rolls',
  'kebabs',
  'charcoal-kebabs',
  'snack-packs',
  'hsp',
  'halal-snack-packs',
  'lunch-boxes',
  'hot-entrees',
]);

const ALWAYS_INCLUDED_CATEGORY_SLUGS = new Set([
  'turkish-pides',
  'gourmet-pizzas',
  'pizza-pide',
  'pide',
  'turkish-pide',
  'pizzas',
  'mains-skewers',
  'charcoal-grill',
  'plates',
  'grill-plates',
]);

const ALWAYS_INCLUDED_PRODUCT_SLUGS = new Set([
  'side-mixed-vegetables',
  'mixed-vegetables',
]);

const SPICE_ELIGIBLE_ITEM_RE =
  /pide|pizza|lahmacun|boneless|grilled[\s-]*veg|mixed[\s-]*veg|lamb|chicken|beef|meat|skewer|cutlet|shank|salami|camel|borsa/i;

/**
 * Pure predicate deciding whether a menu product should carry the "Spice Level"
 * modifier group (Normal / Less Spicy / Spicy / Extra Spicy).
 * Excludes Kebabs, Snack Packs, Lunch Boxes, Hot Entrees, Drinks, Desserts, Dips,
 * Bread/Kids, Banquets, and Sides — EXCEPT Mixed Vegetables under Sides.
 */
export function shouldAttachSpiceLevelModifier(product: {
  name: string;
  slug: string;
  categorySlug: string;
}): boolean {
  const slug = product.slug.trim().toLowerCase();
  const nameLower = product.name.trim().toLowerCase();
  if (ALWAYS_INCLUDED_PRODUCT_SLUGS.has(slug) || nameLower === 'mixed vegetables') {
    return true;
  }
  const catSlug = product.categorySlug.trim().toLowerCase();
  if (EXCLUDED_CATEGORY_SLUGS.has(catSlug)) {
    return false;
  }
  if (ALWAYS_INCLUDED_CATEGORY_SLUGS.has(catSlug)) {
    return true;
  }
  return SPICE_ELIGIBLE_ITEM_RE.test(`${product.name} ${product.slug}`);
}
