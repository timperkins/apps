// Zero to King: the rules. No page or canvas in here, so scripts/zero-check.ts can play whole games in Node.
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import {
  ASKS, BREAD, BUILDS, BUY_AT, CASTLE_PEOPLE, CHEERS, FAVORS, FOODS, FOUNTAIN, HOMES, INSULTS, KINGDOMS, MEH, PEOPLE, PIGS, POND, RANKS,
  SHOP, SPOTS, STAGE, buildCost, kingdom, plotsOf, sizeOf, spot,
  type BKind, type FavorKind, type ItemId, type KId, type Place, type Rect,
} from './data';

export const PLAYER_H = 70;
const TAU = Math.PI * 2;
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

export interface KState { b: number[]; dirty: boolean[]; people: number; mood: number; tax: number; bank: number; raid: number; king: boolean }
export interface Save {
  v: 1; likes: number[]; coins: number; bread: number; food: number; items: Record<ItemId, number>; rank: number; favors: number; caught: number; splats: number;
  k: Partial<Record<KId, KState>>; place: Place; t: number; won: boolean; muted: boolean;
}
export function freshSave(): Save {
  return {
    v: 1, likes: PEOPLE.map((_, i) => (i === 0 ? -100 : -98 + ((i * 7) % 20))), coins: 0, bread: 0, food: 0,
    items: { outfit: 0, boots: 0, basket: 0, umbrella: 0, broom: 0 }, rank: 0, favors: 0, caught: 0, splats: 0, k: {}, place: 'town', t: 0, won: false, muted: false,
  };
}

export interface Npc { i: number; x: number; y: number; tx: number; ty: number; wait: number; face: number; step: number; cd: number; say: string; sayT: number; ask: FavorKind | null; bread: number; arm: number; hx: number; hy: number; stuck: number }
export type FoeKind = 'rat' | 'bandit' | 'mold' | 'flinger' | 'king';
export interface Foe { kind: FoeKind; x: number; y: number; hp: number; max: number; cd: number; flash: number; face: number; step: number; tx: number; ty: number; kx: number; ky: number; n: number; plot: number; dead?: boolean }
/** Something flying through the air. */
export interface Fly { e: string; sx: number; sy: number; x: number; y: number; t: number; dur: number; from: 'town' | 'fan' | 'foe' | 'me' | 'tower'; owner?: Npc | Foe; target?: Foe; dmg: number }
export interface Drop { kind: 'food' | 'coin'; e: string; x: number; y: number; life: number; n: number }
export interface Splat { x: number; y: number; life: number; c: string }
export interface Quest { kind: FavorKind; who: number; done: boolean; n: number; to: number; pie: number; full: boolean; x: number; y: number; bushes: { x: number; y: number; open: boolean }[]; ring: number; pos: number; hits: number; fixing: boolean }
export interface Town { kind: 'fire' | 'bandits'; spot: number; t: number; n: number }
export interface Note { lane: number; at: number; state: 0 | 1 | 2 }
export interface Show { t: number; notes: Note[]; end: number; last: string; lastT: number }
export type Fx = { k: 'snd'; id: string } | { k: 'txt'; x: number; y: number; s: string; c: string } | { k: 'puff'; x: number; y: number; c: string; n: number } | { k: 'big'; s: string; sub: string } | { k: 'toast'; s: string } | { k: 'shake'; n: number };
export type Use = { label: string; icon: string; act: () => void; open?: 'shop' | 'bakery' | 'office' | 'ask' };

const CARDS: Card[] = [
  { id: 'feet', icon: '👟', name: 'Quick feet', note: 'Walk 12% faster.' },
  { id: 'charm', icon: '😎', name: 'Charm', note: 'People like you 20% faster.' },
  { id: 'purse', icon: '👛', name: 'Deep purse', note: 'Get 25% more coins.' },
  { id: 'arm', icon: '💪', name: 'Strong arm', note: 'Bonk and throw 40% harder.' },
  { id: 'reach', icon: '🧤', name: 'Big hands', note: 'Catch food from farther away.' },
];

export class Game {
  place: Place = 'town';
  p = { x: 1200, y: 1040, vx: 0, vy: 0, face: 1, step: 0, swing: 0, cd: 0, stink: 0, stun: 0, umb: 0, washT: 0 };
  move = { x: 0, y: 0 };
  npcs: Npc[] = [];
  foes: Foe[] = [];
  flies: Fly[] = [];
  drops: Drop[] = [];
  splats: Splat[] = [];
  solids: Rect[] = [];
  quest: Quest | null = null;
  chicken: { x: number; y: number; a: number; t: number; face: number } | null = null;
  town: Town | null = null;
  bucket = false;
  show: Show | null = null;
  fx: Fx[] = [];
  openAsk: number | null = null;
  asker: { x: number; y: number; i: number } | null = null;
  askLast = -1;
  raid = false; raidT = 45; askT = 25; raidLife = 0;
  eventT = 70; showCd = 0; throwCd = 2; offerT = 0; kFace = 0;
  ended = false;
  constructor(public s: Save) {
    resetPerks();
    this.go(s.place, true);
  }

  // ---------- small helpers ----------
  get k(): KState | null { return this.place === 'town' ? null : this.s.k[this.place] ?? null; }
  snd(id: string) { this.fx.push({ k: 'snd', id }); }
  txt(x: number, y: number, s: string, c = '#fff') { this.fx.push({ k: 'txt', x, y, s, c }); }
  puff(x: number, y: number, c: string, n = 8) { this.fx.push({ k: 'puff', x, y, c, n }); }
  toast(s: string) { this.fx.push({ k: 'toast', s }); }
  big(s: string, sub = '') { this.fx.push({ k: 'big', s, sub }); }
  say(n: Npc, s: string, t = 3) { n.say = s; n.sayT = t; }
  like(i: number) { return this.s.likes[i]; }
  /** How popular you are, 0 to 100. */
  get pop() { let t = 0; for (const l of this.s.likes) t += l; return clamp((t / this.s.likes.length + 100) / 2, 0, 100); }
  /** Your place out of the 100 people in the kingdom. */
  get number() { return clamp(Math.round(100 - (this.pop - 6) * 1.18), 1, 100); }
  get canBuy() { return this.pop >= BUY_AT || KINGDOMS.some((k) => this.s.k[k.id]); }
  get speed() { return 205 * (1 + this.s.items.boots * 0.13) * (1 + perk('feet') * 0.12) * (modOn('turbo') ? 1.6 : 1); }
  get basket() { return 6 + this.s.items.basket * 6; }
  get dmg() { return [1, 1.6, 2.6, 4.2, 7][this.s.items.broom] * (1 + perk('arm') * 0.4) * (modOn('mega') ? 4 : 1); }
  earn(n: number, x = this.p.x, y = this.p.y - 90) {
    n = Math.max(1, Math.round(n * (1 + perk('purse') * 0.25) * (modOn('rich') ? 5 : 1)));
    this.s.coins += n; this.txt(x, y, `+${n} 🪙`, '#ffe066'); this.snd('coin'); gameEvent('coin', n);
  }
  pay(n: number) { if (this.s.coins < n) { this.toast(`You need ${n} 🪙`); this.snd('no'); return false; } this.s.coins -= n; return true; }
  gain(i: number, amt: number, show = true) {
    if (amt > 0) amt *= (1 + this.s.items.outfit * 0.2) * (1 + perk('charm') * 0.2);
    this.s.likes[i] = clamp(this.s.likes[i] + amt, -100, 100);
    const n = this.npcs.find((q) => q.i === i);
    if (n && show && Math.abs(amt) >= 1) this.txt(n.x, n.y - 88, amt > 0 ? '💗' : '💢', '#fff');
    this.rankUp();
  }
  gainAll(amt: number) { for (let i = 0; i < this.s.likes.length; i++) this.gain(i, amt, amt >= 3); }
  rankUp() {
    const next = RANKS[this.s.rank + 1];
    if (!next || this.pop < next.at) return;
    this.s.rank++;
    this.big(`${next.icon} ${next.name}!`, next.note); this.snd('win'); gameEvent('win');
    if (this.place === 'town') offerCards(`You're now: ${next.name}!`, CARDS);
  }

