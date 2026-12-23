import './style.css';
import {
  BUILDINGS, CROPS, MAX, build, buildCost, buildingById, breakRock, canBuild, clearSave, coinBoost, collectGem, cropById,
  demolish, fmt, growMs, harvest, isOpen, isRipe, levelOf, load, meteorShower, newBase, nextLevelAt, LEVELS, plant, power,
  progress, save, sizeFor, snapshot, snapshotEmoji, tick, waterCap, type Base, type BuildingId, type CropId,
  isFeast,
  newOrder,
  orderPay,
  sendOrder,
} from './game';
import { gameStarted } from './lab';
import { cleanCode, joinRoom, openRoom, type Link, type Room } from './net';
import { realize, surfaces } from '../../../shared/icons';

surfaces({ moon: ['moon'], steel: ['metal', '#8f97a4'], dark: ['metal', '#343a4c'], soil: ['dirt'], solar: ['metal', '#2c4a8c'] });

const $ = <T extends HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

let base: Base = load();

// ---------------------------------------------------------------------------
// Name
// ---------------------------------------------------------------------------
const NAME_KEY = 'moon-base:name';
function savedName(): string {
  try {
    const n = localStorage.getItem(NAME_KEY);
    if (n) return n;
  } catch {
    // no storage
  }
  const a = ['Crater', 'Starlight', 'Moonbeam', 'Rocket', 'Cosmic', 'Lunar', 'Comet', 'Galaxy'];
  const b = ['Camp', 'Base', 'Farm', 'Station', 'Outpost', 'Colony'];
  return `${a[Math.floor(Math.random() * a.length)]} ${b[Math.floor(Math.random() * b.length)]}`;
}
let myName = savedName();
function setName(n: string) {
  myName = n.trim().slice(0, 20) || myName;
  try {
    localStorage.setItem(NAME_KEY, myName);
  } catch {
    // fine
  }
}

// ---------------------------------------------------------------------------
// Sound: tiny synth blips, no files.
// ---------------------------------------------------------------------------
let ctx: AudioContext | null = null;
function blip(freq: number, dur = 0.08, type: OscillatorType = 'sine', vol = 0.08) {
  try {
    ctx ??= new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  } catch {
    // no audio
  }
}
const sfx = {
  plant: () => blip(520, 0.07, 'triangle'),
  harvest: () => {
    blip(660, 0.08, 'triangle');
    setTimeout(() => blip(880, 0.1, 'triangle'), 70);
  },
  build: () => {
    blip(220, 0.1, 'square', 0.05);
    setTimeout(() => blip(330, 0.12, 'square', 0.05), 90);
  },
  no: () => blip(140, 0.15, 'sawtooth', 0.04),
  gem: () => [880, 1100, 1320].forEach((f, k) => setTimeout(() => blip(f, 0.09, 'sine'), k * 60)),
  level: () => [523, 659, 784, 1047].forEach((f, k) => setTimeout(() => blip(f, 0.15, 'triangle'), k * 110)),
  meteor: () => blip(90, 0.6, 'sawtooth', 0.05),
};

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
document.querySelector('#app')!.innerHTML = `
  <div class="sky" aria-hidden="true"><span class="earth">🌍</span></div>
  <section class="title" id="title">
    <a class="home" href="../" aria-label="Back to ROG games">🏠</a>
    <div class="logo">🌙</div>
    <h1>Moon Base</h1>
    <p>Build a base on the moon and grow space food!</p>
    <label class="name-field">Your base's name<input id="name-in" maxlength="20" autocomplete="off" /></label>
    <button class="big" id="solo" type="button">🚀 Play</button>
    <button class="big alt" id="host" type="button">👥 Play with friends</button>
    <div class="join">
      <input id="code-in" placeholder="CODE" maxlength="4" autocomplete="off" autocapitalize="characters" aria-label="Room code" />
      <button class="big alt" id="join" type="button">Join a friend</button>
    </div>
    <p class="err" id="title-err"></p>
  </section>

  <section class="game" id="game" hidden>
    <header class="bar">
      <a class="home" href="../" aria-label="Back to ROG games">🏠</a>
      <div class="who">
        <b id="base-name"></b>
        <div class="lvl"><span id="lvl"></span><span class="lvlbar"><i id="lvlbar"></i></span></div>
      </div>
      <button class="friends-btn" id="friends-btn" type="button" aria-label="Friends">👥<span id="friend-count"></span></button>
    </header>
    <div class="stats">
      <span title="Moon coins">🪙 <b id="coins"></b></span>
      <span title="Water">💧 <b id="water"></b></span>
      <span title="Power used / made">⚡ <b id="power"></b></span>
    </div>
    <div class="mission" id="mission" hidden>
      <span id="mission-text"></span>
      <span class="mbar"><i id="mission-bar"></i></span>
    </div>
    <div class="seeds" id="seeds"></div>
    <div class="grid" id="grid"></div>
    <div class="actions">
      <button type="button" id="plant-all">🌱 Plant all</button>
      <button type="button" id="harvest-all">🧺 Harvest all</button>
    </div>
    <p class="hint" id="hint">Tap empty moon to build. Tap a greenhouse to plant or pick food.</p>
  </section>

  <div class="sheet-wrap" id="sheet-wrap" hidden>
    <div class="sheet" id="sheet" role="dialog" aria-modal="true"></div>
  </div>
  <div class="toasts" id="toasts"></div>
  <div class="fx" id="fx"></div>`;

