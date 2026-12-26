// Arcadia Drift: an 8-player adventure where every forgotten game lives on inside an old arcade.
// Original game, story, characters and art (from the "Six mash-up game ideas" page, idea 2).
// The host's device runs the world (sim.ts); friends join by QR code, the online list, or auto-join, and send
// their inputs over WebRTC (net.ts, the Snatchlings / Explorer way).
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { autoJoinOn, autoJoinOrHost } from '../../hub/joinmode';
import * as account from '../../hub/account';
import { InputQueue, InputSender, Predictor, SnapBuffer, lerp, type Stamped } from '../../net/smooth';
import { ENEMIES, HEROES, MAX_PLAYERS, PRIZES, SCENES, TILE, UPGRADES, newProgress, upgradeCost, type Progress, type SceneId, type ZoneId } from './data';
import { CARTS, LINKS, TOWER_TWISTS, cartOf, floorName, hasLink, type Bag, type CartId } from './carts';
import { HUB_THINGS } from './maps';
import { drawHero } from './art';
import { Renderer } from './render';
import {
  CAB_NEED, addPlayer, buy, enterZone, newState, noInput, packView, pickCart, removePlayer, setHero, step, stepMove, toView, unpackView, zoneMap, zoneName,
  type Ev, type Input, type Mover, type State, type View,
} from './sim';
import { jumpSpeed, newBody, stepBody, towerMap, type Body, type TowerMap } from './tower';
import { PY, padWidth, stepPaddle } from './breaker';
import { WAVE_COUNT } from './snake';
import { mixModes } from './drawmodes';
import { hostWorld, joinWorld, listHosts, type FriendSession, type HostInfo, type HostSession } from './net';
import { isMuted, music, sfx, toggleMute, unlock } from './audio';
import a1 from './img/a1.jpg';
import a2 from './img/a2.jpg';
import a3 from './img/a3.jpg';
import a4 from './img/a4.jpg';
import type { TileMap } from './maps';

const ID = 'arcadia-drift';
const NAME_KEY = 'arcadia-drift-name';
const HERO_KEY = 'arcadia-drift-hero';
const SAVE_KEY = 'arcadia-drift-save-v1';
const JOIN_PARAM = 'arcadia';
const STEP = 1 / 60;
const SEND_EVERY = 1 / 20;
const IMG: Record<string, string> = { a1, a2, a3, a4, memory: a1, glitch: a4 };

type Packed = [mx: number, my: number, ax: number, ay: number, atk: number, spc: number, use: number, roll: number];
const pack = (i: Input): Packed => [Math.round(i.mx * 100), Math.round(i.my * 100), Math.round(i.ax * 100), Math.round(i.ay * 100), i.atk ? 1 : 0, i.spc & 255, i.use & 255, i.roll & 255];
const clamp1 = (v: unknown) => Math.max(-1, Math.min(1, Number(v) || 0));
const unpack = (p: Packed): Input => ({
  mx: clamp1(Number(p?.[0]) / 100), my: clamp1(Number(p?.[1]) / 100), ax: clamp1(Number(p?.[2]) / 100), ay: clamp1(Number(p?.[3]) / 100),
  atk: p?.[4] ? 1 : 0, spc: Number(p?.[5]) | 0, use: Number(p?.[6]) | 0, roll: Number(p?.[7]) | 0,
});

type Msg =
  | { t: 'hi'; name: string; hero: number }
  | { t: 'in'; l: Stamped<Packed>[] }
  | { t: 'buy'; what: 'prize' | 'up' | 'cart'; id: string }
  | { t: 'hero'; hero: number }
  | { t: 'snap'; s: ReturnType<typeof packView>; you: number; ack: number }
  | { t: 'ev'; ev: Ev[] }
  | { t: 'zone'; zone: ZoneId; seed: number; rev: number; ch: [number, number][] }
  | { t: 'full' };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

function loadSave(): Progress {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      const p: Progress = { ...newProgress(), ...raw, up: { ...newProgress().up, ...(raw.up ?? {}) } };
      // saves from before the cabinets had levels: what you've already beaten counts as level 1
      if (!raw.lv) { p.lv = { tower: p.shards >= 2 ? 1 : 0, snake: p.shards >= 3 ? 1 : 0, breaker: p.finale ? 1 : 0 }; p.deep = p.shards >= 1 ? 1 : 0; }
      return p;
    }
  } catch { /* a broken save starts fresh */ }
  return newProgress();
}
const writeSave = (p: Progress) => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(p)); } catch { /* private mode */ } };

