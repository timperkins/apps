import { realize } from '../../../shared/icons';
import { Campaign } from '../../../shared/levels';
import './style.css';
import QRCode from 'qrcode';
import {
  COOLDOWN,
  Ev,
  H,
  SPEED,
  TEAM_MAX,
  TEAM_NAMES,
  W,
  World,
  buildRows,
  moveKid,
  withBots,
  leagueTeams,
  MATCHES,
  type Event,
  type Member,
  type Snap,
  type Team,
} from './world';
import { Renderer, type Stick } from './render';
import { MAX_PLAYERS, cleanCode, joinRoom, openRoom, type Host, type Link } from './net';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';

// Screens, the room, and the controls: solo, hosting (your device runs the fight), or joining a friend's room.

const COLORS = ['#ffd23f', '#7ae15a', '#c77dff', '#ff9f1c', '#2ee6c5', '#ff6fb5', '#8b5a2b', '#ffffff'];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const screens = { title: $('title'), lobby: $('lobby'), results: $('results') };
function showScreen(which: keyof typeof screens | null) {
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== which;
}
const params = new URLSearchParams(location.search);

// ---- you ----

const nameInput = $<HTMLInputElement>('name');
nameInput.value = localStorage.getItem('snowball-fort-name') || '';
nameInput.addEventListener('input', () => localStorage.setItem('snowball-fort-name', nameInput.value.trim()));
let myColor = localStorage.getItem('snowball-fort-color') || COLORS[Math.floor(Math.random() * COLORS.length)];
const colorsEl = $('colors');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.background = c;
  b.setAttribute('aria-label', 'Pick this coat color');
  b.onclick = () => {
    myColor = c;
    localStorage.setItem('snowball-fort-color', c);
    paintSwatches();
  };
  colorsEl.append(b);
}
function paintSwatches() {
  colorsEl.querySelectorAll<HTMLElement>('.swatch').forEach((b, i) => b.classList.toggle('on', COLORS[i] === myColor));
}
paintSwatches();
const myName = () => nameInput.value.trim().slice(0, 12) || 'Snow Kid';

function showBest() {
  const w = Number(localStorage.getItem('snowball-fort-wins') || 0);
  $('best').textContent = w ? `Solo matches won: ${w} 🏆` : '';
}
showBest();

// ---- the room ----

type Mode = 'solo' | 'host' | 'guest';
let mode: Mode = 'solo';
/** The people in the room (no bots). */
let roster: Member[] = [];
let myId = 0;
let playing = false;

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
  | { t: 'lobby'; roster: Member[]; playing: boolean }
  | { t: 'team' }
  | { t: 'start'; members: Member[] }
  | { t: 's'; s: Snap }
  | { t: 'me'; x: number; y: number; seq: number }
  | { t: 'th'; dx: number; dy: number; x: number; y: number }
  | { t: 'bd'; cx: number; cy: number };

const campaign = new Campaign('snowball-fort', MATCHES, $('solo'));
/** The league match being played, or null with friends. */
let level: number | null = null;

function msg(text: string, where: 'title-msg' | 'lobby-msg' | 'res-msg' = 'title-msg') {
  $(where).textContent = text;
}

// ---- starting ----

