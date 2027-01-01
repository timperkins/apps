// Playing with friends: one device hosts, the others link to it directly.
// Loaded only when somebody makes or joins a room.
import { ensureUser } from './firebase';
import { closeRoom, createRoom, findRoom } from './rooms';
import { connectToHost, HostHub, type HostLink } from './rtc';

const MAX_GUESTS = 7;
/** What guests tell each other in a battle. Everything else is between them and the host. */
const SHARED = ['s', 'shot', 'gone', 'cut', 'zap', 'push', 'ko'];

export interface Net {
  readonly host: boolean;
  readonly uid: string;
  readonly code: string;
  /** To everyone else in the room. Quick messages may get lost, the others never do. */
  send(msg: unknown, quick?: boolean): void;
  /** Host only: to one guest. */
  to(uid: string, msg: unknown): void;
  onMessage: (from: string, msg: Record<string, unknown>) => void;
  onJoin: (uid: string) => void;
  onLeave: (uid: string) => void;
  close(): void;
}

export async function host(): Promise<Net> {
  const user = await ensureUser();
  const code = await createRoom(user.uid);
  const guests = new Set<string>();
  const net: Net = {
    host: true,
    uid: user.uid,
    code,
    send(msg, quick) {
      for (const g of guests) quick ? hub.fast(g, msg) : hub.ctl(g, msg);
    },
    to: (uid, msg) => hub.ctl(uid, msg),
    onMessage: () => {},
    onJoin: () => {},
    onLeave: () => {},
    close() {
      hub.close();
      void closeRoom(code).catch(() => {});
    },
  };
  const hub = new HostHub(code, {
    onConnected(uid) {
      if (guests.size >= MAX_GUESTS) return hub.kick(uid);
      guests.add(uid);
      net.onJoin(uid);
    },
    onDisconnected(uid) {
      if (guests.delete(uid)) net.onLeave(uid);
    },
    onMessage(uid, msg) {
      if (!guests.has(uid) || !msg || typeof msg !== 'object') return;
      // pass it on to the other guests
      const quick = msg.t === 's';
      if (SHARED.includes(msg.t)) for (const g of guests) if (g !== uid) quick ? hub.fast(g, msg) : hub.ctl(g, msg);
      net.onMessage(uid, msg);
    },
  });
  return net;
}

export class NoRoom extends Error {
  name = 'NoRoom';
}

export async function join(code: string): Promise<Net> {
  const user = await ensureUser();
  if (!(await findRoom(code))) throw new NoRoom(code);
  let link: HostLink | undefined;
  const early: Record<string, unknown>[] = [];
  let ready = false;
  const net: Net = {
    host: false,
    uid: user.uid,
    code,
    send: (msg, quick) => (quick ? link?.fast(msg) : link?.ctl(msg)),
    to() {},
    onMessage: () => {},
    onJoin: () => {},
    onLeave: () => {},
    close: () => link?.close(),
  };
  link = await connectToHost(code, user.uid, (msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (ready) net.onMessage('host', msg);
    else early.push(msg);
  }, () => net.onLeave('host'));
  // whatever came in before the lobby was listening
  setTimeout(() => {
    ready = true;
    for (const m of early) net.onMessage('host', m);
  });
  return net;
}
