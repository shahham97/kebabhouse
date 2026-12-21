import { describe, expect, it } from 'vitest';
import {
  computeWebhookSignature,
  detectExternalChannel,
  parseDeliverectWebhook,
  parseDoshiiWebhook,
  parseExternalWebhook,
  parseSquareBridgeWebhook,
  verifyWebhookSignature,
} from '@/modules/integrations/adapters';
import { resolveProviderFromSlug } from '@/modules/integrations/types';

describe('Delivery Integrations — Channel Detection & Provider Resolution', () => {
  it('resolves valid provider slugs and rejects unknown ones', () => {
    expect(resolveProviderFromSlug('square')).toBe('SQUARE_BRIDGE');
    expect(resolveProviderFromSlug('DELIVERECT')).toBe('DELIVERECT');
    expect(resolveProviderFromSlug('doshii')).toBe('DOSHII');
    expect(resolveProviderFromSlug('menulog')).toBeNull();
  });

  it('detects Uber Eats vs DoorDash from strings and Deliverect channel codes', () => {
    expect(detectExternalChannel('Uber Eats')).toBe('UBER_EATS');
    expect(detectExternalChannel('ubereats')).toBe('UBER_EATS');
    expect(detectExternalChannel(7)).toBe('UBER_EATS');
    expect(detectExternalChannel(20)).toBe('UBER_EATS');

    expect(detectExternalChannel('DoorDash')).toBe('DOORDASH');
    expect(detectExternalChannel('door_dash')).toBe('DOORDASH');
    expect(detectExternalChannel(14)).toBe('DOORDASH');
    expect(detectExternalChannel(10)).toBe('DOORDASH');

    expect(detectExternalChannel('Walk-in', '')).toBeNull();
  });
});

describe('Delivery Integrations — HMAC-SHA256 Signature Verification', () => {
  const rawBody = JSON.stringify({ event_id: 'evt_1', type: 'order.created' });
  const secret = 'whsec_star_kebab_test_secret_123';

  it('verifies Square Bridge signature using notificationUrl + rawBody', () => {
    const notificationUrl = 'https://starkebabhouse.com.au/api/webhooks/delivery/square';
    const sig = computeWebhookSignature({
      provider: 'SQUARE_BRIDGE',
      rawBody,
      secret,
      notificationUrl,
    });

    expect(
      verifyWebhookSignature({
        provider: 'SQUARE_BRIDGE',
        rawBody,
        signature: sig,
        secret,
        notificationUrl,
      })
    ).toBe(true);

    // Tampered body must fail
    expect(
      verifyWebhookSignature({
        provider: 'SQUARE_BRIDGE',
        rawBody: `${rawBody} `,
        signature: sig,
        secret,
        notificationUrl,
      })
    ).toBe(false);

    // Wrong secret must fail
    expect(
      verifyWebhookSignature({
        provider: 'SQUARE_BRIDGE',
        rawBody,
        signature: sig,
        secret: 'wrong_secret',
        notificationUrl,
      })
    ).toBe(false);
  });

  it('verifies Deliverect HMAC-SHA256 hex signature (including sha256= prefix)', () => {
    const sig = computeWebhookSignature({
      provider: 'DELIVERECT',
      rawBody,
      secret,
    });

    expect(
      verifyWebhookSignature({
        provider: 'DELIVERECT',
        rawBody,
        signature: sig,
        secret,
      })
    ).toBe(true);

    expect(
      verifyWebhookSignature({
        provider: 'DELIVERECT',
        rawBody,
        signature: `sha256=${sig}`,
        secret,
      })
    ).toBe(true);

    expect(
      verifyWebhookSignature({
        provider: 'DELIVERECT',
        rawBody,
        signature: 'deadbeef',
        secret,
      })
    ).toBe(false);
  });

  it('verifies Doshii HMAC-SHA256 signature and rejects empty inputs', () => {
    const sig = computeWebhookSignature({
      provider: 'DOSHII',
      rawBody,
      secret,
    });

    expect(
      verifyWebhookSignature({
        provider: 'DOSHII',
        rawBody,
        signature: sig,
        secret,
      })
    ).toBe(true);

    expect(
      verifyWebhookSignature({
        provider: 'DOSHII',
        rawBody,
        signature: null,
        secret,
      })
    ).toBe(false);
  });
});