  // ---------- going places ----------
  go(place: Place, quiet = false) {
    if (place !== 'town' && !this.s.k[place]) place = 'town';
    this.place = this.s.place = place;
    this.foes = []; this.flies = []; this.drops = []; this.splats = []; this.npcs = []; this.quest = null; this.chicken = null; this.town = null;
    this.bucket = false; this.show = null; this.asker = null; this.openAsk = null; this.raid = false; this.raidT = 50; this.askT = 25; this.eventT = 60;
    this.p.stink = 0; this.p.swing = 0; this.p.stun = 0;
    if (place === 'town') {
      this.p.x = 1200; this.p.y = 1050;
      this.npcs = PEOPLE.map((_, i) => { const h = HOMES[i % HOMES.length]; return this.npc(i, h.x + rnd(60, -60), h.y + rnd(70, 25), h.x, h.y + 40); });
      this.offers();
    } else { this.p.x = 900; this.p.y = 520; this.crowd(); }
    this.walls();
    if (!quiet) this.snd('door');
  }
  private npc(i: number, x: number, y: number, hx: number, hy: number): Npc {
    return { i, x, y, tx: x, ty: y, wait: rnd(3), face: 1, step: 0, cd: rnd(4, 1), say: '', sayT: 0, ask: null, bread: 0, arm: 0, hx, hy, stuck: 0 };
  }
  walls() {
    this.solids = [];
    const add = (x: number, y: number, w: number, d: number) => this.solids.push({ x: x - w / 2, y: y - d, w, h: d });
    if (this.place === 'town') {
      for (const s of SPOTS) add(s.x, s.y, s.w, s.d);
      add(FOUNTAIN.x, FOUNTAIN.y + 40, 150, 78); add(STAGE.x, STAGE.y, STAGE.w, STAGE.d); add(PIGS.x, PIGS.y, PIGS.w, PIGS.d);
      add(POND.x, POND.y + POND.ry * 0.8, POND.rx * 1.7, POND.ry * 1.6);
    } else {
      const k = this.k!;
      plotsOf(this.place).forEach((q, i) => { if (k.b[i] > 0) { const b = BUILDS[q.kind]; add(q.x, q.y, b.w, b.d); } });
    }
    this.push(this.p, 16);
  }
  /** Keeps the people walking around in your kingdom the same as the number who live there (up to 22 on screen). */
  crowd() {
    const want = Math.min(22, Math.floor(this.k!.people));
    while (this.npcs.length < want) { const i = this.npcs.length; this.npcs.push(this.npc((i * 7 + 1) % PEOPLE.length, 900 + rnd(500, -500), 800 + rnd(300, -200), 900 + rnd(550, -550), 800 + rnd(350, -200))); }
    this.npcs.length = want;
  }
  push(e: { x: number; y: number }, r: number) {
    let hit: Rect | null = null;
    for (const s of this.solids) {
      const l = s.x - r, t = s.y - r * 0.7, R = s.x + s.w + r, b = s.y + s.h + r * 0.7;
      if (e.x <= l || e.x >= R || e.y <= t || e.y >= b) continue;
      hit = s;
      const m = Math.min(e.x - l, R - e.x, e.y - t, b - e.y);
      if (m === e.x - l) e.x = l; else if (m === R - e.x) e.x = R; else if (m === e.y - t) e.y = t; else e.y = b;
    }
    const z = sizeOf(this.place);
    e.x = clamp(e.x, 40, z.w - 40); e.y = clamp(e.y, 150, z.h - 40);
    return hit;
  }
  /** Which way to walk to get to a spot, going around buildings. */
  way(e: { x: number; y: number }, tx: number, ty: number, r = 18): { x: number; y: number } {
    let gx = tx, gy = ty, best = 1;
    const m = r * 0.6, o = r + 7;
    // How far along the line from a to b you'd bump into the box (1 = never).
    const bump = (s: Rect, ax: number, ay: number, bx: number, by: number) => {
      const l = s.x - m, t = s.y - m, R = s.x + s.w + m, u = s.y + s.h + m, dx = bx - ax, dy = by - ay;
      if (bx > l && bx < R && by > t && by < u) return 1; // it's inside: just walk up to the wall
      let lo = 0, hi = 1;
      for (const [p, d, q, w] of [[ax, dx, l, R], [ay, dy, t, u]]) {
        if (Math.abs(d) < 1e-9) { if (p <= q || p >= w) return 1; continue; }
        const i = (q - p) / d, j = (w - p) / d;
        lo = Math.max(lo, Math.min(i, j)); hi = Math.min(hi, Math.max(i, j));
      }
      return lo < hi ? lo : 1;
    };
    for (const s of this.solids) {
      const at = bump(s, e.x, e.y, tx, ty);
      if (at >= best) continue;
      best = at;
      // Go by the corner that makes the shortest trip around it.
      const c = [[s.x - o, s.y - o], [s.x + s.w + o, s.y - o], [s.x + s.w + o, s.y + s.h + o], [s.x - o, s.y + s.h + o]];
      const rest = c.map(([x, y]) => (bump(s, x, y, tx, ty) >= 1 ? Math.hypot(tx - x, ty - y) : 1e6));
      let len = 1e9;
      c.forEach(([x, y], i) => {
        const near = Math.hypot(x - e.x, y - e.y);
        if (near < 7 || bump(s, e.x, e.y, x, y) < 1) return;
        const go = near + Math.min(rest[i], ...[1, 3].map((j) => { const n = (i + j) % 4; return Math.hypot(c[n][0] - x, c[n][1] - y) + rest[n]; }));
        if (go < len) { len = go; gx = x; gy = y; }
      });
    }
    const d = Math.hypot(gx - e.x, gy - e.y) || 1;
    return { x: (gx - e.x) / d, y: (gy - e.y) / d };
  }
  private walk(e: { x: number; y: number; face: number; step: number }, tx: number, ty: number, sp: number, dt: number) {
    const w = this.way(e, tx, ty, 14);
    e.x += w.x * sp * dt; e.y += w.y * sp * dt;
    if (Math.abs(w.x) > 0.2) e.face = w.x > 0 ? 1 : -1;
    e.step += sp * dt * 0.05;
    this.push(e, 12);
  }

