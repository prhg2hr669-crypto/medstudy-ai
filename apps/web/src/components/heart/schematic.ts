import * as THREE from 'three';

/**
 * Schematic structures the HRA mesh does not contain (great vessels, coronary
 * tree, conduction system). They are drawn as labelled tubes placed from
 * landmarks measured on the segmented chambers, never presented as segmented
 * anatomy: every one of them is `schematic: true` in the content and the UI
 * says so.
 *
 * Model frame (after processing): centimetres, origin at the centre of the
 * heart, +x = patient's left, +y = superior, +z = anterior.
 */

export interface SchematicPiece {
  structureId: string;
  curve: THREE.Curve<THREE.Vector3>;
  radius: number;
  /** Rendered as a small ellipsoid instead of a tube (nodes). */
  node?: boolean;
}

export interface Landmarks {
  center: THREE.Vector3;
  aorticValve: THREE.Vector3;
  pulmonaryValve: THREE.Vector3;
  mitralValve: THREE.Vector3;
  tricuspidValve: THREE.Vector3;
  raTop: THREE.Vector3;
  raBottom: THREE.Vector3;
  apex: THREE.Vector3;
  la: THREE.Box3;
  bounds: THREE.Box3;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const curve = (pts: THREE.Vector3[]) => new THREE.CatmullRomCurve3(pts, false, 'centripetal');

/** World-space vertices of a mesh (decoding quantized attributes). */
export function worldVertices(mesh: THREE.Mesh, step = 1): THREE.Vector3[] {
  const pos = mesh.geometry.getAttribute('position');
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < pos.count; i += step) out.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
  return out;
}

export function centerOf(mesh: THREE.Mesh): THREE.Vector3 {
  return new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
}

export function measureLandmarks(byStructure: Map<string, THREE.Mesh>): Landmarks | null {
  const need = ['left_ventricle', 'right_atrium', 'left_atrium', 'aortic_valve', 'pulmonary_valve', 'mitral_valve', 'tricuspid_valve'];
  if (!need.every((id) => byStructure.has(id))) return null;
  const bounds = new THREE.Box3();
  for (const m of byStructure.values()) bounds.expandByObject(m);
  const ra = worldVertices(byStructure.get('right_atrium')!, 3);
  const lv = worldVertices(byStructure.get('left_ventricle')!, 3);
  const mitral = centerOf(byStructure.get('mitral_valve')!);
  const raTop = ra.reduce((a, b) => (b.y > a.y ? b : a));
  const raBottom = ra.reduce((a, b) => (b.y - 0.3 * b.z < a.y - 0.3 * a.z ? b : a));
  const apex = lv.reduce((a, b) => (b.distanceTo(mitral) > a.distanceTo(mitral) ? b : a));
  return {
    center: bounds.getCenter(new THREE.Vector3()),
    aorticValve: centerOf(byStructure.get('aortic_valve')!),
    pulmonaryValve: centerOf(byStructure.get('pulmonary_valve')!),
    mitralValve: mitral,
    tricuspidValve: centerOf(byStructure.get('tricuspid_valve')!),
    raTop,
    raBottom,
    apex,
    la: new THREE.Box3().setFromObject(byStructure.get('left_atrium')!),
    bounds,
  };
}

/**
 * Snap guide points onto the outer surface of the chambers: cast a ray from
 * the heart centre through each point and keep the farthest hit, lifted a
 * little so the tube sits on the epicardium.
 */
function onSurface(points: THREE.Vector3[], center: THREE.Vector3, targets: THREE.Object3D[], lift: number): THREE.Vector3[] {
  const ray = new THREE.Raycaster();
  return points.map((p) => {
    const dir = p.clone().sub(center).normalize();
    ray.set(center, dir);
    ray.far = 40;
    const hits = ray.intersectObjects(targets, false);
    const far = hits.length ? hits[hits.length - 1]!.point : p;
    return far.clone().add(dir.multiplyScalar(lift));
  });
}

