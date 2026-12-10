import 'server-only';
import crypto from 'crypto';

const RESEND_API_BASE = 'https://api.resend.com';

export interface ParsedEmailAddress {
  email: string;
  name: string;
}

/**
 * Parses headers like `"Jane Doe <Jane@Example.com>"`, `"<jane@example.com>"`, or `"jane@example.com"`
 * into a lowercased, trimmed email address and optional display name.
 */
export function parseEmailAddress(raw: string): ParsedEmailAddress {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { email: '', name: '' };

  const angleMatch = trimmed.match(/^(.*?)\s*<([^<>]+)>$/);
  if (angleMatch) {
    const rawName = (angleMatch[1] ?? '').trim().replace(/^["']|["']$/g, '');
    const email = (angleMatch[2] ?? '').trim().toLowerCase();
    return { email, name: rawName };
  }

  return { email: trimmed.toLowerCase(), name: '' };
}

/**
 * Verifies Resend (Svix) webhook HMAC-SHA256 signatures without external packages.
 * Signed string: `${svixId}.${svixTimestamp}.${rawBody}`.
 */
export function verifyResendWebhookSignature(args: {
  rawBody: string;
  svixId: string | null;
  svixTimestamp: string | null;
  svixSignature: string | null;
  webhookSecret: string;
  toleranceSec?: number;
  nowSec?: number;
}): boolean {
  const { rawBody, svixId, svixTimestamp, svixSignature, webhookSecret } = args;
  if (!svixId || !svixTimestamp || !svixSignature || !webhookSecret) {
    return false;
  }

  const ts = Number(svixTimestamp);
  if (!Number.isFinite(ts)) return false;

  const tolerance = args.toleranceSec ?? 300;
  const nowSec = args.nowSec ?? Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - ts) > tolerance) {
    return false;
  }

  const secretBody = webhookSecret.startsWith('whsec_')
    ? webhookSecret.slice('whsec_'.length)
    : webhookSecret;
  if (!secretBody) return false;

  let keyBytes: Buffer;
  try {
    keyBytes = Buffer.from(secretBody, 'base64');
  } catch {
    return false;
  }
  if (keyBytes.length === 0) return false;

  const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
  const expectedSig = crypto
    .createHmac('sha256', keyBytes)
    .update(signedContent)
    .digest('base64');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  const tokens = svixSignature.split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    const commaIdx = token.indexOf(',');
    if (commaIdx <= 0) continue;
    const version = token.slice(0, commaIdx);
    const sig = token.slice(commaIdx + 1);
    if (version !== 'v1' || !sig) continue;
    const sigBuf = Buffer.from(sig, 'utf8');
    if (sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return true;
    }
  }

  return false;
}

export interface ResendEmailPayload {
  from: string;
  to: string | string[];
  reply_to?: string | string[];
  subject: string;
  html?: string;
  text?: string;
  headers?: Record<string, string>;
  tags?: Array<{ name: string; value: string }>;
}

export type ResendSendResult =
  | { ok: true; id: string }
  | { ok: false; error: string; status?: number };

export async function sendResendEmail(
  apiKey: string,
  payload: ResendEmailPayload
): Promise<ResendSendResult> {
  if (!apiKey.trim()) {
    return { ok: false, error: 'RESEND_API_KEY is not configured' };
  }

  try {
    const res = await fetch(`${RESEND_API_BASE}/emails`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      cache: 'no-store',
    });

    const bodyText = await res.text().catch(() => '');
    if (!res.ok) {
      let msg = `Resend API error (${res.status})`;
      try {
        const parsed = JSON.parse(bodyText) as { message?: string; error?: string };
        msg = parsed.message || parsed.error || msg;
      } catch {
        if (bodyText) msg = `${msg}: ${bodyText.slice(0, 200)}`;
      }
      return { ok: false, error: msg, status: res.status };
    }

    const data = JSON.parse(bodyText) as { id?: string };
    return { ok: true, id: data.id || '' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error calling Resend',
    };
  }
}

export interface ResendBatchItemResult {
  email: string;
  ok: boolean;
  id?: string;
  error?: string;
}

export async function sendResendBatch(
  apiKey: string,
  payloads: ResendEmailPayload[]
): Promise<ResendBatchItemResult[]> {
  if (payloads.length === 0) return [];
  if (!apiKey.trim()) {
    return payloads.map((p) => ({
      email: Array.isArray(p.to) ? p.to[0] || '' : p.to,
      ok: false,
      error: 'RESEND_API_KEY is not configured',
    }));
  }

  const results: ResendBatchItemResult[] = [];
  const CHUNK_SIZE = 100;

  for (let i = 0; i < payloads.length; i += CHUNK_SIZE) {
    const chunk = payloads.slice(i, i + CHUNK_SIZE);
    try {
      const res = await fetch(`${RESEND_API_BASE}/emails/batch`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(chunk),
        cache: 'no-store',
      });

      const bodyText = await res.text().catch(() => '');
      if (!res.ok) {
        let msg = `Resend batch error (${res.status})`;
        try {
          const parsed = JSON.parse(bodyText) as { message?: string };
          if (parsed.message) msg = parsed.message;
        } catch {
          // keep fallback
        }
        for (const item of chunk) {
          results.push({
            email: Array.isArray(item.to) ? item.to[0] || '' : item.to,
            ok: false,
            error: msg,
          });
        }
        continue;
      }

      const parsed = JSON.parse(bodyText) as { data?: Array<{ id?: string }> };
      const ids = parsed.data ?? [];
      chunk.forEach((item, idx) => {
        const id = ids[idx]?.id;
        results.push({
          email: Array.isArray(item.to) ? item.to[0] || '' : item.to,
          ok: true,
          id: id || '',
        });
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error sending batch';
      for (const item of chunk) {
        results.push({
          email: Array.isArray(item.to) ? item.to[0] || '' : item.to,
          ok: false,
          error: msg,
        });
      }
    }
  }

  return results;
}

export interface ResendReceivedEmail {
  id: string;
  from: string;
  to: string[];
  subject: string;
  text: string;
  html: string | null;
  headers: Record<string, string>;
  message_id: string | null;
  created_at: string | null;
}

export async function fetchResendReceivedEmail(
  apiKey: string,
  emailId: string
): Promise<{ ok: true; data: ResendReceivedEmail } | { ok: false; error: string }> {
  if (!apiKey.trim()) {
    return { ok: false, error: 'RESEND_API_KEY is not configured' };
  }

  try {
    const res = await fetch(
      `${RESEND_API_BASE}/emails/receiving/${encodeURIComponent(emailId)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey.trim()}`,
        },
        cache: 'no-store',
      }
    );

    const bodyText = await res.text().catch(() => '');
    if (!res.ok) {
      return {
        ok: false,
        error: `Failed to fetch received email (${res.status}): ${bodyText.slice(0, 200)}`,
      };
    }

    const raw = JSON.parse(bodyText) as Partial<ResendReceivedEmail> & {
      data?: Partial<ResendReceivedEmail>;
    };
    const payload = raw.data ?? raw;
    return {
      ok: true,
      data: {
        id: payload.id || emailId,
        from: payload.from || '',
        to: Array.isArray(payload.to) ? payload.to : [],
        subject: payload.subject || '',
        text: payload.text || '',
        html: payload.html ?? null,
        headers:
          payload.headers && typeof payload.headers === 'object' ? payload.headers : {},
        message_id: payload.message_id ?? null,
        created_at: payload.created_at ?? null,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error fetching received email',
    };
  }
}
