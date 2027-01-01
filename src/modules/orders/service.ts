import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { db, type Tx } from '@/lib/db';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { signTrackingToken } from '@/lib/auth';
import { publishRealtime } from '@/lib/realtime';
import { notifyOrder } from '@/lib/notify';
import { scheduleReviewInviteForOrder } from '@/modules/reviews/service';
import { calculateOrderPricing, type PricingLineInput } from './pricing';
import { nextOrderNumber } from './order-number';
import { getCashCollectionLabel, type WebPaymentMode } from './payment-helpers';
import {
  assertValidTransition,
  FULFILLED_STATUS,
  resolveStationId,
  type FulfilmentType,
  type OrderStatus,
} from './state';
import { releaseStockForOrder, reserveStockForOrder } from '@/modules/inventory/service';
import { createExpandedRoundTickets } from '@/modules/kitchen/banquet-split';
import { computeVariantAvailability } from '@/modules/catalog/availability';
import { computeEffectiveModifierPriceCents } from '@/modules/catalog/modifier-pricing';
import {
  getActiveRuntimeAutoPromo,
  parseStoreFeatureConfig,
  type MealUpsellPopupConfig,
} from '@/lib/store-config';
import {
  DELIVERY_HOURS_MESSAGE,
  isWithinDeliveryWindow,
  resolveOnlineOrderingState,
  validateWebOrderAgainstOrderingState,
} from '@/lib/online-ordering';
import {
  resolveLivePromoPriceCents,
  type HomepagePromotionItem,
} from '@/lib/homepage-promotions';
import {
  resolveDealBuilderPlan,
  validateAndAllocateDealBundle,
  type DealBuilderConfigMap,
  type DealCatalogCategory,
} from '@/lib/deal-builder';
import {
  resolveSpendRewardStatus,
  type SpendRewardConfig,
} from '@/lib/spend-reward';
import { resolveMealUpsellPriceOverrides } from '@/modules/meal-upsell/pricing';
import type { Permission } from '@/config/permissions';

export interface CreateOrderItemInput {
  variantId: string;
  quantity: number;
  modifierOptionIds?: string[];
  notes?: string;
  dealId?: string;
  dealBundleId?: string;
  isSpendReward?: boolean;
}

export interface CreateOrderInput {
  storeId: string;
  channel: 'WEB' | 'TILL' | 'PHONE' | 'ADMIN';
  fulfilment: FulfilmentType;
  tableNumber?: string | null;
  covers?: number | null;
  timing: 'ASAP' | 'SCHEDULED';
  scheduledFor?: Date | null;
  customerId?: string | null;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  deliveryAddress?: string | null;
  deliverySuburb?: string | null;
  deliveryPostcode?: string | null;
  notes?: string;
  couponCode?: string | null;
  redeemLoyaltyPoints?: number;
  manualDiscountPct?: number;
  discountReason?: string | null;
  idempotencyKey: string;
  paymentMode?: WebPaymentMode;
  createdById?: string | null;
  createdByName?: string;
  items: CreateOrderItemInput[];
}

async function loadDealCatalogCategories(
  tx: Tx,
  storeId: string,
  inventoryTrackingEnabled: boolean
): Promise<DealCatalogCategory[]> {
  const categories = await tx.category.findMany({
    where: { storeId },
    orderBy: { sortOrder: 'asc' },
    include: {
      products: {
        where: { storeId, active: true },
        orderBy: { sortOrder: 'asc' },
        include: {
          variants: {
            where: { active: true },
            orderBy: { sortOrder: 'asc' },
            include: {
              recipeLines: {
                include: { inventoryItem: { select: { onHand: true } } },
              },
            },
          },
        },
      },
    },
  });

  return categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    slug: cat.slug,
    products: cat.products.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      description: p.description,
      imageUrl: p.imageUrl,
      categoryId: p.categoryId,
      tags: Array.isArray(p.tagsJson) ? p.tagsJson.map((t) => String(t)) : [],
      spicyLevel: p.spicyLevel,
      isBestSeller: p.isBestSeller,
      soldOut: p.soldOut,
      variants: p.variants.map((v) => {
        const avail = computeVariantAvailability({
          active: v.active,
          soldOut: v.soldOut || p.soldOut,
          comingSoon: v.comingSoon,
          recipeLines: inventoryTrackingEnabled
            ? v.recipeLines.map((rl) => ({
                quantity: Number(rl.quantity),
                onHand: Number(rl.inventoryItem.onHand),
              }))
            : [],
        });
        return {
          id: v.id,
          name: v.name,
          priceCents: v.priceCents,
          isOrderable: avail.isOrderable,
          soldOut: v.soldOut || p.soldOut,
          active: v.active,
        };
      }),
    })),
  }));
}

