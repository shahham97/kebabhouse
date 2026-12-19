import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface CachedMediaEntry {
  bytes: Uint8Array;
  mimeType: string;
  etag: string;
  expiresAt: number;
}

const MEDIA_CACHE_TTL_MS = 10 * 60 * 1000; // 10 min hot L1 cache on persistent VPS
const MEDIA_CACHE_MAX_ENTRIES = 80;
const MEDIA_CACHE_MAX_BYTES = 32 * 1024 * 1024; // 32 MB total cap

const globalForMedia = globalThis as unknown as {
  skMediaCache?: Map<string, CachedMediaEntry>;
  skMediaCacheBytes?: number;
};

const mediaCache = (globalForMedia.skMediaCache ??= new Map<string, CachedMediaEntry>());
if (typeof globalForMedia.skMediaCacheBytes !== 'number') {
  globalForMedia.skMediaCacheBytes = 0;
}

function getCachedMedia(filename: string): CachedMediaEntry | null {
  const entry = mediaCache.get(filename);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    mediaCache.delete(filename);
    globalForMedia.skMediaCacheBytes = Math.max(
      0,
      (globalForMedia.skMediaCacheBytes ?? 0) - entry.bytes.byteLength
    );
    return null;
  }
  // Refresh LRU position
  mediaCache.delete(filename);
  mediaCache.set(filename, entry);
  return entry;
}

function setCachedMedia(filename: string, bytes: Uint8Array, mimeType: string): CachedMediaEntry {
  const etag = `"${createHash('sha1').update(bytes).digest('hex').slice(0, 16)}"`;
  const entry: CachedMediaEntry = {
    bytes,
    mimeType,
    etag,
    expiresAt: Date.now() + MEDIA_CACHE_TTL_MS,
  };

  if (bytes.byteLength > 4 * 1024 * 1024) {
    return entry;
  }

  const prev = mediaCache.get(filename);
  if (prev) {
    mediaCache.delete(filename);
    globalForMedia.skMediaCacheBytes = Math.max(
      0,
      (globalForMedia.skMediaCacheBytes ?? 0) - prev.bytes.byteLength
    );
  }

  while (
    mediaCache.size >= MEDIA_CACHE_MAX_ENTRIES ||
    (globalForMedia.skMediaCacheBytes ?? 0) + bytes.byteLength > MEDIA_CACHE_MAX_BYTES
  ) {
    const oldestKey = mediaCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = mediaCache.get(oldestKey);
    mediaCache.delete(oldestKey);
    if (oldest) {
      globalForMedia.skMediaCacheBytes = Math.max(
        0,
        (globalForMedia.skMediaCacheBytes ?? 0) - oldest.bytes.byteLength
      );
    }
  }

  mediaCache.set(filename, entry);
  globalForMedia.skMediaCacheBytes = (globalForMedia.skMediaCacheBytes ?? 0) + bytes.byteLength;
  return entry;
}

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

const SAFE_FILENAME_RE = /^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|gif|avif)$/i;

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  if (!SAFE_FILENAME_RE.test(filename)) {
    return NextResponse.json({ error: 'Invalid filename' }, { status: 400 });
  }

  const securityHeaders = {
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  };

  // Hot L1 memory cache (avoids repeated MySQL BLOB queries on the VPS)
  const cached = getCachedMedia(filename);
  if (cached) {
    if (req.headers.get('if-none-match') === cached.etag) {
      return new NextResponse(null, {
        status: 304,
        headers: { ETag: cached.etag, ...securityHeaders },
      });
    }
    return new NextResponse(cached.bytes as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': cached.mimeType,
        ETag: cached.etag,
        ...securityHeaders,
      },
    });
  }

  // Primary: serve from DB MediaAsset (works across Vercel serverless & VPS)
  try {
    const asset = await db.mediaAsset.findUnique({
      where: { filename },
      select: { data: true, mimeType: true },
    });
    if (asset) {
      const entry = setCachedMedia(filename, new Uint8Array(asset.data), asset.mimeType);
      if (req.headers.get('if-none-match') === entry.etag) {
        return new NextResponse(null, {
          status: 304,
          headers: { ETag: entry.etag, ...securityHeaders },
        });
      }
      return new NextResponse(entry.bytes as BodyInit, {
        status: 200,
        headers: {
          'Content-Type': entry.mimeType,
          ETag: entry.etag,
          ...securityHeaders,
        },
      });
    }
  } catch (err) {
    console.error('[api/uploads] DB lookup failed:', err);
  }

  // Fallback: legacy local public/uploads file if present
  const ext = path.extname(filename).toLowerCase();
  const contentType = EXT_TO_MIME[ext];
  if (!contentType) {
    return NextResponse.json({ error: 'Unsupported file type' }, { status: 400 });
  }

  const filePath = path.join(process.cwd(), 'public', 'uploads', path.basename(filename));
  try {
    const data = await readFile(filePath);
    const entry = setCachedMedia(filename, new Uint8Array(data), contentType);
    if (req.headers.get('if-none-match') === entry.etag) {
      return new NextResponse(null, {
        status: 304,
        headers: { ETag: entry.etag, ...securityHeaders },
      });
    }
    return new NextResponse(entry.bytes as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': entry.mimeType,
        ETag: entry.etag,
        ...securityHeaders,
      },
    });
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
}
