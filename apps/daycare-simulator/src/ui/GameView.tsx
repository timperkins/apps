// What every player sees: the canvas, the HUD, touch controls, their own mini-game, and the
// panels between days. Works the same for the host and for players who joined.
import { useEffect, useRef, useState } from 'react';
import { ambient, isMuted, playEvent, setMuted, unlockAudio } from '../audio/sound';
import { grabLabel, grabTarget, useLabel, useTarget } from '../game/actions';
import { DAY_NAMES, DAYS, clock } from '../game/constants';
import type { GameState } from '../game/types';
import type { ClientMessage } from '../net/protocol';
import { Renderer } from '../render3d/renderer';
import { TouchControls, isTouch, useKeyboard, type InputState } from './controls';
import { BottleGame, CribGame, LockGame } from './minis';
import { Ending, HeistBanner, Intro, Lobby, ReviewPanel, Stars } from './overlays';

interface Props {
  // Returns the newest state; called every frame.
  getState: () => GameState | null;
  // Bumped whenever a new state arrives, so the DOM parts re-render.
  version: number;
  me: string;
  code: string;
  isHost: boolean;
  send: (msg: ClientMessage) => void;
  onStart?: () => void;
  onAgain?: () => void;
}

interface Toast {
  id: number;
  text: string;
  until: number;
}

