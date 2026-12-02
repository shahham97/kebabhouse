'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Banknote, Check, Loader2 } from 'lucide-react';
import { recordTillPaymentAction } from '@/modules/till/actions';
import { formatAUD } from '@/lib/money';

export function MarkCashCollectedButton({
  orderId,
  orderNumber,
  balanceDueCents,
}: {
  orderId: string;
  orderNumber: string;
  balanceDueCents: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleCollect() {
    setError(null);
    startTransition(async () => {
      const res = await recordTillPaymentAction({
        orderId,
        method: 'CASH',
        amountCents: balanceDueCents,
        tenderedCents: balanceDueCents,
        reference: `Cash collected (${orderNumber})`,
        idempotencyKey: `cash_collect_${orderId}_${balanceDueCents}`,
      });
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      setDone(true);
      router.refresh();
    });
  }

  if (done) {
    return (
      <span className="mt-1 inline-flex items-center gap-1 rounded-lg bg-herb/15 px-2 py-1 text-[11px] font-bold text-herb">
        <Check className="h-3 w-3" /> Cash Collected
      </span>
    );
  }

  return (
    <div className="mt-1.5 space-y-1">
      <button
        type="button"
        disabled={isPending}
        onClick={handleCollect}
        className="inline-flex items-center gap-1 rounded-lg bg-herb px-2.5 py-1 text-[11px] font-extrabold text-cream shadow-xs hover:brightness-110 disabled:opacity-50 cursor-pointer"
      >
        {isPending ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <Banknote className="h-3 w-3" />
        )}
        Mark Cash Collected ({formatAUD(balanceDueCents)})
      </button>
      {error && <p className="text-[10px] font-semibold text-chilli">{error}</p>}
    </div>
  );
}
