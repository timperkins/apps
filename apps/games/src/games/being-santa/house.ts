// A house: the layout from Tim's sketch (bedroom and kitchen on top, the chimney's living room and the tree
// room below), built from a seed so every device builds the same one. Also walking, sight lines and paths.
import { RADIUS, rng } from './data';

export const FLOOR = 0, WALL = 1, SOLID = 2;
export type Room = 'bedroom' | 'kitchen' | 'living' | 'tree';
export type FurnKind = 'bed' | 'dresser' | 'counter' | 'fridge' | 'stove' | 'table' | 'couch' | 'chair' | 'toybox' | 'tree' | 'shelf';
export interface Furn { kind: FurnKind; x: number; y: number; w: number; h: number; }
export type HideKind = 'closet' | 'pantry' | 'couch' | 'curtain';
export interface Hide { kind: HideKind; x: number; y: number; } // a floor tile
export interface Pt { x: number; y: number; }

export interface House {
  seed: number;
  w: number;
  h: number;
  /** FLOOR, WALL or SOLID (furniture), row by row. */
  t: Uint8Array;
  room: Room[];
  mx: number;
  my: number;
  furn: Furn[];
  hides: Hide[];
  /** Where each kid sleeps (the pillow) and gets up. */
  beds: { head: Pt; up: Pt }[];
  fire: Pt; // in front of the fireplace (where Santa lands)
  fireWall: Pt; // the fireplace tile in the wall
  tree: Pt; // the tree's middle
  plate: Pt; // the cookie plate's middle (on the table)
  spots: Pt[]; // places kids wander to
  doors: Pt[];
  /** Mirrored left to right (the fireplace is on the right wall). */
  flip: boolean;
  /** Which colors this house is painted in (see render.ts). */
  theme: number;
  /** Extra cookies lying around the house to pick up on the way. */
  extras: Pt[];
}

export const HIDE_NAMES: Record<HideKind, string> = { closet: 'the closet', pantry: 'the pantry', couch: 'behind the couch', curtain: 'behind the curtains' };

export function buildHouse(seed: number): House {
  for (let tries = 0; tries < 40; tries++) {
    const h = tryBuild(seed + tries * 7919);
    if (h) { h.seed = seed; return dressUp(h, seed); }
  }
  return dressUp(tryBuild(1)!, seed);
}

