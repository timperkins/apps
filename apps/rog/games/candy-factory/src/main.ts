import './style.css';
import {
  MACHINES, TOWNS, build, buildCost, builtCount, canMove, moveOn, newOrder, type Order, candiesPerSecond, candyValue, coinsPerSecondOf, earn, fmt, fmtRate, load, perSecond,
  reset, save, tapValue, upgrade, upgradeCost, valueMult, type Factory,
} from './game';
import { gameFinished, gameStarted } from './lab';
import { cleanCode, joinRoom, openRoom, type Link, type Room } from './net';
import { Scene } from './scene';
import { realize, surfaces } from '../../../shared/icons';

surfaces({ paper: ['snow', '#f8ecef'], steel: ['metal', '#d6d9db'], wall: ['snow', '#e9cdd6'], dark: ['metal', '#7c3a55'] });

// ---------------------------------------------------------------------------
// Factory state
// ---------------------------------------------------------------------------
const loaded = load();
let factory: Factory = loaded.factory;

const NAME_KEY = 'candy-factory:name';
function savedName(): string {
  try {
    const n = localStorage.getItem(NAME_KEY);
    if (n) return n;
  } catch {
    // no storage
  }
  const words = ['Sweet', 'Sugar', 'Gummy', 'Sparkly', 'Jelly', 'Fizzy', 'Sticky', 'Rainbow'];
  return `${words[Math.floor(Math.random() * words.length)]} Candy Co.`;
}
let myName = savedName();
function setName(n: string) {
  myName = n.trim().slice(0, 20) || myName;
  const el = document.querySelector('#factory-name');
  if (el) el.textContent = myName;
  try {
    localStorage.setItem(NAME_KEY, myName);
  } catch {
    // fine
  }
}

const $ = <T extends HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
document.querySelector('#app')!.innerHTML = `
  <header class="bar">
    <a class="home" href="../" aria-label="Back to ROG games">🏠</a>
    <div class="count">
      <button class="factory-name" id="factory-name" type="button" aria-label="Rename your factory"></button>
      <div><b id="coins">0</b> <span>coins</span></div>
      <small id="rates"></small>
    </div>
    <button class="friends-btn" type="button" aria-label="Play with friends">👥<span id="friend-count"></span></button>
  </header>
  <section class="board" id="board" hidden></section>
  <div class="rush" id="rush" hidden></div>
  <div class="order" id="order" hidden></div>
  <main class="play">
    <div class="floor"><canvas id="factory" aria-label="Your candy factory. Tap a machine to make candy."></canvas></div>
    <aside class="shop">
      <p class="hint">Tap a machine to make candy. Catch the ⭐ for a Sugar Rush!</p>
      <button class="town" id="town" type="button"></button>
      <div id="machines"></div>
      <button class="reset" id="reset" type="button">Start a new factory</button>
    </aside>
  </main>
  <div class="toasts" id="toasts"></div>`;

function toast(text: string) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 3200);
}

const canvas = $<HTMLCanvasElement>('#factory');
const scene = new Scene(canvas);
new ResizeObserver(() => scene.layout()).observe(canvas);

// ---------------------------------------------------------------------------
// Making candy. Each machine fills up its own progress; every full cycle is one candy.
// Candy rides the belt and is sold when it reaches the truck. In a hidden tab nothing is
// drawn, so candy is sold straight away.
// ---------------------------------------------------------------------------
const progress = MACHINES.map(() => 0);
const pending = MACHINES.map(() => 0);
const lastEmit = MACHINES.map(() => 0);
/** Sugar Rush: every machine and the belt run 3 times as fast until this time. */
let rushUntil = 0;
const RUSH_MS = 20_000;
const rushMult = () => (performance.now() < rushUntil ? 3 : 1);

