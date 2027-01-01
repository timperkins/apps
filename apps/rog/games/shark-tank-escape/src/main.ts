import { realize } from '../../../shared/icons';
import { Campaign } from '../../../shared/levels';
import './style.css';
import QRCode from 'qrcode';
import { Game, bindTouch, type Diver } from './game';
import { Sim, type Frame, type PlayerView, type SharkView, type Treasure } from './sim';
import { ROUND, makeReef, DIVE, DIVES, setDive } from './world';
import { MAX_PLAYERS, cleanCode, joinRoom, openRoom, type Host, type Link } from './net';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';

// Screens and the room: solo, hosting (your device runs the reef), or joining a friend's room.

const COLORS = ['#ff5a5f', '#ffd23f', '#7ae15a', '#c77dff', '#ff9f1c', '#ff6fb5', '#2ee6c5', '#ffffff'];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const screens = { title: $('title'), lobby: $('lobby'), results: $('results') };
function showScreen(which: keyof typeof screens | null) {
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== which;
}

// ---- you ----

const nameInput = $<HTMLInputElement>('name');
nameInput.value = localStorage.getItem('shark-tank-escape-name') || '';
nameInput.addEventListener('input', () => localStorage.setItem('shark-tank-escape-name', nameInput.value.trim()));
let myColor = localStorage.getItem('shark-tank-escape-color') || COLORS[Math.floor(Math.random() * COLORS.length)];
const colorsEl = $('colors');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.background = c;
  b.setAttribute('aria-label', 'Pick this color');
  b.onclick = () => {
    myColor = c;
    localStorage.setItem('shark-tank-escape-color', c);
    paintSwatches();
  };
  colorsEl.append(b);
}
function paintSwatches() {
  colorsEl.querySelectorAll<HTMLElement>('.swatch').forEach((b, i) => b.classList.toggle('on', COLORS[i] === myColor));
}
paintSwatches();
const myName = () => nameInput.value.trim().slice(0, 12) || 'Diver';

function showBest() {
  const b = Number(localStorage.getItem('shark-tank-escape-best') || 0);
  $('best').textContent = b ? `Your best solo haul: 💰 ${b}` : '';
}
showBest();

// ---- the room ----

type Mode = 'solo' | 'host' | 'guest';
let mode: Mode = 'solo';
let game: Game | null = null;
let sim: Sim | null = null;
let roster: Diver[] = [];
let myId = 0;
let playing = false;
let sendTimer = 0;

// host side
let room: Host | null = null;
const guests = new Map<number, Link>();
let nextId = 1;
let trVer = -1;

// guest side
let hostLink: Link | null = null;
let news: Frame | null = null;
let newsAt = 0;

type P = [number, number, number, number, number, number, number, number];
type S = [number, number, number, number, number];
type T = [number, number, number, number];

type Msg =
  | { t: 'hello'; name: string; color: string }
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'lobby'; roster: Diver[]; playing: boolean }
  | { t: 'start'; seed: number; ids: number[]; level: number }
  | { t: 'me'; s: [number, number, number] }
  | { t: 'snap'; time: number; p: P[]; s: S[]; tr?: T[] }
  | { t: 'over'; res: [number, number][] };

const campaign = new Campaign('shark-tank-escape', DIVES, $('solo'));
/** The level being played (or last played). */
let level = 0;

