import * as THREE from 'three';
import { ANATOMY_STRUCTURES } from '@medstudy/content/anatomy';
import type { TissueMaterial } from '@/components/tissue/material';
import type { AnatomyLayer } from '../views';
import { readHeart, type HeartAsset } from './asset';
import { Bloodstream } from './flow';
import type { Impulse } from './impulse';
import { makeMaterial, seamMaterial } from './materials';
import { Movement } from './movement';

/**
 * The heart as a tree of three objects. Each structure of the lesson is one
 * mesh, that the graphics card moves (movement.ts) and that never answers the
 * pointer; a much lighter shape does, and only moves when it is asked.
 */

export interface StructureNode {
  id: string;
  layer: AnatomyLayer;
  schematic: boolean;
  material: TissueMaterial;
  mesh: THREE.Mesh<THREE.BufferGeometry, TissueMaterial>;
  /** Its coarse points at rest, model frame. */
  shape: ArrayLike<number>;
  /** 0 for a solid body, up to 1 for a shell one can see through. */
  ghost: number;
  /** Place of the label at rest, on the surface (model frame), and how it moves. */
  anchor: THREE.Vector3;
  anchorMoves: Float32Array;
  /** Colour of the face it shows where a neighbour is taken away. */
  cut: THREE.Color;
}

/** The face two structures share inside the wall: seen where only one of the two is drawn. */
export interface SeamNode {
  between: [StructureNode, StructureNode];
  mesh: THREE.Mesh<THREE.BufferGeometry, TissueMaterial>;
}

export interface HeartModel {
  root: THREE.Group;
  nodes: Map<string, StructureNode>;
  seams: SeamNode[];
  movement: Movement;
  impulse: Impulse;
  blood: Bloodstream;
  /** The heart at rest, model frame. */
  box: THREE.Box3;
  center: THREE.Vector3;
  radius: number;
  owned: { dispose(): void }[];
}

const assets = new WeakMap<THREE.Object3D, HeartAsset>();
/** What a file of the heart holds; read once, whatever the number of scenes that show it. */
export function assetOf(source: THREE.Object3D): HeartAsset {
  let asset = assets.get(source);
  if (!asset) assets.set(source, (asset = readHeart(source)));
  return asset;
}

/** No wall moves farther than this between rest and the fullest or emptiest chamber, cm. */
const FARTHEST = 1.5;
const onlyForThePointer = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

/** Answers the pointer where the structure is now. */
class TouchShape extends THREE.Mesh {
  private readonly rest: ArrayLike<number>;
  private readonly moves: Float32Array;
  private version = 0;

  constructor(
    id: string,
    shape: THREE.BufferGeometry,
    private readonly movement: Movement,
  ) {
    const rest = shape.getAttribute('position');
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(shape.index);
    geometry.setAttribute('position', rest.clone());
    geometry.computeBoundingSphere();
    geometry.boundingSphere!.radius += FARTHEST;
    super(geometry, onlyForThePointer);
    this.rest = rest.array;
    this.moves = movement.at((shape.getAttribute('pin') ?? rest).array);
    this.userData.structureId = id;
  }

  override raycast(ray: THREE.Raycaster, hits: THREE.Intersection[]) {
    this.follow();
    super.raycast(ray, hits);
  }

  private follow() {
    if (this.version === this.movement.version) return;
    this.version = this.movement.version;
    const { array } = this.geometry.getAttribute('position');
    for (let v = 0; v < array.length / 3; v++) {
      _p.set(this.rest[3 * v]!, this.rest[3 * v + 1]!, this.rest[3 * v + 2]!);
      this.movement.shift(this.moves, v, _p).toArray(array, 3 * v);
    }
  }
}
const _p = new THREE.Vector3();

/** Where a label looks best: in the light and near the middle of the structure. */
function anchorOf(geometry: THREE.BufferGeometry, middle: THREE.Vector3): THREE.Vector3 {
  const at = geometry.getAttribute('position');
  const tint = geometry.getAttribute('tint');
  let [best, most] = [0, -Infinity];
  for (let v = 0; v < at.count; v++) {
    const worth = tint.getW(v) - 0.2 * _p.fromBufferAttribute(at, v).distanceTo(middle);
    if (worth > most) [best, most] = [v, worth];
  }
  return new THREE.Vector3().fromBufferAttribute(at, best);
}

export function buildModel(source: THREE.Object3D): HeartModel {
  const asset = assetOf(source);
  const owned: { dispose(): void }[] = [asset];
  const own = <T extends { dispose(): void }>(x: T): T => {
    owned.push(x);
    return x;
  };
  const root = new THREE.Group();
  const touch = new THREE.Group();
  touch.visible = false;
  root.add(touch);
  const movement = new Movement(asset.displacements);
  // Shadows are cast by the heart as it moves too.
  const shadow = [false, true].map((pinned) => own(movement.drive(new THREE.MeshDepthMaterial(), pinned)));

  const draw = (geometry: THREE.BufferGeometry, material: TissueMaterial) => {
    const pinned = geometry.hasAttribute('pin');
    const mesh = new THREE.Mesh(geometry, movement.drive(own(material), pinned));
    mesh.customDepthMaterial = shadow[Number(pinned)]!;
    // It moves out of the box it has at rest.
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  const nodes = new Map<string, StructureNode>();
  const whole = new THREE.Box3();
  for (const { id, layer, schematic } of ANATOMY_STRUCTURES) {
    const [geometry, shape] = [asset.structures.get(id), asset.touch.get(id)];
    if (!geometry || !shape) throw new Error(`the model of the heart has no ${id}`);
    const material = makeMaterial(id, layer);
    const box = new THREE.Box3().setFromBufferAttribute(geometry.getAttribute('position') as THREE.BufferAttribute);
    const anchor = anchorOf(geometry, box.getCenter(new THREE.Vector3()));
    const node: StructureNode = {
      id,
      layer,
      schematic,
      material,
      mesh: draw(geometry, material),
      shape: shape.getAttribute('position').array,
      ghost: 0,
      anchor,
      anchorMoves: movement.at(anchor.toArray()),
      cut: asset.cut.get(id) ?? new THREE.Color(1, 1, 1),
    };
    nodes.set(id, node);
    whole.union(box);
    const answers = new TouchShape(id, shape, movement);
    own(answers.geometry);
    touch.add(answers);
  }

  const seams = asset.seams.map(({ between, geometry }): SeamNode => {
    const mesh = draw(geometry, seamMaterial());
    mesh.visible = false;
    return { between: between.map((id) => nodes.get(id)!) as SeamNode['between'], mesh };
  });

  const blood = own(new Bloodstream(asset.blood, movement));
  root.add(blood.mesh);

  const { center, radius } = whole.getBoundingSphere(new THREE.Sphere());
  return { root, nodes, seams, movement, impulse: asset.impulse, blood, box: whole, center, radius, owned };
}
