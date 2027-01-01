'use client';

import React from 'react';
import { Award, Flame, Gift, Sparkles, Tag, Ticket, Utensils } from 'lucide-react';
import { AdminSubTabs, useAdminTab, type AdminSubTabItem } from './AdminSubTabs';
import { DealsManager } from './DealsManager';
import { HomepagePromotionsManager } from './HomepagePromotionsManager';
import { MealUpsellManager } from './MealUpsellManager';
import { SpendRewardManager } from './SpendRewardManager';
import { UpsellRulesManager } from './UpsellRulesManager';
import type { HomepagePromotionItem } from '@/lib/homepage-promotions';
import { DEFAULT_SPEND_REWARD_CONFIG, type SpendRewardConfig } from '@/lib/spend-reward';
import type { AdminMealUpsellData } from '@/modules/meal-upsell/types';

const DEALS_TAB_KEYS = ['upsells', 'promotions', 'spend-reward', 'meal-popup', 'deals', 'coupons', 'loyalty'] as const;
type DealsTabKey = (typeof DEALS_TAB_KEYS)[number];

type DealsData = Parameters<typeof DealsManager>[0]['data'] & {
  homepagePromotions?: HomepagePromotionItem[];
  spendReward?: SpendRewardConfig;
  storeTimezone?: string;
  serverNowIso?: string;
};
type UpsellProps = Parameters<typeof UpsellRulesManager>[0];

export function DealsWorkspace({
  data,
  upsellRules,
  categories,
  products,
  mealUpsellData,
  initialTab,
}: {
  data: DealsData;
  upsellRules: UpsellProps['upsellRules'];
  categories: UpsellProps['categories'];
  products: UpsellProps['products'];
  mealUpsellData: AdminMealUpsellData;
  initialTab?: string;
}) {
  const [activeTab, setActiveTab] = useAdminTab<DealsTabKey>(
    DEALS_TAB_KEYS,
    'upsells',
    initialTab
  );

  const tabs: AdminSubTabItem[] = [
    {
      key: 'upsells',
      label: 'Paired Upsells',
      description: 'Configure add-on upsell prompts shown inside product customisation modals.',
      icon: Sparkles,
      badge: upsellRules.length,
    },
    {
      key: 'promotions',
      label: 'Homepage Promotions',
      description: 'Timed flash promo stamps displayed below the Hero with Coming Soon countdown & 1-click Add to Cart.',
      icon: Flame,
      badge: (data.homepagePromotions ?? []).filter((p) => p.enabled).length || undefined,
      badgeTone: (data.homepagePromotions ?? []).some((p) => p.enabled) ? 'ok' : 'default',
    },
    {
      key: 'spend-reward',
      label: 'Spend & Get Free',
      description: 'Show a prominent banner and reward a free item automatically when customers spend $X (no promo code).',
      icon: Gift,
      badge: data.spendReward?.enabled ? 'Live' : undefined,
      badgeTone: data.spendReward?.enabled ? 'ok' : 'default',
    },
    {
      key: 'meal-popup',
      label: 'Make-a-Meal Pop-up',
      description: 'Configure the cart add-on pop-up for hot chips, drinks, water, and meal combos.',
      icon: Utensils,
      badge: mealUpsellData.options.filter((o) => o.active).length,
      badgeTone: mealUpsellData.config.enabled ? 'ok' : 'default',
    },
    {
      key: 'deals',
      label: 'Combo Deals',
      description: 'Create and pause bundle combos for Web and Till POS.',
      icon: Tag,
      badge: data.deals.length,
    },
    {
      key: 'coupons',
      label: 'Promo Coupons',
      description: 'Manage percentage or fixed discount coupon codes and usage limits.',
      icon: Ticket,
      badge: data.coupons.length,
    },
    {
      key: 'loyalty',
      label: 'Loyalty Rules',
      description: 'Review active Star Rewards points earning and redemption rates.',
      icon: Award,
      badge: data.loyaltyRule?.active ? 'Active' : undefined,
      badgeTone: data.loyaltyRule?.active ? 'ok' : 'default',
    },
  ];

  return (
    <div className="space-y-6">
      <AdminSubTabs
        tabs={tabs}
        activeTab={activeTab}
        onChange={(key) => setActiveTab(key as DealsTabKey)}
        ariaLabel="Deals, coupons and upsells tabs"
      />

      {activeTab === 'upsells' && (
        <UpsellRulesManager
          upsellRules={upsellRules}
          categories={categories}
          products={products}
        />
      )}

      {activeTab === 'meal-popup' && <MealUpsellManager data={mealUpsellData} />}

      {activeTab === 'promotions' && (
        <HomepagePromotionsManager
          initialPromotions={data.homepagePromotions ?? []}
          products={products}
          storeTimezone={data.storeTimezone ?? 'Australia/Canberra'}
          serverNowIso={data.serverNowIso ?? new Date().toISOString()}
        />
      )}

      {activeTab === 'spend-reward' && (
        <SpendRewardManager
          initialConfig={data.spendReward ?? DEFAULT_SPEND_REWARD_CONFIG}
          products={products}
          storeTimezone={data.storeTimezone ?? 'Australia/Canberra'}
          serverNowIso={data.serverNowIso ?? new Date().toISOString()}
        />
      )}

      {activeTab === 'deals' && (
        <DealsManager
          data={data}
          view="deals"
          categories={categories}
          products={products}
        />
      )}
      {activeTab === 'coupons' && <DealsManager data={data} view="coupons" />}
      {activeTab === 'loyalty' && <DealsManager data={data} view="loyalty" />}
    </div>
  );
}
