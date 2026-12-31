// School Life (Tim's three handwritten pages): name your character, start in kindergarten in raggy, torn,
// muddy clothes, and live through school until the 9,004,000,000th year of college. This file is the screens:
// making your character, the meters, popups, classes, menus, cutscenes and the controls.
import './style.css';
import * as THREE from 'three';
import type { GameModule } from '../types';
import { Game, EXPLORE_NEED, SKINS, HAIRS, type ChoiceId, type GameEvent, type Person, type SaveData } from './game';
import { Renderer, type AtSchool, type Classmate } from './render';
import { together } from '../../net/together';
import { isMuted, setMuted, sfx } from './audio';
import {
  CAFETERIA, EXTRA_NAME, FIELD_DAY_DAY, LAST_GRADE, STORE, SUBJECT_ICON, SUBJECT_NAME, TEACHERS, VENDING, goalText, gradeName, isLateCollege,
  type Extra, type Subject,
} from './data';
import { artQ, mathQ, readQ, scienceQ, spellQ, tierFor, type Question } from './questions';
import { ROOMS, SECRET, TILE, W, H, tileX } from './world';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { recordBest, recordStat } from '../../hub/account';
import { onBoost } from '../../hub/boosts';
import { gameFinished, gameStarted } from '../../lab';

