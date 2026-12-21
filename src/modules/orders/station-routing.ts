export const STATION_CODES = [
  'kebab',
  'snack-pack',
  'pizza',
  'grill',
  'fryer',
  'lunch-box',
  'counter',
] as const;

export type StationCode = (typeof STATION_CODES)[number];

export const LUNCH_BOX_STATION_DEF = {
  code: 'lunch-box' as const,
  name: 'Lunch Boxes',
  color: '#0D9488',
  sortOrder: 6,
  autoComplete: false,
  active: true,
};

export const COUNTER_SORT_ORDER = 7;

/**
 * Canonical mapping of active menu category slugs to their default kitchen station code.
 * Homemade Dips intentionally routes to `fryer` (autoComplete: false) so dips always
 * appear visibly on KDS instead of being silently auto-completed on Counter & Drinks.
 */
export const CATEGORY_STATION_MAP: Record<string, StationCode> = {
  'kebab-rolls': 'kebab',
  'snack-packs': 'snack-pack',
  'turkish-pides': 'pizza',
  'gourmet-pizzas': 'pizza',
  gozleme: 'pizza',
  'bread-and-kids': 'pizza',
  'mains-skewers': 'grill',
  burgers: 'grill',
  banquets: 'grill',
  'lunch-boxes': 'lunch-box',
  'hot-entrees': 'fryer',
  sides: 'fryer',
  'homemade-dips': 'fryer',
  beverages: 'counter',
  desserts: 'counter',
};

/**
 * Explicit product-level station overrides where a product lives in a category
 * whose default station differs from where that product is prepared.
 */
export const PRODUCT_STATION_OVERRIDES: Record<string, StationCode> = {
  'kids-chicken-nuggets': 'fryer',
};

export function resolveExpectedStationCode(
  categorySlug: string,
  productSlug?: string | null
): StationCode | null {
  if (productSlug && PRODUCT_STATION_OVERRIDES[productSlug]) {
    return PRODUCT_STATION_OVERRIDES[productSlug];
  }
  return CATEGORY_STATION_MAP[categorySlug] ?? null;
}