  // ---------- favors ----------
  offers() {
    const open = this.npcs.filter((n) => n.ask).length;
    if (open >= 5 || this.quest) return;
    const free = this.npcs.filter((n) => !n.ask);
    // The ones who like you least get asked for first, but the Baron holds out until people like you.
    free.sort((a, b) => this.like(a.i) + rnd(70) - this.like(b.i) - rnd(70));
    const kinds = Object.keys(FAVORS) as FavorKind[];
    for (const n of free) {
      if (this.npcs.filter((q) => q.ask).length >= 5) break;
      if (n.i === 0 && this.pop < 40) continue;
      const used = new Set(this.npcs.map((q) => q.ask));
      const left = kinds.filter((q) => !used.has(q));
      n.ask = pick(left.length ? left : kinds);
    }
  }
  private around(x: number, y: number, lo: number, hi: number) {
    const z = sizeOf(this.place);
    for (let i = 0; i < 40; i++) {
      const a = rnd(TAU), d = rnd(hi, lo), q = { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d };
      if (q.x < 90 || q.y < 220 || q.x > z.w - 90 || q.y > z.h - 90) continue;
      if (this.solids.some((s) => q.x > s.x - 40 && q.x < s.x + s.w + 40 && q.y > s.y - 40 && q.y < s.y + s.h + 60)) continue;
      return q;
    }
    return { x: 1200, y: 1100 };
  }
  take(n: Npc) {
    if (!n.ask || this.quest) return;
    const kind = n.ask;
    let to = n.i;
    while (to === n.i) to = Math.floor(rnd(this.npcs.length));
    const h = { x: n.hx, y: n.hy };
    const at = kind === 'fix' ? { x: h.x + 105, y: h.y + 25 } : kind === 'water' ? { x: h.x - 110, y: h.y + 20 } : this.around(h.x, h.y, 60, 200);
    this.quest = { kind, who: n.i, done: false, n: 0, to, pie: 3, full: false, x: at.x, y: at.y, bushes: [], ring: 0, pos: 0, hits: 0, fixing: false };
    if (kind === 'chicken') { const q = this.around(n.x, n.y, 380, 700); this.chicken = { ...q, a: 0, t: 0, face: 1 }; }
    if (kind === 'rats') for (let i = 0; i < 5; i++) { const q = this.around(at.x, at.y, 10, 130); this.foes.push(this.foe('rat', q.x, q.y, 1)); }
    if (kind === 'ring') { for (let i = 0; i < 4; i++) this.quest.bushes.push({ ...this.around(h.x, h.y, 120, 480), open: false }); this.quest.ring = Math.floor(rnd(4)); }
    this.say(n, FAVORS[kind].ask.replace('{to}', PEOPLE[to].name), 5);
    n.ask = null;
    this.snd('talk');
  }
  /** One line for the top of the screen: what to do now. */
  task(): string {
    const q = this.quest, t = this.town;
    if (this.place !== 'town') {
      const king = this.foes.find((f) => f.kind === 'king');
      if (king) return 'Catch his food to throw it back at him!';
      if (this.raid) return `🧀 The Moldy Army is here! ${this.foes.length} left. Bonk them!`;
      const k = this.k!;
      if (k.dirty.some(Boolean)) return '🧹 A building got splatted. Go clean it so it works again.';
      if (this.asker) return '❗ Somebody at the castle wants to ask you something.';
      if (k.b[0] >= 5 && !k.king) return '🔔 Ring the castle bell when you\'re ready to fight the Moldy King.';
      const need = CASTLE_PEOPLE[k.b[0]];
      return k.b[0] < 5 ? `Next castle: ${buildCost('castle', k.b[0])} 🪙 and ${need} people. ${k.people < need ? 'Build houses and farms.' : ''}` : 'Rule your happy kingdom!';
    }
    if (this.p.stink >= 5) return '🤢 You\'re too stinky! Wash in the fountain.';
    if (t?.kind === 'fire') return this.bucket ? '🔥 Throw the water on the fire!' : `🔥 Fire! Get water from the fountain (${t.n}/3).`;
    if (t?.kind === 'bandits') return `🥷 Bandits! Bonk them! ${this.foes.filter((f) => f.kind === 'bandit').length} left.`;
    if (!q) return this.canBuy && !Object.keys(this.s.k).length ? '👑 You\'re popular! Buy a kingdom at the Royal Land Office.' : 'Find somebody with a ❗ and help them.';
    const who = PEOPLE[q.who].name;
    if (q.done) return `Go back to ${who}!`;
    switch (q.kind) {
      case 'chicken': return 'Catch the chicken!';
      case 'pie': return `Take the pie to ${PEOPLE[q.to].name} ${'🥧'.repeat(q.pie)}`;
      case 'rats': return `Bonk the rats! ${this.foes.filter((f) => f.kind === 'rat').length} left.`;
      case 'water': return q.full ? `Water ${who}'s garden (${q.n}/2)` : `Get water from the fountain (${q.n}/2)`;
      case 'fix': return `Fix ${who}'s fence (${q.hits}/3)`;
      case 'ring': return 'Look in the sparkly bushes.';
    }
  }
  /** Where the arrow points. */
  guide(): { x: number; y: number } | null {
    const p = this.p, q = this.quest, t = this.town;
    const near = <T extends { x: number; y: number }>(a: T[]) => a.reduce<T | null>((b, c) => (!b || dist(c, p) < dist(b, p) ? c : b), null);
    if (this.place !== 'town') {
      if (this.foes.length) return near(this.foes);
      const k = this.k!, plots = plotsOf(this.place), d = k.dirty.findIndex(Boolean);
      if (d >= 0) return plots[d];
      return this.asker;
    }
    if (p.stink >= 5) return FOUNTAIN;
    if (t?.kind === 'fire') return this.bucket ? HOMES[t.spot] : FOUNTAIN;
    if (t?.kind === 'bandits') return near(this.foes.filter((f) => f.kind === 'bandit'));
    if (!q) return this.canBuy && !Object.keys(this.s.k).length ? spot('office') : near(this.npcs.filter((n) => n.ask));
    if (q.done) return this.npcs[q.who];
    switch (q.kind) {
      case 'chicken': return this.chicken;
      case 'pie': return this.npcs[q.to];
      case 'rats': return near(this.foes.filter((f) => f.kind === 'rat'));
      case 'water': return q.full ? q : FOUNTAIN;
      case 'fix': return q;
      case 'ring': return near(q.bushes.filter((b) => !b.open));
    }
  }
  private thanks(n: Npc) {
    const q = this.quest!;
    this.quest = null; this.chicken = null;
    this.s.favors++;
    this.gain(q.who, 55); this.gainAll(1.4);
    this.earn(FAVORS[q.kind].pay * (q.kind === 'pie' ? 0.5 + q.pie / 6 : 1) + this.s.rank * 2, n.x, n.y - 110);
    this.say(n, pick(['Thank you!', 'Wow, thanks!', 'Maybe I was wrong about you.', 'You\'re kind!']));
    this.snd('good');
    this.offerT = 1.5;
    if (n.i === 0) this.toast('Even Baron Grumbleton likes you now!');
  }

