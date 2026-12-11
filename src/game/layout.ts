import type { HouseLayout, Opening, Vec2 } from './types';
import { edgeLength, segmentsIntersect } from './geometry';

const MAX_COORD = 100;
const STORAGE_KEY = 'zombie-siege:layout:v1';
const MAX_JSON_CHARS = 50_000;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const inRange = (v: unknown, lo: number, hi: number): v is number => isNum(v) && v >= lo && v <= hi;

function toVec2(v: unknown, maxAbs = MAX_COORD): Vec2 | null {
  if (typeof v !== 'object' || v === null) return null;
  const r = v as Record<string, unknown>;
  if (!inRange(r.x, -maxAbs, maxAbs) || !inRange(r.z, -maxAbs, maxAbs)) return null;
  return { x: r.x, z: r.z };
}

export function validatePolygonCorners(corners: readonly Vec2[]): boolean {
  if (corners.length < 3 || corners.length > 64) return false;

  let area2 = 0;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % corners.length];
    if (Math.hypot(b.x - a.x, b.z - a.z) < 0.05) return false;
    area2 += a.x * b.z - b.x * a.z;
  }
  if (Math.abs(area2) < 0.1) return false;

  for (let i = 0; i < corners.length; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % corners.length];
    for (let j = i + 1; j < corners.length; j++) {
      if (j === i + 1 || (i === 0 && j === corners.length - 1)) continue;
      const c = corners[j];
      const d = corners[(j + 1) % corners.length];
      if (segmentsIntersect(a, b, c, d)) return false;
    }
  }
  return true;
}

/**
 * Validates untrusted data (localStorage, imports, a database) and returns a CLEAN copy
 * containing only known fields, or null if anything is wrong. Never trust data from disk.
 */
export function validateLayout(raw: unknown): HouseLayout | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1 || r.closed !== true) return null;
  if (!inRange(r.wallHeight, 1.5, 4)) return null;

  if (!Array.isArray(r.corners) || r.corners.length < 3 || r.corners.length > 64) return null;
  const corners: Vec2[] = [];
  for (const c of r.corners) {
    const v = toVec2(c);
    if (!v) return null;
    corners.push(v);
  }
  if (!validatePolygonCorners(corners)) return null;

  if (!Array.isArray(r.openings) || r.openings.length < 1 || r.openings.length > 32) return null;
  const openings: Opening[] = [];
  for (const item of r.openings) {
    if (typeof item !== 'object' || item === null) return null;
    const o = item as Record<string, unknown>;
    if (o.type !== 'door' && o.type !== 'window') return null;
    if (!isNum(o.edge) || !Number.isInteger(o.edge) || o.edge < 0 || o.edge >= corners.length) return null;
    if (!inRange(o.along, 0, 200)) return null;
    if (!inRange(o.width, 0.3, 5) || !inRange(o.height, 0.3, 4) || !inRange(o.sill, 0, 3)) return null;
    const edgeLayout: HouseLayout = { version: 1, corners, closed: true, wallHeight: r.wallHeight as number, openings: [] };
    const edgeLen = edgeLength(edgeLayout, o.edge);
    if (o.along - o.width / 2 < -0.001 || o.along + o.width / 2 > edgeLen + 0.001) return null;
    const out = toVec2(o.outward, 2);
    if (!out) return null;
    const outLen = Math.hypot(out.x, out.z);
    if (outLen < 0.5 || outLen > 1.5) return null;
    openings.push({
      type: o.type,
      edge: o.edge,
      along: o.along,
      width: o.width,
      sill: o.sill,
      height: o.height,
      outward: { x: out.x / outLen, z: out.z / outLen },
    });
  }

  return { version: 1, corners, closed: true, wallHeight: r.wallHeight, openings };
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export function saveLayout(layout: HouseLayout, storage: StorageLike | undefined = defaultStorage()): boolean {
  const clean = validateLayout(layout);
  if (!clean || !storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

export function loadLayout(storage: StorageLike | undefined = defaultStorage()): HouseLayout | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw || raw.length > MAX_JSON_CHARS) return null;
    return validateLayout(JSON.parse(raw));
  } catch {
    return null;
  }
}
