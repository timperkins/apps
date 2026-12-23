// Diamond Mine: the tiny kingdom you build with your mine money. Walls and gates make room for people, people get
// jobs, open stores, dig in your mines and fight for you; ore comes up in pipes to chests and refineries; other castles
// send troops, and their people flee to you. No DOM.
import { advanced, modOn } from '../../hub/mods/state';
import { ARMS, BUILDINGS, HIRE_COST, KEEP, KINDS, LOOT, MINE_STEPS, PERSON_NAMES, RIVALS, SAY, STORES, STUFF, TROOPS, type Kind, type Stuff, type TroopKind } from './data';
import type { Sim } from './sim';
import { findPath } from './world';

export const KW = 36, KH = 24, KT = 56;
export const KEEP_AT = { c: 16, r: 10, n: 3 }; // the keep covers 3 × 3 cells
export const KX = (KEEP_AT.c + 1.5) * KT, KY = (KEEP_AT.r + 1.5) * KT;
export const GATE = { x: 1.1 * KT, y: 11.5 * KT }; // the way back to the mine
export const ROOM = { w: 660, h: 400 }; // inside a store
const cellOf = (c: number, r: number) => r * KW + c;
const cellAt = (x: number, y: number) => cellOf(Math.max(0, Math.min(KW - 1, Math.floor(x / KT))), Math.max(0, Math.min(KH - 1, Math.floor(y / KT))));
const cx = (i: number) => ((i % KW) + 0.5) * KT, cy = (i: number) => (Math.floor(i / KW) + 0.5) * KT;
const pick = <X,>(a: readonly X[]) => a[Math.floor(Math.random() * a.length)];
const hyp = Math.hypot;

export interface Built {
  k: Kind; c: number; r: number; hp: number; cool: number;
  /** What's inside a chest or refinery. */
  stock: Partial<Record<Stuff, number>>;
  /** Mines: how much came up so far, how long the bonus pay lasts, and whether townspeople own it. */
  mined: number; bonus: number; own: boolean; work: number; buf: Stuff[];
  /** Pipes: the thing inside, how far along, and the cell it came from. */
  item: Stuff | null; t: number; from: number; turn: number;
  /** Stores: which kind, and what it's called. */
  shop: number; name: string;
  /** Refineries: cells ore came in from, so bars never go back that way. */
  ins: Set<number>;
  /** Refineries: what the workers make, and how much they get off swords and armor. */
  makes: Make; off: number; craft: number;
}
export type Make = 'bars' | 'sword' | 'armor';
export type Job = 'free' | 'mine' | 'forge' | 'store' | 'warrior' | 'refugee' | 'leaving';
export interface Fighter { x: number; y: number; hp: number; max: number; cool: number; swing: number; face: number; step: number; hurt: number; path: number[]; repath: number; down: number }
export interface Person extends Fighter { id: number; name: string; look: number; like: number; job: Job; at: number; t: number; say: string; sayT: number; inside: number; act: '' | 'ask' | 'build' | 'shop'; sword: boolean; armor: boolean }
export interface Troop extends Fighter { k: TroopKind; hx: number; hy: number }
export interface Enemy extends Fighter { look: number; loot: number; rival: number; chaser: boolean; done: boolean }
export interface Food { x: number; y: number; sx: number; sy: number; tx: number; ty: number; t: number; icon: string; life: number; in: boolean }
export interface Ask { k: 'store' | 'mine' | 'warriors' | 'refuge'; who: Person | null; n: number; t: number; near: boolean; rival: number; shop: number }

export interface KSave {
  built: { k: Kind; c: number; r: number; hp?: number; s?: Partial<Record<Stuff, number>>; m?: number; o?: 1; sh?: number; n?: string; mk?: Make; of?: number }[];
  people: { n: string; l: number; j: Job; a: number; k: number; w?: number }[];
  troops: TroopKind[]; tunnel: number; layers: number; swords: number; armor: number; rivals: number[]; said: number;
}

const fighter = (x: number, y: number, hp: number): Fighter => ({ x, y, hp, max: hp, cool: 0, swing: 0, face: 1, step: 0, hurt: 0, path: [], repath: 0, down: 0 });
const SINKS = { ore: ['chest', 'refinery'], other: ['chest'] } as const;
const REFINE: Partial<Record<Stuff, Stuff>> = { copper: 'copperbar', iron: 'ironbar', gold: 'goldbar' };
export const CHEST_MAX = 80;

export class Kingdom {
  built: Built[] = [];
  map = new Map<number, Built>();
  people: Person[] = [];
  troops: Troop[] = [];
  enemies: Enemy[] = [];
  foods: Food[] = [];
  ask: Ask | null = null;
  layers = 0; swords = 0; armor = 0; tunnel = 0;
  /** How many more fights each rival castle has in it. 0: it gave up. */
  rivals = RIVALS.map((r) => r.power);
  inside = new Set<number>();
  /** Walls enemies broke. Townspeople put them back up for free once it's quiet. */
  broken: { k: Kind; c: number; r: number }[] = []; private fixT = 0;
  askIn = 14; refugeIn = 9; raidIn = 120; raid = -1; raidLeft = 0; raidT = 0; first = true;
  growT = 0; likeT = 0; throwIn = 0; tax = 0; ids = 1;
  store = -1; // the store you're standing in
  private flow: { ore: Map<number, number>; other: Map<number, number> } = { ore: new Map(), other: new Map() };

  constructor(private g: Sim, k?: KSave) {
    if (k) {
      for (const b of k.built) { const q = this.make(b.k, b.c, b.r); q.hp = b.hp ?? q.hp; q.stock = { ...b.s }; q.mined = b.m ?? 0; q.own = !!b.o; q.shop = b.sh ?? 0; q.name = b.n ?? ''; q.makes = b.mk ?? 'sword'; q.off = b.of ?? 10; this.add(q); }
      this.layers = k.layers; this.swords = k.swords; this.armor = k.armor; this.tunnel = k.tunnel; this.rivals = RIVALS.map((_, i) => k.rivals[i] ?? RIVALS[i].power); this.first = false;
      this.refresh();
      for (const p of k.people) { const q = this.person(KX + (Math.random() - 0.5) * 200, KY + 130 + Math.random() * 30, p.n); q.like = p.l; q.look = p.k; q.job = p.j === 'refugee' || p.j === 'leaving' ? 'free' : p.j; q.at = p.a; q.sword = !!((p.w ?? 0) & 1); q.armor = !!((p.w ?? 0) & 2); if (q.job === 'warrior') q.max = q.hp = q.armor ? 26 : 14; if ((q.job === 'mine' && this.map.get(q.at)?.k !== 'mine') || (q.job === 'store' && this.map.get(q.at)?.k !== 'store') || (q.job === 'forge' && this.map.get(q.at)?.k !== 'refinery')) q.job = 'free'; this.people.push(q); }
      for (const t of k.troops) this.addTroop(t);
    } else {
      // a tiny camp to start with: the keep, a small ring of walls with a gate, and one house
      const a = KEEP_AT.c - 3, b = KEEP_AT.c + 5, t = KEEP_AT.r - 3, d = KEEP_AT.r + 5;
      for (let c = a; c <= b; c++) for (let r = t; r <= d; r++) if (c === a || c === b || r === t || r === d) this.add(this.make(r === KEEP_AT.r + 1 && (c === a || c === b) ? 'gate' : 'wall', c, r));
      this.add(this.make('house', a + 1, t + 1));
      this.refresh();
      for (let i = 0; i < 2; i++) this.people.push(this.person(KX + i * 40 - 20, KY + 120));
    }
  }

