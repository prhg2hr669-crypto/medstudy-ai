/**
 * Deterministic 3D layout of the knowledge graph: every area of the syllabus
 * is a constellation anchored on a flattened sphere, topics settle around it
 * under springs (hierarchy and prerequisites) and mutual repulsion. Seeded, so
 * the universe looks the same on every visit and for every student.
 */

export type Vec3 = [number, number, number];

export interface LayoutTopic {
  id: string;
  parentId: string | null;
  kind: string;
}

export interface LayoutEdge {
  from: string;
  to: string;
  kind: 'prerequisite' | 'related' | 'clinical_link';
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The area a topic belongs to: its ancestor just below the root. */
export function areaOf(id: string, byId: Map<string, LayoutTopic>, rootId: string): string {
  let t = byId.get(id);
  while (t?.parentId && t.parentId !== rootId) t = byId.get(t.parentId);
  return t?.id ?? id;
}

export function layoutUniverse(topics: LayoutTopic[], edges: LayoutEdge[], rootId = 'cv'): Map<string, Vec3> {
  const rand = mulberry32(20261201);
  const byId = new Map(topics.map((t) => [t.id, t]));
  const areas = topics.filter((t) => t.parentId === rootId).map((t) => t.id);
  const R = 34;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const anchors = new Map<string, Vec3>(
    areas.map((id, i) => {
      const y = areas.length > 1 ? 1 - (i / (areas.length - 1)) * 2 : 0;
      const r = Math.sqrt(1 - y * y);
      const th = golden * i;
      return [id, [Math.cos(th) * r * R, y * R * 0.55, Math.sin(th) * r * R] as Vec3];
    }),
  );
  anchors.set(rootId, [0, 0, 0]);

  const ids = topics.map((t) => t.id);
  const index = new Map(ids.map((id, i) => [id, i]));
  const areaIdx = ids.map((id) => (id === rootId ? rootId : areaOf(id, byId, rootId)));
  const pos: Vec3[] = ids.map((id, i) => {
    const a = anchors.get(areaIdx[i]!) ?? [0, 0, 0];
    if (id === rootId) return [0, 0, 0];
    if (anchors.has(id)) return [...anchors.get(id)!] as Vec3;
    return [a[0] + (rand() - 0.5) * 12, a[1] + (rand() - 0.5) * 12, a[2] + (rand() - 0.5) * 12];
  });

  type Spring = { a: number; b: number; rest: number; k: number };
  const springs: Spring[] = [];
  for (const t of topics) {
    if (!t.parentId || !index.has(t.parentId)) continue;
    const toRoot = t.parentId === rootId;
    springs.push({ a: index.get(t.id)!, b: index.get(t.parentId)!, rest: toRoot ? R : 5, k: toRoot ? 0.01 : 0.08 });
  }
  for (const e of edges) {
    if (!index.has(e.from) || !index.has(e.to)) continue;
    springs.push({ a: index.get(e.from)!, b: index.get(e.to)!, rest: 12, k: e.kind === 'prerequisite' ? 0.012 : 0.006 });
  }

  const n = ids.length;
  const ITER = 360;
  for (let it = 0; it < ITER; it++) {
    const alpha = 1 - it / ITER;
    const force: Vec3[] = ids.map(() => [0, 0, 0]);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = pos[i]![0] - pos[j]![0];
        const dy = pos[i]![1] - pos[j]![1];
        const dz = pos[i]![2] - pos[j]![2];
        const d2 = dx * dx + dy * dy + dz * dz + 0.01;
        const d = Math.sqrt(d2);
        const f = Math.min(3, 10 / d2);
        force[i]![0] += (f * dx) / d;
        force[i]![1] += (f * dy) / d;
        force[i]![2] += (f * dz) / d;
        force[j]![0] -= (f * dx) / d;
        force[j]![1] -= (f * dy) / d;
        force[j]![2] -= (f * dz) / d;
      }
    }
    for (const s of springs) {
      const pa = pos[s.a]!;
      const pb = pos[s.b]!;
      const dx = pb[0] - pa[0];
      const dy = pb[1] - pa[1];
      const dz = pb[2] - pa[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6;
      const f = s.k * (d - s.rest);
      force[s.a]![0] += (f * dx) / d;
      force[s.a]![1] += (f * dy) / d;
      force[s.a]![2] += (f * dz) / d;
      force[s.b]![0] -= (f * dx) / d;
      force[s.b]![1] -= (f * dy) / d;
      force[s.b]![2] -= (f * dz) / d;
    }
    for (let i = 0; i < n; i++) {
      const id = ids[i]!;
      if (id === rootId) continue;
      const anchor = anchors.get(anchors.has(id) ? id : areaIdx[i]!) ?? [0, 0, 0];
      const kg = anchors.has(id) ? 0.3 : 0.06;
      const f = force[i]!;
      f[0] += (anchor[0] - pos[i]![0]) * kg;
      f[1] += (anchor[1] - pos[i]![1]) * kg;
      f[2] += (anchor[2] - pos[i]![2]) * kg;
      const len = Math.hypot(f[0], f[1], f[2]);
      const step = Math.min(len, 2) * alpha;
      if (len > 1e-9) {
        pos[i]![0] += (f[0] / len) * step;
        pos[i]![1] += (f[1] / len) * step;
        pos[i]![2] += (f[2] / len) * step;
      }
    }
  }
  const r2 = (v: number) => Math.round(v * 100) / 100;
  return new Map(ids.map((id, i) => [id, pos[i]!.map(r2) as Vec3]));
}
