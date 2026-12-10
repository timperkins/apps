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
  /** Print layer height in mm; the coast step is snapped to whole layers when given. */
  layerMm?: number;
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
  /** Converts a model Z in mm back to an altitude in meters (inverse of zOf above the land floor). */
  mOf: (zMm: number) => number;
  /** Lowest Z of land, in mm. */
  landFloorMm: number;
  /** Z of the sea (the base), in mm. */
  seaMm: number;
  /** Land height (mm) of every top-surface vertex, ignoring ocean flattening. */
  landZ: Float32Array;
  widthMm: number;
  heightMm: number;
}

/**
 * Builds the solid. With a water mask (see water.ts), ocean vertices are flattened to the base and
 * land is kept at least COAST_STEP_MM above it, so the coastline follows the OSM outline.
 */
/** Vertex indices around the grid's edge, counter-clockwise seen from above (x east, y north). */
export function perimeter(cols: number, rows: number): number[] {
  const perim: number[] = [];
  for (let i = 0; i < cols; i++) perim.push((rows - 1) * cols + i); // south, west to east
  for (let j = rows - 2; j >= 0; j--) perim.push(j * cols + cols - 1); // east, south to north
  for (let i = cols - 2; i >= 0; i--) perim.push(i); // north, east to west
  for (let j = 1; j < rows - 1; j++) perim.push(j * cols); // west, north to south
  return perim;
}

export function buildSolid(grid: HeightGrid, opt: ModelOptions, water?: Uint8Array, taper?: Float32Array): Solid {
  const { cols, rows, heights, widthM, heightM, min } = grid;
  const mmPerM = opt.sizeMm / Math.max(widthM, heightM);
  const hasOcean = !!water?.includes(OCEAN);
  // Snap the land floor to a layer top so the coast step never sits on a rounding boundary.
  const lh = opt.layerMm;
  const landFloor = !hasOcean ? opt.baseMm : lh ? (Math.round(opt.baseMm / lh) + Math.max(1, Math.round(COAST_STEP_MM / lh))) * lh : opt.baseMm + COAST_STEP_MM;
  const zOf = (m: number) => Math.max(landFloor, opt.baseMm + (m - min) * mmPerM * opt.exaggeration);
  // Ocean is one flat level at the base; land keeps its own height (landZ, also used by the preview).
  const landZ = new Float32Array(cols * rows);
  // Taper (0..1 per vertex): near the shore, land slopes down toward the sea instead of a sheer cliff.
  for (let v = 0; v < landZ.length; v++) landZ[v] = zOf(heights[v]) + (opt.baseMm - zOf(heights[v])) * (taper?.[v] ?? 0);
  const vertexZ = (v: number) => (water?.[v] === OCEAN ? opt.baseMm : landZ[v]);
  const dx = (widthM * mmPerM) / (cols - 1);
  const dy = (heightM * mmPerM) / (rows - 1);

  const perim = perimeter(cols, rows);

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
  const mOf = (z: number) => min + (z - opt.baseMm) / (mmPerM * opt.exaggeration);
  return { positions, triangles, topCount, zOf, mOf, landFloorMm: landFloor, seaMm: opt.baseMm, landZ, widthMm: (cols - 1) * dx, heightMm: (rows - 1) * dy };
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

/**
 * Gaussian blur (sigma in grid cells, edges clamped) of a per-vertex field. Used by the smoothing slider
 * on heights and on the shoreline, so contour outlines lose the DEM's pixel noise.
 */
export function blur(field: Float32Array, cols: number, rows: number, sigma: number): Float32Array {
  if (sigma <= 0) return field.slice();
  const r = Math.ceil(sigma * 2.5);
  const kernel = Array.from({ length: 2 * r + 1 }, (_, k) => Math.exp(-((k - r) ** 2) / (2 * sigma * sigma)));
  const sum = kernel.reduce((a, b) => a + b, 0);
  for (let k = 0; k < kernel.length; k++) kernel[k] /= sum;
  const tmp = new Float32Array(field.length);
  const out = new Float32Array(field.length);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += kernel[k + r] * field[j * cols + Math.min(cols - 1, Math.max(0, i + k))];
      tmp[j * cols + i] = acc;
    }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += kernel[k + r] * tmp[Math.min(rows - 1, Math.max(0, j + k)) * cols + i];
      out[j * cols + i] = acc;
    }
  return out;
}

