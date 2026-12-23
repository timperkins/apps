import './style.css';
import QRCode from 'qrcode';
import { dayKind, nextRank, rankOf,
  Hotel,
  MAX_ROOMS,
  MAX_WAITING,
  NEED_EMOJI,
  TOOLS,
  UPGRADES,
  type HotelEvent,
  type SaveData,
  type Tool,
} from './game';
import { MAX_PLAYERS, cleanCode, joinRoom, openRoom, type Host, type Link } from './net';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';
import { realize, surfaces } from '../../../shared/icons';

surfaces({ wood: ['wood', '#a8703c'], dark: ['wood', '#6d4022'], paper: ['snow', '#f7eeda'], wall: ['snow', '#d9c49a'], brass: ['metal', '#d8b04c'], floor: ['wood', '#c08a54'] });

// Screens, the room, and drawing the hotel. Solo keeps your hotel from day to day; with friends
// everyone starts a fresh hotel at the same moment and the most coins earned in the day wins.

const DAY = 150;
/** Friends play one longer day, so there is time to grow the hotel. */
const FRIENDS_DAY = 240;
const COLORS = ['#ff5a5f', '#3ea6ff', '#ffb000', '#3fbf5a', '#b06bff', '#ff8a1c', '#ff5fb0', '#17c3b2'];
const SAVE_KEY = 'pet-hotel-save';
const TEST = new URLSearchParams(location.search).has('test');

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const screens = { title: $('title'), lobby: $('lobby'), results: $('results') };
function showScreen(which: keyof typeof screens | null) {
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== which;
}

// ---- you ----

const nameInput = $<HTMLInputElement>('name');
nameInput.value = localStorage.getItem('pet-hotel-name') || '';
nameInput.addEventListener('input', () => localStorage.setItem('pet-hotel-name', nameInput.value.trim()));
let myColor = localStorage.getItem('pet-hotel-color') || COLORS[Math.floor(Math.random() * COLORS.length)];
const colorsEl = $('colors');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.background = c;
  b.setAttribute('aria-label', 'Pick this color');
  b.onclick = () => {
    myColor = c;
    localStorage.setItem('pet-hotel-color', c);
    paintSwatches();
  };
  colorsEl.append(b);
}
function paintSwatches() {
  colorsEl.querySelectorAll<HTMLElement>('.swatch').forEach((b, i) => b.classList.toggle('on', COLORS[i] === myColor));
}
paintSwatches();
const myName = () => nameInput.value.trim().slice(0, 12) || 'Pet Pal';

function loadSave(): SaveData | null {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') as SaveData | null;
    return s && typeof s.day === 'number' ? s : null;
  } catch {
    return null;
  }
}

function paintTitle() {
  const s = loadSave();
  $('solo').textContent = s ? `▶ Play solo (day ${s.day}, ⭐ ${s.stars ?? 0})` : '▶ Play solo';
  $('restart').hidden = !s;
  const best = Number(localStorage.getItem('pet-hotel-best') || 0);
  $('best').textContent = best ? `Your best solo day: 🪙 ${best}` : '';
}
paintTitle();

// ---- the room ----

interface Player {
  id: number;
  name: string;
  color: string;
}
type Score = [number, number, number, number];
type Mode = 'solo' | 'host' | 'guest';
let mode: Mode = 'solo';
let hotel: Hotel | null = null;
let roster: Player[] = [];
let myId = 0;
/** Ids in the day now running (or last run). */
let players: number[] = [];
const finals = new Map<number, Score>();
const latest = new Map<number, Score>();
let playing = false;
let sendTimer = 0;
let overTimer = 0;

// host side
let room: Host | null = null;
const guests = new Map<number, Link>();
let nextId = 1;

// guest side
let hostLink: Link | null = null;

type Msg =
  | { t: 'hello'; name: string; color: string }
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'lobby'; roster: Player[]; playing: boolean }
  | { t: 'start'; seed: number; players: number[] }
  | { t: 'me'; s: Score }
  | { t: 'board'; p: [number, ...Score][] }
  | { t: 'done'; s: Score }
  | { t: 'over'; res: [number, Score][] };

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
  beginDay(Math.floor(Math.random() * 2 ** 31), [0], loadSave() ?? undefined);
};

