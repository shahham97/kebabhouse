import { NextRequest, NextResponse } from 'next/server';
import {
  isAdminSubdomainHost,
  isLocalDevHost,
  resolveAdminPortalOrigin,
} from '@/lib/security-policy';

const DEVICE_ID_COOKIE = 'sk_device_id';
const ADMIN_COOKIE = 'sk_admin_session';
const STAFF_COOKIE = 'sk_staff_session';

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
    const isHttps =
      req.nextUrl.protocol === 'https:' ||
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

  // 1. Admin subdomain (e.g., admin.starkebabhouse.com.au or admin.localhost:3000)
  if (isAdminHost) {
    let res: NextResponse;

    if (pathname === '/' || pathname === '') {
      const hasAdminOrStaffCookie = Boolean(
        req.cookies.get(ADMIN_COOKIE)?.value || req.cookies.get(STAFF_COOKIE)?.value
      );
      const target = hasAdminOrStaffCookie ? '/admin' : '/admin/login';
      res = NextResponse.rewrite(new URL(`${target}${search}`, req.url));
    } else if (pathname === '/login') {
      res = NextResponse.rewrite(new URL(`/admin/login${search}`, req.url));
    } else {
      res = NextResponse.next();
    }

    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    res.headers.set('x-sk-portal-host', 'admin');
    return ensureDeviceCookie(req, res);
  }

  // 2. Main domain (starkebabhouse.com.au / www.starkebabhouse.com.au)
  // Redirect /admin* to the dedicated admin subdomain in production (or when explicitly enforced)
  const enforceSubdomain =
    process.env.ENFORCE_ADMIN_SUBDOMAIN === 'true' || !isLocalDevHost(host);

  if (
    enforceSubdomain &&
    (pathname === '/admin' || pathname.startsWith('/admin/'))
  ) {
    const adminOrigin = resolveAdminPortalOrigin(host);
    const targetPath = pathname === '/admin/login' ? '/admin/login' : pathname;
    const redirectUrl = `${adminOrigin}${targetPath}${search}`;
    return NextResponse.redirect(redirectUrl, 307);
  }

  const res = NextResponse.next();
  return ensureDeviceCookie(req, res);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except static files and Next.js internals.
     */
    '/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|images/|sounds/|manifest.webmanifest|robots.txt|sitemap.xml).*)',
  ],
};