const nameIn = $<HTMLInputElement>('#name-in');
nameIn.value = myName;
const codeIn = $<HTMLInputElement>('#code-in');
const joinParam = new URLSearchParams(location.search).get('join');
if (joinParam) codeIn.value = cleanCode(joinParam);
codeIn.addEventListener('input', () => (codeIn.value = cleanCode(codeIn.value)));

function toast(msg: string, kind: 'info' | 'bad' | 'good' = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  $('#toasts').append(el);
  setTimeout(() => el.classList.add('out'), 2200);
  setTimeout(() => el.remove(), 2700);
  while ($('#toasts').children.length > 3) $('#toasts').firstElementChild!.remove();
}

function floatText(i: number, text: string) {
  const tile = tiles[i];
  if (!tile) return;
  const r = tile.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'float';
  el.textContent = text;
  el.style.left = `${r.left + r.width / 2}px`;
  el.style.top = `${r.top}px`;
  $('#fx').append(el);
  setTimeout(() => el.remove(), 1000);
}

// ---------------------------------------------------------------------------
// Grid
// ---------------------------------------------------------------------------
const grid = $('#grid');
const tiles: HTMLButtonElement[] = [];
const tileKeys: string[] = [];
for (let i = 0; i < MAX * MAX; i++) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'tile';
  b.addEventListener('click', () => tapTile(i));
  grid.append(b);
  tiles.push(b);
  tileKeys.push('');
}

function tileKey(i: number, now: number): [string, string, string, number] {
  // [key, class, html, progress]
  const size = sizeFor(levelOf(base.food));
  const t = base.tiles[i];
  if (!isOpen(i, size)) return ['locked', 'tile locked', '', 0];
  if (t.gem) return ['gem', 'tile gem', '<span class="e">💎</span>', 0];
  if (t.rock) return ['rock', 'tile rock', '<span class="e">🪨</span>', 0];
  if (t.b === 'greenhouse') {
    if (!t.crop) return ['gh-empty', 'tile gh empty', '<span class="dome"></span><span class="e sprout">🌱</span>', 0];
    const p = progress(base, t, now);
    const ripe = p >= 1;
    const step = ripe ? 'ripe' : String(Math.floor(p * 20));
    const scale = ripe ? 1 : 0.35 + 0.5 * p;
    const emoji = cropById(t.crop).emoji;
    return [
      `gh-${t.crop}-${step}`,
      `tile gh${ripe ? ' ripe' : ''}`,
      `<span class="dome"></span><span class="e" style="transform:scale(${scale.toFixed(2)})">${emoji}</span>${ripe ? '' : `<span class="ring" style="--p:${p.toFixed(2)}"></span>`}`,
      p,
    ];
  }
  if (t.b) return [t.b, `tile bld b-${t.b}`, `<span class="e">${buildingById(t.b).emoji}</span>`, 0];
  return ['empty', 'tile empty', '', 0];
}

