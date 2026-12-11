export interface Vec2 {
  x: number;
  z: number;
}

export type OpeningType = 'door' | 'window';

export interface Opening {
  type: OpeningType;
  /** wall index: corners[edge] -> corners[edge + 1] */
  edge: number;
  /** meters from the start corner of that wall */
  along: number;
  width: number;
  /** height of the bottom of the opening above the floor (0 for doors) */
  sill: number;
  height: number;
  /** unit vector pointing OUT of the house */
  outward: Vec2;
}

/** All coordinates are in layout-local meters (x, z on the floor, y = up). */
export interface HouseLayout {
  version: 1;
  corners: Vec2[];
  closed: boolean;
  wallHeight: number;
  openings: Opening[];
}

export type ZombieKind = 'walker' | 'runner' | 'brute';

export const emptyLayout = (): HouseLayout => ({
  version: 1,
  corners: [],
  closed: false,
  wallHeight: 2.6,
  openings: [],
});
