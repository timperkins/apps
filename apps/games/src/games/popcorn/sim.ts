// P.C. rules, run by the host (no DOM, so it also runs headless in scripts/popcorn-check.ts).
// Tim's second page: the butter sits in the middle of a pan, shooting projectiles everywhere on the pan, and you play
// with real people who join, with bots filling in. Everyone is a kernel on the same pan, against the pan: the round
// is cleared if anyone is still unpopped when the meltdown ends, and starts over if everyone pops.

import { advanced, gameEvent, modOn, perk, type Card } from '../../hub/mods/state';

/** Advanced mode's power cards. */
export const CARDS: Card[] = [
  { id: 'heart', icon: '❤️', name: 'Extra heart', note: 'One more heart every round.', max: 4 },
  { id: 'fast', icon: '💨', name: 'Butter feet', note: 'Move 12% faster.' },
  { id: 'cool', icon: '⏱️', name: 'Quick power', note: 'Your power comes back a fifth faster.' },
  { id: 'small', icon: '🤏', name: 'Small kernel', note: 'You are 12% harder to hit.', max: 4 },
  { id: 'bubble', icon: '🫧', name: 'Lucky bubble', note: 'After a hit, nothing can hurt you for one second longer.', max: 3 },
  { id: 'gold', icon: '🌽', name: 'Golden luck', note: 'Golden corn shows up more often.', max: 3 },
];
/** Mods and cards are for the real person on this screen (they rest while friends are here). */
const mod = (p: { bot: boolean }, id: string) => !p.bot && modOn(id);
const card = (p: { bot: boolean }, id: string) => (p.bot ? 0 : perk(id));
const slow = () => (modOn('sleepy') ? 0.5 : 1);

export const W = 960;
export const H = 640;
export const CX = W / 2;
export const CY = 336;
export const PAN = 296; // pan radius
export const EMR = 44; // the butter (or shaker, flame, magnetron) in the middle
export const PR = 13; // kernel radius
export const SPEED = 235;
export const COOLDOWN = 5;
export const SHIELD_TIME = 2;
export const MELT_TIME = 15;
export const MAX_HP = 4; // half hearts: 2 hearts
export const MAX_PLAYERS = 8;
const READY_TIME = 3;
const CLEAR_TIME = 4.5;
const FAIL_TIME = 4;

export type Ability = 'shield' | 'throw' | 'heal';
export const ABILITY_LIST: Ability[] = ['shield', 'throw', 'heal'];
export type StageId = 'butter' | 'salt' | 'fire' | 'microwave';
export interface Stage { id: StageId; name: string; diff: string; time: number; melt: string }
export const STAGES: Stage[] = [
  { id: 'butter', name: 'Butter', diff: 'Easy', time: 60, melt: 'The butter is melting!' },
  { id: 'salt', name: 'Salt', diff: 'Hard', time: 90, melt: 'The salt shaker spills!' },
  { id: 'fire', name: 'Fire', diff: 'Super Hard', time: 120, melt: 'FLARE UP!' },
  { id: 'microwave', name: 'Microwave', diff: 'Nightmare', time: 150, melt: 'DING! It\'s overheating!' },
];

export const SHAPES = ['blob', 'grain', 'cube', 'fire', 'ember', 'spark'] as const;
export type Shape = (typeof SHAPES)[number];
export const COLORS = ['#ffd84a', '#f5c542', '#ffe9a0', '#ffffff', '#e9f3ff', '#ff7a1a', '#ff5a1a', '#ffb43a', '#ff8a2a', '#b6f0ff', '#ffef7a'];

export interface Shot {
  x: number; y: number; vx: number; vy: number; r: number;
  shape: number; color: number;
  bounces: number; home: number; life: number; inward: boolean;
  held: boolean; thrown: boolean; dead: boolean; target: number;
}
/** A microwave ring: n gaps, evenly spaced, the first at angle gap. */
export interface Ring { rad: number; speed: number; gap: number; gapW: number; n: number }
/** How far angle a is from the closest of n gaps that start at gap (radians, signed). */
export function gapOff(a: number, gap: number, n: number) {
  const seg = (Math.PI * 2) / n;
  return ((((a - gap) % seg) + seg * 1.5) % seg) - seg / 2;
}
/** A meltdown wave, kept so bots know where its gap is. */
interface Wave { rad: number; speed: number; gap: number; gapW: number; inward: boolean; n: number }
export interface Warn { horiz: boolean; pos: number; t: number; fromStart: boolean }

export interface Player {
  id: number; name: string; bot: boolean; ability: Ability;
  x: number; y: number; mx: number; my: number; ax: number; ay: number;
  hp: number; inv: number; cd: number; shieldT: number; chompT: number;
  held: Shot | null; popped: boolean; popT: number; watching: boolean;
  // bots
  skill: number; think: number; wx: number; wy: number; holdT: number;
}

