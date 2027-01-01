import {
  DEFAULT_ONLINE_ORDERING_CONTROL,
  parseOnlineOrderingControl,
  type OnlineOrderingControlConfig,
} from './online-ordering';
import {
  DEFAULT_FREE_DELIVERY_CONFIG,
  parseFreeDeliveryConfig,
  type FreeDeliveryConfig,
} from './free-delivery';
import {
  parseHomepagePromotions,
  type HomepagePromotionItem,
} from './homepage-promotions';
import {
  parseDealBuildersMap,
  type DealBuilderConfigMap,
} from './deal-builder';
import {
  DEFAULT_SPEND_REWARD_CONFIG,
  parseSpendRewardConfig,
  type SpendRewardConfig,
} from './spend-reward';

export interface CheckoutPromoPopupConfig {
  enabled: boolean;
  badgeText: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  discountType: 'NONE' | 'PERCENT' | 'FIXED';
  /** Percentage (e.g. 5 = 5%) or fixed AUD cents (e.g. 500 = $5.00) */
  discountValue: number;
  /** Minimum cart subtotal in AUD cents (e.g. 10000 = $100.00) */
  minSpendCents: number;
  /** Optional linked coupon code to apply on click */
  couponCode: string;
}

export interface SiteFormatConfig {
  showGstNote: boolean;
  showHalalBadge: boolean;
  showSpicyBadges: boolean;
  timeFormat: '12h' | '24h';
  heroEyebrow: string;
  menuLayout: 'grid' | 'compact';
}

export interface MailConfig {
  domain: string;
  orderFromEmail: string;
  supportEmail: string;
  teamFromEmail: string;
  infoFromEmail: string;
  adminNotificationEmail: string;
  sendCustomerOrderEmails: boolean;
  sendAdminOrderEmails: boolean;
  forwardSupportToAdminGmail: boolean;
}

export interface PopularCategoryCardConfig {
  label: string;
  href: string;
  imageUrl: string;
  categorySlug: string;
}

export interface ReceiptSlipDesignConfig {
  paperWidthMm: '58' | '80';
  fontSize: 'compact' | 'standard' | 'large';
  customSubheader: string;
  showLogo: boolean;
  showCustomerDetails: boolean;
  showItemModifiers: boolean;
  showOrderNotes: boolean;
  showKitchenCopyOption: boolean;
  autoCutEscPos: boolean;
}

export interface MealUpsellPopupConfig {
  enabled: boolean;
  badgeText: string;
  title: string;
  subtitle: string;
  excludedCategoryIds: string[];
  excludedProductIds: string[];
  mealModifierGroupIds: string[];
  frequency: 'EVERY_ELIGIBLE_ADD' | 'ONCE_PER_SESSION';
}

export interface StoreFeatureConfig {
  /**
   * When false, isolates & disables the Ingredients/Inventory module, skips all
   * recipe auto-deductions, and switches products/variants to manual Stock In/Out toggles.
   */
  inventoryTrackingEnabled: boolean;
  checkoutPromoPopup: CheckoutPromoPopupConfig;
  mealUpsellPopup: MealUpsellPopupConfig;
  siteFormat: SiteFormatConfig;
  mailConfig: MailConfig;
  popularCategories: PopularCategoryCardConfig[];
  slipDesign: ReceiptSlipDesignConfig;
  onlineOrderingControl: OnlineOrderingControlConfig;
  freeDelivery: FreeDeliveryConfig;
  homepagePromotions: HomepagePromotionItem[];
  dealBuilders: DealBuilderConfigMap;
  spendReward: SpendRewardConfig;
}

export const DEFAULT_POPULAR_CATEGORIES: PopularCategoryCardConfig[] = [
  {
    label: 'Banquet',
    href: '/menu?category=banquets',
    imageUrl: '/images/grill-plate.jpg',
    categorySlug: 'banquets',
  },
  {
    label: 'Pizza Deals',
    href: '/deals',
    imageUrl: '/images/turkish-pizza.jpg',
    categorySlug: '',
  },
  {
    label: 'Gourmet Pizza',
    href: '/menu?category=gourmet-pizzas',
    imageUrl: '/images/turkish-pizza.jpg',
    categorySlug: 'gourmet-pizzas',
  },
  {
    label: 'Grill',
    href: '/menu?category=mains-skewers',
    imageUrl: '/images/hero-grill.jpg',
    categorySlug: 'mains-skewers',
  },
];

