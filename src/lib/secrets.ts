import 'server-only';
import crypto from 'crypto';
import { unstable_cache } from 'next/cache';
import { db } from '@/lib/db';
import { env } from '@/config/env';
import { CACHE_TAGS, withMemoryCache } from '@/lib/cache';

export const PAYMENT_SECRET_KEYS = {
  STRIPE_PUBLISHABLE_KEY: 'STRIPE_PUBLISHABLE_KEY',
  STRIPE_SECRET_KEY: 'STRIPE_SECRET_KEY',
  STRIPE_WEBHOOK_SECRET: 'STRIPE_WEBHOOK_SECRET',
  PAYPAL_CLIENT_ID: 'PAYPAL_CLIENT_ID',
  PAYPAL_CLIENT_SECRET: 'PAYPAL_CLIENT_SECRET',
  PAYPAL_ENV: 'PAYPAL_ENV',
} as const;

export type PaymentSecretKey = (typeof PAYMENT_SECRET_KEYS)[keyof typeof PAYMENT_SECRET_KEYS];

export const MAIL_SECRET_KEYS = {
  RESEND_API_KEY: 'RESEND_API_KEY',
  RESEND_WEBHOOK_SECRET: 'RESEND_WEBHOOK_SECRET',
} as const;

export type MailSecretKey = (typeof MAIL_SECRET_KEYS)[keyof typeof MAIL_SECRET_KEYS];