$('restart').onclick = () => {
  const b = $('restart');
  if (!b.dataset.armed) {
    b.dataset.armed = '1';
    b.textContent = 'Tap again to start over';
    setTimeout(() => {
      delete b.dataset.armed;
      b.textContent = 'Start a new hotel';
    }, 2500);
    return;
  }
  delete b.dataset.armed;
  b.textContent = 'Start a new hotel';
  localStorage.removeItem(SAVE_KEY);
  paintTitle();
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
    endDayView();
    mode = 'solo';
    showScreen('title');
    msg('The game room closed.');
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
      roster.push({ id, name: String(m.name || 'Pet Pal').slice(0, 12), color });
      guests.set(id, link);
      link.send({ t: 'welcome', id } satisfies Msg);
      sendLobby();
    } else if (id >= 0) fromGuest(id, m);
  });
  link.onClose(() => {
    if (id < 0) return;
    guests.delete(id);
    roster = roster.filter(r => r.id !== id);
    if (playing && players.includes(id)) {
      // keep their score on the board if they'd finished; otherwise they're out
      if (!finals.has(id)) {
        players = players.filter(p => p !== id);
        latest.delete(id);
      }
      checkOver();
    }
    sendLobby();
  });
}

function sendAll(m: Msg) {
  for (const l of guests.values()) l.send(m);
}

function sendLobby() {
  sendAll({ t: 'lobby', roster, playing });
  if (!screens.lobby.hidden) showLobby();
}

function fromGuest(id: number, m: Msg) {
  if (m.t === 'me' && playing) latest.set(id, m.s);
  else if (m.t === 'done' && playing && players.includes(id) && !finals.has(id)) {
    finals.set(id, m.s);
    latest.set(id, m.s);
    checkOver();
  }
}

function startHostDay() {
  if (mode !== 'host') return;
  const seed = Math.floor(Math.random() * 2 ** 31);
  const ids = roster.map(r => r.id);
  sendAll({ t: 'start', seed, players: ids });
  beginDay(seed, ids);
  sendLobby();
}

function checkOver(force = false) {
  if (mode !== 'host' || !playing) return;
  if (!force && !players.every(id => finals.has(id))) return;
  const res = players.map(id => [id, finals.get(id) ?? latest.get(id) ?? [0, 0, 0, 0]] as [number, Score]);
  sendAll({ t: 'over', res });
  finish(res);
  sendLobby();
}

// ---- guest: what the host says ----

function fromHost(m: Msg) {
  switch (m.t) {
    case 'welcome':
      myId = m.id;
      break;
    case 'full':
      msg(`That game is full (${MAX_PLAYERS} players).`);
      break;
    case 'lobby':
      roster = m.roster;
      if (!playing && screens.results.hidden) showLobby(m.playing);
      else if (!screens.lobby.hidden) showLobby(m.playing);
      break;
    case 'start':
      if (m.players.includes(myId)) beginDay(m.seed, m.players);
      break;
    case 'board':
      for (const [id, ...s] of m.p) if (id !== myId) latest.set(id, s as Score);
      break;
    case 'over':
      if (playing || !screens.results.hidden) finish(m.res);
      break;
  }
}

// ---- the day ----

let lastFrame = 0;
let raf = 0;
let dayDone = false;
let lastBeep = 0;

function beginDay(seed: number, ids: number[], save?: SaveData) {
  endDayView();
  playing = true;
  dayDone = false;
  players = ids.slice();
  finals.clear();
  latest.clear();
  hotel = new Hotel(seed, mode === 'solo' ? DAY : FRIENDS_DAY, mode === 'solo' ? save : undefined);
  if (TEST) (window as unknown as { hotel: Hotel }).hotel = hotel;
  buildRooms();
  paintTools();
  showScreen(null);
  $('play').hidden = false;
  $('board').hidden = mode === 'solo';
  const k = hotel.kind;
  if (mode !== 'solo') toast('Hotels are open! 🛎️', 1400);
  else if (k.note) toast(`Day ${hotel.day}: ${k.emoji} ${k.name}! ${k.note}`, 4200);
  else toast(`Day ${hotel.day}! Earn 🪙 ${hotel.goal} today 🛎️`, 1900);
  $('goal-stat').hidden = mode !== 'solo';
  lastFrame = performance.now();
  lastBeep = 0;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
  clearInterval(sendTimer);
  sendTimer = window.setInterval(sendScore, 500);
}

