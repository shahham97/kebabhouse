import 'server-only';
import { unstable_cache } from 'next/cache';
import { db } from '@/lib/db';
import { CACHE_TAGS, withMemoryCache } from '@/lib/cache';
import { getCustomerActor, getStaffActor, signTrackingToken } from '@/lib/auth';
import {
  computeVariantAvailability,
  toCustomerVariantView,
  type CustomerAvailabilityStatus,
} from '@/modules/catalog/availability';
import { pruneExpiredOnlineOrderingControl } from '@/lib/online-ordering';
import { parseStoreFeatureConfig } from '@/lib/store-config';
import {
  resolveDealBuilderPlan,
  type ResolvedDealPlan,
} from '@/lib/deal-builder';
import {
  resolveSpendRewardStatus,
  type SpendRewardClaimMode,
} from '@/lib/spend-reward';
import { constantTimeEqual } from '@/modules/orders/payment-security';

export const STORE_SLUG = 'star-kebab';

export interface PublicModifierOption {
  id: string;
  name: string;
  priceDeltaCents: number;
  isDefault: boolean;
  soldOut: boolean;
}

export interface PublicModifierGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  freeSelectCount: number;
  extraOptionPriceCents: number;
  required: boolean;
  allowDuplicates: boolean;
  scaleWithGuests: boolean;
  options: PublicModifierOption[];
}

export interface PublicUpsellRule {
  id: string;
  title: string;
  badgeText: string;
  offerVariantId: string;
  offerProductId: string;
  offerProductName: string;
  offerVariantName: string;
  offerImageUrl: string | null;
  regularPriceCents: number;
  offerPriceCents: number;
  savingsCents: number;
}

export interface PublicVariant {
  id: string;
  name: string;
  sku: string;
  priceCents: number;
  prepMinutes: number;
  soldOut: boolean;
  isOrderable: boolean;
  status: CustomerAvailabilityStatus;
}

export interface PublicProduct {
  id: string;
  categoryId: string;
  categoryName: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string | null;
  tags: string[];
  allergens: string[];
  spicyLevel: number;
  soldOut: boolean;
  isBestSeller: boolean;
  isFeaturedHero: boolean;
  isMultiVariant: boolean;
  pricingMode: 'UNIT' | 'PER_PERSON';
  minQuantity: number;
  baseGroupSize: number;
  sortOrder: number;
  variants: PublicVariant[];
  modifierGroups: PublicModifierGroup[];
  upsellRules: PublicUpsellRule[];
}

export interface PublicMenuCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string | null;
  products: PublicProduct[];
}

function parseStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((x): x is string => typeof x === 'string');
}

function mapProduct(
  p: {
    id: string;
    categoryId: string;
    name: string;
    slug: string;
    description: string;
    imageUrl: string | null;
    tagsJson: unknown;
    allergensJson: unknown;
    spicyLevel: number;
    soldOut: boolean;
    isBestSeller: boolean;
    isFeaturedHero?: boolean;
    isMultiVariant: boolean;
    pricingMode?: string;
    minQuantity?: number;
    baseGroupSize?: number;
    sortOrder?: number;
    category?: { name: string };
    variants: Array<{
      id: string;
      name: string;
      sku: string;
      priceCents: number;
      prepMinutes: number;
      active: boolean;
      soldOut: boolean;
      comingSoon: boolean;
      recipeLines?: Array<{
        quantity: unknown;
        inventoryItem: { onHand: unknown };
      }>;
    }>;
    modifierGroups: Array<{
      scaleWithGuests?: boolean;
      modifierGroup: {
        id: string;
        name: string;
        minSelect: number;
        maxSelect: number;
        freeSelectCount?: number;
        extraOptionPriceCents?: number;
        required: boolean;
        allowDuplicates?: boolean;
        options: Array<{
          id: string;
          name: string;
          priceDeltaCents: number;
          isDefault: boolean;
          soldOut: boolean;
        }>;
      };
    }>;
  },
  fallbackCategoryName = '',
  inventoryTrackingEnabled = true,
  upsellRules: PublicUpsellRule[] = []
): PublicProduct {
  return {
    id: p.id,
    categoryId: p.categoryId,
    categoryName: p.category?.name ?? fallbackCategoryName,
    name: p.name,
    slug: p.slug,
    description: p.description,
    imageUrl: p.imageUrl,
    tags: parseStringArray(p.tagsJson),
    allergens: parseStringArray(p.allergensJson),
    spicyLevel: p.spicyLevel,
    soldOut: p.soldOut,
    isBestSeller: p.isBestSeller,
    isFeaturedHero: Boolean(p.isFeaturedHero),
    isMultiVariant: p.isMultiVariant,
    pricingMode: p.pricingMode === 'PER_PERSON' ? 'PER_PERSON' : 'UNIT',
    minQuantity: Math.max(1, p.minQuantity ?? 1),
    baseGroupSize: Math.max(1, p.baseGroupSize ?? 1),
    sortOrder: p.sortOrder ?? 0,
    upsellRules,
    variants: p.variants.map((v) => {
      const avail = computeVariantAvailability({
        active: v.active,
        soldOut: v.soldOut || p.soldOut,
        comingSoon: v.comingSoon,
        recipeLines: inventoryTrackingEnabled
          ? (v.recipeLines ?? []).map((rl) => ({
              quantity: Number(rl.quantity),
              onHand: Number(rl.inventoryItem.onHand),
            }))
          : [],
      });
      const customerView = toCustomerVariantView(avail);
      return {
        id: v.id,
        name: v.name,
        sku: v.sku,
        priceCents: v.priceCents,
        prepMinutes: v.prepMinutes,
        soldOut: !customerView.isOrderable,
        isOrderable: customerView.isOrderable,
        status: customerView.status,
      };
    }),
    modifierGroups: p.modifierGroups.map((pmg) => ({
      id: pmg.modifierGroup.id,
      name: pmg.modifierGroup.name,
      minSelect: pmg.modifierGroup.minSelect,
      maxSelect: pmg.modifierGroup.maxSelect,
      freeSelectCount: pmg.modifierGroup.freeSelectCount ?? 0,
      extraOptionPriceCents: pmg.modifierGroup.extraOptionPriceCents ?? 0,
      required: pmg.modifierGroup.required,
      allowDuplicates: Boolean(pmg.modifierGroup.allowDuplicates),
      scaleWithGuests: Boolean(pmg.scaleWithGuests),
      options: pmg.modifierGroup.options.map((o) => ({
        id: o.id,
        name: o.name,
        priceDeltaCents: o.priceDeltaCents,
        isDefault: o.isDefault,
        soldOut: o.soldOut,
      })),
    })),
  };
}