async function resolveAndPriceItems(
  tx: Tx,
  storeId: string,
  defaultStationId: string | null,
  rawItems: CreateOrderItemInput[],
  inventoryTrackingEnabled = true,
  mealUpsellConfig?: MealUpsellPopupConfig,
  liveHomepagePromotions?: HomepagePromotionItem[],
  now: Date = new Date(),
  options?: {
    channel?: 'WEB' | 'TILL' | 'PHONE' | 'ADMIN';
    dealBuilders?: DealBuilderConfigMap;
    spendReward?: SpendRewardConfig;
  }
): Promise<{
  pricedInputs: PricingLineInput[];
  maxPrepMinutes: number;
  stockItems: Array<{ variantId: string; quantity: number; modifierOptionIds: string[] }>;
}> {
  if (rawItems.length === 0) throw new ValidationError('Order must contain at least one item');

  const variantIds = [...new Set(rawItems.map((i) => i.variantId))];
  const variants = await tx.variant.findMany({
    where: { id: { in: variantIds }, active: true, comingSoon: false, product: { storeId, active: true } },
    include: {
      product: { include: { category: true } },
      recipeLines: { include: { inventoryItem: { select: { onHand: true } } } },
    },
  });
  const variantMap = new Map(variants.map((v) => [v.id, v]));

  const allModIds = [...new Set(rawItems.flatMap((i) => i.modifierOptionIds ?? []))];
  const modOptions = allModIds.length
    ? await tx.modifierOption.findMany({
        where: { id: { in: allModIds }, active: true },
        include: { group: true },
      })
    : [];
  const modMap = new Map(modOptions.map((m) => [m.id, m]));

  const stations = await tx.station.findMany({ where: { storeId } });
  const stationMap = new Map(stations.map((s) => [s.id, s]));

  // Partition raw items: deal bundles, explicit spend-reward items, and regular items
  const bundleGroups = new Map<string, CreateOrderItemInput[]>();
  const regularItems: CreateOrderItemInput[] = [];
  const flaggedRewardItems: CreateOrderItemInput[] = [];

  for (const raw of rawItems) {
    if (raw.dealBundleId && raw.dealBundleId.trim()) {
      const bKey = raw.dealBundleId.trim();
      if (!raw.dealId || !raw.dealId.trim()) {
        throw new ValidationError('Deal bundle items are missing a valid deal reference');
      }
      const list = bundleGroups.get(bKey) ?? [];
      list.push(raw);
      bundleGroups.set(bKey, list);
    } else if (raw.isSpendReward) {
      flaggedRewardItems.push(raw);
    } else {
      regularItems.push(raw);
    }
  }

  // Load active paired upsell rules for any variants in this order (regular items only)
  const regularVariantIds = [...new Set(regularItems.map((i) => i.variantId))];
  const activeUpsells = regularVariantIds.length
    ? await tx.productUpsellRule.findMany({
        where: {
          storeId,
          active: true,
          offerVariantId: { in: regularVariantIds },
        },
      })
    : [];

  // Load server-validated Make-It-a-Meal upsell price overrides if enabled
  const mealUpsellOverrides =
    mealUpsellConfig && regularItems.length > 0
      ? await resolveMealUpsellPriceOverrides(tx, storeId, regularItems, variantMap, mealUpsellConfig)
      : new Map<string, number>();

  // Collect all productIds & categoryIds present in regular items to verify upsell triggers server-side
  const presentProductIds = new Set<string>();
  const presentCategoryIds = new Set<string>();
  for (const raw of regularItems) {
    const v = variantMap.get(raw.variantId);
    if (v) {
      presentProductIds.add(v.productId);
      presentCategoryIds.add(v.product.categoryId);
    }
  }

  let maxPrepMinutes = 8;
  const pricedInputs: PricingLineInput[] = [];
  const stockItems: Array<{ variantId: string; quantity: number; modifierOptionIds: string[] }> = [];

  const buildMods = (modifierOptionIds?: string[]) => {
    const groupSelectionCount = new Map<string, number>();
    return (modifierOptionIds ?? [])
      .map((id) => modMap.get(id))
      .filter((m): m is NonNullable<typeof m> => !!m && !m.soldOut)
      .map((m) => {
        const idxInGroup = groupSelectionCount.get(m.modifierGroupId) ?? 0;
        groupSelectionCount.set(m.modifierGroupId, idxInGroup + 1);
        const effectivePriceDeltaCents = computeEffectiveModifierPriceCents(
          m.group,
          m.priceDeltaCents,
          idxInGroup
        );
        return {
          groupName: m.group.name,
          optionId: m.id,
          optionName: m.name,
          priceDeltaCents: effectivePriceDeltaCents,
        };
      });
  };

  const ensureOrderableVariant = (variantId: string) => {
    const v = variantMap.get(variantId);
    if (!v) throw new ValidationError('One or more selected menu items are unavailable');
    const avail = computeVariantAvailability({
      active: v.active,
      soldOut: v.soldOut || v.product.soldOut,
      comingSoon: v.comingSoon,
      recipeLines: inventoryTrackingEnabled
        ? v.recipeLines.map((rl) => ({
            quantity: Number(rl.quantity),
            onHand: Number(rl.inventoryItem.onHand),
          }))
        : [],
    });
    if (!avail.isOrderable) {
      throw new ValidationError(
        `${v.product.name} (${v.name}) is currently ${avail.customerStatus === 'COMING_SOON' ? 'coming soon' : 'unavailable'}`
      );
    }
    const stationId = resolveStationId({
      variantStationId: v.stationId,
      productStationId: v.product.stationId,
      categoryStationId: v.product.category.defaultStationId,
      storeDefaultStationId: defaultStationId,
    });
    const station = stationMap.get(stationId);
    if (!station) throw new ConflictError('Configured kitchen station does not exist');
    maxPrepMinutes = Math.max(maxPrepMinutes, v.prepMinutes);
    return { v, station };
  };

  // 1. Validate & price Deal Bundles first
  if (bundleGroups.size > 0) {
    const catalogCategories = await loadDealCatalogCategories(tx, storeId, inventoryTrackingEnabled);
    const dealIds = [...new Set([...bundleGroups.values()].map((g) => g[0]!.dealId!.trim()))];
    const channelFilter =
      options?.channel === 'WEB'
        ? ['WEB', 'BOTH']
        : options?.channel === 'TILL'
          ? ['TILL', 'BOTH']
          : ['WEB', 'TILL', 'BOTH'];

    const deals = await tx.deal.findMany({
      where: {
        storeId,
        id: { in: dealIds },
        active: true,
        channels: { in: channelFilter },
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
        ],
      },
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
    const dealMap = new Map(deals.map((d) => [d.id, d]));

    for (const [, bundleLines] of bundleGroups.entries()) {
      const firstDealId = bundleLines[0]!.dealId!.trim();
      if (bundleLines.some((l) => l.dealId?.trim() !== firstDealId)) {
        throw new ValidationError('Deal bundle cannot mix items from different deals');
      }
      const deal = dealMap.get(firstDealId);
      if (!deal) {
        throw new ValidationError('One of the combo deals in your basket is no longer active');
      }

      const plan = resolveDealBuilderPlan(
        deal,
        options?.dealBuilders?.[deal.id],
        catalogCategories
      );

      // Detect bundle multiplier (e.g. if the customer ordered 2 identical bundles)
      const expectedSingleCount = plan.allSteps.reduce((s, st) => s + st.requiredQty, 0);
      const totalIncomingUnits = bundleLines.reduce((s, l) => s + Math.max(1, Math.floor(l.quantity)), 0);
      if (expectedSingleCount <= 0 || totalIncomingUnits % expectedSingleCount !== 0) {
        throw new ValidationError(
          `"${deal.name}" requires exactly ${expectedSingleCount} item(s) per deal bundle.`
        );
      }
      const bundleMultiplier = totalIncomingUnits / expectedSingleCount;

      const scaledSelections = bundleLines.map((l) => {
        const qty = Math.max(1, Math.floor(l.quantity));
        if (bundleMultiplier > 1 && qty % bundleMultiplier !== 0) {
          throw new ValidationError(`Invalid bundle item quantity for "${deal.name}".`);
        }
        return {
          variantId: l.variantId,
          quantity: qty / bundleMultiplier,
          modifierOptionIds: l.modifierOptionIds,
          notes: l.notes,
        };
      });

      const validation = validateAndAllocateDealBundle(plan, scaledSelections);
      if (!validation.ok) {
        throw new ValidationError(validation.error);
      }

      for (const line of validation.lines) {
        const { v, station } = ensureOrderableVariant(line.variantId);
        const mods = buildMods(line.modifierOptionIds);
        const noteParts: string[] = [`[${deal.name}]`];
        if (line.portionNote) noteParts.push(line.portionNote);
        if (line.notes && !line.notes.includes(`[${deal.name}]`)) noteParts.push(line.notes);

        const totalQty = line.quantity * bundleMultiplier;
        pricedInputs.push({
          productId: v.productId,
          productName: v.product.name,
          variantId: v.id,
          variantName: v.name,
          basePriceCents: line.allocatedUnitPriceCents,
          taxCode: v.product.taxCode,
          stationId: station.id,
          stationName: station.name,
          quantity: totalQty,
          notes: noteParts.join(' · ').slice(0, 300),
          modifiers: mods,
        });

        stockItems.push({
          variantId: v.id,
          quantity: totalQty,
          modifierOptionIds: mods.map((m) => m.optionId),
        });
      }
    }
  }

  // 2. Price standard (non-bundle) items
  for (const raw of regularItems) {
    const { v, station } = ensureOrderableVariant(raw.variantId);
    if (v.product.minQuantity > 1 && raw.quantity < v.product.minQuantity) {
      const unitLabel = v.product.pricingMode === 'PER_PERSON' ? 'people' : 'items';
      throw new ValidationError(
        `${v.product.name} requires a minimum of ${v.product.minQuantity} ${unitLabel}`
      );
    }

    const mods = buildMods(raw.modifierOptionIds);

    // Apply server-validated paired upsell price if a qualifying trigger item is in the order
    let effectiveBasePriceCents = v.priceCents;
    for (const rule of activeUpsells) {
      if (rule.offerVariantId !== v.id) continue;
      const triggeredByProduct =
        Boolean(rule.triggerProductId) &&
        rule.triggerProductId !== v.productId &&
        presentProductIds.has(rule.triggerProductId!);
      const triggeredByCategory =
        Boolean(rule.triggerCategoryId) &&
        rule.triggerCategoryId !== v.product.categoryId &&
        presentCategoryIds.has(rule.triggerCategoryId!);
      if (triggeredByProduct || triggeredByCategory) {
        effectiveBasePriceCents = Math.min(effectiveBasePriceCents, rule.offerPriceCents);
      }
    }

    const mealOverride = mealUpsellOverrides.get(v.id);
    if (mealOverride !== undefined) {
      effectiveBasePriceCents = Math.min(effectiveBasePriceCents, mealOverride);
    }

    if (liveHomepagePromotions && liveHomepagePromotions.length > 0) {
      const promoOverride = resolveLivePromoPriceCents(liveHomepagePromotions, v.id, now);
      if (promoOverride !== null) {
        effectiveBasePriceCents = Math.min(effectiveBasePriceCents, promoOverride);
      }
    }

    pricedInputs.push({
      productId: v.productId,
      productName: v.product.name,
      variantId: v.id,
      variantName: v.name,
      basePriceCents: effectiveBasePriceCents,
      taxCode: v.product.taxCode,
      stationId: station.id,
      stationName: station.name,
      quantity: raw.quantity,
      notes: raw.notes?.trim() || '',
      modifiers: mods,
    });

    stockItems.push({
      variantId: v.id,
      quantity: raw.quantity,
      modifierOptionIds: mods.map((m) => m.optionId),
    });
  }

  // 3. Server-validated Spend-Threshold Free Reward item (WEB channel only, max 1 free unit)
  const spendReward = options?.spendReward;
  const spendRewardLive =
    options?.channel === 'WEB' &&
    Boolean(spendReward) &&
    resolveSpendRewardStatus(spendReward!, now) === 'LIVE' &&
    Boolean(spendReward!.rewardVariantId);

  if (flaggedRewardItems.length > 0) {
    const qualifyingSubtotalCents = pricedInputs.reduce((sum, line) => {
      const modDelta = line.modifiers.reduce((ms, m) => ms + m.priceDeltaCents, 0);
      return sum + Math.max(0, line.basePriceCents + modDelta) * Math.max(1, Math.floor(line.quantity));
    }, 0);

    let freeUnitGranted = false;
    for (const raw of flaggedRewardItems) {
      const { v, station } = ensureOrderableVariant(raw.variantId);
      const qty = Math.max(1, Math.floor(raw.quantity));
      const eligibleForFree =
        spendRewardLive &&
        !freeUnitGranted &&
        v.id === spendReward!.rewardVariantId &&
        qualifyingSubtotalCents >= spendReward!.minSpendCents;

      if (!eligibleForFree) {
        throw new ValidationError(
          spendRewardLive && v.id === spendReward!.rewardVariantId
            ? `Spend at least $${(spendReward!.minSpendCents / 100).toFixed(2)} to claim your free ${v.product.name}.`
            : 'This free reward offer is no longer active.'
        );
      }

      freeUnitGranted = true;
      pricedInputs.push({
        productId: v.productId,
        productName: v.product.name,
        variantId: v.id,
        variantName: `${v.name} (FREE GIFT)`,
        basePriceCents: 0,
        taxCode: v.product.taxCode,
        stationId: station.id,
        stationName: station.name,
        quantity: 1,
        notes: `[FREE GIFT] ${spendReward!.title}`.slice(0, 300),
        modifiers: [],
      });
      stockItems.push({
        variantId: v.id,
        quantity: 1,
        modifierOptionIds: [],
      });

      // If more than 1 unit was passed on a flagged reward item, charge full price for the rest
      if (qty > 1) {
        pricedInputs.push({
          productId: v.productId,
          productName: v.product.name,
          variantId: v.id,
          variantName: v.name,
          basePriceCents: v.priceCents,
          taxCode: v.product.taxCode,
          stationId: station.id,
          stationName: station.name,
          quantity: qty - 1,
          notes: raw.notes?.trim() || '',
          modifiers: [],
        });
        stockItems.push({
          variantId: v.id,
          quantity: qty - 1,
          modifierOptionIds: [],
        });
      }
    }
  } else if (spendRewardLive && spendReward!.rewardVariantId) {
    // Also support auto-discounting 1 matching unflagged item if cart already meets threshold
    const matchIdx = pricedInputs.findIndex(
      (line) =>
        line.variantId === spendReward!.rewardVariantId &&
        line.basePriceCents > 0 &&
        !(line.notes ?? '').startsWith('[')
    );
    if (matchIdx >= 0) {
      const targetLine = pricedInputs[matchIdx]!;
      const qualifyingSubtotalWithoutOne =
        pricedInputs.reduce((sum, line) => {
          const modDelta = line.modifiers.reduce((ms, m) => ms + m.priceDeltaCents, 0);
          return sum + Math.max(0, line.basePriceCents + modDelta) * Math.max(1, Math.floor(line.quantity));
        }, 0) - targetLine.basePriceCents;

      if (qualifyingSubtotalWithoutOne >= spendReward!.minSpendCents) {
        const freeLine: PricingLineInput = {
          ...targetLine,
          variantName: `${targetLine.variantName} (FREE GIFT)`,
          basePriceCents: 0,
          quantity: 1,
          notes: `[FREE GIFT] ${spendReward!.title}`.slice(0, 300),
          modifiers: [],
        };
        if (targetLine.quantity > 1) {
          pricedInputs[matchIdx] = { ...targetLine, quantity: targetLine.quantity - 1 };
          pricedInputs.push(freeLine);
        } else {
          pricedInputs[matchIdx] = freeLine;
        }
      }
    }
  }

  return { pricedInputs, maxPrepMinutes, stockItems };
}

export async function createRoundTickets(
  tx: Tx,
  orderId: string,
  round: number,
  releaseAt: Date
): Promise<void> {
  await createExpandedRoundTickets(tx, orderId, round, releaseAt);
}

export async function createOrder(input: CreateOrderInput) {
  // 1. Idempotency check before creating anything
  const existing = await db.order.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: { items: true, tickets: true },
  });
  if (existing) return existing;

  if (input.fulfilment === 'DINE_IN' && !input.tableNumber?.trim()) {
    throw new ValidationError('Table number is required for dine-in orders');
  }

  if (input.channel === 'WEB' && input.paymentMode === 'CASH_ON_DELIVERY') {
    throw new ValidationError(
      'Advance online payment is required for both pickup and delivery orders.'
    );
  }

  const created = await db.$transaction(async (tx) => {
    const store = await tx.store.findUniqueOrThrow({ where: { id: input.storeId } });
    const featureConfig = parseStoreFeatureConfig(store.brandingJson);

    if (input.channel === 'WEB') {
      const orderingNow = new Date();
      const orderingState = resolveOnlineOrderingState(
        featureConfig.onlineOrderingControl,
        {
          onlinePaused: store.onlinePaused,
          pauseMessage: store.pauseMessage,
          pauseResumeAt: store.pauseResumeAt,
        },
        orderingNow
      );
      const parsedScheduled =
        input.timing === 'SCHEDULED' && input.scheduledFor
          ? new Date(input.scheduledFor)
          : null;
      const orderingCheck = validateWebOrderAgainstOrderingState(
        orderingState,
        {
          fulfilment: input.fulfilment,
          timing: input.timing,
          scheduledFor: parsedScheduled,
        },
        store.timezone
      );
      if (!orderingCheck.ok) {
        if (orderingCheck.code === 'PREORDER_BEFORE_MIN') {
          throw new ValidationError(orderingCheck.message);
        }
        throw new ConflictError(orderingCheck.message);
      }

      if (input.fulfilment === 'DELIVERY') {
        const deliveryCheckTime =
          input.timing === 'SCHEDULED' && parsedScheduled ? parsedScheduled : orderingNow;
        if (!isWithinDeliveryWindow(deliveryCheckTime, store.timezone)) {
          throw new ConflictError(DELIVERY_HOURS_MESSAGE);
        }
      }
    }

    // Delivery zone check
    let deliveryFeeCents = 0;
    let travelMinutes = 0;
    if (input.fulfilment === 'DELIVERY') {
      const postcode = input.deliveryPostcode?.trim();
      if (!postcode) throw new ValidationError('Delivery postcode is required');
      const zones = await tx.deliveryZone.findMany({ where: { storeId: store.id, active: true } });
      const matched = zones.find((z) =>
        z.postcodes
          .split(',')
          .map((p) => p.trim())
          .includes(postcode)
      );
      if (!matched) {
        throw new ValidationError(`Sorry, we don't deliver to postcode ${postcode} yet. Try Pickup!`);
      }
      deliveryFeeCents = matched.feeCents;
      travelMinutes = matched.travelMinutes;
    }

    const inventoryTrackingEnabled = featureConfig.inventoryTrackingEnabled;
    const runtimeAutoPromo =
      input.channel === 'WEB'
        ? getActiveRuntimeAutoPromo(featureConfig.checkoutPromoPopup)
        : null;

    // Resolve items & server-side pricing
    const pricingNow = new Date();
    const { pricedInputs, maxPrepMinutes, stockItems } = await resolveAndPriceItems(
      tx,
      store.id,
      store.defaultStationId,
      input.items,
      inventoryTrackingEnabled,
      featureConfig.mealUpsellPopup,
      input.channel === 'WEB' ? featureConfig.homepagePromotions : undefined,
      pricingNow,
      {
        channel: input.channel,
        dealBuilders: featureConfig.dealBuilders,
        spendReward: featureConfig.spendReward,
      }
    );

    // Coupon check
    let couponRecord = null;
    if (input.couponCode?.trim()) {
      const code = input.couponCode.trim().toUpperCase();
      couponRecord = await tx.coupon.findFirst({
        where: { storeId: store.id, code, active: true },
      });
      if (!couponRecord) throw new ValidationError(`Coupon code "${code}" is invalid or expired`);
      const now = new Date();
      if (couponRecord.startsAt && couponRecord.startsAt > now) throw new ValidationError('Coupon is not active yet');
      if (couponRecord.endsAt && couponRecord.endsAt < now) throw new ValidationError('Coupon has expired');
      if (couponRecord.maxUses && couponRecord.usedCount >= couponRecord.maxUses) {
        throw new ValidationError('Coupon usage limit reached');
      }
    }

    // Subscribed customer loyalty point redemption (server-verified & atomically deducted below)
    const requestedLoyaltyPoints = Math.max(0, Math.floor(input.redeemLoyaltyPoints ?? 0));
    let validatedLoyaltyPoints = 0;
    let loyaltyRedeemCents = 0;
    let loyaltyAccountToDebitId: string | null = null;

    if (requestedLoyaltyPoints > 0) {
      const cleanEmail = (input.customerEmail || '').trim().toLowerCase();
      if (!cleanEmail) {
        throw new ValidationError('Email is required to redeem Star Rewards points');
      }
      const rule = await tx.loyaltyRule.findFirst({
        where: { storeId: store.id, active: true },
      });
      if (!rule || rule.redeemPointsBlock <= 0 || rule.redeemValueCents <= 0) {
        throw new ValidationError('Loyalty point redemption is currently unavailable');
      }
      if (requestedLoyaltyPoints % rule.redeemPointsBlock !== 0) {
        throw new ValidationError(
          `Points must be redeemed in blocks of ${rule.redeemPointsBlock} points`
        );
      }

      const [subscriber, customerRecord] = await Promise.all([
        tx.emailSubscriber.findUnique({
          where: { storeId_email: { storeId: store.id, email: cleanEmail } },
          select: { status: true },
        }),
        tx.customer.findUnique({
          where: { email: cleanEmail },
          include: { loyaltyAccount: true },
        }),
      ]);

      const isSubscribed = subscriber?.status === 'SUBSCRIBED' || Boolean(customerRecord?.loyaltyAccount);
      if (!isSubscribed || !customerRecord?.loyaltyAccount) {
        throw new ValidationError('Only subscribed Star Rewards members can redeem points');
      }
      if (customerRecord.loyaltyAccount.balance < requestedLoyaltyPoints) {
        throw new ValidationError(
          `Insufficient Star Rewards points (available: ${customerRecord.loyaltyAccount.balance})`
        );
      }

      validatedLoyaltyPoints = requestedLoyaltyPoints;
      loyaltyRedeemCents =
        (requestedLoyaltyPoints / rule.redeemPointsBlock) * rule.redeemValueCents;
      loyaltyAccountToDebitId = customerRecord.loyaltyAccount.id;
    }

    const isCashOnDelivery = input.paymentMode === 'CASH_ON_DELIVERY';

    const pricing = calculateOrderPricing(pricedInputs, {
      deliveryFeeCents,
      freeDeliveryThresholdCents:
        input.channel === 'WEB' &&
        input.fulfilment === 'DELIVERY' &&
        featureConfig.freeDelivery.enabled
          ? featureConfig.freeDelivery.thresholdCents
          : 0,
      coupon: couponRecord
        ? {
            kind: couponRecord.kind as 'PERCENT' | 'FIXED',
            value: couponRecord.value,
            minSpendCents: couponRecord.minSpendCents,
          }
        : null,
      autoPromo: runtimeAutoPromo,
      manualDiscountPct: input.manualDiscountPct,
      loyaltyRedeemCents,
      cardSurchargeBps: input.channel === 'WEB' && !isCashOnDelivery ? store.cardSurchargeBps : 0,
      paymentMode: input.paymentMode,
      gstRatePct: store.gstRatePct,
      gstRegistered: store.gstRegistered,
    });

    // Timing & slot capacity
    const now = new Date();
    let scheduledFor: Date | null = null;
    let releaseAt = now;
    let promisedAt = new Date(now.getTime() + (maxPrepMinutes + travelMinutes + 5) * 60000);

    if (input.timing === 'SCHEDULED') {
      if (!input.scheduledFor) throw new ValidationError('Scheduled date and time is required');
      scheduledFor = new Date(input.scheduledFor);
      if (Number.isNaN(scheduledFor.getTime()) || scheduledFor <= now) {
        throw new ValidationError('Scheduled time must be in the future');
      }

      // Enforce slot capacity server-side
      const rule = await tx.timeSlotRule.findUnique({
        where: { storeId_fulfilment: { storeId: store.id, fulfilment: input.fulfilment === 'DELIVERY' ? 'DELIVERY' : 'PICKUP' } },
      });
      if (rule) {
        const slotWindowMs = rule.slotMinutes * 60000;
        const slotStart = new Date(Math.floor(scheduledFor.getTime() / slotWindowMs) * slotWindowMs);
        const slotEnd = new Date(slotStart.getTime() + slotWindowMs);
        const existingInSlot = await tx.order.count({
          where: {
            storeId: store.id,
            fulfilment: input.fulfilment,
            status: { notIn: ['CANCELLED', 'PENDING_PAYMENT'] },
            scheduledFor: { gte: slotStart, lt: slotEnd },
          },
        });
        if (existingInSlot >= rule.maxOrdersPerSlot) {
          throw new ConflictError('That time slot is now full. Please pick the next available slot.');
        }
      }

      const leadMins = maxPrepMinutes + (input.fulfilment === 'DELIVERY' ? travelMinutes : 0);
      releaseAt = new Date(scheduledFor.getTime() - leadMins * 60000);
      promisedAt = scheduledFor;
    }

    const isWebPending = input.channel === 'WEB' && !isCashOnDelivery;
    const isFutureScheduled = !isWebPending && input.timing === 'SCHEDULED' && releaseAt > now;
    const initialStatus: OrderStatus = isWebPending
      ? 'PENDING_PAYMENT'
      : isFutureScheduled
      ? 'SCHEDULED'
      : 'IN_KITCHEN';

    const cashLabel = getCashCollectionLabel(input.fulfilment);
    const historyNote = isCashOnDelivery
      ? `Order placed via ${input.channel} (${input.fulfilment}) — ${cashLabel} ($${(pricing.totalCents / 100).toFixed(2)})`
      : `Order placed via ${input.channel} (${input.fulfilment})`;

    const publicId = `ord_${crypto.randomBytes(8).toString('hex')}`;
    const number = await nextOrderNumber(tx, store.id, store.timezone);
    const trackingToken = signTrackingToken(publicId);

    const normalizedEmail = (input.customerEmail || '').trim().toLowerCase();
    let resolvedCustomerId = input.customerId ?? null;
    if (!resolvedCustomerId && normalizedEmail) {
      const existingCustomer = await tx.customer.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });
      if (existingCustomer) resolvedCustomerId = existingCustomer.id;
    }

    const order = await tx.order.create({
      data: {
        publicId,
        number,
        storeId: store.id,
        channel: input.channel,
        fulfilment: input.fulfilment,
        tableNumber: input.tableNumber?.trim() || null,
        covers: input.covers ?? null,
        timing: input.timing,
        scheduledFor,
        releaseAt,
        promisedAt,
        status: initialStatus,
        paymentStatus: 'UNPAID',
        customerId: resolvedCustomerId,
        customerName: input.customerName.trim() || 'Walk-in',
        customerPhone: input.customerPhone?.trim() || '',
        customerEmail: normalizedEmail,
        deliveryAddress: input.deliveryAddress?.trim() || null,
        deliverySuburb: input.deliverySuburb?.trim() || null,
        deliveryPostcode: input.deliveryPostcode?.trim() || null,
        notes: input.notes?.trim() || '',
        subtotalCents: pricing.subtotalCents,
        discountCents: pricing.discountCents,
        discountReason: input.discountReason ?? null,
        couponCode: couponRecord?.code ?? null,
        deliveryFeeCents: pricing.deliveryFeeCents,
        surchargeCents: pricing.surchargeCents,
        gstCents: pricing.gstCents,
        totalCents: pricing.totalCents,
        amountPaidCents: 0,
        idempotencyKey: input.idempotencyKey,
        trackingToken,
        createdById: input.createdById ?? null,
        sentToKitchenAt: initialStatus === 'IN_KITCHEN' ? now : null,
        items: {
          create: pricing.lines.map((l) => ({
            productId: l.productId,
            variantId: l.variantId,
            stationId: l.stationId,
            stationName: l.stationName,
            productName: l.productName,
            variantName: l.variantName,
            modifiersJson: l.modifiers as unknown as Prisma.InputJsonValue,
            quantity: l.quantity,
            unitPriceCents: l.unitPriceCents,
            lineTotalCents: l.lineTotalCents,
            taxCode: l.taxCode,
            notes: l.notes ?? '',
            round: 1,
          })),
        },
        statusHistory: {
          create: {
            fromState: null,
            toState: initialStatus,
            actorType: input.createdById ? 'STAFF' : 'CUSTOMER',
            actorId: input.createdById ?? input.customerId ?? null,
            actorName: input.createdByName || input.customerName || 'Guest',
            note: historyNote,
          },
        },
      },
      include: { items: true, tickets: true },
    });

    if (validatedLoyaltyPoints > 0 && loyaltyAccountToDebitId) {
      const updated = await tx.loyaltyAccount.updateMany({
        where: {
          id: loyaltyAccountToDebitId,
          balance: { gte: validatedLoyaltyPoints },
        },
        data: { balance: { decrement: validatedLoyaltyPoints } },
      });
      if (updated.count === 0) {
        throw new ConflictError('Insufficient Star Rewards points balance.');
      }
      await tx.loyaltyTransaction.create({
        data: {
          loyaltyAccountId: loyaltyAccountToDebitId,
          orderId: order.id,
          kind: 'REDEEM',
          points: -validatedLoyaltyPoints,
          note: `Redeemed ${validatedLoyaltyPoints} pts (-$${(loyaltyRedeemCents / 100).toFixed(2)}) on ${order.number}`,
        },
      });
    }

    if (isCashOnDelivery) {
      await tx.payment.create({
        data: {
          orderId: order.id,
          method: 'CASH',
          amountCents: pricing.totalCents,
          reference: input.fulfilment === 'DELIVERY' ? 'CASH_ON_DELIVERY' : 'PAY_ON_PICKUP',
          status: 'PENDING',
          idempotencyKey: `cod_intent_${input.idempotencyKey}`,
        },
      });
    }

    if (couponRecord) {
      await tx.coupon.update({ where: { id: couponRecord.id }, data: { usedCount: { increment: 1 } } });
      await tx.couponRedemption.create({
        data: { couponId: couponRecord.id, orderId: order.id, customerId: input.customerId ?? null },
      });
    }

    // Immediate non-web orders: reserve stock (only if inventory tracking is enabled) + create station tickets now
    if (!isWebPending) {
      if (inventoryTrackingEnabled) {
        await reserveStockForOrder(tx, order.id, stockItems, input.createdById);
      }
      await createRoundTickets(tx, order.id, 1, releaseAt);

      // If all tickets auto-completed (e.g. drinks only), move straight to READY
      const openTickets = await tx.stationTicket.count({
        where: { orderId: order.id, status: { not: 'READY' } },
      });
      if (openTickets === 0 && initialStatus === 'IN_KITCHEN') {
        await tx.order.update({
          where: { id: order.id },
          data: { status: 'READY', readyAt: now },
        });
      }
    }

    return tx.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { items: true, tickets: { include: { station: true } } },
    });
  });

  if (created.status !== 'PENDING_PAYMENT') {
    const itemCount = created.items.reduce((sum, i) => sum + i.quantity, 0);
    await publishRealtime(`store:${created.storeId}:till`, 'order.created', {
      orderId: created.id,
      orderNumber: created.number,
      status: created.status,
      fulfilment: created.fulfilment,
      channel: created.channel,
      totalCents: created.totalCents,
      itemCount,
      customerName: created.customerName,
    });
    await notifyOrder(created.status === 'SCHEDULED' ? 'SCHEDULED' : 'RECEIVED', created);
  }

  return created;
}

