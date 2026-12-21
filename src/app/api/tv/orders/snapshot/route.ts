import { NextRequest, NextResponse } from 'next/server';
import { getTvBoardSnapshot, validateTvBoardToken } from '@/modules/tv/queries';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  'X-Robots-Tag': 'noindex, nofollow',
};

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token')?.trim();
  if (!token) {
    return NextResponse.json(
      { ok: false, error: 'Missing TV display token' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const device = await validateTvBoardToken(token, { touchLastSeen: true });
  if (!device) {
    return NextResponse.json(
      { ok: false, error: 'Invalid or revoked TV display token' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const snapshot = await getTvBoardSnapshot(device.storeId, device.name);

  return NextResponse.json(
    {
      ok: true,
      hash: snapshot.hash,
      data: snapshot.data,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
