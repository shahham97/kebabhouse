'use client';

import React from 'react';
import Link from 'next/link';
import {
  Boxes,
  CalendarClock,
  Clock,
  KeyRound,
  LayoutGrid,
  MapPin,
  ReceiptText,
  Sparkles,
  Store,
} from 'lucide-react';
import type { MaskedPaymentSettings } from '@/lib/secrets';
import type { StoreFeatureConfig } from '@/lib/store-config';
import { AdminSubTabs, useAdminTab, type AdminSubTabItem } from './AdminSubTabs';
import { AdvancedSettingsPanels } from './AdvancedSettingsPanels';
import { FreeDeliverySettingsCard } from './FreeDeliverySettingsCard';
import { SettingsManager } from './SettingsManager';
import { formatAUD } from '@/lib/money';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const SETTINGS_TAB_KEYS = [
  'general',
  'payments',
  'modules',
  'checkout-promo',
  'site-format',
  'delivery',
  'schedules',
] as const;

type SettingsTabKey = (typeof SETTINGS_TAB_KEYS)[number];

export interface AdminSettingsPayload {
  featureConfig: StoreFeatureConfig;
  paymentSettings: MaskedPaymentSettings;
  store: {
    id: string;
    name: string;
    slug: string;
    abn: string;
    phone: string;
    email: string;
    address: string;
    timezone: string;
    currency: string;
    gstRatePct: number;
    gstRegistered: boolean;
    cardSurchargeBps: number;
    holidaySurchargeBps: number;
    soloMode: boolean;
    autoAcceptWeb: boolean;
    onlinePaused: boolean;
    pauseMessage: string;
    negativeStockPolicy: string;
  };
  openingHours: Array<{
    id: string;
    dayOfWeek: number;
    openTime: string;
    closeTime: string;
    isClosed: boolean;
  }>;
  deliveryZones: Array<{
    id: string;
    name: string;
    postcodes: string;
    feeCents: number;
    minOrderCents: number;
    travelMinutes: number;
    active: boolean;
  }>;
  timeSlotRules: Array<{
    id: string;
    fulfilment: string;
    slotMinutes: number;
    minLeadMinutes: number;
    maxDaysAhead: number;
    maxOrdersPerSlot: number;
    maxItemsPerSlot: number;
  }>;
  receiptTemplates: Array<{
    id: string;
    version: number;
    headerText: string;
    footerText: string;
    showAbn: boolean;
    showGstLine: boolean;
    active: boolean;
  }>;
}