export interface PublicFeaturedCategory {
  id: string;
  name: string;
  slug: string;
  href: string;
  imageUrl: string | null;
  productCount: number;
  fallbackProductImageUrl: string | null;
}

export interface HeroFeaturedSpotlight {
  kind: 'DEAL' | 'PRODUCT';
  id: string;
  badgeText: string;
  title: string;
  subtitle: string;
  priceCents: number | null;
  imageUrl: string;
  href: string;
}

const L1_STOREFRONT_TTL_MS = 300_000;
const L1_STOREFRONT_STALE_MS = 600_000;

async function getStoreMeta(): Promise<{ id: string; inventoryTrackingEnabled: boolean } | null> {
  return withMemoryCache(
    `store-meta:${STORE_SLUG}`,
    { ttlMs: 600_000, staleMs: 600_000, tags: [CACHE_TAGS.settings] },
    async () => {
      const store = await db.store.findUnique({
        where: { slug: STORE_SLUG },
        select: { id: true, brandingJson: true },
      });
      if (!store) return null;
      return {
        id: store.id,
        inventoryTrackingEnabled: parseStoreFeatureConfig(store.brandingJson).inventoryTrackingEnabled,
      };
    }
  );
}

async function getStoreId(): Promise<string | null> {
  const meta = await getStoreMeta();
  return meta?.id ?? null;
}

