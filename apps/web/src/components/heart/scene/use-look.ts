import { useThree } from '@react-three/fiber';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type * as THREE from 'three';
import { applyQuality } from './appearance';
import { StudioLight } from './light';
import type { HeartModel } from './model';
import { currentLevel, LEVELS, watchLevel, type Level } from './quality';

/** The quality a canvas draws the heart with: null until its renderer is known. */
export function useLevel() {
  const [renderer, setRenderer] = useState<THREE.WebGLRenderer | null>(null);
  const level = useSyncExternalStore(watchLevel, () => renderer && currentLevel(renderer), () => null);
  return { level, setRenderer };
}

/** Lights the scene as a studio, and draws the heart in it at a level of quality; `opened`: the heart is cut. */
export function useStudio(model: HeartModel, level: Level, opened: boolean) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const light = useRef<StudioLight | null>(null);
  useEffect(() => {
    const studio = new StudioLight(gl, scene);
    light.current = studio;
    return () => studio.dispose();
  }, [gl, scene]);
  useEffect(() => {
    applyQuality(model, LEVELS[level]);
    light.current!.shadows = LEVELS[level].shadows;
  }, [model, level]);
  useEffect(() => {
    light.current!.opened = opened;
  }, [opened]);
  return light;
}
