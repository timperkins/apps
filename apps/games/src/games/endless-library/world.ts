// The Endless Library's ground: hills, and the things standing on it (trees, mesas, houses...). Everything here
// comes from a fixed seed, so the host and every friend build the same world with nothing sent over the network.
import { AREAS, PAINT, PLOTS, SHOP_AT, plotPos, type AreaId } from './data';

export interface Prop { k: string; x: number; z: number; s: number; rot: number; r: number }

function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Flat places: where you arrive, cocoons, the boss arena and the pads. */
function flats(id: AreaId): [number, number, number][] {
  const a = AREAS[id];
  const out: [number, number, number][] = [[a.spawn[0], a.spawn[1], 8]];
  for (const r of a.rescues) out.push([r.x, r.z, 9]);
  if (a.bossAt) out.push([a.bossAt[0], a.bossAt[1], id === 'margin' ? 30 : 17]);
  for (const p of a.pads) out.push([p.x, p.z, 5]);
  return out;
}
const flatCache = new Map<AreaId, [number, number, number][]>();

export function heightAt(id: AreaId, x: number, z: number): number {
  const a = AREAS[id];
  const d = Math.hypot(x, z);
  if (id === 'stacks') return 0;
  if (id === 'hearth') return d > 33 ? (d - 33) * 0.25 : 0;
  let f = flatCache.get(id);
  if (!f) { f = flats(id); flatCache.set(id, f); }
  let k = 1;
  for (const [fx, fz, fr] of f) k = Math.min(k, smooth(fr * 0.6, fr * 1.3, Math.hypot(x - fx, z - fz)));
  // the path from where you arrive into the middle stays gentle
  if (Math.abs(x) < 5 && z > 10) k *= 0.3;
  const h = Math.sin(x * 0.08) * Math.cos(z * 0.07) + 0.5 * Math.sin(x * 0.15 + 1.3) * Math.sin(z * 0.13 + 0.7) + 0.6;
  const edge = d > a.radius - 2 ? (d - (a.radius - 2)) * 0.6 : 0;
  return Math.max(0, h * a.hills * k) + edge;
}

const propCache = new Map<AreaId, Prop[]>();

/** Books (and the Margin) start grey and get painted back to life. */
export function paintable(id: AreaId) { return id !== 'stacks' && id !== 'hearth'; }

export interface PaintGrid { G: number; R: number; cell: number; inside: (i: number) => boolean }
const gridCache = new Map<AreaId, PaintGrid>();
/** The paint grid covers the book in square cells; only cells inside the walkable circle count. */
export function paintGrid(id: AreaId): PaintGrid {
  const hit = gridCache.get(id);
  if (hit) return hit;
  const R = AREAS[id].radius, cell = PAINT.cell, G = Math.ceil((2 * R) / cell);
  const ok = new Uint8Array(G * G);
  for (let iz = 0; iz < G; iz++) for (let ix = 0; ix < G; ix++) {
    const x = ix * cell - R + cell / 2, z = iz * cell - R + cell / 2;
    ok[iz * G + ix] = Math.hypot(x, z) < R - 2.5 ? 1 : 0;
  }
  const g = { G, R, cell, inside: (i: number) => ok[i] === 1 };
  gridCache.set(id, g);
  return g;
}

