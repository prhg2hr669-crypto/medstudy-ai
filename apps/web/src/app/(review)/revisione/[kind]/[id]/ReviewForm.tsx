'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, BadgeCheck, PenLine } from 'lucide-react';
import type { ChecklistItem, Decision, ReviewKind } from '@/lib/review';
import { api, errorMessage } from '@/lib/api';
import { Button, Panel, cx, inputClass } from '@/components/ui';

const MIN_NOTES = 10;

/**
 * The reviewer's signature on one version. Approving needs every check
 * ticked; requesting changes needs a note that says what to change. The
 * version hash goes with the decision, so a file edited meanwhile is refused.
 */
export function ReviewForm({
  kind,
  id,
  hash,
  checklist,
  approvedNow,
  next,
}: {
  kind: ReviewKind;
  id: string;
  hash: string;
  checklist: ChecklistItem[];
  approvedNow: boolean;
  next: { href: string; title: string } | null;
}) {
  const router = useRouter();
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState<Decision | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Decision | null>(null);
  const ticked = checklist.filter((c) => checks[c.id]).length;
  const allTicked = ticked === checklist.length;
  const notesOk = notes.trim().length >= MIN_NOTES;

  const submit = async (decision: Decision) => {
    setBusy(decision);
    setError(null);
    try {
      await api(`/review/${kind}/${encodeURIComponent(id)}`, {
        body: { hash, decision, checklist: checks, notes: notes.trim() || null },
      });
      setDone(decision);
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  if (done)
    return (
      <Panel className={done === 'approved' ? 'border-ok/30' : 'border-warn/30'}>
        <div
          className={cx('flex items-center gap-2 text-sm font-medium', done === 'approved' ? 'text-ok' : 'text-warn')}
          role="status"
        >
          {done === 'approved' ? (
            <BadgeCheck className="size-5" aria-hidden />
          ) : (
            <PenLine className="size-5" aria-hidden />
          )}
          {done === 'approved' ? 'Approvato con la tua firma' : 'Modifiche richieste'}
        </div>
        <p className="mt-2 text-sm leading-relaxed text-pearl-2">
          {done === 'approved'
            ? `La versione ${hash.slice(0, 8)} è firmata a tuo nome: gli studenti ora vedono «Rivisto da un medico».`
            : 'La tua nota è nello storico e nell’elenco esportato per il team contenuti. Gli studenti vedono che il contenuto è in correzione.'}
        </p>
        <div className="mt-4 flex flex-col gap-2">
          {next ? (
            <Link
              href={next.href}
              className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] bg-ice px-4 py-2.5 text-sm font-medium text-canvas hover:bg-[#7fe2f0]"
            >
              <span className="min-w-0 truncate">Prossimo: {next.title}</span>
              <ArrowRight className="size-4 shrink-0" aria-hidden />
            </Link>
          ) : (
            <p className="text-sm text-pearl-3">Non c’è altro in coda.</p>
          )}
          <Link href="/revisione" className="text-center text-sm text-pearl-3 hover:text-pearl">
            Torna alla coda
          </Link>
        </div>
      </Panel>
    );

  return (
    <Panel title="La tua decisione" eyebrow={`Versione ${hash.slice(0, 8)}`}>
      {approvedNow ? (
        <p className="mb-4 rounded-[var(--radius-card)] border border-ok/25 bg-ok/5 px-3 py-2 text-xs leading-relaxed text-pearl-2">
          Questa versione è già approvata. Una nuova decisione la sostituisce e resta nello storico insieme alla
          precedente.
        </p>
      ) : null}
      <fieldset>
        <legend className="mb-2 flex w-full items-center justify-between text-sm font-medium text-pearl-2">
          Verifiche <span className="tabular text-xs font-normal text-pearl-3">{`${ticked}/${checklist.length}`}</span>
        </legend>
        <ul className="flex flex-col gap-2">
          {checklist.map((c) => (
            <li key={c.id}>
              <label className="flex cursor-pointer gap-3 rounded-[var(--radius-control)] px-2 py-1.5 text-sm leading-relaxed text-pearl-2 hover:bg-white/[0.03]">
                <input
                  type="checkbox"
                  className="mt-1 size-4 shrink-0 accent-[var(--color-ok)]"
                  checked={!!checks[c.id]}
                  onChange={(e) => setChecks((m) => ({ ...m, [c.id]: e.target.checked }))}
                />
                <span>{c.label}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <label className="mt-4 flex flex-col gap-1.5">
        <span className="text-sm font-medium text-pearl-2">Note per il team contenuti</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={5}
          maxLength={4000}
          placeholder="Cosa va corretto, con il campo e la fonte giusta. Obbligatorie per chiedere modifiche, facoltative per approvare."
          className={cx(inputClass, 'resize-y leading-relaxed')}
        />
      </label>
      {error ? (
        <p className="mt-3 text-sm text-critical" role="alert">
          {error}
        </p>
      ) : null}
      <div className="mt-4 flex flex-col gap-2">
        <Button
          variant="primary"
          disabled={!allTicked || busy !== null}
          loading={busy === 'approved'}
          onClick={() => submit('approved')}
        >
          <BadgeCheck className="size-4" aria-hidden /> Approva questa versione
        </Button>
        <Button
          variant="secondary"
          disabled={!notesOk || busy !== null}
          loading={busy === 'changes_requested'}
          onClick={() => submit('changes_requested')}
        >
          <PenLine className="size-4" aria-hidden /> Richiedi modifiche
        </Button>
        <p className="text-xs leading-relaxed text-pearl-3">
          {allTicked
            ? 'La firma riporta il tuo nome, la data e la versione esatta.'
            : 'Per approvare spunta tutte le verifiche.'}{' '}
          {notesOk ? '' : `Per chiedere modifiche scrivi almeno ${MIN_NOTES} caratteri di note.`}
        </p>
      </div>
    </Panel>
  );
}
