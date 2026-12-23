// Diamond Mine: all the rules. You mine diamonds in a secret spot that never runs out and sell them without looking
// suspicious; curious miners come to look and angry ones fight to get in. The money buys a lift ticket out, and then
// a tiny kingdom. No DOM, so scripts/diamond-mine-check.ts can play it headless.
import { advanced, modOn, perk } from '../../hub/mods/state';
import { BAGS, BOARDS, DISGUISE_COST, EXCUSES, GOODS, MINER_NAMES, PICKS, PLAIN, SAY, SNACK_COST, TICKET, WALL_COST, WEAPONS, type Good } from './data';
import { cleanKingdom, GATE, KH, Kingdom, KT, KW, KX, KY, ROOM, type Built, type KSave } from './kingdom';
import { at, CAVE, COAL, COPPER, COUNTER, CRYSTAL, CRYSTALS, DOOR, findPath, FLOOR, GOLD, H, HALL, HARD, IRON, isOre, LIFT, makeMine, mid, oreFor, ROCK, SECRET, SHOP, T, TILE_HP, TUNNEL, W } from './world';

export type MinerState = 'work' | 'snoop' | 'blocked' | 'attack' | 'grab' | 'thief' | 'ko' | 'gone';
export interface Miner {
  id: number; name: string; x: number; y: number; state: MinerState; t: number; cool: number;
  path: number[]; repath: number; hp: number; max: number; face: number; step: number; swing: number; hurt: number;
  say: string; sayT: number; look: number; extra: boolean; target: number; excused: boolean; kx: number; ky: number;
}
export interface Guard { x: number; y: number; hp: number; cool: number; swing: number; face: number; step: number; down: number }
export interface Input { mx: number; my: number; ax: number; ay: number; hit: boolean }
export type Ev =
  | { t: 'sfx'; k: string; x?: number; y?: number }
  | { t: 'chips'; x: number; y: number; c: string; n: number }
  | { t: 'float'; x: number; y: number; s: string; c: string }
  | { t: 'note'; s: string; bad?: boolean }
  | { t: 'banner'; s: string; sub: string; c: string }
  | { t: 'arrow'; x: number; y: number; tx: number; ty: number }
  | { t: 'ko' } | { t: 'cards'; s: string } | { t: 'coin'; n: number } | { t: 'crown' } | { t: 'full' } | { t: 'save' } | { t: 'won' };

export interface Save {
  v: 1; money: number; earned: number; inv: Record<Good, number>; pick: number; bag: number; weapon: number; board: number; walls: number;
  disguise: number; ticket: boolean; susp: number; leaks: number; diamonds: number; kos: number; hp: number; crowned: boolean;
  k?: KSave; boards: [number, number][];
}
const empty = (): Record<Good, number> => ({ stone: 0, coal: 0, copper: 0, iron: 0, gold: 0, diamond: 0 });
export const newSave = (): Save => ({
  v: 1, money: 0, earned: 0, inv: empty(), pick: 0, bag: 0, weapon: 0, board: 0, walls: 2, disguise: 0, ticket: false, susp: 0, leaks: 0,
  diamonds: 0, kos: 0, hp: 100, crowned: false, boards: [],
});

const pick = <X,>(a: readonly X[]) => a[Math.floor(Math.random() * a.length)];
const GOOD_OF: Record<number, Good> = { [ROCK]: 'stone', [COAL]: 'coal', [COPPER]: 'copper', [IRON]: 'iron', [GOLD]: 'gold', [CRYSTAL]: 'diamond' };
const LEAKS_MAX = 4;
export const MAX_LEAKS = LEAKS_MAX;

export class Sim {
  s: Save;
  grid = makeMine();
  /** Damage on tiles that are partly dug. */
  dug = new Map<number, number>();
  /** Crystals growing back: cell -> seconds left. */
  grow = new Map<number, number>();
  regrow: { i: number; t: number }[] = [];
  boards = new Map<number, { hp: number; max: number }>();
  place: 'mine' | 'kingdom' | 'store' = 'mine';
  /** Your kingdom, once you've left the mine. */
  k: Kingdom | null = null;
  p = { x: 31.5 * T, y: 21 * T, fx: 0, fy: 1, step: 0, moving: false, swing: 0, cool: 0, hurt: 0, safe: 0, rest: 0 };
  miners: Miner[] = [];
  guards: Guard[] = [];
  rush = false; rushLeft = 0; rushT = 0;
  private quietT = 0;
  snoopIn = 6; seenCool = 0; inCave = false;
  time = 0; fullT = 0; outside = { x: 0, y: 0 };
  ev: Ev[] = [];

  constructor(s: Save = newSave()) {
    this.s = s;
    if (s.ticket) this.k = new Kingdom(this, s.k);
    for (const [i, hp] of s.boards) if (this.grid[i] === FLOOR) this.boards.set(i, { hp, max: Math.max(hp, BOARDS[s.board].v) });
    for (let i = 0; i < 10; i++) this.miners.push(this.makeMiner(i, false));
    this.syncGuards();
  }

  toSave(): Save {
    if (this.k) this.s.k = this.k.save();
    this.s.boards = [...this.boards].map(([i, b]) => [i, b.hp]);
    return this.s;
  }

