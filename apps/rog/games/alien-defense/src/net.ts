import { Peer, type DataConnection } from 'peerjs';

/**
 * Playing together: up to 8 players on their own devices. The host's device runs the whole
 * battle (the UFOs, the lasers, the coins); every other device sends where its cannon is and what
 * it buys, and draws what the host sends back. PeerJS's free public server only brokers the WebRTC handshake, then game
 * traffic goes straight between the devices.
 *
 * ?net=tabs swaps PeerJS for a BroadcastChannel so two tabs on one computer can test a game.
 * ?peer=localhost:9000/myapp uses a local PeerJS server instead of the public one.
 */

const PREFIX = 'trom-alien-defense-';
const OPEN_TIMEOUT = 12000;
/** Letters and numbers that are hard to mix up (no 0/O, 1/I/L). */
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const MAX_PLAYERS = 8;

const params = new URLSearchParams(location.search);
const TABS = params.get('net') === 'tabs';
const local = params.get('peer');
const OPTS = local
  ? (() => {
      const [hp, ...path] = local.split('/'),
        [host, port] = hp.split(':');
      return { host, port: Number(port) || 9000, path: '/' + path.join('/'), secure: false };
    })()
  : {};

export const randomCode = () =>
  Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
/** What someone typed, as a code: letters and numbers only, upper case, up to 8. */
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

export interface Link {
  send(msg: unknown): void;
  onMessage(cb: (msg: unknown) => void): void;
  onClose(cb: () => void): void;
  close(): void;
}

export interface Host {
  code: string;
  onLink(cb: (link: Link) => void): void;
  close(): void;
}

/** A link that queues messages until someone listens, and fires close once. */
function makeLink(sendRaw: (m: unknown) => void, closeRaw: () => void) {
  const closeCbs: (() => void)[] = [],
    msgCbs: ((m: unknown) => void)[] = [],
    early: unknown[] = [];
  let closed = false;
  const link: Link = {
    send: m => {
      if (!closed) sendRaw(m);
    },
    onMessage: cb => {
      msgCbs.push(cb);
      for (const m of early.splice(0)) cb(m);
    },
    onClose: cb => closeCbs.push(cb),
    close: () => {
      closeRaw();
      fireClose();
    },
  };
  const deliver = (m: unknown) => {
    if (closed) return;
    if (msgCbs.length) for (const cb of msgCbs) cb(m);
    else early.push(m);
  };
  const fireClose = () => {
    if (closed) return;
    closed = true;
    for (const cb of closeCbs) cb();
  };
  return { link, deliver, fireClose };
}

function wrap(conn: DataConnection): Link {
  const { link, deliver, fireClose } = makeLink(
    m => {
      if (conn.open)
        try {
          conn.send(m);
        } catch {
          /* a dropped link closes itself */
        }
    },
    () => conn.close(),
  );
  conn.on('data', deliver);
  conn.on('close', fireClose);
  conn.on('error', fireClose);
  // a phone that locks its screen can drop without a close event; the connection state catches that
  conn.peerConnection?.addEventListener('iceconnectionstatechange', () => {
    const s = conn.peerConnection?.iceConnectionState;
    if (s === 'failed' || s === 'closed' || s === 'disconnected') fireClose();
  });
  return link;
}

