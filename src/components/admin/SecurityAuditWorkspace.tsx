'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  CheckCircle2,
  Download,
  FileJson,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import type {
  AdminAuditLogRow,
  SecurityDeviceLockoutRow,
  SecurityPinAccountRow,
} from '@/modules/admin/queries';
import {
  clearStaffPinAction,
  unlockDeviceLockoutAction,
  updateStaffPinAction,
} from '@/modules/admin/actions';
import { AdminSubTabs, useAdminTab, type AdminSubTabItem } from './AdminSubTabs';
import { cn } from '@/lib/utils';

const SECURITY_TABS = ['activity', 'pins', 'lockouts', 'policy'] as const;
type SecurityTabKey = (typeof SECURITY_TABS)[number];

type ActivityFilter = 'all' | 'auth' | 'failed' | 'create' | 'update' | 'danger';

interface SecurityAuditWorkspaceProps {
  logs: AdminAuditLogRow[];
  staffAccounts: SecurityPinAccountRow[];
  deviceLockouts: SecurityDeviceLockoutRow[];
  adminNotificationEmail: string;
  isSuperAdmin: boolean;
  canManagePins: boolean;
  initialTab?: string;
}

const AUTH_ACTIONS = new Set([
  'staff.login',
  'staff.pin_login',
  'admin.pin_login',
  'staff.logout',
  'admin.logout',
  'security.login_failed',
  'security.pin_failed',
  'security.device_locked',
  'admin.security.unlockDevice',
  'admin.security.updatePin',
  'admin.security.clearPin',
]);

