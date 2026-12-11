import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { flatYaw } from '../src/game/layoutEditor';

describe('layout origin orientation', () => {
  it('rejects straight-down and straight-up camera directions', () => {
    const down = new THREE.PerspectiveCamera();
    down.position.set(0, 1, 0);
    down.lookAt(0, 0, 0);
    down.updateMatrixWorld(true);

    expect(flatYaw(down)).toBeNull();

    const up = new THREE.PerspectiveCamera();
    up.position.set(0, 0, 0);
    up.lookAt(0, 1, 0);
    up.updateMatrixWorld(true);

    expect(flatYaw(up)).toBeNull();
  });

  it('returns a yaw for a horizontal facing direction', () => {
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 1.6, 0);
    camera.lookAt(0, 1.6, -1);
    camera.updateMatrixWorld(true);

    expect(flatYaw(camera)).not.toBeNull();
  });
});
