'use server';

import crypto from 'crypto';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { defineAction } from '@/lib/action';
import type { StaffActor } from '@/lib/auth';
import { db } from '@/lib/db';
import { NotFoundError, UnauthorizedError } from '@/lib/errors';
import { encryptSecret } from '@/lib/secrets';
import { parseExternalWebhook } from './adapters';
import { ingestExternalOrder } from './service';
import { INTEGRATION_PROVIDERS } from './types';

function asStaff(actor: { type: string }): StaffActor {
  if (actor.type !== 'staff') {
    throw new UnauthorizedError('Staff sign-in required');
  }
  return actor as StaffActor;
}

const providerEnum = z.enum(['SQUARE_BRIDGE', 'DELIVERECT', 'DOSHII']);
const mappingProviderEnum = z.enum([
  'SQUARE_BRIDGE',
  'DELIVERECT',
  'DOSHII',
  'UBER_EATS',
  'DOORDASH',
]);

export const saveExternalIntegrationAction = defineAction({
  name: 'integrations.save',
  permission: 'settings.manage',
  schema: z.object({
    provider: providerEnum,
    enabled: z.boolean(),
    autoAccept: z.boolean().optional().default(true),
    externalStoreId: z.string().max(120).optional().default(''),
    webhookSecret: z.string().max(500).optional(),
    apiKey: z.string().max(500).optional(),
    fallbackStationId: z.string().nullable().optional(),
  }),
  handler: async (input, { actor }) => {
    const staff = asStaff(actor);
    const meta = INTEGRATION_PROVIDERS.find((p) => p.code === input.provider);
    const displayName = meta?.displayName ?? input.provider;

    const existing = await db.externalIntegration.findUnique({
      where: {
        storeId_provider: {
          storeId: staff.storeId,
          provider: input.provider,
        },
      },
    });

    const trimmedSecret = input.webhookSecret?.trim();
    const trimmedApiKey = input.apiKey?.trim();

    const webhookSecretEnc = trimmedSecret
      ? encryptSecret(trimmedSecret)
      : (existing?.webhookSecretEnc ?? null);
    const apiKeyEnc = trimmedApiKey
      ? encryptSecret(trimmedApiKey)
      : (existing?.apiKeyEnc ?? null);

    await db.externalIntegration.upsert({
      where: {
        storeId_provider: {
          storeId: staff.storeId,
          provider: input.provider,
        },
      },
      update: {
        displayName,
        enabled: input.enabled,
        autoAccept: input.autoAccept,
        externalStoreId: input.externalStoreId.trim(),
        webhookSecretEnc,
        apiKeyEnc,
        fallbackStationId: input.fallbackStationId || null,
      },
      create: {
        storeId: staff.storeId,
        provider: input.provider,
        displayName,
        enabled: input.enabled,
        autoAccept: input.autoAccept,
        externalStoreId: input.externalStoreId.trim(),
        webhookSecretEnc,
        apiKeyEnc,
        fallbackStationId: input.fallbackStationId || null,
      },
    });

    revalidatePath('/admin/integrations');
    return { provider: input.provider, enabled: input.enabled };
  },
});

export const upsertExternalMenuMappingAction = defineAction({
  name: 'integrations.mapping.upsert',
  permission: 'settings.manage',
  schema: z.object({
    provider: mappingProviderEnum,
    externalSku: z.string().min(1, 'External SKU is required').max(120),
    externalName: z.string().max(180).optional().default(''),
    variantId: z.string().min(1, 'Please choose a local menu variant'),
  }),
  handler: async (input, { actor }) => {
    const staff = asStaff(actor);

    const variant = await db.variant.findFirst({
      where: { id: input.variantId, product: { storeId: staff.storeId } },
      select: { id: true },
    });
    if (!variant) {
      throw new NotFoundError('Selected menu variant was not found');
    }

    const sku = input.externalSku.trim();
    const row = await db.externalMenuMapping.upsert({
      where: {
        storeId_provider_externalSku: {
          storeId: staff.storeId,
          provider: input.provider,
          externalSku: sku,
        },
      },
      update: {
        externalName: input.externalName.trim(),
        variantId: variant.id,
        active: true,
      },
      create: {
        storeId: staff.storeId,
        provider: input.provider,
        externalSku: sku,
        externalName: input.externalName.trim(),
        variantId: variant.id,
        active: true,
      },
    });

    revalidatePath('/admin/integrations');
    return { id: row.id };
  },
});

export const deleteExternalMenuMappingAction = defineAction({
  name: 'integrations.mapping.delete',
  permission: 'settings.manage',
  schema: z.object({
    id: z.string().min(1),
  }),
  handler: async (input, { actor }) => {
    const staff = asStaff(actor);
    await db.externalMenuMapping.deleteMany({
      where: { id: input.id, storeId: staff.storeId },
    });
    revalidatePath('/admin/integrations');
    return { deleted: true };
  },
});

