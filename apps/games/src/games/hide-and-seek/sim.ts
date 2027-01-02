// H&S rules. The host's game runs these (rounds, seekers, hearts, powers, bots) and sends everyone the result.
// Each player moves themselves and tells the host where they are; the host decides hits and powers.
import { Crowd, type Place, type Walker } from '../../hub/crowd';
import {
  BLOCKS, BLOCK_NAMES, canSee, isBlock, makeLobby, makeVillage, move, path, rng, tileAt, type GameMap,
} from './map';

import { FIRST_NOISE, HICCUP, NEVER_FOUND, NOISES, NOISE_EVERY, PICK_TIME, botNoise, ringAt } from './noises';
import { HIT_CD, MORPH_CD, PROP_NAMES, STOMP_CD, STOMP_R, isAnimal, makeHerd, nearestProp, openAt, propSpeed, saysOf, stepHerd, type Animal } from './props';
import { advanced, gameEvent, modOn, perk, type Card } from '../../hub/mods/state';

/** Advanced mode's power cards, for the host's own player: one before every round, and one for every 3 gems. */
export const CARDS: Card[] = [
  { id: 'run', icon: '👟', name: 'Fast shoes', note: 'Run 6% faster.' },
  { id: 'heart', icon: '❤️', name: 'Extra heart', note: 'One more heart when you hide.', max: 3 },
  { id: 'cool', icon: '✨', name: 'Quick powers', note: 'Your power comes back 15% sooner.', max: 4 },
  { id: 'long', icon: '⏳', name: 'Long powers', note: 'Your power lasts 25% longer.', max: 4 },
  { id: 'reach', icon: '🏏', name: 'Longer bat', note: 'Your bat reaches 20% farther.', max: 4 },
  { id: 'gem', icon: '🧲', name: 'Gem magnet', note: 'Grab gems from farther away.', max: 3 },
  { id: 'hush', icon: '🤫', name: 'Radar jammer', note: 'The radar can’t find you.', max: 1 },
];
export const RADAR_EVERY = 35, RADAR_TIME = 2, GEMS = 8, GEM_TIME = 5;

export const LOBBY = 0, HIDER = 1, SEEKER = 2, WATCH = 3;
export type Role = typeof LOBBY | typeof HIDER | typeof SEEKER | typeof WATCH;
export type Phase = 'lobby' | 'hide' | 'seek' | 'end';

export const HIDER_SPEED = 4.2;
/** Tim's page: seekers are 1.25× as fast as hiders. */
export const SEEKER_SPEED = HIDER_SPEED * 1.25;
export const HIDER_HEARTS = 2;
export const BAT_DAMAGE = 1;
export const BAT_RANGE = 1.5;
export const BAT_COOLDOWN = 0.7;
export const HIDE_TIME = 20;
export const END_TIME = 8;
export const VIEW = 11;
export const RADIUS = 0.3;
export const MAX_PLAYERS = 24;
export const MAX_SEEKERS = 10;
export const ROUND_CHOICES = [2, 3, 4, 5, 7];

export interface Character { name: string; short: string; power: string; dur: number; cd: number; body: string; }
export const CHARACTERS: Character[] = [
  { name: 'Spook the Ghost', short: 'Spook', power: 'Turn invisible for 5 seconds, every 30 seconds.', dur: 5, cd: 30, body: '#f4f6ff' },
  { name: 'Moss Monster', short: 'Moss', power: 'Turn into a block near you for 20 seconds, every 30 seconds. Blocks take 2× damage!', dur: 20, cd: 30, body: '#4f9a3a' },
  { name: 'Zoomer the Squirrel', short: 'Zoomer', power: 'Super speed for 4 seconds, every 25 seconds.', dur: 4, cd: 25, body: '#c27a3a' },
  { name: 'Echo the Parrot', short: 'Echo', power: 'Send out a fake copy of yourself for 10 seconds, every 30 seconds.', dur: 10, cd: 30, body: '#e64545' },
];
export const SPOOK = 0, MOSS = 1, ZOOMER = 2, ECHO = 3;

export const COLORS = ['#ffd23f', '#4fc3f7', '#ff6b9d', '#7ddc6a', '#b388ff', '#ff9f43', '#00d2d3', '#f368e0', '#c8d6e5', '#ee5253',
  '#10ac84', '#5f27cd', '#feca57', '#48dbfb', '#ff9ff3', '#1dd1a1', '#576574', '#a29bfe', '#fd79a8', '#e17055', '#74b9ff', '#55efc4', '#fab1a0', '#81ecec'];

export interface P {
  id: number; name: string; color: string; ch: number; bot: boolean;
  x: number; y: number; f: number; role: Role; hp: number;
  /** Power on until this host time. */ ab: number;
  /** Power ready again at this host time. */ cd: number;
  /** Disguised as this block (Moss Monster), 0 for none. */ blk: number;
  /** Host time of the last bat swing. */ swing: number;
  /** Can't be hit again until this host time. */ hurt: number;
  /** Bumped when the host moves you (round start), so your game jumps there. */ tp: number;
  caught: boolean;
  /** Prop Hunt: when you can change (hiders) or stomp (seekers) again. */ mc: number;
  /** Noise points this round, and whether they made this time's noise already. */ pts: number; noisy: boolean;
}
export interface Decoy { id: number; owner: number; x: number; y: number; f: number; until: number; }
export interface Settings { seekers: number; minutes: number; }

/** What players send the host. */
export type ToHost =
  /** n counts up, so a late one (they come on the fast lane, in any order) is ignored. */
  | { t: 'me'; x: number; y: number; f: number; n?: number }
  | { t: 'swing'; x: number; y: number; f: number }
  | { t: 'power' }
  /** Prop Hunt: hiders change into something near them (or back), seekers stomp. */
  | { t: 'morph' }
  /** The noise a hider picked (noises.ts). */
  | { t: 'noise'; n: number }
  | { t: 'pick'; ch: number }
  | { t: 'hello'; name: string; ch: number };
