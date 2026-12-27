import { BrandLogoAnimated } from '@/components/BrandLogoAnimated';
import Link from 'next/link';
import { getStaffActor } from '@/lib/auth';
import { checkDeviceLockoutStatus } from '@/lib/device-lockout';
import { formatLockoutDuration } from '@/lib/security-policy';
import { StaffLoginForm } from '@/components/till/StaffLoginForm';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Staff & Kitchen Login',
  robots: { index: false, follow: false },
};

export default async function StaffLoginPortalPage() {
  const [actor, lockout] = await Promise.all([
    getStaffActor(),
    checkDeviceLockoutStatus(),
  ]);

  const initialLockout = lockout.locked
    ? {
        locked: true,
        lockedUntilIso: lockout.lockedUntil?.toISOString() ?? null,
        durationLabel: formatLockoutDuration(lockout.lastLockoutDurationMin || 30),
        lockoutLevel: lockout.lockoutLevel || 1,
        ip: lockout.ip,
        reason: lockout.lastLockoutReason,
      }
    : null;

  return (
    <main className="min-h-screen bg-char text-cream flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          background:
            'radial-gradient(circle at 20% 20%, #C8401E 0%, transparent 45%), radial-gradient(circle at 80% 80%, #F4A62A 0%, transparent 45%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md">
        <div className="text-center mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-saffron hover:text-cream text-xs uppercase tracking-widest font-semibold mb-3 transition-colors"
          >
            ← Back to Star Kebab Storefront
          </Link>
          <div className="flex flex-col items-center justify-center gap-2">
            <BrandLogoAnimated
              src="/images/logo-transparent.png"
              alt="Star Kebab logo"
              width={138}
              height={90}
              sizes="138px"
              priority
              imgClassName="h-20 sm:h-24 w-auto drop-shadow-[0_2px_10px_rgba(255,255,255,0.14)]"
            />
            <h1 className="text-xs text-saffron font-semibold tracking-wider uppercase">
              <span className="sr-only">Star Kebab — </span>Staff Till &amp; Kitchen Portal
            </h1>
          </div>
        </div>

        {actor && (
          <div className="mb-4 rounded-xl border border-saffron/40 bg-char-soft/90 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">
              <p className="text-cream/70 text-xs">Signed in as</p>
              <p className="font-semibold text-cream">
                {actor.name} <span className="text-saffron">({actor.roleName})</span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              {(actor.isSuperAdmin || actor.permissions.has('till.use')) && (
                <Link
                  href="/till"
                  className="rounded-lg bg-ember hover:bg-ember-dark px-3 py-1.5 text-xs font-bold text-cream"
                >
                  Open Till
                </Link>
              )}
              {(actor.isSuperAdmin || actor.permissions.has('kitchen.view')) && (
                <Link
                  href="/station/all"
                  className="rounded-lg bg-herb px-3 py-1.5 text-xs font-bold text-cream"
                >
                  KDS
                </Link>
              )}
            </div>
          </div>
        )}

        <StaffLoginForm initialLockout={initialLockout} />

        <footer className="mt-8 text-center text-xs text-cream/55 space-y-1">
          <p>© {new Date().getFullYear()} Star Kebab House Gungahlin · Authorized Staff Only</p>
        </footer>
      </div>
    </main>
  );
}
