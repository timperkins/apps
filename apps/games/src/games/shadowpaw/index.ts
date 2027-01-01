// Shadowpaw: a sneaky raccoon pulls off six night-time heists.
// Dodge guard flashlights, cameras and lasers, grab the treasure and get back to the van.
import './style.css';
import type { GameModule } from '../types';
import { LEVELS, type LevelDef } from './levels';
import { isMuted, play, setMuted, startSiren, stopSiren, unlockAudio } from './audio';
import * as D from './draw';
import { recordBest, recordStat } from '../../hub/account';
import { takeBoost } from '../../hub/boosts';
import { nameTag, together } from '../../net/together';

const TS = D.TS;
const PR = 10; // player radius
const GR = 11; // guard radius
const WALK = 112;
const RUN = 190;
const CHASE = 148;
const G_RANGE = 5.6 * TS;
const G_FOV = (38 * Math.PI) / 180;
const C_RANGE = 6.5 * TS;
const C_FOV = (24 * Math.PI) / 180;
const ALARM_TIME = 9;
const SAVE_KEY = 'shadowpaw-save-v1';

type Phase = 'title' | 'levels' | 'intro' | 'play' | 'paused' | 'busted' | 'won';
type GState = 'patrol' | 'look' | 'alert' | 'investigate' | 'search' | 'chase' | 'dazed';
type GadgetId = 'smoke' | 'toy' | 'zap';
const GADGETS: { id: GadgetId; icon: string; name: string }[] = [
  { id: 'smoke', icon: '💨', name: 'Smoke Bomb' },
  { id: 'toy', icon: '🦆', name: 'Squeaky Duck' },
  { id: 'zap', icon: '⚡', name: 'Zapper' },
];

interface Guard {
  x: number;
  y: number;
  dir: number;
  path: [number, number][];
  speed: number;
  wp: number;
  state: GState;
  timer: number;
  sus: number;
  tx: number; // where it's heading when investigating / chasing
  ty: number;
  hurry: boolean;
  route: [number, number][];
  routeKey: string;
  routeT: number;
  lookBase: number;
  walk: number;
  sx: number;
  sy: number;
  sdir: number;
  smokeHit: number; // id of the last smoke that dazed it
}
interface Cam {
  x: number; // origin of the view, just off the wall
  y: number;
  wx: number; // where it's drawn
  wy: number;
  base: number;
  sweep: number;
  speed: number;
  ang: number;
  sus: number;
  off: number;
}
interface Laser {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  mx: number;
  my: number;
  on: number;
  offT: number;
  phase: number;
  speed: number;
  group: number;
  dead: boolean; // turned off by a switch
  zapped: number;
  live: boolean;
  cax: number; // current position
  cay: number;
  cbx: number;
  cby: number;
}
interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  color: string;
  g?: number;
}
interface Smoke {
  id: number;
  x: number;
  y: number;
  r: number;
  t: number;
}
interface Toy {
  x: number;
  y: number;
  fx: number;
  fy: number;
  tx: number;
  ty: number;
  t: number;
  landed: boolean;
  life: number;
  squeakT: number;
}
interface Ring {
  x: number;
  y: number;
  r: number;
  max: number;
  life: number;
  color: string;
}
interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}
interface Save {
  stars: number[];
  best: number[]; // best time per level, seconds
}

const SOLID = new Set(['#', 'D', 't', '1', '2']);
const SIGHT_BLOCK = new Set(['#', '1', '2']);
const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);
const angDiff = (a: number, b: number) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};
const rand = (a: number, b: number) => a + Math.random() * (b - a);

