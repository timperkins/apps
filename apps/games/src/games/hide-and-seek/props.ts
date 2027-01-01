// H&S Prop Hunt: hiders turn into any object or animal near them and can walk around as it, animals wander the
// village so there's always someone to blend in with, and seekers stomp to make fakes near them jump. No DOM besides
// the drawing at the bottom. The rest of the rules are in sim.ts.
import { BLOCK_NAMES, TREE, isBlock, isSolid, move, tileAt, type GameMap } from './map';

export const COW = 20, SHEEP = 21, PIG = 22, CHICKEN = 23;
export const ANIMALS = [COW, SHEEP, PIG, CHICKEN];
export const PROP_NAMES: Record<number, string> = { ...BLOCK_NAMES, [TREE]: 'tree', [COW]: 'cow', [SHEEP]: 'sheep', [PIG]: 'pig', [CHICKEN]: 'chicken' };
const SAYS: Record<number, string> = { [COW]: 'MOO!', [SHEEP]: 'BAA!', [PIG]: 'OINK!', [CHICKEN]: 'BAWK!' };
export const saysOf = (k: number) => SAYS[k] ?? '';
export const isAnimal = (k: number) => k >= COW && k <= CHICKEN;

/** How fast you can walk while you're something: animals stroll, objects creep. */
export const propSpeed = (k: number) => (isAnimal(k) ? 1.9 : 1.3);
/** Seconds until you can change again, longer after a bat hit knocked you out of it. */
export const MORPH_CD = 1.5, HIT_CD = 5;
export const STOMP_CD = 12, STOMP_R = 5.5, WIGGLE = 1.6;
const HERD = 26, STROLL = 1.3;

export interface Animal { k: number; x: number; y: number; f: number; wait: number; go: number }

export function makeHerd(m: GameMap): Animal[] {
  const out: Animal[] = [];
  for (let n = 0; n < 2000 && out.length < HERD; n++) {
    const i = m.open[Math.floor(Math.random() * m.open.length)], x = (i % m.w) + 0.5, y = ((i / m.w) | 0) + 0.5;
    const d = Math.hypot(x - m.spawn.x, y - m.spawn.y);
    if (d < 5 || d > 34) continue;
    out.push({ k: ANIMALS[out.length % ANIMALS.length], x, y, f: Math.random() * 6.28, wait: Math.random() * 4, go: 0 });
  }
  return out;
}

/** Animals stand around, then stroll a little way. */
export function stepHerd(m: GameMap, herd: Animal[], dt: number) {
  for (const a of herd) {
    if (a.wait > 0) {
      a.wait -= dt;
      if (a.wait <= 0) { a.go = 0.8 + Math.random() * 2; a.f = Math.random() * Math.PI * 2; }
      continue;
    }
    const n = move(m, a.x, a.y, Math.cos(a.f) * STROLL * dt, Math.sin(a.f) * STROLL * dt, 0.3);
    if (Math.abs(n.x - a.x) + Math.abs(n.y - a.y) < STROLL * dt * 0.4) a.go = 0;
    a.x = n.x; a.y = n.y;
    a.go -= dt;
    if (a.go <= 0) a.wait = 1 + Math.random() * 5;
  }
}

/** The closest thing you could turn into: a block, a tree or an animal. 0 when there's nothing near. */
export function nearestProp(m: GameMap, herd: Animal[], x: number, y: number): number {
  let best = 0, bd = 3;
  for (let ty = Math.floor(y - 3); ty <= Math.floor(y + 3); ty++) for (let tx = Math.floor(x - 3); tx <= Math.floor(x + 3); tx++) {
    const t = tileAt(m, tx, ty);
    if (!isBlock(t) && t !== TREE) continue;
    if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) continue;
    const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
    if (d < bd) { bd = d; best = t; }
  }
  for (const a of herd) { const d = Math.hypot(a.x - x, a.y - y) - 0.5; if (d < bd) { bd = d; best = a.k; } }
  return best;
}

