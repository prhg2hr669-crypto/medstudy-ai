'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Eye, LoaderCircle, MousePointerClick, Pause, Play, RotateCcw, ScanHeart, Table2, Tags, Volume2, VolumeX, Waves } from 'lucide-react';
import type { SceneAction } from '@medstudy/ai';
import { STRUCTURE_BY_ID } from '@medstudy/content/anatomy';
import {
  DEFAULT_PARAMS,
  EXPERIMENTS,
  MODEL_ABOUT,
  PATHOLOGIES,
  PHASES,
  PHASE_LABELS_IT,
  mergeParams,
  type CardioParams,
  type Phase,
} from '@medstudy/physio';
import type { ReviewMark } from '@/lib/review';
import { ProfessorChat } from '@/components/professor/ProfessorChat';
import { computeBeat, heartSoundTimes, phaseStart, sampleAt, type Beat } from '@/components/heart/beat';
import { BeatClock, useClockLoop } from '@/components/heart/clock';
import { BeatMetricsPanel, PHASE_SHORT, PVLoop, WiggersDiagram, displayOffset, displayPhases } from '@/components/heart/CycleCharts';
import { heartSound, unlockAudio } from '@/components/heart/sounds';
import { StructureInfo } from '@/components/heart/StructureInfo';
import { VIEW_LABELS, type SceneView, type ViewName } from '@/components/heart/views';
import { EducationalOnly, LinkButton, Notice, PageHeader, Panel, PrototypeBadge, ReviewBadge, cx } from '@/components/ui';

const HeartScene = dynamic(() => import('@/components/heart/HeartScene'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center gap-2 text-sm text-pearl-3">
      <LoaderCircle className="size-4 animate-spin" aria-hidden /> Carico il cuore 3D…
    </div>
  ),
});

type Diagram = 'wiggers' | 'pv_loop' | 'ecg';
interface Config {
  pathology: string | null;
  /** Experiment control id → value chosen by the student. */
  values: Record<string, number>;
}

const SPEEDS = [0.1, 0.25, 0.5, 1] as const;
const fmt = (v: number, digits = 0) => v.toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** What happens in each phase (textbook summary, draft for review). */
const PHASE_NOTES: Record<Phase, string> = {
  atrial_systole:
    'Gli atri si contraggono e completano il riempimento dei ventricoli (onda a). Valvole atrioventricolari aperte, semilunari chiuse.',
  isovolumetric_contraction:
    'Mitrale e tricuspide si sono appena chiuse (S1). I ventricoli si contraggono a volume costante: la pressione sale rapidamente.',
  rapid_ejection: 'La pressione ventricolare supera quella aortica: la valvola aortica si apre e il volume ventricolare cala in fretta.',
  reduced_ejection: 'L’eiezione rallenta mentre i ventricoli iniziano a ripolarizzarsi (onda T); la pressione aortica comincia a scendere.',
  isovolumetric_relaxation:
    'La valvola aortica si chiude (S2, incisura dicrota). La pressione ventricolare crolla senza che il volume cambi.',
  rapid_filling: 'La pressione ventricolare scende sotto quella atriale: la mitrale si apre e il ventricolo si riempie rapidamente.',
  diastasis: 'Riempimento lento: pressioni di atrio e ventricolo quasi uguali. È la fase che si accorcia per prima quando la frequenza sale.',
};

const VALVES: { key: 'mitral' | 'tricuspid' | 'aortic' | 'pulmonary'; label: string }[] = [
  { key: 'mitral', label: 'Mitrale' },
  { key: 'aortic', label: 'Aortica' },
  { key: 'tricuspid', label: 'Tricuspide' },
  { key: 'pulmonary', label: 'Polmonare' },
];

function paramsFor(config: Config): CardioParams {
  let p = mergeParams(DEFAULT_PARAMS, PATHOLOGIES.find((x) => x.id === config.pathology)?.patch ?? {});
  for (const e of EXPERIMENTS) {
    const v = config.values[e.control.id];
    if (v !== undefined) p = mergeParams(p, e.control.set(v, p));
  }
  return p;
}

