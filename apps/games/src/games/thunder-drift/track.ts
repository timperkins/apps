// The track as numbers: a smooth closed curve sampled every ~2 m, with each sample's centre,
// direction, sideways normal and height. No drawing here, so it can be checked headless.
import { CatmullRomCurve3, Vector3 } from 'three';
import type { TrackDef } from './data';

/** Control points are written small; this stretches them so turns are wide enough to take fast. */
const SCALE = 1.3;

export interface Track {
  def: TrackDef;
  n: number; // samples
  len: number; // metres around
  step: number; // metres between samples
  px: Float32Array;
  py: Float32Array;
  pz: Float32Array;
  tx: Float32Array; // unit tangent (flat)
  tz: Float32Array;
  hw: number; // half width
  /** Turn sharpness at each sample: radians of heading change per metre (signed). */
  curv: Float32Array;
  pads: { i: number; side: number }[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function buildTrack(def: TrackDef): Track {
  const curve = new CatmullRomCurve3(def.pts.map(([x, z, y]) => new Vector3(x * SCALE, y, z * SCALE)), true, 'centripetal');
  const len = curve.getLength();
  const n = Math.round(len / 2);
  const step = len / n;
  const px = new Float32Array(n), py = new Float32Array(n), pz = new Float32Array(n);
  const tx = new Float32Array(n), tz = new Float32Array(n), curv = new Float32Array(n);
  const p = new Vector3(), t = new Vector3();
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < n; i++) {
    curve.getPointAt(i / n, p);
    curve.getTangentAt(i / n, t);
    const d = i * step;
    let ramp = 0;
    for (const [d0, rl, rh] of def.ramps) if (d >= d0 && d <= d0 + rl) ramp = Math.max(ramp, (rh * (d - d0)) / rl);
    px[i] = p.x;
    pz[i] = p.z;
    py[i] = Math.max(0, p.y) + ramp;
    const fl = Math.hypot(t.x, t.z) || 1;
    tx[i] = t.x / fl;
    tz[i] = t.z / fl;
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  // Signed curvature from the heading change over ±4 samples.
  for (let i = 0; i < n; i++) {
    const a = (i - 4 + n) % n, b = (i + 4) % n;
    const ha = Math.atan2(tx[a], tz[a]), hb = Math.atan2(tx[b], tz[b]);
    curv[i] = wrapAngle(hb - ha) / (8 * step);
  }
  const pads = def.pads.map(([d, side]) => ({ i: Math.round(d / step) % n, side }));
  return { def, n, len, step, px, py, pz, tx, tz, hw: def.width / 2, curv, pads, minX, maxX, minZ, maxZ };
}

export function wrapAngle(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** The nearest sample to (x, z), searching around `hint` (or everywhere when hint < 0). */
export function nearest(tr: Track, x: number, z: number, hint: number): number {
  let best = 0, bd = Infinity;
  if (hint < 0) {
    for (let i = 0; i < tr.n; i++) {
      const d = (tr.px[i] - x) ** 2 + (tr.pz[i] - z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  for (let k = -25; k <= 40; k++) {
    const i = (hint + k + tr.n) % tr.n;
    const d = (tr.px[i] - x) ** 2 + (tr.pz[i] - z) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

/** Sideways offset (right is +), distance along the segment and road height at a point near sample i. */
export function locate(tr: Track, i: number, x: number, z: number) {
  const dx = x - tr.px[i], dz = z - tr.pz[i];
  const along = dx * tr.tx[i] + dz * tr.tz[i];
  const side = dx * -tr.tz[i] + dz * tr.tx[i];
  // Blend the height with the neighbour in the direction we are off the sample.
  const j = along >= 0 ? (i + 1) % tr.n : (i - 1 + tr.n) % tr.n;
  const f = Math.min(1, Math.abs(along) / tr.step);
  // A ramp ends in a cliff: don't blend across it, or the lip would be shaved off.
  const y = Math.abs(tr.py[j] - tr.py[i]) > 1 ? tr.py[i] : tr.py[i] + (tr.py[j] - tr.py[i]) * f;
  return { side, along, y };
}
