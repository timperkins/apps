import { Peer, type DataConnection } from 'peerjs';
import { FAST_MAX, lagged } from '../../net/smooth';

/**
 * Co-op for the hub's games: up to 4 players in one world. The host's game runs the world; friends join with
 * the host's code. PeerJS's free public server only brokers the WebRTC handshake, then game traffic
 * goes straight between the devices.
 */

const OPEN_TIMEOUT = 12000;
/** The fast lane's channel id. PeerJS's own channel takes 0 or 1. */
const FAST_ID = 100;
/** Letters and numbers that are hard to mix up (no 0/O, 1/I/L). */
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const MAX_PLAYERS = 4;
/** For testing on a computer with its own PeerJS server: ?peer=localhost:9000/myapp. Otherwise the free public one. */
const local = new URLSearchParams(location.search).get('peer');
const OPTS = local ? (() => { const [hp, ...path] = local.split('/'), [host, port] = hp.split(':'); return { host, port: Number(port) || 9000, path: '/' + path.join('/'), secure: false }; })() : {};

export const randomCode = () => Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
/** What someone typed, as a code: letters and numbers only, upper case, up to 12. */
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);

export interface Link {
  send(msg: unknown): void;
  /**
   * For messages the next one replaces (snapshots, inputs): an extra unordered channel that never resends,
   * so one lost packet doesn't hold up the rest. Falls back to send() until it's open.
   */
  sendFast(msg: unknown): void;
  onMessage(cb: (msg: unknown) => void): void;
  onClose(cb: () => void): void;
  close(): void;
}

function wrap(conn: DataConnection): Link {
  const closeCbs: (() => void)[] = [], msgCbs: ((m: unknown) => void)[] = [], early: unknown[] = [];
  let closed = false;
  // messages that come before anyone listens wait for the first listener
  const deliver = (m: unknown) => { if (msgCbs.length) for (const cb of msgCbs) cb(m); else early.push(m); };
  conn.on('data', lagged(deliver, true));
  // the fast lane: both ends add it with the same fixed id, so it needs no extra handshake
  let fast: RTCDataChannel | null = null;
  try {
    fast = conn.peerConnection?.createDataChannel('fast', { negotiated: true, id: FAST_ID, ordered: false, maxRetransmits: 0 }) ?? null;
    if (fast) {
      const got = lagged(deliver, false);
      fast.onmessage = (e) => { try { got(JSON.parse(e.data as string)); } catch { /* a broken packet: the next replaces it */ } };
    }
  } catch { /* no fast lane: everything goes the reliable way */ }
  const fireClose = () => { if (closed) return; closed = true; for (const cb of closeCbs) cb(); };
  conn.on('close', () => { fast?.close(); fireClose(); });
  conn.on('error', fireClose);
  // a phone that locks its screen can drop without a close event; the connection state catches that
  conn.peerConnection?.addEventListener('iceconnectionstatechange', () => {
    const s = conn.peerConnection?.iceConnectionState;
    if (s === 'failed' || s === 'closed' || s === 'disconnected') fireClose();
  });
  return {
    send: msg => { if (!closed && conn.open) try { conn.send(msg); } catch { /* a dropped link closes itself */ } },
    sendFast: msg => {
      if (closed) return;
      if (fast?.readyState === 'open') {
        const s = JSON.stringify(msg);
        if (s.length <= FAST_MAX) { try { fast.send(s); return; } catch { /* fall through */ } }
      }
      if (conn.open) try { conn.send(msg); } catch { /* a dropped link closes itself */ }
    },
    onMessage: cb => { msgCbs.push(cb); for (const m of early.splice(0)) cb(m); },
    onClose: cb => closeCbs.push(cb),
    close: () => { conn.close(); fireClose(); },
  };
}

function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${what} took too long`)), ms);
    p.then(v => { clearTimeout(timer); resolve(v); }, e => { clearTimeout(timer); reject(e); });
  });
}

export interface Host { code: string; onLink(cb: (link: Link) => void): void; close(): void; }

// The game room this page is in right now (hosting or joined), so a Party can bring a friend into it
// (Tim: "it pulls you into their game if they are in one"). The Party's own room and the lobbies aren't counted.
let room: { prefix: string; code: string } | null = null;
const PARTY_PREFIX = 'trom-party-';
const noteRoom = (prefix: string, code: string) => { if (prefix !== PARTY_PREFIX && !prefix.startsWith('trom-hall-')) room = { prefix, code }; };
const dropRoom = (prefix: string, code: string) => { if (room && room.prefix === prefix && room.code === code) room = null; };
/** The code of the game room this page is hosting or has joined, if any. */
export const currentRoom = () => room;

/** Opens a room with a fresh code (or the one asked for). */
export async function openRoom(prefix: string, want?: string): Promise<Host> {
  const tryOpen = (code: string) => new Promise<Peer>((resolve, reject) => {
    const peer = new Peer(prefix + code, OPTS);
    peer.once('open', () => resolve(peer));
    peer.once('error', err => { peer.destroy(); reject(err); });
  });
  let peer: Peer | null = null, code = '';
  // the code asked for (the one you had last game) can take the server a moment to let go of, so try it a few times
  const wantTries = want ? 3 : 0;
  for (let i = 0; i < wantTries + 5 && !peer; i++) {
    code = i < wantTries ? want! : randomCode();
    if (i > 0 && i < wantTries) await new Promise(r => setTimeout(r, 1500));
    try { peer = await withTimeout(tryOpen(code), OPEN_TIMEOUT, 'Making the link'); }
    catch (err) { if ((err as { type?: string }).type !== 'unavailable-id') throw err; }
  }
  if (!peer) throw new Error('Could not find a free code. Try again.');
  const p = peer, cbs: ((l: Link) => void)[] = [], waiting: Link[] = [];
  // friends who join before the game starts wait until it does
  p.on('connection', conn => conn.on('open', () => { const l = wrap(conn); if (cbs.length) for (const cb of cbs) cb(l); else waiting.push(l); }));
  // losing the handshake server only stops new friends joining; reconnect quietly
  p.on('disconnected', () => { if (!p.destroyed) setTimeout(() => !p.destroyed && p.reconnect(), 1000); });
  p.on('error', () => { /* each link handles its own errors */ });
  noteRoom(prefix, code);
  return { code, onLink: cb => { cbs.push(cb); for (const l of waiting.splice(0)) cb(l); }, close: () => { dropRoom(prefix, code); p.destroy(); } };
}

/** Joins the room with this code. */
export function joinRoom(prefix: string, code: string): Promise<Link> {
  return withTimeout(new Promise<Link>((resolve, reject) => {
    const peer = new Peer(OPTS);
    peer.once('error', err => { peer.destroy(); reject((err as { type?: string }).type === 'peer-unavailable' ? new Error(`No game with the code ${code}`) : err); });
    peer.once('open', () => {
      const conn = peer.connect(prefix + code, { reliable: true });
      conn.once('open', () => { const l = wrap(conn); noteRoom(prefix, code); l.onClose(() => { dropRoom(prefix, code); peer.destroy(); }); resolve(l); });
      conn.once('error', err => { peer.destroy(); reject(err); });
    });
  }), OPEN_TIMEOUT, 'Joining');
}
