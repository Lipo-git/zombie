import type { HouseLayout, Opening, Vec2 } from './types';

export function edgeCount(l: HouseLayout): number {
  return l.closed ? l.corners.length : Math.max(0, l.corners.length - 1);
}
export function edgeStart(l: HouseLayout, i: number): Vec2 {
  return l.corners[i];
}
export function edgeEnd(l: HouseLayout, i: number): Vec2 {
  return l.corners[(i + 1) % l.corners.length];
}
export function edgeLength(l: HouseLayout, i: number): number {
  const a = edgeStart(l, i);
  const b = edgeEnd(l, i);
  return Math.hypot(b.x - a.x, b.z - a.z);
}
export function edgeDir(l: HouseLayout, i: number): Vec2 {
  const a = edgeStart(l, i);
  const b = edgeEnd(l, i);
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  return len < 1e-9 ? { x: 0, z: 0 } : { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
}
/** The point of an opening on the wall line (layout-local). */
export function openingPoint(l: HouseLayout, o: Opening): Vec2 {
  const a = edgeStart(l, o.edge);
  const d = edgeDir(l, o.edge);
  return { x: a.x + d.x * o.along, z: a.z + d.z * o.along };
}

export function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function pointInPolygon(p: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

const cross = (a: Vec2, b: Vec2): number => a.x * b.z - a.z * b.x;
const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, z: a.z - b.z });

export function segmentsIntersect(p1: Vec2, p2: Vec2, p3: Vec2, p4: Vec2): boolean {
  const d1 = cross(sub(p4, p3), sub(p1, p3));
  const d2 = cross(sub(p4, p3), sub(p2, p3));
  const d3 = cross(sub(p2, p1), sub(p3, p1));
  const d4 = cross(sub(p2, p1), sub(p4, p1));
  return d1 > 0 !== d2 > 0 && d3 > 0 !== d4 > 0;
}

/** True if a straight path crosses any wall other than the one it is heading to. */
export function pathCrossesWalls(l: HouseLayout, from: Vec2, to: Vec2, ignoreEdge: number): boolean {
  for (let i = 0; i < edgeCount(l); i++) {
    if (i === ignoreEdge) continue;
    if (segmentsIntersect(from, to, edgeStart(l, i), edgeEnd(l, i))) return true;
  }
  return false;
}

export interface WallSnap {
  edge: number;
  along: number;
  point: Vec2;
  outward: Vec2;
  distance: number;
}

/** Snap a floor point to the nearest wall and work out which side is OUTSIDE. */
export function snapToWall(l: HouseLayout, p: Vec2): WallSnap | null {
  let best: WallSnap | null = null;
  for (let i = 0; i < edgeCount(l); i++) {
    const a = edgeStart(l, i);
    const len = edgeLength(l, i);
    if (len < 0.01) continue;
    const d = edgeDir(l, i);
    const t = Math.min(Math.max((p.x - a.x) * d.x + (p.z - a.z) * d.z, 0), len);
    const point = { x: a.x + d.x * t, z: a.z + d.z * t };
    const dist = distance(p, point);
    if (!best || dist < best.distance) {
      best = { edge: i, along: t, point, outward: { x: d.z, z: -d.x }, distance: dist };
    }
  }
  if (!best) return null;
  const probe = { x: best.point.x + best.outward.x * 0.3, z: best.point.z + best.outward.z * 0.3 };
  if (pointInPolygon(probe, l.corners)) best.outward = { x: -best.outward.x, z: -best.outward.z };
  return best;
}
