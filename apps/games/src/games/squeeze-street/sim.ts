// Squeeze Street: all the rules. No DOM, so scripts/squeeze-check.ts can play whole games without a browser.
// The one rule behind everything: a stand or a machine only works while somebody stands on its circle. First that's you,
// then somebody you hire.
import {
  BUILD, BUILDS, DOCK, FACTORY, LAUNCH, MACHINES, MACHINE_PAD_Z, MACHINE_Z, PAD_R, PAD_Z, ROCKET, STANDS, STAND_Z, TREES, TREE_MAX, UP,
  type BuildDef, type BuildId, type Spot, type UpId,
} from './data';

export interface Customer extends Spot { id: number; stand: number; state: 'come' | 'queue' | 'leave'; slot: number; want: number; got: number; vip: boolean; look: number; out: number; step: number; dir: number; moving: boolean }
export interface Picker extends Spot { id: BuildId; carry: number; tree: number; drop: number; dir: number; moving: boolean; wait: number }
export interface Stand { cups: number; pile: number; work: number }
export interface Raccoon extends Spot { stand: number; loot: number; state: 'come' | 'run'; dir: number }
export type Ev =
  | { k: 'cash'; x: number; z: number; n: number; vip?: boolean } | { k: 'cup'; x: number; z: number; stand: number } | { k: 'pick'; x: number; z: number }
  | { k: 'drop'; x: number; z: number; n: number } | { k: 'pay'; x: number; z: number } | { k: 'built'; id: BuildId } | { k: 'work'; m: number }
  | { k: 'truck'; n: number } | { k: 'bus' } | { k: 'collect'; x: number; z: number; n: number } | { k: 'up'; id: UpId } | { k: 'count'; n: number }
  | { k: 'launch' } | { k: 'moon' } | { k: 'raccoon'; got: boolean; x: number; z: number };

export interface Save {
  v: 1; money: number; earned: number; cupsSold: number; crates: number; owned: BuildId[]; paid: Partial<Record<BuildId, number>>; ups: Partial<Record<UpId, number>>;
  town: number; stands: [number, number][]; line: number[]; rate: number; at: number; secs: number; launched: boolean; x: number; z: number; carry: number;
}
/** Things from outside the rules: mods, power cards and friends. */
export interface Boost { money: number; speed: number; work: number; magnet: boolean; raccoons: boolean; helpers: Map<string, number> }

export type PadKey = `s${number}` | `m${number}`;
export const padPos = (k: PadKey): Spot => (k[0] === 's' ? { x: STANDS[+k.slice(1)].x, z: PAD_Z } : { x: MACHINES[+k.slice(1)].x, z: MACHINE_PAD_Z });

const LEMON_CUPS = 3, CUP_MAX = 75, CUP_SECS = 0.62, SILO_MAX = 120, LINE_MAX = 60, CRATE = 330, CRATE_BOTTLES = 4;
const OFFLINE_MAX = 3 * 3600, OFFLINE_PART = 0.3;
const dist = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** Where the nth person in line stands: straight out from the counter, then along the sidewalk. */
export function slotPos(stand: number, i: number): Spot {
  const x = STANDS[stand].x;
  return i < 4 ? { x, z: 3.75 + i * 0.95 } : { x: x + (i - 3) * 0.95, z: 6.6 };
}

export class Sim {
  t = 0;
  money = 0; earned = 0; cupsSold = 0; crates = 0; town = 0; secs = 0;
  owned = new Set<BuildId>();
  paid: Partial<Record<BuildId, number>> = {};
  ups: Partial<Record<UpId, number>> = {};
  me = { x: 2.6, z: -3.2, dir: 0, carry: 0, moving: false };
  /** Which way you're pushing, -1 to 1. */
  input = { x: 0, z: 0 };
  stands: Stand[] = STANDS.map((_, i) => ({ cups: i ? 12 : 18, pile: 0, work: 0 }));
  trees = TREES.map(() => ({ n: 3, grow: 0 }));
  customers: Customer[] = [];
  pickers: Picker[] = [];
  /** The factory: lemons, juice, bottles, and crates on the dock. */
  silo = 0; juice = 0; bottles = 0; dock = 0;
  machines = MACHINES.map(() => ({ work: 0, busy: false }));
  truck = { x: 0, load: 0, state: 'here' as 'here' | 'going' | 'coming', wait: 0 };
  bus = { x: -99, on: false, next: 55, dropped: false };
  raccoon: Raccoon | null = null;
  nextRaccoon = 50;
  launch = 0; launched = false;
  events: Ev[] = [];
  boost: Boost = { money: 1, speed: 1, work: 1, magnet: false, raccoons: false, helpers: new Map() };
  /** Money a second made without you, smoothed: what you get while the game is closed. */
  rate = 0;
  private auto = 0; private autoT = 0;
  private spawnT = STANDS.map((_, i) => i * 0.5);
  private pickT = 0; private dropT = 0; private payStill = 0; private payFor: BuildId | null = null; private ids = 1; private countShown = 0;

