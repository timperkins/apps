import { realize } from '../../../shared/icons';
import { Campaign } from '../../../shared/levels';
import './style.css';
import QRCode from 'qrcode';
import { Game, input, type Player, type Result, type Snap, NIGHTS } from './game';
import { MAX_PLAYERS, cleanCode, joinRoom, openRoom, type Host, type Link } from './net';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';

// Screens and the room: solo (you against robots), hosting (your device referees), or joining a friend.

const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#7ae15a', '#c77dff', '#ff9f1c', '#ff6fb5', '#2ee6c5'];
const BOT_NAMES = ['Milo', 'Ruby', 'Pip', 'Nova', 'Theo', 'Zara', 'Ike', 'Luna'];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const screens = { title: $('title'), lobby: $('lobby'), results: $('results') };
function showScreen(which: keyof typeof screens | null) {
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== which;
}

// ---- you ----

const nameInput = $<HTMLInputElement>('name');
nameInput.value = localStorage.getItem('haunted-house-name') || '';
nameInput.addEventListener('input', () => localStorage.setItem('haunted-house-name', nameInput.value.trim()));
let myColor = localStorage.getItem('haunted-house-color') || COLORS[Math.floor(Math.random() * COLORS.length)];
const colorsEl = $('colors');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.background = c;
  b.setAttribute('aria-label', 'Pick this color');
  b.onclick = () => {
    myColor = c;
    localStorage.setItem('haunted-house-color', c);
    paintSwatches();
  };
  colorsEl.append(b);
}
function paintSwatches() {
  colorsEl.querySelectorAll<HTMLElement>('.swatch').forEach((b, i) => b.classList.toggle('on', COLORS[i] === myColor));
}
paintSwatches();
const myName = () => nameInput.value.trim().slice(0, 12) || 'Player';

function showBest() {
  const w = Number(localStorage.getItem('haunted-house-wins') || 0);
  $('best').textContent = w ? `Games won: ${w} 🏆` : '';
}
showBest();
const campaign = new Campaign('haunted-house', NIGHTS, $('solo-row'));
/** The night being played (or last played). */
let night = 0;
const GHOST_NAMES = ['Old Boo', 'Lady Wail', 'Rattles', 'Mister Moan'];

// ---- the room ----

interface Member {
  id: number;
  name: string;
  color: string;
}

type Mode = 'solo' | 'host' | 'guest';
let mode: Mode = 'solo';
let soloAs: 0 | 1 = 0;
let game: Game | null = null;
let roster: Member[] = [];
let myId = 0;
let playing = false;
let tickTimer = 0;
/** host: who the next ghost is (-1 random) */
let ghostPick = -1;
let lastGhosts: number[] = [];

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
  | { t: 'lobby'; roster: Member[]; playing: boolean; ghost: number }
  | { t: 'start'; seed: number; night: number; players: Player[] }
  | { t: 'me'; s: [number, number, number, number] }
  | { t: 'search'; spot: number }
  | { t: 'snap'; s: Snap }
  | { t: 'over'; res: Result };

function msg(text: string, where: 'title-msg' | 'lobby-msg' | 'res-msg' = 'title-msg') {
  $(where).textContent = text;
}

// ---- starting ----

function startSolo(as: 0 | 1) {
  unlockAudio();
  leaveRoom();
  mode = 'solo';
  soloAs = as;
  myId = 0;
  roster = [{ id: 0, name: myName(), color: myColor }];
  const players: Player[] = [{ id: 0, name: myName(), color: myColor, role: as }];
  if (as === 0) {
    addBotGhosts(players);
    addBotKids(players, 3);
  } else addBotKids(players, NIGHTS[campaign.pick].hiders);
  beginGame(Math.floor(Math.random() * 2 ** 31), campaign.pick, players);
}
$('solo-hide').onclick = () => startSolo(0);
$('solo-ghost').onclick = () => startSolo(1);

function addBotGhosts(players: Player[]) {
  for (let i = 0; i < NIGHTS[campaign.pick].ghosts; i++) players.push({ id: 90 + i, name: GHOST_NAMES[i], color: '#9b7bff', role: 1, bot: true });
}

