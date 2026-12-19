// Playing on several devices (up to 8 players). The host's device runs the hotel; every device that
// joins gets its own player. Each device moves its own player and the host sends the whole hotel
// back ten times a second.
import { CONNECT_TIMEOUT_MS, HostHub, connectToHost, type GuestLink } from './rtc';
import { createRoom, joinRoom } from './rooms';
import { ensureUser } from './firebase';
import { addPlayer, findPlayer, players, removePlayer, MAX_PLAYERS, type Hotel, type Player } from '../sim/hotel';
import type { GuestMessage, HostMessage } from './protocol';

const SEND_EVERY_MS = 100;
const MAX_BUFFERED = 512 * 1024; // skip a snapshot rather than queue them up on a slow link

/** The address another device opens to join, also shown as a QR code. */
export function joinUrl(code: string): string {
  return `${location.origin}${location.pathname}?join=${code}`;
}

export interface HostEvents {
  /** `slot` is 1..7: the player's colour and "P2".."P8" tag. */
  onJoined(slot: number): void;
  onLeft(slot: number): void;
}

export class OnlineHost {
  code: string | null = null;
  private hub: HostHub | null = null;
  /** Devices playing right now, with where they last said their player is. */
  private guests = new Map<string, GuestMessage | null>();
  private lastSent = 0;

  constructor(
    private hotel: () => Hotel,
    private events: HostEvents,
  ) {}

  get connected() {
    return this.guests.size > 0;
  }

  /** How many players are in the hotel, counting this device. */
  get count() {
    return players(this.hotel()).length;
  }

  readonly max = MAX_PLAYERS;

  /** Make a room and wait for devices to join it. Safe to call again. */
  async open(): Promise<string> {
    if (this.code) return this.code;
    const user = await ensureUser();
    const code = await createRoom(user.uid);
    this.code = code;
    this.hub = new HostHub(code, {
      onConnected: (uid) => {
        if (!addPlayer(this.hotel(), uid)) {
          this.hub?.send(uid, { t: 'full' });
          return;
        }
        this.guests.set(uid, null);
        this.events.onJoined(findPlayer(this.hotel(), uid)?.slot ?? 1);
        this.sendTo(uid, JSON.stringify({ t: 'state', hotel: this.hotel() }));
      },
      onDisconnected: (uid) => {
        if (!this.guests.has(uid)) return;
        const slot = findPlayer(this.hotel(), uid)?.slot ?? 1;
        this.guests.delete(uid);
        removePlayer(this.hotel(), uid);
        this.events.onLeft(slot);
      },
      onMessage: (uid, msg) => {
        if (this.guests.has(uid) && msg.t === 'me') this.guests.set(uid, msg);
      },
    });
    return code;
  }

  /** Put each friend's player where their device says they are. Call before and after each tick. */
  applyRemote() {
    const h = this.hotel();
    for (const [uid, msg] of this.guests) {
      const p = msg && findPlayer(h, uid);
      if (!p) continue;
      p.pos = { ...msg.pos };
      p.heading = msg.heading;
      p.moving = msg.moving;
    }
  }

  /** Send the hotel to every other device if it's time. */
  update(now: number) {
    if (!this.guests.size || now - this.lastSent < SEND_EVERY_MS) return;
    this.lastSent = now;
    const text = JSON.stringify({ t: 'state', hotel: this.hotel() });
    for (const uid of this.guests.keys()) this.sendTo(uid, text);
  }

  private sendTo(uid: string, text: string) {
    if (!this.hub || this.hub.buffered(uid) > MAX_BUFFERED) return;
    this.hub.send(uid, text);
  }

  close() {
    for (const uid of this.guests.keys()) {
      this.hub?.send(uid, { t: 'bye' });
      removePlayer(this.hotel(), uid);
    }
    this.hub?.close();
    this.hub = null;
    this.code = null;
    this.guests.clear();
  }
}

export interface Guest {
  /** This device's own id: its player in the hotel has the same id. */
  readonly id: string;
  /** Tell the host where this device's player is. */
  sendMe(p: Player): void;
  close(): void;
}

/** Join a host by room code. Resolves once the link is open; states arrive through onState. */
export async function joinOnline(
  code: string,
  onState: (h: Hotel) => void,
  onClosed: (reason: 'bye' | 'full' | 'lost') => void,
): Promise<Guest> {
  const user = await ensureUser();
  await joinRoom(code, user.uid);
  let link: GuestLink | null = null;
  let lastSent = 0;
  const onMessage = (msg: HostMessage) => {
    if (msg.t === 'state') onState(msg.hotel);
    if (msg.t === 'bye' || msg.t === 'full') {
      link?.close();
      onClosed(msg.t);
    }
  };
  link = await connectToHost(code, user.uid, onMessage, () => onClosed('lost'));
  return {
    id: user.uid,
    sendMe(p) {
      const now = performance.now();
      if (now - lastSent < 50) return;
      lastSent = now;
      link?.sendInput({ t: 'me', pos: p.pos, heading: p.heading, moving: p.moving });
    },
    close() {
      link?.close();
    },
  };
}

export { CONNECT_TIMEOUT_MS };