function drawGrid(now: number) {
  for (let i = 0; i < tiles.length; i++) {
    const [key, cls, html] = tileKey(i, now);
    if (tileKeys[i] === key) continue;
    tileKeys[i] = key;
    tiles[i].className = cls;
    tiles[i].innerHTML = html;
    tiles[i].setAttribute('aria-label', label(i, now));
  }
}
function label(i: number, now: number): string {
  const t = base.tiles[i];
  if (!isOpen(i, sizeFor(levelOf(base.food)))) return 'Locked land';
  if (t.gem) return 'Moon crystal';
  if (t.rock) return 'Moon rock';
  if (t.b === 'greenhouse') return t.crop ? `${cropById(t.crop).name}${isRipe(base, t, now) ? ', ready' : ', growing'}` : 'Empty greenhouse';
  if (t.b) return buildingById(t.b).name;
  return 'Empty moon';
}

// ---------------------------------------------------------------------------
// Seeds
// ---------------------------------------------------------------------------
let seedsKey = '';
function drawSeeds() {
  const lvl = levelOf(base.food);
  const key = `${lvl}|${base.seed}`;
  if (key === seedsKey) return;
  seedsKey = key;
  $('#seeds').innerHTML = CROPS.map((c) => {
    const locked = lvl < c.level;
    return `<button type="button" class="seed${c.id === base.seed ? ' on' : ''}${locked ? ' locked' : ''}" data-crop="${c.id}"
      aria-label="${esc(c.name)}${locked ? `, opens at level ${c.level}` : ''}">
      <span class="e">${locked ? '🔒' : c.emoji}</span>
      <small>${locked ? `Lv ${c.level}` : `💧${c.water} · ${c.secs < 60 ? `${c.secs}s` : `${c.secs / 60}m`}`}</small>
    </button>`;
  }).join('');
}
$('#seeds').addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.seed');
  if (!btn) return;
  const c = cropById(btn.dataset.crop as CropId);
  if (levelOf(base.food) < c.level) {
    toast(`${c.name} opens at level ${c.level}.`);
    return;
  }
  base.seed = c.id;
  toast(`${c.emoji} ${c.name}: ${c.water} water, ready in ${c.secs < 60 ? `${c.secs} sec` : `${c.secs / 60} min`}, sells for ${Math.round(c.coins * coinBoost(base))} 🪙`);
  drawSeeds();
});

// ---------------------------------------------------------------------------
// Taps
// ---------------------------------------------------------------------------
let lastLevel = levelOf(base.food);
function afterChange() {
  const wasFeast = isFeast(base);
  const pay = sendOrder(base);
  if (pay) {
    sfx.level();
    toast(`${wasFeast ? '🎉 What a feast!' : '🚀 Order sent to Earth!'} +${fmt(pay)} 🪙`, 'good');
  }
  const lvl = levelOf(base.food);
  if (lvl > lastLevel) {
    for (let l = lastLevel + 1; l <= lvl; l++) levelUp(l);
    lastLevel = lvl;
  }
  draw();
}
function levelUp(l: number) {
  sfx.level();
  const news: string[] = [];
  for (const c of CROPS) if (c.level === l) news.push(`${c.emoji} ${c.name}`);
  for (const b of BUILDINGS) if (b.level === l) news.push(`${b.emoji} ${b.name}`);
  if (sizeFor(l) > sizeFor(l - 1)) news.push('more moon land');
  toast(`⭐ Level ${l}!${news.length ? ` New: ${news.join(', ')}` : ''}`, 'good');
  $('#game').classList.remove('flash');
  void $('#game').offsetWidth;
  $('#game').classList.add('flash');
}

function onHarvest(i: number, coins: number, food: number) {
  floatText(i, `+${coins} 🪙`);
  addFood(food);
}