let NORMAL: Beat | null = null;
/** The healthy reference beat, computed once per page load. */
function normalBeat(): Beat {
  NORMAL ??= computeBeat({});
  return NORMAL;
}
const isDefault = (c: Config) => !c.pathology && Object.keys(c.values).length === 0;
const beatFor = (c: Config) => (isDefault(c) ? normalBeat() : computeBeat(paramsFor(c)));

interface Initial {
  selected: string | null;
  isolated: string[] | null;
  view: SceneView | null;
  phase: Phase | null;
  diagram: { id: Diagram; nonce: number } | null;
}

/** Scene set-up requested by the URL (topic links use the same whitelisted actions as the professor). */
function initialFrom(actions: SceneAction[]): Initial {
  const out: Initial = { selected: null, isolated: null, view: null, phase: null, diagram: null };
  for (const a of actions) {
    if (a.type === 'highlight') {
      out.selected = a.structureId;
      out.view = { focus: a.structureId, nonce: 1 };
    } else if (a.type === 'isolate') out.isolated = [...a.structureIds];
    else if (a.type === 'set_view') out.view = { name: a.view, nonce: 1 };
    else if (a.type === 'play_phase') out.phase = a.phase;
    else if (a.type === 'open_diagram') out.diagram = { id: a.diagram, nonce: 1 };
  }
  return out;
}