/**
 * Confirm web order payment (called by Stripe webhook/redirect, PayPal capture, or test card fallback).
 * Idempotent via payment idempotencyKey. Moves PENDING_PAYMENT -> IN_KITCHEN or SCHEDULED.
 */
export async function confirmWebOrderPayment(args: {
  orderId: string;
  amountCents: number;
  method?: 'CARD_ONLINE' | 'PAYPAL';
  stripePiId?: string;
  providerRef?: string;
  cardBrand?: string;
  cardLast4?: string;
  actorName?: string;
  idempotencyKey: string;
}) {
  const payMethod = args.method ?? 'CARD_ONLINE';
  const result = await db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: args.orderId },
      include: { items: true },
    });
    if (!order) throw new NotFoundError('Order not found');

    // Idempotent payment insert
    const existingPay = await tx.payment.findUnique({ where: { idempotencyKey: args.idempotencyKey } });
    if (existingPay) return order;

    await tx.payment.create({
      data: {
        orderId: order.id,
        method: payMethod,
        amountCents: args.amountCents,
        reference: args.providerRef ?? (payMethod === 'PAYPAL' ? args.stripePiId ?? null : null),
        cardBrand: payMethod === 'PAYPAL' ? null : (args.cardBrand ?? 'Visa'),
        cardLast4: payMethod === 'PAYPAL' ? null : (args.cardLast4 ?? ''),
        stripePiId: payMethod === 'PAYPAL' ? null : (args.stripePiId ?? null),
        status: 'SUCCEEDED',
        idempotencyKey: args.idempotencyKey,
      },
    });

    await tx.financialTransaction.create({
      data: {
        storeId: order.storeId,
        direction: 'INFLOW',
        category: 'SALE',
        method: payMethod,
        amountCents: args.amountCents,
        sourceType: 'PAYMENT',
        sourceId: args.idempotencyKey,
        note: `Online order ${order.number} (${payMethod})`,
      },
    });

    const now = new Date();
    const isScheduled = order.timing === 'SCHEDULED' && order.releaseAt > now;
    const nextStatus: OrderStatus = isScheduled ? 'SCHEDULED' : 'IN_KITCHEN';

    const updated = await tx.order.updateMany({
      where: { id: order.id, status: 'PENDING_PAYMENT' },
      data: {
        status: nextStatus,
        paymentStatus: 'PAID',
        amountPaidCents: { increment: args.amountCents },
        sentToKitchenAt: nextStatus === 'IN_KITCHEN' ? now : null,
      },
    });

    if (updated.count === 1) {
      const confirmationNote =
        payMethod === 'PAYPAL'
          ? `Online payment confirmed via PayPal (${args.providerRef ?? args.idempotencyKey})`
          : `Online payment confirmed (${args.cardBrand ?? 'Card'}${args.cardLast4 ? ` •••• ${args.cardLast4}` : ''})`;

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromState: 'PENDING_PAYMENT',
          toState: nextStatus,
          actorType: 'SYSTEM',
          actorName: args.actorName ?? (payMethod === 'PAYPAL' ? 'PayPal Checkout' : 'Stripe Webhook'),
          note: confirmationNote,
        },
      });

      const storeRow = await tx.store.findUnique({
        where: { id: order.storeId },
        select: { brandingJson: true },
      });
      if (parseStoreFeatureConfig(storeRow?.brandingJson).inventoryTrackingEnabled) {
        const stockItems = order.items.map((i) => ({
          variantId: i.variantId,
          quantity: i.quantity,
          modifierOptionIds: Array.isArray(i.modifiersJson)
            ? (i.modifiersJson as Array<{ optionId?: string }>).map((m) => m.optionId).filter((x): x is string => !!x)
            : [],
        }));
        await reserveStockForOrder(tx, order.id, stockItems, null);
      }
      await createRoundTickets(tx, order.id, 1, order.releaseAt);

      const openTickets = await tx.stationTicket.count({
        where: { orderId: order.id, status: { not: 'READY' } },
      });
      if (openTickets === 0 && nextStatus === 'IN_KITCHEN') {
        await tx.order.update({ where: { id: order.id }, data: { status: 'READY', readyAt: now } });
      }
    }

    return tx.order.findUniqueOrThrow({ where: { id: order.id } });
  });

  await publishRealtime(`store:${result.storeId}:till`, 'order.paid', {
    orderId: result.id,
    orderNumber: result.number,
    status: result.status,
    fulfilment: result.fulfilment,
    channel: result.channel,
    totalCents: result.totalCents,
    customerName: result.customerName,
  });
  await publishRealtime(`order:${result.publicId}`, 'order.status', {
    orderId: result.id,
    status: result.status,
  });
  await notifyOrder(result.status === 'SCHEDULED' ? 'SCHEDULED' : 'RECEIVED', result);
  return result;
}

