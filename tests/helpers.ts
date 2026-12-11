import * as THREE from 'three';
import type { HouseLayout } from '../src/game/types';

/** Deterministic random numbers so tests are repeatable. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A 6 m x 6 m square house, corners (0,0) (6,0) (6,6) (0,6).
 * Edge 0 is the south wall (z = 0): outside is z < 0.
 * A door at x = 3 on edge 0, a window at z = 3 on edge 1 (east wall, outside is x > 6).
 */
export function squareHouse(): HouseLayout {
  return {
    version: 1,
    closed: true,
    wallHeight: 2.6,
    corners: [
      { x: 0, z: 0 },
      { x: 6, z: 0 },
      { x: 6, z: 6 },
      { x: 0, z: 6 },
    ],
    openings: [
      { type: 'door', edge: 0, along: 3, width: 0.9, sill: 0, height: 2, outward: { x: 0, z: -1 } },
      { type: 'window', edge: 1, along: 3, width: 1.2, sill: 0.9, height: 1.2, outward: { x: 1, z: 0 } },
    ],
  };
}

export function cameraAt(x: number, y: number, z: number): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(70, 1, 0.05, 100);
  c.position.set(x, y, z);
  c.updateMatrixWorld(true);
  return c;
}
