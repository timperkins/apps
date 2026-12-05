import './style.css';
import { Game, PLAYER_CSS, Player, Upgrade } from './game';
import { DeviceId, Input, MenuAction } from './input';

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
/** Joined devices in player order. Player 1 is always the keyboard + mouse (or touch) player. */
let roster: DeviceId[] = ['kb1'];

function deviceName(d: DeviceId) {
  if (d === 'kb1') return input.touch ? 'Touch' : 'Keyboard + mouse';
  if (d === 'kb2') return 'Arrow keys';
  return `Gamepad ${Number(d.slice(3)) + 1}`;
}

function renderLobby() {
  input.kb2Joined = roster.includes('kb2');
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
      el.innerHTML = `<b>P${i + 1}</b><span>Press A or Enter to join</span>`;
    }
    box.appendChild(el);
  }
  const pads = input.padCount();
  box.hidden = input.touch && !pads && roster.length === 1;
  $('lobbyHint').textContent = roster.length > 1
    ? `${roster.length} players. Press A, Enter or Space again to start.`
    : input.touch && !pads
      ? 'Plug in a gamepad for co-op.'
      : `Co-op: up to 4 players. A second player can use the arrow keys, or plug in gamepads${pads ? ` (${pads} connected)` : ''}.`;
}

function join(d: DeviceId) {
  if (roster.includes(d) || roster.length >= 4) return;
  roster.push(d);
  game.sfx.unlock();
  game.sfx.pickup();
  renderLobby();
}

function leave(d: DeviceId) {
  if (d === 'kb1') return;
  roster = roster.filter((r) => r !== d);
  renderLobby();
}
renderLobby();
addEventListener('gamepadconnected', renderLobby);
addEventListener('gamepaddisconnected', renderLobby);

function play() {
  game.sfx.unlock();
  show(null);
  $('hud').hidden = false;
  input.reset();
  game.start(roster.map((d) => input.controller(d)));
  buildHud();
}

function pause() {
  if (game.state === 'play' || game.state === 'pause') {
    game.togglePause();
    show(game.state === 'pause' ? 'paused' : null);
  }
}

function quit() {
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
      show(null);
      game.choose(u);
    });
    box.appendChild(b);
  });
  $('pick').querySelector('.lead')!.textContent = game.solo ? 'Pick an upgrade' : 'Pick an upgrade for the whole team';
  selectCard(1);
  show('pick');
};

// ---------- Menus from keyboard and gamepads ----------
function menu(device: DeviceId, action: MenuAction) {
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
};

game.onGameOver = () => {
  $('overTitle').textContent = game.solo ? 'You fell' : 'Your squad fell';
  $('finalScore').textContent = game.score.toLocaleString();
  $('finalStats').textContent = `Wave ${game.wave} · ${game.kills} kills${game.solo ? '' : ` · ${game.players.length} players`}`;
  const b = best();
  $('finalBest').textContent = game.score >= b && game.score > 0 ? 'New best score!' : `Best ${b.toLocaleString()}`;
  $('hud').hidden = true;
  show('over');
};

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
  // The big ability buttons follow player 1 (solo, or the touch player).
  const p1 = game.players[0];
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
  if (game.state === 'play') hud();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Debug hooks for automated checks.
const w = window as unknown as { __game: Game; __input: Input; __join: (d: DeviceId) => void };
w.__game = game;
w.__input = input;
w.__join = join;
