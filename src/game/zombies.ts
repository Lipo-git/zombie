import * as THREE from 'three';
import type { ZombieKind } from './types';

export interface KindStats {
  hp: number;
  speed: number; // m/s
  bashDps: number; // damage per second to barricades
  damage: number; // damage per second to the player
  points: number;
  scale: number;
  color: number;
}

export const KIND_STATS: Record<ZombieKind, KindStats> = {
  walker: { hp: 50, speed: 0.9, bashDps: 8, damage: 8, points: 10, scale: 1, color: 0x4d9a4d },
  runner: { hp: 30, speed: 1.8, bashDps: 5, damage: 6, points: 15, scale: 1, color: 0xbfcc33 },
  brute: { hp: 160, speed: 0.7, bashDps: 25, damage: 20, points: 40, scale: 1.25, color: 0x801a1a },
};

/** Everything a zombie needs to know about the game. All positions are WORLD space. */
export interface ZombieWorld {
  readonly running: boolean;
  readonly floorY: number;
  playerFloor(): THREE.Vector3;
  outsidePoint(openingIndex: number): THREE.Vector3;
  insidePoint(openingIndex: number): THREE.Vector3;
  tangent(openingIndex: number): THREE.Vector3;
  openingWidth(openingIndex: number): number;
  openingHealth(openingIndex: number): number;
  damageOpening(openingIndex: number, amount: number): void;
  damagePlayer(amount: number): void;
  onKilled(z: Zombie): void;
  onGroan(z: Zombie): void;
}

type State = 'approach' | 'bash' | 'enter' | 'chase';

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const matCache = new Map<number, THREE.MeshLambertMaterial>();
function material(color: number): THREE.MeshLambertMaterial {
  let m = matCache.get(color);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color });
    matCache.set(color, m);
  }
  return m;
}
const hiddenMat = new THREE.MeshBasicMaterial({ visible: false });

function part(parent: THREE.Object3D, size: [number, number, number], pos: [number, number, number], color: number): THREE.Mesh {
  const m = new THREE.Mesh(unitBox, material(color));
  m.scale.set(...size);
  m.position.set(...pos);
  parent.add(m);
  return m;
}

export class Zombie {
  readonly group = new THREE.Group();
  /** Invisible hit box used for bullets. */
  readonly proxy: THREE.Mesh;
  readonly stats: KindStats;
  hp: number;
  dead = false;
  removed = false;
  state: State = 'approach';

  private readonly lateral = new THREE.Vector3();
  private attackTimer = 0;
  private groanTimer: number;
  private walkPhase = 0;
  private moving = false;
  private readonly legs: THREE.Group[] = [];
  private readonly arms: THREE.Group[] = [];

  constructor(
    readonly kind: ZombieKind,
    private readonly world: ZombieWorld,
    private readonly openingIndex: number,
    hpMultiplier: number,
    private readonly rand: () => number = Math.random,
  ) {
    this.stats = KIND_STATS[kind];
    this.hp = this.stats.hp * hpMultiplier;
    this.groanTimer = 1 + this.rand() * 4;

    // spread zombies along the opening so they do not stack
    const spread = Math.min(0.3, this.world.openingWidth(openingIndex) * 0.3);
    this.lateral.copy(this.world.tangent(openingIndex)).multiplyScalar((this.rand() * 2 - 1) * spread);

    this.buildBody();
    this.proxy = new THREE.Mesh(unitBox, hiddenMat);
    this.proxy.scale.set(0.6, 1.8, 0.5);
    this.proxy.position.y = 0.9;
    this.proxy.userData.zombie = this;
    this.group.add(this.proxy);
    this.group.scale.setScalar(this.stats.scale);
  }

