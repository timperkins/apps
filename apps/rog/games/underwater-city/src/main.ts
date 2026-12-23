import './style.css';
import { fillOf, finish, puff, shadow, tube, solid, blend } from '../../../shared/real';
import { icon, realize, surfaces, write } from '../../../shared/icons';
import { cleanCode } from './net';
import { isMuted, setMuted, sfx } from './audio';
import {
  apply,
  at,
  BUILDINGS,
  canBuild,
  catchUp,
  cleanCity,
  hasAir,
  H,
  INFO,
  newCity,
  ROCK_COST,
  sharkPos,
  canMove,
  seaOf,
  SEAS,
  unlocked,
  stats,
  tick,
  W,
  type Action,
  type City,
  type CityEvent,
  type Kind,
} from './game';
import { COLORS, hostCity, joinCity, MAX_PLAYERS, type Guest, type HostRoom, type PlayerInfo } from './online';

surfaces({ rock: ['stone', '#4a7c94'], steel: ['metal', '#3f7f9c'], sand: ['sand', '#d8c79a'] });

const app = document.querySelector<HTMLDivElement>('#app')!;
const SAVE_KEY = 'underwater-city-save';
const NAME_KEY = 'underwater-city-name';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => app.querySelector<T>(sel)!;

// ---------------------------------------------------------------------------
// Save
// ---------------------------------------------------------------------------
function loadCity(): City | null {
  try {
    return cleanCity(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null'));
  } catch {
    return null;
  }
}
function saveCity(c: City): void {
  c.savedAt = Date.now();
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(c));
  } catch {
    /* storage full or blocked: keep playing */
  }
}
const myName = () => localStorage.getItem(NAME_KEY) ?? '';

// ---------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------
const toastBox = document.createElement('div');
toastBox.className = 'toasts';
document.body.appendChild(toastBox);
function toast(text: string): void {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  toastBox.appendChild(el);
  while (toastBox.children.length > 3) toastBox.firstElementChild?.remove();
  setTimeout(() => el.remove(), 3200);
}

// ---------------------------------------------------------------------------
// Game state on this device
// ---------------------------------------------------------------------------
type Mode = 'solo' | 'host' | 'guest';
interface Play {
  mode: Mode;
  city: City;
  me: number;
  players: PlayerInfo[];
  room: HostRoom | null;
  guest: Guest | null;
  stateAt: number; // performance.now() of the last city change, for the guest's shark
}
let play: Play | null = null;
let stopGame: (() => void) | null = null;
let pendingJoin = cleanCode(new URLSearchParams(location.search).get('join') ?? '');
if (pendingJoin) history.replaceState(null, '', location.pathname);

function playerName(id: number | undefined): string {
  if (!play || play.mode === 'solo' || !id) return '';
  return play.players.find((p) => p.id === id)?.name ?? `Player ${id}`;
}

// ---------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------
function home(): void {
  stopGame?.();
  const saved = loadCity();
  app.innerHTML = `
    <div class="home">
      <div class="home-art">🐠🫧🏰🫧🐡</div>
      <h1 class="logo">Underwater City</h1>
      <p class="lead">Build a city under the sea for the fish people!</p>
      <button class="primary big" id="solo">${saved ? '🌊 Keep building' : '🌊 Start my city'}</button>
      <button class="big" id="friends">👥 Build with friends</button>
      ${saved ? `<p class="fine">Your city: 🐟 ${Math.floor(saved.pop)} fish people · ${'⭐'.repeat(saved.stars) || 'no stars yet'} · ${seaOf(saved).name}, sea ${saved.sea + 1} of ${SEAS.length}</p>` : ''}
      <div class="how">
        <h3>How to play</h3>
        <p>🐚 Build <b>Shell Houses</b> for fish people to live in.</p>
        <p>🫧 Every house needs a <b>Bubble Pump</b> close by for air.</p>
        <p>🌿 <b>Kelp Farms</b> feed them. More fish people pay more pearls.</p>
        <p>🦪 <b>Pearl Shops</b> give them jobs and make lots of pearls.</p>
        <p>🧰 Tap treasure chests. 🦈 Tap sharks before they steal your pearls!</p>
        <p>⭐ Get stars at ${seaOf(saved ?? { sea: 0 }).stars.join(', ')} fish people. Five stars open the next sea!</p>
      </div>
      <div class="row">
        <button class="ghost small" id="mute">${isMuted() ? '🔇 Sound off' : '🔊 Sound on'}</button>
        ${saved ? '<button class="ghost small" id="reset">🗑️ New city</button>' : ''}
      </div>
    </div>`;
  $('#solo').addEventListener('click', () => {
    let c = loadCity();
    if (!c) {
      c = newCity();
      saveCity(c);
    } else {
      const got = catchUp(c);
      if (got > 0) setTimeout(() => toast(`While you were away your city made ${got} pearls!`), 300);
    }
    startGame({ mode: 'solo', city: c, me: 1, players: [], room: null, guest: null, stateAt: performance.now() });
  });
  $('#friends').addEventListener('click', friends);
  $('#mute').addEventListener('click', () => {
    setMuted(!isMuted());
    home();
  });
  app.querySelector('#reset')?.addEventListener('click', () => {
    if (confirmTwice('#reset', 'Tap again to start over')) {
      localStorage.removeItem(SAVE_KEY);
      home();
    }
  });
}

