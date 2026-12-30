import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FREE_DELIVERY_CONFIG,
  evaluateFreeDelivery,
  parseFreeDeliveryConfig,
  resolveEffectiveDeliveryFeeCents,
} from '@/lib/free-delivery';
import {
  formatCountdownDuration,
  isPromotionVisibleOnHomepage,
  parseHomepagePromotions,
  resolveLivePromoPriceCents,
  resolvePromotionStatus,
  type HomepagePromotionItem,
} from '@/lib/homepage-promotions';
import { calculateOrderPricing } from '@/modules/orders/pricing';
import {
  SPICE_LEVEL_OPTIONS,
  shouldAttachSpiceLevelModifier,
} from '@/modules/catalog/spice-level';

describe('free-delivery helpers', () => {
  it('returns inactive state when disabled or threshold is zero', () => {
    expect(evaluateFreeDelivery(DEFAULT_FREE_DELIVERY_CONFIG, 2500).active).toBe(false);
    expect(
      evaluateFreeDelivery({ ...DEFAULT_FREE_DELIVERY_CONFIG, enabled: true, thresholdCents: 0 }, 2500)
        .active
    ).toBe(false);
    expect(resolveEffectiveDeliveryFeeCents(595, 10000, DEFAULT_FREE_DELIVERY_CONFIG)).toBe(595);
  });

  it('computes progress %, remaining amount, and token replacements accurately', () => {
    const cfg = parseFreeDeliveryConfig({
      enabled: true,
      thresholdCents: 4000,
      bannerLine: 'Add {remaining} more for FREE delivery over {threshold}!',
      unlockedLine: 'FREE delivery unlocked (over {threshold})!',
    });

    const partial = evaluateFreeDelivery(cfg, 1800);
    expect(partial.active).toBe(true);
    expect(partial.qualified).toBe(false);
    expect(partial.remainingCents).toBe(2200);
    expect(partial.progressPct).toBe(45);
    expect(partial.formattedLine).toBe('Add $22.00 more for FREE delivery over $40.00!');
    expect(resolveEffectiveDeliveryFeeCents(495, 1800, cfg)).toBe(495);

    const unlocked = evaluateFreeDelivery(cfg, 4000);
    expect(unlocked.qualified).toBe(true);
    expect(unlocked.remainingCents).toBe(0);
    expect(unlocked.progressPct).toBe(100);
    expect(unlocked.formattedLine).toBe('FREE delivery unlocked (over $40.00)!');
    expect(resolveEffectiveDeliveryFeeCents(495, 4000, cfg)).toBe(0);
  });

  it('waives delivery fee inside calculateOrderPricing when threshold is met', () => {
    const line = {
      productId: 'p1',
      productName: 'Kebab',
      variantId: 'v1',
      variantName: 'Regular',
      basePriceCents: 2000,
      taxCode: 'GST',
      stationId: 's1',
      stationName: 'Kebab',
      quantity: 2,
      modifiers: [],
    };
    const free = calculateOrderPricing([line], {
      deliveryFeeCents: 595,
      freeDeliveryThresholdCents: 4000,
      gstRegistered: true,
      gstRatePct: 10,
    });
    expect(free.deliveryFeeCents).toBe(0);
    expect(free.totalCents).toBe(4000);

    const paid = calculateOrderPricing([line], {
      deliveryFeeCents: 595,
      freeDeliveryThresholdCents: 4500,
      gstRegistered: true,
      gstRatePct: 10,
    });
    expect(paid.deliveryFeeCents).toBe(595);
    expect(paid.totalCents).toBe(4595);
  });
});

describe('homepage-promotions helpers', () => {
  const baseNow = new Date('2026-12-26T10:00:00.000Z');
  const fiveHoursLater = new Date(baseNow.getTime() + 5 * 3600_000).toISOString();
  const tenHoursLater = new Date(baseNow.getTime() + 10 * 3600_000).toISOString();

  function makePromo(overrides: Partial<HomepagePromotionItem> = {}): HomepagePromotionItem {
    return {
      id: 'promo_1',
      enabled: true,
      title: 'Flash Deal',
      subtitle: 'Hurry!',
      badgeText: 'FLASH PROMO',
      imageUrl: '/images/hero-grill.jpg',
      variantId: 'var_1',
      promoPriceCents: 999,
      quantity: 1,
      startsAt: fiveHoursLater,
      endsAt: tenHoursLater,
      sortOrder: 0,
      createdAt: baseNow.toISOString(),
      updatedAt: baseNow.toISOString(),
      ...overrides,
    };
  }

  it('parses valid promotions and ignores malformed entries', () => {
    const parsed = parseHomepagePromotions([
      makePromo({ id: 'p1', promoPriceCents: 1199 }),
      { id: '', variantId: 'var_1' },
      null,
      makePromo({ id: 'p1', promoPriceCents: 500 }), // duplicate id skipped
    ]);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]!.promoPriceCents).toBe(1199);
  });

  it('resolves DISABLED, COMING_SOON (+5h..+10h), LIVE, and EXPIRED consistently', () => {
    const disabled = makePromo({ enabled: false });
    expect(resolvePromotionStatus(disabled, baseNow)).toBe('DISABLED');
    expect(isPromotionVisibleOnHomepage(disabled, baseNow)).toBe(false);

    const timed = makePromo();
    expect(resolvePromotionStatus(timed, baseNow)).toBe('COMING_SOON');
    expect(isPromotionVisibleOnHomepage(timed, baseNow)).toBe(true);
    expect(resolveLivePromoPriceCents([timed], 'var_1', baseNow)).toBeNull();

    const during = new Date(baseNow.getTime() + 6 * 3600_000);
    expect(resolvePromotionStatus(timed, during)).toBe('LIVE');
    expect(isPromotionVisibleOnHomepage(timed, during)).toBe(true);
    expect(resolveLivePromoPriceCents([timed], 'var_1', during)).toBe(999);

    const after = new Date(baseNow.getTime() + 10 * 3600_000);
    expect(resolvePromotionStatus(timed, after)).toBe('EXPIRED');
    expect(isPromotionVisibleOnHomepage(timed, after)).toBe(false);
    expect(resolveLivePromoPriceCents([timed], 'var_1', after)).toBeNull();
  });

  it('formats countdown durations cleanly', () => {
    expect(formatCountdownDuration(5_000)).toBe('05s');
    expect(formatCountdownDuration(125_000)).toBe('02m 05s');
    expect(formatCountdownDuration(5 * 3600_000 + 4 * 60_000 + 9_000)).toBe('05h 04m 09s');
    expect(formatCountdownDuration(26 * 3600_000)).toBe('1d 02h 00m 00s');
  });
});

