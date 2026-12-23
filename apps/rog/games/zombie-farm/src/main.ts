import { realize } from '../../../shared/icons';
import { Campaign } from '../../../shared/levels';
import './style.css';
import QRCode from 'qrcode';
import { MAX_PLAYERS, cleanCode, joinRoom, openRoom, type Host, type Link } from './net';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';
import { Painter, type FView, type View, type ZView } from './draw';
import {
  DOOR_X,
  DOOR_Y,
  FENCE_COST,
  HEARTS,
  HOUSE_CX,
  HOUSE_CY,
  FARMS,
  SEED_COST,
  Sim,
  TILE,
  TURRET_COST,
  WHACK_REACH,
  WORLD_H,
  WORLD_W,
  canBuildAt,
  clamp,
  farmActionAt,
  frontTile,
  type ActKind,
  type Ev,
  type Result,
  type Snap,
} from './world';

// Screens and the room: solo, hosting (your device runs the farm), or joining a friend's farm.
// Every device walks its own farmer and sends where it is; the host runs the crops, the
// zombies and the coins, and sends everyone a snapshot about 12 times a second.

const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#a46bff', '#ff9f1c', '#ff6fb5', '#2ee6c5', '#f5f5f5'];
const SPEED = 150;
const SEND_EVERY = 0.08;

interface Player {
  id: number;
  name: string;
  color: string;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const painter = new Painter(canvas);
const screens = { title: $('title'), lobby: $('lobby'), results: $('results') };
function showScreen(which: keyof typeof screens | null) {
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== which;
}

// ---- you ----

const nameInput = $<HTMLInputElement>('name');
nameInput.value = localStorage.getItem('zombie-farm-name') || '';
nameInput.addEventListener('input', () => localStorage.setItem('zombie-farm-name', nameInput.value.trim()));
let myColor = localStorage.getItem('zombie-farm-color') || COLORS[Math.floor(Math.random() * COLORS.length)];
const colorsEl = $('colors');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.background = c;
  b.setAttribute('aria-label', 'Pick this color');
  b.onclick = () => {
    myColor = c;
    localStorage.setItem('zombie-farm-color', c);
    paintSwatches();
  };
  colorsEl.append(b);
}
function paintSwatches() {
  colorsEl.querySelectorAll<HTMLElement>('.swatch').forEach((b, i) => b.classList.toggle('on', COLORS[i] === myColor));
}
paintSwatches();
const myName = () => nameInput.value.trim().slice(0, 12) || 'Farmer';

function showBest() {
  const n = Number(localStorage.getItem('zombie-farm-best') || 0);
  $('best').textContent = n ? `Your longest game: ${n} night${n > 1 ? 's' : ''} survived` : '';
}
showBest();

// ---- the room ----

type Mode = 'solo' | 'host' | 'guest';
let mode: Mode = 'solo';
let roster: Player[] = [];
let myId = 0;
let playing = false;
/** Ids in the game now running. */
let inGame: number[] = [];

// host side
let room: Host | null = null;
let sim: Sim | null = null;
const guests = new Map<number, Link>();
let nextId = 1;
let pendingEv: Ev[] = [];
let sendT = 0;

// guest side
let hostLink: Link | null = null;

type Msg =
  | { t: 'hello'; name: string; color: string }
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'lobby'; roster: Player[]; playing: boolean }
  | { t: 'start'; ids: number[]; level: number }
  | { t: 'me'; x: number; y: number; d: number }
  | { t: 'act'; k: ActKind; x: number; y: number; d: number }
  | Snap;

const campaign = new Campaign('zombie-farm', FARMS, $('solo'));
/** The farm being played (or last played). */
let level = 0;

function msg(text: string, where: 'title-msg' | 'lobby-msg' | 'res-msg' = 'title-msg') {
  $(where).textContent = text;
}

// ---- starting ----

$('solo').onclick = () => {
  unlockAudio();
  leaveRoom();
  mode = 'solo';
  myId = 0;
  roster = [{ id: 0, name: myName(), color: myColor }];
  beginGame([0], campaign.pick);
};

