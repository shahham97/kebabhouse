import { z } from 'zod';

export const webPaymentModeSchema = z.enum([
  'CASH_ON_DELIVERY',
  'STRIPE',
  'TEST_CARD',
]);

export const placeWebOrderSchema = z
  .object({
    fulfilment: z.enum(['PICKUP', 'DELIVERY']),
    timing: z.enum(['ASAP', 'SCHEDULED']),
    scheduledFor: z.string().nullable().optional(),
    customerName: z.string().trim().min(2, 'Please enter your name').max(120),
    customerPhone: z.string().trim().min(6, 'Please enter a contact phone number').max(30),
    customerEmail: z.string().trim().email('Please enter a valid email address'),
    deliveryAddress: z.string().trim().max(300).nullable().optional(),
    deliverySuburb: z.string().trim().max(100).nullable().optional(),
    deliveryPostcode: z.string().trim().max(10).nullable().optional(),
    notes: z.string().trim().max(500).optional(),
    couponCode: z.string().trim().max(40).nullable().optional(),
    redeemLoyaltyPoints: z.number().int().min(0).max(100000).optional().default(0),
    idempotencyKey: z.string().trim().min(8).max(120),
    paymentMode: webPaymentModeSchema.default('TEST_CARD'),
    items: z
      .array(
        z.object({
          variantId: z.string().min(1),
          quantity: z.coerce.number().int().min(1).max(200),
          modifierOptionIds: z.array(z.string()).default([]),
          notes: z.string().max(300).optional(),
        })
      )
      .min(1, 'Your basket is empty'),
  })
  .refine(
    (data) => !(data.paymentMode === 'CASH_ON_DELIVERY' && data.fulfilment !== 'PICKUP'),
    {
      message:
        'Pay on Pickup is only available for pickup orders. Please choose an online payment method for delivery.',
      path: ['paymentMode'],
    }
  );

export type PlaceWebOrderInput = z.infer<typeof placeWebOrderSchema>;
