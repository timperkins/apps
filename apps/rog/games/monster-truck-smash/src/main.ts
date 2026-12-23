import { realize } from '../../../shared/icons';
import { Campaign } from '../../../shared/levels';
import './style.css';
import QRCode from 'qrcode';
import { ARENA, ARENAS, ROUND, setArena } from './track';
import { Round, bindTouch, testInput, type Outcome, type Racer, type Snap, type Upgrades } from './game';
import { MAX_PLAYERS, cleanCode, joinRoom, openRoom, type Host, type Link } from './net';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';

// Screens, the garage, and the room: solo, hosting (your device runs the room), or joining a friend's room.

const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#7ae15a', '#c77dff', '#ff9f1c', '#ff6fb5', '#2ee6c5'];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const screens = { title: $('title'), lobby: $('lobby'), results: $('results'), shop: $('shop') };
type ScreenName = keyof typeof screens;
function showScreen(which: ScreenName | null) {
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== which;
}

// ---- you: name, color, coins, upgrades ----

const nameInput = $<HTMLInputElement>('name');
nameInput.value = localStorage.getItem('monster-truck-smash-name') || '';
nameInput.addEventListener('input', () => localStorage.setItem('monster-truck-smash-name', nameInput.value.trim()));
let myColor = localStorage.getItem('monster-truck-smash-color') || COLORS[Math.floor(Math.random() * COLORS.length)];
const colorsEl = $('colors');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.background = c;
  b.setAttribute('aria-label', 'Pick this color');
  b.onclick = () => {
    myColor = c;
    localStorage.setItem('monster-truck-smash-color', c);
    paintSwatches();
  };
  colorsEl.append(b);
}
function paintSwatches() {
  colorsEl.querySelectorAll<HTMLElement>('.swatch').forEach((b, i) => b.classList.toggle('on', COLORS[i] === myColor));
}
paintSwatches();
const myName = () => nameInput.value.trim().slice(0, 12) || 'Driver';

let coins = Number(localStorage.getItem('monster-truck-smash-coins') || 0);
const up: Upgrades = { engine: 0, tires: 0, nitro: 0, smash: 0, ...JSON.parse(localStorage.getItem('monster-truck-smash-up') || '{}') };
function save() {
  localStorage.setItem('monster-truck-smash-coins', String(coins));
  localStorage.setItem('monster-truck-smash-up', JSON.stringify(up));
  document.querySelectorAll('.coins').forEach(el => (el.textContent = String(coins)));
}
save();

const MAX_LEVEL = 8;
const PRICES = [400, 900, 1600, 2600, 4000, 6000, 8500, 12000];
const UPGRADES: { key: keyof Upgrades; icon: string; name: string; what: string }[] = [
  { key: 'engine', icon: '⚙️', name: 'Engine', what: 'Faster and more push' },
  { key: 'tires', icon: '🛞', name: 'Monster tires', what: 'Bigger wheels roll over anything' },
  { key: 'nitro', icon: '🔥', name: 'Nitro tank', what: 'Boost for longer' },
  { key: 'smash', icon: '🔨', name: 'Smash bumper', what: '+25% coins for every car' },
];

let shopReturn: ScreenName = 'title';
function openShop(from: ScreenName) {
  shopReturn = from;
  $('shop-msg').textContent = '';
  paintShop();
  showScreen('shop');
}
function paintShop() {
  const ul = $('ups');
  ul.innerHTML = '';
  for (const u of UPGRADES) {
    const lvl = up[u.key];
    const li = document.createElement('li');
    const icon = document.createElement('span');
    icon.className = 'up-icon';
    icon.textContent = u.icon;
    const text = document.createElement('span');
    text.className = 'up-text';
    const nm = document.createElement('b');
    nm.textContent = u.name;
    const what = document.createElement('small');
    what.textContent = u.what;
    const pips = document.createElement('span');
    pips.className = 'pips';
    for (let i = 0; i < MAX_LEVEL; i++) {
      const p = document.createElement('i');
      if (i < lvl) p.className = 'on';
      pips.append(p);
    }
    text.append(nm, what, pips);
    const buy = document.createElement('button');
    buy.className = 'buy';
    if (lvl >= MAX_LEVEL) {
      buy.textContent = 'MAX';
      buy.disabled = true;
    } else {
      const price = PRICES[lvl];
      buy.textContent = `💰 ${price}`;
      buy.classList.toggle('poor', coins < price);
      buy.onclick = () => {
        unlockAudio();
        if (coins < price) {
          $('shop-msg').textContent = `You need ${price - coins} more coins. Go smash some cars!`;
          return;
        }
        coins -= price;
        up[u.key]++;
        save();
        sfx.buy();
        $('shop-msg').textContent = `${u.name} upgraded! 🎉`;
        paintShop();
      };
    }
    li.append(icon, text, buy);
    ul.append(li);
  }
}
$('open-shop').onclick = () => openShop('title');
$('res-shop').onclick = () => openShop('results');
$('lobby-shop').onclick = () => openShop('lobby');
$('shop-back').onclick = () => {
  if (shopReturn === 'lobby' && mode !== 'solo') showLobby();
  else showScreen(shopReturn === 'lobby' ? 'title' : shopReturn);
};

