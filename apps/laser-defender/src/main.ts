import './style.css';
import { Game, NetIn, PLAYER_CSS, Player, Snapshot, UPGRADES, Upgrade } from './game';
import { Controller, DeviceId, Input, MenuAction } from './input';
import type { HostSession } from './online';
import type { HostLink } from './net/rtc';
import { gameFinished } from './lab';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const canvas = $<HTMLCanvasElement>('c');
const screens = ['title', 'pick', 'paused', 'over'] as const;
type Screen = (typeof screens)[number];
let screen: Screen | null = 'title';
let shownAt = 0;
function show(s: Screen | null) {
  screen = s;
  shownAt = performance.now();
  for (const id of screens) $(id).classList.toggle('show', id === s);
}

const input = new Input(canvas, $('stickL'), $('stickR'), $('tBolt'), $('tDash'), (code) => {
  if (code === 'KeyP' || code === 'Escape') pause();
  if (code === 'KeyM') toggleMute();
});
if (matchMedia('(pointer: coarse)').matches) {
  input.touch = true;
  document.body.classList.add('touch');
}

const game = new Game(canvas, input);
addEventListener('resize', () => game.resize());

const best = () => Number(localStorage.getItem('ld-best') || 0);
const showBest = () => {
  const b = best();
  $('bestText').textContent = b ? `Best score ${b.toLocaleString()}` : '';
};
showBest();

// ---------- Lobby: up to four players on one screen ----------
/**
 * Joined players in order. Player 1 is always the keyboard + mouse (or touch) player.
 * Online guests show up as `net:<their id>`.
 */
type Seat = DeviceId | `net:${string}`;
let roster: Seat[] = ['kb1'];
const isNet = (d: Seat): d is `net:${string}` => d.startsWith('net:');

// Online state: either hosting a room, joined to someone else's, or neither.
let hostSession: HostSession | null = null;
let guest: HostLink | null = null;
let guestCode = '';
let guestLobby: { names: string[]; you: number } = { names: [], you: -1 };

function deviceName(d: Seat) {
  if (isNet(d)) return 'Online player';
  if (d === 'kb1') return input.touch ? 'Touch' : 'Keyboard + mouse';
  if (d === 'kb2') return 'Arrow keys';
  return `Gamepad ${Number(d.slice(3)) + 1}`;
}

function renderLobby() {
  if (guest) return renderGuestLobby();
  input.kb2Joined = roster.includes('kb2');
  sendLobby();
  const box = $('lobby');
  box.innerHTML = '';
  for (let i = 0; i < 4; i++) {
    const d = roster[i];
    const el = document.createElement('div');
    el.className = 'slot' + (d ? ' in' : '');
    el.style.setProperty('--pc', PLAYER_CSS[i]);
    if (d) {
      el.innerHTML = `<b>P${i + 1}</b><span>${deviceName(d)}</span>`;
      if (i > 0) {
        const x = document.createElement('button');
        x.className = 'leave';
        x.textContent = '×';
        x.setAttribute('aria-label', `Remove player ${i + 1}`);
        x.addEventListener('click', () => leave(d));
        el.appendChild(x);
      }
    } else {
      el.innerHTML = `<b>P${i + 1}</b><span>${hostSession && input.touch ? 'Open' : 'Press A or Enter to join'}</span>`;
    }
    box.appendChild(el);
  }
  const pads = input.padCount();
  box.hidden = input.touch && !pads && roster.length === 1 && !hostSession;
  $('lobbyHint').textContent = hostSession
    ? `${roster.length} of 4 players. Start when everyone is in.`
    : roster.length > 1
    ? `${roster.length} players. Press A, Enter or Space again to start.`
    : input.touch && !pads
      ? 'Plug in a gamepad for co-op.'
      : `Co-op: up to 4 players. A second player can use the arrow keys, or plug in gamepads${pads ? ` (${pads} connected)` : ''}.`;
}

function join(d: Seat) {
  if (guest || roster.includes(d) || roster.length >= 4) return;
  roster.push(d);
  game.sfx.unlock();
  game.sfx.pickup();
  renderLobby();
}

