import { write, realize } from '../../../shared/icons';
import { Campaign, weather, type Stage } from '../../../shared/levels';
import './style.css';
import QRCode from 'qrcode';
import {
  BUDGET,
  CROWN,
  EMPTY,
  LAUNCH_Y,
  PLOT_H,
  PLOT_W,
  WOOD,
  aliveCount,
  botShot,
  cleanCastle,
  cloneCastle,
  crownAt,
  dropBlock,
  explode,
  fire,
  fly,
  fortress,
  idx,
  launchPoint,
  newWorld,
  nextTurn,
  plotLeft,
  randomCastle,
  removeBlock,
  spent,
  velocity,
  winner,
  worldWidth,
  type Ammo,
  type Castle,
  type Cell,
  type ShotResult,
  type World,
} from './world';
import {
  blockColor,
  drawAimDots,
  drawBall,
  drawBanner,
  drawBlock,
  drawFinish,
  drawCastle,
  drawCatapult,
  drawGround,
  drawParticles,
  drawSky,
  stepParticles,
  toScreen,
  toWorld,
  type Cam,
  type Particle,
} from './draw';
import { MAX_PLAYERS, cleanCode, joinRoom, openRoom, type Host, type Link } from './net';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';

// Screens, the room and the turns. The host's device (or yours, in a solo game) runs the game:
// it fires every shot with the rules in world.ts and tells everyone what happened. Everyone
// draws the same thing.

const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#7ae15a', '#c77dff', '#ff9f1c', '#ff6fb5', '#2ee6c5'];
const BOT_NAMES = ['Sir Bonk', 'Lady Rubble', 'King Klunk', 'Duke Boom', 'Queen Crash', 'Baron Thud', 'Count Kaboom'];
const BUILD_SECS = 90;
const TURN_SECS = 25;
const KEY = (k: string) => `castle-siege-${k}`;
const TEST = new URLSearchParams(location.search).has('test');

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const ctx = canvas.getContext('2d')!;
const screens = { title: $('title'), lobby: $('lobby'), results: $('results') };
function showScreen(which: keyof typeof screens | null) {
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== which;
}

// ---- you ----

const nameInput = $<HTMLInputElement>('name');
nameInput.value = localStorage.getItem(KEY('name')) || '';
nameInput.addEventListener('input', () => localStorage.setItem(KEY('name'), nameInput.value.trim()));
let myColor = localStorage.getItem(KEY('color')) || COLORS[Math.floor(Math.random() * COLORS.length)];
const colorsEl = $('colors');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.background = c;
  b.setAttribute('aria-label', 'Pick this color');
  b.onclick = () => {
    myColor = c;
    localStorage.setItem(KEY('color'), c);
    paintSwatches();
  };
  colorsEl.append(b);
}
function paintSwatches() {
  colorsEl.querySelectorAll<HTMLElement>('.swatch').forEach((b, i) => b.classList.toggle('on', COLORS[i] === myColor));
}
paintSwatches();
const myName = () => nameInput.value.trim().slice(0, 12) || 'Knight';

let soloBots = Number(localStorage.getItem(KEY('bots')) || 1);
function paintBots() {
  document.querySelectorAll<HTMLElement>('.nbot').forEach(b => b.classList.toggle('on', Number(b.dataset.n) === soloBots));
}
document.querySelectorAll<HTMLElement>('.nbot').forEach(b => {
  b.onclick = () => {
    soloBots = Number(b.dataset.n);
    localStorage.setItem(KEY('bots'), String(soloBots));
    paintBots();
  };
});
paintBots();

function showBest() {
  const w = Number(localStorage.getItem(KEY('wins')) || 0);
  $('best').textContent = w ? `You've won ${w} siege${w === 1 ? '' : 's'} against the computer.` : '';
}
showBest();

interface SiegeLevel extends Stage {
  /** One entry for each castle against you: its name and what its lord spent on it. */
  lords: [name: string, budget: number][];
  /** How well they aim, 0 to 1. */
  skill: number;
  iron?: boolean;
  wind?: number;
}

const LEVELS: SiegeLevel[] = [
  { name: 'Wooden fort', note: 'Sir Splinter built his fort from sticks.', lords: [['Sir Splinter', 45]], skill: 0.1 },
  { name: 'The stone keep', note: 'Thicker walls. Bombs will help.', mood: 'dawn', lords: [['Lady Rubble', 85]], skill: 0.3 },
  { name: 'Windy moor', note: 'The wind pushes every rock. Watch the dots!', mood: 'dusk', lords: [['Duke Gust', 85]], skill: 0.35, wind: 7 },
  { name: 'The twin towers', note: 'Two castles, and both want your crown.', mood: 'rain', lords: [['Baron Left', 80], ['Baron Right', 80]], skill: 0.35 },
  { name: 'Snow fortress', note: 'A huge stone castle in the snow.', mood: 'snow', lords: [['The Ice Queen', 150]], skill: 0.45 },
  { name: 'Iron hold', note: 'Iron takes four hits. Aim for the gaps.', mood: 'fog', lords: [['Count Rivet', 170]], skill: 0.5, iron: true },
  { name: 'Stormy night', note: 'Three castles, wild wind, one crown left.', mood: 'storm', lords: [['King Klunk', 100], ['Duke Boom', 100], ['Queen Crash', 100]], skill: 0.5, wind: -9 },
  { name: 'The Dark Citadel', note: 'The Dark King has never lost. Beat him!', mood: 'embers', lords: [['The Dark King', 300]], skill: 0.7, iron: true, wind: 4 },
];
const campaign = new Campaign('castle-siege', LEVELS, $('solo'));
/** The campaign castle being fought, or -1 in a quick battle or with friends. */
let level = -1;

