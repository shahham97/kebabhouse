import type { MealUpsellPopupConfig } from '@/lib/store-config';
import type { PublicMealUpsellOption } from './types';

export const MEAL_DEAL_KEYWORD_REGEX = /make it a meal|chips\s*&\s*(can|drink|water)/i;

export interface MealUpsellTriggerModifier {
  optionId?: string;
  groupId?: string;
  groupName: string;
  optionName: string;
}

export interface MealUpsellTriggerItem {
  productId: string;
  categoryId?: string;
  hasMealDeal?: boolean;
  modifiers?: MealUpsellTriggerModifier[];
}

export interface ShouldTriggerMealUpsellInput {
  config: MealUpsellPopupConfig;
  options: Pick<PublicMealUpsellOption, 'id'>[];
  item: MealUpsellTriggerItem;
  hasShownInSession: boolean;
}

/**
 * Checks whether an item already carries a meal-deal modifier (either via an
 * explicit flag, an admin-configured meal modifier group ID, or a matching
 * meal-deal keyword on group/option names).
 */
export function itemHasMealDealModifier(
  item: MealUpsellTriggerItem,
  mealModifierGroupIds: readonly string[] = []
): boolean {
  if (item.hasMealDeal) return true;
  const mods = item.modifiers ?? [];
  if (mods.length === 0) return false;

  const groupIdSet = new Set(mealModifierGroupIds);
  for (const mod of mods) {
    if (mod.groupId && groupIdSet.has(mod.groupId)) {
      return true;
    }
    if (
      MEAL_DEAL_KEYWORD_REGEX.test(mod.groupName) ||
      MEAL_DEAL_KEYWORD_REGEX.test(mod.optionName)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Pure predicate deciding whether adding `item` to the cart should trigger the
 * "Make It a Meal?" upsell pop-up.
 */
export function shouldTriggerMealUpsellPopup({
  config,
  options,
  item,
  hasShownInSession,
}: ShouldTriggerMealUpsellInput): boolean {
  if (!config.enabled) return false;
  if (options.length === 0) return false;

  if (config.frequency === 'ONCE_PER_SESSION' && hasShownInSession) {
    return false;
  }

  if (item.categoryId && config.excludedCategoryIds.includes(item.categoryId)) {
    return false;
  }

  if (config.excludedProductIds.includes(item.productId)) {
    return false;
  }

  if (itemHasMealDealModifier(item, config.mealModifierGroupIds)) {
    return false;
  }

  return true;
}
