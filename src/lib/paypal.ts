import 'server-only';
import { getResolvedPaymentSecrets } from '@/lib/secrets';

export async function getPayPalConfig(storeId?: string) {
  const secrets = await getResolvedPaymentSecrets(storeId);
  const clientId = secrets.paypalClientId;
  const clientSecret = secrets.paypalClientSecret;
  const envMode = secrets.paypalEnv;
  const baseUrl =
    envMode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';

  return {
    clientId,
    clientSecret,
    envMode,
    baseUrl,
    isConfigured: Boolean(clientId && clientSecret),
  };
}

export async function getPayPalAccessToken(): Promise<string> {
  const { clientId, clientSecret, baseUrl, isConfigured } = await getPayPalConfig();
  if (!isConfigured) {
    throw new Error('PayPal is not configured');
  }

  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetch(`${baseUrl}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    cache: 'no-store',
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`PayPal OAuth failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('PayPal OAuth response missing access_token');
  }
  return data.access_token;
}

export async function createPayPalOrder(args: {
  amountCents: number;
  currency?: string;
  referenceId: string;
  description: string;
}): Promise<{ paypalOrderId: string; status: string }> {
  const { baseUrl } = await getPayPalConfig();
  const accessToken = await getPayPalAccessToken();
  const value = (args.amountCents / 100).toFixed(2);

  const res = await fetch(`${baseUrl}/v2/checkout/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: args.referenceId,
          description: args.description,
          amount: {
            currency_code: args.currency ?? 'AUD',
            value,
          },
        },
      ],
    }),
    cache: 'no-store',
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`PayPal create order failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as { id?: string; status?: string };
  if (!data.id) {
    throw new Error('PayPal create order response missing id');
  }

  return {
    paypalOrderId: data.id,
    status: data.status ?? 'CREATED',
  };
}

export async function capturePayPalOrder(paypalOrderId: string): Promise<{
  status: string;
  captureId: string | null;
  raw: unknown;
}> {
  const { baseUrl } = await getPayPalConfig();
  const accessToken = await getPayPalAccessToken();

  const res = await fetch(
    `${baseUrl}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`PayPal capture failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as {
    id?: string;
    status?: string;
    purchase_units?: Array<{
      payments?: {
        captures?: Array<{
          id?: string;
          status?: string;
        }>;
      };
    }>;
  };

  const capture = data.purchase_units?.[0]?.payments?.captures?.[0];
  return {
    status: capture?.status ?? data.status ?? 'UNKNOWN',
    captureId: capture?.id ?? data.id ?? null,
    raw: data,
  };
}