  save(): KSave {
    const gone = this.broken.filter((b) => !this.map.has(cellOf(b.c, b.r))).map((b) => ({ k: b.k, c: b.c, r: b.r, hp: 1 }));
    return {
      built: [...this.built.map((b) => ({ k: b.k, c: b.c, r: b.r, ...(b.k === 'wall' || b.k === 'gate' ? { hp: b.hp } : {}), ...(Object.keys(b.stock).length ? { s: b.stock } : {}), ...(b.mined ? { m: Math.round(b.mined) } : {}), ...(b.own ? { o: 1 as const } : {}), ...(b.k === 'store' ? { sh: b.shop, n: b.name } : {}), ...(b.k === 'refinery' ? { mk: b.makes, of: b.off } : {}) })), ...gone],
      people: this.people.filter((p) => p.job !== 'refugee' && p.job !== 'leaving').map((p) => ({ n: p.name, l: Math.round(p.like), j: p.job, a: p.at, k: p.look, w: (p.sword ? 1 : 0) + (p.armor ? 2 : 0) })),
      troops: this.troops.map((t) => t.k), tunnel: this.tunnel, layers: this.layers, swords: this.swords, armor: this.armor, rivals: this.rivals, said: 0,
    };
  }

  // ---------- building ----------
  private make(k: Kind, c: number, r: number): Built { return { k, c, r, hp: BUILDINGS[k].hp ?? 0, cool: 0, stock: {}, mined: 0, bonus: 0, own: false, work: 0, buf: [], item: null, t: 0, from: -1, turn: 0, shop: 0, name: '', ins: new Set(), makes: 'sword', off: 10, craft: 0 }; }
  private add(b: Built) { this.built.push(b); this.map.set(cellOf(b.c, b.r), b); }
  private drop(b: Built) { this.built.splice(this.built.indexOf(b), 1); this.map.delete(cellOf(b.c, b.r)); this.refresh(); }
  keepAt(c: number, r: number) { return c >= KEEP_AT.c && c < KEEP_AT.c + 3 && r >= KEEP_AT.r && r < KEEP_AT.r + 3; }
  count(k: Kind) { let n = 0; for (const b of this.built) if (b.k === k) n++; return n; }
  level() { let l = 1; for (const s of KEEP) if (this.layers >= s.at) l = KEEP.indexOf(s) + 1; return l; }
  layerCost() { return Math.round((120 * Math.pow(1.08, this.layers)) / 10) * 10; }
  maxed() { return this.layers >= KEEP[KEEP.length - 1].at; }

  /** Works out what the walls close in, and which way things flow in the pipes. */
  private refresh() {
    const out = new Set<number>(), q: number[] = [];
    const push = (c: number, r: number) => {
      if (c < 0 || r < 0 || c >= KW || r >= KH) return;
      const i = cellOf(c, r), k = this.map.get(i)?.k;
      if (out.has(i) || k === 'wall' || k === 'gate') return;
      out.add(i); q.push(i);
    };
    for (let c = 0; c < KW; c++) { push(c, 0); push(c, KH - 1); }
    for (let r = 0; r < KH; r++) { push(0, r); push(KW - 1, r); }
    while (q.length) { const i = q.pop()!, c = i % KW, r = Math.floor(i / KW); push(c + 1, r); push(c - 1, r); push(c, r + 1); push(c, r - 1); }
    this.inside = new Set();
    for (let r = 0; r < KH; r++) for (let c = 0; c < KW; c++) { const i = cellOf(c, r), k = this.map.get(i)?.k; if (!out.has(i) && k !== 'wall' && k !== 'gate' && !this.keepAt(c, r)) this.inside.add(i); }
    if (!this.keepIn()) this.inside.clear(); // walls only count around your castle
    for (const kind of ['ore', 'other'] as const) this.flow[kind] = this.spread(kind, -1);
  }
  private keepIn() { for (let c = KEEP_AT.c - 1; c <= KEEP_AT.c + 3; c++) for (const r of [KEEP_AT.r - 1, KEEP_AT.r + 3]) if (this.inside.has(cellOf(c, r))) return true; return false; }
  private isPipe(i: number) { const k = this.map.get(i)?.k; return k === 'pipe' || k === 'splitter'; }
  private around(i: number) { const c = i % KW, o: number[] = []; if (c > 0) o.push(i - 1); if (c < KW - 1) o.push(i + 1); if (i >= KW) o.push(i - KW); if (i < KW * (KH - 1)) o.push(i + KW); return o; }
  /** How many steps each pipe is from a place that takes this kind of thing, leaving out one cell. */
  private spread(kind: 'ore' | 'other', skip: number) {
    const d = new Map<number, number>(), q: number[] = [];
    for (const b of this.built) if ((SINKS[kind] as readonly string[]).includes(b.k)) { const i = cellOf(b.c, b.r); if (i !== skip) { d.set(i, 0); q.push(i); } }
    for (let h = 0; h < q.length; h++) for (const n of this.around(q[h])) if (n !== skip && !d.has(n) && this.isPipe(n)) { d.set(n, d.get(q[h])! + 1); q.push(n); }
    return d;
  }