function leave(d: Seat) {
  if (d === 'kb1') return;
  if (isNet(d) && hostSession) {
    const uid = d.slice(4);
    hostSession.ctl(uid, { t: 'kicked' });
    setTimeout(() => hostSession?.kick(uid), 300);
  }
  roster = roster.filter((r) => r !== d);
  renderLobby();
}
renderLobby();
addEventListener('gamepadconnected', renderLobby);
addEventListener('gamepaddisconnected', renderLobby);

function play() {
  if (guest) return;
  game.sfx.unlock();
  show(null);
  $('hud').hidden = false;
  input.reset();
  game.start(roster.map((d) => (isNet(d) ? null : input.controller(d as DeviceId))));
  roster.forEach((d, i) => {
    if (!isNet(d)) return;
    const p = game.players[i];
    p.net = { x: p.pos.x, z: p.pos.z, f: 0, ax: 0, az: 1, px: null, pz: null, fire: false, ml: 0, dashing: false, tp: p.tp, bolt: false, dash: false };
    hostSession?.ctl(d.slice(4), { t: 'start', n: roster.length, me: i, seed: game.seed });
  });
  buildHud();
}

function pause() {
  if (guest) {
    guest.ctl({ t: 'pause' });
    return;
  }
  if (game.state === 'play' || game.state === 'pause') {
    game.togglePause();
    show(game.state === 'pause' ? 'paused' : null);
  }
}

function quit() {
  if (guest) {
    leaveOnline();
    return;
  }
  toGuests({ t: 'title' });
  game.state = 'title';
  $('hud').hidden = true;
  showBest();
  renderLobby();
  show('title');
}

function toggleMute() {
  game.sfx.setMuted(!game.sfx.muted);
  $('muteBtn').textContent = game.sfx.muted ? '🔇' : '🔊';
}
$('muteBtn').textContent = game.sfx.muted ? '🔇' : '🔊';

$('playBtn').addEventListener('click', play);
$('againBtn').addEventListener('click', play);
$('resumeBtn').addEventListener('click', pause);
$('pauseBtn').addEventListener('click', pause);
$('muteBtn').addEventListener('click', toggleMute);
$('quitBtn').addEventListener('click', quit);
$('overQuitBtn').addEventListener('click', quit);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'play') pause();
});
// Any first touch unlocks audio on iOS.
addEventListener('touchstart', () => game.sfx.unlock(), { once: true });

// ---------- Upgrade cards ----------
let cardSel = 0;
function cardButtons() {
  return Array.from($('cards').querySelectorAll<HTMLButtonElement>('.card'));
}
function selectCard(i: number) {
  const cards = cardButtons();
  cardSel = (i + cards.length) % cards.length;
  cards.forEach((c, j) => c.classList.toggle('sel', j === cardSel));
}

game.onPick = (choices: Upgrade[]) => {
  const box = $('cards');
  box.innerHTML = '';
  choices.forEach((u, i) => {
    const b = document.createElement('button');
    b.className = 'card';
    const count = game.picked.filter((p) => p === u.id).length;
    b.innerHTML = `<span class="ico">${u.icon}</span><b>${u.name}</b><small>${u.desc}</small>${count ? `<span class="n">Have ${count}</span>` : ''}<em class="num">${i + 1}</em>`;
    b.addEventListener('click', () => {
      if (guest) {
        guest.ctl({ t: 'choose', id: u.id });
        return;
      }
      show(null);
      game.choose(u);
      toGuests({ t: 'picked', picked: game.picked });
    });
    box.appendChild(b);
  });
  $('pick').querySelector('.lead')!.textContent = game.solo ? 'Pick an upgrade' : 'Pick an upgrade for the whole team';
  selectCard(1);
  show('pick');
  toGuests({ t: 'pick', ids: choices.map((c) => c.id) });
};

