// The Endless Library's rules. No DOM here: the host's game is the real one and friends get snapshots, the same
// way Zombie Invasion and Battle work. Everyone is in the same place at once: stepping on a glowing pad starts a
// countdown, and the whole party jumps into that book together.
import { cleanCharacter, type Character } from '../../hub/character';
import {
  ALL_CHAPTERS, AREAS, BLANKS, BOOKS, BOSS_MINIONS, BOSS_MOVES, BURST, CH, ENEMIES, FLOWERS, FOLK, GROW_MS, HP_LEVELS, MAX_PLAYERS, PARTY, SUDDEN,
  PLOTS, RESPAWN, SPLASHES, SWORDS, TWISTS, checkpoint, hpCost, hpScale, maxHp, plotPos,
  type AreaId, type BookId, type BossMove, type Fear, type PadKind, type Rain, type SteedKind, type Twist,
} from './data';
import { collide, heightAt, isBook, propsOf } from './world';
import { Magic } from './magic';
import { Pages } from './pages';
import { ADJS, ALL_VOCAB, BOSS_MARK, ELITE_WORDS, FOLK_WORD, START_VOCAB, vocabFor, type Card, type Quest } from './words';

export { MAX_PLAYERS };

export type Phase =
  | 'words' | 'explore' | 'boss' | 'cleared'
  | 'vote' | 'pages' | 'race' | 'results'
  | 'read' | 'end' | 'cards';

export interface Save { ink: number; sword: number; splash: number; hpLv: number; steed: boolean; vocab: number; adj: number; noun: number; mark: number }
/** page: the last page of the Unwritten Book this world finished. */
export interface WorldSave { chapters: number; folk: string[]; plots: [number, number][]; page: number }
export type StoryKey = BookId | 'margin' | 'ending';

export interface State {
  area: AreaId; phase: Phase; endAt: number; chapters: number;
  travel: { to: AreaId; kind: PadKind; label: string; at: number } | null;
  cocoons: number[]; boss: number; bossName: string;
  /** story words: the chosen option per blank (-1 not yet), which blank is being voted on, and its options */
  words: number[]; wordI: number; wordOpts: number[];
  steed: SteedKind; rain: Rain | ''; fear: Fear | '';
  /** "Then, all of a sudden, ___!" votes that pop up while you play (options are SUDDEN indexes) */
  sudden: number[]; sVotes: number[];
  /** the story so far, line by line, read back when the book is saved */
  story: string[];
  party: boolean; game: '' | 'pages' | 'race'; twist: Twist | ''; twistOpts: Twist[]; votes: number[];
  scores: [number, number][]; plots: [number, number][]; folk: string[]; readers: number; readNeed: number;
  /** the Unwritten Book: which page (0: not in it), what to do, the monsters' word, the pages to pick from, the best page */
  un: number; quest: Quest | ''; trouble: number; cards: Card[]; best: number;
  /** letters being collected, like "N_P" */
  letters: string;
}

export type ToHost =
  | { t: 'hi'; name: string; look: Character; save: Save }
  | { t: 'p'; x: number; y: number; z: number; yaw: number; held: number; riding: boolean }
  | { t: 'atk'; dx: number; dy: number; dz: number }
  | { t: 'burst' }
  | { t: 'spell'; dx: number; dz: number }
  | { t: 'write'; adj: number; noun: number; mark: number }
  | { t: 'buy'; what: 'sword' | 'splash' | 'hp' }
  | { t: 'plot'; i: number }
  | { t: 'vote'; i: number }
  | { t: 'read'; on: boolean }
  | { t: 'sudden'; i: number }
  | { t: 'skip' };

export type FxKind = 'hit' | 'ko' | 'boom' | 'free' | 'burst' | 'heal' | 'hurt' | 'pick' | 'shoot' | 'splash' | 'bossdown' | 'swipe' | 'grow' | 'cp' | 'spell' | 'word' | 'letter' | 'fixed' | 'zap';
export type ToFriend =
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'roster'; ps: [number, string, Character][] }
  | { t: 'state'; s: State }
  | { t: 's'; time: number; ps: number[]; es: number[]; pr: number[]; pk: number[]; ws: number[]; th: number[] }
  | { t: 'learn'; bit: number }
  | { t: 'page'; ch: number; ink: number }
  | { t: 'me'; vocab: number; adj: number; noun: number; mark: number; spellAt: number; spellCd: number; stolen: number; ink: number; sword: number; splash: number; hpLv: number; steed: boolean; burst: number; score: number; lap: number; cp: number; done: number }
  | { t: 'tp'; x: number; y: number; z: number; area: AreaId; yaw: number }
  | { t: 'fx'; k: FxKind; x: number; y: number; z: number; r?: number; c?: number; s?: string }
  | { t: 'msg'; text: string; big?: boolean }
  | { t: 'story'; key: StoryKey }
  | { t: 'chapter'; bit: number };

/** Snapshot strides. */
export const PS = 13, ES = 12, PR = 4, PK = 4, WS = 5;
/** Special enemy kinds: a paper cocoon with someone inside. */
export const COCOON = 30;
export const COCOON_HP = 60;

export interface P {
  id: number; name: string; look: Character;
  x: number; y: number; z: number; yaw: number; held: number; riding: boolean;
  hp: number; max: number; dead: boolean; deadUntil: number; hurtAt: number;
  ink: number; sword: number; splash: number; hpLv: number; steed: boolean; burst: number;
  cdUntil: number; swing: number; reading: boolean;
  score: number; cp: number; lap: number; done: number; vote: number; svote: number; dirty: boolean;
  /** word magic: what you know, the spell you wrote, when it's ready and a word taken from a monster (-1: none) */
  vocab: number; adj: number; noun: number; mark: number; spellAt: number; spellCd: number; stolen: number;
}
export interface E {
  id: number; k: number; x: number; y: number; z: number; yaw: number; hp: number; max: number;
  cd: number; atk: number; zone: number; flag: number; sleep: number;
  // bosses
  move?: BossMove | ''; moveAt?: number; nextAt?: number; moveI?: number; tx?: number; tz?: number; dashUntil?: number; hitIds?: Set<number>; angry?: boolean;
  thinkAt: number; ox: number; oz: number;
  /** its describing word (-1: none), and what spells did to it */
  adj: number; freeze: number; noFreeze: number; burnT: number; burn: number; burnAcc: number; burnBy: number;
  wrote?: number; writing?: boolean; weak?: number; healAt?: number;
}
interface Proj { x: number; y: number; z: number; vx: number; vy: number; vz: number; dmg: number; splash: number; owner: number; enemy: boolean; k: number; life: number }
interface Pick { id: number; x: number; z: number; k: number; v: number; until: number }
interface Warn { x: number; z: number; r: number; at: number; dmg: number; kind: number; until: number; done: boolean }

export const DIST = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);
/** Later books hit a bit harder. */
const TOUGH: Partial<Record<AreaId, number>> = { frost: 1.15, jungle: 1.3, margin: 1.3, candy: 1.45, moon: 1.5 };
const any = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
const clampN = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));

export function cleanSave(s: Partial<Save> | undefined): Save {
  return {
    ink: clampN(s?.ink, 0, 1e9), sword: clampN(s?.sword, 0, SWORDS.length - 1), splash: clampN(s?.splash, 0, SPLASHES.length - 1),
    hpLv: clampN(s?.hpLv, 0, HP_LEVELS), steed: !!s?.steed,
    vocab: (clampN(s?.vocab, 0, ALL_VOCAB) & ALL_VOCAB) | START_VOCAB, adj: clampN(s?.adj, 0, 7), noun: clampN(s?.noun, 0, 7), mark: clampN(s?.mark, 0, 5),
  };
}

export function emptyWorld(): WorldSave {
  return { chapters: 0, folk: [], plots: Array.from({ length: PLOTS }, () => [-1, 0] as [number, number]), page: 0 };
}

export class Host {
  out: { to: number; m: ToFriend }[] = [];
  players = new Map<number, P>();
  enemies = new Map<number, E>();
  projs: Proj[] = [];
  picks = new Map<number, Pick>();
  warns: Warn[] = [];
  state: State;
  world: WorldSave;
  /** Set when the world save changed (the host's screen writes it to the device). */
  worldDirty = false;
  magic = new Magic(this);
  pages = new Pages(this);
  /** The Unwritten Book makes monsters tougher page by page. */
  hpMul = 1;
  dmgMul = 1;
  private villain = 0;
  private nextId = 1;
  private nextE = 1;
  private time = 0;
  private dirty = true;
  private stateAt = 0;
  private spawnAt = 0;
  private rainAt = 0;
  private bossTwist = false;
  private pagesLeft = 0;
  private partyRound = 0;
  private bossDue = 0;
  private readSince = 0;
  private pageAt = 0;
  private scoreAt = 0;

