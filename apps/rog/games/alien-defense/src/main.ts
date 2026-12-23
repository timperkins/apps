import { realize } from '../../../shared/icons';
import { Campaign } from '../../../shared/levels';
import './style.css';
import QRCode from 'qrcode';
import {
  Battle,
  CITY_MAX,
  KINDS,
  LEVELS,
  Phase,
  REPAIR_COST,
  W,
  clampX,
  levelOf,
  powerCost,
  towerCostAt,
  type Buy,
  type Snap,
} from './game';
import { View, type Who } from './view';
import { MAX_PLAYERS, cleanCode, joinRoom, openRoom, type Host, type Link } from './net';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';

// Screens and the room: solo, hosting (your device runs the battle), or joining a friend's room.
// Everyone defends the same city together.

const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#7ae15a', '#c77dff', '#ff9f1c', '#ff6fb5', '#2ee6c5'];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const screens = { title: $('title'), lobby: $('lobby'), results: $('results') };
function showScreen(which: keyof typeof screens | null) {
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== which;
}

// ---- you ----

const nameInput = $<HTMLInputElement>('name');
nameInput.value = localStorage.getItem('alien-defense-name') || '';
nameInput.addEventListener('input', () => localStorage.setItem('alien-defense-name', nameInput.value.trim()));
let myColor = localStorage.getItem('alien-defense-color') || COLORS[Math.floor(Math.random() * COLORS.length)];
const colorsEl = $('colors');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.background = c;
  b.setAttribute('aria-label', 'Pick this color');
  b.onclick = () => {
    myColor = c;
    localStorage.setItem('alien-defense-color', c);
    paintSwatches();
  };
  colorsEl.append(b);
}
function paintSwatches() {
  colorsEl.querySelectorAll<HTMLElement>('.swatch').forEach((b, i) => b.classList.toggle('on', COLORS[i] === myColor));
}
paintSwatches();
const myName = () => nameInput.value.trim().slice(0, 12) || 'Defender';

function showBest() {
  const w = Number(localStorage.getItem('alien-defense-best-wave') || 0);
  $('best').textContent = w ? `Your best endless defense: wave ${w}` : '';
}
showBest();
const campaign = new Campaign('alien-defense', LEVELS, $('solo'));
/** The city being defended (or last defended). */
let city = 0;

// ---- the room ----

type Mode = 'solo' | 'host' | 'guest';
type Result = [id: number, kills: number, earned: number];
let mode: Mode = 'solo';
let roster: Who[] = [];
let myId = 0;
let playing = false;
let battle: Battle | null = null;
let sendTimer = 0;
let overAt = 0;

const view = new View(canvas, id => roster.find(r => r.id === id));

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
  | { t: 'lobby'; roster: Who[]; playing: boolean }
  | { t: 'start'; level: number }
  | { t: 'x'; x: number }
  | { t: 'buy'; what: Buy }
  | { t: 'snap'; s: Snap }
  | { t: 'over'; wave: number; won: boolean; res: Result[] };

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
  city = campaign.pick;
  battle = new Battle([0], Math.random, LEVELS[city]);
  beginBattle();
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
    endBattleView();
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
      roster.push({ id, name: String(m.name || 'Defender').slice(0, 12), color });
      guests.set(id, link);
      link.send({ t: 'welcome', id } satisfies Msg);
      sendLobby();
      // a friend who joins mid-battle jumps right in
      if (playing && battle && battle.phase < Phase.Over) {
        battle.addGunner(id);
        link.send({ t: 'start', level: city } satisfies Msg);
      }
    } else if (id >= 0) fromGuest(id, m);
  });
  link.onClose(() => {
    if (id < 0) return;
    guests.delete(id);
    roster = roster.filter(r => r.id !== id);
    battle?.removeGunner(id);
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
  if (!battle) return;
  if (m.t === 'x') battle.setX(id, m.x);
  else if (m.t === 'buy' && (m.what === 'tower' || m.what === 'power' || m.what === 'repair')) battle.buy(id, m.what);
}

function startHostBattle() {
  if (mode !== 'host') return;
  city = campaign.pick;
  battle = new Battle(roster.map(r => r.id), Math.random, LEVELS[city]);
  sendAll({ t: 'start', level: city });
  beginBattle();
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
      city = levelOf(m.level);
      beginBattle();
      break;
    case 'snap':
      if (playing) view.setSnap(m.s);
      break;
    case 'over':
      if (playing) finish(m.wave, m.won, m.res);
      break;
  }
}

