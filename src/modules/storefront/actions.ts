'use server';

import { z } from 'zod';
import crypto from 'crypto';
import { defineAction } from '@/lib/action';
import {
  createCustomerSession,
  destroyCustomerSession,
  hashSecret,
  verifySecret,
} from '@/lib/auth';
import { ConflictError, NotFoundError, UnauthorizedError, ValidationError } from '@/lib/errors';
import { confirmWebOrderPayment, createOrder } from '@/modules/orders/service';
import { getResolvedPaymentSecrets } from '@/lib/secrets';
import { parseStoreFeatureConfig } from '@/lib/store-config';
import { ensureSubscriber, ingestInboundEmail } from '@/modules/mail/service';
import { STORE_SLUG } from './queries';
import { placeWebOrderSchema } from './schemas';

const postcodeSchema = z.object({
  postcode: z.string().trim().min(3, 'Enter a valid Australian postcode').max(10),
});

export const checkDeliveryPostcodeAction = defineAction({
  name: 'storefront.checkPostcode',
  permission: 'public',
  schema: postcodeSchema,
  audit: false,
  handler: async (input, { db }) => {
    const store = await db.store.findUnique({
      where: { slug: STORE_SLUG },
      select: { id: true },
    });
    if (!store) throw new NotFoundError('Store not found');

    const zones = await db.deliveryZone.findMany({
      where: { storeId: store.id, active: true },
    });

    const postcode = input.postcode.trim();
    const matched = zones.find((z) =>
      z.postcodes
        .split(',')
        .map((p) => p.trim())
        .includes(postcode)
    );

    if (!matched) {
      return {
        deliverable: false as const,
        postcode,
        message: "We don't deliver there yet, try Pickup!",
      };
    }

    return {
      deliverable: true as const,
      postcode,
      zone: {
        id: matched.id,
        name: matched.name,
        feeCents: matched.feeCents,
        minOrderCents: matched.minOrderCents,
        travelMinutes: matched.travelMinutes,
      },
    };
  },
});

const validateCouponSchema = z.object({
  code: z.string().trim().min(2, 'Enter a coupon code').max(40),
  subtotalCents: z.number().int().min(0),
});

export const validateCouponAction = defineAction({
  name: 'storefront.validateCoupon',
  permission: 'public',
  rateLimit: 'coupon',
  schema: validateCouponSchema,
  audit: false,
  handler: async (input, { db }) => {
    const store = await db.store.findUnique({
      where: { slug: STORE_SLUG },
      select: { id: true },
    });
    if (!store) throw new NotFoundError('Store not found');

    const code = input.code.trim().toUpperCase();
    const coupon = await db.coupon.findFirst({
      where: { storeId: store.id, code, active: true },
    });

    if (!coupon) {
      throw new ValidationError(`Coupon "${code}" is invalid or no longer active`);
    }

    const now = new Date();
    if (coupon.startsAt && coupon.startsAt > now) {
      throw new ValidationError(`Coupon "${code}" is not active yet`);
    }
    if (coupon.endsAt && coupon.endsAt < now) {
      throw new ValidationError(`Coupon "${code}" has expired`);
    }
    if (coupon.maxUses && coupon.usedCount >= coupon.maxUses) {
      throw new ValidationError(`Coupon "${code}" has reached its redemption limit`);
    }
    if (input.subtotalCents < coupon.minSpendCents) {
      const minDollars = (coupon.minSpendCents / 100).toFixed(2);
      throw new ValidationError(`Minimum spend of $${minDollars} required for "${code}"`);
    }

    const discountCents =
      coupon.kind === 'PERCENT'
        ? Math.min(input.subtotalCents, Math.round((input.subtotalCents * coupon.value) / 100))
        : Math.min(input.subtotalCents, coupon.value);

    return {
      code: coupon.code,
      kind: coupon.kind as 'PERCENT' | 'FIXED',
      value: coupon.value,
      minSpendCents: coupon.minSpendCents,
      discountCents,
      label:
        coupon.kind === 'PERCENT'
          ? `${coupon.value}% off`
          : `$${(coupon.value / 100).toFixed(2)} off`,
    };
  },
});