$('solo').onclick = () => {
  unlockAudio();
  leaveRoom();
  mode = 'solo';
  myId = 0;
  roster = [{ id: 0, name: myName(), color: myColor, team: 0, bot: false }];
  level = campaign.pick;
  const members = leagueTeams(roster[0], MATCHES[level]);
  beginMatch(members, new World(members, Math.random, MATCHES[level]));
  banner(campaign.title(level), MATCHES[level].note, 4000);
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
  roster = [{ id: 0, name: myName(), color: myColor, team: 0, bot: false }];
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
    endMatchView();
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

const teamCount = (t: Team) => roster.filter(r => r.team === t).length;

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
      const team: Team = teamCount(1) < teamCount(0) ? 1 : 0;
      roster.push({ id, name: String(m.name || 'Snow Kid').slice(0, 12), color: String(m.color || '#fff').slice(0, 9), team, bot: false });
      guests.set(id, link);
      link.send({ t: 'welcome', id } satisfies Msg);
      sendLobby();
    } else if (id >= 0) fromGuest(id, m);
  });
  link.onClose(() => {
    if (id < 0) return;
    guests.delete(id);
    roster = roster.filter(r => r.id !== id);
    // whoever leaves mid-fight is played by a bot so the teams stay even
    world?.makeBot(id);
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

function switchTeam(id: number) {
  const r = roster.find(x => x.id === id);
  if (!r) return;
  const to = (1 - r.team) as Team;
  if (teamCount(to) >= TEAM_MAX) return;
  r.team = to;
  sendLobby();
}

function fromGuest(id: number, m: Msg) {
  if (m.t === 'team' && !playing) switchTeam(id);
  else if (!world) return;
  else if (m.t === 'me' && m.seq === world.seq) world.setPos(id, m.x, m.y);
  else if (m.t === 'th') world.throw(id, m.dx, m.dy, m.x, m.y);
  else if (m.t === 'bd') world.build(id, m.cx, m.cy);
}

function startHostMatch() {
  if (mode !== 'host') return;
  const members = withBots(roster);
  sendAll({ t: 'start', members });
  beginMatch(members, new World(members));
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
      if (!playing && screens.results.hidden) showLobby(m.playing);
      else if (!screens.lobby.hidden) showLobby(m.playing);
      break;
    case 'start':
      if (m.members.some(x => x.id === myId)) beginMatch(m.members, null);
      break;
    case 's':
      if (!playing) break;
      snap = m.s;
      snapAt = performance.now();
      decodeBlocks(snap.k);
      onEvents(snap.ev);
      break;
  }
}

// ---- the match ----

const view = new Renderer(canvas);
let world: World | null = null;
let members: Member[] = [];
let snap: Snap | null = null;
let snapAt = 0;
const blocks = new Uint8Array(W * H);
/** Events the host has seen since it last sent a snapshot. */
let pendingEv: Event[] = [];
let sendTimer = 0;
let raf = 0;
let last = 0;
let over = false;

const me = { x: 0, y: 0, seq: -1, cd: 0 };
let myTeam: Team = 0;
let buildMode = true;
let bannerUntil = 0;
let lastCount = -1;

function decodeBlocks(k: string) {
  for (let i = 0; i < blocks.length; i++) blocks[i] = k.charCodeAt(i) - 48 || 0;
}

function beginMatch(ms: Member[], w: World | null) {
  stopLoop();
  members = ms;
  world = w;
  playing = true;
  over = false;
  snap = w ? w.snapshot() : null;
  if (snap) decodeBlocks(snap.k);
  pendingEv = snap ? [...snap.ev] : [];
  me.seq = -1;
  me.cd = 0;
  myTeam = ms.find(m => m.id === myId)?.team ?? 0;
  buildMode = true;
  lastCount = -1;
  view.reset();
  view.mood = level === null ? 'day' : (MATCHES[level].mood ?? 'day');
  if (params.has('test')) (window as unknown as { sf: unknown }).sf = { world: w, get snap() { return snap; }, me, members };
  showScreen(null);
  $('hud').hidden = false;
  $('mode').hidden = false;
  $('keys-help').hidden = touch;
  layout();
  if (snap) onEvents(snap.ev);
  last = performance.now();
  raf = requestAnimationFrame(frame);
  sendTimer = window.setInterval(tick, 66);
}

function stopLoop() {
  cancelAnimationFrame(raf);
  clearInterval(sendTimer);
}

function endMatchView() {
  stopLoop();
  world = null;
  snap = null;
  playing = false;
  $('hud').hidden = true;
  $('mode').hidden = true;
  $('banner').hidden = true;
  $('keys-help').hidden = true;
  stick.on = false;
  stick.id = -1;
  aim.id = -1;
}

/** Every 66 ms: the host sends the state, a guest sends where they are. */
function tick() {
  if (mode === 'host' && world && snap) {
    sendAll({ t: 's', s: { ...snap, ev: pendingEv } });
    pendingEv = [];
  } else if (mode === 'guest' && snap && me.seq === snap.seq) hostLink?.send({ t: 'me', x: me.x, y: me.y, seq: me.seq } satisfies Msg);
}

const myRow = () => snap?.p.find(p => p[0] === myId);

function frame(now: number) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (world) {
    if (me.seq === world.seq) world.setPos(myId, me.x, me.y);
    world.update(dt);
    snap = world.snapshot();
    snapAt = now;
    blocks.set(world.blocks);
    pendingEv.push(...snap.ev);
    onEvents(snap.ev);
  }
  if (!snap) return;
  const row = myRow();
  if (row && snap.seq !== me.seq) {
    me.x = row[1];
    me.y = row[2];
    me.seq = snap.seq;
    buildMode = true;
  }
  me.cd = Math.max(0, me.cd - dt);
  const alive = !!row && row[3] > 0;
  const moving = alive && (snap.ph === 'build' || snap.ph === 'fight');
  if (moving) {
    let [dx, dy] = inputDir();
    if (view.flip) {
      dx = -dx;
      dy = -dy;
    }
    if (dx || dy) [me.x, me.y] = moveKid(blocks, myTeam, me.x, me.y, dx * SPEED * dt, dy * SPEED * dt);
    // hold to keep throwing
    if (aim.id >= 0 && !buildMode && snap.ph === 'fight') doThrow(aim.wx, aim.wy);
  }
  const hover = moving && buildMode && mouse.in && !touch ? cellAt(mouse.x, mouse.y) : null;
  view.draw(
    snap,
    members,
    {
      myId,
      myTeam,
      me: row ? me : null,
      age: world ? 0 : Math.min(0.2, (now - snapAt) / 1000),
      aim: aim.id >= 0 && !buildMode ? { x: aim.wx, y: aim.wy } : !touch && mouse.in && !buildMode && moving ? { x: mouse.wx, y: mouse.wy } : null,
      buildMode,
      hover: hover ? { ...hover, ok: canBuildHere(hover.cx, hover.cy) } : null,
      stick: touch ? stick : null,
    },
    dt,
  );
  hud(now, alive);
  if (snap.ph === 'over' && !over) {
    over = true;
    setTimeout(() => finish(), 600);
  }
}

