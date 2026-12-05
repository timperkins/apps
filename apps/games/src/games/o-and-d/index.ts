// O&D: a town where stealers try to take your money. Cops jail the ones they see hurt you,
// you can break one out of jail to help you, or get a job as a cop and work your way up to a tank.
// From Tim's handwritten page. Original code and art, all drawn in code.
import './style.css';
import type { GameModule } from '../types';
import * as D from './data';
import { Game, freshSave, type Input, type Save } from './sim';
import { draw } from './render';
import { recordBest, recordStat } from '../../hub/account';

function loadSave(): Save {
  try {
    const raw = localStorage.getItem(D.SAVE_KEY);
    if (raw) return { ...freshSave(), ...(JSON.parse(raw) as Partial<Save>) };
  } catch { /* ignore */ }
  return freshSave();
}

function fmt(sec: number) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ── tiny Web Audio sounds ──
let actx: AudioContext | null = null;
function beep(freqs: number[], dur = 0.08, type: OscillatorType = 'square', vol = 0.06) {
  try {
    actx ??= new AudioContext();
    if (actx.state === 'suspended') void actx.resume();
    let t = actx.currentTime;
    for (const f of freqs) {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(actx.destination);
      o.start(t); o.stop(t + dur);
      t += dur * 0.8;
    }
  } catch { /* no audio */ }
}
const SOUNDS: Record<string, () => void> = {
  coin: () => beep([988, 1319], 0.06, 'square', 0.04),
  hurt: () => beep([220, 150], 0.12, 'sawtooth', 0.06),
  catch: () => beep([523, 659, 784, 1047], 0.08),
  whistle: () => beep([2100, 2400, 2100], 0.07, 'sine', 0.05),
  reward: () => beep([523, 659, 784, 1047, 1319], 0.12, 'triangle', 0.08),
  shoot: () => beep([180, 90], 0.1, 'sawtooth', 0.07),
  alarm: () => beep([880, 660, 880, 660], 0.15, 'square', 0.05),
  free: () => beep([392, 523, 659], 0.12, 'triangle', 0.07),
  pop: () => beep([600], 0.06, 'triangle', 0.05),
  job: () => beep([440, 554, 659], 0.1, 'triangle', 0.07),
};

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'O&D';
    root.innerHTML = `
      <div class="od">
        <canvas class="od-canvas"></canvas>
        <div class="od-hud">
          <div class="od-pill od-money"></div>
          <div class="od-pill od-hearts"></div>
          <div class="od-pill od-job" hidden></div>
          <div class="od-pill od-chase" hidden></div>
          <div class="od-pill od-buddy" hidden></div>
        </div>
        <div class="od-top">
          <button data-b="help" title="How to play">?</button>
          <button data-b="exit" title="Back to games">✕</button>
        </div>
        <div class="od-hint" hidden></div>
        <div class="od-toasts"></div>
        <div class="od-pad">
          <div class="od-stick"><div class="od-knob"></div></div>
          <div class="od-btns">
            <button data-k="action">Grab</button>
            <button data-k="interact">E</button>
            <button data-k="tank">🛡️</button>
            <button data-k="mask">😷</button>
            <button data-k="run">Run</button>
          </div>
        </div>
        <div class="od-overlay"></div>
      </div>`;
    const el = root.querySelector<HTMLDivElement>('.od')!;
    const canvas = el.querySelector<HTMLCanvasElement>('.od-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const overlay = $('.od-overlay');
    const toasts = $('.od-toasts');

    const save = loadSave();
    const g = new Game(save);
    let paused = true;
    let raf = 0;
    let last = performance.now();
    let saveT = 0;
    let lastMoney = save.money;
    let lastCatches = save.catches;

    // ── input ──
    const keys = new Set<string>();
    const pressed = { action: false, interact: false, tank: false, mask: false };
    const touch = { mx: 0, my: 0, run: false, id: -1, ox: 0, oy: 0 };
    const onKey = (e: KeyboardEvent, down: boolean) => {
      const k = e.key.toLowerCase();
      if (down && !e.repeat) {
        if (k === ' ' ) pressed.action = true;
        if (k === 'e' || k === 'enter') pressed.interact = true;
        if (k === 't') pressed.tank = true;
        if (k === 'm') pressed.mask = true;
        if (k === 'escape') { if (paused) resume(); else pause(); }
      }
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      if (down) keys.add(k); else keys.delete(k);
    };
    const kd = (e: KeyboardEvent) => onKey(e, true);
    const ku = (e: KeyboardEvent) => onKey(e, false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    const blur = () => keys.clear();
    window.addEventListener('blur', blur);

    const stick = $('.od-stick'), knob = $('.od-knob');
    const stickMove = (x: number, y: number) => {
      let dx = x - touch.ox, dy = y - touch.oy;
      const d = Math.hypot(dx, dy), max = 46;
      if (d > max) { dx = dx / d * max; dy = dy / d * max; }
      touch.mx = dx / max; touch.my = dy / max;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    stick.addEventListener('pointerdown', (e) => {
      const r = stick.getBoundingClientRect();
      touch.id = e.pointerId; touch.ox = r.left + r.width / 2; touch.oy = r.top + r.height / 2;
      stick.setPointerCapture(e.pointerId);
      stickMove(e.clientX, e.clientY);
    });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === touch.id) stickMove(e.clientX, e.clientY); });
    const stickUp = (e: PointerEvent) => {
      if (e.pointerId !== touch.id) return;
      touch.id = -1; touch.mx = 0; touch.my = 0; knob.style.transform = '';
    };
    stick.addEventListener('pointerup', stickUp);
    stick.addEventListener('pointercancel', stickUp);
    el.querySelectorAll<HTMLButtonElement>('.od-btns button').forEach((b) => {
      const k = b.dataset.k!;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (k === 'run') { touch.run = !touch.run; b.classList.toggle('on', touch.run); return; }
        pressed[k as keyof typeof pressed] = true;
      });
    });

    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-b]');
      if (!b) return;
      const a = b.dataset.b;
      if (a === 'exit') onExit();
      else if (a === 'help') pause();
      else if (a === 'play') resume();
      else if (a === 'reset') {
        if (b.dataset.sure) {
          localStorage.removeItem(D.SAVE_KEY);
          Object.assign(save, freshSave());
          g.player.onDuty = false; g.player.inTank = false;
          g.world.gateOpen = false;
          showMenu();
        } else { b.dataset.sure = '1'; b.textContent = 'Tap again to start over'; }
      }
    });

    function readInput(): Input {
      let mx = touch.mx, my = touch.my;
      if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
      if (keys.has('d') || keys.has('arrowright')) mx += 1;
      if (keys.has('w') || keys.has('arrowup')) my -= 1;
      if (keys.has('s') || keys.has('arrowdown')) my += 1;
      const l = Math.hypot(mx, my);
      if (l > 1) { mx /= l; my /= l; }
      const inp: Input = { mx, my, run: keys.has('shift') || touch.run, ...pressed };
      pressed.action = pressed.interact = pressed.tank = pressed.mask = false;
      return inp;
    }

    // ── menus ──
    function showMenu() {
      paused = true;
      const next = g.nextReward();
      const ratio = save.duty > 0 ? Math.round((save.active / save.duty) * 100) : 0;
      overlay.hidden = false;
      overlay.innerHTML = `
        <div class="od-card">
          <h1>O&amp;D</h1>
          <p class="od-sub">Stealers want your money. Cops are on your side… mostly.</p>
          <ul class="od-how">
            <li>🪙 Walk around town and pick up coins.</li>
            <li>🦹 Stealers sneak up, hurt you and grab some of your money. If a cop <b>sees</b> it, they chase the stealer and send them to <b>jail</b>, and you get your money back.</li>
            <li>🏁 Behind the jail is the <b>breakout course</b>. Touch all 6 flags without getting caught in a searchlight and you break someone out of jail. They'll help you, but the cops will chase you!</li>
            <li>👮 Get a job as a <b>cop</b> at the Police Station. Catch stealers (Space / Grab) for money. Keep busy and the cops will go from <i>"Keep working or else!"</i> to <i>"Great job, you will be a great cop!"</i></li>
            <li>⏱️ Every 5 minutes of cop work: a striped t-shirt, then glasses, hat and a mask, then a <b>tank</b>. But then the stealers get 2x more smart and harder, and you can go farther.</li>
          </ul>
          ${save.everCop ? `<p class="od-progress">Cop work: <b>${fmt(save.active)}</b> active (${ratio}% of your time on duty) · ${save.catches} caught${next ? ` · next: ${next.name} at ${fmt(next.at)}` : ' · you have everything!'}</p>` : ''}
          <p class="od-keys">WASD / arrows move · Shift run · Space grab (fire in the tank) · E use · T tank · M mask · Esc pause</p>
          <div class="od-row">
            <button class="od-btn" data-b="play">${g.time > 0 ? 'Keep playing' : 'Play'}</button>
            <button class="od-btn alt" data-b="exit">Back to games</button>
          </div>
          ${save.everCop || save.money > 20 ? '<button class="od-link" data-b="reset">Start over</button>' : ''}
        </div>`;
    }
    function pause() {
      if (paused) return;
      showMenu();
    }
    function resume() {
      paused = false;
      overlay.hidden = true;
      last = performance.now();
      beep([1], 0.001, 'sine', 0.0001); // unlock audio on a tap
    }

    function toast(text: string, big = false) {
      const t = document.createElement('div');
      t.className = 'od-toast' + (big ? ' big' : '');
      t.textContent = text;
      toasts.appendChild(t);
      while (toasts.children.length > 3) toasts.firstElementChild?.remove();
      setTimeout(() => t.remove(), big ? 5200 : 3200);
    }

    // ── HUD ──
    const hudMoney = $('.od-money'), hudHearts = $('.od-hearts'), hudJob = $('.od-job'), hudChase = $('.od-chase'), hudBuddy = $('.od-buddy'), hint = $('.od-hint');
    const tankBtn = el.querySelector<HTMLButtonElement>('[data-k="tank"]')!, maskBtn = el.querySelector<HTMLButtonElement>('[data-k="mask"]')!;
    const grabBtn = el.querySelector<HTMLButtonElement>('[data-k="action"]')!;
    function hud() {
      const pl = g.player;
      hudMoney.textContent = `💵 $${save.money}`;
      hudHearts.textContent = '❤️'.repeat(pl.hearts) + '🖤'.repeat(D.MAX_HEARTS - pl.hearts);
      hudJob.hidden = !pl.onDuty;
      if (pl.onDuty) {
        const next = g.nextReward();
        const active = g.isActive();
        hudJob.innerHTML = `👮 Cop ${active ? '<span class="on">working</span>' : '<span class="off">idle</span>'} · ${fmt(save.active)}${next ? ` <span class="bar"><i style="width:${Math.round(next.frac * 100)}%"></i></span> ${next.name}` : ' · Tank cop!'}`;
      }
      hudChase.hidden = g.copsChase <= 0;
      if (g.copsChase > 0) hudChase.textContent = `🚨 Cops chasing you! ${Math.ceil(g.copsChase)}s`;
      const b = g.buddy;
      hudBuddy.hidden = !b;
      if (b) hudBuddy.textContent = `🤝 ${b.name}`;
      const h = g.hint();
      hint.hidden = !h;
      if (h) hint.textContent = h;
      tankBtn.hidden = !save.tank;
      maskBtn.hidden = !save.gear;
      grabBtn.textContent = pl.inTank ? 'Fire' : 'Grab';
    }

    function resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(el.clientWidth * dpr);
      canvas.height = Math.round(el.clientHeight * dpr);
    }
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    function persist() {
      try { localStorage.setItem(D.SAVE_KEY, JSON.stringify(save)); } catch { /* ignore */ }
      if (save.catches > lastCatches) { recordStat('o-and-d', 'Stealers caught', save.catches - lastCatches); lastCatches = save.catches; }
      if (save.money > lastMoney) { recordBest('o-and-d', 'Most money', save.money); }
      lastMoney = save.money;
      recordBest('o-and-d', 'Cop minutes', Math.floor(save.active / 60));
    }

    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!paused) {
        g.step(dt, readInput());
        for (const ev of g.events) {
          if (ev.type === 'toast') toast(ev.text, ev.big);
          else SOUNDS[ev.name]?.();
        }
        g.events.length = 0;
        saveT += dt;
        if (saveT > 5) { saveT = 0; persist(); }
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      draw(ctx, g, el.clientWidth, el.clientHeight, dpr);
      hud();
    }

    showMenu();
    raf = requestAnimationFrame(frame);
    const onHide = () => { if (document.hidden) { persist(); pause(); } };
    document.addEventListener('visibilitychange', onHide);

    return () => {
      g.endShift();
      persist();
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', onHide);
      root.innerHTML = '';
    };
  },
};

export default game;