function msg(text: string, where: 'title-msg' | 'lobby-msg' | 'res-msg' = 'title-msg') {
  $(where).textContent = text;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

// ---- starting ----

$('solo').onclick = () => {
  unlockAudio();
  leaveRoom();
  mode = 'solo';
  myId = 0;
  roster = [{ id: 0, name: myName(), color: myColor }];
  begin(Math.floor(Math.random() * 2 ** 31), [0], campaign.pick);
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
    endView();
    mode = 'solo';
    showScreen('title');
    msg('The dive room closed.');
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
      roster.push({ id, name: String(m.name || 'Diver').slice(0, 12), color });
      guests.set(id, link);
      link.send({ t: 'welcome', id } satisfies Msg);
      sendLobby();
    } else if (id >= 0 && m.t === 'me' && playing && sim) {
      const [x, y, a] = m.s;
      sim.setPos(id, Number(x) || 0, Number(y) || 0, Number(a) || 0);
    }
  });
  link.onClose(() => {
    if (id < 0) return;
    guests.delete(id);
    roster = roster.filter(r => r.id !== id);
    sim?.drop(id);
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

function startHostGame() {
  if (mode !== 'host') return;
  const seed = Math.floor(Math.random() * 2 ** 31);
  const ids = roster.map(r => r.id);
  sendAll({ t: 'start', seed, ids, level: campaign.pick });
  begin(seed, ids, campaign.pick);
  sendLobby();
}

// ---- guest: what the host says ----

function fromHost(m: Msg) {
  switch (m.t) {
    case 'welcome':
      myId = m.id;
      break;
    case 'full':
      msg(`That room is full (${MAX_PLAYERS} divers).`);
      break;
    case 'lobby':
      roster = m.roster;
      game?.setDivers(new Map(roster.map(r => [r.id, r])));
      if (!playing && screens.results.hidden) showLobby(m.playing);
      else if (!screens.lobby.hidden) showLobby(m.playing);
      break;
    case 'start':
      if (m.ids.includes(myId)) begin(m.seed, m.ids, m.level);
      break;
    case 'snap':
      if (!playing) break;
      news = {
        t: m.time,
        players: m.p.map(([id, x, y, a, bag, banked, inv, bites]) => ({ id, x, y, a, bag, banked, inv, bites })),
        sharks: m.s.map(([x, y, a, mode, big]) => ({ x, y, a, mode, big: !!big })),
        treasures: m.tr ? m.tr.map(([id, x, y, k]) => ({ id, x, y, k })) : (news?.treasures ?? []),
      };
      newsAt = performance.now();
      break;
    case 'over':
      if (playing) finish(m.res);
      break;
  }
}

// ---- the game ----

function begin(seed: number, ids: number[], lv: number) {
  endView();
  level = setDive(lv);
  $('hint').textContent = `${campaign.title(level)}. ${DIVE.note}`;
  playing = true;
  const reef = makeReef(seed);
  const me = roster.find(r => r.id === myId) ?? { id: myId, name: myName(), color: myColor };
  const divers = new Map(roster.map(r => [r.id, r]));
  let world: (dt: number, g: Game) => Frame;
  if (mode === 'guest') {
    sim = null;
    news = {
      t: -3,
      players: ids.map(id => ({ id, x: 900, y: 70, a: Math.PI / 2, bag: 0, banked: 0, inv: 0, bites: 0 })),
      sharks: [],
      treasures: [],
    };
    newsAt = performance.now();
    world = () => {
      const f = news!;
      // the clock keeps running between snapshots
      return { ...f, t: f.t + (performance.now() - newsAt) / 1000 };
    };
  } else {
    sim = new Sim(reef, seed, ids);
    trVer = -1;
    const s = sim;
    world = (dt, g) => {
      s.setPos(myId, g.x, g.y, g.a);
      s.step(dt);
      return s.frame();
    };
  }
  game = new Game({
    canvas,
    reef,
    me,
    divers,
    world,
    onEnd: () => {
      if (mode !== 'guest' && sim) {
        const res = sim.results();
        if (mode === 'host') {
          sendAll({ t: 'over', res });
          sendLobby();
        }
        setTimeout(() => finish(res), 900);
      }
    },
  });
  game.start();
  // for automated playtests: ?test puts the game on window
  if (new URLSearchParams(location.search).has('test')) Object.assign(window, { game, sim });
  showScreen(null);
  $('hud').hidden = false;
  $('controls').hidden = false;
  $('hint').hidden = false;
  $('place-box').hidden = mode === 'solo';
  clearInterval(sendTimer);
  sendTimer = window.setInterval(tick, 66);
}

let lastTr: Treasure[] | null = null;
/** Every 66 ms: send news, and update the numbers on screen. */
function tick() {
  if (!game) return;
  if (mode === 'guest') hostLink?.send({ t: 'me', s: [r1(game.x), r1(game.y), r2(game.a)] } satisfies Msg);
  else if (mode === 'host' && sim) {
    const f = sim.frame();
    const p: P[] = f.players.map((q: PlayerView) => [q.id, r1(q.x), r1(q.y), r2(q.a), q.bag, q.banked, r1(q.inv), q.bites]);
    const s: S[] = f.sharks.map((q: SharkView) => [r1(q.x), r1(q.y), r2(q.a), q.mode, q.big ? 1 : 0]);
    const m: Msg = { t: 'snap', time: r2(f.t), p, s };
    // treasure only when it changes (and now and then, in case)
    trVer++;
    if (lastTr === null || lastTr.length !== f.treasures.length || lastTr.some((t, i) => t !== f.treasures[i]) || trVer % 15 === 0) {
      m.tr = f.treasures.map(q => [q.id, Math.round(q.x), Math.round(q.y), q.k]);
      lastTr = f.treasures.slice();
    }
    sendAll(m);
  }
  const f = game.frame;
  const left = Math.max(0, Math.min(ROUND, ROUND - Math.max(0, f.t)));
  $('clock').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  $('clock').parentElement!.classList.toggle('hot', left <= 10 && f.t > 0);
  const me = game.me;
  const team = f.players.reduce((n, p) => n + p.banked, 0);
  $('banked').textContent = `${mode === 'solo' ? team : (me?.banked ?? 0)}/${DIVE.goal}`;
  $('banked').parentElement!.classList.toggle('full', team >= DIVE.goal);
  $('bag').textContent = String(me?.bag ?? 0);
  $('bag-box').classList.toggle('full', (me?.bag ?? 0) >= 10);
  if (f.t > 5) $('hint').hidden = true;
  $('dash').classList.toggle('cooling', game.dashCd > 0);
  if (mode !== 'solo') $('place').textContent = ordinal(game.place());
}

function endView() {
  game?.stop();
  game = null;
  sim = null;
  lastTr = null;
  playing = false;
  clearInterval(sendTimer);
  $('hud').hidden = true;
  $('controls').hidden = true;
}

function finish(res: [number, number][]) {
  endView();
  const name = (id: number) => roster.find(r => r.id === id)?.name ?? 'Someone';
  const color = (id: number) => roster.find(r => r.id === id)?.color ?? '#888';
  const sorted = res.slice().sort((a, b) => b[1] - a[1]);
  const list = $('res-list');
  list.innerHTML = '';
  sorted.forEach(([id, banked]) => {
    // ties share a place
    const i = sorted.filter(([, b]) => b > banked).length;
    const li = document.createElement('li');
    if (id === myId) li.className = 'me';
    const medal = mode === 'solo' ? '' : (['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`);
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = color(id);
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = `${medal} ${id === myId ? `${name(id)} (you)` : name(id)}`;
    const what = document.createElement('span');
    what.className = 'what';
    what.textContent = `💰 ${banked}`;
    li.append(dot, who, what);
    list.append(li);
  });
  const mine = res.find(([id]) => id === myId)?.[1] ?? 0;
  const won = res.reduce((n, [, b]) => n + b, 0) >= DIVE.goal;
  const best = campaign.key('shark-tank-escape-best', level);
  let title = 'Time’s up!';
  if (mode === 'solo') {
    const prev = Number(localStorage.getItem(best) || 0);
    if (mine > prev) {
      localStorage.setItem(best, String(mine));
      title = prev ? 'New best haul! 🏆' : `You banked 💰 ${mine}!`;
    } else title = `You banked 💰 ${mine}`;
  } else if (sorted[0]?.[0] === myId && mine > 0 && (sorted[1]?.[1] ?? -1) < mine) title = 'You won! 🏆';
  if (won) title = `${title.replace(/!$/, '')}. ${level === DIVES.length - 1 ? 'You cleaned out the whole sea!' : 'Reef cleared!'} 🏆`;
  else if (mode === 'solo') title = `${title}, but you needed ${DIVE.goal}`;
  if (title.includes('🏆')) sfx.win();
  $('res-title').textContent = title;
  const more = won && campaign.win(level);
  $('again').textContent = more ? '🦈 Next dive' : won ? '🦈 Play again' : '🦈 Try again';
  msg(mode === 'guest' ? 'Waiting for the host to start the next dive…' : more ? `Next: ${DIVES[level + 1].name}. ${DIVES[level + 1].note}` : '', 'res-msg');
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
    endView();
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

function showLobby(on = playing) {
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
  if (isHost) msg(roster.length < 2 ? 'Waiting for friends. You can start alone too.' : `${roster.length} divers ready.`, 'lobby-msg');
  else msg(on ? 'A dive is on. You’ll be in the next one!' : 'Waiting for the host to start…', 'lobby-msg');
}

$('start').onclick = () => {
  unlockAudio();
  startHostGame();
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Shark Tank Escape', text: 'Dive with me! Grab the treasure, dodge the sharks.', url });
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
  endView();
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

bindTouch(canvas, $('dash'));
const muteBtn = $('mute');
const paintMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
paintMute();
muteBtn.onclick = () => {
  setMuted(!isMuted());
  paintMute();
};
// stop pinch-zoom on iPhones mid-game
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
  if (localStorage.getItem('shark-tank-escape-name')) void join(joinCode);
  else {
    msg('Type your name, pick a color, then tap Join.');
    nameInput.focus();
  }
}

realize();
