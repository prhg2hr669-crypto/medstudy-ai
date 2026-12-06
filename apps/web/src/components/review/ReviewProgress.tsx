import { BadgeCheck, CircleDashed, PenLine, RefreshCw } from 'lucide-react';
import { STATE_LABELS, type ReviewKind, type ReviewState } from '@/lib/review';
import { cx } from '@/components/ui';

/** Review states as status colours, always with an icon and a label beside them. */
export const STATE_STYLE: Record<ReviewState, { bar: string; text: string; icon: typeof BadgeCheck }> = {
  approved: { bar: 'bg-ok', text: 'text-ok', icon: BadgeCheck },
  changes_requested: { bar: 'bg-critical', text: 'text-critical', icon: PenLine },
  stale: { bar: 'bg-warn', text: 'text-warn', icon: RefreshCw },
  unreviewed: { bar: 'bg-white/15', text: 'text-pearl-3', icon: CircleDashed },
};

const BAR_ORDER: ReviewState[] = ['approved', 'changes_requested', 'stale', 'unreviewed'];

export function StateLegend({ counts }: { counts: Record<ReviewState, number> }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-pearl-2">
      {BAR_ORDER.map((st) => {
        const Icon = STATE_STYLE[st].icon;
        return (
          <li key={st} className="flex items-center gap-1.5">
            <span className={cx('size-2 rounded-full', STATE_STYLE[st].bar)} aria-hidden />
            <Icon className={cx('size-3.5', STATE_STYLE[st].text)} aria-hidden />
            {STATE_LABELS[st]} <span className="tabular text-pearl">{counts[st]}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** One thin segmented bar: approved, changes requested, changed since review, never reviewed. */
export function StateBar({
  counts,
  total,
  label,
}: {
  counts: Record<ReviewState, number>;
  total: number;
  label: string;
}) {
  return (
    <div
      className="flex h-2 w-full gap-[2px] overflow-hidden rounded-full"
      role="img"
      aria-label={`${label}: ${BAR_ORDER.map((st) => `${STATE_LABELS[st]} ${counts[st]}`).join(', ')}`}
    >
      {total === 0 ? <span className="h-full flex-1 rounded-full bg-white/10" /> : null}
      {BAR_ORDER.filter((st) => counts[st] > 0).map((st) => (
        <span
          key={st}
          className={cx('h-full min-w-[4px] first:rounded-l-full last:rounded-r-full', STATE_STYLE[st].bar)}
          style={{ flexGrow: counts[st], flexBasis: 0 }}
          title={`${label} · ${STATE_LABELS[st]}: ${counts[st]}`}
        />
      ))}
    </div>
  );
}

export function ReviewProgress({
  byKind,
}: {
  byKind: ({ kind: ReviewKind; label: string; total: number } & Record<ReviewState, number>)[];
}) {
  return (
    <ul className="flex flex-col gap-3.5">
      {byKind.map((k) => (
        <li key={k.kind} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="truncate text-sm text-pearl-2">{k.label}</span>
            <span className="shrink-0 text-xs text-pearl-3">
              <span className="tabular text-pearl">{k.approved}</span> di <span className="tabular">{k.total}</span>{' '}
              approvati
            </span>
          </div>
          <StateBar counts={k} total={k.total} label={k.label} />
        </li>
      ))}
    </ul>
  );
}
