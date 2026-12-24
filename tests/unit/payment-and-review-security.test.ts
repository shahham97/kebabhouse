import { describe, it, expect } from 'vitest';
import {
  constantTimeEqual,
  verifyStripePaymentIntentForOrder,
} from '@/modules/orders/payment-security';
import { renderOrderEmail } from '@/lib/email/templates';
import { webPaymentModeSchema } from '@/modules/storefront/schemas';
import { sanitizeErrorMessage } from '@/lib/errors';

describe('Stripe Payment Security Verification', () => {
  it('accepts a valid succeeded AUD PaymentIntent matching orderId and amount', () => {
    const res = verifyStripePaymentIntentForOrder({
      expectedOrderId: 'ord_123',
      expectedAmountCents: 3550,
      expectedCurrency: 'aud',
      piStatus: 'succeeded',
      piCurrency: 'aud',
      piAmountReceived: 3550,
      piMetadataOrderId: 'ord_123',
    });
    expect(res).toEqual({ ok: true, verifiedAmountCents: 3550 });
  });

  it('rejects underpayment / client-side price manipulation', () => {
    const res = verifyStripePaymentIntentForOrder({
      expectedOrderId: 'ord_123',
      expectedAmountCents: 3550,
      expectedCurrency: 'aud',
      piStatus: 'succeeded',
      piCurrency: 'aud',
      piAmountReceived: 100,
      piMetadataOrderId: 'ord_123',
    });
    expect(res.ok).toBe(false);
  });

  it('rejects currency mismatch', () => {
    const res = verifyStripePaymentIntentForOrder({
      expectedOrderId: 'ord_123',
      expectedAmountCents: 3550,
      expectedCurrency: 'aud',
      piStatus: 'succeeded',
      piCurrency: 'usd',
      piAmountReceived: 3550,
      piMetadataOrderId: 'ord_123',
    });
    expect(res.ok).toBe(false);
  });

  it('rejects cross-order metadata spoofing', () => {
    const res = verifyStripePaymentIntentForOrder({
      expectedOrderId: 'ord_123',
      expectedAmountCents: 3550,
      expectedCurrency: 'aud',
      piStatus: 'succeeded',
      piCurrency: 'aud',
      piAmountReceived: 3550,
      piMetadataOrderId: 'ord_OTHER',
    });
    expect(res.ok).toBe(false);
  });

  it('rejects non-succeeded PaymentIntent status', () => {
    const res = verifyStripePaymentIntentForOrder({
      expectedOrderId: 'ord_123',
      expectedAmountCents: 3550,
      expectedCurrency: 'aud',
      piStatus: 'requires_payment_method',
      piCurrency: 'aud',
      piAmountReceived: 0,
      piMetadataOrderId: 'ord_123',
    });
    expect(res.ok).toBe(false);
  });

  it('performs constant-time equality safely', () => {
    expect(constantTimeEqual('abc123', 'abc123')).toBe(true);
    expect(constantTimeEqual('abc123', 'abc124')).toBe(false);
    expect(constantTimeEqual('short', 'much-longer')).toBe(false);
    expect(constantTimeEqual('', '')).toBe(false);
  });

  it('enforces advance online payment modes only (excludes PAYPAL and CASH_ON_DELIVERY)', () => {
    expect(webPaymentModeSchema.safeParse('STRIPE').success).toBe(true);
    expect(webPaymentModeSchema.safeParse('TEST_CARD').success).toBe(true);
    expect(webPaymentModeSchema.safeParse('CASH_ON_DELIVERY').success).toBe(false);
    expect(webPaymentModeSchema.safeParse('PAYPAL').success).toBe(false);
  });
});

describe('Order Email Track Order Link', () => {
  it('generates ?t= tracking parameter for customer emails and admin subdomain for admin emails', () => {
    const baseOrder = {
      publicId: 'ord_abc123',
      number: '#SK-0042',
      channel: 'WEB',
      fulfilment: 'PICKUP',
      timing: 'ASAP',
      status: 'IN_KITCHEN',
      paymentStatus: 'PAID',
      customerName: 'Samira',
      customerPhone: '0412345678',
      customerEmail: 'samira@example.com.au',
      subtotalCents: 2500,
      discountCents: 0,
      deliveryFeeCents: 0,
      surchargeCents: 0,
      gstCents: 227,
      totalCents: 2500,
      trackingToken: 'tok_xyz789',
      items: [
        {
          productName: 'Lamb Doner Kebab',
          variantName: 'Regular',
          quantity: 1,
          lineTotalCents: 2500,
        },
      ],
    };
    const store = {
      name: 'Star Kebab House',
      phone: '(02) 5136 1143',
      email: 'support@starkebabhouse.com.au',
      address: 'Shop 9, 33 Hibberson Street, Gungahlin ACT 2912',
    };

    const customerMail = renderOrderEmail({
      event: 'RECEIVED',
      order: baseOrder,
      store,
      siteUrl: 'https://www.starkebabhouse.com.au',
      recipientRole: 'customer',
    });
    expect(customerMail.html).toContain('/order/ord_abc123?t=tok_xyz789');
    expect(customerMail.html).not.toContain('?token=');

    const adminMail = renderOrderEmail({
      event: 'RECEIVED',
      order: baseOrder,
      store,
      siteUrl: 'https://www.starkebabhouse.com.au',
      recipientRole: 'admin',
    });
    expect(adminMail.html).toContain('admin.starkebabhouse.com.au/orders');
  });
});

describe('Sophisticated Error Sanitization', () => {
  it('redacts environment variables, internal enums, equations, and exact numbers/amounts', () => {
    const cases = [
      'Add NEXT_PUBLIC_PAYPAL_CLIENT_ID in your environment',
      'RESEND_API_KEY not configured',
      'Order cannot accept online payment in status PENDING_PAYMENT',
      'Payment amount must be between $0.01 and balance due ($12.34)',
      'Price must be >= 0',
      'Underpayment detected: received 100 cents, expected 3550 cents',
      'Prisma P2002 unique constraint violation on column email',
      'String must contain at least 8 character(s)',
    ];
    for (const raw of cases) {
      const cleaned = sanitizeErrorMessage(raw, 'VALIDATION');
      expect(cleaned).not.toContain('NEXT_PUBLIC');
      expect(cleaned).not.toContain('RESEND_API_KEY');
      expect(cleaned).not.toContain('PENDING_PAYMENT');
      expect(cleaned).not.toContain('Prisma');
      expect(cleaned).not.toContain('>=');
      expect(cleaned).not.toMatch(/\d/);
      expect(cleaned.length).toBeGreaterThan(10);
    }
  });

  it('preserves clean, human-friendly messages without internal leaks', () => {
    const clean = 'Please enter a valid email address.';
    expect(sanitizeErrorMessage(clean, 'VALIDATION')).toBe(clean);
  });
});
