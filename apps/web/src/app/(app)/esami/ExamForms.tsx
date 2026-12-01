'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { Button, Field, inputClass } from '@/components/ui';

interface SubjectOption {
  id: string;
  name: string;
  year: number;
  covered: boolean;
}

export function AddExam({ subjects }: { subjects: SubjectOption[] }) {
  const router = useRouter();
  const [subjectId, setSubjectId] = useState('fisiologia');
  const [name, setName] = useState('Fisiologia umana');
  const [nameTouched, setNameTouched] = useState(false);
  const [date, setDate] = useState('');
  const [format, setFormat] = useState<'oral' | 'written' | 'mixed'>('oral');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const years = [...new Set(subjects.map((s) => s.year))].sort();
  const selected = subjects.find((s) => s.id === subjectId);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/exams', { body: { subjectId: subjectId || null, name, date, format } });
      setDate('');
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Field label="Materia" hint={selected && !selected.covered ? 'Contenuti curati non ancora disponibili per questa materia.' : undefined}>
        <select
          value={subjectId}
          onChange={(e) => {
            setSubjectId(e.target.value);
            const s = subjects.find((x) => x.id === e.target.value);
            if (!nameTouched) setName(s?.name ?? '');
          }}
          className={inputClass}
        >
          {years.map((y) => (
            <optgroup key={y} label={`${y}° anno`}>
              {subjects
                .filter((s) => s.year === y)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.covered ? '' : ' (in arrivo)'}
                  </option>
                ))}
            </optgroup>
          ))}
          <option value="">Altro esame</option>
        </select>
      </Field>
      <Field label="Nome dell’esame">
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setNameTouched(true);
          }}
          required
          minLength={2}
          maxLength={120}
          className={inputClass}
        />
      </Field>
      <Field label="Data">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className={inputClass} />
      </Field>
      <Field label="Modalità">
        <select value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className={inputClass}>
          <option value="oral">Orale</option>
          <option value="written">Scritto</option>
          <option value="mixed">Scritto e orale</option>
        </select>
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-critical">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="primary" loading={busy} disabled={!date || name.trim().length < 2}>
        Aggiungi e aggiorna il piano
      </Button>
    </form>
  );
}

export function RemoveExam({ id }: { id: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!confirming)
    return (
      <Button variant="ghost" size="sm" onClick={() => setConfirming(true)} aria-label="Rimuovi l’esame">
        <Trash2 className="size-4" aria-hidden />
      </Button>
    );
  return (
    <span className="flex items-center gap-2">
      <span className="text-xs text-pearl-2">Rimuovere l’esame?</span>
      <Button
        variant="danger"
        size="sm"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await api(`/exams/${id}`, { method: 'DELETE' });
            router.refresh();
          } finally {
            setBusy(false);
            setConfirming(false);
          }
        }}
      >
        Rimuovi
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
        Annulla
      </Button>
    </span>
  );
}