// ---- the battle ----

let targetX: number | null = null;
const keys = new Set<string>();
let last = 0;
let raf = 0;
let shownWave = -1;
let waveShownAt = 0;

function beginBattle() {
  playing = true;
  overAt = 0;
  view.reset();
  view.mood = LEVELS[city].mood ?? 'day';
  view.myId = myId;
  view.myX = W / 2;
  targetX = null;
  shownWave = -1;
  if (battle) {
    const g = battle.gunners.get(myId);
    if (g) view.myX = g.x;
    view.setSnap(battle.snapshot());
  }
  // for automated playtests: ?test puts the game on window
  if (new URLSearchParams(location.search).has('test')) Object.assign(window, { battle, view });
  showScreen(null);
  $('hud').hidden = false;
  $('shop').hidden = false;
  $('hint').hidden = false;
  clearInterval(sendTimer);
  sendTimer = window.setInterval(tick, 66);
  cancelAnimationFrame(raf);
  last = performance.now();
  raf = requestAnimationFrame(frame);
}

function frame(now: number) {
  if (!playing) return;
  if (!step(now)) return;
  view.bottomPad = $('shop').offsetHeight;
  view.draw(dt0);
  paintHud(now);
  raf = requestAnimationFrame(frame);
}

let dt0 = 0;
/** Moves everything on. False once the battle has ended. */
function step(now: number): boolean {
  const dt = Math.min(0.1, (now - last) / 1000);
  dt0 = dt;
  last = now;
  // move your cannon
  const dir = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
  if (dir) {
    targetX = null;
    view.myX = clampX(view.myX + dir * 300 * dt);
  } else if (targetX != null) {
    const d = targetX - view.myX,
      step = 560 * dt;
    view.myX = Math.abs(d) <= step ? targetX : view.myX + Math.sign(d) * step;
  }
  if (battle) {
    battle.setX(myId, view.myX);
    battle.step(dt);
    view.setSnap(battle.snapshot());
    if (battle.phase >= Phase.Over && !overAt) {
      overAt = now;
      if (battle.phase === Phase.Won) sfx.wave();
      else sfx.lose();
    }
    if (overAt && now - overAt > (battle.phase === Phase.Won ? 2600 : 1800)) {
      const res: Result[] = [...battle.gunners.values()].map(g => [g.id, g.kills, g.earned]);
      if (mode === 'host') sendAll({ t: 'over', wave: battle.wave, won: battle.phase === Phase.Won, res });
      finish(battle.wave, battle.phase === Phase.Won, res);
      if (mode === 'host') sendLobby();
      return false;
    }
  }
  return true;
}

/** Every 66 ms: guests send where their cannon is; the host sends the whole battle. */
function tick() {
  // a host whose tab is in the background gets no animation frames; keep the battle going for everyone
  if (battle && mode === 'host' && performance.now() - last > 250 && !step(performance.now())) return;
  if (mode === 'guest') hostLink?.send({ t: 'x', x: Math.round(view.myX) } satisfies Msg);
  else if (mode === 'host' && battle) sendAll({ t: 'snap', s: battle.snapshot() });
}

function myGunner(s: Snap) {
  for (let i = 0; i < s.g.length; i += 5)
    if (s.g[i] === myId) return { coins: s.g[i + 2], power: s.g[i + 3], kills: s.g[i + 4] };
  return null;
}

function towersOf(s: Snap) {
  const out: { x: number; owner: number; lvl: number }[] = [];
  for (let i = 0; i < s.tw.length; i += 5) out.push({ x: s.tw[i + 1], owner: s.tw[i + 2], lvl: s.tw[i + 3] });
  return out;
}

