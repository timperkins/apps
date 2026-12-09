// Water outlines from OpenStreetMap via OpenFreeMap vector tiles (OpenMapTiles schema, free, no key).
// https://openfreemap.org — attribution: © OpenMapTiles, data from OpenStreetMap.
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import type { HeightGrid } from './elevation';

const TILEJSON = 'https://tiles.openfreemap.org/planet';
const MAX_ZOOM = 14;

export const LAND = 0;
export const INLAND_WATER = 1;
export const OCEAN = 2;

/** A polygon (outer ring plus holes) in world coordinates (0..1 in web mercator), with its class. */
export interface WaterPolygon {
  rings: [number, number][][];
  kind: typeof INLAND_WATER | typeof OCEAN;
}

/**
 * Even-odd scanline fill of polygons onto the grid's vertices. Grid column i sits at world x xs[i],
 * row j at world y ys[j]. Returns one byte per vertex: LAND, INLAND_WATER or OCEAN (ocean wins).
 */
export function rasterize(polys: WaterPolygon[], xs: Float64Array, ys: Float64Array): Uint8Array {
  const cols = xs.length;
  const mask = new Uint8Array(cols * ys.length);
  const x0 = xs[0];
  const dx = cols > 1 ? (xs[cols - 1] - x0) / (cols - 1) : 1;
  for (const poly of polys) {
    for (let j = 0; j < ys.length; j++) {
      const y = ys[j];
      const hits: number[] = [];
      for (const ring of poly.rings) {
        for (let k = 0, n = ring.length; k < n; k++) {
          const [ax, ay] = ring[k];
          const [bx, by] = ring[(k + 1) % n];
          if (ay <= y !== by <= y) hits.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
        }
      }
      if (hits.length < 2) continue;
      hits.sort((a, b) => a - b);
      for (let h = 0; h + 1 < hits.length; h += 2) {
        const from = Math.max(0, Math.ceil((hits[h] - x0) / dx - 1e-9));
        const to = Math.min(cols - 1, Math.floor((hits[h + 1] - x0) / dx + 1e-9));
        for (let i = from; i <= to; i++) {
          const v = j * cols + i;
          if (mask[v] < poly.kind) mask[v] = poly.kind;
        }
      }
    }
  }
  return mask;
}

let tileUrl: Promise<string> | undefined;
async function getTileUrl(): Promise<string> {
  tileUrl ??= fetch(TILEJSON)
    .then((r) => r.json() as Promise<{ tiles: string[] }>)
    .then((j) => j.tiles[0]);
  return tileUrl;
}

async function loadWaterTile(url: string, z: number, x: number, y: number): Promise<WaterPolygon[]> {
  const res = await fetch(url.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)));
  if (!res.ok) throw new Error(`Water tile ${z}/${x}/${y}: HTTP ${res.status}`);
  return parseWaterTile(new Uint8Array(await res.arrayBuffer()), z, x, y);
}

/** Water polygons of one OpenMapTiles vector tile, in world coordinates. */
export function parseWaterTile(data: Uint8Array, z: number, x: number, y: number): WaterPolygon[] {
  const layer = new VectorTile(new PbfReader(data)).layers.water;
  const out: WaterPolygon[] = [];
  if (!layer) return out;
  const n = 2 ** z;
  for (let f = 0; f < layer.length; f++) {
    const feat = layer.feature(f);
    const cls = String(feat.properties.class ?? '');
    if (feat.type !== 3 || cls === 'swimming_pool' || feat.properties.intermittent === 1) continue;
    const s = 1 / (feat.extent * n);
    const rings = feat.loadGeometry().map((ring) => ring.map((p) => [(x * feat.extent + p.x) * s, (y * feat.extent + p.y) * s] as [number, number]));
    out.push({ rings, kind: cls === 'ocean' ? OCEAN : INLAND_WATER });
  }
  return out;
}

