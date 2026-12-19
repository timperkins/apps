// Playing together on several devices (up to 8 players). The host's device runs the game; every
// device that joins gets its own lumberjack. Each device walks its own player and tells the host
// where it is; the host sends the whole game back ten times a second.
import { CONNECT_TIMEOUT_MS, HostHub, connectToHost, type GuestLink } from './rtc';
import { createRoom, joinRoom } from './rooms';
import { ensureUser } from './firebase';
import { MAX_PLAYERS, type Game, type PlayerPose, type Snapshot, type UpgradeId } from '../game';
import type { GuestMessage, HostMessage } from './protocol';

const SEND_EVERY_MS = 100;
const MAX_BUFFERED = 512 * 1024; // skip a snapshot rather than queue them up on a slow link

/** The address another device opens to join, also shown as a QR code. */
export function joinUrl(code: string): string {
  return `${location.origin}${location.pathname}?join=${code}`;
}

/** Two decimals is plenty for drawing, and keeps each snapshot small. */
const round = (_: string, v: unknown) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v);

export interface HostEvents {
  /** `n` is the player's number, 2..8. */
  onJoined(n: number): void;
  onLeft(n: number): void;
}

export class OnlineHost {
  code: string | null = null;
  readonly max = MAX_PLAYERS;
  private hub: HostHub | null = null;
  private guests = new Set<string>();
  private lastSent = 0;

  constructor(
    private game: Game,
    private events: HostEvents,
  ) {}

  get connected() {
    return this.guests.size > 0;
  }

  /** Players in the game, counting this device. */
  get count() {
    return this.game.playerCount;
  }

  /** Make a room and wait for devices to join it. Safe to call again. */
  async open(): Promise<string> {
    if (this.code) return this.code;
    const user = await ensureUser();
    const code = await createRoom(user.uid);
    this.code = code;
    this.game.role = 'host';
    this.hub = new HostHub(code, {
      onConnected: (uid) => {
        const slot = this.game.addPlayer(uid);
        if (slot === null) {
          this.hub?.send(uid, { t: 'full' });
          return;
        }
        this.guests.add(uid);
        this.events.onJoined(slot + 1);
        this.sendAll();
      },
      onDisconnected: (uid) => {
        if (!this.guests.delete(uid)) return;
        const slot = this.game.removePlayer(uid);
        if (slot !== null) this.events.onLeft(slot + 1);
      },
      onMessage: (uid, msg) => {
        if (!this.guests.has(uid)) return;
        if (msg.t === 'me') this.game.setPose(uid, msg.pose);
        if (msg.t === 'buy') this.game.buy(msg.id);
      },
    });
    return code;
  }

  /** Send the game to every other device if it's time. Call once a frame. */
  update(now: number) {
    if (!this.guests.size || now - this.lastSent < SEND_EVERY_MS) return;
    this.sendAll(now);
  }

  private sendAll(now = performance.now()) {
    if (!this.hub) return;
    this.lastSent = now;
    const text = JSON.stringify({ t: 'state', s: this.game.snapshot() } satisfies HostMessage, round);
    for (const uid of this.guests) {
      if (this.hub.buffered(uid) <= MAX_BUFFERED) this.hub.send(uid, text);
    }
  }

  close() {
    for (const uid of this.guests) {
      this.hub?.send(uid, { t: 'bye' });
      this.game.removePlayer(uid);
    }
    this.hub?.close();
    this.hub = null;
    this.code = null;
    this.guests.clear();
  }
}

export interface Guest {
  /** This device's id: its player in the game has the same id. */
  readonly id: string;
  sendPose(pose: PlayerPose): void;
  buy(id: UpgradeId): void;
  close(): void;
}

/** Join a host by room code. Resolves once the link is open; snapshots arrive through onState. */
export async function joinOnline(
  code: string,
  onState: (s: Snapshot) => void,
  onClosed: (reason: 'bye' | 'full' | 'lost') => void,
): Promise<Guest> {
  const user = await ensureUser();
  await joinRoom(code, user.uid);
  let link: GuestLink | null = null;
  let lastSent = 0;
  let closed = false;
  const end = (reason: 'bye' | 'full' | 'lost') => {
    if (closed) return;
    closed = true;
    link?.close();
    onClosed(reason);
  };
  const onMessage = (msg: HostMessage) => {
    if (msg.t === 'state') onState(msg.s);
    if (msg.t === 'bye' || msg.t === 'full') end(msg.t);
  };
  link = await connectToHost(code, user.uid, onMessage, () => end('lost'));
  return {
    id: user.uid,
    sendPose(pose) {
      const now = performance.now();
      if (now - lastSent < 50) return;
      lastSent = now;
      link?.sendInput({ t: 'me', pose });
    },
    buy(id) {
      link?.sendControl({ t: 'buy', id });
    },
    close() {
      closed = true;
      link?.close();
    },
  };
}

export { CONNECT_TIMEOUT_MS };