async function fetchStorefrontContext() {
  const now = new Date();
  const store = await db.store.findUnique({
    where: { slug: STORE_SLUG },
    include: {
      openingHours: { orderBy: { dayOfWeek: 'asc' } },
      deliveryZones: { where: { active: true }, orderBy: { feeCents: 'asc' } },
      timeSlotRules: true,
      cmsNavItems: { where: { visible: true }, orderBy: { sortOrder: 'asc' } },
      announcements: {
        where: {
          active: true,
          AND: [
            { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
            { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
          ],
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!store) {
    throw new Error(`Store "${STORE_SLUG}" not found. Run database seed first.`);
  }

  const headerNav = store.cmsNavItems.filter((n) => n.location === 'HEADER');
  const footerNav = store.cmsNavItems.filter((n) => n.location === 'FOOTER');

  const parsedFeatures = parseStoreFeatureConfig(store.brandingJson);
  const { control: cleanOrderingControl } = pruneExpiredOnlineOrderingControl(
    parsedFeatures.onlineOrderingControl,
    now
  );
  const legacyExpired = Boolean(
    store.onlinePaused && store.pauseResumeAt && store.pauseResumeAt.getTime() <= now.getTime()
  );

  return {
    store: {
      id: store.id,
      name: store.name,
      slug: store.slug,
      abn: store.abn,
      phone: store.phone,
      email: store.email,
      address: store.address,
      timezone: store.timezone,
      currency: store.currency,
      gstRatePct: store.gstRatePct,
      gstRegistered: store.gstRegistered,
      cardSurchargeBps: store.cardSurchargeBps,
      onlinePaused: legacyExpired ? false : store.onlinePaused,
      pauseMessage: legacyExpired ? null : store.pauseMessage,
      pauseResumeAt: legacyExpired ? null : store.pauseResumeAt,
      heroImageUrl: store.heroImageUrl,
    },
    featureConfig: {
      ...parsedFeatures,
      onlineOrderingControl: cleanOrderingControl,
    },
    announcements: store.announcements,
    headerNav,
    footerNav,
    openingHours: store.openingHours,
    deliveryZones: store.deliveryZones,
    timeSlotRules: store.timeSlotRules,
  };
}

const getStorefrontContextL2 = unstable_cache(
  fetchStorefrontContext,
  ['storefront-context'],
  { revalidate: 300, tags: [CACHE_TAGS.settings, CACHE_TAGS.cms] }
);

export function getStorefrontContext() {
  return withMemoryCache(
    'storefront-context',
    {
      ttlMs: L1_STOREFRONT_TTL_MS,
      staleMs: L1_STOREFRONT_STALE_MS,
      tags: [CACHE_TAGS.settings, CACHE_TAGS.cms],
    },
    getStorefrontContextL2
  );
}

async function fetchPublicMenu(): Promise<PublicMenuCategory[]> {
  const store = await getStoreMeta();
  if (!store) return [];
  const storeId = store.id;
  const inventoryTrackingEnabled = store.inventoryTrackingEnabled;

  const [
    categories,
    products,
    variants,
    productModifierGroups,
    modifierGroups,
    modifierOptions,
    rawUpsells,
    recipeLines,
  ] = await Promise.all([
    db.category.findMany({
      where: { storeId, showInMenu: true },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        imageUrl: true,
        sortOrder: true,
      },
    }),
    db.product.findMany({
      where: {
        storeId,
        active: true,
        visibility: { in: ['WEB', 'BOTH'] },
      },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        categoryId: true,
        name: true,
        slug: true,
        description: true,
        imageUrl: true,
        tagsJson: true,
        allergensJson: true,
        spicyLevel: true,
        soldOut: true,
        isBestSeller: true,
        isFeaturedHero: true,
        isMultiVariant: true,
        pricingMode: true,
        minQuantity: true,
        baseGroupSize: true,
        sortOrder: true,
      },
    }),
    db.variant.findMany({
      where: {
        product: {
          storeId,
          active: true,
          visibility: { in: ['WEB', 'BOTH'] },
        },
      },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        productId: true,
        name: true,
        sku: true,
        priceCents: true,
        prepMinutes: true,
        active: true,
        soldOut: true,
        comingSoon: true,
      },
    }),
    db.productModifierGroup.findMany({
      where: {
        product: {
          storeId,
          active: true,
          visibility: { in: ['WEB', 'BOTH'] },
        },
      },
      orderBy: { sortOrder: 'asc' },
      select: {
        productId: true,
        modifierGroupId: true,
        scaleWithGuests: true,
      },
    }),
    db.modifierGroup.findMany({
      where: { storeId },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        name: true,
        minSelect: true,
        maxSelect: true,
        freeSelectCount: true,
        extraOptionPriceCents: true,
        required: true,
        allowDuplicates: true,
      },
    }),
    db.modifierOption.findMany({
      where: {
        group: { storeId },
        active: true,
      },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        modifierGroupId: true,
        name: true,
        priceDeltaCents: true,
        isDefault: true,
        soldOut: true,
      },
    }),
    db.productUpsellRule.findMany({
      where: {
        storeId,
        active: true,
        offerVariant: {
          active: true,
          soldOut: false,
          comingSoon: false,
          product: { active: true, soldOut: false },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        title: true,
        badgeText: true,
        offerPriceCents: true,
        triggerCategoryId: true,
        triggerProductId: true,
        offerVariant: {
          select: {
            id: true,
            name: true,
            priceCents: true,
            product: { select: { id: true, name: true, imageUrl: true } },
          },
        },
      },
    }),
    inventoryTrackingEnabled
      ? db.recipeLine.findMany({
          where: {
            variantId: { not: null },
            inventoryItem: { storeId },
          },
          select: {
            variantId: true,
            quantity: true,
            inventoryItem: { select: { onHand: true } },
          },
        })
      : Promise.resolve(
          [] as Array<{
            variantId: string | null;
            quantity: unknown;
            inventoryItem: { onHand: unknown };
          }>
        ),
  ]);

  const optionsByGroupId = new Map<string, PublicModifierOption[]>();
  for (const opt of modifierOptions) {
    let list = optionsByGroupId.get(opt.modifierGroupId);
    if (!list) {
      list = [];
      optionsByGroupId.set(opt.modifierGroupId, list);
    }
    list.push({
      id: opt.id,
      name: opt.name,
      priceDeltaCents: opt.priceDeltaCents,
      isDefault: opt.isDefault,
      soldOut: opt.soldOut,
    });
  }

  const groupById = new Map<
    string,
    {
      id: string;
      name: string;
      minSelect: number;
      maxSelect: number;
      freeSelectCount: number;
      extraOptionPriceCents: number;
      required: boolean;
      allowDuplicates: boolean;
      options: PublicModifierOption[];
    }
  >();
  for (const g of modifierGroups) {
    groupById.set(g.id, {
      id: g.id,
      name: g.name,
      minSelect: g.minSelect,
      maxSelect: g.maxSelect,
      freeSelectCount: g.freeSelectCount,
      extraOptionPriceCents: g.extraOptionPriceCents,
      required: g.required,
      allowDuplicates: g.allowDuplicates,
      options: optionsByGroupId.get(g.id) ?? [],
    });
  }

  const recipeLinesByVariantId = new Map<
    string,
    Array<{ quantity: unknown; inventoryItem: { onHand: unknown } }>
  >();
  for (const rl of recipeLines) {
    if (!rl.variantId) continue;
    let list = recipeLinesByVariantId.get(rl.variantId);
    if (!list) {
      list = [];
      recipeLinesByVariantId.set(rl.variantId, list);
    }
    list.push({
      quantity: rl.quantity,
      inventoryItem: rl.inventoryItem,
    });
  }

  const variantsByProductId = new Map<
    string,
    Array<{
      id: string;
      name: string;
      sku: string;
      priceCents: number;
      prepMinutes: number;
      active: boolean;
      soldOut: boolean;
      comingSoon: boolean;
      recipeLines?: Array<{ quantity: unknown; inventoryItem: { onHand: unknown } }>;
    }>
  >();
  for (const v of variants) {
    let list = variantsByProductId.get(v.productId);
    if (!list) {
      list = [];
      variantsByProductId.set(v.productId, list);
    }
    list.push({
      id: v.id,
      name: v.name,
      sku: v.sku,
      priceCents: v.priceCents,
      prepMinutes: v.prepMinutes,
      active: v.active,
      soldOut: v.soldOut,
      comingSoon: v.comingSoon,
      recipeLines: recipeLinesByVariantId.get(v.id),
    });
  }

  const pmgByProductId = new Map<
    string,
    Array<{
      scaleWithGuests: boolean;
      modifierGroup: {
        id: string;
        name: string;
        minSelect: number;
        maxSelect: number;
        freeSelectCount: number;
        extraOptionPriceCents: number;
        required: boolean;
        allowDuplicates: boolean;
        options: PublicModifierOption[];
      };
    }>
  >();
  for (const pmg of productModifierGroups) {
    const group = groupById.get(pmg.modifierGroupId);
    if (!group) continue;
    let list = pmgByProductId.get(pmg.productId);
    if (!list) {
      list = [];
      pmgByProductId.set(pmg.productId, list);
    }
    list.push({
      scaleWithGuests: pmg.scaleWithGuests,
      modifierGroup: group,
    });
  }

  const toPublicUpsell = (u: (typeof rawUpsells)[number]): PublicUpsellRule => ({
    id: u.id,
    title: u.title,
    badgeText: u.badgeText,
    offerVariantId: u.offerVariant.id,
    offerProductId: u.offerVariant.product.id,
    offerProductName: u.offerVariant.product.name,
    offerVariantName: u.offerVariant.name,
    offerImageUrl: u.offerVariant.product.imageUrl,
    regularPriceCents: u.offerVariant.priceCents,
    offerPriceCents: u.offerPriceCents,
    savingsCents: Math.max(0, u.offerVariant.priceCents - u.offerPriceCents),
  });

  const mappedUpsells = rawUpsells.map((u) => ({
    raw: u,
    dto: toPublicUpsell(u),
  }));

  const productsByCategoryId = new Map<string, typeof products>();
  for (const p of products) {
    let list = productsByCategoryId.get(p.categoryId);
    if (!list) {
      list = [];
      productsByCategoryId.set(p.categoryId, list);
    }
    list.push(p);
  }

  return categories
    .map((cat) => {
      const catProducts = (productsByCategoryId.get(cat.id) ?? [])
        .map((p) => {
          const prodVariants = variantsByProductId.get(p.id) ?? [];
          if (prodVariants.length === 0) return null;

          const matchedUpsells: PublicUpsellRule[] = [];
          for (const item of mappedUpsells) {
            if (
              (item.raw.triggerProductId === p.id || item.raw.triggerCategoryId === cat.id) &&
              item.dto.offerProductId !== p.id
            ) {
              matchedUpsells.push(item.dto);
            }
          }

          const mapped = mapProduct(
            {
              ...p,
              variants: prodVariants,
              modifierGroups: pmgByProductId.get(p.id) ?? [],
            },
            cat.name,
            inventoryTrackingEnabled,
            matchedUpsells
          );

          // Hide unavailable / sold-out products and variants from the public website
          const orderableVariants = mapped.variants.filter((v) => v.isOrderable);
          if (mapped.soldOut || orderableVariants.length === 0) {
            return null;
          }

          return {
            ...mapped,
            variants: orderableVariants,
          };
        })
        .filter((p): p is PublicProduct => p !== null);

      return {
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        imageUrl: cat.imageUrl,
        products: catProducts,
      };
    })
    .filter((cat) => cat.products.length > 0);
}

const getPublicMenuL2 = unstable_cache(
  fetchPublicMenu,
  ['storefront-public-menu'],
  { revalidate: 300, tags: [CACHE_TAGS.menu] }
);

export function getPublicMenu(): Promise<PublicMenuCategory[]> {
  return withMemoryCache(
    'storefront-public-menu',
    { ttlMs: L1_STOREFRONT_TTL_MS, staleMs: L1_STOREFRONT_STALE_MS, tags: [CACHE_TAGS.menu] },
    getPublicMenuL2
  );
}

export async function getFeaturedCategories(): Promise<PublicFeaturedCategory[]> {
  const [ctx, menu] = await Promise.all([getStorefrontContext(), getPublicMenu()]);
  const menuBySlug = new Map(menu.map((c) => [c.slug, c]));
  const configured = ctx.featureConfig.popularCategories;

  if (configured && configured.length > 0) {
    return configured.map((card, idx) => {
      const matched = card.categorySlug ? menuBySlug.get(card.categorySlug) : undefined;
      return {
        id: matched?.id ?? `pop-${idx}`,
        name: card.label,
        slug: card.categorySlug || `pop-${idx}`,
        href: card.href || (matched ? `/menu?category=${matched.slug}` : '/menu'),
        imageUrl: card.imageUrl || matched?.imageUrl || null,
        productCount: matched?.products.length ?? 0,
        fallbackProductImageUrl: matched?.products[0]?.imageUrl ?? null,
      };
    });
  }

  return menu.slice(0, 4).map((cat) => ({
    id: cat.id,
    name: cat.name,
    slug: cat.slug,
    href: `/menu?category=${cat.slug}`,
    imageUrl: cat.imageUrl,
    productCount: cat.products.length,
    fallbackProductImageUrl: cat.products[0]?.imageUrl ?? null,
  }));
}

export async function getHeroFeaturedSpotlight(): Promise<HeroFeaturedSpotlight | null> {
  const [deals, menu] = await Promise.all([getActiveDeals(), getPublicMenu()]);

  const featuredDeal = deals.find((d) => d.isFeatured);
  if (featuredDeal) {
    return {
      kind: 'DEAL',
      id: featuredDeal.id,
      badgeText: featuredDeal.badgeText || "TODAY'S SPECIAL",
      title: featuredDeal.name,
      subtitle: featuredDeal.description || 'Limited-time house special',
      priceCents: featuredDeal.priceCents,
      imageUrl: featuredDeal.imageUrl || '/images/hero-grill.jpg',
      href: '/deals',
    };
  }

  for (const cat of menu) {
    const featuredProduct = cat.products.find((p) => p.isFeaturedHero && !p.soldOut);
    if (featuredProduct) {
      const orderable = featuredProduct.variants.filter((v) => v.isOrderable);
      const minPrice =
        orderable.length > 0 ? Math.min(...orderable.map((v) => v.priceCents)) : null;
      return {
        kind: 'PRODUCT',
        id: featuredProduct.id,
        badgeText: "TODAY'S FEATURED",
        title: featuredProduct.name,
        subtitle: featuredProduct.description || cat.name,
        priceCents: minPrice,
        imageUrl: featuredProduct.imageUrl || '/images/hero-grill.jpg',
        href: `/menu/${featuredProduct.slug}`,
      };
    }
  }

  return null;
}

async function fetchActiveDeals() {
  const storeId = await getStoreId();
  if (!storeId) return [];

  const now = new Date();
  return db.deal.findMany({
    where: {
      storeId,
      active: true,
      channels: { in: ['WEB', 'BOTH'] },
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      ],
    },
    orderBy: { sortOrder: 'asc' },
    include: {
      items: {
        include: {
          variant: {
            include: {
              product: { select: { id: true, name: true, imageUrl: true } },
            },
          },
        },
      },
    },
  });
}

const getActiveDealsL2 = unstable_cache(
  fetchActiveDeals,
  ['storefront-active-deals'],
  { revalidate: 300, tags: [CACHE_TAGS.deals] }
);

export function getActiveDeals() {
  return withMemoryCache(
    'storefront-active-deals',
    { ttlMs: L1_STOREFRONT_TTL_MS, staleMs: L1_STOREFRONT_STALE_MS, tags: [CACHE_TAGS.deals] },
    getActiveDealsL2
  );
}

async function fetchActiveCoupons() {
  const storeId = await getStoreId();
  if (!storeId) return [];

  const now = new Date();
  return db.coupon.findMany({
    where: {
      storeId,
      active: true,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      ],
    },
    orderBy: { createdAt: 'desc' },
  });
}

