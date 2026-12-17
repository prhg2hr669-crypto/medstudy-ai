import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import type { Pose } from './xr-grab';
import { LIFE_SIZE, PROBE_TIP, inFrontOf, probeFrameOf, probeInReach, startPose } from './xr-room';

const yaw = (degrees: number) => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (degrees * Math.PI) / 180);
const pitch = (degrees: number) => new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (degrees * Math.PI) / 180);

describe('dove aspetta il cuore', () => {
  it('sta davanti agli occhi nel visore e al centro sullo schermo', () => {
    const vr = startPose('immersive-vr');
    expect(vr.position.y).toBeGreaterThan(1.2);
    expect(vr.position.z).toBeLessThan(-0.5);
    expect(vr.scale).toBeCloseTo(LIFE_SIZE * 2, 10);
    const screen = startPose('screen');
    expect(screen.position.y).toBe(0);
  });

  it('in realtà aumentata è più lontano e più piccolo, perché sta su un tavolo', () => {
    const ar = startPose('immersive-ar');
    expect(ar.scale).toBeLessThan(startPose('immersive-vr').scale);
    expect(Math.abs(ar.position.z)).toBeGreaterThan(Math.abs(startPose('immersive-vr').position.z));
  });
});

describe('il controller come sonda', () => {
  // The heart at life size, upright, a little in front: a centimetre of model is a centimetre of room.
  const heart = (q = new Quaternion()): Pose => ({
    position: new Vector3(0, 1.3, -0.6),
    quaternion: q,
    scale: LIFE_SIZE,
  });

  it('mette la sonda nel sistema del cuore, in centimetri', () => {
    const frame = probeFrameOf(heart(), { position: new Vector3(0, 1.3, -0.5), quaternion: new Quaternion() });
    // The fist ten centimetres in front of the heart's centre, the face of the
    // transducer seven centimetres further on: three centimetres from the centre.
    expect(PROBE_TIP).toBe(0.07);
    expect(frame.position[2]).toBeCloseTo(3, 4);
    expect(Math.hypot(frame.position[0], frame.position[1])).toBeCloseTo(0, 4);
  });

  it('riporta la sonda nelle coordinate del modello quando il cuore è tenuto per il suo centro', () => {
    // The room holds the heart by the centre of its bounding sphere, which is
    // not the model's origin; the echo scene works in the model's own frame.
    const centre = new Vector3(0.4, 1.2, -0.9);
    const frame = probeFrameOf(heart(), { position: new Vector3(0, 1.3, -0.5), quaternion: new Quaternion() }, centre);
    expect(frame.position[0]).toBeCloseTo(0.4, 4);
    expect(frame.position[1]).toBeCloseTo(1.2, 4);
    expect(frame.position[2]).toBeCloseTo(3 - 0.9, 4);
    // Directions do not move with the origin.
    expect(frame.beam.map((v) => +v.toFixed(5))).toEqual([0, 0, -1]);
  });

  it('il fascio esce dalla punta del controller e il repere sta alla sua destra', () => {
    const frame = probeFrameOf(heart(), { position: new Vector3(0, 1.3, -0.4), quaternion: new Quaternion() });
    expect(frame.beam.map((v) => +v.toFixed(5))).toEqual([0, 0, -1]);
    expect(frame.lateral.map((v) => +v.toFixed(5))).toEqual([1, 0, 0]);
  });

  it('ruotando il polso ruota il piano dell’immagine, non il fascio', () => {
    const roll = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
    const frame = probeFrameOf(heart(), { position: new Vector3(0, 1.3, -0.4), quaternion: roll });
    expect(frame.beam.map((v) => +v.toFixed(5))).toEqual([0, 0, -1]);
    expect(frame.lateral[1]).toBeCloseTo(1, 5);
  });

  it('se il cuore è girato, la sonda lo segue', () => {
    const frame = probeFrameOf(heart(yaw(90)), { position: new Vector3(0, 1.3, -0.4), quaternion: new Quaternion() });
    // The heart's own +x now points where the room's −z does: the hand stands
    // on the patient's right and the beam fires across towards their left.
    expect(frame.beam[0]).toBeCloseTo(1, 5);
    // The fist 20 cm off, the face 7 cm closer.
    expect(frame.position[0]).toBeCloseTo(-13, 4);
  });

  it('la faccia della sonda sta davanti al pugno lungo il fascio, comunque sia girata la mano', () => {
    // The hand turned to point to the room's right (+x).
    const grip = { position: new Vector3(-0.2, 1.3, -0.6), quaternion: yaw(-90) };
    const frame = probeFrameOf(heart(), grip);
    expect(frame.beam[0]).toBeCloseTo(1, 5);
    expect(frame.position[0]).toBeCloseTo(-20 + PROBE_TIP * 100, 4);
    expect(frame.position[2]).toBeCloseTo(0, 4);
  });

  it('sa quando la mano è troppo lontana perché il piano tagli qualcosa', () => {
    const near = probeFrameOf(heart(), { position: new Vector3(0, 1.3, -0.45), quaternion: new Quaternion() });
    const far = probeFrameOf(heart(), { position: new Vector3(0, 1.3, 0.4), quaternion: new Quaternion() });
    expect(probeInReach(near, [0, 0, 0])).toBe(true);
    expect(probeInReach(far, [0, 0, 0])).toBe(false);
  });
});

describe('richiamare il cuore davanti a sé', () => {
  const out = (): Pose => ({ position: new Vector3(), quaternion: new Quaternion(), scale: 1 });

  it('lo mette davanti allo sguardo, a terra orizzontale', () => {
    const head = { position: new Vector3(2, 1.6, 3), quaternion: yaw(90) };
    const p = inFrontOf(head, 0.6, out());
    // Looking left (+90° about the vertical) means looking towards −x.
    expect(p.position.x).toBeCloseTo(2 - 0.6, 5);
    expect(p.position.z).toBeCloseTo(3, 5);
    expect(p.position.y).toBeCloseTo(1.35, 5);
  });

  it('non lo mette sopra o sotto quando si guarda in alto o in basso', () => {
    const up = inFrontOf({ position: new Vector3(), quaternion: pitch(70) }, 0.6, out());
    expect(up.position.y).toBeCloseTo(-0.25, 5);
    expect(Math.hypot(up.position.x, up.position.z)).toBeCloseTo(0.6, 5);
  });

  it('lo lascia dritto, girato verso chi guarda', () => {
    const p = inFrontOf({ position: new Vector3(), quaternion: yaw(40).multiply(pitch(25)) }, 0.6, out());
    const up = new Vector3(0, 1, 0).applyQuaternion(p.quaternion);
    expect(up.y).toBeCloseTo(1, 5);
  });
});
