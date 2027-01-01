import { realize } from '../../../shared/icons';
import { Campaign } from '../../../shared/levels';
import './style.css';
import QRCode from 'qrcode';
import { Game, bindTouch, type Player, type Status } from './game';
import { GAME_LEN, ISLES, Island, setIsle, buildIsland, raftNeeds, type Action, type IslandState } from './world';
import { MAX_PLAYERS, cleanCode, joinRoom, openRoom, type Host, type Link } from './net';
import { isMuted, setMuted, unlockAudio } from './audio';

// Screens and the room: solo, hosting (your device runs the room and the island), or joining a
// friend's room. Solo is just hosting with nobody else.

const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#7ae15a', '#c77dff', '#ff9f1c', '#ff6fb5', '#2ee6c5'];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const screens = { title: $('title'), lobby: $('lobby'), results: $('results') };
function showScreen(which: keyof typeof screens | null) {
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== which;
}

// ---- you ----

const nameInput = $<HTMLInputElement>('name');
nameInput.value = localStorage.getItem('volcano-island-name') || '';
nameInput.addEventListener('input', () => localStorage.setItem('volcano-island-name', nameInput.value.trim()));
let myColor = localStorage.getItem('volcano-island-color') || COLORS[Math.floor(Math.random() * COLORS.length)];
const colorsEl = $('colors');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.background = c;
  b.setAttribute('aria-label', 'Pick this color');
  b.onclick = () => {
    myColor = c;
    localStorage.setItem('volcano-island-color', c);
    paintSwatches();
  };
  colorsEl.append(b);
}
function paintSwatches() {
  colorsEl.querySelectorAll<HTMLElement>('.swatch').forEach((b, i) => b.classList.toggle('on', COLORS[i] === myColor));
}
paintSwatches();
const myName = () => nameInput.value.trim().slice(0, 12) || 'Islander';

function showBest() {
  const t = Number(localStorage.getItem('volcano-island-best') || 0);
  $('best').textContent = t ? `Your fastest solo escape: ${clock(t)}` : '';
}
showBest();

// ---- the room ----

type Mode = 'solo' | 'host' | 'guest';
type Snap = [id: number, x: number, y: number, face: number, status: Status];
/** How a game ended: who was on the raft, and what everyone brought. */
interface Result {
  kind: 'sail' | 'boom';
  time: number;
  players: [id: number, gave: number, aboard: boolean][];
}

type Msg =
  | { t: 'hello'; name: string; color: string }
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'lobby'; roster: Player[]; playing: boolean }
  | { t: 'start'; seed: number; ids: number[]; level: number }
  | { t: 'me'; s: [number, number, number, Status] }
  | { t: 'act'; act: Action }
  | { t: 'snap'; time: number; p: Snap[]; w: IslandState }
  | { t: 'over'; res: Result };

let mode: Mode = 'solo';
let game: Game | null = null;
let roster: Player[] = [];
let myId = 0;
let playing = false;
let ended = false;
let sendTimer = 0;
let resultTimer = 0;

// host side
let room: Host | null = null;
let island: Island | null = null;
const guests = new Map<number, Link>();
const latest = new Map<number, [number, number, number, Status]>();
let nextId = 1;

// guest side
let hostLink: Link | null = null;

const campaign = new Campaign('volcano-island', ISLES, $('solo'));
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
  beginGame(Math.floor(Math.random() * 2 ** 31), [0], campaign.pick);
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
      roster.push({ id, name: String(m.name || 'Islander').slice(0, 12), color });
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
    if (playing && island?.ids.includes(id)) {
      island.remove(id);
      game?.dropOther(id);
      refresh();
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
  if (!playing || !island?.ids.includes(id)) return;
  if (m.t === 'me') {
    latest.set(id, m.s);
    game?.setOther(id, ...m.s);
  } else if (m.t === 'act' && game && !ended) {
    if (island.act(id, m.act, game.t)) refresh();
  }
}

/** Host: show the island's new state here, and check if the game's over. */
function refresh() {
  if (!island || !game) return;
  game.setState(structuredClone(island.state));
  if (ended) return;
  const all = island.ids.length > 0 && island.ids.every(id => island!.state.aboard.includes(id));
  if (island.raftDone && all) endGame('sail');
}

