'use client';

import { Component, memo, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { Vec3 } from './layout';
import { STATE_STYLE } from './palette';

/**
 * The Knowledge Universe: every topic is a star, every area a constellation.
 * A star's brightness is how well the student knows the topic (one cool hue,
 * dim → bright); red and amber stars pulse because they need attention.
 * Colour is never the only cue: unstudied stars are hollow, halos grow with
 * progress, and the legend, labels and side panel name every state.
 */

export interface UniverseNode {
  id: string;
  title: string;
  kind: string;
  state: string;
  area: string;
  p: Vec3;
  r: number;
}

export interface UniverseEdge {
  from: string;
  to: string;
  kind: 'prerequisite' | 'related' | 'clinical_link' | 'hierarchy';
}

/** Selection ring and prerequisite flow: pearl, so they never read as a learning state. */
const HIGHLIGHT = '#eaf3fa';

let GLOW: THREE.Texture | null = null;
function glowTexture(): THREE.Texture {
  if (GLOW) return GLOW;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.18, 'rgba(255,255,255,0.6)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.14)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  GLOW = new THREE.CanvasTexture(c);
  GLOW.colorSpace = THREE.SRGBColorSpace;
  return GLOW;
}

function setCursor(value: string) {
  document.body.style.cursor = value;
}

/* ─────────────────────────────── Stars ─────────────────────────────── */

/** A breathing halo around stars that need attention (skipped with reduced motion). */
function Pulse({ color, size, phase }: { color: string; size: number; phase: number }) {
  const ref = useRef<THREE.Sprite>(null);
  useFrame(({ clock }) => {
    const s = ref.current;
    if (!s) return;
    const k = 1 + 0.35 * (0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 2.4 + phase));
    s.scale.set(size * k, size * k, 1);
    (s.material as THREE.SpriteMaterial).opacity = 0.45 - 0.32 * (k - 1);
  });
  return (
    <sprite ref={ref} scale={[size, size, 1]}>
      <spriteMaterial map={glowTexture()} color={color} transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} />
    </sprite>
  );
}

const Star = memo(function Star({
  node,
  index,
  dim,
  focused,
  animate,
  onHover,
  onSelect,
}: {
  node: UniverseNode;
  index: number;
  dim: boolean;
  focused: boolean;
  animate: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  const style = STATE_STYLE[node.state] ?? STATE_STYLE.not_studied!;
  return (
    <group position={node.p}>
      <mesh>
        <sphereGeometry args={[node.r, 24, 24]} />
        <meshStandardMaterial
          color={style.color}
          emissive={style.color}
          emissiveIntensity={dim ? 0.1 : style.hollow ? 0.3 : 0.9}
          roughness={0.35}
          transparent
          opacity={dim ? 0.2 : style.hollow ? 0.6 : 1}
          wireframe={style.hollow}
        />
      </mesh>
      {style.glow > 0 ? (
        <sprite scale={[node.r * 7 * style.glow, node.r * 7 * style.glow, 1]}>
          <spriteMaterial
            map={glowTexture()}
            color={style.color}
            transparent
            opacity={dim ? 0.04 : 0.55}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </sprite>
      ) : null}
      {style.pulse && !dim ? (
        animate ? (
          <Pulse color={style.color} size={node.r * 9} phase={index * 1.7} />
        ) : (
          <sprite scale={[node.r * 10, node.r * 10, 1]}>
            <spriteMaterial map={glowTexture()} color={style.color} transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        )
      ) : null}
      {focused ? (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[Math.max(1.2, node.r * 2.2), 0.06, 8, 64]} />
          <meshBasicMaterial color={HIGHLIGHT} transparent opacity={0.9} />
        </mesh>
      ) : null}
      {/* Generous invisible hit area: small stars stay easy to point at. */}
      <mesh
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(node.id);
          setCursor('pointer');
        }}
        onPointerOut={() => {
          onHover(null);
          setCursor('');
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(node.id);
        }}
      >
        <sphereGeometry args={[Math.max(1.4, node.r * 2.2), 10, 10]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
});