let armed = '';
function confirmTwice(sel: string, label: string): boolean {
  if (armed === sel) {
    armed = '';
    return true;
  }
  armed = sel;
  const b = app.querySelector(sel);
  if (b) b.textContent = label;
  setTimeout(() => (armed = armed === sel ? '' : armed), 3000);
  return false;
}

// ---------------------------------------------------------------------------
// Friends
// ---------------------------------------------------------------------------
function friends(): void {
  stopGame?.();
  app.innerHTML = `
    <div class="home">
      <header class="top"><button class="ghost small" id="back">← Back</button><span>👥 Build with friends</span><span></span></header>
      <p class="lead">Build one city together, up to ${MAX_PLAYERS} players, each on their own device.</p>
      <label class="field">Your name <input id="name" maxlength="14" placeholder="Fish friend" value="${esc(myName())}" /></label>
      <button class="primary big" id="host">🏙️ Open my city to friends</button>
      <p class="fine">Friends build in your city with you and share your pearls. Keep this screen on.</p>
      <h3 class="center">Got a code?</h3>
      <div class="join-box">
        <input id="code" maxlength="4" autocapitalize="characters" autocomplete="off" placeholder="ABCD" value="${esc(pendingJoin)}" />
        <button id="join" class="primary">Join</button>
      </div>
      <p class="fine" id="msg"></p>
    </div>`;
  const nameIn = $<HTMLInputElement>('#name');
  const codeIn = $<HTMLInputElement>('#code');
  const msg = $('#msg');
  const busy = (b: boolean, text = '') => {
    $<HTMLButtonElement>('#host').disabled = b;
    $<HTMLButtonElement>('#join').disabled = b;
    msg.textContent = text;
  };
  const name = () => {
    const n = nameIn.value.trim().slice(0, 14);
    localStorage.setItem(NAME_KEY, n);
    return n || 'Fish friend';
  };
  $('#back').addEventListener('click', home);
  codeIn.addEventListener('input', () => (codeIn.value = cleanCode(codeIn.value)));
  $('#host').addEventListener('click', async () => {
    busy(true, 'Opening your city...');
    let c = loadCity();
    if (!c) c = newCity();
    else catchUp(c);
    const p: Play = { mode: 'host', city: c, me: 1, players: [], room: null, guest: null, stateAt: performance.now() };
    try {
      p.room = await hostCity(
        name(),
        (a, by) => runAction(p, a, by),
        () => {
          if (!p.room) return;
          const before = new Set(p.players.map((x) => x.id));
          p.players = p.room.players();
          for (const x of p.players) if (before.size && !before.has(x.id)) toast(`${x.name} joined your city!`);
          sendState(p);
          refreshPlayers();
        },
      );
    } catch (err) {
      busy(false, `Couldn't open your city: ${(err as Error).message}`);
      return;
    }
    p.players = p.room.players();
    startGame(p);
  });
  const join = async () => {
    const code = cleanCode(codeIn.value);
    if (code.length !== 4) {
      busy(false, 'Codes have 4 letters.');
      return;
    }
    busy(true, `Joining ${code}...`);
    let g: Guest;
    try {
      g = await joinCity(code, name());
    } catch (err) {
      busy(false, `Couldn't join: ${(err as Error).message}`);
      return;
    }
    pendingJoin = '';
    const p: Play = { mode: 'guest', city: newCity(1), me: 0, players: [], room: null, guest: g, stateAt: performance.now() };
    let started = false;
    g.onMessage((m) => {
      if (play !== p && started) return;
      if (m.t === 'welcome') p.me = m.you;
      else if (m.t === 'full') {
        g.close();
        busy(false, `That city is full (${MAX_PLAYERS} players).`);
      } else if (m.t === 'state') {
        const before = new Set(p.players.map((x) => x.id));
        p.city = m.city;
        p.stateAt = performance.now();
        const changed = JSON.stringify(p.players) !== JSON.stringify(m.players);
        for (const x of m.players) if (started && !before.has(x.id) && x.id !== p.me) toast(`${x.name} joined the city!`);
        p.players = m.players;
        if (!started) {
          started = true;
          startGame(p);
        } else if (changed) refreshPlayers();
      } else if (m.t === 'events') showEvents(m.events);
      else if (m.t === 'error') {
        sfx.bad();
        toast(m.text);
      }
    });
    g.onClose(() => {
      if (play === p) {
        toast('The city closed. Your friend left or lost the connection.');
        home();
      }
    });
  };
  $('#join').addEventListener('click', join);
  codeIn.addEventListener('keydown', (e) => e.key === 'Enter' && join());
  if (pendingJoin.length === 4) void join();
}

