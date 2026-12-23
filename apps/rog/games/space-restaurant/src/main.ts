import './style.css';
import { alienName, alienPicture, type Mood } from './art';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';
import {
  isGala, PLANET_DAYS, planetOf, PLANETS, shiftSeconds,
  burnAfter, cookResult, cookTime, DISH, ING, load, MAX_PLAYERS, menuFor, newOn, newShift, save, shelfFor, ShiftHost,
  SPECIALS, STATION, STATIONS, UPGRADES, type Customer, type Dish, type HostEvent, type Player, type Shift, type StationId,
} from './game';
import { gameFinished, gameStarted } from './lab';
import { cleanCode, joinRoom, openRoom, type Link, type Room } from './net';
import { painting, realize, surfaces, urlOf } from '../../../shared/icons';
import { planet } from '../../../shared/real';

surfaces({ hull: ['metal', '#5a5f78'], dark: ['metal', '#2e3040'], steel: ['metal', '#aeb6c4'], moon: ['moon', '#8a8698'] });
function showPlanet(name: string, [color, kind, ring]: (typeof PLANETS)[number]['look'], id = color) {
  document.documentElement.style.setProperty(`--m-${name}`, `url(${urlOf(`${name}${id}`, () => painting(256, (c) => planet(c, 0, 0, ring ? 26 : 44, color, kind, ring)))})`);
}
showPlanet('moonlet', ['#6aa8a4', 'moon']);