/**
 * Kitchen ticket transition: NEW -> PREPARING -> READY.
 * When the LAST open ticket for an order becomes READY, the order transitions to READY automatically.
 */
export async function setStationTicketStatus(args: {
  ticketId: string;
  to: 'PREPARING' | 'READY';
  actorId?: string | null;
  actorName: string;
  bumpedFromTill?: boolean;
}) {
  const result = await db.$transaction(async (tx) => {
    const ticket = await tx.stationTicket.findUnique({
      where: { id: args.ticketId },
      include: { order: true, station: true },
    });
    if (!ticket) throw new NotFoundError('Kitchen ticket not found');

    const fromStatuses = args.to === 'PREPARING' ? ['NEW'] : ['NEW', 'PREPARING'];
    const now = new Date();
    const res = await tx.stationTicket.updateMany({
      where: { id: ticket.id, status: { in: fromStatuses } },
      data: {
        status: args.to,
        ...(args.to === 'PREPARING'
          ? { preparingAt: now, preparedById: args.actorId ?? null }
          : { readyAt: now, readyById: args.actorId ?? null, bumpedFromTill: !!args.bumpedFromTill }),
      },
    });
    if (res.count === 0) return { order: ticket.order, orderBecameReady: false };

    let orderBecameReady = false;
    if (args.to === 'PREPARING') {
      const moved = await tx.order.updateMany({
        where: { id: ticket.orderId, status: { in: ['IN_KITCHEN', 'SCHEDULED'] } },
        data: { status: 'PREPARING' },
      });
      if (moved.count === 1) {
        await tx.orderStatusHistory.create({
          data: {
            orderId: ticket.orderId,
            fromState: ticket.order.status,
            toState: 'PREPARING',
            actorType: 'STAFF',
            actorId: args.actorId ?? null,
            actorName: args.actorName,
            note: `${ticket.station.name} started preparing`,
          },
        });
      }
    } else {
      const remaining = await tx.stationTicket.count({
        where: { orderId: ticket.orderId, status: { not: 'READY' } },
      });
      if (remaining === 0) {
        const moved = await tx.order.updateMany({
          where: { id: ticket.orderId, status: { in: ['IN_KITCHEN', 'PREPARING', 'SCHEDULED'] } },
          data: { status: 'READY', readyAt: now },
        });
        if (moved.count === 1) {
          orderBecameReady = true;
          await tx.orderStatusHistory.create({
            data: {
              orderId: ticket.orderId,
              fromState: ticket.order.status,
              toState: 'READY',
              actorType: args.bumpedFromTill ? 'STAFF' : 'SYSTEM',
              actorId: args.actorId ?? null,
              actorName: args.bumpedFromTill ? args.actorName : 'Kitchen',
              note: args.bumpedFromTill
                ? 'Marked all ready from Till checklist'
                : `All stations ready (final: ${ticket.station.name})`,
            },
          });
        }
      }
    }

    const updatedOrder = await tx.order.findUniqueOrThrow({ where: { id: ticket.orderId } });
    return { order: updatedOrder, orderBecameReady };
  });

  if (result.orderBecameReady) {
    await publishRealtime(`store:${result.order.storeId}:till`, 'order.ready', {
      orderId: result.order.id,
      orderNumber: result.order.number,
      status: result.order.status,
      fulfilment: result.order.fulfilment,
      channel: result.order.channel,
      customerName: result.order.customerName,
      actorId: args.actorId ?? undefined,
      actorName: args.actorName,
    });
  } else {
    await publishRealtime(`store:${result.order.storeId}:till`, 'order.updated', {
      orderId: result.order.id,
      orderNumber: result.order.number,
      status: result.order.status,
      fulfilment: result.order.fulfilment,
      channel: result.order.channel,
      customerName: result.order.customerName,
      actorId: args.actorId ?? undefined,
      actorName: args.actorName,
    });
  }
  await publishRealtime(`order:${result.order.publicId}`, 'order.status', {
    orderId: result.order.id,
    status: result.order.status,
  });
  if (result.orderBecameReady) {
    await notifyOrder('READY', result.order);
  }
  return result.order;
}