const getActiveCouponsL2 = unstable_cache(
  fetchActiveCoupons,
  ['storefront-active-coupons'],
  { revalidate: 300, tags: [CACHE_TAGS.deals] }
);

export function getActiveCoupons() {
  return withMemoryCache(
    'storefront-active-coupons',
    { ttlMs: L1_STOREFRONT_TTL_MS, staleMs: L1_STOREFRONT_STALE_MS, tags: [CACHE_TAGS.deals] },
    getActiveCouponsL2
  );
}

export async function getBestSellers(): Promise<PublicProduct[]> {
  const menu = await getPublicMenu();
  return menu
    .flatMap((cat) => cat.products)
    .filter((p) => p.isBestSeller)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .slice(0, 8);
}

/**
 * Products for the Homepage "Featured" auto-sliding carousel directly below the Hero.
 * Uses products marked Featured in Admin Catalog (`isFeaturedHero: true`), falling back
 * to best sellers / popular menu items if none are starred yet.
 */
export async function getFeaturedSectionProducts(): Promise<PublicProduct[]> {
  const menu = await getPublicMenu();
  const allProducts = menu.flatMap((cat) => cat.products);
  const explicitlyFeatured = allProducts.filter((p) => p.isFeaturedHero);
  if (explicitlyFeatured.length > 0) {
    return explicitlyFeatured.slice(0, 16);
  }
  const best = allProducts
    .filter((p) => p.isBestSeller)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  if (best.length >= 4) {
    return best.slice(0, 12);
  }
  return allProducts.slice(0, 10);
}