/** Everything standing in an area. r is how wide it blocks you (0 = walk through). */
export function propsOf(id: AreaId): Prop[] {
  const hit = propCache.get(id);
  if (hit) return hit;
  const a = AREAS[id];
  const out: Prop[] = [];
  const keep = flats(id);
  const rnd = rng(id.length * 9173 + id.charCodeAt(0) * 131 + 7);
  const free = (x: number, z: number, r: number) => {
    if (Math.hypot(x, z) > a.radius - 2 - r) return false;
    if (Math.abs(x) < 4 + r && z > 6) return false; // the way in
    for (const [fx, fz, fr] of keep) if (Math.hypot(x - fx, z - fz) < fr + r + 1) return false;
    for (const p of out) if (p.r && Math.hypot(x - p.x, z - p.z) < p.r + r + 0.6) return false;
    return true;
  };
  const scatter = (k: string, n: number, r: number, s0: number, s1: number, rMin = 0, rMax = a.radius) => {
    for (let i = 0, tries = 0; i < n && tries < n * 40; tries++) {
      const ang = rnd() * Math.PI * 2, dist = rMin + rnd() * (rMax - rMin);
      const x = Math.sin(ang) * dist, z = Math.cos(ang) * dist;
      const s = s0 + rnd() * (s1 - s0);
      if (!free(x, z, r * s)) continue;
      out.push({ k, x, z, s, rot: rnd() * Math.PI * 2, r: r * s });
      i++;
    }
  };
  const put = (k: string, x: number, z: number, r: number, s = 1, rot = 0) => out.push({ k, x, z, s, rot, r });

  if (id === 'stacks') {
    put('lantern', 0, 0, 1.3);
    put('quill', -5, 5, 0.9, 1, 0.6);
    put('globe', -11, -3, 1.1); put('globe', 11, -3, 1.1);
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.3;
      put('candles', Math.sin(ang) * 26, Math.cos(ang) * 26, 0.7, 1, ang);
    }
    put('bookpile', -13, 15, 1.2, 1.2, 0.4); put('bookpile', 13, 16, 1.2, 1, 1.2); put('bookpile', -25, -4, 1.2, 1.1, 2);
    put('bookpile', 25, -2, 1.2, 1.3, 0.8);
  } else if (id === 'hearth') {
    put('fountain', 0, 0, 2.7);
    put('stall', SHOP_AT[0], SHOP_AT[1], 1.6, 1, -Math.PI / 2);
    const houses = 11;
    for (let i = 0; i < houses; i++) {
      const ang = (i / houses) * Math.PI * 2 + 0.2;
      if (Math.abs(Math.atan2(Math.sin(ang), Math.cos(ang)) - Math.PI) < 0.3) continue;
      put('bookhouse', Math.sin(ang) * 35.5, Math.cos(ang) * 35.5, 3.4, 0.9 + ((i * 37) % 10) / 25, ang + Math.PI);
    }
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      put('lamp', Math.sin(ang + Math.PI / 16) * 21, Math.cos(ang + Math.PI / 16) * 21, 0.25, 1, ang);
      put('lamp', Math.sin(ang + 0.2) * 31, Math.cos(ang + 0.2) * 31, 0.25, 1, ang);
    }
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.5;
      put('tree', Math.sin(ang) * 17, Math.cos(ang) * 17, 0.6, 1.1, ang);
    }
    for (let i = 0; i < PLOTS; i++) { const [x, z] = plotPos(i); put('flowerbed', x * 0.62, z * 0.62, 0, 1, 0); }
  } else if (id === 'gulch') {
    put('ship', -36, -20, 7, 1, 0.6);
    put('watertower', 41, 16, 1.6, 1);
    for (let i = 0; i < 6; i++) put('saloon', 22 + (i % 3) * 8, 22 + Math.floor(i / 3) * 9, 3.1, 1, Math.PI / 2 + (i > 2 ? Math.PI : 0));
    scatter('mesa', 9, 4, 0.8, 1.4, 30, a.radius);
    scatter('cactus', 34, 0.5, 0.7, 1.4);
    scatter('rock', 24, 0.9, 0.6, 1.6);
    scatter('tumbleweed', 10, 0, 0.8, 1.2);
  } else if (id === 'frost') {
    put('icetower', -34, -26, 3.5, 1); put('icetower', 36, -22, 3.5, 0.9);
    scatter('pine', 60, 0.8, 0.8, 1.6);
    scatter('snowrock', 20, 1.0, 0.7, 1.5);
    scatter('crystal', 14, 0.6, 0.7, 1.4);
    scatter('snowman', 4, 0.6, 1, 1.1);
  } else if (id === 'jungle') {
    put('waterfall', -20, -44, 0, 1, 0); put('waterfall', 22, -42, 0, 1.2, 0);
    put('stonehead', 34, -14, 2.4, 1, -1.2); put('stonehead', -36, 22, 2.4, 1, 2);
    scatter('bigtree', 38, 1.3, 0.8, 1.5);
    scatter('ruin', 18, 0.8, 0.8, 1.4);
    scatter('fern', 50, 0, 0.7, 1.6);
    scatter('rock', 14, 0.9, 0.6, 1.4);
  } else if (id === 'margin') {
    scatter('greytower', 10, 2.4, 0.8, 1.4, 26, a.radius);
    scatter('pagepile', 26, 0.9, 0.6, 1.5);
    scatter('inkpool', 14, 0, 0.8, 2);
  }
  propCache.set(id, out);
  return out;
}

/** Pushes a body of radius r out of props and back inside the area. */
export function collide(id: AreaId, p: { x: number; z: number }, r: number) {
  for (const o of propsOf(id)) {
    if (!o.r) continue;
    const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), min = o.r + r;
    if (d < min && d > 0.0001) { p.x = o.x + (dx / d) * min; p.z = o.z + (dz / d) * min; }
  }
  const lim = AREAS[id].radius - 1 - r, d = Math.hypot(p.x, p.z);
  if (d > lim) { p.x *= lim / d; p.z *= lim / d; }
}

// ---------- moving ----------
export const GRAV = 22, JUMP = 8;
export interface Body { x: number; y: number; z: number; vy: number; ground: boolean }

/** One step of walking for a hero: moves, slides around props, jumps and falls. */
export function step(id: AreaId, b: Body, mx: number, mz: number, jump: boolean, speed: number, dt: number, grav = GRAV, jumpV = JUMP) {
  b.x += mx * speed * dt;
  b.z += mz * speed * dt;
  collide(id, b, 0.4);
  const f = heightAt(id, b.x, b.z);
  if (jump && b.ground) { b.vy = jumpV; b.ground = false; }
  if (b.ground && b.y - f < 0.6 && b.vy <= 0) { b.y = f; b.vy = 0; return; }
  b.vy -= grav * dt;
  b.y += b.vy * dt;
  if (b.y <= f) { b.y = f; b.vy = 0; b.ground = true; } else b.ground = false;
}
