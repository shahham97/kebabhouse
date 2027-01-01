'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  ShoppingBag,
  X,
  Plus,
  Minus,
  Trash2,
  MapPin,
  Clock,
  Store,
  Truck,
  ArrowRight,
  Gift,
  Sparkles,
  Check,
  Tag,
} from 'lucide-react';
import { formatAUD } from '@/lib/money';
import {
  resolveEffectiveDeliveryFeeCents,
  type FreeDeliveryConfig,
} from '@/lib/free-delivery';
import {
  allocateDealUnitPrices,
  buildDealBundleId,
} from '@/lib/deal-builder';
import { evaluateSpendRewardProgress } from '@/lib/spend-reward';
import type { PublicSpendReward } from '@/modules/storefront/queries';
import { playAddToCartSound, primeAudioContext } from '@/lib/sound-engine';
import { cn } from '@/lib/utils';
import { shouldTriggerMealUpsellPopup } from '@/modules/meal-upsell/eligibility';
import {
  splitMealUpsellComboPrice,
  type PublicMealUpsellData,
  type PublicMealUpsellOption,
} from '@/modules/meal-upsell/types';
import { FloatingOrderTracker } from './FloatingOrderTracker';
import { MakeItAMealModal, type MakeItAMealAddedItemSummary } from './MakeItAMealModal';

export interface CartModifier {
  optionId: string;
  groupId?: string;
  groupName: string;
  optionName: string;
  priceDeltaCents: number;
}

export interface CartVariantOption {
  id: string;
  name: string;
  priceCents: number;
}

export interface CartItem {
  key: string;
  variantId: string;
  productId: string;
  categoryId?: string;
  hasMealDeal?: boolean;
  productName: string;
  variantName: string;
  imageUrl: string | null;
  basePriceCents: number;
  modifiers: CartModifier[];
  quantity: number;
  minQuantity?: number;
  pricingMode?: 'UNIT' | 'PER_PERSON';
  notes: string;
  availableVariants?: CartVariantOption[];
  dealId?: string;
  dealBundleId?: string;
  dealName?: string;
  dealPriceCents?: number;
  isSpendReward?: boolean;
}

export interface AddDealBundleInput {
  dealId: string;
  dealName: string;
  dealPriceCents: number;
  imageUrl: string | null;
  lines: Array<Omit<CartItem, 'key'>>;
}

export type FulfilmentMode = 'PICKUP' | 'DELIVERY';
export type TimingMode = 'ASAP' | 'SCHEDULED';

export interface VerifiedDeliveryZone {
  id: string;
  name: string;
  feeCents: number;
  minOrderCents: number;
  travelMinutes: number;
}

interface PersistedCart {
  items: CartItem[];
  fulfilment: FulfilmentMode;
  postcode: string;
  deliveryZone: VerifiedDeliveryZone | null;
  timing: TimingMode;
  scheduledFor: string;
}

const STORAGE_KEY = 'sk_cart_v1';

const DEFAULT_CART: PersistedCart = {
  items: [],
  fulfilment: 'PICKUP',
  postcode: '',
  deliveryZone: null,
  timing: 'ASAP',
  scheduledFor: '',
};

function buildItemKey(variantId: string, modifiers: CartModifier[], notes: string): string {
  const modIds = [...modifiers]
    .map((m) => m.optionId)
    .sort()
    .join(',');
  return `${variantId}::${modIds}::${notes.trim().toLowerCase()}`;
}

export function calcCartItemUnitCents(item: Pick<CartItem, 'basePriceCents' | 'modifiers'>): number {
  const modTotal = item.modifiers.reduce((sum, m) => sum + m.priceDeltaCents, 0);
  return Math.max(0, item.basePriceCents + modTotal);
}

export interface FlyOrigin {
  x: number;
  y: number;
}

export interface AddItemOptions {
  origin?: FlyOrigin;
  openDrawerAfterAnimation?: boolean;
  skipMealPopup?: boolean;
}

interface FlyingCartItem {
  id: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  imageUrl: string;
  quantity: number;
}

export interface AppliedPromoBanner {
  code: string;
  label: string;
}

interface CartContextValue {
  items: CartItem[];
  itemCount: number;
  subtotalCents: number;
  qualifyingSubtotalCents: number;
  hasSpendRewardInCart: boolean;
  spendReward: PublicSpendReward | null;
  fulfilment: FulfilmentMode;
  postcode: string;
  deliveryZone: VerifiedDeliveryZone | null;
  timing: TimingMode;
  scheduledFor: string;
  appliedPromo: AppliedPromoBanner | null;
  drawerOpen: boolean;
  fulfilmentModalOpen: boolean;
  hydrated: boolean;
  addItem: (item: Omit<CartItem, 'key'>, options?: AddItemOptions) => void;
  addDealBundle: (bundle: AddDealBundleInput, options?: AddItemOptions) => void;
  removeDealBundle: (dealBundleId: string) => void;
  claimSpendReward: () => void;
  updateQuantity: (key: string, quantity: number) => void;
  updateItemNotes: (key: string, notes: string) => void;
  switchItemVariant: (key: string, nextVariantId: string) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
  setFulfilment: (mode: FulfilmentMode) => void;
  setPostcode: (postcode: string) => void;
  setDeliveryZone: (zone: VerifiedDeliveryZone | null) => void;
  setTiming: (timing: TimingMode) => void;
  setScheduledFor: (iso: string) => void;
  setAppliedPromo: (promo: AppliedPromoBanner | null) => void;
  openDrawer: () => void;
  closeDrawer: () => void;
  openFulfilmentModal: () => void;
  closeFulfilmentModal: () => void;
}

interface CartActionsValue {
  addItem: (item: Omit<CartItem, 'key'>, options?: AddItemOptions) => void;
  addDealBundle: (bundle: AddDealBundleInput, options?: AddItemOptions) => void;
  removeDealBundle: (dealBundleId: string) => void;
  claimSpendReward: () => void;
  openDrawer: () => void;
  closeDrawer: () => void;
  openFulfilmentModal: () => void;
  closeFulfilmentModal: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);
const CartActionsContext = createContext<CartActionsValue | null>(null);

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return ctx;
}

export function useCartActions(): CartActionsValue {
  const ctx = useContext(CartActionsContext);
  if (!ctx) {
    throw new Error('useCartActions must be used within a CartProvider');
  }
  return ctx;
}

export interface CartCouponPromo {
  id: string;
  code: string;
  kind: 'PERCENT' | 'FIXED';
  value: number;
  minSpendCents: number;
}