  constructor(readonly rand: () => number = Math.random) {
    for (let i = 0; i < 3; i++) this.addCustomer(0, slotPos(0, i));
  }

  // ---------- numbers ----------
  has(id: BuildId) { return this.owned.has(id); }
  up(id: UpId) { return this.ups[id] ?? 0; }
  upCost(id: UpId) { const u = UP[id]; return Math.round(u.base * u.grow ** this.up(id) * this.priceScale); }
  cost(b: BuildDef) { return Math.round(b.cost * this.priceScale); }
  /** Every town costs a bit more and pays a lot more. */
  get priceScale() { return 1.7 ** this.town; }
  get payScale() { return 2.4 ** this.town * 1.2 ** this.up('recipe') * this.boost.money; }
  get bag() { return 6 + 4 * this.up('bag'); }
  get speed() { return 5 * (1 + 0.1 * this.up('shoes')) * this.boost.speed; }
  get crew() { return 1 + 0.15 * this.up('crew'); }
  cupPrice(s: number) { return STANDS[s].price * this.payScale * (this.has('billboard') ? 5 : 1); }
  cratePrice() { return CRATE * this.payScale * (this.has('pink') ? 2 : 1) * (this.has('fizz') ? 2 : 1); }
  truckSize() { return this.has('truck2') ? 18 : 6; }
  standOpen(i: number) { return i === 0 || this.has(`stand${i}` as BuildId); }
  hired(k: PadKey) { return this.has((k[0] === 's' ? `seller${k[1]}` : `worker${k[1]}`) as BuildId); }
  treeOpen(i: number) { const n = TREES[i].needs; return !n || this.has(n); }
  openBuilds() { return BUILDS.filter((b) => !this.has(b.id) && b.needs.every((n) => this.has(n))); }
  left(b: BuildDef) { return Math.max(0, this.cost(b) - (this.paid[b.id] ?? 0)); }
  onPad(k: PadKey) { return dist(this.me, padPos(k)) < PAD_R; }
  private works(k: PadKey) {
    const you = this.onPad(k) ? (1 + 0.2 * this.up('hands')) * this.boost.work : 0;
    return you + (this.hired(k) ? 0.8 * this.crew : 0) + 0.5 * (this.boost.helpers.get(k) ?? 0);
  }

  private gain(n: number, auto: boolean) { this.money += n; this.earned += n; if (auto) this.auto += n; }

  // ---------- one step ----------
  step(dt: number) {
    this.t += dt; this.secs += dt;
    this.move(dt);
    this.grove(dt);
    this.dropLemons(dt);
    this.sell(dt);
    this.people(dt);
    this.pickersGo(dt);
    if (this.has('factory')) this.factory(dt);
    this.busGo(dt);
    this.raccoonGo(dt);
    this.collect(dt);
    this.pay(dt);
    this.rocket(dt);
    this.gain(0.15 * this.payScale * dt, false); // the tip jar: a little money all by itself
    this.autoT += dt;
    if (this.autoT > 5) { this.rate += (this.auto / this.autoT - this.rate) * 0.25; this.auto = 0; this.autoT = 0; }
  }

