// Antpoculeps: start as an egg in a big back yard, eat food to hatch, bite other ants, and evolve
// through 20 ants up to the Cosmic Ant. At level 20 you can rebirth as an egg with more power.
// Up to 6 players, hosted the Factori-owen way (net.ts). Game design by Tim; original code and art.
import './style.css';
import type { GameModule } from '../types';
import { autoJoinOn, autoJoinOrHost } from '../../hub/joinmode';
import { ABILITIES, ABILITY_KEYS, DASH_TIME, JUMP_TIME, MAX_LEVEL, PLAYER_COLORS, STAGES, foodNeeded, power, type AbilityKey, type FoodKind } from './data';
import { gameEvent, modOn, offerCards, resetPerks } from '../../hub/mods/state';
import { CARDS, Game, maxHp, moveAnt, type Ant, type GameEvent } from './game';
import { Renderer, drawMinimap, stageIcon, type ViewAnt, type ViewFood } from './render';
import { isMuted, setMuted, sfx } from './audio';
import { makeWorld, type World } from './world';
import { MAX_PLAYERS, hostWorld, joinWorld, listHosts, type FriendSession, type HostInfo, type HostSession } from './net';
import { gameFinished, gameStarted } from '../../lab';

const SAVE_KEY = 'antpoculeps-save-v1';
const NAME_KEY = 'antpoculeps-name';
const FOOD_KINDS_ALL: FoodKind[] = ['crumb', 'seed', 'berry', 'sugar', 'cookie', 'apple', 'meat'];

interface Save { v: 1; level: number; food: number; rebirths: number; best: number }
function readSave(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') as Save | null;
    if (s && s.v === 1) return s;
  } catch { /* ignore */ }
  return { v: 1, level: 0, food: 0, rebirths: 0, best: 0 };
}
function writeSave(s: Save) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

// ---------- messages ----------
type AntRow = [number, number, number, number, number, number, number, number, number, number, number, string];
type ToHost =
  | { t: 'hi'; name: string; level: number; food: number; rebirths: number }
  | { t: 'me'; x: number; y: number; a: number; m: boolean; b: boolean }
  | { t: 'evolve' }
  | { t: 'rebirth' }
  | { t: 'cheat' }
  | { t: 'ab'; k: AbilityKey };
type FoodRow = [number, number, number, number, number];
type ToFriend =
  | { t: 'init'; seed: number; food: FoodRow[] }
  /** On the fast lane: everyone's ants (fa, fr and ev are empty). */
  | { t: 's'; ants: AntRow[]; fa: FoodRow[]; fr: number[]; ev: GameEvent[] }
  /** Food that came and went and things that happened, on the reliable channel so none go missing. */
  | { t: 'd'; fa: FoodRow[]; fr: number[]; ev: GameEvent[] };

const foodRow = (f: { id: number; x: number; y: number; k: FoodKind; v: number }): FoodRow => [f.id, Math.round(f.x), Math.round(f.y), FOOD_KINDS_ALL.indexOf(f.k), f.v];
const fromFoodRow = (r: FoodRow): ViewFood => ({ id: r[0], x: r[1], y: r[2], k: FOOD_KINDS_ALL[r[3]], v: r[4] });

function antRow(a: Ant): AntRow {
  const flags = (a.moving ? 1 : 0) | (a.bite > 0 ? 2 : 0) | (a.hurt > 0 ? 4 : 0) | (a.dead > 0 ? 8 : 0)
    | (a.jump > 0 ? 16 : 0) | (a.jumpKind === 'r' ? 32 : 0) | (a.magnet > 0 ? 64 : 0) | (a.dash > 0 ? 128 : 0);
  return [a.id, a.slot, a.level, Math.round(a.x), Math.round(a.y), Math.round(a.a * 100), Math.round((a.hp / maxHp(a)) * 100), flags, a.rebirths, Math.round(a.food), a.spawn, a.slot >= 0 ? a.name : ''];
}

