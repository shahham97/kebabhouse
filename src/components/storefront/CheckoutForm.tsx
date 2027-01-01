'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import {
  Store,
  Truck,
  Clock,
  CreditCard,
  Tag,
  CheckCircle2,
  AlertCircle,
  ShoppingBag,
  Lock,
  Loader2,
  X,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Plus,
  Minus,
  Trash2,
  Award,
  Gift,
} from 'lucide-react';
import { applyBps, calcInclusiveGst, formatAUD } from '@/lib/money';
import { evaluateSpendRewardProgress } from '@/lib/spend-reward';
import { playOrderPlacedSound, primeAudioContext } from '@/lib/sound-engine';
import { checkoutValidationSchema } from '@/modules/auth/schemas';
import { cn } from '@/lib/utils';
import {
  lookupLoyaltyByEmailAction,
  placeWebOrderAction,
  validateCouponAction,
} from '@/modules/storefront/actions';
import { calcCartItemUnitCents, useCart } from './CartProvider';
import { setActiveSessionOrder } from './FloatingOrderTracker';
import {
  DEFAULT_ONLINE_ORDERING_CONTROL,
  DELIVERY_HOURS_LABEL,
  DELIVERY_HOURS_MESSAGE,
  isWithinDeliveryWindow,
  resolveOnlineOrderingState,
  validateWebOrderAgainstOrderingState,
  type OnlineOrderingControlConfig,
} from '@/lib/online-ordering';
import {
  resolveEffectiveDeliveryFeeCents,
  type FreeDeliveryConfig,
} from '@/lib/free-delivery';
import {
  DEFAULT_TZ,
  formatDateTimeLocalInTz,
  formatStoreDateTime,
  parseScheduledDateTimeInput,
} from '@/lib/time';
import {
  getActiveRuntimeAutoPromo,
  type CheckoutPromoPopupConfig,
} from '@/lib/store-config';
import type { CheckoutUpsellOfferDto } from '@/modules/storefront/queries';
import type { InitializedStripePayment } from './StripePaymentPanel';

const StripeExpressWalletBar = dynamic(
  () => import('./StripePaymentPanel').then((m) => m.StripeExpressWalletBar),
  { ssr: false }
);

const StripeMethodPaymentPanel = dynamic(
  () => import('./StripePaymentPanel').then((m) => m.StripeMethodPaymentPanel),
  { ssr: false }
);

const CheckoutPromoModal = dynamic(
  () => import('./CheckoutPromoModal').then((m) => m.CheckoutPromoModal),
  { ssr: false }
);

type CheckoutStep = 'DETAILS' | 'PAYMENT';
type PaymentMethodChoice = 'CARD' | 'AFTERPAY' | 'WALLET';

export interface DeliveryZoneOption {
  id: string;
  name: string;
  postcodes: string;
  feeCents: number;
  minOrderCents: number;
  travelMinutes: number;
}

interface VerifiedAddressSuggestion {
  displayAddress: string;
  streetAddress: string;
  suburb: string;
  postcode: string;
  state: string;
}

interface LoyaltyLookupState {
  subscribed: boolean;
  pointsBalance: number;
  tier: string;
  pointsPerDollar: number;
  redeemPointsBlock: number;
  redeemValueCents: number;
  canRedeem: boolean;
  maxRedeemBlocks: number;
}

interface CheckoutFormProps {
  store: {
    name: string;
    address: string;
    phone?: string;
    timezone?: string;
    gstRatePct: number;
    gstRegistered: boolean;
    cardSurchargeBps: number;
    onlinePaused: boolean;
    pauseMessage: string | null;
    pauseResumeAt?: string | null;
  };
  onlineOrderingControl?: OnlineOrderingControlConfig;
  serverNowIso?: string;
  initialCouponCode?: string;
  hasLiveStripe: boolean;
  stripePublishableKey?: string;
  checkoutPromoPopup?: CheckoutPromoPopupConfig;
  upsellOffers?: CheckoutUpsellOfferDto[];
  showGstNote?: boolean;
  freeDeliveryConfig?: FreeDeliveryConfig;
  deliveryZones?: DeliveryZoneOption[];
}

const PAYMENT_METHOD_LABELS: Record<PaymentMethodChoice, string> = {
  CARD: 'Credit / Debit Card',
  AFTERPAY: 'Afterpay',
  WALLET: 'Google Pay / Apple Pay',
};

