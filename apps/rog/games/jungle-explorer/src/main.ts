import { realize } from '../../../shared/icons';
import { Campaign } from '../../../shared/levels';
import './style.css';
import QRCode from 'qrcode';
import { HURRY, Race, bindTouch, type Outcome, type Racer, type Snap } from './game';
import { END, LEVELS, setLevel } from './level';
import { MAX_PLAYERS, cleanCode, joinRoom, openRoom, type Host, type Link } from './net';
import { isMuted, setMuted, unlockAudio } from './audio';

// Screens and the room: solo, hosting (your device runs the room), or joining a friend's room.

const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#7ae15a', '#c77dff', '#ff9f1c', '#ff6fb5', '#2ee6c5'];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const screens = { title: $('title'), lobby: $('lobby'), results: $('results') };
function showScreen(which: keyof typeof screens | null) {
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== which;
}

// ---- you ----

const nameInput = $<HTMLInputElement>('name');
nameInput.value = localStorage.getItem('jungle-explorer-name') || '';
nameInput.addEventListener('input', () => localStorage.setItem('jungle-explorer-name', nameInput.value.trim()));
let myColor = localStorage.getItem('jungle-explorer-color') || COLORS[Math.floor(Math.random() * COLORS.length)];
const colorsEl = $('colors');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.background = c;
  b.setAttribute('aria-label', 'Pick this color');
  b.onclick = () => {
    myColor = c;
    localStorage.setItem('jungle-explorer-color', c);
    paintSwatches();
  };
  colorsEl.append(b);
}
function paintSwatches() {
  colorsEl.querySelectorAll<HTMLElement>('.swatch').forEach((b, i) => b.classList.toggle('on', COLORS[i] === myColor));
}
paintSwatches();
const myName = () => nameInput.value.trim().slice(0, 12) || 'Explorer';

const campaign = new Campaign('jungle-explorer', LEVELS, $('solo'));
/** The level now being played (or last played). */
let playing = 0;

function showBest() {
  const t = Number(localStorage.getItem(campaign.key('jungle-explorer-best-time')) || 0);
  const g = Number(localStorage.getItem(campaign.key('jungle-explorer-best-gems')) || 0);
  $('best').textContent = t ? `Your best solo run: ${t.toFixed(1)} s · most treasure: 💎 ${g}` : '';
}
showBest();
campaign.onPick = showBest;

// ---- the room ----

type Mode = 'solo' | 'host' | 'guest';
let mode: Mode = 'solo';
let race: Race | null = null;
let roster: Racer[] = [];
let myId = 0;
/** Ids in the race now running (or last run). */
let racers: number[] = [];
/** id -> outcome, for the race now running. */
const outcomes = new Map<number, Outcome>();
let racing = false;
let sendTimer = 0;
let hurried = false;
let hurryTimer = 0;

// host side
let room: Host | null = null;
const guests = new Map<number, Link>();
const latest = new Map<number, Snap>();
let nextId = 1;

// guest side
let hostLink: Link | null = null;

type Msg =
  | { t: 'hello'; name: string; color: string }
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'lobby'; roster: Racer[]; racing: boolean }
  | { t: 'start'; seed: number; level: number; racers: number[] }
  | { t: 'me'; s: Snap }
  | { t: 'snap'; p: [number, ...Snap][] }
  | { t: 'hurry' }
  | { t: 'done'; o: Outcome }
  | { t: 'over'; res: [number, Outcome][] };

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
  beginRace(Math.floor(Math.random() * 2 ** 31), campaign.pick, [0]);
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
    endRaceView();
    mode = 'solo';
    showScreen('title');
    msg('The race room closed.');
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
      roster.push({ id, name: String(m.name || 'Explorer').slice(0, 12), color });
      guests.set(id, link);
      link.send({ t: 'welcome', id } satisfies Msg);
      sendLobby();
    } else if (id >= 0) fromGuest(id, m);
  });
  link.onClose(() => {
    if (id < 0) return;
    guests.delete(id);
    latest.delete(id);
    roster = roster.filter(r => r.id !== id);
    if (racing && racers.includes(id)) {
      racers = racers.filter(r => r !== id);
      race?.dropOther(id);
      checkOver();
    }
    sendLobby();
  });
}

function sendAll(m: Msg) {
  for (const l of guests.values()) l.send(m);
}

function sendLobby() {
  sendAll({ t: 'lobby', roster, racing });
  if (!screens.lobby.hidden) showLobby();
}

