import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { decryptSecret } from '@/lib/secrets';
import {
  parseExternalWebhook,
  verifyWebhookSignature,
} from '@/modules/integrations/adapters';
import { ingestExternalOrder } from '@/modules/integrations/service';
import {
  resolveProviderFromSlug,
  type IntegrationProvider,
} from '@/modules/integrations/types';

export const dynamic = 'force-dynamic';

function extractSignatureHeader(
  req: NextRequest,
  provider: IntegrationProvider
): string | null {
  switch (provider) {
    case 'SQUARE_BRIDGE':
      return (
        req.headers.get('x-square-hmacsha256-signature') ??
        req.headers.get('x-signature')
      );
    case 'DELIVERECT':
      return (
        req.headers.get('x-deliverect-signature') ??
        req.headers.get('x-signature')
      );
    case 'DOSHII':
      return (
        req.headers.get('doshii-signature') ??
        req.headers.get('x-doshii-signature') ??
        req.headers.get('x-signature')
      );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider: providerSlug } = await context.params;
  const provider = resolveProviderFromSlug(providerSlug);
  if (!provider) {
    return NextResponse.json(
      { ok: false, error: `Unknown delivery webhook provider: ${providerSlug}` },
      { status: 404 }
    );
  }

  const rawBody = await req.text();
  if (!rawBody.trim()) {
    return NextResponse.json(
      { ok: false, error: 'Empty webhook payload' },
      { status: 400 }
    );
  }

  let payload: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return NextResponse.json(
        { ok: false, error: 'Webhook body must be a JSON object' },
        { status: 400 }
      );
    }
    payload = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid JSON payload' },
      { status: 400 }
    );
  }

  // Locate enabled integration for this provider (prefer matching externalStoreId if present)
  const integrations = await db.externalIntegration.findMany({
    where: { provider, enabled: true },
    orderBy: { createdAt: 'asc' },
  });

  if (integrations.length === 0) {
    return NextResponse.json(
      { ok: false, error: `Integration ${provider} is not enabled` },
      { status: 404 }
    );
  }

  const payloadLocationId =
    typeof payload.merchant_id === 'string'
      ? payload.merchant_id
      : typeof payload.location === 'string'
        ? payload.location
        : typeof payload.locationId === 'string'
          ? payload.locationId
          : '';

  const integration =
    (payloadLocationId
      ? integrations.find(
          (i) =>
            i.externalStoreId.trim().toLowerCase() ===
            payloadLocationId.trim().toLowerCase()
        )
      : undefined) ?? integrations[0]!;

  // Verify HMAC-SHA256 webhook signature
  const secret = integration.webhookSecretEnc
    ? decryptSecret(integration.webhookSecretEnc)
    : '';
  const signature = extractSignatureHeader(req, provider);

  if (!secret) {
    return NextResponse.json(
      { ok: false, error: 'Webhook secret is not configured for this integration' },
      { status: 401 }
    );
  }

  const notificationUrl = req.nextUrl.toString();
  const valid = verifyWebhookSignature({
    provider,
    rawBody,
    signature,
    secret,
    notificationUrl,
  });

  if (!valid) {
    return NextResponse.json(
      { ok: false, error: 'Invalid webhook signature' },
      { status: 401 }
    );
  }

  try {
    const normalized = parseExternalWebhook(provider, payload);
    const result = await ingestExternalOrder({
      storeId: integration.storeId,
      normalized,
      fallbackStationId: integration.fallbackStationId,
    });

    return NextResponse.json(
      {
        ok: true,
        provider,
        channel: result.channel,
        orderId: result.orderId,
        orderNumber: result.orderNumber,
        externalDisplayId: result.externalDisplayId,
        deduplicated: result.deduplicated,
        unmappedCount: result.unmappedCount,
      },
      { status: 200 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to ingest external order';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