  // ---------- what the E button does right here ----------
  use(): Use | null {
    const p = this.p, near = (o: { x: number; y: number }, r: number) => dist(p, o) < r;
    if (p.stun > 0 || this.show) return null;
    const act = (icon: string, label: string, f: () => void, open?: Use['open']): Use => ({ icon, label, act: f, open });
    if (this.place === 'town') {
      const q = this.quest, t = this.town;
      if (t?.kind === 'fire' && this.bucket && near(HOMES[t.spot], 120)) return act('💦', 'Throw water', () => this.douse());
      const well = near(FOUNTAIN, 135);
      if (well) {
        if (t?.kind === 'fire' && !this.bucket) return act('🪣', 'Fill bucket', () => { this.bucket = true; this.snd('water'); });
        if (p.stink >= 2) return act('🫧', 'Wash', () => this.wash());
        if (q?.kind === 'water' && !q.done && !q.full) return act('🪣', 'Fill bucket', () => { q.full = true; this.snd('water'); });
        if (p.stink > 0) return act('🫧', 'Wash', () => this.wash());
      }
      if (q && !q.done) {
        if (q.kind === 'water' && q.full && near(q, 75)) return act('💧', 'Water garden', () => { q.full = false; q.n++; this.snd('water'); this.puff(q.x, q.y, '#7ec8ff', 14); if (q.n >= 2) q.done = true; });
        if (q.kind === 'fix' && near(q, 75)) return act('🔨', 'Hammer!', () => this.hammer());
        if (q.kind === 'ring') { const b = q.bushes.find((c) => !c.open && near(c, 70)); if (b) return act('🌿', 'Look inside', () => this.look(q.bushes.indexOf(b))); }
        if (q.kind === 'pie' && near(this.npcs[q.to], 80)) return act('🥧', 'Give pie', () => { q.done = true; this.gain(q.to, 14); this.say(this.npcs[q.to], 'Mmm, pie!'); this.snd('good'); });
      }
      if (q?.done && near(this.npcs[q.who], 80)) return act('🎁', 'All done!', () => this.thanks(this.npcs[q.who]));
      if (near({ x: PIGS.x, y: PIGS.y }, 190) && this.s.food > 0) return act('🐷', `Feed pigs (${this.s.food})`, () => { const n = this.s.food; this.s.food = 0; this.earn(n * (1.5 + this.s.items.basket * 0.5)); this.snd('pig'); });
      if (near(STAGE, 120) && this.s.rank >= 1 && !t) return this.showCd > 0 ? null : act('🎤', 'Do a show', () => this.startShow());
      const door = (id: string) => near(spot(id), 80);
      if (door('shop')) return act('🛍️', 'Shop', () => { /* the page opens it */ }, 'shop');
      if (door('bakery')) return act('🥖', `Buy bread (${BREAD} 🪙)`, () => { if (this.pay(BREAD)) { this.s.bread++; this.snd('buy'); this.txt(p.x, p.y - 90, '+1 🥖'); } });
      if (door('office')) return act('📜', 'Land Office', () => { /* the page opens it */ }, 'office');
      const by = this.npcs.filter((n) => near(n, 72)).sort((a, b) => dist(a, p) - dist(b, p));
      const asks = by.find((n) => n.ask);
      if (asks && !q) return act('❗', `Help ${PEOPLE[asks.i].name}`, () => { if (p.stink >= 4) { this.say(asks, 'Pee-yew! Wash first!'); this.snd('no'); } else this.take(asks); });
      const hungry = by.find((n) => n.bread <= 0 && this.like(n.i) < 100);
      if (hungry && this.s.bread > 0) return act('🥖', `Give bread (${this.s.bread})`, () => { this.s.bread--; hungry.bread = 50; this.gain(hungry.i, 22); this.say(hungry, 'For me? Thanks!'); this.snd('good'); });
      if (by[0]) return act('💬', 'Say hi', () => { const l = this.like(by[0].i); this.say(by[0], l < -15 ? pick(INSULTS) : l < 40 ? pick(MEH) : pick(CHEERS)); this.snd('talk'); });
      return null;
    }
    const k = this.k!, plots = plotsOf(this.place);
    if (this.asker && near(this.asker, 80)) return act('❗', 'Listen', () => { /* the page opens it */ }, 'ask');
    let bi = -1, bd = 150;
    plots.forEach((q, i) => { const w = k.b[i] ? BUILDS[q.kind].w / 2 : 30, d = Math.hypot(Math.max(0, Math.abs(p.x - q.x) - w), p.y - q.y + (p.y < q.y ? 30 : 0)); if (d < Math.min(bd, 95)) { bd = d; bi = i; } });
    if (bi < 0) return null;
    const q = plots[bi], lv = k.b[bi], b = BUILDS[q.kind];
    if (k.dirty[bi]) return act('🧽', `Clean the ${b.name}`, () => { k.dirty[bi] = false; this.snd('water'); this.puff(q.x, q.y - 40, '#fff', 14); });
    if (lv >= 5) return q.kind === 'castle' && !this.foes.length ? act('🔔', k.king ? 'Fight the Moldy King again' : 'Fight the Moldy King', () => this.callKing()) : null;
    const cost = buildCost(q.kind, lv);
    if (q.kind === 'castle') {
      const need = CASTLE_PEOPLE[lv];
      if (k.people < need) return act('🔒', `Castle needs ${need} people`, () => { this.toast(`You have ${Math.floor(k.people)} people. Build more houses and farms.`); this.snd('no'); });
    } else if (lv >= k.b[0]) return act('🔒', 'Upgrade the castle first', () => { this.toast('Buildings can only be as high as your castle.'); this.snd('no'); });
    return act(b.icon, `${lv ? `${b.name} level ${lv + 1}` : `Build ${b.name}`} (${cost} 🪙)`, () => {
      if (!this.pay(cost)) return;
      k.b[bi]++; this.walls(); this.snd('build'); this.puff(q.x, q.y - 30, '#e8d4a8', 22);
      this.txt(q.x, q.y - 130, b.note, '#fff');
      if (q.kind === 'castle') { this.big('🏰 Castle upgraded!', `Now every building can go up to level ${k.b[0]}.`); this.snd('win'); gameEvent('win'); }
    });
  }
  press() { const u = this.use(); if (u && !u.open) u.act(); return u; }

  private wash() { this.p.stink = 0; this.p.washT = 1; this.snd('water'); this.puff(this.p.x, this.p.y - 40, '#bfe8ff', 22); }
  private hammer() {
    const q = this.quest!, ok = Math.abs(q.pos - 0.5) < 0.17;
    q.fixing = true;
    if (ok) { q.hits++; this.snd('build'); this.puff(q.x, q.y - 20, '#c89a5a', 8); if (q.hits >= 3) { q.done = true; this.snd('good'); } }
    else { this.snd('no'); this.txt(q.x, q.y - 60, 'Missed!', '#ffb0a0'); }
  }
  private look(i: number) {
    const q = this.quest!; q.bushes[i].open = true; this.puff(q.bushes[i].x, q.bushes[i].y - 20, '#5fae4a', 12);
    if (i === q.ring) { q.done = true; this.snd('good'); this.txt(q.bushes[i].x, q.bushes[i].y - 60, '💍 Found it!'); } else { this.snd('talk'); this.txt(q.bushes[i].x, q.bushes[i].y - 60, pick(['Nope!', 'A frog!', 'Just leaves.', 'An old sock!'])); }
  }
  private douse() {
    const t = this.town!, h = HOMES[t.spot];
    this.bucket = false; t.n++; this.snd('water'); this.puff(h.x, h.y - 70, '#7ec8ff', 24);
    if (t.n >= 3) { this.town = null; this.eventT = rnd(110, 80); this.big('💦 You put out the fire!', 'The whole town saw it.'); this.gainAll(5); this.earn(30 + this.s.rank * 6); this.snd('win'); }
  }

