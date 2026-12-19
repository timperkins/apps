// The whole game world and its rules. No DOM here, so `npm run hits-check` can play it headless.
import {
  BASE_R, BOSSES, BOSS_FOR_WAVE, CELL, CORE, CORE_HP, DAY_LEN, ENEMIES, GRID, LAST_WAVE, MEGA_LEN, MINE_POS,
  PICKUP_WEAPONS, SHOP, UPGRADES, WEAPONS, WORLD, XP_NEED,
  type BossKind, type EnemyKind, type ShopId, type UpgradeId, type WeaponId,
} from './data';

export interface Building { x: number; y: number; w: number; h: number; hp: number; maxHp: number; alive: boolean; color: string; tall: number; hitT: number }
export type BlockKind = 'crate' | 'rock' | 'gem' | 'chest';
export interface Block { id: number; x: number; y: number; r: number; hp: number; maxHp: number; kind: BlockKind; hitT: number; spin: number }
export interface Enemy {
  id: number; kind: EnemyKind; boss?: BossKind; x: number; y: number; vx: number; vy: number; r: number;
  hp: number; maxHp: number; speed: number; dmg: number; gold: number; xp: number;
  burnT: number; burnDps: number; slowT: number; slow: number; hitT: number; atkT: number; specialT: number;
  target: 'core' | 'player' | 'soldier'; targetT: number; face: number; stuckT: number; stuckN: number; lastX: number; lastY: number;
  sawT: number; jumpT: number; jumpFrom?: { x: number; y: number }; jumpTo?: { x: number; y: number }; walk: number;
}
export type BulletKind = 'shell' | 'pellet' | 'flame' | 'rocket' | 'laser' | 'mini' | 'arrow' | 'cannonball' | 'acid' | 'ink' | 'bossfire' | 'dragonfire';
export interface Bullet {
  x: number; y: number; vx: number; vy: number; r: number; dmg: number; life: number; side: 'p' | 'e';
  kind: BulletKind; pierce: number; bounce: number; fire: number; ice: number; splash: number; hit: number[];
}
export type PickupKind = 'xp' | 'gold' | 'heart' | 'weapon';
export interface Pickup { x: number; y: number; vx: number; vy: number; kind: PickupKind; val: number; weapon?: WeaponId; t: number; pulled: boolean }
export interface Turret { x: number; y: number; cd: number; angle: number; hp: number; maxHp: number; hitT: number; recoil: number }
export interface Soldier { x: number; y: number; kind: 'knight' | 'archer'; hp: number; maxHp: number; cd: number; face: number; home: number; walk: number; hitT: number }
export interface Barricade { x: number; y: number; angle: number; hp: number; maxHp: number; hitT: number }
export interface Bomb { x: number; y: number }
export interface Dragon { angle: number; cd: number; x: number; y: number; color: string }

export interface Player {
  x: number; y: number; vx: number; vy: number; body: number; aim: number; r: number;
  hp: number; maxHp: number; dead: boolean; respawnT: number; cd: number; shots: number;
  weapon: WeaponId; ammo: number; level: number; xp: number; upg: Record<UpgradeId, number>;
  lastHurt: number; mega: number; megaT: number; invT: number; recoil: number; stompT: number; sawAngle: number;
}

export type SimEvent =
  | { t: 'shot'; x: number; y: number; a: number; w: WeaponId | 'rail' }
  | { t: 'hit'; x: number; y: number; c: string }
  | { t: 'boom'; x: number; y: number; r: number }
  | { t: 'kill'; x: number; y: number; kind: EnemyKind; r: number }
  | { t: 'block'; x: number; y: number; kind: BlockKind }
  | { t: 'mine'; x: number; y: number; v: number }
  | { t: 'crumble'; x: number; y: number; w: number; h: number; color: string }
  | { t: 'rail'; x1: number; y1: number; x2: number; y2: number; c: string }
  | { t: 'num'; x: number; y: number; v: number; c: string }
  | { t: 'pdead' } | { t: 'hurt' } | { t: 'core-hurt' }
  | { t: 'night'; sides: number[]; wave: number; boss: BossKind | null }
  | { t: 'dawn'; wave: number; bonus: number }
  | { t: 'boss'; kind: BossKind } | { t: 'boss-dead'; kind: BossKind; x: number; y: number }
  | { t: 'over' } | { t: 'won' }
  | { t: 'stomp'; x: number; y: number; r: number }
  | { t: 'pickup'; kind: PickupKind; weapon?: WeaponId }
  | { t: 'mega' } | { t: 'mega-end' } | { t: 'level' }
  | { t: 'swipe'; x: number; y: number; a: number }
  | { t: 'bossfx'; x: number; y: number; kind: 'leap' | 'breath' | 'ink' };

export interface Input { mx: number; my: number; aimX: number; aimY: number; fire: boolean; autoAim: boolean }

export interface SaveData {
  v: 1; wave: number; gold: number; core: number; level: number; xp: number; upg: Record<UpgradeId, number>;
  buys: Partial<Record<ShopId, number>>; towerTier: number; pickaxe: number; diggers: number;
  turrets: [number, number][]; barricades: [number, number, number][]; bombs: [number, number][];
  soldiers: ('knight' | 'archer')[]; dragons: number; dead: number[]; kills: number; endless: boolean; seed: number;
}

const BUILD_COLORS = ['#ef8a62', '#67a9cf', '#f7c95c', '#9ccc65', '#ba8fd6', '#f48fb1', '#4db6ac', '#ffb74d', '#90a4ae'];
const DRAGON_COLORS = ['#ff7043', '#ab47bc', '#26c6da', '#ffd54f'];
const SIDE_SPAWNS = 7;

/** Small seeded random so the city looks the same after Continue. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}

const dist2 = (ax: number, ay: number, bx: number, by: number) => (ax - bx) ** 2 + (ay - by) ** 2;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** Pushes a circle out of a rectangle. Returns true if it touched. */
function pushOutRect(o: { x: number; y: number }, r: number, b: { x: number; y: number; w: number; h: number }) {
  const cx = clamp(o.x, b.x, b.x + b.w), cy = clamp(o.y, b.y, b.y + b.h);
  let dx = o.x - cx, dy = o.y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return false;
  if (d2 > 0.0001) {
    const d = Math.sqrt(d2);
    o.x = cx + (dx / d) * r; o.y = cy + (dy / d) * r;
  } else {
    // center is inside: leave by the nearest side
    const l = o.x - b.x, rr = b.x + b.w - o.x, t = o.y - b.y, bt = b.y + b.h - o.y;
    const m = Math.min(l, rr, t, bt);
    if (m === l) o.x = b.x - r; else if (m === rr) o.x = b.x + b.w + r; else if (m === t) o.y = b.y - r; else o.y = b.y + b.h + r;
    dx = dy = 0;
  }
  return true;
}

function pushOutCircle(o: { x: number; y: number }, r: number, cx: number, cy: number, cr: number) {
  const dx = o.x - cx, dy = o.y - cy;
  const d2 = dx * dx + dy * dy, m = r + cr;
  if (d2 >= m * m) return false;
  const d = Math.sqrt(d2) || 0.01;
  o.x = cx + (dx / d) * m; o.y = cy + (dy / d) * m;
  return true;
}

/** Barricade = a short thick segment. */
const BAR_LEN = 60, BAR_R = 14;
function barEnds(b: Barricade) {
  const c = Math.cos(b.angle) * BAR_LEN, s = Math.sin(b.angle) * BAR_LEN;
  return [b.x - c, b.y - s, b.x + c, b.y + s] as const;
}
function closestOnSeg(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1, dy = y2 - y1;
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return [x1 + dx * t, y1 + dy * t] as const;
}

export class Sim {
  seed: number;
  t = 0;
  phase: 'day' | 'night' | 'over' = 'day';
  wave = 1;
  endless = false;
  won = false;
  dayT = DAY_LEN(1);
  spawnLeft = 0; spawnT = 0; spawnTotal = 0; bossToSpawn: BossKind | null = null; sides: number[] = [];
  gold = 40; goldF = 0;
  diggers = 0; pickaxe = 0; towerTier = 0;
  buys: Partial<Record<ShopId, number>> = {};
  core = { hp: CORE_HP, max: CORE_HP, hitT: 0 };
  mineHitT = 0;
  player: Player;
  buildings: Building[] = [];
  blocks: Block[] = [];
  enemies: Enemy[] = [];
  bullets: Bullet[] = [];
  pickups: Pickup[] = [];
  turrets: Turret[] = [];
  soldiers: Soldier[] = [];
  barricades: Barricade[] = [];
  bombs: Bomb[] = [];
  dragons: Dragon[] = [];
  events: SimEvent[] = [];
  pendingLevels = 0;
  kills = 0;
  bossesBeaten = 0;
  flow = new Int32Array(GRID * GRID);
  flowDirty = true;
  private flowT = 0;
  private nextId = 1;
  private blockT = 0;
  private rand: () => number;
  input: Input = { mx: 0, my: 0, aimX: CORE.x, aimY: CORE.y - 200, fire: false, autoAim: false };

  constructor(seed = Math.floor(Math.random() * 1e9)) {
    this.seed = seed;
    this.rand = rng(seed);
    this.player = this.newPlayer();
    this.makeCity();
    for (let i = 0; i < 150; i++) this.spawnBlock(true);
    this.recomputeFlow();
  }

