import { BrandLogoAnimated } from '@/components/BrandLogoAnimated';
import { redirect } from 'next/navigation';
import { getStaffActor } from '@/lib/auth';
import { SITE_URL } from '@/lib/seo';
import { checkDeviceLockoutStatus } from '@/lib/device-lockout';
import { formatLockoutDuration } from '@/lib/security-policy';
import { AdminLoginForm } from '@/components/auth/AdminLoginForm';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Admin Login',
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage() {
  const actor = await getStaffActor();
  if (actor && (actor.isSuperAdmin || actor.permissions.has('dashboard.view'))) {
    redirect('/admin');
  }

  const lockout = await checkDeviceLockoutStatus();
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

  const storefrontUrl = process.env.NODE_ENV === 'production' ? SITE_URL : '/';

  return (
    <main className="min-h-screen bg-char text-cream flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          background:
            'radial-gradient(circle at 15% 15%, #C8401E 0%, transparent 45%), radial-gradient(circle at 85% 85%, #F4A62A 0%, transparent 45%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md">
        <div className="text-center mb-6">
          <a
            href={storefrontUrl}
            className="inline-flex items-center gap-2 text-saffron hover:text-cream text-xs uppercase tracking-widest font-semibold mb-3 transition-colors"
          >
            ← Back to Star Kebab Storefront
          </a>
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
              <span className="sr-only">Star Kebab — </span>Executive Admin Portal
            </h1>
          </div>
        </div>

        <AdminLoginForm initialLockout={initialLockout} />

        <footer className="mt-8 text-center text-xs text-cream/55 space-y-1">
          <p>© {new Date().getFullYear()} Star Kebab House Gungahlin · Executive Admin Portal</p>
        </footer>
      </div>
    </main>
  );
}
