'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, Layers, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { Badge, Button, EmptyState, Field, Kbd, Panel, cx, inputClass } from '@/components/ui';

interface QueueCard {
  id: string;
  topicId: string | null;
  front: string;
  back: string;
  origin: string;
  state: number;
  intervals: Record<string, string>;
}
interface Card {
  id: string;
  topicId: string | null;
  front: string;
  back: string;
  origin: string;
  suspended: boolean;
  due: string;
  reps: number;
  lapses: number;
  state: number;
}

const ORIGIN: Record<string, string> = {
  manual: 'Scritta da te',
  quiz_error: 'Da un errore nel quiz',
  document: 'Dal tuo documento',
  curated: 'Curata',
  ai: 'Generata dall’AI',
  professor: 'Dal professore',
};
const RATINGS = [
  { r: 1, label: 'Non ricordavo', tone: 'border-critical/40 hover:bg-critical/10' },
  { r: 2, label: 'Difficile', tone: 'border-warn/40 hover:bg-warn/10' },
  { r: 3, label: 'Ricordavo', tone: 'border-ice/40 hover:bg-ice/10' },
  { r: 4, label: 'Facile', tone: 'border-ok/40 hover:bg-ok/10' },
] as const;

export function Flashcards({ topics }: { topics: { id: string; title: string; area: string }[] }) {
  const [tab, setTab] = useState<'review' | 'cards' | 'new'>('review');
  return (
    <div className="flex flex-col gap-5">
      <div className="flex gap-1 rounded-[var(--radius-card)] border border-hairline p-1 sm:w-fit" role="tablist">
        {(
          [
            ['review', 'Ripasso'],
            ['cards', 'Le mie carte'],
            ['new', 'Nuova carta'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cx('flex-1 rounded-[var(--radius-control)] px-4 py-1.5 text-sm', tab === id ? 'bg-white/10 text-pearl' : 'text-pearl-3 hover:text-pearl-2')}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'review' ? <Review onCreate={() => setTab('new')} /> : tab === 'cards' ? <CardList /> : <NewCard topics={topics} onDone={() => setTab('cards')} />}
    </div>
  );
}

function Review({ onCreate }: { onCreate: () => void }) {
  const [queue, setQueue] = useState<QueueCard[] | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [done, setDone] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const shownAt = useRef(0);

  useEffect(() => {
    let cancelled = false;
    api<{ queue: QueueCard[] }>('/flashcards')
      .then((r) => {
        if (cancelled) return;
        setQueue(r.queue);
        shownAt.current = Date.now();
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const card = queue?.[0];
  const rate = useCallback(
    async (rating: number) => {
      if (!card) return;
      const duration = Date.now() - shownAt.current;
      setQueue((q) => (q ? q.slice(1) : q));
      setRevealed(false);
      setDone((d) => d + 1);
      shownAt.current = Date.now();
      try {
        await api(`/flashcards/${card.id}/review`, { body: { rating, durationMs: duration } });
      } catch (e) {
        setError(errorMessage(e));
      }
    },
    [card],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'TEXTAREA' || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === ' ' && !revealed) {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed && ['1', '2', '3', '4'].includes(e.key)) void rate(Number(e.key));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [revealed, rate]);

  if (error) return <p className="text-sm text-critical">{error}</p>;
  if (!queue) return <div className="h-64 animate-pulse rounded-[var(--radius-panel)] bg-white/[0.03]" />;
  if (!card)
    return (
      <EmptyState icon={<Layers className="size-8" />} title={done ? `Ripasso completato: ${done} carte.` : 'Nessuna carta da ripassare adesso.'} action={<Button onClick={onCreate}><Plus className="size-4" /> Crea una carta</Button>}>
        Le prossime carte torneranno quando la memoria ne avrà bisogno. Gli errori dei quiz, i documenti e il professore ne aggiungono di nuove.
      </EmptyState>
    );

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <div className="flex items-center justify-between text-xs text-pearl-3">
        <span>
          {queue.length} {queue.length === 1 ? 'carta' : 'carte'} nella sessione · {done} ripassate
        </span>
        <Badge>{ORIGIN[card.origin] ?? card.origin}</Badge>
      </div>
      <div className="panel relative flex min-h-[320px] flex-col justify-center p-8 text-center">
        <div className="eyebrow mb-4">{card.state === 0 ? 'Nuova' : 'Ripasso'}</div>
        <p className="font-serif text-2xl leading-snug text-pearl md:text-3xl">{card.front}</p>
        {revealed ? (
          <div className="mt-6 border-t border-hairline pt-6 animate-fade-in">
            <p className="whitespace-pre-line text-[17px] leading-relaxed text-pearl-2">{card.back}</p>
          </div>
        ) : null}
      </div>
      {revealed ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {RATINGS.map(({ r, label, tone }) => (
            <button key={r} type="button" onClick={() => rate(r)} className={cx('flex flex-col items-center gap-0.5 rounded-[var(--radius-card)] border bg-white/[0.02] px-3 py-3 text-sm text-pearl transition-colors', tone)}>
              {label}
              <span className="text-xs text-pearl-3">{card.intervals[String(r)]}</span>
              <span className="hidden sm:block">
                <Kbd>{r}</Kbd>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <Button variant="primary" size="lg" onClick={() => setRevealed(true)}>
          <Eye className="size-4" /> Mostra la risposta <span className="ml-2 hidden sm:inline"><Kbd>Spazio</Kbd></span>
        </Button>
      )}
    </div>
  );
}

function CardList() {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [q, setQ] = useState('');
  const [version, setVersion] = useState(0);
  const load = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    let cancelled = false;
    api<{ cards: Card[] }>('/flashcards?view=all')
      .then((r) => {
        if (!cancelled) setCards(r.cards);
      })
      .catch(() => {
        if (!cancelled) setCards([]);
      });
    return () => {
      cancelled = true;
    };
  }, [version]);
  if (!cards) return <div className="h-64 animate-pulse rounded-[var(--radius-panel)] bg-white/[0.03]" />;
  const shown = cards.filter((c) => !q || `${c.front} ${c.back}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Panel padded={false}>
      <div className="flex items-center gap-3 border-b border-hairline p-4">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Cerca tra ${cards.length} carte`} className={inputClass} aria-label="Cerca nelle carte" />
      </div>
      {shown.length === 0 ? (
        <p className="p-6 text-sm text-pearl-3">Nessuna carta.</p>
      ) : (
        <ul className="divide-y divide-[var(--color-hairline)]">
          {shown.map((c) => (
            <li key={c.id} className={cx('flex items-start gap-4 p-4', c.suspended && 'opacity-50')}>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-pearl">{c.front}</p>
                <p className="mt-1 line-clamp-2 text-sm text-pearl-3">{c.back}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge>{ORIGIN[c.origin] ?? c.origin}</Badge>
                  {c.suspended ? <Badge tone="warn">Sospesa</Badge> : null}
                  {c.reps ? <Badge>{c.reps} ripassi</Badge> : <Badge tone="ice">Nuova</Badge>}
                </div>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  title={c.suspended ? 'Riattiva' : 'Sospendi'}
                  aria-label={c.suspended ? 'Riattiva' : 'Sospendi'}
                  className="rounded p-2 text-pearl-3 hover:bg-white/5 hover:text-pearl"
                  onClick={async () => {
                    await api(`/flashcards/${c.id}`, { method: 'PATCH', body: { suspended: !c.suspended } });
                    void load();
                  }}
                >
                  {c.suspended ? <Play className="size-4" /> : <Pause className="size-4" />}
                </button>
                <button
                  type="button"
                  title="Elimina"
                  aria-label="Elimina"
                  className="rounded p-2 text-pearl-3 hover:bg-critical/10 hover:text-critical"
                  onClick={async () => {
                    await api(`/flashcards/${c.id}`, { method: 'DELETE' });
                    void load();
                  }}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function NewCard({ topics, onDone }: { topics: { id: string; title: string; area: string }[]; onDone: () => void }) {
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [topicId, setTopicId] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const areas = [...new Set(topics.map((t) => t.area))];
  return (
    <Panel className="max-w-2xl">
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMsg(null);
          try {
            await api('/flashcards', { body: { cards: [{ front, back, topicId: topicId || null }] } });
            setFront('');
            setBack('');
            onDone();
          } catch (err) {
            setMsg(errorMessage(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Fronte (domanda)">
          <textarea value={front} onChange={(e) => setFront(e.target.value)} rows={2} required minLength={3} maxLength={600} className={inputClass} />
        </Field>
        <Field label="Retro (risposta)">
          <textarea value={back} onChange={(e) => setBack(e.target.value)} rows={4} required maxLength={1200} className={inputClass} />
        </Field>
        <Field label="Argomento" hint="Collega la carta a un argomento: i ripassi aggiornano il suo stato.">
          <select value={topicId} onChange={(e) => setTopicId(e.target.value)} className={inputClass}>
            <option value="">Nessuno</option>
            {areas.map((a) => (
              <optgroup key={a} label={a}>
                {topics
                  .filter((t) => t.area === a)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </Field>
        {msg ? <p className="text-sm text-critical">{msg}</p> : null}
        <div>
          <Button type="submit" variant="primary" loading={busy}>
            <Plus className="size-4" /> Aggiungi la carta
          </Button>
        </div>
      </form>
    </Panel>
  );
}
