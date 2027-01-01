import { realize } from '../../../shared/icons';
import { Campaign } from '../../../shared/levels';
import './style.css';
import QRCode from 'qrcode';
import { Mission, MISSIONS, type Player, type Result, type Snap } from './game';
import { COLORS, EMBLEMS, POWERS, levelOf, loadHero, powersAt, rankOf, saveHero, xpFor, type PowerId } from './academy';
import { drawHero } from './art';
import { MAX_PLAYERS, cleanCode, joinRoom, openRoom, type Host, type Link } from './net';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';

// The academy (your hero), the team room (solo, hosting or joining), and the results.

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const screens = { title: $('title'), lobby: $('lobby'), results: $('results') };
function showScreen(which: keyof typeof screens | null) {
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== which;
  if (which === 'title') paintAcademy();
}

// ---- your hero ----

const hero = loadHero();
const nameInput = $<HTMLInputElement>('name');
nameInput.value = hero.name;
nameInput.addEventListener('input', () => {
  hero.name = nameInput.value.trim().slice(0, 14) || 'Hero';
  saveHero(hero);
});
const myLevel = () => levelOf(hero.xp);
const meAsPlayer = (id: number): Player => ({ id, name: hero.name, color: hero.color, emblem: hero.emblem, level: myLevel() });

function swatches(box: HTMLElement, items: string[], isColor: boolean, pick: (v: string) => void, current: () => string) {
  box.innerHTML = '';
  for (const v of items) {
    const b = document.createElement('button');
    b.className = 'swatch';
    if (isColor) b.style.background = v;
    else b.textContent = v;
    b.setAttribute('aria-label', isColor ? 'Suit color' : 'Badge ' + v);
    b.onclick = () => {
      pick(v);
      saveHero(hero);
      paintAcademy();
    };
    box.append(b);
  }
  return () => box.querySelectorAll<HTMLElement>('.swatch').forEach((b, i) => b.classList.toggle('on', items[i] === current()));
}
const paintColors = swatches($('colors'), COLORS, true, v => (hero.color = v), () => hero.color);
const paintEmblems = swatches($('emblems'), EMBLEMS, false, v => (hero.emblem = v), () => hero.emblem);

const preview = $<HTMLCanvasElement>('preview');
let previewRaf = 0;
function paintPreview() {
  cancelAnimationFrame(previewRaf);
  const c = preview.getContext('2d')!;
  const loop = (now: number) => {
    if (screens.title.hidden) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 200, 200);
    c.fillStyle = 'rgba(255,210,63,0.18)';
    c.beginPath();
    c.arc(100, 100, 92, 0, Math.PI * 2);
    c.fill();
    const t = now / 1000;
    drawHero(c, 100, 178, 2.35, t, { color: hero.color, emblem: hero.emblem, face: 1, moving: false, punch: (t % 3) < 0.3 ? (t % 3) / 0.3 : 0 });
    previewRaf = requestAnimationFrame(loop);
  };
  previewRaf = requestAnimationFrame(loop);
}

function paintAcademy() {
  paintColors();
  paintEmblems();
  const lv = myLevel();
  $('rank').textContent = `Level ${lv} · ${rankOf(lv)}`;
  const a = xpFor(lv),
    b = xpFor(lv + 1);
  $('xp-bar').style.width = `${Math.min(100, ((hero.xp - a) / (b - a)) * 100)}%`;
  $('xp-text').textContent = `${hero.xp - a} / ${b - a} XP to level ${lv + 1}`;
  const ul = $('power-list');
  ul.innerHTML = '';
  for (const p of POWERS) {
    const li = document.createElement('li');
    const got = p.level <= lv;
    li.className = got ? 'got' : 'locked';
    li.innerHTML = `<span class="i"></span><span class="t"><b></b><small></small></span>`;
    li.querySelector('.i')!.textContent = got ? p.icon : '🔒';
    li.querySelector('b')!.textContent = p.name;
    li.querySelector('small')!.textContent = got ? p.what + (p.key ? ` (${p.key === 'Space' ? 'space' : 'key ' + p.key})` : '') : `Unlocks at level ${p.level}`;
    ul.append(li);
  }
  $('stats').textContent = hero.missions ? `Missions: ${hero.missions} · Wins: ${hero.wins} · Best score: ${hero.best}` : '';
  paintPreview();
}

// ---- the room ----

type Mode = 'solo' | 'host' | 'guest';
let mode: Mode = 'solo';
let mission: Mission | null = null;
let roster: Player[] = [];
let myId = 0;
let playing = false;
let sendTimer = 0;
let missionIds: number[] = [];

let room: Host | null = null;
const guests = new Map<number, Link>();
let nextId = 1;
let hostLink: Link | null = null;