  /** How many people fit: the more ground your walls close in, the more. */
  room() { return 4 + Math.floor(this.inside.size / 3.2); }
  beds() { let n = 0; for (const b of this.built) if (b.k === 'house' && this.inside.has(cellOf(b.c, b.r))) n += 4; return n; }
  food() { return 6 + this.count('farm') * 8; }
  settled() { return this.people.filter((p) => p.job !== 'refugee' && p.job !== 'leaving'); }
  mood() { const l = this.settled(); return l.length ? l.reduce((n, p) => n + p.like, 0) / l.length : 50; }
  income() {
    let n = 0;
    for (const p of this.settled()) n += 0.07 * (p.like / 60);
    for (const b of this.built) { if (b.k === 'store') n += 0.5; if (b.k === 'mine' && b.own) n += 0.6 + this.mineLevel(b) * 0.3; }
    return n * (modOn('rich') ? 5 : 1);
  }
  cost(k: Kind) { const b = BUILDINGS[k]; return Math.round((b.cost * Math.pow(b.grow ?? 1, this.count(k))) / 5) * 5; }
  whyNot(k: Kind, c: number, r: number): string {
    const b = BUILDINGS[k];
    if (this.level() < b.level) return `You need a ${KEEP[b.level - 1].name} first`;
    if (c < 0 || r < 1 || c >= KW - 1 || r >= KH || this.keepAt(c, r)) return 'Not there';
    const on = this.map.get(cellOf(c, r));
    if (on && !(on.k === 'wall' && k === 'gate') && !(on.k === 'gate' && k === 'wall') && !(on.k === 'pipe' && k === 'splitter')) return 'Something is already there';
    if (c < 3 && Math.abs(r - 11) <= 1) return 'Keep the road to the mine clear';
    if (this.g.s.money < this.cost(k)) return `You need $${this.cost(k).toLocaleString('en-US')}`;
    return '';
  }
  build(k: Kind, c: number, r: number, quiet = false): boolean {
    const why = this.whyNot(k, c, r);
    if (why) { if (!quiet) { this.g.note(why, true); this.g.sfx('no'); } return false; }
    this.g.pay(this.cost(k));
    const old = this.map.get(cellOf(c, r)); if (old) this.drop(old);
    this.put(k, c, r);
    return true;
  }
  private put(k: Kind, c: number, r: number) {
    const b = this.make(k, c, r); this.add(b); this.refresh();
    this.g.sfx('build'); this.g.ev.push({ t: 'chips', x: (c + 0.5) * KT, y: (r + 0.8) * KT, c: '#d8c8a0', n: 10 });
    return b;
  }
  remove(c: number, r: number) {
    const b = this.map.get(cellOf(c, r));
    if (!b) return;
    if (b.k === 'store' || b.own) { const w = this.people.filter((p) => p.at === cellOf(c, r)); for (const p of w) p.like = Math.max(0, p.like - 30); this.g.note('Someone worked hard on that… they’re upset.', true); }
    for (const p of this.people) if (p.at === cellOf(c, r)) { p.job = p.job === 'warrior' ? 'warrior' : 'free'; p.at = -1; p.inside = 0; }
    const back = Math.round((this.cost(b.k) / 2) * (b.k === 'store' ? 0 : 1)) + this.worth(b);
    this.drop(b);
    this.g.s.money += back; this.g.float((c + 0.5) * KT, r * KT, `+$${back}`, '#ffe14a'); this.g.sfx('crash'); this.g.ev.push({ t: 'save' });
  }
  private worth(b: Built) { let n = 0; for (const k in b.stock) n += STUFF[k as Stuff].price * b.stock[k as Stuff]!; return Math.round(n); }
  addLayer() {
    if (this.maxed() || !this.g.pay(this.layerCost())) return;
    this.grow(1);
  }
  private grow(n: number) {
    const was = this.level();
    this.layers = Math.min(KEEP[KEEP.length - 1].at, this.layers + n);
    const now = this.level();
    if (now > was) {
      this.g.ev.push({ t: 'banner', s: `${KEEP[now - 1].name}!`, sub: now === KEEP.length ? 'Your tiny kingdom isn’t so tiny anymore.' : 'New things to build!', c: '#ffe14a' }, { t: 'save' }); this.g.sfx('win');
      if (now === KEEP.length && !this.g.s.crowned) { this.g.s.crowned = true; this.g.ev.push({ t: 'crown' }); }
    }
  }

  // ---------- people ----------
  private person(x: number, y: number, name = ''): Person {
    const id = this.ids++, used = new Set(this.people.map((p) => p.name));
    return { ...fighter(x, y, 10), id, name: name || pick(PERSON_NAMES.filter((n) => !used.has(n)).concat(this.people.length > 40 ? PERSON_NAMES : [])) || `Pal ${id}`, look: Math.floor(Math.random() * 1000), like: 50, job: 'free', at: -1, t: Math.random() * 4, say: '', sayT: 0, inside: 0, act: '', sword: false, armor: false };
  }
  private say(p: Person, list: readonly string[]) { p.say = pick(list); p.sayT = 3; }
  workers(b: Built) { const i = cellOf(b.c, b.r); return this.people.filter((p) => (p.job === 'mine' || p.job === 'forge') && p.at === i); }
  workRoom(b: Built) { return b.k === 'refinery' ? 10 : 4; }
  /** The smallest discount refinery workers accept: 10%, and more the more of them there are. */
  minOff(b: Built) { const n = this.workers(b).length; return 10 + Math.max(0, n - 1) * 2; }
  setOff(b: Built, d: number) { b.off = Math.max(this.minOff(b), Math.min(50, b.off + d)); this.g.sfx('pop'); }
  free() { return this.people.filter((p) => p.job === 'free' && p.act !== 'ask'); }
  mineLevel(b: Built) { let l = 0; for (const s of MINE_STEPS) if (b.mined >= s) l++; return l; }
  /** Sends a townsperson into a mine (or calls one back up). */
  staff(b: Built, d: 1 | -1) {
    if (d > 0) {
      const p = this.free().sort((a, q) => q.like - a.like)[0];
      if (!p || this.workers(b).length >= this.workRoom(b)) { this.g.sfx('no'); if (!p) this.g.note('Everyone is busy. You need more townspeople', true); return; }
      if (b.k === 'refinery' && !this.g.pay(HIRE_COST)) return;
      p.job = b.k === 'refinery' ? 'forge' : 'mine'; p.at = cellOf(b.c, b.r); p.path = []; p.act = ''; this.say(p, b.k === 'refinery' ? ['A new job!', 'Off to the refinery!'] : ['Off to dig!', 'Yay, mining!']);
      if (b.k === 'refinery') b.off = Math.max(b.off, this.minOff(b));
    } else { const p = this.workers(b)[0]; if (p) { p.job = 'free'; p.at = -1; p.inside = 0; } }
    this.g.sfx('pop');
  }
  bonusCost(b: Built) { return 40 * Math.max(1, this.workers(b).length + (b.own ? 2 : 0)); }
  sendBonus(b: Built) {
    if (!this.g.pay(this.bonusCost(b))) return;
    b.bonus = 90;
    for (const p of this.workers(b)) { p.like = Math.min(100, p.like + 12); }
    this.g.float(cx(cellOf(b.c, b.r)), cy(cellOf(b.c, b.r)) - 60, 'Thank you!! 💛', '#ffe14a'); this.g.sfx('good');
  }
  hire(k: TroopKind) {
    if (this.troops.length + this.tunnel >= this.troopRoom()) { this.g.note('Build another Barracks for more troops', true); this.g.sfx('no'); return; }
    if (!this.g.pay(TROOPS[k].cost)) return;
    this.addTroop(k);
  }
  troopRoom() { return 3 + this.count('barracks') * 4; }
  private addTroop(k: TroopKind) {
    const n = this.troops.length, a = n * 0.9 + 0.4, d = 125 + (n % 3) * 22;
    const hx = KX + Math.cos(a) * d, hy = KY + 10 + Math.sin(a) * d * 0.95;
    this.troops.push({ ...fighter(hx, hy, TROOPS[k].hp), k, hx, hy });
  }
  /** Sends a troop to guard your secret spot in the old mine (or brings one back). */
  guardTunnel(d: 1 | -1) {
    if (d > 0 && this.tunnel < 3 && this.troops.length) { const i = this.troops.findIndex((t) => t.k === 'soldier'); this.troops.splice(Math.max(0, i), 1); this.tunnel++; }
    else if (d < 0 && this.tunnel > 0) { this.tunnel--; this.addTroop('soldier'); }
    this.g.syncGuards(); this.g.sfx('pop');
  }

