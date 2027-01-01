// The arena host: up to 8 players on their own devices, plus bots. One device (the host) runs
// the fight and sends everyone snapshots; the others send their stick and buttons. Solo play is
// the same host with no room, just you and wild bugs.
import { joinRoom, openRoom, type Link, type Room } from './net';
import { cleanCard, SPECIES, type Bout, type Card } from './bugs';
import { COLORS, forfeit, infoOf, newWorld, noInput, snapOf, step, wildEntries, type Entry, type FighterInfo, type Input, type Snap, type World } from './sim';

export const MAX_PLAYERS = 8;
const TICK = 1 / 30;

export interface LobbyPlayer {
  id: number;
  color: string;
  card: Card;
}
export interface Result {
  id: number;
  name: string;
  color: string;
  species: Card['species'];
  place: number;
  kos: number;
  bot: boolean;
}

export type ToHost = { t: 'hello'; card: Card } | { t: 'card'; card: Card } | { t: 'in'; i: Input };

export type ToPlayer =
  | { t: 'welcome'; you: number; code: string }
  | { t: 'full' }
  | { t: 'lobby'; players: LobbyPlayer[]; bots: number; playing: boolean }
  | { t: 'start'; info: FighterInfo[] }
  | { t: 'snap'; s: Snap }
  | { t: 'over'; results: Result[] };

export interface Session {
  host: Arena | null; // set on the device running the arena
  code: string; // '' for solo
  send(m: ToHost): void;
  /** One listener; messages that came before it are passed on when it's set. */
  onMessage(cb: (m: ToPlayer) => void): void;
  onClose(cb: () => void): void;
  close(): void;
}

interface Seat {
  id: number;
  send: (m: ToPlayer) => void;
  card: Card | null;
  input: Input;
  drop: () => void;
}