  // ---------- little helpers ----------
  sfx(k: string, x?: number, y?: number) { this.ev.push({ t: 'sfx', k, x, y }); }
  float(x: number, y: number, s: string, c = '#fff') { this.ev.push({ t: 'float', x, y, s, c }); }
  note(s: string, bad = false) { this.ev.push({ t: 'note', s, bad }); }
  private say(m: Miner, list: readonly string[]) { m.say = pick(list); m.sayT = 2.8; }
  cap() { return BAGS[this.s.bag].v; }
  carried() { let n = 0; for (const k in this.s.inv) n += this.s.inv[k as Good]; return n; }
  plain() { return PLAIN.reduce((n, k) => n + this.s.inv[k], 0); }
  solid(i: number, who: 'me' | 'worker' | 'sneak' = 'me') { const t = this.grid[i]; return t === DOOR ? who === 'worker' : t !== FLOOR; }
  cell(x: number, y: number) { return at(Math.floor(x / T), Math.floor(y / T)); }
  near(o: { x: number; y: number }, d = 80) { return Math.hypot(this.p.x - o.x, this.p.y - o.y) < d; }
  /** Nothing solid between two spots in the mine. */
  sees(x0: number, y0: number, x1: number, y1: number) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 16);
    for (let i = 1; i < n; i++) { const c = this.cell(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n); if (this.solid(c, 'worker') || this.boards.has(c)) return false; }
    return true;
  }
  addSusp(n: number) { this.s.susp = Math.max(0, Math.min(100, this.s.susp + n)); }
  /** People never quite forget: the more diamonds you've sold, the higher it stays. */
  suspFloor() { return Math.min(25, this.s.diamonds / 30); }
  earn(n: number) { this.s.money += n; this.s.earned += n; this.ev.push({ t: 'coin', n }); }

  // ---------- each step ----------
  step(dt: number, inp: Input) {
    this.time += dt;
    this.k?.step(dt, this.place === 'kingdom');
    const p = this.p;
    p.cool -= dt; p.swing = Math.max(0, p.swing - dt * 4); p.hurt = Math.max(0, p.hurt - dt); p.safe = Math.max(0, p.safe - dt); p.rest += dt;
    if (p.rest > 5 && this.s.hp < 100) this.s.hp = Math.min(100, this.s.hp + dt * 5);
    this.walk(dt, inp);
    if (inp.hit) this.swing(inp);
    if (this.place === 'mine') this.mineStep(dt);
    else { this.addSusp(-dt * 0.4); if (this.place === 'store') this.k?.inStore(dt); else this.k?.mend(dt); }
  }

  private walk(dt: number, inp: Input) {
    const p = this.p, l = Math.hypot(inp.mx, inp.my);
    p.moving = l > 0.1;
    if (!p.moving) { p.step = 0; return; }
    const k = Math.min(1, l) / l, sp = 205 * dt;
    const dx = inp.mx * k * sp, dy = inp.my * k * sp;
    p.fx = inp.mx / l; p.fy = inp.my / l;
    p.step += dt * 11;
    const free = (x: number, y: number) => {
      if (this.place === 'store') return x > 30 && x < ROOM.w - 30 && y > 150 && y < ROOM.h - 8;
      if (this.place === 'kingdom') {
        if (x < 20 || y < 40 || x > KW * KT - 20 || y > KH * KT - 10) return false;
        for (const a of [-11, 11]) {
          const c = Math.floor((x + a) / KT), r = Math.floor(y / KT), k = this.k?.map.get(r * KW + c)?.k;
          if (this.k?.keepAt(c, r) || (k && k !== 'park' && k !== 'farm' && k !== 'gate' && k !== 'pipe' && k !== 'splitter')) return false;
        }
        return true;
      }
      const e = 13;
      for (const [a, b] of [[-e, -e], [e, -e], [-e, e], [e, e]]) { const i = this.cell(x + a, y + b); if (this.solid(i) || this.boards.has(i)) return false; }
      return true;
    };
    const stuck = !free(p.x, p.y); // never trap someone who ended up inside something
    if (stuck || free(p.x + dx, p.y)) p.x += dx;
    if (stuck || free(p.x, p.y + dy)) p.y += dy;
    // slide round corners, so narrow tunnels are easy to walk into
    if (this.place === 'mine' && !stuck) {
      const want = 13 + 3, cx = mid(Math.floor(p.x / T)), cy = mid(Math.floor(p.y / T));
      if (Math.abs(dx) > Math.abs(dy) * 2 && !free(p.x + dx, p.y) && !this.solid(this.cell(p.x + Math.sign(dx) * T * 0.7, cy))) { const m = Math.sign(cy - p.y) * Math.min(Math.abs(cy - p.y), sp); if (Math.abs(cy - p.y) < want + 12 && free(p.x, p.y + m)) p.y += m; }
      else if (Math.abs(dy) > Math.abs(dx) * 2 && !free(p.x, p.y + dy) && !this.solid(this.cell(cx, p.y + Math.sign(dy) * T * 0.7))) { const m = Math.sign(cx - p.x) * Math.min(Math.abs(cx - p.x), sp); if (Math.abs(cx - p.x) < want + 12 && free(p.x + m, p.y)) p.x += m; }
    }
  }

  private dmg() { return WEAPONS[this.s.weapon].v * (modOn('mega') ? 4 : 1) * (1 + 0.25 * perk('strong')); }

  /** The tile you'd dig, looking the way you aim. */
  aimTile(ax: number, ay: number): number {
    const p = this.p, l = Math.hypot(ax, ay) || 1;
    for (const d of [22, 34, 46, 56]) {
      const i = this.cell(p.x + (ax / l) * d, p.y + (ay / l) * d);
      const t = this.grid[i];
      if (t === FLOOR || t === DOOR) continue;
      return t === HARD || this.grow.has(i) ? -1 : i;
    }
    return -1;
  }

  private swing(inp: Input) {
    const p = this.p;
    if (p.cool > 0) return;
    p.cool = 0.32 / (modOn('quick') ? 2.2 : 1); p.swing = 1;
    const l = Math.hypot(inp.ax, inp.ay) || 1, ax = inp.ax / l, ay = inp.ay / l;
    if (Math.abs(ax) > 0.2 || !p.moving) { p.fx = ax; p.fy = ay; }
    const inReach = (o: { x: number; y: number }, r = 66) => { const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy); return d < 26 || (d < r && (dx * ax + dy * ay) / d > 0.25); };
    let hit = false;
    if (this.place !== 'mine') {
      if (this.place === 'kingdom') for (const e of this.k!.enemies) if (e.hp > 0 && inReach(e, 72)) { this.k!.hurt(e, this.dmg()); hit = true; }
      if (!hit) this.sfx('swing');
      return;
    }
    for (const m of this.miners) {
      if (m.state === 'work' || m.state === 'ko' || m.state === 'gone' || !inReach(m)) continue;
      hit = true;
      this.hurtMiner(m, this.dmg(), ax, ay);
      if (m.hp > 0 && (m.state === 'snoop' || m.state === 'blocked')) { m.state = 'attack'; m.path = []; this.say(m, SAY.angry); this.addSusp(6); }
    }
    if (hit) return;
    const i = this.aimTile(ax, ay);
    if (i < 0) { this.sfx('swing'); return; }
    this.dig(i, PICKS[this.s.pick].v * (modOn('mega') ? 3 : 1));
  }

  dig(i: number, n: number) {
    const t = this.grid[i], c = i % W, r = Math.floor(i / W), x = mid(c), y = mid(r), good = GOOD_OF[t], g = GOODS[good];
    if (!good) return;
    if (this.carried() >= this.cap() && good !== 'stone') {
      if (this.time > this.fullT) { this.ev.push({ t: 'full' }); this.fullT = this.time + 1.5; this.float(this.p.x, this.p.y - 50, 'Bag full!', '#ff9a8a'); this.sfx('no'); }
      return;
    }
    const d = (this.dug.get(i) ?? 0) + n;
    this.ev.push({ t: 'chips', x, y, c: g.color, n: 5 });
    if (d < TILE_HP[t]) { this.dug.set(i, d); this.sfx(t === CRYSTAL ? 'ting' : 'dig'); return; }
    this.dug.delete(i);
    this.ev.push({ t: 'chips', x, y, c: g.color, n: 14 });
    if (t === CRYSTAL) {
      this.grow.set(i, 2.4); // it never runs out: a new one grows right away
      const k = Math.min(this.cap() - this.carried(), this.s.pick >= 3 ? 2 : 1);
      this.s.inv.diamond += k;
      this.float(x, y - 16, `+${k} 💎`, g.color); this.sfx('gem');
      return;
    }
    this.grid[i] = FLOOR;
    this.sfx('break');
    if (this.carried() < this.cap()) { this.s.inv[good]++; this.float(x, y - 16, `+1 ${g.icon}`, g.color); }
    if (t !== ROCK) this.regrow.push({ i, t: 45 + Math.random() * 40 });
  }

  // ---------- the mine ----------
  private makeMiner(i: number, extra: boolean): Miner {
    const m: Miner = {
      id: i, name: MINER_NAMES[i % MINER_NAMES.length], x: LIFT.x, y: LIFT.y + 40, state: 'work', t: 0, cool: 0, path: [], repath: 0, hp: 3, max: 3, face: 1, step: 0,
      swing: 0, hurt: 0, say: '', sayT: 0, look: i, extra, target: -1, excused: false, kx: 0, ky: 0,
    };
    if (!extra) { const j = this.workSpot(); if (j) { m.x = mid(j[0] % W); m.y = mid(Math.floor(j[0] / W)); m.t = 2 + Math.random() * 6; m.target = j[1]; } }
    return m;
  }

  /** A floor cell next to some ore, away from the secret tunnel: [floor cell, ore cell]. */
  private workSpot(): [number, number] | null {
    for (let k = 0; k < 400; k++) {
      const c = 1 + Math.floor(Math.random() * (W - 2)), r = 1 + Math.floor(Math.random() * (H - 2));
      if (!isOre(this.grid[at(c, r)]) || (c > 40 && r < 15)) continue;
      for (const [a, b] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
        const i = at(c + a, r + b);
        if (this.grid[i] === FLOOR && !this.boards.has(i)) return [i, at(c, r)];
      }
    }
    return null;
  }

  private route(m: Miner, to: number, sneak: boolean) {
    const p = findPath(W, H, this.cell(m.x, m.y), to, (i) => (this.solid(i, sneak ? 'sneak' : 'worker') ? 0 : this.boards.has(i) ? (sneak ? 6 : 0) : 1));
    m.path = p ?? []; m.repath = 1.2;
    return !!p;
  }

  /** Walks along the path. Says what's in the way, if anything. */
  private follow(m: Miner, sp: number): 'ok' | 'done' | 'board' {
    if (!m.path.length) return 'done';
    const i = m.path[0];
    if (this.boards.has(i)) { m.step = 0; m.face = Math.sign(mid(i % W) - m.x) || m.face; return 'board'; }
    if (this.solid(i, m.state === 'work' ? 'worker' : 'sneak')) { m.path = []; return 'done'; }
    const tx = mid(i % W), ty = mid(Math.floor(i / W)), dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy);
    if (d <= sp) { m.x = tx; m.y = ty; m.path.shift(); } else { m.x += (dx / d) * sp; m.y += (dy / d) * sp; }
    if (Math.abs(dx) > 2) m.face = Math.sign(dx);
    m.step += sp * 0.09;
    return m.path.length ? 'ok' : 'done';
  }

  private inTunnel(m: { x: number; y: number }) { const c = Math.floor(m.x / T), r = Math.floor(m.y / T); return r === TUNNEL.r && c >= TUNNEL.c0 && c <= SECRET.c; }

  /** Who's standing in this miner's way in the narrow tunnel: you or a guard. */
  private inWay(m: Miner): boolean {
    if (!this.inTunnel(m)) return false;
    const ahead = (o: { x: number; y: number }) => o.x > m.x - 6 && o.x - m.x < 46 && Math.abs(o.y - m.y) < 30;
    return ahead(this.p) || this.guards.some((g) => g.down <= 0 && ahead(g));
  }

  private mineStep(dt: number) {
    const s = this.s, p = this.p, slow = modOn('sleepy') ? 0.5 : 1;
    for (const [i, t] of this.grow) { if (t - dt <= 0) this.grow.delete(i); else this.grow.set(i, t - dt); }
    for (const g of this.regrow) g.t -= dt;
    this.regrow = this.regrow.filter((g) => {
      if (g.t > 0) return true;
      const c = g.i % W, r = Math.floor(g.i / W), busy = Math.hypot(p.x - mid(c), p.y - mid(r)) < 90 || this.boards.has(g.i) || this.miners.some((m) => this.cell(m.x, m.y) === g.i || m.path.includes(g.i));
      if (busy) { g.t = 5; return true; }
      this.grid[g.i] = oreFor(c, r, Math.random());
      return false;
    });
    const busyMiners = this.miners.filter((m) => m.state === 'snoop' || m.state === 'blocked' || m.state === 'attack' || m.state === 'grab' || m.state === 'thief');
    if (s.susp > this.suspFloor()) s.susp = Math.max(this.suspFloor(), s.susp - dt * 0.28);

    // people forget: one rumor fades after three quiet minutes
    this.quietT = this.rush || !s.leaks || busyMiners.length ? 0 : this.quietT + dt;
    if (this.quietT > 180) { this.quietT = 0; s.leaks--; this.note(`😌 People are forgetting a rumor. (${s.leaks} of ${LEAKS_MAX} before a diamond rush)`); }

    // someone sees you slip in or out
    this.seenCool -= dt;
    const cave = p.x > SECRET.c * T && p.y < 14 * T;
    if (cave !== this.inCave) {
      this.inCave = cave;
      if (this.seenCool <= 0) {
        const w = this.miners.find((m) => (m.state === 'work' || m.state === 'snoop') && Math.hypot(m.x - mid(SECRET.c), m.y - mid(SECRET.r)) < 7.5 * T && this.sees(m.x, m.y, mid(SECRET.c - 1), mid(SECRET.r)));
        if (w) { this.seenCool = 8; this.addSusp(10); this.note(`👀 ${w.name} saw you use the secret way!`, true); this.sfx('alert'); }
      }
    }

    // the diamond rush, when too many got away with some
    if (this.rush) {
      this.rushT -= dt;
      if (this.rushLeft > 0 && this.rushT <= 0) {
        this.rushT = 2.6; this.rushLeft--;
        const m = this.makeMiner(100 + this.rushLeft, true);
        m.look = this.rushLeft + 3; this.anger(m); this.miners.push(m);
      }
      if (this.rushLeft === 0 && !this.miners.some((m) => m.state === 'attack' || m.state === 'grab')) {
        this.rush = false; s.leaks = 0; s.susp = Math.min(s.susp, 15); this.snoopIn = 25;
        this.ev.push({ t: 'banner', s: 'You did it!', sub: 'They gave up. Nobody believes the story anymore.', c: '#8dff9a' }, { t: 'cards', s: 'Rush over!' }, { t: 'save' });
        this.sfx('win');
      }
    } else {
      this.snoopIn -= dt;
      const max = 1 + Math.floor(s.susp / 22) + (advanced() ? 1 : 0);
      if (this.snoopIn <= 0 && s.susp >= 20) {
        this.snoopIn = (26 - s.susp * 0.2) * (advanced() ? 0.75 : 1) * (0.8 + Math.random() * 0.4);
        const free = this.miners.filter((m) => m.state === 'work' && m.cool <= 0);
        if (busyMiners.length < max && free.length) {
          const m = pick(free);
          if (s.susp >= 45 && Math.random() < (s.susp - 25) / 80) this.anger(m);
          else { m.state = 'snoop'; m.excused = false; m.path = []; this.say(m, SAY.curious); this.sfx('hmm', m.x, m.y); this.note(`🤨 ${m.name} is getting curious…`); }
        }
      }
    }

    for (const m of this.miners) this.minerStep(m, dt * slow, dt);
    this.miners = this.miners.filter((m) => !(m.extra && m.state === 'gone'));
    for (const g of this.guards) this.guardStep(g, dt);
  }

  private anger(m: Miner) {
    m.state = 'attack'; m.path = []; m.max = m.hp = 4 + Math.min(8, this.s.diamonds / 150) + (advanced() ? 3 : 0);
    this.say(m, SAY.angry); this.sfx('angry', m.x, m.y);
    if (!m.extra) this.note(`😡 ${m.name} wants to fight their way in!`, true);
  }

  private minerStep(m: Miner, dt: number, real: number) {
    m.sayT -= real; m.cool -= real; m.repath -= real; m.swing = Math.max(0, m.swing - real * 4); m.hurt = Math.max(0, m.hurt - real);
    if (m.kx || m.ky) { // knocked back
      const nx = m.x + m.kx * real, ny = m.y + m.ky * real, c = this.cell(nx, ny);
      if (!this.solid(c, 'sneak') && !this.boards.has(c)) { m.x = nx; m.y = ny; }
      m.kx *= 0.86; m.ky *= 0.86;
      if (Math.hypot(m.kx, m.ky) < 20) { m.kx = m.ky = 0; m.path = []; } else return;
    }
    const door = at(SECRET.c, SECRET.r);
    switch (m.state) {
      case 'work': {
        if (m.path.length) { if (this.follow(m, 78 * dt) === 'board') { m.path = []; m.t = 0; } return; }
        m.t -= dt;
        if (m.target >= 0 && isOre(this.grid[m.target])) {
          m.face = Math.sign(mid(m.target % W) - m.x) || m.face; m.step = 0;
          if (m.swing <= 0 && Math.random() < real * 1.6) { m.swing = 1; this.sfx('far', m.x, m.y); this.ev.push({ t: 'chips', x: mid(m.target % W), y: mid(Math.floor(m.target / W)), c: '#8a8078', n: 2 }); }
        } else m.t = Math.min(m.t, 0.5);
        if (m.t <= 0) {
          m.t = 6 + Math.random() * 9;
          const j = this.workSpot();
          if (j && this.route(m, j[0], false)) m.target = j[1];
        }
        return;
      }
      case 'snoop': {
        if (this.inWay(m)) { m.state = 'blocked'; m.t = 5; m.step = 0; this.say(m, SAY.blocked); return; }
        if (!m.path.length || m.repath <= 0) if (!this.route(m, this.crystalSpot(), true)) { this.goHome(m); return; }
        const f = this.follow(m, 82 * dt);
        if (f === 'board') { m.state = 'blocked'; m.t = 4; this.say(m, ['A wall? Weird.', 'Hello? Anyone in there?', 'Who put this here?']); this.sfx('knock', m.x, m.y); }
        else if (this.cell(m.x, m.y) === door || f === 'done') this.getIn(m);
        return;
      }
      case 'blocked': {
        m.t -= real;
        const board = m.path.length && this.boards.has(m.path[0]);
        if (!board && !this.inWay(m)) { m.state = 'snoop'; return; }
        if (m.t <= 0) { this.say(m, SAY.leave); this.goHome(m); this.addSusp(board ? 1 : -4); }
        return;
      }
      case 'attack': {
        const p = this.p, dp = Math.hypot(p.x - m.x, p.y - m.y);
        const g = this.guards.find((q) => q.down <= 0 && Math.hypot(q.x - m.x, q.y - m.y) < 46);
        const chase = p.safe <= 0 && dp < 4.2 * T && this.sees(m.x, m.y, p.x, p.y);
        if ((chase && dp < 42) || g) {
          m.step = 0;
          if (m.cool <= 0) {
            m.cool = 1.05 / (dt / real || 1); m.swing = 1;
            if (g && !(chase && dp < 42)) { g.hp--; g.swing = Math.max(g.swing, 0.2); if (g.hp <= 0) { g.down = 25; this.note('🛡️ A guard was knocked out. Back in 25 seconds.', true); } this.sfx('hit', m.x, m.y); }
            else { m.face = Math.sign(p.x - m.x) || m.face; this.hurtMe(8 + Math.min(8, this.s.diamonds / 250)); }
          }
          return;
        }
        if (!m.path.length || m.repath <= 0) {
          const to = chase ? this.cell(p.x, p.y) : this.crystalSpot();
          if (!this.route(m, to, true) && !this.route(m, this.crystalSpot(), true)) { this.goHome(m); return; }
        }
        const f = this.follow(m, 112 * dt);
        if (f === 'board') {
          if (m.cool <= 0) {
            m.cool = 0.75; m.swing = 1;
            const b = this.boards.get(m.path[0])!;
            b.hp--; this.sfx('wood', m.x, m.y); this.ev.push({ t: 'chips', x: mid(m.path[0] % W), y: mid(Math.floor(m.path[0] / W)), c: '#b98a4a', n: 5 });
            if (b.hp <= 0) { this.boards.delete(m.path[0]); this.sfx('crash', m.x, m.y); this.note('🧱 They smashed a wall!', true); }
          }
        } else if (!chase && this.cell(m.x, m.y) === door && !this.guards.some((q) => q.down <= 0 && Math.abs(q.x - m.x) < 30)) this.getIn(m);
        return;
      }
      case 'grab': {
        if (m.path.length) { this.follow(m, 95 * dt); return; }
        m.t -= dt; if (m.swing <= 0) { m.swing = 1; this.sfx('ting', m.x, m.y); }
        if (m.t <= 0) { m.state = 'thief'; this.say(m, SAY.thief); this.route(m, at(28, HALL.r0 + 1), true); this.note(`💎 ${m.name} is running off with diamonds! Stop them!`, true); this.sfx('alert'); }
        return;
      }
      case 'thief': {
        if (this.follow(m, 118 * dt) === 'board') { const i = m.path[0]; m.path = []; this.boards.delete(i); this.sfx('crash', m.x, m.y); }
        if (!m.path.length && !this.route(m, at(28, HALL.r0 + 1), true)) { this.goHome(m); return; }
        if (Math.hypot(m.x - COUNTER.x, m.y - COUNTER.y) < 70) this.leak(m);
        return;
      }
      case 'ko': {
        m.t -= real;
        if (m.t <= 0) { if (m.extra) m.state = 'gone'; else { m.state = 'gone'; m.t = 18 + Math.random() * 14; } }
        return;
      }
      case 'gone': {
        m.t -= real;
        if (m.t <= 0) { Object.assign(m, { state: 'work', x: LIFT.x, y: LIFT.y + 40, hp: 3, max: 3, t: 0, cool: 25, path: [], target: -1 }); }
      }
    }
  }

  /** A floor cell in the cave next to a crystal. */
  private crystalSpot() { return at(CAVE.c, CAVE.r); }
  private goHome(m: Miner) { m.state = 'work'; m.path = []; m.t = 0; m.target = -1; m.cool = 30; m.hp = m.max; if (m.extra) { m.state = 'gone'; m.t = 0; } }

  private getIn(m: Miner) {
    m.state = 'grab'; m.t = 3; this.say(m, ['WOW!', 'So THIS is the secret!', 'It’s full of diamonds!']);
    const [c, r] = pick(CRYSTALS), dr = Math.sign(CAVE.r - r);
    this.route(m, dr ? at(c, r + dr) : at(c - 1, r), true);
    this.note(`🚨 ${m.name} got into your secret spot!`, true); this.sfx('alert');
  }

  private leak(m: Miner) {
    this.goHome(m);
    if (this.rush) return;
    this.s.leaks++; this.addSusp(16); this.sfx('bad');
    if (this.s.leaks >= LEAKS_MAX) this.startRush();
    else this.note(`🗣️ ${m.name} sold your diamonds and told a friend! (${this.s.leaks} of ${LEAKS_MAX} before a diamond rush)`, true);
  }

  startRush() {
    this.rush = true; this.rushLeft = 7 + Math.min(6, Math.floor(this.s.diamonds / 200)); this.rushT = 4;
    this.ev.push({ t: 'banner', s: 'DIAMOND RUSH!', sub: 'The secret is out! Hold the tunnel until they give up.', c: '#ff8a7a' });
    this.sfx('horn');
  }

  private hurtMiner(m: Miner, n: number, ax: number, ay: number) {
    m.hp -= n; m.hurt = 0.2;
    const k = 190 + this.s.weapon * 90;
    m.kx = ax * k; m.ky = ay * k;
    this.sfx('hit', m.x, m.y); this.ev.push({ t: 'chips', x: m.x, y: m.y - 24, c: '#ffe9a0', n: 6 });
    if (m.hp > 0) return;
    const thief = m.state === 'thief';
    m.state = 'ko'; m.t = 2.4; m.hp = 0; m.say = ''; this.s.kos++; this.addSusp(-5);
    const coins = 10 + Math.round(Math.random() * 15);
    this.earn(coins); this.float(m.x, m.y - 50, `+$${coins}`, '#ffe14a');
    if (thief) { this.note(`✅ You stopped ${m.name}! The secret is safe.`); if (this.carried() < this.cap()) this.s.inv.diamond++; }
    this.sfx('ko', m.x, m.y); this.ev.push({ t: 'ko' });
  }

  hurtMe(n: number) {
    const p = this.p;
    p.rest = 0;
    if (p.safe > 0 || modOn('god')) return;
    this.s.hp -= n * Math.pow(0.85, perk('tough')); p.hurt = 0.3; this.sfx('ouch');
    if (this.s.hp > 0) return;
    this.s.hp = 100; p.safe = 4;
    if (this.place === 'kingdom') { p.x = GATE.x + 40; p.y = GATE.y; this.ev.push({ t: 'banner', s: 'Knocked out!', sub: 'You’re back on your feet by the gate.', c: '#ff9a8a' }); return; }
    const lost = Math.ceil(this.s.inv.diamond / 2);
    this.s.inv.diamond -= lost; this.addSusp(8);
    p.x = 31.5 * T; p.y = 21 * T;
    this.ev.push({ t: 'banner', s: 'Knocked out!', sub: lost ? `You dropped ${lost} 💎. You woke up in the hall.` : 'You woke up in the hall.', c: '#ff9a8a' });
  }

  private guardStep(g: Guard, dt: number) {
    g.swing = Math.max(0, g.swing - dt * 4); g.cool -= dt;
    if (g.down > 0) { g.down -= dt; if (g.down <= 0) g.hp = 14; return; }
    if (g.hp < 14) g.hp = Math.min(14, g.hp + dt * 0.25);
    const m = this.miners.find((q) => (q.state === 'attack' || q.state === 'thief') && Math.hypot(q.x - g.x, q.y - g.y) < 58);
    if (m && g.cool <= 0) { g.cool = 0.9; g.swing = 1; g.face = Math.sign(m.x - g.x) || 1; this.hurtMiner(m, 1.2, g.face, 0); }
  }

  /** Troops you sent down from the kingdom to stand in the tunnel. */
  syncGuards() {
    const n = this.k?.tunnel ?? 0;
    while (this.guards.length < n) { const k = this.guards.length; this.guards.push({ x: mid(SECRET.c - 1 - k), y: mid(SECRET.r) + (k % 2 ? 8 : -6), hp: 14, cool: 0, swing: 0, face: -1, step: 0, down: 0 }); }
    this.guards.length = n;
  }

  // ---------- things you do ----------
  /** What E does here. */
  action(): { k: 'sell' | 'shop' | 'lift' | 'excuse' | 'gate' | 'castle' | 'store' | 'leave' | 'counter' | 'mine' | 'chest' | 'refinery'; s: string; m?: Miner; b?: Built } | null {
    if (this.place === 'store') {
      if (this.near({ x: ROOM.w / 2, y: ROOM.h }, 70)) return { k: 'leave', s: '🚪 Go outside' };
      return this.near({ x: ROOM.w / 2, y: 140 }, 90) ? { k: 'counter', s: '🍪 Buy a snack ($10)' } : null;
    }
    if (this.place === 'kingdom') {
      let best: Built | null = null, bd = 74;
      for (const b of this.k!.built) if (b.k === 'store' || b.k === 'mine' || b.k === 'chest' || b.k === 'refinery') { const d = Math.hypot((b.c + 0.5) * KT - this.p.x, (b.r + 0.5) * KT - this.p.y); if (d < bd) { bd = d; best = b; } }
      if (best) return { k: best.k as 'store', b: best, s: best.k === 'store' ? `🏪 Go into ${best.name}` : best.k === 'mine' ? `⛏️ ${best.name || 'Your mine'}` : best.k === 'chest' ? '📦 Open the chest' : '🏭 Refinery and swords' };
      if (this.near({ x: KX, y: KY }, 140)) return { k: 'castle', s: '🏰 Your castle' };
      if (this.near(GATE, 80)) return { k: 'gate', s: '⛏️ Go back to the mine' };
      return null;
    }
    const m = this.miners.find((q) => (q.state === 'snoop' || q.state === 'blocked') && !q.excused && Math.hypot(q.x - this.p.x, q.y - this.p.y) < 85);
    if (m) return { k: 'excuse', s: `💬 Tell ${m.name} an excuse`, m };
    if (this.near(COUNTER)) return { k: 'sell', s: '💰 Sell to Gus' };
    if (this.near(SHOP)) return { k: 'shop', s: '🛒 Dot’s tool shop' };
    if (this.near(LIFT, 70)) return { k: 'lift', s: this.s.ticket ? '🛗 Go up to your kingdom' : '🛗 The way out' };
    return null;
  }

  excuse(m: Miner) {
    m.excused = true;
    this.float(this.p.x, this.p.y - 58, `“${pick(EXCUSES)}”`, '#fff');
    if (Math.random() < 0.95 - this.s.susp * 0.005) { this.say(m, SAY.fooled); this.goHome(m); this.addSusp(-3); this.sfx('good'); }
    else { this.say(m, SAY.notFooled); this.sfx('hmm'); m.t += 2; if (Math.random() < 0.5) this.anger(m); }
  }

  diamondPrice() { return GOODS.diamond.price * (1 + 0.1 * perk('price')) * (modOn('rich') ? 5 : 1); }
  /** What selling n diamonds along with all your plain ore pays, and how suspicious it looks. */
  offer(n: number) {
    const plain = this.plain();
    const cash = PLAIN.reduce((a, k) => a + this.s.inv[k] * GOODS[k].price, 0) * (modOn('rich') ? 5 : 1) + n * this.diamondPrice();
    let susp = n ? 7.5 * Math.sqrt(n) * (1 - 0.7 * Math.min(1, plain / n)) : -Math.min(8, plain * 0.4);
    if (n) susp *= Math.pow(0.88, perk('poker')) * (this.s.disguise ? 0.4 : 1);
    return { cash: Math.round(cash), susp: Math.round(susp), plain };
  }
  sell(n: number) {
    n = Math.max(0, Math.min(n, this.s.inv.diamond));
    const o = this.offer(n);
    if (!o.cash) return;
    for (const k of PLAIN) this.s.inv[k] = 0;
    this.s.inv.diamond -= n; this.s.diamonds += n;
    if (n && this.s.disguise) this.s.disguise--;
    this.addSusp(o.susp); this.earn(o.cash); this.sfx('cash');
    this.float(this.p.x, this.p.y - 50, `+$${o.cash}`, '#ffe14a');
    if (o.susp >= 15) { this.note('👀 Everyone in the hall is staring at your diamonds…', true); this.snoopIn = Math.min(this.snoopIn, 7); }
    this.ev.push({ t: 'save' });
  }

  pay(n: number) { if (this.s.money < n) { this.sfx('no'); return false; } this.s.money -= n; this.sfx('buy'); this.ev.push({ t: 'save' }); return true; }
  buy(what: 'pick' | 'bag' | 'weapon' | 'board' | 'walls' | 'snack' | 'disguise' | 'ticket') {
    const s = this.s;
    if (what === 'walls') { if (this.pay(WALL_COST)) s.walls++; }
    else if (what === 'snack') { if (s.hp < 100 && this.pay(SNACK_COST)) s.hp = 100; }
    else if (what === 'disguise') { if (this.pay(DISGUISE_COST)) s.disguise++; }
    else if (what === 'ticket') { if (!s.ticket && this.pay(TICKET)) { s.ticket = true; this.sfx('win'); } }
    else {
      const list = { pick: PICKS, bag: BAGS, weapon: WEAPONS, board: BOARDS }[what], next = list[s[what] + 1];
      if (next && this.pay(next.cost)) s[what]++;
    }
  }

  /** Puts a wall down in front of you, or picks up a whole one that's there. */
  board(ax: number, ay: number) {
    if (this.place !== 'mine') return;
    const p = this.p, dir = Math.abs(ax) >= Math.abs(ay) ? [Math.sign(ax) || 1, 0] : [0, Math.sign(ay)];
    const c = Math.floor(p.x / T) + dir[0], r = Math.floor(p.y / T) + dir[1], i = at(c, r), b = this.boards.get(i);
    if (b) {
      this.boards.delete(i);
      if (b.hp >= b.max * 0.5) { this.s.walls++; this.float(mid(c), mid(r) - 10, '+1 🧱', '#ffd9a0'); }
      this.sfx('wood'); return;
    }
    if (this.s.walls < 1) { this.float(p.x, p.y - 50, 'No walls! Buy some at Dot’s', '#ff9a8a'); this.sfx('no'); return; }
    const hall = c >= HALL.c0 && c <= HALL.c1 && r >= HALL.r0 && r <= HALL.r1;
    if (this.grid[i] !== FLOOR || hall || this.miners.some((m) => m.state !== 'gone' && this.cell(m.x, m.y) === i) || this.guards.some((g) => this.cell(g.x, g.y) === i)) { this.float(p.x, p.y - 50, hall ? 'Not in the hall' : 'Not there', '#ff9a8a'); this.sfx('no'); return; }
    // never let two players' worth of overlap trap you
    if (Math.abs(p.x - mid(c)) < T / 2 + 13 && Math.abs(p.y - mid(r)) < T / 2 + 13) { if (dir[0]) p.x = mid(c) - dir[0] * (T / 2 + 14); else p.y = mid(r) - dir[1] * (T / 2 + 14); }
    const hp = BOARDS[this.s.board].v * (1 + 0.4 * perk('walls'));
    this.boards.set(i, { hp, max: hp }); this.s.walls--; this.sfx('wood');
  }

  travel() {
    const p = this.p;
    if (this.place === 'mine') {
      if (!this.s.ticket) return;
      this.k ??= new Kingdom(this, this.s.k);
      this.place = 'kingdom'; p.x = GATE.x + 50; p.y = GATE.y;
      this.k.raidIn = Math.max(this.k.raidIn, 45);
      for (const m of this.miners) if (m.state !== 'work' && m.state !== 'gone') { m.state = 'ko'; m.t = 0; }
      this.rush = false; this.rushLeft = 0; if (this.s.leaks >= LEAKS_MAX) this.s.leaks = LEAKS_MAX - 1;
    } else {
      this.place = 'mine'; p.x = LIFT.x; p.y = LIFT.y + 50; this.inCave = false;
      const k = this.k!; k.enemies = []; if (k.raid >= 0) { k.raid = -1; k.raidLeft = 0; k.raidIn = 60; }
      if (k.ask) k.answer(false, true);
      this.snoopIn = Math.max(this.snoopIn, 8);
    }
    this.sfx('lift'); this.ev.push({ t: 'save' });
  }
  /** Into one of your townspeople's stores, and out again. */
  enterStore(b: Built) { this.outside = { x: (b.c + 0.5) * KT, y: (b.r + 1.4) * KT }; this.k!.enter(b); this.place = 'store'; this.p.x = ROOM.w / 2; this.p.y = ROOM.h - 80; this.sfx('door'); }
  leaveStore() { this.place = 'kingdom'; this.p.x = this.outside.x; this.p.y = this.outside.y; this.sfx('door'); }
  snackHere() { if (this.s.hp < 100 && this.pay(10)) { this.s.hp = Math.min(100, this.s.hp + 40); this.sfx('eat'); } }

  /** What to do next, for the line at the top. */
  goal(): string {
    const s = this.s;
    if (this.place === 'store') return this.k!.mood() >= 58 ? 'They love you! Pick up the food they throw' : 'Make people like you more and they’ll throw you food';
    if (this.place === 'kingdom') return this.k!.goal();
    if (this.rush) return `Hold the tunnel! ${this.rushLeft + this.miners.filter((m) => m.state === 'attack').length} to go`;
    if (!s.diamonds && s.inv.diamond < 5) return 'Follow the 💎 arrow to your secret spot and dig some diamonds';
    if (!s.diamonds) return 'Sell to Gus in the hall. Plain ore mixed in looks less suspicious';
    if (!s.ticket) return s.money >= TICKET ? 'You have enough! Take the lift out of the mine' : `Earn $${TICKET.toLocaleString('en-US')} for the lift out of the mine`;
    return 'Dig diamonds for your kingdom. The lift goes back up';
  }
}