function frame(now: number) {
  raf = requestAnimationFrame(frame);
  if (!hotel) return;
  let dt = (now - lastFrame) / 1000;
  lastFrame = now;
  // solo pauses while the phone is away; with friends the day keeps the same clock for everyone
  if (mode === 'solo') dt = Math.min(dt, 0.1);
  while (dt > 0 && !hotel.over) {
    const step = Math.min(dt, 0.1);
    hotel.update(step);
    dt -= step;
  }
  for (const e of hotel.events.splice(0)) onEvent(e);
  const left = Math.ceil(hotel.timeLeft);
  if (left <= 10 && left > 0 && left !== lastBeep) {
    lastBeep = left;
    sfx.beep(false);
  }
  draw();
  if (hotel.over && !dayDone) {
    dayDone = true;
    sfx.beep(true);
    onDayDone();
  }
}

let lastStars = 0;
let lastGoal = 0;

function onDayDone() {
  const h = hotel!;
  const s = h.score();
  if (mode === 'solo') {
    lastStars = h.dayStars();
    h.stars += lastStars;
    lastGoal = h.goal;
  }
  closeShop();
  toast('Time’s up! 🌙', 1500);
  if (mode === 'solo') {
    const best = Number(localStorage.getItem('pet-hotel-best') || 0);
    if (h.earned > best) localStorage.setItem('pet-hotel-best', String(h.earned));
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...h.save(), day: h.day + 1 }));
    setTimeout(() => finish([[0, s]]), 1500);
  } else if (mode === 'host') {
    finals.set(0, s);
    latest.set(0, s);
    setTimeout(() => checkOver(), 1500);
    // anyone whose phone went to sleep doesn't hold up the results for long
    clearTimeout(overTimer);
    overTimer = window.setTimeout(() => checkOver(true), 7000);
  } else hostLink?.send({ t: 'done', s } satisfies Msg);
}

function sendScore() {
  if (!hotel || mode === 'solo') return;
  const s = hotel.score();
  latest.set(myId, s);
  if (mode === 'guest') hostLink?.send({ t: 'me', s } satisfies Msg);
  else {
    const p: [number, ...Score][] = [];
    for (const id of players) {
      const v = latest.get(id);
      if (v) p.push([id, ...v]);
    }
    sendAll({ t: 'board', p });
  }
  paintBoard();
}

function endDayView() {
  cancelAnimationFrame(raf);
  clearInterval(sendTimer);
  clearTimeout(overTimer);
  hotel = null;
  playing = false;
  closeShop();
  $('play').hidden = true;
}