function paintHud(now: number) {
  const s = view.snap;
  if (!s) return;
  const me = myGunner(s);
  const coins = me?.coins ?? 0;
  $('city').textContent = String(s.city);
  const bar = $('city-bar');
  bar.style.width = `${(100 * s.city) / CITY_MAX}%`;
  bar.style.background = s.city > 50 ? '#5df07a' : s.city > 25 ? '#ffd23f' : '#ff5a5f';
  $('earth').classList.toggle('hot', s.city <= 25 && s.phase < Phase.Over);
  const { waves, boss } = LEVELS[city];
  $('wave').textContent = waves ? `${Math.max(1, s.wave)}/${waves}` : String(Math.max(1, s.wave));
  $('coins').textContent = String(coins);

  // the shop
  const tc = towerCostAt(towersOf(s), myId, view.myX);
  setShop('tower', tc ? (tc.upgrade ? '🗼 Upgrade' : '🗼 Tower') : '🗼 Max', tc?.cost ?? null, coins);
  const pc = me ? powerCost(me.power) : null;
  setShop('power', me && pc == null ? '⚡ Max' : `⚡ Power ${me ? me.power + 1 : ''}`, pc, coins);
  setShop('repair', '🛠 Fix city', s.city >= CITY_MAX ? null : REPAIR_COST, coins);

  // the banner
  if (s.wave !== shownWave) {
    shownWave = s.wave;
    waveShownAt = now;
  }
  const banner = $('banner');
  let html = '';
  if (s.phase === Phase.Over) html = 'The city has fallen!';
  else if (s.phase === Phase.Won) html = `City saved! 🎉<small>${LEVELS[city].name} is safe</small>`;
  else if (s.phase === Phase.Break)
    html =
      s.wave === 0
        ? `${LEVELS[city].name}<small>UFOs in ${s.brk}…</small>`
        : `Wave ${s.wave} beaten! 🎉<small>+${5 + 2 * s.wave} coins each · next wave in ${s.brk}</small>`;
  else if (now - waveShownAt < 1600) html = s.wave === waves ? `Last wave!<small>🛸 The ${KINDS[boss].name} is coming!</small>` : s.wave % 5 === 0 ? `Wave ${s.wave}<small>🛸 A boss is coming!</small>` : `Wave ${s.wave}`;
  banner.hidden = !html;
  if (banner.innerHTML !== html) banner.innerHTML = html;
  $('hint').hidden = s.wave > 1 || (s.wave === 1 && s.phase === Phase.Play && now - waveShownAt > 6000);
  $('hint').style.bottom = `${$('shop').offsetHeight + 54}px`;
}

function setShop(what: Buy, label: string, cost: number | null, coins: number) {
  const b = $<HTMLButtonElement>('buy-' + what);
  const w = b.querySelector('.what')!;
  if (w.textContent !== label) w.textContent = label;
  $('cost-' + what).textContent = cost == null ? '—' : `🪙 ${cost}`;
  b.disabled = cost == null;
  b.classList.toggle('ok', cost != null && coins >= cost);
}

function buy(what: Buy) {
  unlockAudio();
  if (!playing) return;
  if (battle) {
    if (battle.buy(myId, what)) sfx.buy();
    else sfx.no();
  } else {
    const ok = $('buy-' + what).classList.contains('ok');
    if (ok) {
      sfx.buy();
      hostLink?.send({ t: 'x', x: Math.round(view.myX) } satisfies Msg);
      hostLink?.send({ t: 'buy', what } satisfies Msg);
    } else sfx.no();
  }
}
for (const what of ['tower', 'power', 'repair'] as const) $('buy-' + what).onclick = () => buy(what);

function endBattleView() {
  playing = false;
  battle = null;
  cancelAnimationFrame(raf);
  clearInterval(sendTimer);
  $('hud').hidden = true;
  $('shop').hidden = true;
  $('banner').hidden = true;
  $('hint').hidden = true;
}

