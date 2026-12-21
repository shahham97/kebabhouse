import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MEAL_UPSELL_POPUP_CONFIG,
  mergeStoreFeatureConfig,
  parseStoreFeatureConfig,
  type MealUpsellPopupConfig,
} from '@/lib/store-config';
import { shouldTriggerMealUpsellPopup } from '@/modules/meal-upsell/eligibility';
import { splitMealUpsellComboPrice } from '@/modules/meal-upsell/types';

const BASE_CONFIG: MealUpsellPopupConfig = {
  ...DEFAULT_MEAL_UPSELL_POPUP_CONFIG,
  enabled: true,
  excludedCategoryIds: ['cat-beverages', 'cat-sides', 'cat-banquets'],
  excludedProductIds: ['prod-garlic-bread'],
  mealModifierGroupIds: ['mg-make-it-a-meal'],
  frequency: 'EVERY_ELIGIBLE_ADD',
};

const SAMPLE_OPTIONS = [{ id: 'opt-1' }, { id: 'opt-2' }];

describe('Meal Upsell Pop-up Eligibility', () => {
  it('triggers for an eligible main item without a meal deal', () => {
    const result = shouldTriggerMealUpsellPopup({
      config: BASE_CONFIG,
      options: SAMPLE_OPTIONS,
      item: {
        productId: 'prod-chicken-kebab',
        categoryId: 'cat-kebab-rolls',
        modifiers: [
          { groupId: 'mg-sauces', groupName: 'Choice of Sauces', optionName: 'Garlic Sauce' },
        ],
      },
      hasShownInSession: false,
    });
    expect(result).toBe(true);
  });

  it('triggers on EVERY eligible add when frequency is EVERY_ELIGIBLE_ADD', () => {
    const result = shouldTriggerMealUpsellPopup({
      config: BASE_CONFIG,
      options: SAMPLE_OPTIONS,
      item: {
        productId: 'prod-meat-pizza',
        categoryId: 'cat-pizzas',
      },
      hasShownInSession: true,
    });
    expect(result).toBe(true);
  });

  it('does NOT trigger a second time when frequency is ONCE_PER_SESSION', () => {
    const onceConfig: MealUpsellPopupConfig = {
      ...BASE_CONFIG,
      frequency: 'ONCE_PER_SESSION',
    };
    expect(
      shouldTriggerMealUpsellPopup({
        config: onceConfig,
        options: SAMPLE_OPTIONS,
        item: { productId: 'prod-chicken-kebab', categoryId: 'cat-kebab-rolls' },
        hasShownInSession: false,
      })
    ).toBe(true);

    expect(
      shouldTriggerMealUpsellPopup({
        config: onceConfig,
        options: SAMPLE_OPTIONS,
        item: { productId: 'prod-chicken-kebab', categoryId: 'cat-kebab-rolls' },
        hasShownInSession: true,
      })
    ).toBe(false);
  });

  it('does NOT trigger for excluded categories (Beverages, Sides, Banquets)', () => {
    for (const categoryId of ['cat-beverages', 'cat-sides', 'cat-banquets']) {
      const result = shouldTriggerMealUpsellPopup({
        config: BASE_CONFIG,
        options: SAMPLE_OPTIONS,
        item: { productId: 'prod-item', categoryId },
        hasShownInSession: false,
      });
      expect(result).toBe(false);
    }
  });

  it('does NOT trigger for an explicitly excluded productId', () => {
    const result = shouldTriggerMealUpsellPopup({
      config: BASE_CONFIG,
      options: SAMPLE_OPTIONS,
      item: { productId: 'prod-garlic-bread', categoryId: 'cat-pide' },
      hasShownInSession: false,
    });
    expect(result).toBe(false);
  });

  it('does NOT trigger when item.hasMealDeal is true', () => {
    const result = shouldTriggerMealUpsellPopup({
      config: BASE_CONFIG,
      options: SAMPLE_OPTIONS,
      item: {
        productId: 'prod-chicken-kebab',
        categoryId: 'cat-kebab-rolls',
        hasMealDeal: true,
      },
      hasShownInSession: false,
    });
    expect(result).toBe(false);
  });

  it('does NOT trigger when item has a "Make It a Meal" or "Add Chips & Can Drink" modifier', () => {
    expect(
      shouldTriggerMealUpsellPopup({
        config: BASE_CONFIG,
        options: SAMPLE_OPTIONS,
        item: {
          productId: 'prod-chicken-kebab',
          categoryId: 'cat-kebab-rolls',
          modifiers: [
            { groupName: 'Make It a Meal', optionName: 'Add Chips & Can Drink' },
          ],
        },
        hasShownInSession: false,
      })
    ).toBe(false);

    expect(
      shouldTriggerMealUpsellPopup({
        config: BASE_CONFIG,
        options: SAMPLE_OPTIONS,
        item: {
          productId: 'prod-chicken-kebab',
          categoryId: 'cat-kebab-rolls',
          modifiers: [
            { groupName: 'Extras', optionName: 'Add Chips & Drink' },
          ],
        },
        hasShownInSession: false,
      })
    ).toBe(false);
  });

  it('does NOT trigger when a modifier belongs to configured mealModifierGroupIds', () => {
    const result = shouldTriggerMealUpsellPopup({
      config: BASE_CONFIG,
      options: SAMPLE_OPTIONS,
      item: {
        productId: 'prod-chicken-kebab',
        categoryId: 'cat-kebab-rolls',
        modifiers: [
          { groupId: 'mg-make-it-a-meal', groupName: 'Combo Upgrade', optionName: 'Combo A' },
        ],
      },
      hasShownInSession: false,
    });
    expect(result).toBe(false);
  });

  it('does NOT trigger when config is disabled or no active options exist', () => {
    expect(
      shouldTriggerMealUpsellPopup({
        config: { ...BASE_CONFIG, enabled: false },
        options: SAMPLE_OPTIONS,
        item: { productId: 'prod-chicken-kebab', categoryId: 'cat-kebab-rolls' },
        hasShownInSession: false,
      })
    ).toBe(false);

    expect(
      shouldTriggerMealUpsellPopup({
        config: BASE_CONFIG,
        options: [],
        item: { productId: 'prod-chicken-kebab', categoryId: 'cat-kebab-rolls' },
        hasShownInSession: false,
      })
    ).toBe(false);
  });
});