  private move(dt: number) {
    const m = this.me, len = Math.hypot(this.input.x, this.input.z);
    m.moving = len > 0.12 && this.launch <= 0;
    if (m.moving) {
      const k = Math.min(1, len) / len, v = this.speed * dt;
      m.x += this.input.x * k * v; m.z += this.input.z * k * v;
      m.dir = Math.atan2(this.input.x, this.input.z);
    }
    for (const s of STANDS) if (this.standOpen(s.id)) this.box(s.x, STAND_Z, 1.75, 0.65);
    TREES.forEach((t, i) => { if (this.treeOpen(i)) this.round(t.x, t.z, 0.55); });
    if (this.has('factory')) for (const q of MACHINES) this.box(q.x, MACHINE_Z, 1.8, 1.5);
    if (this.has('rocket') && !this.launched) this.round(ROCKET.x, ROCKET.z, 2.2);
    m.x = Math.max(-19.5, Math.min(23, m.x));
    m.z = Math.max(-21, Math.min(8.2, m.z));
  }
  /** Keeps you outside a box or a round thing, sliding along it. */
  private box(x: number, z: number, w: number, d: number) {
    const m = this.me, r = 0.35, dx = m.x - x, dz = m.z - z, ox = w + r - Math.abs(dx), oz = d + r - Math.abs(dz);
    if (ox <= 0 || oz <= 0) return;
    if (ox < oz) m.x += ox * (dx < 0 ? -1 : 1); else m.z += oz * (dz <= 0 ? -1 : 1);
  }
  private round(x: number, z: number, r: number) {
    const m = this.me, d = Math.hypot(m.x - x, m.z - z), R = r + 0.35;
    if (d >= R) return;
    if (d < 0.001) { m.z = z + R; return; }
    m.x = x + ((m.x - x) / d) * R; m.z = z + ((m.z - z) / d) * R;
  }

  private grove(dt: number) {
    this.trees.forEach((t, i) => {
      if (!this.treeOpen(i) || t.n >= TREE_MAX) return;
      t.grow += dt;
      if (t.grow > 2.6) { t.grow = 0; t.n++; }
    });
    this.pickT -= dt;
    if (this.pickT > 0 || this.me.carry >= this.bag) return;
    const reach = this.boost.magnet ? 3.2 : 1.8;
    const i = this.trees.findIndex((t, j) => this.treeOpen(j) && t.n > 0 && dist(this.me, TREES[j]) < reach);
    if (i < 0) return;
    this.trees[i].n--; this.me.carry++; this.pickT = 0.16;
    this.events.push({ k: 'pick', x: TREES[i].x, z: TREES[i].z });
  }

  /** Puts lemons in a stand (3 cups each) or in the Squeezer. False when it's full. */
  private give(k: PadKey): boolean {
    if (k === 'm0') { if (this.silo >= SILO_MAX) return false; this.silo++; return true; }
    const s = this.stands[+k[1]];
    if (s.cups > CUP_MAX - LEMON_CUPS) return false;
    s.cups += LEMON_CUPS;
    return true;
  }
  /** Places that take lemons, open now. */
  drops(): PadKey[] {
    const d: PadKey[] = STANDS.filter((s) => this.standOpen(s.id)).map((s) => `s${s.id}` as PadKey);
    if (this.has('factory')) d.push('m0');
    return d;
  }
  private dropLemons(dt: number) {
    this.dropT -= dt;
    if (this.dropT > 0 || !this.me.carry) return;
    const k = this.drops().find((d) => dist(this.me, padPos(d)) < PAD_R + 0.7);
    if (!k || !this.give(k)) return;
    this.me.carry--; this.dropT = 0.09;
    this.events.push({ k: 'drop', ...padPos(k), n: 1 });
  }

  private sell(dt: number) {
    for (const d of STANDS) {
      if (!this.standOpen(d.id)) continue;
      const s = this.stands[d.id], k = `s${d.id}` as PadKey, w = this.works(k);
      const c = this.customers.find((p) => p.stand === d.id && p.state === 'queue' && p.slot === 0 && !p.moving);
      if (!w || !c || s.cups < 1) continue;
      s.work += (dt * w) / CUP_SECS;
      while (s.work >= 1 && s.cups >= 1 && c.got < c.want) {
        s.work--; s.cups--; c.got++; this.cupsSold++;
        const n = this.cupPrice(d.id) * (c.vip ? 5 : 1);
        this.events.push({ k: 'cup', x: d.x, z: STAND_Z, stand: d.id });
        if (this.onPad(k)) { this.gain(n, false); this.events.push({ k: 'cash', x: d.x, z: STAND_Z, n, vip: c.vip }); } else s.pile += n;
      }
      s.work = Math.min(s.work, 1);
      if (c.got >= c.want) {
        c.state = 'leave'; c.step = 0; c.out = this.rand() < 0.5 ? -1 : 1;
        for (const o of this.customers) if (o.stand === d.id && o.state !== 'leave' && o.slot > 0) o.slot--;
      }
    }
  }