const isTouch = () => matchMedia('(pointer: coarse)').matches;

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Arcadia Drift';
    root.innerHTML = `<div class="ad"></div>`;
    const el = root.querySelector<HTMLDivElement>('.ad')!;
    let stop: (() => void) | null = null;
    let listTimer = 0;
    let dead = false;

    const joinId = new URLSearchParams(location.search).get(JOIN_PARAM);
    if (joinId) {
      const u = new URL(location.href);
      u.searchParams.delete(JOIN_PARAM);
      history.replaceState(null, '', u.toString());
    }
    if (!localStorage.getItem(NAME_KEY) && !account.playerName()) localStorage.setItem(NAME_KEY, `Player ${10 + Math.floor(Math.random() * 90)}`);
    const myName = () => (localStorage.getItem(NAME_KEY) || account.playerName() || 'Player').slice(0, 14);
    const myHero = () => Math.max(0, Math.min(HEROES.length - 1, Number(localStorage.getItem(HERO_KEY) ?? 0) | 0));

    // ---------- menu ----------

    function menu(msg = '') {
      stop?.();
      stop = null;
      music(null);
      const prog = loadSave();
      el.innerHTML = `<div class="ad-menu">
        <button class="ad-back" data-a="exit">← Games</button>
        <div class="ad-banner" style="background-image:url(${a1})"><div class="ad-banner-in">
          <h1>Arcadia Drift</h1>
          <p class="ad-tag">Every forgotten game is still alive in here, and every cabinet is a different one. Dig, climb, slither and break bricks with up to 8 friends.</p>
        </div></div>
        ${msg ? `<p class="ad-msg">${esc(msg)}</p>` : ''}
        <div class="ad-card">
          <h2>Pick your hero</h2>
          <div class="ad-heroes">${HEROES.map((h, i) => `<button class="ad-hero ${i === myHero() ? 'on' : ''}" data-hero="${i}" style="--c:${h.c2}"><canvas width="120" height="120"></canvas><b>${esc(h.name)}</b><span>${esc(h.title)}</span></button>`).join('')}</div>
          <p class="ad-hero-info"></p>
          <label class="ad-row">Your name <input class="ad-name" maxlength="14" value="${esc(myName())}"></label>
        </div>
        <div class="ad-card">
          <h2>Play</h2>
          <button class="ad-btn big" data-a="host">${prog.seen.includes('intro') ? 'Continue your adventure' : 'Start the adventure'}</button>
          <p class="ad-small">Memory Shards ${prog.shards}/3 · 🎟 ${prog.tickets} · 🧊 ${prog.cubes}. Friends join your arcade by scanning your 📱 QR code, or from Join online.</p>
          ${prog.seen.length ? `<button class="ad-link" data-a="reset">Start over from the beginning</button>` : ''}
        </div>
        <div class="ad-card">
          <h2>Join online</h2>
          <div class="ad-list"><p class="ad-small">Looking for arcades…</p></div>
        </div>
        <details class="ad-how"><summary>How to play</summary>
          <ul>
            <li><b>The arcade:</b> walk with WASD or the arrow keys (or drag on the left on a phone). Stand by a cabinet and press Use (E), and the whole team jumps into that game. Every cabinet is a different kind of game, and none of them has a clock.</li>
            <li><b>Blockdeep Caverns</b> (a digging adventure): Attack with J or the mouse, Special with K or Space, Roll with Shift. Dig blocks, find 3 Pixel Keys and beat the boss. Every chest has a <b>power cartridge</b>: pick one of three. Some pairs LINK into something wild. After a boss, take your haul home or go one floor deeper, where it's harder and there are new bosses.</li>
            <li><b>The Glitch Tower</b> (jump and climb, seen from the side): Space, W or ↑ jumps (press again in the air to jump twice), Shift dashes, J attacks, and landing on a glitch stomps it. Use zips you up to your team's highest flag.</li>
            <li><b>Pixel Serpents</b> (snakes): steer, eat pixels to grow, hold Attack to zoom. A glitch worm pops when its head bumps into anybody's tail, so wrap around them together. Bumping a worm only costs you half your tail.</li>
            <li><b>Heart Breaker</b> (Milo's brick breaker): slide your paddle, Attack launches your ball, Special makes it a fireball. A lost ball comes right back.</li>
            <li><b>Beat a cabinet and it levels up:</b> icy, floaty and windy towers, hunter worms, new brick walls, shards around the Heart.</li>
            <li><b>The Prize Counter</b> turns tickets into things for the arcade, and <b>the Workbench</b> turns cubes into upgrades for the whole team.</li>
          </ul>
        </details>
      </div>`;
      // animated hero portraits
      const cards = [...el.querySelectorAll<HTMLButtonElement>('.ad-hero')];
      const info = el.querySelector<HTMLParagraphElement>('.ad-hero-info')!;
      const showInfo = () => {
        const h = HEROES[myHero()];
        info.innerHTML = `<b>${esc(h.name)}</b>, ${esc(h.title)}: ${esc(h.blurb)} Special: <b>${esc(h.specialName)}</b>.`;
      };
      showInfo();
      let raf = 0;
      const anim = (ms: number) => {
        const t = ms / 1000;
        cards.forEach((c, i) => {
          const cv = c.querySelector('canvas')!;
          const g = cv.getContext('2d')!;
          g.clearRect(0, 0, 120, 120);
          const on = c.classList.contains('on');
          drawHero(g, i, 60, 104, on ? Math.PI / 2 + Math.sin(t * 1.5) * 0.9 : Math.PI / 2, t, { walk: on ? t * 0.6 : 0, atk: on && t % 2 < 0.22 ? 0.22 - (t % 2) : 0 }, 2.3);
        });
        raf = requestAnimationFrame(anim);
      };
      raf = requestAnimationFrame(anim);
      cards.forEach((c) => {
        c.onclick = () => {
          unlock();
          sfx.page();
          localStorage.setItem(HERO_KEY, c.dataset.hero!);
          cards.forEach((x) => x.classList.toggle('on', x === c));
          showInfo();
        };
      });
      const nameInput = el.querySelector<HTMLInputElement>('.ad-name')!;
      nameInput.oninput = () => localStorage.setItem(NAME_KEY, nameInput.value.trim());
      el.querySelector<HTMLButtonElement>('[data-a="host"]')!.onclick = () => { unlock(); cancelAnimationFrame(raf); clearInterval(listTimer); void startHost(); };
      const reset = el.querySelector<HTMLButtonElement>('[data-a="reset"]');
      if (reset) {
        let armed = false;
        reset.onclick = () => {
          if (!armed) { armed = true; reset.textContent = 'Tap again to erase your arcade and start over'; return; }
          localStorage.removeItem(SAVE_KEY);
          menu('Fresh start! Your arcade is brand new again.');
        };
      }
      const listEl = el.querySelector<HTMLDivElement>('.ad-list')!;
      const refresh = async () => {
        try {
          const hosts = await listHosts();
          if (dead || !listEl.isConnected) return;
          listEl.innerHTML = hosts.length
            ? hosts.map((h) => `<div class="ad-host"><span><b>${esc(h.name)}</b>'s arcade · ${h.players}/${MAX_PLAYERS}</span><button class="ad-btn" data-join="${esc(h.id)}" ${h.players >= MAX_PLAYERS ? 'disabled' : ''}>Join</button></div>`).join('')
            : `<p class="ad-small">No arcades open right now. Start one and invite your friends!</p>`;
          listEl.querySelectorAll<HTMLButtonElement>('[data-join]').forEach((b) => {
            b.onclick = () => {
              unlock();
              const h = hosts.find((x) => x.id === b.dataset.join)!;
              cancelAnimationFrame(raf);
              clearInterval(listTimer);
              void startGuest(h);
            };
          });
        } catch {
          if (listEl.isConnected) listEl.innerHTML = `<p class="ad-small">Can't reach the online list right now.</p>`;
        }
      };
      void refresh();
      clearInterval(listTimer);
      listTimer = window.setInterval(() => void refresh(), 5000);
      stop = () => { cancelAnimationFrame(raf); clearInterval(listTimer); };
    }

    // ---------- the play screen (host and friends) ----------

    function playScreen(isHost: boolean) {
      const touch = isTouch();
      el.innerHTML = `<div class="ad-play ${touch ? 'touch' : ''}">
        <canvas class="ad-canvas"></canvas>
        <div class="ad-hud">
          <ol class="ad-party"></ol>
          <div class="ad-goal"></div>
          <div class="ad-boss" hidden><b></b><i><s></s></i></div>
          <div class="ad-top">
            <span class="ad-res"></span>
            ${isHost ? `<button class="ad-ico" data-a="invite" title="Invite friends">📱</button><button class="ad-ico" data-a="home" title="Back to the arcade" hidden>🏠</button>` : ''}
            <button class="ad-ico" data-a="heroes" title="Change hero">🦸</button>
            <button class="ad-ico" data-a="mute" title="Sound">${isMuted() ? '🔇' : '🔊'}</button>
            <button class="ad-ico" data-a="leave" title="Leave">✕</button>
          </div>
          <div class="ad-bag" hidden></div>
          <div class="ad-toasts"></div>
          <div class="ad-say" hidden><b></b><span></span></div>
          <div class="ad-hint" hidden></div>
          <div class="ad-big" hidden></div>
          <div class="ad-results" hidden></div>
          <div class="ad-stick"><div class="ad-knob"></div></div>
          <div class="ad-pad">
            <button class="ad-act use" data-k="use"><span>USE</span></button>
            <button class="ad-act roll" data-k="roll"><span>ROLL</span></button>
            <button class="ad-act spc" data-k="spc"><span>★</span><i></i></button>
            <button class="ad-act atk" data-k="atk"><span>⚔</span></button>
          </div>
          <div class="ad-cool"><i></i><span></span></div>
        </div>
        <div class="ad-scene" hidden></div>
        <div class="ad-modal" hidden></div>
      </div>`;
      const canvas = el.querySelector<HTMLCanvasElement>('.ad-canvas')!;
      const ctx = canvas.getContext('2d')!;
      const resize = () => {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(canvas.clientWidth * dpr);
        canvas.height = Math.round(canvas.clientHeight * dpr);
      };
      resize();
      window.addEventListener('resize', resize);
      const renderer = new Renderer();

      // ----- input -----
      const input: Input = noInput();
      const keys = new Set<string>();
      let mouse = { x: 0, y: 0, at: -1e9, down: false };
      let stick = { id: -1, ox: 0, oy: 0, x: 0, y: 0 };
      let atkHeld = false;
      const modalOpen = () => !modal.hidden || !sceneEl.hidden;
      const onKey = (e: KeyboardEvent) => {
        if ((e.target as HTMLElement).tagName === 'INPUT') return;
        const down = e.type === 'keydown';
        const k = e.code;
        if (!sceneEl.hidden) {
          if (down && (k === 'Space' || k === 'Enter' || k === 'KeyE' || k === 'KeyJ')) { e.preventDefault(); nextSlide(); }
          return;
        }
        if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k)) e.preventDefault();
        if (down && !e.repeat) {
          unlock();
          if (openWhat === 'cart') { const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(k); if (i >= 0) modal.querySelectorAll<HTMLButtonElement>('[data-cart]')[i]?.click(); return; }
          if (k === 'KeyE' || k === 'Enter') { if (!modal.hidden) closeModal(); else input.use++; }
          if (k === 'KeyK' || k === 'Space') input.spc++;
          if (k === 'ShiftLeft' || k === 'ShiftRight' || k === 'KeyL') input.roll++;
        }
        if (down) keys.add(k); else keys.delete(k);
      };
      window.addEventListener('keydown', onKey);
      window.addEventListener('keyup', onKey);
      const blur = () => { keys.clear(); mouse.down = false; atkHeld = false; };
      window.addEventListener('blur', blur);
      canvas.addEventListener('mousemove', (e) => { mouse = { ...mouse, x: e.clientX, y: e.clientY, at: performance.now() }; });
      canvas.addEventListener('mousedown', (e) => { unlock(); if (e.button === 0) mouse.down = true; else if (e.button === 2) input.spc++; mouse.at = performance.now(); mouse.x = e.clientX; mouse.y = e.clientY; });
      window.addEventListener('mouseup', () => { mouse.down = false; });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      const knob = el.querySelector<HTMLDivElement>('.ad-knob')!;
      const stickEl = el.querySelector<HTMLDivElement>('.ad-stick')!;
      const hud = el.querySelector<HTMLDivElement>('.ad-hud')!;
      hud.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' || (e.target as HTMLElement).closest('button, .ad-say')) return;
        unlock();
        if (e.clientX > window.innerWidth * 0.5 || stick.id >= 0) return;
        stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
        stickEl.style.left = `${e.clientX - 60}px`;
        stickEl.style.top = `${e.clientY - 60}px`;
        stickEl.classList.add('on');
      });
      const onMove = (e: PointerEvent) => { if (e.pointerId === stick.id) { stick.x = e.clientX; stick.y = e.clientY; } };
      const onUp = (e: PointerEvent) => { if (e.pointerId === stick.id) { stick.id = -1; stickEl.classList.remove('on'); } };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      el.querySelectorAll<HTMLButtonElement>('.ad-act').forEach((b) => {
        const k = b.dataset.k!;
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          unlock();
          if (k === 'atk') atkHeld = true;
          else if (k === 'use') input.use++;
          else if (k === 'spc') input.spc++;
          else if (k === 'roll') input.roll++;
        });
        if (k === 'atk') {
          const up = () => { atkHeld = false; };
          b.addEventListener('pointerup', up);
          b.addEventListener('pointercancel', up);
          b.addEventListener('pointerleave', up);
        }
      });

      let meXY = { x: 0, y: 0 };
      const readInput = () => {
        let mx = 0, my = 0;
        if (!modalOpen()) {
          if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
          if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
          if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
          if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
          if (stick.id >= 0) {
            const dx = stick.x - stick.ox, dy = stick.y - stick.oy, len = Math.hypot(dx, dy);
            const m = Math.min(1, len / 50);
            if (len > 6) { mx = (dx / len) * m; my = (dy / len) * m; }
            const kl = Math.min(len, 50);
            knob.style.transform = `translate(${len ? (dx / len) * kl : 0}px, ${len ? (dy / len) * kl : 0}px)`;
          }
        }
        input.mx = mx;
        input.my = my;
        input.atk = !modalOpen() && (atkHeld || mouse.down || keys.has('KeyJ')) ? 1 : 0;
        // the mouse aims while it's being used
        if (performance.now() - mouse.at < 2500 && !touch) {
          const dpr = canvas.width / canvas.clientWidth;
          const cam = renderer.cam;
          const wx = cam.x + (mouse.x * dpr - canvas.width / 2) / cam.z, wy = cam.y + (mouse.y * dpr - canvas.height / 2) / cam.z;
          const dx = wx - meXY.x, dy = wy - (meXY.y - 16), l = Math.hypot(dx, dy) || 1;
          input.ax = dx / l;
          input.ay = dy / l;
        } else { input.ax = 0; input.ay = 0; }
        return input;
      };

      // ----- HUD -----
      const partyEl = el.querySelector<HTMLOListElement>('.ad-party')!;
      const goalEl = el.querySelector<HTMLDivElement>('.ad-goal')!;
      const resEl = el.querySelector<HTMLSpanElement>('.ad-res')!;
      const hintEl = el.querySelector<HTMLDivElement>('.ad-hint')!;
      const bigEl = el.querySelector<HTMLDivElement>('.ad-big')!;
      const bossEl = el.querySelector<HTMLDivElement>('.ad-boss')!;
      const resultsEl = el.querySelector<HTMLDivElement>('.ad-results')!;
      const coolEl = el.querySelector<HTMLDivElement>('.ad-cool')!;
      const spcBtn = el.querySelector<HTMLButtonElement>('.ad-act.spc i')!;
      const homeBtn = el.querySelector<HTMLButtonElement>('[data-a="home"]');
      const toastsEl = el.querySelector<HTMLDivElement>('.ad-toasts')!;
      const sayEl = el.querySelector<HTMLDivElement>('.ad-say')!;
      const sceneEl = el.querySelector<HTMLDivElement>('.ad-scene')!;
      const modal = el.querySelector<HTMLDivElement>('.ad-modal')!;
      let sayTimer = 0;
      const toast = (text: string, kind = '') => {
        const d = document.createElement('div');
        d.className = `ad-toast ${kind}`;
        d.textContent = text;
        toastsEl.prepend(d);
        while (toastsEl.children.length > 4) toastsEl.lastElementChild!.remove();
        setTimeout(() => d.remove(), 4500);
      };
      const say = (who: string, text: string) => {
        sayEl.hidden = false;
        sayEl.querySelector('b')!.textContent = who;
        const span = sayEl.querySelector('span')!;
        span.textContent = '';
        let i = 0;
        clearInterval(sayTimer);
        sayTimer = window.setInterval(() => {
          i += 2;
          span.textContent = text.slice(0, i);
          if (i % 6 === 0) sfx.talk();
          if (i >= text.length) {
            clearInterval(sayTimer);
            sayTimer = window.setTimeout(() => { sayEl.hidden = true; }, 3500 + text.length * 25);
          }
        }, 28);
      };
      sayEl.onclick = () => { sayEl.hidden = true; };
      let bigTimer = 0;
      const big = (text: string, ms = 1600) => {
        bigEl.hidden = false;
        bigEl.textContent = text;
        bigEl.classList.remove('pop');
        void bigEl.offsetWidth;
        bigEl.classList.add('pop');
        clearTimeout(bigTimer);
        bigTimer = window.setTimeout(() => { bigEl.hidden = true; }, ms);
      };

      // ----- story scenes -----
      let slides: { img: string; who?: string; text: string }[] = [];
      let slideI = 0;
      const queue: SceneId[] = [];
      const showScene = (id: SceneId) => {
        if (!sceneEl.hidden) { queue.push(id); return; }
        slides = SCENES[id].slides;
        slideI = 0;
        sceneEl.hidden = false;
        sceneEl.dataset.title = SCENES[id].title;
        renderSlide();
      };
      const renderSlide = () => {
        const s = slides[slideI];
        sceneEl.innerHTML = `<div class="ad-slide ${s.img}" style="background-image:url(${IMG[s.img]})"></div>
          <div class="ad-scene-box"><h3>${esc(sceneEl.dataset.title ?? '')}</h3>${s.who ? `<b>${esc(s.who)}</b>` : ''}<p>${esc(s.text)}</p>
          <div class="ad-scene-row"><span>${slideI + 1} / ${slides.length}</span><button class="ad-btn ghost" data-s="skip">Skip</button><button class="ad-btn" data-s="next">${slideI === slides.length - 1 ? 'Let\'s go!' : 'Next ▸'}</button></div></div>`;
        sceneEl.querySelector<HTMLButtonElement>('[data-s="next"]')!.onclick = (e) => { e.stopPropagation(); nextSlide(); };
        sceneEl.querySelector<HTMLButtonElement>('[data-s="skip"]')!.onclick = (e) => { e.stopPropagation(); slideI = slides.length - 1; nextSlide(); };
        sceneEl.onclick = () => nextSlide();
      };
      const nextSlide = () => {
        sfx.page();
        slideI++;
        if (slideI >= slides.length) {
          sceneEl.hidden = true;
          sceneEl.innerHTML = '';
          const n = queue.shift();
          if (n) showScene(n);
          return;
        }
        renderSlide();
      };

      // ----- shop, workbench, hero picker -----
      let doBuy: (what: 'prize' | 'up' | 'cart', id: string) => void = () => {};
      let doHero: (hero: number) => void = () => {};
      let lastView: View | null = null;
      let openWhat: 'shop' | 'bench' | 'heroes' | 'invite' | 'cart' | null = null;
      const closeModal = () => { modal.hidden = true; modal.innerHTML = ''; openWhat = null; };
      const openShop = (what: 'shop' | 'bench') => {
        openWhat = what;
        modal.hidden = false;
        renderShop();
      };
      // ----- power cartridges -----
      const bagEl = el.querySelector<HTMLDivElement>('.ad-bag')!;
      const bagOf = (arr: number[]): Bag => Object.fromEntries(CARTS.map((c, i) => [c.id, arr[i] || 0]).filter((x) => x[1])) as Bag;
      const openCarts = (ids: CartId[], bag: Bag, left: number) => {
        openWhat = 'cart';
        modal.hidden = false;
        const at = performance.now();
        modal.innerHTML = `<div class="ad-sheet carts"><h2>🎮 Pick a power cartridge</h2><p class="ad-small">It lasts until you go home.${left > 1 ? ` ${left - 1} more after this.` : ''}</p>
          <div class="ad-carts">${ids.map((id, i) => {
            const c = cartOf(id);
            if (!c) return '';
            const has = bag[c.id] ?? 0;
            const link = LINKS.find((l) => (l.a === id && bag[l.b]) || (l.b === id && bag[l.a]));
            const maybe = LINKS.find((l) => l.a === id || l.b === id);
            const mate = maybe && cartOf(maybe.a === id ? maybe.b : maybe.a);
            const fresh = link && !hasLink(bag, link.id);
            return `<button class="ad-cart ${fresh ? 'link' : ''}" data-cart="${id}"><i>${c.icon}</i><b>${esc(c.name)}</b><span>${esc(c.desc)}</span><em>${'●'.repeat(has + 1)}${'○'.repeat(Math.max(0, c.max - has - 1))}</em>${fresh ? `<u>${link.icon} LINK: ${esc(link.name)}<br><small>${esc(link.desc)}</small></u>` : mate ? `<small>Links with ${mate.icon}</small>` : ''}${touch ? '' : `<kbd>${i + 1}</kbd>`}</button>`;
          }).join('')}</div></div>`;
        modal.querySelectorAll<HTMLButtonElement>('[data-cart]').forEach((b) => {
          // you may still be tapping from the fight, so the first moment doesn't count
          b.onclick = () => { if (performance.now() - at < 350) return; sfx.buy(); const id = b.dataset.cart!; closeModal(); doBuy('cart', id); };
        });
      };
      const renderShop = () => {
        const v = lastView;
        if (!v || (openWhat !== 'shop' && openWhat !== 'bench')) return;
        const pg = v.prog;
        const rows = openWhat === 'shop'
          ? PRIZES.map((p) => {
            const got = pg.prizes.includes(p.id);
            return `<div class="ad-item ${got ? 'got' : ''}"><div><b>${esc(p.name)}</b><span>${esc(p.desc)}</span></div>${got ? '<em>In the arcade ✓</em>' : `<button class="ad-btn" data-buy="${p.id}" ${pg.tickets < p.cost ? 'disabled' : ''}>🎟 ${p.cost}</button>`}</div>`;
          }).join('')
          : UPGRADES.map((u) => {
            const lvl = pg.up[u.id];
            const c = upgradeCost(u, lvl);
            const max = lvl >= u.max;
            return `<div class="ad-item ${max ? 'got' : ''}"><div><b>${esc(u.name)} ${'●'.repeat(lvl)}${'○'.repeat(u.max - lvl)}</b><span>${esc(u.desc)}</span></div>${max ? '<em>Maxed ✓</em>' : `<button class="ad-btn" data-up="${u.id}" ${pg.cubes < c.cubes || pg.tickets < c.tickets ? 'disabled' : ''}>🧊 ${c.cubes} · 🎟 ${c.tickets}</button>`}</div>`;
          }).join('');
        modal.innerHTML = `<div class="ad-sheet"><h2>${openWhat === 'shop' ? '🎁 Prize Counter' : '🔨 Tokens\' Workbench'}</h2>
          <p class="ad-small">${openWhat === 'shop' ? 'Spend the team\'s tickets on things for the arcade.' : 'Craft upgrades for the whole team with cubes from Blockdeep.'} You have 🎟 ${pg.tickets} · 🧊 ${pg.cubes}.</p>
          <div class="ad-items">${rows}</div><button class="ad-btn ghost" data-a="close">Close (E)</button></div>`;
        modal.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => { b.onclick = () => { sfx.buy(); doBuy('prize', b.dataset.buy!); }; });
        modal.querySelectorAll<HTMLButtonElement>('[data-up]').forEach((b) => { b.onclick = () => { sfx.buy(); doBuy('up', b.dataset.up!); }; });
        modal.querySelector<HTMLButtonElement>('[data-a="close"]')!.onclick = closeModal;
      };
      el.querySelector<HTMLButtonElement>('[data-a="heroes"]')!.onclick = () => {
        if (lastView && lastView.zone !== 'hub') { toast('You can change heroes back in the arcade.'); return; }
        openWhat = 'heroes';
        modal.hidden = false;
        modal.innerHTML = `<div class="ad-sheet"><h2>Change hero</h2><div class="ad-heroes small">${HEROES.map((h, i) => `<button class="ad-hero ${i === myHero() ? 'on' : ''}" data-hero="${i}" style="--c:${h.c2}"><canvas width="90" height="90"></canvas><b>${esc(h.name)}</b><span>${esc(h.specialName)}</span></button>`).join('')}</div><button class="ad-btn ghost" data-a="close">Close</button></div>`;
        modal.querySelectorAll<HTMLButtonElement>('.ad-hero').forEach((b) => {
          const i = Number(b.dataset.hero);
          drawHero(b.querySelector('canvas')!.getContext('2d')!, i, 45, 80, Math.PI / 2, 0, { walk: 0, atk: 0 }, 1.7);
          b.onclick = () => { localStorage.setItem(HERO_KEY, String(i)); doHero(i); sfx.page(); closeModal(); };
        });
        modal.querySelector<HTMLButtonElement>('[data-a="close"]')!.onclick = closeModal;
      };
      el.querySelector<HTMLButtonElement>('[data-a="mute"]')!.onclick = (e) => { (e.currentTarget as HTMLElement).textContent = toggleMute() ? '🔇' : '🔊'; };

      // ----- per-frame HUD -----
      let lastHud = 0;
      let lastZone: ZoneId | '' = '';
      let warpShown = '';
      const hudUpdate = (v: View, me: number, map: TileMap | null) => {
        lastView = v;
        const mine = v.players.find((p) => p.id === me);
        if (mine) meXY = { x: mine.x, y: mine.y };
        if (v.zone !== lastZone) {
          lastZone = v.zone;
          music(v.zone === 'hub' && v.prog.prizes.includes('jukebox') ? 'cozy' : v.zone);
          big(zoneName(v.zone).replace(/^the /, 'The '), 2200);
          if (openWhat === 'shop' || openWhat === 'bench' || (openWhat === 'cart' && v.zone !== 'blockdeep')) closeModal();
          if (homeBtn) homeBtn.hidden = v.zone === 'hub';
          resultsEl.hidden = true;
          // the buttons mean different things in each cabinet
          if (v.zone === 'tower' && renderer.tower?.twist) toast(TOWER_TWISTS[renderer.tower.twist]);
          const L: Record<ZoneId, [string, string, string]> = { hub: ['⚔', '★', 'ROLL'], blockdeep: ['⚔', '★', 'ROLL'], tower: ['⚔', 'JUMP', 'DASH'], snake: ['ZOOM', '', ''], breaker: ['GO', '🔥', ''] };
          const [a, b, c] = L[v.zone];
          const set = (k: string, txt: string) => { const btn = el.querySelector<HTMLButtonElement>(`.ad-act.${k}`)!; btn.hidden = !txt; btn.querySelector('span')!.textContent = txt; btn.classList.toggle('word', txt.length > 2); };
          set('atk', a); set('spc', b); set('roll', c);
        }
        // warp countdown
        const w = v.warp ? `${v.warp.to}-${Math.ceil(v.warp.t)}` : '';
        if (w !== warpShown) {
          warpShown = w;
          if (v.warp && v.warp.t > 0.5) { big(`Jumping into ${zoneName(v.warp.to)} in ${Math.ceil(v.warp.t)}…`, 1100); sfx.beep(false); }
          else if (v.warp) sfx.warp();
        }
        // special cooldown
        if (mine) {
          const h = HEROES[mine.hero];
          let f = mine.spc / h.specialCd;
          let text = v.zone === 'hub' ? h.specialName : mine.spc > 0 ? `${h.specialName} ${Math.ceil(mine.spc)}s` : `${h.specialName} ready!`;
          if (v.zone === 'breaker') {
            const pd = (Array.isArray(v.brk?.pd) ? v.brk!.pd : []).find((r) => Number(r[0]) === me);
            const c = pd ? Number(pd[3]) || 0 : 0;
            f = c / 10;
            text = c > 0 ? `Fireball ${Math.ceil(c)}s` : 'Fireball ready (Special)';
          } else if (v.zone === 'tower') { f = 0; text = 'Jump twice, dash, stomp!'; }
          else if (v.zone === 'snake') { f = 0; text = 'Hold Attack to zoom'; }
          spcBtn.style.height = `${Math.max(0, Math.min(1, f)) * 100}%`;
          coolEl.querySelector('i')!.style.width = `${(1 - Math.max(0, Math.min(1, f))) * 100}%`;
          coolEl.querySelector('span')!.textContent = text;
        }
        if (openWhat === 'cart' && v.zone !== 'blockdeep') closeModal();
        // boss bar
        const boss = v.enemies.find((e) => ENEMIES[e.kind].boss && e.awake);
        bossEl.hidden = !boss;
        if (boss) {
          bossEl.querySelector('b')!.textContent = ENEMIES[boss.kind].name;
          bossEl.querySelector<HTMLElement>('s')!.style.width = `${Math.max(0, boss.hp / boss.max) * 100}%`;
        }
        const now = performance.now();
        if (now - lastHud < 200) return;
        lastHud = now;
        resEl.textContent = `🎟 ${v.prog.tickets}  🧊 ${v.prog.cubes}  💎 ${v.prog.shards}/3`;
        // party list
        partyEl.innerHTML = v.players.filter((p) => !p.bot).map((p) => `<li class="${p.id === me ? 'me' : ''} ${p.down ? 'down' : ''}"><i style="background:${HEROES[p.hero].c2}"></i><span>${esc(p.name)}</span><em><s style="width:${Math.max(0, p.hp / p.max) * 100}%"></s></em></li>`).join('');
        const bag = mine && v.zone === 'blockdeep' ? bagOf(mine.bag) : {};
        const bits = CARTS.filter((c) => bag[c.id]).map((c) => `<span title="${esc(c.name)}: ${esc(c.desc)}">${c.icon}${(bag[c.id] ?? 0) > 1 ? `<b>${bag[c.id]}</b>` : ''}</span>`);
        const linked = LINKS.filter((l) => hasLink(bag, l.id)).map((l) => `<span class="link" title="${esc(l.name)}: ${esc(l.desc)}">${l.icon}</span>`);
        bagEl.hidden = !bits.length;
        const bagHtml = linked.join('') + bits.join('');
        if (bagEl.dataset.h !== bagHtml) { bagEl.dataset.h = bagHtml; bagEl.innerHTML = bagHtml; }
        // the goal line
        let goal = '';
        if (v.zone === 'hub') {
          goal = [
            '⭐ Story: jump into Blockdeep Caverns (first cabinet)',
            '⭐ Story: climb the Glitch Tower (second cabinet)',
            '⭐ Story: trap the worms in Pixel Serpents (third cabinet)',
            '⭐ Story: Milo\'s own game is on (the last cabinet)',
            '⭐ Chapter 1 complete! Every cabinet is open for fun',
          ][v.prog.finale ? 4 : Math.min(3, v.prog.shards)];
        } else if (v.zone === 'blockdeep') {
          const boss = v.enemies.find((e) => ENEMIES[e.kind].boss);
          const fl = `Floor ${v.floor}${v.floor > 1 ? ` · ${'❤️'.repeat(Math.max(0, v.lives))}` : ''} · `;
          goal = fl + (v.portal ? '🌀 Portal: home with your loot. 🪜 Stairs: one floor deeper' : v.keys < 3 ? `🔑 Pixel Keys: ${v.keys} / 3 (they glow on the map)` : boss ? `⚔️ The gate is open! Beat ${ENEMIES[boss.kind].name.replace(/^The /, 'the ')} (far right)` : '');
        } else if (v.zone === 'tower' && v.tower) {
          goal = v.tower.top ? '🏆 Milo\'s cabinet reached! Use there to go home' : `Level ${v.tower.lv || 1} · ` + '🧗 Climb to Milo\'s golden cabinet at the top · Use jumps you to the highest flag';
        } else if (v.zone === 'snake' && v.snake) {
          const sv = v.snake;
          goal = sv.done ? '🏆 Every worm is pixels again! Press Use to go home' : sv.left > 0 ? `🐍 Level ${sv.lv || 1} · Wave ${sv.wave} of ${WAVE_COUNT} · ${sv.left} worm${sv.left === 1 ? '' : 's'} left: wrap your tails around them` : `🐍 Eat pixels and grow… wave ${sv.wave + 1} is coming`;
        } else if (v.zone === 'breaker' && v.brk) {
          const hz = Array.isArray(v.brk.hz) ? v.brk.hz : [0, 0, 1, 0];
          goal = v.brk.done ? '💖 The Heart is free! Press Use to go home' : `💖 Level ${v.brk.lv || 1} · Bounce your ball off the Glitch Heart · ${Math.max(0, Number(hz[1]) || 0)} left`;
        }
        goalEl.textContent = goal;
        // what Use would do here
        let hint = '';
        if (mine && v.zone === 'hub') {
          let best: (typeof HUB_THINGS)[number] | null = null, bd = 78 * 78;
          for (const th of HUB_THINGS) {
            const ty = th.kind === 'cab' ? th.y + TILE * 0.6 : th.y;
            const d = (th.x - mine.x) ** 2 + (ty - mine.y) ** 2;
            if (d < bd) { bd = d; best = th; }
          }
          const b = best as (typeof HUB_THINGS)[number] | null;
          if (b) {
            if (b.kind === 'cab') hint = v.prog.shards < CAB_NEED[b.world] ? `Needs ${CAB_NEED[b.world]} Memory Shard${CAB_NEED[b.world] === 1 ? '' : 's'}` : v.warp?.to === b.world ? 'Use: stop the jump' : `Use: jump into ${zoneName(b.world)}${b.world === 'blockdeep' ? (v.prog.deep ? ` (best: floor ${v.prog.deep})` : '') : v.prog.lv[b.world] ? ` (level ${v.prog.lv[b.world] + 1})` : ''}`;
            else hint = b.kind === 'tokens' ? 'Use: talk to Tokens' : b.kind === 'shop' ? 'Use: Prize Counter' : 'Use: Workbench';
          }
        } else if (mine && v.portal && Math.hypot(v.portal.x - mine.x, v.portal.y - mine.y) < 70) hint = 'Use: go home to the arcade';
        else if (mine && v.stairs && Math.hypot(v.stairs.x - mine.x, v.stairs.y - mine.y) < 70) hint = `Use: down to floor ${v.floor + 1} (${floorName(v.floor + 1)})`;
        else if (mine?.down) hint = 'Knocked out! A friend standing next to you picks you up faster';
        if (touch) hint = hint.replace('Use:', 'USE:');
        else hint = hint.replace('Use:', 'E:');
        hintEl.hidden = !hint;
        hintEl.textContent = hint;
        if (openWhat === 'shop' || openWhat === 'bench') renderShop();
        void map;
      };

      // ----- events from the game -----
      const onEvents = (evs: Ev[], me: number, v: View) => {
        for (const e of evs) {
          renderer.event(e, me, v);
          switch (e.k) {
            case 'sw': {
              const p = v.players.find((x) => x.id === e.p);
              const near = p && Math.hypot(p.x - meXY.x, p.y - meXY.y) < 500;
              if (e.p === me || (near && Math.random() < 0.4)) {
                const h = HEROES[e.hero];
                if (h.attack === 'melee') sfx.swing(); else if (h.special === 'turret') sfx.laser(); else sfx.shoot();
              }
              break;
            }
            case 'hit': if (e.d > 0) sfx.hit(); else sfx.block(); break;
            case 'die': sfx.die(); if (ENEMIES[e.e].boss) { sfx.boom(); account.recordStat(ID, e.e === 'heart' ? 'Glitch Hearts saved' : e.e === 'warden' ? 'Cube Wardens beaten' : e.e === 'prism' ? 'Prism Queens beaten' : 'Rust Rexes beaten'); if (e.e !== 'heart') account.recordBest(ID, 'Deepest floor', v.floor); } break;
            case 'boom': if (e.r > 30) sfx.boom(); else sfx.break(); break;
            case 'pick':
              if (e.p === me) { if (e.what === 'ticket') sfx.ticket(); else if (e.what === 'cube') sfx.cube(); else if (e.what === 'heart') sfx.heal(); else if (e.what === 'key') sfx.key(); else sfx.buy(); }
              else if (e.what === 'key') sfx.key();
              break;
            case 'hurt': if (e.p === me) sfx.hurt(); break;
            case 'down': if (e.p === me) { sfx.down(); big('Knocked out!', 1400); } else { const p = v.players.find((x) => x.id === e.p); if (p) toast(`${p.name} is knocked out! Go help them up!`, 'bad'); } break;
            case 'up': if (e.p === me) sfx.up(); break;
            case 'spc': if (e.p === me) sfx.special(); break;
            case 'heal': sfx.heal(); break;
            case 'sfx': if (e.p === undefined || e.p === me) (sfx as unknown as Record<string, (() => void) | undefined>)[e.s]?.(); break;
            case 'say': if (e.p === undefined || e.p === me) say(e.who, e.text); break;
            case 'toast': if (e.p === undefined || e.p === me) toast(e.text); break;
            case 'scene': showScene(e.id); account.recordBest(ID, 'Memory Shards', v.prog.shards); break;
            case 'open': if (e.p === me) openShop(e.what); break;
            case 'floor': if (e.n > 1) big(`Floor ${e.n}: ${floorName(e.n)}`, 2200); break;
            case 'offer': if (e.p === me) { const mine = v.players.find((x) => x.id === me); openCarts(e.ids, bagOf(mine?.bag ?? []), e.left); } break;
            case 'cart': {
              const l = LINKS.find((x) => x.id === e.link);
              if (e.p === me && openWhat === 'cart') closeModal();
              if (e.p === me && l) { sfx.win(); big(`${l.icon} LINK! ${l.name}`, 2200); toast(l.desc, 'good'); }
              break;
            }
            case 'wave': sfx.wave(); big(e.n === WAVE_COUNT ? 'The Mega Worm!' : `Wave ${e.n}`, 1800); break;
            case 'win': sfx.win(); break;
          }
        }
      };

      const cleanup = () => {
        window.removeEventListener('resize', resize);
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('keyup', onKey);
        window.removeEventListener('blur', blur);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        clearInterval(sayTimer);
        music(null);
      };
      return {
        canvas, ctx, renderer, readInput, hudUpdate, onEvents, toast, modal, cleanup, closeModal,
        setBuy: (f: typeof doBuy) => { doBuy = f; }, setHero: (f: typeof doHero) => { doHero = f; },
        get inputCounters() { return input; },
      };
    }

    // ---------- host ----------

    async function startHost() {
      const name = myName();
      const s: State = newState(loadSave());
      addPlayer(s, 0, name, myHero());
      enterZone(s, 'hub');
      const ui = playScreen(true);
      // test helpers (games.trom.dev/?adtest#arcadia-drift): window.__ad.go('blockdeep') and so on
      if (import.meta.env.DEV || location.search.includes('adtest')) (window as unknown as { __ad: unknown }).__ad = { s, go: (z: ZoneId, floor = 1) => enterZone(s, z, floor) };
      let session: HostSession | null = null;
      let alive = true;
      const inputs = new Map<number, InputQueue<Input>>();
      const zoneMsg = (): Msg => ({ t: 'zone', zone: s.zone, seed: s.seed, rev: s.zoneRev, ch: [...s.changes.entries()] });
      let sentRev = s.zoneRev;

      ui.setBuy((what, id) => { if (what === 'cart') { pickCart(s, 0, id); return; } const err = buy(s, 0, what, id); if (err) { ui.toast(err, 'bad'); sfx.nope(); } });
      ui.setHero((hero) => setHero(s, 0, hero));

      hostWorld(name, 'Arcadia Drift').then((h) => {
        if (!alive) return h.close();
        session = h;
        h.onJoin((slot) => h.send(slot, zoneMsg()));
        h.onMessage((slot, raw) => {
          const m = raw as Msg;
          if (m?.t === 'hi' && !s.players.some((p) => p.id === slot)) {
            const nm = String(m.name || 'Friend').slice(0, 14);
            const p = addPlayer(s, slot, nm, Number(m.hero) | 0);
            if (!p) h.send(slot, { t: 'full' } satisfies Msg);
            else { ui.toast(`${nm} joined the arcade!`, 'good'); h.send(slot, zoneMsg()); }
          } else if (m?.t === 'in' && Array.isArray(m.l)) {
            let q = inputs.get(slot);
            if (!q) inputs.set(slot, (q = new InputQueue<Input>(noInput(), (i) => ({ ...i, mx: 0, my: 0 }))));
            q.receive(m.l.filter(Array.isArray).map(([seq, p]) => [seq, unpack(p)] as Stamped<Input>));
          } else if (m?.t === 'buy' && m.what === 'cart') pickCart(s, slot, String(m.id));
          else if (m?.t === 'buy' && (m.what === 'prize' || m.what === 'up') && typeof m.id === 'string') {
            const err = buy(s, slot, m.what, m.id);
            if (err) s.events.push({ k: 'toast', text: err, p: slot });
          } else if (m?.t === 'hero') setHero(s, slot, Number(m.hero) | 0);
        });
        h.onLeave((slot) => {
          const p = s.players.find((x) => x.id === slot);
          if (p) ui.toast(`${p.name} left`);
          removePlayer(s, slot);
          inputs.delete(slot);
        });
      }).catch((err) => {
        console.warn('[arcadia-drift] could not open the arcade online', err);
        ui.toast('Online joining is not working right now. You can still play on your own.', 'bad');
      });

      el.querySelector<HTMLButtonElement>('[data-a="invite"]')!.onclick = async () => {
        if (!session) { ui.toast('Still getting the arcade online… try again in a moment'); return; }
        const url = `${location.origin}${location.pathname}?${JOIN_PARAM}=${encodeURIComponent(session.uid)}#${ID}`;
        ui.modal.hidden = false;
        ui.modal.innerHTML = `<div class="ad-sheet"><h2>Join my arcade!</h2><canvas class="ad-qr"></canvas>
          <p>Scan with a phone camera, or open <b>Arcadia Drift → Join online</b> and pick <b>${esc(name)}</b>. Up to ${MAX_PLAYERS} players.</p>
          <input class="ad-url" readonly value="${esc(url)}"><div class="ad-row"><button class="ad-btn" data-a="copy">Copy link</button><button class="ad-btn ghost" data-a="close">Close</button></div></div>`;
        await QRCode.toCanvas(ui.modal.querySelector<HTMLCanvasElement>('.ad-qr')!, url, { width: 240, margin: 1 });
        ui.modal.querySelector<HTMLButtonElement>('[data-a="copy"]')!.onclick = () => void navigator.clipboard?.writeText(url).then(() => ui.toast('Link copied'));
        ui.modal.querySelector<HTMLButtonElement>('[data-a="close"]')!.onclick = ui.closeModal;
      };
      el.querySelector<HTMLButtonElement>('[data-a="home"]')!.onclick = () => {
        if (s.zone !== 'hub' && !s.warp) { s.warp = { to: 'hub', t: 1.5, by: 0 }; s.events.push({ k: 'toast', text: `${name} is taking everyone home to the arcade.` }); }
      };

      let acc = 0, sendAcc = 0, last = performance.now(), raf = 0, saveAcc = 0;
      const pending: Ev[] = [];
      const tick = () => {
        const now = performance.now();
        acc += Math.min(0.25, (now - last) / 1000);
        last = now;
        const me = s.players.find((p) => p.id === 0);
        if (me) me.input = { ...ui.readInput() };
        while (acc >= STEP) {
          for (const [slot, q] of inputs) { const p = s.players.find((x) => x.id === slot); if (p) p.input = q.next(); }
          step(s, STEP);
          acc -= STEP;
          sendAcc += STEP;
          saveAcc += STEP;
          if (s.events.length) { pending.push(...s.events); s.events = []; }
        }
        if (s.zoneRev !== sentRev && session) { sentRev = s.zoneRev; session.broadcast(zoneMsg()); }
        if (sendAcc >= SEND_EVERY) {
          sendAcc = 0;
          const v = toView(s);
          if (session) {
            const packed = packView(v);
            for (const slot of session.friends()) {
              session.sendFast(slot, { t: 'snap', s: packed, you: slot, ack: inputs.get(slot)?.ack ?? 0 } satisfies Msg);
              if (pending.length) session.send(slot, { t: 'ev', ev: pending } satisfies Msg);
            }
            session.setWorld(`${zoneName(s.zone)}`.slice(0, 32));
          }
          ui.onEvents(pending.splice(0), 0, v);
        }
        if (saveAcc > 10) { saveAcc = 0; writeSave(s.prog); }
      };
      const timer = window.setInterval(tick, 1000 / 60);
      let lastFrame = performance.now();
      const frame = () => {
        const now = performance.now();
        const dt = Math.min(0.1, (now - lastFrame) / 1000);
        lastFrame = now;
        const v = toView(s);
        ui.renderer.tower = s.tower?.map ?? null;
        ui.renderer.draw(ui.ctx, v, s.map, 0, now / 1000, dt);
        ui.hudUpdate(v, 0, s.map);
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
      stop = () => {
        alive = false;
        clearInterval(timer);
        cancelAnimationFrame(raf);
        ui.cleanup();
        session?.close();
        writeSave(s.prog);
      };
      el.querySelector<HTMLButtonElement>('[data-a="leave"]')!.onclick = () => menu();
    }

    // ---------- friend ----------

    async function startGuest(info: HostInfo, quiet = false) {
      if (!quiet) el.innerHTML = `<div class="ad-menu"><h1 class="ad-solo">Arcadia Drift</h1><p class="ad-tag">Joining ${esc(info.name)}'s arcade…</p></div>`;
      let session: FriendSession;
      try {
        session = await joinWorld(info);
      } catch (err) {
        if (quiet) throw err;
        menu(err instanceof Error ? err.message : 'Could not join that arcade.');
        return;
      }
      if (dead) { session.close(); return; }
      const ui = playScreen(false);
      session.send({ t: 'hi', name: myName(), hero: myHero() } satisfies Msg);
      ui.setBuy((what, id) => session.send({ t: 'buy', what, id } satisfies Msg));
      ui.setHero((hero) => session.send({ t: 'hero', hero } satisfies Msg));
      el.querySelector<HTMLButtonElement>('[data-a="leave"]')!.onclick = () => menu();

      const snaps = new SnapBuffer<View>();
      const sender = new InputSender<Packed>();
      const predictor = new Predictor();
      let latest: View | null = null, ack = 0, fresh = false;
      let map: TileMap | null = null, mapRev = -1;
      let pendingTiles: [number, number][] = [];
      let mover: Mover | null = null;
      let tmap: TowerMap | null = null;
      let body: Body | null = null;
      let padX: number | null = null;
      let meId = session.slot, alive = true, raf = 0;
      session.onMessage((raw) => {
        const m = raw as Msg;
        if (m?.t === 'snap') {
          const v = unpackView(m.s);
          if (!v || !snaps.push(v.t, v)) return;
          latest = v;
          meId = Number(m.you) || meId;
          ack = Number(m.ack) || 0;
          fresh = true;
        } else if (m?.t === 'ev' && Array.isArray(m.ev)) {
          for (const e of m.ev) if (e?.k === 'tile') { if (map) map.t[e.i] = e.v; else pendingTiles.push([e.i, e.v]); }
          if (latest) ui.onEvents(m.ev, meId, latest);
        } else if (m?.t === 'zone') {
          map = zoneMap(m.zone, Number(m.seed) | 0, Array.isArray(m.ch) ? m.ch : []);
          tmap = m.zone === 'tower' ? towerMap(Number(m.seed) | 0) : null;
          ui.renderer.tower = tmap;
          body = null;
          padX = null;
          if (map) for (const [i, v] of pendingTiles) map.t[i] = v;
          pendingTiles = [];
          mapRev = Number(m.rev);
          mover = null;
          predictor.reset();
        } else if (m?.t === 'full') {
          menu('That arcade is full (8 players).');
        }
      });
      session.onClose(() => { if (alive) menu('The host closed their arcade.'); });

      let acc = 0, last = performance.now(), ticks = 0;
      const tick = () => {
        const now = performance.now();
        acc += Math.min(0.25, (now - last) / 1000);
        last = now;
        const v = latest;
        if (!v) { acc = 0; return; }
        const p = v.players.find((x) => x.id === meId);
        const ready = p && v.rev === mapRev;
        while (acc >= STEP) {
          acc -= STEP;
          const inp = ui.readInput();
          const seq = sender.push(pack(inp));
          if (ready && p) {
            const local = unpack(pack(inp));
            if (v.zone === 'tower' && tmap) {
              if (!body) body = newBody(p.x, p.y, local);
              const speed = 250 * (1 + 0.06 * v.prog.up.speed);
              stepBody(tmap, body, local, speed, jumpSpeed(v.prog.up.board), STEP);
              predictor.record(seq, body.x, body.y);
            } else if (v.zone === 'breaker' && v.brk) {
              if (padX === null) padX = p.x;
              const pd = (Array.isArray(v.brk.pd) ? v.brk.pd : []).find((r) => Number(r[0]) === p.id);
              if (!(pd && Number(pd[2]))) padX = stepPaddle(padX, local.mx, padWidth(v, !!(pd && Number(pd[1]))), STEP);
              predictor.record(seq, padX, PY);
            } else if (map && !p.down && (v.zone === 'hub' || v.zone === 'blockdeep')) {
              if (!mover) mover = { x: p.x, y: p.y, face: p.face, rollT: 0, rollCd: 0, rvx: 0, rvy: 0, seenRoll: local.roll, dashT: 0, dvx: 0, dvy: 0, boostT: 0 };
              mover.boostT = p.boost ? Math.max(mover.boostT, STEP * 2) : 0;
              const speed = HEROES[p.hero].speed * (1 + 0.06 * v.prog.up.speed);
              stepMove(map, v.zone, mover, local, speed, STEP);
              predictor.record(seq, mover.x, mover.y);
            } else {
              mover = null;
            }
          }
          if (++ticks % 2 === 0) session.sendFast({ t: 'in', l: sender.packet() } satisfies Msg);
        }
        if (fresh && ready && p) {
          fresh = false;
          if (v.zone === 'tower' && body) { const r = predictor.reconcile(ack, p.x, p.y, body.x, body.y); if (Math.hypot(r.x - body.x, r.y - body.y) > 100) { body.vx = 0; body.vy = 0; } body.x = r.x; body.y = r.y; }
          else if (v.zone === 'breaker' && padX !== null) { padX = predictor.reconcile(ack, p.x, PY, padX, PY).x; }
          else if (mover) { const r = predictor.reconcile(ack, p.x, p.y, mover.x, mover.y); mover.x = r.x; mover.y = r.y; }
        }
      };
      const sendTimer = window.setInterval(tick, 1000 / 60);
      let lastFrame = performance.now();
      const frame = () => {
        raf = requestAnimationFrame(frame);
        const smp = snaps.sample();
        if (!smp || !latest) return;
        const nowMs = performance.now();
        const dt = Math.min(0.1, (nowMs - lastFrame) / 1000);
        lastFrame = nowMs;
        predictor.ease(dt);
        // draw everyone between the two snapshots around "a moment ago"; your own hero where you put it
        const A = smp.a, B = smp.b, f = smp.f;
        const mix = <T extends { id: number; x: number; y: number }>(a: T[], b: T[]) => {
          const old = new Map(a.map((e) => [e.id, e]));
          return b.map((e) => { const o = old.get(e.id); return o ? { ...e, x: lerp(o.x, e.x, f), y: lerp(o.y, e.y, f) } : e; });
        };
        const v: View = {
          ...latest,
          players: mix(A.players, B.players).map((p) => {
            const now = latest!.players.find((x) => x.id === p.id) ?? p;
            const out = { ...now, x: p.x, y: p.y, face: now.id === meId ? now.face : p.face };
            if (p.id === meId && latest!.rev === mapRev) {
              if (latest!.zone === 'tower' && body) { out.x = body.x + predictor.ox; out.y = body.y + predictor.oy; out.face = body.face > 0 ? 0 : Math.PI; }
              else if (latest!.zone === 'breaker' && padX !== null) { out.x = padX + predictor.ox; out.y = PY; }
              else if (mover && !now.down && (latest!.zone === 'hub' || latest!.zone === 'blockdeep')) { out.x = mover.x + predictor.ox; out.y = mover.y + predictor.oy; if (!now.atk) out.face = mover.face; }
            }
            return out;
          }),
          enemies: mix(A.enemies, B.enemies),
          shots: mix(A.shots, B.shots),
          pickups: mix(A.pickups, B.pickups),
          allies: mix(A.allies, B.allies),
          ...mixModes(A, B, f),
        };
        const drawMap = latest.rev === mapRev ? map : null;
        if ((latest.zone === 'hub' || latest.zone === 'blockdeep') && !drawMap) return;
        if (latest.rev !== mapRev) return;
        ui.renderer.draw(ui.ctx, v, drawMap, meId, nowMs / 1000, dt);
        ui.hudUpdate(v, meId, drawMap);
      };
      raf = requestAnimationFrame(frame);
      stop = () => {
        alive = false;
        clearInterval(sendTimer);
        cancelAnimationFrame(raf);
        ui.cleanup();
        session.close();
      };
    }

    el.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-a="exit"]')) onExit();
    });

    if (joinId) void startGuest({ id: joinId, name: 'your friend', world: '', players: 1, updated: 0 });
    else {
      menu();
      if (autoJoinOn()) void autoStart();
    }

    /** Tim's setting on the game picker: join an open arcade by itself, or open one. */
    async function autoStart() {
      const status = document.createElement('p');
      status.className = 'ad-msg info';
      el.querySelector('.ad-banner')?.after(status);
      const found = new Map<string, HostInfo>();
      const r = await autoJoinOrHost({
        list: async () => (await listHosts()).map((h) => { found.set(h.id, h); return { code: h.id, name: `${h.name}'s arcade`, players: h.players }; }),
        max: MAX_PLAYERS,
        join: async (id) => { stop?.(); stop = null; await startGuest(found.get(id)!, true); },
        host: async () => { stop?.(); stop = null; await startHost(); },
        say: (t) => { status.textContent = t; },
        cancelled: () => dead || !status.isConnected,
      });
      if (r === 'failed') status.textContent = 'Couldn\'t find an arcade online. Pick an option here instead.';
    }

    return () => {
      dead = true;
      stop?.();
      clearInterval(listTimer);
      root.innerHTML = '';
    };
  },
};

export default game;