/**
 * Till "Mark all ready" override (solo mode / single-operator convenience).
 */
export async function markAllTicketsReadyFromTill(args: {
  orderId: string;
  actorId: string;
  actorName: string;
}) {
  const result = await db.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id: args.orderId } });
    const now = new Date();
    await tx.stationTicket.updateMany({
      where: { orderId: order.id, status: { not: 'READY' } },
      data: { status: 'READY', readyAt: now, readyById: args.actorId, bumpedFromTill: true },
    });

    const moved = await tx.order.updateMany({
      where: { id: order.id, status: { in: ['IN_KITCHEN', 'PREPARING', 'SCHEDULED'] } },
      data: { status: 'READY', readyAt: now },
    });
    if (moved.count === 1) {
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromState: order.status,
          toState: 'READY',
          actorType: 'STAFF',
          actorId: args.actorId,
          actorName: args.actorName,
          note: 'Marked all ready via Till checklist',
        },
      });
    }
    return tx.order.findUniqueOrThrow({ where: { id: order.id } });
  });

  await publishRealtime(`store:${result.storeId}:till`, 'order.ready', {
    orderId: result.id,
    orderNumber: result.number,
    status: result.status,
    fulfilment: result.fulfilment,
    channel: result.channel,
    customerName: result.customerName,
    actorId: args.actorId,
    actorName: args.actorName,
  });
  await publishRealtime(`order:${result.publicId}`, 'order.status', {
    orderId: result.id,
    status: result.status,
  });
  await notifyOrder('READY', result);
  return result;
}

