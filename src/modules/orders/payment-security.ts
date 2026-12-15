import crypto from 'crypto';

/**
 * Constant-time string comparison to prevent timing attacks on tracking tokens & secrets.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface StripePaymentVerificationInput {
  expectedOrderId: string;
  expectedAmountCents: number;
  expectedCurrency?: string;
  piStatus: string;
  piCurrency?: string | null;
  piAmountReceived?: number | null;
  piAmount?: number | null;
  piMetadataOrderId?: string | null;
}

export type StripePaymentVerificationResult =
  | { ok: true; verifiedAmountCents: number }
  | { ok: false; reason: string };

/**
 * Strictly verifies a Stripe PaymentIntent against the server-side Order record
 * to prevent currency mismatches, client-side amount tampering, or cross-order spoofing.
 */
export function verifyStripePaymentIntentForOrder(
  input: StripePaymentVerificationInput
): StripePaymentVerificationResult {
  const expectedCurrency = (input.expectedCurrency || 'aud').toLowerCase();
  const actualCurrency = (input.piCurrency || '').toLowerCase();

  if (input.piStatus !== 'succeeded') {
    return { ok: false, reason: `PaymentIntent status is ${input.piStatus}, expected succeeded` };
  }

  if (!input.piMetadataOrderId || input.piMetadataOrderId !== input.expectedOrderId) {
    return { ok: false, reason: 'PaymentIntent metadata orderId does not match target order' };
  }

  if (!actualCurrency || actualCurrency !== expectedCurrency) {
    return {
      ok: false,
      reason: `Payment currency mismatch: got ${actualCurrency || 'none'}, expected ${expectedCurrency}`,
    };
  }

  const paidCents =
    typeof input.piAmountReceived === 'number' && input.piAmountReceived > 0
      ? input.piAmountReceived
      : typeof input.piAmount === 'number'
        ? input.piAmount
        : 0;

  if (paidCents <= 0) {
    return { ok: false, reason: 'Payment amount must be greater than zero' };
  }

  if (paidCents < input.expectedAmountCents) {
    return {
      ok: false,
      reason: `Underpayment detected: received ${paidCents} cents, expected ${input.expectedAmountCents} cents`,
    };
  }

  return { ok: true, verifiedAmountCents: paidCents };
}