type Msg =
  | { t: 'hello'; name: string; color: string; emblem: string; level: number }
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'lobby'; roster: Player[]; on: boolean }
  | { t: 'start'; level: number; players: Player[] }
  | { t: 'me'; x: number; y: number; f: number }
  | { t: 'pw'; p: PowerId }
  | { t: 'snap'; s: Snap }
  | { t: 'over'; res: Result };

const campaign = new Campaign('superhero-academy', MISSIONS, $('solo'));
/** The mission being played (or last played). */
let level = 0;

function msg(text: string, where: 'title-msg' | 'lobby-msg' | 'res-msg' = 'title-msg') {
  $(where).textContent = text;
}

$('solo').onclick = () => {
  unlockAudio();
  leaveRoom();
  mode = 'solo';
  myId = 0;
  roster = [meAsPlayer(0)];
  begin(roster, campaign.pick);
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
  roster = [meAsPlayer(0)];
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
    endView();
    mode = 'solo';
    showScreen('title');
    msg('The team room closed.');
  });
  const me = meAsPlayer(0);
  link.send({ t: 'hello', name: me.name, color: me.color, emblem: me.emblem, level: me.level } satisfies Msg);
  $('room-code').textContent = code;
}
$('join').onclick = () => join($<HTMLInputElement>('code').value);
$<HTMLInputElement>('code').addEventListener('keydown', e => {
  if (e.key === 'Enter') join($<HTMLInputElement>('code').value);
});

// ---- host ----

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
      const color = !taken.has(m.color) && COLORS.includes(m.color) ? m.color : (COLORS.find(c => !taken.has(c)) ?? COLORS[0]);
      roster.push({
        id,
        name: String(m.name || 'Hero').slice(0, 14),
        color,
        emblem: EMBLEMS.includes(m.emblem) ? m.emblem : EMBLEMS[0],
        level: Math.max(1, Math.min(99, Math.floor(Number(m.level) || 1))),
      });
      guests.set(id, link);
      link.send({ t: 'welcome', id } satisfies Msg);
      sendLobby();
    } else if (id >= 0) fromGuest(id, m);
  });
  link.onClose(() => {
    if (id < 0) return;
    guests.delete(id);
    roster = roster.filter(r => r.id !== id);
    if (playing) mission?.drop(id);
    missionIds = missionIds.filter(x => x !== id);
    sendLobby();
  });
}

function sendAll(m: Msg) {
  for (const l of guests.values()) l.send(m);
}
function sendLobby() {
  sendAll({ t: 'lobby', roster, on: playing });
  if (!screens.lobby.hidden) showLobby();
}

function fromGuest(id: number, m: Msg) {
  if (!playing || !missionIds.includes(id)) return;
  if (m.t === 'me') mission?.setPos(id, m.x, m.y, m.f);
  else if (m.t === 'pw') mission?.guestPower(id, m.p);
}

function startHost() {
  if (mode !== 'host') return;
  roster[0] = { ...meAsPlayer(0) };
  sendAll({ t: 'start', level: campaign.pick, players: roster });
  begin(roster, campaign.pick);
  sendLobby();
}

// ---- guest ----

function fromHost(m: Msg) {
  switch (m.t) {
    case 'welcome':
      myId = m.id;
      break;
    case 'full':
      msg(`That team is full (${MAX_PLAYERS} heroes).`);
      break;
    case 'lobby':
      roster = m.roster;
      if (!playing && screens.results.hidden) showLobby(m.on);
      else if (!screens.lobby.hidden) showLobby(m.on);
      break;
    case 'start':
      if (m.players.some(p => p.id === myId)) {
        roster = m.players;
        begin(m.players, m.level);
      }
      break;
    case 'snap':
      mission?.applySnap(m.s);
      break;
    case 'over':
      if (playing) finish(m.res);
      break;
  }
}

// ---- the mission ----

function begin(players: Player[], lv: number) {
  endView();
  level = Math.max(0, Math.min(MISSIONS.length - 1, Math.floor(Number(lv) || 0)));
  playing = true;
  missionIds = players.map(p => p.id);
  const me = players.find(p => p.id === myId) ?? meAsPlayer(myId);
  mission = new Mission({
    canvas,
    buttons: $('powers'),
    me,
    players,
    plan: MISSIONS[level],
    authority: mode !== 'guest',
    sendPower: p => hostLink?.send({ t: 'pw', p } satisfies Msg),
    onEnd: res => {
      if (mode === 'host') sendAll({ t: 'over', res });
      finish(res);
      if (mode === 'host') sendLobby();
    },
  });
  mission.start();
  if (new URLSearchParams(location.search).has('test')) (window as unknown as { mission: Mission }).mission = mission;
  showScreen(null);
  $('hud').hidden = false;
  $('powers').hidden = false;
  clearInterval(sendTimer);
  if (mode !== 'solo') sendTimer = window.setInterval(tick, 66);
}

