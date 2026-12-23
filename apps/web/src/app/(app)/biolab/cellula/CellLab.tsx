'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, FlaskConical, LoaderCircle, RotateCcw, TriangleAlert, Zap } from 'lucide-react';
import {
  CELL_LIMITS,
  CELL_PRESETS,
  CELL_TARGETS,
  simulateCell,
  type CellParams,
  type CellPreset,
  type CellTrace,
  type CurrentId,
} from '@medstudy/physio';
import { ApTrace, CellMetricTable, CurrentPanels, GatePanels } from '@/components/biolab/CellCharts';
import { Legend } from '@/components/biolab/Compare';
import { api, errorMessage } from '@/lib/api';
import type { ReviewMark } from '@/lib/review';
import { Button, EducationalOnly, LinkButton, Notice, ReviewBadge, cx } from '@/components/ui';

type Kind = CellParams['kind'];

interface Verdict {
  correct: boolean;
  expected: string;
}

/** The normal cell of each kind, computed once per page load: it is the comparison. */
const BASE: Partial<Record<Kind, CellTrace>> = {};
const baseline = (kind: Kind) => (BASE[kind] ??= simulateCell({ kind }, kind === 'pacemaker' ? 2 : 1));

/** How much of the cycle is drawn: one beat of the ventricle, several of the node. */
const X_MAX: Record<Kind, number> = { ventricular: 600, pacemaker: 2600 };

/** The currents worth showing for each kind; the others are zero there. */
const SHOWN: Record<Kind, CurrentId[]> = {
  ventricular: ['iNa', 'iCaL', 'ito', 'iKr', 'iKs', 'iK1'],
  pacemaker: ['iCaL', 'iF', 'iKr', 'iKs', 'iK1', 'iKACh'],
};

const GATES_SHOWN: Record<Kind, string[]> = {
  ventricular: ['m', 'h', 'd', 'f', 'xr', 'xs'],
  pacemaker: ['d', 'f', 'y', 'xr', 'xs', 's'],
};

/** The currents a student can block, with the drug class each one stands for. */
const BLOCKABLE: Record<Kind, { id: CurrentId; label: string }[]> = {
  ventricular: [
    { id: 'iNa', label: 'I_Na · classe I' },
    { id: 'iCaL', label: 'I_CaL · classe IV' },
    { id: 'iKr', label: 'I_Kr · classe III' },
    { id: 'iKs', label: 'I_Ks' },
    { id: 'ito', label: 'I_to' },
    { id: 'iK1', label: 'I_K1' },
  ],
  pacemaker: [
    { id: 'iF', label: 'I_f · ivabradina' },
    { id: 'iCaL', label: 'I_CaL · classe IV' },
    { id: 'iKr', label: 'I_Kr' },
  ],
};

const TONE_RANGE: Record<Kind, [number, number]> = { ventricular: [0.5, 2], pacemaker: [0.6, 1.6] };

const paramsOf = (preset: CellPreset): CellParams => ({
  kind: preset.kind,
  ko: 5.4,
  ki: 140,
  nao: 140,
  nai: 10,
  sympathetic: 1,
  paceHz: 1,
  ...preset.params,
  block: { ...preset.params.block },
});

