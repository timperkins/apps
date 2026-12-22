// The host's device runs the simulation, answers every player's WebRTC offer and streams
// the state to them. The host also plays, through the same GameView as everyone else.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import {
  addPlayer,
  backToLobby,
  createState,
  grab,
  miniResult,
  removePlayer,
  setInput,
  setReady,
  startGame,
  steal,
  step,
  voteDecor,
} from '../game/sim';
import type { GameState } from '../game/types';
import { gameFinished, gameStarted } from '../lab';
import { ensureUser } from '../net/firebase';
import type { ClientMessage } from '../net/protocol';
import { MAX_PLAYERS, updateRoom } from '../net/rooms';
import { HostHub } from '../net/rtc';
import { loadProfile, type Profile } from '../profile';
import GameView from '../ui/GameView';
import Onboarding from '../ui/Onboarding';

export const SOLO = 'solo';
const TICK_MS = 50;
const SEND_MS = 66;

// Rounds numbers so snapshots stay small.
const replacer = (_: string, v: unknown) => (typeof v === 'number' ? (Number.isFinite(v) ? Math.round(v * 100) / 100 : 9999) : v);

export default function Host() {
  const { code = '' } = useParams();
  const location = useLocation();
  const [profile, setProfile] = useState<Profile | null>(() =>
    (location.state as { onboarded?: boolean } | null)?.onboarded ? loadProfile() : null,
  );
  const [uid, setUid] = useState('');
  const [version, setVersion] = useState(0);
  const [error, setError] = useState('');
  const state = useRef<GameState | null>(null);
  const hub = useRef<HostHub | null>(null);

  const handle = useCallback((from: string, msg: ClientMessage) => {
    const s = state.current;
    if (!s) return;
    const rand = Math.random;
    switch (msg.t) {
      case 'hello':
        if (s.players[from] || Object.keys(s.players).length < MAX_PLAYERS) addPlayer(s, from, msg.name, msg.interview);
        break;
      case 'in':
        setInput(s, from, msg.mx, msg.my, msg.use, rand);
        break;
      case 'grab':
        grab(s, from, rand);
        break;
      case 'mini':
        miniResult(s, from, msg.id, msg.ok, msg.choice, rand);
        break;
      case 'ready':
        setReady(s, from, rand);
        break;
      case 'vote':
        voteDecor(s, from, msg.decor);
        break;
      case 'steal':
        steal(s, from, msg.item);
        break;
    }
  }, []);

  useEffect(() => {
    if (!profile) return;
    let stopped = false;
    let tick = 0;
    let send = 0;
    // Solo practice needs no network: no sign-in, no room, no WebRTC.
    const solo = code === SOLO;
    (solo ? Promise.resolve({ uid: 'solo' }) : ensureUser())
      .then((user) => {
        if (stopped) return;
        const s = createState(user.uid);
        addPlayer(s, user.uid, profile.name, profile.interview);
        state.current = s;
        // Lets browser tests poke at the game in dev builds.
        if (import.meta.env.DEV) (window as unknown as { __game: GameState }).__game = s;
        setUid(user.uid);
        if (!solo)
          hub.current = new HostHub(code, {
            onConnected: () => {},
            onDisconnected: (id) => state.current && removePlayer(state.current, id),
            onMessage: handle,
          });
        let last = performance.now();
        let lastPhase = s.phase;
        tick = window.setInterval(() => {
          const now = performance.now();
          const dt = Math.min(0.2, (now - last) / 1000);
          last = now;
          step(s, dt, Math.random);
          if (s.phase !== lastPhase) {
            if (s.phase === 'won') gameFinished('win', s.day);
            if (s.phase === 'closed') gameFinished('loss', s.day);
            if ((s.phase === 'won' || s.phase === 'closed') && !solo) void updateRoom(code, { phase: 'over' }).catch(() => {});
            lastPhase = s.phase;
          }
        }, TICK_MS);
        send = window.setInterval(() => {
          hub.current?.broadcastRaw(JSON.stringify({ t: 'state', s }, replacer));
          setVersion((v) => v + 1);
        }, SEND_MS);
      })
      .catch((err) => {
        console.error(err);
        setError('Could not connect. Check your connection and reload.');
      });
    return () => {
      stopped = true;
      window.clearInterval(tick);
      window.clearInterval(send);
      hub.current?.close();
      hub.current = null;
    };
  }, [profile, code, handle]);

  // Leaving the page ends the game for everyone, so ask first while a game is running.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (state.current && state.current.phase !== 'lobby') e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const getState = useCallback(() => state.current, []);
  const send = useCallback((msg: ClientMessage) => handle(uid, msg), [handle, uid]);

  if (!profile) return <Onboarding onDone={setProfile} />;
  if (error)
    return (
      <main className="screen">
        <p className="bad">{error}</p>
      </main>
    );
  if (!uid)
    return (
      <main className="screen">
        <p>Unlocking the daycare…</p>
      </main>
    );

  return (
    <GameView
      getState={getState}
      version={version}
      me={uid}
      code={code}
      isHost
      send={send}
      onStart={() => {
        if (!state.current) return;
        startGame(state.current, Math.random);
        gameStarted();
        if (code !== SOLO) void updateRoom(code, { phase: 'playing' }).catch(() => {});
      }}
      onAgain={() => {
        if (!state.current) return;
        backToLobby(state.current);
        if (code !== SOLO) void updateRoom(code, { phase: 'lobby' }).catch(() => {});
      }}
    />
  );
}
