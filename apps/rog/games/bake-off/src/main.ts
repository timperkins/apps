import './style.css';
import QRCode from 'qrcode';
import { CONTEST, CONTESTS, setContest, FLAVORS, FROSTINGS, TIME_LIMIT, TOPPINGS, drawCake, emptyCake, scoreCake, wishFor, type Cake } from './cake';
import { Kitchen, type Stage } from './kitchen';
import { MAX_PLAYERS, cleanCode, joinRoom, openRoom, type Host, type Link } from './net';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';
import { realize, surfaces } from '../../../shared/icons';
import { Campaign } from '../../../shared/levels';

surfaces({ wood: ['wood', '#c39a68'], paper: ['snow', '#fbf3e6'], wall: ['snow', '#f0dcd6'], steel: ['metal', '#cfd3d5'] });

// Screens and the room: solo, hosting (your device runs the room), or joining a friend's room.

const COLORS = ['#ff5a7a', '#3ea8ff', '#ffb020', '#4cc96a', '#a46bff', '#ff7f3f', '#ff6fd0', '#20c9b5'];
const COUNTDOWN = 3;

interface Baker {
  id: number;
  name: string;
  color: string;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const screens = { title: $('title'), lobby: $('lobby'), results: $('results'), intro: $('intro') };
function showScreen(which: keyof typeof screens | null) {
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== which;
}

// ---- you ----

const nameInput = $<HTMLInputElement>('name');
nameInput.value = localStorage.getItem('bake-off-name') || '';
nameInput.addEventListener('input', () => localStorage.setItem('bake-off-name', nameInput.value.trim()));
let myColor = localStorage.getItem('bake-off-color') || COLORS[Math.floor(Math.random() * COLORS.length)];
const colorsEl = $('colors');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.background = c;
  b.setAttribute('aria-label', 'Pick this color');
  b.onclick = () => {
    myColor = c;
    localStorage.setItem('bake-off-color', c);
    paintSwatches();
  };
  colorsEl.append(b);
}
function paintSwatches() {
  colorsEl.querySelectorAll<HTMLElement>('.swatch').forEach((b, i) => b.classList.toggle('on', COLORS[i] === myColor));
}
paintSwatches();
const myName = () => nameInput.value.trim().slice(0, 12) || 'Baker';

function showBest() {
  const best = Number(localStorage.getItem('bake-off-best') || 0);
  $('best').textContent = best ? `Your best solo cake: ${best} points` : '';
}
showBest();

// ---- the room ----

type Mode = 'solo' | 'host' | 'guest';
let mode: Mode = 'solo';
let kitchen: Kitchen | null = null;
let seed = 0;
let roster: Baker[] = [];
let myId = 0;
/** Ids in the bake-off now running (or last run). */
let bakers: number[] = [];
/** id -> served cake, for the bake-off now running. */
const served = new Map<number, Cake>();
let baking = false;
let sendTimer = 0;
let introTimer = 0;
let deadline = 0;

// host side
let room: Host | null = null;
const guests = new Map<number, Link>();
/** id -> [stage, layers, cake so far] */
const latest = new Map<number, [Stage, number, Cake]>();
let nextId = 1;

// guest side
let hostLink: Link | null = null;
/** what everyone else is up to: id -> [stage, layers] */
const others = new Map<number, [Stage, number]>();

type Msg =
  | { t: 'hello'; name: string; color: string }
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'lobby'; roster: Baker[]; baking: boolean }
  | { t: 'start'; seed: number; bakers: number[]; level: number }
  | { t: 'prog'; s: Stage; n: number; c: Cake }
  | { t: 'snap'; p: [number, Stage, number][] }
  | { t: 'done'; c: Cake }
  | { t: 'over'; res: [number, Cake][] };

const campaign = new Campaign('bake-off', CONTESTS, $('solo'));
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
  beginBake(Math.floor(Math.random() * 2 ** 31), [0], campaign.pick);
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
    endBakeView();
    mode = 'solo';
    showScreen('title');
    msg('The bake-off room closed.');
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
      roster.push({ id, name: String(m.name || 'Baker').slice(0, 12), color });
      guests.set(id, link);
      link.send({ t: 'welcome', id } satisfies Msg);
      sendLobby();
    } else if (id >= 0) fromGuest(id, m);
  });
  link.onClose(() => {
    if (id < 0) return;
    guests.delete(id);
    latest.delete(id);
    others.delete(id);
    roster = roster.filter(r => r.id !== id);
    if (baking && bakers.includes(id)) {
      bakers = bakers.filter(r => r !== id);
      checkOver();
    }
    sendLobby();
  });
}

