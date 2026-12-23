import { realize } from '../../../shared/icons';
import { Campaign } from '../../../shared/levels';
import './style.css';
import QRCode from 'qrcode';
import { Round, type Outcome, type Player, type Snap } from './game';
import { COURSES, HOLES, OVER_PAR_OK, TOTAL_PAR, setCourse } from './course';
import { MAX_PLAYERS, cleanCode, joinRoom, openRoom, type Host, type Link } from './net';
import { isMuted, setMuted, unlockAudio } from './audio';

// Screens and the room: solo, hosting (your device runs the room), or joining a friend's room.
// Everyone plays the same 9 holes at their own pace on their own device.

const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#7ae15a', '#c77dff', '#ff9f1c', '#ff6fb5', '#2ee6c5'];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const screens = { title: $('title'), lobby: $('lobby'), results: $('results') };
function showScreen(which: keyof typeof screens | null) {
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== which;
}

// ---- you ----

const nameInput = $<HTMLInputElement>('name');
nameInput.value = localStorage.getItem('mini-golf-name') || '';
nameInput.addEventListener('input', () => localStorage.setItem('mini-golf-name', nameInput.value.trim()));
let myColor = localStorage.getItem('mini-golf-color') || COLORS[Math.floor(Math.random() * COLORS.length)];
const colorsEl = $('colors');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.background = c;
  b.setAttribute('aria-label', 'Pick this color');
  b.onclick = () => {
    myColor = c;
    localStorage.setItem('mini-golf-color', c);
    paintSwatches();
  };
  colorsEl.append(b);
}
function paintSwatches() {
  colorsEl.querySelectorAll<HTMLElement>('.swatch').forEach((b, i) => b.classList.toggle('on', COLORS[i] === myColor));
}
paintSwatches();
const myName = () => nameInput.value.trim().slice(0, 12) || 'Golfer';

function showBest() {
  const b = Number(localStorage.getItem('mini-golf-best') || 0);
  $('best').textContent = b ? `Your best round on the first course: ${b} strokes` : '';
}
showBest();

// ---- the room ----

type Mode = 'solo' | 'host' | 'guest';
let mode: Mode = 'solo';
let race: Round | null = null;
let roster: Player[] = [];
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
  | { t: 'lobby'; roster: Player[]; racing: boolean }
  | { t: 'start'; racers: number[]; level: number }
  | { t: 'me'; s: Snap }
  | { t: 'snap'; p: [number, ...Snap][] }
  | { t: 'done'; o: Outcome }
  | { t: 'over'; res: [number, Outcome][] };

const campaign = new Campaign('mini-golf', COURSES, $('solo'));
/** The level being played (or last played). */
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
  beginRace([0], campaign.pick);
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
    msg('The golf room closed.');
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
      roster.push({ id, name: String(m.name || 'Golfer').slice(0, 12), color });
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
    checkOver();
  }
}

function startHostRace() {
  if (mode !== 'host') return;
  const ids = roster.map(r => r.id);
  sendAll({ t: 'start', racers: ids, level: campaign.pick });
  beginRace(ids, campaign.pick);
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
      msg(`That room is full (${MAX_PLAYERS} players).`);
      break;
    case 'lobby':
      roster = m.roster;
      if (!racing && screens.results.hidden) showLobby(m.racing);
      else if (!screens.lobby.hidden) showLobby(m.racing);
      break;
    case 'start':
      if (m.racers.includes(myId)) beginRace(m.racers, m.level);
      break;
    case 'snap':
      for (const [id, ...s] of m.p) if (id !== myId) race?.setOther(id, ...s);
      break;
    case 'over':
      if (racing) finish(m.res);
      break;
  }
}

// ---- the race ----

