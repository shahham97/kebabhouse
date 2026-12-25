'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Clock, Save } from 'lucide-react';
import { updateOpeningHoursAction } from '@/modules/admin/actions';
import { cn } from '@/lib/utils';

export interface OpeningHourDraft {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

const DAY_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

function buildInitialRows(initialHours: OpeningHourDraft[]): OpeningHourDraft[] {
  const byDay = new Map(initialHours.map((h) => [h.dayOfWeek, h]));
  return [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => {
    const existing = byDay.get(dayOfWeek);
    return {
      dayOfWeek,
      openTime: existing?.openTime || '11:00',
      closeTime: existing?.closeTime || '23:00',
      isClosed: Boolean(existing?.isClosed),
    };
  });
}

export function OpeningHoursEditor({
  initialHours,
  timezone,
}: {
  initialHours: OpeningHourDraft[];
  timezone: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [rows, setRows] = useState<OpeningHourDraft[]>(() => buildInitialRows(initialHours));
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  function updateRow(dayOfWeek: number, patch: Partial<OpeningHourDraft>) {
    setRows((prev) =>
      prev.map((row) => (row.dayOfWeek === dayOfWeek ? { ...row, ...patch } : row))
    );
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await updateOpeningHoursAction({ hours: rows });
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error.message });
        return;
      }
      setRows(buildInitialRows(res.data.openingHours));
      setFeedback({
        type: 'ok',
        text: 'Opening hours saved and updated across the storefront, footer, and contact page.',
      });
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={handleSave}
      data-testid="opening-hours-editor"
      className="rounded-2xl border border-border-warm bg-white p-5 sm:p-6 shadow-xs space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-ember" />
            <h2 className="font-display text-lg font-bold text-char">Opening Hours</h2>
          </div>
          <p className="mt-0.5 text-xs text-smoke">
            Edit daily trading hours ({timezone}). Late-night closing times after midnight (e.g.
            02:00) automatically apply to the next day.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={cn(
            'flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold',
            feedback.type === 'ok'
              ? 'border-herb/30 bg-herb/10 text-herb'
              : 'border-chilli/30 bg-chilli/10 text-chilli'
          )}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="space-y-2.5">
        {rows.map((row) => {
          const isOvernight = !row.isClosed && row.closeTime < row.openTime;
          return (
            <div
              key={row.dayOfWeek}
              data-testid={`hours-row-${row.dayOfWeek}`}
              className={cn(
                'grid grid-cols-1 gap-3 rounded-xl border px-3.5 py-3 sm:grid-cols-12 sm:items-center',
                row.isClosed
                  ? 'border-border-warm/60 bg-cream/40 opacity-85'
                  : 'border-border-warm bg-cream/70'
              )}
            >
              <div className="sm:col-span-3 flex items-center justify-between sm:justify-start gap-2">
                <span className="text-sm font-bold text-char">
                  {DAY_LABELS[row.dayOfWeek] ?? `Day ${row.dayOfWeek}`}
                </span>
                {isOvernight && (
                  <span className="rounded-full bg-saffron/30 px-2 py-0.5 font-mono text-[10px] font-bold text-char">
                    Next day
                  </span>
                )}
              </div>

              <div className="sm:col-span-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-char cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid={`hours-closed-${row.dayOfWeek}`}
                    checked={row.isClosed}
                    onChange={(e) => updateRow(row.dayOfWeek, { isClosed: e.target.checked })}
                    className="h-4 w-4 accent-chilli"
                  />
                  <span>{row.isClosed ? 'Closed' : 'Open'}</span>
                </label>
              </div>

              <div className="sm:col-span-6 grid grid-cols-2 gap-2.5 items-center">
                <div>
                  <label
                    htmlFor={`hours-open-${row.dayOfWeek}`}
                    className="block text-[10px] font-bold uppercase tracking-wider text-smoke sm:sr-only"
                  >
                    Open
                  </label>
                  <input
                    id={`hours-open-${row.dayOfWeek}`}
                    data-testid={`hours-open-${row.dayOfWeek}`}
                    type="time"
                    required={!row.isClosed}
                    disabled={row.isClosed}
                    value={row.openTime}
                    onChange={(e) => updateRow(row.dayOfWeek, { openTime: e.target.value })}
                    className="w-full rounded-lg border border-border-warm bg-white px-2.5 py-1.5 font-mono text-xs text-char disabled:opacity-50 focus:border-ember focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`hours-close-${row.dayOfWeek}`}
                    className="block text-[10px] font-bold uppercase tracking-wider text-smoke sm:sr-only"
                  >
                    Close
                  </label>
                  <input
                    id={`hours-close-${row.dayOfWeek}`}
                    data-testid={`hours-close-${row.dayOfWeek}`}
                    type="time"
                    required={!row.isClosed}
                    disabled={row.isClosed}
                    value={row.closeTime}
                    onChange={(e) => updateRow(row.dayOfWeek, { closeTime: e.target.value })}
                    className="w-full rounded-lg border border-border-warm bg-white px-2.5 py-1.5 font-mono text-xs text-char disabled:opacity-50 focus:border-ember focus:outline-none"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex justify-end border-t border-border-warm pt-4">
        <button
          type="submit"
          data-testid="save-opening-hours-btn"
          disabled={isPending}
          className="inline-flex items-center gap-2 rounded-xl bg-ember px-5 py-2.5 text-sm font-bold text-cream hover:bg-ember-dark disabled:opacity-60 cursor-pointer"
        >
          <Save className="h-4 w-4" />
          {isPending ? 'Saving…' : 'Save Opening Hours'}
        </button>
      </div>
    </form>
  );
}