function run(dt: number, visible: boolean) {
  const rush = rushMult();
  const now = performance.now();
  factory.levels.forEach((level, i) => {
    if (!level) return;
    progress[i] += dt * candiesPerSecond(i, level) * rush;
    const n = Math.floor(progress[i]);
    if (n > 0) {
      progress[i] -= n;
      pending[i] += n * candyValue(i, level);
      fillOrder(i, n);
    }
    if (!pending[i]) return;
    if (!visible) {
      earn(factory, pending[i]);
      pending[i] = 0;
    } else if (now - lastEmit[i] > 220) {
      // Fast machines pack several candies into each one you see, so the belt doesn't jam.
      lastEmit[i] = now;
      scene.emit(i, pending[i]);
      pending[i] = 0;
    }
  });
}

function tapMachine(i: number) {
  const level = factory.levels[i];
  if (level) {
    const v = tapValue(i, level);
    earn(factory, v);
    scene.tapped(i, v);
    fillOrder(i, 1);
    refresh();
    return;
  }
  if (i !== builtCount(factory)) {
    toast(`🔒 Build the ${MACHINES[builtCount(factory)]?.name ?? 'next machine'} first.`);
  } else if (build(factory, i)) {
    toast(`🎉 You built a ${MACHINES[i].name}! ${MACHINES[i].candy}`);
    refresh();
  } else {
    toast(`You need 🪙 ${fmt(buildCost(i))} to build the ${MACHINES[i].name}.`);
  }
}

function catchGolden() {
  startRush(myName);
  if (room) broadcast({ t: 'rush', name: myName });
  else guestLink?.send({ t: 'rush', name: myName } satisfies ToHost);
}

