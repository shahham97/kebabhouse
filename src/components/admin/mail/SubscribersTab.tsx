'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  RefreshCw,
  UserPlus,
  Loader2,
  CheckCircle2,
  Ban,
} from 'lucide-react';
import {
  addSubscriberAction,
  syncSubscribersAction,
  toggleSubscriberStatusAction,
} from '@/modules/mail/actions';
import type { AdminSubscriberDto } from '@/modules/mail/queries';
import { formatStoreDateTime } from '@/lib/time';

interface SubscribersTabProps {
  subscribers: AdminSubscriberDto[];
  timezone: string;
  onFeedback: (fb: { type: 'ok' | 'err'; text: string } | null) => void;
}

export function SubscribersTab({
  subscribers,
  timezone,
  onFeedback,
}: SubscribersTabProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SUBSCRIBED' | 'UNSUBSCRIBED'>('ALL');
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscribers.filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.email.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q)
      );
    });
  }, [subscribers, search, statusFilter]);

  const handleSync = () => {
    onFeedback(null);
    startTransition(async () => {
      const res = await syncSubscribersAction({});
      if (res.ok) {
        onFeedback({
          type: 'ok',
          text: `Synced customer accounts, orders & inquiries: added ${res.data.added} new subscriber(s) (${res.data.total} total).`,
        });
        router.refresh();
      } else {
        onFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    onFeedback(null);
    startTransition(async () => {
      const res = await addSubscriberAction({
        email: newEmail,
        name: newName,
        phone: newPhone,
      });
      if (res.ok) {
        setNewEmail('');
        setNewName('');
        setNewPhone('');
        onFeedback({ type: 'ok', text: `Added ${res.data.email} to subscriber list.` });
        router.refresh();
      } else {
        onFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  const handleToggle = (sub: AdminSubscriberDto) => {
    const nextStatus = sub.status === 'SUBSCRIBED' ? 'UNSUBSCRIBED' : 'SUBSCRIBED';
    onFeedback(null);
    startTransition(async () => {
      const res = await toggleSubscriberStatusAction({
        id: sub.id,
        status: nextStatus,
      });
      if (res.ok) {
        onFeedback({
          type: 'ok',
          text: `${sub.email} marked ${nextStatus.toLowerCase()}.`,
        });
        router.refresh();
      } else {
        onFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  return (
    <div className="space-y-5">
      {/* Add + Sync Controls */}
      <div className="grid gap-5 lg:grid-cols-12">
        <form
          onSubmit={handleAdd}
          className="lg:col-span-8 rounded-2xl border border-border-warm bg-white p-5 shadow-xs space-y-3"
        >
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-ember" />
            <h2 className="font-display text-lg font-bold text-char">Add Subscriber Manually</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="customer@example.com"
              className="sm:col-span-2 rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
            />
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Name (optional)"
              className="rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
            />
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-ember px-4 py-2 text-xs font-bold text-cream hover:bg-ember-dark disabled:opacity-60"
            >
              {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
              Add
            </button>
          </div>
        </form>

        <div className="lg:col-span-4 rounded-2xl border border-border-warm bg-white p-5 shadow-xs flex flex-col justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-char">Sync Existing Customers</h2>
            <p className="mt-0.5 text-xs text-smoke">
              Import emails from Customer accounts, past Orders, and Support Inquiries (preserves unsubscribes).
            </p>
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={handleSync}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-char px-4 py-2.5 text-xs font-bold text-cream hover:bg-char-soft disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isPending ? 'animate-spin' : ''}`} />
            Sync Customers &amp; Orders
          </button>
        </div>
      </div>

      {/* Subscribers Table */}
      <div className="rounded-2xl border border-border-warm bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-warm px-4 py-3">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-smoke" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subscribers…"
              className="w-full rounded-xl border border-border-warm bg-cream py-2 pl-9 pr-3 text-sm text-char"
            />
          </div>
          <div className="flex items-center gap-1.5">
            {(['ALL', 'SUBSCRIBED', 'UNSUBSCRIBED'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                  statusFilter === st ? 'bg-char text-cream' : 'bg-cream text-smoke hover:text-char'
                }`}
              >
                {st === 'ALL' ? `All (${subscribers.length})` : st}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-smoke">
            No subscribers match your filter. Click &ldquo;Sync Customers &amp; Orders&rdquo; to import existing customer emails.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border-warm bg-cream/70 text-xs font-semibold uppercase tracking-wider text-smoke">
                  <th className="px-4 py-3">Subscriber</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Subscribed At</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm/60">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-cream/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-char">{s.email}</div>
                      {s.name && <div className="text-xs text-smoke">{s.name}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-cream-deep px-2 py-0.5 font-mono text-[11px] text-smoke">
                        {s.source}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                          s.status === 'SUBSCRIBED'
                            ? 'bg-herb/15 text-herb'
                            : 'bg-chilli/15 text-chilli'
                        }`}
                      >
                        {s.status === 'SUBSCRIBED' ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <Ban className="h-3 w-3" />
                        )}
                        {s.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-smoke">
                      {formatStoreDateTime(s.subscribedAt, timezone)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleToggle(s)}
                        className="rounded-lg border border-border-warm px-3 py-1 text-xs font-semibold text-char hover:bg-cream"
                      >
                        {s.status === 'SUBSCRIBED' ? 'Unsubscribe' : 'Re-subscribe'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
