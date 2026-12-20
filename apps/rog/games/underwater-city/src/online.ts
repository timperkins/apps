// Building together: up to 8 friends, each on their own device. One device opens its city to
// friends (the host) and runs it; the others join with a 4-letter code, send their taps to the
// host and draw the city snapshots it sends back. Everyone shares one pearl purse.
import { joinRoom, openRoom, type Link, type Room } from './net';
import { cleanAction, cleanCity, type Action, type City, type CityEvent } from './game';

export const MAX_PLAYERS = 8;
export const COLORS = ['#ff5d73', '#ffd23f', '#3ddc97', '#4cc9f0', '#b388ff', '#ff9f1c', '#f15bb5', '#e8e8e8'];

export interface PlayerInfo {
  id: number; // 1..8
  name: string;
}

export type ToHost = { t: 'hello'; name: string } | { t: 'act'; a: Action };

export type ToPlayer =
  | { t: 'welcome'; you: number; code: string }
  | { t: 'full' }
  | { t: 'state'; city: City; players: PlayerInfo[] }
  | { t: 'events'; events: CityEvent[] }
  | { t: 'error'; text: string };

export const cleanName = (s: unknown) =>
  (typeof s === 'string' ? s : '')
    .replace(/[<>&"']/g, '')
    .trim()
    .slice(0, 14) || 'Fish friend';

/** What the host's game loop needs from the room. */
export interface HostRoom {
  code: string;
  players(): PlayerInfo[];
  broadcast(m: ToPlayer): void;
  close(): void;
}

interface Seat {
  info: PlayerInfo;
  link: Link;
}

/**
 * Open the host's city to friends. `act` runs a joined player's action on the host's city and
 * returns its result; the host sends state after each one and on its own timer.
 */
export async function hostCity(
  hostName: string,
  act: (a: Action, by: number) => { events: CityEvent[]; error?: string },
  onRoster: () => void,
): Promise<HostRoom> {
  const room: Room = await openRoom();
  const seats = new Map<number, Seat>();
  const me: PlayerInfo = { id: 1, name: cleanName(hostName) };
  const players = () => [me, ...[...seats.values()].map((s) => s.info)].sort((a, b) => a.id - b.id);
  const broadcast = (m: ToPlayer) => {
    for (const s of seats.values()) s.link.send(m);
  };
  room.onLink((link) => {
    let id = 0;
    for (let i = 2; i <= MAX_PLAYERS; i++)
      if (!seats.has(i)) {
        id = i;
        break;
      }
    if (!id) {
      link.send({ t: 'full' } satisfies ToPlayer);
      setTimeout(() => link.close(), 500);
      return;
    }
    const seat: Seat = { info: { id, name: 'Fish friend' }, link };
    seats.set(id, seat);
    link.send({ t: 'welcome', you: id, code: room.code } satisfies ToPlayer);
    link.onMessage((raw) => {
      const m = raw as ToHost;
      if (!m || typeof m !== 'object') return;
      if (m.t === 'hello') {
        seat.info.name = cleanName(m.name);
        onRoster();
      } else if (m.t === 'act') {
        const a = cleanAction(m.a);
        if (!a) return;
        const res = act(a, id);
        if (res.error) link.send({ t: 'error', text: res.error } satisfies ToPlayer);
      }
    });
    link.onClose(() => {
      seats.delete(id);
      onRoster();
    });
    onRoster();
  });
  return {
    code: room.code,
    players,
    broadcast,
    close: () => {
      for (const s of seats.values()) s.link.close();
      room.close();
    },
  };
}

/** A joined player's side. */
export interface Guest {
  code: string;
  send(m: ToHost): void;
  onMessage(cb: (m: ToPlayer) => void): void;
  onClose(cb: () => void): void;
  close(): void;
}

export async function joinCity(code: string, name: string): Promise<Guest> {
  const link = await joinRoom(code);
  const pending: ToPlayer[] = [];
  let cb: ((m: ToPlayer) => void) | null = null;
  link.onMessage((raw) => {
    const m = raw as ToPlayer;
    if (!m || typeof m !== 'object') return;
    if (m.t === 'state') {
      const city = cleanCity(m.city);
      if (!city) return;
      m.city = city;
      m.players = Array.isArray(m.players) ? m.players.slice(0, MAX_PLAYERS).map((p) => ({ id: Number(p.id) || 0, name: cleanName(p.name) })) : [];
    }
    if (cb) cb(m);
    else pending.push(m);
  });
  link.send({ t: 'hello', name } satisfies ToHost);
  return {
    code,
    send: (m) => link.send(m),
    onMessage: (f) => {
      cb = f;
      for (const m of pending.splice(0)) f(m);
    },
    onClose: (f) => link.onClose(f),
    close: () => link.close(),
  };
}
