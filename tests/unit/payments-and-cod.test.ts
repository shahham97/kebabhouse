import { describe, expect, it } from 'vitest';
import { calculateOrderPricing, type PricingLineInput } from '@/modules/orders/pricing';
import { placeWebOrderSchema } from '@/modules/storefront/schemas';
import {
  isCashToCollectOrder,
  getCashCollectionLabel,
  extractStripePaymentLabel,
} from '@/modules/orders/payment-helpers';

function makeLine(overrides: Partial<PricingLineInput> = {}): PricingLineInput {
  return {
    productId: 'prod_kebab',
    productName: 'Signature Charcoal Kebab',
    variantId: 'var_reg',
    variantName: 'Regular',
    basePriceCents: 2000,
    taxCode: 'GST',
    stationId: 'st_kebab',
    stationName: 'Kebab Station',
    quantity: 1,
    modifiers: [],
    ...overrides,
  };
}

describe('Payment Mode Pricing (CASH_ON_DELIVERY vs Online)', () => {
  it('skips cardSurchargeBps when paymentMode is CASH_ON_DELIVERY', () => {
    const result = calculateOrderPricing([makeLine({ basePriceCents: 2000, quantity: 2 })], {
      deliveryFeeCents: 500,
      cardSurchargeBps: 150, // 1.50%
      paymentMode: 'CASH_ON_DELIVERY',
      gstRatePct: 10,
      gstRegistered: true,
    });

    // subtotal 4000 + delivery 500 = 4500; $0 card surcharge
    expect(result.surchargeCents).toBe(0);
    expect(result.totalCents).toBe(4500);
  });

  it('retains holidaySurchargeBps while skipping cardSurchargeBps for CASH_ON_DELIVERY', () => {
    const result = calculateOrderPricing([makeLine({ basePriceCents: 2000, quantity: 1 })], {
      deliveryFeeCents: 0,
      cardSurchargeBps: 150,
      holidaySurchargeBps: 1000, // 10% public holiday surcharge
      paymentMode: 'CASH_ON_DELIVERY',
      gstRatePct: 10,
      gstRegistered: true,
    });

    // 10% of 2000 = 200, card surcharge skipped
    expect(result.surchargeCents).toBe(200);
    expect(result.totalCents).toBe(2200);
  });

  it('applies cardSurchargeBps for STRIPE, PAYPAL, and TEST_CARD', () => {
    for (const mode of ['STRIPE', 'PAYPAL', 'TEST_CARD'] as const) {
      const result = calculateOrderPricing([makeLine({ basePriceCents: 2000, quantity: 1 })], {
        deliveryFeeCents: 0,
        cardSurchargeBps: 150, // 1.50% of 2000 = 30 cents
        paymentMode: mode,
      });
      expect(result.surchargeCents).toBe(30);
      expect(result.totalCents).toBe(2030);
    }
  });
});

describe('placeWebOrderSchema paymentMode validation', () => {
  const basePayload = {
    fulfilment: 'DELIVERY' as const,
    timing: 'ASAP' as const,
    customerName: 'Charlotte Taylor',
    customerPhone: '0412 345 678',
    customerEmail: 'charlotte@example.com.au',
    deliveryAddress: '148 King St',
    deliverySuburb: 'Newtown',
    deliveryPostcode: '2042',
    idempotencyKey: 'idem_12345678',
    items: [{ variantId: 'var_1', quantity: 1, modifierOptionIds: [] }],
  };

  it('accepts CASH_ON_DELIVERY, STRIPE, PAYPAL, and TEST_CARD', () => {
    for (const mode of ['CASH_ON_DELIVERY', 'STRIPE', 'PAYPAL', 'TEST_CARD'] as const) {
      const parsed = placeWebOrderSchema.safeParse({ ...basePayload, paymentMode: mode });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.paymentMode).toBe(mode);
      }
    }
  });

  it('rejects unsupported payment modes', () => {
    const parsed = placeWebOrderSchema.safeParse({ ...basePayload, paymentMode: 'CRYPTO' });
    expect(parsed.success).toBe(false);
  });
});

describe('Cash-on-Delivery / Pay-on-Pickup staff helpers', () => {
  it('detects unpaid orders with a PENDING CASH payment intent', () => {
    expect(
      isCashToCollectOrder({
        paymentStatus: 'UNPAID',
        fulfilment: 'DELIVERY',
        payments: [{ method: 'CASH', status: 'PENDING', reference: 'CASH_ON_DELIVERY' }],
      })
    ).toBe(true);

    // Already paid -> no longer cash to collect
    expect(
      isCashToCollectOrder({
        paymentStatus: 'PAID',
        fulfilment: 'DELIVERY',
        payments: [{ method: 'CASH', status: 'SUCCEEDED', reference: 'CASH_ON_DELIVERY' }],
      })
    ).toBe(false);

    // Unpaid online Stripe order with no CASH pending intent -> not COD
    expect(
      isCashToCollectOrder({
        paymentStatus: 'UNPAID',
        fulfilment: 'DELIVERY',
        payments: [],
      })
    ).toBe(false);
  });

  it('formats fulfilment-appropriate cash collection badges', () => {
    expect(getCashCollectionLabel('DELIVERY')).toBe('Collect Cash on Delivery');
    expect(getCashCollectionLabel('PICKUP')).toBe('Collect Cash on Pickup');
    expect(getCashCollectionLabel('DINE_IN')).toBe('Collect Cash');
  });
});

describe('Stripe Payment Method Label Extraction', () => {
  it('detects Afterpay, Apple Pay, Google Pay, and Card brands cleanly', () => {
    expect(
      extractStripePaymentLabel({
        type: 'afterpay_clearpay',
      })
    ).toEqual({ brand: 'Afterpay', last4: '' });

    expect(
      extractStripePaymentLabel({
        type: 'card',
        card: { brand: 'visa', last4: '4242', wallet: { type: 'apple_pay' } },
      })
    ).toEqual({ brand: 'Apple Pay (Visa)', last4: '4242' });

    expect(
      extractStripePaymentLabel({
        type: 'card',
        card: { brand: 'mastercard', last4: '5555', wallet: { type: 'google_pay' } },
      })
    ).toEqual({ brand: 'Google Pay (Mastercard)', last4: '5555' });

    expect(
      extractStripePaymentLabel({
        type: 'card',
        card: { brand: 'amex', last4: '1001' },
      })
    ).toEqual({ brand: 'Amex', last4: '1001' });
  });
});
