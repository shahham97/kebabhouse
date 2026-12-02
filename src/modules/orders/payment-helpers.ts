export type WebPaymentMode = 'CASH_ON_DELIVERY' | 'STRIPE' | 'PAYPAL' | 'TEST_CARD';

export interface PaymentLike {
  method: string;
  status: string;
  reference?: string | null;
}

export interface OrderCashCheckInput {
  paymentStatus: string;
  fulfilment: string;
  payments?: PaymentLike[];
}

/**
 * Returns true if an unpaid order has a pending Cash on Delivery / Pay on Pickup intent.
 */
export function isCashToCollectOrder(order: OrderCashCheckInput): boolean {
  if (order.paymentStatus === 'PAID' || order.paymentStatus === 'REFUNDED') {
    return false;
  }
  if (!order.payments || order.payments.length === 0) {
    return false;
  }
  return order.payments.some(
    (p) =>
      p.method === 'CASH' &&
      p.status === 'PENDING' &&
      (p.reference === 'CASH_ON_DELIVERY' || p.reference === 'PAY_ON_PICKUP' || !p.reference)
  );
}

/**
 * Human-readable cash collection badge text for Till, KDS, Admin, and Order Tracker.
 */
export function getCashCollectionLabel(fulfilment: string): string {
  if (fulfilment === 'DELIVERY') return 'Collect Cash on Delivery';
  if (fulfilment === 'PICKUP') return 'Collect Cash on Pickup';
  return 'Collect Cash';
}

export interface StripePaymentMethodDetailsLike {
  type?: string | null;
  card?: {
    brand?: string | null;
    last4?: string | null;
    wallet?: {
      type?: string | null;
    } | null;
  } | null;
}

function capitalize(str: string): string {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Extracts a clean display brand + last4 from Stripe charge payment_method_details,
 * covering Cards, Apple Pay, Google Pay, Link, and Afterpay.
 */
export function extractStripePaymentLabel(
  details?: StripePaymentMethodDetailsLike | null
): { brand: string; last4: string } {
  if (!details) return { brand: 'Card', last4: '' };

  if (details.type === 'afterpay_clearpay') {
    return { brand: 'Afterpay', last4: '' };
  }
  if (details.type === 'link') {
    return { brand: 'Stripe Link', last4: '' };
  }

  const cardBrand = details.card?.brand ? capitalize(details.card.brand) : 'Card';
  const last4 = details.card?.last4 ?? '';
  const walletType = details.card?.wallet?.type;

  if (walletType === 'apple_pay') {
    return { brand: `Apple Pay (${cardBrand})`, last4 };
  }
  if (walletType === 'google_pay') {
    return { brand: `Google Pay (${cardBrand})`, last4 };
  }

  return { brand: cardBrand, last4 };
}