function showBest() {
  const b = Number(localStorage.getItem('monster-truck-smash-best') || 0);
  $('best').textContent = b ? `Your best round: 💰 ${b}` : '';
}
showBest();

// ---- the room ----

type Mode = 'solo' | 'host' | 'guest';
let mode: Mode = 'solo';
let round: Round | null = null;
let roster: Racer[] = [];
let myId = 0;
/** Ids in the round now running (or last run). */
let racers: number[] = [];
const outcomes = new Map<number, Outcome>();
let playing = false;
let sendTimer = 0;
let overTimer = 0;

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
  | { t: 'lobby'; roster: Racer[]; playing: boolean }
  | { t: 'start'; seed: number; racers: number[]; level: number }
  | { t: 'me'; s: Snap }
  | { t: 'snap'; p: [number, ...Snap][] }
  | { t: 'done'; o: Outcome }
  | { t: 'over'; res: [number, Outcome][] };

const campaign = new Campaign('monster-truck-smash', ARENAS, $('solo'));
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
  beginRound(Math.floor(Math.random() * 2 ** 31), [0], campaign.pick);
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
    endRoundView();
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
      roster.push({ id, name: String(m.name || 'Driver').slice(0, 12), color });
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
    if (playing && racers.includes(id)) {
      racers = racers.filter(r => r !== id);
      round?.dropOther(id);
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
  if (m.t === 'me' && playing) {
    latest.set(id, m.s);
    round?.setOther(id, ...m.s);
  } else if (m.t === 'done' && playing && racers.includes(id) && !outcomes.has(id)) {
    outcomes.set(id, m.o);
    checkOver();
  }
}

function startHostRound() {
  if (mode !== 'host') return;
  const seed = Math.floor(Math.random() * 2 ** 31);
  const ids = roster.map(r => r.id);
  sendAll({ t: 'start', seed, racers: ids, level: campaign.pick });
  beginRound(seed, ids, campaign.pick);
  sendLobby();
}

function checkOver(force = false) {
  if (mode !== 'host' || !playing) return;
  if (!outcomes.has(0)) return;
  if (!force && !racers.every(id => outcomes.has(id))) return;
  clearTimeout(overTimer);
  // anyone whose result never came: use the last score we saw
  const res = racers.map(id => {
    const o = outcomes.get(id) ?? { score: latest.get(id)?.[3] ?? 0, cars: 0, flips: 0, dist: latest.get(id)?.[0] ?? 0 };
    return [id, o] as [number, Outcome];
  });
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
      if (!screens.lobby.hidden || (!playing && screens.results.hidden && screens.shop.hidden)) showLobby(m.playing);
      break;
    case 'start':
      if (m.racers.includes(myId)) beginRound(m.seed, m.racers, m.level);
      break;
    case 'snap':
      for (const [id, ...s] of m.p) if (id !== myId) round?.setOther(id, ...s);
      break;
    case 'over':
      if (playing) finish(m.res);
      break;
  }
}

// ---- the round ----

function beginRound(seed: number, ids: number[], lv: number) {
  level = setArena(lv);
  round?.stop();
  playing = true;
  racers = ids.slice();
  outcomes.clear();
  latest.clear();
  clearTimeout(overTimer);
  const me = roster.find(r => r.id === myId) ?? { id: myId, name: myName(), color: myColor };
  const others = roster.filter(r => ids.includes(r.id) && r.id !== myId);
  round = new Round({ canvas, seed, me, others, up: { ...up }, onOutcome: o => onMyOutcome(o) });
  round.start();
  // for automated playtests: ?test puts the round and pretend pedals on window
  if (new URLSearchParams(location.search).has('test'))
    Object.assign(window as unknown as Record<string, unknown>, { round, testInput });
  showScreen(null);
  $('hud').hidden = false;
  $('controls').hidden = false;
  $('nitro-bar').hidden = false;
  $('place-box').hidden = mode === 'solo';
  clearInterval(sendTimer);
  sendTimer = window.setInterval(tick, 66);
}

