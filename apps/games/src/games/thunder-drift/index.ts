// Thunder Drift: an arcade 3D racer. Drift to charge mini-turbos, hit boost pads, fly off jumps
// and beat five rivals over 3 laps on 7 tracks. This file is the menus, HUD, controls and loop;
// sim.ts runs the race and render.ts draws it.
import { advanced, gameEvent, offerCards, resetPerks } from '../../hub/mods/state';
import './style.css';
import type { GameModule } from '../types';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { recordStat } from '../../hub/account';
import { takeBoost } from '../../hub/boosts';
import { roundOver } from '../../hub/ocoins';
import { nameTag, together, type Other } from '../../net/together';
import { CARS, DIFFICULTY, DRIFT_COLORS, LAPS, PAINTS, RIVALS, TRACKS } from './data';
import { buildTrack, type Track } from './track';
import { CARDS, Race, type Car, type Input } from './sim';
import { View } from './render';
import { engineOff, engineOn, engineSet, isMuted, musicOff, musicOn, setMuted, sfx, stopAll, unlockAudio } from './audio';

const SAVE_KEY = 'thunder-drift-v1';
interface Save {
  car: number;
  paint: number;
  track: number;
  diff: number;
  /** Rivals wait for you and catch up (the way it always was), or drive a plain race. */
  close: boolean;
  best: Record<string, { time?: number; lap?: number; place?: number }>;
}
function load(): Save {
  const d: Save = { car: 0, paint: 0, track: 0, diff: 0, close: true, best: {} };
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (s && typeof s === 'object') return { ...d, ...s, best: s.best || {} };
  } catch {
    /* fresh */
  }
  return d;
}
function store(s: Save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

const fmt = (t: number) => {
  if (!isFinite(t) || t <= 0) return '--:--.--';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
};
const ord = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
const TROPHY = ['', '🥇', '🥈', '🥉'];

type Phase = 'menu' | 'race' | 'done';

/** What friends see of your car. `g` is the race it is in. */
interface Seen { g: number; x: number; y: number; z: number; h: number; vx: number; vz: number; sp: number; st: number; i: number; l: number; d: number; dl: number; b: number; n: number; a: number; f: number }

const game: GameModule = {
  mount(root, { onExit }) {
    if (!hasWebGL2()) return showNo3D(root, 'Thunder Drift', onExit);
    const save = load();
    // ?tdauto lets the computer drive your car (for testing).
    const auto = /[?&]tdauto/.test(location.search);
    const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

    root.innerHTML = `<div class="td${touch ? ' td-touch' : ''}">
      <canvas class="td-gl"></canvas>
      <canvas class="td-lines"></canvas>
      <div class="td-hud" hidden>
        <div class="td-place"><b>6</b><small>th</small><span>/ 6</span></div>
        <div class="td-lap">LAP <b>1</b>/${LAPS}</div>
        <div class="td-time"><span class="td-t">0:00.00</span><small class="td-bl"></small></div>
        <canvas class="td-map" width="160" height="160"></canvas>
        <div class="td-speed"><b>0</b><small>km/h</small>
          <div class="td-nitro"><i></i><span>NITRO</span></div>
          <div class="td-drift"><i></i></div>
        </div>
        <div class="td-topbtns"><button data-a="mute"></button><button data-a="pause">❚❚</button></div>
        <div class="td-msg"></div>
        <div class="td-wrong" hidden>⚠ WRONG WAY ⚠</div>
        <div class="td-pad">
          <div class="td-pad-l"><button data-k="left">◀</button><button data-k="right">▶</button></div>
          <div class="td-pad-r"><button data-k="nitro" class="td-bn">🔥<small>NITRO</small></button><button data-k="brake" class="td-bb">⏬<small>BRAKE</small></button><button data-k="drift" class="td-bd">DRIFT</button></div>
        </div>
      </div>
      <div class="td-menu"></div>
      <div class="td-over" hidden></div>
    </div>`;
    const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
    const wrap = $('.td');
    const glCanvas = $<HTMLCanvasElement>('.td-gl');
    const lines = $<HTMLCanvasElement>('.td-lines');
    const lctx = lines.getContext('2d')!;
    const hud = $('.td-hud');
    const menu = $('.td-menu');
    const over = $('.td-over');
    const msgEl = $('.td-msg');
    const mapCv = $<HTMLCanvasElement>('.td-map');
    const mctx = mapCv.getContext('2d')!;

    const renderer = View.makeRenderer(glCanvas);
    let tr: Track = buildTrack(TRACKS[save.track]);
    let view: View | null = null;
    let race: Race | null = null;
    let player: Car | null = null;
    let phase: Phase = 'menu';
    let paused = false;
    let menuT = 0;
    let finishShown = false;
    let finishT = 0;
    let gasDownAt = -99;
    let started = false;

    // ---------- input ----------
    const keys = new Set<string>();
    const touchKeys = new Set<string>();
    const kd = (e: KeyboardEvent) => {
      if (phase !== 'race') {
        if (e.key === 'Enter' && phase === 'menu' && menuScreen === 'setup') startRace();
        if (e.key === 'Escape' && phase === 'menu') { if (menuScreen === 'setup') showTitle(); }
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'escape' || k === 'p') { togglePause(); e.preventDefault(); return; }
      if (k === 'm') { toggleMute(); return; }
      if (paused && k === 'r') { startRace(); return; }
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) e.preventDefault();
      if ((k === 'arrowup' || k === 'w') && !keys.has(k) && race && race.time < 0.2) gasDownAt = race.time;
      keys.add(k);
    };
    const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    const blur = () => { keys.clear(); touchKeys.clear(); };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', blur);
    // Touch buttons: each finger keeps its own button.
    const fingerBtn = new Map<number, string>();
    const padBtns = [...root.querySelectorAll<HTMLElement>('[data-k]')];
    const refreshTouch = () => {
      touchKeys.clear();
      for (const k of fingerBtn.values()) touchKeys.add(k);
      for (const b of padBtns) b.classList.toggle('on', touchKeys.has(b.dataset.k!));
    };
    const pad = $('.td-pad');
    const findBtn = (x: number, y: number) => {
      const el = document.elementFromPoint(x, y) as HTMLElement | null;
      return el?.closest<HTMLElement>('[data-k]')?.dataset.k;
    };
    const tStart = (e: TouchEvent) => {
      e.preventDefault();
      unlockAudio();
      for (const t of e.changedTouches) {
        const k = findBtn(t.clientX, t.clientY);
        if (k) fingerBtn.set(t.identifier, k);
      }
      refreshTouch();
    };
    const tMove = (e: TouchEvent) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (!fingerBtn.has(t.identifier)) continue;
        const k = findBtn(t.clientX, t.clientY);
        // Sliding between the arrow buttons switches; sliding off keeps the last one.
        if (k) fingerBtn.set(t.identifier, k);
      }
      refreshTouch();
    };
    const tEnd = (e: TouchEvent) => {
      for (const t of e.changedTouches) fingerBtn.delete(t.identifier);
      refreshTouch();
    };
    pad.addEventListener('touchstart', tStart, { passive: false });
    pad.addEventListener('touchmove', tMove, { passive: false });
    pad.addEventListener('touchend', tEnd);
    pad.addEventListener('touchcancel', tEnd);
    // Mouse on the pad buttons too (for testing on a laptop)
    pad.addEventListener('mousedown', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k;
      if (k) { fingerBtn.set(-1, k); refreshTouch(); }
    });
    window.addEventListener('mouseup', () => { if (fingerBtn.delete(-1)) refreshTouch(); });

    const readInput = (): Input => {
      const has = (...k: string[]) => k.some((x) => keys.has(x) || touchKeys.has(x));
      const left = has('arrowleft', 'a', 'left'), right = has('arrowright', 'd', 'right');
      const brake = has('arrowdown', 's', 'brake');
      return {
        steer: (right ? 1 : 0) - (left ? 1 : 0),
        // On phones the car speeds up by itself; brake to slow down.
        gas: (has('arrowup', 'w') || (touch && !brake && phase === 'race')) && !brake,
        brake,
        drift: has(' ', 'drift', 'c'),
        nitro: has('shift', 'n', 'nitro', 'x'),
      };
    };

    // ---------- friends ----------
    // Friends race each other and the computer cars. Pressing race starts everyone who isn't racing yet.
    // Everyone drives their own car on their own device and sends where it is.
    let raceNo = 0;
    const friendCars = new Map<number, Car>();
    const friends = together<Seen>(root, {
      game: 'thunder-drift', unit: ' 🏆',
      mix: (a, b, f) => {
        if (a.g !== b.g || Math.hypot(b.x - a.x, b.z - a.z) > 40) return b;
        const n = (k: 'x' | 'y' | 'z') => a[k] + (b[k] - a[k]) * f;
        const turn = Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h));
        return { ...b, x: n('x'), y: n('y'), z: n('z'), h: a.h + turn * f };
      },
    });
    let wins = 0;
    friends.listen<{ g: number; t: number; ids: number[] }>('go', (from, d) => {
      if (phase === 'race' || !d || !TRACKS[d.t] || !Array.isArray(d.ids)) return;
      const other = d.t !== save.track;
      save.track = d.t;
      if (other) newRace(true);
      startRace({ g: Number(d.g) || 0, ids: d.ids.map(Number) });
      say(`${from.name} started a race!`, 'td-m-lap', 1.2);
    });
    const shareCar = () => {
      if (!race || !player || phase !== 'race' || friends.count < 2) return;
      const c = player, r = (v: number, k = 100) => Math.round(v * k) / k;
      friends.share({ g: raceNo, x: r(c.x), y: r(c.y), z: r(c.z), h: r(c.h, 1000), vx: r(c.vx, 10), vz: r(c.vz, 10), sp: r(c.speed, 10), st: r(c.steer), i: c.idx, l: c.lap, d: c.drift, dl: c.driftLvl, b: c.boostT > 0 ? c.boostLvl : -1, n: c.nitroOn ? 1 : 0, a: c.air ? 1 : 0, f: c.finished ? c.finishTime : 0 });
    };
    const moveFriends = () => {
      if (!race || !friendCars.size) return;
      const here = new Map(friends.others().map((o) => [o.id, o] as [number, Other<Seen>]));
      for (const [id, c] of friendCars) {
        const o = here.get(id), v = o?.view;
        if (v && v.g === raceNo) {
          c.remote = true;
          c.x = v.x; c.y = v.y; c.z = v.z; c.h = v.h; c.vx = v.vx; c.vz = v.vz; c.speed = v.sp; c.steer = v.st;
          c.idx = v.i; c.lap = v.l; c.drift = v.d; c.driftLvl = v.dl; c.nitroOn = !!v.n; c.air = !!v.a;
          c.boostT = v.b >= 0 ? 0.2 : 0; if (v.b >= 0) c.boostLvl = v.b;
          if (v.f && !c.finished) { c.finished = true; c.finishTime = v.f; }
        } else if (race.time > 2 && !c.finished) c.remote = false; // they left: the computer drives on
      }
    };

    // ---------- building a race ----------
    function newRace(withTrack = true, ids: number[] = []) {
      if (withTrack || !view) {
        view?.dispose();
        tr = buildTrack(TRACKS[save.track]);
        view = new View(renderer, tr);
        resize();
      } else {
        // Same track: drop the cars and coins, keep the scenery.
        for (const v of view.cars) view.scene.remove(v.root);
        for (const k of view.coins) view.scene.remove(k.mesh);
        view.cars = [];
        view.coins = [];
        view.camInit = false;
      }
      race = new Race(tr);
      race.diff = DIFFICULTY[save.diff];
      race.close = save.close;
      const skills = [1.04, 1.01, 0.98, 0.95, 0.92].sort(() => Math.random() - 0.5);
      const slots = [0, 1, 2, 3, 5];
      // friends take the places of computer cars, and everyone agrees who starts where
      friendCars.clear();
      const crew = friends.others().filter((o) => ids.includes(o.id));
      const grid = (id: number) => { const at = [...ids].sort((a, b) => a - b).indexOf(id); return at < 0 ? 4 : at; };
      if (crew.length) {
        const used = [friends.me, ...crew.map((o) => o.id)].map(grid);
        const free = [0, 1, 2, 3, 4, 5].filter((s) => !used.includes(s));
        free.forEach((s, k) => { slots[k] = s; });
        slots.length = Math.min(free.length, Math.max(0, RIVALS.length - crew.length));
      }
      RIVALS.slice(0, slots.length).forEach((r, k) => {
        const c = race!.addCar(CARS[(k + 1 + save.car) % CARS.length], r.name, r.color, false, slots[k]);
        c.skill = skills[k];
        if (k === 0 && advanced()) { c.king = true; c.name = 'Thunder King'; c.color = '#ffd23f'; c.skill = 1.09; }
      });
      player = race.addCar(CARS[save.car], 'You', PAINTS[save.paint], true, crew.length ? grid(friends.me) : 4);
      if (takeBoost('nitro')) player.nitro = 1;
      for (const o of crew) {
        const c = race.addCar(CARS[o.id % CARS.length], o.name, o.color, false, grid(o.id));
        c.remote = true;
        friendCars.set(o.id, c);
      }
      for (const c of race.cars) view!.addCar(c);
      view!.addCoins(race.coins);
      drawMapBase();
    }

    // ---------- menus ----------
    let menuScreen: 'title' | 'setup' = 'title';
    function showTitle() {
      menuScreen = 'title';
      menu.hidden = false;
      menu.innerHTML = `<div class="td-title">
        <h1><span>THUNDER</span><span>DRIFT</span></h1>
        <p class="td-sub">Drift. Boost. Fly. WIN!</p>
        <button class="td-go" data-m="play">RACE!</button>
        <div class="td-row"><button class="td-btn" data-m="how">How to play</button><button class="td-btn" data-m="exit">← Games</button></div>
      </div>`;
    }
    function showHow() {
      menu.innerHTML = `<div class="td-card td-how">
        <h2>How to play</h2>
        <ul>
          <li><b>Drive:</b> ${touch ? '◀ ▶ to steer. You speed up by yourself.' : 'Arrow keys or WASD.'}</li>
          <li><b>Drift:</b> hold ${touch ? 'DRIFT' : 'Space'} while turning. The longer you drift, the hotter the sparks: <span style="color:${DRIFT_COLORS[1]}">blue</span> → <span style="color:${DRIFT_COLORS[2]}">orange</span> → <span style="color:${DRIFT_COLORS[3]}">purple</span>. Let go for a MINI-TURBO!</li>
          <li><b>Nitro:</b> ${touch ? '🔥' : 'Shift'} burns your nitro bar. Fill it by drifting and grabbing coins.</li>
          <li><b>Boost pads</b> shoot you forward. <b>Ramps</b> send you flying!</li>
          <li><b>Rocket start:</b> press gas just before GO!</li>
          <li>Win 3 laps against 5 rivals to get the 🥇 trophy.</li>
        </ul>
        <button class="td-go" data-m="title">OK!</button>
      </div>`;
    }
    function stat(v: number, lo: number, hi: number) {
      return `<i style="width:${Math.round(20 + ((v - lo) / (hi - lo)) * 80)}%"></i>`;
    }
    function showSetup() {
      menuScreen = 'setup';
      const car = CARS[save.car];
      menu.innerHTML = `<div class="td-setup">
        <div class="td-col">
          <h3>Track</h3>
          <div class="td-tracks">${TRACKS.map((t, i) => {
            const b = save.best[t.id];
            return `<button class="td-track td-th-${t.theme}${i === save.track ? ' sel' : ''}" data-track="${i}">
              <b>${t.name}</b><small>${t.blurb}</small>
              <span class="td-tb">${b?.place && b.place <= 3 ? TROPHY[b.place] : ''}${b?.lap ? ` best lap ${fmt(b.lap)}` : ''}</span>
            </button>`;
          }).join('')}</div>
          <h3>Rivals</h3>
          <div class="td-diffs">${DIFFICULTY.map((d, i) => `<button class="td-diff${i === save.diff ? ' sel' : ''}" data-diff="${i}">${d.name}</button>`).join('')}</div>
          <button class="td-diff td-close" data-m="close" aria-pressed="${save.close}">${save.close ? '✅ Rivals stay close to you' : '⬜ Rivals stay close to you'}</button>
        </div>
        <div class="td-col td-col-r">
          <h3>Car</h3>
          <div class="td-cars">${CARS.map((c, i) => `<button class="td-carb${i === save.car ? ' sel' : ''}" data-car="${i}">${c.name}</button>`).join('')}</div>
          <div class="td-carinfo"><p>${car.blurb}</p>
            <div class="td-stat"><span>Speed</span><div>${stat(car.top, 56, 70)}</div></div>
            <div class="td-stat"><span>Zoom</span><div>${stat(car.accel, 21, 32)}</div></div>
            <div class="td-stat"><span>Turning</span><div>${stat(car.turn, 2, 2.8)}</div></div>
            <div class="td-stat"><span>Weight</span><div>${stat(car.mass, 0.8, 1.8)}</div></div>
          </div>
          <div class="td-paints">${PAINTS.map((p, i) => `<button class="td-paint${i === save.paint ? ' sel' : ''}" data-paint="${i}" style="background:${p}" aria-label="paint ${i + 1}"></button>`).join('')}</div>
        </div>
        <div class="td-bottom"><button class="td-btn" data-m="title">← Back</button><button class="td-go" data-m="start">START RACE ▶</button></div>
      </div>`;
    }
    menu.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      unlockAudio();
      sfx('click');
      const m = b.dataset.m;
      if (m === 'play') showSetup();
      else if (m === 'how') showHow();
      else if (m === 'close') { save.close = !save.close; store(save); showSetup(); }
      else if (m === 'title') showTitle();
      else if (m === 'exit') onExit();
      else if (m === 'start') startRace();
      else if (b.dataset.track) { save.track = +b.dataset.track; store(save); newRace(true); showSetup(); }
      else if (b.dataset.diff) { save.diff = +b.dataset.diff; store(save); showSetup(); }
      else if (b.dataset.car) { save.car = +b.dataset.car; store(save); newRace(false); showSetup(); }
      else if (b.dataset.paint) { save.paint = +b.dataset.paint; store(save); newRace(false); showSetup(); }
    });

    function startRace(join?: { g: number; ids: number[] }) {
      unlockAudio();
      resetPerks();
      let ids = join?.ids ?? [];
      raceNo = join?.g ?? Math.floor(Math.random() * 1e9);
      if (!join && friends.count > 1) {
        ids = [friends.me, ...friends.others().filter((o) => !o.playing).map((o) => o.id)];
        friends.send('go', { g: raceNo, t: save.track, ids });
      }
      friends.playing(true);
      newRace(false, ids);
      phase = 'race';
      paused = false;
      finishShown = false;
      finishT = 0;
      started = false;
      gasDownAt = -99;
      menu.hidden = true;
      over.hidden = true;
      hud.hidden = false;
      keys.clear();
      engineOn();
      musicOn();
      lastBeep = 99;
    }

    function toMenu() {
      friends.playing(false);
      phase = 'menu';
      paused = false;
      hud.hidden = true;
      over.hidden = true;
      stopAll();
      newRace(false);
      showSetup();
    }

    function togglePause() {
      if (phase !== 'race') return;
      paused = !paused;
      if (paused) {
        engineOff();
        musicOff();
        over.hidden = false;
        over.innerHTML = `<div class="td-card"><h2>Paused</h2>
          <button class="td-go" data-o="resume">Keep racing</button>
          <div class="td-row"><button class="td-btn" data-o="restart">Restart</button><button class="td-btn" data-o="menu">Quit race</button></div></div>`;
      } else {
        over.hidden = true;
        engineOn();
        musicOn();
      }
    }
    function toggleMute() {
      setMuted(!isMuted());
      $('[data-a="mute"]').textContent = isMuted() ? '🔇' : '🔊';
    }
    $('[data-a="mute"]').textContent = isMuted() ? '🔇' : '🔊';
    $('[data-a="mute"]').onclick = () => toggleMute();
    $('[data-a="pause"]').onclick = () => togglePause();
    over.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      sfx('click');
      const o = b.dataset.o;
      if (o === 'resume') togglePause();
      else if (o === 'restart' || o === 'again') startRace();
      else if (o === 'menu') toMenu();
      else if (o === 'next') { save.track = (save.track + 1) % TRACKS.length; store(save); phase = 'menu'; newRace(true); startRace(); }
    });

    // ---------- HUD ----------
    let msgTimer = 0;
    function say(text: string, cls = '', time = 1.3) {
      msgEl.innerHTML = `<span class="${cls}">${text}</span>`;
      msgEl.classList.remove('pop');
      void msgEl.offsetWidth;
      msgEl.classList.add('pop');
      msgTimer = time;
    }
    let lastBeep = 99;
    const hudEls = {
      place: $('.td-place b'), placeSuf: $('.td-place small'), lap: $('.td-lap b'), time: $('.td-t'), bl: $('.td-bl'),
      speed: $('.td-speed b'), nitro: $<HTMLElement>('.td-nitro i'), nitroBox: $('.td-nitro'), drift: $<HTMLElement>('.td-drift i'), wrong: $('.td-wrong'),
    };
    let lastHud = '';
    function updateHud() {
      if (!race || !player) return;
      const p = player;
      const lap = Math.max(1, Math.min(LAPS, p.lap));
      const t = Math.max(0, p.finished ? p.finishTime : race.time);
      const key = `${p.place}|${lap}`;
      if (key !== lastHud) {
        lastHud = key;
        hudEls.place.textContent = String(p.place);
        hudEls.placeSuf.textContent = ord(p.place).slice(-2);
        hudEls.lap.textContent = String(lap);
      }
      hudEls.time.textContent = fmt(t);
      hudEls.bl.textContent = p.bestLap ? `best lap ${fmt(p.bestLap)}` : '';
      hudEls.speed.textContent = String(Math.round(Math.max(0, p.speed) * 3.6));
      hudEls.nitro.style.width = `${p.nitro * 100}%`;
      hudEls.nitroBox.classList.toggle('full', p.nitro > 0.98);
      hudEls.nitroBox.classList.toggle('on', p.nitroOn);
      const dl = p.drift !== 0 ? p.driftLvl : 0;
      hudEls.drift.style.width = p.drift !== 0 ? `${Math.min(100, (p.driftT / 2.8) * 100)}%` : '0%';
      hudEls.drift.style.background = DRIFT_COLORS[dl];
      hudEls.wrong.hidden = !(p.wrongT > 1.2 && !p.finished);
    }

    let mapScale = 1, mapOx = 0, mapOz = 0;
    let mapBase: HTMLCanvasElement | null = null;
    function drawMapBase() {
      const W = mapCv.width;
      const sx = tr.maxX - tr.minX, sz = tr.maxZ - tr.minZ;
      mapScale = (W - 24) / Math.max(sx, sz);
      mapOx = W / 2 - ((tr.minX + tr.maxX) / 2) * mapScale;
      mapOz = W / 2 - ((tr.minZ + tr.maxZ) / 2) * mapScale;
      mapBase = document.createElement('canvas');
      mapBase.width = mapBase.height = W;
      const g = mapBase.getContext('2d')!;
      g.lineJoin = 'round';
      const path = () => {
        g.beginPath();
        for (let i = 0; i <= tr.n; i += 2) {
          const k = i % tr.n;
          const x = tr.px[k] * mapScale + mapOx, y = tr.pz[k] * mapScale + mapOz;
          if (i === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.closePath();
      };
      path();
      g.strokeStyle = 'rgba(0,0,0,.55)';
      g.lineWidth = 9;
      g.stroke();
      path();
      g.strokeStyle = '#fff';
      g.lineWidth = 4;
      g.stroke();
      const sx0 = tr.px[0] * mapScale + mapOx, sy0 = tr.pz[0] * mapScale + mapOz;
      g.fillStyle = '#ffd23a';
      g.fillRect(sx0 - 4, sy0 - 4, 8, 8);
    }
    function drawMap() {
      if (!race || !mapBase) return;
      const W = mapCv.width;
      mctx.clearRect(0, 0, W, W);
      mctx.drawImage(mapBase, 0, 0);
      for (const c of [...race.cars].sort((a) => (a.player ? 1 : -1))) {
        const x = c.x * mapScale + mapOx, y = c.z * mapScale + mapOz;
        mctx.beginPath();
        mctx.arc(x, y, c.player ? 6.5 : 4.5, 0, Math.PI * 2);
        mctx.fillStyle = c.color;
        mctx.fill();
        mctx.lineWidth = c.player ? 3 : 1.5;
        mctx.strokeStyle = c.player ? '#fff' : '#000';
        mctx.stroke();
        if (c.remote) nameTag(mctx, c, x, y - 9, 13);
      }
    }

    function drawLines(dt: number) {
      const w = lines.width, h = lines.height;
      lctx.clearRect(0, 0, w, h);
      if (!player || phase === 'menu') return;
      const boosting = player.boostT > 0 || player.nitroOn;
      const fast = Math.max(0, player.speed / player.def.top - 0.85) * 4;
      const amt = boosting ? 1 : Math.min(0.6, fast);
      if (amt <= 0.02 || paused) return;
      void dt;
      lctx.lineCap = 'round';
      const cx = w / 2, cy = h * 0.45;
      const n = Math.round(26 * amt);
      const col = player.nitroOn ? '120,220,255' : player.boostLvl > 0 && player.boostT > 0 ? hexRgb(DRIFT_COLORS[player.boostLvl]) : '255,255,255';
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2;
        const r0 = Math.max(w, h) * (0.32 + Math.random() * 0.2);
        const r1 = r0 + Math.max(w, h) * (0.12 + Math.random() * 0.25);
        lctx.strokeStyle = `rgba(${col},${0.12 + Math.random() * 0.3 * amt})`;
        lctx.lineWidth = 1.5 + Math.random() * 3;
        lctx.beginPath();
        lctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.7);
        lctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.7);
        lctx.stroke();
      }
    }
    const hexRgb = (h: string) => {
      const n = parseInt(h.slice(1), 16);
      return `${n >> 16},${(n >> 8) & 255},${n & 255}`;
    };

    // ---------- results ----------
    function showResults() {
      if (!race || !player) return;
      const res = race.results();
      const place = res.findIndex((r) => r.car.player) + 1;
      roundOver(place === 1, save.diff);
      friends.playing(false);
      if (place === 1) friends.score(++wins);
      const t = TRACKS[save.track];
      const b = (save.best[t.id] ||= {});
      let rec = '';
      if (!b.time || player.finishTime < b.time) { if (b.time) rec = '<div class="td-rec">NEW RECORD!</div>'; b.time = player.finishTime; }
      if (player.bestLap && (!b.lap || player.bestLap < b.lap)) b.lap = player.bestLap;
      if (!b.place || place < b.place) b.place = place;
      store(save);
      recordStat('thunder-drift', 'Races');
      if (place === 1) recordStat('thunder-drift', 'Wins');
      const big = place === 1 ? 'YOU WIN!' : place <= 3 ? `${ord(place)} PLACE!` : `${ord(place)} place`;
      over.hidden = false;
      over.innerHTML = `<div class="td-card td-res">
        <div class="td-trophy">${TROPHY[place] || '🏁'}</div>
        <h2 class="${place === 1 ? 'td-gold' : ''}">${big}</h2>
        ${rec}
        <ol>${res.map((r, i) => `<li class="${r.car.player ? 'me' : ''}"><span class="td-pos">${i + 1}</span><i style="background:${r.car.color}"></i><b>${r.car.name}</b><em>${r.guessed ? `+${(r.time - res[0].time).toFixed(1)}s` : fmt(r.time)}</em></li>`).join('')}</ol>
        <p class="td-small">Your best lap: ${fmt(player.bestLap)}</p>
        <button class="td-go" data-o="again">Race again</button>
        <div class="td-row"><button class="td-btn" data-o="next">Next track ▶</button><button class="td-btn" data-o="menu">Menu</button></div>
      </div>`;
      if (place === 1) confetti(160);
    }
    function confetti(n: number) {
      if (!view || !player) return;
      const cols = ['#ff4d5a', '#ffd23f', '#3fa7ff', '#4fe08a', '#b56bff', '#ffffff'];
      for (let k = 0; k < 6; k++) view.burst(player.x + (Math.random() - 0.5) * 16, player.y + 6 + Math.random() * 4, player.z + (Math.random() - 0.5) * 16, cols[k % cols.length], n / 6, 18);
    }

    // ---------- events ----------
    function handleEvents() {
      if (!race || !view || !player) return;
      for (const e of race.events) {
        const me = e.car.player;
        const near = Math.hypot(e.car.x - player.x, e.car.z - player.z) < 60;
        switch (e.kind) {
          case 'wall':
            if (near) view.burst(e.x!, e.car.y + 0.6, e.z!, '#ffcf6a', Math.min(20, 4 + (e.power ?? 0)), 8);
            if (me) { sfx('wall', e.power); view.shake = Math.min(0.6, 0.1 + (e.power ?? 0) * 0.03); }
            break;
          case 'bump':
            if (near) { view.burst(e.x!, e.car.y + 0.8, e.z!, '#ffffff', 12, 9); sfx('bump', e.power); }
            if (me) view.shake = Math.min(0.5, 0.15 + (e.power ?? 0) * 0.03);
            break;
          case 'land':
            if (near) view.burst(e.car.x, e.car.y + 0.3, e.car.z, tr.def.theme === 'snow' ? '#ffffff' : '#c8b8a0', 14, 6, false);
            if (me) { sfx('land', e.power); view.shake = 0.45; }
            break;
          case 'pad':
            if (me) { sfx('boost'); say('BOOST!', 'td-m-boost', 0.8); }
            break;
          case 'miniturbo':
            if (me) {
              sfx(e.power === 3 ? 'turbo3' : e.power === 2 ? 'turbo2' : 'turbo1');
              say(['', 'TURBO!', 'SUPER TURBO!', 'ULTRA TURBO!!'][e.power ?? 1], `td-m-t${e.power}`, 1);
              view.burst(e.car.x, e.car.y + 0.6, e.car.z, DRIFT_COLORS[e.power ?? 1], 24, 10);
            }
            break;
          case 'driftLvl':
            if (me) sfx('charge', e.power);
            break;
          case 'coin':
            if (me) {
              sfx('coin');
              gameEvent('coin', 1);
              view.burst(e.x!, e.car.y + 1.2, e.z!, '#ffd23a', 10, 5);
              if (advanced() && race.charge > 0 && race.charge < race.boltCost) say(`⚡ ${race.charge}/${race.boltCost}`, 'td-m-boost', 0.6);
            }
            break;
          case 'lap':
            if (me) offerCards(e.car.lap === LAPS ? 'Final lap!' : `Lap ${e.car.lap}!`, CARDS);
            if (me) { sfx('lap'); say(e.car.lap === LAPS ? 'FINAL LAP!' : `LAP ${e.car.lap}`, 'td-m-lap', 1.6); }
            break;
          case 'zap':
            for (let h = 0; h < 7; h++) view.burst(e.car.x + (Math.random() - 0.5) * 1.5, e.car.y + 1 + h * 1.6, e.car.z + (Math.random() - 0.5) * 1.5, h % 2 ? '#ffffff' : '#7ad8ff', 8, 4);
            if (me || near) sfx('bump', 12);
            if (me) view.shake = 0.6;
            else gameEvent('ko', 1);
            say(me ? '⚡ ZAPPED!' : `⚡ Zapped ${e.car.name.split(' ')[1]}!`, 'td-m-boost', 1.2);
            break;
          case 'warn':
            sfx('charge', 3);
            say('👑⚡ Lightning is coming! DRIFT!', 'td-m-t3', 1.4);
            break;
          case 'charge':
            say('🛡️ Dodged it!', 'td-m-t1', 1);
            break;
          case 'finish':
            if (me) {
              const pl = e.car.place;
              say(pl === 1 ? '🏁 1st! 🏁' : `🏁 ${ord(pl)}`, 'td-m-lap', 2.5);
              sfx(pl <= 3 ? 'win' : 'lose');
              if (pl === 1) confetti(120);
              finishT = 2.6;
            }
            break;
        }
      }
      race.events.length = 0;
    }

    // ---------- loop ----------
    function resize() {
      const w = wrap.clientWidth || 800, h = wrap.clientHeight || 600;
      view?.resize(w, h);
      const pr = Math.min(window.devicePixelRatio || 1, 1.5);
      lines.width = Math.round(w * pr);
      lines.height = Math.round(h * pr);
    }
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    let last = performance.now();
    let acc = 0;
    let raf = 0;
    const STEP = 1 / 120;
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      let dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!view || !race || !player) return;
      if (phase === 'menu') {
        menuT += dt;
        view.updateCars(race, dt, -1);
        view.updateCamera(player, dt, 'orbit', menuT);
        view.render(dt);
        drawLines(dt);
        return;
      }
      if (paused && !friendCars.size) { dt = 0; } // with friends, the race goes on
      acc += dt;
      moveFriends();
      const inp = auto && race.time >= 0 ? race.autoDrive(player) : readInput();
      player.braking = inp.brake;
      while (acc >= STEP) {
        acc -= STEP;
        const before = race.time;
        race.step(STEP, inp);
        // Rocket start: gas pressed in the last half second before GO.
        if (before < 0 && race.time >= 0 && !started) {
          started = true;
          if (inp.gas && gasDownAt > -0.7) {
            player.boostT = 1.2;
            player.boostLvl = 2;
            sfx('turbo2');
            say('ROCKET START!', 'td-m-t2', 1.2);
          }
        }
      }
      shareCar();
      handleEvents();
      // Countdown
      if (race.time < 0) {
        const n = Math.ceil(-race.time);
        if (n <= 3 && n !== lastBeep) {
          lastBeep = n;
          sfx('beep');
          say(String(n), 'td-m-count', 0.9);
        }
        view.updateCamera(player, dt, 'intro', (race.time + 3.5) / 3);
      } else {
        if (lastBeep !== 0) {
          lastBeep = 0;
          sfx('go');
          say('GO!', 'td-m-go', 0.9);
        }
        view.updateCamera(player, dt, 'chase', race.time);
      }
      view.updateCars(race, dt, race.time);
      view.render(dt);
      drawLines(dt);
      if (!paused) {
        const scr = player.drift !== 0 && !player.air ? 1 : Math.min(1, Math.max(0, Math.abs(player.slip) - 4) / 8);
        engineSet(Math.max(0, player.speed) / 62, inp.gas, scr, player.boostT > 0 || player.nitroOn);
      }
      updateHud();
      drawMap();
      if (msgTimer > 0) {
        msgTimer -= dt;
        if (msgTimer <= 0) msgEl.innerHTML = '';
      }
      if (finishT > 0) {
        finishT -= dt;
        if (finishT <= 0 && !finishShown) {
          finishShown = true;
          phase = 'done';
          engineOff();
          musicOff();
          showResults();
        }
      }
    }
    newRace(true);
    showTitle();
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      friends.close();
      ro.disconnect();
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', blur);
      stopAll();
      view?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      root.innerHTML = '';
    };
  },
};

export default game;
