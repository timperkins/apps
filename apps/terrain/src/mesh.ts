import type { HeightGrid } from './elevation';
import { LAND, OCEAN } from './water';

/** Height of the step from sea up to land, in mm, so coastlines print as a crisp edge. */
export const COAST_STEP_MM = 0.6;

export interface ModelOptions {
  /** Length of the longer side, in mm. */
  sizeMm: number;
  /** Solid base below the lowest point, in mm. */
  baseMm: number;
  /** Vertical exaggeration (1 = true scale). */
  exaggeration: number;
}

export interface Band {
  color: string;
  /** Upper altitude of the band in meters. The last band has no upper limit. */
  upTo: number;
}

/** A closed, outward-facing triangle mesh in mm. */
export interface Solid {
  positions: Float32Array; // xyz per vertex
  triangles: Uint32Array; // 3 vertex indices per triangle
  /** Number of leading triangles that form the top surface (the rest are walls and bottom). */
  topCount: number;
  /** Converts an altitude in meters to model Z in mm. */
  zOf: (meters: number) => number;
  widthMm: number;
  heightMm: number;
}

/**
 * Builds the solid. With a water mask (see water.ts), ocean vertices are flattened to the base and
 * land is kept at least COAST_STEP_MM above it, so the coastline follows the OSM outline.
 */
export function buildSolid(grid: HeightGrid, opt: ModelOptions, water?: Uint8Array): Solid {
  const { cols, rows, heights, widthM, heightM, min } = grid;
  const mmPerM = opt.sizeMm / Math.max(widthM, heightM);
  const hasOcean = !!water?.includes(OCEAN);
  const landFloor = opt.baseMm + (hasOcean ? COAST_STEP_MM : 0);
  const zOf = (m: number) => Math.max(landFloor, opt.baseMm + (m - min) * mmPerM * opt.exaggeration);
  const vertexZ = (v: number) => (water?.[v] === OCEAN ? opt.baseMm : zOf(heights[v]));
  const dx = (widthM * mmPerM) / (cols - 1);
  const dy = (heightM * mmPerM) / (rows - 1);

  // Perimeter of the grid, counter-clockwise seen from above (x east, y north).
  const perim: number[] = [];
  for (let i = 0; i < cols; i++) perim.push((rows - 1) * cols + i); // south, west to east
  for (let j = rows - 2; j >= 0; j--) perim.push(j * cols + cols - 1); // east, south to north
  for (let i = cols - 2; i >= 0; i--) perim.push(i); // north, east to west
  for (let j = 1; j < rows - 1; j++) perim.push(j * cols); // west, north to south

  const topN = cols * rows;
  const vertCount = topN + perim.length + 1;
  const positions = new Float32Array(vertCount * 3);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const v = j * cols + i;
      positions[v * 3] = i * dx;
      positions[v * 3 + 1] = (rows - 1 - j) * dy;
      positions[v * 3 + 2] = vertexZ(v);
    }
  }
  perim.forEach((t, k) => {
    const v = topN + k;
    positions[v * 3] = positions[t * 3];
    positions[v * 3 + 1] = positions[t * 3 + 1];
    positions[v * 3 + 2] = 0;
  });
  const center = vertCount - 1;
  positions[center * 3] = ((cols - 1) * dx) / 2;
  positions[center * 3 + 1] = ((rows - 1) * dy) / 2;
  positions[center * 3 + 2] = 0;

  const triCount = (cols - 1) * (rows - 1) * 2 + perim.length * 3;
  const triangles = new Uint32Array(triCount * 3);
  let t = 0;
  const tri = (a: number, b: number, c: number) => {
    triangles[t++] = a;
    triangles[t++] = b;
    triangles[t++] = c;
  };
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const nw = j * cols + i;
      const ne = nw + 1;
      const sw = nw + cols;
      const se = sw + 1;
      tri(sw, se, ne);
      tri(sw, ne, nw);
    }
  }
  const topCount = t / 3;
  const n = perim.length;
  for (let k = 0; k < n; k++) {
    const k1 = (k + 1) % n;
    const a = perim[k];
    const b = perim[k1];
    const ab = topN + k;
    const bb = topN + k1;
    tri(a, ab, bb); // wall
    tri(a, bb, b);
    tri(center, bb, ab); // bottom, facing down
  }
  return { positions, triangles, topCount, zOf, widthMm: (cols - 1) * dx, heightMm: (rows - 1) * dy };
}

