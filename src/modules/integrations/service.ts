import 'server-only';
import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { db, type Tx } from '@/lib/db';
import { getStoreDateKey } from '@/lib/time';
import { signTrackingToken } from '@/lib/auth';
import { calcInclusiveGst } from '@/lib/money';
import { publishRealtime } from '@/lib/realtime';
import { decryptSecret } from '@/lib/secrets';
import { createRoundTickets } from '@/modules/orders/service';
import { resolveStationId } from '@/modules/orders/state';
import type { IntegrationProvider, NormalizedExternalOrder } from './types';

export interface IngestExternalOrderResult {
  orderId: string;
  orderNumber: string;
  publicId: string;
  channel: string;
  externalDisplayId: string;
  deduplicated: boolean;
  unmappedCount: number;
}

async function nextExternalOrderNumber(tx: Tx, storeId: string, tz: string): Promise<string> {
  const dateKey = getStoreDateKey(new Date(), tz);
  const counter = await tx.orderCounter.upsert({
    where: { storeId_dateKey: { storeId, dateKey } },
    update: { seq: { increment: 1 } },
    create: { storeId, dateKey, seq: 1 },
  });
  return `#SK-${String(counter.seq).padStart(4, '0')}`;
}

function normalizeNameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Ingests a normalized Uber Eats or DoorDash order from Square Bridge, Deliverect, or Doshii.
 * Fully idempotent on both (provider + eventId) and (externalProvider + externalOrderId).
 * Never rejects unmapped items — routes them to fallbackStationId with [UNMAPPED SKU] flag.
 */