  // ---------- the stage show ----------
  startShow() {
    const notes: Note[] = [];
    let at = 2;
    for (let i = 0; i < 16; i++) { notes.push({ lane: Math.floor(rnd(4)), at, state: 0 }); at += i > 9 ? 0.55 : i % 4 === 3 ? 0.95 : 0.7; }
    this.show = { t: 0, notes, end: at + 0.8, last: '', lastT: 0 };
    this.p.x = STAGE.x; this.p.y = STAGE.y + 8; this.flies = [];
    this.snd('show');
  }
  hitNote(lane: number) {
    const s = this.show; if (!s) return;
    const n = s.notes.find((q) => !q.state && q.lane === lane && Math.abs(q.at - s.t) < 0.24);
    s.lastT = 0.5;
    if (n) { n.state = 1; s.last = Math.abs(n.at - s.t) < 0.1 ? 'Perfect!' : 'Nice!'; this.fx.push({ k: 'snd', id: `n${lane}` }); } else { s.last = 'Oops!'; this.snd('no'); }
  }
  private stepShow(dt: number) {
    const s = this.show!; s.t += dt; s.lastT -= dt;
    for (const n of s.notes) if (!n.state && s.t > n.at + 0.24) { n.state = 2; s.last = 'Missed!'; s.lastT = 0.5; }
    if (s.t < s.end) return;
    const ok = s.notes.filter((n) => n.state === 1).length, f = ok / s.notes.length;
    this.show = null; this.showCd = 60; this.p.y = STAGE.y + 40;
    if (f >= 0.4) {
      this.gainAll(0.5 + f * 2.5); this.earn(f * (18 + this.s.rank * 6)); this.snd('cheer');
      this.big(f > 0.9 ? '🌟 What a show!' : f > 0.65 ? '👏 Great show!' : '🙂 Not bad!', `You hit ${ok} of ${s.notes.length}. People like you more!`);
    } else { this.big('🍅 Boooo!', `You hit ${ok} of ${s.notes.length}. Try again in a minute.`); this.snd('no'); for (let i = 0; i < 5; i++) this.toss('town', this.p.x + rnd(300, -300), this.p.y + 250, this.p.x + rnd(70, -70), this.p.y + rnd(40, -10)); }
  }

  // ---------- throwing and catching ----------
  toss(from: Fly['from'], sx: number, sy: number, x: number, y: number, o: Partial<Fly> = {}) {
    this.flies.push({ e: from === 'fan' ? pick(['🌸', '🌹', '🌼', '🪙']) : pick(FOODS), sx, sy, x, y, t: 0, dur: 1.05, from, dmg: 0, ...o });
  }
  swing() {
    const p = this.p;
    if (p.cd > 0 || p.stun > 0 || this.show) return;
    p.swing = 0.34; p.cd = modOn('quick') ? 0.2 : 0.42; this.snd('swing');
    for (const f of [...this.foes]) {
      if (dist(f, p) > (f.kind === 'king' ? 125 : 88)) continue;
      const a = Math.atan2(f.y - p.y, f.x - p.x), kick = f.kind === 'king' ? 40 : 330;
      f.kx = Math.cos(a) * kick; f.ky = Math.sin(a) * kick;
      this.hurt(f, this.dmg);
    }
  }
  hurt(f: Foe, d: number) {
    if (f.dead) return;
    f.hp -= d; f.flash = 0.15; this.snd('bonk'); this.puff(f.x, f.y - 30, f.kind === 'bandit' || f.kind === 'rat' ? '#ddd' : '#9ad04a', 6);
    if (f.kind === 'king') {
      const part = f.hp / f.max;
      if ((f.n === 0 && part < 0.66) || (f.n === 1 && part < 0.33)) { f.n++; this.big('🧀 "Moldlings, get them!"', ''); for (let i = 0; i < 4; i++) this.foes.push(this.foe('mold', f.x + rnd(120, -120), f.y + rnd(60, -20), this.k!.raid + 3)); }
    }
    if (f.hp > 0) return;
    f.dead = true; gameEvent('ko'); this.puff(f.x, f.y - 30, '#fff', 14);
    if (f.kind === 'king') return this.beatKing(f);
    if (this.place !== 'town') for (let i = 0; i < 2; i++) this.drops.push({ kind: 'coin', e: '🪙', x: f.x + rnd(30, -30), y: f.y + rnd(20, -20), life: 20, n: Math.ceil((3 + this.income() * 1.2) * (f.kind === 'flinger' ? 1.3 : 1)) });
  }
  private stepFlies(dt: number) {
    const p = this.p, reach = 80 + perk('reach') * 18;
    this.flies = this.flies.filter((f) => {
      f.t += dt;
      if (f.target) { f.x = f.target.x; f.y = f.target.y; if (f.target.dead) return false; }
      const mine = f.from === 'me' || f.from === 'tower';
      if (!mine && f.from !== 'fan' && p.swing > 0 && f.t > f.dur * 0.55 && dist(f, p) < reach) { this.catchIt(f); return false; }
      if (f.t < f.dur) return true;
      if (f.target) { this.hurt(f.target, f.dmg); if (f.from === 'me') this.splats.push({ x: f.x, y: f.y, life: 6, c: '#8aa84a' }); return false; }
      if (f.from === 'fan') { this.drops.push({ kind: 'coin', e: f.e, x: f.x, y: f.y, life: 14, n: 1 + Math.floor(this.s.rank / 2) }); return false; }
      if (dist(f, p) < 34 && !this.show && p.washT <= 0) this.splatMe(f);
      else { this.splats.push({ x: f.x, y: f.y, life: 9, c: pick(['#8aa84a', '#c8543a', '#d8b84a', '#7a8a4a']) }); this.snd('splat'); if (this.place === 'town') this.drops.push({ kind: 'food', e: f.e, x: f.x, y: f.y, life: 14, n: 1 }); }
      return false;
    });
  }
  private catchIt(f: Fly) {
    this.s.caught++; this.snd('catch'); this.txt(this.p.x, this.p.y - 95, 'Caught it!', '#c8ff9a');
    if (this.place === 'town') {
      if (this.s.food < this.basket) this.s.food++; else this.toast('Your basket is full. Feed the pigs!');
      const n = f.owner as Npc | undefined;
      if (n && 'i' in n) { this.gain(n.i, 3); if (Math.random() < 0.4) this.say(n, pick(['Nice catch!', 'Whoa!', 'Hey, how did you do that?'])); }
    } else {
      const to = f.owner && !(f.owner as Foe).dead && 'kind' in f.owner ? f.owner : this.foes[0];
      if (to) this.toss('me', this.p.x, this.p.y, to.x, to.y, { e: f.e, target: to, dur: 0.5, dmg: 1.5 + this.dmg * (to.kind === 'king' ? 2.2 : 1.5) });
    }
  }
  private splatMe(f: Fly) {
    const p = this.p;
    if (modOn('god')) { this.txt(p.x, p.y - 90, 'Boing!'); return; }
    if (this.s.items.umbrella && p.umb <= 0) { p.umb = [0, 7, 5, 3][this.s.items.umbrella]; this.txt(p.x, p.y - 100, '☂️ Blocked!', '#bfe8ff'); this.snd('catch'); return; }
    this.s.splats++; p.stink = Math.min(5, p.stink + 1); p.stun = 0.22; this.snd('hit'); this.fx.push({ k: 'shake', n: 7 });
    this.puff(p.x, p.y - 40, '#9ab84a', 16); this.txt(p.x, p.y - 95, `SPLAT! ${f.e}`, '#d8ff8a');
    const q = this.quest;
    if (q?.kind === 'pie' && !q.done && --q.pie <= 0) { q.pie = 3; this.toast(`The pie got squashed! ${PEOPLE[q.who].name} gave you a new one.`); }
    if (p.stink >= 5 && this.place !== 'town') {
      p.stun = 2.2; p.stink = 0; p.washT = 3.5; this.toast('Too stinky! Your people pour a bath on you.');
      const king = this.foes.find((q2) => q2.kind === 'king');
      if (king) { king.hp = Math.min(king.max, king.hp + king.max * 0.12); this.txt(king.x, king.y - 200, 'Haha! +hearts', '#ffb0a0'); }
    } else if (p.stink === 5) this.toast('You\'re covered! Wash in the fountain.');
  }

