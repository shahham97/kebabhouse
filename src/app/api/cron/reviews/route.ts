import { NextRequest, NextResponse } from 'next/server';
import { processDueReviewInvites } from '@/modules/reviews/service';
import { constantTimeEqual } from '@/modules/orders/payment-security';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Dispatches due scheduled review request emails (15–30 min after delivery/pickup).
 * Protected by INTERNAL_JOB_SECRET.
 */
export async function POST(req: NextRequest) {
  const secret = (process.env.INTERNAL_JOB_SECRET || '').trim();
  if (secret) {
    const authHeader = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    const headerSecret = (req.headers.get('x-job-secret') || '').trim();
    if (!constantTimeEqual(authHeader, secret) && !constantTimeEqual(headerSecret, secret)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'Service temporarily unavailable' }, { status: 503 });
  }

  const result = await processDueReviewInvites(30);
  return NextResponse.json({ ok: true, ...result });
}
