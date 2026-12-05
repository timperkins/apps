// Map making for Catch it!: every city, field and cave is built from a seed, so it is the same each visit.
import { AREAS, rng, VILLAGER_NAMES, type AreaDef } from './data';
import { personLook, type PersonLook } from './art';

export const T = {
  grass: 0, path: 1, tree: 2, water: 3, flowers: 4, tall: 5, wall: 6, roof: 7, door: 8,
  floor: 9, rock: 10, boulder: 11, plaza: 12, fence: 13, sign: 14, crystal: 15,
} as const;
const SOLID = new Set<number>([T.tree, T.water, T.wall, T.roof, T.door, T.rock, T.boulder, T.fence, T.sign, T.crystal]);
export const isSolid = (t: number) => SOLID.has(t);

export interface Npc {
  id: string;
  name: string;
  x: number;
  y: number;
  dir: number;
  look: PersonLook;
  role: 'battler' | 'captain' | 'guard' | 'elder';
  lv: [number, number];
  size: number; // team size
}
export interface Building { kind: 'clinic' | 'shop' | 'house'; x: number; y: number; w: number; h: number; door: [number, number]; roof: string }
export interface Area {
  idx: number;
  def: AreaDef;
  w: number;
  h: number;
  tiles: Uint8Array;
  deco: Uint8Array; // random 0..255 per tile for small looks
  npcs: Npc[];
  buildings: Building[];
  west: [number, number] | null; // where you arrive from the west
  east: [number, number] | null;
  signs: { x: number; y: number; text: string }[];
}

const cache = new Map<number, Area>();
export function getArea(idx: number): Area {
  let a = cache.get(idx);
  if (!a) {
    a = build(idx);
    cache.set(idx, a);
  }
  return a;
}

function build(idx: number): Area {
  const def = AREAS[idx];
  const r = rng(1234 + idx * 7919);
  const w = def.kind === 'city' ? 34 : def.kind === 'field' ? 46 : 44;
  const h = def.kind === 'city' ? 22 : 26;
  const tiles = new Uint8Array(w * h);
  const deco = new Uint8Array(w * h);
  for (let i = 0; i < deco.length; i++) deco[i] = Math.floor(r() * 256);
  const a: Area = { idx, def, w, h, tiles, deco, npcs: [], buildings: [], west: null, east: null, signs: [] };
  const hasWest = idx > 0;
  const hasEast = idx < AREAS.length - 1;
  if (def.kind === 'city') buildCity(a, r, hasWest, hasEast);
  else if (def.kind === 'field') buildField(a, r, hasWest, hasEast);
  else buildCave(a, r);
  return a;
}

const set = (a: Area, x: number, y: number, t: number) => { if (x >= 0 && y >= 0 && x < a.w && y < a.h) a.tiles[y * a.w + x] = t; };
export const get = (a: Area, x: number, y: number) => (x < 0 || y < 0 || x >= a.w || y >= a.h ? T.tree : a.tiles[y * a.w + x]);

function border(a: Area, t: number) {
  for (let x = 0; x < a.w; x++) { set(a, x, 0, t); set(a, x, a.h - 1, t); }
  for (let y = 0; y < a.h; y++) { set(a, 0, y, t); set(a, a.w - 1, y, t); }
}
function openEdge(a: Area, side: 'w' | 'e', y: number, floor: number) {
  const x = side === 'w' ? 0 : a.w - 1;
  for (let dy = -1; dy <= 1; dy++) { set(a, x, y + dy, floor); set(a, side === 'w' ? 1 : a.w - 2, y + dy, floor); }
  if (side === 'w') a.west = [1, y];
  else a.east = [a.w - 2, y];
}