function tryBuild(seed: number): House | null {
  const r = rng(seed);
  const ri = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const w = ri(26, 30), h = ri(17, 19);
  const mx = Math.floor(w / 2) + ri(-1, 1), my = Math.floor(h * 0.47) + ri(-1, 1);
  const t = new Uint8Array(w * h);
  const room: Room[] = new Array(w * h);
  const reserved = new Uint8Array(w * h);
  const at = (x: number, y: number) => y * w + x;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1 || x === mx || y === my;
    t[at(x, y)] = edge ? WALL : FLOOR;
    room[at(x, y)] = y < my ? (x < mx ? 'bedroom' : 'kitchen') : (x < mx ? 'living' : 'tree');
  }
  const doors: Pt[] = [];
  const door = (x: number, y: number, horiz: boolean, len: number) => {
    for (let i = 0; i < len; i++) {
      const dx = horiz ? x + i : x, dy = horiz ? y : y + i;
      t[at(dx, dy)] = FLOOR;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const qx = dx + a, qy = dy + b;
        if (qx > 0 && qy > 0 && qx < w - 1 && qy < h - 1) reserved[at(qx, qy)] = 1;
      }
    }
    doors.push({ x: horiz ? x + len / 2 : x + 0.5, y: horiz ? y + 0.5 : y + len / 2 });
  };
  door(mx, ri(3, my - 3), false, 2); // bedroom - kitchen
  door(mx, ri(my + 2, h - 5), false, 3); // living room - tree room (wide archway)
  door(ri(4, mx - 4), my, true, 2); // bedroom - living room
  door(ri(mx + 4, w - 5), my, true, 2); // kitchen - tree room

  const furn: Furn[] = [];
  const free = (x: number, y: number, fw: number, fh: number) => {
    for (let j = y; j < y + fh; j++) for (let i = x; i < x + fw; i++) {
      if (i <= 0 || j <= 0 || i >= w - 1 || j >= h - 1) return false;
      if (t[at(i, j)] !== FLOOR || reserved[at(i, j)]) return false;
    }
    return true;
  };
  const put = (kind: FurnKind, x: number, y: number, fw: number, fh: number) => {
    if (!free(x, y, fw, fh)) return false;
    for (let j = y; j < y + fh; j++) for (let i = x; i < x + fw; i++) t[at(i, j)] = SOLID;
    furn.push({ kind, x, y, w: fw, h: fh });
    return true;
  };
  const keep = (x: number, y: number) => { if (x > 0 && y > 0 && x < w - 1 && y < h - 1) reserved[at(x, y)] = 1; };

  // fireplace on the living room's left wall; Santa lands in front of it
  const fy = ri(my + 2, h - 4);
  const fire = { x: 1.5, y: fy + 0.5 }, fireWall = { x: 0.5, y: fy + 0.5 };
  for (let j = fy - 1; j <= fy + 1; j++) { keep(1, j); keep(2, j); }

  // hiding places first, so furniture never covers them
  const hides: Hide[] = [];
  const hide = (kind: HideKind, x: number, y: number) => {
    if (!free(x, y, 1, 1)) return false;
    hides.push({ kind, x, y });
    keep(x, y);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (t[at(x + a, y + b)] === FLOOR) { keep(x + a, y + b); break; }
    return true;
  };
  hide('closet', r() < 0.5 ? 1 : mx - 1, my - 1) || hide('closet', mx - 1, my - 2);
  hide('pantry', w - 2, my - 1) || hide('pantry', w - 2, my - 2);
  hide('curtain', w - 2, my + 1) || hide('curtain', w - 2, my + 2);

  // bedroom: beds along the top wall (up to 5 kids), plus a dresser
  const beds: { head: Pt; up: Pt }[] = [];
  for (let x = 2; x <= mx - 2 && beds.length < 6; x += 2) {
    if (put('bed', x, 1, 1, 2)) { beds.push({ head: { x: x + 0.5, y: 1.45 }, up: { x: x + 0.5, y: 3.5 } }); keep(x, 3); }
  }
  if (beds.length < 2) return null;
  put('dresser', 1, ri(4, Math.max(4, my - 3)), 1, 2);

  // kitchen: counter and stove on the top wall, a fridge, and the table with the cookies
  for (let x = mx + 2; x < w - 3; x++) put(x === mx + 4 ? 'stove' : 'counter', x, 1, 1, 1);
  put('fridge', w - 2, 1, 1, 1);
  const tx = ri(mx + 3, w - 6), ty = Math.max(3, Math.floor((my + 1) / 2) - 1 + ri(0, 1));
  if (!put('table', tx, ty, 2, 2)) return null;
  const plate = { x: tx + 1, y: ty + 1 };
  for (let i = tx - 1; i <= tx + 2; i++) { keep(i, ty - 1); keep(i, ty + 2); }

  // living room: a couch with a gap behind it to hide in, an armchair and a shelf
  const cx = ri(4, Math.max(4, mx - 6)), cy = ri(my + 3, Math.max(my + 3, h - 5));
  if (put('couch', cx, cy, 3, 1)) hide('couch', cx + 1, cy - 1);
  put('chair', ri(3, mx - 3), h - 2, 1, 1);
  put('shelf', mx - 1, my + 1, 1, 1);

  // tree room: the tree (2x2) and a toy box
  const gx = ri(mx + 3, w - 5), gy = ri(my + 3, h - 4);
  if (!put('tree', gx, gy, 2, 2)) return null;
  const tree = { x: gx + 1, y: gy + 1 };
  for (let i = gx - 1; i <= gx + 2; i++) for (let j = gy - 1; j <= gy + 2; j++) keep(i, j);
  put('toybox', ri(mx + 2, w - 3), h - 2, 1, 1);

  if (hides.length < 3) return null;
  const house: House = {
    seed, w, h, t, room, mx, my, furn, hides, beds, fire, fireWall, tree, plate, doors, flip: false, theme: 0, extras: [],
    spots: [
      { x: mx / 2, y: my / 2 + 1 }, { x: (mx + w) / 2, y: my / 2 + 1 }, { x: mx / 2, y: (my + h) / 2 }, { x: (mx + w) / 2, y: (my + h) / 2 },
      fire, ...doors,
    ],
  };
  // every important place must be reachable from the fireplace
  const dist = flood(house, fire.x, fire.y);
  const need: Pt[] = [plate, tree, ...beds.map((b) => b.up), ...hides.map((q) => ({ x: q.x + 0.5, y: q.y + 0.5 }))];
  for (const p of need) {
    let ok = false;
    for (let a = -1; a <= 1 && !ok; a++) for (let b = -1; b <= 1 && !ok; b++) {
      const i = at(Math.floor(p.x) + a, Math.floor(p.y) + b);
      if (dist[i] >= 0) ok = true;
    }
    if (!ok) return null;
  }
  house.spots = house.spots.map((p) => nearestFloor(house, p));
  return house;
}

