import { NextRequest, NextResponse } from 'next/server';
import { getStaffActor } from '@/lib/auth';
import { CANBERRA_GUIDES, DELIVERY_SUBURBS, SITE_URL } from '@/lib/seo';
import { getPublicMenu } from '@/modules/storefront/queries';

/**
 * POST /api/seo/indexnow
 * Notifies Bing, ChatGPT Search, DuckDuckGo, and Yandex via IndexNow
 * when menu items, deals, or SEO pages are updated.
 * Restricted to authenticated staff/admin users.
 */
export async function POST(req: NextRequest) {
  const staff = await getStaffActor();
  if (!staff) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const key = process.env.INDEXNOW_KEY?.trim();
  if (!key) {
    return NextResponse.json(
      { error: 'INDEXNOW_KEY environment variable is not configured' },
      { status: 400 }
    );
  }

  let requestedUrls: string[] | undefined;
  try {
    const body = (await req.json().catch(() => null)) as { urls?: string[] } | null;
    if (body?.urls && Array.isArray(body.urls)) {
      requestedUrls = body.urls
        .filter((u): u is string => typeof u === 'string' && u.startsWith(SITE_URL))
        .slice(0, 500);
    }
  } catch {
    // default to full site key URLs
  }

  let urlList = requestedUrls;
  if (!urlList || urlList.length === 0) {
    const categories = await getPublicMenu().catch(() => []);
    urlList = [
      `${SITE_URL}/`,
      `${SITE_URL}/menu`,
      `${SITE_URL}/catering`,
      `${SITE_URL}/deals`,
      `${SITE_URL}/reviews`,
      `${SITE_URL}/contact`,
      `${SITE_URL}/faq`,
      `${SITE_URL}/about`,
      `${SITE_URL}/star-rewards`,
      `${SITE_URL}/delivery`,
      `${SITE_URL}/guides`,
      ...DELIVERY_SUBURBS.map((s) => `${SITE_URL}/delivery/${s.slug}`),
      ...CANBERRA_GUIDES.map((g) => `${SITE_URL}/guides/${g.slug}`),
      ...categories.map((c) => `${SITE_URL}/menu/category/${c.slug}`),
    ];
  }

  const host = new URL(SITE_URL).hostname;
  const payload = {
    host,
    key,
    keyLocation: `${SITE_URL}/indexnow-key.txt`,
    urlList,
  };

  const response = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  });

  return NextResponse.json(
    {
      ok: response.ok,
      status: response.status,
      submittedCount: urlList.length,
    },
    { status: response.ok ? 200 : 502 }
  );
}
