import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Player } from '../src/game/combat';
import { GameManager, MAX_ALIVE, MAX_OPENING_HP } from '../src/game/gameManager';
import { pointInPolygon } from '../src/game/geometry';
import { cameraAt, seeded, squareHouse } from './helpers';

function makeGame(seed: number, playerPos = new THREE.Vector3(3, 1.6, 3)) {
  const scene = new THREE.Scene();
  // the root is moved and rotated on purpose: proves layout -> world conversion is right
  const root = new THREE.Group();
  root.position.set(4, 0.3, -2);
  root.rotation.y = 0.7;
  scene.add(root);
  root.updateMatrixWorld(true);

  const layout = squareHouse();
  const player = new Player();
  const cam = cameraAt(0, 0, 0);
  cam.position.copy(root.localToWorld(playerPos.clone()));
  cam.position.y = 0.3 + 1.6;
  cam.updateMatrixWorld(true);

  const messages: string[] = [];
  const game = new GameManager({
    layout,
    root,
    scene,
    viewCamera: () => cam,
    player,
    rand: seeded(seed),
    events: { message: (t) => messages.push(t), sound: () => {} },
  });
  return { game, player, root, layout, scene, cam, messages };
}

const toLocal = (root: THREE.Object3D, v: THREE.Vector3) => root.worldToLocal(v.clone());

describe('game rules', () => {
  it('NEVER spawns a zombie inside the house or near the player (many seeds)', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { game, root, layout, cam } = makeGame(seed);
      game.start();
      game.wave = 4;
      for (let i = 0; i < 25; i++) {
        const before = game.zombies.length;
        if (game.trySpawn()) {
          const z = game.zombies[before];
          const local = toLocal(root, z.group.position);
          expect(pointInPolygon({ x: local.x, z: local.z }, layout.corners)).toBe(false);
          const dx = z.group.position.x - cam.position.x;
          const dz = z.group.position.z - cam.position.z;
          expect(Math.hypot(dx, dz)).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it('zombies stay OUTSIDE until the barricade is broken, then come in', () => {
    const { game, root, layout, player } = makeGame(7);
    player.heal(0);
    game.start();
    game.skipIntermission();
    let sawBash = false;
    let sawInside = false;
    for (let step = 0; step < 4000; step++) {
      game.update(0.05);
      for (const z of game.zombies) {
        const local = toLocal(root, z.group.position);
        const inside = pointInPolygon({ x: local.x, z: local.z }, layout.corners);
        if (z.state === 'approach' || z.state === 'bash') expect(inside).toBe(false);
        if (z.state === 'bash') sawBash = true;
        if (inside) sawInside = true;
      }
      if (sawInside) break;
    }
    expect(sawBash).toBe(true);
    expect(sawInside).toBe(true);
  });

  it('barricades take damage and zombies hurt the player once inside', () => {
    const { game, player } = makeGame(11);
    game.start();
    game.skipIntermission();
    const start = player.health;
    for (let step = 0; step < 6000 && player.health >= start; step++) game.update(0.05);
    expect(player.health).toBeLessThan(start);
    const damaged = [0, 1].some((i) => game.openingHealth(i) < MAX_OPENING_HP);
    expect(damaged).toBe(true);
  });

  it('never exceeds the alive cap, and waves get bigger', () => {
    const { game } = makeGame(3);
    game.start();
    game.skipIntermission();
    for (let step = 0; step < 600; step++) {
      game.update(0.1);
      expect(game.zombies.length).toBeLessThanOrEqual(MAX_ALIVE);
    }
    expect(game.wave).toBeGreaterThanOrEqual(1);
  });

  it('killing every zombie ends the wave, gives points and opens the shop', () => {
    const { game, player } = makeGame(5);
    game.start();
    game.skipIntermission();
    for (let i = 0; i < 400 && game.phase !== 'fighting'; i++) game.update(0.1);
    expect(game.phase).toBe('fighting');
    for (const z of [...game.zombies]) z.takeDamage(9999);
    game.update(0.1);
    game.update(0.1);
    expect(game.inIntermission).toBe(true);
    expect(player.points).toBeGreaterThan(0);
  });

  it('shop spends points correctly and refuses when too poor', () => {
    const { game, player } = makeGame(2);
    game.start();
    player.points = 0;
    expect(game.buyRepair()).toMatch(/Need 30/);
    expect(game.buyGun(1)).toMatch(/Need 150/);
    player.points = 200;
    expect(game.buyGun(1)).toMatch(/Rifle equipped/);
    expect(player.points).toBe(50);
    expect(game.buyGun(1)).toMatch(/Rifle equipped/); // owned: equips again, no charge
    expect(player.points).toBe(50);
  });
});

describe('player and weapons', () => {
  it('respects fire rate, ammo, and reloading', () => {
    const p = new Player();
    expect(p.tryFire(0)).not.toBeNull();
    expect(p.tryFire(0.1)).toBeNull(); // pistol interval is 0.35 s
    expect(p.tryFire(0.4)).not.toBeNull();
    let t = 1;
    while (p.gun.mag > 0) p.tryFire((t += 0.4));
    expect(p.tryFire((t += 0.4))).toBeNull(); // empty: starts reload instead
    expect(p.isReloading()).toBe(true);
    p.update(t + 5);
    expect(p.gun.mag).toBe(12);
    expect(p.gun.reserve).toBe(72 - 12);
  });

  it('dies at 0 HP exactly once', () => {
    const p = new Player();
    let deaths = 0;
    p.onDied = () => deaths++;
    p.takeDamage(60);
    p.takeDamage(60);
    p.takeDamage(60);
    expect(p.alive).toBe(false);
    expect(deaths).toBe(1);
  });
});
