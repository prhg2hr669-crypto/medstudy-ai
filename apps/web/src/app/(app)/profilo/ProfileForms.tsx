'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, errorMessage } from '@/lib/api';
import { Badge, Button, Field, Panel, cx, inputClass } from '@/components/ui';

interface Opt {
  id: string;
  label: string;
}

export function ProfileForm({
  universities,
  programs,
  strategies,
  initial,
}: {
  universities: Opt[];
  programs: Opt[];
  strategies: (Opt & { description: string })[];
  initial: {
    universityId: string;
    universityName: string;
    degreeProgramId: string;
    academicYear: number;
    teachingStrategy: string;
    dailyMinutes: number;
  };
}) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) => setV((x) => ({ ...x, [k]: value }));

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await api('/profile', {
        method: 'PATCH',
        body: {
          universityId: v.universityId && v.universityId !== 'other' ? v.universityId : null,
          universityName: v.universityId === 'other' ? v.universityName.trim() || null : null,
          degreeProgramId: v.degreeProgramId || null,
          academicYear: v.academicYear,
          teachingStrategy: v.teachingStrategy,
          dailyMinutes: v.dailyMinutes,
        },
      });
      setMessage(v.dailyMinutes !== initial.dailyMinutes ? 'Salvato. Ho ricalcolato il piano sul nuovo tempo giornaliero.' : 'Salvato.');
      router.refresh();
    } catch (e) {
      setMessage(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Percorso e preferenze">
      <form
        className="flex flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Ateneo">
            <select value={v.universityId} onChange={(e) => set('universityId', e.target.value)} className={inputClass}>
              <option value="">Non indicato</option>
              {universities.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
              <option value="other">Altro ateneo</option>
            </select>
          </Field>
          {v.universityId === 'other' ? (
            <Field label="Nome dell’ateneo">
              <input value={v.universityName} onChange={(e) => set('universityName', e.target.value)} maxLength={160} className={inputClass} />
            </Field>
          ) : (
            <Field label="Corso di laurea">
              <select value={v.degreeProgramId} onChange={(e) => set('degreeProgramId', e.target.value)} className={inputClass}>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Anno di corso">
            <select value={v.academicYear} onChange={(e) => set('academicYear', Number(e.target.value))} className={inputClass}>
              {[1, 2, 3, 4, 5, 6].map((y) => (
                <option key={y} value={y}>
                  {y}° anno
                </option>
              ))}
            </select>
          </Field>
          <Field label={`Tempo di studio al giorno: ${v.dailyMinutes} minuti`} hint="Il piano si ricalcola quando lo cambi.">
            <input
              type="range"
              min={15}
              max={300}
              step={15}
              value={v.dailyMinutes}
              onChange={(e) => set('dailyMinutes', Number(e.target.value))}
              className="mt-2 accent-[#58d5e8]"
            />
          </Field>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-pearl-2">Come preferisci che ti spieghi il Professore</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {strategies.map((s) => (
              <label
                key={s.id}
                className={cx(
                  'flex cursor-pointer flex-col gap-1 rounded-[var(--radius-card)] border px-4 py-3 transition-colors',
                  v.teachingStrategy === s.id ? 'border-violet/50 bg-violet/5' : 'border-hairline hover:border-hairline-strong',
                )}
              >
                <span className="flex items-center gap-2">
                  <input type="radio" name="strategy" value={s.id} checked={v.teachingStrategy === s.id} onChange={() => set('teachingStrategy', s.id)} className="accent-[#9d8cff]" />
                  <span className="text-sm font-medium text-pearl">{s.label}</span>
                </span>
                <span className="text-xs leading-relaxed text-pearl-3">{s.description}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex items-center gap-3">
          <Button type="submit" variant="primary" loading={busy} disabled={!dirty}>
            Salva
          </Button>
          {message ? (
            <span role="status" className="text-sm text-pearl-2">
              {message}
            </span>
          ) : null}
        </div>
      </form>
    </Panel>
  );
}

export function AiConsent({ initial, paidAvailable }: { initial: boolean; paidAvailable: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toggle = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/profile/consent', { body: { aiProcessing: !on } });
      setOn(!on);
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel title="Privacy e intelligenza artificiale" eyebrow="Consenso">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="max-w-xl text-sm leading-relaxed text-pearl-2">
          <p>
            Il Professore offline risponde dalle schede curate e dai tuoi documenti, sul server di MedStudy: i tuoi testi non escono mai. Il Professore AI
            avanzato usa invece un modello linguistico esterno: le tue domande, il contesto dello studio e gli estratti pertinenti dei tuoi documenti vengono
            inviati al fornitore per generare la risposta.
          </p>
          <p className="mt-2">Senza il tuo consenso il Professore resta offline. Puoi revocarlo quando vuoi, con effetto immediato.</p>
          <p className="mt-2 text-xs text-pearl-3">
            {paidAvailable
              ? 'Il Professore AI avanzato è disponibile su questa installazione.'
              : 'Il Professore AI avanzato non è ancora attivo su questa installazione: il consenso verrà usato solo quando lo sarà.'}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-start gap-2 md:items-end">
          <Badge tone={on ? 'violet' : 'neutral'}>{on ? 'Consenso dato' : 'Consenso non dato'}</Badge>
          <Button variant={on ? 'secondary' : 'ai'} size="sm" loading={busy} onClick={() => void toggle()}>
            {on ? 'Revoca il consenso' : 'Acconsento all’invio al modello esterno'}
          </Button>
          {error ? <span className="text-xs text-critical">{error}</span> : null}
        </div>
      </div>
    </Panel>
  );
}

export function DangerZone() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/profile', { method: 'DELETE', body: { password, confirm } });
      window.location.assign('/');
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Panel title="Elimina l’account" eyebrow="Zona pericolosa" className="border-critical/20">
      <p className="text-sm leading-relaxed text-pearl-2">
        Elimina definitivamente account, profilo, esami, risposte, flashcard, documenti, interrogazioni e simulazioni. L’operazione non si può annullare: se
        vuoi conservare qualcosa, scarica prima i tuoi dati.
      </p>
      {!open ? (
        <Button variant="danger" size="sm" className="mt-4" onClick={() => setOpen(true)}>
          Voglio eliminare l’account
        </Button>
      ) : (
        <form
          className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            void remove();
          }}
        >
          <Field label="Password">
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} required />
          </Field>
          <Field label="Scrivi ELIMINA per confermare">
            <input value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputClass} autoComplete="off" required />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" variant="danger" loading={busy} disabled={!password || confirm !== 'ELIMINA'}>
              Elimina
            </Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Annulla
            </Button>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-critical md:col-span-3">
              {error}
            </p>
          ) : null}
        </form>
      )}
    </Panel>
  );
}