/**
 * Taper weight per vertex (1 at the sea, falling to 0 over widthCells inland), from a chamfer distance
 * transform seeded by sea vertices. Land then slopes down to the shoreline in single-layer steps.
 */
export function shoreTaper(isSea: (v: number) => boolean, cols: number, rows: number, widthCells: number): Float32Array {
  const n = cols * rows;
  const d = new Float32Array(n).fill(Infinity);
  for (let v = 0; v < n; v++) if (isSea(v)) d[v] = 0;
  const D = Math.SQRT2;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const v = j * cols + i;
      if (i > 0) d[v] = Math.min(d[v], d[v - 1] + 1);
      if (j > 0) {
        d[v] = Math.min(d[v], d[v - cols] + 1);
        if (i > 0) d[v] = Math.min(d[v], d[v - cols - 1] + D);
        if (i < cols - 1) d[v] = Math.min(d[v], d[v - cols + 1] + D);
      }
    }
  for (let j = rows - 1; j >= 0; j--)
    for (let i = cols - 1; i >= 0; i--) {
      const v = j * cols + i;
      if (i < cols - 1) d[v] = Math.min(d[v], d[v + 1] + 1);
      if (j < rows - 1) {
        d[v] = Math.min(d[v], d[v + cols] + 1);
        if (i < cols - 1) d[v] = Math.min(d[v], d[v + cols + 1] + D);
        if (i > 0) d[v] = Math.min(d[v], d[v + cols - 1] + D);
      }
    }
  return d.map((x) => Math.max(0, 1 - x / widthCells));
}

/**
 * Drops water areas smaller than minCells grid vertices (4-connected), turning them into land:
 * tiny ponds and stray pixels would otherwise print as specks of blue.
 */
export function filterSmallWater(water: Uint8Array, cols: number, rows: number, minCells: number): Uint8Array {
  const out = water.slice();
  if (minCells <= 1) return out;
  const seen = new Uint8Array(water.length);
  const stack: number[] = [];
  const comp: number[] = [];
  for (let s = 0; s < water.length; s++) {
    if (seen[s] || water[s] === LAND) continue;
    comp.length = 0;
    stack.push(s);
    seen[s] = 1;
    while (stack.length) {
      const v = stack.pop()!;
      comp.push(v);
      const i = v % cols;
      const j = (v - i) / cols;
      const next = [i > 0 ? v - 1 : -1, i < cols - 1 ? v + 1 : -1, j > 0 ? v - cols : -1, j < rows - 1 ? v + cols : -1];
      for (const n of next) {
        if (n >= 0 && !seen[n] && water[n] !== LAND) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    if (comp.length < minCells) for (const v of comp) out[v] = LAND;
  }
  return out;
}

export function hasWater(water?: Uint8Array): boolean {
  return !!water && water.some((w) => w !== LAND);
}

/** Four default bands: water/sea (if any), lowland, rock, snow. */
/** Areas whose highest point is below this get the lowland scheme (water, beach, land). */
export const MOUNTAIN_M = 400;

/**
 * Default color bands.
 * - Lowland with water: water, tan beach (land that prints in the first land layer, up to beachUpTo m), green.
 * - Otherwise four bands: water/sea (if any), lowland, rock, snow.
 */
export function defaultBands(grid: HeightGrid, water?: Uint8Array, beachUpTo?: number): Band[] {
  const { min, max } = grid;
  const range = max - min;
  const hasSea = hasWater(water) || min <= 1;
  if (hasSea && max < MOUNTAIN_M) {
    return [
      { color: '#2f6fd6', upTo: 1 },
      { color: '#e3c88f', upTo: Math.round(Math.max(2, beachUpTo ?? 3)) },
      { color: '#4f9a3c', upTo: Math.round(max) },
    ];
  }
  const first = hasSea ? 1 : min + range * 0.25;
  const rest = max - first;
  return [
    { color: hasSea ? '#2f6fd6' : '#3d7a34', upTo: Math.round(first) },
    { color: hasSea ? '#4f9a3c' : '#9bb35a', upTo: Math.round(first + rest * (hasSea ? 0.4 : 0.35)) },
    { color: '#8a7a68', upTo: Math.round(first + rest * (hasSea ? 0.75 : 0.7)) },
    { color: '#ffffff', upTo: Math.round(max) },
  ];
}