export default function GameView({ getState, version, me, code, isHost, send, onStart, onAgain }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const input = useRef<InputState>({ mx: 0, my: 0, use: false });
  const lastSeq = useRef<number | null>(null);
  const renderer = useRef<Renderer | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [muted, setMutedState] = useState(isMuted());
  const [touch] = useState(isTouch);
  const s = getState();
  const meP = s?.players[me];
  const active = s?.phase === 'day' || s?.phase === 'heist';
  const playing = active && !!meP && !meP.mini;

  useKeyboard(
    input,
    playing,
    () => send({ t: 'grab' }),
    () => send({ t: 'in', mx: input.current.mx, my: input.current.my, use: true }),
  );

  // Sends input whenever it changes, plus a slow heartbeat.
  useEffect(() => {
    if (!playing) return;
    let last = '';
    let lastAt = 0;
    const id = window.setInterval(() => {
      const i = input.current;
      const key = `${i.mx.toFixed(2)},${i.my.toFixed(2)},${i.use}`;
      const nowMs = performance.now();
      if (key !== last || nowMs - lastAt > 500) {
        last = key;
        lastAt = nowMs;
        send({ t: 'in', mx: i.mx, my: i.my, use: i.use });
      }
    }, 33);
    return () => {
      window.clearInterval(id);
      send({ t: 'in', mx: 0, my: 0, use: false });
    };
  }, [playing, send]);

  // Render loop.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const r = new Renderer(el);
    renderer.current = r;
    if (import.meta.env.DEV) (window as unknown as { __r: Renderer }).__r = r;
    let raf = 0;
    let last = performance.now();
    let n = 0;
    const frame = (t: number) => {
      const state = getState();
      // While a mini-game covers the screen, draw the scene at about 10fps so the mini-game gets the phone's attention.
      const covered = !!state?.players[me]?.mini;
      if (state && (!covered || n++ % 6 === 0)) {
        const dt = Math.min(0.1, (t - last) / 1000);
        last = t;
        r.render(state, me, t / 1000, dt);
      }
      if (state) ambient(state);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      r.dispose();
    };
  }, [getState, me]);

  // Sounds and toasts for new events.
  useEffect(() => {
    if (!s) return;
    if (lastSeq.current === null) {
      lastSeq.current = s.seq;
      return;
    }
    const fresh = s.events.filter((e) => e.seq > lastSeq.current!);
    lastSeq.current = s.seq;
    if (!fresh.length) return;
    const nowMs = Date.now();
    const add: Toast[] = [];
    for (const e of fresh) {
      playEvent(e, me);
      if (e.baby !== undefined) renderer.current?.hearts(e.baby);
      if (e.text && e.kind !== 'review' && (!e.pid || e.pid === me || !['nope', 'bottle'].includes(e.kind))) {
        add.push({ id: e.seq, text: e.text, until: nowMs + (e.kind === 'call' ? 5000 : 3500) });
      }
    }
    if (add.length) setToasts((t) => [...t.filter((x) => x.until > nowMs), ...add].slice(-4));
  }, [version, s, me]);

  useEffect(() => {
    const id = window.setInterval(
      () => setToasts((t) => (t.some((x) => x.until < Date.now()) ? t.filter((x) => x.until >= Date.now()) : t)),
      500,
    );
    return () => window.clearInterval(id);
  }, []);

  if (!s) return null;
  const mini = meP?.mini ?? null;
  const gLabel = meP && active ? grabLabel(s, grabTarget(s, meP), meP) : '';
  const uLabel = meP && active ? useLabel(s, useTarget(s, meP)) : '';
  const overtime = s.t > s.dayLength;
  const lastStars = s.results[s.results.length - 1]?.stars;

  const finishMini = (ok: boolean, choice = 0) => {
    if (mini) send({ t: 'mini', id: mini.id, ok, choice });
  };

  return (
    <div className="game" onPointerDown={unlockAudio}>
      <div className="hud">
        <span>
          <b>
            Day {Math.max(1, s.day)}/{DAYS}
          </b>{' '}
          {DAY_NAMES[Math.max(0, s.day - 1)]}
        </span>
        <span className={overtime ? 'bad' : ''}>
          {s.phase === 'day' ? (overtime ? 'OVERTIME!' : clock(s.t, s.dayLength)) : ''}
        </span>
        <span className="hide-narrow">
          🧷 {s.diapers} · 🍼 {s.formula}
        </span>
        <span className="hide-narrow">{lastStars !== undefined ? <Stars value={lastStars} size={11} /> : 'Goal: ★10'}</span>
        <button
          className="mute"
          onClick={() => {
            setMuted(!muted);
            setMutedState(!muted);
          }}
        >
          {muted ? '🔇' : '🔊'}
        </button>
      </div>
      <div className="stage">
        <div ref={stage} className="world" />
        {s.phase === 'heist' && <HeistBanner s={s} me={me} />}
        {touch && <div className="rotate-hint">Turn your phone sideways 📱↪️</div>}
        <div className="toasts">
          {toasts.map((t) => (
            <div key={t.id} className="toast">
              {t.text}
            </div>
          ))}
        </div>
        {active && !touch && (gLabel || uLabel || meP?.act?.waiting) && (
          <div className="hint">
            {gLabel && (
              <span>
                <kbd>E</kbd> {gLabel}
              </span>
            )}
            {uLabel && (
              <span>
                <kbd>Space</kbd> {uLabel}
              </span>
            )}
          </div>
        )}
      </div>
      {active && touch && !mini && <TouchControls grabLabel={gLabel} useLabel={uLabel} onGrab={() => send({ t: 'grab' })} />}

      {mini && (
        <div className="overlay">
          {mini.kind === 'bottle' && <BottleGame key={mini.id} difficulty={mini.difficulty} onDone={(ok) => finishMini(ok)} />}
          {mini.kind === 'lock' && <LockGame key={mini.id} difficulty={mini.difficulty} onDone={(ok) => finishMini(ok)} />}
          {mini.kind === 'crib' && (
            <CribGame
              key={mini.id}
              difficulty={mini.difficulty}
              look={s.babies.find((b) => b.id === mini.babyId)?.look ?? 0}
              name={s.babies.find((b) => b.id === mini.babyId)?.name ?? 'the baby'}
              onDone={(ok) => finishMini(ok)}
            />
          )}
        </div>
      )}

      {!active && (
        <div className="overlay scroll">
          {s.phase === 'lobby' && <Lobby s={s} code={code} isHost={isHost} onStart={() => onStart?.()} />}
          {s.phase === 'intro' && <Intro s={s} />}
          {s.phase === 'review' && (
            <ReviewPanel s={s} me={me} onReady={() => send({ t: 'ready' })} onVote={(decor) => send({ t: 'vote', decor })} />
          )}
          {(s.phase === 'won' || s.phase === 'closed') && <Ending s={s} isHost={isHost} onAgain={() => onAgain?.()} />}
        </div>
      )}
    </div>
  );
}