function tapTile(i: number) {
  const now = Date.now();
  const t = base.tiles[i];
  const lvl = levelOf(base.food);
  if (!isOpen(i, sizeFor(lvl))) {
    let need = lvl + 1;
    while (sizeFor(need) === sizeFor(lvl) && need < LEVELS.length) need++;
    toast(`🔒 Reach level ${need} to open more land.`);
    return;
  }
  if (t.gem) {
    const v = collectGem(base, i);
    sfx.gem();
    floatText(i, `+${v} 🪙`);
    return draw();
  }
  if (t.rock) {
    const v = breakRock(base, i);
    blip(180, 0.08, 'square', 0.05);
    floatText(i, `+${v} 🪙`);
    return draw();
  }
  if (t.b === 'greenhouse') {
    if (t.crop) {
      const h = harvest(base, i, now);
      if (h) {
        sfx.harvest();
        onHarvest(i, h.coins, h.food);
        return afterChange();
      }
      const left = Math.ceil((growMs(base, t.crop) - (now - (t.planted ?? now))) / 1000);
      toast(`${cropById(t.crop).emoji} Ready in ${left} sec`);
      return;
    }
    const r = plant(base, i, base.seed, now);
    if (r.ok) sfx.plant();
    else {
      sfx.no();
      toast(r.msg, 'bad');
    }
    return draw();
  }
  if (t.b) return openInfo(i);
  openBuild(i);
}

$('#plant-all').addEventListener('click', () => {
  const now = Date.now();
  let n = 0;
  let msg = '';
  base.tiles.forEach((t, i) => {
    if (t.b !== 'greenhouse' || t.crop || msg) return;
    const r = plant(base, i, base.seed, now);
    if (r.ok) n++;
    else msg = r.msg;
  });
  if (n) sfx.plant();
  else {
    sfx.no();
    toast(msg || 'No empty greenhouses.', 'bad');
  }
  draw();
});
$('#harvest-all').addEventListener('click', () => {
  const now = Date.now();
  let n = 0;
  base.tiles.forEach((_, i) => {
    const h = harvest(base, i, now);
    if (h) {
      n++;
      onHarvest(i, h.coins, h.food);
    }
  });
  if (n) sfx.harvest();
  else toast('Nothing is ready yet.');
  afterChange();
});

// ---------------------------------------------------------------------------
// Sheets: build menu and building info
// ---------------------------------------------------------------------------
function openSheet(html: string) {
  openFriends = false;
  $('#sheet').innerHTML = html;
  $('#sheet-wrap').hidden = false;
}
function closeSheet() {
  $('#sheet-wrap').hidden = true;
  sheetTile = -1;
  openFriends = false;
}
let sheetTile = -1;
$('#sheet-wrap').addEventListener('click', (e) => {
  if (e.target === $('#sheet-wrap') || (e.target as HTMLElement).closest('.close')) closeSheet();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeSheet();
});

// Can't or don't want to grow it? Tap the order for a different one.
$('#mission').addEventListener('click', () => {
  if (mode !== 'solo') return;
  newOrder(base);
  toast('🌍 Earth picked something else.');
  draw();
});

function openBuild(i: number) {
  sheetTile = i;
  const p = power(base);
  const lvl = levelOf(base.food);
  openSheet(`
    <button class="close" type="button" aria-label="Close">✕</button>
    <h2>Build here</h2>
    <p class="sub">⚡ Power: ${p.used} used of ${p.made}</p>
    <div class="builds">
      ${BUILDINGS.filter((b) => b.id !== 'hq')
        .map((b) => {
          const locked = lvl < b.level;
          const r = canBuild(base, b.id, i);
          return `<button type="button" class="build-opt${r.ok ? '' : ' no'}" data-b="${b.id}">
            <span class="e">${locked ? '🔒' : b.emoji}</span>
            <span class="text"><b>${b.name}</b><small>${locked ? `Opens at level ${b.level}` : b.what}</small></span>
            <span class="price">${locked ? '' : `${fmt(buildCost(base, b.id))} 🪙`}</span>
          </button>`;
        })
        .join('')}
    </div>`);
}
$('#sheet').addEventListener('click', (e) => {
  const el = e.target as HTMLElement;
  const opt = el.closest<HTMLButtonElement>('.build-opt');
  if (opt && sheetTile >= 0) {
    const id = opt.dataset.b as BuildingId;
    const i = sheetTile;
    const r = build(base, id, i);
    if (!r.ok) {
      sfx.no();
      toast(r.msg, 'bad');
      return;
    }
    sfx.build();
    closeSheet();
    floatText(i, buildingById(id).emoji);
    draw();
    return;
  }
  if (el.closest('#demolish') && sheetTile >= 0) {
    const r = demolish(base, sheetTile);
    if (!r.ok) {
      sfx.no();
      toast(r.msg, 'bad');
      return;
    }
    closeSheet();
    draw();
  }
  if (el.closest('#new-base')) {
    if (!confirmNew) {
      confirmNew = true;
      el.closest<HTMLElement>('#new-base')!.textContent = 'Tap again to start over';
      return;
    }
    confirmNew = false;
    clearSave();
    base = newBase(Date.now());
    lastLevel = 1;
    closeSheet();
    draw();
  }
});
let confirmNew = false;