  // ---------- each step ----------
  /** `here`: you're in the kingdom. While you're away people still work, but nobody attacks or asks for anything. */
  step(dt: number, here: boolean) {
    this.pipes(dt); this.mines(dt);
    const inc = this.income() * dt; this.g.s.money += inc; this.g.s.earned += inc;
    this.moods(dt);
    // free townspeople help build the keep a tiny bit at a time
    const helpers = this.people.filter((p) => p.job === 'free' && p.like >= 50).length;
    if (!this.maxed()) this.grow(helpers * 0.0007 * dt);
    if (!here) return;
    for (const p of this.people) this.personStep(p, dt);
    this.people = this.people.filter((p) => p.job !== 'leaving' || p.x < KW * KT - 30);
    this.visitors(dt); this.asks(dt); this.war(dt); this.foodStep(dt);
  }

  private moods(dt: number) {
    this.likeT -= dt;
    if (this.likeT > 0) return;
    this.likeT = 1;
    const l = this.settled(), beds = this.beds(), fed = this.food() >= l.length;
    const nice = Math.min(18, this.count('park') * 4) + Math.min(16, this.count('fountain') * 8) + Math.min(12, this.count('store') * 3);
    this.shopArms(l);
    l.forEach((p, i) => {
      const want = 32 + (i < beds ? 22 : -12) + (fed ? 8 : -22) + nice + (p.job === 'mine' ? ((this.map.get(p.at)?.bonus ?? 0) > 0 ? 16 : -3) : 0) + (p.job === 'store' ? 10 : 0) + (p.job === 'forge' ? (this.map.get(p.at)?.off ?? 10) * 0.5 - 3 : 0) + (p.job === 'warrior' ? 8 : 0);
      p.like += Math.max(-0.5, Math.min(0.5, (Math.min(100, want) - p.like) * 0.03));
      p.like = Math.max(0, Math.min(100, p.like));
    });
  }

  /** People buy your spare swords and armor. Refinery workers get their discount; you always keep what the warriors asked for. */
  private shopArms(l: Person[]) {
    if (Math.random() > 0.12) return;
    const keep = this.ask?.k === 'warriors' ? this.ask.n : 0;
    const p = pick(l.filter((q) => q.job === 'forge' || q.job === 'warrior').concat(l));
    if (!p) return;
    const what = this.swords > keep + 2 && !p.sword ? 'sword' : this.armor > 0 && !p.armor ? 'armor' : null;
    if (!what) return;
    const off = p.job === 'forge' ? this.map.get(p.at)?.off ?? 10 : 0, cash = Math.round(ARMS[what].price * (1 - off / 100));
    if (what === 'sword') { this.swords--; p.sword = true; } else { this.armor--; p.armor = true; if (p.job === 'warrior') p.max = p.hp = 26; }
    this.g.s.money += cash; this.g.s.earned += cash; p.like = Math.min(100, p.like + 3);
    this.g.note(`${ARMS[what].icon} ${p.name} bought ${what === 'sword' ? 'a sword' : 'armor'} for $${cash}${off ? ` (${off}% off)` : ''}`);
  }