export const simulateExternalOrderAction = defineAction({
  name: 'integrations.simulate',
  permission: 'settings.manage',
  schema: z.object({
    provider: providerEnum.optional().default('SQUARE_BRIDGE'),
    channel: z.enum(['UBER_EATS', 'DOORDASH']),
  }),
  handler: async (input, { actor }) => {
    const staff = asStaff(actor);

    const randCode = crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
    const extOrderId = `sim_${input.channel.toLowerCase()}_${Date.now()}_${randCode}`;
    const eventId = `sim_evt_${extOrderId}`;

    // Pick a real mapped SKU if one exists, otherwise send a test SKU to exercise the unmapped safety net too
    const existingMapping = await db.externalMenuMapping.findFirst({
      where: {
        storeId: staff.storeId,
        active: true,
        provider: { in: [input.provider, input.channel] },
      },
      include: { variant: { include: { product: true } } },
    });

    const itemSku = existingMapping?.externalSku ?? `TEST-${input.channel}-HSP`;
    const itemName = existingMapping
      ? `${existingMapping.variant.product.name} (${existingMapping.variant.name})`
      : 'Large Mixed HSP (Simulated)';
    const itemPrice = existingMapping?.variant.priceCents ?? 2190;

    let rawPayload: Record<string, unknown>;
    if (input.provider === 'DELIVERECT') {
      rawPayload = {
        _id: extOrderId,
        eventId,
        channel: input.channel === 'UBER_EATS' ? 7 : 14,
        channelName: input.channel === 'UBER_EATS' ? 'Uber Eats' : 'DoorDash',
        channelOrderDisplayId: randCode,
        orderType: 2,
        status: 'NEW',
        customer: {
          name: input.channel === 'UBER_EATS' ? 'Alex (Uber Test)' : 'Sam (DoorDash Test)',
          phoneNumber: '+61400000123',
        },
        deliveryAddress: {
          street: '42 Hibberson St',
          city: 'Gungahlin',
          postalCode: '2912',
        },
        note: 'Simulated admin test order — extra garlic sauce',
        deliveryCost: 0,
        payment: { amount: itemPrice },
        items: [
          {
            plu: itemSku,
            name: itemName,
            price: itemPrice,
            quantity: 1,
            remark: 'Cut in half',
            subItems: [{ name: 'Garlic Sauce', price: 0, quantity: 1 }],
          },
        ],
      };
    } else if (input.provider === 'DOSHII') {
      rawPayload = {
        id: eventId,
        event: 'order_created',
        data: {
          order: {
            id: extOrderId,
            displayId: randCode,
            channel: input.channel === 'UBER_EATS' ? 'ubereats' : 'doordash',
            type: 'delivery',
            status: 'pending',
            total: itemPrice,
            notes: 'Simulated Doshii test order',
            consumer: {
              name: input.channel === 'UBER_EATS' ? 'Alex (Uber Test)' : 'Sam (DoorDash Test)',
              phone: '+61400000123',
              addressLine1: '42 Hibberson St',
              city: 'Gungahlin',
              postalCode: '2912',
            },
            items: [
              {
                posId: itemSku,
                name: itemName,
                unitPrice: itemPrice,
                quantity: 1,
                options: [{ name: 'Chilli Sauce', price: 0 }],
              },
            ],
          },
        },
      };
    } else {
      rawPayload = {
        event_id: eventId,
        type: 'order.created',
        data: {
          id: extOrderId,
          object: {
            order: {
              id: extOrderId,
              reference_id: randCode,
              state: 'OPEN',
              source: {
                name: input.channel === 'UBER_EATS' ? 'Uber Eats' : 'DoorDash',
              },
              total_money: { amount: itemPrice, currency: 'AUD' },
              line_items: [
                {
                  uid: 'li_1',
                  catalog_object_id: itemSku,
                  name: itemName,
                  quantity: '1',
                  base_price_money: { amount: itemPrice, currency: 'AUD' },
                  modifiers: [
                    { name: 'Garlic Sauce', base_price_money: { amount: 0, currency: 'AUD' } },
                  ],
                  note: 'Simulated Square Bridge test',
                },
              ],
              fulfillments: [
                {
                  type: 'DELIVERY',
                  delivery_details: {
                    note: 'Leave at front door',
                    recipient: {
                      display_name:
                        input.channel === 'UBER_EATS' ? 'Alex (Uber Test)' : 'Sam (DoorDash Test)',
                      phone_number: '+61400000123',
                      address: {
                        address_line_1: '42 Hibberson St',
                        locality: 'Gungahlin',
                        postal_code: '2912',
                      },
                    },
                  },
                },
              ],
            },
          },
        },
      };
    }

    const normalized = parseExternalWebhook(input.provider, rawPayload, eventId);
    const result = await ingestExternalOrder({
      storeId: staff.storeId,
      normalized,
    });

    revalidatePath('/admin/integrations');
    revalidatePath('/station', 'layout');
    revalidatePath('/till');

    return result;
  },
});
