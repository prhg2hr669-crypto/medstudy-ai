'use client';

import { DefaultXRController, XRSpace, useXRInputSourceStateContext } from '@react-three/xr';
import { useLayoutEffect, useRef } from 'react';
import type * as THREE from 'three';
import { PROBE_TIP } from './xr-room';

/**
 * The controllers of the room, drawn without a downloaded model.
 *
 * The library's own controllers load a 3D model of the device from a CDN;
 * here nothing comes from another origin. Each controller keeps the
 * library's pointers (the right hand's ray selects structures) and gets an
 * anchor at its grip, which the room reads to move the heart and the
 * transducer. The left hand holds the transducer, drawn with its face
 * `PROBE_TIP` ahead of the fist, where the room puts the image plane.
 */
export function RoomController() {
  const state = useXRInputSourceStateContext('controller');
  const grip = useRef<THREE.Group>(null);
  const left = state.inputSource.handedness === 'left';

  useLayoutEffect(() => {
    const anchor = grip.current;
    if (!anchor) return;
    attach(state, anchor);
    return () => detach(state, anchor);
  }, [state]);

  return (
    <>
      <DefaultXRController model={false} teleportPointer={false} rayPointer={!left} />
      <XRSpace ref={grip} space="grip-space">
        {left ? <Transducer /> : <Knob />}
      </XRSpace>
    </>
  );
}

/* The room reads `state.object` for a controller's pose, as it would for the library's model. */
function attach(state: { object?: THREE.Object3D }, anchor: THREE.Object3D) {
  state.object = anchor;
}
function detach(state: { object?: THREE.Object3D }, anchor: THREE.Object3D) {
  if (state.object === anchor) state.object = undefined;
}

/** A phased-array transducer, metres: the face at −z (the beam), the index marker on +x. */
function Transducer() {
  const body = 0.11;
  return (
    <group position={[0, 0, -PROBE_TIP]}>
      {/* Body, from the face back past the fist. */}
      <mesh position={[0, 0, body / 2]}>
        <boxGeometry args={[0.026, 0.016, body]} />
        <meshStandardMaterial color="#d9e2ea" roughness={0.45} metalness={0.05} />
      </mesh>
      {/* Face, where the beam leaves. */}
      <mesh position={[0, 0, -0.001]}>
        <boxGeometry args={[0.024, 0.014, 0.002]} />
        <meshStandardMaterial color="#58d5e8" emissive="#58d5e8" emissiveIntensity={0.6} />
      </mesh>
      {/* Index marker: the side shown on the right of the image. */}
      <mesh position={[0.0145, 0, 0.012]}>
        <sphereGeometry args={[0.003, 12, 12]} />
        <meshStandardMaterial color="#58d5e8" emissive="#58d5e8" emissiveIntensity={0.8} />
      </mesh>
    </group>
  );
}

/** The right hand: a small handle, so the hand has a place in the room. */
function Knob() {
  return (
    <mesh>
      <sphereGeometry args={[0.018, 20, 20]} />
      <meshStandardMaterial color="#b8c6d4" roughness={0.5} />
    </mesh>
  );
}