// ---------------------------------------------------------------------------
// Actions and events
// ---------------------------------------------------------------------------
function runAction(p: Play, a: Action, by: number): { events: CityEvent[]; error?: string } {
  const res = apply(p.city, a, by);
  if (res.events.length) {
    showEvents(res.events);
    p.room?.broadcast({ t: 'events', events: res.events });
    sendState(p);
  }
  return res;
}

function sendState(p: Play): void {
  if (p.mode !== 'host' || !p.room) return;
  p.room.broadcast({ t: 'state', city: p.city, players: p.players });
}

function doAction(a: Action): void {
  const p = play;
  if (!p) return;
  if (p.mode === 'guest') {
    p.guest?.send({ t: 'act', a });
    if (a.k === 'shark' && (p.city.shark?.hp ?? 1) <= 1) p.city.shark = null; // hide it right away; the host confirms
    return;
  }
  const res = runAction(p, a, p.me);
  if (res.error) {
    sfx.bad();
    toast(res.error);
  }
  draw.dirty = true;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  age: number;
}
const floaters: Floater[] = [];
let lastTap: { x: number; y: number } | null = null;

function showEvents(events: CityEvent[]): void {
  for (const e of events) {
    const who = playerName(e.by);
    const mine = !e.by || e.by === play?.me;
    if (e.kind === 'built') sfx.build();
    else if (e.kind === 'chest') sfx.coins();
    else if (e.kind === 'cleared') sfx.rock();
    else if (e.kind === 'scared') sfx.scared();
    else if (e.kind === 'shark') sfx.shark();
    else if (e.kind === 'bite') sfx.bite();
    else if (e.kind === 'star') sfx.star();
    if (e.kind === 'built') continue; // you can see it
    if (mine && lastTap && (e.kind === 'chest' || e.kind === 'cleared')) {
      floaters.push({ ...lastTap, text: e.text.split('! ').pop() ?? e.text, age: 0 });
      continue;
    }
    toast(who && !mine ? `${who}: ${e.text}` : e.text);
  }
  refreshBar();
}

// ---------------------------------------------------------------------------
// Game screen
// ---------------------------------------------------------------------------
let tool: Kind | 'remove' | null = 'house';
const draw = { dirty: true };