  private addCustomer(stand: number, at?: Spot) {
    const slot = this.customers.filter((c) => c.stand === stand && c.state !== 'leave').length;
    if (slot > 9) return;
    const side = this.rand() < 0.5 ? -1 : 1, vip = !at && this.rand() < 0.05;
    this.customers.push({
      id: this.ids++, stand, slot, state: at ? 'queue' : 'come', x: at?.x ?? STANDS[stand].x + side * 19, z: at?.z ?? 7.4 + this.rand() * 0.9,
      want: vip ? 5 : 1 + Math.floor(this.rand() * 3), got: 0, vip, look: Math.floor(this.rand() * 1000), out: side, step: 0, dir: Math.PI, moving: false,
    });
  }
  private walk(o: { x: number; z: number; dir: number; moving?: boolean }, to: Spot, v: number): boolean {
    const dx = to.x - o.x, dz = to.z - o.z, d = Math.hypot(dx, dz);
    if (d <= v) { o.x = to.x; o.z = to.z; o.moving = false; return true; }
    o.x += (dx / d) * v; o.z += (dz / d) * v; o.dir = Math.atan2(dx, dz); o.moving = true;
    return false;
  }
  private people(dt: number) {
    for (const d of STANDS) {
      if (!this.standOpen(d.id)) continue;
      this.spawnT[d.id] -= dt;
      if (this.spawnT[d.id] > 0) continue;
      this.spawnT[d.id] = (2.3 / (1 + 0.18 * this.up('sign'))) * (0.7 + this.rand() * 0.6);
      if (this.customers.filter((c) => c.stand === d.id && c.state !== 'leave').length < 5) this.addCustomer(d.id);
    }
    const v = 3.1 * dt;
    this.customers = this.customers.filter((c) => {
      if (c.state === 'leave') {
        const x = STANDS[c.stand].x;
        const way: Spot[] = [{ x: x + c.out * 1.5, z: 4.4 }, { x: x + c.out * 2.4, z: 8 }, { x: x + c.out * 19, z: 8.3 }];
        if (this.walk(c, way[c.step], v)) c.step++;
        return c.step < way.length;
      }
      const to = slotPos(c.stand, c.slot);
      // come along the sidewalk first, then get in line
      if (c.state === 'come' && Math.abs(c.x - to.x) > 1.2) this.walk(c, { x: to.x, z: c.z }, v);
      else if (this.walk(c, to, v)) { c.state = 'queue'; c.dir = c.slot < 5 ? Math.PI : -Math.PI / 2; } else if (Math.hypot(c.x - to.x, c.z - to.z) < 0.6) c.state = 'queue';
      return true;
    });
  }

  /** Where a picker should bring lemons: the emptiest place, for how fast it runs out. */
  private neediest(from: Picker): number {
    const d = this.drops();
    let best = 0, low = Infinity;
    d.forEach((k, i) => {
      const coming = this.pickers.filter((p) => p !== from && p.drop === i).reduce((n, p) => n + p.carry, 0);
      const full = k === 'm0' ? (this.silo + coming) / 40 : (this.stands[+k[1]].cups + coming * LEMON_CUPS) / CUP_MAX;
      if (full < low) { low = full; best = i; }
    });
    return low >= 1 ? -1 : best;
  }
  private pickersGo(dt: number) {
    for (const id of ['picker1', 'picker2', 'picker3'] as BuildId[]) if (this.has(id) && !this.pickers.some((p) => p.id === id)) this.pickers.push({ id, x: BUILD[id].x, z: BUILD[id].z, carry: 0, tree: -1, drop: -1, dir: 0, moving: false, wait: 0 });
    for (const p of this.pickers) {
      const drone = p.id === 'picker3', max = Math.round((drone ? 24 : 8) * (1 + 0.1 * this.up('crew'))), v = (drone ? 7.5 : 4) * this.crew * dt;
      if ((p.wait -= dt) > 0) continue;
      if (p.drop < 0 && p.carry < max) { // pick
        if (p.tree < 0 || this.trees[p.tree].n < 1) {
          let best = -1, score = -Infinity;
          this.trees.forEach((t, i) => {
            if (!this.treeOpen(i) || t.n < 1 || this.pickers.some((q) => q !== p && q.tree === i)) return;
            const s = t.n * 1.2 - dist(p, TREES[i]) * 0.5;
            if (s > score) { score = s; best = i; }
          });
          p.tree = best;
          if (best < 0) { if (p.carry > max / 2) p.drop = this.neediest(p); p.moving = false; p.wait = 0.4; continue; }
        }
        const t = TREES[p.tree];
        if (dist(p, t) > 1.25) { this.walk(p, t, v); continue; }
        p.moving = false; this.trees[p.tree].n--; p.carry++; p.wait = (drone ? 0.08 : 0.2) / this.crew;
        continue;
      }
      p.tree = -1;
      if (p.drop < 0) { p.drop = this.neediest(p); if (p.drop < 0) { p.moving = false; p.wait = 0.5; continue; } }
      const k = this.drops()[p.drop], at = padPos(k);
      if (!this.walk(p, { x: at.x - 1.5, z: at.z - 0.2 }, v)) continue;
      if (p.carry && this.give(k)) { p.carry--; p.wait = 0.05; } else p.drop = -1;
      if (!p.carry) p.drop = -1;
    }
  }

