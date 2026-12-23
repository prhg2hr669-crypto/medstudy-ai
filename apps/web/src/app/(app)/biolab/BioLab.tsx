'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { ArrowRight, Check, FlaskConical, HeartPulse, LoaderCircle, RotateCcw, TriangleAlert } from 'lucide-react';
import { DEFAULT_PARAMS, EXPERIMENTS, PATHOLOGIES, type Experiment, type PathologyPreset } from '@medstudy/physio';
import { computeBeat, type Beat } from '@/components/heart/beat';
import { Legend, MetricCompare, PVCompare, PhaseDumbbell } from '@/components/biolab/Compare';
import { api, errorMessage } from '@/lib/api';
import type { ReviewMark } from '@/lib/review';
import { Badge, Button, EducationalOnly, LinkButton, Notice, ReviewBadge, cx } from '@/components/ui';

export type Selection = { kind: 'experiment' | 'pathology'; id: string };

interface Verdict {
  correct: boolean;
  expected: string;
  limit: string;
}

/** The healthy reference beat, computed once per page load. */
let BASE: Beat | null = null;
const baseline = () => (BASE ??= computeBeat({}));

const ALL_METRICS = ['edv', 'esv', 'sv', 'ef', 'co', 'aorticSystolic', 'aorticDiastolic', 'map', 'lvSystolic', 'lvedp', 'laMean'];

const fmt = (v: number, step: number) => v.toLocaleString('it-IT', { maximumFractionDigits: step < 1 ? 2 : 0 });

