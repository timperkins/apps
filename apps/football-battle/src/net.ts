import { Peer, type DataConnection } from 'peerjs';

// Playing on more than one device: the host's game runs the match, friends
// join with the host's code (or QR link) and send their taps. PeerJS's free
// public server only brokers the WebRTC handshake; game traffic then goes
// straight between the devices. No database needed.

const PREFIX = 'trom-football-battle-';
const OPEN_TIMEOUT = 12000;
/** Letters and numbers that are hard to mix up (no 0/O, 1/I/L). */
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** For testing with a local PeerJS server: ?peer=localhost:9000/myapp. Otherwise the free public one. */
const localPeer = new URLSearchParams(location.search).get('peer');
const OPTS = localPeer
  ? (() => {
      const [hp, ...path] = localPeer.split('/');
      const [host, port] = hp.split(':');
      return { host, port: Number(port) || 9000, path: '/' + path.join('/'), secure: false };
    })()
  : {};

export const randomCode = () =>
  Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

export interface Link {
  send(msg: unknown): void;
  onMessage(cb: (msg: unknown) => void): void;
  onClose(cb: () => void): void;
  close(): void;
}

function wrap(conn: DataConnection): Link {
  const closeCbs: (() => void)[] = [];
  const msgCbs: ((m: unknown) => void)[] = [];
  const early: unknown[] = [];
  let closed = false;
  conn.on('data', (m) => {
    if (msgCbs.length) for (const cb of msgCbs) cb(m);
    else early.push(m);
  });
  const fireClose = () => {
    if (closed) return;
    closed = true;
    for (const cb of closeCbs) cb();
  };
  conn.on('close', fireClose);
  conn.on('error', fireClose);
  // A phone that locks its screen can drop without a close event.
  conn.peerConnection?.addEventListener('iceconnectionstatechange', () => {
    const s = conn.peerConnection?.iceConnectionState;
    if (s === 'failed' || s === 'closed') fireClose();
  });
  return {
    send: (msg) => {
      if (!closed && conn.open)
        try {
          conn.send(msg);
        } catch {
          /* a dropped link closes itself */
        }
    },
    onMessage: (cb) => {
      msgCbs.push(cb);
      for (const m of early.splice(0)) cb(m);
    },
    onClose: (cb) => closeCbs.push(cb),
    close: () => {
      conn.close();
      fireClose();
    },
  };
}

function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${what} took too long`)), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

export interface Room {
  code: string;
  onLink(cb: (link: Link) => void): void;
  close(): void;
}

/** Opens a room with a fresh code. */
export async function openRoom(): Promise<Room> {
  const tryOpen = (code: string) =>
    new Promise<Peer>((resolve, reject) => {
      const peer = new Peer(PREFIX + code, OPTS);
      peer.once('open', () => resolve(peer));
      peer.once('error', (err) => {
        peer.destroy();
        reject(err);
      });
    });
  let peer: Peer | null = null;
  let code = '';
  for (let i = 0; i < 5 && !peer; i++) {
    code = randomCode();
    try {
      peer = await withTimeout(tryOpen(code), OPEN_TIMEOUT, 'Making the room');
    } catch (err) {
      if ((err as { type?: string }).type !== 'unavailable-id') throw err;
    }
  }
  if (!peer) throw new Error('Could not find a free code. Try again.');
  const p = peer;
  const cbs: ((l: Link) => void)[] = [];
  const waiting: Link[] = [];
  p.on('connection', (conn) =>
    conn.on('open', () => {
      const l = wrap(conn);
      if (cbs.length) for (const cb of cbs) cb(l);
      else waiting.push(l);
    }),
  );
  // Losing the handshake server only stops new friends joining; reconnect quietly.
  p.on('disconnected', () => {
    if (!p.destroyed) setTimeout(() => !p.destroyed && p.reconnect(), 1000);
  });
  p.on('error', () => {
    /* each link handles its own errors */
  });
  return {
    code,
    onLink: (cb) => {
      cbs.push(cb);
      for (const l of waiting.splice(0)) cb(l);
    },
    close: () => p.destroy(),
  };
}

/** Joins the room with this code. */
export function joinRoom(code: string): Promise<Link> {
  return withTimeout(
    new Promise<Link>((resolve, reject) => {
      const peer = new Peer(OPTS);
      peer.once('error', (err) => {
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
        conn.once('error', (err) => {
          peer.destroy();
          reject(err);
        });
      });
    }),
    OPEN_TIMEOUT,
    'Joining',
  );
}