function startGame(p: Play): void {
  stopGame?.();
  play = p;
  app.innerHTML = `
    <div class="game">
      <header class="bar">
        <button class="ghost small" id="back">←</button>
        <span class="stat" id="pearls"></span>
        <span class="stat" id="pop"></span>
        <span class="stat" id="stars"></span>
      </header>
      <div id="players" class="players"></div>
      <div class="sea"><canvas id="cv"></canvas></div>
      <p class="hint" id="hint"></p>
      <button class="primary big" id="next-sea" hidden></button>
      <div class="tools" id="tools"></div>
    </div>`;
  $('#back').addEventListener('click', () => {
    if (p.mode !== 'solo' && !confirmTwice('#back', p.mode === 'host' ? 'Close city?' : 'Leave?')) return;
    leave();
  });
  $('#next-sea').addEventListener('click', () => doAction({ k: 'next' }));
  const cv = $<HTMLCanvasElement>('#cv');
  cv.addEventListener('pointerdown', (e) => onTap(cv, e));
  refreshTools();
  refreshBar();
  refreshPlayers();

  let raf = 0;
  let last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    render(cv, dt);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  const timers: ReturnType<typeof setInterval>[] = [];
  if (p.mode !== 'guest') {
    let lastBar = '';
    timers.push(
      setInterval(() => {
        const events = tick(p.city, 0.1);
        if (events.length) {
          showEvents(events);
          p.room?.broadcast({ t: 'events', events });
          sendState(p);
        }
        const key = `${Math.floor(p.city.pearls)}|${p.city.pop}`;
        if (key !== lastBar) {
          lastBar = key;
          refreshBar();
          refreshTools();
          refreshPlayers();
        }
      }, 100),
    );
    timers.push(setInterval(() => sendState(p), 500));
    timers.push(setInterval(() => saveCity(p.city), 4000));
  } else {
    timers.push(
      setInterval(() => {
        refreshBar();
        refreshTools();
        refreshPlayers();
      }, 300),
    );
  }
  const onHide = () => p.mode !== 'guest' && saveCity(p.city);
  window.addEventListener('pagehide', onHide);
  const onResize = () => (draw.dirty = true);
  window.addEventListener('resize', onResize);
  stopGame = () => {
    cancelAnimationFrame(raf);
    timers.forEach(clearInterval);
    window.removeEventListener('pagehide', onHide);
    window.removeEventListener('resize', onResize);
    if (p.mode !== 'guest') saveCity(p.city);
    stopGame = null;
    play = null;
  };
}

function leave(): void {
  const p = play;
  stopGame?.();
  p?.room?.close();
  p?.guest?.close();
  home();
}

function refreshBar(): void {
  const p = play;
  if (!p || !app.querySelector('#pearls')) return;
  const s = stats(p.city);
  $('#pearls').innerHTML = `⚪ <b>${Math.floor(p.city.pearls)}</b> <small>+${s.income}/s</small>`;
  $('#pop').innerHTML = `🐟 <b>${p.city.pop}</b><small>/${s.max}</small>`;
  $('#stars').textContent = `⭐ ${p.city.stars}/${seaOf(p.city).stars.length}`;
  const next = $('#next-sea');
  next.hidden = !canMove(p.city);
  if (!next.hidden) next.textContent = `🌊 Start a city in ${SEAS[p.city.sea + 1].name}`;
  $('#hint').textContent = hint(p.city);
}

function hint(c: City): string {
  const s = stats(c);
  const count = (k: Kind) => c.tiles.filter((t) => t.b === k).length;
  if (c.shark) return '🦈 Tap the shark!';
  if (!count('pump')) return '🫧 Start with a Bubble Pump, then put Shell Houses next to it.';
  if (s.noAir) return `🫧 ${s.noAir} house${s.noAir > 1 ? 's need' : ' needs'} air. Build a Bubble Pump within 2 squares.`;
  if (!count('house')) return '🐚 Build a Shell House near your Bubble Pump.';
  if (s.food < s.homes) return '🌿 The fish people are hungry. Build a Kelp Farm.';
  if (s.homes <= c.pop && s.food > s.homes) return '🐚 Every home is full. Build more homes.';
  if (c.pop >= 4 && !count('shop')) return '🦪 Build a Pearl Shop so fish people can work.';
  if (s.jobs < c.pop - 6 && c.pop >= 10) return '🦪 Lots of fish people need jobs. Build Pearl Shops.';
  const next = seaOf(c).stars[c.stars];
  if (next) return `${seaOf(c).name}: next ⭐ at ${next} fish people.`;
  if (canMove(c)) return '🏆 Mega City! Keep building, or swim on to a new sea.';
  return '🏆 Mega City! Keep building.';
}