function startRush(who: string) {
  rushUntil = performance.now() + RUSH_MS;
  toast(who === myName ? '⭐ SUGAR RUSH! Everything goes 3× faster!' : `⭐ ${who} caught a star! SUGAR RUSH for everyone!`);
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const r = canvas.getBoundingClientRect();
  const hit = scene.hit(e.clientX - r.left, e.clientY - r.top);
  if (!hit) return;
  if ('golden' in hit) {
    scene.removeCandy(hit.golden);
    catchGolden();
  } else tapMachine(hit.slot);
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Orders: now and then a truck wants a lot of one candy. Fill it in time for a big reward.
let order: (Order & { until: number }) | null = null;
let nextOrder = performance.now() + 40_000;
function fillOrder(i: number, n: number) {
  if (!order || order.machine !== i) return;
  order.got += n;
  if (order.got < order.need) return;
  factory.orders++;
  earn(factory, order.reward);
  toast(`🚚 Order filled! +🪙 ${fmt(order.reward)}`);
  order = null;
  nextOrder = performance.now() + 30_000 + Math.random() * 30_000;
}
function paintOrder(now: number) {
  if (order && now > order.until) {
    order = null;
    nextOrder = now + 30_000 + Math.random() * 30_000;
    toast('🚚 The truck had to go. Another order will come!');
  } else if (!order && now > nextOrder && !document.hidden) {
    const o = newOrder(factory);
    order = { ...o, until: now + o.secs * 1000 };
  }
  const el = $('#order');
  el.hidden = !order;
  if (!order) return;
  const m = MACHINES[order.machine];
  el.textContent = `🚚 Order: ${m.candy} ${fmt(Math.min(order.got, order.need))} / ${fmt(order.need)} · ${Math.ceil((order.until - now) / 1000)}s · pays 🪙 ${fmt(order.reward)}. Tap the ${m.name}!`;
  el.style.setProperty('--done', `${Math.min(100, (100 * order.got) / order.need)}%`);
}

// A golden star every 40 to 80 seconds, while you're looking.
let nextGolden = performance.now() + 25_000;
function maybeGolden(now: number) {
  if (now < nextGolden) return;
  nextGolden = now + 40_000 + Math.random() * 40_000;
  if (!document.hidden && !scene.hasGolden()) scene.spawnGolden();
}

// ---------------------------------------------------------------------------
// Shop: build the next machine, upgrade the ones you have.
// ---------------------------------------------------------------------------
const rows = new Map<number, HTMLButtonElement>();

function machineRow(i: number): HTMLButtonElement {
  let row = rows.get(i);
  if (row) return row;
  row = document.createElement('button');
  row.type = 'button';
  row.className = 'item';
  row.style.setProperty('--m', MACHINES[i].color);
  row.innerHTML = `<span class="icon"></span><span class="text"><b></b><small></small></span><span class="price"></span><span class="lvl"></span>`;
  row.addEventListener('click', () => {
    const level = factory.levels[i];
    if (level ? upgrade(factory, i) : build(factory, i)) {
      if (!level) toast(`🎉 You built a ${MACHINES[i].name}! ${MACHINES[i].candy}`);
      else if (valueMult(level + 1) > valueMult(level)) toast(`🌟 Level ${level + 1}! ${MACHINES[i].candy} now sell for double!`);
      refresh();
    }
  });
  rows.set(i, row);
  return row;
}

let lastShopKey = '';
function refreshShop() {
  const built = builtCount(factory);
  const show = Math.min(MACHINES.length, built + 2);
  const key = `${show}:${built}`;
  if (key !== lastShopKey) {
    lastShopKey = key;
    const list: HTMLButtonElement[] = [];
    for (let i = 0; i < show; i++) list.push(machineRow(i));
    $('#machines').replaceChildren(...list);
  }
  for (let i = 0; i < show; i++) {
    const m = MACHINES[i];
    const row = machineRow(i);
    const level = factory.levels[i];
    const mystery = !level && i > built;
    row.classList.toggle('mystery', mystery);
    row.classList.toggle('new', !level && !mystery);
    $('.icon', row).textContent = mystery ? '❔' : m.candy;
    $('b', row).textContent = mystery ? '???' : m.name;
    const lvl = $('.lvl', row);
    lvl.textContent = level ? `Lv ${level}` : '';
    let cost = 0;
    if (mystery) {
      $('small', row).textContent = 'Build more machines to find out!';
      $('.price', row).textContent = '';
    } else if (!level) {
      cost = buildCost(i);
      $('small', row).textContent = `${m.blurb} +${fmtRate(coinsPerSecondOf(i, 1))}/sec`;
      $('.price', row).textContent = `Build 🪙 ${fmt(cost)}`;
    } else {
      cost = upgradeCost(i, level);
      const gain = coinsPerSecondOf(i, level + 1) - coinsPerSecondOf(i, level);
      const toDouble = 10 - (level % 10);
      $('small', row).textContent = `${fmtRate(coinsPerSecondOf(i, level))}/sec · faster: +${fmtRate(gain)}/sec${toDouble <= 3 ? ` · ${toDouble === 1 ? 'next level' : `${toDouble} levels to`} double candy!` : ''}`;
      $('.price', row).textContent = `⬆ 🪙 ${fmt(cost)}`;
    }
    row.disabled = mystery || factory.coins < cost;
  }
}

/** The card at the top of the shop: which town this is, and what it takes to move on. */
function paintTown() {
  const t = TOWNS[factory.town];
  const next = TOWNS[factory.town + 1];
  const el = $<HTMLButtonElement>('#town');
  const ready = canMove(factory);
  el.disabled = !ready;
  el.classList.toggle('ready', ready);
  const left = MACHINES.length - builtCount(factory);
  const how = !next ? t.note : ready ? `Move to ${next.name}! Candy there sells for 4 times as much.` : left ? `Build ${left} more machine${left > 1 ? 's' : ''} and save 🪙 ${fmt(t.move)} to move to ${next.name}.` : `Save 🪙 ${fmt(t.move)} to move to ${next.name}.`;
  const text = `Town ${factory.town + 1} of ${TOWNS.length}: ${t.name}`;
  if (el.dataset.text === text + how) return;
  el.dataset.text = text + how;
  el.innerHTML = '<b></b><small></small>';
  el.firstElementChild!.textContent = text;
  el.lastElementChild!.textContent = how;
}
$('#town').addEventListener('click', () => {
  const next = TOWNS[factory.town + 1];
  if (!canMove(factory) || !confirm(`Move to ${next.name}? You start again with one machine, but candy sells for 4 times as much.`)) return;
  if (!moveOn(factory)) return;
  scene.candies = scene.candies.filter((c) => c.golden);
  pending.fill(0);
  progress.fill(0);
  order = null;
  lastShopKey = '';
  gameFinished('win', factory.town);
  toast(`🎉 Welcome to ${next.name}! ${next.note}`);
  save(factory);
  refresh();
});

function refresh() {
  $('#coins').textContent = fmt(factory.coins);
  const ps = perSecond(factory) * rushMult();
  $('#rates').textContent = `${fmtRate(ps)} coins per second`;
  refreshShop();
  paintTown();
}

$('#reset').addEventListener('click', () => {
  if (!confirm('Start a brand new factory? All your coins and machines will be gone.')) return;
  factory = reset();
  scene.candies = [];
  pending.fill(0);
  lastShopKey = '';
  refresh();
});

function renameCard() {
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  wrap.innerHTML = `<div class="card">
    <button class="x" type="button" aria-label="Close">✕</button>
    <h2>Name your factory</h2>
    <form class="rename"><input maxlength="20" autocomplete="off" aria-label="Factory name" /><button type="submit">Save</button></form>
  </div>`;
  const input = $<HTMLInputElement>('input', wrap);
  input.value = myName;
  const close = () => wrap.remove();
  $('form', wrap).addEventListener('submit', (e) => {
    e.preventDefault();
    setName(input.value);
    close();
  });
  $('.x', wrap).addEventListener('click', close);
  wrap.addEventListener('click', (e) => e.target === wrap && close());
  document.body.append(wrap);
  input.focus();
}
$('#factory-name').textContent = myName;
$('#factory-name').addEventListener('click', renameCard);

// ---------------------------------------------------------------------------
// Friends: one device hosts a room, up to 7 more join with its code. Everyone runs
// their own factory. The host keeps the scoreboard, can start a Candy Race, and passes
// on Sugar Rushes: when anyone catches a star, every factory in the room speeds up.
// ---------------------------------------------------------------------------
const MAX_PLAYERS = 8;
// `?raceSecs=10` makes races short, for testing.
const RACE_MS = (Number(new URLSearchParams(location.search).get('raceSecs')) || 180) * 1000;

interface Score {
  id: string;
  name: string;
  earned: number;
  rate: number;
  /** Coins earned since the race started. */
  race: number;
}
type ToHost = { t: 'me'; name: string; earned: number; rate: number; race: number } | { t: 'rush'; name: string };
type ToGuest =
  | { t: 'board'; you: string; code: string; players: Score[]; raceLeft: number }
  | { t: 'race'; ms: number }
  | { t: 'raceEnd'; players: Score[] }
  | { t: 'rush'; name: string }
  | { t: 'full' }
  | { t: 'bye' };

let room: Room | null = null;
let hostLinks = new Map<string, { link: Link; score: Score }>();
let guestLink: Link | null = null;
let roomCode = '';
let myId = 'host';
let board: Score[] = [];
let boardAt = 0;

/** The race this device is in: when it ends (local clock) and the coins earned when it began. */
let race: { endsAt: number; start: number; final: number | null } | null = null;
let raceEndTimer = 0;

const raceScore = () => (race ? (race.final ?? factory.earned - race.start) : 0);
const myScore = (): Score => ({ id: myId, name: myName, earned: factory.earned, rate: perSecond(factory) * rushMult(), race: raceScore() });
const racing = () => !!race && race.final === null;

function broadcast(m: ToGuest, except?: string) {
  for (const [id, { link }] of hostLinks) if (id !== except) link.send(m);
}

function hostBoard(): Score[] {
  return [myScore(), ...[...hostLinks.values()].map((p) => p.score)];
}

async function hostRoom() {
  if (room || guestLink) return;
  room = await openRoom();
  roomCode = room.code;
  let next = 2;
  room.onLink((link) => {
    if (hostLinks.size + 1 >= MAX_PLAYERS) {
      link.send({ t: 'full' } satisfies ToGuest);
      setTimeout(() => link.close(), 500);
      return;
    }
    const id = `p${next++}`;
    const entry = { link, score: { id, name: 'Friend', earned: 0, rate: 0, race: 0 } as Score };
    let greeted = false;
    hostLinks.set(id, entry);
    link.onMessage((raw) => {
      const m = raw as ToHost;
      if (m?.t === 'me') {
        entry.score = { id, name: String(m.name).slice(0, 20), earned: Number(m.earned) || 0, rate: Number(m.rate) || 0, race: Number(m.race) || 0 };
        if (!greeted) {
          greeted = true;
          toast(`👋 ${entry.score.name} joined!`);
          sendBoard();
        }
      } else if (m?.t === 'rush') {
        const name = String(m.name).slice(0, 20);
        startRush(name);
        broadcast({ t: 'rush', name }, id);
      }
    });
    link.onClose(() => {
      if (!hostLinks.delete(id)) return;
      toast(`${entry.score.name} left.`);
      sendBoard();
    });
    sendBoard();
  });
  sendBoard();
}

function sendBoard() {
  if (!room) return;
  board = hostBoard();
  boardAt = performance.now();
  const raceLeft = racing() ? Math.max(0, race!.endsAt - performance.now()) : 0;
  for (const [id, { link }] of hostLinks) link.send({ t: 'board', you: id, code: roomCode, players: board, raceLeft } satisfies ToGuest);
  renderBoard();
}

function beginRace(ms: number) {
  race = { endsAt: performance.now() + ms, start: factory.earned, final: null };
  clearTimeout(raceEndTimer);
  gameStarted();
  toast('🏁 Candy Race! Make the most coins in 3 minutes!');
  renderBoard();
}

function startRaceAsHost() {
  if (!room || racing()) return;
  beginRace(RACE_MS);
  broadcast({ t: 'race', ms: RACE_MS });
  sendBoard();
}

/** Called on every device when its race clock runs out. */
function finishMyRace() {
  if (!race || race.final !== null) return;
  race.final = factory.earned - race.start;
  sendMe();
  if (room) {
    // Give everyone's last score a moment to arrive, then call it.
    raceEndTimer = window.setTimeout(() => {
      const players = hostBoard();
      broadcast({ t: 'raceEnd', players });
      showResults(players);
    }, 1500);
  } else {
    // In case the host's results never come, use the last scoreboard.
    raceEndTimer = window.setTimeout(() => showResults(board.map((s) => (s.id === myId ? myScore() : s))), 6000);
  }
}

function showResults(players: Score[]) {
  clearTimeout(raceEndTimer);
  race = null;
  renderBoard();
  const ranked = [...players].sort((a, b) => b.race - a.race);
  const mine = ranked.findIndex((s) => s.id === myId);
  const won = mine === 0;
  gameFinished(ranked.length < 2 ? undefined : won ? 'win' : 'loss', Math.round(ranked[mine]?.race ?? 0));
  const medals = ['🥇', '🥈', '🥉'];
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  wrap.innerHTML = `<div class="card">
    <button class="x" type="button" aria-label="Close">✕</button>
    <h2>${won ? '🏆 You won the Candy Race!' : '🏁 Candy Race over!'}</h2>
    <ol class="results">${ranked
      .map((s, i) => `<li class="${s.id === myId ? 'me' : ''}"><span>${medals[i] ?? i + 1}</span><span class="who">${esc(s.name)}${s.id === myId ? ' (you)' : ''}</span><span>🪙 ${fmt(s.race)}</span></li>`)
      .join('')}</ol>
    ${room ? '<button class="primary again" type="button">🏁 Race again</button>' : '<p class="small">The host can start another race.</p>'}
    <button class="ghost ok" type="button">Keep building</button>
  </div>`;
  const close = () => wrap.remove();
  $('.x', wrap).addEventListener('click', close);
  $('.ok', wrap).addEventListener('click', close);
  wrap.querySelector('.again')?.addEventListener('click', () => {
    close();
    startRaceAsHost();
  });
  document.body.append(wrap);
}

async function joinGame(code: string) {
  leaveRoom(false);
  const link = await joinRoom(code);
  guestLink = link;
  roomCode = code;
  link.onMessage((raw) => {
    const m = raw as ToGuest;
    if (m.t === 'board') {
      myId = m.you;
      board = m.players;
      boardAt = performance.now();
      if (m.raceLeft > 1000 && !race) beginRace(m.raceLeft);
      renderBoard();
    } else if (m.t === 'race') {
      beginRace(m.ms);
    } else if (m.t === 'raceEnd') {
      if (race && race.final === null) race.final = factory.earned - race.start;
      showResults(m.players.map((s) => (s.id === myId ? { ...s, race: raceScore() || s.race } : s)));
    } else if (m.t === 'rush') {
      startRush(String(m.name).slice(0, 20));
    } else if (m.t === 'full') {
      toast(`That game already has ${MAX_PLAYERS} players.`);
      leaveRoom(false);
    } else if (m.t === 'bye') {
      link.close();
    }
  });
  link.onClose(() => {
    if (guestLink !== link) return;
    guestLink = null;
    toast("Your friends' game ended. Your factory is still here!");
    leaveRoom(false);
  });
  sendMe();
}

function sendMe() {
  const s = myScore();
  guestLink?.send({ t: 'me', name: s.name, earned: s.earned, rate: s.rate, race: s.race } satisfies ToHost);
}

function leaveRoom(say = true) {
  broadcast({ t: 'bye' });
  for (const { link } of hostLinks.values()) link.close();
  hostLinks = new Map();
  room?.close();
  room = null;
  const g = guestLink;
  guestLink = null;
  g?.close();
  roomCode = '';
  myId = 'host';
  board = [];
  race = null;
  clearTimeout(raceEndTimer);
  renderBoard();
  if (say) toast("You left. You're building solo now.");
}

addEventListener('pagehide', () => broadcast({ t: 'bye' }));

const inRoom = () => !!room || !!guestLink;

function renderBoard() {
  const el = $('#board');
  $('#friend-count').textContent = inRoom() ? String(Math.max(1, board.length)) : '';
  if (!inRoom()) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  const since = (performance.now() - boardAt) / 1000;
  const inRace = racing();
  const rowsNow = board
    .map((s) => (s.id === myId ? myScore() : { ...s, earned: s.earned + s.rate * since, race: inRace ? s.race + s.rate * since : s.race }))
    .sort((a, b) => (inRace ? b.race - a.race : b.earned - a.earned));
  const medals = ['🥇', '🥈', '🥉'];
  let head = `Room <b>${esc(roomCode)}</b> · ${rowsNow.length}/${MAX_PLAYERS}`;
  if (inRace) {
    const left = Math.max(0, Math.ceil((race!.endsAt - performance.now()) / 1000));
    head = `🏁 Candy Race · <b>${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</b> left`;
  }
  el.innerHTML = `<div class="room">${head}</div><ol>${rowsNow
    .map(
      (s, i) =>
        `<li class="${s.id === myId ? 'me' : ''}"><span class="rank">${medals[i] ?? i + 1}</span><span class="who">${esc(s.name)}${s.id === myId ? ' (you)' : ''}</span><span class="score">🪙 ${fmt(inRace ? s.race : s.earned)}</span></li>`,
    )
    .join('')}</ol>`;
}

// ---------------------------------------------------------------------------
// Friends card
// ---------------------------------------------------------------------------
const joinUrl = (code: string) => `${location.origin}${location.pathname}?join=${code}`;

function friendsCard() {
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  const close = () => wrap.remove();
  wrap.addEventListener('click', (e) => e.target === wrap && close());
  const draw = () => {
    if (inRoom()) {
      wrap.innerHTML = `<div class="card">
        <button class="x" type="button" aria-label="Close">✕</button>
        <h2>Playing with friends</h2>
        <p>Friends open <b>${esc(location.host)}</b> on their own phone or computer, tap <b>Join a friend</b>, and type:</p>
        <p class="bigcode">${esc(roomCode)}</p>
        <button class="secondary share" type="button">Share link</button>
        ${room ? `<button class="primary race" type="button" ${racing() ? 'disabled' : ''}>${racing() ? '🏁 Race is on!' : '🏁 Start a 3-minute Candy Race'}</button>` : ''}
        <p class="small">Up to ${MAX_PLAYERS} factories. When anyone catches a ⭐, everyone gets a Sugar Rush.</p>
        <button class="ghost leave" type="button">Leave and play solo</button>
      </div>`;
      $('.share', wrap).addEventListener('click', async () => {
        const url = joinUrl(roomCode);
        try {
          if (navigator.share) await navigator.share({ title: 'Candy Factory', text: `Build candy with me! Code ${roomCode}`, url });
          else {
            await navigator.clipboard.writeText(url);
            toast('Link copied!');
          }
        } catch {
          // share sheet closed
        }
      });
      wrap.querySelector('.race')?.addEventListener('click', () => {
        startRaceAsHost();
        close();
      });
      $('.leave', wrap).addEventListener('click', () => {
        leaveRoom();
        close();
      });
    } else {
      wrap.innerHTML = `<div class="card">
        <button class="x" type="button" aria-label="Close">✕</button>
        <h2>Play with friends</h2>
        <p>Up to ${MAX_PLAYERS} factories, each on their own device. Race to make the most candy!</p>
        <button class="primary host" type="button">Make a room</button>
        <form class="join"><input maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters" aria-label="Room code" /><button type="submit">Join</button></form>
        <p class="err" hidden></p>
      </div>`;
      const err = $('.err', wrap);
      const fail = (e: unknown) => {
        err.hidden = false;
        err.textContent = `${(e as Error).message || 'Could not connect'}. Check the internet and try again.`;
      };
      $('.host', wrap).addEventListener('click', async (e) => {
        (e.currentTarget as HTMLButtonElement).disabled = true;
        (e.currentTarget as HTMLButtonElement).textContent = 'Making a room…';
        try {
          await hostRoom();
          draw();
        } catch (x) {
          fail(x);
        }
      });
      wireJoinForm($('form', wrap), fail, draw);
    }
    $('.x', wrap).addEventListener('click', close);
  };
  draw();
  document.body.append(wrap);
}

function wireJoinForm(form: HTMLFormElement, fail: (e: unknown) => void, done: () => void) {
  const input = $<HTMLInputElement>('input', form);
  const btn = $<HTMLButtonElement>('button', form);
  input.addEventListener('input', () => (input.value = cleanCode(input.value)));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = cleanCode(input.value);
    if (code.length !== 4) return;
    btn.disabled = true;
    btn.textContent = '…';
    try {
      await joinGame(code);
      done();
    } catch (x) {
      fail(x);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Join';
    }
  });
}