function beginRace(ids: number[], lv: number) {
  level = setCourse(lv);
  race?.stop();
  racing = true;
  racers = ids.slice();
  outcomes.clear();
  latest.clear();
  const me = roster.find(r => r.id === myId) ?? { id: myId, name: myName(), color: myColor };
  const others = roster.filter(r => ids.includes(r.id) && r.id !== myId);
  race = new Round({ canvas, me, others, onOutcome: o => onMyOutcome(o) });
  race.start();
  // for automated playtests: ?test puts the race on window
  if (new URLSearchParams(location.search).has('test')) (window as unknown as { round: Round }).round = race;
  showScreen(null);
  $('hud').hidden = false;
  $('board').hidden = mode === 'solo';
  clearInterval(sendTimer);
  sendTimer = window.setInterval(tick, 66);
}

function onMyOutcome(o: Outcome) {
  const total = sum(o.cards);
  const key = campaign.key('mini-golf-best', level);
  const prev = Number(localStorage.getItem(key) || 0);
  if (!prev || total < prev) localStorage.setItem(key, String(total));
  if (mode === 'solo') setTimeout(() => finish([[0, o]]), 600);
  else {
    if (mode === 'host') {
      outcomes.set(0, o);
      setTimeout(checkOver, 600);
    } else hostLink?.send({ t: 'done', o } satisfies Msg);
    // friends still playing: wait on the results screen, which fills in as they finish
    setTimeout(() => {
      if (racing) showWaiting();
    }, 700);
  }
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
  const h = HOLES[race.holeIdx];
  $('hole').textContent = String(race.holeIdx + 1);
  $('par').textContent = String(h.par);
  $('shots').textContent = String(race.strokes);
  const d = race.toPar;
  $('topar').textContent = d === 0 ? 'E' : d > 0 ? `+${d}` : String(d);
  $('topar-box').className = 'stat ' + (d < 0 ? 'under' : d > 0 ? 'over' : '');
  if (mode !== 'solo') paintBoard();
  if (!screens.results.hidden && racing) showWaiting();
}

/** Everyone's total so far, with the hole they're on. */
function paintBoard() {
  if (!race) return;
  const rows = race.board().sort((a, b) => b.hole - a.hole || a.total - b.total);
  const ul = $('board');
  ul.innerHTML = '';
  for (const r of rows) {
    const li = document.createElement('li');
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = r.color;
    const n = document.createElement('span');
    n.textContent = r.name;
    const b = document.createElement('b');
    b.textContent = r.done ? `✓ ${r.total}` : `H${r.hole + 1} · ${r.total}`;
    li.append(dot, n, b);
    ul.append(li);
  }
}

/** You're done, friends aren't: show how everyone's doing. */
function showWaiting() {
  if (!race) return;
  const rows = race.board().sort((a, b) => Number(b.done) - Number(a.done) || b.hole - a.hole || a.total - b.total);
  $('res-title').textContent = 'You finished! ⛳';
  const list = $('res-list');
  list.innerHTML = '';
  for (const r of rows) {
    const li = document.createElement('li');
    if (r.id === myId) li.className = 'me';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = r.color;
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = r.id === myId ? `${r.name} (you)` : r.name;
    const what = document.createElement('span');
    what.className = 'what';
    what.textContent = r.done ? `${r.total} ✓` : `hole ${r.hole + 1}…`;
    li.append(dot, who, what);
    list.append(li);
  }
  $('card').innerHTML = '';
  msg('Waiting for friends to finish…', 'res-msg');
  $('again').hidden = true;
  $('to-lobby').hidden = true;
  $('hud').hidden = true;
  $('board').hidden = true;
  showScreen('results');
}

function endRaceView() {
  race?.stop();
  race = null;
  racing = false;
  clearInterval(sendTimer);
  $('hud').hidden = true;
  $('board').hidden = true;
}