let lastToolsHtml = '';
function refreshTools(): void {
  const p = play;
  const box = app.querySelector('#tools');
  if (!p || !box) return;
  const html =
    BUILDINGS.map((b) => {
      const locked = !unlocked(p.city, b.kind);
      const poor = p.city.pearls < b.cost;
      return `<button class="tool ${tool === b.kind ? 'on' : ''} ${locked ? 'locked' : ''} ${poor && !locked ? 'poor' : ''}" data-tool="${b.kind}">
        <span class="te">${locked ? '🔒' : b.emoji}</span><span class="tn">${b.name}</span><span class="tc">${locked ? `🐟${b.unlock}` : `⚪${b.cost}`}</span></button>`;
    }).join('') +
    `<button class="tool ${tool === 'remove' ? 'on' : ''}" data-tool="remove"><span class="te">🧹</span><span class="tn">Remove</span><span class="tc">½ back</span></button>`;
  if (!box.innerHTML || lastToolsHtml !== html) {
    lastToolsHtml = html;
    box.innerHTML = html;
    box.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((b) =>
      b.addEventListener('click', () => {
        const t = b.dataset.tool as Kind | 'remove';
        sfx.tap();
        if (t !== 'remove' && !unlocked(p.city, t)) {
          toast(`${INFO[t].name} unlocks at ${INFO[t].unlock} fish people. ${INFO[t].what}`);
          return;
        }
        tool = t;
        if (tool && tool !== 'remove') toast(`${INFO[tool].emoji} ${INFO[tool].name}: ${INFO[tool].what}`);
        refreshTools();
        draw.dirty = true;
      }),
    );
  }
}

let lastPlayersHtml = '';
function refreshPlayers(): void {
  const p = play;
  const box = app.querySelector('#players');
  if (!p || !box) return;
  if (p.mode === 'solo') {
    box.innerHTML = '';
    return;
  }
  const link = `${location.origin}${location.pathname}?join=${p.room?.code ?? p.guest?.code}`;
  const code = p.room?.code ?? p.guest?.code ?? '';
  const built = (id: number) => p.city.tiles.filter((t) => t.by === id && t.b).length;
  const html = `
    <div class="code">Code <b>${esc(code)}</b> ${p.mode === 'host' && 'share' in navigator ? '<button class="ghost tiny" id="share">Share</button>' : ''}</div>
    ${p.players
      .map((x) => `<span class="chip" style="--c:${COLORS[(x.id - 1) % COLORS.length]}">${esc(x.name)}${x.id === p.me ? ' (you)' : ''} · ${built(x.id)}</span>`)
      .join('')}
    ${p.players.length < 2 ? '<span class="fine">Friends type this code in "Got a code?"</span>' : ''}`;
  if (box.innerHTML && lastPlayersHtml === html) return;
  lastPlayersHtml = html;
  box.innerHTML = html;
  box.querySelector('#share')?.addEventListener('click', () => {
    void navigator.share({ title: 'Underwater City', text: `Build my underwater city with me! Code ${code}`, url: link }).catch(() => {});
  });
}

// ---------------------------------------------------------------------------
// Tapping the sea
// ---------------------------------------------------------------------------
let tileSize = 40;