// ---- who's playing ----

interface Seat {
  id: number;
  name: string;
  color: string;
  bot: boolean;
}

type Msg =
  | { t: 'hello'; name: string; color: string }
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'lobby'; roster: Seat[]; playing: boolean }
  | { t: 'build'; seats: Seat[]; secs: number }
  | { t: 'ready'; ids: number[] }
  | { t: 'seats'; seats: Seat[] }
  | { t: 'siege'; seats: Seat[]; world: World; turn: number; secs: number }
  | { t: 'aim'; who: number; a: number }
  | { t: 'shot'; res: ShotResult; world: World; next: number; secs: number; over: number[] | null }
  | { t: 'turn'; turn: number; secs: number }
  // guest to host
  | { t: 'castle'; c: Castle }
  | { t: 'fire'; a: number; p: number; ammo: Ammo }
  | { t: 'myaim'; a: number };

type Mode = 'solo' | 'host' | 'guest';
let mode: Mode = 'solo';
let myId = 0;
let roster: Seat[] = [];

// host side
let room: Host | null = null;
const guests = new Map<number, Link>();
let nextId = 1;

// guest side
let hostLink: Link | null = null;

function msg(text: string, where: 'title-msg' | 'lobby-msg' | 'res-msg' = 'title-msg') {
  $(where).textContent = text;
}

/** Host and solo: tell everyone, including this device. */
function broadcast(m: Msg) {
  for (const l of guests.values()) l.send(m);
  onGame(m);
}

// =====================================================================
// The host's game (also runs solo, with no guests)
// =====================================================================

const H = {
  playing: false,
  seats: [] as Seat[],
  builds: new Map<number, Castle>(),
  world: null as World | null,
  turn: 0,
  /** Bumped on every turn so old timers do nothing. */
  token: 0,
  busy: false,
  order: [] as number[],
  tries: new Map<string, number>(),
  buildTimer: 0,
};

function startMatch() {
  if (mode === 'guest') return;
  clearTimeout(H.buildTimer);
  H.token++;
  H.playing = true;
  H.seats = roster.map(s => ({ ...s }));
  H.builds.clear();
  H.world = null;
  H.order = [];
  H.tries.clear();
  H.busy = false;
  H.seats.forEach((s, i) => s.bot && H.builds.set(i, level < 0 ? randomCastle() : fortress(LEVELS[level].lords[i - 1][1], !!LEVELS[level].iron)));
  const secs = mode === 'solo' ? 0 : BUILD_SECS;
  broadcast({ t: 'build', seats: H.seats, secs });
  if (secs) H.buildTimer = window.setTimeout(() => finishBuilding(true), (secs + 4) * 1000);
  if (mode === 'host') sendLobby();
}

function hostGotCastle(seatIdx: number, raw: unknown) {
  if (!H.playing || H.world || seatIdx < 0 || H.builds.has(seatIdx)) return;
  H.builds.set(seatIdx, cleanCastle(raw) ?? randomCastle());
  broadcast({ t: 'ready', ids: [...H.builds.keys()].map(i => H.seats[i].id) });
  finishBuilding(false);
}

function finishBuilding(timeUp: boolean) {
  if (!H.playing || H.world) return;
  if (!timeUp && H.builds.size < H.seats.length) return;
  clearTimeout(H.buildTimer);
  const castles = H.seats.map((_, i) => H.builds.get(i) ?? randomCastle());
  H.world = newWorld(castles, LEVELS[level]?.wind);
  // in the campaign you always fire first
  H.turn = level < 0 ? Math.floor(Math.random() * H.seats.length) : 0;
  broadcast({ t: 'siege', seats: H.seats, world: H.world, turn: H.turn, secs: turnSecs(H.turn) });
  beginHostTurn(0);
}

/** Humans get a clock when friends are waiting; in a solo game you can take your time. */
function turnSecs(i: number) {
  return mode === 'solo' || H.seats[i]?.bot ? 0 : TURN_SECS;
}

/** Starts the timers for H.turn, `delay` seconds from now (after the last shot's animation). */
function beginHostTurn(delay: number) {
  const tok = ++H.token;
  H.busy = false;
  const seat = H.seats[H.turn];
  if (seat.bot) setTimeout(() => tok === H.token && hostFire(H.turn, null), (delay + 1.3) * 1000);
  else if (turnSecs(H.turn))
    setTimeout(() => {
      if (tok !== H.token || H.busy || !H.world) return;
      // ran out of time: next castle's turn
      H.turn = nextTurn(H.world, H.turn);
      broadcast({ t: 'turn', turn: H.turn, secs: turnSecs(H.turn) });
      beginHostTurn(0);
    }, (delay + turnSecs(H.turn) + 1) * 1000);
}

