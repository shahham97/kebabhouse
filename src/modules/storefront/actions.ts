'use server';

import { z } from 'zod';
import crypto from 'crypto';
import { headers } from 'next/headers';
import { defineAction } from '@/lib/action';
import {
  createCustomerSession,
  destroyCustomerSession,
  hashSecret,
  verifySecret,
} from '@/lib/auth';
import { ConflictError, NotFoundError, UnauthorizedError, ValidationError } from '@/lib/errors';
import { confirmWebOrderPayment, createOrder } from '@/modules/orders/service';
import { getResolvedPaymentSecrets, getResolvedMailSecrets } from '@/lib/secrets';
import { sendResendEmail } from '@/lib/email/resend';
import { publishRealtime } from '@/lib/realtime';
import {
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
  checkOtp,
  clearPending,
  generateOtp,
  getPending,
  savePending,
} from './signup-otp';
import { parseStoreFeatureConfig } from '@/lib/store-config';
import { parseScheduledDateTimeInput } from '@/lib/time';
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
      select: { id: true, timezone: true },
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
      select: { id: true, timezone: true },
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
      select: { id: true, timezone: true },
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
      scheduledDate = parseScheduledDateTimeInput(input.scheduledFor, store.timezone);
      if (!scheduledDate) {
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
      redeemLoyaltyPoints: input.redeemLoyaltyPoints ?? 0,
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

    // Record normalized client IP for recent incomplete order recovery across browser tabs/profiles
    try {
      const h = await headers();
      const rawIp =
        h.get('cf-connecting-ip')?.trim() ||
        h.get('x-real-ip')?.trim() ||
        h.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        '';
      const host = (h.get('host') || '').toLowerCase();
      let clientIp = rawIp.replace(/^::ffff:/i, '');
      if (clientIp === '::1') clientIp = '127.0.0.1';
      if (!clientIp && (host.startsWith('localhost') || host.startsWith('127.0.0.1'))) {
        clientIp = '127.0.0.1';
      }
      if (clientIp && clientIp !== 'unknown') {
        await db.auditLog.create({
          data: {
            actorType: 'CUSTOMER',
            actorName: input.customerName.trim().slice(0, 80) || 'Guest',
            action: 'WEB_ORDER_IP',
            entity: 'Order',
            entityId: order.publicId,
            ip: clientIp,
            requestId: crypto.randomUUID(),
          },
        });
      }
    } catch {
      // Never block order placement if headers/audit log fails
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

const ACCOUNTS_NOTIFY_EMAIL = process.env.ACCOUNTS_NOTIFY_EMAIL || 'accounts@starkebabhouse.com.au';

/** Step 1: validate details, email a 6-digit OTP (valid 5 minutes). No account is created yet. */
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

    const prev = getPending(email);
    if (prev && Date.now() - prev.sentAt < OTP_RESEND_COOLDOWN_MS) {
      throw new ValidationError('A code was just sent. Please wait a few seconds before requesting another.');
    }

    const store = await db.store.findUnique({
      where: { slug: STORE_SLUG },
      select: { id: true, name: true, brandingJson: true },
    });
    if (!store) throw new NotFoundError('Store not found');

    const secrets = await getResolvedMailSecrets(store.id);
    const { mailConfig } = parseStoreFeatureConfig(store.brandingJson);
    if (!secrets.resendApiKey) {
      throw new ValidationError('Email verification is temporarily unavailable. Please try again later.');
    }

    const otp = generateOtp();
    const sent = await sendResendEmail(secrets.resendApiKey, {
      from: `${store.name} <${mailConfig.orderFromEmail}>`,
      to: email,
      subject: `${otp} is your ${store.name} verification code`,
      text: `Your ${store.name} verification code is ${otp}. It expires in 5 minutes. If you didn't request this, ignore this email.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px"><h2 style="margin:0 0 8px">${store.name}</h2><p>Use this code to finish creating your account:</p><p style="font-size:34px;font-weight:700;letter-spacing:8px;margin:16px 0">${otp}</p><p style="color:#666">This code expires in <b>5 minutes</b>. If you didn't request it, you can ignore this email.</p></div>`,
    });
    if (!sent.ok) {
      throw new ValidationError('We could not send the verification email. Please check the address and try again.');
    }

    savePending(email, otp, {
      name: input.name,
      phone: input.phone,
      passwordHash: await hashSecret(input.password),
    });

    return { email, otpRequired: true as const, expiresInSeconds: OTP_TTL_MS / 1000 };
  },
});

const verifyOtpSchema = z.object({
  email: z.string().trim().email(),
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
});

