'use client';

/**
 * Synthesised heart sounds (no recordings): S1 a lower, longer thump at
 * atrioventricular valve closure, S2 a shorter, higher one at semilunar
 * closure. Created on the first user gesture, as browsers require.
 */
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function heartSound(kind: 's1' | 's2'): void {
  const a = audio();
  if (!a) return;
  const now = a.currentTime;
  const osc = a.createOscillator();
  const gain = a.createGain();
  const filter = a.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = kind === 's1' ? 140 : 220;
  osc.type = 'sine';
  osc.frequency.setValueAtTime(kind === 's1' ? 58 : 82, now);
  osc.frequency.exponentialRampToValueAtTime(kind === 's1' ? 36 : 52, now + (kind === 's1' ? 0.12 : 0.08));
  const dur = kind === 's1' ? 0.14 : 0.09;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(kind === 's1' ? 0.9 : 0.7, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(filter).connect(gain).connect(a.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

export function unlockAudio(): void {
  audio();
}