function tick() {
  if (!mission) return;
  if (mode === 'guest') {
    const me = mission.me;
    if (me) hostLink?.send({ t: 'me', x: Math.round(me.x), y: Math.round(me.y), f: me.face } satisfies Msg);
  } else if (mode === 'host') sendAll({ t: 'snap', s: mission.snapshot() });
}

function endView() {
  mission?.stop();
  mission = null;
  playing = false;
  clearInterval(sendTimer);
  $('hud').hidden = true;
  $('powers').hidden = true;
}

function finish(res: Result) {
  endView();
  const name = (id: number) => roster.find(r => r.id === id)?.name ?? 'Someone';
  const color = (id: number) => roster.find(r => r.id === id)?.color ?? '#888';
  const sorted = res.scores.slice().sort((a, b) => b[1] - a[1]);
  const list = $('res-list');
  list.innerHTML = '';
  sorted.forEach(([id, score], i) => {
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
    what.textContent = `⭐ ${score}`;
    li.append(dot, who, what);
    list.append(li);
  });
  $('res-title').textContent = res.win ? 'Mission complete! 🏆' : `Mission over (wave ${res.wave})`;

  // XP: your score goes to your hero
  const mine = res.scores.find(([id]) => id === myId)?.[1] ?? 0;
  const before = levelOf(hero.xp);
  hero.xp += mine;
  hero.missions++;
  if (res.win) hero.wins++;
  hero.best = Math.max(hero.best, mine);
  saveHero(hero);
  const after = levelOf(hero.xp);
  $('res-xp').textContent = `+${mine} XP for ${hero.name}`;
  const lu = $('levelup');
  if (after > before) {
    const fresh = powersAt(after).filter(p => p.level > before);
    lu.innerHTML = '';
    const h = document.createElement('b');
    h.textContent = `LEVEL UP! Level ${after}: ${rankOf(after)}`;
    lu.append(h);
    for (const p of fresh) {
      const d = document.createElement('div');
      d.textContent = `New power: ${p.icon} ${p.name}! ${p.what}`;
      lu.append(d);
    }
    lu.hidden = false;
    setTimeout(() => sfx.level(), 300);
  } else lu.hidden = true;

  const more = res.win && campaign.win(level);
  $('again').textContent = more ? '🦸 Next mission' : res.win ? '🦸 Play again' : '🦸 Try again';
  msg(mode === 'guest' ? 'Waiting for the host to start the next mission…' : more ? `Next: ${MISSIONS[level + 1].name}. ${MISSIONS[level + 1].note}` : '', 'res-msg');
  $('again').hidden = mode === 'guest';
  $('to-lobby').hidden = mode !== 'host';
  showScreen('results');
}

$('again').onclick = () => {
  unlockAudio();
  if (mode === 'solo') $('solo').click();
  else if (mode === 'host') startHost();
};
$('to-lobby').onclick = () => showLobby();
$('menu').onclick = () => {
  leaveRoom();
  showScreen('title');
};
$('quit').onclick = () => {
  const b = $('quit');
  if (!b.dataset.armed) {
    b.dataset.armed = '1';
    b.textContent = 'Leave?';
    b.classList.add('wide');
    setTimeout(() => {
      delete b.dataset.armed;
      b.textContent = '✕';
      b.classList.remove('wide');
    }, 2500);
    return;
  }
  leaveRoom();
  showScreen('title');
};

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
    n.textContent = `${r.name}${r.id === myId ? ' (you)' : ''}${r.id === 0 ? ' 👑' : ''} · Lv ${r.level}`;
    n.title = `Level ${r.level}`;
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
  if (isHost) msg(roster.length < 2 ? 'Waiting for friends. You can start alone too.' : `${roster.length} heroes ready.`, 'lobby-msg');
  else msg(on ? 'A mission is on. You’ll be in the next one!' : 'Waiting for the host to start…', 'lobby-msg');
}

$('start').onclick = () => {
  unlockAudio();
  startHost();
};
$('share').onclick = async () => {
  const url = shareUrl();
  try {
    if (navigator.share) await navigator.share({ title: 'Superhero Academy', text: 'Join my hero team!', url });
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
  endView();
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
  myId = 0;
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
document.addEventListener('gesturestart', e => e.preventDefault());

showScreen('title');

const joinCode = new URLSearchParams(location.search).get('join');
if (joinCode) {
  $<HTMLInputElement>('code').value = cleanCode(joinCode);
  if (localStorage.getItem('superhero-academy-hero')) void join(joinCode);
  else {
    saveHero(hero);
    msg('Name your hero, pick a suit, then tap Join a friend.');
    nameInput.focus();
  }
}

realize();
