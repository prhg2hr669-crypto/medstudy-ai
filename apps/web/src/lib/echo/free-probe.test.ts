import { beforeAll, describe, expect, it } from 'vitest';
import { HEART_SOLIDS_URL } from '@/components/heart/model-url';
import { readModelFile } from '@/components/heart/read-file';
import {
  FREE_VIEW_TOLERANCE,
  POINTED_STANDOFF,
  firstHit,
  nearestFreeView,
  planeNormal,
  pointedFrame,
  rankViews,
} from './free-probe';
import { add, cross, dot, length, normalize, rotate, scale, sub, type Vec3 } from './geometry';
import type { ProbeFrame } from './probe';
import { buildEchoScene, type EchoScene } from './scene';
import { ECHO_VIEWS, echoRig, rigFrame, type EchoRig } from './views';

/**
 * In virtual reality the probe is held in the hand, so "which view is
 * this?" cannot be read off a rotation and a tilt: it has to be measured
 * from the plane itself.
 */
describe('la sonda tenuta in mano', () => {
  let scene: EchoScene;
  let rig: EchoRig;
  beforeAll(async () => {
    scene = buildEchoScene(await readModelFile(HEART_SOLIDS_URL));
    rig = echoRig(scene);
  }, 120_000);

  it('riconosce ciascuna vista standard come se stessa', () => {
    for (const v of ECHO_VIEWS) {
      const match = nearestFreeView(rig, rigFrame(rig, rig.poses[v.id]));
      expect(match?.id, v.id).toBe(v.id);
      expect(match!.score).toBeLessThan(1);
    }
  });

  it('tollera una mano poco ferma: un grado e mezzo centimetro restano la stessa vista', () => {
    for (const v of ECHO_VIEWS) {
      const std = rigFrame(rig, rig.poses[v.id]);
      const axis = planeNormal(std);
      const shaky: ProbeFrame = {
        position: add(std.position, scale(normalize(cross(std.beam, axis)), 0.5)),
        beam: rotate(std.beam, axis, (3 * Math.PI) / 180),
        lateral: rotate(std.lateral, axis, (3 * Math.PI) / 180),
      };
      expect(nearestFreeView(rig, shaky)?.id, v.id).toBe(v.id);
    }
  });

  it('non chiama vista standard un piano qualunque', () => {
    const std = rigFrame(rig, rig.poses.a4c);
    // Turned a right angle out of its own plane and moved a hand's width away.
    const axis = std.beam;
    const turned: ProbeFrame = {
      position: add(std.position, [6, 5, 4]),
      beam: rotate(std.beam, normalize(std.lateral), Math.PI / 2),
      lateral: std.lateral,
    };
    expect(nearestFreeView(rig, turned)).toBeNull();
    expect(rankViews(rig, turned)[0]!.score).toBeGreaterThan(FREE_VIEW_TOLERANCE);
    expect(axis).toBeDefined();
  });

  it('distingue le viste dello stesso piano per quanto è ruotata l’immagine', () => {
    const std = rigFrame(rig, rig.poses.a4c);
    const flipped: ProbeFrame = {
      position: std.position,
      beam: std.beam,
      // The same cut, the image upside down: the plane matches, the rotation does not.
      lateral: scale(std.lateral, -1),
    };
    const ranked = rankViews(rig, flipped);
    const a4c = ranked.find((r) => r.id === 'a4c')!;
    expect(a4c.plane).toBeLessThan(1);
    expect(a4c.distance).toBeLessThan(0.01);
  });

  it('la normale del piano è perpendicolare al fascio e al repere', () => {
    const f = rigFrame(rig, rig.poses.plax);
    const n = planeNormal(f) as Vec3;
    expect(Math.hypot(n[0], n[1], n[2])).toBeCloseTo(1, 6);
    expect(n[0] * f.beam[0] + n[1] * f.beam[1] + n[2] * f.beam[2]).toBeCloseTo(0, 6);
    expect(n[0] * f.lateral[0] + n[1] * f.lateral[1] + n[2] * f.lateral[2]).toBeCloseTo(0, 6);
  });
});

/**
 * On a screen there is no hand to hold the probe, so it is placed by
 * pointing: a click on the heart puts the transducer just short of the
 * surface, the beam along the line of sight. These tests are the promise
 * that every standard view can be found that way.
 */
describe('la sonda appoggiata con un clic', () => {
  let scene: EchoScene;
  let rig: EchoRig;
  beforeAll(async () => {
    scene = buildEchoScene(await readModelFile(HEART_SOLIDS_URL));
    rig = echoRig(scene);
  }, 120_000);

  it('trova la prima superficie del cuore lungo la linea di vista', () => {
    const plax = rigFrame(rig, rig.poses.plax);
    const hit = firstHit(scene, plax.position, plax.beam)!;
    // The parasternal window sits on the right ventricle, a centimetre or two off its wall.
    expect(hit.id).toBe('right_ventricle');
    expect(hit.distance).toBeGreaterThan(1);
    expect(hit.distance).toBeLessThan(2.5);
    expect(length(sub(hit.point, add(plax.position, scale(plax.beam, hit.distance))))).toBeLessThan(1e-6);
  });

  it('non trova niente se si punta lontano dal cuore', () => {
    const plax = rigFrame(rig, rig.poses.plax);
    // From the window, looking away from the chest.
    expect(firstHit(scene, plax.position, scale(plax.beam, -1))).toBeNull();
  });

  it('puntando lungo ciascun fascio standard ritrova quella vista', () => {
    for (const v of ECHO_VIEWS) {
      const std = rigFrame(rig, rig.poses[v.id]);
      const hit = firstHit(scene, std.position, std.beam);
      expect(hit, v.id).not.toBeNull();
      const frame = pointedFrame(hit!.point, std.beam, std.lateral);
      const match = nearestFreeView(rig, frame);
      expect(match?.id, v.id).toBe(v.id);
      // Measured: every view within 7.5 of a tolerance of 26 (the subcostal and
      // apical short-axis windows sit farthest from the wall).
      expect(match!.score, v.id).toBeLessThan(10);
    }
  });

  it('mette la sonda prima della superficie e il repere verso destra, perpendicolare al fascio', () => {
    const hit: Vec3 = [1, 2, 3];
    const beam: Vec3 = normalize([0, -0.3, -1]);
    // The screen's right, not quite square to a line of sight that looks down.
    const f = pointedFrame(hit, beam, [1, 0.2, 0]);
    expect(length(sub(f.position, sub(hit, scale(beam, POINTED_STANDOFF))))).toBeLessThan(1e-9);
    expect(dot(f.lateral, f.beam)).toBeCloseTo(0, 9);
    expect(length(f.lateral)).toBeCloseTo(1, 9);
    expect(f.lateral[0]).toBeGreaterThan(0.9);
    // Looking straight along the screen's right still gives a usable marker.
    const edge = pointedFrame(hit, [1, 0, 0], [1, 0, 0]);
    expect(dot(edge.lateral, edge.beam)).toBeCloseTo(0, 9);
    expect(length(edge.lateral)).toBeCloseTo(1, 9);
  });
});
