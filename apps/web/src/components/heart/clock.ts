'use client';

import { useEffect, useRef } from 'react';

type Listener = (t: number) => void;

/**
 * One clock for the 3D heart, the diagrams and the sounds. Time lives in a
 * mutable object, not in React state: the scene reads it every frame and
 * the charts move their cursors through listeners, so nothing re-renders
 * at 60 fps.
 */
export class BeatClock {
  t = 0;
  period = 1;
  speed = 0.25;
  playing = true;
  private listeners = new Set<Listener>();

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.t);
    return () => {
      this.listeners.delete(fn);
    };
  }

  set(t: number): void {
    const p = this.period;
    this.t = ((t % p) + p) % p;
    for (const fn of this.listeners) fn(this.t);
  }

  play(): void {
    this.playing = true;
  }

  pause(): void {
    this.playing = false;
  }

  setSpeed(speed: number): void {
    this.speed = speed;
  }

  /** Switch to a new beat, keeping the cursor inside it. */
  setPeriod(period: number): void {
    this.period = period;
    this.set(Math.min(this.t, period - 1e-6));
  }

  advance(realSeconds: number): void {
    if (!this.playing) return;
    this.set(this.t + realSeconds * this.speed);
  }
}

/** Drive a clock with requestAnimationFrame while the component is mounted. */
export function useClockLoop(clock: BeatClock): void {
  const last = useRef<number | null>(null);
  useEffect(() => {
    let raf = 0;
    const loop = (now: number) => {
      const prev = last.current ?? now;
      // Clamp long gaps (tab in background) so the heart does not jump.
      clock.advance(Math.min(0.05, (now - prev) / 1000));
      last.current = now;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      last.current = null;
    };
  }, [clock]);
}