export function CheckoutForm({
  store,
  onlineOrderingControl,
  serverNowIso,
  initialCouponCode = '',
  hasLiveStripe,
  stripePublishableKey = '',
  checkoutPromoPopup,
  upsellOffers = [],
  showGstNote = true,
  freeDeliveryConfig,
  deliveryZones = [],
}: CheckoutFormProps) {
  const router = useRouter();
  const {
    items,
    subtotalCents,
    qualifyingSubtotalCents,
    hasSpendRewardInCart,
    spendReward,
    fulfilment,
    postcode,
    deliveryZone,
    timing,
    scheduledFor,
    hydrated,
    addItem,
    updateQuantity,
    removeItem,
    removeDealBundle,
    claimSpendReward,
    setFulfilment,
    setPostcode,
    setDeliveryZone,
    setTiming,
    setScheduledFor,
    setAppliedPromo,
    switchItemVariant,
    clearCart,
  } = useCart();

  const spendRewardEval = spendReward
    ? evaluateSpendRewardProgress(spendReward, qualifyingSubtotalCents)
    : null;

  // Modular step state: Module 1 (Details + Order Review) -> Module 2 (Secure Payment)
  const [checkoutStep, setCheckoutStep] = useState<CheckoutStep>('DETAILS');
  const checkoutTopRef = useRef<HTMLDivElement | null>(null);

  // Contact & delivery fields
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliverySuburb, setDeliverySuburb] = useState('');
  const [orderNotes, setOrderNotes] = useState('');

  // Allowed postcodes derived exclusively from admin-configured active delivery zones
  const allowedPostcodeOptions = useMemo(() => {
    const map = new Map<
      string,
      {
        postcode: string;
        zone: {
          id: string;
          name: string;
          feeCents: number;
          minOrderCents: number;
          travelMinutes: number;
        };
      }
    >();
    for (const z of deliveryZones) {
      for (const raw of z.postcodes.split(',')) {
        const pc = raw.trim();
        if (!pc || map.has(pc)) continue;
        map.set(pc, {
          postcode: pc,
          zone: {
            id: z.id,
            name: z.name,
            feeCents: z.feeCents,
            minOrderCents: z.minOrderCents,
            travelMinutes: z.travelMinutes,
          },
        });
      }
    }
    return [...map.values()].sort((a, b) => a.postcode.localeCompare(b.postcode));
  }, [deliveryZones]);

  // Postcode & runtime Australian address verification state
  const [postcodeInput, setPostcodeInput] = useState(postcode);
  const [addressStatus, setAddressStatus] = useState<'idle' | 'checking' | 'verified' | 'unverified'>('idle');
  const [addressMessage, setAddressMessage] = useState<string | null>(null);

  // Runtime Star Rewards loyalty lookup & redemption state
  const [loyaltyChecking, setLoyaltyChecking] = useState(false);
  const [loyaltyInfo, setLoyaltyInfo] = useState<LoyaltyLookupState | null>(null);
  const [redeemBlocks, setRedeemBlocks] = useState(0);

  // Field-level inline validation errors
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Coupon state
  const [couponInput, setCouponInput] = useState(initialCouponCode);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    label: string;
    discountCents: number;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  // Payment method state (default: CARD; once a method is locked, other methods are inaccessible until changed)
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodChoice>('CARD');
  const [methodLocked, setMethodLocked] = useState(false);

  // Submission & error state
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [promoModalDismissed, setPromoModalDismissed] = useState(false);

  function generateIdempotencyKey() {
    return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `sk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }

  // Stable idempotency key per checkout attempt; rotated whenever details or payment method change
  const idempotencyKeyRef = useRef<string>('');
  useEffect(() => {
    primeAudioContext();
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = generateIdempotencyKey();
    }
  }, []);

  // Sync postcode dropdown with allowed postcodes once hydrated
  useEffect(() => {
    if (!hydrated) return;
    if (postcode) {
      const matched = allowedPostcodeOptions.find((o) => o.postcode === postcode);
      if (matched) {
        setPostcodeInput(matched.postcode);
        if (!deliveryZone || deliveryZone.id !== matched.zone.id) {
          setDeliveryZone(matched.zone);
        }
      }
    }
  }, [hydrated, postcode, allowedPostcodeOptions, deliveryZone, setDeliveryZone]);

  // Runtime Australian address verification (debounced 550ms) when street + allowed postcode are entered
  useEffect(() => {
    if (fulfilment !== 'DELIVERY') {
      setAddressStatus('idle');
      setAddressMessage(null);
      return;
    }
    const street = deliveryAddress.trim();
    const pc = postcodeInput.trim();
    if (!pc || street.length < 4) {
      setAddressStatus('idle');
      setAddressMessage(null);
      setDeliverySuburb('');
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setAddressStatus('checking');
      setAddressMessage(null);
      try {
        const res = await fetch('/api/address/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            streetAddress: street,
            postcode: pc,
          }),
          signal: controller.signal,
        });
        const data = (await res.json()) as {
          verified: boolean;
          suggestions: VerifiedAddressSuggestion[];
          message: string;
        };
        if (controller.signal.aborted) return;
        setAddressMessage(data.message || null);
        if (data.verified) {
          setAddressStatus('verified');
          const first = data.suggestions?.[0];
          if (first?.suburb) {
            setDeliverySuburb(first.suburb);
          }
          setFieldErrors((prev) => {
            if (!prev.deliveryAddress) return prev;
            const next = { ...prev };
            delete next.deliveryAddress;
            return next;
          });
        } else {
          setAddressStatus('unverified');
          setDeliverySuburb('');
        }
      } catch {
        if (!controller.signal.aborted) {
          setAddressStatus('idle');
        }
      }
    }, 550);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [fulfilment, deliveryAddress, postcodeInput]);

  // Runtime Star Rewards subscriber & points lookup as soon as a valid email is entered
  useEffect(() => {
    const clean = customerEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) {
      setLoyaltyInfo(null);
      setRedeemBlocks(0);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoyaltyChecking(true);
      try {
        const res = await lookupLoyaltyByEmailAction({ email: clean });
        if (cancelled) return;
        if (res.ok && res.data.subscribed) {
          setLoyaltyInfo(res.data);
          setRedeemBlocks((prev) => Math.min(prev, res.data.maxRedeemBlocks));
        } else {
          setLoyaltyInfo(null);
          setRedeemBlocks(0);
        }
      } finally {
        if (!cancelled) setLoyaltyChecking(false);
      }
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [customerEmail]);

  function handleSelectPostcode(nextPostcode: string) {
    setPostcodeInput(nextPostcode);
    setAddressStatus('idle');
    setAddressMessage(null);
    setDeliverySuburb('');
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.postcode;
      return next;
    });
    const matched = allowedPostcodeOptions.find((o) => o.postcode === nextPostcode);
    if (matched) {
      setPostcode(matched.postcode);
      setDeliveryZone(matched.zone);
    } else {
      setPostcode('');
      setDeliveryZone(null);
    }
  }

  // Auto-apply initial coupon from URL query (?coupon=CODE) once cart is hydrated
  const autoAppliedRef = useRef(false);
  useEffect(() => {
    if (hydrated && initialCouponCode && subtotalCents > 0 && !autoAppliedRef.current) {
      autoAppliedRef.current = true;
      void handleApplyCoupon(initialCouponCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, initialCouponCode, subtotalCents]);

  // Dynamic online ordering clock (seeded from SSR timestamp to avoid hydration mismatch)
  const storeTz = store.timezone || DEFAULT_TZ;
  const [clockTickMs, setClockTickMs] = useState<number>(() =>
    serverNowIso ? new Date(serverNowIso).getTime() : 0
  );
  const orderingState = useMemo(
    () =>
      resolveOnlineOrderingState(
        onlineOrderingControl ?? DEFAULT_ONLINE_ORDERING_CONTROL,
        {
          onlinePaused: store.onlinePaused,
          pauseMessage: store.pauseMessage,
          pauseResumeAt: store.pauseResumeAt ?? null,
        },
        new Date(clockTickMs || (serverNowIso ? new Date(serverNowIso).getTime() : Date.now()))
      ),
    [
      onlineOrderingControl,
      store.onlinePaused,
      store.pauseMessage,
      store.pauseResumeAt,
      clockTickMs,
      serverNowIso,
    ]
  );

  // Schedule exact live transition wakeup when any rule/limit auto-resumes
  useEffect(() => {
    const syncClock = () => setClockTickMs(Date.now());
    let transitionTimer: number | undefined;

    if (orderingState.nextTransitionAt) {
      const targetMs = new Date(orderingState.nextTransitionAt).getTime();
      const delayMs = targetMs - Date.now() + 250;
      if (delayMs > 0 && delayMs <= 2_147_000_000) {
        transitionTimer = window.setTimeout(syncClock, delayMs);
      } else if (delayMs <= 0) {
        transitionTimer = window.setTimeout(syncClock, 50);
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncClock();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      if (transitionTimer !== undefined) window.clearTimeout(transitionTimer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [orderingState.nextTransitionAt]);

  // If online ASAP is paused (or Pre-Order is disabled), auto-switch to the available timing
  useEffect(() => {
    if (orderingState.allOnlineDisabled) return;
    if (orderingState.asapDisabled && !orderingState.preOrderDisabled && timing === 'ASAP') {
      setTiming('SCHEDULED');
    } else if (
      orderingState.preOrderDisabled &&
      !orderingState.asapDisabled &&
      timing === 'SCHEDULED'
    ) {
      setTiming('ASAP');
    }
  }, [orderingState.allOnlineDisabled, orderingState.asapDisabled, orderingState.preOrderDisabled, timing, setTiming]);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const deliveryWindowOpen = isWithinDeliveryWindow(new Date(nowMs), storeTz);
  const deliveryUnavailable = orderingState.deliveryDisabled || !deliveryWindowOpen;

  // If selected fulfilment is disabled, auto-switch to the available fulfilment
  useEffect(() => {
    if (orderingState.allOnlineDisabled) return;
    if (deliveryUnavailable && !orderingState.pickupDisabled && fulfilment === 'DELIVERY') {
      setFulfilment('PICKUP');
    } else if (
      orderingState.pickupDisabled &&
      !deliveryUnavailable &&
      fulfilment === 'PICKUP'
    ) {
      setFulfilment('DELIVERY');
    }
  }, [orderingState.allOnlineDisabled, deliveryUnavailable, orderingState.pickupDisabled, fulfilment, setFulfilment]);

  async function handleApplyCoupon(overrideCode?: string) {
    const code = (overrideCode ?? couponInput).trim();
    if (!code) return;
    if (overrideCode) setCouponInput(code.toUpperCase());
    setApplyingCoupon(true);
    setCouponError(null);
    const res = await validateCouponAction({ code, subtotalCents });
    setApplyingCoupon(false);
    if (!res.ok) {
      setCouponError(res.error.message);
      setAppliedCoupon(null);
      return;
    }
    setAppliedCoupon({
      code: res.data.code,
      label: res.data.label,
      discountCents: res.data.discountCents,
    });
    setAppliedPromo({
      code: res.data.code,
      label: res.data.label,
    });
  }

  const baseDeliveryFeeCents = fulfilment === 'DELIVERY' && deliveryZone ? deliveryZone.feeCents : 0;
  const deliveryFeeCents =
    fulfilment === 'DELIVERY' && deliveryZone
      ? resolveEffectiveDeliveryFeeCents(baseDeliveryFeeCents, subtotalCents, freeDeliveryConfig)
      : 0;
  const freeDeliveryUnlocked =
    fulfilment === 'DELIVERY' && Boolean(deliveryZone) && deliveryFeeCents === 0 && baseDeliveryFeeCents > 0;
  const couponDiscountCents = appliedCoupon ? Math.min(subtotalCents, appliedCoupon.discountCents) : 0;
  const runtimeAutoPromo = checkoutPromoPopup
    ? getActiveRuntimeAutoPromo(checkoutPromoPopup)
    : null;
  const autoPromoDiscountCents =
    runtimeAutoPromo && subtotalCents >= runtimeAutoPromo.minSpendCents
      ? runtimeAutoPromo.kind === 'PERCENT'
        ? Math.round((subtotalCents * runtimeAutoPromo.value) / 100)
        : runtimeAutoPromo.value
      : 0;
  const redeemLoyaltyPoints =
    loyaltyInfo && redeemBlocks > 0 ? redeemBlocks * loyaltyInfo.redeemPointsBlock : 0;
  const loyaltyDiscountCents =
    loyaltyInfo && redeemBlocks > 0
      ? Math.min(
          Math.max(0, subtotalCents - couponDiscountCents - autoPromoDiscountCents),
          redeemBlocks * loyaltyInfo.redeemValueCents
        )
      : 0;
  const discountCents = Math.min(
    subtotalCents,
    couponDiscountCents + autoPromoDiscountCents + loyaltyDiscountCents
  );
  const preSurcharge = Math.max(0, subtotalCents - discountCents + deliveryFeeCents);
  const surchargeCents = applyBps(preSurcharge, store.cardSurchargeBps);
  const totalCents = preSurcharge + surchargeCents;
  const gstCents = store.gstRegistered ? calcInclusiveGst(totalCents, store.gstRatePct) : 0;

  const minDeliveryNotMet = useMemo(() => {
    if (fulfilment !== 'DELIVERY' || !deliveryZone) return false;
    return subtotalCents < deliveryZone.minOrderCents;
  }, [fulfilment, deliveryZone, subtotalCents]);

  const eligibleUpsells = useMemo(() => {
    const cartProductIds = new Set(items.map((i) => i.productId));
    const cartVariantIds = new Set(items.map((i) => i.variantId));
    return upsellOffers.filter((u) => {
      if (cartVariantIds.has(u.offerVariantId)) return false;
      if (u.triggerProductId) return cartProductIds.has(u.triggerProductId);
      return true;
    });
  }, [items, upsellOffers]);

  const billingDetails = useMemo(
    () => ({
      name: customerName.trim(),
      email: customerEmail.trim(),
      phone: customerPhone.trim(),
      address: {
        line1:
          fulfilment === 'DELIVERY' && deliveryAddress.trim()
            ? deliveryAddress.trim()
            : 'Shop 9, 33 Hibberson St',
        city:
          fulfilment === 'DELIVERY' && deliverySuburb.trim()
            ? deliverySuburb.trim()
            : 'Gungahlin',
        state: 'ACT',
        postal_code:
          fulfilment === 'DELIVERY' && postcodeInput.trim() ? postcodeInput.trim() : '2912',
        country: 'AU',
      },
    }),
    [customerName, customerEmail, customerPhone, fulfilment, deliveryAddress, deliverySuburb, postcodeInput]
  );

  function validateCheckoutFields(): string | null {
    const nextErrors: Record<string, string> = {};
    if (items.length === 0) return 'Your basket is empty.';

    const clientCheck = checkoutValidationSchema.safeParse({
      fulfilment,
      customerName,
      customerPhone,
      customerEmail,
      deliveryAddress: fulfilment === 'DELIVERY' ? deliveryAddress : undefined,
      deliverySuburb: fulfilment === 'DELIVERY' ? deliverySuburb : undefined,
      deliveryPostcode: fulfilment === 'DELIVERY' ? postcodeInput.trim() : undefined,
    });
    if (!clientCheck.success) {
      for (const issue of clientCheck.error.issues) {
        const key = String(issue.path[0] ?? '_form');
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
    }

    // Strict Australian phone check (04xx xxx xxx, 02/03/07/08 xxxx xxxx, or +61...)
    const digitsPhone = customerPhone.replace(/[\s()-]/g, '');
    if (!/^(\+?61|0)[2-478]\d{8}$/.test(digitsPhone)) {
      nextErrors.customerPhone =
        'Enter a valid Australian mobile or landline number (e.g. 0412 345 678).';
    }

    if (fulfilment === 'DELIVERY') {
      const allowedMatch = allowedPostcodeOptions.find((o) => o.postcode === postcodeInput.trim());
      if (!allowedMatch || !deliveryZone) {
        nextErrors.postcode = 'Please select an allowed Australian delivery postcode.';
      }
      if (minDeliveryNotMet && deliveryZone) {
        nextErrors.postcode = `Minimum order for ${deliveryZone.name} is ${formatAUD(deliveryZone.minOrderCents)}.`;
      }
      if (!deliveryAddress.trim() || !/\d+/.test(deliveryAddress) || !/[a-zA-Z]{2,}/.test(deliveryAddress)) {
        nextErrors.deliveryAddress =
          'Enter a valid Australian street address with street number and name.';
      } else if (addressStatus === 'unverified') {
        nextErrors.deliveryAddress =
          addressMessage || 'Please enter a verified Australian street address in the selected postcode.';
      }
    }

    if (timing === 'SCHEDULED' && !scheduledFor) {
      nextErrors.scheduledFor = 'Please choose a date and time for your scheduled order.';
    }

    const liveState = resolveOnlineOrderingState(
      onlineOrderingControl ?? DEFAULT_ONLINE_ORDERING_CONTROL,
      {
        onlinePaused: store.onlinePaused,
        pauseMessage: store.pauseMessage,
        pauseResumeAt: store.pauseResumeAt ?? null,
      },
      new Date()
    );
    const parsedScheduled =
      timing === 'SCHEDULED' && scheduledFor
        ? parseScheduledDateTimeInput(scheduledFor, storeTz)
        : null;
    const orderingCheck = validateWebOrderAgainstOrderingState(
      liveState,
      {
        fulfilment,
        timing,
        scheduledFor: parsedScheduled,
      },
      storeTz
    );
    if (!orderingCheck.ok) {
      if (orderingCheck.code === 'PREORDER_BEFORE_MIN') {
        nextErrors.scheduledFor = orderingCheck.message;
      } else {
        nextErrors._form = orderingCheck.message;
      }
    }

    setFieldErrors(nextErrors);
    const firstError = Object.values(nextErrors)[0];
    return firstError ?? null;
  }

  function handleProceedToPayment() {
    setDetailsError(null);
    setPaymentError(null);
    const err = validateCheckoutFields();
    if (err) {
      setDetailsError(err);
      return;
    }

    // Rotate idempotency key for a fresh payment session; default to Card
    idempotencyKeyRef.current = generateIdempotencyKey();
    setSelectedMethod('CARD');
    setMethodLocked(false);
    setCheckoutStep('PAYMENT');
    checkoutTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleBackToDetails() {
    if (submitting || submittingRef.current) return;
    setPaymentError(null);
    setMethodLocked(false);
    setSelectedMethod('CARD');
    idempotencyKeyRef.current = generateIdempotencyKey();
    setCheckoutStep('DETAILS');
    checkoutTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleSelectMethod(next: PaymentMethodChoice, lockImmediately: boolean) {
    if (submitting || submittingRef.current) return;
    setPaymentError(null);
    if (next !== selectedMethod) {
      idempotencyKeyRef.current = generateIdempotencyKey();
    }
    setSelectedMethod(next);
    setMethodLocked(lockImmediately);
  }

  function handleChangePaymentMethod() {
    if (submitting || submittingRef.current) return;
    setPaymentError(null);
    setMethodLocked(false);
    idempotencyKeyRef.current = generateIdempotencyKey();
  }

  const finishAndNavigateToTracker = useCallback(
    (order: { publicId: string; number: string; trackingToken: string }) => {
      playOrderPlacedSound();
      setActiveSessionOrder({
        publicId: order.publicId,
        number: order.number,
        trackingToken: order.trackingToken,
      });
      clearCart();
      router.push(
        `/order/${order.publicId}?t=${encodeURIComponent(order.trackingToken)}&placed=1`
      );
    },
    [clearCart, router]
  );

  async function createWebOrder(mode: 'STRIPE' | 'TEST_CARD') {
    const err = validateCheckoutFields();
    if (err) {
      setPaymentError(err);
      return null;
    }

    const res = await placeWebOrderAction({
      fulfilment,
      timing,
      scheduledFor:
        timing === 'SCHEDULED'
          ? (parseScheduledDateTimeInput(scheduledFor, storeTz)?.toISOString() ?? null)
          : null,
      customerName,
      customerPhone,
      customerEmail,
      deliveryAddress: fulfilment === 'DELIVERY' ? deliveryAddress : null,
      deliverySuburb: fulfilment === 'DELIVERY' ? deliverySuburb : null,
      deliveryPostcode: fulfilment === 'DELIVERY' ? postcodeInput.trim() : null,
      notes: orderNotes,
      couponCode: appliedCoupon?.code ?? null,
      redeemLoyaltyPoints,
      idempotencyKey: idempotencyKeyRef.current,
      paymentMode: mode,
      items: items.map((i) => ({
        variantId: i.variantId,
        quantity: i.quantity,
        modifierOptionIds: i.modifiers.map((m) => m.optionId),
        notes: i.notes,
        dealId: i.dealId,
        dealBundleId: i.dealBundleId,
        isSpendReward: i.isSpendReward,
      })),
    });

    if (!res.ok) {
      setPaymentError(res.error.message);
      return null;
    }

    return res.data;
  }

  async function initializeStripeIntent(
    preferredMethod: 'CARD' | 'AFTERPAY' | 'WALLET'
  ): Promise<InitializedStripePayment | null> {
    if (submittingRef.current) return null;
    submittingRef.current = true;
    setSubmitting(true);
    setPaymentError(null);

    try {
      const order = await createWebOrder('STRIPE');
      if (!order) return null;

      const intentRes = await fetch('/api/payments/stripe/intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          publicId: order.publicId,
          trackingToken: order.trackingToken,
          preferredMethod,
        }),
      });
      const intentData = (await intentRes.json()) as {
        clientSecret?: string;
        error?: string;
      };
      if (!intentRes.ok || !intentData.clientSecret) {
        setPaymentError(
          intentData.error || 'Could not initialize secure payment. Please try again.'
        );
        return null;
      }

      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      return {
        clientSecret: intentData.clientSecret,
        publicId: order.publicId,
        number: order.number,
        trackingToken: order.trackingToken,
        returnUrl: `${origin}/order/${order.publicId}?t=${encodeURIComponent(
          order.trackingToken
        )}&placed=1`,
      };
    } catch {
      setPaymentError('Network error initializing payment. Please check your connection and try again.');
      return null;
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  async function handleStripePaymentConfirmed(
    order: Pick<InitializedStripePayment, 'publicId' | 'number' | 'trackingToken'>,
    paymentIntentId: string
  ) {
    try {
      const verifyRes = await fetch('/api/payments/stripe/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          publicId: order.publicId,
          trackingToken: order.trackingToken,
          paymentIntentId,
        }),
      });
      if (!verifyRes.ok) {
        const errJson = (await verifyRes.json().catch(() => ({}))) as { error?: string };
        setPaymentError(
          errJson.error || 'Payment verification pending. Please check your order status.'
        );
        return;
      }
      finishAndNavigateToTracker(order);
    } catch {
      finishAndNavigateToTracker(order);
    }
  }

  async function handleConfirmNonStripeOrder(mode: 'TEST_CARD') {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setPaymentError(null);
    setMethodLocked(true);

    try {
      const order = await createWebOrder(mode);
      if (order) {
        finishAndNavigateToTracker(order);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  if (!hydrated) {
    return (
      <div className="rounded-3xl border border-border-warm bg-white p-10 text-center text-smoke">
        Loading your basket...
      </div>
    );
  }

  if (orderingState.allOnlineDisabled) {
    return (
      <div
        data-testid="checkout-ordering-disabled"
        className="mx-auto max-w-2xl rounded-3xl border-2 border-saffron/60 bg-white p-8 sm:p-12 text-center shadow-sm space-y-5"
      >
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-saffron/20 text-ember">
          <Clock className="h-8 w-8" />
        </div>
        <div className="space-y-2">
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-ember">
            Online Checkout Paused
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-char">
            Online Ordering Temporarily Unavailable
          </h2>
        </div>
        <p className="mx-auto max-w-lg text-sm sm:text-base text-char/85 leading-relaxed">
          {orderingState.overallBannerMessage}
        </p>

        {orderingState.overallResumeAt && (
          <div className="mx-auto inline-flex items-center gap-2 rounded-2xl border border-ember/25 bg-ember/5 px-4 py-2.5 text-xs sm:text-sm font-bold text-char">
            <Clock className="h-4 w-4 text-ember shrink-0" />
            <span>
              Expected back online:{' '}
              <span className="font-mono text-ember">
                {formatStoreDateTime(orderingState.overallResumeAt, storeTz)}
              </span>
            </span>
          </div>
        )}

        {items.length > 0 && (
          <p className="text-xs font-semibold text-smoke">
            Your basket ({items.reduce((sum, i) => sum + i.quantity, 0)}{' '}
            {items.reduce((sum, i) => sum + i.quantity, 0) === 1 ? 'item' : 'items'}) is saved for
            when online ordering resumes.
          </p>
        )}

        <div className="rounded-2xl border border-border-warm bg-cream/60 p-4 text-xs sm:text-sm text-smoke space-y-1">
          <p className="font-bold text-char">{store.name}</p>
          {store.address && <p>{store.address}</p>}
          {store.phone && (
            <p>
              Call us directly:{' '}
              <a
                href={`tel:${store.phone.replace(/\s+/g, '')}`}
                className="font-mono font-bold text-ember hover:underline"
              >
                {store.phone}
              </a>
            </p>
          )}
        </div>

        <div className="pt-1">
          <Link
            href="/menu"
            className="inline-flex items-center gap-2 rounded-full bg-ember px-6 py-3 text-sm font-bold text-cream hover:bg-ember-dark transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to Menu
          </Link>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-3xl border border-border-warm bg-white p-10 sm:p-12 text-center space-y-4">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-cream-deep text-smoke">
          <ShoppingBag className="h-8 w-8" />
        </div>
        <h2 className="font-display text-3xl font-extrabold uppercase text-char">
          Your Basket Is Empty
        </h2>
        <p className="text-sm text-smoke">
          Add some kebabs, HSPs or stone-baked pide before checking out.
        </p>
        <Link
          href="/menu"
          className="inline-flex items-center gap-2 rounded-full bg-ember px-6 py-3 text-sm font-bold text-cream hover:bg-ember-dark transition"
        >
          Return to Menu
        </Link>
      </div>
    );
  }

  const hasEligiblePromotions = Boolean(
    checkoutPromoPopup?.enabled || eligibleUpsells.length > 0
  );

  const showPromoModal = Boolean(
    hydrated && items.length > 0 && hasEligiblePromotions && !promoModalDismissed
  );

  const totalItemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div ref={checkoutTopRef} className="space-y-6">
      {showPromoModal && (
        <CheckoutPromoModal
          config={checkoutPromoPopup}
          upsellOffers={eligibleUpsells}
          subtotalCents={subtotalCents}
          onClose={() => setPromoModalDismissed(true)}
          onAddUpsellOffer={(offer) => {
            addItem({
              variantId: offer.offerVariantId,
              productId: offer.offerProductId,
              productName: offer.offerProductName,
              variantName: offer.offerVariantName,
              imageUrl: offer.offerImageUrl,
              basePriceCents: offer.offerPriceCents,
              modifiers: [],
              quantity: 1,
              notes: offer.title ? `Promo: ${offer.title}` : '',
            });
          }}
        />
      )}

      {/* Sleek Checkout Progress Bar */}
      <div aria-label="Checkout progress" className="rounded-2xl border border-border-warm bg-white px-4 sm:px-5 py-3.5 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'inline-flex items-center gap-1.5',
                checkoutStep === 'DETAILS' ? 'text-ember' : 'text-herb'
              )}
            >
              {checkoutStep === 'PAYMENT' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <span className="h-2 w-2 rounded-full bg-ember animate-pulse" />
              )}
              <span>Details &amp; Order</span>
            </span>
            <span className="text-border-warm">/</span>
            <span
              className={cn(
                'inline-flex items-center gap-1.5',
                checkoutStep === 'PAYMENT' ? 'text-ember' : 'text-smoke'
              )}
            >
              {checkoutStep === 'PAYMENT' && (
                <span className="h-2 w-2 rounded-full bg-ember animate-pulse" />
              )}
              <span>Secure Payment</span>
            </span>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-smoke tabular-nums">
            Step {checkoutStep === 'DETAILS' ? '1' : '2'} of 2
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={checkoutStep === 'DETAILS' ? 50 : 100}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 w-full overflow-hidden rounded-full bg-cream-deep"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-ember to-saffron transition-all duration-500 ease-out"
            style={{ width: checkoutStep === 'DETAILS' ? '50%' : '100%' }}
          />
        </div>
      </div>

      {/* ================================================================== */}
      {/* MODULE 1: CUSTOMER DETAILS + EDITABLE ORDER SUMMARY + PROCEED CTA  */}
      {/* ================================================================== */}
      {checkoutStep === 'DETAILS' && (
        <div className="panel-fade-slide grid grid-cols-1 gap-6 lg:gap-8 lg:grid-cols-12 items-start">
          {/* Customer Details Column */}
          <div className="lg:col-span-7 space-y-6">
            {/* Fulfilment & Timing */}
            <section className="rounded-3xl border border-border-warm bg-white p-4 sm:p-6 space-y-5 shadow-xs">
              <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-char">
                1. Fulfilment &amp; Timing
              </h2>

              {(orderingState.pickupDisabled || deliveryUnavailable) && (
                <p
                  data-testid="checkout-fulfilment-notice"
                  className="rounded-xl border border-saffron/50 bg-saffron/15 px-3.5 py-2.5 text-xs font-semibold text-char"
                >
                  {orderingState.deliveryDisabled
                    ? orderingState.rules.delivery.message ||
                      'Delivery online ordering is temporarily unavailable. Pickup is available.'
                    : !deliveryWindowOpen
                      ? DELIVERY_HOURS_MESSAGE
                      : orderingState.rules.pickup.message ||
                        'Pickup online ordering is temporarily unavailable. Delivery is available.'}
                  {orderingState.deliveryDisabled && orderingState.rules.delivery.resumeAt
                    ? ` Expected back: ${formatStoreDateTime(orderingState.rules.delivery.resumeAt, storeTz)}.`
                    : orderingState.pickupDisabled && orderingState.rules.pickup.resumeAt
                      ? ` Expected back: ${formatStoreDateTime(orderingState.rules.pickup.resumeAt, storeTz)}.`
                      : ''}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5 rounded-2xl bg-cream-deep p-1.5">
                <button
                  type="button"
                  disabled={orderingState.pickupDisabled}
                  onClick={() => setFulfilment('PICKUP')}
                  className={cn(
                    'flex min-w-0 min-h-[46px] items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
                    fulfilment === 'PICKUP'
                      ? 'bg-char text-saffron shadow-sm'
                      : 'text-smoke hover:text-char'
                  )}
                >
                  <Store className="h-4 w-4 shrink-0" />
                  <span className="text-center leading-snug break-words">
                    Pickup {orderingState.pickupDisabled ? '(Unavailable)' : '(Free)'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={deliveryUnavailable}
                  onClick={() => setFulfilment('DELIVERY')}
                  className={cn(
                    'flex min-w-0 min-h-[46px] items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
                    fulfilment === 'DELIVERY'
                      ? 'bg-char text-saffron shadow-sm'
                      : 'text-smoke hover:text-char'
                  )}
                >
                  <Truck className="h-4 w-4 shrink-0" />
                  <span className="text-center leading-snug break-words">
                    {orderingState.deliveryDisabled
                      ? 'Delivery (Unavailable)'
                      : !deliveryWindowOpen
                        ? `Delivery (${DELIVERY_HOURS_LABEL})`
                        : 'Delivery'}
                  </span>
                </button>
              </div>

              {fulfilment === 'PICKUP' ? (
                <div className="rounded-2xl border border-border-warm bg-cream/60 p-4 text-sm">
                  <p className="font-bold text-char">Pickup at {store.name}</p>
                  <p className="text-xs text-smoke mt-0.5">{store.address}</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Allowed Postcodes Dropdown (Australia-only is implicit) */}
                  <div>
                    <label
                      htmlFor="checkout-postcode-select"
                      className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5"
                    >
                      Allowed Delivery Postcode *
                    </label>
                    <select
                      id="checkout-postcode-select"
                      value={postcodeInput}
                      onChange={(e) => handleSelectPostcode(e.target.value)}
                      aria-invalid={Boolean(fieldErrors.postcode)}
                      className="w-full rounded-xl border border-border-warm bg-white px-3.5 py-2.5 text-sm font-mono font-semibold text-char focus:border-ember focus:outline-none"
                    >
                      <option value="">Select postcode...</option>
                      {allowedPostcodeOptions.map((opt) => (
                        <option key={opt.postcode} value={opt.postcode}>
                          {opt.postcode} — {opt.zone.name} ({formatAUD(opt.zone.feeCents)})
                        </option>
                      ))}
                    </select>
                  </div>

                  {deliveryZone && (
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-herb">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      {deliveryZone.name} · {formatAUD(deliveryZone.feeCents)} delivery fee · ~
                      {deliveryZone.travelMinutes} mins
                    </p>
                  )}
                  {fieldErrors.postcode && (
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-chilli">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      {fieldErrors.postcode}
                    </p>
                  )}
                  {minDeliveryNotMet && deliveryZone && (
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-chilli">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      Add {formatAUD(deliveryZone.minOrderCents - subtotalCents)} more to meet the{' '}
                      {formatAUD(deliveryZone.minOrderCents)} delivery minimum.
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1">
                        Street Address *
                      </label>
                      <input
                        type="text"
                        required={fulfilment === 'DELIVERY'}
                        value={deliveryAddress}
                        onChange={(e) => {
                          setDeliveryAddress(e.target.value);
                          setFieldErrors((prev) => {
                            if (!prev.deliveryAddress) return prev;
                            const next = { ...prev };
                            delete next.deliveryAddress;
                            return next;
                          });
                        }}
                        placeholder="e.g. 33 Hibberson Street"
                        aria-invalid={Boolean(fieldErrors.deliveryAddress)}
                        className="w-full rounded-xl border border-border-warm bg-white px-3.5 py-2.5 text-sm text-char focus:border-ember focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1">
                        Suburb
                      </label>
                      <input
                        type="text"
                        value={deliverySuburb}
                        readOnly
                        disabled
                        aria-readonly="true"
                        placeholder="Auto-filled on verification"
                        className="w-full rounded-xl border border-border-warm bg-cream-deep/60 px-3.5 py-2.5 text-sm font-medium text-char cursor-not-allowed placeholder:text-smoke/60"
                      />
                    </div>
                  </div>

                  {/* Concise Runtime Address Verification Status */}
                  {addressStatus === 'checking' && (
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-smoke">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-ember shrink-0" />
                      Verifying address...
                    </p>
                  )}
                  {addressStatus === 'verified' && (
                    <p className="flex items-center gap-1.5 text-xs font-bold text-herb">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      Address verified
                    </p>
                  )}
                  {(addressStatus === 'unverified' || fieldErrors.deliveryAddress) && (
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-chilli">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      {fieldErrors.deliveryAddress || addressMessage}
                    </p>
                  )}
                </div>
              )}

              {/* Timing — Responsive on mobile so text never wraps awkwardly or crushes the icon */}
              <div className="space-y-2.5 pt-2 border-t border-border-warm">
                <label className="block text-xs font-bold uppercase tracking-wider text-smoke">
                  Timing
                </label>
                {orderingState.asapDisabled && (
                  <p
                    data-testid="checkout-asap-notice"
                    className="rounded-xl border border-saffron/50 bg-saffron/20 px-3 py-2 text-xs font-semibold text-char"
                  >
                    {orderingState.rules.asap.message ||
                      orderingState.legacyTillPauseMessage ||
                      'ASAP orders are temporarily paused — please schedule a time slot below.'}
                    {(() => {
                      const resumeAt = orderingState.rules.asap.disabled
                        ? orderingState.rules.asap.resumeAt
                        : orderingState.legacyTillPauseResumeAt;
                      return resumeAt
                        ? ` Expected back: ${formatStoreDateTime(resumeAt, storeTz)}.`
                        : '';
                    })()}
                  </p>
                )}
                {orderingState.preOrderDisabled && (
                  <p
                    data-testid="checkout-preorder-notice"
                    className="rounded-xl border border-saffron/50 bg-saffron/20 px-3 py-2 text-xs font-semibold text-char"
                  >
                    {orderingState.rules.preOrder.message ||
                      'Scheduled pre-orders are temporarily unavailable. Please choose ASAP.'}
                    {orderingState.rules.preOrder.resumeAt
                      ? ` Expected back: ${formatStoreDateTime(orderingState.rules.preOrder.resumeAt, storeTz)}.`
                      : ''}
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    disabled={orderingState.asapDisabled}
                    onClick={() => setTiming('ASAP')}
                    className={cn(
                      'flex min-w-0 min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
                      timing === 'ASAP'
                        ? 'border-ember bg-ember/10 text-ember'
                        : 'border-border-warm bg-white text-smoke hover:text-char'
                    )}
                  >
                    <Clock className="h-4 w-4 shrink-0" />
                    <span className="text-center leading-snug break-words">
                      {orderingState.asapDisabled ? 'ASAP (Unavailable)' : 'ASAP (~20 mins)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={orderingState.preOrderDisabled}
                    onClick={() => setTiming('SCHEDULED')}
                    className={cn(
                      'flex min-w-0 min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
                      timing === 'SCHEDULED'
                        ? 'border-ember bg-ember/10 text-ember'
                        : 'border-border-warm bg-white text-smoke hover:text-char'
                    )}
                  >
                    <Clock className="h-4 w-4 shrink-0" />
                    <span className="text-center leading-snug break-words">
                      {orderingState.preOrderDisabled
                        ? 'Pre-Order (Unavailable)'
                        : 'Schedule Pre-Order'}
                    </span>
                  </button>
                </div>
                {timing === 'SCHEDULED' && !orderingState.preOrderDisabled && (
                  <div className="space-y-2">
                    {orderingState.preOrderMinLimit.active &&
                      orderingState.preOrderMinLimit.minDateTime && (
                        <div
                          data-testid="checkout-preorder-min-notice"
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ember/25 bg-ember/5 px-3 py-2 text-xs text-char"
                        >
                          <div className="space-y-0.5">
                            <p className="font-bold">
                              Earliest pre-order:{' '}
                              <span className="font-mono text-ember">
                                {formatStoreDateTime(
                                  orderingState.preOrderMinLimit.minDateTime,
                                  storeTz
                                )}
                              </span>
                            </p>
                            {orderingState.preOrderMinLimit.message && (
                              <p className="text-smoke">{orderingState.preOrderMinLimit.message}</p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const minLocal = formatDateTimeLocalInTz(
                                orderingState.preOrderMinLimit.minDateTime!,
                                storeTz
                              );
                              setScheduledFor(minLocal);
                              setFieldErrors((prev) => {
                                if (!prev.scheduledFor) return prev;
                                const next = { ...prev };
                                delete next.scheduledFor;
                                return next;
                              });
                            }}
                            className="shrink-0 rounded-lg bg-char px-2.5 py-1 text-[11px] font-bold text-saffron hover:bg-ember hover:text-cream transition cursor-pointer"
                          >
                            Use earliest available
                          </button>
                        </div>
                      )}
                    <input
                      data-testid="checkout-scheduled-input"
                      type="datetime-local"
                      required
                      min={formatDateTimeLocalInTz(
                        orderingState.preOrderMinLimit.active &&
                          orderingState.preOrderMinLimit.minDateTime
                          ? orderingState.preOrderMinLimit.minDateTime
                          : new Date((clockTickMs || Date.now()) + 60_000),
                        storeTz
                      )}
                      value={scheduledFor}
                      onChange={(e) => {
                        setScheduledFor(e.target.value);
                        setFieldErrors((prev) => {
                          if (!prev.scheduledFor) return prev;
                          const next = { ...prev };
                          delete next.scheduledFor;
                          return next;
                        });
                      }}
                      aria-invalid={Boolean(fieldErrors.scheduledFor)}
                      className="w-full rounded-xl border border-border-warm bg-white px-3.5 py-2.5 text-sm text-char focus:border-ember focus:outline-none"
                    />
                    {fieldErrors.scheduledFor && (
                      <p
                        data-testid="checkout-scheduled-error"
                        className="flex items-center gap-1.5 text-xs font-semibold text-chilli"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        {fieldErrors.scheduledFor}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Contact Details */}
            <section className="rounded-3xl border border-border-warm bg-white p-4 sm:p-6 space-y-4 shadow-xs">
              <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-char">
                2. Your Details
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      setFieldErrors((prev) => {
                        if (!prev.customerName) return prev;
                        const next = { ...prev };
                        delete next.customerName;
                        return next;
                      });
                    }}
                    placeholder="Your full name"
                    aria-invalid={Boolean(fieldErrors.customerName)}
                    className="w-full rounded-xl border border-border-warm bg-white px-3.5 py-2.5 text-sm text-char focus:border-ember focus:outline-none"
                  />
                  {fieldErrors.customerName && (
                    <p className="mt-1 text-xs font-semibold text-chilli">
                      {fieldErrors.customerName}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1">
                    Mobile Phone (AU) *
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => {
                      setCustomerPhone(e.target.value);
                      setFieldErrors((prev) => {
                        if (!prev.customerPhone) return prev;
                        const next = { ...prev };
                        delete next.customerPhone;
                        return next;
                      });
                    }}
                    placeholder="0412 345 678"
                    aria-invalid={Boolean(fieldErrors.customerPhone)}
                    className="w-full rounded-xl border border-border-warm bg-white px-3.5 py-2.5 text-sm text-char focus:border-ember focus:outline-none"
                  />
                  {fieldErrors.customerPhone && (
                    <p className="mt-1 text-xs font-semibold text-chilli">
                      {fieldErrors.customerPhone}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1">
                  Email (for tax invoice, live tracker &amp; Star Rewards points) *
                </label>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => {
                    setCustomerEmail(e.target.value);
                    setFieldErrors((prev) => {
                      if (!prev.customerEmail) return prev;
                      const next = { ...prev };
                      delete next.customerEmail;
                      return next;
                    });
                  }}
                  placeholder="you@example.com.au"
                  aria-invalid={Boolean(fieldErrors.customerEmail)}
                  className="w-full rounded-xl border border-border-warm bg-white px-3.5 py-2.5 text-sm text-char focus:border-ember focus:outline-none"
                />
                {fieldErrors.customerEmail && (
                  <p className="mt-1 text-xs font-semibold text-chilli">{fieldErrors.customerEmail}</p>
                )}

                {/* Runtime Star Rewards Subscriber & Points Redemption Banner */}
                {loyaltyChecking && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-smoke">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-ember" />
                    Checking Star Rewards membership...
                  </p>
                )}
                {!loyaltyChecking && loyaltyInfo?.subscribed && (
                  <div className="mt-2.5 rounded-2xl border border-saffron/50 bg-saffron/15 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Award className="h-4 w-4 text-ember shrink-0" />
                        <span className="text-xs font-extrabold uppercase tracking-wide text-char">
                          Star Rewards Member · {loyaltyInfo.tier}
                        </span>
                      </div>
                      <span className="rounded-full bg-char px-2.5 py-0.5 font-mono text-xs font-extrabold text-saffron tabular-nums">
                        {loyaltyInfo.pointsBalance} pts
                      </span>
                    </div>

                    {loyaltyInfo.canRedeem ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-saffron/30 pt-2">
                        <p className="text-xs text-char">
                          Redeem{' '}
                          <strong className="font-mono">
                            {loyaltyInfo.redeemPointsBlock} pts
                          </strong>{' '}
                          for{' '}
                          <strong className="font-mono text-herb">
                            {formatAUD(loyaltyInfo.redeemValueCents)} off
                          </strong>
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={redeemBlocks <= 0}
                            onClick={() => setRedeemBlocks((b) => Math.max(0, b - 1))}
                            className="flex h-7 w-7 items-center justify-center rounded-full border border-border-warm bg-white text-char hover:bg-cream-deep disabled:opacity-40 cursor-pointer"
                            aria-label="Decrease points redeemed"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[82px] text-center font-mono text-xs font-extrabold text-char tabular-nums">
                            {redeemBlocks > 0
                              ? `-${formatAUD(loyaltyDiscountCents)}`
                              : '0 pts used'}
                          </span>
                          <button
                            type="button"
                            disabled={
                              redeemBlocks >= loyaltyInfo.maxRedeemBlocks ||
                              loyaltyDiscountCents >=
                                Math.max(0, subtotalCents - couponDiscountCents - autoPromoDiscountCents)
                            }
                            onClick={() =>
                              setRedeemBlocks((b) => Math.min(loyaltyInfo.maxRedeemBlocks, b + 1))
                            }
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-ember text-cream hover:bg-ember-dark disabled:opacity-40 cursor-pointer"
                            aria-label="Increase points redeemed"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-smoke">
                        Earn {loyaltyInfo.pointsPerDollar} pt per $1 spent. Reach{' '}
                        <strong className="font-mono text-char">
                          {loyaltyInfo.redeemPointsBlock} pts
                        </strong>{' '}
                        to unlock{' '}
                        <strong className="font-mono text-char">
                          {formatAUD(loyaltyInfo.redeemValueCents)} off
                        </strong>{' '}
                        your order ({Math.max(0, loyaltyInfo.redeemPointsBlock - loyaltyInfo.pointsBalance)}{' '}
                        pts to go).
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1">
                  Order / Delivery Notes
                </label>
                <textarea
                  rows={2}
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Gate code, extra napkins, cutlery request..."
                  className="w-full rounded-xl border border-border-warm bg-white px-3.5 py-2.5 text-sm text-char focus:border-ember focus:outline-none"
                />
              </div>
            </section>
          </div>

          {/* Order Summary (Editable) + Proceed to Payment CTA */}
          <aside className="lg:col-span-5 lg:sticky lg:top-6 space-y-5">
            <div className="rounded-3xl border border-border-warm bg-white p-4 sm:p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-char">
                  Order Summary
                </h2>
                <span className="rounded-full bg-cream-deep px-2.5 py-1 text-xs font-bold text-smoke">
                  {totalItemCount} {totalItemCount === 1 ? 'item' : 'items'}
                </span>
              </div>

              {/* Spend Reward Qualified 1-Tap Claim Banner */}
              {spendRewardEval?.active && spendRewardEval.qualified && spendReward && !hasSpendRewardInCart && (
                <div className="rounded-2xl border-2 border-herb/40 bg-herb/10 p-3 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <Gift className="h-4 w-4 shrink-0 text-herb" />
                    <span className="text-xs font-bold text-char truncate">
                      FREE {spendReward.rewardProductName} unlocked!
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={claimSpendReward}
                    className="shrink-0 rounded-full bg-herb px-3 py-1 text-[11px] font-extrabold text-cream hover:opacity-90 cursor-pointer"
                  >
                    Claim
                  </button>
                </div>
              )}

              <ul className="divide-y divide-border-warm/70 max-h-80 overflow-y-auto pr-1">
                {(() => {
                  const bundleMap = new Map<string, { dealBundleId: string; dealName: string; lines: typeof items; totalCents: number }>();
                  const standalone: typeof items = [];
                  for (const item of items) {
                    if (item.dealBundleId) {
                      const ex = bundleMap.get(item.dealBundleId);
                      const lt = calcCartItemUnitCents(item) * item.quantity;
                      if (ex) {
                        ex.lines.push(item);
                        ex.totalCents += lt;
                      } else {
                        bundleMap.set(item.dealBundleId, {
                          dealBundleId: item.dealBundleId,
                          dealName: item.dealName || 'Combo Deal',
                          lines: [item],
                          totalCents: lt,
                        });
                      }
                    } else {
                      standalone.push(item);
                    }
                  }
                  const bundles = [...bundleMap.values()];

                  return (
                    <>
                      {bundles.map((bundle) => (
                        <li key={bundle.dealBundleId} className="py-3 first:pt-0 last:pb-0 space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <span className="inline-flex items-center gap-1 rounded-full bg-saffron/25 px-2 py-0.5 text-[10px] font-extrabold uppercase text-char">
                                <Tag className="h-2.5 w-2.5 text-ember" /> Combo Deal
                              </span>
                              <p className="mt-0.5 text-sm font-bold text-char">{bundle.dealName}</p>
                              <ul className="mt-1 space-y-0.5 text-xs text-smoke">
                                {bundle.lines.map((line) => (
                                  <li key={line.key}>
                                    • {line.quantity}× {line.productName}
                                    {line.notes ? ` (${line.notes})` : ''}
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <span className="shrink-0 font-mono text-sm font-bold text-ember tabular-nums">
                              {formatAUD(bundle.totalCents)}
                            </span>
                          </div>
                          <div className="flex justify-start">
                            <button
                              type="button"
                              onClick={() => removeDealBundle(bundle.dealBundleId)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-smoke hover:text-chilli transition cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" /> Remove deal
                            </button>
                          </div>
                        </li>
                      ))}
                      {standalone.map((item) => {
                        const lineTotal = calcCartItemUnitCents(item) * item.quantity;
                        const isGift = Boolean(item.isSpendReward);
                        return (
                          <li key={item.key} className="py-3 first:pt-0 last:pb-0 space-y-2">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                {isGift && (
                                  <span className="mb-0.5 inline-flex items-center gap-1 rounded-full bg-herb px-2 py-0.5 text-[10px] font-extrabold uppercase text-cream">
                                    <Gift className="h-2.5 w-2.5" /> Free Gift
                                  </span>
                                )}
                                <p className="text-sm font-bold text-char">
                                  {item.quantity}× {item.productName}
                                </p>
                                {!isGift && item.availableVariants && item.availableVariants.length > 1 ? (
                                  <select
                                    aria-label={`Change variant for ${item.productName}`}
                                    value={item.variantId}
                                    onChange={(e) => switchItemVariant(item.key, e.target.value)}
                                    className="mt-1 max-w-full rounded-lg border border-border-warm bg-cream/60 px-2 py-1 text-xs font-semibold text-char focus:border-ember focus:outline-none"
                                  >
                                    {item.availableVariants.map((v) => (
                                      <option key={v.id} value={v.id}>
                                        {v.name} ({formatAUD(v.priceCents)})
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <p className="text-xs text-smoke">{item.variantName}</p>
                                )}
                                {item.modifiers.length > 0 && (
                                  <p className="mt-0.5 text-xs text-smoke">
                                    {item.modifiers.map((m) => m.optionName).join(', ')}
                                  </p>
                                )}
                                {item.notes && !isGift && (
                                  <p className="mt-0.5 text-xs italic text-ember">
                                    &ldquo;{item.notes}&rdquo;
                                  </p>
                                )}
                              </div>
                              <span
                                className={cn(
                                  'shrink-0 font-mono text-sm font-bold tabular-nums',
                                  isGift ? 'text-herb' : 'text-char'
                                )}
                              >
                                {isGift ? 'FREE' : formatAUD(lineTotal)}
                              </span>
                            </div>

                            {/* Quick Edit Controls (Qty / Remove) */}
                            <div className="flex items-center justify-between pt-0.5">
                              <button
                                type="button"
                                onClick={() => removeItem(item.key)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-smoke hover:text-chilli transition cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" /> Remove
                              </button>
                              {isGift ? (
                                <span className="rounded-full bg-herb/15 px-2 py-0.5 text-[10px] font-bold text-herb">
                                  Qty: 1 (Free)
                                </span>
                              ) : (
                                <div className="inline-flex items-center gap-1.5 rounded-full border border-border-warm bg-cream px-1 py-0.5">
                                  <button
                                    type="button"
                                    onClick={() => updateQuantity(item.key, item.quantity - 1)}
                                    aria-label={`Decrease quantity for ${item.productName}`}
                                    className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-char hover:bg-cream-deep cursor-pointer"
                                  >
                                    <Minus className="h-3 w-3" />
                                  </button>
                                  <span className="w-5 text-center font-mono text-xs font-bold tabular-nums">
                                    {item.quantity}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => updateQuantity(item.key, item.quantity + 1)}
                                    aria-label={`Increase quantity for ${item.productName}`}
                                    className="flex h-6 w-6 items-center justify-center rounded-full bg-ember text-cream hover:bg-ember-dark cursor-pointer"
                                  >
                                    <Plus className="h-3 w-3" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </>
                  );
                })()}
              </ul>

              {/* Promo Code Input Only (No Advertised Codes, Neutral Placeholder) */}
              <div className="border-t border-border-warm pt-4 space-y-2">
                <label
                  htmlFor="checkout-promo-input"
                  className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-smoke"
                >
                  <Tag className="h-3.5 w-3.5 text-ember" /> Promo Code
                </label>
                {appliedCoupon ? (
                  <div className="flex items-center justify-between rounded-xl border border-herb/30 bg-herb/10 px-3.5 py-2.5 text-sm">
                    <span className="font-bold text-herb truncate">
                      {appliedCoupon.code} ({appliedCoupon.label})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCoupon(null);
                        setAppliedPromo(null);
                        setCouponInput('');
                      }}
                      className="shrink-0 text-xs font-semibold text-smoke hover:text-chilli inline-flex items-center gap-1 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" /> Remove
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      id="checkout-promo-input"
                      type="text"
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value.toUpperCase());
                        setCouponError(null);
                      }}
                      placeholder="Enter promo code"
                      className="min-w-0 flex-1 rounded-xl border border-border-warm bg-cream/40 px-3 py-2 text-sm font-mono uppercase text-char placeholder:normal-case placeholder:font-sans placeholder:text-smoke/60 focus:border-ember focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleApplyCoupon()}
                      disabled={applyingCoupon || !couponInput.trim()}
                      className="shrink-0 rounded-xl bg-char px-4 py-2 text-xs font-bold uppercase tracking-wider text-saffron hover:bg-char-soft disabled:opacity-50 cursor-pointer"
                    >
                      {applyingCoupon ? '...' : 'Apply'}
                    </button>
                  </div>
                )}
                {couponError && <p className="text-xs font-medium text-chilli">{couponError}</p>}
              </div>

              {/* Totals Breakdown */}
              <div className="border-t border-border-warm pt-4 space-y-2 text-sm">
                <div className="flex justify-between text-smoke">
                  <span>Subtotal</span>
                  <span className="font-mono font-semibold text-char tabular-nums">
                    {formatAUD(subtotalCents)}
                  </span>
                </div>
                {couponDiscountCents > 0 && (
                  <div className="flex justify-between text-herb font-semibold">
                    <span>Promo ({appliedCoupon?.code})</span>
                    <span className="font-mono tabular-nums">-{formatAUD(couponDiscountCents)}</span>
                  </div>
                )}
                {autoPromoDiscountCents > 0 && runtimeAutoPromo && (
                  <div className="flex justify-between text-herb font-semibold">
                    <span>Auto Promo ({runtimeAutoPromo.label})</span>
                    <span className="font-mono tabular-nums">
                      -{formatAUD(autoPromoDiscountCents)}
                    </span>
                  </div>
                )}
                {loyaltyDiscountCents > 0 && (
                  <div className="flex justify-between text-herb font-semibold">
                    <span>Star Rewards ({redeemLoyaltyPoints} pts)</span>
                    <span className="font-mono tabular-nums">
                      -{formatAUD(loyaltyDiscountCents)}
                    </span>
                  </div>
                )}
                {fulfilment === 'DELIVERY' && (
                  <div className="flex justify-between text-smoke">
                    <span>Delivery Fee</span>
                    <span
                      data-testid="checkout-delivery-fee"
                      className="font-mono font-semibold text-char tabular-nums"
                    >
                      {!deliveryZone ? (
                        'Check postcode'
                      ) : freeDeliveryUnlocked ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="line-through text-smoke/70">
                            {formatAUD(baseDeliveryFeeCents)}
                          </span>
                          <span className="font-extrabold text-herb">FREE</span>
                        </span>
                      ) : (
                        formatAUD(deliveryFeeCents)
                      )}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-border-warm pt-3 text-base font-extrabold text-char">
                  <span>Total (AUD)</span>
                  <span className="font-mono text-xl tabular-nums">{formatAUD(preSurcharge)}</span>
                </div>
                {store.gstRegistered && showGstNote && (
                  <p className="text-right text-xs text-smoke font-mono tabular-nums">
                    Includes GST of {formatAUD(calcInclusiveGst(preSurcharge, store.gstRatePct))}
                  </p>
                )}
              </div>

              {detailsError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-chilli/30 bg-chilli/10 p-3.5 text-sm font-medium text-chilli"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{detailsError}</span>
                </div>
              )}

              {/* Proceed to Payment CTA (below Order Summary) */}
              <button
                type="button"
                disabled={minDeliveryNotMet}
                onClick={handleProceedToPayment}
                className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-ember py-4 font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-cream shadow-xl shadow-ember/25 transition hover:bg-ember-dark disabled:opacity-50 cursor-pointer"
              >
                <span>Proceed to Payment</span>
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODULE 2: SECURE PAYMENT MODULE                                    */}
      {/* ================================================================== */}
      {checkoutStep === 'PAYMENT' && (
        <div className="panel-fade-slide mx-auto max-w-3xl space-y-5">
          {/* Compact Order Snapshot & Edit Link */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-warm bg-white px-4 sm:px-5 py-3.5 shadow-xs">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-smoke">
                {fulfilment === 'DELIVERY'
                  ? `Delivery · ${deliverySuburb || postcodeInput}`
                  : `Pickup · ${store.name}`}{' '}
                · {timing === 'ASAP' ? 'ASAP' : 'Scheduled'}
              </p>
              <p className="text-sm font-bold text-char truncate mt-0.5">
                {customerName} · {totalItemCount} {totalItemCount === 1 ? 'item' : 'items'} ·{' '}
                <span className="font-mono text-ember">{formatAUD(totalCents)}</span>
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={handleBackToDetails}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs font-bold text-char hover:border-ember hover:text-ember transition disabled:opacity-50 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Edit Details &amp; Order
            </button>
          </div>

          {/* Payment Card */}
          <section className="rounded-3xl border border-border-warm bg-white p-4 sm:p-6 space-y-5 shadow-xs">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-char">
              Secure Payment
            </h2>

            {/* Locked Method Banner — shown once a payment method is selected/engaged */}
            {methodLocked && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ember/30 bg-ember/5 px-4 py-3">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-char">
                  <ShieldCheck className="h-4 w-4 text-ember shrink-0" />
                  <span>
                    Selected Method:{' '}
                    <span className="text-ember">{PAYMENT_METHOD_LABELS[selectedMethod]}</span>
                  </span>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleChangePaymentMethod}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-char px-3 py-1.5 text-xs font-bold text-saffron hover:bg-char-soft disabled:opacity-50 transition cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Change Payment Method
                </button>
              </div>
            )}

            {/* 1. TOP: Google Pay & Apple Pay (hidden/inaccessible when another method is locked) */}
            {(!methodLocked || selectedMethod === 'WALLET') && (
              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-smoke">
                  Express Checkout — Google Pay &amp; Apple Pay
                </p>
                {hasLiveStripe ? (
                  <StripeExpressWalletBar
                    publishableKey={stripePublishableKey}
                    totalCents={totalCents}
                    disabled={submitting}
                    onLockWallet={() => handleSelectMethod('WALLET', true)}
                    onUnlockWallet={() => {
                      if (!submittingRef.current) {
                        setMethodLocked(false);
                        setSelectedMethod('CARD');
                      }
                    }}
                    onInitializeIntent={() => initializeStripeIntent('WALLET')}
                    onConfirmed={handleStripePaymentConfirmed}
                    onError={(msg) => setPaymentError(msg || null)}
                  />
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleConfirmNonStripeOrder('TEST_CARD')}
                      className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-char px-3 py-2.5 text-xs sm:text-sm font-bold text-cream hover:bg-char-soft transition cursor-pointer disabled:opacity-50"
                    >
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white text-[11px] font-black text-[#4285F4]">
                        G
                      </span>
                      <span>Google Pay</span>
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleConfirmNonStripeOrder('TEST_CARD')}
                      className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-char px-3 py-2.5 text-xs sm:text-sm font-bold text-cream hover:bg-char-soft transition cursor-pointer disabled:opacity-50"
                    >
                      <span className="text-base leading-none"></span>
                      <span>Apple Pay</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Divider when choosing between Express Wallets and Card/Afterpay */}
            {!methodLocked && (
              <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-border-warm" />
                <span className="px-3 text-[11px] font-bold uppercase tracking-widest text-smoke">
                  Or pay with Card or Afterpay
                </span>
                <div className="flex-1 border-t border-border-warm" />
              </div>
            )}

            {/* 2. MIDDLE: Card Payment & Afterpay Side-by-Side (hidden when locked to another method) */}
            {!methodLocked && (
              <div className="space-y-3">
                <div
                  role="radiogroup"
                  aria-label="Choose Card or Afterpay"
                  className="grid grid-cols-2 gap-2.5 sm:gap-3"
                >
                  {/* Card Payment (Default) */}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selectedMethod === 'CARD'}
                    onClick={() => handleSelectMethod('CARD', false)}
                    className={cn(
                      'flex flex-col items-start gap-1 rounded-2xl border-2 p-3 sm:p-4 text-left transition cursor-pointer',
                      selectedMethod === 'CARD'
                        ? 'border-ember bg-ember/5 shadow-xs'
                        : 'border-border-warm bg-white hover:border-char/30'
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold uppercase tracking-wide text-char">
                      <CreditCard className="h-4 w-4 text-ember shrink-0" />
                      <span>Card</span>
                    </span>
                    <span className="text-[11px] leading-snug text-smoke">
                      Visa, Mastercard &amp; Debit
                    </span>
                  </button>

                  {/* Afterpay right beside Card */}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selectedMethod === 'AFTERPAY'}
                    onClick={() => handleSelectMethod('AFTERPAY', true)}
                    className={cn(
                      'flex flex-col items-start gap-1 rounded-2xl border-2 p-3 sm:p-4 text-left transition cursor-pointer',
                      selectedMethod === 'AFTERPAY'
                        ? 'border-[#000000] bg-[#B2FCE4]/30 shadow-xs'
                        : 'border-border-warm bg-white hover:border-char/30'
                    )}
                  >
                    <span className="inline-flex items-center rounded-md bg-[#B2FCE4] px-2 py-0.5 text-xs font-extrabold tracking-tight text-char">
                      afterpay
                    </span>
                    <span className="text-[11px] leading-snug text-smoke">
                      4 interest-free payments of {formatAUD(Math.round(totalCents / 4))}
                    </span>
                  </button>
                </div>

                <p className="rounded-xl border border-border-warm bg-cream/60 px-3.5 py-2 text-[11px] font-medium text-smoke">
                  Advance online payment is required for both Pickup and Delivery orders.
                </p>
              </div>
            )}

            {/* 3. ACTIVE ISOLATED PAYMENT PANEL */}
            {/* Card Panel — completely unmounts when Afterpay / Wallet is selected */}
            {selectedMethod === 'CARD' && (
              <div className="space-y-4">
                {hasLiveStripe ? (
                  <StripeMethodPaymentPanel
                    publishableKey={stripePublishableKey}
                    method="CARD"
                    totalCents={totalCents}
                    billingDetails={billingDetails}
                    onEngageMethod={() => setMethodLocked(true)}
                    onInitializeIntent={() => initializeStripeIntent('CARD')}
                    onConfirmed={handleStripePaymentConfirmed}
                    onError={(msg) => setPaymentError(msg || null)}
                  />
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-ember/30 bg-cream/60 p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 font-bold text-char text-sm">
                          <CreditCard className="h-4 w-4 text-ember" />
                          Instant Demo Card (Visa •••• 4242)
                        </span>
                        <span className="rounded-full bg-saffron/30 px-2.5 py-0.5 text-[11px] font-bold text-char">
                          Test Mode
                        </span>
                      </div>
                      <p className="text-xs text-smoke">
                        Confirm payment below to place your order immediately and open your live order tracker.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleConfirmNonStripeOrder('TEST_CARD')}
                      className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-ember py-4 font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-cream shadow-xl shadow-ember/25 transition hover:bg-ember-dark disabled:opacity-50 cursor-pointer"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-5 w-5 animate-spin" />
                          Placing Order...
                        </>
                      ) : (
                        <>
                          <Lock className="h-5 w-5" />
                          Pay {formatAUD(totalCents)} &amp; Place Order
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Afterpay Panel — completely isolated; Card fields are unmounted */}
            {selectedMethod === 'AFTERPAY' && (
              <div className="space-y-4">
                {hasLiveStripe ? (
                  <StripeMethodPaymentPanel
                    publishableKey={stripePublishableKey}
                    method="AFTERPAY"
                    totalCents={totalCents}
                    billingDetails={billingDetails}
                    onEngageMethod={() => setMethodLocked(true)}
                    onInitializeIntent={() => initializeStripeIntent('AFTERPAY')}
                    onConfirmed={handleStripePaymentConfirmed}
                    onError={(msg) => setPaymentError(msg || null)}
                  />
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-[#8CE8CB] bg-[#B2FCE4]/25 p-4 text-sm text-char space-y-1">
                      <p className="font-bold">Afterpay (Test Mode)</p>
                      <p className="text-xs text-smoke">
                        4 interest-free instalments of {formatAUD(Math.round(totalCents / 4))}.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleConfirmNonStripeOrder('TEST_CARD')}
                      className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-char py-4 font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-[#B2FCE4] shadow-xl transition hover:bg-char-soft disabled:opacity-50 cursor-pointer"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-5 w-5 animate-spin" />
                          Confirming Afterpay...
                        </>
                      ) : (
                        <>
                          <Lock className="h-5 w-5" />
                          Continue with Afterpay · {formatAUD(totalCents)}
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}

            {paymentError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-chilli/30 bg-chilli/10 p-3.5 text-sm font-medium text-chilli"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{paymentError}</span>
              </div>
            )}

            {/* Payment Totals Summary Footer */}
            <div className="border-t border-border-warm pt-4 space-y-1.5 text-xs sm:text-sm">
              {surchargeCents > 0 && (
                <div className="flex justify-between text-smoke">
                  <span>Card Surcharge</span>
                  <span className="font-mono font-semibold text-char tabular-nums">
                    {formatAUD(surchargeCents)}
                  </span>
                </div>
              )}
              <div className="flex justify-between font-extrabold text-char text-base">
                <span>Amount Due (AUD)</span>
                <span className="font-mono text-xl tabular-nums">{formatAUD(totalCents)}</span>
              </div>
              {store.gstRegistered && showGstNote && (
                <p className="text-right text-xs text-smoke font-mono tabular-nums">
                  Includes GST of {formatAUD(gstCents)}
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