describe('spice-level targeting', () => {
  it('defines Normal (default), Less Spicy, Spicy, and Extra Spicy options at $0', () => {
    expect(SPICE_LEVEL_OPTIONS.map((o) => o.name)).toEqual([
      'Normal',
      'Less Spicy',
      'Spicy',
      'Extra Spicy',
    ]);
    expect(SPICE_LEVEL_OPTIONS.find((o) => o.isDefault)?.name).toBe('Normal');
    expect(SPICE_LEVEL_OPTIONS.every((o) => o.priceDeltaCents === 0)).toBe(true);
  });

  it('matches all pides, pizzas, boneless chicken, grilled vegetables, and meats', () => {
    expect(
      shouldAttachSpiceLevelModifier({
        name: 'Spinach & Feta Pide',
        slug: 'pide-spinach-feta',
        categorySlug: 'turkish-pides',
      })
    ).toBe(true);
    expect(
      shouldAttachSpiceLevelModifier({
        name: 'Cheese Pizza',
        slug: 'pizza-cheese',
        categorySlug: 'gourmet-pizzas',
      })
    ).toBe(true);
    expect(
      shouldAttachSpiceLevelModifier({
        name: 'Boneless Chicken',
        slug: 'main-boneless-chicken',
        categorySlug: 'mains-skewers',
      })
    ).toBe(true);
    expect(
      shouldAttachSpiceLevelModifier({
        name: 'Grilled Vegetables',
        slug: 'main-grilled-vegetables',
        categorySlug: 'mains-skewers',
      })
    ).toBe(true);
    expect(
      shouldAttachSpiceLevelModifier({
        name: 'Beef Burger',
        slug: 'burger-beef',
        categorySlug: 'burgers',
      })
    ).toBe(true);
    expect(
      shouldAttachSpiceLevelModifier({
        name: 'Turkish Sucuk Pide',
        slug: 'turkish-sucuk-pide',
        categorySlug: 'pizza-pide',
      })
    ).toBe(true);
    expect(
      shouldAttachSpiceLevelModifier({
        name: 'Mixed Vegetables',
        slug: 'side-mixed-vegetables',
        categorySlug: 'sides',
      })
    ).toBe(true);
  });

  it('excludes kebabs, snack packs, lunch boxes, hot entrees, drinks, desserts, dips, sides (except mixed veg), and bread', () => {
    expect(
      shouldAttachSpiceLevelModifier({
        name: 'Chicken Kebab Roll',
        slug: 'chicken-kebab-roll',
        categorySlug: 'kebab-rolls',
      })
    ).toBe(false);
    expect(
      shouldAttachSpiceLevelModifier({
        name: 'Chicken Snack Pack',
        slug: 'chicken-snack-pack',
        categorySlug: 'snack-packs',
      })
    ).toBe(false);
    expect(
      shouldAttachSpiceLevelModifier({
        name: 'Lamb / Beef Lunch Box',
        slug: 'lunch-box-lamb-beef',
        categorySlug: 'lunch-boxes',
      })
    ).toBe(false);
    expect(
      shouldAttachSpiceLevelModifier({
        name: 'Crumbed Parmesan Chicken (6 pcs)',
        slug: 'entree-parmesan-chicken',
        categorySlug: 'hot-entrees',
      })
    ).toBe(false);
    expect(
      shouldAttachSpiceLevelModifier({
        name: 'Can Drink (375ml)',
        slug: 'bev-can-375ml',
        categorySlug: 'beverages',
      })
    ).toBe(false);
    expect(
      shouldAttachSpiceLevelModifier({
        name: 'Pistachio Baklava',
        slug: 'dessert-pistachio-baklava',
        categorySlug: 'desserts',
      })
    ).toBe(false);
    expect(
      shouldAttachSpiceLevelModifier({
        name: 'Garlic Dip',
        slug: 'dip-garlic',
        categorySlug: 'homemade-dips',
      })
    ).toBe(false);
    expect(
      shouldAttachSpiceLevelModifier({
        name: 'Hot Chips',
        slug: 'side-chips',
        categorySlug: 'sides',
      })
    ).toBe(false);
  });
});