// ---------- Menus from keyboard and gamepads ----------
function menu(device: DeviceId, action: MenuAction) {
  if (guest && screen === 'title') return;
  // A and Space also dash, so ignore presses that land just as a menu opens.
  if (screen && screen !== 'title' && performance.now() - shownAt < 600) return;
  if (screen === 'title' && game.state === 'title') {
    const joined = roster.includes(device);
    if (action === 'ok' || action === 'start') {
      if (joined) play();
      else if (action === 'start') { join(device); play(); }
      else join(device);
    } else if (action === 'back') leave(device);
  } else if (screen === 'pick') {
    const n = cardButtons().length;
    if (action === 'left') selectCard(cardSel - 1);
    else if (action === 'right') selectCard(cardSel + 1);
    else if (action === 'ok') cardButtons()[cardSel]?.click();
    else if (action === '1' || action === '2' || action === '3') {
      const i = Number(action) - 1;
      if (i < n) cardButtons()[i].click();
    }
  } else if (screen === 'paused') {
    if (action === 'start' || action === 'ok') pause();
    else if (action === 'back') quit();
  } else if (screen === 'over') {
    if (action === 'start' || action === 'ok') play();
    else if (action === 'back') quit();
  } else if (screen === null && game.state === 'play') {
    if (action === 'start') pause();
  }
}

let bannerTimer = 0;
game.onBanner = (text, sub) => {
  $('bannerText').textContent = text;
  $('bannerSub').textContent = sub ?? '';
  $('banner').classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => $('banner').classList.remove('show'), 1800);
  if (game.mode === 'host') toGuests({ t: 'banner', text, sub });
};

game.onGameOver = () => {
  if (game.mode === 'host') toGuests({ t: 'over', score: game.score, wave: game.wave, kills: game.kills });
  showOver();
};

function showOver() {
  gameFinished(undefined, game.score);
  $('overTitle').textContent = game.solo ? 'You fell' : 'Your squad fell';
  $('finalScore').textContent = game.score.toLocaleString();
  $('finalStats').textContent = `Wave ${game.wave} · ${game.kills} kills${game.solo ? '' : ` · ${game.players.length} players`}`;
  const b = best();
  $('finalBest').textContent = guest ? '' : game.score >= b && game.score > 0 ? 'New best score!' : `Best ${b.toLocaleString()}`;
  $('hud').hidden = true;
  show('over');
}

// ---------- HUD ----------
interface PanelEls {
  root: HTMLElement;
  hpFill: HTMLElement;
  hpText: HTMLElement;
  heatFill: HTMLElement;
  heatBar: HTMLElement;
  heatText: HTMLElement;
  bolt: HTMLElement;
  dash: HTMLElement;
  last: { hp: number; heat: number; alive: boolean; bolt: boolean; dash: boolean };
}
let panels: PanelEls[] = [];

function buildHud() {
  const box = $('pbars');
  box.innerHTML = '';
  document.body.classList.toggle('coop', !game.solo);
  panels = game.players.map((p, i) => {
    const root = document.createElement('div');
    root.className = 'pbar';
    root.style.setProperty('--pc', PLAYER_CSS[i]);
    root.innerHTML = `<b class="tag">P${i + 1}</b>
      <div class="bar hp"><i></i><span></span></div>
      <div class="bar heat"><i></i><span>LASER</span></div>
      <div class="mini"><span class="mb">⚡</span><span class="md">💨</span></div>`;
    box.appendChild(root);
    const [hpBar, heatBar] = Array.from(root.querySelectorAll<HTMLElement>('.bar'));
    return {
      root,
      hpFill: hpBar.querySelector('i')!, hpText: hpBar.querySelector('span')!,
      heatFill: heatBar.querySelector('i')!, heatBar, heatText: heatBar.querySelector('span')!,
      bolt: root.querySelector('.mb')!, dash: root.querySelector('.md')!,
      last: { hp: -1, heat: -1, alive: true, bolt: false, dash: false },
    };
  });
  last = { score: -1, wave: -1, left: -1, bolt: -1, dash: -1 };
}

const boltRing = $('boltRing'), dashRing = $('dashRing');
const boltAb = $('boltAbility'), dashAb = $('dashAbility'), tBolt = $('tBolt'), tDash = $('tDash');
const hurt = $('hurt');
const C = 100.5;
let last = { score: -1, wave: -1, left: -1, bolt: -1, dash: -1 };

