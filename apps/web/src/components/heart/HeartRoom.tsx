'use client';

import { OrbitControls, useGLTF } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { XR, XROrigin, useXR, useXRInputSourceStates, type XRStore } from '@react-three/xr';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { STRUCTURE_BY_ID } from '@medstudy/content/anatomy';
import { firstHit, pointedFrame, rankViews, type FreeViewMatch } from '@/lib/echo/free-probe';
import { DEFAULT_HALF_ANGLE, renderBMode, sectionInImage, type ImageChain, type Sector } from '@/lib/echo/image';
import { frameFor, type ProbeFrame } from '@/lib/echo/probe';
import type { EchoScene } from '@/lib/echo/scene';
import { rigFrame, type EchoRig, type EchoViewId } from '@/lib/echo/views';
import type { Beat } from './beat';
import type { BeatClock } from './clock';
import { HEART_MODEL_URL } from './model-url';
import { applyAppearance, pick } from './scene/appearance';
import { updateHeart } from './scene/frame';
import { developAsFilm } from './scene/light';
import { buildModel, type HeartModel } from './scene/model';
import { LEVELS, Pace, type Level } from './scene/quality';
import { SceneBoundary } from './scene/SceneFallback';
import { buildSection, type SectionObjects } from './scene/section';
import { derive } from './scene/signals';
import { useLevel, useStudio } from './scene/use-look';
import { PANEL, drawPanel, wrapText, type PanelLine } from './xr-panel';
import {
  followGrab,
  grabbedPose,
  maxGripStep,
  worldDirToPose,
  worldToPose,
  type Grab,
  type Grip,
  type Pose,
} from './xr-grab';
import { SCALE_LIMITS, inFrontOf, probeFrameOf, probeInReach, startPose, type XrMode } from './xr-room';

/**
 * The heart as a thing in the room.
 *
 * One scene serves three places: a headset (`immersive-vr`), a phone held
 * over a table (`immersive-ar`) and an ordinary screen. The screen is not
 * a consolation prize — it drives exactly the code the headset drives,
 * with the mouse standing in for the hand that holds the transducer, and
 * it is the only one that can be tested without a device.
 *
 * Nothing is fetched from another origin: the panels are drawn on a canvas
 * rather than with a font loaded from a font service.
 */

/** How often the section under the probe is recomputed, and its image redrawn (seconds). */
const SECTION_EVERY = 1 / 12;
const IMAGE_EVERY = 1 / 8;
const IMAGE_W = 256;
const IMAGE_H = 200;
/** A headset draws the scene twice, at 72 frames a second or more, on the chip of a phone. */
const IN_SESSION: Level = 'leggera';
/** How far to each side the panels hang, in radii of the heart: a headset sees
 * wider than a browser window, so on a screen they sit closer in. */
const PANEL_SIDE = { immersive: 2.1, screen: 1.5 };

export interface RoomStatus {
  /** Metres between the viewer and the heart, so the page can offer to call it back. */
  distance: number;
  /** Times life size. */
  zoom: number;
  held: boolean;
}

export interface HeartRoomProps {
  store: XRStore;
  beat: Beat | null;
  clock: BeatClock | null;
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** The echo scene, loaded by the page; without it there is no transducer. */
  echo: { scene: EchoScene; rig: EchoRig } | null;
  probe: boolean;
  /** On a screen, turning the transducer about its beam from where it was placed, degrees. */
  probeRotation: number;
  /** On a screen, rocking the beam about the index-marker axis, degrees. */
  probeTilt: number;
  /** Raising `n` puts the transducer on that view's standard pose (on a screen). */
  snap: { id: EchoViewId; n: number } | null;
  depth: number;
  /** The standard view nearest the transducer however far it is, or null while it is not on the heart. */
  onView: (match: FreeViewMatch | null) => void;
  onStatus?: (status: RoomStatus) => void;
  /** Raising this number brings the heart back in front of the viewer. */
  recall: number;
  ghost: boolean;
  flow: boolean;
  /** Called once the scene has drawn its first frame: from then on a session can be entered. */
  onReady?: () => void;
  className?: string;
}

/* ───────────── small pieces ───────────── */

interface Gfx {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
}

/** A canvas and the texture that shows it. Only ever called in a browser: R3F renders no children on the server. */
function makeGfx(width: number, height: number): Gfx {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx, texture };
}

/** Redraws a text panel on its canvas. */
function paintPanel(gfx: Gfx, lines: readonly PanelLine[]) {
  drawPanel(gfx.ctx, lines, PANEL.width, PANEL.height);
  gfx.texture.needsUpdate = true;
}

