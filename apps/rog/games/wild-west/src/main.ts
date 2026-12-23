import { Campaign } from '../../../shared/levels';
import { realize } from '../../../shared/icons';
import './style.css';
import QRCode from 'qrcode';
import { Stage, type Player } from './scene';
import { MAX_PLAYERS, cleanCode, joinRoom, openRoom, type Host, type Link } from './net';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';
import {
  TOWNS,
  DRAW_WINDOW,
  EARLY,
  GOLD_COUNTDOWN,
  GOLD_MS,
  MISSED,
  ROUNDS,
  addTotals,
  botGold,
  botShot,
  goldField,
  planDraw,
  rng,
  scoreDraw,
  scoreGold,
  type Kind,
  type Row,
} from './rules';

// Screens and the room. One device "hosts" the showdown: in solo that's you against three bot
// outlaws on your own device; with friends it's the device that made the room. The host decides
// when each round starts and adds up the scores. Every device times its own draw and counts its
// own gold, so a slow connection never costs anyone a quick draw.

const COLORS = ['#e8463c', '#3ea0ff', '#ffc93f', '#5fcf4a', '#b46cff', '#ff8a1f', '#ff6fb5', '#2ed6c0'];
const NEXT_DELAY = 6000;
const STORE = 'wild-west-';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = new Stage($<HTMLCanvasElement>('game'));
const screens = { title: $('title'), lobby: $('lobby'), results: $('results') };
function showScreen(which: keyof typeof screens | null) {
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== which;
  $('hud').hidden = which !== null;
}

// ---- you ----

const nameInput = $<HTMLInputElement>('name');
nameInput.value = localStorage.getItem(STORE + 'name') || '';
nameInput.addEventListener('input', () => localStorage.setItem(STORE + 'name', nameInput.value.trim()));
let myColor = localStorage.getItem(STORE + 'color') || COLORS[Math.floor(Math.random() * COLORS.length)];
const colorsEl = $('colors');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.background = c;
  b.setAttribute('aria-label', 'Pick this color');
  b.onclick = () => {
    myColor = c;
    localStorage.setItem(STORE + 'color', c);
    paintSwatches();
  };
  colorsEl.append(b);
}
function paintSwatches() {
  colorsEl.querySelectorAll<HTMLElement>('.swatch').forEach((b, i) => b.classList.toggle('on', COLORS[i] === myColor));
}
paintSwatches();
const myName = () => nameInput.value.trim().slice(0, 12) || 'Cowpoke';

function showBest() {
  const best = Number(localStorage.getItem(STORE + 'best') || 0);
  const fast = Number(localStorage.getItem(STORE + 'fast') || 0);
  const bits = [];
  if (best) bits.push(`best solo showdown: ${best} 💰`);
  if (fast) bits.push(`fastest draw: ${(fast / 1000).toFixed(3)} s`);
  $('best').textContent = bits.length ? 'Your ' + bits.join(', ') : '';
}
showBest();

// ---- messages ----

type Msg =
  | { t: 'hello'; name: string; color: string }
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'lobby'; roster: Player[]; playing: boolean }
  | { t: 'round'; n: number; kind: Kind; seed: number; players: number[]; town: number }
  | { t: 'shot'; id: number; ms: number }
  | { t: 'myshot'; n: number; ms: number }
  | { t: 'gold'; n: number; g: number; done: boolean }
  | { t: 'live'; g: [number, number][] }
  | { t: 'result'; n: number; kind: Kind; rows: Row[]; totals: [number, number][]; last: boolean };

type Mode = 'solo' | 'host' | 'guest';
let mode: Mode = 'solo';
let myId = 0;
let roster: Player[] = [];

const campaign = new Campaign('wild-west', TOWNS, $('solo'));
/** The town this showdown is in. The host says which. */
let town = 0;

function msg(text: string, where: 'title-msg' | 'lobby-msg' | 'res-msg' = 'title-msg') {
  $(where).textContent = text;
}

// =====================================================================
// The host: runs the showdown for everyone (in solo, just you and the bots)
// =====================================================================

let room: Host | null = null;
const guests = new Map<number, Link>();
let nextId = 1;
const botIds = new Set<number>();