function npc(a: Area, r: () => number, n: number, x: number, y: number, role: Npc['role'], lv: [number, number], size: number): Npc {
  const seed = a.idx * 100 + n;
  const look = personLook(seed * 31 + 7);
  if (role === 'captain') look.captain = true;
  if (role === 'guard') { look.shirt = '#2d4f9f'; look.hat = '#1d2f5a'; }
  if (role === 'elder') { look.hair = '#e8e8e8'; look.shirt = '#8e6bbf'; }
  const name = role === 'captain' ? `Captain ${VILLAGER_NAMES[(seed * 7) % VILLAGER_NAMES.length]}` : role === 'guard' ? 'Gate Guard' : role === 'elder' ? 'Grandma Hazel' : VILLAGER_NAMES[(seed * 13 + Math.floor(r() * 5)) % VILLAGER_NAMES.length];
  const p: Npc = { id: `${a.idx}:${n}`, name, x, y, dir: 0, look, role, lv, size };
  a.npcs.push(p);
  return p;
}

function building(a: Area, kind: Building['kind'], x: number, y: number, bw: number, bh: number, roof: string) {
  const roofRows = Math.ceil(bh / 2);
  for (let dy = 0; dy < bh; dy++) for (let dx = 0; dx < bw; dx++) set(a, x + dx, y + dy, dy < roofRows ? T.roof : T.wall);
  const door: [number, number] = [x + Math.floor(bw / 2), y + bh - 1];
  set(a, door[0], door[1], T.door);
  set(a, door[0], door[1] + 1, T.path);
  a.buildings.push({ kind, x, y, w: bw, h: bh, door, roof });
}