function hostFire(seatIdx: number, s: { a: number; p: number; ammo: Ammo } | null) {
  const w = H.world;
  if (!w || H.busy || seatIdx !== H.turn || !w.alive[seatIdx]) return;
  H.busy = true;
  H.token++;
  let shot;
  if (s) shot = { shooter: seatIdx, angle: Number(s.a) || 0, power: Math.max(0, Math.min(1, Number(s.p) || 0)), ammo: s.ammo };
  else {
    const k = `${seatIdx}`;
    const tries = H.tries.get(k) ?? 0;
    H.tries.set(k, tries + 1);
    shot = botShot(w, seatIdx, LEVELS[level]?.skill ?? 0.35, tries);
  }
  if (!['rock', 'bomb', 'triple'].includes(shot.ammo)) shot.ammo = 'rock';
  const res = fire(w, shot);
  for (const k of res.knocked) H.order.push(k);
  const left = aliveCount(w);
  let over: number[] | null = null;
  if (left <= 1) {
    const win = winner(w);
    over = [...(win === null ? [] : [win]), ...H.order.slice().reverse()];
    H.playing = false;
  }
  const next = over ? H.turn : nextTurn(w, H.turn);
  H.turn = next;
  broadcast({ t: 'shot', res, world: w, next, secs: turnSecs(next), over });
  if (over) {
    if (mode === 'host') sendLobby();
  } else beginHostTurn(shotTime(res));
}

/** Seats turn into computer players when their device leaves mid-game. */
function hostSeatLeft(id: number) {
  const i = H.seats.findIndex(s => s.id === id);
  if (i < 0 || !H.playing) return;
  H.seats[i].bot = true;
  H.seats[i].name += ' 🤖';
  broadcast({ t: 'seats', seats: H.seats });
  if (!H.world) {
    if (!H.builds.has(i)) hostGotCastle(i, randomCastle());
  } else if (H.turn === i && !H.busy) beginHostTurn(0);
}

// =====================================================================
// Rooms
// =====================================================================

$('solo').onclick = () => startSolo(campaign.pick);
$('quick').onclick = () => startSolo(-1);
function startSolo(lv: number) {
  unlockAudio();
  leaveRoom();
  level = lv;
  mode = 'solo';
  myId = 0;
  roster = [{ id: 0, name: myName(), color: myColor, bot: false }];
  const taken = new Set([myColor]);
  const names = lv < 0 ? BOT_NAMES.slice().sort(() => Math.random() - 0.5) : LEVELS[lv].lords.map(l => l[0]);
  for (let k = 0; k < (lv < 0 ? soloBots : names.length); k++) {
    const color = COLORS.find(c => !taken.has(c))!;
    taken.add(color);
    roster.push({ id: 100 + k, name: names[k], color, bot: true });
  }
  startMatch();
  if (lv >= 0) tip(`${campaign.title(lv)}. ${LEVELS[lv].note}`, 5000);
}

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
  roster = [{ id: 0, name: myName(), color: myColor, bot: false }];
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
  link.onMessage(m => onGame(m as Msg));
  link.onClose(() => {
    if (hostLink !== link) return;
    hostLink = null;
    endGameView();
    mode = 'solo';
    showScreen('title');
    msg('The castle room closed.');
  });
  link.send({ t: 'hello', name: myName(), color: myColor } satisfies Msg);
  $('room-code').textContent = code;
}
$('join').onclick = () => join($<HTMLInputElement>('code').value);
$<HTMLInputElement>('code').addEventListener('keydown', e => {
  if (e.key === 'Enter') join($<HTMLInputElement>('code').value);
});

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
      roster.push({ id, name: String(m.name || 'Knight').slice(0, 12), color, bot: false });
      guests.set(id, link);
      link.send({ t: 'welcome', id } satisfies Msg);
      sendLobby();
    } else if (id >= 0) fromGuest(id, m);
  });
  link.onClose(() => {
    if (id < 0) return;
    guests.delete(id);
    roster = roster.filter(r => r.id !== id);
    hostSeatLeft(id);
    sendLobby();
  });
}

function fromGuest(id: number, m: Msg) {
  const i = H.seats.findIndex(s => s.id === id);
  if (m.t === 'castle') hostGotCastle(i, m.c);
  else if (m.t === 'fire') hostFire(i, m);
  else if (m.t === 'myaim' && i === H.turn) broadcast({ t: 'aim', who: i, a: Number(m.a) || 0 });
}

function send(m: Msg) {
  if (mode === 'guest') hostLink?.send(m);
  else if (m.t === 'castle') hostGotCastle(G.me, m.c);
  else if (m.t === 'fire') hostFire(G.me, m);
  else if (m.t === 'myaim') broadcast({ t: 'aim', who: G.me, a: m.a });
}

function sendLobby() {
  for (const l of guests.values()) l.send({ t: 'lobby', roster, playing: H.playing } satisfies Msg);
  if (!screens.lobby.hidden) showLobby();
}

// =====================================================================
// The game as everyone sees it
// =====================================================================

interface Anim {
  res: ShotResult;
  start: number;
  dur: number;
  shown: World;
  done: number;
  final: World;
  next: number;
  secs: number;
  over: number[] | null;
}

const G = {
  phase: 'none' as 'none' | 'build' | 'siege',
  seats: [] as Seat[],
  me: -1,
  // building
  draft: emptyDraft(),
  tool: WOOD as Cell,
  sent: false,
  readyIds: [] as number[],
  ends: 0,
  // siege
  world: null as World | null,
  turn: 0,
  anim: null as Anim | null,
  aims: [] as number[],
  ammo: 'rock' as Ammo,
  aiming: null as null | { sx: number; sy: number; a: number; p: number },
  lastAimSent: 0,
  pan: 0,
  camX: NaN,
  shake: 0,
  parts: [] as Particle[],
};

function emptyDraft(): Castle {
  try {
    const saved = cleanCastle(JSON.parse(localStorage.getItem(KEY('castle')) || 'null'));
    if (saved) return saved;
  } catch {
    /* no saved castle */
  }
  return randomCastle();
}