function onMyOutcome(o: Outcome) {
  coins += o.score;
  save();
  const best = campaign.key('monster-truck-smash-best', level);
  if (o.score > Number(localStorage.getItem(best) || 0)) localStorage.setItem(best, String(o.score));
  if (mode === 'solo') setTimeout(() => finish([[0, o]]), 1600);
  else if (mode === 'host') {
    outcomes.set(0, o);
    setTimeout(() => checkOver(), 1200);
    // don't wait forever for a phone that went quiet
    overTimer = window.setTimeout(() => checkOver(true), 6000);
  } else hostLink?.send({ t: 'done', o } satisfies Msg);
}

/** Every 66 ms: send where you are, and update the numbers on screen. */
function tick() {
  if (!round) return;
  const s = round.snapshot();
  if (mode === 'guest') hostLink?.send({ t: 'me', s } satisfies Msg);
  else if (mode === 'host') {
    const p: [number, ...Snap][] = [[0, ...s]];
    for (const [id, v] of latest) if (racers.includes(id)) p.push([id, ...v]);
    sendAll({ t: 'snap', p });
  }
  $('score').textContent = `${round.score}/${ARENA.goal}`;
  $('cars').textContent = String(round.cars);
  const left = Math.max(0, Math.ceil(ROUND - Math.max(0, round.t)));
  $('clock').textContent = String(left);
  $('clock').parentElement!.classList.toggle('hot', round.t > 0 && left <= 10 && round.status === 0);
  $('nitro-fill').style.width = `${(100 * round.nitro) / round.nitroMax}%`;
  if (mode !== 'solo') $('place').textContent = ordinal(round.place());
}

function endRoundView() {
  round?.stop();
  round = null;
  playing = false;
  clearInterval(sendTimer);
  clearTimeout(overTimer);
  $('hud').hidden = true;
  $('controls').hidden = true;
  $('nitro-bar').hidden = true;
}

function finish(res: [number, Outcome][]) {
  endRoundView();
  const name = (id: number) => roster.find(r => r.id === id)?.name ?? 'Someone';
  const color = (id: number) => roster.find(r => r.id === id)?.color ?? '#888';
  const sorted = res.slice().sort(([, a], [, b]) => b.score - a.score);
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
    what.textContent = `💰 ${o.score}`;
    li.append(dot, who, what);
    list.append(li);
    if (mode === 'solo' || id === myId) {
      const detail = document.createElement('li');
      detail.className = 'detail';
      detail.textContent = `🚗 ${o.cars} cars crushed · 🔄 ${o.flips} flips · ${Math.round(o.dist / 10)} m`;
      list.append(detail);
    }
  });
  const mine = res.find(([id]) => id === myId)?.[1];
  const first = sorted[0]?.[0] === myId;
  // friends work together: all their coins count
  const won = res.reduce((n, [, o]) => n + o.score, 0) >= ARENA.goal * (1 + (res.length - 1) * 0.7);
  $('res-title').textContent = mode === 'solo' ? (won ? 'What a show! 🏆' : `So close! You need ${ARENA.goal} 🏁`) : first ? 'You won! 🏆' : 'Round over 🏁';
  $('res-earned').textContent = mine ? `+${mine.score} coins for the garage (you have ${coins})` : '';
  const more = won && campaign.win(level);
  $('again').textContent = more ? '🛻 Next show' : won ? '🛻 Play again' : '🛻 Try again';
  msg(mode === 'guest' ? 'Waiting for the host to start the next round…' : more ? `Next: ${ARENAS[level + 1].name}. ${ARENAS[level + 1].note}` : '', 'res-msg');
  $('again').hidden = mode === 'guest';
  $('to-lobby').hidden = mode !== 'host';
  showScreen('results');
  showBest();
}

$('again').onclick = () => {
  unlockAudio();
  if (mode === 'solo') $('solo').click();
  else if (mode === 'host') startHostRound();
};
$('to-lobby').onclick = () => showLobby();
$('menu').onclick = () => {
  leaveRoom();
  showScreen('title');
};
$('quit').onclick = () => {
  if (mode === 'solo') {
    endRoundView();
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
  if (isHost) msg(roster.length < 2 ? 'Waiting for friends. You can start alone too.' : `${roster.length} drivers ready.`, 'lobby-msg');
  else msg(on ? 'A round is on. You’ll be in the next one!' : 'Waiting for the host to start…', 'lobby-msg');
}

$('start').onclick = () => {
  unlockAudio();
  startHostRound();
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Monster Truck Smash', text: 'Come smash cars with me!', url });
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
  endRoundView();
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

bindTouch($('brake'), $('nitro'), $('gas'));
const muteBtn = $('mute');
const paintMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
paintMute();
muteBtn.onclick = () => {
  setMuted(!isMuted());
  paintMute();
};
// stop pinch-zoom on iPhones mid-round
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
  if (localStorage.getItem('monster-truck-smash-name')) void join(joinCode);
  else {
    msg('Type your name, pick a color, then tap Join.');
    nameInput.focus();
  }
}

realize();