interface FlightLaunchPayload {
  startX: number;
  startY: number;
  imageUrl: string;
  quantity: number;
}

export function CartProvider({
  children,
  mealUpsellData,
  freeDeliveryConfig,
  spendReward = null,
}: {
  children: React.ReactNode;
  mealUpsellData?: PublicMealUpsellData;
  freeDeliveryConfig?: FreeDeliveryConfig;
  spendReward?: PublicSpendReward | null;
}) {
  const pathname = usePathname();
  const [state, setState] = useState<PersistedCart>(DEFAULT_CART);
  const [appliedPromo, setAppliedPromoState] = useState<AppliedPromoBanner | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [fulfilmentModalOpen, setFulfilmentModalOpen] = useState(false);
  const [mealPopupItem, setMealPopupItem] = useState<MakeItAMealAddedItemSummary | null>(null);
  const [spendRewardPromptOpen, setSpendRewardPromptOpen] = useState(false);

  const launchFlightRef = useRef<((payload: FlightLaunchPayload) => void) | null>(null);
  const drawerTimerRef = useRef<number | null>(null);
  const hasShownMealPopupRef = useRef(false);
  const spendRewardDismissedRef = useRef(false);

  const hideFloatingButton = pathname?.startsWith('/checkout') || pathname?.startsWith('/order');

  const clearPendingDrawerTimer = useCallback(() => {
    if (drawerTimerRef.current !== null) {
      window.clearTimeout(drawerTimerRef.current);
      drawerTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    primeAudioContext();
    return () => {
      clearPendingDrawerTimer();
    };
  }, [clearPendingDrawerTimer]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedCart>;
        setState({
          items: Array.isArray(parsed.items) ? parsed.items : [],
          fulfilment: parsed.fulfilment === 'DELIVERY' ? 'DELIVERY' : 'PICKUP',
          postcode: typeof parsed.postcode === 'string' ? parsed.postcode : '',
          deliveryZone: parsed.deliveryZone ?? null,
          timing: parsed.timing === 'SCHEDULED' ? 'SCHEDULED' : 'ASAP',
          scheduledFor: typeof parsed.scheduledFor === 'string' ? parsed.scheduledFor : '',
        });
      }
      const rawPromo = window.sessionStorage.getItem('sk_applied_promo_v1');
      if (rawPromo) {
        const parsedPromo = JSON.parse(rawPromo) as Partial<AppliedPromoBanner>;
        if (parsedPromo.code && parsedPromo.label) {
          setAppliedPromoState({ code: parsedPromo.code, label: parsedPromo.label });
        }
      }
      if (window.sessionStorage.getItem('sk_meal_upsell_shown_v1') === '1') {
        hasShownMealPopupRef.current = true;
      }
    } catch {
      // Ignore corrupt localStorage
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state, hydrated]);

  const addItem = useCallback(
    (incoming: Omit<CartItem, 'key'>, options?: AddItemOptions) => {
      const key = buildItemKey(incoming.variantId, incoming.modifiers, incoming.notes);
      setState((prev) => {
        const idx = prev.items.findIndex((i) => i.key === key);
        const existing = idx >= 0 ? prev.items[idx] : undefined;
        if (existing) {
          const next = [...prev.items];
          next[idx] = { ...existing, quantity: existing.quantity + incoming.quantity };
          return { ...prev, items: next };
        }
        return { ...prev, items: [...prev.items, { ...incoming, key }] };
      });

      if (typeof window === 'undefined') return;

      // Play catchy theme-matched add-to-cart chime on every item addition
      playAddToCartSound();

      // Trigger "Make It a Meal?" pop-up if eligible and not explicitly skipped
      if (
        !options?.skipMealPopup &&
        mealUpsellData &&
        shouldTriggerMealUpsellPopup({
          config: mealUpsellData.config,
          options: mealUpsellData.options,
          item: {
            productId: incoming.productId,
            categoryId: incoming.categoryId,
            hasMealDeal: incoming.hasMealDeal,
            modifiers: incoming.modifiers,
          },
          hasShownInSession: hasShownMealPopupRef.current,
        })
      ) {
        hasShownMealPopupRef.current = true;
        try {
          window.sessionStorage.setItem('sk_meal_upsell_shown_v1', '1');
        } catch {
          // ignore
        }
        setMealPopupItem({
          productName: incoming.productName,
          variantName: incoming.variantName,
          quantity: incoming.quantity,
        });
      }

      const prefersReducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (hideFloatingButton || prefersReducedMotion) {
        return;
      }

      const startX = options?.origin?.x ?? window.innerWidth * 0.5;
      const startY = options?.origin?.y ?? window.innerHeight * 0.45;
      const imageUrl = incoming.imageUrl || '/images/kebab-wrap.jpg';
      const qty = Math.max(1, incoming.quantity);

      launchFlightRef.current?.({
        startX,
        startY,
        imageUrl,
        quantity: qty,
      });
    },
    [hideFloatingButton, mealUpsellData]
  );

  const handleConfirmMealUpsell = useCallback(
    (selectedOptions: PublicMealUpsellOption[]) => {
      for (const opt of selectedOptions) {
        const { primaryPriceCents, secondaryPriceCents } = splitMealUpsellComboPrice(
          opt.offerPriceCents,
          opt.primaryVariant.regularPriceCents,
          Boolean(opt.secondaryVariant)
        );
        const comboNote = opt.secondaryVariant ? `${opt.label} (Meal Combo)` : opt.label;

        addItem(
          {
            variantId: opt.primaryVariant.id,
            productId: opt.primaryVariant.productId,
            categoryId: opt.primaryVariant.categoryId,
            productName: opt.primaryVariant.productName,
            variantName: opt.badgeText
              ? `${opt.primaryVariant.variantName} (${opt.badgeText})`
              : opt.primaryVariant.variantName,
            imageUrl: opt.primaryVariant.imageUrl,
            basePriceCents: primaryPriceCents,
            modifiers: [],
            quantity: 1,
            notes: comboNote,
          },
          { skipMealPopup: true }
        );

        if (opt.secondaryVariant) {
          addItem(
            {
              variantId: opt.secondaryVariant.id,
              productId: opt.secondaryVariant.productId,
              categoryId: opt.secondaryVariant.categoryId,
              productName: opt.secondaryVariant.productName,
              variantName: opt.badgeText
                ? `${opt.secondaryVariant.variantName} (${opt.badgeText})`
                : opt.secondaryVariant.variantName,
              imageUrl: opt.secondaryVariant.imageUrl,
              basePriceCents: secondaryPriceCents,
              modifiers: [],
              quantity: 1,
              notes: comboNote,
            },
            { skipMealPopup: true }
          );
        }
      }
      setMealPopupItem(null);
    },
    [addItem]
  );

  const updateQuantity = useCallback((key: string, quantity: number) => {
    setState((prev) => {
      const target = prev.items.find((i) => i.key === key);
      const minQty = target?.minQuantity ?? 1;
      if (quantity < minQty) {
        return { ...prev, items: prev.items.filter((i) => i.key !== key) };
      }
      return {
        ...prev,
        items: prev.items.map((i) => (i.key === key ? { ...i, quantity } : i)),
      };
    });
  }, []);

  const updateItemNotes = useCallback((key: string, notes: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((i) => (i.key === key ? { ...i, notes } : i)),
    }));
  }, []);

  const switchItemVariant = useCallback((key: string, nextVariantId: string) => {
    setState((prev) => {
      const target = prev.items.find((i) => i.key === key);
      if (!target || !target.availableVariants) return prev;
      const nextVar = target.availableVariants.find((v) => v.id === nextVariantId);
      if (!nextVar || nextVar.id === target.variantId) return prev;

      const updatedItem: CartItem = {
        ...target,
        variantId: nextVar.id,
        variantName: nextVar.name,
        basePriceCents: nextVar.priceCents,
        key: buildItemKey(nextVar.id, target.modifiers, target.notes),
      };

      const withoutOld = prev.items.filter((i) => i.key !== key);
      const mergeIdx = withoutOld.findIndex((i) => i.key === updatedItem.key);
      if (mergeIdx >= 0) {
        const merged = [...withoutOld];
        const existing = merged[mergeIdx]!;
        merged[mergeIdx] = { ...existing, quantity: existing.quantity + updatedItem.quantity };
        return { ...prev, items: merged };
      }
      const oldIdx = prev.items.findIndex((i) => i.key === key);
      const nextItems = [...withoutOld];
      nextItems.splice(oldIdx, 0, updatedItem);
      return { ...prev, items: nextItems };
    });
  }, []);

  const addDealBundle = useCallback(
    (bundle: AddDealBundleInput, options?: AddItemOptions) => {
      if (bundle.lines.length === 0) return;

      // Expand into individual units to compute deterministic bundle hash and exact-cent allocation
      const unitPrices = bundle.lines.flatMap((l) =>
        Array.from({ length: Math.max(1, l.quantity) }, () => l.basePriceCents)
      );
      const allocatedUnits = allocateDealUnitPrices(bundle.dealPriceCents, unitPrices);
      const variantIds = bundle.lines.flatMap((l) =>
        Array.from({ length: Math.max(1, l.quantity) }, () => l.variantId)
      );
      const dealBundleId = buildDealBundleId(bundle.dealId, variantIds);

      let unitCursor = 0;
      const expandedItems: CartItem[] = [];
      for (const line of bundle.lines) {
        const qty = Math.max(1, line.quantity);
        for (let i = 0; i < qty; i++) {
          const allocatedBase = allocatedUnits[unitCursor] ?? 0;
          unitCursor += 1;
          const unitKey = `${dealBundleId}::${line.variantId}::${allocatedBase}::${line.notes.trim().toLowerCase()}`;
          const existing = expandedItems.find((e) => e.key === unitKey);
          if (existing) {
            existing.quantity += 1;
          } else {
            expandedItems.push({
              ...line,
              key: unitKey,
              basePriceCents: allocatedBase,
              quantity: 1,
              dealId: bundle.dealId,
              dealBundleId,
              dealName: bundle.dealName,
              dealPriceCents: bundle.dealPriceCents,
              availableVariants: undefined,
            });
          }
        }
      }

      setState((prev) => {
        const existingBundle = prev.items.some((i) => i.dealBundleId === dealBundleId);
        if (existingBundle) {
          // Increment existing matching bundle lines cleanly
          const addedByKey = new Map(expandedItems.map((e) => [e.key, e.quantity]));
          return {
            ...prev,
            items: prev.items.map((item) => {
              const inc = addedByKey.get(item.key);
              if (inc) {
                return { ...item, quantity: item.quantity + inc };
              }
              return item;
            }),
          };
        }
        return { ...prev, items: [...prev.items, ...expandedItems] };
      });

      if (typeof window === 'undefined') return;
      playAddToCartSound();

      const prefersReducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (hideFloatingButton || prefersReducedMotion) return;

      launchFlightRef.current?.({
        startX: options?.origin?.x ?? window.innerWidth * 0.5,
        startY: options?.origin?.y ?? window.innerHeight * 0.45,
        imageUrl: bundle.imageUrl || '/images/turkish-pizza.jpg',
        quantity: 1,
      });
    },
    [hideFloatingButton]
  );

  const removeDealBundle = useCallback((dealBundleId: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.dealBundleId !== dealBundleId),
    }));
  }, []);

  const claimSpendReward = useCallback(() => {
    if (!spendReward) return;
    spendRewardDismissedRef.current = false;
    setSpendRewardPromptOpen(false);
    const rewardKey = `spend_reward::${spendReward.rewardVariantId}`;
    setState((prev) => {
      if (prev.items.some((i) => i.isSpendReward)) return prev;
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            key: rewardKey,
            variantId: spendReward.rewardVariantId,
            productId: spendReward.rewardProductId,
            categoryId: spendReward.rewardCategoryId,
            productName: spendReward.rewardProductName,
            variantName: `${spendReward.rewardVariantName} (FREE GIFT)`,
            imageUrl: spendReward.rewardImageUrl,
            basePriceCents: 0,
            modifiers: [],
            quantity: 1,
            notes: `[FREE GIFT] ${spendReward.title}`,
            isSpendReward: true,
          },
        ],
      };
    });
    if (typeof window !== 'undefined') {
      playAddToCartSound();
    }
  }, [spendReward]);

  const removeItem = useCallback((key: string) => {
    setState((prev) => {
      const target = prev.items.find((i) => i.key === key);
      if (target?.isSpendReward) {
        spendRewardDismissedRef.current = true;
      }
      return {
        ...prev,
        items: prev.items.filter((i) => i.key !== key),
      };
    });
  }, []);

  const setAppliedPromo = useCallback((promo: AppliedPromoBanner | null) => {
    setAppliedPromoState(promo);
    if (typeof window === 'undefined') return;
    try {
      if (promo) {
        window.sessionStorage.setItem('sk_applied_promo_v1', JSON.stringify(promo));
      } else {
        window.sessionStorage.removeItem('sk_applied_promo_v1');
      }
    } catch {
      // ignore
    }
  }, []);

  const clearCart = useCallback(() => {
    setState((prev) => ({ ...prev, items: [] }));
    setAppliedPromo(null);
  }, [setAppliedPromo]);

  const setFulfilment = useCallback((fulfilment: FulfilmentMode) => {
    setState((prev) => ({ ...prev, fulfilment }));
  }, []);

  const setPostcode = useCallback((postcode: string) => {
    setState((prev) => ({ ...prev, postcode }));
  }, []);

  const setDeliveryZone = useCallback((deliveryZone: VerifiedDeliveryZone | null) => {
    setState((prev) => ({ ...prev, deliveryZone }));
  }, []);

  const setTiming = useCallback((timing: TimingMode) => {
    setState((prev) => ({ ...prev, timing }));
  }, []);

  const setScheduledFor = useCallback((scheduledFor: string) => {
    setState((prev) => ({ ...prev, scheduledFor }));
  }, []);

  const itemCount = useMemo(
    () => state.items.reduce((sum, item) => sum + item.quantity, 0),
    [state.items]
  );

  const subtotalCents = useMemo(
    () => state.items.reduce((sum, item) => sum + calcCartItemUnitCents(item) * item.quantity, 0),
    [state.items]
  );

  const qualifyingSubtotalCents = useMemo(
    () =>
      state.items
        .filter((item) => !item.isSpendReward)
        .reduce((sum, item) => sum + calcCartItemUnitCents(item) * item.quantity, 0),
    [state.items]
  );

  const hasSpendRewardInCart = useMemo(
    () => state.items.some((item) => item.isSpendReward),
    [state.items]
  );

  // Sync Spend-Threshold Free Reward lifecycle cleanly with cart subtotal
  useEffect(() => {
    if (!hydrated) return;
    if (!spendReward) {
      if (hasSpendRewardInCart) {
        setState((prev) => ({
          ...prev,
          items: prev.items.filter((i) => !i.isSpendReward),
        }));
      }
      return;
    }

    const progress = evaluateSpendRewardProgress(spendReward, qualifyingSubtotalCents);
    if (!progress.active || !progress.qualified) {
      spendRewardDismissedRef.current = false;
      setSpendRewardPromptOpen(false);
      if (hasSpendRewardInCart) {
        setState((prev) => ({
          ...prev,
          items: prev.items.filter((i) => !i.isSpendReward),
        }));
      }
      return;
    }

    // Qualified & reward not in cart yet
    if (!hasSpendRewardInCart && !spendRewardDismissedRef.current) {
      if (spendReward.claimMode === 'AUTO_ADD') {
        claimSpendReward();
      } else {
        setSpendRewardPromptOpen(true);
      }
    }
  }, [hydrated, spendReward, qualifyingSubtotalCents, hasSpendRewardInCart, claimSpendReward]);

  const openDrawer = useCallback(() => {
    clearPendingDrawerTimer();
    setDrawerOpen(true);
  }, [clearPendingDrawerTimer]);

  const closeDrawer = useCallback(() => {
    clearPendingDrawerTimer();
    setDrawerOpen(false);
  }, [clearPendingDrawerTimer]);

  const openFulfilmentModal = useCallback(() => setFulfilmentModalOpen(true), []);
  const closeFulfilmentModal = useCallback(() => setFulfilmentModalOpen(false), []);

  const actionsValue = useMemo<CartActionsValue>(
    () => ({
      addItem,
      addDealBundle,
      removeDealBundle,
      claimSpendReward,
      openDrawer,
      closeDrawer,
      openFulfilmentModal,
      closeFulfilmentModal,
    }),
    [
      addItem,
      addDealBundle,
      removeDealBundle,
      claimSpendReward,
      openDrawer,
      closeDrawer,
      openFulfilmentModal,
      closeFulfilmentModal,
    ]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items: state.items,
      itemCount,
      subtotalCents,
      qualifyingSubtotalCents,
      hasSpendRewardInCart,
      spendReward,
      fulfilment: state.fulfilment,
      postcode: state.postcode,
      deliveryZone: state.deliveryZone,
      timing: state.timing,
      scheduledFor: state.scheduledFor,
      appliedPromo,
      drawerOpen,
      fulfilmentModalOpen,
      hydrated,
      addItem,
      addDealBundle,
      removeDealBundle,
      claimSpendReward,
      updateQuantity,
      updateItemNotes,
      switchItemVariant,
      removeItem,
      clearCart,
      setFulfilment,
      setPostcode,
      setDeliveryZone,
      setTiming,
      setScheduledFor,
      setAppliedPromo,
      openDrawer,
      closeDrawer,
      openFulfilmentModal,
      closeFulfilmentModal,
    }),
    [
      state,
      itemCount,
      subtotalCents,
      qualifyingSubtotalCents,
      hasSpendRewardInCart,
      spendReward,
      drawerOpen,
      fulfilmentModalOpen,
      hydrated,
      addItem,
      addDealBundle,
      removeDealBundle,
      claimSpendReward,
      updateQuantity,
      updateItemNotes,
      switchItemVariant,
      removeItem,
      clearCart,
      setFulfilment,
      setPostcode,
      setDeliveryZone,
      setTiming,
      setScheduledFor,
      appliedPromo,
      setAppliedPromo,
      openDrawer,
      closeDrawer,
      openFulfilmentModal,
      closeFulfilmentModal,
    ]
  );

  return (
    <CartActionsContext.Provider value={actionsValue}>
      <CartContext.Provider value={value}>
      {children}

      {/* Isolated Fly-to-Cart & Bottom-Right Star Kebab Cart Button (zero parent re-renders) */}
      <FloatingCartOverlay
        hydrated={hydrated}
        itemCount={itemCount}
        subtotalCents={subtotalCents}
        hidden={Boolean(hideFloatingButton)}
        launchFlightRef={launchFlightRef}
        onOpenDrawer={() => {
          clearPendingDrawerTimer();
          setDrawerOpen(true);
        }}
      />

      {/* Slide-over Basket Drawer */}
      {drawerOpen && (
        <BasketDrawer
          freeDeliveryConfig={freeDeliveryConfig}
          onClose={() => setDrawerOpen(false)}
          onOpenFulfilment={() => {
            setDrawerOpen(false);
            setFulfilmentModalOpen(true);
          }}
        />
      )}

      {/* Persistent Left-Side Active Order Tracker */}
      <FloatingOrderTracker />

      {/* Fulfilment Modal */}
      {fulfilmentModalOpen && <FulfilmentModal onClose={() => setFulfilmentModalOpen(false)} />}

      {/* Make It a Meal Upsell Pop-up */}
      {mealPopupItem && mealUpsellData && mealUpsellData.options.length > 0 && (
        <MakeItAMealModal
          config={mealUpsellData.config}
          options={mealUpsellData.options}
          addedItem={mealPopupItem}
          onConfirm={handleConfirmMealUpsell}
          onDismiss={() => setMealPopupItem(null)}
        />
      )}

      {/* Spend-Threshold Free Reward Claim Prompt */}
      {spendRewardPromptOpen && spendReward && !hasSpendRewardInCart && (
        <SpendRewardClaimModal
          reward={spendReward}
          onClaim={claimSpendReward}
          onDismiss={() => {
            spendRewardDismissedRef.current = true;
            setSpendRewardPromptOpen(false);
          }}
        />
      )}
    </CartContext.Provider>
    </CartActionsContext.Provider>
  );
}

