'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { Badge, Button, Field, Notice, cx, inputClass } from '@/components/ui';

interface Opt {
  id: string;
  label: string;
}

const STEPS = ['Il tuo corso', 'Come vuoi imparare', 'Tempo ed esami', 'Privacy'];

export function Onboarding({
  name,
  universities,
  subjects,
  strategies,
}: {
  name: string;
  universities: Opt[];
  subjects: (Opt & { year: number; covered: boolean })[];
  strategies: (Opt & { description: string })[];
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [universityId, setUniversityId] = useState('');
  const [universityName, setUniversityName] = useState('');
  const [year, setYear] = useState(2);
  const [strategy, setStrategy] = useState('patient');
  const [minutes, setMinutes] = useState(90);
  const [examSubject, setExamSubject] = useState('fisiologia');
  const [examDate, setExamDate] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/profile', {
        method: 'PATCH',
        body: {
          universityId: universityId && universityId !== 'other' ? universityId : null,
          universityName: universityId === 'other' ? universityName || null : null,
          degreeProgramId: 'lm41',
          academicYear: year,
          teachingStrategy: strategy,
          dailyMinutes: minutes,
        },
      });
      if (examDate) {
        const subject = subjects.find((s) => s.id === examSubject);
        await api('/exams', { body: { subjectId: examSubject, name: subject?.label ?? 'Esame', date: examDate, format: 'oral' } });
      }
      if (consent) await api('/profile/consent', { body: { aiProcessing: true } });
      await api('/profile', { method: 'PATCH', body: { completeOnboarding: true } });
      router.push('/benvenuto/verifica');
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <div className="animate-rise">
      <div className="eyebrow mb-2">
        Passo {step + 1} di {STEPS.length} · {STEPS[step]}
      </div>
      <div className="mb-8 flex gap-1.5" aria-hidden>
        {STEPS.map((s, i) => (
          <span key={s} className={cx('h-1 flex-1 rounded-full', i <= step ? 'bg-ice' : 'bg-white/10')} />
        ))}
      </div>

      {step === 0 ? (
        <section className="flex flex-col gap-5">
          <h1 className="font-serif text-4xl text-pearl">Ciao {name.split(' ')[0]}, partiamo dal tuo corso.</h1>
          <p className="text-pearl-2">Serve a scegliere gli argomenti e il livello delle domande. Puoi cambiarlo quando vuoi.</p>
          <Field label="Ateneo">
            <select value={universityId} onChange={(e) => setUniversityId(e.target.value)} className={inputClass}>
              <option value="">Preferisco non dirlo</option>
              {universities.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
              <option value="other">Altro ateneo…</option>
            </select>
          </Field>
          {universityId === 'other' ? (
            <Field label="Nome dell’ateneo">
              <input value={universityName} onChange={(e) => setUniversityName(e.target.value)} className={inputClass} maxLength={160} />
            </Field>
          ) : null}
          <Field label="Anno di corso (Medicina e Chirurgia, LM-41)">
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5, 6].map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setYear(y)}
                  className={cx('h-11 flex-1 rounded-[var(--radius-control)] border text-sm', y === year ? 'border-ice/60 bg-ice/10 text-pearl' : 'border-hairline text-pearl-3 hover:text-pearl')}
                >
                  {y}°
                </button>
              ))}
            </div>
          </Field>
        </section>
      ) : null}

      {step === 1 ? (
        <section className="flex flex-col gap-5">
          <h1 className="font-serif text-4xl text-pearl">Che professore ti serve?</h1>
          <p className="text-pearl-2">La strategia cambia il modo in cui il Professore spiega e ti interroga. Puoi cambiarla in ogni conversazione.</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {strategies.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStrategy(s.id)}
                className={cx(
                  'rounded-[var(--radius-card)] border p-4 text-left transition-colors',
                  strategy === s.id ? 'border-violet/60 bg-violet/10' : 'border-hairline bg-white/[0.02] hover:border-hairline-strong',
                )}
              >
                <div className="text-[15px] font-medium text-pearl">{s.label}</div>
                <div className="mt-1 text-sm leading-relaxed text-pearl-3">{s.description}</div>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="flex flex-col gap-6">
          <h1 className="font-serif text-4xl text-pearl">Quanto tempo hai, e per quando?</h1>
          <Field label={`Tempo di studio al giorno: ${minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60 ? `${minutes % 60} min` : ''}` : `${minutes} min`}`}>
            <input type="range" min={15} max={300} step={15} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="accent-[#58d5e8]" />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Prossimo esame (facoltativo)">
              <select value={examSubject} onChange={(e) => setExamSubject(e.target.value)} className={inputClass}>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label} · {s.year}° anno{s.covered ? '' : ' (contenuti in arrivo)'}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Data">
              <input type="date" value={examDate} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setExamDate(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <Notice>Oggi i contenuti coprono il sistema cardiovascolare in tutte le materie collegate: per le altre parti del programma il piano lo indica.</Notice>
        </section>
      ) : null}

      {step === 3 ? (
        <section className="flex flex-col gap-5">
          <h1 className="font-serif text-4xl text-pearl">I tuoi testi restano tuoi.</h1>
          <p className="leading-relaxed text-pearl-2">
            Il <strong className="text-pearl">professore offline</strong> risponde dalle schede curate della piattaforma: è gratuito e i tuoi messaggi non
            lasciano il server. Quando il <strong className="text-violet">Professore AI</strong> è disponibile, usa un modello linguistico esterno (Anthropic):
            per usarlo serve il tuo consenso all’invio dei messaggi e dei brani pertinenti dei tuoi documenti.
          </p>
          <label className="card flex cursor-pointer items-start gap-3 p-4">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 accent-[#9d8cff]" />
            <span className="text-sm leading-relaxed text-pearl-2">
              Acconsento all’invio dei miei messaggi al fornitore AI quando il Professore AI è attivo. <Badge tone="violet">facoltativo</Badge>
              <span className="mt-1 block text-pearl-3">Puoi revocarlo in qualsiasi momento da Profilo › Privacy.</span>
            </span>
          </label>
        </section>
      ) : null}

      {error ? (
        <p role="alert" className="mt-5 text-sm text-critical">
          {error}
        </p>
      ) : null}
      <div className="mt-10 flex items-center justify-between">
        <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
          <ArrowLeft className="size-4" /> Indietro
        </Button>
        {step < STEPS.length - 1 ? (
          <Button variant="primary" onClick={() => setStep((s) => s + 1)}>
            Avanti <ArrowRight className="size-4" />
          </Button>
        ) : (
          <Button variant="primary" loading={busy} onClick={finish}>
            Completa e fai la verifica iniziale <ArrowRight className="size-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