function panel(p: Player, el: PanelEls) {
  const s = game.stats;
  const L = el.last;
  if (p.alive !== L.alive) {
    el.root.classList.toggle('down', !p.alive);
    L.alive = p.alive;
    L.hp = -1;
  }
  const hp = Math.ceil(p.hp);
  if (hp !== L.hp) {
    el.hpFill.style.transform = `scaleX(${p.hp / s.maxHp})`;
    el.hpText.textContent = p.alive ? `${hp} / ${s.maxHp}` : 'DOWN';
    L.hp = hp;
  }
  const heat = Math.round(p.heat);
  if (heat !== L.heat) {
    el.heatFill.style.transform = `scaleX(${p.heat / 100})`;
    el.heatBar.classList.toggle('hot', p.overheated);
    el.heatText.textContent = p.overheated ? 'OVERHEATED' : 'LASER';
    L.heat = heat;
  }
  const br = p.boltCd <= 0, dr = p.dashCd <= 0;
  if (br !== L.bolt) { el.bolt.classList.toggle('cool', !br); L.bolt = br; }
  if (dr !== L.dash) { el.dash.classList.toggle('cool', !dr); L.dash = dr; }
}

function hud() {
  const s = game.stats;
  game.players.forEach((p, i) => panels[i] && panel(p, panels[i]));
  if (game.score !== last.score) {
    $('scoreText').textContent = game.score.toLocaleString();
    last.score = game.score;
  }
  if (game.wave !== last.wave) {
    $('waveText').textContent = `Wave ${game.wave}`;
    last.wave = game.wave;
  }
  const left = game.remaining;
  if (left !== last.left) {
    $('leftText').textContent = left ? `${left} left` : '';
    last.left = left;
  }
  // The big ability buttons follow this device's own hero (player 1 unless joined online).
  const p1 = game.players[game.me] ?? game.players[0];
  const bf = Math.max(0, Math.min(1, 1 - p1.boltCd / s.boltCd));
  const bq = Math.round(bf * 50);
  if (bq !== last.bolt) {
    boltRing.style.strokeDashoffset = String(C * (1 - bf));
    const ready = bf >= 1;
    boltAb.classList.toggle('cool', !ready);
    boltAb.classList.toggle('ready', ready);
    tBolt.classList.toggle('cool', !ready);
    tBolt.classList.toggle('ready', ready);
    last.bolt = bq;
  }
  const df = Math.max(0, Math.min(1, 1 - p1.dashCd / s.dashCd));
  const dq = Math.round(df * 30);
  if (dq !== last.dash) {
    dashRing.style.strokeDashoffset = String(C * (1 - df));
    dashAb.classList.toggle('cool', df < 1);
    tDash.classList.toggle('cool', df < 1);
    last.dash = dq;
  }
  let flash = 0;
  for (const p of game.players) flash = Math.max(flash, p.hurtFlash);
  const low = game.solo && p1.hp / s.maxHp < 0.25 ? 0.35 + Math.sin(performance.now() / 180) * 0.15 : 0;
  hurt.style.opacity = String(Math.max(flash, low));
}

let prev = performance.now();
let lobbyPads = -1;
function loop(now: number) {
  const dt = (now - prev) / 1000;
  prev = now;
  input.poll();
  for (const m of input.takeMenu()) menu(m.device, m.action);
  if (screen === 'title' && input.padCount() !== lobbyPads) {
    lobbyPads = input.padCount();
    renderLobby();
  }
  game.frame(dt);
  if (game.state === 'play' || (guest && game.state !== 'title')) hud();
  netTick(now);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);


const w = window as unknown as { __game: Game; __input: Input; __join: (d: DeviceId) => void };
w.__game = game;
w.__input = input;
w.__join = join;

// ---------- Online play ----------
const onlineEl = {
  idle: $('onlineIdle'), form: $<HTMLFormElement>('joinForm'), code: $<HTMLInputElement>('joinCode'),
  room: $('roomBox'), roomCode: $('roomCode'), roomHint: $('roomHint'), err: $('onlineErr'),
  joinBtn: $<HTMLButtonElement>('joinBtn'), hostBtn: $<HTMLButtonElement>('hostBtn'),
};
const loadOnline = () => import('./online');