function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${what} took too long`)), ms);
    p.then(
      v => {
        clearTimeout(timer);
        resolve(v);
      },
      e => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

/** Opens a room with a fresh code. */
export async function openRoom(): Promise<Host> {
  if (TABS) return openTabsRoom();
  const tryOpen = (code: string) =>
    new Promise<Peer>((resolve, reject) => {
      const peer = new Peer(PREFIX + code, OPTS);
      peer.once('open', () => resolve(peer));
      peer.once('error', err => {
        peer.destroy();
        reject(err);
      });
    });
  let peer: Peer | null = null,
    code = '';
  for (let i = 0; i < 5 && !peer; i++) {
    code = randomCode();
    try {
      peer = await withTimeout(tryOpen(code), OPEN_TIMEOUT, 'Making the room');
    } catch (err) {
      if ((err as { type?: string }).type !== 'unavailable-id') throw err;
    }
  }
  if (!peer) throw new Error('Could not find a free code. Try again.');
  const p = peer,
    cbs: ((l: Link) => void)[] = [],
    waiting: Link[] = [];
  p.on('connection', conn =>
    conn.on('open', () => {
      const l = wrap(conn);
      if (cbs.length) for (const cb of cbs) cb(l);
      else waiting.push(l);
    }),
  );
  // losing the handshake server only stops new friends joining; reconnect quietly
  p.on('disconnected', () => {
    if (!p.destroyed) setTimeout(() => !p.destroyed && p.reconnect(), 1000);
  });
  p.on('error', () => {
    /* each link handles its own errors */
  });
  return {
    code,
    onLink: cb => {
      cbs.push(cb);
      for (const l of waiting.splice(0)) cb(l);
    },
    close: () => p.destroy(),
  };
}

/** Joins the room with this code. */
export function joinRoom(code: string): Promise<Link> {
  if (TABS) return joinTabsRoom(code);
  return withTimeout(
    new Promise<Link>((resolve, reject) => {
      const peer = new Peer(OPTS);
      peer.once('error', err => {
        peer.destroy();
        reject(
          (err as { type?: string }).type === 'peer-unavailable' ? new Error(`No game with the code ${code}`) : err,
        );
      });
      peer.once('open', () => {
        const conn = peer.connect(PREFIX + code, { reliable: true });
        conn.once('open', () => {
          const l = wrap(conn);
          l.onClose(() => peer.destroy());
          resolve(l);
        });
        conn.once('error', err => {
          peer.destroy();
          reject(err);
        });
      });
    }),
    OPEN_TIMEOUT,
    'Joining',
  );
}

// ---- two tabs on one computer (testing) ----

interface TabMsg {
  k: 'hello' | 'welcome' | 'msg' | 'bye';
  from: string;
  to?: string;
  data?: unknown;
}

function openTabsRoom(): Promise<Host> {
  const code = randomCode();
  const ch = new BroadcastChannel('alien-defense-' + code);
  const links = new Map<string, ReturnType<typeof makeLink>>();
  const cbs: ((l: Link) => void)[] = [];
  ch.onmessage = e => {
    const m = e.data as TabMsg;
    if (m.k === 'hello' && !links.has(m.from)) {
      const id = m.from;
      const made = makeLink(
        data => ch.postMessage({ k: 'msg', from: 'host', to: id, data } satisfies TabMsg),
        () => ch.postMessage({ k: 'bye', from: 'host', to: id } satisfies TabMsg),
      );
      links.set(id, made);
      made.link.onClose(() => links.delete(id));
      ch.postMessage({ k: 'welcome', from: 'host', to: id } satisfies TabMsg);
      for (const cb of cbs) cb(made.link);
    } else if (m.k === 'msg' && m.to === 'host') links.get(m.from)?.deliver(m.data);
    else if (m.k === 'bye' && m.to === 'host') links.get(m.from)?.fireClose();
  };
  addEventListener('pagehide', () => ch.postMessage({ k: 'bye', from: 'host' } satisfies TabMsg));
  return Promise.resolve({
    code,
    onLink: cb => cbs.push(cb),
    close: () => {
      ch.postMessage({ k: 'bye', from: 'host' } satisfies TabMsg);
      for (const l of links.values()) l.fireClose();
      ch.close();
    },
  });
}

function joinTabsRoom(code: string): Promise<Link> {
  const me = Math.random().toString(36).slice(2);
  const ch = new BroadcastChannel('alien-defense-' + code);
  const made = makeLink(
    data => ch.postMessage({ k: 'msg', from: me, to: 'host', data } satisfies TabMsg),
    () => {
      ch.postMessage({ k: 'bye', from: me, to: 'host' } satisfies TabMsg);
      ch.close();
    },
  );
  addEventListener('pagehide', () => ch.postMessage({ k: 'bye', from: me, to: 'host' } satisfies TabMsg));
  return withTimeout(
    new Promise<Link>(resolve => {
      ch.onmessage = e => {
        const m = e.data as TabMsg;
        if (m.from !== 'host') return;
        if (m.k === 'welcome' && m.to === me) resolve(made.link);
        else if (m.k === 'msg' && m.to === me) made.deliver(m.data);
        else if (m.k === 'bye' && (!m.to || m.to === me)) made.fireClose();
      };
      ch.postMessage({ k: 'hello', from: me } satisfies TabMsg);
    }),
    3000,
    'Joining',
  ).catch(() => {
    ch.close();
    throw new Error(`No game with the code ${code}`);
  });
}
