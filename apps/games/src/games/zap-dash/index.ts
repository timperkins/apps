// Zap Dash: an original platformer. Zip is a little spark who runs, jumps, wall jumps and
// ZAP DASHES through 4 worlds (8 levels) to beat King Glorp. All art is drawn in code.
import './style.css';
import type { GameModule } from '../types';
import { LEVELS, WORLDS, ROWS, TILE, buildLevel, type BuiltLevel, type ThemeId } from './levels';
import { isMuted, play, setMuted, startMusic, stopMusic, unlockAudio } from './audio';
import { recordBest, recordStat } from '../../hub/account';
import { nameTag, together } from '../../net/together';
import { advanced, gameEvent, modOn, offerCards, perk, type Card } from '../../hub/mods/state';
import { roundOver } from '../../hub/ocoins';

// Advanced mode: pick one of these after every level
const CARDS: Card[] = [
  { id: 'heart', icon: '❤️', name: 'One more heart', note: 'You have one more heart.', max: 3 },
  { id: 'airjump', icon: '🪽', name: 'Air jump', note: 'Jump one more time in the air.', max: 2 },
  { id: 'dash', icon: '⚡', name: 'Longer dash', note: 'Your zap dash goes farther.', max: 3 },
  { id: 'speed', icon: '👟', name: 'Fast shoes', note: 'Run faster.', max: 3 },
  { id: 'magnet', icon: '🧲', name: 'Bolt magnet', note: 'Bolts fly to you.', max: 2 },
  { id: 'heal', icon: '💚', name: 'Battery', note: 'Every 4 baddies you zap or squish give a heart back.', max: 2 },
];

const T = TILE;
const STEP = 1 / 120;
// feel
const GRAV = 1900;
const FALL_MAX = 900;
const RUN = 230;
const ACC_G = 2100;
const ACC_A = 1350;
const FRIC = 2600;
const JUMP_V = 640;
const JUMP_CUT = 0.45;
const COYOTE = 0.1;
const BUFFER = 0.13;
const WALL_SLIDE = 120;
const WJ_VX = 270;
const WJ_VY = 610;
const WJ_LOCK = 0.16;
const DASH_V = 580;
const DASH_T = 0.15;
const SPRING_V = 1000;
const PW = 20;
const PH = 26;
const SAVE_KEY = 'zap-dash-save-v1';
const GAME_ID = 'zap-dash';
/** What friends see of you: level, where, which way, running step, and 1 ground, 2 dash, 4 knocked out. */
interface Seen { l: number; x: number; y: number; f: number; r: number; vy: number; m: number }

type Screen = 'title' | 'map' | 'play' | 'pause' | 'clear' | 'end';

interface Theme {
  sky: [string, string];
  far: string;
  mid: string;
  ground: string;
  dark: string;
  top: string;
  topHi: string;
  plat: string;
}
const THEMES: Record<ThemeId, Theme> = {
  hills: { sky: ['#5ec4ff', '#d9f5ff'], far: '#a9dfa0', mid: '#72c264', ground: '#a06f42', dark: '#7a5230', top: '#55c943', topHi: '#93f06c', plat: '#c98a4b' },
  caves: { sky: ['#120a26', '#2e1c4f'], far: '#251a40', mid: '#33275a', ground: '#4b3f70', dark: '#30274e', top: '#6fe3ff', topHi: '#d0f8ff', plat: '#8a7bb8' },
  magma: { sky: ['#1e0606', '#5a1a0e'], far: '#3a130e', mid: '#521d12', ground: '#4d3d3b', dark: '#2e2322', top: '#ff7a2a', topHi: '#ffd04a', plat: '#80706c' },
  sky: { sky: ['#2346b8', '#a9cfff'], far: '#e8f1ff', mid: '#c4d8ff', ground: '#8d93bd', dark: '#666c98', top: '#ffffff', topHi: '#ffffff', plat: '#f0c24a' },
};

interface Body {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  onGround: boolean;
}
interface Plat {
  x: number;
  y: number;
  w: number;
  h: number;
  ox: number;
  oy: number;
  axis: 'x' | 'y';
  range: number;
  t: number;
  dx: number;
  dy: number;
}
type EKind = 'g' | 'b' | 's' | 'h' | 't' | 'K';
interface Enemy extends Body {
  kind: EKind;
  dir: number;
  t: number;
  ox: number;
  oy: number;
  dying: number;
  hp: number;
  flash: number;
  /** Seconds it can't be hit again after its shield broke. */
  safe: number;
  state: string;
  stateT: number;
  lands: number;
}
interface Shot {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  life: number;
  wave: boolean;
}
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  color: string;
  g: number;
  glow: boolean;
}
interface FloatText {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
}
interface LevelSave {
  stars: boolean[];
  bolts: number;
  time: number;
}
interface Save {
  unlocked: number;
  levels: Record<string, LevelSave>;
  beatBoss: boolean;
}