$('host').onclick = async () => {
  unlockAudio();
  leaveRoom();
  msg('Making a room…');
  try {
    room = await openRoom();
  } catch (e) {
    msg((e as Error).message || 'Could not make a room. Try again.');
    return;
  }
  msg('');
  mode = 'host';
  myId = 0;
  nextId = 1;
  roster = [{ id: 0, name: myName(), color: myColor }];
  room.onLink(onGuest);
  showLobby();
};

async function join(codeRaw: string) {
  unlockAudio();
  const code = cleanCode(codeRaw);
  if (code.length < 4) {
    msg('Type the 4-letter code from your friend’s screen.');
    return;
  }
  leaveRoom();
  msg('Joining…');
  showScreen('title');
  let link: Link;
  try {
    link = await joinRoom(code);
  } catch (e) {
    msg((e as Error).message || 'Could not join.');
    return;
  }
  msg('');
  mode = 'guest';
  hostLink = link;
  link.onMessage(m => fromHost(m as Msg));
  link.onClose(() => {
    if (hostLink !== link) return;
    hostLink = null;
    endGameView();
    mode = 'solo';
    showScreen('title');
    msg('The farm room closed.');
  });
  link.send({ t: 'hello', name: myName(), color: myColor } satisfies Msg);
  $('room-code').textContent = code;
}
$('join').onclick = () => join($<HTMLInputElement>('code').value);
$<HTMLInputElement>('code').addEventListener('keydown', e => {
  if (e.key === 'Enter') join($<HTMLInputElement>('code').value);
});

// ---- host: guests come and go ----

function onGuest(link: Link) {
  let id = -1;
  link.onMessage(raw => {
    const m = raw as Msg;
    if (m.t === 'hello' && id < 0) {
      if (roster.length >= MAX_PLAYERS) {
        link.send({ t: 'full' } satisfies Msg);
        setTimeout(() => link.close(), 400);
        return;
      }
      id = nextId++;
      const taken = new Set(roster.map(r => r.color));
      const color = !taken.has(m.color) && COLORS.includes(m.color) ? m.color : COLORS.find(c => !taken.has(c))!;
      roster.push({ id, name: String(m.name || 'Farmer').slice(0, 12), color });
      guests.set(id, link);
      link.send({ t: 'welcome', id } satisfies Msg);
      sendLobby();
    } else if (id >= 0) fromGuest(id, m);
  });
  link.onClose(() => {
    if (id < 0) return;
    guests.delete(id);
    roster = roster.filter(r => r.id !== id);
    inGame = inGame.filter(r => r !== id);
    sim?.drop(id);
    sendLobby();
  });
}

function sendAll(m: Msg) {
  for (const [id, l] of guests) if (m.t !== 's' || inGame.includes(id)) l.send(m);
}

function sendLobby() {
  sendAll({ t: 'lobby', roster, playing });
  if (!screens.lobby.hidden) showLobby();
}

function fromGuest(id: number, m: Msg) {
  if (!sim || !inGame.includes(id)) return;
  if (m.t === 'me') sim.moveFarmer(id, m.x, m.y, m.d);
  else if (m.t === 'act' && ['farm', 'whack', 'fence', 'turret'].includes(m.k)) sim.act(id, m.k, m.x, m.y, m.d);
}

function startHostGame() {
  if (mode !== 'host') return;
  const ids = roster.map(r => r.id);
  sendAll({ t: 'start', ids, level: campaign.pick });
  beginGame(ids, campaign.pick);
  sendLobby();
}

// ---- guest: what the host says ----

let snapA: Snap | null = null,
  snapB: Snap | null = null,
  snapAt = 0,
  snapGap = SEND_EVERY * 1000;

function fromHost(m: Msg) {
  switch (m.t) {
    case 'welcome':
      myId = m.id;
      break;
    case 'full':
      msg(`That farm is full (${MAX_PLAYERS} players).`);
      break;
    case 'lobby':
      roster = m.roster;
      if (!playing) {
        if (screens.results.hidden || !screens.lobby.hidden) showLobby(m.playing);
      }
      break;
    case 'start':
      if (m.ids.includes(myId)) beginGame(m.ids, m.level);
      break;
    case 's':
      if (!playing) break;
      for (const e of m.ev) onEvent(e);
      if (snapB) {
        const now = performance.now();
        snapGap = clamp(snapGap * 0.8 + (now - snapAt) * 0.2, 30, 300);
        snapAt = now;
      } else snapAt = performance.now();
      snapA = snapB ?? m;
      snapB = m;
      if (m.over) finish(m.over);
      break;
  }
}