function fromGuest(id: number, m: Msg) {
  if (m.t === 'me' && racing) {
    latest.set(id, m.s);
    race?.setOther(id, ...m.s);
  } else if (m.t === 'done' && racing && racers.includes(id) && !outcomes.has(id)) {
    outcomes.set(id, m.o);
    if (m.o.done) startHurry();
    checkOver();
  }
}

function startHostRace() {
  if (mode !== 'host') return;
  const seed = Math.floor(Math.random() * 2 ** 31);
  const ids = roster.map(r => r.id);
  const level = campaign.pick;
  sendAll({ t: 'start', seed, level, racers: ids });
  beginRace(seed, level, ids);
  sendLobby();
}

/** Host: the first explorer reached the temple, so everyone else has HURRY seconds. */
function startHurry() {
  if (hurried || mode !== 'host') return;
  hurried = true;
  sendAll({ t: 'hurry' });
  race?.hurry();
  // anyone whose device goes quiet is ranked by where they were last seen
  clearTimeout(hurryTimer);
  hurryTimer = window.setTimeout(() => {
    if (!racing) return;
    for (const id of racers)
      if (!outcomes.has(id)) {
        const v = latest.get(id);
        outcomes.set(id, { done: false, time: race?.t ?? 0, dist: Math.min(END, v?.[0] ?? 0), gems: v?.[5] ?? 0 });
      }
    checkOver();
  }, (HURRY + 6) * 1000);
}

function checkOver() {
  if (mode !== 'host' || !racing) return;
  if (!racers.every(id => outcomes.has(id))) return;
  clearTimeout(hurryTimer);
  const res = racers.map(id => [id, outcomes.get(id)!] as [number, Outcome]);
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
      msg(`That race is full (${MAX_PLAYERS} players).`);
      break;
    case 'lobby':
      roster = m.roster;
      if (!racing && screens.results.hidden) showLobby(m.racing);
      else if (!screens.lobby.hidden) showLobby(m.racing);
      break;
    case 'start':
      if (m.racers.includes(myId)) beginRace(m.seed, m.level, m.racers);
      break;
    case 'snap':
      for (const [id, ...s] of m.p) if (id !== myId) race?.setOther(id, ...s);
      break;
    case 'hurry':
      race?.hurry();
      break;
    case 'over':
      if (racing) finish(m.res);
      break;
  }
}

// ---- the race ----

function beginRace(seed: number, level: number, ids: number[]) {
  race?.stop();
  playing = setLevel(level);
  racing = true;
  racers = ids.slice();
  outcomes.clear();
  latest.clear();
  hurried = false;
  clearTimeout(hurryTimer);
  const me = roster.find(r => r.id === myId) ?? { id: myId, name: myName(), color: myColor };
  const others = roster.filter(r => ids.includes(r.id) && r.id !== myId);
  race = new Race({ canvas, seed, me, others, onOutcome: o => onMyOutcome(o) });
  race.start();
  race.show(campaign.title(playing), 3);
  // for automated playtests: ?test puts the race on window
  if (new URLSearchParams(location.search).has('test')) (window as unknown as { race: Race }).race = race;
  showScreen(null);
  $('hud').hidden = false;
  $('controls').hidden = false;
  $('place-box').hidden = mode === 'solo';
  clearInterval(sendTimer);
  sendTimer = window.setInterval(tick, 66);
}

function onMyOutcome(o: Outcome) {
  if (mode === 'solo') {
    if (o.done) {
      const prev = Number(localStorage.getItem(campaign.key('jungle-explorer-best-time', playing)) || 0);
      if (!prev || o.time < prev) localStorage.setItem(campaign.key('jungle-explorer-best-time', playing), String(o.time));
    }
    const prevG = Number(localStorage.getItem(campaign.key('jungle-explorer-best-gems', playing)) || 0);
    if (o.gems > prevG) localStorage.setItem(campaign.key('jungle-explorer-best-gems', playing), String(o.gems));
    setTimeout(() => finish([[0, o]]), o.done ? 2400 : 1400);
  } else if (mode === 'host') {
    outcomes.set(0, o);
    if (o.done) startHurry();
    // let the win play out before the results come up
    setTimeout(checkOver, 1200);
  } else hostLink?.send({ t: 'done', o } satisfies Msg);
}