function onlineView(view: 'idle' | 'form' | 'room', err = '') {
  document.body.classList.toggle('online', view === 'room');
  onlineEl.idle.hidden = view !== 'idle';
  onlineEl.form.hidden = view !== 'form';
  onlineEl.room.hidden = view !== 'room';
  onlineEl.err.textContent = err;
}

const inviteLink = (code: string) => `${location.origin}${location.pathname}?join=${code}`;

function toGuests(msg: unknown) {
  if (!hostSession) return;
  for (const d of roster) if (isNet(d)) hostSession.ctl(d.slice(4), msg);
}

function sendLobby() {
  if (!hostSession) return;
  const names = roster.map((d) => deviceName(d));
  roster.forEach((d, i) => {
    if (isNet(d)) hostSession!.ctl(d.slice(4), { t: 'lobby', names, you: i });
  });
}

// ----- Hosting -----
$('hostBtn').addEventListener('click', async () => {
  game.sfx.unlock();
  onlineEl.hostBtn.disabled = true;
  onlineEl.err.textContent = '';
  try {
    const online = await loadOnline();
    hostSession = await online.host({ onJoin: guestJoined, onLeave: guestLeft, onMessage: fromGuest });
    game.mode = 'host';
    onlineEl.roomCode.textContent = hostSession.code;
    onlineEl.roomHint.textContent = 'On another phone or computer, open this game and tap Join with code, or send them the invite link.';
    onlineView('room');
    renderLobby();
  } catch (err) {
    console.error(err);
    onlineView('idle', 'Could not start an online game. Check your connection and try again.');
  } finally {
    onlineEl.hostBtn.disabled = false;
  }
});

function guestJoined(uid: string) {
  const seat: Seat = `net:${uid}`;
  if (roster.includes(seat)) return renderLobby();
  if (roster.length >= 4) {
    hostSession?.ctl(uid, { t: 'full' });
    setTimeout(() => hostSession?.kick(uid), 300);
    return;
  }
  roster.push(seat);
  game.sfx.pickup();
  renderLobby();
  if (game.state !== 'title') hostSession?.ctl(uid, { t: 'busy' });
}

function guestLeft(uid: string) {
  const i = roster.indexOf(`net:${uid}`);
  if (i < 0) return;
  const p = game.players[i];
  if (game.state !== 'title' && p?.net) {
    // Mid-run: the hero stays but stops moving and firing.
    p.net.fire = false;
    p.net.dashing = false;
    p.net.ml = 0;
    game.onBanner(`P${i + 1} lost connection`);
  }
  if (game.state === 'title') {
    roster.splice(i, 1);
    renderLobby();
  }
}

function fromGuest(uid: string, msg: any) {
  const i = roster.indexOf(`net:${uid}`);
  const p = i >= 0 ? game.players[i] : undefined;
  if (msg.t === 'in' && p?.net) {
    const n = msg as NetIn & { t: string };
    const { bolt, dash } = p.net;
    Object.assign(p.net, n);
    p.net.bolt = bolt || n.bolt;
    p.net.dash = dash || n.dash;
  } else if (msg.t === 'press' && p?.net) {
    if (msg.bolt) p.net.bolt = true;
    if (msg.dash) p.net.dash = true;
  } else if (msg.t === 'choose' && game.state === 'pick' && screen === 'pick') {
    const u = UPGRADES.find((x) => x.id === msg.id);
    if (u) {
      show(null);
      game.choose(u);
      toGuests({ t: 'picked', picked: game.picked });
    }
  } else if (msg.t === 'pause') {
    pause();
  }
}

function stopHosting() {
  toGuests({ t: 'closed' });
  const s = hostSession;
  hostSession = null;
  setTimeout(() => s?.close(), 300);
  roster = roster.filter((d) => !isNet(d));
  if (game.state !== 'title') quit();
  game.goLocal();
  history.replaceState(null, '', location.pathname);
  onlineView('idle');
  renderLobby();
}