function getAesKey(): Buffer {
  const raw = env.ENCRYPTION_KEY;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw).digest();
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(cipherText: string): string {
  const parts = cipherText.split(':');
  if (parts.length !== 3) return '';
  const [ivHex, tagHex, dataHex] = parts;
  if (!ivHex || !tagHex || !dataHex) return '';
  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getAesKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

export function maskSecretValue(plain: string): string {
  const trimmed = plain.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '••••••••';
  const prefix = trimmed.slice(0, 6);
  const suffix = trimmed.slice(-4);
  return `${prefix}••••${suffix}`;
}

export interface ResolvedPaymentSecrets {
  stripePublishableKey: string;
  stripeSecretKey: string;
  stripeWebhookSecret: string;
  paypalClientId: string;
  paypalClientSecret: string;
  paypalEnv: 'sandbox' | 'live';
}

export interface MaskedPaymentSettings {
  stripePublishableKey: string;
  stripeSecretKeyMasked: string;
  stripeWebhookSecretMasked: string;
  paypalClientId: string;
  paypalClientSecretMasked: string;
  paypalEnv: 'sandbox' | 'live';
  hasLiveStripe: boolean;
  hasLivePayPal: boolean;
}

async function fetchPaymentSecrets(storeId?: string): Promise<ResolvedPaymentSecrets> {
  let resolvedStoreId = storeId;
  if (!resolvedStoreId) {
    const store = await db.store.findFirst({
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    resolvedStoreId = store?.id;
  }

  const rows = resolvedStoreId
    ? await db.secretSetting.findMany({
        where: {
          storeId: resolvedStoreId,
          key: { in: Object.values(PAYMENT_SECRET_KEYS) },
        },
      })
    : [];

  const map = new Map<string, string>();
  for (const row of rows) {
    const val = decryptSecret(row.cipherText);
    if (val) map.set(row.key, val);
  }

  const stripePublishableKey =
    map.get(PAYMENT_SECRET_KEYS.STRIPE_PUBLISHABLE_KEY) ||
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ||
    '';
  const stripeSecretKey =
    map.get(PAYMENT_SECRET_KEYS.STRIPE_SECRET_KEY) || process.env.STRIPE_SECRET_KEY || '';
  const stripeWebhookSecret =
    map.get(PAYMENT_SECRET_KEYS.STRIPE_WEBHOOK_SECRET) ||
    process.env.STRIPE_WEBHOOK_SECRET ||
    '';
  const paypalClientId =
    map.get(PAYMENT_SECRET_KEYS.PAYPAL_CLIENT_ID) ||
    process.env.PAYPAL_CLIENT_ID ||
    process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID ||
    '';
  const paypalClientSecret =
    map.get(PAYMENT_SECRET_KEYS.PAYPAL_CLIENT_SECRET) || process.env.PAYPAL_CLIENT_SECRET || '';
  const rawPayPalEnv = map.get(PAYMENT_SECRET_KEYS.PAYPAL_ENV) || process.env.PAYPAL_ENV || 'sandbox';
  const paypalEnv: 'sandbox' | 'live' = rawPayPalEnv === 'live' ? 'live' : 'sandbox';

  return {
    stripePublishableKey,
    stripeSecretKey,
    stripeWebhookSecret,
    paypalClientId,
    paypalClientSecret,
    paypalEnv,
  };
}

const getResolvedPaymentSecretsL2 = unstable_cache(
  fetchPaymentSecrets,
  ['resolved-payment-secrets'],
  { revalidate: 120, tags: [CACHE_TAGS.settings] }
);

export function getResolvedPaymentSecrets(storeId?: string): Promise<ResolvedPaymentSecrets> {
  return withMemoryCache(
    `resolved-payment-secrets:${storeId ?? 'default'}`,
    { ttlMs: 120_000, staleMs: 300_000, tags: [CACHE_TAGS.settings] },
    () => getResolvedPaymentSecretsL2(storeId)
  );
}

export async function getMaskedPaymentSettings(storeId: string): Promise<MaskedPaymentSettings> {
  const resolved = await fetchPaymentSecrets(storeId);
  return {
    stripePublishableKey: resolved.stripePublishableKey,
    stripeSecretKeyMasked: resolved.stripeSecretKey
      ? maskSecretValue(resolved.stripeSecretKey)
      : '',
    stripeWebhookSecretMasked: resolved.stripeWebhookSecret
      ? maskSecretValue(resolved.stripeWebhookSecret)
      : '',
    paypalClientId: resolved.paypalClientId,
    paypalClientSecretMasked: resolved.paypalClientSecret
      ? maskSecretValue(resolved.paypalClientSecret)
      : '',
    paypalEnv: resolved.paypalEnv,
    hasLiveStripe: Boolean(resolved.stripePublishableKey && resolved.stripeSecretKey),
    hasLivePayPal: Boolean(resolved.paypalClientId && resolved.paypalClientSecret),
  };
}

export async function upsertPaymentSecret(
  storeId: string,
  key: PaymentSecretKey,
  plainValue: string
): Promise<void> {
  const trimmed = plainValue.trim();
  if (!trimmed) return;
  const cipherText = encryptSecret(trimmed);
  const masked =
    key === PAYMENT_SECRET_KEYS.PAYPAL_ENV ? trimmed : maskSecretValue(trimmed);

  await db.secretSetting.upsert({
    where: { storeId_key: { storeId, key } },
    update: { cipherText, masked },
    create: { storeId, key, cipherText, masked },
  });
}

export async function deletePaymentSecret(storeId: string, key: PaymentSecretKey): Promise<void> {
  await db.secretSetting.deleteMany({
    where: { storeId, key },
  });
}

export interface ResolvedMailSecrets {
  resendApiKey: string;
  resendWebhookSecret: string;
}

export interface MaskedMailSettings {
  resendApiKeyMasked: string;
  resendWebhookSecretMasked: string;
  hasResendApiKey: boolean;
  hasResendWebhookSecret: boolean;
}

async function fetchMailSecrets(storeId?: string): Promise<ResolvedMailSecrets> {
  let resolvedStoreId = storeId;
  if (!resolvedStoreId) {
    const store = await db.store.findFirst({
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    resolvedStoreId = store?.id;
  }

  const rows = resolvedStoreId
    ? await db.secretSetting.findMany({
        where: {
          storeId: resolvedStoreId,
          key: { in: Object.values(MAIL_SECRET_KEYS) },
        },
      })
    : [];

  const map = new Map<string, string>();
  for (const row of rows) {
    const val = decryptSecret(row.cipherText);
    if (val) map.set(row.key, val);
  }

  const resendApiKey =
    map.get(MAIL_SECRET_KEYS.RESEND_API_KEY) || process.env.RESEND_API_KEY || '';
  const resendWebhookSecret =
    map.get(MAIL_SECRET_KEYS.RESEND_WEBHOOK_SECRET) || process.env.RESEND_WEBHOOK_SECRET || '';

  return { resendApiKey, resendWebhookSecret };
}

export async function getResolvedMailSecrets(storeId?: string): Promise<ResolvedMailSecrets> {
  return withMemoryCache(
    `resolved-mail-secrets:${storeId ?? 'default'}`,
    { ttlMs: 120_000, tags: [CACHE_TAGS.settings] },
    () => fetchMailSecrets(storeId)
  );
}

export async function getMaskedMailSettings(storeId: string): Promise<MaskedMailSettings> {
  const resolved = await fetchMailSecrets(storeId);
  return {
    resendApiKeyMasked: resolved.resendApiKey ? maskSecretValue(resolved.resendApiKey) : '',
    resendWebhookSecretMasked: resolved.resendWebhookSecret
      ? maskSecretValue(resolved.resendWebhookSecret)
      : '',
    hasResendApiKey: Boolean(resolved.resendApiKey),
    hasResendWebhookSecret: Boolean(resolved.resendWebhookSecret),
  };
}

export async function upsertMailSecret(
  storeId: string,
  key: MailSecretKey,
  plainValue: string
): Promise<void> {
  const trimmed = plainValue.trim();
  if (!trimmed) return;
  const cipherText = encryptSecret(trimmed);
  const masked = maskSecretValue(trimmed);

  await db.secretSetting.upsert({
    where: { storeId_key: { storeId, key } },
    update: { cipherText, masked },
    create: { storeId, key, cipherText, masked },
  });
}

export async function deleteMailSecret(storeId: string, key: MailSecretKey): Promise<void> {
  await db.secretSetting.deleteMany({
    where: { storeId, key },
  });
}
