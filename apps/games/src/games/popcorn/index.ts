// P.C. (Popcorn), from Tim's handwritten page:
// "make a game called P.C. (pop corn) where you are a kernel (pop corn seed) with one ability: shield, throw, and heal.
//  Shield is temporary (2 sec every 5 sec), abilities' cool down is 5 sec. Throw picks up projectiles, then when you click
//  space bar again throws it. Heal eats nearby bullets and eats it, healing 1/2 heart. You have 2 hearts. If you get hit by
//  a projectile you take 1 heart of damage; once defeated you 'pop'. There are 4 stages: butter, salt, fire, microwave
//  (easy, hard, super hard, nightmare). 1 min for the first round, each round done the next is +30 sec. Once 1 min is
//  past, the butter melts, sending dense waves of projectiles."
// Each stage: survive its timer (1:00, 1:30, 2:00, 2:30), then survive the 15 second meltdown of dense waves.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';

const GAME_ID = 'popcorn';
const SAVE_KEY = 'pc-popcorn-v1';
const W = 960;
const H = 640;
const PR = 13; // kernel radius
const SPEED = 235;
const COOLDOWN = 5;
const SHIELD_TIME = 2;
const MELT_TIME = 15;
const MAX_HP = 4; // in half hearts: 2 hearts

type Ability = 'shield' | 'throw' | 'heal';
type StageId = 'butter' | 'salt' | 'fire' | 'microwave';
interface Stage { id: StageId; name: string; diff: string; time: number; emitBottom: boolean; melt: string }

const STAGES: Stage[] = [
  { id: 'butter', name: 'Butter', diff: 'Easy', time: 60, emitBottom: false, melt: 'The butter is melting!' },
  { id: 'salt', name: 'Salt', diff: 'Hard', time: 90, emitBottom: false, melt: 'The salt shaker spills!' },
  { id: 'fire', name: 'Fire', diff: 'Super Hard', time: 120, emitBottom: true, melt: 'FLARE UP!' },
  { id: 'microwave', name: 'Microwave', diff: 'Nightmare', time: 150, emitBottom: false, melt: 'DING! It\'s overheating!' },
];

const ABILITIES: Record<Ability, { icon: string; name: string; text: string }> = {
  shield: { icon: '🛡️', name: 'Shield', text: 'Space: a bubble that blocks everything for 2 seconds. Ready every 5 seconds.' },
  throw: { icon: '🤾', name: 'Throw', text: 'Space grabs a projectile next to you. Space again throws it. Hit the shaker, butter or flame to stun it!' },
  heal: { icon: '😋', name: 'Heal', text: 'Space eats every projectile right next to you and heals ½ heart. Ready every 5 seconds.' },
};

type Shape = 'blob' | 'grain' | 'cube' | 'fire' | 'ember' | 'spark';
interface Shot {
  x: number; y: number; vx: number; vy: number; r: number;
  shape: Shape; color: string;
  bounces: number; home: number; life: number;
  held: boolean; thrown: boolean; dead: boolean;
}
interface Ring { x: number; y: number; rad: number; speed: number; gap: number; gapW: number; dead: boolean }
interface Warn { horiz: boolean; pos: number; t: number; fromStart: boolean }
interface Bit { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; color: string }

