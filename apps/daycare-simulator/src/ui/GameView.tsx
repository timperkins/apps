// What every player sees: the canvas, the HUD, touch controls, their own mini-game, and the
// panels between days. Works the same for the host and for players who joined.
import { useEffect, useRef, useState } from 'react';
import { ambient, isMuted, playEvent, setMuted, unlockAudio } from '../audio/sound';
import { grabLabel, grabTarget, useLabel, useTarget } from '../game/actions';
import { DAY_NAMES, DAYS, H, W, clock } from '../game/constants';
import { level, type ItemId } from '../game/items';
import type { GameState } from '../game/types';
import type { ClientMessage } from '../net/protocol';
import { draw, type Positions } from '../render/draw';
import { TouchControls, isTouch, useKeyboard, type InputState } from './controls';
import { BottleGame, CribGame, TalkGame } from './minis';
import { Ending, HeistPanel, Intro, Lobby, ReviewPanel, Stars } from './overlays';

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
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<InputState>({ mx: 0, my: 0, use: false });
  const positions = useRef<Positions>({ players: {} });
  const lastSeq = useRef<number | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [muted, setMutedState] = useState(isMuted());
  const [touch] = useState(isTouch);
  const s = getState();
  const meP = s?.players[me];
  const playing = s?.phase === 'day' && !!meP && !meP.mini;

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
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    let raf = 0;
    let last = performance.now();
    const frame = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      const state = getState();
      if (state) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const rect = c.getBoundingClientRect();
        const scale = (rect.width / W) * dpr;
        if (c.width !== Math.round(rect.width * dpr)) {
          c.width = Math.round(rect.width * dpr);
          c.height = Math.round(rect.height * dpr);
        }
        // Smooth other players between snapshots.
        const pos = positions.current.players;
        for (const p of Object.values(state.players)) {
          const cur = pos[p.id];
          if (!cur || isHost) pos[p.id] = { x: p.x, y: p.y };
          else {
            const k = Math.min(1, dt * 14);
            cur.x += (p.x - cur.x) * k;
            cur.y += (p.y - cur.y) * k;
          }
        }
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        draw(ctx, state, me, t / 1000, positions.current);
        ambient(state);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [getState, me, isHost]);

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
  const gLabel = meP && s.phase === 'day' ? grabLabel(s, grabTarget(s, meP), meP) : '';
  const uLabel = meP && s.phase === 'day' ? useLabel(s, useTarget(s, meP)) : '';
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
        <canvas ref={canvas} className="world" style={{ aspectRatio: `${W} / ${H}` }} />
        {touch && <div className="rotate-hint">Turn your phone sideways 📱↪️</div>}
        <div className="toasts">
          {toasts.map((t) => (
            <div key={t.id} className="toast">
              {t.text}
            </div>
          ))}
        </div>
        {s.phase === 'day' && !touch && (gLabel || uLabel || meP?.act?.waiting) && (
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
      {s.phase === 'day' && touch && !mini && (
        <TouchControls grabLabel={gLabel} useLabel={uLabel} onGrab={() => send({ t: 'grab' })} />
      )}

      {mini && (
        <div className="overlay">
          {mini.kind === 'bottle' && <BottleGame key={mini.id} difficulty={mini.difficulty} onDone={(ok) => finishMini(ok)} />}
          {mini.kind === 'crib' && (
            <CribGame
              key={mini.id}
              difficulty={mini.difficulty}
              look={s.babies.find((b) => b.id === mini.babyId)?.look ?? 0}
              name={s.babies.find((b) => b.id === mini.babyId)?.name ?? 'the baby'}
              onDone={(ok) => finishMini(ok)}
            />
          )}
          {mini.kind === 'talk' && (
            <TalkGame
              key={mini.id}
              who={mini.who}
              emoji={mini.emoji}
              says={mini.says}
              options={mini.options}
              hint={level(s.items, 'script') > 0}
              onDone={(choice) => finishMini(choice >= 0, choice)}
            />
          )}
        </div>
      )}

      {s.phase !== 'day' && (
        <div className="overlay scroll">
          {s.phase === 'lobby' && <Lobby s={s} code={code} isHost={isHost} onStart={() => onStart?.()} />}
          {s.phase === 'intro' && <Intro s={s} />}
          {s.phase === 'review' && <ReviewPanel s={s} me={me} onReady={() => send({ t: 'ready' })} />}
          {s.phase === 'heist' && <HeistPanel s={s} me={me} onSteal={(item: ItemId) => send({ t: 'steal', item })} />}
          {(s.phase === 'won' || s.phase === 'closed') && <Ending s={s} isHost={isHost} onAgain={() => onAgain?.()} />}
        </div>
      )}
    </div>
  );
}
