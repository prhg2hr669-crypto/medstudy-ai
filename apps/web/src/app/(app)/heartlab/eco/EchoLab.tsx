'use client';

import dynamic from 'next/dynamic';
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  Check,
  CircleHelp,
  Eye,
  LoaderCircle,
  MonitorUp,
  RotateCcw,
  Scissors,
  Shuffle,
  Tags,
  X,
} from 'lucide-react';
import { Cite } from '@/components/Cite';
import { EchoImage } from '@/components/echo/EchoImage';
import type { SceneSection } from '@/components/heart/views';
import { api, errorMessage } from '@/lib/api';
import {
  DEFAULT_HALF_ANGLE,
  analyzeSection,
  sectionWithCaps,
  type CapLoops,
  type SectionAnalysis,
  type Sector,
} from '@/lib/echo/image';
import type { EchoWindowId, ProbeFrame, ProbePose } from '@/lib/echo/probe';
import { ECHO_ABBR, echoName, visibleStructures } from '@/lib/echo/labels';
import { echoQuizCase, gradeEchoQuiz, type EchoOutcome, type EchoQuizResult } from '@/lib/echo/quiz';
import type { EchoScene } from '@/lib/echo/scene';
import {
  ECHO_VIEWS,
  ECHO_VIEW_BY_ID,
  ECHO_WINDOWS,
  ECHO_WINDOW_BY_ID,
  VIEW_TOLERANCE,
  nearestView,
  rigFrame,
  type EchoRig,
  type EchoViewDef,
  type EchoViewId,
} from '@/lib/echo/views';
import type { ReviewMark } from '@/lib/review';
import { Badge, Button, EducationalOnly, Notice, Panel, ReviewBadge, cx } from '@/components/ui';

const HeartScene = dynamic(() => import('@/components/heart/HeartScene'), {
  ssr: false,
  loading: () => <Loading>Carico il cuore 3D…</Loading>,
});

export type EchoStart = { mode: 'explore'; viewId: EchoViewId } | { mode: 'quiz'; seed: number };

type Mode = 'explore' | 'quiz';
interface EchoModel {
  scene: EchoScene;
  rig: EchoRig;
}
interface ExploreState {
  /** The view last chosen or found: the one the panels describe. */
  viewId: EchoViewId;
  /** The transducer, or null for the view's standard pose. */
  pose: ProbePose | null;
  depth: number;
}

/** Below this area (cm²) a structure listed for a view counts as out of the plane (as in the unit tests). */
const IN_PLANE = 0.15;

const newSeed = () => 1 + Math.floor(Math.random() * 2_000_000_000);