/** Redraws the ultrasound image, or says how to get one while the transducer is off the heart. */
function paintEcho(gfx: Gfx, chains: ImageChain[] | null, sector: Sector, hint: string) {
  if (!chains) {
    const { ctx } = gfx;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, IMAGE_W, IMAGE_H);
    ctx.font = '500 15px system-ui, sans-serif';
    ctx.fillStyle = '#b8c6d4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = wrapText(hint, IMAGE_W - 48, (t) => ctx.measureText(t).width);
    lines.forEach((l, i) => ctx.fillText(l, IMAGE_W / 2, IMAGE_H / 2 + (i - (lines.length - 1) / 2) * 20));
  } else {
    const img = renderBMode(chains, { width: IMAGE_W, height: IMAGE_H, sector });
    gfx.ctx.putImageData(new ImageData(img.data, IMAGE_W, IMAGE_H), 0, 0);
  }
  gfx.texture.needsUpdate = true;
}

/** Puts the heart back where a session of this kind starts. */
function resetPose(pose: Pose, mode: XrMode) {
  const start = startPose(mode);
  pose.position.copy(start.position);
  pose.quaternion.copy(start.quaternion);
  pose.scale = start.scale;
}

/** Turns a group about the vertical so it faces whoever is looking at it. */
function faceViewer(group: THREE.Object3D, camera: THREE.Camera) {
  group.rotation.y = Math.atan2(camera.position.x - group.position.x, camera.position.z - group.position.z);
}