const SAVE_KEY = 'school-life-v1';
const COLORS = ['#e9643a', '#2f7df6', '#3fae6a', '#9b5ad6', '#ffd23f', '#ff6b9a', '#1fb5b5', '#555a66'];
const HAIR_STYLES = ['Short', 'Spiky', 'Messy', 'Ponytail', 'Buns', 'Long'];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clock = (m: number) => { const h = Math.floor(m / 60), mm = Math.floor(m % 60); return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

function readSave(): SaveData | null {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') as SaveData | null; return s && s.v === 1 ? s : null; } catch { return null; }
}

interface Shot { pos: [number, number, number]; to?: [number, number, number]; look: [number, number, number]; lookTo?: [number, number, number]; text: string; dur?: number; who?: string; setup?: () => void }

const mod: GameModule = {
  mount(root, { onExit }) {
    if (!hasWebGL2()) return showNo3D(root, 'School Life', onExit);
    root.classList.add('sl-root');
    root.innerHTML = '';
    let game: Game | null = null;
    let rend: Renderer | null = null;
    let raf = 0;
    let alive = true;
    const cleanups: (() => void)[] = [];
    const on = <K extends keyof WindowEventMap>(t: K, f: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => { window.addEventListener(t, f, opts); cleanups.push(() => window.removeEventListener(t, f, opts)); };

    // ================= friends on other devices =================
    // Tim: every game for 4 or more. Everyone lives their own school life in the same school.
    const tgBox = document.createElement('div');
    const friends = together<AtSchool>(tgBox, { game: 'school-life', unit: ' ⭐', onChange: () => { if (game) friends.playing(true); } });
    onBoost('cash', () => { if (!game) return false; game.me.money += 100; });
    friends.listen<{ g?: string }>('grade', (from, d) => {
      if (!game) return;
      game.me.money += 20;
      game.me.mood = Math.min(100, game.me.mood + 15);
      friends.say(`${from.name} finished ${String(d?.g ?? 'the year').slice(0, 40)}! You get $20 and a better mood.`);
    });
    let friendsOn = false;
    function withFriends() {
      const g = game, r = rend;
      if (!!g !== friendsOn) { friendsOn = !!g; friends.playing(friendsOn); }
      if (!g || !r) return;
      const m = g.me;
      r.classmates = friends.others().filter((o): o is Classmate => !!o.view);
      friends.score(m.sp);
      friends.share({ x: +m.x.toFixed(2), z: +m.z.toFixed(2), dx: +Math.sin(m.dir).toFixed(2), dz: +Math.cos(m.dir).toFixed(2), walk: +m.walk.toFixed(2), mov: m.moving, run: m.running, sit: !!m.sitting || (!!g.inClass && g.inClass !== 'pe' && !m.moving), hid: m.hiding >= 0, g: g.gender });
    }

    // ================= start screen =================
    function startScreen() {
      const save = readSave();
      let sel = { gender: 'b' as 'b' | 'g', skin: 0, hair: 0, hairStyle: 0, color: COLORS[0], mode: 'normal' as 'normal' | 'apocalypse' };
      root.innerHTML = `
        <div class="sl-start">
          <div class="sl-title"><span>🏫</span> School Life</div>
          <p class="sl-sub">Start in kindergarten. Finish in the <b>9,004,000,000th year of college</b>.</p>
          ${save ? `<div class="sl-cont"><button class="sl-btn big" data-a="cont">▶ Continue: ${esc(save.name)}, ${esc(gradeName(save.grade))}, day ${save.day + 1}${save.mode === 'apocalypse' ? ' 🧟' : ''}</button></div><div class="sl-or">or start over</div>` : ''}
          <div class="sl-make">
            <label class="sl-name">Your character's name <input maxlength="14" placeholder="Type a name" value="${esc(save?.name ?? '')}"></label>
            <div class="sl-row"><b>Kid</b>${[['b', '👦 Boy'], ['g', '👧 Girl']].map(([v, t]) => `<button class="sl-pick" data-g="${v}">${t}</button>`).join('')}</div>
            <div class="sl-row"><b>Skin</b>${SKINS.map((c, i) => `<button class="sl-dot" data-skin="${i}" style="background:${c}"></button>`).join('')}</div>
            <div class="sl-row"><b>Hair</b>${HAIRS.map((c, i) => `<button class="sl-dot" data-hair="${i}" style="background:${c}"></button>`).join('')}</div>
            <div class="sl-row"><b>Hair style</b>${HAIR_STYLES.map((t, i) => `<button class="sl-pick sm" data-hs="${i}">${t}</button>`).join('')}</div>
            <div class="sl-row"><b>Favorite color</b>${COLORS.map((c) => `<button class="sl-dot" data-col="${c}" style="background:${c}"></button>`).join('')}</div>
            <div class="sl-modes">
              <button class="sl-mode" data-mode="normal"><span>🎒</span><b>Normal</b><small>Classes, friends, bullies, field day…</small></button>
              <button class="sl-mode" data-mode="apocalypse"><span>🧟</span><b>Apocalypse</b><small>All that, and zombies attack. Bonk them with your bat!</small></button>
            </div>
            <button class="sl-btn big go" data-a="new">🔔 Start kindergarten</button>
            <p class="sl-warn" hidden></p>
          </div>
          <button class="sl-back" data-a="exit">← Games</button>
        </div>`;
      root.append(tgBox);
      const q = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
      const paint = () => {
        root.querySelectorAll<HTMLElement>('[data-g]').forEach((b) => b.classList.toggle('on', b.dataset.g === sel.gender));
        root.querySelectorAll<HTMLElement>('[data-skin]').forEach((b) => b.classList.toggle('on', +b.dataset.skin! === sel.skin));
        root.querySelectorAll<HTMLElement>('[data-hair]').forEach((b) => b.classList.toggle('on', +b.dataset.hair! === sel.hair));
        root.querySelectorAll<HTMLElement>('[data-hs]').forEach((b) => b.classList.toggle('on', +b.dataset.hs! === sel.hairStyle));
        root.querySelectorAll<HTMLElement>('[data-col]').forEach((b) => b.classList.toggle('on', b.dataset.col === sel.color));
        root.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === sel.mode));
      };
      paint();
      root.querySelector('.sl-start')!.addEventListener('click', (e) => {
        const t = (e.target as HTMLElement).closest<HTMLElement>('button');
        if (!t) return;
        const d = t.dataset;
        if (d.g) sel.gender = d.g as 'b' | 'g';
        if (d.skin) sel.skin = +d.skin;
        if (d.hair) sel.hair = +d.hair;
        if (d.hs) sel.hairStyle = +d.hs;
        if (d.col) sel.color = d.col;
        if (d.mode) sel.mode = d.mode as 'normal' | 'apocalypse';
        if (d.g === 'g' && sel.hairStyle < 3) sel.hairStyle = 3;
        paint();
        if (d.a === 'exit') onExit();
        if (d.a === 'cont' && save) begin(new Game({ name: save.name, color: save.color ?? COLORS[0], gender: save.gender, skin: save.skin, hair: save.hair, hairStyle: save.hairStyle, mode: save.mode }, save), false);
        if (d.a === 'new') {
          const name = q<HTMLInputElement>('.sl-name input').value.trim();
          if (!name) { const w = q<HTMLElement>('.sl-warn'); w.hidden = false; w.textContent = 'Type a name for your character first!'; q<HTMLInputElement>('.sl-name input').focus(); return; }
          sel = { ...sel };
          try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
          begin(new Game({ name, ...sel }), true);
        }
      });
      setTimeout(() => q<HTMLInputElement>('.sl-name input')?.focus(), 50);
    }

    // ================= the game screen =================
    let hud: HTMLElement, layer: HTMLElement, bubbles: HTMLElement, toasts: HTMLElement, modal: HTMLElement, letter: HTMLElement, vents: HTMLElement, mini: HTMLCanvasElement, hint: HTMLElement;
    let modalOpen = false;
    let cut: { shots: Shot[]; i: number; t: number; done: () => void } | null = null;
    const keys = new Set<string>();
    let joy = { x: 0, y: 0 };
    let runToggle = false;
    let saveT = 0;
    let lastHudKey = '';

    function begin(g: Game, fresh: boolean) {
      game = g;
      root.innerHTML = `
        <div class="sl-game">
          <div class="sl-view"></div>
          <div class="sl-bubbles"></div>
          <div class="sl-vents" hidden></div>
          <div class="sl-hud"></div>
          <canvas class="sl-mini" width="192" height="144"></canvas>
          <div class="sl-hint"></div>
          <div class="sl-toasts"></div>
          <div class="sl-touch">
            <div class="sl-joy"><div class="sl-knob"></div></div>
            <div class="sl-tbtns">
              <button data-k="e">E<small>use</small></button><button data-k="f">${g.mode === 'apocalypse' ? '🏏' : '👊'}<small>${g.mode === 'apocalypse' ? 'bat' : 'punch'}</small></button>
              <button data-k="q">🚪<small>hide</small></button><button data-k="run">🏃<small>run</small></button>
              <button data-k=" ">⚡<small>throw/race</small></button><button data-k="h">🩹<small>heal</small></button>
            </div>
            <div class="sl-tsmall"><button data-k="m">📊</button><button data-k="v">👁️</button></div>
          </div>
          <div class="sl-letter" hidden><div class="sl-bar top"></div><div class="sl-cap"></div><div class="sl-bar bot"></div><button class="sl-skip">Skip ▶▶</button></div>
          <div class="sl-modal" hidden></div>
        </div>`;
      root.append(tgBox);
      layer = root.querySelector('.sl-game')!;
      hud = root.querySelector('.sl-hud')!;
      bubbles = root.querySelector('.sl-bubbles')!;
      toasts = root.querySelector('.sl-toasts')!;
      modal = root.querySelector('.sl-modal')!;
      letter = root.querySelector('.sl-letter')!;
      vents = root.querySelector('.sl-vents')!;
      mini = root.querySelector('.sl-mini')!;
      hint = root.querySelector('.sl-hint')!;
      rend = new Renderer(root.querySelector('.sl-view')!, g);
      if (import.meta.env.DEV) (window as unknown as { __sl: unknown }).__sl = { game: g, rend, ui: { classPrompt, fieldDayPrompt, talkMenu, meters, shop, onEvent } };
      rend.camYaw = Math.PI;
      const resize = () => { const r = layer.getBoundingClientRect(); rend?.resize(r.width, r.height); };
      resize();
      const ro = new ResizeObserver(resize); ro.observe(layer); cleanups.push(() => ro.disconnect());
      setupInput();
      drawMiniBase();
      gameStarted();
      let last = performance.now();
      const loop = (t: number) => {
        if (!alive) return;
        raf = requestAnimationFrame(loop);
        const dt = Math.min(0.05, (t - last) / 1000); last = t;
        frame(dt);
      };
      raf = requestAnimationFrame(loop);
      if (fresh) {
        cutscene(g.mode === 'apocalypse' ? [...introShots(), ...apocShots()] : introShots(), () => yearStart());
      } else {
        toast(`Welcome back, ${g.name}! ${gradeName(g.grade)}, day ${g.day + 1}.`, '👋');
      }
    }

    // ================= each frame =================
    function frame(dt: number) {
      const g = game!, r = rend!;
      // cutscene camera
      if (cut) {
        const s = cut.shots[cut.i];
        cut.t += dt;
        const k = Math.min(1, cut.t / (s.dur ?? 4));
        const e = k * k * (3 - 2 * k);
        const lerp3 = (a: [number, number, number], b: [number, number, number] | undefined) => new THREE.Vector3(...a).lerp(new THREE.Vector3(...(b ?? a)), e);
        r.shot = { pos: lerp3(s.pos, s.to), look: lerp3(s.look, s.lookTo) };
        if (cut.t > (s.dur ?? 4) + 0.6) nextShot();
      } else r.shot = null;
      // input → movement relative to the camera
      let f = 0, s = 0;
      // Tim: Shift + arrow keys turn the camera (arrows alone still walk)
      const turn = keys.has('shift');
      if (keys.has('w') || (!turn && keys.has('arrowup'))) f += 1;
      if (keys.has('s') || (!turn && keys.has('arrowdown'))) f -= 1;
      if (keys.has('a') || (!turn && keys.has('arrowleft'))) s -= 1;
      if (keys.has('d') || (!turn && keys.has('arrowright'))) s += 1;
      if (turn && !cut) {
        if (keys.has('arrowleft')) r.camYaw += dt * 2.4;
        if (keys.has('arrowright')) r.camYaw -= dt * 2.4;
        if (keys.has('arrowup')) r.camPitch = Math.max(-0.6, r.camPitch - dt * 1.2);
        if (keys.has('arrowdown')) r.camPitch = Math.min(1.1, r.camPitch + dt * 1.2);
      }
      f += -joy.y; s += joy.x;
      const yaw = r.camYaw;
      const mx = Math.sin(yaw) * f + -Math.cos(yaw) * s;
      const mz = Math.cos(yaw) * f + Math.sin(yaw) * s;
      const busy = modalOpen || !!cut;
      if (!busy) {
        const before = g.paused;
        const arrowsOnly = turn && !['w', 'a', 's', 'd'].some((k) => keys.has(k));
        g.update(dt, { mx, mz, run: (keys.has('shift') && !arrowsOnly) || runToggle });
        if (!before && Math.hypot(mx, mz) > 0.05 && g.me.hiding < 0 && g.sub !== 'race') {
          if (r.view === 1) g.me.dir = yaw; else g.me.dir += angD(g.me.dir, Math.atan2(mx, mz)) * Math.min(1, dt * 14);
        }
        if (r.view === 1 && g.sub === 'none') g.me.dir = yaw;
      } else g.update(dt, { mx: 0, mz: 0, run: false });
      handleEvents();
      withFriends();
      r.render(dt);
      drawHud();
      drawBubbles();
      drawMini();
      vents.hidden = g.me.hiding < 0 || !!cut;
      hint.textContent = busy ? '' : g.hint();
      saveT += dt;
      if (saveT > 30 && !busy) { saveT = 0; save(); }
    }
    const angD = (a: number, b: number) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

    function save() {
      if (!game) return;
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(game.save())); } catch { /* full */ }
    }

    // ================= HUD =================
    function bar(label: string, icon: string, v: number, col: string, warn = false) {
      return `<div class="sl-meter${warn ? ' warn' : ''}"><span>${icon} ${label}</span><i><b style="width:${Math.max(0, Math.min(100, v))}%;background:${col}"></b></i><em>${Math.floor(v)}</em></div>`;
    }
    function drawHud() {
      const g = game!, m = g.me;
      const key = [Math.floor(g.minutes), Math.floor(m.sp), Math.floor(m.pop), Math.floor(m.hunger), Math.floor(m.mood), Math.floor(m.hp), m.money, m.aid, m.snacks, g.grade, g.day, g.goalDone(), g.goalProgress(), g.search?.chasing, g.zombies.length, g.stats.zombies].join('|');
      if (key === lastHudKey) return;
      lastHudKey = key;
      // Tim's page: "primary" meters that are always seen: S.P., popularity, hunger, mood
      hud.innerHTML = `
        <div class="sl-card">
          <div class="sl-who"><b>${esc(g.name)}</b> · ${esc(gradeName(g.grade))} · Day ${Math.min(3, g.day + 1)}/3</div>
          <div class="sl-time">🕒 ${clock(g.minutes)} <span>${esc(g.periodLabel())}</span></div>
          ${bar('S.P.', '🧠', m.sp, '#6a8cff')}
          ${bar('Popularity', '⭐', m.pop, '#ffb020')}
          ${bar('Hunger', '🍔', m.hunger, '#3fae6a', m.hunger < 20)}
          ${bar('Mood', m.mood >= 60 ? '😄' : m.mood >= 30 ? '😐' : '😠', m.mood, '#ff6b9a', m.mood < 30)}
          ${bar('Health', '❤️', m.hp, '#e33b3b', m.hp < 30)}
          <div class="sl-inv">💵 $${m.money.toLocaleString('en-US')} · 🩹 ${m.aid} · 🍬 ${m.snacks}${m.pickaxe ? ' · ⛏️' : ''}${m.ring ? ' · 💍' : ''}${g.mode === 'apocalypse' ? ` · 🧟 ${g.stats.zombies}` : ''}</div>
        </div>
        <div class="sl-goal">${g.goalDone() ? '⭐' : '🎯'} <b>Goal:</b> ${esc(goalText(g.grade, g.partnerWord()))} <span>${esc(g.goalProgress())}</span></div>
        ${g.search ? `<div class="sl-alert ${g.search.chasing ? 'chase' : ''}">${g.search.chasing ? '🚨 RUN! A teacher is chasing you!' : `🔦 ${esc(g.person(g.search.who)!.name)} is looking for you`}</div>` : ''}`;
    }
    function toast(text: string, icon = '💬') {
      const el = document.createElement('div');
      el.className = 'sl-toast';
      el.innerHTML = `<span>${icon}</span>${esc(text)}`;
      toasts.appendChild(el);
      while (toasts.children.length > 4) toasts.firstElementChild!.remove();
      setTimeout(() => el.classList.add('out'), 3600);
      setTimeout(() => el.remove(), 4200);
    }
    const bubbleEls = new Map<string, HTMLElement>();
    function drawBubbles() {
      const g = game!, r = rend!;
      const rect = layer.getBoundingClientRect();
      const seen = new Set<string>();
      if (!cut || true) for (const p of [...g.people, ...g.zombies]) {
        const d = Math.hypot(p.x - g.me.x, p.z - g.me.z);
        const talking = p.bubbleT > 0;
        const tag = d < 5.5 && p.kind !== 'zombie' && !cut;
        if ((!talking && !tag) || d > 26) continue;
        const sp = r.project(p.x, r.headY(p) + 0.2, p.z, rect.width, rect.height);
        if (!sp) continue;
        seen.add(p.id);
        let el = bubbleEls.get(p.id);
        if (!el) { el = document.createElement('div'); el.className = 'sl-bub'; bubbles.appendChild(el); bubbleEls.set(p.id, el); }
        const rel = p.kind === 'student' || p.kind === 'bully' ? (p.id === g.spouse ? '💍' : p.id === g.partner ? '💗' : p.isFriend ? '🤝' : p.friend < -20 ? '😠' : '') : p.kind === 'teacher' ? '🍎' : '';
        const html = (talking ? `<div class="say">${esc(p.bubble)}</div>` : '') + (tag ? `<div class="tag">${rel} ${esc(p.name)}</div>` : '');
        if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
        el.style.transform = `translate(${sp.x}px, ${sp.y}px) translate(-50%, -100%)`;
      }
      if (!cut) for (const f of r.classmates) {
        const v = f.view, id = `friend${f.id}`;
        if (v.hid || Math.hypot(v.x - g.me.x, v.z - g.me.z) > 26) continue;
        const sp = r.project(v.x, r.headY({ kind: 'student' }) + 0.2, v.z, rect.width, rect.height);
        if (!sp) continue;
        seen.add(id);
        let el = bubbleEls.get(id);
        if (!el) { el = document.createElement('div'); el.className = 'sl-bub'; bubbles.appendChild(el); bubbleEls.set(id, el); }
        const html = `<div class="tag" style="color:${f.color}">👥 ${esc(f.name)}</div>`;
        if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
        el.style.transform = `translate(${sp.x}px, ${sp.y}px) translate(-50%, -100%)`;
      }
      for (const [id, el] of bubbleEls) if (!seen.has(id)) { el.remove(); bubbleEls.delete(id); }
    }

    // ================= minimap =================
    let miniBase: HTMLCanvasElement | null = null;
    const MS = 192 / (W * TILE);
    function drawMiniBase() {
      const g = game!;
      miniBase = document.createElement('canvas');
      miniBase.width = 192; miniBase.height = 144;
      const c = miniBase.getContext('2d')!;
      c.fillStyle = 'rgba(30,24,40,.85)'; c.fillRect(0, 0, 192, 144);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (g.school.isWall(x, y)) continue;
        const id = g.school.roomAt[y * W + x];
        const r = id === 'secret' ? SECRET : ROOMS.find((q) => q.id === id);
        c.fillStyle = id === 'hall' ? '#e8dcc0' : r ? r.wall : '#ccc';
        c.fillRect(x * 3, y * 3, 3, 3);
      }
      c.font = 'bold 7px system-ui'; c.textAlign = 'center'; c.fillStyle = 'rgba(0,0,0,.65)';
      for (const r of ROOMS) if (!r.hall) c.fillText(r.name.replace("Principal's ", '').replace("Teachers' ", '').replace('School ', '').replace('Front ', ''), (r.x0 + r.x1 + 1) * 1.5, (r.y0 + r.y1 + 1) * 1.5 + 3);
    }
    function drawMini() {
      const g = game!;
      const c = mini.getContext('2d')!;
      if (g.school.dug && !miniDug) { miniDug = true; drawMiniBase(); }
      c.drawImage(miniBase!, 0, 0);
      const dot = (x: number, z: number, col: string, r = 2.5) => { c.fillStyle = col; c.beginPath(); c.arc(x * MS, z * MS, r, 0, 7); c.fill(); };
      for (const p of g.people) if (p.isFriend || p.id === g.partner) dot(p.x, p.z, '#3f7fd6', 2);
      for (const z of g.zombies) dot(z.x, z.z, '#3fae3a', 2);
      if (g.search) {
        const t = g.person(g.search.who)!;
        c.fillStyle = g.search.chasing ? 'rgba(255,60,40,.45)' : 'rgba(255,220,60,.5)';
        c.beginPath(); c.moveTo(t.x * MS, t.z * MS);
        c.arc(t.x * MS, t.z * MS, 13 * MS, Math.PI / 2 - t.dir - 0.62, Math.PI / 2 - t.dir + 0.62);
        c.fill();
        dot(t.x, t.z, '#e33b3b', 3);
      }
      for (const p of g.people) if (p.kind === 'bully' && p.state === 'bully') dot(p.x, p.z, '#8a2b2b', 2.5);
      const m = g.me;
      c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 1;
      c.save(); c.translate(m.x * MS, m.z * MS); c.rotate(-m.dir + Math.PI);
      c.beginPath(); c.moveTo(0, -5); c.lineTo(3.5, 3.5); c.lineTo(-3.5, 3.5); c.closePath(); c.fill(); c.stroke(); c.restore();
    }
    let miniDug = false;

    // ================= events from the game =================
    function handleEvents() {
      const g = game!;
      while (g.events.length) {
        const e = g.events.shift()!;
        onEvent(e);
      }
    }
    function onEvent(e: GameEvent) {
      const g = game!;
      switch (e.t) {
        case 'toast': toast(e.text, e.icon); break;
        case 'sfx': sfx(e.name); break;
        case 'classPrompt': classPrompt(e.subject); break;
        case 'fieldDayPrompt': fieldDayPrompt(); break;
        case 'caught': caughtPopup(e.who, e.canRun); break;
        case 'choice': choicePopup(e.id, e.who, e.text, e.opts); break;
        case 'shop': shop(e.kind); break;
        case 'extraPrompt': extraPrompt(e.extra, e.who); break;
        case 'goal': sfx('cheer'); toast(`GOAL COMPLETE: ${goalText(g.grade, g.partnerWord())}! +$20, +popularity`, '🎯'); break;
        case 'faint': cutscene([{ pos: [g.me.x + 2, 2.5, g.me.z + 2], look: [g.me.x, 0.3, g.me.z], text: '😵 You fainted!', dur: 2.5 }], () => { g.wakeAtNurse(); g.paused = false; }); break;
        case 'dodgeEnd': dodgeEnd(e.won, e.outs); break;
        case 'raceEnd': raceEnd(e.place); break;
        case 'cutscene': {
          if (e.id === 'detention') cutscene(detentionShots(), () => g.afterDetention());
          else if (e.id === 'dayEnd') dayEnd();
          else if (e.id === 'partner') cutscene(partnerShots(e.who!), () => { g.paused = false; g.placeForTime(false); });
          else if (e.id === 'wedding') cutscene(weddingShots(e.who!), () => { g.paused = false; g.placeForTime(true); sfx('cheer'); });
          else if (e.id === 'room') { rend!.buildWalls(); cutscene(roomShots(), () => { g.paused = false; }); }
          break;
        }
      }
    }

    // ================= modal helper =================
    function openModal(html: string, cls = '') {
      modal.className = `sl-modal ${cls}`;
      modal.innerHTML = `<div class="sl-box">${html}</div>`;
      modal.hidden = false;
      modalOpen = true;
      keys.clear();
      return modal.querySelector<HTMLElement>('.sl-box')!;
    }
    function closeModal() { modal.hidden = true; modal.innerHTML = ''; modalOpen = false; }
    /** A popup with buttons. Number keys pick too. */
    function ask(title: string, body: string, opts: { label: string; sub?: string; cls?: string }[], then: (i: number) => void, cls = '') {
      const box = openModal(`<h2>${title}</h2><div class="sl-body">${body}</div><div class="sl-opts">${opts.map((o, i) => `<button class="sl-btn ${o.cls ?? ''}" data-i="${i}"><b>${o.label}</b>${o.sub ? `<small>${o.sub}</small>` : ''}<kbd>${i + 1}</kbd></button>`).join('')}</div>`, cls);
      const go = (i: number) => { box.onclick = null; askKey = null; closeModal(); then(i); };
      box.onclick = (ev) => { const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-i]'); if (b) go(+b.dataset.i!); };
      askKey = (k: string) => { const n = +k - 1; if (n >= 0 && n < opts.length) go(n); };
    }
    let askKey: ((k: string) => void) | null = null;

    // ================= class (Tim's page: a popup when it starts, attend or skip) =================
    function classPrompt(s: Subject) {
      const g = game!;
      const t = TEACHERS.find((q) => q.subject === s)!;
      const k = g.grade === 0 && !g.rulesSeen && s === 'reading';
      ask(`🔔 ${SUBJECT_ICON[s]} ${SUBJECT_NAME[s]} class is starting!`,
        `${esc(t.name)}'s class${s === 'pe' ? ' in the gym: <b>dodgeball</b> today!' : ''}${k ? '<br><b>Today the teacher shows the class rules.</b>' : ''}<br><small>Going to class gives S.P. Skipping makes the teacher come looking for you.</small>`,
        [{ label: '✅ Attend', sub: 'Go to class', cls: 'good' }, { label: '🏃 Skip', sub: 'A teacher will look for you…', cls: 'bad' }],
        (i) => {
          if (i === 1) { g.paused = false; g.skip(s); return; }
          g.attend(s);
          if (s === 'pe') { g.paused = false; return; }
          if (k) cutscene(rulesShots(), () => { g.rulesSeen = true; g.checkGoal(); runClass(s); });
          else runClass(s);
        });
    }
    /** Questions from the last few classes. */
    const asked: string[] = [];
    const qKey = (q: Question) => `${q.prompt}|${q.big ?? ''}|${q.right}`;
    function runClass(s: Subject | Extra, extraWho?: string) {
      const g = game!;
      const isExtra = s === 'art' || s === 'music' || s === 'science';
      if (s === 'music') { simon(extraWho!); return; }
      const tier = tierFor(g.grade, g.me.sp);
      const make = (): Question => s === 'math' ? mathQ(tier) : s === 'spelling' ? spellQ(tier) : s === 'reading' ? readQ(tier) : s === 'art' ? artQ() : scienceQ();
      // not one you had lately, if there's another
      const gen = (): Question => {
        let q = make();
        for (let i = 0; i < 30 && asked.includes(qKey(q)); i++) q = make();
        asked.push(qKey(q));
        if (asked.length > 40) asked.shift();
        return q;
      };
      const total = isExtra ? 3 : 5;
      let n = 0, right = 0;
      // Tim's page: low mood = think faster and worse, and answers become "I hate class"
      const mood = g.me.mood;
      const time = mood < 30 ? 5 : 10;
      const title = isExtra ? `⭐ Extra ${EXTRA_NAME[s as Extra]} class` : `${SUBJECT_ICON[s as Subject]} ${SUBJECT_NAME[s as Subject]} class`;
      const next = () => {
        if (n >= total) {
          const msg = `${right}/${total} right${isExtra ? '' : ` · S.P. ${Math.floor(g.me.sp)} → ${Math.floor(Math.min(100, g.me.sp + 1 + right * 1.6 - (total - right) * 0.4))}`}`;
          ask(`${title} is over`, `<div class="sl-score">${right >= total - 1 ? '🌟' : right >= total / 2 ? '👍' : '😬'} ${msg}</div>`, [{ label: 'OK' }], () => {
            if (isExtra) g.finishExtra(s as Extra, right, total); else g.finishClass(s as Subject, right, total, false);
            g.paused = false;
          });
          return;
        }
        const q = gen();
        let opts = q.options.map((o) => ({ text: o, hate: false }));
        if (mood < 15) opts = opts.map(() => ({ text: 'I hate class 😠', hate: true }));
        else if (mood < 30) opts = opts.map((o, i) => (o.text !== q.right && i % 2 === 0 ? { text: 'I hate class 😠', hate: true } : o));
        const box = openModal(`
          <h2>${title} <span class="sl-qn">${n + 1}/${total}</span></h2>
          <div class="sl-timer"><b></b></div>
          ${q.big ? `<div class="sl-big ${q.big.length > 30 ? 'long' : ''}">${esc(q.big)}</div>` : ''}
          <div class="sl-prompt">${esc(q.prompt)}</div>
          ${mood < 30 ? '<div class="sl-moodwarn">😠 Your mood is low: you think faster and worse…</div>' : ''}
          <div class="sl-opts grid">${opts.map((o, i) => `<button class="sl-btn ans ${o.hate ? 'hate' : ''}" data-i="${i}"><b>${esc(o.text)}</b><kbd>${i + 1}</kbd></button>`).join('')}</div>`, 'class');
        const bar = box.querySelector<HTMLElement>('.sl-timer b')!;
        const t0 = performance.now();
        let done = false;
        const tick = () => {
          if (done || !alive) return;
          const k = 1 - (performance.now() - t0) / 1000 / time;
          bar.style.width = `${Math.max(0, k) * 100}%`;
          if (k <= 0) answer(-1); else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        const answer = (i: number) => {
          if (done) return;
          done = true; askKey = null;
          const o = opts[i];
          if (o?.hate) { closeModal(); if (isExtra) { g.paused = false; toast('"I hate class!" The teacher sent you out.', '😠'); g.detention(); } else g.finishClass(s as Subject, right, total, true); return; }
          const ok = o && o.text === q.right;
          if (ok) right++;
          sfx(ok ? 'right' : 'wrong');
          box.querySelectorAll<HTMLElement>('.ans').forEach((b, k) => { if (opts[k].text === q.right) b.classList.add('right'); else if (k === i) b.classList.add('wrong'); });
          n++;
          setTimeout(() => { if (alive) next(); }, ok ? 450 : 1000);
        };
        box.onclick = (ev) => { const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-i]'); if (b) answer(+b.dataset.i!); };
        askKey = (k: string) => { const i = +k - 1; if (i >= 0 && i < opts.length) answer(i); };
      };
      next();
    }
    /** Music extra class: repeat the notes. */
    function simon(_who: string) {
      const g = game!;
      let round = 0, right = 0;
      const pads = ['#e33b3b', '#2f7df6', '#3fae6a', '#ffd23f'];
      const play = () => {
        if (round >= 3) {
          ask('⭐ Extra Music class is over', `<div class="sl-score">🎵 ${right}/3 songs right</div>`, [{ label: 'OK' }], () => { g.finishExtra('music', right, 3); g.paused = false; });
          return;
        }
        const seq = Array.from({ length: 3 + round }, () => Math.floor(Math.random() * 4));
        const box = openModal(`<h2>🎵 Extra Music class <span class="sl-qn">${round + 1}/3</span></h2><div class="sl-prompt">Watch the notes, then play them back!</div>
          <div class="sl-pads">${pads.map((c, i) => `<button class="sl-pad" data-i="${i}" style="background:${c}"><kbd>${i + 1}</kbd></button>`).join('')}</div>`, 'class');
        const padEls = [...box.querySelectorAll<HTMLElement>('.sl-pad')];
        let input: number[] = [], listening = false;
        seq.forEach((p, i) => setTimeout(() => { if (!alive) return; padEls[p].classList.add('lit'); sfx('pad' + p); setTimeout(() => padEls[p].classList.remove('lit'), 380); if (i === seq.length - 1) setTimeout(() => (listening = true), 420); }, 600 + i * 560));
        const press = (i: number) => {
          if (!listening) return;
          padEls[i].classList.add('lit'); sfx('pad' + i); setTimeout(() => padEls[i].classList.remove('lit'), 200);
          input.push(i);
          if (seq[input.length - 1] !== i) { listening = false; sfx('wrong'); round++; setTimeout(play, 700); }
          else if (input.length === seq.length) { listening = false; right++; sfx('right'); round++; setTimeout(play, 700); }
        };
        box.onclick = (ev) => { const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-i]'); if (b) press(+b.dataset.i!); };
        askKey = (k: string) => { const i = +k - 1; if (i >= 0 && i < 4) press(i); };
      };
      play();
    }
    function extraPrompt(extra: Extra, who: string) {
      const g = game!;
      const t = g.person(who)!;
      ask(`⭐ Extra ${EXTRA_NAME[extra]} class with ${esc(t.name)}`, 'Extra classes give more S.P. and teachers like you more, but too many classes make your mood go down.',
        [{ label: 'Yes', sub: 'Take the class (30 min)', cls: 'good' }, { label: 'No', sub: 'Maybe later' }],
        (i) => { if (i === 0) runClass(extra, who); else g.paused = false; });
    }

    // ================= dodgeball, field day =================
    function dodgeEnd(won: boolean, outs: number) {
      const g = game!;
      sfx(won ? 'cheer' : 'wrong');
      ask(won ? '🏐 Your team WON dodgeball!' : '🏐 Your team lost dodgeball', `You got <b>${outs}</b> kid${outs === 1 ? '' : 's'} out.<br>P.E. makes you stronger and faster (but tired).`, [{ label: 'OK' }], () => {
        if (won) g.addPop(3);
        g.finishClass('pe', outs + (won ? 2 : 0), outs + 2, false);
        g.paused = false;
      });
    }
    let fieldWins = 0;
    function fieldDayPrompt() {
      const g = game!;
      ask('🏆 It\'s FIELD DAY!', 'Three events: <b>the race</b> (speed), <b>tug-of-war</b> (strength) and <b>the big throw</b> (strength).<br>Win 2 of 3 to be champion and get <b>$500</b>!',
        [{ label: 'Let\'s go!', cls: 'good' }, { label: 'Skip it', sub: 'No prize' }],
        (i) => {
          if (i === 1) { g.paused = false; g.skipFieldDay(); g.minutes = 899; return; }
          fieldWins = 0;
          g.startRace();
          rend!.camYaw = Math.PI / 2; rend!.camPitch = 0.3;
          cutscene([
            { pos: [tileX(55), 3.8, tileX(17)], to: [tileX(52), 3, tileX(12)], look: [tileX(55), 0.5, tileX(5)], text: '🏆 Field Day at Pinecrest! The whole school is in the gym.', dur: 3.5 },
            { pos: [g.raceStart - 3, 1.6, tileX(8) + 5], look: [g.raceStart + 6, 0.8, tileX(8) + 3], text: `Event 1: THE RACE. Tap Space (or the ⚡ button) as fast as you can! Your speed is ${Math.floor(g.me.spd)}.`, dur: 3.5 },
          ], () => { g.paused = false; });
        });
    }
    function raceEnd(place: number) {
      const g = game!;
      if (place === 1) fieldWins++;
      sfx(place === 1 ? 'cheer' : 'wrong');
      ask(place === 1 ? '🥇 You won the race!' : `🏃 You came in #${place}`, place === 1 ? 'So fast!' : 'Train on the treadmill to get faster.', [{ label: 'Next: tug-of-war' }], () => tug());
    }
    function tug() {
      const g = game!;
      const rival = pick(g.people.filter((p) => p.kind === 'bully'));
      const box = openModal(`<h2>🪢 Tug-of-war vs ${esc(rival.name)}</h2><div class="sl-prompt">Mash <b>Space</b> (or tap PULL) to pull! Your strength: <b>${Math.floor(g.me.str)}</b> · ${esc(rival.name)}: <b>${Math.floor(rival.str)}</b></div>
        <div class="sl-tug"><div class="mid"></div><div class="rope"><span class="flag">🚩</span></div><div class="you">🧒 You</div><div class="them">${esc(rival.name)} 😠</div></div>
        <button class="sl-btn good big" data-a="pull">💪 PULL!</button>`, 'class');
      let p = 0, t0 = performance.now(), last = t0, done = false, started = false;
      const flag = box.querySelector<HTMLElement>('.flag')!;
      const pull = () => { started = true; p -= 0.03 + g.me.str * 0.0007; sfx('tick'); };
      box.querySelector<HTMLElement>('[data-a="pull"]')!.onclick = pull;
      spaceHook = pull;
      const step = (t: number) => {
        if (done || !alive) return;
        const dt = (t - last) / 1000; last = t;
        if (started || t - t0 > 1200) p += (0.16 + rival.str * 0.004) * dt;
        flag.style.left = `${50 + p * 45}%`;
        if (p <= -1 || p >= 1) {
          done = true; spaceHook = null;
          const won = p <= -1;
          if (won) fieldWins++;
          sfx(won ? 'cheer' : 'wrong');
          closeModal();
          ask(won ? '🪢 You won tug-of-war!' : `🪢 ${esc(rival.name)} pulled you over`, won ? 'Super strong!' : 'Lift weights in the gym to get stronger.', [{ label: 'Next: the big throw' }], () => bigThrow());
          return;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    function bigThrow() {
      const g = game!;
      const rivals = g.people.filter((p) => p.kind === 'student' || p.kind === 'bully').sort(() => Math.random() - 0.5).slice(0, 3)
        .map((p) => ({ name: p.name, d: Math.round(10 + p.str * 0.35 + rnd(0, 10) + Math.min(10, g.grade)) }));
      const box = openModal(`<h2>🥏 The big throw</h2><div class="sl-prompt">Press <b>Space</b> (or THROW) when the arrow is in the green!</div>
        <div class="sl-power"><div class="zone"></div><div class="arrow"></div></div>
        <button class="sl-btn good big" data-a="throw">🥏 THROW!</button><div class="sl-throws"></div>`, 'class');
      const arrow = box.querySelector<HTMLElement>('.arrow')!;
      let k = 0, done = false;
      const t0 = performance.now();
      const step = (t: number) => { if (done || !alive) return; k = (Math.sin((t - t0) / 260) + 1) / 2; arrow.style.left = `${k * 100}%`; requestAnimationFrame(step); };
      requestAnimationFrame(step);
      const thr = () => {
        if (done) return;
        done = true; spaceHook = null;
        const acc = 1 - Math.min(1, Math.abs(k - 0.82) / 0.5);
        const d = Math.round((12 + g.me.str * 0.45) * (0.45 + 0.55 * acc) + Math.min(10, g.grade));
        const best = Math.max(...rivals.map((r) => r.d));
        const won = d > best;
        if (won) fieldWins++;
        sfx(won ? 'cheer' : 'throw');
        box.querySelector<HTMLElement>('.sl-throws')!.innerHTML = [{ name: 'You', d }, ...rivals].sort((a, b) => b.d - a.d).map((r, i) => `<div class="${r.name === 'You' ? 'me' : ''}">${i + 1}. ${esc(r.name)}: <b>${r.d} m</b></div>`).join('');
        setTimeout(() => { if (!alive) return; closeModal(); fieldResults(); }, 1800);
      };
      box.querySelector<HTMLElement>('[data-a="throw"]')!.onclick = thr;
      spaceHook = thr;
    }
    function fieldResults() {
      const g = game!;
      const champ = fieldWins >= 2;
      if (champ) { recordStat('school-life', 'Field Days won'); }
      sfx(champ ? 'cheer' : 'wrong');
      ask(champ ? '🏆 FIELD DAY CHAMPION!' : '🏆 Field Day is over', `You won <b>${fieldWins}</b> of 3 events.${champ ? '<br><b>+$500!</b> Everyone cheers for you.' : '<br>Win 2 of 3 next year for the $500 prize.'}`, [{ label: 'OK' }], () => {
        g.finishFieldDay(fieldWins);
        g.paused = false;
      });
    }
    let spaceHook: (() => void) | null = null;

    // ================= caught! (Tim's page: make an excuse) =================
    function caughtPopup(who: string, canRun: boolean) {
      const g = game!;
      const t = g.person(who)!;
      const overused = g.dentist >= 2;
      const opts = [
        { label: '"Sorry"', sub: '−12 health · 35% detention', cls: '' },
        { label: '"I had a dentist appointment"', sub: overused ? 'You said that a LOT…' : 'A great excuse… if you don\'t use it too much', cls: '' },
      ];
      if (canRun) opts.push({ label: '🏃 Run!', sub: 'Get away from them', cls: 'bad' });
      sfx('whistle');
      ask(`🚨 ${esc(t.name)} caught you!`, `"${esc(g.name)}! Why aren't you in class?"<br>Make an excuse:`, opts, (i) => g.excuse(i === 0 ? 'sorry' : i === 1 ? 'dentist' : 'run'), 'caught');
    }

    // ================= choices (yes / no / skip) =================
    function choicePopup(id: ChoiceId, who: string, text: string, opts: { label: string; hint: string }[]) {
      const g = game!;
      const p = g.person(who)!;
      // a quick two-shot of you and them
      const mx = (p.x + g.me.x) / 2, mz = (p.z + g.me.z) / 2;
      const a = Math.atan2(p.x - g.me.x, p.z - g.me.z) + Math.PI / 2;
      rend!.shot = null;
      const camPos: [number, number, number] = [mx + Math.sin(a) * 3.2, 1.7, mz + Math.cos(a) * 3.2];
      cutscene([{ pos: camPos, look: [mx, 1.0 * g.scale, mz], text: `${p.name}: "${text}"`, dur: 1.2 }], () => {
        ask(`${p.kind === 'bully' ? '😈' : '💬'} ${esc(p.name)}`, esc(text), opts.map((o, i) => ({ label: o.label, sub: o.hint, cls: i === 0 ? 'good' : i === 1 ? 'bad' : '' })), (i) => {
          g.resolveChoice(id, who, i);
        }, 'choice');
      }, true);
    }

    // ================= talking =================
    function talkMenu(p: Person) {
      const g = game!;
      g.paused = true;
      const render = (line = '') => {
        const kid = p.kind === 'student' || p.kind === 'bully';
        const opts: [string, string, string][] = [];
        if (p.kind === 'teacher') {
          opts.push(['teacher', '💬 Talk', 'Teachers like you more']);
          if (p.extra) opts.push(['extra', `⭐ Extra ${EXTRA_NAME[p.extra]} class`, 'More S.P.']);
        } else if (p.kind === 'staff') {
          if (p.id === 'dumpling') { closeModal(); shop('cafeteria'); return; }
          if (p.id === 'clerk') { closeModal(); shop('store'); return; }
          if (p.id === 'nurse') opts.push(['nurse', '🩹 Ask for help', 'Heal 20 health']);
        } else {
          opts.push(['chat', '💬 Talk', ''], ['joke', '😂 Tell a joke', ''], ['compliment', '🌟 Compliment', '']);
          if (g.me.snacks > 0) opts.push(['snack', `🍬 Share a snack (${g.me.snacks})`, '']);
          if (kid && !p.isFriend) opts.push(['friends', '🤝 Be my friend?', 'Needs 50+ friendship']);
          if (g.crushable(p) && g.partner !== p.id && !g.spouse) opts.push(['askout', `💗 Ask to be your ${g.partnerWord()}`, 'Needs 60+ love']);
          if (isLateCollege(g.grade) && g.partner === p.id && !g.spouse) opts.push(['propose', g.me.ring ? '💍 Propose!' : '💍 Propose (buy a ring first)', 'Needs a ring and 70+ love']);
          if (g.school.dug && p.state !== 'room') opts.push(['invite', '🏠 Come to my tiny room', '']);
          opts.push(['mean', '😈 Be mean', '']);
        }
        const fbar = kid ? `<div class="sl-rel">${bar('Friendship', p.friend >= 0 ? '🤝' : '😠', Math.abs(p.friend), p.friend >= 0 ? '#3fae6a' : '#8a2b2b')}${g.crushable(p) ? bar('Love', '💗', p.love, '#ff6b9a') : ''}</div>` : p.kind === 'teacher' ? `<div class="sl-rel">${bar('Likes you', '🍎', g.teacherLike[p.id] ?? 50, '#e33b3b')}</div>` : '';
        const box = openModal(`<h2>${p.kind === 'bully' ? '😈' : p.kind === 'teacher' ? '🍎' : '🙂'} ${esc(p.name)} ${p.isFriend ? '<span class="sl-tagf">Friend</span>' : ''}${g.partner === p.id ? `<span class="sl-tagf love">${g.spouse === p.id ? 'Married' : g.partnerWord()}</span>` : ''}</h2>${fbar}
          ${line ? `<div class="sl-line">${esc(line)}</div>` : ''}
          <div class="sl-opts grid">${opts.map(([k, t, s], i) => `<button class="sl-btn" data-k="${k}"><b>${t}</b>${s ? `<small>${s}</small>` : ''}<kbd>${i + 1}</kbd></button>`).join('')}<button class="sl-btn ghost" data-k="bye"><b>👋 Bye</b><kbd>Esc</kbd></button></div>`, 'talk');
        const act = (k: string) => {
          if (k === 'bye') { askKey = null; closeModal(); g.paused = false; return; }
          if (k === 'nurse') { const before = g.me.hp; g.me.hp = Math.min(100, g.me.hp + 20); render(before < 100 ? 'Nurse Patch put a bandage on you. +20 health' : 'You\'re perfectly healthy, dear!'); return; }
          if (k === 'propose' && !g.me.ring) { render('You need a 💍 ring from the school store ($300).'); return; }
          if (k === 'extra') { askKey = null; closeModal(); g.talk(p, 'extra'); handleEvents(); return; }
          const res = g.talk(p, k as Parameters<Game['talk']>[1]);
          sfx(k === 'mean' ? 'wrong' : 'tick');
          if (g.events.some((e) => e.t === 'cutscene')) { askKey = null; closeModal(); return; }
          render(res);
        };
        box.onclick = (ev) => { const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-k]'); if (b) act(b.dataset.k!); };
        askKey = (k: string) => { const i = +k - 1; if (i >= 0 && i < opts.length) act(opts[i][0]); };
      };
      render();
    }

    // ================= shops =================
    function shop(kind: 'vending' | 'cafeteria' | 'store') {
      const g = game!;
      g.paused = true;
      const list = kind === 'vending' ? VENDING : kind === 'cafeteria' ? CAFETERIA : STORE;
      const title = kind === 'vending' ? '🥤 Vending machine' : kind === 'cafeteria' ? '🍕 Cafeteria (Mrs. Dumpling)' : '🛒 School Store (Gus)';
      const render = (line = '') => {
        const box = openModal(`<h2>${title}</h2><div class="sl-money">💵 You have $${g.me.money.toLocaleString('en-US')}</div>
          ${line ? `<div class="sl-line">${esc(line)}</div>` : ''}
          <div class="sl-shop">${list.map((it, i) => `<button class="sl-item ${g.me.money < it.cost ? 'poor' : ''}" data-i="${i}"><span>${it.icon}</span><b>${esc(it.name)}</b><small>${'info' in it ? esc(it.info) : `+${it.food} food · +${it.mood} mood`}</small><em>$${it.cost}</em><kbd>${i + 1}</kbd></button>`).join('')}</div>
          <button class="sl-btn ghost" data-i="-1"><b>Done</b><kbd>Esc</kbd></button>`, 'shop');
        const act = (i: number) => {
          if (i < 0) { askKey = null; closeModal(); g.paused = false; return; }
          render(g.buy(list[i]));
          handleEvents();
        };
        box.onclick = (ev) => { const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-i]'); if (b) act(+b.dataset.i!); };
        askKey = (k: string) => { const i = +k - 1; if (i >= 0 && i < list.length) act(i); };
      };
      render();
    }

    // ================= meters (Tim's page: press M) =================
    function meters() {
      const g = game!, m = g.me;
      g.paused = true;
      const people = g.people.filter((p) => p.kind === 'student' || p.kind === 'bully').sort((a, b) => b.friend - a.friend);
      const dislike = people.filter((p) => p.friend < 0);
      const dislikeLevel = dislike.reduce((s, p) => s - p.friend, 0) / people.length;
      const box = openModal(`<h2>📊 ${esc(g.name)}'s meters</h2>
        <div class="sl-mgrid">
          <div>${bar('Popularity', '⭐', m.pop, '#ffb020')}${bar('Strength', '💪', m.str, '#e9643a')}${bar('Speed', '👟', m.spd, '#1fb5b5')}${bar('Dislike', '😠', dislikeLevel, '#8a2b2b')}
            ${bar('S.P.', '🧠', m.sp, '#6a8cff')}${bar('Tired', '😴', m.tired, '#9b9bb0')}${bar('Health', '❤️', m.hp, '#e33b3b')}
            <div class="sl-small">${dislike.length} ${dislike.length === 1 ? 'person dislikes' : 'people dislike'} you · ${g.friends.length} friends · ${g.stats.detentions} detentions · Clothes ${Math.round(g.clean * 100)}% clean</div>
            <div class="sl-small">Teachers: ${TEACHERS.map((t) => `${esc(t.name.split(' ').pop()!)} ${Math.round(g.teacherLike[t.id])}`).join(' · ')}</div>
          </div>
          <div class="sl-people">${people.map((p) => `<div class="sl-person"><b>${p.id === g.partner ? '💗 ' : p.isFriend ? '🤝 ' : p.friend < -20 ? '😠 ' : ''}${esc(p.name)}${p.kind === 'bully' ? ' <small>(bully)</small>' : ''}</b>
            <i class="fr"><b style="width:${Math.abs(p.friend)}%;background:${p.friend >= 0 ? '#3fae6a' : '#8a2b2b'}"></b></i>${g.crushable(p) ? `<i class="lv"><b style="width:${p.love}%"></b></i>` : ''}</div>`).join('')}</div>
        </div>
        <div class="sl-small">Friendship bars are green (red = they don't like you)${g.grade >= 6 ? ', love bars are pink' : ''}.</div>
        <button class="sl-btn ghost" data-a="x"><b>Close</b><kbd>M</kbd></button>`, 'meters');
      box.onclick = (ev) => { if ((ev.target as HTMLElement).closest('[data-a="x"]')) { closeModal(); g.paused = false; } };
      askKey = (k: string) => { if (k === 'm') { askKey = null; closeModal(); g.paused = false; } };
    }
    function pauseMenu() {
      const g = game!;
      g.paused = true;
      const r = rend!;
      const box = openModal(`<h2>⏸ School Life</h2><div class="sl-opts">
        <button class="sl-btn" data-a="view"><b>👁️ View: ${r.view === 1 ? '1st person' : '3rd person'}</b><small>Press V to switch</small></button>
        <button class="sl-btn" data-a="mute"><b>${isMuted() ? '🔇 Sound off' : '🔊 Sound on'}</b></button>
        <button class="sl-btn" data-a="save"><b>💾 Save</b></button>
        <button class="sl-btn bad" data-a="new"><b>🔄 New character</b><small>Starts over</small></button>
        <button class="sl-btn" data-a="quit"><b>🚪 Save and quit</b></button>
        <button class="sl-btn good" data-a="x"><b>▶ Keep playing</b></button></div>`, 'pause');
      box.onclick = (ev) => {
        const a = (ev.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
        if (!a) return;
        if (a === 'view') { r.view = r.view === 1 ? 3 : 1; closeModal(); pauseMenu(); }
        else if (a === 'mute') { setMuted(!isMuted()); closeModal(); pauseMenu(); }
        else if (a === 'save') { save(); toast('Saved!', '💾'); closeModal(); g.paused = false; }
        else if (a === 'new') { closeModal(); stopGame(); try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } startScreen(); }
        else if (a === 'quit') { save(); onExit(); }
        else { closeModal(); g.paused = false; }
      };
    }

    // ================= cutscenes (Tim's page: it should have cutscenes) =================
    function cutscene(shots: Shot[], done: () => void, quick = false) {
      const g = game!;
      g.paused = true;
      cut = { shots, i: -1, t: 0, done };
      letter.hidden = false;
      letter.classList.toggle('quick', quick);
      nextShot();
    }
    function nextShot() {
      if (!cut) return;
      cut.i++;
      cut.t = 0;
      if (cut.i >= cut.shots.length) {
        const d = cut.done;
        cut = null;
        letter.hidden = true;
        rend!.shot = null;
        d();
        return;
      }
      const s = cut.shots[cut.i];
      s.setup?.();
      letter.querySelector('.sl-cap')!.innerHTML = esc(s.text);
    }
    const me = () => game!.me;
    function introShots(): Shot[] {
      const g = game!;
      const L = ROOMS.find((r) => r.id === 'lobby')!;
      const lx = tileX(12), lz = tileX(L.y1);
      return [
        { pos: [lx, 3.8, lz - 12], to: [lx, 3, lz - 6], look: [lx, 1.5, lz + 2], text: 'This is Pinecrest School. It is BIG.', dur: 3.5, setup: () => { g.teleport(lx, lz - 1, Math.PI); } },
        { pos: [lx + 2.6, 1.3, lz - 3.2], to: [lx + 1.4, 1.0, lz - 2.2], look: [lx, 0.8, lz - 1], text: `This is ${g.name}. Today is the very first day of kindergarten.`, dur: 4 },
        { pos: [lx - 1.2, 0.9, lz - 2.2], to: [lx - 0.8, 0.7, lz - 1.9], look: [lx, 0.55, lz - 1], text: 'Their clothes are raggy, torn and muddy… but through the years, they\'ll get cleaned up.', dur: 4.5 },
        { pos: [tileX(18), 3.2, tileX(44)], to: [tileX(18), 3.2, tileX(30)], look: [tileX(18), 1.2, tileX(10)], text: 'Classes, friends, bullies, lockers, field day… and maybe, one day, true love.', dur: 4 },
        { pos: [lx, 2, lz - 4], look: [lx, 0.8, lz - 1], text: 'Your journey: kindergarten all the way to the 9,004,000,000th year of college!', dur: 3.5 },
      ];
    }
    function apocShots(): Shot[] {
      return [
        { pos: [tileX(18), 2.4, tileX(23)], to: [tileX(18), 1.8, tileX(26)], look: [tileX(18), 1, tileX(36)], text: 'But something is wrong at Pinecrest… GRRRAAAH!', dur: 3 },
        { pos: [tileX(12), 1.6, tileX(43)], look: [tileX(12), 0.8, tileX(45)], text: '🧟 ZOMBIES! Press F (or 🏏) to bonk them with your bat. Hide in lockers when there are too many!', dur: 4.5 },
      ];
    }
    function yearStart() {
      const g = game!;
      g.placeForTime(true);
      const lx = me().x, lz = me().z;
      const late = g.grade >= 13 && g.grade - 13 >= 4;
      const shots: Shot[] = [];
      if (late) shots.push({ pos: [lx + 4, 2.8, lz - 4], to: [lx + 2, 2, lz - 2], look: [lx, 1, lz], text: `⏳ Many, many years later…`, dur: 3 });
      shots.push({ pos: [lx + 3, 2.2, lz - 3], to: [lx - 3, 2.2, lz - 3], look: [lx, 0.9, lz], text: `${gradeName(g.grade)}! 🎯 Goal: ${goalText(g.grade, g.partnerWord())}.`, dur: 4 });
      if (g.grade === 0) shots.push({ pos: [lx, 2.2, lz - 3.2], look: [lx, 0.8, lz], text: 'Explore the school, go to class, and make friends. Press M to see your meters.', dur: 3.5 });
      if (g.grade === 6) shots.push({ pos: [lx, 2.2, lz - 3.2], look: [lx, 0.8, lz], text: `Middle school! 💗 Talk to someone you like to raise their love meter, then ask them to be your ${g.partnerWord()}.`, dur: 4 });
      if (g.grade === 13) shots.push({ pos: [lx, 2.2, lz - 3.2], look: [lx, 0.8, lz], text: 'College! (It looks a lot like your old school. Somehow you never left.)', dur: 3.5 });
      if (isLateCollege(g.grade) && g.grade === 18) shots.push({ pos: [lx, 2.2, lz - 3.2], look: [lx, 0.8, lz], text: '💍 Late college: buy a ring at the school store and marry someone!', dur: 3.5 });
      cutscene(shots, () => { g.paused = false; save(); });
    }
    function rulesShots(): Shot[] {
      const g = game!;
      const t = g.person('maple')!;
      const r = ROOMS.find((q) => q.id === 'reading')!;
      const cx = (tileX(r.x0) + tileX(r.x1)) / 2;
      t.x = cx; t.z = tileX(r.y0 + 3); t.dir = 0;
      const look: [number, number, number] = [cx, 1.6, tileX(r.y0) + 1];
      const pos: [number, number, number] = [cx + 1, 1.5, tileX(r.y0 + 7)];
      return [
        { pos, look, text: 'Ms. Maple: "Good morning, class! Here are the rules of Pinecrest School."', dur: 3.5 },
        { pos, look, text: 'Rule 1: When the bell rings, go to class. If you skip, a teacher WILL come looking for you.', dur: 4 },
        { pos, look, text: 'Rule 2: Be kind. Talk, share and make friends. No punching!', dur: 3.5 },
        { pos, look, text: 'Rule 3: Lockers are for books… not for hiding in. (Wink.)', dur: 3.5 },
        { pos, look, text: 'Rule 4: Eat lunch! Hungry kids get grumpy. Rule 5: Field Day is the third day of every year.', dur: 4 },
        { pos, look, text: '✅ You saw the teacher\'s rules!', dur: 2.5 },
      ];
    }
    function detentionShots(): Shot[] {
      const g = game!;
      const h = g.person('higgins')!;
      h.x = tileX(4); h.z = tileX(37); h.dir = 0;
      g.stats.detentions;
      return [
        { pos: [tileX(4) + 4, 2.6, tileX(44)], to: [tileX(4) + 2.5, 2.2, tileX(43)], look: [tileX(4) + 1, 0.8, tileX(41)], text: '⛔ DETENTION.', dur: 2.5 },
        { pos: [tileX(4) - 1, 1.8, tileX(39)], look: [tileX(4), 1.6, tileX(37)], text: `Principal Higgins: "${pick(['Sit. Think about what you did.', 'You again? Sit down.', 'Detention is not a vacation.'])}"`, dur: 3 },
        { pos: [tileX(4) + 4, 2.6, tileX(44)], look: [tileX(4) + 1, 0.8, tileX(41)], text: 'All the teachers like you less now, and your friends a little less. (An hour later…)', dur: 3.5 },
      ];
    }
    function partnerShots(who: string): Shot[] {
      const g = game!;
      const p = g.person(who)!;
      const m = me();
      p.x = m.x + Math.sin(m.dir) * 1.1; p.z = m.z + Math.cos(m.dir) * 1.1;
      p.dir = m.dir + Math.PI;
      const a = m.dir + Math.PI / 2;
      const mx = (p.x + m.x) / 2, mz = (p.z + m.z) / 2;
      for (let i = 0; i < 6; i++) g.fx.push({ x: mx + rnd(-0.5, 0.5), y: 1.6 + i * 0.1, z: mz + rnd(-0.5, 0.5), t: -i * 0.3, kind: 'heart' });
      sfx('yay');
      return [
        { pos: [mx + Math.sin(a) * 3, 1.5, mz + Math.cos(a) * 3], to: [mx + Math.sin(a) * 2, 1.3, mz + Math.cos(a) * 2], look: [mx, 1.1 * g.scale, mz], text: `${p.name}: "Yes! I'll be your ${g.partnerWord()}!" 💗`, dur: 4 },
      ];
    }
    function weddingShots(who: string): Shot[] {
      const g = game!;
      const p = g.person(who)!;
      const sx = tileX(55) + 1, sz = tileX(36);
      g.teleport(sx - 0.7, sz, 0);
      g.me.x = sx - 0.7; g.me.z = sz + 0.3; g.me.dir = Math.PI / 2;
      p.x = sx + 0.7; p.z = sz + 0.3; p.dir = -Math.PI / 2; p.state = 'wander'; p.wait = 30;
      const seats = g.school.seats.auditorium;
      g.people.filter((q) => q.kind === 'student' || q.kind === 'bully' || q.kind === 'teacher').filter((q) => q !== p).forEach((q, i) => {
        const s = seats[i % seats.length]; q.x = s.x + (i >= seats.length ? 0 : 0); q.z = s.z + Math.floor(i / seats.length) * 4; q.dir = Math.PI; q.state = 'seated'; q.seat = { x: q.x, z: q.z }; q.wait = 30;
      });
      const h = g.person('higgins')!; h.x = sx; h.z = sz - 1.2; h.dir = 0;
      sfx('wedding');
      for (let i = 0; i < 10; i++) g.fx.push({ x: sx + rnd(-1, 1), y: 2 + rnd(0, 1), z: sz + rnd(-0.5, 0.5), t: -i * 0.35, kind: 'heart' });
      return [
        { pos: [sx, 3.5, sz + 14], to: [sx, 2.5, sz + 8], look: [sx, 1.4, sz], text: `💒 The wedding of ${g.name} and ${p.name}! The whole school came.`, dur: 4.5 },
        { pos: [sx + 2.5, 2, sz + 3], look: [sx, 1.4, sz], text: 'Principal Higgins: "You may now… high-five!" 🙌', dur: 3.5 },
        { pos: [sx - 3, 2.2, sz + 4], to: [sx + 3, 2.2, sz + 4], look: [sx, 1.4, sz], text: `🎉 ${g.name} and ${p.name} are MARRIED! (Still in college, though.)`, dur: 4 },
      ];
    }
    function roomShots(): Shot[] {
      return [
        { pos: [tileX(36), 2.2, tileX(40)], to: [tileX(37), 2.0, tileX(40)], look: [tileX(39), 0.8, tileX(40)], text: '⛏️ CRUNCH! You broke through the wall…', dur: 2.5 },
        { pos: [tileX(38), 3, tileX(38)], look: [tileX(40), 0.6, tileX(41)], text: 'Your own tiny room! Beanbags, a TV and a snack fridge. Teachers and zombies can\'t find you here. Invite friends!', dur: 4.5 },
      ];
    }
    function stageShots(text: string): Shot[] {
      const g = game!;
      const sx = tileX(55) + 1, sz = tileX(36);
      g.me.x = sx; g.me.z = sz + 0.3; g.me.dir = 0;
      const seats = g.school.seats.auditorium;
      g.people.filter((q) => q.kind === 'student' || q.kind === 'bully').forEach((q, i) => { const s = seats[i % seats.length]; q.x = s.x; q.z = s.z + Math.floor(i / seats.length) * 4; q.dir = Math.PI; q.state = 'seated'; q.seat = { x: q.x, z: q.z }; });
      for (let i = 0; i < 12; i++) g.fx.push({ x: sx + rnd(-4, 4), y: 2 + rnd(0, 1.5), z: sz + rnd(0, 6), t: -i * 0.25, kind: 'star' });
      sfx('cheer');
      return [
        { pos: [sx, 3, sz + 12], to: [sx, 2.2, sz + 6], look: [sx, 1.3, sz], text, dur: 4.5 },
      ];
    }

    // ================= end of the day / year =================
    function dayEnd() {
      const g = game!;
      const wasField = g.day === FIELD_DAY_DAY;
      cutscene([{ pos: [tileX(12) + 3, 2.6, tileX(40)], to: [tileX(12) + 2, 2.2, tileX(42)], look: [tileX(12), 1, tileX(46)], text: `🔔 School's out! ${wasField ? 'That was Field Day.' : `Day ${g.day + 1} is done.`}`, dur: 2.8, setup: () => g.teleport(tileX(12), tileX(44), Math.PI) }], () => {
        const res = g.nextDay();
        if (res === 'day') { save(); g.paused = false; toast(`Day ${g.day + 1}. You found $5 lunch money in your pocket.`, '🌅'); return; }
        yearEnd(res === 'end');
      });
    }
    function letter_(r: { attended: number; skipped: number; right: number; total: number }) {
      if (!r.attended && !r.skipped) return '—';
      const att = r.attended / (r.attended + r.skipped);
      const acc = r.total ? r.right / r.total : 0;
      const s = att * 0.55 + acc * 0.45;
      return s >= 0.9 ? 'A' : s >= 0.78 ? 'B' : s >= 0.62 ? 'C' : s >= 0.45 ? 'D' : 'F';
    }
    function yearEnd(final: boolean) {
      const g = game!;
      recordStat('school-life', 'Years finished');
      recordBest('school-life', 'Highest grade', g.grade + 1);
      const rows = (Object.keys(g.report) as Subject[]).map((s) => { const r = g.report[s]; return `<tr><td>${SUBJECT_ICON[s]} ${SUBJECT_NAME[s]}</td><td>${r.attended}</td><td>${r.skipped}</td><td>${r.total ? Math.round(r.right / r.total * 100) + '%' : '—'}</td><td class="gr">${letter_(r)}</td></tr>`; }).join('');
      const goal = g.goalDone();
      ask(`📝 Report card: ${esc(gradeName(g.grade))}`, `<table class="sl-report"><tr><th>Class</th><th>Went</th><th>Skipped</th><th>Right</th><th>Grade</th></tr>${rows}</table>
        <div class="sl-small">🎯 Goal "${esc(goalText(g.grade, g.partnerWord()))}": ${goal ? '<b>done ⭐</b>' : 'not done'} · 🧠 S.P. ${Math.floor(g.me.sp)} · ⭐ Popularity ${Math.floor(g.me.pop)}</div>`,
        [{ label: final ? 'Graduate! 🎓' : 'Next year →', cls: 'good' }], () => {
          if (final) { ending(); return; }
          const from = g.grade;
          g.nextGrade();
          friends.send('grade', { g: gradeName(from) });
          const after = () => {
            g.teleport(tileX(12), tileX(44), Math.PI);
            rend!.camYaw = Math.PI;
            save();
            toast(`Your clothes are a little cleaner this year. (${Math.round(g.clean * 100)}% clean)`, '👕');
            yearStart();
          };
          const stage = from === 0 ? '🎓 You finished kindergarten! On to 1st grade.' : from === 5 ? '🎓 Elementary school graduation! Next stop: middle school.' : from === 8 ? '🎓 Middle school graduation! High school, here you come.' : from === 12 ? '🎓 HIGH SCHOOL GRADUATION! Now… college. For a very, very long time.' : '';
          if (stage) cutscene(stageShots(stage), after); else after();
        });
    }
    function ending() {
      const g = game!;
      gameFinished('win');
      cutscene(stageShots(`🎓 ${g.name} finished the 9,004,000,000th year of college! The longest school life EVER.`), () => {
        const s = g.stats;
        ask('🎓 THE END', `<div class="sl-score">${esc(g.name)}'s School Life</div>
          <div class="sl-small">🤝 ${g.friends.length} friends · ${g.spouse ? `💍 married to ${esc(g.person(g.spouse)!.name)}` : '💔 never married'} · 📚 ${s.classes} classes · 🏃 ${s.skipped} skipped · ⛔ ${s.detentions} detentions · 🏆 ${s.fieldDays} Field Days won${g.mode === 'apocalypse' ? ` · 🧟 ${s.zombies} zombies bonked` : ''} · 💵 $${g.me.money.toLocaleString('en-US')}</div>`,
          [{ label: 'Play again', cls: 'good' }, { label: 'Back to games' }], (i) => {
            try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
            if (i === 0) { stopGame(); startScreen(); } else onExit();
          });
      });
    }

    // ================= controls =================
    function setupInput() {
      const g = game!;
      const view = root.querySelector<HTMLElement>('.sl-view')!;
      on('keydown', (e) => {
        if (!game) return;
        const k = e.key.toLowerCase();
        if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
        if (k === 'escape') {
          if (askKey && modalOpen) { const b = modal.querySelector<HTMLElement>('[data-k="bye"], [data-i="-1"], [data-a="x"]'); b?.click(); return; }
          if (!modalOpen && !cut) pauseMenu();
          return;
        }
        if (cut) { if (k === ' ' || k === 'enter') { e.preventDefault(); nextShot(); } return; }
        if (modalOpen) { if (k === ' ' && spaceHook) { e.preventDefault(); spaceHook(); return; } if (askKey) askKey(k); return; }
        if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
        if (e.repeat && k !== ' ') { keys.add(k); return; }
        keys.add(k);
        action(k);
      });
      on('keyup', (e) => keys.delete(e.key.toLowerCase()));
      on('blur', () => keys.clear());
      // drag to look around. Tim: left click attacks, right click talks / uses (like E)
      let drag: { id: number; x: number; y: number } | null = null;
      view.addEventListener('contextmenu', (e) => e.preventDefault());
      view.addEventListener('pointerdown', (e) => {
        if (joyId === e.pointerId) return;
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
        view.setPointerCapture(e.pointerId);
        if (e.pointerType !== 'mouse') return;
        if (e.button === 2) { e.preventDefault(); action('e'); return; }
        if (e.button === 0) {
          if (g.sub === 'dodgeball') action(' ');
          else if (g.sub === 'race') action(' ');
          else action('f');
        }
      });
      view.addEventListener('pointermove', (e) => {
        if (!drag || drag.id !== e.pointerId) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag.x = e.clientX; drag.y = e.clientY;
        rend!.camYaw -= dx * 0.006;
        rend!.camPitch = Math.max(-0.6, Math.min(1.1, rend!.camPitch + dy * 0.004));
      });
      const up = (e: PointerEvent) => { if (drag?.id === e.pointerId) drag = null; };
      view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
      // phone joystick and buttons
      const joyEl = root.querySelector<HTMLElement>('.sl-joy')!, knob = root.querySelector<HTMLElement>('.sl-knob')!;
      let joyId = -1;
      const joyMove = (e: PointerEvent) => {
        const r = joyEl.getBoundingClientRect();
        let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
        const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
        joy = { x, y };
        knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
        runToggle = l > 0.95 || runBtn;
      };
      joyEl.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyMove(e); });
      joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e); });
      const joyEnd = (e: PointerEvent) => { if (e.pointerId !== joyId) return; joyId = -1; joy = { x: 0, y: 0 }; knob.style.transform = ''; runToggle = runBtn; };
      joyEl.addEventListener('pointerup', joyEnd); joyEl.addEventListener('pointercancel', joyEnd);
      let runBtn = false;
      root.querySelectorAll<HTMLElement>('.sl-touch button').forEach((b) => b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        const k = b.dataset.k!;
        if (cut) { nextShot(); return; }
        if (modalOpen) { if (k === ' ' && spaceHook) spaceHook(); return; }
        if (k === 'run') { runBtn = !runBtn; runToggle = runBtn; b.classList.toggle('on', runBtn); return; }
        action(k);
      }));
      letter.querySelector<HTMLElement>('.sl-skip')!.onclick = () => { if (cut) { const d = cut.done; cut = null; letter.hidden = true; rend!.shot = null; d(); } };
      letter.addEventListener('pointerdown', (e) => { if ((e.target as HTMLElement).closest('.sl-skip')) return; nextShot(); });
    }
    function action(k: string) {
      const g = game!;
      if (g.paused || modalOpen || cut) return;
      const m = g.me;
      if (k === 'm') { meters(); return; }
      if (k === 'v') { rend!.view = rend!.view === 1 ? 3 : 1; toast(rend!.view === 1 ? '1st person view' : '3rd person view', '👁️'); return; }
      if (k === ' ') {
        if (g.sub === 'dodgeball') g.throwBall(rend!.view === 1 ? rend!.camYaw : m.dir);
        else if (g.sub === 'race') g.racePress();
        return;
      }
      if (g.sub !== 'none') return;
      if (k === 'f') { g.attack(); return; }
      if (k === 'q') { g.toggleHide(); return; }
      if (k === 'h') { g.useAid(); return; }
      if (k === 'e') {
        if (m.hiding >= 0) return;
        const p = g.near();
        if (p) { talkMenu(p); return; }
        const pr = g.nearProp();
        if (pr) { const msg = g.useProp(pr); if (msg) toast(msg, '👉'); handleEvents(); return; }
        const l = g.nearLocker();
        if (l) { toast(g.openLocker(l), '🚪'); return; }
      }
    }

    function stopGame() {
      cancelAnimationFrame(raf);
      rend?.dispose();
      rend = null; game = null; cut = null; modalOpen = false;
      for (const c of cleanups.splice(0)) c();
      root.innerHTML = '';
    }
    const onSave = () => { if (game) save(); };
    window.addEventListener('pagehide', onSave);
    window.addEventListener('games:save', onSave);
    void EXPLORE_NEED; void LAST_GRADE;

    startScreen();
    return () => {
      alive = false;
      friends.close();
      if (game) save();
      window.removeEventListener('pagehide', onSave);
      window.removeEventListener('games:save', onSave);
      stopGame();
      root.classList.remove('sl-root');
    };
  },
};
export default mod;
