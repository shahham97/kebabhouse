import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getStaffActor } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import {
  MAX_IMAGE_UPLOAD_BYTES,
  validateImageUploadBuffer,
} from '@/lib/image-validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const actor = await getStaffActor();
    if (!actor) {
      return NextResponse.json(
        { ok: false, error: 'Your admin session expired. Please sign in again.' },
        { status: 401 }
      );
    }

    const canUpload =
      actor.isSuperAdmin ||
      actor.permissions.has('catalog.manage') ||
      actor.permissions.has('cms.manage') ||
      actor.permissions.has('deals.manage');
    if (!canUpload) {
      return NextResponse.json(
        { ok: false, error: 'You do not have permission to upload images.' },
        { status: 403 }
      );
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json(
        { ok: false, error: 'Invalid upload request. Please select an image file and try again.' },
        { status: 400 }
      );
    }

    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: 'No image file was received.' },
        { status: 400 }
      );
    }

    if (file.size <= 0) {
      return NextResponse.json(
        { ok: false, error: 'Selected image file is empty.' },
        { status: 400 }
      );
    }

    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      return NextResponse.json(
        { ok: false, error: 'Image is too large (max 5 MB). Please choose a smaller photo.' },
        { status: 413 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const validation = validateImageUploadBuffer(bytes, MAX_IMAGE_UPLOAD_BYTES);
    if (!validation.ok) {
      return NextResponse.json({ ok: false, error: validation.error }, { status: 400 });
    }

    const { mimeType, ext } = validation.info;
    const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const safeOriginalName = (file.name || `upload.${ext}`).replace(/[^\w.\- ()]/g, '').slice(0, 180);

    await db.mediaAsset.create({
      data: {
        filename: safeName,
        mimeType,
        sizeBytes: bytes.byteLength,
        originalName: safeOriginalName,
        data: Buffer.from(bytes),
      },
    });

    const url = `/api/uploads/${safeName}`;

    await writeAudit(actor, 'admin.media.upload', {
      entity: 'media',
      entityId: safeName,
      after: { url, originalName: safeOriginalName, sizeBytes: bytes.byteLength, mimeType },
    });

    return NextResponse.json({ ok: true, url, mimeType, sizeBytes: bytes.byteLength });
  } catch (err) {
    console.error('[admin/upload] Upload failed:', err);
    return NextResponse.json(
      { ok: false, error: 'Server error while saving image. Please try again.' },
      { status: 500 }
    );
  }
}