export async function getPublicProductBySlug(slug: string): Promise<{
  product: PublicProduct;
  categorySlug: string;
  relatedProducts: PublicProduct[];
} | null> {
  const menu = await getPublicMenu();
  for (const cat of menu) {
    const match = cat.products.find((p) => p.slug === slug);
    if (match) {
      const relatedProducts = cat.products
        .filter((p) => p.id !== match.id && !p.soldOut)
        .slice(0, 4);
      return {
        product: match,
        categorySlug: cat.slug,
        relatedProducts,
      };
    }
  }
  return null;
}

export async function getOrderForTracking(publicId: string, token?: string | null) {
  const order = await db.order.findUnique({
    where: { publicId },
    include: {
      items: true,
      payments: { orderBy: { createdAt: 'asc' } },
      statusHistory: { orderBy: { createdAt: 'asc' } },
      store: {
        select: {
          id: true,
          name: true,
          phone: true,
          abn: true,
          address: true,
          timezone: true,
        },
      },
    },
  });

  if (!order) return null;

  const expectedToken = signTrackingToken(order.publicId);
  const tokenValid = !!token && constantTimeEqual(token, expectedToken);

  if (!tokenValid) {
    const [customer, staff] = await Promise.all([getCustomerActor(), getStaffActor()]);
    const ownsOrder = customer && order.customerId && customer.id === order.customerId;
    if (!ownsOrder && !staff) {
      return null;
    }
  }

  return order;
}

