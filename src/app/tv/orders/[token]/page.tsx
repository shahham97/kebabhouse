import type { Metadata } from 'next';
import { Tv } from 'lucide-react';
import { getTvBoardSnapshot, validateTvBoardToken } from '@/modules/tv/queries';
import { TvOrderBoard } from '@/components/tv/TvOrderBoard';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Live Order Board',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function TvOrderBoardPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const device = await validateTvBoardToken(token, { touchLastSeen: true });

  if (!device) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0F0B0A] px-6 text-cream">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#1B1412] p-8 text-center shadow-2xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-chilli/20 text-chilli">
            <Tv className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-wide text-cream">
            TV Display Link Unavailable
          </h1>
          <p className="mt-2 text-sm text-cream/70">
            This TV board link is invalid or has been revoked by an administrator. Generate a new
            display link in Admin &rarr; Kitchen Stations to reconnect this screen.
          </p>
        </div>
      </main>
    );
  }

  const snapshot = await getTvBoardSnapshot(device.storeId, device.name);

  return (
    <TvOrderBoard
      token={token}
      initialHash={snapshot.hash}
      initialData={snapshot.data}
    />
  );
}
