export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ValidatedImageInfo {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' | 'image/avif';
  ext: 'jpg' | 'png' | 'webp' | 'gif' | 'avif';
}

/**
 * Verifies an uploaded image buffer by inspecting its real binary magic bytes
 * (never trusting client-supplied MIME types or file extensions).
 * Rejects SVGs, HTML, scripts, executables, and corrupted/empty files.
 */
export function detectImageMagicBytes(bytes: Uint8Array): ValidatedImageInfo | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mimeType: 'image/png', ext: 'png' };
  }

  // GIF: GIF87a or GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return { mimeType: 'image/gif', ext: 'gif' };
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mimeType: 'image/webp', ext: 'webp' };
  }

  // AVIF: ....ftypavif / ....ftypavis / ....ftypmif1
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8]!, bytes[9]!, bytes[10]!, bytes[11]!);
    if (brand === 'avif' || brand === 'avis' || brand === 'mif1') {
      return { mimeType: 'image/avif', ext: 'avif' };
    }
  }

  return null;
}

export function validateImageUploadBuffer(
  bytes: Uint8Array,
  maxBytes = MAX_IMAGE_UPLOAD_BYTES
): { ok: true; info: ValidatedImageInfo } | { ok: false; error: string } {
  if (!bytes || bytes.length === 0) {
    return { ok: false, error: 'Image file is empty.' };
  }
  if (bytes.length > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(0);
    return { ok: false, error: `Image is too large. Maximum allowed size is ${maxMb} MB.` };
  }

  const detected = detectImageMagicBytes(bytes);
  if (!detected) {
    return {
      ok: false,
      error:
        'Invalid or unsupported image file. Only genuine JPG, PNG, WebP, GIF, or AVIF images are allowed.',
    };
  }

  return { ok: true, info: detected };
}