/** How long a shot's animation runs, in seconds (same on every device). */
function shotTime(res: ShotResult) {
  return Math.max(...res.paths.map(p => p.length / 30)) + 1.1;
}

function cloneWorld(w: World): World {
  return { castles: w.castles.map(cloneCastle), alive: w.alive.slice(), ammo: w.ammo.map(a => ({ ...a })) };
}

function onGame(m: Msg) {
  switch (m.t) {
    case 'welcome':
      myId = m.id;
      break;
    case 'full':
      msg(`That room is full (${MAX_PLAYERS} players).`);
      break;
    case 'lobby':
      roster = m.roster;
      if (G.phase === 'none' && screens.results.hidden) showLobby(m.playing);
      else if (!screens.lobby.hidden) showLobby(m.playing);
      break;
    case 'build':
      G.seats = m.seats;
      G.me = m.seats.findIndex(s => s.id === myId);
      if (G.me < 0) return; // joined after it started: wait in the lobby
      G.phase = 'build';
      G.sent = false;
      G.readyIds = [];
      G.ends = m.secs ? performance.now() + m.secs * 1000 : 0;
      G.anim = null;
      G.world = null;
      G.parts = [];
      showScreen(null);
      showBars();
      break;
    case 'ready':
      G.readyIds = m.ids;
      paintBuild();
      break;
    case 'seats':
      G.seats = m.seats;
      break;
    case 'siege':
      G.seats = m.seats;
      G.me = m.seats.findIndex(s => s.id === myId);
      if (G.me < 0) return;
      G.phase = 'siege';
      G.world = m.world;
      G.aims = m.seats.map((_, i) => (launchPoint(i).x < worldWidth(m.seats.length) / 2 ? Math.PI / 4 : (3 * Math.PI) / 4));
      G.camX = NaN;
      showScreen(null);
      setTurn(m.turn, m.secs);
      break;
    case 'aim':
      if (m.who !== G.me) G.aims[m.who] = m.a;
      break;
    case 'shot':
      if (G.phase !== 'siege' || !G.world) return;
      // a screen in the background doesn't animate: catch up on the last shot first
      if (G.anim) endAnim(G.anim, false);
      G.aiming = null;
      G.aims[m.res.shot.shooter] = m.res.shot.angle;
      G.anim = {
        res: m.res,
        start: performance.now(),
        dur: shotTime(m.res),
        shown: cloneWorld(G.world),
        done: 0,
        final: m.world,
        next: m.next,
        secs: m.secs,
        over: m.over,
      };
      G.ends = 0;
      {
        const a = G.anim;
        setTimeout(() => G.anim === a && endAnim(a, true), a.dur * 1000 + 300);
      }
      sfx.thunk();
      showBars();
      break;
    case 'turn':
      if (G.phase !== 'siege') return;
      if (G.anim) endAnim(G.anim, false);
      setTurn(m.turn, m.secs);
      break;
  }
}

function setTurn(turn: number, secs: number) {
  G.turn = turn;
  G.ends = secs ? performance.now() + secs * 1000 : 0;
  G.ammo = 'rock';
  G.aiming = null;
  G.pan = 0;
  if (turn === G.me) {
    sfx.turn();
    tip('Your turn! Pull back anywhere and let go to fling.');
  }
  showBars();
}

let tipTimer = 0;
function tip(text: string, ms = 2600) {
  const el = $('tip');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(tipTimer);
  tipTimer = window.setTimeout(() => (el.hidden = true), ms);
}

function showBars() {
  $('hud').hidden = G.phase === 'none';
  $('build-bar').hidden = G.phase !== 'build';
  $('siege-bar').hidden = G.phase !== 'siege';
  if (G.phase === 'build') paintBuild();
  if (G.phase === 'siege') paintSiege();
}

function paintBuild() {
  if (G.phase !== 'build') return;
  const left = BUDGET - spent(G.draft);
  $('coins').textContent = `🪙 ${left}`;
  document.querySelectorAll<HTMLElement>('.tool[data-kind]').forEach(b => {
    b.classList.toggle('on', Number(b.dataset.kind) === G.tool);
    b.toggleAttribute('disabled', G.sent);
  });
  ($('random') as HTMLButtonElement).disabled = G.sent;
  ($('clear') as HTMLButtonElement).disabled = G.sent;
  const hasCrown = crownAt(G.draft) !== null;
  const ready = $<HTMLButtonElement>('ready');
  ready.disabled = G.sent || !hasCrown;
  const waitingFor = G.seats.filter((s, i) => !s.bot && i !== G.me && !G.readyIds.includes(s.id)).length;
  ready.textContent = G.sent
    ? waitingFor
      ? `Waiting for ${waitingFor} more castle${waitingFor === 1 ? '' : 's'}…`
      : 'Starting…'
    : hasCrown
      ? '✅ My castle is ready'
      : 'Place your 👑 crown first';
  $('build-help').textContent = G.sent
    ? 'Your castle is locked in.'
    : G.tool === CROWN
      ? 'Tap a column to put your crown there. Hide it well!'
      : 'Tap a column to drop a block. Tap a block to take it away.';
  $('banner').textContent = 'Build your castle';
}

