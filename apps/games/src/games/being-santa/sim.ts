// Being Santa's rules. The host's game runs one Sim (no DOM). Everyone moves their own Santa or kid on their
// own device and sends where they are; everything else (waking, seeing, catching, gifts, cookies, upgrades)
// is decided here and sent out in snapshots.
import {
  CATCH_REWARD, CAUGHT_BONUS, CAUGHT_LOSS, CAUGHT_SECONDS, FLY_SECONDS, GRACE, HAND_CLICKS, KID_COLORS, KID_NAMES, KID_SPEED,
  KID_UPGRADES, MILK_CHANCE, SANTA_SPEED, SANTA_UPGRADES, SEEN_SECONDS, TEAM_REWARD, TRAPS, WAKE_HOLD, WAKE_TAPS, WINDUPS_PER_HOUSE, XMAS_MULT,
  LIGHT_SECONDS, STRATEGIES, TRAP_ICON, coalRate, extraCookieValue, isChristmas, kidCost, toyRate, upgradeCost, type KidUpgrade, type SantaUpgrade, type Strategy, type TrapKind,
} from './data';
import { HIDE_NAMES, buildHouse, lineClear, moveBody, nextStep, type House, type Pt } from './house';

export type Phase = 'lobby' | 'pole' | 'fly' | 'house' | 'caught';
export type KidState = 'sleep' | 'awake' | 'chase' | 'search' | 'back' | 'stun' | 'prep';
export type Gift = 0 | 1 | 2; // none, toy, coal

export interface Kid {
  id: number; pid: number; name: string; color: number; nice: boolean; bed: number;
  x: number; y: number; a: number; st: KidState; wake: number; gift: Gift; fast: boolean; sp: number;
  // AI only
  goal: Pt | null; wp: Pt | null; wpT: number; last: Pt | null; lost: number; timer: number; awakeT: number; check: Pt | null; target: number;
  strat: Strategy; bombs: number; bombT: number;
}
export interface Santa { x: number; y: number; a: number; hid: number; sp: number; seen: number; unseen: number; stuck: number; lit: number; moving: boolean; }
export interface Decoy { id: number; x: number; y: number; a: number; goal: Pt; t: number; life: number; wp: Pt | null; wpT: number; }
export interface Trap { x: number; y: number; k: TrapKind; by: number; }
export interface Eco {
  cookies: number; toys: number; coal: number; u: Record<SantaUpgrade, number>;
  toyAcc: number; coalAcc: number; hand: { toy: number; coal: number }; houses: number; total: number; caught: number; bonus: boolean; best: number;
}
export interface KidEco { kt: number; u: Record<KidUpgrade, number>; traps: Record<TrapKind, number>; caught: number; }
export interface Player { id: number; name: string; ke: KidEco; }

export type Act =
  | { k: 'hide' } | { k: 'gift'; kid: number; what: 1 | 2 } | { k: 'cookies' } | { k: 'windup' } | { k: 'leave'; to: 'next' | 'pole' }
  | { k: 'sleigh' } | { k: 'upg'; u: SantaUpgrade } | { k: 'hand'; what: 'toy' | 'coal' }
  | { k: 'tap' } | { k: 'hold'; s: number } | { k: 'check' } | { k: 'trap'; trap: TrapKind } | { k: 'kbuy'; u: KidUpgrade } | { k: 'tbuy'; trap: TrapKind }
  | { k: 'santa'; pid: number } | { k: 'start' };

export interface Fx { k: string; to?: number; x?: number; y?: number; text?: string; n?: number; }

/** What everyone gets about 15 times a second. Short keys keep it small. */
export interface Snap {
  t: 's'; time: number; ph: Phase; seed: number; hn: number; santaId: number; ft: number; grace: number;
  s: [x: number, y: number, a: number, hid: number, sp: number, seen: number, stuck: number, lit: number] | null;
  k: [id: number, pid: number, x: number, y: number, a: number, st: KidState, wake: number, nice: number, gift: Gift, sp: number, color: number, name: string, fast: number, bed: number, strat: Strategy][];
  d: [x: number, y: number, a: number][];
  tr: [x: number, y: number, k: TrapKind, by: number][];
  plate: [taken: number, milk: number];
  /** Which stray cookies are still lying around (1) or eaten (0). */
  cx: number[];
  e: { c: number; t: number; o: number; u: Record<SantaUpgrade, number>; h: { toy: number; coal: number }; w: number; hs: number; tot: number; b: number; sh: number; x: number; mult: number };
  pe: [pid: number, kt: number, feet: number, light: number, sleep: number, bell: number, sticky: number, light: number][];
}

export type ToHost =
  | { t: 'hello'; name: string }
  | { t: 'pos'; x: number; y: number; a: number; sp: number; m: number }
  | { t: 'act'; a: Act };
export type ToFriend =
  | { t: 'you'; id: number }
  | { t: 'roster'; list: { id: number; name: string }[]; santa: number; host: number }
  | Snap
  | { t: 'fx'; list: Fx[] }
  | { t: 'full' };

