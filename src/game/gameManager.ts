import * as THREE from 'three';
import type { HouseLayout, ZombieKind } from './types';
import { edgeDir, openingPoint, pathCrossesWalls, pointInPolygon } from './geometry';
import { Zombie, type ZombieWorld } from './zombies';
import type { Player } from './combat';

export interface GameEvents {
  message(text: string): void;
  sound(name: 'wave' | 'groan', position?: THREE.Vector3): void;
}

export interface GameOptions {
  layout: HouseLayout;
  /** Group positioned/rotated at the origin the player aligned to. Layout coordinates live in it. */
  root: THREE.Object3D;
  scene: THREE.Scene;
  viewCamera: () => THREE.Camera;
  player: Player;
  events: GameEvents;
  rand?: () => number;
}

export type Phase = 'intermission' | 'spawning' | 'fighting';

export const MAX_ALIVE = 12;
export const MAX_OPENING_HP = 100;
export const FIRST_INTERMISSION = 12;
export const INTERMISSION = 20;

const tmp = new THREE.Vector3();

/** Waves, spawning (always OUTSIDE the house), barricades and the shop. */
export class GameManager implements ZombieWorld {
  running = false;
  wave = 0;
  phase: Phase = 'intermission';
  intermissionLeft = 0;
  zombies: Zombie[] = [];

  private readonly layout: HouseLayout;
  private readonly root: THREE.Object3D;
  private readonly scene: THREE.Scene;
  private readonly viewCamera: () => THREE.Camera;
  private readonly player: Player;
  private readonly events: GameEvents;
  private readonly rand: () => number;
  private toSpawn = 0;
  private spawnTimer = 0;
  private openingHp: number[] = [];
  private barricades: THREE.Mesh[] = [];
  private readonly barricadeMat = new THREE.MeshLambertMaterial({ color: 0x73471a });
  private readonly unitBox = new THREE.BoxGeometry(1, 1, 1);

  constructor(opts: GameOptions) {
    this.layout = opts.layout;
    this.root = opts.root;
    this.scene = opts.scene;
    this.viewCamera = opts.viewCamera;
    this.player = opts.player;
    this.events = opts.events;
    this.rand = opts.rand ?? Math.random;
  }

  // ---------- lifecycle ----------

  start(): void {
    this.buildBarricades();
    this.wave = 0;
    this.toSpawn = 0;
    this.running = true;
    this.beginIntermission(FIRST_INTERMISSION, 'Get ready. Zombies are coming from OUTSIDE.');
  }

  stop(): void {
    this.running = false;
    for (const z of this.zombies) this.scene.remove(z.group);
    this.zombies = [];
  }

  dispose(): void {
    this.stop();
    for (const b of this.barricades) this.root.remove(b);
    this.barricades = [];
    this.barricadeMat.dispose();
    this.unitBox.dispose();
  }

  get inIntermission(): boolean {
    return this.running && this.phase === 'intermission';
  }
  get zombiesLeft(): number {
    return this.toSpawn + this.zombies.filter((z) => !z.dead).length;
  }

  update(dt: number): void {
    if (!this.running) return;
    this.zombies = this.zombies.filter((z) => !z.removed);

    switch (this.phase) {
      case 'intermission':
        this.intermissionLeft -= dt;
        if (this.intermissionLeft <= 0) this.startWave();
        break;
      case 'spawning':
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0 && this.toSpawn > 0) {
          if (this.zombies.length >= MAX_ALIVE) {
            this.spawnTimer = 0.5;
          } else if (this.trySpawn()) {
            this.toSpawn--;
            this.spawnTimer = Math.max(0.8, 3 - this.wave * 0.15);
          } else {
            this.spawnTimer = 0.5;
          }
        }
        if (this.toSpawn <= 0) this.phase = 'fighting';
        break;
      case 'fighting':
        if (this.zombies.length === 0) this.endWave();
        break;
    }

