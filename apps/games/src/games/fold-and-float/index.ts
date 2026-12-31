// Fold & Float: a chill paper boat trip down an endless river.
// Steer gently, scoop up glimmers, flowers and golden cranes, and drift through five places.
// Nothing can sink you: bumping a rock or log just spins the boat and spills a few glimmers.
import './style.css';
import type { GameModule } from '../types';
import * as sfx from './audio';
import { recordBest, recordStat } from '../../hub/account';
import { nameTag, seeded, together } from '../../net/together';
import { ownMusic } from '../../hub/ownmusic';
import { takeBoost } from '../../hub/boosts';

const ID = 'fold-and-float';
const SAVE_KEY = 'fold-and-float-v1';
const REGION_LEN = 3600; // world units per place
const BLEND = 500; // units over which one place fades into the next
const PX_PER_M = 20;

type QuestKind = 'flower' | 'duck' | 'frog' | 'rapid' | 'glim';
interface Quest { kind: QuestKind; need: number; got: number; prize: number }
const QUESTS: Partial<Record<Kind, { icon: string; text: (n: number) => string; need: [number, number]; prize: number }>> = {
  glim: { icon: '✨', text: () => 'Scoop glimmers', need: [20, 35], prize: 15 },
  flower: { icon: '🌸', text: () => 'Scoop flowers', need: [2, 4], prize: 20 },
  duck: { icon: '🦆', text: () => 'Visit duck families', need: [1, 3], prize: 25 },
  frog: { icon: '🐸', text: () => 'Make frogs jump', need: [1, 3], prize: 25 },
  rapid: { icon: '💨', text: () => 'Ride the fast water', need: [2, 3], prize: 20 },
};
/** A new thing to look for, never the same one twice in a row. */
function newQuest(last: QuestKind | ''): Quest {
  const kinds = (Object.keys(QUESTS) as QuestKind[]).filter((k) => k !== last);
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  const q = QUESTS[kind]!, [a, b] = q.need;
  return { kind, need: a + Math.floor(Math.random() * (b - a + 1)), got: 0, prize: q.prize };
}

type Phase = 'title' | 'play' | 'paused' | 'summary';
type Kind = 'glim' | 'flower' | 'crane' | 'rock' | 'log' | 'duck' | 'frog' | 'rapid' | 'pad';
type TreeStyle = 'round' | 'maple' | 'blossom' | 'night' | 'pine';
type Weather = 'none' | 'leaves' | 'petals' | 'fireflies' | 'snow';

interface Region {
  name: string;
  ground: string;
  dark: string;
  sand: string;
  water: string;
  deep: string;
  night: number;
  tree: TreeStyle;
  weather: Weather;
  music: number; // pitch multiplier for the tune
}
const REGIONS: Region[] = [
  { name: 'Willow Meadow', ground: '#8fd16a', dark: '#6fb34f', sand: '#ecdcaa', water: '#5cc6ea', deep: '#3aa3d4', night: 0, tree: 'round', weather: 'none', music: 1 },
  { name: 'Maple Woods', ground: '#cbb35c', dark: '#a8903f', sand: '#ead19c', water: '#4fb4cb', deep: '#3a92ad', night: 0, tree: 'maple', weather: 'leaves', music: 0.89 },
  { name: 'Blossom Canyon', ground: '#dd9e7c', dark: '#b87458', sand: '#f3d4b2', water: '#5abbd3', deep: '#3c95b8', night: 0, tree: 'blossom', weather: 'petals', music: 1.12 },
  { name: 'Firefly Night', ground: '#3f6b4a', dark: '#2e5238', sand: '#9c9070', water: '#2f6a96', deep: '#234f78', night: 1, tree: 'night', weather: 'fireflies', music: 0.75 },
  { name: 'Snowy Pines', ground: '#eef4f8', dark: '#d2e0ea', sand: '#cfd9df', water: '#6cc3de', deep: '#4aa2c8', night: 0, tree: 'pine', weather: 'snow', music: 1.33 },
];

interface Boat { name: string; need: number; body: string; fold: string; edge: string; rainbow?: boolean; news?: boolean }
const BOATS: Boat[] = [
  { name: 'Classic', need: 0, body: '#fbfaf4', fold: '#dcd8cc', edge: '#9a9486' },
  { name: 'Sunny', need: 50, body: '#ffe27a', fold: '#f2c84a', edge: '#b48a1e' },
  { name: 'Bubblegum', need: 150, body: '#ffb3d1', fold: '#f58bb4', edge: '#b4527a' },
  { name: 'Sky', need: 300, body: '#a9dcff', fold: '#7cc0f0', edge: '#3f7fb0' },
  { name: 'Newspaper', need: 500, body: '#ece8dc', fold: '#d2cdbd', edge: '#6e6a60', news: true },
  { name: 'Mint', need: 800, body: '#b6f0cf', fold: '#86d8aa', edge: '#3f9a68' },
  { name: 'Golden', need: 1200, body: '#ffd76a', fold: '#e8b437', edge: '#9a6a10' },
  { name: 'Rainbow', need: 2000, body: '#fff', fold: '#eee', edge: '#7a6aa0', rainbow: true },
];
interface Rider { name: string; need: number; emoji: string }
const RIDERS: Rider[] = [
  { name: 'Nobody', need: 0, emoji: '·' },
  { name: 'Frog', need: 100, emoji: '🐸' },
  { name: 'Duckling', need: 400, emoji: '🐤' },
  { name: 'Snail', need: 1000, emoji: '🐌' },
];

interface Save { total: number; best: number; boat: number; rider: number; seen: number }
function loadSave(): Save {
  const d: Save = { total: 0, best: 0, boat: 0, rider: 0, seen: 0 };
  try {
    return { ...d, ...(JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') as Partial<Save>) };
  } catch {
    return d;
  }
}
function writeSave(s: Save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    /* private mode */
  }
}

interface Obj {
  kind: Kind;
  x: number;
  y: number;
  r: number;
  a: number; // angle (logs) or phase
  vx: number;
  vy: number;
  delay: number; // loose glimmers can't be caught right away
  t: number; // timer for animations
  state: number; // ducks: 0 calm, 1 fleeing; frogs: 0 sitting, 1 jumping
  len: number; // logs
  gone: boolean;
}
interface Ripple { x: number; y: number; r: number; life: number; max: number; color: string }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number }
interface Flake { x: number; y: number; vx: number; vy: number; a: number; spin: number; seed: number }

// ---------- the river shape ----------
const riverX = (y: number) => 75 * Math.sin(y / 560) + 42 * Math.sin(y / 241 + 1.3) + 16 * Math.sin(y / 101 + 0.4);
const riverHW = (y: number) => 118 + 28 * Math.sin(y / 430 + 2) + 10 * Math.sin(y / 150);