$('.friends-btn').addEventListener('click', friendsCard);

// ---------------------------------------------------------------------------
// Title screen
// ---------------------------------------------------------------------------
const title = document.createElement('div');
title.id = 'title';
title.className = 'title';
title.innerHTML = `
  <div class="logo" aria-hidden="true"><span>🏭</span><span>🍭</span><span>🍬</span></div>
  <h1>Candy<br/>Factory</h1>
  <p class="tag">Build machines. Make candy. Faster and faster!</p>
  <label class="name">Name your factory <input maxlength="20" autocomplete="off" /></label>
  <button class="primary solo" type="button">🍬 Play</button>
  <button class="secondary withfriends" type="button">👥 Play with friends</button>
  <form class="join"><input maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters" aria-label="Friend's room code" /><button type="submit">Join a friend</button></form>
  <p class="err" hidden></p>`;
document.body.append(title);
const nameInput = $<HTMLInputElement>('.name input', title);
nameInput.value = myName;
nameInput.addEventListener('input', () => setName(nameInput.value));
const titleErr = $('.err', title);

let started = false;
function startGame() {
  setName(nameInput.value);
  title.hidden = true;
  scene.layout();
  if (started) return;
  started = true;
  gameStarted();
  if (loaded.awayEarned >= 1) toast(`🏭 Your machines made 🪙 ${fmt(loaded.awayEarned)} while you were away!`);
}

