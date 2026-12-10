'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Boxes,
  KeyRound,
  LayoutGrid,
  Lock,
  Save,
  Sparkles,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  savePaymentSettingsAction,
  updateFeatureConfigAction,
} from '@/modules/admin/actions';
import type { MaskedPaymentSettings } from '@/lib/secrets';
import type { StoreFeatureConfig } from '@/lib/store-config';

export type AdvancedSettingsSection = 'all' | 'payments' | 'modules' | 'popup' | 'format';

interface AdvancedSettingsPanelsProps {
  paymentSettings: MaskedPaymentSettings;
  featureConfig: StoreFeatureConfig;
  initialCardSurchargeBps: number;
  section?: AdvancedSettingsSection;
}

export function AdvancedSettingsPanels({
  paymentSettings,
  featureConfig,
  initialCardSurchargeBps,
  section = 'all',
}: AdvancedSettingsPanelsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // 1. Password-gated Payment & Webhook Settings
  const [stripePublishableKey, setStripePublishableKey] = useState(
    paymentSettings.stripePublishableKey
  );
  const [stripeSecretKey, setStripeSecretKey] = useState('');
  const [stripeWebhookSecret, setStripeWebhookSecret] = useState('');
  const [paypalClientId, setPaypalClientId] = useState(paymentSettings.paypalClientId);
  const [paypalClientSecret, setPaypalClientSecret] = useState('');
  const [paypalEnv, setPaypalEnv] = useState<'sandbox' | 'live'>(paymentSettings.paypalEnv);
  const [payCardSurchargeBps, setPayCardSurchargeBps] = useState(String(initialCardSurchargeBps));
  const [adminPassword, setAdminPassword] = useState('');

  // 2. Inventory & Ingredients Module Toggle
  const [inventoryTrackingEnabled, setInventoryTrackingEnabled] = useState(
    featureConfig.inventoryTrackingEnabled
  );

  // 3. Checkout Promo Pop-Up & Runtime Auto-Discount
  const [popupEnabled, setPopupEnabled] = useState(featureConfig.checkoutPromoPopup.enabled);
  const [popupBadge, setPopupBadge] = useState(featureConfig.checkoutPromoPopup.badgeText);
  const [popupTitle, setPopupTitle] = useState(featureConfig.checkoutPromoPopup.title);
  const [popupSubtitle, setPopupSubtitle] = useState(featureConfig.checkoutPromoPopup.subtitle);
  const [popupCta, setPopupCta] = useState(featureConfig.checkoutPromoPopup.ctaLabel);
  const [popupDiscountType, setPopupDiscountType] = useState<'NONE' | 'PERCENT' | 'FIXED'>(
    featureConfig.checkoutPromoPopup.discountType
  );
  const [popupDiscountValue, setPopupDiscountValue] = useState(
    featureConfig.checkoutPromoPopup.discountType === 'FIXED'
      ? (featureConfig.checkoutPromoPopup.discountValue / 100).toFixed(2)
      : String(featureConfig.checkoutPromoPopup.discountValue)
  );
  const [popupMinSpendDollars, setPopupMinSpendDollars] = useState(
    (featureConfig.checkoutPromoPopup.minSpendCents / 100).toFixed(2)
  );
  const [popupCouponCode, setPopupCouponCode] = useState(
    featureConfig.checkoutPromoPopup.couponCode
  );

  // 4. Site Format Settings
  const [showGstNote, setShowGstNote] = useState(featureConfig.siteFormat.showGstNote);
  const [showHalalBadge, setShowHalalBadge] = useState(featureConfig.siteFormat.showHalalBadge);
  const [showSpicyBadges, setShowSpicyBadges] = useState(featureConfig.siteFormat.showSpicyBadges);
  const [timeFormat, setTimeFormat] = useState<'12h' | '24h'>(featureConfig.siteFormat.timeFormat);
  const [heroEyebrow, setHeroEyebrow] = useState(featureConfig.siteFormat.heroEyebrow);
  const [menuLayout, setMenuLayout] = useState<'grid' | 'compact'>(
    featureConfig.siteFormat.menuLayout
  );

  const handleSavePaymentSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!adminPassword.trim()) {
      setFeedback({
        type: 'err',
        text: 'Enter your Admin password to authorize payment setting changes.',
      });
      return;
    }

    startTransition(async () => {
      const res = await savePaymentSettingsAction({
        adminPassword,
        stripePublishableKey: stripePublishableKey.trim(),
        stripeSecretKey: stripeSecretKey.trim(),
        stripeWebhookSecret: stripeWebhookSecret.trim(),
        paypalClientId: paypalClientId.trim(),
        paypalClientSecret: paypalClientSecret.trim(),
        paypalEnv,
        cardSurchargeBps: Math.max(0, Number(payCardSurchargeBps) || 0),
      });
      setAdminPassword('');
      if (res.ok) {
        setStripeSecretKey('');
        setStripeWebhookSecret('');
        setPaypalClientSecret('');
        setFeedback({
          type: 'ok',
          text: 'Payment gateway & webhook settings encrypted and saved.',
        });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  const handleToggleInventory = (nextValue: boolean) => {
    setFeedback(null);
    setInventoryTrackingEnabled(nextValue);
    startTransition(async () => {
      const res = await updateFeatureConfigAction({
        inventoryTrackingEnabled: nextValue,
      });
      if (res.ok) {
        setFeedback({
          type: 'ok',
          text: nextValue
            ? 'Ingredients & Inventory tracking enabled.'
            : 'Ingredients & Inventory module disabled — Simple Stock In / Out toggles are now active in Catalogue.',
        });
        router.refresh();
      } else {
        setInventoryTrackingEnabled(!nextValue);
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  const buildPopupPayload = () => {
    const parsedDiscountValue =
      popupDiscountType === 'FIXED'
        ? Math.round((Number(popupDiscountValue) || 0) * 100)
        : Math.round(Number(popupDiscountValue) || 0);
    const parsedMinSpendCents = Math.round((Number(popupMinSpendDollars) || 0) * 100);
    return {
      enabled: popupEnabled,
      badgeText: popupBadge,
      title: popupTitle,
      subtitle: popupSubtitle,
      ctaLabel: popupCta,
      discountType: popupDiscountType,
      discountValue: Math.max(0, parsedDiscountValue),
      minSpendCents: Math.max(0, parsedMinSpendCents),
      couponCode: popupCouponCode.trim().toUpperCase(),
    };
  };

  const buildSiteFormatPayload = () => ({
    showGstNote,
    showHalalBadge,
    showSpicyBadges,
    timeFormat,
    heroEyebrow,
    menuLayout,
  });

  const handleSavePopup = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await updateFeatureConfigAction({
        checkoutPromoPopup: buildPopupPayload(),
      });
      if (res.ok) {
        setFeedback({
          type: 'ok',
          text: 'Checkout pop-up promo rules saved live.',
        });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  const handleSaveSiteFormat = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await updateFeatureConfigAction({
        siteFormat: buildSiteFormatPayload(),
      });
      if (res.ok) {
        setFeedback({
          type: 'ok',
          text: 'Site display & format settings saved live.',
        });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  const handleSavePopupAndFormat = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await updateFeatureConfigAction({
        checkoutPromoPopup: buildPopupPayload(),
        siteFormat: buildSiteFormatPayload(),
      });
      if (res.ok) {
        setFeedback({
          type: 'ok',
          text: 'Checkout pop-up promo rules and site format settings saved live.',
        });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  const showPayments = section === 'all' || section === 'payments';
  const showModules = section === 'all' || section === 'modules';
  const showPopup = section === 'all' || section === 'popup';
  const showFormat = section === 'all' || section === 'format';

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'ok'
              ? 'border-herb/30 bg-herb/10 text-herb'
              : 'border-chilli/30 bg-chilli/10 text-chilli'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. Payment Gateway & Stripe Webhook Settings (Admin Password Required) */}
      {showPayments && (
      <form
        onSubmit={handleSavePaymentSettings}
        className="rounded-2xl border border-border-warm bg-white p-6 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-ember" />
              <h2 className="font-display text-xl font-bold text-char">
                Payment Gateway &amp; Stripe Webhook Settings
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-smoke">
              Encrypted at rest with AES-256-GCM. Admin password verification is required every
              time payment credentials or webhook secrets are modified.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
            <span
              className={`rounded-full px-2.5 py-0.5 font-bold ${
                paymentSettings.hasLiveStripe
                  ? 'bg-herb/15 text-herb'
                  : 'bg-saffron/25 text-char'
              }`}
            >
              Stripe: {paymentSettings.hasLiveStripe ? 'LIVE' : 'TEST FALLBACK'}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 font-bold ${
                paymentSettings.hasLivePayPal
                  ? 'bg-herb/15 text-herb'
                  : 'bg-cream-deep text-smoke'
              }`}
            >
              PayPal: {paymentSettings.hasLivePayPal ? paymentSettings.paypalEnv.toUpperCase() : 'NOT SET'}
            </span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-smoke">
              Stripe Publishable Key
            </label>
            <input
              type="text"
              value={stripePublishableKey}
              onChange={(e) => setStripePublishableKey(e.target.value)}
              placeholder="pk_live_..."
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-smoke">
              Stripe Secret Key{' '}
              {paymentSettings.stripeSecretKeyMasked && (
                <span className="font-mono text-herb">
                  ({paymentSettings.stripeSecretKeyMasked})
                </span>
              )}
            </label>
            <input
              type="password"
              value={stripeSecretKey}
              onChange={(e) => setStripeSecretKey(e.target.value)}
              placeholder="Leave blank to keep existing key"
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-smoke">
              Stripe Webhook Secret{' '}
              {paymentSettings.stripeWebhookSecretMasked && (
                <span className="font-mono text-herb">
                  ({paymentSettings.stripeWebhookSecretMasked})
                </span>
              )}
            </label>
            <input
              type="password"
              value={stripeWebhookSecret}
              onChange={(e) => setStripeWebhookSecret(e.target.value)}
              placeholder="whsec_... (leave blank to keep)"
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-smoke">PayPal Client ID</label>
            <input
              type="text"
              value={paypalClientId}
              onChange={(e) => setPaypalClientId(e.target.value)}
              placeholder="PayPal REST App Client ID"
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-smoke">
              PayPal Client Secret{' '}
              {paymentSettings.paypalClientSecretMasked && (
                <span className="font-mono text-herb">
                  ({paymentSettings.paypalClientSecretMasked})
                </span>
              )}
            </label>
            <input
              type="password"
              value={paypalClientSecret}
              onChange={(e) => setPaypalClientSecret(e.target.value)}
              placeholder="Leave blank to keep existing secret"
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-smoke">PayPal Mode</label>
              <select
                value={paypalEnv}
                onChange={(e) => setPaypalEnv(e.target.value as 'sandbox' | 'live')}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs font-semibold text-char"
              >
                <option value="sandbox">Sandbox</option>
                <option value="live">Live</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-smoke">Card Fee (bps)</label>
              <input
                type="number"
                min="0"
                max="1000"
                value={payCardSurchargeBps}
                onChange={(e) => setPayCardSurchargeBps(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char"
              />
            </div>
          </div>
        </div>

        {/* Mandatory Admin Password Confirmation Bar */}
        <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-ember/30 bg-ember/5 p-4">
          <div className="min-w-[240px] flex-1">
            <label className="flex items-center gap-1.5 text-xs font-bold text-char">
              <Lock className="h-3.5 w-3.5 text-ember" />
              Confirm Admin Password (Required to Save Payment Changes) *
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              placeholder="Enter your admin login password"
              className="mt-1.5 w-full rounded-xl border border-border-warm bg-white px-3 py-2 text-sm text-char focus:border-ember focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-xl bg-ember px-5 py-2.5 text-sm font-semibold text-cream hover:bg-ember-dark disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {isPending ? 'Verifying & Saving…' : 'Save Payment Settings'}
          </button>
        </div>
      </form>
      )}

      {/* 2. Ingredients & Inventory Module Isolation Toggle */}
      {showModules && (
      <div className="rounded-2xl border border-border-warm bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl space-y-1">
            <div className="flex items-center gap-2">
              <Boxes className="h-5 w-5 text-ember" />
              <h2 className="font-display text-xl font-bold text-char">
                Ingredients &amp; Auto-Deduction Inventory Module
              </h2>
            </div>
            <p className="text-xs text-smoke leading-relaxed">
              Toggle <strong>OFF</strong> to completely hide and disable the Inventory &amp; Recipes
              tab and stop all automatic ingredient deductions. When OFF, single-variant products
              use a product-level <strong>In Stock / Out of Stock</strong> toggle and multi-variant
              products show an individual <strong>In Stock / Out of Stock</strong> toggle on every
              variant in Catalogue &amp; Menu.
            </p>
          </div>

          <button
            type="button"
            disabled={isPending}
            onClick={() => handleToggleInventory(!inventoryTrackingEnabled)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide transition cursor-pointer ${
              inventoryTrackingEnabled
                ? 'bg-herb text-cream hover:brightness-110'
                : 'bg-char text-saffron hover:bg-char-soft'
            }`}
          >
            {inventoryTrackingEnabled
              ? 'Ingredients & Inventory: ON (Click to Disable)'
              : 'Simple Stock Mode: ON (Inventory Disabled)'}
          </button>
        </div>
      </div>
      )}

      {/* 3 & 4. Checkout Pop-Up Auto-Promos + Site Format Controls */}
      {(showPopup || showFormat) && (
      <form
        onSubmit={
          section === 'popup'
            ? handleSavePopup
            : section === 'format'
              ? handleSaveSiteFormat
              : handleSavePopupAndFormat
        }
        className={section === 'all' ? 'grid gap-6 lg:grid-cols-2' : 'space-y-6'}
      >
        {/* Checkout Pop-Up & Runtime Auto-Discount */}
        {showPopup && (
        <div className="rounded-2xl border border-border-warm bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-ember" />
              <h2 className="font-display text-xl font-bold text-char">
                Checkout Pop-Up &amp; Auto-Discount
              </h2>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-char cursor-pointer">
              <input
                type="checkbox"
                checked={popupEnabled}
                onChange={(e) => setPopupEnabled(e.target.checked)}
                className="h-4 w-4 accent-ember"
              />
              Enable Pop-Up &amp; Rule
            </label>
          </div>

          <p className="text-xs text-smoke">
            Shown automatically when customers arrive at checkout. Threshold discounts (e.g. 5% off
            above $100) apply automatically at runtime on both Checkout and Server pricing.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-smoke">Badge Text</label>
              <input
                type="text"
                required
                value={popupBadge}
                onChange={(e) => setPopupBadge(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs text-char"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-smoke">CTA Button Label</label>
              <input
                type="text"
                required
                value={popupCta}
                onChange={(e) => setPopupCta(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs text-char"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-smoke">Pop-Up Headline</label>
              <input
                type="text"
                required
                value={popupTitle}
                onChange={(e) => setPopupTitle(e.target.value)}
                placeholder="Spend $100+ & Save 5%"
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-smoke">Pop-Up Message</label>
              <textarea
                rows={2}
                value={popupSubtitle}
                onChange={(e) => setPopupSubtitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs text-char"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-smoke">Auto-Discount Type</label>
              <select
                value={popupDiscountType}
                onChange={(e) =>
                  setPopupDiscountType(e.target.value as 'NONE' | 'PERCENT' | 'FIXED')
                }
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs font-semibold text-char"
              >
                <option value="PERCENT">Percentage (% off)</option>
                <option value="FIXED">Fixed Amount ($ off)</option>
                <option value="NONE">Announcement Only (No Auto Discount)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-smoke">
                {popupDiscountType === 'FIXED' ? 'Discount Amount ($)' : 'Discount Percent (%)'}
              </label>
              <input
                type="number"
                step={popupDiscountType === 'FIXED' ? '0.50' : '1'}
                min="0"
                max={popupDiscountType === 'PERCENT' ? '90' : '500'}
                disabled={popupDiscountType === 'NONE'}
                value={popupDiscountValue}
                onChange={(e) => setPopupDiscountValue(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char disabled:opacity-50"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-smoke">
                Minimum Order Spend ($)
              </label>
              <input
                type="number"
                step="1"
                min="0"
                value={popupMinSpendDollars}
                onChange={(e) => setPopupMinSpendDollars(e.target.value)}
                placeholder="100.00"
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-smoke">
                Optional Linked Coupon Code
              </label>
              <input
                type="text"
                value={popupCouponCode}
                onChange={(e) => setPopupCouponCode(e.target.value.toUpperCase())}
                placeholder="Optional (e.g. STAR15)"
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs uppercase text-char"
              />
            </div>
          </div>

          {section === 'popup' && (
            <div className="flex justify-end pt-3 border-t border-border-warm">
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex items-center gap-2 rounded-xl bg-ember px-5 py-2.5 text-sm font-semibold text-cream hover:bg-ember-dark disabled:opacity-60 transition cursor-pointer"
              >
                <Save className="h-4 w-4" />
                {isPending ? 'Saving…' : 'Save Checkout Pop-Up Settings'}
              </button>
            </div>
          )}
        </div>
        )}

        {/* Site Format & Display Controls */}
        {showFormat && (
        <div className="rounded-2xl border border-border-warm bg-white p-6 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <LayoutGrid className="h-5 w-5 text-ember" />
              <h2 className="font-display text-xl font-bold text-char">
                Site Format &amp; Display Panel
              </h2>
            </div>
            <p className="text-xs text-smoke">
              Control storefront formatting, badges, and layout globally with zero performance
              overhead (cached at L1/L2).
            </p>

            <div>
              <label className="block text-xs font-semibold text-smoke">
                Homepage Hero Eyebrow Strip
              </label>
              <input
                type="text"
                required
                value={heroEyebrow}
                onChange={(e) => setHeroEyebrow(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs text-char"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-smoke">Time Format</label>
                <select
                  value={timeFormat}
                  onChange={(e) => setTimeFormat(e.target.value as '12h' | '24h')}
                  className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs font-semibold text-char"
                >
                  <option value="12h">12-Hour (e.g. 6:30 PM)</option>
                  <option value="24h">24-Hour (e.g. 18:30)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-smoke">Menu Layout</label>
                <select
                  value={menuLayout}
                  onChange={(e) => setMenuLayout(e.target.value as 'grid' | 'compact')}
                  className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs font-semibold text-char"
                >
                  <option value="grid">Visual Photo Grid</option>
                  <option value="compact">Compact List</option>
                </select>
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3 pt-1">
              <label className="flex items-center gap-2 rounded-xl border border-border-warm bg-cream/60 p-3 text-xs font-semibold text-char cursor-pointer">
                <input
                  type="checkbox"
                  checked={showGstNote}
                  onChange={(e) => setShowGstNote(e.target.checked)}
                  className="h-4 w-4 accent-ember"
                />
                Show GST Note
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-border-warm bg-cream/60 p-3 text-xs font-semibold text-char cursor-pointer">
                <input
                  type="checkbox"
                  checked={showHalalBadge}
                  onChange={(e) => setShowHalalBadge(e.target.checked)}
                  className="h-4 w-4 accent-ember"
                />
                Show Halal Badge
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-border-warm bg-cream/60 p-3 text-xs font-semibold text-char cursor-pointer">
                <input
                  type="checkbox"
                  checked={showSpicyBadges}
                  onChange={(e) => setShowSpicyBadges(e.target.checked)}
                  className="h-4 w-4 accent-ember"
                />
                Show Spicy Badges
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-border-warm">
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-char px-5 py-2.5 text-sm font-semibold text-saffron hover:bg-ember hover:text-cream disabled:opacity-60 transition cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {isPending
                ? 'Saving…'
                : section === 'format'
                  ? 'Save Site Display & Format'
                  : 'Save Pop-Up & Site Format'}
            </button>
          </div>
        </div>
        )}
      </form>
      )}
    </div>
  );
}
