// Blocky Monster Brawl: pick a blocky monster and knock the others off a floating island.
// The menus, HUD, keyboard and touch controls live here. The rules are in game.ts and the 3D in render.ts.
import './style.css';
import type { GameModule } from '../types';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { Game, MONSTERS, applySnap, coast, snapGame, type Difficulty, type GameEvent, type Input, type MonsterDef, type Snap, type Theme } from './game';
import { coopBadge, coopMenu, every } from '../coop/ui';
import { MAX_PLAYERS, type FriendSession, type HostSession, type Session } from '../coop/session';
import { Renderer, SLOT_COLORS, portrait } from './render';
import { isMuted, play, setMuted, unlockAudio } from './audio';
import { recordBest, recordStat } from '../../hub/account';
import { roundOver } from '../../hub/ocoins';
import { takeBoost } from '../../hub/boosts';
import { gameFinished, gameStarted } from '../../lab';

const GAME_ID = 'monster-brawl';
const PREFS_KEY = 'monster-brawl-prefs';
const COOP_PREFIX = 'trom-monster-brawl-';

type Mode = 'brawl' | 'duel';
type ArenaPick = Theme | 'random';
interface Prefs { monster: string; mode: Mode; difficulty: Difficulty; arena: ArenaPick; wins: number }

