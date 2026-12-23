// What every mini game in 2p Games gets when a match starts: who's playing, and a way to talk.
import type { Character } from '../../hub/character';

export type Mode = 'factory' | 'knights' | 'bedwars' | 'steal' | 'blocks';

/** 0 Really easy, 1 Easy, 2 Mid, 3 Hard. */
export type BotLevel = 0 | 1 | 2 | 3;
export const BOT_LEVELS = ['Really easy', 'Easy', 'Mid', 'Hard'] as const;

export interface Player {
  slot: number; // 0 is the host; 1–7 friends; bots use 8 and up
  name: string;
  team: number; // knights: 0 blue, 1 red (Bed Wars picks teams inside the game)
  bot: boolean;
  /** Their My Character (bots have none, and the game makes one up). */
  look?: Character;
}

export interface Match {
  mode: Mode;
  me: number;
  host: boolean;
  /** Playing alone, with no one connected (bots only). */
  solo: boolean;
  players: Player[];
  seed: number;
  /** How good the bots are (only the host runs them). */
  botLevel: BotLevel;
  /** Friend → host. */
  send(msg: unknown): void;
  /** Host → one friend. */
  sendTo(slot: number, msg: unknown): void;
  /** Host → every friend. */
  broadcast(msg: unknown): void;
  /**
   * The fast lane: unordered and never resent, so one lost packet doesn't hold up the rest. Only for messages
   * the next one replaces (snapshots, held buttons, positions), never for one-time things.
   */
  sendFast(msg: unknown): void;
  broadcastFast(msg: unknown): void;
  /** On the host, `from` is the friend's slot; on a friend it is always 0. */
  onMsg(cb: (from: number, msg: any) => void): void; // eslint-disable-line @typescript-eslint/no-explicit-any
  /** Host only: someone joined after the start. */
  onJoin(cb: (p: Player) => void): void;
  /** Host: a friend left. Friend: the host closed the game (slot 0). */
  onLeave(cb: (slot: number) => void): void;
  /** Back to the 2p Games menu. */
  quit(): void;
}

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const fmt = (n: number) => n < 100 && n % 1 > 0.05 ? n.toFixed(1) : n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1)}k` : `${Math.floor(n)}`;
