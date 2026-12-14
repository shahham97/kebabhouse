import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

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
  _req: NextRequest,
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

  // Primary: serve from DB MediaAsset (works across Vercel serverless & VPS)
  try {
    const asset = await db.mediaAsset.findUnique({
      where: { filename },
      select: { data: true, mimeType: true },
    });
    if (asset) {
      return new NextResponse(new Uint8Array(asset.data), {
        status: 200,
        headers: {
          'Content-Type': asset.mimeType,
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
    return new NextResponse(data, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        ...securityHeaders,
      },
    });
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
}