// ---- the game ----

const me = { x: DOOR_X, y: DOOR_Y, dir: 0, wasDown: false };
let lastPhase = -1;
let lastNight = 0;
let whackCd = 0;
let lastFrame = 0;
let groanT = 3;
let frame = 0;
let view: View | null = null;

function beginGame(ids: number[], lv: number) {
  level = Math.max(0, Math.min(FARMS.length - 1, Math.floor(Number(lv) || 0)));
  painter.mood = FARMS[level].mood ?? 'day';
  playing = true;
  inGame = ids.slice();
  if (mode !== 'guest') {
    sim = new Sim(ids, Math.random, FARMS[level]);
    pendingEv = [];
    const f = sim.farmers.get(myId)!;
    Object.assign(me, { x: f.x, y: f.y, dir: 0, wasDown: false });
  } else {
    sim = null;
    snapA = snapB = null;
    const i = Math.max(0, ids.indexOf(myId));
    const a = (i / ids.length) * Math.PI * 2;
    Object.assign(me, { x: DOOR_X + Math.sin(a) * 30 * Math.min(1, ids.length - 1), y: DOOR_Y + 10, dir: 0, wasDown: false });
  }
  lastPhase = -1;
  lastNight = 0;
  view = null;
  // for automated playtests: ?test puts the game on window
  if (new URLSearchParams(location.search).has('test')) Object.assign(window, { zf: { sim, me, act: doAct } });
  showScreen(null);
  $('hud').hidden = false;
  $('controls').hidden = false;
  $('move-hint').hidden = false;
  painter.resize();
  lastFrame = performance.now();
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(loop);
}

function loop(now: number) {
  if (!playing) return;
  frame = requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  const myDown = view?.farmers.find(f => f.id === myId)?.down ?? 0;
  if (myDown > 0) me.wasDown = true;
  else if (me.wasDown) {
    me.wasDown = false;
    me.x = DOOR_X;
    me.y = DOOR_Y;
    me.dir = 0;
  }
  if (myDown <= 0) walk(dt);
  whackCd = Math.max(0, whackCd - dt);

  if (sim) {
    sim.moveFarmer(myId, me.x, me.y, me.dir);
    sim.step(dt);
    const snap = sim.snapshot();
    for (const e of snap.ev) onEvent(e);
    pendingEv.push(...snap.ev);
    view = toView(snap, null, 1);
    sendT -= dt;
    if (mode === 'host' && (sendT <= 0 || snap.over)) {
      sendT = SEND_EVERY;
      sendAll({ ...snap, ev: pendingEv });
      pendingEv = [];
    }
    if (snap.over) {
      if (mode === 'host') sendLobby();
      finish(snap.over);
      return;
    }
  } else {
    sendT -= dt;
    if (sendT <= 0) {
      sendT = SEND_EVERY;
      hostLink?.send({ t: 'me', x: Math.round(me.x), y: Math.round(me.y), d: me.dir } satisfies Msg);
    }
    if (snapB) view = toView(snapB, snapA, clamp((now - snapAt) / snapGap, 0, 1));
  }
  if (!view) return;
  phaseChange(view);
  const mine = view.farmers.find(f => f.id === myId) ?? null;
  if (mine) Object.assign(mine, { x: me.x, y: me.y, dir: me.dir });
  painter.draw(view, mine, dt);
  hud(view, mine);
  if (view.ph === 1 && view.zombies.length) {
    groanT -= dt;
    if (groanT <= 0) {
      groanT = 2 + Math.random() * 4;
      sfx.groan();
    }
  }
}