  private buildBody(): void {
    const c = this.stats.color;
    const dark = 0x2b3a2b;
    part(this.group, [0.42, 0.6, 0.22], [0, 1.05, 0], c); // torso
    part(this.group, [0.26, 0.26, 0.26], [0, 1.5, 0], c); // head
    part(this.group, [0.05, 0.05, 0.03], [-0.07, 1.52, 0.14], 0xff2222); // eyes
    part(this.group, [0.05, 0.05, 0.03], [0.07, 1.52, 0.14], 0xff2222);
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.11, 0.75, 0);
      part(leg, [0.15, 0.75, 0.15], [0, -0.375, 0], dark);
      this.group.add(leg);
      this.legs.push(leg);

      const arm = new THREE.Group();
      arm.position.set(side * 0.3, 1.3, 0);
      arm.rotation.x = -Math.PI / 2 + 0.2; // arms stretched forward
      part(arm, [0.11, 0.6, 0.11], [0, -0.3, 0], c);
      this.group.add(arm);
      this.arms.push(arm);
    }
  }

  update(dt: number): void {
    if (this.dead || !this.world.running) return;
    this.moving = false;

    switch (this.state) {
      case 'approach':
        if (this.moveTo(this.world.outsidePoint(this.openingIndex).add(this.lateral), this.stats.speed, dt, 0.1)) {
          this.state = 'bash';
        }
        break;
      case 'bash':
        if (this.world.openingHealth(this.openingIndex) > 0) {
          this.world.damageOpening(this.openingIndex, this.stats.bashDps * dt);
        } else {
          this.state = 'enter';
        }
        break;
      case 'enter':
        if (this.moveTo(this.world.insidePoint(this.openingIndex).add(this.lateral), this.stats.speed, dt, 0.15)) {
          this.state = 'chase';
        }
        break;
      case 'chase':
        this.chase(dt);
        break;
    }

    this.animate(dt);
    this.groanTimer -= dt;
    if (this.groanTimer <= 0) {
      this.groanTimer = 4 + this.rand() * 5;
      this.world.onGroan(this);
    }
  }

  private moveTo(target: THREE.Vector3, speed: number, dt: number, stopDist: number): boolean {
    const p = this.group.position;
    const dx = target.x - p.x;
    const dz = target.z - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= stopDist) return true;
    const nx = dx / dist;
    const nz = dz / dist;
    this.faceDir(nx, nz, dt);
    const step = Math.min(speed * dt, dist);
    p.x += nx * step;
    p.z += nz * step;
    p.y = this.world.floorY;
    this.moving = true;
    return false;
  }

  private faceDir(nx: number, nz: number, dt: number): void {
    if (nx * nx + nz * nz < 1e-6) return;
    const target = Math.atan2(nx, nz);
    let delta = target - this.group.rotation.y;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta)); // wrap to [-pi, pi]
    this.group.rotation.y += delta * Math.min(1, 8 * dt);
  }

  private chase(dt: number): void {
    const target = this.world.playerFloor();
    const p = this.group.position;
    const dx = target.x - p.x;
    const dz = target.z - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1.1) {
      this.moveTo(target, this.stats.speed, dt, 1.1);
    } else {
      this.faceDir(dx, dz, dt);
      this.attackTimer -= dt;
      if (this.attackTimer <= 0) {
        this.attackTimer = 1;
        this.world.damagePlayer(this.stats.damage);
      }
    }
  }

  private animate(dt: number): void {
    if (this.moving) this.walkPhase += dt * this.stats.speed * 6;
    const swing = this.moving ? Math.sin(this.walkPhase) * 0.6 : 0;
    this.legs[0].rotation.x = swing;
    this.legs[1].rotation.x = -swing;
    const sway = Math.sin(this.walkPhase * 0.5) * 0.08;
    this.arms[0].rotation.x = -Math.PI / 2 + 0.2 + sway;
    this.arms[1].rotation.x = -Math.PI / 2 + 0.2 - sway;
  }

  takeDamage(amount: number): void {
    if (this.dead) return;
    this.hp -= amount;
    if (this.hp <= 0) {
      this.dead = true;
      this.world.onKilled(this);
    }
  }
}