export const SAVE_KEY = 'being-santa-v1';
export function newEco(): Eco {
  return { cookies: 0, toys: 6, coal: 3, u: { speed: 0, quiet: 0, workshop: 0, mines: 0 }, toyAcc: 0, coalAcc: 0, hand: { toy: 0, coal: 0 }, houses: 0, total: 0, caught: 0, bonus: false, best: 0 };
}
const newKidEco = (): KidEco => ({ kt: 0, u: { feet: 0, light: 0, sleep: 0 }, traps: { bell: 0, sticky: 0, light: 0 }, caught: 0 });

export const santaSpeed = (lv: number) => SANTA_SPEED * (1 + 0.08 * lv);
export const kidSpeed = (feet: number) => KID_SPEED * (1 + 0.05 * feet);
export const kidLight = (lv: number) => ({ range: 5.5 + lv * 0.8, half: 0.5 + lv * 0.05 });
const AI_LIGHT = { range: 5.5, half: 0.5 };
/** How close a kid has to be to catch Santa (or a wind-up Santa). */
const CATCH = 0.72;
const AWAKE_STATES: KidState[] = ['awake', 'chase', 'search', 'back'];
export const canMoveKid = (st: KidState) => st === 'awake' || st === 'prep';

export class Sim {
  ph: Phase = 'lobby';
  time = 0;
  players = new Map<number, Player>();
  santaId = -1;
  hostId = -1;
  eco: Eco = newEco();
  house: House = buildHouse(1);
  seed = 1;
  hn = 0; // houses visited this game (makes later houses harder)
  ft = 0; // seconds left flying / showing "caught"
  grace = 0;
  santa: Santa = { x: 0, y: 0, a: 0, hid: -1, sp: 0, seen: -1, unseen: 0, stuck: 0, lit: 0, moving: false };
  extras: boolean[] = [];
  kids: Kid[] = [];
  decoys: Decoy[] = [];
  traps: Trap[] = [];
  plate = { taken: false, milk: false };
  windups = WINDUPS_PER_HOUSE;
  shortage = false;
  houseMult = 1;
  fx: Fx[] = [];
  /** Kids in solo play are all bots; in a group, bots fill up to two kids. */
  solo = false;
  onEco: () => void = () => {};
  private nextId = 1;
  private r = Math.random;

  add(name: string): Player {
    const p: Player = { id: this.nextId++, name: name.slice(0, 14) || 'Player', ke: newKidEco() };
    this.players.set(p.id, p);
    if (this.santaId < 0) this.santaId = p.id;
    if (this.ph !== 'lobby') this.addKidFor(p);
    return p;
  }
  remove(id: number) {
    this.players.delete(id);
    this.kids = this.kids.filter((k) => k.pid !== id);
    if (id === this.santaId) {
      this.santaId = this.hostId;
      if (this.ph !== 'lobby') { this.kids = this.kids.filter((k) => k.pid !== this.santaId); this.toPole(); }
    }
  }
  rename(id: number, name: string) { const p = this.players.get(id); if (p) p.name = name.slice(0, 14) || p.name; }
  roster() { return { list: [...this.players.values()].map((p) => ({ id: p.id, name: p.name })), santa: this.santaId, host: this.hostId }; }

  private say(f: Fx) { this.fx.push(f); }
  private toSanta(text: string, k = 'toast') { this.say({ k, to: this.santaId, text }); }
  private toKids(text: string, k = 'toast') { for (const p of this.players.values()) if (p.id !== this.santaId) this.say({ k, to: p.id, text }); }
  private stat(to: number, text: string, n = 1) { this.say({ k: 'stat', to, text, n }); }

  // ---------- phases ----------
  start() {
    if (this.ph !== 'lobby') return;
    this.toPole();
  }

  private prepare() {
    this.seed = 1 + Math.floor(this.r() * 1e9);
    this.house = buildHouse(this.seed);
    this.traps = [];
    this.decoys = [];
    this.extras = this.house.extras.map(() => true);
    this.kids = [];
    for (const p of this.players.values()) if (p.id !== this.santaId) this.addKidFor(p);
  }

  private addKidFor(p: Player) {
    if (p.id === this.santaId) return;
    const used = new Set(this.kids.map((k) => k.bed));
    const bed = this.house.beds.findIndex((_, i) => !used.has(i));
    if (bed < 0) return;
    const b = this.house.beds[bed];
    const prep = this.ph === 'pole' || this.ph === 'lobby' || this.ph === 'fly';
    const k = this.newKid(p.id, p.name, bed);
    if (prep) { k.st = 'prep'; k.x = b.up.x; k.y = b.up.y; }
    this.kids.push(k);
  }