/** Snapshot to something drawable; guests slide things between the last two snapshots. */
function toView(b: Snap, a: Snap | null, k: number): View {
  const prevZ = new Map<number, [number, number]>();
  const prevP = new Map<number, [number, number]>();
  if (a && k < 1) {
    for (let i = 0; i < a.z.length; i += 6) prevZ.set(a.z[i], [a.z[i + 1], a.z[i + 2]]);
    for (let i = 0; i < a.p.length; i += 6) prevP.set(a.p[i], [a.p[i + 1], a.p[i + 2]]);
  }
  const lerp = (p: [number, number] | undefined, x: number, y: number): [number, number] =>
    p && Math.hypot(p[0] - x, p[1] - y) < 120 ? [p[0] + (x - p[0]) * k, p[1] + (y - p[1]) * k] : [x, y];
  const zombies: ZView[] = [];
  for (let i = 0; i < b.z.length; i += 6) {
    const [x, y] = lerp(prevZ.get(b.z[i]), b.z[i + 1], b.z[i + 2]);
    zombies.push({ id: b.z[i], x, y, hp: b.z[i + 3], kind: b.z[i + 4], hit: b.z[i + 5] === 1 });
  }
  const farmers: FView[] = [];
  for (let i = 0; i < b.p.length; i += 6) {
    const id = b.p[i];
    const pl = roster.find(r => r.id === id);
    const [x, y] = lerp(prevP.get(id), b.p[i + 1], b.p[i + 2]);
    farmers.push({
      id,
      x,
      y,
      dir: b.p[i + 3] & 3,
      swing: (b.p[i + 3] & 4) !== 0,
      down: b.p[i + 4] / 10,
      hearts: b.p[i + 5],
      name: pl?.name ?? 'Farmer',
      color: pl?.color ?? '#888',
    });
  }
  return { ph: b.ph, tl: b.tl, n: b.n, c: b.c, hh: b.hh, g: b.g, zombies, farmers };
}

function onEvent(e: Ev) {
  painter.event(e);
  const near = Math.hypot(e.x - me.x, e.y - me.y) < 420;
  switch (e.k) {
    case 'plant':
      if (e.who === myId) sfx.plant();
      break;
    case 'water':
      if (e.who === myId) sfx.water();
      break;
    case 'harvest':
      if (e.who === myId || near) sfx.harvest();
      break;
    case 'build':
      sfx.build();
      break;
    case 'kill':
      if (near) sfx.kill();
      break;
    case 'chomp':
      sfx.chomp();
      break;
    case 'smash':
    case 'bite':
      if (near) sfx.bite();
      break;
    case 'house':
      if (near) sfx.house();
      break;
    case 'down':
      if (e.who === myId) sfx.down();
      break;
    case 'ouch':
      if (e.who === myId) sfx.ouch();
      break;
    case 'shoot':
      if (near) sfx.shoot();
      break;
  }
}

let bannerTimer = 0;
function banner(text: string, ms = 2600) {
  const b = $('banner');
  b.textContent = text;
  b.hidden = false;
  b.classList.remove('show');
  void b.offsetWidth;
  b.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => (b.hidden = true), ms);
}

function phaseChange(v: View) {
  if (v.ph === lastPhase && v.n === lastNight) return;
  const first = lastPhase < 0;
  lastPhase = v.ph;
  lastNight = v.n;
  if (v.ph === 1) {
    banner(FARMS[level].king && v.n === FARMS[level].nights ? '👑 The Zombie King is here!' : `🌙 Night ${v.n}: here come the zombies!`);
    sfx.night();
  } else if (first) banner('☀️ Plant crops before dark!', 3200);
  else {
    banner(`☀️ Morning! You made it through night ${v.n - 1}.`);
    sfx.dawn();
  }
}

// ---- moving and doing ----

const keys = new Set<string>();
const stick = { on: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0 };

