import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST() {
  return NextResponse.json(
    { error: 'PayPal is no longer supported. Please use Stripe Card, Apple Pay, Google Pay, or Pay on Pickup.' },
    { status: 410 }
  );
}