/* ─────────────────────────────── Edges ─────────────────────────────── */

function Segments({ pairs, color, opacity }: { pairs: [Vec3, Vec3][]; color: string; opacity: number }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pairs.flatMap(([a, b]) => [...a, ...b]), 3));
    return g;
  }, [pairs]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <lineSegments geometry={geo}>
      <lineBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </lineSegments>
  );
}

/** Light travelling along the highlighted prerequisite edges, towards what they unlock. */
function Flow({ pairs }: { pairs: [Vec3, Vec3][] }) {
  const refs = useRef<(THREE.Sprite | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    pairs.forEach(([a, b], i) => {
      const s = refs.current[i];
      if (!s) return;
      const u = (t * 0.45 + i * 0.37) % 1;
      s.position.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
    });
  });
  return (
    <>
      {pairs.map((_, i) => (
        <sprite
          key={i}
          ref={(s) => {
            refs.current[i] = s;
          }}
          scale={[1.3, 1.3, 1]}
        >
          <spriteMaterial map={glowTexture()} color={HIGHLIGHT} transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      ))}
    </>
  );
}

/* ───────────────────────────── Background ───────────────────────────── */

function StarDust() {
  const geo = useMemo(() => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const pts: number[] = [];
    for (let i = 0; i < 1600; i++) {
      const u = rand() * 2 - 1;
      const th = rand() * Math.PI * 2;
      const r = 220 + rand() * 260;
      const s = Math.sqrt(1 - u * u);
      pts.push(Math.cos(th) * s * r, u * r, Math.sin(th) * s * r);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <points geometry={geo}>
      <pointsMaterial color="#b9c8d6" size={1.1} sizeAttenuation transparent opacity={0.45} depthWrite={false} />
    </points>
  );
}

/* ─────────────────────────────── Camera ─────────────────────────────── */

/** The part of drei's OrbitControls the camera rig uses. */
interface Controls {
  target: THREE.Vector3;
  update(): void;
  addEventListener(type: 'start', listener: () => void): void;
  removeEventListener(type: 'start', listener: () => void): void;
}

const FOV = 45;
/** Direction the overview is seen from: slightly above the galactic plane, from higher up on portrait screens so the disc fills them. */
const OVERVIEW_DIR = new THREE.Vector3(0, 18, 108).normalize();
const PORTRAIT_DIR = new THREE.Vector3(0, 62, 84).normalize();
/** Distance that keeps every constellation in frame, narrower screens further away. */
const overviewDistance = (aspect: number) => Math.max(84, 46 / (Math.tan((FOV * Math.PI) / 360) * Math.min(aspect, 1.6)));

/** What the camera should look at: one star (radius 0) or a group of stars around their centre. */
export interface Shot {
  target: Vec3;
  radius: number;
}

function Rig({ shot, nonce, reduced }: { shot: Shot | null; nonce: number; reduced: boolean }) {
  const controls = useThree((s) => s.controls) as unknown as Controls | null;
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const aspect = size.width / Math.max(1, size.height);
  const flight = useRef<{ fromT: THREE.Vector3; fromP: THREE.Vector3; toT: THREE.Vector3; toP: THREE.Vector3; t: number } | null>(null);

  useEffect(() => {
    if (!controls) return;
    let toT: THREE.Vector3;
    let toP: THREE.Vector3;
    if (shot) {
      toT = new THREE.Vector3(...shot.target);
      // Narrowest half-angle of the view, so the group fits both ways.
      const half = Math.min((FOV * Math.PI) / 360, Math.atan(Math.tan((FOV * Math.PI) / 360) * aspect));
      const distance = Math.max(30 / Math.min(1, aspect), (shot.radius * 0.9) / Math.sin(half));
      toP = toT.clone().add(camera.position.clone().sub(controls.target).normalize().multiplyScalar(distance));
    } else {
      toT = new THREE.Vector3(0, 0, 0);
      toP = (aspect < 1 ? PORTRAIT_DIR : OVERVIEW_DIR).clone().multiplyScalar(overviewDistance(aspect));
    }
    flight.current = { fromT: controls.target.clone(), fromP: camera.position.clone(), toT, toP, t: reduced ? 1 : 0 };
    const cancel = () => {
      flight.current = null;
    };
    controls.addEventListener('start', cancel);
    return () => controls.removeEventListener('start', cancel);
    // The aspect is read when a flight starts; resizing alone does not move the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shot, nonce, controls, camera, reduced]);

  useFrame((_, dt) => {
    const f = flight.current;
    if (!f || !controls) return;
    f.t = Math.min(1, f.t + dt / 1.1);
    const e = 1 - Math.pow(1 - f.t, 3);
    controls.target.lerpVectors(f.fromT, f.toT, e);
    camera.position.lerpVectors(f.fromP, f.toP, e);
    controls.update();
    if (f.t >= 1) flight.current = null;
  });
  return null;
}

/* ─────────────────────────────── Labels ─────────────────────────────── */

/** A label to place over a star; earlier items win when two would overlap. */
export interface LabelItem {
  id: string;
  p: Vec3;
}

const tmp = new THREE.Vector3();

type Rect = [number, number, number, number];
const overlaps = (a: Rect, b: Rect) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

/**
 * Positions the DOM labels over their stars and hides any label that would
 * cover one placed before it (items come in priority order). A module
 * function: it writes to DOM nodes, not to React state. Sizes are read before
 * any write, so a frame costs at most one layout.
 */
function placeLabels(camera: THREE.Camera, size: { width: number; height: number }, items: LabelItem[], els: Map<string, HTMLElement>) {
  const boxes = items.map((it) => {
    const el = els.get(it.id);
    return el ? { el, w: el.offsetWidth, h: el.offsetHeight } : null;
  });
  const placed: Rect[] = [];
  items.forEach((it, i) => {
    const box = boxes[i];
    if (!box) return;
    tmp.set(it.p[0], it.p[1], it.p[2]).project(camera);
    // Kept inside the map horizontally, so labels near the edge are not cut.
    const x = Math.min(size.width - box.w / 2 - 4, Math.max(box.w / 2 + 4, ((tmp.x + 1) / 2) * size.width));
    const y = ((1 - tmp.y) / 2) * size.height;
    const rect: Rect = [x - box.w / 2 - 3, y - 10 - box.h - 2, box.w + 6, box.h + 4];
    const visible = tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05 && !placed.some((r) => overlaps(r, rect));
    if (!visible) {
      box.el.style.opacity = '0';
      return;
    }
    placed.push(rect);
    box.el.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${(y - 10).toFixed(1)}px)`;
    box.el.style.opacity = String(Math.max(0.5, Math.min(1, 1.6 - tmp.z * 0.9)));
  });
}

function LabelProjector({ items, els }: { items: LabelItem[]; els: RefObject<Map<string, HTMLElement>> }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  useFrame(() => placeLabels(camera, size, items, els.current));
  return null;
}

/* ─────────────────────────────── Scene ─────────────────────────────── */

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export default function UniverseScene({
  nodes,
  edges,
  selected,
  frame,
  emphasis,
  flow,
  focusNonce,
  autoRotate,
  labels,
  labelEls,
  onHover,
  onSelect,
  fallback,
}: {
  nodes: UniverseNode[];
  edges: UniverseEdge[];
  selected: string | null;
  /** Stars the camera should frame together (e.g. a prerequisite path); null = the selected star or the overview. */
  frame: string[] | null;
  /** Ids drawn at full strength; null = everything. */
  emphasis: Set<string> | null;
  /** Prerequisite edges to animate (from → to). */
  flow: [string, string][];
  /** Bumped to fly the camera again (e.g. "back to the overview"). */
  focusNonce: number;
  autoRotate: boolean;
  labels: LabelItem[];
  labelEls: RefObject<Map<string, HTMLElement>>;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
  fallback: ReactNode;
}) {
  const [webgl] = useState(hasWebGL);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const reduced = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  useEffect(() => () => setCursor(''), []);

  const lines = useMemo(() => {
    const on = (id: string) => !emphasis || emphasis.has(id);
    const groups: Record<'hierarchy' | 'prerequisite' | 'assoc' | 'dim', [Vec3, Vec3][]> = { hierarchy: [], prerequisite: [], assoc: [], dim: [] };
    for (const e of edges) {
      const a = byId.get(e.from);
      const b = byId.get(e.to);
      if (!a || !b) continue;
      const key = !on(e.from) || !on(e.to) ? 'dim' : e.kind === 'hierarchy' ? 'hierarchy' : e.kind === 'prerequisite' ? 'prerequisite' : 'assoc';
      groups[key].push([a.p, b.p]);
    }
    return groups;
  }, [edges, byId, emphasis]);

  const flowPairs = useMemo(
    () => flow.flatMap(([f, t]) => (byId.has(f) && byId.has(t) ? [[byId.get(f)!.p, byId.get(t)!.p] as [Vec3, Vec3]] : [])),
    [flow, byId],
  );
  const shot = useMemo<Shot | null>(() => {
    const pts = (frame ?? []).flatMap((id) => (byId.has(id) ? [byId.get(id)!.p] : []));
    if (pts.length > 1) {
      const c: Vec3 = [0, 1, 2].map((k) => pts.reduce((acc, p) => acc + p[k]!, 0) / pts.length) as Vec3;
      const radius = Math.max(...pts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]))) + 1;
      return { target: c, radius };
    }
    const p = selected ? byId.get(selected)?.p : undefined;
    return p ? { target: p, radius: 0 } : null;
  }, [frame, selected, byId]);

  // This module only loads in the browser (next/dynamic, ssr: false), so the check never runs on the server.
  if (!webgl) return <>{fallback}</>;
  return (
    <SceneBoundary fallback={fallback}>
      <Canvas
        camera={{ position: [0, 60, 300], fov: FOV, near: 0.5, far: 2000 }}
        dpr={[1, 2]}
        onPointerMissed={() => onSelect(null)}
        gl={{ antialias: true, alpha: true }}
        aria-hidden
      >
        <ambientLight intensity={0.6} />
        <pointLight position={[0, 0, 0]} intensity={400} color="#9ddcff" />
        <StarDust />
        <Segments pairs={lines.hierarchy} color="#2f8fa0" opacity={0.3} />
        <Segments pairs={lines.prerequisite} color="#b9c8d6" opacity={0.2} />
        <Segments pairs={lines.assoc} color="#8193a7" opacity={0.12} />
        <Segments pairs={lines.dim} color="#8193a7" opacity={0.04} />
        {flowPairs.map(([a, b], i) => (
          <Line key={`hl-${i}`} points={[a, b]} color={HIGHLIGHT} lineWidth={1.4} transparent opacity={0.7} />
        ))}
        {reduced ? null : <Flow pairs={flowPairs} />}
        {nodes.map((n, i) => (
          <Star
            key={n.id}
            node={n}
            index={i}
            dim={!!emphasis && !emphasis.has(n.id)}
            focused={n.id === selected}
            animate={!reduced}
            onHover={onHover}
            onSelect={onSelect}
          />
        ))}
        <OrbitControls makeDefault enableDamping dampingFactor={0.08} minDistance={8} maxDistance={260} autoRotate={autoRotate && !reduced && !selected} autoRotateSpeed={0.35} />
        <Rig shot={shot} nonce={focusNonce} reduced={reduced} />
        <LabelProjector items={labels} els={labelEls} />
      </Canvas>
    </SceneBoundary>
  );
}