addEventListener('keydown', e => {
  if (!playing || (e.target as HTMLElement).tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === ' ' || k === 'enter' || k === 'e') {
    e.preventDefault();
    if (!e.repeat) pressAct();
  } else if (k === 'f') build('fence');
  else if (k === 'c' || k === 't') build('turret');
  else keys.add(k);
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

canvas.addEventListener('pointerdown', e => {
  if (!playing || stick.on) return;
  stick.on = true;
  stick.id = e.pointerId;
  stick.ox = e.clientX;
  stick.oy = e.clientY;
  stick.dx = stick.dy = 0;
  canvas.setPointerCapture(e.pointerId);
  const s = $('stick');
  s.hidden = false;
  s.style.left = `${e.clientX}px`;
  s.style.top = `${e.clientY}px`;
  $('knob').style.transform = '';
  $('move-hint').hidden = true;
});
canvas.addEventListener('pointermove', e => {
  if (!stick.on || e.pointerId !== stick.id) return;
  let dx = e.clientX - stick.ox,
    dy = e.clientY - stick.oy;
  const d = Math.hypot(dx, dy),
    max = 50;
  if (d > max) {
    dx = (dx / d) * max;
    dy = (dy / d) * max;
  }
  stick.dx = dx / max;
  stick.dy = dy / max;
  $('knob').style.transform = `translate(${dx}px, ${dy}px)`;
});
const stickUp = (e: PointerEvent) => {
  if (e.pointerId !== stick.id) return;
  stick.on = false;
  stick.dx = stick.dy = 0;
  $('stick').hidden = true;
};
canvas.addEventListener('pointerup', stickUp);
canvas.addEventListener('pointercancel', stickUp);

function walk(dt: number) {
  let vx = 0,
    vy = 0;
  if (keys.has('arrowleft') || keys.has('a')) vx -= 1;
  if (keys.has('arrowright') || keys.has('d')) vx += 1;
  if (keys.has('arrowup') || keys.has('w')) vy -= 1;
  if (keys.has('arrowdown') || keys.has('s')) vy += 1;
  if (stick.on && Math.hypot(stick.dx, stick.dy) > 0.15) {
    vx = stick.dx;
    vy = stick.dy;
  }
  const len = Math.hypot(vx, vy);
  if (len < 0.01) return;
  if (len > 1) {
    vx /= len;
    vy /= len;
  }
  me.dir = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 1 : 3) : vy < 0 ? 2 : 0;
  let nx = clamp(me.x + vx * SPEED * dt, 10, WORLD_W - 10),
    ny = clamp(me.y + vy * SPEED * dt, 10, WORLD_H - 10);
  // you can't walk through the farmhouse
  const hx0 = HOUSE_CX - TILE - 10,
    hx1 = HOUSE_CX + TILE + 10,
    hy0 = HOUSE_CY - TILE - 10,
    hy1 = HOUSE_CY + TILE + 6;
  if (nx > hx0 && nx < hx1 && ny > hy0 && ny < hy1) {
    if (!(me.x > hx0 && me.x < hx1)) nx = me.x;
    else if (!(me.y > hy0 && me.y < hy1)) ny = me.y;
    else ny = hy1;
  }
  me.x = nx;
  me.y = ny;
}

/** What the big button does right now. */
function actionNow(): { k: ActKind; icon: string; text: string; ok: boolean } {
  const v = view;
  if (!v) return { k: 'whack', icon: '🪓', text: 'Whack', ok: false };
  const zNear = v.zombies.some(z => Math.hypot(z.x - me.x, z.y - me.y) < WHACK_REACH + 34);
  if (zNear) return { k: 'whack', icon: '🪓', text: 'Whack!', ok: true };
  const f = farmActionAt(v.g, me.x, me.y);
  if (f === 'plant') return { k: 'farm', icon: '🌱', text: `Plant ${SEED_COST}🪙`, ok: v.c >= SEED_COST };
  if (f === 'water') return { k: 'farm', icon: '💧', text: 'Water', ok: true };
  if (f === 'harvest') return { k: 'farm', icon: '🧺', text: 'Harvest', ok: true };
  return { k: 'whack', icon: '🪓', text: 'Whack', ok: v.ph === 1 };
}

function sendAct(k: ActKind) {
  if (sim) sim.act(myId, k, me.x, me.y, me.dir);
  else hostLink?.send({ t: 'act', k, x: Math.round(me.x), y: Math.round(me.y), d: me.dir } satisfies Msg);
}

function iAmDown() {
  return (view?.farmers.find(f => f.id === myId)?.down ?? 0) > 0;
}

function pressAct() {
  unlockAudio();
  if (!view || iAmDown()) return;
  const a = actionNow();
  if (a.k === 'whack') {
    if (whackCd > 0) return;
    whackCd = 0.3;
    sfx.whack();
  } else if (!a.ok) {
    sfx.nope();
    painter.pop(me.x, me.y - 30, 'Need coins!', '#ff6b6b');
    return;
  }
  sendAct(a.k);
}

function doAct(k: ActKind) {
  sendAct(k);
}

function build(kind: 'fence' | 'turret') {
  unlockAudio();
  if (!view || iAmDown()) return;
  const cost = kind === 'fence' ? FENCE_COST : TURRET_COST;
  const [tx, ty] = frontTile(me.x, me.y, me.dir);
  if (view.c < cost) {
    sfx.nope();
    painter.pop(me.x, me.y - 30, `Need ${cost} 🪙`, '#ff6b6b');
    return;
  }
  if (!canBuildAt(view.g, tx, ty)) {
    sfx.nope();
    painter.pop(me.x, me.y - 30, 'Can’t build there', '#ff6b6b');
    return;
  }
  sendAct(kind);
}

const actBtn = $('act');
const press = (el: HTMLElement, fn: () => void) =>
  el.addEventListener('pointerdown', e => {
    e.preventDefault();
    fn();
  });
press(actBtn, pressAct);
press($('fence'), () => build('fence'));
press($('turret'), () => build('turret'));

let hudCache = '';
function hud(v: View, mine: FView | null) {
  const a = actionNow();
  const [tx, ty] = frontTile(me.x, me.y, me.dir);
  const canB = canBuildAt(v.g, tx, ty);
  const key = [v.ph, v.n, Math.ceil(v.tl), v.c, v.hh, a.icon, a.text, a.ok, canB, mine?.down ? 1 : 0, mine?.hearts].join('|');
  if (key === hudCache) return;
  hudCache = key;
  $('phase-icon').textContent = v.ph ? '🌙' : '☀️';
  $('phase-text').textContent = `${v.ph ? 'Night' : 'Day'} ${v.n}${FARMS[level].nights < 99 ? `/${FARMS[level].nights}` : ''}`;
  $('clock').textContent = String(Math.max(0, Math.ceil(v.tl)));
  $('phase').classList.toggle('night', v.ph === 1);
  $('coins').textContent = String(v.c);
  $('house').textContent = String(v.hh);
  $('hearts').textContent = mine ? '❤️'.repeat(mine.hearts) + '🖤'.repeat(Math.max(0, HEARTS - mine.hearts)) : '';
  $('house-box').classList.toggle('hot', v.hh <= 6);
  $('act-icon').textContent = a.icon;
  $('act-text').textContent = mine?.down ? 'Dizzy…' : a.text;
  actBtn.classList.toggle('dim', !a.ok || !!mine?.down);
  actBtn.classList.toggle('farm', a.k === 'farm');
  $('fence').classList.toggle('dim', v.c < FENCE_COST || !canB);
  $('turret').classList.toggle('dim', v.c < TURRET_COST || !canB);
}

function endGameView() {
  playing = false;
  cancelAnimationFrame(frame);
  sim = null;
  stick.on = false;
  $('stick').hidden = true;
  $('hud').hidden = true;
  $('controls').hidden = true;
  $('banner').hidden = true;
}

function finish(r: Result) {
  endGameView();
  const prev = Number(localStorage.getItem('zombie-farm-best') || 0);
  if (r.nights > prev) localStorage.setItem('zombie-farm-best', String(r.nights));
  if (r.won) sfx.win();
  else sfx.lose();
  $('res-logo').textContent = r.won ? '🏆' : '🧟';
  $('res-title').textContent = r.won ? 'You saved the farm!' : 'The zombies got the farmhouse!';
  $('res-sub').textContent = r.won
    ? `All ${r.goal} nights survived at ${FARMS[level].name}!`
    : `You survived ${r.nights} night${r.nights === 1 ? '' : 's'}${r.goal < 99 ? ` out of ${r.goal}` : ''}.`;
  const list = $('res-list');
  list.innerHTML = '';
  const sorted = r.stats.slice().sort((a, b) => b.whacks + b.harvests - (a.whacks + a.harvests));
  for (const s of sorted) {
    const p = roster.find(x => x.id === s.id);
    const li = document.createElement('li');
    if (s.id === myId) li.className = 'me';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = p?.color ?? '#888';
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = (p?.name ?? 'Farmer') + (s.id === myId ? ' (you)' : '');
    const what = document.createElement('span');
    what.className = 'what';
    what.textContent = `🧺 ${s.harvests}  🧟 ${s.whacks}`;
    li.append(dot, who, what);
    list.append(li);
  }
  const more = r.won && campaign.win(level);
  $('again').textContent = more ? '🌱 Next farm' : r.won ? '🌱 Play again' : '🌱 Try again';
  msg(mode === 'guest' ? 'Waiting for the host to start the next game…' : more ? `Next: ${FARMS[level + 1].name}. ${FARMS[level + 1].note}` : '', 'res-msg');
  $('again').hidden = mode === 'guest';
  $('to-lobby').hidden = mode !== 'host';
  showScreen('results');
  showBest();
}

$('again').onclick = () => {
  unlockAudio();
  if (mode === 'solo') $('solo').click();
  else if (mode === 'host') startHostGame();
};
$('to-lobby').onclick = () => showLobby();
$('menu').onclick = () => {
  leaveRoom();
  showScreen('title');
};
$('quit').onclick = () => {
  if (mode === 'solo') {
    endGameView();
    showScreen('title');
  } else if (confirmQuit()) {
    leaveRoom();
    showScreen('title');
  }
};
function confirmQuit() {
  const b = $('quit');
  if (b.dataset.armed) return true;
  b.dataset.armed = '1';
  b.textContent = 'Leave?';
  b.classList.add('wide');
  setTimeout(() => {
    delete b.dataset.armed;
    b.textContent = '✕';
    b.classList.remove('wide');
  }, 2500);
  return false;
}

// ---- lobby ----

function shareUrl() {
  const u = new URL(location.href);
  u.search = '';
  u.searchParams.set('join', $('room-code').textContent || '');
  const net = new URLSearchParams(location.search).get('net');
  if (net) u.searchParams.set('net', net);
  return u.toString();
}

function showLobby(gameOn = playing) {
  showScreen('lobby');
  if (mode === 'host' && room) $('room-code').textContent = room.code;
  const isHost = mode === 'host';
  $('qr').hidden = !isHost;
  $('share').hidden = !isHost;
  $('share-help').hidden = !isHost;
  if (isHost) void QRCode.toCanvas($<HTMLCanvasElement>('qr'), shareUrl(), { width: 180, margin: 1 });
  const ul = $('roster');
  ul.innerHTML = '';
  for (const r of roster) {
    const li = document.createElement('li');
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = r.color;
    const n = document.createElement('span');
    n.textContent = r.name + (r.id === myId ? ' (you)' : '') + (r.id === 0 ? ' 👑' : '');
    li.append(dot, n);
    ul.append(li);
  }
  for (let i = roster.length; i < MAX_PLAYERS; i++) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'waiting…';
    ul.append(li);
  }
  $('start').hidden = !isHost;
  if (isHost) msg(roster.length < 2 ? 'Waiting for friends. You can start alone too.' : `${roster.length} farmers ready.`, 'lobby-msg');
  else msg(gameOn ? 'A game is on. You’ll be in the next one!' : 'Waiting for the host to start…', 'lobby-msg');
}