/** Every 66 ms: send where you are, and update the numbers on screen. */
function tick() {
  if (!race) return;
  const s = race.snapshot();
  if (mode === 'guest') hostLink?.send({ t: 'me', s } satisfies Msg);
  else if (mode === 'host') {
    const p: [number, ...Snap][] = [[0, ...s]];
    for (const [id, v] of latest) if (racers.includes(id)) p.push([id, ...v]);
    sendAll({ t: 'snap', p });
  }
  $('gems').textContent = String(race.gems);
  const left = race.timeLeft;
  const hurry = left <= HURRY && race.status !== 2;
  $('clock').textContent = hurry ? String(Math.max(0, Math.ceil(left))) : Math.max(0, race.t).toFixed(1);
  $('clock').parentElement!.classList.toggle('hot', hurry);
  $('m').textContent = String(Math.max(0, Math.round((END - Math.min(END, race.x)) / 10)));
  if (mode !== 'solo') $('place').textContent = ordinal(race.place());
}

function endRaceView() {
  race?.stop();
  race = null;
  racing = false;
  clearInterval(sendTimer);
  $('hud').hidden = true;
  $('controls').hidden = true;
}

function finish(res: [number, Outcome][]) {
  endRaceView();
  const name = (id: number) => roster.find(r => r.id === id)?.name ?? 'Someone';
  const color = (id: number) => roster.find(r => r.id === id)?.color ?? '#888';
  const sorted = res.slice().sort(([, a], [, b]) => (a.done !== b.done ? (a.done ? -1 : 1) : a.done ? a.time - b.time : b.dist - a.dist || b.gems - a.gems));
  const list = $('res-list');
  list.innerHTML = '';
  sorted.forEach(([id, o], i) => {
    const li = document.createElement('li');
    if (id === myId) li.className = 'me';
    const medal = mode === 'solo' ? '' : ['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`;
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = color(id);
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = `${medal} ${id === myId ? `${name(id)} (you)` : name(id)}`;
    const what = document.createElement('span');
    what.className = 'what';
    what.textContent = (o.done ? `🛕 ${o.time.toFixed(1)} s` : `🌿 ${Math.round(Math.max(0, END - o.dist) / 10)} m to go`) + ` · 💎 ${o.gems}`;
    li.append(dot, who, what);
    list.append(li);
  });
  const mine = res.find(([id]) => id === myId)?.[1];
  const won = sorted[0]?.[0] === myId && sorted[0][1].done;
  $('res-title').textContent =
    mode === 'solo' ? (mine?.done ? 'You found the temple! 🛕' : 'Out of time! ⏰') : won ? 'You won! 🏆' : mine?.done ? 'You found the temple! 🛕' : 'Race over';
  msg(mode === 'guest' ? 'Waiting for the host to start the next race…' : '', 'res-msg');
  // finishing opens the next level, and the button goes straight there
  const more = mine?.done ? campaign.win(playing) : false;
  $('again').textContent = more ? '🌴 Next level' : '🌴 Play again';
  $('again').hidden = mode === 'guest';
  $('to-lobby').hidden = mode !== 'host';
  showScreen('results');
  showBest();
}

$('again').onclick = () => {
  unlockAudio();
  if (mode === 'solo') $('solo').click();
  else if (mode === 'host') startHostRace();
};
$('to-lobby').onclick = () => showLobby();
$('menu').onclick = () => {
  leaveRoom();
  showScreen('title');
};
$('quit').onclick = () => {
  if (mode === 'solo') {
    endRaceView();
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

function showLobby(raceOn = racing) {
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
  if (isHost) msg(roster.length < 2 ? 'Waiting for friends. You can start alone too.' : `${roster.length} explorers ready.`, 'lobby-msg');
  else msg(raceOn ? 'A race is on. You’ll be in the next one!' : 'Waiting for the host to start…', 'lobby-msg');
}

$('start').onclick = () => {
  unlockAudio();
  startHostRace();
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Jungle Explorer', text: 'Race me through the jungle to the hidden temple!', url });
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
  endRaceView();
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

// ---- controls, sound ----

bindTouch($('left'), $('right'), $('jump'));
const muteBtn = $('mute');
const paintMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
paintMute();
muteBtn.onclick = () => {
  setMuted(!isMuted());
  paintMute();
};
// stop pinch-zoom on iPhones mid-race
document.addEventListener('gesturestart', e => e.preventDefault());

function ordinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd'],
    v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// ?join=CODE links (from the QR code) join right away
const joinCode = new URLSearchParams(location.search).get('join');
if (joinCode) {
  $<HTMLInputElement>('code').value = cleanCode(joinCode);
  // someone new picks a name first; someone who's played before goes straight in
  if (localStorage.getItem('jungle-explorer-name')) void join(joinCode);
  else {
    msg('Type your name, pick a color, then tap Join.');
    nameInput.focus();
  }
}

realize();