/** Two rings on the floor under the heart: in a headset they say where it hangs and how far off it is. */
function Floor({ anchor }: { anchor: RefObject<THREE.Group | null> }) {
  return (
    <group ref={anchor} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh>
        <ringGeometry args={[0.54, 0.56, 64]} />
        <meshBasicMaterial color="#58d5e8" transparent opacity={0.28} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh>
        <ringGeometry args={[0.96, 0.975, 64]} />
        <meshBasicMaterial color="#58d5e8" transparent opacity={0.12} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** A card of text hanging in the scene, drawn on a canvas and kept facing the viewer. */
function TextPanel({ lines, anchor }: { lines: readonly PanelLine[]; anchor: RefObject<THREE.Group | null> }) {
  const gfx = useMemo(() => makeGfx(PANEL.width, PANEL.height), []);
  const drawn = useRef<readonly PanelLine[] | null>(null);

  useEffect(() => {
    const texture = gfx.texture;
    return () => texture.dispose();
  }, [gfx]);

  useFrame((state) => {
    if (drawn.current !== lines) {
      drawn.current = lines;
      paintPanel(gfx, lines);
    }
    if (anchor.current) faceViewer(anchor.current, state.camera);
  });

  return (
    <group ref={anchor}>
      <mesh>
        <planeGeometry args={[PANEL.width * PANEL.metresPerPixel, PANEL.height * PANEL.metresPerPixel]} />
        <meshBasicMaterial map={gfx.texture} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

/** The ultrasound image itself, on a screen beside the heart, redrawn a few times a second. */
function EchoPanel({
  chains,
  sector,
  anchor,
  hint,
}: {
  chains: ImageChain[] | null;
  sector: Sector;
  anchor: RefObject<THREE.Group | null>;
  hint: string;
}) {
  const gfx = useMemo(() => makeGfx(IMAGE_W, IMAGE_H), []);
  const due = useRef(0);
  const drawn = useRef<{ chains: ImageChain[] | null; sector: Sector | null; hint: string }>({
    chains: null,
    sector: null,
    hint: '',
  });

  useEffect(() => {
    const texture = gfx.texture;
    return () => texture.dispose();
  }, [gfx]);

  useFrame((state, dt) => {
    if (anchor.current) faceViewer(anchor.current, state.camera);
    due.current -= dt;
    if (due.current > 0) return;
    const last = drawn.current;
    // The image only changes when the plane or the sector does (about 10 ms a picture).
    if (last.chains === chains && last.sector === sector && last.hint === hint) return;
    due.current = IMAGE_EVERY;
    drawn.current = { chains, sector, hint };
    paintEcho(gfx, chains, sector, hint);
  });

  const w = 0.3;
  const h = (w * IMAGE_H) / IMAGE_W;
  return (
    <group ref={anchor}>
      <mesh>
        <planeGeometry args={[w + 0.02, h + 0.02]} />
        <meshBasicMaterial color="#070b10" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, 0.001]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={gfx.texture} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ───────────── the hand that holds the transducer ───────────── */

const _head = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
const _o = new THREE.Vector3();
const _d = new THREE.Vector3();
const _r = new THREE.Vector3();

const newGrip = (): Grip => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion() });

const gripOf = (o: THREE.Object3D, out: Grip): Grip => {
  o.updateWorldMatrix(true, false);
  o.getWorldPosition(out.position);
  o.getWorldQuaternion(out.quaternion);
  return out;
};

interface InputLike {
  type: string;
  inputSource: { handedness: XRHandedness };
  object?: THREE.Object3D;
}

/** The left controller, which holds the transducer in a session. */
function probeHand(inputs: readonly InputLike[], out: Grip): Grip | null {
  for (const s of inputs) {
    if (s.type === 'controller' && s.inputSource.handedness === 'left' && s.object) return gripOf(s.object, out);
  }
  return null;
}

/**
 * On a screen the transducer is placed by pointing: a click on the heart
 * puts it just short of the surface on the line of sight, the beam along
 * that line and the index marker towards the screen's right. Pointing
 * along a standard beam reproduces that view (see free-probe.test.ts).
 * Returns the frame in the model's own coordinates, or null on a miss.
 */
function pointAt(scene: EchoScene, heart: Pose, centre: THREE.Vector3, ray: THREE.Ray, camera: THREE.Camera) {
  worldToPose(heart, _o.copy(ray.origin), _o).add(centre);
  worldDirToPose(heart, _d.copy(ray.direction), _d);
  worldDirToPose(heart, _r.setFromMatrixColumn(camera.matrixWorld, 0), _r);
  const hit = firstHit(scene, [_o.x, _o.y, _o.z], [_d.x, _d.y, _d.z]);
  return hit ? pointedFrame(hit.point, [_d.x, _d.y, _d.z], [_r.x, _r.y, _r.z]) : null;
}

const frameKey = (f: ProbeFrame, depth: number) =>
  [...f.position, ...f.beam, ...f.lateral, depth].map((v) => v.toFixed(3)).join(',');

/* ───────────── the room ───────────── */

function Room({
  beat,
  clock,
  selected,
  onSelect,
  echo,
  probe,
  probeRotation,
  probeTilt,
  snap,
  depth,
  onView,
  onStatus,
  recall,
  ghost,
  flow,
  mode,
  level,
}: Omit<HeartRoomProps, 'store' | 'className'> & {
  mode: XrMode;
  level: Level;
}) {
  const gltf = useGLTF(HEART_MODEL_URL, false, true);
  const model: HeartModel = useMemo(() => buildModel(gltf.scene), [gltf.scene]);
  const derived = useMemo(() => (beat ? derive(beat) : null), [beat]);
  const inputs = useXRInputSourceStates();
  const pace = useRef(new Pace());

  const holder = useRef<THREE.Group>(null);
  const infoAt = useRef<THREE.Group>(null);
  const echoAt = useRef<THREE.Group>(null);
  const floorAt = useRef<THREE.Group>(null);
  const pose = useMemo(() => startPose('screen'), []);
  const grab = useRef<Grab | null>(null);
  const slots = useRef<Grip[]>([newGrip(), newGrip()]);
  const probeGrip = useRef<Grip>(newGrip());
  /** Where a click (or a snap to a standard view) put the transducer on a screen; model frame. */
  const pointed = useRef<ProbeFrame | null>(null);
  const lastFrame = useRef('');
  const clipPlane = useMemo(() => new THREE.Plane(), []);
  const statusDue = useRef(0);
  const sectionDue = useRef(0);

  const [section, setSection] = useState<SectionObjects | null>(null);
  const light = useStudio(model, mode === 'screen' ? level : IN_SESSION, !!section);
  const [chains, setChains] = useState<ImageChain[] | null>(null);
  const sector = useMemo<Sector>(() => ({ depth, halfAngle: DEFAULT_HALF_ANGLE }), [depth]);

  useEffect(() => {
    resetPose(pose, mode);
  }, [mode, pose]);

  useEffect(() => {
    const owned = model.owned;
    return () => {
      for (const o of owned) o.dispose();
    };
  }, [model]);

  useEffect(() => {
    if (!section) return;
    const current = section;
    return () => current.dispose();
  }, [section]);

  // The heart is cut open only while the transducer is on it, and then its walls are solid, to be read against the image.
  const cut = section ? clipPlane : null;
  const shells = ghost && !cut;
  useEffect(() => {
    applyAppearance(model, { ghost: shells, flow, selected, cut });
  }, [model, shells, flow, selected, cut]);

  useEffect(() => {
    if (recall === 0) return;
    if (mode === 'screen') resetPose(pose, 'screen');
    else inFrontOf(_head, 0.62, pose);
  }, [recall, pose, mode]);

  // A standard view asked for by name: the transducer goes to its pose.
  useEffect(() => {
    if (!snap || !echo) return;
    pointed.current = rigFrame(echo.rig, echo.rig.poses[snap.id]);
    lastFrame.current = '';
  }, [snap, echo]);

  useFrame((state, dt) => {
    /* 1. Who is holding the heart: a squeezed grip on either controller. */
    const held: Grip[] = [];
    for (const s of inputs) {
      if (s.type !== 'controller' || !s.object) continue;
      if (s.gamepad['xr-standard-squeeze']?.state !== 'pressed') continue;
      const slot = slots.current[held.length];
      if (slot) held.push(gripOf(s.object, slot));
    }
    grab.current = followGrab(grab.current, held, pose, maxGripStep(dt));
    if (grab.current) grabbedPose(grab.current, held, SCALE_LIMITS, pose);

    /* 2. Where everything hangs. */
    const reach = model.radius * pose.scale;
    const g = holder.current;
    if (g) {
      g.position.copy(pose.position);
      g.quaternion.copy(pose.quaternion);
      g.scale.setScalar(pose.scale);
      g.updateMatrixWorld(true);
    }
    const side = reach * (mode === 'screen' ? PANEL_SIDE.screen : PANEL_SIDE.immersive);
    infoAt.current?.position.set(pose.position.x - side, pose.position.y, pose.position.z);
    echoAt.current?.position.set(pose.position.x + side, pose.position.y, pose.position.z);
    // In the room the floor is the floor; on a screen it is a ring under the
    // heart, close enough to stay in frame and give it a size.
    floorAt.current?.position.set(pose.position.x, mode === 'screen' ? pose.position.y - 0.42 : 0.002, pose.position.z);

    /* 3. The heart itself: chambers, valves, conduction, flow. */
    updateHeart(model, { beat: beat ?? null, clock: clock ?? null, derived, selected, hovered: null, flash: null, flashAge: 0, flow });

    /* 4. The transducer, a dozen times a second: the cut is cheap, the image is not. */
    sectionDue.current -= dt;
    if (!probe && section) {
      setSection(null);
      setChains(null);
      lastFrame.current = '';
    } else if (echo && probe && sectionDue.current <= 0) {
      sectionDue.current = SECTION_EVERY;
      const hand = mode === 'screen' ? null : probeHand(inputs, probeGrip.current);
      const frame = hand
        ? probeFrameOf(pose, hand, model.center)
        : pointed.current
          ? frameFor(pointed.current, probeRotation, probeTilt)
          : null;
      const key = frame ? frameKey(frame, depth) : '';
      if (key !== lastFrame.current) {
        lastFrame.current = key;
        if (frame && probeInReach(frame, [model.center.x, model.center.y, model.center.z])) {
          setChains(sectionInImage(echo.scene, frame));
          setSection(buildSection({ probe: frame, depth, halfAngle: DEFAULT_HALF_ANGLE, clip: true, align: false }));
          onView(rankViews(echo.rig, frame)[0] ?? null);
        } else {
          setSection(null);
          setChains(null);
          onView(null);
        }
      }
    }
    if (section) clipPlane.copy(section.plane).applyMatrix4(model.root.matrixWorld);
    // In a session the lamps stay where they are in the room, while the viewer walks around the heart.
    light.current?.follow(mode === 'screen' ? state.camera.quaternion : null, pose.position, pose.scale);
    if (mode === 'screen') pace.current.tick(dt, state.gl);

    /* 5. What the page outside the canvas needs to know. */
    statusDue.current -= dt;
    if (onStatus && statusDue.current <= 0) {
      statusDue.current = 0.3;
      state.camera.getWorldPosition(_head.position);
      state.camera.getWorldQuaternion(_head.quaternion);
      onStatus({ distance: pose.position.distanceTo(_head.position), zoom: pose.scale / 0.01, held: !!grab.current });
    }
  });

  const structure = selected ? STRUCTURE_BY_ID.get(selected) : null;
  const info = useMemo<PanelLine[]>(
    () =>
      structure
        ? [
            { text: structure.names.it, strong: true },
            { text: structure.names.en, accent: true },
            { text: structure.description },
          ]
        : [{ text: 'Il cuore nella stanza', strong: true }, { text: 'Seleziona una struttura per leggerla qui.' }],
    [structure],
  );

  return (
    <>
      {mode !== 'immersive-ar' ? <Floor anchor={floorAt} /> : null}
      <group ref={holder}>
        <group position={model.center.clone().negate()}>
          <primitive
            object={model.root}
            onClick={(e: ThreeEvent<MouseEvent>) => {
              e.stopPropagation();
              if (e.delta > 6) return; // the end of a drag that turned the view
              if (probe && echo && mode === 'screen') {
                const frame = pointAt(echo.scene, pose, model.center, e.ray, e.camera);
                if (frame) {
                  pointed.current = frame;
                  sectionDue.current = 0;
                }
                return;
              }
              onSelect(pick(model, e.intersections, cut));
            }}
          />
          {section ? <primitive object={section.group} /> : null}
        </group>
      </group>
      <TextPanel lines={info} anchor={infoAt} />
      {probe && echo ? (
        <EchoPanel
          chains={chains}
          sector={sector}
          anchor={echoAt}
          hint={
            mode === 'screen' ? 'Clicca sul cuore: la sonda si posa dove punti' : 'Avvicina al cuore la mano sinistra'
          }
        />
      ) : null}
    </>
  );
}

/* ───────────── the canvas ───────────── */

function ModeWatch({ onChange }: { onChange: (m: XrMode) => void }) {
  const session = useXR((s) => s.session);
  const sessionMode = useXR((s) => s.mode);
  useEffect(() => {
    onChange(session && sessionMode ? (sessionMode as XrMode) : 'screen');
  }, [session, sessionMode, onChange]);
  return null;
}

/** The player's feet at the origin: the heart is placed in front of that. */
function Origin() {
  const session = useXR((s) => s.session);
  return session ? <XROrigin position={[0, 0, 0]} /> : null;
}

/** Outside a session the mouse turns around the heart, as everywhere else in the app. */
function ScreenControls({ at, recall }: { at: THREE.Vector3; recall: number }) {
  const session = useXR((s) => s.session);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    if (session) return;
    // Far enough back that the two panels beside the heart are in frame;
    // calling the heart back on a screen brings the view back here.
    camera.position.set(at.x + 0.04, at.y + 0.17, at.z + 1.02);
    camera.lookAt(at);
    camera.updateMatrixWorld(true);
  }, [session, camera, at, recall]);
  if (session) return null;
  return (
    <OrbitControls
      makeDefault
      enableDamping
      dampingFactor={0.08}
      target={[at.x, at.y, at.z]}
      minDistance={0.18}
      maxDistance={3}
      rotateSpeed={0.6}
    />
  );
}

/**
 * Signals that the canvas is live. A session can only be requested once the
 * XR component has connected the store to the renderer, which happens in an
 * effect of the parent; the first frame comes after every effect has run.
 */
function FirstFrame({ onReady }: { onReady?: () => void }) {
  const done = useRef(false);
  useFrame(() => {
    if (done.current || !onReady) return;
    done.current = true;
    onReady();
  });
  return null;
}

export function HeartRoom({ store, className, onReady, ...props }: HeartRoomProps) {
  const [mode, setMode] = useState<XrMode>('screen');
  const at = useMemo(() => startPose('screen').position.clone(), []);
  const onModeChange = useCallback((m: XrMode) => setMode(m), []);
  const { level, setRenderer } = useLevel();
  const { onSelect } = props;
  const missed = useCallback(() => onSelect(null), [onSelect]);
  return (
    <div className={className}>
      <SceneBoundary fallback={<RoomFallback />}>
        <Canvas
          dpr={[1, level ? LEVELS[level].dpr : 1]}
          camera={{ fov: 50, near: 0.02, far: 60 }}
          gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
          shadows="percentage"
          onCreated={({ gl }) => {
            developAsFilm(gl);
            setRenderer(gl);
          }}
          onPointerMissed={missed}
          role="img"
          aria-label="Il cuore nella stanza: trascina per girarci intorno, clic per selezionare una struttura"
        >
          <XR store={store}>
            <ModeWatch onChange={onModeChange} />
            <Origin />
            <ScreenControls at={at} recall={props.recall} />
            {level ? (
              <>
                <Room {...props} mode={mode} level={level} />
                <FirstFrame onReady={onReady} />
              </>
            ) : null}
          </XR>
        </Canvas>
      </SceneBoundary>
    </div>
  );
}

function RoomFallback() {
  return (
    <div className="flex h-full min-h-64 items-center justify-center p-8 text-center text-sm text-pearl-2">
      La scena non si è caricata. Ricarica la pagina; se il problema resta, prova un altro browser.
    </div>
  );
}

useGLTF.preload(HEART_MODEL_URL, false, true);
