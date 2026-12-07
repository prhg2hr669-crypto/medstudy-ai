'use client';

import Link from 'next/link';
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, BookOpen, Check, CircleHelp, Eye, Pause, Play, Shuffle, X } from 'lucide-react';
import { SOURCE_BY_ID } from '@medstudy/content/sources';
import {
  ECG_LAB_GROUPS,
  ECG_PATTERNS,
  ECG_PATTERN_BY_ID,
  READING_STEPS,
  defaultValues,
  gradeReading,
  patternFacts,
  readingCase,
  specFor,
  type EcgLabGroup,
  type EcgPattern,
  type Outcome,
  type ParamValues,
  type ReadingAnswers,
  type ReadingResult,
  type StepId,
} from '@medstudy/sim/ecg-lab';
import type { EcgFacts, EcgSpec, Lead } from '@medstudy/sim/ecg12';
import { Ecg12Paper } from '@/components/ecg/Ecg12Paper';
import { RhythmStrip } from '@/components/ecg/RhythmStrip';
import { ConductionMap } from '@/components/ecg/ConductionMap';
import { api, errorMessage } from '@/lib/api';
import type { ReviewMark } from '@/lib/review';
import { Badge, Button, EducationalOnly, Notice, Panel, ReviewBadge, cx } from '@/components/ui';

export type LabStart =
  | { mode: 'explore'; patternId: string; values: ParamValues }
  | { mode: 'reading'; seed: number; group: EcgLabGroup | null };

type Mode = 'explore' | 'reading';

/** Explore keeps one drawing per pattern; "Nuovo disegno" changes the random parts (fibrillation, variable conduction). */
const EXPLORE_SEED = 7;

const newSeed = () => 1 + Math.floor(Math.random() * 2_000_000_000);

const groupTitle = (id: EcgLabGroup) => ECG_LAB_GROUPS.find((g) => g.id === id)!.title;

/** The lead of the long strip that shows a pattern best. */
const stripLead = (p: EcgPattern): Lead => (p.conduction ? 'V1' : 'II');

/** Where a blocked P stops in the ladder diagram's AV tier. */
const blockAt = (p: EcgPattern) =>
  p.site === 'infranodal' ? 0.8 : p.site === 'av_uncertain' ? 0.6 : p.site === 'av_node' ? 0.4 : 0.5;

function shortRef(sourceId: string, locator?: string): { label: string; title: string; url?: string } {
  const s = SOURCE_BY_ID.get(sourceId);
  if (!s) return { label: sourceId, title: sourceId };
  const author = s.citation.includes('Guyton')
    ? 'Guyton e Hall'
    : s.citation
        .split(',')[0]!
        .replace(/ [A-Z]{1,3}$/, '')
        .trim();
  const year = s.citation.match(/\b(19|20)\d{2}\b/)?.[0];
  return { label: `${author}${year ? ` ${year}` : ''}${locator ? `, ${locator}` : ''}`, title: s.citation, url: s.url };
}

function Cite({ sourceId, locator }: { sourceId: string; locator?: string }) {
  const r = shortRef(sourceId, locator);
  const cls =
    'inline-flex items-center rounded-full border border-ice/25 bg-ice/[0.06] px-2 py-0.5 text-[11px] text-ice';
  return r.url ? (
    <a href={r.url} target="_blank" rel="noreferrer" title={r.title} className={cx(cls, 'hover:border-ice/50')}>
      {r.label}
    </a>
  ) : (
    <span title={r.title} className={cls}>
      {r.label}
    </span>
  );
}

/* ───────────── Sweep cursor ───────────── */

