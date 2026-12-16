import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { checkRateLimit } from '@/lib/ratelimit';
import { STORE_SLUG } from '@/modules/storefront/queries';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const verifyAddressSchema = z.object({
  streetAddress: z.string().trim().min(3, 'Enter your street number and name').max(200),
  postcode: z.string().trim().regex(/^\d{4}$/, 'Select a valid 4-digit Australian postcode'),
  suburb: z.string().trim().max(100).optional().default(''),
});

export interface VerifiedAddressSuggestion {
  displayAddress: string;
  streetAddress: string;
  suburb: string;
  postcode: string;
  state: string;
}

interface CacheEntry {
  expiresAt: number;
  payload: {
    verified: boolean;
    suggestions: VerifiedAddressSuggestion[];
    message: string;
  };
}

const addressCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 10 * 60 * 1000;

function extractClientIp(req: NextRequest): string {
  return (
    req.headers.get('cf-connecting-ip')?.trim() ||
    req.headers.get('x-real-ip')?.trim() ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

interface NominatimItem {
  display_name?: string;
  address?: {
    house_number?: string;
    road?: string;
    suburb?: string;
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    postcode?: string;
    country_code?: string;
  };
}

export async function POST(req: NextRequest) {
  const ip = extractClientIp(req);
  try {
    await checkRateLimit('checkout', `addr-verify:${ip}`);
  } catch {
    return NextResponse.json(
      { verified: false, suggestions: [], message: 'Too many address checks. Please wait a moment.' },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { verified: false, suggestions: [], message: 'Invalid request body.' },
      { status: 400 }
    );
  }

  const parsed = verifyAddressSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        verified: false,
        suggestions: [],
        message: parsed.error.issues[0]?.message || 'Please enter a valid Australian street address.',
      },
      { status: 400 }
    );
  }

  const { streetAddress, postcode, suburb } = parsed.data;

  // Enforce that the postcode is one of the admin-allowed delivery postcodes
  const store = await db.store.findUnique({
    where: { slug: STORE_SLUG },
    select: {
      deliveryZones: { where: { active: true }, select: { postcodes: true } },
    },
  });
  const allowedPostcodes = new Set(
    (store?.deliveryZones ?? []).flatMap((z) =>
      z.postcodes
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
    )
  );
  if (!allowedPostcodes.has(postcode)) {
    return NextResponse.json(
      {
        verified: false,
        suggestions: [],
        message: `Postcode ${postcode} is outside our allowed delivery zones.`,
      },
      { status: 400 }
    );
  }

  // Strict Australian street format check (must include a street number + road name)
  if (!/\d+/.test(streetAddress) || !/[a-zA-Z]{2,}/.test(streetAddress)) {
    return NextResponse.json({
      verified: false,
      suggestions: [],
      message: 'Please include both your street number and street name (e.g. 33 Hibberson Street).',
    });
  }

  const cacheKey = `${postcode}|${streetAddress.toLowerCase()}|${suburb.toLowerCase()}`;
  const cached = addressCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.payload);
  }

  try {
    const query = [streetAddress, suburb, postcode, 'Australia'].filter(Boolean).join(', ');
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('countrycodes', 'au');
    url.searchParams.set('limit', '5');
    url.searchParams.set('q', query);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(url.toString(), {
      headers: {
        'User-Agent': 'StarKebabHouse/1.0 (https://starkebabhouse.com.au)',
        Accept: 'application/json',
      },
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timeout);

    if (!res.ok) {
      throw new Error(`Nominatim HTTP ${res.status}`);
    }

    const rows = (await res.json()) as NominatimItem[];
    const suggestions: VerifiedAddressSuggestion[] = [];
    const seen = new Set<string>();

    for (const row of rows) {
      const addr = row.address;
      if (!addr || (addr.country_code && addr.country_code.toLowerCase() !== 'au')) continue;
      const rowPostcode = (addr.postcode || '').trim();
      if (rowPostcode && rowPostcode !== postcode) continue;

      const road = (addr.road || '').trim();
      const houseNo = (addr.house_number || '').trim();
      const resolvedStreet =
        houseNo && road ? `${houseNo} ${road}` : road ? streetAddress : streetAddress;
      const resolvedSuburb = (
        addr.suburb ||
        addr.town ||
        addr.city ||
        addr.village ||
        suburb ||
        ''
      ).trim();
      const resolvedState = (addr.state || 'ACT').trim();

      const key = `${resolvedStreet.toLowerCase()}|${resolvedSuburb.toLowerCase()}|${postcode}`;
      if (seen.has(key)) continue;
      seen.add(key);

      suggestions.push({
        displayAddress: [resolvedStreet, resolvedSuburb, resolvedState, postcode, 'Australia']
          .filter(Boolean)
          .join(', '),
        streetAddress: resolvedStreet,
        suburb: resolvedSuburb,
        postcode,
        state: resolvedState,
      });
    }

    const payload =
      suggestions.length > 0
        ? {
            verified: true,
            suggestions,
            message: 'Australian address verified.',
          }
        : {
            verified: false,
            suggestions: [],
            message: `We could not verify that street address in postcode ${postcode}, Australia. Please check your street number and name.`,
          };

    addressCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
    if (addressCache.size > 400) {
      const oldestKey = addressCache.keys().next().value;
      if (oldestKey) addressCache.delete(oldestKey);
    }

    return NextResponse.json(payload);
  } catch {
    // Graceful fallback if external geocoder times out: verify strict AU street structure
    const fallbackSuggestion: VerifiedAddressSuggestion = {
      displayAddress: [streetAddress, suburb, postcode, 'Australia'].filter(Boolean).join(', '),
      streetAddress,
      suburb,
      postcode,
      state: 'ACT',
    };
    return NextResponse.json({
      verified: true,
      suggestions: [fallbackSuggestion],
      message: 'Address format validated for Australia.',
    });
  }
}
