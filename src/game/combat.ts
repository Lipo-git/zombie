import * as THREE from 'three';
import type { Zombie } from './zombies';

export interface GunDef {
  name: string;
  damage: number;
  fireInterval: number; // seconds
  magSize: number;
  reserveMax: number;
  reloadTime: number; // seconds
  range: number; // meters
  pellets: number;
  spread: number;
  cost: number; // points (0 = owned from the start)
}

export const GUNS: GunDef[] = [
  { name: 'Pistol', damage: 25, fireInterval: 0.35, magSize: 12, reserveMax: 72, reloadTime: 1.2, range: 40, pellets: 1, spread: 0, cost: 0 },
  { name: 'Rifle', damage: 18, fireInterval: 0.1, magSize: 30, reserveMax: 120, reloadTime: 1.8, range: 50, pellets: 1, spread: 0, cost: 150 },
  { name: 'Shotgun', damage: 12, fireInterval: 0.9, magSize: 6, reserveMax: 30, reloadTime: 2.2, range: 15, pellets: 8, spread: 0.07, cost: 250 },
];

export interface GunState {
  mag: number;
  reserve: number;
  unlocked: boolean;
}

/** Player health, points, ammo. Time is passed in (seconds) so this is easy to test. */
export class Player {
  readonly maxHealth = 100;
  health = 100;
  points = 0;
  current = 0;
  guns: GunState[] = [];
  onHurt: () => void = () => {};
  onDied: () => void = () => {};

  private nextFireAt = 0;
  private reloadUntil = 0;
  private reloadPending = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.health = this.maxHealth;
    this.points = 0;
    this.current = 0;
    this.nextFireAt = 0;
    this.reloadUntil = 0;
    this.reloadPending = false;
    this.guns = GUNS.map((g) => ({ mag: g.magSize, reserve: g.reserveMax, unlocked: g.cost === 0 }));
  }

  get alive(): boolean {
    return this.health > 0;
  }
  get def(): GunDef {
    return GUNS[this.current];
  }
  get gun(): GunState {
    return this.guns[this.current];
  }
  isReloading(): boolean {
    return this.reloadPending;
  }

  /** Call every frame so reloads finish. */
  update(now: number): void {
    if (this.reloadPending && now >= this.reloadUntil) {
      const g = this.gun;
      const take = Math.min(this.def.magSize - g.mag, g.reserve);
      g.mag += take;
      g.reserve -= take;
      this.reloadPending = false;
    }
  }

  /** Consumes a bullet and returns the gun if a shot may be fired right now. */
  tryFire(now: number): GunDef | null {
    if (!this.alive || this.reloadPending || now < this.nextFireAt) return null;
    if (this.gun.mag <= 0) {
      this.startReload(now);
      return null;
    }
    this.gun.mag--;
    this.nextFireAt = now + this.def.fireInterval;
    return this.def;
  }

  startReload(now: number): boolean {
    if (!this.alive || this.reloadPending) return false;
    if (this.gun.mag >= this.def.magSize || this.gun.reserve <= 0) return false;
    this.reloadPending = true;
    this.reloadUntil = now + this.def.reloadTime;
    return true;
  }

  nextGun(): void {
    for (let step = 1; step <= GUNS.length; step++) {
      const i = (this.current + step) % GUNS.length;
      if (this.guns[i].unlocked) {
        this.select(i);
        return;
      }
    }
  }

  private select(i: number): void {
    this.current = i;
    this.reloadPending = false; // switching cancels a reload
  }

  buyGun(i: number): string {
    if (i < 0 || i >= GUNS.length) return '';
    const def = GUNS[i];
    if (!this.guns[i].unlocked) {
      if (!this.spend(def.cost)) return `Need ${def.cost} points for the ${def.name}.`;
      this.guns[i].unlocked = true;
    }
    this.select(i);
    return `${def.name} equipped.`;
  }

  refillAmmo(): void {
    this.guns.forEach((g, i) => {
      g.mag = GUNS[i].magSize;
      g.reserve = GUNS[i].reserveMax;
    });
  }

  spend(cost: number): boolean {
    if (this.points < cost) return false;
    this.points -= cost;
    return true;
  }

  heal(amount: number): void {
    if (this.alive) this.health = Math.min(this.maxHealth, this.health + amount);
  }

  takeDamage(amount: number): void {
    if (!this.alive) return;
    this.health = Math.max(0, this.health - amount);
    this.onHurt();
    if (this.health <= 0) this.onDied();
  }
}

export interface AimContext {
  origin: THREE.Vector3;
  forward: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  /** Things bullets can hit: the ghost walls + zombie hit proxies. */
  targets: THREE.Object3D[];
  rand?: () => number;
}

const raycaster = new THREE.Raycaster();

/**
 * Hitscan. For every pellet the FIRST solid thing hit wins, so walls block bullets
 * but windows and doors (holes) let them through.
 * Returns how many pellets hit a zombie.
 */
export function castShot(def: GunDef, ctx: AimContext): number {
  const rand = ctx.rand ?? Math.random;
  let hits = 0;
  for (let i = 0; i < def.pellets; i++) {
    const dir = ctx.forward.clone();
    if (def.spread > 0) {
      dir.addScaledVector(ctx.right, (rand() * 2 - 1) * def.spread);
      dir.addScaledVector(ctx.up, (rand() * 2 - 1) * def.spread);
    }
    dir.normalize();
    raycaster.set(ctx.origin, dir);
    raycaster.far = def.range;
    const first = raycaster.intersectObjects(ctx.targets, false)[0];
    const zombie = first?.object.userData.zombie as Zombie | undefined;
    if (zombie) {
      zombie.takeDamage(def.damage);
      hits++;
    }
  }
  return hits;
}