/** What friends see of you: your boat, where it floats and how it leans. */
interface Seen { x: number; y: number; a: number; s: number; b: number; r: number }
/** What the river is made with. While it puts things in the water it is the round's own dice, so everyone gets the same river. */
let dice: () => number = Math.random;
const rand = (a: number, b: number) => a + dice() * (b - a);
function hash(n: number) {
  let t = (n * 2654435761) >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
/** Which place a spot on the river is in, and how far it has faded from the last one. */
function regionAt(y: number) {
  const n = Math.floor(Math.max(0, y) / REGION_LEN);
  const into = Math.max(0, y) - n * REGION_LEN;
  const cur = REGIONS[n % REGIONS.length];
  const prev = REGIONS[(n + REGIONS.length - 1) % REGIONS.length];
  const t = n === 0 ? 1 : Math.min(1, into / BLEND);
  return { n, cur, prev, t };
}

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="ff">
      <canvas class="ff-canvas"></canvas>
      <div class="ff-hud" hidden>
        <div class="ff-pill"><b class="ff-glims">0</b> ✨ <span class="ff-dist">0 m</span></div>
        <div class="ff-pill ff-quest"></div>
      </div>
      <div class="ff-top">
        <button data-b="pause" title="Pause" hidden>❚❚</button>
        <button data-b="dock" title="End the trip" hidden>🏁</button>
        <button data-b="mute" title="Sound"></button>
        <button data-b="exit" title="Back to games">✕</button>
      </div>
      <div class="ff-overlay"></div>
    </div>`;
    const wrap = root.querySelector<HTMLElement>('.ff')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.ff-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const hud = root.querySelector<HTMLElement>('.ff-hud')!;
    const questEl = root.querySelector<HTMLElement>('.ff-quest')!;
    const glimsEl = root.querySelector<HTMLElement>('.ff-glims')!;
    const distEl = root.querySelector<HTMLElement>('.ff-dist')!;
    const overlay = root.querySelector<HTMLElement>('.ff-overlay')!;
    const muteBtn = root.querySelector<HTMLButtonElement>('[data-b="mute"]')!;
    const pauseBtn = root.querySelector<HTMLButtonElement>('[data-b="pause"]')!;
    const dockBtn = root.querySelector<HTMLButtonElement>('[data-b="dock"]')!;

    const save = loadSave();
    if (save.boat >= BOATS.length || BOATS[save.boat].need > save.total) save.boat = 0;
    if (save.rider >= RIDERS.length || RIDERS[save.rider].need > save.total) save.rider = 0;

    let phase: Phase = 'title';
    let stopped = false;
    let clock = 0;

    // view
    let dpr = 1;
    let scale = 1; // css px per world unit
    let viewW = 400;
    let viewH = 700;
    let camX = 0;

    // boat & trip
    const boat = { x: 0, y: 0, vx: 0, speed: 0, angle: 0, spin: 0, boost: 0, safe: 0 };
    let glims = 0;
    let combo = 0;
    let comboT = 0;
    let cranes = 0;
    /** A little thing to look for, so the river never gets sleepy. A new one comes after each. */
    let quest = newQuest('');
    let lastRegion = 0;
    let banner = '';
    let bannerT = 0;
    let objs: Obj[] = [];
    let nextSpawn = 300;
    const ripples: Ripple[] = [];
    const sparks: Spark[] = [];
    const flakes: Flake[] = [];
    let wakeT = 0;
    let musicT = 1;
    let fishT = 3;
    let toast = '';
    let toastT = 0;

    // input
    const keys = new Set<string>();
    let pointerX: number | null = null;

    const showMute = () => (muteBtn.textContent = sfx.isMuted() ? '🔇' : '🔊');
    showMute();

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      scale = Math.min(h / 720, w / 430);
      viewW = w / scale;
      viewH = h / scale;
    }
    resize();
    addEventListener('resize', resize);

    const boatSY = () => viewH * 0.74; // where the boat sits on screen, in world units from the top
    const toScreenY = (y: number) => boatSY() - (y - boat.y);

    // ---------- friends ----------
    // Everybody floats down the same river. A golden crane you find gives your friends some glimmers too.
    let river = 0, piece = 0;
    const friends = together<Seen>(root, { game: ID, unit: ' m' });
    friends.listen('crane', (from) => {
      if (phase !== 'play') return;
      glims += 5;
      say(`+5 from ${from.name}'s crane!`);
      updateHud();
    });
    function drawFriends(night: number) {
      if (phase === 'title') return;
      for (const o of friends.others()) {
        const v = o.view;
        if (!v || !BOATS[v.b]) continue;
        const sy = toScreenY(v.y);
        if (sy > -40 && sy < viewH + 40) {
          const me = { ...boat }, look = [save.boat, save.rider];
          boat.angle = v.a; boat.spin = v.s; save.boat = v.b; save.rider = RIDERS[v.r] ? v.r : 0;
          ctx.save();
          ctx.translate(v.x - me.x, sy - boatSY());
          ctx.globalAlpha = Math.hypot(v.x - me.x, v.y - me.y) < 40 ? 0.45 : 0.85;
          drawBoat(night);
          ctx.restore();
          Object.assign(boat, me); [save.boat, save.rider] = look;
          nameTag(ctx, o, v.x, sy - 40, 12);
        } else {
          const m = Math.round((v.y - boat.y) / PX_PER_M);
          nameTag(ctx, { name: `${m > 0 ? '▲' : '▼'} ${o.name} ${Math.abs(m)} m`, color: o.color }, v.x, m > 0 ? 80 : viewH - 14, 12);
        }
      }
    }

    // ---------- spawning ----------
    function mk(kind: Kind, x: number, y: number, r: number, extra: Partial<Obj> = {}): Obj {
      const o: Obj = { kind, x, y, r, a: dice() * Math.PI * 2, vx: 0, vy: 0, delay: 0, t: dice() * 10, state: 0, len: 0, gone: false, ...extra };
      objs.push(o);
      return o;
    }
    /** A spot inside the river, `edge` units away from the banks. */
    const inRiver = (y: number, edge = 30) => riverX(y) + rand(-1, 1) * Math.max(0, riverHW(y) - edge);

    function spawnAt(y: number) {
      const calm = phase === 'title';
      const roll = dice();
      const hard = Math.min(1, y / 20000); // obstacles get a little more common, never a lot
      if (roll < 0.34) {
        // a winding line of glimmers
        const n = 5 + Math.floor(dice() * 5);
        const off = rand(-0.6, 0.6);
        const wig = rand(0.3, 0.8);
        for (let i = 0; i < n; i++) {
          const yy = y + i * 26;
          mk('glim', riverX(yy) + (off + Math.sin(i * wig) * 0.25) * (riverHW(yy) - 30), yy, 9);
        }
        return 26 * n;
      }
      if (roll < 0.34 + 0.16 + hard * 0.1 && !calm) {
        // a rock or a log, with glimmers to steer for around it
        const yy = y + 40;
        if (dice() < 0.55) {
          const o = mk('rock', inRiver(yy, 50), yy, rand(15, 24));
          const side = o.x < riverX(yy) ? 1 : -1;
          for (let i = 0; i < 3; i++) mk('glim', o.x + side * (o.r + 26), yy - 26 + i * 26, 9);
        } else {
          const len = rand(55, 85);
          const o = mk('log', inRiver(yy, len * 0.6 + 20), yy, 9, { len, a: rand(-0.5, 0.5) });
          for (let i = -1; i <= 1; i++) mk('glim', o.x + i * 22, yy + 46, 9);
        }
        return 120;
      }
      if (roll < 0.62) {
        mk('flower', inRiver(y, 40), y, 14);
        if (dice() < 0.5) mk('pad', inRiver(y + 30, 30), y + 30, rand(9, 13));
        return 60;
      }
      if (roll < 0.7) {
        // a mother duck and her ducklings
        const x = inRiver(y, 50);
        const side = dice() < 0.5 ? -1 : 1;
        mk('duck', x, y, 10, { len: 1 });
        const kids = 2 + Math.floor(dice() * 3);
        for (let i = 1; i <= kids; i++) mk('duck', x - side * i * 4, y + i * 15, 6, { len: 0 });
        return 90;
      }
      if (roll < 0.77) {
        mk('frog', inRiver(y, 40), y, 13);
        return 50;
      }
      if (roll < 0.85) {
        mk('rapid', inRiver(y, 50), y, 20);
        return 70;
      }
      if (roll < 0.9) {
        mk('crane', inRiver(y, 40), y, 12);
        return 60;
      }
      // a few lily pads just to look at
      for (let i = 0; i < 3; i++) mk('pad', inRiver(y + i * 18, 25), y + i * 18, rand(8, 13));
      return 60;
    }
    function spawnAhead() {
      const ahead = boat.y + boatSY() + 120;
      while (nextSpawn < ahead) {
        if (phase === 'play') dice = seeded(river, piece++);
        nextSpawn += spawnAt(nextSpawn) + rand(70, 150);
        dice = Math.random;
      }
      const behind = boat.y - (viewH - boatSY()) - 80;
      objs = objs.filter((o) => !o.gone && o.y > behind);
    }

    // ---------- effects ----------
    function ripple(x: number, y: number, max = 1, color = 'rgba(255,255,255,.7)') {
      ripples.push({ x, y, r: 2, life: 0, max, color });
    }
    function burst(x: number, y: number, color: string, n = 8) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = rand(30, 90);
        sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rand(0.4, 0.8), color, size: rand(1.5, 3) });
      }
    }
    function say(text: string) {
      toast = text;
      toastT = 2.2;
    }

    // ---------- the trip ----------
    function resetWorld() {
      boat.x = riverX(0);
      boat.y = 0;
      boat.vx = 0;
      boat.speed = 60;
      boat.angle = 0;
      boat.spin = 0;
      boat.boost = 0;
      boat.safe = 0;
      objs = [];
      ripples.length = 0;
      sparks.length = 0;
      nextSpawn = 260;
      lastRegion = 0;
      camX = riverX(0);
    }

    function startTrip() {
      sfx.unlockAudio();
      sfx.click();
      friends.playing(true);
      river = friends.seed(); piece = 0;
      resetWorld();
      glims = takeBoost('cash') ? 15 : 0;
      cranes = 0;
      combo = 0;
      quest = newQuest('');
      phase = 'play';
      overlay.innerHTML = '';
      hud.hidden = false;
      pauseBtn.hidden = false;
      dockBtn.hidden = false;
      banner = REGIONS[0].name;
      bannerT = 3;
      sfx.regionChime();
      updateHud();
    }

    function updateHud() {
      glimsEl.textContent = String(glims);
      questEl.textContent = `${QUESTS[quest.kind]!.icon} ${QUESTS[quest.kind]!.text(quest.need)}: ${quest.got}/${quest.need}`;
      distEl.textContent = `${Math.floor(boat.y / PX_PER_M)} m`;
    }

    function found(kind: Kind) {
      if (phase !== 'play' || kind !== quest.kind) return;
      if (++quest.got >= quest.need) {
        glims += quest.prize;
        say(`+${quest.prize} You did it! ${QUESTS[quest.kind]!.icon}`);
        sfx.bigChime();
        burst(boat.x, boat.y, '#fff3a0', 24);
        quest = newQuest(quest.kind);
      }
      updateHud();
    }

    function collect(o: Obj) {
      o.gone = true;
      if (o.kind === 'glim') {
        glims += 1;
        combo = comboT > 0 ? combo + 1 : 0;
        comboT = 1.1;
        sfx.chime(combo);
        burst(o.x, o.y, '#fff3a0', 6);
      } else if (o.kind === 'flower') {
        glims += 3;
        sfx.flowerChime();
        burst(o.x, o.y, '#ffb3d6', 10);
        say('+3 🌸');
      } else if (o.kind === 'crane') {
        glims += 10;
        cranes += 1;
        friends.send('crane');
        sfx.bigChime();
        burst(o.x, o.y, '#ffd76a', 18);
        say('+10 Golden crane!');
      }
      ripple(o.x, o.y, 0.8, 'rgba(255,250,200,.8)');
      updateHud();
      found(o.kind);
    }

    function bonk(o: Obj) {
      if (boat.safe > 0) return;
      sfx.bump();
      boat.spin = 1;
      boat.safe = 1.3;
      boat.speed = 25;
      boat.boost = 0;
      boat.vx = (boat.x - o.x >= 0 ? 1 : -1) * 120;
      ripple(boat.x, boat.y, 1.4);
      // spill a few glimmers that float on ahead, so they can be caught again
      const spill = Math.min(3, glims);
      glims -= spill;
      for (let i = 0; i < spill; i++) {
        mk('glim', boat.x, boat.y + 10, 9, { vx: rand(-70, 70), vy: rand(60, 120), delay: 0.7 });
      }
      if (spill) say('Bonk! Grab them again');
      updateHud();
    }

    function endTrip() {
      if (phase !== 'play' && phase !== 'paused') return;
      sfx.click();
      const meters = Math.floor(boat.y / PX_PER_M);
      const before = save.total;
      save.total += glims;
      const newBest = meters > save.best;
      if (newBest) save.best = meters;
      writeSave(save);
      recordBest(ID, 'Farthest trip (m)', meters);
      recordStat(ID, 'Glimmers collected', glims);
      recordStat(ID, 'Trips', 1);
      const unlocked = [
        ...BOATS.filter((b) => b.need > before && b.need <= save.total).map((b) => `${b.name} boat`),
        ...RIDERS.filter((r) => r.need > before && r.need <= save.total).map((r) => `${r.emoji} ${r.name}`),
      ];
      const places = Math.min(REGIONS.length, Math.floor(boat.y / REGION_LEN) + 1);
      phase = 'summary';
      friends.playing(false);
      hud.hidden = true;
      pauseBtn.hidden = true;
      dockBtn.hidden = true;
      overlay.innerHTML = `
        <div class="ff-card">
          <h2>Lovely trip! ⛵</h2>
          <div class="ff-stats">
            <div><b>${glims}</b><span>glimmers</span></div>
            <div><b>${meters} m</b><span>${newBest ? 'new best!' : `best ${save.best} m`}</span></div>
            <div><b>${places}</b><span>${places === 1 ? 'place' : 'places'} seen</span></div>
          </div>
          ${cranes ? `<p>You found ${cranes} golden crane${cranes > 1 ? 's' : ''}!</p>` : ''}
          ${unlocked.length ? `<p class="ff-new">✨ New: ${unlocked.join(', ')}</p>` : ''}
          <p class="ff-small">${save.total} glimmers saved in total</p>
          <div class="ff-row">
            <button class="ff-btn" data-b="again">Float again</button>
            <button class="ff-btn ghost" data-b="home">Change boat</button>
          </div>
        </div>`;
    }

    function setPaused(p: boolean) {
      if (p && phase === 'play') {
        phase = 'paused';
        overlay.innerHTML = `<div class="ff-card"><h2>Resting on the bank</h2>
          <div class="ff-row"><button class="ff-btn" data-b="resume">Keep floating</button>
          <button class="ff-btn ghost" data-b="dock">End trip</button></div></div>`;
        sfx.setWater(0.3);
      } else if (!p && phase === 'paused') {
        phase = 'play';
        overlay.innerHTML = '';
      }
    }

    function showTitle() {
      phase = 'title';
      friends.playing(false);
      hud.hidden = true;
      pauseBtn.hidden = true;
      dockBtn.hidden = true;
      resetWorld();
      const boatsHtml = BOATS.map((b, i) => {
        const locked = b.need > save.total;
        const fill = b.rainbow ? 'linear-gradient(90deg,#ff8a8a,#ffd36b,#8fe38f,#7cc0ff,#c49bff)' : b.body;
        return `<button class="ff-pick${i === save.boat ? ' on' : ''}" data-boat="${i}" ${locked ? 'disabled' : ''} title="${b.name}">
          <i style="background:${fill};border-color:${b.edge}"></i><span>${locked ? `🔒 ${b.need}` : b.name}</span></button>`;
      }).join('');
      const ridersHtml = RIDERS.map((r, i) => {
        const locked = r.need > save.total;
        return `<button class="ff-pick${i === save.rider ? ' on' : ''}" data-rider="${i}" ${locked ? 'disabled' : ''} title="${r.name}">
          <i class="emo">${r.emoji}</i><span>${locked ? `🔒 ${r.need}` : r.name}</span></button>`;
      }).join('');
      overlay.innerHTML = `
        <div class="ff-card ff-title">
          <h1>Fold <span>&amp;</span> Float</h1>
          <p class="ff-tag">Drift a paper boat down a never-ending river. Nothing can sink you.</p>
          <button class="ff-btn big" data-b="go">Float away</button>
          <h3>Your boat</h3>
          <div class="ff-picks">${boatsHtml}</div>
          <h3>Passenger</h3>
          <div class="ff-picks">${ridersHtml}</div>
          <p class="ff-small">${save.total} glimmers saved${save.best ? ` · farthest trip ${save.best} m` : ''}</p>
          <p class="ff-small">Steer with ← → (or A D), or hold and drag. Scoop up ✨ glimmers, 🌸 flowers and golden cranes. Ride the ⇧ arrows for a speed boost.</p>
        </div>`;
    }

    // ---------- buttons ----------
    wrap.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest<HTMLElement>('[data-b]')?.dataset.b;
      const pickBoat = t.closest<HTMLElement>('[data-boat]');
      const pickRider = t.closest<HTMLElement>('[data-rider]');
      if (pickBoat) {
        save.boat = Number(pickBoat.dataset.boat);
        writeSave(save);
        sfx.unlockAudio();
        sfx.click();
        overlay.querySelectorAll('[data-boat]').forEach((x) => x.classList.toggle('on', x === pickBoat));
        return;
      }
      if (pickRider) {
        save.rider = Number(pickRider.dataset.rider);
        writeSave(save);
        sfx.unlockAudio();
        sfx.click();
        overlay.querySelectorAll('[data-rider]').forEach((x) => x.classList.toggle('on', x === pickRider));
        return;
      }
      if (!b) return;
      if (b === 'go' || b === 'again') startTrip();
      else if (b === 'home') showTitle();
      else if (b === 'pause') setPaused(phase === 'play');
      else if (b === 'resume') setPaused(false);
      else if (b === 'dock') endTrip();
      else if (b === 'mute') {
        sfx.unlockAudio();
        sfx.setMuted(!sfx.isMuted());
        showMute();
      } else if (b === 'exit') onExit();
    });

    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.type === 'keyup') {
        keys.delete(k);
        return;
      }
      if (['arrowleft', 'arrowright', 'a', 'd'].includes(k)) {
        keys.add(k);
        e.preventDefault();
      } else if (k === ' ' || k === 'enter') {
        if (phase === 'title' || phase === 'summary') startTrip();
        else if (phase === 'paused') setPaused(false);
        e.preventDefault();
      } else if (k === 'p' || k === 'escape') {
        if (phase === 'play') setPaused(true);
        else if (phase === 'paused') setPaused(false);
      }
    };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    const blur = () => {
      keys.clear();
      pointerX = null;
      if (phase === 'play') setPaused(true);
    };
    addEventListener('blur', blur);

    const pointerWorldX = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return camX + (e.clientX - r.left - r.width / 2) / scale;
    };
    canvas.addEventListener('pointerdown', (e) => {
      sfx.unlockAudio();
      pointerX = pointerWorldX(e);
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (pointerX !== null) pointerX = pointerWorldX(e);
    });
    const up = () => (pointerX = null);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);

    // ---------- update ----------
    function update(dt: number) {
      clock += dt;
      const playing = phase === 'play';
      const moving = playing || phase === 'title';
      if (toastT > 0) toastT -= dt;
      if (bannerT > 0) bannerT -= dt;

      if (moving) {
        // steering
        if (phase === 'title') {
          // the boat drifts by itself behind the title screen
          const target = riverX(boat.y + 90) + Math.sin(clock * 0.5) * 30;
          boat.vx += (Math.max(-90, Math.min(90, (target - boat.x) * 1.5)) - boat.vx) * Math.min(1, dt * 3);
        } else if (pointerX !== null) {
          const want = Math.max(-260, Math.min(260, (pointerX - boat.x) * 4));
          boat.vx += (want - boat.vx) * Math.min(1, dt * 8);
        } else {
          const dir = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
          if (dir) boat.vx += dir * 700 * dt;
          else boat.vx *= Math.pow(0.04, dt);
          boat.vx = Math.max(-230, Math.min(230, boat.vx));
        }
        // forward drift: gentle, a bit quicker the farther you go, plus rapids boosts
        const cruise = phase === 'title' ? 70 : 115 + Math.min(45, boat.y / 700);
        const target = boat.boost > 0 ? 250 : cruise;
        boat.speed += (target - boat.speed) * Math.min(1, dt * (boat.boost > 0 ? 3 : 0.9));
        boat.boost = Math.max(0, boat.boost - dt);
        boat.safe = Math.max(0, boat.safe - dt);
        boat.spin = Math.max(0, boat.spin - dt * 1.2);
        boat.x += boat.vx * dt;
        boat.y += boat.speed * dt;
        // soft banks
        const cx = riverX(boat.y);
        const lim = riverHW(boat.y) - 13;
        if (Math.abs(boat.x - cx) > lim) {
          const side = Math.sign(boat.x - cx);
          boat.x = cx + side * lim;
          if (Math.abs(boat.vx) > 60 && boat.vx * side > 0) {
            sfx.bankBrush();
            ripple(boat.x + side * 6, boat.y, 0.8);
          }
          if (boat.vx * side > 0) boat.vx = -side * Math.abs(boat.vx) * 0.25;
        }
        boat.angle = Math.atan2(boat.vx, boat.speed + 40) * 0.8;

        // wake
        wakeT -= dt;
        if (wakeT <= 0) {
          wakeT = 0.09;
          ripple(boat.x - Math.sin(boat.angle) * 20, boat.y - 20, 1.1, 'rgba(255,255,255,.45)');
        }

        // places
        const reg = regionAt(boat.y);
        if (playing && reg.n !== lastRegion) {
          lastRegion = reg.n;
          banner = reg.cur.name;
          bannerT = 3;
          sfx.regionChime();
        }
        ownMusic(playing);
        if (playing) {
          musicT -= dt;
          if (musicT <= 0) {
            sfx.musicNote(reg.cur.music);
            musicT = Math.random() < 0.25 ? rand(1.4, 2.2) : rand(0.55, 0.95);
          }
        }
        sfx.setWater(playing ? 0.8 : 0.5);

        spawnAhead();
        if (comboT > 0) comboT -= dt;

        // objects
        for (const o of objs) {
          o.t += dt;
          if (o.delay > 0) o.delay -= dt;
          const dx = o.x - boat.x;
          const dy = o.y - boat.y;
          const d = Math.hypot(dx, dy);
          if (o.kind === 'glim' || o.kind === 'flower' || o.kind === 'crane') {
            if (o.vx || o.vy) {
              o.x += o.vx * dt;
              o.y += o.vy * dt;
              o.vx *= Math.pow(0.2, dt);
              o.vy *= Math.pow(0.2, dt);
              if (Math.abs(o.vx) + Math.abs(o.vy) < 2) o.vx = o.vy = 0;
              const c = riverX(o.y);
              const l = riverHW(o.y) - 15;
              if (Math.abs(o.x - c) > l) o.x = c + Math.sign(o.x - c) * l;
            }
            if (o.kind === 'crane') o.x += Math.sin(o.t * 0.8) * 12 * dt;
            if (!playing || o.delay > 0) continue;
            // a gentle magnet so near misses still count
            if (d < 48 && d > 1) {
              const pull = (48 - d) * 5 * dt;
              o.x -= (dx / d) * pull;
              o.y -= (dy / d) * pull;
            }
            if (d < o.r + 16) collect(o);
          } else if (o.kind === 'rock') {
            if (playing && d < o.r + 12) bonk(o);
          } else if (o.kind === 'log') {
            // distance from the boat to the log's middle line
            const ux = Math.cos(o.a);
            const uy = Math.sin(o.a);
            const along = Math.max(-o.len / 2, Math.min(o.len / 2, -dx * ux - dy * uy));
            const px = o.x + ux * along - boat.x;
            const py = o.y + uy * along - boat.y;
            if (playing && Math.hypot(px, py) < o.r + 12) bonk(o);
          } else if (o.kind === 'duck') {
            if (o.state === 0) {
              o.x += Math.sin(o.t * 0.7 + o.a) * 10 * dt;
              if (d < 80) {
                o.state = 1;
                o.vx = (dx >= 0 ? 1 : -1) * rand(60, 90);
                if (o.len === 1) { sfx.quack(); found('duck'); }
              }
            } else {
              o.x += o.vx * dt;
              o.vx *= Math.pow(0.4, dt);
              const c = riverX(o.y);
              const l = riverHW(o.y) - 10;
              if (Math.abs(o.x - c) > l) o.x = c + Math.sign(o.x - c) * l;
              if (Math.random() < dt * 4) ripple(o.x, o.y - 4, 0.4, 'rgba(255,255,255,.5)');
            }
          } else if (o.kind === 'frog') {
            if (o.state === 0 && d < 75) {
              o.state = 1;
              o.t = 0;
              sfx.ribbit();
              found('frog');
            } else if (o.state === 1 && o.t > 0.55) {
              o.gone = true;
              sfx.splash();
              ripple(o.x + o.vx, o.y + 10, 1, 'rgba(255,255,255,.7)');
            }
          } else if (o.kind === 'rapid') {
            if (playing && d < o.r + 12 && boat.boost <= 0.6) {
              boat.boost = 1.6;
              found('rapid');
              sfx.whoosh();
              say('Wheee!');
            }
          }
        }

        // jumping fish, just for fun
        fishT -= dt;
        if (fishT <= 0) {
          fishT = rand(4, 9);
          const fy = boat.y + rand(120, boatSY() - 60);
          const o = mk('pad', inRiver(fy, 30), fy, 0, { state: 9 });
          o.t = 0;
        }
      }

      // effects keep going even while paused, slowed down
      const fx = phase === 'paused' ? dt * 0.3 : dt;
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.life += fx;
        r.r += fx * 22;
        if (r.life > r.max) ripples.splice(i, 1);
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += fx;
        s.x += s.vx * fx;
        s.y += s.vy * fx;
        if (s.life > s.max) sparks.splice(i, 1);
      }
      updateWeather(fx);

      // camera follows the river, leaning toward the boat
      const camTarget = riverX(boat.y + 80) * 0.6 + boat.x * 0.4;
      camX += (camTarget - camX) * Math.min(1, dt * 2.5);
      if (playing) updateHud();
    }

    // ---------- weather ----------
    function updateWeather(dt: number) {
      const reg = regionAt(boat.y);
      const w = reg.t < 1 && reg.t < 0.5 ? reg.prev.weather : reg.cur.weather;
      const want = w === 'none' ? 0 : w === 'fireflies' ? 26 : w === 'snow' ? 70 : 28;
      while (flakes.length < want) {
        flakes.push({ x: Math.random() * viewW, y: Math.random() * viewH, vx: 0, vy: 0, a: Math.random() * 6, spin: rand(-2, 2), seed: Math.random() * 100 });
      }
      if (flakes.length > want) flakes.splice(want);
      for (const f of flakes) {
        f.a += f.spin * dt;
        if (w === 'fireflies') {
          f.x += Math.sin(clock * 0.7 + f.seed) * 14 * dt;
          f.y += (Math.cos(clock * 0.5 + f.seed) * 10 + (phase === 'paused' ? 0 : boat.speed * 0.15)) * dt;
        } else {
          const fall = w === 'snow' ? 40 : 30;
          f.x += (Math.sin(clock + f.seed) * 25 + (w === 'snow' ? 6 : 18)) * dt;
          f.y += (fall + Math.sin(clock * 2 + f.seed) * 8 + boat.speed * 0.3) * dt;
        }
        if (f.y > viewH + 10) {
          f.y = -10;
          f.x = Math.random() * viewW;
        }
        if (f.x > viewW + 10) f.x = -10;
        if (f.x < -10) f.x = viewW + 10;
      }
    }

    // ---------- drawing ----------
    function regionColors(y: number) {
      const r = regionAt(y);
      const t = r.t;
      return {
        ground: mix(r.prev.ground, r.cur.ground, t),
        dark: mix(r.prev.dark, r.cur.dark, t),
        sand: mix(r.prev.sand, r.cur.sand, t),
        water: mix(r.prev.water, r.cur.water, t),
        deep: mix(r.prev.deep, r.cur.deep, t),
        night: r.prev.night * (1 - t) + r.cur.night * t,
        tree: t < 0.5 ? r.prev.tree : r.cur.tree,
      };
    }

    function drawTree(style: TreeStyle, x: number, y: number, s: number, rnd: number) {
      ctx.fillStyle = 'rgba(0,0,0,.16)';
      ctx.beginPath();
      ctx.ellipse(x + s * 0.25, y + s * 0.3, s, s * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      if (style === 'pine') {
        for (let i = 0; i < 3; i++) {
          const w = s * (1 - i * 0.25);
          const yy = y + s * 0.4 - i * s * 0.45;
          ctx.fillStyle = '#2f6b4f';
          ctx.beginPath();
          ctx.moveTo(x - w, yy);
          ctx.lineTo(x + w, yy);
          ctx.lineTo(x, yy - s * 0.8);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.moveTo(x - w * 0.35, yy - s * 0.52);
          ctx.lineTo(x + w * 0.35, yy - s * 0.52);
          ctx.lineTo(x, yy - s * 0.8);
          ctx.closePath();
          ctx.fill();
        }
        return;
      }
      if (style === 'blossom' && rnd < 0.35) {
        // a red canyon rock
        ctx.fillStyle = '#a65a3e';
        ctx.beginPath();
        ctx.ellipse(x, y, s * 0.9, s * 0.65, rnd * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#c9785a';
        ctx.beginPath();
        ctx.ellipse(x - s * 0.2, y - s * 0.15, s * 0.55, s * 0.38, rnd * 3, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      const cols: Record<TreeStyle, [string, string, string]> = {
        round: ['#3f8f3a', '#56ab48', '#79c766'],
        maple: rnd < 0.5 ? ['#c4502a', '#e0703a', '#f39a52'] : ['#c98a1e', '#e6aa2e', '#f6cb5a'],
        blossom: ['#d97aa8', '#f19cc4', '#ffc8e0'],
        night: ['#1f3d2a', '#2a5036', '#386645'],
        pine: ['', '', ''],
      };
      const [c1, c2, c3] = cols[style];
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.arc(x - s * 0.15, y - s * 0.15, s * 0.75, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c3;
      ctx.beginPath();
      ctx.arc(x - s * 0.35, y - s * 0.35, s * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawBanks(top: number, bottom: number) {
      // trees, bushes and flowers placed by chunk so they're always in the same spot
      const CH = 70;
      const half = viewW / 2 + 40;
      for (let k = Math.floor(bottom / CH) - 1; k <= Math.ceil(top / CH) + 1; k++) {
        const rnd = hash(k + 1000);
        const yb = k * CH;
        const style = regionColors(yb).tree;
        for (let side = -1; side <= 1; side += 2) {
          for (let i = 0; i < 4; i++) {
            const y = yb + rnd() * CH;
            const edge = riverX(y) + side * (riverHW(y) + 18);
            const x = edge + side * (rnd() * rnd() * 520 + 10);
            const sz = 12 + rnd() * 18;
            const kind = rnd();
            if (Math.abs(x - camX) > half + sz) continue;
            const sy = toScreenY(y);
            if (kind < 0.55) drawTree(style, x + side * sz * 0.6, sy, sz, rnd());
            else if (kind < 0.8) {
              // flowers or snowy tufts
              ctx.fillStyle = style === 'pine' ? '#fff' : style === 'night' ? '#cfe86a' : ['#fff', '#ffd1e6', '#ffe66b', '#c9b4ff'][Math.floor(rnd() * 4)];
              for (let j = 0; j < 4; j++) {
                ctx.beginPath();
                ctx.arc(x + Math.cos(j * 2.1) * 6, sy + Math.sin(j * 2.1) * 4, 2.2, 0, Math.PI * 2);
                ctx.fill();
              }
            } else {
              ctx.fillStyle = 'rgba(0,0,0,.08)';
              ctx.beginPath();
              ctx.ellipse(x, sy, sz * 0.6, sz * 0.3, 0, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
    }

    function drawRiver(top: number, bottom: number) {
      const step = 10;
      const band = (pad: number, color: string | CanvasGradient) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let y = bottom - step; y <= top + step; y += step) ctx.lineTo(riverX(y) - riverHW(y) * pad - (pad > 1 ? 10 : 0), toScreenY(y));
        for (let y = top + step; y >= bottom - step; y -= step) ctx.lineTo(riverX(y) + riverHW(y) * pad + (pad > 1 ? 10 : 0), toScreenY(y));
        ctx.closePath();
        ctx.fill();
      };
      const mid = regionColors(boat.y + 100);
      band(1.0001, mid.sand);
      // the sand is a gradient strip; water goes on top
      const g = ctx.createLinearGradient(0, 0, 0, viewH);
      const ct = regionColors(top);
      const cb = regionColors(bottom);
      g.addColorStop(0, ct.water);
      g.addColorStop(1, cb.water);
      band(1, g);
      ctx.globalAlpha = 0.55;
      const g2 = ctx.createLinearGradient(0, 0, 0, viewH);
      g2.addColorStop(0, ct.deep);
      g2.addColorStop(1, cb.deep);
      band(0.55, g2);
      ctx.globalAlpha = 1;
      // sand edges
      ctx.strokeStyle = mid.sand;
      ctx.lineWidth = 9;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        for (let y = bottom - step; y <= top + step; y += step) ctx.lineTo(riverX(y) + side * (riverHW(y) + 3), toScreenY(y));
        ctx.stroke();
      }
      // flowing light streaks
      ctx.strokeStyle = 'rgba(255,255,255,.28)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      const flow = clock * 25;
      const S = 46;
      for (let k = Math.floor((bottom + flow) / S) - 1; k <= Math.ceil((top + flow) / S) + 1; k++) {
        const rnd = hash(k * 7 + 3);
        for (let i = 0; i < 3; i++) {
          const wy = k * S + rnd() * S - flow;
          const x = riverX(wy) + (rnd() * 2 - 1) * (riverHW(wy) - 20);
          const len = 8 + rnd() * 14;
          const sy = toScreenY(wy);
          ctx.beginPath();
          ctx.moveTo(x, sy);
          ctx.lineTo(x + 2, sy + len);
          ctx.stroke();
        }
      }
    }

    function star(x: number, y: number, r: number) {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 - Math.PI / 2;
        const rr = i % 2 ? r * 0.38 : r;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    }

    function drawObj(o: Obj, night: number) {
      const sy = toScreenY(o.y);
      const x = o.x;
      if (o.kind === 'glim') {
        const bob = 1 + Math.sin(o.t * 4) * 0.15;
        if (night > 0.5) {
          ctx.fillStyle = 'rgba(220,255,140,.35)';
          ctx.beginPath();
          ctx.arc(x, sy, 10 * bob, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#f6ffb0';
          ctx.beginPath();
          ctx.arc(x, sy, 3.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(255,240,150,.35)';
          ctx.beginPath();
          ctx.arc(x, sy, 10 * bob, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffe45c';
          star(x, sy, 8 * bob);
          ctx.fillStyle = '#fff';
          star(x, sy, 3.5 * bob);
        }
      } else if (o.kind === 'pad') {
        if (o.state === 9) {
          // a fish hopping out and back in
          const p = o.t / 0.9;
          if (p > 1) {
            if (!o.gone) {
              ripple(x + 24, o.y, 0.9);
              o.gone = true;
            }
            return;
          }
          if (o.t < 0.02) ripple(x, o.y, 0.6);
          const hx = x + p * 24;
          const hy = sy - Math.sin(p * Math.PI) * 22;
          ctx.save();
          ctx.translate(hx, hy);
          ctx.rotate(-Math.PI / 2 + (p - 0.5) * 2.4);
          ctx.fillStyle = '#ff9a3c';
          ctx.beginPath();
          ctx.ellipse(0, 0, 8, 4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(-6, 0);
          ctx.lineTo(-12, -4);
          ctx.lineTo(-12, 4);
          ctx.fill();
          ctx.restore();
          return;
        }
        drawPad(x, sy, o.r, o.a);
      } else if (o.kind === 'flower') {
        drawPad(x, sy, o.r, o.a);
        const bob = 1 + Math.sin(o.t * 2) * 0.06;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + o.a;
          ctx.fillStyle = i % 2 ? '#ff9cc8' : '#ffc4de';
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(a) * 5 * bob, sy + Math.sin(a) * 5 * bob, 5, 3, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(x, sy, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (o.kind === 'crane') {
        const flap = Math.sin(o.t * 3) * 0.35 + 0.8;
        ctx.fillStyle = 'rgba(255,215,100,.3)';
        ctx.beginPath();
        ctx.arc(x, sy, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e8b437';
        ctx.beginPath();
        ctx.moveTo(x, sy - 3);
        ctx.lineTo(x - 16 * flap, sy - 8);
        ctx.lineTo(x - 4, sy + 4);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x, sy - 3);
        ctx.lineTo(x + 16 * flap, sy - 8);
        ctx.lineTo(x + 4, sy + 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffd76a';
        ctx.beginPath();
        ctx.moveTo(x, sy - 12);
        ctx.lineTo(x + 4, sy);
        ctx.lineTo(x, sy + 10);
        ctx.lineTo(x - 4, sy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#9a6a10';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, sy - 12);
        ctx.lineTo(x, sy + 10);
        ctx.stroke();
      } else if (o.kind === 'rock') {
        ctx.fillStyle = 'rgba(255,255,255,.35)';
        ctx.beginPath();
        ctx.ellipse(x, sy + 3, o.r + 6 + Math.sin(clock * 3 + o.a) * 1.5, o.r * 0.8 + 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7d8590';
        ctx.beginPath();
        ctx.ellipse(x, sy, o.r, o.r * 0.82, o.a, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#a2aab4';
        ctx.beginPath();
        ctx.ellipse(x - o.r * 0.25, sy - o.r * 0.22, o.r * 0.55, o.r * 0.4, o.a, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6fa75a';
        ctx.beginPath();
        ctx.ellipse(x + o.r * 0.3, sy + o.r * 0.25, o.r * 0.35, o.r * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (o.kind === 'log') {
        ctx.save();
        ctx.translate(x, sy);
        ctx.rotate(-o.a);
        ctx.fillStyle = 'rgba(255,255,255,.3)';
        ctx.beginPath();
        ctx.ellipse(0, 2, o.len / 2 + 8, o.r + 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7a5130';
        ctx.beginPath();
        ctx.roundRect(-o.len / 2, -o.r, o.len, o.r * 2, o.r);
        ctx.fill();
        ctx.strokeStyle = '#5c3a1e';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-o.len / 2 + 8, -2);
        ctx.lineTo(o.len / 2 - 12, -3);
        ctx.moveTo(-o.len / 2 + 14, 3);
        ctx.lineTo(o.len / 2 - 8, 4);
        ctx.stroke();
        ctx.fillStyle = '#d9b07a';
        ctx.beginPath();
        ctx.ellipse(o.len / 2 - 2, 0, 4, o.r - 1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (o.kind === 'duck') {
        const big = o.len === 1;
        const s = big ? 1 : 0.6;
        const face = o.state === 1 ? Math.sign(o.vx) * 0.6 : Math.sin(o.t * 0.7 + o.a) * 0.3;
        ctx.save();
        ctx.translate(x, sy);
        ctx.rotate(face);
        ctx.scale(s, s);
        ctx.fillStyle = 'rgba(255,255,255,.3)';
        ctx.beginPath();
        ctx.ellipse(0, 2, 13, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = big ? '#a2774d' : '#ffd84a';
        ctx.beginPath();
        ctx.ellipse(0, 2, 9, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = big ? '#2f7a4a' : '#ffe36e';
        ctx.beginPath();
        ctx.arc(0, -6, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff9a2a';
        ctx.beginPath();
        ctx.ellipse(0, -11, 2.5, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (o.kind === 'frog') {
        drawPad(x, sy, o.r, o.a);
        let fx = x;
        let fy = sy;
        let fs = 1;
        if (o.state === 1) {
          const p = Math.min(1, o.t / 0.55);
          o.vx = o.x > riverX(o.y) ? -30 : 30;
          fx = x + o.vx * p;
          fy = sy - Math.sin(p * Math.PI) * 18;
          fs = 1 + Math.sin(p * Math.PI) * 0.3;
        }
        ctx.fillStyle = '#4caf50';
        ctx.beginPath();
        ctx.ellipse(fx, fy, 6 * fs, 7 * fs, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(fx - 3 * fs, fy - 6 * fs, 2.4 * fs, 0, Math.PI * 2);
        ctx.arc(fx + 3 * fs, fy - 6 * fs, 2.4 * fs, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.arc(fx - 3 * fs, fy - 6.5 * fs, 1.1 * fs, 0, Math.PI * 2);
        ctx.arc(fx + 3 * fs, fy - 6.5 * fs, 1.1 * fs, 0, Math.PI * 2);
        ctx.fill();
      } else if (o.kind === 'rapid') {
        const pulse = 0.55 + Math.sin(clock * 5 + o.a) * 0.25;
        ctx.strokeStyle = `rgba(255,255,255,${pulse})`;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 0; i < 3; i++) {
          const yy = sy + 14 - i * 13 - ((clock * 20) % 13);
          ctx.beginPath();
          ctx.moveTo(x - 11, yy + 7);
          ctx.lineTo(x, yy);
          ctx.lineTo(x + 11, yy + 7);
          ctx.stroke();
        }
      }
    }

    function drawPad(x: number, y: number, r: number, a: number) {
      ctx.fillStyle = '#3f9a4a';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, r, a + 0.35, a + Math.PI * 2 - 0.05);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#5cb860';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, r * 0.75, a + 0.4, a + Math.PI * 2 - 0.1);
      ctx.closePath();
      ctx.fill();
    }

    function drawBoat(night: number) {
      const b = BOATS[save.boat];
      const sy = toScreenY(boat.y);
      const spinA = boat.spin > 0 ? (1 - boat.spin) * Math.PI * 2 * easeOut(1 - boat.spin) : 0;
      ctx.save();
      ctx.translate(boat.x, sy + Math.sin(clock * 2.2) * 1.2);
      ctx.rotate(boat.angle + spinA);
      const rock = 1 + Math.sin(clock * 1.7) * 0.03;
      ctx.scale(rock * 1.4, 1.4);
      // shadow
      ctx.fillStyle = 'rgba(0,20,40,.22)';
      ctx.beginPath();
      ctx.ellipse(3, 4, 13, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      if (night > 0.3) {
        glow(0, 0, 55, `rgba(255,220,140,${0.22 * night})`);
      }
      // hull: a long hexagon, pointed at both ends (seen from above)
      let fill: string | CanvasGradient = b.body;
      if (b.rainbow) {
        const g = ctx.createLinearGradient(-12, -22, 12, 22);
        ['#ff8a8a', '#ffd36b', '#8fe38f', '#7cc0ff', '#c49bff'].forEach((c, i) => g.addColorStop(i / 4, c));
        fill = g;
      }
      ctx.fillStyle = fill;
      ctx.strokeStyle = b.edge;
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(11, -12);
      ctx.lineTo(11, 12);
      ctx.lineTo(0, 22);
      ctx.lineTo(-11, 12);
      ctx.lineTo(-11, -12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // the folded sail in the middle
      ctx.fillStyle = b.fold;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(7, 4);
      ctx.lineTo(0, 12);
      ctx.lineTo(-7, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(0, 12);
      ctx.moveTo(-11, -12);
      ctx.lineTo(-7, 4);
      ctx.moveTo(11, -12);
      ctx.lineTo(7, 4);
      ctx.stroke();
      if (b.news) {
        ctx.strokeStyle = 'rgba(60,60,60,.45)';
        ctx.lineWidth = 0.8;
        for (let i = -9; i <= 9; i += 3) {
          ctx.beginPath();
          ctx.moveTo(-8, i);
          ctx.lineTo(-3, i);
          ctx.moveTo(3, i);
          ctx.lineTo(8, i);
          ctx.stroke();
        }
      }
      // passenger
      const r = RIDERS[save.rider];
      if (save.rider > 0) {
        ctx.rotate(-(boat.angle + spinA));
        ctx.font = '13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(r.emoji, 0, 15);
      }
      ctx.restore();
    }
    /** A soft round light that fades out to its edge. */
    function glow(x: number, y: number, r: number, color: string) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

    function drawWeather(night: number) {
      const reg = regionAt(boat.y);
      const w = reg.t < 0.5 ? reg.prev.weather : reg.cur.weather;
      for (const f of flakes) {
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.a);
        if (w === 'leaves') {
          ctx.fillStyle = f.seed < 50 ? '#e0703a' : '#f2b13a';
          ctx.beginPath();
          ctx.ellipse(0, 0, 6, 3, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (w === 'petals') {
          ctx.fillStyle = '#ffc4de';
          ctx.beginPath();
          ctx.ellipse(0, 0, 4, 2.5, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (w === 'snow') {
          ctx.fillStyle = 'rgba(255,255,255,.9)';
          ctx.beginPath();
          ctx.arc(0, 0, 1.5 + (f.seed % 3) * 0.6, 0, Math.PI * 2);
          ctx.fill();
        } else if (w === 'fireflies') {
          const glow = 0.5 + Math.sin(clock * 3 + f.seed) * 0.5;
          ctx.fillStyle = `rgba(220,255,120,${0.25 * glow * Math.max(0.4, night)})`;
          ctx.beginPath();
          ctx.arc(0, 0, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(250,255,190,${0.9 * glow})`;
          ctx.beginPath();
          ctx.arc(0, 0, 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function draw() {
      const s = scale * dpr;
      const top = boat.y + boatSY();
      const bottom = boat.y - (viewH - boatSY());
      const here = regionColors(boat.y);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // ground, as a gradient so places fade in from the top
      const g = ctx.createLinearGradient(0, 0, 0, viewH * scale);
      g.addColorStop(0, regionColors(top).ground);
      g.addColorStop(1, regionColors(bottom).ground);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.setTransform(s, 0, 0, s, canvas.width / 2 - camX * s, 0);
      // grass tufts
      ctx.fillStyle = here.dark;
      const T = 40;
      for (let k = Math.floor(bottom / T) - 1; k <= Math.ceil(top / T) + 1; k++) {
        const rnd = hash(k * 13 + 5);
        for (let i = 0; i < 6; i++) {
          const y = k * T + rnd() * T;
          const x = camX + (rnd() * 2 - 1) * (viewW / 2 + 20);
          if (Math.abs(x - riverX(y)) < riverHW(y) + 14) continue;
          const sy = toScreenY(y);
          ctx.fillRect(x, sy, 2, 5);
          ctx.fillRect(x + 3, sy + 1, 2, 4);
        }
      }
      drawRiver(top, bottom);
      for (const o of objs) if (o.kind === 'pad' || o.kind === 'rock' || o.kind === 'log' || o.kind === 'rapid') drawObj(o, here.night);
      for (const r of ripples) {
        const a = 1 - r.life / r.max;
        ctx.globalAlpha = Math.max(0, a);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(r.x, toScreenY(r.y), r.r, r.r * 0.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (const o of objs) if (o.kind === 'flower' || o.kind === 'frog' || o.kind === 'duck' || o.kind === 'glim' || o.kind === 'crane') drawObj(o, here.night);
      drawFriends(here.night);
      drawBoat(here.night);
      for (const sp of sparks) {
        ctx.globalAlpha = 1 - sp.life / sp.max;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, toScreenY(sp.y), sp.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      drawBanks(top, bottom);

      // screen space from here
      ctx.setTransform(s, 0, 0, s, 0, 0);
      if (here.night > 0.01) {
        ctx.fillStyle = `rgba(12,18,48,${here.night * 0.45})`;
        ctx.fillRect(0, 0, viewW, viewH);
        // keep the boat's glow and the glimmers bright through the dark
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(viewW / 2 - camX, 0);
        for (const o of objs) {
          if (o.kind !== 'glim' && o.kind !== 'crane') continue;
          glow(o.x, toScreenY(o.y), 16, `rgba(120,140,40,${0.45 * here.night})`);
        }
        glow(boat.x, toScreenY(boat.y), 60, `rgba(110,85,35,${0.5 * here.night})`);
        ctx.setTransform(s, 0, 0, s, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
      }
      drawWeather(here.night);

      // place name banner
      if (bannerT > 0 && phase !== 'title') {
        const a = Math.min(1, bannerT, (3 - bannerT) * 2);
        ctx.globalAlpha = Math.max(0, a);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 34px ui-rounded, "Segoe UI", system-ui, sans-serif';
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(30,40,60,.55)';
        ctx.strokeText(banner, viewW / 2, viewH * 0.24);
        ctx.fillStyle = '#fff';
        ctx.fillText(banner, viewW / 2, viewH * 0.24);
        ctx.globalAlpha = 1;
      }
      if (toastT > 0 && phase === 'play') {
        ctx.globalAlpha = Math.min(1, toastT * 2);
        ctx.textAlign = 'center';
        ctx.font = '800 20px ui-rounded, "Segoe UI", system-ui, sans-serif';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(30,40,60,.55)';
        const ty = boatSY() - 52 - (2.2 - toastT) * 10;
        const tx = viewW / 2 + (boat.x - camX);
        ctx.strokeText(toast, tx, ty);
        ctx.fillStyle = '#fff8d0';
        ctx.fillText(toast, tx, ty);
        ctx.globalAlpha = 1;
      }
    }

    // ---------- loop ----------
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      update(dt);
      if (phase === 'play' || phase === 'paused') {
        friends.score(Math.floor(boat.y / PX_PER_M));
        friends.share({ x: Math.round(boat.x), y: Math.round(boat.y), a: +boat.angle.toFixed(2), s: +boat.spin.toFixed(2), b: save.boat, r: save.rider });
      }
      draw();
      raf = requestAnimationFrame(frame);
    };
    showTitle();
    raf = requestAnimationFrame(frame);

    return () => {
      stopped = true;
      friends.close();
      cancelAnimationFrame(raf);
      sfx.setWater(0);
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      removeEventListener('resize', resize);
      removeEventListener('blur', blur);
      root.innerHTML = '';
    };
  },
};
export default game;
