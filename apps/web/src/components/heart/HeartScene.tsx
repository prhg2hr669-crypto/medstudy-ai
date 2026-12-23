'use client';

import { OrbitControls, useGLTF } from '@react-three/drei';
import { Canvas, invalidate, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { LoaderCircle } from 'lucide-react';
import { ANATOMY_STRUCTURES, STRUCTURE_BY_ID } from '@medstudy/content/anatomy';
import type { Beat } from './beat';
import type { BeatClock } from './clock';
import { HEART_MODEL_URL } from './model-url';
import { applyAppearance, pick } from './scene/appearance';
import { newRig, updateCamera, wantsNoMotion, type Margins, type RigState } from './scene/camera';
import { FLASH, updateHeart } from './scene/frame';
import { placeLabels } from './scene/labels';
import { developAsFilm } from './scene/light';
import { buildModel } from './scene/model';
import { LEVELS, Pace, type Level } from './scene/quality';
import { Fallback, SceneBoundary, hasWebGL } from './scene/SceneFallback';
import { buildSection } from './scene/section';
import { derive } from './scene/signals';
import { useLevel, useStudio } from './scene/use-look';
import type { AnatomyLayer, SceneFlash, SceneSection, SceneView, ViewName } from './views';

/**
 * The shared 3D heart of HeartLab, of the Anatomy Universe and of the echo
 * planes.
 *
 * Geometry: walls, valves, great vessels and coronary arteries of the HuBMAP
 * HRA male (CC BY 4.0), joined into continuous tissue; epicardial fat, minor
 * branches and conduction system are labelled schematics laid on them
 * (scripts/build-heart.ts). When a beat and a clock are passed, the scene is
 * driven by the physiological model: each chamber holds as much as in the
 * simulation at that instant, valves glow while open, the impulse runs
 * through atria, conduction system and ventricles in ECG order, and the blood
 * goes from the veins to the arteries in drops of about 1 mL. The movement is
 * computed on the atlas at the two ends of the beat, not measured on a living
 * heart.
 *
 * This file is the React side; what is drawn and how it moves is in scene/.
 * A frame is drawn only when something has changed.
 */

export interface HeartSceneProps {
  beat?: Beat | null;
  clock?: BeatClock | null;
  selected?: string | null;
  onSelect?: (id: string | null) => void;
  hiddenLayers?: ReadonlySet<AnatomyLayer>;
  isolated?: readonly string[] | null;
  /** Chambers drawn as translucent shells, so valves and conduction system show. */
  ghost?: boolean;
  /** The blood, from the veins to the arteries (needs a beat). */
  flow?: boolean;
  labels?: 'none' | 'selected' | 'all';
  view?: SceneView | null;
  flash?: SceneFlash | null;
  /** An echo plane: cut along it, draw the fan and the transducer. */
  section?: SceneSection | null;
  /** The colours of the lesson, left heart red and right heart blue, over those of the tissue. */
  colours?: boolean;
  /** What the buttons over the scene cover: the heart is framed between them. */
  margins?: Margins;
  className?: string;
}
/** A row of buttons above, the credit of the atlas below. */
const MARGINS: Margins = { top: 48, bottom: 28 };

const IDENTITY = new THREE.Quaternion();

function HeartModelView({
  beat,
  clock,
  selected = null,
  onSelect,
  hiddenLayers,
  isolated,
  ghost = false,
  flow = false,
  flash = null,
  section = null,
  colours = false,
  level,
  rigRef,
  labelEls,
  onReady,
  onFocus,
  onView,
}: Omit<HeartSceneProps, 'view' | 'className' | 'labels' | 'margins'> & {
  level: Level;
  rigRef: RefObject<RigState>;
  labelEls: RefObject<Map<string, HTMLDivElement>>;
  onReady: () => void;
  onFocus: (id: string) => void;
  onView: (name: ViewName) => void;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const gltf = useGLTF(HEART_MODEL_URL, false, true);
  const model = useMemo(() => buildModel(gltf.scene), [gltf.scene]);
  const derived = useMemo(() => (beat ? derive(beat) : null), [beat]);
  const [hovered, setHovered] = useState<string | null>(null);
  const orient = useRef<THREE.Group>(null);
  const cut = useMemo(() => (section ? buildSection(section) : null), [section]);
  const worldPlane = useMemo(() => new THREE.Plane(), []);
  const half = cut && section?.clip ? worldPlane : null;
  const aligned = !!section?.align;
  const light = useStudio(model, level, !!half);
  const mem = useRef({ flashAt: 0, flashNonce: -1, drawn: false, moving: false, pace: new Pace() });

  useEffect(
    () => () => {
      for (const o of model.owned) o.dispose();
    },
    [model],
  );

  useEffect(() => {
    applyAppearance(model, { hiddenLayers, isolated, ghost, flow, selected, colours, cut: half });
  }, [model, hiddenLayers, isolated, ghost, flow, selected, colours, half]);

  useEffect(() => () => cut?.dispose(), [cut]);

  // Facing the plane: look from the front at the turned heart; back to the usual view after.
  // Not on a first mount unaligned, which would undo the view the page asked for.
  const wasAligned = useRef(false);
  useEffect(() => {
    rigRef.current.turn = cut && aligned ? cut.facing : null;
    rigRef.current.also = cut?.outline ?? null;
    if (wasAligned.current === aligned) return;
    wasAligned.current = aligned;
    onView(aligned ? 'anterior' : 'hero');
  }, [cut, aligned, rigRef, onView]);

  // The scene is still until something changes: what this component is given, or the instant of the beat.
  useEffect(() => invalidate());
  useEffect(() => clock?.subscribe(() => invalidate()), [clock, invalidate]);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : '';
    return () => {
      document.body.style.cursor = '';
    };
  }, [hovered]);

  useFrame((state, delta) => {
    const m = mem.current;
    // After a stillness the time since the last frame says nothing about this movement.
    const dt = m.moving ? Math.min(delta, 0.5) : 1 / 60;
    let moving = false;
    const g = orient.current;
    if (g) {
      const to = cut && aligned ? cut.facing : IDENTITY;
      moving = g.quaternion.angleTo(to) > 1e-3;
      if (moving && !wantsNoMotion()) g.quaternion.slerp(to, 1 - Math.exp(-dt * 5));
      else g.quaternion.copy(to);
      g.updateMatrixWorld(true);
      if (cut) worldPlane.copy(cut.plane).applyMatrix4(model.root.matrixWorld);
    }
    const now = performance.now() / 1000;
    if (flash && flash.nonce !== m.flashNonce) {
      m.flashNonce = flash.nonce;
      m.flashAt = now;
    }
    const flashAge = now - m.flashAt;
    updateHeart(model, { beat: beat ?? null, clock: clock ?? null, derived, selected, hovered, flash, flashAge, flow });
    if (updateCamera(state, model, rigRef.current, dt)) moving = true;
    light.current?.follow(state.camera.quaternion, model.center);
    placeLabels(state, model, labelEls.current);
    m.moving = moving;
    if (moving || (flash && flashAge < FLASH)) state.invalidate();
    m.pace.tick(delta, state.gl);
    if (!m.drawn) {
      m.drawn = true;
      onReady();
    }
  });

  return (
    <group ref={orient} position={model.center}>
      <group position={model.center.clone().negate()}>
        <primitive
          object={model.root}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            if (e.delta > 6) return;
            onSelect?.(pick(model, e.intersections, half));
          }}
          onDoubleClick={(e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            const id = pick(model, e.intersections, half);
            if (id) onFocus(id);
          }}
          onPointerMove={(e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            // Nothing to select (echo planes): no hover either, so a cut-away half never reacts.
            setHovered(onSelect ? pick(model, e.intersections, half) : null);
          }}
          onPointerOut={() => setHovered(null)}
        />
        {cut ? <primitive object={cut.group} /> : null}
      </group>
    </group>
  );
}

