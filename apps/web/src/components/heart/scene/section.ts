import * as THREE from 'three';
import type { SceneSection } from '../views';
import { COLORS, GOLD, ICE } from './palette';

/** The echo section in the 3D scene: cut faces, fan and transducer. */

function inLoop(p: THREE.Vector2, loop: THREE.Vector2[]): boolean {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i]!;
    const c = loop[j]!;
    if (a.y > p.y !== c.y > p.y && p.x < ((c.x - a.x) * (p.y - a.y)) / (c.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Even-odd shapes from the loops of one structure: a loop inside an odd number of others is a hole. */
export function shapesOf(loops: THREE.Vector2[][]): THREE.Shape[] {
  const ok = loops.filter((l) => l.length >= 3);
  const depth = ok.map((l, i) => ok.filter((m, j) => j !== i && inLoop(l[0]!, m)).length);
  const area = ok.map((l) => Math.abs(THREE.ShapeUtils.area(l)));
  const shapes = new Map<number, THREE.Shape>();
  ok.forEach((l, i) => {
    if (depth[i]! % 2 === 0) shapes.set(i, new THREE.Shape(l));
  });
  ok.forEach((l, i) => {
    if (depth[i]! % 2 === 0) return;
    let parent = -1;
    ok.forEach((m, j) => {
      if (depth[j] === depth[i]! - 1 && j !== i && inLoop(l[0]!, m) && (parent < 0 || area[j]! < area[parent]!))
        parent = j;
    });
    shapes.get(parent)?.holes.push(new THREE.Path(l));
  });
  return [...shapes.values()];
}

export interface SectionObjects {
  group: THREE.Group;
  /** The cut, in the model frame: keeps the half the normal points into. */
  plane: THREE.Plane;
  /** Orientation that turns the plane to face the camera, transducer on top. */
  facing: THREE.Quaternion;
  dispose(): void;
}

export function buildSection(s: SceneSection): SectionObjects {
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T): T => {
    owned.push(x);
    return x;
  };
  const group = new THREE.Group();
  const o = new THREE.Vector3(...s.probe.position);
  const b = new THREE.Vector3(...s.probe.beam).normalize();
  const l = new THREE.Vector3(...s.probe.lateral).normalize();
  const n = new THREE.Vector3().crossVectors(l, b).normalize();
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, o);
  const facing = new THREE.Quaternion()
    .setFromRotationMatrix(new THREE.Matrix4().makeBasis(l, b.clone().negate(), n.clone().negate()))
    .invert();

  /* Cut faces, a hair in front of the cut so they never flicker against it. */
  if (s.clip) {
    const basis = new THREE.Matrix4().makeBasis(l, b, n).setPosition(o.clone().addScaledVector(n, -0.012));
    const r = new THREE.Vector3();
    for (const cap of s.caps) {
      const loops = cap.loops.map((loop) =>
        loop.map(([x, y, z]) => {
          r.set(x, y, z).sub(o);
          return new THREE.Vector2(r.dot(l), r.dot(b));
        }),
      );
      const shapes = shapesOf(loops);
      if (!shapes.length) continue;
      const geometry = own(new THREE.ShapeGeometry(shapes));
      geometry.applyMatrix4(basis);
      const color = new THREE.Color(COLORS[cap.id] ?? '#c4c4c4').lerp(new THREE.Color('#ffffff'), 0.16);
      const material = own(
        new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }),
      );
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.structureId = cap.id;
      group.add(mesh);
    }
  }

  /* The fan of the image. */
  const K = 48;
  const pts: number[] = [o.x, o.y, o.z];
  const d = new THREE.Vector3();
  for (let k = 0; k <= K; k++) {
    const th = -s.halfAngle + (2 * s.halfAngle * k) / K;
    d.copy(l).multiplyScalar(Math.sin(th)).addScaledVector(b, Math.cos(th)).multiplyScalar(s.depth).add(o);
    pts.push(d.x, d.y, d.z);
  }
  const fanGeometry = own(new THREE.BufferGeometry());
  fanGeometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  fanGeometry.setIndex(Array.from({ length: K }, (_, k) => [0, k + 1, k + 2]).flat());
  const lift = new THREE.Vector3().copy(n).multiplyScalar(-0.03);
  const fan = new THREE.Mesh(
    fanGeometry,
    own(
      new THREE.MeshBasicMaterial({
        color: ICE,
        transparent: true,
        opacity: s.clip ? 0.07 : 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    ),
  );
  fan.position.copy(lift);
  fan.renderOrder = 3;
  fan.raycast = () => {};
  // The outline: the same points without the triangles' index, so the loop runs round the edge.
  const edgeGeometry = own(new THREE.BufferGeometry());
  edgeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const edge = new THREE.LineLoop(
    edgeGeometry,
    own(new THREE.LineBasicMaterial({ color: ICE, transparent: true, opacity: 0.75 })),
  );
  edge.position.copy(lift);
  edge.renderOrder = 3;
  edge.raycast = () => {};
  group.add(fan, edge);

  /* The transducer: body along the beam, wide face along the marker side, a gold dot on the marker. */
  const shell = own(new THREE.MeshStandardMaterial({ color: '#d9dee8', roughness: 0.35, metalness: 0.05 }));
  const body = new THREE.Mesh(own(new THREE.CapsuleGeometry(0.45, 1.9, 6, 16)), shell);
  body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().negate());
  body.position.copy(o).addScaledVector(b, -1.7);
  const head = new THREE.Mesh(own(new THREE.BoxGeometry(1.5, 0.55, 0.7)), shell);
  head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(l, b.clone().negate(), n.clone().negate()));
  head.position.copy(o).addScaledVector(b, -0.3);
  const marker = new THREE.Mesh(
    own(new THREE.SphereGeometry(0.17, 16, 12)),
    own(new THREE.MeshStandardMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.8 })),
  );
  marker.position.copy(o).addScaledVector(b, -0.45).addScaledVector(l, 0.85);
  for (const m of [body, head, marker]) m.raycast = () => {};
  group.add(body, head, marker);

  return { group, plane, facing, dispose: () => owned.forEach((x) => x.dispose()) };
}