const fmtDeg = (v: number) => {
  const r = Math.round(v);
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)}°`;
};

/** What 0° means for each window (rotation and tilt are measured from there). */
const REFERENCE: Record<EchoWindowId, string> = {
  parasternal: 'A 0° la sonda è sull’asse lungo, con il repere verso la spalla destra.',
  apical: 'A 0° è la 4 camere, con il repere verso il letto (il lato sinistro del paziente).',
  subcostal: 'A 0° è la 4 camere sottocostale, con il repere verso il lato sinistro del paziente.',
};

const sceneSection = (
  f: ProbeFrame,
  sector: Sector,
  caps: CapLoops[],
  clip: boolean,
  align: boolean,
): SceneSection => ({
  probe: { position: f.position, beam: f.beam, lateral: f.lateral },
  depth: sector.depth,
  halfAngle: sector.halfAngle,
  clip,
  align,
  caps,
});

/** The heart model, loaded once (three.js stays out of the page's first bundle). */
function useEchoModel() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ model: EchoModel | null; failed: boolean }>({ model: null, failed: false });
  useEffect(() => {
    let live = true;
    import('@/lib/echo/load')
      .then((m) => m.loadEcho())
      .then((model) => {
        if (live) setState({ model, failed: false });
      })
      .catch(() => {
        if (live) setState({ model: null, failed: true });
      });
    return () => {
      live = false;
    };
  }, [attempt]);
  return {
    ...state,
    retry: () => {
      setState({ model: null, failed: false });
      setAttempt((a) => a + 1);
    },
  };
}

/* ───────────── The lab ───────────── */

export function EchoLab({ start, marks }: { start: EchoStart; marks: Record<string, ReviewMark> }) {
  const { model, failed, retry } = useEchoModel();
  const [mode, setMode] = useState<Mode>(start.mode);
  const [explore, setExplore] = useState<ExploreState>(() => {
    const id = start.mode === 'explore' ? start.viewId : 'plax';
    return { viewId: id, pose: null, depth: ECHO_VIEW_BY_ID.get(id)!.depth };
  });
  const [seed, setSeed] = useState(start.mode === 'quiz' ? start.seed : 0);

  useEffect(() => {
    const q = mode === 'explore' ? `vista=${explore.viewId}` : `mode=riconosci&seed=${seed}`;
    window.history.replaceState(null, '', `/heartlab/eco?${q}`);
  }, [mode, explore.viewId, seed]);

  const openView = (id: EchoViewId) => {
    setExplore({ viewId: id, pose: null, depth: ECHO_VIEW_BY_ID.get(id)!.depth });
    setMode('explore');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const practise = () => {
    setSeed(newSeed());
    setMode('quiz');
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
            ['quiz', 'Riconosci la vista'],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => (m === 'quiz' && mode !== 'quiz' ? practise() : setMode(m))}
            className={cx(
              'rounded-[calc(var(--radius-control)-2px)] px-4 py-1.5 text-sm transition-colors',
              mode === m ? 'bg-ice/15 text-ice' : 'text-pearl-2 hover:text-pearl',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {failed ? (
        <Notice tone="warn">
          <span className="flex flex-wrap items-center gap-3">
            Non riesco a caricare il modello del cuore. Controlla la connessione e riprova.
            <Button size="sm" onClick={retry}>
              <RotateCcw className="size-4" aria-hidden />
              Riprova
            </Button>
          </span>
        </Notice>
      ) : mode === 'explore' ? (
        <Explore model={model} state={explore} onChange={setExplore} onView={openView} marks={marks} />
      ) : (
        <Quiz
          key={seed}
          model={model}
          seed={seed}
          onNext={() => setSeed(newSeed())}
          onExplore={openView}
          marks={marks}
        />
      )}
      <EducationalOnly />
    </div>
  );
}

function Loading({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full min-h-40 items-center justify-center gap-2 text-sm text-pearl-3">
      <LoaderCircle className="size-4 animate-spin" aria-hidden /> {children}
    </div>
  );
}

function Toggle({
  on,
  onClick,
  icon,
  label,
  title,
}: {
  on: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
  title: string;
}) {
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
      {label}
    </button>
  );
}

/** The echo image of a pose: the section, its analysis, and the matching cut of the 3D heart. */
function useSection(model: EchoModel | null, pose: ProbePose | null, depth: number) {
  const frame = useMemo(() => (model && pose ? rigFrame(model.rig, pose) : null), [model, pose]);
  // The image follows the sliders a frame late, so dragging the probe stays fluid.
  const shownFrame = useDeferredValue(frame);
  const shownDepth = useDeferredValue(depth);
  const sector = useMemo<Sector>(() => ({ depth: shownDepth, halfAngle: DEFAULT_HALF_ANGLE }), [shownDepth]);
  const cut = useMemo(
    () => (model && shownFrame ? sectionWithCaps(model.scene, shownFrame) : null),
    [model, shownFrame],
  );
  const analysis = useMemo(() => (cut ? analyzeSection(cut.chains, sector) : null), [cut, sector]);
  return { frame: shownFrame, sector, cut, analysis };
}

/* ───────────── Explore ───────────── */

function Explore({
  model,
  state,
  onChange,
  onView,
  marks,
}: {
  model: EchoModel | null;
  state: ExploreState;
  onChange: (s: ExploreState) => void;
  onView: (id: EchoViewId) => void;
  marks: Record<string, ReviewMark>;
}) {
  const view = ECHO_VIEW_BY_ID.get(state.viewId)!;
  const standard = model?.rig.poses[state.viewId] ?? null;
  const pose = state.pose ?? standard;
  const win = ECHO_WINDOW_BY_ID.get(pose?.window ?? view.window)!;
  const [labels, setLabels] = useState(true);
  const [clip, setClip] = useState(true);
  const [align, setAlign] = useState(true);
  const [pinned, setPinned] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const highlight = hover ?? pinned;

  const { frame, sector, cut, analysis } = useSection(model, pose, state.depth);
  const section = useMemo(
    () => (frame && cut ? sceneSection(frame, sector, cut.caps, clip, align) : null),
    [frame, sector, cut, clip, align],
  );
  const near = model && pose ? nearestView(model.rig, pose) : null;
  const onStandard = !!near && near.distance <= VIEW_TOLERANCE;
  const nearDef = near ? ECHO_VIEW_BY_ID.get(near.id)! : null;

  const move = (change: Partial<ProbePose>) => {
    if (!model || !pose) return;
    const next = { ...pose, ...change };
    const found = nearestView(model.rig, next);
    // Finding a standard view by hand makes it the view the panels describe.
    onChange({ ...state, pose: next, viewId: found.distance <= VIEW_TOLERANCE ? found.id : state.viewId });
  };
  const choose = (id: EchoViewId) => {
    setPinned(null);
    onView(id);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <ViewNav current={onStandard ? near!.id : null} chosen={state.viewId} onChoose={choose} />

      <div className="flex min-w-0 flex-col gap-5">
        <header className="flex flex-col gap-2 animate-rise">
          <div className="flex flex-wrap items-center gap-2">
            <span className="eyebrow">
              Finestra {ECHO_WINDOW_BY_ID.get(view.window)!.title.toLowerCase()} · {view.abbr}
            </span>
            <ReviewBadge mark={marks[`view.${view.id}`] ?? null} short />
          </div>
          <h2 className="font-serif text-3xl text-pearl md:text-4xl">{view.title}</h2>
          <p className="max-w-3xl text-[15px] leading-relaxed text-pearl-2">{view.shows}</p>
        </header>

        <div className="grid gap-4 xl:grid-cols-2">
          <section aria-label="Immagine ecografica" className="relative">
            <EchoImage
              chains={cut?.chains ?? null}
              analysis={analysis}
              sector={sector}
              labels={labels}
              highlight={highlight}
              caption={onStandard ? nearDef!.abbr : `Finestra ${win.title.toLowerCase()}`}
              ariaLabel={imageLabel(view, analysis, onStandard)}
            />
            {!model ? (
              <div className="absolute inset-0">
                <Loading>Preparo le sezioni del cuore…</Loading>
              </div>
            ) : null}
            <div className="absolute bottom-3 left-3 flex gap-1.5">
              <Toggle
                on={labels}
                onClick={() => setLabels((l) => !l)}
                icon={<Tags className="size-3.5" aria-hidden />}
                label="Etichette"
                title="Sigle delle strutture sull’immagine"
              />
            </div>
          </section>
          <section aria-label="Il piano nel cuore 3D" className="panel relative aspect-[640/470] overflow-hidden">
            {section ? (
              <HeartScene section={section} selected={highlight} labels="none" className="absolute inset-0" />
            ) : (
              <Loading>Carico il cuore 3D…</Loading>
            )}
            <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
              <Toggle
                on={clip}
                onClick={() => setClip((c) => !c)}
                icon={<Scissors className="size-3.5" aria-hidden />}
                label="Taglio"
                title="Toglie la metà del cuore tra il piano e chi guarda l’immagine"
              />
              <Toggle
                on={align}
                onClick={() => setAlign((a) => !a)}
                icon={<MonitorUp className="size-3.5" aria-hidden />}
                label="Come sullo schermo"
                title="Gira il cuore come l’immagine ecografica, con la sonda in alto"
              />
            </div>
          </section>
        </div>

        <Panel
          eyebrow={`Sonda · finestra ${win.title.toLowerCase()}`}
          title="Muovi il trasduttore"
          actions={
            <Button
              variant="ghost"
              size="sm"
              disabled={!state.pose && state.depth === view.depth}
              onClick={() => onChange({ viewId: state.viewId, pose: null, depth: view.depth })}
            >
              <RotateCcw className="size-4" aria-hidden />
              Ripristina
            </Button>
          }
        >
          <div className="grid gap-x-8 gap-y-5 md:grid-cols-3">
            <Slider
              label="Rotazione"
              min={-180}
              max={180}
              value={pose?.rotation ?? 0}
              display={fmtDeg(pose?.rotation ?? 0)}
              hint={
                !pose || Math.round(pose.rotation) === 0
                  ? 'sul riferimento'
                  : pose.rotation > 0
                    ? 'in senso orario'
                    : 'in senso antiorario'
              }
              disabled={!pose}
              onChange={(rotation) => move({ rotation })}
            />
            <Slider
              label="Inclinazione"
              min={-60}
              max={60}
              value={pose?.tilt ?? 0}
              display={fmtDeg(pose?.tilt ?? 0)}
              hint={!pose || Math.round(pose.tilt) === 0 ? 'nessuna' : pose.tilt > 0 ? win.tiltPlus : win.tiltMinus}
              disabled={!pose}
              onChange={(tilt) => move({ tilt })}
            />
            <Slider
              label="Profondità"
              min={6}
              max={24}
              value={state.depth}
              display={`${state.depth} cm`}
              hint="campo visualizzato"
              onChange={(depth) => onChange({ ...state, depth })}
            />
          </div>
          <div
            className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-hairline pt-4"
            aria-live="polite"
          >
            {near && nearDef ? (
              onStandard ? (
                <Badge tone="ok">
                  <Check className="size-3.5" aria-hidden />
                  Vista standard: {nearDef.title}
                </Badge>
              ) : (
                <>
                  <span className="text-sm text-pearl-2">
                    Vista più vicina: <span className="text-pearl">{nearDef.title}</span>, a {Math.round(near.distance)}
                    °
                  </span>
                  <Button size="sm" onClick={() => choose(near.id)}>
                    Vai alla vista
                    <ArrowRight className="size-4" aria-hidden />
                  </Button>
                </>
              )
            ) : null}
            <span className="text-xs text-pearl-3 md:ml-auto">{REFERENCE[win.id]}</span>
          </div>
        </Panel>

        <div className="grid gap-4 md:grid-cols-2">
          <Panel eyebrow="Come si ottiene" title={win.place}>
            <p className="text-sm leading-relaxed text-pearl">
              {view.howTo} <Cite sourceId={view.source.sourceId} locator={view.source.locator} />
            </p>
            {standard ? (
              <p className="mt-3 text-xs leading-relaxed text-pearl-3">
                Nel modello la vista è a rotazione {fmtDeg(standard.rotation)} e inclinazione {fmtDeg(standard.tilt)}{' '}
                dal riferimento della finestra: la posa è calcolata sui reperi del cuore 3D (valvole, punta, asse del
                ventricolo sinistro).
              </p>
            ) : null}
            {view.modelNote ? <p className="mt-2 text-xs leading-relaxed text-pearl-3">{view.modelNote}</p> : null}
          </Panel>
          <Panel eyebrow="Nel piano" title="Che cosa taglia la sonda">
            <StructureList
              view={view}
              analysis={analysis}
              highlight={highlight}
              onHover={setHover}
              onPin={(id) => setPinned((p) => (p === id ? null : id))}
            />
          </Panel>
        </div>

        <Notice>
          Immagine sintetica, calcolata tagliando il cuore dell’atlante HRA con il piano della sonda: il cuore è fermo,
          con cavità piccole e pareti spesse come in un cuore contratto, e l’ecogenicità è un modello semplice (pareti
          brillanti, sangue scuro, rumore di speckle). Aorta, tronco polmonare, vene cave e vene polmonari sono vasi
          schematici (bordo tratteggiato). Serve a capire l’orientamento dei piani, non a misurare.
        </Notice>
      </div>
    </div>
  );
}

const imageLabel = (view: EchoViewDef, a: SectionAnalysis | null, onStandard: boolean) => {
  const names = visibleStructures(a).map((s) => echoName(s.id));
  return `Immagine ecografica sintetica${onStandard ? `, ${view.title}` : ''}${
    names.length ? `. Nel piano: ${names.join(', ')}.` : '.'
  }`;
};

function ViewNav({
  current,
  chosen,
  onChoose,
}: {
  current: EchoViewId | null;
  chosen: EchoViewId;
  onChoose: (id: EchoViewId) => void;
}) {
  return (
    <nav aria-label="Viste standard" className="flex min-w-0 flex-col gap-4">
      {ECHO_WINDOWS.map((w) => (
        <div key={w.id}>
          <div className="eyebrow mb-1.5">{w.title}</div>
          <ul className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 scrollbar-thin lg:flex-col lg:gap-0.5 lg:overflow-visible">
            {ECHO_VIEWS.filter((v) => v.window === w.id).map((v) => {
              const on = v.id === current;
              const sel = v.id === chosen;
              return (
                <li key={v.id} className="shrink-0 lg:shrink">
                  <button
                    type="button"
                    onClick={() => onChoose(v.id)}
                    aria-current={sel ? 'true' : undefined}
                    className={cx(
                      'flex w-full items-center gap-2 rounded-[var(--radius-control)] border px-3 py-1.5 text-left text-sm whitespace-nowrap transition-colors lg:whitespace-normal',
                      sel
                        ? 'border-ice/40 bg-ice/[0.07] text-pearl'
                        : 'border-hairline text-pearl-2 hover:text-pearl lg:border-transparent lg:hover:bg-white/5',
                    )}
                  >
                    <span className="flex-1">{v.title}</span>
                    {on ? (
                      <Check className="size-3.5 shrink-0 text-ok" aria-label="la sonda è su questa vista" />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Slider({
  label,
  min,
  max,
  value,
  display,
  hint,
  disabled,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  display: string;
  hint: string;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="flex items-baseline justify-between gap-3 text-sm text-pearl-2">
        {label}
        <span className="tabular text-pearl">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={1}
        value={Math.round(value)}
        disabled={disabled}
        aria-label={label}
        aria-valuetext={`${display}, ${hint}`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#58d5e8] disabled:opacity-40"
      />
      <span className="text-[11px] text-pearl-3">{hint}</span>
    </label>
  );
}

function StructureList({
  view,
  analysis,
  highlight,
  onHover,
  onPin,
}: {
  view: EchoViewDef;
  analysis: SectionAnalysis | null;
  highlight: string | null;
  onHover: (id: string | null) => void;
  onPin: (id: string) => void;
}) {
  const present = new Set(analysis?.structures.filter((s) => s.area >= IN_PLANE).map((s) => s.id));
  const others = visibleStructures(analysis).filter((s) => !view.structures.includes(s.id));
  const chip = (id: string, inPlane: boolean, schematic = false) => (
    <li key={id}>
      <button
        type="button"
        aria-pressed={highlight === id}
        onClick={() => onPin(id)}
        onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(id)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && onHover(null)}
        onFocus={() => onHover(id)}
        onBlur={() => onHover(null)}
        className={cx(
          'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs transition-colors',
          highlight === id
            ? 'border-ice/60 bg-ice/15 text-pearl'
            : inPlane
              ? 'border-hairline text-pearl-2 hover:text-pearl'
              : 'border-dashed border-hairline text-pearl-3',
          schematic && highlight !== id && 'border-dashed border-warn/40',
        )}
      >
        <span className="font-mono text-[11px] text-ice">{ECHO_ABBR[id] ?? '·'}</span>
        {echoName(id)}
        {inPlane ? null : <span className="text-[11px] text-pearl-3">fuori piano</span>}
      </button>
    </li>
  );
  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="mb-1.5 text-xs text-pearl-3">Le strutture della vista, secondo la linea guida</div>
        <ul className="flex flex-wrap gap-1.5">{view.structures.map((id) => chip(id, present.has(id)))}</ul>
      </div>
      {others.length ? (
        <div>
          <div className="mb-1.5 text-xs text-pearl-3">Anche nel piano</div>
          <ul className="flex flex-wrap gap-1.5">{others.map((s) => chip(s.id, true, s.schematic))}</ul>
        </div>
      ) : null}
      <p className="text-[11px] text-pearl-3">
        Passa sopra una struttura, o toccala, per trovarla nell’immagine e nel 3D.
      </p>
    </div>
  );
}

/* ───────────── Riconosci la vista ───────────── */

const OUTCOME: Record<EchoOutcome, string> = {
  correct: 'Corretto',
  partial: 'Finestra giusta, vista diversa',
  wrong: 'Non corretto',
  skipped: 'Saltato',
};

function OutcomeIcon({ outcome }: { outcome: EchoOutcome }) {
  if (outcome === 'correct') return <Check className="size-4 text-ok" aria-hidden />;
  if (outcome === 'partial') return <CircleHelp className="size-4 text-warn" aria-hidden />;
  if (outcome === 'wrong') return <X className="size-4 text-critical" aria-hidden />;
  return <span className="text-xs text-pearl-3">—</span>;
}

const fmtScore = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 1 });

/** The view's name without its window, which the group already says: "Asse corto, valvola aortica". */
const shortTitle = (v: EchoViewDef) => {
  const w = ECHO_WINDOW_BY_ID.get(v.window)!.title;
  const rest = v.title.startsWith(w) ? v.title.slice(w.length).trim() : v.title;
  return rest.charAt(0).toUpperCase() + rest.slice(1);
};

function Quiz({
  model,
  seed,
  onNext,
  onExplore,
  marks,
}: {
  model: EchoModel | null;
  seed: number;
  onNext: () => void;
  onExplore: (id: EchoViewId) => void;
  marks: Record<string, ReviewMark>;
}) {
  const kase = useMemo(() => echoQuizCase(seed), [seed]);
  const view = ECHO_VIEW_BY_ID.get(kase.viewId)!;
  const pose = model?.rig.poses[kase.viewId] ?? null;
  const { frame, sector, cut, analysis } = useSection(model, pose, view.depth);
  const [answer, setAnswer] = useState<{ view: EchoViewId | null; structure: string | null }>({
    view: null,
    structure: null,
  });
  const [result, setResult] = useState<EchoQuizResult | null>(null);
  const [saved, setSaved] = useState<'saving' | 'saved' | 'error' | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const section = useMemo(
    () => (result && frame && cut ? sceneSection(frame, sector, cut.caps, true, true) : null),
    [result, frame, sector, cut],
  );

  const check = async () => {
    const answers = { view: answer.view, structure: answer.structure };
    setResult(gradeEchoQuiz(seed, answers));
    setSaved('saving');
    try {
      await api('/echo/quiz', { body: { seed, answers } });
      setSaved('saved');
    } catch (e) {
      setSaved('error');
      setSaveError(errorMessage(e));
    }
  };

  const done = !!result;
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="flex min-w-0 flex-col gap-5">
        <div className="relative">
          <EchoImage
            chains={cut?.chains ?? null}
            analysis={analysis}
            sector={sector}
            labels={done}
            arrow={kase.target}
            highlight={done ? kase.target : null}
            caption={done ? view.abbr : `Immagine n. ${seed}`}
            ariaLabel={
              done
                ? `Immagine ecografica sintetica, ${view.title}; la freccia indica ${echoName(kase.target)}.`
                : 'Immagine ecografica sintetica senza etichette, con una freccia su una struttura: riconosci la vista e la struttura.'
            }
          />
          {!model ? (
            <div className="absolute inset-0">
              <Loading>Preparo l’immagine…</Loading>
            </div>
          ) : null}
        </div>
        {done ? (
          <Panel eyebrow="Il piano nel cuore 3D" title={view.title} padded={false}>
            <div className="relative aspect-[640/470] overflow-hidden border-t border-hairline">
              {section ? (
                <HeartScene section={section} selected={kase.target} labels="none" className="absolute inset-0" />
              ) : null}
            </div>
            <div className="flex flex-col gap-2 p-5 text-sm leading-relaxed text-pearl-2">
              <p className="text-pearl">{view.shows}</p>
              <p>
                {view.howTo} <Cite sourceId={view.source.sourceId} locator={view.source.locator} />
              </p>
            </div>
          </Panel>
        ) : null}
      </div>

      <aside className="flex flex-col gap-4 xl:sticky xl:top-4 xl:self-start" aria-label="Riconosci la vista">
        <section className="panel flex flex-col gap-4 p-5">
          <div>
            <div className="eyebrow mb-1">1 · La vista</div>
            <h2 className="text-base font-medium text-pearl">Da quale finestra, e quale vista?</h2>
          </div>
          <div className="flex flex-col gap-3" role="radiogroup" aria-label="Vista">
            {ECHO_WINDOWS.map((w) => (
              <div key={w.id}>
                <div className="mb-1 text-[11px] tracking-wide text-pearl-3 uppercase">{w.title}</div>
                <div className="flex flex-wrap gap-1.5">
                  {ECHO_VIEWS.filter((v) => v.window === w.id).map((v) => (
                    <Choice
                      key={v.id}
                      checked={answer.view === v.id}
                      disabled={done}
                      state={done ? (v.id === kase.viewId ? 'key' : answer.view === v.id ? 'wrong' : null) : null}
                      onClick={() => setAnswer((a) => ({ ...a, view: v.id }))}
                      label={v.title}
                    >
                      {shortTitle(v)}
                    </Choice>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel flex flex-col gap-3 p-5">
          <div>
            <div className="eyebrow mb-1">2 · La freccia</div>
            <h2 className="text-base font-medium text-pearl">Che cosa indica?</h2>
          </div>
          <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="Struttura indicata dalla freccia">
            {kase.structureOptions.map((id) => (
              <Choice
                key={id}
                block
                checked={answer.structure === id}
                disabled={done}
                state={done ? (id === kase.target ? 'key' : answer.structure === id ? 'wrong' : null) : null}
                onClick={() => setAnswer((a) => ({ ...a, structure: id }))}
              >
                {echoName(id)}
              </Choice>
            ))}
          </div>
        </section>

        {!done ? (
          <Button variant="primary" disabled={!answer.view || !model} onClick={() => void check()}>
            Verifica
          </Button>
        ) : (
          <section className="panel flex flex-col gap-4 p-5 animate-rise" aria-label="Esito">
            <div>
              <div className="eyebrow">Esito</div>
              <div className="mt-1 font-serif text-4xl text-pearl">
                {fmtScore(result.score)} <span className="text-xl text-pearl-3">su {result.max}</span>
              </div>
            </div>
            <ul className="flex flex-col gap-2 text-sm">
              <li className="flex items-start justify-between gap-3">
                <span>
                  <span className="block text-xs text-pearl-3">Vista</span>
                  <span className="text-pearl">{view.title}</span>
                </span>
                <span className="flex items-center gap-1.5 text-xs text-pearl-3">
                  {OUTCOME[result.steps[0]!.outcome]}
                  <OutcomeIcon outcome={result.steps[0]!.outcome} />
                </span>
              </li>
              <li className="flex items-start justify-between gap-3">
                <span>
                  <span className="block text-xs text-pearl-3">La freccia indica</span>
                  <span className="text-pearl">{echoName(kase.target)}</span>
                </span>
                <span className="flex items-center gap-1.5 text-xs text-pearl-3">
                  {OUTCOME[result.steps[1]!.outcome]}
                  <OutcomeIcon outcome={result.steps[1]!.outcome} />
                </span>
              </li>
            </ul>
            <ReviewBadge mark={marks[`view.${view.id}`] ?? null} short className="self-start" />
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
              <Button variant="primary" onClick={onNext}>
                <Shuffle className="size-4" aria-hidden />
                Nuova immagine
              </Button>
              <Button variant="ghost" onClick={() => onExplore(view.id)}>
                <Eye className="size-4" aria-hidden />
                Apri questa vista in Esplora
              </Button>
            </div>
          </section>
        )}
        <Notice>
          Immagine sintetica dal cuore 3D dell’atlante HRA, senza etichette: la profondità in alto a sinistra è quella
          tipica della finestra, come sullo schermo dell’ecografo.
        </Notice>
      </aside>
    </div>
  );
}

function Choice({
  checked,
  disabled,
  state,
  onClick,
  label,
  block,
  children,
}: {
  checked: boolean;
  disabled: boolean;
  /** After checking: the key, or the student's wrong pick. */
  state: 'key' | 'wrong' | null;
  onClick: () => void;
  label?: string;
  block?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'rounded-[var(--radius-control)] border px-3 py-1.5 text-sm transition-colors disabled:cursor-default',
        block && 'text-left',
        state === 'key'
          ? 'border-ok/50 bg-ok/10 text-ok'
          : state === 'wrong'
            ? 'border-critical/40 bg-critical/10 text-critical'
            : checked
              ? 'border-ice/40 bg-ice/10 text-ice'
              : 'border-hairline text-pearl-2 enabled:hover:text-pearl',
      )}
    >
      {children}
    </button>
  );
}