  private factory(dt: number) {
    const g = 1 + 0.2 * this.up('gears');
    const can = [this.silo >= 1 && this.juice < LINE_MAX, this.juice >= 1 && this.bottles < LINE_MAX, this.bottles >= CRATE_BOTTLES && this.dock < 40];
    MACHINES.forEach((d, i) => {
      const m = this.machines[i], w = this.works(`m${i}`);
      m.busy = can[i] && w > 0;
      if (!m.busy) return;
      m.work += (dt * w * g) / d.secs;
      if (m.work < 1) return;
      m.work -= 1;
      if (i === 0) { this.silo--; this.juice += 2; }
      if (i === 1) { this.juice--; this.bottles++; }
      if (i === 2) { this.bottles -= CRATE_BOTTLES; this.dock++; }
      this.events.push({ k: 'work', m: i });
    });
    const t = this.truck;
    if (t.state === 'here') {
      t.wait += dt;
      if (this.dock > 0 && t.load < this.truckSize() && t.wait > 0.25) { this.dock--; t.load++; t.wait = 0; }
      if (t.load >= this.truckSize() || (t.load > 0 && t.wait > 14)) {
        const n = t.load * this.cratePrice();
        this.gain(n, true); this.crates += t.load;
        this.events.push({ k: 'truck', n });
        t.state = 'going'; t.load = 0;
      }
    } else if (t.state === 'going') { t.x += dt * 9; if (t.x > 24) t.state = 'coming'; } else { t.x -= dt * 9; if (t.x <= 0) { t.x = 0; t.state = 'here'; t.wait = 0; } }
  }

  /** A bus full of thirsty people, now and then. `n` people can also come because a friend sent them. */
  crowd(n: number) {
    const open = STANDS.filter((s) => this.standOpen(s.id));
    for (let i = 0; i < n; i++) this.addCustomer(open[i % open.length].id);
  }
  private busGo(dt: number) {
    const b = this.bus;
    if (!b.on) { if ((b.next -= dt) < 0) { b.on = true; b.x = -34; b.dropped = false; this.events.push({ k: 'bus' }); } return; }
    if (b.x < 0 || b.dropped) b.x += dt * 9; else { b.dropped = true; b.next = 70 + this.rand() * 30; this.busDrop(); }
    if (b.x > 38) b.on = false;
  }
  private busDrop() {
    const open = STANDS.filter((s) => this.standOpen(s.id));
    for (let i = 0; i < 4 + open.length * 2; i++) {
      const n = this.customers.length;
      this.addCustomer(open[i % open.length].id);
      const c = this.customers[n];
      if (c) { c.x = -2 + i * 0.7; c.z = 9.6; }
    }
  }