/**
 * System-only completion rule:
 * An order becomes COMPLETED automatically ONLY when its fulfilment handoff is done
 * AND paymentStatus === 'PAID' (balanceDue === 0). Conditional update guarantees exactly-once.
 */
export async function tryCompleteOrder(tx: Tx, orderId: string): Promise<boolean> {
  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    select: {
      id: true,
      storeId: true,
      fulfilment: true,
      status: true,
      paymentStatus: true,
      customerId: true,
      customerEmail: true,
      customerName: true,
      customerPhone: true,
      subtotalCents: true,
      discountCents: true,
    },
  });

  const requiredStatus = FULFILLED_STATUS[order.fulfilment as FulfilmentType];
  if (!requiredStatus) return false;

  const now = new Date();
  const res = await tx.order.updateMany({
    where: { id: orderId, status: requiredStatus, paymentStatus: 'PAID' },
    data: { status: 'COMPLETED', completedAt: now },
  });

  if (res.count !== 1) return false;

  await tx.orderStatusHistory.create({
    data: {
      orderId,
      fromState: requiredStatus,
      toState: 'COMPLETED',
      actorType: 'SYSTEM',
      actorName: 'System',
      note: 'Order fulfilled and paid in full — auto-completed',
    },
  });

  // Award loyalty points idempotently if customer is attached OR email is a Star Rewards subscriber
  let loyaltyCustomerId = order.customerId;
  const cleanEmail = (order.customerEmail || '').trim().toLowerCase();
  if (!loyaltyCustomerId && cleanEmail) {
    const sub = await tx.emailSubscriber.findUnique({
      where: { storeId_email: { storeId: order.storeId, email: cleanEmail } },
      select: { status: true },
    });
    if (sub?.status === 'SUBSCRIBED') {
      const cust = await tx.customer.upsert({
        where: { email: cleanEmail },
        update: {},
        create: {
          email: cleanEmail,
          name: order.customerName || cleanEmail.split('@')[0] || 'Star Rewards Member',
          phone: order.customerPhone || '',
          loyaltyAccount: { create: { balance: 0 } },
        },
        select: { id: true },
      });
      loyaltyCustomerId = cust.id;
      await tx.order.update({
        where: { id: orderId },
        data: { customerId: cust.id },
      });
    }
  }

  if (loyaltyCustomerId) {
    const rule = await tx.loyaltyRule.findFirst({ where: { storeId: order.storeId, active: true } });
    if (rule && rule.pointsPerDollar > 0) {
      const paidDollars = Math.floor(Math.max(0, order.subtotalCents - order.discountCents) / 100);
      const pts = paidDollars * rule.pointsPerDollar;
      if (pts > 0) {
        const acct = await tx.loyaltyAccount.upsert({
          where: { customerId: loyaltyCustomerId },
          update: {},
          create: { customerId: loyaltyCustomerId, balance: 0 },
        });
        try {
          await tx.loyaltyTransaction.create({
            data: {
              loyaltyAccountId: acct.id,
              orderId,
              kind: 'EARN',
              points: pts,
              note: `Earned on completed order`,
            },
          });
          await tx.loyaltyAccount.update({
            where: { id: acct.id },
            data: { balance: { increment: pts } },
          });
        } catch (err) {
          if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
            throw err;
          }
        }
      }
    }
  }

  return true;
}