export default function HeartScene({ view = null, className, labels = 'selected', margins = MARGINS, ...props }: HeartSceneProps) {
  const [webgl] = useState(hasWebGL);
  const [ready, setReady] = useState(false);
  const { level, setRenderer } = useLevel();
  const [seen, setSeen] = useState(true);
  const place = useRef<HTMLDivElement>(null);
  const rig = useRef(newRig(margins));
  const down = useRef<{ x: number; y: number } | null>(null);
  const labelEls = useRef(new Map<string, HTMLDivElement>());
  const markReady = useCallback(() => setReady(true), []);

  // Nothing is drawn while the scene is scrolled out of sight.
  useEffect(() => {
    const watch = new IntersectionObserver((entries) => setSeen(entries.at(-1)!.isIntersecting), { rootMargin: '80px' });
    watch.observe(place.current!);
    return () => watch.disconnect();
  }, []);
  const { selected = null, hiddenLayers, isolated } = props;
  const labelIds = useMemo(() => {
    if (labels === 'none') return [];
    if (labels === 'selected') return selected ? [selected] : [];
    return ANATOMY_STRUCTURES.filter(
      (s) => !hiddenLayers?.has(s.layer) && (!isolated?.length || isolated.includes(s.id)),
    ).map((s) => s.id);
  }, [labels, selected, hiddenLayers, isolated]);
  const showView = useCallback((name: ViewName) => {
    rig.current.request = { name, nonce: performance.now() };
  }, []);
  const focus = useCallback((id: string) => {
    rig.current.request = { focus: id, nonce: performance.now() };
    invalidate();
  }, []);

  useEffect(() => {
    if (!view) return;
    rig.current.request = view;
    invalidate();
  }, [view]);
  useEffect(() => {
    rig.current.margins = margins;
    invalidate();
  }, [margins]);

  return (
    <div className={className}>
      <div
        ref={place}
        className="relative h-full w-full"
        onPointerDown={(e) => {
          down.current = { x: e.clientX, y: e.clientY };
        }}
      >
        {webgl ? (
          <SceneBoundary fallback={<Fallback reason="error" />}>
            <Canvas
              frameloop={seen ? 'demand' : 'never'}
              dpr={[1, level ? LEVELS[level].dpr : 1]}
              camera={{ fov: 28, near: 0.5, far: 500, position: [0, 0, 60] }}
              gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
              shadows="percentage"
              onCreated={({ gl }) => {
                developAsFilm(gl);
                setRenderer(gl);
              }}
              onPointerMissed={(e) => {
                const d = down.current;
                if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) props.onSelect?.(null);
              }}
              role="img"
              aria-label="Cuore 3D interattivo: trascina per ruotare, rotella per zoom, clic per selezionare una struttura"
            >
              <Suspense fallback={null}>
                {level ? (
                  <HeartModelView
                    {...props}
                    level={level}
                    rigRef={rig}
                    labelEls={labelEls}
                    onReady={markReady}
                    onFocus={focus}
                    onView={showView}
                  />
                ) : null}
              </Suspense>
              <OrbitControls
                makeDefault
                enableDamping
                dampingFactor={0.08}
                minDistance={6}
                maxDistance={110}
                rotateSpeed={0.7}
                zoomSpeed={0.8}
              />
            </Canvas>
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
              {labelIds.map((id) => {
                const s = STRUCTURE_BY_ID.get(id);
                if (!s) return null;
                const main = labels !== 'all' || id === selected;
                return (
                  <div
                    key={id}
                    ref={(el) => {
                      if (el) labelEls.current.set(id, el);
                      else labelEls.current.delete(id);
                    }}
                    className="absolute top-0 left-0"
                    style={{ visibility: 'hidden', zIndex: main ? 2 : 1 }}
                  >
                    <div
                      className={
                        main
                          ? 'relative -translate-x-1/2 -translate-y-full pb-6'
                          : 'relative -translate-x-1/2 -translate-y-1/2'
                      }
                    >
                      <div
                        className={
                          main
                            ? 'rounded-full border border-ice/45 bg-canvas/85 px-2.5 py-1 text-xs whitespace-nowrap text-pearl shadow-lg backdrop-blur'
                            : 'rounded-full bg-canvas/70 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-pearl-2 backdrop-blur'
                        }
                      >
                        {s.names.it}
                        {main && s.schematic ? <span className="text-pearl-3"> · schematico</span> : null}
                      </div>
                      {main ? <div className="absolute bottom-0 left-1/2 h-6 w-px bg-ice/70" /> : null}
                    </div>
                  </div>
                );
              })}
            </div>
            {!ready ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-sm text-pearl-3">
                <LoaderCircle className="size-4 animate-spin" aria-hidden /> Carico il cuore 3D…
              </div>
            ) : null}
          </SceneBoundary>
        ) : (
          <Fallback reason="webgl" />
        )}
        <a
          href="https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html"
          target="_blank"
          rel="noreferrer"
          className="absolute bottom-2 left-3 text-[10px] text-pearl-3/80 hover:text-pearl-2"
        >
          Geometria: HuBMAP Human Reference Atlas, CC BY 4.0 · conduzione, grasso e rami minori schematici
        </a>
      </div>
    </div>
  );
}

useGLTF.preload(HEART_MODEL_URL, false, true);
