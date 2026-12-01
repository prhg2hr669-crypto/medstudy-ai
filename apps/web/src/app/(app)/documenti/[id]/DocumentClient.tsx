'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Trash2 } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { Badge, Button, Panel, cx } from '@/components/ui';

export function DocumentActions({ id }: { id: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    try {
      await api(`/documents/${id}`, { method: 'DELETE' });
      router.push('/documenti');
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  if (!confirming)
    return (
      <Button variant="ghost" onClick={() => setConfirming(true)}>
        <Trash2 className="size-4" aria-hidden /> Elimina
      </Button>
    );
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-pearl-2">{error ?? 'Elimino documento, pagine e domande collegate?'}</span>
      <Button variant="danger" size="sm" loading={busy} onClick={() => void remove()}>
        Elimina
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
        Annulla
      </Button>
    </div>
  );
}

interface Card {
  front: string;
  back: string;
  answer: string;
  pageNumber: number;
  topicId: string;
  added?: boolean;
}

export function SuggestedCards({ id, cards }: { id: string; cards: Card[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<number>>(() => new Set(cards.flatMap((c, i) => (c.added ? [] : [i]))));
  const [added, setAdded] = useState<Set<number>>(() => new Set(cards.flatMap((c, i) => (c.added ? [i] : []))));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const remaining = cards.length - added.size;

  const add = async (indices: number[] | null) => {
    setBusy(true);
    setMessage(null);
    try {
      const { created } = await api<{ created: number }>(`/documents/${id}/cards`, { body: { indices } });
      const now = indices ?? cards.map((_, i) => i);
      setAdded((a) => new Set([...a, ...now]));
      setSelected(new Set());
      setMessage(created === 0 ? 'Erano già nel tuo mazzo.' : created === 1 ? 'Aggiunta 1 flashcard al ripasso.' : `Aggiunte ${created} flashcard al ripasso.`);
      router.refresh();
    } catch (e) {
      setMessage(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const toggle = (i: number) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  return (
    <Panel
      title="Flashcard proposte"
      eyebrow={cards.length === 1 ? '1 frase definitoria' : `${cards.length} frasi definitorie`}
      actions={remaining > 0 ? <Badge tone="ice">{remaining} da aggiungere</Badge> : cards.length ? <Badge tone="ok">Tutte nel mazzo</Badge> : null}
    >
      {cards.length === 0 ? (
        <p className="text-sm text-pearl-3">Non ho trovato frasi definitorie adatte a diventare flashcard.</p>
      ) : (
        <>
          <ul className="scrollbar-thin flex max-h-[28rem] flex-col gap-2 overflow-y-auto pr-1">
            {cards.map((c, i) => {
              const isAdded = added.has(i);
              return (
                <li key={i}>
                  <label
                    className={cx(
                      'flex cursor-pointer gap-3 rounded-[var(--radius-control)] border px-3 py-2.5 text-sm transition-colors',
                      isAdded ? 'cursor-default border-hairline opacity-60' : selected.has(i) ? 'border-ice/40 bg-ice/5' : 'border-hairline hover:border-hairline-strong',
                    )}
                  >
                    {isAdded ? (
                      <Check className="mt-0.5 size-4 shrink-0 text-ok" aria-label="Già aggiunta" />
                    ) : (
                      <input type="checkbox" checked={selected.has(i)} onChange={() => toggle(i)} className="mt-0.5 size-4 shrink-0 accent-[#58D5E8]" />
                    )}
                    <span className="min-w-0">
                      <span className="block leading-relaxed text-pearl">{c.front}</span>
                      <span className="mt-1 block text-xs text-pearl-3">
                        Risposta: <span className="text-pearl-2">{c.answer}</span> · p. {c.pageNumber}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" disabled={selected.size === 0} loading={busy} onClick={() => void add([...selected])}>
              Aggiungi selezionate ({selected.size})
            </Button>
            {remaining > 0 ? (
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => void add(null)}>
                Aggiungi tutte
              </Button>
            ) : null}
          </div>
          {message ? <p className="mt-2 text-sm text-pearl-2">{message}</p> : null}
        </>
      )}
    </Panel>
  );
}