function useSweep(active: boolean) {
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const [time, setTime] = useState<number | null>(null);
  const t = useRef(0);
  useEffect(() => {
    if (!playing || !active) return;
    let raf = 0;
    let last: number | null = null;
    let shown = 0;
    const tick = (now: number) => {
      if (last !== null) t.current = (t.current + ((now - last) / 1000) * (slow ? 0.25 : 1)) % 10;
      last = now;
      if (now - shown > 30) {
        shown = now;
        setTime(t.current);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, slow, active]);
  return {
    playing: playing && active,
    toggle: () => setPlaying((p) => !p),
    slow,
    setSlow,
    time,
  };
}

function SweepControls({ sweep }: { sweep: ReturnType<typeof useSweep> }) {
  return (
    <>
      <button
        type="button"
        onClick={sweep.toggle}
        aria-pressed={sweep.playing}
        className={cx(
          'inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-2.5 py-1 text-xs transition-colors',
          sweep.playing ? 'border-ice/40 bg-ice/10 text-ice' : 'border-hairline text-pearl-2 hover:text-pearl',
        )}
      >
        {sweep.playing ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
        {sweep.playing ? 'Pausa' : 'Segui gli impulsi'}
      </button>
      <button
        type="button"
        onClick={() => sweep.setSlow((s) => !s)}
        aria-pressed={sweep.slow}
        title="Rallenta lo scorrimento a un quarto della velocità reale"
        className={cx(
          'rounded-[var(--radius-control)] border px-2 py-1 text-xs tabular transition-colors',
          sweep.slow ? 'border-ice/40 bg-ice/10 text-ice' : 'border-hairline text-pearl-3 hover:text-pearl',
        )}
      >
        ¼×
      </button>
    </>
  );
}

const Paper = memo(Ecg12Paper);

/* ───────────── The lab ───────────── */

export function EcgLab({
  start,
  marks,
  topics,
}: {
  start: LabStart;
  marks: Record<string, ReviewMark>;
  topics: Record<string, string>;
}) {
  const [mode, setMode] = useState<Mode>(start.mode);
  const [patternId, setPatternId] = useState(start.mode === 'explore' ? start.patternId : ECG_PATTERNS[0]!.id);
  const [valuesBy, setValuesBy] = useState<Record<string, ParamValues>>(
    start.mode === 'explore' ? { [start.patternId]: start.values } : {},
  );
  const [exploreSeed, setExploreSeed] = useState(EXPLORE_SEED);
  const [seed, setSeed] = useState(start.mode === 'reading' ? start.seed : 0);
  const [group, setGroup] = useState<EcgLabGroup | null>(start.mode === 'reading' ? start.group : null);

  const pattern = ECG_PATTERN_BY_ID.get(patternId)!;
  const values = valuesBy[patternId] ?? defaultValues(pattern);

  useEffect(() => {
    const q = new URLSearchParams();
    if (mode === 'explore') {
      q.set('pattern', patternId);
      for (const [k, v] of Object.entries(values)) q.set(k, String(v));
    } else {
      q.set('mode', 'lettura');
      if (seed) q.set('seed', String(seed));
      if (group) q.set('gruppo', group);
    }
    window.history.replaceState(null, '', `/heartlab/ecg?${q}`);
  }, [mode, patternId, values, seed, group]);

  const openPattern = (id: string, v?: ParamValues) => {
    setPatternId(id);
    if (v) setValuesBy((all) => ({ ...all, [id]: v }));
    setMode('explore');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const practise = (g: EcgLabGroup | null) => {
    setGroup(g);
    setSeed(newSeed());
    setMode('reading');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="flex flex-col gap-5">
      <div
        role="tablist"
        aria-label="Modalità del laboratorio"
        className="flex w-fit gap-1 rounded-[var(--radius-control)] border border-hairline bg-surface p-1"
      >
        {(
          [
            ['explore', 'Esplora'],
            ['reading', 'Lettura guidata'],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => (m === 'reading' && mode !== 'reading' ? practise(group) : setMode(m))}
            className={cx(
              'rounded-[calc(var(--radius-control)-2px)] px-4 py-1.5 text-sm transition-colors',
              mode === m ? 'bg-ice/15 text-ice' : 'text-pearl-2 hover:text-pearl',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === 'explore' ? (
        <Explore
          pattern={pattern}
          values={values}
          seed={exploreSeed}
          onPattern={setPatternId}
          onValues={(v) => setValuesBy((all) => ({ ...all, [patternId]: v }))}
          onReshuffle={() => setExploreSeed(newSeed())}
          onPractise={() => practise(pattern.group)}
          mark={marks[`lab.${pattern.id}`] ?? null}
          topicTitle={topics[pattern.topicId] ?? pattern.topicId}
        />
      ) : (
        <Reading
          key={`${seed}-${group ?? 'all'}`}
          seed={seed}
          group={group}
          onGroup={(g) => practise(g)}
          onNext={() => setSeed(newSeed())}
          onExplore={openPattern}
          marks={marks}
        />
      )}
      <EducationalOnly />
    </div>
  );
}

/* ───────────── Explore ───────────── */

function Explore({
  pattern,
  values,
  seed,
  onPattern,
  onValues,
  onReshuffle,
  onPractise,
  mark,
  topicTitle,
}: {
  pattern: EcgPattern;
  values: ParamValues;
  seed: number;
  onPattern: (id: string) => void;
  onValues: (v: ParamValues) => void;
  onReshuffle: () => void;
  onPractise: () => void;
  mark: ReviewMark | null;
  topicTitle: string;
}) {
  const spec = useMemo(() => specFor(pattern, values, { seed }), [pattern, values, seed]);
  const facts = useMemo(() => patternFacts(pattern, values, seed), [pattern, values, seed]);
  const [leadBy, setLeadBy] = useState<Record<string, Lead>>({});
  const lead = leadBy[pattern.id] ?? stripLead(pattern);
  const [ladder, setLadder] = useState(true);
  const sweep = useSweep(true);
  const random = pattern.rhythm.type === 'af' || values.ratio === 'variable';

  return (
    <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <nav aria-label="Quadri ECG" className="flex min-w-0 flex-col gap-4">
        {ECG_LAB_GROUPS.map((g) => (
          <div key={g.id}>
            <div className="eyebrow mb-1.5">{g.title}</div>
            <ul className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 scrollbar-thin lg:flex-col lg:gap-0.5 lg:overflow-visible">
              {ECG_PATTERNS.filter((p) => p.group === g.id).map((p) => (
                <li key={p.id} className="shrink-0 lg:shrink">
                  <button
                    type="button"
                    onClick={() => onPattern(p.id)}
                    aria-current={p.id === pattern.id ? 'true' : undefined}
                    className={cx(
                      'w-full rounded-[var(--radius-control)] border px-3 py-1.5 text-left text-sm whitespace-nowrap transition-colors lg:whitespace-normal',
                      p.id === pattern.id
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
        ))}
      </nav>

      <div className="flex min-w-0 flex-col gap-5">
        <header className="flex flex-col gap-3 animate-rise">
          <div className="flex flex-wrap items-center gap-2">
            <span className="eyebrow">{groupTitle(pattern.group)}</span>
            <ReviewBadge mark={mark} short />
          </div>
          <h2 className="font-serif text-3xl text-pearl md:text-4xl">{pattern.title}</h2>
          <p className="max-w-3xl text-[15px] leading-relaxed text-pearl-2">{pattern.summary}</p>
        </header>

        <Panel eyebrow="Parametri" padded>
          <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
            {pattern.params.map((param) =>
              param.kind === 'range' ? (
                <label key={param.id} className="flex min-w-[14rem] flex-1 flex-col gap-1.5">
                  <span className="flex items-baseline justify-between gap-3 text-sm text-pearl-2">
                    {param.label}
                    <span className="tabular text-pearl">
                      {values[param.id]} <span className="text-xs text-pearl-3">{param.unit}</span>
                    </span>
                  </span>
                  <input
                    type="range"
                    min={param.min}
                    max={param.max}
                    step={param.step}
                    value={Number(values[param.id])}
                    aria-label={param.label}
                    aria-valuetext={`${values[param.id]} ${param.unit}`}
                    onChange={(e) => onValues({ ...values, [param.id]: Number(e.target.value) })}
                    className="w-full accent-[#58d5e8]"
                  />
                  <span className="text-[11px] text-pearl-3">
                    da {param.min} a {param.max} {param.unit}
                  </span>
                </label>
              ) : (
                <div key={param.id} className="flex flex-col gap-1.5">
                  <span className="text-sm text-pearl-2">{param.label}</span>
                  <div role="radiogroup" aria-label={param.label} className="flex flex-wrap gap-1.5">
                    {param.options.map((o) => (
                      <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={values[param.id] === o.value}
                        onClick={() => onValues({ ...values, [param.id]: o.value })}
                        className={cx(
                          'rounded-[var(--radius-control)] border px-3 py-1.5 text-sm transition-colors',
                          values[param.id] === o.value
                            ? 'border-ice/40 bg-ice/10 text-ice'
                            : 'border-hairline text-pearl-2 hover:text-pearl',
                        )}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
              ),
            )}
            {random ? (
              <Button variant="ghost" size="sm" onClick={onReshuffle} title="Ridisegna le parti casuali del tracciato">
                <Shuffle className="size-4" aria-hidden />
                Nuovo disegno
              </Button>
            ) : null}
          </div>
        </Panel>

        <Paper spec={spec} rhythmLead={lead} caption={`ECG sintetico didattico · ${pattern.title}`} />

        <Panel eyebrow="Striscia del ritmo" title="Misura, poi segui ogni impulso">
          <RhythmStrip
            spec={spec}
            lead={lead}
            onLeadChange={(l) => setLeadBy((all) => ({ ...all, [pattern.id]: l }))}
            ladder={ladder}
            blockAt={blockAt(pattern)}
            time={sweep.time}
            toolbar={
              <>
                <button
                  type="button"
                  aria-pressed={ladder}
                  onClick={() => setLadder((v) => !v)}
                  className={cx(
                    'rounded-[var(--radius-control)] border px-2.5 py-1 text-xs transition-colors',
                    ladder ? 'border-ice/40 bg-ice/10 text-ice' : 'border-hairline text-pearl-3 hover:text-pearl',
                  )}
                >
                  Diagramma a scala
                </button>
                <SweepControls sweep={sweep} />
              </>
            }
          />
        </Panel>

        <div className="grid gap-5 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <Panel eyebrow="Dove nasce" title="Il meccanismo">
            <ConductionMap spec={spec} site={pattern.site} time={sweep.time} />
            <p className="mt-4 text-sm leading-relaxed text-pearl-2">{pattern.mechanism}</p>
          </Panel>
          <div className="flex min-w-0 flex-col gap-5">
            <Panel eyebrow="Misure sul tracciato" title="Che cosa leggerebbe un lettore attento">
              <FactsTable facts={facts} />
            </Panel>
            <Panel eyebrow="Criteri" title="Come si riconosce">
              <ul className="flex flex-col gap-3">
                {pattern.criteria.map((c, i) => (
                  <li key={i} className="flex gap-3 text-sm leading-relaxed text-pearl">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-ice" aria-hidden />
                    <span>
                      {c.text}{' '}
                      <span className="ml-1 inline-flex flex-wrap gap-1 align-middle">
                        {c.sources.map((s, j) => (
                          <Cite key={j} sourceId={s.sourceId} locator={s.locator} />
                        ))}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              {pattern.tips.length ? (
                <div className="mt-5 border-t border-hairline pt-4">
                  <div className="eyebrow mb-2">Consigli di lettura</div>
                  <ul className="flex flex-col gap-2">
                    {pattern.tips.map((t, i) => (
                      <li key={i} className="text-sm leading-relaxed text-pearl-2">
                        {t}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </Panel>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={onPractise}>
            Mettiti alla prova: {groupTitle(pattern.group).toLowerCase()}
            <ArrowRight className="size-4" aria-hidden />
          </Button>
          <Link
            href={`/argomenti/${pattern.topicId}`}
            className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-hairline bg-surface-2 px-4 text-sm text-pearl hover:bg-surface-3"
          >
            <BookOpen className="size-4" aria-hidden />
            Scheda: {topicTitle}
          </Link>
        </div>
      </div>
    </div>
  );
}

function FactsTable({ facts: f }: { facts: EcgFacts }) {
  const rhythm = READING_STEPS.find((s) => s.id === 'rhythm')!.options!.find((o) => o.value === f.regularity)!.label;
  const rows: [string, ReactNode][] = [
    ['Frequenza ventricolare', `${f.ventricularRate} al minuto`],
    [
      'Attività atriale',
      f.atrial === 'fibrillation'
        ? 'Fibrillazione: nessuna onda P'
        : `${f.atrial === 'flutter' ? 'Onde F' : 'Onde P'} a ${f.atrialRate} al minuto`,
    ],
    ['Intervalli R–R', rhythm],
    ['PR', f.pr.length ? `${f.pr.join(' → ')} ms` : 'Non misurabile'],
    ['QRS', `${f.qrs} ms`],
    ['QT e QTc', f.qt && f.qtc ? `${f.qt} e ${f.qtc} ms` : 'Non calcolati: R–R variabili o complessi ventricolari'],
    ['Asse del QRS', `${f.axis}°`],
    [
      'Sulla striscia',
      [
        `${f.conducted} battiti condotti`,
        f.ectopic ? `${f.ectopic} ventricolari o di scappamento` : null,
        f.blocked ? `${f.blocked} onde P non condotte` : null,
      ]
        .filter(Boolean)
        .join(', '),
    ],
  ];
  return (
    <>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex flex-col gap-0.5 border-b border-hairline pb-2">
            <dt className="text-xs text-pearl-3">{k}</dt>
            <dd className="tabular text-sm text-pearl">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs leading-relaxed text-pearl-3">
        Misure del modello sui 10 secondi disegnati; il QTc usa la formula di Bazett{' '}
        <Cite sourceId="src.aha_ecg_2009_qt" />.
      </p>
    </>
  );
}

/* ───────────── Guided reading ───────────── */

const OUTCOME: Record<Outcome, { label: string; tone: 'ok' | 'warn' | 'critical' | 'neutral' }> = {
  correct: { label: 'Corretto', tone: 'ok' },
  partial: { label: 'Quasi', tone: 'warn' },
  wrong: { label: 'Non corretto', tone: 'critical' },
  skipped: { label: 'Saltato', tone: 'neutral' },
};

function OutcomeIcon({ outcome }: { outcome: Outcome }) {
  if (outcome === 'correct') return <Check className="size-3.5 text-ok" aria-label="corretto" />;
  if (outcome === 'partial') return <CircleHelp className="size-3.5 text-warn" aria-label="quasi" />;
  if (outcome === 'wrong') return <X className="size-3.5 text-critical" aria-label="non corretto" />;
  return <span className="text-xs text-pearl-3">—</span>;
}

const fmtScore = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 1 });

function Reading({
  seed,
  group,
  onGroup,
  onNext,
  onExplore,
  marks,
}: {
  seed: number;
  group: EcgLabGroup | null;
  onGroup: (g: EcgLabGroup | null) => void;
  onNext: () => void;
  onExplore: (patternId: string, values: ParamValues) => void;
  marks: Record<string, ReviewMark>;
}) {
  const kase = useMemo(() => readingCase(seed, group ? [group] : undefined), [seed, group]);
  const pattern = ECG_PATTERN_BY_ID.get(kase.patternId)!;
  const spec: EcgSpec = useMemo(() => specFor(pattern, kase.values, { seed: kase.seed }), [pattern, kase]);
  const [answers, setAnswers] = useState<ReadingAnswers>({});
  const [checked, setChecked] = useState<StepId[]>([]);
  const [index, setIndex] = useState(0);
  const [lead, setLead] = useState<Lead>('II');
  const [revealed, setRevealed] = useState(false);
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const sweep = useSweep(revealed);

  const result: ReadingResult = useMemo(
    () => gradeReading(kase.patternId, kase.values, kase.seed, answers)!,
    [kase, answers],
  );
  const finished = checked.length === READING_STEPS.length;
  const step = READING_STEPS[Math.min(index, READING_STEPS.length - 1)]!;
  const stepResult = (id: StepId) => result.steps.find((s) => s.step === id)!;

  const submit = async (all: ReadingAnswers) => {
    setSaved('saving');
    try {
      await api('/ecg/readings', {
        body: { patternId: kase.patternId, values: kase.values, seed: kase.seed, answers: all },
      });
      setSaved('saved');
    } catch (e) {
      setSaved('error');
      setSaveError(errorMessage(e));
    }
  };

  const check = (skip = false) => {
    const next = skip ? { ...answers, [step.id]: null } : answers;
    if (skip) setAnswers(next);
    const done = [...checked, step.id];
    setChecked(done);
    if (done.length === READING_STEPS.length) void submit(next);
  };

  const answered = (id: StepId) => answers[id] !== undefined && answers[id] !== null && answers[id] !== '';

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-pearl-3">Quadri:</span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Quadri da leggere">
          {[{ id: null, title: 'Tutti' }, ...ECG_LAB_GROUPS].map((g) => (
            <button
              key={g.id ?? 'all'}
              type="button"
              role="radio"
              aria-checked={group === g.id}
              onClick={() => onGroup(g.id as EcgLabGroup | null)}
              className={cx(
                'rounded-full border px-3 py-1 text-xs transition-colors',
                group === g.id ? 'border-ice/40 bg-ice/10 text-ice' : 'border-hairline text-pearl-2 hover:text-pearl',
              )}
            >
              {g.title}
            </button>
          ))}
        </div>
        <Button size="sm" className="ml-auto" onClick={onNext}>
          <Shuffle className="size-4" aria-hidden />
          Nuovo tracciato
        </Button>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <Paper spec={spec} rhythmLead={lead} caption={`ECG sintetico didattico · tracciato n. ${seed}`} />
          <Panel
            eyebrow="Striscia del ritmo"
            title={revealed ? 'Ogni impulso, nel diagramma a scala' : 'Misura con il compasso'}
          >
            <RhythmStrip
              spec={spec}
              lead={lead}
              onLeadChange={setLead}
              ladder={revealed}
              blockAt={blockAt(pattern)}
              time={revealed ? sweep.time : null}
              toolbar={revealed ? <SweepControls sweep={sweep} /> : null}
            />
          </Panel>
          {revealed ? (
            <Panel eyebrow="Dove nasce" title={pattern.title}>
              <div className="grid gap-5 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
                <ConductionMap spec={spec} site={pattern.site} time={sweep.time} />
                <div className="flex flex-col gap-3 text-sm leading-relaxed text-pearl-2">
                  <p>{pattern.mechanism}</p>
                  <ul className="flex flex-col gap-2">
                    {pattern.criteria.map((c, i) => (
                      <li key={i} className="text-pearl">
                        {c.text}{' '}
                        {c.sources.map((s, j) => (
                          <Cite key={j} sourceId={s.sourceId} locator={s.locator} />
                        ))}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Panel>
          ) : null}
        </div>

        <aside className="flex flex-col gap-4 xl:sticky xl:top-4 xl:self-start" aria-label="Lettura guidata">
          <ol className="flex gap-1.5" aria-label="Avanzamento">
            {READING_STEPS.map((s, i) => {
              const done = checked.includes(s.id);
              const o = done ? stepResult(s.id).outcome : null;
              return (
                <li key={s.id} className="flex-1">
                  <button
                    type="button"
                    disabled={!done && i !== checked.length}
                    onClick={() => setIndex(i)}
                    title={s.title}
                    aria-label={`${i + 1}. ${s.title}${o ? `: ${OUTCOME[o].label}` : ''}`}
                    aria-current={i === index ? 'step' : undefined}
                    className={cx(
                      'h-1.5 w-full rounded-full transition-colors',
                      o === 'correct' && 'bg-ok',
                      o === 'partial' && 'bg-warn',
                      o === 'wrong' && 'bg-critical',
                      o === 'skipped' && 'bg-pearl-3',
                      !o && (i === index ? 'bg-ice' : 'bg-white/10'),
                    )}
                  />
                </li>
              );
            })}
          </ol>

          {!finished || index < READING_STEPS.length ? (
            <StepCard
              key={step.id}
              n={READING_STEPS.indexOf(step) + 1}
              stepId={step.id}
              value={answers[step.id] ?? null}
              onChange={(v) => setAnswers((a) => ({ ...a, [step.id]: v }))}
              done={checked.includes(step.id)}
              canCheck={answered(step.id)}
              onCheck={() => check()}
              onSkip={() => check(true)}
              onNext={() => setIndex((i) => i + 1)}
              last={READING_STEPS.indexOf(step) === READING_STEPS.length - 1}
              result={checked.includes(step.id) ? stepResult(step.id) : null}
            />
          ) : null}

          {finished && index >= READING_STEPS.length ? (
            <section className="panel flex flex-col gap-4 p-5 animate-rise" aria-label="Esito della lettura">
              <div>
                <div className="eyebrow">Esito</div>
                <div className="mt-1 font-serif text-4xl text-pearl">
                  {fmtScore(result.score)} <span className="text-xl text-pearl-3">su {result.max}</span>
                </div>
              </div>
              <div>
                <div className="text-xs text-pearl-3">Era</div>
                <div className="text-base font-medium text-pearl">{pattern.title}</div>
                <ReviewBadge mark={marks[`lab.${pattern.id}`] ?? null} short className="mt-1.5" />
              </div>
              <ul className="flex flex-col gap-1.5">
                {result.steps.map((s) => (
                  <li key={s.step} className="flex items-center justify-between gap-3 text-sm">
                    <button
                      type="button"
                      className="text-left text-pearl-2 hover:text-pearl"
                      onClick={() => setIndex(READING_STEPS.findIndex((x) => x.id === s.step))}
                    >
                      {READING_STEPS.find((x) => x.id === s.step)!.title}
                    </button>
                    <OutcomeIcon outcome={s.outcome} />
                  </li>
                ))}
              </ul>
              <p className="text-xs text-pearl-3" aria-live="polite">
                {saved === 'saving'
                  ? 'Salvataggio nei tuoi progressi…'
                  : saved === 'saved'
                    ? 'Salvata nei tuoi progressi.'
                    : saved === 'error'
                      ? `Non salvata: ${saveError}`
                      : null}
              </p>
              <div className="flex flex-col gap-2">
                {!revealed ? (
                  <Button variant="primary" onClick={() => setRevealed(true)}>
                    <Eye className="size-4" aria-hidden />
                    Rivedi con diagramma e mappa
                  </Button>
                ) : null}
                <Button onClick={onNext}>
                  <Shuffle className="size-4" aria-hidden />
                  Nuovo tracciato
                </Button>
                <Button variant="ghost" onClick={() => onExplore(pattern.id, kase.values)}>
                  Apri questo quadro in Esplora
                  <ArrowRight className="size-4" aria-hidden />
                </Button>
              </div>
            </section>
          ) : null}
          {finished && index < READING_STEPS.length ? (
            <Button variant="secondary" onClick={() => setIndex(READING_STEPS.length)}>
              Torna all’esito
            </Button>
          ) : null}
          <Notice>
            Tracciato sintetico generato dal modello: frequenze, intervalli e asse sono misurati sul disegno, non su un
            paziente.
          </Notice>
        </aside>
      </div>
    </div>
  );
}

function StepCard({
  n,
  stepId,
  value,
  onChange,
  done,
  canCheck,
  onCheck,
  onSkip,
  onNext,
  last,
  result,
}: {
  n: number;
  stepId: StepId;
  value: string | number | null;
  onChange: (v: string | number | null) => void;
  done: boolean;
  canCheck: boolean;
  onCheck: () => void;
  onSkip: () => void;
  onNext: () => void;
  last: boolean;
  result: ReadingResult['steps'][number] | null;
}) {
  const step = READING_STEPS.find((s) => s.id === stepId)!;
  const options =
    stepId === 'diagnosis'
      ? ECG_LAB_GROUPS.map((g) => ({
          group: g.title,
          options: ECG_PATTERNS.filter((p) => p.group === g.id).map((p) => ({ value: p.id, label: p.title })),
        }))
      : step.options
        ? [{ group: null, options: step.options }]
        : null;

  return (
    <section className="panel flex flex-col gap-4 p-5" aria-labelledby={`step-${stepId}`}>
      <div>
        <div className="eyebrow">
          Passo {n} di {READING_STEPS.length} · {step.title}
        </div>
        <h3 id={`step-${stepId}`} className="mt-1 text-lg font-medium text-pearl">
          {step.question}
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-pearl-3">{step.how}</p>
      </div>

      {stepId === 'rate' ? (
        <label className="flex items-center gap-2">
          <input
            type="number"
            inputMode="numeric"
            min={10}
            max={300}
            disabled={done}
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && canCheck && !done) onCheck();
            }}
            aria-label="Frequenza ventricolare"
            className="w-28 rounded-[var(--radius-control)] border border-hairline-strong bg-canvas/60 px-3 py-2 text-lg tabular text-pearl outline-none focus:border-ice/60"
          />
          <span className="text-sm text-pearl-2">al minuto</span>
        </label>
      ) : (
        <div role="radiogroup" aria-labelledby={`step-${stepId}`} className="flex flex-col gap-3">
          {options!.map((block, bi) => (
            <div key={bi} className="flex flex-col gap-1.5">
              {block.group ? <div className="text-[11px] text-pearl-3">{block.group}</div> : null}
              {block.options.map((o) => {
                const selected = value === o.value;
                const isExpected = done && result?.expected === o.label;
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={done}
                    onClick={() => onChange(o.value)}
                    className={cx(
                      'rounded-[var(--radius-control)] border px-3 py-2 text-left text-sm transition-colors disabled:cursor-default',
                      selected && !done && 'border-ice/50 bg-ice/10 text-pearl',
                      selected && done && result?.outcome === 'correct' && 'border-ok/50 bg-ok/10 text-pearl',
                      selected && done && result?.outcome === 'partial' && 'border-warn/50 bg-warn/10 text-pearl',
                      selected && done && result?.outcome === 'wrong' && 'border-critical/50 bg-critical/10 text-pearl',
                      !selected && isExpected && 'border-ok/40 text-pearl',
                      !selected &&
                        !isExpected &&
                        'border-hairline text-pearl-2 enabled:hover:border-hairline-strong enabled:hover:text-pearl',
                    )}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {result ? (
        <div
          className="flex flex-col gap-2 rounded-[var(--radius-card)] border border-hairline bg-white/[0.03] p-3 animate-fade-in"
          aria-live="polite"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={OUTCOME[result.outcome].tone}>{OUTCOME[result.outcome].label}</Badge>
            {result.outcome !== 'correct' ? (
              <span className="text-xs text-pearl-2">Risposta attesa: {result.expected}</span>
            ) : null}
          </div>
          <p className="text-sm leading-relaxed text-pearl-2">{result.explanation}</p>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {!done ? (
          <>
            <Button variant="primary" disabled={!canCheck} onClick={onCheck}>
              Verifica
            </Button>
            <Button variant="ghost" onClick={onSkip}>
              Non lo so
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={onNext}>
            {last ? 'Vedi l’esito' : 'Avanti'}
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        )}
      </div>
    </section>
  );
}
