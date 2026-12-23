import * as THREE from 'three';
import { INNER_LAYERS, type AnatomyLayer } from '../views';
import type { HeartModel, StructureNode } from './model';
import { COLORS, GHOST_LAYERS } from './palette';
import type { Quality } from './quality';

/** What is drawn, how see-through it is, and what the pointer picks. */

/** First visible structure under the pointer; through ghost shells when possible. `cut`: what is on its far side is not there. */
export function pick(model: HeartModel, hits: THREE.Intersection[], cut: THREE.Plane | null = null): string | null {
  let fallback: string | null = null;
  for (const h of hits) {
    const node = model.nodes.get(h.object.userData.structureId as string);
    if (!node?.mesh.visible || (cut && cut.distanceToPoint(h.point) < 0)) continue;
    if (node.ghost && GHOST_LAYERS.has(node.layer)) {
      fallback ??= node.id;
      continue;
    }
    return node.id;
  }
  return fallback;
}

export interface Look {
  hiddenLayers?: ReadonlySet<AnatomyLayer>;
  isolated?: readonly string[] | null;
  ghost: boolean;
  flow: boolean;
  selected: string | null;
  /** The colours of the lesson (left heart red, right heart blue) over those of the tissue. */
  colours?: boolean;
  /** The heart is cut open along this plane of the world, that keeps the half it looks into. */
  cut?: THREE.Plane | null;
}

/** How much of the colours of the lesson, where they are asked for. */
const PAINT = 0.86;
const _colour = new THREE.Color();
const _flesh = new THREE.Color();
/** A colour, and how much of it. */
const put = ({ r, g, b }: THREE.Color, much: number, to: THREE.Vector4) => to.set(r, g, b, much);
const paintOf = (id: string, on: boolean | undefined, to: THREE.Vector4) => {
  const colour = on ? COLORS[id] : undefined;
  put(_colour.set(colour ?? 0), colour ? PAINT : 0, to);
};
/** Colour of the inside of a structure, where it is cut. */
const fleshOf = ({ id, cut }: StructureNode, colours: boolean | undefined, to: THREE.Color) => {
  to.copy(cut);
  if (colours && COLORS[id]) to.lerp(_colour.set(COLORS[id]), 0.75);
  return to;
};

export function applyAppearance({ nodes, seams, blood }: HeartModel, o: Look) {
  const alone = !!o.isolated?.length;
  const isolated = (id: string) => !!o.isolated?.includes(id);
  const cut = o.cut ?? null;
  // A few parts alone: the walls open for what is shown inside them, and nothing else is in the way.
  const open = o.ghost && (!alone || o.flow || o.isolated!.some((id) => INNER_LAYERS.has(nodes.get(id)!.layer)));
  const shell = (n: StructureNode) => open && GHOST_LAYERS.has(n.layer) && !(alone && INNER_LAYERS.has(n.layer));
  for (const n of nodes.values()) {
    let shown = !o.hiddenLayers?.has(n.layer) && (!alone || isolated(n.id));
    let g = 0;
    if (shell(n)) g = o.selected === n.id ? 0.45 : 1;
    else if (o.flow && n.layer === 'vessels') g = 0.8;
    // Fat would hide what the shells let through.
    if (o.ghost && n.layer === 'fat' && !isolated(n.id) && o.selected !== n.id) shown = false;
    n.ghost = g;
    n.mesh.visible = shown;
  }
  /** A solid body, that hides or closes its neighbours. */
  const solid = (n: StructureNode) => n.mesh.visible && !n.ghost;
  // What fills the space around the walls and the thin vessels.
  const [fat, muscle] = [nodes.get('epicardial_fat')!, nodes.get('left_ventricle')!];
  const covered = solid(fat);
  const buried = !alone && solid(muscle);
  for (const n of nodes.values()) {
    const { material, mesh } = n;
    const through = n.ghost > 0;
    material.shell = through;
    mesh.renderOrder = through ? 2 : 0;
    mesh.castShadow = !through;
    const { tissue } = material;
    tissue.uGhost.value = n.ghost;
    tissue.uBare.value = covered ? 0 : 1;
    put(fleshOf(fat, o.colours, _flesh), Number(covered), tissue.uCover.value);
    put(fleshOf(muscle, o.colours, _flesh), Number(buried), tissue.uBed.value);
    // The light was computed with everything around: a part alone, or behind a shell, has more.
    tissue.uLit.value = alone || through ? 1 : o.ghost ? 0.6 : 0;
    paintOf(n.id, o.colours, tissue.uPaint.value);
    fleshOf(n, o.colours, tissue.uFlesh.value);
    material.slice(cut);
  }

  for (const { between: [a, b], mesh } of seams) {
    const { material } = mesh;
    const { tissue } = material;
    const [first, second] = [solid(a), solid(b)];
    const [behind, inFront] = [fleshOf(a, o.colours, tissue.uFlesh.value), fleshOf(b, o.colours, tissue.uFleshInFront.value)];
    // Where the heart is cut one looks into the wall, and the face between two parts tells them apart, if anything does.
    mesh.visible = first !== second || (!!cut && first && !behind.equals(inFront));
    if (!mesh.visible) continue;
    put(first ? behind : inFront, 1, tissue.uPaint.value);
    tissue.uInside.value.set(Number(second), Number(first));
    tissue.uLit.value = alone ? 1 : 0.6;
    // Its front looks into the second part.
    material.outside = first ? THREE.FrontSide : THREE.BackSide;
    material.slice(cut);
    mesh.castShadow = false;
  }
  blood.mesh.material.clippingPlanes = cut && [cut];
}

/** Draws as much of the look of the tissue as the device can. */
export function applyQuality({ nodes, seams }: HeartModel, { relief, coat }: Quality) {
  for (const { mesh } of [...nodes.values(), ...seams]) {
    const { material } = mesh;
    material.fine = relief;
    material.clearcoat = coat ? material.userData.coat ?? 0 : 0;
  }
}
