// The monster park: up to 8 friends, each on their own device. One device opens the park (the
// host) and runs every battle; the others join with its 4-letter code. Each device keeps its own
// monster and save; the park only sees each monster's card.
import { joinRoom, openRoom, type Link, type Room } from './net';
import { cleanCard, type Card } from './monster';
import { cleanMove, fighterFromCard, playTurn, winner, type Fighter, type MoveId, type Side, type TurnEvent } from './battle';

export const MAX_PLAYERS = 8;
const TURN_MS = 25000;
const INVITE_MS = 20000;

export interface PlayerInfo {
  id: number; // 1..8, also shown as P1..P8
  card: Card;
  busy: boolean; // in a battle
}

export interface BattleView {
  id: number;
  side: Side; // which side you are
  fighters: Record<Side, Fighter>;
  turn: number;
  events: TurnEvent[]; // what happened in the turn that just ended
  picked: boolean; // you picked and are waiting for your friend
  secondsLeft: number;
  winner: Side | null;
  forfeit?: boolean; // the other player left
}

export type ToHost =
  | { t: 'hello'; card: Card }
  | { t: 'card'; card: Card }
  | { t: 'challenge'; to: number }
  | { t: 'reply'; from: number; yes: boolean }
  | { t: 'move'; move: MoveId };

export type ToPlayer =
  | { t: 'welcome'; you: number; code: string }
  | { t: 'full' }
  | { t: 'roster'; players: PlayerInfo[] }
  | { t: 'invite'; from: number }
  | { t: 'declined'; by: number; why: string }
  | { t: 'battle'; view: BattleView };

export interface Session {
  host: boolean;
  code: string;
  send(m: ToHost): void;
  /** One listener; messages that came before it are passed on when it's set. */
  onMessage(cb: (m: ToPlayer) => void): void;
  onClose(cb: () => void): void;
  close(): void;
}

// ---------------------------------------------------------------------------
// Host side
// ---------------------------------------------------------------------------
interface Seat {
  id: number;
  send: (m: ToPlayer) => void;
  card: Card | null;
  battle: number | null;
  drop: () => void;
}

interface Battle {
  id: number;
  seats: Record<Side, number>;
  fighters: Record<Side, Fighter>;
  moves: Partial<Record<Side, MoveId>>;
  turn: number;
  events: TurnEvent[];
  deadline: number;
  timer: ReturnType<typeof setTimeout>;
  over: boolean;
}

class Park {
  seats = new Map<number, Seat>();
  invites = new Map<string, ReturnType<typeof setTimeout>>(); // "from>to"
  battles = new Map<number, Battle>();
  nextBattle = 1;

  constructor(public code: string) {}

  freeId(): number | null {
    for (let i = 1; i <= MAX_PLAYERS; i++) if (!this.seats.has(i)) return i;
    return null;
  }

  add(send: (m: ToPlayer) => void, drop: () => void): number | null {
    const id = this.freeId();
    if (id === null) {
      send({ t: 'full' });
      return null;
    }
    this.seats.set(id, { id, send, card: null, battle: null, drop });
    send({ t: 'welcome', you: id, code: this.code });
    return id;
  }

  remove(id: number): void {
    const seat = this.seats.get(id);
    if (!seat) return;
    this.seats.delete(id);
    if (seat.battle !== null) {
      const b = this.battles.get(seat.battle);
      if (b && !b.over) {
        const side: Side = b.seats.a === id ? 'a' : 'b';
        const other: Side = side === 'a' ? 'b' : 'a';
        b.fighters[side].hp = 0;
        this.finish(b, other, true);
      }
    }
    for (const [k, timer] of this.invites) {
      const [from, to] = k.split('>').map(Number);
      if (from === id || to === id) {
        clearTimeout(timer);
        this.invites.delete(k);
      }
    }
    this.roster();
  }

  roster(): void {
    const players: PlayerInfo[] = [];
    for (const s of this.seats.values()) if (s.card) players.push({ id: s.id, card: s.card, busy: s.battle !== null });
    players.sort((a, b) => a.id - b.id);
    for (const s of this.seats.values()) if (s.card) s.send({ t: 'roster', players });
  }

  handle(id: number, raw: unknown): void {
    const seat = this.seats.get(id);
    if (!seat || !raw || typeof raw !== 'object') return;
    const m = raw as ToHost;
    if (m.t === 'hello' || m.t === 'card') {
      const card = cleanCard(m.card);
      if (!card) return;
      seat.card = card;
      this.roster();
    } else if (m.t === 'challenge') {
      const to = this.seats.get(Number(m.to));
      if (!to || to === seat || !seat.card || !to.card) return;
      const no = (why: string) => seat.send({ t: 'declined', by: to.id, why });
      if (to.battle !== null) return no(`${to.card.name} is already battling.`);
      if (!to.card.ready) return no(`${to.card.name} can't battle right now.`);
      const key = `${seat.id}>${to.id}`;
      if (this.invites.has(key)) return;
      this.invites.set(
        key,
        setTimeout(() => {
          this.invites.delete(key);
          no(`${to.card?.name ?? 'They'} didn't answer.`);
        }, INVITE_MS),
      );
      to.send({ t: 'invite', from: seat.id });
    } else if (m.t === 'reply') {
      const from = this.seats.get(Number(m.from));
      const key = `${m.from}>${id}`;
      const timer = this.invites.get(key);
      if (!timer) return;
      clearTimeout(timer);
      this.invites.delete(key);
      if (!from || !from.card || !seat.card) return;
      if (!m.yes) return from.send({ t: 'declined', by: id, why: `${seat.card.name} said not now.` });
      if (from.battle !== null || seat.battle !== null) return from.send({ t: 'declined', by: id, why: 'Someone is already battling.' });
      this.start(from, seat);
    } else if (m.t === 'move') {
      if (seat.battle === null) return;
      const b = this.battles.get(seat.battle);
      if (!b || b.over) return;
      const side: Side = b.seats.a === id ? 'a' : 'b';
      if (b.moves[side]) return;
      b.moves[side] = cleanMove(b.fighters[side], m.move);
      if (b.moves.a && b.moves.b) this.resolve(b);
      else this.sendViews(b, []);
    }
  }

