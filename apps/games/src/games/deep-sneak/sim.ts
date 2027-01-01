// Deep Sneak rules. The host's game runs these (roles, tasks, inking, sabotage, meetings, votes, bots) and
// sends everyone the result. Each player moves themselves and tells the host where they are.
import {
  BELL, HATCHES, LIGHTS, TASKS, VALVES, canSee, floatMove, hatchLinks, makeSub, move, path, roomAt, type GameMap,
} from './map';

export type Phase = 'lobby' | 'reveal' | 'play' | 'meet' | 'eject' | 'end';

export const MAX_PLAYERS = 6;
export const SPEED = 4;
export const GHOST_SPEED = 4.8;
export const RADIUS = 0.32;
export const VIEW = 6.5;
export const SNEAK_VIEW = 8;
export const DARK_VIEW = 2.2;
export const INK_RANGE = 1.5;
export const REPORT_RANGE = 2.4;
export const USE_RANGE = 1.4;
export const BELL_RANGE = 2.6;
export const FLOOD_TIME = 45;
export const SAB_COOLDOWN = 30;
export const REVEAL_TIME = 4;
export const EJECT_TIME = 6.5;
export const END_TIME = 10;
export const INK_CHOICES = [15, 20, 25, 30, 40];
export const MEET_CHOICES = [45, 60, 90, 120];

export interface Critter { name: string; color: string; }
/** The six sea critters you can be. Everyone wears a glass diving helmet. */
export const CRITTERS: Critter[] = [
  { name: 'Otter', color: '#9a6a44' },
  { name: 'Crab', color: '#e5533d' },
  { name: 'Puffer', color: '#f2c84b' },
  { name: 'Turtle', color: '#5aa858' },
  { name: 'Seal', color: '#8d9aa6' },
  { name: 'Axolotl', color: '#f49ac1' },
];
/** Colors to pick from ('' means the critter's own color). */
export const COLORS = ['', '#e53935', '#ff9f1a', '#ffe14d', '#3ecf5a', '#1fb5ad', '#3d8bfd', '#8e5cf7', '#ff6fb5', '#f5f5f5', '#3a3a48', '#8a5a35'];

export const bodyColor = (ch: number, color: string) => color || CRITTERS[ch]?.color || '#999';

export interface P {
  id: number; name: string; ch: number; color: string; bot: boolean;
  x: number; y: number; f: number;
  alive: boolean;
  /** Joined while a game was going: watches as a ghost, plays next game. */
  spec: boolean;
  /** Bumped when the host moves you (meetings, hatches), so your game jumps there. */
  tp: number;
  /** In a hatch (index), or -1. */
  hatch: number;
  /** Doing a task right now. */
  busy: boolean;
  // ----- host only -----
  sneak: boolean;
  tasks: number[];
  done: Set<number>;
  inkAt: number;
  sabAt: number;
  bellUsed: boolean;
  lastChat: number;
}

export interface Body { id: number; x: number; y: number; }
export interface Settings { sneaks: number; tasks: number; ink: number; meet: number; }
export type SabKind = '' | 'lights' | 'flood';
export interface Sab { kind: SabKind; end: number; valves: boolean[]; }
export interface Meeting { caller: number; body: number; room: string; votes: Map<number, number>; }
export interface Result { out: number; sneak: boolean; tally: [number, number][]; skip: number; tie: boolean; }

/** What players send the host. */
export type ToHost =
  | { t: 'hello'; name: string; ch: number; color: string }
  | { t: 'look'; ch: number; color: string }
  /** n counts up, so a late one (they come on the fast lane, in any order) is ignored. */
  | { t: 'me'; x: number; y: number; f: number; n: number; busy: boolean }
  | { t: 'ink'; id: number }
  | { t: 'report'; id: number }
  | { t: 'bell' }
  | { t: 'done'; task: number }
  | { t: 'sab'; k: SabKind }
  | { t: 'fix'; k: 'lights' | 0 | 1 }
  | { t: 'hatch'; to: number | 'in' | 'out' }
  | { t: 'vote'; id: number }
  | { t: 'chat'; text: string };

export interface Fx { k: 'ink' | 'toast' | 'meet' | 'fixed' | 'sab' | 'done' | 'hatch'; x?: number; y?: number; text?: string; to?: number; id?: number; }
export interface Chat { from: number; text: string; ghost: boolean; }
export interface Mine { sneak: boolean; mates: number[]; tasks: [number, boolean][]; inkAt: number; sabAt: number; bell: boolean; }
export interface SnapMeet { caller: number; body: number; room: string; voted: number[]; }
export interface Win { text: string; sneaks: boolean; who: number[]; }

/** What the host sends everyone. */
export type ToFriend =
  | { t: 'you'; id: number }
  | { t: 'roster'; list: { id: number; name: string; ch: number; color: string; bot: boolean }[] }
  | { t: 'mine'; m: Mine }
  | {
    t: 's'; time: number; ph: Phase; end: number; set: Settings; p: number[][]; b: number[][];
    sab: [SabKind, number, number, number]; task: number; meet: SnapMeet | null; res: Result | null; win: Win | null;
  }
  | { t: 'fx'; list: Fx[] }
  | { t: 'chat'; c: Chat };