function paintSiege() {
  const w = G.world;
  if (!w) return;
  const mine = G.me >= 0 ? w.ammo[G.me] : null;
  $('n-rock').textContent = '∞';
  $('n-bomb').textContent = String(mine?.bomb ?? 0);
  $('n-triple').textContent = String(mine?.triple ?? 0);
  const myTurn = G.turn === G.me && !G.anim && w.alive[G.me];
  document.querySelectorAll<HTMLButtonElement>('.am').forEach(b => {
    const a = b.dataset.ammo as Ammo;
    b.classList.toggle('on', a === G.ammo);
    b.disabled = !myTurn || (mine?.[a] ?? 0) <= 0;
  });
  const seat = G.seats[G.turn];
  $('banner').textContent = G.anim
    ? '💥'
    : !w.alive[G.me] && G.turn !== G.me
      ? `💥 Your crown fell. ${seat?.name ?? ''} is aiming…`
      : myTurn
        ? `🎯 Your turn!${windText(w.wind)}`
        : `${seat?.name ?? 'Someone'} is aiming…`;
  $('banner').style.background = G.anim ? '' : seat?.color ?? '';
}

/** " Wind ▶▶" */
function windText(wind = 0) {
  return wind ? ` Wind ${(wind > 0 ? '▶' : '◀').repeat(Math.min(3, Math.ceil(Math.abs(wind) / 3.5)))}` : '';
}

// ---- building: taps on your plot ----

function buildCam(): Cam {
  const w = innerWidth,
    h = innerHeight;
  const bar = $('build-bar').getBoundingClientRect().height || 220;
  const room = h - bar - 70;
  const s = Math.max(8, Math.min((w - 24) / PLOT_W, room / (PLOT_H + 0.5)));
  return { x: -(w / s - PLOT_W) / 2, s, ground: h - bar - 12 };
}

function buildTap(sx: number, sy: number) {
  if (G.sent) return;
  const p = toWorld(buildCam(), sx, sy);
  const x = Math.floor(p.x),
    y = Math.floor(p.y);
  if (x < 0 || x >= PLOT_W || y < 0 || y > PLOT_H + 1) return;
  if (y < PLOT_H && G.draft.cells[idx(x, y)] !== EMPTY) {
    removeBlock(G.draft, x, y);
    sfx.pop();
  } else if (dropBlock(G.draft, x, G.tool)) sfx.place();
  else {
    sfx.nope();
    tip(spent(G.draft) >= BUDGET - 0 ? 'Out of coins! Tap a block to take it away.' : 'That column is full.', 1600);
  }
  saveDraft();
  paintBuild();
}

function saveDraft() {
  localStorage.setItem(KEY('castle'), JSON.stringify(G.draft));
}

document.querySelectorAll<HTMLElement>('.tool[data-kind]').forEach(b => {
  b.onclick = () => {
    G.tool = Number(b.dataset.kind) as Cell;
    paintBuild();
  };
});
$('random').onclick = () => {
  G.draft = randomCastle();
  saveDraft();
  sfx.place();
  paintBuild();
};
$('clear').onclick = () => {
  G.draft = cloneCastle({ cells: G.draft.cells.map(() => EMPTY), dmg: G.draft.dmg.map(() => 0) });
  G.tool = WOOD;
  saveDraft();
  paintBuild();
};
$('ready').onclick = () => submitCastle();

function submitCastle() {
  if (G.sent || G.phase !== 'build') return;
  if (!crownAt(G.draft)) dropBlock(G.draft, Math.floor(PLOT_W / 2), CROWN);
  G.sent = true;
  sfx.turn();
  send({ t: 'castle', c: G.draft });
  paintBuild();
}

// ---- the siege: aiming ----

function siegeCam(dt: number): Cam {
  const w = innerWidth,
    h = innerHeight;
  const n = G.seats.length;
  const W = worldWidth(n);
  const bottom = 92,
    top = 64;
  const sH = (h - bottom - top) / (LAUNCH_Y + 5);
  // show the whole row when it fits; on a narrow phone, zoom in and follow the action
  const s = Math.min(sH, Math.max(w / (W + 2), w / 34));
  const ground = h - bottom;
  const viewW = w / s;
  let target: number;
  if (viewW >= W + 2) target = -(viewW - W) / 2;
  else {
    let focus = launchPoint(G.turn).x;
    const a = G.anim;
    if (a) {
      const t = (performance.now() - a.start) / 1000;
      const path = a.res.paths[0];
      const p = path[Math.min(path.length - 1, Math.floor(t * 30))];
      focus = p.x;
    } else if (G.turn === G.me) focus += Math.cos(G.aiming?.a ?? G.aims[G.me] ?? 0) * viewW * 0.25;
    target = focus - viewW / 2 + G.pan;
    target = Math.max(-3, Math.min(W + 3 - viewW, target));
  }
  if (isNaN(G.camX)) G.camX = target;
  G.camX += (target - G.camX) * Math.min(1, dt * (G.anim ? 6 : 3));
  return { x: G.camX, s, ground };
}

let lastCam: Cam = { x: 0, s: 10, ground: 400 };

function canAim() {
  return G.phase === 'siege' && !G.anim && G.turn === G.me && !!G.world?.alive[G.me];
}

function aimFrom(sx: number, sy: number, cx: number, cy: number) {
  const dx = sx - cx,
    dy = cy - sy; // pull back: the throw goes the other way, y up
  const len = Math.hypot(dx, dy);
  const full = Math.min(innerWidth, innerHeight) * 0.42;
  return { a: Math.atan2(dy, dx), p: Math.min(1, len / full) };
}