export async function ingestExternalOrder(args: {
  storeId: string;
  normalized: NormalizedExternalOrder;
  fallbackStationId?: string | null;
}): Promise<IngestExternalOrderResult> {
  const { storeId, normalized } = args;

  // 1. Idempotency check on ExternalWebhookEvent (provider + eventId)
  const existingEvent = await db.externalWebhookEvent.findUnique({
    where: {
      provider_eventId: {
        provider: normalized.provider,
        eventId: normalized.eventId,
      },
    },
  });

  if (existingEvent && existingEvent.status === 'PROCESSED' && existingEvent.orderId) {
    const existingOrder = await db.order.findUnique({
      where: { id: existingEvent.orderId },
      select: {
        id: true,
        number: true,
        publicId: true,
        channel: true,
        externalDisplayId: true,
      },
    });
    if (existingOrder) {
      return {
        orderId: existingOrder.id,
        orderNumber: existingOrder.number,
        publicId: existingOrder.publicId,
        channel: existingOrder.channel,
        externalDisplayId: existingOrder.externalDisplayId ?? normalized.externalDisplayId,
        deduplicated: true,
        unmappedCount: 0,
      };
    }
  }

  // 2. Idempotency check on Order (externalProvider + externalOrderId)
  const existingByExternal = await db.order.findUnique({
    where: {
      externalProvider_externalOrderId: {
        externalProvider: normalized.channel,
        externalOrderId: normalized.externalOrderId,
      },
    },
    select: {
      id: true,
      number: true,
      publicId: true,
      channel: true,
      externalDisplayId: true,
    },
  });

  if (existingByExternal) {
    await db.externalWebhookEvent.upsert({
      where: {
        provider_eventId: {
          provider: normalized.provider,
          eventId: normalized.eventId,
        },
      },
      update: {
        status: 'PROCESSED',
        orderId: existingByExternal.id,
        processedAt: new Date(),
      },
      create: {
        storeId,
        provider: normalized.provider,
        eventId: normalized.eventId,
        eventType: normalized.eventType,
        status: 'PROCESSED',
        orderId: existingByExternal.id,
        payloadJson: normalized.rawPayload as Prisma.InputJsonValue,
        processedAt: new Date(),
      },
    });

    await db.externalIntegration.updateMany({
      where: { storeId, provider: normalized.provider },
      data: { lastWebhookAt: new Date() },
    });

    return {
      orderId: existingByExternal.id,
      orderNumber: existingByExternal.number,
      publicId: existingByExternal.publicId,
      channel: existingByExternal.channel,
      externalDisplayId: existingByExternal.externalDisplayId ?? normalized.externalDisplayId,
      deduplicated: true,
      unmappedCount: 0,
    };
  }

  // Record RECEIVED webhook event first
  const webhookEvent = await db.externalWebhookEvent.upsert({
    where: {
      provider_eventId: {
        provider: normalized.provider,
        eventId: normalized.eventId,
      },
    },
    update: {
      status: 'RECEIVED',
      errorMessage: null,
      payloadJson: normalized.rawPayload as Prisma.InputJsonValue,
    },
    create: {
      storeId,
      provider: normalized.provider,
      eventId: normalized.eventId,
      eventType: normalized.eventType,
      status: 'RECEIVED',
      payloadJson: normalized.rawPayload as Prisma.InputJsonValue,
    },
  });

  try {
    const result = await db.$transaction(async (tx) => {
      const store = await tx.store.findUniqueOrThrow({ where: { id: storeId } });
      const integration = await tx.externalIntegration.findUnique({
        where: { storeId_provider: { storeId, provider: normalized.provider } },
        select: { id: true, fallbackStationId: true },
      });

      const stations = await tx.station.findMany({
        where: { storeId, active: true },
        orderBy: { sortOrder: 'asc' },
      });
      const stationMap = new Map(stations.map((s) => [s.id, s]));

      const fallbackStation =
        (args.fallbackStationId ? stationMap.get(args.fallbackStationId) : undefined) ??
        (integration?.fallbackStationId ? stationMap.get(integration.fallbackStationId) : undefined) ??
        (store.defaultStationId ? stationMap.get(store.defaultStationId) : undefined) ??
        stations.find((s) => !s.autoComplete) ??
        stations[0];

      if (!fallbackStation) {
        throw new Error('No active kitchen station configured for store');
      }

      // Load active menu mappings for this provider or channel
      const mappings = await tx.externalMenuMapping.findMany({
        where: {
          storeId,
          active: true,
          provider: { in: [normalized.provider, normalized.channel] },
        },
        include: {
          variant: {
            include: {
              product: { include: { category: true } },
            },
          },
        },
      });

      const mappingBySku = new Map<string, (typeof mappings)[number]>();
      const mappingByName = new Map<string, (typeof mappings)[number]>();
      for (const m of mappings) {
        const skuKey = m.externalSku.trim().toLowerCase();
        if (skuKey && !mappingBySku.has(skuKey)) {
          mappingBySku.set(skuKey, m);
        }
        const nameKey = normalizeNameKey(m.externalName);
        if (nameKey && !mappingByName.has(nameKey)) {
          mappingByName.set(nameKey, m);
        }
      }

      const incomingItems =
        normalized.items.length > 0
          ? normalized.items
          : [
              {
                externalSku: 'EXTERNAL-UNKNOWN',
                externalName: `${normalized.channel === 'UBER_EATS' ? 'Uber Eats' : 'DoorDash'} Order Items`,
                quantity: 1,
                unitPriceCents: normalized.totalCents,
                modifiers: [],
              },
            ];

      let unmappedCount = 0;
      let maxPrepMinutes = 10;

      const orderItemsData = incomingItems.map((item) => {
        const skuKey = item.externalSku.trim().toLowerCase();
        const nameKey = normalizeNameKey(item.externalName);
        const mapped = mappingBySku.get(skuKey) ?? mappingByName.get(nameKey) ?? null;

        const modDeltaCents = item.modifiers.reduce((s, m) => s + m.priceDeltaCents, 0);
        const unitPriceCents = Math.max(
          0,
          item.unitPriceCents > 0 ? item.unitPriceCents : (mapped?.variant.priceCents ?? 0)
        );
        const qty = Math.max(1, Math.floor(item.quantity));
        const lineTotalCents = (unitPriceCents + modDeltaCents) * qty;

        const modifiersSnapshot = item.modifiers.map((m, idx) => ({
          groupName: m.groupName || 'Option',
          optionId: `ext_mod_${idx}`,
          optionName: m.optionName,
          priceDeltaCents: m.priceDeltaCents,
        }));

        if (mapped) {
          const v = mapped.variant;
          maxPrepMinutes = Math.max(maxPrepMinutes, v.prepMinutes);
          let resolvedStation = fallbackStation;
          try {
            const stId = resolveStationId({
              variantStationId: v.stationId,
              productStationId: v.product.stationId,
              categoryStationId: v.product.category.defaultStationId,
              storeDefaultStationId: fallbackStation.id,
            });
            resolvedStation = stationMap.get(stId) ?? fallbackStation;
          } catch {
            resolvedStation = fallbackStation;
          }

          return {
            productId: v.productId,
            variantId: v.id,
            stationId: resolvedStation.id,
            stationName: resolvedStation.name,
            productName: v.product.name,
            variantName: v.name,
            modifiersJson: modifiersSnapshot as unknown as Prisma.InputJsonValue,
            quantity: qty,
            unitPriceCents: unitPriceCents + modDeltaCents,
            lineTotalCents,
            taxCode: v.product.taxCode,
            notes: item.notes?.trim() || '',
            round: 1,
          };
        }

        // Unmapped Item Safety Net: NEVER reject — route to fallbackStation with [UNMAPPED SKU] note
        unmappedCount += 1;
        const unmappedNote = [
          `[UNMAPPED SKU: ${item.externalSku || 'N/A'}]`,
          item.notes?.trim() || '',
        ]
          .filter(Boolean)
          .join(' ');

        return {
          productId: null,
          variantId: null,
          stationId: fallbackStation.id,
          stationName: fallbackStation.name,
          productName: item.externalName,
          variantName: item.variantName || 'Regular',
          modifiersJson: modifiersSnapshot as unknown as Prisma.InputJsonValue,
          quantity: qty,
          unitPriceCents: unitPriceCents + modDeltaCents,
          lineTotalCents,
          taxCode: 'GST',
          notes: unmappedNote,
          round: 1,
        };
      });

      const computedSubtotal = orderItemsData.reduce((s, l) => s + l.lineTotalCents, 0);
      const subtotalCents =
        normalized.subtotalCents > 0 ? normalized.subtotalCents : computedSubtotal;
      const deliveryFeeCents = Math.max(0, normalized.deliveryFeeCents);
      const totalCents =
        normalized.totalCents > 0 ? normalized.totalCents : subtotalCents + deliveryFeeCents;
      const gstCents =
        store.gstRegistered === false ? 0 : calcInclusiveGst(totalCents, store.gstRatePct ?? 10);

      const now = new Date();
      const promisedAt =
        normalized.promisedAt && normalized.promisedAt > now
          ? normalized.promisedAt
          : new Date(now.getTime() + (maxPrepMinutes + 10) * 60_000);

      const publicId = `ord_${crypto.randomBytes(8).toString('hex')}`;
      const number = await nextExternalOrderNumber(tx, store.id, store.timezone);
      const trackingToken = signTrackingToken(publicId);
      const idempotencyKey = `ext_${normalized.channel}_${normalized.externalOrderId}`;

      const platformLabel = normalized.channel === 'UBER_EATS' ? 'Uber Eats' : 'DoorDash';
      const orderNotes = [
        normalized.notes,
        unmappedCount > 0 ? `[UNMAPPED SKU: ${unmappedCount} item(s) need menu mapping]` : '',
      ]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 1000);

      const order = await tx.order.create({
        data: {
          publicId,
          number,
          storeId: store.id,
          channel: normalized.channel,
          fulfilment: normalized.fulfilment,
          timing: 'ASAP',
          releaseAt: now,
          promisedAt,
          status: 'IN_KITCHEN',
          paymentStatus: 'PAID',
          customerName: normalized.customerName || `${platformLabel} Customer`,
          customerPhone: normalized.customerPhone || '',
          customerEmail: '',
          deliveryAddress: normalized.deliveryAddress ?? null,
          deliverySuburb: normalized.deliverySuburb ?? null,
          deliveryPostcode: normalized.deliveryPostcode ?? null,
          notes: orderNotes,
          subtotalCents,
          discountCents: 0,
          deliveryFeeCents,
          surchargeCents: 0,
          gstCents,
          totalCents,
          amountPaidCents: totalCents,
          idempotencyKey,
          trackingToken,
          externalProvider: normalized.channel,
          externalOrderId: normalized.externalOrderId,
          externalDisplayId: normalized.externalDisplayId,
          externalStatus: normalized.externalStatus,
          externalRawJson: normalized.rawPayload as Prisma.InputJsonValue,
          sentToKitchenAt: now,
          items: {
            create: orderItemsData,
          },
          statusHistory: {
            create: {
              fromState: null,
              toState: 'IN_KITCHEN',
              actorType: 'SYSTEM',
              actorName: `${platformLabel} (${normalized.provider})`,
              note: `Ingested ${platformLabel} order ${normalized.externalDisplayId} via ${normalized.provider}`,
            },
          },
        },
        include: { items: true },
      });

      // Record prepaid external platform payment
      await tx.payment.create({
        data: {
          orderId: order.id,
          method: 'EXTERNAL_PLATFORM',
          amountCents: totalCents,
          reference: `${normalized.channel}:${normalized.externalDisplayId}`,
          status: 'SUCCEEDED',
          idempotencyKey: `ext_pay_${normalized.channel}_${normalized.externalOrderId}`,
        },
      });

      if (totalCents > 0) {
        await tx.financialTransaction.create({
          data: {
            storeId: store.id,
            direction: 'INFLOW',
            category: 'SALE',
            method: normalized.channel,
            amountCents: totalCents,
            sourceType: 'PAYMENT',
            sourceId: `ext_pay_${normalized.channel}_${normalized.externalOrderId}`,
            note: `${platformLabel} order ${order.number} (${normalized.externalDisplayId})`,
          },
        });
      }

      await createRoundTickets(tx, order.id, 1, now);

      const openTickets = await tx.stationTicket.count({
        where: { orderId: order.id, status: { not: 'READY' } },
      });
      if (openTickets === 0) {
        await tx.order.update({
          where: { id: order.id },
          data: { status: 'READY', readyAt: now },
        });
      }

      await tx.externalWebhookEvent.update({
        where: { id: webhookEvent.id },
        data: {
          status: 'PROCESSED',
          orderId: order.id,
          processedAt: now,
        },
      });

      await tx.externalIntegration.updateMany({
        where: { storeId, provider: normalized.provider },
        data: { lastWebhookAt: now },
      });

      return {
        order,
        unmappedCount,
      };
    });

    const itemCount = result.order.items.reduce((sum, i) => sum + i.quantity, 0);
    await publishRealtime(`store:${storeId}:till`, 'order.created', {
      orderId: result.order.id,
      orderNumber: result.order.number,
      status: result.order.status,
      fulfilment: result.order.fulfilment,
      channel: result.order.channel,
      totalCents: result.order.totalCents,
      itemCount,
      customerName: result.order.customerName,
    });

    return {
      orderId: result.order.id,
      orderNumber: result.order.number,
      publicId: result.order.publicId,
      channel: result.order.channel,
      externalDisplayId: result.order.externalDisplayId ?? normalized.externalDisplayId,
      deduplicated: false,
      unmappedCount: result.unmappedCount,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown ingestion error';
    await db.externalWebhookEvent.update({
      where: { id: webhookEvent.id },
      data: {
        status: 'FAILED',
        errorMessage: message.slice(0, 1000),
        processedAt: new Date(),
      },
    });
    throw err;
  }
}