interface Match {
  players: number[];
  n: number;
  kind: Kind;
  seed: number;
  totals: Map<number, number>;
  /** id -> result for the round now running */
  got: Map<number, number>;
  live: Map<number, number>;
  timers: number[];
  roundOver: boolean;
  over: boolean;
}
let match: Match | null = null;
let nextTimer = 0;

/** Sends to every guest and to this device. */
function toAll(m: Msg) {
  for (const l of guests.values()) l.send(m);
  fromHost(m);
}

function sendLobby() {
  const m: Msg = { t: 'lobby', roster, playing: !!match && !match.over };
  for (const l of guests.values()) l.send(m);
  if (!screens.lobby.hidden) showLobby();
}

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
      roster.push({ id, name: String(m.name || 'Cowpoke').slice(0, 12), color });
      guests.set(id, link);
      link.send({ t: 'welcome', id } satisfies Msg);
      sendLobby();
    } else if (id >= 0) hostGot(id, m);
  });
  link.onClose(() => {
    if (id < 0) return;
    guests.delete(id);
    roster = roster.filter(r => r.id !== id);
    if (match && match.players.includes(id)) {
      match.players = match.players.filter(p => p !== id);
      match.totals.delete(id);
      checkRound();
    }
    sendLobby();
  });
}

function startMatch() {
  town = campaign.pick;
  clearTimeout(nextTimer);
  if (match) for (const t of match.timers) clearTimeout(t);
  const players = roster.map(r => r.id);
  match = {
    players,
    n: -1,
    kind: 'draw',
    seed: 0,
    totals: new Map(players.map(id => [id, 0])),
    got: new Map(),
    live: new Map(),
    timers: [],
    roundOver: true,
    over: false,
  };
  nextRound();
  sendLobby();
}

function nextRound() {
  const m = match;
  if (!m || m.over) return;
  clearTimeout(nextTimer);
  m.n++;
  m.kind = TOWNS[town].rounds[m.n];
  m.seed = Math.floor(Math.random() * 2 ** 31);
  m.got.clear();
  m.live.clear();
  m.roundOver = false;
  for (const t of m.timers) clearTimeout(t);
  m.timers = [];
  toAll({ t: 'round', n: m.n, kind: m.kind, seed: m.seed, players: m.players, town });
  const later = (ms: number, f: () => void) => m.timers.push(window.setTimeout(f, ms));
  const r = rng(m.seed ^ 0x5eed);
  if (m.kind === 'draw') {
    const plan = planDraw(m.seed, m.n, TOWNS[town].sneaky);
    for (const id of m.players.filter(id => botIds.has(id))) {
      const bot = TOWNS[town].outlaws[id - 100];
      const ms = botShot(bot, m.n, r);
      // a bot that jumps the gun does it at the cow, if there is one
      const at = ms === EARLY ? (plan.fakeAt ? plan.fakeAt + 250 : plan.drawAt * (0.6 + r() * 0.3)) : plan.drawAt + ms;
      later(at, () => hostGot(id, { t: 'myshot', n: m.n, ms }));
    }
    later(plan.drawAt + DRAW_WINDOW + 3000, () => endRound());
  } else {
    const items = goldField(m.seed, TOWNS[town].speed);
    for (const id of m.players.filter(id => botIds.has(id))) {
      const final = botGold(TOWNS[town].outlaws[id - 100], items, r);
      for (let s = 1; s <= 20; s++) {
        const g = Math.round((final * s) / 20);
        later(GOLD_COUNTDOWN + s * 1000, () => hostGot(id, { t: 'gold', n: m.n, g, done: s === 20 }));
      }
    }
    later(GOLD_COUNTDOWN + GOLD_MS + 5000, () => endRound());
  }
}

function hostGot(id: number, m: Msg) {
  const ma = match;
  if (!ma || ma.roundOver || !ma.players.includes(id)) return;
  if (m.t === 'myshot' && m.n === ma.n && ma.kind === 'draw' && !ma.got.has(id)) {
    const ms = Number.isFinite(m.ms) ? Math.max(MISSED, Math.min(DRAW_WINDOW, Math.round(m.ms))) : MISSED;
    ma.got.set(id, ms);
    toAll({ t: 'shot', id, ms });
    checkRound();
  } else if (m.t === 'gold' && m.n === ma.n && ma.kind !== 'draw') {
    const g = Math.max(0, Math.min(999, Math.round(Number(m.g) || 0)));
    ma.live.set(id, g);
    if (m.done) ma.got.set(id, g);
    toAll({ t: 'live', g: [...ma.live].sort((a, b) => b[1] - a[1]) });
    checkRound();
  }
}

