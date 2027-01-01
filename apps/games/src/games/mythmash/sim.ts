// Mythmash Academy's rules, run by the host's game (no DOM, so it can also run headless for checks). Friends
// send where they are and what they press; the host runs the story, the enemies, the beasts, the turrets, the
// shots and the bots, and sends everyone snapshots.
//
// The story goes the same for everyone in the game: it's the host's save. Each player keeps their own level,
// class, robe and beast on their own device.
import { cleanCharacter, randomCharacter, type Character } from '../../hub/character';
import {
  BEASTS, BEAT_LEN, CLASSES, CUP_GOAL, ENEMIES, EN, HOUSES, LESSONS, ROBES, STEP, STEPS, WIN_BONUS, Z, classOf, lvlBonus,
  type EnemyDef, type ProjKind, type ZoneId,
} from './data';
import { PLAYER_H, World, step, ventState, type Body } from './world';
import {
  AFFIXES, BEAST_MULT, BOONS, BOON_IX, MARKS, SKILL2, cleanKit, floorBoss, floorDmg, floorHp, floorKind, floorName, type Kit,
} from './underhall';

export const MAX_PLAYERS = 8;
export const RESPAWN = 3;
export const PROJ: ProjKind[] = ['bolt', 'spark', 'note', 'arrow', 'orb', 'rock', 'bomb', 'turret', 'hawk', 'ember'];
const PK = Object.fromEntries(PROJ.map((p, i) => [p, i])) as Record<ProjKind, number>;

export interface ZoneState {
  zone: ZoneId; step: number; stage: number; wave: number; heart: number; heartMax: number;
  runes: number; door: boolean; calm: number; raceAt: number; boss: number; unlocked: number; replay: boolean;
  /** The lesson game being played on the Practice Grounds (a class index), or -1. raceAt is when it starts. */
  lesson: number;
  /** Points each house has scored in this lesson, and in the House Cup. */
  lp: number[]; cup: number[];
  /** Things left to get in this lesson (rings, critters, gears, targets), and the score to win (Spell Ball). */
  left: number; goal: number;
  /** Seed for the Beat Keeper song. */
  seed: number;
  /** The Ember Hall: which floor this is, and the deepest one beaten so far. In there, stage is 0 waiting, 1 on, 2 clear. */
  floor: number; deep: number;
}

export type ToHost =
  | { t: 'hi'; name: string; look?: Character; cls: number; lvl: number; robe: number; beast: number; kit?: Kit }
  | { t: 'p'; x: number; y: number; z: number; yaw: number }
  | { t: 'atk'; yaw: number; pitch: number }
  | { t: 'sp'; yaw: number; pitch: number; fx?: number; fz?: number }
  | { t: 'sp2'; yaw: number; pitch: number }
  | { t: 'kit'; kit: Kit }
  | { t: 'boon'; i: number }
  | { t: 'use'; id: string }
  | { t: 'cls'; cls: number }
  | { t: 'beast'; b: number }
  | { t: 'robe'; r: number }
  | { t: 'lvl'; lvl: number }
  | { t: 'busy'; on: boolean }
  | { t: 'fin' }
  | { t: 'board'; act: 'ruins' | 'tourney' | 'siege' | 'under'; floor?: number }
  | { t: 'pet' }
  | { t: 'beat'; score: number };

export type FxKind = 'hit' | 'boom' | 'nova' | 'heal' | 'slam' | 'warn' | 'ko' | 'swing' | 'shoot' | 'dash' | 'bash' | 'pounce' | 'build' | 'rune' | 'calm' | 'spawn' | 'trophy' | 'heart' | 'door' | 'poof' | 'hurt'
  /** combo: n is the mark. zap: from x, y, z to r, c, n. blast: a fire burst. wave: a ring to jump over, n seconds. */
  | 'combo' | 'zap' | 'blast' | 'wave' | 'frost' | 'well' | 'drum' | 'spin' | 'mine' | 'guard' | 'howl' | 'grow';
export type ToFriend =
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'roster'; ps: [number, string, Character, number, number, number, number, number, number][] }
  | { t: 'state'; z: ZoneState }
  /** ps: id, x, y, z, yaw (x100), hp, maxHp, cls, down, swing, flags (1 shield, 2 haste, 4 busy, 8 drum, 16 spinning).
   *  es: id, kind, x, y, z, yaw (x100), hp, max, attacks, state,
   *  status (mark + 1, 16 stunned, 32 burning, 64 slow, 128 armored, champion kind x256, 4096 can't be hurt). pr: kind, x, y, z (x100).
   *  bs: owner, beast, x, y, z, yaw (x100), act (beast + 10 x its
   *  size, + 100 when giant). ts: id, x, y, z, yaw (x100); a mine has yaw 9999. */
  | { t: 's'; time: number; ps: number[]; es: number[]; pr: number[]; bs: number[]; ts: number[] }
  | { t: 'fx'; k: FxKind; x: number; y: number; z: number; r?: number; c?: number; n?: number }
  | { t: 'toast'; text: string }
  | { t: 'scene'; id: string }
  | { t: 'say'; id: string }
  | { t: 'ui'; k: 'beast' | 'wardrobe' | 'library' | 'board' | 'under' }
  | { t: 'tp'; x: number; y: number; z: number; yaw: number }
  | { t: 'kb'; vx: number; vy: number; vz: number }
  | { t: 'xp'; n: number }
  /** Seconds until each skill is ready. */
  | { t: 'cd'; q: number; r: number }
  /** Blessings to pick from (and how many picks are left), and the ones you have. */
  | { t: 'boons'; pick: number[]; left: number; have: number[] }
  | { t: 'race'; places: string[]; done: boolean }
  | { t: 'lessonEnd'; lesson: number; lp: number[]; win: number[]; cupWon: number; best: string };
export const PS = 11, ES = 11, PR = 6, BS = 7, TS = 5;

interface AI { think: number; tx: number; tz: number; target: number; path: number; stuckT: number; lastX: number; lastZ: number; jumpCd: number; speedK: number; side: number }
export interface P {
  id: number; name: string; look: Character; bot: boolean;
  cls: number; lvl: number; robe: number; beast: number;
  x: number; y: number; z: number; yaw: number;
  hp: number; down: number; swing: number; cd: number; spCd: number; shieldUntil: number; hasteUntil: number; busy: boolean;
  hurtAt: number; body: Body; ai: AI | null; fin: number; calmCd: number;
  /** House (0-3), the class to go back to after a lesson, this lesson's own points, Beat Keeper score (-1 = playing),
   *  and when a Spell Ball bonk can land again. */
  house: number; homeCls: number; pts: number; beat: number; bonkUntil: number;
  /** Mastery, talents and beast sizes, from their own device. */
  kit: Kit;
  /** When the second skill is ready, and both skills' ready times for every class (they keep cooling while you switch). */
  sp2Cd: number; cds: [number, number][];
  /** Ember Hall blessings: how many of each, picks still to make, and the 3 on offer. */
  boons: number[]; offers: number; offer: number[]; wind: boolean;
  whirl: number; whirlT: number; drumUntil: number; bigUntil: number; notes: number;
  /** Which way round a wall a bot is going, and until when. */
  detour: { side: number; until: number };
}
interface E { id: number; k: number; x: number; y: number; z: number; yaw: number; hp: number; max: number; cd: number; atk: number; target: number; wake: number; state: number; stateT: number; skill: number; skill2: number; stun: number; done: boolean;
  mark: number; markT: number; noMark: number; burn: number; burnT: number; burnBy: number; burnDmg: number; slow: number; frail: number;
  armor: boolean; aff: number; guard: boolean; phase: number; ax: number; az: number }
interface Proj { k: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; team: 0 | 1; owner: number; dmg: number; splash: number; grav: number; fuse: number; sp?: boolean; pierce?: number; hit?: Set<number>; burn?: boolean; slow?: boolean; far?: boolean }
interface Turret { id: number; owner: number; x: number; y: number; z: number; yaw: number; until: number; cd: number }
interface Mine { id: number; owner: number; x: number; y: number; z: number; until: number; arm: number; r: number; dmg: number }
interface Well { owner: number; x: number; y: number; z: number; until: number; dmg: number }
interface Hazard { x: number; z: number; r: number; at: number; dmg: number }
interface Wave { x: number; z: number; r: number; from: number; dur: number; dmg: number; hit: Set<number> }
interface Pet { owner: number; b: number; x: number; y: number; z: number; yaw: number; cd: number; act: number; target: number }

const BOT_NAMES = ['Aria', 'Bram', 'Cleo', 'Dex', 'Elio', 'Fern', 'Gus', 'Hana', 'Ivo', 'Juno', 'Kit', 'Lark'];
const d2 = (ax: number, az: number, bx: number, bz: number) => (ax - bx) ** 2 + (az - bz) ** 2;
const angDiff = (a: number, b: number) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

export interface Progress { step: number; unlocked: number; cup?: number[]; deep?: number }

export class Host {
  players = new Map<number, P>();
  enemies = new Map<number, E>();
  projs: Proj[] = [];
  turrets: Turret[] = [];
  mines: Mine[] = [];
  wells: Well[] = [];
  hazards: Hazard[] = [];
  waves: Wave[] = [];
  pets = new Map<number, Pet>();
  world: World;
  s: ZoneState;
  out: { to: number; m: ToFriend }[] = [];
  time = 0;
  botFill = 3;
  /** Called when the story moves on, so the host's device can save it. */
  onProgress: (p: Progress) => void = () => {};
  private nextId = 0;
  private nextE = 1;
  private nextT = 1;
  private lastState = '';
  private lastRoster = '';
  /** Things that wait until the host has read the dialogue (or a while has passed). */
  private holdUntil = 0;
  private later: { at: number; f: () => void; hold: boolean }[] = [];
  private campSpawned = false;
  private colossusSpawned = false;
  private thornT = 0;
  /** Times the whole team was knocked out on this floor: its boss gets a little tired each time. */
  private tries = 0;
  private waveAt = 0;
  private raceFirstAt = 0;
  private raceOver = false;
  private places: string[] = [];
  private storyRace = false;
  private regenT = 0;
  private lessonStarted = false;
  private lessonOver = false;
  private spawned = 0;

  constructor(progress: Progress = { step: 0, unlocked: 0 }) {
    const cup = Array.isArray(progress.cup) && progress.cup.length === 4 ? progress.cup.map((n) => Math.max(0, Math.floor(Number(n) || 0))) : [0, 0, 0, 0];
    this.s = { zone: Z.academy, step: Math.max(0, Math.min(STEPS.length - 1, progress.step)), stage: 0, wave: 0, heart: 0, heartMax: 0, runes: 0, door: true, calm: 0, raceAt: 0, boss: -1, unlocked: progress.unlocked, replay: false, lesson: -1, lp: [0, 0, 0, 0], cup, left: 0, goal: 0, seed: 1, floor: 0, deep: Math.max(0, Math.floor(Number(progress.deep) || 0)) };
    // a save from the middle of a field trip or the siege picks up back at the academy
    if (this.s.step >= STEP.guardians && this.s.step <= STEP.return) this.s.step = STEP.board;
    if (this.s.step === STEP.race) this.s.step = STEP.tourney;
    if (this.s.step === STEP.siege || this.s.step === STEP.vesper) this.s.step = STEP.tourney;
    this.world = new World(Z.academy, -1, this.vesperHome());
    this.s.floor = this.vesperHome();
  }

  private vesperHome() { return this.s.step >= STEP.home ? 1 : 0; }
  now() { return this.time; }
  humans() { let n = 0; for (const p of this.players.values()) if (!p.bot) n++; return n; }
  private send(to: number, m: ToFriend) { this.out.push({ to, m }); }
  private all(m: ToFriend) { this.out.push({ to: -1, m }); }
  toast(text: string, to = -1) { this.send(to, { t: 'toast', text }); }
  private fx(k: FxKind, x: number, y: number, z: number, r?: number, c?: number, n?: number) { this.all({ t: 'fx', k, x, y, z, r, c, n }); }
  private scene(id: string) { this.all({ t: 'scene', id }); this.holdUntil = this.time + 40; }
  /** The host finished reading: things waiting on dialogue can go now. */
  sceneDone() { this.holdUntil = Math.min(this.holdUntil, this.time + 0.6); }
  private after(sec: number, f: () => void, hold = true) { this.later.push({ at: this.time + sec, f, hold }); }
  private setStep(n: number) {
    if (n <= this.s.step && n !== STEP.free) return;
    this.s.step = n;
    this.save();
  }
  private unlock(beast: number) {
    this.s.unlocked |= 1 << beast;
    this.save();
  }
  private save() { this.onProgress({ step: this.s.step, unlocked: this.s.unlocked, cup: [...this.s.cup], deep: this.s.deep }); }
  /** Start the story (the airship intro is shown on the host's own screen first). */
  begin() { if (this.s.step === 0) this.setStep(STEP.headmaster); }

  // ---------- people ----------
  join(name: string, look: unknown, o: { cls?: number; lvl?: number; robe?: number; beast?: number; kit?: unknown } = {}, bot = false): number {
    const id = this.nextId++;
    const sp = this.world.spawns[id % this.world.spawns.length];
    const cls = Math.max(0, Math.min(CLASSES.length - 1, Math.floor(o.cls ?? 0)));
    const lvl = Math.max(1, Math.min(30, Math.floor(o.lvl ?? 1)));
    const p: P = {
      id, name: String(name || 'Student').slice(0, 16), look: look ? cleanCharacter(look) : randomCharacter(), bot,
      cls, lvl, robe: Math.max(0, Math.floor(o.robe ?? 0)) % ROBES.length, beast: this.okBeast(o.beast ?? -1),
      x: sp[0], y: sp[1], z: sp[2], yaw: Math.PI, hp: 0, down: 0, swing: 0, cd: 0, spCd: 0, shieldUntil: 0, hasteUntil: 0, busy: false,
      hurtAt: -99, body: { x: sp[0], y: sp[1], z: sp[2], vy: 0, ground: true }, ai: null, fin: 0, calmCd: 0,
      house: this.emptiestHouse(), homeCls: cls, pts: 0, beat: -1, bonkUntil: 0,
      kit: cleanKit(o.kit), sp2Cd: 0, cds: CLASSES.map(() => [0, 0]), boons: BOONS.map(() => 0), offers: 0, offer: [], wind: false,
      whirl: 0, whirlT: 0, drumUntil: 0, bigUntil: 0, notes: 0, detour: { side: 1, until: 0 },
    };
    p.hp = this.maxHp(p);
    if (bot) {
      p.ai = { think: 0, tx: p.x, tz: p.z, target: -1, path: 0, stuckT: 0, lastX: p.x, lastZ: p.z, jumpCd: 0, speedK: 0.8 + Math.random() * 0.14, side: (id % 5) - 2 };
      p.beast = Math.random() < 0.6 ? Math.floor(Math.random() * 3) : -1;
    }
    this.players.set(id, p);
    if (!bot) {
      this.send(id, { t: 'welcome', id });
      this.send(id, { t: 'tp', x: p.x, y: p.y, z: p.z, yaw: p.yaw });
      if (this.s.zone === Z.under) p.offers = Math.floor((this.s.floor - 1) * 0.6);
      this.fillBots();
    }
    this.syncPet(p);
    this.sendRoster(true);
    this.sendState(true);
    if (!bot && id !== 0) this.toast(`${p.name} joined the class!`);
    if (!bot) { const h = HOUSES[p.house]; this.toast(`${h.icon} The Sorting Stone says... House ${h.name}!`, id); }
    if (this.s.lesson >= 0) { p.homeCls = p.cls; this.setCls(p, this.s.lesson); p.hp = this.maxHp(p); if (this.s.lesson === 6) p.beat = -1; }
    if (!bot) this.offer(p);
    return id;
  }

  private emptiestHouse() {
    const n = [0, 0, 0, 0];
    for (const q of this.players.values()) n[q.house]++;
    let best = 0;
    for (let i = 1; i < 4; i++) if (n[i] < n[best]) best = i;
    return best;
  }

  private okBeast(b: number) {
    const i = Math.floor(b);
    if (i < 0 || i >= BEASTS.length) return -1;
    if (BEASTS[i].locked && !(this.s.unlocked & (1 << i))) return -1;
    return i;
  }

