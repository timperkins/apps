import { perimeter, type Solid } from './mesh';

export interface PreviewMesh {
  positions: Float32Array; // non-indexed triangles, xyz per vertex
  colorIndex: Int8Array; // palette index per vertex
  wall: Float32Array; // 1 for vertical faces (where layer lines show), 0 otherwise
}

type P = [number, number, number]; // x, y, layer value (z / layer height)

/** Keeps the part of a convex polygon where value >= t (above) or < t (!above); the value is linear. */
function clip(poly: P[], t: number, above: boolean): P[] {
  const out: P[] = [];
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k];
    const b = poly[(k + 1) % poly.length];
    const ina = above ? a[2] >= t : a[2] < t;
    const inb = above ? b[2] >= t : b[2] < t;
    if (ina) out.push(a);
    if (ina !== inb) {
      const u = (t - a[2]) / (b[2] - a[2]);
      out.push([a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1]), t]);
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
}

/**
 * The model as it will come off the printer. A slicer prints layer m wherever the surface reaches its
 * mid-height, so the printed top is the surface rounded to whole layers. Each surface triangle is cut
 * along the half-layer contour lines (straight within a triangle, so the outlines follow the terrain
 * smoothly): the pieces become flat layer tops, and each contour becomes a one-layer-high wall.
 * Pieces are colored by colorAt (so altitude colors follow the layer outlines); outer walls and the bottom are unpainted, so they use color 0
 * (filament 1), as in the exported 3MF.
 */
/** Palette index for a piece of surface triangle f at (x, y) whose layer top is at zMm. */
export type ColorAt = (f: number, x: number, y: number, zMm: number) => number;

export function buildPrintedPreview(solid: Solid, cols: number, rows: number, colorAt: ColorAt, layerMm: number): PreviewMesh {
  const { positions: p, triangles: t } = solid;
  const out = new Builder();
  const vertex = (v: number): P => [p[v * 3], p[v * 3 + 1], Math.max(1, p[v * 3 + 2] / layerMm)];
  const layerOf = (q: number) => Math.max(1, Math.round(q));

  for (let f = 0; f < solid.topCount; f++) {
    const tri = [vertex(t[f * 3]), vertex(t[f * 3 + 1]), vertex(t[f * 3 + 2])];
    const lo = Math.min(tri[0][2], tri[1][2], tri[2][2]);
    const hi = Math.max(tri[0][2], tri[1][2], tri[2][2]);
    const m0 = layerOf(lo);
    const m1 = layerOf(hi);
    // Flat tops: the part of the triangle that rounds to layer m.
    for (let m = m0; m <= m1; m++) {
      let poly = tri;
      if (m > m0) poly = clip(poly, m - 0.5, true);
      if (m < m1) poly = clip(poly, m + 0.5, false);
      const z = m * layerMm;
      if (poly.length < 3) continue;
      let cx = 0;
      let cy = 0;
      for (const q of poly) {
        cx += q[0] / poly.length;
        cy += q[1] / poly.length;
      }
      const color = colorAt(f, cx, cy, z);
      for (let k = 1; k + 1 < poly.length; k++) {
        out.tri([poly[0][0], poly[0][1], z], [poly[k][0], poly[k][1], z], [poly[k + 1][0], poly[k + 1][1], z], color, 0);
      }
    }
    // Walls: the contour at m + 0.5 steps from layer m up to m + 1.
    for (let m = m0; m < m1; m++) {
      const level = m + 0.5;
      const pts: P[] = [];
      let lowX = 0;
      let lowY = 0;
      let lowN = 0;
      for (let k = 0; k < 3; k++) {
        const a = tri[k];
        const b = tri[(k + 1) % 3];
        if (a[2] < level) {
          lowX += a[0];
          lowY += a[1];
          lowN++;
        }
        if (a[2] < level !== b[2] < level) {
          const u = (level - a[2]) / (b[2] - a[2]);
          pts.push([a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1]), level]);
        }
      }
      if (pts.length !== 2 || !lowN) continue;
      let [a, b] = pts;
      // Face the wall toward the lower side: its outward normal (dy, -dx) must point at the low corners.
      const nx = b[1] - a[1];
      const ny = -(b[0] - a[0]);
      if ((lowX / lowN - a[0]) * nx + (lowY / lowN - a[1]) * ny < 0) [a, b] = [b, a];
      const z0 = m * layerMm;
      const z1 = (m + 1) * layerMm;
      const color = colorAt(f, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z1); // the wall is part of the upper layer
      out.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], color, 1);
    }
  }

  // Outer walls, split where the rounded height steps along each edge.
  const perim = perimeter(cols, rows);
  for (let k = 0; k < perim.length; k++) {
    const a = vertex(perim[k]);
    const b = vertex(perim[(k + 1) % perim.length]);
    const cuts = [0, 1];
    const lo = Math.min(a[2], b[2]);
    const hi = Math.max(a[2], b[2]);
    for (let m = layerOf(lo); m < layerOf(hi); m++) cuts.push((m + 0.5 - a[2]) / (b[2] - a[2]));
    cuts.sort((x, y) => x - y);
    for (let c = 0; c + 1 < cuts.length; c++) {
      const u0 = cuts[c];
      const u1 = cuts[c + 1];
      if (u1 - u0 < 1e-9) continue;
      const h = layerOf(a[2] + ((u0 + u1) / 2) * (b[2] - a[2])) * layerMm;
      const x0 = a[0] + u0 * (b[0] - a[0]);
      const y0 = a[1] + u0 * (b[1] - a[1]);
      const x1 = a[0] + u1 * (b[0] - a[0]);
      const y1 = a[1] + u1 * (b[1] - a[1]);
      out.quad([x0, y0, 0], [x1, y1, 0], [x1, y1, h], [x0, y0, h], 0, 1);
    }
  }
  const { widthMm: W, heightMm: H } = solid;
  out.quad([0, 0, 0], [0, H, 0], [W, H, 0], [W, 0, 0], 0, 0); // bottom, facing down
  return { positions: Float32Array.from(out.pos), colorIndex: Int8Array.from(out.ci), wall: Float32Array.from(out.wall) };
}