/** Step 2: verify the OTP; only then is the account created and signed in. */
export const customerVerifyOtpAction = defineAction({
  name: 'customer.verifyOtp',
  permission: 'public',
  rateLimit: 'login',
  schema: verifyOtpSchema,
  audit: false,
  handler: async (input, { db }) => {
    const email = input.email.toLowerCase();
    const result = checkOtp(email, input.otp);
    if (result.status === 'expired') {
      throw new ValidationError('This code has expired. Account creation failed - please start again.');
    }
    if (result.status === 'locked') {
      throw new ValidationError('Too many incorrect attempts. Account creation failed - please start again.');
    }
    if (result.status !== 'ok') {
      throw new ValidationError('Incorrect code. Please check the email and try again.');
    }

    const existing = await db.customer.findUnique({ where: { email } });
    if (existing) {
      clearPending(email);
      throw new ConflictError('An account with this email already exists. Please sign in.');
    }

    const { name, phone, passwordHash } = result.entry;
    const customer = await db.customer.create({
      data: {
        email,
        name,
        phone,
        passwordHash,
        emailVerified: true,
        loyaltyAccount: {
          create: { balance: 0 },
        },
      },
    });
    clearPending(email);

    await createCustomerSession(customer.id, customer.sessionVersion);

    try {
      const store = await db.store.findUnique({
        where: { slug: STORE_SLUG },
        select: { id: true, name: true, brandingJson: true },
      });
      if (store) {
        await ensureSubscriber(store.id, {
          email: customer.email,
          name: customer.name,
          phone: customer.phone,
          source: 'CUSTOMER',
        });

        await publishRealtime(`store:${store.id}:till`, 'customer.registered', {
          orderId: customer.id,
          customerName: customer.name,
          email: customer.email,
        });

        // Forward the new customer's email to the accounts mailbox.
        const secrets = await getResolvedMailSecrets(store.id);
        if (secrets.resendApiKey) {
          const { mailConfig } = parseStoreFeatureConfig(store.brandingJson);
          await sendResendEmail(secrets.resendApiKey, {
            from: `${store.name} <${mailConfig.orderFromEmail}>`,
            to: ACCOUNTS_NOTIFY_EMAIL,
            reply_to: customer.email,
            subject: `New customer account: ${customer.email}`,
            text: `A new customer registered.\nName: ${customer.name}\nEmail: ${customer.email}\nPhone: ${customer.phone}`,
          });
        }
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

const trackLookupSchema = z.object({
  orderNumber: z.string().trim().max(40).optional().default(''),
  email: z.string().trim().max(160).optional().default(''),
});

export const lookupOrderForTrackingAction = defineAction({
  name: 'storefront.track.lookup',
  permission: 'public',
  rateLimit: 'track',
  audit: false,
  schema: trackLookupSchema,
  handler: async ({ orderNumber, email }, { db }) => {
    const cleanNumber = orderNumber.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanNumber && !cleanEmail) {
      throw new ValidationError('Please enter either an order number or your email address.');
    }

    if (cleanNumber) {
      const bareNum = cleanNumber.replace(/^#/, '').toUpperCase();
      const withHashNum = `#${bareNum}`;

      const order = await db.order.findFirst({
        where: {
          OR: [{ number: bareNum }, { number: withHashNum }, { publicId: cleanNumber }],
        },
        orderBy: { createdAt: 'desc' },
        select: {
          publicId: true,
          number: true,
          trackingToken: true,
          status: true,
          paymentStatus: true,
          fulfilment: true,
          totalCents: true,
          createdAt: true,
        },
      });

      if (!order) {
        throw new ValidationError('No order found with that order number. Please double-check and try again.');
      }

      const terminalStatuses = new Set([
        'COMPLETED',
        'COLLECTED',
        'SERVED',
        'CANCELLED',
        'REFUNDED',
      ]);
      if (terminalStatuses.has(order.status)) {
        throw new ValidationError(
          `Order ${order.number} is already ${order.status.toLowerCase().replaceAll('_', ' ')}. Live tracking links expire once an order is complete.`
        );
      }

      return {
        mode: 'order_number' as const,
        orders: [
          {
            publicId: order.publicId,
            number: order.number,
            trackingToken: order.trackingToken,
            status: order.status,
            paymentStatus: order.paymentStatus,
            fulfilment: order.fulfilment,
            totalCents: order.totalCents,
            createdAt: order.createdAt.toISOString(),
          },
        ],
      };
    }

    // Email-based lookup: ONLY return the single latest order AND ONLY if it is still in progress
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new ValidationError('Please enter a valid email address.');
    }

    const latestOrder = await db.order.findFirst({
      where: {
        customerEmail: cleanEmail,
        status: { not: 'PENDING_PAYMENT' },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        publicId: true,
        number: true,
        trackingToken: true,
        status: true,
        paymentStatus: true,
        fulfilment: true,
        totalCents: true,
        createdAt: true,
      },
    });

    const terminalStatuses = new Set([
      'COMPLETED',
      'COLLECTED',
      'SERVED',
      'CANCELLED',
      'REFUNDED',
    ]);

    if (!latestOrder || terminalStatuses.has(latestOrder.status)) {
      throw new ValidationError(
        'No active order in progress was found for that email address.'
      );
    }

    return {
      mode: 'email' as const,
      orders: [
        {
          publicId: latestOrder.publicId,
          number: latestOrder.number,
          trackingToken: latestOrder.trackingToken,
          status: latestOrder.status,
          paymentStatus: latestOrder.paymentStatus,
          fulfilment: latestOrder.fulfilment,
          totalCents: latestOrder.totalCents,
          createdAt: latestOrder.createdAt.toISOString(),
        },
      ],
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
      select: { id: true, timezone: true },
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

const starRewardsSubscribeSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  name: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(30).optional(),
});

function computeRewardsTier(points: number): 'Bronze Star' | 'Silver Star' | 'Gold Star' {
  if (points >= 500) return 'Gold Star';
  if (points >= 200) return 'Silver Star';
  return 'Bronze Star';
}

export const subscribeStarRewardsAction = defineAction({
  name: 'storefront.subscribeStarRewards',
  permission: 'public',
  rateLimit: 'contact',
  schema: starRewardsSubscribeSchema,
  audit: false,
  handler: async (input, { db }) => {
    const store = await db.store.findUnique({
      where: { slug: STORE_SLUG },
      select: { id: true, timezone: true },
    });
    if (!store) throw new NotFoundError('Store not found');

    const cleanEmail = input.email.trim().toLowerCase();
    const existingSub = await db.emailSubscriber.findUnique({
      where: { storeId_email: { storeId: store.id, email: cleanEmail } },
      select: { id: true, status: true },
    });
    const alreadySubscribed = existingSub?.status === 'SUBSCRIBED';

    await ensureSubscriber(store.id, {
      email: cleanEmail,
      name: input.name || '',
      phone: input.phone || '',
      source: 'CUSTOMER',
      forceResubscribe: true,
    });

    // Upsert a single email-keyed profile + loyalty account (never duplicates)
    const customer = await db.customer.upsert({
      where: { email: cleanEmail },
      update: {
        ...(input.name ? { name: input.name } : {}),
        ...(input.phone ? { phone: input.phone } : {}),
      },
      create: {
        email: cleanEmail,
        name: input.name || cleanEmail.split('@')[0] || 'Star Rewards Member',
        phone: input.phone || '',
        loyaltyAccount: { create: { balance: 0 } },
      },
      include: { loyaltyAccount: true },
    });

    let loyaltyAccount = customer.loyaltyAccount;
    if (!loyaltyAccount) {
      loyaltyAccount = await db.loyaltyAccount.create({
        data: { customerId: customer.id, balance: 0 },
      });
    }

    // Back-link any prior guest orders placed with this email to this customer record
    await db.order.updateMany({
      where: {
        storeId: store.id,
        customerEmail: cleanEmail,
        customerId: null,
      },
      data: { customerId: customer.id },
    });

    const orderCount = await db.order.count({
      where: { storeId: store.id, customerEmail: cleanEmail },
    });

    const pointsBalance = loyaltyAccount.balance;
    return {
      subscribed: true,
      alreadySubscribed,
      email: cleanEmail,
      pointsBalance,
      tier: computeRewardsTier(pointsBalance),
      orderCount,
    };
  },
});

const loyaltyLookupSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

/**
 * Privacy-safe runtime Star Rewards subscriber & points lookup for checkout.
 * Never returns customer PII (name/phone/address) — only subscription status,
 * points balance, and active redemption rules.
 */
export const lookupLoyaltyByEmailAction = defineAction({
  name: 'storefront.lookupLoyaltyByEmail',
  permission: 'public',
  rateLimit: 'coupon',
  schema: loyaltyLookupSchema,
  audit: false,
  handler: async (input, { db }) => {
    const store = await db.store.findUnique({
      where: { slug: STORE_SLUG },
      select: { id: true, timezone: true },
    });
    if (!store) throw new NotFoundError('Store not found');

    const cleanEmail = input.email.trim().toLowerCase();
    const [subscriber, customer, rule] = await Promise.all([
      db.emailSubscriber.findUnique({
        where: { storeId_email: { storeId: store.id, email: cleanEmail } },
        select: { status: true },
      }),
      db.customer.findUnique({
        where: { email: cleanEmail },
        select: {
          id: true,
          loyaltyAccount: { select: { balance: true } },
        },
      }),
      db.loyaltyRule.findFirst({
        where: { storeId: store.id, active: true },
        select: {
          pointsPerDollar: true,
          redeemPointsBlock: true,
          redeemValueCents: true,
        },
      }),
    ]);

    const isSubscribed =
      subscriber?.status === 'SUBSCRIBED' || Boolean(customer?.loyaltyAccount);
    const pointsBalance = customer?.loyaltyAccount?.balance ?? 0;
    const redeemPointsBlock = rule?.redeemPointsBlock ?? 100;
    const redeemValueCents = rule?.redeemValueCents ?? 500;
    const pointsPerDollar = rule?.pointsPerDollar ?? 1;
    const maxRedeemBlocks =
      isSubscribed && redeemPointsBlock > 0
        ? Math.floor(pointsBalance / redeemPointsBlock)
        : 0;

    return {
      subscribed: isSubscribed,
      pointsBalance,
      tier: computeRewardsTier(pointsBalance),
      pointsPerDollar,
      redeemPointsBlock,
      redeemValueCents,
      canRedeem: maxRedeemBlocks > 0,
      maxRedeemBlocks,
    };
  },
});