const maxHp = (p: Player) => MAX_HP + (mod(p, 'hearts') ? 6 : 0) + 2 * card(p, 'heart');
const size = (p: Player) => PR * (mod(p, 'tiny') ? 0.5 : 1) * 0.88 ** card(p, 'small');
const cooldown = (p: Player) => (mod(p, 'quick') ? 0.6 : COOLDOWN) * 0.8 ** card(p, 'cool');

export type Phase = 'ready' | 'play' | 'melt' | 'clear' | 'fail';

/** What every screen draws. The host makes it from the sim; friends get it over the link. */
export interface Snap {
  t: 's';
  ph: Phase; st: number; tl: number; clock: number; stun: number; spiral: number; round: number; won: number;
  /** per player: id, x, y, hp, flags (1 popped, 2 shield, 4 chomp, 8 hurt-blink, 16 holding, 32 watching), cd ×10, aim angle ×100, popT ×100 */
  ps: number[];
  /** per shot: x, y, vx, vy, r, shape, color, thrown */
  sh: number[];
  /** per ring: rad, speed, gap ×100, gapW ×100, gaps */
  rg: number[];
  /** per warning: horiz, pos, t ×10, fromStart */
  wn: number[];
  /** Advanced mode's golden corn: x, y (left out when there is none) */
  gc?: [number, number];
}
export const PS = 9;
export const SS = 8;

export type ToHost =
  | { t: 'hi'; name: string; ability: Ability }
  | { t: 'in'; x: number; y: number; ax: number; ay: number }
  | { t: 'use' }
  | { t: 'ability'; a: Ability };
export type ToFriend =
  | Snap
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'roster'; ps: [number, string, Ability, number][] };

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrapA = (a: number) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const BOT_NAMES = ['Kernel Kev', 'Poppy', 'Butterbean', 'Salty', 'Sir Crunch', 'Husky', 'Corny', 'Pip', 'Sizzle', 'Mr. Pop', 'Nibbles', 'Toasty'];

/** Keeps a kernel on the pan and off the thing in the middle. */
export function keepOnPan(x: number, y: number): [number, number] {
  let dx = x - CX, dy = y - CY;
  let d = Math.hypot(dx, dy);
  if (d < 0.01) { dx = 0; dy = 1; d = 1; }
  const k = clamp(d, EMR + PR + 4, PAN - PR - 4) / d;
  return [CX + dx * k, CY + dy * k];
}

export class Host {
  players = new Map<number, Player>();
  shots: Shot[] = [];
  rings: Ring[] = [];
  warns: Warn[] = [];
  /** Advanced mode: the golden corn on the pan. t is how long it stays. */
  gold: { x: number; y: number; t: number } | null = null;
  private goldT = 8;
  private waves: Wave[] = [];
  private waveGap = 0;
  stage = 0;
  phase: Phase = 'ready';
  pt = 0; // time in this phase
  clock = 0;
  stun = 0;
  spiralT = 0;
  spiralA = 0;
  spiralEmit = 0;
  spawnT = 1.2;
  waveT = 0;
  waveN = 0;
  round = 0;
  won = 0; // how many survived the last cleared round
  bots = 3;
  private nextId = 1;
  /** Called when a round ends: 'clear' (and who survived) or 'fail'. */
  onRoundEnd: ((how: 'clear' | 'fail', survivors: number[]) => void) | null = null;

  constructor(bots = 3) {
    this.bots = bots;
    this.fillBots();
    this.toReady();
  }

  now() { return this.clock; }
  humans() { let n = 0; for (const p of this.players.values()) if (!p.bot) n++; return n; }

  join(name: string, ability: Ability, bot = false): number {
    const id = this.nextId++;
    const a = rnd(0, Math.PI * 2);
    const p: Player = {
      id, name: name.slice(0, 16) || 'Kernel', bot, ability,
      x: CX + Math.cos(a) * 200, y: CY + Math.sin(a) * 200, mx: 0, my: 0, ax: 0, ay: -1,
      hp: MAX_HP, inv: 1, cd: 0, shieldT: 0, chompT: 0, held: null, popped: false, popT: 0, watching: false,
      skill: rnd(0.55, 0.9), think: 0, wx: 0, wy: 0, holdT: 0,
    };
    // joining in the middle of a round: watch until the next one
    if (this.phase === 'play' || this.phase === 'melt') { p.popped = true; p.watching = true; p.popT = 9; }
    this.players.set(id, p);
    if (!bot) this.fillBots();
    return id;
  }

  leave(id: number) {
    const p = this.players.get(id);
    if (p?.held) p.held.dead = true;
    this.players.delete(id);
    this.fillBots();
  }

  setBots(n: number) { this.bots = clamp(Math.round(n), 0, MAX_PLAYERS - 1); this.fillBots(); }

