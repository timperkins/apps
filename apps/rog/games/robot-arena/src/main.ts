import { realize } from '../../../shared/icons';
import { Campaign } from '../../../shared/levels';
import './style.css';
import QRCode from 'qrcode';
import { BODIES, COLORS, GARAGE_BODIES, DRIVES, GADGETS, WEAPONS, cleanBuild, drawRobot, randomBuild, stats, type Build } from './parts';
import { Arena, BOUTS, PLAIN, TIME_LIMIT, F, type Input, type Result, type Snap } from './sim';
import { View, bindControls, readInput, resetControls, tickControls } from './view';
import { MAX_PLAYERS, cleanCode, joinRoom, openRoom, type Host, type Link } from './net';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';

// Screens, the garage, and the room: solo (your device runs the fight against computer robots),
// hosting (your device runs the fight for everyone), or joining a friend's room.

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const screens = { title: $('title'), garage: $('garage'), lobby: $('lobby'), results: $('results') };
type ScreenName = keyof typeof screens;
function showScreen(which: ScreenName | null) {
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== which;
}

const BOT_NAMES = ['Clanky', 'Sparky', 'Gizmo', 'Rusty', 'Zapper', 'Chomper', 'Torque', 'Bolt', 'Widget', 'Crusher'];

// ---- your robot ----

let my: Build = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem('robot-arena-build') || 'null');
    if (saved) return cleanBuild(saved);
  } catch {
    /* start fresh */
  }
  return { ...randomBuild('', COLORS[Math.floor(Math.random() * COLORS.length)]), name: '' };
})();
const myName = () => my.name.trim() || 'Robot';
const myBuild = (): Build => ({ ...my, name: myName() });
function saveBuild() {
  localStorage.setItem('robot-arena-build', JSON.stringify(my));
}