export function BioLab({
  initial,
  topics,
  marks,
}: {
  initial: Selection;
  topics: Record<string, string>;
  /** Medical review of each experiment and pathology preset, keyed `experiment:<id>` / `pathology:<id>`. */
  marks: Record<string, ReviewMark>;
}) {
  const [sel, setSel] = useState<Selection>(initial);
  const [scored, setScored] = useState<string[]>([]);

  const choose = (next: Selection) => {
    setSel(next);
    window.history.replaceState(null, '', `/biolab?${next.kind}=${next.id}`);
  };

  const experiment = sel.kind === 'experiment' ? EXPERIMENTS.find((e) => e.id === sel.id) : undefined;
  const pathology = sel.kind === 'pathology' ? PATHOLOGIES.find((p) => p.id === sel.id) : undefined;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <nav aria-label="Esperimenti" className="flex min-w-0 flex-col gap-4">
        <div>
          <div className="eyebrow mb-2">Esperimenti guidati</div>
          <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-thin lg:flex-col lg:overflow-visible">
            {EXPERIMENTS.map((e) => (
              <li key={e.id} className="shrink-0 lg:shrink">
                <button
                  type="button"
                  onClick={() => choose({ kind: 'experiment', id: e.id })}
                  aria-current={sel.kind === 'experiment' && sel.id === e.id ? 'true' : undefined}
                  className={cx(
                    'flex w-56 flex-col gap-0.5 rounded-[var(--radius-card)] border px-3 py-2.5 text-left transition-colors lg:w-full',
                    sel.kind === 'experiment' && sel.id === e.id ? 'border-ice/40 bg-ice/[0.07]' : 'border-hairline bg-surface hover:border-hairline-strong',
                  )}
                >
                  <span className="flex items-center justify-between gap-2 text-sm font-medium text-pearl">
                    {e.title}
                    {scored.includes(e.id) ? <Check className="size-3.5 shrink-0 text-ok" aria-label="ipotesi verificata" /> : null}
                  </span>
                  <span className="line-clamp-2 text-xs leading-relaxed text-pearl-3">{e.question}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className="eyebrow mb-2">Patologie a confronto</div>
          <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-thin lg:flex-col lg:gap-1 lg:overflow-visible">
            {PATHOLOGIES.map((p) => (
              <li key={p.id} className="shrink-0 lg:shrink">
                <button
                  type="button"
                  onClick={() => choose({ kind: 'pathology', id: p.id })}
                  aria-current={sel.kind === 'pathology' && sel.id === p.id ? 'true' : undefined}
                  className={cx(
                    'w-full rounded-[var(--radius-control)] border px-3 py-2 text-left text-sm whitespace-nowrap transition-colors lg:whitespace-normal',
                    sel.kind === 'pathology' && sel.id === p.id
                      ? 'border-ice/40 bg-ice/[0.07] text-pearl'
                      : 'border-hairline text-pearl-2 hover:text-pearl lg:border-transparent lg:hover:bg-white/5',
                  )}
                >
                  {p.title}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </nav>

      <div className="min-w-0">
        {experiment ? (
          <Notebook
            key={experiment.id}
            exp={experiment}
            review={marks[`experiment:${experiment.id}`] ?? null}
            topicTitle={topics[experiment.topicId]}
            onScored={() => setScored((s) => (s.includes(experiment.id) ? s : [...s, experiment.id]))}
          />
        ) : pathology ? (
          <PathologyBench key={pathology.id} preset={pathology} review={marks[`pathology:${pathology.id}`] ?? null} topicTitle={topics[pathology.topicId]} />
        ) : null}
        <EducationalOnly className="mt-6" />
      </div>
    </div>
  );
}

/* ─────────────────────────── Guided experiment ─────────────────────────── */

function Step({ n, title, state, children }: { n: number; title: string; state: 'done' | 'active' | 'todo'; children?: ReactNode }) {
  return (
    <li className="group relative grid grid-cols-[2rem_minmax(0,1fr)] gap-4 pb-8 last:pb-0">
      <span className="absolute top-8 bottom-0 left-4 w-px -translate-x-1/2 bg-hairline-strong group-last:hidden" aria-hidden />
      <span
        className={cx(
          'relative z-10 grid size-8 place-items-center rounded-full border text-xs',
          state === 'done' && 'border-ice/50 bg-ice/15 text-ice',
          state === 'active' && 'border-ice bg-canvas text-ice shadow-[0_0_0_4px_rgb(88_213_232/0.12)]',
          state === 'todo' && 'border-hairline-strong bg-canvas text-pearl-3',
        )}
        aria-hidden
      >
        {state === 'done' ? <Check className="size-4" /> : <span className="tabular">{String(n).padStart(2, '0')}</span>}
      </span>
      <div className="min-w-0 pt-1">
        <h3 className={cx('text-sm font-medium tracking-wide uppercase', state === 'todo' ? 'text-pearl-3' : 'text-pearl-2')}>{title}</h3>
        {children ? <div className="mt-3">{children}</div> : null}
      </div>
    </li>
  );
}

function Notebook({ exp, review, topicTitle, onScored }: { exp: Experiment; review: ReviewMark | null; topicTitle?: string; onScored: () => void }) {
  const base = exp.control.get(DEFAULT_PARAMS);
  const [prediction, setPrediction] = useState<string | null>(null);
  const [value, setValue] = useState(exp.suggested);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ beat: Beat; value: number } | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [error, setError] = useState<string | null>(null);
  const c = exp.control;
  const first = !result;

  const run = () => {
    if (!prediction || running) return;
    setRunning(true);
    setError(null);
    const v = first ? exp.suggested : value;
    // Let the button paint its busy state before the model runs (≈0.1–0.3 s).
    setTimeout(async () => {
      const beat = computeBeat(c.set(v, DEFAULT_PARAMS));
      baseline();
      setResult({ beat, value: v });
      setRunning(false);
      if (!verdict) {
        try {
          const r = await api<Verdict>('/biolab', { body: { experimentId: exp.id, prediction, value: v } });
          setVerdict(r);
          onScored();
        } catch (e) {
          setError(errorMessage(e));
        }
      }
    }, 30);
  };

  const pct = (v: number) => `${((v - c.min) / (c.max - c.min)) * 100}%`;
  const before = result ? baseline() : null;
  const labels: [string, string] = result
    ? [`Prima · ${fmt(base, c.step)} ${c.unit}`, `Dopo · ${fmt(result.value, c.step)} ${c.unit}`]
    : ['Prima', 'Dopo'];
  const chosen = exp.prediction.options.find((o) => o.id === prediction);

  return (
    <article className="panel p-5 sm:p-7 animate-rise">
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <span className="eyebrow">Esperimento · {exp.title}</span>
        <ReviewBadge mark={review} signed />
      </div>
      <ol className="flex flex-col">
        <Step n={1} title="La domanda" state="done">
          <p className="font-serif text-2xl leading-snug text-pearl sm:text-3xl">{exp.question}</p>
          <Link href={`/argomenti/${exp.topicId}`} className="mt-2 inline-flex items-center gap-1 text-sm text-ice hover:underline">
            Ripassa: {topicTitle ?? exp.topicId} <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </Step>

        <Step n={2} title="La tua ipotesi" state={prediction ? 'done' : 'active'}>
          <fieldset disabled={!!result}>
            <legend className="mb-2 text-[15px] text-pearl-2">{exp.prediction.prompt}</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {exp.prediction.options.map((o) => (
                <label
                  key={o.id}
                  className={cx(
                    'flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-card)] border px-3 py-2.5 text-sm transition-colors',
                    prediction === o.id ? 'border-ice/60 bg-ice/[0.08] text-pearl' : 'border-hairline-strong text-pearl-2 hover:border-ice/30',
                    result && 'cursor-default',
                  )}
                >
                  <input type="radio" name={`pred-${exp.id}`} value={o.id} checked={prediction === o.id} onChange={() => setPrediction(o.id)} className="accent-[#58d5e8]" />
                  {o.label}
                </label>
              ))}
            </div>
          </fieldset>
        </Step>

        <Step n={3} title="L’esperimento" state={result ? 'done' : prediction ? 'active' : 'todo'}>
          <div className="rounded-[var(--radius-card)] border border-hairline bg-canvas/40 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <label htmlFor={`ctl-${exp.id}`} className="text-sm text-pearl-2">
                {c.label}
              </label>
              <span className="tabular text-lg text-pearl">
                {fmt(first ? exp.suggested : value, c.step)} <span className="text-xs text-pearl-3">{c.unit}</span>
              </span>
            </div>
            <div className="relative mt-3">
              <input
                id={`ctl-${exp.id}`}
                type="range"
                min={c.min}
                max={c.max}
                step={c.step}
                value={first ? exp.suggested : value}
                disabled={first}
                onChange={(e) => setValue(Number(e.target.value))}
                className="w-full accent-[#58d5e8] disabled:opacity-80"
              />
              <span className="pointer-events-none absolute -bottom-4 -translate-x-1/2 text-[10px] text-pearl-3" style={{ left: pct(base) }}>
                ▲ normale
              </span>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button variant="primary" onClick={run} disabled={!prediction} loading={running}>
                {first ? <FlaskConical className="size-4" aria-hidden /> : <RotateCcw className="size-4" aria-hidden />}
                {first ? 'Esegui l’esperimento' : 'Ripeti con questo valore'}
              </Button>
              <span className="text-xs leading-relaxed text-pearl-3">
                {!prediction
                  ? 'Prima scegli la tua ipotesi.'
                  : first
                    ? `La prima prova usa il valore proposto (${fmt(exp.suggested, c.step)} ${c.unit}); poi puoi esplorare tutto l’intervallo.`
                    : 'Sposta il cursore ed esegui di nuovo: il confronto resta con il cuore normale.'}
              </span>
            </div>
          </div>
        </Step>

        <Step n={4} title="Cosa è successo" state={result ? 'done' : 'todo'}>
          {result && before ? (
            <div className="flex flex-col gap-5">
              {verdict && chosen ? (
                <div
                  className={cx(
                    'flex items-start gap-3 rounded-[var(--radius-card)] border px-4 py-3',
                    verdict.correct ? 'border-ok/30 bg-ok/[0.06]' : 'border-warn/30 bg-warn/[0.06]',
                  )}
                >
                  {verdict.correct ? <Check className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden /> : <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />}
                  <p className="text-sm leading-relaxed text-pearl-2">
                    <strong className="text-pearl">{verdict.correct ? 'Ipotesi confermata.' : 'Ipotesi non confermata.'}</strong> Avevi previsto: “
                    {exp.prediction.prompt.replace(/…$/, '')} {chosen.label}”.
                  </p>
                </div>
              ) : null}
              {error ? <Notice tone="warn">{error}</Notice> : null}
              <Legend before={labels[0]} after={labels[1]} />
              {exp.id === 'heart_rate' ? (
                <Chart title="Quanto dura ogni fase">
                  <PhaseDumbbell before={before.metrics} after={result.beat.metrics} labels={labels} />
                </Chart>
              ) : null}
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <Chart title="Loop pressione-volume">
                  <PVCompare before={before} after={result.beat} labels={labels} />
                </Chart>
                <Chart title="Le grandezze da osservare">
                  <MetricCompare before={before.metrics} after={result.beat.metrics} keys={exp.watch} highlight={exp.watch} labels={['Prima', 'Dopo']} />
                </Chart>
              </div>
              <details className="rounded-[var(--radius-card)] border border-hairline px-4 py-3">
                <summary className="cursor-pointer text-sm text-pearl-2 select-none">
                  {exp.id === 'heart_rate' ? 'Tutte le grandezze' : 'Tutte le grandezze e la durata delle fasi'}
                </summary>
                <div className="mt-4 flex flex-col gap-6">
                  <MetricCompare before={before.metrics} after={result.beat.metrics} keys={ALL_METRICS} highlight={exp.watch} />
                  {exp.id === 'heart_rate' ? null : <PhaseDumbbell before={before.metrics} after={result.beat.metrics} labels={labels} />}
                </div>
              </details>
            </div>
          ) : running ? (
            <p className="inline-flex items-center gap-2 text-sm text-pearl-3">
              <LoaderCircle className="size-4 animate-spin" aria-hidden /> Il modello sta calcolando il nuovo stato stazionario…
            </p>
          ) : null}
        </Step>

        <Step n={5} title="Perché" state={verdict ? 'done' : 'todo'}>
          {verdict ? (
            <div className="flex flex-col gap-3">
              <div className="reviewed-block px-4 py-3">
                <div className="eyebrow mb-1">Cosa prevede la fisiologia</div>
                <p className="text-sm leading-relaxed text-pearl-2">{verdict.expected}</p>
              </div>
              <Notice>
                <strong className="text-pearl">Cosa il modello non include.</strong> {verdict.limit}
              </Notice>
              <div className="flex flex-wrap gap-2">
                <LinkButton href={`/heartlab?topic=${exp.topicId}`} variant="secondary" size="sm">
                  <HeartPulse className="size-4" aria-hidden /> Guardalo nel cuore 3D
                </LinkButton>
                <LinkButton href={`/argomenti/${exp.topicId}`} variant="ghost" size="sm">
                  Scheda dell’argomento <ArrowRight className="size-3.5" aria-hidden />
                </LinkButton>
              </div>
            </div>
          ) : null}
        </Step>
      </ol>
    </article>
  );
}

function Chart({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <h4 className="mb-2 text-sm font-medium text-pearl">{title}</h4>
      {children}
    </section>
  );
}

/* ─────────────────────────── Pathology bench ─────────────────────────── */

function PathologyBench({ preset, review, topicTitle }: { preset: PathologyPreset; review: ReviewMark | null; topicTitle?: string }) {
  const [beat, setBeat] = useState<Beat | null>(null);
  const [busy, setBusy] = useState(false);
  const show = () => {
    setBusy(true);
    setTimeout(() => {
      baseline();
      setBeat(computeBeat(preset.patch));
      setBusy(false);
    }, 30);
  };
  const before = beat ? baseline() : null;
  const labels: [string, string] = ['Cuore normale', preset.title];
  return (
    <article className="panel p-5 sm:p-7 animate-rise">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="eyebrow">Patologia a confronto</span>
        <ReviewBadge mark={review} signed />
      </div>
      <h2 className="font-serif text-3xl leading-tight text-pearl">{preset.title}</h2>
      <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-pearl-2">{preset.description}</p>
      <Link href={`/argomenti/${preset.topicId}`} className="mt-2 inline-flex items-center gap-1 text-sm text-ice hover:underline">
        Ripassa: {topicTitle ?? preset.topicId} <ArrowRight className="size-3.5" aria-hidden />
      </Link>
      {!beat ? (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={show} loading={busy}>
            <FlaskConical className="size-4" aria-hidden /> Confronta con il cuore normale
          </Button>
          <span className="text-xs text-pearl-3">Prima di premere: come immagini il loop pressione-volume?</span>
        </div>
      ) : before ? (
        <div className="mt-6 flex flex-col gap-5">
          <Legend before={labels[0]} after={labels[1]} />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Chart title="Loop pressione-volume">
              <PVCompare before={before} after={beat} labels={labels} />
            </Chart>
            <Chart title="Grandezze del ciclo">
              <MetricCompare before={before.metrics} after={beat.metrics} keys={ALL_METRICS} labels={['Normale', 'Patologia']} />
            </Chart>
          </div>
          <details className="rounded-[var(--radius-card)] border border-hairline px-4 py-3">
            <summary className="cursor-pointer text-sm text-pearl-2 select-none">Durata delle fasi</summary>
            <div className="mt-4">
              <PhaseDumbbell before={before.metrics} after={beat.metrics} labels={labels} />
            </div>
          </details>
          <Notice>
            <strong className="text-pearl">Cosa il modello non include.</strong> {preset.limit}
          </Notice>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">Modello didattico a parametri concentrati</Badge>
            <LinkButton href="/heartlab" variant="ghost" size="sm">
              <HeartPulse className="size-4" aria-hidden /> Apri HeartLab e scegli la patologia
            </LinkButton>
          </div>
        </div>
      ) : null}
    </article>
  );
}
