import { perimeter, type Solid } from './mesh';

export interface PreviewMesh {
  positions: Float32Array; // non-indexed triangles, xyz per vertex
  colorIndex: Int8Array; // palette index per vertex
  wall: Float32Array; // 1 for vertical faces (where layer lines show), 0 otherwise
}

/** Palette index for a piece of surface triangle f at (x, y) whose layer top is at zMm; sea marks sea pieces. */
export type ColorAt = (f: number, x: number, y: number, zMm: number, sea: boolean) => number;

/** A point: x, y (mm), q = land height in layers, l = "landness" (shoreline where l = 0.5). */
type P = [number, number, number, number];
const Q = 2;
const L = 3;

/** Keeps the part of a convex polygon where p[c] >= t (above) or < t (!above); values are linear. */
function clip(poly: P[], c: number, t: number, above: boolean): P[] {
  const out: P[] = [];
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k];
    const b = poly[(k + 1) % poly.length];
    const ina = above ? a[c] >= t : a[c] < t;
    const inb = above ? b[c] >= t : b[c] < t;
    if (ina) out.push(a);
    if (ina !== inb) {
      const u = (t - a[c]) / (b[c] - a[c]);
      out.push(a.map((v, i) => (i === c ? t : v + u * (b[i] - v))) as P);
    }
  }
  return out;
}

class Builder {
  pos: number[] = [];
  ci: number[] = [];
  wall: number[] = [];
  tri(a: number[], b: number[], c: number[], color: number, isWall: number) {
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let k = 0; k < 3; k++) {
      this.ci.push(color);
      this.wall.push(isWall);
    }
  }
  quad(a: number[], b: number[], c: number[], d: number[], color: number, isWall: number) {
    this.tri(a, b, c, color, isWall);
    this.tri(a, c, d, color, isWall);
  }
  fan(poly: P[], z: number, color: number) {
    for (let k = 1; k + 1 < poly.length; k++) this.tri([poly[0][0], poly[0][1], z], [poly[k][0], poly[k][1], z], [poly[k + 1][0], poly[k + 1][1], z], color, 0);
  }
}

const centroid = (poly: P[]): [number, number] => [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];

/** Optional shoreline: per-vertex landness (0 = sea, 1 = land); the coast runs where it crosses 0.5. */
export interface Coast {
  land: Float32Array;
}

/**
 * The model as it will come off the printer. A slicer prints layer m wherever the surface reaches its
 * mid-height, so the printed top is the land surface rounded to whole layers. Each surface triangle is
 * first split at the shoreline (sea becomes one flat layer), then cut along the half-layer contour lines
 * (straight within a triangle, so outlines follow the terrain smoothly): pieces become flat layer tops,
 * each contour a one-layer wall, and the shoreline a wall from the sea up to the land.
 * Pieces are colored by colorAt; outer walls and the bottom are unpainted, so they use color 0
 * (filament 1), as in the exported 3MF.
 */
