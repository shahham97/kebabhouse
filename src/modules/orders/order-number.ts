import type { Tx } from '@/lib/db';
import { getStoreDateKey } from '@/lib/time';

/**
 * Formats a unique 6-digit numeric order number from a store-local YYYYMMDD dateKey
 * and a 1-based daily sequence number:
 *
 *   Y (1 digit: last digit of year, e.g. 6 for 2026)
 * + DDD (3 digits: 001..366 day of year, uniquely encoding month + day)
 * + SS (2 digits: 01..99 daily order number starting from 1)
 *
 * Example: 2026-12-24, order #1 -> "635801"
 *          2026-12-24, order #2 -> "635802"
 *
 * Every calendar date across a 10-year window has a distinct 4-digit YDDD prefix,
 * so daily counters never collide across days. If a store exceeds 99 orders in a
 * single day, the sequence naturally extends (e.g. "6358100") without ever colliding.
 */
export function formatOrderNumberFromDateKey(dateKey: string, seq: number): string {
  if (!/^\d{8}$/.test(dateKey)) {
    throw new Error(`Invalid store dateKey for order number: ${dateKey}`);
  }
  const safeSeq = Math.max(1, Math.floor(seq));
  const year = Number(dateKey.slice(0, 4));
  const month = Number(dateKey.slice(4, 6));
  const day = Number(dateKey.slice(6, 8));

  const utcDate = Date.UTC(year, month - 1, day);
  const utcYearStart = Date.UTC(year, 0, 1);
  const dayOfYear = Math.floor((utcDate - utcYearStart) / 86_400_000) + 1;

  const yearDigit = String(year % 10);
  const ddd = String(dayOfYear).padStart(3, '0');
  const ss = String(safeSeq).padStart(2, '0');
  return `${yearDigit}${ddd}${ss}`;
}

/**
 * Atomically allocates the next guaranteed-unique order number for a store in its
 * configured timezone. Used by both direct (Web/Till/Admin) and external
 * (Uber Eats/DoorDash) order ingestion so no two orders can ever share a number.
 */
export async function nextOrderNumber(
  tx: Tx,
  storeId: string,
  tz: string,
  now: Date = new Date()
): Promise<string> {
  const dateKey = getStoreDateKey(now, tz);

  for (let attempt = 0; attempt < 25; attempt++) {
    const counter = await tx.orderCounter.upsert({
      where: { storeId_dateKey: { storeId, dateKey } },
      update: { seq: { increment: 1 } },
      create: { storeId, dateKey, seq: 1 },
    });

    const candidate = formatOrderNumberFromDateKey(dateKey, counter.seq);
    const collision = await tx.order.findFirst({
      where: { storeId, number: candidate },
      select: { id: true },
    });
    if (!collision) {
      return candidate;
    }
  }

  throw new Error('Unable to allocate a unique order number after multiple attempts');
}