const $ = <T extends HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;
const htmlCache = new WeakMap<HTMLElement, string>();
/** Sets innerHTML only when it changed, so a tap in progress isn't lost to a redraw. */
function setHtml(el: HTMLElement, html: string) {
  if (htmlCache.get(el) === html) return;
  htmlCache.set(el, html);
  el.innerHTML = html;
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------------------------------------------------------------------------
// Saved progress and name
// ---------------------------------------------------------------------------
const progress = load();
const persist = () => save(progress);

const NAME_KEY = 'space-restaurant:name';
function savedName(): string {
  try {
    const n = localStorage.getItem(NAME_KEY);
    if (n) return n;
  } catch {
    // no storage
  }
  const words = ['Captain', 'Chef', 'Cosmo', 'Astro', 'Nova', 'Rocket', 'Comet', 'Zippy'];
  return `${words[Math.floor(Math.random() * words.length)]} ${Math.floor(Math.random() * 90 + 10)}`;
}
let myName = savedName();
function setName(n: string) {
  myName = n.trim().slice(0, 16) || myName;
  try {
    localStorage.setItem(NAME_KEY, myName);
  } catch {
    // fine
  }
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
document.querySelector('#app')!.innerHTML = `
  <header class="bar">
    <a class="btn home" href="https://rog.trom.dev/" aria-label="Back to ROG games">🏠</a>
    <div class="info">
      <div class="day" id="day">Day 1</div>
      <div class="stats"><span id="clock">2:00</span> · 🪙 <b id="coins">0</b>/<span id="goal">0</span></div>
      <div class="goalbar"><i id="goalfill"></i></div>
    </div>
    <button class="btn" id="book" type="button" aria-label="Recipe book">📖</button>
    <button class="btn" id="friends" type="button" aria-label="Play with friends">👥<span id="friend-count"></span></button>
    <button class="btn" id="mute" type="button" aria-label="Sound on or off"></button>
  </header>
  <section class="counter" id="counter"></section>
  <section class="kitchen">
    <div class="stations" id="stations"></div>
    <div class="hands">
      <div class="tray" id="tray" aria-label="Your tray"></div>
      <button class="trash" id="trash" type="button" aria-label="Throw away">🗑️</button>
      <div class="plate" id="plate" aria-label="Your plate"></div>
    </div>
    <div class="shelf" id="shelf"></div>
  </section>
  <div class="toasts" id="toasts"></div>`;

function toast(text: string, cls = '') {
  const el = document.createElement('div');
  el.className = `toast ${cls}`;
  el.textContent = text;
  $('#toasts').append(el);
  while ($('#toasts').children.length > 3) $('#toasts').firstElementChild!.remove();
  setTimeout(() => el.remove(), 2600);
}

function popAt(target: HTMLElement, text: string, cls = '') {
  const r = target.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = `pop ${cls}`;
  el.textContent = text;
  el.style.left = `${r.left + r.width / 2}px`;
  el.style.top = `${r.top + r.height / 3}px`;
  document.body.append(el);
  setTimeout(() => el.remove(), 1000);
}

const muteBtn = $<HTMLButtonElement>('#mute');
const drawMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
drawMute();
muteBtn.addEventListener('click', () => {
  setMuted(!isMuted());
  drawMute();
});
document.addEventListener('pointerdown', unlockAudio, { capture: true });

// ---------------------------------------------------------------------------
// The shift: run here (solo or hosting) or copied from the host (guest)
// ---------------------------------------------------------------------------
let myId = 'host';
let host: ShiftHost | null = new ShiftHost(progress.day, [{ id: 'host', name: myName, served: 0, coins: 0 }]);
let guestShift: Shift | null = null;
const shift = (): Shift => host?.s ?? guestShift ?? newShift(1, []);

// ---------------------------------------------------------------------------
// My kitchen (every player has their own stations, tray and plate)
// ---------------------------------------------------------------------------
interface Pot {
  items: string[];
  t: number;
  state: 'empty' | 'cooking' | 'ready' | 'burnt';
  dish: string;
}
const emptyPot = (): Pot => ({ items: [], t: 0, state: 'empty', dish: '' });
const pots: Record<StationId, Pot> = { zap: emptyPot(), boil: emptyPot(), freeze: emptyPot() };
let tray: string[] = [];
let hand: string | null = null;
let handPending = false;

function resetKitchen() {
  for (const s of STATIONS) pots[s.id] = emptyPot();
  tray = [];
  hand = null;
  handPending = false;
  drawKitchen();
}

const playing = () => shift().phase === 'shift';

// Shelf
let shelfDay = 0;
function drawShelf() {
  const day = shift().day;
  if (day === shelfDay) return;
  shelfDay = day;
  const box = $('#shelf');
  box.replaceChildren(
    ...shelfFor(day).map((ing) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ing';
      b.innerHTML = `<span class="e">${ing.emoji}</span><small>${esc(ing.name)}</small>`;
      b.addEventListener('click', () => addToTray(ing.id, b));
      return b;
    }),
  );
}

function addToTray(id: string, btn: HTMLElement) {
  if (!playing()) return;
  if (tray.length >= 3) {
    shake($('#tray'));
    toast('Your tray holds 3 things. Put it in a station or throw it away.');
    return;
  }
  tray.push(id);
  sfx.pick();
  btn.classList.remove('bop');
  void btn.offsetWidth;
  btn.classList.add('bop');
  drawKitchen();
}

function shake(el: HTMLElement) {
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}

// Stations
const stationBtns = new Map<StationId, HTMLButtonElement>();
for (const s of STATIONS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `station st-${s.id}`;
  b.innerHTML = `<span class="sname">${s.emoji} ${esc(s.name)}</span><span class="pot"></span><span class="bar"><i></i></span>`;
  b.addEventListener('click', () => tapStation(s.id));
  stationBtns.set(s.id, b);
  $('#stations').append(b);
}

function tapStation(id: StationId) {
  if (!playing()) return;
  const pot = pots[id];
  const btn = stationBtns.get(id)!;
  if (pot.state === 'empty') {
    if (!tray.length) {
      shake(btn);
      toast('Tap some ingredients first, then tap a station to cook them.');
      return;
    }
    pots[id] = { items: tray, t: 0, state: 'cooking', dish: cookResult(id, tray) };
    tray = [];
    sfx.zap();
  } else if (pot.state === 'cooking') {
    shake(btn);
    return;
  } else {
    if (hand) {
      shake($('#plate'));
      toast('Your plate is full! Serve it or throw it away first.');
      return;
    }
    hand = pot.state === 'burnt' ? 'burnt' : pot.dish;
    pots[id] = emptyPot();
    sfx.pick();
  }
  drawKitchen();
}

$('#trash').addEventListener('click', () => {
  if (handPending) return;
  if (hand) hand = null;
  else if (tray.length) tray = [];
  else return;
  sfx.trash();
  drawKitchen();
});
$('#tray').addEventListener('click', () => {
  if (tray.length) {
    tray.pop();
    sfx.drop();
    drawKitchen();
  }
});

function cookKitchen(dt: number) {
  const s = shift();
  if (s.phase !== 'shift') return;
  const lv = progress.lv;
  for (const st of STATIONS) {
    const pot = pots[st.id];
    if (pot.state === 'cooking') {
      pot.t += dt;
      if (pot.t >= cookTime(st.id, lv, shift().day)) {
        pot.state = 'ready';
        pot.t = 0;
        sfx.ding();
      }
    } else if (pot.state === 'ready') {
      pot.t += dt;
      if (pot.t >= burnAfter(lv, shift().day)) {
        pot.state = 'burnt';
        pot.t = 0;
        sfx.burn();
      }
    }
  }
}

const dishFace = (id: string) => DISH.get(id)?.emoji ?? '❓';

function drawKitchen() {
  const lv = progress.lv;
  for (const st of STATIONS) {
    const pot = pots[st.id];
    const b = stationBtns.get(st.id)!;
    b.dataset.state = pot.state;
    const potEl = $('.pot', b);
    const bar = $<HTMLElement>('.bar i', b);
    let pct = 0;
    let warn = false;
    if (pot.state === 'empty') setHtml(potEl, `<small>${tray.length ? 'Tap to cook' : 'empty'}</small>`);
    else if (pot.state === 'cooking') {
      setHtml(potEl, pot.items.map((i) => ING.get(i)!.emoji).join(''));
      pct = pot.t / cookTime(st.id, lv, shift().day);
    } else if (pot.state === 'ready') {
      setHtml(potEl, `<span class="big">${dishFace(pot.dish)}</span>`);
      pct = 1 - pot.t / burnAfter(lv, shift().day);
      warn = pot.t > burnAfter(lv, shift().day) - 3;
    } else setHtml(potEl, `<span class="big">⚫</span><small>burnt!</small>`);
    bar.style.width = `${Math.round(pct * 100)}%`;
    b.classList.toggle('warn', warn);
  }
  const trayEl = $('#tray');
  setHtml(trayEl, [0, 1, 2].map((i) => `<span class="slot">${tray[i] ? ING.get(tray[i])!.emoji : ''}</span>`).join(''));
  const plate = $('#plate');
  const d = hand ? DISH.get(hand) : null;
  plate.classList.toggle('full', !!hand);
  plate.classList.toggle('pending', handPending);
  setHtml(plate, d ? `<span class="big">${d.emoji}</span><small>${esc(d.name)}</small>` : `<span class="big dim">🍽️</span><small>Your plate</small>`);
}

// ---------------------------------------------------------------------------
// The counter (shared customers)
// ---------------------------------------------------------------------------
const seatEls: HTMLDivElement[] = [];
const custEls = new Map<number, HTMLButtonElement>();
const goneServed = new Set<number>();

function moodOf(c: Customer): Mood {
  if (c.mad > 0) return 'mad';
  const f = c.left / c.max;
  return f > 0.6 ? 'happy' : f > 0.3 ? 'ok' : 'grumpy';
}

function recipeHtml(dishId: string) {
  const d = DISH.get(dishId)!;
  if (d.id === 'goop') return '<small>any mix-up!</small>';
  if (d.id === 'burnt') return '<small>burn it!</small>';
  return `<small>${d.items.map((i) => ING.get(i)!.emoji).join('')}→${STATION.get(d.station!)!.emoji}</small>`;
}

function drawCounter() {
  const s = shift();
  const box = $('#counter');
  box.classList.toggle('rows2', s.seats > 4);
  box.style.setProperty('--cols', String(s.seats <= 4 ? s.seats : Math.ceil(s.seats / 2)));
  while (seatEls.length < s.seats) {
    const seat = document.createElement('div');
    seat.className = 'seat';
    seat.innerHTML = '<span class="stool"></span>';
    seatEls.push(seat);
  }
  if (box.children.length !== s.seats) box.replaceChildren(...seatEls.slice(0, s.seats));
  const here = new Set(s.customers.map((c) => c.id));
  for (const [id, el] of custEls) {
    if (here.has(id)) continue;
    custEls.delete(id);
    el.classList.add(goneServed.has(id) ? 'leaving-happy' : 'leaving-sad');
    el.disabled = true;
    setTimeout(() => el.remove(), 700);
  }
  for (const c of s.customers) {
    let el = custEls.get(c.id);
    if (!el) {
      el = document.createElement('button');
      el.type = 'button';
      el.className = `alien arriving${c.vip ? ' vip' : ''}`;
      el.dataset.mood = '';
      el.innerHTML = `<span class="bubble"><span class="want">${dishFace(c.dish)}</span>${recipeHtml(c.dish)}</span><span class="body"></span><span class="aname">${c.vip ? '⭐ ' : ''}${esc(alienName(c.look))}</span><span class="patience"><i></i></span>`;
      const cid = c.id;
      el.addEventListener('click', () => serveTo(cid, el!));
      custEls.set(c.id, el);
      (seatEls[c.seat] ?? seatEls[0]).append(el);
    }
    const mood = moodOf(c);
    if (el.dataset.mood !== mood) {
      el.dataset.mood = mood;
      $('.body', el).innerHTML = alienPicture(c.look, mood);
    }
    const f = Math.max(0, c.left / c.max);
    const bar = $<HTMLElement>('.patience i', el);
    bar.style.width = `${Math.round(f * 100)}%`;
    bar.style.background = f > 0.6 ? '#5ee07a' : f > 0.3 ? '#ffd23f' : '#ff5a5a';
    el.classList.toggle('match', !!hand && hand === c.dish);
  }
}

function serveTo(cid: number, el: HTMLElement) {
  if (!playing()) return;
  const c = shift().customers.find((c) => c.id === cid);
  if (!c) return;
  if (!hand || handPending) {
    const d = DISH.get(c.dish)!;
    toast(
      SPECIALS.has(d.id)
        ? d.id === 'goop'
          ? `${alienName(c.look)} wants Mystery Goop: cook any mix that isn't a recipe!`
          : `${alienName(c.look)} wants a Burnt Blob: leave food on a station until it burns!`
        : `${alienName(c.look)} wants ${d.name}: ${d.items.map((i) => ING.get(i)!.name).join(' + ')} in the ${STATION.get(d.station!)!.name}.`,
    );
    shake(el);
    return;
  }
  const dish = hand;
  if (host) {
    const r = host.serve(myId, cid, dish, progress.lv.tips);
    if (!r) return;
    hand = null;
    onServed({ t: 'served', cid, by: myId, name: myName, dish, ok: r.ok, pay: r.pay });
    broadcast({ t: 'served', cid, by: myId, name: myName, dish, ok: r.ok, pay: r.pay });
    sendState();
  } else if (guestLink) {
    handPending = true;
    guestLink.send({ t: 'serve', cid, dish, tip: progress.lv.tips } satisfies ToHost);
    // If the host never answers (the customer just left), give the plate back.
    const was = dish;
    setTimeout(() => {
      if (handPending && hand === was) {
        handPending = false;
        drawKitchen();
      }
    }, 2500);
  }
  drawKitchen();
}

type Served = { t: 'served'; cid: number; by: string; name: string; dish: string; ok: boolean; pay: number };

function onServed(m: Served) {
  const el = custEls.get(m.cid);
  const mine = m.by === myId;
  if (mine) {
    handPending = false;
    if (m.ok) {
      hand = null;
      progress.wallet += m.pay;
      persist();
    } else {
      hand = null;
    }
    drawKitchen();
  }
  if (m.ok) {
    goneServed.add(m.cid);
    if (el) popAt(el, `+${m.pay} 🪙`, 'coin');
    if (mine) sfx.coins();
    else toast(`${m.name} served ${DISH.get(m.dish)?.name ?? 'food'}!`);
  } else {
    if (el) popAt(el, 'Yuck! 🤢', 'bad');
    if (mine) {
      sfx.wrong();
      toast("That's not what they ordered! They're grumpy now.", 'bad');
    }
  }
}

function onHostEvent(e: HostEvent) {
  if (e.t === 'arrive') sfx.arrive();
  else if (e.t === 'walk') {
    sfx.walk();
    const el = custEls.get(e.cid);
    if (el) popAt(el, 'Hmph! 💨', 'bad');
  } else if (e.t === 'end') {
    resetKitchen();
    if (e.won) sfx.win();
    else sfx.lose();
    gameFinished(e.won ? 'win' : 'loss', shift().coins);
    if (host && e.won) {
      progress.day = shift().day + 1;
      progress.best = Math.max(progress.best, progress.day);
      persist();
    }
    drawPanel();
  }
}

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------
let shownPlanet = '';
function drawHeader() {
  const s = shift();
  const pl = planetOf(s.day);
  if (shownPlanet !== pl.name) {
    shownPlanet = pl.name;
    showPlanet('planet', pl.look);
  }
  $('#day').textContent = `Day ${s.day} · ${pl.name}`;
  const t = Math.ceil(s.time);
  const clock = $('#clock');
  clock.textContent = `⏱ ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  clock.classList.toggle('hurry', s.phase === 'shift' && t <= 15);
  $('#coins').textContent = String(s.coins);
  $('#goal').textContent = String(s.goal);
  const fill = $<HTMLElement>('#goalfill');
  fill.style.width = `${Math.min(100, (s.coins / Math.max(1, s.goal)) * 100)}%`;
  fill.classList.toggle('done', s.coins >= s.goal);
  $('#friend-count').textContent = inRoom() ? String(s.players.length) : '';
}

// ---------------------------------------------------------------------------
// Friends: one device hosts (runs the customers), up to 7 more join with the code.
// Everyone cooks in their own kitchen and serves the same customers.
// ---------------------------------------------------------------------------
type ToHost = { t: 'hi'; name: string } | { t: 'serve'; cid: number; dish: string; tip: number };
type ToGuest =
  | { t: 'state'; you: string; code: string; s: Shift }
  | Served
  | { t: 'ev'; e: HostEvent }
  | { t: 'full' }
  | { t: 'bye' };

let room: Room | null = null;
let roomCode = '';
let links = new Map<string, Link>();
let guestLink: Link | null = null;
const inRoom = () => !!room || !!guestLink;

function broadcast(m: ToGuest) {
  for (const l of links.values()) l.send(m);
}
function sendState() {
  if (!host) return;
  for (const [id, l] of links) l.send({ t: 'state', you: id, code: roomCode, s: host.s } satisfies ToGuest);
}

function players(): Player[] {
  return host?.s.players ?? [];
}

async function hostRoom() {
  if (room || guestLink) return;
  if (!host) host = new ShiftHost(progress.day, [{ id: 'host', name: myName, served: 0, coins: 0 }]);
  room = await openRoom();
  roomCode = room.code;
  let next = 2;
  room.onLink((link) => {
    if (!host || players().length >= MAX_PLAYERS) {
      link.send({ t: 'full' } satisfies ToGuest);
      setTimeout(() => link.close(), 500);
      return;
    }
    const id = `p${next++}`;
    links.set(id, link);
    let joined = false;
    link.onMessage((raw) => {
      const m = raw as ToHost;
      if (!host) return;
      if (m?.t === 'hi') {
        const name = String(m.name).slice(0, 16) || 'Chef';
        const ps = players().filter((p) => p.id !== id);
        const old = players().find((p) => p.id === id);
        host.setPlayers([...ps, { id, name, served: old?.served ?? 0, coins: old?.coins ?? 0 }]);
        if (!joined) toast(`👋 ${name} joined the kitchen!`);
        joined = true;
        sendState();
        drawPanel();
      } else if (m?.t === 'serve') {
        const p = players().find((p) => p.id === id);
        const r = host.serve(id, Number(m.cid), String(m.dish), Number(m.tip) || 0);
        if (!r) {
          link.send({ t: 'served', cid: Number(m.cid), by: id, name: p?.name ?? '', dish: '', ok: false, pay: 0 } satisfies ToGuest);
          return;
        }
        const msg: Served = { t: 'served', cid: Number(m.cid), by: id, name: p?.name ?? 'A friend', dish: String(m.dish), ok: r.ok, pay: r.pay };
        onServed(msg);
        broadcast(msg);
        sendState();
      }
    });
    link.onClose(() => {
      if (!links.delete(id) || !host) return;
      const p = players().find((p) => p.id === id);
      host.setPlayers(players().filter((p) => p.id !== id));
      if (p) toast(`${p.name} left.`);
      sendState();
      drawPanel();
    });
  });
  drawPanel();
}

async function joinGame(code: string) {
  leaveRoom(false);
  const link = await joinRoom(code);
  guestLink = link;
  roomCode = code;
  host = null;
  myId = '';
  link.onMessage((raw) => {
    const m = raw as ToGuest;
    if (m.t === 'state') {
      const before = guestShift?.phase;
      myId = m.you;
      roomCode = m.code;
      guestShift = m.s;
      if (m.s.phase === 'shift' && before !== 'shift') {
        resetKitchen();
        gameStarted();
        drawPanel();
      } else if (m.s.phase !== before) drawPanel();
      else if (m.s.phase !== 'shift') drawPanel(true);
    } else if (m.t === 'served') {
      if (m.by === myId && !m.dish) {
        // The customer was already gone: keep the plate.
        handPending = false;
        drawKitchen();
      } else onServed(m);
    } else if (m.t === 'ev') onHostEvent(m.e);
    else if (m.t === 'full') {
      toast(`That kitchen already has ${MAX_PLAYERS} chefs.`, 'bad');
      leaveRoom(false);
    } else if (m.t === 'bye') link.close();
  });
  link.onClose(() => {
    if (guestLink !== link) return;
    guestLink = null;
    toast("Your friend's restaurant closed. You're cooking solo now.");
    leaveRoom(false);
  });
  link.send({ t: 'hi', name: myName } satisfies ToHost);
}

function leaveRoom(say = true) {
  broadcast({ t: 'bye' });
  for (const l of links.values()) l.close();
  links = new Map();
  room?.close();
  room = null;
  const g = guestLink;
  guestLink = null;
  g?.close();
  roomCode = '';
  if (!host) {
    // Back to my own restaurant.
    myId = 'host';
    guestShift = null;
    host = new ShiftHost(progress.day, [{ id: 'host', name: myName, served: 0, coins: 0 }]);
    resetKitchen();
  } else {
    host.setPlayers(players().filter((p) => p.id === 'host'));
  }
  drawPanel();
  if (say) toast("You left. You're cooking solo now.");
}

addEventListener('pagehide', () => broadcast({ t: 'bye' }));

const joinUrl = (code: string) => `${location.origin}${location.pathname}?join=${code}`;

async function shareCode() {
  const url = joinUrl(roomCode);
  try {
    if (navigator.share) await navigator.share({ title: 'Space Restaurant', text: `Cook with me! Code ${roomCode}`, url });
    else {
      await navigator.clipboard.writeText(url);
      toast('Link copied!');
    }
  } catch {
    // share sheet closed
  }
}

function modal(html: string): { wrap: HTMLDivElement; close: () => void } {
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  wrap.innerHTML = `<div class="card"><button class="x" type="button" aria-label="Close">✕</button>${html}</div>`;
  const close = () => wrap.remove();
  wrap.addEventListener('click', (e) => e.target === wrap && close());
  $('.x', wrap).addEventListener('click', close);
  document.body.append(wrap);
  return { wrap, close };
}

function friendsCard() {
  if (inRoom()) {
    const { wrap, close } = modal(`
      <h2>Playing with friends</h2>
      <p>Friends open <b>${esc(location.host)}</b> on their own phone or computer, tap <b>Join a friend</b>, and type:</p>
      <p class="bigcode">${esc(roomCode)}</p>
      <button class="primary share" type="button">Share link</button>
      <p class="small">Up to ${MAX_PLAYERS} chefs. Everyone cooks in their own kitchen and serves the same aliens. Hit the goal together!</p>
      <button class="ghost leave" type="button">Leave and play solo</button>`);
    $('.share', wrap).addEventListener('click', shareCode);
    $('.leave', wrap).addEventListener('click', () => {
      leaveRoom();
      close();
    });
    return;
  }
  const { wrap, close } = modal(`
    <h2>Play with friends</h2>
    <p>Up to ${MAX_PLAYERS} chefs, each on their own device. Cook together and feed the whole galaxy!</p>
    <button class="primary host" type="button">Make a room</button>
    <form class="join"><input maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters" aria-label="Room code" /><button type="submit">Join</button></form>
    <p class="err" hidden></p>`);
  const err = $('.err', wrap);
  const fail = (e: unknown) => {
    err.hidden = false;
    err.textContent = `${(e as Error).message || 'Could not connect'}. Check the internet and try again.`;
  };
  $('.host', wrap).addEventListener('click', async (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    b.disabled = true;
    b.textContent = 'Making a room…';
    try {
      await hostRoom();
      close();
      friendsCard();
    } catch (x) {
      fail(x);
      b.disabled = false;
      b.textContent = 'Make a room';
    }
  });
  wireJoinForm($('form', wrap), fail, close);
}
$('#friends').addEventListener('click', friendsCard);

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

// ---------------------------------------------------------------------------
// Recipe book
// ---------------------------------------------------------------------------
function recipeRows(dishes: Dish[]) {
  return dishes
    .map((d) => {
      const how =
        d.id === 'goop'
          ? 'Cook any mix that isn\'t a recipe'
          : d.id === 'burnt'
            ? 'Leave food on a station until it burns'
            : `${d.items.map((i) => `${ING.get(i)!.emoji} ${esc(ING.get(i)!.name)}`).join(' + ')} → ${STATION.get(d.station!)!.emoji} ${esc(STATION.get(d.station!)!.name)}`;
      return `<li><span class="e">${d.emoji}</span><span><b>${esc(d.name)}</b> <span class="price">🪙${d.price}</span><br/><small>${how}</small></span></li>`;
    })
    .join('');
}

function bookCard() {
  const day = shift().day;
  const specials = [...DISH.values()].filter((d) => SPECIALS.has(d.id) && d.day <= day);
  modal(`<h2>📖 Recipe book</h2><ul class="recipes">${recipeRows([...menuFor(day), ...specials])}</ul>
    <p class="small">Tap ingredients, then tap a station. When it dings, tap it to put the food on your plate, then tap the alien who ordered it. Don't let it burn!</p>`);
}
$('#book').addEventListener('click', bookCard);

// ---------------------------------------------------------------------------
// Between shifts: lobby / results, with the upgrade shop
// ---------------------------------------------------------------------------
const panel = document.createElement('div');
panel.className = 'panel';
panel.hidden = true;
document.body.append(panel);

function shopHtml() {
  return `<h3>Upgrades <small>your coins: 🪙 <b>${progress.wallet}</b></small></h3><div class="shop">${UPGRADES.map((u) => {
    const lv = progress.lv[u.id];
    const cost = u.costs[lv];
    return `<button type="button" class="up" data-id="${u.id}" ${cost === undefined || progress.wallet < cost ? 'disabled' : ''}>
      <span class="e">${u.emoji}</span><span class="t"><b>${esc(u.name)}</b> <small>${'★'.repeat(lv)}${'☆'.repeat(u.costs.length - lv)}</small><br/><small>${esc(u.what)}</small></span>
      <span class="price">${cost === undefined ? 'MAX' : `🪙 ${cost}`}</span></button>`;
  }).join('')}</div>`;
}

function playersHtml(s: Shift) {
  if (s.players.length < 2) return '';
  const rows = [...s.players].sort((a, b) => b.coins - a.coins);
  return `<ul class="chefs">${rows
    .map((p) => `<li class="${p.id === myId ? 'me' : ''}"><b>${esc(p.name)}${p.id === myId ? ' (you)' : ''}</b><span>🍽️ ${p.served} · 🪙 ${p.coins}</span></li>`)
    .join('')}</ul>`;
}

function menuNews(day: number) {
  const fresh = newOn(day);
  if (!fresh.length) return '';
  return `<div class="news"><b>New on the menu!</b><ul class="recipes">${recipeRows(fresh)}</ul></div>`;
}

/** Where the ship lands next, and when famous guests come. */
function planetNews(day: number) {
  const pl = planetOf(day);
  const landing = day > 1 && (day - 1) % PLANET_DAYS === 0;
  const bits = [];
  if (landing) bits.push(`<b>🚀 Landing on ${pl.name}!</b><br/>${pl.note}`);
  else if (day > PLANET_DAYS) bits.push(`<b>${pl.name}:</b> ${pl.note}`);
  if (isGala(day)) bits.push('<b>⭐ Famous guests today!</b> They pay three times as much, but do not like to wait.');
  return bits.length ? `<div class="news"><p>${bits.join('<br/>')}</p></div>` : '';
}

let panelKey = '';
function drawPanel(soft = false) {
  const s = shift();
  if (s.phase === 'shift' || !$('#title').hidden) {
    panel.hidden = true;
    panelKey = '';
    return;
  }
  const amHost = !!host;
  const key = JSON.stringify([s.phase, s.day, s.won, s.players, progress.wallet, progress.lv, roomCode, amHost]);
  if (soft && key === panelKey) return;
  panelKey = key;
  panel.hidden = false;
  const nextDay = s.phase === 'done' && s.won ? s.day + 1 : s.day;
  let head: string;
  if (s.phase === 'lobby') {
    head = `<h2>🛸 Day ${s.day}</h2><p>Hungry aliens are landing! Earn <b>🪙 ${s.goal}</b> in ${Math.floor(shiftSeconds(s.day) / 60)}${shiftSeconds(s.day) % 60 ? '½' : ''} minutes${s.players.length > 1 ? ' as a team' : ''}.</p>${planetNews(s.day)}${menuNews(s.day)}`;
  } else {
    head = s.won
      ? `<h2>⭐ Day ${s.day} done!</h2><p class="big">🪙 ${s.coins} / ${s.goal}</p><p>You fed ${s.served} alien${s.served === 1 ? '' : 's'}${s.lost ? ` · ${s.lost} left hungry` : ''}.</p>`
      : `<h2>😵 Not quite!</h2><p class="big">🪙 ${s.coins} / ${s.goal}</p><p>You fed ${s.served} alien${s.served === 1 ? '' : 's'}${s.lost ? ` · ${s.lost} left hungry` : ''}. Try again!</p>`;
  }
  const roomHtml = inRoom()
    ? `<p class="roomline">Room <b class="code">${esc(roomCode)}</b> · ${s.players.length}/${MAX_PLAYERS} chefs <button type="button" class="link share">Share</button></p>`
    : `<button type="button" class="link invite">👥 Invite friends</button>`;
  const go = amHost
    ? `<button type="button" class="primary go">${s.phase === 'lobby' ? '▶ Start shift' : s.won ? `▶ Day ${nextDay}` : `↻ Try Day ${s.day} again`}</button>`
    : `<p class="wait">Waiting for the host to start…</p>`;
  panel.innerHTML = `<div class="card">${head}${s.phase === 'done' && s.won ? planetNews(nextDay) + menuNews(nextDay) : ''}${playersHtml(s)}${roomHtml}${go}${shopHtml()}</div>`;
  panel.querySelector('.go')?.addEventListener('click', startShift);
  panel.querySelector('.share')?.addEventListener('click', shareCode);
  panel.querySelector('.invite')?.addEventListener('click', friendsCard);
  panel.querySelectorAll<HTMLButtonElement>('.up').forEach((b) =>
    b.addEventListener('click', () => {
      const u = UPGRADES.find((u) => u.id === b.dataset.id)!;
      const cost = u.costs[progress.lv[u.id]];
      if (cost === undefined || progress.wallet < cost) return;
      progress.wallet -= cost;
      progress.lv[u.id]++;
      persist();
      sfx.coins();
      toast(`${u.emoji} ${u.name} upgraded!`);
      drawPanel();
    }),
  );
}

function startShift() {
  if (!host) return;
  const s = host.s;
  const day = s.phase === 'done' && s.won ? s.day + 1 : s.day;
  host.s.players.forEach((p) => p.id === 'host' && (p.name = myName));
  host.start(day, progress.lv.stools);
  progress.day = day;
  persist();
  goneServed.clear();
  resetKitchen();
  gameStarted();
  sendState();
  drawPanel();
}

// ---------------------------------------------------------------------------
// Title screen
// ---------------------------------------------------------------------------
const title = document.createElement('div');
title.id = 'title';
title.className = 'title';
title.innerHTML = `
  <div class="logo">${alienPicture(4242, 'happy')}<span class="plate-logo">🍕</span></div>
  <h1>Space<br/>Restaurant</h1>
  <p class="tag">Cook weird alien food for hungry space customers!</p>
  <label class="name">Chef name <input maxlength="16" autocomplete="off" /></label>
  <button class="primary solo" type="button">🍳 Play (Day ${progress.day})</button>
  <button class="secondary withfriends" type="button">👥 Play with friends</button>
  <form class="join"><input maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters" aria-label="Friend's room code" /><button type="submit">Join a friend</button></form>
  <p class="err" hidden></p>`;
document.body.append(title);
const nameInput = $<HTMLInputElement>('.name input', title);
nameInput.value = myName;
nameInput.addEventListener('input', () => setName(nameInput.value));
const titleErr = $('.err', title);

function leaveTitle() {
  setName(nameInput.value);
  if (host) host.s.players.forEach((p) => p.id === 'host' && (p.name = myName));
  title.hidden = true;
  drawAll();
}

$('.solo', title).addEventListener('click', () => {
  leaveTitle();
  startShift();
});
$('.withfriends', title).addEventListener('click', async (e) => {
  const b = e.currentTarget as HTMLButtonElement;
  b.disabled = true;
  b.textContent = 'Making a room…';
  try {
    setName(nameInput.value);
    await hostRoom();
    leaveTitle();
  } catch (x) {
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
    leaveTitle();
    history.replaceState(null, '', location.pathname + location.search.replace(/([?&])join=[^&]*&?/, '$1').replace(/[?&]$/, ''));
  },
);
const linkCode = cleanCode(new URLSearchParams(location.search).get('join') ?? '');
if (linkCode.length === 4) $<HTMLInputElement>('input', titleJoin).value = linkCode;

// ---------------------------------------------------------------------------
// Loop
// ---------------------------------------------------------------------------
function drawAll() {
  drawShelf();
  drawHeader();
  drawCounter();
  drawKitchen();
  drawPanel(true);
}

let last = performance.now();
let lastNet = 0;
function step(now: number) {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (host) {
    for (const e of host.tick(dt)) {
      onHostEvent(e);
      broadcast({ t: 'ev', e });
      if (e.t !== 'arrive') sendState();
    }
  }
  cookKitchen(dt);
  if (host && links.size && now - lastNet > 200) {
    lastNet = now;
    sendState();
  }
}
function frame(now: number) {
  step(now);
  drawShelf();
  drawHeader();
  drawCounter();
  drawKitchen();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A hosting phone in a background tab still runs the shift for everyone (rAF stops there).
setInterval(() => {
  if (document.hidden) step(performance.now());
}, 250);

drawAll();

// For checking the game from a script.
(window as unknown as Record<string, unknown>).__sr = { shift, pots, progress, hand: () => hand };

// every emoji on the page becomes a painting
realize();
