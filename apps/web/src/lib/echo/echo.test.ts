import { beforeAll, describe, expect, it } from 'vitest';
import { HEART_SOLIDS_URL } from '@/components/heart/model-url';
import { readModelFile } from '@/components/heart/read-file';
import { ANATOMY_STRUCTURES } from '@medstudy/content/anatomy';
import { cross, deg, normalize, rotate, sectionMesh, signedAngle, weld, type MeshData, type Vec3 } from './geometry';
import { analyzeSection, renderBMode, sectionInImage, structureAt, type SectionAnalysis } from './image';
import { visibleStructures } from './labels';
import { planeNormal, toImage } from './probe';
import { echoQuizCase, gradeEchoQuiz } from './quiz';
import { buildEchoScene, type EchoScene } from './scene';
import {
  ECHO_VIEWS,
  ECHO_VIEW_BY_ID,
  VIEW_TOLERANCE,
  echoRig,
  nearestView,
  rigFrame,
  type EchoRig,
  type EchoViewId,
} from './views';

const HALF = Math.PI / 4;

describe('plane sections', () => {
  // A cube of side 2 centred on the origin, with every face split in two triangles.
  const cube: MeshData = (() => {
    const p = [-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1];
    const faces = [
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
    ];
    const idx = faces.flatMap(([a, b, c, d]) => [a!, b!, c!, a!, c!, d!]);
    return { id: 'cube', positions: new Float32Array(p), indices: new Uint32Array(idx) };
  })();

  it('cuts a closed mesh into one closed loop', () => {
    const chains = sectionMesh(cube, [0, 0, 0.3], [0, 0, 1]);
    expect(chains).toHaveLength(1);
    expect(chains[0]!.closed).toBe(true);
    for (const p of chains[0]!.points) {
      expect(Math.abs(p[2] - 0.3)).toBeLessThan(1e-6);
      expect(Math.max(Math.abs(p[0]), Math.abs(p[1]))).toBeCloseTo(1, 6);
    }
  });

  it('returns nothing when the plane misses the mesh, and chains across welded seams', () => {
    expect(sectionMesh(cube, [0, 0, 3], [0, 0, 1])).toEqual([]);
    // Duplicate every vertex per triangle (as a mesh with split normals would be): welding restores the loop.
    const flat = new Float32Array(cube.indices.length * 3);
    cube.indices.forEach((v, i) => flat.set(cube.positions.subarray(v * 3, v * 3 + 3), i * 3));
    const split: MeshData = { id: 'x', positions: flat, indices: Uint32Array.from(cube.indices, (_, i) => i) };
    expect(sectionMesh(split, [0, 0, 0.3], [0, 0, 1]).every((c) => !c.closed)).toBe(true);
    const welded = { id: 'x', ...weld(split.positions, split.indices) };
    expect(welded.positions.length).toBe(24);
    expect(sectionMesh(welded, [0, 0, 0.3], [0, 0, 1])).toHaveLength(1);
  });

  it('rotates right-handed and measures signed angles about an axis', () => {
    const z: Vec3 = [0, 0, 1];
    const r = rotate([1, 0, 0], z, Math.PI / 2);
    expect(r[1]).toBeCloseTo(1, 9);
    expect(deg(signedAngle([1, 0, 0], r, z))).toBeCloseTo(90, 9);
    expect(normalize(cross([1, 0, 0], [0, 1, 0]))).toEqual([0, 0, 1]);
  });
});

