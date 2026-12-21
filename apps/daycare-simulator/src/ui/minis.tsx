// The three mini-games that open on a player's own screen: heating a bottle, lowering a
// sleeping baby into a crib, and answering a rude parent.
import { useEffect, useRef, useState } from 'react';
import { BABY_LOOKS } from '../game/constants';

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
      const dt = Math.min(0.25, (t - last) / 1000);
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

// ---------------------------------------------------------------- crib: pat to sleep

const LANE_KEYS = [
  ['KeyA', 'ArrowLeft', 'KeyF'],
  ['KeyD', 'ArrowRight', 'KeyJ'],
];
const FALL = 1.6;
const WINDOW_S = 0.2;

interface Note {
  t: number;
  lane: number;
  hit: boolean;
  missed: boolean;
}

// Pat the baby's back in rhythm while lowering them into the crib, like a rhythm game:
// notes slide down two lanes and you tap when each one reaches the line.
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
  const [, render] = useState(0);
  const st = useRef<{
    time: number;
    notes: Note[];
    hits: number;
    misses: number;
    done: boolean;
    ok: boolean;
    msg: string;
    flash: number[];
  } | null>(null);
  const allowed = Math.max(3, 5 - Math.round(difficulty * 2));
  if (!st.current) {
    const beat = 60 / (78 + difficulty * 30);
    const notes: Note[] = [];
    let t = 1.2;
    let lane = 0;
    for (let i = 0; i < 12; i++) {
      notes.push({ t, lane, hit: false, missed: false });
      lane = Math.random() < 0.6 ? 1 - lane : lane;
      t += beat * (Math.random() < 0.2 + difficulty * 0.2 ? 0.5 : 1);
    }
    st.current = { time: 0, notes, hits: 0, misses: 0, done: false, ok: false, msg: `Pat ${name} to the beat!`, flash: [0, 0] };
  }

  const finish = (ok: boolean) => {
    const s = st.current!;
    if (s.done) return;
    s.done = true;
    s.ok = ok;
    s.msg = ok ? `${name} is out cold. Gently into the crib…` : `${name} WOKE UP. 😱 WAAAAAH`;
    setTimeout(() => onDone(ok), 1100);
  };

  const tap = (lane: number) => {
    const s = st.current!;
    if (s.done) return;
    s.flash[lane] = 0.15;
    const note = s.notes.find((n) => !n.hit && !n.missed && n.lane === lane && Math.abs(n.t - s.time) < WINDOW_S);
    if (note) {
      note.hit = true;
      s.hits += 1;
      playPat(lane);
    }
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const lane = LANE_KEYS.findIndex((keys) => keys.includes(e.code));
      if (lane >= 0) {
        e.preventDefault();
        tap(lane);
      }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  });

  useFrame((dt) => {
    const s = st.current!;
    if (s.done) return;
    s.time += dt;
    s.flash = s.flash.map((f) => Math.max(0, f - dt));
    for (const n of s.notes) {
      if (!n.hit && !n.missed && s.time - n.t > WINDOW_S) {
        n.missed = true;
        s.misses += 1;
      }
    }
    if (s.misses > allowed) finish(false);
    else if (s.notes.every((n) => n.hit || n.missed)) finish(true);
    render((x) => x + 1);
  }, true);

  const s = st.current;
  if (import.meta.env.DEV) (window as unknown as { __pat: unknown }).__pat = { s, tap };
  const sleepy = s.hits / (s.notes.length - allowed);
  return (
    <div className="mini">
      <h2>Pat {name} to sleep 🤫</h2>
      <div className="pat-baby" style={{ transform: `rotate(${s.misses * 6 * (s.misses % 2 ? 1 : -1)}deg)` }}>
        {BABY_LOOKS[look]}
        <span className="zz">{s.done && !s.ok ? '😭' : sleepy > 0.6 ? '💤' : '😪'}</span>
      </div>
      <div className="meters">
        <span>Sleepy {Math.min(100, Math.round(sleepy * 100))}%</span>
        <span className={s.misses ? 'bad' : ''}>
          Stirring {s.misses}/{allowed + 1}
        </span>
      </div>
      <div className="lanes">
        {[0, 1].map((lane) => (
          <div key={lane} className={`lane ${s.flash[lane] > 0 ? 'flash' : ''}`}>
            {s.notes
              .filter((n) => n.lane === lane && !n.hit && s.time > n.t - FALL && s.time < n.t + WINDOW_S + 0.15)
              .map((n, i) => (
                <div
                  key={i}
                  className={`note ${n.missed ? 'missed' : ''}`}
                  style={{ top: `${((s.time - (n.t - FALL)) / FALL) * 82}%` }}
                >
                  ✋
                </div>
              ))}
            <div className="hitline" />
          </div>
        ))}
      </div>
      <p className={s.done ? (s.ok ? 'good' : 'bad') : ''}>{s.msg}</p>
      <div className="row">
        {[0, 1].map((lane) => (
          <button
            key={lane}
            className="hold-btn pad-btn"
            disabled={s.done}
            onPointerDown={(e) => {
              e.preventDefault();
              tap(lane);
            }}
          >
            {lane === 0 ? '◀ PAT' : 'PAT ▶'}
          </button>
        ))}
      </div>
      <p className="dim small">Keys: A and D (or ← →) when a hand reaches the line</p>
    </div>
  );
}

