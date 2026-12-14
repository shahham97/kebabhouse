'use client';

import React, { useRef, useState } from 'react';
import { Upload, Loader2, X, Image as ImageIcon } from 'lucide-react';

interface AdminImageUploadFieldProps {
  label?: string;
  value: string;
  onChange: (url: string) => void;
  presets?: Array<{ label: string; url: string }>;
  placeholder?: string;
  disabled?: boolean;
}

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);
const ALLOWED_EXT_RE = /\.(jpe?g|png|webp|gif|avif)$/i;
const MAX_RAW_CLIENT_BYTES = 15 * 1024 * 1024; // 15 MB pre-compression cap
const AUTO_COMPRESS_THRESHOLD = 1.2 * 1024 * 1024; // Compress photos > 1.2 MB
const MAX_SERVER_BYTES = 5 * 1024 * 1024; // 5 MB server cap

/**
 * Downscales & compresses large raster photos (e.g. 6MB phone camera JPEGs)
 * on an offscreen canvas so uploads stay fast and never hit proxy/serverless limits.
 */
async function compressImageIfNeeded(file: File): Promise<File> {
  if (file.size <= AUTO_COMPRESS_THRESHOLD) return file;
  if (file.type === 'image/gif' || file.type === 'image/avif') return file;

  return new Promise<File>((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob && blob.size > 0 && blob.size < file.size) {
            const baseName = file.name.replace(/\.[^.]+$/, '');
            resolve(new File([blob], `${baseName}.webp`, { type: 'image/webp' }));
          } else {
            resolve(file);
          }
        },
        'image/webp',
        0.84
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export function AdminImageUploadField({
  label = 'Image',
  value,
  onChange,
  presets,
  placeholder = '/images/kebab-wrap.jpg or upload a photo',
  disabled = false,
}: AdminImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;
    setError(null);

    const typeOk =
      (rawFile.type && ALLOWED_TYPES.has(rawFile.type.toLowerCase())) ||
      ALLOWED_EXT_RE.test(rawFile.name);
    if (!typeOk) {
      setError('Unsupported format. Please choose a JPG, PNG, WebP, GIF, or AVIF image.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    if (rawFile.size > MAX_RAW_CLIENT_BYTES) {
      setError('Image is too large (over 15 MB). Please choose a smaller photo.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setUploading(true);
    try {
      const uploadFile = await compressImageIfNeeded(rawFile);
      if (uploadFile.size > MAX_SERVER_BYTES) {
        setError('Image still exceeds 5 MB after compression. Please use a smaller photo.');
        return;
      }

      const formData = new FormData();
      formData.append('file', uploadFile);

      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
        credentials: 'same-origin',
      });

      const rawText = await res.text();
      let json: { ok?: boolean; url?: string; error?: string } | null = null;
      try {
        json = JSON.parse(rawText) as { ok?: boolean; url?: string; error?: string };
      } catch {
        json = null;
      }

      if (!res.ok || !json?.url) {
        if (res.status === 413) {
          setError('Image is too large for the server. Please use a smaller photo.');
        } else if (res.status === 401) {
          setError('Your admin session expired. Please refresh and sign in again.');
        } else {
          setError(json?.error ?? `Upload failed (HTTP ${res.status}). Please try again.`);
        }
      } else {
        onChange(json.url);
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : '';
      setError(detail ? `Upload failed: ${detail}` : 'Network error during upload — please try again.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] font-bold uppercase tracking-wider text-smoke">
          {label}
        </label>
        <div className="flex items-center gap-1.5">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            onChange={handleFileSelect}
            disabled={disabled || uploading}
            className="hidden"
          />
          <button
            type="button"
            disabled={disabled || uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-ember/40 bg-ember/10 px-2.5 py-1 text-[11px] font-bold text-ember hover:bg-ember hover:text-cream disabled:opacity-50 transition cursor-pointer"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            {uploading ? 'Uploading…' : 'Upload Photo'}
          </button>
          {value && (
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => onChange('')}
              title="Clear image"
              className="inline-flex items-center justify-center rounded-lg border border-border-warm bg-cream px-1.5 py-1 text-smoke hover:text-chilli transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-border-warm bg-cream flex items-center justify-center">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={value}
              alt={label}
              className="h-full w-full object-cover"
            />
          ) : (
            <ImageIcon className="h-5 w-5 text-smoke/50" />
          )}
        </div>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled || uploading}
          placeholder={placeholder}
          className="flex-1 rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-xs text-char"
        />
      </div>

      {error && (
        <p role="alert" className="text-[11px] font-semibold text-chilli">
          {error}
        </p>
      )}

      {presets && presets.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {presets.map((p) => (
            <button
              key={p.url}
              type="button"
              disabled={disabled || uploading}
              onClick={() => onChange(p.url)}
              className={`rounded-md border px-2 py-0.5 text-[10px] font-mono transition cursor-pointer ${
                value === p.url
                  ? 'border-ember bg-ember/15 font-bold text-ember'
                  : 'border-border-warm bg-cream text-smoke hover:border-ember'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