  /** Advanced mode: a raccoon comes for the money next to a stand. Run into it to get the money back. */
  private raccoonGo(dt: number) {
    const r = this.raccoon;
    if (!r) {
      if (!this.boost.raccoons || (this.nextRaccoon -= dt) > 0) return;
      this.nextRaccoon = 40 + this.rand() * 30;
      const s = this.stands.findIndex((q, i) => this.standOpen(i) && q.pile > this.cupPrice(i) * 5);
      if (s >= 0) this.raccoon = { x: STANDS[s].x + 6, z: -9, stand: s, loot: 0, state: 'come', dir: 0 };
      return;
    }
    const got = dist(this.me, r) < 1.2;
    if (got) { this.gain(r.loot * 2, false); this.events.push({ k: 'raccoon', got: true, x: r.x, z: r.z }); this.raccoon = null; return; }
    if (r.state === 'come') {
      if (this.walk(r, pilePos(r.stand), 3.4 * dt)) { r.loot = this.stands[r.stand].pile; this.stands[r.stand].pile = 0; r.state = 'run'; }
    } else if (this.walk(r, { x: r.x > 0 ? 26 : -22, z: -9 }, 3.8 * dt)) { this.events.push({ k: 'raccoon', got: false, x: r.x, z: r.z }); this.raccoon = null; }
  }

  private collect(dt: number) {
    this.stands.forEach((s, i) => {
      if (s.pile <= 0) return;
      const near = dist(this.me, pilePos(i)) < (this.boost.magnet ? 7 : 1.7);
      if (!near && !(this.has('robot') && (this.t % 2) < dt)) return;
      const n = s.pile; s.pile = 0;
      this.gain(n, true);
      this.events.push({ k: 'collect', ...pilePos(i), n });
    });
  }

  /** The build pad you're standing on, if any. */
  padHere(): BuildDef | null { return this.openBuilds().find((b) => dist(this.me, b) < PAD_R) ?? null; }
  private pay(dt: number) {
    const b = this.padHere();
    if (!b || b.id !== this.payFor) { this.payFor = b?.id ?? null; this.payStill = 0; return; }
    this.payStill += dt;
    if (this.payStill < 0.3 || this.money < 1) return; // just walking over it costs nothing
    const cost = this.cost(b), n = Math.min(this.left(b), this.money, (cost / 1.3) * dt);
    this.money -= n; this.paid[b.id] = (this.paid[b.id] ?? 0) + n;
    this.events.push({ k: 'pay', x: b.x, z: b.z });
    if (this.left(b) > 0.01) return;
    delete this.paid[b.id];
    this.owned.add(b.id);
    if (b.id === 'factory') this.silo = 20;
    this.payFor = null;
    this.events.push({ k: 'built', id: b.id });
  }
  buyUp(id: UpId): boolean {
    const u = UP[id], c = this.upCost(id);
    if (this.up(id) >= u.max || this.money < c || (u.needs && !this.has(u.needs))) return false;
    this.money -= c; this.ups[id] = this.up(id) + 1;
    this.events.push({ k: 'up', id });
    return true;
  }

  private rocket(dt: number) {
    if (!this.has('rocket') || this.launched) return;
    if (this.launch === 0 && dist(this.me, LAUNCH) < PAD_R) { this.launch = 0.001; this.countShown = 0; }
    if (this.launch <= 0) return;
    this.launch += dt;
    const n = 3 - Math.floor(this.launch);
    if (n > 0 && n !== this.countShown) { this.countShown = n; this.events.push({ k: 'count', n }); }
    if (this.launch > 3 && this.countShown) { this.countShown = 0; this.events.push({ k: 'launch' }); }
    if (this.launch > 9) { this.launched = true; this.launch = 0; this.events.push({ k: 'moon' }); }
  }

  /** Pack up and start in the next town: a new street that pays 2.4 times as much. */
  nextTown() {
    const { town, cupsSold, crates, secs, earned } = this, fresh = new Sim(this.rand);
    const { boost, events } = this;
    Object.assign(this, fresh, { town: town + 1, cupsSold, crates, secs, earned, boost, events });
  }

