'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Copy,
  ExternalLink,
  Plus,
  Trash2,
  Tv,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  createTvDisplayLinkAction,
  revokeTvDisplayLinkAction,
} from '@/modules/tv/actions';
import type { TvDisplayDeviceDTO } from '@/modules/tv/queries';

const ONLINE_WINDOW_MS = 2 * 60 * 1000; // 2 minutes

function isDeviceOnline(device: TvDisplayDeviceDTO): boolean {
  if (!device.active || !device.lastSeenAt) return false;
  return Date.now() - new Date(device.lastSeenAt).getTime() <= ONLINE_WINDOW_MS;
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Never connected';
  try {
    return new Intl.DateTimeFormat('en-AU', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function TvDisplayLinksPanel({
  devices,
}: {
  devices: TvDisplayDeviceDTO[];
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [createdLink, setCreatedLink] = useState<{
    name: string;
    path: string;
    fullUrl: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreatedLink(null);
    setCopied(false);

    startTransition(async () => {
      const res = await createTvDisplayLinkAction({ name });
      if (!res.ok) {
        setError(res.error.message);
        return;
      }

      const origin =
        typeof window !== 'undefined' ? window.location.origin : '';
      setCreatedLink({
        name: res.data.name,
        path: res.data.path,
        fullUrl: `${origin}${res.data.path}`,
      });
      setName('');
      router.refresh();
    });
  };

  const handleRevoke = (id: string) => {
    setError(null);
    startTransition(async () => {
      const res = await revokeTvDisplayLinkAction({ id });
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      router.refresh();
    });
  };

  const handleCopy = async () => {
    if (!createdLink) return;
    try {
      await navigator.clipboard.writeText(createdLink.fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback if clipboard API is unavailable
    }
  };

  return (
    <section className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border-warm pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-char text-saffron">
            <Tv className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-char">
              Big-Screen TV Live Order Boards
            </h2>
            <p className="mt-0.5 text-sm text-smoke">
              Generate login-free 4-column TV URLs (Dine-In, Online, Pickup, Uber Eats &amp;
              DoorDash) with automatic live refresh.
            </p>
          </div>
        </div>
      </div>

      {/* Generate New Link Form */}
      <form
        onSubmit={handleGenerate}
        className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <div className="flex-1">
          <label
            htmlFor="tv-display-name"
            className="block text-xs font-semibold tracking-wider text-smoke uppercase"
          >
            TV Screen Label
          </label>
          <input
            id="tv-display-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Main Counter 65-inch TV"
            maxLength={80}
            required
            className="mt-1 w-full rounded-xl border border-border-warm bg-cream/40 px-3.5 py-2.5 text-sm text-char placeholder:text-smoke/60 focus:border-ember focus:bg-white focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={isPending || !name.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-ember px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-ember-dark disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          {isPending ? 'Generating…' : 'Generate TV Display Link'}
        </button>
      </form>

      {error && (
        <div className="mt-4 rounded-xl border border-chilli/30 bg-chilli/10 px-4 py-3 text-sm font-medium text-chilli">
          {error}
        </div>
      )}

      {/* One-time Raw URL Display */}
      {createdLink && (
        <div
          data-testid="tv-generated-link-box"
          className="mt-4 rounded-xl border border-herb/30 bg-herb/10 p-4"
        >
          <p className="text-sm font-bold text-herb">
            TV Display Link Created for &ldquo;{createdLink.name}&rdquo; — Copy Now (shown once)
          </p>
          <p className="mt-1 text-xs text-smoke">
            Open this URL directly on your TV browser. No staff login is required.
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <code className="flex-1 overflow-x-auto rounded-lg border border-herb/20 bg-white px-3 py-2 font-mono text-xs text-char">
              {createdLink.fullUrl}
            </code>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-char px-3 py-2 text-xs font-semibold text-cream transition hover:bg-char-soft"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-saffron" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy URL'}
              </button>
              <a
                href={createdLink.path}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-warm bg-white px-3 py-2 text-xs font-semibold text-char transition hover:bg-cream"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open TV
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Existing TV Links Table */}
      <div className="mt-5">
        {devices.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-warm bg-cream/30 px-4 py-6 text-center text-sm text-smoke">
            No TV display links generated yet. Create one above to launch a live 4-column TV board.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border-warm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-warm bg-cream/60 font-mono text-xs text-smoke uppercase">
                <tr>
                  <th className="px-4 py-2.5">Display Name</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Last Seen</th>
                  <th className="px-4 py-2.5">Created</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm">
                {devices.map((device) => {
                  const online = isDeviceOnline(device);
                  return (
                    <tr key={device.id} className="bg-white">
                      <td className="px-4 py-3 font-semibold text-char">
                        {device.name}
                      </td>
                      <td className="px-4 py-3">
                        {!device.active ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-smoke/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-smoke">
                            Revoked
                          </span>
                        ) : online ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-herb/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-herb">
                            <Wifi className="h-3 w-3" />
                            Online
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron/20 px-2.5 py-0.5 font-mono text-xs font-semibold text-char">
                            <WifiOff className="h-3 w-3" />
                            Offline
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-smoke">
                        {formatTimestamp(device.lastSeenAt)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-smoke">
                        {formatTimestamp(device.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {device.active ? (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleRevoke(device.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-chilli/30 px-2.5 py-1 text-xs font-semibold text-chilli transition hover:bg-chilli/10 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Revoke
                          </button>
                        ) : (
                          <span className="text-xs text-smoke/60">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
