import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { castShot, GUNS, type AimContext } from '../src/game/combat';
import { buildOccluders } from '../src/game/occluders';
import { Zombie, type ZombieWorld } from '../src/game/zombies';
import { squareHouse } from './helpers';

// A minimal fake world so we can create a real Zombie object (for its hit box).
const fakeWorld: ZombieWorld = {
  running: true,
  floorY: 0,
  playerFloor: () => new THREE.Vector3(),
  outsidePoint: () => new THREE.Vector3(),
  insidePoint: () => new THREE.Vector3(),
  tangent: () => new THREE.Vector3(1, 0, 0),
  openingWidth: () => 1,
  openingHealth: () => 100,
  damageOpening: () => {},
  damagePlayer: () => {},
  onKilled: () => {},
  onGroan: () => {},
};

function aim(from: THREE.Vector3, to: THREE.Vector3, targets: THREE.Object3D[]): AimContext {
  const forward = to.clone().sub(from).normalize();
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, forward).normalize();
  return { origin: from, forward, right, up, targets };
}

describe('ghost walls and shooting', () => {
  const walls = buildOccluders(squareHouse());
  walls.updateMatrixWorld(true);
  const pistol = GUNS[0];

  const zombieAt = (x: number, z: number): Zombie => {
    const z1 = new Zombie('walker', fakeWorld, 0, 1);
    z1.group.position.set(x, 0, z);
    z1.group.updateMatrixWorld(true);
    return z1;
  };

  it('writes depth but no color (invisible, but hides things behind it)', () => {
    const mat = walls.material as THREE.MeshBasicMaterial;
    expect(mat.colorWrite).toBe(false);
    expect(mat.depthWrite).toBe(true);
    expect(mat.side).toBe(THREE.DoubleSide);
    expect(walls.renderOrder).toBeLessThan(0);
  });

  it('a wall blocks a shot at a zombie behind it', () => {
    const zombie = zombieAt(3, -3); // outside, south of the house, but NOT in line with the door (x=3 is the door!)
    zombie.group.position.set(1.5, 0, -3); // behind solid south wall
    zombie.group.updateMatrixWorld(true);
    const from = new THREE.Vector3(1.5, 1.2, 3); // inside the house, aiming south through the solid wall
    const hits = castShot(pistol, aim(from, new THREE.Vector3(1.5, 1.2, -3), [walls, zombie.proxy]));
    expect(hits).toBe(0);
    expect(zombie.hp).toBe(zombie.stats.hp);
  });

  it('a shot through the open door DOES hit the zombie outside', () => {
    const zombie = zombieAt(3, -3);
    const from = new THREE.Vector3(3, 1.2, 3);
    const hits = castShot(pistol, aim(from, new THREE.Vector3(3, 1.2, -3), [walls, zombie.proxy]));
    expect(hits).toBe(1);
    expect(zombie.hp).toBe(zombie.stats.hp - pistol.damage);
  });

  it('a shot through the window hits, but a shot at the wall below the window sill does not pass', () => {
    const zombie = zombieAt(9, 3);
    const throughWindow = castShot(pistol, aim(new THREE.Vector3(3, 1.4, 3), new THREE.Vector3(9, 1.4, 3), [walls, zombie.proxy]));
    expect(throughWindow).toBe(1); // y = 1.4 is inside the window (0.9 .. 2.1)
    const belowSill = castShot(pistol, aim(new THREE.Vector3(3, 0.4, 3), new THREE.Vector3(9, 0.4, 3), [walls, zombie.proxy]));
    expect(belowSill).toBe(0); // y = 0.4 is wall
  });

  it('walls block bullets from BOTH sides, whichever way the corners were marked', () => {
    const inside = zombieAt(1.5, 3);
    const fromOutside = castShot(pistol, aim(new THREE.Vector3(1.5, 1.2, -3), new THREE.Vector3(1.5, 1.2, 3), [walls, inside.proxy]));
    expect(fromOutside).toBe(0); // outside -> inside through the solid south wall

    // same house, corners marked in the opposite direction (edges are renumbered)
    const reversed = squareHouse();
    reversed.corners = [...reversed.corners].reverse();
    reversed.openings = [
      { type: 'door', edge: 2, along: 3, width: 0.9, sill: 0, height: 2, outward: { x: 0, z: -1 } },
    ];
    const rWalls = buildOccluders(reversed);
    rWalls.updateMatrixWorld(true);
    const outsideZ = zombieAt(1.5, -3);
    const a = castShot(pistol, aim(new THREE.Vector3(1.5, 1.2, 3), new THREE.Vector3(1.5, 1.2, -3), [rWalls, outsideZ.proxy]));
    const b = castShot(pistol, aim(new THREE.Vector3(1.5, 1.2, -9), new THREE.Vector3(1.5, 1.2, 3), [rWalls, inside.proxy]));
    expect(a).toBe(0); // inside -> outside blocked
    expect(b).toBe(0); // outside -> inside blocked
  });

  it('a zombie inside the house is hit normally', () => {
    const zombie = zombieAt(3, 5);
    const hits = castShot(pistol, aim(new THREE.Vector3(3, 1.2, 1), new THREE.Vector3(3, 1.2, 5), [walls, zombie.proxy]));
    expect(hits).toBe(1);
  });
});