  private go(p: Fighter, to: number, foe = false) {
    const from = cellAt(p.x, p.y);
    p.path = findPath(KW, KH, from, to, (i) => {
      const k = this.map.get(i)?.k;
      if (i === to) return 1;
      if (this.keepAt(i % KW, Math.floor(i / KW))) return 60;
      if (!k || k === 'park' || k === 'farm' || k === 'pipe') return 1;
      if (k === 'gate') return foe ? 5 : 1;
      if (k === 'wall') return foe ? 8 : 40;
      return 30;
    }) ?? [];
    p.repath = 1.5;
  }
  private follow(p: Fighter, sp: number) {
    const i = p.path[0];
    if (i === undefined) { p.step = 0; return true; }
    const tx = cx(i), ty = cy(i) + 8, dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy);
    if (d <= sp) { p.x = tx; p.y = ty; p.path.shift(); } else { p.x += (dx / d) * sp; p.y += (dy / d) * sp; }
    if (Math.abs(dx) > 2) p.face = Math.sign(dx);
    p.step += sp * 0.09;
    return !p.path.length;
  }
  private spot(): number { const l = [...this.inside].filter((i) => { const k = this.map.get(i)?.k; return !k || k === 'park' || k === 'pipe'; }); return l.length ? pick(l) : cellOf(KEEP_AT.c + 1 + Math.floor(Math.random() * 3) - 1, KEEP_AT.r + 3 + Math.floor(Math.random() * 2)); }

  private personStep(p: Person, dt: number) {
    p.sayT -= dt; p.swing = Math.max(0, p.swing - dt * 4); p.cool -= dt; p.hurt = Math.max(0, p.hurt - dt);
    if (p.down > 0) { p.down -= dt; if (p.down <= 0) p.hp = p.max; return; }
    if (p.job === 'warrior' && this.fight(p, dt, 2.4, 118, 480)) return;
    if (p.inside > 0) { if (p.job === 'free' || p.job === 'warrior') { p.inside -= dt; if (p.inside <= 0) p.y = cy(cellAt(p.x, p.y)) + 34; } return; }
    if (p.job === 'refugee') { this.follow(p, 120 * dt); return; }
    if (p.job === 'leaving') { if (!p.path.length) this.go(p, cellOf(KW - 1, 11)); this.follow(p, 100 * dt); if (!p.path.length) p.x += 100 * dt; return; }
    if (p.job === 'mine' || p.job === 'store' || p.job === 'forge') {
      if (cellAt(p.x, p.y) === p.at) { p.inside = 1; p.path = []; return; }
      if (!p.path.length) this.go(p, p.at);
      this.follow(p, 95 * dt); return;
    }
    if (p.act === 'ask') { // walking up to you with a question
      const d = hyp(this.g.p.x - p.x, this.g.p.y - p.y);
      p.repath -= dt;
      if (d > 62) { if (!p.path.length || p.repath <= 0) this.go(p, cellAt(this.g.p.x, this.g.p.y)); this.follow(p, 135 * dt); } else { p.step = 0; p.path = []; p.face = Math.sign(this.g.p.x - p.x) || 1; }
      return;
    }
    if (p.path.length) {
      if (this.follow(p, 66 * dt)) {
        if (p.act === 'shop') { const b = this.map.get(cellAt(p.x, p.y)); if (b?.k === 'store') { p.inside = 2.5 + Math.random() * 3; const n = 3 + Math.floor(Math.random() * 5); this.g.s.money += n; this.g.float(cx(cellOf(b.c, b.r)), b.r * KT - 6, `+$${n}`, '#ffe14a'); } p.act = ''; }
        p.t = p.act === 'build' ? 5 : 1 + Math.random() * 5;
      }
      return;
    }
    p.t -= dt;
    if (p.act === 'build' && p.swing <= 0 && p.t > 0) { p.swing = 1; p.face = Math.sign(KX - p.x) || 1; this.g.sfx('far', p.x, p.y); this.g.ev.push({ t: 'chips', x: p.x + p.face * 24, y: p.y - 20, c: '#cfc6b4', n: 2 }); }
    if (p.t > 0) return;
    p.act = '';
    const v = Math.random(), shops = this.built.filter((b) => b.k === 'store');
    if (v < 0.3 && shops.length) { const b = pick(shops); p.act = 'shop'; this.go(p, cellOf(b.c, b.r)); }
    else if (v < 0.6 && p.like >= 50 && !this.maxed()) { p.act = 'build'; const a = Math.floor(Math.random() * 3), side = Math.floor(Math.random() * 3); this.go(p, side === 0 ? cellOf(KEEP_AT.c + a, KEEP_AT.r + 3) : cellOf(side === 1 ? KEEP_AT.c - 1 : KEEP_AT.c + 3, KEEP_AT.r + a)); }
    else this.go(p, this.spot());
    if (Math.random() < 0.2) this.say(p, p.like >= 70 ? SAY.love : p.like >= 45 ? SAY.fine : SAY.sad);
  }

  // ---------- questions ----------
  private visitors(dt: number) {
    if (this.raid >= 0 || this.enemies.length) return;
    this.refugeIn -= dt;
    if (this.refugeIn > 0 || this.ask) return;
    const alive = this.rivals.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
    this.refugeIn = 55 + Math.random() * 35;
    if (this.settled().length >= 60) return;
    const n = this.first ? 3 : 2 + Math.floor(Math.random() * Math.min(4, 1 + this.level())), rival = alive.length ? pick(alive) : 0;
    for (let i = 0; i < n; i++) { const p = this.person((KW - 0.5) * KT + i * 30, (11.3 + (i % 3) * 0.4) * KT); p.job = 'refugee'; p.like = 45; this.go(p, cellOf(KW - 7 - (i % 3), 11 + (i % 2))); if (i === 0) this.say(p, alive.length ? SAY.flee : ['Can we live here?']); this.people.push(p); }
    this.ask = { k: 'refuge', who: null, n, t: 60, near: true, rival, shop: 0 };
    this.g.sfx('hmm');
  }

  private asks(dt: number) {
    const a = this.ask;
    if (a) {
      a.t -= dt;
      if (a.who) { a.near = hyp(a.who.x - this.g.p.x, a.who.y - this.g.p.y) < 105; if (!this.people.includes(a.who)) { this.ask = null; return; } }
      if (a.t <= 0) this.answer(false, true);
      return;
    }
    if (this.raid >= 0 || this.enemies.length) return;
    this.askIn -= dt;
    if (this.askIn > 0) return;
    this.askIn = 20 + Math.random() * 18;
    const l = this.free().filter((p) => p.like >= 50), all = this.settled().length;
    if (!l.length) return;
    const can: Ask['k'][] = [], fans = l.filter((p) => p.like >= 60), sad = this.settled().filter((p) => p.like < 30).length;
    if (this.count('store') < Math.floor(all / 4) && this.count('store') < 8) can.push('store', 'store');
    if (l.some((p) => p.like >= 55) && this.built.filter((b) => b.own).length < Math.floor(all / 8) && l.length >= 2) can.push('mine');
    if (fans.length && !sad && all >= 6) can.push('warriors'); // only when they like you and nobody dislikes you
    if (!can.length) return;
    const k = pick(can), who = pick(k === 'warriors' ? fans : l);
    who.act = 'ask'; who.path = [];
    this.ask = { k, who, n: k === 'warriors' ? 1 + Math.floor(Math.random() * Math.min(4, fans.length)) : 1, t: 45, near: false, rival: 0, shop: Math.floor(Math.random() * STORES.length) };
    this.g.sfx('hmm');
  }
  /** What stops you saying yes, or ''. */
  cantYes(): string {
    const a = this.ask;
    if (!a) return '';
    if (a.k === 'refuge' && this.settled().length + a.n > this.room()) return `No room! Make your walls bigger (${this.settled().length} of ${this.room()})`;
    if (a.k === 'warriors' && this.swords < a.n) return `You have ${this.swords} of ${a.n} swords. Make some at a Refinery`;
    if ((a.k === 'store' || a.k === 'mine') && !this.emptySpot()) return 'There’s no empty ground inside your walls';
    return '';
  }
  private emptySpot(): number {
    const l = [...this.inside].filter((i) => !this.map.has(i) && !this.people.some((p) => p.inside <= 0 && cellAt(p.x, p.y) === i) && cellAt(this.g.p.x, this.g.p.y) !== i && !this.around(i).some((n) => this.map.get(n)?.k === 'gate'));
    const out = l.filter((i) => Math.floor(i / KW) !== KEEP_AT.r + 1); // leave the road through the gates open
    return out.length ? pick(out) : l.length ? pick(l) : 0;
  }
  answer(yes: boolean, late = false) {
    const a = this.ask;
    if (!a || (yes && this.cantYes())) { if (a) this.g.sfx('no'); return; }
    this.ask = null;
    const w = a.who;
    if (w) { w.act = ''; w.t = 1; w.path = []; }
    if (a.k === 'refuge') {
      const l = this.people.filter((p) => p.job === 'refugee');
      if (!yes) { for (const p of l) { p.job = 'leaving'; p.path = []; } if (l[0]) this.say(l[0], ['Oh… okay.']); return; }
      for (const p of l) { p.job = 'free'; p.like = 58; this.go(p, this.spot()); this.say(p, SAY.thanks); }
      this.g.sfx('good'); this.g.note(`🏡 ${l.length} new people moved in!`);
      if (this.rivals[a.rival] > 0) {
        const n = this.first ? 1 : Math.min(5, this.level() + 1);
        for (let i = 0; i < n; i++) this.spawn(a.rival, true, i);
        this.g.note(`⚔️ Soldiers from ${RIVALS[a.rival].name} are chasing them!`, true); this.g.sfx('horn');
      }
      this.first = false; this.g.ev.push({ t: 'save' });
      return;
    }
    if (!w) return;
    if (!yes) { w.like = Math.max(0, w.like - (late ? 3 : 6)); this.say(w, SAY.no); return; }
    w.like = Math.min(100, w.like + 12); this.say(w, SAY.thanks); this.g.sfx('good');
    if (a.k === 'warriors') {
      const l = [w, ...this.free().filter((p) => p !== w && p.like >= 55).sort((x, y) => y.like - x.like)].slice(0, a.n);
      for (const p of l) { p.job = 'warrior'; p.sword = true; if (!p.armor && this.armor > 0) { this.armor--; p.armor = true; } p.max = p.hp = p.armor ? 26 : 14; p.like = Math.min(100, p.like + 6); this.swords--; }
      this.g.note(`⚔️ ${l.length === 1 ? `${w.name} is a warrior` : `${l.length} townspeople are warriors`} now!`);
    } else {
      const i = this.emptySpot(), b = this.put(a.k === 'store' ? 'store' : 'mine', i % KW, Math.floor(i / KW));
      if (a.k === 'store') { b.shop = a.shop; b.name = `${w.name}’s ${STORES[a.shop].name}`; w.job = 'store'; w.at = i; this.g.note(`${STORES[a.shop].icon} ${b.name} is open!`); }
      else { b.own = true; b.name = `${w.name}’s Mine`; const l = [w, ...this.free().filter((p) => p !== w)].slice(0, 2); for (const p of l) { p.job = 'mine'; p.at = i; p.path = []; } this.g.note(`⛏️ ${b.name} is open! They share the money with you.`); }
    }
    this.g.ev.push({ t: 'save' });
  }

  // ---------- mines, pipes, chests and refineries ----------
  held(b: Built) { let n = 0; for (const k in b.stock) n += b.stock[k as Stuff]!; return n; }
  private takes(b: Built | undefined, it: Stuff, from: number): boolean {
    if (!b) return false;
    if (b.k === 'pipe' || b.k === 'splitter') return !b.item;
    if (b.k === 'chest') return this.held(b) < CHEST_MAX;
    if (b.k === 'refinery') return !!REFINE[it] && (b.stock[it] ?? 0) < 8 && from >= 0;
    return false;
  }
  private give(b: Built, it: Stuff, from: number) {
    if (b.k === 'pipe' || b.k === 'splitter') { b.item = it; b.t = 0; b.from = from; } else { b.stock[it] = (b.stock[it] ?? 0) + 1; if (b.k === 'refinery') b.ins.add(from); }
  }
  /** Tries to hand something on from a cell; the closest place that wants it comes first. */
  private pass(i: number, it: Stuff, from: number, not?: Set<number>): boolean {
    const kind = REFINE[it] ? 'ore' : 'other', d = this.flow[kind], here = this.map.get(i)!;
    let list = this.around(i).filter((n) => n !== from && d.has(n) && !not?.has(n));
    if (here.k === 'splitter') {
      list = list.filter((n) => !this.isPipe(n) || this.spread(kind, i).size > 0 && this.reaches(n, i, kind));
      if (list.length > 1) { here.turn = (here.turn + 1) % list.length; list = [...list.slice(here.turn), ...list.slice(0, here.turn)]; }
    } else list.sort((a, b) => d.get(a)! - d.get(b)!);
    for (const n of list) { const b = this.map.get(n); if (this.takes(b, it, i)) { this.give(b!, it, i); return true; } }
    return false;
  }
  private reaches(n: number, skip: number, kind: 'ore' | 'other') { return this.spread(kind, skip).has(n); }
  private pipes(dt: number) {
    for (const b of this.built) {
      if (b.item) {
        b.t += dt * 3.2;
        if (b.t >= 1) { if (this.pass(cellOf(b.c, b.r), b.item, b.from)) b.item = null; else { if (b.t > 12) { b.from = -1; b.t = 1; } } }
      } else if (b.k === 'refinery') {
        const i = cellOf(b.c, b.r);
        const team = this.workers(b).filter((p) => p.inside > 0 || this.g.place !== 'kingdom').length, sp = 0.35 + team * 0.3;
        b.work += dt * sp;
        if (b.work > 1.6) {
          const ore = (['iron', 'gold', 'copper'] as const).find((o) => (b.stock[o] ?? 0) > 0);
          if (ore && this.bars(b) < 24) { b.stock[ore]!--; if (!b.stock[ore]) delete b.stock[ore]; const m = REFINE[ore]!; b.stock[m] = (b.stock[m] ?? 0) + 1; b.work = 0; }
        }
        // workers turn iron bars into swords or armor
        if (team && b.makes !== 'bars') {
          const a = ARMS[b.makes];
          if ((b.stock.ironbar ?? 0) >= a.bars && this[b.makes === 'sword' ? 'swords' : 'armor'] < 40) {
            b.craft += dt * sp / 5;
            if (b.craft >= 1) { b.craft = 0; b.stock.ironbar! -= a.bars; if (!b.stock.ironbar) delete b.stock.ironbar; if (b.makes === 'sword') this.swords++; else this.armor++; this.g.sfx('anvil'); this.g.float(cx(i), b.r * KT - 6, `+1 ${a.icon}`, '#fff'); }
          }
        }
        b.t += dt;
        if (b.t > 0.6) { b.t = 0; const m = (['ironbar', 'goldbar', 'copperbar'] as const).find((o) => (b.stock[o] ?? 0) > 0 && !(o === 'ironbar' && b.makes !== 'bars' && team && (b.stock.ironbar ?? 0) <= 8)); if (m && this.pass(i, m, -1, b.ins)) { b.stock[m]!--; if (!b.stock[m]) delete b.stock[m]; } }
      }
    }
  }
  private bars(b: Built) { return (b.stock.ironbar ?? 0) + (b.stock.goldbar ?? 0) + (b.stock.copperbar ?? 0); }
  private mines(dt: number) {
    for (const b of this.built) {
      if (b.k !== 'mine') continue;
      b.bonus = Math.max(0, b.bonus - dt);
      const i = cellOf(b.c, b.r), l = this.workers(b);
      let n = 0; for (const p of l) n += p.like / 60;
      b.work += n * 0.16 * (b.bonus > 0 ? 1.6 : 1) * dt;
      if (b.work >= 1 && b.buf.length < 8) {
        b.work = 0; b.mined++;
        const lv = this.mineLevel(b), table = LOOT[lv - 1];
        if (b.mined === MINE_STEPS[lv - 1] && lv > 1) this.g.note(`⛏️ ${b.name || 'Your mine'} went deeper: ${lv === LOOT.length ? 'diamonds' : 'better loot'}!`);
        if (!b.own) b.buf.push(pick(table));
      }
      b.t += dt;
      if (b.buf.length && b.t > 0.35) { b.t = 0; if (this.pass(i, b.buf[0], -1)) b.buf.shift(); }
    }
  }
  /** Everything in your chests and refineries. */
  stock(): Partial<Record<Stuff, number>> { const o: Partial<Record<Stuff, number>> = {}; for (const b of this.built) for (const k in b.stock) o[k as Stuff] = (o[k as Stuff] ?? 0) + b.stock[k as Stuff]!; return o; }
  sellChest(b: Built) { const n = this.worth(b) * (modOn('rich') ? 5 : 1); if (!n) return; b.stock = {}; this.g.earn(n); this.g.float(cx(cellOf(b.c, b.r)), b.r * KT, `+$${n}`, '#ffe14a'); this.g.sfx('cash'); }
  /** Makes a sword or armor yourself, from iron bars anywhere in your kingdom. */
  forge(what: 'sword' | 'armor') {
    if ((this.stock().ironbar ?? 0) < ARMS[what].bars) { this.g.sfx('no'); return; }
    let need = ARMS[what].bars;
    for (const b of this.built) { const h = b.stock.ironbar ?? 0, n = Math.min(h, need); if (n) { b.stock.ironbar = h - n; if (!b.stock.ironbar) delete b.stock.ironbar; need -= n; } }
    if (what === 'sword') this.swords++; else this.armor++; this.g.sfx('anvil'); this.g.ev.push({ t: 'save' });
  }

  // ---------- food they throw to you ----------
  /** Going into a store. When people like you, they throw you food. */
  enter(b: Built) {
    this.store = cellOf(b.c, b.r); this.throwIn = 0.8;
    this.foods = this.foods.filter((f) => !f.in);
  }
  shoppers() { return 2 + Math.min(6, Math.floor(this.settled().length / 4)); }
  shopper(i: number) { return { x: 90 + ((i * 173) % (ROOM.w - 180)), y: 190 + ((i * 97) % 150) }; }
  inStore(dt: number) {
    if (this.mood() >= 58) { this.throwIn -= dt; if (this.throwIn <= 0) { this.throwIn = 1.1 + Math.random() * 1.4; if (this.foods.filter((f) => f.in).length < 7) { const s = this.shopper(Math.floor(Math.random() * this.shoppers())); this.toss(s.x, s.y - 40, true); } } }
    this.foodStep(dt);
  }
  private toss(x: number, y: number, inn: boolean) {
    const p = this.g.p, w = inn ? ROOM.w : KW * KT, h = inn ? ROOM.h : KH * KT;
    const tx = Math.max(40, Math.min(w - 40, p.x + (Math.random() - 0.5) * 190)), ty = Math.max(inn ? 150 : 60, Math.min(h - 20, p.y + (Math.random() - 0.5) * 130));
    this.foods.push({ x, y, sx: x, sy: y, tx, ty, t: 0, icon: pick(['🍎', '🥖', '🧀', '🍗', '🍪', '🥕', '🍇', '🥐']), life: 20, in: inn }); this.g.sfx('throw');
  }
  private foodStep(dt: number) {
    const p = this.g.p, inn = this.g.place === 'store';
    this.foods = this.foods.filter((f) => {
      if (f.in !== inn) return !f.in;
      f.t = Math.min(1, f.t + dt * 1.6); f.life -= dt;
      f.x = f.sx + (f.tx - f.sx) * f.t; f.y = f.sy + (f.ty - f.sy) * f.t;
      if (f.t >= 1 && (hyp(f.x - p.x, f.y - p.y) < 34 || (modOn('magnet') && hyp(f.x - p.x, f.y - p.y) < 220))) { this.g.s.hp = Math.min(100, this.g.s.hp + 12); this.g.float(p.x, p.y - 56, `${f.icon} +12 ❤️`, '#9dffa8'); this.g.sfx('eat'); return false; }
      return f.life > 0;
    });
  }

  // ---------- war ----------
  private spawn(rival: number, chaser: boolean, i: number) {
    const l = this.level(), hp = (chaser ? 3 : 4) + l * 1.5 + RIVALS[rival].hp + (advanced() ? 2 : 0);
    this.enemies.push({ ...fighter((KW - 0.3) * KT + 20 + i * 26, (chaser ? 10 + Math.random() * 3 : 4 + Math.random() * 15) * KT, hp), look: Math.floor(Math.random() * 9), loot: 0, rival, chaser, done: false });
  }
  /** Fighters go for the closest enemy. True while there is one. */
  private fight(f: Fighter, dt: number, dmg: number, sp: number, range: number, reach = 46): boolean {
    let e: Enemy | null = null, bd = range;
    for (const q of this.enemies) { const d = hyp(q.x - f.x, q.y - f.y); if (d < bd) { bd = d; e = q; } }
    if (!e) return false;
    if ('inside' in f) (f as Person).inside = 0;
    f.repath -= dt;
    if (bd < reach) {
      f.step = 0; f.face = Math.sign(e.x - f.x) || 1;
      if (f.cool <= 0) { f.cool = 0.9; f.swing = 1; if (reach > 60) { this.g.ev.push({ t: 'arrow', x: f.x, y: f.y - 24, tx: e.x, ty: e.y - 20 }); this.g.sfx('bow'); } this.hurt(e, dmg); }
    } else { if (!f.path.length || f.repath <= 0) this.go(f, cellAt(e.x, e.y)); if (f.path.length) this.follow(f, sp * dt); else { f.x += ((e.x - f.x) / bd) * sp * dt; f.y += ((e.y - f.y) / bd) * sp * dt; } }
    return true;
  }

  private war(dt: number) {
    const g = this.g, lvl = this.level(), alive = this.rivals.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
    if (this.raid < 0 && alive.length && (lvl >= 2 || this.settled().length >= 10)) {
      const was = this.raidIn; this.raidIn -= dt;
      if (was > 12 && this.raidIn <= 12) { g.note('🏴 Enemy troops are marching here from the east!', true); g.sfx('horn'); }
      if (this.raidIn <= 0) { this.raid = pick(alive); this.raidLeft = 2 + lvl * 2 + (advanced() ? 2 : 0); this.raidT = 0; g.ev.push({ t: 'banner', s: `${RIVALS[this.raid].name} attacks!`, sub: 'Defend your castle!', c: RIVALS[this.raid].color }); }
    }
    if (this.raidLeft > 0) { this.raidT -= dt; if (this.raidT <= 0) { this.raidT = 1.1; this.raidLeft--; this.spawn(this.raid, false, 0); } }
    for (const e of this.enemies) this.enemyStep(e, dt);
    for (const t of this.troops) {
      t.swing = Math.max(0, t.swing - dt * 4); t.cool -= dt; t.hurt = Math.max(0, t.hurt - dt);
      if (t.down > 0) { t.down -= dt; if (t.down <= 0) t.hp = t.max; continue; }
      const k = TROOPS[t.k];
      if (this.fight(t, dt, k.dmg, k.speed, 560, k.reach)) continue;
      t.hp = Math.min(t.max, t.hp + dt * 0.4);
      const d = hyp(t.hx - t.x, t.hy - t.y);
      if (d < 60) { t.path = []; if (d > 5) { const sp = Math.min(d, 90 * dt); t.x += ((t.hx - t.x) / d) * sp; t.y += ((t.hy - t.y) / d) * sp; t.step += sp * 0.09; } else t.step = 0; } else { if (!t.path.length) this.go(t, cellAt(t.hx, t.hy)); this.follow(t, 95 * dt); if (!t.path.length) { t.x = t.hx; t.y = t.hy; } }
    }
    for (const b of this.built) {
      if (b.k !== 'tower') continue;
      b.cool -= dt;
      if (b.cool > 0) continue;
      const x = (b.c + 0.5) * KT, y = (b.r + 0.5) * KT, e = this.enemies.find((q) => hyp(q.x - x, q.y - y) < 290);
      if (e) { b.cool = 1; g.ev.push({ t: 'arrow', x, y: y - 70, tx: e.x, ty: e.y - 20 }); g.sfx('bow'); this.hurt(e, 1.8); }
    }
    const fought = this.enemies.length > 0;
    this.enemies = this.enemies.filter((e) => e.hp > 0 && !e.done);
    if (this.raid >= 0 && !this.raidLeft && !this.enemies.length) {
      const r = this.raid; this.raid = -1; this.raidIn = 120 + Math.random() * 60;
      this.rivals[r]--;
      const prize = 150 * lvl; g.earn(prize);
      for (const p of this.settled()) p.like = Math.min(100, p.like + 5);
      if (this.rivals[r] <= 0) { g.ev.push({ t: 'banner', s: `${RIVALS[r].name} gives up!`, sub: 'They won’t attack you again.', c: '#8dff9a' }); g.earn(1000 * (r + 1)); this.refugeIn = 10; } else g.ev.push({ t: 'banner', s: 'You won!', sub: `+$${prize}. The townspeople are cheering!`, c: '#8dff9a' });
      g.sfx('win'); g.ev.push({ t: 'cards', s: 'Battle won!' }, { t: 'save' }, { t: 'won' });
      if (this.mood() >= 55) for (const p of this.settled().filter((q) => q.inside <= 0).slice(0, 6)) this.toss(p.x, p.y - 30, false);
    } else if (fought && !this.enemies.length && this.raid < 0) g.note('✅ You chased them off!');
  }

  private enemyStep(e: Enemy, dt: number) {
    const g = this.g, p = g.p, slow = modOn('sleepy') ? 0.5 : 1;
    e.cool -= dt; e.repath -= dt; e.swing = Math.max(0, e.swing - dt * 4); e.hurt = Math.max(0, e.hurt - dt);
    const near = (o: { x: number; y: number }) => hyp(o.x - e.x, o.y - e.y) < 46;
    const me = near(p) && p.safe <= 0, foe: Fighter | undefined = this.troops.find((t) => t.down <= 0 && near(t)) ?? this.people.find((t) => t.job === 'warrior' && t.inside <= 0 && t.down <= 0 && near(t));
    if (!e.loot && (me || foe)) {
      e.step = 0;
      if (e.cool <= 0) { e.cool = 1.1 / slow; e.swing = 1; if (me) { e.face = Math.sign(p.x - e.x) || 1; g.hurtMe(5 + this.level() * 2); } else if (foe) { foe.hp -= 2; foe.hurt = 0.2; if (foe.hp <= 0) { foe.down = 20; foe.path = []; } g.sfx('hit', e.x, e.y); } }
      return;
    }
    if (!e.loot && hyp(e.x - KX, e.y - KY) < 125) {
      e.loot = Math.max(1, Math.floor(Math.min(g.s.money * 0.03, 120 * this.level() ** 2))); g.s.money = Math.max(0, g.s.money - e.loot); e.path = [];
      g.float(e.x, e.y - 50, `-$${e.loot}`, '#ff9a8a'); g.note('💰 A soldier grabbed some of your money! Get it back!', true); g.sfx('alert');
    }
    if (e.loot && e.x > (KW - 1) * KT) { e.done = true; g.note('💨 A soldier got away with your money.', true); return; }
    if (!e.path.length || e.repath <= 0) this.go(e, e.loot ? cellOf(KW - 1, Math.floor(e.y / KT)) : cellOf(KEEP_AT.c + 3, KEEP_AT.r + 1), true);
    const i = e.path[0], b = i === undefined ? undefined : this.map.get(i);
    if (b && (b.k === 'wall' || b.k === 'gate') && !e.loot) {
      e.step = 0;
      if (e.cool <= 0) { e.cool = 0.8 / slow; e.swing = 1; b.hp--; g.sfx('wood', e.x, e.y); g.ev.push({ t: 'chips', x: cx(i), y: cy(i), c: '#b8b0a0', n: 5 }); if (b.hp <= 0) { this.drop(b); this.broken.push({ k: b.k, c: b.c, r: b.r }); g.sfx('crash'); g.note('🧱 They broke through your wall!', true); } }
      return;
    }
    this.follow(e, (e.loot ? 92 : 74) * dt * slow);
    if (!e.path.length && e.loot) e.x += 92 * dt;
  }
  hurt(e: Enemy, n: number) {
    if (e.hp <= 0) return;
    const g = this.g;
    e.hp -= n; e.hurt = 0.2; g.sfx('hit', e.x, e.y); g.ev.push({ t: 'chips', x: e.x, y: e.y - 24, c: '#ffe9a0', n: 5 });
    if (e.hp > 0) return;
    const coins = 15 * this.level() + e.loot;
    g.earn(coins); g.s.kos++; g.float(e.x, e.y - 40, `+$${coins}`, '#ffe14a'); g.sfx('ko', e.x, e.y); g.ev.push({ t: 'ko' });
  }
  /** Mends walls and gates: free, but only when nobody's attacking. */
  mend(dt: number) {
    if (this.enemies.length || this.raid >= 0) return;
    this.fixT -= dt;
    if (this.fixT <= 0 && this.broken.length) {
      this.fixT = 0.9;
      const b = this.broken.shift()!;
      if (!this.map.has(cellOf(b.c, b.r))) this.put(b.k, b.c, b.r);
      if (!this.broken.length) { this.g.note('🔨 Your townspeople fixed the walls!'); this.g.ev.push({ t: 'save' }); }
    }
    for (const b of this.built) if (b.k === 'wall' || b.k === 'gate') b.hp = Math.min(BUILDINGS[b.k].hp!, b.hp + dt * 1.5);
  }

  goal(): string {
    const a = this.ask, n = this.settled().length, next = KEEP[this.level()];
    if (this.enemies.length || this.raid >= 0) return 'Defend your castle!';
    if (a?.who) return `${a.who.name} wants to ask you something`;
    if (n >= this.room() - 1) return 'Your walls are full! Build bigger walls around your castle for more people';
    if (this.beds() < n) return 'Build houses so everyone has a bed';
    if (this.food() < n) return 'Build a farm so everyone can eat';
    if (!this.built.some((b) => b.k === 'mine' && !b.own)) return 'Buy a Mine Frame, then send townspeople down to dig';
    if (!this.count('chest')) return 'Put a Chest next to your mine, or join them up with pipes';
    if (!this.count('refinery')) return 'Build a Refinery to turn ore into bars, then swords';
    if (!this.built.some((b) => b.k === 'refinery' && this.workers(b).length)) return 'Hire townspeople to work in your Refinery';
    if (next) return `Make your keep bigger: ${Math.floor(this.layers)} of ${next.at} layers for a ${next.name}`;
    return this.rivals.some((v) => v > 0) ? 'You have a Diamond Palace! Beat the last enemy castles' : 'You rule it all! Keep your little society happy';
  }
}