/**
 * Cashier handoff from Ready tab: SERVED (dine-in), COLLECTED (pickup), OUT_FOR_DELIVERY (delivery).
 * Immediately invokes tryCompleteOrder if already paid in full.
 */
export async function handoffReadyOrder(args: {
  orderId: string;
  to: 'SERVED' | 'COLLECTED' | 'OUT_FOR_DELIVERY';
  driverName?: string;
  actorId: string;
  actorName: string;
  actorPerms: Set<Permission>;
}) {
  const updated = await db.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id: args.orderId } });
    assertValidTransition(
      order.status as OrderStatus,
      args.to,
      order.fulfilment as FulfilmentType,
      args.actorPerms
    );

    const now = new Date();
    const res = await tx.order.updateMany({
      where: { id: order.id, status: 'READY' },
      data: {
        status: args.to,
        ...(args.to === 'SERVED' ? { servedAt: now, servedById: args.actorId } : {}),
        ...(args.to === 'COLLECTED' ? { collectedAt: now, dispatchedById: args.actorId } : {}),
        ...(args.to === 'OUT_FOR_DELIVERY'
          ? { dispatchedAt: now, dispatchedById: args.actorId, driverName: args.driverName?.trim() || null }
          : {}),
      },
    });
    if (res.count !== 1) throw new ConflictError('Order is no longer in READY status');

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromState: 'READY',
        toState: args.to,
        actorType: 'STAFF',
        actorId: args.actorId,
        actorName: args.actorName,
        note: args.driverName ? `Dispatched with driver: ${args.driverName}` : `Marked ${args.to.replaceAll('_', ' ').toLowerCase()}`,
      },
    });

    await tryCompleteOrder(tx, order.id);
    return tx.order.findUniqueOrThrow({ where: { id: order.id } });
  });

  await publishRealtime(`store:${updated.storeId}:till`, 'order.updated', {
    orderId: updated.id,
    status: updated.status,
  });
  await publishRealtime(`order:${updated.publicId}`, 'order.status', {
    orderId: updated.id,
    status: updated.status,
  });
  if (args.to === 'OUT_FOR_DELIVERY') {
    await notifyOrder('OUT_FOR_DELIVERY', updated);
  }
  if (['COMPLETED', 'COLLECTED', 'SERVED'].includes(updated.status)) {
    void scheduleReviewInviteForOrder(updated.id);
  }
  return updated;
}

/**
 * Record Cash / EFTPOS / Split tender at the Till.
 * Concurrency-safe: conditional update ensures no overpayment, calls tryCompleteOrder.
 */
