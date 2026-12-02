import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('server-only', () => ({}));

import { signTrackingToken } from '@/lib/auth';

const mockCreatePaymentIntent = vi.fn();
const mockOrderFindUnique = vi.fn();
const mockStripeEventCreate = vi.fn();
const mockConfirmWebOrderPayment = vi.fn();

vi.mock('stripe', () => {
  return {
    default: vi.fn().mockImplementation(() => ({
      paymentIntents: {
        create: mockCreatePaymentIntent,
      },
      webhooks: {
        constructEvent: vi.fn(),
      },
    })),
  };
});

vi.mock('@/lib/db', () => ({
  db: {
    order: {
      findUnique: (...args: unknown[]) => mockOrderFindUnique(...args),
    },
    stripeEvent: {
      create: (...args: unknown[]) => mockStripeEventCreate(...args),
    },
  },
}));

vi.mock('@/modules/orders/service', () => ({
  confirmWebOrderPayment: (...args: unknown[]) => mockConfirmWebOrderPayment(...args),
}));

describe('POST /api/payments/stripe/intent', () => {
  const originalStripeKey = process.env.STRIPE_SECRET_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.STRIPE_SECRET_KEY = 'sk_test_mock_key';
  });

  afterEach(() => {
    process.env.STRIPE_SECRET_KEY = originalStripeKey;
  });

  it('creates an AUD PaymentIntent with automatic_payment_methods enabled using server-side order total', async () => {
    const publicId = 'ord_test12345678';
    const token = signTrackingToken(publicId);

    mockOrderFindUnique.mockResolvedValue({
      id: 'order_db_1',
      publicId,
      number: '#SK-0042',
      status: 'PENDING_PAYMENT',
      paymentStatus: 'UNPAID',
      totalCents: 3250,
      customerEmail: 'customer@example.com.au',
      customerName: 'Charlotte Taylor',
    });

    mockCreatePaymentIntent.mockResolvedValue({
      id: 'pi_3abc123',
      client_secret: 'pi_3abc123_secret_xyz',
      amount: 3250,
      currency: 'aud',
    });

    const { POST } = await import('@/app/api/payments/stripe/intent/route');
    const req = new NextRequest('http://localhost:3000/api/payments/stripe/intent', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ publicId, trackingToken: token }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({
      clientSecret: 'pi_3abc123_secret_xyz',
      paymentIntentId: 'pi_3abc123',
      amountCents: 3250,
      currency: 'aud',
    });
    expect(mockCreatePaymentIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 3250,
        currency: 'aud',
        automatic_payment_methods: { enabled: true },
        metadata: expect.objectContaining({
          orderId: 'order_db_1',
          publicId,
          orderNumber: '#SK-0042',
        }),
      }),
      expect.objectContaining({
        idempotencyKey: 'pi_order_db_1_3250',
      })
    );
  });

  it('rejects requests with an invalid trackingToken (403)', async () => {
    const publicId = 'ord_test12345678';
    mockOrderFindUnique.mockResolvedValue({
      id: 'order_db_1',
      publicId,
      number: '#SK-0042',
      status: 'PENDING_PAYMENT',
      paymentStatus: 'UNPAID',
      totalCents: 3250,
    });

    const { POST } = await import('@/app/api/payments/stripe/intent/route');
    const req = new NextRequest('http://localhost:3000/api/payments/stripe/intent', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ publicId, trackingToken: 'forged_token' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(mockCreatePaymentIntent).not.toHaveBeenCalled();
  });

  it('returns 503 when STRIPE_SECRET_KEY is not configured', async () => {
    process.env.STRIPE_SECRET_KEY = '';
    const { POST } = await import('@/app/api/payments/stripe/intent/route');
    const req = new NextRequest('http://localhost:3000/api/payments/stripe/intent', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ publicId: 'ord_1', trackingToken: 'tok' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(503);
  });
});

describe('POST /api/stripe/webhook (Afterpay, Wallets, Cards)', () => {
  const originalSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const originalKey = process.env.STRIPE_SECRET_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.STRIPE_WEBHOOK_SECRET = '';
    process.env.STRIPE_SECRET_KEY = '';
  });

  afterEach(() => {
    process.env.STRIPE_WEBHOOK_SECRET = originalSecret;
    process.env.STRIPE_SECRET_KEY = originalKey;
  });

  it('confirms Afterpay payment_intent.succeeded with Afterpay label idempotently', async () => {
    mockStripeEventCreate.mockResolvedValue({ id: 'evt_afterpay_1', type: 'payment_intent.succeeded' });
    mockConfirmWebOrderPayment.mockResolvedValue({ id: 'order_db_1', status: 'IN_KITCHEN' });

    const { POST } = await import('@/app/api/stripe/webhook/route');
    const req = new NextRequest('http://localhost:3000/api/stripe/webhook', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        id: 'evt_afterpay_1',
        type: 'payment_intent.succeeded',
        data: {
          object: {
            id: 'pi_afterpay_99',
            amount_received: 4800,
            metadata: { orderId: 'order_db_1' },
            charges: {
              data: [
                {
                  payment_method_details: {
                    type: 'afterpay_clearpay',
                  },
                },
              ],
            },
          },
        },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockConfirmWebOrderPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: 'order_db_1',
        amountCents: 4800,
        stripePiId: 'pi_afterpay_99',
        cardBrand: 'Afterpay',
        cardLast4: '',
        idempotencyKey: 'stripe:pi_afterpay_99',
      })
    );
  });
});
