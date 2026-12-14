'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ShieldCheck,
  Mail,
  Lock,
  ArrowRight,
  AlertCircle,
  KeyRound,
  Delete,
} from 'lucide-react';
import { staffLoginAction, staffPinLoginAction } from '@/modules/till/actions';
import { staffLoginSchema } from '@/modules/auth/schemas';
import {
  DeviceLockoutScreen,
  type LockoutScreenState,
} from '@/components/auth/DeviceLockoutScreen';

export type InitialLockoutBanner = LockoutScreenState;

function extractLockoutState(
  message: string,
  meta?: Record<string, unknown>
): LockoutScreenState {
  return {
    locked: true,
    lockedUntilIso:
      typeof meta?.lockedUntilIso === 'string'
        ? meta.lockedUntilIso
        : new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    durationLabel:
      typeof meta?.durationLabel === 'string' ? meta.durationLabel : '30 minutes',
    lockoutLevel: typeof meta?.lockoutLevel === 'number' ? meta.lockoutLevel : 1,
    ip: typeof meta?.ip === 'string' ? meta.ip : undefined,
    reason: typeof meta?.reason === 'string' ? meta.reason : message,
    message,
  };
}

export function AdminLoginForm({
  initialLockout,
}: {
  initialLockout?: InitialLockoutBanner | null;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<'email' | 'pin'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [lockoutState, setLockoutState] = useState<LockoutScreenState | null>(
    initialLockout?.locked ? initialLockout : null
  );
  const [isPending, startTransition] = useTransition();

  if (lockoutState?.locked) {
    return <DeviceLockoutScreen lockout={lockoutState} portalLabel="Admin Portal" />;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const parsed = staffLoginSchema.safeParse({ email, password, portal: 'admin' });
    if (!parsed.success) {
      const errs: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const k = String(issue.path[0] ?? '_form');
        errs[k] = errs[k] ?? [];
        errs[k].push(issue.message);
      }
      setFieldErrors(errs);
      setError(parsed.error.issues[0]?.message ?? 'Please check the highlighted fields');
      return;
    }

    startTransition(async () => {
      const res = await staffLoginAction({ email, password, portal: 'admin' });
      if (!res.ok) {
        if (res.error.code === 'RATE_LIMITED') {
          setLockoutState(extractLockoutState(res.error.message, res.error.meta));
          return;
        }
        setError(res.error.message);
        if (res.error.fieldErrors) setFieldErrors(res.error.fieldErrors);
        return;
      }
      router.push(res.data.redirectTo);
      router.refresh();
    });
  }

  function submitPin(nextPin: string) {
    if (nextPin.length < 4) return;
    setError(null);
    startTransition(async () => {
      const res = await staffPinLoginAction({ pin: nextPin, portal: 'admin' });
      if (!res.ok) {
        if (res.error.code === 'RATE_LIMITED') {
          setLockoutState(extractLockoutState(res.error.message, res.error.meta));
          setPin('');
          return;
        }
        setError(res.error.message);
        setPin('');
        return;
      }
      router.push(res.data.redirectTo);
      router.refresh();
    });
  }

  function handleDigit(digit: string) {
    if (isPending || pin.length >= 6) return;
    setPin((prev) => `${prev}${digit}`);
    setError(null);
  }

  function handleBackspace() {
    if (isPending) return;
    setPin((prev) => prev.slice(0, -1));
    setError(null);
  }

  const isLocked = false;

  return (
    <div className="rounded-2xl bg-cream text-char shadow-2xl border border-border-warm overflow-hidden">
      <div className="bg-char-soft px-6 py-4 flex items-center justify-between text-cream border-b border-cream/10">
        <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-saffron">
          <ShieldCheck className="h-4 w-4" /> Admin &amp; Owner Access
        </span>
        <span className="text-[11px] font-mono text-cream/60">admin.starkebabhouse.com.au</span>
      </div>

      {/* Mode tabs: Email & Password | Admin PIN Pad */}
      <div className="grid grid-cols-2 bg-cream-deep p-1.5 gap-1.5 border-b border-border-warm">
        <button
          type="button"
          onClick={() => {
            setTab('email');
            setError(null);
          }}
          className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition-all cursor-pointer ${
            tab === 'email'
              ? 'bg-char text-cream shadow-sm'
              : 'text-smoke hover:text-char'
          }`}
        >
          <Mail className="h-4 w-4" />
          Email &amp; Password
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('pin');
            setError(null);
          }}
          className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition-all cursor-pointer ${
            tab === 'pin'
              ? 'bg-char text-cream shadow-sm'
              : 'text-smoke hover:text-char'
          }`}
        >
          <KeyRound className="h-4 w-4" />
          Admin PIN Pad
        </button>
      </div>

      <div className="p-6 space-y-4">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-chilli/10 border border-chilli/30 px-3.5 py-2.5 text-sm text-chilli font-medium"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {tab === 'email' ? (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="admin-email" className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5">
                Admin Email
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-smoke absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  disabled={isLocked}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@starkebab.com.au"
                  aria-invalid={Boolean(fieldErrors.email)}
                  className="w-full rounded-xl border border-border-warm bg-white pl-10 pr-3.5 py-3 text-sm text-char placeholder:text-smoke/50 focus:outline-none focus:ring-2 focus:ring-ember disabled:opacity-50"
                />
              </div>
              {fieldErrors.email?.[0] && (
                <p className="mt-1 text-xs font-medium text-chilli">{fieldErrors.email[0]}</p>
              )}
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-smoke absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-password"
                  type="password"
                  autoComplete="current-password"
                  disabled={isLocked}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  aria-invalid={Boolean(fieldErrors.password)}
                  className="w-full rounded-xl border border-border-warm bg-white pl-10 pr-3.5 py-3 text-sm text-char placeholder:text-smoke/50 focus:outline-none focus:ring-2 focus:ring-ember disabled:opacity-50"
                />
              </div>
              {fieldErrors.password?.[0] && (
                <p className="mt-1 text-xs font-medium text-chilli">{fieldErrors.password[0]}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isPending || isLocked}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-ember hover:bg-ember-dark disabled:opacity-60 text-cream font-bold text-sm shadow-md transition-colors cursor-pointer"
            >
              <span>{isPending ? 'Verifying Admin Credentials…' : 'Sign In to Admin Portal'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-smoke mb-2">
                Enter 4–6 Digit Admin PIN
              </p>
              <div className="flex items-center justify-center gap-2.5 py-2">
                {[0, 1, 2, 3, 4, 5].map((idx) => (
                  <div
                    key={idx}
                    className={`h-3.5 w-3.5 rounded-full border-2 transition-all ${
                      pin.length > idx
                        ? 'bg-ember border-ember scale-110'
                        : idx < 4
                          ? 'border-border-warm bg-white'
                          : 'border-border-warm/50 bg-cream-deep'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={isPending || isLocked}
                  onClick={() => handleDigit(d)}
                  className="h-13 rounded-xl bg-white hover:bg-cream-deep active:scale-95 border border-border-warm font-mono text-xl font-bold text-char transition-all cursor-pointer disabled:opacity-50"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                disabled={isPending || isLocked}
                onClick={() => {
                  setPin('');
                  setError(null);
                }}
                className="h-13 rounded-xl bg-cream-deep hover:bg-border-warm text-xs font-bold uppercase tracking-wider text-smoke transition-colors cursor-pointer disabled:opacity-50"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={isPending || isLocked}
                onClick={() => handleDigit('0')}
                className="h-13 rounded-xl bg-white hover:bg-cream-deep active:scale-95 border border-border-warm font-mono text-xl font-bold text-char transition-all cursor-pointer disabled:opacity-50"
              >
                0
              </button>
              <button
                type="button"
                disabled={isPending || isLocked}
                onClick={handleBackspace}
                aria-label="Backspace"
                className="h-13 rounded-xl bg-cream-deep hover:bg-border-warm flex items-center justify-center text-smoke transition-colors cursor-pointer disabled:opacity-50"
              >
                <Delete className="h-5 w-5" />
              </button>
            </div>

            <button
              type="button"
              disabled={isPending || isLocked || pin.length < 4}
              onClick={() => submitPin(pin)}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-ember hover:bg-ember-dark disabled:opacity-60 text-cream font-bold text-sm shadow-md transition-colors cursor-pointer"
            >
              <span>{isPending ? 'Verifying Admin PIN…' : 'Sign In with Admin PIN'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Demo Admin Quick-Fill */}
        <div className="pt-3 border-t border-border-warm space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-smoke">
            Demo Admin Account (Quick Fill)
          </p>
          <button
            type="button"
            disabled={isPending || isLocked}
            onClick={() => {
              setError(null);
              setFieldErrors({});
              if (tab === 'email') {
                setEmail('admin@starkebab.com.au');
                setPassword('StarAdmin123!');
              } else {
                setPin('1111');
              }
            }}
            className="w-full flex items-center justify-between rounded-xl border border-border-warm bg-white hover:bg-cream-deep px-3.5 py-2.5 text-left transition cursor-pointer disabled:opacity-50"
          >
            <div>
              <p className="text-sm font-bold text-char">Usama (Owner · Super Admin)</p>
              <p className="text-xs font-mono text-smoke">
                {tab === 'email' ? 'admin@starkebab.com.au' : 'PIN 1111'}
              </p>
            </div>
            <span className="rounded-full bg-saffron/25 px-2.5 py-0.5 text-[11px] font-bold text-char">
              Fill
            </span>
          </button>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-smoke">
          <span className="text-[11px] text-smoke/80">
            Protected by 3-strike device lockout
          </span>
          <span className="font-mono text-[11px] text-smoke/70">
            Owner &amp; Admin Only
          </span>
        </div>
      </div>
    </div>
  );
}
