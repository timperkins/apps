import { Peer, type DataConnection } from 'peerjs';

/**
 * Connections between friends' devices. One device hosts the game (it runs the world); the
 * others join with a 4-letter room code. PeerJS's free public server only sets each
 * connection up; game traffic then goes straight between the devices over WebRTC.
 *
 * `?net=tabs` swaps in a BroadcastChannel transport so two browser tabs can play together
 * without the PeerJS server (handy for testing).
 */

export interface Link {
  send(msg: unknown): void;
  onMessage(cb: (msg: unknown) => void): void;
  onClose(cb: () => void): void;
  close(): void;
}
export interface Room {
  code: string;
  onLink(cb: (link: Link) => void): void;
  close(): void;
}

const PREFIX = 'space-restaurant-room-';
const TIMEOUT = 15000;
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // no I, L or O, which look like 1 and 0

export function randomCode(): string {
  let s = '';
  for (let i = 0; i < 4; i++) s += LETTERS[Math.floor(Math.random() * LETTERS.length)];
  return s;
}
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

function withTimeout<T>(p: Promise<T>, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${what} took too long`)), TIMEOUT);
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

// ---------------------------------------------------------------------------
// PeerJS
// ---------------------------------------------------------------------------
function wrapConn(conn: DataConnection): Link {
  const closeCbs: (() => void)[] = [];
  let closed = false;
  const fireClose = () => {
    if (closed) return;
    closed = true;
    for (const cb of closeCbs) cb();
  };
  conn.on('close', fireClose);
  conn.on('error', fireClose);
  // A phone that locks its screen can drop without a close event; ICE state catches that.
  conn.peerConnection?.addEventListener('iceconnectionstatechange', () => {
    const s = conn.peerConnection?.iceConnectionState;
    if (s === 'failed' || s === 'closed') fireClose();
  });
  return {
    send: (msg) => {
      if (!closed && conn.open) conn.send(msg);
    },
    onMessage: (cb) => conn.on('data', cb),
    onClose: (cb) => closeCbs.push(cb),
    close: () => {
      conn.close();
      fireClose();
    },
  };
}

function tryOpen(code: string): Promise<Peer> {
  return new Promise((resolve, reject) => {
    const peer = new Peer(PREFIX + code);
    peer.once('open', () => resolve(peer));
    peer.once('error', (err) => {
      peer.destroy();
      reject(err);
    });
  });
}

async function openPeerRoom(): Promise<Room> {
  let peer: Peer | null = null;
  let code = '';
  for (let attempt = 0; attempt < 5 && !peer; attempt++) {
    code = randomCode();
    try {
      peer = await withTimeout(tryOpen(code), 'Opening the room');
    } catch (err) {
      // Someone else has this code; try another. Anything else is a real failure.
      if ((err as { type?: string }).type !== 'unavailable-id') throw err;
    }
  }
  if (!peer) throw new Error('Could not find a free room code');
  const p = peer;
  const cbs: ((l: Link) => void)[] = [];
  p.on('connection', (conn) => {
    conn.on('open', () => {
      const link = wrapConn(conn);
      for (const cb of cbs) cb(link);
    });
  });
  // Losing the signaling server only stops new friends from joining; reconnect quietly.
  p.on('disconnected', () => {
    if (!p.destroyed) setTimeout(() => !p.destroyed && p.reconnect(), 1000);
  });
  p.on('error', () => {});
  return { code, onLink: (cb) => cbs.push(cb), close: () => p.destroy() };
}

function joinPeerRoom(code: string): Promise<Link> {
  return withTimeout(
    new Promise<Link>((resolve, reject) => {
      const peer = new Peer();
      peer.once('error', (err) => {
        peer.destroy();
        reject((err as { type?: string }).type === 'peer-unavailable' ? new Error(`No game with code ${code}`) : err);
      });
      peer.once('open', () => {
        const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
        conn.once('open', () => {
          const link = wrapConn(conn);
          link.onClose(() => peer.destroy());
          resolve(link);
        });
        conn.once('error', (err) => {
          peer.destroy();
          reject(err);
        });
      });
    }),
    'Joining the game',
  );
}

// ---------------------------------------------------------------------------
// BroadcastChannel (?net=tabs), for testing in two tabs of one browser.
// ---------------------------------------------------------------------------
type TabMsg = { kind: 'hello'; from: string } | { kind: 'welcome'; to: string } | { kind: 'msg'; from: string; to: string; data: unknown } | { kind: 'bye'; from: string; to: string };

function tabLink(ch: BroadcastChannel, me: string, other: string): Link & { deliver(m: TabMsg): void } {
  const msgCbs: ((m: unknown) => void)[] = [];
  const closeCbs: (() => void)[] = [];
  let closed = false;
  const fireClose = () => {
    if (closed) return;
    closed = true;
    for (const cb of closeCbs) cb();
  };
  window.addEventListener('pagehide', () => ch.postMessage({ kind: 'bye', from: me, to: other }));
  return {
    send: (data) => !closed && ch.postMessage({ kind: 'msg', from: me, to: other, data }),
    onMessage: (cb) => msgCbs.push(cb),
    onClose: (cb) => closeCbs.push(cb),
    close: () => {
      ch.postMessage({ kind: 'bye', from: me, to: other });
      fireClose();
    },
    deliver(m) {
      if (m.kind === 'msg') for (const cb of msgCbs) cb(structuredClone(m.data));
      if (m.kind === 'bye') fireClose();
    },
  };
}

async function openTabRoom(): Promise<Room> {
  const code = randomCode();
  const ch = new BroadcastChannel(PREFIX + code);
  const links = new Map<string, ReturnType<typeof tabLink>>();
  const cbs: ((l: Link) => void)[] = [];
  ch.onmessage = (e: MessageEvent<TabMsg>) => {
    const m = e.data;
    if (m.kind === 'hello') {
      const link = tabLink(ch, 'host', m.from);
      links.set(m.from, link);
      ch.postMessage({ kind: 'welcome', to: m.from });
      for (const cb of cbs) cb(link);
    } else if ((m.kind === 'msg' || m.kind === 'bye') && m.to === 'host') {
      links.get(m.from)?.deliver(m);
    }
  };
  return { code, onLink: (cb) => cbs.push(cb), close: () => ch.close() };
}

function joinTabRoom(code: string): Promise<Link> {
  return withTimeout(
    new Promise<Link>((resolve) => {
      const me = Math.random().toString(36).slice(2);
      const ch = new BroadcastChannel(PREFIX + code);
      const link = tabLink(ch, me, 'host');
      ch.onmessage = (e: MessageEvent<TabMsg>) => {
        const m = e.data;
        if (m.kind === 'welcome' && m.to === me) resolve(link);
        else if ((m.kind === 'msg' || m.kind === 'bye') && m.to === me) link.deliver(m);
      };
      ch.postMessage({ kind: 'hello', from: me });
    }),
    'Joining the game',
  );
}

const useTabs = new URLSearchParams(location.search).get('net') === 'tabs';
export const openRoom = (): Promise<Room> => (useTabs ? openTabRoom() : openPeerRoom());
export const joinRoom = (code: string): Promise<Link> => (useTabs ? joinTabRoom(code) : joinPeerRoom(code));