function paintPreview(c: HTMLCanvasElement, b: Build, t = 0) {
  const ctx = c.getContext('2d')!;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const w = c.clientWidth || c.width,
    h = c.clientHeight || c.height;
  if (c.width !== Math.round(w * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  const s = Math.min(w, h) / 110;
  ctx.scale(s, s);
  ctx.rotate(-Math.PI / 2 + Math.sin(t * 0.8) * 0.35);
  drawRobot(ctx, b, { t, swing: (t * 0.7) % 1, firing: true, moving: true, shield: false, boost: false, hurt: 0 });
  ctx.restore();
}

// previews spin gently while their screen is up
let previewT = 0;
function previewLoop() {
  previewT += 1 / 60;
  if (!screens.title.hidden) paintPreview($<HTMLCanvasElement>('preview'), myBuild(), previewT);
  if (!screens.garage.hidden) paintPreview($<HTMLCanvasElement>('garage-preview'), myBuild(), previewT);
  requestAnimationFrame(previewLoop);
}
requestAnimationFrame(previewLoop);

function buildLine(b: Build) {
  const p = (l: { id: string; emoji: string; name: string }[], id: string) => l.find(x => x.id === id)!;
  return [p(BODIES, b.body), p(DRIVES, b.drive), p(WEAPONS, b.weapon), p(GADGETS, b.gadget)].map(x => `${x.emoji} ${x.name}`).join(' · ');
}
function paintTitle() {
  $('build-line').textContent = `${myName()}: ${buildLine(my)}`;
  const w = Number(localStorage.getItem('robot-arena-wins') || 0),
    k = Number(localStorage.getItem('robot-arena-kos') || 0);
  $('record').textContent = w || k ? `Your robots have won ${w} ${w === 1 ? 'battle' : 'battles'} and knocked out ${k}.` : '';
}
paintTitle();

// ---- garage ----

type Slot = 'body' | 'drive' | 'weapon' | 'gadget' | 'color';
const TABS: [Slot, string][] = [
  ['body', 'Body'],
  ['drive', 'Drive'],
  ['weapon', 'Weapon'],
  ['gadget', 'Gadget'],
  ['color', 'Paint'],
];
let tab: Slot = 'body';
let garageBack: ScreenName = 'title';
const nameInput = $<HTMLInputElement>('name');
nameInput.addEventListener('input', () => {
  my.name = nameInput.value.slice(0, 12);
  saveBuild();
});

function openGarage(back: ScreenName) {
  garageBack = back;
  nameInput.value = my.name;
  paintGarage();
  showScreen('garage');
}

function paintGarage() {
  const tabs = $('tabs');
  tabs.innerHTML = '';
  for (const [id, label] of TABS) {
    const b = document.createElement('button');
    b.textContent = label;
    b.className = 'tab' + (id === tab ? ' on' : '');
    b.onclick = () => {
      tab = id;
      sfx.click();
      paintGarage();
    };
    tabs.append(b);
  }
  const s = stats(my);
  $('bars').innerHTML = '';
  for (const [label, v] of [
    ['🛡️ Armor', s.armor],
    ['⚡ Speed', s.speed],
    ['💥 Power', s.power],
  ] as [string, number][]) {
    const row = document.createElement('div');
    row.className = 'bar';
    row.innerHTML = `<span>${label}</span><i><b style="width:${Math.round(Math.min(1, v) * 100)}%"></b></i>`;
    $('bars').append(row);
  }
  const parts = $('parts');
  parts.innerHTML = '';
  if (tab === 'color') {
    for (const c of COLORS) {
      const b = document.createElement('button');
      b.className = 'swatch' + (my.color === c ? ' on' : '');
      b.style.background = c;
      b.setAttribute('aria-label', 'Paint this color');
      b.onclick = () => pick('color', c);
      parts.append(b);
    }
    parts.className = 'parts colors';
    return;
  }
  parts.className = 'parts';
  const list = { body: GARAGE_BODIES, drive: DRIVES, weapon: WEAPONS, gadget: GADGETS }[tab];
  for (const p of list) {
    const b = document.createElement('button');
    b.className = 'part' + (my[tab] === p.id ? ' on' : '');
    b.innerHTML = `<span class="pe"></span><span class="pt"><b></b><small></small></span>`;
    b.querySelector('.pe')!.textContent = p.emoji;
    b.querySelector('b')!.textContent = p.name;
    b.querySelector('small')!.textContent = p.info;
    b.onclick = () => pick(tab as Exclude<Slot, 'color'>, p.id);
    parts.append(b);
  }
}

function pick(slot: Slot, id: string) {
  my = { ...my, [slot]: id };
  saveBuild();
  sfx.click();
  paintGarage();
}

$('random').onclick = () => {
  unlockAudio();
  my = { ...randomBuild(my.name, COLORS[Math.floor(Math.random() * COLORS.length)]) };
  saveBuild();
  sfx.gadget();
  paintGarage();
};
$('garage-done').onclick = () => {
  unlockAudio();
  my.name = nameInput.value.trim().slice(0, 12);
  saveBuild();
  paintTitle();
  if (mode === 'guest') hostLink?.send({ t: 'build', build: myBuild() } satisfies Msg);
  else if (mode === 'host') {
    const me = roster.find(r => r.id === 0);
    if (me) me.build = { ...myBuild(), color: freeColor(my.color, 0) };
    sendLobby();
  }
  if (garageBack === 'lobby') showLobby();
  else showScreen(garageBack);
};
$('to-garage').onclick = () => {
  unlockAudio();
  openGarage('title');
};
$('lobby-garage').onclick = () => openGarage('lobby');
$('res-garage').onclick = () => openGarage(mode === 'solo' ? 'title' : 'lobby');

// ---- computer robots ----

let soloBots = Number(localStorage.getItem('robot-arena-bots') || 3);
let roomBots = 0;
function paintSteppers() {
  $('bots-n').textContent = String(soloBots);
  $('lbots-n').textContent = String(roomBots);
}
paintSteppers();
const step = (id: string, f: () => void) =>
  ($(id).onclick = () => {
    f();
    paintSteppers();
    sfx.click();
  });
step('bots-minus', () => (soloBots = Math.max(1, soloBots - 1)));
step('bots-plus', () => (soloBots = Math.min(MAX_PLAYERS - 1, soloBots + 1)));
step('lbots-minus', () => {
  roomBots = Math.max(0, roomBots - 1);
  sendLobby();
});
step('lbots-plus', () => {
  roomBots = Math.min(MAX_PLAYERS - roster.length, roomBots + 1);
  sendLobby();
});

function botEntries(n: number, taken: Build[]) {
  const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
  const used = new Set(taken.map(b => b.color));
  const out: Build[] = [];
  for (let i = 0; i < n; i++) {
    const color = COLORS.find(c => !used.has(c)) ?? COLORS[i % COLORS.length];
    used.add(color);
    out.push(randomBuild('🤖 ' + names[i % names.length], color));
  }
  return out;
}

// ---- the room ----

interface Player {
  id: number;
  build: Build;
}
type Mode = 'solo' | 'host' | 'guest';
let mode: Mode = 'solo';
let roster: Player[] = [];
let myId = 0;
let fighting = false;

let room: Host | null = null;
const guests = new Map<number, Link>();
let nextId = 1;
let hostLink: Link | null = null;

type Entry = { id: number; build: Build; human: boolean };
type Msg =
  | { t: 'hello'; build: Build }
  | { t: 'build'; build: Build }
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'lobby'; roster: Player[]; bots: number; fighting: boolean }
  | { t: 'start'; entries: Entry[] }
  | { t: 'in'; i: Input }
  | { t: 'snap'; s: Snap }
  | { t: 'over'; res: Result[] };

function msg(text: string, where: 'title-msg' | 'lobby-msg' | 'res-msg' = 'title-msg') {
  $(where).textContent = text;
}

const campaign = new Campaign('robot-arena', BOUTS, $('solo'));
/** The tournament fight going on (or last fought), or -1 for any other battle. */
let bout = -1;

$('solo').onclick = () => {
  unlockAudio();
  leaveRoom();
  mode = 'solo';
  myId = 0;
  bout = campaign.pick;
  const me = myBuild();
  roster = [{ id: 0, build: me }];
  const colors = COLORS.filter(c => c !== me.color);
  const rivals = BOUTS[bout].rivals.map(([name, body, drive, weapon, gadget], i) => ({ id: 100 + i, build: { name, body, drive, weapon, gadget, color: colors[i] }, human: false }));
  startFight([{ id: 0, build: me, human: true }, ...rivals]);
  banner(campaign.title(bout), BOUTS[bout].note);
};

$('quick').onclick = () => {
  unlockAudio();
  leaveRoom();
  mode = 'solo';
  myId = 0;
  localStorage.setItem('robot-arena-bots', String(soloBots));
  const me = myBuild();
  roster = [{ id: 0, build: me }];
  startFight([{ id: 0, build: me, human: true }, ...botEntries(soloBots, [me]).map((b, i) => ({ id: 100 + i, build: b, human: false }))]);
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
  roomBots = 0;
  paintSteppers();
  roster = [{ id: 0, build: myBuild() }];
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
    endFightView();
    mode = 'solo';
    showScreen('title');
    msg('The battle room closed.');
  });
  link.send({ t: 'hello', build: myBuild() } satisfies Msg);
  $('room-code').textContent = code;
}
$('join').onclick = () => join($<HTMLInputElement>('code').value);
$<HTMLInputElement>('code').addEventListener('keydown', e => {
  if (e.key === 'Enter') join($<HTMLInputElement>('code').value);
});