function buildCity(a: Area, r: () => number, hasWest: boolean, hasEast: boolean) {
  const { w, h } = a;
  const c = a.def.index;
  a.tiles.fill(T.grass);
  border(a, T.tree);
  for (let x = 1; x < w - 1; x++) if (r() < 0.5) set(a, x, 1, T.tree);
  const my = 11;
  for (let x = 1; x < w - 1; x++) { set(a, x, my, T.path); set(a, x, my + 1, T.path); }
  for (let y = 7; y <= 15; y++) for (let x = 12; x <= 21; x++) set(a, x, y, T.plaza);
  set(a, 16, 9, T.water); set(a, 17, 9, T.water);
  for (let y = 2; y < h - 1; y++) { set(a, 16, y, get(a, 16, y) === T.water ? T.water : get(a, 16, y) === T.grass ? T.path : get(a, 16, y)); set(a, 17, y, get(a, 17, y) === T.grass ? T.path : get(a, 17, y)); }
  const roofs = a.def.palette.roof;
  building(a, 'clinic', 4, 3, 6, 4, '#e0533d');
  building(a, 'shop', 24, 3, 6, 4, '#3d7be0');
  building(a, 'house', 4, 15, 5, 4, roofs[0]);
  building(a, 'house', 10, 16, 4, 3, roofs[1]);
  building(a, 'house', 20, 16, 4, 3, roofs[2]);
  building(a, 'house', 25, 15, 5, 4, roofs[3]);
  // little paths to the doors
  for (const b of a.buildings) {
    const [dx, dy] = b.door;
    const dirY = dy < my ? 1 : -1;
    for (let y = dy + 1; y !== my + (dirY > 0 ? 0 : 1); y += dirY) if (get(a, dx, y) === T.grass) set(a, dx, y, T.path);
  }
  for (let y = 2; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (get(a, x, y) === T.grass && r() < 0.07) set(a, x, y, T.flowers);
  // fences round the bottom houses' yards
  for (let x = 2; x < 32; x++) if (get(a, x, 20) === T.grass) set(a, x, 20, r() < 0.8 ? T.fence : T.flowers);
  if (hasWest) openEdge(a, 'w', my, T.path);
  if (hasEast) openEdge(a, 'e', my, T.path);
  a.signs.push({ x: 11, y: 9, text: `Welcome to ${a.def.name}!` });
  set(a, 11, 9, T.sign);
  const lv = a.def.lv;
  const spots: [number, number][] = [[9, 9], [25, 9], [13, 14], [21, 7], [9, 13], [28, 13]];
  const count = Math.min(spots.length, 3 + Math.floor(c / 2));
  for (let i = 0; i < count; i++) {
    const [x, y] = spots[i];
    const p = npc(a, r, i, x, y, 'battler', lv, Math.min(5, 1 + Math.floor(r() * (2 + c * 0.6))));
    p.dir = Math.floor(r() * 4);
  }
  const cap = npc(a, r, 20, 18, 13, 'captain', [5 + 6 * c, 6 + 7 * c], Math.min(5, 2 + c));
  cap.dir = 0;
  if (c === 0) npc(a, r, 21, 14, 9, 'elder', [1, 1], 0).dir = 0;
  if (hasEast) npc(a, r, 22, w - 3, my - 1, 'guard', [1, 1], 0).dir = 1;
}

function blob(a: Area, r: () => number, cx: number, cy: number, rad: number, t: number, onlyOn: number[]) {
  for (let y = cy - rad; y <= cy + rad; y++)
    for (let x = cx - rad; x <= cx + rad; x++) {
      const d = Math.hypot(x - cx, (y - cy) * 1.2);
      if (d <= rad - r() * 1.2 && onlyOn.includes(get(a, x, y))) set(a, x, y, t);
    }
}

function walkPath(a: Area, r: () => number, from: [number, number], toX: number, toY: number, t: number, wide: number) {
  let [x, y] = from;
  while (x < toX) {
    for (let dy = 0; dy < wide; dy++) for (let dx = 0; dx < wide; dx++) set(a, x + dx, y + dy, t);
    const k = r();
    const wantY = toY + Math.round(Math.sin(x * 0.25) * 3);
    if (k < 0.55) x++;
    else if (y < wantY) y++;
    else if (y > wantY) y--;
    else y += r() < 0.5 ? 1 : -1;
    y = Math.max(2, Math.min(a.h - 3 - wide, y));
  }
  for (let dy = 0; dy < wide; dy++) for (let dx = 0; dx < wide + 1; dx++) set(a, x + dx, y + dy, t);
  return y;
}

function buildField(a: Area, r: () => number, hasWest: boolean, hasEast: boolean) {
  const { w, h } = a;
  a.tiles.fill(T.grass);
  border(a, T.tree);
  for (let i = 0; i < 9; i++) blob(a, r, 3 + Math.floor(r() * (w - 6)), 3 + Math.floor(r() * (h - 6)), 2 + Math.floor(r() * 3), T.tree, [T.grass]);
  for (let i = 0; i < 3; i++) blob(a, r, 5 + Math.floor(r() * (w - 10)), 4 + Math.floor(r() * (h - 8)), 2 + Math.floor(r() * 2), T.water, [T.grass, T.tree]);
  for (let i = 0; i < 8; i++) blob(a, r, 2 + Math.floor(r() * (w - 4)), 2 + Math.floor(r() * (h - 4)), 2 + Math.floor(r() * 3), T.tall, [T.grass]);
  for (let i = 0; i < w * h * 0.04; i++) {
    const x = 1 + Math.floor(r() * (w - 2)), y = 1 + Math.floor(r() * (h - 2));
    if (get(a, x, y) === T.grass) set(a, x, y, T.flowers);
  }
  const my = 12;
  walkPath(a, r, [1, my], w - 2, my, T.path, 2);
  // straighten the ends so the exits always line up
  for (let x = 1; x < 4; x++) { set(a, x, my, T.path); set(a, x, my + 1, T.path); }
  for (let x = w - 5; x < w - 1; x++) for (let y = 3; y < h - 3; y++) if (get(a, x, y) === T.path && y !== my && y !== my + 1) set(a, x, y, T.grass);
  for (let x = w - 6; x < w - 1; x++) { set(a, x, my, T.path); set(a, x, my + 1, T.path); }
  // connect any path gap near the end
  let lastY = my;
  for (let x = 1; x < w - 1; x++) {
    let found = -1;
    for (let y = 1; y < h - 1; y++) if (get(a, x, y) === T.path) { found = y; break; }
    if (found >= 0) {
      const step = found > lastY ? 1 : -1;
      for (let y = lastY; y !== found; y += step) set(a, x, y, T.path);
      lastY = found;
    }
  }
  if (hasWest) openEdge(a, 'w', my, T.path);
  if (hasEast) openEdge(a, 'e', my, T.path);
  a.signs.push({ x: 3, y: my - 2, text: a.def.name });
  set(a, 3, my - 2, T.sign);
  // two village people out on the trail
  const lv = a.def.lv;
  for (let n = 0; n < (a.def.index === 6 ? 3 : 2); n++) {
    const tx = Math.floor(w * (0.3 + n * 0.3));
    let ty = -1;
    for (let y = 2; y < h - 2; y++) if (get(a, tx, y) === T.path) { ty = y; break; }
    if (ty < 0) continue;
    const ny = get(a, tx, ty - 1) === T.path ? ty - 2 : ty - 1;
    if (ny < 1) continue;
    set(a, tx, ny, T.grass);
    const p = npc(a, r, n, tx, ny, 'battler', [lv[1], lv[1] + 2], 2 + Math.floor(r() * 2));
    p.dir = 0;
  }
}

function buildCave(a: Area, r: () => number) {
  const { w, h } = a;
  let g = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = x === 0 || y === 0 || x === w - 1 || y === h - 1 || r() < 0.46 ? 1 : 0;
  for (let it = 0; it < 4; it++) {
    const n = new Uint8Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) { n[y * w + x] = 1; continue; }
        let c = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) c += g[(y + dy) * w + x + dx];
        n[y * w + x] = c >= 5 ? 1 : 0;
      }
    g = n;
  }
  for (let i = 0; i < g.length; i++) a.tiles[i] = g[i] ? T.rock : T.floor;
  const my = 12;
  walkPath(a, r, [1, my], w - 2, my, T.floor, 2);
  for (let x = 1; x < 4; x++) { set(a, x, my, T.floor); set(a, x, my + 1, T.floor); }
  for (let x = w - 5; x < w - 1; x++) { set(a, x, my, T.floor); set(a, x, my + 1, T.floor); }
  // keep only the part you can reach from the west
  const seen = new Uint8Array(w * h);
  const q = [my * w + 1];
  seen[q[0]] = 1;
  while (q.length) {
    const i = q.pop()!;
    const x = i % w, y = Math.floor(i / w);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (!seen[j] && a.tiles[j] === T.floor) { seen[j] = 1; q.push(j); }
    }
  }
  for (let i = 0; i < a.tiles.length; i++) if (a.tiles[i] === T.floor && !seen[i]) a.tiles[i] = T.rock;
  border(a, T.rock);
  // one miner who wants to battle
  const tx = Math.floor(w / 2);
  for (let y = 2; y < h - 2; y++)
    if (get(a, tx, y) === T.floor && get(a, tx, y + 1) === T.floor && Math.abs(y - my) > 2) {
      const p = npc(a, r, 0, tx, y, 'battler', [a.def.lv[1], a.def.lv[1] + 2], 3);
      p.look.hat = '#f6c33a';
      p.name = `Miner ${p.name}`;
      break;
    }
  // boulders and crystals, never on the main tunnel
  for (let y = 1; y < h - 1; y++)
    for (let x = 4; x < w - 4; x++) {
      if (get(a, x, y) !== T.floor || Math.abs(y - my) < 3 || a.npcs.some((n) => Math.abs(n.x - x) + Math.abs(n.y - y) <= 2)) continue;
      const k = r();
      if (k < 0.025) set(a, x, y, T.crystal);
      else if (k < 0.05) set(a, x, y, T.boulder);
    }
  openEdge(a, 'w', my, T.floor);
  openEdge(a, 'e', my, T.floor);
}

/** Tiles a wild pet can stand on. */
export function canSpawn(a: Area, x: number, y: number) {
  const t = get(a, x, y);
  return t === T.grass || t === T.tall || t === T.flowers || t === T.floor;
}
