'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Box,
  Eye,
  Hand,
  LoaderCircle,
  Maximize,
  MousePointerClick,
  Move3d,
  RotateCcw,
  ScanHeart,
  Smartphone,
  Waves,
} from 'lucide-react';
import type { XRStore } from '@react-three/xr';
import { Cite } from '@/components/Cite';
import { computeBeat, type Beat } from '@/components/heart/beat';
import { BeatClock, useClockLoop } from '@/components/heart/clock';
import { displayOffset } from '@/components/heart/CycleCharts';
import type { RoomStatus } from '@/components/heart/HeartRoom';
import { FREE_VIEW_TOLERANCE, type FreeViewMatch } from '@/lib/echo/free-probe';
import type { EchoScene } from '@/lib/echo/scene';
import { ECHO_VIEW_BY_ID, type EchoRig, type EchoViewId } from '@/lib/echo/views';
import type { ReviewMark } from '@/lib/review';
import { Badge, Button, EducationalOnly, Notice, Panel, ReviewBadge, cx } from '@/components/ui';

/** three.js, the XR runtime and the heart stay out of the page's first bundle. */
const HeartRoom = dynamic(() => import('@/components/heart/HeartRoom').then((m) => ({ default: m.HeartRoom })), {
  ssr: false,
  loading: () => <RoomSkeleton>Carico la stanza…</RoomSkeleton>,
});

export interface VrLabProps {
  /** `?emulatore=1`: install the iwer emulated headset so the immersive path can be driven without a device. */
  emulator: boolean;
  modelReview: ReviewMark | null;
}

type Support = boolean | null;

/**
 * Whether this browser will grant a session of each kind, asked once the
 * store exists (and with it, on `?emulatore=1`, the emulated headset).
 */
function useXrSupport(ready: boolean): { vr: Support; ar: Support } {
  const [state, setState] = useState<{ vr: Support; ar: Support }>({ vr: null, ar: null });
  useEffect(() => {
    if (!ready) return;
    let live = true;
    const xr = typeof navigator === 'undefined' ? undefined : navigator.xr;
    if (!xr) {
      queueMicrotask(() => live && setState({ vr: false, ar: false }));
    } else {
      void Promise.all([
        xr.isSessionSupported('immersive-vr').catch(() => false),
        xr.isSessionSupported('immersive-ar').catch(() => false),
      ]).then(([vr, ar]) => live && setState({ vr, ar }));
    }
    return () => {
      live = false;
    };
  }, [ready]);
  return state;
}

/** The heart model and its transducer rig, loaded once per page. */
function useEcho() {
  const [state, setState] = useState<{ model: { scene: EchoScene; rig: EchoRig } | null; failed: boolean }>({
    model: null,
    failed: false,
  });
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
  }, []);
  return state;
}

/**
 * The store, created once in the browser. On `?emulatore=1` an emulated
 * Meta Quest 3 (iwer, MIT) is installed first, over whatever runtime the
 * browser has, so that the immersive path can be driven without a device;
 * the tests reach it through `window.__medstudyXrDevice`. Without the flag
 * support is only what the device really offers.
 */
function useStore(emulator: boolean): XRStore | null {
  const [store, setStore] = useState<XRStore | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      if (emulator) {
        const { XRDevice, metaQuest3 } = await import('iwer');
        const device = new XRDevice(metaQuest3);
        device.installRuntime({ forceInstall: true });
        (window as Window & { __medstudyXrDevice?: unknown }).__medstudyXrDevice = device;
      }
      const [{ createXRStore }, { RoomController }] = await Promise.all([
        import('@react-three/xr'),
        import('@/components/heart/xr-hands'),
      ]);
      const store = createXRStore({
        // The controllers' button layouts come from this site (public/xr-profiles,
        // the W3C input profiles, MIT), never from a CDN: nothing is fetched from
        // another origin at run time, and the CSP would refuse it anyway. Their 3D
        // models are left out; the scene draws the transducer in the left hand.
        baseAssetPath: new URL('/xr-profiles/', window.location.origin).href,
        controller: RoomController,
        hand: { model: false, teleportPointer: false, rayPointer: { cursorModel: false } },
        emulate: false,
        offerSession: false,
      });
      if (emulator) (window as Window & { __medstudyXrStore?: unknown }).__medstudyXrStore = store;
      return store;
    })()
      .then((s) => {
        if (live) setStore(s);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [emulator]);
  return store;
}

