'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Download,
  FileJson,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  PlusCircle,
  Trash2,
  Activity,
} from 'lucide-react';
import type { AuditCategory } from '@/lib/audit-meta';
import type { AdminAuditLogRow } from '@/modules/admin/queries';
import { cn } from '@/lib/utils';

const CATEGORY_STYLES: Record<
  AuditCategory,
  {
    badge: string;
    rowAccent: string;
    dot: string;
    cardBorder: string;
    label: string;
  }
> = {
  danger: {
    badge: 'bg-red-100 text-red-800 border border-red-300',
    rowAccent: 'border-l-4 border-l-red-500 bg-red-50/40 hover:bg-red-50/80',
    dot: 'bg-red-500',
    cardBorder: 'border-l-4 border-l-red-500 bg-red-50/30',
    label: 'Disabled / Deleted',
  },
  create: {
    badge: 'bg-emerald-100 text-emerald-800 border border-emerald-300',
    rowAccent: 'border-l-4 border-l-emerald-500 bg-emerald-50/35 hover:bg-emerald-50/75',
    dot: 'bg-emerald-500',
    cardBorder: 'border-l-4 border-l-emerald-500 bg-emerald-50/25',
    label: 'Created / Added',
  },
  sensitive: {
    badge: 'bg-orange-100 text-orange-800 border border-orange-300',
    rowAccent: 'border-l-4 border-l-orange-500 bg-orange-50/45 hover:bg-orange-50/85',
    dot: 'bg-orange-500',
    cardBorder: 'border-l-4 border-l-orange-500 bg-orange-50/35',
    label: 'Payment & Sensitive',
  },
  info: {
    badge: 'bg-cream-deep text-char border border-border-warm',
    rowAccent: 'border-l-4 border-l-border-warm hover:bg-cream/50',
    dot: 'bg-smoke',
    cardBorder: 'border-l-4 border-l-border-warm bg-white',
    label: 'General Update',
  },
};

interface AuditTrailViewerProps {
  logs: AdminAuditLogRow[];
}

