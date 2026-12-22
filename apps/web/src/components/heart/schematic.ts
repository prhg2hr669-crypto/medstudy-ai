import * as THREE from 'three';
import { greatArteries, type Landmarks } from './arteries';
import tracedJson from './traced.json';
import { GROUPS, through, type SchematicPiece } from './tubes';

/**
 * Schematic structures the HRA mesh does not contain (great vessels, coronary
 * tree, conduction system). They are drawn as labelled tubes, never presented
 * as segmented anatomy: every one of them is `schematic: true` in the content
 * and the UI says so.
 *
 * Aorta and pulmonary arteries are placed from the valves (arteries.ts). The
 * courses of all the others are computed once on the chambers of the atlas, by
 * scripts/trace-heart.ts: veins on the openings of the atria, coronary vessels
 * in the grooves, conduction system under the endocardium (D-044).
 *
 * Model frame (after processing): centimetres, origin at the centre of the
 * heart, +x = patient's left, +y = superior, +z = anterior.
 */

/** The file written by scripts/trace-heart.ts. */
interface TracedFile {
  groups: string[];
  nodes: { id: string; at: number[]; radius: number; follow: number[] }[];
  paths: { id: string; radius: number[]; points: number[][]; follow: number[][]; rim?: number[][] }[];
}
const traced = tracedJson as TracedFile;
if (traced.groups.join() !== GROUPS.join()) throw new Error('traced.json was written for other groups');

function tracedPieces(): SchematicPiece[] {
  const point = (p: number[]) => new THREE.Vector3(p[0], p[1], p[2]);
  return [
    ...traced.paths.map((t) => ({
      structureId: t.id,
      curve: through(t.points.map(point)),
      radius: t.radius[0]!,
      endRadius: t.radius[1]!,
      rim: t.rim?.map(point),
      follow: t.follow,
    })),
    ...traced.nodes.map((n) => ({
      structureId: n.id,
      curve: new THREE.LineCurve3(point(n.at), point(n.at)),
      radius: n.radius,
      node: true,
      follow: [n.follow],
    })),
  ];
}

export const buildSchematic = (L: Landmarks): SchematicPiece[] => [...greatArteries(L), ...tracedPieces()];