function onEvents(evs: Event[]) {
  view.effects(evs, myId);
  for (const [k, , , id] of evs) {
    if (k === Ev.Throw && id !== myId) sfx.throw();
    else if (k === Ev.Hit) id === myId ? sfx.ouch() : sfx.hit();
    else if (k === Ev.Chip) sfx.chip();
    else if (k === Ev.Break) sfx.crunch();
    else if (k === Ev.Place) sfx.place();
    else if (k === Ev.Out) {
      sfx.out();
      if (id === myId) banner("You're out!", 'Cheer on your team', 2200);
    } else if (k === Ev.Go) {
      sfx.whistle();
      buildMode = false;
      banner('FIGHT!', 'Tap to throw snowballs', 1400);
    } else if (k === Ev.BuildStart) {
      buildMode = true;
      banner(`Round ${id}: build!`, 'Tap your side to put down snow blocks', 2200);
    } else if (k === Ev.RoundOver) {
      const s = snap?.sc ?? [0, 0];
      const text = id < 0 ? 'Draw!' : id === myTeam ? 'Your team wins the round!' : `${TEAM_NAMES[id]} wins the round`;
      banner(text, `Blue ${s[0]} – ${s[1]} Red`, 3200);
      if (id === myTeam) sfx.win();
      else if (id >= 0) sfx.lose();
    }
  }
}

function banner(big: string, small: string, ms: number) {
  $('banner-big').textContent = big;
  $('banner-small').textContent = small;
  // restart the pop animation
  const b = $('banner-big');
  b.style.animation = 'none';
  void b.offsetWidth;
  b.style.animation = '';
  $('banner').hidden = false;
  bannerUntil = performance.now() + ms;
}