  /** Bots fill the empty spots up to the host's bot setting (never more than MAX_PLAYERS in all). */
  fillBots() {
    const humans = this.humans();
    const want = Math.max(0, Math.min(this.bots, MAX_PLAYERS - humans));
    const bots = [...this.players.values()].filter((p) => p.bot);
    for (let i = bots.length; i < want; i++) {
      const used = new Set([...this.players.values()].map((p) => p.name));
      const name = BOT_NAMES.find((n) => !used.has(n)) ?? `Kernel ${this.nextId}`;
      this.join(name, ABILITY_LIST[Math.floor(Math.random() * 3)], true);
    }
    for (let i = bots.length; i > want; i--) {
      const b = bots[i - 1];
      if (b.held) b.held.dead = true;
      this.players.delete(b.id);
    }
  }

  roster(): [number, string, Ability, number][] {
    return [...this.players.values()].map((p) => [p.id, p.name, p.ability, p.bot ? 1 : 0]);
  }

  setAbility(id: number, a: Ability) {
    const p = this.players.get(id);
    if (!p || !ABILITY_LIST.includes(a)) return;
    p.ability = a;
    if (p.held) { p.held.held = false; p.held = null; }
  }

  /** A friend's own kernel: they move it, the host trusts where it is. */
  place(id: number, x: number, y: number, ax: number, ay: number) {
    const p = this.players.get(id);
    if (!p || p.popped) return;
    if (Number.isFinite(x) && Number.isFinite(y)) [p.x, p.y] = keepOnPan(x, y);
    const d = Math.hypot(ax, ay);
    if (d > 0.01) { p.ax = ax / d; p.ay = ay / d; }
  }

  /** The host's own kernel: moved here from its keys. */
  steer(id: number, mx: number, my: number, ax: number, ay: number) {
    const p = this.players.get(id);
    if (!p) return;
    p.mx = mx; p.my = my;
    const d = Math.hypot(ax, ay);
    if (d > 0.01) { p.ax = ax / d; p.ay = ay / d; }
  }

  handle(id: number, m: ToHost) {
    if (m.t === 'in') this.place(id, m.x, m.y, m.ax, m.ay);
    else if (m.t === 'use') this.use(id);
    else if (m.t === 'ability') this.setAbility(id, m.a);
  }

  restart(stage: number) {
    this.stage = clamp(stage, 0, 3);
    this.toReady();
  }

  private toReady() {
    this.phase = 'ready';
    this.pt = 0;
    this.round++;
    this.shots = []; this.rings = []; this.warns = []; this.waves = [];
    this.stun = 0; this.spiralT = 0; this.spawnT = 1.2; this.waveT = 0.6; this.waveN = 0;
    this.gold = null; this.goldT = 8;
    const ps = [...this.players.values()];
    ps.forEach((p, i) => {
      const a = (i / Math.max(1, ps.length)) * Math.PI * 2 + Math.PI / 2;
      p.x = CX + Math.cos(a) * 210; p.y = CY + Math.sin(a) * 210;
      p.ax = -Math.cos(a); p.ay = -Math.sin(a);
      p.hp = maxHp(p); p.inv = READY_TIME + 1; p.cd = 0; p.shieldT = 0; p.chompT = 0; p.held = null;
      p.popped = false; p.watching = false; p.popT = 0;
    });
  }

  private alive() { return [...this.players.values()].filter((p) => !p.popped); }

  // ---------- abilities ----------
  use(id: number) {
    const p = this.players.get(id);
    if (!p || p.popped || (this.phase !== 'play' && this.phase !== 'melt' && this.phase !== 'ready')) return;
    if (p.ability === 'shield') {
      if (p.cd > 0) return;
      p.shieldT = SHIELD_TIME;
      p.cd = cooldown(p);
    } else if (p.ability === 'throw') {
      if (p.held) {
        const s = p.held;
        s.vx = p.ax * 560; s.vy = p.ay * 560;
        s.held = false; s.thrown = true; s.life = 3; s.home = 0; s.bounces = 0; s.inward = false;
        p.held = null;
        p.cd = cooldown(p);
        return;
      }
      if (p.cd > 0) return;
      let best: Shot | null = null;
      let bd = 80;
      for (const s of this.shots) {
        if (s.dead || s.thrown || s.held) continue;
        const d = Math.hypot(s.x - p.x, s.y - p.y);
        if (d < bd) { bd = d; best = s; }
      }
      if (!best) return;
      best.held = true;
      p.held = best;
    } else {
      if (p.cd > 0) return;
      let n = 0;
      for (const s of this.shots) {
        if (s.dead || s.thrown || s.held) continue;
        if (Math.hypot(s.x - p.x, s.y - p.y) < 90) { s.dead = true; n++; }
      }
      if (!n) return;
      p.hp = Math.min(maxHp(p), p.hp + 1);
      p.cd = cooldown(p);
      p.chompT = 0.35;
    }
  }

