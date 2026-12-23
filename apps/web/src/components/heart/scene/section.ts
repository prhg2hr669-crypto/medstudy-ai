import * as THREE from 'three';
import type { SceneSection } from '../views';
import { GOLD, ICE } from './palette';

/** The plane of an echo image in the 3D scene: its fan and the transducer. The faces of the cut are painted by the tissue itself. */

export interface SectionObjects {
  group: THREE.Group;
  /** The cut, in the model frame: keeps the half the normal points into. */
  plane: THREE.Plane;
  /** Orientation that turns the plane to face the camera, transducer on top. */
  facing: THREE.Quaternion;
  /** Edge of the fan and tail of the transducer, model frame: what a picture of the plane has to hold. */
  outline: number[];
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
        toneMapped: false,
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
    own(new THREE.LineBasicMaterial({ color: ICE, transparent: true, opacity: 0.75, toneMapped: false })),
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

  const tail = body.position.clone().addScaledVector(b, -1.4);
  return { group, plane, facing, outline: [...pts, ...tail.toArray()], dispose: () => owned.forEach((x) => x.dispose()) };
}