  // ---------- what to do now ----------
  /** The arrow: where to go next and why. Following it is enough to finish the game. */
  goal(): { at: Spot; text: string; build?: BuildId } {
    const m = this.me;
    if (this.has('rocket') && !this.launched) return { at: LAUNCH, text: 'Stand on LAUNCH! 🚀' };
    const pads = this.openBuilds().sort((a, b) => this.left(a) - this.left(b)), next = pads[0];
    if (next && this.money >= this.left(next)) return { at: next, text: `${next.icon} ${next.name}: stand on the circle!`, build: next.id };
    if (this.raccoon?.state === 'run') return { at: this.raccoon, text: '🦝 Catch the raccoon!' };
    // lemons first, wherever they're missing and nobody is bringing enough
    const dry = this.drops().find((k) => (k === 'm0' ? this.silo < 3 : this.stands[+k[1]].cups < 2));
    if (m.carry && (m.carry >= this.bag || dist(m, padPos(dry ?? 's0')) < 3) && dry) return { at: padPos(dry), text: dry === 'm0' ? 'Bring lemons to the Squeezer!' : 'Bring the lemons to the stand!' };
    if (dry && m.carry < this.bag) {
      const i = this.trees.map((t, j) => ({ j, s: this.treeOpen(j) && t.n > 0 ? t.n - dist(m, TREES[j]) : -99 })).sort((a, b) => b.s - a.s)[0].j;
      return { at: TREES[i], text: `🍋 Pick lemons (${m.carry}/${this.bag})` };
    }
    // a pile worth the walk
    const pile = this.stands.map((s, i) => ({ i, n: s.pile })).sort((a, b) => b.n - a.n)[0];
    if (pile.n > 0 && !this.has('robot') && (pile.n > this.cupPrice(pile.i) * 14 || (next && this.money + pile.n >= this.left(next)))) return { at: pilePos(pile.i), text: '💵 Pick up your money!' };
    // then work where nobody works: the dearest thing first
    if (this.has('factory')) {
      if (!this.hired('m2') && this.bottles >= CRATE_BOTTLES * (this.onPad('m2') ? 1 : 3)) return { at: padPos('m2'), text: '📦 Stand here to pack crates!' };
      if (!this.hired('m1') && this.juice >= (this.onPad('m1') ? 1 : 12)) return { at: padPos('m1'), text: '🍾 Stand here to fill bottles!' };
      if (!this.hired('m0') && this.silo >= 1 && this.juice < 40) return { at: padPos('m0'), text: '🍋 Stand here to squeeze!' };
    }
    for (const d of [...STANDS].reverse()) if (this.standOpen(d.id) && !this.hired(`s${d.id}`)) return { at: padPos(`s${d.id}`), text: `${d.icon} Stand here to sell!` };
    if (next) return { at: next, text: `Next: ${next.icon} ${next.name}`, build: next.id };
    return { at: padPos('s0'), text: '🎉 You built everything!' };
  }

  // ---------- saving ----------
  save(): Save {
    return {
      v: 1, money: this.money, earned: this.earned, cupsSold: this.cupsSold, crates: this.crates, owned: [...this.owned], paid: this.paid, ups: this.ups, town: this.town,
      stands: this.stands.map((s) => [s.cups, s.pile]), line: [this.silo, this.juice, this.bottles, this.dock], rate: this.rate, at: Date.now(), secs: this.secs, launched: this.launched,
      x: this.me.x, z: this.me.z, carry: this.me.carry,
    };
  }
  /** Money your helpers made while you were away. */
  away(secs: number) {
    if (secs < 60) return 0;
    const n = Math.floor(this.rate * Math.min(OFFLINE_MAX, secs) * OFFLINE_PART);
    this.gain(n, false);
    return n;
  }
  static load(s: Save, rand?: () => number): Sim {
    const m = new Sim(rand), num = (v: unknown, d = 0) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : d);
    m.money = num(s.money); m.earned = num(s.earned); m.cupsSold = num(s.cupsSold); m.crates = num(s.crates); m.town = Math.floor(num(s.town)); m.rate = num(s.rate); m.secs = num(s.secs);
    m.owned = new Set((s.owned ?? []).filter((id) => BUILD[id]));
    for (const b of BUILDS) { const p = num(s.paid?.[b.id]); if (p) m.paid[b.id] = p; }
    for (const id of Object.keys(UP) as UpId[]) { const l = Math.min(UP[id].max, Math.floor(num(s.ups?.[id]))); if (l) m.ups[id] = l; }
    m.stands.forEach((d, i) => { d.cups = num(s.stands?.[i]?.[0], d.cups); d.pile = num(s.stands?.[i]?.[1]); });
    [m.silo, m.juice, m.bottles, m.dock] = [0, 1, 2, 3].map((i) => num(s.line?.[i]));
    m.launched = !!s.launched;
    if (typeof s.x === 'number' && typeof s.z === 'number') { m.me.x = s.x; m.me.z = s.z; }
    m.me.carry = Math.min(m.bag, num(s.carry));
    return m;
  }
}

/** Where the money a helper takes in piles up. */
export const pilePos = (i: number): Spot => ({ x: STANDS[i].x + 2.7, z: -0.3 });
export { FACTORY, DOCK };