function checkRound() {
  const m = match;
  if (m && !m.roundOver && m.players.every(id => m.got.has(id))) endRound();
}

function endRound() {
  const m = match;
  if (!m || m.roundOver) return;
  m.roundOver = true;
  for (const t of m.timers) clearTimeout(t);
  m.timers = [];
  const rows =
    m.kind === 'draw'
      ? scoreDraw(m.players.map(id => [id, m.got.get(id) ?? MISSED]))
      : scoreGold(m.players.map(id => [id, m.got.get(id) ?? m.live.get(id) ?? 0]));
  const totals = addTotals(m.totals, rows);
  const last = m.n >= TOWNS[town].rounds.length - 1;
  m.over = last;
  toAll({ t: 'result', n: m.n, kind: m.kind, rows, totals, last });
  if (!last) nextTimer = window.setTimeout(nextRound, NEXT_DELAY);
  else sendLobby();
}

// =====================================================================
// Every device: what the host says
// =====================================================================

let hostLink: Link | null = null;
let missTimer = 0;
let resultTimer = 0;
let countdownTimer = 0;
let lastResult: Extract<Msg, { t: 'result' }> | null = null;
/** The round this device is playing, if any. */
let playingRound = -1;

function sendToHost(m: Msg) {
  if (mode === 'guest') hostLink?.send(m);
  else hostGot(myId, m);
}

const playerOf = (id: number): Player => roster.find(r => r.id === id) ?? { id, name: 'Someone', color: '#999' };

function fromHost(m: Msg) {
  switch (m.t) {
    case 'welcome':
      myId = m.id;
      stage.myId = myId;
      break;
    case 'full':
      msg(`That showdown is full (${MAX_PLAYERS} players).`);
      break;
    case 'lobby':
      roster = m.roster;
      if (mode === 'guest' && playingRound < 0 && (!screens.lobby.hidden || !screens.title.hidden)) showLobby(m.playing);
      break;
    case 'round':
      startRound(m);
      break;
    case 'shot':
      if (m.id !== myId) stage.shot(m.id, m.ms);
      break;
    case 'live':
      stage.setLive(m.g);
      break;
    case 'result':
      onResult(m);
      break;
  }
}

const KINDS: Record<Kind, string> = { draw: 'Quick Draw', gold: 'Gold Rush', bottles: 'Bottle Toss' };

function startRound(m: Extract<Msg, { t: 'round' }>) {
  clearTimeout(missTimer);
  clearTimeout(resultTimer);
  clearInterval(countdownTimer);
  if (!m.players.includes(myId)) {
    playingRound = -1;
    showLobby(true);
    return;
  }
  town = Math.max(0, Math.min(TOWNS.length - 1, Math.floor(Number(m.town) || 0)));
  stage.mood = TOWNS[town].mood ?? 'day';
  playingRound = m.n;
  showScreen(null);
  $('round-tag').textContent = `Round ${m.n + 1} of ${TOWNS[town].rounds.length}: ${KINDS[m.kind]}`;
  const players = m.players.map(playerOf);
  if (m.kind === 'draw') {
    const plan = planDraw(m.seed, m.n, TOWNS[town].sneaky);
    let sent = false;
    stage.startDraw(players, plan, ms => {
      if (sent) return;
      sent = true;
      clearTimeout(missTimer);
      if (ms >= 0 && mode === 'solo') {
        const fast = Number(localStorage.getItem(STORE + 'fast') || 0);
        if (!fast || ms < fast) localStorage.setItem(STORE + 'fast', String(ms));
      }
      sendToHost({ t: 'myshot', n: m.n, ms });
    });
    missTimer = window.setTimeout(() => {
      if (sent) return;
      sent = true;
      stage.shot(myId, MISSED);
      stage.freeze();
      sendToHost({ t: 'myshot', n: m.n, ms: MISSED });
    }, plan.drawAt + DRAW_WINDOW + 50);
  } else {
    stage.startGold(players, goldField(m.seed, TOWNS[town].speed), (g, done) => sendToHost({ t: 'gold', n: m.n, g, done }), m.kind === 'bottles');
  }
}