describe('Meal Upsell Combo Pricing & Store Config', () => {
  it('splits combo offerPriceCents deterministically across primary and secondary variants', () => {
    expect(splitMealUpsellComboPrice(500, 500, true)).toEqual({
      primaryPriceCents: 500,
      secondaryPriceCents: 0,
    });
    expect(splitMealUpsellComboPrice(650, 500, true)).toEqual({
      primaryPriceCents: 500,
      secondaryPriceCents: 150,
    });
    expect(splitMealUpsellComboPrice(300, 350, false)).toEqual({
      primaryPriceCents: 300,
      secondaryPriceCents: 0,
    });
  });

  it('parses and merges mealUpsellPopup safely without disturbing existing brandingJson keys', () => {
    const initial = {
      customThemeToken: '#C8401E',
      checkoutPromoPopup: { enabled: true, title: 'Save 5%' },
    };
    const parsed = parseStoreFeatureConfig(initial);
    expect(parsed.mealUpsellPopup.enabled).toBe(true);
    expect(parsed.mealUpsellPopup.frequency).toBe('EVERY_ELIGIBLE_ADD');

    const merged = mergeStoreFeatureConfig(initial, {
      mealUpsellPopup: {
        ...parsed.mealUpsellPopup,
        excludedCategoryIds: ['cat-beverages'],
        frequency: 'ONCE_PER_SESSION',
      },
    });
    expect(merged.customThemeToken).toBe('#C8401E');
    const reparsed = parseStoreFeatureConfig(merged);
    expect(reparsed.checkoutPromoPopup.enabled).toBe(true);
    expect(reparsed.mealUpsellPopup.excludedCategoryIds).toEqual(['cat-beverages']);
    expect(reparsed.mealUpsellPopup.frequency).toBe('ONCE_PER_SESSION');
  });
});