  // ---------- bad guys ----------
  foe(kind: FoeKind, x: number, y: number, lv = 1): Foe {
    const hp = kind === 'rat' ? 1 : kind === 'bandit' ? 3 : kind === 'king' ? 150 : kind === 'flinger' ? 2 + lv * 0.9 : 2 + lv * 1.2;
    return { kind, x, y, hp, max: hp, cd: rnd(2, 0.6), flash: 0, face: 1, step: 0, tx: x, ty: y, kx: 0, ky: 0, n: 0, plot: -1 };
  }
  private edge() { const z = sizeOf(this.place), s = Math.floor(rnd(3)); return s === 0 ? { x: 50, y: rnd(z.h - 100, 500) } : s === 1 ? { x: z.w - 50, y: rnd(z.h - 100, 500) } : { x: rnd(z.w - 100, 100), y: z.h - 50 }; }
  startRaid() {
    const k = this.k!; k.raid++;
    this.raid = true; this.raidLife = 75;
    const n = Math.min(16, 2 + k.raid), side = this.edge();
    for (let i = 0; i < n; i++) this.foes.push(this.foe(i % 3 === 2 ? 'flinger' : 'mold', side.x + rnd(90, -90), side.y + rnd(90, -90), k.raid));
    if (advanced() && k.raid % 3 === 0) { const f = this.foe('mold', side.x, side.y, k.raid); f.hp = f.max = f.max * 5; f.n = 9; this.foes.push(f); }
    this.big('🧀 The Moldy Army!', 'Bonk them before they splat your buildings.'); this.snd('horn');
  }
  callKing() {
    const f = this.foe('king', 900, 1230); f.hp = f.max = 330;
    this.foes = [f]; this.raid = true; this.raidLife = 1e9; this.p.stink = 0;
    this.big('👑 The Moldy King!', 'Catch his food to throw it back at him!'); this.snd('horn');
  }
  private beatKing(f: Foe) {
    const k = this.k!, first = !k.king;
    k.king = true; this.raid = false; this.raidT = 120; this.foes.forEach((q) => { if (q !== f) { q.dead = true; this.puff(q.x, q.y - 30, '#fff', 10); } }); this.flies = [];
    this.earn(1000 + this.income() * 60, f.x, f.y - 160); this.snd('win'); gameEvent('win');
    if (first) { k.mood = 40; this.ended = true; this.s.won = true; } else this.big('👑 You beat the Moldy King!', '');
  }
  private stepFoes(dt: number) {
    const p = this.p, plots = this.place === 'town' ? [] : plotsOf(this.place), k = this.k;
    const slow = modOn('sleepy') ? 0.5 : 1;
    for (const f of this.foes) {
      f.flash -= dt; f.cd -= dt;
      if (Math.abs(f.kx) + Math.abs(f.ky) > 20) { f.x += f.kx * dt; f.y += f.ky * dt; f.kx *= 1 - 7 * dt; f.ky *= 1 - 7 * dt; this.push(f, 12); if (f.kind !== 'king') continue; }
      const d = dist(f, p);
      if (f.kind === 'rat') {
        if (dist(f, { x: f.tx, y: f.ty }) < 14 || f.cd < 0) { const q = this.quest, o = this.around(q?.x ?? f.x, q?.y ?? f.y, 10, 170); f.tx = o.x; f.ty = o.y; f.cd = 2.5; }
        this.walk(f, f.tx, f.ty, (d < 130 ? 125 : 70) * slow, dt);
      } else if (f.kind === 'bandit') {
        if (dist(f, { x: f.tx, y: f.ty }) < 50 || f.cd < 0) { const h = pick(HOMES); f.tx = h.x; f.ty = h.y + 40; f.cd = 9; }
        this.walk(f, d < 170 ? p.x : f.tx, d < 170 ? p.y : f.ty, 115 * slow, dt);
        if (d < 30 && f.n <= 0 && !modOn('god')) { f.n = 1.5; const c = Math.min(4, this.s.coins); if (c) { this.s.coins -= c; this.txt(p.x, p.y - 90, `-${c} 🪙`, '#ffb0a0'); } p.stun = 0.25; this.snd('hit'); }
        f.n -= dt;
      } else if (f.kind === 'king') {
        if (d > 260) this.walk(f, p.x, p.y, 62 * slow, dt); else f.face = p.x > f.x ? 1 : -1;
        if (f.cd < 0) {
          const mad = 1 - f.hp / f.max, n = 2 + Math.round(mad * 3);
          f.cd = (2.5 - mad * 0.8) / slow;
          for (let i = 0; i < n; i++) { const r = i ? 130 : 0, a = rnd(TAU); this.toss('foe', f.x, f.y - 90, p.x + p.vx * 0.45 + Math.cos(a) * r, p.y + p.vy * 0.45 + Math.sin(a) * r * 0.7, { owner: f, dur: 1.25 + i * 0.14 }); }
          this.snd('throw');
        }
      } else {
        const ok = (i: number) => k!.b[i] > 0 && !k!.dirty[i];
        if (f.plot < 0 || !ok(f.plot)) { f.plot = -1; let b = 1e9; plots.forEach((q, i) => { const e = dist(q, f) * rnd(1.4, 0.7); if (ok(i) && e < b) { b = e; f.plot = i; } }); }
        const q = f.plot >= 0 ? plots[f.plot] : p;
        if (f.kind === 'flinger' && d < 330) { if (d < 190) this.walk(f, f.x * 2 - p.x, f.y * 2 - p.y, 60 * slow, dt); f.face = p.x > f.x ? 1 : -1; if (f.cd < 0) { f.cd = rnd(3.4, 2.4) / slow; this.toss('foe', f.x, f.y - 40, p.x + p.vx * 0.5 + rnd(30, -30), p.y + p.vy * 0.5 + rnd(30, -30), { owner: f }); this.snd('throw'); } continue; }
        this.walk(f, q.x, q.y + 26, (f.kind === 'mold' ? 74 : 60) * slow, dt);
        if (f.plot >= 0 && Math.abs(f.x - q.x) < 90 && Math.abs(f.y - q.y) < 60) { f.n += dt; if (f.n > 2.2) { f.n = 0; k!.dirty[f.plot] = true; this.splats.push({ x: q.x, y: q.y + 14, life: 9, c: '#8aa84a' }); this.puff(q.x, q.y - 50, '#8aa84a', 20); this.snd('splat'); f.plot = -1; } }
      }
    }
    this.foes = this.foes.filter((f) => !f.dead);
  }

