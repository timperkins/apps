// The three mini-games that open on a player's own screen: heating a bottle, lowering a
// sleeping baby into a crib, and answering a rude parent.
import { useEffect, useRef, useState } from 'react';
import { BABY_LOOKS } from '../game/constants';
import type { ReplyOption } from '../game/types';

function useHold(keys: string[], enabled = true) {
  const held = useRef(false);
  useEffect(() => {
    if (!enabled) return;
    const down = (e: KeyboardEvent) => {
      if (keys.includes(e.code)) {
        e.preventDefault();
        held.current = true;
      }
    };
    const up = (e: KeyboardEvent) => {
      if (keys.includes(e.code)) held.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [enabled, keys]);
  return held;
}

function holdProps(ref: React.MutableRefObject<boolean>) {
  return {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      ref.current = true;
    },
    onPointerUp: () => (ref.current = false),
    onPointerCancel: () => (ref.current = false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
}

function useFrame(fn: (dt: number) => void, running: boolean) {
  const cb = useRef(fn);
  cb.current = fn;
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    let raf = 0;
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      cb.current(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running]);
}

const HEAT_KEYS = ['Space', 'KeyK', 'KeyE'];

// ---------------------------------------------------------------- bottle

const ROOM_TEMP = 68;
const ZONE_LOW = 97;
const MAX_TEMP = 130;

export function BottleGame({ difficulty, onDone }: { difficulty: number; onDone: (ok: boolean) => void }) {
  const zoneHigh = ZONE_LOW + 3.5 + (1 - difficulty) * 6;
  const held = useHold(HEAT_KEYS);
  const [, render] = useState(0);
  const st = useRef({
    temp: ROOM_TEMP,
    heldFor: 0,
    jitter: 1,
    jitterIn: 0,
    settle: 0,
    settleAdd: 0,
    phase: 'idle' as 'idle' | 'heating' | 'settling' | 'done',
    msg: 'Hold to heat. Stop in the green.',
    ok: false,
  });

  useFrame((dt) => {
    const s = st.current;
    if (s.phase === 'done') return;
    if (s.phase === 'settling') {
      // The sneaky part: bottles keep warming after you stop.
      const step = Math.min(s.settle, dt);
      s.temp += (s.settleAdd / 0.8) * step;
      s.settle -= step;
      if (s.settle <= 0) {
        if (s.temp > zoneHigh) finish(false, 'TOO HOT! The milk is scalding. Start over.');
        else if (s.temp >= ZONE_LOW) finish(true, 'Perfect! Bottle ready.');
        else {
          s.phase = 'idle';
          s.msg = 'Still too cold. Keep heating.';
        }
      }
    } else if (held.current) {
      s.phase = 'heating';
      s.heldFor += dt;
      s.jitterIn -= dt;
      if (s.jitterIn <= 0) {
        s.jitter = 0.7 + Math.random() * 0.8;
        s.jitterIn = 0.25;
      }
      s.temp += (5 + 20 * s.heldFor ** 1.5) * (0.8 + difficulty * 0.6) * s.jitter * dt;
      if (s.temp > zoneHigh + 4) finish(false, 'BURNT! It smells like a tire fire. Start over.');
    } else if (s.phase === 'heating') {
      s.phase = 'settling';
      s.heldFor = 0;
      s.settle = 0.8;
      s.settleAdd = Math.random() * (1 + difficulty * 3.5);
      s.msg = 'Waiting for it to settle…';
    }
    render((n) => n + 1);
  }, true);

  const finish = (ok: boolean, msg: string) => {
    const s = st.current;
    s.phase = 'done';
    s.msg = msg;
    s.ok = ok;
    setTimeout(() => onDone(ok), 1100);
  };

  const s = st.current;
  const pct = (v: number) => `${Math.max(0, Math.min(100, ((v - ROOM_TEMP) / (MAX_TEMP - ROOM_TEMP)) * 100))}%`;
  return (
    <div className="mini">
      <h2>Make a bottle 🍼</h2>
      <div className="thermo-wrap">
        <div className="thermo">
          <div className="zone" style={{ bottom: pct(ZONE_LOW), height: `calc(${pct(zoneHigh)} - ${pct(ZONE_LOW)})` }} />
          <div className={`mercury ${s.temp > zoneHigh ? 'hot' : ''}`} style={{ height: pct(s.temp) }} />
        </div>
        <div className="temp">
          {Math.round(s.temp)}°F
          <small>
            goal {ZONE_LOW}–{Math.round(zoneHigh)}°F
          </small>
        </div>
      </div>
      <p className={s.phase === 'done' ? (s.ok ? 'good' : 'bad') : ''}>{s.msg}</p>
      <button className="hold-btn" disabled={s.phase === 'settling' || s.phase === 'done'} {...holdProps(held)}>
        HOLD TO HEAT 🔥
      </button>
      <p className="dim small">Or hold Space</p>
    </div>
  );
}

// ---------------------------------------------------------------- crib

const LEFT_KEYS = ['KeyA', 'ArrowLeft'];
const RIGHT_KEYS = ['KeyD', 'ArrowRight'];
const LOWER_KEYS = ['Space', 'KeyS', 'ArrowDown', 'KeyK'];

export function CribGame({
  difficulty,
  look,
  name,
  onDone,
}: {
  difficulty: number;
  look: number;
  name: string;
  onDone: (ok: boolean) => void;
}) {
  const left = useHold(LEFT_KEYS);
  const right = useHold(RIGHT_KEYS);
  const lower = useHold(LOWER_KEYS);
  const [, render] = useState(0);
  const st = useRef({
    n: 0,
    v: 0,
    h: 1,
    done: false,
    ok: false,
    msg: `Hold LOWER to put ${name} down. Keep the needle in the middle.`,
    gust: 0,
  });

  useFrame((dt) => {
    const s = st.current;
    if (s.done) return;
    const lowering = lower.current;
    s.gust -= dt;
    let kick = 0;
    if (s.gust <= 0) {
      // Every so often the baby twitches. More often when overtired.
      s.gust = 0.6 + Math.random() * (1.6 - difficulty);
      kick = (Math.random() < 0.5 ? -1 : 1) * (0.3 + difficulty * 0.9);
    }
    const k = (2 + difficulty * 5) * (lowering ? 1.5 : 0.6) * (s.h < 0.3 ? 1.4 : 1);
    s.v += (Math.random() - 0.5) * k * dt * 6 + s.n * 0.9 * dt + kick * (lowering ? 1 : 0.4);
    if (left.current) s.v -= 2.6 * dt;
    if (right.current) s.v += 2.6 * dt;
    s.v *= 1 - 1.2 * dt;
    s.n += s.v * dt;
    if (lowering) s.h = Math.max(0, s.h - 0.2 * dt);
    if (Math.abs(s.n) >= 1) {
      s.done = true;
      s.msg = `${name} WOKE UP. 😱 WAAAAAH`;
      setTimeout(() => onDone(false), 1200);
    } else if (s.h <= 0) {
      s.done = true;
      s.ok = true;
      s.msg = `Asleep in the crib. Back away slowly…`;
      setTimeout(() => onDone(true), 1000);
    }
    render((x) => x + 1);
  }, true);

  const s = st.current;
  const danger = Math.abs(s.n);
  return (
    <div className="mini">
      <h2>Crib transfer 🤫</h2>
      <div className="crib-scene">
        <div className="crib-baby" style={{ top: `${8 + (1 - s.h) * 58}%`, transform: `rotate(${s.n * 35}deg)` }}>
          {BABY_LOOKS[look]}
          <span className="zz">{s.done && !s.ok ? '😭' : '💤'}</span>
        </div>
        <div className="crib-box" />
      </div>
      <div className="needle-bar">
        <div className="safe" />
        <div
          className="needle"
          style={{ left: `${50 + s.n * 50}%`, background: danger > 0.7 ? '#e53935' : danger > 0.4 ? '#ffb300' : '#43a047' }}
        />
      </div>
      <p className={s.done ? (s.ok ? 'good' : 'bad') : ''}>{s.msg}</p>
      <div className="row">
        <button className="hold-btn small-btn" disabled={s.done} {...holdProps(left)}>
          ◀
        </button>
        <button className="hold-btn" disabled={s.done} {...holdProps(lower)}>
          LOWER ⬇
        </button>
        <button className="hold-btn small-btn" disabled={s.done} {...holdProps(right)}>
          ▶
        </button>
      </div>
      <p className="dim small">Keys: A / D to steady, hold Space to lower</p>
    </div>
  );
}

// ---------------------------------------------------------------- parent

const TALK_TIME = 12;

export function TalkGame({
  who,
  emoji,
  says,
  options,
  hint,
  onDone,
}: {
  who: string;
  emoji: string;
  says: string;
  options: ReplyOption[];
  hint: boolean;
  onDone: (choice: number) => void;
}) {
  const [left, setLeft] = useState(TALK_TIME);
  const done = useRef(false);
  const answer = (i: number) => {
    if (done.current) return;
    done.current = true;
    onDone(i);
  };
  useFrame((dt) => {
    setLeft((l) => {
      const next = l - dt;
      if (next <= 0) answer(-1);
      return Math.max(0, next);
    });
  }, true);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
      if (i >= 0) answer(i);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return (
    <div className="mini talk">
      <div className="parent-face">{emoji}</div>
      <div className="who">{who}</div>
      <div className="says">“{says}”</div>
      <div className="timer">
        <div style={{ width: `${(left / TALK_TIME) * 100}%` }} />
      </div>
      <div className="replies">
        {options.map((o, i) => (
          <button key={i} className={`reply ${hint && o.q === 2 ? 'hinted' : ''}`} onClick={() => answer(i)}>
            <b>{i + 1}</b> {o.text} {hint && o.q === 2 ? '⭐' : ''}
          </button>
        ))}
      </div>
    </div>
  );
}
