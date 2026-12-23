// CTF rules. The host's game runs these (flags, the bat, jail, specials, sky items, bots) and sends everyone
// the result. Each player moves themselves and tells the host where they are; the host decides the rest.
import {
  BLUE, BUSH, RED, clampTo, inRect, makeField, move, path, sideOf, tileAt, type Field, type Team,
} from './map';
import { Speedo, TIPTOE_SPEED, asleep, shake, type Mood } from './living';

import { advanced, gameEvent, modOn, perk, type Card } from '../../hub/mods/state';

/** Advanced mode's power cards, for the host's own player: one every time your team captures a flag. */
export const CARDS: Card[] = [
  { id: 'run', icon: '👟', name: 'Fast shoes', note: 'Run 7% faster.' },
  { id: 'heart', icon: '❤️', name: 'Extra heart', note: 'One more heart.', max: 3 },
  { id: 'reach', icon: '🏏', name: 'Longer bat', note: 'Your bat reaches 20% farther.', max: 4 },
  { id: 'cool', icon: '✨', name: 'Special training', note: 'Your special comes back 15% sooner.', max: 4 },
  { id: 'jail', icon: '🔑', name: 'Hidden key', note: 'Get out of jail 4 seconds sooner.', max: 3 },
  { id: 'item', icon: '🎁', name: 'Long lasting', note: 'Speed from the sky lasts 3 seconds longer.', max: 4 },
];

export type Phase = 'lobby' | 'play' | 'end';

export const BASE_SPEED = 4.4;
export const BAT_RANGE = 1.5;
export const BAT_COOLDOWN = 0.6;
/** Tim: if nobody breaks you out in 15 seconds, you're freed anyway (back at your base). */
export const JAIL_TIME = 15;
export const FLAG_RETURN = 15;
export const SPECIAL_CD = 30; // Tim's page: "special (every 30s)"
export const END_TIME = 8;
export const RADIUS = 0.32;
export const MAX_PLAYERS = 10;
export const CAP_CHOICES = [1, 3, 5];
export const MIN_CHOICES = [3, 5, 8, 10];
export const TEAM_NAMES = ['Red', 'Blue'];
export const TEAM_COLORS = ['#e53935', '#1e88e5'];

export interface Character {
  name: string;
  /** Speed multiplier (Tim: Blocker is 10% slower). */
  speed: number;
  /** Hearts: how many bat hits before jail. */
  hearts: number;
  /** How long the special lasts, in seconds. */
  dur: number;
  special: string;
  /** Tim's stats chart, 1 to 5: speed (offence), defence, special. */
  stats: [number, number, number];
  body: string;
}
export const GHOSTLY = 0, ZIP = 1, BLOCKER = 2;
export const CHARACTERS: Character[] = [
  { name: 'Ghostly', speed: 1, hearts: 2, dur: 6, special: 'Goes 75% invisible for 6 seconds. Really hard to see, and in a bush you can\'t see Ghostly at all.', stats: [3, 2, 5], body: '#eef1ff' },
  { name: 'Zip', speed: 1.2, hearts: 1, dur: 0.25, special: 'Zips forward 7 tiles in a flash. Great for grabbing the flag and getting away.', stats: [5, 1, 3], body: '#ffd23f' },
  { name: 'Blocker', speed: 0.9, hearts: 4, dur: 2, special: 'Blocked! Invincible for 2 seconds: the bat can\'t touch Blocker. (Blocker is 10% slower.)', stats: [2, 5, 4], body: '#8d6e63' },
];
export const STAT_NAMES = ['Speed (offence)', 'Defence', 'Special (every 30s)'];

export const ZIP_DIST = 7;

export type ItemKind = 0 | 1 | 2 | 3 | 4;
/** Advanced mode: lands, fizzes, and goes boom. */
export const BOMB = 4, BOMB_FUSE = 2.2, BOMB_REACH = 2.7;
const GOOD_ITEMS = 4;
export const SPEED_ITEM = 0, SLOW_ITEM = 1, SHIELD_ITEM = 2, HEAL_ITEM = 3;
export const ITEMS = [
  { name: 'Speed', icon: '⚡', color: '#ffd23f', text: 'Super speed for 6 seconds!' },
  { name: 'Slow enemies', icon: '🐌', color: '#7ddc6a', text: 'The other team is slow for 6 seconds!' },
  { name: 'Shield', icon: '🛡️', color: '#4fc3f7', text: 'Your shield blocks the next bat hit.' },
  { name: 'Heal', icon: '❤️', color: '#ff6b9d', text: 'All your hearts are back.' },
  { name: 'Bomb', icon: '💣', color: '#ff5a3a', text: 'Run!' },
];
export const ITEM_FALL = 1.6;
export const ITEM_EVERY = 9;
export const MAX_ITEMS = 4;