function sendAll(m: Msg) {
  for (const l of guests.values()) l.send(m);
}

function sendLobby() {
  sendAll({ t: 'lobby', roster, baking });
  if (!screens.lobby.hidden) showLobby();
}

function fromGuest(id: number, m: Msg) {
  if (m.t === 'prog' && baking && bakers.includes(id)) {
    latest.set(id, [m.s, m.n, cleanCake(m.c)]);
    others.set(id, [m.s, m.n]);
    paintOthers();
  } else if (m.t === 'done' && baking && bakers.includes(id) && !served.has(id)) {
    served.set(id, cleanCake(m.c));
    others.set(id, ['served', m.c.layers?.length ?? 0]);
    paintOthers();
    checkOver();
  }
}

/** A cake from another device, trimmed to what a real kitchen can make. */
function cleanCake(c: Cake | undefined): Cake {
  if (!c || !Array.isArray(c.layers)) return emptyCake();
  const num = (v: unknown, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number(v) || 0));
  return {
    layers: c.layers.slice(0, 3).map(l => ({ f: Math.floor(num(l.f, 0, FLAVORS.length - 1)), m: Math.floor(num(l.m, 0, 99)), b: num(l.b, 0, 1) })),
    frost: Math.floor(num(c.frost, -1, FROSTINGS.length - 1)),
    tops: (Array.isArray(c.tops) ? c.tops : []).slice(0, 40).map(t => [Math.floor(num(t[0], 0, TOPPINGS.length - 1)), num(t[1], -1, 1), num(t[2], -1, 0.2)]),
    left: num(c.left, 0, TIME_LIMIT),
  };
}

function startHostBake() {
  if (mode !== 'host') return;
  const s = Math.floor(Math.random() * 2 ** 31);
  const ids = roster.map(r => r.id);
  sendAll({ t: 'start', seed: s, bakers: ids, level: campaign.pick });
  beginBake(s, ids, campaign.pick);
  sendLobby();
}

function checkOver() {
  if (mode !== 'host' || !baking) return;
  if (!bakers.every(id => served.has(id))) return;
  const res = bakers.map(id => [id, served.get(id)!] as [number, Cake]);
  sendAll({ t: 'over', res });
  finish(res);
  sendLobby();
}

/** Someone whose phone went quiet: judge what they had last. */
function hostDeadline() {
  if (mode !== 'host' || !baking) return;
  for (const id of bakers) if (!served.has(id)) served.set(id, { ...(latest.get(id)?.[2] ?? emptyCake()), left: 0 });
  checkOver();
}

// ---- guest: what the host says ----

function fromHost(m: Msg) {
  switch (m.t) {
    case 'welcome':
      myId = m.id;
      break;
    case 'full':
      msg(`That bake-off is full (${MAX_PLAYERS} players).`);
      break;
    case 'lobby':
      roster = m.roster;
      if (!baking && screens.results.hidden) showLobby(m.baking);
      else if (!screens.lobby.hidden) showLobby(m.baking);
      paintOthers();
      break;
    case 'start':
      if (m.bakers.includes(myId)) beginBake(m.seed, m.bakers, m.level);
      break;
    case 'snap':
      for (const [id, s, n] of m.p) if (id !== myId) others.set(id, [s, n]);
      paintOthers();
      break;
    case 'over':
      if (baking) finish(m.res.map(([id, c]) => [id, cleanCake(c)]));
      break;
  }
}

// ---- the bake ----

