'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { KIND_LABELS, REVIEW_KINDS, STATE_LABELS, type ReviewKind, type ReviewState } from '@/lib/review';
import { formatDate } from '@/lib/format';
import { Button, cx, inputClass } from '@/components/ui';
import { STATE_STYLE } from '@/components/review/ReviewProgress';
import type { ReviewRow } from '@/server/review';

export interface QueueFilter {
  state: 'todo' | 'all' | ReviewState;
  kind: 'all' | ReviewKind;
  q: string;
}

const CHIPS: { id: QueueFilter['state']; label: string }[] = [
  { id: 'todo', label: 'Da fare' },
  { id: 'stale', label: STATE_LABELS.stale },
  { id: 'unreviewed', label: STATE_LABELS.unreviewed },
  { id: 'changes_requested', label: STATE_LABELS.changes_requested },
  { id: 'approved', label: STATE_LABELS.approved },
  { id: 'all', label: 'Tutti' },
];

const PAGE = 60;
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');

function matches(r: ReviewRow, f: QueueFilter): boolean {
  if (f.kind !== 'all' && r.kind !== f.kind) return false;
  if (f.state === 'todo' && r.state !== 'stale' && r.state !== 'unreviewed') return false;
  if (f.state !== 'todo' && f.state !== 'all' && r.state !== f.state) return false;
  if (!f.q.trim()) return true;
  const q = norm(f.q.trim());
  return norm(`${r.title} ${r.topic ?? ''} ${r.id}`).includes(q);
}

/** Keeps the filter in the address so the queue survives a visit to an item and back. */
function syncUrl(f: QueueFilter) {
  const p = new URLSearchParams();
  if (f.state !== 'todo') p.set('stato', f.state === 'all' ? 'tutti' : f.state);
  if (f.kind !== 'all') p.set('tipo', f.kind);
  if (f.q.trim()) p.set('q', f.q.trim());
  const qs = p.toString();
  window.history.replaceState(null, '', qs ? `/revisione?${qs}` : '/revisione');
}

export function ReviewQueue({ rows, initial }: { rows: ReviewRow[]; initial: QueueFilter }) {
  const [filter, setFilter] = useState<QueueFilter>(initial);
  const [shown, setShown] = useState(PAGE);
  const update = (patch: Partial<QueueFilter>) => {
    const next = { ...filter, ...patch };
    setFilter(next);
    setShown(PAGE);
    syncUrl(next);
  };

  const list = useMemo(() => {
    const hits = rows.filter((r) => matches(r, filter));
    // "Da fare" follows the reviewer's order: changed since review first, then never reviewed.
    return filter.state === 'todo'
      ? [...hits.filter((r) => r.state === 'stale'), ...hits.filter((r) => r.state === 'unreviewed')]
      : hits;
  }, [rows, filter]);
  const count = (id: QueueFilter['state']) => rows.filter((r) => matches(r, { ...filter, state: id, q: '' })).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Stato">
        {CHIPS.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={filter.state === c.id}
            onClick={() => update({ state: c.id })}
            className={cx(
              'rounded-full border px-3 py-1 text-xs transition-colors',
              filter.state === c.id
                ? 'border-ice/50 bg-ice/10 text-pearl'
                : 'border-hairline text-pearl-3 hover:border-hairline-strong hover:text-pearl-2',
            )}
          >
            {c.label} <span className="tabular text-pearl-3">{count(c.id)}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Cerca nei contenuti</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-pearl-3"
            aria-hidden
          />
          <input
            type="search"
            value={filter.q}
            onChange={(e) => update({ q: e.target.value })}
            placeholder="Cerca per titolo, argomento o codice"
            className={cx(inputClass, 'pl-9')}
          />
        </label>
        <label className="sm:w-56">
          <span className="sr-only">Tipo di contenuto</span>
          <select
            value={filter.kind}
            onChange={(e) => update({ kind: e.target.value as QueueFilter['kind'] })}
            className={inputClass}
          >
            <option value="all">Tutti i tipi</option>
            {REVIEW_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k].many}
              </option>
            ))}
          </select>
        </label>
      </div>

      {list.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border border-dashed border-hairline-strong px-4 py-8 text-center text-sm text-pearl-3">
          {filter.state === 'todo' && !filter.q
            ? 'Niente da rivedere qui: la coda è vuota.'
            : 'Nessun contenuto corrisponde ai filtri.'}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline" aria-label="Contenuti">
          {list.slice(0, shown).map((r) => {
            const st = STATE_STYLE[r.state];
            const Icon = st.icon;
            return (
              <li key={`${r.kind}:${r.id}`}>
                <Link
                  href={`/revisione/${r.kind}/${encodeURIComponent(r.id)}`}
                  className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[150px_minmax(0,1fr)_190px_auto]"
                >
                  <span className="order-2 col-span-2 text-xs text-pearl-3 sm:order-none sm:col-span-1">
                    {KIND_LABELS[r.kind].one}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-pearl group-hover:text-ice">{r.title}</span>
                    {r.topic && r.topic !== r.title ? (
                      <span className="block truncate text-xs text-pearl-3">{r.topic}</span>
                    ) : null}
                  </span>
                  <span className={cx('hidden items-center gap-1.5 text-xs sm:flex', st.text)}>
                    <Icon className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate">
                      {STATE_LABELS[r.state]}
                      {r.lastAt ? (
                        <span className="text-pearl-3">
                          {' '}
                          · {formatDate(r.lastAt, { day: 'numeric', month: 'short' })}
                        </span>
                      ) : null}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <Icon className={cx('size-4 sm:hidden', st.text)} aria-label={STATE_LABELS[r.state]} />
                    <ChevronRight className="size-4 text-pearl-3 group-hover:text-ice" aria-hidden />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {list.length > shown ? (
        <Button variant="ghost" onClick={() => setShown((n) => n + PAGE)} className="self-center">
          Mostra altri {Math.min(PAGE, list.length - shown)} di {list.length - shown}
        </Button>
      ) : null}
    </div>
  );
}