interface RemoteAnt extends ViewAnt { tx: number; ty: number; ta: number; food: number; spawn: number; dashT: number }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export default {
  mount(root, { onExit }) {
    const el = document.createElement('div');
    el.className = 'ap';
    el.tabIndex = 0;
    el.innerHTML = `
      <canvas class="ap-canvas"></canvas>
      <div class="ap-ui">
        <div class="ap-hud" hidden>
          <div class="ap-card">
            <div class="ap-icon"></div>
            <div class="ap-stats">
              <div class="ap-name"></div>
              <div class="ap-bar ap-hp"><i></i><span></span></div>
              <div class="ap-bar ap-food"><i></i><span></span></div>
              <div class="ap-power"></div>
            </div>
          </div>
          <div class="ap-right">
            <div class="ap-players"></div>
            <button class="ap-ib" data-a="mute" title="Sound (M)"></button>
            <button class="ap-ib" data-a="menu" title="Menu (Esc)">☰</button>
          </div>
          <canvas class="ap-mini" width="150" height="150"></canvas>
          <button class="ap-evolve" hidden></button>
          <div class="ap-abil">${ABILITY_KEYS.map((k) => `<button class="ap-ab" data-ab="${k}" title="${ABILITIES[k].name}: ${ABILITIES[k].blurb}"><span class="ap-abi">${ABILITIES[k].icon}</span><b>${k.toUpperCase()}</b><i class="ap-cd"></i><em class="ap-lock">L${ABILITIES[k].level}</em></button>`).join('')}</div>
          <div class="ap-touch">
            <div class="ap-stick" hidden><i></i></div>
            <button class="ap-bitebtn">BITE</button>
          </div>
          <div class="ap-help">Arrows (or hold right mouse) to walk · Space or click to bite · Q W E R abilities · Enter to evolve · Esc menu</div>
        </div>
        <div class="ap-toasts"></div>
        <div class="ap-dead" hidden></div>
        <div class="ap-screen"></div>
      </div>`;
    root.appendChild(el);
    const $ = <T extends HTMLElement>(s: string) => el.querySelector(s) as T;
    const canvas = $<HTMLCanvasElement>('.ap-canvas');
    const hud = $('.ap-hud'), screen = $('.ap-screen'), toasts = $('.ap-toasts'), deadBox = $('.ap-dead');
    const evolveBtn = $<HTMLButtonElement>('.ap-evolve'), mini = $<HTMLCanvasElement>('.ap-mini');
    const stickEl = $('.ap-stick'), stickKnob = $('.ap-stick i');
    const touch = matchMedia('(pointer: coarse)').matches;
    if (!touch) $('.ap-bitebtn').hidden = true; else $('.ap-help').hidden = true;

    let save = readSave();
    let myName = localStorage.getItem(NAME_KEY) || 'Ant' + Math.floor(Math.random() * 900 + 100);

    // ---------- state ----------
    type Mode = 'title' | 'local' | 'friend';
    let mode: Mode = 'title';
    let seed = Math.floor(Math.random() * 1e9);
    let game: Game | null = new Game(seed);
    let world: World = game.world;
    let renderer = new Renderer(canvas, world);
    renderer.resize();
    let host: HostSession | null = null;
    let friend: FriendSession | null = null;
    let mySlot = 0;
    // friend-side view of the yard
    const rAnts = new Map<number, RemoteAnt>();
    const rFood = new Map<number, ViewFood>();
    let myLocal: RemoteAnt | null = null;
    let pendingEvents: GameEvent[] = [];
    let menuOpen = false;
    let lastHp = 1;

    // ---------- input ----------
    const keys = new Set<string>();
    let biteHeld = false, mouseBite = false, touchBite = false;
    let stick = { id: -1, ox: 0, oy: 0, x: 0, y: 0 };
    const onKey = (e: KeyboardEvent, down: boolean) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (down) {
        if (k === 'escape') { if (mode !== 'title') toggleMenu(); e.preventDefault(); return; }
        if (k === 'enter' && mode !== 'title' && !menuOpen) { const me = myView(); if (me && me.level >= MAX_LEVEL) doRebirth(); else doEvolve(); }
        if ((k === 'q' || k === 'w' || k === 'e' || k === 'r') && !e.repeat && mode !== 'title') doAbility(k);
        if (k === 'm') toggleMute();
        keys.add(k);
      } else keys.delete(k);
      if (k === ' ') { biteHeld = down; e.preventDefault(); }
      // cheat: hold J and K together to level up instantly
      if (down && !e.repeat && (k === 'j' || k === 'k') && keys.has('j') && keys.has('k') && mode !== 'title') doCheat();
      if (k.startsWith('arrow')) e.preventDefault();
    };
    const kd = (e: KeyboardEvent) => onKey(e, true), ku = (e: KeyboardEvent) => onKey(e, false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    const blur = () => { keys.clear(); biteHeld = mouseBite = touchBite = mouseWalk = false; };
    window.addEventListener('blur', blur);
    let mouseWalk = false, mouseX = 0, mouseY = 0;
    canvas.addEventListener('mousedown', (e) => { if (e.button === 0) mouseBite = true; if (e.button === 2) mouseWalk = true; mouseX = e.clientX; mouseY = e.clientY; });
    canvas.addEventListener('mousemove', (e) => { mouseX = e.clientX; mouseY = e.clientY; });
    const mu = (e: MouseEvent) => { if (e.button === 0) mouseBite = false; if (e.button === 2) mouseWalk = false; };
    window.addEventListener('mouseup', mu);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('touchstart', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (stick.id < 0 && t.clientX < window.innerWidth * 0.6) {
          stick = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: 0, y: 0 };
          stickEl.hidden = false;
          stickEl.style.left = t.clientX + 'px';
          stickEl.style.top = t.clientY + 'px';
          stickKnob.style.transform = 'translate(-50%,-50%)';
        } else touchBite = true;
      }
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier !== stick.id) continue;
        let dx = t.clientX - stick.ox, dy = t.clientY - stick.oy;
        const d = Math.hypot(dx, dy), max = 55;
        if (d > max) { dx = (dx / d) * max; dy = (dy / d) * max; }
        stick.x = dx / max; stick.y = dy / max;
        stickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      }
      e.preventDefault();
    }, { passive: false });
    const endTouch = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === stick.id) { stick = { id: -1, ox: 0, oy: 0, x: 0, y: 0 }; stickEl.hidden = true; } else touchBite = false;
      }
    };
    canvas.addEventListener('touchend', endTouch);
    canvas.addEventListener('touchcancel', endTouch);
    const biteBtn = $('.ap-bitebtn');
    biteBtn.addEventListener('touchstart', (e) => { touchBite = true; e.preventDefault(); }, { passive: false });
    biteBtn.addEventListener('touchend', () => { touchBite = false; });
    el.querySelectorAll<HTMLButtonElement>('.ap-ab').forEach((b) => {
      const go = (e: Event) => { e.preventDefault(); doAbility(b.dataset.ab as AbilityKey); };
      b.addEventListener('touchstart', go, { passive: false });
      b.addEventListener('click', go);
    });
    evolveBtn.addEventListener('click', () => { const me = myView(); if (me && me.level >= MAX_LEVEL) doRebirth(); else doEvolve(); });

    function readStick(): [number, number] {
      let mx = 0, my = 0;
      // Q W E R are abilities now, so the keyboard walks with the arrow keys
      if (keys.has('arrowleft')) mx -= 1;
      if (keys.has('arrowright')) mx += 1;
      if (keys.has('arrowup')) my -= 1;
      if (keys.has('arrowdown')) my += 1;
      if (mouseWalk) {
        const me = myView();
        if (me) {
          const [sx, sy] = renderer.toScreen(me.x, me.y);
          const r = canvas.getBoundingClientRect();
          const dx = mouseX - r.left - sx, dy = mouseY - r.top - sy, d = Math.hypot(dx, dy);
          if (d > 12) { mx += dx / d; my += dy / d; }
        }
      }
      if (stick.id >= 0) { mx += stick.x; my += stick.y; }
      return [mx, my];
    }
    const biting = () => biteHeld || mouseBite || touchBite;

    // ---------- UI bits ----------
    function toast(text: string, color = '#fff6d8') {
      const t = document.createElement('div');
      t.className = 'ap-toast';
      t.style.color = color;
      t.textContent = text;
      toasts.appendChild(t);
      setTimeout(() => t.remove(), 3200);
      while (toasts.children.length > 4) toasts.firstChild!.remove();
    }
    function toggleMute() {
      setMuted(!isMuted());
      $('[data-a="mute"]').textContent = isMuted() ? '🔇' : '🔊';
    }
    $('[data-a="mute"]').textContent = isMuted() ? '🔇' : '🔊';
    $('[data-a="mute"]').addEventListener('click', toggleMute);
    $('[data-a="menu"]').addEventListener('click', () => toggleMenu());

    const iconCache = new Map<number, HTMLCanvasElement>();
    const icon = (lv: number, px = 56) => {
      const key = lv * 1000 + px;
      if (!iconCache.has(key)) iconCache.set(key, stageIcon(lv, px));
      return iconCache.get(key)!.cloneNode(false) as HTMLCanvasElement;
    };
    function copyIcon(lv: number, px: number) {
      const src = iconCache.get(lv * 1000 + px) ?? (iconCache.set(lv * 1000 + px, stageIcon(lv, px)), iconCache.get(lv * 1000 + px)!);
      const c = icon(lv, px);
      c.getContext('2d')!.drawImage(src, 0, 0);
      return c;
    }

    // ---------- title, join list, guide, menu ----------
    function showTitle() {
      mode = 'title';
      hud.hidden = true;
      deadBox.hidden = true;
      menuOpen = false;
      const st = STAGES[save.level];
      screen.hidden = false;
      screen.innerHTML = `
        <div class="ap-panel ap-title">
          <h1>Antpoculeps</h1>
          <p class="ap-sub">Hatch from an egg. Eat. Bite. Evolve all the way to the Cosmic Ant.</p>
          <div class="ap-prog"><span class="ap-picon"></span><div><b>Level ${save.level} · ${st.name}</b><br>
            ${save.rebirths ? `Rebirths: ${save.rebirths} · Power ${power(save.rebirths).toFixed(2)}x` : 'Power 1x'}</div></div>
          <label class="ap-field">Your name <input maxlength="16" value="${esc(myName)}"></label>
          <div class="ap-buttons">
            <button class="ap-btn ap-go" data-a="play">▶ Play</button>
            <button class="ap-btn" data-a="host">🏠 Host a game</button>
            <button class="ap-btn" data-a="join">👥 Join a game</button>
            <button class="ap-btn ap-small" data-a="guide">🐜 All 20 ants</button>
            <button class="ap-btn ap-small" data-a="exit">← Back to games</button>
          </div>
        </div>`;
      screen.querySelector('.ap-picon')!.appendChild(copyIcon(save.level, 48));
      const input = screen.querySelector('input')!;
      input.addEventListener('input', () => {
        myName = input.value.trim().slice(0, 16) || myName;
        try { localStorage.setItem(NAME_KEY, myName); } catch { /* ignore */ }
      });
      screen.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => b.addEventListener('click', () => {
        const a = b.dataset.a;
        if (a === 'play') startLocal(false);
        else if (a === 'host') startLocal(true);
        else if (a === 'join') showJoin();
        else if (a === 'guide') showGuide(showTitle);
        else if (a === 'exit') onExit();
      }));
    }

    function showGuide(back: () => void) {
      screen.hidden = false;
      screen.innerHTML = `<div class="ap-panel ap-guide"><h2>The 20 ants</h2>
        <p class="ap-sub">Eat food to fill your food bar, then evolve. Dying drops you 3 levels. At level 20, fill the bar once more to rebirth as an egg with 1.25x more power (then 1.5x, 1.75x…). Every 5 levels you get an ability: 💨 Dash (Q, level 5), 🧲 Big Magnet (W, level 10), 💥 Jump Slam (E, level 15) and ☄️ Super Slam (R, level 20).</p>
        <div class="ap-grid"></div><button class="ap-btn" data-a="back">Back</button></div>`;
      const grid = screen.querySelector('.ap-grid')!;
      STAGES.forEach((s, i) => {
        const d = document.createElement('div');
        d.className = 'ap-cell' + (i === save.level ? ' on' : '');
        d.appendChild(copyIcon(i, 52));
        const t = document.createElement('div');
        t.innerHTML = `<b>${i}. ${s.name}</b><small>${s.blurb}</small>`;
        d.appendChild(t);
        grid.appendChild(d);
      });
      screen.querySelector('[data-a="back"]')!.addEventListener('click', back);
    }

    async function showJoin() {
      screen.hidden = false;
      screen.innerHTML = `<div class="ap-panel"><h2>Join a game</h2><div class="ap-list">Looking for games…</div>
        <div class="ap-buttons ap-row"><button class="ap-btn" data-a="refresh">↻ Refresh</button><button class="ap-btn" data-a="back">Back</button></div></div>`;
      screen.querySelector('[data-a="back"]')!.addEventListener('click', showTitle);
      screen.querySelector('[data-a="refresh"]')!.addEventListener('click', () => void showJoin());
      const list = screen.querySelector('.ap-list')!;
      let hosts: HostInfo[];
      try {
        hosts = await listHosts();
      } catch (err) {
        console.warn(err);
        list.textContent = 'Could not reach the game list. Check your internet and try again.';
        return;
      }
      if (mode !== 'title' || !list.isConnected) return;
      if (!hosts.length) {
        list.innerHTML = 'No games open right now. Ask a friend to press <b>Host a game</b>, then refresh.';
        return;
      }
      list.innerHTML = '';
      for (const h of hosts) {
        const b = document.createElement('button');
        b.className = 'ap-host';
        b.innerHTML = `<b>${esc(h.name)}</b><span>${esc(h.world)} · ${h.players}/${MAX_PLAYERS} players</span>`;
        b.disabled = h.players >= MAX_PLAYERS;
        b.addEventListener('click', () => void startFriend(h, b));
        list.appendChild(b);
      }
    }

    function toggleMenu(force?: boolean) {
      menuOpen = force ?? !menuOpen;
      if (!menuOpen) { screen.hidden = true; screen.innerHTML = ''; el.focus(); return; }
      screen.hidden = false;
      const canOpen = mode === 'local' && !host;
      screen.innerHTML = `<div class="ap-panel ap-menu"><h2>Paused</h2>
        <p class="ap-sub">${mode === 'friend' ? 'You are in a friend’s yard. The game keeps going while this is open.' : host ? `Friends can join your yard from <b>Join a game</b>. ${1 + host.friends().length}/${MAX_PLAYERS} players.` : 'The game keeps going while this is open.'}</p>
        <div class="ap-buttons">
          <button class="ap-btn ap-go" data-a="resume">Resume</button>
          ${canOpen ? '<button class="ap-btn" data-a="open">🏠 Open to join</button>' : ''}
          <button class="ap-btn" data-a="guide">🐜 All 20 ants</button>
          <button class="ap-btn" data-a="quit">Save and quit</button>
        </div></div>`;
      screen.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => b.addEventListener('click', () => {
        const a = b.dataset.a;
        if (a === 'resume') toggleMenu(false);
        else if (a === 'open') { void openToJoin(); toggleMenu(false); }
        else if (a === 'guide') showGuide(() => toggleMenu(true));
        else if (a === 'quit') quitToTitle();
      }));
    }

    // ---------- starting and stopping ----------
    function resetYard() {
      seed = Math.floor(Math.random() * 1e9);
      game = new Game(seed);
      world = game.world;
      renderer = new Renderer(canvas, world);
      renderer.resize();
    }

    function startLocal(open: boolean) {
      if (!game || game.ants.size === 0 || [...game.ants.values()].some((a) => a.slot >= 0)) resetYard();
      mode = 'local';
      mySlot = 0;
      gameStarted();
      resetPerks();
      const a = game!.addPlayer(0, myName, save.level, save.food, save.rebirths);
      renderer.camX = a.x; renderer.camY = a.y;
      lastHp = 1;
      screen.hidden = true;
      screen.innerHTML = '';
      hud.hidden = false;
      el.focus();
      toast(save.level === 0 ? 'You are an egg! Roll over food to eat it and hatch.' : `Welcome back, ${STAGES[save.level].name}!`);
      if (open) void openToJoin();
    }

    async function openToJoin() {
      if (host || !game) return;
      try {
        host = await hostWorld(myName, `${myName}’s yard`);
      } catch (err) {
        console.warn(err);
        toast('Could not open your game to friends. Check your internet.', '#ffb0a0');
        return;
      }
      if (mode !== 'local') { host.close(); host = null; return; }
      toast('Your yard is open! Friends can pick it under Join a game.', '#bfffb0');
      const h = host;
      h.onMessage((slot, raw) => {
        const m = raw as ToHost;
        if (!game || h !== host) return;
        if (m.t === 'hi') {
          game.addPlayer(slot, String(m.name).slice(0, 16) || 'Friend', clampLv(m.level), Math.max(0, Number(m.food) || 0), Math.max(0, Math.floor(Number(m.rebirths) || 0)));
          h.send(slot, { t: 'init', seed: game.seed, food: [...game.food.values()].map(foodRow) } satisfies ToFriend);
          toast(`${m.name} joined!`, PLAYER_COLORS[slot]);
          sfx.join();
        } else if (m.t === 'me') {
          const a = game.playerAnt(slot);
          if (a && a.dead <= 0) { a.x = m.x; a.y = m.y; a.a = m.a; a.moving = m.m; }
          game.inputs.set(slot, { mx: 0, my: 0, bite: !!m.b });
        } else if (m.t === 'evolve') game.evolve(slot);
        else if (m.t === 'rebirth') game.rebirth(slot);
        else if (m.t === 'cheat') game.cheatLevel(slot);
        else if (m.t === 'ab' && ['q', 'w', 'e', 'r'].includes(m.k)) game.ability(slot, m.k);
      });
      h.onLeave((slot) => {
        const a = game?.playerAnt(slot);
        if (a) toast(`${a.name} left.`);
        game?.removePlayer(slot);
      });
    }

    async function startFriend(info: HostInfo, btn?: HTMLButtonElement) {
      if (btn) {
        btn.disabled = true;
        btn.querySelector('span')!.textContent = 'Joining…';
      }
      let f: FriendSession;
      try {
        f = await joinWorld(info);
      } catch (err) {
        if (!btn) throw err;
        btn.disabled = false;
        btn.querySelector('span')!.textContent = (err as Error).message || 'Could not join.';
        return;
      }
      if (mode !== 'title') { f.close(); return; }
      friend = f;
      mySlot = f.slot;
      game = null;
      rAnts.clear();
      rFood.clear();
      myLocal = null;
      f.onMessage((raw) => onFriendMsg(raw as ToFriend));
      f.onClose(() => {
        if (friend !== f) return;
        friend = null;
        toast('The host closed their game.', '#ffb0a0');
        quitToTitle();
      });
      f.send({ t: 'hi', name: myName, level: save.level, food: save.food, rebirths: save.rebirths } satisfies ToHost);
      screen.innerHTML = '<div class="ap-panel"><h2>Joining…</h2></div>';
    }

    function onFriendMsg(m: ToFriend) {
      if (m.t === 'init') {
        world = makeWorld(m.seed);
        renderer = new Renderer(canvas, world);
        renderer.resize();
        rFood.clear();
        for (const r of m.food) { const f = fromFoodRow(r); rFood.set(f.id, f); }
        mode = 'friend';
        gameStarted();
        screen.hidden = true;
        screen.innerHTML = '';
        hud.hidden = false;
        el.focus();
        toast(`You joined ${friend?.name ?? 'a friend'}’s yard!`, '#bfffb0');
        return;
      }
      if (m.t === 'd') {
        for (const id of m.fr) rFood.delete(id);
        for (const r of m.fa) { const f = fromFoodRow(r); rFood.set(f.id, f); }
        for (const e of m.ev) handleEvent(e);
        return;
      }
      if (m.t === 's') {
        for (const id of m.fr) rFood.delete(id);
        for (const r of m.fa) { const f = fromFoodRow(r); rFood.set(f.id, f); }
        const seen = new Set<number>();
        for (const r of m.ants) {
          const [id, slot, level, x, y, a100, hp, flags, rebirths, food, spawn, name] = r;
          seen.add(id);
          let ant = rAnts.get(id);
          if (!ant) {
            ant = { id, slot, name, level, rebirths, x, y, a: a100 / 100, moving: false, bite: 0, hurt: 0, hp: hp / 100, dead: false, tx: x, ty: y, ta: a100 / 100, food, spawn, dashT: 0 };
            rAnts.set(id, ant);
          }
          ant.level = level; ant.rebirths = rebirths; ant.hp = hp / 100; ant.food = food; ant.name = name; ant.slot = slot;
          ant.moving = !!(flags & 1);
          if (flags & 2 && ant.bite <= 0) ant.bite = 0.22;
          if (flags & 4) ant.hurt = 0.15;
          if (flags & 16) { if (!ant.jump) { ant.jumpDur = flags & 32 ? JUMP_TIME.r : JUMP_TIME.e; ant.jump = ant.jumpDur; } } else ant.jump = 0;
          ant.magnet = !!(flags & 64);
          if (slot !== mySlot) ant.dashing = !!(flags & 128);
          const wasDead = ant.dead;
          ant.dead = !!(flags & 8);
          if (slot === mySlot) {
            // my own ant: I move it; the host only moves it when I hatch somewhere new
            if (!myLocal || ant.spawn !== spawn || wasDead !== ant.dead) { ant.x = x; ant.y = y; ant.a = a100 / 100; }
            ant.spawn = spawn;
            myLocal = ant;
          } else { ant.tx = x; ant.ty = y; ant.ta = a100 / 100; }
        }
        for (const id of rAnts.keys()) if (!seen.has(id)) rAnts.delete(id);
        for (const e of m.ev) handleEvent(e);
      }
    }

    function quitToTitle() {
      persist();
      if (host) { host.close(); host = null; }
      if (friend) { const f = friend; friend = null; f.close(); }
      rAnts.clear();
      rFood.clear();
      myLocal = null;
      resetYard();
      showTitle();
    }

    const clampLv = (n: unknown) => Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(n) || 0)));

    // ---------- actions ----------
    function doEvolve() {
      const me = myView();
      if (!me || me.dead || me.level >= MAX_LEVEL || me.level === 0) return;
      if (myFood() < foodNeeded(me.level)) return;
      if (mode === 'local') game!.evolve(mySlot);
      else friend?.send({ t: 'evolve' } satisfies ToHost);
    }
    // friends keep their own cooldown clock for the buttons; the host's game keeps the real one
    const myCd: Record<AbilityKey, number> = { q: 0, w: 0, e: 0, r: 0 };
    function cdLeft(k: AbilityKey): number {
      if (mode === 'local') return game?.playerAnt(mySlot)?.cd[k] ?? 0;
      return myCd[k];
    }
    function doAbility(k: AbilityKey) {
      const me = myView();
      if (!me || me.dead || menuOpen) return;
      const ab = ABILITIES[k];
      if (me.level < ab.level) { toast(`${ab.name} unlocks at level ${ab.level}.`); return; }
      if (cdLeft(k) > 0.25) return;
      if (mode === 'local') game!.ability(mySlot, k);
      else if (friend && myLocal) {
        if ((myLocal.jump ?? 0) > 0) return;
        myCd[k] = ab.cd;
        // friends move their own ant, so they dash right here
        if (k === 'q') myLocal.dashT = DASH_TIME;
        friend.send({ t: 'ab', k } satisfies ToHost);
      }
    }
    function doCheat() {
      const me = myView();
      if (!me || me.dead) return;
      if (me.level >= MAX_LEVEL) { toast('You are already the Cosmic Ant! Fill the food bar to rebirth.', '#9fe8ff'); return; }
      if (mode === 'local') game!.cheatLevel(mySlot);
      else friend?.send({ t: 'cheat' } satisfies ToHost);
    }
    function doRebirth() {
      const me = myView();
      if (!me || me.dead || me.level < MAX_LEVEL || myFood() < foodNeeded(me.level)) return;
      gameFinished('win'); // the Cosmic Ant, reborn
      if (mode === 'local') game!.rebirth(mySlot);
      else friend?.send({ t: 'rebirth' } satisfies ToHost);
    }

    function myFood(): number {
      if (mode === 'local') return game?.playerAnt(mySlot)?.food ?? 0;
      return myLocal?.food ?? 0;
    }

    function handleEvent(e: GameEvent) {
      const mine = 'slot' in e && e.slot === mySlot;
      switch (e.e) {
        case 'news': toast(e.text, '#ffe27a'); sfx.evolve(); break;
        case 'eat':
          if (e.pull) {
            // magnet: the food flies over to the ant
            const a = antBySlot(e.slot);
            if (a) renderer.pop({ kind: 'fly', x: e.x, y: e.y, tx: a.x, ty: a.y, color: '#ffe9a0', size: 6 });
          }
          if (mine) { (e.v >= 10 ? sfx.meat : sfx.eat)(); renderer.pop({ kind: 'text', x: e.x, y: e.y, text: '+' + e.v, color: '#c8ff7a', size: 14 + Math.min(12, e.v / 3) }); }
          break;
        case 'ability':
          if (mine || near(antBySlot(e.slot)?.x ?? -1e9, antBySlot(e.slot)?.y ?? -1e9)) sfx.ability(e.k);
          break;
        case 'slam':
          if (near(e.x, e.y)) { sfx.slam(e.big); renderer.shake = e.big ? 0.6 : 0.3; }
          renderer.pop({ kind: 'quake', x: e.x, y: e.y, color: e.big ? '#b9a8ff' : '#ffe6a0', size: e.r });
          break;
        case 'bite':
          if (near(e.x, e.y)) sfx.bite(e.big);
          renderer.pop({ kind: 'snap', x: e.x, y: e.y, color: '#fff', size: e.big ? 40 : 18 });
          break;
        case 'hurt':
          break;
        case 'kill':
          if (near(e.x, e.y)) sfx.kill();
          renderer.pop({ kind: 'puff', x: e.x, y: e.y, color: 'rgba(240,230,210,.9)', size: STAGES[e.level].size });
          break;
        case 'die':
          if (mine) {
            sfx.die();
            const down = Math.max(0, e.level - 3);
            gameFinished('loss', e.level);
            deadBox.hidden = false;
            deadBox.innerHTML = `<b>You were eaten by ${esc(e.by)}!</b><br>${mode === 'local' && modOn('keep') ? 'You keep your level.' : `Down 3 levels to ${STAGES[down].name}.`} Hatching again…`;
            setTimeout(() => { deadBox.hidden = true; }, 2600);
          } else if (mode !== 'title') {
            const who = antBySlot(e.slot);
            if (who) toast(`${who.name} was eaten by ${e.by}`);
          }
          break;
        case 'evolve':
          if (mine) {
            (e.level === 1 ? sfx.hatch : sfx.evolve)();
            toast(e.level === 1 ? 'You hatched into a Baby Ant! Space or click to bite.' : `You evolved into a ${STAGES[e.level].name}! ${STAGES[e.level].blurb}`, '#ffe27a');
            if (e.level === MAX_LEVEL) toast('THE COSMIC ANT! Fill your food bar once more to rebirth.', '#9fe8ff');
            if (e.level > save.best) save.best = e.level;
            if (mode === 'local') { gameEvent('win'); offerCards(`${STAGES[e.level].name}!`, CARDS); }
            for (const k of ABILITY_KEYS) if (ABILITIES[k].level === e.level) toast(`New ability: ${ABILITIES[k].icon} ${ABILITIES[k].name}! Press ${k.toUpperCase()}. ${ABILITIES[k].blurb}`, '#9fe8ff');
          }
          { const a = antBySlot(e.slot); if (a) renderer.pop({ kind: 'ring', x: a.x, y: a.y, color: '#ffe27a', size: STAGES[e.level].size * 1.2 }); }
          break;
        case 'rebirth':
          if (mine) { sfx.rebirth(); toast(`REBIRTH! You are an egg again, with ${power(e.rebirths).toFixed(2)}x power.`, '#ffd84a'); }
          { const a = antBySlot(e.slot); if (a) renderer.pop({ kind: 'ring', x: a.x, y: a.y, color: '#ffd84a', size: 260 }); }
          break;
      }
    }
    const near = (x: number, y: number) => Math.hypot(x - renderer.camX, y - renderer.camY) < 900;

    function antBySlot(slot: number): ViewAnt | undefined {
      if (mode === 'local' && game) { const a = game.playerAnt(slot); return a ? viewOf(a) : undefined; }
      for (const a of rAnts.values()) if (a.slot === slot) return a;
      return undefined;
    }

    function viewOf(a: Ant): ViewAnt {
      return { id: a.id, slot: a.slot, name: a.name, level: a.level, rebirths: a.rebirths, x: a.x, y: a.y, a: a.a, moving: a.moving, bite: a.bite, hurt: a.hurt, hp: a.hp / maxHp(a), dead: a.dead > 0,
        jump: a.jump, jumpDur: JUMP_TIME[a.jumpKind], magnet: a.magnet > 0, dashing: a.dash > 0 };
    }

    function myView(): ViewAnt | undefined {
      if (mode === 'local' && game) { const a = game.playerAnt(mySlot); return a ? viewOf(a) : undefined; }
      if (mode === 'friend') return myLocal ?? undefined;
      return undefined;
    }

    function persist() {
      const me = myView();
      if (!me || mode === 'title') return;
      save = { v: 1, level: me.level, food: myFood(), rebirths: me.rebirths, best: Math.max(save.best, me.level) };
      writeSave(save);
    }

    // ---------- HUD ----------
    let hudLevel = -1, hudKey = '';
    function updateHud(me: ViewAnt | undefined, all: ViewAnt[]) {
      if (!me) return;
      const st = STAGES[me.level];
      if (hudLevel !== me.level) {
        hudLevel = me.level;
        const ic = $('.ap-icon');
        ic.innerHTML = '';
        ic.appendChild(copyIcon(me.level, 52));
        $('.ap-name').innerHTML = `<b>L${me.level}</b> ${st.name}`;
      }
      const mhp = st.hp * power(me.rebirths);
      ($('.ap-hp i')).style.width = Math.max(0, me.hp * 100) + '%';
      $('.ap-hp span').textContent = `${Math.ceil(me.hp * mhp)} / ${Math.round(mhp)}`;
      const need = foodNeeded(me.level), food = myFood();
      ($('.ap-food i')).style.width = Math.min(100, (food / need) * 100) + '%';
      $('.ap-food span').textContent = me.level >= MAX_LEVEL ? `Rebirth food ${Math.floor(food)} / ${need}` : `Food ${Math.floor(food)} / ${need}`;
      $('.ap-power').textContent = `Power ${power(me.rebirths).toFixed(2)}x${me.rebirths ? ' · ★' + me.rebirths : ''} · Bite ${Math.round(st.dmg * power(me.rebirths))}`;
      const full = food >= need && !me.dead;
      const showEvolve = full && me.level > 0;
      evolveBtn.hidden = !showEvolve;
      if (showEvolve) {
        const txt = me.level >= MAX_LEVEL
          ? `🌟 REBIRTH → egg with ${power(me.rebirths + 1).toFixed(2)}x power (Enter)`
          : `⬆ Evolve into ${STAGES[me.level + 1].name}! (Enter)`;
        if (evolveBtn.textContent !== txt) evolveBtn.textContent = txt;
        evolveBtn.classList.toggle('reb', me.level >= MAX_LEVEL);
      }
      // abilities: locked below their level, dimmed while cooling down
      for (const b of el.querySelectorAll<HTMLButtonElement>('.ap-ab')) {
        const k = b.dataset.ab as AbilityKey;
        const locked = me.level < ABILITIES[k].level;
        const cd = cdLeft(k);
        b.classList.toggle('locked', locked);
        b.classList.toggle('cool', !locked && cd > 0.25);
        const c = b.querySelector<HTMLElement>('.ap-cd')!;
        c.style.height = locked ? '0%' : Math.min(100, (cd / ABILITIES[k].cd) * 100) + '%';
        c.textContent = !locked && cd > 0.25 ? String(Math.ceil(cd)) : '';
      }
      // players
      const ps = all.filter((a) => a.slot >= 0).sort((p, q) => q.level - p.level || q.rebirths - p.rebirths);
      const key = ps.map((p) => `${p.slot}:${p.name}:${p.level}:${p.rebirths}`).join('|');
      if (key !== hudKey) {
        hudKey = key;
        $('.ap-players').innerHTML = ps.length > 1
          ? ps.map((p) => `<div style="color:${PLAYER_COLORS[p.slot % PLAYER_COLORS.length]}">${p.slot === mySlot ? '▶ ' : ''}${esc(p.name)} · L${p.level}${p.rebirths ? ' ★' + p.rebirths : ''}</div>`).join('')
          : '';
      }
      if (me.hp < lastHp - 0.02) { sfx.hurt(); el.classList.remove('ap-ouch'); void el.offsetWidth; el.classList.add('ap-ouch'); }
      lastHp = me.hp;
    }

    // ---------- loop ----------
    let raf = 0, last = performance.now(), acc = 0, netAcc = 0, saveAcc = 0, miniAcc = 0, time = 0, demoA = 0;
    let localBiteT = 0;
    const STEP = 1 / 60;
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      time += dt;
      const [mx, my] = readStick();
      let ants: ViewAnt[] = [], food: Iterable<ViewFood> = [];
      let me: ViewAnt | undefined;

      if (mode === 'title' || mode === 'local') {
        if (game) {
          if (mode === 'local') game.inputs.set(mySlot, { mx, my, bite: biting() });
          acc += dt;
          while (acc >= STEP) { game.step(STEP); acc -= STEP; }
          const evs = game.takeEvents();
          if (mode === 'local') for (const e of evs) handleEvent(e);
          if (host) {
            pendingEvents.push(...evs);
            netAcc += dt;
            if (netAcc >= 1 / 20) {
              netAcc = 0;
              const rows = [...game.ants.values()].map(antRow);
              // ants on the fast lane (the next snapshot replaces them); food and events on the reliable channel
              for (const slot of host.friends()) host.sendFast(slot, { t: 's', ants: rows, fa: [], fr: [], ev: [] } satisfies ToFriend);
              if (game.foodAdded.length || game.foodRemoved.length || pendingEvents.length) {
                host.broadcast({ t: 'd', fa: game.foodAdded.map(foodRow), fr: game.foodRemoved, ev: pendingEvents } satisfies ToFriend);
              }
              game.foodAdded = []; game.foodRemoved = []; pendingEvents = [];
            }
          } else { game.foodAdded = []; game.foodRemoved = []; }
          ants = [...game.ants.values()].map(viewOf);
          food = game.food.values();
          me = mode === 'local' ? ants.find((a) => a.slot === mySlot) : undefined;
          if (mode === 'title') {
            // drift the camera over the yard behind the title
            demoA += dt * 0.05;
            renderer.camX = world.puddles.length ? 2100 + Math.cos(demoA) * 900 : 2100;
            renderer.camY = 2100 + Math.sin(demoA * 1.3) * 900;
          }
        }
      } else if (mode === 'friend') {
        for (const a of rAnts.values()) {
          a.bite = Math.max(0, a.bite - dt);
          a.hurt = Math.max(0, a.hurt - dt);
          if (a.jump) a.jump = Math.max(0, a.jump - dt);
          if (a === myLocal) continue;
          const k = Math.min(1, dt * 12);
          a.x += (a.tx - a.x) * k;
          a.y += (a.ty - a.y) * k;
          let d = a.ta - a.a;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          a.a += d * k;
        }
        if (myLocal && !myLocal.dead) {
          myLocal.dashT = Math.max(0, myLocal.dashT - dt);
          myLocal.dashing = myLocal.dashT > 0;
          moveAnt(world, myLocal, mx, my, dt, myLocal.dashing);
          localBiteT -= dt;
          if (biting() && localBiteT <= 0 && myLocal.level > 0 && !myLocal.jump) { localBiteT = 0.42; myLocal.bite = 0.22; }
        }
        for (const k of ABILITY_KEYS) myCd[k] = Math.max(0, myCd[k] - dt);
        netAcc += dt;
        if (netAcc >= 1 / 20 && friend && myLocal) {
          netAcc = 0;
          friend.sendFast({ t: 'me', x: Math.round(myLocal.x * 10) / 10, y: Math.round(myLocal.y * 10) / 10, a: Math.round(myLocal.a * 100) / 100, m: myLocal.moving, b: biting() } satisfies ToHost);
        }
        ants = [...rAnts.values()];
        food = rFood.values();
        me = myLocal ?? undefined;
      }

      renderer.draw(ants, food, me, dt, time);
      if (mode !== 'title') {
        updateHud(me, ants);
        miniAcc += dt;
        if (miniAcc > 0.25) { miniAcc = 0; drawMinimap(mini, world, ants, me); }
        saveAcc += dt;
        if (saveAcc > 3) { saveAcc = 0; persist(); }
      }
    }

    const onResize = () => renderer.resize();
    window.addEventListener('resize', onResize);
    const onHide = () => { if (document.hidden) persist(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', persist);

    showTitle();
    if (autoJoinOn()) void autoStart();

    /** Tim's setting on the game picker: join a friend's yard by itself, or start yours and open it to friends. */
    async function autoStart() {
      const status = document.createElement('p');
      status.className = 'ap-sub';
      screen.querySelector('.ap-title')?.appendChild(status);
      const found = new Map<string, HostInfo>();
      const r = await autoJoinOrHost({
        list: async () => (await listHosts()).map((h) => { found.set(h.id, h); return { code: h.id, name: h.name, players: h.players }; }),
        max: MAX_PLAYERS,
        join: (id) => startFriend(found.get(id)!),
        host: async () => startLocal(true),
        say: (t) => { status.textContent = t; },
        cancelled: () => mode !== 'title' || !status.isConnected,
      });
      if (r === 'failed') status.textContent = 'Couldn’t find a game online. Pick an option here instead.';
    }
    raf = requestAnimationFrame(frame);

    return () => {
      persist();
      cancelAnimationFrame(raf);
      host?.close();
      friend?.close();
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', blur);
      window.removeEventListener('mouseup', mu);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('beforeunload', persist);
      document.removeEventListener('visibilitychange', onHide);
      el.remove();
    };
  },
} satisfies GameModule;