function finish(res: [number, Score][]) {
  const wasSolo = mode === 'solo';
  const day = hotel?.day ?? 1;
  endDayView();
  const name = (id: number) => roster.find(r => r.id === id)?.name ?? 'Someone';
  const color = (id: number) => roster.find(r => r.id === id)?.color ?? '#888';
  const sorted = res.slice().sort(([, a], [, b]) => b[0] - a[0] || b[1] - a[1]);
  const list = $('res-list');
  list.innerHTML = '';
  sorted.forEach(([id, s], i) => {
    const li = document.createElement('li');
    if (id === myId) li.className = 'me';
    const medal = wasSolo ? '' : ['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`;
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = color(id);
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = `${medal} ${id === myId ? `${name(id)} (you)` : name(id)}`;
    const sub = document.createElement('span');
    sub.className = 'sub';
    sub.textContent = `😊 ${s[1]} happy · 😾 ${s[2]} grumpy · 🚪 ${s[3]} rooms`;
    who.append(sub);
    const what = document.createElement('span');
    what.className = 'what';
    what.textContent = `🪙 ${s[0]}`;
    li.append(dot, who, what);
    list.append(li);
  });
  const won = sorted[0]?.[0] === myId;
  if (wasSolo) {
    const s = res[0][1];
    const all = loadSave()?.stars ?? 0;
    const up = nextRank(all);
    const next = dayKind(day + 1);
    $('res-title').textContent = `Day ${day} done! ${'⭐'.repeat(lastStars) || '🌙'}`;
    const how = lastStars === 3 ? 'Three stars. Amazing!' : lastStars ? 'More coins and no grumpy pets give more stars.' : `You needed 🪙 ${lastGoal} for a star. Try again tomorrow!`;
    const rank = lastStars && rankOf(all) !== rankOf(all - lastStars) ? `🏆 You are now a ${rankOf(all).toLowerCase()}!` : `${rankOf(all)}, ⭐ ${all}${up ? ` (${up[1].toLowerCase()} at ${up[0]})` : ''}.`;
    msg(`${how} ${rank}${next.note ? ` Tomorrow: ${next.emoji} ${next.name}. ${next.note}` : ''}`, 'res-msg');
  } else {
    $('res-title').textContent = won ? 'Best hotel! 🏆' : 'Day over 🌙';
    msg(mode === 'guest' ? 'Waiting for the host to start the next day…' : '', 'res-msg');
  }
  if (won || wasSolo) sfx.win();
  $('again').textContent = wasSolo ? '☀️ Next day' : '🛎️ Play again';
  $('again').hidden = mode === 'guest';
  $('to-lobby').hidden = mode !== 'host';
  showScreen('results');
  paintTitle();
}

$('again').onclick = () => {
  unlockAudio();
  if (mode === 'solo') $('solo').click();
  else if (mode === 'host') startHostDay();
};
$('to-lobby').onclick = () => showLobby();
$('menu').onclick = () => {
  leaveRoom();
  showScreen('title');
};
$('quit').onclick = () => {
  if (!confirmQuit()) return;
  if (mode === 'solo') {
    endDayView();
    showScreen('title');
  } else {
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

// ---- drawing the hotel ----

interface RoomEls {
  root: HTMLElement;
  num: HTMLElement;
  pet: HTMLElement;
  bubble: HTMLElement;
  bar: HTMLElement;
  fx: HTMLElement;
  label: HTMLElement;
}
let roomEls: RoomEls[] = [];
let lockedEl: HTMLElement | null = null;
const roomsEl = $('rooms');
const deskEl = $('desk');
const deskSlots: HTMLElement[] = [];
for (let i = 0; i < MAX_WAITING; i++) {
  const d = document.createElement('div');
  d.className = 'guest';
  d.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (!hotel) return;
    unlockAudio();
    hotel.checkIn(i);
  });
  deskEl.append(d);
  deskSlots.push(d);
}

function buildRooms() {
  if (!hotel) return;
  roomsEl.innerHTML = '';
  roomEls = hotel.rooms.map((_, i) => makeRoom(i));
  lockedEl = null;
  if (hotel.rooms.length < MAX_ROOMS) {
    lockedEl = document.createElement('button');
    lockedEl.className = 'room locked';
    lockedEl.innerHTML = '<div style="font-size:26px">🚪➕</div><div class="label"></div>';
    lockedEl.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (!hotel) return;
      unlockAudio();
      if (hotel.buyRoom()) {
        buildRooms();
        toast('New room! 🚪', 900);
      } else toast(`A new room costs 🪙 ${hotel.roomCost()}`, 1100);
    });
    roomsEl.append(lockedEl);
  }
  // more rooms, smaller rooms: keep everything on one screen
  roomsEl.style.gridTemplateColumns = hotel.rooms.length + (lockedEl ? 1 : 0) > 6 ? '1fr 1fr 1fr' : '1fr 1fr';
}

function makeRoom(i: number): RoomEls {
  const root = document.createElement('div');
  root.className = 'room';
  root.innerHTML = `<span class="num"></span><span class="bed">🛏️</span><span class="pet"></span><span class="fx"></span><span class="bubble"></span><span class="label"></span><span class="bar"><i></i></span>`;
  const q = (s: string) => root.querySelector<HTMLElement>(s)!;
  const els: RoomEls = {
    root,
    num: q('.num'),
    pet: q('.pet'),
    bubble: q('.bubble'),
    bar: q('.bar'),
    fx: q('.fx'),
    label: q('.label'),
  };
  els.num.textContent = String(101 + i);
  root.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (!hotel) return;
    unlockAudio();
    hotel.tapRoom(i);
  });
  roomsEl.append(root);
  return els;
}

function patienceColor(p: number) {
  return `hsl(${Math.round(Math.max(0, Math.min(1, p)) * 120)}, 80%, 45%)`;
}

