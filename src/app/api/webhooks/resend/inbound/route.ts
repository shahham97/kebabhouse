import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getResolvedMailSecrets } from '@/lib/secrets';
import { parseStoreFeatureConfig } from '@/lib/store-config';
import {
  fetchResendReceivedEmail,
  parseEmailAddress,
  verifyResendWebhookSignature,
} from '@/lib/email/resend';
import { ingestInboundEmail } from '@/modules/mail/service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface ResendInboundWebhookEvent {
  type?: string;
  data?: {
    email_id?: string;
    from?: string;
    to?: string[];
    received_for?: string[];
    subject?: string;
    message_id?: string;
    text?: string;
    html?: string;
  };
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();

  const store = await db.store.findFirst({
    orderBy: { createdAt: 'asc' },
    select: { id: true, brandingJson: true },
  });
  if (!store) {
    return NextResponse.json({ error: 'Store not configured' }, { status: 404 });
  }

  const secrets = await getResolvedMailSecrets(store.id);
  if (secrets.resendWebhookSecret) {
    const ok = verifyResendWebhookSignature({
      rawBody,
      svixId: req.headers.get('svix-id'),
      svixTimestamp: req.headers.get('svix-timestamp'),
      svixSignature: req.headers.get('svix-signature'),
      webhookSecret: secrets.resendWebhookSecret,
    });
    if (!ok) {
      return NextResponse.json({ error: 'Invalid Resend webhook signature' }, { status: 400 });
    }
  }

  let event: ResendInboundWebhookEvent;
  try {
    event = JSON.parse(rawBody) as ResendInboundWebhookEvent;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  if (event.type !== 'email.received' || !event.data) {
    return NextResponse.json({ received: true, ignored: event.type ?? 'unknown' });
  }

  const emailId = event.data.email_id || null;
  let fetchedText = event.data.text || '';
  let fetchedHtml: string | null = event.data.html ?? null;
  let fetchedFrom = event.data.from || '';
  let fetchedSubject = event.data.subject || '';
  let fetchedMessageId = event.data.message_id || null;
  let fetchedTo: string[] = event.data.received_for ?? event.data.to ?? [];

  if (emailId && secrets.resendApiKey) {
    const received = await fetchResendReceivedEmail(secrets.resendApiKey, emailId);
    if (received.ok) {
      fetchedFrom = received.data.from || fetchedFrom;
      fetchedSubject = received.data.subject || fetchedSubject;
      fetchedText = received.data.text || fetchedText;
      fetchedHtml = received.data.html ?? fetchedHtml;
      fetchedMessageId = received.data.message_id || fetchedMessageId;
      if (received.data.to.length > 0 && fetchedTo.length === 0) {
        fetchedTo = received.data.to;
      }
    }
  }

  const parsedFrom = parseEmailAddress(fetchedFrom);
  if (!parsedFrom.email) {
    return NextResponse.json({ received: true, ignored: 'missing-sender' });
  }

  const { mailConfig } = parseStoreFeatureConfig(store.brandingJson);
  const toRaw = fetchedTo[0] || mailConfig.supportEmail;
  const parsedTo = parseEmailAddress(toRaw);

  const textBody = fetchedText.trim()
    ? fetchedText.trim()
    : fetchedHtml
      ? stripHtmlToText(fetchedHtml)
      : '(Empty email body)';

  const result = await ingestInboundEmail({
    storeId: store.id,
    fromEmail: parsedFrom.email,
    fromName: parsedFrom.name,
    toEmail: parsedTo.email || mailConfig.supportEmail,
    subject: fetchedSubject || 'Support Inquiry',
    textBody,
    htmlBody: fetchedHtml,
    channel: 'EMAIL',
    resendEmailId: emailId,
    messageIdHeader: fetchedMessageId,
  });

  return NextResponse.json({ received: true, ...result });
}