function openInfo(i: number) {
  sheetTile = i;
  confirmNew = false;
  const b = buildingById(base.tiles[i].b!);
  const extra =
    b.id === 'hq'
      ? `<p>Level ${levelOf(base.food)} · ${fmt(base.food)} food grown · ${base.gemsFound} crystals found</p>
         <button class="danger" id="new-base" type="button">Start a new base</button>`
      : `<button class="danger" id="demolish" type="button">Take it down (+${fmt(Math.floor(buildCost(base, b.id) / 1.3 / 2))} 🪙)</button>`;
  openSheet(`
    <button class="close" type="button" aria-label="Close">✕</button>
    <div class="info-e">${b.emoji}</div>
    <h2>${b.name}</h2>
    <p>${b.what}</p>
    ${extra}`);
}

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------
function drawBar() {
  const lvl = levelOf(base.food);
  const next = nextLevelAt(base.food);
  const prev = LEVELS[lvl - 1];
  $('#base-name').textContent = myName;
  $('#lvl').textContent = next ? `Level ${lvl} · ${fmt(base.food)}/${fmt(next)} food` : `Level ${lvl} · ${fmt(base.food)} food`;
  $('#lvlbar').style.width = `${next ? ((base.food - prev) / (next - prev)) * 100 : 100}%`;
  $('#coins').textContent = fmt(base.coins);
  $('#water').textContent = `${Math.floor(base.water)}/${waterCap(base)}`;
  const p = power(base);
  $('#power').textContent = `${p.used}/${p.made}`;
}

function draw() {
  const now = Date.now();
  drawBar();
  drawSeeds();
  drawGrid(now);
  drawMission();
}

// ---------------------------------------------------------------------------
// Meteor showers
// ---------------------------------------------------------------------------
function doMeteors(n: number) {
  sfx.meteor();
  const fx = $('#fx');
  for (let k = 0; k < n; k++) {
    const m = document.createElement('div');
    m.className = 'meteor';
    m.textContent = '☄️';
    m.style.left = `${20 + Math.random() * 70}%`;
    m.style.animationDelay = `${k * 0.25}s`;
    fx.append(m);
    setTimeout(() => m.remove(), 2000 + k * 250);
  }
  setTimeout(() => {
    const hit = meteorShower(base, n);
    if (hit.length) toast(`☄️ Meteor shower! Tap the 💎 crystals.`, 'good');
    draw();
  }, 900);
}
let nextSoloMeteor = Date.now() + 60_000 + Math.random() * 60_000;

// ---------------------------------------------------------------------------
// Friends
// ---------------------------------------------------------------------------
interface Player {
  id: string;
  name: string;
  level: number;
  food: number;
  snap: string;
}
interface Mission {
  num: number;
  goal: number;
  have: number;
}
type Msg =
  | { t: 'hello'; name: string }
  | { t: 'welcome'; id: string; code: string }
  | { t: 'full' }
  | { t: 'me'; p: Player }
  | { t: 'grow'; food: number }
  | { t: 'room'; players: Player[]; mission: Mission }
  | { t: 'meteor'; n: number }
  | { t: 'mission'; num: number; reward: number }
  | { t: 'gift'; to: string; from?: string; water?: number; coins?: number };