// ---- host: guests come and go ----

function freeColor(want: string, exceptId: number) {
  const taken = new Set(roster.filter(r => r.id !== exceptId).map(r => r.build.color));
  return !taken.has(want) ? want : COLORS.find(c => !taken.has(c)) ?? want;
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
      const b = cleanBuild(m.build);
      roster.push({ id, build: { ...b, color: freeColor(b.color, id) } });
      roomBots = Math.min(roomBots, MAX_PLAYERS - roster.length);
      paintSteppers();
      guests.set(id, link);
      link.send({ t: 'welcome', id } satisfies Msg);
      sendLobby();
    } else if (id >= 0) fromGuest(id, m);
  });
  link.onClose(() => {
    if (id < 0) return;
    guests.delete(id);
    roster = roster.filter(r => r.id !== id);
    arena?.drop(id);
    sendLobby();
  });
}

function sendAll(m: Msg) {
  for (const l of guests.values()) l.send(m);
}

function sendLobby() {
  if (mode !== 'host') return;
  sendAll({ t: 'lobby', roster, bots: roomBots, fighting });
  if (!screens.lobby.hidden) showLobby();
}

function fromGuest(id: number, m: Msg) {
  if (m.t === 'in') arena?.setInput(id, m.i);
  else if (m.t === 'build') {
    const p = roster.find(r => r.id === id);
    if (p) {
      const b = cleanBuild(m.build);
      p.build = { ...b, color: freeColor(b.color, id) };
    }
    sendLobby();
  }
}

function startHostFight() {
  if (mode !== 'host') return;
  const humans: Entry[] = roster.map(r => ({ id: r.id, build: r.build, human: true }));
  const bots = botEntries(roomBots, roster.map(r => r.build)).map((b, i) => ({ id: 100 + i, build: b, human: false }));
  const entries = [...humans, ...bots];
  sendAll({ t: 'start', entries });
  startFight(entries);
  sendLobby();
}