/** Makes each house a little different: its colors, which way round it is, and stray cookies along the way. */
function dressUp(hs: House, seed: number): House {
  const r = rng(seed ^ 0x5a17);
  hs.theme = Math.floor(r() * THEMES);
  if (r() < 0.5) mirror(hs);
  // 2 to 4 cookies on open floor away from the fireplace, the tree and the beds
  const d = flood(hs, hs.fire.x, hs.fire.y);
  const busy = [hs.fire, hs.tree, hs.plate, ...hs.beds.map((b) => b.up), ...hs.hides.map((q) => ({ x: q.x + 0.5, y: q.y + 0.5 }))];
  const want = 2 + Math.floor(r() * 3);
  for (let tries = 0; tries < 200 && hs.extras.length < want; tries++) {
    const x = 1 + Math.floor(r() * (hs.w - 2)), y = 1 + Math.floor(r() * (hs.h - 2));
    if (hs.t[y * hs.w + x] !== FLOOR || d[y * hs.w + x] < 0) continue;
    const p = { x: x + 0.5, y: y + 0.5 };
    if (busy.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 2) || hs.extras.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 4)) continue;
    hs.extras.push(p);
  }
  return hs;
}
export const THEMES = 4;

function mirror(hs: House) {
  const { w, h } = hs;
  const t = new Uint8Array(w * h), room: Room[] = new Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { t[y * w + x] = hs.t[y * w + (w - 1 - x)]; room[y * w + x] = hs.room[y * w + (w - 1 - x)]; }
  hs.t = t; hs.room = room;
  const fp = (p: Pt) => ({ x: w - p.x, y: p.y });
  hs.mx = w - 1 - hs.mx;
  hs.furn = hs.furn.map((f) => ({ ...f, x: w - f.x - f.w }));
  hs.hides = hs.hides.map((q) => ({ ...q, x: w - 1 - q.x }));
  hs.beds = hs.beds.map((b) => ({ head: fp(b.head), up: fp(b.up) }));
  hs.fire = fp(hs.fire); hs.fireWall = fp(hs.fireWall); hs.tree = fp(hs.tree); hs.plate = fp(hs.plate);
  hs.spots = hs.spots.map(fp); hs.doors = hs.doors.map(fp);
  hs.flip = true;
}

export const tileAt = (hs: House, x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y);
  if (i < 0 || j < 0 || i >= hs.w || j >= hs.h) return WALL;
  return hs.t[j * hs.w + i];
};
export const roomAt = (hs: House, x: number, y: number): Room => hs.room[Math.max(0, Math.min(hs.h - 1, Math.floor(y))) * hs.w + Math.max(0, Math.min(hs.w - 1, Math.floor(x)))];

function nearestFloor(hs: House, p: Pt): Pt {
  if (tileAt(hs, p.x, p.y) === FLOOR) return { x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 };
  for (let d = 1; d < 6; d++) for (let a = -d; a <= d; a++) for (let b = -d; b <= d; b++) {
    if (tileAt(hs, p.x + a, p.y + b) === FLOOR) return { x: Math.floor(p.x + a) + 0.5, y: Math.floor(p.y + b) + 0.5 };
  }
  return p;
}