export const openAt = (m: GameMap, x: number, y: number) => !isSolid(tileAt(m, x, y));

// ---------- drawing ----------
const TAU = Math.PI * 2;
/** An animal at pixel (X, Y), size S, walking toward angle f. */
export function animal(ctx: CanvasRenderingContext2D, k: number, X: number, Y: number, f: number, S: number, t: number, walking: boolean) {
  const dir = Math.cos(f) < 0 ? -1 : 1, s = S * (k === CHICKEN ? 0.62 : k === COW ? 1.12 : 0.95), sw = walking ? Math.sin(t * 11) * 0.06 : 0;
  const ell = (c: string, x: number, y: number, rx: number, ry: number) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x * s, y * s, rx * s, ry * s, 0, 0, TAU); ctx.fill(); };
  const box = (c: string, x: number, y: number, w: number, h: number) => { ctx.fillStyle = c; ctx.fillRect(x * s, y * s, w * s, h * s); };
  ctx.save();
  ctx.translate(X, Y + (walking ? Math.abs(Math.sin(t * 11)) * -S * 0.03 : 0));
  ell('rgba(0,0,0,.2)', 0, 0.34, 0.36, 0.1);
  ctx.scale(dir, 1);
  if (k === CHICKEN) {
    box('#f0a020', -0.08 + sw, 0.2, 0.05, 0.16); box('#f0a020', 0.06 - sw, 0.2, 0.05, 0.16);
    ell('#fff', -0.28, -0.08, 0.14, 0.18); ell('#fff', 0, 0.04, 0.3, 0.24); ell('#e8e4dc', -0.05, 0.05, 0.16, 0.12); ell('#fff', 0.22, -0.2, 0.15, 0.17);
    ell('#e53935', 0.22, -0.38, 0.08, 0.07); ell('#e53935', 0.33, -0.06, 0.04, 0.07);
    ctx.fillStyle = '#f0a020'; ctx.beginPath(); ctx.moveTo(0.34 * s, -0.24 * s); ctx.lineTo(0.5 * s, -0.17 * s); ctx.lineTo(0.34 * s, -0.12 * s); ctx.fill();
    ell('#222', 0.27, -0.24, 0.03, 0.03);
  } else {
    const [body, dark, head] = k === COW ? ['#fbfaf5', '#3a3230', '#fbfaf5'] : k === SHEEP ? ['#f6f3ea', '#4a4440', '#4a4440'] : ['#f7a8b8', '#e07f95', '#f7a8b8'];
    for (const [x, d] of [[-0.24, 1], [-0.1, -1], [0.1, 1], [0.22, -1]]) box(k === PIG ? dark : k === COW ? '#e6e0d4' : dark, x - 0.04 + sw * d, 0.14, 0.08, 0.2);
    if (k === SHEEP) for (let i = 0; i < 8; i++) ell(body, Math.cos((i / 8) * TAU) * 0.24, Math.sin((i / 8) * TAU) * 0.13, 0.14, 0.13);
    ell(body, 0, 0, 0.35, 0.22);
    if (k === COW) { ell(dark, -0.14, -0.06, 0.12, 0.09); ell(dark, 0.12, 0.05, 0.1, 0.07); }
    if (k === PIG) { ctx.strokeStyle = dark; ctx.lineWidth = s * 0.035; ctx.beginPath(); ctx.arc(-0.38 * s, -0.04 * s, 0.05 * s, 0, 5); ctx.stroke(); }
    ell(head, 0.36, -0.12, 0.15, 0.14);
    ell(k === COW ? dark : k === PIG ? dark : head, 0.27, -0.24, 0.06, 0.05);
    ell(k === COW ? '#f3b6b0' : k === PIG ? dark : '#5d5550', 0.46, -0.07, 0.07, 0.07);
    if (k === SHEEP) ell(body, 0.32, -0.24, 0.1, 0.07);
    ell('#fff', 0.38, -0.17, 0.04, 0.04); ell('#111', 0.39, -0.17, 0.022, 0.022);
  }
  ctx.restore();
}
