import * as THREE from 'three';
import type { HouseLayout } from './types';
import { edgeCount, edgeDir, edgeEnd, edgeLength, edgeStart } from './geometry';

export const OCCLUDER_RENDER_ORDER = -10;

/**
 * Invisible "ghost walls". They write DEPTH but no COLOR, so anything behind them
 * (zombies outside the house) is hidden while the real camera image stays visible.
 * Doors and windows are holes. The same mesh is used so bullets cannot pass through walls.
 */
export function buildOccluders(layout: HouseLayout, debugWireframe = false): THREE.Mesh {
  const positions: number[] = [];
  const indices: number[] = [];

  const addRect = (ax: number, az: number, dx: number, dz: number, u0: number, u1: number, h0: number, h1: number) => {
    const i = positions.length / 3;
    positions.push(
      ax + dx * u0, h0, az + dz * u0,
      ax + dx * u1, h0, az + dz * u1,
      ax + dx * u1, h1, az + dz * u1,
      ax + dx * u0, h1, az + dz * u0,
    );
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };

  for (let e = 0; e < edgeCount(layout); e++) {
    const a = edgeStart(layout, e);
    const d = edgeDir(layout, e);
    const len = edgeLength(layout, e);
    if (len < 0.05) continue;
    const ops = layout.openings.filter((o) => o.edge === e).sort((p, q) => p.along - q.along);

    let cursor = 0;
    for (const o of ops) {
      let x0 = Math.min(Math.max(o.along - o.width / 2, 0), len);
      const x1 = Math.min(Math.max(o.along + o.width / 2, 0), len);
      if (x0 < cursor) x0 = cursor;
      if (x1 <= x0) continue;
      if (x0 > cursor) addRect(a.x, a.z, d.x, d.z, cursor, x0, 0, layout.wallHeight);
      if (o.sill > 0.01) addRect(a.x, a.z, d.x, d.z, x0, x1, 0, o.sill);
      const top = o.sill + o.height;
      if (top < layout.wallHeight) addRect(a.x, a.z, d.x, d.z, x0, x1, top, layout.wallHeight);
      cursor = x1;
    }
    if (cursor < len) addRect(a.x, a.z, d.x, d.z, cursor, len, 0, layout.wallHeight);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  // colorWrite:false = depth only. DoubleSide = solid from inside AND outside (also for raycasts).
  const mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'occluders';
  mesh.renderOrder = OCCLUDER_RENDER_ORDER;
  mesh.frustumCulled = false;

  if (debugWireframe) {
    const wire = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ color: 0x666688, wireframe: true, side: THREE.DoubleSide }),
    );
    wire.renderOrder = OCCLUDER_RENDER_ORDER + 1;
    mesh.add(wire);
  }
  return mesh;
}
