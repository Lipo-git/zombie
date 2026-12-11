import { describe, expect, it } from 'vitest';
import { loadLayout, saveLayout, validateLayout, validatePolygonCorners } from '../src/game/layout';
import { squareHouse } from './helpers';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

describe('layout validation (never trust data from disk)', () => {
  it('accepts a good layout and returns a clean copy', () => {
    const dirty = { ...clone(squareHouse()), evil: '<script>alert(1)</script>' };
    const clean = validateLayout(dirty);
    expect(clean).not.toBeNull();
    expect(clean).not.toHaveProperty('evil');
  });

  it('rejects degenerate and crossing polygons', () => {
    expect(validatePolygonCorners([])).toBe(false);
    expect(validatePolygonCorners([
      { x: 0, z: 0 }, { x: 1, z: 0 }, { x: 1, z: 0 },
    ])).toBe(false);
    expect(validatePolygonCorners([
      { x: 0, z: 0 }, { x: 4, z: 0 }, { x: 0, z: 4 }, { x: 4, z: 4 },
    ])).toBe(false);
  });

  it('rejects bad shapes', () => {
    const bad = (mut: (l: any) => void) => {
      const l: any = clone(squareHouse());
      mut(l);
      return validateLayout(l);
    };
    expect(validateLayout(null)).toBeNull();
    expect(validateLayout('hello')).toBeNull();
    expect(bad((l) => (l.closed = false))).toBeNull();
    expect(bad((l) => (l.version = 2))).toBeNull();
    expect(bad((l) => (l.corners = l.corners.slice(0, 2)))).toBeNull();
    expect(bad((l) => (l.corners = Array(65).fill({ x: 0, z: 0 })))).toBeNull();
    expect(bad((l) => (l.corners[0].x = NaN))).toBeNull();
    expect(bad((l) => (l.corners[0].x = 1e9))).toBeNull();
    expect(bad((l) => (l.openings = []))).toBeNull();
    expect(bad((l) => (l.openings = Array(33).fill(l.openings[0])))).toBeNull();
    expect(bad((l) => (l.openings[0].edge = 99))).toBeNull();
    expect(bad((l) => (l.openings[0].edge = 0.5))).toBeNull();
    expect(bad((l) => (l.openings[0].width = -1))).toBeNull();
    expect(bad((l) => (l.openings[0].along = 6.1))).toBeNull();
    expect(bad((l) => (l.openings[0].type = 'portal'))).toBeNull();
    expect(bad((l) => (l.openings[0].outward = { x: 0, z: 0 }))).toBeNull();
    expect(bad((l) => (l.wallHeight = 50))).toBeNull();
  });

  it('round-trips through storage and survives corrupt storage', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    expect(saveLayout(squareHouse(), storage)).toBe(true);
    expect(loadLayout(storage)).toEqual(validateLayout(squareHouse()));

    store.set('zombie-siege:layout:v1', '{not json');
    expect(loadLayout(storage)).toBeNull();
    store.set('zombie-siege:layout:v1', 'x'.repeat(60_000));
    expect(loadLayout(storage)).toBeNull();
    expect(loadLayout(undefined)).toBeNull();
  });
});