function hud(now: number, alive: boolean) {
  if (!snap) return;
  $('sc0').textContent = String(snap.sc[0]);
  $('sc1').textContent = String(snap.sc[1]);
  const clock = $('clock');
  const t = Math.ceil(snap.t);
  if (snap.ph === 'build') clock.textContent = `🧊 ${t}`;
  else if (snap.ph === 'fight') clock.textContent = `❄️ ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  else clock.textContent = `Round ${snap.rd}`;
  clock.parentElement!.classList.toggle('hot', snap.ph === 'fight' && snap.t < 10);
  // 3, 2, 1 before the fight
  if (snap.ph === 'build' && t <= 3 && t !== lastCount && t > 0) {
    lastCount = t;
    sfx.beep();
    banner(String(t), 'Get ready…', 900);
  }
  if (snap.ph !== 'build') lastCount = -1;
  if (now > bannerUntil) {
    if (!alive && snap.ph === 'fight') {
      $('banner-big').textContent = '';
      $('banner-small').textContent = "You're out. Cheer on your team!";
      $('banner').hidden = false;
    } else $('banner').hidden = true;
  }
  const row = myRow();
  const stock = row ? row[4] : 0;
  const m = $('mode');
  m.classList.toggle('build', buildMode);
  $('mode-icon').textContent = buildMode ? '🧊' : '❄️';
  $('mode-label').textContent = buildMode ? `Build ×${stock}` : 'Throw';
  (m as HTMLButtonElement).disabled = snap.ph !== 'fight' || !alive;
  m.style.opacity = alive ? '1' : '0.4';
}

function finish() {
  if (!snap) return;
  const s = snap;
  const ms = members;
  endMatchView();
  const byId = new Map(s.p.map(p => [p[0], p]));
  const list = $('res-list');
  list.innerHTML = '';
  const rows = ms.slice().sort((a, b) => {
    const pa = byId.get(a.id)!,
      pb = byId.get(b.id)!;
    return pb[6] - pa[6] || pb[5] - pa[5];
  });
  rows.forEach((m, i) => {
    const p = byId.get(m.id)!;
    const li = document.createElement('li');
    if (m.id === myId) li.className = 'me';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = m.team === 0 ? '#2f7cf6' : '#ef4b55';
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = `${i === 0 ? '⭐ ' : ''}${m.id === myId ? `${m.name} (you)` : m.bot ? `${m.name} 🤖` : m.name}`;
    const what = document.createElement('span');
    what.className = 'what';
    what.textContent = `❄️ ${p[5]} hit${p[5] === 1 ? '' : 's'} · 💥 ${p[6]} out${p[6] === 1 ? '' : 's'}`;
    li.append(dot, who, what);
    list.append(li);
  });
  const won = s.win === myTeam;
  $('res-title').textContent = s.win < 0 ? "It's a tie! 🤝" : won ? 'Your team won! 🏆' : `${TEAM_NAMES[s.win]} team won`;
  $('res-score').textContent = `Blue ${s.sc[0]} – ${s.sc[1]} Red`;
  if (won) sfx.win();
  if (mode === 'solo' && won) localStorage.setItem('snowball-fort-wins', String(Number(localStorage.getItem('snowball-fort-wins') || 0) + 1));
  const more = level !== null && won && campaign.win(level);
  $('again').textContent = more ? '❄️ Next match' : level !== null && !won ? '❄️ Try again' : '❄️ Play again';
  msg(mode === 'guest' ? 'Waiting for the host to start the next fight…' : more ? `Next: ${MATCHES[level! + 1].name}. ${MATCHES[level! + 1].note}` : '', 'res-msg');
  $('again').hidden = mode === 'guest';
  $('to-lobby').hidden = mode !== 'host';
  showScreen('results');
  showBest();
  if (mode === 'host') sendLobby();
}

$('again').onclick = () => {
  unlockAudio();
  if (mode === 'solo') $('solo').click();
  else if (mode === 'host') startHostMatch();
};
$('to-lobby').onclick = () => showLobby();
$('menu').onclick = () => {
  leaveRoom();
  showScreen('title');
};
$('quit').onclick = () => {
  if (mode === 'solo') {
    endMatchView();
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
  const net = params.get('net');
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
  for (const t of [0, 1] as Team[]) {
    const ul = $(`team${t}`);
    ul.innerHTML = '';
    const team = roster.filter(r => r.team === t);
    for (const r of team) {
      const li = document.createElement('li');
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = r.color;
      const n = document.createElement('span');
      n.textContent = r.name + (r.id === myId ? ' (you)' : '') + (r.id === 0 ? ' 👑' : '');
      li.append(dot, n);
      ul.append(li);
    }
    for (let i = team.length; i < TEAM_MAX; i++) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = '🤖 bot';
      ul.append(li);
    }
  }
  $('start').hidden = !isHost;
  if (isHost) msg(roster.length < 2 ? 'Waiting for friends. You can start with bots too.' : `${roster.length} players ready.`, 'lobby-msg');
  else msg(on ? 'A fight is on. You’ll be in the next one!' : 'Waiting for the host to start…', 'lobby-msg');
}

$('start').onclick = () => {
  unlockAudio();
  startHostMatch();
};
$('switch').onclick = () => {
  if (mode === 'host') switchTeam(0);
  else hostLink?.send({ t: 'team' } satisfies Msg);
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Snowball Fort', text: 'Join my snowball fight!', url });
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
  level = null;
  endMatchView();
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

// ---- throwing and building ----

function cellAt(px: number, py: number) {
  const [x, y] = view.toWorld(px, py);
  const cx = Math.floor(x),
    cy = Math.floor(y);
  if (cx < 0 || cy < 0 || cx >= W || cy >= H) return null;
  return { cx, cy };
}

function canBuildHere(cx: number, cy: number) {
  const row = myRow();
  if (!row || row[3] <= 0 || row[4] <= 0) return false;
  const [r0, r1] = buildRows(myTeam);
  return cy >= r0 && cy <= r1 && !blocks[cy * W + cx];
}

function doBuild(px: number, py: number) {
  if (!snap || (snap.ph !== 'build' && snap.ph !== 'fight')) return;
  const c = cellAt(px, py);
  if (!c || !canBuildHere(c.cx, c.cy)) return;
  if (world) world.build(myId, c.cx, c.cy);
  else hostLink?.send({ t: 'bd', cx: c.cx, cy: c.cy } satisfies Msg);
}

function doThrow(wx: number, wy: number) {
  const row = myRow();
  if (!snap || snap.ph !== 'fight' || !row || row[3] <= 0 || me.cd > 0) return;
  const dx = wx - me.x,
    dy = wy - me.y;
  if (Math.hypot(dx, dy) < 0.2) return;
  me.cd = COOLDOWN;
  sfx.throw();
  if (world) world.throw(myId, dx, dy, me.x, me.y);
  else hostLink?.send({ t: 'th', dx, dy, x: me.x, y: me.y } satisfies Msg);
}

// ---- controls ----

const touch = matchMedia('(pointer: coarse)').matches;
const keys = new Set<string>();
const stick: Stick & { id: number } = { cx: 0, cy: 0, r: 52, kx: 0, ky: 0, on: false, id: -1 };
const aim = { id: -1, px: 0, py: 0, wx: 0, wy: 0, lastCell: '' };
const mouse = { in: false, x: 0, y: 0, wx: 0, wy: 0 };

function inputDir(): [number, number] {
  let x = 0,
    y = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) x--;
  if (keys.has('ArrowRight') || keys.has('KeyD')) x++;
  if (keys.has('ArrowUp') || keys.has('KeyW')) y--;
  if (keys.has('ArrowDown') || keys.has('KeyS')) y++;
  if (stick.on) {
    x += stick.kx;
    y += stick.ky;
  }
  const l = Math.hypot(x, y);
  return l > 1 ? [x / l, y / l] : [x, y];
}

function layout() {
  const portrait = window.innerHeight > window.innerWidth * 1.2;
  const bottom = touch && portrait ? 150 : touch ? 8 : 26;
  view.layout(58, bottom);
  stick.r = 52;
  stick.cx = 24 + stick.r;
  stick.cy = window.innerHeight - Math.max(18, 0) - stick.r - 20;
}
addEventListener('resize', layout);
layout();

function setAim(px: number, py: number) {
  aim.px = px;
  aim.py = py;
  [aim.wx, aim.wy] = view.toWorld(px, py);
}

canvas.addEventListener('pointerdown', e => {
  if (!playing) return;
  e.preventDefault();
  unlockAudio();
  const inStick = touch && Math.hypot(e.clientX - stick.cx, e.clientY - stick.cy) < stick.r * 1.7;
  if (inStick && stick.id < 0) {
    stick.id = e.pointerId;
    stick.on = true;
    moveStick(e.clientX, e.clientY);
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  if (aim.id >= 0) return;
  aim.id = e.pointerId;
  canvas.setPointerCapture(e.pointerId);
  setAim(e.clientX, e.clientY);
  const build = buildMode || e.button === 2;
  if (build) {
    aim.lastCell = JSON.stringify(cellAt(e.clientX, e.clientY));
    doBuild(e.clientX, e.clientY);
    if (e.button === 2) aim.id = -1;
  } else doThrow(aim.wx, aim.wy);
});
canvas.addEventListener('pointermove', e => {
  mouse.in = true;
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  [mouse.wx, mouse.wy] = view.toWorld(e.clientX, e.clientY);
  if (e.pointerId === stick.id) moveStick(e.clientX, e.clientY);
  else if (e.pointerId === aim.id) {
    setAim(e.clientX, e.clientY);
    // drag to put down a row of blocks
    if (buildMode) {
      const c = JSON.stringify(cellAt(e.clientX, e.clientY));
      if (c !== aim.lastCell) {
        aim.lastCell = c;
        doBuild(e.clientX, e.clientY);
      }
    }
  }
});
const release = (e: PointerEvent) => {
  if (e.pointerId === stick.id) {
    stick.id = -1;
    stick.on = false;
    stick.kx = stick.ky = 0;
  }
  if (e.pointerId === aim.id) aim.id = -1;
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('pointerleave', () => (mouse.in = false));
canvas.addEventListener('contextmenu', e => e.preventDefault());

function moveStick(px: number, py: number) {
  let dx = (px - stick.cx) / stick.r,
    dy = (py - stick.cy) / stick.r;
  const l = Math.hypot(dx, dy);
  if (l > 1) {
    dx /= l;
    dy /= l;
  }
  // a small dead zone so a resting thumb doesn't drift
  if (l < 0.15) dx = dy = 0;
  stick.kx = dx;
  stick.ky = dy;
}

function toggleMode() {
  if (!snap || snap.ph !== 'fight') return;
  const row = myRow();
  if (!row || row[3] <= 0) return;
  buildMode = !buildMode;
}
$('mode').addEventListener('pointerdown', e => {
  e.preventDefault();
  toggleMode();
});

addEventListener('keydown', e => {
  if (!playing || (e.target as HTMLElement).tagName === 'INPUT') return;
  if (e.code === 'KeyB' || e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat) toggleMode();
    return;
  }
  if (e.code.startsWith('Arrow')) e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

const muteBtn = $('mute');
const paintMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
paintMute();
muteBtn.onclick = () => {
  setMuted(!isMuted());
  paintMute();
};
// stop pinch-zoom on iPhones mid-fight
document.addEventListener('gesturestart', e => e.preventDefault());

// ?join=CODE links (from the QR code) join right away
const joinCode = params.get('join');
if (joinCode) {
  $<HTMLInputElement>('code').value = cleanCode(joinCode);
  // someone new picks a name first; someone who's played before goes straight in
  if (localStorage.getItem('snowball-fort-name')) void join(joinCode);
  else {
    msg('Type your name, pick a coat color, then tap Join.');
    nameInput.focus();
  }
}

realize();