function startHostGame() {
  if (mode !== 'host') return;
  const seed = Math.floor(Math.random() * 2 ** 31);
  const ids = roster.map(r => r.id);
  sendAll({ t: 'start', seed, ids, level: campaign.pick });
  beginGame(seed, ids, campaign.pick);
  sendLobby();
}

function endGame(kind: 'sail' | 'boom') {
  if (!island || !game || ended) return;
  const res: Result = {
    kind,
    time: Math.min(GAME_LEN, game.t),
    players: roster
      .filter(r => island!.ids.includes(r.id))
      .map(r => [r.id, island!.state.gave[r.id] || 0, island!.state.aboard.includes(r.id)]),
  };
  sendAll({ t: 'over', res });
  gameOver(res);
}

// ---- guest: what the host says ----

function fromHost(m: Msg) {
  switch (m.t) {
    case 'welcome':
      myId = m.id;
      break;
    case 'full':
      msg(`That island is full (${MAX_PLAYERS} players).`);
      break;
    case 'lobby':
      roster = m.roster;
      if (!playing && screens.results.hidden) showLobby(m.playing);
      else if (!screens.lobby.hidden) showLobby(m.playing);
      break;
    case 'start':
      if (m.ids.includes(myId)) beginGame(m.seed, m.ids, m.level);
      break;
    case 'snap':
      if (!game) break;
      game.syncTime(m.time);
      game.setState(m.w);
      for (const [id, ...s] of m.p) if (id !== myId) game.setOther(id, ...s);
      break;
    case 'over':
      if (playing) gameOver(m.res);
      break;
  }
}

// ---- the game ----

function beginGame(seed: number, ids: number[], lv: number) {
  game?.stop();
  level = setIsle(lv);
  clearTimeout(resultTimer);
  playing = true;
  ended = false;
  latest.clear();
  const layout = buildIsland(seed);
  const me = roster.find(r => r.id === myId) ?? { id: myId, name: myName(), color: myColor };
  const others = roster.filter(r => ids.includes(r.id) && r.id !== myId);
  island = mode === 'guest' ? null : new Island(layout, ids.slice());
  game = new Game({
    canvas,
    layout,
    me,
    others,
    need: raftNeeds(ids.length),
    onAction: a => {
      if (mode === 'guest') hostLink?.send({ t: 'act', act: a } satisfies Msg);
      else if (island && game && !ended && island.act(myId, a, game.t)) refresh();
    },
  });
  if (island) game.setState(structuredClone(island.state));
  game.start();
  // for automated playtests: ?test puts the game on window
  if (new URLSearchParams(location.search).has('test'))
    Object.assign(window, { game, island, endGame });
  showScreen(null);
  $('hud').hidden = false;
  $('controls').hidden = false;
  clearInterval(sendTimer);
  sendTimer = window.setInterval(tick, 66);
}

/** Every 66 ms: send where you are (and the host sends the island), and update the numbers on screen. */
function tick() {
  if (!game) return;
  const s = game.snapshot();
  if (mode === 'guest') hostLink?.send({ t: 'me', s } satisfies Msg);
  else if (island) {
    const before = island.state.bombs.length;
    if (!ended) island.tick(game.t, id => game!.where(id));
    if (island.state.bombs.length !== before) game.setState(structuredClone(island.state));
    if (!ended && game.t >= GAME_LEN) endGame('boom');
    if (mode === 'host') {
      const p: Snap[] = [[0, ...s]];
      for (const [id, v] of latest) if (island.ids.includes(id)) p.push([id, ...v]);
      sendAll({ t: 'snap', time: game.t, p, w: island.state });
    }
  }
  const left = Math.max(0, GAME_LEN - Math.max(0, game.t));
  $('clock').textContent = clock(left);
  $('clock-box').classList.toggle('hot', left <= 30 && !ended);
  const [w, v] = game.carry;
  $('wood').textContent = String(w);
  $('vine').textContent = String(v);
  const ctx = game.context();
  const act = $('act');
  if (act.dataset.icon !== ctx.icon) act.textContent = act.dataset.icon = ctx.icon;
  act.dataset.label = ctx.label;
  act.classList.toggle('off', !ctx.ok);
  act.classList.toggle('go', ctx.kind === 'board' || ctx.kind === 'give');
  $('build').classList.toggle('off', !game.canBuild());
  $('build').hidden = game.carry[0] < 5 || game.status !== 0;
}

