import crypto from 'crypto';
import {
  type ExternalChannel,
  type IntegrationProvider,
  type NormalizedExternalModifier,
  type NormalizedExternalOrder,
  type NormalizedExternalOrderItem,
} from './types';

function timingSafeCompare(expected: string, actual: string): boolean {
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(actual, 'utf8');
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Verifies an incoming webhook HMAC-SHA256 signature using constant-time comparison.
 */
export function verifyWebhookSignature(args: {
  provider: IntegrationProvider;
  rawBody: string;
  signature: string | null | undefined;
  secret: string | null | undefined;
  notificationUrl?: string;
}): boolean {
  const secret = (args.secret ?? '').trim();
  const rawSig = (args.signature ?? '').trim();
  if (!secret || !rawSig) return false;

  const cleanedSig = rawSig.replace(/^sha256=/i, '').trim();

  if (args.provider === 'SQUARE_BRIDGE') {
    // Official Square spec: Base64(HMAC-SHA256(secret, notificationUrl + rawBody))
    if (args.notificationUrl) {
      const squareExpected = crypto
        .createHmac('sha256', secret)
        .update(`${args.notificationUrl}${args.rawBody}`, 'utf8')
        .digest('base64');
      if (timingSafeCompare(squareExpected, cleanedSig)) {
        return true;
      }
    }
    // Also support body-only HMAC-SHA256 (base64 or hex) for simplified bridges
    const bodyBase64 = crypto
      .createHmac('sha256', secret)
      .update(args.rawBody, 'utf8')
      .digest('base64');
    if (timingSafeCompare(bodyBase64, cleanedSig)) {
      return true;
    }
    const bodyHex = crypto
      .createHmac('sha256', secret)
      .update(args.rawBody, 'utf8')
      .digest('hex');
    return timingSafeCompare(bodyHex, cleanedSig.toLowerCase());
  }

  // Deliverect & Doshii: HMAC-SHA256(secret, rawBody) in hex (or base64)
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(args.rawBody, 'utf8')
    .digest('hex');
  if (timingSafeCompare(expectedHex, cleanedSig.toLowerCase())) {
    return true;
  }

  const expectedBase64 = crypto
    .createHmac('sha256', secret)
    .update(args.rawBody, 'utf8')
    .digest('base64');
  return timingSafeCompare(expectedBase64, cleanedSig);
}

/**
 * Generates a valid HMAC-SHA256 signature for testing or outbound webhook signing.
 */
export function computeWebhookSignature(args: {
  provider: IntegrationProvider;
  rawBody: string;
  secret: string;
  notificationUrl?: string;
}): string {
  if (args.provider === 'SQUARE_BRIDGE') {
    const input = args.notificationUrl
      ? `${args.notificationUrl}${args.rawBody}`
      : args.rawBody;
    return crypto.createHmac('sha256', args.secret).update(input, 'utf8').digest('base64');
  }
  return crypto.createHmac('sha256', args.secret).update(args.rawBody, 'utf8').digest('hex');
}

export function detectExternalChannel(
  ...hints: Array<string | number | null | undefined>
): ExternalChannel | null {
  for (const raw of hints) {
    if (raw === null || raw === undefined) continue;
    if (typeof raw === 'number') {
      // Deliverect channel IDs: 7 / 20 = Uber Eats, 14 / 10 = DoorDash
      if (raw === 7 || raw === 20) return 'UBER_EATS';
      if (raw === 14 || raw === 10) return 'DOORDASH';
      continue;
    }
    const s = raw.trim().toLowerCase();
    if (!s) continue;
    if (
      s.includes('uber') ||
      s === 'ue' ||
      s === 'ubereats' ||
      s === 'uber_eats' ||
      s === '7' ||
      s === '20'
    ) {
      return 'UBER_EATS';
    }
    if (
      s.includes('doordash') ||
      s.includes('door dash') ||
      s.includes('door_dash') ||
      s === 'dd' ||
      s === '14' ||
      s === '10'
    ) {
      return 'DOORDASH';
    }
  }
  return null;
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function asArray(val: unknown): unknown[] {
  return Array.isArray(val) ? val : [];
}

function asString(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return fallback;
}

function asInt(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.round(val);
  if (typeof val === 'string') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return Math.round(parsed);
  }
  return fallback;
}

function parseOptionalDate(val: unknown): Date | null {
  if (!val) return null;
  const str = asString(val);
  if (!str) return null;
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

function deriveShortDisplayId(externalOrderId: string, preferred?: string): string {
  const clean = (preferred ?? '').trim();
  if (clean) return clean.slice(0, 24);
  const compact = externalOrderId.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return compact.slice(-5) || 'EXT01';
}

/**
 * Parses Square Orders API webhook (`order.created` / `order.updated`).
 */
export function parseSquareBridgeWebhook(
  rawPayload: Record<string, unknown>,
  fallbackEventId?: string
): NormalizedExternalOrder {
  const eventType = asString(rawPayload.type, 'order.created');
  const data = asRecord(rawPayload.data);
  const obj = asRecord(data?.object);
  const order =
    asRecord(obj?.order) ??
    asRecord(obj?.order_created) ??
    asRecord(rawPayload.order) ??
    rawPayload;

  const orderId =
    asString(order.id) ||
    asString(order.order_id) ||
    asString(data?.id) ||
    `sq_${Date.now()}`;
  const eventId = asString(rawPayload.event_id) || fallbackEventId || `sq_evt_${orderId}`;

  const source = asRecord(order.source);
  const metadata = asRecord(order.metadata);
  const fulfillments = asArray(order.fulfillments)
    .map(asRecord)
    .filter((f): f is Record<string, unknown> => !!f);
  const primaryFulfillment = fulfillments[0] ?? null;
  const fMeta = asRecord(primaryFulfillment?.metadata);
  const deliveryDetails = asRecord(primaryFulfillment?.delivery_details);
  const pickupDetails = asRecord(primaryFulfillment?.pickup_details);

  const channel =
    detectExternalChannel(
      asString(source?.name),
      asString(metadata?.channel),
      asString(metadata?.platform),
      asString(fMeta?.channel),
      asString(deliveryDetails?.note),
      asString(pickupDetails?.note),
      asString(rawPayload.channel)
    ) ?? 'UBER_EATS';

  const fType = asString(primaryFulfillment?.type).toUpperCase();
  const fulfilment: 'DELIVERY' | 'PICKUP' =
    fType === 'PICKUP' ? 'PICKUP' : 'DELIVERY';

  const recipient =
    asRecord(deliveryDetails?.recipient) ?? asRecord(pickupDetails?.recipient);
  const address = asRecord(recipient?.address);

  const customerName =
    asString(recipient?.display_name) ||
    asString(metadata?.customer_name) ||
    (channel === 'UBER_EATS' ? 'Uber Eats Customer' : 'DoorDash Customer');
  const customerPhone = asString(recipient?.phone_number);
  const deliveryAddress = asString(address?.address_line_1) || null;
  const deliverySuburb = asString(address?.locality) || null;
  const deliveryPostcode = asString(address?.postal_code) || null;

  const displayId = deriveShortDisplayId(
    orderId,
    asString(metadata?.display_id) ||
      asString(order.reference_id) ||
      asString(pickupDetails?.pickup_code)
  );

  const rawItems = asArray(order.line_items)
    .map(asRecord)
    .filter((i): i is Record<string, unknown> => !!i);

  const items: NormalizedExternalOrderItem[] = rawItems.map((li, idx) => {
    const qty = Math.max(1, asInt(li.quantity, 1));
    const baseMoney = asRecord(li.base_price_money);
    const totalMoney = asRecord(li.total_money);
    const unitPriceCents =
      baseMoney?.amount !== undefined
        ? Math.max(0, asInt(baseMoney.amount))
        : Math.max(0, Math.round(asInt(totalMoney?.amount) / qty));

    const modifiers: NormalizedExternalModifier[] = asArray(li.modifiers)
      .map(asRecord)
      .filter((m): m is Record<string, unknown> => !!m)
      .map((m) => {
        const modMoney = asRecord(m.base_price_money) ?? asRecord(m.total_price_money);
        return {
          groupName: asString(m.group_name, 'Option'),
          optionName: asString(m.name, 'Modifier'),
          priceDeltaCents: Math.max(0, asInt(modMoney?.amount, 0)),
        };
      });

    return {
      externalSku:
        asString(li.catalog_object_id) ||
        asString(li.sku) ||
        asString(li.uid) ||
        `SQ-ITEM-${idx + 1}`,
      externalName: asString(li.name, 'External Menu Item'),
      variantName: asString(li.variation_name) || undefined,
      quantity: qty,
      unitPriceCents,
      notes: asString(li.note) || undefined,
      modifiers,
    };
  });

  const computedSubtotal = items.reduce(
    (sum, item) =>
      sum +
      (item.unitPriceCents +
        item.modifiers.reduce((ms, m) => ms + m.priceDeltaCents, 0)) *
        item.quantity,
    0
  );

  const totalMoney = asRecord(order.total_money);
  const serviceMoney = asRecord(order.total_service_charge_money);
  const deliveryFeeCents = Math.max(0, asInt(serviceMoney?.amount, 0));
  const totalCents =
    totalMoney?.amount !== undefined
      ? Math.max(0, asInt(totalMoney.amount))
      : computedSubtotal + deliveryFeeCents;

  const notes = [
    asString(order.note),
    asString(deliveryDetails?.note),
    asString(pickupDetails?.note),
  ]
    .filter(Boolean)
    .join(' · ');

  const promisedAt =
    parseOptionalDate(deliveryDetails?.deliver_at) ??
    parseOptionalDate(pickupDetails?.pickup_at);

  return {
    provider: 'SQUARE_BRIDGE',
    channel,
    eventId,
    eventType,
    externalOrderId: orderId,
    externalDisplayId: displayId,
    externalStatus: asString(order.state, 'OPEN'),
    fulfilment,
    customerName,
    customerPhone,
    deliveryAddress,
    deliverySuburb,
    deliveryPostcode,
    notes,
    subtotalCents: computedSubtotal,
    deliveryFeeCents,
    totalCents,
    promisedAt,
    items,
    rawPayload,
  };
}

/**
 * Parses Deliverect Generic POS order webhook.
 */
export function parseDeliverectWebhook(
  rawPayload: Record<string, unknown>,
  fallbackEventId?: string
): NormalizedExternalOrder {
  const orderId =
    asString(rawPayload._id) ||
    asString(rawPayload.channelOrderId) ||
    `dlv_${Date.now()}`;
  const eventId =
    asString(rawPayload.eventId) ||
    fallbackEventId ||
    `dlv_evt_${orderId}_${asString(rawPayload.status, 'new')}`;

  const channel =
    detectExternalChannel(
      rawPayload.channel as string | number | undefined,
      asString(rawPayload.channelName),
      asString(rawPayload.channelLinkName)
    ) ?? 'UBER_EATS';

  // Deliverect orderType: 1 = pickup, 2 = delivery, 3 = eat-in
  const orderType = asInt(rawPayload.orderType, 2);
  const fulfilment: 'DELIVERY' | 'PICKUP' = orderType === 1 ? 'PICKUP' : 'DELIVERY';

  const customer = asRecord(rawPayload.customer);
  const addr = asRecord(rawPayload.deliveryAddress);

  const customerName =
    asString(customer?.name) ||
    (channel === 'UBER_EATS' ? 'Uber Eats Customer' : 'DoorDash Customer');
  const customerPhone = asString(customer?.phoneNumber);
  const deliveryAddress = asString(addr?.street) || null;
  const deliverySuburb = asString(addr?.city) || null;
  const deliveryPostcode = asString(addr?.postalCode) || null;

  const displayId = deriveShortDisplayId(
    orderId,
    asString(rawPayload.channelOrderDisplayId)
  );

  const rawItems = asArray(rawPayload.items)
    .map(asRecord)
    .filter((i): i is Record<string, unknown> => !!i);

  const items: NormalizedExternalOrderItem[] = rawItems.map((li, idx) => {
    const qty = Math.max(1, asInt(li.quantity, 1));
    const unitPriceCents = Math.max(0, asInt(li.price, 0));

    const modifiers: NormalizedExternalModifier[] = asArray(li.subItems)
      .map(asRecord)
      .filter((m): m is Record<string, unknown> => !!m)
      .map((m) => ({
        groupName: asString(m.groupName, 'Add-on'),
        optionName: asString(m.name, 'Option'),
        priceDeltaCents: Math.max(0, asInt(m.price, 0)),
      }));

    return {
      externalSku: asString(li.plu) || asString(li.sku) || `DLV-ITEM-${idx + 1}`,
      externalName: asString(li.name, 'External Menu Item'),
      quantity: qty,
      unitPriceCents,
      notes: asString(li.remark) || undefined,
      modifiers,
    };
  });

  const computedSubtotal = items.reduce(
    (sum, item) =>
      sum +
      (item.unitPriceCents +
        item.modifiers.reduce((ms, m) => ms + m.priceDeltaCents, 0)) *
        item.quantity,
    0
  );

  const payment = asRecord(rawPayload.payment);
  const deliveryFeeCents = Math.max(0, asInt(rawPayload.deliveryCost, 0));
  const totalCents =
    payment?.amount !== undefined
      ? Math.max(0, asInt(payment.amount))
      : computedSubtotal + deliveryFeeCents;

  return {
    provider: 'DELIVERECT',
    channel,
    eventId,
    eventType: asString(rawPayload.eventType, 'order.created'),
    externalOrderId: orderId,
    externalDisplayId: displayId,
    externalStatus: asString(rawPayload.status, 'NEW'),
    fulfilment,
    customerName,
    customerPhone,
    deliveryAddress,
    deliverySuburb,
    deliveryPostcode,
    notes: asString(rawPayload.note),
    subtotalCents: computedSubtotal,
    deliveryFeeCents,
    totalCents,
    promisedAt: parseOptionalDate(rawPayload.pickupTime ?? rawPayload.deliveryTime),
    items,
    rawPayload,
  };
}

/**
 * Parses Doshii AU webhook payload.
 */
export function parseDoshiiWebhook(
  rawPayload: Record<string, unknown>,
  fallbackEventId?: string
): NormalizedExternalOrder {
  const data = asRecord(rawPayload.data);
  const order = asRecord(data?.order) ?? asRecord(rawPayload.order) ?? rawPayload;

  const orderId = asString(order.id) || `dsh_${Date.now()}`;
  const eventType = asString(rawPayload.event, 'order_created');
  const eventId =
    asString(rawPayload.id) ||
    asString(rawPayload.eventId) ||
    fallbackEventId ||
    `dsh_evt_${orderId}_${eventType}`;

  const app = asRecord(order.app);
  const channel =
    detectExternalChannel(
      asString(order.channel),
      asString(app?.name),
      asString(data?.appName),
      asString(rawPayload.channel)
    ) ?? 'UBER_EATS';

  const rawType = asString(order.type, 'delivery').toLowerCase();
  const fulfilment: 'DELIVERY' | 'PICKUP' =
    rawType === 'pickup' || rawType === 'collection' ? 'PICKUP' : 'DELIVERY';

  const consumer = asRecord(order.consumer);
  const customerName =
    asString(consumer?.name) ||
    (channel === 'UBER_EATS' ? 'Uber Eats Customer' : 'DoorDash Customer');
  const customerPhone = asString(consumer?.phone);
  const deliveryAddress = asString(consumer?.addressLine1) || null;
  const deliverySuburb = asString(consumer?.city) || null;
  const deliveryPostcode = asString(consumer?.postalCode) || null;

  const displayId = deriveShortDisplayId(
    orderId,
    asString(order.displayId) || asString(order.externalOrderRef)
  );

  const rawItems = asArray(order.items)
    .map(asRecord)
    .filter((i): i is Record<string, unknown> => !!i);

  const items: NormalizedExternalOrderItem[] = rawItems.map((li, idx) => {
    const qty = Math.max(1, asInt(li.quantity, 1));
    const unitPriceCents = Math.max(0, asInt(li.unitPrice ?? li.price, 0));

    const modifiers: NormalizedExternalModifier[] = asArray(li.options)
      .map(asRecord)
      .filter((m): m is Record<string, unknown> => !!m)
      .map((m) => ({
        groupName: asString(m.groupName, 'Option'),
        optionName: asString(m.name, 'Option'),
        priceDeltaCents: Math.max(0, asInt(m.price, 0)),
      }));

    return {
      externalSku: asString(li.posId) || asString(li.sku) || `DSH-ITEM-${idx + 1}`,
      externalName: asString(li.name, 'External Menu Item'),
      quantity: qty,
      unitPriceCents,
      notes: asString(li.specialInstructions) || undefined,
      modifiers,
    };
  });

  const computedSubtotal = items.reduce(
    (sum, item) =>
      sum +
      (item.unitPriceCents +
        item.modifiers.reduce((ms, m) => ms + m.priceDeltaCents, 0)) *
        item.quantity,
    0
  );

  const deliveryFeeCents = Math.max(0, asInt(order.deliveryFee, 0));
  const totalCents =
    order.total !== undefined
      ? Math.max(0, asInt(order.total))
      : computedSubtotal + deliveryFeeCents;

  return {
    provider: 'DOSHII',
    channel,
    eventId,
    eventType,
    externalOrderId: orderId,
    externalDisplayId: displayId,
    externalStatus: asString(order.status, 'pending'),
    fulfilment,
    customerName,
    customerPhone,
    deliveryAddress,
    deliverySuburb,
    deliveryPostcode,
    notes: asString(order.notes),
    subtotalCents: computedSubtotal,
    deliveryFeeCents,
    totalCents,
    promisedAt: parseOptionalDate(order.requiredAt),
    items,
    rawPayload,
  };
}

export function parseExternalWebhook(
  provider: IntegrationProvider,
  rawPayload: Record<string, unknown>,
  fallbackEventId?: string
): NormalizedExternalOrder {
  switch (provider) {
    case 'SQUARE_BRIDGE':
      return parseSquareBridgeWebhook(rawPayload, fallbackEventId);
    case 'DELIVERECT':
      return parseDeliverectWebhook(rawPayload, fallbackEventId);
    case 'DOSHII':
      return parseDoshiiWebhook(rawPayload, fallbackEventId);
  }
}