export interface Fx { k: 'hit' | 'pop' | 'swing' | 'power' | 'toast' | 'caught' | 'stomp' | 'wiggle' | 'say' | 'noise'; x?: number; y?: number; /** Which noise. */ n?: number; text?: string; to?: number; id?: number }
/** What the host sends everyone. */
export type ToFriend =
  | { t: 'you'; id: number }
  | { t: 'roster'; list: { id: number; name: string; color: string; ch: number; bot: boolean }[] }
  | { t: 's'; time: number; ph: Phase; end: number; seed: number; set: Settings; win: string; p: number[][]; d: number[][]; /** Advanced mode: gems, and the radar shows everyone until this host time. */ g?: number[][]; ra?: number; /** Prop Hunt is on, and its animals: kind, x, y, facing. */ prop?: boolean; an?: number[][]; /** Hiders have to pick a noise until this host time. */ nz?: number }
  | { t: 'fx'; list: Fx[] };

const r2 = (n: number) => Math.round(n * 100) / 100;
export const packP = (p: P) => [p.id, r2(p.x), r2(p.y), r2(p.f), p.role, p.hp, r2(p.ab), r2(p.cd), p.blk, r2(p.swing), r2(p.hurt), p.tp, p.caught ? 1 : 0, r2(p.mc), p.pts, p.noisy ? 1 : 0];
export function unpackP(a: number[], into: Partial<P>) {
  [into.id, into.x, into.y, into.f, into.role, into.hp, into.ab, into.cd, into.blk, into.swing, into.hurt, into.tp] = a as [number, number, number, number, Role, number, number, number, number, number, number, number];
  into.caught = a[12] === 1;
  into.mc = a[13] ?? 0;
  into.pts = a[14] ?? 0;
  into.noisy = a[15] === 1;
  return into;
}
export const packD = (d: Decoy) => [d.id, d.owner, r2(d.x), r2(d.y), r2(d.f), r2(d.until)];

