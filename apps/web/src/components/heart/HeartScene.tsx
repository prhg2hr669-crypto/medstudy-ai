'use client';

import { OrbitControls, useGLTF } from '@react-three/drei';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { LoaderCircle } from 'lucide-react';
import { ANATOMY_STRUCTURES, STRUCTURE_BY_ID } from '@medstudy/content/anatomy';
import type { Beat } from './beat';
import type { BeatClock } from './clock';
import { HEART_MODEL_URL } from './model-url';
import { applyAppearance, pick } from './scene/appearance';
import { updateCamera, type RigState } from './scene/camera';
import { updateHeart } from './scene/frame';
import { placeLabels } from './scene/labels';
import { buildModel } from './scene/model';
import { Fallback, SceneBoundary, hasWebGL } from './scene/SceneFallback';
import { buildSection } from './scene/section';
import { derive } from './scene/signals';
import type { AnatomyLayer, SceneFlash, SceneSection, SceneView, ViewName } from './views';

/**
 * The shared 3D heart of HeartLab and the Anatomy Universe.
 *
 * Geometry: 14 segmented meshes of the HuBMAP HRA male heart (CC BY 4.0),
 * plus labelled schematic tubes for what the mesh lacks (schematic.ts).
 * When a beat and a clock are passed, the scene is driven by the
 * physiological model: chamber size follows chamber volume, valves glow
 * while open, the conduction system lights up in ECG order, and particles
 * move through the great vessels at the speed the model's flows imply
 * (v = Q / A). Deformation is a uniform scaling around each chamber: it
 * shows when and how much each chamber fills and empties, not how the
 * myocardium actually deforms.
 *
 * This file is the React side; what is drawn and how it moves is in scene/.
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
  /** Flow particles in the great vessels and jets through the valves (needs a beat). */
  flow?: boolean;
  labels?: 'none' | 'selected' | 'all';
  view?: SceneView | null;
  flash?: SceneFlash | null;
  /** An echo plane: cut along it, draw the cut faces, the fan and the transducer. */
  section?: SceneSection | null;
  className?: string;
}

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
  rig,
  labelEls,
  onReady,
  onFocus,
  onView,
}: Omit<HeartSceneProps, 'view' | 'className' | 'labels'> & {
  rig: RefObject<RigState>;
  labelEls: RefObject<Map<string, HTMLDivElement>>;
  onReady: () => void;
  onFocus: (id: string) => void;
  onView: (name: ViewName) => void;
}) {
  const gltf = useGLTF(HEART_MODEL_URL, false, true);
  const model = useMemo(() => buildModel(gltf.scene), [gltf.scene]);
  const derived = useMemo(() => (beat ? derive(beat) : null), [beat]);
  const [hovered, setHovered] = useState<string | null>(null);
  const orient = useRef<THREE.Group>(null);
  const cut = useMemo(() => (section ? buildSection(section) : null), [section]);
  const worldPlane = useMemo(() => new THREE.Plane(), []);
  const clipping = !!(cut && section?.clip);
  const aligned = !!section?.align;
  const mem = useRef<{ prevT: number | null; flashAt: number; flashNonce: number }>({
    prevT: null,
    flashAt: 0,
    flashNonce: -1,
  });

  useEffect(() => {
    onReady();
    return () => {
      for (const o of model.owned) o.dispose();
    };
  }, [model, onReady]);

  useEffect(() => {
    applyAppearance(model, { hiddenLayers, isolated, ghost, flow, selected });
  }, [model, hiddenLayers, isolated, ghost, flow, selected]);

  useEffect(() => () => cut?.dispose(), [cut]);

  useEffect(() => {
    for (const n of model.nodes.values()) n.material.clippingPlanes = clipping ? [worldPlane] : null;
  }, [model, clipping, worldPlane]);

  // Facing the plane: look from the front at the turned heart; back to the usual view after.
  // Not on a first mount unaligned, which would undo the view the page asked for.
  const wasAligned = useRef(false);
  useEffect(() => {
    if (wasAligned.current === aligned) return;
    wasAligned.current = aligned;
    onView(aligned ? 'anterior' : 'hero');
  }, [aligned, onView]);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : '';
    return () => {
      document.body.style.cursor = '';
    };
  }, [hovered]);

  useFrame((state, dt) => {
    const g = orient.current;
    if (g) {
      const to = cut && aligned ? cut.facing : IDENTITY;
      if (g.quaternion.angleTo(to) > 1e-4) g.quaternion.slerp(to, 1 - Math.exp(-dt * 5));
      g.updateMatrixWorld(true);
      if (cut) worldPlane.copy(cut.plane).applyMatrix4(model.root.matrixWorld);
    }
    const m = mem.current;
    if (flash && flash.nonce !== m.flashNonce) {
      m.flashNonce = flash.nonce;
      m.flashAt = state.clock.elapsedTime;
    }
    updateHeart(
      model,
      {
        beat: beat ?? null,
        clock: clock ?? null,
        derived,
        selected,
        hovered,
        flash,
        flashAge: state.clock.elapsedTime - m.flashAt,
        flow,
      },
      m,
    );
    updateCamera(state, model, rig.current, dt);
    placeLabels(state, model, labelEls.current);
  });

  return (
    <group ref={orient} position={model.center}>
      <group position={model.center.clone().negate()}>
        <primitive
          object={model.root}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            if (e.delta > 6) return;
            onSelect?.(pick(model, e.intersections, ghost));
          }}
          onDoubleClick={(e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            const id = pick(model, e.intersections, ghost);
            if (id) onFocus(id);
          }}
          onPointerMove={(e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            // Nothing to select (echo planes): no hover either, so a cut-away half never reacts.
            setHovered(onSelect ? pick(model, e.intersections, ghost) : null);
          }}
          onPointerOut={() => setHovered(null)}
        />
        {cut ? <primitive object={cut.group} /> : null}
      </group>
    </group>
  );
}

