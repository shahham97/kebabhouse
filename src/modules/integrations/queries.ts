import 'server-only';
import { db } from '@/lib/db';
import { decryptSecret, maskSecretValue } from '@/lib/secrets';
import {
  INTEGRATION_PROVIDERS,
  type IntegrationProvider,
  type WebhookProviderSlug,
} from './types';

export interface IntegrationConfigDTO {
  provider: IntegrationProvider;
  slug: WebhookProviderSlug;
  displayName: string;
  tagline: string;
  recommended: boolean;
  webhookPath: string;
  signatureHeader: string;
  setupSteps: string[];
  enabled: boolean;
  autoAccept: boolean;
  externalStoreId: string;
  hasWebhookSecret: boolean;
  webhookSecretMasked: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  fallbackStationId: string | null;
  lastWebhookAt: string | null;
}

export interface MenuMappingDTO {
  id: string;
  provider: string;
  externalSku: string;
  externalName: string;
  variantId: string;
  variantLabel: string;
  sku: string;
  active: boolean;
  updatedAt: string;
}

export interface WebhookEventLogDTO {
  id: string;
  provider: string;
  eventId: string;
  eventType: string;
  status: string;
  orderId: string | null;
  errorMessage: string | null;
  receivedAt: string;
  processedAt: string | null;
}

export interface DeliveryIntegrationsPageData {
  storeId: string;
  storeName: string;
  appUrl: string;
  integrations: IntegrationConfigDTO[];
  stations: Array<{ id: string; code: string; name: string; color: string }>;
  variants: Array<{
    id: string;
    sku: string;
    label: string;
    priceCents: number;
  }>;
  mappings: MenuMappingDTO[];
  recentEvents: WebhookEventLogDTO[];
}

export async function getDeliveryIntegrationsPageData(
  storeId: string
): Promise<DeliveryIntegrationsPageData> {
  const [store, savedIntegrations, stations, variants, mappings, events] =
    await Promise.all([
      db.store.findUniqueOrThrow({
        where: { id: storeId },
        select: { id: true, name: true, defaultStationId: true },
      }),
      db.externalIntegration.findMany({
        where: { storeId },
      }),
      db.station.findMany({
        where: { storeId, active: true },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, code: true, name: true, color: true },
      }),
      db.variant.findMany({
        where: { active: true, product: { storeId, active: true } },
        include: { product: { select: { name: true } } },
        orderBy: [{ product: { name: 'asc' } }, { sortOrder: 'asc' }],
      }),
      db.externalMenuMapping.findMany({
        where: { storeId },
        include: {
          variant: {
            include: { product: { select: { name: true } } },
          },
        },
        orderBy: [{ provider: 'asc' }, { externalSku: 'asc' }],
      }),
      db.externalWebhookEvent.findMany({
        where: { storeId },
        orderBy: { receivedAt: 'desc' },
        take: 30,
      }),
    ]);

  const savedMap = new Map(savedIntegrations.map((i) => [i.provider, i]));

  const integrations: IntegrationConfigDTO[] = INTEGRATION_PROVIDERS.map((meta) => {
    const saved = savedMap.get(meta.code);
    const plainSecret = saved?.webhookSecretEnc ? decryptSecret(saved.webhookSecretEnc) : '';
    const plainApiKey = saved?.apiKeyEnc ? decryptSecret(saved.apiKeyEnc) : '';

    return {
      provider: meta.code,
      slug: meta.slug,
      displayName: saved?.displayName || meta.displayName,
      tagline: meta.tagline,
      recommended: Boolean(meta.recommended),
      webhookPath: meta.webhookPath,
      signatureHeader: meta.signatureHeader,
      setupSteps: [...meta.setupSteps],
      enabled: saved?.enabled ?? false,
      autoAccept: saved?.autoAccept ?? true,
      externalStoreId: saved?.externalStoreId ?? '',
      hasWebhookSecret: Boolean(plainSecret),
      webhookSecretMasked: plainSecret ? maskSecretValue(plainSecret) : '',
      hasApiKey: Boolean(plainApiKey),
      apiKeyMasked: plainApiKey ? maskSecretValue(plainApiKey) : '',
      fallbackStationId: saved?.fallbackStationId ?? store.defaultStationId ?? stations[0]?.id ?? null,
      lastWebhookAt: saved?.lastWebhookAt ? saved.lastWebhookAt.toISOString() : null,
    };
  });

  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  ).replace(/\/$/, '');

  return {
    storeId: store.id,
    storeName: store.name,
    appUrl,
    integrations,
    stations,
    variants: variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      label:
        v.name && v.name !== 'Regular' && v.name !== 'Standard'
          ? `${v.product.name} — ${v.name}`
          : v.product.name,
      priceCents: v.priceCents,
    })),
    mappings: mappings.map((m) => ({
      id: m.id,
      provider: m.provider,
      externalSku: m.externalSku,
      externalName: m.externalName,
      variantId: m.variantId,
      variantLabel:
        m.variant.name && m.variant.name !== 'Regular' && m.variant.name !== 'Standard'
          ? `${m.variant.product.name} — ${m.variant.name}`
          : m.variant.product.name,
      sku: m.variant.sku,
      active: m.active,
      updatedAt: m.updatedAt.toISOString(),
    })),
    recentEvents: events.map((e) => ({
      id: e.id,
      provider: e.provider,
      eventId: e.eventId,
      eventType: e.eventType,
      status: e.status,
      orderId: e.orderId,
      errorMessage: e.errorMessage,
      receivedAt: e.receivedAt.toISOString(),
      processedAt: e.processedAt ? e.processedAt.toISOString() : null,
    })),
  };
}