let mode: 'solo' | 'host' | 'guest' = 'solo';
let myId = 'host';
let roomCode = '';
let players: Player[] = [];
let mission: Mission = { num: 1, goal: 50, have: 0 };
// host side
let room: Room | null = null;
const links = new Map<string, Link>();
let nextId = 1;
const hostPlayers = new Map<string, Player>();
let nextMeteor = 0;
// guest side
let hostLink: Link | null = null;

function me(): Player {
  return { id: myId, name: myName, level: levelOf(base.food), food: base.food, snap: snapshot(base, Date.now()) };
}

function addFood(food: number) {
  if (mode === 'host') hostGrow(food);
  else if (mode === 'guest') hostLink?.send({ t: 'grow', food } satisfies Msg);
}

function hostGrow(food: number) {
  mission.have += food;
  if (mission.have >= mission.goal) {
    const reward = mission.goal;
    const done = mission.num;
    mission = { num: done + 1, goal: mission.goal * 2, have: mission.have - mission.goal };
    for (const l of links.values()) l.send({ t: 'mission', num: done, reward } satisfies Msg);
    missionDone(done, reward);
  }
}
function missionDone(num: number, reward: number) {
  base.coins += reward;
  sfx.level();
  toast(`🎉 Team mission ${num} done! Everyone gets ${reward} 🪙`, 'good');
  draw();
}

function drawMission() {
  $('#mission').hidden = false;
  if (mode === 'solo') {
    const o = base.order ?? newOrder(base);
    const c = cropById(o.crop);
    $('#mission-text').textContent = `${isFeast(base) ? '🎉 Space feast' : '🌍 Earth order'} ${(base.orders ?? 0) + 1}: ${c.emoji} ${c.name} ${o.have}/${o.need} · pays ${fmt(orderPay(base))} 🪙`;
    $('#mission-bar').style.width = `${Math.min(100, (o.have / o.need) * 100)}%`;
    return;
  }
  $('#mission-text').textContent = `🤝 Team mission ${mission.num}: grow ${fmt(mission.goal)} food together (${fmt(mission.have)})`;
  $('#mission-bar').style.width = `${Math.min(100, (mission.have / mission.goal) * 100)}%`;
  $('#friend-count').textContent = players.length > 1 ? String(players.length) : '';
}

function hostBroadcast() {
  hostPlayers.set('host', me());
  players = [...hostPlayers.values()];
  for (const l of links.values()) l.send({ t: 'room', players, mission } satisfies Msg);
  if (Date.now() > nextMeteor) {
    nextMeteor = Date.now() + 90_000 + Math.random() * 60_000;
    const n = 3 + Math.floor(Math.random() * 3);
    for (const l of links.values()) l.send({ t: 'meteor', n } satisfies Msg);
    doMeteors(n);
  }
  if (openFriends) drawFriends();
  drawMission();
}

function receiveGift(m: { from?: string; water?: number; coins?: number }) {
  const from = players.find((p) => p.id === m.from)?.name ?? 'A friend';
  if (m.water) base.water = Math.min(waterCap(base) + m.water, base.water + m.water);
  if (m.coins) base.coins += m.coins;
  sfx.gem();
  toast(`🚀 ${from} sent you a supply rocket: ${m.water ? `${m.water} 💧` : ''}${m.coins ? `${m.coins} 🪙` : ''}`, 'good');
  draw();
}