  private newKid(pid: number, name: string, bed: number): Kid {
    const b = this.house.beds[bed];
    return {
      id: this.nextId++, pid, name, color: bed % KID_COLORS.length, nice: this.r() > 0.3, bed, x: b.head.x, y: b.head.y, a: Math.PI / 2,
      st: 'sleep', wake: 0, gift: 0, fast: false, sp: 1, goal: null, wp: null, wpT: 0, last: null, lost: 0, timer: 0, awakeT: 0, check: null, target: 0,
      strat: 'wander', bombs: 0, bombT: 0,
    };
  }

  private toPole() {
    this.ph = 'pole';
    this.ft = 0;
    this.prepare();
    this.say({ k: 'pole' });
    this.onEco();
  }

  private fly(prepared: boolean) {
    if (!prepared) this.prepare();
    this.ph = 'fly';
    this.ft = FLY_SECONDS;
    for (const k of this.kids) this.toBed(k);
    this.say({ k: 'fly' });
  }

  private toBed(k: Kid) {
    const b = this.house.beds[k.bed];
    k.st = 'sleep'; k.x = b.head.x; k.y = b.head.y; k.a = Math.PI / 2; k.wake = 0; k.sp++;
    k.goal = k.wp = k.last = k.check = null;
  }

  private enterHouse() {
    const hs = this.house;
    this.ph = 'house';
    this.hn++;
    // the player kids are already in their beds; bots fill the empty ones
    const players = this.kids.filter((k) => k.pid >= 0);
    const want = this.solo ? Math.min(hs.beds.length, 2 + Math.floor(this.hn / 3) + (this.r() < 0.4 ? 1 : 0), 5) : Math.max(2, players.length);
    const names = KID_NAMES.slice().sort(() => this.r() - 0.5);
    const used = new Set(this.kids.map((k) => k.bed));
    for (let bed = 0; bed < hs.beds.length && this.kids.length < want; bed++) {
      if (used.has(bed)) continue;
      this.kids.push(this.newKid(-1, names.pop() ?? 'Kid', bed));
    }
    for (const k of this.kids) {
      k.nice = this.r() > 0.3; k.gift = 0; k.fast = false; this.toBed(k);
      if (k.pid < 0) {
        // each bot kid plays its own way; light bombs come from house 2 on
        const pool = STRATEGIES.filter((q) => q.k !== 'bomber' || this.hn > 1);
        k.strat = pool[Math.floor(this.r() * pool.length)].k;
        k.bombs = k.strat === 'bomber' ? 1 + (this.hn > 4 ? 1 : 0) : 0;
        k.bombT = 6 + this.r() * 6;
        // a bomber set one before bed, on the way to the tree or the cookies
        if (k.strat === 'bomber') this.dropBomb(this.nearSpot(this.r() < 0.5 ? hs.tree : hs.plate, 2.6), -1);
      }
    }
    this.extras = hs.extras.map(() => true);
    const nice = this.kids.filter((k) => k.nice).length, naughty = this.kids.length - nice;
    this.shortage = this.eco.toys < nice || this.eco.coal < naughty;
    this.plate = { taken: false, milk: this.r() < MILK_CHANCE };
    this.houseMult = (this.eco.bonus ? CAUGHT_BONUS : 1) * (isChristmas() ? XMAS_MULT : 1);
    this.eco.bonus = false;
    this.windups = WINDUPS_PER_HOUSE;
    this.decoys = [];
    const s = this.santa;
    s.x = hs.fire.x; s.y = hs.fire.y; s.a = hs.flip ? Math.PI : 0; s.hid = -1; s.sp++; s.seen = -1; s.unseen = 0; s.stuck = 0; s.lit = 0;
    this.grace = GRACE;
    this.say({ k: 'land', n: this.hn });
    if (this.shortage) this.toSanta('Not enough toys or coal for everyone! Kids will wake easier and leave fewer cookies.', 'warn');
  }

  private caught(by: Kid | null, how: string) {
    if (this.ph !== 'house') return;
    const e = this.eco;
    const lostT = Math.floor(e.toys * CAUGHT_LOSS), lostC = Math.floor(e.coal * CAUGHT_LOSS);
    e.toys -= lostT; e.coal -= lostC; e.caught++; e.bonus = true;
    this.ph = 'caught';
    this.ft = CAUGHT_SECONDS;
    this.say({ k: 'caught', x: this.santa.x, y: this.santa.y, text: `${by ? by.name : 'A kid'} ${how}!`, n: lostT * 1000 + lostC });
    this.stat(this.santaId, 'Times caught');
    for (const p of this.players.values()) {
      if (p.id === this.santaId) continue;
      const mine = by?.pid === p.id;
      p.ke.kt += mine ? CATCH_REWARD : TEAM_REWARD;
      if (mine) { p.ke.caught++; this.stat(p.id, 'Santas caught'); }
      this.say({ k: 'reward', to: p.id, n: mine ? CATCH_REWARD : TEAM_REWARD });
    }
    this.onEco();
  }

