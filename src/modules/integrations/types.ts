export type IntegrationProvider = 'SQUARE_BRIDGE' | 'DELIVERECT' | 'DOSHII';

export type ExternalChannel = 'UBER_EATS' | 'DOORDASH';

export type WebhookProviderSlug = 'square' | 'deliverect' | 'doshii';

export const PROVIDER_SLUG_TO_CODE: Record<WebhookProviderSlug, IntegrationProvider> = {
  square: 'SQUARE_BRIDGE',
  deliverect: 'DELIVERECT',
  doshii: 'DOSHII',
};

export const PROVIDER_CODE_TO_SLUG: Record<IntegrationProvider, WebhookProviderSlug> = {
  SQUARE_BRIDGE: 'square',
  DELIVERECT: 'deliverect',
  DOSHII: 'doshii',
};

export interface ProviderMeta {
  code: IntegrationProvider;
  slug: WebhookProviderSlug;
  displayName: string;
  tagline: string;
  recommended?: boolean;
  webhookPath: string;
  signatureHeader: string;
  setupSteps: string[];
}

export const INTEGRATION_PROVIDERS: readonly ProviderMeta[] = [
  {
    code: 'SQUARE_BRIDGE',
    slug: 'square',
    displayName: 'Square Bridge (Uber Eats & DoorDash)',
    tagline: 'Fastest AU setup — connect Uber Eats & DoorDash into Square, forward webhooks here.',
    recommended: true,
    webhookPath: '/api/webhooks/delivery/square',
    signatureHeader: 'x-square-hmacsha256-signature',
    setupSteps: [
      'Connect Uber Eats and DoorDash inside your Square Dashboard (Apps → Delivery).',
      'In Square Developer Console, add a webhook subscription for order.created and order.updated.',
      'Paste the webhook URL above and copy the Square Signature Key into the Webhook Secret field.',
    ],
  },
  {
    code: 'DELIVERECT',
    slug: 'deliverect',
    displayName: 'Deliverect Generic POS',
    tagline: 'Unified aggregator for Uber Eats, DoorDash & Menulog with rich SKU/PLU mapping.',
    webhookPath: '/api/webhooks/delivery/deliverect',
    signatureHeader: 'x-deliverect-signature',
    setupSteps: [
      'In Deliverect POS settings, set the Order Webhook URL to the endpoint above.',
      'Copy your Deliverect Location ID into External Store ID and HMAC secret into Webhook Secret.',
      'Map Deliverect PLUs to your Star Kebab menu variants below.',
    ],
  },
  {
    code: 'DOSHII',
    slug: 'doshii',
    displayName: 'Doshii AU POS Middleware',
    tagline: 'Australian hospitality middleware connecting Uber Eats & DoorDash directly to KDS.',
    webhookPath: '/api/webhooks/delivery/doshii',
    signatureHeader: 'doshii-signature',
    setupSteps: [
      'Register your Star Kebab location in Doshii and point order webhooks to the URL above.',
      'Enter your Doshii Location ID and Webhook Signing Secret below.',
      'Enable the integration and send a test order to verify KDS routing.',
    ],
  },
] as const;

export function resolveProviderFromSlug(slug: string): IntegrationProvider | null {
  const normalized = slug.trim().toLowerCase() as WebhookProviderSlug;
  return PROVIDER_SLUG_TO_CODE[normalized] ?? null;
}

export interface NormalizedExternalModifier {
  groupName: string;
  optionName: string;
  priceDeltaCents: number;
}

export interface NormalizedExternalOrderItem {
  externalSku: string;
  externalName: string;
  variantName?: string;
  quantity: number;
  unitPriceCents: number;
  notes?: string;
  modifiers: NormalizedExternalModifier[];
}

export interface NormalizedExternalOrder {
  provider: IntegrationProvider;
  channel: ExternalChannel;
  eventId: string;
  eventType: string;
  externalOrderId: string;
  externalDisplayId: string;
  externalStatus: string;
  fulfilment: 'DELIVERY' | 'PICKUP';
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string | null;
  deliverySuburb?: string | null;
  deliveryPostcode?: string | null;
  notes: string;
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  promisedAt?: Date | null;
  items: NormalizedExternalOrderItem[];
  rawPayload: Record<string, unknown>;
}