  leave(id: number) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    this.pets.delete(id);
    this.turrets = this.turrets.filter((t) => t.owner !== id);
    this.toast(`${p.name} left.`);
    this.fillBots();
    this.sendRoster(true);
  }

  /** Bots ("classmates") fill up to botFill students, and step aside when people join. */
  fillBots() {
    const want = Math.max(0, Math.min(MAX_PLAYERS - this.humans(), this.botFill));
    const bots = [...this.players.values()].filter((p) => p.bot);
    while (bots.length > want) { const b = bots.pop()!; this.players.delete(b.id); this.pets.delete(b.id); }
    const used = new Set(bots.map((b) => b.name));
    for (let i = bots.length; i < want; i++) {
      const name = BOT_NAMES.find((n) => !used.has(n)) ?? `Student ${i + 1}`;
      used.add(name);
      this.join(name, null, { cls: Math.floor(Math.random() * CLASSES.length), robe: Math.floor(Math.random() * 8), lvl: 1 + Math.floor(Math.random() * 3) }, true);
    }
    this.sendRoster();
  }

  maxHp(p: P) { return Math.round(classOf(p.cls).hp * lvlBonus(p.lvl) * (1 + 0.2 * p.boons[BOON_IX.heart])); }
  private boon(p: P, id: string) { return p.boons[BOON_IX[id]] ?? 0; }
  /** Has this player picked talent `pick` (1 or 2) in tier 0 or 1 of the class they're playing? */
  private tal(p: P, cls: string, tier: 0 | 1, pick: 1 | 2) { return classOf(p.cls).id === cls && p.kit.t[p.cls * 2 + tier] === pick; }
  private heal(p: P, n: number) { if (!p.down) p.hp = Math.min(this.maxHp(p), p.hp + n); }
  private sendCd(p: P) { if (!p.bot) this.send(p.id, { t: 'cd', q: Math.max(0, p.spCd - this.time), r: Math.max(0, p.sp2Cd - this.time) }); }
  /** Changes class and swaps in that class's own skill timers. */
  private setCls(p: P, c: number) {
    if (p.cls === c) return;
    p.cds[p.cls] = [p.spCd, p.sp2Cd];
    p.cls = c;
    [p.spCd, p.sp2Cd] = p.cds[c];
    p.whirl = 0;
    this.sendCd(p);
  }

  private syncPet(p: P) {
    if (p.beast < 0) { this.pets.delete(p.id); return; }
    const pet = this.pets.get(p.id);
    if (pet) { pet.b = p.beast; return; }
    this.pets.set(p.id, { owner: p.id, b: p.beast, x: p.x + 1, y: p.y, z: p.z + 1, yaw: 0, cd: 0, act: 0, target: -1 });
  }

  sendRoster(force = false) {
    const ps = [...this.players.values()].map((p) => [p.id, p.name, p.look, p.bot ? 1 : 0, p.cls, p.robe, p.beast, p.lvl, p.house] as [number, string, Character, number, number, number, number, number, number]);
    const key = JSON.stringify(ps);
    if (!force && key === this.lastRoster) return;
    this.lastRoster = key;
    this.all({ t: 'roster', ps });
  }
  sendState(force = false) {
    const key = JSON.stringify(this.s);
    if (!force && key === this.lastState) return;
    this.lastState = key;
    this.all({ t: 'state', z: { ...this.s } });
  }

  // ---------- messages ----------
  handle(id: number, m: ToHost) {
    const p = this.players.get(id);
    if (!p) return;
    switch (m.t) {
      case 'p':
        if (![m.x, m.y, m.z, m.yaw].every(Number.isFinite)) return;
        p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw;
        break;
      case 'atk': this.attack(p, m.yaw, m.pitch); break;
      case 'sp': this.special(p, m.yaw, m.pitch, m.fx, m.fz); break;
      case 'sp2': this.special2(p, m.yaw, m.pitch); break;
      case 'kit': p.kit = cleanKit(m.kit); break;
      case 'boon': {
        const i = Math.floor(m.i);
        if (!p.offers || !p.offer.includes(i)) return;
        const frac = p.hp / this.maxHp(p);
        p.boons[i]++; p.offers--; p.offer = [];
        p.hp = Math.round(this.maxHp(p) * frac);
        this.offer(p);
        break;
      }
      case 'use': this.use(p, String(m.id)); break;
      case 'cls': {
        const c = Math.floor(m.cls);
        if (c < 0 || c >= CLASSES.length || c === p.cls) return;
        if (this.s.lesson >= 0) { this.toast(`Everyone plays this lesson as a ${CLASSES[this.s.lesson].name}!`, p.id); this.sendRoster(true); return; }
        const frac = p.hp / this.maxHp(p);
        this.setCls(p, c);
        p.hp = Math.max(1, Math.round(this.maxHp(p) * frac));
        this.fx('poof', p.x, p.y + 1, p.z, 1, CLASSES[c].color === undefined ? 0 : c);
        this.sendRoster();
        if (this.s.step === STEP.class && this.s.zone === Z.academy) { this.setStep(STEP.beast); this.scene('classPicked'); }
        break;
      }
      case 'beast': {
        const b = this.okBeast(m.b);
        if (b < 0) return;
        p.beast = b;
        this.syncPet(p);
        this.sendRoster();
        this.fx('heart', p.x, p.y + 1, p.z);
        if (this.s.step === STEP.beast) { this.setStep(STEP.board); this.scene('beastPicked'); }
        break;
      }
      case 'robe': p.robe = Math.max(0, Math.floor(m.r)) % ROBES.length; this.sendRoster(); break;
      case 'lvl': {
        const frac = p.hp / this.maxHp(p);
        p.lvl = Math.max(1, Math.min(30, Math.floor(m.lvl)));
        p.hp = Math.round(this.maxHp(p) * frac);
        this.sendRoster();
        break;
      }
      case 'busy': p.busy = !!m.on; break;
      case 'fin': this.finish(p); break;
      case 'board': this.board(p, m.act, m.floor); break;
      case 'pet': {
        const pet = this.pets.get(p.id);
        if (pet && d2(pet.x, pet.z, p.x, p.z) < 16) { this.fx('heart', pet.x, pet.y + 0.8, pet.z); pet.act++; }
        break;
      }
      case 'beat':
        if (this.s.lesson === 6 && p.beat < 0 && Number.isFinite(m.score)) {
          p.beat = Math.max(0, Math.min(400, Math.floor(m.score)));
          this.score(p, Math.round(p.beat / 10));
          this.toast(`🎵 ${p.name} kept the beat: ${p.beat} points!`);
        }
        break;
      case 'hi': break;
    }
  }

  // ---------- fighting ----------
  private fighting() { return this.s.zone !== Z.tourney; }

  private dmgOf(p: P, base: number) { return base * lvlBonus(p.lvl) * (1 + 0.15 * this.boon(p, 'sharp')) * (this.time < p.drumUntil ? 1.4 : 1) * (p.kit.m[p.cls] >= 5 ? 1.1 : 1); }

  private attack(p: P, yaw: number, pitch: number) {
    if (p.down || !this.fighting() || !Number.isFinite(yaw)) return;
    const c = classOf(p.cls);
    if (this.time < p.cd - 0.05) return;
    p.cd = this.time + c.atk.cd;
    p.yaw = yaw;
    p.swing++;
    const a = c.atk;
    if (a.kind === 'melee') {
      for (const e of this.enemies.values()) {
        if (e.done) continue;
        const def = ENEMIES[e.k];
        const dx = e.x - p.x, dz = e.z - p.z, dist = Math.hypot(dx, dz);
        if (dist > a.range + def.r || Math.abs(e.y - p.y) > def.h + 1.5) continue;
        if (dist > def.r + 0.6 && Math.abs(angDiff(Math.atan2(dx, dz), yaw)) > (a.arc ?? 1.2)) continue;
        this.hitEnemy(e, this.dmgOf(p, a.dmg), p, dx / (dist || 1), dz / (dist || 1), 2.5);
      }
      this.fx('swing', p.x + Math.sin(yaw) * 1.2, p.y + 1.1, p.z + Math.cos(yaw) * 1.2, a.range, p.id);
    } else {
      const aim = this.autoAim(p, yaw, pitch, a.range);
      const n0 = this.projs.length;
      const chord = this.tal(p, 'bard', 0, 2) && ++p.notes % 4 === 0;
      const dmg = this.dmgOf(p, a.dmg * (this.tal(p, 'inventor', 0, 2) ? 1.3 : 1) * (chord ? 1.6 : 1));
      if (this.tal(p, 'mage', 1, 2) && !this.spellBall()) for (const s of [-1, 1]) this.shoot(p, 'bolt', aim.yaw + s * 0.05, aim.pitch, a.speed ?? 25, dmg * 0.65, 0);
      else this.shoot(p, a.proj ?? 'bolt', aim.yaw, aim.pitch, a.speed ?? 25, dmg, chord ? 3 : 0);
      this.tipArrows(p, n0);
    }
  }

  /** The Ranger's arrow talents, for the shots added since n0. */
  private tipArrows(p: P, n0: number) {
    if (classOf(p.cls).id !== 'ranger') return;
    for (const pr of this.projs.slice(n0)) {
      if (this.tal(p, 'ranger', 0, 1)) pr.pierce = Math.max(pr.pierce ?? 0, 1);
      if (this.tal(p, 'ranger', 0, 2)) pr.burn = true;
      if (this.tal(p, 'ranger', 1, 2)) pr.far = true;
    }
  }

  /** Kid-friendly aim: shots bend toward an enemy close to where you're pointing. */
  private autoAim(p: P, yaw: number, pitch: number, range: number) {
    let best: E | null = null, bestA = 0.3;
    for (const e of this.enemies.values()) {
      if (e.done || ENEMIES[e.k].touch) continue;
      const dx = e.x - p.x, dz = e.z - p.z, dist = Math.hypot(dx, dz);
      if (dist > range) continue;
      const da = Math.abs(angDiff(Math.atan2(dx, dz), yaw));
      if (da < bestA) { bestA = da; best = e; }
    }
    if (this.spellBall()) {
      // Spell Ball: bend toward students from other houses
      let bp: P | null = null;
      for (const q of this.players.values()) {
        if (q.house === p.house || q.down) continue;
        const dx = q.x - p.x, dz = q.z - p.z, dist = Math.hypot(dx, dz);
        if (dist > range) continue;
        const da = Math.abs(angDiff(Math.atan2(dx, dz), yaw));
        if (da < bestA) { bestA = da; bp = q; }
      }
      if (bp) { const dx = bp.x - p.x, dz = bp.z - p.z; return { yaw: Math.atan2(dx, dz), pitch: Math.atan2(bp.y + 1 - (p.y + 1.3), Math.hypot(dx, dz)) }; }
    }
    if (!best) return { yaw, pitch: Math.max(-0.4, Math.min(0.6, pitch)) };
    const def = ENEMIES[best.k];
    const dx = best.x - p.x, dz = best.z - p.z;
    const dy = best.y + def.h * 0.5 - (p.y + 1.3);
    return { yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
  }

  private shoot(p: P, kind: ProjKind, yaw: number, pitch: number, speed: number, dmg: number, splash: number, grav = 0, fuse = 0) {
    const cp = Math.cos(pitch);
    this.projs.push({
      k: PK[kind], x: p.x + Math.sin(yaw) * 0.6, y: p.y + 1.3, z: p.z + Math.cos(yaw) * 0.6,
      vx: Math.sin(yaw) * cp * speed, vy: Math.sin(pitch) * speed, vz: Math.cos(yaw) * cp * speed,
      life: 2.2, team: 0, owner: p.id, dmg, splash, grav, fuse,
    });
    this.fx('shoot', p.x, p.y + 1.3, p.z, 0, p.id, PK[kind]);
  }

  private special(p: P, yaw: number, pitch: number, fx?: number, fz?: number) {
    if (p.down || !Number.isFinite(yaw)) return;
    const c = classOf(p.cls);
    if (this.time < p.spCd - 0.1) return;
    if (!this.fighting() && c.id !== 'racer') return;
    p.spCd = this.time + this.cool(p, c.special.cd);
    p.yaw = yaw;
    p.swing++;
    const n0 = this.projs.length;
    const area = (r: number, dmg: number, push: number) => {
      for (const e of this.enemies.values()) {
        if (e.done) continue;
        const dx = e.x - p.x, dz = e.z - p.z, dist = Math.hypot(dx, dz);
        if (dist < r + ENEMIES[e.k].r) this.hitEnemy(e, this.dmgOf(p, dmg), p, dx / (dist || 1), dz / (dist || 1), push, 1);
      }
    };
    switch (c.id) {
      case 'knight': {
        const R = this.tal(p, 'knight', 0, 2) ? 5.8 : 3.8;
        area(R, 32, 9); p.shieldUntil = this.time + 3; this.fx('bash', p.x, p.y, p.z, R, p.id);
        if (this.tal(p, 'knight', 0, 1)) { this.heal(p, 30); this.fx('heart', p.x, p.y + 1, p.z); }
        break;
      }
      case 'racer': {
        // the dash itself happens on the racer's own screen; here it hurts everything along the way
        const ex = Number.isFinite(fx) ? fx! : p.x + Math.sin(yaw) * 8, ez = Number.isFinite(fz) ? fz! : p.z + Math.cos(yaw) * 8;
        const sx = p.x, sz = p.z;
        if (this.fighting()) for (const e of this.enemies.values()) {
          if (e.done) continue;
          const lx = ex - sx, lz = ez - sz, L2 = lx * lx + lz * lz || 1;
          const k = Math.max(0, Math.min(1, ((e.x - sx) * lx + (e.z - sz) * lz) / L2));
          if (d2(e.x, e.z, sx + lx * k, sz + lz * k) < (1.3 + ENEMIES[e.k].r) ** 2) this.hitEnemy(e, this.dmgOf(p, this.tal(p, 'racer', 0, 1) ? 42 : 24), p, 0, 0, 0, 1);
        }
        this.fx('dash', sx, p.y + 1, sz, 0, p.id);
        break;
      }
      case 'tamer': {
        const pet = this.pets.get(p.id);
        let best: E | null = null, bd = 18 * 18;
        for (const e of this.enemies.values()) { if (e.done || ENEMIES[e.k].touch) continue; const dd = d2(e.x, e.z, p.x, p.z); if (dd < bd) { bd = dd; best = e; } }
        if (pet && best) {
          pet.x = best.x - Math.sin(yaw); pet.z = best.z - Math.cos(yaw); pet.act++;
          const more = this.tal(p, 'tamer', 1, 2) ? this.closest(best.x, best.z, 9, 2, best) : [];
          for (const t of [best, ...more]) { this.fx('pounce', t.x, t.y + 1, t.z, 0, p.id); this.hitEnemy(t, this.dmgOf(p, t === best ? 65 : 45), p, 0, 0, 3, 1); }
        } else { p.spCd = this.time + 0.5; this.toast(pet ? 'No enemy close enough to pounce on!' : 'You need a beast first! Visit Ms. Wren at the stables.', p.id); }
        break;
      }
      case 'builder': {
        const mine = this.turrets.filter((t) => t.owner === p.id);
        if (mine.length >= (this.tal(p, 'builder', 0, 1) ? 3 : 2)) this.turrets = this.turrets.filter((t) => t !== mine[0]);
        const x = p.x + Math.sin(yaw) * 1.6, z = p.z + Math.cos(yaw) * 1.6;
        const y = this.world.floorAt(x, z, p.y + 0.5);
        this.turrets.push({ id: this.nextT++, owner: p.id, x, y: Number.isFinite(y) ? y : p.y, z, yaw, until: this.time + (this.eggGuard() ? 60 : 40), cd: 0.5 });
        this.fx('build', x, p.y, z, 0, p.id);
        break;
      }
      case 'mage':
        {
          const R = this.tal(p, 'mage', 0, 2) && !this.spellBall() ? 9 : 6.2;
          area(R, 50, 6);
          if (this.tal(p, 'mage', 0, 1)) for (const e of this.enemies.values()) if (d2(e.x, e.z, p.x, p.z) < R * R) this.ignite(e, p, 9, 4);
          this.fx('nova', p.x, p.y + 0.3, p.z, R, p.id);
        }
        if (this.spellBall()) for (const q of this.players.values()) if (q.house !== p.house && d2(q.x, q.z, p.x, p.z) < 6.2 ** 2) this.bonk(q, p, p.x, p.z);
        break;
      case 'inventor':
        if (this.tal(p, 'inventor', 0, 1)) for (const s of [-1, 0, 1]) this.shoot(p, 'bomb', yaw + s * 0.32, Math.max(0.25, pitch + 0.35), 13, this.dmgOf(p, 42), 3.4, 18, 1 + s * 0.12);
        else this.shoot(p, 'bomb', yaw, Math.max(0.25, pitch + 0.35), 13, this.dmgOf(p, 70), 4.2, 18, 1.1);
        break;
      case 'bard':
        for (const q of this.players.values()) {
          if (q.down || d2(q.x, q.z, p.x, p.z) > 81) continue;
          this.heal(q, this.tal(p, 'bard', 0, 1) ? 75 : 45);
          q.hasteUntil = this.time + 5;
        }
        if (this.tal(p, 'bard', 1, 2)) for (const e of this.enemies.values()) if (d2(e.x, e.z, p.x, p.z) < 49) this.stun(e, 2.2);
        this.fx('heal', p.x, p.y + 0.3, p.z, 9, p.id);
        break;
      case 'ranger': {
        const aim = this.autoAim(p, yaw, pitch, 45);
        for (let i = -3; i <= 3; i++) this.shoot(p, 'arrow', aim.yaw + i * 0.13, aim.pitch, 44, this.dmgOf(p, 22), 0);
        this.tipArrows(p, n0);
        break;
      }
    }
    for (const pr of this.projs.slice(n0)) pr.sp = true;
    this.sendCd(p);
  }

  private cool(p: P, cd: number) { return cd * 0.85 ** this.boon(p, 'quick'); }

  /** The closest enemies to a spot that can be hit, up to n of them. */
  private closest(x: number, z: number, r: number, n: number, not?: E) {
    return [...this.enemies.values()].filter((e) => e !== not && !e.done && !ENEMIES[e.k].touch && d2(e.x, e.z, x, z) < r * r)
      .sort((a, b) => d2(a.x, a.z, x, z) - d2(b.x, b.z, x, z)).slice(0, n);
  }
  private stun(e: E, secs: number) {
    const def = ENEMIES[e.k];
    if (def.prop) return;
    if (def.boss) { e.slow = Math.max(e.slow, this.time + secs); return; } // bosses only slow down
    e.stun = Math.max(e.stun, this.time + secs);
  }
  private ignite(e: E, by: P, dmg: number, secs: number) {
    if (ENEMIES[e.k].prop) return;
    e.burn = Math.max(e.burn, this.time + secs); e.burnBy = by.id; e.burnDmg = this.dmgOf(by, dmg) / 2;
  }
  /** Lightning from an enemy to n others close by. */
  private zap(from: E, by: P, dmg: number, n: number) {
    for (const t of this.closest(from.x, from.z, 9, n, from)) {
      this.all({ t: 'fx', k: 'zap', x: from.x, y: from.y + 1.2, z: from.z, r: t.x, c: t.y + 1.2, n: t.z });
      this.hitEnemy(t, dmg, by, 0, 0, 0, 2);
    }
  }

  // ---------- second skills (R) ----------
  /** Lessons are about one class's own trick, so second skills only work in the two fighting ones. */
  private skill2On() { return this.fighting() && (this.s.lesson < 0 || this.s.lesson === 0 || this.s.lesson === 3); }

  private special2(p: P, yaw: number, pitch: number) {
    if (p.down || !Number.isFinite(yaw) || !Number.isFinite(pitch) || this.time < p.sp2Cd - 0.1 || !this.skill2On()) return;
    const c = classOf(p.cls);
    p.sp2Cd = this.time + this.cool(p, SKILL2[p.cls].cd);
    p.yaw = yaw;
    p.swing++;
    const aim = this.autoAim(p, yaw, pitch, 20);
    // where a thrown skill lands: on the enemy you're aiming at, or a bit in front of you
    let tx = p.x + Math.sin(yaw) * 7, tz = p.z + Math.cos(yaw) * 7, bd = 20 * 20;
    for (const e of this.enemies.values()) {
      if (ENEMIES[e.k].touch || Math.abs(angDiff(Math.atan2(e.x - p.x, e.z - p.z), yaw)) > 0.5) continue;
      const dd = d2(e.x, e.z, p.x, p.z);
      if (dd < bd) { bd = dd; tx = e.x; tz = e.z; }
    }
    switch (c.id) {
      case 'knight': {
        // bounces from enemy to enemy, a moment apart
        const hit = new Set<number>();
        let fx = p.x, fy = p.y + 1.2, fz = p.z;
        const bounce = (left: number) => {
          const next = this.closest(fx, fz, hit.size ? 10 : 16, 20).find((e) => !hit.has(e.id));
          if (!next || left <= 0) return;
          hit.add(next.id);
          this.all({ t: 'fx', k: 'zap', x: fx, y: fy, z: fz, r: next.x, c: next.y + 1.2, n: next.z });
          fx = next.x; fy = next.y + 1.2; fz = next.z;
          this.stun(next, 1.6);
          this.hitEnemy(next, this.dmgOf(p, 34), p, 0, 0, 1, 1);
          this.after(0.16, () => bounce(left - 1), false);
        };
        if (!this.closest(p.x, p.z, 16, 1).length) { p.sp2Cd = this.time + 0.5; this.toast('No enemy close enough for your shield!', p.id); break; }
        bounce(this.tal(p, 'knight', 1, 1) ? 7 : 4);
        break;
      }
      case 'racer': p.whirl = this.time + (this.tal(p, 'racer', 1, 1) ? 2.4 : 1.5); p.whirlT = 0; break;
      case 'tamer':
        if (!this.pets.has(p.id)) { p.sp2Cd = this.time + 0.5; this.toast('You need a beast first! Visit Ms. Wren at the stables.', p.id); break; }
        p.bigUntil = this.time + (this.tal(p, 'tamer', 1, 1) ? 18 : 9);
        this.fx('howl', p.x, p.y, p.z, 5, p.id);
        break;
      case 'builder':
        for (const s of [-1, 0, 1]) {
          const x = p.x + Math.sin(yaw + s * 0.55) * 3.2, z = p.z + Math.cos(yaw + s * 0.55) * 3.2, y = this.world.floorAt(x, z, p.y + 0.5);
          if (!Number.isFinite(y) || this.world.blocked(x, z, p.y)) continue;
          this.mines.push({ id: this.nextT++, owner: p.id, x, y, z, until: this.time + 40, arm: this.time + 0.5, r: this.tal(p, 'builder', 1, 1) ? 5 : 3, dmg: this.dmgOf(p, 48) });
        }
        this.fx('build', p.x, p.y, p.z, 0, p.id);
        break;
      case 'mage':
        this.fx('frost', tx, p.y, tz, 5.5, p.id);
        for (const e of [...this.enemies.values()]) if (d2(e.x, e.z, tx, tz) < 5.5 ** 2) {
          this.stun(e, this.tal(p, 'mage', 1, 1) ? 4 : 2.5);
          this.hitEnemy(e, this.dmgOf(p, 26), p, 0, 0, 0, 1);
        }
        break;
      case 'inventor': {
        const long = this.tal(p, 'inventor', 1, 1), secs = long ? 3 : 1.8;
        this.wells.push({ owner: p.id, x: tx, y: p.y, z: tz, until: this.time + secs, dmg: this.dmgOf(p, long ? 80 : 50) });
        this.fx('well', tx, p.y, tz, 8, p.id, secs);
        break;
      }
      case 'bard':
        for (const q of this.players.values()) if (!q.down && d2(q.x, q.z, p.x, p.z) < 144) q.drumUntil = this.time + (this.tal(p, 'bard', 1, 1) ? 11 : 6);
        this.fx('drum', p.x, p.y, p.z, 12, p.id);
        break;
      case 'ranger': {
        const n0 = this.projs.length;
        for (const s of this.tal(p, 'ranger', 1, 1) ? [-0.07, 0.07] : [0]) this.shoot(p, 'hawk', aim.yaw + s, aim.pitch, 40, this.dmgOf(p, 90), 0);
        this.tipArrows(p, n0);
        for (const pr of this.projs.slice(n0)) { pr.sp = true; pr.pierce = 99; }
        break;
      }
    }
    this.sendCd(p);
  }

  /** Whirlwinds, mines, gravity gadgets, burst warnings and rings of fire. */
  private tickTricks(dt: number) {
    for (const p of this.players.values()) {
      if (this.time > p.whirl || p.down || this.time < p.whirlT) continue;
      p.whirlT = this.time + 0.25;
      p.swing++;
      const R = this.tal(p, 'racer', 1, 1) ? 4 : 3;
      this.fx('spin', p.x, p.y + 0.6, p.z, R, p.id);
      for (const e of [...this.enemies.values()]) if (Math.hypot(e.x - p.x, e.z - p.z) < R + ENEMIES[e.k].r) this.hitEnemy(e, this.dmgOf(p, 13), p, 0, 0, 0, 1);
    }
    this.mines = this.mines.filter((m) => {
      const by = this.players.get(m.owner);
      if (!by || this.time > m.until) return false;
      if (this.time < m.arm || !this.closest(m.x, m.z, 1.8, 1).length) return true;
      this.fx('boom', m.x, m.y + 0.4, m.z, m.r);
      for (const e of [...this.enemies.values()]) { const dx = e.x - m.x, dz = e.z - m.z, l = Math.hypot(dx, dz) || 1; if (l < m.r + ENEMIES[e.k].r) this.hitEnemy(e, m.dmg, by, dx / l, dz / l, 6, 1); }
      return false;
    });
    this.wells = this.wells.filter((w) => {
      const by = this.players.get(w.owner) ?? null;
      const inside = [...this.enemies.values()].filter((e) => !ENEMIES[e.k].prop && d2(e.x, e.z, w.x, w.z) < 64);
      if (this.time < w.until) {
        for (const e of inside) {
          if (ENEMIES[e.k].boss) continue;
          const dx = w.x - e.x, dz = w.z - e.z, l = Math.hypot(dx, dz);
          if (l < 0.8) continue;
          const st = Math.min(l, 7 * dt), x = e.x + (dx / l) * st, z = e.z + (dz / l) * st;
          if (Number.isFinite(this.world.floorAt(x, z, e.y + 1)) && !this.world.blocked(x, z, e.y, 0.3)) { e.x = x; e.z = z; }
        }
        return true;
      }
      this.fx('boom', w.x, w.y + 0.6, w.z, 4.5);
      for (const e of inside) if (d2(e.x, e.z, w.x, w.z) < 30) this.hitEnemy(e, w.dmg, by, 0, 0, 2, 1);
      return false;
    });
    this.hazards = this.hazards.filter((h) => {
      if (this.time < h.at) return true;
      this.fx('blast', h.x, 0, h.z, h.r);
      for (const p of this.players.values()) if (d2(p.x, p.z, h.x, h.z) < h.r * h.r && p.y < 3) this.hurt(p, h.dmg, h.x, h.z, 6);
      return false;
    });
    this.waves = this.waves.filter((w) => {
      const k = (this.time - w.from) / w.dur;
      if (k >= 1) return false;
      const r = this.waveR(w);
      for (const p of this.players.values()) {
        if (p.down || w.hit.has(p.id) || Math.abs(Math.hypot(p.x - w.x, p.z - w.z) - r) > 0.55) continue;
        if (p.y > 0.55) continue; // jumped it (or standing up on something)
        w.hit.add(p.id);
        this.hurt(p, w.dmg, w.x, w.z, 5);
      }
      return true;
    });
    // cracks in the floor: they burn monsters too, so lure them in
    for (const v of this.world.vents) {
      if (ventState(v, this.time) !== 2) { this.ventHit.delete(v); continue; }
      let hit = this.ventHit.get(v);
      if (!hit) { hit = new Set(); this.ventHit.set(v, hit); }
      for (const p of this.players.values()) if (!hit.has(p) && d2(p.x, p.z, v.x, v.z) < v.r * v.r && p.y < 2) { hit.add(p); this.hurt(p, 14, v.x, v.z, 4); }
      for (const e of [...this.enemies.values()]) if (!hit.has(e) && !ENEMIES[e.k].boss && d2(e.x, e.z, v.x, v.z) < v.r * v.r) { hit.add(e); this.hitEnemy(e, 45, null, 0, 0, 0, 2); }
    }
  }
  private ventHit = new Map<object, Set<object>>();
  /** How big a ring of fire is right now (the drawing grows the same way). */
  private waveR(w: Wave) { return w.r * (0.15 + 0.85 * ((this.time - w.from) / w.dur)); }
  private warnAt(x: number, z: number, r: number, secs: number, dmg: number) {
    this.hazards.push({ x, z, r, at: this.time + secs, dmg });
    this.fx('warn', x, 0, z, r, 0, secs);
  }
  private ringOfFire(x: number, z: number, r: number, dur: number, dmg: number) {
    this.waves.push({ x, z, r, from: this.time, dur, dmg, hit: new Set() });
    this.fx('wave', x, 0, z, r, 0, dur);
  }

  private hitEnemy(e: E, dmg: number, by: P | null, nx: number, nz: number, push: number, kind: 0 | 1 | 2 = 0) {
    if (e.done) return;
    const def = ENEMIES[e.k];
    if (def.touch) return;
    if (this.time < e.wake) e.wake = this.time; // hitting something wakes it up
    if (def.id === 'vesper' && e.hp <= e.max * 0.25) return;
    if (e.guard) { this.fx('guard', e.x, e.y + def.h * 0.6, e.z, def.r); return; }
    if (!def.prop) {
      if (by) {
        if (kind === 1) dmg *= 1 + 0.25 * this.boon(by, 'spell');
        if (kind !== 2 && this.tal(by, 'racer', 1, 2) && Math.abs(angDiff(Math.atan2(by.x - e.x, by.z - e.z), e.yaw)) > 1.9) dmg *= 1.5;
        const old = this.time < e.markT ? e.mark : -1;
        if (kind === 1 && old >= 0 && old !== by.cls) { e.mark = -1; e.markT = 0; e.noMark = this.time + 1; dmg = this.combo(e, def, by, old, dmg); if (e.done) return; }
        else if (kind !== 2 && old < 0 && this.time >= e.noMark) { e.mark = by.cls; e.markT = this.time + 6; }
        if (kind === 0) {
          if (this.boon(by, 'chain') && Math.random() < 0.12 * this.boon(by, 'chain')) this.zap(e, by, this.dmgOf(by, 14), 1);
          if (this.boon(by, 'ember') && Math.random() < 0.15 * this.boon(by, 'ember')) this.ignite(e, by, 9, 3);
        }
      }
      if (this.time < e.frail) dmg *= 1.3;
      if (e.armor) dmg *= 0.3;
    }
    if (e.done) return;
    e.hp -= dmg;
    if (by && !def.boss) e.target = by.id;
    if (push && !def.boss) {
      const k = push / (def.id === 'shadowknight' || def.id === 'guardian' ? 2 : 1);
      const x = e.x + nx * k * 0.25, z = e.z + nz * k * 0.25;
      if (!this.world.blocked(x, z, e.y, def.r) && Number.isFinite(this.world.floorAt(x, z, e.y + 1))) { e.x = x; e.z = z; }
    }
    this.fx('hit', e.x, e.y + def.h * 0.7, e.z, Math.round(dmg), by?.id ?? -1);
    if (def.id === 'vesper' && e.hp <= e.max * 0.25) { e.hp = e.max * 0.25; this.vesperDown(e); return; }
    if (e.hp <= 0) this.killEnemy(e, by);
  }

  /** A skill set off another class's mark. Every mark does its own thing; any combo cracks armor. */
  private combo(e: E, def: EnemyDef, by: P, mark: number, dmg: number) {
    dmg *= 1.6 + 0.35 * this.boon(by, 'combo');
    this.fx('combo', e.x, e.y + def.h * 0.8, e.z, def.r, by.id, mark);
    if (e.armor) { e.armor = false; this.fx('guard', e.x, e.y + 1, e.z, def.r + 1); if (def.boss) this.toast(`${MARKS[mark].icon} ${by.name} cracked the armor!`); }
    switch (mark) {
      case 0: this.stun(e, 1.8); break;
      case 1: this.zap(e, by, dmg * 0.5, 3); break;
      case 2: dmg *= 1.4; break;
      case 3: e.frail = this.time + 7; break;
      case 4: this.fx('blast', e.x, e.y, e.z, 4); for (const t of this.closest(e.x, e.z, 4.2, 12, e)) this.hitEnemy(t, dmg * 0.6, by, 0, 0, 0, 2); break;
      case 5: for (const t of this.closest(e.x, e.z, 8, 12, e)) if (!ENEMIES[t.k].boss && !ENEMIES[t.k].prop) {
        const dx = e.x - t.x, dz = e.z - t.z, l = Math.hypot(dx, dz) || 1, m = Math.max(0, l - 1.6), x = t.x + (dx / l) * m, z = t.z + (dz / l) * m;
        if (Number.isFinite(this.world.floorAt(x, z, t.y + 1)) && !this.world.blocked(x, z, t.y, 0.3)) { t.x = x; t.z = z; }
      } break;
      case 6: for (const q of this.players.values()) this.heal(q, 14 * lvlBonus(by.lvl)); break;
      case 7: e.slow = this.time + 4; break;
    }
    return dmg;
  }

  private killEnemy(e: E, by: P | null = null) {
    const def = ENEMIES[e.k];
    if (e.done) return;
    e.done = true;
    this.enemies.delete(e.id);
    this.fx(def.prop ? 'poof' : 'ko', e.x, e.y + def.h * 0.5, e.z, def.boss ? 4 : 1, by?.id ?? -1, e.k);
    this.all({ t: 'xp', n: def.xp });
    if (by) {
      if (this.boon(by, 'sip')) this.heal(by, 6 * this.boon(by, 'sip') * lvlBonus(by.lvl));
      if (this.tal(by, 'racer', 0, 2)) { by.spCd = this.time; this.sendCd(by); }
      if (this.tal(by, 'inventor', 1, 2) && by.spCd > this.time) { by.spCd -= 2; this.sendCd(by); }
    }
    if (e.aff === 5) for (let i = 0; i < 3; i++) { const s = this.spawn(e.k, e.x + Math.sin(i * 2.1) * 1.2, e.z + Math.cos(i * 2.1) * 1.2, 0.5, e.y); s.hp = s.max = Math.max(1, Math.round(s.max * 0.5)); s.armor = false; }
    if (e.aff === 1) this.warnAt(e.x, e.z, 4, 1, 22);
    if (this.s.zone === Z.under) { if (def.boss) this.bossBeaten(def); }
    else if (def.id === 'colossus') this.colossusDown();
    if (this.s.lesson >= 0 && by) this.lessonKill(e, def, by);
  }

  private hurt(p: P, dmg: number, fromX: number, fromZ: number, push = 5) {
    if (p.down || p.busy) return;
    if (this.time < p.shieldUntil) dmg *= 0.5;
    if (this.s.zone === Z.under) dmg *= floorDmg(this.s.floor);
    dmg *= 0.88 ** this.boon(p, 'skin') * (this.tal(p, 'knight', 1, 2) ? 0.8 : 1);
    if (this.boon(p, 'thorn')) for (const e of this.closest(fromX, fromZ, 2.5, 2)) this.hitEnemy(e, this.dmgOf(p, 14 * this.boon(p, 'thorn')), p, 0, 0, 0, 2);
    if (p.hp <= dmg && this.boon(p, 'wind') && !p.wind) {
      p.wind = true; p.hp = this.maxHp(p) * Math.min(1, 0.4 * this.boon(p, 'wind')) + dmg;
      this.fx('heal', p.x, p.y, p.z, 3, p.id); this.toast('🍃 Second Wind! You stay on your feet.', p.id);
    }
    p.hp -= dmg;
    p.hurtAt = this.time;
    this.fx('hurt', p.x, p.y + 1.2, p.z, Math.round(dmg), p.id);
    const dx = p.x - fromX, dz = p.z - fromZ, l = Math.hypot(dx, dz) || 1;
    if (push) {
      if (p.bot) { p.body.vy = 4; p.body.ground = false; p.ai!.tx = p.x + dx / l * 3; }
      else this.send(p.id, { t: 'kb', vx: (dx / l) * push, vy: 3.5, vz: (dz / l) * push });
    }
    if (p.hp <= 0) {
      p.hp = 0;
      p.down = this.time + RESPAWN;
      this.fx('ko', p.x, p.y + 1, p.z, 1, p.id, -1);
      this.toast(`${p.name} was knocked out! Back in ${RESPAWN} seconds.`);
    }
  }

  private respawnPoint(): [number, number, number] {
    const w = this.world;
    if (this.s.zone === Z.ruins) return this.s.stage >= 3 ? [0, 0, -72] : this.s.stage >= 1 ? [0, 0, -30] : w.spawns[0];
    if (this.s.zone === Z.siege) return [Math.random() * 4 - 2, 0.2, 6];
    return w.spawns[Math.floor(Math.random() * w.spawns.length)];
  }

  private place(p: P, x: number, y: number, z: number, yaw = p.yaw) {
    p.x = x; p.y = y; p.z = z; p.yaw = yaw;
    p.body = { x, y, z, vy: 0, ground: true };
    if (!p.bot) this.send(p.id, { t: 'tp', x, y, z, yaw });
    const pet = this.pets.get(p.id);
    if (pet) { pet.x = x + 1; pet.y = y; pet.z = z + 1; }
  }

  // ---------- enemies ----------
  private spawn(kind: number, x: number, z: number, wakeIn = 0.6, y?: number) {
    const def = ENEMIES[kind];
    const n = Math.max(1, this.players.size);
    const mult = def.boss ? 0.5 + 0.5 * n : 0.6 + 0.2 * n;
    const hp = Math.round(def.hp * mult * (def.id === 'colossus' ? 1.85 : def.id === 'vesper' ? 1.75 : 1) * (this.s.zone === Z.under ? floorHp(this.s.floor) : 1));
    const fy = y ?? this.world.floorAt(x, z, 30);
    const e: E = { id: this.nextE++, k: kind, x, y: Number.isFinite(fy) ? fy : 0, z, yaw: 0, hp, max: hp, cd: 1, atk: 0, target: -1, wake: this.time + wakeIn, state: 0, stateT: 0, skill: this.time + 4, skill2: this.time + 7, stun: 0, done: false, mark: -1, markT: 0, noMark: 0, burn: 0, burnT: 0, burnBy: -1, burnDmg: 0, slow: 0, frail: 0, armor: def.id === 'husk' || def.id === 'warden', aff: 0, guard: false, phase: 0, ax: 0, az: 0 };
    this.enemies.set(e.id, e);
    this.fx('spawn', e.x, e.y, e.z, def.r, -1, kind);
    return e;
  }

  private spawnRing(kind: number, cx: number, cz: number, count: number, r: number, wake = 0.8) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, rr = r * (0.4 + Math.random() * 0.6);
      let x = cx + Math.sin(a) * rr, z = cz + Math.cos(a) * rr;
      if (!Number.isFinite(this.world.floorAt(x, z, 30)) || this.world.blocked(x, z, 0, 0.6)) { x = cx; z = cz; }
      this.spawn(kind, x, z, wake + Math.random() * 0.6);
    }
  }

  private targetOf(e: E, def: EnemyDef): { x: number; y: number; z: number; p: P | null } | null {
    const siege = this.s.zone === Z.siege || this.eggGuard();
    // on the Practice Grounds the training golems can see the whole field
    const far = def.boss || this.s.zone === Z.under || (this.s.zone === Z.grounds && !siege);
    let best: P | null = null, bd = (far ? 60 : siege ? 7 : 20) ** 2;
    const cur = this.players.get(e.target);
    if (cur && !cur.down && !cur.busy && d2(cur.x, cur.z, e.x, e.z) < (far ? 60 : 24) ** 2) return { x: cur.x, y: cur.y, z: cur.z, p: cur };
    for (const p of this.players.values()) {
      if (p.down || p.busy) continue;
      const dd = d2(p.x, p.z, e.x, e.z);
      if (dd < bd) { bd = dd; best = p; }
    }
    if (best) { e.target = best.id; return { x: best.x, y: best.y, z: best.z, p: best }; }
    e.target = -1;
    if (siege && def.id !== 'vesper') return { x: 0, y: 1, z: 0, p: null }; // the Heartstone
    return null;
  }

  private moveEnemy(e: E, def: EnemyDef, tx: number, tz: number, speed: number, dt: number, stopAt: number) {
    const dx = tx - e.x, dz = tz - e.z, dist = Math.hypot(dx, dz);
    e.yaw = Math.atan2(dx, dz);
    if (dist <= stopAt) return;
    if (this.time < e.slow) speed *= def.boss ? 0.65 : 0.45;
    if (e.aff === 2) speed *= 1.5;
    const st = Math.min(dist - stopAt, speed * dt);
    const nx = e.x + (dx / dist) * st, nz = e.z + (dz / dist) * st;
    const ok = (x: number, z: number) => (def.flies || !this.world.blocked(x, z, e.y, def.r * 0.8)) && Number.isFinite(this.world.floorAt(x, z, e.y + 2));
    if (ok(nx, nz)) { e.x = nx; e.z = nz; }
    else if (ok(nx, e.z)) e.x = nx;
    else if (ok(e.x, nz)) e.z = nz;
    const f = this.world.floorAt(e.x, e.z, e.y + 2);
    if (Number.isFinite(f)) {
      const want = def.flies ? f + (def.id === 'vesper' ? 1.6 : 0.35) + Math.sin(this.time * 2 + e.id) * 0.15 : f;
      e.y += (want - e.y) * Math.min(1, dt * 8);
    }
  }

  private tickEnemies(dt: number) {
    const list = [...this.enemies.values()];
    for (const e of list) {
      if (e.done) continue;
      const def = ENEMIES[e.k];
      if (this.time < e.burn && this.time > e.burnT) { e.burnT = this.time + 0.5; this.hitEnemy(e, e.burnDmg, this.players.get(e.burnBy) ?? null, 0, 0, 0, 2); if (e.done) continue; }
      if (this.time < e.wake || this.time < this.holdUntil) continue;
      if (e.stun > this.time) continue;
      if (def.id === 'friend') { this.friendAI(e, def, dt); continue; }
      if (def.id === 'warden') { this.wardenAI(e, def, dt); continue; }
      if (def.id === 'flame') { this.flameAI(e, def, dt); continue; }
      if (def.id === 'cinderling' && this.cinderAI(e, def, dt)) continue;
      if (def.id === 'ashmage') { this.mageAI(e, def, dt); continue; }
      // bosses' special moves
      if (def.id === 'colossus') { this.colossusAI(e, dt); continue; }
      if (def.id === 'vesper') { this.vesperAI(e, dt); continue; }
      if (def.id === 'critter') { this.critterAI(e, def, dt); continue; }
      if (def.prop) { if (def.touch) e.yaw += dt * 1.5; continue; }
      const tg = this.targetOf(e, def);
      if (!tg) continue;
      const reach = tg.p ? def.range + 0.3 : def.range + 1.6;
      this.moveEnemy(e, def, tg.x, tg.z, def.speed, dt, reach * 0.8);
      if (Math.hypot(tg.x - e.x, tg.z - e.z) <= reach && this.time > e.cd) {
        e.cd = this.time + def.cd;
        e.atk++;
        if (tg.p) this.hurt(tg.p, def.dmg * (e.aff ? 1.4 : 1), e.x, e.z);
        else this.hurtHeart(def.dmg);
      }
    }
    // keep them from piling into one spot
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if ((ENEMIES[a.k].prop && ENEMIES[a.k].id !== 'critter') || (ENEMIES[b.k].prop && ENEMIES[b.k].id !== 'critter')) continue;
      const ra = ENEMIES[a.k].r, rb = ENEMIES[b.k].r;
      const dx = b.x - a.x, dz = b.z - a.z, dd = Math.hypot(dx, dz), min = ra + rb;
      if (dd > 0.01 && dd < min) {
        const push = (min - dd) * 0.5;
        const ux = dx / dd, uz = dz / dd;
        if (!ENEMIES[a.k].boss) { a.x -= ux * push; a.z -= uz * push; }
        if (!ENEMIES[b.k].boss) { b.x += ux * push; b.z += uz * push; }
      }
    }
  }

  private colossusAI(e: E, dt: number) {
    const def = ENEMIES[e.k];
    const tg = this.targetOf(e, def);
    if (e.state === 1) {
      // winding up a slam: the red ring is showing
      if (this.time >= e.stateT) {
        e.state = 0;
        this.fx('slam', e.x, e.y, e.z, 7);
        for (const p of this.players.values()) if (!p.down && d2(p.x, p.z, e.x, e.z) < 49 && p.y - e.y < 1.6) this.hurt(p, 34, e.x, e.z, 11);
        e.cd = this.time + 1.2;
      }
      return;
    }
    if (!tg) return;
    this.moveEnemy(e, def, tg.x, tg.z, def.speed * (e.hp < e.max * 0.5 ? 1.35 : 1), dt, def.range * 0.8);
    if (this.time > e.skill) {
      e.skill = this.time + (e.hp < e.max * 0.5 ? 5.5 : 7.5);
      e.state = 1; e.stateT = this.time + 1.5; e.atk++;
      this.fx('warn', e.x, e.y, e.z, 7, 15);
      return;
    }
    if (this.time > e.skill2) {
      // throw a boulder at someone
      e.skill2 = this.time + 4.5;
      const targets = [...this.players.values()].filter((p) => !p.down && !p.busy);
      const p = targets[Math.floor(Math.random() * targets.length)];
      if (p) {
        const dx = p.x - e.x, dz = p.z - e.z, dist = Math.hypot(dx, dz) || 1, tt = Math.max(0.7, dist / 17);
        this.projs.push({ k: PK.rock, x: e.x, y: e.y + 6, z: e.z, vx: dx / tt, vy: (p.y + 1 - (e.y + 6)) / tt + 9 * tt, vz: dz / tt, life: 4, team: 1, owner: e.id, dmg: 20, splash: 2.4, grav: 18, fuse: 0 });
        e.atk++;
      }
    }
    if (tg.p && Math.hypot(tg.x - e.x, tg.z - e.z) <= def.range + 0.5 && this.time > e.cd) {
      e.cd = this.time + def.cd; e.atk++;
      this.hurt(tg.p, def.dmg, e.x, e.z, 9);
    }
  }

  // ---------- the Ember Hall's monsters ----------
  /** Runs at you, fizzes, then pops. The pop hurts other monsters too. Returns true while it's fizzing. */
  private cinderAI(e: E, def: EnemyDef, dt: number) {
    if (e.state === 1) {
      if (this.time < e.stateT) return true;
      this.fx('blast', e.x, e.y, e.z, 2.8);
      for (const p of this.players.values()) if (d2(p.x, p.z, e.x, e.z) < 7.8 && Math.abs(p.y - e.y) < 2) this.hurt(p, def.dmg, e.x, e.z, 7);
      const near = this.closest(e.x, e.z, 2.8, 10, e);
      this.killEnemy(e);
      for (const t of near) this.hitEnemy(t, 40, null, 0, 0, 3, 2);
      return true;
    }
    const tg = this.targetOf(e, def);
    if (!tg) return true;
    this.moveEnemy(e, def, tg.x, tg.z, def.speed, dt, 0.9);
    if (Math.hypot(tg.x - e.x, tg.z - e.z) < 1.7) { e.state = 1; e.stateT = this.time + 0.65; e.atk++; this.fx('warn', e.x, e.y, e.z, 2.8, 0, 0.65); }
    return true;
  }

  private mageAI(e: E, def: EnemyDef, dt: number) {
    const tg = this.targetOf(e, def);
    if (!tg) return;
    const dx = tg.x - e.x, dz = tg.z - e.z, dist = Math.hypot(dx, dz) || 1;
    if (dist < 6) this.moveEnemy(e, def, e.x - dx, e.z - dz, def.speed, dt, 0);
    else this.moveEnemy(e, def, tg.x, tg.z, def.speed, dt, 10);
    e.yaw = Math.atan2(dx, dz);
    if (this.time > e.cd && dist < def.range + 2) {
      e.cd = this.time + def.cd; e.atk++;
      for (const off of e.aff ? [-0.25, 0, 0.25] : [0]) this.emberShot(e, e.yaw + off, 11, (tg.y + 1 - (e.y + 1.4)) / dist, def.dmg);
    }
  }
  private emberShot(e: E, yaw: number, sp: number, slope: number, dmg: number) {
    this.projs.push({ k: PK.ember, x: e.x, y: e.y + 1.4, z: e.z, vx: Math.sin(yaw) * sp, vy: slope * sp, vz: Math.cos(yaw) * sp, life: 2.6, team: 1, owner: e.id, dmg, splash: 0, grav: 0, fuse: 0 });
  }

  /** Red circles under everyone (and a few random ones) that burst a moment later. */
  private fireRain(e: E, extra: number, dmg: number) {
    const R = (this.world.points.edge?.[0] ?? 20) - 3;
    for (const p of this.players.values()) if (!p.down && !p.busy) this.warnAt(p.x, p.z, 2.6, 1.4, dmg);
    for (let i = 0; i < extra; i++) { const a = Math.random() * Math.PI * 2, d = Math.random() * R; this.warnAt(Math.sin(a) * d, Math.cos(a) * d, 2.6, 1.4 + Math.random() * 0.8, dmg); }
    e.atk++;
  }

  /** The Cinder Warden: slams, charges in a straight line and calls down fire. Its armor grows back twice. */
  private wardenAI(e: E, def: EnemyDef, dt: number) {
    const frac = e.hp / e.max;
    if ((e.phase === 0 && frac < 0.66) || (e.phase === 1 && frac < 0.33)) {
      e.phase++; e.armor = true;
      this.fx('guard', e.x, e.y + 2, e.z, 3);
      this.toast('🛡️ The Warden\'s armor hardens! A combo will crack it.');
      this.spawnRing(EN.cinderling, e.x, e.z, 3, 5, 0.8);
    }
    if (e.state === 1) {
      if (this.time < e.stateT) return;
      e.state = 0; e.cd = this.time + 1;
      this.fx('slam', e.x, e.y, e.z, 6);
      for (const p of this.players.values()) if (!p.down && d2(p.x, p.z, e.x, e.z) < 36 && p.y - e.y < 1.4) this.hurt(p, 26, e.x, e.z, 10);
      return;
    }
    if (e.state === 3) {
      if (this.time < e.stateT) return;
      // the charge itself: fast, and it hits whoever stayed in the line
      const dx = e.ax - e.x, dz = e.az - e.z, l = Math.hypot(dx, dz);
      const st = Math.min(l, 24 * dt);
      if (l > 0.3) { e.x += (dx / l) * st; e.z += (dz / l) * st; e.yaw = Math.atan2(dx, dz); }
      for (const p of this.players.values()) if (!p.down && this.time > p.bonkUntil && d2(p.x, p.z, e.x, e.z) < 5.5 && p.y - e.y < 2.5) { p.bonkUntil = this.time + 1; this.hurt(p, 24, e.x, e.z, 11); }
      if (l < 0.6 || this.time > e.stateT + 1.4) { e.state = 0; e.cd = this.time + 1.2; this.fx('blast', e.x, e.y, e.z, 3); }
      return;
    }
    const tg = this.targetOf(e, def);
    if (!tg) return;
    this.moveEnemy(e, def, tg.x, tg.z, def.speed * (e.phase ? 1.2 : 1), dt, def.range * 0.8);
    const dist = Math.hypot(tg.x - e.x, tg.z - e.z);
    if (this.time > e.skill) {
      e.skill = this.time + 6 - e.phase; e.atk++;
      if (dist < 6) { e.state = 1; e.stateT = this.time + 1.3; this.fx('warn', e.x, e.y, e.z, 6, 0, 1.3); }
      else {
        const R = (this.world.points.edge?.[0] ?? 20) - 3, ux = (tg.x - e.x) / dist, uz = (tg.z - e.z) / dist;
        let l = 0;
        while (l < dist + 4 && Math.hypot(e.x + ux * (l + 1), e.z + uz * (l + 1)) < R && !this.world.blocked(e.x + ux * (l + 1), e.z + uz * (l + 1), e.y, 0.8)) l++;
        e.ax = e.x + ux * l; e.az = e.z + uz * l; e.yaw = Math.atan2(ux, uz);
        e.state = 3; e.stateT = this.time + 1.1;
        for (let k = 1.5; k < l + 1; k += 2.6) this.fx('warn', e.x + ux * k, e.y, e.z + uz * k, 1.8, 0, 1.1);
      }
      return;
    }
    if (this.time > e.skill2) { e.skill2 = this.time + 8.5 - e.phase; this.fireRain(e, 3 + e.phase * 2, 16); }
    if (tg.p && dist <= def.range + 0.5 && this.time > e.cd) { e.cd = this.time + def.cd; e.atk++; this.hurt(tg.p, def.dmg, e.x, e.z, 8); }
  }

  /** The First Flame: rings of fire to jump over, spirals of sparks, fire rain, and twice it splits into Living Sparks. */
  private flameAI(e: E, def: EnemyDef, dt: number) {
    const frac = e.hp / e.max;
    if ((e.phase === 0 && frac < 0.66) || (e.phase === 1 && frac < 0.33)) {
      e.phase++; e.guard = true; e.state = 0;
      this.toast('🔥 The First Flame splits! Put out the Living Sparks to hurt it again.');
      this.spawnRing(EN.wisp, 0, 0, 3 + Math.floor(this.players.size / 3), 9, 1);
    }
    if (e.guard && !this.count('wisp')) { e.guard = false; this.toast('It\'s small again. Now!'); e.slow = this.time + 4; }
    if (this.time > e.skill) {
      e.skill = this.time + (e.phase === 2 ? 5 : 6.5); e.atk++;
      const n = 1 + e.phase;
      for (let i = 0; i < n; i++) this.after(i * 1.1, () => { if (!e.done) this.ringOfFire(e.x, e.z, 26, 3.4, 15); }, false);
    }
    if (this.time > e.skill2) { e.skill2 = this.time + 9 - e.phase; this.fireRain(e, 3 + e.phase * 2, 16); }
    // sparks in a slow spiral
    if (this.time > e.stateT) {
      e.stateT = this.time + (e.guard ? 1.1 : 0.42);
      e.ax += 0.55;
      for (const off of e.phase ? [0, Math.PI] : [0]) this.emberShot(e, e.ax + off, 7.5, -0.05, 9);
    }
    const tg = this.targetOf(e, def);
    if (!tg) return;
    this.moveEnemy(e, def, tg.x, tg.z, def.speed * (e.guard ? 0.4 : 1), dt, 5);
    if (tg.p && Math.hypot(tg.x - e.x, tg.z - e.z) < def.range && this.time > e.cd) { e.cd = this.time + def.cd; this.hurt(tg.p, def.dmg, e.x, e.z, 8); }
  }

  /** Vesper on your side: circles the fight and shoots at whatever is closest. */
  private friendAI(e: E, def: EnemyDef, dt: number) {
    const t = this.closest(e.x, e.z, 40, 6).find((x) => !x.guard);
    if (!t) return;
    const a = this.time * 0.4, R = (this.world.points.edge?.[0] ?? 20) * 0.6;
    this.moveEnemy(e, def, Math.sin(a) * R, Math.cos(a) * R, def.speed, dt, 0.3);
    const dx = t.x - e.x, dz = t.z - e.z, dist = Math.hypot(dx, dz) || 1;
    e.yaw = Math.atan2(dx, dz);
    if (this.time > e.cd) {
      e.cd = this.time + def.cd; e.atk++;
      const lvl = Math.max(1, ...[...this.players.values()].map((p) => p.lvl));
      this.projs.push({ k: PK.orb, x: e.x, y: e.y + 1.4, z: e.z, vx: (dx / dist) * 20, vy: ((t.y + ENEMIES[t.k].h * 0.5 - e.y - 1.4) / dist) * 20, vz: (dz / dist) * 20, life: 2.4, team: 0, owner: -9, dmg: 34 * lvlBonus(lvl), splash: 0, grav: 0, fuse: 0 });
    }
  }

  /** Bots get out of red circles and off glowing cracks. */
  private dodge(p: P): [number, number] | null {
    const from = (x: number, z: number): [number, number] => { const dx = p.x - x, dz = p.z - z, l = Math.hypot(dx, dz); return l > 0.2 ? [dx / l, dz / l] : [1, 0]; };
    for (const h of this.hazards) if (d2(p.x, p.z, h.x, h.z) < (h.r + 0.7) ** 2) return from(h.x, h.z);
    for (const v of this.world.vents) if (ventState(v, this.time) && d2(p.x, p.z, v.x, v.z) < (v.r + 0.7) ** 2) return from(v.x, v.z);
    for (const e of this.enemies.values()) if (e.state === 1 && this.time < e.stateT && ['cinderling', 'warden', 'colossus'].includes(ENEMIES[e.k].id)) {
      const r = ENEMIES[e.k].id === 'cinderling' ? 3 : 7.2;
      if (d2(p.x, p.z, e.x, e.z) < r * r) return from(e.x, e.z);
    }
    return null;
  }

  private vesperAI(e: E, dt: number) {
    const def = ENEMIES[e.k];
    if (e.state === 2) return; // beaten, talking
    const tg = this.targetOf(e, def);
    if (!tg) return;
    const dist = Math.hypot(tg.x - e.x, tg.z - e.z);
    // stays a little way off and shoots shadow orbs; dashes away when you get close
    if (dist < 5 && this.time > e.stateT) {
      e.stateT = this.time + 5;
      const a = Math.random() * Math.PI * 2;
      const nx = Math.sin(a) * 14, nz = Math.cos(a) * 14;
      this.fx('poof', e.x, e.y + 1, e.z, 1.5);
      e.x = nx; e.z = nz;
      this.fx('poof', e.x, e.y + 1, e.z, 1.5);
    } else this.moveEnemy(e, def, tg.x, tg.z, def.speed, dt, 7);
    if (this.time > e.cd) {
      e.cd = this.time + (e.hp < e.max * 0.6 ? 1.6 : 2.2);
      e.atk++;
      const base = Math.atan2(tg.x - e.x, tg.z - e.z);
      const dy = (tg.y + 1.1) - (e.y + 1.4);
      for (const off of [-0.22, 0, 0.22]) {
        const sp = 13;
        this.projs.push({ k: PK.orb, x: e.x, y: e.y + 1.4, z: e.z, vx: Math.sin(base + off) * sp, vy: (dy / Math.max(1, dist)) * sp, vz: Math.cos(base + off) * sp, life: 3, team: 1, owner: e.id, dmg: 12, splash: 0, grav: 0, fuse: 0 });
      }
    }
    if (this.time > e.skill) {
      e.skill = this.time + 13;
      this.toast('Vesper calls more shadows!');
      this.spawnRing(EN.shade, e.x, e.z, 2 + Math.floor(this.players.size / 3), 4, 0.6);
    }
  }

  private hurtHeart(dmg: number) {
    if ((this.s.zone !== Z.siege && !this.eggGuard()) || this.s.heart <= 0) return;
    this.s.heart = Math.max(0, this.s.heart - dmg);
    if (Math.random() < 0.3) this.fx('hit', 0, 2.5, 0, Math.round(dmg), -2);
    if (this.eggGuard()) {
      if (this.s.heart <= 0) { this.toast('🥚 Crack! The Golden Egg broke... but look, it was a chocolate one. Lesson over!'); this.endLesson(false); }
      return;
    }
    if (this.s.heart <= 0) {
      this.toast('The Heartstone cracked! The teachers patch it up... try again!');
      for (const e of this.enemies.values()) this.fx('poof', e.x, e.y + 1, e.z, 1);
      this.enemies.clear();
      this.projs = this.projs.filter((p) => p.team === 0);
      this.after(4, () => { this.s.heart = this.s.heartMax; this.s.wave = 0; this.s.boss = -1; this.waveAt = this.time + 3; if (this.s.step === STEP.vesper) this.s.step = STEP.siege; });
    }
  }

  // ---------- shots ----------
  private tickProjs(dt: number) {
    const keep: Proj[] = [];
    for (const pr of this.projs) {
      pr.life -= dt;
      pr.vy -= pr.grav * dt;
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
      let hit = false;
      if (pr.fuse > 0) {
        pr.fuse -= dt;
        const f = this.world.floorAt(pr.x, pr.z, pr.y + 0.3);
        if (pr.y <= f + 0.15) { pr.y = f + 0.15; pr.vx *= 0.6; pr.vz *= 0.6; pr.vy = Math.abs(pr.vy) * 0.3; }
        if (pr.fuse <= 0) hit = true;
      } else if (pr.team === 0) {
        if (this.spellBall()) {
          const by = this.players.get(pr.owner);
          for (const q of this.players.values()) {
            if (!by || q.house === by.house || q.down) continue;
            if (d2(pr.x, pr.z, q.x, q.z) < 0.8 ** 2 && pr.y > q.y - 0.2 && pr.y < q.y + PLAYER_H + 0.2) { this.bonk(q, by, pr.x - pr.vx, pr.z - pr.vz); hit = true; break; }
          }
        }
        if (!hit) for (const e of this.enemies.values()) {
          const def = ENEMIES[e.k];
          if (def.touch || pr.hit?.has(e.id)) continue;
          if (d2(pr.x, pr.z, e.x, e.z) < (def.r + 0.45) ** 2 && pr.y > e.y - 0.3 && pr.y < e.y + def.h + 0.3) {
            const by = this.players.get(pr.owner) ?? null;
            const far = pr.far && by && d2(by.x, by.z, e.x, e.z) > 196 ? 1.4 : 1;
            if (pr.slow) e.slow = this.time + 2;
            if (pr.burn && by) this.ignite(e, by, 8, 3);
            if (!pr.splash) this.hitEnemy(e, pr.dmg * far, by, pr.vx / 30, pr.vz / 30, 1, pr.sp ? 1 : pr.k === PK.turret ? 2 : 0);
            if (pr.pierce) { pr.pierce--; (pr.hit ??= new Set()).add(e.id); continue; }
            hit = true;
            break;
          }
        }
      } else {
        for (const p of this.players.values()) {
          if (p.down || p.busy) continue;
          if (d2(pr.x, pr.z, p.x, p.z) < 0.75 ** 2 && pr.y > p.y - 0.2 && pr.y < p.y + PLAYER_H + 0.2) {
            if (!pr.splash) this.hurt(p, pr.dmg, pr.x - pr.vx, pr.z - pr.vz, 4);
            hit = true;
            break;
          }
        }
        if (!hit && this.s.zone === Z.siege && d2(pr.x, pr.z, 0, 0) < 2.6 && pr.y < 4) { this.hurtHeart(pr.dmg); hit = true; }
      }
      if (!hit && pr.fuse <= 0 && this.world.solid(pr.x, pr.y, pr.z)) hit = true;
      if (!hit && pr.fuse <= 0 && pr.k === PK.rock && pr.y < this.world.floorAt(pr.x, pr.z, pr.y + 1)) hit = true;
      if (hit && pr.splash) {
        this.fx('boom', pr.x, pr.y, pr.z, pr.splash);
        if (pr.team === 0) {
          const by = this.players.get(pr.owner) ?? null;
          for (const e of [...this.enemies.values()]) {
            const dd = Math.hypot(e.x - pr.x, e.z - pr.z);
            if (dd < pr.splash + ENEMIES[e.k].r && !ENEMIES[e.k].touch) this.hitEnemy(e, pr.dmg * (1 - (dd / (pr.splash + 2)) * 0.5), by, (e.x - pr.x) / (dd || 1), (e.z - pr.z) / (dd || 1), 6, pr.sp ? 1 : 0);
          }
        } else for (const p of this.players.values()) if (Math.hypot(p.x - pr.x, p.z - pr.z) < pr.splash && Math.abs(p.y - pr.y) < 2.5) this.hurt(p, pr.dmg, pr.x, pr.z, 7);
      }
      if (!hit && pr.life > 0 && pr.y > -30) keep.push(pr);
    }
    this.projs = keep;
  }

  // ---------- turrets and beasts ----------
  private tickTurrets() {
    this.turrets = this.turrets.filter((t) => t.until > this.time && this.players.has(t.owner));
    for (const t of this.turrets) {
      const o = this.players.get(t.owner);
      if (o && this.tal(o, 'builder', 1, 2)) for (const q of this.players.values()) if (d2(q.x, q.z, t.x, t.z) < 36) this.heal(q, 0.1);
      if (this.time < t.cd) continue;
      let best: E | null = null, bd = 17 * 17;
      for (const e of this.enemies.values()) { if (ENEMIES[e.k].prop) continue; const dd = d2(e.x, e.z, t.x, t.z); if (dd < bd && this.time >= e.wake) { bd = dd; best = e; } }
      if (!best) continue;
      t.cd = this.time + 0.7;
      const def = ENEMIES[best.k];
      t.yaw = Math.atan2(best.x - t.x, best.z - t.z);
      const dist = Math.sqrt(bd) || 1;
      const owner = this.players.get(t.owner)!;
      const dy = best.y + def.h * 0.5 - (t.y + 1.1);
      this.projs.push({ k: PK.turret, x: t.x, y: t.y + 1.1, z: t.z, vx: Math.sin(t.yaw) * 36, vy: (dy / dist) * 36, vz: Math.cos(t.yaw) * 36, life: 1.2, team: 0, owner: t.owner, dmg: this.dmgOf(owner, 14), splash: 0, grav: 0, fuse: 0, slow: this.tal(owner, 'builder', 0, 2) });
    }
  }

  private tickPets(dt: number) {
    for (const pet of this.pets.values()) {
      const p = this.players.get(pet.owner);
      if (!p) continue;
      const b = BEASTS[pet.b], size = p.kit.b[pet.b], big = this.time < p.bigUntil;
      let tx = p.x - Math.sin(p.yaw) * 1.6 + Math.cos(p.yaw) * 1.1, tz = p.z - Math.cos(p.yaw) * 1.6 - Math.sin(p.yaw) * 1.1;
      let goal: E | null = null;
      if (this.fighting() && !p.down) {
        let bd = 10 * 10;
        for (const e of this.enemies.values()) { if (this.time < e.wake || e.guard || ENEMIES[e.k].touch || ENEMIES[e.k].id === 'target') continue; const dd = d2(e.x, e.z, p.x, p.z); if (dd < bd) { bd = dd; goal = e; } }
      }
      if (goal) { tx = goal.x; tz = goal.z; }
      const dx = tx - pet.x, dz = tz - pet.z, dist = Math.hypot(dx, dz);
      if (Math.hypot(p.x - pet.x, p.z - pet.z) > 24) { pet.x = p.x; pet.z = p.z; pet.y = p.y; continue; }
      const stop = goal ? ENEMIES[goal.k].r + 0.8 : 0.4;
      if (dist > stop) {
        const sp = Math.min(dist - stop, b.speed * (dist > 6 ? 1.3 : 1) * dt);
        pet.x += (dx / dist) * sp; pet.z += (dz / dist) * sp;
        pet.yaw = Math.atan2(dx, dz);
      } else if (!goal) pet.yaw += angDiff(p.yaw, pet.yaw) * Math.min(1, dt * 3);
      const f = this.world.floorAt(pet.x, pet.z, pet.y + 1.5);
      const fy = Number.isFinite(f) ? f : p.y;
      const want = b.id === 'owl' ? fy + 2.2 + Math.sin(this.time * 3 + pet.owner) * 0.2 : fy;
      pet.y += (want - pet.y) * Math.min(1, dt * 10);
      if (goal && dist <= stop + 0.4 && this.time > pet.cd) {
        pet.cd = this.time + (big ? 0.55 : 1.1);
        pet.act++;
        const bite = b.dmg * (classOf(p.cls).id === 'tamer' ? 2 : 1) * lvlBonus(p.lvl) * BEAST_MULT[size] * (big ? 2 : 1) * (this.tal(p, 'tamer', 0, 2) ? 1.4 : 1) * (1 + 0.5 * this.boon(p, 'beast'));
        if (this.tal(p, 'tamer', 0, 1)) this.heal(p, 4);
        // grown beasts have a power of their own
        if (size > 0) {
          if (b.id === 'fox') this.ignite(goal, p, 5 * size, 2);
          else if (b.id === 'turtle') this.heal(p, 3 * size);
          else if (b.id === 'owl') goal.slow = this.time + 1 + size;
          else this.zap(goal, p, bite * 0.6, size);
        }
        this.hitEnemy(goal, bite, p, dx / (dist || 1), dz / (dist || 1), 1, 2);
      }
    }
  }

  // ---------- bots ----------
  private leader(): P | null {
    let best: P | null = null;
    for (const p of this.players.values()) if (!p.bot && (!best || p.id < best.id)) best = p;
    return best;
  }

  private tickBots(dt: number) {
    const w = this.world;
    const lead = this.leader();
    for (const p of this.players.values()) {
      if (!p.bot || !p.ai) continue;
      const ai = p.ai;
      if (p.down) continue;
      const c = classOf(p.cls);
      let speed = c.speed * ai.speedK * (this.time < p.hasteUntil ? 1.35 : 1);
      let mx = 0, mz = 0, jump = false;
      const lessonL = this.s.zone === Z.grounds ? this.s.lesson : -1;
      let climb: [number, number, boolean] | null = null;
      if (this.s.zone === Z.tourney) {
        if (this.time < this.s.raceAt || p.fin) { this.botStep(p, 0, 0, false, speed, dt); continue; }
        const wp = w.path[Math.min(ai.path, w.path.length - 1)];
        const dx = wp[0] - p.x, dz = wp[2] - p.z, dist = Math.hypot(dx, dz);
        if (dist < 1.3 && Math.abs(wp[1] - p.y) < 2.5) ai.path = Math.min(w.path.length - 1, ai.path + 1);
        mx = dx / (dist || 1); mz = dz / (dist || 1);
        // jump over gaps, onto steps, and over the hammers when they come round
        const ahead = w.floorAt(p.x + mx * 0.55, p.z + mz * 0.55, p.y + 0.3);
        if (p.body.ground && this.time > ai.jumpCd) {
          if (!Number.isFinite(ahead) || ahead < p.y - 0.8 || ahead > p.y + 0.6) { jump = true; ai.jumpCd = this.time + 0.6; }
          else if (wp[3] && dist < 3.2) { jump = Math.random() < 0.08; if (jump) ai.jumpCd = this.time + 0.7; }
          for (const s of w.sweepers) {
            if (Math.abs(s.y - p.y) > 1 || d2(p.x, p.z, s.x, s.z) > (s.len + 1) ** 2) continue;
            if (w.sweeperHit(p.x + mx * 0.9 + Math.sin(s.phase + s.spin * (w.t + 0.25)) * 0, p.y, p.z + mz * 0.9) || Math.random() < 0.02) { jump = true; ai.jumpCd = this.time + 0.6; }
          }
        }
        speed *= 1;
        if (d2(p.x, p.z, w.points.trophy[0], w.points.trophy[2]) < 2.6 && p.y > 9) this.finish(p);
      } else if (lessonL >= 0 && (this.time < this.s.raceAt || this.lessonOver || lessonL === 6)) {
        // waiting for the lesson to start, or playing the Beat Keeper song
        this.botStep(p, 0, 0, false, speed, dt);
        continue;
      } else if (lessonL === 7 && (climb = this.targetClimb(p))) {
        [mx, mz, jump] = climb;
      } else if (lessonL === 1 || lessonL === 4 || lessonL === 5) {
        [mx, mz, jump] = this.lessonBot(p, lessonL);
      } else {
        // fight the closest enemy, or follow the class
        let goal: E | null = null, bd = (this.s.zone === Z.grounds ? 60 : 28) ** 2;
        if (this.fighting()) for (const e of this.enemies.values()) {
          if (this.time < e.wake - 0.5 || e.guard || ENEMIES[e.k].id === 'friend') continue;
          const dd = d2(e.x, e.z, p.x, p.z);
          if (dd < bd) { bd = dd; goal = e; }
        }
        if (goal && this.time >= this.holdUntil) {
          const def = ENEMIES[goal.k];
          const dx = goal.x - p.x, dz = goal.z - p.z, dist = Math.hypot(dx, dz);
          const yaw = Math.atan2(dx, dz);
          p.yaw = yaw;
          const want = c.atk.kind === 'melee' ? c.atk.range * 0.7 + def.r : def.boss ? 11 : 8;
          if (dist > want + 0.4) { mx = dx / dist; mz = dz / dist; }
          else if (dist < want - 2) { mx = -dx / dist; mz = -dz / dist; }
          else { mx = Math.cos(yaw) * ai.side * 0.25; mz = -Math.sin(yaw) * ai.side * 0.25; }
          if (dist < (c.atk.kind === 'melee' ? c.atk.range + def.r : c.atk.range * 0.8) && this.time >= p.cd) this.attack(p, yaw, 0);
          if (this.time >= p.spCd && dist < 7 && c.id !== 'racer' && c.id !== 'bard') this.special(p, yaw, 0);
          if (this.time >= p.sp2Cd && dist < 8 && this.skill2On()) this.special2(p, yaw, 0);
          if (c.id === 'bard' && this.time >= p.spCd) {
            const hurtFriend = [...this.players.values()].some((q) => !q.down && q.hp < this.maxHp(q) * 0.6 && d2(q.x, q.z, p.x, p.z) < 64);
            if (hurtFriend) this.special(p, yaw, 0);
          }
          speed *= 0.9;
        } else if (lead) {
          const ang = lead.yaw + Math.PI + ai.side * 0.55;
          const tx = lead.x + Math.sin(ang) * 3.4, tz = lead.z + Math.cos(ang) * 3.4;
          const dx = tx - p.x, dz = tz - p.z, dist = Math.hypot(dx, dz);
          if (dist > 30 || (lead.y - p.y > 6 && dist > 6)) { this.place(p, tx, lead.y, tz, lead.yaw); continue; }
          if (dist > 0.8) { mx = dx / dist; mz = dz / dist; p.yaw = Math.atan2(dx, dz); if (dist < 3) { mx *= dist / 3; mz *= dist / 3; } }
          else p.yaw += angDiff(lead.yaw, p.yaw) * Math.min(1, dt * 2);
          if (dist > 8) speed *= 1.25;
          const ahead = w.floorAt(p.x + mx * 1.2, p.z + mz * 1.2, p.y + 0.3);
          if (p.body.ground && Number.isFinite(ahead) && ahead > p.y + 0.5 && ahead < p.y + 1.8) jump = true;
          if (!Number.isFinite(ahead)) { mx = 0; mz = 0; }
        }
      }
      if (this.s.zone === Z.under) {
        const away = this.dodge(p);
        if (away) { mx = away[0]; mz = away[1]; speed = c.speed; }
        for (const wv of this.waves) { const gap = Math.hypot(p.x - wv.x, p.z - wv.z) - this.waveR(wv); if (gap > 0 && gap < 2.2) jump = true; }
        if (mx || mz) [mx, mz] = this.steer(p, mx, mz);
        if (Math.hypot(p.x + mx, p.z + mz) > (w.points.edge?.[0] ?? 20) - 1) { mx = -p.x / 20; mz = -p.z / 20; }
      }
      if (this.s.zone === Z.grounds && (mx || mz)) [mx, mz] = this.steer(p, mx, mz);
      // stuck on something: hop
      if (Math.hypot(p.x - ai.lastX, p.z - ai.lastZ) < 0.02 && (mx || mz)) { ai.stuckT += dt; if (ai.stuckT > 0.6 && p.body.ground) { jump = true; ai.stuckT = 0; ai.side = -ai.side; } }
      else ai.stuckT = 0;
      ai.lastX = p.x; ai.lastZ = p.z;
      if (mx || mz) { const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } if (!(this.s.zone !== Z.tourney && (this.enemies.size))) p.yaw = Math.atan2(mx, mz); }
      this.botStep(p, mx, mz, jump, speed, dt);
    }
  }

  private botStep(p: P, mx: number, mz: number, jump: boolean, speed: number, dt: number) {
    const w = this.world;
    p.body.x = p.x; p.body.z = p.z;
    step(w, p.body, mx, mz, jump, speed, dt);
    if (this.s.zone === Z.tourney) {
      const hit = w.sweeperHit(p.body.x, p.body.y, p.body.z);
      if (hit) { p.body.x += hit[0] * 0.08; p.body.z += hit[1] * 0.08; p.body.vy = 5; p.body.ground = false; }
    }
    p.x = p.body.x; p.y = p.body.y; p.z = p.body.z;
    if (p.y < w.fallY) {
      if (this.s.zone === Z.tourney) {
        const cp = w.checkpointFor(p.z);
        this.place(p, cp[0] + (Math.random() - 0.5) * 4, cp[1], cp[2]);
        p.ai!.path = Math.max(0, w.path.findIndex((q) => q[2] >= cp[2] - 0.5));
      } else { const sp = this.respawnPoint(); this.place(p, sp[0], sp[1], sp[2]); }
    }
  }

  // ---------- things you press E on ----------
  private near(p: P, id: string) {
    const key = id.startsWith('lesson:') ? 'class:' + id.slice(7) : id;
    const u = this.world.uses.find((q) => q.id === key);
    return !!u && d2(p.x, p.z, u.x, u.z) < (u.r + 1.5) ** 2;
  }

  private use(p: P, id: string) {
    if (p.down || !this.near(p, id)) return;
    const st = this.s.step;
    if (id.startsWith('lesson:')) { this.goLesson(Number(id.slice(7)), p); return; }
    if (id === 'exit') { if (this.s.lesson >= 0 && !this.lessonOver) { this.toast(`${p.name} ended the lesson early.`); this.endLesson(false); } return; }
    if (id.startsWith('lamp:')) { this.lightLamp(Number(id.slice(5))); return; }
    if (id.startsWith('class:')) {
      const c = Number(id.slice(6));
      this.handle(p.id, { t: 'cls', cls: c });
      this.toast(`You are now a ${CLASSES[c].name}! ${CLASSES[c].special.icon} ${CLASSES[c].special.name}: ${CLASSES[c].special.about}`, p.id);
      return;
    }
    switch (id) {
      case 'npc:orrin':
        if (st <= STEP.headmaster) { this.setStep(STEP.class); this.scene('headmaster'); }
        else this.send(p.id, { t: 'say', id: st >= STEP.free ? 'freeOrrin' : st === STEP.tourney ? 'tourneyIntro' : 'classPicked' });
        break;
      case 'npc:hale':
        if (st === STEP.free) { this.setStep(STEP.under); this.scene('yearTwo'); }
        else this.send(p.id, { t: 'say', id: st >= STEP.home ? 'haleHome' : st >= STEP.free ? 'freeHale' : 'halePre' });
        break;
      case 'npc:vesper': this.send(p.id, { t: 'say', id: 'vesperHome' }); break;
      case 'stairs':
        if (st < STEP.free) this.toast('🔒 The door is locked, and it feels warm. A sign says KEEP OUT.', p.id);
        else if (st === STEP.free) this.toast('🔒 Locked. Professor Hale is staring at this door from the courtyard. Maybe ask why.', p.id);
        else this.send(p.id, { t: 'ui', k: 'under' });
        break;
      case 'up': this.goAcademy(); break;
      case 'down': this.nextFloor(p); break;
      case 'memory': this.touchMemory(); break;
      case 'npc:wren':
        if (st === STEP.beast) this.send(p.id, { t: 'say', id: 'beast' });
        else if (p.beast >= 0) this.handle(p.id, { t: 'pet' });
        this.send(p.id, { t: 'ui', k: 'beast' });
        break;
      case 'npc:pim': this.send(p.id, { t: 'say', id: 'pim' }); break;
      case 'npc:bellamy': this.send(p.id, { t: 'say', id: 'bellamy' }); break;
      case 'npc:zephyra': this.send(p.id, { t: 'say', id: 'zephyra' }); break;
      case 'wardrobe': this.send(p.id, { t: 'ui', k: 'wardrobe' }); break;
      case 'library': this.send(p.id, { t: 'ui', k: 'library' }); break;
      case 'board':
        if (st >= STEP.free) this.send(p.id, { t: 'ui', k: 'board' });
        else this.toast(`📜 Your next class: ${STEPS[st].goal}`, p.id);
        break;
      case 'airship':
        if (this.s.zone === Z.academy) {
          if (st < STEP.board) { this.toast('Not yet! Finish your first day first: ' + STEPS[st].goal, p.id); return; }
          if (st > STEP.board && st < STEP.free) { this.toast('The field trip is done for now. Next: ' + STEPS[st].goal, p.id); return; }
          this.goRuins(st >= STEP.free);
        } else if (this.s.zone === Z.ruins) this.goAcademy();
        break;
      case 'arena':
        if (st < STEP.tourney) { this.toast('The arena opens after your first field trip!', p.id); return; }
        this.goTourney(st === STEP.tourney);
        break;
      case 'griffin':
        if (this.s.zone !== Z.ruins || this.s.stage !== 2 || this.time < p.calmCd) return;
        p.calmCd = this.time + 0.28;
        this.s.calm = Math.min(1, this.s.calm + (classOf(p.cls).id === 'tamer' ? 0.2 : 0.075));
        this.fx('calm', 20, 3.6, -24, this.s.calm);
        if (this.s.calm >= 1) this.griffinTamed();
        break;
      default:
        if (id.startsWith('rune:')) this.lightRune(Number(id.slice(5)));
    }
  }

  private board(p: P, act: 'ruins' | 'tourney' | 'siege' | 'under', floor = 1) {
    if (this.s.zone !== Z.academy || this.s.step < STEP.free) return;
    if (act === 'under') { if (this.s.step >= STEP.under) this.startUnder(floor); return; }
    if (act === 'ruins') this.goRuins(true);
    else if (act === 'tourney') this.goTourney(false);
    else if (act === 'siege') this.goSiege(true);
    void p;
  }

  // ---------- going places ----------
  private travel(zone: ZoneId, lesson = -1, floor = zone === Z.academy ? this.vesperHome() : 0) {
    this.world = new World(zone, lesson, floor);
    this.s.floor = floor;
    this.tries = 0;
    if (this.s.lesson >= 0 && lesson < 0) for (const p of this.players.values()) { this.setCls(p, p.homeCls); p.beat = -1; }
    this.mines = []; this.wells = []; this.hazards = []; this.waves = []; this.ventHit.clear();
    for (const p of this.players.values()) { p.whirl = 0; p.wind = false; if (zone !== Z.under) { p.boons.fill(0); p.offers = 0; p.offer = []; } }
    this.s.lesson = lesson;
    this.enemies.clear();
    this.projs = [];
    this.turrets = [];
    this.s.zone = zone;
    this.s.stage = 0; this.s.wave = 0; this.s.runes = 0; this.s.door = true; this.s.calm = 0; this.s.boss = -1;
    this.s.heart = 0; this.s.heartMax = 0; this.s.raceAt = 0;
    this.later = [];
    this.campSpawned = false; this.colossusSpawned = false; this.waveAt = 0; this.s.left = 0;
    this.sendState(true);
    let i = 0;
    for (const p of this.players.values()) {
      const sp = this.world.spawns[i++ % this.world.spawns.length];
      p.down = 0; p.hp = this.maxHp(p); p.fin = 0;
      if (p.ai) p.ai.path = 0;
      this.place(p, sp[0], sp[1], sp[2], zone === Z.tourney ? 0 : Math.PI);
    }
    this.sendRoster(true);
  }

  goAcademy() {
    const st = this.s.step;
    const wasRuinsDone = this.s.zone === Z.ruins && this.s.stage >= 4;
    this.travel(Z.academy);
    if (wasRuinsDone && st < STEP.tourney) { this.setStep(STEP.tourney); this.scene('tourneyIntro'); }
    else if (st >= STEP.guardians && st <= STEP.return) this.s.step = STEP.board; // left the field trip early
    this.sendState();
  }

  goRuins(replay: boolean) {
    this.travel(Z.ruins);
    this.s.replay = replay;
    if (!replay) this.setStep(STEP.guardians);
    this.scene('ruinsArrive');
    this.sendState();
  }

  goTourney(story: boolean) {
    this.travel(Z.tourney);
    this.storyRace = story;
    this.s.replay = !story;
    if (story) this.setStep(STEP.race);
    this.places = []; this.raceFirstAt = 0; this.raceOver = false;
    this.s.raceAt = this.time + 4;
    this.scene('raceStart');
    this.holdUntil = 0;
    this.sendState();
  }

  goSiege(replay: boolean) {
    this.travel(Z.siege);
    this.s.replay = replay;
    this.s.heart = this.s.heartMax = 900 + this.players.size * 120;
    this.s.wave = 0;
    if (!replay) { this.setStep(STEP.siege); this.scene('vesperArrives'); }
    else this.toast('Battle practice: the teachers are pretending to be shadows. Probably.');
    this.waveAt = this.time + 5;
    this.sendState();
  }

  // ---------- the story beats ----------
  private lightRune(i: number) {
    if (this.s.zone !== Z.ruins || this.s.stage !== 1 || i < 0 || i > 2 || this.s.runes & (1 << i)) return;
    this.s.runes |= 1 << i;
    const pt = this.world.points[`rune${i}`];
    this.fx('rune', pt[0], 3.4, pt[2], 0, i);
    const n = this.players.size;
    this.spawnRing(EN.guardian, pt[0], pt[2], 1 + Math.floor(n / 3), 7, 1.5);
    this.spawnRing(EN.thornling, pt[0], pt[2], 2 + Math.floor(n / 2), 6, 1.2);
    if (this.s.runes === 7) {
      this.s.stage = 2;
      this.world.flags.delete('door');
      this.s.door = false;
      this.fx('door', 0, 3, -66);
      if (!this.s.replay) this.setStep(STEP.griffin);
      this.after(2.5, () => this.scene('runesDone'), false);
    } else this.toast(`Rune pillar lit! ${3 - [0, 1, 2].filter((k) => this.s.runes & (1 << k)).length} to go.`);
  }

  private griffinTamed() {
    this.s.stage = 3;
    this.unlock(3);
    if (!this.s.replay) this.setStep(STEP.colossus);
    this.fx('heart', 20, 3.5, -24);
    this.scene('griffinDone');
    for (const e of [...this.enemies.values()]) if (ENEMIES[e.k].id === 'thornling') { this.fx('poof', e.x, e.y + 0.5, e.z, 1); this.enemies.delete(e.id); }
  }

  private colossusDown() {
    this.s.boss = -1;
    this.s.stage = 4;
    if (!this.s.replay) this.setStep(STEP.return);
    this.after(2, () => this.scene('colossusDone'), false);
  }

  private vesperDown(e: E) {
    e.state = 2;
    this.s.boss = -1;
    for (const x of [...this.enemies.values()]) if (x !== e) { this.fx('poof', x.x, x.y + 1, x.z, 1); this.enemies.delete(x.id); }
    this.projs = this.projs.filter((p) => p.team === 0);
    if (!this.s.replay) {
      this.scene('vesperEnd');
      this.after(1, () => {
        this.fx('poof', e.x, e.y + 1, e.z, 3);
        this.enemies.delete(e.id);
        this.setStep(STEP.free);
        this.travel(Z.academy);
        this.sendState();
      });
    } else {
      this.toast('🏆 The Heartstone is safe! Great teamwork!');
      this.after(5, () => { this.enemies.delete(e.id); this.goAcademy(); }, false);
    }
  }

  private finish(p: P) {
    if (this.s.zone !== Z.tourney || p.fin || this.raceOver || this.time < this.s.raceAt) return;
    if (p.z < 138 || p.y < 9) return;
    this.places.push(p.name);
    p.fin = this.places.length;
    const pt = this.world.points.trophy;
    this.fx('trophy', pt[0], pt[1] + 1, pt[2], p.fin, p.id);
    if (p.fin === 1) { this.raceFirstAt = this.time; this.toast(`🏆 ${p.name} grabbed the golden trophy!`); }
    else this.toast(`${p.name} finished #${p.fin}!`);
    this.all({ t: 'race', places: this.places, done: false });
  }

  private tickRace() {
    if (this.raceOver || !this.s.raceAt || this.time < this.s.raceAt) return;
    const humansLeft = [...this.players.values()].some((p) => !p.bot && !p.fin);
    // no clock: it ends when every person has finished (bots don't count), or 2 minutes after the first one did
    const firstHuman = this.places.length && [...this.players.values()].some((p) => !p.bot && p.fin);
    if ((this.places.length && !humansLeft) || (firstHuman && this.raceFirstAt && this.time > this.raceFirstAt + 120)) {
      this.raceOver = true;
      this.all({ t: 'race', places: this.places, done: true });
      this.after(7, () => {
        if (this.storyRace) this.goSiege(false);
        else this.goAcademy();
      }, false);
    }
  }

  private tickRuins() {
    const s = this.s, w = this.world, n = this.players.size;
    if (s.stage === 0) {
      const camp = w.points.camp;
      if (!this.campSpawned && [...this.players.values()].some((p) => !p.bot && d2(p.x, p.z, camp[0], camp[2]) < 17 ** 2) && this.time >= this.holdUntil) {
        this.campSpawned = true;
        this.toast('The stone guardians wake up!');
        this.spawnRing(EN.guardian, camp[0], camp[2] - 4, 2 + Math.floor(n / 3), 5, 0.8);
        this.spawnRing(EN.thornling, camp[0], camp[2] - 3, 3 + Math.floor(n / 2), 7, 0.8);
      }
      if (this.campSpawned && !this.enemies.size) {
        s.stage = 1;
        if (!s.replay) this.setStep(STEP.runes);
        this.scene('guardiansDone');
      }
    } else if (s.stage === 2) {
      if (this.time > this.thornT && this.time >= this.holdUntil) {
        this.thornT = this.time + 9;
        let thorns = 0;
        for (const e of this.enemies.values()) if (ENEMIES[e.k].id === 'thornling') thorns++;
        if (thorns < 3 + Math.floor(n / 2)) this.spawnRing(EN.thornling, 16, -30, 2, 5, 0.6);
      }
    } else if (s.stage === 3 && !this.colossusSpawned) {
      if ([...this.players.values()].some((p) => !p.bot && p.z < -73)) {
        this.colossusSpawned = true;
        this.scene('colossusIntro');
        const c = w.points.colossus;
        const e = this.spawn(EN.colossus, c[0], c[2], 1.5);
        s.boss = e.id;
      }
    }
  }

  private tickSiege() {
    const s = this.s;
    if (s.heart <= 0 || this.time < this.holdUntil) return;
    if (this.enemies.size) return;
    if (s.wave >= 4) return;
    if (!this.waveAt) { this.waveAt = this.time + 4; this.toast(`Wave ${s.wave} cleared! Catch your breath...`); return; }
    if (this.time < this.waveAt) return;
    this.waveAt = 0;
    s.wave++;
    const n = this.players.size;
    const sides = ['n', 's', 'e', 'w'];
    const pt = (i: number) => this.world.points[sides[i % 4]];
    if (s.wave <= 3) {
      const shades = [6, 8, 11][s.wave - 1] + Math.floor((n - 1) / 2) * 2;
      const knights = [0, 1, 3][s.wave - 1] + (n > 5 ? 1 : 0);
      for (let i = 0; i < shades; i++) { const p = pt(i + s.wave); this.spawnRing(EN.shade, p[0], p[2], 1, 6, 0.5 + i * 0.25); }
      for (let i = 0; i < knights; i++) { const p = pt(i * 2 + 1); this.spawnRing(EN.shadowknight, p[0], p[2], 1, 4, 1 + i * 0.5); }
      this.toast(`🌑 Wave ${s.wave} of 3: ${shades} shades${knights ? ` and ${knights} shadow knight${knights > 1 ? 's' : ''}` : ''}!`);
    } else {
      if (!s.replay) { this.setStep(STEP.vesper); this.scene('vesperFight'); }
      const v = this.world.points.vesper;
      const e = this.spawn(EN.vesper, v[0], v[2], 2.5, 2);
      s.boss = e.id;
      this.spawnRing(EN.shade, v[0], v[2], 3, 5, 2.5);
    }
  }

  // ---------- the Ember Hall ----------
  // One room per floor: fight, light the lamps, beat a champion, rest at a memory, then a boss, and round again,
  // hotter every time. Everybody picks a blessing after each floor. No clocks anywhere.
  private startUnder(floor: number) {
    // start at the top, or just past any boss floor you've already beaten
    const f = Math.max(0, Math.min(Math.floor(this.s.deep / 5), Math.floor((Math.floor(Number(floor) || 1) - 1) / 5))) * 5 + 1;
    for (const p of this.players.values()) { p.boons.fill(0); p.offers = Math.floor((f - 1) * 0.6); p.offer = []; }
    this.goFloor(f);
  }

  private goFloor(f: number) {
    this.travel(Z.under, -1, f);
    this.s.door = true;
    for (const p of this.players.values()) this.offer(p);
    this.sendState();
  }

  private nextFloor(p: P) {
    if (this.s.zone !== Z.under) return;
    if (this.s.stage !== 2) { this.toast('The way down opens when this floor is clear.', p.id); return; }
    if (p.offers) { this.offer(p, true); return; }
    this.goFloor(this.s.floor + 1);
  }

  /** Shows someone 3 blessings to pick from (bots just take one). */
  private offer(p: P, again = false) {
    while (p.bot && p.offers > 0) { p.offers--; p.boons[Math.floor(Math.random() * BOONS.length)]++; }
    if (p.bot) return;
    if (p.offers > 0 && !p.offer.length) p.offer = BOONS.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, 3);
    if (this.s.zone === Z.under || again) this.send(p.id, { t: 'boons', pick: p.offers > 0 ? p.offer : [], left: p.offers, have: [...p.boons] });
  }

  private pool() {
    const f = this.s.floor;
    return [EN.cinderling, EN.shade, ...(f >= 2 ? [EN.ashmage, EN.cinderling] : []), ...(f >= 3 ? [EN.husk] : []), ...(f >= 6 ? [EN.shadowknight, EN.ashmage] : []), ...(f >= 11 ? [EN.husk, EN.wisp] : [])];
  }
  private horde(many: number, cx = 0, cz = 0, r = 0) {
    const pool = this.pool(), R = r || this.world.points.edge[0] - 5;
    for (let i = 0; i < many; i++) this.spawnRing(pool[Math.floor(Math.random() * pool.length)], cx, cz, 1, R, 0.8 + i * 0.12);
    this.s.left = this.enemies.size;
  }
  private crowd() { return Math.round(4 + Math.min(7, this.s.floor * 0.45) + this.players.size * 0.7); }

  private lightLamp(i: number) {
    const s = this.s;
    if (s.zone !== Z.under || floorKind(s.floor) !== 'lamps' || s.stage === 2 || !(i >= 0 && i < 3) || s.runes & (1 << i)) return;
    s.stage = 1;
    s.runes |= 1 << i;
    const pt = this.world.points[`lamp${i}`];
    this.fx('rune', pt[0], 1.6, pt[2], 0, i);
    this.toast(s.runes === 7 ? '🏮 All 3 lamps are lit! Clear the room.' : '🏮 The light wakes something up!');
    this.horde(Math.round(this.crowd() * 0.7), pt[0], pt[2], 6);
  }

  private touchMemory() {
    const s = this.s;
    if (s.zone !== Z.under || floorKind(s.floor) !== 'memory' || s.stage === 2) return;
    this.fx('rune', 0, 1.6, 0, 0, 0);
    if (s.floor === 4) this.scene('memory4');
    else if (s.floor === 9) this.scene('memory9');
    else this.toast('💭 A warm memory: everyone laughing at dinner. You feel strong again.');
    for (const p of this.players.values()) p.offers++;
    this.clearFloor();
  }

  private bossBeaten(def: EnemyDef) {
    const s = this.s;
    s.boss = -1;
    for (const x of [...this.enemies.values()]) if (ENEMIES[x.k].id !== 'friend') { this.fx('poof', x.x, x.y + 1, x.z, 1); this.enemies.delete(x.id); }
    this.projs = []; this.hazards = []; this.waves = [];
    const story = (s.floor === 5 && s.step === STEP.under) || (s.floor === 10 && s.step >= STEP.under && s.step < STEP.home);
    if (story) {
      this.setStep(s.floor === 5 ? STEP.deeper : STEP.home);
      this.after(1.5, () => this.scene(s.floor === 5 ? 'wardenDone' : 'flameDone'), false);
    } else this.toast(`🏆 ${def.name} is beaten!`);
    this.clearFloor();
  }

  private clearFloor() {
    const s = this.s;
    if (s.stage === 2) return;
    s.stage = 2; s.door = false; s.left = 0;
    const best = s.floor > s.deep;
    s.deep = Math.max(s.deep, s.floor);
    this.save();
    this.all({ t: 'xp', n: 15 + s.floor * 4 });
    const w = this.world.points.edge[0];
    this.fx('door', 0, 1, -(w - 3));
    this.toast(`✅ Floor ${s.floor} is clear!${best && s.floor % 5 === 0 ? ` You can start from floor ${s.floor + 1} now.` : ''} Pick a blessing, then take the glowing stairs down.`);
    for (const p of this.players.values()) { p.offers++; this.heal(p, this.maxHp(p) * 0.5); }
    // a moment to breathe before the cards come up
    this.after(1.2, () => { for (const p of this.players.values()) this.offer(p); });
  }

  private tickUnder() {
    const s = this.s, f = s.floor, kind = floorKind(f), people = [...this.players.values()];
    if (s.stage === 2 || this.time < this.holdUntil) return;
    // everybody down at once: the floor starts over
    if (s.stage === 1 && people.length && people.every((p) => p.down)) {
      for (const e of this.enemies.values()) this.fx('poof', e.x, e.y + 1, e.z, 1);
      this.enemies.clear(); this.projs = []; this.hazards = []; this.waves = [];
      s.stage = 0; s.wave = 0; s.runes = 0; s.boss = -1; this.waveAt = 0; this.tries++;
      this.toast(`Everyone got knocked out! Take a breath and try this floor again.${kind === 'boss' ? ' The boss looks a little more tired.' : ''}`);
      return;
    }
    if (s.stage === 0) {
      // it starts when someone walks in (and nobody who did is still picking a blessing)
      const R = this.world.points.edge[0];
      if (kind === 'lamps' || kind === 'memory' || !people.some((p) => !p.bot && !p.down && !p.offers && Math.hypot(p.x, p.z) < R - 7)) return;
      s.stage = 1;
      if (kind === 'champion') {
        const pool = this.pool().filter((k) => k !== EN.cinderling);
        const e = this.spawn(pool[Math.floor(Math.random() * pool.length)], 0, -R * 0.4, 1.4);
        e.aff = 1 + Math.floor(Math.random() * (AFFIXES.length - 1));
        e.hp = e.max = Math.round(e.max * (e.aff === 3 ? 7 : 4.5));
        e.armor = e.armor || e.aff === 4;
        this.toast(`👑 ${AFFIXES[e.aff]} ${ENEMIES[e.k].name} wants a fight!`);
        this.horde(Math.round(this.crowd() * 0.6));
      } else if (kind === 'boss') {
        const id = floorBoss(f), b = this.world.points.boss;
        const e = this.spawn(EN[id], b[0], b[2], 2, 0);
        e.hp = e.max = Math.round(e.max * 0.8 ** Math.min(4, this.tries));
        s.boss = e.id;
        const story = s.step < STEP.home;
        if (f === 5 && story) this.scene('wardenIntro');
        else if (f === 10 && story) this.scene('flameIntro');
        else this.toast(`🔥 ${ENEMIES[e.k].name} is awake!`);
        if (id === 'warden') this.toast('🛡️ Its armor blocks most damage. Hit it with one class, then use a skill from ANOTHER class to crack it!');
        if (id === 'flame') this.spawn(EN.friend, 8, 4, 0.5);
      }
      return;
    }
    if (kind === 'horde') {
      if (this.enemies.size) { s.left = this.enemies.size; return; }
      const waves = f > 5 ? 3 : 2;
      if (s.wave >= waves) { this.clearFloor(); return; }
      s.wave++;
      this.toast(`⚔️ Wave ${s.wave} of ${waves}!`);
      this.horde(this.crowd());
    } else if (kind === 'lamps') { s.left = this.enemies.size; if (s.runes === 7 && !this.enemies.size) this.clearFloor(); }
    else if (kind === 'champion') { s.left = this.enemies.size; if (!this.enemies.size) this.clearFloor(); }
  }

  // ---------- lessons on the Practice Grounds ----------
  // Each tower runs a lesson game. Everyone plays it as that tower's class, and every point goes to your house.
  // Nothing runs on a clock: a lesson ends when its job is done (or someone walks out through the exit arch).
  spellBall() { return this.s.lesson === 4 && this.lessonStarted && !this.lessonOver; }
  private eggGuard() { return this.s.zone === Z.grounds && this.s.lesson === 3; }
  private housesInPlay() { const set = new Set<number>(); for (const p of this.players.values()) set.add(p.house); return [...set].sort(); }

  goLesson(i: number, by: P) {
    if (!Number.isInteger(i) || i < 0 || i >= LESSONS.length || this.s.zone !== Z.academy) return;
    if (this.s.step <= STEP.class) { this.toast('Pick your class first! Then any tower\'s lesson is open.', by.id); return; }
    for (const p of this.players.values()) p.homeCls = p.cls;
    this.travel(Z.grounds, i);
    const s = this.s, n = this.players.size;
    for (const p of this.players.values()) { this.setCls(p, i); p.hp = this.maxHp(p); p.pts = 0; p.beat = -1; p.bonkUntil = 0; p.spCd = 0; p.sp2Cd = 0; p.cd = 0; this.sendCd(p); }
    s.lp = [0, 0, 0, 0]; s.left = 0; s.goal = 0; s.wave = 0; s.seed = 1 + Math.floor(Math.random() * 1e6);
    s.raceAt = this.time + 4;
    this.lessonStarted = false; this.lessonOver = false; this.spawned = 0; this.waveAt = 0;
    if (i === 3) s.heart = s.heartMax = 420 + n * 50;
    if (i === 4) s.goal = 8 + 2 * n;
    const L = LESSONS[i];
    this.toast(`${L.icon} ${by.name} started ${L.name}! ${L.about}`);
    this.sendRoster(true);
    this.sendState(true);
  }

  private score(p: P, n: number) {
    if (n <= 0) return;
    p.pts += n;
    this.s.lp[p.house] += n;
  }

  /** Spell Ball: a bolt or a Starburst hit someone from another house. No damage, just a bonk. */
  private bonk(q: P, by: P, fromX: number, fromZ: number) {
    if (this.time < q.bonkUntil || q.down) return;
    q.bonkUntil = this.time + 1.1;
    this.score(by, 1);
    this.fx('hit', q.x, q.y + 1.4, q.z, 1, by.id);
    this.fx('poof', q.x, q.y + 1, q.z, 1, HOUSES[by.house] ? by.house : 0);
    const dx = q.x - fromX, dz = q.z - fromZ, l = Math.hypot(dx, dz) || 1;
    if (q.bot) { q.body.vy = 5; q.body.ground = false; }
    else this.send(q.id, { t: 'kb', vx: (dx / l) * 9, vy: 5, vz: (dz / l) * 9 });
  }

  private lessonKill(e: E, def: EnemyDef, by: P) {
    switch (def.id) {
      case 'dummy': this.score(by, 1); break;
      case 'thornling': this.score(by, 1); break;
      case 'guardian': this.score(by, 3); break;
      case 'critter': this.score(by, 2); this.fx('heart', e.x, e.y + 1, e.z); this.toast(`🐾 ${by.name} caught a critter!`); break;
      case 'target': this.score(by, Math.hypot(e.x, e.z) > 18 || e.y > 1 ? 2 : 1); break;
      case 'ring': this.score(by, 3); this.toast(`💫 ${HOUSES[by.house].icon} ${by.name} got the ring!`); break;
      case 'gear': this.score(by, e.y > 3 ? 2 : 1); break;
    }
  }

  private critterAI(e: E, def: EnemyDef, dt: number) {
    let near: P | null = null, bd = 8 * 8;
    for (const p of this.players.values()) { if (p.down) continue; const dd = d2(p.x, p.z, e.x, e.z); if (dd < bd) { bd = dd; near = p; } }
    if (near) {
      // run away, zig-zagging a little
      const dx = e.x - near.x, dz = e.z - near.z, l = Math.hypot(dx, dz) || 1;
      const zig = Math.sin(this.time * 3 + e.id) * 0.8;
      let tx = e.x + (dx / l) * 4 + (-dz / l) * zig * 3, tz = e.z + (dz / l) * 4 + (dx / l) * zig * 3;
      // near the edge: turn along it instead of getting stuck
      if (tx * tx + tz * tz > 24 * 24) { tx = e.x - (dz / l) * 4; tz = e.z + (dx / l) * 4; }
      this.moveEnemy(e, def, tx, tz, def.speed * (bd < 9 ? 1 : 0.85), dt, 0);
    } else {
      if (this.time > e.skill) { e.skill = this.time + 2 + Math.random() * 2; const a = Math.random() * Math.PI * 2, d = 4 + Math.random() * 16; e.skill2 = 0; e.stateT = Math.sin(a) * d; e.cd = Math.cos(a) * d; }
      this.moveEnemy(e, def, e.stateT, e.cd, 1.6, dt, 0.5);
    }
  }

  private spawnAt(kind: number, sp: [number, number, number], wake = 0.3) {
    const e = this.spawn(kind, sp[0], sp[2], wake, sp[1] + (ENEMIES[kind].id === 'ring' ? 0 : 0));
    if (ENEMIES[kind].id === 'target') e.yaw = Math.atan2(-sp[0], -sp[2]);
    e.state = Math.floor(Math.random() * 3);
    return e;
  }

  private count(id: string) { let n = 0; for (const e of this.enemies.values()) if (ENEMIES[e.k].id === id) n++; return n; }

  private tickLesson() {
    const s = this.s, L = s.lesson, w = this.world, n = this.players.size;
    if (L < 0 || this.lessonOver || this.time < s.raceAt) return;
    const first = !this.lessonStarted;
    if (first) { this.lessonStarted = true; this.toast(`${LESSONS[L].icon} Go!`); }
    const pick = (list: [number, number, number][]) => list[Math.floor(Math.random() * list.length)];
    switch (L) {
      case 0: case 3: {
        // waves: golems (Golem Smash) or thornlings at the egg (Egg Guard). The next one comes when it's clear.
        if (this.enemies.size) { s.left = this.enemies.size; break; }
        if (s.wave >= 3) { this.endLesson(true); break; }
        if (!this.waveAt) { this.waveAt = this.time + (s.wave ? 3 : 0.5); if (s.wave) this.toast(`Wave ${s.wave} done! Here comes the next one...`); break; }
        if (this.time < this.waveAt) break;
        this.waveAt = 0;
        s.wave++;
        const sides = ['n', 's', 'e', 'w'];
        const many = (L === 0 ? 3 : 4) + s.wave * 2 + Math.floor(n * 0.8);
        for (let i = 0; i < many; i++) { const pt = w.points[sides[i % 4]]; this.spawnRing(L === 0 ? EN.dummy : EN.thornling, pt[0], pt[2], 1, 3, 0.6 + i * 0.15); }
        if (L === 3 && s.wave === 3) for (let i = 0; i < 1 + Math.floor(n / 4); i++) { const pt = w.points[sides[i]]; this.spawnRing(EN.guardian, pt[0], pt[2], 1, 2, 1.5); }
        s.left = this.enemies.size;
        this.toast(`Wave ${s.wave} of 3!`);
        break;
      }
      case 1: {
        const total = 12;
        if (!this.count('ring')) {
          if (this.spawned >= total) { this.endLesson(true); break; }
          this.spawned++;
          this.spawnAt(EN.ring, pick(w.lessonSpots.ring));
        }
        s.left = total - this.spawned + 1;
        break;
      }
      case 2:
        if (first) {
          const many = 10 + n;
          for (let i = 0; i < many; i++) { const a = Math.random() * Math.PI * 2, d = 8 + Math.random() * 14; this.spawnAt(EN.critter, [Math.sin(a) * d, 0, Math.cos(a) * d], 0.2); }
        }
        s.left = this.count('critter');
        if (!s.left) this.endLesson(true);
        break;
      case 4: {
        const top = Math.max(...s.lp);
        if (top >= s.goal) this.endLesson(true);
        break;
      }
      case 5:
        if (first) for (const sp of w.lessonSpots.gear.slice(0, 30)) this.spawnAt(EN.gear, sp, 0.1);
        s.left = this.count('gear');
        if (!s.left) this.endLesson(true);
        break;
      case 6:
        if (first) {
          for (const p of this.players.values()) if (p.bot) this.after(BEAT_LEN + 1 + Math.random() * 3, () => {
            if (this.s.lesson !== 6 || p.beat >= 0 || !this.players.has(p.id)) return;
            p.beat = Math.floor(120 + Math.random() * 170);
            this.score(p, Math.round(p.beat / 10));
          }, false);
          this.after(BEAT_LEN + 25, () => { if (this.s.lesson === 6) this.endLesson(true); }, false);
        }
        s.left = [...this.players.values()].filter((p) => p.beat < 0).length;
        if (!s.left) this.endLesson(true);
        break;
      case 7: {
        const total = 18 + n * 2, active = this.count('target');
        // a target nobody can get at hops somewhere else after a while
        for (const e of this.enemies.values()) if (ENEMIES[e.k].id === 'target' && this.time - e.wake > 25) {
          const sp = pick(w.lessonSpots.target);
          this.fx('poof', e.x, e.y + 1.5, e.z, 1);
          e.x = sp[0]; e.y = sp[1]; e.z = sp[2]; e.wake = this.time; e.yaw = Math.atan2(-sp[0], -sp[2]);
          this.fx('spawn', e.x, e.y, e.z, 0.7, -1, e.k);
        }
        if (this.spawned >= total && !active) { this.endLesson(true); break; }
        if (this.spawned < total && active < 4 + Math.floor(n / 2) && this.time > this.waveAt) {
          const free = w.lessonSpots.target.filter((sp) => ![...this.enemies.values()].some((e) => d2(e.x, e.z, sp[0], sp[2]) < 4));
          if (free.length) { this.spawned++; this.spawnAt(EN.target, pick(free)); this.waveAt = this.time + 0.5; }
        }
        s.left = total - this.spawned + active;
        break;
      }
    }
    // walk into rings and gears to grab them
    for (const e of [...this.enemies.values()]) {
      const def = ENEMIES[e.k];
      if (!def.touch || this.time < e.wake) continue;
      for (const p of this.players.values()) {
        if (p.down) continue;
        if (d2(p.x, p.z, e.x, e.z) < (def.r + 0.5) ** 2 && p.y > e.y - 1.2 && p.y < e.y + def.h) { this.killEnemy(e, p); break; }
      }
    }
  }

  private endLesson(done: boolean) {
    if (this.lessonOver || this.s.lesson < 0) return;
    this.lessonOver = true;
    const s = this.s, L = s.lesson, houses = this.housesInPlay();
    if (done && L === 3 && s.heart > 0) { for (const h of houses) s.lp[h] += 10; this.toast('🥚 The Golden Egg is safe! +10 for every house.'); }
    const top = Math.max(0, ...houses.map((h) => s.lp[h]));
    const win = top > 0 ? houses.filter((h) => s.lp[h] === top) : [];
    for (let h = 0; h < 4; h++) s.cup[h] += s.lp[h] + (win.includes(h) ? WIN_BONUS : 0);
    let best = '', bp = 0;
    for (const p of this.players.values()) if (p.pts > bp) { bp = p.pts; best = p.name; }
    let cupWon = -1;
    const cupTop = Math.max(...s.cup);
    if (cupTop >= CUP_GOAL) { cupWon = s.cup.indexOf(cupTop); s.cup = [0, 0, 0, 0]; }
    for (const e of this.enemies.values()) this.fx('poof', e.x, e.y + 0.5, e.z, 1);
    this.enemies.clear();
    this.projs = [];
    this.save();
    this.all({ t: 'lessonEnd', lesson: L, lp: [...s.lp], win, cupWon, best });
    this.sendState(true);
    this.after(7, () => { if (this.s.zone === Z.grounds) this.goAcademy(); }, false);
  }

  /** Bots in Ring Rush, Gear Hunt and Spell Ball. */
  private lessonBot(p: P, L: number): [number, number, boolean] {
    if (L === 4) {
      let best: P | null = null, bd = Infinity;
      for (const q of this.players.values()) { if (q.house === p.house || q.down) continue; const dd = d2(q.x, q.z, p.x, p.z); if (dd < bd) { bd = dd; best = q; } }
      if (!best) return [0, 0, false];
      const dist = Math.sqrt(bd), yaw = Math.atan2(best.x - p.x, best.z - p.z);
      p.yaw = yaw;
      if (dist < 22 && this.time >= p.cd) this.attack(p, yaw, 0);
      if (dist < 5 && this.time >= p.spCd) this.special(p, yaw, 0);
      const side = p.ai!.side || 1;
      if (dist > 10) return [Math.sin(yaw), Math.cos(yaw), false];
      if (dist < 5) return [-Math.sin(yaw) * 0.7, -Math.cos(yaw) * 0.7, false];
      return [Math.cos(yaw) * side * 0.6, -Math.sin(yaw) * side * 0.6, Math.random() < 0.015];
    }
    let goal: E | null = null, bd = Infinity;
    for (const e of this.enemies.values()) {
      if (!ENEMIES[e.k].touch || this.time < e.wake) continue;
      const dd = d2(e.x, e.z, p.x, p.z) + Math.max(0, e.y - p.y) * 40;
      if (dd < bd) { bd = dd; goal = e; }
    }
    if (!goal) return [0, 0, false];
    return this.approach(p, goal.x, goal.y, goal.z);
  }

  /** Target Pop: only the targets up on the platforms are left, so climb up to them (shots from below hit the edge). */
  private targetClimb(p: P): [number, number, boolean] | null {
    let low = false, goal: E | null = null, bd = Infinity;
    for (const e of this.enemies.values()) {
      if (e.y < p.y + 0.8) { low = true; break; }
      const dd = d2(e.x, e.z, p.x, p.z);
      if (dd < bd) { bd = dd; goal = e; }
    }
    if (low || !goal) return null;
    return this.approach(p, goal.x, goal.y, goal.z);
  }

  /** Walk toward a spot, going round by the ramps or the bounce pads for the platforms. */
  private approach(p: P, x: number, y: number, z: number): [number, number, boolean] {
    let tx = x, tz = z;
    if (p.y < y - 0.6 && p.body.ground) {
      if (y > 3.5) { tx = 0; tz = Math.sign(z) * 16.2; }
      else if (y > 1.5) {
        const cx = Math.sign(x) * 12, cz = Math.sign(z) * 12;
        const onRamp = Math.abs(p.z - cz) < 1.3 && Math.abs(p.x) > Math.abs(cx) - 7.8 && Math.abs(p.x) < Math.abs(cx) - 2.5;
        if (!onRamp) { tx = cx - Math.sign(cx) * 7.8; tz = cz; if (Math.hypot(tx - p.x, tz - p.z) < 0.8) tx = cx - Math.sign(cx) * 7; }
        else { tx = cx; tz = cz; }
      }
    }
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1;
    return [dx / d, dz / d, false];
  }

  /** A platform or wall in the way: turn along its side until the way is clear. */
  private steer(p: P, mx: number, mz: number): [number, number] {
    const base = Math.atan2(mx, mz), w = this.world, l = Math.min(1, Math.hypot(mx, mz));
    const free = (a: number) => !w.blocked(p.x + Math.sin(a) * 0.8, p.z + Math.cos(a) * 0.8, p.y) && Number.isFinite(w.floorAt(p.x + Math.sin(a) * 0.8, p.z + Math.cos(a) * 0.8, p.y + 0.3));
    const TURNS = [0, 0.6, 1.1, 1.6, 2.1, 2.6];
    const dt = p.detour;
    if (this.time > dt.until) {
      if (free(base)) return [mx, mz];
      // pick a way round and stick with it for a bit, or they walk back and forth behind a wall forever
      const cost = (s: number) => { const k = TURNS.findIndex((t) => free(base + t * s)); return k < 0 ? 9 : k; };
      const r = cost(1), q = cost(-1);
      dt.side = r === q ? -dt.side : r < q ? 1 : -1;
      if (Math.random() < 0.25) dt.side = -dt.side;
      dt.until = this.time + 0.8 + Math.random() * 1.8;
    }
    for (const turn of TURNS) { const a = base + turn * dt.side; if (free(a)) return [Math.sin(a) * l, Math.cos(a) * l]; }
    dt.until = 0;
    return [mx, mz];
  }

  // ---------- the clock ----------
  tick(dt: number) {
    this.time += dt;
    this.world.t = this.time;
    for (const l of [...this.later]) {
      if (this.time >= l.at && (!l.hold || this.time >= this.holdUntil)) { this.later.splice(this.later.indexOf(l), 1); l.f(); }
    }
    // knocked out students come back
    for (const p of this.players.values()) {
      if (p.down && this.time >= p.down) {
        p.down = 0; p.hp = this.maxHp(p);
        const sp = this.s.zone === Z.tourney ? this.world.checkpointFor(p.z) : this.respawnPoint();
        this.place(p, sp[0] + (Math.random() - 0.5) * 2, sp[1], sp[2] + (Math.random() - 0.5) * 2);
        this.fx('poof', p.x, p.y + 1, p.z, 1);
      }
    }
    // health comes back slowly when you haven't been hit for a while
    this.regenT += dt;
    if (this.regenT > 0.5) {
      this.regenT = 0;
      for (const p of this.players.values()) if (!p.down && this.time - p.hurtAt > 5) p.hp = Math.min(this.maxHp(p), p.hp + (this.enemies.size ? 2 : 6));
    }
    this.tickBots(dt);
    this.tickEnemies(dt);
    this.tickProjs(dt);
    this.tickTurrets();
    this.tickPets(dt);
    this.tickTricks(dt);
    if (this.s.zone === Z.ruins) this.tickRuins();
    else if (this.s.zone === Z.siege) this.tickSiege();
    else if (this.s.zone === Z.tourney) this.tickRace();
    else if (this.s.zone === Z.grounds) this.tickLesson();
    else if (this.s.zone === Z.under) this.tickUnder();
    this.sendState();
    this.sendRoster();
  }

  private status(e: E) {
    const t = this.time;
    return (t < e.markT ? e.mark + 1 : 0) | (t < e.stun ? 16 : 0) | (t < e.burn ? 32 : 0) | (t < e.slow ? 64 : 0) | (e.armor ? 128 : 0) | (e.aff << 8) | (e.guard ? 4096 : 0);
  }

  snapshot(): ToFriend {
    const ps: number[] = [], es: number[] = [], pr: number[] = [], bs: number[] = [], ts: number[] = [];
    const r = Math.round;
    for (const p of this.players.values()) {
      const flags = (this.time < p.shieldUntil ? 1 : 0) | (this.time < p.hasteUntil ? 2 : 0) | (p.busy ? 4 : 0) | (this.time < p.drumUntil ? 8 : 0) | (this.time < p.whirl ? 16 : 0);
      ps.push(p.id, r(p.x * 100), r(p.y * 100), r(p.z * 100), r(p.yaw * 100), Math.ceil(p.hp), this.maxHp(p), p.cls, p.down ? Math.max(1, Math.ceil(p.down - this.time)) : 0, p.swing, flags);
    }
    for (const e of this.enemies.values()) es.push(e.id, e.k, r(e.x * 100), r(e.y * 100), r(e.z * 100), r(e.yaw * 100), Math.ceil(e.hp), e.max, e.atk, e.state, this.status(e));
    for (const q of this.projs) pr.push(q.k, r(q.x * 100), r(q.y * 100), r(q.z * 100), r(Math.atan2(q.vx, q.vz) * 100), r(Math.atan2(q.vy, Math.hypot(q.vx, q.vz)) * 100));
    for (const q of this.pets.values()) bs.push(q.owner, q.b + 10 * (this.players.get(q.owner)?.kit.b[q.b] ?? 0) + (this.time < (this.players.get(q.owner)?.bigUntil ?? 0) ? 100 : 0), r(q.x * 100), r(q.y * 100), r(q.z * 100), r(q.yaw * 100), q.act);
    for (const t of this.turrets) ts.push(t.id, r(t.x * 100), r(t.y * 100), r(t.z * 100), r(t.yaw * 100));
    for (const m of this.mines) ts.push(m.id, r(m.x * 100), r(m.y * 100), r(m.z * 100), 9999);
    return { t: 's', time: this.time, ps, es, pr, bs, ts };
  }
}