const normalBeat = (): Beat => computeBeat({});

export function VrLab({ emulator, modelReview }: VrLabProps) {
  const { model, failed } = useEcho();
  const store = useStore(emulator);
  const { vr, ar } = useXrSupport(store != null);

  const [beat] = useState<Beat>(() => normalBeat());
  const [clock] = useState(() => {
    const c = new BeatClock();
    const b = normalBeat();
    c.setPeriod(b.period);
    c.set(displayOffset(b));
    return c;
  });
  useClockLoop(clock);

  const [selected, setSelected] = useState<string | null>(null);
  const [probe, setProbe] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [tilt, setTilt] = useState(0);
  const [snap, setSnap] = useState<{ id: EchoViewId; n: number } | null>(null);
  const [depth, setDepth] = useState(16);
  const [recall, setRecall] = useState(0);
  const [ghost, setGhost] = useState(true);
  const [flow, setFlow] = useState(true);
  const [match, setMatch] = useState<FreeViewMatch | null>(null);
  const [status, setStatus] = useState<RoomStatus>({ distance: 1.4, zoom: 2, held: false });
  const [entering, setEntering] = useState<'vr' | 'ar' | null>(null);
  const [enterError, setEnterError] = useState<string | null>(null);
  const [inSession, setInSession] = useState(false);
  const [live, setLive] = useState(false);
  const onReady = useCallback(() => setLive(true), []);

  /* The page frame reacts to the session the same way the scene does. */
  useEffect(() => {
    if (!store) return;
    return store.subscribe((s) => setInSession(s.session != null));
  }, [store]);

  const enter = useCallback(
    async (kind: 'vr' | 'ar') => {
      if (!store) return;
      setEntering(kind);
      setEnterError(null);
      try {
        const session = await (kind === 'vr' ? store.enterVR() : store.enterAR());
        if (!session) setEnterError('Il browser non ha aperto la sessione. Riprova dal visore.');
      } catch (e) {
        setEnterError(e instanceof Error ? e.message : 'La sessione non è partita.');
      } finally {
        setEntering(null);
      }
    },
    [store],
  );

  const alignTo = useCallback((id: EchoViewId) => {
    setSnap((s) => ({ id, n: (s?.n ?? 0) + 1 }));
    setRotation(0);
    setTilt(0);
  }, []);
  const ready = model != null && store != null;
  /** The scene is drawing, so the XR component is connected and a session can start. */
  const canEnter = ready && live;

  return (
    <div className="flex flex-col gap-5">
      {emulator ? (
        <Notice tone="warn">
          <strong className="text-pearl">Visore emulato.</strong> Questa pagina è aperta con{' '}
          <code className="text-ice">?emulatore=1</code>: un runtime WebXR finto (iwer, Meta Quest 3) è installato nel
          browser per poter provare la sessione immersiva senza un dispositivo. Non è un visore vero e non dice nulla su
          come si vede davvero in un visore.
        </Notice>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr]">
        <div className="flex flex-col gap-3 lg:col-start-1 lg:row-start-1">
          <div
            className="relative overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-black/40"
            data-testid="room"
            data-state={failed ? 'failed' : live ? 'live' : 'loading'}
          >
            {failed ? (
              <RoomSkeleton>Il modello 3D non si è caricato.</RoomSkeleton>
            ) : ready ? (
              <HeartRoom
                store={store}
                beat={beat}
                clock={clock}
                selected={selected}
                onSelect={setSelected}
                echo={model}
                probe={probe}
                probeRotation={rotation}
                probeTilt={tilt}
                snap={snap}
                depth={depth}
                onView={setMatch}
                onStatus={setStatus}
                recall={recall}
                ghost={ghost}
                flow={flow}
                onReady={onReady}
                className="aspect-[16/10] w-full lg:aspect-[4/3]"
              />
            ) : (
              <RoomSkeleton>Carico il cuore e la stanza…</RoomSkeleton>
            )}
            {inSession ? (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-4 py-3 text-xs text-pearl-2">
                Sessione immersiva in corso. Quello che vedi qui è la stessa scena, dal punto di vista della telecamera.
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-pearl-3">
            <Badge tone={status.held ? 'ice' : 'neutral'}>
              {status.held ? 'In mano' : `${status.distance.toFixed(2)} m`}
            </Badge>
            <Badge tone="neutral">{status.zoom.toFixed(1)}× dimensione reale</Badge>
            {status.distance > 2.4 ? (
              <button
                type="button"
                className="text-ice underline-offset-2 hover:underline"
                onClick={() => setRecall((r) => r + 1)}
              >
                richiama il cuore
              </button>
            ) : null}
            <span className="ml-auto">
              Geometria: HuBMAP Human Reference Atlas, CC BY 4.0 · conduzione, grasso e rami minori schematici
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <Panel title="Entra" eyebrow="Sessione">
            <div className="flex flex-col gap-3">
              <EnterButton
                icon={<Box className="size-4" aria-hidden />}
                label="Entra in VR"
                support={vr}
                busy={entering === 'vr'}
                ready={canEnter}
                unsupported="Questo browser non offre sessioni immersive VR. Serve un visore (Quest, Vision Pro, Pico) con il suo browser, oppure un PC con un visore collegato."
                onClick={() => void enter('vr')}
              />
              <EnterButton
                icon={<Smartphone className="size-4" aria-hidden />}
                label="Entra in AR"
                support={ar}
                busy={entering === 'ar'}
                ready={canEnter}
                unsupported="Questo browser non offre sessioni immersive AR. Serve un telefono Android con Chrome e i servizi ARCore, oppure un visore in modalità passthrough."
                onClick={() => void enter('ar')}
              />
              {enterError ? (
                <p className="text-xs text-warn" role="alert">
                  {enterError}
                </p>
              ) : null}
              <p className="text-xs leading-relaxed text-pearl-3">
                Senza visore la stanza resta qui: trascina per girare intorno al cuore, la rotella per avvicinarti, un
                clic per appoggiare la sonda. È la stessa scena, con il mouse al posto della mano.
              </p>
            </div>
          </Panel>

          <Panel title="La sonda" eyebrow="Ecografia">
            <div className="flex flex-col gap-4">
              <Toggle
                checked={probe}
                onChange={setProbe}
                icon={<ScanHeart className="size-4" aria-hidden />}
                label="Prendi la sonda"
                hint="Poi clicca sul cuore: la sonda si posa dove punti e il fascio va nella direzione in cui guardi. Nel visore, la sonda è il controller sinistro."
              />
              <Slider
                label="Rotazione"
                min={-90}
                max={90}
                value={rotation}
                display={fmtDeg(rotation)}
                hint="Gira la sonda sul suo asse, come fa il polso."
                disabled={!probe}
                onChange={setRotation}
              />
              <Slider
                label="Inclinazione"
                min={-40}
                max={40}
                value={tilt}
                display={fmtDeg(tilt)}
                hint="Inclina il fascio senza spostare la sonda."
                disabled={!probe}
                onChange={setTilt}
              />
              <Slider
                label="Profondità"
                min={8}
                max={22}
                value={depth}
                display={`${depth} cm`}
                hint="Quanto in là arriva il settore."
                disabled={!probe}
                onChange={setDepth}
              />
              <ViewMatch probe={probe} match={match} inSession={inSession} onAlign={alignTo} />
            </div>
          </Panel>

          <Panel title="La scena" eyebrow="Cosa mostrare">
            <div className="flex flex-col gap-3">
              <Toggle
                checked={ghost}
                onChange={setGhost}
                icon={<Eye className="size-4" aria-hidden />}
                label="Pareti trasparenti"
                hint="Vedi dentro le camere."
              />
              <Toggle
                checked={flow}
                onChange={setFlow}
                icon={<Waves className="size-4" aria-hidden />}
                label="Flusso"
                hint="Il sangue che entra ed esce, fase per fase."
              />
              <Button variant="secondary" size="sm" onClick={() => setRecall((r) => r + 1)}>
                <RotateCcw className="size-4" aria-hidden /> Richiama il cuore
              </Button>
            </div>
          </Panel>
        </div>

        <div className="flex flex-col gap-3 lg:col-start-1 lg:row-start-2">
          <Panel title="Come si tiene" eyebrow="Mani">
            <ul className="grid grid-cols-1 gap-3 text-sm text-pearl-2 sm:grid-cols-2">
              <Gesture icon={<Hand className="size-4" aria-hidden />} title="Una mano">
                Stringi il grilletto laterale e il cuore ti segue, come se lo tenessi.
              </Gesture>
              <Gesture icon={<Maximize className="size-4" aria-hidden />} title="Due mani">
                Stringi con tutte e due e allontanale: il cuore cresce, da un terzo a sei volte la dimensione reale.
              </Gesture>
              <Gesture icon={<Move3d className="size-4" aria-hidden />} title="La mano sinistra">
                Tiene la sonda. La punta è il trasduttore, il fascio esce dal suo asse.
              </Gesture>
              <Gesture icon={<MousePointerClick className="size-4" aria-hidden />} title="Sullo schermo">
                Gira intorno al cuore per scegliere da dove guardare, poi clicca: la sonda si appoggia lì e il fascio
                segue il tuo sguardo.
              </Gesture>
            </ul>
          </Panel>
          <details className="panel p-5 text-sm leading-relaxed text-pearl-2">
            <summary className="cursor-pointer text-pearl">
              Che cosa è simulato, e che cosa non è ancora provato
            </summary>
            <div className="mt-4 flex flex-col gap-3">
              <p>
                Il cuore che vedi viene dall’atlante HuBMAP (HRA) ed è mosso dal modello didattico a parametri
                concentrati di MedStudy AI, che segue le fasi del ciclo cardiaco descritte nei manuali{' '}
                <Cite sourceId="src.guyton14" locator="cap. 9" />. Sistema di conduzione, grasso epicardico e rami
                minori di coronarie e vene sono schematici: servono a orientarsi, non a misurare.
              </p>
              <p>
                L’immagine ecografica è sintetica: nasce dall’intersezione del piano della sonda con il modello fermo a
                metà del battito, non da ultrasuoni. La grana del tessuto e le pareti che sbiadiscono quando sono
                parallele al fascio sono imitate in modo semplice. Ombre acustiche e altri artefatti non ci sono, e
                non compaiono coronarie, pericardio, polmoni e parete del torace. Serve a capire il rapporto fra sonda,
                piano e anatomia; non sostituisce l’esercizio su immagini vere.
              </p>
              <p>
                <strong className="text-pearl">Non provato su un dispositivo.</strong> La logica immersiva (presa a due
                mani, sonda in mano, riconoscimento della vista) ha test automatici, e la sessione immersiva viene
                provata contro un runtime WebXR emulato. Nessuno ha ancora indossato un visore vero per questa pagina:
                comfort, fluidità e precisione della presa su hardware reale restano da verificare. La presa e la sonda
                usano i controller: con il solo tracciamento delle mani (per esempio su Vision Pro) per ora le mani
                fanno soltanto da puntatore. In AR il cuore compare davanti a te, senza essere ancorato a un tavolo o al
                pavimento.
              </p>
              <p className="text-pearl-3">
                Geometria del cuore: HuBMAP Human Reference Atlas, cuore maschile (dati Visible Human), CC BY 4.0.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <ReviewBadge mark={modelReview} />
                <EducationalOnly />
              </div>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}

function RoomSkeleton({ children }: { children: ReactNode }) {
  return (
    <div className="flex aspect-[16/10] w-full items-center justify-center gap-2 text-sm text-pearl-3 lg:aspect-[4/3]">
      <LoaderCircle className="size-4 animate-spin" aria-hidden /> {children}
    </div>
  );
}

function EnterButton({
  icon,
  label,
  support,
  busy,
  ready,
  unsupported,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  support: Support;
  busy: boolean;
  ready: boolean;
  unsupported: string;
  onClick: () => void;
}) {
  if (support === false) {
    return (
      <div className="rounded-[var(--radius-card)] border border-hairline bg-white/[0.02] px-3 py-2.5">
        <div className="flex items-center gap-2 text-sm text-pearl-3">
          {icon} {label.replace('Entra in ', '')} non disponibile
        </div>
        <p className="mt-1 text-xs leading-relaxed text-pearl-3">{unsupported}</p>
      </div>
    );
  }
  return (
    <Button variant="primary" onClick={onClick} disabled={support === null || !ready || busy}>
      {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : icon}
      {support === null ? `${label}…` : label}
    </Button>
  );
}

function Toggle({
  checked,
  onChange,
  icon,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  icon: ReactNode;
  label: string;
  hint: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 size-4 shrink-0 accent-[#58d5e8]"
      />
      <span className="min-w-0">
        <span className="flex items-center gap-2 text-sm text-pearl">
          {icon} {label}
        </span>
        <span className="mt-0.5 block text-[11px] leading-relaxed text-pearl-3">{hint}</span>
      </span>
    </label>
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
    <label className={cx('flex min-w-0 flex-col gap-1.5', disabled && 'opacity-50')}>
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

function Num({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className="tabular text-pearl">{value}</dd>
    </div>
  );
}

function Gesture({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="rounded-[var(--radius-card)] border border-hairline bg-white/[0.02] p-3">
      <div className="mb-1 flex items-center gap-2 text-pearl">
        {icon} {title}
      </div>
      <p className="text-[13px] leading-relaxed text-pearl-3">{children}</p>
    </li>
  );
}

const fmtDeg = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v))}°`;

/** Which standard view the plane in the hand is, or how far it still is from the nearest one. */
function ViewMatch({
  probe,
  match,
  inSession,
  onAlign,
}: {
  probe: boolean;
  match: FreeViewMatch | null;
  inSession: boolean;
  onAlign: (id: EchoViewId) => void;
}) {
  const view = match ? ECHO_VIEW_BY_ID.get(match.id) : undefined;
  if (!probe || !match || !view) {
    return (
      <div className="rounded-[var(--radius-card)] border border-hairline bg-white/[0.02] p-3" aria-live="polite">
        <div className="eyebrow mb-1">Vista</div>
        <p className="text-xs leading-relaxed text-pearl-3">
          {!probe
            ? 'Prendi la sonda per sapere a quale vista standard somiglia il piano che tieni.'
            : inSession
              ? 'Avvicina al cuore il controller sinistro: è la sonda.'
              : 'Clicca sul cuore per appoggiarci la sonda.'}
        </p>
      </div>
    );
  }
  const found = match.score <= FREE_VIEW_TOLERANCE;
  const exact = match.score < 1;
  return (
    <div
      className={cx(
        'rounded-[var(--radius-card)] border p-3',
        found ? 'border-ice/30 bg-ice/[0.05]' : 'border-hairline bg-white/[0.02]',
      )}
      aria-live="polite"
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="eyebrow">{found ? 'Vista riconosciuta' : 'Vista più vicina'}</span>
        <Badge tone={found ? 'ice' : 'neutral'} className="whitespace-nowrap">
          {view.abbr}
        </Badge>
      </div>
      <div className={cx('text-sm', found ? 'text-pearl' : 'text-pearl-2')}>{view.title}</div>
      {found ? null : <p className="mt-0.5 text-[11px] text-pearl-3">Ancora lontana: sposta la sonda o allineala.</p>}
      <dl className="mt-2 grid grid-cols-3 gap-2 text-[11px] text-pearl-3">
        <Num label="piano" value={`${Math.round(match.plane)}°`} />
        <Num label="fascio" value={`${Math.round(match.beam)}°`} />
        <Num label="sonda" value={`${match.distance.toFixed(1)} cm`} />
      </dl>
      {exact ? (
        <p className="mt-2 text-[11px] text-ice">Allineata alla posizione standard.</p>
      ) : inSession ? null : (
        <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={() => onAlign(view.id)}>
          Allinea alla vista standard
        </Button>
      )}
    </div>
  );
}