  start(a: Seat, b: Seat): void {
    const id = this.nextBattle++;
    const battle: Battle = {
      id,
      seats: { a: a.id, b: b.id },
      fighters: { a: fighterFromCard(a.card!), b: fighterFromCard(b.card!) },
      moves: {},
      turn: 1,
      events: [],
      deadline: 0,
      timer: setTimeout(() => {}, 0),
      over: false,
    };
    a.battle = id;
    b.battle = id;
    this.battles.set(id, battle);
    // Drop any other invites these two had open.
    for (const [k, timer] of this.invites) {
      const [f, t] = k.split('>').map(Number);
      if ([f, t].some((x) => x === a.id || x === b.id)) {
        clearTimeout(timer);
        this.invites.delete(k);
      }
    }
    this.armTimer(battle);
    this.sendViews(battle, []);
    this.roster();
  }

  armTimer(b: Battle): void {
    clearTimeout(b.timer);
    b.deadline = Date.now() + TURN_MS;
    b.timer = setTimeout(() => {
      // Too slow: whoever hasn't picked does a Bonk.
      if (b.over) return;
      b.moves.a ??= 'tackle';
      b.moves.b ??= 'tackle';
      this.resolve(b);
    }, TURN_MS);
  }

  resolve(b: Battle): void {
    const events = playTurn(b.fighters, { a: b.moves.a!, b: b.moves.b! }, Math.random);
    b.moves = {};
    b.turn++;
    const w = winner(b.fighters);
    if (w) {
      b.events = events;
      this.finish(b, w, false);
    } else {
      this.armTimer(b);
      this.sendViews(b, events);
    }
  }

  finish(b: Battle, w: Side, forfeit: boolean): void {
    b.over = true;
    clearTimeout(b.timer);
    this.sendViews(b, forfeit ? [] : b.events, w, forfeit);
    for (const side of ['a', 'b'] as Side[]) {
      const s = this.seats.get(b.seats[side]);
      if (s) s.battle = null;
    }
    this.battles.delete(b.id);
    this.roster();
  }

  sendViews(b: Battle, events: TurnEvent[], w: Side | null = null, forfeit = false): void {
    for (const side of ['a', 'b'] as Side[]) {
      const s = this.seats.get(b.seats[side]);
      s?.send({
        t: 'battle',
        view: {
          id: b.id,
          side,
          fighters: structuredClone(b.fighters),
          turn: b.turn,
          events,
          picked: !!b.moves[side],
          secondsLeft: Math.max(0, Math.round((b.deadline - Date.now()) / 1000)),
          winner: w,
          forfeit,
        },
      });
    }
  }

  closeAll(): void {
    for (const b of this.battles.values()) clearTimeout(b.timer);
    for (const t of this.invites.values()) clearTimeout(t);
    for (const s of this.seats.values()) s.drop();
  }
}

/** Holds messages until someone listens, so none are lost while the screen is being set up. */
function inbox() {
  const queue: ToPlayer[] = [];
  let cb: ((m: ToPlayer) => void) | null = null;
  return {
    push(m: ToPlayer) {
      if (cb) cb(m);
      else queue.push(m);
    },
    listen(f: (m: ToPlayer) => void) {
      cb = f;
      for (const m of queue.splice(0)) f(m);
    },
  };
}

export async function hostPark(): Promise<Session> {
  const room: Room = await openRoom();
  const park = new Park(room.code);
  const box = inbox();
  const closeCbs: (() => void)[] = [];
  // The host's own device is player 1, talking to the park without the network.
  const myId = park.add(
    (m) => queueMicrotask(() => box.push(structuredClone(m))),
    () => {},
  )!;
  room.onLink((link: Link) => {
    const id = park.add(
      (m) => link.send(m),
      () => link.close(),
    );
    if (id === null) {
      setTimeout(() => link.close(), 500);
      return;
    }
    link.onMessage((m) => park.handle(id, m));
    link.onClose(() => park.remove(id));
  });
  return {
    host: true,
    code: room.code,
    send: (m) => queueMicrotask(() => park.handle(myId, structuredClone(m))),
    onMessage: (cb) => box.listen(cb),
    onClose: (cb) => closeCbs.push(cb),
    close: () => {
      park.closeAll();
      room.close();
      closeCbs.forEach((cb) => cb());
    },
  };
}

export async function joinPark(code: string): Promise<Session> {
  const link = await joinRoom(code);
  const box = inbox();
  link.onMessage((m) => box.push(m as ToPlayer));
  return {
    host: false,
    code,
    send: (m) => link.send(m),
    onMessage: (cb) => box.listen(cb),
    onClose: (cb) => link.onClose(cb),
    close: () => link.close(),
  };
}