function finish(wave: number, won: boolean, res: Result[]) {
  endBattleView();
  const name = (id: number) => roster.find(r => r.id === id)?.name ?? 'Someone';
  const color = (id: number) => roster.find(r => r.id === id)?.color ?? '#888';
  const sorted = res.slice().sort((a, b) => b[1] - a[1]);
  const list = $('res-list');
  list.innerHTML = '';
  sorted.forEach(([id, kills, earned], i) => {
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
    what.textContent = `🛸 ${kills} · 🪙 ${earned}`;
    li.append(dot, who, what);
    list.append(li);
  });
  const reached = Math.max(1, wave);
  let best = '';
  if (mode === 'solo' && !LEVELS[city].waves) {
    const prev = Number(localStorage.getItem('alien-defense-best-wave') || 0);
    if (reached > prev) {
      localStorage.setItem('alien-defense-best-wave', String(reached));
      if (prev) best = ' New best!';
    }
  }
  const more = won && campaign.win(city);
  $('again').textContent = more ? '🛸 Next city' : '🛸 Play again';
  $('res-title').textContent = won ? 'City saved! 🎉' : 'The city has fallen! 🛸';
  if (won) $('res-sub').textContent = more ? `Next: ${LEVELS[city + 1].name}. ${LEVELS[city + 1].note}` : 'You saved every city on Earth!';
  else $('res-sub').textContent = `${mode === 'solo' ? 'You' : 'Your team'} held out until wave ${reached}.${best}`;
  msg(mode === 'guest' ? 'Waiting for the host to start the next battle…' : '', 'res-msg');
  $('again').hidden = mode === 'guest';
  $('to-lobby').hidden = mode !== 'host';
  showScreen('results');
  showBest();
}

$('again').onclick = () => {
  unlockAudio();
  if (mode === 'solo') $('solo').click();
  else if (mode === 'host') startHostBattle();
};
$('to-lobby').onclick = () => showLobby();
$('menu').onclick = () => {
  leaveRoom();
  showScreen('title');
};
$('quit').onclick = () => {
  if (mode === 'solo' && confirmQuit()) {
    endBattleView();
    showScreen('title');
  } else if (mode !== 'solo' && confirmQuit()) {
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
  if (isHost)
    msg(roster.length < 2 ? 'Waiting for friends. You can start alone too.' : `${roster.length} defenders ready.`, 'lobby-msg');
  else msg(on ? 'A battle is on. Jumping in…' : 'Waiting for the host to start…', 'lobby-msg');
}

$('start').onclick = () => {
  unlockAudio();
  startHostBattle();
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Alien Invasion Defense', text: 'Help me save Earth from the UFOs!', url });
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
  endBattleView();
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

function aim(e: PointerEvent) {
  targetX = clampX(view.toWorldX(e.clientX));
}
canvas.addEventListener('pointerdown', e => {
  unlockAudio();
  canvas.setPointerCapture(e.pointerId);
  aim(e);
});
canvas.addEventListener('pointermove', e => {
  if (e.buttons || e.pointerType === 'touch') aim(e);
});
const KEYS: Record<string, string> = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' };
addEventListener('keydown', e => {
  if (!playing || (e.target as HTMLElement)?.tagName === 'INPUT') return;
  if (KEYS[e.key]) {
    keys.add(KEYS[e.key]);
    e.preventDefault();
  } else if (e.key === '1') buy('tower');
  else if (e.key === '2') buy('power');
  else if (e.key === '3') buy('repair');
});
addEventListener('keyup', e => {
  if (KEYS[e.key]) keys.delete(KEYS[e.key]);
});
addEventListener('blur', () => keys.clear());

const muteBtn = $('mute');
const paintMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
paintMute();
muteBtn.onclick = () => {
  setMuted(!isMuted());
  paintMute();
};
// stop pinch-zoom on iPhones mid-battle
document.addEventListener('gesturestart', e => e.preventDefault());

// ?join=CODE links (from the QR code) join right away
const joinCode = new URLSearchParams(location.search).get('join');
if (joinCode) {
  $<HTMLInputElement>('code').value = cleanCode(joinCode);
  // someone new picks a name first; someone who's played before goes straight in
  if (localStorage.getItem('alien-defense-name')) void join(joinCode);
  else {
    msg('Type your name, pick a color, then tap Join.');
    nameInput.focus();
  }
}

realize();