function onTap(cv: HTMLCanvasElement, e: PointerEvent): void {
  const p = play;
  if (!p) return;
  const r = cv.getBoundingClientRect();
  const fx = (e.clientX - r.left) / tileSize;
  const fy = (e.clientY - r.top) / tileSize;
  // The shark first: a generous target, since it's moving.
  const sh = p.city.shark;
  if (sh) {
    const age = p.mode === 'guest' ? sh.age + (performance.now() - p.stateAt) / 1000 : sh.age;
    const pos = sharkPos(sh, age);
    if (Math.hypot(pos.x + 0.5 - fx, pos.y + 0.5 - fy) < 1.4) {
      doAction({ k: 'shark' });
      return;
    }
  }
  const x = Math.floor(fx);
  const y = Math.floor(fy);
  const t = at(p.city, x, y);
  if (!t) return;
  lastTap = { x: x + 0.5, y: y + 0.5 };
  if (t.g === 'chest') return doAction({ k: 'tap', x, y });
  if (t.g === 'rock') {
    if (p.city.pearls < ROCK_COST) {
      sfx.bad();
      toast(`Clearing a rock costs ${ROCK_COST} pearls.`);
      return;
    }
    return doAction({ k: 'tap', x, y });
  }
  if (t.b) {
    if (tool === 'remove') return doAction({ k: 'tap', x, y });
    const info = INFO[t.b];
    const who = playerName(t.by);
    let extra = '';
    if (t.b === 'house' || t.b === 'tower') extra = hasAir(p.city, x, y) ? '' : ' This one has no air!';
    toast(`${info.emoji} ${info.name}${who ? ` (built by ${who})` : ''}. ${info.what}${extra}`);
    return;
  }
  if (!tool) {
    toast('Pick something to build below.');
    return;
  }
  if (tool === 'remove') return;
  const why = canBuild(p.city, x, y, tool);
  if (why) {
    sfx.bad();
    toast(why);
    return;
  }
  doAction({ k: 'build', x, y, b: tool });
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
interface Swimmer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  e: string;
  s: number;
}
const swimmers: Swimmer[] = [];
const bubbles: { x: number; y: number; r: number; v: number }[] = [];
const FISH = ['🐟', '🐠', '🐡', '🐟', '🐠', '🦑', '🐙', '🦀'];
let clock = 0;

function fitCanvas(cv: HTMLCanvasElement): CanvasRenderingContext2D {
  const wrap = cv.parentElement!;
  const maxH = Math.max(320, window.innerHeight - 250);
  tileSize = Math.floor(Math.min(wrap.clientWidth / W, maxH / H));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = tileSize * W;
  const h = tileSize * H;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    cv.style.width = `${w}px`;
    cv.style.height = `${h}px`;
  }
  const ctx = cv.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

let seabed: HTMLCanvasElement | null = null;
let seabedSea = -1;
/** Rippled sand under deep water, with sunlight dancing over it. */
function drawSeabed(ctx: CanvasRenderingContext2D, w: number, h: number, T: number, sea: number): void {
  if (!seabed || seabedSea !== sea || seabed.width !== Math.round(w * 2)) {
    seabedSea = sea;
    seabed = document.createElement('canvas');
    seabed.width = Math.round(w * 2);
    seabed.height = Math.round(h * 2);
    const g = seabed.getContext('2d')!;
    g.scale(2, 2);
    g.fillStyle = fillOf(g, 'sand', 0, 0, T * 6, '#f0e0ac');
    g.fillRect(0, 0, w, h);
    // ripples left by the current
    for (let y = -T; y < h + T; y += T * 0.42) {
      g.beginPath();
      for (let x = 0; x <= w; x += 6) g.lineTo(x, y + Math.sin(x * 0.03 + y * 0.05) * T * 0.16 + Math.sin(x * 0.09 + y) * T * 0.05);
      g.strokeStyle = 'rgba(60,54,40,0.22)';
      g.lineWidth = T * 0.09;
      g.stroke();
      g.translate(0, -T * 0.07);
      g.strokeStyle = 'rgba(255,250,220,0.25)';
      g.lineWidth = T * 0.05;
      g.stroke();
      g.translate(0, T * 0.07);
    }
    const deep = g.createLinearGradient(0, 0, 0, h);
    deep.addColorStop(0, SEAS[sea].water[0]);
    deep.addColorStop(1, SEAS[sea].water[1]);
    g.fillStyle = deep;
    g.fillRect(0, 0, w, h);
  }
  ctx.drawImage(seabed, 0, 0, w, h);
  // the net of light that waves cast on the bottom
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(150,226,240,0.07)';
  ctx.lineWidth = T * 0.14;
  for (let k = 0; k < 2; k++)
    for (let j = 0; j < h / T + 2; j++) {
      ctx.beginPath();
      for (let x = -T; x <= w + T; x += T * 0.4) {
        const y = j * T + Math.sin(x * 0.045 + clock * 0.9 + j * 2 + k * 3) * T * 0.4 + Math.sin(x * 0.021 - clock * 0.6 + j) * T * 0.3;
        if (k) ctx.lineTo(x, y);
        else ctx.lineTo((y / h) * w, (x / w) * h);
      }
      ctx.stroke();
    }
  ctx.restore();
}