$('.solo', title).addEventListener('click', startGame);
$('.withfriends', title).addEventListener('click', async (e) => {
  const b = e.currentTarget as HTMLButtonElement;
  b.disabled = true;
  b.textContent = 'Making a room…';
  try {
    startGame();
    await hostRoom();
    friendsCard();
  } catch (x) {
    title.hidden = false;
    titleErr.hidden = false;
    titleErr.textContent = `${(x as Error).message || 'Could not make a room'}. Check the internet and try again.`;
  } finally {
    b.disabled = false;
    b.textContent = '👥 Play with friends';
  }
});
const titleJoin = $<HTMLFormElement>('form', title);
titleJoin.addEventListener('submit', () => setName(nameInput.value), { capture: true });
wireJoinForm(
  titleJoin,
  (x) => {
    titleErr.hidden = false;
    titleErr.textContent = `${(x as Error).message || 'Could not join'}. Check the code and try again.`;
  },
  () => {
    startGame();
    history.replaceState(null, '', location.pathname + location.search.replace(/([?&])join=[^&]*&?/, '$1').replace(/[?&]$/, ''));
  },
);
const linkCode = cleanCode(new URLSearchParams(location.search).get('join') ?? '');
if (linkCode.length === 4) $<HTMLInputElement>('input', titleJoin).value = linkCode;