export function buildSchematic(L: Landmarks, chambers: THREE.Object3D[]): SchematicPiece[] {
  const top = L.bounds.max.y;
  const bottom = L.bounds.min.y;
  const a = L.aorticValve;
  const p = L.pulmonaryValve;
  const pieces: SchematicPiece[] = [];

  /* Great vessels */
  pieces.push({
    structureId: 'aorta',
    radius: 1.2,
    curve: curve([
      a.clone(),
      a.clone().add(v(-0.4, 2.2, 0.5)),
      v(a.x - 0.3, top + 2.2, a.z + 0.2),
      v(a.x + 1.4, top + 3.4, a.z - 1.5),
      v(a.x + 3.0, top + 2.4, a.z - 3.5),
      v(a.x + 3.3, top - 0.8, L.la.min.z - 1.1),
      v(a.x + 3.3, bottom - 2.5, L.la.min.z - 1.1),
    ]),
  });
  const bif = p.clone().add(v(1.0, 2.8, -1.6));
  pieces.push({ structureId: 'pulmonary_trunk', radius: 1.05, curve: curve([p.clone(), p.clone().add(v(0.6, 1.5, -0.4)), bif]) });
  pieces.push({ structureId: 'pulmonary_trunk', radius: 0.7, curve: curve([bif, bif.clone().add(v(2.2, 0.3, -1.0)), bif.clone().add(v(3.8, -0.3, -1.7))]) });
  pieces.push({ structureId: 'pulmonary_trunk', radius: 0.7, curve: curve([bif, bif.clone().add(v(-2.0, 0.1, -1.3)), bif.clone().add(v(-4.4, -0.5, -1.7))]) });
  pieces.push({
    structureId: 'superior_vena_cava',
    radius: 0.9,
    curve: curve([L.raTop.clone().add(v(0, -1.2, 0)), L.raTop.clone().add(v(0.1, 1.5, -0.2)), L.raTop.clone().add(v(0.2, 4.5, -0.5))]),
  });
  pieces.push({
    structureId: 'inferior_vena_cava',
    radius: 1.0,
    curve: curve([L.raBottom.clone().add(v(0, 1.0, 0.2)), L.raBottom.clone().add(v(0.1, -1.5, -0.2)), L.raBottom.clone().add(v(0.2, -4.0, -0.4))]),
  });
  const la = L.la;
  const lac = la.getCenter(new THREE.Vector3());
  for (const [sx, sy] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    const start = v(lac.x + sx * (la.max.x - la.min.x) * 0.3, lac.y + sy * (la.max.y - la.min.y) * 0.18, la.min.z + 0.9);
    pieces.push({
      structureId: 'pulmonary_veins',
      radius: 0.5,
      curve: curve([start, start.clone().add(v(sx * 1.2, sy * 0.3, -1.2)), start.clone().add(v(sx * 3.2, sy * 0.5, -1.8))]),
    });
  }

  /* Coronary tree, snapped onto the epicardium */
  const c = L.center;
  const lmEnd = v(a.x + 2.6, a.y + 0.2, a.z + 0.2);
  const lm = onSurface([a.clone().add(v(0.9, 0.2, -0.2)), v(a.x + 1.8, a.y + 0.3, a.z + 0.1), lmEnd], c, chambers, 0.35);
  pieces.push({ structureId: 'left_main_coronary', radius: 0.22, curve: curve(lm) });
  const lad = onSurface(
    [lmEnd, v(lmEnd.x - 0.1, lmEnd.y - 0.6, lmEnd.z + 2.0), v(1.9, 0.4, 3.8), v(2.4, -1.8, 4.6), L.apex.clone()],
    c,
    chambers,
    0.3,
  );
  pieces.push({ structureId: 'lad', radius: 0.18, curve: curve(lad) });
  const lcx = onSurface([lmEnd, v(lmEnd.x + 1.5, lmEnd.y - 0.6, lmEnd.z - 1.0), v(4.6, 0.8, -2.2), v(4.4, -0.4, -3.8)], c, chambers, 0.3);
  pieces.push({ structureId: 'lcx', radius: 0.17, curve: curve(lcx) });
  const crux = v(-1.4, -3.6, -2.8);
  const rca = onSurface([a.clone().add(v(-0.6, 0, 1.0)), v(-2.6, 1.0, 2.2), v(-4.6, -0.8, 1.6), v(-4.4, -3.2, -0.6), crux], c, chambers, 0.3);
  pieces.push({ structureId: 'rca', radius: 0.19, curve: curve(rca) });
  const pda = onSurface([crux, v(0.2, -4.6, -1.0), v(1.4, -4.8, 1.0), v(2.4, -4.4, 2.8)], c, chambers, 0.3);
  pieces.push({ structureId: 'pda', radius: 0.15, curve: curve(pda) });
  const cs = onSurface([v(3.4, -0.6, -3.6), v(1.6, -1.8, -3.9), v(-0.8, -2.4, -3.2), v(-2.2, -2.2, -2.2)], c, chambers, 0.32);
  pieces.push({ structureId: 'coronary_sinus', radius: 0.26, curve: curve(cs) });

  /* Conduction system: inside the heart, visible in ghost mode */
  const t = L.tricuspidValve;
  const m = L.mitralValve;
  const sa = L.raTop.clone().add(v(-0.3, -1.4, 0.6));
  const av = t.clone().lerp(m, 0.42).add(v(0, 0.5, 0.2));
  const hisEnd = av.clone().add(v(1.1, -0.4, 1.0));
  pieces.push({ structureId: 'sa_node', radius: 0.42, node: true, curve: curve([sa, sa.clone().add(v(0.01, 0.01, 0.01))]) });
  pieces.push({ structureId: 'av_node', radius: 0.36, node: true, curve: curve([av, av.clone().add(v(0.01, 0.01, 0.01))]) });
  pieces.push({ structureId: 'his_bundle', radius: 0.16, curve: curve([av, av.clone().lerp(hisEnd, 0.5).add(v(0, -0.1, 0)), hisEnd]) });
  const ap = L.apex;
  const lbbEnd = hisEnd.clone().lerp(ap, 0.75).add(v(0.5, 0, -0.4));
  const rbbEnd = hisEnd.clone().lerp(ap, 0.7).add(v(-1.2, 0.2, 0.3));
  pieces.push({ structureId: 'left_bundle_branch', radius: 0.12, curve: curve([hisEnd, hisEnd.clone().lerp(lbbEnd, 0.5).add(v(0.5, 0, -0.2)), lbbEnd]) });
  pieces.push({ structureId: 'right_bundle_branch', radius: 0.1, curve: curve([hisEnd, hisEnd.clone().lerp(rbbEnd, 0.5).add(v(-0.5, 0, 0.1)), rbbEnd]) });
  const fan = [
    v(0.9, -0.6, 0.6),
    v(0.2, -1.1, 1.1),
    v(1.3, 0.3, 0.9),
    v(-0.4, -0.9, 0.5),
    v(0.6, 0.6, -0.8),
  ];
  for (const [i, d] of fan.entries()) {
    const from = i % 2 === 0 ? lbbEnd : rbbEnd;
    pieces.push({ structureId: 'purkinje_network', radius: 0.05, curve: curve([from, from.clone().add(d.clone().multiplyScalar(0.6)), from.clone().add(d.clone().multiplyScalar(1.4))]) });
  }
  return pieces;
}
