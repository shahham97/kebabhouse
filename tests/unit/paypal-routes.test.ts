import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('server-only', () => ({}));

import { signTrackingToken } from '@/lib/auth';

const mockOrderFindUnique = vi.fn();
const mockConfirmWebOrderPayment = vi.fn();
const mockFetch = vi.fn();

vi.mock('@/lib/db', () => ({
  db: {
    order: {
      findUnique: (...args: unknown[]) => mockOrderFindUnique(...args),
    },
  },
}));

vi.mock('@/modules/orders/service', () => ({
  confirmWebOrderPayment: (...args: unknown[]) => mockConfirmWebOrderPayment(...args),
}));

describe('PayPal Checkout API Routes (create & capture)', () => {
  const origClientId = process.env.PAYPAL_CLIENT_ID;
  const origPublicClientId = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID;
  const origSecret = process.env.PAYPAL_CLIENT_SECRET;
  const origEnv = process.env.PAYPAL_ENV;
  const origGlobalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.PAYPAL_CLIENT_ID = 'paypal_test_client_id';
    process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID = 'paypal_test_client_id';
    process.env.PAYPAL_CLIENT_SECRET = 'paypal_test_secret';
    process.env.PAYPAL_ENV = 'sandbox';
    globalThis.fetch = mockFetch as unknown as typeof fetch;
  });

  afterEach(() => {
    process.env.PAYPAL_CLIENT_ID = origClientId;
    process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID = origPublicClientId;
    process.env.PAYPAL_CLIENT_SECRET = origSecret;
    process.env.PAYPAL_ENV = origEnv;
    globalThis.fetch = origGlobalFetch;
  });

  it('POST /api/payments/paypal/create creates an AUD PayPal order with server-side total', async () => {
    const publicId = 'ord_pp_12345678';
    const trackingToken = signTrackingToken(publicId);

    mockOrderFindUnique.mockResolvedValue({
      id: 'order_pp_1',
      publicId,
      number: '#SK-0099',
      status: 'PENDING_PAYMENT',
      paymentStatus: 'UNPAID',
      totalCents: 2450,
    });

    mockFetch
      // 1. OAuth token
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'pp_tok_123' }), { status: 200 })
      )
      // 2. Create PayPal order
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'PP_ORDER_987', status: 'CREATED' }), { status: 201 })
      );

    const { POST } = await import('@/app/api/payments/paypal/create/route');
    const req = new NextRequest('http://localhost:3000/api/payments/paypal/create', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ publicId, trackingToken }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({
      paypalOrderId: 'PP_ORDER_987',
      status: 'CREATED',
    });

    // Verify sandbox URL and AUD amount "24.50"
    const [, createCallInit] = mockFetch.mock.calls[1] as [string, RequestInit];
    expect(mockFetch.mock.calls[1]?.[0]).toBe('https://api-m.sandbox.paypal.com/v2/checkout/orders');
    const sentPayload = JSON.parse(String(createCallInit.body));
    expect(sentPayload.purchase_units[0].amount).toEqual({
      currency_code: 'AUD',
      value: '24.50',
    });
  });

  it('POST /api/payments/paypal/create returns 503 when PayPal credentials are missing', async () => {
    process.env.PAYPAL_CLIENT_ID = '';
    process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID = '';
    process.env.PAYPAL_CLIENT_SECRET = '';

    const { POST } = await import('@/app/api/payments/paypal/create/route');
    const req = new NextRequest('http://localhost:3000/api/payments/paypal/create', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ publicId: 'ord_1', trackingToken: 'tok_12345678' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(503);
  });

  it('POST /api/payments/paypal/capture records PAYPAL payment and marks order PAID via confirmWebOrderPayment', async () => {
    const publicId = 'ord_pp_12345678';
    const trackingToken = signTrackingToken(publicId);

    mockOrderFindUnique.mockResolvedValue({
      id: 'order_pp_1',
      publicId,
      number: '#SK-0099',
      status: 'PENDING_PAYMENT',
      paymentStatus: 'UNPAID',
      totalCents: 2450,
    });

    mockFetch
      // 1. OAuth token
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'pp_tok_123' }), { status: 200 })
      )
      // 2. Capture order
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'PP_ORDER_987',
            status: 'COMPLETED',
            purchase_units: [
              {
                payments: {
                  captures: [{ id: 'CAP_555666', status: 'COMPLETED' }],
                },
              },
            ],
          }),
          { status: 201 }
        )
      );

    mockConfirmWebOrderPayment.mockResolvedValue({
      id: 'order_pp_1',
      publicId,
      status: 'IN_KITCHEN',
      paymentStatus: 'PAID',
    });

    const { POST } = await import('@/app/api/payments/paypal/capture/route');
    const req = new NextRequest('http://localhost:3000/api/payments/paypal/capture', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ paypalOrderId: 'PP_ORDER_987', publicId, trackingToken }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({
      ok: true,
      orderId: 'order_pp_1',
      publicId,
      paymentStatus: 'PAID',
      captureId: 'CAP_555666',
    });
    expect(mockConfirmWebOrderPayment).toHaveBeenCalledWith({
      orderId: 'order_pp_1',
      amountCents: 2450,
      method: 'PAYPAL',
      providerRef: 'CAP_555666',
      actorName: 'PayPal Checkout',
      idempotencyKey: 'paypal:CAP_555666',
    });
  });

  it('POST /api/payments/paypal/capture rejects forged trackingToken with 403', async () => {
    const publicId = 'ord_pp_12345678';
    mockOrderFindUnique.mockResolvedValue({
      id: 'order_pp_1',
      publicId,
      number: '#SK-0099',
      status: 'PENDING_PAYMENT',
      paymentStatus: 'UNPAID',
      totalCents: 2450,
    });

    const { POST } = await import('@/app/api/payments/paypal/capture/route');
    const req = new NextRequest('http://localhost:3000/api/payments/paypal/capture', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        paypalOrderId: 'PP_ORDER_987',
        publicId,
        trackingToken: 'bad_token_12345',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(mockConfirmWebOrderPayment).not.toHaveBeenCalled();
  });
});
