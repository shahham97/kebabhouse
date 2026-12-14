'use client';

import { useEffect, useState } from 'react';
import { Clock, RefreshCw, ShieldAlert, Lock } from 'lucide-react';

export interface LockoutScreenState {
  locked: boolean;
  lockedUntilIso: string | null;
  durationLabel: string;
  lockoutLevel?: number;
  ip?: string;
  reason?: string;
  message?: string;
}

function computeParts(lockedUntilIso: string | null): {
  totalSeconds: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
} {
  if (!lockedUntilIso) {
    return { totalSeconds: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const diffMs = new Date(lockedUntilIso).getTime() - Date.now();
  if (diffMs <= 0) {
    return { totalSeconds: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSeconds = Math.ceil(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { totalSeconds, days, hours, minutes, seconds };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function DeviceLockoutScreen({
  lockout,
  portalLabel,
}: {
  lockout: LockoutScreenState;
  portalLabel: string;
}) {
  const [parts, setParts] = useState(() => computeParts(lockout.lockedUntilIso));
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    setParts(computeParts(lockout.lockedUntilIso));
    if (!lockout.lockedUntilIso) return;

    const timer = window.setInterval(() => {
      const next = computeParts(lockout.lockedUntilIso);
      setParts(next);
      if (next.totalSeconds <= 0) {
        window.clearInterval(timer);
        window.location.reload();
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [lockout.lockedUntilIso]);

  const formattedClock =
    parts.days > 0
      ? `${parts.days}d ${pad2(parts.hours)}:${pad2(parts.minutes)}:${pad2(parts.seconds)}`
      : `${pad2(parts.hours)}:${pad2(parts.minutes)}:${pad2(parts.seconds)}`;

  return (
    <div
      role="alert"
      data-testid="device-lockout-banner"
      className="rounded-2xl bg-cream text-char shadow-2xl border-2 border-red-500 overflow-hidden"
    >
      <div className="bg-red-700 px-6 py-4 flex items-center justify-between text-white">
        <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest">
          <ShieldAlert className="h-4 w-4 text-amber-300" />
          Security Lockout Active
        </span>
        <span className="font-mono text-[11px] bg-red-900/60 px-2.5 py-0.5 rounded-full">
          {lockout.lockoutLevel ? `Strike #${lockout.lockoutLevel}` : portalLabel}
        </span>
      </div>

      <div className="p-6 text-center space-y-5">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-100 border-2 border-red-300 text-red-700">
          <Lock className="h-8 w-8" />
        </div>

        <div className="space-y-1.5">
          <h2 className="font-display text-2xl font-extrabold text-char">
            Device Temporarily Locked
          </h2>
          <p className="text-sm font-medium text-red-800">
            Locked for <strong>{lockout.durationLabel || '30 minutes'}</strong> due to repeated failed login attempts.
          </p>
        </div>

        {/* Live Countdown Clock */}
        <div className="rounded-2xl bg-char text-cream p-5 shadow-inner border border-char-soft">
          <div className="flex items-center justify-center gap-1.5 text-[11px] font-mono uppercase tracking-widest text-saffron mb-2">
            <Clock className="h-3.5 w-3.5" />
            Time Remaining Until Unlock
          </div>
          <div
            data-testid="lockout-countdown-timer"
            className="font-mono text-4xl sm:text-5xl font-extrabold tracking-wider text-cream tabular-nums"
          >
            {lockout.lockedUntilIso ? formattedClock : lockout.durationLabel}
          </div>
          <div className="mt-2 flex items-center justify-center gap-6 text-[10px] font-mono uppercase tracking-widest text-cream/60">
            {parts.days > 0 && <span>Days</span>}
            <span>Hours</span>
            <span>Minutes</span>
            <span>Seconds</span>
          </div>
        </div>

        {/* Details box */}
        <div className="rounded-xl border border-border-warm bg-white p-3.5 text-left text-xs space-y-1.5">
          {lockout.ip && (
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-smoke">Locked Device IP</span>
              <span className="font-mono font-bold text-char">{lockout.ip}</span>
            </div>
          )}
          {lockout.reason && (
            <div className="flex flex-col gap-0.5 pt-1 border-t border-border-warm/60">
              <span className="font-semibold text-smoke">Reason</span>
              <span className="text-char font-medium">{lockout.reason}</span>
            </div>
          )}
        </div>

        <p className="text-xs text-smoke leading-relaxed">
          All browser tabs, profiles, and private windows on this device/IP are blocked until the countdown reaches zero. The store Admin has been automatically notified and can unlock this device early from Security Audit.
        </p>

        <button
          type="button"
          disabled={checking}
          onClick={() => {
            setChecking(true);
            window.location.reload();
          }}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-border-warm bg-white hover:bg-cream-deep px-4 py-2.5 text-xs font-bold text-char transition cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Checking Status…' : 'Check Unlock Status'}
        </button>
      </div>
    </div>
  );
}