export const placeWebOrderAction = defineAction({
  name: 'storefront.placeWebOrder',
  permission: 'public',
  rateLimit: 'checkout',
  schema: placeWebOrderSchema,
  audit: false,
  handler: async (input, { actor, db }) => {
    const store = await db.store.findUnique({
      where: { slug: STORE_SLUG },
      select: { id: true },
    });
    if (!store) throw new NotFoundError('Store not found');

    const secrets = await getResolvedPaymentSecrets(store.id);
    const hasLiveStripe = Boolean(secrets.stripeSecretKey && secrets.stripePublishableKey);

    if (input.paymentMode === 'TEST_CARD' && hasLiveStripe) {
      throw new ValidationError(
        'Test card checkout is only available in development when live Stripe keys are not set.'
      );
    }

    if (input.fulfilment === 'DELIVERY') {
      if (!input.deliveryAddress?.trim()) {
        throw new ValidationError('Street address is required for delivery');
      }
      if (!input.deliveryPostcode?.trim()) {
        throw new ValidationError('Postcode is required for delivery');
      }
    }

    let scheduledDate: Date | null = null;
    if (input.timing === 'SCHEDULED') {
      if (!input.scheduledFor) {
        throw new ValidationError('Please select a scheduled date and time');
      }
      scheduledDate = new Date(input.scheduledFor);
      if (Number.isNaN(scheduledDate.getTime())) {
        throw new ValidationError('Invalid scheduled date/time');
      }
    }

    const order = await createOrder({
      storeId: store.id,
      channel: 'WEB',
      fulfilment: input.fulfilment,
      timing: input.timing,
      scheduledFor: scheduledDate,
      customerId: actor.type === 'customer' ? actor.id : null,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      customerEmail: input.customerEmail,
      deliveryAddress: input.fulfilment === 'DELIVERY' ? input.deliveryAddress : null,
      deliverySuburb: input.fulfilment === 'DELIVERY' ? input.deliverySuburb : null,
      deliveryPostcode: input.fulfilment === 'DELIVERY' ? input.deliveryPostcode : null,
      notes: input.notes,
      couponCode: input.couponCode || null,
      idempotencyKey: input.idempotencyKey,
      paymentMode: input.paymentMode,
      items: input.items,
    });

    // Dev fallback only: auto-confirm when TEST_CARD (or STRIPE without live keys).
    // CASH_ON_DELIVERY remains UNPAID (already sent straight to KDS/Till).
    // PAYPAL and live STRIPE remain PENDING_PAYMENT until capture / PaymentIntent confirmation.
    const shouldAutoConfirmTestCard =
      input.paymentMode === 'TEST_CARD' ||
      (input.paymentMode === 'STRIPE' && !hasLiveStripe);

    if (shouldAutoConfirmTestCard && order.paymentStatus !== 'PAID') {
      const paymentKey = `pay_web_${input.idempotencyKey}`;
      const stripePiId = `pi_test_${crypto.createHash('sha256').update(paymentKey).digest('hex').slice(0, 16)}`;
      await confirmWebOrderPayment({
        orderId: order.id,
        amountCents: order.totalCents,
        method: 'CARD_ONLINE',
        stripePiId,
        cardBrand: 'Visa',
        cardLast4: '4242',
        actorName: 'Test Card Fallback',
        idempotencyKey: paymentKey,
      });
    }

    return {
      orderId: order.id,
      publicId: order.publicId,
      number: order.number,
      trackingToken: order.trackingToken,
      totalCents: order.totalCents,
      paymentStatus: shouldAutoConfirmTestCard ? 'PAID' : order.paymentStatus,
      status: order.status,
    };
  },
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(120),
  email: z.string().trim().email('Enter a valid email address'),
  phone: z.string().trim().max(30).optional().default(''),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
});

export const customerRegisterAction = defineAction({
  name: 'customer.register',
  permission: 'public',
  rateLimit: 'login',
  schema: registerSchema,
  audit: false,
  handler: async (input, { db }) => {
    const email = input.email.toLowerCase();
    const existing = await db.customer.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictError('An account with this email already exists. Please sign in.');
    }

    const passwordHash = await hashSecret(input.password);
    const customer = await db.customer.create({
      data: {
        email,
        name: input.name,
        phone: input.phone,
        passwordHash,
        loyaltyAccount: {
          create: { balance: 0 },
        },
      },
    });

    await createCustomerSession(customer.id, customer.sessionVersion);

    try {
      const store = await db.store.findUnique({
        where: { slug: STORE_SLUG },
        select: { id: true },
      });
      if (store) {
        await ensureSubscriber(store.id, {
          email: customer.email,
          name: customer.name,
          phone: customer.phone,
          source: 'CUSTOMER',
        });
      }
    } catch {
      // Non-fatal: never block customer registration
    }

    return {
      id: customer.id,
      name: customer.name,
      email: customer.email,
    };
  },
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});