    for (const z of this.zombies) z.update(dt);
  }

  skipIntermission(): void {
    if (this.inIntermission) this.intermissionLeft = 0;
  }

  private beginIntermission(seconds: number, msg: string): void {
    this.phase = 'intermission';
    this.intermissionLeft = seconds;
    this.events.message(msg);
  }

  private startWave(): void {
    this.wave++;
    this.toSpawn = 3 + this.wave * 2;
    this.spawnTimer = 1.5;
    this.phase = 'spawning';
    this.events.message(`WAVE ${this.wave}`);
    this.events.sound('wave');
  }

  private endWave(): void {
    this.player.points += 25 + this.wave * 5;
    this.player.heal(40);
    this.beginIntermission(INTERMISSION, `Wave ${this.wave} cleared! Shop is open.`);
  }

  // ---------- spawning: never inside the house, never on the player ----------

  /** Public so tests can drive it. Returns true when a zombie was spawned. */
  trySpawn(): boolean {
    for (let attempt = 0; attempt < 12; attempt++) {
      const idx = Math.floor(this.rand() * this.layout.openings.length);
      const o = this.layout.openings[idx];
      const p = openingPoint(this.layout, o);
      const dist = 4 + this.rand() * 3;
      const lat = (this.rand() * 2 - 1) * 1.5;
      const local = {
        x: p.x + o.outward.x * dist + o.outward.z * lat,
        z: p.z + o.outward.z * dist - o.outward.x * lat,
      };

      if (pointInPolygon(local, this.layout.corners)) continue; // inside the house: reject
      if (pathCrossesWalls(this.layout, local, p, o.edge)) continue; // would cut through a wall: reject

      const world = this.root.localToWorld(new THREE.Vector3(local.x, 0, local.z));
      const player = this.playerFloor();
      if (Math.hypot(world.x - player.x, world.z - player.z) < 3) continue; // too close to the player: reject

      this.spawnZombie(world, idx);
      return true;
    }
    return false;
  }

  private spawnZombie(world: THREE.Vector3, idx: number): void {
    let kind: ZombieKind = 'walker';
    const r = this.rand();
    if (this.wave >= 5 && r < 0.15) kind = 'brute';
    else if (this.wave >= 3 && r < 0.45) kind = 'runner';

    const z = new Zombie(kind, this, idx, 1 + 0.08 * (this.wave - 1), this.rand);
    world.y = this.floorY;
    z.group.position.copy(world);
    const out = this.outwardWorld(idx);
    z.group.rotation.y = Math.atan2(-out.x, -out.z); // face the house
    this.scene.add(z.group);
    this.zombies.push(z);
  }

  // ---------- ZombieWorld ----------

  get floorY(): number {
    return this.root.position.y;
  }

  playerFloor(): THREE.Vector3 {
    const cam = this.viewCamera();
    cam.updateWorldMatrix(true, false);
    cam.getWorldPosition(tmp);
    return new THREE.Vector3(tmp.x, this.floorY, tmp.z);
  }

  outwardWorld(i: number): THREE.Vector3 {
    const o = this.layout.openings[i];
    return new THREE.Vector3(o.outward.x, 0, o.outward.z).applyQuaternion(this.root.quaternion);
  }

  outsidePoint(i: number): THREE.Vector3 {
    const o = this.layout.openings[i];
    const p = openingPoint(this.layout, o);
    return this.root.localToWorld(new THREE.Vector3(p.x + o.outward.x * 0.6, 0, p.z + o.outward.z * 0.6));
  }

  insidePoint(i: number): THREE.Vector3 {
    const o = this.layout.openings[i];
    const p = openingPoint(this.layout, o);
    return this.root.localToWorld(new THREE.Vector3(p.x - o.outward.x * 1.3, 0, p.z - o.outward.z * 1.3));
  }

  tangent(i: number): THREE.Vector3 {
    const out = this.outwardWorld(i);
    return new THREE.Vector3(out.z, 0, -out.x);
  }

  openingWidth(i: number): number {
    return this.layout.openings[i].width;
  }

  openingHealth(i: number): number {
    return this.openingHp[i];
  }

  damageOpening(i: number, amount: number): void {
    if (this.openingHp[i] <= 0) return;
    this.openingHp[i] = Math.max(0, this.openingHp[i] - amount);
    this.updateBarricade(i);
  }

  damagePlayer(amount: number): void {
    this.player.takeDamage(amount);
  }

  onKilled(z: Zombie): void {
    z.removed = true;
    this.scene.remove(z.group);
    this.player.points += z.stats.points;
  }

  onGroan(z: Zombie): void {
    this.events.sound('groan', z.group.getWorldPosition(new THREE.Vector3()));
  }

  // ---------- barricades ----------

  private buildBarricades(): void {
    this.openingHp = this.layout.openings.map(() => MAX_OPENING_HP);
    this.barricades = this.layout.openings.map((o, i) => {
      const m = new THREE.Mesh(this.unitBox, this.barricadeMat);
      const d = edgeDir(this.layout, o.edge);
      m.rotation.y = Math.atan2(d.x, d.z); // local Z runs along the wall
      this.root.add(m);
      this.updateBarricade(i, m);
      return m;
    });
  }

  private updateBarricade(i: number, mesh: THREE.Mesh = this.barricades[i]): void {
    if (!mesh) return;
    const o = this.layout.openings[i];
    const frac = Math.min(1, Math.max(0, this.openingHp[i] / MAX_OPENING_HP));
    if (frac <= 0) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    // boards cover at most 70% of the opening so you can still see zombies at the top
    const h = Math.max(0.15, o.height * 0.7 * frac);
    const p = openingPoint(this.layout, o);
    mesh.scale.set(0.06, h, o.width);
    mesh.position.set(p.x, o.sill + h / 2, p.z);
  }

  // ---------- shop ----------

  buyRepair(): string {
    if (!this.player.spend(30)) return 'Need 30 points.';
    this.openingHp = this.openingHp.map((hp) => Math.min(MAX_OPENING_HP, hp + 60));
    this.openingHp.forEach((_, i) => this.updateBarricade(i));
    return 'Barricades repaired.';
  }
  buyHeal(): string {
    if (!this.player.spend(20)) return 'Need 20 points.';
    this.player.heal(50);
    return 'Healed.';
  }
  buyAmmo(): string {
    if (!this.player.spend(20)) return 'Need 20 points.';
    this.player.refillAmmo();
    return 'Ammo refilled.';
  }
  buyGun(i: number): string {
    return this.player.buyGun(i);
  }
}