export async function getCustomerAccountData(customerId: string) {
  const customer = await db.customer.findUnique({
    where: { id: customerId },
    include: {
      loyaltyAccount: {
        include: {
          transactions: {
            orderBy: { createdAt: 'desc' },
            take: 25,
          },
        },
      },
      addresses: {
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      },
      orders: {
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: {
          items: true,
        },
      },
    },
  });

  return customer;
}

export interface ApprovedReviewDto {
  id: string;
  customerName: string;
  rating: number;
  title: string;
  comment: string;
  orderNumber: string;
  createdAt: string;
}

async function fetchApprovedReviews(): Promise<ApprovedReviewDto[]> {
  const storeId = await getStoreId();
  if (!storeId) return [];

  const rows = await db.customerReview.findMany({
    where: {
      storeId,
      status: 'APPROVED',
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      customerName: true,
      rating: true,
      title: true,
      comment: true,
      orderNumber: true,
      createdAt: true,
    },
  });

  return rows.map((r) => ({
    id: r.id,
    customerName: r.customerName,
    rating: r.rating,
    title: r.title,
    comment: r.comment,
    orderNumber: r.orderNumber,
    createdAt: r.createdAt.toISOString(),
  }));
}

const getApprovedReviewsL2 = unstable_cache(
  fetchApprovedReviews,
  ['storefront-approved-reviews'],
  { revalidate: 120, tags: [CACHE_TAGS.cms] }
);