function addBotKids(players: Player[], n: number) {
  const names = BOT_NAMES.filter(b => !players.some(p => p.name === b));
  for (let i = 0; i < n; i++) {
    const taken = new Set(players.map(p => p.color));
    const color = COLORS.find(c => !taken.has(c)) ?? COLORS[i % COLORS.length];
    players.push({ id: 101 + i, name: names[i % names.length], color, role: 0, bot: true });
  }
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
  ghostPick = -1;
  lastGhosts = [];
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
    msg('The room closed.');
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
      roster.push({ id, name: String(m.name || 'Player').slice(0, 12), color });
      guests.set(id, link);
      link.send({ t: 'welcome', id } satisfies Msg);
      sendLobby();
    } else if (id >= 0) fromGuest(id, m);
  });
  link.onClose(() => {
    if (id < 0) return;
    guests.delete(id);
    roster = roster.filter(r => r.id !== id);
    if (ghostPick === id) ghostPick = -1;
    game?.drop(id);
    sendLobby();
  });
}

function sendAll(m: Msg) {
  for (const l of guests.values()) l.send(m);
}

function sendLobby() {
  sendAll({ t: 'lobby', roster, playing, ghost: ghostPick });
  if (!screens.lobby.hidden) showLobby();
}

function fromGuest(id: number, m: Msg) {
  if (!playing || !game) return;
  if (m.t === 'me') game.setRemote(id, ...m.s);
  else if (m.t === 'search') game.resolveSearch(id, m.spot);
}

function startHostGame() {
  if (mode !== 'host') return;
  const humans = roster.slice();
  const nGhosts = humans.length >= 6 ? 2 : 1;
  const ghosts = new Set<number>();
  if (ghostPick >= 0 && humans.some(h => h.id === ghostPick)) ghosts.add(ghostPick);
  // a random ghost, preferring someone who wasn't the ghost last time
  const pool = humans.filter(h => !lastGhosts.includes(h.id) && !ghosts.has(h.id));
  const from = pool.length ? pool : humans.filter(h => !ghosts.has(h.id));
  while (ghosts.size < nGhosts && from.length) ghosts.add(from.splice(Math.floor(Math.random() * from.length), 1)[0].id);
  lastGhosts = [...ghosts];
  const players: Player[] = humans.map(h => ({ ...h, role: ghosts.has(h.id) ? 1 : 0 }));
  if (humans.length === 1) {
    // on your own in a room: same as solo hiding
    players[0].role = 0;
    addBotGhosts(players);
  }
  // robots join so there are always a few hiders
  const kids = players.filter(p => p.role === 0).length;
  if (kids < 3) addBotKids(players, 3 - kids);
  const seed = Math.floor(Math.random() * 2 ** 31);
  sendAll({ t: 'start', seed, night: campaign.pick, players });
  beginGame(seed, campaign.pick, players);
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
      ghostPick = m.ghost;
      if (!playing && screens.results.hidden) showLobby(m.playing);
      else if (!screens.lobby.hidden) showLobby(m.playing);
      break;
    case 'start':
      if (m.players.some(p => p.id === myId)) beginGame(m.seed, m.night, m.players);
      break;
    case 'snap':
      game?.applySnap(m.s);
      break;
    case 'over':
      if (playing) finish(m.res);
      break;
  }
}

// ---- the game ----

let bannerTimer = 0;
function banner(text: string, kind: 'boo' | 'good' | 'info' = 'info') {
  const b = $('banner');
  b.textContent = text;
  b.className = kind;
  b.hidden = false;
  // restart the pop animation
  b.style.animation = 'none';
  void b.offsetWidth;
  b.style.animation = '';
  clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => (b.hidden = true), kind === 'boo' ? 3200 : 2400);
}