  private hurt(p: Player) {
    if (p.inv > 0 || p.shieldT > 0 || p.popped || mod(p, 'god')) return;
    p.hp -= 2;
    p.inv = 1.3 + card(p, 'bubble');
    if (p.held) { p.held.dead = true; p.held = null; }
    if (p.hp <= 0) { p.hp = 0; p.popped = true; p.popT = 0; }
  }

  // ---------- spawning ----------
  private shot(x: number, y: number, ang: number, speed: number, r: number, shape: Shape, color: string, extra: Partial<Shot> = {}) {
    speed *= slow();
    this.shots.push({
      x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r, shape: SHAPES.indexOf(shape), color: Math.max(0, COLORS.indexOf(color)),
      bounces: 0, home: 0, life: 12, inward: false, held: false, thrown: false, dead: false, target: -1, ...extra,
    });
  }

  private target(): Player | null {
    const a = this.alive();
    return a.length ? a[Math.floor(Math.random() * a.length)] : null;
  }

  private spawnPattern(ramp: number) {
    // Advanced mode: now and then the pan borrows a trick from the next stage
    const s = STAGES[advanced() && ramp > 0.15 && Math.random() < 0.28 ? (this.stage + 1) % STAGES.length : this.stage].id;
    const tg = this.target();
    const tx = tg?.x ?? CX + 100, ty = tg?.y ?? CY;
    const toT = Math.atan2(ty - CY, tx - CX);
    const fromCentre = (a: number) => [CX + Math.cos(a) * (EMR + 6), CY + Math.sin(a) * (EMR + 6)] as const;
    // more kernels on the pan = a busier pan
    const crowd = Math.min(3, Math.max(1, this.alive().length * 0.5));
    if (s === 'butter') {
      const roll = Math.random();
      if (roll < 0.45) {
        for (let i = 0; i < crowd; i++) {
          const t2 = this.target();
          const a = Math.atan2((t2?.y ?? ty) - CY, (t2?.x ?? tx) - CX) + rnd(-0.25, 0.25);
          this.shot(...fromCentre(a), a, 140 + 50 * ramp, 9, 'blob', '#ffd84a');
        }
      } else if (roll < 0.75) {
        const n = Math.round(7 + 5 * ramp);
        const off = rnd(0, Math.PI * 2);
        for (let i = 0; i < n; i++) { const a = off + (i / n) * Math.PI * 2; this.shot(...fromCentre(a), a, 115 + 30 * ramp, 9, 'blob', '#f5c542'); }
      } else {
        // a drip that comes in from the rim toward someone
        const a = toT + rnd(-0.6, 0.6);
        const x = CX + Math.cos(a) * (PAN + 8), y = CY + Math.sin(a) * (PAN + 8);
        this.shot(x, y, Math.atan2(ty - y, tx - x), 120 + 40 * ramp, 9, 'blob', '#ffe9a0', { inward: true });
      }
    } else if (s === 'salt') {
      if (Math.random() < 0.55) {
        const n = ramp > 0.5 ? 7 : 5;
        for (let i = 0; i < n; i++) { const a = toT + (i - (n - 1) / 2) * 0.13; this.shot(...fromCentre(a), a, 215 + 40 * ramp, 5, 'grain', '#ffffff'); }
      } else {
        for (let i = 0; i < (ramp > 0.6 ? 3 : 2); i++) { const a = rnd(0, Math.PI * 2); this.shot(...fromCentre(a), a, 185 + 40 * ramp, 8, 'cube', '#e9f3ff', { bounces: 3 }); }
      }
    } else if (s === 'fire') {
      const roll = Math.random();
      if (roll < 0.4) {
        this.shot(...fromCentre(toT), toT, 165 + 35 * ramp, 11, 'fire', '#ff7a1a', { home: 1.3, life: 5, target: tg?.id ?? -1 });
      } else if (roll < 0.7) {
        const horiz = Math.random() < 0.5;
        let pos = horiz ? ty + rnd(-50, 50) : tx + rnd(-50, 50);
        // never straight through the flame: it would hide in it
        const mid = horiz ? CY : CX;
        if (Math.abs(pos - mid) < EMR + 14) pos = mid + Math.sign(pos - mid || 1) * (EMR + 14);
        this.warns.push({ horiz, pos, t: 0.9, fromStart: Math.random() < 0.5 });
      } else {
        const n = 10 + Math.round(ramp * 5);
        const off = rnd(0, Math.PI);
        for (let i = 0; i < n; i++) { const a = off + (i / n) * Math.PI * 2; this.shot(...fromCentre(a), a, 150 + 30 * ramp, 6, 'ember', '#ffb43a'); }
      }
    } else {
      const roll = Math.random();
      if (roll < 0.35) {
        // 3 gaps (2 later on), so there's always one you can get to
        this.rings.push({ rad: EMR, speed: (110 + 35 * ramp) * slow(), gap: toT + rnd(-0.5, 0.5), gapW: 0.8 - 0.15 * ramp, n: ramp > 0.6 ? 2 : 3 });
      } else if (roll < 0.65) {
        this.spiralT = 2.2;
        this.spiralA = rnd(0, Math.PI * 2);
      } else {
        for (let i = 0; i < 3; i++) { const a = rnd(0, Math.PI * 2); this.shot(...fromCentre(a), a, 250 + 40 * ramp, 6, 'spark', '#b6f0ff', { bounces: 4 }); }
      }
    }
  }