export const DEFAULT_MAIL_CONFIG: MailConfig = {
  domain: 'starkebabhouse.com.au',
  orderFromEmail: 'order@starkebabhouse.com.au',
  supportEmail: 'support@starkebabhouse.com.au',
  teamFromEmail: 'team@starkebabhouse.com.au',
  infoFromEmail: 'info@starkebabhouse.com.au',
  adminNotificationEmail: 'starkebabhousegungahlin@gmail.com',
  sendCustomerOrderEmails: true,
  sendAdminOrderEmails: true,
  forwardSupportToAdminGmail: true,
};

export const DEFAULT_SLIP_DESIGN: ReceiptSlipDesignConfig = {
  paperWidthMm: '80',
  fontSize: 'standard',
  customSubheader: '100% Halal Certified · Carved Fresh Daily',
  showLogo: true,
  showCustomerDetails: true,
  showItemModifiers: true,
  showOrderNotes: true,
  showKitchenCopyOption: true,
  autoCutEscPos: true,
};

export const DEFAULT_MEAL_UPSELL_POPUP_CONFIG: MealUpsellPopupConfig = {
  enabled: true,
  badgeText: 'MAKE IT A MEAL',
  title: 'Make It a Meal?',
  subtitle: 'Add hot chips, a chilled drink, or bottled water to complete your order.',
  excludedCategoryIds: [],
  excludedProductIds: [],
  mealModifierGroupIds: [],
  frequency: 'EVERY_ELIGIBLE_ADD',
};

export const DEFAULT_STORE_FEATURE_CONFIG: StoreFeatureConfig = {
  inventoryTrackingEnabled: true,
  checkoutPromoPopup: {
    enabled: false,
    badgeText: 'SPECIAL OFFER',
    title: 'Spend $100+ & Save 5%',
    subtitle: 'Enjoy an instant 5% discount automatically applied on orders over $100.',
    ctaLabel: 'Got It — Continue to Checkout',
    discountType: 'PERCENT',
    discountValue: 5,
    minSpendCents: 10000,
    couponCode: '',
  },
  mealUpsellPopup: { ...DEFAULT_MEAL_UPSELL_POPUP_CONFIG },
  siteFormat: {
    showGstNote: true,
    showHalalBadge: true,
    showSpicyBadges: true,
    timeFormat: '12h',
    heroEyebrow: '100% Halal · Freshly Grilled · Gungahlin ACT',
    menuLayout: 'grid',
  },
  mailConfig: { ...DEFAULT_MAIL_CONFIG },
  popularCategories: DEFAULT_POPULAR_CATEGORIES.map((c) => ({ ...c })),
  slipDesign: { ...DEFAULT_SLIP_DESIGN },
  onlineOrderingControl: {
    ...DEFAULT_ONLINE_ORDERING_CONTROL,
    allOnline: { ...DEFAULT_ONLINE_ORDERING_CONTROL.allOnline },
    delivery: { ...DEFAULT_ONLINE_ORDERING_CONTROL.delivery },
    pickup: { ...DEFAULT_ONLINE_ORDERING_CONTROL.pickup },
    asap: { ...DEFAULT_ONLINE_ORDERING_CONTROL.asap },
    preOrder: { ...DEFAULT_ONLINE_ORDERING_CONTROL.preOrder },
    preOrderMinLimit: { ...DEFAULT_ONLINE_ORDERING_CONTROL.preOrderMinLimit },
  },
  freeDelivery: { ...DEFAULT_FREE_DELIVERY_CONFIG },
  homepagePromotions: [],
  dealBuilders: {},
  spendReward: { ...DEFAULT_SPEND_REWARD_CONFIG },
};

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function readNonEmptyString(val: unknown, fallback: string): string {
  return typeof val === 'string' && val.trim() ? val.trim() : fallback;
}

function readStringIdArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of val) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
      }
    }
  }
  return out;
}

/**
 * Safely parses `Store.brandingJson` into a typed StoreFeatureConfig with defaults,
 * preserving any other unrelated keys that may exist in `brandingJson`.
 */