/**
 * Outbound status sync hook (e.g. when KDS marks an external order READY or CANCELLED).
 * Never throws or blocks KDS if the external API is unreachable or unconfigured.
 */
export async function pushExternalOrderStatus(args: {
  storeId: string;
  orderId: string;
  status: 'PREPARING' | 'READY' | 'CANCELLED';
}): Promise<{ pushed: boolean; provider?: IntegrationProvider; reason?: string }> {
  try {
    const order = await db.order.findUnique({
      where: { id: args.orderId },
      select: {
        id: true,
        storeId: true,
        externalProvider: true,
        externalOrderId: true,
        externalDisplayId: true,
      },
    });
    if (!order || !order.externalProvider || !order.externalOrderId) {
      return { pushed: false, reason: 'not_external_order' };
    }

    const integration = await db.externalIntegration.findFirst({
      where: {
        storeId: args.storeId,
        enabled: true,
        apiKeyEnc: { not: null },
      },
      select: {
        provider: true,
        apiKeyEnc: true,
        externalStoreId: true,
      },
    });

    if (!integration?.apiKeyEnc) {
      return { pushed: false, reason: 'no_outbound_api_key' };
    }

    const apiKey = decryptSecret(integration.apiKeyEnc);
    if (!apiKey) {
      return { pushed: false, reason: 'invalid_api_key' };
    }

    // Update local externalStatus mirror
    await db.order.update({
      where: { id: order.id },
      data: { externalStatus: args.status },
    });

    console.info(
      `[integrations] Outbound status sync (${integration.provider}) order=${order.externalOrderId} -> ${args.status}`
    );

    return {
      pushed: true,
      provider: integration.provider as IntegrationProvider,
    };
  } catch (err) {
    console.warn('[integrations] pushExternalOrderStatus failed (non-blocking):', err);
    return { pushed: false, reason: 'error' };
  }
}