async function startHost() {
  room = await openRoom();
  mode = 'host';
  roomCode = room.code;
  nextMeteor = Date.now() + 45_000;
  room.onLink((link) => {
    let id = '';
    link.onMessage((raw) => {
      const m = raw as Msg;
      if (m.t === 'hello') {
        if (hostPlayers.size >= 8) {
          link.send({ t: 'full' } satisfies Msg);
          setTimeout(() => link.close(), 300);
          return;
        }
        id = `p${nextId++}`;
        links.set(id, link);
        hostPlayers.set(id, { id, name: String(m.name).slice(0, 20), level: 1, food: 0, snap: '' });
        link.send({ t: 'welcome', id, code: roomCode } satisfies Msg);
        toast(`👋 ${String(m.name).slice(0, 20)} landed on the moon!`, 'good');
        hostBroadcast();
      } else if (!id) return;
      else if (m.t === 'me') hostPlayers.set(id, { ...m.p, id, name: String(m.p.name).slice(0, 20) });
      else if (m.t === 'grow') hostGrow(Math.max(0, Math.min(1000, Number(m.food) || 0)));
      else if (m.t === 'gift') {
        const g = { t: 'gift' as const, to: m.to, from: id, water: m.water, coins: m.coins };
        if (m.to === 'host') receiveGift(g);
        else links.get(m.to)?.send(g);
      }
    });
    link.onClose(() => {
      if (!id) return;
      const name = hostPlayers.get(id)?.name;
      links.delete(id);
      hostPlayers.delete(id);
      if (name) toast(`${name} flew home.`);
      hostBroadcast();
    });
  });
}

async function startGuest(code: string) {
  const link = await joinRoom(code);
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The host did not answer')), 10000);
    link.onMessage((raw) => {
      const m = raw as Msg;
      if (m.t === 'welcome') {
        clearTimeout(timer);
        myId = m.id;
        roomCode = m.code;
        resolve();
      } else if (m.t === 'full') {
        clearTimeout(timer);
        reject(new Error('That moon base is full (8 players)'));
      } else if (m.t === 'room') {
        players = m.players;
        mission = m.mission;
        if (openFriends) drawFriends();
        drawMission();
      } else if (m.t === 'meteor') doMeteors(Math.max(1, Math.min(6, m.n)));
      else if (m.t === 'mission') missionDone(m.num, m.reward);
      else if (m.t === 'gift' && m.to === myId) receiveGift(m);
    });
    link.onClose(() => {
      clearTimeout(timer);
      if (mode === 'guest') {
        mode = 'solo';
        hostLink = null;
        players = [];
        toast('Lost the connection to your friends. You can keep playing.', 'bad');
        draw();
      }
      reject(new Error('Could not join'));
    });
    link.send({ t: 'hello', name: myName } satisfies Msg);
  });
  hostLink = link;
  mode = 'guest';
}