export const customerLoginAction = defineAction({
  name: 'customer.login',
  permission: 'public',
  rateLimit: 'login',
  schema: loginSchema,
  audit: false,
  handler: async (input, { db }) => {
    const email = input.email.toLowerCase();
    const customer = await db.customer.findUnique({ where: { email } });
    if (!customer || !customer.passwordHash) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const ok = await verifySecret(input.password, customer.passwordHash);
    if (!ok) {
      throw new UnauthorizedError('Invalid email or password');
    }

    await createCustomerSession(customer.id, customer.sessionVersion);

    try {
      const store = await db.store.findUnique({
        where: { slug: STORE_SLUG },
        select: { id: true },
      });
      if (store) {
        await ensureSubscriber(store.id, {
          email: customer.email,
          name: customer.name,
          phone: customer.phone,
          source: 'CUSTOMER',
        });
      }
    } catch {
      // Non-fatal: never block customer registration
    }

    return {
      id: customer.id,
      name: customer.name,
      email: customer.email,
    };
  },
});

export const customerLogoutAction = defineAction({
  name: 'customer.logout',
  permission: 'public',
  schema: z.object({}).optional(),
  audit: false,
  handler: async () => {
    await destroyCustomerSession();
    return { loggedOut: true };
  },
});

export const lookupOrderForTrackingAction = defineAction({
  name: 'storefront.track.lookup',
  permission: 'public',
  rateLimit: 'track',
  audit: false,
  schema: z.object({
    orderNumber: z.string().trim().min(3, 'Enter your order number (e.g. #SK-0001)'),
    contact: z.string().trim().min(4, 'Enter the email or phone used on your order'),
  }),
  handler: async ({ orderNumber, contact }, { db }) => {
    const normalizedNum = orderNumber.startsWith('#')
      ? orderNumber.toUpperCase()
      : `#${orderNumber.toUpperCase()}`;

    const order = await db.order.findFirst({
      where: {
        OR: [{ number: normalizedNum }, { publicId: orderNumber }],
      },
      orderBy: { createdAt: 'desc' },
      select: {
        publicId: true,
        number: true,
        trackingToken: true,
        customerEmail: true,
        customerPhone: true,
      },
    });

    if (!order) {
      throw new ValidationError('Order not found. Double-check your order number and contact.');
    }

    const emailMatch =
      !!order.customerEmail &&
      order.customerEmail.toLowerCase().trim() === contact.toLowerCase().trim();
    const phoneDigits = contact.replace(/\D/g, '');
    const orderPhoneDigits = order.customerPhone.replace(/\D/g, '');
    const phoneMatch =
      phoneDigits.length >= 6 && orderPhoneDigits.endsWith(phoneDigits.slice(-6));

    if (!emailMatch && !phoneMatch) {
      throw new ValidationError('Order not found. Double-check your order number and contact.');
    }

    return {
      publicId: order.publicId,
      number: order.number,
      trackingToken: order.trackingToken,
    };
  },
});

const contactInquirySchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(120),
  email: z.string().trim().email('Please enter a valid email address'),
  subject: z.string().trim().min(2, 'Please enter a subject').max(200),
  message: z.string().trim().min(5, 'Please write a short message').max(4000),
  subscribeToOffers: z.boolean().optional().default(false),
});

export const submitContactInquiryAction = defineAction({
  name: 'storefront.submitContactInquiry',
  permission: 'public',
  rateLimit: 'contact',
  schema: contactInquirySchema,
  audit: false,
  handler: async (input, { db }) => {
    const store = await db.store.findUnique({
      where: { slug: STORE_SLUG },
      select: { id: true, brandingJson: true },
    });
    if (!store) throw new NotFoundError('Store not found');

    const { mailConfig } = parseStoreFeatureConfig(store.brandingJson);

    const res = await ingestInboundEmail({
      storeId: store.id,
      fromEmail: input.email,
      fromName: input.name,
      toEmail: mailConfig.supportEmail,
      subject: input.subject,
      textBody: input.message,
      channel: 'CONTACT_FORM',
    });

    if (res.ignored) {
      throw new ValidationError('Please enter a valid customer email address');
    }

    if (input.subscribeToOffers) {
      await ensureSubscriber(store.id, {
        email: input.email,
        name: input.name,
        source: 'INQUIRY',
        forceResubscribe: true,
      }).catch(() => {});
    }

    return {
      sent: true,
      threadId: res.threadId,
    };
  },
});

const newsletterSignupSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  name: z.string().trim().max(120).optional().default(''),
});

export const subscribeNewsletterAction = defineAction({
  name: 'storefront.subscribeNewsletter',
  permission: 'public',
  rateLimit: 'contact',
  schema: newsletterSignupSchema,
  audit: false,
  handler: async (input, { db }) => {
    const store = await db.store.findUnique({
      where: { slug: STORE_SLUG },
      select: { id: true },
    });
    if (!store) throw new NotFoundError('Store not found');

    await ensureSubscriber(store.id, {
      email: input.email,
      name: input.name,
      source: 'FOOTER',
      forceResubscribe: true,
    });

    return { subscribed: true, email: input.email.toLowerCase() };
  },
});