// ----- Joining -----
$('joinOpenBtn').addEventListener('click', () => {
  onlineView('form');
  onlineEl.code.focus();
});
$('joinCancel').addEventListener('click', () => onlineView('idle'));
onlineEl.code.addEventListener('input', () => {
  onlineEl.code.value = onlineEl.code.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
});
onlineEl.code.addEventListener('keydown', (e) => e.stopPropagation());
onlineEl.form.addEventListener('submit', (e) => {
  e.preventDefault();
  void joinRoom(onlineEl.code.value);
});

async function joinRoom(raw: string) {
  game.sfx.unlock();
  const online = await loadOnline();
  const code = online.normalizeCode(raw);
  if (!online.isValidCode(code)) {
    onlineView('form', 'Room codes are 4 letters.');
    return;
  }
  onlineView('form', '');
  onlineEl.joinBtn.disabled = true;
  onlineEl.joinBtn.textContent = 'Joining…';
  try {
    guest = await online.join(code, fromHost, hostLost);
    guestCode = code;
    document.body.classList.add('guest');
    onlineEl.roomCode.textContent = code;
    onlineEl.roomHint.textContent = 'Connected. Waiting for the host to start.';
    onlineView('room');
    history.replaceState(null, '', `?join=${code}`);
    guestLobby = { names: [], you: -1 };
    renderLobby();
  } catch (err) {
    console.error(err);
    onlineView('form', err instanceof Error && err.message.length < 140 ? err.message : 'Could not join. Try again.');
  } finally {
    onlineEl.joinBtn.disabled = false;
    onlineEl.joinBtn.textContent = 'Join';
  }
}

function renderGuestLobby() {
  const box = $('lobby');
  box.hidden = false;
  box.innerHTML = '';
  for (let i = 0; i < 4; i++) {
    const name = guestLobby.names[i];
    const el = document.createElement('div');
    el.className = 'slot' + (name ? ' in' : '') + (i === guestLobby.you ? ' you' : '');
    el.style.setProperty('--pc', PLAYER_CSS[i]);
    el.innerHTML = `<b>P${i + 1}</b><span>${name ? (i === guestLobby.you ? 'You' : name) : 'Open'}</span>`;
    box.appendChild(el);
  }
  $('lobbyHint').textContent = guestLobby.you >= 0 ? `You are P${guestLobby.you + 1}. The host starts the game.` : 'Connecting…';
}

/** The guest plays with whichever it touched last: keyboard, mouse, touch or the first gamepad. */
function guestController(): Controller {
  const kb = input.controller('kb1');
  const pad = input.controller('pad0');
  const padActive = () => {
    const m = pad.move();
    return Math.hypot(m.x, m.y) > 0.01 || pad.stickAim() !== null || pad.firing();
  };
  let usePad = false;
  const pick = () => {
    if (input.pads[0].connected && padActive()) usePad = true;
    else if (input.keys.size || input.mouseFire || input.touchAim || input.moveX || input.moveY) usePad = false;
    return usePad ? pad : kb;
  };
  return {
    device: 'kb1',
    move: () => pick().move(),
    stickAim: () => pick().stickAim(),
    mouseAim: () => pick().mouseAim(),
    firing: () => pick().firing(),
    takeBolt: () => kb.takeBolt() || pad.takeBolt(),
    takeDash: () => kb.takeDash() || pad.takeDash(),
    assist: () => pick().assist(),
  };
}
game.guestCtl = guestController();