function FloatingCartOverlay({
  hydrated,
  itemCount,
  subtotalCents,
  hidden,
  launchFlightRef,
  onOpenDrawer,
}: {
  hydrated: boolean;
  itemCount: number;
  subtotalCents: number;
  hidden: boolean;
  launchFlightRef: React.MutableRefObject<((payload: FlightLaunchPayload) => void) | null>;
  onOpenDrawer: () => void;
}) {
  const [flyingItems, setFlyingItems] = useState<FlyingCartItem[]>([]);
  const [catchEffect, setCatchEffect] = useState<{ id: number; quantity: number } | null>(null);
  const cartIconAnchorRef = useRef<HTMLSpanElement | null>(null);
  const nextFlyIdRef = useRef(1);
  const timersRef = useRef<Set<number>>(new Set());

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  useEffect(() => {
    launchFlightRef.current = ({ startX, startY, imageUrl, quantity }) => {
      const flyId = nextFlyIdRef.current++;
      window.requestAnimationFrame(() => {
        const anchorRect = cartIconAnchorRef.current?.getBoundingClientRect();
        const targetX = anchorRect
          ? anchorRect.left + anchorRect.width / 2
          : window.innerWidth - 180;
        const targetY = anchorRect
          ? anchorRect.top + anchorRect.height / 2
          : window.innerHeight - 48;

        setFlyingItems((prev) => [
          ...prev,
          {
            id: flyId,
            startX,
            startY,
            dx: targetX - startX,
            dy: targetY - startY,
            imageUrl,
            quantity,
          },
        ]);

        scheduleTimer(() => {
          setCatchEffect({ id: flyId, quantity });
        }, 520);

        scheduleTimer(() => {
          setFlyingItems((prev) => prev.filter((item) => item.id !== flyId));
        }, 660);

        scheduleTimer(() => {
          setCatchEffect((prev) => (prev?.id === flyId ? null : prev));
        }, 1260);
      });
    };

    const timers = timersRef.current;
    return () => {
      launchFlightRef.current = null;
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    };
  }, [launchFlightRef, scheduleTimer]);

  return (
    <>
      {flyingItems.length > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[60] overflow-hidden"
        >
          {flyingItems.map((fly) => (
            <div
              key={fly.id}
              className="cart-fly-x fixed"
              style={
                {
                  left: `${fly.startX}px`,
                  top: `${fly.startY}px`,
                  '--fly-dx': `${fly.dx}px`,
                } as React.CSSProperties
              }
            >
              <div
                className="cart-fly-y relative h-14 w-14 rounded-2xl border-2 border-cream bg-char shadow-2xl shadow-ember/45 ring-2 ring-saffron"
                style={
                  {
                    '--fly-dy': `${fly.dy}px`,
                  } as React.CSSProperties
                }
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={fly.imageUrl}
                  alt=""
                  className="h-full w-full rounded-[14px] object-cover"
                />
                <span className="absolute -right-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-saffron px-1.5 font-mono text-[11px] font-extrabold text-char shadow ring-2 ring-char tabular-nums">
                  +{fly.quantity}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {hydrated && itemCount > 0 && !hidden && (
        <button
          type="button"
          onClick={onOpenDrawer}
          className={cn(
            'fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 flex items-center gap-2 sm:gap-3 rounded-full bg-ember pl-2.5 pr-4 py-2 sm:pl-3 sm:pr-5 sm:py-2.5 text-cream shadow-2xl shadow-char/35 ring-2 ring-saffron/50 transition hover:bg-ember-dark active:scale-95 cursor-pointer',
            catchEffect && 'cart-catch-pop'
          )}
          aria-label={`Open basket with ${itemCount} items`}
        >
          {catchEffect && (
            <span
              key={`ripple-${catchEffect.id}`}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-saffron bg-saffron/20 cart-ripple-burst"
            />
          )}

          {catchEffect && (
            <span
              key={`plus-${catchEffect.id}`}
              aria-hidden="true"
              className="pointer-events-none absolute -top-3 left-5 rounded-full bg-saffron px-2 py-0.5 font-mono text-xs font-extrabold text-char shadow-md cart-plus-float tabular-nums"
            >
              +{catchEffect.quantity}
            </span>
          )}

          <span
            ref={cartIconAnchorRef}
            className="relative flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full bg-char text-cream ring-1 ring-saffron/40 shadow-inner"
          >
            <ShoppingBag
              key={catchEffect ? `icon-${catchEffect.id}` : 'icon-idle'}
              className={cn('h-4 w-4 sm:h-5 sm:w-5 text-cream', catchEffect && 'kebab-icon-jiggle')}
            />
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-saffron px-1 font-mono text-[11px] font-extrabold text-char shadow tabular-nums">
              {itemCount}
            </span>
          </span>

          <span className="font-display text-base sm:text-lg font-bold tracking-wide uppercase whitespace-nowrap">
            View Order
          </span>
          <span className="border-l border-cream/30 pl-2 sm:pl-3 font-mono text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap">
            {formatAUD(subtotalCents)}
          </span>
        </button>
      )}
    </>
  );
}

function BasketDrawer({
  freeDeliveryConfig,
  onClose,
  onOpenFulfilment,
}: {
  freeDeliveryConfig?: FreeDeliveryConfig;
  onClose: () => void;
  onOpenFulfilment: () => void;
}) {
  const {
    items,
    itemCount,
    subtotalCents,
    qualifyingSubtotalCents,
    hasSpendRewardInCart,
    spendReward,
    fulfilment,
    postcode,
    deliveryZone,
    timing,
    updateQuantity,
    updateItemNotes,
    switchItemVariant,
    removeItem,
    removeDealBundle,
    claimSpendReward,
    clearCart,
  } = useCart();

  const rewardEval = spendReward
    ? evaluateSpendRewardProgress(spendReward, qualifyingSubtotalCents)
    : null;

  // Partition items into atomic deal bundles vs standalone/reward items
  const bundleMap = new Map<string, { dealBundleId: string; dealName: string; imageUrl: string | null; lines: CartItem[]; totalCents: number }>();
  const standaloneItems: CartItem[] = [];
  for (const item of items) {
    if (item.dealBundleId) {
      const existing = bundleMap.get(item.dealBundleId);
      const lineTotal = calcCartItemUnitCents(item) * item.quantity;
      if (existing) {
        existing.lines.push(item);
        existing.totalCents += lineTotal;
      } else {
        bundleMap.set(item.dealBundleId, {
          dealBundleId: item.dealBundleId,
          dealName: item.dealName || 'Combo Deal',
          imageUrl: item.imageUrl,
          lines: [item],
          totalCents: lineTotal,
        });
      }
    } else {
      standaloneItems.push(item);
    }
  }
  const bundleGroups = [...bundleMap.values()];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-char/65">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col bg-cream shadow-2xl border-l border-border-warm">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border-warm bg-char px-5 py-4 text-cream">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-saffron" />
            <h2 className="font-display text-xl font-bold uppercase tracking-wide">
              Your Order ({itemCount})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-cream/70 transition hover:bg-char-soft hover:text-cream cursor-pointer"
            aria-label="Close basket"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Fulfilment Summary Strip */}
        <div className="flex items-center justify-between border-b border-border-warm bg-cream-deep px-5 py-3 text-sm">
          <div className="flex items-center gap-2 text-char">
            {fulfilment === 'DELIVERY' ? (
              <Truck className="h-4 w-4 text-ember" />
            ) : (
              <Store className="h-4 w-4 text-ember" />
            )}
            <span className="font-semibold">
              {fulfilment === 'DELIVERY'
                ? postcode
                  ? `Delivery · ${postcode}`
                  : 'Delivery'
                : 'Pickup · Gungahlin'}
            </span>
            <span className="text-smoke">· {timing === 'ASAP' ? 'ASAP' : 'Scheduled'}</span>
          </div>
          <button
            type="button"
            onClick={onOpenFulfilment}
            className="text-xs font-semibold text-ember hover:text-ember-dark underline underline-offset-2 cursor-pointer"
          >
            Change
          </button>
        </div>

        {/* Items List */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-cream-deep text-smoke">
                <ShoppingBag className="h-8 w-8" />
              </div>
              <p className="font-display text-xl font-bold uppercase text-char">Your basket is empty</p>
              <p className="mt-1 text-sm text-smoke">
                Fresh kebabs, loaded HSPs &amp; stone-baked pide are waiting.
              </p>
              <Link
                href="/menu"
                onClick={onClose}
                className="mt-5 inline-flex items-center gap-2 rounded-full bg-ember px-5 py-2.5 text-sm font-semibold text-cream hover:bg-ember-dark transition"
              >
                Browse Menu
              </Link>
            </div>
          ) : (
            <>
              {/* Spend Reward Qualified 1-Tap Claim Banner */}
              {rewardEval?.active && rewardEval.qualified && spendReward && !hasSpendRewardInCart && (
                <div className="rounded-2xl border-2 border-herb/40 bg-herb/10 p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Gift className="h-5 w-5 shrink-0 text-herb" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold uppercase tracking-wide text-herb">
                        Free Gift Unlocked!
                      </p>
                      <p className="text-xs text-char truncate">
                        Claim FREE {spendReward.rewardProductName}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={claimSpendReward}
                    className="shrink-0 rounded-full bg-herb px-3 py-1.5 text-xs font-bold text-cream hover:opacity-90 transition cursor-pointer"
                  >
                    Claim
                  </button>
                </div>
              )}

              {/* Grouped Deal Bundle Cards (atomic removal so customers can't split a combo) */}
              {bundleGroups.map((bundle) => (
                <div
                  key={bundle.dealBundleId}
                  data-testid="cart-deal-bundle-card"
                  className="rounded-2xl border-2 border-saffron/60 bg-white p-3.5 shadow-xs space-y-2.5"
                >
                  <div className="flex gap-3">
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-char">
                      <Image
                        src={bundle.imageUrl || '/images/turkish-pizza.jpg'}
                        alt={bundle.dealName}
                        fill
                        className="object-cover"
                        sizes="56px"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="inline-flex items-center gap-1 rounded-full bg-saffron/25 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-char">
                            <Tag className="h-2.5 w-2.5 text-ember" /> Combo Deal
                          </span>
                          <h3 className="mt-0.5 font-display text-lg font-extrabold uppercase tracking-wide text-char leading-tight">
                            {bundle.dealName}
                          </h3>
                        </div>
                        <span className="shrink-0 font-mono text-sm font-bold text-ember tabular-nums">
                          {formatAUD(bundle.totalCents)}
                        </span>
                      </div>
                      <ul className="mt-2 space-y-0.5 border-t border-border-warm/60 pt-2 text-xs text-char/85">
                        {bundle.lines.map((line) => (
                          <li key={line.key} className="truncate">
                            • {line.quantity}× {line.productName}
                            {line.notes ? ` (${line.notes})` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div className="flex items-center justify-end border-t border-border-warm/60 pt-2">
                    <button
                      type="button"
                      onClick={() => removeDealBundle(bundle.dealBundleId)}
                      className="inline-flex items-center gap-1 text-xs text-smoke hover:text-chilli transition cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove deal
                    </button>
                  </div>
                </div>
              ))}

              {/* Standalone & Free Gift Items */}
              {standaloneItems.map((item) => {
                const unitCents = calcCartItemUnitCents(item);
                const lineTotal = unitCents * item.quantity;
                const isGift = Boolean(item.isSpendReward);
                return (
                  <div
                    key={item.key}
                    data-testid={isGift ? 'cart-spend-reward-item' : undefined}
                    className={cn(
                      'rounded-2xl border p-3.5 shadow-xs',
                      isGift
                        ? 'border-herb/45 bg-herb/5'
                        : 'border-border-warm bg-white/80'
                    )}
                  >
                    <div className="flex gap-3">
                      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-cream-deep">
                        <Image
                          src={item.imageUrl || '/images/kebab-wrap.jpg'}
                          alt={item.productName}
                          fill
                          className="object-cover"
                          sizes="64px"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            {isGift && (
                              <span className="mb-0.5 inline-flex items-center gap-1 rounded-full bg-herb px-2 py-0.5 text-[10px] font-extrabold uppercase text-cream">
                                <Gift className="h-2.5 w-2.5" /> Free Gift
                              </span>
                            )}
                            <h3 className="font-semibold text-char leading-tight">
                              {item.productName}
                            </h3>
                            <p className="text-xs text-smoke">{item.variantName}</p>
                          </div>
                          <span className={cn('font-mono text-sm font-bold tabular-nums', isGift ? 'text-herb' : 'text-char')}>
                            {isGift ? 'FREE' : formatAUD(lineTotal)}
                          </span>
                        </div>

                        {item.modifiers.length > 0 && (
                          <ul className="mt-1.5 space-y-0.5 text-xs text-smoke">
                            {item.modifiers.map((m, modIdx) => (
                              <li key={`${m.optionId}-${modIdx}`} className="flex justify-between gap-2">
                                <span className="truncate">
                                  + {m.optionName}
                                </span>
                                {m.priceDeltaCents > 0 && (
                                  <span className="font-mono tabular-nums">
                                    +{formatAUD(m.priceDeltaCents)}
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    {/* Switch Variant in Order Drawer (auto-recalculates bill) */}
                    {!isGift && item.availableVariants && item.availableVariants.length > 1 && (
                      <div className="mt-2.5">
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-smoke mb-1">
                          Variant / Size
                        </label>
                        <select
                          aria-label={`Change variant for ${item.productName}`}
                          value={item.variantId}
                          onChange={(e) => switchItemVariant(item.key, e.target.value)}
                          className="w-full rounded-lg border border-border-warm bg-cream/60 px-2.5 py-1.5 text-xs font-semibold text-char focus:border-ember focus:outline-none"
                        >
                          {item.availableVariants.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.name} — {formatAUD(v.priceCents)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* Item notes */}
                    {!isGift && (
                      <div className="mt-2.5">
                        <input
                          type="text"
                          value={item.notes}
                          onChange={(e) => updateItemNotes(item.key, e.target.value)}
                          placeholder="Add kitchen note (e.g. extra crispy, no onion)..."
                          className="w-full rounded-lg border border-border-warm bg-cream/60 px-2.5 py-1.5 text-xs text-char placeholder:text-smoke/70 focus:border-ember focus:outline-none"
                        />
                      </div>
                    )}

                    {/* Qty Controls */}
                    <div className="mt-3 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => removeItem(item.key)}
                        className="inline-flex items-center gap-1 text-xs text-smoke hover:text-chilli transition cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>

                      {isGift ? (
                        <span className="rounded-full bg-herb/15 px-2.5 py-0.5 text-[11px] font-bold text-herb">
                          Qty: 1 (Free)
                        </span>
                      ) : (
                        <div className="flex items-center gap-2 rounded-full border border-border-warm bg-cream px-1.5 py-1">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.key, item.quantity - 1)}
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-char hover:bg-cream-deep transition cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-6 text-center font-mono text-sm font-bold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.key, item.quantity + 1)}
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-ember text-cream hover:bg-ember-dark transition cursor-pointer"
                            aria-label="Increase quantity"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={clearCart}
                className="text-xs font-medium text-smoke hover:text-chilli underline underline-offset-2 cursor-pointer"
              >
                Clear basket
              </button>
            </>
          )}
        </div>

        {/* Footer Totals + Checkout CTA */}
        {items.length > 0 && (
          <div className="border-t border-border-warm bg-white px-5 py-4 space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-smoke">
                <span>Subtotal (incl. GST)</span>
                <span className="font-mono font-semibold text-char tabular-nums">
                  {formatAUD(subtotalCents)}
                </span>
              </div>
              {fulfilment === 'DELIVERY' && deliveryZone && (() => {
                const effFee = resolveEffectiveDeliveryFeeCents(
                  deliveryZone.feeCents,
                  subtotalCents,
                  freeDeliveryConfig
                );
                const isFree = effFee === 0 && deliveryZone.feeCents > 0;
                return (
                  <div className="flex justify-between text-smoke">
                    <span>Delivery ({deliveryZone.name})</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {isFree ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="line-through text-smoke/70">
                            {formatAUD(deliveryZone.feeCents)}
                          </span>
                          <span className="font-extrabold text-herb">FREE</span>
                        </span>
                      ) : (
                        <span className="text-char">{formatAUD(effFee)}</span>
                      )}
                    </span>
                  </div>
                );
              })()}
            </div>

            <Link
              href="/checkout"
              onClick={onClose}
              className="flex w-full items-center justify-between rounded-xl bg-ember px-5 py-3.5 text-cream font-semibold shadow-lg shadow-ember/20 transition hover:bg-ember-dark"
            >
              <span className="font-display text-lg uppercase tracking-wide">Proceed to Checkout</span>
              <span className="flex items-center gap-1.5 font-mono text-sm font-bold tabular-nums">
                {formatAUD(
                  subtotalCents +
                    (fulfilment === 'DELIVERY' && deliveryZone
                      ? resolveEffectiveDeliveryFeeCents(
                          deliveryZone.feeCents,
                          subtotalCents,
                          freeDeliveryConfig
                        )
                      : 0)
                )}
                <ArrowRight className="h-4 w-4" />
              </span>
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}

function FulfilmentModal({ onClose }: { onClose: () => void }) {
  const {
    fulfilment,
    timing,
    scheduledFor,
    setFulfilment,
    setTiming,
    setScheduledFor,
  } = useCart();

  const [localMode, setLocalMode] = useState<FulfilmentMode>(fulfilment);
  const [localTiming, setLocalTiming] = useState<TimingMode>(timing);
  const [localScheduled, setLocalScheduled] = useState(scheduledFor);

  function handleSave() {
    setFulfilment(localMode);
    setTiming(localTiming);
    setScheduledFor(localTiming === 'SCHEDULED' ? localScheduled : '');
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-char/70 p-3 sm:p-4">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl border border-border-warm bg-cream shadow-2xl">
        <div className="flex items-center justify-between gap-2 bg-char px-4 sm:px-6 py-4 text-cream">
          <h2 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-wide leading-tight">
            How Would You Like Your Order?
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close fulfilment options"
            className="shrink-0 rounded-full p-1.5 text-cream/70 hover:bg-char-soft hover:text-cream cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5">
          {/* Pickup / Delivery Toggle */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-cream-deep p-1.5">
            <button
              type="button"
              onClick={() => setLocalMode('PICKUP')}
              className={cn(
                'flex min-w-0 min-h-[44px] items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-2.5 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer',
                localMode === 'PICKUP'
                  ? 'bg-char text-cream shadow-sm'
                  : 'text-smoke hover:text-char'
              )}
            >
              <Store className="h-4 w-4 shrink-0 text-saffron" />
              <span className="text-center leading-tight">Pickup</span>
            </button>
            <button
              type="button"
              onClick={() => setLocalMode('DELIVERY')}
              className={cn(
                'flex min-w-0 min-h-[44px] items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-2.5 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer',
                localMode === 'DELIVERY'
                  ? 'bg-char text-cream shadow-sm'
                  : 'text-smoke hover:text-char'
              )}
            >
              <Truck className="h-4 w-4 shrink-0 text-saffron" />
              <span className="text-center leading-tight">Delivery</span>
            </button>
          </div>

          {localMode === 'PICKUP' ? (
            <div className="rounded-2xl border border-border-warm bg-white/80 p-3.5 sm:p-4 text-sm">
              <p className="font-semibold text-char flex items-start gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-ember mt-0.5" />
                <span>Star Kebab House — Shop 9, 33 Hibberson Street, Gungahlin ACT 2912</span>
              </p>
              <p className="mt-1.5 text-xs text-smoke">
                Ready in ~15–20 mins for ASAP pickup. No delivery fee.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-border-warm bg-white/80 p-3.5 sm:p-4 text-sm">
              <p className="font-semibold text-char flex items-start gap-2">
                <Truck className="h-4 w-4 shrink-0 text-ember mt-0.5" />
                <span>Local Delivery — Gungahlin &amp; North Canberra</span>
              </p>
              <p className="mt-1.5 text-xs text-smoke">
                Choose your allowed delivery postcode and street address at checkout.
              </p>
            </div>
          )}

          {/* Timing Toggle */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-smoke">
              When Do You Want It?
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLocalTiming('ASAP')}
                className={cn(
                  'flex min-w-0 min-h-[44px] items-center justify-center gap-1.5 sm:gap-2 rounded-xl border px-2.5 py-2.5 text-xs sm:text-sm font-semibold transition cursor-pointer',
                  localTiming === 'ASAP'
                    ? 'border-ember bg-ember/10 text-ember'
                    : 'border-border-warm bg-white text-smoke hover:text-char'
                )}
              >
                <Clock className="h-4 w-4 shrink-0" />
                <span className="text-center leading-tight">ASAP</span>
              </button>
              <button
                type="button"
                onClick={() => setLocalTiming('SCHEDULED')}
                className={cn(
                  'flex min-w-0 min-h-[44px] items-center justify-center gap-1.5 sm:gap-2 rounded-xl border px-2.5 py-2.5 text-xs sm:text-sm font-semibold transition cursor-pointer',
                  localTiming === 'SCHEDULED'
                    ? 'border-ember bg-ember/10 text-ember'
                    : 'border-border-warm bg-white text-smoke hover:text-char'
                )}
              >
                <Clock className="h-4 w-4 shrink-0" />
                <span className="text-center leading-tight">Schedule Later</span>
              </button>
            </div>
            {localTiming === 'SCHEDULED' && (
              <input
                type="datetime-local"
                value={localScheduled}
                onChange={(e) => setLocalScheduled(e.target.value)}
                className="w-full rounded-xl border border-border-warm bg-white px-3.5 py-2.5 text-sm text-char focus:border-ember focus:outline-none"
              />
            )}
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="w-full rounded-xl bg-ember py-3.5 font-display text-lg font-bold uppercase tracking-wide text-cream shadow-md transition hover:bg-ember-dark cursor-pointer"
          >
            Save &amp; Continue
          </button>
        </div>
      </div>
    </div>
  );
}

function SpendRewardClaimModal({
  reward,
  onClaim,
  onDismiss,
}: {
  reward: PublicSpendReward;
  onClaim: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="spend-reward-modal-title"
      data-testid="spend-reward-claim-modal"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-char/75 p-4 backdrop-blur-[2px]"
    >
      <div className="fixed inset-0" onClick={onDismiss} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-3xl border-2 border-herb/50 bg-cream shadow-2xl">
        <div className="relative bg-char px-5 pt-5 pb-4 text-cream">
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close free gift prompt"
            className="absolute right-3.5 top-3.5 rounded-full bg-char-soft p-1.5 text-cream/75 hover:bg-ember hover:text-cream transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-herb px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-cream">
            <Sparkles className="h-3.5 w-3.5" /> Free Gift Unlocked!
          </span>
          <h2
            id="spend-reward-modal-title"
            className="mt-2 font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-cream leading-tight"
          >
            {reward.title}
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-cream/80">{reward.subtitle}</p>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center gap-3 rounded-2xl border border-herb/40 bg-herb/10 p-3.5">
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-char">
              <Image
                src={reward.rewardImageUrl || '/images/turkish-pizza.jpg'}
                alt={reward.rewardProductName}
                fill
                className="object-cover"
                sizes="56px"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-lg font-extrabold uppercase text-char leading-tight">
                {reward.rewardProductName}
              </p>
              <p className="text-xs text-smoke">
                Worth{' '}
                <span className="line-through font-mono">
                  {formatAUD(reward.rewardRegularPriceCents)}
                </span>{' '}
                · <strong className="text-herb">FREE today!</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="spend-reward-claim-btn"
            onClick={onClaim}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-herb py-3.5 font-display text-lg font-extrabold uppercase tracking-wide text-cream shadow-md hover:opacity-95 transition cursor-pointer"
          >
            <Check className="h-5 w-5 stroke-[3]" />
            Claim My Free {reward.rewardProductName}
          </button>

          <button
            type="button"
            onClick={onDismiss}
            className="w-full rounded-xl border border-border-warm bg-white py-2.5 text-xs font-bold uppercase tracking-wider text-smoke hover:text-char transition cursor-pointer"
          >
            No Thanks
          </button>
        </div>
      </div>
    </div>
  );
}