let patCtx: AudioContext | null = null;
function playPat(lane: number) {
  try {
    patCtx ??= new AudioContext();
    const t = patCtx.currentTime;
    const o = patCtx.createOscillator();
    const g = patCtx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(lane ? 180 : 150, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g).connect(patCtx.destination);
    o.start(t);
    o.stop(t + 0.16);
  } catch {
    /* no audio */
  }
}

// ---------------------------------------------------------------- lock

// Picking the rival's front door: a pick sweeps across each pin, tap while it's in the gold zone.
// Three pins set opens the door. A miss drops a pin you already set; three misses and you start over.
export function LockGame({ difficulty, onDone }: { difficulty: number; onDone: (ok: boolean) => void }) {
  const PINS = 3;
  const [, render] = useState(0);
  const zoneFor = () => 0.15 + Math.random() * 0.6;
  const st = useRef({
    pos: 0,
    dir: 1,
    set: 0,
    misses: 0,
    zone: zoneFor(),
    done: false,
    msg: 'Tap when the pick is in the gold.',
  });
  const width = 0.2 - difficulty * 0.07;
  const speed = 0.7 + difficulty * 0.6;

  const finish = (ok: boolean, msg: string) => {
    const s = st.current;
    if (s.done) return;
    s.done = true;
    s.msg = msg;
    setTimeout(() => onDone(ok), 800);
  };

  const tap = () => {
    const s = st.current;
    if (s.done) return;
    if (Math.abs(s.pos - (s.zone + width / 2)) <= width / 2 + 0.02) {
      s.set += 1;
      s.zone = zoneFor();
      s.msg = s.set < PINS ? 'Click. Next pin…' : '';
      playPat(1);
      if (s.set >= PINS) finish(true, 'CLICK. The door swings open.');
    } else {
      s.misses += 1;
      s.set = Math.max(0, s.set - 1);
      s.msg = 'Clunk. A pin dropped.';
      if (s.misses >= 3) finish(false, 'The pick slipped. Start over.');
    }
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat || !['Space', 'KeyK', 'KeyE', 'Enter'].includes(e.code)) return;
      e.preventDefault();
      tap();
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  });

  useFrame((dt) => {
    const s = st.current;
    if (s.done) return;
    s.pos += s.dir * speed * dt;
    if (s.pos > 1) ((s.pos = 1), (s.dir = -1));
    if (s.pos < 0) ((s.pos = 0), (s.dir = 1));
    render((x) => x + 1);
  }, true);

  const s = st.current;
  return (
    <div className="mini">
      <h2>Pick the lock 🔐</h2>
      <div className="pins">
        {Array.from({ length: PINS }, (_, i) => (
          <span key={i} className={i < s.set ? 'pin set' : 'pin'} />
        ))}
      </div>
      <div className="lockbar">
        <div className="lockzone" style={{ left: `${s.zone * 100}%`, width: `${width * 100}%` }} />
        <div className="lockpick" style={{ left: `${s.pos * 100}%` }} />
      </div>
      <p className={s.done ? (s.set >= PINS ? 'good' : 'bad') : s.misses ? 'bad' : ''}>{s.msg}</p>
      <div className="dim small">Misses {s.misses}/3</div>
      <button
        className="hold-btn pad-btn"
        disabled={s.done}
        onPointerDown={(e) => {
          e.preventDefault();
          tap();
        }}
      >
        TAP
      </button>
      <p className="dim small">Keys: Space or E</p>
    </div>
  );
}