  // ---------- your kingdom ----------
  buyKingdom(id: KId) {
    const d = kingdom(id);
    if (this.s.k[id] || !this.canBuy || !this.pay(d.price)) return false;
    const n = plotsOf(id).length;
    this.s.k[id] = { b: Array.from({ length: n }, (_, i) => (i < 2 ? 1 : 0)), dirty: Array(n).fill(false) as boolean[], people: 5, mood: 10, tax: 1, bank: 0, raid: 0, king: false };
    this.s.coins += d.gift; this.go(id);
    this.big(`${d.icon} Welcome to ${d.name}!`, `It's yours! Your fans give you ${d.gift} 🪙 to start building.`); this.snd('win'); gameEvent('win');
    return true;
  }
  sum(kind: BKind) { const k = this.k; if (!k) return 0; return plotsOf(this.place as KId).reduce((t, q, i) => t + (q.kind === kind && !k.dirty[i] ? k.b[i] : 0), 0); }
  room() { return 4 + this.sum('house') * 5; }
  fed() { return 8 + this.sum('farm') * 12; }
  happy() {
    const k = this.k; if (!k) return 50;
    return clamp(50 + kingdom(this.place as KId).happy + this.sum('statue') * 6 + this.sum('fair') * 9 + k.mood + [12, 0, -28][k.tax] - (k.people > this.fed() ? 22 : 0) - k.people * 0.7, 0, 100);
  }
  /** Coins every second. */
  income() {
    const k = this.k; if (!k) return 0;
    return k.people * 0.17 * [0.5, 1, 1.7][k.tax] * (1 + this.sum('market') * 0.35) * (0.5 + this.happy() / 100) * kingdom(this.place as KId).earn;
  }
  answer(which: 'a' | 'b') {
    const k = this.k, i = this.openAsk; if (!k || i === null) return '';
    const c = ASKS[i][which];
    if (c.gold) { const n = Math.round(c.gold * (10 + this.income() * 10)); if (n > 0) this.earn(n); else { this.s.coins = Math.max(0, this.s.coins + n); this.txt(this.p.x, this.p.y - 90, `${n} 🪙`, '#ffb0a0'); } }
    if (c.happy) { k.mood = clamp(k.mood + c.happy, -40, 40); this.txt(this.p.x, this.p.y - 120, c.happy > 0 ? '😊 Happier!' : '😟 Less happy', '#fff'); }
    if (c.people) k.people += c.people;
    this.openAsk = null; this.asker = null; this.askT = rnd(65, 45);
    this.snd(c.happy && c.happy < 0 ? 'talk' : 'good');
    return c.say;
  }
  private stepLand(dt: number) {
    const k = this.k!, p = this.p, plots = plotsOf(this.place as KId);
    const cap = Math.min(this.room(), this.happy() < 25 ? 3 : 99);
    if (k.people < cap) k.people = Math.min(cap, k.people + dt * (0.14 + this.happy() / 260)); else if (k.people > cap + 0.5) k.people -= dt * 0.15;
    k.mood *= 1 - dt * 0.006;
    this.crowd();
    // Taxes pile up in chests by the castle; walk by to grab them. A Stone Keep has a tax collector who brings them.
    k.bank = Math.min(this.income() * 60 + 20, k.bank + this.income() * dt);
    const c = plots[0];
    if (k.bank >= 1 && (k.b[0] >= 3 || modOn('magnet') || Math.hypot(p.x - (c.x + 190), p.y - (c.y + 20)) < 75)) {
      const n = Math.floor(k.bank);
      if (k.b[0] >= 3 || modOn('magnet')) { this.s.coins += n * (modOn('rich') ? 5 : 1); k.bank -= n; } else if (n >= 5) { k.bank -= n; this.earn(n); }
    }
    // towers
    plots.forEach((q, i) => {
      if (q.kind !== 'tower' || !k.b[i] || k.dirty[i] || !this.foes.length) return;
      const beat = 1.3, now = Math.floor((this.s.t + i * 0.5) / beat);
      if (now === Math.floor((this.s.t + i * 0.5 - dt) / beat)) return;
      const f = this.foes.filter((e) => dist(e, q) < 330 + k.b[i] * 25).sort((a, b) => dist(a, q) - dist(b, q))[0];
      if (f) { this.toss('tower', q.x, q.y - 110, f.x, f.y, { e: '➶', target: f, dur: 0.35, dmg: k.b[i] * 1.1 }); }
    });
    if (this.raid) {
      if (this.foes.length && !this.foes.some((f) => f.kind === 'king')) { this.raidLife -= dt; if (this.raidLife < 0) { this.foes = []; this.raid = false; this.raidT = 80; this.toast('The Moldy Army got bored and left.'); } }
      if (!this.foes.length && this.raid) {
        this.raid = false; this.raidT = rnd(110, 85); k.mood = Math.min(40, k.mood + 6); this.big('🎉 You won!', 'The Moldy Army ran away.'); this.snd('win'); gameEvent('win');
        this.earn(15 + this.income() * 15);
        if (k.raid % 2 === 0) offerCards('You beat the Moldy Army!', CARDS);
      }
    } else if (!this.asker || this.openAsk === null) {
      this.raidT -= dt;
      if (this.raidT <= 0) this.startRaid();
      else if (this.raidT < 8 && this.raidT + dt >= 8) this.toast('📯 The Moldy Army is coming!');
      this.askT -= dt;
      if (this.askT <= 0 && !this.asker && !this.raid) { let i = this.askLast; while (i === this.askLast) i = Math.floor(rnd(ASKS.length)); this.askLast = i; this.asker = { x: c.x - 60, y: c.y + 60, i }; this.snd('talk'); }
    }
  }
  private stepTown(dt: number) {
    this.showCd -= dt;
    if (!this.quest) { this.offerT -= dt; if (this.offerT < 0) { this.offerT = 4; this.offers(); } }
    const q = this.quest, p = this.p;
    if (q?.kind === 'fix') q.pos = 0.5 + 0.5 * Math.sin(this.s.t * (2 + q.hits * 0.5));
    if (q?.kind === 'rats' && !q.done && !this.foes.some((f) => f.kind === 'rat')) { q.done = true; this.snd('good'); }
    const c = this.chicken;
    if (c && q && !q.done) {
      const d = dist(c, p); c.t -= dt;
      if (d < 140) { c.a = Math.atan2(c.y - p.y, c.x - p.x) + Math.sin(this.s.t * 3) * 0.7; c.t = 0.4; } else if (c.t < 0) { c.a = rnd(TAU); c.t = rnd(2, 0.8); }
      const sp = d < 140 ? 142 : 40, ox = c.x, oy = c.y;
      c.x += Math.cos(c.a) * sp * dt; c.y += Math.sin(c.a) * sp * dt; c.face = Math.cos(c.a) > 0 ? 1 : -1; this.push(c, 12);
      if (Math.hypot(c.x - ox, c.y - oy) < sp * dt * 0.4) c.t = 0;
      if (d < 36 || (d < 80 && p.swing > 0)) { q.done = true; this.snd('chicken'); this.txt(p.x, p.y - 90, '🐔 Got it!'); }
    }
    // things that happen to the whole town
    const t = this.town;
    if (t) {
      t.t -= dt;
      if (t.kind === 'bandits' && !this.foes.some((f) => f.kind === 'bandit')) { this.town = null; this.eventT = rnd(120, 85); this.big('💪 You saved the town!', 'The bandits ran away.'); this.gainAll(6); this.earn(40 + this.s.rank * 6); this.snd('win'); gameEvent('win'); }
      else if (t.t < 0) { this.town = null; this.bucket = false; this.foes = this.foes.filter((f) => f.kind !== 'bandit'); this.eventT = 80; this.toast(t.kind === 'fire' ? 'The guards put out the fire without you.' : 'The bandits got away.'); }
    } else if (this.s.rank >= 1 && !this.show) {
      this.eventT -= dt;
      if (this.eventT < 0) {
        const bad = this.s.rank >= 3 && Math.random() < 0.55;
        this.town = { kind: bad ? 'bandits' : 'fire', spot: Math.floor(rnd(HOMES.length)), t: 80, n: 0 };
        if (bad) for (let i = 0; i < 3 + this.s.rank; i++) { const e = this.edge(); this.foes.push(this.foe('bandit', e.x, e.y)); }
        this.big(bad ? '🥷 Bandits!' : '🔥 Fire!', bad ? 'Bonk them all!' : 'Carry water from the fountain.'); this.snd('horn');
      }
    }
  }
  private stepNpcs(dt: number) {
    const p = this.p, town = this.place === 'town', mad = !town && this.happy() < 30;
    this.throwCd -= dt;
    for (const n of this.npcs) {
      n.sayT -= dt; n.bread -= dt; n.cd -= dt; n.arm -= dt;
      const d = dist(n, p), q = this.quest, love = town ? this.like(n.i) : mad ? -80 : this.happy() * 1.2 - 40;
      const hold = (q && (q.who === n.i || (q.kind === 'pie' && q.to === n.i)) && town) || (n.ask && d < 200);
      if (this.show && town) { // everybody comes to watch
        const a = (n.i / 20) * Math.PI, tx = STAGE.x + Math.cos(a) * 260, ty = STAGE.y + 90 + Math.sin(a) * 150;
        if (dist(n, { x: tx, y: ty }) > 12) this.walk(n, tx, ty, 170, dt); else { n.step = 0; n.face = n.x < STAGE.x ? 1 : -1; }
        continue;
      }
      n.wait -= dt;
      if (hold || n.arm > 0) { n.step = 0; n.face = p.x > n.x ? 1 : -1; } else if (n.wait < 0) {
        if (dist(n, { x: n.tx, y: n.ty }) < 14 || n.stuck > 9) {
          n.wait = rnd(4, 0.5); n.step = 0; n.stuck = 0;
          const o = town ? (Math.random() < 0.35 ? this.around(FOUNTAIN.x, FOUNTAIN.y + 60, 130, 330) : this.around(n.hx, n.hy, 20, 260)) : this.around(n.hx, n.hy, 20, 420);
          n.tx = o.x; n.ty = o.y;
        } else { n.stuck += dt; this.walk(n, n.tx, n.ty, 58, dt); }
      }
      if (n.cd > 0 || d > 330 || this.show || p.stun > 0 || (this.raid && !town)) continue;
      if (love < -12 && this.throwCd < 0 && !(n.ask && d < 110) && p.washT <= 0) {
        // angrier people throw more often
        n.cd = rnd(7, 4) + (love + 100) * 0.05; this.throwCd = (rnd(1.5, 0.8) + this.pop * 0.02) * (this.s.rank === 0 ? 2.2 : 1); n.arm = 0.45; // a calmer start, until your first rank n.face = p.x > n.x ? 1 : -1;
        this.toss('town', n.x, n.y - 40, p.x + p.vx * rnd(0.9, 0.2) + rnd(40, -40), p.y + p.vy * rnd(0.9, 0.2) + rnd(30, -30), { owner: n });
        if (Math.random() < 0.35) this.say(n, pick(INSULTS), 2);
        this.snd('throw');
      } else if (love > 45 && this.throwCd < 0 && d < 240) {
        n.cd = rnd(16, 9); this.throwCd = rnd(1.6, 0.8); n.arm = 0.5;
        this.toss('fan', n.x, n.y - 40, p.x + rnd(90, -90), p.y + rnd(70, -50), { owner: n });
        if (Math.random() < 0.4) this.say(n, pick(CHEERS), 2.5);
      }
    }
  }