function loadPrefs(): Prefs {
  const d: Prefs = { monster: 'rocko', mode: 'brawl', difficulty: 'normal', arena: 'random', wins: 0 };
  try {
    return { ...d, ...(JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') as Partial<Prefs>) };
  } catch {
    return d;
  }
}
function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}
function tap(b: HTMLElement, fn: () => void) {
  b.addEventListener('click', (e) => {
    e.preventDefault();
    unlockAudio();
    fn();
  });
}

const THEME_NAMES: Record<Theme, string> = { meadow: 'Sky Meadow', lava: 'Lava Pit', ice: 'Slippy Ice' };
const POWER_TEXT = { giant: 'GIANT!', speed: 'SPEED!', heal: 'HEALED!' };

/** One monster in a match. `slot` is the player (0 is the host, 1 to 3 are friends), or -1 for a bot. */
interface Pick { def: MonsterDef; human: boolean; slot: number }
interface NetPick { id: string; slot: number }
type ToFriend =
  | { t: 'lobby'; players: { slot: number; monster: string }[] }
  | { t: 'start'; picks: NetPick[]; theme: Theme; difficulty: Difficulty }
  /** On the fast lane, with no events: those come in 'ev' on the reliable channel. */
  | { t: 's'; s: Snap; ev: GameEvent[] }
  | { t: 'ev'; ev: GameEvent[] };
type ToHost =
  | { t: 'pick'; monster: string }
  /** On the fast lane. j, a and s count presses since you joined (so a lost packet loses none); n counts up. */
  | { t: 'in'; mx: number; mz: number; j: number; a: number; s: number; n?: number };
const monster = (id: string) => MONSTERS.find((m) => m.id === id) ?? MONSTERS[0];

const mount: GameModule['mount'] = (root, { onExit }) => {
  if (!hasWebGL2()) return showNo3D(root, 'Blocky Monster Brawl', onExit);
  const prefs = loadPrefs();
  const wrap = el('div', 'mb');
  root.appendChild(wrap);
  const touch = matchMedia('(pointer: coarse)').matches;

  let game: Game | null = null;
  let view: Renderer | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let raf = 0;
  let last = 0;
  let paused = false;
  let ended = false;
  let lastCount = 4;
  let lastPicks: Pick[] = [];
  let slots: number[] = []; // fighter index -> player slot, -1 for bots
  let meIdx = 0; // which fighter is mine

  // ---------- playing together ----------
  let net: Session | null = null;
  const friendPicks = new Map<number, string>(); // host: each friend's monster
  const friendIn = new Map<number, { mx: number; mz: number; j: boolean; a: boolean; s: boolean }>();
  let lobbyPlayers: { slot: number; monster: string }[] = []; // friend: who is in the lobby
  let evBuf: GameEvent[] = [];
  const snapRate = every(20), sendRate = every(30);
  const sent = { j: 0, a: 0, s: 0, n: 0 };
  /** Host: the last press counts and packet number from each friend. */
  const friendSeen = new Map<number, { j: number; a: number; s: number; n: number }>();
  let badge: ReturnType<typeof coopBadge> | null = null;
  let redrawLobby: (() => void) | null = null; // the host's menu is up
  const lobbyChanged = () => { if (!game) (redrawLobby ? redrawLobby() : showMenu()); };
  const isHost = () => net?.role === 'host';
  const isFriend = () => net?.role === 'friend';
  const toFriends = (m: ToFriend) => { if (net?.role === 'host') net.broadcast(m); };
  const toHost = (m: ToHost) => { if (net?.role === 'friend') net.send(m); };
  const toHostFast = (m: ToHost) => { if (net?.role === 'friend') net.sendFast(m); };
  // everyone in the next brawl: just you when playing alone, you and your friends when hosting
  const lobbyList = () => (net?.role === 'friend'
    ? lobbyPlayers
    : [{ slot: 0, monster: prefs.monster }, ...(net?.role === 'host' ? net.friends().map((sl) => ({ slot: sl, monster: friendPicks.get(sl) ?? 'rocko' })) : [])]);
  const sendLobby = () => toFriends({ t: 'lobby', players: lobbyList() });
  const refreshBadge = () => {
    if (!badge) return;
    if (!net) return badge.set('', [], 0);
    if (net.role === 'host') badge.set(net.code, [0, ...net.friends()], 0);
    else badge.set(net.code, lobbyPlayers.map((p) => p.slot), net.slot);
  };
  function endNet() {
    net?.close();
    net = null;
    friendPicks.clear();
    friendIn.clear();
    friendSeen.clear();
    lobbyPlayers = [];
  }
  function startHosting(s: HostSession) {
    endNet();
    net = s;
    s.onJoin((sl) => {
      if (net !== s) return;
      friendPicks.set(sl, MONSTERS[sl % MONSTERS.length].id);
      play('pickup');
      sendLobby();
      if (!game) lobbyChanged();
      else if (toast) showToast(`Player ${sl + 1} joined! They can play next round.`, '#fff');
    });
    s.onLeave((sl) => {
      if (net !== s) return;
      friendPicks.delete(sl);
      friendIn.delete(sl);
      friendSeen.delete(sl);
      // a friend who leaves mid-brawl turns into a bot
      const i = slots.indexOf(sl);
      if (game && i >= 0) { game.fighters[i].human = false; slots[i] = -1; }
      sendLobby();
      if (!game) lobbyChanged();
      else if (toast) showToast(`Player ${sl + 1} left.`, '#fff');
    });
    s.onMessage((sl, raw) => {
      const m = raw as ToHost;
      if (net !== s || !m) return;
      if (m.t === 'pick' && MONSTERS.some((x) => x.id === m.monster)) {
        friendPicks.set(sl, m.monster);
        sendLobby();
        lobbyChanged();
      } else if (m.t === 'in') {
        const cur = friendIn.get(sl);
        const fresh = !friendSeen.has(sl);
        const seen = friendSeen.get(sl) ?? { j: 0, a: 0, s: 0, n: 0 };
        // the fast lane can deliver out of order: skip a late packet
        if (typeof m.n === 'number') { if (m.n <= seen.n) return; seen.n = m.n; }
        const j = Number(m.j) || 0, a = Number(m.a) || 0, sp = Number(m.s) || 0;
        friendIn.set(sl, {
          mx: Math.max(-1, Math.min(1, Number(m.mx) || 0)), mz: Math.max(-1, Math.min(1, Number(m.mz) || 0)),
          // the first packet only sets where the counts start
          j: (cur?.j ?? false) || (!fresh && j > seen.j), a: (cur?.a ?? false) || (!fresh && a > seen.a), s: (cur?.s ?? false) || (!fresh && sp > seen.s),
        });
        seen.j = Math.max(seen.j, j); seen.a = Math.max(seen.a, a); seen.s = Math.max(seen.s, sp);
        friendSeen.set(sl, seen);
      }
    });
    showMenu();
  }
  function startFriend(s: FriendSession) {
    endNet();
    net = s;
    s.onMessage((raw) => {
      const m = raw as ToFriend;
      if (net !== s || !m) return;
      if (m.t === 'lobby') {
        lobbyPlayers = m.players;
        if (!game || ended) showFriendLobby();
      } else if (m.t === 'start') {
        const picks = m.picks.map((p) => ({ def: monster(p.id), human: p.slot >= 0, slot: p.slot }));
        startGame(picks, m.theme, m.difficulty);
      } else if (m.t === 'ev' && game && view) {
        handleEvents(m.ev);
        view.handle(m.ev);
      } else if (m.t === 's' && game && view) {
        applySnap(game, m.s);
        handleEvents(m.ev);
        view.handle(m.ev);
      }
    });
    s.onClose(() => {
      if (net !== s) return;
      net = null;
      showMenu();
      alertBox('The host stopped playing.');
    });
    toHost({ t: 'pick', monster: prefs.monster });
    showFriendLobby();
  }
  function alertBox(text: string) {
    const o = el('div', 'mb-overlay', `<div class="mb-panel"><h2>Oops</h2><p class="mb-dim">${text}</p><button class="mb-btn" type="button">OK</button></div>`);
    tap(o.querySelector('button')!, () => o.remove());
    wrap.appendChild(o);
  }
  const cleanups: (() => void)[] = [];

  // ---------- input ----------
  const keys = new Set<string>();
  const pressed = { jump: false, attack: false, special: false };
  const stick = { x: 0, z: 0 };
  const onKey = (e: KeyboardEvent, down: boolean) => {
    if (!game) return;
    const k = e.key.toLowerCase();
    const known = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', ' ', 'j', 'k', 'z', 'x', 'f', 'g', 'l', 'escape', 'p'];
    if (!known.includes(k)) return;
    e.preventDefault();
    if (down && !keys.has(k)) {
      if (k === ' ' || k === 'l') pressed.jump = true;
      if (k === 'j' || k === 'z' || k === 'f') pressed.attack = true;
      if (k === 'k' || k === 'x' || k === 'g') pressed.special = true;
      if ((k === 'escape' || k === 'p') && !ended) togglePause();
    }
    if (down) keys.add(k);
    else keys.delete(k);
  };
  const kd = (e: KeyboardEvent) => onKey(e, true);
  const ku = (e: KeyboardEvent) => onKey(e, false);
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  const blur = () => keys.clear();
  window.addEventListener('blur', blur);
  cleanups.push(() => {
    window.removeEventListener('keydown', kd);
    window.removeEventListener('keyup', ku);
    window.removeEventListener('blur', blur);
  });

  function humanInput(): Input {
    let mx = stick.x, mz = stick.z;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
    if (keys.has('d') || keys.has('arrowright')) mx += 1;
    if (keys.has('w') || keys.has('arrowup')) mz -= 1;
    if (keys.has('s') || keys.has('arrowdown')) mz += 1;
    const inp = { mx, mz, ...pressed };
    pressed.jump = pressed.attack = pressed.special = false;
    return inp;
  }

  // ---------- menu ----------
  function showMenu() {
    if (isFriend()) return showFriendLobby();
    stopGame();
    wrap.innerHTML = '';
    badge = null;
    const menu = el('div', 'mb-menu');
    menu.innerHTML = `
      <div class="mb-menu-top">
        <button class="mb-icon mb-exit" type="button" aria-label="Back to games">✕</button>
        <button class="mb-icon mb-mute" type="button" aria-label="Sound">${isMuted() ? '🔇' : '🔊'}</button>
      </div>
      <h1 class="mb-logo"><span>BLOCKY</span> MONSTER <b>BRAWL</b></h1>
      <p class="mb-sub">Knock the other monsters off the island! More damage % = they fly further.</p>
      <div class="mb-grid"></div>
      <div class="mb-info"></div>
      <div class="mb-opts">
        <div class="mb-opt"><span>Mode</span><div class="mb-seg" data-k="mode"></div></div>
        <div class="mb-opt"><span>Bots</span><div class="mb-seg" data-k="difficulty"></div></div>
        <div class="mb-opt"><span>Arena</span><div class="mb-seg" data-k="arena"></div></div>
      </div>
      <div class="mb-lobby"></div>
      <button class="mb-go" type="button">BRAWL!</button>
      <button class="mb-friends" type="button">${isHost() ? 'Stop playing with friends' : '👥 Play with friends (up to 4)'}</button>
      <p class="mb-help">${touch ? 'Left thumb: move. Buttons: jump, hit and special.' : '<b>WASD</b>/arrows move · <b>Space</b> jump · <b>J</b> hit · <b>K</b> special · <b>P</b> pause'}${prefs.wins ? ` · 🏆 ${prefs.wins} win${prefs.wins === 1 ? '' : 's'}` : ''}</p>`;
    wrap.appendChild(menu);
    tap(menu.querySelector('.mb-exit')!, onExit);
    const muteBtn = menu.querySelector<HTMLButtonElement>('.mb-mute')!;
    tap(muteBtn, () => { setMuted(!isMuted()); muteBtn.textContent = isMuted() ? '🔇' : '🔊'; });

    const grid = menu.querySelector('.mb-grid')!;
    const info = menu.querySelector('.mb-info')!;
    const bars = (v: number, lo: number, hi: number) => {
      const n = Math.max(1, Math.min(5, Math.round(1 + ((v - lo) / (hi - lo)) * 4)));
      return '<i class="on"></i>'.repeat(n) + '<i></i>'.repeat(5 - n);
    };
    const showInfo = (d: MonsterDef) => {
      info.innerHTML = `<div class="mb-info-pic" style="--c:${d.color}">${portrait(d)}</div>
        <div class="mb-info-text"><b>${d.name}</b> <em>Special: ${d.specialName}</em><p>${d.desc}</p>
        <div class="mb-stats"><span>Speed</span><div>${bars(d.speed, 4.6, 7.2)}</div><span>Power</span><div>${bars(d.power, 0.9, 1.2)}</div><span>Weight</span><div>${bars(d.weight, 0.8, 1.45)}</div><span>Jumps</span><div>${'<i class="on"></i>'.repeat(d.jumps)}</div></div></div>`;
    };
    for (const d of MONSTERS) {
      const b = el('button', 'mb-card' + (d.id === prefs.monster ? ' on' : ''), `<div class="mb-pic" style="--c:${d.color}">${portrait(d)}</div><span>${d.name}</span>`);
      b.type = 'button';
      tap(b, () => {
        prefs.monster = d.id;
        savePrefs(prefs);
        sendLobby();
        drawLobby();
        grid.querySelectorAll('.mb-card').forEach((c) => c.classList.toggle('on', c === b));
        showInfo(d);
        play('tap');
      });
      grid.appendChild(b);
    }
    showInfo(MONSTERS.find((m) => m.id === prefs.monster) ?? MONSTERS[0]);

    const segs: Record<string, [string, string][]> = {
      mode: [['brawl', 'Brawl (4)'], ['duel', 'Duel (1v1)']],
      difficulty: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']],
      arena: [['random', '🎲'], ['meadow', '🌿'], ['lava', '🌋'], ['ice', '❄️']],
    };
    menu.querySelectorAll<HTMLElement>('.mb-seg').forEach((seg) => {
      const k = seg.dataset.k as 'mode' | 'difficulty' | 'arena';
      for (const [v, label] of segs[k]) {
        const b = el('button', prefs[k] === v ? 'on' : '', label);
        b.type = 'button';
        if (k === 'arena') b.title = v === 'random' ? 'Random' : THEME_NAMES[v as Theme];
        tap(b, () => {
          (prefs as unknown as Record<string, string>)[k] = v;
          savePrefs(prefs);
          seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
          play('tap');
        });
        seg.appendChild(b);
      }
    });
    const lobbyEl = menu.querySelector<HTMLElement>('.mb-lobby')!;
    function drawLobby() {
      if (net?.role !== 'host') { lobbyEl.hidden = true; return; }
      lobbyEl.hidden = false;
      const players = lobbyList();
      const n = players.length;
      lobbyEl.innerHTML = `<div class="mb-code">Code <b>${net.code}</b></div>
        <p class="mb-dim">Friends open Blocky Monster Brawl, tap <b>Play with friends</b> and type this code.</p>
        <div class="mb-players">${players.map((p) => `<div class="mb-player" style="--s:${SLOT_COLORS[p.slot]}"><div class="mb-ppic" style="--c:${monster(p.monster).color}">${portrait(monster(p.monster))}</div><span>${p.slot === 0 ? 'You' : 'Player ' + (p.slot + 1)}</span></div>`).join('')}
        ${Array.from({ length: MAX_PLAYERS - n }, () => `<div class="mb-player empty"><div class="mb-ppic">?</div><span>${prefs.mode === 'duel' ? 'Empty' : 'Bot'}</span></div>`).join('')}</div>`;
    }
    drawLobby();
    redrawLobby = drawLobby;
    const modeSeg = menu.querySelector<HTMLElement>('.mb-seg[data-k=mode]')!;
    if (isHost()) {
      // with friends, Mode picks whether bots fill the empty spots
      const [b1, b2] = modeSeg.querySelectorAll('button');
      b1.textContent = 'Fill with bots';
      b2.textContent = 'No bots';
    }
    modeSeg.addEventListener('click', () => setTimeout(drawLobby, 0));
    tap(menu.querySelector('.mb-friends')!, () => {
      if (isHost()) { endNet(); showMenu(); return; }
      if (isFriend()) return;
      coopMenu(wrap, { title: 'Blocky Monster Brawl', prefix: COOP_PREFIX, onHosted: startHosting, onJoined: startFriend });
    });
    tap(menu.querySelector('.mb-go')!, hostStart);
  }

  /** Who plays: you (and friends), then bots for the empty spots. */
  function hostStart() {
    const humans: Pick[] = lobbyList().map((p) => ({ def: monster(p.monster), human: true, slot: p.slot }));
    const used = new Set(humans.map((p) => p.def.id));
    const others = MONSTERS.filter((m) => !used.has(m.id)).sort(() => Math.random() - 0.5);
    let bots = prefs.mode === 'duel' ? (net ? 0 : 1) : 4 - humans.length;
    if (humans.length + bots < 2) bots = 1;
    const picks = [...humans];
    for (let i = 0; i < bots; i++) picks.push({ def: others[i % others.length], human: false, slot: -1 });
    startGame(picks);
  }

  /** A friend's screen before the host starts: pick your monster and wait. */
  function showFriendLobby() {
    stopGame();
    redrawLobby = null;
    wrap.innerHTML = '';
    const me = net?.role === 'friend' ? net.slot : 1;
    const box = el('div', 'mb-menu');
    box.innerHTML = `
      <div class="mb-menu-top"><button class="mb-icon mb-exit" type="button" aria-label="Leave">✕</button><span></span></div>
      <h1 class="mb-logo"><span>BLOCKY</span> MONSTER <b>BRAWL</b></h1>
      <p class="mb-sub">You're <b style="color:${SLOT_COLORS[me]}">Player ${me + 1}</b>. Pick your monster. The host starts the brawl.</p>
      <div class="mb-grid"></div>
      <div class="mb-lobby"><div class="mb-players">${lobbyPlayers.map((p) => `<div class="mb-player" style="--s:${SLOT_COLORS[p.slot]}"><div class="mb-ppic" style="--c:${monster(p.monster).color}">${portrait(monster(p.monster))}</div><span>${p.slot === me ? 'You' : p.slot === 0 ? 'Host' : 'Player ' + (p.slot + 1)}</span></div>`).join('')}</div>
      <p class="mb-dim mb-wait">Waiting for the host to start…</p></div>`;
    wrap.appendChild(box);
    tap(box.querySelector('.mb-exit')!, () => { endNet(); showMenu(); });
    const grid = box.querySelector('.mb-grid')!;
    for (const d of MONSTERS) {
      const b = el('button', 'mb-card' + (d.id === prefs.monster ? ' on' : ''), `<div class="mb-pic" style="--c:${d.color}">${portrait(d)}</div><span>${d.name}</span>`);
      b.type = 'button';
      tap(b, () => {
        prefs.monster = d.id;
        savePrefs(prefs);
        grid.querySelectorAll('.mb-card').forEach((c) => c.classList.toggle('on', c === b));
        toHost({ t: 'pick', monster: d.id });
        play('tap');
      });
      grid.appendChild(b);
    }
  }

  // ---------- the match ----------
  let hud: HTMLElement, banner: HTMLElement, toast: HTMLElement, timerEl: HTMLElement;
  let cards: HTMLElement[] = [];
  let specialBtn: HTMLElement | null = null;
  let pauseEl: HTMLElement;
  let resize: ResizeObserver | null = null;

  function startGame(picks: Pick[], netTheme?: Theme, netDiff?: Difficulty) {
    stopGame();
    redrawLobby = null;
    lastPicks = picks;
    slots = picks.map((p) => p.slot);
    const mySlot = net?.role === 'friend' ? net.slot : 0;
    meIdx = Math.max(0, slots.indexOf(mySlot));
    const themes: Theme[] = ['meadow', 'lava', 'ice'];
    const theme = netTheme ?? (prefs.arena === 'random' ? themes[Math.floor(Math.random() * 3)] : prefs.arena);
    const difficulty = netDiff ?? prefs.difficulty;
    game = new Game(picks, difficulty, theme);
    if (net?.role !== 'friend' && takeBoost('life')) game.fighters[meIdx].lives++;
    gameStarted();
    friendIn.clear();
    evBuf = [];
    toFriends({ t: 'start', picks: picks.map((p) => ({ id: p.def.id, slot: p.slot })), theme, difficulty });
    ended = false;
    paused = false;
    lastCount = 4;
    keys.clear();
    stick.x = stick.z = 0;

    wrap.innerHTML = '';
    canvas = el('canvas', 'mb-canvas');
    wrap.appendChild(canvas);
    view = new Renderer(canvas, game);
    const fit = () => { if (view && canvas) view.resize(wrap.clientWidth, wrap.clientHeight); };
    resize = new ResizeObserver(fit);
    resize.observe(wrap);
    fit();

    hud = el('div', 'mb-hud');
    cards = game.fighters.map((f) => {
      const c = el('div', 'mb-pcard', `<div class="mb-ppic" style="--c:${f.def.color}">${portrait(f.def)}</div>
        <div class="mb-pinfo"><div class="mb-pname" style="color:${SLOT_COLORS[f.color]}">${nameOf(f.idx, true)}</div><div class="mb-pct">0%</div><div class="mb-lives"></div></div>`);
      hud.appendChild(c);
      return c;
    });
    wrap.appendChild(hud);

    const top = el('div', 'mb-top');
    top.innerHTML = `<button class="mb-icon" type="button" aria-label="Pause">❚❚</button>`;
    tap(top.querySelector('button')!, togglePause);
    wrap.appendChild(top);
    timerEl = el('div', 'mb-timer');
    wrap.appendChild(timerEl);
    banner = el('div', 'mb-banner');
    wrap.appendChild(banner);
    toast = el('div', 'mb-toast');
    wrap.appendChild(toast);

    pauseEl = el('div', 'mb-overlay');
    pauseEl.hidden = true;
    pauseEl.innerHTML = `<div class="mb-panel"><h2>Paused</h2><button class="mb-btn" data-a="resume" type="button">Resume</button><button class="mb-btn mb-btn2" data-a="menu" type="button">${net ? (isHost() ? 'End brawl for everyone' : 'Leave') : 'Quit to menu'}</button></div>`;
    tap(pauseEl.querySelector('[data-a=resume]')!, togglePause);
    tap(pauseEl.querySelector('[data-a=menu]')!, () => {
      if (isFriend()) endNet();
      if (isHost()) sendLobby();
      showMenu();
    });
    wrap.appendChild(pauseEl);

    specialBtn = null;
    if (touch) buildTouch(picks[meIdx].def);
    badge = net ? coopBadge(wrap, { top: 'auto', bottom: 'max(8px, env(safe-area-inset-bottom))' }) : null;
    refreshBadge();

    say('3', 'count');
    play('count');
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function buildTouch(me: MonsterDef) {
    const t = el('div', 'mb-touch');
    const pad = el('div', 'mb-pad');
    const knob = el('div', 'mb-knob');
    const base = el('div', 'mb-base');
    base.appendChild(knob);
    pad.appendChild(base);
    t.appendChild(pad);
    let id = -1, ox = 0, oy = 0;
    const R = 50;
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      unlockAudio();
      id = e.pointerId;
      pad.setPointerCapture(id);
      const r = pad.getBoundingClientRect();
      ox = e.clientX; oy = e.clientY;
      base.style.left = ox - r.left + 'px';
      base.style.top = oy - r.top + 'px';
      base.classList.add('on');
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const len = Math.hypot(dx, dy);
      if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      stick.x = dx / R; stick.z = dy / R;
    });
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1;
      stick.x = stick.z = 0;
      knob.style.transform = '';
      base.classList.remove('on');
    };
    pad.addEventListener('pointerup', up);
    pad.addEventListener('pointercancel', up);

    const btns = el('div', 'mb-btns');
    const mk = (cls: string, label: string, key: 'jump' | 'attack' | 'special') => {
      const b = el('button', 'mb-tb ' + cls, label);
      b.type = 'button';
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); unlockAudio(); pressed[key] = true; b.classList.add('down'); });
      const off = () => b.classList.remove('down');
      b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off);
      b.addEventListener('pointerleave', off);
      btns.appendChild(b);
      return b;
    };
    mk('mb-tb-hit', '👊', 'attack');
    specialBtn = mk('mb-tb-sp', `<span>${me.specialName}</span><i></i>`, 'special');
    mk('mb-tb-jump', '⬆', 'jump');
    t.appendChild(btns);
    wrap.appendChild(t);
  }

  /** "YOU" for your monster, "P2" for a friend's, the monster's name for a bot. */
  function nameOf(i: number, upper = false): string {
    if (i === meIdx) return upper ? 'YOU' : 'You';
    const sl = slots[i];
    const f = game?.fighters[i];
    return sl >= 0 ? `P${sl + 1} ${f ? f.def.name : ''}`.trim() : f?.def.name ?? '';
  }

  function say(text: string, cls = '') {
    banner.textContent = text;
    banner.className = 'mb-banner show ' + cls;
    void banner.offsetWidth;
  }
  let toastT = 0;
  function showToast(text: string, color: string) {
    toast.textContent = text;
    toast.style.color = color;
    toast.classList.add('show');
    clearTimeout(toastT);
    toastT = window.setTimeout(() => toast.classList.remove('show'), 1400);
  }

  function togglePause() {
    if (!game || ended) return;
    if (net) {
      // playing together the brawl keeps going; the menu only lets you leave
      pauseEl.hidden = !pauseEl.hidden;
      return;
    }
    paused = !paused;
    pauseEl.hidden = !paused;
    keys.clear();
    if (!paused) last = performance.now();
  }

  function stopGame() {
    cancelAnimationFrame(raf);
    resize?.disconnect();
    resize = null;
    view?.dispose();
    view = null;
    game = null;
    clearTimeout(toastT);
  }

  function loop(now: number) {
    raf = requestAnimationFrame(loop);
    if (!game || !view) return;
    let dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (paused) dt = 0;
    if (isFriend()) {
      // the host runs the brawl: send what we press, show what it sends
      const inp = humanInput();
      if (inp.jump) sent.j++;
      if (inp.attack) sent.a++;
      if (inp.special) sent.s++;
      if (sendRate()) {
        // the counts keep going up, so a lost packet's presses arrive with the next one
        toHostFast({ t: 'in', mx: Math.round(inp.mx * 100) / 100, mz: Math.round(inp.mz * 100) / 100, j: sent.j, a: sent.a, s: sent.s, n: ++sent.n });
      }
      if (!game.over && game.countdown <= 0) coast(game, dt);
      view.render(dt);
      updateHud();
      return;
    }
    // fixed small steps keep the physics steady
    let left = dt;
    let first = true;
    while (left > 1e-6) {
      const step = Math.min(1 / 90, left);
      left -= step;
      const inputs = game.fighters.map((f, i) => {
        if (i === meIdx) return first ? humanInput() : { ...humanInput(), jump: false, attack: false, special: false };
        const fi = f.human ? friendIn.get(slots[i]) : undefined;
        if (f.human && slots[i] > 0) {
          if (!fi) return { mx: 0, mz: 0, jump: false, attack: false, special: false };
          const inp = { mx: fi.mx, mz: fi.mz, jump: fi.j, attack: fi.a, special: fi.s };
          fi.j = fi.a = fi.s = false;
          return inp;
        }
        return game!.botInput(f, step);
      });
      first = false;
      game.step(step, inputs);
      handleEvents(game.events);
      view.handle(game.events);
      if (net) evBuf.push(...game.events);
    }
    if (isHost() && (snapRate() || game.over)) {
      if (net?.role === 'host') net.broadcastFast({ t: 's', s: snapGame(game), ev: [] } satisfies ToFriend);
      if (evBuf.length) toFriends({ t: 'ev', ev: evBuf });
      evBuf = [];
    }
    if (dt === 0) pressed.jump = pressed.attack = pressed.special = false;
    view.render(dt);
    updateHud();
  }

  function handleEvents(events: GameEvent[]) {
    if (!game) return;
    for (const e of events) {
      switch (e.type) {
        case 'hit': play(e.power > 14 ? 'bigHit' : 'punch'); break;
        case 'jump': play('jump'); break;
        case 'ko': {
          play('ko');
          const f = game.fighters[e.idx];
          const by = e.by >= 0 ? game.fighters[e.by] : null;
          showToast(by ? `${nameOf(by.idx)} knocked out ${f.idx === meIdx ? 'you' : nameOf(f.idx)}!` : `${nameOf(f.idx)} fell off!`, SLOT_COLORS[game.fighters[e.by >= 0 ? e.by : e.idx].color]);
          cards[e.idx].classList.add('ko');
          setTimeout(() => cards[e.idx]?.classList.remove('ko'), 500);
          break;
        }
        case 'special': {
          const k = e.kind;
          play(k === 'fireball' ? 'fire' : k === 'freeze' || k === 'gust' ? 'freeze' : k === 'blink' ? 'blink' : 'special');
          break;
        }
        case 'warn': play('warn'); say('The edge is crumbling!', 'warn'); break;
        case 'crumble': if (Math.random() < 0.15) play('crumble'); break;
        case 'pickup': {
          play('pickup');
          const f = game.fighters[e.idx];
          showToast(`${nameOf(f.idx)}: ${POWER_TEXT[e.kind]}`, SLOT_COLORS[f.color]);
          break;
        }
      }
    }
  }

  function updateHud() {
    if (!game) return;
    if (game.countdown > 0) {
      const n = Math.ceil(game.countdown - 0.2);
      if (n !== lastCount && n > 0) { lastCount = n; say(String(n), 'count'); play('count'); }
    } else if (lastCount > 0) {
      lastCount = 0;
      say('BRAWL!', 'go');
      play('go');
    }
    game.fighters.forEach((f, i) => {
      const c = cards[i];
      const pct = c.querySelector<HTMLElement>('.mb-pct')!;
      const v = `${Math.round(f.dmg)}%`;
      if (pct.textContent !== v) {
        pct.textContent = v;
        const heat = Math.min(1, f.dmg / 150);
        pct.style.color = `rgb(255, ${Math.round(255 - heat * 200)}, ${Math.round(255 - heat * 230)})`;
        pct.classList.remove('bump');
        void pct.offsetWidth;
        pct.classList.add('bump');
      }
      const lives = c.querySelector<HTMLElement>('.mb-lives')!;
      const lv = '❤'.repeat(Math.max(0, f.lives));
      if (lives.textContent !== lv) lives.textContent = lv;
      c.classList.toggle('out', f.out);
    });
    const ci = game.crumbleIn();
    const t = game.countdown > 0 ? '' : ci < 0 ? 'Final island!' : ci < 6 ? `Crumble in ${Math.ceil(ci)}` : '';
    if (timerEl.textContent !== t) { timerEl.textContent = t; timerEl.classList.toggle('hot', ci >= 0 && ci < 6); }
    if (specialBtn) {
      const me = game.fighters[meIdx];
      if (me) {
        const frac = Math.max(0, me.specialCd / me.def.cooldown);
        specialBtn.querySelector<HTMLElement>('i')!.style.height = frac * 100 + '%';
        specialBtn.classList.toggle('cool', frac > 0);
      }
    }
    if (game.over && !ended) {
      ended = true;
      setTimeout(showEnd, 1300);
      const me = game.fighters[meIdx];
      if (me) say(game.winner === me.idx ? 'YOU WIN!' : 'KNOCKED OUT!', game.winner === me.idx ? 'go' : 'warn');
    }
  }

  function showEnd() {
    if (!game) return;
    const g = game;
    const me = g.fighters[meIdx];
    const won = g.winner === me.idx;
    play(won ? 'win' : 'lose');
    recordStat(GAME_ID, 'Brawls played');
    gameFinished(won ? 'win' : 'loss', me.kos);
    roundOver(won, { easy: 0, normal: 1, hard: 2 }[g.difficulty]);
    if (won) { recordStat(GAME_ID, 'Wins'); prefs.wins++; savePrefs(prefs); }
    if (me.kos) recordStat(GAME_ID, 'Knockouts', me.kos);
    recordBest(GAME_ID, 'Most KOs in one brawl', me.kos);
    const w = g.fighters[g.winner] ?? me;
    const rows = [...g.fighters]
      .sort((a, b) => (b.idx === g.winner ? 1 : 0) - (a.idx === g.winner ? 1 : 0) || b.lives - a.lives || b.kos - a.kos)
      .map((f) => `<tr><td><span class="mb-dot" style="background:${SLOT_COLORS[f.color]}"></span>${nameOf(f.idx)}${f.idx === g.winner ? ' 👑' : ''}</td><td>${f.kos}</td><td>${f.falls}</td></tr>`)
      .join('');
    const o = el('div', 'mb-overlay');
    o.innerHTML = `<div class="mb-panel mb-end ${won ? 'won' : ''}">
      <div class="mb-end-pic" style="--c:${w.def.color}">${portrait(w.def)}</div>
      <h2>${won ? 'You win!' : `${nameOf(w.idx)} wins!`}</h2>
      <p class="mb-dim">${won ? `${me.def.name} is the last monster standing. ${prefs.wins} win${prefs.wins === 1 ? '' : 's'} so far!` : 'Shake it off and try again.'}</p>
      <table class="mb-table"><tr><th></th><th>KOs</th><th>Falls</th></tr>${rows}</table>
      ${isFriend() ? '<p class="mb-dim mb-wait">Waiting for the host to start the next brawl…</p><button class="mb-btn mb-btn2" data-a="leave" type="button">Leave</button>' : `
      <button class="mb-btn" data-a="again" type="button">Rematch</button>
      <button class="mb-btn mb-btn2" data-a="menu" type="button">${net ? 'Back to the lobby' : 'Pick a monster'}</button>`}
      <button class="mb-btn mb-btn3" data-a="exit" type="button">Back to games</button></div>`;
    o.querySelector('[data-a=again]')?.addEventListener('click', () => { unlockAudio(); net ? hostStart() : startGame(lastPicks); });
    o.querySelector('[data-a=menu]')?.addEventListener('click', () => { unlockAudio(); sendLobby(); showMenu(); });
    o.querySelector('[data-a=leave]')?.addEventListener('click', () => { endNet(); showMenu(); });
    tap(o.querySelector('[data-a=exit]')!, onExit);
    wrap.appendChild(o);
  }

  showMenu();
  if (import.meta.env.DEV) (window as unknown as { __mb: () => Game | null }).__mb = () => game;

  return () => {
    stopGame();
    endNet();
    for (const c of cleanups) c();
    wrap.remove();
  };
};

const mod: GameModule = { mount };
export default mod;
