import { realize } from '../../../shared/icons';
import { Campaign } from '../../../shared/levels';
import './style.css';
import QRCode from 'qrcode';
import { Race, bindTouch, type Outcome, type Racer, type Snap } from './game';
import { FINISH, TIME_LIMIT, LEVELS, setLevel } from './level';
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
nameInput.value = localStorage.getItem('ninja-rooftops-name') || '';
nameInput.addEventListener('input', () => localStorage.setItem('ninja-rooftops-name', nameInput.value.trim()));
let myColor = localStorage.getItem('ninja-rooftops-color') || COLORS[Math.floor(Math.random() * COLORS.length)];
const colorsEl = $('colors');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.background = c;
  b.setAttribute('aria-label', 'Pick this color');
  b.onclick = () => {
    myColor = c;
    localStorage.setItem('ninja-rooftops-color', c);
    paintSwatches();
  };
  colorsEl.append(b);
}
function paintSwatches() {
  colorsEl.querySelectorAll<HTMLElement>('.swatch').forEach((b, i) => b.classList.toggle('on', COLORS[i] === myColor));
}
paintSwatches();
const myName = () => nameInput.value.trim().slice(0, 12) || 'Ninja';

const campaign = new Campaign('ninja-rooftops', LEVELS, $('solo'));
/** The level now being played (or last played). */
let playing = 0;

function showBest() {
  const t = Number(localStorage.getItem(campaign.key('ninja-rooftops-best-time')) || 0);
  const d = Number(localStorage.getItem(campaign.key('ninja-rooftops-best-dist')) || 0);
  $('best').textContent = t ? `Your best solo run: ${t.toFixed(1)} s` : d ? `Your furthest solo run: ${Math.round(d / 10)} m` : '';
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
  | { t: 'star'; from?: number; x: number; y: number; dir: number }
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
      roster.push({ id, name: String(m.name || 'Ninja').slice(0, 12), color });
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
  } else if (m.t === 'star' && racing && racers.includes(id)) {
    const star: Msg = { t: 'star', from: id, x: m.x, y: m.y, dir: m.dir };
    race?.addStar(id, m.x, m.y, m.dir);
    for (const [gid, l] of guests) if (gid !== id) l.send(star);
  } else if (m.t === 'done' && racing && racers.includes(id) && !outcomes.has(id)) {
    outcomes.set(id, m.o);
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

function checkOver() {
  if (mode !== 'host' || !racing) return;
  if (!racers.every(id => outcomes.has(id))) return;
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
    case 'star':
      if (m.from !== undefined && m.from !== myId) race?.addStar(m.from, m.x, m.y, m.dir);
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
  const me = roster.find(r => r.id === myId) ?? { id: myId, name: myName(), color: myColor };
  const others = roster.filter(r => ids.includes(r.id) && r.id !== myId);
  race = new Race({ canvas, seed, me, others, stars: mode !== 'solo', onOutcome: o => onMyOutcome(o), onThrow: throwStar });
  race.start();
  race.show(campaign.title(playing), 3);
  // for automated playtests: ?test puts the race on window
  if (new URLSearchParams(location.search).has('test')) (window as unknown as { race: Race }).race = race;
  showScreen(null);
  $('hud').hidden = false;
  $('controls').hidden = false;
  $('place-box').hidden = mode === 'solo';
  $('star').hidden = mode === 'solo';
  clearInterval(sendTimer);
  sendTimer = window.setInterval(tick, 66);
}

function throwStar(x: number, y: number, dir: number) {
  if (mode === 'guest') hostLink?.send({ t: 'star', x, y, dir } satisfies Msg);
  else if (mode === 'host') sendAll({ t: 'star', from: 0, x, y, dir });
}

function onMyOutcome(o: Outcome) {
  if (mode === 'solo') {
    if (o.finished) {
      const prev = Number(localStorage.getItem(campaign.key('ninja-rooftops-best-time', playing)) || 0);
      if (!prev || o.time < prev) localStorage.setItem(campaign.key('ninja-rooftops-best-time', playing), String(o.time));
    } else {
      const prev = Number(localStorage.getItem(campaign.key('ninja-rooftops-best-dist', playing)) || 0);
      if (o.best > prev) localStorage.setItem(campaign.key('ninja-rooftops-best-dist', playing), String(o.best));
    }
    setTimeout(() => finish([[0, o]]), o.finished ? 2200 : 1400);
  } else if (mode === 'host') {
    outcomes.set(0, o);
    // let the win or the splash play out before the results come up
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
  const x = race.status === 2 ? FINISH : race.status === 0 ? race.x : race.best;
  $('h').textContent = String(Math.max(0, Math.round((FINISH - x) / 10)));
  const left = Math.max(0, TIME_LIMIT - Math.max(0, race.t));
  $('clock').textContent = left.toFixed(0);
  $('clock').parentElement!.classList.toggle('hot', race.status === 0 && left < 15);
  $('star').classList.toggle('cool', race.starCool > 0);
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
  const sorted = res.slice().sort(([, a], [, b]) => (a.finished !== b.finished ? (a.finished ? -1 : 1) : a.finished ? a.time - b.time : b.best - a.best));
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
    what.textContent = o.finished ? `🔔 ${o.time.toFixed(1)} s` : `🏃 ${Math.round(o.best / 10)} m`;
    li.append(dot, who, what);
    list.append(li);
  });
  const mine = res.find(([id]) => id === myId)?.[1];
  const won = sorted[0]?.[0] === myId && sorted[0][1].finished;
  $('res-title').textContent =
    mode === 'solo' ? (mine?.finished ? 'You made it! 🔔' : LEVELS[playing].shadow && mine && mine.time < TIME_LIMIT ? 'The Shadow won this time!' : 'Out of time! ⏰') : won ? 'You won! 🏆' : mine?.finished ? 'You made it! 🔔' : 'Race over';
  msg(mode === 'guest' ? 'Waiting for the host to start the next race…' : mine?.finished && mine.kos === 0 ? 'No knockouts. True ninja! 🥷' : '', 'res-msg');
  // finishing opens the next level, and the button goes straight there
  const more = mine?.finished ? campaign.win(playing) : false;
  $('again').textContent = more ? '🥷 Next level' : '🥷 Race again';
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
  if (isHost) msg(roster.length < 2 ? 'Waiting for friends. You can start alone too.' : `${roster.length} ninjas ready.`, 'lobby-msg');
  else msg(raceOn ? 'A race is on. You’ll be in the next one!' : 'Waiting for the host to start…', 'lobby-msg');
}

$('start').onclick = () => {
  unlockAudio();
  startHostRace();
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Ninja Rooftops', text: 'Race me across the rooftops!', url });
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

bindTouch($('left'), $('right'), $('jump'), $('star'));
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
  if (localStorage.getItem('ninja-rooftops-name')) void join(joinCode);
  else {
    msg('Type your name, pick a color, then tap Join.');
    nameInput.focus();
  }
}

realize();