function loadSave(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') as Save | null;
    if (s && typeof s.unlocked === 'number') return { unlocked: s.unlocked, levels: s.levels || {}, beatBoss: !!s.beatBoss };
  } catch {
    /* fresh */
  }
  return { unlocked: 1, levels: {}, beatBoss: false };
}
function writeSave(s: Save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const approach = (v: number, target: number, d: number) => (v < target ? Math.min(v + d, target) : Math.max(v - d, target));
const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const hash = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const fmtTime = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const SOLID = new Set(['#', 'X', '?', 'U', 'B']);

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="zd">
      <canvas class="zd-canvas"></canvas>
      <div class="zd-hud" hidden>
        <div class="zd-hearts"></div>
        <div class="zd-bolts"></div>
        <div class="zd-stars"></div>
        <div class="zd-time"></div>
      </div>
      <div class="zd-top">
        <button data-b="pause" title="Pause" hidden>❚❚</button>
        <button data-b="mute" title="Sound"></button>
        <button data-b="exit" title="Back to games">✕</button>
      </div>
      <div class="zd-touch" hidden>
        <div class="zd-pad-l"><button data-k="left">◀</button><button data-k="right">▶</button></div>
        <div class="zd-pad-r"><button data-k="dash" class="zd-dashbtn">⚡</button><button data-k="jump" class="zd-jumpbtn">▲</button></div>
      </div>
      <div class="zd-banner" hidden></div>
      <div class="zd-overlay"></div>
    </div>`;
    const wrap = root.querySelector<HTMLElement>('.zd')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.zd-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const hud = root.querySelector<HTMLElement>('.zd-hud')!;
    const heartsEl = root.querySelector<HTMLElement>('.zd-hearts')!;
    const boltsEl = root.querySelector<HTMLElement>('.zd-bolts')!;
    const starsEl = root.querySelector<HTMLElement>('.zd-stars')!;
    const timeEl = root.querySelector<HTMLElement>('.zd-time')!;
    const overlay = root.querySelector<HTMLElement>('.zd-overlay')!;
    const banner = root.querySelector<HTMLElement>('.zd-banner')!;
    const touchEl = root.querySelector<HTMLElement>('.zd-touch')!;
    const muteBtn = root.querySelector<HTMLButtonElement>('[data-b="mute"]')!;
    const pauseBtn = root.querySelector<HTMLButtonElement>('[data-b="pause"]')!;

    let save = loadSave();
    let screen: Screen = 'title';
    let stopped = false;
    let raf = 0;
    let clock = 0;

    // ---------- input ----------
    const keys = { left: false, right: false, up: false, down: false, jump: false, dash: false };
    const touch = { left: false, right: false, jump: false, dash: false };
    let jumpBuf = 0;
    let dashBuf = 0;
    const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    let showTouch = isTouch;

    function keyName(e: KeyboardEvent): keyof typeof keys | null {
      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
          return 'left';
        case 'ArrowRight':
        case 'KeyD':
          return 'right';
        case 'ArrowUp':
        case 'KeyW':
          return 'up';
        case 'ArrowDown':
        case 'KeyS':
          return 'down';
        case 'Space':
        case 'KeyK':
          return 'jump';
        case 'KeyZ':
        case 'KeyX':
        case 'ShiftLeft':
        case 'ShiftRight':
        case 'KeyJ':
        case 'KeyL':
          return 'dash';
      }
      return null;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      unlockAudio();
      const k = keyName(e);
      if (screen === 'play') {
        if (k) e.preventDefault();
        if (e.code === 'Escape' || e.code === 'KeyP') return pause();
        if (k && !e.repeat) {
          if (k === 'jump' || k === 'up') jumpBuf = BUFFER;
          if (k === 'dash') dashBuf = 0.1;
        }
        if (k) keys[k] = true;
        return;
      }
      if (screen === 'pause' && (e.code === 'Escape' || e.code === 'KeyP')) return resume();
      if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
        const b = overlay.querySelector<HTMLButtonElement>('.zd-primary');
        if (b) {
          e.preventDefault();
          b.click();
        }
      }
      if (k) keys[k] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = keyName(e);
      if (k) keys[k] = false;
    };
    addEventListener('keydown', onKeyDown);
    addEventListener('keyup', onKeyUp);

    touchEl.querySelectorAll<HTMLButtonElement>('[data-k]').forEach((b) => {
      const k = b.dataset.k as keyof typeof touch;
      const down = (e: PointerEvent) => {
        e.preventDefault();
        unlockAudio();
        b.setPointerCapture?.(e.pointerId);
        touch[k] = true;
        b.classList.add('on');
        if (k === 'jump') jumpBuf = BUFFER;
        if (k === 'dash') dashBuf = 0.1;
      };
      const up = () => {
        touch[k] = false;
        b.classList.remove('on');
      };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('lostpointercapture', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    });
    const onFirstTouch = () => {
      if (!showTouch) {
        showTouch = true;
        touchEl.hidden = screen !== 'play';
      }
    };
    wrap.addEventListener('touchstart', onFirstTouch, { passive: true });

    const left = () => keys.left || touch.left;
    const right = () => keys.right || touch.right;
    const jumpHeld = () => keys.jump || keys.up || touch.jump;

    // ---------- canvas sizing ----------
    let cw = 0;
    let ch = 0;
    let scale = 1;
    let viewW = 0;
    let viewH = 0;
    function resize() {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      cw = Math.max(1, Math.floor(wrap.clientWidth * dpr));
      ch = Math.max(1, Math.floor(wrap.clientHeight * dpr));
      canvas.width = cw;
      canvas.height = ch;
      scale = Math.min(ch / (ROWS * T), cw / (13 * T));
      viewW = cw / scale;
      viewH = ch / scale;
    }
    resize();
    addEventListener('resize', resize);

    // ---------- level state ----------
    let lvlIdx = 0;
    let L: BuiltLevel = buildLevel(LEVELS[0]);
    let grid: string[][] = L.grid;
    let theme: Theme = THEMES.hills;
    const P = {
      x: 0,
      y: 0,
      w: PW,
      h: PH,
      vx: 0,
      vy: 0,
      onGround: false,
      face: 1,
      coyote: 0,
      wall: 0,
      wallCoyote: 0,
      lastWall: 0,
      wallLock: 0,
      cut: false,
      dashT: 0,
      dashX: 0,
      dashY: 0,
      canDash: true,
      afterDash: 0,
      invuln: 0,
      hp: 3,
      sx: 1,
      sy: 1,
      dead: 0,
      runT: 0,
      blink: 2,
      plat: null as Plat | null,
      won: 0,
    };
    let plats: Plat[] = [];
    let enemies: Enemy[] = [];
    let shots: Shot[] = [];
    let parts: Particle[] = [];
    let texts: FloatText[] = [];
    let trail: { x: number; y: number; life: number; face: number }[] = [];
    let crumbles = new Map<number, { t: number; gone: boolean }>();
    let bumps = new Map<number, number>();
    let springs = new Map<number, number>();
    let starCols: number[] = [];
    let starsGot: boolean[] = [false, false, false];
    let bolts = 0;
    let boltsTotal = 0;
    let lvlTime = 0;
    let deaths = 0;
    /** Knocked out this many times since the last checkpoint. After STUCK_AFTER, every try gets one free bounce. */
    let stuck = 0, bounced = false;
    const STUCK_AFTER = 5;
    let checkpoint = { x: 0, y: 0 };
    let activeChecks = new Set<number>();
    let flagCol = -1;
    let camX = 0;
    let camY = 0;
    let shake = 0;
    let freeze = 0;
    let combo = 0;
    let acc = 0;
    let arenaC0 = -1;
    let boss: Enemy | null = null;
    let bossOn = false;
    let bossIntro = 0;
    let bossDone = false;
    let flash = 0;

    const tile = (c: number, r: number) => (c < 0 || c >= L.w ? '#' : r < 0 || r >= ROWS ? '.' : grid[r][c]);
    const solid = (c: number, r: number) => SOLID.has(tile(c, r));

    function loadLevel(i: number) {
      lvlIdx = i;
      const def = LEVELS[i];
      L = buildLevel(def);
      grid = L.grid;
      theme = THEMES[def.theme];
      plats = [];
      enemies = [];
      shots = [];
      parts = [];
      texts = [];
      trail = [];
      crumbles = new Map();
      bumps = new Map();
      springs = new Map();
      starCols = [];
      starsGot = [false, false, false];
      bolts = 0;
      boltsTotal = 0;
      lvlTime = 0;
      deaths = 0;
      stuck = 0;
      activeChecks = new Set();
      flagCol = -1;
      arenaC0 = -1;
      boss = null;
      bossOn = false;
      bossDone = false;
      bossIntro = 0;
      combo = 0;
      for (let c = 0; c < L.w; c++)
        for (let r = 0; r < ROWS; r++) {
          const k = grid[r][c];
          const x = c * T;
          const y = r * T;
          if (k === 'P') {
            checkpoint = { x: x + 6, y: y + T - PH };
            grid[r][c] = '.';
          } else if (k === 'o') boltsTotal++;
          else if (k === '?') boltsTotal += 3;
          else if (k === '*') starCols.push(c);
          else if (k === 'F') flagCol = c;
          else if (k === 'M' || k === 'V') {
            const axis = k === 'M' ? 'x' : 'y';
            plats.push({ x: x - T, y: y + 8, w: T * 3, h: 14, ox: x - T, oy: y + 8, axis, range: axis === 'x' ? T * 5 : T * 3, t: Math.random() * 6, dx: 0, dy: 0 });
            grid[r][c] = '.';
          } else if ('gbshtK'.includes(k)) {
            spawnEnemy(k as EKind, x, y);
            grid[r][c] = '.';
          }
        }
      starCols.sort((a, b) => a - b);
      P.hp = maxHp();
      respawn(true);
      camX = clamp(P.x - viewW * 0.35, 0, Math.max(0, L.w * T - viewW));
      camY = targetCamY();
      startMusic(def.theme);
      updateHud();
    }

    const bossHp = () => (advanced() ? 5 : 3);
    function spawnEnemy(kind: EKind, x: number, y: number) {
      const size: Record<EKind, [number, number]> = { g: [26, 22], b: [26, 20], s: [28, 24], h: [24, 22], t: [28, 28], K: [100, 84] };
      const [w, h] = size[kind];
      const e: Enemy = {
        kind,
        x: x + (T - w) / 2,
        y: y + T - h,
        w,
        h,
        vx: 0,
        vy: 0,
        onGround: false,
        dir: -1,
        t: Math.random() * 5,
        ox: x + (T - w) / 2,
        oy: y + T - h,
        dying: 0,
        hp: kind === 'K' ? bossHp() : advanced() && Math.random() < 0.3 ? 2 : 1,
        safe: 0,
        flash: 0,
        state: 'idle',
        stateT: 1.5,
        lands: 0,
      };
      if (kind === 'K') {
        boss = e;
        arenaC0 = Math.floor(x / T) - 14;
      }
      enemies.push(e);
    }

    function respawn(fresh: boolean) {
      P.x = checkpoint.x;
      P.y = checkpoint.y;
      P.vx = 0;
      P.vy = 0;
      P.dead = 0;
      bounced = false;
      P.dashT = 0;
      P.canDash = true;
      P.invuln = fresh ? 0 : 1;
      P.hp = maxHp();
      P.face = 1;
      P.plat = null;
      P.won = 0;
      P.sx = 0.6;
      P.sy = 1.4;
      shots = [];
      if (boss && bossOn && !bossDone) {
        // the fight starts over
        bossOn = false;
        boss.hp = bossHp();
        boss.x = boss.ox;
        boss.y = boss.oy;
        boss.vx = boss.vy = 0;
        boss.state = 'idle';
        boss.stateT = 1.5;
        boss.dying = 0;
        enemies = enemies.filter((e) => e === boss || e.ox < arenaC0 * T);
        for (let r = 0; r < ROWS - 3; r++) if (grid[r][arenaC0] === 'B') grid[r][arenaC0] = '.';
        startMusic(LEVELS[lvlIdx].theme);
      }
      burst(P.x + PW / 2, P.y + PH / 2, 14, '#fff6a0', 180, true);
    }

    // ---------- effects ----------
    function burst(x: number, y: number, n: number, color: string, speed: number, glow = false, g = 0) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = speed * rand(0.3, 1);
        parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.3, 0.7), max: 0.7, r: rand(2, 4.5), color, g, glow });
      }
    }
    function dust(x: number, y: number, n: number, dir = 0) {
      for (let i = 0; i < n; i++)
        parts.push({ x: x + rand(-8, 8), y, vx: rand(-60, 60) + dir * 40, vy: rand(-80, -10), life: rand(0.25, 0.5), max: 0.5, r: rand(2.5, 5), color: 'rgba(240,235,220,.8)', g: 200, glow: false });
    }
    function floatText(x: number, y: number, text: string, color = '#fff') {
      texts.push({ x, y, text, life: 1, color });
    }
    function addShake(s: number) {
      shake = Math.max(shake, s);
    }
    function showBanner(text: string, ms = 1800) {
      banner.textContent = text;
      banner.hidden = false;
      banner.classList.remove('pop');
      void banner.offsetWidth;
      banner.classList.add('pop');
      window.setTimeout(() => {
        if (banner.textContent === text) banner.hidden = true;
      }, ms);
    }

    // ---------- physics helpers ----------
    /** Moves a body sideways, stopping at walls. Returns the wall side hit (0 if none). */
    function moveX(b: Body, dx: number): number {
      b.x += dx;
      const r0 = Math.floor(b.y / T);
      const r1 = Math.floor((b.y + b.h - 0.01) / T);
      if (dx > 0) {
        const c = Math.floor((b.x + b.w) / T);
        for (let r = r0; r <= r1; r++)
          if (solid(c, r)) {
            b.x = c * T - b.w;
            return 1;
          }
      } else if (dx < 0) {
        const c = Math.floor(b.x / T);
        for (let r = r0; r <= r1; r++)
          if (solid(c, r)) {
            b.x = (c + 1) * T;
            return -1;
          }
      }
      return 0;
    }
    /** Moves a body up or down. Returns the tile hit (floor or ceiling) or null. */
    function moveY(b: Body, dy: number): { c: number; r: number; k: string; floor: boolean } | null {
      const prevBottom = b.y + b.h;
      b.y += dy;
      const c0 = Math.floor(b.x / T);
      const c1 = Math.floor((b.x + b.w - 0.01) / T);
      if (dy > 0) {
        const r = Math.floor((b.y + b.h) / T);
        let hit: { c: number; r: number; k: string; floor: boolean } | null = null;
        for (let c = c0; c <= c1; c++) {
          const k = tile(c, r);
          if (SOLID.has(k) || (k === '=' && prevBottom <= r * T + 0.5)) {
            if (!hit || k === 'S') hit = { c, r, k, floor: true };
          }
        }
        if (hit) {
          b.y = r * T - b.h;
          return hit;
        }
      } else if (dy < 0) {
        const r = Math.floor(b.y / T);
        let hit: { c: number; r: number; k: string; floor: boolean } | null = null;
        let best = 1e9;
        const mid = b.x + b.w / 2;
        for (let c = c0; c <= c1; c++)
          if (solid(c, r)) {
            const d = Math.abs(c * T + T / 2 - mid);
            if (d < best) {
              best = d;
              hit = { c, r, k: tile(c, r), floor: false };
            }
          }
        if (hit) {
          b.y = (r + 1) * T;
          return hit;
        }
      }
      return null;
    }
    function platLand(b: Body, prevBottom: number): Plat | null {
      if (b.vy < 0) return null;
      for (const p of plats) {
        if (b.x + b.w > p.x + 2 && b.x < p.x + p.w - 2 && prevBottom <= p.y + 1 + Math.max(0, p.dy) && b.y + b.h >= p.y) {
          b.y = p.y - b.h;
          return p;
        }
      }
      return null;
    }

    // ---------- the player ----------
    let airJumps = 0, kos = 0;
    const maxHp = () => 3 + perk('heart');
    function hurt(fromX: number) {
      if (modOn('god') || P.invuln > 0 || P.dead > 0 || P.won > 0) return;
      P.hp--;
      play('hurt');
      addShake(8);
      freeze = 0.08;
      flash = 0.15;
      burst(P.x + PW / 2, P.y + PH / 2, 12, '#ff6a6a', 220, true);
      if (P.hp <= 0) return die();
      P.invuln = 1.3;
      P.dashT = 0;
      const dir = P.x + PW / 2 < fromX ? -1 : 1;
      P.vx = dir * 240;
      P.vy = -380;
      updateHud();
    }
    function die() {
      if (P.dead > 0) return;
      if (modOn('god')) {
        // bounce back out of pits and lava
        P.vy = -1000; P.cut = true; P.canDash = true; P.dashT = 0;
        play('spring');
        return;
      }
      if (stuck >= STUCK_AFTER && !bounced) {
        // the same spot over and over: a lucky bounce back out
        bounced = true;
        P.hp = Math.max(1, P.hp); P.invuln = 1.5;
        P.y = Math.min(P.y, ROWS * T + 30); // back above the line that counts as fallen
        P.vy = -1000; P.cut = true; P.canDash = true; P.dashT = 0;
        floatText(P.x + PW / 2, P.y - 20, 'LUCKY BOUNCE!', '#7dff8a');
        play('spring');
        updateHud();
        return;
      }
      stuck++;
      P.dead = 1.1;
      P.hp = 0;
      deaths++;
      play('hurt');
      addShake(10);
      burst(P.x + PW / 2, P.y + PH / 2, 30, '#ffe14a', 320, true);
      burst(P.x + PW / 2, P.y + PH / 2, 16, '#7af0ff', 220, true);
      updateHud();
    }
    function stompBounce() {
      P.vy = jumpHeld() ? -640 : -430;
      P.cut = !jumpHeld();
      P.canDash = true;
      P.sx = 1.3;
      P.sy = 0.7;
    }
    function award(x: number, y: number, kind: string) {
      combo++;
      const pts = Math.min(combo, 8);
      floatText(x, y, combo > 1 ? `${kind} x${pts}!` : kind, combo > 2 ? '#ffd23a' : '#fff');
    }

    function updatePlayer(dt: number) {
      if (P.won > 0) {
        P.won += dt;
        P.vx = approach(P.vx, 0, FRIC * dt);
        P.vy = Math.min(P.vy + GRAV * dt, FALL_MAX);
        moveX(P, P.vx * dt);
        const h = moveY(P, P.vy * dt);
        if (h?.floor) P.vy = 0;
        if (Math.random() < dt * 8) {
          const fx = camX + rand(0.1, 0.9) * viewW;
          const fy = camY + rand(0.1, 0.5) * viewH;
          burst(fx, fy, 26, ['#ffd23a', '#7af0ff', '#ff7ad9', '#9dff7a'][Math.floor(Math.random() * 4)], 260, true, 120);
        }
        return;
      }
      if (P.dead > 0) {
        P.dead -= dt;
        if (P.dead <= 0) respawn(false);
        return;
      }
      lvlTime += dt;
      P.invuln = Math.max(0, P.invuln - dt);
      P.wallLock = Math.max(0, P.wallLock - dt);
      P.afterDash = Math.max(0, P.afterDash - dt);
      jumpBuf = Math.max(0, jumpBuf - dt);
      dashBuf = Math.max(0, dashBuf - dt);
      const move = (right() ? 1 : 0) - (left() ? 1 : 0);
      const upDown = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);

      // moving platforms carry you
      if (P.plat) {
        moveX(P, P.plat.dx);
        P.y += P.plat.dy;
      }

      // start a dash
      if (dashBuf > 0 && (P.canDash || modOn('dashes')) && P.dashT <= 0) {
        dashBuf = 0;
        let dx = move;
        let dy = upDown;
        if (!dx && !dy) dx = P.face;
        const len = Math.hypot(dx, dy);
        P.dashX = dx / len;
        P.dashY = dy / len;
        P.dashT = DASH_T * (1 + perk('dash') * 0.18);
        P.canDash = false;
        P.plat = null;
        freeze = 0.04;
        addShake(4);
        play('dash');
        burst(P.x + PW / 2, P.y + PH / 2, 12, '#9ff4ff', 200, true);
        if (dx) P.face = Math.sign(dx);
      }

      if (P.dashT > 0) {
        P.dashT -= dt;
        P.vx = P.dashX * DASH_V;
        P.vy = P.dashY * DASH_V;
        if (Math.random() < 0.7) parts.push({ x: P.x + PW / 2 + rand(-6, 6), y: P.y + PH / 2 + rand(-6, 6), vx: rand(-30, 30), vy: rand(-30, 30), life: 0.3, max: 0.3, r: rand(2, 4), color: '#bff8ff', g: 0, glow: true });
        if (P.dashT <= 0) {
          P.afterDash = 0.08;
          P.vx *= 0.55;
          if (P.vy < 0) P.vy *= 0.45;
        }
      } else {
        const target = P.wallLock > 0 ? P.vx : move * RUN * (1 + perk('speed') * 0.1) * (modOn('fast') ? 1.5 : 1);
        const a = P.onGround ? (move ? ACC_G : FRIC) : ACC_A;
        if (P.wallLock <= 0) P.vx = approach(P.vx, target, a * dt);
        if (move) P.face = move;
        // gravity, with a short floaty top of the jump
        const g = Math.abs(P.vy) < 60 && jumpHeld() ? GRAV * 0.6 : GRAV * (modOn('moon') ? 0.6 : 1);
        P.vy = Math.min(P.vy + g * dt * (P.vy > 0 ? 1.1 : 1), FALL_MAX);
        if (!jumpHeld() && P.vy < 0 && !P.cut) {
          P.vy *= JUMP_CUT;
          P.cut = true;
        }
        // wall slide
        if (!P.onGround && P.wall && move === P.wall && P.vy > WALL_SLIDE) {
          P.vy = WALL_SLIDE;
          if (Math.random() < 0.3) dust(P.x + (P.wall > 0 ? PW : 0), P.y + PH * 0.6, 1);
        }
        // jumps
        if (jumpBuf > 0) {
          if (P.coyote > 0) {
            jumpBuf = 0;
            P.vy = -JUMP_V;
            P.cut = false;
            P.coyote = 0;
            P.onGround = false;
            P.plat = null;
            P.sx = 0.7;
            P.sy = 1.35;
            play('jump');
            dust(P.x + PW / 2, P.y + PH, 5);
          } else if (P.wallCoyote > 0 && P.wall) {
            jumpBuf = 0;
            P.vy = -WJ_VY;
            P.vx = -P.wall * WJ_VX;
            P.face = -P.wall;
            P.wallLock = WJ_LOCK;
            P.cut = false;
            P.wallCoyote = 0;
            P.sx = 0.7;
            P.sy = 1.3;
            play('walljump');
            dust(P.x + (P.wall > 0 ? PW : 0), P.y + PH / 2, 6, -P.wall);
          } else if (airJumps < perk('airjump') + (modOn('airjumps') ? 99 : 0)) {
            airJumps++;
            jumpBuf = 0;
            P.vy = -JUMP_V * 0.95;
            P.cut = false;
            P.sx = 0.7;
            P.sy = 1.3;
            play('jump');
            burst(P.x + PW / 2, P.y + PH, 8, '#9ff4ff', 120, true);
          }
        }
      }

      // move and collide
      const wasGround = P.onGround;
      const fallSpeed = P.vy;
      const sideHit = moveX(P, P.vx * dt);
      if (sideHit && P.dashT <= 0) P.vx = 0;
      const prevBottom = P.y + P.h;
      const hit = moveY(P, P.vy * dt);
      P.onGround = false;
      if (hit && hit.floor) {
        if (hit.k === 'S') {
          P.vy = -SPRING_V;
          P.cut = true;
          P.canDash = true;
          P.dashT = 0;
          springs.set(hit.r * L.w + hit.c, 0.3);
          play('spring');
          P.sx = 0.6;
          P.sy = 1.5;
          dust(P.x + PW / 2, P.y + PH, 8);
        } else {
          P.onGround = true;
          if (P.vy > 0 || P.dashT > 0) {
            if (P.dashY > 0 && P.dashT > 0) P.dashT = 0;
            P.vy = 0;
          }
          if (hit.k === 'X') startCrumble(hit.c, hit.r);
          // also crumble the block under the other foot
          const c2 = Math.floor((P.x + PW - 0.01) / T);
          if (tile(c2, hit.r) === 'X') startCrumble(c2, hit.r);
        }
      } else if (hit && !hit.floor) {
        if (P.vy < 0) {
          if (hit.k === '?') bumpBlock(hit.c, hit.r);
          else play('bump');
          P.vy = 30;
          if (P.dashT > 0) P.dashT = 0;
        }
      }
      if (!P.onGround) {
        const p = platLand(P, prevBottom);
        if (p) {
          P.onGround = true;
          P.vy = 0;
          P.plat = p;
          if (P.dashT > 0 && P.dashY > 0) P.dashT = 0;
        } else P.plat = null;
      } else P.plat = null;
      if (P.onGround) {
        if (!wasGround && fallSpeed > 300) {
          P.sx = 1.35;
          P.sy = 0.7;
          play('land');
          dust(P.x + PW / 2, P.y + PH, 6);
        }
        P.coyote = COYOTE;
        airJumps = 0;
        P.canDash = P.dashT <= 0 ? true : P.canDash;
        combo = 0;
      } else P.coyote = Math.max(0, P.coyote - dt);

      // walls next to you
      P.wall = 0;
      if (!P.onGround) {
        const r0 = Math.floor((P.y + 4) / T);
        const r1 = Math.floor((P.y + PH - 4) / T);
        for (let r = r0; r <= r1; r++) {
          if (solid(Math.floor((P.x + PW + 2) / T), r)) P.wall = 1;
          if (solid(Math.floor((P.x - 2) / T), r)) P.wall = -1;
        }
      }
      if (P.wall) {
        P.wallCoyote = 0.1;
        P.lastWall = P.wall;
      } else P.wallCoyote = Math.max(0, P.wallCoyote - dt);
      if (!P.wall && P.wallCoyote > 0) P.wall = P.lastWall;

      // keep inside the level
      if (P.x < 0) {
        P.x = 0;
        P.vx = Math.max(0, P.vx);
      }
      if (P.x + PW > L.w * T) P.x = L.w * T - PW;

      // squash back to normal
      P.sx += (1 - P.sx) * Math.min(1, dt * 12);
      P.sy += (1 - P.sy) * Math.min(1, dt * 12);
      if (P.onGround && Math.abs(P.vx) > 20) {
        P.runT += dt * Math.abs(P.vx) / 18;
        if (Math.random() < dt * 6) dust(P.x + PW / 2, P.y + PH, 1, -Math.sign(P.vx));
      }
      P.blink -= dt;
      if (P.blink < -0.12) P.blink = rand(1.5, 4);

      // dash trail
      if (P.dashT > 0 || P.afterDash > 0) trail.push({ x: P.x, y: P.y, life: 0.25, face: P.face });

      // falling out of the world
      if (P.y > ROWS * T + 60) return die();

      touchTiles();
    }

    function startCrumble(c: number, r: number) {
      const i = r * L.w + c;
      if (!crumbles.has(i)) {
        crumbles.set(i, { t: 0.45, gone: false });
        play('crumble');
      }
    }
    function bumpBlock(c: number, r: number) {
      grid[r][c] = 'U';
      bumps.set(r * L.w + c, 0.2);
      play('bump');
      for (let i = 0; i < 3; i++) {
        bolts++;
        window.setTimeout(() => !stopped && play('bolt'), i * 90);
        parts.push({ x: c * T + T / 2, y: r * T, vx: (i - 1) * 60, vy: -380 - i * 40, life: 0.6, max: 0.6, r: 6, color: 'bolt', g: 1200, glow: false });
      }
      floatText(c * T + T / 2, r * T - 10, '+3', '#ffe14a');
      updateHud();
    }

    function touchTiles() {
      const c0 = Math.floor((P.x - 2) / T);
      const c1 = Math.floor((P.x + PW + 2) / T);
      const r0 = Math.floor((P.y - 2) / T);
      const r1 = Math.floor((P.y + PH + 1) / T);
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++) {
          const k = tile(c, r);
          if (k === 'o') {
            grid[r][c] = '.';
            bolts++;
            gameEvent('coin');
            play('bolt');
            burst(c * T + T / 2, r * T + T / 2, 6, '#ffe14a', 120, true);
            updateHud();
          } else if (k === '*') {
            grid[r][c] = '.';
            const si = starCols.indexOf(c);
            if (si >= 0) starsGot[si] = true;
            play('star');
            freeze = 0.1;
            addShake(3);
            burst(c * T + T / 2, r * T + T / 2, 30, '#fff27a', 300, true);
            floatText(c * T + T / 2, r * T, '★ STAR!', '#fff27a');
            updateHud();
          } else if (k === 'H') {
            grid[r][c] = '.';
            play('heart');
            if (P.hp < maxHp()) P.hp++;
            burst(c * T + T / 2, r * T + T / 2, 14, '#ff6a8a', 160, true);
            floatText(c * T + T / 2, r * T, P.hp >= maxHp() ? 'FULL!' : '+♥', '#ff8aa8');
            updateHud();
          } else if (k === 'S' && P.vy >= 0 && P.y + PH > r * T + 12 && P.x + PW > c * T + 3 && P.x < c * T + T - 3) {
            P.vy = -SPRING_V;
            P.y = Math.min(P.y, r * T + 12 - PH);
            P.cut = true;
            P.canDash = true;
            P.dashT = 0;
            P.onGround = false;
            P.coyote = 0;
            springs.set(r * L.w + c, 0.3);
            play('spring');
            P.sx = 0.6;
            P.sy = 1.5;
            dust(P.x + PW / 2, P.y + PH, 8);
          } else if (k === 'C' && !activeChecks.has(c)) {
            activeChecks.add(c);
            stuck = 0;
            checkpoint = { x: c * T + 6, y: r * T + T - PH };
            play('check');
            burst(c * T + T / 2, r * T, 20, '#7dff8a', 200, true);
            floatText(c * T + T / 2, r * T - 30, 'CHECKPOINT!', '#7dff8a');
            if (P.hp < maxHp()) {
              P.hp = maxHp();
              updateHud();
            }
          }
        }
      const reach = modOn('magnet') ? 5 : perk('magnet') * 2;
      if (reach) {
        const pc = Math.floor((P.x + PW / 2) / T), pr = Math.floor((P.y + PH / 2) / T);
        for (let r = pr - reach; r <= pr + reach; r++)
          for (let c = pc - reach; c <= pc + reach; c++)
            if (grid[r]?.[c] === 'o' && Math.hypot(r - pr, c - pc) <= reach) {
              grid[r][c] = '.';
              bolts++;
              gameEvent('coin');
              play('bolt');
              burst(c * T + T / 2, r * T + T / 2, 5, '#ffe14a', 120, true);
              updateHud();
            }
      }
      // spikes and lava use smaller boxes
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++) {
          const k = tile(c, r);
          if (k === '^' && overlap(P, { x: c * T + 4, y: r * T + 14, w: T - 8, h: T - 14 })) {
            hurt(c * T + T / 2);
            if (P.dead <= 0) P.vy = -520;
          } else if (k === 'L' && overlap(P, { x: c * T, y: r * T + 10, w: T, h: T - 10 })) {
            burst(P.x + PW / 2, P.y + PH, 20, '#ff9a2a', 260, true);
            die();
          }
        }
      // the goal flag
      if (flagCol >= 0 && P.x + PW > flagCol * T + 8 && P.x < flagCol * T + 24 && P.won === 0 && P.dead <= 0) win();
    }

    // ---------- enemies ----------
    function killEnemy(e: Enemy, how: 'stomp' | 'zap') {
      if (e.hp > 1 && !modOn('mega')) {
        // a tough one: the first hit only breaks its shield
        e.hp--;
        e.safe = 0.35;
        play('bump');
        freeze = 0.05;
        burst(e.x + e.w / 2, e.y + e.h / 2, 16, '#b98aff', 220, true);
        floatText(e.x + e.w / 2, e.y - 6, 'CRACK!', '#d9c2ff');
        if (how === 'zap') P.canDash = true;
        return;
      }
      gameEvent('ko');
      kos++;
      if (perk('heal') && kos % (perk('heal') > 1 ? 2 : 4) === 0 && P.hp < maxHp()) {
        P.hp++;
        floatText(P.x + PW / 2, P.y - 20, '+♥', '#ff8aa8');
        updateHud();
      }
      e.dying = 0.5;
      e.vy = -300;
      e.vx = how === 'zap' ? Math.sign(P.dashX || P.face) * 200 : 0;
      play(how === 'zap' ? 'zap' : 'stomp');
      addShake(how === 'zap' ? 6 : 4);
      freeze = 0.06;
      burst(e.x + e.w / 2, e.y + e.h / 2, 18, how === 'zap' ? '#9ff4ff' : '#c6ff8a', 240, true);
      award(e.x + e.w / 2, e.y - 6, how === 'zap' ? 'ZAP!' : 'SQUISH!');
      if (how === 'zap') P.canDash = true;
    }

    const foe = () => (advanced() ? 1.35 : 1) * (modOn('sleepy') ? 0.5 : 1);
    function updateEnemies(dt: number) {
      for (const e of enemies) {
        e.t += dt;
        e.flash = Math.max(0, e.flash - dt);
        e.safe = Math.max(0, e.safe - dt);
        if (e.dying > 0) {
          e.dying -= dt;
          e.vy += GRAV * dt;
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          continue;
        }
        // only wake up enemies near the screen
        if (e.kind !== 'K' && Math.abs(e.x - (camX + viewW / 2)) > viewW) continue;
        switch (e.kind) {
          case 'g':
          case 's': {
            const sp = (e.kind === 'g' ? 55 : 42) * foe();
            e.vx = e.dir * sp;
            e.vy = Math.min(e.vy + GRAV * dt, FALL_MAX);
            if (moveX(e, e.vx * dt)) e.dir *= -1;
            const h = moveY(e, e.vy * dt);
            e.onGround = !!h?.floor;
            if (e.onGround) {
              e.vy = 0;
              // turn at ledges
              const fx = e.dir > 0 ? e.x + e.w + 2 : e.x - 2;
              const below = tile(Math.floor(fx / T), Math.floor((e.y + e.h + 4) / T));
              if (!SOLID.has(below) && below !== '=') e.dir *= -1;
            }
            break;
          }
          case 'b':
            e.t += dt * (foe() - 1);
            e.x = e.ox + Math.sin(e.t * 1.1) * 70;
            e.y = e.oy - 10 + Math.sin(e.t * 2.6) * 18;
            e.dir = Math.cos(e.t * 1.1) > 0 ? 1 : -1;
            break;
          case 'h': {
            e.vy = Math.min(e.vy + GRAV * dt, FALL_MAX);
            if (e.onGround) {
              e.vx = approach(e.vx, 0, 900 * dt);
              e.stateT -= dt;
              if (e.stateT <= 0) {
                e.dir = P.x < e.x ? -1 : 1;
                e.vy = -560;
                e.vx = e.dir * 110;
                e.stateT = rand(1, 1.6);
              }
            }
            if (moveX(e, e.vx * dt)) e.vx *= -1;
            const h = moveY(e, e.vy * dt);
            e.onGround = !!h?.floor;
            if (h) e.vy = 0;
            break;
          }
          case 't': {
            e.dir = P.x < e.x ? -1 : 1;
            e.stateT -= dt;
            if (e.stateT <= 0 && Math.abs(P.x - e.x) < 460 && P.dead <= 0) {
              e.stateT = 2.4 / foe();
              shots.push({ x: e.x + e.w / 2 - 7 + e.dir * 16, y: e.y + 8, w: 14, h: 14, vx: e.dir * 150, life: 4, wave: false });
              play('shoot');
              e.flash = 0.15;
            }
            break;
          }
          case 'K':
            updateBoss(e, dt);
            break;
        }
        if (e.y > ROWS * T + 80) e.dying = 0.01;

        // touching Zip
        if (P.dead > 0 || P.won > 0 || e.safe > 0 || !overlap(P, e)) continue;
        const dashing = P.dashT > 0 || P.afterDash > 0;
        if (e.kind === 'K') {
          if (e.state === 'dead' || bossIntro > 0) continue;
          const fromAbove = P.vy > 0 && P.y + PH - P.vy * STEP * 2 <= e.y + 18;
          if (fromAbove && e.flash <= 0) {
            bossHit(e);
          } else if (dashing) {
            P.dashT = 0;
            P.vx = (P.x < e.x + e.w / 2 ? -1 : 1) * 320;
            P.vy = -300;
            play('bump');
            addShake(4);
          } else if (e.flash <= 0) hurt(e.x + e.w / 2);
          continue;
        }
        if (dashing) {
          killEnemy(e, 'zap');
        } else if (P.vy > 0 && P.y + PH - P.vy * STEP * 2 <= e.y + 10 && e.kind !== 's') {
          killEnemy(e, 'stomp');
          P.y = e.y - PH;
          stompBounce();
        } else hurt(e.x + e.w / 2);
      }
      for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].dying < 0) enemies.splice(i, 1);

      for (const s of shots) {
        s.life -= dt;
        s.x += s.vx * dt;
        if (!s.wave && solid(Math.floor((s.x + s.w / 2) / T), Math.floor((s.y + s.h / 2) / T))) s.life = 0;
        if (s.wave && Math.random() < 0.5) parts.push({ x: s.x + s.w / 2, y: s.y + s.h, vx: rand(-40, 40), vy: rand(-160, -60), life: 0.4, max: 0.4, r: rand(3, 6), color: 'rgba(200,255,140,.8)', g: 400, glow: false });
        if (s.life > 0 && P.dead <= 0 && overlap(P, s)) {
          if ((P.dashT > 0 || P.afterDash > 0) && !s.wave) {
            s.life = 0;
            burst(s.x + 7, s.y + 7, 10, '#9ff4ff', 160, true);
            play('zap');
          } else {
            hurt(s.x + s.w / 2);
            if (!s.wave) s.life = 0;
          }
        }
      }
      shots = shots.filter((s) => s.life > 0);
    }

    // ---------- King Glorp ----------
    function updateBoss(e: Enemy, dt: number) {
      if (e.state === 'dead') {
        e.stateT -= dt;
        if (Math.random() < dt * 14) burst(e.x + rand(0, e.w), e.y + rand(0, e.h), 14, ['#c6ff8a', '#ffd23a', '#ffffff'][Math.floor(Math.random() * 3)], 260, true);
        if (e.stateT <= 0 && !bossDone) {
          bossDone = true;
          e.dying = 0.01;
          burst(e.x + e.w / 2, e.y + e.h / 2, 80, '#c6ff8a', 420, true);
          addShake(14);
          play('win');
          // the flag drops in, the barrier goes away
          const fc = Math.floor((e.x + e.w / 2) / T);
          for (let r = 0; r < ROWS - 3; r++) if (grid[r][arenaC0] === 'B') grid[r][arenaC0] = '.';
          grid[ROWS - 4][fc] = 'F';
          flagCol = fc;
          showBanner('KING GLORP IS BEATEN!', 2500);
          startMusic(LEVELS[lvlIdx].theme);
        }
        return;
      }
      if (!bossOn) {
        e.t = 0;
        if (P.x > (arenaC0 + 5) * T && P.dead <= 0) {
          bossOn = true;
          bossIntro = 1.8;
          for (let r = 0; r < ROWS - 3; r++) if (grid[r][arenaC0] === '.') grid[r][arenaC0] = 'B';
          play('boss');
          addShake(10);
          startMusic('boss');
          showBanner('KING GLORP!', 1800);
        }
        return;
      }
      if (bossIntro > 0) {
        bossIntro -= dt;
        return;
      }
      const rage = Math.max(0, 3 - e.hp); // gets faster each hit
      e.vy = Math.min(e.vy + GRAV * dt, 1200);
      if (e.state === 'idle') {
        e.vx = 0;
        e.stateT -= dt;
        if (e.stateT <= 0) {
          e.state = 'leap';
          const tx = P.x + PW / 2 - e.w / 2;
          e.vy = -820 - rage * 60;
          e.vx = clamp((tx - e.x) / 0.9, -300, 300);
          e.dir = Math.sign(e.vx) || e.dir;
        }
      }
      moveX(e, e.vx * dt);
      const h = moveY(e, e.vy * dt);
      if (h?.floor) {
        if (e.state === 'leap' && e.vy > 0) {
          e.state = 'idle';
          e.stateT = 1.1 - rage * 0.25;
          e.lands++;
          addShake(12);
          play('quake');
          dust(e.x + e.w / 2, e.y + e.h, 20);
          const y = e.y + e.h - 20;
          shots.push({ x: e.x - 30, y, w: 26, h: 20, vx: -260 - rage * 40, life: 2.6, wave: true });
          shots.push({ x: e.x + e.w + 4, y, w: 26, h: 20, vx: 260 + rage * 40, life: 2.6, wave: true });
          if (rage > 0 && e.lands % 2 === 0) {
            // a gloop falls from the sky
            const gx = (arenaC0 + 4 + Math.floor(Math.random() * 20)) * T;
            spawnEnemy('g', gx, T);
            enemies[enemies.length - 1].dir = Math.random() < 0.5 ? -1 : 1;
            boss = e;
          }
        }
        e.vy = 0;
      }
      // keep the boss inside the arena
      e.x = clamp(e.x, (arenaC0 + 1) * T, (arenaC0 + 29) * T - e.w);
    }
    function bossHit(e: Enemy) {
      e.hp -= modOn('mega') ? 3 : 1;
      e.flash = 1.2;
      P.y = e.y - PH;
      P.vy = -720;
      P.cut = true;
      P.canDash = true;
      freeze = 0.15;
      addShake(12);
      play('bosshit');
      burst(e.x + e.w / 2, e.y, 30, '#ffd23a', 300, true);
      floatText(e.x + e.w / 2, e.y - 20, e.hp > 0 ? 'BONK!' : 'KO!', '#ffd23a');
      if (e.hp <= 0) {
        e.state = 'dead';
        e.stateT = 1.6;
        e.vx = 0;
        shots = [];
        for (const o of enemies) if (o !== e && o.dying <= 0) o.dying = 0.4;
      } else {
        e.state = 'idle';
        e.stateT = 0.9;
      }
    }

    // ---------- the world ticking ----------
    function updateWorld(dt: number) {
      for (const p of plats) {
        p.t += dt;
        const nx = p.axis === 'x' ? p.ox + Math.sin(p.t * 0.75) * p.range : p.ox;
        const ny = p.axis === 'y' ? p.oy + Math.sin(p.t * 0.75) * p.range : p.oy;
        p.dx = nx - p.x;
        p.dy = ny - p.y;
        p.x = nx;
        p.y = ny;
      }
      for (const [i, cb] of crumbles) {
        cb.t -= dt;
        const c = i % L.w;
        const r = Math.floor(i / L.w);
        if (!cb.gone && cb.t <= 0) {
          cb.gone = true;
          cb.t = 3.2;
          grid[r][c] = 'x';
          for (let k = 0; k < 6; k++)
            parts.push({ x: c * T + rand(4, T - 4), y: r * T + rand(4, T - 4), vx: rand(-40, 40), vy: rand(-60, 20), life: 0.8, max: 0.8, r: rand(3, 6), color: theme.ground, g: 900, glow: false });
        } else if (cb.gone && cb.t <= 0) {
          if (!overlap(P, { x: c * T, y: r * T, w: T, h: T })) {
            grid[r][c] = 'X';
            crumbles.delete(i);
          }
        }
      }
      for (const [i, t] of bumps) bumps.set(i, t - dt);
      for (const [i, t] of springs) springs.set(i, t - dt);
      for (const p of parts) {
        p.life -= dt;
        p.vy += p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - dt * 2;
      }
      parts = parts.filter((p) => p.life > 0);
      if (parts.length > 700) parts.splice(0, parts.length - 700);
      for (const t of texts) {
        t.life -= dt * 0.9;
        t.y -= dt * 40;
      }
      texts = texts.filter((t) => t.life > 0);
      for (const t of trail) t.life -= dt;
      trail = trail.filter((t) => t.life > 0);
    }

    function targetCamY() {
      // leave room under the level for the touch buttons
      const pad = showTouch ? (120 * Math.min(devicePixelRatio || 1, 2)) / scale : 0;
      const maxY = ROWS * T - viewH + pad;
      if (ROWS * T - viewH <= 0) return maxY; // the whole level fits: show it near the bottom
      return clamp(P.y + PH / 2 - viewH * 0.55, 0, maxY);
    }
    function updateCamera(dt: number) {
      const look = P.face * 50 + P.vx * 0.12;
      let tx = P.x + PW / 2 - viewW / 2 + look;
      let minX = 0;
      let maxX = Math.max(0, L.w * T - viewW);
      if (bossOn && !bossDone && arenaC0 >= 0) {
        const a0 = arenaC0 * T;
        const aw = 30 * T;
        if (viewW >= aw) {
          tx = a0 + aw / 2 - viewW / 2;
          minX = maxX = tx;
        } else {
          minX = a0;
          maxX = a0 + aw - viewW;
        }
      }
      tx = clamp(tx, minX, maxX);
      camX += (tx - camX) * Math.min(1, dt * 7);
      camX = clamp(camX, minX, maxX);
      camY += (targetCamY() - camY) * Math.min(1, dt * 5);
      shake = Math.max(0, shake - dt * 30);
      flash = Math.max(0, flash - dt);
    }

    function win() {
      friends.send('won', { l: lvlIdx });
      P.won = 0.0001;
      P.dashT = 0;
      play('win');
      gameEvent('win');
      stopMusic();
      addShake(6);
      showBanner(lvlIdx === LEVELS.length - 1 ? 'YOU SAVED THE SKY!' : 'LEVEL CLEAR!', 2200);
      // save
      const def = LEVELS[lvlIdx];
      const prev = save.levels[def.id];
      const stars = [0, 1, 2].map((i) => starsGot[i] || !!prev?.stars[i]);
      const newStars = stars.filter(Boolean).length - (prev ? prev.stars.filter(Boolean).length : 0);
      save.levels[def.id] = {
        stars,
        bolts: Math.max(bolts, prev?.bolts ?? 0),
        time: prev?.time ? Math.min(prev.time, lvlTime) : lvlTime,
      };
      const firstClear = !prev;
      save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, lvlIdx + 2));
      if (lvlIdx === LEVELS.length - 1) save.beatBoss = true;
      writeSave(save);
      const beaten = Object.keys(save.levels).length;
      recordBest(GAME_ID, 'Levels beaten', beaten);
      recordBest(GAME_ID, 'Stars found', totalStars());
      if (newStars > 0) recordStat(GAME_ID, 'Stars collected', newStars);
      recordStat(GAME_ID, 'Bolts collected', bolts);
      if (lvlIdx === LEVELS.length - 1 && firstClear) recordStat(GAME_ID, 'King Glorp beaten');
      window.setTimeout(() => {
        if (stopped || screen !== 'play') return;
        if (lvlIdx === LEVELS.length - 1) showEnd();
        else showClear(newStars);
      }, 2600);
    }
    const totalStars = () => Object.values(save.levels).reduce((n, l) => n + l.stars.filter(Boolean).length, 0);

    // ---------- HUD ----------
    function updateHud() {
      heartsEl.innerHTML = Array.from({ length: maxHp() }, (_, i) => `<span class="${i < P.hp ? 'on' : ''}">♥</span>`).join('');
      boltsEl.innerHTML = `<i>⚡</i>${bolts}<small>/${boltsTotal}</small>`;
      starsEl.innerHTML = starsGot.map((g) => `<span class="${g ? 'on' : ''}">★</span>`).join('');
    }

    // ---------- friends ----------
    // Friends run the same levels. Land on a friend's head to bounce extra high.
    let banked = 0, headCd = 0;
    const friends = together<Seen>(root, {
      game: GAME_ID, unit: ' ⚡',
      mix: (a, b, f) => (a.l !== b.l || Math.hypot(b.x - a.x, b.y - a.y) > 160 ? b : { ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }),
    });
    friends.listen('boing', (from) => {
      if (screen !== 'play' || P.dead > 0) return;
      P.sx = 1.4; P.sy = 0.6;
      floatText(P.x + PW / 2, P.y - 10, `Boing! ${from.name}`, from.color);
    });
    friends.listen<{ l: number }>('won', (from, d) => { const def = LEVELS[Number(d?.l)]; if (def) friends.say(`${from.name} cleared ${def.id} ${def.name}! ⭐`); });
    function meetFriends(dt: number) {
      headCd -= dt;
      friends.score(banked + bolts);
      friends.share({ l: lvlIdx, x: Math.round(P.x), y: Math.round(P.y), f: P.face, r: +P.runT.toFixed(1), vy: Math.round(P.vy), m: (P.onGround ? 1 : 0) + (P.dashT > 0 ? 2 : 0) + (P.dead > 0 ? 4 : 0) });
      if (P.dead > 0 || P.won || P.onGround || P.vy < 60 || headCd > 0) return;
      for (const o of friends.others()) {
        const v = o.view;
        if (!v || v.l !== lvlIdx || v.m & 4 || Math.abs(v.x - P.x) > PW || P.y + PH < v.y - 4 || P.y + PH > v.y + 16) continue;
        headCd = 0.3;
        stompBounce();
        play('spring');
        friends.send('boing');
        return;
      }
    }
    function drawFriends() {
      for (const o of friends.others()) {
        const v = o.view;
        if (!v || v.l !== lvlIdx || v.m & 4) continue;
        ctx.save();
        ctx.globalAlpha = 0.65;
        drawZip(v.x + PW / 2, v.y + PH, 1, 1, v.f, { dash: !!(v.m & 2), charged: true, runT: v.r, ground: !!(v.m & 1), vy: v.vy, blink: false });
        ctx.restore();
        nameTag(ctx, o, v.x + PW / 2, v.y - 8, 11);
      }
    }

    // ---------- drawing ----------
    function draw() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const th = screen === 'title' || screen === 'map' || screen === 'end' ? THEMES[menuTheme()] : theme;
      drawBackground(th);
      if (screen === 'title' || screen === 'map' || screen === 'end') {
        drawMenuScene(th);
        return;
      }
      const sx = (Math.random() - 0.5) * shake;
      const sy = (Math.random() - 0.5) * shake;
      ctx.setTransform(scale, 0, 0, scale, Math.round((-camX + sx) * scale), Math.round((-camY + sy) * scale));
      drawTiles(th);
      drawSigns();
      for (const p of plats) drawPlat(p, th);
      for (const e of enemies) drawEnemy(e);
      for (const s of shots) drawShot(s);
      drawFriends();
      drawPlayer();
      drawParticles();
      for (const t of texts) {
        ctx.globalAlpha = Math.min(1, t.life * 2);
        ctx.font = '900 16px ui-rounded, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,0,0,.6)';
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
        ctx.globalAlpha = 1;
      }
      drawTipBubble();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (flash > 0) {
        ctx.fillStyle = `rgba(255,60,60,${flash})`;
        ctx.fillRect(0, 0, cw, ch);
      }
      // a soft dark edge
      const vg = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.45, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,.28)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, cw, ch);
    }

    function drawBackground(th: Theme) {
      const g = ctx.createLinearGradient(0, 0, 0, ch);
      g.addColorStop(0, th.sky[0]);
      g.addColorStop(1, th.sky[1]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cw, ch);
      const s = scale;
      const groundY = (ROWS * T - camY) * s; // bottom of the level on screen
      const id = th === THEMES.hills ? 'hills' : th === THEMES.caves ? 'caves' : th === THEMES.magma ? 'magma' : 'sky';
      if (id === 'hills') {
        // sun and clouds
        ctx.fillStyle = 'rgba(255,250,200,.9)';
        ctx.beginPath();
        ctx.arc(cw * 0.82, ch * 0.16, 40 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        for (let i = 0; i < 6; i++) {
          const x = ((i * 380 - camX * 0.1 + clock * 8) % (viewW + 400)) - 200;
          const y = 60 + (i % 3) * 50;
          cloud(x * s, y * s, s * (0.8 + (i % 2) * 0.4));
        }
        hillsLayer(th.far, 0.2, 170, 60, groundY);
        hillsLayer(th.mid, 0.45, 110, 40, groundY);
      } else if (id === 'caves') {
        for (let i = 0; i < 40; i++) {
          const x = ((hash(i, 1) * 3000 - camX * 0.25) % (viewW + 100) + viewW + 100) % (viewW + 100);
          const y = hash(i, 2) * ROWS * T;
          ctx.fillStyle = `rgba(140,230,255,${0.15 + 0.15 * Math.sin(clock * 2 + i)})`;
          ctx.beginPath();
          ctx.arc(x * s, (y - camY * 0.3) * s, (1.5 + hash(i, 3) * 2.5) * s, 0, Math.PI * 2);
          ctx.fill();
        }
        crystalsLayer(th.far, 0.2, 0.6, groundY);
        crystalsLayer(th.mid, 0.45, 1, groundY);
        // stalactites
        ctx.fillStyle = th.mid;
        for (let i = -1; i < viewW / 60 + 2; i++) {
          const wx = Math.floor(camX * 0.45 / 60) + i;
          const x = (wx * 60 - camX * 0.45) * s;
          const h = (30 + hash(wx, 9) * 90) * s;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x + 30 * s, 0);
          ctx.lineTo(x + 15 * s, h);
          ctx.fill();
        }
      } else if (id === 'magma') {
        const glow = ctx.createLinearGradient(0, groundY - 260 * s, 0, groundY);
        glow.addColorStop(0, 'rgba(255,90,20,0)');
        glow.addColorStop(1, `rgba(255,110,30,${0.35 + 0.1 * Math.sin(clock * 2)})`);
        ctx.fillStyle = glow;
        ctx.fillRect(0, groundY - 260 * s, cw, 260 * s);
        // factory pillars with smoke
        for (const [par, col, w] of [
          [0.2, th.far, 60],
          [0.45, th.mid, 90],
        ] as [number, string, number][]) {
          ctx.fillStyle = col;
          const gap = w * 4;
          for (let i = -1; i < viewW / gap + 2; i++) {
            const wx = Math.floor((camX * par) / gap) + i;
            const x = (wx * gap - camX * par) * s;
            const h = (180 + hash(wx, par * 10) * 160) * s;
            ctx.fillRect(x, groundY - h, w * s * 0.6, h);
            ctx.fillRect(x - 6 * s, groundY - h, w * s * 0.6 + 12 * s, 10 * s);
            ctx.fillStyle = 'rgba(80,60,60,.35)';
            for (let k = 0; k < 4; k++) {
              const t = (clock * 0.3 + k / 4 + hash(wx, 3)) % 1;
              ctx.beginPath();
              ctx.arc(x + w * s * 0.3 + Math.sin(t * 6 + wx) * 10 * s, groundY - h - t * 160 * s, (8 + t * 26) * s, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.fillStyle = col;
          }
        }
        for (let i = 0; i < 30; i++) {
          const t = (clock * (0.1 + hash(i, 4) * 0.15) + hash(i, 5)) % 1;
          const x = ((hash(i, 6) * 2000 - camX * 0.6) % viewW + viewW) % viewW;
          ctx.fillStyle = `rgba(255,${150 + Math.floor(hash(i, 7) * 100)},60,${1 - t})`;
          ctx.fillRect(x * s, groundY - t * viewH * s, 3 * s, 3 * s);
        }
      } else {
        // stars high up, big clouds below
        for (let i = 0; i < 50; i++) {
          const x = ((hash(i, 11) * 3000 - camX * 0.05) % viewW + viewW) % viewW;
          const y = hash(i, 12) * viewH * 0.4;
          ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.3 * Math.sin(clock * 3 + i)})`;
          ctx.fillRect(x * s, y * s, 2 * s, 2 * s);
        }
        // the floating castle far away
        const kx = (900 - camX * 0.08) * s;
        const ky = groundY - 330 * s;
        ctx.fillStyle = 'rgba(70,80,150,.55)';
        ctx.fillRect(kx, ky, 120 * s, 80 * s);
        for (let i = 0; i < 4; i++) {
          ctx.fillRect(kx + (i * 36 - 6) * s, ky - 40 * s, 22 * s, 50 * s);
          ctx.beginPath();
          ctx.moveTo(kx + (i * 36 - 10) * s, ky - 40 * s);
          ctx.lineTo(kx + (i * 36 + 5) * s, ky - 70 * s);
          ctx.lineTo(kx + (i * 36 + 20) * s, ky - 40 * s);
          ctx.fill();
        }
        for (const [par, col, y0] of [
          [0.15, th.mid, 120],
          [0.35, th.far, 60],
        ] as [number, string, number][]) {
          ctx.fillStyle = col;
          for (let i = -1; i < viewW / 160 + 2; i++) {
            const wx = Math.floor((camX * par) / 160) + i;
            const x = (wx * 160 - camX * par) * s;
            const r = (50 + hash(wx, y0) * 40) * s;
            ctx.beginPath();
            ctx.arc(x, groundY - y0 * s, r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillRect(0, groundY - y0 * s, cw, ch);
        }
      }
    }
    function cloud(x: number, y: number, s: number) {
      ctx.beginPath();
      ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
      ctx.arc(x + 26 * s, y - 10 * s, 28 * s, 0, Math.PI * 2);
      ctx.arc(x + 56 * s, y, 22 * s, 0, Math.PI * 2);
      ctx.rect(x, y, 56 * s, 20 * s);
      ctx.fill();
    }
    function hillsLayer(col: string, par: number, amp: number, base: number, groundY: number) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, ch);
      for (let x = 0; x <= cw + 10; x += 10) {
        const wx = x / scale + camX * par;
        const y = groundY - (base + amp * (0.5 + 0.3 * Math.sin(wx * 0.006 + par * 9) + 0.2 * Math.sin(wx * 0.017 + par))) * scale;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(cw, ch);
      ctx.fill();
    }
    function crystalsLayer(col: string, par: number, size: number, groundY: number) {
      ctx.fillStyle = col;
      ctx.fillRect(0, groundY - 40 * scale * size, cw, ch);
      const gap = 110 * size;
      for (let i = -1; i < viewW / gap + 2; i++) {
        const wx = Math.floor((camX * par) / gap) + i;
        const x = (wx * gap - camX * par) * scale;
        const h = (60 + hash(wx, size) * 140) * size * scale;
        const w = (26 + hash(wx, 7) * 20) * size * scale;
        ctx.beginPath();
        ctx.moveTo(x, groundY - 40 * scale * size);
        ctx.lineTo(x + w * 0.2, groundY - h);
        ctx.lineTo(x + w * 0.5, groundY - h - 20 * scale * size);
        ctx.lineTo(x + w * 0.8, groundY - h);
        ctx.lineTo(x + w, groundY - 40 * scale * size);
        ctx.fill();
      }
    }

    function drawTiles(th: Theme) {
      const c0 = Math.max(0, Math.floor(camX / T) - 1);
      const c1 = Math.min(L.w - 1, Math.floor((camX + viewW) / T) + 1);
      const r0 = Math.max(0, Math.floor(camY / T) - 1);
      const r1 = ROWS - 1;
      // ground under the level so tall screens show solid earth, not sky
      for (let c = c0; c <= c1; c++) {
        if (SOLID.has(grid[ROWS - 1][c]) && grid[ROWS - 1][c] === '#') {
          ctx.fillStyle = th.dark;
          ctx.fillRect(c * T, ROWS * T, T + 0.5, 400);
        } else if (grid[ROWS - 1][c] === 'L') {
          ctx.fillStyle = '#ff6a1a';
          ctx.fillRect(c * T, ROWS * T, T + 0.5, 400);
        }
      }
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++) {
          const k = grid[r][c];
          if (k === '.') continue;
          const x = c * T;
          const y = r * T;
          switch (k) {
            case '#': {
              const top = !SOLID.has(tile(c, r - 1)) || tile(c, r - 1) === 'B';
              ctx.fillStyle = (c + r) % 2 ? th.ground : shade(th.ground, -6);
              ctx.fillRect(x, y, T + 0.5, T + 0.5);
              // little stones
              ctx.fillStyle = th.dark;
              if (hash(c, r) > 0.55) ctx.fillRect(x + hash(c, r + 1) * 20 + 4, y + hash(c + 1, r) * 18 + 8, 6, 4);
              if (hash(r, c) > 0.7) ctx.fillRect(x + hash(r, c + 2) * 20 + 4, y + hash(r + 3, c) * 18 + 6, 4, 4);
              // dark edges where open air is beside
              if (!SOLID.has(tile(c - 1, r))) {
                ctx.fillStyle = th.dark;
                ctx.fillRect(x, y, 3, T);
              }
              if (!SOLID.has(tile(c + 1, r))) {
                ctx.fillStyle = th.dark;
                ctx.fillRect(x + T - 3, y, 3, T);
              }
              if (!SOLID.has(tile(c, r + 1)) && r < ROWS - 1) {
                ctx.fillStyle = th.dark;
                ctx.fillRect(x, y + T - 4, T, 4);
              }
              if (top) drawTop(x, y, c, th);
              break;
            }
            case 'X': {
              const cb = crumbles.get(r * L.w + c);
              const jig = cb && !cb.gone ? (Math.random() - 0.5) * 3 : 0;
              ctx.fillStyle = shade(th.ground, 14);
              ctx.fillRect(x + 1 + jig, y + 1, T - 2, T - 2);
              ctx.strokeStyle = th.dark;
              ctx.lineWidth = 2;
              ctx.strokeRect(x + 2 + jig, y + 2, T - 4, T - 4);
              ctx.beginPath();
              ctx.moveTo(x + 8 + jig, y + 4);
              ctx.lineTo(x + 14 + jig, y + 14);
              ctx.lineTo(x + 10 + jig, y + 22);
              ctx.moveTo(x + 14 + jig, y + 14);
              ctx.lineTo(x + 24 + jig, y + 18);
              ctx.stroke();
              break;
            }
            case 'x': {
              const cb = crumbles.get(r * L.w + c);
              if (cb && cb.t < 0.6) {
                ctx.globalAlpha = 0.35;
                ctx.strokeStyle = th.topHi;
                ctx.strokeRect(x + 3, y + 3, T - 6, T - 6);
                ctx.globalAlpha = 1;
              }
              break;
            }
            case '=': {
              ctx.fillStyle = th.plat;
              ctx.fillRect(x, y, T + 0.5, 10);
              ctx.fillStyle = shade(th.plat, -35);
              ctx.fillRect(x, y + 8, T + 0.5, 3);
              ctx.fillStyle = shade(th.plat, 30);
              ctx.fillRect(x, y, T + 0.5, 2);
              if (tile(c - 1, r) !== '=' || c % 3 === 0) {
                ctx.fillStyle = shade(th.plat, -50);
                ctx.fillRect(x + 4, y + 11, 3, 6);
              }
              break;
            }
            case '?':
            case 'U': {
              const bt = bumps.get(r * L.w + c) ?? 0;
              const by = bt > 0 ? -Math.sin((bt / 0.2) * Math.PI) * 8 : 0;
              const used = k === 'U';
              ctx.fillStyle = used ? '#7a6a5a' : '#ffb21a';
              roundRect(x + 1, y + 1 + by, T - 2, T - 2, 5);
              ctx.fill();
              ctx.strokeStyle = used ? '#4a3a2a' : '#a85a00';
              ctx.lineWidth = 2;
              ctx.stroke();
              if (!used) {
                ctx.fillStyle = `rgba(255,255,255,${0.5 + 0.3 * Math.sin(clock * 5 + c)})`;
                boltShape(x + T / 2, y + T / 2 + by, 10);
                ctx.fill();
              }
              break;
            }
            case '^': {
              ctx.fillStyle = '#d8dde8';
              ctx.strokeStyle = '#4a4f60';
              ctx.lineWidth = 1.5;
              for (let i = 0; i < 3; i++) {
                ctx.beginPath();
                ctx.moveTo(x + i * 10.6 + 1, y + T);
                ctx.lineTo(x + i * 10.6 + 5.3 + 0.5, y + 12);
                ctx.lineTo(x + i * 10.6 + 10.6, y + T);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
              }
              break;
            }
            case 'L': {
              const surf = tile(c, r - 1) !== 'L';
              const lg = ctx.createLinearGradient(0, y, 0, y + T);
              lg.addColorStop(0, '#ffb02a');
              lg.addColorStop(1, '#ff4a12');
              ctx.fillStyle = lg;
              if (surf) {
                ctx.beginPath();
                ctx.moveTo(x, y + T);
                for (let i = 0; i <= 4; i++) ctx.lineTo(x + i * 8, y + 8 + Math.sin(clock * 3 + (c * 4 + i) * 0.9) * 3);
                ctx.lineTo(x + T, y + T);
                ctx.fill();
                if (Math.random() < 0.006) {
                  parts.push({ x: x + rand(0, T), y: y + 8, vx: rand(-20, 20), vy: rand(-220, -120), life: 0.6, max: 0.6, r: 3, color: '#ffc04a', g: 600, glow: true });
                }
              } else ctx.fillRect(x, y, T + 0.5, T + 0.5);
              break;
            }
            case 'S': {
              const st = springs.get(r * L.w + c) ?? 0;
              const squish = st > 0 ? Math.sin((st / 0.3) * Math.PI) * 10 : 0;
              ctx.fillStyle = '#3a3a4a';
              ctx.fillRect(x + 4, y + T - 6, T - 8, 6);
              ctx.strokeStyle = '#c8ced8';
              ctx.lineWidth = 3;
              ctx.beginPath();
              const top = y + 12 - squish;
              const bottom = y + T - 6;
              for (let i = 0; i <= 4; i++) ctx.lineTo(x + (i % 2 ? 9 : T - 9), top + 6 + ((bottom - top - 6) * i) / 4);
              ctx.stroke();
              ctx.fillStyle = '#ff3a6a';
              roundRect(x + 2, top, T - 4, 8, 4);
              ctx.fill();
              break;
            }
            case 'o': {
              const sp = Math.cos(clock * 4 + c * 0.7);
              const bob = Math.sin(clock * 3 + c) * 2;
              ctx.save();
              ctx.translate(x + T / 2, y + T / 2 + bob);
              ctx.scale(Math.max(0.15, Math.abs(sp)), 1);
              ctx.shadowColor = '#ffe14a';
              ctx.shadowBlur = 10;
              ctx.fillStyle = sp > 0 ? '#ffe14a' : '#ffb21a';
              boltShape(0, 0, 11);
              ctx.fill();
              ctx.shadowBlur = 0;
              ctx.strokeStyle = '#a86a00';
              ctx.lineWidth = 1.5;
              ctx.stroke();
              ctx.restore();
              break;
            }
            case '*': {
              const pulse = 1 + Math.sin(clock * 4) * 0.1;
              ctx.save();
              ctx.translate(x + T / 2, y + T / 2 + Math.sin(clock * 2.5) * 3);
              ctx.rotate(Math.sin(clock * 1.5) * 0.2);
              ctx.scale(pulse, pulse);
              ctx.fillStyle = 'rgba(255,240,120,.25)';
              ctx.beginPath();
              ctx.arc(0, 0, 22, 0, Math.PI * 2);
              ctx.fill();
              ctx.shadowColor = '#fff27a';
              ctx.shadowBlur = 16;
              ctx.fillStyle = '#fff27a';
              starShape(0, 0, 15, 7);
              ctx.fill();
              ctx.shadowBlur = 0;
              ctx.strokeStyle = '#d89a00';
              ctx.lineWidth = 2;
              ctx.stroke();
              ctx.fillStyle = '#5a3a00';
              ctx.fillRect(-4, -3, 2.5, 5);
              ctx.fillRect(2, -3, 2.5, 5);
              ctx.restore();
              break;
            }
            case 'H': {
              const bob = Math.sin(clock * 3) * 3;
              ctx.save();
              ctx.translate(x + T / 2, y + T / 2 + bob);
              ctx.scale(1 + Math.sin(clock * 6) * 0.08, 1 + Math.sin(clock * 6) * 0.08);
              ctx.fillStyle = '#ff4a6a';
              heartShape(0, 0, 12);
              ctx.fill();
              ctx.strokeStyle = '#8a1a2a';
              ctx.lineWidth = 2;
              ctx.stroke();
              ctx.restore();
              break;
            }
            case 'C': {
              const on = activeChecks.has(c);
              ctx.fillStyle = '#cfd6e0';
              ctx.fillRect(x + 13, y - 34, 5, T + 34);
              ctx.fillStyle = '#4a4f60';
              ctx.fillRect(x + 8, y + T - 6, 15, 6);
              ctx.fillStyle = on ? '#4aff7a' : '#8a8f9a';
              ctx.beginPath();
              const wv = Math.sin(clock * 6) * 3;
              const fy = on ? y - 34 : y - 2;
              ctx.moveTo(x + 18, fy);
              ctx.quadraticCurveTo(x + 28, fy + 4 + wv, x + 38, fy + 6);
              ctx.quadraticCurveTo(x + 28, fy + 10 - wv, x + 18, fy + 16);
              ctx.fill();
              if (on) {
                ctx.fillStyle = '#fff';
                boltShape(x + 26, fy + 8, 5);
                ctx.fill();
              }
              break;
            }
            case 'F':
              drawFlag(x, y);
              break;
            case 'B': {
              ctx.fillStyle = `rgba(255,80,200,${0.35 + 0.2 * Math.sin(clock * 10 + r)})`;
              ctx.fillRect(x + 8, y, 16, T + 0.5);
              ctx.fillStyle = 'rgba(255,200,255,.8)';
              ctx.fillRect(x + 14, y, 4, T + 0.5);
              break;
            }
          }
        }
    }
    function drawTop(x: number, y: number, c: number, th: Theme) {
      ctx.fillStyle = th.top;
      ctx.fillRect(x, y, T + 0.5, 8);
      ctx.fillStyle = th.topHi;
      ctx.fillRect(x, y, T + 0.5, 3);
      const id = th === THEMES.hills ? 'hills' : th === THEMES.caves ? 'caves' : th === THEMES.magma ? 'magma' : 'sky';
      ctx.fillStyle = th.top;
      if (id === 'hills') {
        // grass tufts and the odd flower
        for (let i = 0; i < 4; i++) {
          const gx = x + i * 8 + 2;
          ctx.beginPath();
          ctx.moveTo(gx, y + 8);
          ctx.lineTo(gx + 3, y + 12 + hash(c, i) * 3);
          ctx.lineTo(gx + 6, y + 8);
          ctx.fill();
        }
        if (hash(c, 99) > 0.82) {
          ctx.fillStyle = '#2f8a2a';
          ctx.fillRect(x + 14, y - 8, 2, 8);
          ctx.fillStyle = hash(c, 98) > 0.5 ? '#ff5aa8' : '#fff35a';
          ctx.beginPath();
          ctx.arc(x + 15, y - 9, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (id === 'caves') {
        if (hash(c, 77) > 0.6) {
          ctx.fillStyle = `rgba(150,240,255,${0.7 + 0.3 * Math.sin(clock * 3 + c)})`;
          ctx.beginPath();
          ctx.moveTo(x + 10, y);
          ctx.lineTo(x + 14, y - 12 - hash(c, 76) * 8);
          ctx.lineTo(x + 18, y);
          ctx.fill();
        }
      } else if (id === 'magma') {
        ctx.fillStyle = '#2e2322';
        for (let i = 0; i < 4; i++) ctx.fillRect(x + i * 8 + 1, y + 3, 4, 5);
      } else {
        // cloud fluff
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(x + 6 + i * 10, y + 2, 7 + hash(c, i) * 3, Math.PI, 0);
          ctx.fill();
        }
      }
    }
    function drawFlag(x: number, y: number) {
      // a tall pole with a big lightning flag, on a little stone base
      ctx.fillStyle = '#5a5f78';
      ctx.fillRect(x + 4, y + T - 10, 24, 10);
      ctx.fillStyle = '#e8ecf4';
      ctx.fillRect(x + 14, y - 4 * T, 4, 5 * T - 10);
      ctx.fillStyle = '#ffd23a';
      ctx.beginPath();
      ctx.arc(x + 16, y - 4 * T, 6, 0, Math.PI * 2);
      ctx.fill();
      const wv = Math.sin(clock * 5);
      const fy = y - 4 * T + 6 + (P.won > 0 ? Math.min(P.won, 1) * 2.5 * T : 0);
      ctx.fillStyle = '#ff3a6a';
      ctx.beginPath();
      ctx.moveTo(x + 18, fy);
      ctx.quadraticCurveTo(x + 36, fy + 4 + wv * 4, x + 58, fy + 12);
      ctx.quadraticCurveTo(x + 38, fy + 20 - wv * 4, x + 18, fy + 28);
      ctx.fill();
      ctx.fillStyle = '#fff';
      boltShape(x + 34, fy + 14, 8);
      ctx.fill();
    }
    function drawSigns() {
      for (const t of L.tips) {
        const x = t.col * T;
        const y = t.row * T;
        ctx.fillStyle = '#7a4a22';
        ctx.fillRect(x + 14, y + 14, 4, 18);
        ctx.fillStyle = '#c98a4b';
        roundRect(x + 2, y + 2, 28, 16, 3);
        ctx.fill();
        ctx.strokeStyle = '#7a4a22';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#4a2a10';
        ctx.font = '900 13px ui-rounded, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('!', x + 16, y + 15);
      }
    }
    function drawTipBubble() {
      for (const t of L.tips) {
        const tx = t.col * T + T / 2;
        const ty = t.row * T;
        if (Math.abs(P.x + PW / 2 - tx) > T * 3.2 || Math.abs(P.y - ty) > T * 4) continue;
        ctx.font = '800 13px ui-rounded, system-ui, sans-serif';
        const text = showTouch
          ? t.text.replace('Arrows or A/D to run. Space or W to jump.', 'Tap ◀ ▶ to run and ▲ to jump.').replace('Press Z to', 'Tap ⚡ to')
          : t.text;
        const words = text.split(' ');
        const lines: string[] = [];
        let line = '';
        for (const w of words) {
          const test = line ? `${line} ${w}` : w;
          if (ctx.measureText(test).width > 200 && line) {
            lines.push(line);
            line = w;
          } else line = test;
        }
        lines.push(line);
        const bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 20;
        const bh = lines.length * 17 + 12;
        const bx = clamp(tx - bw / 2, camX + 6, camX + viewW - bw - 6);
        const by = ty - bh - 20;
        ctx.fillStyle = 'rgba(255,255,255,.95)';
        roundRect(bx, by, bw, bh, 10);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(tx - 7, by + bh);
        ctx.lineTo(tx, by + bh + 9);
        ctx.lineTo(tx + 7, by + bh);
        ctx.fill();
        ctx.fillStyle = '#2a1a3a';
        ctx.textAlign = 'center';
        lines.forEach((l, i) => ctx.fillText(l, bx + bw / 2, by + 20 + i * 17));
      }
    }
    function drawPlat(p: Plat, th: Theme) {
      ctx.fillStyle = shade(th.plat, -40);
      roundRect(p.x, p.y + 3, p.w, p.h, 5);
      ctx.fill();
      ctx.fillStyle = th.plat;
      roundRect(p.x, p.y, p.w, p.h - 3, 5);
      ctx.fill();
      ctx.fillStyle = '#7af0ff';
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(clock * 8 + i);
        ctx.fillRect(p.x + 14 + i * 30, p.y + 4, 10, 3);
      }
      ctx.globalAlpha = 1;
      // little thruster flames
      ctx.fillStyle = 'rgba(122,240,255,.6)';
      for (const fx of [p.x + 12, p.x + p.w - 18]) {
        ctx.beginPath();
        ctx.moveTo(fx, p.y + p.h);
        ctx.lineTo(fx + 3, p.y + p.h + 6 + Math.random() * 6);
        ctx.lineTo(fx + 6, p.y + p.h);
        ctx.fill();
      }
    }

    function eyes(x: number, y: number, r: number, lookX: number, lookY: number, gap: number, angry = false) {
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.ellipse(x + s * gap, y, r, r * 1.15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1a1020';
        ctx.beginPath();
        ctx.arc(x + s * gap + lookX * r * 0.4, y + lookY * r * 0.3, r * 0.55, 0, Math.PI * 2);
        ctx.fill();
        if (angry) {
          ctx.strokeStyle = '#1a1020';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(x + s * gap - s * r * 1.1, y - r * 1.5);
          ctx.lineTo(x + s * gap + s * r * 0.8, y - r * 0.8);
          ctx.stroke();
        }
      }
    }

    function drawEnemy(e: Enemy) {
      if (e.x + e.w < camX - 40 || e.x > camX + viewW + 40) return;
      ctx.save();
      const cx = e.x + e.w / 2;
      const by = e.y + e.h;
      ctx.translate(cx, by);
      if (e.dying > 0) {
        ctx.globalAlpha = Math.max(0, e.dying / 0.5);
        ctx.rotate((0.5 - e.dying) * 8 * (e.vx >= 0 ? 1 : -1));
        ctx.scale(1, -1);
        ctx.translate(0, e.h);
      }
      if (e.kind !== 'K' && e.hp > 1 && e.dying <= 0) {
        ctx.strokeStyle = '#c9a2ff';
        ctx.lineWidth = 3;
        ctx.shadowColor = '#a05aff';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(0, -e.h / 2, e.h * 0.85 + Math.sin(e.t * 6) * 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
      const look = P.x < e.x ? -1 : 1;
      switch (e.kind) {
        case 'g': {
          const sq = 1 + Math.sin(e.t * 10) * 0.08;
          ctx.scale(1 / sq, sq);
          ctx.fillStyle = '#5fd94a';
          ctx.beginPath();
          ctx.moveTo(-13, 0);
          ctx.quadraticCurveTo(-15, -22, 0, -22);
          ctx.quadraticCurveTo(15, -22, 13, 0);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.4)';
          ctx.beginPath();
          ctx.ellipse(-5, -16, 4, 2.5, -0.5, 0, Math.PI * 2);
          ctx.fill();
          eyes(0, -12, 4, e.dir, 0, 5.5);
          break;
        }
        case 's': {
          ctx.fillStyle = '#c23a3a';
          ctx.beginPath();
          ctx.ellipse(0, -10, 14, 11, 0, Math.PI, 0);
          ctx.lineTo(14, 0);
          ctx.lineTo(-14, 0);
          ctx.fill();
          ctx.fillStyle = '#e8e8f0';
          for (let i = -2; i <= 2; i++) {
            const a = -Math.PI / 2 + i * 0.5;
            const sx = Math.cos(a) * 12;
            const sy = -10 + Math.sin(a) * 10;
            ctx.beginPath();
            ctx.moveTo(sx - 3, sy + 2);
            ctx.lineTo(sx + Math.cos(a) * 9, sy + Math.sin(a) * 9);
            ctx.lineTo(sx + 3, sy + 2);
            ctx.fill();
          }
          ctx.fillStyle = '#ffd0a0';
          ctx.beginPath();
          ctx.ellipse(e.dir * 11, -6, 6, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1a1020';
          ctx.fillRect(e.dir * 13 - 1, -9, 2.5, 3);
          // feet
          ctx.fillStyle = '#7a1a1a';
          const st = Math.sin(e.t * 12) * 3;
          ctx.fillRect(-9 + st, -3, 6, 3);
          ctx.fillRect(3 - st, -3, 6, 3);
          break;
        }
        case 'b': {
          ctx.translate(0, -10);
          ctx.fillStyle = 'rgba(220,240,255,.75)';
          const flap = Math.sin(e.t * 40) * 6;
          ctx.beginPath();
          ctx.ellipse(-8, -8 - flap * 0.3, 8, 4 + flap * 0.4, -0.5, 0, Math.PI * 2);
          ctx.ellipse(8, -8 - flap * 0.3, 8, 4 + flap * 0.4, 0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#a84ae8';
          ctx.beginPath();
          ctx.ellipse(0, 0, 12, 9, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffd23a';
          ctx.fillRect(-4, -8, 3, 16);
          ctx.fillRect(3, -8, 3, 16);
          eyes(e.dir * 4, -2, 3.2, e.dir, 0.5, 4, true);
          ctx.fillStyle = '#3a1a5a';
          ctx.beginPath();
          ctx.moveTo(-e.dir * 11, 0);
          ctx.lineTo(-e.dir * 17, 2);
          ctx.lineTo(-e.dir * 11, 4);
          ctx.fill();
          break;
        }
        case 'h': {
          const air = !e.onGround;
          ctx.scale(air ? 0.85 : 1.1, air ? 1.2 : 0.9);
          ctx.fillStyle = '#3a8aff';
          ctx.beginPath();
          ctx.ellipse(0, -10, 12, 10, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#9ad0ff';
          ctx.beginPath();
          ctx.ellipse(0, -6, 7, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#2a5ac0';
          ctx.fillRect(-12, -3, 7, 3);
          ctx.fillRect(5, -3, 7, 3);
          eyes(0, -18, 4, look, 0, 6);
          break;
        }
        case 't': {
          ctx.fillStyle = '#5a5f78';
          roundRect(-14, -18, 28, 18, 4);
          ctx.fill();
          ctx.fillStyle = '#3a3f58';
          ctx.fillRect(e.dir > 0 ? 6 : -20, -16, 14, 8);
          ctx.fillStyle = '#7a8098';
          ctx.beginPath();
          ctx.arc(0, -18, 11, Math.PI, 0);
          ctx.fill();
          ctx.fillStyle = e.flash > 0 ? '#fff' : '#ff3a3a';
          ctx.beginPath();
          ctx.arc(e.dir * 3, -21, 4, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'K':
          drawBoss(e);
          break;
      }
      ctx.restore();
    }
    function drawBoss(e: Enemy) {
      if (e.flash > 0 && Math.floor(e.flash * 20) % 2 === 0) ctx.globalAlpha = 0.5;
      const air = e.state === 'leap';
      const wob = air ? 0 : Math.sin(e.t * 6) * 0.05;
      ctx.scale(air ? 0.9 : 1 + wob, air ? 1.12 : 1 - wob);
      // body
      const g = ctx.createRadialGradient(-20, -60, 10, 0, -40, 70);
      g.addColorStop(0, '#9dff7a');
      g.addColorStop(1, '#2f9a2a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-50, 0);
      ctx.quadraticCurveTo(-56, -84, 0, -84);
      ctx.quadraticCurveTo(56, -84, 50, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#1f6a1a';
      ctx.lineWidth = 3;
      ctx.stroke();
      // drips
      ctx.fillStyle = '#4fc43a';
      for (let i = 0; i < 4; i++) {
        const dx = -36 + i * 24;
        ctx.beginPath();
        ctx.ellipse(dx, -2, 6, 6 + Math.sin(e.t * 3 + i) * 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // crown
      ctx.fillStyle = '#ffd23a';
      ctx.strokeStyle = '#a86a00';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-26, -80);
      ctx.lineTo(-28, -108);
      ctx.lineTo(-14, -94);
      ctx.lineTo(0, -114);
      ctx.lineTo(14, -94);
      ctx.lineTo(28, -108);
      ctx.lineTo(26, -80);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff3a6a';
      ctx.beginPath();
      ctx.arc(0, -92, 4, 0, Math.PI * 2);
      ctx.fill();
      // face
      const look = P.x + PW / 2 < e.x + e.w / 2 ? -1 : 1;
      if (e.state === 'dead') {
        ctx.strokeStyle = '#1a1020';
        ctx.lineWidth = 4;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(s * 16 - 7, -56);
          ctx.lineTo(s * 16 + 7, -44);
          ctx.moveTo(s * 16 + 7, -56);
          ctx.lineTo(s * 16 - 7, -44);
          ctx.stroke();
        }
      } else eyes(0, -50, 10, look, 0.3, 16, true);
      ctx.fillStyle = '#1a3a12';
      ctx.beginPath();
      ctx.ellipse(0, -24, 18, e.state === 'leap' ? 10 : 6, 0, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(-12, -24, 6, 5);
      ctx.fillRect(6, -24, 6, 5);
      ctx.globalAlpha = 1;
      // health pips over the boss
      if (bossOn && e.state !== 'dead') {
        const max = bossHp();
        for (let i = 0; i < max; i++) {
          ctx.fillStyle = i < e.hp ? '#ff4a6a' : 'rgba(0,0,0,.3)';
          heartShape((i - (max - 1) / 2) * 24, -130, 8);
          ctx.fill();
        }
      }
    }
    function drawShot(s: Shot) {
      if (s.wave) {
        ctx.fillStyle = 'rgba(160,255,110,.85)';
        ctx.beginPath();
        ctx.moveTo(s.x, s.y + s.h);
        ctx.quadraticCurveTo(s.x + s.w / 2, s.y - 10, s.x + s.w, s.y + s.h);
        ctx.fill();
        return;
      }
      ctx.save();
      ctx.shadowColor = '#ff5a3a';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ff7a4a';
      ctx.beginPath();
      ctx.arc(s.x + 7, s.y + 7, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe0a0';
      ctx.beginPath();
      ctx.arc(s.x + 7, s.y + 7, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawZip(x: number, y: number, sx: number, sy: number, face: number, opts: { dash: boolean; charged: boolean; runT: number; ground: boolean; vy: number; blink: boolean }) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sx * face, sy);
      // feet
      ctx.fillStyle = '#3a2a5a';
      const step = opts.ground ? Math.sin(opts.runT) * 4 : 0;
      const lift = opts.ground ? 0 : -3;
      ctx.beginPath();
      ctx.ellipse(-5 + step, -3 + lift, 5, 3.5, 0, 0, Math.PI * 2);
      ctx.ellipse(6 - step, -3 + lift, 5, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // antennae with spark tips (bright when the dash is ready)
      ctx.strokeStyle = '#3a2a5a';
      ctx.lineWidth = 2;
      const wig = Math.sin(clock * 9) * 2;
      ctx.beginPath();
      ctx.moveTo(-4, -22);
      ctx.quadraticCurveTo(-8, -32, -10 + wig, -36);
      ctx.moveTo(4, -22);
      ctx.quadraticCurveTo(8, -32, 10 - wig, -36);
      ctx.stroke();
      const tipCol = opts.charged ? '#7af0ff' : '#5a5a7a';
      ctx.fillStyle = tipCol;
      if (opts.charged) {
        ctx.shadowColor = '#7af0ff';
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.arc(-10 + wig, -36, 3.5, 0, Math.PI * 2);
      ctx.arc(10 - wig, -36, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      // body
      const g = ctx.createRadialGradient(-4, -18, 2, 0, -13, 15);
      g.addColorStop(0, opts.dash ? '#ffffff' : '#fff6a0');
      g.addColorStop(1, opts.dash ? '#7af0ff' : '#ffc61a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -13, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = opts.dash ? '#2a9ac0' : '#d0801a';
      ctx.lineWidth = 2;
      ctx.stroke();
      // lightning mark on the belly
      ctx.fillStyle = opts.dash ? '#2a9ac0' : '#ff8a1a';
      boltShape(-1, -7, 5);
      ctx.fill();
      // eyes looking where Zip is going
      const ey = -17 + (opts.vy > 200 ? 1.5 : opts.vy < -200 ? -1.5 : 0);
      if (opts.blink) {
        ctx.strokeStyle = '#1a1020';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-1, ey);
        ctx.lineTo(4, ey);
        ctx.moveTo(6, ey);
        ctx.lineTo(11, ey);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.ellipse(2, ey, 3.6, 4.6, 0, 0, Math.PI * 2);
        ctx.ellipse(8.5, ey, 3.6, 4.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1a1020';
        ctx.beginPath();
        ctx.arc(3.4, ey + 0.5, 2.1, 0, Math.PI * 2);
        ctx.arc(9.9, ey + 0.5, 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillRect(3.6, ey - 1.5, 1.2, 1.2);
        ctx.fillRect(10.1, ey - 1.5, 1.2, 1.2);
      }
      // cheeks
      ctx.fillStyle = 'rgba(255,110,110,.5)';
      ctx.beginPath();
      ctx.arc(-3, -10, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    function drawPlayer() {
      for (const t of trail) {
        ctx.globalAlpha = (t.life / 0.25) * 0.5;
        ctx.fillStyle = '#7af0ff';
        ctx.beginPath();
        ctx.arc(t.x + PW / 2, t.y + PH - 13, 13, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (P.dead > 0) return;
      if (P.invuln > 0 && Math.floor(P.invuln * 16) % 2 === 0) return;
      drawZip(P.x + PW / 2, P.y + PH, P.sx, P.sy, P.face, {
        dash: P.dashT > 0,
        charged: P.canDash,
        runT: P.runT,
        ground: P.onGround,
        vy: P.vy,
        blink: P.blink < 0,
      });
    }
    function drawParticles() {
      for (const p of parts) {
        const a = Math.max(0, p.life / p.max);
        if (p.color === 'bolt') {
          ctx.globalAlpha = a;
          ctx.fillStyle = '#ffe14a';
          boltShape(p.x, p.y, 8);
          ctx.fill();
          continue;
        }
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        if (p.glow) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * (0.5 + a * 0.8), 0, Math.PI * 2);
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    // shapes
    function roundRect(x: number, y: number, w: number, h: number, r: number) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
    function boltShape(x: number, y: number, s: number) {
      ctx.beginPath();
      ctx.moveTo(x + s * 0.2, y - s);
      ctx.lineTo(x - s * 0.6, y + s * 0.15);
      ctx.lineTo(x - s * 0.05, y + s * 0.15);
      ctx.lineTo(x - s * 0.3, y + s);
      ctx.lineTo(x + s * 0.6, y - s * 0.2);
      ctx.lineTo(x + s * 0.05, y - s * 0.2);
      ctx.closePath();
    }
    function starShape(x: number, y: number, R: number, r: number) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 ? r : R;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
    }
    function heartShape(x: number, y: number, s: number) {
      ctx.beginPath();
      ctx.moveTo(x, y + s * 0.9);
      ctx.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.7, y - s * 1.1, x, y - s * 0.4);
      ctx.bezierCurveTo(x + s * 0.7, y - s * 1.1, x + s * 1.4, y - s * 0.1, x, y + s * 0.9);
      ctx.closePath();
    }
    function shade(hex: string, amt: number) {
      const n = parseInt(hex.slice(1), 16);
      const r = clamp((n >> 16) + amt, 0, 255);
      const g = clamp(((n >> 8) & 255) + amt, 0, 255);
      const b = clamp((n & 255) + amt, 0, 255);
      return `rgb(${r},${g},${b})`;
    }

    // ---------- menus ----------
    let menuWorld = 0;
    const menuTheme = (): ThemeId => (screen === 'end' ? 'sky' : WORLDS[menuWorld].theme);
    function drawMenuScene(th: Theme) {
      // a strip of ground with Zip bouncing along
      const s = scale;
      const gy = ch - 70 * s;
      ctx.fillStyle = th.ground;
      ctx.fillRect(0, gy, cw, ch - gy);
      ctx.fillStyle = th.top;
      ctx.fillRect(0, gy, cw, 8 * s);
      ctx.fillStyle = th.topHi;
      ctx.fillRect(0, gy, cw, 3 * s);
      ctx.setTransform(s * 1.6, 0, 0, s * 1.6, 0, 0);
      const zx = ((clock * 90) % (cw / s / 1.6 + 80)) - 40;
      const hop = Math.abs(Math.sin(clock * 4)) * 26;
      drawZip(zx, gy / s / 1.6 - hop, 1, 1, 1, { dash: false, charged: true, runT: clock * 14, ground: hop < 3, vy: Math.cos(clock * 4) > 0 ? -300 : 300, blink: Math.sin(clock * 0.7) > 0.98 });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (Math.random() < 0.15) burst(rand(0, cw / s), rand(0, ch / s), 1, '#fff6a0', 20, true);
      ctx.setTransform(s, 0, 0, s, 0, 0);
      drawParticles();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    function setOverlay(html: string) {
      overlay.innerHTML = html;
      overlay.hidden = !html;
    }
    function setPlayUi(on: boolean) {
      hud.hidden = !on;
      pauseBtn.hidden = !on;
      touchEl.hidden = !(on && showTouch);
    }

    function showTitle() {
      screen = 'title';
      friends.playing(false);
      stopMusic();
      setPlayUi(false);
      const stars = totalStars();
      setOverlay(`
        <div class="zd-title">
          <div class="zd-logo"><span>ZAP</span><b>⚡</b><span>DASH</span></div>
          <p class="zd-sub">Run, jump, wall jump and ZAP DASH through 4 worlds to stop King Glorp!</p>
          <button class="zd-btn zd-primary" data-a="play">▶ PLAY</button>
          <p class="zd-small">★ ${stars} / ${LEVELS.length * 3} stars${save.beatBoss ? ' · 👑 King Glorp beaten' : ''}</p>
          <div class="zd-keys for-touch"><span><kbd>◀</kbd><kbd>▶</kbd> run</span> <span><kbd>▲</kbd> jump</span> <span><kbd>⚡</kbd> zap dash</span></div>
          <div class="zd-keys for-keys">
            <span><kbd>←</kbd><kbd>→</kbd> run</span>
            <span><kbd>Space</kbd> jump</span>
            <span><kbd>Z</kbd> zap dash</span>
            <span><kbd>Esc</kbd> pause</span>
          </div>
        </div>`);
      overlay.querySelector<HTMLButtonElement>('[data-a="play"]')!.onclick = () => {
        unlockAudio();
        play('select');
        showMap();
      };
    }

    function showMap() {
      screen = 'map';
      friends.playing(false);
      stopMusic();
      setPlayUi(false);
      const next = Math.min(save.unlocked - 1, LEVELS.length - 1);
      menuWorld = Math.floor(next / 2);
      const worldsHtml = WORLDS.map((w, wi) => {
        const lv = LEVELS.map((l, i) => ({ l, i })).filter(({ l }) => l.theme === w.theme);
        return `<div class="zd-world zd-w-${w.theme}">
          <h3>World ${wi + 1}: ${w.name}</h3>
          <div class="zd-lvls">${lv
            .map(({ l, i }) => {
              const locked = i >= save.unlocked;
              const s = save.levels[l.id];
              const stars = [0, 1, 2].map((k) => `<span class="${s?.stars[k] ? 'on' : ''}">★</span>`).join('');
              return `<button class="zd-lvl ${locked ? 'locked' : ''} ${i === next ? 'zd-primary' : ''}" data-l="${i}" ${locked ? 'disabled' : ''}>
                <b>${locked ? '🔒' : l.id}</b><em>${l.name}</em>
                <span class="zd-lvstars">${stars}</span>
                ${s ? `<small>⏱ ${fmtTime(s.time)} · ⚡ ${s.bolts}</small>` : locked ? '<small>Locked</small>' : '<small>New!</small>'}
              </button>`;
            })
            .join('')}</div>
        </div>`;
      }).join('');
      setOverlay(`
        <div class="zd-map">
          <div class="zd-maphead"><button class="zd-btn small" data-a="back">◀</button><h2>Pick a level</h2><span>★ ${totalStars()}/${LEVELS.length * 3}</span></div>
          <div class="zd-worlds">${worldsHtml}</div>
        </div>`);
      overlay.querySelector<HTMLButtonElement>('[data-a="back"]')!.onclick = () => showTitle();
      overlay.querySelectorAll<HTMLButtonElement>('[data-l]').forEach((b) => {
        b.onclick = () => {
          play('select');
          startLevel(Number(b.dataset.l));
        };
        b.onmouseenter = () => (menuWorld = Math.floor(Number(b.dataset.l) / 2));
      });
      overlay.querySelector('.zd-primary')?.scrollIntoView({ block: 'center' });
    }

    function startLevel(i: number) {
      screen = 'play';
      setOverlay('');
      setPlayUi(true);
      friends.playing(true);
      banked += bolts;
      loadLevel(i);
      const def = LEVELS[i];
      showBanner(`${def.id}  ${def.name}`, 2000);
      acc = 0;
    }

    function pause() {
      if (screen !== 'play') return;
      screen = 'pause';
      stopMusic();
      for (const k of Object.keys(keys) as (keyof typeof keys)[]) keys[k] = false;
      const def = LEVELS[lvlIdx];
      setOverlay(`
        <div class="zd-panel">
          <h2>Paused</h2>
          <p>${def.id} ${def.name}</p>
          <button class="zd-btn zd-primary" data-a="resume">▶ Keep going</button>
          <button class="zd-btn" data-a="restart">↻ Restart level</button>
          <button class="zd-btn" data-a="map">🗺 Level map</button>
          <button class="zd-btn" data-a="touch">${showTouch ? 'Hide' : 'Show'} touch buttons</button>
        </div>`);
      overlay.querySelector<HTMLButtonElement>('[data-a="resume"]')!.onclick = resume;
      overlay.querySelector<HTMLButtonElement>('[data-a="restart"]')!.onclick = () => startLevel(lvlIdx);
      overlay.querySelector<HTMLButtonElement>('[data-a="map"]')!.onclick = showMap;
      overlay.querySelector<HTMLButtonElement>('[data-a="touch"]')!.onclick = () => {
        showTouch = !showTouch;
        resume();
      };
    }
    function resume() {
      if (screen !== 'pause') return;
      screen = 'play';
      setOverlay('');
      setPlayUi(true);
      startMusic(bossOn && !bossDone ? 'boss' : LEVELS[lvlIdx].theme);
    }

    function showClear(newStars: number) {
      screen = 'clear';
      roundOver(true);
      setPlayUi(false);
      const def = LEVELS[lvlIdx];
      const got = starsGot.filter(Boolean).length;
      setOverlay(`
        <div class="zd-panel zd-clear">
          <h2>LEVEL CLEAR!</h2>
          <p>${def.id} ${def.name}</p>
          <div class="zd-bigstars">${starsGot.map((g, i) => `<span class="${g ? 'on' : ''}" style="animation-delay:${0.2 + i * 0.25}s">★</span>`).join('')}</div>
          <div class="zd-stats">
            <div><b>⚡ ${bolts}</b><small>of ${boltsTotal} bolts</small></div>
            <div><b>⏱ ${fmtTime(lvlTime)}</b><small>time</small></div>
            <div><b>💥 ${deaths}</b><small>oops</small></div>
          </div>
          ${got === 3 ? '<p class="zd-yay">ALL 3 STARS! AMAZING!</p>' : newStars > 0 ? `<p class="zd-yay">+${newStars} new star${newStars > 1 ? 's' : ''}!</p>` : ''}
          <button class="zd-btn zd-primary" data-a="next">Next level ▶</button>
          <button class="zd-btn" data-a="again">↻ Play again</button>
          <button class="zd-btn" data-a="map">🗺 Level map</button>
        </div>`);
      overlay.querySelector<HTMLButtonElement>('[data-a="next"]')!.onclick = () => startLevel(lvlIdx + 1);
      overlay.querySelector<HTMLButtonElement>('[data-a="again"]')!.onclick = () => startLevel(lvlIdx);
      overlay.querySelector<HTMLButtonElement>('[data-a="map"]')!.onclick = showMap;
      offerCards('Level clear!', CARDS);
    }

    function showEnd() {
      screen = 'end';
      friends.playing(false);
      setPlayUi(false);
      startMusic('hills');
      const stars = totalStars();
      const all = stars === LEVELS.length * 3;
      setOverlay(`
        <div class="zd-panel zd-clear">
          <h2>YOU DID IT!</h2>
          <p>King Glorp is beaten and the sky is safe. Zip is the hero of the land!</p>
          <div class="zd-bigstars"><span class="on">👑</span></div>
          <p class="zd-yay">★ ${stars} / ${LEVELS.length * 3} stars</p>
          <p>${all ? 'You found EVERY star. You are a SUPER ZAPPER!' : 'Can you find every star? Go back and look for the ones you missed!'}</p>
          <button class="zd-btn zd-primary" data-a="map">🗺 Level map</button>
          <button class="zd-btn" data-a="title">Title screen</button>
        </div>`);
      overlay.querySelector<HTMLButtonElement>('[data-a="map"]')!.onclick = showMap;
      overlay.querySelector<HTMLButtonElement>('[data-a="title"]')!.onclick = showTitle;
    }

    // ---------- top buttons ----------
    const showMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
    showMute();
    muteBtn.onclick = () => {
      unlockAudio();
      setMuted(!isMuted());
      showMute();
    };
    pauseBtn.onclick = () => pause();
    root.querySelector<HTMLButtonElement>('[data-b="exit"]')!.onclick = () => onExit();
    const onBlur = () => {
      if (screen === 'play') pause();
    };
    addEventListener('blur', onBlur);

    // ---------- main loop ----------
    let last = performance.now();
    const frame = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      clock += dt;
      if (screen === 'play') {
        if (freeze > 0) freeze -= dt;
        else {
          acc += dt;
          while (acc >= STEP) {
            acc -= STEP;
            updateWorld(STEP);
            updatePlayer(STEP);
            updateEnemies(STEP);
          }
        }
        meetFriends(dt);
        updateCamera(dt);
        timeEl.textContent = `⏱ ${fmtTime(lvlTime)}`;
      } else if (screen !== 'pause') {
        for (const p of parts) {
          p.life -= dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
        parts = parts.filter((p) => p.life > 0);
      }
      draw();
      raf = requestAnimationFrame(frame);
    };
    showTitle();
    raf = requestAnimationFrame(frame);

    // for play-testing from the console (dev server only)
    if (import.meta.env.DEV) (window as unknown as { __zapDash?: unknown }).__zapDash = {
      P,
      start: (i: number) => startLevel(i),
      get enemies() {
        return enemies;
      },
      get grid() {
        return grid;
      },
    };

    return () => {
      stopped = true;
      friends.close();
      cancelAnimationFrame(raf);
      stopMusic();
      removeEventListener('keydown', onKeyDown);
      removeEventListener('keyup', onKeyUp);
      removeEventListener('resize', resize);
      removeEventListener('blur', onBlur);
      delete (window as unknown as { __zapDash?: unknown }).__zapDash;
      root.innerHTML = '';
    };
  },
};
export default game;
