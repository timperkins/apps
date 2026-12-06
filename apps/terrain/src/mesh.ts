import type { HeightGrid } from './elevation';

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
}

export function buildSolid(grid: HeightGrid, opt: ModelOptions): Solid {
  const { cols, rows, heights, widthM, heightM, min } = grid;
  const mmPerM = opt.sizeMm / Math.max(widthM, heightM);
  const zOf = (m: number) => opt.baseMm + (m - min) * mmPerM * opt.exaggeration;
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
      positions[v * 3 + 2] = zOf(heights[v]);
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
  return { positions, triangles, topCount, zOf };
}

/** Band index (0-based) per triangle: top triangles by their mean altitude, walls and bottom get -1. */
export function triangleBands(solid: Solid, grid: HeightGrid, bands: Band[]): Int8Array {
  const out = new Int8Array(solid.triangles.length / 3).fill(-1);
  const { heights } = grid;
  for (let f = 0; f < solid.topCount; f++) {
    const h = (heights[solid.triangles[f * 3]] + heights[solid.triangles[f * 3 + 1]] + heights[solid.triangles[f * 3 + 2]]) / 3;
    let b = bands.length - 1;
    for (let k = 0; k < bands.length - 1; k++) {
      if (h <= bands[k].upTo) {
        b = k;
        break;
      }
    }
    out[f] = b;
  }
  return out;
}

/** Four default bands: sea (if any), lowland, rock, snow. */
export function defaultBands(grid: HeightGrid): Band[] {
  const { min, max } = grid;
  const range = max - min;
  const hasSea = min <= 1;
  const first = hasSea ? 1 : min + range * 0.25;
  const rest = max - first;
  return [
    { color: hasSea ? '#2f6fd6' : '#3d7a34', upTo: Math.round(first) },
    { color: hasSea ? '#4f9a3c' : '#9bb35a', upTo: Math.round(first + rest * (hasSea ? 0.4 : 0.35)) },
    { color: '#8a7a68', upTo: Math.round(first + rest * (hasSea ? 0.75 : 0.7)) },
    { color: '#ffffff', upTo: Math.round(max) },
  ];
}