describe('Delivery Integrations — Payload Adapters', () => {
  it('parses Square Bridge Uber Eats delivery webhook', () => {
    const payload = {
      event_id: 'sq_evt_ue_100',
      type: 'order.created',
      data: {
        id: 'sq_ord_ue_100',
        object: {
          order: {
            id: 'sq_ord_ue_100',
            reference_id: 'A4F2B',
            state: 'OPEN',
            source: { name: 'Uber Eats' },
            total_money: { amount: 2690, currency: 'AUD' },
            line_items: [
              {
                uid: 'li_1',
                catalog_object_id: 'SKU-HSP-LRG',
                name: 'Mixed HSP',
                variation_name: 'Large',
                quantity: '1',
                base_price_money: { amount: 2190, currency: 'AUD' },
                modifiers: [
                  { name: 'Garlic Sauce', base_price_money: { amount: 0, currency: 'AUD' } },
                  { name: 'Extra Cheese', base_price_money: { amount: 200, currency: 'AUD' } },
                ],
                note: 'Extra crispy chips',
              },
            ],
            fulfillments: [
              {
                type: 'DELIVERY',
                delivery_details: {
                  note: 'Ring bell',
                  recipient: {
                    display_name: 'Maya T.',
                    phone_number: '+61412345678',
                    address: {
                      address_line_1: '18 Hibberson St',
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

    const parsed = parseSquareBridgeWebhook(payload);
    expect(parsed.provider).toBe('SQUARE_BRIDGE');
    expect(parsed.channel).toBe('UBER_EATS');
    expect(parsed.eventId).toBe('sq_evt_ue_100');
    expect(parsed.externalOrderId).toBe('sq_ord_ue_100');
    expect(parsed.externalDisplayId).toBe('A4F2B');
    expect(parsed.fulfilment).toBe('DELIVERY');
    expect(parsed.customerName).toBe('Maya T.');
    expect(parsed.deliveryPostcode).toBe('2912');
    expect(parsed.totalCents).toBe(2690);
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0]?.externalSku).toBe('SKU-HSP-LRG');
    expect(parsed.items[0]?.modifiers).toHaveLength(2);
  });

  it('parses Square Bridge DoorDash pickup webhook', () => {
    const payload = {
      event_id: 'sq_evt_dd_200',
      type: 'order.created',
      data: {
        object: {
          order: {
            id: 'sq_ord_dd_200',
            source: { name: 'DoorDash Marketplace' },
            metadata: { display_id: 'DD-9921' },
            line_items: [
              {
                catalog_object_id: 'SKU-LAMB-ROLL',
                name: 'Lamb Kebab Roll',
                quantity: '2',
                base_price_money: { amount: 1590 },
              },
            ],
            fulfillments: [
              {
                type: 'PICKUP',
                pickup_details: {
                  recipient: { display_name: 'Liam K.' },
                },
              },
            ],
          },
        },
      },
    };

    const parsed = parseExternalWebhook('SQUARE_BRIDGE', payload);
    expect(parsed.channel).toBe('DOORDASH');
    expect(parsed.fulfilment).toBe('PICKUP');
    expect(parsed.externalDisplayId).toBe('DD-9921');
    expect(parsed.subtotalCents).toBe(3180);
    expect(parsed.totalCents).toBe(3180);
  });

  it('parses Deliverect DoorDash webhook', () => {
    const payload = {
      _id: 'dlv_ord_555',
      eventId: 'dlv_evt_555',
      channel: 14,
      channelOrderDisplayId: 'DD88A',
      orderType: 2,
      status: 'NEW',
      customer: { name: 'Chloe R.', phoneNumber: '+61499888777' },
      deliveryAddress: { street: '9 Gozzard St', city: 'Gungahlin', postalCode: '2912' },
      deliveryCost: 499,
      payment: { amount: 2489 },
      items: [
        {
          plu: 'PLU-CHICK-HSP',
          name: 'Chicken HSP',
          price: 1990,
          quantity: 1,
          subItems: [{ name: 'BBQ Sauce', price: 0, quantity: 1 }],
        },
      ],
    };

    const parsed = parseDeliverectWebhook(payload);
    expect(parsed.provider).toBe('DELIVERECT');
    expect(parsed.channel).toBe('DOORDASH');
    expect(parsed.externalOrderId).toBe('dlv_ord_555');
    expect(parsed.externalDisplayId).toBe('DD88A');
    expect(parsed.deliveryFeeCents).toBe(499);
    expect(parsed.totalCents).toBe(2489);
    expect(parsed.items[0]?.externalSku).toBe('PLU-CHICK-HSP');
    expect(parsed.items[0]?.modifiers[0]?.optionName).toBe('BBQ Sauce');
  });

  it('parses Doshii AU Uber Eats webhook', () => {
    const payload = {
      id: 'dsh_evt_777',
      event: 'order_created',
      data: {
        order: {
          id: 'dsh_ord_777',
          displayId: 'UE77Z',
          channel: 'ubereats',
          type: 'delivery',
          status: 'pending',
          total: 3200,
          consumer: {
            name: 'Noah B.',
            phone: '+61411222333',
            addressLine1: '55 Anthony Rolfe Ave',
            city: 'Gungahlin',
            postalCode: '2912',
          },
          items: [
            {
              posId: 'POS-MIX-PLATE',
              name: 'Mixed Grill Plate',
              unitPrice: 3200,
              quantity: 1,
              options: [{ name: 'Hummus', price: 0 }],
            },
          ],
        },
      },
    };

    const parsed = parseDoshiiWebhook(payload);
    expect(parsed.provider).toBe('DOSHII');
    expect(parsed.channel).toBe('UBER_EATS');
    expect(parsed.externalOrderId).toBe('dsh_ord_777');
    expect(parsed.externalDisplayId).toBe('UE77Z');
    expect(parsed.customerName).toBe('Noah B.');
    expect(parsed.totalCents).toBe(3200);
    expect(parsed.items[0]?.externalSku).toBe('POS-MIX-PLATE');
  });
});