export function AuditTrailViewer({ logs }: AuditTrailViewerProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<AuditCategory | 'all'>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [refreshing, setRefreshing] = useState(false);

  const uniqueRoles = useMemo(() => {
    const set = new Set<string>();
    for (const l of logs) {
      if (l.actorRole) set.add(l.actorRole);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [logs]);

  const counts = useMemo(() => {
    const tally = { all: logs.length, danger: 0, create: 0, sensitive: 0, info: 0 };
    for (const l of logs) {
      tally[l.category] += 1;
    }
    return tally;
  }, [logs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((l) => {
      if (categoryFilter !== 'all' && l.category !== categoryFilter) return false;
      if (roleFilter !== 'all' && l.actorRole.toLowerCase() !== roleFilter.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        l.actorName.toLowerCase().includes(q) ||
        l.actorRole.toLowerCase().includes(q) ||
        l.taskSummary.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.entity.toLowerCase().includes(q) ||
        l.entityId.toLowerCase().includes(q) ||
        l.exactDate.toLowerCase().includes(q) ||
        l.exactTime.toLowerCase().includes(q) ||
        l.ip.toLowerCase().includes(q)
      );
    });
  }, [logs, query, categoryFilter, roleFilter]);

  function buildExportUrl(format: 'csv' | 'json') {
    const params = new URLSearchParams();
    params.set('format', format);
    if (query.trim()) params.set('q', query.trim());
    if (categoryFilter !== 'all') params.set('category', categoryFilter);
    if (roleFilter !== 'all') params.set('role', roleFilter);
    return `/api/admin/audit/export?${params.toString()}`;
  }

  function handleRefresh() {
    setRefreshing(true);
    router.refresh();
    window.setTimeout(() => setRefreshing(false), 500);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-ember">
            Admin Portal · Accountability Ledger
          </p>
          <h1 className="font-display text-3xl font-bold text-char">Audit Trail</h1>
          <p className="mt-1 text-sm text-smoke">
            Immutable record of every user and admin action — who, role, exact date, time, and task.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border-warm bg-white px-3 py-2 text-xs font-semibold text-char transition hover:bg-cream cursor-pointer"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
            Refresh
          </button>

          <a
            href={buildExportUrl('csv')}
            download
            className="inline-flex items-center gap-1.5 rounded-xl bg-ember px-3.5 py-2 text-xs font-semibold text-cream shadow-xs transition hover:bg-ember-dark"
          >
            <Download className="h-3.5 w-3.5" />
            Download CSV
          </a>

          <a
            href={buildExportUrl('json')}
            download
            className="inline-flex items-center gap-1.5 rounded-xl border border-border-warm bg-char px-3.5 py-2 text-xs font-semibold text-cream shadow-xs transition hover:bg-char-soft"
          >
            <FileJson className="h-3.5 w-3.5 text-saffron" />
            JSON
          </a>
        </div>
      </div>

      {/* Color-Coded Summary Filter Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={cn(
            'rounded-2xl border p-3.5 text-left transition cursor-pointer',
            categoryFilter === 'all'
              ? 'border-char bg-char text-cream shadow-sm'
              : 'border-border-warm bg-white text-char hover:bg-cream/60'
          )}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider opacity-80">
              All Events
            </span>
            <ShieldCheck className="h-4 w-4 text-saffron" />
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tabular-nums">{counts.all}</div>
        </button>

        <button
          type="button"
          onClick={() => setCategoryFilter(categoryFilter === 'create' ? 'all' : 'create')}
          className={cn(
            'rounded-2xl border p-3.5 text-left transition cursor-pointer',
            categoryFilter === 'create'
              ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
              : 'border-emerald-200 bg-emerald-50/70 text-emerald-950 hover:bg-emerald-50'
          )}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider opacity-85">
              Created / Added
            </span>
            <PlusCircle className="h-4 w-4" />
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tabular-nums">{counts.create}</div>
        </button>

        <button
          type="button"
          onClick={() => setCategoryFilter(categoryFilter === 'sensitive' ? 'all' : 'sensitive')}
          className={cn(
            'rounded-2xl border p-3.5 text-left transition cursor-pointer',
            categoryFilter === 'sensitive'
              ? 'border-orange-600 bg-orange-600 text-white shadow-sm'
              : 'border-orange-200 bg-orange-50/80 text-orange-950 hover:bg-orange-50'
          )}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider opacity-85">
              Payment &amp; Sensitive
            </span>
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tabular-nums">
            {counts.sensitive}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCategoryFilter(categoryFilter === 'danger' ? 'all' : 'danger')}
          className={cn(
            'rounded-2xl border p-3.5 text-left transition cursor-pointer',
            categoryFilter === 'danger'
              ? 'border-red-600 bg-red-600 text-white shadow-sm'
              : 'border-red-200 bg-red-50/80 text-red-950 hover:bg-red-50'
          )}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider opacity-85">
              Disabled / Deleted
            </span>
            <Trash2 className="h-4 w-4" />
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tabular-nums">{counts.danger}</div>
        </button>
      </div>

      {/* Color Legend Strip */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-border-warm bg-white px-4 py-2.5 text-xs text-smoke">
        <span className="font-semibold text-char">Color Key:</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          Green = Created / Added
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-orange-500" />
          Orange = Payment Settings &amp; Sensitive Info
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
          Red = Disabled / Deleted
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-smoke" />
          Neutral = Routine Update
        </span>
      </div>

      {/* Filter Toolbar & Table */}
      <div className="overflow-hidden rounded-2xl border border-border-warm bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-border-warm px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-smoke" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search username, role, action, date, IP…"
              aria-label="Search audit trail"
              className="w-full rounded-xl border border-border-warm bg-cream py-2 pl-9 pr-3 text-sm text-char placeholder:text-smoke/70 focus:border-ember focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by user role"
              className="rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs font-semibold text-char focus:border-ember focus:outline-none"
            >
              <option value="all">All Roles</option>
              {uniqueRoles.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>

            {(query || categoryFilter !== 'all' || roleFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCategoryFilter('all');
                  setRoleFilter('all');
                }}
                className="rounded-xl border border-border-warm px-3 py-2 text-xs font-semibold text-ember hover:bg-cream cursor-pointer"
              >
                Clear
              </button>
            )}

            <span className="font-mono text-xs text-smoke tabular-nums">
              {filtered.length} {filtered.length === 1 ? 'record' : 'records'}
            </span>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Activity className="mx-auto mb-2 h-8 w-8 text-smoke/50" />
            <p className="font-display text-base font-semibold text-char">
              No audit records match your filter
            </p>
            <p className="mt-1 text-sm text-smoke">
              Try clearing your search or switching category/role filters.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Tabular View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-warm bg-cream/70 text-[11px] font-semibold uppercase tracking-wider text-smoke">
                    <th className="px-4 py-3">Username</th>
                    <th className="px-4 py-3">User Role</th>
                    <th className="px-4 py-3">Exact Date</th>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Action Performed</th>
                    <th className="px-4 py-3">Target</th>
                    <th className="hidden xl:table-cell px-4 py-3">IP / Ref</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-warm/60">
                  {filtered.map((log) => {
                    const style = CATEGORY_STYLES[log.category];
                    return (
                      <tr key={log.id} className={cn('transition', style.rowAccent)}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-char">{log.actorName}</div>
                          <div className="font-mono text-[10px] uppercase text-smoke">
                            {log.actorType}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="inline-flex items-center rounded-lg bg-char/5 px-2.5 py-1 font-mono text-xs font-semibold text-char">
                            {log.actorRole}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium text-char tabular-nums">
                          {log.exactDate}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-smoke tabular-nums">
                          {log.exactTime}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                                style.badge
                              )}
                            >
                              <span className={cn('h-1.5 w-1.5 rounded-full', style.dot)} />
                              {log.categoryLabel}
                            </span>
                          </div>
                          <div className="mt-1 font-medium text-char">{log.taskSummary}</div>
                          <div className="font-mono text-[11px] text-smoke">{log.action}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-char">
                          <div>{log.entity || '—'}</div>
                          {log.entityId && (
                            <div className="max-w-[140px] truncate text-[11px] text-smoke">
                              {log.entityId}
                            </div>
                          )}
                        </td>
                        <td className="hidden xl:table-cell px-4 py-3 font-mono text-xs text-smoke">
                          <div>{log.ip || '—'}</div>
                          <div className="text-[10px] text-smoke/70">{log.requestId}</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Responsive Stacked Cards */}
            <div className="divide-y divide-border-warm/70 md:hidden">
              {filtered.map((log) => {
                const style = CATEGORY_STYLES[log.category];
                return (
                  <div key={log.id} className={cn('p-4 space-y-2', style.cardBorder)}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-char">{log.actorName}</div>
                        <span className="mt-0.5 inline-flex rounded-md bg-char/5 px-2 py-0.5 font-mono text-[11px] font-semibold text-char">
                          {log.actorRole}
                        </span>
                      </div>
                      <div className="text-right font-mono text-[11px] text-smoke tabular-nums">
                        <div className="font-semibold text-char">{log.exactDate}</div>
                        <div>{log.exactTime}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                          style.badge
                        )}
                      >
                        <span className={cn('h-1.5 w-1.5 rounded-full', style.dot)} />
                        {log.categoryLabel}
                      </span>
                    </div>

                    <div className="text-sm font-medium text-char">{log.taskSummary}</div>
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-smoke">
                      <span>{log.action}</span>
                      {log.ip && <span>IP: {log.ip}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