export const angDiff = (a: number, b: number) => Math.abs(((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI);

/** Speed for this player right now (each player's own game uses it to move). */
export function speedOf(p: P, ph: Phase, time: number, prop = false) {
  if (p.role === SEEKER) return ph === 'hide' ? 0 : SEEKER_SPEED;
  if (p.role === HIDER) {
    if (p.blk) return prop ? propSpeed(p.blk) : 0;
    if (p.ch === ZOOMER && time < p.ab) return HIDER_SPEED * 1.8;
  }
  return HIDER_SPEED;
}

/** Everyone's round-shaped "blocks" that are really Moss Monsters, so you bump into them. */
export const disguised = (players: Iterable<P>, not: number) => [...players].filter((p) => p.blk && !isAnimal(p.blk) && p.id !== not).map((p) => ({ x: p.x, y: p.y, r: 0.45 }));

interface Bot { path: { x: number; y: number }[]; goal: { x: number; y: number } | null; think: number; target: number; notice: number; /** When it makes its noise. */ noiseAt?: number; }


/** Ids of the people strolling around the lobby start here. */
export const WALKERS = 5000;

export class Host {
  players = new Map<number, P>();
  decoys: Decoy[] = [];
  phase: Phase = 'lobby';
  end = 0;
  seed = 1;
  win = '';
  set: Settings = { seekers: 1, minutes: 4 };
  lobby = makeLobby();
  village: GameMap = makeVillage(1);
  private bots = new Map<number, Bot>();
  /** Tim: 17 to 20 computer players (28 to 33 when there is no school) strolling around the lobby. Ids from WALKERS up, and never in `players`, so they don't count as playing. */
  readonly strollers = new Map<number, P>();
  private nextWalker = WALKERS;
  readonly crowd: Crowd<number> = new Crowd<number>({
    near: 0.35, gap: 0.8, id: () => this.nextWalker++, look: () => Math.floor(Math.random() * CHARACTERS.length), names: () => [...this.players.values()].map((p) => p.name),
    spot: () => { const i = this.lobby.open[Math.floor(Math.random() * this.lobby.open.length)]; return [(i % this.lobby.w) + 0.5, Math.floor(i / this.lobby.w) + 0.5]; },
    // the pads, and the good hiding places: everybody has a look at those
    places: () => (this.sights ??= [...this.lobby.pads.map((p): Place => ({ x: p.x + 0.5, y: p.y + 0.5, r: 1.3, from: [0.2, Math.PI - 0.2], kind: 'shop' })),
      ...[...this.lobby.tiles].flatMap((t, i): Place[] => (isBlock(t) ? [{ x: (i % this.lobby.w) + 0.5, y: Math.floor(i / this.lobby.w) + 0.5, r: 1.3 }] : []))]),
    free: (x, y) => !blockedAt(this.lobby, x, y),
    reach: 1, who: (id) => this.players.get(id) ?? null,
    door: () => { const s = this.spawnSpot(this.lobby, 3); return [s.x, s.y]; },
    gates: () => this.lobby.pads.map((p) => ({ x: p.x + 0.5, y: p.y + 0.5, r: 0.5 })),
    // stepping on a pad changes who they are, like it does for you
    enter: (w, i) => { const p = this.strollers.get(w.id); if (p && p.ch !== this.lobby.pads[i].ch) { p.ch = w.look = this.lobby.pads[i].ch; this.rosterDirty = true; } return 'stay'; },
    born: (w) => { this.stroller(w); },
    left: (w) => { this.strollers.delete(w.id); this.rosterDirty = true; },
  });
  private sights?: Place[];
  private nextId = 1;
  private nextDecoy = 1;
  private meSeq = new Map<number, number>();
  private fx: Fx[] = [];
  private t0 = performance.now();
  rosterDirty = true;
  /** The host's own player: mods and power cards are for them. */
  me = -1;
  gems: { x: number; y: number }[] = [];
  radar = 0;
  /** Prop Hunt, for the next round and the one going on now. */
  prop = false;
  herd: Animal[] = [];
  /** Hiders are picking a noise until then (0: not now), and when the next one comes. */
  noiseEnd = 0;
  private nextNoise = 0;
  private nextRadar = 0;
  private got = 0;
  onGems: (n: number) => void = () => {};
  /** Profile stats for the host's own player, filled by the game. */
  onRoundEnd: (winners: string) => void = () => {};

  get map() { return this.phase === 'lobby' ? this.lobby : this.village; }
  now() { return (performance.now() - this.t0) / 1000; }

  add(name: string, bot = false): P {
    const id = this.nextId++;
    const used = new Set([...this.players.values()].map((p) => p.color));
    const color = COLORS.find((c) => !used.has(c)) ?? COLORS[id % COLORS.length];
    const inRound = this.phase !== 'lobby';
    const sp = this.spawnSpot(this.map, inRound ? 2 : 3);
    const p: P = {
      id, name: name.slice(0, 14) || 'Player', color, ch: bot ? Math.floor(Math.random() * CHARACTERS.length) : SPOOK, bot,
      x: sp.x, y: sp.y, f: Math.PI / 2, role: inRound ? WATCH : LOBBY, hp: HIDER_HEARTS, ab: 0, cd: 0, blk: 0, swing: -9, hurt: 0, tp: 1, caught: false, mc: 0, pts: 0, noisy: false,
    };
    this.players.set(id, p);
    if (bot) this.bots.set(id, { path: [], goal: null, think: 0, target: -1, notice: 0 });
    this.rosterDirty = true;
    return p;
  }

  addBot() {
    // one of the people in the lobby says yes
    const w = this.crowd.list[Math.floor(Math.random() * this.crowd.list.length)], p = this.add(w.name, true);
    p.ch = w.look;
    if (this.phase === 'lobby') { p.x = w.x; p.y = w.y; }
    this.crowd.drop(w);
    return p;
  }

  private stroller(w: Walker<number>) {
    this.strollers.set(w.id, {
      id: w.id, name: w.name, color: COLORS[w.id % COLORS.length], ch: w.look, bot: true, x: w.x, y: w.y, f: Math.PI / 2, role: LOBBY, hp: HIDER_HEARTS,
      ab: 0, cd: 0, blk: 0, swing: -9, hurt: 0, tp: 1, caught: false, mc: 0, pts: 0, noisy: false,
    });
    this.rosterDirty = true;
  }

  private strollTick(dt: number) {
    this.crowd.step(dt);
    for (const w of this.crowd.list) {
      const p = this.strollers.get(w.id);
      if (!p) continue;
      p.role = w.down ? WATCH : LOBBY;
      if (!w.down && p.hp <= 0) { p.hp = HIDER_HEARTS; p.x = w.x; p.y = w.y; p.tp++; }
      if (w.face) p.f = Math.atan2(w.face.y - p.y, w.face.x - p.x);
      if (w.foe >= 0 && w.face && Math.hypot(w.face.x - p.x, w.face.y - p.y) < 1.5 && Math.random() < dt) this.bonk(p, p.x, p.y, p.f, this.now());
      if (!w.dx && !w.dy) continue;
      const sp = HIDER_SPEED * (0.45 + (w.id % 5) * 0.06), n = move(this.lobby, p.x, p.y, w.dx * sp * dt, w.dy * sp * dt, RADIUS);
      if (!w.face) p.f = Math.atan2(w.dy, w.dx); p.x = w.x = n.x; p.y = w.y = n.y;
    }
  }

  removeBot() {
    const bots = [...this.players.values()].filter((p) => p.bot);
    const b = bots[bots.length - 1];
    if (b) this.remove(b.id);
  }

  remove(id: number) {
    this.players.delete(id);
    this.bots.delete(id);
    this.decoys = this.decoys.filter((d) => d.owner !== id);
    this.rosterDirty = true;
    if (this.phase === 'hide' || this.phase === 'seek') this.checkWin();
  }

  roster() {
    return [...this.players.values(), ...this.strollers.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, ch: p.ch, bot: p.bot }));
  }

  snapshot(): ToFriend {
    return {
      t: 's', time: r2(this.now()), ph: this.phase, end: r2(this.end), seed: this.seed, set: this.set, win: this.win,
      p: [...this.players.values(), ...(this.phase === 'lobby' ? this.strollers.values() : [])].map(packP), d: this.decoys.map(packD),
      ...(this.prop ? { prop: true, an: this.herd.map((a) => [a.k, r2(a.x), r2(a.y), r2(a.f)]) } : {}),
      ...(this.noiseEnd ? { nz: r2(this.noiseEnd) } : {}),
      ...(this.gems.length || this.radar > this.now() ? { g: this.gems.map((g) => [g.x, g.y]), ra: r2(this.radar) } : {}),
    };
  }

  takeFx() { return this.fx.splice(0); }
  toast(text: string, to?: number) { this.fx.push({ k: 'toast', text, to }); }

  private spawnSpot(m: GameMap, spread: number) {
    for (let i = 0; i < 60; i++) {
      const x = m.spawn.x + (Math.random() * 2 - 1) * spread, y = m.spawn.y + (Math.random() * 2 - 1) * spread;
      if (!isBlock(tileAt(m, x, y)) && move(m, x, y, 0, 0, RADIUS).x === x && !blockedAt(m, x, y)) return { x, y };
    }
    return { ...m.spawn };
  }

  handle(id: number, msg: ToHost) {
    const p = this.players.get(id);
    if (!p) return;
    const t = this.now();
    switch (msg.t) {
      case 'hello':
        p.name = String(msg.name || 'Player').slice(0, 14);
        if (msg.ch >= 0 && msg.ch < CHARACTERS.length) p.ch = msg.ch;
        this.rosterDirty = true;
        break;
      case 'me':
        if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y)) return;
        if (p.blk && !this.prop) return; // blocks don't move
        if (typeof msg.n === 'number') {
          if (msg.n <= (this.meSeq.get(id) ?? 0)) return;
          this.meSeq.set(id, msg.n);
        }
        p.x = msg.x; p.y = msg.y; p.f = msg.f;
        break;
      case 'pick':
        if (this.phase === 'lobby' && msg.ch >= 0 && msg.ch < CHARACTERS.length && p.ch !== msg.ch) {
          p.ch = msg.ch;
          this.rosterDirty = true;
          this.toast(`You're ${CHARACTERS[msg.ch].name}! ${CHARACTERS[msg.ch].power}`, id);
        }
        break;
      case 'swing':
        this.swing(p, msg.x, msg.y, msg.f, t);
        break;
      case 'power':
        this.power(p, t);
        break;
      case 'morph':
        this.morph(p, t);
        break;
      case 'noise':
        if (this.noiseEnd && NOISES[msg.n] && msg.n !== HICCUP) this.noise(p, msg.n);
        break;
    }
  }

  /** Waiting in the lobby, everybody has a bat. Only for fun: after your last heart you start again in the middle. */
  private bonk(p: P, x: number, y: number, f: number, t: number) {
    if (t - p.swing < BAT_COOLDOWN - 0.05) return;
    p.swing = t; p.f = f;
    this.fx.push({ k: 'swing', x, y, id: p.id });
    for (const h of [...this.players.values(), ...this.strollers.values()]) {
      const d = Math.hypot(h.x - x, h.y - y), w = h.id >= WALKERS ? this.crowd.list.find((q) => q.id === h.id) : undefined;
      if (h === p || t < h.hurt || h.hp <= 0 || w?.down || d > BAT_RANGE + 0.3 || (d > 0.6 && angDiff(Math.atan2(h.y - y, h.x - x), f) > 1.05)) continue;
      h.hp--; h.hurt = t + 0.8;
      this.fx.push({ k: 'hit', x: h.x, y: h.y, id: h.id });
      if (w) this.crowd.provoke(w, p.id);
      if (h.hp > 0) continue;
      this.fx.push({ k: 'pop', x: h.x, y: h.y });
      if (w) { this.crowd.knock(w); continue; }
      const s = this.spawnSpot(this.lobby, 3); h.x = s.x; h.y = s.y; h.tp++; h.hp = HIDER_HEARTS;
      if (!h.bot) this.toast(`Bonk! ${p.name} got you. It's only practice!`, h.id);
    }
  }

  private swing(p: P, x: number, y: number, f: number, t: number) {
    if (this.phase === 'lobby') return this.bonk(p, x, y, f, t);
    if (p.role !== SEEKER || this.phase !== 'seek' || t - p.swing < BAT_COOLDOWN - 0.05) return;
    p.swing = t; p.f = f;
    const range = BAT_RANGE * (p.id === this.me ? (modOn('reach') ? 2 : 1) * (1 + 0.2 * perk('reach')) : 1);
    this.fx.push({ k: 'swing', x, y, id: p.id });
    const m = this.village;
    const inReach = (tx: number, ty: number) => {
      const d = Math.hypot(tx - x, ty - y);
      if (d > range + 0.3) return false;
      if (d > 0.6 && angDiff(Math.atan2(ty - y, tx - x), f) > 1.05) return false;
      return canSee(m, x, y, tx, ty, range + 0.3);
    };
    for (const d of [...this.decoys]) {
      if (!inReach(d.x, d.y)) continue;
      this.decoys = this.decoys.filter((o) => o !== d);
      this.fx.push({ k: 'pop', x: d.x, y: d.y });
      this.toast('Poof! That was a fake Echo!', p.id);
    }
    for (const a of this.herd) if (inReach(a.x, a.y)) { this.fx.push({ k: 'say', x: a.x, y: a.y, text: saysOf(a.k) }); a.wait = 0; a.go = 2; a.f = f; }
    for (const h of this.players.values()) {
      if (h.role !== HIDER || t < h.hurt || !inReach(h.x, h.y)) continue;
      if (h.id === this.me && modOn('god')) { h.hurt = t + 1; this.toast('That one can’t be caught!', p.id); continue; }
      // Tim's page: the bat does 1 heart; Moss Monster as a block takes 2×
      const dmg = BAT_DAMAGE * (h.blk && !this.prop ? 2 : 1);
      h.hp = Math.max(0, h.hp - dmg);
      h.hurt = t + 1.2;
      if (h.blk) { h.blk = 0; if (this.prop) h.mc = t + HIT_CD; else h.ab = t; }
      this.fx.push({ k: 'hit', x: h.x, y: h.y, id: h.id });
      if (h.hp <= 0) {
        h.role = SEEKER; h.caught = true; h.ab = 0; h.blk = 0;
        this.decoys = this.decoys.filter((d) => d.owner !== h.id);
        this.fx.push({ k: 'caught', id: h.id, x: h.x, y: h.y });
        if (p.id === this.me) gameEvent('ko');
        this.toast(`${p.name} caught ${h.name}!`);
        this.toast('You got caught! Now you are a seeker. Find the rest!', h.id);
        this.checkWin();
      } else {
        this.toast(`Bonk! ${h.name} has ${h.hp} heart${h.hp === 1 ? '' : 's'} left.`, p.id);
        this.toast(`Ouch! ${p.name} hit you. Run!`, h.id);
      }
    }
  }

  // ---------- noises ----------
  /** Every now and then the hiders have to make a noise. Whoever doesn't pick one gets the hiccups. */
  private noiseTick(t: number) {
    const hiders = [...this.players.values()].filter((p) => p.role === HIDER);
    if (!this.noiseEnd) {
      // not in the last few seconds: there'd be no time to pick
      if (t < this.nextNoise || this.end - t < PICK_TIME + 2) return;
      this.noiseEnd = t + PICK_TIME;
      for (const p of hiders) p.noisy = false;
      return;
    }
    const seekers = [...this.players.values()].filter((p) => p.role === SEEKER);
    for (const [id, b] of this.bots) {
      const p = this.players.get(id)!;
      if (p.role !== HIDER || p.noisy) continue;
      if (!b.noiseAt || b.noiseAt < this.noiseEnd - PICK_TIME) b.noiseAt = this.noiseEnd - PICK_TIME + 1 + Math.random() * (PICK_TIME - 2);
      if (t >= b.noiseAt) { b.noiseAt = 0; this.noise(p, botNoise(Math.min(99, ...seekers.map((s) => dist(s, p))))); }
    }
    if (t < this.noiseEnd) return;
    for (const p of hiders) if (!p.noisy) this.noise(p, HICCUP);
    this.noiseEnd = 0;
    this.nextNoise = t + NOISE_EVERY;
  }

  private noise(p: P, n: number) {
    if (p.role !== HIDER || p.noisy || this.phase !== 'seek') return;
    const N = NOISES[n], at = ringAt(p.x, p.y, n);
    p.noisy = true;
    p.pts += N.pts;
    this.fx.push({ k: 'noise', x: r2(at.x), y: r2(at.y), n, id: p.id });
    if (n === HICCUP) this.toast('😳 HIC! You didn’t pick, so you got the hiccups. No points!', p.id);
    // bots that hear it come and look
    if (p.id === this.me && modOn('sneaky')) return;
    const t = this.now(), m = this.village;
    for (const [id, b] of this.bots) {
      const s = this.players.get(id)!;
      if (s.role !== SEEKER || b.target >= 0 || dist(s, at) > N.hear || Math.random() < 0.6) continue;
      let best = -1, bd = 9;
      for (let k = 0; k < 300; k++) {
        const i = m.open[Math.floor(Math.random() * m.open.length)], d = Math.hypot((i % m.w) + 0.5 - at.x, ((i / m.w) | 0) + 0.5 - at.y);
        if (d < bd) { bd = d; best = i; }
      }
      if (best >= 0) { this.botGo(s, b, best); b.think = t + 3; }
    }
  }

  /** The round's best noise maker. Points count double if nobody found you. */
  private noisiest() {
    for (const p of this.players.values()) if (p.role === HIDER) p.pts *= NEVER_FOUND;
    const top = [...this.players.values()].sort((a, b) => b.pts - a.pts)[0];
    return top?.pts ? ` 🏆 Best noises: ${top.name}, ${top.pts} point${top.pts === 1 ? '' : 's'}!` : '';
  }

  /** Prop Hunt's extra button. */
  private morph(p: P, t: number) {
    if (!this.prop || (this.phase !== 'hide' && this.phase !== 'seek') || t < p.mc) return;
    if (p.role === SEEKER) {
      if (this.phase !== 'seek') return;
      p.mc = t + STOMP_CD;
      this.fx.push({ k: 'stomp', x: p.x, y: p.y, id: p.id });
      let n = 0;
      for (const h of this.players.values()) if (h.role === HIDER && h.blk && dist(h, p) < STOMP_R) { this.fx.push({ k: 'wiggle', id: h.id }); n++; }
      this.toast(n ? '👣 Something jumped! Whack it!' : '👣 Nothing fake around here.', p.id);
      return;
    }
    if (p.role !== HIDER) return;
    p.mc = t + MORPH_CD;
    if (p.blk) {
      p.blk = 0;
      // you may have crept somewhere tight as a small thing: stand in the open part of the tile
      if (blockedAt(this.village, p.x, p.y) && openAt(this.village, p.x, p.y)) { p.x = Math.floor(p.x) + 0.5; p.y = Math.floor(p.y) + 0.5; p.tp++; }
    } else {
      const k = nearestProp(this.village, this.herd, p.x, p.y);
      if (!k) { p.mc = t + 0.3; this.toast('Nothing near you to turn into. Walk up to something!', p.id); return; }
      p.blk = k;
      this.toast(`You're a ${PROP_NAMES[k]}! You can still walk, slowly.`, p.id);
    }
    this.fx.push({ k: 'power', x: p.x, y: p.y, id: p.id });
  }

  private power(p: P, t: number) {
    if (this.prop && p.ch === MOSS && p.role === HIDER) { this.morph(p, t); return; }
    if (p.role !== HIDER || (this.phase !== 'hide' && this.phase !== 'seek')) return;
    const c = CHARACTERS[p.ch], mine = p.id === this.me;
    const dur = c.dur * (mine ? 1 + 0.25 * perk('long') : 1);
    if (p.ch === MOSS && p.blk) { p.blk = 0; p.ab = t; this.toast('Back to Moss Monster.', p.id); return; }
    if (t < p.cd) return;
    if (p.ch === MOSS) {
      const blk = this.nearestBlock(p.x, p.y);
      if (!blk) { this.toast('No blocks near you to turn into. Find some!', p.id); return; }
      p.blk = blk;
      // stand right in the middle of your tile so you line up with the real blocks
      p.x = Math.floor(p.x) + 0.5; p.y = Math.floor(p.y) + 0.5; p.tp++;
      this.toast(`You're a ${BLOCK_NAMES[blk]}! Stay still… (power again to stop)`, p.id);
    } else if (p.ch === ECHO) {
      this.decoys.push({ id: this.nextDecoy++, owner: p.id, x: p.x, y: p.y, f: p.f, until: t + dur });
    }
    p.ab = t + dur;
    p.cd = t + (mine ? (modOn('power') ? dur + 1 : Math.max(dur + 1, c.cd * Math.pow(0.85, perk('cool')))) : c.cd);
    this.fx.push({ k: 'power', x: p.x, y: p.y, id: p.id });
  }

  private nearestBlock(x: number, y: number) {
    const m = this.village;
    let best = 0, bd = 3.6;
    for (let ty = Math.floor(y - 4); ty <= Math.floor(y + 4); ty++) for (let tx = Math.floor(x - 4); tx <= Math.floor(x + 4); tx++) {
      const tl = tileAt(m, tx, ty);
      if (!isBlock(tl)) continue;
      const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
      if (d < bd) { bd = d; best = tl; }
    }
    return best;
  }

  setSeekers(n: number) { this.set.seekers = Math.max(1, Math.min(MAX_SEEKERS, n)); }
  setMinutes(n: number) { this.set.minutes = n; }

  canStart() { return this.phase === 'lobby' && this.players.size >= 2; }

  start() {
    if (!this.canStart()) return;
    const t = this.now();
    this.seed = (Math.random() * 2 ** 31) | 0;
    this.village = makeVillage(this.seed);
    const all = [...this.players.values()];
    // Tim's page: it picks the seekers at random; the host chooses how many (up to 10), and someone always hides
    const n = Math.max(1, Math.min(this.set.seekers, all.length - 1));
    const order = all.map((p) => ({ p, r: Math.random() })).sort((a, b) => a.r - b.r).map((o) => o.p);
    const mine = order.findIndex((p) => p.id === this.me);
    if (mine >= 0 && (modOn('hider') || modOn('seeker'))) {
      const [p] = order.splice(mine, 1);
      if (modOn('hider')) order.push(p); else order.unshift(p);
    }
    this.gems = []; this.got = 0; this.radar = 0;
    this.nextRadar = t + HIDE_TIME + RADAR_EVERY;
    if (advanced()) for (let i = 0; i < GEMS; i++) this.gems.push(this.gemSpot());
    order.forEach((p, i) => {
      p.role = i < n ? SEEKER : HIDER;
      p.hp = HIDER_HEARTS + (p.id === this.me ? perk('heart') : 0); p.ab = 0; p.cd = t; p.blk = 0; p.hurt = 0; p.caught = false; p.swing = -9; p.mc = t; p.pts = 0; p.noisy = false;
      const sp = this.spawnSpot(this.village, 2.5);
      p.x = sp.x; p.y = sp.y; p.tp++;
    });
    for (const b of this.bots.values()) Object.assign(b, { path: [], goal: null, think: 0, target: -1, notice: 0, noiseAt: 0 });
    this.noiseEnd = 0; this.nextNoise = t + HIDE_TIME + FIRST_NOISE;
    this.decoys = [];
    this.herd = this.prop ? makeHerd(this.village) : [];
    this.phase = 'hide';
    this.end = t + HIDE_TIME;
    this.win = '';
    const names = order.slice(0, n).map((p) => p.name).join(', ');
    this.toast(`${n === 1 ? 'The seeker is' : 'The seekers are'} ${names}!`);
  }

  private gemSpot() {
    const m = this.village;
    for (let k = 0; k < 40; k++) {
      const i = m.open[Math.floor(Math.random() * m.open.length)], x = (i % m.w) + 0.5, y = ((i / m.w) | 0) + 0.5;
      const d = Math.hypot(x - m.spawn.x, y - m.spawn.y);
      if (d > 6 && d < 36 && !blockedAt(m, x, y)) return { x, y };
    }
    return { ...m.spawn };
  }

  /** Advanced mode: gems move the clock, and the radar shows where everyone hides for a moment. */
  private extras(t: number) {
    for (const g of [...this.gems]) for (const p of this.players.values()) {
      if ((p.role !== HIDER && p.role !== SEEKER) || Math.hypot(p.x - g.x, p.y - g.y) > 0.8 + (p.id === this.me ? 1.2 * perk('gem') : 0)) continue;
      this.gems = this.gems.filter((o) => o !== g);
      this.gems.push(this.gemSpot());
      this.fx.push({ k: 'pop', x: g.x, y: g.y });
      if (this.phase === 'seek') this.end = Math.max(t + 3, this.end + (p.role === HIDER ? -GEM_TIME : GEM_TIME));
      this.toast(`💎 ${p.role === HIDER ? `${GEM_TIME} seconds less to hide!` : `${GEM_TIME} more seconds to seek!`}`, p.id);
      if (p.id === this.me) { gameEvent('coin'); if (++this.got % 3 === 0) this.onGems(this.got); }
      break;
    }
    if (this.phase === 'seek' && t >= this.nextRadar) {
      this.nextRadar = t + RADAR_EVERY;
      this.radar = t + RADAR_TIME;
      this.toast('📡 Radar! Everybody shows up for a moment!');
      // bots look where the nearest hider just was
      const hiders = [...this.players.values()].filter((p) => p.role === HIDER && !(p.id === this.me && perk('hush')));
      for (const [id, b] of this.bots) {
        const s = this.players.get(id)!;
        const h = s.role === SEEKER ? hiders.sort((a, c) => dist(a, s) - dist(c, s))[0] : undefined;
        if (h) { b.path = path(this.village, s.x, s.y, h.x, h.y, 2500) ?? []; b.goal = { x: h.x, y: h.y }; b.think = t + 2; }
      }
    }
  }

  private checkWin() {
    if (this.phase !== 'hide' && this.phase !== 'seek') return;
    const hiders = [...this.players.values()].filter((p) => p.role === HIDER);
    const seekers = [...this.players.values()].filter((p) => p.role === SEEKER);
    if (!hiders.length) this.finish('Seekers win! Everyone was found.');
    else if (!seekers.length) this.finish('Hiders win! The seekers left.');
  }

  private finish(text: string) {
    this.phase = 'end';
    this.end = this.now() + END_TIME;
    this.win = text + this.noisiest();
    this.noiseEnd = 0;
    for (const p of this.players.values()) { p.blk = 0; p.ab = 0; }
    this.gems = []; this.radar = 0; this.herd = [];
    this.decoys = [];
    this.onRoundEnd(text);
  }

  private backToLobby() {
    this.phase = 'lobby';
    this.win = '';
    for (const p of this.players.values()) {
      p.role = LOBBY; p.hp = HIDER_HEARTS; p.blk = 0; p.ab = 0; p.caught = false;
      const sp = this.spawnSpot(this.lobby, 3);
      p.x = sp.x; p.y = sp.y; p.tp++;
    }
  }

  tick(dt: number) {
    const t = this.now();
    if (this.phase === 'lobby') this.strollTick(dt);
    if ((this.phase === 'hide' || this.phase === 'seek' || this.phase === 'end') && t >= this.end) {
      if (this.phase === 'hide') { this.phase = 'seek'; this.end = t + this.set.minutes * 60; this.toast('Ready or not, here they come!'); }
      else if (this.phase === 'seek') {
        const left = [...this.players.values()].filter((p) => p.role === HIDER).map((p) => p.name);
        this.finish(`Hiders win! ${left.join(', ')} ${left.length === 1 ? 'was' : 'were'} never found.`);
      } else this.backToLobby();
    }
    for (const p of this.players.values()) {
      if (p.blk && !this.prop && t >= p.ab) { p.blk = 0; this.toast('Your block time is up!', p.id); }
    }
    // Echo's fakes walk the way you were going
    for (const d of this.decoys) {
      const n = move(this.village, d.x, d.y, Math.cos(d.f) * HIDER_SPEED * dt, Math.sin(d.f) * HIDER_SPEED * dt, RADIUS);
      if (Math.abs(n.x - d.x) + Math.abs(n.y - d.y) < HIDER_SPEED * dt * 0.3) d.f += Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1);
      d.x = n.x; d.y = n.y;
    }
    this.decoys = this.decoys.filter((d) => t < d.until);
    if (this.herd.length) stepHerd(this.village, this.herd, dt);
    if (this.phase === 'seek') this.noiseTick(t);
    if (advanced() && (this.phase === 'hide' || this.phase === 'seek')) this.extras(t);
    for (const [id, b] of this.bots) this.botTick(this.players.get(id)!, b, dt, t);
  }

  // ---------- bots ----------
  private botTick(p: P, b: Bot, dt: number, t: number) {
    const m = this.map;
    if (this.phase === 'lobby' || this.phase === 'end' || p.role === WATCH) {
      if (this.phase === 'lobby' && (!b.goal || b.path.length === 0) && t > b.think) {
        b.think = t + 1 + Math.random() * 3;
        this.botGo(p, b, m.open[Math.floor(Math.random() * m.open.length)]);
      }
      this.botWalk(p, b, HIDER_SPEED * 0.6, dt);
      return;
    }
    const others = [...this.players.values()];
    if (p.role === HIDER) {
      const near = others.filter((s) => s.role === SEEKER && this.phase === 'seek' && canSee(m, p.x, p.y, s.x, s.y, 7)).sort((a, c) => dist(a, p) - dist(c, p))[0];
      if (near && dist(near, p) < 5 && t >= p.cd && !p.blk && p.ch !== MOSS) this.power(p, t);
      if (near && dist(near, p) < 2.2 && p.blk && Math.random() < dt * (this.prop ? 0.25 : 0.8)) { if (this.prop) this.morph(p, t); else this.power(p, t); } // panic and run
      if (near && !p.blk && t > b.think) {
        // run to a spot far from the seeker
        b.think = t + 1.5;
        let best = -1, bs = -1;
        for (let k = 0; k < 25; k++) {
          const i = m.open[Math.floor(Math.random() * m.open.length)], x = i % m.w + 0.5, y = ((i / m.w) | 0) + 0.5;
          const s = Math.hypot(x - near.x, y - near.y) - Math.hypot(x - p.x, y - p.y) * 0.6;
          if (Math.hypot(x - p.x, y - p.y) < 25 && s > bs) { bs = s; best = i; }
        }
        if (best >= 0) this.botGo(p, b, best);
      } else if (!b.goal && t > b.think) {
        b.think = t + 2;
        this.botGo(p, b, this.hideSpot(p));
      }
      if (!near && b.goal && b.path.length === 0 && p.ch === MOSS && !p.blk && t >= p.cd && !this.prop) this.power(p, t);
      if (this.prop && !near && !p.blk && b.path.length === 0 && t >= p.mc + 1) this.morph(p, t);
      const sp = speedOf(p, this.phase, t, this.prop);
      if (sp > 0) this.botWalk(p, b, sp, dt);
      return;
    }
    // seeker
    if (this.phase === 'hide') return;
    let prey: P | null = null, pd = 99;
    for (const h of others) {
      if (h.role !== HIDER) continue;
      if (h.ch === SPOOK && t < h.ab) continue;
      const d = dist(h, p);
      if (h.id === this.me && modOn('sneaky') && d > 2.5) continue;
      if (!canSee(m, p.x, p.y, h.x, h.y, VIEW - 2)) continue;
      // blocks are hard to spot: only notice one sometimes, from close up
      if (h.blk && !(d < 2.5 && (b.notice += dt) > 2.5)) continue;
      if (d < pd) { pd = d; prey = h; }
    }
    if (!prey) b.notice = 0;
    if (this.prop && !prey && t >= p.mc + 3 && Math.random() < dt * (others.some((h) => h.role === HIDER && h.blk && dist(h, p) < STOMP_R - 1) ? 0.7 : 0.1)) {
      this.morph(p, t);
      // a jumping crate is hard to miss
      const j = others.find((h) => h.role === HIDER && h.blk && dist(h, p) < STOMP_R);
      if (j && Math.random() < 0.6) { b.path = path(m, p.x, p.y, j.x, j.y, 2500) ?? []; b.goal = { x: j.x, y: j.y }; b.think = t + 2; b.notice = 1.5; }
    }
    // fakes fool bots too
    for (const dc of this.decoys) { const d = dist(dc, p); if (d < pd && canSee(m, p.x, p.y, dc.x, dc.y, VIEW - 2)) { pd = d; prey = { ...p, x: dc.x, y: dc.y, id: -dc.id }; } }
    if (prey) {
      if (pd < BAT_RANGE - 0.2 && t - p.swing >= BAT_COOLDOWN + 0.25) this.swing(p, p.x, p.y, Math.atan2(prey.y - p.y, prey.x - p.x), t);
      if (t > b.think || b.target !== prey.id) {
        b.think = t + 0.4;
        b.target = prey.id;
        b.path = path(m, p.x, p.y, prey.x, prey.y, 2500) ?? [];
        b.goal = { x: prey.x, y: prey.y };
      }
      if (pd < 1.2) { b.path = []; p.f = Math.atan2(prey.y - p.y, prey.x - p.x); this.botStep(p, prey.x, prey.y, SEEKER_SPEED * 0.6, dt); return; }
    } else if ((!b.goal || b.path.length === 0) && t > b.think) {
      b.think = t + 0.5;
      b.target = -1;
      // Prop Hunt: now and then a hunch takes them somewhere near a hider, or they'd never find anybody
      const hunch = this.prop && Math.random() < 0.4 ? pickOne(others.filter((h) => h.role === HIDER && !(h.id === this.me && modOn('sneaky')))) : undefined;
      if (hunch) for (let k = 0; k < 400; k++) {
        const i = m.open[Math.floor(Math.random() * m.open.length)];
        if (Math.hypot(i % m.w - hunch.x, ((i / m.w) | 0) - hunch.y) < 5) { this.botGo(p, b, i); return; }
      }
      // wander toward somewhere random within 25 tiles
      for (let k = 0; k < 10; k++) {
        const i = m.open[Math.floor(Math.random() * m.open.length)];
        if (Math.hypot(i % m.w - p.x, ((i / m.w) | 0) - p.y) < 25) { this.botGo(p, b, i); break; }
      }
    }
    this.botWalk(p, b, SEEKER_SPEED * 0.85, dt);
  }

  private hideSpot(p: P) {
    const m = this.village;
    const R = rng(p.id * 977 + this.seed);
    for (let k = 0; k < 200; k++) {
      const i = m.open[Math.floor(R() * m.open.length)], x = i % m.w, y = (i / m.w) | 0;
      const d = Math.hypot(x - m.spawn.x, y - m.spawn.y);
      if (d < 12 || d > 38) continue;
      let walls = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (isBlock(tileAt(m, x + dx, y + dy)) || tileAt(m, x + dx, y + dy) === 3 || tileAt(m, x + dx, y + dy) === 4) walls++;
      if (walls >= 2) return i;
    }
    return m.open[Math.floor(R() * m.open.length)];
  }

  private botGo(p: P, b: Bot, i: number) {
    const m = this.map, x = i % m.w + 0.5, y = ((i / m.w) | 0) + 0.5;
    b.path = path(m, p.x, p.y, x, y) ?? [];
    b.goal = b.path.length ? { x, y } : null;
  }

  private botWalk(p: P, b: Bot, speed: number, dt: number) {
    const next = b.path[0];
    if (!next) { if (b.goal && this.phase !== 'seek') b.goal = null; return; }
    if (Math.hypot(next.x - p.x, next.y - p.y) < 0.25) { b.path.shift(); if (!b.path.length) b.goal = this.phase === 'seek' && p.role === HIDER ? b.goal : null; return; }
    this.botStep(p, next.x, next.y, speed, dt);
  }

  private botStep(p: P, x: number, y: number, speed: number, dt: number) {
    if (modOn('sleepy')) speed *= 0.5;
    const a = Math.atan2(y - p.y, x - p.x);
    const d = Math.min(Math.hypot(x - p.x, y - p.y), speed * dt);
    const n = move(this.map, p.x, p.y, Math.cos(a) * d, Math.sin(a) * d, RADIUS, disguised(this.players.values(), p.id));
    p.x = n.x; p.y = n.y; p.f = a;
  }
}

const pickOne = <T>(l: T[]): T | undefined => l[Math.floor(Math.random() * l.length)];
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

function blockedAt(m: GameMap, x: number, y: number) {
  for (let ty = Math.floor(y - RADIUS); ty <= Math.floor(y + RADIUS); ty++) for (let tx = Math.floor(x - RADIUS); tx <= Math.floor(x + RADIUS); tx++) {
    const t = tileAt(m, tx, ty);
    if (t === 2 || t === 3 || t === 4 || t === 5 || isBlock(t)) return true;
  }
  return false;
}

export { BLOCKS };