/** A spot on the model to mark in its own color (index bands.length), in model mm. */
export interface Marker {
  x: number;
  y: number;
  radius: number;
}

/** Model position (mm) of a point given in web mercator world coordinates, or null if outside the area. */
export function projectToModel(grid: HeightGrid, solid: Solid, world: [number, number]): [number, number] | null {
  const { xs, ys } = grid;
  const u = (world[0] - xs[0]) / (xs[xs.length - 1] - xs[0]);
  const v = (world[1] - ys[0]) / (ys[ys.length - 1] - ys[0]);
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  return [u * solid.widthMm, (1 - v) * solid.heightMm];
}

/**
 * Color index per triangle; walls and bottom get -1.
 * - With water in the mask, band 0 is water: triangles with 2+ water vertices. Land starts at band 1.
 * - Otherwise top triangles go by their mean altitude.
 * - Triangles within the marker's radius get index bands.length.
 */
export function triangleBands(solid: Solid, grid: HeightGrid, bands: Band[], water?: Uint8Array, marker?: Marker): Int8Array {
  const out = new Int8Array(solid.triangles.length / 3).fill(-1);
  const { heights } = grid;
  const t = solid.triangles;
  const p = solid.positions;
  const waterMode = hasWater(water);
  for (let f = 0; f < solid.topCount; f++) {
    const a = t[f * 3];
    const b = t[f * 3 + 1];
    const c = t[f * 3 + 2];
    if (marker) {
      const cx = (p[a * 3] + p[b * 3] + p[c * 3]) / 3 - marker.x;
      const cy = (p[a * 3 + 1] + p[b * 3 + 1] + p[c * 3 + 1]) / 3 - marker.y;
      if (cx * cx + cy * cy <= marker.radius * marker.radius) {
        out[f] = bands.length;
        continue;
      }
    }
    if (waterMode && (water![a] !== LAND ? 1 : 0) + (water![b] !== LAND ? 1 : 0) + (water![c] !== LAND ? 1 : 0) >= 2) {
      out[f] = 0;
      continue;
    }
    const h = (heights[a] + heights[b] + heights[c]) / 3;
    let band = bands.length - 1;
    for (let k = waterMode ? 1 : 0; k < bands.length - 1; k++) {
      if (h <= bands[k].upTo) {
        band = k;
        break;
      }
    }
    out[f] = band;
  }
  return out;
}

/** Color index per grid vertex, by the same rules as triangleBands (used by the printed preview). */
export function vertexBands(solid: Solid, grid: HeightGrid, bands: Band[], water?: Uint8Array, marker?: Marker): Int8Array {
  const n = grid.cols * grid.rows;
  const out = new Int8Array(n);
  const p = solid.positions;
  const waterMode = hasWater(water);
  for (let v = 0; v < n; v++) {
    if (marker) {
      const dx = p[v * 3] - marker.x;
      const dy = p[v * 3 + 1] - marker.y;
      if (dx * dx + dy * dy <= marker.radius * marker.radius) {
        out[v] = bands.length;
        continue;
      }
    }
    if (waterMode && water![v] !== LAND) continue; // 0 = water
    const h = grid.heights[v];
    let band = bands.length - 1;
    for (let k = waterMode ? 1 : 0; k < bands.length - 1; k++) {
      if (h <= bands[k].upTo) {
        band = k;
        break;
      }
    }
    out[v] = band;
  }
  return out;
}

export function hasWater(water?: Uint8Array): boolean {
  return !!water && water.some((w) => w !== LAND);
}

/** Four default bands: water/sea (if any), lowland, rock, snow. */
export function defaultBands(grid: HeightGrid, water?: Uint8Array): Band[] {
  const { min, max } = grid;
  const range = max - min;
  const hasSea = hasWater(water) || min <= 1;
  const first = hasSea ? 1 : min + range * 0.25;
  const rest = max - first;
  return [
    { color: hasSea ? '#2f6fd6' : '#3d7a34', upTo: Math.round(first) },
    { color: hasSea ? '#4f9a3c' : '#9bb35a', upTo: Math.round(first + rest * (hasSea ? 0.4 : 0.35)) },
    { color: '#8a7a68', upTo: Math.round(first + rest * (hasSea ? 0.75 : 0.7)) },
    { color: '#ffffff', upTo: Math.round(max) },
  ];
}
