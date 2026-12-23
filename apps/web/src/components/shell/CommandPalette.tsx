'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { BookOpen, CornerDownLeft, Search, Sparkles } from 'lucide-react';
import { ALL_NAV } from '@/lib/nav';
import { Kbd, cx } from '@/components/ui';
import { Modal } from './Modal';

interface Entry {
  id: string;
  label: string;
  hint: string;
  href: string;
  kind: 'nav' | 'topic' | 'ask';
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');

/** ⌘K / Ctrl+K: jump to any environment or topic, or ask the professor. */
export function CommandPalette({ topics }: { topics: { id: string; title: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('medstudy:palette', onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('medstudy:palette', onOpen);
    };
  }, []);

  const entries = useMemo<Entry[]>(() => {
    const nq = norm(q.trim());
    const nav: Entry[] = ALL_NAV.map((n) => ({ id: n.href, label: n.label, hint: n.hint, href: n.href, kind: 'nav' }));
    const tps: Entry[] = topics.map((t) => ({ id: t.id, label: t.title, hint: 'Argomento', href: `/argomenti/${t.id}`, kind: 'topic' }));
    const all = [...nav, ...tps].filter((e) => !nq || norm(e.label).includes(nq) || norm(e.hint).includes(nq));
    const ask: Entry[] = q.trim().length > 2 ? [{ id: 'ask', label: `Chiedi al Professore: “${q.trim()}”`, hint: 'Risposta con fonti', href: `/professore?q=${encodeURIComponent(q.trim())}`, kind: 'ask' }] : [];
    return [...all.slice(0, 9), ...ask];
  }, [q, topics]);

  if (!open) return null;
  const go = (e: Entry | undefined) => {
    if (!e) return;
    setOpen(false);
    setQ('');
    router.push(e.href);
  };
  return (
    <Modal label="Cerca" onClose={() => setOpen(false)} className="glass mx-auto mt-[12vh] w-[min(36rem,calc(100vw-2rem))] overflow-hidden">
      <div className="flex items-center gap-3 border-b border-hairline px-4">
        <Search className="size-4 text-pearl-3" aria-hidden />
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setCursor(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setCursor((c) => Math.min(entries.length - 1, c + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setCursor((c) => Math.max(0, c - 1));
            } else if (e.key === 'Enter') go(entries[cursor]);
          }}
          placeholder="Cerca un ambiente o un argomento, oppure fai una domanda…"
          className="h-14 flex-1 bg-transparent text-[15px] text-pearl outline-none placeholder:text-pearl-3"
          aria-label="Cerca"
        />
        <Kbd>Esc</Kbd>
      </div>
      <ul className="scrollbar-thin max-h-[50vh] overflow-y-auto p-2" role="listbox">
        {entries.length === 0 ? <li className="px-3 py-6 text-center text-sm text-pearl-3">Nessun risultato.</li> : null}
        {entries.map((e, i) => (
          <li key={`${e.kind}:${e.id}`} role="option" aria-selected={i === cursor}>
            <button
              type="button"
              onMouseEnter={() => setCursor(i)}
              onClick={() => go(e)}
              className={cx('flex w-full items-center gap-3 rounded-[var(--radius-control)] px-3 py-2.5 text-left text-sm', i === cursor ? 'bg-white/[0.07] text-pearl' : 'text-pearl-2')}
            >
              {e.kind === 'ask' ? <Sparkles className="size-4 text-violet" /> : e.kind === 'topic' ? <BookOpen className="size-4 text-pearl-3" /> : <span className="size-1.5 rounded-full bg-ice" />}
              <span className="flex-1 truncate">{e.label}</span>
              <span className="text-xs text-pearl-3">{e.hint}</span>
              {i === cursor ? <CornerDownLeft className="size-3.5 text-pearl-3" /> : null}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

export function PaletteButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event('medstudy:palette'))}
      aria-label="Cerca o chiedi"
      aria-haspopup="dialog"
      className="flex h-9 items-center gap-2 rounded-[var(--radius-control)] border border-hairline bg-white/[0.03] px-3 text-sm text-pearl-3 transition-colors hover:border-hairline-strong hover:text-pearl-2"
    >
      <Search className="size-4" aria-hidden />
      <span className="hidden sm:inline">Cerca o chiedi…</span>
      <span className="hidden items-center gap-0.5 md:flex">
        <Kbd>Ctrl</Kbd>
        <Kbd>K</Kbd>
      </span>
    </button>
  );
}
