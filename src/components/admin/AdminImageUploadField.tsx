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
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });
      const json = (await res.json()) as { ok?: boolean; url?: string; error?: string };
      if (!res.ok || !json.url) {
        setError(json.error ?? 'Upload failed');
      } else {
        onChange(json.url);
      }
    } catch {
      setError('Upload failed — please try again.');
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-ember/40 bg-ember/10 px-2.5 py-1 text-[11px] font-bold text-ember hover:bg-ember hover:text-cream disabled:opacity-50 transition"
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
              className="inline-flex items-center justify-center rounded-lg border border-border-warm bg-cream px-1.5 py-1 text-smoke hover:text-crimson transition"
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

      {error && <p className="text-[11px] font-semibold text-crimson">{error}</p>}

      {presets && presets.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {presets.map((p) => (
            <button
              key={p.url}
              type="button"
              disabled={disabled || uploading}
              onClick={() => onChange(p.url)}
              className={`rounded-md border px-2 py-0.5 text-[10px] font-mono transition ${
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