function beginGame(seed: number, level: number, players: Player[]) {
  game?.stop();
  night = Math.max(0, Math.min(NIGHTS.length - 1, Math.floor(Number(level) || 0)));
  playing = true;
  const referee = mode !== 'guest';
  game = new Game({
    canvas,
    seed,
    players,
    night: NIGHTS[night],
    myId,
    referee,
    onOver: res => onOver(res),
    onSearch: spot => hostLink?.send({ t: 'search', spot } satisfies Msg),
    onBanner: banner,
  });
  game.start();
  // for automated playtests: ?test puts the game on window
  if (new URLSearchParams(location.search).has('test')) (window as unknown as { game: Game }).game = game;
  showScreen(null);
  $('hud').hidden = false;
  $('controls').hidden = false;
  $('room-name').hidden = false;
  clearInterval(tickTimer);
  tickTimer = window.setInterval(tick, 66);
  tick();
}

function onOver(res: Result) {
  if (mode === 'host') sendAll({ t: 'over', res });
  // let the last catch sink in
  setTimeout(() => finish(res), res.kidsWin ? 600 : 1500);
}

/** Every 66 ms: tell the others where things are, and update the numbers on screen. */
function tick() {
  if (!game) return;
  if (mode === 'guest') hostLink?.send({ t: 'me', s: game.mine() } satisfies Msg);
  else if (mode === 'host') sendAll({ t: 'snap', s: game.snapshot() });
  else game.snapshot(); // solo: just clears the event list
  const me = game.me;
  const ghost = me?.role === 1;
  const secs = Math.max(0, Math.ceil(game.left));
  $('clock-icon').textContent = game.phase === 0 ? '🙈' : '⏳';
  $('clock').textContent = game.phase === 0 ? String(secs) : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  $('clock-box').classList.toggle('hot', game.phase === 1 && secs <= 10);
  const role = $('role');
  role.textContent = ghost ? '👻 Ghost' : '🧒 Hider';
  role.className = 'stat ' + (ghost ? 'ghost' : 'kid');
  $('kids').textContent = String(game.kidsLeft());
  $('score-icon').textContent = ghost ? '👻' : '🍬';
  const goal = NIGHTS[night].candy;
  $('score').textContent = ghost ? String(me?.catches ?? 0) : goal ? `${game.candyFound()}/${goal}` : String(me?.candy ?? 0);
  $('room-name').textContent = game.roomName();
  const a = game.action();
  const act = $('act');
  act.className = a.kind || 'off';
  act.innerHTML =
    a.kind === 'hide' ? '🙈<br>HIDE' : a.kind === 'out' ? `🏃<br>OUT ${Math.ceil(a.air)}` : a.kind === 'search' ? '🔍<br>SEARCH' : ghost ? '🔍' : '🙈';
}

function endGameView() {
  game?.stop();
  game = null;
  playing = false;
  clearInterval(tickTimer);
  $('hud').hidden = true;
  $('controls').hidden = true;
  $('room-name').hidden = true;
  $('banner').hidden = true;
}