let openFriends = false;
let peekId = '';
function drawFriends() {
  const list = [...players].sort((a, b) => b.food - a.food);
  const peek = list.find((p) => p.id === peekId);
  let html = `<button class="close" type="button" aria-label="Close">✕</button>`;
  if (mode === 'solo') {
    html += `<h2>Play with friends</h2>
      <p>Up to 8 players, each on their own device. Go back to the start screen and tap <b>Play with friends</b> or <b>Join a friend</b>.</p>
      <button class="big" id="to-title" type="button">Back to start</button>`;
  } else if (peek) {
    html += `<h2>${esc(peek.name)}</h2><p class="sub">Level ${peek.level} · ${fmt(peek.food)} food</p>
      <div class="peek">${[...peek.snap].map((ch) => `<span class="${ch === '#' ? 'locked' : ''}">${snapshotEmoji(ch)}</span>`).join('')}</div>
      ${peek.id === myId ? '' : `<div class="gifts">
        <button type="button" class="gift" data-water="5">🚀 Send 5 💧</button>
        <button type="button" class="gift" data-coins="20">🚀 Send 20 🪙</button>
      </div>`}
      <button class="big alt" id="peek-back" type="button">Back</button>`;
  } else {
    html += `<h2>Moon friends</h2>
      <p class="code">Room code <b>${roomCode}</b></p>
      <p class="sub">Friends tap <b>Join a friend</b> and type the code. Up to 8 players.</p>
      <ol class="board">${list
        .map(
          (p) => `<li><button type="button" class="pl" data-id="${esc(p.id)}">
          <span>${esc(p.name)}${p.id === myId ? ' (you)' : ''}</span><small>Lv ${p.level} · ${fmt(p.food)} food</small><span>👀</span></button></li>`,
        )
        .join('')}</ol>`;
  }
  $('#sheet').innerHTML = html;
}
$('#friends-btn').addEventListener('click', () => {
  openFriends = true;
  peekId = '';
  $('#sheet-wrap').hidden = false;
  drawFriends();
});
$('#sheet').addEventListener('click', (e) => {
  if (!openFriends) return;
  const el = e.target as HTMLElement;
  const pl = el.closest<HTMLButtonElement>('.pl');
  if (pl) {
    peekId = pl.dataset.id!;
    drawFriends();
  }
  if (el.closest('#peek-back')) {
    peekId = '';
    drawFriends();
  }
  if (el.closest('#to-title')) {
    closeSheet();
    showTitle();
  }
  const gift = el.closest<HTMLButtonElement>('.gift');
  if (gift && peekId) {
    const water = Number(gift.dataset.water ?? 0);
    const coins = Number(gift.dataset.coins ?? 0);
    if (water && base.water < water) return toast('Not enough water 💧 to send.', 'bad');
    if (coins && base.coins < coins) return toast('Not enough 🪙 to send.', 'bad');
    base.water -= water;
    base.coins -= coins;
    const m: Msg = { t: 'gift', to: peekId, water: water || undefined, coins: coins || undefined };
    if (mode === 'host') links.get(peekId)?.send({ ...m, from: 'host' });
    else hostLink?.send(m);
    sfx.build();
    toast(`🚀 Supply rocket sent to ${players.find((p) => p.id === peekId)?.name ?? 'your friend'}!`, 'good');
    draw();
  }
});

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
function showTitle() {
  $('#title').hidden = false;
  $('#game').hidden = true;
}
let started = false;
function startGame() {
  $('#title').hidden = true;
  $('#game').hidden = false;
  gameStarted();
  if (!started) {
    started = true;
    setInterval(loop, 250);
  }
  draw();
}

function loop() {
  const now = Date.now();
  const r = tick(base, now);
  for (const { i, h } of r.harvests) onHarvest(i, h.coins, h.food);
  if (r.harvests.length) afterChange();
  else draw();
  if (mode === 'solo' && now > nextSoloMeteor) {
    nextSoloMeteor = now + 120_000 + Math.random() * 60_000;
    doMeteors(3 + Math.floor(Math.random() * 3));
  }
  if (now - lastNet > 1000) {
    lastNet = now;
    if (mode === 'host') hostBroadcast();
    else if (mode === 'guest') hostLink?.send({ t: 'me', p: me() } satisfies Msg);
  }
  if (now - lastSave > 2000) {
    lastSave = now;
    save(base);
  }
}
let lastNet = 0;
let lastSave = 0;
window.addEventListener('pagehide', () => save(base));
document.addEventListener('visibilitychange', () => document.hidden && save(base));

function busy(on: boolean, msg = '') {
  for (const id of ['#solo', '#host', '#join']) $<HTMLButtonElement>(id).disabled = on;
  $('#title-err').textContent = msg;
}

$('#solo').addEventListener('click', () => {
  setName(nameIn.value);
  startGame();
});
$('#host').addEventListener('click', async () => {
  setName(nameIn.value);
  if (mode !== 'solo') return startGame();
  busy(true, 'Opening a room…');
  try {
    await startHost();
    busy(false);
    startGame();
    openFriends = true;
    $('#sheet-wrap').hidden = false;
    drawFriends();
  } catch (err) {
    busy(false, `Could not open a room: ${(err as Error).message}`);
  }
});
$('#join').addEventListener('click', async () => {
  setName(nameIn.value);
  const code = cleanCode(codeIn.value);
  if (code.length !== 4) return busy(false, 'Type the 4-letter code from your friend.');
  if (mode !== 'solo') return busy(false, 'You are already playing with friends.');
  busy(true, 'Flying to your friend…');
  try {
    await startGuest(code);
    busy(false);
    toast(`👋 You joined room ${code}!`, 'good');
    startGame();
  } catch (err) {
    busy(false, (err as Error).message);
  }
});
codeIn.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('#join').click();
});

// every emoji on the page becomes a painting
realize();