function gameOver(res: Result) {
  if (!game || ended) return;
  ended = true;
  game.endWith(res.kind === 'sail' || res.players.every(p => p[2]) ? 'sail' : 'boom');
  if (mode === 'solo' && res.players[0]?.[2]) {
    const prev = Number(localStorage.getItem(campaign.key('volcano-island-best', level)) || 0);
    if (!prev || res.time < prev) localStorage.setItem(campaign.key('volcano-island-best', level), String(res.time));
  }
  clearTimeout(resultTimer);
  resultTimer = window.setTimeout(() => showResults(res), 3500);
}

function endGameView() {
  game?.stop();
  game = null;
  island = null;
  playing = false;
  clearInterval(sendTimer);
  clearTimeout(resultTimer);
  $('hud').hidden = true;
  $('controls').hidden = true;
}

function showResults(res: Result) {
  endGameView();
  const name = (id: number) => roster.find(r => r.id === id)?.name ?? 'Someone';
  const color = (id: number) => roster.find(r => r.id === id)?.color ?? '#888';
  const sorted = res.players.slice().sort((a, b) => (a[2] !== b[2] ? (a[2] ? -1 : 1) : b[1] - a[1]));
  const list = $('res-list');
  list.innerHTML = '';
  for (const [id, gave, aboard] of sorted) {
    const li = document.createElement('li');
    if (id === myId) li.className = 'me';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = color(id);
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = `${aboard ? '⛵' : '🔥'} ${id === myId ? `${name(id)} (you)` : name(id)}`;
    const what = document.createElement('span');
    what.className = 'what';
    what.textContent = `${gave} brought`;
    li.append(dot, who, what);
    list.append(li);
  }
  const mine = res.players.find(p => p[0] === myId);
  const won = !!mine?.[2];
  const saved = res.players.filter(p => p[2]).length;
  const all = saved === res.players.length;
  $('res-title').textContent = mine?.[2] ? 'You escaped! ⛵' : 'The volcano blew! 🌋';
  $('res-sub').textContent =
    mode === 'solo'
      ? mine?.[2]
        ? `You sailed away in ${clock(res.time)}.`
        : 'The raft wasn’t ready in time. Try again!'
      : all
        ? `The whole crew escaped in ${clock(res.time)}!`
        : saved
          ? `${saved} of ${res.players.length} made it onto the raft.`
          : 'Nobody made it off the island. Try again!';
  const more = won && campaign.win(level);
  $('again').textContent = more ? '🌋 Next island' : won ? '🌋 Play again' : '🌋 Try again';
  msg(mode === 'guest' ? 'Waiting for the host to start the next game…' : more ? `Next: ${ISLES[level + 1].name}. ${ISLES[level + 1].note}` : '', 'res-msg');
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
  if (isHost) {
    const need = raftNeeds(roster.length);
    msg(
      roster.length < 2
        ? 'Waiting for friends. You can start alone too.'
        : `${roster.length} islanders. The raft will need ${need.wood} 🪵 and ${need.vine} 🌿.`,
      'lobby-msg',
    );
  } else msg(on ? 'A game is on. You’ll be in the next one!' : 'Waiting for the host to start…', 'lobby-msg');
}

$('start').onclick = () => {
  unlockAudio();
  startHostGame();
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Volcano Island', text: 'Help me escape Volcano Island!', url });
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

bindTouch($('zone'), $('stick-base'), $('knob'), $('act'), $('build'));
const muteBtn = $('mute');
const paintMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
paintMute();
muteBtn.onclick = () => {
  setMuted(!isMuted());
  paintMute();
};
// stop pinch-zoom on iPhones mid-game
document.addEventListener('gesturestart', e => e.preventDefault());

function clock(secs: number) {
  const s = Math.ceil(secs);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ?join=CODE links (from the QR code) join right away
const joinCode = new URLSearchParams(location.search).get('join');
if (joinCode) {
  $<HTMLInputElement>('code').value = cleanCode(joinCode);
  // someone new picks a name first; someone who's played before goes straight in
  if (localStorage.getItem('volcano-island-name')) void join(joinCode);
  else {
    msg('Type your name, pick a color, then tap Join.');
    nameInput.focus();
  }
}

realize();
