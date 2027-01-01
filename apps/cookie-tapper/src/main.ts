import './style.css';
import { realize, surfaces } from './icons';
import { cookieHtml, rollingPinHtml } from './art';
import {
  bake, buyHelper, buyTapUpgrade, fmt, fmtRate, helperCost, load, owned, perSecond, perTap, reset, save, tap,
  tapUpgradeCost, visibleHelpers, boostOf, isSecretName, BOOSTS, HELPERS,
  canMove, catchGolden, frenzy, goalBoost, helperRate, inFrenzy, moveTown, newGoals, nextDouble, town, GOALS, TOWNS, TOWN_BOOST, type Bakery, type Helper,
} from './game';
import { gameStarted } from './lab';
import { cleanCode, joinRoom, openRoom, type Link, type Room } from './net';

// ---------------------------------------------------------------------------
// Bakery state
// ---------------------------------------------------------------------------
const loaded = load();
let bakery: Bakery = loaded.bakery;

const NAME_KEY = 'cookie-tapper:name';
function savedName(): string {
  try {
    const n = localStorage.getItem(NAME_KEY);
    if (n) return n;
  } catch {
    // no storage
  }
  const words = ['Sunny', 'Happy', 'Golden', 'Crunchy', 'Cozy', 'Sparkly', 'Jolly', 'Toasty'];
  return `${words[Math.floor(Math.random() * words.length)]} Bakery`;
}
let myName = savedName();
function setName(n: string) {
  myName = n.trim().slice(0, 20) || myName;
  if (!isSecretName(myName) && bakery.boost !== 1) {
    bakery.boost = 1;
    showBoost();
  }
  const el = document.querySelector('#bakery-name');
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
    <a class="home" href="https://rog.trom.dev/" aria-label="Back to ROG games">🏠</a>
    <div class="count">
      <button class="bakery-name" id="bakery-name" type="button" aria-label="Rename your bakery"></button>
      <div><b id="cookies">0</b> <span>cookies</span></div>
      <small id="rates"></small>
      <span class="boost-badge" id="boost-badge" hidden></span>
    </div>
    <button class="friends-btn" type="button" aria-label="Play with friends">👥<span id="friend-count"></span></button>
  </header>
  <section class="board" id="board" hidden></section>
  <main class="play">
    <div class="stage">
      <div class="glow"></div>
      <button class="cookie" id="cookie" type="button" aria-label="Tap the cookie">${cookieHtml()}</button>
      <button class="town" id="town" type="button"><b id="town-name"></b><span class="town-bar"><i id="town-fill"></i></span><small id="town-what"></small></button>
      <p class="frenzy" id="frenzy" hidden></p>
      <p class="hint">Tap the cookie! (or press <kbd>space</kbd>)</p>
    </div>
    <aside class="shop">
      <h2>Upgrades</h2>
      <button class="item tapup" id="tapup" type="button">
        <span class="icon">👆</span>
        <span class="text"><b>Double Tap</b><small id="tapup-what"></small></span>
        <span class="price" id="tapup-price"></span>
      </button>
      <h2>Helpers <small>bake cookies for you</small></h2>
      <div id="helpers"></div>
      <h2>Goals <small id="goals-done"></small></h2>
      <div id="goals"></div>
      <button class="reset" id="reset" type="button">Start a new bakery</button>
    </aside>
  </main>
  <div class="toasts" id="toasts"></div>`;

const cookieBtn = $<HTMLButtonElement>('#cookie');
const stage = $<HTMLDivElement>('.stage');

function toast(text: string) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 3200);
}

// ---------------------------------------------------------------------------
// Tapping
// ---------------------------------------------------------------------------
function popAt(x: number, y: number, text: string) {
  const r = stage.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'pop';
  el.textContent = text;
  el.style.left = `${x - r.left}px`;
  el.style.top = `${y - r.top}px`;
  stage.append(el);
  setTimeout(() => el.remove(), 900);
  for (let i = 0; i < 4; i++) {
    const c = document.createElement('div');
    c.className = 'crumb';
    c.style.left = `${x - r.left}px`;
    c.style.top = `${y - r.top}px`;
    const a = Math.random() * Math.PI * 2;
    const d = 40 + Math.random() * 50;
    c.style.setProperty('--dx', `${Math.cos(a) * d}px`);
    c.style.setProperty('--dy', `${Math.sin(a) * d + 30}px`);
    stage.append(c);
    setTimeout(() => c.remove(), 700);
  }
}

function doTap(x: number, y: number) {
  const n = tap(bakery);
  popAt(x, y, `+${fmt(n)}`);
  cookieBtn.classList.remove('squish');
  void cookieBtn.offsetWidth; // restart the squish animation
  cookieBtn.classList.add('squish');
  refresh();
}

// Every finger, mouse button or pen press counts, so two-finger tapping is twice as fast.
cookieBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  doTap(e.clientX, e.clientY);
});
cookieBtn.addEventListener('contextmenu', (e) => e.preventDefault());

const centerTap = () => {
  const r = cookieBtn.getBoundingClientRect();
  doTap(r.left + r.width * (0.3 + Math.random() * 0.4), r.top + r.height * (0.3 + Math.random() * 0.4));
};

const typing = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement;

document.addEventListener('keydown', (e) => {
  if (typing(e.target) || !$('#title').hidden) return;
  if (e.code === 'Space' || (e.code === 'Enter' && e.target === cookieBtn)) {
    e.preventDefault();
    if (!e.repeat) centerTap();
  }
});

// ---------------------------------------------------------------------------
// Shop
// ---------------------------------------------------------------------------
const helperRows = new Map<string, HTMLButtonElement>();
const iconHtml = (h: Helper) => (h.icon === 'pin' ? rollingPinHtml() : h.icon);

$('#tapup').addEventListener('click', () => {
  if (buyTapUpgrade(bakery)) {
    toast(`👆 Each tap now makes ${fmt(perTap(bakery))} cookies!`);
    refresh();
  }
});

function helperRow(h: Helper): HTMLButtonElement {
  let row = helperRows.get(h.id);
  if (row) return row;
  row = document.createElement('button');
  row.type = 'button';
  row.className = 'item';
  row.innerHTML = `<span class="icon"></span><span class="text"><b></b><small></small></span><span class="price"></span><span class="owned"></span>`;
  row.addEventListener('click', () => {
    if (row!.classList.contains('mystery')) return;
    if (buyHelper(bakery, h)) refresh();
  });
  helperRows.set(h.id, row);
  return row;
}

let lastShopKey = '';
function refreshShop() {
  const list = visibleHelpers(bakery);
  const key = list.map((v) => `${v.helper.id}${v.mystery ? '?' : ''}`).join();
  if (key !== lastShopKey) {
    lastShopKey = key;
    const box = $('#helpers');
    box.replaceChildren(...list.map((v) => helperRow(v.helper)));
    for (const { helper, mystery } of list) {
      const row = helperRow(helper);
      row.classList.toggle('mystery', mystery);
      $('.icon', row).innerHTML = mystery ? '❔' : iconHtml(helper);
      $('b', row).textContent = mystery ? '???' : helper.name;
    }
  }
  for (const { helper, mystery } of list) {
    const row = helperRow(helper);
    const cost = helperCost(bakery, helper);
    const each = helperRate(bakery, helper);
    const at = nextDouble(bakery, helper);
    const more = owned(bakery, helper) && at ? ` Doubles at ${at}!` : '';
    $('small', row).textContent = mystery ? 'Keep baking to find out!' : `${helper.blurb} +${fmtRate(each)}/sec each.${more}`;
    $('.price', row).textContent = `🍪 ${fmt(cost)}`;
    const n = owned(bakery, helper);
    $('.owned', row).textContent = n ? String(n) : '';
    row.disabled = mystery || bakery.cookies < cost;
  }
  const up = $<HTMLButtonElement>('#tapup');
  const cost = tapUpgradeCost(bakery);
  $('#tapup-what').textContent = `Each tap makes ${fmt(perTap(bakery))} → ${fmt(perTap(bakery) * 2)} cookies`;
  $('#tapup-price').textContent = `🍪 ${fmt(cost)}`;
  up.disabled = bakery.cookies < cost;
}

function refresh() {
  $('#cookies').textContent = fmt(bakery.cookies);
  $('#rates').textContent = `${fmtRate(perSecond(bakery))} per second · ${fmt(perTap(bakery))} per tap`;
  refreshShop();
  refreshTown();
}

// ---------------------------------------------------------------------------
// Towns and goals
// ---------------------------------------------------------------------------
function refreshTown() {
  const t = town(bakery);
  const next = TOWNS[bakery.town + 1];
  const ready = canMove(bakery);
  $('#town-name').textContent = `${t.icon} ${t.name}`;
  $('#town').classList.toggle('ready', ready);
  $('#town-fill').style.width = next ? `${Math.min(100, (bakery.townBaked / t.goal) * 100)}%` : '100%';
  $('#town-what').textContent = !next ? 'The last town. Bake forever!' : ready ? `Tap to move to ${next.name}!` : `${fmt(bakery.townBaked)} / ${fmt(t.goal)} for the next town`;
  const f = $('#frenzy');
  f.hidden = !inFrenzy();
  if (!f.hidden) f.textContent = `✨ Cookie frenzy! ${frenzy.times}× for ${Math.ceil((frenzy.until - Date.now()) / 1000)}`;
}

function townCard() {
  const next = TOWNS[bakery.town + 1];
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  const ready = canMove(bakery);
  wrap.innerHTML = `<div class="card">
    <button class="x" type="button" aria-label="Close">✕</button>
    <h2>${ready && next ? `Move to ${next.name}?` : 'Your cookie trip'}</h2>
    <ol class="towns">${TOWNS.map((t, i) => `<li class="${i < bakery.town ? 'done' : i === bakery.town ? 'here' : ''}">${i <= bakery.town + 1 ? `${t.icon} ${t.name}` : '🔒 ???'}</li>`).join('')}</ol>
    <p>${next ? `In the next town you start a new shop, and all your baking counts <b>${TOWN_BOOST}× more</b>. Your goals stay.` : 'You have opened a shop in every town!'}</p>
    ${ready && next ? '<button class="primary go" type="button">Move!</button>' : ''}
  </div>`;
  const close = () => wrap.remove();
  $('.x', wrap).addEventListener('click', close);
  wrap.addEventListener('click', (e) => e.target === wrap && close());
  wrap.querySelector('.go')?.addEventListener('click', () => {
    if (!moveTown(bakery)) return;
    close();
    lastShopKey = '';
    toast(`${town(bakery).icon} Welcome to ${town(bakery).name}! Baking counts ${TOWN_BOOST}× more.`);
    refresh();
    save(bakery);
  });
  document.body.append(wrap);
}
$('#town').addEventListener('click', townCard);

let goalKey = '';
function refreshGoals() {
  const got = newGoals(bakery);
  // An old bakery can reach a lot of them at once.
  if (got.length > 2) toast(`🏆 ${got.length} goals reached! Everything bakes ${got.length * 5}% faster.`);
  else for (const g of got) toast(`🏆 ${g.name}! Everything bakes 5% faster.`);
  // The next goal of each sort is enough to look at.
  const seen = new Set<string>();
  const open = GOALS.filter((g) => {
    const sort = g.id.replace(/\d.*$/, '');
    if (bakery.goals.includes(g.id) || seen.has(sort)) return false;
    seen.add(sort);
    return true;
  });
  const key = open.map((g) => `${g.id}:${Math.floor((g.got(bakery) / g.need) * 50)}`).join();
  if (key === goalKey) return;
  goalKey = key;
  $('#goals-done').textContent = `${bakery.goals.length}/${GOALS.length} · ${goalBoost(bakery).toFixed(2)}× baking`;
  $('#goals').innerHTML = open
    .map((g) => `<div class="goal"><b>${g.name}</b><small>${fmt(g.got(bakery))} / ${fmt(g.need)}</small><span class="town-bar"><i style="width:${Math.min(100, (g.got(bakery) / g.need) * 100)}%"></i></span></div>`)
    .join('') || '<p>🏆 You reached every goal!</p>';
}

// ---------------------------------------------------------------------------
// Golden cookies: one floats by now and then. Tap it fast!
// ---------------------------------------------------------------------------
let goldenAt = 35;
function goldenTick(dt: number) {
  goldenAt -= dt;
  if (goldenAt > 0 || document.querySelector('.golden')) return;
  goldenAt = 60 + Math.random() * 70;
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'golden';
  el.setAttribute('aria-label', 'Golden cookie');
  el.innerHTML = cookieHtml();
  el.style.left = `${12 + Math.random() * 70}%`;
  el.style.top = `${20 + Math.random() * 50}%`;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    el.remove();
    const pile = catchGolden(bakery);
    popAt(e.clientX, e.clientY, pile ? `+${fmt(pile)}` : `${frenzy.times}×!`);
    toast(pile ? `✨ Golden cookie! +${fmt(pile)} cookies` : `✨ Cookie frenzy! Everything counts ${frenzy.times}× for ${frenzy.seconds} seconds!`);
    refresh();
  });
  stage.append(el);
  setTimeout(() => el.remove(), 11_000);
}

$('#reset').addEventListener('click', () => {
  if (!confirm('Start a brand new bakery? All your cookies and helpers will be gone.')) return;
  bakery = reset();
  lastShopKey = '';
  showBoost();
  refresh();
});

// ---------------------------------------------------------------------------
// Bakery name, and the secret: a bakery named "Roger" can pick a 10x, 100x or 1,000x boost.
// ---------------------------------------------------------------------------
function showBoost() {
  const b = boostOf(bakery);
  document.body.classList.toggle('boosted', b > 1);
  const badge = document.querySelector<HTMLElement>('#boost-badge');
  if (badge) {
    badge.hidden = b === 1;
    badge.textContent = `✨ ${b.toLocaleString('en-US')}×`;
  }
}

/** Fills `box` with the secret boost buttons while `name()` is Roger, and hides it otherwise. */
function secretPicker(box: HTMLElement, name: () => string) {
  const draw = () => {
    box.hidden = !isSecretName(name());
    if (box.hidden) return;
    box.innerHTML = `<p>🤫 Hi Roger! Want a boost?</p><div class="boosts">${BOOSTS.map(
      (n) => `<button type="button" data-n="${n}" class="${boostOf(bakery) === n ? 'on' : ''}">${n === 1 ? 'Normal' : `${n.toLocaleString('en-US')}×`}</button>`,
    ).join('')}</div>`;
    box.querySelectorAll<HTMLButtonElement>('button').forEach((btn) =>
      btn.addEventListener('click', () => {
        bakery.boost = Number(btn.dataset.n);
        showBoost();
        refresh();
        draw();
      }),
    );
  };
  draw();
  return draw;
}

function renameCard() {
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  wrap.innerHTML = `<div class="card">
    <button class="x" type="button" aria-label="Close">✕</button>
    <h2>Name your bakery</h2>
    <form class="rename"><input maxlength="20" autocomplete="off" aria-label="Bakery name" /><button type="submit">Save</button></form>
    <div class="secret" hidden></div>
  </div>`;
  const input = $<HTMLInputElement>('input', wrap);
  input.value = myName;
  const close = () => wrap.remove();
  const redraw = secretPicker($('.secret', wrap), () => input.value);
  input.addEventListener('input', () => {
    setName(input.value);
    redraw();
  });
  $('form', wrap).addEventListener('submit', (e) => {
    e.preventDefault();
    setName(input.value);
    if (!isSecretName(myName)) close();
  });
  $('.x', wrap).addEventListener('click', close);
  wrap.addEventListener('click', (e) => e.target === wrap && close());
  document.body.append(wrap);
  input.focus();
}

$('#bakery-name').textContent = myName;
$('#bakery-name').addEventListener('click', renameCard);

// ---------------------------------------------------------------------------
// Friends: one device hosts a room, up to 7 more join with its code. Everyone keeps
// their own bakery; the host shares a scoreboard of everyone's cookies.
// ---------------------------------------------------------------------------
const MAX_PLAYERS = 8;

interface Score {
  id: string;
  name: string;
  baked: number;
  cps: number;
}
type ToHost = { t: 'me'; name: string; baked: number; cps: number };
type ToGuest = { t: 'board'; you: string; code: string; players: Score[] } | { t: 'full' } | { t: 'bye' };

let room: Room | null = null;
let hostLinks = new Map<string, { link: Link; score: Score }>();
let guestLink: Link | null = null;
let roomCode = '';
let myId = 'host';
let board: Score[] = [];
let boardAt = 0;

const myScore = (): Score => ({ id: myId, name: myName, baked: bakery.baked, cps: perSecond(bakery) });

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
    const entry = { link, score: { id, name: 'Friend', baked: 0, cps: 0 } };
    hostLinks.set(id, entry);
    link.onMessage((raw) => {
      const m = raw as ToHost;
      if (m?.t !== 'me') return;
      const fresh = entry.score.name === 'Friend' && entry.score.baked === 0;
      entry.score = { id, name: String(m.name).slice(0, 20), baked: Number(m.baked) || 0, cps: Number(m.cps) || 0 };
      if (fresh) {
        toast(`👋 ${entry.score.name} joined!`);
        sendBoard();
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
  for (const [id, { link }] of hostLinks) link.send({ t: 'board', you: id, code: roomCode, players: board } satisfies ToGuest);
  renderBoard();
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
      renderBoard();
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
    toast("Your friends' game ended. Your bakery is still here!");
    leaveRoom(false);
  });
  sendMe();
}

function sendMe() {
  guestLink?.send({ t: 'me', name: myName, baked: bakery.baked, cps: perSecond(bakery) } satisfies ToHost);
}

function leaveRoom(say = true) {
  for (const { link } of hostLinks.values()) {
    link.send({ t: 'bye' } satisfies ToGuest);
    link.close();
  }
  hostLinks = new Map();
  room?.close();
  room = null;
  const g = guestLink;
  guestLink = null;
  g?.close();
  roomCode = '';
  myId = 'host';
  board = [];
  renderBoard();
  if (say) toast("You left. You're baking solo now.");
}

addEventListener('pagehide', () => {
  for (const { link } of hostLinks.values()) link.send({ t: 'bye' } satisfies ToGuest);
});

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
  const rows = board
    .map((s) => (s.id === myId ? myScore() : { ...s, baked: s.baked + s.cps * since }))
    .sort((a, b) => b.baked - a.baked);
  const medals = ['🥇', '🥈', '🥉'];
  el.innerHTML = `<div class="room">Room <b>${esc(roomCode)}</b> · ${rows.length}/${MAX_PLAYERS}</div><ol>${rows
    .map(
      (s, i) =>
        `<li class="${s.id === myId ? 'me' : ''}"><span class="rank">${medals[i] ?? i + 1}</span><span class="who">${esc(s.name)}${s.id === myId ? ' (you)' : ''}</span><span class="score">🍪 ${fmt(s.baked)}</span></li>`,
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
        <button class="primary share" type="button">Share link</button>
        <p class="small">Up to ${MAX_PLAYERS} bakers. Everyone has their own bakery; the scoreboard shows who has baked the most.</p>
        <button class="ghost leave" type="button">Leave and play solo</button>
      </div>`;
      $('.share', wrap).addEventListener('click', async () => {
        const url = joinUrl(roomCode);
        try {
          if (navigator.share) await navigator.share({ title: 'Cookie Tapper', text: `Bake with me! Code ${roomCode}`, url });
          else {
            await navigator.clipboard.writeText(url);
            toast('Link copied!');
          }
        } catch {
          // share sheet closed
        }
      });
      $('.leave', wrap).addEventListener('click', () => {
        leaveRoom();
        close();
      });
    } else {
      wrap.innerHTML = `<div class="card">
        <button class="x" type="button" aria-label="Close">✕</button>
        <h2>Play with friends</h2>
        <p>Up to ${MAX_PLAYERS} bakers, each on their own device. See who bakes the most!</p>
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
  <div class="logo-cookie">${cookieHtml()}</div>
  <h1>Cookie<br/>Tapper</h1>
  <label class="name">Name your bakery <input maxlength="20" autocomplete="off" /></label>
  <div class="secret" hidden></div>
  <button class="primary solo" type="button">🍪 Play</button>
  <button class="secondary withfriends" type="button">👥 Play with friends</button>
  <form class="join"><input maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters" aria-label="Friend's room code" /><button type="submit">Join a friend</button></form>
  <p class="err" hidden></p>`;
document.body.append(title);
const nameInput = $<HTMLInputElement>('.name input', title);
nameInput.value = myName;
const redrawTitleSecret = secretPicker($('.secret', title), () => nameInput.value);
nameInput.addEventListener('input', () => {
  setName(nameInput.value);
  redrawTitleSecret();
});
const titleErr = $('.err', title);

let started = false;
function startGame() {
  setName(nameInput.value);
  title.hidden = true;
  if (started) return;
  started = true;
  gameStarted();
  if (loaded.awayBaked >= 1) toast(`🧑‍🍳 Your helpers baked ${fmt(loaded.awayBaked)} cookies while you were away!`);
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
// Before joining, take whatever name is typed.
titleJoin.addEventListener('submit', () => setName(nameInput.value), { capture: true });

const linkCode = cleanCode(new URLSearchParams(location.search).get('join') ?? '');
if (linkCode.length === 4) $<HTMLInputElement>('input', titleJoin).value = linkCode;

// ---------------------------------------------------------------------------
// Loop
// ---------------------------------------------------------------------------
showBoost();
refresh();
let last = performance.now();
let lastUi = 0;
let lastNet = 0;
function frame(now: number) {
  const dt = Math.min(1, (now - last) / 1000);
  last = now;
  if (started) {
    bake(bakery, dt);
    goldenTick(dt);
  }
  if (now - lastUi > 100) {
    lastUi = now;
    refresh();
    refreshGoals();
    if (inRoom()) renderBoard();
  }
  if (now - lastNet > 1000) {
    lastNet = now;
    if (room) sendBoard();
    sendMe();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Helpers keep baking in the background tab too (requestAnimationFrame stops there).
setInterval(() => {
  if (document.hidden && started) {
    bake(bakery, 1);
    last = performance.now();
  }
}, 1000);

const persist = () => save(bakery);
setInterval(persist, 2000);
addEventListener('pagehide', persist);
document.addEventListener('visibilitychange', persist);

// For checking the game from a script.
(window as unknown as { __bakery: () => Bakery }).__bakery = () => bakery;
(window as unknown as { __golden: () => void }).__golden = () => (goldenAt = 0);

surfaces({ wood: ['wood', '#a8733f'], dark: ['wood', '#6d4426'], cloth: ['cloth', '#e6d2ae'], paper: ['snow', '#f6ead2'], marble: ['snow', '#ece6da'] });
realize();