function draw() {
  const h = hotel;
  if (!h) return;
  $('clock').textContent = String(Math.ceil(h.timeLeft));
  $('clock').parentElement!.classList.toggle('low', h.timeLeft <= 10);
  $('coins').textContent = String(h.coins);
  $('happy').textContent = String(h.happy);
  const stars = h.dayStars();
  $('goal').textContent = stars ? '⭐'.repeat(stars) : `${h.earned}/${h.goal}`;
  $('shop-btn').classList.toggle('can', UPGRADES.some(u => h.coins >= h.upgradeCost(u.id)));
  if (!$('shop').hidden) paintShop();

  deskSlots.forEach((d, i) => {
    const p = h.desk[i];
    d.classList.toggle('full', !!p);
    d.classList.toggle('wiggle', !!p && p.patience < 0.35);
    if (p) {
      if (d.dataset.uid !== String(p.uid)) {
        d.dataset.uid = String(p.uid);
        d.innerHTML = `${p.sp.emoji}<span class="tag">${p.vip ? '👑' : ''}${p.needs.length}✦</span>`;
      }
      d.style.setProperty('--p', `${Math.round(p.patience * 100)}%`);
      d.style.setProperty('--pc', patienceColor(p.patience));
    } else if (d.dataset.uid) {
      delete d.dataset.uid;
      d.innerHTML = '';
    }
  });

  h.rooms.forEach((r, i) => {
    const el = roomEls[i];
    if (!el) return;
    const p = r.pet;
    el.root.classList.toggle('dirty', !p && r.dirty);
    el.root.classList.toggle('match', !p && r.dirty && h.tool === 'clean');
    el.root.classList.toggle('busy', !!p && p.busy > 0);
    el.root.classList.toggle('napping', !!p && p.busyWith === 'nap');
    el.pet.textContent = p ? p.sp.emoji : '';
    el.pet.style.filter = p && p.mood > 0 ? 'grayscale(0.6)' : '';
    el.label.textContent = p ? (p.vip ? '👑 Famous!' : '') : r.dirty ? '🧹 Messy!' : 'Free room';
    el.bar.hidden = !p;
    if (p) {
      el.bar.style.setProperty('--p', `${Math.round(p.patience * 100)}%`);
      el.bar.style.setProperty('--pc', patienceColor(p.patience));
    }
    const need = p && p.busy <= 0 ? p.needs[0] : undefined;
    el.bubble.hidden = !need && !(p && p.mood > 0);
    const bubbleText = p && p.mood > 0 ? p.moodFace : need ? NEED_EMOJI[need] : '';
    const more = need && p!.needs.length > 1 ? `<span class="more">+${p!.needs.length - 1}</span>` : '';
    const html = bubbleText + more;
    if (el.bubble.dataset.html !== html) {
      el.bubble.dataset.html = html;
      el.bubble.innerHTML = html;
    }
    el.bubble.classList.toggle('match', !!need && need === h.tool && !(p!.mood > 0));
    el.fx.textContent = p && p.busyWith ? busyFx(p.busyWith) : '';
  });

  if (lockedEl) {
    const c = h.roomCost();
    lockedEl.classList.toggle('can', h.coins >= c);
    const label = lockedEl.querySelector('.label')!;
    const text = `Add room 🪙 ${c}`;
    if (label.textContent !== text) label.textContent = text;
  }
}

function busyFx(n: string) {
  return n === 'food' ? '😋' : n === 'bath' ? '🫧' : n === 'play' ? '💛' : '💤';
}

function onEvent(e: HotelEvent) {
  switch (e.k) {
    case 'arrive':
      sfx.arrive();
      break;
    case 'checkin':
      sfx.checkin();
      break;
    case 'care':
      sfx[e.need]();
      break;
    case 'helper':
      flash(e.room, 'cheer');
      break;
    case 'wrong':
      sfx.wrong();
      flash(e.room, 'shake');
      break;
    case 'paid': {
      sfx.paid();
      const el = roomEls[e.room];
      if (el) {
        const pop = document.createElement('span');
        pop.className = 'pop';
        pop.textContent = `💖 +${e.coins}🪙`;
        el.root.append(pop);
        setTimeout(() => pop.remove(), 1400);
      }
      break;
    }
    case 'grumpy':
      sfx.grumpy();
      toast(e.where === 'desk' ? '😾 A pet got tired of waiting!' : '😾 A pet left grumpy!', 1100);
      break;
    case 'clean':
      sfx.clean();
      break;
    case 'buy':
      sfx.buy();
      break;
    case 'nope':
      sfx.nope();
      if (hotel && hotel.rooms.every(r => r.pet || r.dirty)) toast('No free rooms! 🧹 Clean one or add one', 1200);
      break;
  }
}

function flash(i: number, cls: string) {
  const el = roomEls[i]?.root;
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 400);
}

let toastTimer = 0;
function toast(text: string, ms: number) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (t.hidden = true), ms);
}

// ---- tools ----