function onResult(m: Extract<Msg, { t: 'result' }>) {
  lastResult = m;
  stage.freeze();
  clearTimeout(missTimer);
  const wasPlaying = playingRound === m.n;
  playingRound = -1;
  if (!wasPlaying && mode === 'guest' && screens.results.hidden) {
    // watching from the room: just keep the room screen fresh
    showLobby(!m.last);
    return;
  }
  // let the last splash land before the scores come up
  resultTimer = window.setTimeout(() => showResult(m), m.kind === 'draw' ? 1300 : 900);
}

function nameCell(id: number) {
  const p = playerOf(id);
  return id === myId ? `${p.name} (you)` : p.name;
}

function resultRow(id: number, left: string, right: string) {
  const li = document.createElement('li');
  if (id === myId) li.className = 'me';
  const dot = document.createElement('span');
  dot.className = 'dot';
  dot.style.background = playerOf(id).color;
  const who = document.createElement('span');
  who.className = 'who';
  who.textContent = left;
  const what = document.createElement('span');
  what.className = 'what';
  what.textContent = right;
  li.append(dot, who, what);
  return li;
}

function showResult(m: Extract<Msg, { t: 'result' }>) {
  showScreen('results');
  const list = $('res-list'),
    totals = $('res-totals');
  list.innerHTML = '';
  totals.innerHTML = '';
  clearInterval(countdownTimer);
  if (!m.last) {
    $('res-title').textContent = { draw: '💦 Quick Draw', gold: '💰 Gold Rush', bottles: '🫙 Bottle Toss' }[m.kind];
    const top = m.rows[0];
    $('res-sub').textContent =
      m.kind === 'draw'
        ? top && top.v >= 0
          ? `${top.id === myId ? 'You were' : playerOf(top.id).name + ' was'} the fastest splasher!`
          : 'Nobody hit the bandit!'
        : top
          ? `${top.id === myId ? 'You' : playerOf(top.id).name} ${m.kind === 'gold' ? 'found the most gold' : 'splashed the most bottles'}!`
          : '';
    m.rows.forEach((r, i) => {
      const what =
        m.kind === 'draw'
          ? r.v >= 0
            ? `${(r.v / 1000).toFixed(3)} s`
            : r.v === EARLY
              ? 'too soon'
              : 'missed'
          : m.kind === 'gold' ? `${r.v} nugget${r.v === 1 ? '' : 's'}` : `${r.v} points`;
      const medal = r.pts > 0 ? (['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`) : '💧';
      list.append(resultRow(r.id, `${medal} ${nameCell(r.id)}`, `${what}  +${r.pts}`));
    });
    $('totals-head').hidden = false;
    m.totals.forEach(([id, t]) => totals.append(resultRow(id, nameCell(id), `${t} 💰`)));
    const next = KINDS[TOWNS[town].rounds[m.n + 1]];
    let left = Math.round(NEXT_DELAY / 1000) - 1;
    const paint = () => msg(`Next: ${next} in ${Math.max(0, left)}…`, 'res-msg');
    paint();
    countdownTimer = window.setInterval(() => {
      left--;
      paint();
    }, 1000);
    $('next').hidden = mode === 'guest';
    $('again').hidden = true;
    $('to-lobby').hidden = true;
    $('menu').hidden = true;
  } else {
    const [winner] = m.totals;
    const iWon = winner && winner[0] === myId;
    $('res-title').textContent = iWon ? '🏆 You win!' : '🏁 Showdown over';
    $('res-sub').textContent = winner
      ? `${iWon ? 'You are' : playerOf(winner[0]).name + ' is'} the new sheriff in ${TOWNS[town].name}! ⭐`
      : '';
    if (iWon) sfx.win();
    m.totals.forEach(([id, t], i) =>
      list.append(resultRow(id, `${['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`} ${nameCell(id)}`, `${t} 💰`)),
    );
    $('totals-head').hidden = true;
    if (mode === 'solo') {
      const mine = m.totals.find(([id]) => id === myId)?.[1] ?? 0;
      const best = Number(localStorage.getItem(STORE + 'best') || 0);
      if (mine > best) localStorage.setItem(STORE + 'best', String(mine));
      showBest();
    }
    const more = iWon && campaign.win(town);
    $('again').textContent = more ? '🤠 Ride to the next town' : iWon ? '🤠 Play again' : '🤠 Try again';
    msg(mode === 'guest' ? 'Waiting for the host to start the next showdown…' : more ? `Next: ${TOWNS[town + 1].name}. ${TOWNS[town + 1].note}` : '', 'res-msg');
    $('next').hidden = true;
    $('again').hidden = mode === 'guest';
    $('to-lobby').hidden = mode !== 'host';
    $('menu').hidden = false;
  }
}

$('next').onclick = () => {
  unlockAudio();
  if (mode !== 'guest' && match && match.roundOver && !match.over) nextRound();
};
$('again').onclick = () => {
  unlockAudio();
  if (mode === 'solo') $('solo').click();
  else if (mode === 'host') startMatch();
};
$('to-lobby').onclick = () => showLobby();
$('menu').onclick = () => {
  leaveRoom();
  stage.idle();
  showScreen('title');
};

// ---- starting ----

$('solo').onclick = () => {
  unlockAudio();
  leaveRoom();
  mode = 'solo';
  myId = 0;
  stage.myId = 0;
  botIds.clear();
  roster = [{ id: 0, name: myName(), color: myColor }];
  const taken = new Set([myColor]);
  TOWNS[campaign.pick].outlaws.forEach((b, i) => {
    const color = taken.has(b.color) ? COLORS.find(c => !taken.has(c))! : b.color;
    taken.add(color);
    roster.push({ id: 100 + i, name: b.name, color });
    botIds.add(100 + i);
  });
  startMatch();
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
  stage.myId = 0;
  nextId = 1;
  botIds.clear();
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
    stopRoundView();
    mode = 'solo';
    stage.idle();
    showScreen('title');
    msg('The showdown room closed.');
  });
  link.send({ t: 'hello', name: myName(), color: myColor } satisfies Msg);
  $('room-code').textContent = code;
}
$('join').onclick = () => join($<HTMLInputElement>('code').value);
$<HTMLInputElement>('code').addEventListener('keydown', e => {
  if (e.key === 'Enter') join($<HTMLInputElement>('code').value);
});

function stopRoundView() {
  clearTimeout(missTimer);
  clearTimeout(resultTimer);
  clearInterval(countdownTimer);
  playingRound = -1;
  stage.freeze();
}

function leaveRoom() {
  stopRoundView();
  clearTimeout(nextTimer);
  if (match) for (const t of match.timers) clearTimeout(t);
  match = null;
  lastResult = null;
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

$('quit').onclick = () => {
  if (mode === 'solo' || confirmQuit()) {
    leaveRoom();
    stage.idle();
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
  u.hash = '';
  u.searchParams.set('join', $('room-code').textContent || '');
  const net = new URLSearchParams(location.search).get('net');
  if (net) u.searchParams.set('net', net);
  return u.toString();
}

function showLobby(playing = !!match && !match.over) {
  showScreen('lobby');
  stage.idle();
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
  if (isHost)
    msg(roster.length < 2 ? 'Waiting for friends. You can start alone too.' : `${roster.length} cowpokes ready.`, 'lobby-msg');
  else msg(playing ? 'A showdown is on. You’ll be in the next one!' : 'Waiting for the host to start…', 'lobby-msg');
}

$('start').onclick = () => {
  unlockAudio();
  if (mode === 'host') startMatch();
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Wild West Showdown', text: 'Quick-draw me at the showdown!', url });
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

// for automated playtests: ?test puts some state on window
if (new URLSearchParams(location.search).has('test'))
  Object.assign(window, { ww: { stage, get match() { return match; }, get last() { return lastResult; }, get myId() { return myId; } } });

// ?join=CODE links (from the QR code) join right away
const joinCode = new URLSearchParams(location.search).get('join');
if (joinCode) {
  $<HTMLInputElement>('code').value = cleanCode(joinCode);
  // someone new picks a name first; someone who's played before goes straight in
  if (localStorage.getItem(STORE + 'name')) void join(joinCode);
  else {
    msg('Type your name, pick a color, then tap Join.');
    nameInput.focus();
  }
}
showScreen('title');

realize();