describe('echocardiographic views on the 3D heart', () => {
  let scene: EchoScene;
  let rig: EchoRig;
  const shown = new Map<EchoViewId, SectionAnalysis>();
  const anchor = (v: EchoViewId, id: string) => shown.get(v)!.structures.find((s) => s.id === id)?.anchor ?? null;

  beforeAll(async () => {
    scene = buildEchoScene(await readModelFile(HEART_SOLIDS_URL));
    rig = echoRig(scene);
    for (const v of ECHO_VIEWS)
      shown.set(
        v.id,
        analyzeSection(sectionInImage(scene, rigFrame(rig, rig.poses[v.id])), { depth: v.depth, halfAngle: HALF }),
      );
  }, 30_000);

  it('reads a closed solid for every structure', () => {
    for (const s of ANATOMY_STRUCTURES)
      if (['chambers', 'subvalvular', 'valves', 'vessels', 'fat'].includes(s.layer)) expect(scene.byId.has(s.id), s.id).toBe(true);
    for (const m of scene.meshes) {
      // The cusps of the aortic valve end where the wall of its root begins.
      if (m.id === 'aortic_valve') continue;
      const edges = new Map<string, number>();
      m.indices.forEach((a, i) => {
        const b = m.indices[i - (i % 3) + ((i + 1) % 3)]!;
        const key = `${Math.min(a, b)},${Math.max(a, b)}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      });
      const open = [...edges.values()].filter((n) => n % 2 === 1).length;
      expect(open, `${m.id}: open edges`).toBe(0);
    }
    expect(rig.landmarks.lvLength).toBeGreaterThan(7);
    expect(rig.landmarks.lvLength).toBeLessThan(12);
  });

  it('points the index marker where the guideline says (+x is the patient’s left, +y superior)', () => {
    const plax = rigFrame(rig, rig.poses.plax).lateral;
    expect(plax[0]).toBeLessThan(0); // right shoulder
    expect(plax[1]).toBeGreaterThan(0);
    const psax = rigFrame(rig, rig.poses.psax_av).lateral;
    expect(psax[0]).toBeGreaterThan(0); // left shoulder: 90° clockwise from the long axis
    expect(psax[1]).toBeGreaterThan(0);
    expect(rigFrame(rig, rig.poses.a4c).lateral[0]).toBeGreaterThan(0); // towards the patient's left
    expect(rigFrame(rig, rig.poses.subcostal_4c).lateral[0]).toBeGreaterThan(0);
  });

  it('finds the two- and three-chamber planes about 60° and 120° counterclockwise from the four-chamber', () => {
    expect(rig.poses.a2c.rotation).toBeLessThan(-45);
    expect(rig.poses.a2c.rotation).toBeGreaterThan(-75);
    expect(rig.poses.a3c.rotation).toBeLessThan(-105);
    expect(rig.poses.a3c.rotation).toBeGreaterThan(-135);
  });

  it('sweeps the short axis from the great vessels to the apex by tilting', () => {
    const t = (['psax_great_vessels', 'psax_av', 'psax_mv', 'psax_pm', 'psax_apex'] as const).map(
      (v) => rig.poses[v].tilt,
    );
    for (let i = 1; i < t.length; i++) expect(t[i]!).toBeLessThan(t[i - 1]!);
  });

  it.each(ECHO_VIEWS.map((v) => [v.id, v.structures] as const))('%s shows every structure it lists', (id, ids) => {
    const a = shown.get(id)!;
    for (const s of ids) {
      const hit = a.structures.find((x) => x.id === s);
      expect(hit?.area ?? 0, `${id}: ${s}`).toBeGreaterThanOrEqual(0.15);
      expect(hit?.anchor, `${id}: ${s} label`).not.toBeNull();
      expect(structureAt(a, hit!.anchor![0], hit!.anchor![1]), `${id}: ${s} under its label`).toBe(s);
    }
    // And each is named on the image, not dropped as a sliver.
    expect(visibleStructures(a).map((x) => x.id)).toEqual(expect.arrayContaining(ids));
  });

  it('lays out the four-chamber view as the guideline describes', () => {
    const f = rigFrame(rig, rig.poses.a4c);
    const [ax, ay] = toImage(f, rig.landmarks.apex);
    expect(Math.abs(ax)).toBeLessThan(1); // apex at the top centre
    expect(ay).toBeLessThan(3);
    expect(anchor('a4c', 'left_ventricle')![0]).toBeGreaterThan(anchor('a4c', 'right_ventricle')![0]); // left heart on the right
    expect(anchor('a4c', 'left_atrium')![0]).toBeGreaterThan(anchor('a4c', 'right_atrium')![0]);
    expect(anchor('a4c', 'left_atrium')![1]).toBeGreaterThan(anchor('a4c', 'left_ventricle')![1]); // atria at the bottom
  });

  it('puts the aorta on the right of the long-axis views and keeps the apex out of the parasternal one', () => {
    expect(anchor('plax', 'aortic_valve')![0]).toBeGreaterThan(anchor('plax', 'left_ventricle')![0]);
    const [x, y] = toImage(rigFrame(rig, rig.poses.plax), rig.landmarks.apex);
    expect(Math.abs(Math.atan2(x, y))).toBeGreaterThan(HALF);
    expect(anchor('a3c', 'aortic_valve')![0]).toBeGreaterThan(anchor('a3c', 'mitral_valve')![0]);
  });

  it('shows the right ventricle in front of and to the left of the left ventricle in short axis', () => {
    const rv = anchor('psax_pm', 'right_ventricle')!;
    const lv = anchor('psax_pm', 'left_ventricle')!;
    expect(rv[0]).toBeLessThan(lv[0]);
    expect(rv[1]).toBeLessThan(lv[1]);
  });

  it('leaves the right heart out of the two-chamber view and puts the left ventricle right of the right one subcostally', () => {
    const rv = shown.get('a2c')!.structures.find((s) => s.id === 'right_ventricle');
    expect(rv?.area ?? 0).toBeLessThan(0.15);
    expect(anchor('subcostal_4c', 'left_ventricle')![0]).toBeGreaterThan(anchor('subcostal_4c', 'right_ventricle')![0]);
  });

  it('keeps the plane normal pointing away from the viewer of the image', () => {
    const f = rigFrame(rig, rig.poses.a4c);
    const n = planeNormal(f);
    // Screen right × screen down points into the screen.
    expect(cross(f.lateral, f.beam).every((c, i) => Math.abs(c - n[i]!) < 1e-9)).toBe(true);
  });

  it('draws blood dark and myocardium bright, the same way every time', () => {
    const v = ECHO_VIEW_BY_ID.get('a4c')!;
    const chains = sectionInImage(scene, rigFrame(rig, rig.poses.a4c));
    const sector = { depth: v.depth, halfAngle: HALF };
    const img = renderBMode(chains, { width: 320, height: 240, sector });
    const again = renderBMode(chains, { width: 320, height: 240, sector });
    expect(again.data).toEqual(img.data);
    const at = (p: [number, number]) => {
      const px = Math.round(img.originX + p[0] * img.scale);
      const py = Math.round(img.originY + p[1] * img.scale);
      return img.data[(py * img.width + px) * 4]!;
    };
    const lvCavity = anchor('a4c', 'left_ventricle')!;
    const septum = anchor('a4c', 'interventricular_septum')!;
    expect(at(septum)).toBeGreaterThan(at(lvCavity) + 40);
  });

  it('recognises each standard pose as itself, within the tolerance', () => {
    for (const v of ECHO_VIEWS) {
      const p = rig.poses[v.id];
      expect(nearestView(rig, p)).toEqual({ id: v.id, distance: 0 });
      const off = nearestView(rig, { ...p, rotation: p.rotation + VIEW_TOLERANCE / 2 });
      expect(off.distance).toBeLessThanOrEqual(VIEW_TOLERANCE);
    }
  });
});

describe('Riconosci la vista', () => {
  it('builds the same case from the same seed, asking only about listed structures', () => {
    for (let seed = 1; seed < 200; seed += 7) {
      const c = echoQuizCase(seed);
      expect(echoQuizCase(seed)).toEqual(c);
      expect(ECHO_VIEW_BY_ID.get(c.viewId)!.structures).toContain(c.target);
      expect(c.structureOptions).toContain(c.target);
      expect(new Set(c.structureOptions).size).toBe(c.structureOptions.length);
      expect(c.structureOptions.length).toBe(5);
    }
    const views = new Set(Array.from({ length: 300 }, (_, i) => echoQuizCase(i + 1).viewId));
    expect(views.size).toBe(ECHO_VIEWS.length);
  });

  it('grades the view (half for the right window) and the structure', () => {
    const c = echoQuizCase(4242);
    expect(gradeEchoQuiz(4242, { view: c.viewId, structure: c.target })).toMatchObject({ score: 2, max: 2 });
    const sameWindow = ECHO_VIEWS.find((v) => v.window === ECHO_VIEW_BY_ID.get(c.viewId)!.window && v.id !== c.viewId)!;
    const r = gradeEchoQuiz(4242, { view: sameWindow.id, structure: null });
    expect(r.steps.map((s) => s.outcome)).toEqual(['partial', 'skipped']);
    expect(r.score).toBe(0.5);
  });
});