export async function recordTillPayment(args: {
  orderId: string;
  method: 'CASH' | 'CARD_EFTPOS' | 'OTHER';
  amountCents: number;
  tenderedCents?: number;
  reference?: string;
  idempotencyKey: string;
  actorId: string;
  actorName: string;
}) {
  const updated = await db.$transaction(async (tx) => {
    const existingPay = await tx.payment.findUnique({ where: { idempotencyKey: args.idempotencyKey } });
    if (existingPay) {
      return tx.order.findUniqueOrThrow({ where: { id: args.orderId }, include: { payments: true } });
    }

    const order = await tx.order.findUniqueOrThrow({ where: { id: args.orderId } });
    if (['CANCELLED', 'COMPLETED', 'REFUNDED'].includes(order.status)) {
      throw new ConflictError('Order is already closed');
    }

    const balanceDue = order.totalCents - order.amountPaidCents;
    if (args.amountCents <= 0 || args.amountCents > balanceDue) {
      throw new ValidationError(`Payment amount must be between $0.01 and balance due ($${(balanceDue / 100).toFixed(2)})`);
    }

    const tendered = args.method === 'CASH' ? (args.tenderedCents ?? args.amountCents) : null;
    if (args.method === 'CASH' && tendered !== null && tendered < args.amountCents) {
      throw new ValidationError('Cash tendered cannot be less than payment amount');
    }
    const change = args.method === 'CASH' && tendered !== null ? tendered - args.amountCents : null;

    // Atomic balance guard: only increment if amountPaidCents + amountCents <= totalCents
    const newPaid = order.amountPaidCents + args.amountCents;
    const newPaymentStatus = newPaid >= order.totalCents ? 'PAID' : 'PARTIALLY_PAID';
    const guarded = await tx.order.updateMany({
      where: { id: order.id, amountPaidCents: order.amountPaidCents },
      data: { amountPaidCents: newPaid, paymentStatus: newPaymentStatus },
    });
    if (guarded.count !== 1) {
      throw new ConflictError('Concurrent payment detected — please refresh balance');
    }

    const openSession = await tx.cashSession.findFirst({
      where: { storeId: order.storeId, status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
    });

    const payment = await tx.payment.create({
      data: {
        orderId: order.id,
        method: args.method,
        amountCents: args.amountCents,
        tenderedCents: tendered,
        changeCents: change,
        reference: args.reference?.trim() || null,
        status: 'SUCCEEDED',
        idempotencyKey: args.idempotencyKey,
        takenById: args.actorId,
        cashSessionId: openSession?.id ?? null,
      },
    });

    if (args.method === 'CASH' && newPaymentStatus === 'PAID') {
      await tx.payment.updateMany({
        where: { orderId: order.id, method: 'CASH', status: 'PENDING' },
        data: { status: 'SETTLED' },
      });
    }

    await tx.financialTransaction.create({
      data: {
        storeId: order.storeId,
        direction: 'INFLOW',
        category: 'SALE',
        method: args.method,
        amountCents: args.amountCents,
        sourceType: 'PAYMENT',
        sourceId: payment.id,
        note: `Order ${order.number} (${args.method})`,
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromState: order.status,
        toState: order.status,
        actorType: 'STAFF',
        actorId: args.actorId,
        actorName: args.actorName,
        note: `Payment recorded: ${args.method} $${(args.amountCents / 100).toFixed(2)}${change ? ` (change $${(change / 100).toFixed(2)})` : ''}`,
      },
    });

    await tryCompleteOrder(tx, order.id);
    return tx.order.findUniqueOrThrow({ where: { id: order.id }, include: { payments: true } });
  });

  await publishRealtime(`store:${updated.storeId}:till`, 'order.paid', {
    orderId: updated.id,
    status: updated.status,
  });
  await publishRealtime(`order:${updated.publicId}`, 'order.status', {
    orderId: updated.id,
    status: updated.status,
  });
  if (['COMPLETED', 'COLLECTED', 'SERVED'].includes(updated.status)) {
    void scheduleReviewInviteForOrder(updated.id);
  }
  return updated;
}

/**
 * Add round 2+ items to an open Dine-In order.
 * Only new round tickets go to the kitchen; earlier rounds stay untouched.
 */
export async function addDineInRound(args: {
  orderId: string;
  items: CreateOrderItemInput[];
  actorId: string;
  actorName: string;
}) {
  const updated = await db.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id: args.orderId } });
    if (order.fulfilment !== 'DINE_IN' || ['COMPLETED', 'CANCELLED'].includes(order.status)) {
      throw new ConflictError('Can only add rounds to an open dine-in order');
    }

    const store = await tx.store.findUniqueOrThrow({ where: { id: order.storeId } });
    const invEnabled = parseStoreFeatureConfig(store.brandingJson).inventoryTrackingEnabled;
    const { pricedInputs, stockItems } = await resolveAndPriceItems(
      tx,
      store.id,
      store.defaultStationId,
      args.items,
      invEnabled
    );

    const nextRound = order.currentRound + 1;
    const roundPricing = calculateOrderPricing(pricedInputs, {
      deliveryFeeCents: 0,
      gstRatePct: store.gstRatePct,
      gstRegistered: store.gstRegistered,
    });

    for (const l of roundPricing.lines) {
      await tx.orderItem.create({
        data: {
          orderId: order.id,
          productId: l.productId,
          variantId: l.variantId,
          stationId: l.stationId,
          stationName: l.stationName,
          productName: l.productName,
          variantName: l.variantName,
          modifiersJson: l.modifiers as unknown as Prisma.InputJsonValue,
          quantity: l.quantity,
          unitPriceCents: l.unitPriceCents,
          lineTotalCents: l.lineTotalCents,
          taxCode: l.taxCode,
          notes: l.notes ?? '',
          round: nextRound,
        },
      });
    }

    const now = new Date();
    const newSubtotal = order.subtotalCents + roundPricing.subtotalCents;
    const newTotal = order.totalCents + roundPricing.totalCents;
    const newGst = order.gstCents + roundPricing.gstCents;

    await tx.order.update({
      where: { id: order.id },
      data: {
        currentRound: nextRound,
        subtotalCents: newSubtotal,
        totalCents: newTotal,
        gstCents: newGst,
        paymentStatus: order.amountPaidCents >= newTotal ? 'PAID' : order.amountPaidCents > 0 ? 'PARTIALLY_PAID' : 'UNPAID',
        status: 'IN_KITCHEN',
      },
    });

    if (invEnabled) {
      await reserveStockForOrder(tx, `${order.id}:r${nextRound}`, stockItems, args.actorId);
    }
    await createRoundTickets(tx, order.id, nextRound, now);

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromState: order.status,
        toState: 'IN_KITCHEN',
        actorType: 'STAFF',
        actorId: args.actorId,
        actorName: args.actorName,
        note: `Added round ${nextRound} (${args.items.length} item line(s))`,
      },
    });

    return tx.order.findUniqueOrThrow({ where: { id: order.id }, include: { items: true, tickets: true } });
  });

  await publishRealtime(`store:${updated.storeId}:till`, 'order.updated', {
    orderId: updated.id,
    status: updated.status,
  });
  return updated;
}

/**
 * Cancel an order before completion; releases reserved stock idempotently.
 */
export async function cancelOrder(args: {
  orderId: string;
  reason: string;
  actorId: string;
  actorName: string;
}) {
  const updated = await db.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id: args.orderId } });
    if (['COMPLETED', 'CANCELLED', 'REFUNDED'].includes(order.status)) {
      throw new ConflictError('Cannot cancel a completed or already cancelled order');
    }

    const now = new Date();
    await tx.order.update({
      where: { id: order.id },
      data: { status: 'CANCELLED', cancelledAt: now, cancelReason: args.reason },
    });

    const storeRow = await tx.store.findUnique({
      where: { id: order.storeId },
      select: { brandingJson: true },
    });
    if (parseStoreFeatureConfig(storeRow?.brandingJson).inventoryTrackingEnabled) {
      await releaseStockForOrder(tx, order.id, args.actorId);
    }

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromState: order.status,
        toState: 'CANCELLED',
        actorType: 'STAFF',
        actorId: args.actorId,
        actorName: args.actorName,
        note: `Cancelled: ${args.reason}`,
      },
    });

    return tx.order.findUniqueOrThrow({ where: { id: order.id } });
  });

  await publishRealtime(`store:${updated.storeId}:till`, 'order.cancelled', {
    orderId: updated.id,
    status: 'CANCELLED',
  });
  await notifyOrder('CANCELLED', updated);
  return updated;
}
