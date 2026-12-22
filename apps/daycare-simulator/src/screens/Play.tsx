// A player who joined with a code: connects to the host, sends input, draws what it receives.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import type { GameState } from '../game/types';
import { isValidCode } from '../net/codes';
import { ensureUser } from '../net/firebase';
import type { ClientMessage } from '../net/protocol';
import { joinRoom, watchRoom } from '../net/rooms';
import { connectToHost, type HostLink } from '../net/rtc';
import { loadProfile, type Profile } from '../profile';
import GameView from '../ui/GameView';
import Onboarding from '../ui/Onboarding';

type Status = 'connecting' | 'missing' | 'unreachable' | 'lost' | 'full' | 'playing';

export default function Play() {
  const { code = '' } = useParams();
  const location = useLocation();
  const [profile, setProfile] = useState<Profile | null>(() =>
    (location.state as { onboarded?: boolean } | null)?.onboarded ? loadProfile() : null,
  );
  const [status, setStatus] = useState<Status>('connecting');
  const [uid, setUid] = useState('');
  const [version, setVersion] = useState(0);
  const state = useRef<GameState | null>(null);
  const link = useRef<HostLink | null>(null);
  const attempt = useRef(0);

  const connect = useCallback(async () => {
    if (!profile) return;
    const mine = ++attempt.current;
    link.current?.close();
    link.current = null;
    setStatus('connecting');
    if (!isValidCode(code)) {
      setStatus('missing');
      return;
    }
    try {
      const user = await ensureUser();
      setUid(user.uid);
      const exists = await new Promise<boolean>((resolve, reject) => {
        const stop = watchRoom(
          code,
          (room) => {
            stop();
            resolve(!!room);
          },
          reject,
        );
      });
      if (mine !== attempt.current) return;
      if (!exists) {
        setStatus('missing');
        return;
      }
      await joinRoom(code, user.uid);
      const l = await connectToHost(
        code,
        user.uid,
        (msg) => {
          if (msg.t !== 'state') return;
          state.current = msg.s;
          setVersion((v) => v + 1);
        },
        () => {
          if (mine === attempt.current) setStatus('lost');
        },
      );
      if (mine !== attempt.current) {
        l.close();
        return;
      }
      link.current = l;
      l.send({ t: 'hello', name: profile.name, interview: profile.interview });
      setStatus('playing');
    } catch (err) {
      console.error(err);
      if (mine === attempt.current) setStatus('unreachable');
    }
  }, [code, profile]);

  useEffect(() => {
    void connect();
    return () => {
      attempt.current++;
      link.current?.close();
    };
  }, [connect]);

  // If the host never lists us, the room was full.
  useEffect(() => {
    if (status !== 'playing') return;
    const id = window.setTimeout(() => {
      if (state.current && !state.current.players[uid]) setStatus('full');
    }, 4000);
    return () => window.clearTimeout(id);
  }, [status, uid]);

  const getState = useCallback(() => state.current, []);
  const send = useCallback((msg: ClientMessage) => link.current?.send(msg), []);

  if (!profile) return <Onboarding onDone={setProfile} />;
  if (status === 'playing' && state.current) {
    return <GameView getState={getState} version={version} me={uid} code={code} isHost={false} send={send} />;
  }
  const messages: Record<Status, string> = {
    connecting: `Clocking in at daycare ${code}…`,
    playing: 'Waiting for the host…',
    missing: `There's no daycare with code ${code}. It may have closed. Forever.`,
    unreachable: "Couldn't reach the host. You need to be on the same Wi-Fi.",
    lost: 'Lost the connection to the host.',
    full: 'This daycare already has 6 new hires. Somehow they are still understaffed.',
  };
  return (
    <main className="screen">
      <p>{messages[status]}</p>
      {(status === 'unreachable' || status === 'lost') && (
        <button className="big-btn" onClick={() => void connect()}>
          Retry
        </button>
      )}
      <Link to="/" className="link">
        Back to start
      </Link>
    </main>
  );
}