export function getApprovedReviews(): Promise<ApprovedReviewDto[]> {
  return withMemoryCache(
    'storefront-approved-reviews',
    { ttlMs: 120_000, staleMs: 300_000, tags: [CACHE_TAGS.cms] },
    getApprovedReviewsL2
  );
}

export interface CheckoutUpsellOfferDto {
  id: string;
  title: string;
  badgeText: string;
  triggerCategoryId: string | null;
  triggerProductId: string | null;
  offerVariantId: string;
  offerProductId: string;
  offerProductName: string;
  offerVariantName: string;
  offerImageUrl: string | null;
  regularPriceCents: number;
  offerPriceCents: number;
  savingsCents: number;
}

async function fetchCheckoutUpsellOffers(): Promise<CheckoutUpsellOfferDto[]> {
  const storeId = await getStoreId();
  if (!storeId) return [];

  const rules = await db.productUpsellRule.findMany({
    where: {
      storeId,
      active: true,
      offerVariant: {
        active: true,
        soldOut: false,
        comingSoon: false,
        product: { active: true, soldOut: false },
      },
    },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    include: {
      offerVariant: {
        include: {
          product: { select: { id: true, name: true, imageUrl: true } },
        },
      },
    },
  });

  return rules.map((r) => ({
    id: r.id,
    title: r.title,
    badgeText: r.badgeText,
    triggerCategoryId: r.triggerCategoryId,
    triggerProductId: r.triggerProductId,
    offerVariantId: r.offerVariantId,
    offerProductId: r.offerVariant.product.id,
    offerProductName: r.offerVariant.product.name,
    offerVariantName: r.offerVariant.name,
    offerImageUrl: r.offerVariant.product.imageUrl,
    regularPriceCents: r.offerVariant.priceCents,
    offerPriceCents: r.offerPriceCents,
    savingsCents: Math.max(0, r.offerVariant.priceCents - r.offerPriceCents),
  }));
}

const getCheckoutUpsellOffersL2 = unstable_cache(
  fetchCheckoutUpsellOffers,
  ['storefront-checkout-upsells'],
  { revalidate: 180, tags: [CACHE_TAGS.deals, CACHE_TAGS.menu] }
);

export function getCheckoutUpsellOffers(): Promise<CheckoutUpsellOfferDto[]> {
  return withMemoryCache(
    'storefront-checkout-upsells',
    { ttlMs: 180_000, staleMs: 360_000, tags: [CACHE_TAGS.deals, CACHE_TAGS.menu] },
    getCheckoutUpsellOffersL2
  );
}

export interface PublicHomepagePromotion {
  id: string;
  enabled: boolean;
  title: string;
  subtitle: string;
  badgeText: string;
  imageUrl: string;
  variantId: string;
  productId: string;
  categoryId: string;
  productName: string;
  variantName: string;
  regularPriceCents: number;
  promoPriceCents: number;
  quantity: number;
  startsAt: string | null;
  endsAt: string | null;
  defaultModifiers: Array<{
    optionId: string;
    groupId: string;
    groupName: string;
    optionName: string;
    priceDeltaCents: number;
  }>;
  availableVariants: Array<{
    id: string;
    name: string;
    priceCents: number;
  }>;
}

/**
 * Hydrates timed homepage promotions from cached store config + cached public menu.
 * Time-window filtering (COMING_SOON / LIVE / EXPIRED) runs dynamically at render time
 * and live on the client so promotions never stall behind cache TTLs.
 */