export function parseStoreFeatureConfig(brandingJson: unknown): StoreFeatureConfig {
  const root = isRecord(brandingJson) ? brandingJson : {};
  const rawPopup = isRecord(root.checkoutPromoPopup) ? root.checkoutPromoPopup : {};
  const rawMealPopup = isRecord(root.mealUpsellPopup) ? root.mealUpsellPopup : {};
  const rawFormat = isRecord(root.siteFormat) ? root.siteFormat : {};
  const rawMail = isRecord(root.mailConfig) ? root.mailConfig : {};
  const rawSlip = isRecord(root.slipDesign) ? root.slipDesign : {};

  const envDomain = readNonEmptyString(process.env.MAIL_DOMAIN, DEFAULT_MAIL_CONFIG.domain);
  const envAdminEmail = readNonEmptyString(
    process.env.ADMIN_NOTIFICATION_EMAIL,
    DEFAULT_MAIL_CONFIG.adminNotificationEmail
  );
  const mailDefaults: MailConfig = {
    ...DEFAULT_MAIL_CONFIG,
    domain: envDomain,
    orderFromEmail: `order@${envDomain}`,
    supportEmail: `support@${envDomain}`,
    teamFromEmail: `team@${envDomain}`,
    infoFromEmail: `info@${envDomain}`,
    adminNotificationEmail: envAdminEmail,
  };

  const discountType =
    rawPopup.discountType === 'PERCENT' ||
    rawPopup.discountType === 'FIXED' ||
    rawPopup.discountType === 'NONE'
      ? rawPopup.discountType
      : DEFAULT_STORE_FEATURE_CONFIG.checkoutPromoPopup.discountType;

  return {
    inventoryTrackingEnabled:
      typeof root.inventoryTrackingEnabled === 'boolean'
        ? root.inventoryTrackingEnabled
        : DEFAULT_STORE_FEATURE_CONFIG.inventoryTrackingEnabled,
    checkoutPromoPopup: {
      enabled:
        typeof rawPopup.enabled === 'boolean'
          ? rawPopup.enabled
          : DEFAULT_STORE_FEATURE_CONFIG.checkoutPromoPopup.enabled,
      badgeText:
        typeof rawPopup.badgeText === 'string' && rawPopup.badgeText.trim()
          ? rawPopup.badgeText.trim()
          : DEFAULT_STORE_FEATURE_CONFIG.checkoutPromoPopup.badgeText,
      title:
        typeof rawPopup.title === 'string' && rawPopup.title.trim()
          ? rawPopup.title.trim()
          : DEFAULT_STORE_FEATURE_CONFIG.checkoutPromoPopup.title,
      subtitle:
        typeof rawPopup.subtitle === 'string'
          ? rawPopup.subtitle.trim()
          : DEFAULT_STORE_FEATURE_CONFIG.checkoutPromoPopup.subtitle,
      ctaLabel:
        typeof rawPopup.ctaLabel === 'string' && rawPopup.ctaLabel.trim()
          ? rawPopup.ctaLabel.trim()
          : DEFAULT_STORE_FEATURE_CONFIG.checkoutPromoPopup.ctaLabel,
      discountType,
      discountValue:
        typeof rawPopup.discountValue === 'number' && Number.isFinite(rawPopup.discountValue)
          ? Math.max(0, Math.round(rawPopup.discountValue))
          : DEFAULT_STORE_FEATURE_CONFIG.checkoutPromoPopup.discountValue,
      minSpendCents:
        typeof rawPopup.minSpendCents === 'number' && Number.isFinite(rawPopup.minSpendCents)
          ? Math.max(0, Math.round(rawPopup.minSpendCents))
          : DEFAULT_STORE_FEATURE_CONFIG.checkoutPromoPopup.minSpendCents,
      couponCode:
        typeof rawPopup.couponCode === 'string' ? rawPopup.couponCode.trim().toUpperCase() : '',
    },
    mealUpsellPopup: {
      enabled:
        typeof rawMealPopup.enabled === 'boolean'
          ? rawMealPopup.enabled
          : DEFAULT_MEAL_UPSELL_POPUP_CONFIG.enabled,
      badgeText: readNonEmptyString(
        rawMealPopup.badgeText,
        DEFAULT_MEAL_UPSELL_POPUP_CONFIG.badgeText
      ),
      title: readNonEmptyString(rawMealPopup.title, DEFAULT_MEAL_UPSELL_POPUP_CONFIG.title),
      subtitle:
        typeof rawMealPopup.subtitle === 'string'
          ? rawMealPopup.subtitle.trim()
          : DEFAULT_MEAL_UPSELL_POPUP_CONFIG.subtitle,
      excludedCategoryIds: readStringIdArray(rawMealPopup.excludedCategoryIds),
      excludedProductIds: readStringIdArray(rawMealPopup.excludedProductIds),
      mealModifierGroupIds: readStringIdArray(rawMealPopup.mealModifierGroupIds),
      frequency:
        rawMealPopup.frequency === 'ONCE_PER_SESSION'
          ? 'ONCE_PER_SESSION'
          : 'EVERY_ELIGIBLE_ADD',
    },
    siteFormat: {
      showGstNote:
        typeof rawFormat.showGstNote === 'boolean'
          ? rawFormat.showGstNote
          : DEFAULT_STORE_FEATURE_CONFIG.siteFormat.showGstNote,
      showHalalBadge:
        typeof rawFormat.showHalalBadge === 'boolean'
          ? rawFormat.showHalalBadge
          : DEFAULT_STORE_FEATURE_CONFIG.siteFormat.showHalalBadge,
      showSpicyBadges:
        typeof rawFormat.showSpicyBadges === 'boolean'
          ? rawFormat.showSpicyBadges
          : DEFAULT_STORE_FEATURE_CONFIG.siteFormat.showSpicyBadges,
      timeFormat: rawFormat.timeFormat === '24h' ? '24h' : '12h',
      heroEyebrow:
        typeof rawFormat.heroEyebrow === 'string' && rawFormat.heroEyebrow.trim()
          ? rawFormat.heroEyebrow.trim()
          : DEFAULT_STORE_FEATURE_CONFIG.siteFormat.heroEyebrow,
      menuLayout: rawFormat.menuLayout === 'compact' ? 'compact' : 'grid',
    },
    mailConfig: {
      domain: readNonEmptyString(rawMail.domain, mailDefaults.domain),
      orderFromEmail: readNonEmptyString(rawMail.orderFromEmail, mailDefaults.orderFromEmail).toLowerCase(),
      supportEmail: readNonEmptyString(rawMail.supportEmail, mailDefaults.supportEmail).toLowerCase(),
      teamFromEmail: readNonEmptyString(rawMail.teamFromEmail, mailDefaults.teamFromEmail).toLowerCase(),
      infoFromEmail: readNonEmptyString(rawMail.infoFromEmail, mailDefaults.infoFromEmail).toLowerCase(),
      adminNotificationEmail: readNonEmptyString(
        rawMail.adminNotificationEmail,
        mailDefaults.adminNotificationEmail
      ).toLowerCase(),
      sendCustomerOrderEmails:
        typeof rawMail.sendCustomerOrderEmails === 'boolean'
          ? rawMail.sendCustomerOrderEmails
          : mailDefaults.sendCustomerOrderEmails,
      sendAdminOrderEmails:
        typeof rawMail.sendAdminOrderEmails === 'boolean'
          ? rawMail.sendAdminOrderEmails
          : mailDefaults.sendAdminOrderEmails,
      forwardSupportToAdminGmail:
        typeof rawMail.forwardSupportToAdminGmail === 'boolean'
          ? rawMail.forwardSupportToAdminGmail
          : mailDefaults.forwardSupportToAdminGmail,
    },
    popularCategories: Array.isArray(root.popularCategories) && root.popularCategories.length > 0
      ? root.popularCategories
          .filter(isRecord)
          .slice(0, 6)
          .map((item, idx) => {
            const fallback = DEFAULT_POPULAR_CATEGORIES[idx] ?? DEFAULT_POPULAR_CATEGORIES[0]!;
            return {
              label: readNonEmptyString(item.label, fallback.label),
              href: readNonEmptyString(item.href, fallback.href),
              imageUrl: readNonEmptyString(item.imageUrl, fallback.imageUrl),
              categorySlug: typeof item.categorySlug === 'string' ? item.categorySlug.trim() : '',
            };
          })
      : DEFAULT_POPULAR_CATEGORIES.map((c) => ({ ...c })),
    slipDesign: {
      paperWidthMm: rawSlip.paperWidthMm === '58' ? '58' : '80',
      fontSize:
        rawSlip.fontSize === 'compact' || rawSlip.fontSize === 'large'
          ? rawSlip.fontSize
          : 'standard',
      customSubheader:
        typeof rawSlip.customSubheader === 'string'
          ? rawSlip.customSubheader.trim().slice(0, 140)
          : DEFAULT_SLIP_DESIGN.customSubheader,
      showLogo:
        typeof rawSlip.showLogo === 'boolean' ? rawSlip.showLogo : DEFAULT_SLIP_DESIGN.showLogo,
      showCustomerDetails:
        typeof rawSlip.showCustomerDetails === 'boolean'
          ? rawSlip.showCustomerDetails
          : DEFAULT_SLIP_DESIGN.showCustomerDetails,
      showItemModifiers:
        typeof rawSlip.showItemModifiers === 'boolean'
          ? rawSlip.showItemModifiers
          : DEFAULT_SLIP_DESIGN.showItemModifiers,
      showOrderNotes:
        typeof rawSlip.showOrderNotes === 'boolean'
          ? rawSlip.showOrderNotes
          : DEFAULT_SLIP_DESIGN.showOrderNotes,
      showKitchenCopyOption:
        typeof rawSlip.showKitchenCopyOption === 'boolean'
          ? rawSlip.showKitchenCopyOption
          : DEFAULT_SLIP_DESIGN.showKitchenCopyOption,
      autoCutEscPos:
        typeof rawSlip.autoCutEscPos === 'boolean'
          ? rawSlip.autoCutEscPos
          : DEFAULT_SLIP_DESIGN.autoCutEscPos,
    },
    onlineOrderingControl: parseOnlineOrderingControl(root.onlineOrderingControl),
    freeDelivery: parseFreeDeliveryConfig(root.freeDelivery),
    homepagePromotions: parseHomepagePromotions(root.homepagePromotions),
    dealBuilders: parseDealBuildersMap(root.dealBuilders),
    spendReward: parseSpendRewardConfig(root.spendReward),
  };
}