// ---- guest: what the host says ----

function fromHost(m: Msg) {
  switch (m.t) {
    case 'welcome':
      myId = m.id;
      break;
    case 'full':
      msg(`That room is full (${MAX_PLAYERS} robots).`);
      break;
    case 'lobby':
      roster = m.roster;
      roomBots = m.bots;
      if (!fighting && !screens.garage.hidden) break;
      if (!fighting && screens.results.hidden) showLobby(m.fighting);
      else if (!screens.lobby.hidden) showLobby(m.fighting);
      break;
    case 'start':
      if (m.entries.some(e => e.id === myId)) startFight(m.entries.map(e => ({ ...e, build: cleanBuild(e.build) })));
      break;
    case 'snap':
      view?.push(m.s);
      if (fighting) updateHud(m.s);
      break;
    case 'over':
      if (fighting) finish(m.res);
      break;
  }
}

// ---- the fight ----

let arena: Arena | null = null;
let view: View | null = null;
let entries: Entry[] = [];
let raf = 0;
let sendTimer = 0;
let overAt = 0;
/** Events since the last snapshot sent to guests. */
let pending: Snap['e'] = [];

function startFight(list: Entry[]) {
  endFightView();
  fighting = true;
  entries = list;
  const builds = new Map(list.map(e => [e.id, e.build]));
  view = new View(canvas, builds, myId);
  view.smooth = mode === 'guest';
  view.saws = BOUTS[bout]?.saws ?? 0;
  view.mood = BOUTS[bout]?.mood ?? 'day';
  const mine = builds.get(myId) ?? myBuild();
  resetControls(mine);
  if (mode !== 'guest') {
    arena = new Arena(list, BOUTS[bout] ?? PLAIN);
    // ?test puts the fight on window for automated playtests
    if (new URLSearchParams(location.search).has('test')) (window as unknown as { arena: Arena }).arena = arena;
    const full = arena;
    view.maxOf = id => full.get(id)?.max;
    view.push(arena.snapshot());
  }
  overAt = 0;
  pending = [];
  showScreen(null);
  $('hud').hidden = false;
  $('controls').hidden = false;
  $('spectate').hidden = true;
  $('bout').hidden = true;
  let last = performance.now(),
    acc = 0;
  const loop = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    tickControls(dt);
    if (arena) {
      arena.setInput(myId, readInput());
      acc += dt;
      while (acc >= 1 / 60) {
        arena.step(1 / 60);
        acc -= 1 / 60;
      }
      const s = arena.snapshot();
      pending.push(...s.e);
      view!.push(s);
      updateHud(s);
      if (arena.over()) {
        overAt ||= now;
        if (now - overAt > 1600) {
          const res = arena.results();
          if (mode === 'host') sendAll({ t: 'over', res });
          finish(res);
          sendLobby();
          return;
        }
      }
    }
    view!.frame(dt);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  clearInterval(sendTimer);
  sendTimer = window.setInterval(() => {
    if (mode === 'guest') hostLink?.send({ t: 'in', i: readInput() } satisfies Msg);
    else if (mode === 'host' && arena) {
      const s = arena.snapshot();
      s.e = pending;
      pending = [];
      sendAll({ t: 'snap', s });
    }
  }, 50);
}

function updateHud(s: Snap) {
  if (s.t > 0.8) $('bout').hidden = true;
  const alive = s.r.filter(r => r[5] & F.alive).length;
  $('left').textContent = String(alive);
  $('clock').textContent = String(Math.max(0, Math.ceil(TIME_LIMIT - Math.max(0, s.t))));
  const me = s.r.find(r => r[0] === myId);
  const out = !!me && !(me[5] & F.alive);
  $('spectate').hidden = !out;
  $('controls').hidden = out;
}

/** The name of a tournament fight, over the countdown. */
function banner(title: string, note: string) {
  const el = $('bout');
  el.innerHTML = '<b></b><span></span>';
  el.querySelector('b')!.textContent = title;
  el.querySelector('span')!.textContent = note;
  el.hidden = false;
}

function endFightView() {
  cancelAnimationFrame(raf);
  clearInterval(sendTimer);
  arena = null;
  view = null;
  fighting = false;
  $('hud').hidden = true;
  $('controls').hidden = true;
  $('spectate').hidden = true;
  $('bout').hidden = true;
}

