import crypto from 'crypto';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  parseEmailAddress,
  verifyResendWebhookSignature,
} from '@/lib/email/resend';
import {
  DEFAULT_OFFER_TEMPLATES,
  DEFAULT_REPLY_TEMPLATES,
  escapeHtml,
  renderInquiryReplyEmail,
  renderOfferEmail,
  renderOrderEmail,
} from '@/lib/email/templates';
import {
  DEFAULT_MAIL_CONFIG,
  mergeStoreFeatureConfig,
  parseStoreFeatureConfig,
} from '@/lib/store-config';

const STORE_CTX = {
  name: 'Star Kebab House',
  phone: '(02) 5136 1143',
  email: 'support@starkebabhouse.com.au',
  address: 'Shop 9, 33 Hibberson Street, Gungahlin ACT 2912',
  abn: '51 824 753 556',
  timezone: 'Australia/Sydney',
};

describe('Mail System Unit Tests', () => {
  it('parses display-name and plain email addresses cleanly', () => {
    expect(parseEmailAddress('Sarah Patel <Sarah@Example.COM>')).toEqual({
      email: 'sarah@example.com',
      name: 'Sarah Patel',
    });
    expect(parseEmailAddress('"Star Guest" <guest@test.au>')).toEqual({
      email: 'guest@test.au',
      name: 'Star Guest',
    });
    expect(parseEmailAddress('  plain@domain.com.au ')).toEqual({
      email: 'plain@domain.com.au',
      name: '',
    });
  });

  it('verifies Svix/Resend HMAC-SHA256 webhook signatures and rejects tampered/stale payloads', () => {
    const rawSecret = crypto.randomBytes(32);
    const webhookSecret = `whsec_${rawSecret.toString('base64')}`;
    const svixId = 'msg_2nTest123';
    const nowSec = 1_780_000_000;
    const svixTimestamp = String(nowSec);
    const rawBody = JSON.stringify({ type: 'email.received', data: { email_id: 'em_123' } });

    const sig = crypto
      .createHmac('sha256', rawSecret)
      .update(`${svixId}.${svixTimestamp}.${rawBody}`)
      .digest('base64');

    expect(
      verifyResendWebhookSignature({
        rawBody,
        svixId,
        svixTimestamp,
        svixSignature: `v1,${sig}`,
        webhookSecret,
        nowSec,
      })
    ).toBe(true);

    // Rotated/multiple signatures
    expect(
      verifyResendWebhookSignature({
        rawBody,
        svixId,
        svixTimestamp,
        svixSignature: `v1,invalidSig== v1,${sig}`,
        webhookSecret,
        nowSec,
      })
    ).toBe(true);

    // Tampered body fails
    expect(
      verifyResendWebhookSignature({
        rawBody: rawBody + ' ',
        svixId,
        svixTimestamp,
        svixSignature: `v1,${sig}`,
        webhookSecret,
        nowSec,
      })
    ).toBe(false);

    // Stale timestamp (> 300s) fails
    expect(
      verifyResendWebhookSignature({
        rawBody,
        svixId,
        svixTimestamp,
        svixSignature: `v1,${sig}`,
        webhookSecret,
        nowSec: nowSec + 600,
      })
    ).toBe(false);
  });

  it('renders Offer, Reply, and Order emails with Star Kebab logo and XSS escaping', () => {
    const offerDesign = {
      ...DEFAULT_OFFER_TEMPLATES[0]!.design,
      headline: 'Weekend Deal <script>alert(1)</script>',
      couponCode: 'STAR15',
    };
    const offer = renderOfferEmail({
      design: offerDesign,
      store: STORE_CTX,
      siteUrl: 'https://www.starkebabhouse.com.au',
      unsubscribeUrl: 'https://www.starkebabhouse.com.au/api/mail/unsubscribe?token=abc',
      recipientName: 'Amina',
    });

    expect(offer.html).toContain('/images/logo-transparent.png');
    expect(offer.html).toContain('STAR15');
    expect(offer.html).toContain('unsubscribe?token=abc');
    expect(offer.html).not.toContain('<script>');
    expect(offer.html).toContain(escapeHtml('<script>alert(1)</script>'));

    const replyTpl = DEFAULT_REPLY_TEMPLATES[0]!;
    const reply = renderInquiryReplyEmail({
      subject: replyTpl.subject,
      bodyText: `${replyTpl.design.greeting}\n\n${replyTpl.design.body}`,
      customerName: 'Liam',
      store: STORE_CTX,
      siteUrl: 'https://www.starkebabhouse.com.au',
      calloutTitle: replyTpl.design.calloutTitle,
      calloutText: replyTpl.design.calloutText,
      signOff: replyTpl.design.signOff,
    });
    expect(reply.html).toContain('Hi Liam,');
    expect(reply.html).toContain('/images/logo-transparent.png');

    const orderEmail = renderOrderEmail({
      event: 'RECEIVED',
      recipientRole: 'admin',
      store: STORE_CTX,
      siteUrl: 'https://www.starkebabhouse.com.au',
      order: {
        publicId: 'ord_test_1',
        number: '#SK-0099',
        channel: 'WEB',
        fulfilment: 'DELIVERY',
        timing: 'ASAP',
        status: 'IN_KITCHEN',
        paymentStatus: 'PAID',
        customerName: 'Samira',
        customerPhone: '0412 345 678',
        customerEmail: 'samira@example.com',
        deliveryAddress: '10 Hibberson St',
        deliverySuburb: 'Gungahlin',
        deliveryPostcode: '2912',
        subtotalCents: 2200,
        discountCents: 0,
        deliveryFeeCents: 495,
        surchargeCents: 0,
        gstCents: 245,
        totalCents: 2695,
        trackingToken: 'tok_123',
        items: [
          {
            productName: 'Charcoal Lamb Kebab',
            variantName: 'Large',
            quantity: 1,
            lineTotalCents: 1700,
            modifiersJson: [{ optionName: 'Garlic Toum' }],
          },
        ],
      },
    });
    expect(orderEmail.subject).toContain('#SK-0099');
    expect(orderEmail.html).toContain('/images/logo-transparent.png');
    expect(orderEmail.html).toContain('$26.95');
    expect(orderEmail.html).toContain('admin.starkebabhouse.com.au/orders');
  });

  it('parses and merges mailConfig in StoreFeatureConfig without clobbering existing settings', () => {
    const existing = {
      inventoryTrackingEnabled: false,
      customExtraKey: 'keep-me',
      checkoutPromoPopup: { enabled: true, title: 'Save $5' },
    };
    const parsed = parseStoreFeatureConfig(existing);
    expect(parsed.inventoryTrackingEnabled).toBe(false);
    expect(parsed.mailConfig.orderFromEmail).toBe(DEFAULT_MAIL_CONFIG.orderFromEmail);
    expect(parsed.mailConfig.supportEmail).toBe(DEFAULT_MAIL_CONFIG.supportEmail);
    expect(parsed.mailConfig.teamFromEmail).toBe(DEFAULT_MAIL_CONFIG.teamFromEmail);
    expect(parsed.mailConfig.infoFromEmail).toBe(DEFAULT_MAIL_CONFIG.infoFromEmail);
    expect(parsed.mailConfig.adminNotificationEmail).toBe('starkebabhousegungahlin@gmail.com');

    const merged = mergeStoreFeatureConfig(existing, {
      mailConfig: {
        ...parsed.mailConfig,
        adminNotificationEmail: 'custom@gmail.com',
      },
    });
    expect(merged.customExtraKey).toBe('keep-me');
    expect(merged.inventoryTrackingEnabled).toBe(false);
    expect(parseStoreFeatureConfig(merged).mailConfig.adminNotificationEmail).toBe('custom@gmail.com');
  });
});