  constructor(world?: Partial<WorldSave>) {
    const w = emptyWorld();
    this.world = {
      chapters: clampN(world?.chapters, 0, ALL_CHAPTERS),
      folk: Array.isArray(world?.folk) ? world!.folk.filter((f) => typeof f === 'string' && f in FOLK) : [],
      plots: w.plots.map((p, i) => {
        const q = world?.plots?.[i];
        return Array.isArray(q) ? [clampN(q[0], -1, FLOWERS.length - 1), Number(q[1]) || 0] : p;
      }),
      page: clampN(world?.page, 0, 9999),
    };
    this.state = {
      area: 'stacks', phase: 'explore', endAt: 0, chapters: this.world.chapters, travel: null,
      cocoons: [], boss: 0, bossName: '', words: [], wordI: 0, wordOpts: [], steed: 'horse', rain: '', fear: '', sudden: [], sVotes: [], story: [],
      party: false, game: '', twist: '', twistOpts: [], votes: [], scores: [], plots: this.world.plots, folk: this.world.folk,
      readers: 0, readNeed: 1, un: 0, quest: '', trouble: 0, cards: [], best: this.world.page, letters: '',
    };
  }

  now() { return this.time; }
  humans() { return this.players.size; }
  private alive() { return [...this.players.values()].filter((p) => !p.dead); }
  private send(to: number, m: ToFriend) { this.out.push({ to, m }); }
  all(m: ToFriend) { this.out.push({ to: -1, m }); }
  fx(k: FxKind, x: number, y: number, z: number, extra: { r?: number; c?: number; s?: string } = {}) { this.all({ t: 'fx', k, x, y, z, ...extra }); }
  msg(text: string, big = false) { this.all({ t: 'msg', text, big }); }
  touch() { this.dirty = true; }

  // ---------- people ----------
  join(name: string, look?: unknown, save?: Partial<Save>) {
    const id = this.nextId++;
    const s = cleanSave(save);
    const a = AREAS[this.state.area];
    const ang = Math.random() * Math.PI * 2;
    const p: P = {
      id, name: String(name || 'Inkwarden').slice(0, 14), look: cleanCharacter(look),
      x: a.spawn[0] + Math.sin(ang) * 2, y: 0, z: a.spawn[1] + Math.cos(ang) * 2, yaw: Math.PI, held: 0, riding: false,
      hp: maxHp(s.hpLv), max: maxHp(s.hpLv), dead: false, deadUntil: 0, hurtAt: 0,
      ...s, spellAt: 0, spellCd: 1, stolen: -1, burst: 0, cdUntil: 0, swing: 0, reading: false, score: 0, cp: 1, lap: 0, done: 0, vote: -1, svote: -1, dirty: true,
    };
    p.y = heightAt(this.state.area, p.x, p.z);
    this.players.set(id, p);
    this.send(id, { t: 'welcome', id });
    this.send(id, { t: 'tp', x: p.x, y: p.y, z: p.z, area: this.state.area, yaw: p.yaw });
    if (this.voting()) this.tally();
    this.roster();
    this.touch();
    if (this.players.size > 1) this.msg(`${p.name} jumped into the Library!`);
    return id;
  }