canvas.addEventListener('pointerdown', e => {
  unlockAudio();
  if (G.phase === 'build') return buildTap(e.clientX, e.clientY);
  if (!canAim()) return;
  canvas.setPointerCapture(e.pointerId);
  G.aiming = { sx: e.clientX, sy: e.clientY, a: G.aims[G.me], p: 0 };
});
canvas.addEventListener('pointermove', e => {
  if (!G.aiming || !canAim()) return;
  const { a, p } = aimFrom(G.aiming.sx, G.aiming.sy, e.clientX, e.clientY);
  if (p > 0.04) {
    if (Math.abs(p - G.aiming.p) > 0.08) sfx.stretch();
    G.aiming.a = a;
    G.aiming.p = p;
    G.aims[G.me] = a;
    const now = performance.now();
    if (mode !== 'solo' && now - G.lastAimSent > 120) {
      G.lastAimSent = now;
      send({ t: 'myaim', a });
    }
  }
});
const release = () => {
  const aim = G.aiming;
  G.aiming = null;
  if (!aim || !canAim()) return;
  if (aim.p < 0.12) {
    tip('Pull back further to fling harder.', 1500);
    return;
  }
  send({ t: 'fire', a: aim.a, p: aim.p, ammo: G.ammo });
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', () => (G.aiming = null));

// keyboard: arrows aim, space fires
const keyAim = { a: Math.PI / 4, p: 0.6 };
addEventListener('keydown', e => {
  if (!canAim() || (e.target as HTMLElement).tagName === 'INPUT') return;
  if (!G.aiming) {
    keyAim.a = G.aims[G.me];
    G.aiming = { sx: 0, sy: 0, a: keyAim.a, p: keyAim.p };
  }
  if (e.key === 'ArrowLeft') G.aiming.a += 0.04;
  else if (e.key === 'ArrowRight') G.aiming.a -= 0.04;
  else if (e.key === 'ArrowUp') G.aiming.p = Math.min(1, G.aiming.p + 0.02);
  else if (e.key === 'ArrowDown') G.aiming.p = Math.max(0.12, G.aiming.p - 0.02);
  else if (e.key === ' ' || e.key === 'Enter') {
    keyAim.a = G.aiming.a;
    keyAim.p = G.aiming.p;
    release();
    e.preventDefault();
    return;
  } else return;
  e.preventDefault();
  G.aims[G.me] = G.aiming.a;
});

document.querySelectorAll<HTMLButtonElement>('.am').forEach(b => {
  b.onclick = () => {
    G.ammo = b.dataset.ammo as Ammo;
    sfx.beep();
    paintSiege();
  };
});
$('pan-l').onclick = () => (G.pan -= 15);
$('pan-r').onclick = () => (G.pan += 15);

// ---- the loop ----

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const w = innerWidth,
    h = innerHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const t = now / 1000;
  if (G.phase === 'build') drawBuild(w, h, t);
  else if (G.phase === 'siege') drawSiege(w, h, t, dt);
  else drawSky(ctx, w, h, null, t);
  drawFinish(ctx, w, h);
  if (level >= 0 && G.phase !== 'none') weather(ctx, w, h, t, LEVELS[level].mood, G.phase === 'siege' ? G.camX * lastCam.s : 0, 0.7);
  // the clock
  const clock = $('clock');
  if (G.ends && G.phase !== 'none') {
    const left = Math.max(0, Math.ceil((G.ends - now) / 1000));
    clock.hidden = false;
    clock.textContent = `⏱ ${left}`;
    clock.classList.toggle('hot', left <= 5);
    if (G.phase === 'build' && left <= 0 && !G.sent) submitCastle();
  } else clock.hidden = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function drawBuild(w: number, h: number, t: number) {
  const cam = buildCam();
  drawSky(ctx, w, h, cam, t);
  drawGround(ctx, w, h, cam);
  // the plot: faint grid
  const tl = toScreen(cam, 0, PLOT_H);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(tl.x, tl.y, PLOT_W * cam.s, PLOT_H * cam.s);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= PLOT_W; x++) {
    ctx.moveTo(tl.x + x * cam.s, tl.y);
    ctx.lineTo(tl.x + x * cam.s, cam.ground);
  }
  for (let y = 0; y <= PLOT_H; y++) {
    ctx.moveTo(tl.x, cam.ground - y * cam.s);
    ctx.lineTo(tl.x + PLOT_W * cam.s, cam.ground - y * cam.s);
  }
  ctx.stroke();
  drawCastle(ctx, G.draft, 0, cam);
  // a ghost of the next block on every column
  if (!G.sent)
    for (let x = 0; x < PLOT_W; x++) {
      let y = 0;
      while (y < PLOT_H && G.draft.cells[idx(x, y)] !== EMPTY) y++;
      if (y >= PLOT_H) continue;
      const p = toScreen(cam, x, y + 1);
      ctx.globalAlpha = 0.18;
      drawBlock(ctx, G.tool, p.x, p.y, cam.s, 0, x + y);
      ctx.globalAlpha = 1;
    }
}