function beginBake(s: number, ids: number[], lv: number) {
  level = setContest(lv);
  endBakeView();
  baking = true;
  seed = s;
  bakers = ids.slice();
  served.clear();
  latest.clear();
  others.clear();
  for (const id of ids) if (id !== myId) others.set(id, ['flavor', 0]);
  // the judge's wish first, with a countdown
  const wish = wishFor(s);
  $('intro-wish').innerHTML = [
    `<div><span class="e">${FLAVORS[wish.flavor].emoji}</span>${FLAVORS[wish.flavor].name} cake</div>`,
    `<div><span class="e"><i style="background:${FROSTINGS[wish.frost].color}"></i></span>${FROSTINGS[wish.frost].name} frosting</div>`,
    `<div><span class="e">${TOPPINGS[wish.top]}</span>on top</div>`,
  ].join('');
  showScreen('intro');
  let n = COUNTDOWN;
  $('countdown').textContent = String(n);
  sfx.beep();
  introTimer = window.setInterval(() => {
    n--;
    if (n > 0) {
      $('countdown').textContent = String(n);
      sfx.beep();
      return;
    }
    clearInterval(introTimer);
    sfx.beep(true);
    openKitchen();
  }, 1000);
  // the host waits for everyone until a bit after the clock runs out
  if (mode === 'host') {
    clearTimeout(deadline);
    deadline = window.setTimeout(hostDeadline, (COUNTDOWN + TIME_LIMIT + 8) * 1000);
  }
}

function openKitchen() {
  showScreen(null);
  $('kitchen').hidden = false;
  kitchen = new Kitchen({ seed, onServe: c => onMyCake(c) });
  kitchen.start();
  // for automated playtests: ?test puts the kitchen on window
  if (new URLSearchParams(location.search).has('test')) (window as unknown as { kitchen: Kitchen }).kitchen = kitchen;
  paintOthers();
  clearInterval(sendTimer);
  sendTimer = window.setInterval(tick, 500);
}

function onMyCake(c: Cake) {
  const cake: Cake = JSON.parse(JSON.stringify(c));
  if (mode === 'solo') {
    const score = scoreCake(cake, seed).total;
    const prev = Number(localStorage.getItem('bake-off-best') || 0);
    if (score > prev) localStorage.setItem('bake-off-best', String(score));
    setTimeout(() => finish([[0, cake]]), 1300);
  } else if (mode === 'host') {
    served.set(0, cake);
    $('served-msg').textContent = 'Waiting for the other bakers…';
    setTimeout(checkOver, 1200);
  } else {
    $('served-msg').textContent = 'Waiting for the other bakers…';
    hostLink?.send({ t: 'done', c: cake } satisfies Msg);
  }
  paintOthers();
}

/** Twice a second: tell the room what step you're on. */
function tick() {
  if (!kitchen) return;
  const [s, n] = kitchen.progress();
  if (mode === 'guest') hostLink?.send({ t: 'prog', s, n, c: kitchen.cake } satisfies Msg);
  else if (mode === 'host') {
    const p: [number, Stage, number][] = [[0, s, n]];
    for (const id of bakers) if (id !== 0 && others.has(id)) p.push([id, ...others.get(id)!]);
    sendAll({ t: 'snap', p });
  }
}

const STAGE_ICON: Record<Stage, string> = { flavor: '🥄', mix: '🥚', stir: '🥣', bake: '🔥', next: '🍰', deco: '🎨', served: '✅' };

function paintOthers() {
  const el = $('others');
  el.innerHTML = '';
  if (mode === 'solo' || !baking) return;
  for (const id of bakers) {
    if (id === myId) continue;
    const r = roster.find(x => x.id === id);
    if (!r) continue;
    const [s, n] = others.get(id) ?? ['flavor', 0];
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.style.setProperty('--c', r.color);
    const nm = document.createElement('b');
    nm.textContent = r.name;
    chip.append(nm, ` ${STAGE_ICON[s] ?? ''} ${'🍰'.repeat(n)}`);
    el.append(chip);
  }
}

function endBakeView() {
  kitchen?.stop();
  kitchen = null;
  baking = false;
  clearInterval(sendTimer);
  clearInterval(introTimer);
  clearTimeout(deadline);
  $('kitchen').hidden = true;
  $('others').innerHTML = '';
}