export class Arena {
  seats = new Map<number, Seat>();
  bots = 0;
  botSkill = 0.5;
  /** A league battle, instead of wild bugs. */
  bout: Bout | null = null;
  world: World | null = null;
  info: FighterInfo[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private ticks = 0;
  private last = 0;
  room: Room | null = null;
  code = '';

  constructor(room: Room | null) {
    this.room = room;
    this.code = room?.code ?? '';
    room?.onLink((link) => this.addLink(link));
  }

  get playing(): boolean {
    return !!this.world && !this.world.over;
  }

  freeId(): number {
    for (let i = 1; i <= MAX_PLAYERS; i++) if (!this.seats.has(i)) return i;
    return 0;
  }

  addSeat(send: (m: ToPlayer) => void, drop: () => void): Seat | null {
    const id = this.freeId();
    if (!id) return null;
    const seat: Seat = { id, send, card: null, input: noInput(), drop };
    this.seats.set(id, seat);
    if (this.bots > MAX_PLAYERS - this.seats.size) this.bots = MAX_PLAYERS - this.seats.size;
    send({ t: 'welcome', you: id, code: this.code });
    if (this.world) send({ t: 'start', info: this.info });
    return seat;
  }

  private addLink(link: Link): void {
    const seat = this.addSeat(
      (m) => link.send(m),
      () => link.close(),
    );
    if (!seat) {
      link.send({ t: 'full' });
      setTimeout(() => link.close(), 500);
      return;
    }
    link.onMessage((raw) => this.handle(seat.id, raw as ToHost));
    link.onClose(() => this.leave(seat.id));
  }

  handle(id: number, m: ToHost): void {
    const seat = this.seats.get(id);
    if (!seat || !m || typeof m !== 'object') return;
    if (m.t === 'hello' || m.t === 'card') {
      const card = cleanCard(m.card);
      if (card) seat.card = card;
      this.broadcastLobby();
    } else if (m.t === 'in' && m.i) {
      const i = m.i;
      const clamp = (n: unknown) => Math.max(-1, Math.min(1, Number(n) || 0));
      seat.input.mx = clamp(i.mx);
      seat.input.my = clamp(i.my);
      seat.input.bite = !!i.bite;
      seat.input.sp = Math.max(seat.input.sp, Math.floor(Number(i.sp) || 0));
    }
  }

  leave(id: number): void {
    if (!this.seats.delete(id)) return;
    if (this.world) forfeit(this.world, id);
    this.broadcastLobby();
  }

  setBots(n: number): void {
    this.bots = Math.max(0, Math.min(MAX_PLAYERS - this.seats.size, n));
    this.broadcastLobby();
  }

  broadcast(m: ToPlayer): void {
    for (const s of this.seats.values()) s.send(m);
  }

  broadcastLobby(): void {
    const players = [...this.seats.values()].filter((s) => s.card).map((s) => ({ id: s.id, color: COLORS[(s.id - 1) % COLORS.length], card: s.card! }));
    this.broadcast({ t: 'lobby', players, bots: this.bots, playing: this.playing });
  }

  /** Starts a round with everyone who has a bug, plus the bots. Needs 2 bugs. */
  start(): boolean {
    if (this.playing) return false;
    const entries: Entry[] = [];
    let topLevel = 1;
    for (const s of this.seats.values()) {
      if (!s.card) continue;
      s.input = noInput();
      entries.push({ id: s.id, name: s.card.name, color: COLORS[(s.id - 1) % COLORS.length], card: s.card, bot: false });
      topLevel = Math.max(topLevel, s.card.level);
    }
    const avg = entries.length ? Math.round(entries.reduce((a, e) => a + e.card.level, 0) / entries.length) : topLevel;
    const bots = Math.min(this.bots, MAX_PLAYERS - entries.length);
    const bout = this.bout;
    if (bout)
      bout.foes.forEach(([species, level], i) => {
        const giant = i === bout.foes.length - 1 ? bout.giant : undefined;
        const name = giant?.name ?? `${['Big', 'Old', 'Mad', 'Quick', 'Tough', 'Sly'][i % 6]} ${SPECIES[species].name.split(' ').pop()}`;
        entries.push({ id: 100 + i, name, color: COLORS[(i + 1) % COLORS.length], card: { name: '', species, level }, bot: true, skill: bout.skill, gang: bout.gang, might: bout.might, giant });
      });
    else entries.push(...wildEntries(avg, bots, 100, Math.random, this.botSkill));
    if (entries.length < 2) return false;
    const w = newWorld(entries);
    for (const f of w.fighters) {
      const seat = this.seats.get(f.id);
      if (seat && !f.bot) f.input = seat.input;
    }
    this.world = w;
    this.info = w.fighters.map(infoOf);
    this.broadcast({ t: 'start', info: this.info });
    this.ticks = 0;
    this.last = performance.now();
    this.timer = setInterval(() => this.tick(), 1000 * TICK);
    this.broadcastLobby();
    return true;
  }

  private tick(): void {
    const w = this.world;
    if (!w) return;
    // Catch up if the timer ran late (phones slow timers down), but never by more than 0.25 s.
    const now = performance.now();
    let dt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    while (dt > 0.001 && !w.over) {
      const d = Math.min(TICK, dt);
      step(w, d);
      dt -= d;
    }
    this.ticks++;
    if (this.ticks % 2 === 0 || w.over) {
      this.broadcast({ t: 'snap', s: snapOf(w) });
      w.events = [];
    }
    if (w.over) {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      const results: Result[] = w.fighters
        .map((f) => ({ id: f.id, name: f.name, color: f.color, species: f.species, place: f.place || 1, kos: f.kos, bot: f.bot }))
        .sort((a, b) => a.place - b.place);
      this.broadcast({ t: 'over', results });
      this.broadcastLobby();
    }
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.room?.close();
    for (const s of [...this.seats.values()]) if (s.id !== 1) s.drop();
  }
}

/** The local player's view of an arena running on this device. */
function localSession(arena: Arena): Session {
  const queue: ToPlayer[] = [];
  let listener: ((m: ToPlayer) => void) | null = null;
  const closeCbs: (() => void)[] = [];
  const seat = arena.addSeat(
    (m) => (listener ? listener(m) : queue.push(m)),
    () => {},
  )!;
  return {
    host: arena,
    code: arena.code,
    send: (m) => arena.handle(seat.id, m),
    onMessage(cb) {
      listener = cb;
      for (const m of queue.splice(0)) cb(m);
    },
    onClose: (cb) => closeCbs.push(cb),
    close() {
      arena.stop();
      for (const cb of closeCbs) cb();
    },
  };
}

export function soloSession(): Session {
  return localSession(new Arena(null));
}

export async function hostSession(): Promise<Session> {
  const room = await openRoom();
  return localSession(new Arena(room));
}

export async function joinSession(code: string): Promise<Session> {
  const link = await joinRoom(code);
  const queue: ToPlayer[] = [];
  let listener: ((m: ToPlayer) => void) | null = null;
  link.onMessage((m) => (listener ? listener(m as ToPlayer) : queue.push(m as ToPlayer)));
  return {
    host: null,
    code,
    send: (m) => link.send(m),
    onMessage(cb) {
      listener = cb;
      for (const m of queue.splice(0)) cb(m);
    },
    onClose: (cb) => link.onClose(cb),
    close: () => link.close(),
  };
}