function drawSiege(w: number, h: number, t: number, dt: number) {
  const world = G.world!;
  stepAnim();
  const showW = G.anim?.shown ?? world;
  const cam = siegeCam(dt);
  lastCam = cam;
  if (G.shake > 0) {
    G.shake = Math.max(0, G.shake - dt * 2);
    ctx.translate((Math.random() - 0.5) * G.shake * 14, (Math.random() - 0.5) * G.shake * 14);
  }
  drawSky(ctx, w, h, cam, t);
  // catapult stands behind the castles
  G.seats.forEach((s, i) => drawCatapult(ctx, i, cam, G.aims[i] ?? 0.8, s.color, !showW.alive[i]));
  drawGround(ctx, w, h, cam);
  showW.castles.forEach((c, i) => drawCastle(ctx, c, plotLeft(i), cam));
  G.seats.forEach((s, i) =>
    drawBanner(ctx, showW, i, cam, i === G.me ? `${s.name} (you)` : s.name, s.color, i === G.turn && !G.anim, t),
  );
  // aim preview
  if (G.aiming && G.aiming.p > 0.04 && canAim()) {
    const v = velocity(G.aiming.a, G.aiming.p);
    const f = fly(world, launchPoint(G.me), v.vx, v.vy);
    const n = Math.max(8, Math.floor(f.path.length * 0.4));
    drawAimDots(ctx, f.path.slice(1, n), cam);
  }
  // balls in the air
  const a = G.anim;
  if (a) {
    const at = (performance.now() - a.start) / 1000;
    const k = at * 30;
    for (const path of a.res.paths) {
      if (k >= path.length - 1) continue;
      const i0 = Math.floor(k),
        f = k - i0;
      const p0 = path[i0],
        p1 = path[Math.min(path.length - 1, i0 + 1)];
      const p = { x: p0.x + (p1.x - p0.x) * f, y: p0.y + (p1.y - p0.y) * f };
      drawBall(ctx, p, cam, a.res.shot.ammo, at);
      // off the top of the screen: an arrow shows where it is
      const q = toScreen(cam, p.x, p.y);
      if (q.y < 60) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.beginPath();
        ctx.moveTo(q.x, 62);
        ctx.lineTo(q.x - 8, 76);
        ctx.lineTo(q.x + 8, 76);
        ctx.fill();
      }
    }
  }
  stepParticles(G.parts, dt);
  drawParticles(ctx, G.parts, cam);
  ctx.setTransform(Math.min(2, devicePixelRatio || 1), 0, 0, Math.min(2, devicePixelRatio || 1), 0, 0);
  // the pull-back line while aiming by touch
  if (G.aiming && G.aiming.p > 0.04 && (G.aiming.sx || G.aiming.sy)) {
    const full = Math.min(innerWidth, innerHeight) * 0.42 * G.aiming.p;
    const ex = G.aiming.sx - Math.cos(G.aiming.a) * full,
      ey = G.aiming.sy + Math.sin(G.aiming.a) * full;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(G.aiming.sx, G.aiming.sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff';
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    write(ctx, `${Math.round(G.aiming.p * 100)}%`, G.aiming.sx, G.aiming.sy - 26);
  }
}

/** Plays the shot: blasts go off as each ball lands, then the host's world takes over. */
function stepAnim() {
  const a = G.anim;
  if (!a) return;
  const at = (performance.now() - a.start) / 1000;
  while (a.done < a.res.blasts.length && at >= a.res.blasts[a.done].t) {
    const b = a.res.blasts[a.done++];
    const before = a.shown.castles.map(c => c.cells.slice());
    const e = explode(a.shown, b.x, b.y, b.r);
    // bits fly off every block that broke
    a.shown.castles.forEach((c, i) => {
      const left = plotLeft(i);
      const gone = new Map<Cell, number>();
      before[i].forEach((v, k) => {
        if (v !== EMPTY) gone.set(v, (gone.get(v) ?? 0) + 1);
      });
      c.cells.forEach(v => v !== EMPTY && gone.set(v, (gone.get(v) ?? 0) - 1));
      for (const [kind, n] of gone)
        for (let j = 0; j < n * 4; j++)
          G.parts.push({
            x: Math.max(left, Math.min(left + PLOT_W, b.x + (Math.random() - 0.5) * b.r * 2)),
            y: Math.max(0.3, b.y + (Math.random() - 0.5) * b.r * 2),
            vx: (Math.random() - 0.5) * 22,
            vy: 4 + Math.random() * 14,
            life: 1.2,
            max: 1.2,
            color: blockColor(kind),
            size: 0.25 + Math.random() * 0.3,
          });
    });
    for (let j = 0; j < 14; j++)
      G.parts.push({
        x: b.x,
        y: Math.max(0.3, b.y),
        vx: (Math.random() - 0.5) * 6,
        vy: (Math.random() - 0.2) * 4,
        life: 0.9,
        max: 0.9,
        color: j % 3 ? '#ffb02e' : '#ff5a1a',
        size: b.r * (0.3 + Math.random() * 0.4),
        smoke: true,
      });
    G.shake = Math.min(1, G.shake + (b.r > 2 ? 0.9 : 0.5));
    sfx.boom(b.r > 2);
    for (const i of e.knocked) {
      sfx.crown();
      tip(i === G.me ? '💥 Your crown fell!' : `💥 ${G.seats[i]?.name ?? 'Someone'}'s crown fell!`, 2400);
    }
  }
  if (at < a.dur) return;
  endAnim(a, true);
}

function endAnim(a: Anim, goOn: boolean) {
  if (G.anim !== a) return;
  G.anim = null;
  G.world = a.final;
  if (a.over) return finish(a.over);
  if (goOn) setTurn(a.next, a.secs);
  else G.turn = a.next;
}

// ---- the end ----

function finish(order: number[]) {
  const win = G.world ? winner(G.world) : null;
  const iWon = win === G.me;
  if (mode === 'solo' && iWon) localStorage.setItem(KEY('wins'), String(Number(localStorage.getItem(KEY('wins')) || 0) + 1));
  if (iWon) sfx.win();
  setTimeout(() => showResults(order, win), 900);
}

