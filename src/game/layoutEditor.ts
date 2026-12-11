import * as THREE from 'three';
import { emptyLayout, type HouseLayout, type OpeningType, type Vec2 } from './types';
import { distance, edgeCount, edgeDir, edgeEnd, edgeLength, edgeStart, openingPoint, snapToWall } from './geometry';
import { saveLayout, validateLayout, validatePolygonCorners } from './layout';

export interface EditorDeps {
  floorHit: () => THREE.Vector3 | null;
  viewCamera: () => THREE.Camera;
}

const NO_FLOOR = 'No floor detected. Aim at the floor and move the phone slowly.';

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitSphere = new THREE.SphereGeometry(0.5, 12, 8);
const mats = new Map<number, THREE.MeshBasicMaterial>();
const mat = (c: number): THREE.MeshBasicMaterial => {
  let m = mats.get(c);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: c });
    mats.set(c, m);
  }
  return m;
};

/** Yaw (rotation about Y) that makes +Z of a group point where the camera looks (flattened). */
export function flatYaw(cam: THREE.Camera): number | null {
  const d = new THREE.Vector3();
  cam.updateWorldMatrix(true, false);
  cam.getWorldDirection(d);
  if (Math.hypot(d.x, d.z) < 0.1) return null; // looking straight up/down
  return Math.atan2(d.x, d.z);
}

