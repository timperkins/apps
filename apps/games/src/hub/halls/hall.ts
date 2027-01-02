// The lobby in front of a game. Tim: "every game should have a waiting/choosing lobby like Ship Wars, Tanks 1 and 2 and more".
// A hall you walk around in, with the game's own picture on the wall and its colors on the floor. Every choice the game has
// is a portal (choices.ts). 17 to 20 people are there (28 to 33 when there's no school, hub/crowd.ts), and friends who opened
// the same game too (net.ts). While you wait you can fight, or throw things, the way the game does (toys.ts). Games that already have a lobby like that keep their own.
import './hall.css';
import type { GameEntry } from '../../games/types';
import { sceneFor } from '../../launcher/scenes';
import { playerName } from '../account';
import { drawBlocky, gait, lookOf, myLook, type BlockyLook } from '../blocky';
import { getCharacter, randomCharacter } from '../character';
import { Crowd, type Place, type Walker } from '../crowd';
import { keptNote } from '../keep';
import { ROWS } from '../../launcher/rows';
import { isTouch } from '../mods/tap';
import { openRules } from '../rules';
import { openShop, shopOpen } from '../shop';
import { HallNet } from './net';
import { planFor, type Choice } from './choices';
import { toyFor } from './toys';

export interface Hall {
  /** What they picked, or null when they left. */
  picked: Promise<Choice | null>;
  /** The game is on the screen: the lobby fades away. */
  done(): void;
  close(): void;
}

interface Spot { kind: 'portal' | 'pad'; x: number; y: number; r: number; icon: string; label: string; note: string; color: string; act: () => void; pop: number }

/** How deep every hall is, the same on every screen, so friends see the same place. Tim: "all lobbies should be 2x bigger" (it was 760, and two thirds as wide). */
const H = 1180;
const HEARTS = 5;
const WALL = 320, GATE_Y = 430, TALL = 74, SPEED = 300;
/** As far up as anybody goes: still inside a portal, so nobody walks past one. */
const TOP = GATE_Y - 18;
const COLORS = ['#ffcf33', '#38c6ff', '#ff6b9d', '#6fe06a', '#b78bff', '#ff9440', '#35e0c4', '#ff5f57', '#9db4ff', '#f2f2f2'];
const FLOORS: Record<string, 'tile' | 'wood' | 'grass' | 'stone'> = { '👆 Clicker': 'tile', '⚔️ War': 'stone', '🤖 Auto clicker': 'wood', '🌷 Peace': 'grass', '🗺️ Adventure': 'stone', '🏃 Run & race': 'tile', '🎲 Party & quick': 'wood', '🧩 Puzzle': 'tile' };

const rgb = (r: number, g: number, b: number) => `rgb(${r | 0},${g | 0},${b | 0})`;
/** A color from the picture, made light enough to see people on it and dark enough for white words. */
function calm([r, g, b]: number[], light: number) {
  const l = (r * 0.3 + g * 0.59 + b * 0.11) || 1, k = light / l, soft = 0.72;
  return [r, g, b].map((v) => Math.min(235, (l + (v - l) * soft) * k));
}
function colorsOf(img: HTMLImageElement) {
  const c = document.createElement('canvas');
  c.width = 24; c.height = 16;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, 24, 16);
  const d = x.getImageData(0, 0, 24, 16).data;
  const mean = (y0: number, y1: number) => {
    const s = [0, 0, 0]; let n = 0;
    for (let i = y0 * 96; i < y1 * 96; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; n++; }
    return s.map((v) => v / n);
  };
  return { wall: calm(mean(0, 6), 78), floor: calm(mean(10, 16), 142) };
}

const looks = new Map<number, BlockyLook>();
/** A made-up person, the same on every device for the same number. */
function lookFor(seed: number) {
  let l = looks.get(seed);
  if (!l) {
    let n = (seed * 7919 + 101) % 2147483647 || 1;
    l = lookOf(randomCharacter(() => { n = (n * 16807) % 2147483647; return n / 2147483647; }));
    looks.set(seed, l);
  }
  return l;
}