export default function HeartScene({ view = null, className, labels = 'selected', ...props }: HeartSceneProps) {
  const [webgl] = useState(hasWebGL);
  const [ready, setReady] = useState(false);
  const rig = useRef<RigState>({ request: null, move: null, placed: false });
  const down = useRef<{ x: number; y: number } | null>(null);
  const labelEls = useRef(new Map<string, HTMLDivElement>());
  const markReady = useCallback(() => setReady(true), []);
  const { selected = null, hiddenLayers, isolated } = props;
  const labelIds = useMemo(() => {
    if (labels === 'none') return [];
    if (labels === 'selected') return selected ? [selected] : [];
    return ANATOMY_STRUCTURES.filter(
      (s) => !hiddenLayers?.has(s.layer) && (!isolated?.length || isolated.includes(s.id)),
    ).map((s) => s.id);
  }, [labels, selected, hiddenLayers, isolated]);
  const focus = useCallback((id: string) => {
    rig.current.request = { focus: id, nonce: performance.now() };
  }, []);
  const showView = useCallback((name: ViewName) => {
    rig.current.request = { name, nonce: performance.now() };
  }, []);

  useEffect(() => {
    if (view) rig.current.request = view;
  }, [view]);

  return (
    <div className={className}>
      <div
        className="relative h-full w-full"
        onPointerDown={(e) => {
          down.current = { x: e.clientX, y: e.clientY };
        }}
      >
        {webgl ? (
          <SceneBoundary fallback={<Fallback reason="error" />}>
            <Canvas
              dpr={[1, 2]}
              camera={{ fov: 32, near: 0.5, far: 500, position: [0, 0, 60] }}
              gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
              onCreated={({ gl }) => {
                // Echo planes cut the heart with clipping planes; costs nothing while none is set.
                gl.localClippingEnabled = true;
              }}
              onPointerMissed={(e) => {
                const d = down.current;
                if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) props.onSelect?.(null);
              }}
              aria-label="Cuore 3D interattivo: trascina per ruotare, rotella per zoom, clic per selezionare una struttura"
            >
              <ambientLight intensity={0.35} />
              <hemisphereLight args={['#dceeff', '#2b1620', 0.95]} />
              <directionalLight position={[10, 16, 22]} intensity={2.3} />
              <directionalLight position={[-14, -6, -12]} intensity={1.3} color="#58d5e8" />
              <directionalLight position={[0, -14, 10]} intensity={0.6} color="#ffd9c7" />
              <Suspense fallback={null}>
                <HeartModelView
                  {...props}
                  rig={rig}
                  labelEls={labelEls}
                  onReady={markReady}
                  onFocus={focus}
                  onView={showView}
                />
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
          Geometria: HuBMAP Human Reference Atlas, CC BY 4.0 · vasi, coronarie e conduzione schematici
        </a>
      </div>
    </div>
  );
}

useGLTF.preload(HEART_MODEL_URL, false, true);
