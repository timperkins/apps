// How much color is back in the world: a grid of light over the whole map. Solenne's fading took the color out of
// everything; wherever a lantern passes or an Ember Lamp burns, it comes back. The host paints it and sends each
// paint to everyone, and everyone runs the same paint() so their grids match. No DOM.

import { SIZE } from './world';

export const LN = 128; // cells on each side
const CELL = (SIZE * 2) / LN;

/** Light levels: a lantern's trail, and an Ember Lamp or shrine (full color, and shadows burn in it). */
export const TRAIL = 170, BRIGHT = 255;

export class LightMap {
  v = new Uint8Array(LN * LN);
  /** Bumped every time a cell changes, so the picture knows to update. */
  version = 0;

  static cell(x: number, z: number) {
    const cx = Math.floor((x + SIZE) / CELL), cz = Math.floor((z + SIZE) / CELL);
    if (cx < 0 || cz < 0 || cx >= LN || cz >= LN) return -1;
    return cz * LN + cx;
  }

  at(x: number, z: number) {
    const i = LightMap.cell(x, z);
    return i < 0 ? 0 : this.v[i];
  }

  /** Brightens every cell within r of (x, z) up to `level` (soft at the edge). Returns whether anything changed. */
  paint(x: number, z: number, r: number, level: number): boolean {
    let changed = false;
    const c0 = Math.max(0, Math.floor((x - r + SIZE) / CELL)), c1 = Math.min(LN - 1, Math.floor((x + r + SIZE) / CELL));
    const r0 = Math.max(0, Math.floor((z - r + SIZE) / CELL)), r1 = Math.min(LN - 1, Math.floor((z + r + SIZE) / CELL));
    for (let cz = r0; cz <= r1; cz++) for (let cx = c0; cx <= c1; cx++) {
      const mx = -SIZE + (cx + 0.5) * CELL, mz = -SIZE + (cz + 0.5) * CELL;
      const d = Math.hypot(mx - x, mz - z);
      if (d > r) continue;
      const k = d < r * 0.6 ? 1 : 1 - (d - r * 0.6) / (r * 0.4);
      const want = Math.round(level * (0.35 + 0.65 * k));
      const i = cz * LN + cx;
      if (want > this.v[i]) { this.v[i] = want; changed = true; }
    }
    if (changed) this.version++;
    return changed;
  }

  /** How much of the land has its color back, 0 to 1 (water and the world's edge don't count). */
  fraction(land: Uint8Array) {
    let lit = 0, all = 0;
    for (let i = 0; i < this.v.length; i++) { if (!land[i]) continue; all++; if (this.v[i] >= 120) lit++; }
    return all ? lit / all : 0;
  }

  toString() {
    let s = '';
    for (let i = 0; i < this.v.length; i += 4096) s += String.fromCharCode(...this.v.subarray(i, i + 4096));
    return btoa(s);
  }

  load(b64: string) {
    try {
      const s = atob(b64);
      if (s.length !== this.v.length) return;
      for (let i = 0; i < s.length; i++) this.v[i] = s.charCodeAt(i);
      this.version++;
    } catch { /* a bad save: start grey */ }
  }
}

/** Which cells are land worth lighting (made once from the terrain). */
export function landMask(ground: (x: number, z: number) => number, water: number) {
  const m = new Uint8Array(LN * LN);
  for (let cz = 0; cz < LN; cz++) for (let cx = 0; cx < LN; cx++) {
    const x = -SIZE + (cx + 0.5) * CELL, z = -SIZE + (cz + 0.5) * CELL;
    if (Math.abs(x) > SIZE - 12 || Math.abs(z) > SIZE - 12) continue;
    if (ground(x, z) > water + 0.3) m[cz * LN + cx] = 1;
  }
  return m;
}