const fmt = (v: number, digits = 0) =>
  v.toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function CellLab({
  initial,
  topics,
  marks,
}: {
  initial: string;
  topics: Record<string, string>;
  marks: Record<string, ReviewMark>;
}) {
  const [presetId, setPresetId] = useState(initial);
  const preset = CELL_PRESETS.find((p) => p.id === presetId) ?? CELL_PRESETS[0]!;
  const [params, setParams] = useState<CellParams>(() => paramsOf(preset));
  const [trace, setTrace] = useState<CellTrace | null>(null);
  const [prediction, setPrediction] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** True once the student has run this preset: the controls go live afterwards. */
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const choose = (id: string) => {
    const next = CELL_PRESETS.find((p) => p.id === id);
    if (!next) return;
    if (timer.current) clearTimeout(timer.current);
    setPresetId(id);
    setParams(paramsOf(next));
    setTrace(null);
    setPrediction(null);
    setVerdict(null);
    setError(null);
    setOpen(false);
    window.history.replaceState(null, '', `/biolab/cellula?preset=${id}`);
  };

  const run = () => {
    if (busy) return;
    setBusy(true);
    // Let the button paint its busy state before the model runs (≈0.2–0.3 s).
    setTimeout(async () => {
      baseline(params.kind);
      setTrace(simulateCell(params, params.kind === 'pacemaker' ? 2 : 1));
      setBusy(false);
      setOpen(true);
      if (!verdict && preset.prediction && prediction) {
        try {
          setVerdict(await api<Verdict>('/biolab/cellula', { body: { presetId: preset.id, prediction } }));
        } catch (e) {
          setError(errorMessage(e));
        }
      }
    }, 30);
  };

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  /**
   * A change to any control once the laboratory is open: the value moves at
   * once and the model catches up after a short pause, so dragging a slider
   * stays smooth instead of waiting for a simulation per step.
   */
  const apply = (next: CellParams) => {
    setParams(next);
    if (!open) return;
    if (timer.current) clearTimeout(timer.current);
    setBusy(true);
    timer.current = setTimeout(() => {
      setTrace(simulateCell(next, next.kind === 'pacemaker' ? 2 : 1));
      setBusy(false);
    }, 260);
  };

  const set = <K extends keyof CellParams>(k: K, v: CellParams[K]) => apply({ ...params, [k]: v });
  const setBlock = (id: CurrentId, v: number) => apply({ ...params, block: { ...params.block, [id]: v / 100 } });
  const reset = () => apply(paramsOf(preset));
  const key = JSON.stringify(params);

  const before = trace ? baseline(params.kind) : null;
  const labels: [string, string] = [params.kind === 'pacemaker' ? 'Nodo normale' : 'Cellula normale', preset.label];
  const chosen = preset.prediction?.options.find((o) => o.id === prediction);
  const edited = key !== JSON.stringify(paramsOf(preset));
  const tone = TONE_RANGE[params.kind];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <nav aria-label="Cellule e farmaci" className="flex min-w-0 flex-col gap-4">
        {(['ventricular', 'pacemaker'] as Kind[]).map((kind) => (
          <div key={kind}>
            <div className="eyebrow mb-2">{kind === 'ventricular' ? 'Miocita ventricolare' : 'Nodo seno-atriale'}</div>
            <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-thin lg:flex-col lg:gap-1 lg:overflow-visible">
              {CELL_PRESETS.filter((p) => p.kind === kind).map((p) => (
                <li key={p.id} className="shrink-0 lg:shrink">
                  <button
                    type="button"
                    onClick={() => choose(p.id)}
                    aria-current={p.id === presetId ? 'true' : undefined}
                    className={cx(
                      'w-full rounded-[var(--radius-control)] border px-3 py-2 text-left text-sm whitespace-nowrap transition-colors lg:whitespace-normal',
                      p.id === presetId
                        ? 'border-ice/40 bg-ice/[0.07] text-pearl'
                        : 'border-hairline text-pearl-2 hover:text-pearl lg:border-transparent lg:hover:bg-white/5',
                    )}
                  >
                    {p.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <details className="rounded-[var(--radius-card)] border border-hairline px-3 py-2">
          <summary className="cursor-pointer text-sm text-pearl-2 select-none">Che cosa riproduce il modello</summary>
          <dl className="mt-3 flex flex-col gap-2 text-xs">
            {CELL_TARGETS.map((t) => (
              <div key={t.label}>
                <dt className="text-pearl-3">{t.label}</dt>
                <dd className="text-pearl-2">{t.value}</dd>
              </div>
            ))}
          </dl>
        </details>
      </nav>

      <article className="panel animate-rise p-5 sm:p-7">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="eyebrow">{preset.kind === 'pacemaker' ? 'Cellula nodale' : 'Cellula ventricolare'}</span>
          <ReviewBadge mark={marks[preset.id] ?? null} signed />
        </div>
        <h2 className="font-serif text-3xl leading-tight text-pearl">{preset.label}</h2>
        <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-pearl-2">{preset.note}</p>
        <Link
          href={`/argomenti/${preset.topicId}`}
          className="mt-2 inline-flex items-center gap-1 text-sm text-ice hover:underline"
        >
          Ripassa: {topics[preset.topicId] ?? preset.topicId} <ArrowRight className="size-3.5" aria-hidden />
        </Link>

        {preset.prediction && !trace ? (
          <fieldset className="mt-6 rounded-[var(--radius-card)] border border-hairline bg-canvas/40 p-4">
            <legend className="px-1 text-[15px] text-pearl-2">{preset.prediction.prompt}</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {preset.prediction.options.map((o) => (
                <label
                  key={o.id}
                  className={cx(
                    'flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-card)] border px-3 py-2.5 text-sm transition-colors',
                    prediction === o.id
                      ? 'border-ice/60 bg-ice/[0.08] text-pearl'
                      : 'border-hairline-strong text-pearl-2 hover:border-ice/30',
                  )}
                >
                  <input
                    type="radio"
                    name={`pred-${preset.id}`}
                    value={o.id}
                    checked={prediction === o.id}
                    onChange={() => setPrediction(o.id)}
                    className="accent-[#58d5e8]"
                  />
                  {o.label}
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        {!trace ? (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button variant="primary" onClick={run} disabled={!!preset.prediction && !prediction} loading={busy}>
              <FlaskConical className="size-4" aria-hidden /> Simula la cellula
            </Button>
            <span className="text-xs leading-relaxed text-pearl-3">
              {preset.prediction && !prediction
                ? 'Prima scegli la tua previsione.'
                : 'Il modello integra qualche battito per arrivare allo stato stazionario.'}
            </span>
          </div>
        ) : null}

        {trace && before ? (
          <div className="mt-6 flex flex-col gap-6">
            {verdict && chosen ? (
              <div
                className={cx(
                  'flex items-start gap-3 rounded-[var(--radius-card)] border px-4 py-3',
                  verdict.correct ? 'border-ok/30 bg-ok/[0.06]' : 'border-warn/30 bg-warn/[0.06]',
                )}
              >
                {verdict.correct ? (
                  <Check className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden />
                ) : (
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
                )}
                <p className="text-sm leading-relaxed text-pearl-2">
                  <strong className="text-pearl">
                    {verdict.correct ? 'Previsione confermata.' : 'Previsione non confermata.'}
                  </strong>{' '}
                  Avevi detto “{chosen.label}”.
                </p>
              </div>
            ) : null}
            {error ? <Notice tone="warn">{error}</Notice> : null}

            <section>
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-medium text-pearl">Potenziale di membrana</h3>
                <Legend before={labels[0]} after={edited ? `${labels[1]} (modificata)` : labels[1]} />
              </div>
              <ApTrace before={before} after={trace} kind={params.kind} labels={labels} xMax={X_MAX[params.kind]} />
              <p className="mt-1 text-xs text-pearl-3">
                I numeri sopra il tracciato sono le fasi del potenziale d’azione. Passaci sopra per sapere quale
                corrente fa ciascuna.
              </p>
            </section>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
              <section className="min-w-0">
                <h3 className="mb-2 text-sm font-medium text-pearl">Le correnti, una per riquadro</h3>
                <CurrentPanels before={before} after={trace} xMax={X_MAX[params.kind]} ids={SHOWN[params.kind]} />
                <p className="mt-2 text-xs leading-relaxed text-pearl-3">
                  Ogni riquadro ha la propria scala, perché fra la punta del sodio e le correnti del plateau ci sono tre
                  ordini di grandezza. Il valore in alto a destra è il massimo raggiunto in questo ciclo, in unità
                  relative.
                </p>
              </section>
              <section className="min-w-0">
                <h3 className="mb-2 text-sm font-medium text-pearl">Le misure</h3>
                <CellMetricTable
                  before={before.metrics}
                  after={trace.metrics}
                  kind={params.kind}
                  labels={['Normale', 'Questa']}
                />
                {!trace.metrics.fired ? (
                  <Notice tone="warn" className="mt-3">
                    Con questi valori la cellula non produce più un potenziale d’azione.
                  </Notice>
                ) : null}
              </section>
            </div>

            {verdict || !preset.prediction ? (
              <div className="reviewed-block px-4 py-3">
                <div className="eyebrow mb-1">Che cosa è successo</div>
                <p className="text-sm leading-relaxed text-pearl-2">{preset.expected}</p>
              </div>
            ) : null}

            <section className="rounded-[var(--radius-card)] border border-hairline bg-canvas/40 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-pearl">
                  <Zap className="mr-1.5 inline size-4 text-ice" aria-hidden />
                  Cambia tu una variabile
                </h3>
                <div className="flex items-center gap-3">
                  {busy ? (
                    <span className="inline-flex items-center gap-1.5 text-xs text-pearl-3">
                      <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> ricalcolo…
                    </span>
                  ) : null}
                  {edited ? (
                    <Button variant="ghost" size="sm" onClick={reset}>
                      <RotateCcw className="size-3.5" aria-hidden /> Torna al preset
                    </Button>
                  ) : null}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                {params.kind === 'ventricular' ? (
                  <Slider
                    id="pace"
                    label="Frequenza di stimolazione"
                    unit="Hz"
                    min={0.5}
                    max={3}
                    step={0.1}
                    digits={1}
                    value={params.paceHz}
                    onChange={(v) => set('paceHz', v)}
                    hint={`${fmt(params.paceHz * 60)} al minuto`}
                  />
                ) : null}
                <Slider
                  id="ko"
                  label="Potassio extracellulare"
                  unit="mmol/L"
                  min={3}
                  max={7.5}
                  step={0.1}
                  digits={1}
                  value={params.ko}
                  onChange={(v) => set('ko', v)}
                  hint={params.ko < 3.5 ? 'ipokaliemia' : params.ko > 5.5 ? 'iperkaliemia' : 'normale'}
                />
                <Slider
                  id="tone"
                  label="Tono autonomo"
                  unit=""
                  min={tone[0]}
                  max={tone[1]}
                  step={0.05}
                  digits={2}
                  value={params.sympathetic}
                  onChange={(v) => set('sympathetic', v)}
                  hint={params.sympathetic < 0.95 ? 'vagale' : params.sympathetic > 1.05 ? 'adrenergico' : 'riposo'}
                />
                {BLOCKABLE[params.kind].map((b) => (
                  <Slider
                    key={b.id}
                    id={`block-${b.id}`}
                    label={`Blocco di ${b.label}`}
                    unit="%"
                    min={0}
                    max={90}
                    step={5}
                    value={Math.round((params.block[b.id] ?? 0) * 100)}
                    onChange={(v) => setBlock(b.id, v)}
                  />
                ))}
              </div>
            </section>

            <details className="rounded-[var(--radius-card)] border border-hairline px-4 py-3">
              <summary className="cursor-pointer text-sm text-pearl-2 select-none">
                Le porte dei canali, da 0 (chiusa) a 1 (aperta)
              </summary>
              <div className="mt-4">
                <GatePanels before={before} after={trace} xMax={X_MAX[params.kind]} keys={GATES_SHOWN[params.kind]} />
              </div>
            </details>

            <EducationalOnly />
            <details className="rounded-[var(--radius-card)] border border-hairline px-4 py-3">
              <summary className="cursor-pointer text-sm text-pearl-2 select-none">
                Che cosa questo modello non include
              </summary>
              <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-sm leading-relaxed text-pearl-2">
                {CELL_LIMITS.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </details>

            <div className="flex flex-wrap gap-2">
              <LinkButton href={`/argomenti/${preset.topicId}`} variant="secondary" size="sm">
                Scheda dell’argomento <ArrowRight className="size-3.5" aria-hidden />
              </LinkButton>
              <LinkButton href="/heartlab/ecg" variant="ghost" size="sm">
                Dal potenziale al tracciato: laboratorio ECG <ArrowRight className="size-3.5" aria-hidden />
              </LinkButton>
            </div>
          </div>
        ) : null}
      </article>
    </div>
  );
}

function Slider({
  id,
  label,
  unit,
  min,
  max,
  step,
  value,
  digits = 0,
  hint,
  onChange,
}: {
  id: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  value: number;
  digits?: number;
  hint?: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm text-pearl-2">
          {label}
        </label>
        <span className="tabular text-sm text-pearl">
          {fmt(value, digits)}
          {unit ? <span className="ml-1 text-xs text-pearl-3">{unit}</span> : null}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1.5 w-full accent-[#58d5e8]"
      />
      {hint ? <p className="mt-0.5 text-xs text-pearl-3">{hint}</p> : null}
    </div>
  );
}