/** Steps from (x, y) to every floor tile (-1 where you can't get to). */
export function flood(hs: House, x: number, y: number): Int16Array {
  const d = new Int16Array(hs.w * hs.h).fill(-1);
  const s = Math.floor(y) * hs.w + Math.floor(x);
  if (hs.t[s] !== FLOOR) return d;
  const q = [s];
  d[s] = 0;
  for (let k = 0; k < q.length; k++) {
    const i = q[k], cx = i % hs.w, cy = (i - cx) / hs.w;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + a, ny = cy + b;
      if (nx < 0 || ny < 0 || nx >= hs.w || ny >= hs.h) continue;
      const j = ny * hs.w + nx;
      if (d[j] >= 0 || hs.t[j] !== FLOOR) continue;
      d[j] = d[i] + 1;
      q.push(j);
    }
  }
  return d;
}

/** The next point to walk to on the way from (x, y) to the goal, or null if there's no way. */
export function nextStep(hs: House, x: number, y: number, gx: number, gy: number): Pt | null {
  const goal = nearestFloor(hs, { x: gx, y: gy });
  const d = flood(hs, goal.x, goal.y);
  let i = Math.floor(y) * hs.w + Math.floor(x);
  if (d[i] < 0) {
    // standing a little inside something: step to any open neighbour
    const n = nearestFloor(hs, { x, y });
    i = Math.floor(n.y) * hs.w + Math.floor(n.x);
    if (d[i] < 0) return null;
  }
  if (d[i] === 0) return goal;
  // look a couple of steps ahead in a straight line, so kids don't zigzag along the grid
  let cx = i % hs.w, cy = (i - cx) / hs.w;
  let best: Pt = { x: cx + 0.5, y: cy + 0.5 };
  for (let s = 0; s < 3; s++) {
    let bi = -1, bd = d[cy * hs.w + cx];
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = (cy + b) * hs.w + cx + a;
      if (d[j] >= 0 && d[j] < bd) { bd = d[j]; bi = j; }
    }
    if (bi < 0) break;
    cx = bi % hs.w; cy = (bi - cx) / hs.w;
    const p = { x: cx + 0.5, y: cy + 0.5 };
    if (s === 0 || clearWalk(hs, x, y, p.x, p.y)) best = p; else break;
  }
  return best;
}

/** No walls between the two points (furniture doesn't block sight). */
export function lineClear(hs: House, x0: number, y0: number, x1: number, y1: number) {
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(len / 0.15);
  for (let k = 1; k < n; k++) {
    const f = k / n;
    if (tileAt(hs, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f) === WALL) return false;
  }
  return true;
}
function clearWalk(hs: House, x0: number, y0: number, x1: number, y1: number) {
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(len / 0.2);
  for (let k = 1; k <= n; k++) {
    const f = k / n, px = x0 + (x1 - x0) * f, py = y0 + (y1 - y0) * f;
    for (const [a, b] of [[RADIUS, 0], [-RADIUS, 0], [0, RADIUS], [0, -RADIUS]]) if (tileAt(hs, px + a, py + b) !== FLOOR) return false;
  }
  return true;
}

/** How far a ray goes before hitting a wall (for drawing flashlight cones). */
export function rayLen(hs: House, x: number, y: number, ang: number, max: number) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  for (let d = 0.1; d < max; d += 0.1) if (tileAt(hs, x + dx * d, y + dy * d) === WALL) return d;
  return max;
}

/** Moves a round body by (dx, dy), sliding along walls and furniture. */
export function moveBody(hs: House, b: { x: number; y: number }, dx: number, dy: number) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.2));
  for (let s = 0; s < steps; s++) {
    b.x += dx / steps; push(hs, b, true);
    b.y += dy / steps; push(hs, b, false);
  }
}
function push(hs: House, b: { x: number; y: number }, alongX: boolean) {
  const r = RADIUS;
  for (let j = Math.floor(b.y - r); j <= Math.floor(b.y + r); j++) for (let i = Math.floor(b.x - r); i <= Math.floor(b.x + r); i++) {
    if (tileAt(hs, i, j) === FLOOR) continue;
    const nx = Math.max(i, Math.min(b.x, i + 1)), ny = Math.max(j, Math.min(b.y, j + 1));
    if ((b.x - nx) ** 2 + (b.y - ny) ** 2 >= r * r) continue;
    if (alongX) b.x = b.x < i + 0.5 ? i - r - 1e-4 : i + 1 + r + 1e-4;
    else b.y = b.y < j + 0.5 ? j - r - 1e-4 : j + 1 + r + 1e-4;
  }
}