function loadSave(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') as Partial<Save>;
    return { stars: s.stars ?? [], best: s.best ?? [] };
  } catch {
    return { stars: [], best: [] };
  }
}
function writeSave(s: Save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    /* private mode */
  }
}
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const l = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
function fmtTime(s: number) {
  const m = Math.floor(s / 60);
  const ss = Math.floor(s % 60);
  return `${m}:${ss < 10 ? '0' : ''}${ss}`;
}

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="sp">
      <canvas class="sp-canvas"></canvas>
      <div class="sp-hud" hidden>
        <div class="sp-pill lvl"></div>
        <div class="sp-pill gems"></div>
        <div class="sp-pill loot"></div>
        <div class="sp-pill keys" hidden></div>
        <div class="sp-pill time"></div>
      </div>
      <div class="sp-top">
        <button data-b="pause" title="Pause" hidden>❚❚</button>
        <button data-b="mute" title="Sound"></button>
        <button data-b="exit" title="Back to games">✕</button>
      </div>
      <div class="sp-alarm" hidden></div>
      <div class="sp-tip" hidden></div>
      <div class="sp-gadgets" hidden></div>
      <div class="sp-stick" hidden><i></i></div>
      <div class="sp-over"></div>
    </div>`;
    const wrap = root.querySelector<HTMLElement>('.sp')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.sp-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const hud = root.querySelector<HTMLElement>('.sp-hud')!;
    const hudLvl = hud.querySelector<HTMLElement>('.lvl')!;
    const hudGems = hud.querySelector<HTMLElement>('.gems')!;
    const hudLoot = hud.querySelector<HTMLElement>('.loot')!;
    const hudKeys = hud.querySelector<HTMLElement>('.keys')!;
    const hudTime = hud.querySelector<HTMLElement>('.time')!;
    const alarmEl = root.querySelector<HTMLElement>('.sp-alarm')!;
    const tipEl = root.querySelector<HTMLElement>('.sp-tip')!;
    const gadEl = root.querySelector<HTMLElement>('.sp-gadgets')!;
    const stickEl = root.querySelector<HTMLElement>('.sp-stick')!;
    const stickKnob = stickEl.querySelector<HTMLElement>('i')!;
    const over = root.querySelector<HTMLElement>('.sp-over')!;
    const muteBtn = root.querySelector<HTMLButtonElement>('[data-b="mute"]')!;
    const pauseBtn = root.querySelector<HTMLButtonElement>('[data-b="pause"]')!;

    const save = loadSave();
    let phase: Phase = 'title';
    let stopped = false;

    // ---------- level state ----------
    let li = 0;
    let L: LevelDef = LEVELS[0];
    let grid: string[][] = [];
    let W = 0;
    let H = 0;
    let staticLayer: HTMLCanvasElement | null = null;
    const player = { x: 0, y: 0, ang: 0, walk: 0, hidden: false, running: false, moving: false, hasT: false, keys: new Set<string>(), stepT: 0 };
    let checkpoint = { x: 0, y: 0 };
    /** The way in, or where the treasure was: used when you're caught 3 times in a row at a gem. */
    let safeSpot = checkpoint, cpBusts = 0;
    let guards: Guard[] = [];
    let cams: Cam[] = [];
    let lasers: Laser[] = [];
    let gemsTotal = 0;
    let gemsGot = 0;
    let gad: Record<GadgetId, number> = { smoke: 0, toy: 0, zap: 0 };
    let sel: GadgetId = 'smoke';
    let alarmT = 0;
    let spotted = false;
    let busts = 0;
    let time = 0;
    let clock = 0;
    let bustT = 0;
    let wonT = 0;
    let shake = 0;
    let flash = 0;
    let doorAnim: Record<string, number> = {};
    let van = { x: 0, y: 0, w: 0, h: 0 };
    let treasurePos = { x: 0, y: 0 };
    let smokes: Smoke[] = [];
    let smokeId = 0;
    let toys: Toy[] = [];
    let rings: Ring[] = [];
    let bits: Bit[] = [];
    let floaters: Floater[] = [];
    let zapFx: { x: number; y: number; t: number } | null = null;
    let tipShown = '';
    let zoom = 1;
    const cam = { x: 0, y: 0 };
    let lastAlarmShown = -1;

    const showMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
    showMute();

    // ---------- helpers ----------
    const tileAt = (tx: number, ty: number) => (ty < 0 || ty >= H || tx < 0 || tx >= W ? '#' : grid[ty][tx]);
    const solidAt = (px: number, py: number) => SOLID.has(tileAt(Math.floor(px / TS), Math.floor(py / TS)));
    const sightBlocked = (px: number, py: number) => SIGHT_BLOCK.has(tileAt(Math.floor(px / TS), Math.floor(py / TS)));

    function los(ax: number, ay: number, bx: number, by: number, smokeBlocks = true) {
      const d = dist(ax, ay, bx, by);
      const n = Math.ceil(d / 5);
      for (let i = 1; i < n; i++) {
        const t = i / n;
        if (sightBlocked(ax + (bx - ax) * t, ay + (by - ay) * t)) return false;
      }
      if (smokeBlocks) for (const s of smokes) if (segDist(s.x, s.y, ax, ay, bx, by) < s.r * 0.8) return false;
      return true;
    }

    function moveCircle(e: { x: number; y: number }, dx: number, dy: number, r: number) {
      const hit = (x: number, y: number) =>
        solidAt(x - r, y - r) || solidAt(x + r, y - r) || solidAt(x - r, y + r) || solidAt(x + r, y + r);
      if (!hit(e.x + dx, e.y)) e.x += dx;
      else {
        // slide around corners a little
        if (!hit(e.x + dx, e.y - 4) && dy <= 0) e.y -= Math.min(2, Math.abs(dx));
        else if (!hit(e.x + dx, e.y + 4) && dy >= 0) e.y += Math.min(2, Math.abs(dx));
      }
      if (!hit(e.x, e.y + dy)) e.y += dy;
      else {
        if (!hit(e.x - 4, e.y + dy) && dx <= 0) e.x -= Math.min(2, Math.abs(dy));
        else if (!hit(e.x + 4, e.y + dy) && dx >= 0) e.x += Math.min(2, Math.abs(dy));
      }
    }

    function bfs(sx: number, sy: number, gx: number, gy: number): [number, number][] | null {
      if (sx === gx && sy === gy) return [];
      const prev = new Int32Array(W * H).fill(-1);
      const start = sy * W + sx;
      const goal = gy * W + gx;
      prev[start] = start;
      const q = [start];
      let qi = 0;
      while (qi < q.length) {
        const cur = q[qi++];
        if (cur === goal) break;
        const cx = cur % W;
        const cy = (cur - cx) / W;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (SOLID.has(tileAt(nx, ny))) continue;
          const ni = ny * W + nx;
          if (prev[ni] !== -1) continue;
          prev[ni] = cur;
          q.push(ni);
        }
      }
      if (prev[goal] === -1) return null;
      const out: [number, number][] = [];
      let c = goal;
      while (c !== start) {
        out.push([c % W, Math.floor(c / W)]);
        c = prev[c];
      }
      return out.reverse();
    }

    function burst(x: number, y: number, n: number, colors: string[], speed = 120, grav = 0) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = rand(speed * 0.3, speed);
        bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rand(0.4, 0.9), r: rand(1.5, 3.5), color: colors[i % colors.length], g: grav });
      }
    }
    function float(x: number, y: number, text: string, color = '#fff') {
      floaters.push({ x, y, text, color, life: 0 });
    }

    // Friends sneak through the same museum, each in their own copy, so nobody can get you caught.
    // When a friend grabs the treasure you find an extra gadget in your bag.
    const friends = together<{ l: number; x: number; y: number; a: number; w: number; t: number }>(root, {
      game: 'shadowpaw', unit: ' ⭐', onChange: () => friends.playing(true),
      mix: (a, b, f) => {
        if (a.l !== b.l || Math.hypot(b.x - a.x, b.y - a.y) > 200) return b;
        let da = b.a - a.a; da -= Math.round(da / (Math.PI * 2)) * Math.PI * 2;
        return { ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, a: a.a + da * f, w: a.w + (b.w - a.w) * f };
      },
    });
    friends.playing(true);
    friends.listen<number>('done', (from, i) => {
      if (!LEVELS[i]) return;
      const id = (Object.keys(gad) as GadgetId[])[from.id % 3];
      if (phase === 'play') { gad[id]++; renderGadgets(); }
      friends.say(`💎 ${from.name} cracked ${LEVELS[i].name}!${phase === 'play' ? ' You got a gadget.' : ''}`);
    });
    const inside = () => phase !== 'title' && phase !== 'levels';
    function drawFriends(c: CanvasRenderingContext2D) {
      friends.score(save.stars.reduce((a, b) => a + (b || 0), 0));
      friends.share({ l: inside() ? li : -1, x: Math.round(player.x), y: Math.round(player.y), a: Math.round(player.ang * 100) / 100, w: Math.round(player.walk * 100) / 100, t: player.hasT ? 1 : 0 });
      if (!inside()) return;
      for (const o of friends.others()) {
        const v = o.view;
        if (!v || v.l !== li) continue;
        c.globalAlpha = 0.6;
        D.drawRaccoon(c, v.x, v.y, v.a, v.w, v.t > 0.5, 1);
        c.globalAlpha = 1;
      }
    }

    // ---------- load a level ----------
    function loadLevel(i: number) {
      li = i;
      L = LEVELS[i];
      grid = L.map.map((r) => [...r]);
      W = grid[0].length;
      H = grid.length;
      gemsTotal = 0;
      gemsGot = 0;
      let vx0 = 1e9,
        vy0 = 1e9,
        vx1 = -1,
        vy1 = -1;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const ch = grid[y][x];
          if (ch === 'P') {
            player.x = x * TS + TS / 2;
            player.y = y * TS + TS / 2;
            grid[y][x] = '.';
          } else if (ch === '$') gemsTotal++;
          else if (ch === 'T') treasurePos = { x: x * TS + TS / 2, y: y * TS + TS / 2 };
          else if (ch === 'X') {
            vx0 = Math.min(vx0, x);
            vy0 = Math.min(vy0, y);
            vx1 = Math.max(vx1, x);
            vy1 = Math.max(vy1, y);
          }
        }
      van = { x: vx0 * TS, y: vy0 * TS, w: (vx1 - vx0 + 1) * TS, h: (vy1 - vy0 + 1) * TS };
      checkpoint = safeSpot = { x: player.x, y: player.y };
      cpBusts = 0;
      player.hasT = false;
      player.keys = new Set();
      player.ang = 0;
      gad = { ...L.gadgets };
      sel = gad.smoke ? 'smoke' : gad.toy ? 'toy' : 'zap';
      alarmT = 0;
      spotted = false;
      busts = 0;
      time = 0;
      doorAnim = {};
      cams = (L.cams ?? []).map((c) => {
        const base = (c.dir * Math.PI) / 180;
        const wx = c.x * TS + TS / 2;
        const wy = c.y * TS + TS / 2;
        return { x: wx + Math.cos(base) * 20, y: wy + Math.sin(base) * 20, wx: wx + Math.cos(base) * 10, wy: wy + Math.sin(base) * 10, base, sweep: (c.sweep * Math.PI) / 180, speed: c.speed ?? 0.5, ang: base, sus: 0, off: 0 };
      });
      lasers = (L.lasers ?? []).map((l) => {
        const ax = l.a[0] * TS + TS / 2;
        const ay = l.a[1] * TS + TS / 2;
        const bx = l.b[0] * TS + TS / 2;
        const by = l.b[1] * TS + TS / 2;
        return { ax, ay, bx, by, mx: (l.move?.[0] ?? 0) * TS, my: (l.move?.[1] ?? 0) * TS, on: l.on ?? 0, offT: l.off ?? 0, phase: l.phase ?? 0, speed: l.moveSpeed ?? 0, group: l.group ?? 0, dead: false, zapped: 0, live: true, cax: ax, cay: ay, cbx: bx, cby: by };
      });
      buildStatic();
      resetActors();
      cam.x = player.x;
      cam.y = player.y;
      renderGadgets();
      updateHud();
    }

    function resetActors() {
      guards = L.guards.map((g) => {
        const [x, y] = g.path[0];
        const nx = g.path[1 % g.path.length];
        const dir = Math.atan2(nx[1] - y, nx[0] - x);
        return { x: x * TS + TS / 2, y: y * TS + TS / 2, dir, path: g.path, speed: g.speed ?? 60, wp: 1 % g.path.length, state: 'patrol' as GState, timer: 0, sus: 0, tx: 0, ty: 0, hurry: false, route: [], routeKey: '', routeT: 0, lookBase: dir, walk: 0, sx: x * TS + TS / 2, sy: y * TS + TS / 2, sdir: dir, smokeHit: -1 };
      });
      for (const c of cams) c.sus = 0;
      smokes = [];
      toys = [];
      rings = [];
      alarmT = 0;
      stopSiren();
    }

    function buildStatic() {
      const c = document.createElement('canvas');
      c.width = W * TS;
      c.height = H * TS;
      const g = c.getContext('2d')!;
      const th = L.theme;
      g.fillStyle = th.bg;
      g.fillRect(0, 0, c.width, c.height);
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const ch = grid[y][x];
          if (ch !== '#') D.drawFloor(g, x, y, ch, th);
        }
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) if (grid[y][x] !== '#' && tileAt(x, y - 1) === '#') D.drawWallShadow(g, x, y);
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const ch = grid[y][x];
          if (ch === '#') D.drawWall(g, x, y, tileAt(x, y + 1) === '#', th);
          else if (ch === 'D') D.drawDisplay(g, x, y);
          else if (ch === 't') D.drawDesk(g, x, y);
          else if (ch === 'B') D.drawCrate(g, x, y);
          else if (ch === 'p') D.drawPlant(g, x, y);
        }
      staticLayer = c;
    }

    // ---------- HUD ----------
    function updateHud() {
      hudLvl.textContent = `${li + 1}. ${L.name}`;
      hudGems.textContent = `💎 ${gemsGot}/${gemsTotal}`;
      hudLoot.textContent = player.hasT ? '💰 Got it! Back to the van!' : `🎯 ${L.treasureName}`;
      hudLoot.classList.toggle('got', player.hasT);
      const k = [...player.keys].map((c) => (c === 'r' ? '🟥' : '🟦')).join('');
      hudKeys.hidden = !k;
      hudKeys.textContent = `🔑 ${k}`;
    }
    function renderGadgets() {
      gadEl.innerHTML = '';
      GADGETS.forEach((g, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `sp-gad${sel === g.id ? ' sel' : ''}${gad[g.id] ? '' : ' empty'}`;
        b.title = g.name;
        b.innerHTML = `<i>${i + 1}</i>${g.icon}<b>${gad[g.id]}</b>`;
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          unlockAudio();
          if (phase !== 'play') return;
          sel = g.id;
          useGadget();
        });
        gadEl.appendChild(b);
      });
    }

    // ---------- gadgets ----------
    function useGadget() {
      if (gad[sel] <= 0) {
        play('nope');
        float(player.x, player.y - 20, 'Empty!', '#ff8a8a');
        renderGadgets();
        return;
      }
      gad[sel]--;
      if (sel === 'smoke') {
        smokes.push({ id: ++smokeId, x: player.x, y: player.y, r: 2.4 * TS, t: 0 });
        burst(player.x, player.y, 30, ['#c9c4d8', '#a9a3bd', '#e6e2f0'], 160);
        play('smoke');
        shake = Math.max(shake, 4);
      } else if (sel === 'toy') {
        const range = 4.5 * TS;
        let tx = player.x;
        let ty = player.y;
        const dx = Math.cos(player.ang);
        const dy = Math.sin(player.ang);
        for (let d = 0; d < range; d += 4) {
          const nx = player.x + dx * d;
          const ny = player.y + dy * d;
          if (solidAt(nx, ny)) break;
          tx = nx;
          ty = ny;
        }
        toys.push({ x: player.x, y: player.y, fx: player.x, fy: player.y, tx, ty, t: 0, landed: false, life: 5, squeakT: 0 });
        play('click');
      } else {
        zapFx = { x: player.x, y: player.y, t: 0 };
        const R = 4.5 * TS;
        let n = 0;
        for (const c of cams)
          if (dist(c.wx, c.wy, player.x, player.y) < R) {
            c.off = 7;
            c.sus = 0;
            n++;
          }
        for (const l of lasers)
          if (segDist(player.x, player.y, l.cax, l.cay, l.cbx, l.cby) < R) {
            l.zapped = 7;
            n++;
          }
        play('zap');
        burst(player.x, player.y, 24, ['#7ae8ff', '#fff', '#ffd23a'], 260);
        float(player.x, player.y - 22, n ? `Zapped ${n}!` : 'Bzzt!', '#7ae8ff');
        flash = 0.25;
      }
      renderGadgets();
    }

    // ---------- alarms and guards ----------
    function triggerAlarm(x: number, y: number) {
      if (alarmT <= 0) {
        startSiren();
        shake = Math.max(shake, 8);
        float(x, y - 24, 'ALARM!', '#ff3a4e');
      }
      alarmT = ALARM_TIME;
      spotted = true;
      for (const g of guards) {
        if (g.state === 'chase' || g.state === 'dazed') continue;
        g.state = 'investigate';
        g.tx = x;
        g.ty = y;
        g.hurry = true;
        g.sus = Math.max(g.sus, 0.5);
      }
    }

    function hearNoise(x: number, y: number, r: number, strong: boolean) {
      rings.push({ x, y, r: 0, max: r, life: 0, color: strong ? '#ffd23a' : 'rgba(255,255,255,.7)' });
      for (const g of guards) {
        if (g.state === 'chase' || g.state === 'dazed' || g.state === 'alert') continue;
        if (dist(g.x, g.y, x, y) > r) continue;
        if (g.state !== 'investigate') play('huh');
        g.state = 'investigate';
        g.tx = x;
        g.ty = y;
        g.hurry = false;
        g.sus = Math.max(g.sus, 0.3);
      }
    }

    function guardSees(g: Guard) {
      if (player.hidden || g.state === 'dazed') return false;
      const d = dist(g.x, g.y, player.x, player.y);
      const range = g.state === 'chase' ? G_RANGE * 1.3 : G_RANGE;
      if (d > range) return false;
      if (d > 22 && Math.abs(angDiff(g.dir, Math.atan2(player.y - g.y, player.x - g.x))) > (g.state === 'chase' ? G_FOV * 1.6 : G_FOV)) return false;
      return los(g.x, g.y, player.x, player.y);
    }

    /** Walks the guard toward a point. Returns true once it's there. */
    function goTo(g: Guard, x: number, y: number, speed: number, dt: number) {
      const gtx = Math.floor(x / TS);
      const gty = Math.floor(y / TS);
      const stx = Math.floor(g.x / TS);
      const sty = Math.floor(g.y / TS);
      const key = `${gtx},${gty}`;
      g.routeT -= dt;
      if (key !== g.routeKey || g.routeT <= 0) {
        const r = bfs(stx, sty, gtx, gty);
        g.routeKey = key;
        g.routeT = 0.6;
        if (!r) {
          // can't get there (a locked door): give up
          g.route = [];
          return true;
        }
        g.route = r;
      }
      let px = x;
      let py = y;
      if (g.route.length) {
        const [rx, ry] = g.route[0];
        px = rx * TS + TS / 2;
        py = ry * TS + TS / 2;
        if (stx === rx && sty === ry && dist(g.x, g.y, px, py) < 6) g.route.shift();
        if (g.route.length === 0) {
          px = x;
          py = y;
        }
      }
      const d = dist(g.x, g.y, px, py);
      const step = speed * dt;
      if (d < 1) return g.route.length === 0;
      const a = Math.atan2(py - g.y, px - g.x);
      const s = Math.min(step, d);
      moveCircle(g, Math.cos(a) * s, Math.sin(a) * s, 7);
      turnTo(g, a, dt, 6);
      g.walk += dt;
      return g.route.length === 0 && dist(g.x, g.y, x, y) < 4;
    }
    function turnTo(g: Guard, a: number, dt: number, rate: number) {
      const d = angDiff(g.dir, a);
      g.dir += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
    }

    function startChase(g: Guard) {
      g.state = 'chase';
      g.sus = 1;
      g.hurry = true;
      if (!spotted) shake = Math.max(shake, 5);
      spotted = true;
      play('spotted');
      // nearby guards come to help
      for (const o of guards) {
        if (o === g || o.state === 'chase' || o.state === 'dazed') continue;
        if (dist(o.x, o.y, g.x, g.y) < 6 * TS) {
          o.state = 'investigate';
          o.tx = player.x;
          o.ty = player.y;
          o.hurry = true;
        }
      }
    }

    function updateGuard(g: Guard, dt: number) {
      const sees = guardSees(g);
      if (sees) {
        const d = dist(g.x, g.y, player.x, player.y);
        let rate = (1.0 + 2.6 * (1 - d / G_RANGE)) * (player.running ? 1.5 : 1) * (alarmT > 0 ? 2.2 : 1);
        if (d < 2 * TS) rate *= 2;
        g.sus = Math.min(1, g.sus + rate * dt);
        g.tx = player.x;
        g.ty = player.y;
        if (g.state !== 'chase') {
          if (g.sus >= 1) startChase(g);
          else if (g.state !== 'alert') {
            if (g.state === 'patrol' || g.state === 'look' || g.state === 'search') play('huh');
            g.state = 'alert';
            g.timer = 0;
          }
        }
      } else if (g.state !== 'chase') g.sus = Math.max(0, g.sus - 0.3 * dt);

      const spd = g.speed * (g.hurry ? 1.9 : 1) * (alarmT > 0 ? 1.15 : 1);
      switch (g.state) {
        case 'patrol': {
          const [wx, wy] = g.path[g.wp];
          if (goTo(g, wx * TS + TS / 2, wy * TS + TS / 2, g.speed, dt)) {
            g.state = 'look';
            g.timer = g.path.length > 2 ? 0.5 : 1.3;
            g.lookBase = g.dir;
          }
          break;
        }
        case 'look':
          g.timer -= dt;
          g.dir = g.lookBase + Math.sin((1.3 - g.timer) * 3) * 0.7;
          if (g.timer <= 0) {
            g.wp = (g.wp + 1) % g.path.length;
            g.state = 'patrol';
          }
          break;
        case 'alert':
          turnTo(g, Math.atan2(g.ty - g.y, g.tx - g.x), dt, 8);
          if (!sees) {
            g.timer += dt;
            if (g.timer > 0.4) {
              g.state = 'investigate';
              g.hurry = false;
            }
          } else g.timer = 0;
          break;
        case 'investigate':
          if (goTo(g, g.tx, g.ty, spd, dt) || (g.route.length === 0 && g.routeKey && dist(g.x, g.y, g.tx, g.ty) < TS * 0.7)) {
            g.state = 'search';
            g.timer = 2.4;
            g.lookBase = g.dir;
            g.hurry = false;
          }
          break;
        case 'search':
          g.timer -= dt;
          g.dir = g.lookBase + Math.sin((2.4 - g.timer) * 2.4) * 1.4;
          if (g.timer <= 0) {
            g.state = 'patrol';
            g.sus = 0;
          }
          break;
        case 'chase': {
          const d = dist(g.x, g.y, player.x, player.y);
          if (sees && d < 3 * TS) {
            const a = Math.atan2(player.y - g.y, player.x - g.x);
            moveCircle(g, Math.cos(a) * CHASE * dt, Math.sin(a) * CHASE * dt, 7);
            turnTo(g, a, dt, 10);
            g.walk += dt;
          } else if (goTo(g, g.tx, g.ty, CHASE, dt) && !sees) {
            g.state = 'search';
            g.timer = 3;
            g.lookBase = g.dir;
            g.hurry = false;
            g.sus = 0.6;
          }
          if (!sees && g.route.length === 0 && !g.routeKey) g.state = 'search';
          if (d < PR + GR - 2 && !player.hidden) busted();
          else if (d < PR + GR - 2 && player.hidden && sees) busted();
          break;
        }
        case 'dazed':
          g.timer -= dt;
          g.dir += dt * 5;
          if (g.timer <= 0) {
            g.state = 'search';
            g.timer = 1.6;
            g.lookBase = g.dir;
            g.sus = 0;
          }
          break;
      }
      // smoke dazes guards inside it
      for (const s of smokes) {
        if (s.t < 4.5 && g.smokeHit !== s.id && dist(g.x, g.y, s.x, s.y) < s.r) {
          g.smokeHit = s.id;
          g.state = 'dazed';
          g.timer = 3.5;
          g.sus = 0;
          g.hurry = false;
          float(g.x, g.y - 26, '*cough*', '#d8d2e6');
        }
      }
      // ducks get checked out, then picked up
      for (const t of toys) {
        if (t.landed && dist(g.x, g.y, t.tx, t.ty) < 14) t.life = Math.min(t.life, 0.01);
      }
    }

    function busted() {
      if (phase !== 'play') return;
      phase = 'busted';
      bustT = 0;
      busts++;
      if (++cpBusts >= 3) { checkpoint = safeSpot; cpBusts = 0; }
      play('busted');
      stopSiren();
      shake = 12;
      recordStat('shadowpaw', 'Times busted');
      over.className = 'sp-over';
      over.innerHTML = `<div class="sp-busted">BUSTED!</div>`;
    }

    function respawn() {
      player.x = checkpoint.x;
      player.y = checkpoint.y;
      resetActors();
      over.innerHTML = '';
      phase = 'play';
      float(player.x, player.y - 24, player.hasT ? 'Try again! You still have the loot.' : 'Try again!', '#fff');
    }

    // ---------- player ----------
    const keys = new Set<string>();
    const stick = { active: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0 };

    function updatePlayer(dt: number) {
      let mx = 0;
      let my = 0;
      if (keys.has('arrowleft') || keys.has('a')) mx -= 1;
      if (keys.has('arrowright') || keys.has('d')) mx += 1;
      if (keys.has('arrowup') || keys.has('w')) my -= 1;
      if (keys.has('arrowdown') || keys.has('s')) my += 1;
      let run = keys.has('shift');
      if (stick.active) {
        const m = Math.hypot(stick.dx, stick.dy);
        if (m > 12) {
          mx = stick.dx / m;
          my = stick.dy / m;
          run = m > 52;
        }
      }
      const m = Math.hypot(mx, my);
      player.moving = m > 0;
      player.running = player.moving && run;
      if (m > 0) {
        mx /= m;
        my /= m;
        const sp = player.running ? RUN : WALK;
        moveCircle(player, mx * sp * dt, my * sp * dt, PR);
        const a = Math.atan2(my, mx);
        player.ang += angDiff(player.ang, a) * Math.min(1, dt * 16);
        player.walk += dt * (player.running ? 1.5 : 1);
        player.stepT -= dt;
        if (player.stepT <= 0) {
          if (player.running) {
            player.stepT = 0.28;
            play('step');
            hearNoise(player.x, player.y, 4.2 * TS, false);
          } else player.stepT = 0.4;
        }
      }
      const tx = Math.floor(player.x / TS);
      const ty = Math.floor(player.y / TS);
      const ch = tileAt(tx, ty);
      const wasHidden = player.hidden;
      player.hidden = ch === 'B' || ch === 'p' || smokes.some((s) => s.t < 5.5 && dist(s.x, s.y, player.x, player.y) < s.r * 0.75);
      if (player.hidden && !wasHidden && (ch === 'B' || ch === 'p')) play('hide');

      // pick-ups
      const cx = tx * TS + TS / 2;
      const cy = ty * TS + TS / 2;
      if (ch === '$') {
        grid[ty][tx] = '.';
        gemsGot++;
        checkpoint = { x: cx, y: cy }; // caught later? You come back here, not at the start
        cpBusts = 0;
        play('gem');
        burst(cx, cy, 14, ['#ff4fd8', '#4fe3ff', '#ffd23a', '#fff'], 140);
        float(cx, cy - 14, gemsGot === gemsTotal ? 'All gems! ★' : '+1 💎', '#ffd23a');
        updateHud();
      } else if (ch === 'T') {
        grid[ty][tx] = '.';
        player.hasT = true;
        checkpoint = safeSpot = { x: cx, y: cy };
        cpBusts = 0;
        play('treasure');
        burst(cx, cy, 40, ['#ffd23a', '#fff6b0', '#ff9a1f', '#fff'], 220);
        float(cx, cy - 20, `${L.treasureName}!`, '#ffd23a');
        flash = 0.35;
        shake = 6;
        updateHud();
      } else if (ch === 'r' || ch === 'b') {
        grid[ty][tx] = '.';
        player.keys.add(ch);
        play('card');
        burst(cx, cy, 14, [ch === 'r' ? '#ff4a5e' : '#4a8aff', '#fff'], 120);
        float(cx, cy - 14, ch === 'r' ? 'Red keycard!' : 'Blue keycard!', ch === 'r' ? '#ff8a9a' : '#8ab8ff');
        updateHud();
      } else if (ch === 'g') {
        grid[ty][tx] = '.';
        const pickId = (['zap', 'smoke', 'toy'] as GadgetId[])[(tx + ty) % 3];
        gad[pickId]++;
        play('card');
        float(cx, cy - 14, `+1 ${GADGETS.find((q) => q.id === pickId)!.icon}`, '#7ae8ff');
        renderGadgets();
      } else if (ch === 's') {
        grid[ty][tx] = 'S';
        play('switch');
        let n = 0;
        for (const l of lasers)
          if (l.group === 1) {
            l.dead = true;
            n++;
            burst((l.ax + l.bx) / 2, (l.ay + l.by) / 2, 16, ['#ff3a4e', '#fff'], 150);
          }
        float(cx, cy - 16, n ? 'Laser off!' : 'Click!', '#4adf6a');
      }
      // doors open when you walk up with the right card
      for (let y = ty - 1; y <= ty + 1; y++)
        for (let x = tx - 1; x <= tx + 1; x++) {
          const d = tileAt(x, y);
          if ((d === '1' || d === '2') && Math.abs(x - tx) + Math.abs(y - ty) === 1) {
            const need = d === '1' ? 'r' : 'b';
            const key = `${x},${y}`;
            if (player.keys.has(need)) {
              grid[y][x] = d === '1' ? 'o' : 'O';
              doorAnim[key] = 0;
              play('door');
              float(x * TS + TS / 2, y * TS, 'Door open!', '#fff');
            } else if (!doorAnim[`n${key}`] || clock - doorAnim[`n${key}`] > 3) {
              doorAnim[`n${key}`] = clock;
              play('nope');
              float(x * TS + TS / 2, y * TS, d === '1' ? 'Needs the red keycard' : 'Needs the blue keycard', d === '1' ? '#ff8a9a' : '#8ab8ff');
            }
          }
        }
      // escape!
      if (ch === 'X') {
        if (player.hasT) win();
        else if (!doorAnim.vanTip || clock - doorAnim.vanTip > 4) {
          doorAnim.vanTip = clock;
          float(player.x, player.y - 22, 'Grab the treasure first!', '#ffd23a');
        }
      }
      // lasers
      for (const l of lasers) {
        if (!l.live) continue;
        if (segDist(player.x, player.y, l.cax, l.cay, l.cbx, l.cby) < PR - 1) {
          if (alarmT < ALARM_TIME - 1) {
            burst(player.x, player.y, 18, ['#ff3a4e', '#fff'], 180);
            triggerAlarm(player.x, player.y);
          }
        }
      }
    }

    function win() {
      phase = 'won';
      wonT = 0;
      friends.send('done', li);
      stopSiren();
      play('win');
      burst(player.x, player.y, 60, ['#ffd23a', '#ff4fd8', '#4fe3ff', '#7aff6a', '#fff'], 260);
      const stars = 1 + (gemsGot === gemsTotal ? 1 : 0) + (spotted ? 0 : 1);
      const prevStars = save.stars[li] ?? 0;
      save.stars[li] = Math.max(prevStars, stars);
      if (!save.best[li] || time < save.best[li]) save.best[li] = time;
      writeSave(save);
      const cracked = save.stars.filter((s) => s > 0).length;
      const total = save.stars.reduce((a, b) => a + (b || 0), 0);
      recordBest('shadowpaw', 'Heists cracked', cracked);
      recordBest('shadowpaw', 'Stars', total);
      recordStat('shadowpaw', 'Heists done');
      setTimeout(() => {
        if (stopped || phase !== 'won') return;
        showWin(stars);
      }, 900);
    }

    // ---------- update ----------
    function update(dt: number) {
      clock += dt;
      shake = Math.max(0, shake - dt * 20);
      flash = Math.max(0, flash - dt);
      for (const k in doorAnim) if (!k.startsWith('n') && k !== 'vanTip') doorAnim[k] = Math.min(1, doorAnim[k] + dt * 3);
      if (phase === 'play') {
        time += dt;
        updatePlayer(dt);
        if ((phase as Phase) !== 'play') return;
        // lasers
        for (const l of lasers) {
          l.zapped = Math.max(0, l.zapped - dt);
          let on = !l.dead && l.zapped <= 0;
          if (on && l.on && l.offT) on = (clock + l.phase) % (l.on + l.offT) < l.on;
          l.live = on;
          let o = 0;
          if (l.speed) o = 0.5 - 0.5 * Math.cos(clock * l.speed + l.phase);
          l.cax = l.ax + l.mx * o;
          l.cay = l.ay + l.my * o;
          l.cbx = l.bx + l.mx * o;
          l.cby = l.by + l.my * o;
        }
        // cameras
        for (const c of cams) {
          c.off = Math.max(0, c.off - dt);
          c.ang = c.base + Math.sin(clock * c.speed) * c.sweep;
          if (c.off > 0) continue;
          let sees = false;
          if (!player.hidden) {
            const d = dist(c.x, c.y, player.x, player.y);
            if (d < C_RANGE && Math.abs(angDiff(c.ang, Math.atan2(player.y - c.y, player.x - c.x))) < C_FOV && los(c.x, c.y, player.x, player.y)) sees = true;
          }
          if (sees) {
            c.sus = Math.min(1, c.sus + dt * 2.2);
            if (c.sus >= 1) triggerAlarm(player.x, player.y);
          } else c.sus = Math.max(0, c.sus - dt * 0.8);
        }
        for (const g of guards) updateGuard(g, dt);
        if ((phase as Phase) !== 'play') return;
        if (alarmT > 0) {
          alarmT -= dt;
          if (alarmT <= 0) {
            stopSiren();
            float(player.x, player.y - 24, 'Alarm off. Phew!', '#4adf6a');
          }
        }
        // gadgets in the world
        for (const s of smokes) s.t += dt;
        smokes = smokes.filter((s) => s.t < 6);
        for (const t of toys) {
          if (!t.landed) {
            t.t += dt / 0.5;
            const k = Math.min(1, t.t);
            t.x = t.fx + (t.tx - t.fx) * k;
            t.y = t.fy + (t.ty - t.fy) * k - Math.sin(k * Math.PI) * 30;
            if (k >= 1) {
              t.landed = true;
              t.x = t.tx;
              t.y = t.ty;
              play('squeak');
              hearNoise(t.tx, t.ty, 7 * TS, true);
            }
          } else {
            t.life -= dt;
            t.squeakT -= dt;
            if (t.squeakT <= 0 && t.life > 0.5) {
              t.squeakT = 1.4;
              rings.push({ x: t.x, y: t.y, r: 0, max: 2 * TS, life: 0, color: '#ffd23a' });
            }
          }
        }
        toys = toys.filter((t) => t.life > 0);
        if (zapFx) {
          zapFx.t += dt;
          if (zapFx.t > 0.6) zapFx = null;
        }
        // tips
        let tip = '';
        for (const t of L.tips ?? []) if (dist(player.x, player.y, t.x * TS + TS / 2, t.y * TS + TS / 2) < 2.6 * TS) tip = t.text;
        if (tip !== tipShown) {
          tipShown = tip;
          tipEl.hidden = !tip;
          tipEl.textContent = tip;
        }
        hudTime.textContent = `⏱ ${fmtTime(time)}`;
        const a = Math.ceil(alarmT);
        if (a !== lastAlarmShown) {
          lastAlarmShown = a;
          alarmEl.hidden = a <= 0;
          alarmEl.textContent = `🚨 ALARM ${a}`;
        }
      } else if (phase === 'busted') {
        bustT += dt;
        if (bustT > 1.6) respawn();
      } else if (phase === 'won') {
        wonT += dt;
      }
      // effects
      for (const b of bits) {
        b.life += dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vx *= 0.94;
        b.vy = b.vy * 0.94 + (b.g ?? 0) * dt;
      }
      bits = bits.filter((b) => b.life < b.max);
      for (const r of rings) {
        r.life += dt;
        r.r = r.max * Math.min(1, r.life / 0.6);
      }
      rings = rings.filter((r) => r.life < 0.7);
      for (const f of floaters) {
        f.life += dt;
        f.y -= dt * 22;
      }
      floaters = floaters.filter((f) => f.life < 1.6);
    }

    // ---------- draw ----------
    let dpr = 1;
    let vw = 0;
    let vh = 0;
    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      vw = wrap.clientWidth;
      vh = wrap.clientHeight;
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const darkLayer = document.createElement('canvas');
    const dctx = darkLayer.getContext('2d')!;

    function cone(x: number, y: number, dir: number, fov: number, range: number): [number, number][] {
      const pts: [number, number][] = [[x, y]];
      const n = 22;
      for (let i = 0; i <= n; i++) {
        const a = dir - fov + (2 * fov * i) / n;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        let d = 6;
        while (d < range) {
          if (sightBlocked(x + ca * d, y + sa * d)) break;
          d += 5;
        }
        pts.push([x + ca * d, y + sa * d]);
      }
      return pts;
    }
    function polyPath(c: CanvasRenderingContext2D, pts: [number, number][]) {
      c.beginPath();
      c.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
      c.closePath();
    }

    function computeZoom() {
      const LW = W * TS;
      const LH = H * TS;
      const fit = Math.min(vw / LW, (vh - 40) / LH);
      zoom = fit * TS >= 22 ? fit : Math.min(vh / (12 * TS), vw / (11 * TS));
    }

    function draw() {
      const c = ctx;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = phase === 'title' || phase === 'levels' ? '#070612' : L.theme.bg;
      c.fillRect(0, 0, canvas.width, canvas.height);
      if (!staticLayer) return;
      computeZoom();
      const viewW = vw / zoom;
      const viewH = vh / zoom;
      const LW = W * TS;
      const LH = H * TS;
      // follow the player (or show the treasure on the intro screen)
      const fx = phase === 'title' || phase === 'levels' ? LW / 2 + Math.sin(clock * 0.2) * LW * 0.3 : player.x;
      const fy = phase === 'title' || phase === 'levels' ? LH / 2 + Math.cos(clock * 0.15) * LH * 0.25 : player.y;
      let tx = viewW >= LW ? LW / 2 : Math.max(viewW / 2, Math.min(LW - viewW / 2, fx));
      let ty = viewH >= LH ? LH / 2 : Math.max(viewH / 2, Math.min(LH - viewH / 2, fy));
      cam.x += (tx - cam.x) * 0.12;
      cam.y += (ty - cam.y) * 0.12;
      if (Math.abs(tx - cam.x) > viewW) cam.x = tx;
      if (Math.abs(ty - cam.y) > viewH) cam.y = ty;
      const sx = shake ? rand(-shake, shake) : 0;
      const sy = shake ? rand(-shake, shake) : 0;
      const ox = vw / 2 - cam.x * zoom + sx;
      const oy = vh / 2 - cam.y * zoom + sy;
      c.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * ox, dpr * oy);
      c.imageSmoothingEnabled = true;
      c.drawImage(staticLayer, 0, 0);

      // dynamic tiles
      const t = clock;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const ch = grid[y][x];
          const px = x * TS + TS / 2;
          const py = y * TS + TS / 2;
          if (ch === '$') D.drawGem(c, px, py, t, x * 3 + y * 5);
          else if (ch === 'T') D.drawTreasure(c, L.treasure, px, py, t);
          else if (ch === 'r') D.drawCard(c, px, py, '#e8304a', t);
          else if (ch === 'b') D.drawCard(c, px, py, '#3a7aff', t);
          else if (ch === 'g') D.drawGadgetBox(c, px, py, t);
          else if (ch === 's' || ch === 'S') D.drawSwitch(c, px, py, ch === 's');
          else if (ch === '1' || ch === '2' || ch === 'o' || ch === 'O') {
            const vertical = tileAt(x, y - 1) !== '#' && tileAt(x, y - 1) !== undefined && SOLID.has(tileAt(x - 1, y));
            const open = ch === 'o' || ch === 'O' ? doorAnim[`${x},${y}`] ?? 1 : 0;
            D.drawDoor(c, x, y, ch === '1' || ch === 'o' ? '#e8304a' : '#3a7aff', open, !vertical);
          }
        }
      D.drawVan(c, van.x, van.y, van.w, van.h, t, player.hasT);

      // lasers
      for (const l of lasers) {
        c.fillStyle = l.dead ? '#444' : '#ff3a4e';
        for (const [x, y] of [
          [l.cax, l.cay],
          [l.cbx, l.cby],
        ]) {
          c.beginPath();
          c.arc(x, y, 4, 0, Math.PI * 2);
          c.fill();
        }
        if (!l.live) continue;
        const fl = 0.75 + Math.random() * 0.25;
        c.lineCap = 'round';
        c.strokeStyle = `rgba(255,40,70,${0.25 * fl})`;
        c.lineWidth = 9;
        c.beginPath();
        c.moveTo(l.cax, l.cay);
        c.lineTo(l.cbx, l.cby);
        c.stroke();
        c.strokeStyle = `rgba(255,80,100,${fl})`;
        c.lineWidth = 2.5;
        c.stroke();
        c.strokeStyle = 'rgba(255,230,235,.9)';
        c.lineWidth = 1;
        c.stroke();
      }

      // toys
      for (const ty2 of toys) {
        c.save();
        c.translate(ty2.x, ty2.y);
        const sq = ty2.landed && ty2.squeakT > 1.1 ? 1.25 : 1;
        c.scale(sq, 1 / sq);
        c.fillStyle = '#ffd23a';
        c.beginPath();
        c.ellipse(0, 0, 7, 5.5, 0, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.arc(5, -4, 3.5, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#ff8a3a';
        c.fillRect(8, -4.5, 3, 2);
        c.fillStyle = '#111';
        c.fillRect(5.5, -5.5, 1.2, 1.2);
        c.restore();
      }

      // guards
      for (const g of guards) {
        const mood = g.state === 'chase' ? 'chase' : g.state === 'dazed' ? 'dazed' : g.sus > 0.05 || g.state === 'investigate' ? 'sus' : 'calm';
        D.drawGuard(c, g.x, g.y, g.dir, g.walk, mood);
      }
      // player
      if (player.hidden && (tileAt(Math.floor(player.x / TS), Math.floor(player.y / TS)) === 'B' || tileAt(Math.floor(player.x / TS), Math.floor(player.y / TS)) === 'p')) {
        // just the eyes, peeking out
        const blink = Math.sin(t * 2.5) > 0.96;
        c.fillStyle = '#fff';
        if (!blink) {
          c.beginPath();
          c.arc(player.x - 4, player.y - 2, 2.5, 0, Math.PI * 2);
          c.arc(player.x + 4, player.y - 2, 2.5, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = '#111';
          c.beginPath();
          c.arc(player.x - 4 + Math.cos(player.ang), player.y - 2 + Math.sin(player.ang), 1.2, 0, Math.PI * 2);
          c.arc(player.x + 4 + Math.cos(player.ang), player.y - 2 + Math.sin(player.ang), 1.2, 0, Math.PI * 2);
          c.fill();
        }
      } else if (phase !== 'title' && phase !== 'levels') {
        if (phase === 'busted') {
          c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 30);
        }
        D.drawRaccoon(c, player.x, player.y, player.ang, player.moving ? player.walk : 0, player.hasT, player.running ? 0 : 1);
        c.globalAlpha = 1;
      }
      drawFriends(c);
      // cameras
      for (const cm of cams) D.drawCamera(c, cm.wx, cm.wy, cm.ang, cm.sus > 0.1 || alarmT > 0, cm.off > 0);

      // ---- the night ----
      const dw = Math.ceil(vw);
      const dh = Math.ceil(vh);
      if (darkLayer.width !== dw || darkLayer.height !== dh) {
        darkLayer.width = dw;
        darkLayer.height = dh;
      }
      const dc = dctx;
      dc.setTransform(1, 0, 0, 1, 0, 0);
      dc.globalCompositeOperation = 'source-over';
      dc.clearRect(0, 0, dw, dh);
      dc.fillStyle = `rgba(4,3,18,${Math.min(0.85, L.theme.dark + 0.12)})`;
      dc.fillRect(0, 0, dw, dh);
      dc.setTransform(zoom, 0, 0, zoom, ox, oy);
      dc.globalCompositeOperation = 'destination-out';
      const light = (x: number, y: number, r: number, a: number) => {
        const gr = dc.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(0,0,0,${a})`);
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        dc.fillStyle = gr;
        dc.beginPath();
        dc.arc(x, y, r, 0, Math.PI * 2);
        dc.fill();
      };
      if (phase !== 'title' && phase !== 'levels') light(player.x, player.y, 2.8 * TS, 0.85);
      light(van.x + van.w / 2, van.y + van.h / 2, 2 * TS, 0.6);
      if (!player.hasT) light(treasurePos.x, treasurePos.y, 1.6 * TS, 0.7);
      const cones: { pts: [number, number][]; col: string }[] = [];
      for (const g of guards) {
        if (g.state === 'dazed') continue;
        const pts = cone(g.x, g.y, g.dir, g.state === 'chase' ? G_FOV * 1.6 : G_FOV, g.state === 'chase' ? G_RANGE * 1.3 : G_RANGE);
        const col = g.state === 'chase' ? '255,60,70' : g.sus > 0.05 || g.state === 'investigate' || g.state === 'alert' ? '255,160,40' : '255,235,140';
        cones.push({ pts, col });
        const gr = dc.createRadialGradient(g.x, g.y, 0, g.x, g.y, G_RANGE);
        gr.addColorStop(0, 'rgba(0,0,0,.95)');
        gr.addColorStop(1, 'rgba(0,0,0,.35)');
        dc.fillStyle = gr;
        polyPath(dc, pts);
        dc.fill();
        light(g.x, g.y, 1.2 * TS, 0.5);
      }
      for (const cm of cams) {
        if (cm.off > 0) continue;
        const pts = cone(cm.x, cm.y, cm.ang, C_FOV, C_RANGE);
        cones.push({ pts, col: cm.sus > 0.1 || alarmT > 0 ? '255,40,60' : '255,90,120' });
        dc.fillStyle = 'rgba(0,0,0,.6)';
        polyPath(dc, pts);
        dc.fill();
      }
      for (const l of lasers) if (l.live) light((l.cax + l.cbx) / 2, (l.cay + l.cby) / 2, Math.max(dist(l.cax, l.cay, l.cbx, l.cby) / 2, TS), 0.35);
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const ch = grid[y][x];
          if (ch === '$' || ch === 'r' || ch === 'b' || ch === 'g') light(x * TS + TS / 2, y * TS + TS / 2, 0.8 * TS, 0.6);
        }
      if (phase === 'title' || phase === 'levels') light(fx, fy, 4 * TS, 0.9);
      dc.globalCompositeOperation = 'source-over';
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(darkLayer, 0, 0, dw, dh, 0, 0, canvas.width, canvas.height);
      c.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * ox, dpr * oy);

      // cones in colour on top of the night
      for (const k of cones) {
        const [x0, y0] = k.pts[0];
        const gr = c.createRadialGradient(x0, y0, 0, x0, y0, G_RANGE * 1.2);
        gr.addColorStop(0, `rgba(${k.col},.32)`);
        gr.addColorStop(1, `rgba(${k.col},.04)`);
        c.fillStyle = gr;
        polyPath(c, k.pts);
        c.fill();
      }

      // smoke
      for (const s of smokes) {
        const a = s.t < 0.3 ? s.t / 0.3 : s.t > 4.5 ? Math.max(0, (6 - s.t) / 1.5) : 1;
        for (let i = 0; i < 9; i++) {
          const ang = i * 0.7 + s.t * 0.3 * (i % 2 ? 1 : -1);
          const rr = s.r * (0.35 + 0.35 * ((i * 37) % 10) / 10);
          const px = s.x + Math.cos(ang) * rr;
          const py = s.y + Math.sin(ang) * rr;
          const pr = s.r * 0.55 * Math.min(1, s.t * 3);
          const gr = c.createRadialGradient(px, py, 0, px, py, pr);
          gr.addColorStop(0, `rgba(220,215,235,${0.55 * a})`);
          gr.addColorStop(1, 'rgba(220,215,235,0)');
          c.fillStyle = gr;
          c.beginPath();
          c.arc(px, py, pr, 0, Math.PI * 2);
          c.fill();
        }
      }

      // noise rings
      for (const r of rings) {
        c.strokeStyle = r.color;
        c.globalAlpha = Math.max(0, 1 - r.life / 0.7) * 0.6;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        c.stroke();
      }
      c.globalAlpha = 1;
      // zap ring
      if (zapFx) {
        const k = zapFx.t / 0.6;
        c.strokeStyle = `rgba(122,232,255,${1 - k})`;
        c.lineWidth = 4;
        c.beginPath();
        c.arc(zapFx.x, zapFx.y, 4.5 * TS * k, 0, Math.PI * 2);
        c.stroke();
        c.lineWidth = 1.5;
        c.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + k;
          let x = zapFx.x;
          let y = zapFx.y;
          c.moveTo(x, y);
          for (let j = 1; j <= 5; j++) {
            x = zapFx.x + Math.cos(a) * j * 25 * k * 1.5 + rand(-6, 6);
            y = zapFx.y + Math.sin(a) * j * 25 * k * 1.5 + rand(-6, 6);
            c.lineTo(x, y);
          }
        }
        c.stroke();
      }
      // zapped / dead things spark
      for (const cm of cams) if (cm.off > 0 && Math.random() < 0.1) burst(cm.wx, cm.wy, 1, ['#7ae8ff'], 60);

      // guard icons and suspicion meters
      for (const g of guards) {
        const y = g.y - 24;
        if (g.state === 'dazed') {
          for (let i = 0; i < 3; i++) {
            const a = t * 4 + (i * Math.PI * 2) / 3;
            D.sparkle(c, g.x + Math.cos(a) * 10, y + 6 + Math.sin(a) * 4, 3.5);
          }
          continue;
        }
        if (g.state === 'chase') {
          bubble(c, g.x, y - Math.abs(Math.sin(t * 8)) * 3, '!', '#ff3a4e');
        } else if (g.sus > 0.02 || g.state === 'investigate' || g.state === 'alert') {
          bubble(c, g.x, y, '?', '#ffb03a');
          c.strokeStyle = '#ff3a4e';
          c.lineWidth = 3;
          c.beginPath();
          c.arc(g.x, y, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * g.sus);
          c.stroke();
        }
      }
      for (const cm of cams)
        if (cm.sus > 0.05 && cm.off <= 0) {
          c.strokeStyle = '#ff3a4e';
          c.lineWidth = 3;
          c.beginPath();
          c.arc(cm.wx, cm.wy, 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cm.sus);
          c.stroke();
        }
      // marker over the goal
      if (phase === 'play') {
        const gx = player.hasT ? van.x + van.w / 2 : treasurePos.x;
        const gy = player.hasT ? van.y - 6 : treasurePos.y - 26;
        const b = Math.sin(t * 5) * 4;
        c.fillStyle = player.hasT ? '#4adf6a' : '#ffd23a';
        c.beginPath();
        c.moveTo(gx - 7, gy - 12 + b);
        c.lineTo(gx + 7, gy - 12 + b);
        c.lineTo(gx, gy - 2 + b);
        c.closePath();
        c.fill();
        // if the goal is off screen, an arrow at the edge points to it
        const sxg = gx * zoom + ox;
        const syg = gy * zoom + oy;
        if (sxg < 0 || sxg > vw || syg < 0 || syg > vh) {
          const a = Math.atan2(syg - vh / 2, sxg - vw / 2);
          const ex = Math.max(30, Math.min(vw - 30, vw / 2 + Math.cos(a) * vw));
          const ey = Math.max(70, Math.min(vh - 90, vh / 2 + Math.sin(a) * vh));
          c.save();
          c.setTransform(dpr, 0, 0, dpr, dpr * ex, dpr * ey);
          c.rotate(a);
          c.fillStyle = player.hasT ? '#4adf6a' : '#ffd23a';
          c.beginPath();
          c.moveTo(14, 0);
          c.lineTo(-8, -10);
          c.lineTo(-4, 0);
          c.lineTo(-8, 10);
          c.closePath();
          c.fill();
          c.restore();
        }
      }
      // friends' names stay readable in the dark
      if (inside()) for (const o of friends.others()) if (o.view && o.view.l === li) nameTag(c, o, o.view.x, o.view.y - 24, 11);
      // particles
      for (const b of bits) {
        c.globalAlpha = Math.max(0, 1 - b.life / b.max);
        c.fillStyle = b.color;
        c.beginPath();
        c.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      // floating words
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (const f of floaters) {
        c.globalAlpha = Math.max(0, 1 - f.life / 1.6);
        c.font = `900 ${f.text.length <= 2 ? 22 : 13}px ui-rounded, system-ui, sans-serif`;
        c.lineWidth = 3;
        c.strokeStyle = 'rgba(0,0,0,.7)';
        c.strokeText(f.text, f.x, f.y);
        c.fillStyle = f.color;
        c.fillText(f.text, f.x, f.y);
      }
      c.globalAlpha = 1;

      // screen effects
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (alarmT > 0 && phase === 'play') {
        const a = 0.18 + 0.14 * Math.sin(clock * 9);
        const gr = c.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.3, vw / 2, vh / 2, Math.max(vw, vh) * 0.75);
        gr.addColorStop(0, 'rgba(255,0,30,0)');
        gr.addColorStop(1, `rgba(255,0,30,${a})`);
        c.fillStyle = gr;
        c.fillRect(0, 0, vw, vh);
      }
      if (player.hidden && phase === 'play') {
        const gr = c.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.35, vw / 2, vh / 2, Math.max(vw, vh) * 0.7);
        gr.addColorStop(0, 'rgba(40,20,80,0)');
        gr.addColorStop(1, 'rgba(40,20,80,.45)');
        c.fillStyle = gr;
        c.fillRect(0, 0, vw, vh);
      }
      if (flash > 0) {
        c.fillStyle = `rgba(255,255,255,${flash})`;
        c.fillRect(0, 0, vw, vh);
      }
    }
    function bubble(c: CanvasRenderingContext2D, x: number, y: number, s: string, col: string) {
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(x, y, 8.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = col;
      c.font = '900 14px ui-rounded, system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(s, x, y + 1);
    }

    // ---------- screens ----------
    function setPlayUi(on: boolean) {
      hud.hidden = !on;
      gadEl.hidden = !on;
      pauseBtn.hidden = !on;
      if (!on) {
        tipEl.hidden = true;
        tipShown = '';
        alarmEl.hidden = true;
        lastAlarmShown = -1;
        stickEl.hidden = true;
      }
    }

    function showTitle() {
      phase = 'title';
      stopSiren();
      setPlayUi(false);
      loadLevel(0);
      over.className = 'sp-over';
      over.innerHTML = `
        <div class="sp-title">
          <h1 class="sp-logo">SHADOW<span>PAW</span></h1>
          <div class="sp-slogan">Six heists. One sneaky raccoon. Zero getting caught.</div>
          <button class="sp-btn" data-a="go">Start the heist</button>
          <div class="sp-keys"><span class="for-keys">Move: WASD / arrows · Run: Shift (noisy!) · Gadgets: Space, Q / E or 1 2 3</span><span class="for-touch">Drag anywhere to move. Drag far to run (noisy!). Tap a gadget to use it.</span></div>
        </div>`;
      over.querySelector('[data-a="go"]')!.addEventListener('click', () => {
        unlockAudio();
        play('click');
        showLevels();
      });
    }

    function showLevels() {
      phase = 'levels';
      stopSiren();
      setPlayUi(false);
      const total = save.stars.reduce((a, b) => a + (b || 0), 0);
      over.className = 'sp-over dim';
      const cards = LEVELS.map((lv, i) => {
        const unlocked = i === 0 || (save.stars[i - 1] ?? 0) > 0;
        const st = save.stars[i] ?? 0;
        const stars = [0, 1, 2].map((k) => (k < st ? '★' : '<span class="no">★</span>')).join('');
        return `<button class="sp-lv" data-l="${i}" ${unlocked ? '' : 'disabled'}>
          <div class="n">${unlocked ? i + 1 : '🔒'}</div>
          <div class="t">${lv.name}</div>
          <div class="s">${stars}</div>
        </button>`;
      }).join('');
      over.innerHTML = `<div class="sp-card">
        <h2>Pick a heist</h2>
        <p>⭐ ${total} / ${LEVELS.length * 3} stars</p>
        <div class="sp-levels">${cards}</div>
        <div class="sp-btns"><button class="sp-btn alt" data-a="back">Back</button></div>
      </div>`;
      over.querySelectorAll<HTMLButtonElement>('[data-l]').forEach((b) =>
        b.addEventListener('click', () => {
          unlockAudio();
          play('click');
          startLevel(Number(b.dataset.l));
        }),
      );
      over.querySelector('[data-a="back"]')!.addEventListener('click', () => showTitle());
    }

    function startLevel(i: number) {
      loadLevel(i);
      if (takeBoost('kit')) for (const k of Object.keys(gad) as (keyof typeof gad)[]) gad[k] += 2;
      phase = 'intro';
      setPlayUi(false);
      over.className = 'sp-over dim';
      const g = L.gadgets;
      over.innerHTML = `<div class="sp-card">
        <p>Heist ${i + 1} of ${LEVELS.length}</p>
        <h2>${L.name}</h2>
        <p style="font-size:19px;color:#fff">${L.sub}</p>
        <p>Gadgets: 💨 ${g.smoke} · 🦆 ${g.toy} · ⚡ ${g.zap}</p>
        <div class="sp-list">
          ★ Escape with the treasure<br>★ Grab all ${gemsTotal} gems<br>★ Never get spotted
        </div>
        <div class="sp-btns"><button class="sp-btn" data-a="go">Let's go!</button></div>
      </div>`;
      over.querySelector('[data-a="go"]')!.addEventListener('click', begin);
    }
    function begin() {
      if (phase !== 'intro') return;
      unlockAudio();
      play('click');
      over.innerHTML = '';
      over.className = 'sp-over';
      phase = 'play';
      setPlayUi(true);
      updateHud();
    }

    function showWin(stars: number) {
      setPlayUi(false);
      const last = li === LEVELS.length - 1;
      over.className = 'sp-over dim';
      const best = save.best[li];
      over.innerHTML = `<div class="sp-card">
        <h2>${last ? 'MASTER THIEF!' : 'HEIST COMPLETE!'}</h2>
        <p>${last ? 'You stole the Shooting Star. Nobody in the city can catch Shadowpaw!' : `You got the ${L.treasureName}!`}</p>
        <div class="sp-stars"><span>★</span><span>★</span><span>★</span></div>
        <div class="sp-list">
          ★ Escaped with the treasure<br>
          <span class="${gemsGot === gemsTotal ? '' : 'x'}">★ Gems: ${gemsGot} / ${gemsTotal}</span><br>
          <span class="${spotted ? 'x' : ''}">★ ${spotted ? 'Got spotted' : 'Never spotted!'}</span><br>
          ⏱ ${fmtTime(time)}${best ? ` (best ${fmtTime(best)})` : ''} · Busted ${busts}×
        </div>
        <div class="sp-btns">
          <button class="sp-btn alt" data-a="levels">Heists</button>
          <button class="sp-btn alt" data-a="retry">Try again</button>
          ${last ? '' : '<button class="sp-btn" data-a="next">Next heist ▶</button>'}
        </div>
      </div>`;
      const spans = over.querySelectorAll<HTMLElement>('.sp-stars span');
      for (let i = 0; i < stars; i++)
        setTimeout(() => {
          if (stopped) return;
          spans[i].classList.add('on');
          play('star');
        }, 350 + i * 420);
      over.querySelector('[data-a="levels"]')!.addEventListener('click', () => showLevels());
      over.querySelector('[data-a="retry"]')!.addEventListener('click', () => startLevel(li));
      over.querySelector('[data-a="next"]')?.addEventListener('click', () => startLevel(li + 1));
    }

    function pause() {
      if (phase !== 'play') return;
      phase = 'paused';
      stopSiren();
      over.className = 'sp-over dim';
      over.innerHTML = `<div class="sp-card">
        <h2>Paused</h2>
        <p>${L.name}</p>
        <div class="sp-btns">
          <button class="sp-btn" data-a="resume">Keep sneaking</button>
          <button class="sp-btn alt" data-a="restart">Restart heist</button>
          <button class="sp-btn alt" data-a="levels">Heists</button>
        </div>
      </div>`;
      over.querySelector('[data-a="resume"]')!.addEventListener('click', resume);
      over.querySelector('[data-a="restart"]')!.addEventListener('click', () => startLevel(li));
      over.querySelector('[data-a="levels"]')!.addEventListener('click', () => showLevels());
    }
    function resume() {
      if (phase !== 'paused') return;
      over.innerHTML = '';
      over.className = 'sp-over';
      phase = 'play';
      if (alarmT > 0) startSiren();
    }

    // ---------- input ----------
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.type === 'keyup') {
        keys.delete(k);
        return;
      }
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      unlockAudio();
      keys.add(k);
      if (e.repeat) return;
      if (phase === 'intro' && (k === ' ' || k === 'enter')) begin();
      else if (phase === 'play') {
        if (k === ' ' || k === 'f') useGadget();
        else if (k === '1' || k === '2' || k === '3') {
          sel = GADGETS[Number(k) - 1].id;
          play('click');
          renderGadgets();
        } else if (k === 'q' || k === 'e') {
          const i = GADGETS.findIndex((g) => g.id === sel);
          sel = GADGETS[(i + (k === 'e' ? 1 : 2)) % 3].id;
          play('click');
          renderGadgets();
        } else if (k === 'escape' || k === 'p') pause();
      } else if (phase === 'paused' && (k === 'escape' || k === 'p')) resume();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    const onBlur = () => keys.clear();
    window.addEventListener('blur', onBlur);

    canvas.addEventListener('pointerdown', (e) => {
      unlockAudio();
      if (phase !== 'play' || e.pointerType === 'mouse') return;
      stick.active = true;
      stick.id = e.pointerId;
      stick.ox = e.clientX;
      stick.oy = e.clientY;
      stick.dx = 0;
      stick.dy = 0;
      const r = wrap.getBoundingClientRect();
      stickEl.style.left = `${e.clientX - r.left}px`;
      stickEl.style.top = `${e.clientY - r.top}px`;
      stickKnob.style.transform = '';
      stickEl.hidden = false;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!stick.active || e.pointerId !== stick.id) return;
      let dx = e.clientX - stick.ox;
      let dy = e.clientY - stick.oy;
      const m = Math.hypot(dx, dy);
      if (m > 60) {
        dx = (dx / m) * 60;
        dy = (dy / m) * 60;
      }
      stick.dx = dx;
      stick.dy = dy;
      stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      stickEl.classList.toggle('run', m > 52);
    });
    const endStick = (e: PointerEvent) => {
      if (e.pointerId !== stick.id) return;
      stick.active = false;
      stick.dx = stick.dy = 0;
      stickEl.hidden = true;
    };
    canvas.addEventListener('pointerup', endStick);
    canvas.addEventListener('pointercancel', endStick);

    muteBtn.addEventListener('click', () => {
      unlockAudio();
      setMuted(!isMuted());
      showMute();
      if (!isMuted() && alarmT > 0 && phase === 'play') startSiren();
    });
    pauseBtn.addEventListener('click', () => (phase === 'play' ? pause() : resume()));
    root.querySelector('[data-b="exit"]')!.addEventListener('click', () => onExit());

    // ---------- loop ----------
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (phase !== 'paused') update(dt);
      draw();
      raf = requestAnimationFrame(frame);
    };
    showTitle();
    raf = requestAnimationFrame(frame);

    // test hook: lets the browser play-test jump around
    (window as unknown as { __shadowpaw?: unknown }).__shadowpaw = {
      get state() {
        return { phase, li, player: { ...player, keys: [...player.keys] }, guards: guards.map((g) => ({ x: g.x, y: g.y, state: g.state, sus: g.sus })), alarmT, gemsGot, gemsTotal, spotted };
      },
      start: (i: number) => {
        startLevel(i);
        begin();
      },
      tp: (tx: number, ty: number) => {
        player.x = tx * TS + TS / 2;
        player.y = ty * TS + TS / 2;
      },
    };

    return () => {
      stopped = true;
      friends.close();
      cancelAnimationFrame(raf);
      stopSiren();
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
      delete (window as unknown as { __shadowpaw?: unknown }).__shadowpaw;
      root.innerHTML = '';
    };
  },
};

export default game;