function finish(res: [number, Cake][]) {
  endBakeView();
  const name = (id: number) => roster.find(r => r.id === id)?.name ?? 'Someone';
  const color = (id: number) => roster.find(r => r.id === id)?.color ?? '#888';
  const scored = res.map(([id, c]) => ({ id, cake: c, score: scoreCake(c, seed) }));
  scored.sort((a, b) => b.score.total - a.score.total);
  const list = $('res-list');
  list.innerHTML = '';
  scored.forEach(({ id, cake, score }, i) => {
    const li = document.createElement('li');
    if (id === myId) li.className = 'me';
    const medal = document.createElement('span');
    medal.className = 'medal';
    medal.textContent = mode === 'solo' ? '' : ['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`;
    const cv = document.createElement('canvas');
    cv.className = 'thumb';
    const W = mode === 'solo' ? 260 : 84,
      H = mode === 'solo' ? 200 : 66;
    cv.width = W * 2;
    cv.height = H * 2;
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    const ctx = cv.getContext('2d')!;
    ctx.scale(2, 2);
    drawCake(ctx, cake, seed, W, H);
    const who = document.createElement('span');
    who.className = 'who';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = color(id);
    who.append(dot, document.createTextNode(id === myId && mode !== 'solo' ? `${name(id)} (you)` : name(id)));
    const pts = document.createElement('span');
    pts.className = 'what';
    pts.textContent = `${score.total}`;
    if (mode === 'solo') {
      li.classList.add('solo');
      li.append(cv);
    } else li.append(medal, cv, who, pts);
    list.append(li);
  });
  const mine = scored.find(s => s.id === myId);
  const card = $('my-score');
  card.innerHTML = '';
  if (mine) {
    for (const [label, p] of mine.score.parts) {
      const row = document.createElement('div');
      const a = document.createElement('span');
      a.textContent = label;
      const b = document.createElement('b');
      b.textContent = `+${p}`;
      row.append(a, b);
      card.append(row);
    }
    const tot = document.createElement('div');
    tot.className = 'total';
    tot.innerHTML = `<span>${mode === 'solo' ? 'Total' : 'Your total'}</span><b>${mine.score.total}</b>`;
    card.append(tot);
  }
  const won = scored[0]?.id === myId;
  // friends: one good cake is enough for everyone
  const through = (scored[0]?.score.total ?? 0) >= CONTEST.goal;
  $('res-title').textContent =
    mode === 'solo'
      ? mine && mine.score.total >= CONTEST.goal * 1.4
        ? 'Show-stopper! 🏆'
        : through
          ? 'Yummy! You won it! 😋'
          : mine?.cake.layers.length
            ? `Not bad! You need ${CONTEST.goal} 🍰`
            : 'No cake! 😢'
      : won
        ? 'You won! 🏆'
        : 'Judging done!';
  if (won || (mode === 'solo' && through)) sfx.win();
  const more = through && campaign.win(level);
  $('again').textContent = more ? '🎂 Next contest' : through ? '🎂 Play again' : '🎂 Try again';
  msg(mode === 'guest' ? 'Waiting for the host to start the next bake-off…' : more ? `Next: ${CONTESTS[level + 1].name}. ${CONTESTS[level + 1].note}` : '', 'res-msg');
  $('again').hidden = mode === 'guest';
  $('to-lobby').hidden = mode !== 'host';
  showScreen('results');
  showBest();
}

$('again').onclick = () => {
  unlockAudio();
  if (mode === 'solo') $('solo').click();
  else if (mode === 'host') startHostBake();
};
$('to-lobby').onclick = () => showLobby();
$('menu').onclick = () => {
  leaveRoom();
  showScreen('title');
};
$('quit').onclick = () => {
  if (mode === 'solo') {
    endBakeView();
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

function showLobby(bakeOn = baking) {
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
  if (isHost) msg(roster.length < 2 ? 'Waiting for friends. You can start alone too.' : `${roster.length} bakers ready.`, 'lobby-msg');
  else msg(bakeOn ? 'A bake-off is on. You’ll be in the next one!' : 'Waiting for the host to start…', 'lobby-msg');
}

$('start').onclick = () => {
  unlockAudio();
  startHostBake();
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Bake-Off', text: 'Bake-off! Who can make the fanciest cake?', url });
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
  endBakeView();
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
// stop pinch-zoom on iPhones mid-bake
document.addEventListener('gesturestart', e => e.preventDefault());

// ?join=CODE links (from the QR code) join right away
const joinCode = new URLSearchParams(location.search).get('join');
if (joinCode) {
  $<HTMLInputElement>('code').value = cleanCode(joinCode);
  // someone new picks a name first; someone who's played before goes straight in
  if (localStorage.getItem('bake-off-name')) void join(joinCode);
  else {
    msg('Type your name, pick a color, then tap Join.');
    nameInput.focus();
  }
}

// every emoji on the page becomes a painting
realize();