function finish(res: Result) {
  if (!playing) return;
  endGameView();
  const list = $('res-list');
  list.innerHTML = '';
  res.rows.forEach((r, i) => {
    const li = document.createElement('li');
    if (r.id === myId) li.className = 'me';
    const medal = ['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`;
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = r.color;
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = `${medal} ${r.name}${r.id === myId ? ' (you)' : ''}`;
    const what = document.createElement('span');
    what.className = 'what';
    what.textContent = r.ghost
      ? `👻 caught ${r.catches}`
      : r.caught
        ? `💀 caught · 🍬${r.candy}${r.catches ? ` · 👻${r.catches}` : ''}`
        : `🧒 safe · 🍬${r.candy}`;
    li.append(dot, who, what);
    list.append(li);
  });
  const mine = res.rows.find(r => r.id === myId);
  const onGhostTeam = !!mine && (mine.ghost || mine.caught);
  const won = !!mine && (res.kidsWin ? !onGhostTeam : onGhostTeam);
  $('res-title').textContent = res.kidsWin ? 'The hiders win! 🧒🎉' : 'The ghosts win! 👻';
  if (won) {
    sfx.win();
    localStorage.setItem('haunted-house-wins', String(Number(localStorage.getItem('haunted-house-wins') || 0) + 1));
  } else sfx.lose();
  msg(
    mode === 'guest' ? 'Waiting for the host to start the next game…' : won ? 'You won! Points: 🍬 1 each, 5 per catch, 10 for staying safe.' : 'Points: 🍬 1 each, 5 per catch, 10 for staying safe.',
    'res-msg',
  );
  const more = won && campaign.win(night);
  $('again').textContent = more ? '🏚️ Next night' : '🏚️ Play again';
  if (!res.kidsWin && res.rows.some(r => !r.ghost && !r.caught)) $('res-title').textContent = 'Not enough candy! The ghosts win! 👻';
  $('again').hidden = mode === 'guest';
  $('to-lobby').hidden = mode !== 'host';
  showScreen('results');
  showBest();
}

$('again').onclick = () => {
  unlockAudio();
  if (mode === 'solo') startSolo(soloAs);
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
  $('pick-help').hidden = !isHost;
  if (isHost) void QRCode.toCanvas($<HTMLCanvasElement>('qr'), shareUrl(), { width: 180, margin: 1 });
  const ul = $('roster');
  ul.innerHTML = '';
  // only people in the room (robots aren't)
  const people = roster.filter(r => r.id < 100);
  for (const r of people) {
    const li = document.createElement('li');
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = r.color;
    const n = document.createElement('span');
    n.textContent = (r.id === ghostPick ? '👻 ' : '') + r.name + (r.id === myId ? ' (you)' : '') + (r.id === 0 ? ' 👑' : '');
    li.append(dot, n);
    if (r.id === ghostPick) li.classList.add('is-ghost');
    if (isHost) {
      li.classList.add('pick');
      li.onclick = () => {
        ghostPick = ghostPick === r.id ? -1 : r.id;
        sendLobby();
        showLobby();
      };
    }
    ul.append(li);
  }
  for (let i = people.length; i < MAX_PLAYERS; i++) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'waiting…';
    ul.append(li);
  }
  $('start').hidden = !isHost;
  const ghostName = people.find(p => p.id === ghostPick)?.name;
  if (isHost)
    msg(
      people.length < 2
        ? 'Waiting for friends. You can start alone too.'
        : `${people.length} players. Ghost: ${ghostName ?? '🎲 random'}${people.length >= 6 ? ' (+1 more)' : ''}`,
      'lobby-msg',
    );
  else msg(gameOn ? 'A game is on. You’ll be in the next one!' : 'Waiting for the host to start…', 'lobby-msg');
}

$('start').onclick = () => {
  unlockAudio();
  startHostGame();
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Haunted House', text: 'Play hide and seek in the haunted house with me!', url });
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

// ---- controls, sound ----

const act = $('act');
act.addEventListener('pointerdown', e => {
  e.preventDefault();
  unlockAudio();
  input.act = true;
});
const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's']);
addEventListener('keydown', e => {
  if (!playing || e.target instanceof HTMLInputElement) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (KEYS.has(k)) {
    input.keys.add(k);
    e.preventDefault();
  } else if ((k === ' ' || k === 'e' || k === 'Enter') && !e.repeat) {
    input.act = true;
    e.preventDefault();
  }
});
addEventListener('keyup', e => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  input.keys.delete(k);
});
addEventListener('blur', () => input.keys.clear());

const muteBtn = $('mute');
const paintMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
paintMute();
muteBtn.onclick = () => {
  setMuted(!isMuted());
  paintMute();
};
// stop pinch-zoom on iPhones mid-game
document.addEventListener('gesturestart', e => e.preventDefault());

// ?join=CODE links (from the QR code) join right away
const joinCode = new URLSearchParams(location.search).get('join');
if (joinCode) {
  $<HTMLInputElement>('code').value = cleanCode(joinCode);
  // someone new picks a name first; someone who's played before goes straight in
  if (localStorage.getItem('haunted-house-name')) void join(joinCode);
  else {
    msg('Type your name, pick a color, then tap Join.');
    nameInput.focus();
  }
}

realize();
