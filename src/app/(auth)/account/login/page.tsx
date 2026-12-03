import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCustomerActor } from '@/lib/auth';
import { CustomerAuthForm } from '@/components/auth/CustomerAuthForm';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Customer Sign In — Star Rewards',
};

export default async function CustomerAccountLoginPage() {
  const customer = await getCustomerActor();
  if (customer) {
    redirect('/account');
  }

  return (
    <main className="min-h-screen bg-cream text-char flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-smoke hover:text-ember transition"
          >
            ← Back to Star Kebab
          </Link>
          <div className="flex flex-col items-center justify-center gap-2">
            <Image
              src="/images/logo-transparent.png"
              alt="Star Kebab logo"
              width={120}
              height={78}
              sizes="120px"
              priority
              className="h-16 sm:h-20 w-auto object-contain drop-shadow-sm"
            />
            <div>
              <h1 className="font-display text-2xl font-extrabold uppercase tracking-wide text-char leading-none">
                Star Rewards
              </h1>
              <p className="text-xs font-semibold text-smoke mt-0.5">Customer Account Portal</p>
            </div>
          </div>
        </div>

        <CustomerAuthForm />
      </div>
    </main>
  );
}
