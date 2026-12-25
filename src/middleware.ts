import { NextRequest, NextResponse } from 'next/server';
import {
  isAdminSubdomainHost,
  isLocalDevHost,
} from '@/lib/security-policy';

const DEVICE_ID_COOKIE = 'sk_device_id';
const ADMIN_COOKIE = 'sk_admin_session';

const ADMIN_SUBPATHS = new Set([
  '/orders',
  '/online-ordering',
  '/stations',
  '/catalog',
  '/inventory',
  '/purchasing',
  '/deals',
  '/customers',
  '/reviews',
  '/mail',
  '/billing',
  '/finance',
  '/cms',
  '/staff',
  '/roles',
  '/security-audit',
  '/audit',
  '/integrations',
  '/settings',
]);

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, '0');
  }
  return out;
}

async function generateSignedDeviceCookieValue(): Promise<string> {
  const rawBytes = new Uint8Array(16);
  crypto.getRandomValues(rawBytes);
  const rawId = bytesToHex(rawBytes);

  const secret = process.env.APP_SECRET || 'star-kebab-dev-secret-change-in-prod';
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(rawId));
  const sig = bytesToHex(new Uint8Array(sigBuf)).slice(0, 20);
  return `${rawId}.${sig}`;
}

async function ensureDeviceCookie(req: NextRequest, res: NextResponse): Promise<NextResponse> {
  const existing = req.cookies.get(DEVICE_ID_COOKIE)?.value;
  if (!existing || !/^[a-f0-9-]{16,64}\.[a-f0-9]{20}$/i.test(existing)) {
    const signed = await generateSignedDeviceCookieValue();
    const fwdProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
    const isHttps =
      fwdProto === 'https'
        ? true
        : fwdProto === 'http'
          ? false
          : req.nextUrl.protocol === 'https:' ||
            (process.env.NEXT_PUBLIC_APP_URL?.startsWith('https://') ?? false);
    res.cookies.set(DEVICE_ID_COOKIE, signed, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production' && isHttps,
      path: '/',
      maxAge: 365 * 24 * 60 * 60,
    });
  }
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || '';
  const isAdminHost = isAdminSubdomainHost(host);

  // 1. Dedicated Admin subdomain (e.g., admin.starkebabhouse.com.au or admin.localhost:3000)
  if (isAdminHost) {
    let res: NextResponse;
    const rewriteBase = isLocalDevHost(host) ? req.url : 'http://127.0.0.1:3000';

    if (pathname === '/' || pathname === '') {
      const hasAdminCookie = Boolean(req.cookies.get(ADMIN_COOKIE)?.value);
      const target = hasAdminCookie ? '/admin' : '/admin/login';
      res = NextResponse.rewrite(new URL(`${target}${search}`, rewriteBase));
    } else if (pathname === '/login') {
      res = NextResponse.rewrite(new URL(`/admin/login${search}`, rewriteBase));
    } else if (ADMIN_SUBPATHS.has(pathname)) {
      res = NextResponse.rewrite(new URL(`/admin${pathname}${search}`, rewriteBase));
    } else {
      res = NextResponse.next();
    }

    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    res.headers.set('x-sk-portal-host', 'admin');
    return ensureDeviceCookie(req, res);
  }

  // 2. Main public & staff domain (starkebabhouse.com.au / www.starkebabhouse.com.au)
  // Completely hide & block /admin* and /api/admin* with 404 Not Found in production
  // (never redirect to or expose the admin subdomain from the main domain).
  const enforceSubdomain =
    process.env.ENFORCE_ADMIN_SUBDOMAIN === 'true' || !isLocalDevHost(host);

  if (
    enforceSubdomain &&
    (pathname === '/admin' ||
      pathname.startsWith('/admin/') ||
      pathname === '/api/admin' ||
      pathname.startsWith('/api/admin/'))
  ) {
    return new NextResponse('Not Found', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'no-store',
      },
    });
  }

  const res = NextResponse.next();

  // Prevent search engines from indexing internal staff/POS/KDS/TV routes
  // without advertising those paths in public robots.txt.
  if (
    pathname === '/staff' ||
    pathname.startsWith('/staff/') ||
    pathname === '/staff-login' ||
    pathname === '/till' ||
    pathname.startsWith('/till/') ||
    pathname === '/station' ||
    pathname.startsWith('/station/') ||
    pathname.startsWith('/tv/')
  ) {
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }

  return ensureDeviceCookie(req, res);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except static files and Next.js internals.
     */
    '/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|images/|sounds/|manifest.webmanifest|robots.txt|sitemap.xml|llms.txt|llms-full.txt|indexnow-key.txt).*)',
  ],
};
