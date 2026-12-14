import { NextRequest, NextResponse } from 'next/server';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { getStaffActor } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

export async function POST(req: NextRequest) {
  const actor = await getStaffActor();
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const canUpload =
    actor.isSuperAdmin ||
    actor.permissions.has('catalog.manage') ||
    actor.permissions.has('cms.manage') ||
    actor.permissions.has('deals.manage');
  if (!canUpload) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid multipart form data' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No image file provided' }, { status: 400 });
  }

  const ext = MIME_TO_EXT[file.type.toLowerCase()];
  if (!ext) {
    return NextResponse.json(
      { error: 'Unsupported image format. Please upload JPG, PNG, WebP, GIF, or AVIF.' },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
    return NextResponse.json(
      { error: 'Image must be between 1 byte and 5 MB.' },
      { status: 400 }
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
  await mkdir(uploadsDir, { recursive: true });
  await writeFile(path.join(uploadsDir, safeName), bytes);

  const url = `/api/uploads/${safeName}`;

  await writeAudit(actor, 'admin.media.upload', {
    entity: 'media',
    entityId: safeName,
    after: { url, originalName: file.name, sizeBytes: file.size, mimeType: file.type },
  });

  return NextResponse.json({ ok: true, url });
}