const toolBtns = new Map<Tool, HTMLElement>();
for (const tl of TOOLS) {
  const b = document.createElement('button');
  b.className = 'tool';
  b.innerHTML = `${tl.emoji}<span>${tl.label}</span>`;
  b.addEventListener('pointerdown', e => {
    e.preventDefault();
    pickTool(tl.id);
  });
  $('tools').append(b);
  toolBtns.set(tl.id, b);
}
function pickTool(t: Tool) {
  if (!hotel) return;
  unlockAudio();
  hotel.tool = t;
  paintTools();
}
function paintTools() {
  for (const [id, b] of toolBtns) b.classList.toggle('on', hotel?.tool === id);
}
addEventListener('keydown', e => {
  if (!hotel || (e.target as HTMLElement).tagName === 'INPUT') return;
  const n = Number(e.key);
  if (n >= 1 && n <= TOOLS.length) pickTool(TOOLS[n - 1].id);
});

// ---- the shop ----

$('shop-btn').onclick = () => {
  if (!hotel) return;
  unlockAudio();
  paintShop(true);
  $('shop').hidden = false;
};
$('shop-close').onclick = closeShop;
$('shop').addEventListener('pointerdown', e => {
  if (e.target === $('shop')) closeShop();
});
function closeShop() {
  $('shop').hidden = true;
}

let shopSig = '';
function paintShop(force = false) {
  const h = hotel;
  if (!h) return;
  $('shop-coins').textContent = String(h.coins);
  const sig = UPGRADES.map(u => `${h.up[u.id]}:${h.coins >= h.upgradeCost(u.id)}`).join(',');
  if (!force && sig === shopSig) return;
  shopSig = sig;
  const ul = $('shop-list');
  ul.innerHTML = '';
  for (const u of UPGRADES) {
    const lv = h.up[u.id];
    const cost = h.upgradeCost(u.id);
    const li = document.createElement('li');
    const maxed = cost === Infinity;
    li.innerHTML = `<span class="ico">${u.emoji}</span><span class="txt"><b></b><small></small><span class="lv"></span></span><button></button>`;
    li.querySelector('b')!.textContent = u.name;
    li.querySelector('small')!.textContent = maxed ? 'All done!' : u.says[lv];
    li.querySelector('.lv')!.textContent = '★'.repeat(lv) + '☆'.repeat(u.cost.length - lv);
    const btn = li.querySelector('button')!;
    btn.textContent = maxed ? 'Max' : `🪙 ${cost}`;
    btn.disabled = maxed || h.coins < cost;
    btn.onclick = () => {
      if (hotel?.buyUpgrade(u.id)) {
        if (u.id === 'sign') toast(`${u.says[lv].replace(' come to stay', ' can come now')}`, 1600);
        paintShop(true);
      }
    };
    ul.append(li);
  }
}

// ---- friends' scores while playing ----

function paintBoard() {
  if (mode === 'solo') return;
  const ul = $('board');
  ul.innerHTML = '';
  const rows = players
    .map(id => ({ id, s: latest.get(id) ?? ([0, 0, 0, 0] as Score), p: roster.find(r => r.id === id) }))
    .sort((a, b) => b.s[0] - a.s[0]);
  for (const r of rows) {
    const li = document.createElement('li');
    if (r.id === myId) li.className = 'me';
    li.style.setProperty('--c', r.p?.color ?? '#888');
    li.textContent = `${r.p?.name ?? '?'} 🪙${r.s[0]}`;
    ul.append(li);
  }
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

function showLobby(dayOn = playing) {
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
  if (isHost) msg(roster.length < 2 ? 'Waiting for friends. You can start alone too.' : `${roster.length} hotel owners ready.`, 'lobby-msg');
  else msg(dayOn ? 'A day is going. You’ll be in the next one!' : 'Waiting for the host to start…', 'lobby-msg');
}

$('start').onclick = () => {
  unlockAudio();
  startHostDay();
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Pet Hotel', text: 'Come run a pet hotel with me!', url });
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
  endDayView();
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

// ?join=CODE links (from the QR code) join right away
const joinCode = new URLSearchParams(location.search).get('join');
if (joinCode) {
  $<HTMLInputElement>('code').value = cleanCode(joinCode);
  if (localStorage.getItem('pet-hotel-name')) void join(joinCode);
  else {
    msg('Type your name, pick a color, then tap Join.');
    nameInput.focus();
  }
}

// every emoji on the page becomes a painting
realize();
