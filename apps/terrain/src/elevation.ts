// Elevation from AWS Terrain Tiles (Terrarium PNG encoding), free and keyless, CORS-enabled.
// https://registry.opendata.aws/terrain-tiles
export const TERRARIUM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const TILE = 256;
const MAX_ZOOM = 15;

export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface HeightGrid {
  cols: number;
  rows: number;
  /** Row-major, row 0 is the north edge. Meters above sea level. */
  heights: Float32Array;
  widthM: number;
  heightM: number;
  min: number;
  max: number;
  /** Web mercator world coordinates (0..1) of each column and row of the grid. */
  xs: Float64Array;
  ys: Float64Array;
}

/** Terrarium: elevation = R*256 + G + B/256 - 32768 (meters). */
export function decodeTerrarium(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

/** Web mercator world coordinates (0..1) of a point. */
export function toWorld(lat: number, lon: number): [number, number] {
  return [lonToPx(lon, 0) / TILE, latToPx(lat, 0) / TILE];
}

export function lonToPx(lon: number, z: number): number {
  return ((lon + 180) / 360) * TILE * 2 ** z;
}

export function latToPx(lat: number, z: number): number {
  const s = Math.sin((lat * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TILE * 2 ** z;
}

/** Ground size of the box in meters (equirectangular approximation, fine for small areas). */
export function boundsSizeM(b: Bounds): { widthM: number; heightM: number } {
  const midLat = ((b.north + b.south) / 2) * (Math.PI / 180);
  return {
    widthM: (b.east - b.west) * 111_320 * Math.cos(midLat),
    heightM: (b.north - b.south) * 110_540,
  };
}

/** Highest zoom whose tile count stays under maxTiles, stopping once the box has enough pixels. */
export function pickZoom(b: Bounds, wantPx: number, maxTiles = 30): number {
  for (let z = MAX_ZOOM; z > 0; z--) {
    const x0 = Math.floor(lonToPx(b.west, z) / TILE);
    const x1 = Math.floor(lonToPx(b.east, z) / TILE);
    const y0 = Math.floor(latToPx(b.north, z) / TILE);
    const y1 = Math.floor(latToPx(b.south, z) / TILE);
    const tiles = (x1 - x0 + 1) * (y1 - y0 + 1);
    const spanPx = Math.max(lonToPx(b.east, z) - lonToPx(b.west, z), latToPx(b.south, z) - latToPx(b.north, z));
    if (tiles <= maxTiles && spanPx <= wantPx * 2) return z;
    if (tiles <= maxTiles && z === MAX_ZOOM) return z;
  }
  return 1;
}

async function loadTile(z: number, x: number, y: number): Promise<ImageData> {
  const n = 2 ** z;
  const wx = ((x % n) + n) % n;
  const url = TERRARIUM_URL.replace('{z}', String(z)).replace('{x}', String(wx)).replace('{y}', String(y));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Tile ${z}/${wx}/${y}: HTTP ${res.status}`);
  const bmp = await createImageBitmap(await res.blob());
  const canvas = new OffscreenCanvas(TILE, TILE);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bmp, 0, 0);
  return ctx.getImageData(0, 0, TILE, TILE);
}

/** Fetches tiles covering the box and resamples them to a grid whose longer side has `res` samples. */
export async function fetchHeightGrid(b: Bounds, res: number): Promise<HeightGrid> {
  const { widthM, heightM } = boundsSizeM(b);
  const cols = widthM >= heightM ? res : Math.max(2, Math.round((res * widthM) / heightM));
  const rows = heightM > widthM ? res : Math.max(2, Math.round((res * heightM) / widthM));
  const z = pickZoom(b, res);

  const px0 = lonToPx(b.west, z);
  const px1 = lonToPx(b.east, z);
  const py0 = latToPx(b.north, z);
  const py1 = latToPx(b.south, z);
  const tx0 = Math.floor(px0 / TILE);
  const tx1 = Math.floor(px1 / TILE);
  const ty0 = Math.floor(py0 / TILE);
  const ty1 = Math.floor(py1 / TILE);
  const tw = tx1 - tx0 + 1;
  const th = ty1 - ty0 + 1;

  const mosaicW = tw * TILE;
  const mosaic = new Float32Array(mosaicW * th * TILE);
  const jobs: Promise<void>[] = [];
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      jobs.push(
        loadTile(z, tx, ty).then((img) => {
          const ox = (tx - tx0) * TILE;
          const oy = (ty - ty0) * TILE;
          for (let y = 0; y < TILE; y++) {
            for (let x = 0; x < TILE; x++) {
              const i = (y * TILE + x) * 4;
              mosaic[(oy + y) * mosaicW + ox + x] = decodeTerrarium(img.data[i], img.data[i + 1], img.data[i + 2]);
            }
          }
        }),
      );
    }
  }
  await Promise.all(jobs);

  const sample = (x: number, y: number): number => {
    const fx = Math.min(Math.max(x, 0), mosaicW - 1.001);
    const fy = Math.min(Math.max(y, 0), th * TILE - 1.001);
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const dx = fx - ix;
    const dy = fy - iy;
    const a = mosaic[iy * mosaicW + ix];
    const c = mosaic[iy * mosaicW + ix + 1];
    const d = mosaic[(iy + 1) * mosaicW + ix];
    const e = mosaic[(iy + 1) * mosaicW + ix + 1];
    return a * (1 - dx) * (1 - dy) + c * dx * (1 - dy) + d * (1 - dx) * dy + e * dx * dy;
  };

  const world = TILE * 2 ** z;
  const xs = new Float64Array(cols);
  const ys = new Float64Array(rows);
  for (let i = 0; i < cols; i++) xs[i] = (px0 + ((px1 - px0) * i) / (cols - 1)) / world;
  for (let j = 0; j < rows; j++) ys[j] = (py0 + ((py1 - py0) * j) / (rows - 1)) / world;

  // Terrarium includes sea-floor depths and the odd bad pixel (thousands of meters below sea level),
  // which would make the model's base huge. Everything below sea level is shown at sea level.
  const heights = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      heights[j * cols + i] = Math.max(0, sample(xs[i] * world - tx0 * TILE, ys[j] * world - ty0 * TILE));
    }
  }
  return { cols, rows, heights, widthM, heightM, xs, ys, ...range(heights) };
}

export function range(heights: Float32Array): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (const h of heights) {
    if (h < min) min = h;
    if (h > max) max = h;
  }
  return { min, max };
}
