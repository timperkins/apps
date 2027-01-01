import { realize, surfaces } from './icons';
import './style.css';
import QRCode from 'qrcode';
import { Game, bindControls, type Player } from './game';
import { Campaign } from './levels';
import { Sim, startPos, type Ev, type Snap } from './sim';
import { ISLES, Island, ROUND, setIsle } from './world';
import { MAX_PLAYERS, cleanCode, joinRoom, openRoom, type Host, type Link } from './net';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';

// Screens and the room: solo, hosting (your device runs the game), or joining a friend's game.

const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#7ae15a', '#c77dff', '#ff9f1c', '#ff6fb5', '#2ee6c5'];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const mapCanvas = $<HTMLCanvasElement>('map');
const screens = { title: $('title'), lobby: $('lobby'), results: $('results') };
function showScreen(which: keyof typeof screens | null) {
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== which;
}

// ---- you ----

const nameInput = $<HTMLInputElement>('name');
nameInput.value = localStorage.getItem('treasure-name') || '';
nameInput.addEventListener('input', () => localStorage.setItem('treasure-name', nameInput.value.trim()));
let myColor = localStorage.getItem('treasure-color') || COLORS[Math.floor(Math.random() * COLORS.length)];
const colorsEl = $('colors');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.background = c;
  b.setAttribute('aria-label', 'Pick this color');
  b.onclick = () => {
    myColor = c;
    localStorage.setItem('treasure-color', c);
    paintSwatches();
  };
  colorsEl.append(b);
}
function paintSwatches() {
  colorsEl.querySelectorAll<HTMLElement>('.swatch').forEach((b, i) => b.classList.toggle('on', COLORS[i] === myColor));
}
paintSwatches();
const myName = () => nameInput.value.trim().slice(0, 12) || 'Explorer';

const campaign = new Campaign('treasure-island', ISLES, $('solo'));
campaign.onPick = showBest;
/** The island being played (or last played). */
let level = 0;

function showBest() {
  const b = Number(localStorage.getItem(campaign.key('treasure-best')) || 0);
  $('best').textContent = b ? `Your best solo haul: ${b} gold 💰` : '';
}
showBest();

// ---- the room ----

type Mode = 'solo' | 'host' | 'guest';
let mode: Mode = 'solo';
let game: Game | null = null;
let sim: Sim | null = null;
let roster: Player[] = [];
let myId = 0;
let playing = false;
let tickTimer = 0;

// host side
let room: Host | null = null;
const guests = new Map<number, Link>();
let nextId = 1;

// guest side
let hostLink: Link | null = null;

/** id, carrying, banked */
type Result = [number, number, number];

type Msg =
  | { t: 'hello'; name: string; color: string }
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'lobby'; roster: Player[]; playing: boolean }
  | { t: 'start'; seed: number; ids: number[]; level: number }
  | { t: 'me'; x: number; y: number }
  | { t: 'dig'; x: number; y: number }
  | { t: 'snap'; s: Snap }
  | { t: 'ev'; evs: Ev[] }
  | { t: 'over'; res: Result[] };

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
  level = campaign.pick;
  beginGame(newSeed(), [0]);
};

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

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
      roster.push({ id, name: String(m.name || 'Explorer').slice(0, 12), color });
      guests.set(id, link);
      link.send({ t: 'welcome', id } satisfies Msg);
      sendLobby();
    } else if (id >= 0) fromGuest(id, m);
  });
  link.onClose(() => {
    if (id < 0) return;
    guests.delete(id);
    roster = roster.filter(r => r.id !== id);
    sim?.removePlayer(id);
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
  if (!sim || !playing) return;
  if (m.t === 'me') sim.setPos(id, m.x, m.y);
  else if (m.t === 'dig') sim.dig(id, m.x, m.y);
}

function startHostGame() {
  if (mode !== 'host') return;
  const seed = newSeed();
  const ids = roster.map(r => r.id);
  level = campaign.pick;
  sendAll({ t: 'start', seed, ids, level });
  beginGame(seed, ids);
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
      if (m.ids.includes(myId)) {
        level = m.level;
        beginGame(m.seed, m.ids);
      }
      break;
    case 'snap':
      game?.apply(m.s, true);
      break;
    case 'ev':
      if (game) for (const ev of m.evs) game.event(ev);
      break;
    case 'over':
      if (playing) finish(m.res);
      break;
  }
}

// ---- the game ----

function beginGame(seed: number, ids: number[]) {
  game?.stop();
  level = setIsle(level);
  playing = true;
  const isHost = mode !== 'guest';
  const players = roster.filter(r => ids.includes(r.id));
  if (!players.some(p => p.id === myId)) players.push({ id: myId, name: myName(), color: myColor });
  sim = isHost ? new Sim(seed, ids) : null;
  const start = startPos(sim?.island ?? new Island(seed), Math.max(0, ids.indexOf(myId)), ids.length);
  game = new Game({
    canvas,
    map: mapCanvas,
    seed,
    myId,
    players,
    start,
    onFrame: isHost ? hostFrame : undefined,
    onDig: (x, y) => {
      if (sim) sim.dig(myId, x, y);
      else hostLink?.send({ t: 'dig', x, y } satisfies Msg);
    },
    toast,
  });
  if (sim) game.apply(sim.snapshot(), false);
  game.start();
  // for automated playtests: ?test puts the game on window
  if (new URLSearchParams(location.search).has('test')) Object.assign(window, { game, sim });
  showScreen(null);
  $('hud').hidden = false;
  $('controls').hidden = false;
  toast(level ? `${ISLES[level].name}: ${ISLES[level].note}` : '🗺️ Dig inside the red circles to find 60 gold!', '#fff');
  clearInterval(tickTimer);
  tickTimer = window.setInterval(tick, 66);
}

