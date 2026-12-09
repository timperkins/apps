import { publishAnswer, publishOffer, watchOffers, watchSignal, type SessionDescription } from './rooms';

/**
 * WebRTC links between the host (who runs the game) and each guest.
 * Two data channels per link: "fast" drops late packets (positions, snapshots), "ctl" is
 * reliable and ordered (effects, menus, start and end of a run).
 */

// Free public STUN works for most home networks; there is no TURN relay.
const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }],
};
const ICE_GATHER_TIMEOUT_MS = 2500;
const CONNECT_TIMEOUT_MS = 15000;
const FAST = 'fast';
const CTL = 'ctl';

// Waits for ICE gathering so the whole offer or answer goes in one Firestore write.
function gatherIce(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      pc.removeEventListener('icegatheringstatechange', check);
      clearTimeout(timer);
      resolve();
    };
    const check = () => {
      if (pc.iceGatheringState === 'complete') done();
    };
    const timer = setTimeout(done, ICE_GATHER_TIMEOUT_MS);
    pc.addEventListener('icegatheringstatechange', check);
  });
}

function describe(pc: RTCPeerConnection): SessionDescription {
  const d = pc.localDescription!;
  return { type: d.type, sdp: d.sdp };
}

function send(ch: RTCDataChannel | undefined, msg: unknown) {
  // Skip the fast channel when it's backed up rather than queue stale positions.
  if (ch?.readyState === 'open' && (ch.label !== FAST || ch.bufferedAmount < 64 * 1024)) ch.send(JSON.stringify(msg));
}

export interface HostLink {
  fast(msg: unknown): void;
  ctl(msg: unknown): void;
  close(): void;
}

/** Guest side: offer a connection to the host and resolve once both channels are open. */
export async function connectToHost(
  code: string,
  uid: string,
  onMessage: (msg: any) => void,
  onClosed: () => void,
): Promise<HostLink> {
  const pc = new RTCPeerConnection(RTC_CONFIG);
  const fast = pc.createDataChannel(FAST, { ordered: false, maxRetransmits: 0 });
  const ctl = pc.createDataChannel(CTL);
  const session = crypto.randomUUID();
  let stopSignal = () => {};
  let closed = false;

  const close = () => {
    if (closed) return;
    closed = true;
    stopSignal();
    pc.close();
  };
  const lost = () => {
    if (!closed) {
      close();
      onClosed();
    }
  };
  for (const ch of [fast, ctl]) ch.onmessage = (e) => onMessage(JSON.parse(e.data));
  ctl.onclose = lost;
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed' || pc.connectionState === 'closed') lost();
  };

  const opened = Promise.all(
    [fast, ctl].map(
      (ch) => new Promise<void>((resolve) => {
        if (ch.readyState === 'open') resolve();
        else ch.addEventListener('open', () => resolve(), { once: true });
      }),
    ),
  );

  try {
    await pc.setLocalDescription(await pc.createOffer());
    await gatherIce(pc);
    stopSignal = watchSignal(code, uid, (signal) => {
      if (signal?.session === session && signal.answer && !pc.remoteDescription) {
        void pc.setRemoteDescription(signal.answer);
      }
    });
    await publishOffer(code, uid, session, describe(pc));
    let timer = 0;
    const timeout = new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(new Error('timeout')), CONNECT_TIMEOUT_MS);
    });
    await Promise.race([opened, timeout]).finally(() => clearTimeout(timer));
    stopSignal();
  } catch (err) {
    close();
    throw err;
  }

  return { fast: (m) => send(fast, m), ctl: (m) => send(ctl, m), close };
}

export interface HubCallbacks {
  onConnected(uid: string): void;
  onDisconnected(uid: string): void;
  onMessage(uid: string, msg: any): void;
}

interface Peer {
  session: string;
  pc: RTCPeerConnection;
  fast?: RTCDataChannel;
  ctl?: RTCDataChannel;
}

/** Host side: answer every guest's offer and route their messages. */
export class HostHub {
  private peers = new Map<string, Peer>();
  private stopOffers: () => void;

  constructor(private code: string, private cb: HubCallbacks) {
    this.stopOffers = watchOffers(code, (uid, signal) => {
      if (this.peers.get(uid)?.session === signal.session) return;
      void this.answer(uid, signal.session, signal.offer);
    });
  }

  fast(uid: string, msg: unknown) {
    send(this.peers.get(uid)?.fast, msg);
  }

  ctl(uid: string, msg: unknown) {
    send(this.peers.get(uid)?.ctl, msg);
  }

  close() {
    this.stopOffers();
    for (const peer of this.peers.values()) peer.pc.close();
    this.peers.clear();
  }

  kick(uid: string) {
    this.drop(uid, false);
  }

  private async answer(uid: string, session: string, offer: SessionDescription) {
    // A reconnecting guest replaces its old link.
    this.drop(uid, true);
    const pc = new RTCPeerConnection(RTC_CONFIG);
    const peer: Peer = { session, pc };
    this.peers.set(uid, peer);
    let open = 0;

    pc.ondatachannel = (e) => {
      const ch = e.channel;
      if (ch.label === CTL) peer.ctl = ch;
      else peer.fast = ch;
      ch.onmessage = (m) => this.cb.onMessage(uid, JSON.parse(m.data));
      ch.onopen = () => {
        open += 1;
        if (open === 2 && this.peers.get(uid) === peer) this.cb.onConnected(uid);
      };
      ch.onclose = () => {
        if (this.peers.get(uid) === peer) this.drop(uid, true);
      };
    };
    pc.onconnectionstatechange = () => {
      if ((pc.connectionState === 'failed' || pc.connectionState === 'disconnected') && this.peers.get(uid) === peer) {
        this.drop(uid, true);
      }
    };

    try {
      await pc.setRemoteDescription(offer);
      await pc.setLocalDescription(await pc.createAnswer());
      await gatherIce(pc);
      if (this.peers.get(uid) !== peer) return;
      await publishAnswer(this.code, uid, describe(pc));
    } catch (err) {
      console.error('WebRTC answer failed', err);
      if (this.peers.get(uid) === peer) this.drop(uid, false);
    }
  }

  private drop(uid: string, notify: boolean) {
    const peer = this.peers.get(uid);
    if (!peer) return;
    this.peers.delete(uid);
    peer.pc.close();
    if (notify) this.cb.onDisconnected(uid);
  }
}