  // ---------- input ----------
  setPos(pid: number, x: number, y: number, a: number, sp: number, moving: boolean) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(a)) return;
    if (pid === this.santaId) {
      const s = this.santa;
      if (this.ph !== 'house' || s.hid >= 0 || sp !== s.sp) return;
      s.x = x; s.y = y; s.a = a; s.moving = moving;
      return;
    }
    const k = this.kids.find((q) => q.pid === pid);
    if (!k || k.sp !== sp || !canMoveKid(k.st)) return;
    k.x = x; k.y = y; k.a = a;
  }

  act(pid: number, a: Act) {
    const hs = this.house, s = this.santa, e = this.eco;
    const isSanta = pid === this.santaId;
    const me = this.kids.find((k) => k.pid === pid);
    const p = this.players.get(pid);
    const near = (pt: Pt, d: number, x = s.x, y = s.y) => Math.hypot(pt.x - x, pt.y - y) <= d;
    switch (a.k) {
      case 'start': if (pid === this.hostId) this.start(); break;
      case 'santa':
        if (pid === this.hostId && this.ph === 'lobby' && this.players.has(a.pid)) this.santaId = a.pid;
        break;
      case 'sleigh': if (isSanta && this.ph === 'pole') this.fly(true); break;
      case 'upg': {
        if (!isSanta || this.ph !== 'pole') break;
        const u = SANTA_UPGRADES.find((q) => q.k === a.u);
        if (!u || e.u[u.k] >= u.max) break;
        const cost = upgradeCost(u.base, e.u[u.k]);
        if (e.cookies < cost) break;
        e.cookies -= cost; e.u[u.k]++;
        this.say({ k: 'buy', to: pid, text: `${u.icon} ${u.name} level ${e.u[u.k]}!` });
        this.onEco();
        break;
      }
      case 'hand': {
        if (!isSanta || this.ph !== 'pole') break;
        const w = a.what === 'toy' ? 'toy' : 'coal';
        if (++e.hand[w] >= HAND_CLICKS) { e.hand[w] = 0; if (w === 'toy') e.toys++; else e.coal++; this.say({ k: 'made', to: pid, text: w }); }
        break;
      }
      case 'hide': {
        if (!isSanta || this.ph !== 'house') break;
        if (s.hid >= 0) { s.hid = -1; s.sp++; break; }
        let best = -1, bd = 1.1;
        hs.hides.forEach((h, i) => { const d = Math.hypot(h.x + 0.5 - s.x, h.y + 0.5 - s.y); if (d < bd) { bd = d; best = i; } });
        if (best < 0) break;
        const h = hs.hides[best];
        s.hid = best; s.x = h.x + 0.5; s.y = h.y + 0.5; s.sp++; s.moving = false;
        this.say({ k: 'hid', to: pid, text: HIDE_NAMES[h.kind] });
        break;
      }
      case 'gift': {
        if (!isSanta || this.ph !== 'house' || s.hid >= 0 || !near(hs.tree, 3.3)) break;
        const k = this.kids.find((q) => q.id === a.kid);
        if (!k || k.gift) break;
        if (a.what === 1) { if (e.toys < 1) break; e.toys--; } else { if (e.coal < 1) break; e.coal--; }
        k.gift = a.what;
        const right = (a.what === 1) === k.nice;
        if (!k.nice && a.what === 1) {
          // Tim's page: a free toy for a kid who should get coal makes them wake faster
          k.fast = true;
          if (k.st === 'sleep') k.wake = Math.min(0.95, k.wake + (k.pid >= 0 ? 0.2 : 0.35));
        }
        this.say({ k: 'gift', to: pid, x: hs.tree.x, y: hs.tree.y, text: right ? 'right' : 'wrong', n: a.what });
        if (k.pid >= 0) this.say({ k: 'toast', to: k.pid, text: a.what === 1 ? (k.nice ? '🎁 Santa left you a present!' : '🎁 You got a present… but you were naughty! You feel wide awake.') : '🪨 Santa left you coal.' });
        if (this.kids.every((q) => q.gift)) this.toSanta('Everyone has a gift! Grab the cookies in the kitchen, or go up the chimney.');
        break;
      }
      case 'cookies': {
        if (!isSanta || this.ph !== 'house' || s.hid >= 0 || this.plate.taken || !near(hs.plate, 2.2)) break;
        this.plate.taken = true;
        const n = this.cookieCount();
        e.cookies += n; e.total += n; e.best = Math.max(e.best, n);
        this.say({ k: 'cookies', to: pid, x: hs.plate.x, y: hs.plate.y, n, text: this.plate.milk ? 'milk' : '' });
        this.stat(pid, 'Cookies eaten', n);
        this.onEco();
        break;
      }
      case 'windup': {
        if (!isSanta || this.ph !== 'house' || this.windups <= 0 || s.hid >= 0) break;
        this.windups--;
        const goals = [hs.tree, hs.plate];
        this.decoys.push({ id: this.nextId++, x: s.x, y: s.y, a: s.a, goal: goals[Math.floor(this.r() * goals.length)], t: 0, life: 20, wp: null, wpT: 0 });
        this.say({ k: 'windup', x: s.x, y: s.y });
        break;
      }
      case 'leave': {
        if (!isSanta || this.ph !== 'house' || s.hid >= 0 || !near(hs.fire, 1.8)) break;
        const done = this.kids.every((k) => k.gift);
        if (done) { e.houses++; this.stat(pid, 'Houses visited'); }
        this.say({ k: 'up', text: done ? 'done' : 'skip' });
        if (a.to === 'next') this.fly(false); else this.toPole();
        break;
      }
      case 'tap': case 'hold': {
        if (!me || me.st !== 'sleep' || this.ph !== 'house' || this.grace > 0 || !p) break;
        const mult = (me.fast ? 0.6 : 1) * (this.shortage ? 0.75 : 1) * (1 - 0.1 * p.ke.u.sleep);
        me.wake += a.k === 'tap' ? 1 / (WAKE_TAPS * mult) : Math.max(0, Math.min(0.6, Number(a.s) || 0)) / (WAKE_HOLD * mult);
        if (me.wake >= 1) this.wakeUp(me);
        break;
      }
      case 'check': {
        if (!me || me.st !== 'awake' || this.ph !== 'house') break;
        const h = hs.hides.findIndex((q) => Math.hypot(q.x + 0.5 - me.x, q.y + 0.5 - me.y) < 1.4);
        if (h < 0) break;
        if (s.hid === h) this.caught(me, `found Santa in ${HIDE_NAMES[hs.hides[h].kind]}`);
        else this.say({ k: 'toast', to: pid, text: `Nobody in ${HIDE_NAMES[hs.hides[h].kind]}.` });
        break;
      }
      case 'trap': {
        if (!me || !p || !canMoveKid(me.st) || !(a.trap in p.ke.traps) || p.ke.traps[a.trap] <= 0) break;
        if (Math.hypot(me.x - hs.fire.x, me.y - hs.fire.y) < 1.6) { this.say({ k: 'toast', to: pid, text: 'Not right in front of the fireplace!' }); break; }
        p.ke.traps[a.trap]--;
        this.traps.push({ x: me.x, y: me.y, k: a.trap, by: pid });
        this.say({ k: 'toast', to: pid, text: `${TRAP_ICON[a.trap]} ${a.trap === 'light' ? 'Light bomb' : 'Trap'} set!` });
        break;
      }
      case 'kbuy': case 'tbuy': {
        if (!p || isSanta || this.ph === 'house') break;
        if (a.k === 'kbuy') {
          const u = KID_UPGRADES.find((q) => q.k === a.u);
          if (!u || p.ke.u[u.k] >= u.max) break;
          const cost = kidCost(u.base, p.ke.u[u.k]);
          if (p.ke.kt < cost) break;
          p.ke.kt -= cost; p.ke.u[u.k]++;
          this.say({ k: 'buy', to: pid, text: `${u.icon} ${u.name} level ${p.ke.u[u.k]}!` });
        } else {
          const t = TRAPS.find((q) => q.k === a.trap);
          if (!t || p.ke.kt < t.cost) break;
          p.ke.kt -= t.cost; p.ke.traps[t.k]++;
          this.say({ k: 'buy', to: pid, text: `${t.icon} Got a ${t.name}! Press T to set it.` });
        }
        break;
      }
    }
  }

  cookieCount() {
    // each kid leaves a share: full for the right gift, half for the wrong one, a little for none
    const base = 3 + Math.min(4, Math.floor(this.hn / 2));
    let n = 2;
    for (const k of this.kids) n += base * (k.gift === 0 ? 0.25 : (k.gift === 1) === k.nice ? 1 : 0.5);
    if (this.shortage) n *= 0.6;
    if (this.plate.milk) n *= 2;
    return Math.max(1, Math.round(n * this.houseMult));
  }

  private wakeUp(k: Kid) {
    const b = this.house.beds[k.bed];
    k.st = 'awake'; k.wake = 1; k.x = b.up.x; k.y = b.up.y; k.a = Math.PI / 2; k.sp++; k.awakeT = 0; k.goal = null;
    this.say({ k: 'woke', x: k.x, y: k.y, text: k.name });
    if (k.pid >= 0) this.say({ k: 'awake', to: k.pid });
  }

  // ---------- the world ----------
  step(dt: number) {
    this.time += dt;
    if (this.ph === 'lobby') return;
    const e = this.eco;
    // the workshop and mines never stop
    e.toyAcc += dt * toyRate(e.u.workshop); e.coalAcc += dt * coalRate(e.u.mines);
    if (e.toyAcc >= 1) { const n = Math.floor(e.toyAcc); e.toys += n; e.toyAcc -= n; }
    if (e.coalAcc >= 1) { const n = Math.floor(e.coalAcc); e.coal += n; e.coalAcc -= n; }

    if (this.ph === 'fly') { this.ft -= dt; if (this.ft <= 0) this.enterHouse(); return; }
    if (this.ph === 'caught') { this.ft -= dt; if (this.ft <= 0) this.toPole(); return; }
    if (this.ph !== 'house') return;
    this.grace = Math.max(0, this.grace - dt);
    const s = this.santa, hs = this.house;
    s.stuck = Math.max(0, s.stuck - dt);
    if (s.lit > 0 && (s.lit -= dt) <= 0) { s.lit = 0; this.toSanta('💡 The light is gone. Sneak away!'); }

    // stray cookies along the way
    if (s.hid < 0) hs.extras.forEach((c, i) => {
      if (!this.extras[i] || Math.hypot(c.x - s.x, c.y - s.y) > 0.65) return;
      this.extras[i] = false;
      const n = Math.max(1, Math.round(extraCookieValue(this.hn) * this.houseMult));
      this.eco.cookies += n; this.eco.total += n;
      this.say({ k: 'crumb', to: this.santaId, x: c.x, y: c.y, n });
      this.stat(this.santaId, 'Cookies eaten', n);
      this.onEco();
    });

    for (const k of this.kids) if (k.pid < 0) this.stepBot(k, dt);
    this.stepDecoys(dt);

    // traps
    if (s.hid < 0) for (let i = this.traps.length - 1; i >= 0; i--) {
      const t = this.traps[i];
      if (Math.hypot(t.x - s.x, t.y - s.y) > 0.5) continue;
      this.traps.splice(i, 1);
      if (t.k === 'sticky') { s.stuck = 3; this.say({ k: 'sticky', x: t.x, y: t.y }); this.toSanta('🍯 Stuck in a sticky trap!'); }
      else if (t.k === 'light') {
        s.lit = LIGHT_SECONDS;
        this.say({ k: 'light', x: t.x, y: t.y });
        this.toSanta('💡 A light bomb! Everyone can see where you are for 10 seconds!', 'warn');
        this.toKids('💡 A light bomb went off! Santa is lit up!');
      } else {
        this.say({ k: 'bell', x: t.x, y: t.y });
        for (const k of this.kids) {
          if (k.st === 'sleep') { k.wake += 0.5; if (k.wake >= 1) this.wakeUp(k); }
          else if (k.pid < 0 && k.st !== 'stun') { k.st = 'search'; k.last = { x: t.x, y: t.y }; k.timer = 4; k.check = null; }
        }
      }
    }

    // catching: touching Santa or a wind-up Santa
    for (const k of this.kids) {
      if (!AWAKE_STATES.includes(k.st)) continue;
      for (let i = this.decoys.length - 1; i >= 0; i--) {
        const d = this.decoys[i];
        if (Math.hypot(d.x - k.x, d.y - k.y) > CATCH) continue;
        this.decoys.splice(i, 1);
        this.say({ k: 'pop', x: d.x, y: d.y, text: k.name });
        if (k.pid >= 0) this.say({ k: 'toast', to: k.pid, text: 'It was a wind-up Santa! 🔧' });
        else { k.st = 'stun'; k.timer = 1.4; }
      }
      if (s.hid < 0 && Math.hypot(s.x - k.x, s.y - k.y) < CATCH) { this.caught(k, 'caught Santa'); return; }
    }

    // seen: three seconds to get out of sight
    const seer = this.kids.find((k) => this.sees(k, s.x, s.y) && s.hid < 0);
    if (seer) {
      s.unseen = 0;
      if (s.seen < 0) { s.seen = SEEN_SECONDS; this.say({ k: 'seen', x: s.x, y: s.y, text: seer.name }); }
      else { s.seen -= dt; if (s.seen <= 0) { this.caught(seer, 'saw Santa'); return; } }
    } else if (s.seen >= 0) {
      s.unseen += dt;
      if (s.unseen > 0.6) { s.seen = -1; this.say({ k: 'escaped', to: this.santaId }); }
    }
  }

  lightOf(k: Kid) {
    if (k.pid < 0) return AI_LIGHT;
    return kidLight(this.players.get(k.pid)?.ke.u.light ?? 0);
  }

  /** Can this kid see the point? Awake kids see in their flashlight's cone, and right next to them. */
  sees(k: Kid, x: number, y: number) {
    if (!AWAKE_STATES.includes(k.st)) return false;
    const dx = x - k.x, dy = y - k.y, d = Math.hypot(dx, dy);
    if (d < 1.0) return true;
    const L = this.lightOf(k);
    if (d > L.range) return false;
    let da = Math.atan2(dy, dx) - k.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) > L.half + 0.08) return false;
    return lineClear(this.house, k.x, k.y, x, y);
  }

  private walkTo(b: { x: number; y: number; a: number; wp: Pt | null; wpT: number }, goal: Pt, speed: number, dt: number, turn = true) {
    b.wpT -= dt;
    if (!b.wp || b.wpT <= 0 || Math.hypot(b.wp.x - b.x, b.wp.y - b.y) < 0.15) { b.wp = nextStep(this.house, b.x, b.y, goal.x, goal.y); b.wpT = 0.35; }
    if (!b.wp) return true;
    const dx = b.wp.x - b.x, dy = b.wp.y - b.y, d = Math.hypot(dx, dy);
    if (d < 0.05) return Math.hypot(goal.x - b.x, goal.y - b.y) < 0.6;
    const st = Math.min(d, speed * dt);
    moveBody(this.house, b, (dx / d) * st, (dy / d) * st);
    if (turn) b.a = turnTo(b.a, Math.atan2(dy, dx), dt * 7);
    return Math.hypot(goal.x - b.x, goal.y - b.y) < 0.6;
  }

  private stepBot(k: Kid, dt: number) {
    const s = this.santa, hs = this.house;
    const speed = KID_SPEED * Math.min(1, 0.85 + this.hn * 0.03);
    if (k.st === 'sleep') {
      if (this.grace > 0) return;
      let rate = (1 / 55) * (1 + 0.08 * this.hn) * (this.shortage ? 1.6 : 1) * (k.fast ? 1.6 : 1) * (1 - 0.12 * this.eco.u.quiet);
      const d = Math.hypot(s.x - k.x, s.y - k.y);
      if (s.moving && s.hid < 0 && d < 5) rate *= d < 2.5 ? 4 : 2.2; // footsteps nearby
      k.wake += rate * dt;
      if (k.wake >= 1) this.wakeUp(k);
      return;
    }
    if (k.st === 'stun') { k.timer -= dt; k.a += dt * 6; if (k.timer <= 0) { k.st = 'awake'; k.goal = null; } return; }

    // look for Santa (or something that looks just like him)
    let seen: { x: number; y: number; id: number } | null = null, bd = 99;
    if (s.hid < 0 && this.sees(k, s.x, s.y)) { seen = { x: s.x, y: s.y, id: 0 }; bd = Math.hypot(s.x - k.x, s.y - k.y); }
    for (const d of this.decoys) {
      const dd = Math.hypot(d.x - k.x, d.y - k.y);
      if (dd < bd && this.sees(k, d.x, d.y)) { seen = { x: d.x, y: d.y, id: d.id }; bd = dd; }
    }
    // lit up by a light bomb: every awake kid knows where Santa is
    if (!seen && s.lit > 0 && k.st !== 'back') {
      if (s.hid >= 0) {
        const h = hs.hides[s.hid];
        if (k.st !== 'search' || !k.check) { k.st = 'search'; k.check = { x: h.x + 0.5, y: h.y + 0.5 }; k.last = k.check; k.timer = 3; k.wp = null; }
      } else seen = { x: s.x, y: s.y, id: 0 };
    }
    if (seen && k.st !== 'chase') { k.st = 'chase'; k.wp = null; }
    if (seen) { k.last = { x: seen.x, y: seen.y }; k.lost = 0; k.target = seen.id; }

    switch (k.st) {
      case 'awake': {
        k.awakeT += dt;
        // guards walk around their spot; the others wander the house
        const post = k.strat === 'tree' ? hs.tree : k.strat === 'cookies' ? hs.plate : null;
        if (!k.goal) k.goal = post ? this.nearSpot(post, 2.6) : hs.spots[Math.floor(this.r() * hs.spots.length)];
        const arrived = this.walkTo(k, k.goal, speed * (post ? 0.45 : 0.55), dt);
        k.a += Math.sin(this.time * 2.2 + k.id) * dt * (post ? 2.2 : 1.4);
        if (arrived) k.goal = post ? null : this.r() < 0.3 ? hs.tree : this.r() < 0.4 ? hs.plate : null;
        if (k.strat === 'bomber' && k.bombs > 0 && (k.bombT -= dt) <= 0) {
          k.bombT = 7 + this.r() * 6;
          if (Math.hypot(k.x - hs.fire.x, k.y - hs.fire.y) > 2 && Math.hypot(k.x - s.x, k.y - s.y) > 1.5) { k.bombs--; this.dropBomb({ x: k.x, y: k.y }, -1); }
        }
        if (k.awakeT > (post ? 45 : 32)) { k.st = 'back'; k.goal = hs.beds[k.bed].up; }
        break;
      }
      case 'chase': {
        if (!seen) k.lost += dt;
        const arrived = this.walkTo(k, k.last!, speed, dt);
        if ((arrived && !seen) || k.lost > 2.5) {
          k.st = 'search'; k.timer = 4.5;
          const h = hs.hides.find((q) => Math.hypot(q.x + 0.5 - k.last!.x, q.y + 0.5 - k.last!.y) < 4);
          k.check = h && this.r() < 0.6 ? { x: h.x + 0.5, y: h.y + 0.5 } : null;
        }
        break;
      }
      case 'search': {
        if (k.check) {
          if (this.walkTo(k, k.check, speed * 0.8, dt) || Math.hypot(k.check.x - k.x, k.check.y - k.y) < 1.2) {
            const hi = hs.hides.findIndex((q) => Math.abs(q.x + 0.5 - k.check!.x) < 0.1 && Math.abs(q.y + 0.5 - k.check!.y) < 0.1);
            if (hi >= 0 && s.hid === hi) { this.caught(k, `found Santa in ${HIDE_NAMES[hs.hides[hi].kind]}`); return; }
            k.check = null;
          }
        } else if (k.last && Math.hypot(k.last.x - k.x, k.last.y - k.y) > 0.8) {
          this.walkTo(k, k.last, speed * 0.7, dt);
        } else {
          k.a += dt * 2.6;
          k.timer -= dt;
          if (k.timer <= 0) { k.st = 'awake'; k.goal = null; k.awakeT = Math.max(k.awakeT, 14); }
        }
        break;
      }
      case 'back': {
        if (this.walkTo(k, hs.beds[k.bed].up, speed * 0.6, dt)) { this.toBed(k); k.wake = 0.3; this.say({ k: 'slept', to: this.santaId, text: k.name }); }
        break;
      }
    }
  }

  private dropBomb(p: Pt, by: number) {
    if (Math.hypot(p.x - this.house.fire.x, p.y - this.house.fire.y) < 1.6) return;
    this.traps.push({ x: p.x, y: p.y, k: 'light', by });
  }

  /** A random open spot within r of p. */
  private nearSpot(p: Pt, r: number): Pt {
    const hs = this.house;
    for (let i = 0; i < 20; i++) {
      const a = this.r() * Math.PI * 2, d = 1.3 + this.r() * (r - 1.3);
      const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
      if (hs.t[Math.floor(y) * hs.w + Math.floor(x)] === 0 && lineClear(hs, p.x, p.y, x, y)) return { x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5 };
    }
    return p;
  }

  private stepDecoys(dt: number) {
    const hs = this.house;
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i];
      d.t += dt; d.life -= dt;
      if (d.life <= 0) { this.decoys.splice(i, 1); this.say({ k: 'pop', x: d.x, y: d.y }); continue; }
      const before = { x: d.x, y: d.y };
      // walk toward the tree or the cookies, zigzagging (Tim's drawing)
      const arrived = this.walkTo(d, d.goal, santaSpeed(0) * 0.75, dt, false);
      const mvx = d.x - before.x, mvy = d.y - before.y, m = Math.hypot(mvx, mvy) || 1;
      const zig = Math.sin(d.t * 5) * 1.6 * dt;
      moveBody(hs, d, (-mvy / m) * zig, (mvx / m) * zig);
      d.a = Math.atan2(d.y - before.y, d.x - before.x);
      if (arrived) d.goal = d.goal === hs.tree ? hs.plate : hs.tree;
    }
  }

  snap(): Snap {
    const s = this.santa, e = this.eco;
    const r2 = (n: number) => Math.round(n * 100) / 100;
    return {
      t: 's', time: r2(this.time), ph: this.ph, seed: this.seed, hn: this.hn, santaId: this.santaId, ft: r2(this.ft), grace: r2(this.grace),
      s: this.ph === 'house' || this.ph === 'caught' ? [r2(s.x), r2(s.y), r2(s.a), s.hid, s.sp, s.seen < 0 ? -1 : r2(s.seen), r2(s.stuck), r2(s.lit)] : null,
      k: this.kids.map((k) => [k.id, k.pid, r2(k.x), r2(k.y), r2(k.a), k.st, Math.round(k.wake * 100), k.nice ? 1 : 0, k.gift, k.sp, k.color, k.name, k.fast ? 1 : 0, k.bed, k.strat]),
      d: this.decoys.map((d) => [r2(d.x), r2(d.y), r2(d.a)]),
      tr: this.traps.map((t) => [r2(t.x), r2(t.y), t.k, t.by]),
      plate: [this.plate.taken ? 1 : 0, this.plate.milk ? 1 : 0],
      cx: this.extras.map((b) => (b ? 1 : 0)),
      e: {
        c: e.cookies, t: e.toys, o: e.coal, u: e.u, h: e.hand, w: this.windups, hs: e.houses, tot: e.total, b: e.bonus ? 1 : 0,
        sh: this.shortage ? 1 : 0, x: isChristmas() ? 1 : 0, mult: this.houseMult,
      },
      pe: [...this.players.values()].filter((p) => p.id !== this.santaId).map((p) => [p.id, p.ke.kt, p.ke.u.feet, p.ke.u.light, p.ke.u.sleep, p.ke.traps.bell, p.ke.traps.sticky, p.ke.traps.light]),
    };
  }
}

export function turnTo(a: number, to: number, max: number) {
  let d = to - a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return a + Math.max(-max, Math.min(max, d));
}