/**
 * Merges updated feature config back into existing `brandingJson` without losing unrelated keys.
 */
export function mergeStoreFeatureConfig(
  existingBrandingJson: unknown,
  patch: Partial<StoreFeatureConfig>
): Record<string, unknown> {
  const base = isRecord(existingBrandingJson) ? { ...existingBrandingJson } : {};
  const current = parseStoreFeatureConfig(existingBrandingJson);
  return {
    ...base,
    inventoryTrackingEnabled:
      patch.inventoryTrackingEnabled ?? current.inventoryTrackingEnabled,
    checkoutPromoPopup: patch.checkoutPromoPopup ?? current.checkoutPromoPopup,
    mealUpsellPopup: patch.mealUpsellPopup ?? current.mealUpsellPopup,
    siteFormat: patch.siteFormat ?? current.siteFormat,
    mailConfig: patch.mailConfig ?? current.mailConfig,
    popularCategories: patch.popularCategories ?? current.popularCategories,
    slipDesign: patch.slipDesign ?? current.slipDesign,
    onlineOrderingControl: patch.onlineOrderingControl ?? current.onlineOrderingControl,
    freeDelivery: patch.freeDelivery ?? current.freeDelivery,
    homepagePromotions: patch.homepagePromotions ?? current.homepagePromotions,
    dealBuilders: patch.dealBuilders ?? current.dealBuilders,
    spendReward: patch.spendReward ?? current.spendReward,
  };
}

/**
 * Helper to derive the active runtime auto-promo discount rule from the checkout popup config.
 */
export function getActiveRuntimeAutoPromo(
  popup: CheckoutPromoPopupConfig
): { kind: 'PERCENT' | 'FIXED'; value: number; minSpendCents: number; label: string } | null {
  if (!popup.enabled || popup.discountType === 'NONE' || popup.discountValue <= 0) {
    return null;
  }
  const valueLabel =
    popup.discountType === 'PERCENT'
      ? `${popup.discountValue}% off`
      : `$${(popup.discountValue / 100).toFixed(2)} off`;
  const thresholdLabel =
    popup.minSpendCents > 0
      ? ` orders over $${(popup.minSpendCents / 100).toFixed(0)}`
      : '';
  return {
    kind: popup.discountType,
    value: popup.discountValue,
    minSpendCents: popup.minSpendCents,
    label: `${valueLabel}${thresholdLabel}`,
  };
}
