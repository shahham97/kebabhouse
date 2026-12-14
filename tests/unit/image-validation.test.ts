import { describe, expect, it } from 'vitest';
import {
  detectImageMagicBytes,
  validateImageUploadBuffer,
} from '@/lib/image-validation';

describe('image upload magic-byte validation', () => {
  it('accepts valid PNG, JPEG, WebP, GIF, and AVIF headers', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
    expect(detectImageMagicBytes(png)).toEqual({ mimeType: 'image/png', ext: 'png' });

    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
    expect(detectImageMagicBytes(jpg)).toEqual({ mimeType: 'image/jpeg', ext: 'jpg' });

    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
    ]);
    expect(detectImageMagicBytes(webp)).toEqual({ mimeType: 'image/webp', ext: 'webp' });

    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, 0, 0]);
    expect(detectImageMagicBytes(gif)).toEqual({ mimeType: 'image/gif', ext: 'gif' });

    const avif = new Uint8Array([
      0, 0, 0, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66,
    ]);
    expect(detectImageMagicBytes(avif)).toEqual({ mimeType: 'image/avif', ext: 'avif' });
  });

  it('rejects SVG, HTML/script, and spoofed text files', () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const resSvg = validateImageUploadBuffer(svg);
    expect(resSvg.ok).toBe(false);

    const html = new TextEncoder().encode('<!DOCTYPE html><html><body>evil</body></html>');
    const resHtml = validateImageUploadBuffer(html);
    expect(resHtml.ok).toBe(false);
  });

  it('rejects empty files and files over max size', () => {
    expect(validateImageUploadBuffer(new Uint8Array(0)).ok).toBe(false);
    const oversized = new Uint8Array(1024);
    oversized.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(validateImageUploadBuffer(oversized, 512).ok).toBe(false);
  });
});