// ---------------------------------------------------------------------------
// Loop
// ---------------------------------------------------------------------------
const rushEl = $('#rush');
refresh();
let last = performance.now();
let lastUi = 0;
let lastNet = 0;
function frame(now: number) {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (started) {
    run(dt, true);
    maybeGolden(now);
  }
  const rush = rushMult();
  const sold = scene.step(dt, rush, factory.levels, rush);
  if (sold) earn(factory, sold);
  scene.draw(factory.levels, factory.coins, rush > 1, factory.town);
  if (racing() && now >= race!.endsAt) finishMyRace();
  if (now - lastUi > 100) {
    lastUi = now;
    refresh();
    rushEl.hidden = rush === 1;
    if (rush > 1) rushEl.textContent = `⭐ SUGAR RUSH 3× · ${Math.ceil((rushUntil - now) / 1000)}s`;
    if (inRoom()) renderBoard();
    if (started) paintOrder(now);
  }
  if (now - lastNet > 1000) {
    lastNet = now;
    if (room) sendBoard();
    sendMe();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Machines keep running in a hidden tab too (requestAnimationFrame stops there).
setInterval(() => {
  if (!document.hidden || !started) return;
  const now = performance.now();
  run(Math.min(5, (now - last) / 1000), false);
  last = now;
  if (racing() && now >= race!.endsAt) finishMyRace();
  if (room) sendBoard();
  sendMe();
}, 1000);

// Sell whatever is still on the belt when the tab hides, so nothing is lost.
function sellBelt() {
  let n = 0;
  for (const c of scene.candies) n += c.value;
  scene.candies = scene.candies.filter((c) => c.golden);
  earn(factory, n);
}
const persist = () => save(factory);
setInterval(persist, 2000);
addEventListener('pagehide', () => {
  sellBelt();
  persist();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) sellBelt();
  persist();
});

// For checking the game from a script.
Object.assign(window, { __factory: () => factory, __scene: scene });

// every emoji on the page becomes a painting
realize();