export function openHall(root: HTMLElement, entry: GameEntry, onExit: () => void): Hall {
  const plan = planFor(entry.id);
  const choices = plan.choices.filter((c) => !c.kept || keptNote(entry.id)).map((c) => (c.kept ? { ...c, note: keptNote(entry.id) || c.note } : c));
  const toy = toyFor(entry.id);
  const el = document.createElement('div');
  el.className = 'hall';
  el.innerHTML = `<canvas tabindex="0" aria-label="Lobby"></canvas>
    <div class="hall-top"><button class="hall-btn" data-h="exit">← Games</button><button class="hall-btn go" data-h="play">▶ Play now</button></div>
    <div class="hall-say" aria-live="polite" hidden></div>
    <div class="hall-tip">${isTouch() ? `Drag to walk. Go into a portal! ${toy.held} is for while you wait.` : `WASD, arrows or click to walk. Space: ${toy.word.toLowerCase()} ${toy.held}. Go into a portal!`}</div>
    <div class="hall-stick" hidden><i></i></div>
    <button class="hall-act" data-h="act"></button>`;
  root.appendChild(el);
  const canvas = el.querySelector('canvas')!, g = canvas.getContext('2d')!;
  const sayEl = el.querySelector<HTMLElement>('.hall-say')!, tipEl = el.querySelector<HTMLElement>('.hall-tip')!, stickEl = el.querySelector<HTMLElement>('.hall-stick')!;
  let sayT = 0, closed = false, raf = 0, chosen = false;
  const say = (t: string) => { sayEl.textContent = t; sayEl.hidden = false; clearTimeout(sayT); sayT = window.setTimeout(() => { sayEl.hidden = true; }, 2600); };

  let tell!: (c: Choice | null) => void;
  const picked = new Promise<Choice | null>((r) => { tell = r; });

  // ---------- the hall ----------
  const W = Math.round(Math.max(1180, choices.length * 176 + 130) * 1.5);
  let S = 1, vw = 0, vh = 0, dpr = 1;
  const go = (c: Choice, color: string) => {
    if (chosen) return;
    chosen = true;
    net?.goes(c.label);
    const v = document.createElement('div');
    v.className = 'hall-veil';
    v.style.setProperty('--c', color);
    v.innerHTML = '<b></b><span></span>';
    v.querySelector('b')!.textContent = c.icon;
    v.querySelector('span')!.textContent = c.label;
    el.appendChild(v);
    stop();
    tell(c);
  };
  const gap = W / (choices.length + (choices.length < 5 ? 1 : 0.35));
  const portals: Spot[] = choices.map((c, i) => {
    const color = COLORS[i % COLORS.length];
    return { kind: 'portal', x: W / 2 + (i - (choices.length - 1) / 2) * Math.min(gap, 250), y: GATE_Y, r: 40, icon: c.icon, label: c.label, note: c.note ?? '', color, act: () => go(c, color), pop: 0 };
  });
  const pad = (x: number, y: number, icon: string, label: string, color: string, act: () => void): Spot => ({ kind: 'pad', x, y, r: 44, icon, label, note: '', color, act, pop: 0 });
  const spots: Spot[] = [...portals,
    pad(170, 640, '🛒', 'Shop', '#ffcf33', () => openShop(entry.id)),
    pad(W - 170, 640, '📜', 'Rules', '#8fd3ff', openRules)];

  /** Where people practice, or play catch. */
  const ring = { x: W / 2, y: 860, r: 170 };
  const things = [...new Intl.Segmenter().segment(plan.things)].map((s) => s.segment);
  // things from the game standing around: along the sides, and at the front
  const statues = [...things, ...things].map((e, i) => ({ e, x: i % 2 ? W - 60 : 60, y: 470 + Math.floor(i / 2) * 210, size: 70 })).filter((s) => Math.abs(s.y - 640) > 90 && s.y < H - 30);
  for (let x = 260, i = 0; x < W - 200; x += 290, i++) if (Math.abs(x - W / 2) > 200) statues.push({ e: things[i % things.length], x: x + (i * 37) % 60, y: H - 20, size: 56 });
  const sights: Place[] = [
    ...spots.map((s): Place => (s.kind === 'pad' ? { x: s.x, y: s.y, r: s.r + 48, from: [-0.3, Math.PI + 0.3], kind: s.icon === '🛒' ? 'shop' : 'look' } : { x: s.x, y: s.y - 40, r: 130, from: [0.6, Math.PI - 0.6] })),
    ...statues.map((s): Place => ({ x: s.x, y: s.y, r: 78 })),
    { x: W / 2, y: 150, r: 400, from: [1.1, 2.04] },
    { ...ring, r: ring.r * 0.6, kind: 'ring' }, { x: ring.x, y: ring.y, r: ring.r + 40 },
  ];

  const me = { x: W / 2, y: 620 };
  let to: { x: number; y: number } | null = null, inside: Spot | null = null, since = 0, time = 0;

  // ---------- who is here ----------
  /** You, for the strollers. A friend is ME + 1 + their id. */
  const ME = 1e6;
  let ids = 1, net: HallNet | null = null;
  const myName = playerName() || 'You';
  const crowd: Crowd<number> = new Crowd<number>({
    id: () => ids++,
    look: () => 1 + Math.floor(Math.random() * 9000),
    names: () => [myName, ...[...(net?.friends.values() ?? [])].map((f) => f.name)],
    spot: () => [60 + Math.random() * (W - 120), 540 + Math.random() * (H - 590)],
    places: () => sights, free: (x, y) => x > 34 && x < W - 34 && y > GATE_Y + 50 && y < H - 18 && !spots.some((s) => s.kind === 'pad' && Math.hypot(s.x - x, s.y - y) < s.r),
    reach: toy.how === 'swing' ? 70 : 190,
    who: (id) => { const f = id === ME ? (down ? null : me) : net?.friends.get(id - ME - 1); return f && f.x >= 0 ? f : null; },
    door: () => [W / 2 + (Math.random() - 0.5) * 160, H - 30],
    gates: () => portals,
    enter: (w, i) => { if (!w.joins) return 'stay'; portals[i].pop = 1; return 'gone'; },
    near: 16, gap: 50,
  });
  if (!plan.solo) net = new HallNet(entry.id, { name: playerName() || 'Player', look: getCharacter() },
    () => crowd.list.map((w) => ({ id: w.id, name: w.name, seed: w.look, x: w.x, y: w.y })), say);

  // ---------- fighting and throwing ----------
  interface Shot { by: number; x: number; y: number; vx: number; vy: number; age: number; life: number }
  interface Bit { x: number; y: number; vx: number; vy: number; t: number; life: number; e: string; size: number }
  const shots: Shot[] = [], bits: Bit[] = [];
  /** By who (you: ME, a friend: ME + 1 + id, a stroller: their id): hearts, when they last swung or threw and which way, when they were hit, and hops. */
  const state = new Map<number, { h: number; act: number; a: number; hit: number; hop: number }>();
  const st = (id: number) => { let s = state.get(id); if (!s) { s = { h: HEARTS, act: -9, a: 0, hit: -9, hop: -9 }; state.set(id, s); } return s; };
  let theirs = false, down = 0, faceX = 0, faceY = -1;
  const RANGE = toy.how === 'shoot' ? 460 : 330, FLY = toy.how === 'shoot' ? 620 : 380, WAIT = toy.how === 'shoot' ? 0.35 : 0.5;
  /** Everybody else, by the same numbers. Not the ones who are knocked out. */
  function others(): { id: number; x: number; y: number }[] {
    const o = net?.folk ? [...net.folk.values()].filter((w) => w.x >= 0 && st(w.id).h > 0) : crowd.list.filter((w) => !w.down);
    return [...o.map((w) => ({ id: w.id, x: w.x, y: w.y })), ...[...(net?.friends.values() ?? [])].filter((f) => f.x >= 0 && st(ME + 1 + f.id).h > 0).map((f) => ({ id: ME + 1 + f.id, x: f.x, y: f.y }))];
  }
  const pop = (x: number, y: number, e: string, n: number, size = 22) => { for (let i = 0; i < n; i++) { const a = Math.random() * 7; bits.push({ x, y: y - 36, vx: Math.cos(a) * 130, vy: Math.sin(a) * 90 - 90, t: 0, life: 0.55 + Math.random() * 0.3, e, size }); } if (bits.length > 160) bits.splice(0, bits.length - 160); };

  /** Somebody swings or throws. Everybody draws it; who gets hit is up to the one it happens to. */
  function act(by: number, x: number, y: number, a: number) {
    const s = st(by);
    s.act = time; s.a = a;
    if (toy.how !== 'swing') { shots.push({ by, x, y, vx: Math.cos(a) * FLY, vy: Math.sin(a) * FLY, age: 0, life: RANGE / FLY }); return; }
    const near = [...others(), ...(down ? [] : [{ id: ME, x: me.x, y: me.y }])].filter((o) => {
      const dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy);
      return o.id !== by && d < 100 && (d < 30 || (dx * Math.cos(a) + dy * Math.sin(a)) / d > 0.35);
    }).sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y))[0];
    if (near) hit(near.id, by, near.x, near.y, a);
  }
  function hit(id: number, by: number, x: number, y: number, a: number) {
    pop(x, y, toy.hurts ? '💥' : '✨', toy.hurts ? 1 : 4, toy.hurts ? 40 : 20);
    const s = st(id);
    s.hit = time;
    if (!toy.hurts) s.hop = time;
    // a person and everybody's strollers belong to one device: that one takes the hearts
    const w = id < ME && !net?.folk ? crowd.list.find((q) => q.id === id) : null;
    if (id !== ME && !w) return;
    const away = toy.hurts ? 24 : 0, who = w ?? me;
    who.x = clamp(who.x + Math.cos(a) * away, 30, W - 30); who.y = clamp(who.y + Math.sin(a) * away, TOP, H - 16);
    if (w) crowd.provoke(w, by, toy.hurts ? 5 : 1.6);
    if (!toy.hurts) return;
    s.h--;
    if (w) net?.hp(s.h, w.id); else net?.hp(s.h);
    if (s.h > 0) return;
    pop(x, y, '⭐', 6);
    if (w) { crowd.knock(w); return; }
    down = time + 2; to = null; stick = null; stickEl.hidden = true;
    say(`💫 ${nameOf(by)} got you! Back in a moment.`);
  }
  const nameOf = (id: number) => (id > ME ? net?.friends.get(id - ME - 1)?.name : (net?.folk?.get(id) ?? crowd.list.find((w) => w.id === id))?.name) ?? 'Somebody';
  function useToy() {
    if (down || chosen || time - st(ME).act < WAIT) return;
    tipEl.style.opacity = '0';
    // at the closest one in front of you, otherwise the way you're going
    let a = Math.atan2(faceY, faceX), best = toy.how === 'swing' ? 120 : RANGE;
    for (const o of others()) {
      const dx = o.x - me.x, dy = o.y - me.y, d = Math.hypot(dx, dy) || 1;
      const k = d * ((dx * faceX + dy * faceY) / d > 0.2 ? 1 : 2);
      if (k < best) { best = k; a = Math.atan2(dy, dx); }
    }
    act(ME, me.x, me.y, a);
    net?.act(me.x, me.y, a);
  }
  if (net) {
    net.onAct = (who, x, y, a) => act(who < 0 ? -1 - who : ME + 1 + who, x, y, a);
    net.onHp = (who, h) => { const id = who < 0 ? -1 - who : ME + 1 + who, s = st(id); if (h < s.h) s.hit = time; s.h = h; };
  }
  function play(dt: number) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt;
      const q = s.age > 0.05 ? [...others(), ...(down ? [] : [{ id: ME, x: me.x, y: me.y }])].find((o) => o.id !== s.by && Math.hypot(o.x - s.x, (o.y - s.y) * 1.2) < 30) : undefined;
      if (q) hit(q.id, s.by, q.x, q.y, Math.atan2(s.vy, s.vx));
      if (q || s.age > s.life) { if (!q && toy.how === 'lob') pop(s.x, s.y + 30, toy.hurts ? '💨' : '✨', 2, 18); shots.splice(i, 1); }
    }
    for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 320 * dt; if (b.t > b.life) bits.splice(i, 1); }
    if (down && time > down) { down = 0; st(ME).h = HEARTS; net?.hp(HEARTS); me.x = W / 2 + (Math.random() - 0.5) * 120; me.y = 620; }
    const mine = st(ME);
    if (!down && mine.h < HEARTS && time - mine.hit > 6) { mine.h = HEARTS; net?.hp(HEARTS); }
    if (net?.folk) return;
    for (const w of crowd.list) {
      const s = st(w.id);
      if (!w.down && s.h < HEARTS && (s.h <= 0 || time - s.hit > 6)) { s.h = HEARTS; net?.hp(HEARTS, w.id); }
      if (w.foe < 0 || !w.face || time - s.act < WAIT * 1.7 || Math.random() > dt * (toy.hurts ? 2 : 1)) continue;
      const d = Math.hypot(w.face.x - w.x, w.face.y - w.y);
      if (d > (toy.how === 'swing' ? 100 : RANGE * 0.8)) continue;
      // nobody has perfect aim
      const a = Math.atan2(w.face.y - w.y, w.face.x - w.x) + (Math.random() - 0.5) * (toy.how === 'swing' ? 0.3 : 0.4);
      act(w.id, w.x, w.y, a); net?.act(w.x, w.y, a, w.id);
    }
    if (state.size > 300) for (const id of state.keys()) if (id < ME && !crowd.list.some((w) => w.id === id)) state.delete(id);
  }

  // ---------- drawing ----------
  let wall = [64, 48, 104], floor = [150, 132, 176], back: HTMLCanvasElement | null = null;
  const picture = new Image();
  picture.onload = () => {
    try { ({ wall, floor } = colorsOf(picture)); } catch { /* keep the plain colors */ }
    back = null;
  };
  // a game without a big picture yet shows the small one from its card
  picture.src = sceneFor(entry.id) ?? `data:image/svg+xml,${encodeURIComponent(entry.art.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640" '))}`;
  const style = FLOORS[ROWS.find((r) => r.ids.includes(entry.id))?.label ?? ''] ?? 'tile';

  /** The floor, the wall and everything standing still, drawn once. */
  function paintBack() {
    const c = document.createElement('canvas'), k = Math.min(S * dpr, 2);
    c.width = Math.ceil(W * k); c.height = Math.ceil(H * k);
    const b = c.getContext('2d')!;
    b.scale(k, k);
    let n = 7;
    const rnd = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
    const shade = (a: number[], f: number) => rgb(...(a.map((v) => Math.max(0, Math.min(255, v * f))) as [number, number, number]));
    b.fillStyle = shade(floor, 1); b.fillRect(0, WALL, W, H - WALL);
    if (style === 'grass') {
      for (let i = 0; i < W * H / 900; i++) { const x = rnd() * W, y = WALL + rnd() * (H - WALL); b.fillStyle = shade(floor, 0.86 + rnd() * 0.28); b.fillRect(x, y, 3, 7); b.fillRect(x + 5, y + 2, 3, 5); }
    } else {
      const w = style === 'wood' ? 190 : style === 'stone' ? 112 : 80, h = style === 'wood' ? 36 : style === 'stone' ? 62 : 54;
      for (let y = WALL, r = 0; y < H; y += h, r++) for (let x = style === 'tile' ? 0 : -(r % 2) * (w / 2), q = 0; x < W; x += w, q++) {
        b.fillStyle = shade(floor, style === 'tile' ? ((q + r) % 2 ? 1.07 : 0.95) : 0.93 + rnd() * 0.14);
        b.beginPath(); b.roundRect(x + 1, y + 1, w - 2, h - 2, style === 'stone' ? 9 : 2); b.fill();
      }
    }
    // the wall, with a lighter stripe and a skirting board
    const grad = b.createLinearGradient(0, 0, 0, WALL);
    grad.addColorStop(0, shade(wall, 0.7)); grad.addColorStop(1, shade(wall, 1.25));
    b.fillStyle = grad; b.fillRect(0, 0, W, WALL);
    b.fillStyle = 'rgba(255,255,255,.05)';
    for (let x = 0; x < W; x += 90) b.fillRect(x, 0, 45, WALL);
    b.fillStyle = shade(wall, 0.5); b.fillRect(0, WALL - 16, W, 16);
    const dark = b.createLinearGradient(0, WALL, 0, WALL + 70);
    dark.addColorStop(0, 'rgba(0,0,0,.35)'); dark.addColorStop(1, 'rgba(0,0,0,0)');
    b.fillStyle = dark; b.fillRect(0, WALL, W, 70);
    // the game's picture in a big gold frame, with two more looks at it beside it when the hall is wide
    const frame = (x: number, y: number, w: number, h: number, sx: number, sy: number, sw: number, sh: number) => {
      b.fillStyle = 'rgba(0,0,0,.35)'; b.beginPath(); b.roundRect(x - 8, y - 2, w + 16, h + 16, 12); b.fill();
      b.fillStyle = '#f2c14e'; b.beginPath(); b.roundRect(x - 9, y - 9, w + 18, h + 18, 12); b.fill();
      b.fillStyle = '#7a5212'; b.fillRect(x - 3, y - 3, w + 6, h + 6);
      if (picture.complete && picture.naturalWidth) b.drawImage(picture, sx * picture.naturalWidth, sy * picture.naturalHeight, sw * picture.naturalWidth, sh * picture.naturalHeight, x, y, w, h);
    };
    frame(W / 2 - 195, 26, 390, 260, 0, 0, 1, 1);
    for (let d = 340; d < W / 2 - 70; d += 290) { frame(W / 2 - d - 75, 70, 150, 150, 0.02, 0.28, 0.4, 0.6); frame(W / 2 + d - 75, 70, 150, 150, 0.58, 0.28, 0.4, 0.6); }
    // the ring, painted on the floor
    b.fillStyle = 'rgba(255,255,255,.13)'; b.strokeStyle = toy.hurts ? '#ff7a5a' : '#ffe066'; b.lineWidth = 7; b.setLineDash([26, 14]);
    b.beginPath(); b.ellipse(ring.x, ring.y, ring.r, ring.r * 0.72, 0, 0, 7); b.fill(); b.stroke(); b.setLineDash([]);
    b.font = '900 20px ui-rounded, system-ui, sans-serif'; b.textAlign = 'center'; b.fillStyle = 'rgba(18,10,34,.6)'; b.fillText(toy.hurts ? 'PRACTICE RING' : 'PLAY CATCH', ring.x, ring.y + 7);
    // a few things from the game
    b.textAlign = 'center'; b.textBaseline = 'alphabetic';
    const thing = (e: string, x: number, y: number, size: number) => {
      b.fillStyle = 'rgba(0,0,0,.22)'; b.beginPath(); b.ellipse(x, y, size * 0.45, size * 0.13, 0, 0, 7); b.fill();
      b.font = `${size}px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif`; b.fillStyle = '#000'; b.fillText(e, x, y);
    };
    for (const s of statues) thing(s.e, s.x, s.y, s.size);
    back = c;
  }

  function text(t: string, x: number, y: number, size: number, color = '#fff') {
    g.font = `800 ${size}px ui-rounded, system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    g.lineWidth = size / 3.6; g.strokeStyle = 'rgba(18,10,34,.85)'; g.strokeText(t, x, y);
    g.fillStyle = color; g.fillText(t, x, y);
  }
  const emoji = (e: string, x: number, y: number, size: number) => { g.font = `${size}px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(e, x, y); };

  function drawPortal(s: Spot) {
    const fill = inside === s ? Math.max(0, Math.min(1, since / 0.55)) : 0, big = 1 + s.pop * 0.12 + fill * 0.08;
    g.save();
    g.translate(s.x, s.y);
    g.fillStyle = s.color; g.globalAlpha = 0.28; g.beginPath(); g.ellipse(0, 4, 66, 20, 0, 0, 7); g.fill(); g.globalAlpha = 1;
    g.scale(big, big);
    g.beginPath(); g.ellipse(0, -66, 50, 70, 0, 0, 7); g.fillStyle = '#1a1030'; g.fill();
    g.save(); g.clip();
    for (let i = 0; i < 5; i++) {
      const r = ((i / 5 + time * 0.25) % 1);
      g.globalAlpha = 0.5 * r; g.strokeStyle = s.color; g.lineWidth = 9;
      g.beginPath(); g.ellipse(0, -66, 50 * (1 - r), 70 * (1 - r), time + i, 0, 5); g.stroke();
    }
    g.globalAlpha = 0.35 + fill * 0.5; g.fillStyle = s.color; g.beginPath(); g.ellipse(0, -66, 50 * fill + 16, 70 * fill + 22, 0, 0, 7); g.fill();
    g.restore();
    g.globalAlpha = 1; g.strokeStyle = s.color; g.lineWidth = 8; g.beginPath(); g.ellipse(0, -66, 50, 70, 0, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.beginPath(); g.ellipse(0, -66, 46, 66, 0, 0, 7); g.stroke();
    emoji(s.icon, 0, -66 + Math.sin(time * 2 + s.x) * 3, 44);
    g.restore();
  }
  function words(s: Spot) {
    if (s.kind === 'pad') return text(s.label, s.x, s.y + 46, 17);
    text(s.label, s.x, s.y + 32, 19);
    if (s.note) text(s.note.length > 26 ? `${s.note.slice(0, 25)}…` : s.note, s.x, s.y + 51, 13, '#ffe9a8');
  }
  /** How many portals are past the edge of a small screen, so nobody misses them. */
  function more(c: { x: number; y: number }) {
    const y = GATE_Y - 66, right = c.x + vw / S;
    const l = portals.filter((p) => p.x < c.x).length, r = portals.filter((p) => p.x > right).length;
    const sign = (n: number, x: number, t: string) => { if (!n) return; g.fillStyle = 'rgba(18,10,34,.8)'; g.beginPath(); g.arc(x, y, 25, 0, 7); g.fill(); text(t, x, y + 6, 17, '#ffcf33'); };
    sign(l, c.x + 30, `◀${l}`); sign(r, right - 30, `${r}▶`);
  }
  function drawPad(s: Spot) {
    const fill = inside === s ? Math.max(0, Math.min(1, since / 0.55)) : 0;
    g.fillStyle = 'rgba(18,10,34,.55)'; g.beginPath(); g.ellipse(s.x, s.y, s.r + 6, (s.r + 6) * 0.55, 0, 0, 7); g.fill();
    g.strokeStyle = s.color; g.lineWidth = 5; g.stroke();
    if (fill) { g.fillStyle = s.color; g.globalAlpha = 0.6; g.beginPath(); g.ellipse(s.x, s.y, s.r * fill, s.r * fill * 0.55, 0, 0, 7); g.fill(); g.globalAlpha = 1; }
    emoji(s.icon, s.x, s.y - 2, 34);
  }
  function person(id: number, key: object | string, x: number, y: number, l: BlockyLook, name: string, color?: string, face?: { x: number; y: number } | null) {
    const w = gait(key, x, y, time, TALL), s = st(id), gone = s.h <= 0, t = time - s.act, busy = t < 0.28, up = time - s.hop < 0.5 ? Math.sin(((time - s.hop) / 0.5) * Math.PI) * 26 : 0;
    // standing still they look at what they came for
    const still = w.amount < 0.1 && face, look = busy ? Math.cos(s.a) : still ? clamp((face.x - x) / 60, -1, 1) : w.side, back = busy ? Math.sin(s.a) < -0.75 : still ? face.y < y - 50 && Math.abs(face.x - x) < (y - face.y) * 1.2 : w.back;
    g.save();
    if (gone) { g.globalAlpha = 0.75; g.translate(x, y); g.rotate(Math.PI / 2); g.translate(-x, -y); }
    else if (time - s.hit < 0.25 && toy.hurts) g.globalAlpha = 0.55 + 0.4 * Math.sin(time * 60);
    drawBlocky(g, x, y - up, TALL, l, { walk: w, look, back, ko: gone, arms: busy && toy.how !== 'swing' ? 0.5 : up ? 0.9 : 0 });
    g.restore();
    if (gone) return;
    // what they hold, only while they use it
    if (busy && toy.how !== 'lob') {
      const a = s.a + (toy.how === 'swing' ? -1.1 + (t / 0.28) * 2.2 : 0), r = toy.how === 'swing' ? 44 : 34;
      g.save(); g.translate(x + Math.cos(a) * r, y - 32 + Math.sin(a) * r * 0.75);
      if (toy.how === 'swing') g.rotate(a + Math.PI / 4); else if (Math.cos(a) > 0) g.scale(-1, 1);
      emoji(toy.held, 0, 0, 34); g.restore();
    }
    text(name, x, y - TALL - 9 - up, color ? 16 : 13, color ?? '#fff');
    if (s.h < HEARTS) { g.font = '13px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#000'; g.fillText('❤️'.repeat(s.h) + '🖤'.repeat(HEARTS - s.h), x, y - TALL - 27); }
  }

  function size() {
    vw = el.clientWidth || innerWidth; vh = el.clientHeight || innerHeight;
    dpr = Math.min(2, devicePixelRatio || 1);
    // a computer sees the hall from top to bottom, a phone held upright sees a longer one
    S = Math.max(vh > vw ? Math.max(0.62, vh / 1000) : Math.max(0.56, vh / 760), vw / W, vh / H);
    canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
    back = null;
  }
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  const cam = () => ({ x: clamp(me.x - vw / S / 2, 0, Math.max(0, W - vw / S)), y: clamp(me.y - vh / S * 0.6, 0, Math.max(0, H - vh / S)) });

  function draw() {
    if (!back) paintBack();
    const c = cam();
    g.setTransform(S * dpr, 0, 0, S * dpr, -c.x * S * dpr, -c.y * S * dpr);
    g.drawImage(back!, 0, 0, W, H);
    for (const s of spots) if (s.kind === 'portal') drawPortal(s); else drawPad(s);
    const all: { y: number; f: () => void }[] = [{ y: me.y, f: () => person(ME, 'hall-me', me.x, me.y, myLook(), myName, '#ffe14a') }];
    for (const f of net?.friends.values() ?? []) if (f.x >= 0) all.push({ y: f.y, f: () => person(ME + 1 + f.id, f, f.x, f.y, lookOf(f.look), f.name, '#7dffb0') });
    if (net?.folk) for (const w of net.folk.values()) { if (w.x >= 0) all.push({ y: w.y, f: () => person(w.id, `hall-${w.id}`, w.x, w.y, lookFor(w.seed), w.name) }); }
    else for (const w of crowd.list) all.push({ y: w.y, f: () => person(w.id, w, w.x, w.y, lookFor(w.look), w.name, undefined, w.face) });
    all.sort((a, b) => a.y - b.y);
    for (const p of all) p.f();
    for (const s of shots) {
      const k = s.age / s.life, high = toy.how === 'lob' ? Math.sin(k * Math.PI) * 60 : 0;
      g.save(); g.translate(s.x, s.y - 32 - high);
      if (toy.how === 'lob') g.rotate(s.age * 9); else if (toy.shot === '➡️') g.rotate(Math.atan2(s.vy, s.vx));
      emoji(toy.shot, 0, 0, toy.how === 'lob' ? 30 : 22); g.restore();
    }
    for (const b of bits) { g.globalAlpha = Math.max(0, 1 - b.t / b.life); emoji(b.e, b.x, b.y, b.size); }
    g.globalAlpha = 1;
    for (const s of spots) words(s);
    more(c);
  }

  // ---------- walking ----------
  const keys = new Set<string>();
  const WAY: Record<string, [number, number]> = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
  let stick: { id: number; x: number; y: number; dx: number; dy: number; moved: boolean } | null = null;

  function step(dt: number) {
    time += dt;
    let dx = 0, dy = 0;
    for (const k of keys) { dx += WAY[k][0]; dy += WAY[k][1]; }
    if (stick?.moved) { dx = stick.dx; dy = stick.dy; }
    if (dx || dy) to = null;
    else if (to) {
      dx = to.x - me.x; dy = to.y - me.y;
      if (Math.hypot(dx, dy) < 6) { to = null; dx = dy = 0; }
    }
    if (down) dx = dy = 0;
    const d = Math.hypot(dx, dy), v = d ? Math.min(SPEED * dt, to ? d : Infinity) * (stick?.moved ? Math.min(1, d) : 1) / d : 0;
    me.x = clamp(me.x + dx * v, 30, W - 30); me.y = clamp(me.y + dy * v, TOP, H - 16);
    if (d) { tipEl.style.opacity = '0'; faceX = dx / d; faceY = dy / d; }
    play(dt);
    if (!net?.folk) {
      crowd.step(dt);
      for (const w of crowd.list) { w.x = clamp(w.x + w.dx * 120 * dt, 30, W - 30); w.y = clamp(w.y + w.dy * 120 * dt, TOP, H - 16); }
    }
    // the host's people instead of your own, or the other way around: nobody's hearts carry over
    if (!!net?.folk !== theirs) { theirs = !theirs; for (const id of state.keys()) if (id < ME) state.delete(id); }
    for (const s of spots) s.pop = Math.max(0, s.pop - dt * 2);
    net?.step(dt, me.x, me.y);
    const at = down ? null : spots.find((s) => Math.hypot(me.x - s.x, (me.y - s.y) * 1.25) < s.r) ?? null;
    if (at !== inside) { inside = at; since = 0; }
    // one look at the shop each time you step on it
    if (!at || since < 0) return;
    since += dt;
    if (since > 0.55) { since = -1; keys.clear(); stick = null; stickEl.hidden = true; to = null; at.act(); }
  }

  let last = 0;
  const loop = (t: number) => {
    if (closed || chosen) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    if (!shopOpen()) step(dt);
    if (!chosen) draw();
  };

  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).closest?.('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (WAY[e.code]) { keys.add(e.code); e.preventDefault(); }
    else if (e.code === 'Space' && !inside && !(e.target as HTMLElement).closest?.('button')) { e.preventDefault(); useToy(); }
    else if ((e.code === 'Enter' || e.code === 'Space') && inside && !(e.target as HTMLElement).closest?.('button')) { e.preventDefault(); if (since >= 0) since = 1; }
  };
  const onUp = (e: KeyboardEvent) => keys.delete(e.code);
  const onBlur = () => { keys.clear(); stick = null; stickEl.hidden = true; };
  const world = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(), c = cam(); return { x: (e.clientX - r.left) / S + c.x, y: (e.clientY - r.top) / S + c.y }; };
  canvas.addEventListener('pointerdown', (e) => {
    if (stick) return;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: false };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!stick || stick.id !== e.pointerId) return;
    const dx = e.clientX - stick.x, dy = e.clientY - stick.y, d = Math.hypot(dx, dy);
    if (!stick.moved && d < 12) return;
    const k = Math.min(1, d / 50) / (d || 1);
    Object.assign(stick, { moved: true, dx: dx * k, dy: dy * k });
    const r = el.getBoundingClientRect();
    stickEl.hidden = false; stickEl.style.left = `${stick.x - r.left}px`; stickEl.style.top = `${stick.y - r.top}px`;
    (stickEl.firstElementChild as HTMLElement).style.transform = `translate(${stick.dx * 42}px, ${stick.dy * 42}px)`;
  });
  const lift = (e: PointerEvent) => {
    if (!stick || stick.id !== e.pointerId) return;
    if (!stick.moved && e.type === 'pointerup') {
      const p = world(e);
      // pressing a portal (its picture or its words) walks you into it
      const s = spots.find((q) => Math.abs(p.x - q.x) < 62 && p.y > q.y - (q.kind === 'portal' ? 140 : 30) && p.y < q.y + 56);
      to = s ? { x: s.x, y: s.y } : { x: clamp(p.x, 30, W - 30), y: clamp(p.y, TOP, H - 16) };
    }
    stick = null; stickEl.hidden = true;
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  el.addEventListener('click', (e) => {
    const h = (e.target as HTMLElement).closest<HTMLElement>('[data-h]')?.dataset.h;
    if (h === 'exit') onExit();
    else if (h === 'play') portals[0].act();
    else if (h === 'act' && e.detail === 0) useToy(); // the keyboard; a finger or the mouse comes below
  });
  const actEl = el.querySelector<HTMLButtonElement>('.hall-act')!;
  actEl.innerHTML = `<b>${toy.held}</b>${toy.word}`;
  actEl.addEventListener('pointerdown', (e) => { e.preventDefault(); useToy(); });
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onUp); window.addEventListener('blur', onBlur);
  const ro = new ResizeObserver(size);
  ro.observe(el);
  size();
  canvas.focus({ preventScroll: true });
  raf = requestAnimationFrame((t) => { last = t; loop(t); });

  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf); clearTimeout(sayT); ro.disconnect();
    window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onUp); window.removeEventListener('blur', onBlur);
    // a moment later, so "went to ..." still gets out
    setTimeout(() => net?.close(), chosen ? 400 : 0);
  }
  if (import.meta.env.DEV || new URLSearchParams(location.search).has('halltest')) Object.assign(window, { __hall: { me, spots, crowd, net, choices, W, H, toy, state, useToy, hit, ME, get down() { return down; } } });
  return {
    picked,
    done() { el.classList.add('gone'); setTimeout(() => el.remove(), 260); },
    close() { closed = true; stop(); el.remove(); tell(null); },
  };
}