  private newPlayer(): Player {
    const upg = {} as Record<UpgradeId, number>;
    for (const u of UPGRADES) upg[u.id] = 0;
    return {
      x: CORE.x, y: CORE.y + 150, vx: 0, vy: 0, body: -Math.PI / 2, aim: -Math.PI / 2, r: 24,
      hp: 100, maxHp: 100, dead: false, respawnT: 0, cd: 0, shots: 0, weapon: 'cannon', ammo: Infinity,
      level: 1, xp: 0, upg, lastHurt: -10, mega: 0, megaT: 0, invT: 0, recoil: 0, stompT: 0, sawAngle: 0,
    };
  }

  // ---------- the city ----------
  private makeCity() {
    const R = this.rand;
    const LOT = 400, ROAD = 55;
    for (let gx = 0; gx < 8; gx++) for (let gy = 0; gy < 8; gy++) {
      const lx = gx * LOT + ROAD, ly = gy * LOT + ROAD, ls = LOT - ROAD * 2;
      const cx = lx + ls / 2, cy = ly + ls / 2;
      if (Math.hypot(cx - CORE.x, cy - CORE.y) < 660) continue; // the base plaza
      const roll = R();
      if (roll < 0.62) {
        const split = R() < 0.35 ? 1 : R() < 0.6 ? 2 : 4;
        const pad = 14;
        const parts: [number, number, number, number][] =
          split === 1 ? [[lx, ly, ls, ls]]
            : split === 2 ? (R() < 0.5 ? [[lx, ly, ls / 2, ls], [lx + ls / 2, ly, ls / 2, ls]] : [[lx, ly, ls, ls / 2], [lx, ly + ls / 2, ls, ls / 2]])
              : [[lx, ly, ls / 2, ls / 2], [lx + ls / 2, ly, ls / 2, ls / 2], [lx, ly + ls / 2, ls / 2, ls / 2], [lx + ls / 2, ly + ls / 2, ls / 2, ls / 2]];
        for (const [px, py, pw, ph] of parts) {
          if (split === 4 && R() < 0.2) continue;
          const w = pw - pad * 2 - R() * 30, h = ph - pad * 2 - R() * 30;
          const hp = Math.round(w * h * 0.05);
          this.buildings.push({
            x: px + pad, y: py + pad, w, h, hp, maxHp: hp, alive: true,
            color: BUILD_COLORS[Math.floor(R() * BUILD_COLORS.length)], tall: 1 + Math.floor(R() * 3), hitT: 0,
          });
        }
      }
    }
  }

  private freeSpot(r: number, minFromCore: number, tries = 30): { x: number; y: number } | null {
    for (let i = 0; i < tries; i++) {
      const x = 60 + Math.random() * (WORLD - 120), y = 60 + Math.random() * (WORLD - 120);
      if (Math.hypot(x - CORE.x, y - CORE.y) < minFromCore) continue;
      if (this.buildings.some((b) => b.alive && x > b.x - r - 8 && x < b.x + b.w + r + 8 && y > b.y - r - 8 && y < b.y + b.h + r + 8)) continue;
      if (this.blocks.some((b) => dist2(x, y, b.x, b.y) < (r + b.r + 10) ** 2)) continue;
      if (!this.player.dead && dist2(x, y, this.player.x, this.player.y) < 500 * 500 && this.blocks.length > 20) continue;
      return { x, y };
    }
    return null;
  }

  private spawnBlock(initial = false) {
    const roll = Math.random();
    const chests = this.blocks.filter((b) => b.kind === 'chest').length;
    const kind: BlockKind = chests < 9 && roll < 0.08 ? 'chest' : roll < 0.12 ? 'gem' : roll < 0.4 ? 'rock' : 'crate';
    const r = kind === 'rock' ? 24 : kind === 'gem' ? 22 : kind === 'chest' ? 20 : 18;
    const spot = this.freeSpot(r, BASE_R - 40);
    if (!spot) return;
    const hp = kind === 'crate' ? 26 : kind === 'rock' ? 80 : kind === 'gem' ? 160 : 45;
    const scale = 1 + (this.wave - 1) * 0.08;
    this.blocks.push({ id: this.nextId++, ...spot, r, hp: hp * scale, maxHp: hp * scale, kind, hitT: 0, spin: Math.random() * 6.28 });
  }