function finish(res: [number, Outcome][]) {
  const mineCards = res.find(([id]) => id === myId)?.[1].cards;
  endRaceView();
  const name = (id: number) => roster.find(r => r.id === id)?.name ?? 'Someone';
  const color = (id: number) => roster.find(r => r.id === id)?.color ?? '#888';
  const sorted = res.slice().sort(([, a], [, b]) => sum(a.cards) - sum(b.cards));
  const list = $('res-list');
  list.innerHTML = '';
  let place = 0;
  sorted.forEach(([id, o], i) => {
    // ties share a place
    if (i === 0 || sum(o.cards) !== sum(sorted[i - 1][1].cards)) place = i;
    const li = document.createElement('li');
    if (id === myId) li.className = 'me';
    const medal = mode === 'solo' ? '' : (['🥇', '🥈', '🥉'][place] ?? `${place + 1}.`);
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = color(id);
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = `${medal} ${id === myId ? `${name(id)} (you)` : name(id)}`;
    const what = document.createElement('span');
    what.className = 'what';
    what.textContent = `${sum(o.cards)} (${parText(sum(o.cards) - TOTAL_PAR)})`;
    li.append(dot, who, what);
    list.append(li);
  });
  // your scorecard, hole by hole
  const card = $('card');
  card.innerHTML = '';
  if (mineCards) {
    const row = (label: string, cells: (string | number)[], good?: boolean[]) => {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.textContent = label;
      tr.append(th);
      cells.forEach((c, i) => {
        const td = document.createElement('td');
        td.textContent = String(c);
        if (good?.[i]) td.className = 'good';
        tr.append(td);
      });
      card.append(tr);
    };
    row('Hole', [...HOLES.map((_, i) => i + 1), 'Tot']);
    row('Par', [...HOLES.map(h => h.par), TOTAL_PAR]);
    row('You', [...mineCards, sum(mineCards)], mineCards.map((c, i) => c < HOLES[i].par));
  }
  const through = mineCards !== undefined && sum(mineCards) <= TOTAL_PAR + OVER_PAR_OK;
  const best = sorted[0] ? sum(sorted[0][1].cards) : 0;
  const won = mineCards !== undefined && sum(mineCards) === best;
  $('res-title').textContent =
    mode === 'solo'
      ? mineCards && sum(mineCards) <= TOTAL_PAR
        ? 'Great round! 🏆'
        : through
          ? 'Course done! ⛳'
          : `So close! You need ${TOTAL_PAR + OVER_PAR_OK} or fewer ⛳`
      : won
        ? 'You won! 🏆'
        : 'Round over! ⛳';
  const more = through && campaign.win(level);
  $('again').textContent = more ? '⛳ Next course' : through ? '⛳ Play again' : '⛳ Try again';
  msg(mode === 'guest' ? 'Waiting for the host to start the next round…' : more ? `Next: ${COURSES[level + 1].name}. ${COURSES[level + 1].note}` : '', 'res-msg');
  $('again').hidden = mode === 'guest';
  $('to-lobby').hidden = mode !== 'host';
  showScreen('results');
  showBest();
}

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const parText = (d: number) => (d === 0 ? 'even' : d > 0 ? `+${d}` : String(d));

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
  if (isHost) msg(roster.length < 2 ? 'Waiting for friends. You can start alone too.' : `${roster.length} golfers ready.`, 'lobby-msg');
  else msg(raceOn ? 'A round is on. You’ll be in the next one!' : 'Waiting for the host to start…', 'lobby-msg');
}

$('start').onclick = () => {
  unlockAudio();
  startHostRace();
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Mini Golf Madness', text: 'Play mini golf with me!', url });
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

// ---- sound ----

const muteBtn = $('mute');
const paintMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
paintMute();
muteBtn.onclick = () => {
  setMuted(!isMuted());
  paintMute();
};
// stop pinch-zoom on iPhones mid-round
document.addEventListener('gesturestart', e => e.preventDefault());

// ?join=CODE links (from the QR code) join right away
const joinCode = new URLSearchParams(location.search).get('join');
if (joinCode) {
  $<HTMLInputElement>('code').value = cleanCode(joinCode);
  // someone new picks a name first; someone who's played before goes straight in
  if (localStorage.getItem('mini-golf-name')) void join(joinCode);
  else {
    msg('Type your name, pick a color, then tap Join.');
    nameInput.focus();
  }
}

realize();