function finish(res: Result[]) {
  endFightView();
  const build = (id: number) => entries.find(e => e.id === id)?.build;
  const list = $('res-list');
  list.innerHTML = '';
  for (const r of res) {
    const b = build(r.id);
    const li = document.createElement('li');
    if (r.id === myId) li.className = 'me';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = b?.color ?? '#888';
    const who = document.createElement('span');
    who.className = 'who';
    const medal = ['🥇', '🥈', '🥉'][r.place - 1] ?? `${r.place}.`;
    who.textContent = `${medal} ${b?.name ?? 'Robot'}${r.id === myId ? ' (you)' : ''}`;
    const what = document.createElement('span');
    what.className = 'what';
    what.textContent = `💥${r.kos}  ⚡${r.dmg}`;
    li.append(dot, who, what);
    list.append(li);
  }
  const mine = res.find(r => r.id === myId);
  const won = mine?.place === 1;
  if (mine) {
    if (won) localStorage.setItem('robot-arena-wins', String(Number(localStorage.getItem('robot-arena-wins') || 0) + 1));
    localStorage.setItem('robot-arena-kos', String(Number(localStorage.getItem('robot-arena-kos') || 0) + mine.kos));
  }
  if (won) sfx.win();
  const more = won && bout >= 0 && campaign.win(bout);
  $('again').textContent = more ? '⚔️ Next battle' : bout >= 0 && !won ? '⚔️ Try again' : '⚔️ Battle again';
  $('res-title').textContent = won && bout === BOUTS.length - 1 ? 'Tournament champion! 🏆' : won ? 'You won! 🏆' : mine ? `You came ${ordinal(mine.place)}` : 'Battle over';
  msg(
    (mode === 'guest' ? 'Waiting for the host to start the next battle… ' : '') + '💥 knockouts  ⚡ damage',
    'res-msg',
  );
  $('again').hidden = mode === 'guest';
  $('to-lobby').hidden = mode !== 'host';
  showScreen('results');
  paintTitle();
}

$('again').onclick = () => {
  unlockAudio();
  if (mode === 'solo') $(bout < 0 ? 'quick' : 'solo').click();
  else if (mode === 'host') startHostFight();
};
$('to-lobby').onclick = () => showLobby();
$('menu').onclick = () => {
  leaveRoom();
  showScreen('title');
};
$('quit').onclick = () => {
  if (mode === 'solo') {
    endFightView();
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

function showLobby(on = fighting) {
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
    dot.style.background = r.build.color;
    const n = document.createElement('span');
    n.textContent = r.build.name + (r.id === myId ? ' (you)' : '') + (r.id === 0 ? ' 👑' : '');
    const parts = document.createElement('small');
    const em = (l: { id: string; emoji: string }[], id: string) => l.find(x => x.id === id)?.emoji ?? '';
    parts.textContent = em(BODIES, r.build.body) + em(WEAPONS, r.build.weapon) + em(GADGETS, r.build.gadget);
    li.append(dot, n, parts);
    ul.append(li);
  }
  for (let i = 0; i < roomBots; i++) {
    const li = document.createElement('li');
    li.className = 'bot';
    li.textContent = '🤖 computer robot';
    ul.append(li);
  }
  for (let i = roster.length + roomBots; i < MAX_PLAYERS; i++) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'waiting…';
    ul.append(li);
  }
  $('start').hidden = !isHost;
  $('lobby-bots').hidden = !isHost;
  const total = roster.length + roomBots;
  if (isHost)
    msg(total < 2 ? 'Waiting for friends. Add computer robots to fight them too.' : `${total} robots ready to fight.`, 'lobby-msg');
  else msg(on ? 'A battle is on. You’ll be in the next one!' : 'Waiting for the host to start…', 'lobby-msg');
}

$('start').onclick = () => {
  unlockAudio();
  if (roster.length + roomBots < 2) {
    msg('You need someone to fight! Wait for a friend or add a computer robot.', 'lobby-msg');
    return;
  }
  startHostFight();
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Robot Builder Arena', text: 'Bring your robot and battle me!', url });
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
  bout = -1;
  endFightView();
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

bindControls($('zone'), $('stick'), $('knob'), $('atk'), $('gad'));
const muteBtn = $('mute');
const paintMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
paintMute();
muteBtn.onclick = () => {
  setMuted(!isMuted());
  paintMute();
};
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
  if (my.name) void join(joinCode);
  else msg('Build your robot and give it a name, then tap Join.');
}

realize();