/** Reads a save back, keeping only what makes sense. */
export function cleanSave(x: unknown): Save | null {
  const s = x as Partial<Save> | null;
  if (!s || typeof s !== 'object' || s.v !== 1) return null;
  const d = newSave(), n = (v: unknown, lo: number, hi: number, def: number) => (typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : def);
  const lv = (v: unknown, len: number) => Math.floor(n(v, 0, len - 1, 0));
  const inv = empty();
  for (const k in inv) inv[k as Good] = Math.floor(n(s.inv?.[k as Good], 0, 999, 0));
  return {
    v: 1, money: n(s.money, 0, 1e12, 0), earned: n(s.earned, 0, 1e12, 0), inv, pick: lv(s.pick, PICKS.length), bag: lv(s.bag, BAGS.length), weapon: lv(s.weapon, WEAPONS.length), board: lv(s.board, BOARDS.length),
    walls: Math.floor(n(s.walls, 0, 999, d.walls)), disguise: Math.floor(n(s.disguise, 0, 999, 0)), ticket: s.ticket === true, susp: n(s.susp, 0, 100, 0), leaks: Math.floor(n(s.leaks, 0, LEAKS_MAX - 1, 0)),
    diamonds: n(s.diamonds, 0, 1e9, 0), kos: n(s.kos, 0, 1e9, 0), hp: n(s.hp, 1, 100, 100), crowned: s.crowned === true, k: cleanKingdom(s.k),
    boards: Array.isArray(s.boards) ? s.boards.filter((b) => Array.isArray(b) && typeof b[0] === 'number' && b[1] > 0) : [],
  };
}