export interface WaterData {
  /** Per vertex: LAND, INLAND_WATER or OCEAN (whatever covers most of the vertex's cell). */
  mask: Uint8Array;
  /** Per vertex: fraction (0..1) of its cell that is ocean, for drawing the coast between vertices. */
  oceanCover: Float32Array;
}

/** Supersampling per axis: each vertex's cell is sampled S x S times. */
const S = 3;

/** Turns an S-times supersampled mask (cols*S x rows*S) into per-vertex classes and ocean cover. */
export function downsample(fine: Uint8Array, cols: number, rows: number): WaterData {
  const mask = new Uint8Array(cols * rows);
  const oceanCover = new Float32Array(cols * rows);
  const fineCols = cols * S;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      let ocean = 0;
      let inland = 0;
      for (let b = 0; b < S; b++) {
        for (let a = 0; a < S; a++) {
          const k = fine[(j * S + b) * fineCols + i * S + a];
          if (k === OCEAN) ocean++;
          else if (k === INLAND_WATER) inland++;
        }
      }
      const v = j * cols + i;
      oceanCover[v] = ocean / (S * S);
      if (ocean + inland > (S * S) / 2) mask[v] = ocean >= inland ? OCEAN : INLAND_WATER;
    }
  }
  return { mask, oceanCover };
}

/** Fetches water polygons over the grid's area and returns per-vertex water data. */
export async function fetchWaterMask(grid: HeightGrid): Promise<WaterData> {
  const cols0 = grid.cols;
  const rows0 = grid.rows;
  // Sample points spread over each vertex's cell.
  const sub = (arr: Float64Array) => {
    const step = (arr[arr.length - 1] - arr[0]) / (arr.length - 1);
    const out = new Float64Array(arr.length * S);
    for (let k = 0; k < arr.length; k++) for (let s = 0; s < S; s++) out[k * S + s] = arr[k] + ((s + 0.5) / S - 0.5) * step;
    return out;
  };
  const xs = sub(grid.xs);
  const ys = sub(grid.ys);
  const wx0 = xs[0];
  const wx1 = xs[xs.length - 1];
  const wy0 = ys[0];
  const wy1 = ys[ys.length - 1];
  let z = MAX_ZOOM;
  while (z > 8 && (Math.floor(wx1 * 2 ** z) - Math.floor(wx0 * 2 ** z) + 1) * (Math.floor(wy1 * 2 ** z) - Math.floor(wy0 * 2 ** z) + 1) > 16) z--;
  const n = 2 ** z;
  const url = await getTileUrl();
  const jobs: Promise<{ x: number; y: number; polys: WaterPolygon[] }>[] = [];
  for (let ty = Math.floor(wy0 * n); ty <= Math.floor(wy1 * n); ty++) {
    for (let tx = Math.floor(wx0 * n); tx <= Math.floor(wx1 * n); tx++) {
      jobs.push(loadWaterTile(url, z, tx, ty).then((polys) => ({ x: tx, y: ty, polys })));
    }
  }
  const mask = new Uint8Array(xs.length * ys.length);
  for (const { x, y, polys } of await Promise.all(jobs)) {
    // Fill each tile only over the vertices inside it: tile polygons are clipped to the tile (plus a buffer).
    const cols: number[] = [];
    const rows: number[] = [];
    xs.forEach((v, i) => Math.floor(v * n) === x && cols.push(i));
    ys.forEach((v, j) => Math.floor(v * n) === y && rows.push(j));
    if (!cols.length || !rows.length) continue;
    const part = rasterize(polys, xs.slice(cols[0], cols[cols.length - 1] + 1), ys.slice(rows[0], rows[rows.length - 1] + 1));
    const w = cols.length;
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < w; c++) {
        const v = rows[r] * xs.length + cols[c];
        mask[v] = Math.max(mask[v], part[r * w + c]);
      }
    }
  }
  return downsample(mask, cols0, rows0);
}