function showResults(order: number[], win: number | null) {
  const seats = G.seats;
  endGameView();
  const list = $('res-list');
  list.innerHTML = '';
  order.forEach((i, place) => {
    const s = seats[i];
    if (!s) return;
    const li = document.createElement('li');
    if (i === G.me) li.className = 'me';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = s.color;
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = `${['🥇', '🥈', '🥉'][place] ?? `${place + 1}.`} ${i === G.me ? `${s.name} (you)` : s.name}`;
    const what = document.createElement('span');
    what.textContent = i === win ? '👑' : '💥';
    li.append(dot, who, what);
    list.append(li);
  });
  const more = level >= 0 && win === G.me && campaign.win(level);
  $('again').textContent = more ? '🏰 Next castle' : level >= 0 && win !== G.me ? '🏰 Try again' : '🏰 Play again';
  const winName = win === null ? null : seats[win]?.name;
  $('res-logo').textContent = win === G.me ? '🏆' : '🏰';
  $('res-title').textContent = win === G.me ? 'You win! Your crown stands! 👑' : winName ? `${winName} wins!` : 'Everyone fell!';
  msg(mode === 'guest' ? 'Waiting for the host to start the next game…' : more ? `Next: ${LEVELS[level + 1].name}. ${LEVELS[level + 1].note}` : level === LEVELS.length - 1 && win === G.me ? 'You beat every lord in the land! 👑' : '', 'res-msg');
  $('again').hidden = mode === 'guest';
  $('to-lobby').hidden = mode !== 'host';
  showScreen('results');
  showBest();
}

function endGameView() {
  G.phase = 'none';
  G.anim = null;
  G.world = null;
  G.aiming = null;
  G.ends = 0;
  G.parts = [];
  showBars();
  $('tip').hidden = true;
}

$('again').onclick = () => {
  unlockAudio();
  if (mode === 'solo') startSolo(level < 0 ? -1 : campaign.pick);
  else if (mode === 'host') startMatch();
};
$('to-lobby').onclick = () => showLobby();
$('menu').onclick = () => {
  leaveRoom();
  showScreen('title');
};
$('quit').onclick = () => {
  if (mode === 'solo' || confirmQuit()) {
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

function showLobby(playing = H.playing) {
  showScreen('lobby');
  if (mode === 'host' && room) $('room-code').textContent = room.code;
  const isHost = mode === 'host';
  $('qr').hidden = !isHost;
  $('share').hidden = !isHost;
  $('share-help').hidden = !isHost;
  $('bot-row').hidden = !isHost;
  if (isHost) void QRCode.toCanvas($<HTMLCanvasElement>('qr'), shareUrl(), { width: 180, margin: 1 });
  const ul = $('roster');
  ul.innerHTML = '';
  for (const r of roster) {
    const li = document.createElement('li');
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = r.color;
    const n = document.createElement('span');
    n.textContent = (r.bot ? '🤖 ' : '') + r.name + (r.id === myId ? ' (you)' : '') + (r.id === 0 ? ' 👑' : '');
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
  ($('add-bot') as HTMLButtonElement).disabled = roster.length >= MAX_PLAYERS;
  ($('rm-bot') as HTMLButtonElement).disabled = !roster.some(r => r.bot);
  if (isHost)
    msg(
      playing
        ? 'A game is on.'
        : roster.length < 2
          ? 'Waiting for friends. Add a 🤖 computer castle to play right away.'
          : `${roster.length} castles ready.`,
      'lobby-msg',
    );
  else msg(playing ? 'A game is on. You’ll be in the next one!' : 'Waiting for the host to start…', 'lobby-msg');
  ($('start') as HTMLButtonElement).disabled = roster.length < 2;
}

$('start').onclick = () => {
  unlockAudio();
  if (roster.length >= 2) startMatch();
};
$('add-bot').onclick = () => {
  if (roster.length >= MAX_PLAYERS) return;
  const taken = new Set(roster.map(r => r.color));
  const usedNames = new Set(roster.map(r => r.name));
  roster.push({
    id: nextId++,
    name: BOT_NAMES.find(n => !usedNames.has(n)) ?? 'Sir Bot',
    color: COLORS.find(c => !taken.has(c)) ?? '#888',
    bot: true,
  });
  sendLobby();
};
$('rm-bot').onclick = () => {
  const i = roster.map(r => r.bot).lastIndexOf(true);
  if (i >= 0) roster.splice(i, 1);
  sendLobby();
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Castle Siege', text: 'Come knock my castle down!', url });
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
  level = -1;
  endGameView();
  H.playing = false;
  H.token++;
  clearTimeout(H.buildTimer);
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

// ---- sound ----

const muteBtn = $('mute');
const paintMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
paintMute();
muteBtn.onclick = () => {
  setMuted(!isMuted());
  paintMute();
};
document.addEventListener('gesturestart', e => e.preventDefault());

// for automated playtests: ?test puts the game on window
if (TEST) Object.assign(window, { G, H, lastCam: () => lastCam, send });

// ?join=CODE links (from the QR code) join right away
const joinCode = new URLSearchParams(location.search).get('join');
if (joinCode) {
  $<HTMLInputElement>('code').value = cleanCode(joinCode);
  if (localStorage.getItem(KEY('name'))) void join(joinCode);
  else {
    msg('Type your name, pick a color, then tap Join.');
    nameInput.focus();
  }
}

realize();