export interface P {
  id: number; name: string; team: Team; ch: number; bot: boolean;
  x: number; y: number; f: number; hp: number;
  /** Special on until this host time. */ ab: number;
  /** Special ready again at this host time. */ cd: number;
  /** Host time of the last bat swing. */ swing: number;
  /** Can't be hit again until this host time. */ hurt: number;
  /** In jail until this host time (0 = free). */ jail: number;
  /** Speed item until this host time. */ fast: number;
  shield: boolean;
  /** Bumped when the host moves you (round start, jail, Zip), so your game jumps there. */ tp: number;
}
export interface Flag extends Mood { x: number; y: number; carrier: number; home: boolean; dropped: number; }
export interface Item { id: number; k: ItemKind; x: number; y: number; land: number; }
export interface Settings { caps: number; minutes: number; }

/** What players send the host. */
export type ToHost =
  | { t: 'me'; x: number; y: number; f: number; n?: number }
  | { t: 'swing'; x: number; y: number; f: number }
  | { t: 'power'; f: number }
  | { t: 'pick'; ch: number }
  | { t: 'team'; team: Team }
  | { t: 'hello'; name: string; ch: number };
export interface Fx { k: 'hit' | 'jail' | 'swing' | 'power' | 'toast' | 'grab' | 'score' | 'item' | 'free' | 'block' | 'stat' | 'scream'; x?: number; y?: number; text?: string; to?: number; id?: number; team?: number }
/** What the host sends everyone. */
export type ToFriend =
  | { t: 'you'; id: number }
  | { t: 'roster'; list: { id: number; name: string; team: Team; ch: number; bot: boolean }[] }
  | { t: 's'; time: number; ph: Phase; end: number; seed: number; set: Settings; win: string; score: number[]; slow: number[]; p: number[][]; fl: number[][]; it: number[][] }
  | { t: 'fx'; list: Fx[] };

const r2 = (n: number) => Math.round(n * 100) / 100;
export const packP = (p: P) => [p.id, r2(p.x), r2(p.y), r2(p.f), p.hp, r2(p.ab), r2(p.cd), r2(p.swing), r2(p.hurt), r2(p.jail), r2(p.fast), p.shield ? 1 : 0, p.tp];
export function unpackP(a: number[], into: Partial<P>) {
  [into.id, into.x, into.y, into.f, into.hp, into.ab, into.cd, into.swing, into.hurt, into.jail, into.fast] = a;
  into.shield = a[11] === 1;
  into.tp = a[12];
  return into;
}
export const packFlag = (f: Flag) => [r2(f.x), r2(f.y), f.carrier, f.home ? 1 : 0, r2(f.dropped), r2(f.wake), f.loud ? 1 : 0, f.screamed ? 1 : 0];
export const unpackFlag = (a: number[]): Flag => ({ x: a[0], y: a[1], carrier: a[2], home: a[3] === 1, dropped: a[4], wake: a[5] ?? 0, loud: a[6] === 1, screamed: a[7] === 1 });
export const packItem = (i: Item) => [i.id, i.k, r2(i.x), r2(i.y), r2(i.land)];
export const unpackItem = (a: number[]): Item => ({ id: a[0], k: a[1] as ItemKind, x: a[2], y: a[3], land: a[4] });