/** Edit mode: mark the house outline, doors and windows in AR. */
export class LayoutEditor {
  layout: HouseLayout = emptyLayout();
  root: THREE.Group | null = null;
  private visuals = new THREE.Group();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly deps: EditorDeps,
  ) {}

  get hasOrigin(): boolean {
    return this.root !== null;
  }

  hint(): string {
    if (!this.hasOrigin) return 'STEP 1: Stand on a taped X on the floor, face along a wall, aim the dot at the floor and tap SET ORIGIN.';
    if (!this.layout.closed) return 'STEP 2: Aim the dot at each house corner ON THE FLOOR and tap ADD CORNER. Then tap CLOSE OUTLINE.';
    return 'STEP 3: Aim at the floor below each door/window and tap ADD DOOR / ADD WINDOW. The GREEN arrow must point OUTSIDE. Then SAVE.';
  }

  clear(): void {
    if (this.root) this.scene.remove(this.root);
    this.root = null;
    this.layout = emptyLayout();
    this.visuals = new THREE.Group();
  }

  setOrigin(): string {
    const hit = this.deps.floorHit();
    if (!hit) return NO_FLOOR;
    const yaw = flatYaw(this.deps.viewCamera());
    if (yaw === null) return 'Aim horizontally along a wall, not straight down or up.';
    this.clear();
    const root = new THREE.Group();
    root.position.copy(hit);
    root.rotation.y = yaw;
    root.add(this.visuals);
    this.scene.add(root);
    this.root = root;
    return 'Origin set. Walk to each corner of the house and tap ADD CORNER.';
  }

  private localFloorPoint(): Vec2 | null {
    const hit = this.deps.floorHit();
    if (!hit || !this.root) return null;
    this.root.updateMatrixWorld(true);
    const p = this.root.worldToLocal(hit.clone());
    return { x: p.x, z: p.z };
  }

  addCorner(): string {
    if (!this.root) return 'Set the origin first.';
    if (this.layout.closed) return 'Outline is already closed.';
    if (this.layout.corners.length >= 64) return 'Too many corners.';
    const p = this.localFloorPoint();
    if (!p) return NO_FLOOR;
    this.layout.corners.push(p);
    this.refresh();
    return `Corner ${this.layout.corners.length} added.`;
  }

  closeOutline(): string {
    if (!this.root) return 'Set the origin first.';
    if (this.layout.corners.length < 3) return 'Add at least 3 corners first.';
    if (!validatePolygonCorners(this.layout.corners)) {
      return 'Invalid outline: use 3 distinct corners, avoid duplicate points and crossing walls.';
    }
    this.layout.closed = true;
    this.refresh();
    return 'Outline closed. Now add doors and windows.';
  }

  addOpening(type: OpeningType): string {
    if (!this.root || !this.layout.closed) return 'Close the outline first.';
    if (this.layout.openings.length >= 32) return 'Too many doors/windows.';
    const p = this.localFloorPoint();
    if (!p) return NO_FLOOR;
    const snap = snapToWall(this.layout, p);
    if (!snap) return 'No wall found.';
    if (snap.distance > 1.5) return 'Aim closer to the wall (within 1.5 m).';

    const width = type === 'window' ? 1.2 : 0.9;
    const len = edgeLength(this.layout, snap.edge);
    if (len < width) return 'That wall is too short for it.';
    const along = Math.min(Math.max(snap.along, width / 2), len - width / 2);

    this.layout.openings.push({
      type,
      edge: snap.edge,
      along,
      width,
      sill: type === 'window' ? 0.9 : 0,
      height: type === 'window' ? 1.2 : 2.0,
      outward: snap.outward,
    });
    this.refresh();
    return `${type === 'window' ? 'Window' : 'Door'} added. Check the green arrow points OUTSIDE.`;
  }

  resizeLast(delta: number): string {
    const o = this.layout.openings[this.layout.openings.length - 1];
    if (!o) return 'No door or window yet.';
    o.width = Math.min(3, Math.max(0.5, o.width + delta));
    this.refresh();
    return `Width: ${o.width.toFixed(1)} m`;
  }

  undo(): string {
    if (this.layout.openings.length) this.layout.openings.pop();
    else if (this.layout.closed) this.layout.closed = false;
    else if (this.layout.corners.length) this.layout.corners.pop();
    else return 'Nothing to undo.';
    this.refresh();
    return 'Undone.';
  }

  save(): string {
    if (!validateLayout(this.layout)) return 'Not ready: close the outline and add at least one door or window.';
    return saveLayout(this.layout) ? 'Layout saved.' : 'Could not save (browser storage blocked?).';
  }

  // ---------- visuals ----------

  private box(pos: THREE.Vector3, size: [number, number, number], color: number, rotY = 0): void {
    const m = new THREE.Mesh(unitBox, mat(color));
    m.position.copy(pos);
    m.scale.set(...size);
    m.rotation.y = rotY;
    this.visuals.add(m);
  }

  private refresh(): void {
    this.visuals.clear();
    const l = this.layout;

    for (const c of l.corners) {
      const s = new THREE.Mesh(unitSphere, mat(0xffdd00));
      s.position.set(c.x, 0.05, c.z);
      s.scale.setScalar(0.12);
      this.visuals.add(s);
    }

    for (let i = 0; i < edgeCount(l); i++) {
      const a = edgeStart(l, i);
      const b = edgeEnd(l, i);
      const len = distance(a, b);
      if (len < 0.01) continue;
      const d = edgeDir(l, i);
      this.box(new THREE.Vector3((a.x + b.x) / 2, 0.02, (a.z + b.z) / 2), [0.03, 0.03, len], 0xffffff, Math.atan2(d.x, d.z));
    }

    for (const o of l.openings) {
      const color = o.type === 'window' ? 0x33e6ff : 0xff9919;
      const d = edgeDir(l, o.edge);
      const p = openingPoint(l, o);
      const rot = Math.atan2(d.x, d.z);
      const midY = o.sill + o.height / 2;
      for (const s of [-1, 1]) {
        this.box(new THREE.Vector3(p.x + d.x * s * (o.width / 2), midY, p.z + d.z * s * (o.width / 2)), [0.05, o.height, 0.05], color);
      }
      this.box(new THREE.Vector3(p.x, o.sill + o.height, p.z), [0.05, 0.05, o.width], color, rot);
      this.box(new THREE.Vector3(p.x, o.sill, p.z), [0.05, 0.05, o.width], color, rot);
      // GREEN arrow = outside
      this.box(
        new THREE.Vector3(p.x + o.outward.x * 0.4, midY, p.z + o.outward.z * 0.4),
        [0.05, 0.05, 0.8],
        0x33ff33,
        Math.atan2(o.outward.x, o.outward.z),
      );
    }
  }
}