$('start').onclick = () => {
  unlockAudio();
  startHostGame();
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Zombie Farm', text: 'Help me save the farm from zombies!', url });
    else {
      await navigator.clipboard.writeText(url);
      $('share').textContent = 'Copied!';
      setTimeout(() => ($('share').textContent = 'Copy link'), 1500);
    }
  } catch {
    /* share sheet closed */
  }
};
$('leave').onclick = () => {
  leaveRoom();
  showScreen('title');
};

function leaveRoom() {
  endGameView();
  if (room) {
    room.close();
    room = null;
  }
  for (const l of guests.values()) l.close();
  guests.clear();
  if (hostLink) {
    const l = hostLink;
    hostLink = null;
    l.close();
  }
  mode = 'solo';
  msg('');
}

// ---- sound, screen ----

const muteBtn = $('mute');
const paintMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
paintMute();
muteBtn.onclick = () => {
  setMuted(!isMuted());
  paintMute();
};
addEventListener('resize', () => painter.resize());
painter.resize();
// stop pinch-zoom on iPhones mid-game
document.addEventListener('gesturestart', e => e.preventDefault());

// ?join=CODE links (from the QR code) join right away
const joinCode = new URLSearchParams(location.search).get('join');
if (joinCode) {
  $<HTMLInputElement>('code').value = cleanCode(joinCode);
  // someone new picks a name first; someone who's played before goes straight in
  if (localStorage.getItem('zombie-farm-name')) void join(joinCode);
  else {
    msg('Type your name, pick a color, then tap Join.');
    nameInput.focus();
  }
}

realize();
