import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import {
  beginGrab,
  followGrab,
  grabbedPose,
  maxGripStep,
  worldDirToPose,
  worldToPose,
  type Grip,
  type Pose,
} from './xr-grab';

const LIMITS = { minScale: 0.25, maxScale: 8 };

const grip = (x: number, y = 0, z = 0, q = new Quaternion()): Grip => ({
  position: new Vector3(x, y, z),
  quaternion: q.clone(),
});
const pose = (x = 0, y = 0, z = 0, scale = 1): Pose => ({
  position: new Vector3(x, y, z),
  quaternion: new Quaternion(),
  scale,
});
const out = (): Pose => pose();
const yaw = (degrees: number) => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (degrees * Math.PI) / 180);

describe('tenere il cuore con una mano', () => {
  it('lo porta con sé senza deformarlo', () => {
    const start = pose(0, 1.4, -0.5, 2);
    const grab = beginGrab([grip(0.2, 1.3, -0.4)], start);
    const now = grabbedPose(grab, [grip(0.5, 1.6, -0.9)], LIMITS, out());
    expect(now.position.toArray().map((v) => +v.toFixed(6))).toEqual([0.3, 1.7, -1]);
    expect(now.scale).toBe(2);
    expect(now.quaternion.angleTo(start.quaternion)).toBeCloseTo(0, 6);
  });

  it('lo fa ruotare attorno alla mano, non attorno al proprio centro', () => {
    const start = pose(0, 0, -1);
    // The hand turns a quarter turn about the vertical, in place at the origin.
    const grab = beginGrab([grip(0, 0, 0)], start);
    const now = grabbedPose(grab, [grip(0, 0, 0, yaw(90))], LIMITS, out());
    expect(now.quaternion.angleTo(yaw(90))).toBeCloseTo(0, 6);
    // A point one metre in front swings to one metre to the left (−x in three.js).
    expect(now.position.x).toBeCloseTo(-1, 6);
    expect(now.position.z).toBeCloseTo(0, 6);
  });
});

describe('tenere il cuore con due mani', () => {
  it('lo ingrandisce quanto le mani si allontanano', () => {
    const grab = beginGrab([grip(-0.1), grip(0.1)], pose(0, 1, 0, 1));
    const now = grabbedPose(grab, [grip(-0.3), grip(0.3)], LIMITS, out());
    expect(now.scale).toBeCloseTo(3, 6);
  });

  it('non va oltre i limiti, e la posizione non continua a scappare', () => {
    const grab = beginGrab([grip(-0.1), grip(0.1)], pose(0, 1, 0, 4));
    const far = grabbedPose(grab, [grip(-5), grip(5)], LIMITS, out());
    expect(far.scale).toBe(LIMITS.maxScale);
    // Scale ×2 was allowed, not ×50: the offset from the hands grows by 2.
    expect(far.position.y).toBeCloseTo(2, 6);
    const near = grabbedPose(grab, [grip(-0.001), grip(0.001)], LIMITS, out());
    expect(near.scale).toBe(LIMITS.minScale);
  });

  it('lo trasla quando le mani si spostano insieme', () => {
    const grab = beginGrab([grip(-0.2), grip(0.2)], pose(0, 1.2, -0.6, 1));
    const now = grabbedPose(
      grab,
      [
        { position: new Vector3(-0.2, 1, 0.5), quaternion: new Quaternion() },
        { position: new Vector3(0.2, 1, 0.5), quaternion: new Quaternion() },
      ],
      LIMITS,
      out(),
    );
    expect(now.scale).toBeCloseTo(1, 6);
    expect(now.position.toArray().map((v) => +v.toFixed(6))).toEqual([0, 2.2, -0.1]);
    expect(now.quaternion.angleTo(new Quaternion())).toBeCloseTo(0, 6);
  });

  it('lo ruota come ruota la linea fra le mani', () => {
    const grab = beginGrab([grip(-0.2), grip(0.2)], pose(0, 0, 0, 1));
    // The hands turn a quarter turn about the vertical: left goes back, right comes forward.
    const now = grabbedPose(
      grab,
      [
        { position: new Vector3(0, 0, -0.2), quaternion: new Quaternion() },
        { position: new Vector3(0, 0, 0.2), quaternion: new Quaternion() },
      ],
      LIMITS,
      out(),
    );
    expect(now.quaternion.angleTo(yaw(-90))).toBeCloseTo(0, 5);
  });

  it('gira anche attorno alla linea fra le mani, quando i polsi ruotano insieme', () => {
    const roll = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    const grab = beginGrab([grip(-0.2), grip(0.2)], pose(0, 0, 0, 1));
    const now = grabbedPose(grab, [grip(-0.2, 0, 0, roll), grip(0.2, 0, 0, roll)], LIMITS, out());
    expect(now.quaternion.angleTo(roll)).toBeCloseTo(0, 5);
  });

  it('non muove niente se le mani non si muovono', () => {
    const start = pose(0.1, 1.3, -0.4, 1.7);
    const grab = beginGrab([grip(-0.2, 1, -0.3), grip(0.2, 1, -0.3)], start);
    const now = grabbedPose(grab, [grip(-0.2, 1, -0.3), grip(0.2, 1, -0.3)], LIMITS, out());
    expect(now.position.distanceTo(start.position)).toBeCloseTo(0, 6);
    expect(now.scale).toBeCloseTo(start.scale, 6);
    expect(now.quaternion.angleTo(start.quaternion)).toBeCloseTo(0, 6);
  });

  it('senza mani lascia il cuore dov’era', () => {
    const start = pose(0.3, 1.1, -0.7, 2.5);
    const now = grabbedPose(beginGrab([grip(0)], start), [], LIMITS, out());
    expect(now.position.distanceTo(start.position)).toBe(0);
    expect(now.scale).toBe(2.5);
  });
});

