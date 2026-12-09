/**
 * Room codes and links for online play. Loaded only when someone hosts or joins, so a plain
 * local game never downloads Firebase.
 */
import { ensureUser } from './net/firebase';
import { closeRoom, createRoom, roomExists } from './net/rooms';
import { connectToHost, HostHub, type HostLink } from './net/rtc';
export { isValidCode, normalizeCode } from './net/codes';

export interface HostSession {
  code: string;
  fast(uid: string, msg: unknown): void;
  ctl(uid: string, msg: unknown): void;
  kick(uid: string): void;
  close(): void;
}

export async function host(cb: {
  onJoin(uid: string): void;
  onLeave(uid: string): void;
  onMessage(uid: string, msg: any): void;
}): Promise<HostSession> {
  const user = await ensureUser();
  const code = await createRoom(user.uid);
  const hub = new HostHub(code, { onConnected: cb.onJoin, onDisconnected: cb.onLeave, onMessage: cb.onMessage });
  return {
    code,
    fast: (uid, m) => hub.fast(uid, m),
    ctl: (uid, m) => hub.ctl(uid, m),
    kick: (uid) => hub.kick(uid),
    close() {
      hub.close();
      closeRoom(code).catch(() => {});
    },
  };
}

export async function join(code: string, onMessage: (msg: any) => void, onClosed: () => void): Promise<HostLink> {
  const user = await ensureUser();
  if (!(await roomExists(code))) throw new Error(`No game with code ${code}. Check the code and try again.`);
  try {
    return await connectToHost(code, user.uid, onMessage, onClosed);
  } catch (err) {
    if (err instanceof Error && err.message === 'timeout') {
      throw new Error('Could not reach the host. Make sure their game is still open, then try again.');
    }
    throw err;
  }
}