interface Save { unlocked: number; ability: Ability; stage: number; best: number[] }
function loadSave(): Save {
  const d: Save = { unlocked: 0, ability: 'shield', stage: 0, best: [0, 0, 0, 0] };
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') as Partial<Save>;
    return {
      unlocked: Math.max(0, Math.min(3, s.unlocked ?? 0)),
      ability: s.ability && s.ability in ABILITIES ? s.ability : 'shield',
      stage: Math.max(0, Math.min(3, s.stage ?? 0)),
      best: Array.isArray(s.best) && s.best.length === 4 ? s.best.map(Number) : d.best,
    };
  } catch { return d; }
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const fmt = (s: number) => { const t = Math.max(0, Math.ceil(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'P.C.';
    const save = loadSave();
    const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* full */ } };

    root.innerHTML = `<div class="pc">
      <canvas></canvas>
      <div class="pc-panel pc-menu">
        <button class="pc-back" data-a="exit">← Games</button>
        <h1>P.C.</h1>
        <p class="pc-sub">You're a popcorn kernel. Don't get hit, or you'll POP!</p>
        <h2>Pick your power</h2>
        <div class="pc-row pc-abilities">${(Object.keys(ABILITIES) as Ability[]).map((a) => `
          <button class="pc-pick" data-ab="${a}"><i>${ABILITIES[a].icon}</i><b>${ABILITIES[a].name}</b><span>${ABILITIES[a].text}</span></button>`).join('')}
        </div>
        <h2>Pick a stage</h2>
        <div class="pc-row pc-stages"></div>
        <button class="pc-go" data-a="play">Play ▶</button>
        <p class="pc-help">WASD or arrows to move, Space for your power (aim throws with the mouse). On a phone: drag on the left to move, tap the button on the right.
          You have 2 hearts and each hit takes 1. Survive the timer, then survive the meltdown!</p>
      </div>
      <div class="pc-panel pc-end" hidden>
        <p class="pc-big"></p>
        <p class="pc-msg"></p>
        <div class="pc-btns"></div>
      </div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.pc')!;
    const canvas = el.querySelector('canvas')!;
    const ctx = canvas.getContext('2d')!;
    const menu = el.querySelector<HTMLDivElement>('.pc-menu')!;
    const end = el.querySelector<HTMLDivElement>('.pc-end')!;

    function drawMenu() {
      el.querySelectorAll<HTMLButtonElement>('.pc-pick').forEach((b) => b.classList.toggle('on', b.dataset.ab === save.ability));
      el.querySelector('.pc-stages')!.innerHTML = STAGES.map((s, i) => `
        <button class="pc-stage ${s.id}${i === save.stage ? ' on' : ''}" data-st="${i}" ${i > save.unlocked ? 'disabled' : ''}>
          <b>${i > save.unlocked ? '🔒 ' : ''}${s.name}</b><small>${s.diff} · ${fmt(s.time)} + meltdown</small>
          <small>${save.best[i] >= s.time + MELT_TIME ? '✅ Cleared' : save.best[i] > 0 ? `Best: ${fmt(save.best[i])}` : '&nbsp;'}</small>
        </button>`).join('');
    }
    drawMenu();

    // ---------- sound ----------
    let audio: AudioContext | null = null;
    function tone(freq: number, len: number, type: OscillatorType = 'triangle', vol = 0.12, slide = 0) {
      try {
        audio ??= new AudioContext();
        const t = audio.currentTime;
        const o = audio.createOscillator();
        const g = audio.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + len);
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + len);
        o.connect(g).connect(audio.destination);
        o.start(t);
        o.stop(t + len);
      } catch { /* no sound */ }
    }
    function popSound() {
      try {
        audio ??= new AudioContext();
        const t = audio.currentTime;
        const len = 0.25;
        const buf = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
        const src = audio.createBufferSource();
        const g = audio.createGain();
        g.gain.value = 0.5;
        src.buffer = buf;
        src.connect(g).connect(audio.destination);
        src.start(t);
      } catch { /* no sound */ }
      tone(500, 0.2, 'square', 0.08, -300);
    }

    // ---------- run state ----------
    let playing = false;
    let paused = false;
    let si = 0; // stage index
    let t = 0; // seconds since the stage started
    let hp = MAX_HP;
    let px = W / 2, py = H / 2;
    let inv = 0; // invulnerable after a hit
    let cd = 0; // ability cool down
    let shieldT = 0;
    let chompT = 0;
    let held: Shot | null = null;
    let shots: Shot[] = [];
    let rings: Ring[] = [];
    let warns: Warn[] = [];
    let bits: Bit[] = [];
    let spawnT = 0;
    let waveT = 0;
    let waveSide = 0;
    let spiralT = 0;
    let spiralA = 0;
    let spiralEmit = 0;
    let emX = W / 2;
    let emStun = 0;
    let melting = false;
    let popT = -1; // >= 0 while popping
    let clearT = -1; // >= 0 after clearing
    let score = 0;
    let shake = 0;
    let banner = '';
    let bannerT = 0;
    let aimX = 0, aimY = -1;
    let hits = 0;

    const stage = () => STAGES[si];
    const emY = () => (stage().emitBottom ? H - 44 : 44);
    const bandTop = () => (stage().emitBottom ? 18 : 100);
    const bandBot = () => (stage().emitBottom ? H - 100 : H - 18);
    const centre = () => ({ x: W / 2, y: (bandTop() + bandBot()) / 2 });

    function say(text: string, len = 2) { banner = text; bannerT = len; }

    function start(i: number) {
      si = i;
      save.stage = i;
      persist();
      t = 0; hp = MAX_HP; inv = 1; cd = 0; shieldT = 0; chompT = 0; held = null;
      shots = []; rings = []; warns = []; bits = [];
      spawnT = 1.2; waveT = 0; waveSide = 0; spiralT = 0; spiralEmit = 0; emStun = 0; emX = W / 2;
      melting = false; popT = -1; clearT = -1; score = 0; shake = 0; hits = 0;
      px = W / 2; py = stage().emitBottom ? bandTop() + 80 : bandBot() - 80;
      aimX = 0; aimY = stage().emitBottom ? 1 : -1;
      say(`${stage().name}: ${stage().diff}`, 2.2);
      menu.hidden = true;
      end.hidden = true;
      playing = true;
      paused = false;
      recordStat(GAME_ID, 'Games played');
      tone(660, 0.12); setTimeout(() => tone(990, 0.18), 120);
    }

    function showEnd(won: boolean) {
      playing = false;
      const s = stage();
      const big = end.querySelector<HTMLParagraphElement>('.pc-big')!;
      const msg = end.querySelector<HTMLParagraphElement>('.pc-msg')!;
      const btns = end.querySelector<HTMLDivElement>('.pc-btns')!;
      const lasted = Math.min(t, s.time + MELT_TIME);
      if (lasted > save.best[si]) save.best[si] = lasted;
      if (won) {
        if (si < 3 && save.unlocked < si + 1) save.unlocked = si + 1;
        persist();
        recordStat(GAME_ID, 'Stages cleared');
        recordBest(GAME_ID, 'Best stage cleared', si + 1);
        big.textContent = si === 3 ? 'CHAMPION!' : 'CLEARED!';
        big.className = 'pc-big win';
        msg.textContent = si === 3
          ? 'You survived the Microwave on Nightmare without popping. You are the toughest kernel in the bag!'
          : `You survived ${s.name}! Next up: ${STAGES[si + 1].name} (${STAGES[si + 1].diff}), ${fmt(STAGES[si + 1].time)} long.`;
        btns.innerHTML = (si < 3 ? '<button class="main" data-a="next">Next stage ▶</button>' : '')
          + '<button data-a="retry">Play again</button><button data-a="menu">Stages</button>';
      } else {
        persist();
        recordStat(GAME_ID, 'Times popped');
        big.textContent = 'POP!';
        big.className = 'pc-big';
        msg.textContent = melting
          ? `So close! You popped during the meltdown on ${s.name}.`
          : `You popped after ${fmt(lasted)} on ${s.name}. Survive ${fmt(s.time)}, then the meltdown.`;
        btns.innerHTML = '<button class="main" data-a="retry">Try again</button><button data-a="menu">Stages</button>';
      }
      end.hidden = false;
      drawMenu();
    }

    // ---------- spawning ----------
    function shot(x: number, y: number, ang: number, speed: number, r: number, shape: Shape, color: string, extra: Partial<Shot> = {}) {
      shots.push({ x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r, shape, color, bounces: 0, home: 0, life: 12, held: false, thrown: false, dead: false, ...extra });
    }
    const angTo = (x: number, y: number) => Math.atan2(py - y, px - x);

    function spawnPattern(ramp: number) {
      const s = stage().id;
      const ex = emX, ey = emY();
      const down = stage().emitBottom ? -Math.PI / 2 : Math.PI / 2;
      if (s === 'butter') {
        if (Math.random() < 0.6) {
          shot(ex, ey + 14, angTo(ex, ey) + rnd(-0.25, 0.25), 140 + 50 * ramp, 9, 'blob', '#ffd84a');
        } else {
          const left = Math.random() < 0.5;
          shot(left ? -10 : W + 10, rnd(bandTop() + 20, bandBot() - 20), left ? rnd(-0.15, 0.15) : Math.PI + rnd(-0.15, 0.15), 110 + 50 * ramp, 10, 'blob', '#f5c542');
        }
        if (ramp > 0.5 && Math.random() < 0.3) shot(ex, ey + 14, down + rnd(-0.8, 0.8), 150, 8, 'blob', '#ffe9a0');
      } else if (s === 'salt') {
        if (Math.random() < 0.55) {
          const a = angTo(ex, ey);
          const n = ramp > 0.5 ? 7 : 5;
          for (let i = 0; i < n; i++) shot(ex, ey + 16, a + (i - (n - 1) / 2) * 0.14, 215 + 40 * ramp, 5, 'grain', '#ffffff');
        } else {
          for (let i = 0; i < (ramp > 0.6 ? 2 : 1); i++) shot(ex, ey + 16, down + rnd(-1, 1), 190 + 40 * ramp, 8, 'cube', '#e9f3ff', { bounces: 3 });
        }
      } else if (s === 'fire') {
        const roll = Math.random();
        if (roll < 0.4) {
          shot(ex, ey - 16, angTo(ex, ey), 165 + 35 * ramp, 11, 'fire', '#ff7a1a', { home: 1.3, life: 5 });
        } else if (roll < 0.7) {
          const horiz = Math.random() < 0.65;
          warns.push({ horiz, pos: horiz ? clamp(py + rnd(-60, 60), bandTop() + 15, bandBot() - 15) : clamp(px + rnd(-80, 80), 30, W - 30), t: 0.9, fromStart: Math.random() < 0.5 });
          tone(220, 0.25, 'sawtooth', 0.05);
        } else {
          const n = 10 + Math.round(ramp * 4);
          const off = rnd(0, Math.PI);
          for (let i = 0; i < n; i++) shot(ex, ey - 16, off + (i / n) * Math.PI * 2, 150 + 30 * ramp, 6, 'ember', '#ffb43a');
        }
      } else {
        const roll = Math.random();
        const c = centre();
        if (roll < 0.35) {
          rings.push({ x: c.x, y: c.y, rad: 10, speed: 120 + 40 * ramp, gap: rnd(0, Math.PI * 2), gapW: 0.95 - 0.2 * ramp, dead: false });
          tone(140, 0.4, 'sine', 0.1, 200);
        } else if (roll < 0.65) {
          spiralT = 2.2;
          spiralA = rnd(0, Math.PI * 2);
        } else {
          for (let i = 0; i < 2; i++) shot(ex, ey + 16, down + rnd(-1.1, 1.1), 250 + 40 * ramp, 6, 'spark', '#b6f0ff', { bounces: 4 });
        }
      }
    }

    // The meltdown: dense lines of projectiles with one gap to slip through.
    function meltWave() {
      const s = stage();
      const k = si;
      const sides = s.emitBottom ? ['bottom', 'left', 'right', 'bottom'] : ['top', 'left', 'right', 'top'];
      const side = sides[waveSide++ % sides.length];
      const speed = 160 + 28 * k;
      const gapW = 150 - 16 * k;
      const col = s.id === 'butter' ? '#ffd84a' : s.id === 'salt' ? '#ffffff' : s.id === 'fire' ? '#ff8a2a' : '#b6f0ff';
      const shape: Shape = s.id === 'butter' ? 'blob' : s.id === 'salt' ? 'grain' : s.id === 'fire' ? 'ember' : 'spark';
      const r = s.id === 'butter' ? 9 : 7;
      if (side === 'top' || side === 'bottom') {
        const g = clamp(px + rnd(-160, 160), gapW / 2 + 10, W - gapW / 2 - 10);
        for (let x = 12; x < W; x += 30) {
          if (Math.abs(x - g) < gapW / 2) continue;
          if (side === 'top') shot(x, bandTop() - 20, Math.PI / 2, speed, r, shape, col);
          else shot(x, bandBot() + 20, -Math.PI / 2, speed, r, shape, col);
        }
      } else {
        const g = clamp(py + rnd(-120, 120), bandTop() + gapW / 2, bandBot() - gapW / 2);
        for (let y = bandTop() + 8; y < bandBot(); y += 30) {
          if (Math.abs(y - g) < gapW / 2) continue;
          if (side === 'left') shot(-10, y, 0, speed, r, shape, col);
          else shot(W + 10, y, Math.PI, speed, r, shape, col);
        }
      }
      tone(110 + 30 * k, 0.3, 'sawtooth', 0.06, -40);
    }

    // ---------- abilities ----------
    function useAbility() {
      if (!playing || paused || popT >= 0 || clearT >= 0) return;
      const ab = save.ability;
      if (ab === 'shield') {
        if (cd > 0) return;
        shieldT = SHIELD_TIME;
        cd = COOLDOWN;
        tone(520, 0.3, 'sine', 0.12, 400);
      } else if (ab === 'throw') {
        if (held) {
          const sp = 560;
          held.vx = aimX * sp; held.vy = aimY * sp;
          held.held = false; held.thrown = true; held.life = 3; held.home = 0; held.bounces = 0;
          held = null;
          cd = COOLDOWN;
          tone(330, 0.15, 'square', 0.07, 300);
          return;
        }
        if (cd > 0) return;
        let best: Shot | null = null;
        let bd = 80;
        for (const s of shots) {
          if (s.dead || s.thrown) continue;
          const d = Math.hypot(s.x - px, s.y - py);
          if (d < bd) { bd = d; best = s; }
        }
        if (!best) { say('Get closer to a projectile to grab it', 1.2); return; }
        best.held = true;
        held = best;
        tone(700, 0.1, 'triangle', 0.1);
      } else {
        if (cd > 0) return;
        let n = 0;
        for (const s of shots) {
          if (s.dead || s.thrown) continue;
          if (Math.hypot(s.x - px, s.y - py) < 90) {
            s.dead = true;
            n++;
            for (let i = 0; i < 4; i++) bits.push({ x: s.x, y: s.y, vx: (px - s.x) * 3 + rnd(-30, 30), vy: (py - s.y) * 3 + rnd(-30, 30), life: 0.25, max: 0.25, r: 3, color: s.color });
          }
        }
        if (!n) { say('Nothing close enough to eat', 1.2); return; }
        score += n;
        const before = hp;
        hp = Math.min(MAX_HP, hp + 1);
        cd = COOLDOWN;
        chompT = 0.35;
        say(hp > before ? `Yum! +½ heart (ate ${n})` : `Yum! Ate ${n}`, 1.2);
        tone(300, 0.08, 'square', 0.08); setTimeout(() => tone(380, 0.08, 'square', 0.08), 90);
      }
    }

    function hurt() {
      if (inv > 0 || shieldT > 0 || popT >= 0 || clearT >= 0) return;
      hp -= 2;
      hits++;
      inv = 1.3;
      shake = 0.35;
      tone(180, 0.25, 'square', 0.1, -100);
      if (held) { held.dead = true; held = null; }
      if (hp <= 0) {
        hp = 0;
        popT = 0;
        popSound();
        for (let i = 0; i < 26; i++) {
          const a = rnd(0, Math.PI * 2), v = rnd(80, 320);
          bits.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.5, 1), max: 1, r: rnd(3, 7), color: Math.random() < 0.7 ? '#fffaf0' : '#ffd84a' });
        }
      }
    }

    function poof(s: Shot, n = 5) {
      s.dead = true;
      for (let i = 0; i < n; i++) {
        const a = rnd(0, Math.PI * 2), v = rnd(40, 160);
        bits.push({ x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35, max: 0.35, r: 2.5, color: s.color });
      }
    }

    // ---------- input ----------
    const keys = new Set<string>();
    let mouse: { x: number; y: number } | null = null;
    let touchMode = false;
    let stick: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
    const BTN = { x: W - 78, y: H - 78, r: 52 };
    let view = { s: 1, ox: 0, oy: 0 };

    const toGame = (cx: number, cy: number) => {
      const r = canvas.getBoundingClientRect();
      return { x: (cx - r.left - view.ox) / view.s, y: (cy - r.top - view.oy) / view.s };
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        if (playing) { e.preventDefault(); if (!e.repeat) useAbility(); }
        return;
      }
      if (e.code === 'KeyP' && playing) { paused = !paused; return; }
      if (e.code === 'Enter' && !playing && !menu.hidden) { start(save.stage); return; }
      if (e.code.startsWith('Arrow') && playing) e.preventDefault();
      keys.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const onBlur = () => keys.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    canvas.addEventListener('mousemove', (e) => { mouse = toGame(e.clientX, e.clientY); });
    canvas.addEventListener('mousedown', (e) => { mouse = toGame(e.clientX, e.clientY); if (e.button === 0) useAbility(); });
    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      touchMode = true;
      mouse = null;
      for (const tc of Array.from(e.changedTouches)) {
        const p = toGame(tc.clientX, tc.clientY);
        if (Math.hypot(p.x - BTN.x, p.y - BTN.y) < BTN.r + 20 || p.x > W * 0.6) useAbility();
        else if (!stick) stick = { id: tc.identifier, ox: p.x, oy: p.y, x: p.x, y: p.y };
      }
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const tc of Array.from(e.changedTouches)) {
        if (stick && tc.identifier === stick.id) { const p = toGame(tc.clientX, tc.clientY); stick.x = p.x; stick.y = p.y; }
      }
    }, { passive: false });
    const endTouch = (e: TouchEvent) => {
      for (const tc of Array.from(e.changedTouches)) if (stick && tc.identifier === stick.id) stick = null;
    };
    canvas.addEventListener('touchend', endTouch);
    canvas.addEventListener('touchcancel', endTouch);

    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.dataset.ab) { save.ability = b.dataset.ab as Ability; persist(); drawMenu(); tone(600, 0.08); return; }
      if (b.dataset.st) { save.stage = Number(b.dataset.st); persist(); drawMenu(); tone(500, 0.08); return; }
      const a = b.dataset.a;
      if (a === 'exit') onExit();
      else if (a === 'play' || a === 'retry') start(save.stage);
      else if (a === 'next') start(Math.min(3, si + 1));
      else if (a === 'menu') { end.hidden = true; menu.hidden = false; drawMenu(); }
    });

    // ---------- update ----------
    function update(dt: number) {
      const s = stage();
      bannerT -= dt;
      shake = Math.max(0, shake - dt);
      for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 0.96; b.vy *= 0.96; b.life -= dt; }
      bits = bits.filter((b) => b.life > 0);

      if (popT >= 0) {
        popT += dt;
        if (popT > 1.4 && playing) showEnd(false);
        return;
      }
      if (clearT >= 0) {
        clearT += dt;
        if (clearT > 1.6 && playing) showEnd(true);
        return;
      }

      t += dt;
      inv = Math.max(0, inv - dt);
      cd = Math.max(0, cd - dt);
      shieldT = Math.max(0, shieldT - dt);
      chompT = Math.max(0, chompT - dt);
      emStun = Math.max(0, emStun - dt);

      // move
      let mx = 0, my = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
      if (stick) {
        const dx = stick.x - stick.ox, dy = stick.y - stick.oy;
        const d = Math.hypot(dx, dy);
        if (d > 6) { mx = dx / Math.max(d, 50); my = dy / Math.max(d, 50); }
      }
      const ml = Math.hypot(mx, my);
      if (ml > 1) { mx /= ml; my /= ml; }
      px = clamp(px + mx * SPEED * dt, PR + 4, W - PR - 4);
      py = clamp(py + my * SPEED * dt, bandTop(), bandBot());
      if (mouse && !touchMode) {
        const dx = mouse.x - px, dy = mouse.y - py, d = Math.hypot(dx, dy);
        if (d > 4) { aimX = dx / d; aimY = dy / d; }
      } else if (ml > 0.2) {
        aimX = mx / Math.hypot(mx, my); aimY = my / Math.hypot(mx, my);
      }

      // the emitter drifts back and forth
      if (emStun <= 0) emX = W / 2 + Math.sin(t * (0.5 + si * 0.12)) * W * 0.36;

      // timer and meltdown
      if (!melting && t >= s.time) {
        melting = true;
        waveT = 0.6;
        say(s.melt, 2.5);
        shake = 0.5;
        tone(90, 0.8, 'sawtooth', 0.1, 60);
      }
      if (melting && t >= s.time + MELT_TIME) {
        clearT = 0;
        for (const sh of shots) if (!sh.held) poof(sh, 3);
        rings = []; warns = [];
        say('You survived!', 2);
        tone(523, 0.15); setTimeout(() => tone(659, 0.15), 140); setTimeout(() => tone(784, 0.3), 280);
        return;
      }

      const ramp = Math.min(1, t / s.time);
      if (melting) {
        waveT -= dt;
        if (waveT <= 0) { meltWave(); waveT = 1.45 - si * 0.17; }
        spawnT -= dt;
        if (spawnT <= 0 && emStun <= 0) { spawnPattern(1); spawnT = 1.6 - si * 0.2; }
      } else {
        spawnT -= dt;
        if (spawnT <= 0) {
          if (emStun <= 0) spawnPattern(ramp);
          const base = [1.0, 0.95, 0.85, 0.85][si];
          const low = [0.55, 0.5, 0.45, 0.42][si];
          spawnT = base - (base - low) * ramp;
        }
      }

      // microwave spiral
      if (spiralT > 0) {
        spiralT -= dt;
        spiralEmit -= dt;
        spiralA += dt * 2.4;
        if (spiralEmit <= 0) {
          spiralEmit = 0.11;
          const c = centre();
          for (let k = 0; k < 2; k++) {
            const a = spiralA + k * Math.PI;
            shot(c.x + Math.cos(a) * 26, c.y + Math.sin(a) * 26, a, 170, 6, 'spark', '#ffef7a');
          }
        }
      }

      // fire jets after their warning
      for (const w of warns) {
        w.t -= dt;
        if (w.t <= 0) {
          for (let i = 0; i < 12; i++) {
            const o = i * 26;
            if (w.horiz) shot(w.fromStart ? -20 - o : W + 20 + o, w.pos, w.fromStart ? 0 : Math.PI, 430, 8, 'fire', '#ff5a1a', { life: 6 });
            else shot(w.pos, w.fromStart ? -20 - o : H + 20 + o, w.fromStart ? Math.PI / 2 : -Math.PI / 2, 430, 8, 'fire', '#ff5a1a', { life: 6 });
          }
          tone(160, 0.35, 'sawtooth', 0.08, -60);
        }
      }
      warns = warns.filter((w) => w.t > 0);

      // projectiles
      for (const sh of shots) {
        if (sh.dead) continue;
        if (sh.held) {
          sh.x = px + aimX * (PR + sh.r + 6);
          sh.y = py + aimY * (PR + sh.r + 6);
          continue;
        }
        sh.life -= dt;
        if (sh.home > 0 && !sh.thrown) {
          const want = angTo(sh.x, sh.y);
          const cur = Math.atan2(sh.vy, sh.vx);
          let d = want - cur;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          const turn = clamp(d, -sh.home * dt, sh.home * dt);
          const sp = Math.hypot(sh.vx, sh.vy);
          sh.vx = Math.cos(cur + turn) * sp;
          sh.vy = Math.sin(cur + turn) * sp;
        }
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        if (sh.bounces > 0) {
          if ((sh.x < sh.r && sh.vx < 0) || (sh.x > W - sh.r && sh.vx > 0)) { sh.vx = -sh.vx; sh.bounces--; }
          if ((sh.y < sh.r && sh.vy < 0) || (sh.y > H - sh.r && sh.vy > 0)) { sh.vy = -sh.vy; sh.bounces--; }
        }
        if (sh.x < -400 || sh.x > W + 400 || sh.y < -400 || sh.y > H + 400 || sh.life <= 0) { sh.dead = true; continue; }
        if (sh.thrown) {
          for (const o of shots) {
            if (o === sh || o.dead || o.thrown || o.held) continue;
            if (Math.hypot(o.x - sh.x, o.y - sh.y) < o.r + sh.r + 4) { poof(o); score++; }
          }
          if (Math.hypot(sh.x - emX, sh.y - emY()) < 40) {
            poof(sh, 10);
            emStun = 3;
            score += 10;
            shake = 0.2;
            say('Stunned it! No shots for 3 seconds', 1.6);
            tone(880, 0.25, 'square', 0.08, -500);
          }
          continue;
        }
        const d = Math.hypot(sh.x - px, sh.y - py);
        if (d < sh.r + PR - 2) {
          if (shieldT > 0) { poof(sh); score++; tone(900, 0.05, 'sine', 0.05); }
          else if (inv <= 0) { poof(sh); hurt(); }
        }
      }
      shots = shots.filter((sh) => !sh.dead);
      if (held && held.dead) held = null;

      for (const r of rings) {
        r.rad += r.speed * dt;
        if (r.rad > 800) { r.dead = true; continue; }
        const d = Math.hypot(px - r.x, py - r.y);
        if (Math.abs(d - r.rad) < 7 + PR - 3) {
          let a = Math.atan2(py - r.y, px - r.x) - r.gap;
          while (a > Math.PI) a -= Math.PI * 2;
          while (a < -Math.PI) a += Math.PI * 2;
          const inGap = Math.abs(a) + (PR * 0.6) / Math.max(d, 1) < r.gapW / 2;
          if (!inGap) hurt();
        }
      }
      rings = rings.filter((r) => !r.dead);
    }

    // ---------- drawing ----------
    function drawKernel(x: number, y: number, k: number) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k, k);
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath(); ctx.ellipse(0, PR + 4, PR, 4, 0, 0, Math.PI * 2); ctx.fill();
      // teardrop kernel, pointy tip at the bottom
      ctx.beginPath();
      ctx.moveTo(0, PR + 5);
      ctx.bezierCurveTo(-PR * 1.1, PR * 0.4, -PR * 1.25, -PR * 0.9, 0, -PR * 1.05);
      ctx.bezierCurveTo(PR * 1.25, -PR * 0.9, PR * 1.1, PR * 0.4, 0, PR + 5);
      const g = ctx.createLinearGradient(-PR, -PR, PR, PR);
      g.addColorStop(0, '#ffd860'); g.addColorStop(0.6, '#f0a01e'); g.addColorStop(1, '#c46a0c');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#6a3a08'; ctx.stroke();
      // pale tip
      ctx.beginPath();
      ctx.moveTo(0, PR + 5);
      ctx.quadraticCurveTo(-6, PR - 2, -4, PR - 6);
      ctx.quadraticCurveTo(0, PR - 3, 4, PR - 6);
      ctx.quadraticCurveTo(6, PR - 2, 0, PR + 5);
      ctx.fillStyle = '#fff1c4';
      ctx.fill();
      // shine
      ctx.fillStyle = 'rgba(255,255,255,.6)';
      ctx.beginPath(); ctx.ellipse(-5, -6, 2.5, 4.5, -0.4, 0, Math.PI * 2); ctx.fill();
      // face looks where you aim
      const ex = aimX * 2, ey = aimY * 2 - 1;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-4.5, -2, 3.6, 0, Math.PI * 2); ctx.arc(4.5, -2, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2a1606';
      ctx.beginPath(); ctx.arc(-4.5 + ex, -2 + ey, 1.8, 0, Math.PI * 2); ctx.arc(4.5 + ex, -2 + ey, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2a1606'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (chompT > 0) { ctx.fillStyle = '#5a1a0a'; ctx.ellipse(0, 5, 4, 3.5 * (0.5 + 0.5 * Math.abs(Math.sin(chompT * 30))), 0, 0, Math.PI * 2); ctx.fill(); }
      else if (hp <= 2) { ctx.arc(0, 8, 3, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
      else { ctx.arc(0, 3, 3, 0.2, Math.PI - 0.2); ctx.stroke(); }
      ctx.restore();
    }

    function drawPopcorn(x: number, y: number, k: number) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k, k);
      const puffs = [[0, 0, 12], [-10, -6, 9], [10, -7, 9], [-8, 8, 8], [9, 7, 8], [0, -13, 8], [0, 12, 7]];
      ctx.fillStyle = '#e8d8b0';
      for (const [a, b, r] of puffs) { ctx.beginPath(); ctx.arc(a, b + 1.5, r, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#fffaf0';
      for (const [a, b, r] of puffs) { ctx.beginPath(); ctx.arc(a, b, r, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#f0a01e';
      ctx.beginPath(); ctx.ellipse(2, 3, 4, 3, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2a1606'; ctx.lineWidth = 1.6;
      for (const sx of [-5, 5]) { ctx.beginPath(); ctx.moveTo(sx - 2.5, -4); ctx.lineTo(sx + 2.5, 1); ctx.moveTo(sx + 2.5, -4); ctx.lineTo(sx - 2.5, 1); ctx.stroke(); }
      ctx.restore();
    }

    function drawBackground() {
      const s = stage().id;
      if (s === 'butter') {
        ctx.fillStyle = '#3b3632'; ctx.fillRect(0, 0, W, H);
        const g = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, 560);
        g.addColorStop(0, '#5a5550'); g.addColorStop(1, '#2a2624');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 2;
        for (let r = 80; r < 600; r += 60) { ctx.beginPath(); ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2); ctx.stroke(); }
        if (melting) {
          const m = clamp((t - stage().time) / MELT_TIME, 0, 1);
          ctx.fillStyle = `rgba(255, 216, 74, ${0.12 + m * 0.18})`;
          ctx.beginPath(); ctx.ellipse(emX, emY(), 120 + m * 520, 40 + m * 330, 0, 0, Math.PI * 2); ctx.fill();
        }
      } else if (s === 'salt') {
        ctx.fillStyle = '#41546a'; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 2;
        for (let x = 0; x <= W; x += 80) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y <= H; y += 80) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,255,255,.18)';
        for (let i = 0; i < 60; i++) { const x = (i * 157) % W, y = (i * 241) % H; ctx.fillRect(x, y, 2, 2); }
      } else if (s === 'fire') {
        ctx.fillStyle = '#1c0d08'; ctx.fillRect(0, 0, W, H);
        const g = ctx.createLinearGradient(0, H, 0, 0);
        g.addColorStop(0, `rgba(255, 90, 20, ${melting ? 0.7 : 0.45})`); g.addColorStop(0.5, 'rgba(120, 30, 10, .15)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 8;
        for (let x = 40; x < W; x += 110) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      } else {
        ctx.fillStyle = '#2b302c'; ctx.fillRect(0, 0, W, H);
        const c = centre();
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(t * 0.5);
        ctx.fillStyle = 'rgba(200, 240, 255, .08)';
        ctx.beginPath(); ctx.arc(0, 0, 250, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(200, 240, 255, .18)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 250, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 3; i++) { ctx.rotate((Math.PI * 2) / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 240); ctx.stroke(); }
        ctx.restore();
        ctx.fillStyle = spiralT > 0 ? '#ffef7a' : 'rgba(255, 239, 122, .35)';
        ctx.beginPath(); ctx.arc(c.x, c.y, 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,.18)';
        for (let y = 6; y < H; y += 14) for (let x = (y / 14) % 2 ? 6 : 13; x < W; x += 14) ctx.fillRect(x, y, 3, 3);
        if (melting) { ctx.fillStyle = `rgba(255, 60, 40, ${0.08 + 0.06 * Math.sin(t * 10)})`; ctx.fillRect(0, 0, W, H); }
      }
      // the area you can't walk into
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      if (stage().emitBottom) ctx.fillRect(0, bandBot() + PR, W, H - bandBot() - PR);
      else ctx.fillRect(0, 0, W, bandTop() - PR);
    }

    function drawEmitter() {
      const s = stage().id;
      const x = emX, y = emY();
      ctx.save();
      ctx.translate(x, y);
      if (emStun > 0) ctx.rotate(Math.sin(t * 30) * 0.12);
      if (s === 'butter') {
        const m = melting ? clamp((t - stage().time) / MELT_TIME, 0, 1) : 0;
        const h = 34 * (1 - m * 0.8);
        ctx.fillStyle = '#e8b830'; ctx.fillRect(-40, 14 - h, 80, h + 4);
        ctx.fillStyle = '#ffd84a'; ctx.fillRect(-40, 10 - h, 80, h);
        ctx.fillStyle = '#fff0a0'; ctx.fillRect(-40, 10 - h, 80, 6);
        ctx.fillStyle = '#ffd84a';
        ctx.beginPath(); ctx.ellipse(0, 16, 50 + m * 30, 7, 0, 0, Math.PI * 2); ctx.fill();
      } else if (s === 'salt') {
        ctx.fillStyle = 'rgba(220, 235, 255, .55)'; ctx.strokeStyle = '#cfe0f2'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-20, -30, 40, 42, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.fillRect(-17, -10, 34, 20);
        ctx.fillStyle = '#b8c2cc'; ctx.beginPath(); ctx.roundRect(-22, 10, 44, 12, 5); ctx.fill();
        ctx.fillStyle = '#4a5560'; for (const hx of [-10, 0, 10]) { ctx.beginPath(); ctx.arc(hx, 18, 2, 0, Math.PI * 2); ctx.fill(); }
      } else if (s === 'fire') {
        const f = 1 + Math.sin(t * 14) * 0.08 + (melting ? 0.4 : 0);
        ctx.scale(f, f);
        for (const [col, w, h] of [['#ff3a10', 34, 56], ['#ff8a1a', 24, 42], ['#ffe066', 13, 26]] as const) {
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.moveTo(-w, 18); ctx.quadraticCurveTo(-w, -h * 0.4, 0, -h); ctx.quadraticCurveTo(w, -h * 0.4, w, 18); ctx.closePath(); ctx.fill();
        }
      } else {
        ctx.fillStyle = '#5a6470'; ctx.beginPath(); ctx.roundRect(-34, -22, 68, 40, 6); ctx.fill();
        ctx.fillStyle = melting ? '#ff6a4a' : '#7affb0';
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 8);
        ctx.fillRect(-26, -12, 52, 12);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#2a3038'; for (let i = -24; i <= 24; i += 8) ctx.fillRect(i - 1, 4, 3, 10);
      }
      ctx.restore();
      if (emStun > 0) {
        ctx.fillStyle = '#ffe066'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
        for (let i = 0; i < 3; i++) { const a = t * 4 + (i * Math.PI * 2) / 3; ctx.fillText('★', x + Math.cos(a) * 34, y + (stage().emitBottom ? -50 : 50) + Math.sin(a) * 8); }
      }
    }

    function drawShot(s: Shot) {
      ctx.save();
      ctx.translate(s.x, s.y);
      if (s.thrown) { ctx.shadowColor = '#fff'; ctx.shadowBlur = 12; }
      ctx.fillStyle = s.color;
      if (s.shape === 'blob') {
        ctx.beginPath(); ctx.ellipse(0, 0, s.r * 1.15, s.r * 0.9, Math.atan2(s.vy, s.vx), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(-s.r * 0.35, -s.r * 0.35, s.r * 0.3, 0, Math.PI * 2); ctx.fill();
      } else if (s.shape === 'cube' || s.shape === 'grain') {
        ctx.rotate(t * 5 + s.x * 0.01);
        ctx.fillRect(-s.r, -s.r, s.r * 2, s.r * 2);
        ctx.strokeStyle = 'rgba(120,150,180,.8)'; ctx.lineWidth = 1.2; ctx.strokeRect(-s.r, -s.r, s.r * 2, s.r * 2);
      } else if (s.shape === 'fire') {
        const a = Math.atan2(s.vy, s.vx);
        ctx.rotate(a);
        ctx.fillStyle = 'rgba(255,60,10,.45)'; ctx.beginPath(); ctx.ellipse(-s.r, 0, s.r * 2, s.r * 0.9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(0, 0, s.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(0, 0, s.r * 0.5, 0, Math.PI * 2); ctx.fill();
      } else if (s.shape === 'ember') {
        ctx.beginPath(); ctx.arc(0, 0, s.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(0, 0, s.r * 0.45, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.rotate(t * 8);
        ctx.beginPath();
        for (let i = 0; i < 8; i++) { const r = i % 2 ? s.r * 0.45 : s.r * 1.2; const a = (i / 8) * Math.PI * 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    function drawHeart(x: number, y: number, fill: number) {
      const path = () => {
        ctx.beginPath();
        ctx.moveTo(x, y + 9);
        ctx.bezierCurveTo(x - 16, y - 2, x - 9, y - 15, x, y - 6);
        ctx.bezierCurveTo(x + 9, y - 15, x + 16, y - 2, x, y + 9);
      };
      path(); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fill();
      if (fill > 0) {
        ctx.save();
        path(); ctx.clip();
        ctx.fillStyle = '#ff3b5c';
        ctx.fillRect(x - 16, y - 16, fill >= 1 ? 32 : 16, 32);
        ctx.restore();
      }
      path(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    }

    function drawHud() {
      const s = stage();
      ctx.textBaseline = 'middle';
      // hearts
      for (let i = 0; i < 2; i++) drawHeart(30 + i * 36, 30, clamp((hp - i * 2) / 2, 0, 1));
      // stage
      ctx.font = 'bold 16px ui-rounded, sans-serif'; ctx.textAlign = 'left';
      ctx.fillStyle = '#fff';
      ctx.fillText(`${s.name} · ${s.diff}`, 104, 30);
      // timer
      ctx.textAlign = 'center';
      ctx.font = 'bold 30px ui-rounded, sans-serif';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.6)';
      const text = melting ? `MELTDOWN ${fmt(s.time + MELT_TIME - t)}` : fmt(s.time - t);
      ctx.strokeText(text, W / 2, 30);
      ctx.fillStyle = melting ? '#ff6a4a' : '#fff';
      ctx.fillText(text, W / 2, 30);
      // ability
      const ab = ABILITIES[save.ability];
      const bx = touchMode ? BTN.x : W - 44, by = touchMode ? BTN.y : 34, br = touchMode ? BTN.r : 24;
      ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
      const ready = save.ability === 'throw' && held ? true : cd <= 0;
      if (!ready) {
        ctx.fillStyle = 'rgba(255,255,255,.25)';
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.arc(bx, by, br, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - cd / COOLDOWN)); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = ready ? '#ffd84a' : 'rgba(255,255,255,.4)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.stroke();
      ctx.font = `${Math.round(br * 0.9)}px sans-serif`; ctx.fillStyle = '#fff';
      ctx.globalAlpha = ready ? 1 : 0.5;
      ctx.fillText(save.ability === 'throw' && held ? '🎯' : ab.icon, bx, by + 2);
      ctx.globalAlpha = 1;
      if (!touchMode) {
        ctx.font = 'bold 13px ui-rounded, sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,255,255,.8)';
        ctx.fillText(ready ? (save.ability === 'throw' && held ? 'Space: throw!' : `Space: ${ab.name}`) : `${cd.toFixed(1)}s`, W - 76, 34);
      }
      // joystick
      if (stick) {
        ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(stick.ox, stick.oy, 50, 0, Math.PI * 2); ctx.stroke();
        const dx = stick.x - stick.ox, dy = stick.y - stick.oy, d = Math.hypot(dx, dy), k = d > 50 ? 50 / d : 1;
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(stick.ox + dx * k, stick.oy + dy * k, 20, 0, Math.PI * 2); ctx.fill();
      }
      // banner
      if (bannerT > 0 && banner) {
        ctx.globalAlpha = clamp(bannerT * 2, 0, 1);
        ctx.font = 'bold 34px ui-rounded, sans-serif'; ctx.textAlign = 'center';
        ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.7)';
        ctx.strokeText(banner, W / 2, H * 0.36); ctx.fillStyle = '#ffe066'; ctx.fillText(banner, W / 2, H * 0.36);
        ctx.globalAlpha = 1;
      }
      if (paused) {
        ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 48px ui-rounded, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('Paused', W / 2, H / 2 - 10);
        ctx.font = '18px ui-rounded, sans-serif'; ctx.fillText('Press P to keep going', W / 2, H / 2 + 34);
      }
    }

    function draw() {
      const dpr = window.devicePixelRatio || 1;
      const cw = canvas.clientWidth, ch = canvas.clientHeight;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }
      const s = Math.min(cw / W, ch / H);
      view = { s, ox: (cw - W * s) / 2, oy: (ch - H * s) / 2 };
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#120a05';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const sx = shake > 0 ? rnd(-6, 6) * shake * 2 : 0, sy = shake > 0 ? rnd(-6, 6) * shake * 2 : 0;
      ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (view.ox + sx * s), dpr * (view.oy + sy * s));
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
      drawBackground();
      // fire jet warnings
      for (const w of warns) {
        ctx.fillStyle = `rgba(255, 60, 20, ${0.18 + 0.18 * Math.sin(t * 30)})`;
        if (w.horiz) ctx.fillRect(0, w.pos - 12, W, 24); else ctx.fillRect(w.pos - 12, 0, 24, H);
        ctx.fillStyle = '#ffdd55'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (w.horiz) ctx.fillText('⚠', w.fromStart ? 20 : W - 20, w.pos); else ctx.fillText('⚠', w.pos, w.fromStart ? 20 : H - 20);
      }
      drawEmitter();
      for (const r of rings) {
        ctx.strokeStyle = 'rgba(160, 240, 255, .85)'; ctx.lineWidth = 10;
        ctx.shadowColor = '#7ae8ff'; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.rad, r.gap + r.gapW / 2, r.gap - r.gapW / 2 + Math.PI * 2); ctx.stroke();
        ctx.shadowBlur = 0;
      }
      for (const sh of shots) drawShot(sh);
      // player
      if (popT >= 0) {
        if (popT < 0.15) drawKernel(px, py, 1 + popT * 4);
        else drawPopcorn(px, py, Math.min(1.6, 0.6 + popT * 3));
        if (popT > 0.1) {
          ctx.font = 'bold 54px ui-rounded, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 8; ctx.strokeStyle = '#a2470e'; ctx.strokeText('POP!', px, py - 60);
          ctx.fillStyle = '#fff'; ctx.fillText('POP!', px, py - 60);
        }
      } else if (playing || clearT >= 0) {
        if (!(inv > 0 && Math.floor(inv * 12) % 2)) drawKernel(px, py, 1);
        if (shieldT > 0) {
          ctx.strokeStyle = `rgba(120, 220, 255, ${shieldT < 0.5 ? 0.4 + 0.4 * Math.sin(t * 40) : 0.9})`; ctx.lineWidth = 4;
          ctx.fillStyle = 'rgba(120, 220, 255, .18)';
          ctx.beginPath(); ctx.arc(px, py, PR + 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        if (save.ability === 'throw' && held) {
          ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.setLineDash([6, 8]); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + aimX * 160, py + aimY * 160); ctx.stroke(); ctx.setLineDash([]);
        }
        if (save.ability === 'heal' && cd <= 0) {
          ctx.strokeStyle = 'rgba(120, 255, 140, .18)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(px, py, 90, 0, Math.PI * 2); ctx.stroke();
        }
      }
      for (const b of bits) {
        ctx.globalAlpha = clamp(b.life / b.max, 0, 1);
        ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      if (playing) drawHud();
    }

    // ---------- loop ----------
    let raf = 0;
    let last = performance.now();
    function frame(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (playing && !paused) update(dt);
      if (playing || popT >= 0 || clearT >= 0) draw();
      else drawIdle(now / 1000);
      raf = requestAnimationFrame(frame);
    }
    // behind the menu: kernels bouncing in a pan
    const idle = Array.from({ length: 14 }, () => ({ x: rnd(0, W), y: rnd(0, H), vx: rnd(-60, 60), vy: rnd(-60, 60), popped: Math.random() < 0.4 }));
    function drawIdle(time: number) {
      const dpr = window.devicePixelRatio || 1;
      const cw = canvas.clientWidth, ch = canvas.clientHeight;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
      const s = Math.max(cw / W, ch / H);
      ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (cw - W * s) / 2, dpr * (ch - H * s) / 2);
      ctx.fillStyle = '#2a1a0e'; ctx.fillRect(0, 0, W, H);
      for (const k of idle) {
        k.x += k.vx / 60; k.y += k.vy / 60;
        if (k.x < 0 || k.x > W) k.vx = -k.vx;
        if (k.y < 0 || k.y > H) k.vy = -k.vy;
        if (k.popped) drawPopcorn(k.x, k.y, 1.2); else { aimX = Math.sin(time + k.x); aimY = 0; drawKernel(k.x, k.y, 1.4); }
      }
    }
    raf = requestAnimationFrame(frame);

    // dev test helpers
    if (import.meta.env.DEV) {
      (window as unknown as { __pc: unknown }).__pc = {
        start, get state() { return { t, hp, melting, playing, popT, clearT, shots: shots.length, rings: rings.length, cd, shieldT, held: !!held, score, px, py, emStun }; },
        skip(sec: number) { t += sec; },
        heal() { hp = MAX_HP; },
        god(on = true) { inv = on ? 9999 : 0; },
        use: useAbility,
        near() { shot(px + 30, py, 0, 0, 8, 'blob', '#ffd84a'); shot(px - 30, py, 0, 0, 8, 'blob', '#ffd84a'); },
        save,
      };
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      void audio?.close();
    };
  },
};

export default game;