  /** The meltdown: dense rings of projectiles with one gap, alternately out of the middle and in from the rim. */
  private meltWave() {
    const k = this.stage;
    const s = STAGES[k].id;
    const col = s === 'butter' ? '#ffd84a' : s === 'salt' ? '#ffffff' : s === 'fire' ? '#ff8a2a' : '#b6f0ff';
    const shape: Shape = s === 'butter' ? 'blob' : s === 'salt' ? 'grain' : s === 'fire' ? 'ember' : 'spark';
    const r = s === 'butter' ? 9 : 7;
    const speed = 120 + 18 * k;
    // the gap wanders around the pan a little at a time, so everyone can follow it
    const tg = this.target();
    if (this.waveN === 0) this.waveGap = tg ? Math.atan2(tg.y - CY, tg.x - CX) : rnd(-Math.PI, Math.PI);
    else this.waveGap = wrapA(this.waveGap + rnd(0.35, 0.75) * (Math.random() < 0.5 ? -1 : 1));
    const gap = this.waveGap;
    const inward = this.waveN++ % 2 === 1;
    // the gap is about 130 px wide halfway out (a bit less on harder stages)
    const gapW = (130 - 12 * k) / 200;
    const n = 64;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      if (Math.abs(wrapA(a - gap)) < gapW / 2 + (inward ? 0 : 0.12)) continue;
      if (inward) this.shot(CX + Math.cos(a) * (PAN + 10), CY + Math.sin(a) * (PAN + 10), a + Math.PI, speed, r, shape, col, { inward: true });
      else this.shot(CX + Math.cos(a) * (EMR + 6), CY + Math.sin(a) * (EMR + 6), a, speed, r, shape, col);
    }
    this.waves.push({ rad: inward ? PAN + 10 : EMR + 6, speed: (inward ? -speed : speed) * slow(), gap, gapW: gapW + (inward ? 0 : 0.24), inward, n: 1 });
  }

  // ---------- one tick ----------
  step(dt: number) {
    this.clock += dt;
    this.pt += dt;
    const st = STAGES[this.stage];
    for (const p of this.players.values()) {
      if (p.popped) { p.popT += dt; continue; }
      p.inv = Math.max(0, p.inv - dt);
      p.cd = Math.max(0, p.cd - dt);
      p.shieldT = Math.max(0, p.shieldT - dt);
      p.chompT = Math.max(0, p.chompT - dt);
    }
    this.stun = Math.max(0, this.stun - dt);

    if (this.phase === 'ready') {
      this.moveAll(dt);
      if (this.pt >= READY_TIME) { this.phase = 'play'; this.pt = 0; }
      return;
    }
    if (this.phase === 'clear' || this.phase === 'fail') {
      this.moveAll(dt);
      this.moveShots(dt);
      if (this.pt >= (this.phase === 'clear' ? CLEAR_TIME : FAIL_TIME)) {
        if (this.phase === 'clear') this.stage = (this.stage + 1) % STAGES.length;
        this.fillBots();
        this.toReady();
      }
      return;
    }

    // play / melt
    if (this.phase === 'play' && this.pt >= st.time) {
      this.phase = 'melt';
      this.pt = 0;
      this.waveT = 0.6;
    }
    if (this.phase === 'melt' && this.pt >= MELT_TIME) {
      const survivors = this.alive().map((p) => p.id);
      this.won = survivors.length;
      this.phase = 'clear';
      this.pt = 0;
      for (const s of this.shots) if (!s.held) s.dead = true;
      this.rings = []; this.warns = [];
      this.onRoundEnd?.('clear', survivors);
      return;
    }

    const ramp = this.phase === 'melt' ? 1 : Math.min(1, this.pt / st.time);
    if (this.phase === 'melt') {
      this.waveT -= dt;
      if (this.waveT <= 0) { this.meltWave(); this.waveT = 1.7 - this.stage * 0.15; }
      this.spawnT -= dt;
      if (this.spawnT <= 0 && this.stun <= 0) { this.spawnPattern(1); this.spawnT = 1.8 - this.stage * 0.2; }
    } else {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        if (this.stun <= 0) this.spawnPattern(ramp);
        const base = [1.0, 0.95, 0.85, 0.85][this.stage];
        const low = [0.55, 0.5, 0.45, 0.42][this.stage];
        this.spawnT = base - (base - low) * ramp;
      }
    }

    if (this.spiralT > 0) {
      this.spiralT -= dt;
      this.spiralEmit -= dt;
      this.spiralA += dt * 2.4;
      if (this.spiralEmit <= 0) {
        this.spiralEmit = 0.11;
        for (let k = 0; k < 3; k++) {
          const a = this.spiralA + (k * Math.PI * 2) / 3;
          this.shot(CX + Math.cos(a) * (EMR + 4), CY + Math.sin(a) * (EMR + 4), a, 165, 6, 'spark', '#ffef7a');
        }
      }
    }

    for (const w of this.warns) {
      w.t -= dt;
      if (w.t <= 0) {
        for (let i = 0; i < 12; i++) {
          const o = i * 26;
          if (w.horiz) this.shot(w.fromStart ? CX - PAN - 20 - o : CX + PAN + 20 + o, w.pos, w.fromStart ? 0 : Math.PI, 430, 8, 'fire', '#ff5a1a', { life: 6, inward: true });
          else this.shot(w.pos, w.fromStart ? CY - PAN - 20 - o : CY + PAN + 20 + o, w.fromStart ? Math.PI / 2 : -Math.PI / 2, 430, 8, 'fire', '#ff5a1a', { life: 6, inward: true });
        }
      }
    }
    this.warns = this.warns.filter((w) => w.t > 0);

    this.moveAll(dt);
    this.moveShots(dt);
    this.stepGold(dt);

    // hits
    for (const s of this.shots) {
      if (s.dead || s.held || s.thrown) continue;
      for (const p of this.players.values()) {
        if (p.popped) continue;
        if (Math.hypot(s.x - p.x, s.y - p.y) < s.r + size(p) - 2) {
          if (p.shieldT > 0) { s.dead = true; break; }
          if (p.inv <= 0 && !mod(p, 'god')) { s.dead = true; this.hurt(p); break; }
        }
      }
    }
    for (const r of this.rings) {
      r.rad += r.speed * dt;
      for (const p of this.players.values()) {
        if (p.popped) continue;
        const d = Math.hypot(p.x - CX, p.y - CY);
        if (Math.abs(d - r.rad) < 7 + size(p) - 3) {
          const a = gapOff(Math.atan2(p.y - CY, p.x - CX), r.gap, r.n);
          if (!(Math.abs(a) + (PR * 0.6) / Math.max(d, 1) < r.gapW / 2)) this.hurt(p);
        }
      }
    }
    this.rings = this.rings.filter((r) => r.rad < PAN + 20);
    for (const w of this.waves) w.rad += w.speed * dt;
    this.waves = this.waves.filter((w) => w.rad > EMR - 10 && w.rad < PAN + 20);
    this.shots = this.shots.filter((s) => !s.dead);
    for (const p of this.players.values()) if (p.held?.dead) p.held = null;

    if (!this.alive().length && this.players.size) {
      this.phase = 'fail';
      this.pt = 0;
      this.onRoundEnd?.('fail', []);
    }
  }

  /** Advanced mode: golden corn. Grab it to clear the pan around you, stun the middle and get half a heart back. */
  private stepGold(dt: number) {
    if (!advanced()) return;
    this.goldT -= dt * (1 + 0.5 * perk('gold'));
    if (!this.gold && this.goldT <= 0) {
      const a = rnd(0, Math.PI * 2), r = rnd(110, PAN - 40);
      this.gold = { x: CX + Math.cos(a) * r, y: CY + Math.sin(a) * r, t: 9 };
      this.goldT = 14;
    }
    const g = this.gold;
    if (!g) return;
    g.t -= dt;
    if (g.t <= 0) { this.gold = null; return; }
    for (const p of this.players.values()) {
      if (p.popped || Math.hypot(p.x - g.x, p.y - g.y) > PR + 18) continue;
      for (const s of this.shots) if (!s.held && Math.hypot(s.x - g.x, s.y - g.y) < 230) s.dead = true;
      this.stun = 2.5;
      p.hp = Math.min(maxHp(p), p.hp + 1);
      this.gold = null;
      if (!p.bot) gameEvent('coin');
      return;
    }
  }

  private moveAll(dt: number) {
    for (const p of this.players.values()) {
      if (p.popped) continue;
      if (p.bot) this.botThink(p, dt);
      if (p.bot || p.mx || p.my) {
        const l = Math.hypot(p.mx, p.my);
        const k = l > 1 ? 1 / l : 1;
        const speed = SPEED * (mod(p, 'zoom') ? 1.5 : 1) * (1 + 0.12 * card(p, 'fast'));
        [p.x, p.y] = keepOnPan(p.x + p.mx * k * speed * dt, p.y + p.my * k * speed * dt);
      }
    }
  }

  private moveShots(dt: number) {
    for (const s of this.shots) {
      if (s.dead) continue;
      if (s.held) {
        const p = [...this.players.values()].find((q) => q.held === s);
        if (!p || p.popped) { s.dead = true; continue; }
        s.x = p.x + p.ax * (PR + s.r + 6);
        s.y = p.y + p.ay * (PR + s.r + 6);
        continue;
      }
      s.life -= dt;
      if (s.home > 0 && !s.thrown) {
        const tg = this.players.get(s.target);
        if (tg && !tg.popped) {
          const want = Math.atan2(tg.y - s.y, tg.x - s.x);
          const cur = Math.atan2(s.vy, s.vx);
          const turn = clamp(wrapA(want - cur), -s.home * dt, s.home * dt);
          const sp = Math.hypot(s.vx, s.vy);
          s.vx = Math.cos(cur + turn) * sp;
          s.vy = Math.sin(cur + turn) * sp;
        }
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const dx = s.x - CX, dy = s.y - CY, d = Math.hypot(dx, dy);
      if (s.bounces > 0 && d > PAN - s.r) {
        const nx = dx / d, ny = dy / d, dot = s.vx * nx + s.vy * ny;
        if (dot > 0) { s.vx -= 2 * dot * nx; s.vy -= 2 * dot * ny; s.bounces--; }
      }
      if (s.life <= 0) { s.dead = true; continue; }
      const outward = s.vx * dx + s.vy * dy > 0;
      if (outward && d > PAN + 12 && !(s.thrown && d < PAN + 60)) { s.dead = true; continue; }
      if (!outward && s.inward && d < EMR) { s.dead = true; continue; }
      if (s.thrown) {
        for (const o of this.shots) {
          if (o === s || o.dead || o.thrown || o.held) continue;
          if (Math.hypot(o.x - s.x, o.y - s.y) < o.r + s.r + 4) o.dead = true;
        }
        if (d < EMR + s.r) { s.dead = true; this.stun = 3; }
      }
    }
  }

  // ---------- bots ----------
  private botThink(p: Player, dt: number) {
    p.think -= dt;
    p.holdT += dt;
    if (p.think > 0) return;
    // plan again every so often (better bots more often)
    p.think = 0.07 + (1 - p.skill) * 0.18;
    if (Math.random() < 0.02 || Math.hypot(p.wx - p.x, p.wy - p.y) < 30 || !p.wx) {
      const a = rnd(0, Math.PI * 2), r = rnd(120, 230);
      p.wx = CX + Math.cos(a) * r; p.wy = CY + Math.sin(a) * r;
    }
    // try standing still and 12 directions, look 0.8 s ahead, and pick the safest
    const seen = this.shots.filter((s) => !s.dead && !s.held && !s.thrown && Math.hypot(s.x - p.x, s.y - p.y) < 260 && Math.random() < 0.75 + p.skill * 0.3);
    const walls = [
      ...this.rings.map((r) => ({ rad: r.rad, speed: r.speed, gap: r.gap, gapW: r.gapW, n: r.n })),
      ...this.waves.map((w) => ({ rad: w.rad, speed: w.speed, gap: w.gap, gapW: w.gapW, n: w.n })),
    ];
    // a ring or wave is coming and we're not in its gap: head for the gap now
    let pull = 0.004;
    {
      const d = Math.hypot(p.x - CX, p.y - CY), a = Math.atan2(p.y - CY, p.x - CX);
      let soon = 9;
      for (const w of walls) {
        const ahead = (d - w.rad) / w.speed;
        if (ahead < 0 || ahead > 3 || ahead > soon) continue;
        const off = gapOff(a, w.gap, w.n);
        if (Math.abs(off) < w.gapW / 2 - 0.1) continue;
        soon = ahead;
        const r = clamp(d, 140, 220);
        p.wx = CX + Math.cos(a - off) * r; p.wy = CY + Math.sin(a - off) * r;
        pull = 0.03;
      }
    }
    let best = 0, bestCost = Infinity, stayHit = 9;
    for (let c = 0; c <= 12; c++) {
      const dx = c ? Math.cos((c / 12) * Math.PI * 2) : 0, dy = c ? Math.sin((c / 12) * Math.PI * 2) : 0;
      let cost = 0, firstHit = 9;
      for (let k = 1; k <= 8; k++) {
        const t = k * 0.1;
        const [x, y] = keepOnPan(p.x + dx * SPEED * t, p.y + dy * SPEED * t);
        for (const s of seen) {
          const sx = s.x + s.vx * t, sy = s.y + s.vy * t;
          if (Math.hypot(sx - x, sy - y) < s.r + PR + 5) { cost += 10 / (t + 0.1); firstHit = Math.min(firstHit, t); }
        }
        const d = Math.hypot(x - CX, y - CY), a = Math.atan2(y - CY, x - CX);
        for (const w of walls) {
          const rad = w.rad + w.speed * t;
          if (Math.abs(d - rad) < 12 + PR && !(Math.abs(gapOff(a, w.gap, w.n)) + PR / Math.max(d, 1) < w.gapW / 2 - 0.04)) { cost += 10 / (t + 0.1); firstHit = Math.min(firstHit, t); }
        }
        for (const w of this.warns) {
          if (t > w.t - 0.05 && Math.abs((w.horiz ? y : x) - w.pos) < 8 + PR + 6) { cost += 6 / (t + 0.1); firstHit = Math.min(firstHit, t); }
        }
      }
      const [ex, ey] = keepOnPan(p.x + dx * SPEED * 0.5, p.y + dy * SPEED * 0.5);
      cost += Math.hypot(ex - p.wx, ey - p.wy) * pull;
      const ed = Math.hypot(ex - CX, ey - CY);
      if (ed > PAN - 40) cost += 0.3;
      if (ed < EMR + 100) cost += (EMR + 100 - ed) * 0.02;
      if (c === 0) stayHit = firstHit;
      if (cost < bestCost - 0.001) { bestCost = cost; best = c; }
    }
    p.mx = best ? Math.cos((best / 12) * Math.PI * 2) : 0;
    p.my = best ? Math.sin((best / 12) * Math.PI * 2) : 0;
    const aim = Math.atan2(CY - p.y, CX - p.x);
    p.ax = Math.cos(aim); p.ay = Math.sin(aim);

    // powers: when it can't get out of the way in time
    const trapped = bestCost > 15 || stayHit < 0.25;
    if (p.ability === 'shield') {
      if (p.cd <= 0 && trapped && stayHit < 0.4 && Math.random() < p.skill) this.use(p.id);
    } else if (p.ability === 'heal') {
      if (p.cd <= 0 && ((trapped && stayHit < 0.4) || (p.hp < MAX_HP && seen.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 85))) && Math.random() < p.skill) this.use(p.id);
    } else if (p.held) {
      if (p.holdT > 0.35) this.use(p.id);
    } else if (p.cd <= 0 && seen.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 70) && Math.random() < p.skill * 0.6) {
      p.holdT = 0;
      this.use(p.id);
    }
  }

  snapshot(): Snap {
    const ps: number[] = [];
    for (const p of this.players.values()) {
      const flags = (p.popped ? 1 : 0) | (p.shieldT > 0 ? 2 : 0) | (p.chompT > 0 ? 4 : 0) | (p.inv > 0 && !p.popped && this.phase !== 'ready' ? 8 : 0) | (p.held ? 16 : 0) | (p.watching ? 32 : 0);
      ps.push(p.id, Math.round(p.x), Math.round(p.y), p.hp, flags, Math.round(p.cd * 10), Math.round(Math.atan2(p.ay, p.ax) * 100), Math.round(Math.min(p.popT, 9) * 100), Math.round(p.shieldT * 10));
    }
    const sh: number[] = [];
    for (const s of this.shots) {
      if (s.held) continue;
      sh.push(Math.round(s.x), Math.round(s.y), Math.round(s.vx), Math.round(s.vy), s.r, s.shape, s.color, s.thrown ? 1 : 0);
    }
    const rg: number[] = [];
    for (const r of this.rings) rg.push(Math.round(r.rad), Math.round(r.speed), Math.round(r.gap * 100), Math.round(r.gapW * 100), r.n);
    const wn: number[] = [];
    for (const w of this.warns) wn.push(w.horiz ? 1 : 0, Math.round(w.pos), Math.round(w.t * 10), w.fromStart ? 1 : 0);
    const st = STAGES[this.stage];
    const tl = this.phase === 'ready' ? READY_TIME - this.pt : this.phase === 'play' ? st.time - this.pt : this.phase === 'melt' ? MELT_TIME - this.pt : this.phase === 'clear' ? CLEAR_TIME - this.pt : FAIL_TIME - this.pt;
    return {
      t: 's', ph: this.phase, st: this.stage, tl: Math.round(tl * 10) / 10, clock: Math.round(this.clock * 100) / 100,
      stun: Math.round(this.stun * 10) / 10, spiral: this.spiralT > 0 ? 1 : 0, round: this.round, won: this.won, ps, sh, rg, wn,
      ...(this.gold ? { gc: [Math.round(this.gold.x), Math.round(this.gold.y)] as [number, number] } : {}),
    };
  }
}