  leave(id: number) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    this.roster();
    if (this.players.size && this.voting()) this.tally();
    if (this.players.size && this.state.sudden.length) this.suddenTally();
    this.touch();
    this.msg(`${p.name} closed their book.`);
  }

  private roster() { this.all({ t: 'roster', ps: [...this.players.values()].map((p) => [p.id, p.name, p.look]) }); }

  newId() { return this.nextE++; }
  /** How wide a monster is (Giant ones are wider). */
  rad(e: E) { return e.k === COCOON ? 1 : ENEMIES[e.k].r * (e.adj === 3 ? 1.4 : 1); }
  /** Someone learns a word. */
  learn(p: P, bit: number) {
    if (!bit || p.vocab & bit) return;
    p.vocab |= bit; p.dirty = true;
    this.send(p.id, { t: 'learn', bit });
  }

  give(p: P, ink: number) { p.ink += ink; p.dirty = true; }

  handle(id: number, m: ToHost) {
    const p = this.players.get(id);
    if (!p) return;
    switch (m.t) {
      case 'p':
        if (p.dead) return;
        if ([m.x, m.y, m.z, m.yaw].some((v) => !Number.isFinite(v))) return;
        p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw; p.held = m.held ? 1 : 0;
        p.riding = !!m.riding && (p.steed || this.state.phase === 'race' || isBook(this.state.area));
        break;
      case 'atk': this.attack(p, m.dx, m.dy, m.dz); break;
      case 'burst': this.burst(p); break;
      case 'spell': if (Number.isFinite(m.dx) && Number.isFinite(m.dz)) this.magic.cast(p, m.dx, m.dz); break;
      case 'write': this.magic.pick(p, clampN(m.adj, 0, 7), clampN(m.noun, 0, 7), clampN(m.mark, 0, 5)); break;
      case 'buy': this.buy(p, m.what); break;
      case 'plot': this.plot(p, m.i); break;
      case 'vote':
        if (this.voting() && m.i >= 0 && m.i < this.choices()) { p.vote = m.i; this.tally(); }
        break;
      case 'read': p.reading = !!m.on; break;
      case 'sudden':
        if (this.state.sudden.length && m.i >= 0 && m.i < this.state.sudden.length) { p.svote = m.i; this.suddenTally(); }
        break;
      case 'skip':
        if (id !== 1) return;
        if (this.state.travel) this.state.travel.at = Math.min(this.state.travel.at, this.time + 0.5);
        else if (this.voting()) this.state.endAt = this.time + 0.3;
        else if (this.state.phase === 'pages' || this.state.phase === 'race') this.endParty();
        this.touch();
        break;
    }
  }

  private buy(p: P, what: 'sword' | 'splash' | 'hp') {
    if (what === 'sword') {
      const n = SWORDS[p.sword + 1];
      if (!n || p.ink < n.cost) return;
      p.ink -= n.cost; p.sword++;
    } else if (what === 'splash') {
      const n = SPLASHES[p.splash + 1];
      if (!n || p.ink < n.cost) return;
      p.ink -= n.cost; p.splash++;
    } else {
      if (p.hpLv >= HP_LEVELS || p.ink < hpCost(p.hpLv)) return;
      p.ink -= hpCost(p.hpLv); p.hpLv++;
      p.max = maxHp(p.hpLv); p.hp = p.max;
    }
    p.dirty = true;
  }

  // ---------- fighting ----------
  hurtEnemy(e: E, dmg: number, by: P | null, how: 'sword' | 'ink' | 'burst' | 'word' | '' = '') {
    if (e.flag === 1 || e.hp <= 0) return;
    const fear = this.state.fear;
    if (ENEMIES[e.k]?.brain === 'boss') {
      if ((fear === 'pillows' && how === 'sword') || (fear === 'balloons' && how === 'ink')) dmg *= 2;
      if (fear === 'dancing' && how === 'burst') { dmg *= 1.5; e.move = ''; e.nextAt = Math.max(e.nextAt ?? 0, this.time + 3.5); this.msg(`${ENEMIES[e.k].name} is too dizzy from dancing to attack!`); }
    }
    e.hp -= dmg;
    this.fx('hit', e.x, e.y + (e.k === COCOON ? 1.2 : ENEMIES[e.k].h * 0.7), e.z, { r: Math.round(dmg) });
    if (by && e.k !== COCOON) { by.burst = Math.min(BURST.fill, by.burst + dmg * (fear === 'dancing' ? 1 : 0.5)); by.dirty = true; }
    if (e.hp <= 0) this.killEnemy(e, by);
  }

  private killEnemy(e: E, by: P | null) {
    this.enemies.delete(e.id);
    if (e.k === COCOON) { this.freeCocoon(e); return; }
    const def = ENEMIES[e.k];
    if (def.brain === 'boss') { this.bossDown(e); return; }
    this.fx('ko', e.x, e.y + 0.6, e.z, { r: e.k });
    if (e.k === 9) for (let i = 0; i < 2; i++) { const s = this.spawnEnemy(12, e.x + (i ? 0.8 : -0.8), e.z, e.zone, -1); s.cd = this.time + 0.8; }
    if (e.adj >= 0) {
      if (e.adj === 0) this.warn(e.x, e.z, 2.4, 0.9, 16, 0);
      if (e.adj === 2) this.warn(e.x, e.z, 2.6, 0.9, 14, 3);
      if (e.adj === 4) for (let i = 0; i < 5; i++) this.drop(e.x + Math.random() * 3 - 1.5, e.z + Math.random() * 3 - 1.5, 0, 9);
      // whoever beats it takes its word: the next spell is ready now, and gets the word on top
      if (by) { by.stolen = e.adj; by.spellAt = this.time; by.dirty = true; this.send(by.id, { t: 'fx', k: 'word', x: e.x, y: e.y + 1.6, z: e.z, s: `${ADJS[e.adj].icon} ${ADJS[e.adj].name}!`, r: e.adj }); }
    }
    // ink drops for whoever's nearby to pick up
    const n = 1 + (def.ink > 5 ? 1 : 0);
    for (let i = 0; i < n; i++) this.drop(e.x + (Math.random() - 0.5) * 1.5, e.z + (Math.random() - 0.5) * 1.5, 0, Math.ceil(def.ink / n));
    if (Math.random() < 0.08) this.drop(e.x, e.z, 1, 25);
  }

  drop(x: number, z: number, k: number, v: number) {
    const id = this.nextE++;
    this.picks.set(id, { id, x, z, k, v, until: this.time + (k >= 2 ? 1e9 : 40) });
  }

  private attack(p: P, dx: number, dy: number, dz: number) {
    if (p.dead || p.riding || this.time < p.cdUntil - 0.05) return;
    if (this.state.phase === 'pages' || this.state.phase === 'race' || this.state.phase === 'vote' || this.state.phase === 'results') {
      // Story Night: swords just bonk (they knock a page loose from nobody; it's for fun)
      p.swing++; p.cdUntil = this.time + 0.4;
      return;
    }
    if (p.held === 0) {
      const w = SWORDS[p.sword];
      p.cdUntil = this.time + w.cd;
      p.swing++;
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      const hits = [...this.enemies.values()]
        .map((e) => {
          const ex = e.x - p.x, ez = e.z - p.z, d = Math.hypot(ex, ez);
          const r = this.rad(e);
          const front = d < 0.01 ? 1 : (ex * fx + ez * fz) / d;
          return { e, d: d - r, front, high: e.y - p.y };
        })
        .filter((h) => h.d < w.reach && (h.front > 0.15 || h.d < 0.6) && h.high < 3.5 && h.high > -2.5)
        .sort((a, b) => a.d - b.d)
        .slice(0, w.hits);
      this.fx('swipe', p.x + fx * 1.2, p.y + 1.1, p.z + fz * 1.2, { c: p.id, r: p.sword });
      for (const h of hits) this.hurtEnemy(h.e, w.dmg, p, 'sword');
    } else {
      const w = SPLASHES[p.splash];
      p.cdUntil = this.time + w.cd;
      p.swing++;
      let l = Math.hypot(dx, dy, dz) || 1;
      dx /= l; dy /= l; dz /= l;
      const ox = p.x + Math.sin(p.yaw) * 0.5, oy = p.y + 1.35, oz = p.z + Math.cos(p.yaw) * 0.5;
      // a little help aiming: pick the monster closest to where you're pointing
      let best: E | null = null, bestA = 0.965;
      for (const e of this.enemies.values()) {
        if (e.flag === 1) continue;
        const h = e.k === COCOON ? 1 : ENEMIES[e.k].h * 0.55;
        const ex = e.x - ox, ey = e.y + h - oy, ez = e.z - oz, d = Math.hypot(ex, ey, ez);
        if (d > 34 || d < 0.5) continue;
        const a = (ex * dx + ey * dy + ez * dz) / d;
        if (a > bestA) { bestA = a; best = e; }
      }
      if (best) {
        const h = best.k === COCOON ? 1 : ENEMIES[best.k].h * 0.55;
        dx = best.x - ox; dy = best.y + h - oy; dz = best.z - oz;
        l = Math.hypot(dx, dy, dz) || 1;
        dx /= l; dy /= l; dz /= l;
      }
      for (let i = 0; i < w.shots; i++) {
        const spread = (i - (w.shots - 1) / 2) * 0.12;
        const c = Math.cos(spread), s = Math.sin(spread);
        const vx = dx * c + dz * s, vz = -dx * s + dz * c;
        this.projs.push({ x: ox, y: oy, z: oz, vx: vx * w.speed, vy: dy * w.speed, vz: vz * w.speed, dmg: w.dmg, splash: w.splash, owner: p.id, enemy: false, k: p.splash, life: 1.4 });
      }
      this.fx('shoot', ox, oy, oz, { c: p.id, r: p.splash });
    }
  }

  private burst(p: P) {
    if (p.dead || p.burst < BURST.fill) return;
    p.burst = 0; p.dirty = true;
    this.fx('burst', p.x, p.y + 0.3, p.z, { r: BURST.r, c: p.id });
    for (const e of [...this.enemies.values()]) {
      const r = this.rad(e);
      if (DIST(e.x, e.z, p.x, p.z) < BURST.r + r) this.hurtEnemy(e, BURST.dmg * (1 + p.sword * 0.3), null, 'burst');
    }
    for (const q of this.players.values()) {
      if (q.dead || DIST(q.x, q.z, p.x, p.z) > BURST.r) continue;
      q.hp = Math.min(q.max, q.hp + BURST.heal);
      this.fx('heal', q.x, q.y + 1, q.z, { c: q.id });
    }
  }

  private hurtPlayer(p: P, dmg: number) {
    if (p.dead || dmg <= 0) return;
    dmg *= this.dmgMul;
    p.hp -= Math.max(this.dmgMul > 1 && dmg > 1 ? 1 : 0, Math.round(dmg));
    p.hurtAt = this.time;
    this.fx('hurt', p.x, p.y + 1, p.z, { c: p.id, r: Math.round(dmg) });
    if (p.hp <= 0) {
      p.hp = 0; p.dead = true; p.deadUntil = this.time + RESPAWN; p.riding = false;
      this.fx('ko', p.x, p.y + 0.8, p.z, { c: p.id, r: -1 });
      this.msg(`${p.name} turned into paper! Back in ${RESPAWN} seconds.`);
    }
  }

  /** adj: its describing word. Leave it out and some monsters get one by chance. */
  spawnEnemy(k: number, x: number, z: number, zone: number, adj = -2) {
    const def = ENEMIES[k];
    const n = this.humans();
    if (def.brain === 'boss' || k === COCOON) adj = -1;
    else if (adj === -2) {
      const s = this.state;
      adj = s.un ? (Math.random() < 0.55 ? s.trouble : Math.random() < 0.12 ? any(ELITE_WORDS) : -1) : Math.random() < (zone === -1 ? 0.12 : 0.05) ? any(ELITE_WORDS) : -1;
    }
    const scale = (def.brain === 'boss' ? hpScale(n) : 1 + 0.18 * Math.max(0, n - 1)) * (k === COCOON ? 1 : this.hpMul) * (adj === 3 ? 2.2 : adj === 4 ? 1.5 : 1);
    const a = this.state.area;
    const pos = { x, z };
    if (def.brain !== 'boss') collide(a, pos, def.r);
    const e: E = {
      id: this.nextE++, k, x: pos.x, y: heightAt(a, pos.x, pos.z), z: pos.z, yaw: Math.random() * 6.28,
      hp: Math.round(def.hp * scale), max: Math.round(def.hp * scale), cd: this.time + 1 + Math.random(), atk: 0, zone, flag: 0,
      thinkAt: 0, ox: pos.x, oz: pos.z, sleep: 0,
      adj, freeze: 0, noFreeze: 0, burnT: 0, burn: 0, burnAcc: 0, burnBy: -1,
    };
    if (def.brain === 'boss') { e.move = ''; e.nextAt = this.time + 2.5; e.moveI = 0; }
    this.enemies.set(e.id, e);
    return e;
  }

  // ---------- going places ----------
  private startTravel(to: AreaId, kind: PadKind, label: string) {
    this.state.travel = { to, kind, label, at: this.time + (this.players.size > 1 ? 3 : 2) };
    this.touch();
  }

  /** turn: the next page of the Unwritten Book (the story words stay). */
  arrive(to: AreaId, kind: PadKind, turn = false, rescue = true) {
    const s = this.state;
    const from = s.area, wasUn = s.un > 0;
    this.magic.clear(); this.pages.clear();
    this.hpMul = 1; this.dmgMul = TOUGH[to] ?? 1; this.villain = 0;
    s.un = kind === 'unwritten' ? Math.max(1, s.un) : 0;
    if (s.un && !turn) to = any(BOOKS);
    s.travel = null;
    s.area = to;
    this.enemies.clear(); this.projs = []; this.picks.clear(); this.warns = [];
    s.cocoons = []; s.boss = 0; s.bossName = ''; s.game = ''; s.twist = ''; s.twistOpts = []; s.votes = []; s.scores = [];
    s.readers = 0;
    s.party = to === 'hearth' && kind === 'party';
    s.phase = s.party ? 'vote' : 'explore';
    this.bossDue = 0; this.bossTwist = false; s.sudden = []; s.sVotes = [];
    if (!turn) { s.fear = ''; s.rain = ''; s.words = []; s.wordOpts = []; s.story = []; }
    if (isBook(to) && !turn) { s.words = BLANKS.map(() => -1); this.startWord(0); }
    const a = AREAS[to];
    if (s.party) { this.partyRound = 0; this.startVote(); }
    if (a.rescues.length && (!s.un || (turn && rescue))) {
      s.cocoons = a.rescues.map((r, i) => {
        const e = this.spawnEnemy(COCOON, r.x, r.z, i);
        e.hp = e.max = COCOON_HP; e.flag = 1; e.yaw = 0;
        return 0;
      });
      this.spawnAt = this.time + 3;
    }
    if (to === 'margin') {
      const b = this.spawnEnemy(a.boss!, a.bossAt![0], a.bossAt![1], 9);
      b.flag = 1; b.yaw = 0; b.nextAt = Infinity; // asleep until you come close
      s.boss = b.id; s.bossName = ENEMIES[b.k].name;
      this.spawnAt = this.time + 2;
    }
    let i = 0;
    const n = this.players.size;
    for (const p of this.players.values()) {
      const ang = (i++ / Math.max(1, n)) * Math.PI * 2;
      let x = a.spawn[0] + Math.sin(ang) * (n > 1 ? 2.5 : 0), z = a.spawn[1] + Math.cos(ang) * (n > 1 ? 2.5 : 0), face = Math.PI;
      if (to === 'stacks' && from !== 'stacks') {
        const pad = AREAS.stacks.pads.find((q) => (wasUn ? q.kind === 'unwritten' : q.to === from && q.kind !== 'party' && q.kind !== 'unwritten'));
        if (pad) { const L = Math.hypot(pad.x, pad.z); x = pad.x * (1 - 8 / L) + Math.sin(ang) * 1.2; z = pad.z * (1 - 8 / L) + Math.cos(ang) * 1.2; face = Math.atan2(-pad.x, -pad.z); }
      }
      p.x = x; p.z = z; p.y = heightAt(to, x, z);
      p.dead = false; p.hp = p.max; p.riding = false; p.reading = false; p.score = 0; p.cp = 1; p.lap = 0; p.done = 0; p.vote = -1; p.dirty = true;
      this.send(p.id, { t: 'tp', x: p.x, y: p.y, z: p.z, area: to, yaw: face });
    }
    this.touch();
  }

  private padsTick() {
    const s = this.state;
    if (s.phase !== 'explore' && s.phase !== 'cleared' && s.phase !== 'end' && !(s.party) && s.phase !== 'boss' && s.phase !== 'cards') return;
    const a = AREAS[s.area];
    let on: (typeof a.pads)[number] | null = null;
    for (const pad of a.pads) {
      if (pad.need && (s.chapters & pad.need) !== pad.need) continue;
      if (s.phase === 'boss' && pad.kind !== 'door') continue;
      for (const p of this.players.values()) if (!p.dead && DIST(p.x, p.z, pad.x, pad.z) < pad.r) on = pad;
    }
    if (s.travel) {
      if (!on || on.to !== s.travel.to || on.kind !== s.travel.kind) { s.travel = null; this.touch(); return; }
      if (this.time >= s.travel.at) {
        const t = s.travel;
        this.arrive(t.to, t.kind);
      }
    } else if (on) this.startTravel(on.to, on.kind, on.label);
  }

  // ---------- books: cocoons, guards and the boss ----------
  private bookTick(dt: number) {
    const s = this.state;
    const a = AREAS[s.area];
    // cocoons wake when someone comes close; their guards climb out of the ink
    for (const e of this.enemies.values()) {
      if (e.k !== COCOON) continue;
      const st = s.cocoons[e.zone];
      if (st === 0) {
        if ([...this.players.values()].some((p) => !p.dead && DIST(p.x, p.z, e.x, e.z) < 15)) {
          s.cocoons[e.zone] = 1;
          const n = Math.min(14, 4 + 2 * this.humans());
          for (let i = 0; i < n; i++) {
            const ang = (i / n) * Math.PI * 2;
            this.spawnEnemy(a.guards[i % a.guards.length], e.x + Math.sin(ang) * 6, e.z + Math.cos(ang) * 6, e.zone);
          }
          this.fx('boom', e.x, e.y, e.z, { r: 6, s: 'ink' });
          this.msg(`The ink is rising! Beat the guards to open ${FOLK[a.rescues[e.zone].who].name}'s cocoon.`);
          this.touch();
        }
      } else if (st === 1) {
        const guards = [...this.enemies.values()].some((g) => g.zone === e.zone && g.k !== COCOON);
        if (!guards) {
          s.cocoons[e.zone] = 2; e.flag = 0;
          this.msg(`The cocoon is open! Hit it to free ${FOLK[a.rescues[e.zone].who].name}.`);
          this.touch();
        }
      }
    }
    // roaming monsters, so there's always something to fight
    if ((s.phase === 'explore' || s.phase === 'boss') && this.time > this.spawnAt) {
      this.spawnAt = this.time + (s.phase === 'boss' ? 4 : 2.5);
      const roam = [...this.enemies.values()].filter((e) => e.zone === -1).length;
      const cap = (s.phase === 'boss' ? 2 : s.quest === 'rescue' || !s.un ? 5 : 3) + 2 * this.humans();
      const ps = this.alive();
      if (roam < cap && ps.length && a.roam.length) {
        for (let tries = 0; tries < 12; tries++) {
          const ang = Math.random() * Math.PI * 2, d = Math.random() * (a.radius - 6);
          const x = Math.sin(ang) * d, z = Math.cos(ang) * d;
          if (z > a.spawn[1] - 8) continue;
          const near = Math.min(...ps.map((p) => DIST(p.x, p.z, x, z)));
          if (near < 16 || near > 34) continue;
          this.spawnEnemy(a.roam[Math.floor(Math.random() * a.roam.length)], x, z, -1);
          break;
        }
      }
    }
    if (this.bossDue && this.time > this.bossDue) {
      this.bossDue = 0;
      const b = this.spawnEnemy(this.villain || a.boss!, a.bossAt![0], a.bossAt![1], 9);
      s.boss = b.id; s.bossName = ENEMIES[b.k].name; s.phase = 'boss';
      this.fx('boom', b.x, b.y, b.z, { r: 8, s: 'ink' });
      this.msg(`${s.bossName} appears!`, true);
      this.touch();
    }
    void dt;
  }

  /** The Unwritten Book's villain. */
  callBoss(k: number, after: number) { this.villain = k; this.bossDue = this.time + after; }

  private freeCocoon(e: E) {
    const s = this.state;
    if (s.un) {
      s.cocoons[e.zone] = 3;
      this.fx('free', e.x, e.y + 1, e.z, { s: '' });
      for (const p of this.players.values()) this.give(p, 15);
      this.msg('📄 Lost pages fly out of the cocoon!');
      this.touch();
      if (s.cocoons.every((c) => c === 3)) this.pages.done();
      return;
    }
    const a = AREAS[s.area];
    const who = a.rescues[e.zone].who;
    s.cocoons[e.zone] = 3;
    this.fx('free', e.x, e.y + 1, e.z, { s: who });
    this.msg(`${FOLK[who].name} is free! "${FOLK[who].free}"`, true);
    if (!this.world.folk.includes(who)) { this.world.folk.push(who); this.worldDirty = true; }
    for (const p of this.players.values()) {
      this.give(p, 50);
      if (FOLK_WORD[who]) this.learn(p, FOLK_WORD[who]); else this.pages.teach(p.id);
      if (who === 'bolt' && !p.steed) { p.steed = true; p.dirty = true; }
    }
    if (s.cocoons.every((c) => c === 3)) {
      this.bossDue = this.time + 4;
      this.msg('Everyone is free! But the ground is shaking...', true);
    } else this.startSudden();
    this.touch();
  }

  private bossDown(e: E) {
    const s = this.state;
    this.fx('bossdown', e.x, e.y + 2, e.z, { r: e.k });
    this.warns = [];
    for (const x of [...this.enemies.values()]) if (x.k !== COCOON) { this.fx('ko', x.x, x.y + 0.5, x.z, { r: x.k }); this.enemies.delete(x.id); }
    s.boss = 0; s.letters = '';
    s.sudden = []; s.sVotes = [];
    if (s.un) { this.pages.done(); return; }
    for (const p of this.players.values()) this.learn(p, BOSS_MARK[e.k] ?? 0);
    const book = s.area as BookId | 'margin';
    if (book === 'margin') {
      s.phase = 'read';
      this.all({ t: 'story', key: 'margin' });
      this.msg('Stand in the reading circle together and hold E to read the last chapter.', true);
    } else {
      s.phase = 'cleared';
      this.chapter(CH[book]);
      this.all({ t: 'story', key: book });
      this.msg(`${ENEMIES[e.k].name} is beaten! The story is saved. Walk back to the open book to go home.`, true);
    }
    for (const p of this.players.values()) this.give(p, book === 'margin' ? 300 : 200);
    this.touch();
  }

  private chapter(bit: number) {
    if (!(this.world.chapters & bit)) { this.world.chapters |= bit; this.worldDirty = true; }
    this.state.chapters = this.world.chapters;
    this.all({ t: 'chapter', bit });
  }

  private marginTick() {
    const s = this.state;
    const b = s.boss ? this.enemies.get(s.boss) : undefined;
    if (s.phase === 'explore' && b && this.alive().some((p) => DIST(p.x, p.z, b.x, b.z) < 26)) {
      b.flag = 0; b.nextAt = this.time + 3;
      s.phase = 'boss';
      this.msg('The Blank wakes up!', true);
      this.touch();
    }
    if (s.phase === 'explore' || s.phase === 'boss') this.bookTick(0);
    if (s.phase === 'read') {
      const here = this.players.size;
      const circle = AREAS.margin.bossAt!;
      const readers = [...this.players.values()].filter((p) => p.reading && !p.dead && DIST(p.x, p.z, circle[0], circle[1] + 8) < 6).length;
      if (readers !== s.readers || s.readNeed !== here) { s.readers = readers; s.readNeed = here; this.touch(); }
      if (readers >= here && here > 0) {
        if (!this.readSince) this.readSince = this.time;
        if (this.time - this.readSince > 3) {
          s.phase = 'end';
          this.chapter(CH.margin);
          if (!this.world.folk.includes('page')) { this.world.folk.push('page'); this.worldDirty = true; }
          this.all({ t: 'story', key: 'ending' });
          for (const p of this.players.values()) this.give(p, 500);
          this.touch();
        }
      } else this.readSince = 0;
    }
  }

  // ---------- Hearthpage (peace) ----------
  private plot(p: P, i: number) {
    const s = this.state;
    if (s.area !== 'hearth' || s.party || i < 0 || i >= PLOTS) return;
    const [x, z] = plotPos(i);
    if (DIST(p.x, p.z, x, z) > 3.5) return;
    const pl = this.world.plots[i];
    if (pl[0] < 0) {
      this.world.plots[i] = [Math.floor(Math.random() * FLOWERS.length), Date.now() + GROW_MS];
      this.fx('grow', x, 0.3, z, { r: i });
    } else if (Date.now() >= pl[1]) {
      this.world.plots[i] = [-1, 0];
      this.give(p, 15);
      this.fx('pick', x, 0.6, z, { c: p.id, s: '+15 ink 🌸' });
    } else return;
    s.plots = this.world.plots;
    this.worldDirty = true;
    this.touch();
  }

  // ---------- story words ----------
  private startWord(i: number) {
    const s = this.state;
    const opts = BLANKS[i].opts.map((_, j) => j);
    s.wordI = i; s.phase = 'words'; s.endAt = 0;
    s.wordOpts = opts.length > 3 ? opts.sort(() => Math.random() - 0.5).slice(0, 3).sort() : opts;
    s.votes = s.wordOpts.map(() => 0);
    for (const p of this.players.values()) p.vote = -1;
    this.touch();
  }

  private wordsTick() {
    const s = this.state;
    if (!s.endAt || this.time < s.endAt) return;
    s.words[s.wordI] = s.wordOpts[this.winner()];
    if (s.wordI + 1 < BLANKS.length) { this.startWord(s.wordI + 1); return; }
    const v = (i: number) => BLANKS[i].opts[s.words[i]].v;
    s.steed = v(0) as SteedKind; s.twist = v(1) as Twist; s.rain = v(2) as Rain; s.fear = v(3) as Fear;
    s.phase = 'explore'; s.endAt = 0; s.votes = []; s.wordOpts = [];
    this.spawnAt = this.time + 4;
    for (const p of this.players.values()) p.vote = -1;
    s.story = BLANKS.map((b, i) => b.line.replace('___', b.opts[s.words[i]].word));
    if (s.un) { this.touch(); this.pages.open(); return; }
    this.msg(`📖 The story is written! ${s.area === 'margin' ? 'Now find the Blank...' : 'Now free the trapped story folk.'}`, true);
    this.touch();
  }

  // ---------- "Then, all of a sudden, ___!" ----------
  private startSudden() {
    const s = this.state;
    if (s.sudden.length) return;
    const pool = SUDDEN.map((_, i) => i).filter((i) => SUDDEN[i].v !== `tw:${s.twist}` && SUDDEN[i].v !== `rain:${s.rain}`);
    s.sudden = pool.sort(() => Math.random() - 0.5).slice(0, 3);
    s.sVotes = [0, 0, 0];
    for (const p of this.players.values()) p.svote = -1;
    this.msg('✏️ A new blank in the story! Pick what happens next (Z, X or C).');
    this.touch();
  }

  private suddenTally() {
    const s = this.state;
    s.sVotes = s.sudden.map(() => 0);
    for (const p of this.players.values()) if (p.svote >= 0 && p.svote < s.sudden.length) s.sVotes[p.svote]++;
    this.touch();
    if (![...this.players.values()].every((p) => p.svote >= 0)) return;
    const top = Math.max(...s.sVotes);
    const ties = s.sVotes.map((v, i) => (v === top ? i : -1)).filter((i) => i >= 0);
    const w = SUDDEN[s.sudden[ties[Math.floor(Math.random() * ties.length)]]];
    s.sudden = []; s.sVotes = [];
    s.story.push(`Then, all of a sudden, ${w.word}!`);
    this.msg(`${w.icon} All of a sudden, ${w.word}!`, true);
    const [kind, arg] = w.v.split(':');
    if (kind === 'tw') s.twist = arg as Twist;
    else if (kind === 'rain') { s.rain = arg as Rain; this.rainAt = this.time + 1; }
    else if (kind === 'sleep') {
      for (const e of this.enemies.values()) {
        if (e.k === COCOON) continue;
        if (ENEMIES[e.k].brain === 'boss') e.nextAt = Math.max(e.nextAt ?? 0, this.time + 7);
        else e.sleep = this.time + 14;
      }
    } else if (kind === 'cake') {
      for (const p of this.alive()) for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, d = 2 + Math.random() * 4; this.drop(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, i ? 0 : 1, i ? 8 : 30); }
    } else if (kind === 'heal') {
      for (const p of this.players.values()) { p.burst = BURST.fill; p.hp = p.max; p.dirty = true; }
    }
    this.touch();
  }

  private rainTick() {
    const s = this.state;
    const ps = this.alive();
    if (!s.rain || !ps.length || this.time < this.rainAt || (s.phase !== 'explore' && s.phase !== 'boss')) return;
    const p = ps[Math.floor(Math.random() * ps.length)];
    const ang = Math.random() * Math.PI * 2, d = 3 + Math.random() * 9;
    const x = p.x + Math.sin(ang) * d, z = p.z + Math.cos(ang) * d;
    if (s.rain === 'ink') { this.rainAt = this.time + 2.5; this.drop(x, z, 0, 6); }
    else if (s.rain === 'hearts') { this.rainAt = this.time + 6; this.drop(x, z, 1, 25); }
    else {
      // shooting stars land on a monster near someone
      this.rainAt = this.time + 3.5;
      const near = [...this.enemies.values()].filter((e) => e.k !== COCOON && e.flag !== 1 && this.alive().some((q) => DIST(q.x, q.z, e.x, e.z) < 22));
      const e = near[Math.floor(Math.random() * near.length)];
      if (e) { this.fx('boom', e.x, e.y + 0.5, e.z, { r: 2.5, s: 'star' }); this.hurtEnemy(e, ENEMIES[e.k].brain === 'boss' ? 60 : 80, null); }
    }
  }

  // ---------- Story Night (party) ----------
  private startVote() {
    const s = this.state;
    const all = Object.keys(TWISTS) as Twist[];
    s.twistOpts = all.sort(() => Math.random() - 0.5).slice(0, 3);
    s.votes = [0, 0, 0]; s.twist = ''; s.game = '';
    s.phase = 'vote'; s.endAt = 0;
    for (const p of this.players.values()) { p.vote = -1; p.riding = false; }
    this.picks.clear();
    this.touch();
  }

  /** Is everyone picking something (a story word, a twist or the next page)? */
  private voting() { return ['words', 'vote', 'cards'].includes(this.state.phase); }
  private choices() { const s = this.state; return (s.phase === 'words' ? s.wordOpts : s.phase === 'cards' ? s.cards : s.twistOpts).length; }
  /** The choice with the most votes (a draw is settled by luck). */
  winner() {
    const v = this.state.votes, top = Math.max(...v);
    return any(v.map((n, i) => (n === top ? i : -1)).filter((i) => i >= 0));
  }

  private tally() {
    const v = Array.from({ length: this.choices() }, () => 0);
    for (const p of this.players.values()) if (p.vote >= 0 && p.vote < v.length) v[p.vote]++;
    this.state.votes = v;
    if ([...this.players.values()].every((p) => p.vote >= 0)) this.state.endAt = this.time + 1.2;
    this.touch();
  }

  private partyTick() {
    const s = this.state;
    if (s.phase === 'vote' && s.endAt && this.time >= s.endAt) {
      const top = Math.max(...s.votes);
      const ties = s.votes.map((v, i) => (v === top ? i : -1)).filter((i) => i >= 0);
      s.twist = s.twistOpts[ties[Math.floor(Math.random() * ties.length)]];
      s.game = this.partyRound++ % 2 === 0 ? 'pages' : 'race';
      s.phase = s.game;
      s.endAt = 0;
      this.pagesLeft = PARTY.pages + 4 * this.players.size;
      const n = this.players.size;
      let i = 0;
      for (const p of this.players.values()) {
        p.score = 0; p.cp = 1; p.lap = 0; p.done = 0;
        let x: number, z: number, yaw = Math.PI;
        if (s.game === 'race') {
          const [cx, cz] = checkpoint(0);
          x = cx - 2.5 - (i % 4) * 1.6; z = cz - 3 + Math.floor(i / 4) * 2.2 - 1; yaw = Math.PI / 2;
          p.riding = true;
        } else {
          const ang = (i / Math.max(1, n)) * Math.PI * 2;
          x = Math.sin(ang) * 6; z = Math.cos(ang) * 6;
        }
        i++;
        p.x = x; p.z = z; p.y = 0; p.dirty = true;
        this.send(p.id, { t: 'tp', x, y: 0, z, area: 'hearth', yaw });
      }
      this.msg(`${TWISTS[s.twist].icon} ${TWISTS[s.twist].name}! ${s.game === 'pages' ? 'Page Scramble: grab the most glowing pages! It ends when every page is found.' : 'Steed Race: 2 laps around town. Follow the glowing gates!'}`, true);
      this.pageAt = 0;
      this.touch();
    } else if (s.phase === 'pages') {
      if (this.time > this.pageAt) {
        this.pageAt = this.time + 0.5;
        const pages = [...this.picks.values()].filter((k) => k.k >= 2).length;
        if (this.pagesLeft > 0 && pages < 10 + this.players.size * 2) {
          for (let t = 0; t < 10; t++) {
            const ang = Math.random() * Math.PI * 2, d = 4 + Math.random() * 26;
            const pos = { x: Math.sin(ang) * d, z: Math.cos(ang) * d };
            const before = { ...pos };
            collide('hearth', pos, 0.5);
            if (DIST(pos.x, pos.z, before.x, before.z) > 0.01) continue;
            if (AREAS.hearth.pads.some((q) => DIST(pos.x, pos.z, q.x, q.z) < q.r + 2)) continue; // never on the way out
            this.drop(pos.x, pos.z, Math.random() < 0.12 ? 3 : 2, 1);
            this.pagesLeft--;
            break;
          }
        }
      }
      if (this.pagesLeft <= 0 && ![...this.picks.values()].some((k) => k.k >= 2)) this.endParty();
    } else if (s.phase === 'race') {
      for (const p of this.players.values()) {
        if (p.done) continue;
        const [cx, cz] = checkpoint(p.cp % PARTY.checkpoints);
        if (DIST(p.x, p.z, cx, cz) < 5) {
          if (p.cp % PARTY.checkpoints === 0) p.lap++;
          p.cp++;
          p.dirty = true;
          this.send(p.id, { t: 'fx', k: 'cp', x: cx, y: 1, z: cz });
          if (p.lap >= PARTY.laps) {
            p.done = [...this.players.values()].filter((q) => q.done).length + 1;
            p.riding = false;
            this.msg(`${p.name} finished ${['1st', '2nd', '3rd'][p.done - 1] ?? `${p.done}th`}!`);
          }
        }
        p.score = p.done ? 100 - p.done : p.lap * PARTY.checkpoints + p.cp;
      }
      if ([...this.players.values()].every((p) => p.done)) this.endParty();
    } else if (s.phase === 'results' && this.time >= s.endAt) this.startVote();
    if ((s.phase === 'pages' || s.phase === 'race') && this.time > this.scoreAt) {
      this.scoreAt = this.time + 0.5;
      const list = [...this.players.values()].sort((a, b) => b.score - a.score).map((p) => [p.id, p.score] as [number, number]);
      if (JSON.stringify(list) !== JSON.stringify(s.scores)) { s.scores = list; this.touch(); }
    }
  }

  private endParty() {
    const s = this.state;
    const list = [...this.players.values()].sort((a, b) => b.score - a.score);
    s.scores = list.map((p) => [p.id, p.score]);
    s.phase = 'results'; s.endAt = this.time + PARTY.results;
    this.picks.clear();
    list.forEach((p, i) => { this.give(p, Math.max(5, 40 - i * 8)); p.riding = false; });
    if (list[0]) this.msg(`🏆 ${list[0].name} wins ${s.game === 'pages' ? 'Page Scramble' : 'the Steed Race'}!`, true);
    this.touch();
  }

  // ---------- monsters ----------
  private enemyTick(e: E, dt: number) {
    const def = ENEMIES[e.k];
    const s = this.state;
    const a = s.area;
    if (e.k === COCOON || e.flag === 1) return;
    if (def.brain === 'boss') { this.bossTick(e, def, dt); return; }
    if (this.time < e.sleep || this.time < e.freeze) return; // "all of a sudden, the monsters fell asleep"

    // who to go after
    let tx = 0, tz = 0, target: P | null = null, best = Infinity;
    for (const p of this.players.values()) {
      if (p.dead) continue;
      const d = DIST(p.x, p.z, e.x, e.z);
      if (d < best) { best = d; target = p; }
    }
    const snack = this.magic.snackNear(e.x, e.z);
    if (snack) { target = null; best = Infinity; }
    if (e.adj === 7 && this.time > (e.healAt ?? 0)) {
      e.healAt = this.time + 1.5;
      for (const o of this.enemies.values()) if (o !== e && o.k !== COCOON && o.hp < o.max && ENEMIES[o.k].brain !== 'boss' && DIST(o.x, o.z, e.x, e.z) < 7) o.hp = Math.min(o.max, o.hp + o.max * 0.08);
    }
    const aggro = e.zone >= 0 && e.zone !== 12 ? 30 : 22;
    if (snack) { tx = snack.x; tz = snack.z; }
    else if (target && best < aggro) { tx = target.x; tz = target.z; }
    else if (e.zone >= 0 && e.zone < 3) { tx = e.ox; tz = e.oz; target = null; }
    else { target = null; tx = e.ox + Math.sin(this.time * 0.3 + e.id) * 4; tz = e.oz + Math.cos(this.time * 0.3 + e.id) * 4; }
    const dx = tx - e.x, dz = tz - e.z, d = Math.hypot(dx, dz);
    if (d > 0.01) e.yaw = Math.atan2(dx, dz);
    let speed = def.speed;
    let stop = target ? def.reach * 0.8 : 0.5;
    if (def.brain === 'shoot' && target) stop = 9;
    if (def.brain === 'shoot' && target && d < 6) speed = -def.speed * 0.8; // back off
    if (def.brain === 'leap' && target) stop = 5;
    if (e.adj === 5) speed *= 1.6;
    if (e.adj === 1) speed *= Math.sin(this.time * 4 + e.id) > 0.2 ? 2.2 : 0.3; // bouncy ones come in hops
    if (e.adj === 4 && target && d < 14) { speed = -Math.max(3.4, def.speed); stop = 0; } // golden ones run for it
    if (def.brain === 'root') speed = 0;
    if (d > stop || speed < 0) {
      const mv = Math.min(Math.abs(speed) * dt, Math.max(0, d - stop) + (speed < 0 ? 1 : 0)) * Math.sign(speed);
      e.x += (dx / (d || 1)) * mv; e.z += (dz / (d || 1)) * mv;
    }
    // keep apart from each other
    for (const o of this.enemies.values()) {
      if (o === e || o.k === COCOON) continue;
      const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz), min = def.r + (ENEMIES[o.k]?.r ?? 0.5);
      if (od < min && od > 0.001) { e.x += (ox / od) * (min - od) * 0.5; e.z += (oz / od) * (min - od) * 0.5; }
    }
    const pos = { x: e.x, z: e.z };
    collide(a, pos, def.r);
    e.x = pos.x; e.z = pos.z;
    const gy = heightAt(a, e.x, e.z);
    e.y = e.k === 1 || e.k === 11 ? gy + 0.6 + Math.sin(this.time * 3 + e.id) * 0.25 : gy;
    // attacking
    if (this.time < e.cd) return;
    if (!target) return;
    const hurts = def.dmg * (e.adj === 3 ? 1.35 : 1);
    if (def.brain === 'leap') {
      if (e.tx !== undefined) {
        // landing where it aimed
        const land = { x: e.tx, z: e.tz! };
        collide(a, land, def.r);
        e.x = land.x; e.z = land.z; e.tx = undefined; e.cd = this.time + def.cd;
        return;
      }
      if (d < def.reach) {
        e.tx = target.x; e.tz = target.z; e.cd = this.time + 0.95; e.atk++;
        this.warn(target.x, target.z, 2.2 * (e.adj === 3 ? 1.4 : 1), 0.95, hurts, 0);
      }
      return;
    }
    if (def.brain === 'shoot') {
      if (d < def.reach) {
        e.cd = this.time + def.cd; e.atk++;
        const ox = e.x, oy = e.y + 1, oz = e.z;
        const vx = target.x - ox, vy = target.y + 1 - oy, vz = target.z - oz, l = Math.hypot(vx, vy, vz) || 1;
        for (const turn of e.k === 11 ? [-0.3, 0, 0.3] : [0]) {
          const c = Math.cos(turn), sn = Math.sin(turn);
          this.projs.push({ x: ox, y: oy, z: oz, vx: ((vx * c + vz * sn) / l) * 13, vy: (vy / l) * 13, vz: ((vz * c - vx * sn) / l) * 13, dmg: hurts, splash: 0, owner: -1, enemy: true, k: 10, life: 2 });
        }
      }
    } else if (d < def.reach + 0.5 && Math.abs(target.y - e.y) < 2.5) {
      e.cd = this.time + def.cd; e.atk++;
      this.hurtPlayer(target, hurts);
    }
  }

  private bossTick(e: E, base: (typeof ENEMIES)[number], dt: number) {
    const def = this.time < (e.weak ?? 0) ? { ...base, dmg: base.dmg * 0.55 } : base;
    if (!this.bossTwist && e.hp < e.max * 0.5) { this.bossTwist = true; this.startSudden(); }
    if (this.time < e.sleep) return;
    this.pages.bossWrites(e);
    if (e.writing) return;
    const a = this.state.area;
    const ps = this.alive();
    if (!ps.length) return;
    const angry = e.hp < e.max * 0.5;
    if (angry && !e.angry) { e.angry = true; this.msg(`${def.name} is getting angry!`, true); }
    const cd = def.cd * (angry ? 0.7 : 1);
    // dashing
    if (e.dashUntil && this.time < e.dashUntil) {
      const dx = Math.sin(e.yaw), dz = Math.cos(e.yaw);
      e.x += dx * 15 * dt; e.z += dz * 15 * dt;
      const pos = { x: e.x, z: e.z };
      collide(a, pos, def.r * 0.5);
      e.x = pos.x; e.z = pos.z;
      e.y = heightAt(a, e.x, e.z);
      for (const p of ps) if (!e.hitIds!.has(p.id) && DIST(p.x, p.z, e.x, e.z) < def.r + 0.8) { e.hitIds!.add(p.id); this.hurtPlayer(p, def.dmg * 1.3); }
      return;
    }
    e.flag = 0;
    let target = ps[0], best = Infinity;
    for (const p of ps) { const d = DIST(p.x, p.z, e.x, e.z); if (d < best) { best = d; target = p; } }
    // a move that's winding up
    if (e.move) {
      if (this.time >= e.moveAt!) this.doMove(e, def, e.move, ps);
      return;
    }
    // walk toward the closest hero, swipe at anyone too close
    if (def.speed > 0 && best > def.r + 2.5) {
      const dx = target.x - e.x, dz = target.z - e.z;
      e.yaw = Math.atan2(dx, dz);
      e.x += (dx / best) * def.speed * dt; e.z += (dz / best) * def.speed * dt;
      const pos = { x: e.x, z: e.z };
      collide(a, pos, def.r * 0.5);
      e.x = pos.x; e.z = pos.z;
      e.y = heightAt(a, e.x, e.z);
    } else if (def.speed > 0) e.yaw = Math.atan2(target.x - e.x, target.z - e.z);
    if (this.time > e.cd && best < def.r + 1.6) {
      e.cd = this.time + 1.6; e.atk++;
      this.hurtPlayer(target, def.dmg * 0.8);
    }
    if (this.time < e.nextAt!) return;
    const moves = BOSS_MOVES[e.k];
    const mv = moves[e.moveI! % moves.length];
    e.moveI!++;
    const pick = ps[Math.floor(Math.random() * ps.length)];
    e.tx = pick.x; e.tz = pick.z;
    e.yaw = def.speed > 0 ? Math.atan2(pick.x - e.x, pick.z - e.z) : e.yaw;
    const big = e.k === 23 ? 1.4 : 1;
    switch (mv) {
      case 'slam':
        for (const q of e.k === 23 ? ps.slice(0, 2) : [pick]) this.warn(q.x, q.z, 3.6 * big, 1.25, def.dmg * 1.5, 0);
        if (e.k === 23 && ps.length === 1) this.warn(pick.x + 5, pick.z + 2, 3.6 * big, 1.6, def.dmg * 1.5, 0);
        e.move = 'slam'; e.moveAt = this.time + 1.25;
        break;
      case 'ring':
        this.warn(e.x, e.z, def.r + 6.5, 1.5, def.dmg * 1.4, 1);
        e.move = 'ring'; e.moveAt = this.time + 1.5;
        break;
      case 'breath': {
        const dx = pick.x - e.x, dz = pick.z - e.z, l = Math.hypot(dx, dz) || 1;
        for (let i = 1; i <= 6; i++) this.warn(e.x + (dx / l) * (def.r + i * 2.6), e.z + (dz / l) * (def.r + i * 2.6), 1.4 + i * 0.35, 1.1 + i * 0.05, def.dmg * 1.2, 3);
        e.move = 'breath'; e.moveAt = this.time + 1.4;
        break;
      }
      case 'rain':
        for (let i = 0; i < 5 + ps.length * 2; i++) {
          const q = ps[i % ps.length];
          const ang = Math.random() * Math.PI * 2, d = Math.random() * 6;
          this.warn(q.x + Math.sin(ang) * d, q.z + Math.cos(ang) * d, 2.1, 1.0 + Math.random() * 1.2, def.dmg, e.k === 21 ? 3 : 4);
        }
        e.move = 'rain'; e.moveAt = this.time + 2.2;
        break;
      case 'erase':
        for (const q of ps.slice(0, 3)) this.warn(q.x, q.z, 3.2, 1.1, def.dmg * 0.6, 2, 6);
        e.move = 'erase'; e.moveAt = this.time + 1.1;
        break;
      case 'volley':
      case 'charge':
      case 'summon':
        e.move = mv; e.moveAt = this.time + (mv === 'charge' ? 0.9 : 0.6);
        if (mv === 'charge') { e.flag = 2; e.yaw = Math.atan2(pick.x - e.x, pick.z - e.z); }
        break;
    }
    e.atk++;
    e.nextAt = this.time + cd + 1.2;
  }

  private doMove(e: E, def: (typeof ENEMIES)[number], mv: BossMove, ps: P[]) {
    e.move = '';
    if (mv === 'volley') {
      const n = e.k === 23 ? 14 : 9;
      const base = e.k === 23 ? 0 : Math.atan2(e.tx! - e.x, e.tz! - e.z);
      const spread = e.k === 23 ? Math.PI * 2 : 1.1;
      for (let i = 0; i < n; i++) {
        const ang = base + (i / (n - (e.k === 23 ? 0 : 1)) - (e.k === 23 ? 0 : 0.5)) * spread;
        const oy = e.y + (e.k === 23 ? 5 : 2.2);
        this.projs.push({ x: e.x + Math.sin(ang) * def.r, y: oy, z: e.z + Math.cos(ang) * def.r, vx: Math.sin(ang) * 12, vy: e.k === 23 ? -1.6 : -0.3, vz: Math.cos(ang) * 12, dmg: def.dmg * 0.7, splash: 0, owner: -1, enemy: true, k: 11, life: 3 });
      }
    } else if (mv === 'charge') {
      e.dashUntil = this.time + 1.1; e.hitIds = new Set(); e.flag = 2;
    } else if (mv === 'summon') {
      const kinds = AREAS[this.state.area].roam.length ? AREAS[this.state.area].guards.concat(AREAS[this.state.area].roam) : [0];
      const n = Math.min(BOSS_MINIONS[e.k] ?? 3, 2 + ps.length);
      for (let i = 0; i < n; i++) {
        if (this.enemies.size > 30) break;
        const ang = (i / n) * Math.PI * 2;
        this.spawnEnemy(kinds[i % kinds.length], e.x + Math.sin(ang) * (def.r + 3), e.z + Math.cos(ang) * (def.r + 3), 11);
      }
      this.fx('boom', e.x, e.y, e.z, { r: def.r + 3, s: 'ink' });
    }
    // slam, ring, breath, rain and erase land by themselves (see warnTick)
  }

  private warn(x: number, z: number, r: number, delay: number, dmg: number, kind: number, linger = 0) {
    this.warns.push({ x, z, r, at: this.time + delay, dmg, kind, until: linger ? this.time + delay + linger : 0, done: false });
  }

  private warnTick(dt: number) {
    for (const w of this.warns) {
      if (this.time < w.at) continue;
      if (!w.done) {
        w.done = true;
        this.fx('boom', w.x, heightAt(this.state.area, w.x, w.z), w.z, { r: w.r, s: ['slam', 'ring', 'erase', 'ice', 'rain'][w.kind] });
        for (const p of this.players.values()) if (!p.dead && DIST(p.x, p.z, w.x, w.z) < w.r + 0.3 && p.y - heightAt(this.state.area, p.x, p.z) < 1.2) this.hurtPlayer(p, w.dmg);
      } else if (w.until > this.time) {
        for (const p of this.players.values()) if (!p.dead && DIST(p.x, p.z, w.x, w.z) < w.r) this.hurtPlayer(p, w.dmg * dt * 0.8);
      }
    }
    this.warns = this.warns.filter((w) => !w.done || w.until > this.time);
  }

  private projTick(dt: number) {
    const a = this.state.area;
    const keep: Proj[] = [];
    for (const pr of this.projs) {
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt; pr.life -= dt;
      if (pr.enemy) pr.vy -= 2 * dt;
      let gone = pr.life <= 0 || pr.y < heightAt(a, pr.x, pr.z) || Math.hypot(pr.x, pr.z) > AREAS[a].radius + 4;
      if (!gone) {
        for (const o of propsOf(a)) if (o.r && DIST(pr.x, pr.z, o.x, o.z) < o.r * 0.85 && pr.y < heightAt(a, o.x, o.z) + 3 * o.s) { gone = true; break; }
      }
      if (!gone && pr.enemy) {
        for (const p of this.players.values()) {
          if (p.dead) continue;
          if (DIST(pr.x, pr.z, p.x, p.z) < 0.7 && pr.y > p.y - 0.2 && pr.y < p.y + 2) { this.hurtPlayer(p, pr.dmg); gone = true; break; }
        }
      } else if (!gone) {
        for (const e of this.enemies.values()) {
          const r = this.rad(e), h = e.k === COCOON ? 2.2 : ENEMIES[e.k].h * (e.adj === 3 ? 1.4 : 1);
          if (DIST(pr.x, pr.z, e.x, e.z) < r + 0.35 && pr.y > e.y - 0.3 && pr.y < e.y + h + 0.3) {
            if (e.flag !== 1) this.hurtEnemy(e, pr.dmg, this.players.get(pr.owner) ?? null, 'ink');
            gone = true;
            break;
          }
        }
        if (gone && pr.splash) {
          this.fx('splash', pr.x, pr.y, pr.z, { r: pr.splash, c: pr.k });
          for (const e of [...this.enemies.values()]) {
            if (e.k === COCOON) continue;
            if (DIST(pr.x, pr.z, e.x, e.z) < pr.splash + ENEMIES[e.k].r) this.hurtEnemy(e, pr.dmg * 0.5, this.players.get(pr.owner) ?? null, 'ink');
          }
        }
      }
      if (!gone) keep.push(pr);
      else if (!pr.enemy) {
        if (!pr.splash) this.fx('splash', pr.x, pr.y, pr.z, { r: 0.4, c: pr.k });
      }
    }
    this.projs = keep;
  }

  private pickTick(dt: number) {
    for (const k of [...this.picks.values()]) {
      if (this.time > k.until) { this.picks.delete(k.id); continue; }
      for (const p of this.players.values()) {
        if (p.dead) continue;
        const d = DIST(p.x, p.z, k.x, k.z);
        if (k.k < 2 && d < 4.5 && d > 0.01) { k.x += ((p.x - k.x) / d) * 9 * dt; k.z += ((p.z - k.z) / d) * 9 * dt; }
        if (d < 1.4) {
          this.picks.delete(k.id);
          if (k.k === 0) { this.give(p, k.v); this.send(p.id, { t: 'fx', k: 'pick', x: k.x, y: p.y + 1, z: k.z, s: `+${k.v} ink` }); }
          else if (k.k === 1) { p.hp = Math.min(p.max, p.hp + k.v); this.fx('heal', p.x, p.y + 1, p.z, { c: p.id }); }
          else { p.score += k.k === 3 ? 3 : 1; p.dirty = true; this.fx('pick', k.x, 0.8, k.z, { c: p.id, s: k.k === 3 ? '+3 ✨' : '+1 📄' }); }
          break;
        }
      }
    }
  }

  // ---------- every frame ----------
  tick(dt: number) {
    this.time += dt;
    const s = this.state;
    for (const p of this.players.values()) {
      if (p.dead && this.time >= p.deadUntil) {
        p.dead = false; p.hp = p.max;
        const a = AREAS[s.area];
        p.x = a.spawn[0] + (Math.random() - 0.5) * 3; p.z = a.spawn[1] + (Math.random() - 0.5) * 3; p.y = heightAt(s.area, p.x, p.z);
        this.send(p.id, { t: 'tp', x: p.x, y: p.y, z: p.z, area: s.area, yaw: Math.PI });
      }
      if (!p.dead && p.hp < p.max) {
        const calm = s.area === 'hearth' || s.area === 'stacks' || s.phase === 'words' || s.phase === 'cleared';
        const rate = calm ? 15 : this.time - p.hurtAt > 5 ? 4 : 0;
        if (rate) p.hp = Math.min(p.max, p.hp + rate * dt);
      }
    }
    this.padsTick();
    if (s.phase === 'words') this.wordsTick();
    else if (s.phase === 'cards') this.pages.cardsTick();
    else if (s.area === 'margin') this.marginTick();
    else if (AREAS[s.area].rescues.length) this.bookTick(dt);
    else if (s.party) this.partyTick();
    this.rainTick();
    this.pages.tick(dt);
    this.magic.tick(dt);
    for (const e of [...this.enemies.values()]) if (this.enemies.has(e.id)) { this.enemyTick(e, dt); this.magic.burn(e, dt); }
    this.warnTick(dt);
    this.projTick(dt);
    this.pickTick(dt);
    // grown flowers tell everyone once
    for (const p of this.players.values()) {
      if (!p.dirty) continue;
      p.dirty = false;
      this.send(p.id, { t: 'me', vocab: p.vocab, adj: p.adj, noun: p.noun, mark: p.mark, spellAt: p.spellAt, spellCd: p.spellCd, stolen: p.stolen, ink: p.ink, sword: p.sword, splash: p.splash, hpLv: p.hpLv, steed: p.steed, burst: Math.round(p.burst), score: p.score, lap: p.lap, cp: p.cp, done: p.done });
    }
    if (this.dirty || this.time - this.stateAt > 1) {
      this.dirty = false; this.stateAt = this.time;
      this.all({ t: 'state', s: { ...s, cocoons: [...s.cocoons], votes: [...s.votes], words: [...s.words], wordOpts: [...s.wordOpts], sudden: [...s.sudden], sVotes: [...s.sVotes], story: [...s.story], cards: [...s.cards], plots: this.world.plots.map((q) => [q[0], q[1]] as [number, number]), folk: [...this.world.folk], scores: [...s.scores] } });
    }
  }

  snapshot(): ToFriend {
    const ps: number[] = [], es: number[] = [], pr: number[] = [], pk: number[] = [], ws: number[] = [];
    const r = (v: number) => Math.round(v * 100);
    for (const p of this.players.values()) ps.push(p.id, r(p.x), r(p.y), r(p.z), r(p.yaw), Math.ceil(p.hp), p.max, p.held, p.swing, p.dead ? 1 : 0, p.sword, p.splash, p.riding ? 1 : 0);
    for (const e of this.enemies.values()) es.push(e.id, e.k, r(e.x), r(e.y), r(e.z), r(e.yaw), Math.max(0, Math.ceil(e.hp)), e.max, e.atk, e.writing ? 0 : e.flag, e.adj + 1, (this.time < e.burnT ? 1 : 0) | (this.time < e.freeze ? 2 : 0) | (e.writing ? 4 : 0) | (this.time < e.sleep ? 8 : 0) | (e.weak && this.time < e.weak ? 16 : 0));
    for (const q of this.projs) pr.push(r(q.x), r(q.y), r(q.z), q.k);
    for (const k of this.picks.values()) pk.push(k.id, r(k.x), r(k.z), k.k);
    for (const w of this.warns) ws.push(r(w.x), r(w.z), Math.round(w.r * 10), Math.round(Math.max(0, w.at - this.time) * 10), w.until > this.time && w.done ? 2 : w.kind);
    return { t: 's', time: this.time, ps, es, pr, pk, ws, th: this.magic.snapshot() };
  }
}

/** For the headless check: which books there are. */
export { BOOKS };