export async function getHomepagePromotionsForStorefront(): Promise<PublicHomepagePromotion[]> {
  const [ctx, menu] = await Promise.all([getStorefrontContext(), getPublicMenu()]);
  const rawPromos = ctx.featureConfig.homepagePromotions;
  if (!rawPromos || rawPromos.length === 0) return [];

  const variantLookup = new Map<
    string,
    { product: PublicProduct; variant: PublicVariant }
  >();
  for (const cat of menu) {
    for (const product of cat.products) {
      for (const variant of product.variants) {
        variantLookup.set(variant.id, { product, variant });
      }
    }
  }

  const out: PublicHomepagePromotion[] = [];
  for (const promo of rawPromos) {
    if (!promo.enabled) continue;
    const hit = variantLookup.get(promo.variantId);
    if (!hit) continue;

    const defaultModifiers: PublicHomepagePromotion['defaultModifiers'] = [];
    for (const group of hit.product.modifierGroups) {
      const defaults = group.options
        .filter((o) => o.isDefault && !o.soldOut)
        .slice(0, Math.max(1, group.maxSelect));
      for (const opt of defaults) {
        defaultModifiers.push({
          optionId: opt.id,
          groupId: group.id,
          groupName: group.name,
          optionName: opt.name,
          priceDeltaCents: opt.priceDeltaCents,
        });
      }
    }

    out.push({
      id: promo.id,
      enabled: promo.enabled,
      title: promo.title,
      subtitle: promo.subtitle,
      badgeText: promo.badgeText,
      imageUrl: promo.imageUrl || hit.product.imageUrl || '/images/hero-grill.jpg',
      variantId: hit.variant.id,
      productId: hit.product.id,
      categoryId: hit.product.categoryId,
      productName: hit.product.name,
      variantName: hit.variant.name,
      regularPriceCents: hit.variant.priceCents,
      promoPriceCents: promo.promoPriceCents,
      quantity: promo.quantity,
      startsAt: promo.startsAt,
      endsAt: promo.endsAt,
      defaultModifiers,
      availableVariants: hit.product.variants
        .filter((v) => v.isOrderable)
        .map((v) => ({
          id: v.id,
          name: v.name,
          priceCents:
            v.id === hit.variant.id ? promo.promoPriceCents : v.priceCents,
        })),
    });
  }

  return out;
}

export interface PublicDealWithPlan {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string | null;
  priceCents: number;
  badgeText: string;
  isFeatured: boolean;
  itemsSummary: Array<{
    id: string;
    quantity: number;
    productName: string;
    variantName: string;
  }>;
  plan: ResolvedDealPlan;
}

export async function getActiveDealsWithPlans(): Promise<PublicDealWithPlan[]> {
  const [ctx, deals, menu] = await Promise.all([
    getStorefrontContext(),
    getActiveDeals(),
    getPublicMenu(),
  ]);

  const builderMap = ctx.featureConfig.dealBuilders;

  return deals.map((deal) => ({
    id: deal.id,
    name: deal.name,
    slug: deal.slug,
    description: deal.description,
    imageUrl: deal.imageUrl,
    priceCents: deal.priceCents,
    badgeText: deal.badgeText,
    isFeatured: deal.isFeatured,
    itemsSummary: deal.items.map((item) => ({
      id: item.id,
      quantity: item.quantity,
      productName: item.variant.product.name,
      variantName: item.variant.name,
    })),
    plan: resolveDealBuilderPlan(
      {
        id: deal.id,
        name: deal.name,
        slug: deal.slug,
        description: deal.description,
        imageUrl: deal.imageUrl,
        priceCents: deal.priceCents,
        badgeText: deal.badgeText,
        items: deal.items.map((i) => ({
          variantId: i.variantId,
          quantity: i.quantity,
          variant: {
            id: i.variant.id,
            name: i.variant.name,
            priceCents: i.variant.priceCents,
            product: {
              id: i.variant.product.id,
              name: i.variant.product.name,
              imageUrl: i.variant.product.imageUrl,
            },
          },
        })),
      },
      builderMap[deal.id],
      menu
    ),
  }));
}

export interface PublicSpendReward {
  enabled: boolean;
  badgeText: string;
  title: string;
  subtitle: string;
  minSpendCents: number;
  claimMode: SpendRewardClaimMode;
  startsAt: string | null;
  endsAt: string | null;
  rewardVariantId: string;
  rewardProductId: string;
  rewardCategoryId: string;
  rewardProductName: string;
  rewardVariantName: string;
  rewardImageUrl: string | null;
  rewardRegularPriceCents: number;
}

export async function getPublicSpendRewardForStorefront(): Promise<PublicSpendReward | null> {
  const [ctx, menu] = await Promise.all([getStorefrontContext(), getPublicMenu()]);
  const cfg = ctx.featureConfig.spendReward;
  if (!cfg.enabled || !cfg.rewardVariantId || cfg.minSpendCents <= 0) return null;
  if (resolveSpendRewardStatus(cfg, new Date()) !== 'LIVE') return null;

  for (const cat of menu) {
    for (const product of cat.products) {
      const matchedVariant = product.variants.find(
        (v) => v.id === cfg.rewardVariantId && v.isOrderable
      );
      if (matchedVariant) {
        return {
          enabled: cfg.enabled,
          badgeText: cfg.badgeText,
          title: cfg.title,
          subtitle: cfg.subtitle,
          minSpendCents: cfg.minSpendCents,
          claimMode: cfg.claimMode,
          startsAt: cfg.startsAt,
          endsAt: cfg.endsAt,
          rewardVariantId: matchedVariant.id,
          rewardProductId: product.id,
          rewardCategoryId: product.categoryId,
          rewardProductName: product.name,
          rewardVariantName: matchedVariant.name,
          rewardImageUrl: product.imageUrl,
          rewardRegularPriceCents: matchedVariant.priceCents,
        };
      }
    }
  }

  return null;
}