const r2 = (n: number) => Math.round(n * 100) / 100;
export const packP = (p: P) => [p.id, r2(p.x), r2(p.y), r2(p.f), p.alive ? 1 : 0, p.tp, p.hatch, p.busy ? 1 : 0, p.spec ? 1 : 0];
export function unpackP(a: number[], into: Partial<P>) {
  into.id = a[0]; into.x = a[1]; into.y = a[2]; into.f = a[3]; into.alive = a[4] === 1; into.tp = a[5]; into.hatch = a[6]; into.busy = a[7] === 1; into.spec = a[8] === 1;
  return into;
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** Where everyone stands around the bridge table. */
export function seat(i: number, n: number) {
  const a = -Math.PI / 2 + (i / Math.max(1, n)) * Math.PI * 2;
  return { x: BELL.x + Math.cos(a) * 2.9, y: BELL.y + Math.sin(a) * 3.3 };
}

const BOT_NAMES = ['Bubbles', 'Kelpy', 'Sandy', 'Coral', 'Finn', 'Pebble', 'Squirt', 'Barnacle', 'Shelly', 'Gill'];

interface Bot {
  path: { x: number; y: number }[];
  goal: { x: number; y: number } | null;
  think: number;
  /** Working at a task (or pretending) until this time. */
  workUntil: number;
  work: number;
  /** How suspicious each player seems. */
  sus: Map<number, number>;
  /** Saw this player ink someone. */
  saw: number;
  /** Where and when they last saw each player. */
  seen: Map<number, { t: number; room: string }>;
  target: number;
  hatchUntil: number;
  voteAt: number;
  says: { at: number; text: string }[];
  fakeIdx: number;
  bodySeen: number;
}

export class Host {
  map: GameMap = makeSub();
  players = new Map<number, P>();
  bodies: Body[] = [];
  phase: Phase = 'lobby';
  end = 0;
  set: Settings = { sneaks: 1, tasks: 4, ink: 25, meet: 60 };
  sab: Sab = { kind: '', end: 0, valves: [false, false] };
  meeting: Meeting | null = null;
  result: Result | null = null;
  win: Win | null = null;
  rosterDirty = true;
  private bots = new Map<number, Bot>();
  private nextId = 1;
  private meSeq = new Map<number, number>();
  private fx: Fx[] = [];
  private chats: Chat[] = [];
  private mineSent = new Map<number, string>();
  private t0 = performance.now();

  now() { return (performance.now() - this.t0) / 1000; }

  add(name: string, bot = false): P {
    const id = this.nextId++;
    const inGame = this.phase !== 'lobby';
    const s = seat(this.players.size, MAX_PLAYERS);
    const used = new Set([...this.players.values()].map((p) => p.ch));
    const ch = bot ? ([0, 1, 2, 3, 4, 5].find((c) => !used.has(c)) ?? Math.floor(Math.random() * CRITTERS.length)) : 0;
    const p: P = {
      id, name: name.slice(0, 14) || 'Player', ch, color: '', bot, x: s.x, y: s.y, f: 0,
      alive: !inGame, spec: inGame, tp: 1, hatch: -1, busy: false,
      sneak: false, tasks: [], done: new Set(), inkAt: 0, sabAt: 0, bellUsed: false, lastChat: 0,
    };
    this.players.set(id, p);
    if (bot) this.bots.set(id, newBot());
    this.rosterDirty = true;
    return p;
  }

  addBot() {
    if (this.players.size >= MAX_PLAYERS) return null;
    const used = new Set([...this.players.values()].map((p) => p.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? 'Bot';
    return this.add(name, true);
  }

  removeBot() {
    const bots = [...this.players.values()].filter((p) => p.bot);
    const b = bots[bots.length - 1];
    if (b) this.remove(b.id);
  }

  remove(id: number) {
    const p = this.players.get(id);
    this.players.delete(id);
    this.bots.delete(id);
    this.mineSent.delete(id);
    this.rosterDirty = true;
    if (p && this.inGame()) {
      this.toast(`${p.name} left the sub.`);
      if (this.meeting) this.meeting.votes.delete(id);
      this.checkWin();
    }
  }

  inGame() { return this.phase === 'reveal' || this.phase === 'play' || this.phase === 'meet' || this.phase === 'eject'; }

  roster() {
    return [...this.players.values()].map((p) => ({ id: p.id, name: p.name, ch: p.ch, color: p.color, bot: p.bot }));
  }

  /** How much of the crew's work is done, 0 to 1. */
  taskProgress() {
    let all = 0, done = 0;
    for (const p of this.players.values()) {
      if (p.sneak || p.spec) continue;
      all += p.tasks.length;
      done += p.done.size;
    }
    return all ? done / all : 0;
  }

  snapshot(): ToFriend {
    const m = this.meeting;
    return {
      t: 's', time: r2(this.now()), ph: this.phase, end: r2(this.end), set: this.set,
      p: [...this.players.values()].map(packP), b: this.bodies.map((b) => [b.id, r2(b.x), r2(b.y)]),
      sab: [this.sab.kind, r2(this.sab.end), this.sab.valves[0] ? 1 : 0, this.sab.valves[1] ? 1 : 0],
      task: r2(this.taskProgress()),
      meet: m ? { caller: m.caller, body: m.body, room: m.room, voted: [...m.votes.keys()] } : null,
      res: this.phase === 'eject' ? this.result : null,
      win: this.phase === 'end' ? this.win : null,
    };
  }

  /** Private news for one player (role, tasks, cooldowns), or null if nothing changed since last time. */
  mineFor(id: number): Mine | null {
    const p = this.players.get(id);
    if (!p) return null;
    const m: Mine = {
      sneak: p.sneak,
      mates: p.sneak ? [...this.players.values()].filter((o) => o.sneak && o.id !== id).map((o) => o.id) : [],
      tasks: p.tasks.map((t) => [t, p.done.has(t)]),
      inkAt: r2(p.inkAt), sabAt: r2(p.sabAt), bell: !p.bellUsed,
    };
    const key = JSON.stringify(m);
    if (this.mineSent.get(id) === key) return null;
    this.mineSent.set(id, key);
    return m;
  }

  takeFx() { return this.fx.splice(0); }
  takeChats() { return this.chats.splice(0); }
  toast(text: string, to?: number) { this.fx.push({ k: 'toast', text, to }); }

  say(id: number, text: string) {
    const p = this.players.get(id);
    if (!p) return;
    const clean = String(text).replace(/\s+/g, ' ').trim().slice(0, 90);
    if (!clean) return;
    const ghost = !p.alive && this.inGame();
    // the living can only talk in meetings (and the lobby); ghosts can always talk to ghosts
    if (this.inGame() && this.phase !== 'meet' && !ghost) return;
    this.chats.push({ from: id, text: clean, ghost });
    if (this.phase === 'meet' && !ghost) this.botsHear(id, clean);
  }

  handle(id: number, msg: ToHost) {
    const p = this.players.get(id);
    if (!p || !msg || typeof msg !== 'object') return;
    const t = this.now();
    switch (msg.t) {
      case 'hello':
        p.name = String(msg.name || 'Player').slice(0, 14);
        this.setLook(p, msg.ch, msg.color);
        this.rosterDirty = true;
        break;
      case 'look':
        if (this.phase === 'lobby' || this.phase === 'end') this.setLook(p, msg.ch, msg.color);
        break;
      case 'me': {
        if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y)) return;
        if (msg.n <= (this.meSeq.get(id) ?? 0)) return;
        this.meSeq.set(id, msg.n);
        p.busy = !!msg.busy;
        if (p.hatch >= 0 || this.phase === 'meet' || this.phase === 'eject' || this.phase === 'reveal') return;
        p.x = msg.x; p.y = msg.y; p.f = msg.f;
        break;
      }
      case 'ink': this.ink(p, this.players.get(msg.id), t); break;
      case 'report': this.report(p, msg.id); break;
      case 'bell': this.bell(p); break;
      case 'done': this.taskDone(p, msg.task); break;
      case 'sab': this.sabotage(p, msg.k, t); break;
      case 'fix': this.fix(p, msg.k); break;
      case 'hatch': this.useHatch(p, msg.to); break;
      case 'vote': this.vote(p, msg.id); break;
      case 'chat':
        if (t - p.lastChat < 0.7) return;
        p.lastChat = t;
        this.say(id, msg.text);
        break;
    }
  }

  private setLook(p: P, ch: number, color: string) {
    if (Number.isInteger(ch) && ch >= 0 && ch < CRITTERS.length) p.ch = ch;
    if (typeof color === 'string' && COLORS.includes(color)) p.color = color;
    this.rosterDirty = true;
  }

  // ---------- actions ----------

  ink(p: P, v: P | undefined, t: number) {
    if (!v || this.phase !== 'play' || !p.sneak || !p.alive || p.hatch >= 0 || t < p.inkAt - 0.1) return;
    if (!v.alive || v.sneak || v.spec || v.hatch >= 0 || dist(p, v) > INK_RANGE + 0.8) return;
    v.alive = false; v.busy = false;
    this.bodies.push({ id: v.id, x: v.x, y: v.y });
    p.inkAt = t + this.set.ink;
    p.x = v.x; p.y = v.y; // splash onto them, like a pounce
    p.tp++;
    this.fx.push({ k: 'ink', x: v.x, y: v.y, id: v.id });
    this.toast(`${p.name} the Sneak inked you! You're a ghost now. Keep doing your tasks to help the crew.`, v.id);
    // bots that saw it remember
    for (const [bid, b] of this.bots) {
      const bp = this.players.get(bid)!;
      if (!bp.alive || bp.sneak || bid === v.id) continue;
      if (canSee(this.map, bp.x, bp.y, p.x, p.y, this.viewOf(bp))) { b.saw = p.id; b.sus.set(p.id, (b.sus.get(p.id) ?? 0) + 20); }
    }
    this.checkWin();
  }

  report(p: P, bodyId: number) {
    if (this.phase !== 'play' || !p.alive || p.hatch >= 0) return;
    const b = this.bodies.find((o) => o.id === bodyId);
    if (!b || dist(p, b) > REPORT_RANGE + 0.8) return;
    this.startMeeting(p, b);
  }

  bell(p: P) {
    if (this.phase !== 'play' || !p.alive || p.bellUsed || p.hatch >= 0) return;
    if (this.sab.kind === 'flood') { this.toast('No meetings during a flood! Shut the valves first.', p.id); return; }
    if (dist(p, BELL) > BELL_RANGE + 0.8) return;
    p.bellUsed = true;
    this.startMeeting(p, null);
  }

  taskDone(p: P, task: number) {
    if ((this.phase !== 'play') || p.sneak || p.spec || !p.tasks.includes(task) || p.done.has(task)) return;
    const def = TASKS[task];
    if (!def || (p.alive && dist(p, def) > USE_RANGE + 1.2)) return;
    p.done.add(task);
    p.busy = false;
    this.fx.push({ k: 'done', id: p.id, to: p.id });
    this.checkWin();
  }

  sabotage(p: P, k: SabKind, t: number) {
    if (this.phase !== 'play' || !p.sneak || !p.alive || this.sab.kind || t < p.sabAt - 0.1) return;
    if (k !== 'lights' && k !== 'flood') return;
    this.sab = { kind: k, end: k === 'flood' ? t + FLOOD_TIME : 0, valves: [false, false] };
    for (const s of this.players.values()) if (s.sneak) s.sabAt = t + SAB_COOLDOWN;
    this.fx.push({ k: 'sab', text: k });
  }

  fix(p: P, k: 'lights' | 0 | 1) {
    if (this.phase !== 'play' || !p.alive) return;
    if (k === 'lights' && this.sab.kind === 'lights' && dist(p, LIGHTS) < USE_RANGE + 1.2) {
      this.sab = { kind: '', end: 0, valves: [false, false] };
      this.fx.push({ k: 'fixed', text: `${p.name} turned the lights back on!` });
    } else if ((k === 0 || k === 1) && this.sab.kind === 'flood' && dist(p, VALVES[k]) < USE_RANGE + 1.2 && !this.sab.valves[k]) {
      this.sab.valves[k] = true;
      if (this.sab.valves[0] && this.sab.valves[1]) {
        this.sab = { kind: '', end: 0, valves: [false, false] };
        this.fx.push({ k: 'fixed', text: 'Both valves shut. The flood is stopped!' });
      } else this.toast(`Valve ${k + 1} shut! Now the other one!`);
    }
    const t = this.now();
    if (!this.sab.kind) for (const s of this.players.values()) if (s.sneak) s.sabAt = Math.max(s.sabAt, t + SAB_COOLDOWN);
  }

  useHatch(p: P, to: number | 'in' | 'out') {
    if (this.phase !== 'play' || !p.sneak || !p.alive) return;
    if (to === 'in') {
      if (p.hatch >= 0) return;
      const i = HATCHES.findIndex((h) => dist(h, p) < USE_RANGE + 0.8);
      if (i < 0) return;
      p.hatch = i; p.x = HATCHES[i].x; p.y = HATCHES[i].y; p.tp++;
      this.fx.push({ k: 'hatch', x: p.x, y: p.y, id: p.id });
      this.botsSpot(p, 15);
    } else if (to === 'out') {
      if (p.hatch < 0) return;
      p.hatch = -1; p.tp++;
      this.fx.push({ k: 'hatch', x: p.x, y: p.y, id: p.id });
      this.botsSpot(p, 15);
    } else if (p.hatch >= 0 && hatchLinks(p.hatch).includes(to)) {
      p.hatch = to; p.x = HATCHES[to].x; p.y = HATCHES[to].y; p.tp++;
    }
  }

  vote(p: P, target: number) {
    const m = this.meeting;
    if (this.phase !== 'meet' || !m || !p.alive || m.votes.has(p.id)) return;
    if (target !== -1) { const v = this.players.get(target); if (!v || !v.alive) return; }
    m.votes.set(p.id, target);
    const alive = [...this.players.values()].filter((o) => o.alive);
    if (alive.every((o) => m.votes.has(o.id))) this.end = Math.min(this.end, this.now() + 2);
  }

  // ---------- game flow ----------

  canStart() { return this.phase === 'lobby' && this.players.size >= 3; }
  maxSneaks() { return this.players.size >= 5 ? 2 : 1; }

  /** 0 means nobody knows: one or two, picked in secret when the game starts. */
  setSneaks(n: number) { this.set.sneaks = Math.max(0, Math.min(2, n)); }
  setTasks(n: number) { this.set.tasks = Math.max(2, Math.min(7, n)); }

  start() {
    if (!this.canStart()) return;
    const t = this.now();
    const all = [...this.players.values()];
    const n = Math.min(this.set.sneaks || 1 + Math.floor(Math.random() * 2), this.maxSneaks());
    const order = all.map((p) => ({ p, r: Math.random() })).sort((a, b) => a.r - b.r).map((o) => o.p);
    order.forEach((p, i) => {
      p.sneak = i < n;
      p.alive = true; p.spec = false; p.hatch = -1; p.busy = false; p.bellUsed = false;
      p.tasks = TASKS.map((d) => d.id).sort(() => Math.random() - 0.5).slice(0, this.set.tasks);
      p.done = new Set();
      p.inkAt = t + REVEAL_TIME + 12;
      p.sabAt = t + REVEAL_TIME + 18;
    });
    for (const b of this.bots.values()) Object.assign(b, newBot());
    this.bodies = [];
    this.sab = { kind: '', end: 0, valves: [false, false] };
    this.meeting = null; this.result = null; this.win = null;
    this.seatAll();
    this.phase = 'reveal';
    this.end = t + REVEAL_TIME;
  }

  private seatAll() {
    const list = [...this.players.values()];
    list.forEach((p, i) => { const s = seat(i, list.length); p.x = s.x; p.y = s.y; p.f = Math.atan2(BELL.y - s.y, BELL.x - s.x); p.tp++; p.hatch = -1; p.busy = false; });
  }

  private startMeeting(caller: P, body: Body | null) {
    const t = this.now();
    this.meeting = { caller: caller.id, body: body ? body.id : -1, room: roomAt(this.map, body ? body.x : caller.x, body ? body.y : caller.y), votes: new Map() };
    this.bodies = [];
    this.sab = { kind: '', end: 0, valves: [false, false] };
    this.seatAll();
    this.phase = 'meet';
    this.end = t + this.set.meet;
    this.fx.push({ k: 'meet', id: caller.id });
    this.botsMeet(caller, body);
  }

  private endMeeting() {
    const m = this.meeting!;
    const counts = new Map<number, number>();
    let skip = 0;
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const v = m.votes.get(p.id);
      if (v == null || v === -1) skip++;
      else counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    const tally = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    let out = -1, tie = false;
    if (tally.length) {
      const top = tally[0][1];
      const tops = tally.filter((e) => e[1] === top);
      if (tops.length > 1 || top === skip) tie = true;
      else if (top > skip) out = tops[0][0];
    }
    const o = this.players.get(out);
    if (o) o.alive = false;
    this.result = { out, sneak: !!o?.sneak, tally, skip, tie };
    this.phase = 'eject';
    this.end = this.now() + EJECT_TIME;
  }

  private afterEject() {
    const t = this.now();
    this.meeting = null;
    this.phase = 'play';
    for (const p of this.players.values()) {
      if (p.sneak) { p.inkAt = t + this.set.ink; p.sabAt = Math.max(p.sabAt, t + 12); }
    }
    for (const b of this.bots.values()) { b.path = []; b.goal = null; b.workUntil = 0; b.says = []; for (const [k, v] of b.sus) b.sus.set(k, v * 0.6); }
    this.checkWin();
  }

  checkWin() {
    if (this.phase !== 'play' && this.phase !== 'meet' && this.phase !== 'reveal') return;
    const ps = [...this.players.values()].filter((p) => !p.spec);
    const sneaks = ps.filter((p) => p.sneak && p.alive).length;
    const crew = ps.filter((p) => !p.sneak && p.alive).length;
    if (sneaks === 0) this.finish('The crew found every Sneak!', false);
    else if (sneaks >= crew) this.finish(sneaks === 1 ? 'The Sneak took over the sub!' : 'The Sneaks took over the sub!', true);
    else if (this.taskProgress() >= 1 && this.phase === 'play') this.finish('The crew finished every task!', false);
  }

  private finish(text: string, sneaks: boolean) {
    this.phase = 'end';
    this.end = this.now() + END_TIME;
    this.win = { text, sneaks, who: [...this.players.values()].filter((p) => p.sneak).map((p) => p.id) };
    this.sab = { kind: '', end: 0, valves: [false, false] };
    this.meeting = null;
  }

  private backToLobby() {
    this.phase = 'lobby';
    this.win = null;
    this.bodies = [];
    for (const p of this.players.values()) { p.alive = true; p.spec = false; p.sneak = false; p.tasks = []; p.done = new Set(); p.hatch = -1; }
    this.seatAll();
  }

  viewOf(p: P) {
    if (p.sneak) return SNEAK_VIEW;
    return this.sab.kind === 'lights' ? DARK_VIEW : VIEW;
  }

  tick(dt: number) {
    const t = this.now();
    if (this.phase === 'reveal' && t >= this.end) { this.phase = 'play'; this.checkWin(); }
    else if (this.phase === 'meet' && t >= this.end) this.endMeeting();
    else if (this.phase === 'eject' && t >= this.end) this.afterEject();
    else if (this.phase === 'end' && t >= this.end) this.backToLobby();
    if (this.phase === 'play' && this.sab.kind === 'flood' && t >= this.sab.end) this.finish('The sub flooded! The Sneaks win.', true);
    for (const [id, b] of this.bots) {
      const p = this.players.get(id);
      if (p) this.botTick(p, b, dt, t);
    }
  }

  // ---------- bots ----------

  private botTick(p: P, b: Bot, dt: number, t: number) {
    for (let i = b.says.length - 1; i >= 0; i--) if (t >= b.says[i].at) { this.say(p.id, b.says[i].text); b.says.splice(i, 1); }
    if (this.phase === 'meet') {
      if (p.alive && b.voteAt && t >= b.voteAt) { b.voteAt = 0; this.vote(p, this.botVote(p, b)); }
      // vote quickly once everyone real has voted
      const m = this.meeting;
      if (p.alive && b.voteAt && m && [...this.players.values()].filter((o) => o.alive && !o.bot).every((o) => m.votes.has(o.id))) b.voteAt = Math.min(b.voteAt, t + 1 + Math.random() * 2);
      return;
    }
    if (this.phase === 'lobby' || this.phase === 'end') {
      if (t > b.think && !b.path.length) { b.think = t + 2 + Math.random() * 4; this.botGo(p, b, this.randomSpot(p, 12)); }
      this.botWalk(p, b, SPEED * 0.5, dt);
      return;
    }
    if (this.phase !== 'play' || p.spec) return;
    if (!p.alive) { this.ghostBot(p, b, dt, t); return; }
    if (p.sneak) { this.sneakBot(p, b, dt, t); return; }
    this.crewBot(p, b, dt, t);
  }

  private others(p: P) { return [...this.players.values()].filter((o) => o.id !== p.id); }

  private watch(p: P, b: Bot, t: number) {
    const v = this.viewOf(p);
    for (const o of this.others(p)) {
      if (!o.alive || o.hatch >= 0) continue;
      if (canSee(this.map, p.x, p.y, o.x, o.y, v)) b.seen.set(o.id, { t, room: roomAt(this.map, o.x, o.y) });
    }
  }

  private crewBot(p: P, b: Bot, dt: number, t: number) {
    this.watch(p, b, t);
    const v = this.viewOf(p);
    // a body! go and report it
    const body = this.bodies.find((o) => canSee(this.map, p.x, p.y, o.x, o.y, v));
    if (body) {
      if (!b.bodySeen) {
        b.bodySeen = t;
        for (const o of this.others(p)) if (o.alive && dist(o, body) < 4 && canSee(this.map, p.x, p.y, o.x, o.y, v)) b.sus.set(o.id, (b.sus.get(o.id) ?? 0) + 4);
      }
      p.busy = false; b.workUntil = 0;
      if (dist(p, body) < REPORT_RANGE - 0.4 && t - b.bodySeen > 0.6) { this.report(p, body.id); return; }
      if (!b.goal || dist(b.goal, body) > 0.5) { b.path = path(this.map, p.x, p.y, body.x, body.y) ?? []; b.goal = { x: body.x, y: body.y }; }
      this.botWalk(p, b, SPEED * 0.95, dt);
      return;
    }
    b.bodySeen = 0;
    // saw an inking: ring the bell
    if (b.saw && !p.bellUsed && this.players.get(b.saw)?.alive && this.sab.kind !== 'flood') {
      if (dist(p, BELL) < BELL_RANGE - 0.3) { this.bell(p); return; }
      if (!b.goal || dist(b.goal, BELL) > 1) { b.path = path(this.map, p.x, p.y, BELL.x, BELL.y + 2.2) ?? []; b.goal = { x: BELL.x, y: BELL.y + 2.2 }; }
      this.botWalk(p, b, SPEED * 0.95, dt);
      return;
    }
    // sabotage: fix it
    if (this.sab.kind === 'flood') {
      let best = -1, bd = 999;
      VALVES.forEach((vv, i) => { if (!this.sab.valves[i] && dist(p, vv) < bd) { bd = dist(p, vv); best = i; } });
      if (best >= 0) {
        p.busy = false; b.workUntil = 0;
        const vv = VALVES[best];
        if (bd < USE_RANGE) { this.fix(p, best as 0 | 1); return; }
        if (!b.goal || dist(b.goal, vv) > 0.5) { b.path = path(this.map, p.x, p.y, vv.x, vv.y) ?? []; b.goal = { ...vv }; }
        this.botWalk(p, b, SPEED * 0.95, dt);
        return;
      }
    }
    if (this.sab.kind === 'lights') {
      const crewBots = [...this.bots.keys()].map((id) => this.players.get(id)!).filter((o) => o.alive && !o.sneak);
      const closest = crewBots.sort((a, c) => dist(a, LIGHTS) - dist(c, LIGHTS))[0];
      if (closest?.id === p.id) {
        p.busy = false; b.workUntil = 0;
        if (dist(p, LIGHTS) < USE_RANGE) { if (Math.random() < dt * 0.7) this.fix(p, 'lights'); return; }
        if (!b.goal || dist(b.goal, LIGHTS) > 0.5) { b.path = path(this.map, p.x, p.y, LIGHTS.x, LIGHTS.y) ?? []; b.goal = { ...LIGHTS }; }
        this.botWalk(p, b, SPEED * 0.85, dt);
        return;
      }
    }
    this.doTasks(p, b, dt, t, false);
  }

  /** Walk to each task and work at it. Sneaks pretend (`fake`). */
  private doTasks(p: P, b: Bot, dt: number, t: number, fake: boolean) {
    if (b.workUntil) {
      if (t < b.workUntil) { p.busy = true; return; }
      p.busy = false;
      b.workUntil = 0;
      if (!fake) this.taskDone(p, b.work);
      else b.fakeIdx++;
      b.think = t + 0.3 + Math.random();
      return;
    }
    const left = fake ? [p.tasks[b.fakeIdx % p.tasks.length]] : p.tasks.filter((x) => !p.done.has(x));
    const next = left[0];
    if (next == null) {
      if (!b.path.length && t > b.think) { b.think = t + 3 + Math.random() * 4; this.botGo(p, b, this.randomSpot(p, 40)); }
      this.botWalk(p, b, SPEED * 0.75, dt);
      return;
    }
    const def = TASKS[next];
    if (dist(p, def) < 0.6) {
      b.work = next;
      b.workUntil = t + 3 + Math.random() * 3;
      return;
    }
    if (!b.goal || dist(b.goal, def) > 0.3) { b.path = path(this.map, p.x, p.y, def.x, def.y) ?? []; b.goal = { x: def.x, y: def.y }; if (!b.path.length && dist(p, def) > 0.6) { p.x = def.x; p.y = def.y; } }
    this.botWalk(p, b, SPEED * 0.85, dt);
  }

  private sneakBot(p: P, b: Bot, dt: number, t: number) {
    if (p.hatch >= 0) {
      if (t > b.hatchUntil) {
        const links = hatchLinks(p.hatch);
        if (Math.random() < 0.5 && links.length) { this.useHatch(p, links[Math.floor(Math.random() * links.length)]); b.hatchUntil = t + 1 + Math.random(); }
        else { this.useHatch(p, 'out'); b.path = []; b.goal = null; b.target = -1; }
      }
      return;
    }
    if (!this.sab.kind && t >= p.sabAt && Math.random() < dt * 0.04) this.sabotage(p, Math.random() < 0.5 ? 'lights' : 'flood', t);
    const v = this.viewOf(p);
    if (t >= p.inkAt) {
      const crew = this.others(p).filter((o) => o.alive && !o.sneak && !o.spec && o.hatch < 0);
      // someone alone, with nobody else watching
      let prey: P | null = null, pd = 99;
      for (const o of crew) {
        const d = dist(o, p);
        if (d > v || !canSee(this.map, p.x, p.y, o.x, o.y, v)) continue;
        const witnesses = crew.filter((w) => w.id !== o.id && (canSee(this.map, w.x, w.y, o.x, o.y, this.viewOf(w)) || canSee(this.map, w.x, w.y, p.x, p.y, this.viewOf(w))));
        if (witnesses.length) continue;
        if (d < pd) { pd = d; prey = o; }
      }
      if (prey) {
        p.busy = false; b.workUntil = 0;
        if (pd < INK_RANGE - 0.2) {
          this.ink(p, prey, t);
          // get away: a hatch if one is close, or walk off
          const hi = HATCHES.findIndex((h) => dist(h, p) < 5);
          if (hi >= 0 && Math.random() < 0.7) { b.path = path(this.map, p.x, p.y, HATCHES[hi].x, HATCHES[hi].y) ?? []; b.goal = { ...HATCHES[hi] }; b.target = -2; }
          else { this.botGo(p, b, this.randomSpot(p, 40, 10)); b.target = -1; }
          return;
        }
        if (b.target !== prey.id || t > b.think) { b.think = t + 0.3; b.target = prey.id; b.path = path(this.map, p.x, p.y, prey.x, prey.y) ?? []; b.goal = { x: prey.x, y: prey.y }; }
        this.botWalk(p, b, SPEED * 0.98, dt);
        return;
      }
    }
    if (b.target === -2) {
      // heading for a hatch to escape
      const hi = HATCHES.findIndex((h) => dist(h, p) < USE_RANGE);
      if (hi >= 0) { this.useHatch(p, 'in'); b.hatchUntil = t + 0.8 + Math.random(); b.target = -1; return; }
      if (b.path.length) { this.botWalk(p, b, SPEED * 0.95, dt); return; }
      b.target = -1;
    }
    if (b.target === -1 && b.path.length && b.goal && !b.workUntil) { this.botWalk(p, b, SPEED * 0.9, dt); if (b.path.length) return; }
    this.doTasks(p, b, dt, t, true);
  }

  private ghostBot(p: P, b: Bot, dt: number, t: number) {
    const left = p.sneak ? [] : p.tasks.filter((x) => !p.done.has(x));
    if (b.workUntil) {
      if (t >= b.workUntil) { b.workUntil = 0; p.busy = false; this.taskDone(p, b.work); }
      return;
    }
    const goal = left.length ? TASKS[left[0]] : null;
    if (!goal) {
      if (!b.goal || dist(p, b.goal) < 0.3) { const i = this.map.open[Math.floor(Math.random() * this.map.open.length)]; b.goal = { x: i % this.map.w + 0.5, y: ((i / this.map.w) | 0) + 0.5 }; }
    } else b.goal = { x: goal.x, y: goal.y };
    const d = dist(p, b.goal);
    if (d < 0.2) { if (goal) { b.work = left[0]; b.workUntil = t + 3 + Math.random() * 2; p.busy = true; } return; }
    const a = Math.atan2(b.goal.y - p.y, b.goal.x - p.x), s = Math.min(d, GHOST_SPEED * 0.7 * dt);
    const n = floatMove(this.map, p.x, p.y, Math.cos(a) * s, Math.sin(a) * s);
    p.x = n.x; p.y = n.y; p.f = a;
  }

  private randomSpot(p: P, within: number, atLeast = 0) {
    const m = this.map;
    for (let k = 0; k < 30; k++) {
      const i = m.open[Math.floor(Math.random() * m.open.length)];
      const d = Math.hypot(i % m.w + 0.5 - p.x, ((i / m.w) | 0) + 0.5 - p.y);
      if (d < within && d >= atLeast) return i;
    }
    return m.open[Math.floor(Math.random() * m.open.length)];
  }

  private botGo(p: P, b: Bot, i: number) {
    const m = this.map, x = i % m.w + 0.5, y = ((i / m.w) | 0) + 0.5;
    b.path = path(m, p.x, p.y, x, y) ?? [];
    b.goal = b.path.length ? { x, y } : null;
  }

  private botWalk(p: P, b: Bot, speed: number, dt: number) {
    const next = b.path[0];
    if (!next) { b.goal = null; return; }
    if (Math.hypot(next.x - p.x, next.y - p.y) < 0.15) { b.path.shift(); return; }
    const a = Math.atan2(next.y - p.y, next.x - p.x);
    const d = Math.min(Math.hypot(next.x - p.x, next.y - p.y), speed * dt);
    const n = move(this.map, p.x, p.y, Math.cos(a) * d, Math.sin(a) * d, RADIUS);
    if (Math.abs(n.x - p.x) + Math.abs(n.y - p.y) < d * 0.1) { p.x += Math.cos(a) * d * 0.5; p.y += Math.sin(a) * d * 0.5; } // unstick
    else { p.x = n.x; p.y = n.y; }
    p.f = a;
  }

  /** Crew bots that can see `p` right now get suspicious of them (they saw something fishy). */
  private botsSpot(p: P, by: number) {
    for (const [bid, b] of this.bots) {
      const bp = this.players.get(bid)!;
      if (!bp.alive || bp.sneak || bid === p.id) continue;
      if (canSee(this.map, bp.x, bp.y, p.x, p.y, this.viewOf(bp))) { b.sus.set(p.id, (b.sus.get(p.id) ?? 0) + by); b.saw = b.saw || p.id; }
    }
  }

  // ---------- bots in meetings ----------

  private botsMeet(caller: P, body: Body | null) {
    const t = this.now();
    const victim = body ? this.players.get(body.id) : null;
    const room = this.meeting!.room;
    for (const [id, b] of this.bots) {
      const p = this.players.get(id)!;
      b.says = [];
      // whoever they saw near that room not long ago looks suspicious
      if (victim && !p.sneak) for (const [oid, s] of b.seen) if (oid !== id && s.room === room && t - s.t < 25) b.sus.set(oid, (b.sus.get(oid) ?? 0) + 3.5);
      b.voteAt = p.alive ? t + 10 + Math.random() * Math.max(5, this.set.meet - 20) : 0;
      if (!p.alive) continue;
      const at = (s: number) => t + s + Math.random() * 3;
      if (p.id === caller.id) {
        if (victim) b.says.push({ at: at(1.5), text: `I found ${victim.name} in ${room}!` });
        else if (b.saw && this.players.get(b.saw)) b.says.push({ at: at(1.5), text: `I rang the bell! I saw ${this.players.get(b.saw)!.name} do something sneaky!` });
        else b.says.push({ at: at(1.5), text: 'I rang the bell. Something fishy is going on.' });
      }
      if (p.sneak) {
        const crew = this.others(p).filter((o) => o.alive && !o.sneak);
        const pick = crew[Math.floor(Math.random() * crew.length)];
        if (Math.random() < 0.55 && pick) b.says.push({ at: at(5), text: `${pick.name} was acting sus.` });
        else b.says.push({ at: at(4), text: `I was doing tasks in ${roomAt(this.map, TASKS[p.tasks[0]].x, TASKS[p.tasks[0]].y)}.` });
        continue;
      }
      const saw = b.saw && this.players.get(b.saw)?.alive ? this.players.get(b.saw)! : null;
      if (saw) { b.says.push({ at: at(3), text: `It was ${saw.name}! I saw it!` }); continue; }
      const top = this.topSus(b);
      if (top && (b.sus.get(top.id) ?? 0) >= 3) b.says.push({ at: at(4), text: `${top.name} was near the body.` });
      else if (victim) {
        // where was everyone? share a sighting
        const seen = [...b.seen.entries()].filter(([oid]) => this.players.get(oid)?.alive && oid !== p.id).sort((a, c) => c[1].t - a[1].t)[0];
        if (seen && Math.random() < 0.6) b.says.push({ at: at(5), text: `I saw ${this.players.get(seen[0])!.name} in ${seen[1].room}.` });
        else b.says.push({ at: at(5), text: Math.random() < 0.5 ? 'I didn\'t see anything.' : `I was in ${roomAt(this.map, p.x, p.y)}... wait, the bell moved me.` });
      } else if (Math.random() < 0.5) b.says.push({ at: at(4), text: 'Who do we think it is?' });
    }
  }

  private topSus(b: Bot): P | null {
    let best: P | null = null, bs = 0;
    for (const [id, s] of b.sus) { const o = this.players.get(id); if (o?.alive && s > bs) { bs = s; best = o; } }
    return best;
  }

  /** Bots listen to the chat: names said in a meeting get a bit more suspicious. */
  private botsHear(from: number, text: string) {
    const low = text.toLowerCase();
    const accuse = /\b(sus|sneak|saw|it was|vote|ink|did it|kill|caught)\b/.test(low);
    const clear = /\b(not|safe|innocent|with me|clear)\b/.test(low);
    for (const o of this.players.values()) {
      if (o.id === from) continue;
      const first = o.name.toLowerCase().split(' ')[0];
      if (first.length < 2 || !low.includes(first)) continue;
      for (const [id, b] of this.bots) {
        const bp = this.players.get(id)!;
        if (id === o.id || bp.sneak) continue;
        b.sus.set(o.id, (b.sus.get(o.id) ?? 0) + (clear ? -1.5 : accuse ? 2.5 : 1));
      }
    }
  }

  private botVote(p: P, b: Bot): number {
    const m = this.meeting!;
    if (p.sneak) {
      // join the crowd, never vote a fellow sneak
      const counts = new Map<number, number>();
      for (const v of m.votes.values()) if (v !== -1) counts.set(v, (counts.get(v) ?? 0) + 1);
      const best = [...counts.entries()].filter(([id]) => !this.players.get(id)?.sneak && this.players.get(id)?.alive).sort((a, c) => c[1] - a[1])[0];
      if (best) return best[0];
      return -1;
    }
    const top = this.topSus(b);
    if (top && (b.sus.get(top.id) ?? 0) >= 3) return top.id;
    return -1;
  }
}

function newBot(): Bot {
  return { path: [], goal: null, think: 0, workUntil: 0, work: -1, sus: new Map(), saw: 0, seen: new Map(), target: -1, hatchUntil: 0, voteAt: 0, says: [], fakeIdx: 0, bodySeen: 0 };
}