/** Ribbons of kelp that sway with the water. */
function drawKelp(ctx: CanvasRenderingContext2D, x: number, y: number, T: number, seed: number): void {
  for (let i = 0; i < 5; i++) {
    const s = Math.sin(clock * 1.6 + i + seed) * T * 0.07;
    const b = x + (i - 2) * T * 0.13;
    const l = T * (0.55 + ((i * 7 + seed) % 4) * 0.07);
    solid(ctx, tube([[b, y], [b - s, y - l * 0.35], [b + s, y - l * 0.7], [b + s * 2, y - l]], [T * 0.07, T * 0.11, T * 0.1, T * 0.03]), ['#4d7a2c', '#6a8c34', '#3a6428'][i % 3], T * 0.03, 0.3);
  }
}

function render(cv: HTMLCanvasElement, dt: number): void {
  const p = play;
  if (!p) return;
  clock += dt;
  const ctx = fitCanvas(cv);
  const T = tileSize;
  const c = p.city;
  const w = T * W;
  const h = T * H;

  drawSeabed(ctx, w, h, T, c.sea);

  // Where the air and gardens reach, while that tool is picked
  const showRange: Kind | null = tool === 'pump' ? 'pump' : tool === 'garden' ? 'garden' : tool === 'school' ? 'school' : null;

  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const t = c.tiles[y * W + x];
      const px = x * T;
      const py = y * T;
      // a faint raked square, so you can see where things go
      roundRect(ctx, px + 1.5, py + 1.5, T - 3, T - 3, T * 0.16);
      ctx.fillStyle = (x + y) % 2 ? 'rgba(255, 240, 200, 0.10)' : 'rgba(10, 30, 40, 0.07)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(8, 34, 46, 0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();
      if (showRange) {
        let near = false;
        for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2 && !near; dx++) if (at(c, x + dx, y + dy)?.b === showRange) near = true;
        if (near) {
          ctx.fillStyle = showRange === 'pump' ? 'rgba(127, 214, 245, 0.35)' : showRange === 'garden' ? 'rgba(255, 127, 110, 0.3)' : 'rgba(180, 140, 255, 0.3)';
          ctx.fill();
        }
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (t.g === 'rock') {
        shadow(ctx, px + T * 0.55, py + T * 0.78, T * 0.48, T * 0.2, 0.6);
        ctx.save();
        ctx.translate(px + T / 2, py + T * 0.5);
        ctx.scale((x + y) % 2 ? 1 : -1, 1);
        icon(ctx, '🪨', 0, 0, T * 0.86);
        ctx.restore();
      } else if (t.g === 'chest') {
        const bob = Math.sin(clock * 3 + x + y) * T * 0.02;
        shadow(ctx, px + T * 0.55, py + T * 0.82, T * 0.44, T * 0.16, 0.6);
        icon(ctx, '🧰', px + T / 2, py + T * 0.5 + bob, T * 0.76);
        if (Math.sin(clock * 4 + x * 7) > 0.6) puff(ctx, px + T * 0.72, py + T * 0.28, T * 0.16, '#fff0b0', 0.9);
      } else if (t.b) {
        const info = INFO[t.b];
        // a round stone base in the building's own color
        shadow(ctx, px + T * 0.54, py + T * 0.72, T * 0.5, T * 0.32, 0.6);
        const base = new Path2D();
        base.ellipse(px + T / 2, py + T * 0.66, T * 0.44, T * 0.27, 0, 0, Math.PI * 2);
        solid(ctx, base, fillOf(ctx, 'stone', 0, 0, T * 0.9, blend(info.color, '#c8bca4', 0.45)), T * 0.07, 0.25);
        if (p.mode !== 'solo' && t.by) {
          ctx.strokeStyle = COLORS[(t.by - 1) % COLORS.length];
          ctx.lineWidth = 2.5;
          ctx.stroke(base);
        }
        if (t.b === 'kelp') drawKelp(ctx, px + T / 2, py + T * 0.74, T, x + y);
        else icon(ctx, info.emoji, px + T / 2, py + T * 0.42, T * (t.b === 'palace' || t.b === 'statue' ? 0.92 : 0.78));
        if ((t.b === 'house' || t.b === 'tower') && !hasAir(c, x, y)) {
          ctx.fillStyle = '#ff4d4d';
          ctx.beginPath();
          ctx.arc(px + T * 0.8, py + T * 0.22, T * 0.16, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.font = `bold ${T * 0.24}px sans-serif`;
          ctx.fillText('!', px + T * 0.8, py + T * 0.23);
        }
        if (t.b === 'pump' && Math.random() < dt * 2) bubbles.push({ x: px + T / 2, y: py + T * 0.3, r: 2 + Math.random() * 3, v: 25 + Math.random() * 20 });
      }
    }

  // Fish people swimming around town
  const want = Math.min(c.pop, 50);
  while (swimmers.length < want) {
    swimmers.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 12, e: FISH[swimmers.length % FISH.length], s: 0.45 + Math.random() * 0.15 });
  }
  swimmers.length = want;
  for (const f of swimmers) {
    f.vx += (Math.random() - 0.5) * 20 * dt;
    f.vy += (Math.random() - 0.5) * 10 * dt;
    f.vx = Math.max(-35, Math.min(35, f.vx));
    f.vy = Math.max(-12, Math.min(12, f.vy));
    if (Math.abs(f.vx) < 6) f.vx = f.vx < 0 ? -6 : 6;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.x < 0 || f.x > w) f.vx *= -1;
    if (f.y < 0 || f.y > h) f.vy *= -1;
    f.x = Math.max(0, Math.min(w, f.x));
    f.y = Math.max(0, Math.min(h, f.y));
    ctx.save();
    ctx.translate(f.x, f.y);
    if (f.vx > 0) ctx.scale(-1, 1); // fish emoji face left
    ctx.rotate(Math.sin(clock * 6 + f.s * 90) * 0.06);
    icon(ctx, f.e, 0, 0, T * f.s * 1.25);
    ctx.restore();
  }

  // Bubbles
  if (Math.random() < dt * 1.5) bubbles.push({ x: Math.random() * w, y: h, r: 2 + Math.random() * 4, v: 20 + Math.random() * 30 });
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.2;
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    b.y -= b.v * dt;
    b.x += Math.sin(clock * 3 + b.y * 0.05) * 0.3;
    if (b.y < -10) {
      bubbles.splice(i, 1);
      continue;
    }
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (bubbles.length > 80) bubbles.splice(0, bubbles.length - 80);

  // Shark
  const sh = c.shark;
  if (sh) {
    const age = p.mode === 'guest' ? sh.age + (performance.now() - p.stateAt) / 1000 : sh.age;
    const pos = sharkPos(sh, age);
    const sx = (pos.x + 0.5) * T;
    const sy = (pos.y + 0.5) * T + Math.sin(clock * 5) * T * 0.08;
    ctx.save();
    puff(ctx, sx, sy, T * 1.5, '#d8201c', 0.3 + 0.2 * Math.sin(clock * 8));
    shadow(ctx, sx + T * 0.3, sy + T * 0.7, T * 1.1, T * 0.35, 0.6);
    ctx.globalAlpha = 1;
    ctx.translate(sx, sy);
    if (sh.x1 > sh.x0) ctx.scale(-1, 1);
    ctx.rotate(Math.sin(clock * 4) * 0.05);
    icon(ctx, '🦈', 0, 0, T * 2.1);
    ctx.restore();
  }

  finish(ctx, w, h, 'rgba(160,240,255,0.2)', 0.5);

  // Floating "+30" texts
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${T * 0.38}px sans-serif`;
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.age += dt;
    if (f.age > 1.4) {
      floaters.splice(i, 1);
      continue;
    }
    ctx.globalAlpha = 1 - f.age / 1.4;
    ctx.fillStyle = '#fff3a8';
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 3;
    const yy = (f.y - f.age) * T;
    write(ctx, f.text, f.x * T, yy, undefined, 'stroke');
    write(ctx, f.text, f.x * T, yy);
    ctx.globalAlpha = 1;
  }
  draw.dirty = false;
}

// Test hook: with ?net=tabs (two-tab testing), expose this device's game for scripts.
if (new URLSearchParams(location.search).get('net') === 'tabs') (window as unknown as { uc: () => Play | null }).uc = () => play;

// ---------------------------------------------------------------------------
if (pendingJoin) friends();
else home();

// every emoji on the page becomes a painting
realize();