export function buildPrintedPreview(solid: Solid, cols: number, rows: number, colorAt: ColorAt, layerMm: number, coast?: Coast): PreviewMesh {
  const { positions: p, triangles: t, landZ } = solid;
  const out = new Builder();
  const layerOf = (q: number) => Math.max(1, Math.round(q));
  const seaLayer = layerOf(solid.seaMm / layerMm);
  const seaZ = seaLayer * layerMm;
  const vertex = (v: number): P => [p[v * 3], p[v * 3 + 1], landZ[v] / layerMm, coast ? coast.land[v] : 1];

  /** Vertical wall along a → b (outward normal on the right of a → b) from z0 up to the rounded land height. */
  const stepWall = (a: P, b: P, z0: number, color: (x: number, y: number, z: number) => number) => {
    const cuts = [0, 1];
    const lo = Math.min(a[Q], b[Q]);
    const hi = Math.max(a[Q], b[Q]);
    for (let m = layerOf(lo); m < layerOf(hi); m++) cuts.push((m + 0.5 - a[Q]) / (b[Q] - a[Q]));
    cuts.sort((x, y) => x - y);
    for (let c = 0; c + 1 < cuts.length; c++) {
      const [u0, u1] = [cuts[c], cuts[c + 1]];
      if (u1 - u0 < 1e-9) continue;
      const h = layerOf(a[Q] + ((u0 + u1) / 2) * (b[Q] - a[Q])) * layerMm;
      if (h <= z0) continue;
      const x0 = a[0] + u0 * (b[0] - a[0]);
      const y0 = a[1] + u0 * (b[1] - a[1]);
      const x1 = a[0] + u1 * (b[0] - a[0]);
      const y1 = a[1] + u1 * (b[1] - a[1]);
      out.quad([x0, y0, z0], [x1, y1, z0], [x1, y1, h], [x0, y0, h], color((x0 + x1) / 2, (y0 + y1) / 2, h), 1);
    }
  };

  /** Land part of triangle f: flat layer tops plus one-layer contour walls. */
  const land = (f: number, poly: P[]) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const q of poly) {
      lo = Math.min(lo, q[Q]);
      hi = Math.max(hi, q[Q]);
    }
    const m0 = layerOf(lo);
    const m1 = layerOf(hi);
    for (let m = m0; m <= m1; m++) {
      let piece = poly;
      if (m > m0) piece = clip(piece, Q, m - 0.5, true);
      if (m < m1) piece = clip(piece, Q, m + 0.5, false);
      if (piece.length < 3) continue;
      const [cx, cy] = centroid(piece);
      out.fan(piece, m * layerMm, colorAt(f, cx, cy, m * layerMm, false));
    }
    for (let m = m0; m < m1; m++) {
      const level = m + 0.5;
      const pts: P[] = [];
      let lowX = 0;
      let lowY = 0;
      let lowN = 0;
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k];
        const b = poly[(k + 1) % poly.length];
        if (a[Q] < level) {
          lowX += a[0];
          lowY += a[1];
          lowN++;
        }
        if (a[Q] < level !== b[Q] < level) {
          const u = (level - a[Q]) / (b[Q] - a[Q]);
          pts.push([a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1]), level, 1]);
        }
      }
      if (pts.length !== 2 || !lowN) continue;
      let [a, b] = pts;
      // Face the wall toward the lower side: its outward normal (dy, -dx) must point at the low corners.
      if ((lowX / lowN - a[0]) * (b[1] - a[1]) - (lowY / lowN - a[1]) * (b[0] - a[0]) < 0) [a, b] = [b, a];
      const z1 = (m + 1) * layerMm;
      const color = colorAt(f, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z1, false); // the wall is part of the upper layer
      out.quad([a[0], a[1], m * layerMm], [b[0], b[1], m * layerMm], [b[0], b[1], z1], [a[0], a[1], z1], color, 1);
    }
  };

  for (let f = 0; f < solid.topCount; f++) {
    const tri = [vertex(t[f * 3]), vertex(t[f * 3 + 1]), vertex(t[f * 3 + 2])];
    const ls = tri.map((q) => q[L]);
    if (Math.min(...ls) >= 0.5) {
      land(f, tri);
      continue;
    }
    const sea = clip(tri, L, 0.5, false);
    if (sea.length >= 3) {
      const [cx, cy] = centroid(sea);
      out.fan(sea, seaZ, colorAt(f, cx, cy, seaZ, true));
    }
    if (Math.max(...ls) < 0.5) continue;
    const shore = clip(tri, L, 0.5, true);
    if (shore.length >= 3) land(f, shore);
    // Shoreline wall, from the sea up to the land, facing the sea.
    const pts = shore.filter((q) => q[L] === 0.5);
    if (pts.length === 2) {
      let [a, b] = pts;
      const [sx, sy] = centroid(sea);
      if ((sx - a[0]) * (b[1] - a[1]) - (sy - a[1]) * (b[0] - a[0]) < 0) [a, b] = [b, a];
      stepWall(a, b, seaZ, (x, y, z) => colorAt(f, x, y, z, false));
    }
  }

  // Outer walls, split where the rounded height steps along each edge; sea edges stay at sea level.
  const perim = perimeter(cols, rows);
  for (let k = 0; k < perim.length; k++) {
    const a = vertex(perim[k]);
    const b = vertex(perim[(k + 1) % perim.length]);
    const seaA = a[L] < 0.5;
    const seaB = b[L] < 0.5;
    if (seaA && seaB) {
      out.quad([a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], seaZ], [a[0], a[1], seaZ], 0, 1);
      continue;
    }
    let [s0, s1] = [a, b];
    if (seaA !== seaB) {
      // Split at the shoreline: the sea part stays at sea level.
      const u = (0.5 - a[L]) / (b[L] - a[L]);
      const mid: P = a.map((v, i) => v + u * (b[i] - v)) as P;
      const [sp, lp0, lp1] = seaA ? [[a, mid], mid, b] : [[mid, b], a, mid];
      out.quad([sp[0][0], sp[0][1], 0], [sp[1][0], sp[1][1], 0], [sp[1][0], sp[1][1], seaZ], [sp[0][0], sp[0][1], seaZ], 0, 1);
      [s0, s1] = [lp0 as P, lp1 as P];
    }
    stepWall(s0, s1, 0, () => 0);
  }
  const { widthMm: W, heightMm: H } = solid;
  out.quad([0, 0, 0], [0, H, 0], [W, H, 0], [W, 0, 0], 0, 0); // bottom, facing down
  return { positions: Float32Array.from(out.pos), colorIndex: Int8Array.from(out.ci), wall: Float32Array.from(out.wall) };
}