  buy(id: ItemId) {
    const it = SHOP.find((q) => q.id === id)!, lv = this.s.items[id];
    if (lv >= it.costs.length || !this.pay(it.costs[lv])) return false;
    this.s.items[id]++; this.snd('buy');
    if (id === 'outfit' && this.place === 'town') this.gainAll(2.5);
    return true;
  }

  step(dt: number) {
    const p = this.p;
    this.s.t += dt;
    p.swing -= dt; p.cd -= dt; p.umb -= dt; p.stun -= dt; p.washT -= dt;
    if (this.show) { p.vx = p.vy = 0; this.stepShow(dt); } else {
      const m = Math.hypot(this.move.x, this.move.y), sp = p.stun > 0 ? 0 : this.speed * (1 - p.stink * 0.04) * (this.quest?.done && this.quest.kind === 'chicken' ? 0.92 : 1);
      const mx = m > 1 ? this.move.x / m : this.move.x, my = m > 1 ? this.move.y / m : this.move.y;
      p.vx = mx * sp; p.vy = my * sp;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (Math.abs(p.vx) > 15) p.face = p.vx > 0 ? 1 : -1;
      p.step = m > 0.1 && p.stun <= 0 ? p.step + sp * dt * 0.055 : 0;
      this.push(p, 16);
    }
    if (this.place === 'town') this.stepTown(dt); else this.stepLand(dt);
    this.stepNpcs(dt); this.stepFoes(dt); this.stepFlies(dt);
    const pull = modOn('magnet') ? 320 : 0;
    this.drops = this.drops.filter((d) => {
      d.life -= dt; const g = dist(d, p);
      if (pull && g < pull) { d.x += ((p.x - d.x) / g) * 420 * dt; d.y += ((p.y - d.y) / g) * 420 * dt; }
      if (g < 42) {
        if (d.kind === 'coin') { this.earn(d.n); return false; }
        if (this.s.food < this.basket) { this.s.food++; this.snd('pick'); this.txt(p.x, p.y - 85, `${d.e} ${this.s.food}/${this.basket}`, '#e8ffc8'); return false; }
      }
      return d.life > 0;
    });
    this.splats = this.splats.filter((s) => (s.life -= dt) > 0);
  }
}