export function SettingsWorkspace({
  data,
  initialTab,
}: {
  data: AdminSettingsPayload;
  initialTab?: string;
}) {
  const [activeTab, setActiveTab] = useAdminTab<SettingsTabKey>(
    SETTINGS_TAB_KEYS,
    'general',
    initialTab
  );

  const tabs: AdminSubTabItem[] = [
    {
      key: 'general',
      label: 'Business & Tax',
      description: 'Store profile, Australian ABN/GST tax rules, surcharges, and online order switches.',
      icon: Store,
    },
    {
      key: 'payments',
      label: 'Payments & Gateways',
      description: 'Encrypted Stripe keys, Apple Pay & Google Pay, webhooks, and card surcharge configuration.',
      icon: KeyRound,
      badge: data.paymentSettings.hasLiveStripe ? 'LIVE' : 'TEST',
      badgeTone: data.paymentSettings.hasLiveStripe ? 'ok' : 'warn',
    },
    {
      key: 'modules',
      label: 'Modules & Stock Mode',
      description: 'Enable or isolate ingredient recipe tracking vs. simple In Stock / Out of Stock toggles.',
      icon: Boxes,
      badge: data.featureConfig.inventoryTrackingEnabled ? 'Inventory ON' : 'Simple',
      badgeTone: data.featureConfig.inventoryTrackingEnabled ? 'ok' : 'default',
    },
    {
      key: 'checkout-promo',
      label: 'Checkout Pop-Up',
      description: 'Configure the automatic checkout offer modal and spend-threshold runtime discount.',
      icon: Sparkles,
      badge: data.featureConfig.checkoutPromoPopup.enabled ? 'ON' : 'OFF',
      badgeTone: data.featureConfig.checkoutPromoPopup.enabled ? 'ok' : 'default',
    },
    {
      key: 'site-format',
      label: 'Site Display & Format',
      description: 'Control storefront hero strip, time format, menu layout, Halal, spicy, and GST badges.',
      icon: LayoutGrid,
    },
    {
      key: 'delivery',
      label: 'Delivery Zones',
      description: 'Configure free delivery threshold, postcode zones, delivery fees, and minimum order rules.',
      icon: MapPin,
      badge: data.featureConfig.freeDelivery.enabled
        ? `Free ≥ ${formatAUD(data.featureConfig.freeDelivery.thresholdCents)}`
        : data.deliveryZones.length,
      badgeTone: data.featureConfig.freeDelivery.enabled ? 'ok' : 'default',
    },
    {
      key: 'schedules',
      label: 'Hours, Slots & Receipts',
      description: 'Review trading hours, pickup/delivery slot capacities, and active receipt versions.',
      icon: Clock,
    },
  ];

  return (
    <div className="space-y-6">
      <AdminSubTabs
        tabs={tabs}
        activeTab={activeTab}
        onChange={(key) => setActiveTab(key as SettingsTabKey)}
        ariaLabel="Store and backend settings tabs"
      />

      {activeTab === 'general' && <SettingsManager data={data} section="business" />}

      {activeTab === 'payments' && (
        <AdvancedSettingsPanels
          paymentSettings={data.paymentSettings}
          featureConfig={data.featureConfig}
          initialCardSurchargeBps={data.store.cardSurchargeBps}
          section="payments"
        />
      )}

      {activeTab === 'modules' && (
        <AdvancedSettingsPanels
          paymentSettings={data.paymentSettings}
          featureConfig={data.featureConfig}
          initialCardSurchargeBps={data.store.cardSurchargeBps}
          section="modules"
        />
      )}

      {activeTab === 'checkout-promo' && (
        <AdvancedSettingsPanels
          paymentSettings={data.paymentSettings}
          featureConfig={data.featureConfig}
          initialCardSurchargeBps={data.store.cardSurchargeBps}
          section="popup"
        />
      )}

      {activeTab === 'site-format' && (
        <AdvancedSettingsPanels
          paymentSettings={data.paymentSettings}
          featureConfig={data.featureConfig}
          initialCardSurchargeBps={data.store.cardSurchargeBps}
          section="format"
        />
      )}

      {activeTab === 'delivery' && (
        <div className="space-y-6">
          <FreeDeliverySettingsCard initialConfig={data.featureConfig.freeDelivery} />
          <SettingsManager data={data} section="delivery" />
        </div>
      )}

      {activeTab === 'schedules' && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Opening Hours */}
          <div className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-ember" />
              <h2 className="font-display text-base font-bold text-char">Opening Hours</h2>
            </div>
            {data.openingHours.length === 0 ? (
              <p className="mt-3 text-sm text-smoke">No opening hours configured.</p>
            ) : (
              <ul className="mt-3 space-y-1.5 text-xs">
                {data.openingHours.map((h) => (
                  <li
                    key={h.id}
                    className="flex items-center justify-between rounded-lg bg-cream px-3 py-1.5"
                  >
                    <span className="font-semibold text-char">
                      {DAY_NAMES[h.dayOfWeek] ?? `Day ${h.dayOfWeek}`}
                    </span>
                    <span className="font-mono text-smoke">
                      {h.isClosed ? 'Closed' : `${h.openTime} – ${h.closeTime}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Time Slot Rules */}
          <div className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-ember" />
              <h2 className="font-display text-base font-bold text-char">Time Slot Rules</h2>
            </div>
            {data.timeSlotRules.length === 0 ? (
              <p className="mt-3 text-sm text-smoke">No time slot rules configured.</p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs">
                {data.timeSlotRules.map((t) => (
                  <li key={t.id} className="rounded-xl bg-cream p-3">
                    <div className="font-mono font-bold text-char">{t.fulfilment}</div>
                    <div className="mt-1 text-smoke tabular-nums">
                      {t.slotMinutes}m slots · min {t.minLeadMinutes}m lead · up to {t.maxDaysAhead}d
                      ahead
                    </div>
                    <div className="mt-0.5 text-smoke tabular-nums">
                      Cap: {t.maxOrdersPerSlot} orders / {t.maxItemsPerSlot} items per slot
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Receipt Templates */}
          <div className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ReceiptText className="h-4 w-4 text-ember" />
                  <h2 className="font-display text-base font-bold text-char">Receipt Templates</h2>
                </div>
                <Link
                  href="/admin/billing"
                  className="text-xs font-bold text-ember hover:underline"
                >
                  Edit in Bill &amp; Receipts →
                </Link>
              </div>
              {data.receiptTemplates.length === 0 ? (
                <p className="mt-3 text-sm text-smoke">No receipt templates configured.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-xs">
                  {data.receiptTemplates.map((r) => (
                    <li key={r.id} className="rounded-xl bg-cream p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-char">v{r.version}</span>
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                            r.active ? 'bg-herb/15 text-herb' : 'bg-smoke/15 text-smoke'
                          }`}
                        >
                          {r.active ? 'Active' : 'Archived'}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-char">{r.headerText}</p>
                      <p className="mt-0.5 line-clamp-2 text-smoke">{r.footerText}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
