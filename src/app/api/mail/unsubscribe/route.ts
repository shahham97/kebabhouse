import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { escapeHtml } from '@/lib/email/templates';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const token = (req.nextUrl.searchParams.get('token') ?? '').trim();

  if (!token) {
    return new NextResponse(
      renderHtmlPage('Invalid Unsubscribe Link', 'No unsubscribe token was provided.', false),
      { status: 400, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }

  const subscriber = await db.emailSubscriber.findUnique({
    where: { unsubscribeToken: token },
    include: { store: { select: { name: true } } },
  });

  if (!subscriber) {
    return new NextResponse(
      renderHtmlPage(
        'Link Not Found',
        'This unsubscribe link is invalid or has expired.',
        false
      ),
      { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }

  if (subscriber.status !== 'UNSUBSCRIBED') {
    await db.emailSubscriber.update({
      where: { id: subscriber.id },
      data: {
        status: 'UNSUBSCRIBED',
        unsubscribedAt: new Date(),
      },
    });
  }

  return new NextResponse(
    renderHtmlPage(
      'You Have Been Unsubscribed',
      `${subscriber.email} has been removed from ${subscriber.store.name} promotional offer emails. You will still receive essential order confirmations if you place an order.`,
      true
    ),
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

function renderHtmlPage(title: string, message: string, success: boolean): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(title)} — Star Kebab House</title>
</head>
<body style="margin:0;padding:32px 16px;background:#FAF6EE;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1D1815;">
  <div style="max-width:480px;margin:48px auto;background:#FFFFFF;border:1px solid #E5DAC7;border-radius:20px;padding:32px;text-align:center;">
    <img src="/images/logo-transparent.png" alt="Star Kebab House" width="108" style="display:inline-block;height:auto;margin-bottom:16px;" />
    <h1 style="margin:0 0 12px 0;font-size:24px;color:${success ? '#1D1815' : '#C8401E'};">${escapeHtml(title)}</h1>
    <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#5D514A;">${escapeHtml(message)}</p>
    <a href="/" style="display:inline-block;background:#C8401E;color:#FAF6EE;text-decoration:none;font-size:14px;font-weight:700;padding:12px 24px;border-radius:999px;">Return to Star Kebab House</a>
  </div>
</body>
</html>`;
}
