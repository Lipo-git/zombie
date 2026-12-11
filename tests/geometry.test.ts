import { describe, expect, it } from 'vitest';
import { pathCrossesWalls, pointInPolygon, segmentsIntersect, snapToWall } from '../src/game/geometry';
import { squareHouse } from './helpers';

describe('geometry', () => {
  const house = squareHouse();

  it('knows inside from outside', () => {
    expect(pointInPolygon({ x: 3, z: 3 }, house.corners)).toBe(true);
    expect(pointInPolygon({ x: 3, z: -1 }, house.corners)).toBe(false);
    expect(pointInPolygon({ x: 7, z: 3 }, house.corners)).toBe(false);
  });

  it('segments intersect only when they really cross', () => {
    expect(segmentsIntersect({ x: 0, z: 0 }, { x: 2, z: 2 }, { x: 0, z: 2 }, { x: 2, z: 0 })).toBe(true);
    expect(segmentsIntersect({ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 0, z: 1 }, { x: 1, z: 1 })).toBe(false);
  });

  it('snaps to the nearest wall and points OUTWARD on every wall', () => {
    const cases = [
      { p: { x: 3, z: 0.4 }, out: { x: 0, z: -1 } }, // south wall
      { p: { x: 5.6, z: 3 }, out: { x: 1, z: 0 } }, // east wall
      { p: { x: 3, z: 5.7 }, out: { x: 0, z: 1 } }, // north wall
      { p: { x: 0.3, z: 3 }, out: { x: -1, z: 0 } }, // west wall
    ];
    for (const c of cases) {
      const s = snapToWall(house, c.p);
      expect(s).not.toBeNull();
      expect(s!.outward.x).toBeCloseTo(c.out.x);
      expect(s!.outward.z).toBeCloseTo(c.out.z);
    }
  });

  it('detects a path that cuts through a wall', () => {
    // from the far side of the house straight to the south door: crosses the north wall
    expect(pathCrossesWalls(house, { x: 3, z: 9 }, { x: 3, z: 0 }, 0)).toBe(true);
    // from directly outside the south door: clear
    expect(pathCrossesWalls(house, { x: 3, z: -5 }, { x: 3, z: 0 }, 0)).toBe(false);
  });
});