export function HeartLab({
  topicId,
  topicTitle,
  initialActions,
  cardTopics,
  modelReview,
  structureMarks,
}: {
  topicId?: string;
  topicTitle?: string;
  initialActions: SceneAction[];
  cardTopics: Record<string, string>;
  /** Medical review of the physiological model and of the anatomy descriptions. */
  modelReview: ReviewMark | null;
  structureMarks: Record<string, ReviewMark>;
}) {
  const [init] = useState(() => initialFrom(initialActions));
  const [config, setConfig] = useState<Config>({ pathology: null, values: {} });
  const [beat, setBeat] = useState<Beat>(() => normalBeat());
  const [clock] = useState(() => {
    const c = new BeatClock();
    const b = normalBeat();
    c.setPeriod(b.period);
    c.set(init.phase ? phaseStart(b, init.phase) + 0.001 : displayOffset(b));
    if (init.phase) c.pause();
    return c;
  });
  const [playing, setPlaying] = useState(!init.phase);
  const [speed, setSpeed] = useState(0.25);
  const [pausedPhase, setPausedPhase] = useState<Phase | null>(init.phase);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<string | null>(init.selected);
  const [isolated, setIsolated] = useState<string[] | null>(init.isolated);
  const [view, setView] = useState<SceneView | null>(init.view);
  const [ghost, setGhost] = useState(true);
  const [flow, setFlow] = useState(true);
  const [labels, setLabels] = useState(true);
  const [sound, setSound] = useState(false);
  const [table, setTable] = useState(false);
  const [diagram, setDiagram] = useState(init.diagram);
  const commitTimer = useRef<number | null>(null);

  useClockLoop(clock);
  const params = useMemo(() => paramsFor(config), [config]);
  const normal = normalBeat();

  /* Recompute the beat for a new configuration (≈150 ms, off the input event). */
  const apply = useCallback(
    (next: Config) => {
      setConfig(next);
      setBusy(true);
      window.setTimeout(() => {
        const b = beatFor(next);
        clock.setPeriod(b.period);
        setBeat(b);
        setDraft({});
        setBusy(false);
      }, 16);
    },
    [clock],
  );

  const togglePlay = useCallback(() => {
    if (clock.playing) {
      clock.pause();
      setPlaying(false);
      setPausedPhase(sampleAt(beat, clock.t).phase);
    } else {
      clock.play();
      setPlaying(true);
      setPausedPhase(null);
    }
  }, [clock, beat]);

  const jumpTo = useCallback(
    (phase: Phase) => {
      clock.set(phaseStart(beat, phase) + 0.001);
      clock.pause();
      setPlaying(false);
      setPausedPhase(phase);
    },
    [clock, beat],
  );

  const scrub = useCallback(
    (t: number) => {
      clock.set(t);
      clock.pause();
      setPlaying(false);
      setPausedPhase(sampleAt(beat, t).phase);
    },
    [clock, beat],
  );

  /* Space bar plays and pauses, unless the student is typing. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.code !== 'Space' || el?.closest('input, textarea, select, button, [contenteditable="true"]')) return;
      e.preventDefault();
      togglePlay();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay]);

  /* Heart sounds at the model's valve closures while the beat plays. */
  useEffect(() => {
    if (!sound) return;
    const hs = heartSoundTimes(beat);
    const sounds = [
      { t: hs.s1, kind: 's1' as const },
      { t: hs.s2, kind: 's2' as const },
    ];
    let prev: number | null = null;
    return clock.subscribe((t) => {
      if (prev !== null && clock.playing) {
        let step = t - prev;
        if (step < 0) step += beat.period;
        if (step < 0.1) {
          for (const s of sounds) {
            if (s.t === null) continue;
            const d = (((s.t - prev) % beat.period) + beat.period) % beat.period;
            if (d > 0 && d <= step) heartSound(s.kind);
          }
        }
      }
      prev = t;
    });
  }, [sound, clock, beat]);

  /* Bring a requested diagram into view. */
  useEffect(() => {
    if (!diagram) return;
    const el = document.getElementById(`diagram-${diagram.id === 'ecg' ? 'wiggers' : diagram.id}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [diagram]);

  const onAction = useCallback(
    (a: SceneAction): boolean => {
      switch (a.type) {
        case 'highlight':
          setIsolated(null);
          setSelected(a.structureId);
          setView({ focus: a.structureId, nonce: Date.now() });
          return true;
        case 'isolate':
          setIsolated([...a.structureIds]);
          setView({ name: 'hero', nonce: Date.now() });
          return true;
        case 'set_view':
          setView({ name: a.view, nonce: Date.now() });
          return true;
        case 'play_phase':
          jumpTo(a.phase);
          return true;
        case 'set_param': {
          const e = EXPERIMENTS.find((x) => x.id === a.experimentId);
          if (!e) return false;
          apply({ ...config, values: { ...config.values, [e.control.id]: clamp(a.value, e.control.min, e.control.max) } });
          return true;
        }
        case 'open_diagram':
          setDiagram({ id: a.diagram, nonce: Date.now() });
          return true;
        default:
          return false;
      }
    },
    [apply, config, jumpTo],
  );

  const pathology = PATHOLOGIES.find((p) => p.id === config.pathology) ?? null;
  const selection = useMemo(
    () => ({
      struttura: selected ? STRUCTURE_BY_ID.get(selected)?.names.it : null,
      fase: pausedPhase ? PHASE_LABELS_IT[pausedPhase] : null,
      patologia: pathology?.title ?? null,
      parametri: { fc: params.hr, emax: params.lv.emax, resistenze: params.systemic.rSys, volumeStressed: params.stressedVolume },
      risultati: {
        fe: Math.round(beat.metrics.ef * 100),
        gittataSistolica: Math.round(beat.metrics.sv),
        gittataCardiaca: Number(beat.metrics.co.toFixed(1)),
        pam: Math.round(beat.metrics.map),
      },
    }),
    [selected, pausedPhase, pathology, params, beat],
  );

  const commitSlider = (id: string, value: number) => {
    setDraft((d) => ({ ...d, [id]: value }));
    if (commitTimer.current) window.clearTimeout(commitTimer.current);
    commitTimer.current = window.setTimeout(() => apply({ ...config, values: { ...config.values, [id]: value } }), 280);
  };

  return (
    <>
      <PageHeader
        eyebrow="HeartLab"
        title="Il ciclo cardiaco, dal vivo."
        description="Un cuore 3D ricostruito da un atlante anatomico reale, mosso da un modello fisiologico: volumi, valvole, conduzione e flussi seguono lo stesso orologio dei diagrammi. Cambia un parametro e guarda cosa succede."
        actions={
          <>
            <PrototypeBadge>Modello didattico</PrototypeBadge>
            <ReviewBadge mark={modelReview} />
            <LinkButton href="/heartlab/ecg" size="sm">
              <Activity className="size-4" aria-hidden /> Laboratorio ECG
            </LinkButton>
            <LinkButton href="/heartlab/eco" size="sm">
              <ScanHeart className="size-4" aria-hidden /> Piani ecocardiografici
            </LinkButton>
          </>
        }
      />
      {topicTitle ? (
        <Notice className="mb-4">
          Stai studiando <span className="text-pearl">{topicTitle}</span>: la scena è già impostata sull’argomento. Chiedi al Professore qui sotto se
          qualcosa non ti è chiaro.
        </Notice>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="panel overflow-hidden" aria-label="Cuore 3D">
          <div className="relative h-[min(66vh,600px)] min-h-[360px] bg-[radial-gradient(ellipse_at_50%_40%,rgb(88_213_232/0.08),transparent_60%)]">
            <HeartScene
              beat={beat}
              clock={clock}
              selected={selected}
              onSelect={setSelected}
              isolated={isolated}
              ghost={ghost}
              flow={flow}
              labels={labels ? 'selected' : 'none'}
              view={view}
              className="absolute inset-0"
            />
            <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
              <Toggle on={ghost} onClick={() => setGhost((g) => !g)} icon={<Eye className="size-3.5" aria-hidden />} label="Interno" title="Camere trasparenti: mostra valvole e sistema di conduzione" />
              <Toggle on={flow} onClick={() => setFlow((f) => !f)} icon={<Waves className="size-3.5" aria-hidden />} label="Flusso" title="Il sangue in movimento: ogni goccia vale circa 1 mL. In ambra quello che torna indietro da una valvola che perde" />
              <Toggle on={labels} onClick={() => setLabels((l) => !l)} icon={<Tags className="size-3.5" aria-hidden />} label="Etichette" title="Nome della struttura selezionata" />
              <Toggle
                on={sound}
                onClick={() => {
                  if (!sound) unlockAudio();
                  setSound((s) => !s);
                }}
                icon={sound ? <Volume2 className="size-3.5" aria-hidden /> : <VolumeX className="size-3.5" aria-hidden />}
                label="Toni"
                title="S1 e S2 sintetizzati alla chiusura delle valvole nel modello"
              />
            </div>
            <div className="absolute right-3 bottom-7 flex flex-wrap justify-end gap-1 sm:top-3 sm:bottom-auto">
              {(Object.keys(VIEW_LABELS) as Exclude<ViewName, 'hero'>[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  title={VIEW_LABELS[v].label}
                  aria-label={VIEW_LABELS[v].label}
                  onClick={() => setView({ name: v, nonce: Date.now() })}
                  className="rounded-[var(--radius-control)] border border-hairline bg-canvas/70 px-2 py-1 text-[11px] text-pearl-2 backdrop-blur hover:border-ice/40 hover:text-pearl"
                >
                  {VIEW_LABELS[v].short}
                </button>
              ))}
              <button
                type="button"
                title="Vista iniziale"
                aria-label="Vista iniziale"
                onClick={() => setView({ name: 'hero', nonce: Date.now() })}
                className="rounded-[var(--radius-control)] border border-hairline bg-canvas/70 px-2 py-1 text-pearl-2 backdrop-blur hover:border-ice/40 hover:text-pearl"
              >
                <RotateCcw className="size-3" aria-hidden />
              </button>
            </div>
            {isolated ? (
              <button
                type="button"
                onClick={() => setIsolated(null)}
                className="absolute top-12 left-1/2 -translate-x-1/2 rounded-full border border-ice/40 bg-canvas/85 px-3 py-1.5 text-xs text-pearl backdrop-blur hover:bg-canvas"
              >
                Mostra tutto il cuore
              </button>
            ) : null}
          </div>
          <Transport beat={beat} clock={clock} playing={playing} speed={speed} onToggle={togglePlay} onSpeed={(s) => {
            clock.setSpeed(s);
            setSpeed(s);
          }} onScrub={scrub} />
        </section>

        <aside className="flex flex-col gap-4">
          <Panel eyebrow="Adesso nel ciclo" title={<LivePhaseTitle beat={beat} clock={clock} />}>
            <LiveReadout beat={beat} clock={clock} />
          </Panel>
          <section className="panel p-5">
            {selected ? (
              <StructureInfo id={selected} onClose={() => setSelected(null)} links="anatomy" compact review={structureMarks[selected] ?? null} />
            ) : (
              <div className="flex gap-3 text-sm text-pearl-3">
                <MousePointerClick className="mt-0.5 size-4 shrink-0 text-ice" aria-hidden />
                <p>
                  Clicca una struttura del cuore per vederne nome, rapporti e ruolo nel ciclo. Doppio clic per avvicinarti; trascina per ruotare.
                </p>
              </div>
            )}
          </section>
        </aside>
      </div>

      <PhaseStrip beat={beat} clock={clock} onJump={jumpTo} />

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div id="diagram-wiggers" className={cx('rounded-[var(--radius-panel)] transition-shadow', diagram && diagram.id !== 'pv_loop' && 'ring-1 ring-ice/40')}>
          <Panel
            eyebrow="Pressioni, volume, ECG, toni"
            title="Diagramma di Wiggers"
            actions={
              <button
                type="button"
                onClick={() => setTable((t) => !t)}
                aria-pressed={table}
                className={cx('inline-flex items-center gap-1.5 rounded-[var(--radius-control)] px-2 py-1 text-xs', table ? 'bg-ice/10 text-ice' : 'text-pearl-3 hover:text-pearl')}
              >
                <Table2 className="size-3.5" aria-hidden /> Tabella
              </button>
            }
          >
            <WiggersDiagram beat={beat} clock={clock} onScrub={scrub} table={table} />
            <p className="mt-3 text-xs text-pearl-3">
              I numeri in alto sono le fasi (vedi sotto il cuore). Passa sopra il diagramma per leggere i valori; clicca o trascina per portare il cuore in
              quell’istante.
            </p>
          </Panel>
        </div>
        <div className="flex flex-col gap-6">
          <div id="diagram-pv_loop" className={cx('rounded-[var(--radius-panel)]', diagram?.id === 'pv_loop' && 'ring-1 ring-ice/40')}>
            <Panel eyebrow="Ventricolo sinistro" title="Loop pressione–volume">
              <PVLoop beat={beat} clock={clock} />
            </Panel>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel
          eyebrow="Parametri e patologie"
          title="Cambia la fisiologia"
          actions={
            busy ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-pearl-3">
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> Ricalcolo il battito…
              </span>
            ) : !isDefault(config) ? (
              <button type="button" onClick={() => apply({ pathology: null, values: {} })} className="inline-flex items-center gap-1.5 text-xs text-ice hover:underline">
                <RotateCcw className="size-3.5" aria-hidden /> Torna al normale
              </button>
            ) : null
          }
        >
          <div className="flex flex-col gap-4">
            {EXPERIMENTS.map((e) => {
              const c = e.control;
              const value = draft[c.id] ?? c.get(params);
              const base = c.get(DEFAULT_PARAMS);
              return (
                <label key={e.id} className="flex flex-col gap-1.5">
                  <span className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="text-pearl-2">{c.label}</span>
                    <span className="shrink-0 text-pearl">
                      {fmt(value, c.step < 1 ? (c.step < 0.1 ? 2 : 1) : 0)} <span className="text-xs text-pearl-3">{c.unit}</span>
                    </span>
                  </span>
                  <input
                    type="range"
                    min={c.min}
                    max={c.max}
                    step={c.step}
                    value={value}
                    onChange={(ev) => commitSlider(c.id, Number(ev.target.value))}
                    className="w-full accent-[#58d5e8]"
                  />
                  <span className="text-[11px] text-pearl-3">
                    normale: {fmt(base, c.step < 1 ? (c.step < 0.1 ? 2 : 1) : 0)} {c.unit}
                  </span>
                </label>
              );
            })}
          </div>
          <div className="mt-5">
            <div className="eyebrow mb-2">Patologie (modello semplificato)</div>
            <div className="flex flex-wrap gap-1.5">
              <Chip on={!config.pathology} onClick={() => apply({ pathology: null, values: {} })}>
                Normale
              </Chip>
              {PATHOLOGIES.map((p) => (
                <Chip key={p.id} on={config.pathology === p.id} onClick={() => apply({ pathology: p.id, values: {} })}>
                  {p.title}
                </Chip>
              ))}
            </div>
            {pathology ? (
              <div className="mt-3 rounded-[var(--radius-card)] border border-hairline bg-white/[0.03] px-3 py-2 text-sm">
                <p className="text-pearl-2">{pathology.description}</p>
                <p className="mt-1 text-xs text-pearl-3">Limite del modello: {pathology.limit}</p>
              </div>
            ) : null}
          </div>
          <div className="mt-6">
            <div className="eyebrow mb-2">Risultati del battito{isDefault(config) ? '' : ' (tra parentesi: differenza dal normale)'}</div>
            <BeatMetricsPanel beat={beat} compareTo={isDefault(config) ? null : normal} />
          </div>
        </Panel>
        <section className="panel flex flex-col p-4">
          <div className="eyebrow mb-3">Chiedi al Professore</div>
          <ProfessorChat
            environment="heartlab"
            topicId={topicId}
            selection={selection}
            onAction={onAction}
            cardTopics={cardTopics}
            compact
            className="h-[34rem]"
            suggestions={[
              'Cosa succede in questa fase?',
              'Perché la valvola aortica si apre adesso?',
              'Spiegami il loop pressione–volume',
              'Interrogami sul ciclo cardiaco',
            ]}
          />
        </section>
      </div>

      <details className="panel group mt-6 p-5">
        <summary className="cursor-pointer list-none text-lg font-medium text-pearl">
          {MODEL_ABOUT.title} <span className="ml-2 text-xs font-normal text-pearl-3">v{MODEL_ABOUT.version}</span>
          <ReviewBadge mark={modelReview} signed className="ml-2 align-middle" />
        </summary>
        <div className="mt-4 grid gap-6 text-sm leading-relaxed text-pearl-2 lg:grid-cols-2">
          <div className="flex flex-col gap-3">
            <p>{MODEL_ABOUT.summary}</p>
            <div>
              <div className="eyebrow mb-1.5">Ipotesi</div>
              <ul className="flex list-disc flex-col gap-1 pl-5">
                {MODEL_ABOUT.assumptions.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="eyebrow mb-1.5">La scena 3D</div>
              <ul className="flex list-disc flex-col gap-1 pl-5">
                <li>Geometria delle camere, delle valvole e dei muscoli papillari: atlante HuBMAP HRA (cuore maschile, dati Visible Human), CC BY 4.0.</li>
                <li>Grandi vasi, coronarie e sistema di conduzione sono schematici: posizionati sui punti di repere delle camere, non segmentati.</li>
                <li>La deformazione è una scalatura uniforme guidata dai volumi del modello: mostra quando e quanto si riempiono le camere, non come si deforma il miocardio.</li>
                <li>
                  Ogni goccia di sangue vale circa 1 mL: rossa nel cuore sinistro, azzurra nel destro, ambra se è tornata indietro da una valvola che perde.
                  Quante ce ne sono in una camera lo dicono i volumi del modello. Nei grandi vasi corrono a velocità = portata / sezione della valvola sana; in
                  una valvola stretta o che perde alla velocità data dal salto di pressione (Δp = 4v²).
                </li>
                <li>
                  Le gocce seguono percorsi calcolati nelle cavità dell’atlante, dalle vene alle arterie, come un flusso ideale. Mancano i vortici e il
                  rimescolamento: qui chi entra per primo esce per primo, nel cuore vero una parte del sangue resta e si mescola. I lembi delle valvole non si muovono.
                </li>
              </ul>
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <div>
              <div className="eyebrow mb-1.5">Limiti</div>
              <ul className="flex list-disc flex-col gap-1 pl-5">
                {MODEL_ABOUT.limits.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="eyebrow mb-1.5">Riferimenti</div>
              <ul className="flex flex-col gap-1 text-xs text-pearl-3">
                {MODEL_ABOUT.references.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              {modelReview?.state === 'approved' ? null : <p className="mt-2 text-xs text-warn">{MODEL_ABOUT.referencesNote}</p>}
            </div>
          </div>
        </div>
      </details>
      <EducationalOnly className="mt-6" />
    </>
  );
}

/* ───────────── Pieces ───────────── */

function Toggle({ on, onClick, icon, label, title }: { on: boolean; onClick: () => void; icon: React.ReactNode; label: string; title: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      title={title}
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs backdrop-blur transition-colors',
        on ? 'border-ice/40 bg-ice/10 text-ice' : 'border-hairline bg-canvas/70 text-pearl-3 hover:text-pearl',
      )}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cx(
        'rounded-full border px-3 py-1 text-xs transition-colors',
        on ? 'border-ice/50 bg-ice/10 text-ice' : 'border-hairline bg-white/[0.02] text-pearl-2 hover:border-hairline-strong hover:text-pearl',
      )}
    >
      {children}
    </button>
  );
}

function Transport({
  beat,
  clock,
  playing,
  speed,
  onToggle,
  onSpeed,
  onScrub,
}: {
  beat: Beat;
  clock: BeatClock;
  playing: boolean;
  speed: number;
  onToggle: () => void;
  onSpeed: (s: number) => void;
  onScrub: (t: number) => void;
}) {
  const thumb = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  const phases = useMemo(() => displayPhases(beat), [beat]);
  const t0 = useMemo(() => displayOffset(beat), [beat]);

  useEffect(
    () =>
      clock.subscribe((t) => {
        const tau = (((t - t0) % beat.period) + beat.period) % beat.period;
        if (thumb.current) thumb.current.style.left = `${(tau / beat.period) * 100}%`;
        if (input.current && document.activeElement !== input.current) input.current.value = String(tau);
        if (time.current) time.current.textContent = `${fmt(tau, 2)} / ${fmt(beat.period, 2)} s`;
      }),
    [clock, beat, t0],
  );

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-hairline px-4 py-3">
      <button
        type="button"
        onClick={onToggle}
        className="inline-flex size-9 items-center justify-center rounded-full bg-ice text-canvas hover:bg-[#7fe2f0]"
        aria-label={playing ? 'Metti in pausa (barra spaziatrice)' : 'Avvia (barra spaziatrice)'}
      >
        {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4 translate-x-px" aria-hidden />}
      </button>
      <div className="relative h-8 min-w-48 flex-1">
        <div className="absolute inset-x-0 top-1/2 flex h-1.5 -translate-y-1/2 gap-[2px] overflow-hidden rounded-full">
          {phases.map((p, i) => (
            <div
              key={i}
              title={PHASE_LABELS_IT[p.phase]}
              className={PHASES.indexOf(p.phase) % 2 === 0 ? 'bg-pearl-3/60' : 'bg-pearl-3/30'}
              style={{ flexGrow: p.end - p.start }}
            />
          ))}
        </div>
        <div ref={thumb} className="pointer-events-none absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ice shadow-[0_0_0_3px_rgb(8_13_22)]" />
        <input
          ref={input}
          type="range"
          min={0}
          max={beat.period}
          step={0.002}
          defaultValue={0}
          aria-label="Posizione nel ciclo cardiaco"
          onChange={(e) => onScrub((Number(e.target.value) + t0) % beat.period)}
          className="absolute inset-0 w-full cursor-pointer opacity-0"
        />
      </div>
      <span ref={time} className="w-24 text-right text-xs text-pearl-3" aria-hidden />
      <div className="flex items-center gap-0.5 rounded-[var(--radius-control)] border border-hairline p-0.5" role="group" aria-label="Velocità">
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onSpeed(s)}
            aria-pressed={speed === s}
            className={cx('rounded px-2 py-1 text-xs', speed === s ? 'bg-ice/15 text-ice' : 'text-pearl-3 hover:text-pearl')}
          >
            {fmt(s, s < 1 ? (s === 0.25 ? 2 : 1) : 0)}×
          </button>
        ))}
      </div>
    </div>
  );
}

/** Subscribes to the clock and re-renders only when the phase changes. */
function useLivePhase(beat: Beat, clock: BeatClock): Phase {
  const [phase, setPhase] = useState<Phase>(() => sampleAt(beat, clock.t).phase);
  useEffect(() => clock.subscribe((t) => setPhase(sampleAt(beat, t).phase)), [clock, beat]);
  return phase;
}

function LivePhaseTitle({ beat, clock }: { beat: Beat; clock: BeatClock }) {
  const phase = useLivePhase(beat, clock);
  return (
    <span>
      {PHASES.indexOf(phase) + 1}. {PHASE_LABELS_IT[phase]}
    </span>
  );
}

function LiveReadout({ beat, clock }: { beat: Beat; clock: BeatClock }) {
  const phase = useLivePhase(beat, clock);
  const [valves, setValves] = useState('');
  const refs = {
    plv: useRef<HTMLSpanElement>(null),
    pao: useRef<HTMLSpanElement>(null),
    pla: useRef<HTMLSpanElement>(null),
    vlv: useRef<HTMLSpanElement>(null),
  };
  const { plv, pao, pla, vlv } = refs;
  useEffect(
    () =>
      clock.subscribe((t) => {
        const s = sampleAt(beat, t);
        setValves(VALVES.map((v) => (s.valves[v.key] ? '1' : '0')).join(''));
        if (plv.current) plv.current.textContent = fmt(s.plv);
        if (pao.current) pao.current.textContent = fmt(s.pao);
        if (pla.current) pla.current.textContent = fmt(s.pla);
        if (vlv.current) vlv.current.textContent = fmt(s.vlv);
      }),
    [clock, beat, plv, pao, pla, vlv],
  );
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-relaxed text-pearl-2">{PHASE_NOTES[phase]}</p>
      <div className="grid grid-cols-2 gap-1.5">
        {VALVES.map((v, i) => {
          const open = valves[i] === '1';
          return (
            <div
              key={v.key}
              className={cx(
                'flex items-center justify-between rounded-[var(--radius-control)] border px-2.5 py-1.5 text-xs',
                open ? 'border-ice/35 bg-ice/[0.07] text-pearl' : 'border-hairline text-pearl-3',
              )}
            >
              <span>{v.label}</span>
              <span className={open ? 'text-ice' : ''}>{open ? 'aperta' : 'chiusa'}</span>
            </div>
          );
        })}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <Reading label="Ventricolo sinistro" unit="mmHg" valueRef={plv} />
        <Reading label="Aorta" unit="mmHg" valueRef={pao} />
        <Reading label="Atrio sinistro" unit="mmHg" valueRef={pla} />
        <Reading label="Volume VS" unit="mL" valueRef={vlv} />
      </dl>
    </div>
  );
}

function Reading({ label, unit, valueRef }: { label: string; unit: string; valueRef: React.RefObject<HTMLSpanElement | null> }) {
  return (
    <div>
      <dt className="text-xs text-pearl-3">{label}</dt>
      <dd className="text-pearl">
        <span ref={valueRef} className="text-lg">
          –
        </span>{' '}
        <span className="text-xs text-pearl-3">{unit}</span>
      </dd>
    </div>
  );
}

function PhaseStrip({ beat, clock, onJump }: { beat: Beat; clock: BeatClock; onJump: (p: Phase) => void }) {
  const phase = useLivePhase(beat, clock);
  return (
    <nav aria-label="Fasi del ciclo cardiaco" className="mt-4 overflow-x-auto">
      <ol className="grid min-w-[720px] grid-cols-7 gap-1.5">
        {PHASES.map((p, i) => (
          <li key={p}>
            <button
              type="button"
              onClick={() => onJump(p)}
              aria-current={phase === p ? 'step' : undefined}
              className={cx(
                'flex h-full w-full flex-col items-start gap-0.5 rounded-[var(--radius-control)] border px-3 py-2 text-left transition-colors',
                phase === p ? 'border-ice/45 bg-ice/[0.08]' : 'border-hairline bg-white/[0.02] hover:border-hairline-strong',
              )}
            >
              <span className={cx('text-[11px]', phase === p ? 'text-ice' : 'text-pearl-3')}>{i + 1}</span>
              <span className={cx('text-xs leading-snug', phase === p ? 'text-pearl' : 'text-pearl-2')}>{PHASE_SHORT[p]}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