describe('dalla stanza al modello', () => {
  it('porta un punto del mondo nei centimetri del modello', () => {
    // The heart at chest height, a hundredth of its model size: 1 cm of model is 1 cm of room.
    const p: Pose = { position: new Vector3(0, 1.4, -0.5), quaternion: yaw(90), scale: 0.01 };
    const hand = new Vector3(0, 1.4, -0.5);
    expect(worldToPose(p, hand, new Vector3()).length()).toBeCloseTo(0, 6);
    // Ten centimetres to the right of the heart, which is turned a quarter turn.
    const right = worldToPose(p, new Vector3(0.1, 1.4, -0.5), new Vector3());
    expect(right.length()).toBeCloseTo(10, 5);
    expect(right.z).toBeCloseTo(10, 5);
  });

  it('porta una direzione nel modello senza scalarla', () => {
    const p: Pose = { position: new Vector3(1, 2, 3), quaternion: yaw(90), scale: 0.01 };
    // The heart is turned a quarter turn left, so "away from me" is along its own +x.
    const d = worldDirToPose(p, new Vector3(0, 0, -1), new Vector3());
    expect(d.length()).toBeCloseTo(1, 6);
    expect(d.x).toBeCloseTo(1, 5);
    expect(d.z).toBeCloseTo(0, 5);
  });
});

describe('la presa sopravvive al tracciamento', () => {
  const STEP = maxGripStep(1 / 72);

  it('si rilascia quando nessuna mano stringe, e riparte quando una mano si aggiunge', () => {
    const at = pose(0, 1.3, -0.6, 2);
    expect(followGrab(null, [], at, STEP)).toBeNull();
    const one = followGrab(null, [grip(-0.1, 1.3, -0.5)], at, STEP)!;
    expect(one.grips).toHaveLength(1);
    const two = followGrab(one, [grip(-0.1, 1.3, -0.5), grip(0.1, 1.3, -0.5)], at, STEP)!;
    expect(two).not.toBe(one);
    expect(two.grips).toHaveLength(2);
  });

  it('segue una mano che si muove, un fotogramma alla volta', () => {
    const at = pose(0, 1.3, -0.6, 2);
    let grab = followGrab(null, [grip(0, 1.3, -0.4)], at, STEP)!;
    const first = grab;
    for (let i = 1; i <= 10; i++) {
      const hand = [grip(0.02 * i, 1.3, -0.4)];
      grab = followGrab(grab, hand, at, STEP)!;
      grabbedPose(grab, hand, LIMITS, at);
    }
    expect(grab).toBe(first);
    expect(at.position.x).toBeCloseTo(0.2, 6);
  });

  it('un salto del controller non scaglia il cuore: la presa riparte da dove sono le mani', () => {
    const at = pose(0, 1.3, -0.6, 2);
    let grab = followGrab(null, [grip(0, 1.3, -0.4)], at, STEP)!;
    // Tracking lost and found: the controller reappears half a metre away.
    const jumped = [grip(0.5, 1.3, -0.4)];
    grab = followGrab(grab, jumped, at, STEP)!;
    grabbedPose(grab, jumped, LIMITS, at);
    expect(at.position.toArray()).toEqual([0, 1.3, -0.6]);
    // From there the heart follows the hand again.
    const moved = [grip(0.55, 1.3, -0.4)];
    grab = followGrab(grab, moved, at, STEP)!;
    grabbedPose(grab, moved, LIMITS, at);
    expect(at.position.x).toBeCloseTo(0.05, 6);
  });

  it('una mano registrata un fotogramma in ritardo non falsa l’ingrandimento a due mani', () => {
    const at = pose(0, 1.3, -0.6, 2);
    // The second grip is pressed while its pose still says where it was a frame ago...
    let grab = followGrab(null, [grip(-0.1, 1.3, -0.5), grip(0.25, 1.48, -0.35)], at, STEP)!;
    grabbedPose(grab, grab.grips, LIMITS, at);
    // ...and then lands where the hand really is, 20 cm from the other.
    let hands = [grip(-0.1, 1.3, -0.5), grip(0.1, 1.3, -0.5)];
    grab = followGrab(grab, hands, at, STEP)!;
    grabbedPose(grab, hands, LIMITS, at);
    expect(at.scale).toBeCloseTo(2, 6);
    // Spreading the hands to 40 cm, smoothly, doubles the heart.
    for (let i = 1; i <= 20; i++) {
      hands = [grip(-0.1 - 0.005 * i, 1.3, -0.5), grip(0.1 + 0.005 * i, 1.3, -0.5)];
      grab = followGrab(grab, hands, at, STEP)!;
      grabbedPose(grab, hands, LIMITS, at);
    }
    expect(at.scale).toBeCloseTo(4, 6);
  });

  it('un fotogramma lungo concede alla mano più strada', () => {
    expect(maxGripStep(1 / 90)).toBe(0.1);
    expect(maxGripStep(0.1)).toBeCloseTo(0.4, 10);
  });
});
