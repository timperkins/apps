// Smashtropolis: be a giant monster, flatten the city, grow bigger and fight off the army.
// Menus, HUD and controls live here. The world (city, monster, army, effects) is in game.ts.
import './style.css';
import type { GameModule } from '../types';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { recordBest, recordStat } from '../../hub/account';
import { CITIES, World, type Input } from './game';
import { MONSTERS, portrait } from './monsters';
import { isMuted, play, setMuted, unlockAudio } from './audio';

const GAME_ID = 'smashtropolis';
const SAVE_KEY = 'smashtropolis-save-v1';

interface Save { unlocked: number; best: Record<string, number>; monster: string; city: string }

function load(): Save {
  const d: Save = { unlocked: 1, best: {}, monster: MONSTERS[0].id, city: CITIES[0].id };
  try {
    return { ...d, ...(JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') as Partial<Save>) };
  } catch {
    return d;
  }
}
function store(s: Save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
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
    play('tap');
    fn();
  });
}

const SPECIAL_KEY_HINT = 'L or Shift';

const mount: GameModule['mount'] = (root, { onExit }) => {
  if (!hasWebGL2()) return showNo3D(root, 'Smashtropolis', onExit);
  const save = load();
  const wrap = el('div', 'st');
  root.appendChild(wrap);
  const touch = matchMedia('(pointer: coarse)').matches;

  let world: World | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let hud: HTMLElement | null = null;
  let raf = 0;
  let last = 0;
  let paused = false;
  let endShown = false;
  const keys = new Set<string>();
  const edge = { punch: false, stomp: false, special: false };
  const stick = { x: 0, y: 0, id: -1, ox: 0, oy: 0 };
  let dragTurn = 0;

  // ---------- menu ----------
  function showMenu() {
    stopGame();
    wrap.innerHTML = '';
    const m = el('div', 'st-menu');
    const city = CITIES.find((c) => c.id === save.city) ?? CITIES[0];
    m.innerHTML = `
      <div class="st-top"><button class="st-icon st-exit">← Games</button><button class="st-icon st-mute">${isMuted() ? '🔇' : '🔊'}</button></div>
      <h1 class="st-logo">SMASH<b>TROPOLIS</b><span>GIANT MONSTER RAMPAGE</span></h1>
      <p class="st-sub">Be a giant monster! Flatten the city, grow bigger and bigger, and smash the army when it fights back.</p>
      <h2>Pick your monster</h2>
      <div class="st-monsters">${MONSTERS.map((d) => `
        <button class="st-card ${d.id === save.monster ? 'on' : ''}" data-m="${d.id}" style="--c:${d.color}">
          <div class="st-pic">${portrait(d.id)}</div><b>${d.name}</b>
        </button>`).join('')}</div>
      <div class="st-info"></div>
      <h2>Pick a city</h2>
      <div class="st-cities">${CITIES.map((c, i) => {
        const locked = i >= save.unlocked;
        return `<button class="st-city ${c.id === city.id && !locked ? 'on' : ''} ${locked ? 'locked' : ''}" data-c="${c.id}" style="--sky:${c.sky};--g:${c.ground}">
          <div class="st-skyline">${skyline(c.night)}</div>
          <b>${locked ? '🔒 ' : ''}${c.name}</b>
          <small>${locked ? `Smash ${CITIES[i - 1].name} first` : c.blurb}</small>
          ${save.best[c.id] ? `<em>Best: ${save.best[c.id].toLocaleString()}</em>` : ''}
        </button>`;
      }).join('')}</div>
      <button class="st-go">SMASH!</button>
      <div class="st-help">${touch
        ? '<b>Move</b> with the stick · <b>PUNCH</b> · <b>STOMP</b> · <b>SPECIAL</b> when the rage bar is full · drag the screen to turn the camera'
        : `<b>WASD / arrows</b> move · <b>J</b> or <b>click</b> punch · <b>K</b> or <b>Space</b> stomp · <b>${SPECIAL_KEY_HINT}</b> or <b>right-click</b> special · <b>Q / E</b> turn camera · <b>P</b> pause`}
        <br>Smash buildings to grow. Little buildings get squashed just by walking into them! Eat 🍩 donuts to heal.</div>`;
    wrap.appendChild(m);
    const info = m.querySelector<HTMLElement>('.st-info')!;
    const showInfo = () => {
      const d = MONSTERS.find((x) => x.id === save.monster) ?? MONSTERS[0];
      const bar = (v: number) => `<span class="st-bar"><i style="width:${Math.round(v * 100)}%"></i></span>`;
      info.innerHTML = `<b>${d.name}</b><p>${d.blurb}</p><p class="st-special">⭐ ${d.special}</p>
        <div class="st-stats"><span>Health</span>${bar(d.hp / 140)}<span>Speed</span>${bar(d.speed / 1.3)}<span>Power</span>${bar(d.power / 1.35)}</div>`;
    };
    showInfo();
    m.querySelectorAll<HTMLElement>('[data-m]').forEach((b) => tap(b, () => {
      save.monster = b.dataset.m!;
      store(save);
      m.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('on', x === b));
      showInfo();
    }));
    m.querySelectorAll<HTMLElement>('[data-c]').forEach((b, i) => tap(b, () => {
      if (i >= save.unlocked) return;
      save.city = b.dataset.c!;
      store(save);
      m.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === b));
    }));
    tap(m.querySelector('.st-exit')!, onExit);
    const mute = m.querySelector<HTMLElement>('.st-mute')!;
    tap(mute, () => { setMuted(!isMuted()); mute.textContent = isMuted() ? '🔇' : '🔊'; });
    tap(m.querySelector('.st-go')!, startGame);
  }

  function skyline(night: boolean) {
    let s = '<svg viewBox="0 0 120 40" preserveAspectRatio="none">';
    let x = 0;
    while (x < 120) {
      const w = 8 + ((x * 7) % 9), h = 10 + ((x * 13) % 26);
      s += `<rect x="${x}" y="${40 - h}" width="${w}" height="${h}" fill="${night ? '#2a2f50' : 'rgba(0,0,0,.25)'}"/>`;
      if (night) for (let wy = 40 - h + 3; wy < 38; wy += 5) s += `<rect x="${x + 2}" y="${wy}" width="2" height="2" fill="#ffe39a"/>`;
      x += w + 1;
    }
    return s + '</svg>';
  }

  // ---------- playing ----------
  function startGame() {
    stopGame();
    wrap.innerHTML = '';
    unlockAudio();
    const city = CITIES.find((c) => c.id === save.city) ?? CITIES[0];
    const def = MONSTERS.find((d) => d.id === save.monster) ?? MONSTERS[0];
    canvas = el('canvas', 'st-canvas');
    wrap.appendChild(canvas);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', onCanvasDown);
    world = new World(canvas, city, def, touch);
    // handy for play-testing in a dev build
    if (import.meta.env.DEV) (window as unknown as { __st: World }).__st = world;
    hud = el('div', 'st-hud');
    hud.innerHTML = `
      <div class="st-left">
        <div class="st-meter"><span>❤️</span><div class="st-track"><i class="st-hp"></i></div></div>
        <div class="st-meter"><span>🔥</span><div class="st-track rage"><i class="st-rage"></i></div></div>
        <div class="st-size">SIZE <b>1</b></div>
      </div>
      <div class="st-mid">
        <div class="st-city-name">${city.name}</div>
        <div class="st-track wide"><i class="st-dest"></i><s style="left:${city.goal * 100}%"></s></div>
        <div class="st-dest-text"></div>
        <div class="st-alert"></div>
        <div class="st-boss" hidden><span>MEGA MECH</span><div class="st-track wide boss"><i class="st-boss-hp"></i></div></div>
      </div>
      <div class="st-right">
        <div class="st-score">0</div>
        <div class="st-combo"></div>
        <div class="st-btns"><button class="st-icon st-mute">${isMuted() ? '🔇' : '🔊'}</button><button class="st-icon st-pause">⏸</button></div>
      </div>
      <div class="st-ready" hidden>⭐ SPECIAL READY! ${touch ? 'Tap SPECIAL' : `Press ${SPECIAL_KEY_HINT}`} ⭐</div>
      <div class="st-banner"></div>
      <div class="st-pops"></div>
      ${touch ? `<div class="st-stick"><div class="st-knob"></div></div>
        <div class="st-touch-btns">
          <button class="st-tb sp" data-b="special">⭐<small>SPECIAL</small></button>
          <button class="st-tb st" data-b="stomp">🦶<small>STOMP</small></button>
          <button class="st-tb pu" data-b="punch">👊<small>PUNCH</small></button>
        </div>` : ''}`;
    wrap.appendChild(hud);
    const mute = hud.querySelector<HTMLElement>('.st-mute')!;
    tap(mute, () => { setMuted(!isMuted()); mute.textContent = isMuted() ? '🔇' : '🔊'; });
    tap(hud.querySelector('.st-pause')!, () => setPaused(true));
    if (touch) setupTouch(hud);
    paused = false;
    endShown = false;
    banner(`SMASH ${city.name.toUpperCase()}!`, '#ffe066');
    onResize();
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function stopGame() {
    cancelAnimationFrame(raf);
    raf = 0;
    world?.dispose();
    world = null;
    canvas = null;
    hud = null;
  }

  let bannerT = 0;
  function banner(text: string, color: string) {
    const b = hud?.querySelector<HTMLElement>('.st-banner');
    if (!b) return;
    b.textContent = text;
    b.style.color = color;
    b.classList.remove('show');
    void b.offsetWidth;
    b.classList.add('show');
    bannerT = 2.2;
  }

  function popup(x: number, y: number, z: number, text: string, color: string, big?: boolean) {
    if (!world || !hud || !canvas) return;
    const pops = hud.querySelector<HTMLElement>('.st-pops')!;
    if (pops.childElementCount > 24) pops.firstElementChild?.remove();
    const p = world.project(x, y, z, canvas.clientWidth, canvas.clientHeight);
    if (!p) return;
    const d = el('div', `st-pop${big ? ' big' : ''}`, text);
    d.style.left = `${p.x}px`;
    d.style.top = `${p.y}px`;
    d.style.color = color;
    pops.appendChild(d);
    setTimeout(() => d.remove(), 1100);
  }

  function input(): Input {
    let mx = 0, mz = 0, turn = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) mz += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) mz -= 1;
    if (keys.has('KeyQ')) turn -= 1;
    if (keys.has('KeyE')) turn += 1;
    if (stick.id >= 0) { mx = stick.x; mz = -stick.y; }
    turn += dragTurn;
    dragTurn = 0;
    const i: Input = {
      mx, mz, turn,
      punch: edge.punch || keys.has('KeyJ'),
      stomp: edge.stomp || keys.has('KeyK') || keys.has('Space'),
      special: edge.special || keys.has('KeyL') || keys.has('ShiftLeft') || keys.has('ShiftRight'),
    };
    edge.punch = edge.stomp = edge.special = false;
    return i;
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!world || paused) return;
    world.update(dt, input());
    for (const e of world.events) {
      if (e.k === 'pop') popup(e.x, e.y, e.z, e.text, e.color, e.big);
      else if (e.k === 'banner') banner(e.text, e.color);
      else if (e.k === 'grow') banner(e.level >= 5 ? 'MAXIMUM SIZE!!!' : `MEGA GROWTH! SIZE ${e.level}`, '#7aff8a');
      else if (e.k === 'alert') banner(e.level === 2 ? '🚁 HELICOPTERS INCOMING!' : e.level === 4 ? '✈️ JETS INCOMING!' : `🚨 ARMY ALERT ${'★'.repeat(e.level)}`, '#ff8a6a');
      else if (e.k === 'win' || e.k === 'lose') setTimeout(() => showEnd(), e.k === 'win' ? 1800 : 1500);
    }
    world.events.length = 0;
    if (bannerT > 0) bannerT -= dt;
    drawHud();
  }

  function drawHud() {
    if (!world || !hud) return;
    const w = world;
    const q = <T extends HTMLElement>(s: string) => hud!.querySelector<T>(s)!;
    q('.st-hp').style.width = `${(w.hp / w.maxHp) * 100}%`;
    q('.st-hp').classList.toggle('low', w.hp < w.maxHp * 0.3);
    q('.st-rage').style.width = `${w.rage}%`;
    q('.st-rage').classList.toggle('full', w.rage >= 100);
    q('.st-ready').hidden = w.rage < 100 || w.over;
    q('.st-size b').textContent = String(w.level + 1);
    const f = w.destroyedFrac;
    q('.st-dest').style.width = `${Math.min(100, f * 100)}%`;
    q('.st-dest').classList.toggle('done', f >= w.city.goal);
    q('.st-dest-text').textContent = `${Math.floor(f * 100)}% smashed · goal ${Math.round(w.city.goal * 100)}%${w.city.boss && f >= w.city.goal && w.boss?.state !== 'dead' ? ' · beat the MECH!' : ''}`;
    q('.st-alert').textContent = '★'.repeat(w.alert) + '☆'.repeat(5 - w.alert);
    q('.st-score').textContent = w.score.toLocaleString();
    const mult = Math.min(10, 1 + Math.floor(w.combo / 4));
    q('.st-combo').textContent = w.combo >= 3 ? `COMBO ${w.combo}${mult > 1 ? ` · ×${mult}` : ''}` : '';
    const boss = q('.st-boss');
    boss.hidden = !w.boss || w.boss.state === 'dead';
    if (w.boss) q('.st-boss-hp').style.width = `${Math.max(0, w.boss.hp / w.boss.max) * 100}%`;
    if (touch) q('.st-tb.sp').classList.toggle('ready', w.rage >= 100);
  }

  function setPaused(p: boolean) {
    if (!world || world.over) return;
    paused = p;
    wrap.querySelector('.st-overlay')?.remove();
    if (!p) { last = performance.now(); return; }
    const o = el('div', 'st-overlay', `<div class="st-box"><h2>Paused</h2>
      <button data-a="go">▶ Keep smashing</button><button data-a="again">↻ Start over</button><button data-a="menu">☰ Menu</button></div>`);
    wrap.appendChild(o);
    tap(o.querySelector('[data-a=go]')!, () => setPaused(false));
    tap(o.querySelector('[data-a=again]')!, startGame);
    tap(o.querySelector('[data-a=menu]')!, showMenu);
  }

  function showEnd() {
    if (!world || endShown) return;
    endShown = true;
    const w = world;
    const idx = CITIES.indexOf(w.city);
    const prevBest = save.best[w.city.id] ?? 0;
    const newBest = w.score > prevBest;
    if (newBest) save.best[w.city.id] = w.score;
    let unlockedNow = '';
    if (w.won && idx + 1 < CITIES.length && save.unlocked <= idx + 1) {
      save.unlocked = idx + 2;
      save.city = CITIES[idx + 1].id;
      unlockedNow = CITIES[idx + 1].name;
    }
    store(save);
    recordBest(GAME_ID, 'Best score', w.score);
    recordStat(GAME_ID, 'Buildings flattened', w.kills.buildings);
    recordStat(GAME_ID, 'Army smashed', w.kills.tanks + w.kills.helis);
    if (w.won) recordStat(GAME_ID, 'Cities smashed', 1);
    const next = w.won && idx + 1 < CITIES.length ? CITIES[idx + 1] : null;
    const o = el('div', 'st-overlay', `<div class="st-box ${w.won ? 'win' : 'lose'}">
      <h2>${w.won ? (idx === CITIES.length - 1 ? '👑 KING OF ALL MONSTERS! 👑' : `${w.city.name.toUpperCase()} SMASHED!`) : '💫 KNOCKED OUT!'}</h2>
      <p>${w.won ? 'The city is flat and the army ran away. ROAAAR!' : 'The army got you this time. Grow bigger faster and grab 🍩 donuts!'}</p>
      <div class="st-end-score">${w.score.toLocaleString()}${newBest ? '<em>NEW BEST!</em>' : ''}</div>
      <div class="st-end-stats"><span>🏢 ${w.kills.buildings} buildings</span><span>🛡️ ${w.kills.tanks} tanks</span><span>🚁 ${w.kills.helis} helicopters</span><span>📏 size ${w.level + 1}</span><span>⏱ ${Math.floor(w.time / 60)}:${String(Math.floor(w.time % 60)).padStart(2, '0')}</span></div>
      ${unlockedNow ? `<p class="st-unlock">🔓 New city unlocked: <b>${unlockedNow}</b></p>` : ''}
      ${next ? '<button data-a="next">Next city ▶</button>' : ''}
      <button data-a="again">↻ ${w.won ? 'Smash it again' : 'Try again'}</button><button data-a="menu">☰ Menu</button></div>`);
    wrap.appendChild(o);
    o.querySelector<HTMLElement>('[data-a=next]') && tap(o.querySelector('[data-a=next]')!, () => { save.city = next!.id; store(save); startGame(); });
    tap(o.querySelector('[data-a=again]')!, startGame);
    tap(o.querySelector('[data-a=menu]')!, showMenu);
  }

  // ---------- controls ----------
  function onKey(e: KeyboardEvent, down: boolean) {
    if (!world) return;
    if (down && (e.code === 'KeyP' || e.code === 'Escape')) { setPaused(!paused); e.preventDefault(); return; }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (down) {
      if (e.repeat) return;
      keys.add(e.code);
      if (e.code === 'KeyJ') edge.punch = true;
      if (e.code === 'KeyK' || e.code === 'Space') edge.stomp = true;
      if (e.code === 'KeyL' || e.code.startsWith('Shift')) edge.special = true;
    } else keys.delete(e.code);
  }
  const kd = (e: KeyboardEvent) => onKey(e, true);
  const ku = (e: KeyboardEvent) => onKey(e, false);
  const blur = () => keys.clear();
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  window.addEventListener('blur', blur);

  function onCanvasDown(e: PointerEvent) {
    unlockAudio();
    if (e.pointerType === 'mouse') {
      if (e.button === 0) edge.punch = true;
      if (e.button === 2) edge.special = true;
      return;
    }
    // touch on the open screen: drag to turn the camera
    const id = e.pointerId;
    let lx = e.clientX;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      dragTurn -= (ev.clientX - lx) * 0.25;
      lx = ev.clientX;
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  function setupTouch(h: HTMLElement) {
    const base = h.querySelector<HTMLElement>('.st-stick')!;
    const knob = h.querySelector<HTMLElement>('.st-knob')!;
    const R = 50;
    base.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      unlockAudio();
      stick.id = e.pointerId;
      const r = base.getBoundingClientRect();
      stick.ox = r.left + r.width / 2;
      stick.oy = r.top + r.height / 2;
      base.setPointerCapture(e.pointerId);
      moveStick(e);
    });
    const moveStick = (e: PointerEvent) => {
      if (e.pointerId !== stick.id) return;
      let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy;
      const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      stick.x = dx / R;
      stick.y = dy / R;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    base.addEventListener('pointermove', moveStick);
    const end = (e: PointerEvent) => {
      if (e.pointerId !== stick.id) return;
      stick.id = -1;
      stick.x = stick.y = 0;
      knob.style.transform = '';
    };
    base.addEventListener('pointerup', end);
    base.addEventListener('pointercancel', end);
    h.querySelectorAll<HTMLElement>('[data-b]').forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        unlockAudio();
        const k = b.dataset.b as 'punch' | 'stomp' | 'special';
        edge[k] = true;
        b.classList.add('down');
      });
      const up = () => b.classList.remove('down');
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
    });
  }

  function onResize() {
    if (!world || !canvas) return;
    world.resize(wrap.clientWidth, wrap.clientHeight);
  }
  const ro = new ResizeObserver(onResize);
  ro.observe(wrap);
  const vis = () => { if (document.hidden && world && !world.over && !paused) setPaused(true); };
  document.addEventListener('visibilitychange', vis);

  showMenu();

  return () => {
    stopGame();
    ro.disconnect();
    window.removeEventListener('keydown', kd);
    window.removeEventListener('keyup', ku);
    window.removeEventListener('blur', blur);
    document.removeEventListener('visibilitychange', vis);
    wrap.remove();
  };
};

const mod: GameModule = { mount };
export default mod;
