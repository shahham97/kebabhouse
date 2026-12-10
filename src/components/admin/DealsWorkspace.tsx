'use client';

import React from 'react';
import { Award, Sparkles, Tag, Ticket } from 'lucide-react';
import { AdminSubTabs, useAdminTab, type AdminSubTabItem } from './AdminSubTabs';
import { DealsManager } from './DealsManager';
import { UpsellRulesManager } from './UpsellRulesManager';

const DEALS_TAB_KEYS = ['upsells', 'deals', 'coupons', 'loyalty'] as const;
type DealsTabKey = (typeof DEALS_TAB_KEYS)[number];

type DealsData = Parameters<typeof DealsManager>[0]['data'];
type UpsellProps = Parameters<typeof UpsellRulesManager>[0];

export function DealsWorkspace({
  data,
  upsellRules,
  categories,
  products,
  initialTab,
}: {
  data: DealsData;
  upsellRules: UpsellProps['upsellRules'];
  categories: UpsellProps['categories'];
  products: UpsellProps['products'];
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

      {activeTab === 'deals' && <DealsManager data={data} view="deals" />}
      {activeTab === 'coupons' && <DealsManager data={data} view="coupons" />}
      {activeTab === 'loyalty' && <DealsManager data={data} view="loyalty" />}
    </div>
  );
}
