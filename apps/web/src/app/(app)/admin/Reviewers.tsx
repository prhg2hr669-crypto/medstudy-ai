'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { Button, inputClass } from '@/components/ui';

interface Reviewer {
  id: string;
  email: string;
  displayName: string;
  decisions: number;
}

/** Names medical reviewers among existing accounts, and takes the role back. */
export function Reviewers({ reviewers }: { reviewers: Reviewer[] }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const set = async (target: string, on: boolean) => {
    setBusy(on ? 'add' : target);
    setError(null);
    try {
      await api('/admin/reviewers', { body: { email: target, reviewer: on } });
      if (on) setEmail('');
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {reviewers.length === 0 ? (
        <p className="text-sm text-pearl-3">Nessun revisore nominato: tutti i contenuti restano in bozza.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline">
          {reviewers.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <div className="truncate text-sm text-pearl">{r.displayName}</div>
                <div className="truncate text-xs text-pearl-3">
                  {r.email} · {r.decisions} {r.decisions === 1 ? 'decisione' : 'decisioni'}
                </div>
              </div>
              <Button
                size="sm"
                variant="ghost"
                loading={busy === r.email}
                disabled={busy !== null}
                onClick={() => set(r.email, false)}
              >
                Revoca
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (email.trim()) void set(email.trim(), true);
        }}
      >
        <label className="flex-1">
          <span className="sr-only">Email del revisore</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email dell’account del revisore"
            className={inputClass}
            required
          />
        </label>
        <Button type="submit" variant="primary" loading={busy === 'add'} disabled={busy !== null}>
          <UserPlus className="size-4" aria-hidden /> Nomina revisore
        </Button>
      </form>
      {error ? (
        <p className="text-sm text-critical" role="alert">
          {error}
        </p>
      ) : null}
      <p className="text-xs leading-relaxed text-pearl-3">
        Il revisore si registra prima con il proprio account, con il nome che vuole far comparire agli studenti (per
        esempio «Dott.ssa Maria Rossi»): ogni approvazione è firmata con quel nome. Revocando il ruolo, le decisioni già
        firmate restano nello storico.
      </p>
    </div>
  );
}