export function SecurityAuditWorkspace({
  logs,
  staffAccounts,
  deviceLockouts,
  adminNotificationEmail,
  isSuperAdmin,
  canManagePins,
  initialTab,
}: SecurityAuditWorkspaceProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useAdminTab<SecurityTabKey>(
    SECURITY_TABS,
    'activity',
    initialTab
  );
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Activity tab filters
  const [query, setQuery] = useState('');
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [roleFilter, setRoleFilter] = useState('all');

  // PIN management draft inputs keyed by staffUserId
  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>({});

  const activeLockoutCount = useMemo(
    () => deviceLockouts.filter((d) => d.isLocked).length,
    [deviceLockouts]
  );

  const uniqueRoles = useMemo(() => {
    const s = new Set<string>();
    for (const l of logs) {
      if (l.actorRole) s.add(l.actorRole);
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((l) => {
      if (roleFilter !== 'all' && l.actorRole.toLowerCase() !== roleFilter.toLowerCase()) {
        return false;
      }
      if (activityFilter === 'auth' && !AUTH_ACTIONS.has(l.action)) return false;
      if (
        activityFilter === 'failed' &&
        l.action !== 'security.login_failed' &&
        l.action !== 'security.pin_failed' &&
        l.action !== 'security.device_locked'
      ) {
        return false;
      }
      if (activityFilter === 'create' && l.category !== 'create') return false;
      if (activityFilter === 'update' && l.category !== 'info') return false;
      if (activityFilter === 'danger' && l.category !== 'danger') return false;

      if (!q) return true;
      return (
        l.actorName.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q) ||
        l.actorRole.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.taskSummary.toLowerCase().includes(q) ||
        l.entity.toLowerCase().includes(q) ||
        l.ip.toLowerCase().includes(q) ||
        l.exactDate.toLowerCase().includes(q) ||
        l.exactTime.toLowerCase().includes(q)
      );
    });
  }, [logs, query, activityFilter, roleFilter]);

  function handleRefresh() {
    setRefreshing(true);
    router.refresh();
    window.setTimeout(() => setRefreshing(false), 500);
  }

  function handleSavePin(account: SecurityPinAccountRow) {
    const draft = (pinDrafts[account.id] || '').trim();
    if (!/^\d{4,6}$/.test(draft)) {
      setFeedback({ type: 'err', text: 'PIN must be 4 to 6 numeric digits.' });
      return;
    }
    setFeedback(null);
    startTransition(async () => {
      const res = await updateStaffPinAction({ staffUserId: account.id, pin: draft });
      if (res.ok) {
        setPinDrafts((prev) => ({ ...prev, [account.id]: '' }));
        setFeedback({
          type: 'ok',
          text: `PIN updated for ${account.name} (${account.email}).`,
        });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  }

  function handleClearPin(account: SecurityPinAccountRow) {
    setFeedback(null);
    startTransition(async () => {
      const res = await clearStaffPinAction({ staffUserId: account.id });
      if (res.ok) {
        setFeedback({
          type: 'ok',
          text: `PIN cleared for ${account.name} (${account.email}).`,
        });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  }

  function handleUnlockDevice(row: SecurityDeviceLockoutRow) {
    setFeedback(null);
    startTransition(async () => {
      const res = await unlockDeviceLockoutAction({ lockoutId: row.id });
      if (res.ok) {
        setFeedback({
          type: 'ok',
          text: `Device ${row.ip} (${row.deviceLabel}) has been unlocked immediately.`,
        });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  }

  const tabs: AdminSubTabItem[] = [
    {
      key: 'activity',
      label: 'Security & Activity Log',
      description:
        'Immutable audit trail of logins, logouts, failed auth attempts, creations, updates, and deletions by username, email, and timestamp.',
      icon: Activity,
      badge: logs.length,
    },
    {
      key: 'pins',
      label: 'PIN Management',
      description:
        'Manage 4–6 digit login PINs for staff and account holders. Admin PIN is protected by Super Admin sole ownership.',
      icon: KeyRound,
      badge: staffAccounts.length,
    },
    {
      key: 'lockouts',
      label: 'Device Lockouts',
      description:
        'Monitor devices locked after 3 collective wrong password/PIN entries, review admin alert emails, and unlock authorized devices.',
      icon: Lock,
      badge: activeLockoutCount,
    },
    {
      key: 'policy',
      label: 'Security & Rate Limits',
      description:
        'Overview of progressive lockout escalation, IP rate limits, admin subdomain isolation, and session security controls.',
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-ember">
            System · Access Control &amp; Forensics
          </p>
          <h1 className="font-display text-3xl font-bold text-char">Security Audit</h1>
          <p className="mt-1 text-sm text-smoke">
            Track every login, logout, create, update, and delete with account email &amp; timestamp, manage staff PINs, and control device lockouts.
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
            href="/api/admin/audit/export?format=csv"
            download
            className="inline-flex items-center gap-1.5 rounded-xl bg-ember px-3.5 py-2 text-xs font-semibold text-cream shadow-xs transition hover:bg-ember-dark"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
          <a
            href="/api/admin/audit/export?format=json"
            download
            className="inline-flex items-center gap-1.5 rounded-xl border border-border-warm bg-char px-3.5 py-2 text-xs font-semibold text-cream shadow-xs transition hover:bg-char-soft"
          >
            <FileJson className="h-3.5 w-3.5 text-saffron" />
            JSON
          </a>
        </div>
      </div>

      <AdminSubTabs
        tabs={tabs}
        activeTab={activeTab}
        onChange={(k) => {
          setActiveTab(k as SecurityTabKey);
          setFeedback(null);
        }}
        ariaLabel="Security Audit sub-tabs"
      />

      {feedback && (
        <div
          role="status"
          className={cn(
            'rounded-xl border px-4 py-3 text-sm font-medium',
            feedback.type === 'ok'
              ? 'border-herb/30 bg-herb/10 text-herb'
              : 'border-chilli/30 bg-chilli/10 text-chilli'
          )}
        >
          {feedback.text}
        </div>
      )}

      {/* =======================================================
          SUB-TAB 1: SECURITY & ACTIVITY LOG
         ======================================================= */}
      {activeTab === 'activity' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['all', 'All Events'],
                ['auth', 'Logins / Logouts / PINs'],
                ['failed', 'Failed Auth & Lockouts'],
                ['create', 'Created / Added'],
                ['update', 'Updated'],
                ['danger', 'Deleted / Disabled'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActivityFilter(key)}
                className={cn(
                  'rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer border',
                  activityFilter === key
                    ? 'bg-char text-cream border-char'
                    : 'bg-white text-char border-border-warm hover:bg-cream'
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-2xl border border-border-warm bg-white shadow-xs">
            <div className="flex flex-col gap-3 border-b border-border-warm px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-smoke" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search username, email, action, IP, date…"
                  aria-label="Search security audit log"
                  className="w-full rounded-xl border border-border-warm bg-cream py-2 pl-9 pr-3 text-sm text-char placeholder:text-smoke/70 focus:border-ember focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  aria-label="Filter by role"
                  className="rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs font-semibold text-char focus:border-ember focus:outline-none"
                >
                  <option value="all">All Roles</option>
                  {uniqueRoles.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
                <span className="font-mono text-xs text-smoke tabular-nums">
                  {filteredLogs.length} {filteredLogs.length === 1 ? 'event' : 'events'}
                </span>
              </div>
            </div>

            {filteredLogs.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Activity className="mx-auto mb-2 h-8 w-8 text-smoke/50" />
                <p className="font-display text-base font-semibold text-char">
                  No security events match your filter
                </p>
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-border-warm bg-cream/70 text-[11px] font-semibold uppercase tracking-wider text-smoke">
                        <th className="px-4 py-3">Account Username &amp; Email</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3">Timestamp</th>
                        <th className="px-4 py-3">Activity</th>
                        <th className="px-4 py-3">IP / Ref</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-warm/60">
                      {filteredLogs.map((log) => (
                        <tr
                          key={log.id}
                          className={cn(
                            'transition hover:bg-cream/50',
                            log.category === 'danger' && 'bg-red-50/40 border-l-4 border-l-red-500',
                            log.category === 'sensitive' && 'bg-orange-50/35 border-l-4 border-l-orange-500',
                            log.category === 'create' && 'bg-emerald-50/30 border-l-4 border-l-emerald-500'
                          )}
                        >
                          <td className="px-4 py-3">
                            <div className="font-semibold text-char">{log.actorName}</div>
                            <div className="font-mono text-xs text-smoke">
                              {log.actorEmail || '—'}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span className="inline-flex items-center rounded-lg bg-char/5 px-2.5 py-1 font-mono text-xs font-semibold text-char">
                              {log.actorRole}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums">
                            <div className="font-medium text-char">{log.exactDate}</div>
                            <div className="text-smoke">{log.exactTime}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-char">{log.taskSummary}</div>
                            <div className="font-mono text-[11px] text-smoke">
                              {log.action}
                              {log.entity ? ` · ${log.entity}` : ''}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-smoke">
                            <div>{log.ip || '—'}</div>
                            <div className="text-[10px] text-smoke/70">{log.requestId}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="divide-y divide-border-warm/70 md:hidden">
                  {filteredLogs.map((log) => (
                    <div key={log.id} className="p-4 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-char truncate">{log.actorName}</div>
                          <div className="font-mono text-xs text-smoke truncate">
                            {log.actorEmail || '—'}
                          </div>
                        </div>
                        <div className="text-right font-mono text-[11px] text-smoke shrink-0">
                          <div className="font-semibold text-char">{log.exactDate}</div>
                          <div>{log.exactTime}</div>
                        </div>
                      </div>
                      <div className="text-sm font-medium text-char">{log.taskSummary}</div>
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-smoke">
                        <span>{log.actorRole}</span>
                        <span>{log.ip || '—'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* =======================================================
          SUB-TAB 2: PIN MANAGEMENT
         ======================================================= */}
      {activeTab === 'pins' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border-warm bg-white p-4 text-sm text-smoke flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-char">
                Staff &amp; Account Holder PIN Management
              </p>
              <p className="text-xs mt-0.5">
                Each active account can use a unique 4–6 digit PIN to sign into its authorized portal. Admin (Super Admin) PIN can only be modified by the Owner.
              </p>
            </div>
            <span className="rounded-full bg-char px-3 py-1 font-mono text-[11px] font-semibold text-saffron">
              Unique 4–6 Digit PINs Enforced
            </span>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border-warm bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-warm bg-cream/70 text-[11px] font-semibold uppercase tracking-wider text-smoke">
                    <th className="px-4 py-3">Account Holder</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">PIN Status</th>
                    <th className="px-4 py-3">Last Login</th>
                    <th className="px-4 py-3 text-right">Update PIN</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-warm/60">
                  {staffAccounts.map((acc) => {
                    const lockedForNonOwner = acc.isSystemRole && !isSuperAdmin;
                    const canEdit = canManagePins && !lockedForNonOwner;
                    const draft = pinDrafts[acc.id] ?? '';

                    return (
                      <tr key={acc.id} className={!acc.active ? 'opacity-60' : undefined}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-char flex items-center gap-2">
                            <span>{acc.name}</span>
                            {acc.isSystemRole && (
                              <span className="rounded-md bg-ember/15 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-ember">
                                Owner
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-xs text-smoke">{acc.email}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-md bg-cream px-2.5 py-1 font-mono text-xs font-semibold text-char">
                            {acc.roleName}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {acc.hasPin ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-herb/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-herb">
                              <KeyRound className="h-3 w-3" />
                              Configured
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-cream-deep px-2.5 py-0.5 font-mono text-xs font-semibold text-smoke">
                              Not Set
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-smoke whitespace-nowrap">
                          {acc.lastLoginAt ?? 'Never'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canEdit ? (
                            <div className="inline-flex flex-wrap items-center justify-end gap-2">
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                aria-label={`New PIN for ${acc.name}`}
                                value={draft}
                                onChange={(e) =>
                                  setPinDrafts((prev) => ({
                                    ...prev,
                                    [acc.id]: e.target.value.replace(/\D/g, '').slice(0, 6),
                                  }))
                                }
                                placeholder="4–6 digits"
                                className="w-28 rounded-xl border border-border-warm bg-cream px-2.5 py-1.5 font-mono text-xs text-char focus:border-ember focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={isPending || draft.length < 4}
                                onClick={() => handleSavePin(acc)}
                                className="rounded-xl bg-ember hover:bg-ember-dark disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-cream cursor-pointer"
                              >
                                Save PIN
                              </button>
                              {acc.hasPin && !acc.isSystemRole && (
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleClearPin(acc)}
                                  title="Clear PIN"
                                  className="inline-flex items-center gap-1 rounded-xl border border-border-warm bg-white hover:bg-red-50 hover:text-red-700 px-2.5 py-1.5 text-xs font-semibold text-smoke cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Clear
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="font-mono text-xs text-smoke">
                              {lockedForNonOwner ? 'Owner Protected' : 'Read Only'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =======================================================
          SUB-TAB 3: DEVICE LOCKOUTS & ADMIN UNLOCK
         ======================================================= */}
      {activeTab === 'lockouts' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-border-warm bg-white p-4">
              <p className="font-mono text-[11px] uppercase tracking-wider text-smoke">
                Currently Locked Devices
              </p>
              <p className="mt-1 font-display text-3xl font-bold text-char tabular-nums">
                {activeLockoutCount}
              </p>
            </div>
            <div className="rounded-2xl border border-border-warm bg-white p-4">
              <p className="font-mono text-[11px] uppercase tracking-wider text-smoke">
                Progressive Escalation
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-ember">
                30m → 6h → 24h → 72h
              </p>
              <p className="mt-0.5 text-xs text-smoke">
                Triggered on 3 collective wrong password/PIN entries
              </p>
            </div>
            <div className="rounded-2xl border border-border-warm bg-white p-4">
              <p className="font-mono text-[11px] uppercase tracking-wider text-smoke">
                Automated Alert Recipient
              </p>
              <p className="mt-1 font-mono text-xs font-bold text-char truncate">
                {adminNotificationEmail || 'Not configured'}
              </p>
              <p className="mt-0.5 text-xs text-smoke">
                Emailed automatically on every device lockout
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border-warm bg-white shadow-xs">
            {deviceLockouts.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-herb" />
                <p className="font-display text-base font-semibold text-char">
                  No device lockouts recorded
                </p>
                <p className="mt-1 text-sm text-smoke">
                  Devices that enter 3 collective wrong passwords or PINs will appear here with IP, breakdown, email alert status, and instant unlock controls.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border-warm/70">
                {deviceLockouts.map((row) => (
                  <div
                    key={row.id}
                    data-testid="device-lockout-row"
                    className={cn(
                      'p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between',
                      row.isLocked && 'bg-red-50/50 border-l-4 border-l-red-500'
                    )}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {row.isLocked ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 border border-red-300 px-2.5 py-0.5 text-[11px] font-bold text-red-800">
                            <ShieldAlert className="h-3 w-3" />
                            LOCKED · {row.remainingText} left
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />
                            UNLOCKED / CLEAR
                          </span>
                        )}
                        <span className="font-mono text-xs font-bold text-char">
                          IP: {row.ip}
                        </span>
                        <span className="text-xs text-smoke">
                          {row.deviceLabel} ({row.deviceKeyShort})
                        </span>
                      </div>

                      <div className="text-sm font-medium text-char">
                        {row.lastLockoutReason
                          ? `Strike #${row.lockoutLevel} (${row.durationLabel}): ${row.lastLockoutReason}`
                          : `Current failed attempts: ${row.failedAttempts}/3 (${row.wrongPasswordCount} password, ${row.wrongPinCount} PIN)`}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-smoke font-mono">
                        {row.lastPortal && <span>Portal: {row.lastPortal}</span>}
                        {row.lastAttemptedEmail && <span>Attempted: {row.lastAttemptedEmail}</span>}
                        {row.isLocked && row.lockedUntilFormatted && (
                          <span className="text-red-700 font-semibold">
                            Until: {row.lockedUntilFormatted}
                          </span>
                        )}
                        {row.unlockedByStaffName && row.unlockedAtFormatted && (
                          <span className="text-herb">
                            Unlocked by {row.unlockedByStaffName} at {row.unlockedAtFormatted}
                          </span>
                        )}
                      </div>

                      {row.lastEmailStatus && (
                        <div className="inline-flex items-center gap-1.5 text-xs text-smoke">
                          <Mail className="h-3.5 w-3.5 text-ember shrink-0" />
                          <span>
                            Admin Email Alert: <strong>{row.lastEmailStatus}</strong>
                            {row.lastEmailDetail ? ` — ${row.lastEmailDetail}` : ''}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="shrink-0">
                      {row.isLocked ? (
                        isSuperAdmin ? (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleUnlockDevice(row)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-char hover:bg-ember disabled:opacity-50 px-4 py-2 text-xs font-bold text-cream transition cursor-pointer"
                          >
                            <Unlock className="h-3.5 w-3.5 text-saffron" />
                            Unlock Device
                          </button>
                        ) : (
                          <span className="font-mono text-xs text-smoke">
                            Owner Only
                          </span>
                        )
                      ) : (
                        <span className="font-mono text-xs text-smoke">
                          Updated {row.updatedAtFormatted}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =======================================================
          SUB-TAB 4: SECURITY & RATE-LIMIT POLICY OVERVIEW
         ======================================================= */}
      {activeTab === 'policy' && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-border-warm bg-white p-5 space-y-2">
            <h2 className="font-display text-lg font-bold text-char">
              Collective 3-Strike Device Lockout
            </h2>
            <p className="text-sm text-smoke">
              Wrong email/password and wrong PIN entries are counted collectively per browser device profile (signed HttpOnly <code className="font-mono text-xs bg-cream px-1.5 py-0.5 rounded">sk_device_id</code> cookie, with IP+UA fallback for non-cookie clients).
            </p>
            <ul className="text-xs text-char space-y-1 list-disc pl-5 font-mono">
              <li>Strike 1 (3 wrong entries): 30 minutes</li>
              <li>Strike 2 (next 3 wrong entries): 6 hours</li>
              <li>Strike 3 (next 3 wrong entries): 24 hours</li>
              <li>Strike 4+ (repeated abuse): 72 hours</li>
            </ul>
            <p className="text-xs text-smoke">
              Locks only that specific device across all tabs — authorized staff can still sign in from another device.
            </p>
          </div>

          <div className="rounded-2xl border border-border-warm bg-white p-5 space-y-2">
            <h2 className="font-display text-lg font-bold text-char">
              Admin Subdomain &amp; Session Isolation
            </h2>
            <p className="text-sm text-smoke">
              Admin Portal is isolated to <code className="font-mono text-xs bg-cream px-1.5 py-0.5 rounded">admin.starkebabhouse.com.au</code> while Staff POS &amp; Kitchen use <code className="font-mono text-xs bg-cream px-1.5 py-0.5 rounded">starkebabhouse.com.au/staff</code>.
            </p>
            <ul className="text-xs text-char space-y-1 list-disc pl-5">
              <li>Separate HttpOnly session cookies (<code className="font-mono">sk_admin_session</code> vs <code className="font-mono">sk_staff_session</code>)</li>
              <li>Staff logging out of Till/POS can never terminate an active Admin session</li>
              <li>Automatic <code className="font-mono">X-Robots-Tag: noindex, nofollow</code> on admin subdomain</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-border-warm bg-white p-5 space-y-2">
            <h2 className="font-display text-lg font-bold text-char">
              Rate Limiting &amp; Abuse Shields
            </h2>
            <ul className="text-xs text-char space-y-1.5 list-disc pl-5">
              <li><strong>Login / PIN DoS Ceiling:</strong> 30 requests per IP window (secondary to 3-strike per-device lockout)</li>
              <li><strong>Checkout &amp; Coupons:</strong> 10 requests / minute per client</li>
              <li><strong>Order Tracking:</strong> 15 requests / minute per IP</li>
              <li><strong>Contact Form:</strong> 10 requests / 10 minutes per IP</li>
              <li><strong>Reverse Proxy IP Extraction:</strong> Honors <code className="font-mono">cf-connecting-ip</code>, <code className="font-mono">x-real-ip</code>, <code className="font-mono">x-forwarded-for</code></li>
            </ul>
          </div>

          <div className="rounded-2xl border border-border-warm bg-white p-5 space-y-2">
            <h2 className="font-display text-lg font-bold text-char">
              Sole Owner RBAC &amp; Hardening
            </h2>
            <ul className="text-xs text-char space-y-1.5 list-disc pl-5">
              <li><strong>Owner-Only Controls:</strong> Unlocking devices and modifying Super Admin credentials/PIN require Super Admin</li>
              <li><strong>Password &amp; PIN Hashing:</strong> bcrypt (cost 10) + SHA-256 hashed DB session tokens</li>
              <li><strong>Security Headers:</strong> HSTS, <code className="font-mono">X-Frame-Options: DENY</code>, <code className="font-mono">X-Content-Type-Options: nosniff</code>, strict Referrer &amp; Permissions Policy</li>
              <li><strong>Automated Lockout Alerts:</strong> Immediate email to <span className="font-mono">{adminNotificationEmail || 'admin'}</span> with IP, duration, and failure breakdown</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
