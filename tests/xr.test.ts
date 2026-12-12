import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { rayFloorIntersection } from '../src/game/xr';

describe('WebXR floor fallback', () => {
  it('finds the floor where a downward camera ray crosses y=0', () => {
    const pose = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    pose.setPosition(0, 1.6, 0);

    const hit = rayFloorIntersection(pose);
    expect(hit).not.toBeNull();
    expect(hit?.y).toBeCloseTo(0);
  });

  it('does not invent a floor for a horizontal or upward ray', () => {
    const horizontal = new THREE.Matrix4();
    horizontal.setPosition(0, 1.6, 0);
    expect(rayFloorIntersection(horizontal)).toBeNull();

    const upward = new THREE.Matrix4().makeRotationX(Math.PI / 2);
    upward.setPosition(0, 1.6, 0);
    expect(rayFloorIntersection(upward)).toBeNull();
  });
});