export const angDiff = (a: number, b: number) => Math.abs(((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

const CATCH_UP = 1.1;
/** Everything the speed depends on, so every player's own game moves them the same way the host would. */
export interface SpeedInfo { ch: number; team: Team; fast: number; carrying: boolean; /** Their team has fewer points. */ behind: boolean }
export function speedOf(p: SpeedInfo, slow: number[], time: number) {
  let s = BASE_SPEED * CHARACTERS[p.ch].speed;
  if (time < p.fast) s *= 1.5;
  if (time < slow[p.team]) s *= 0.6;
  if (p.carrying) s *= 0.92;
  if (p.behind) s *= CATCH_UP; // so a team that's ahead can't just stay home and guard
  return s;
}

/** Hidden from the other team: in a bush, or Ghostly's special. `seenFrom` is how close they can be spotted from. */
export function hiddenness(m: Field, p: P, time: number) {
  const bush = tileAt(m, p.x, p.y) === BUSH;
  const ghost = p.ch === GHOSTLY && time < p.ab;
  if (bush && ghost) return { alpha: 0, seenFrom: 0.9 };
  if (bush) return { alpha: 0, seenFrom: 1.6 };
  if (ghost) return { alpha: 0.25, seenFrom: 2.2 };
  return { alpha: 1, seenFrom: 99 };
}

interface Bot { job: 'attack' | 'defend'; path: { x: number; y: number }[]; goalKey: string; think: number; wander: number; guard: { x: number; y: number } | null; tiptoe: boolean; }

const BOT_NAMES = ['Bonky', 'Pickle', 'Waffles', 'Noodle', 'Biscuit', 'Sprout', 'Turnip', 'Jellybean', 'Muffin', 'Pebble', 'Sock', 'Toast'];

export class Host {
  players = new Map<number, P>();
  phase: Phase = 'lobby';
  end = 0;
  seed = 1;
  win = '';
  score = [0, 0];
  slow = [0, 0];
  set: Settings = { caps: 3, minutes: 5 };
  field: Field = makeField(1);
  flags: Flag[] = [];
  items: Item[] = [];
  private bots = new Map<number, Bot>();
  private nextId = 1;
  private nextItem = 1;
  private nextDrop = 0;
  private meSeq = new Map<number, number>();
  private regen = new Map<number, number>();
  private speedo = new Speedo();
  private fx: Fx[] = [];
  private t0 = performance.now();
  rosterDirty = true;
  /** The host's own player: mods and power cards are for them. */
  me = -1;
  onCapture: (team: Team) => void = () => {};
  private nextBomb = 0;
  private captain = -1;
  onRoundEnd: (winner: number) => void = () => {};

  constructor() { this.resetFlags(); }

  now() { return (performance.now() - this.t0) / 1000; }

  private resetFlags() {
    this.flags = [RED, BLUE].map((t) => ({ x: this.field.base[t].x, y: this.field.base[t].y, carrier: -1, home: true, dropped: 0, ...asleep() }));
  }

  private teamSize(t: Team) { return [...this.players.values()].filter((p) => p.team === t).length; }

  add(name: string, bot = false): P {
    const id = this.nextId++;
    const team: Team = this.teamSize(RED) <= this.teamSize(BLUE) ? RED : BLUE;
    const sp = this.spawnSpot(team);
    const ch = bot ? Math.floor(Math.random() * CHARACTERS.length) : GHOSTLY;
    const p: P = {
      id, name: name.slice(0, 14) || 'Player', team, ch, bot, x: sp.x, y: sp.y, f: team === RED ? 0 : Math.PI,
      hp: CHARACTERS[ch].hearts, ab: 0, cd: 0, swing: -9, hurt: 0, jail: 0, fast: 0, shield: false, tp: 1,
    };
    this.players.set(id, p);
    if (bot) this.bots.set(id, { job: this.teamBots(team) % 2 === 0 ? 'attack' : 'defend', path: [], goalKey: '', think: 0, wander: 0, guard: null, tiptoe: false });
    this.rosterDirty = true;
    return p;
  }

  private teamBots(t: Team) { return [...this.players.values()].filter((p) => p.bot && p.team === t).length; }

  addBot() {
    const used = new Set([...this.players.values()].map((p) => p.name));
    const name = BOT_NAMES.find((n) => !used.has(n + ' (bot)')) ?? 'Bot';
    return this.add(name + ' (bot)', true);
  }

  removeBot() {
    const bots = [...this.players.values()].filter((p) => p.bot);
    const b = bots[bots.length - 1];
    if (b) this.remove(b.id);
  }

  remove(id: number) {
    this.dropFlag(id);
    this.players.delete(id);
    this.bots.delete(id);
    this.rosterDirty = true;
  }

  roster() {
    return [...this.players.values()].map((p) => ({ id: p.id, name: p.name, team: p.team, ch: p.ch, bot: p.bot }));
  }

  snapshot(): ToFriend {
    return {
      t: 's', time: r2(this.now()), ph: this.phase, end: r2(this.end), seed: this.seed, set: this.set, win: this.win,
      score: this.score, slow: this.slow.map(r2), p: [...this.players.values()].map(packP), fl: this.flags.map(packFlag), it: this.items.map(packItem),
    };
  }

  takeFx() { return this.fx.splice(0); }
  toast(text: string, to?: number) { this.fx.push({ k: 'toast', text, to }); }
  /** A profile stat for one player (each player's own game records it). */
  private stat(id: number, label: string) { this.fx.push({ k: 'stat', text: label, to: id }); }
  private teamToast(text: string, team: Team) { for (const p of this.players.values()) if (p.team === team && !p.bot) this.toast(text, p.id); }

  private spawnSpot(team: Team) {
    const s = this.field.spawn[team];
    for (let i = 0; i < 40; i++) {
      const x = s.x + (Math.random() * 2 - 1) * 1.6, y = s.y + (Math.random() * 2 - 1) * 1.6;
      const n = move(this.field, x, y, 0.01, 0.01, RADIUS);
      if (Math.abs(n.x - x - 0.01) < 1e-6 && Math.abs(n.y - y - 0.01) < 1e-6) return { x, y };
    }
    return { ...s };
  }

  private heartsOf(p: P) { return CHARACTERS[p.ch].hearts + (p.id === this.me ? perk('heart') : 0) + (p.id === this.captain ? 1 : 0); }

  carrying(id: number) { return this.flags.some((f) => f.carrier === id); }

  handle(id: number, msg: ToHost) {
    const p = this.players.get(id);
    if (!p) return;
    const t = this.now();
    switch (msg.t) {
      case 'hello':
        p.name = String(msg.name || 'Player').slice(0, 14);
        if (msg.ch >= 0 && msg.ch < CHARACTERS.length) { p.ch = msg.ch; p.hp = CHARACTERS[p.ch].hearts; }
        this.rosterDirty = true;
        break;
      case 'me': {
        if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y)) return;
        if (typeof msg.n === 'number') {
          if (msg.n <= (this.meSeq.get(id) ?? 0)) return;
          this.meSeq.set(id, msg.n);
        }
        let { x, y } = msg;
        if (p.jail) ({ x, y } = clampTo(this.field.jail[1 - p.team], x, y, RADIUS));
        p.x = x; p.y = y; p.f = msg.f;
        break;
      }
      case 'pick':
        if (this.phase !== 'play' && msg.ch >= 0 && msg.ch < CHARACTERS.length) {
          p.ch = msg.ch; p.hp = CHARACTERS[p.ch].hearts;
          this.rosterDirty = true;
        }
        break;
      case 'team':
        if (this.phase !== 'play' && (msg.team === RED || msg.team === BLUE) && p.team !== msg.team) {
          p.team = msg.team;
          const sp = this.spawnSpot(p.team);
          p.x = sp.x; p.y = sp.y; p.tp++;
          this.rosterDirty = true;
        }
        break;
      case 'swing': this.swing(p, msg.x, msg.y, msg.f, t); break;
      case 'power': this.power(p, msg.f, t); break;
    }
  }

  private swing(p: P, x: number, y: number, f: number, t: number) {
    if (this.phase !== 'play' || p.jail || t - p.swing < BAT_COOLDOWN - 0.05) return;
    const mine = p.id === this.me, reach = BAT_RANGE * (mine ? (modOn('reach') ? 2 : 1) * (1 + 0.2 * perk('reach')) : 1);
    p.swing = t; p.f = f;
    this.fx.push({ k: 'swing', x, y, id: p.id });
    for (const e of this.players.values()) {
      if (e.team === p.team || e.jail || t < e.hurt) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d > reach + 0.3) continue;
      if (e.id === this.me && modOn('god')) { this.fx.push({ k: 'block', x: e.x, y: e.y, id: e.id }); continue; }
      if (d > 0.6 && angDiff(Math.atan2(e.y - y, e.x - x), f) > 1.1) continue;
      // Tim's page: "a bat to get people in jail if they're on your side"
      if (sideOf(e.x) !== p.team) continue;
      if (e.ch === BLOCKER && t < e.ab) {
        this.fx.push({ k: 'block', x: e.x, y: e.y, id: e.id });
        this.toast(`${e.name} is Blocked! Can't hit them right now.`, p.id);
        continue;
      }
      if (e.shield) {
        e.shield = false; e.hurt = t + 0.8;
        this.fx.push({ k: 'block', x: e.x, y: e.y, id: e.id });
        this.toast('Your shield blocked a hit!', e.id);
        continue;
      }
      e.hp -= mine && modOn('mega') ? 9 : 1;
      e.hurt = t + 0.8;
      this.fx.push({ k: 'hit', x: e.x, y: e.y, id: e.id });
      if (e.hp <= 0) this.sendToJail(e, p, t);
      else {
        this.toast(`Bonk! ${e.name} has ${e.hp} heart${e.hp === 1 ? '' : 's'} left.`, p.id);
        this.toast(`Ouch! ${p.name} hit you. Get back to your side!`, e.id);
      }
    }
  }

  private sendToJail(e: P, by: P, t: number) {
    this.dropFlag(e.id);
    const j = this.field.jail[by.team];
    e.jail = t + (e.id === this.me ? (modOn('nojail') ? 1 : JAIL_TIME - 4 * perk('jail')) : JAIL_TIME);
    if (by.id === this.me) gameEvent('ko');
    e.ab = 0;
    e.x = j.x + 1 + Math.random() * (j.w - 2); e.y = j.y + 1 + Math.random() * (j.h - 2); e.tp++;
    this.fx.push({ k: 'jail', id: e.id, x: e.x, y: e.y });
    this.toast(`${by.name} sent ${e.name} to jail!`);
    this.toast(`Jail! A teammate can free you by running into the jail, or wait ${JAIL_TIME} seconds.`, e.id);
    this.stat(by.id, 'Enemies jailed');
    this.stat(e.id, 'Times jailed');
  }

  private dropFlag(id: number) {
    for (const f of this.flags) if (f.carrier === id) {
      const p = this.players.get(id);
      f.carrier = -1; f.home = false; f.dropped = this.now(); Object.assign(f, asleep());
      if (p) { f.x = p.x; f.y = p.y; }
    }
  }

  private power(p: P, f: number, t: number) {
    if (this.phase !== 'play' || p.jail || t < p.cd) return;
    const c = CHARACTERS[p.ch];
    if (p.ch === ZIP) {
      // Tim's page: "Zip zips forward"
      const n = move(this.field, p.x, p.y, Math.cos(f) * ZIP_DIST, Math.sin(f) * ZIP_DIST, RADIUS);
      p.x = n.x; p.y = n.y; p.f = f; p.tp++;
    }
    p.ab = t + c.dur;
    p.cd = t + (p.id === this.me ? (modOn('power') ? 3 : SPECIAL_CD * Math.pow(0.85, perk('cool'))) : SPECIAL_CD);
    this.fx.push({ k: 'power', x: p.x, y: p.y, id: p.id });
  }

  setCaps(n: number) { this.set.caps = n; }
  setMinutes(n: number) { this.set.minutes = n; }

  canStart() { return this.phase !== 'play' && this.teamSize(RED) > 0 && this.teamSize(BLUE) > 0; }

  start() {
    if (!this.canStart()) return;
    const t = this.now();
    this.seed = (Math.random() * 2 ** 31) | 0;
    this.field = makeField(this.seed);
    this.resetFlags();
    this.items = [];
    this.score = [0, 0];
    this.slow = [0, 0];
    this.nextDrop = t + 5;
    this.nextBomb = t + 20;
    const mate = this.players.get(this.me)?.team ?? RED;
    this.captain = advanced() ? [...this.players.values()].find((p) => p.bot && p.team !== mate)?.id ?? -1 : -1;
    for (const p of this.players.values()) {
      const sp = this.spawnSpot(p.team);
      Object.assign(p, { x: sp.x, y: sp.y, f: p.team === RED ? 0 : Math.PI, hp: this.heartsOf(p), ab: 0, cd: t + 5, swing: -9, hurt: 0, jail: 0, fast: 0, shield: false });
      p.tp++;
    }
    // bots: half attack, half defend on each team
    for (const team of [RED, BLUE] as Team[]) {
      let i = 0;
      for (const [id, b] of this.bots) if (this.players.get(id)?.team === team) Object.assign(b, { job: i++ % 2 === 0 ? 'attack' : 'defend', path: [], goalKey: '', think: 0 });
    }
    this.phase = 'play';
    this.end = t + this.set.minutes * 60;
    this.win = '';
    this.toast(`Capture the flag! First to ${this.set.caps} wins.`);
    const cap = this.players.get(this.captain);
    if (cap) this.toast(`👑 ${cap.name} is their captain: faster, with one more heart!`);
  }

  private finish(winner: number) {
    this.phase = 'end';
    this.end = this.now() + END_TIME;
    this.win = winner < 0 ? `It's a tie! ${this.score[0]} to ${this.score[1]}.` : `${TEAM_NAMES[winner]} wins! ${this.score[winner]} to ${this.score[1 - winner]}.`;
    for (const f of this.flags) f.carrier = -1;
    this.onRoundEnd(winner);
  }

  private backToLobby() {
    this.phase = 'lobby';
    this.win = '';
    this.items = [];
    this.resetFlags();
    for (const p of this.players.values()) {
      const sp = this.spawnSpot(p.team);
      Object.assign(p, { x: sp.x, y: sp.y, hp: CHARACTERS[p.ch].hearts, jail: 0, ab: 0, fast: 0, shield: false });
      p.tp++;
    }
  }

  tick(dt: number) {
    const t = this.now();
    if (this.phase === 'end' && t >= this.end) this.backToLobby();
    if (this.phase === 'play') {
      if (t >= this.end) {
        this.finish(this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? RED : BLUE);
      } else this.rules(t, dt);
    }
    for (const [id, b] of this.bots) { const p = this.players.get(id); if (p) this.botTick(p, b, dt, t); }
  }

  /** Out of jail (broken out or time's up): Tim says you go back to your base. */
  private release(p: P, t: number) {
    const sp = this.spawnSpot(p.team);
    p.jail = 0; p.hp = this.heartsOf(p); p.hurt = t + 2;
    p.x = sp.x; p.y = sp.y; p.f = p.team === RED ? 0 : Math.PI; p.tp++;
  }

  private rules(t: number, dt: number) {
    const m = this.field;
    for (const p of this.players.values()) {
      if (p.jail && t >= p.jail) {
        this.release(p, t);
        this.toast('Your jail time is up. Back to your base!', p.id);
      }
      if (p.jail) continue;
      // hearts come back slowly on your own side
      if (sideOf(p.x) === p.team && p.hp < this.heartsOf(p)) {
        const r = (this.regen.get(p.id) ?? 0) + dt;
        if (r >= 5) { p.hp++; this.regen.set(p.id, 0); } else this.regen.set(p.id, r);
      }
      // break your teammates out of jail
      const j = m.jail[1 - p.team];
      if (inRect(j, p.x, p.y, 0.2)) {
        const freed = [...this.players.values()].filter((o) => o.team === p.team && o.jail);
        if (freed.length) {
          for (const o of freed) { this.release(o, t); this.toast(`${p.name} broke you out! Back to your base.`, o.id); }
          this.fx.push({ k: 'free', x: p.x, y: p.y, team: p.team });
          this.toast(`${p.name} broke ${freed.length === 1 ? freed[0].name : freed.length + ' teammates'} out of jail!`);
          this.stat(p.id, 'Jailbreaks');
        }
      }
      // flags
      for (const [ti, f] of this.flags.entries()) {
        if (f.carrier !== -1) continue;
        if (dist(f, p) > 0.85) continue;
        if (ti === p.team) {
          if (!f.home) {
            f.home = true; f.x = m.base[ti].x; f.y = m.base[ti].y;
            this.toast(`${p.name} brought the ${TEAM_NAMES[ti]} flag home.`);
          }
        } else if (!this.carrying(p.id)) {
          f.carrier = p.id; f.home = false;
          Object.assign(f, asleep());
          this.speedo.forget(p.id);
          this.fx.push({ k: 'grab', x: f.x, y: f.y, id: p.id, team: ti });
          // the flag is asleep: only the thieves know it's gone, until it screams
          this.teamToast(`${p.name} has the ${TEAM_NAMES[ti]} flag! Shh…`, p.team);
        }
      }
      const carried = this.flags.findIndex((f) => f.carrier === p.id);
      if (carried >= 0) {
        const f = this.flags[carried];
        f.x = p.x; f.y = p.y;
        if (shake(f, this.speedo.read(p.id, p.x, p.y, t), dt)) {
          this.fx.push({ k: 'scream', x: p.x, y: p.y, id: p.id, team: carried });
          this.teamToast(`The ${TEAM_NAMES[carried]} flag is screaming! ${p.name} has it!`, carried as Team);
          this.toast('You woke the flag up! Tiptoe to calm it down.', p.id);
        }
        if (dist(p, m.base[p.team]) < 1.3) {
          this.score[p.team]++;
          const sneaky = !f.screamed;
          f.carrier = -1; f.home = true; f.x = m.base[carried].x; f.y = m.base[carried].y;
          Object.assign(f, asleep());
          this.fx.push({ k: 'score', x: p.x, y: p.y, id: p.id, team: p.team });
          this.toast(`${p.name} ${sneaky ? 'tiptoed home with the flag and it never woke up' : 'captured the flag'}! ${TEAM_NAMES[p.team]} scores!`);
          if (sneaky) this.stat(p.id, 'Sneaky captures');
          this.stat(p.id, 'Flags captured');
          this.onCapture(p.team);
          if (this.score[p.team] >= this.set.caps) { this.finish(p.team); return; }
          if (this.score[p.team] > this.score[1 - p.team]) this.teamToast('You\'re behind, so your team runs faster until you catch up!', (1 - p.team) as Team);
        }
      }
      // items from the sky
      for (const it of [...this.items]) {
        if (it.k === BOMB || t < it.land || dist(it, p) > 0.8) continue;
        this.items = this.items.filter((o) => o !== it);
        this.fx.push({ k: 'item', x: it.x, y: it.y, id: p.id, team: it.k });
        if (it.k === SPEED_ITEM) p.fast = t + 6 + (p.id === this.me ? 3 * perk('item') : 0);
        else if (it.k === SLOW_ITEM) { this.slow[1 - p.team] = t + 6; this.teamToast(`🐌 ${p.name} slowed you down!`, (1 - p.team) as Team); }
        else if (it.k === SHIELD_ITEM) p.shield = true;
        else p.hp = this.heartsOf(p);
        this.toast(`${ITEMS[it.k].icon} ${ITEMS[it.k].text}`, p.id);
      }
    }
    for (const [ti, f] of this.flags.entries()) {
      if (f.carrier === -1 && !f.home && t - f.dropped > FLAG_RETURN) {
        f.home = true; f.x = m.base[ti].x; f.y = m.base[ti].y;
        this.toast(`The ${TEAM_NAMES[ti]} flag went back home.`);
      }
    }
    if (advanced()) this.bombs(t);
    // Tim's page: "items should drop from the sky"
    if (t >= this.nextDrop) {
      const storm = modOn('storm');
      this.nextDrop = t + (storm ? 1.5 : ITEM_EVERY);
      if (this.items.length < (storm ? 16 : MAX_ITEMS)) {
        for (let k = 0; k < 30; k++) {
          const i = m.open[Math.floor(Math.random() * m.open.length)];
          const x = (i % m.w) + 0.5, y = ((i / m.w) | 0) + 0.5;
          if (m.base.some((b) => Math.hypot(b.x - x, b.y - y) < 4) || m.jail.some((j) => inRect(j, x, y, 1))) continue;
          this.items.push({ id: this.nextItem++, k: Math.floor(Math.random() * GOOD_ITEMS) as ItemKind, x, y, land: t + ITEM_FALL });
          break;
        }
      }
    }
  }

  /** Advanced mode: bombs fall near somebody, fizz, and bonk everyone close by. Whoever holds a flag drops it. */
  private bombs(t: number) {
    if (t >= this.nextBomb) {
      this.nextBomb = t + 9 + Math.random() * 6;
      const free = [...this.players.values()].filter((p) => !p.jail);
      const carriers = free.filter((p) => this.carrying(p.id));
      const from = carriers.length && Math.random() < 0.6 ? carriers : free;
      const at = from[Math.floor(Math.random() * from.length)];
      if (at) this.items.push({ id: this.nextItem++, k: BOMB, x: at.x + Math.cos(at.f) * 2, y: at.y + Math.sin(at.f) * 2, land: t + ITEM_FALL });
    }
    for (const b of this.items.filter((i) => i.k === BOMB && t >= i.land + BOMB_FUSE)) {
      this.items = this.items.filter((i) => i !== b);
      this.fx.push({ k: 'score', x: b.x, y: b.y });
      for (const p of this.players.values()) {
        if (p.jail || dist(p, b) > BOMB_REACH || t < p.hurt || (p.id === this.me && modOn('god'))) continue;
        this.dropFlag(p.id);
        p.hp = Math.max(1, p.hp - 1); p.hurt = t + 1.5;
        this.fx.push({ k: 'hit', x: p.x, y: p.y, id: p.id });
        this.toast('💣 BOOM! Watch out for the bombs!', p.id);
      }
    }
  }

  // ---------- bots ----------
  private visibleTo(p: P, o: P, t: number) {
    if (this.flags.some((f) => f.carrier === o.id && f.loud)) return true;
    return dist(p, o) < hiddenness(this.field, o, t).seenFrom;
  }

  /** Does this bot's team know where the thief with their flag is? Only if it's screaming or somebody can see them. */
  private spotted(team: Team, thief: P, t: number) {
    if (this.flags[team].loud) return true;
    return [...this.players.values()].some((o) => o.team === team && !o.jail && dist(o, thief) < Math.min(9, hiddenness(this.field, thief, t).seenFrom));
  }

  private botTick(p: P, b: Bot, dt: number, t: number) {
    const m = this.field;
    // with the flag: run until it stirs, tiptoe until it settles. If someone's right behind, just run!
    const held = this.flags.find((f) => f.carrier === p.id);
    if (!held) b.tiptoe = false;
    else if ([...this.players.values()].some((o) => o.team !== p.team && !o.jail && dist(o, p) < 5)) b.tiptoe = false;
    else if (held.wake > 0.75 && (held.loud || p.id % 2 === 0)) b.tiptoe = true; // half the bots are careful, half only notice once it screams
    else if (held.wake < 0.2) b.tiptoe = false;
    const run = speedOf({ ch: p.ch, team: p.team, fast: p.fast, carrying: !!held, behind: this.score[p.team] < this.score[1 - p.team] }, this.slow, t) * (modOn('sleepy') ? 0.5 : 1) * (p.id === this.captain ? 1.1 : 1);
    const sp = b.tiptoe ? Math.min(run, TIPTOE_SPEED) : run;
    if (this.phase !== 'play') {
      if (t > b.wander) { b.wander = t + 2 + Math.random() * 3; this.botGoTo(p, b, this.randomOpen(p.team)); }
      this.botWalk(p, b, sp * 0.5, dt);
      return;
    }
    if (p.jail) {
      if (t > b.wander) { b.wander = t + 1.5; const j = m.jail[1 - p.team]; b.path = [{ x: j.x + 0.5 + Math.random() * (j.w - 1), y: j.y + 0.5 + Math.random() * (j.h - 1) }]; }
      this.botWalk(p, b, sp * 0.4, dt);
      const c = clampTo(m.jail[1 - p.team], p.x, p.y, RADIUS); p.x = c.x; p.y = c.y;
      return;
    }
    const enemies = [...this.players.values()].filter((o) => o.team !== p.team && !o.jail);
    const mine = this.flags[p.team], theirs = this.flags[1 - p.team];
    // swing at any enemy in reach on our side
    const near = enemies.filter((o) => sideOf(o.x) === p.team && this.visibleTo(p, o, t)).sort((a, c) => dist(a, p) - dist(c, p))[0];
    if (near && dist(near, p) < BAT_RANGE - 0.15 && t - p.swing > BAT_COOLDOWN + 0.2 + Math.random() * 0.3) this.swing(p, p.x, p.y, Math.atan2(near.y - p.y, near.x - p.x), t);

    let goal: { x: number; y: number } | null = null;
    let key = '';
    const carrying = theirs.carrier === p.id;
    const jailed = [...this.players.values()].filter((o) => o.team === p.team && o.jail);
    const item = carrying ? null : this.items.find((it) => it.k !== BOMB && t >= it.land && dist(it, p) < 4);
    // Tim: bots try really hard to break teammates out. Everyone goes except whoever has the flag
    // (and defenders chasing someone who has our flag).
    const rescue = jailed.length > 0 && !carrying && (b.job === 'attack' || mine.carrier === -1 || !mine.loud);
    if (carrying) { goal = m.base[p.team]; key = 'home'; }
    else if (rescue) {
      const j = m.jail[1 - p.team];
      goal = { x: j.x + j.w / 2, y: j.y + j.h / 2 }; key = 'free';
    } else if (item) { goal = item; key = 'item' + item.id; }
    else if (mine.carrier !== -1 && this.spotted(p.team, this.players.get(mine.carrier)!, t)) {
      // someone has our flag: chase them (only hittable on our side, so wait for them there)
      const c = this.players.get(mine.carrier);
      if (c) { goal = c; key = 'chase' + c.id; }
    } else if (mine.carrier === -1 && !mine.home && (b.job === 'defend' || dist(p, mine) < 10)) { goal = mine; key = 'return'; }
    else if (b.job === 'attack') {
      if (theirs.carrier === -1) { goal = theirs; key = 'flag'; }
      else { const c = this.players.get(theirs.carrier); if (c) { goal = { x: c.x, y: c.y + 1 }; key = 'escort'; } }
    } else {
      // defend: chase intruders we can see, else guard the flag
      const intruder = enemies.filter((o) => sideOf(o.x) === p.team && this.visibleTo(p, o, t) && dist(o, m.base[p.team]) < 18).sort((a, c) => dist(a, p) - dist(c, p))[0];
      if (intruder) { goal = intruder; key = 'int' + intruder.id; }
      else {
        if (t > b.wander) { b.wander = t + 2.5; const a = Math.random() * Math.PI * 2; b.goalKey = ''; b.guard = { x: m.base[p.team].x + Math.cos(a) * 3.5 + (p.team === RED ? 2 : -2), y: m.base[p.team].y + Math.sin(a) * 4 }; }
        goal = b.guard ?? m.base[p.team]; key = 'guard';
      }
    }
    // use the special to get away (or Blocker to stay safe) when an enemy is close and we're on their side
    const threat = enemies.find((o) => sideOf(p.x) === o.team && dist(o, p) < 2.6);
    // on a rescue, use the special to get there faster or safer as soon as we're on their side
    const rushing = key === 'free' && sideOf(p.x) !== p.team;
    if ((threat || rushing) && t >= p.cd && Math.random() < dt * 4) {
      const f = goal ? Math.atan2(goal.y - p.y, goal.x - p.x) : p.f;
      this.power(p, f, t);
    }
    if (goal) {
      if (key !== b.goalKey || t > b.think) {
        b.think = t + 0.4;
        b.goalKey = key;
        this.botGoTo(p, b, goal);
      }
      if (dist(goal, p) < 1.1 && key !== 'home') { b.path = []; this.botStep(p, goal.x, goal.y, sp, dt); return; }
    }
    this.botWalk(p, b, sp * 0.92, dt);
  }

  private randomOpen(team: Team) {
    const m = this.field;
    for (let k = 0; k < 20; k++) {
      const i = m.open[Math.floor(Math.random() * m.open.length)];
      const x = (i % m.w) + 0.5;
      if (sideOf(x) === team) return { x, y: ((i / m.w) | 0) + 0.5 };
    }
    return m.spawn[team];
  }

  private botGoTo(p: P, b: Bot, g: { x: number; y: number }) {
    b.path = path(this.field, p.x, p.y, g.x, g.y) ?? [];
    if (b.path.length) b.path[b.path.length - 1] = { x: g.x, y: g.y };
  }

  private botWalk(p: P, b: Bot, speed: number, dt: number) {
    const next = b.path[0];
    if (!next) return;
    if (Math.hypot(next.x - p.x, next.y - p.y) < 0.25) { b.path.shift(); return; }
    this.botStep(p, next.x, next.y, speed, dt);
  }

  private botStep(p: P, x: number, y: number, speed: number, dt: number) {
    const a = Math.atan2(y - p.y, x - p.x);
    const d = Math.min(Math.hypot(x - p.x, y - p.y), speed * dt);
    const n = move(this.field, p.x, p.y, Math.cos(a) * d, Math.sin(a) * d, RADIUS);
    p.x = n.x; p.y = n.y; p.f = a;
  }
}