  // ---------- flow field toward the core ----------
  private recomputeFlow() {
    const f = this.flow;
    f.fill(-1);
    const blocked = new Uint8Array(GRID * GRID);
    for (const b of this.buildings) {
      if (!b.alive) continue;
      const x0 = Math.max(0, Math.floor((b.x - 6) / CELL)), x1 = Math.min(GRID - 1, Math.floor((b.x + b.w + 6) / CELL));
      const y0 = Math.max(0, Math.floor((b.y - 6) / CELL)), y1 = Math.min(GRID - 1, Math.floor((b.y + b.h + 6) / CELL));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) blocked[y * GRID + x] = 1;
    }
    const q = new Int32Array(GRID * GRID);
    let h = 0, tl = 0;
    const start = Math.floor(CORE.y / CELL) * GRID + Math.floor(CORE.x / CELL);
    f[start] = 0; q[tl++] = start;
    while (h < tl) {
      const c = q[h++], cx = c % GRID, cy = (c / GRID) | 0, d = f[c] + 1;
      if (cx > 0 && f[c - 1] < 0 && !blocked[c - 1]) { f[c - 1] = d; q[tl++] = c - 1; }
      if (cx < GRID - 1 && f[c + 1] < 0 && !blocked[c + 1]) { f[c + 1] = d; q[tl++] = c + 1; }
      if (cy > 0 && f[c - GRID] < 0 && !blocked[c - GRID]) { f[c - GRID] = d; q[tl++] = c - GRID; }
      if (cy < GRID - 1 && f[c + GRID] < 0 && !blocked[c + GRID]) { f[c + GRID] = d; q[tl++] = c + GRID; }
    }
    this.flowDirty = false;
  }

  /** Direction toward the core along the roads. */
  private flowDir(x: number, y: number): [number, number] {
    const cx = clamp(Math.floor(x / CELL), 0, GRID - 1), cy = clamp(Math.floor(y / CELL), 0, GRID - 1);
    const here = this.flow[cy * GRID + cx];
    if (here < 0) {
      // Pushed into a wall cell: head for the closest open cell nearby.
      for (let r = 1; r <= 4; r++) {
        let bv = 1e9, bx2 = 0, by2 = 0;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
          const v = this.flow[ny * GRID + nx];
          if (v >= 0 && v + Math.hypot(dx, dy) * 2 < bv) { bv = v + Math.hypot(dx, dy) * 2; bx2 = nx; by2 = ny; }
        }
        if (bv < 1e9) {
          const tx = (bx2 + 0.5) * CELL - x, ty = (by2 + 0.5) * CELL - y, d = Math.hypot(tx, ty) || 1;
          return [tx / d, ty / d];
        }
      }
    }
    let best = here < 0 ? 1e9 : here, bx = 0, by = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      const v = this.flow[ny * GRID + nx];
      if (v < 0) continue;
      if (dx && dy && (this.flow[cy * GRID + nx] < 0 || this.flow[ny * GRID + cx] < 0)) continue; // no corner cutting
      const score = v + (dx && dy ? 0.4 : 0);
      if (score < best) { best = score; bx = dx; by = dy; }
    }
    if (!bx && !by) { const a = Math.atan2(CORE.y - y, CORE.x - x); return [Math.cos(a), Math.sin(a)]; }
    const tx = (cx + bx + 0.5) * CELL - x, ty = (cy + by + 0.5) * CELL - y;
    const d = Math.hypot(tx, ty) || 1;
    return [tx / d, ty / d];
  }

  // ---------- money ----------
  goldMult() { return 1 + this.player.upg.treasure * 0.25; }
  addGold(v: number) { this.gold += v; }
  income() { return this.diggers * 1 + this.dragons.length * 5; }
  minePower() { return (2 + this.pickaxe * 2) * this.goldMult(); }
  price(id: ShopId) {
    const d = SHOP.find((s) => s.id === id)!;
    return Math.round(d.base * Math.pow(d.grow, this.buys[id] ?? 0));
  }
  soldOut(id: ShopId) {
    const d = SHOP.find((s) => s.id === id)!;
    if (id === 'turret') return this.turrets.length >= (d.max ?? 99);
    if (id === 'barricade') return this.barricades.length >= (d.max ?? 99);
    if (id === 'bomb') return this.bombs.length >= (d.max ?? 99);
    if (id === 'dragon') return this.dragons.length >= (d.max ?? 99);
    if (id === 'knights' || id === 'archers') return this.soldiers.filter((s) => s.kind === (id === 'knights' ? 'knight' : 'archer')).length >= 3 * (d.max ?? 99);
    if (id === 'repair') return this.core.hp >= this.core.max;
    return d.max !== undefined && (this.buys[id] ?? 0) >= d.max;
  }
  /** Returns a reason it can't be bought, or null if it was bought. */
  buy(id: ShopId): string | null {
    if (this.phase === 'over') return 'The game is over.';
    if (this.soldOut(id)) return id === 'repair' ? 'The core is already fixed.' : 'You have the most you can.';
    const cost = this.price(id);
    if (this.gold < cost) return `You need ${cost - Math.floor(this.gold)} more gold.`;
    const p = this.player;
    const placed = id === 'turret' || id === 'barricade' || id === 'bomb';
    if (placed) {
      if (p.dead) return 'Wait until your tank is back.';
      if (Math.hypot(p.x - CORE.x, p.y - CORE.y) > BASE_R) return 'Drive inside the base ring first. It goes where your tank is.';
      if (dist2(p.x, p.y, CORE.x, CORE.y) < (CORE.r + 50) ** 2 || dist2(p.x, p.y, MINE_POS.x, MINE_POS.y) < (MINE_POS.r + 46) ** 2) return 'Too close to the core or the mine.';
      if (id === 'turret' && this.turrets.some((t) => dist2(t.x, t.y, p.x, p.y) < 60 * 60)) return 'Too close to another turret.';
    }
    this.gold -= cost;
    this.buys[id] = (this.buys[id] ?? 0) + 1;
    switch (id) {
      case 'turret': this.addTurret(p.x, p.y); this.player.y += 0; break;
      case 'towers': this.towerTier++; for (const t of this.turrets) { t.maxHp += 150; t.hp = t.maxHp; } break;
      case 'barricade': {
        const a = Math.atan2(p.y - CORE.y, p.x - CORE.x) + Math.PI / 2;
        this.barricades.push({ x: p.x, y: p.y, angle: a, hp: 420, maxHp: 420, hitT: 0 });
        break;
      }
      case 'bomb': this.bombs.push({ x: p.x, y: p.y }); break;
      case 'knights': case 'archers':
        for (let i = 0; i < 3; i++) this.addSoldier(id === 'knights' ? 'knight' : 'archer');
        break;
      case 'repair': this.core.hp = Math.min(this.core.max, this.core.hp + 300); break;
      case 'digger': this.diggers++; break;
      case 'pickaxe': this.pickaxe++; break;
      case 'dragon': this.addDragon(); break;
    }
    return null;
  }
  private addTurret(x: number, y: number) {
    const hp = 320 + this.towerTier * 150;
    this.turrets.push({ x, y, cd: 0, angle: -Math.PI / 2, hp, maxHp: hp, hitT: 0, recoil: 0 });
    // Nudge the tank off the turret so it doesn't get stuck on it.
    const a = Math.atan2(this.player.y - CORE.y, this.player.x - CORE.x);
    this.player.x += Math.cos(a) * 50; this.player.y += Math.sin(a) * 50;
  }
  private addSoldier(kind: 'knight' | 'archer') {
    const hp = kind === 'knight' ? 160 : 70;
    const a = Math.random() * Math.PI * 2;
    this.soldiers.push({ x: CORE.x + Math.cos(a) * 90, y: CORE.y + Math.sin(a) * 90, kind, hp, maxHp: hp, cd: 0, face: a, home: Math.random() * Math.PI * 2, walk: 0, hitT: 0 });
  }
  private addDragon() {
    const i = this.dragons.length;
    this.dragons.push({ angle: (i / 4) * Math.PI * 2, cd: 0, x: CORE.x, y: CORE.y, color: DRAGON_COLORS[i % 4] });
  }

  // ---------- leveling ----------
  xpNeed() { return XP_NEED(this.player.level); }
  addXp(v: number) {
    const p = this.player;
    p.xp += v * (1 + p.upg.magnet * 0.15);
    while (p.xp >= XP_NEED(p.level)) {
      p.xp -= XP_NEED(p.level);
      p.level++;
      this.pendingLevels++;
      this.events.push({ t: 'level' });
    }
  }
  rollChoices(): UpgradeId[] {
    const open = UPGRADES.filter((u) => this.player.upg[u.id] < u.max).map((u) => u.id);
    for (let i = open.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [open[i], open[j]] = [open[j], open[i]]; }
    return open.slice(0, 3);
  }
  choose(id: UpgradeId | null) {
    if (this.pendingLevels <= 0) return;
    this.pendingLevels--;
    const p = this.player;
    if (!id) { p.hp = p.maxHp; this.addGold(25 * this.goldMult()); return; } // everything is maxed
    p.upg[id]++;
    if (id === 'armor') { p.maxHp += 35; p.hp += 35; }
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.25);
  }

  // ---------- phases ----------
  startNight() {
    if (this.phase !== 'day') return;
    // Leaving early pays a little.
    const early = Math.floor(this.dayT);
    if (early > 3) this.addGold(early * this.goldMult());
    this.phase = 'night';
    const w = this.wave;
    this.spawnTotal = this.spawnLeft = Math.round(8 + w * 5 + w * w * 0.35);
    this.spawnT = 1.5;
    this.bossToSpawn = BOSS_FOR_WAVE(w);
    const s1 = Math.floor(Math.random() * 4);
    this.sides = w < 3 ? [s1] : w < 8 ? [s1, (s1 + 1 + Math.floor(Math.random() * 3)) % 4] : [0, 1, 2, 3].filter(() => Math.random() < 0.8);
    if (!this.sides.length) this.sides = [s1];
    this.events.push({ t: 'night', sides: this.sides, wave: w, boss: this.bossToSpawn });
  }

  private dawn() {
    const bonus = Math.round((20 + this.wave * 8) * this.goldMult());
    this.addGold(bonus);
    if (this.wave === LAST_WAVE && !this.won) { this.won = true; this.events.push({ t: 'won' }); }
    this.wave++;
    this.phase = 'day';
    this.dayT = DAY_LEN(this.wave);
    for (const s of this.soldiers) s.hp = s.maxHp;
    this.events.push({ t: 'dawn', wave: this.wave, bonus });
  }

  private spawnPoint(side: number): { x: number; y: number } {
    const k = 1 + Math.floor(Math.random() * SIDE_SPAWNS);
    const along = k * 400 + (Math.random() - 0.5) * 60;
    const edge = 30;
    if (side === 0) return { x: along, y: edge };
    if (side === 1) return { x: WORLD - edge, y: along };
    if (side === 2) return { x: along, y: WORLD - edge };
    return { x: edge, y: along };
  }

  private hpMult() { const w = this.wave - 1; return 1 + w * 0.24 + w * w * 0.022; }

  spawnEnemy(kind: EnemyKind, at: { x: number; y: number }, boss?: BossKind) {
    let e: Enemy;
    const base = { id: this.nextId++, x: at.x, y: at.y, vx: 0, vy: 0, burnT: 0, burnDps: 0, slowT: 0, slow: 0, hitT: 0, atkT: 0, specialT: 3, target: 'core' as const, targetT: 0, face: 0, stuckT: 0, stuckN: 0, lastX: at.x, lastY: at.y, sawT: 0, jumpT: 0, walk: Math.random() * 10 };
    if (kind === 'boss' && boss) {
      const d = BOSSES[boss];
      const hp = d.hp * (this.endless ? 1 + (this.wave - LAST_WAVE) * 0.25 : 1);
      e = { ...base, kind, boss, r: 78, hp, maxHp: hp, speed: 46, dmg: 60, gold: 300, xp: 220 };
    } else {
      const d = ENEMIES[kind as Exclude<EnemyKind, 'boss'>];
      const hp = d.hp * this.hpMult();
      e = { ...base, kind, r: d.r, hp, maxHp: hp, speed: d.speed * (1 + Math.min(0.35, (this.wave - 1) * 0.015)) * (0.9 + Math.random() * 0.2), dmg: d.dmg * (1 + (this.wave - 1) * 0.06), gold: d.gold, xp: d.xp };
    }
    this.enemies.push(e);
    return e;
  }

  private pickKind(): Exclude<EnemyKind, 'boss'> {
    const w = this.wave;
    const pool: [Exclude<EnemyKind, 'boss'>, number][] = [['walker', 10]];
    if (w >= ENEMIES.runner.from) pool.push(['runner', 4 + w * 0.3]);
    if (w >= ENEMIES.spitter.from) pool.push(['spitter', 2 + w * 0.15]);
    if (w >= ENEMIES.brute.from) pool.push(['brute', 1 + w * 0.15]);
    if (w >= ENEMIES.boomer.from) pool.push(['boomer', 1.5 + w * 0.1]);
    let tot = 0; for (const [, n] of pool) tot += n;
    let r = Math.random() * tot;
    for (const [k, n] of pool) { r -= n; if (r <= 0) return k; }
    return 'walker';
  }

  // ---------- the main step ----------
  update(dt: number) {
    if (this.phase === 'over') { this.updateFx(dt); return; }
    this.t += dt;
    const p = this.player;

    if (this.flowDirty) { this.flowT -= dt; if (this.flowT <= 0) { this.recomputeFlow(); this.flowT = 0.4; } }

    // income from diggers and dragons
    this.goldF += this.income() * this.goldMult() * dt;
    if (this.goldF >= 1) { const g = Math.floor(this.goldF); this.goldF -= g; this.addGold(g); }

    if (this.phase === 'day') {
      this.dayT -= dt;
      this.blockT -= dt;
      if (this.blockT <= 0 && this.blocks.length < 150) { this.spawnBlock(); this.blockT = 0.5; }
      if (this.dayT <= 0) this.startNight();
    } else if (this.phase === 'night') {
      this.blockT -= dt;
      if (this.blockT <= 0 && this.blocks.length < 110) { this.spawnBlock(); this.blockT = 1.5; }
      if (this.spawnLeft > 0) {
        this.spawnT -= dt;
        while (this.spawnT <= 0 && this.spawnLeft > 0) {
          const side = this.sides[Math.floor(Math.random() * this.sides.length)];
          const at = this.spawnPoint(side);
          const groups = 1 + Math.floor(Math.random() * Math.min(4, 1 + this.wave / 4));
          for (let i = 0; i < groups && this.spawnLeft > 0; i++) {
            this.spawnEnemy(this.pickKind(), { x: at.x + (Math.random() - 0.5) * 50, y: at.y + (Math.random() - 0.5) * 50 });
            this.spawnLeft--;
          }
          this.spawnT += (24 / this.spawnTotal) * groups;
          if (this.bossToSpawn && this.spawnLeft <= this.spawnTotal * 0.55) {
            const kind = this.bossToSpawn; this.bossToSpawn = null;
            this.spawnEnemy('boss', this.spawnPoint(side), kind);
            this.events.push({ t: 'boss', kind });
          }
        }
      } else if (!this.bossToSpawn && this.enemies.length === 0) this.dawn();
    }

    this.updatePlayer(dt);
    this.updateEnemies(dt);
    this.updateTurrets(dt);
    this.updateSoldiers(dt);
    this.updateDragons(dt);
    this.updateBullets(dt);
    this.updatePickups(dt);
    this.updateBombs();
    this.updateFx(dt);
  }

  private updateFx(dt: number) {
    for (const b of this.blocks) b.hitT = Math.max(0, b.hitT - dt);
    for (const b of this.buildings) b.hitT = Math.max(0, b.hitT - dt);
    this.core.hitT = Math.max(0, this.core.hitT - dt);
    this.mineHitT = Math.max(0, this.mineHitT - dt);
  }

  speed() { const p = this.player; return p.megaT > 0 ? 300 : 230 * (1 + p.upg.treads * 0.14); }

  private updatePlayer(dt: number) {
    const p = this.player, inp = this.input;
    p.recoil = Math.max(0, p.recoil - dt * 8);
    p.invT = Math.max(0, p.invT - dt);
    if (p.dead) {
      p.respawnT -= dt;
      if (p.respawnT <= 0) {
        p.dead = false; p.hp = p.maxHp; p.x = CORE.x; p.y = CORE.y + 140; p.vx = p.vy = 0; p.invT = 2.5;
      }
      return;
    }
    const mega = p.megaT > 0;
    if (mega) {
      p.megaT -= dt;
      p.r = 62;
      if (p.megaT <= 0) { p.megaT = 0; p.r = 24; this.events.push({ t: 'mega-end' }); this.unstick(p, 24); }
    }
    // healing
    const regen = 2 + p.upg.armor * 1.5;
    if (this.t - p.lastHurt > 3) p.hp = Math.min(p.maxHp, p.hp + regen * dt);
    if (dist2(p.x, p.y, CORE.x, CORE.y) < 240 * 240) p.hp = Math.min(p.maxHp, p.hp + 8 * dt); // the core heals you

    // move
    let mx = inp.mx, my = inp.my;
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    const sp = this.speed();
    const k = 1 - Math.exp(-dt * 10);
    p.vx += (mx * sp - p.vx) * k;
    p.vy += (my * sp - p.vy) * k;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (ml > 0.15) {
      const want = Math.atan2(my, mx);
      let d = want - p.body;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      // tanks can drive backwards, so turn to the closest end
      if (Math.abs(d) > Math.PI / 2 && !mega) d = d > 0 ? d - Math.PI : d + Math.PI;
      p.body += clamp(d, -dt * 8, dt * 8);
    }
    // collide
    if (mega) {
      for (const b of this.buildings) {
        if (!b.alive) continue;
        if (b.x < p.x + p.r && b.x + b.w > p.x - p.r && b.y < p.y + p.r && b.y + b.h > p.y - p.r) this.hurtBuilding(b, 500 * dt, true);
      }
    } else {
      for (const b of this.buildings) if (b.alive) pushOutRect(p, p.r, b);
      for (const b of this.blocks) pushOutCircle(p, p.r, b.x, b.y, b.r);
      for (const t of this.turrets) pushOutCircle(p, p.r, t.x, t.y, 22);
    }
    pushOutCircle(p, p.r, CORE.x, CORE.y, CORE.r);
    pushOutCircle(p, p.r, MINE_POS.x, MINE_POS.y, MINE_POS.r);
    p.x = clamp(p.x, p.r, WORLD - p.r); p.y = clamp(p.y, p.r, WORLD - p.r);

    // aim
    let fire = inp.fire;
    let ax = inp.aimX, ay = inp.aimY;
    if (inp.autoAim) {
      const range = mega ? 260 : 480;
      const tgt = this.nearestThing(p.x, p.y, range);
      if (tgt) { ax = tgt.x; ay = tgt.y; fire = true; } else fire = fire && false;
    }
    p.aim = Math.atan2(ay - p.y, ax - p.x);

    // grinder saws
    if (p.upg.grinder > 0) {
      p.sawAngle += dt * 4.2;
      const n = p.upg.grinder, R = p.r + 46;
      for (let i = 0; i < n; i++) {
        const a = p.sawAngle + (i / n) * Math.PI * 2;
        const sx = p.x + Math.cos(a) * R, sy = p.y + Math.sin(a) * R;
        for (const e of this.enemies) {
          if (e.sawT > this.t || dist2(sx, sy, e.x, e.y) > (16 + e.r) ** 2) continue;
          e.sawT = this.t + 0.18;
          this.hurtEnemy(e, 9 + n * 2, '#cfd8dc');
        }
        for (const b of this.blocks) if (dist2(sx, sy, b.x, b.y) < (16 + b.r) ** 2) this.hurtBlock(b, 30 * dt);
      }
    }

    // mega stomps
    if (mega) {
      p.stompT -= dt;
      if (p.stompT <= 0) { p.stompT = 0.55; this.areaDamage(p.x, p.y, 100, 30, 'p'); this.events.push({ t: 'stomp', x: p.x, y: p.y, r: 100 }); }
    }

    // shoot
    p.cd -= dt;
    if (fire && p.cd <= 0) this.shoot(mega);
  }

  /** After Mega Mode ends inside a building's spot, move out. */
  private unstick(o: { x: number; y: number }, r: number) {
    for (let i = 0; i < 4; i++) for (const b of this.buildings) if (b.alive) pushOutRect(o, r, b);
  }

  private nearestThing(x: number, y: number, range: number): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null, bd = range * range;
    for (const e of this.enemies) { const d = dist2(x, y, e.x, e.y) - e.r * e.r; if (d < bd) { bd = d; best = e; } }
    if (best) return best;
    bd = Math.min(range, 300) ** 2;
    for (const b of this.blocks) { const d = dist2(x, y, b.x, b.y); if (d < bd) { bd = d; best = b; } }
    if (!best && dist2(x, y, MINE_POS.x, MINE_POS.y) < 260 * 260) best = MINE_POS;
    return best;
  }

  private shoot(mega: boolean) {
    const p = this.player, u = p.upg;
    const a = p.aim;
    const dmgMult = 1 + u.big * 0.3;
    const rateMult = Math.pow(1.22, u.rapid);
    const fire = u.fire > 0 ? 8 + u.fire * 6 : 0;
    const ice = u.ice > 0 ? Math.min(0.7, (u.ice) * 0.18) : 0;
    const mk = (ang: number, kind: BulletKind, speed: number, dmg: number, r: number, life: number, extra: Partial<Bullet> = {}) => {
      const ox = p.x + Math.cos(a) * (p.r + 10), oy = p.y + Math.sin(a) * (p.r + 10);
      this.bullets.push({ x: ox, y: oy, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r, dmg, life, side: 'p', kind, pierce: u.pierce, bounce: u.ricochet, fire, ice, splash: 0, hit: [], ...extra });
    };
    if (mega) {
      // a giant claw swipe
      p.cd = 0.32;
      const sx = p.x + Math.cos(a) * 95, sy = p.y + Math.sin(a) * 95;
      this.areaDamage(sx, sy, 105, 70 * dmgMult, 'p');
      for (const b of this.buildings) {
        if (!b.alive) continue;
        const cx = clamp(sx, b.x, b.x + b.w), cy = clamp(sy, b.y, b.y + b.h);
        if (dist2(sx, sy, cx, cy) < 105 * 105) this.hurtBuilding(b, 260, true);
      }
      this.events.push({ t: 'swipe', x: sx, y: sy, a });
      return;
    }
    const w = p.weapon;
    p.shots++;
    const railEvery = u.rail > 0 ? 7 - u.rail : 0;
    if (railEvery && p.shots % railEvery === 0) {
      this.rail(p.x, p.y, a, 950, 60 * dmgMult, '#7ab8ff', 'p');
      p.cd = 1 / (WEAPONS[w].rate * (w === 'cannon' ? rateMult : 1));
      p.recoil = 1;
      this.events.push({ t: 'shot', x: p.x, y: p.y, a, w: 'rail' });
      return;
    }
    const n = 1 + u.multi;
    const spreadFor = (i: number, total: number, gap: number) => (i - (total - 1) / 2) * gap;
    switch (w) {
      case 'cannon':
        for (let i = 0; i < n; i++) mk(a + spreadFor(i, n, 0.13), 'shell', 760, 15 * dmgMult, 6 + u.big, 0.85);
        break;
      case 'shotgun':
        for (let i = 0; i < 7 + u.multi * 2; i++) mk(a + (Math.random() - 0.5) * 0.6, 'pellet', 700 + Math.random() * 200, 11 * dmgMult, 5, 0.45);
        break;
      case 'flamer':
        mk(a + (Math.random() - 0.5) * 0.35, 'flame', 430 + Math.random() * 80, 7 * dmgMult, 14, 0.42, { pierce: 99, fire: Math.max(fire, 14), bounce: 0 });
        break;
      case 'bazooka':
        for (let i = 0; i < Math.min(3, n); i++) mk(a + spreadFor(i, Math.min(3, n), 0.16), 'rocket', 560, 30 * dmgMult, 9, 1.4, { splash: 120, pierce: 0, bounce: 0 });
        break;
      case 'laser':
        for (let i = 0; i < Math.min(3, n); i++) mk(a + spreadFor(i, Math.min(3, n), 0.08), 'laser', 1400, 22 * dmgMult, 5, 0.6, { pierce: 99 });
        break;
      case 'minigun':
        mk(a + (Math.random() - 0.5) * 0.18, 'mini', 900, 8 * dmgMult, 4, 0.7);
        break;
    }
    p.cd = 1 / (WEAPONS[w].rate * (w === 'cannon' ? rateMult : 1 + u.rapid * 0.1));
    p.recoil = w === 'flamer' || w === 'minigun' ? 0.3 : 1;
    this.events.push({ t: 'shot', x: p.x, y: p.y, a, w });
    if (w !== 'cannon') {
      p.ammo--;
      if (p.ammo <= 0) { p.weapon = 'cannon'; p.ammo = Infinity; }
    }
  }

  /** A rail beam: hits every enemy on the line, stops at buildings. */
  private rail(x: number, y: number, a: number, len: number, dmg: number, c: string, side: 'p' | 'e') {
    const dx = Math.cos(a), dy = Math.sin(a);
    // stop at the first building
    let end = len;
    for (let s = 0; s < len; s += 20) {
      const px = x + dx * s, py = y + dy * s;
      if (this.buildings.some((b) => b.alive && px > b.x && px < b.x + b.w && py > b.y && py < b.y + b.h)) { end = s; break; }
    }
    const x2 = x + dx * end, y2 = y + dy * end;
    if (side === 'p') {
      for (const e of [...this.enemies]) {
        const [cx, cy] = closestOnSeg(e.x, e.y, x, y, x2, y2);
        if (dist2(cx, cy, e.x, e.y) < (e.r + 12) ** 2) this.hurtEnemy(e, dmg, c);
      }
      for (const b of [...this.blocks]) {
        const [cx, cy] = closestOnSeg(b.x, b.y, x, y, x2, y2);
        if (dist2(cx, cy, b.x, b.y) < (b.r + 10) ** 2) this.hurtBlock(b, dmg);
      }
    }
    this.events.push({ t: 'rail', x1: x, y1: y, x2, y2, c });
  }

  // ---------- damage ----------
  hurtEnemy(e: Enemy, dmg: number, c = '#fff') {
    if (e.hp <= 0) return;
    e.hp -= dmg;
    e.hitT = 0.12;
    this.events.push({ t: 'num', x: e.x, y: e.y - e.r, v: dmg, c });
    if (e.hp <= 0) this.killEnemy(e);
  }

  private killEnemy(e: Enemy) {
    const i = this.enemies.indexOf(e);
    if (i >= 0) this.enemies.splice(i, 1);
    this.kills++;
    const p = this.player;
    if (p.megaT <= 0) p.mega = Math.min(100, p.mega + (e.kind === 'boss' ? 100 : e.kind === 'brute' ? 6 : 2.2));
    this.events.push({ t: 'kill', x: e.x, y: e.y, kind: e.kind, r: e.r });
    if (e.kind === 'boomer') this.explode(e.x, e.y, 110, 40, 'e');
    // drops
    const gems = e.kind === 'boss' ? 30 : Math.max(1, Math.round(e.xp / 5));
    for (let k = 0; k < gems; k++) this.drop(e.x, e.y, 'xp', e.xp / gems);
    const coins = e.kind === 'boss' ? 30 : e.gold;
    for (let k = 0; k < coins; k++) this.drop(e.x, e.y, 'gold', (e.gold * (e.kind === 'boss' ? 10 : 1)) / coins);
    if (Math.random() < (e.kind === 'brute' ? 0.2 : 0.03)) this.drop(e.x, e.y, 'heart', 30);
    if (e.kind === 'boss' && e.boss) {
      this.bossesBeaten++;
      this.events.push({ t: 'boss-dead', kind: e.boss, x: e.x, y: e.y });
      this.drop(e.x, e.y, 'weapon', 0, PICKUP_WEAPONS[Math.floor(Math.random() * PICKUP_WEAPONS.length)]);
    }
  }

  private drop(x: number, y: number, kind: PickupKind, val: number, weapon?: WeaponId) {
    const a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 140;
    this.pickups.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, kind, val, weapon, t: 0, pulled: false });
  }

  hurtBlock(b: Block, dmg: number) {
    if (b.hp <= 0) return;
    b.hp -= dmg; b.hitT = 0.1;
    if (b.hp > 0) return;
    this.blocks.splice(this.blocks.indexOf(b), 1);
    this.events.push({ t: 'block', x: b.x, y: b.y, kind: b.kind });
    const p = this.player;
    if (p.megaT <= 0) p.mega = Math.min(100, p.mega + 0.6);
    const xp = b.kind === 'crate' ? 4 : b.kind === 'rock' ? 10 : b.kind === 'gem' ? 32 : 6;
    const n = b.kind === 'gem' ? 6 : b.kind === 'rock' ? 2 : 1;
    for (let k = 0; k < n; k++) this.drop(b.x, b.y, 'xp', xp / n);
    if (b.kind === 'gem') for (let k = 0; k < 5; k++) this.drop(b.x, b.y, 'gold', 3);
    if (b.kind === 'rock') this.drop(b.x, b.y, 'gold', 2);
    if (b.kind === 'crate' && Math.random() < 0.3) this.drop(b.x, b.y, 'gold', 2);
    if (b.kind === 'chest') {
      this.drop(b.x, b.y, 'weapon', 0, PICKUP_WEAPONS[Math.floor(Math.random() * PICKUP_WEAPONS.length)]);
      for (let k = 0; k < 4; k++) this.drop(b.x, b.y, 'gold', 3);
      if (Math.random() < 0.5) this.drop(b.x, b.y, 'heart', 30);
    }
  }

  hurtBuilding(b: Building, dmg: number, byPlayer: boolean) {
    if (!b.alive) return;
    b.hp -= dmg; b.hitT = 0.1;
    if (b.hp > 0) return;
    b.alive = false;
    this.flowDirty = true;
    this.events.push({ t: 'crumble', x: b.x, y: b.y, w: b.w, h: b.h, color: b.color });
    if (byPlayer) {
      const coins = Math.min(14, Math.round((b.w * b.h) / 3000));
      for (let k = 0; k < coins; k++) this.drop(b.x + Math.random() * b.w, b.y + Math.random() * b.h, 'gold', 3);
    }
  }

  hurtPlayer(dmg: number) {
    const p = this.player;
    if (p.dead || p.invT > 0) return;
    if (p.megaT > 0) dmg *= 0.25;
    p.hp -= dmg;
    p.lastHurt = this.t;
    this.events.push({ t: 'hurt' });
    if (p.hp <= 0) {
      p.hp = 0; p.dead = true; p.respawnT = 4; p.megaT = 0; p.r = 24;
      p.weapon = 'cannon'; p.ammo = Infinity;
      this.events.push({ t: 'pdead' }, { t: 'boom', x: p.x, y: p.y, r: 80 });
    }
  }

  hurtCore(dmg: number) {
    if (this.phase === 'over') return;
    this.core.hp -= dmg; this.core.hitT = 0.15;
    this.events.push({ t: 'core-hurt' });
    if (this.core.hp <= 0) {
      this.core.hp = 0;
      this.phase = 'over';
      this.events.push({ t: 'boom', x: CORE.x, y: CORE.y, r: 200 }, { t: 'over' });
    }
  }

  /** side 'p' = hurts enemies and blocks; 'e' = hurts the player and everything you built. */
  areaDamage(x: number, y: number, r: number, dmg: number, side: 'p' | 'e') {
    if (side === 'p') {
      for (const e of [...this.enemies]) if (dist2(x, y, e.x, e.y) < (r + e.r) ** 2) this.hurtEnemy(e, dmg, '#ffd166');
      for (const b of [...this.blocks]) if (dist2(x, y, b.x, b.y) < (r + b.r) ** 2) this.hurtBlock(b, dmg);
    } else {
      const p = this.player;
      if (!p.dead && dist2(x, y, p.x, p.y) < (r + p.r) ** 2) this.hurtPlayer(dmg);
      if (dist2(x, y, CORE.x, CORE.y) < (r + CORE.r) ** 2) this.hurtCore(dmg);
      for (const s of this.soldiers) if (dist2(x, y, s.x, s.y) < (r + 12) ** 2) { s.hp -= dmg; s.hitT = 0.1; }
      for (const t of this.turrets) if (dist2(x, y, t.x, t.y) < (r + 22) ** 2) { t.hp -= dmg; t.hitT = 0.1; }
      for (const b of this.barricades) if (dist2(x, y, b.x, b.y) < (r + 40) ** 2) { b.hp -= dmg; b.hitT = 0.1; }
      this.cleanupDead();
    }
  }

  explode(x: number, y: number, r: number, dmg: number, side: 'p' | 'e') {
    this.areaDamage(x, y, r, dmg, side);
    this.events.push({ t: 'boom', x, y, r });
  }

  private cleanupDead() {
    if (this.soldiers.some((s) => s.hp <= 0)) {
      for (const s of this.soldiers) if (s.hp <= 0) this.events.push({ t: 'kill', x: s.x, y: s.y, kind: 'walker', r: 10 });
      this.soldiers = this.soldiers.filter((s) => s.hp > 0);
    }
    if (this.turrets.some((t) => t.hp <= 0)) {
      for (const t of this.turrets) if (t.hp <= 0) this.events.push({ t: 'boom', x: t.x, y: t.y, r: 60 });
      this.turrets = this.turrets.filter((t) => t.hp > 0);
    }
    if (this.barricades.some((b) => b.hp <= 0)) {
      for (const b of this.barricades) if (b.hp <= 0) this.events.push({ t: 'crumble', x: b.x - 50, y: b.y - 15, w: 100, h: 30, color: '#a1887f' });
      this.barricades = this.barricades.filter((b) => b.hp > 0);
    }
  }

  // ---------- enemies ----------
  private updateEnemies(dt: number) {
    const p = this.player;
    const playerAlive = !p.dead;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e) continue;
      e.hitT = Math.max(0, e.hitT - dt);
      if (e.burnT > 0) {
        e.burnT -= dt;
        e.hp -= e.burnDps * dt;
        if (e.hp <= 0) { this.killEnemy(e); continue; }
      }
      if (e.slowT > 0) e.slowT -= dt; else e.slow = 0;
      if (e.kind === 'boss') { this.updateBoss(e, dt); continue; }

      // pick a target
      e.targetT -= dt;
      if (e.targetT <= 0) {
        e.targetT = 0.3 + Math.random() * 0.2;
        const pd = playerAlive ? dist2(e.x, e.y, p.x, p.y) : Infinity;
        const aggro = e.kind === 'runner' ? 420 : 340;
        e.target = pd < aggro * aggro ? 'player' : 'core';
        if (e.target === 'core' && this.soldiers.length) {
          for (const s of this.soldiers) if (dist2(e.x, e.y, s.x, s.y) < 200 * 200) { e.target = 'soldier'; break; }
        }
      }
      let tx = CORE.x, ty = CORE.y, tr = CORE.r;
      let soldier: Soldier | null = null;
      if (e.target === 'player' && playerAlive) { tx = p.x; ty = p.y; tr = p.r; }
      else if (e.target === 'soldier') {
        let bd = Infinity;
        for (const s of this.soldiers) { const d = dist2(e.x, e.y, s.x, s.y); if (d < bd) { bd = d; soldier = s; } }
        if (soldier) { tx = soldier.x; ty = soldier.y; tr = 12; } else e.target = 'core';
      }
      const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1;
      let dirx: number, diry: number;
      if (e.target === 'core' && d > 260) [dirx, diry] = this.flowDir(e.x, e.y);
      else { dirx = dx / d; diry = dy / d; }

      let sp = e.speed * (1 - e.slow);
      // spitters stop to spit
      if (e.kind === 'spitter' && d < 300) {
        sp *= 0.15;
        e.specialT -= dt;
        if (e.specialT <= 0) {
          e.specialT = 2.2;
          const a = Math.atan2(dy, dx);
          this.bullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, r: 8, dmg: e.dmg * 0.9, life: 1.2, side: 'e', kind: 'acid', pierce: 0, bounce: 0, fire: 0, ice: 0, splash: 0, hit: [] });
        }
      }
      // boomers blow up when close
      if (e.kind === 'boomer' && d < tr + e.r + 26) { this.killEnemy(e); continue; }

      // separation from neighbors
      let sx = 0, sy = 0;
      for (let j = 0; j < this.enemies.length; j++) {
        const o = this.enemies[j];
        if (o === e) continue;
        const ox = e.x - o.x, oy = e.y - o.y, rr = e.r + o.r;
        if (Math.abs(ox) > rr || Math.abs(oy) > rr) continue;
        const od = Math.hypot(ox, oy);
        if (od < rr && od > 0.01) { sx += (ox / od) * (rr - od); sy += (oy / od) * (rr - od); }
      }
      const touching = d < tr + e.r + 4;
      if (!touching) {
        e.vx += (dirx * sp - e.vx) * Math.min(1, dt * 8);
        e.vy += (diry * sp - e.vy) * Math.min(1, dt * 8);
      } else { e.vx *= 0.8; e.vy *= 0.8; }
      e.x += e.vx * dt + sx * 0.5; e.y += e.vy * dt + sy * 0.5;
      if (Math.hypot(e.vx, e.vy) > 5) e.face = Math.atan2(e.vy, e.vx);
      e.walk += dt * sp * 0.08;

      // collide with the world
      for (const b of this.buildings) if (b.alive && Math.abs(b.x + b.w / 2 - e.x) < b.w / 2 + e.r && Math.abs(b.y + b.h / 2 - e.y) < b.h / 2 + e.r) pushOutRect(e, e.r, b);
      let chew: Block | null = null;
      for (const b of this.blocks) if (Math.abs(b.x - e.x) < b.r + e.r && Math.abs(b.y - e.y) < b.r + e.r && pushOutCircle(e, e.r, b.x, b.y, b.r)) chew = b;
      // zombies chew through crates and rocks in their way
      if (chew && e.target === 'core') { chew.hp -= (e.dmg + 10) * dt; chew.hitT = 0.1; if (chew.hp <= 0) { this.blocks.splice(this.blocks.indexOf(chew), 1); this.events.push({ t: 'block', x: chew.x, y: chew.y, kind: chew.kind }); } }
      pushOutCircle(e, e.r, MINE_POS.x, MINE_POS.y, MINE_POS.r);
      if (dist2(e.x, e.y, CORE.x, CORE.y) < (CORE.r + e.r) ** 2) pushOutCircle(e, e.r, CORE.x, CORE.y, CORE.r);
      let blocker: Barricade | Turret | null = null;
      for (const b of this.barricades) {
        if (Math.abs(b.x - e.x) > 90 || Math.abs(b.y - e.y) > 90) continue;
        const [x1, y1, x2, y2] = barEnds(b);
        const [cx, cy] = closestOnSeg(e.x, e.y, x1, y1, x2, y2);
        if (pushOutCircle(e, e.r + 1, cx, cy, BAR_R)) blocker = b;
      }
      for (const t of this.turrets) if (Math.abs(t.x - e.x) < 60 && Math.abs(t.y - e.y) < 60 && pushOutCircle(e, e.r + 1, t.x, t.y, 22)) blocker = t;
      e.x = clamp(e.x, e.r, WORLD - e.r); e.y = clamp(e.y, e.r, WORLD - e.r);

      // stuck? wiggle
      e.stuckT += dt;
      if (e.stuckT > 1) {
        if (dist2(e.x, e.y, e.lastX, e.lastY) < 400 && !touching && !blocker) {
          const a = Math.random() * Math.PI * 2;
          e.x += Math.cos(a) * 20; e.y += Math.sin(a) * 20;
          if (++e.stuckN >= 4) { e.target = 'core'; e.targetT = 3; e.stuckN = 0; }
        } else e.stuckN = 0;
        e.stuckT = 0; e.lastX = e.x; e.lastY = e.y;
      }

      // bite
      e.atkT -= dt;
      if (e.atkT <= 0 && e.dmg > 0) {
        let bit = false;
        if (playerAlive && dist2(e.x, e.y, p.x, p.y) < (p.r + e.r + 6) ** 2) { this.hurtPlayer(e.dmg * 0.5); bit = true; }
        else if (soldier && dist2(e.x, e.y, soldier.x, soldier.y) < (e.r + 18) ** 2) { soldier.hp -= e.dmg * 0.5; soldier.hitT = 0.1; bit = true; this.cleanupDead(); }
        else if (dist2(e.x, e.y, CORE.x, CORE.y) < (CORE.r + e.r + 6) ** 2) { this.hurtCore(e.dmg * 0.5); bit = true; }
        else if (blocker) { blocker.hp -= e.dmg * 0.5; blocker.hitT = 0.1; bit = true; this.cleanupDead(); }
        if (bit) e.atkT = 0.5;
      }
    }
  }

  private updateBoss(e: Enemy, dt: number) {
    const p = this.player;
    const pd = p.dead ? Infinity : Math.hypot(p.x - e.x, p.y - e.y);
    const chase = pd < 420;
    const tx = chase ? p.x : CORE.x, ty = chase ? p.y : CORE.y;
    const d = Math.hypot(tx - e.x, ty - e.y) || 1;
    if (e.jumpT > 0 && e.jumpFrom && e.jumpTo) {
      e.jumpT -= dt;
      const k = 1 - Math.max(0, e.jumpT) / 1.1;
      e.x = e.jumpFrom.x + (e.jumpTo.x - e.jumpFrom.x) * k;
      e.y = e.jumpFrom.y + (e.jumpTo.y - e.jumpFrom.y) * k;
      if (e.jumpT <= 0) {
        this.explode(e.x, e.y, 170, 45, 'e');
        this.events.push({ t: 'stomp', x: e.x, y: e.y, r: 170 });
        for (const b of this.buildings) if (b.alive && dist2(clamp(e.x, b.x, b.x + b.w), clamp(e.y, b.y, b.y + b.h), e.x, e.y) < 170 * 170) this.hurtBuilding(b, 1500, false);
      }
      return;
    }
    const sp = e.speed * (1 - e.slow * 0.5);
    const reach = chase ? p.r : CORE.r;
    if (d > reach + e.r - 10) {
      e.x += ((tx - e.x) / d) * sp * dt;
      e.y += ((ty - e.y) / d) * sp * dt;
      e.face = Math.atan2(ty - e.y, tx - e.x);
      e.walk += dt * 3;
    }
    // stomp through the city
    for (const b of this.buildings) {
      if (!b.alive) continue;
      if (b.x < e.x + e.r * 0.7 && b.x + b.w > e.x - e.r * 0.7 && b.y < e.y + e.r * 0.7 && b.y + b.h > e.y - e.r * 0.7) {
        this.hurtBuilding(b, 600 * dt, false);
      }
    }
    for (const b of [...this.blocks]) if (dist2(b.x, b.y, e.x, e.y) < (b.r + e.r) ** 2) this.hurtBlock(b, 999);
    for (const b of this.barricades) if (dist2(b.x, b.y, e.x, e.y) < (e.r + 50) ** 2) { b.hp -= 200 * dt; b.hitT = 0.1; }
    for (const t of this.turrets) if (dist2(t.x, t.y, e.x, e.y) < (e.r + 22) ** 2) { t.hp -= 120 * dt; t.hitT = 0.1; }
    this.cleanupDead();

    e.atkT -= dt;
    if (e.atkT <= 0) {
      if (!p.dead && dist2(e.x, e.y, p.x, p.y) < (p.r + e.r + 10) ** 2) { this.hurtPlayer(e.dmg * 0.6); e.atkT = 0.8; }
      else if (dist2(e.x, e.y, CORE.x, CORE.y) < (CORE.r + e.r + 12) ** 2) { this.hurtCore(e.dmg); e.atkT = 0.8; this.events.push({ t: 'stomp', x: e.x, y: e.y, r: 90 }); }
      for (const s of this.soldiers) if (dist2(e.x, e.y, s.x, s.y) < (e.r + 16) ** 2) { s.hp -= e.dmg * 0.5; s.hitT = 0.1; e.atkT = 0.8; }
      this.cleanupDead();
    }

    e.specialT -= dt;
    if (e.specialT <= 0 && pd < 700) {
      const kinds: Record<BossKind, ('breath' | 'leap' | 'ink')[]> = { rex: ['breath'], ape: ['leap'], squid: ['ink'], king: ['breath', 'leap', 'ink'] };
      const opts = kinds[e.boss!];
      const k = opts[Math.floor(Math.random() * opts.length)];
      const aimx = p.dead ? CORE.x : p.x, aimy = p.dead ? CORE.y : p.y;
      const a = Math.atan2(aimy - e.y, aimx - e.x);
      this.events.push({ t: 'bossfx', x: e.x, y: e.y, kind: k });
      if (k === 'breath') {
        e.specialT = 4.5;
        for (let i = 0; i < 26; i++) {
          const aa = a + (Math.random() - 0.5) * 0.7, s = 300 + Math.random() * 200;
          this.bullets.push({ x: e.x + Math.cos(a) * e.r, y: e.y + Math.sin(a) * e.r, vx: Math.cos(aa) * s, vy: Math.sin(aa) * s, r: 14, dmg: 6, life: 0.9 + Math.random() * 0.3, side: 'e', kind: 'bossfire', pierce: 99, bounce: 0, fire: 0, ice: 0, splash: 0, hit: [] });
        }
      } else if (k === 'leap') {
        e.specialT = 6;
        e.jumpT = 1.1; e.jumpFrom = { x: e.x, y: e.y };
        const jd = Math.min(380, Math.hypot(aimx - e.x, aimy - e.y));
        e.jumpTo = { x: clamp(e.x + Math.cos(a) * jd, e.r, WORLD - e.r), y: clamp(e.y + Math.sin(a) * jd, e.r, WORLD - e.r) };
      } else {
        e.specialT = 4;
        for (let i = 0; i < 12; i++) {
          const aa = (i / 12) * Math.PI * 2 + Math.random() * 0.2;
          this.bullets.push({ x: e.x, y: e.y, vx: Math.cos(aa) * 260, vy: Math.sin(aa) * 260, r: 13, dmg: 14, life: 2.2, side: 'e', kind: 'ink', pierce: 0, bounce: 0, fire: 0, ice: 0, splash: 0, hit: [] });
        }
      }
    }
  }

  // ---------- your side ----------
  private updateTurrets(dt: number) {
    const tier = this.towerTier;
    const range = [380, 430, 560][tier], rate = [1.7, 1.15, 0.65][tier];
    for (const t of this.turrets) {
      t.hitT = Math.max(0, t.hitT - dt);
      t.recoil = Math.max(0, t.recoil - dt * 5);
      t.cd -= dt;
      let best: Enemy | null = null, bd = range * range;
      for (const e of this.enemies) { const d = dist2(t.x, t.y, e.x, e.y); if (d < bd) { bd = d; best = e; } }
      if (!best) continue;
      const want = Math.atan2(best.y - t.y, best.x - t.x);
      let da = want - t.angle;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      t.angle += clamp(da, -dt * 9, dt * 9);
      if (t.cd > 0 || Math.abs(da) > 0.3) continue;
      t.cd = 1 / rate;
      t.recoil = 1;
      const a = t.angle;
      if (tier === 2) this.rail(t.x, t.y, a, range + 80, 110, '#9ad0ff', 'p');
      else this.bullets.push({
        x: t.x + Math.cos(a) * 24, y: t.y + Math.sin(a) * 24, vx: Math.cos(a) * (tier ? 620 : 820), vy: Math.sin(a) * (tier ? 620 : 820),
        r: tier ? 9 : 5, dmg: tier ? 40 : 16, life: 0.9, side: 'p', kind: tier ? 'cannonball' : 'arrow', pierce: 0, bounce: 0, fire: 0, ice: 0, splash: tier ? 70 : 0, hit: [],
      });
      this.events.push({ t: 'shot', x: t.x, y: t.y, a, w: tier === 2 ? 'rail' : tier ? 'bazooka' : 'minigun' });
    }
  }

  private updateSoldiers(dt: number) {
    for (const s of this.soldiers) {
      s.hitT = Math.max(0, s.hitT - dt);
      s.cd -= dt;
      const range = s.kind === 'archer' ? 300 : 26;
      let best: Enemy | null = null, bd = 520 * 520;
      for (const e of this.enemies) {
        if (dist2(e.x, e.y, CORE.x, CORE.y) > (BASE_R + 260) ** 2) continue;
        const d = dist2(s.x, s.y, e.x, e.y);
        if (d < bd) { bd = d; best = e; }
      }
      let tx: number, ty: number, stop = 6;
      if (best) { tx = best.x; ty = best.y; stop = range + best.r - (s.kind === 'archer' ? 40 : 0); }
      else {
        const rr = s.kind === 'knight' ? 190 : 120;
        tx = CORE.x + Math.cos(s.home) * rr; ty = CORE.y + Math.sin(s.home) * rr;
      }
      const dx = tx - s.x, dy = ty - s.y, d = Math.hypot(dx, dy) || 1;
      if (d > stop) {
        const sp = s.kind === 'knight' ? 110 : 95;
        s.x += (dx / d) * sp * dt; s.y += (dy / d) * sp * dt;
        s.walk += dt * 10;
      }
      s.face = Math.atan2(dy, dx);
      for (const b of this.buildings) if (b.alive) pushOutRect(s, 11, b);
      pushOutCircle(s, 11, CORE.x, CORE.y, CORE.r);
      pushOutCircle(s, 11, MINE_POS.x, MINE_POS.y, MINE_POS.r);
      for (const o of this.soldiers) if (o !== s) pushOutCircle(s, 10, o.x, o.y, 10);
      if (best && s.cd <= 0 && Math.hypot(best.x - s.x, best.y - s.y) < range + best.r + 8) {
        if (s.kind === 'knight') { s.cd = 0.6; this.hurtEnemy(best, 16 + this.wave * 1.2, '#e0e0e0'); }
        else {
          s.cd = 0.9;
          const a = Math.atan2(best.y - s.y, best.x - s.x);
          this.bullets.push({ x: s.x, y: s.y, vx: Math.cos(a) * 700, vy: Math.sin(a) * 700, r: 4, dmg: 12 + this.wave, life: 0.6, side: 'p', kind: 'arrow', pierce: 0, bounce: 0, fire: 0, ice: 0, splash: 0, hit: [] });
        }
      }
    }
  }

  private updateDragons(dt: number) {
    this.dragons.forEach((dr, i) => {
      dr.angle += dt * 0.6;
      const R = 250 + (i % 2) * 70;
      dr.x = CORE.x + Math.cos(dr.angle) * R; dr.y = CORE.y + Math.sin(dr.angle) * R * 0.9;
      dr.cd -= dt;
      if (dr.cd > 0) return;
      let best: Enemy | null = null, bd = 340 * 340;
      for (const e of this.enemies) { const d = dist2(dr.x, dr.y, e.x, e.y); if (d < bd) { bd = d; best = e; } }
      if (!best) return;
      dr.cd = 1.2;
      const a = Math.atan2(best.y - dr.y, best.x - dr.x);
      for (let k = 0; k < 6; k++) {
        const aa = a + (Math.random() - 0.5) * 0.3, s = 420 + Math.random() * 120;
        this.bullets.push({ x: dr.x, y: dr.y, vx: Math.cos(aa) * s, vy: Math.sin(aa) * s, r: 12, dmg: 8 + this.wave * 0.8, life: 0.7, side: 'p', kind: 'dragonfire', pierce: 99, bounce: 0, fire: 10 + this.wave, ice: 0, splash: 0, hit: [] });
      }
    });
  }

  private updateBombs() {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      if (this.enemies.some((e) => dist2(e.x, e.y, b.x, b.y) < (e.r + 30) ** 2)) {
        this.bombs.splice(i, 1);
        this.explode(b.x, b.y, 160, 150 + this.wave * 12, 'p');
      }
    }
  }

  // ---------- bullets ----------
  private updateBullets(dt: number) {
    const p = this.player;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.kind === 'flame' || b.kind === 'bossfire' || b.kind === 'dragonfire') { b.vx *= 1 - dt * 1.8; b.vy *= 1 - dt * 1.8; b.r += dt * 20; }
      let dead = b.life <= 0 || b.x < 0 || b.y < 0 || b.x > WORLD || b.y > WORLD;
      if (!dead && b.kind !== 'bossfire') {
        for (const bd of this.buildings) {
          if (bd.alive && b.x > bd.x && b.x < bd.x + bd.w && b.y > bd.y && b.y < bd.y + bd.h) { dead = true; break; }
        }
      }
      if (dead) {
        if (b.splash) this.explode(b.x, b.y, b.splash, b.dmg, b.side);
        this.bullets.splice(i, 1);
        continue;
      }
      if (b.side === 'p') {
        // the Gold Mine: shoot it for gold
        if (dist2(b.x, b.y, MINE_POS.x, MINE_POS.y) < (MINE_POS.r + b.r) ** 2 && b.kind !== 'dragonfire' && b.kind !== 'arrow' && b.kind !== 'cannonball') {
          this.hitMine(b.kind === 'flame' || b.kind === 'mini' ? 0.25 : 1);
          this.bullets.splice(i, 1);
          continue;
        }
        let gone = false;
        for (const e of this.enemies) {
          if (b.hit.includes(e.id)) continue;
          if (dist2(b.x, b.y, e.x, e.y) >= (b.r + e.r) ** 2) continue;
          b.hit.push(e.id);
          if (b.fire) { e.burnT = 3; e.burnDps = Math.max(e.burnDps, b.fire); }
          if (b.ice) { e.slowT = 2; e.slow = Math.max(e.slow, b.ice); }
          if (b.splash) { this.explode(b.x, b.y, b.splash, b.dmg, 'p'); gone = true; break; }
          this.hurtEnemy(e, b.dmg, b.fire ? '#ffb070' : b.ice ? '#a8ecff' : '#fff');
          this.events.push({ t: 'hit', x: b.x, y: b.y, c: b.kind === 'flame' || b.kind === 'dragonfire' ? '#ff9a3a' : '#ffe9a8' });
          if (b.bounce > 0) {
            // ricochet to the next closest enemy
            let nb: Enemy | null = null, nd = 380 * 380;
            for (const o of this.enemies) { if (b.hit.includes(o.id)) continue; const d = dist2(b.x, b.y, o.x, o.y); if (d < nd) { nd = d; nb = o; } }
            if (nb) {
              b.bounce--;
              const sp = Math.hypot(b.vx, b.vy), a = Math.atan2(nb.y - b.y, nb.x - b.x);
              b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp; b.life = Math.max(b.life, 0.5);
              break;
            }
          }
          if (b.pierce > 0) { b.pierce--; continue; }
          gone = true; break;
        }
        if (!gone) {
          for (const bl of this.blocks) {
            if (dist2(b.x, b.y, bl.x, bl.y) >= (b.r + bl.r) ** 2) continue;
            if (b.kind === 'flame' || b.kind === 'dragonfire') { this.hurtBlock(bl, b.dmg * 0.5); continue; }
            if (b.splash) { this.explode(b.x, b.y, b.splash, b.dmg, 'p'); gone = true; break; }
            this.hurtBlock(bl, b.dmg);
            this.events.push({ t: 'hit', x: b.x, y: b.y, c: '#d7ccc8' });
            gone = true; break;
          }
        }
        if (gone) this.bullets.splice(i, 1);
      } else {
        let gone = false;
        if (!p.dead && dist2(b.x, b.y, p.x, p.y) < (b.r + p.r) ** 2) {
          if (b.kind === 'bossfire') { if (!b.hit.includes(-1)) { b.hit.push(-1); this.hurtPlayer(b.dmg * 2.5); } }
          else { this.hurtPlayer(b.dmg); gone = true; }
        } else if (dist2(b.x, b.y, CORE.x, CORE.y) < (b.r + CORE.r) ** 2) { this.hurtCore(b.dmg); gone = true; }
        else {
          for (const s of this.soldiers) if (dist2(b.x, b.y, s.x, s.y) < (b.r + 11) ** 2) { s.hp -= b.dmg; s.hitT = 0.1; gone = b.kind !== 'bossfire'; break; }
          if (!gone) for (const t of this.turrets) if (dist2(b.x, b.y, t.x, t.y) < (b.r + 22) ** 2) { t.hp -= b.dmg; t.hitT = 0.1; gone = b.kind !== 'bossfire'; break; }
          if (!gone) for (const br of this.barricades) {
            const [x1, y1, x2, y2] = barEnds(br);
            const [cx, cy] = closestOnSeg(b.x, b.y, x1, y1, x2, y2);
            if (dist2(cx, cy, b.x, b.y) < (b.r + BAR_R) ** 2) { br.hp -= b.dmg; br.hitT = 0.1; gone = true; break; }
          }
          this.cleanupDead();
        }
        if (gone) { this.events.push({ t: 'hit', x: b.x, y: b.y, c: b.kind === 'ink' ? '#7e57c2' : '#9ccc65' }); this.bullets.splice(i, 1); }
      }
    }
  }

  /** Shooting or tapping the Gold Mine. */
  hitMine(scale = 1) {
    const v = this.minePower() * scale;
    this.goldF += v;
    if (this.goldF >= 1) { const g = Math.floor(this.goldF); this.goldF -= g; this.addGold(g); }
    this.mineHitT = 0.12;
    this.events.push({ t: 'mine', x: MINE_POS.x + (Math.random() - 0.5) * 40, y: MINE_POS.y - 40, v });
  }

  /** Tapping the mine with a finger or mouse works from anywhere you can see it. */
  tapMine() { this.hitMine(1); }

  activateMega() {
    const p = this.player;
    if (p.dead || p.mega < 100 || p.megaT > 0) return false;
    p.mega = 0; p.megaT = MEGA_LEN; p.r = 62; p.stompT = 0;
    this.events.push({ t: 'mega' }, { t: 'stomp', x: p.x, y: p.y, r: 160 });
    this.areaDamage(p.x, p.y, 160, 50, 'p');
    return true;
  }

  private updatePickups(dt: number) {
    const p = this.player;
    const magnet = (p.megaT > 0 ? 220 : 110) + p.upg.magnet * 55;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const k = this.pickups[i];
      k.t += dt;
      if (!p.dead && k.t > 0.35 && (k.pulled || dist2(k.x, k.y, p.x, p.y) < magnet * magnet) && k.kind !== 'weapon') {
        k.pulled = true;
        const a = Math.atan2(p.y - k.y, p.x - k.x), s = 380 + k.t * 120;
        k.vx = Math.cos(a) * s; k.vy = Math.sin(a) * s;
      } else { k.vx *= 1 - Math.min(1, dt * 4); k.vy *= 1 - Math.min(1, dt * 4); }
      k.x += k.vx * dt; k.y += k.vy * dt;
      if (!p.dead && dist2(k.x, k.y, p.x, p.y) < (p.r + 14) ** 2 && k.t > 0.35) {
        if (k.kind === 'xp') this.addXp(k.val);
        else if (k.kind === 'gold') { this.goldF += k.val * this.goldMult(); const g = Math.floor(this.goldF); this.goldF -= g; this.addGold(g); }
        else if (k.kind === 'heart') p.hp = Math.min(p.maxHp, p.hp + k.val);
        else if (k.kind === 'weapon' && k.weapon) {
          if (p.weapon === k.weapon) p.ammo += WEAPONS[k.weapon].ammo;
          else { p.weapon = k.weapon; p.ammo = WEAPONS[k.weapon].ammo; }
        }
        this.events.push({ t: 'pickup', kind: k.kind, weapon: k.weapon });
        this.pickups.splice(i, 1);
        continue;
      }
      if (k.t > (k.kind === 'weapon' ? 90 : 45)) this.pickups.splice(i, 1);
    }
  }

  // ---------- saving ----------
  save(): SaveData {
    return {
      v: 1, wave: this.wave, gold: Math.floor(this.gold), core: Math.round(this.core.hp), level: this.player.level, xp: this.player.xp,
      upg: { ...this.player.upg }, buys: { ...this.buys }, towerTier: this.towerTier, pickaxe: this.pickaxe, diggers: this.diggers,
      turrets: this.turrets.map((t) => [Math.round(t.x), Math.round(t.y)]),
      barricades: this.barricades.map((b) => [Math.round(b.x), Math.round(b.y), +b.angle.toFixed(3)]),
      bombs: this.bombs.map((b) => [Math.round(b.x), Math.round(b.y)]),
      soldiers: this.soldiers.map((s) => s.kind), dragons: this.dragons.length,
      dead: this.buildings.flatMap((b, i) => (b.alive ? [] : [i])), kills: this.kills, endless: this.endless, seed: this.seed,
    };
  }

  static load(d: SaveData): Sim {
    const s = new Sim(d.seed);
    s.wave = d.wave; s.dayT = DAY_LEN(d.wave); s.gold = d.gold; s.core.hp = Math.max(1, d.core);
    s.player.level = d.level; s.player.xp = d.xp;
    for (const u of UPGRADES) s.player.upg[u.id] = d.upg[u.id] ?? 0;
    s.player.maxHp = 100 + s.player.upg.armor * 35; s.player.hp = s.player.maxHp;
    s.buys = d.buys; s.towerTier = d.towerTier; s.pickaxe = d.pickaxe; s.diggers = d.diggers;
    for (const [x, y] of d.turrets) { const hp = 320 + s.towerTier * 150; s.turrets.push({ x, y, cd: 0, angle: -Math.PI / 2, hp, maxHp: hp, hitT: 0, recoil: 0 }); }
    for (const [x, y, angle] of d.barricades) s.barricades.push({ x, y, angle, hp: 420, maxHp: 420, hitT: 0 });
    for (const [x, y] of d.bombs) s.bombs.push({ x, y });
    for (const k of d.soldiers) s.addSoldier(k);
    for (let i = 0; i < d.dragons; i++) s.addDragon();
    for (const i of d.dead) if (s.buildings[i]) s.buildings[i].alive = false;
    s.kills = d.kills; s.endless = d.endless; s.won = d.wave > LAST_WAVE;
    s.blocks = s.blocks.filter((b) => !s.buildings.some((bd) => bd.alive && b.x > bd.x - b.r && b.x < bd.x + bd.w + b.r && b.y > bd.y - b.r && b.y < bd.y + bd.h + b.r));
    s.recomputeFlow();
    return s;
  }
}
