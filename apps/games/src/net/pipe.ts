// The WebRTC message pipe shared by the games that list hosts in Firestore (Snatchlings, Explorer, ...).
// Each link is two data channels: 'game' (reliable and ordered, for joins, events and big messages) and
// 'fast' (unordered, never resent, for snapshots and inputs). See ./smooth.ts for why.
import { FAST_CHANNEL, FAST_MAX, lagged } from './smooth';

const CHUNK = 15000;

/** A message pipe. send() is reliable and splits big messages; sendFast() uses the fast lane when it can. */
export class Pipe {
  onMessage: (msg: any) => void = () => {}; // eslint-disable-line @typescript-eslint/no-explicit-any
  onClose: () => void = () => {};
  private parts: string[] = [];
  private fast: RTCDataChannel | null = null;

  constructor(public ch: RTCDataChannel) {
    const recv = lagged((s: string) => {
      if (s[0] === '+') {
        this.parts.push(s.slice(1));
        return;
      }
      if (s[0] === '.') {
        this.parts.push(s.slice(1));
        const all = this.parts.join('');
        this.parts = [];
        this.onMessage(JSON.parse(all));
        return;
      }
      this.onMessage(JSON.parse(s));
    }, true);
    ch.onmessage = (e) => recv(e.data as string);
    ch.onclose = () => this.onClose();
  }

  /** Attach the fast lane. Messages on it go to the same onMessage. */
  setFast(ch: RTCDataChannel) {
    this.fast = ch;
    const recv = lagged((s: string) => {
      try {
        this.onMessage(JSON.parse(s));
      } catch {
        /* a broken packet: the next one replaces it */
      }
    }, false);
    ch.onmessage = (e) => recv(e.data as string);
  }

  send(msg: unknown) {
    if (this.ch.readyState !== 'open') return;
    const s = JSON.stringify(msg);
    if (s.length < CHUNK) {
      this.ch.send(s);
      return;
    }
    for (let i = 0; i < s.length; i += CHUNK) {
      const last = i + CHUNK >= s.length;
      this.ch.send((last ? '.' : '+') + s.slice(i, i + CHUNK));
    }
  }

  /** For messages that the next one replaces (snapshots, inputs). Falls back to send(). */
  sendFast(msg: unknown) {
    const f = this.fast;
    if (!f || f.readyState !== 'open') return this.send(msg);
    const s = JSON.stringify(msg);
    if (s.length > FAST_MAX || s[0] === '+' || s[0] === '.') return this.send(msg);
    try {
      f.send(s);
    } catch {
      this.send(msg);
    }
  }

  get open() {
    return this.ch.readyState === 'open';
  }
}

/** Guest side: open both channels on a new connection. */
export function guestChannels(pc: RTCPeerConnection) {
  return { ch: pc.createDataChannel('game'), fast: pc.createDataChannel('fast', FAST_CHANNEL) };
}

/**
 * Host side: pair a guest's two channels into one Pipe. `onOpen` gets the pipe once 'game' is open;
 * 'fast' joins it whenever it shows up.
 */
export function hostChannels(pc: RTCPeerConnection, onOpen: (pipe: Pipe) => void, onClose: () => void) {
  let pipe: Pipe | null = null, fast: RTCDataChannel | null = null;
  pc.ondatachannel = (e) => {
    if (e.channel.label === 'fast') {
      fast = e.channel;
      pipe?.setFast(fast);
      return;
    }
    const p = new Pipe(e.channel);
    pipe = p;
    if (fast) p.setFast(fast);
    e.channel.onopen = () => onOpen(p);
    p.onClose = onClose;
  };
}