/** Host and solo, every frame: run the rules, then show the result. */
function hostFrame(dt: number) {
  if (!sim || !game) return;
  sim.setPos(myId, game.me.x, game.me.y);
  sim.step(dt);
  const evs = sim.takeEvents();
  if (evs.length) {
    for (const ev of evs) game.event(ev);
    sendAll({ t: 'ev', evs });
  }
  game.apply(sim.snapshot(), false);
  if (sim.over && playing) {
    const res = sim.results();
    sendAll({ t: 'over', res });
    finish(res);
    sendLobby();
  }
}

/** Every 66 ms: send where you are, and update the numbers on screen. */
function tick() {
  if (!game) return;
  if (mode === 'guest' && !game.stunned && !game.digging) hostLink?.send({ t: 'me', x: Math.round(game.me.x), y: Math.round(game.me.y) } satisfies Msg);
  else if (mode === 'host' && sim) sendAll({ t: 'snap', s: sim.snapshot() });
  $('carry').textContent = String(game.carry);
  $('bank').textContent = String(game.bank);
  const left = Math.max(0, ROUND - game.time);
  $('clock').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  $('clock').parentElement!.classList.toggle('hot', left <= 15);
  if (mode === 'solo') {
    const all = game.carry + game.bank;
    $('place').textContent = `🎯 ${all}/${ISLES[level].goal}`;
    $('place-box').classList.toggle('done', all >= ISLES[level].goal);
  } else {
    const mine = game.carry + game.bank;
    let place = 1;
    for (const o of game.others.values()) if (o.carry + o.bank > mine) place++;
    $('place').textContent = ordinal(place);
  }
}

let toastTimer = 0;
function toast(text: string, color = '#fff') {
  const el = $('toast');
  el.textContent = text;
  el.style.color = color;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('show'), 2200);
}

function endGameView() {
  game?.stop();
  game = null;
  sim = null;
  playing = false;
  clearInterval(tickTimer);
  $('hud').hidden = true;
  $('controls').hidden = true;
  $('toast').classList.remove('show');
}

function finish(res: Result[]) {
  endGameView();
  const name = (id: number) => roster.find(r => r.id === id)?.name ?? 'Someone';
  const color = (id: number) => roster.find(r => r.id === id)?.color ?? '#888';
  const sorted = res.slice().sort((a, b) => b[1] + b[2] - (a[1] + a[2]));
  const list = $('res-list');
  list.innerHTML = '';
  sorted.forEach(([id, carry, bank], i) => {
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
    what.textContent = `💰 ${carry + bank}`;
    what.title = `${bank} on the ship, ${carry} in the bag`;
    li.append(dot, who, what);
    list.append(li);
  });
  const mine = res.find(([id]) => id === myId);
  const total = mine ? mine[1] + mine[2] : 0;
  const won = sorted.length > 1 && sorted[0]?.[0] === myId && total > 0;
  if (mode === 'solo') {
    const prev = Number(localStorage.getItem(campaign.key('treasure-best', level)) || 0);
    if (total > prev) localStorage.setItem(campaign.key('treasure-best', level), String(total));
    $('res-title').textContent = total > prev && prev ? `New record! ${total} gold 🏆` : `You found ${total} gold! 💰`;
  } else $('res-title').textContent = won ? 'You found the most gold! 🏆' : `You got ${total} gold 💰`;
  if (won || mode === 'solo') sfx.win();
  // enough gold opens the next island, with friends too
  const enough = total >= ISLES[level].goal;
  const more = enough && campaign.win(level);
  const next = ISLES[level + 1];
  if (enough && !more && mode === 'solo') $('res-title').textContent = `${total} gold! You are the king of the pirates! 🏆`;
  msg(
    more ? `Next: ${next.name}. ${next.note}` : enough ? '' : mode === 'guest' ? 'Waiting for the host to start the next game…' : `You need ${ISLES[level].goal} gold to sail on.`,
    'res-msg',
  );
  $('again').textContent = more ? '⛵ Next island' : enough ? '🏝️ Play again' : '🏝️ Try again';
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
  if (isHost) msg(roster.length < 2 ? 'Waiting for friends. You can start alone too.' : `${roster.length} explorers ready.`, 'lobby-msg');
  else msg(on ? 'A game is on. You’ll be in the next one!' : 'Waiting for the host to start…', 'lobby-msg');
}

$('start').onclick = () => {
  unlockAudio();
  startHostGame();
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Treasure Island', text: 'Come dig for treasure with me!', url });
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

bindControls(canvas, $('dig'));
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
  if (localStorage.getItem('treasure-name')) void join(joinCode);
  else {
    msg('Type your name, pick a color, then tap Join.');
    nameInput.focus();
  }
}

surfaces({ sand: ['sand', '#d8bc86'], wood: ['wood', '#8a5c34'], paper: ['sand', '#efdcae'] });
realize();