function fromHost(msg: any) {
  switch (msg.t) {
    case 's':
      game.applySnapshot(msg as Snapshot);
      break;
    case 'ev':
      game.applyEvents(msg.e);
      break;
    case 'lobby':
      guestLobby = { names: msg.names, you: msg.you };
      if (game.state === 'title') renderLobby();
      break;
    case 'start':
      game.sfx.unlock();
      input.reset();
      game.startGuest(msg.n, msg.me, msg.seed);
      game.setPicked([]);
      show(null);
      $('hud').hidden = false;
      buildHud();
      break;
    case 'banner':
      game.onBanner(msg.text, msg.sub);
      break;
    case 'pick': {
      const choices = (msg.ids as string[]).map((id) => UPGRADES.find((u) => u.id === id)!).filter(Boolean);
      game.onPick(choices);
      $('pick').querySelector('.lead')!.textContent = 'Pick an upgrade for the whole team (first pick counts)';
      break;
    }
    case 'picked':
      game.setPicked(msg.picked);
      if (screen === 'pick') show(null);
      break;
    case 'over':
      game.score = msg.score;
      game.wave = msg.wave;
      game.kills = msg.kills;
      showOver();
      break;
    case 'title':
      backToGuestLobby();
      break;
    case 'busy':
      onlineEl.roomHint.textContent = 'A run is in progress. You will join the next one.';
      break;
    case 'full':
      leaveOnline('That game is full (4 players).');
      break;
    case 'kicked':
      leaveOnline('The host removed you from the game.');
      break;
    case 'closed':
      leaveOnline('The host closed the game.');
      break;
  }
}

function backToGuestLobby() {
  game.state = 'title';
  game.sfx.laser(false);
  for (const p of game.players) p.hideBeam();
  $('hud').hidden = true;
  onlineEl.roomHint.textContent = 'Connected. Waiting for the host to start.';
  show('title');
  renderLobby();
}

function hostLost() {
  if (guest) leaveOnline('Lost connection to the host.');
}

function leaveOnline(err = '') {
  if (hostSession) return stopHosting();
  const g = guest;
  guest = null;
  g?.close();
  guestCode = '';
  document.body.classList.remove('guest');
  if (game.state !== 'title') {
    game.state = 'title';
    game.sfx.laser(false);
    $('hud').hidden = true;
  }
  game.goLocal();
  game.setPlayers([null]);
  history.replaceState(null, '', location.pathname);
  show('title');
  onlineView(err ? 'form' : 'idle', err);
  showBest();
  renderLobby();
}

$('leaveRoomBtn').addEventListener('click', () => leaveOnline());
$('copyBtn').addEventListener('click', async () => {
  const code = hostSession?.code ?? guestCode;
  const link = inviteLink(code);
  try {
    if (navigator.share && input.touch) await navigator.share({ title: 'Laser defender', text: `Join my Laser defender game: ${code}`, url: link });
    else {
      await navigator.clipboard.writeText(link);
      $('copyBtn').textContent = 'Link copied';
      setTimeout(() => ($('copyBtn').textContent = 'Copy invite link'), 1500);
    }
  } catch {
    /* Share sheet closed. */
  }
});
addEventListener('pagehide', () => {
  if (hostSession) hostSession.close();
});

// ----- Network ticks -----
let lastSnap = 0, lastIn = 0, snapN = 0;
function netTick(now: number) {
  if (hostSession && game.state !== 'title') {
    const ev = game.takeEvents();
    if (ev.length) toGuests({ t: 'ev', e: ev });
    if (now - lastSnap >= 50) {
      lastSnap = now;
      const snap = game.snapshot(++snapN);
      for (const d of roster) if (isNet(d)) hostSession.fast(d.slice(4), snap);
    }
  } else if (guest && game.state !== 'title') {
    // Follow the host's pause.
    if (game.state === 'pause' && screen === null) show('paused');
    else if (game.state !== 'pause' && screen === 'paused') show(null);
    if (now - lastIn >= 33) {
      lastIn = now;
      const n = game.netInput();
      if (n) {
        // Presses go on the reliable channel so a dropped packet never eats a lightning bolt.
        if (n.bolt || n.dash) guest.ctl({ t: 'press', bolt: n.bolt, dash: n.dash });
        guest.fast({ t: 'in', ...n, bolt: false, dash: false });
      }
    }
  }
}

// Opened from an invite link.
const joinParam = new URLSearchParams(location.search).get('join');
if (joinParam) {
  onlineEl.code.value = joinParam.toUpperCase().slice(0, 4);
  onlineView('form');
  void joinRoom(joinParam);
}