export function cleanKingdom(x: unknown): KSave | undefined {
  const k = x as Partial<KSave> | null;
  if (!k || typeof k !== 'object' || !Array.isArray(k.built) || !Array.isArray(k.people)) return undefined;
  const n = (v: unknown, hi: number) => (typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(hi, v)) : 0);
  const seen = new Set<number>();
  return {
    built: k.built.filter((b) => { if (!b || !KINDS.includes(b.k) || !(b.c >= 0 && b.c < KW && b.r >= 0 && b.r < KH) || seen.has(cellOf(b.c, b.r))) return false; seen.add(cellOf(b.c, b.r)); return true; })
      .map((b) => ({ ...b, sh: Math.floor(n(b.sh, STORES.length - 1)), mk: b.mk === 'bars' || b.mk === 'armor' ? b.mk : 'sword', of: Math.max(10, n(b.of, 50)), s: Object.fromEntries(Object.entries(b.s ?? {}).filter(([q, v]) => q in STUFF && typeof v === 'number' && v > 0)) })),
    people: k.people.filter((p) => p && typeof p === 'object').slice(0, 80).map((p) => ({ n: String(p.n).slice(0, 16), l: n(p.l, 100), j: (['free', 'mine', 'forge', 'store', 'warrior'] as Job[]).includes(p.j) ? p.j : 'free', a: typeof p.a === 'number' ? p.a : -1, k: n(p.k, 1000), w: Math.floor(n(p.w, 3)) })),
    troops: (Array.isArray(k.troops) ? k.troops : []).filter((t) => t in TROOPS).slice(0, 60), tunnel: Math.floor(n(k.tunnel, 3)), layers: n(k.layers, 1000), swords: Math.floor(n(k.swords, 9999)), armor: Math.floor(n(k.armor, 9999)), rivals: Array.isArray(k.rivals) ? k.rivals.map((v) => n(v, 99)) : [], said: 0,
  };
}
