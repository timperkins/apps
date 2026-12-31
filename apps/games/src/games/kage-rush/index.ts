// Kage Rush: an endless ninja runner across the rooftops. Jump, slide, dash, wall-run and slash,
// fill your Ki for Shadow Mode, and spend coins in the Dojo on upgrades and outfits.
import { resetPerks } from '../../hub/mods/state';
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { takeBoost } from '../../hub/boosts';
import { isMuted, play, setMuted, setSfx, startMusic, stopMusic, unlockAudio } from './audio';
import { SKINS, UPGRADES, type UpgradeId } from './data';
import { H, PX_PER_M, Run, type Hint } from './game';
import { draw, drawNinja } from './render';
import { nameTag, together } from '../../net/together';

const SAVE_KEY = 'kage-rush-save-v1';
const GAME_ID = 'kage-rush';
/** Playing with friends, every this many enemies you beat charge up their Shadow Mode a bit. */
const HELP_EVERY = 6;
/** What friends see of you. `m` is what you are doing: 1 slide, 2 in the air, 4 wall, 8 dash, 16 slash. */
interface Seen { x: number; y: number; ph: number; fl: number; vy: number; m: number; s: string }

interface Save {
  coins: number;
  best: number;
  runs: number;
  up: Record<UpgradeId, number>;
  skins: string[];
  skin: string;
}

function loadSave(): Save {
  const base: Save = {
    coins: 0,
    best: 0,
    runs: 0,
    up: { dash: 0, hearts: 0, magnet: 0, ki: 0, jump: 0, luck: 0, shield: 0 },
    skins: ['shadow'],
    skin: 'shadow',
  };
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') as Partial<Save> | null;
    if (!s) return base;
    return { ...base, ...s, up: { ...base.up, ...(s.up ?? {}) }, skins: s.skins?.length ? s.skins : base.skins };
  } catch {
    return base;
  }
}
function writeSave(s: Save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    /* private mode */
  }
}

const HINTS: Record<Hint, string> = {
  jump: 'Spikes! Jump over them (Space, ↑ or the JUMP button). Jump again in the air for a double jump.',
  slide: 'Laser gate! Slide under it (↓ / S / tap SLIDE).',
  wall: 'Wall run! Run into walls to run straight up them. Press jump to kick higher.',
  slash: 'Enemy ninja! Slash it (J / F / tap SLASH), dash through it, or stomp on its head. Slash shuriken to send them back!',
  gap: 'Gap ahead! Jump, double jump, or air-dash (Shift / → / tap DASH) across.',
  fever: 'Your Ki is full! Press E (or tap 🔥) for SHADOW MODE: super speed and nothing can hurt you.',
};

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="kr">
      <canvas class="kr-canvas"></canvas>
      <div class="kr-top">
        <button data-b="pause" title="Pause" hidden><b class="kr-pause">II</b></button>
        <button data-b="mute" title="Sound"></button>
        <button data-b="exit" title="Back to games">✕</button>
      </div>
      <div class="kr-banner"></div>
      <div class="kr-hint" hidden></div>
      <div class="kr-touch" hidden>
        <div class="kr-touch-l">
          <button data-t="slide">SLIDE<small>↓</small></button>
          <button data-t="dash">DASH<small>💨</small></button>
        </div>
        <div class="kr-touch-r">
          <button data-t="fever" class="kr-fever" hidden>🔥</button>
          <button data-t="slash">SLASH<small>⚔️</small></button>
          <button data-t="jump" class="kr-jump">JUMP<small>↑</small></button>
        </div>
      </div>
      <div class="kr-overlay"></div>
    </div>`;
    const wrap = root.querySelector<HTMLElement>('.kr')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.kr-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const overlay = root.querySelector<HTMLElement>('.kr-overlay')!;
    const banner = root.querySelector<HTMLElement>('.kr-banner')!;
    const hintEl = root.querySelector<HTMLElement>('.kr-hint')!;
    const touch = root.querySelector<HTMLElement>('.kr-touch')!;
    const feverBtn = root.querySelector<HTMLElement>('[data-t="fever"]')!;
    const muteBtn = root.querySelector<HTMLButtonElement>('[data-b="mute"]')!;
    const pauseBtn = root.querySelector<HTMLButtonElement>('[data-b="pause"]')!;

    let save = loadSave();
    let mode: 'title' | 'play' | 'paused' | 'over' = 'title';
    let run: Run = makeDemo();
    let scale = 1;
    let W = 800;
    let raf = 0;
    let last = performance.now();
    let hintTimer = 0;
    let bannerTimer = 0;
    let isTouch = matchMedia('(pointer: coarse)').matches;

    const skin = () => SKINS.find((s) => s.id === save.skin) ?? SKINS[0];

    // Friends run over the same rooftops. When nobody is running yet, one player's start starts everyone.
    let helped = 0;
    const friends = together<Seen>(root, { game: GAME_ID, unit: ' m' });
    friends.listen('go', () => { if (mode === 'title' || mode === 'over') startRun(); });
    friends.listen('ki', (from) => {
      if (mode !== 'play' || run.over || run.p.feverT > 0) return;
      run.p.ki = Math.min(1, run.p.ki + 0.2);
      showBanner('+ KI', `from ${from.name}`);
    });
    function drawFriends(c: CanvasRenderingContext2D) {
      let row = 0;
      for (const o of friends.others()) {
        const v = o.view;
        if (!v) continue;
        if (v.x > run.camX - 40 && v.x < run.camX + W + 40) {
          c.save();
          c.globalAlpha = 0.6;
          const m = v.m;
          drawNinja(c, v.x, v.y, v.ph, { slide: !!(m & 1), air: !!(m & 2), wall: !!(m & 4), dash: !!(m & 8), slash: m & 16 ? 0.1 : 0, slashDir: 0, flip: v.fl, vy: v.vy }, SKINS.find((s) => s.id === v.s) ?? SKINS[0]);
          c.restore();
          nameTag(c, o, v.x, v.y - 64, 13);
        } else {
          const d = Math.round((v.x - run.p.x) / PX_PER_M), right = d > 0;
          nameTag(c, { name: `${right ? '' : '◀ '}${o.name} ${Math.abs(d)} m${right ? ' ▶' : ''}`, color: o.color }, run.camX + (right ? W - 70 : 70), run.camY + H * 0.3 + row++ * 20, 13);
        }
      }
    }

    function makeDemo() {
      setSfx(false);
      const r = new Run({ dash: 3, hearts: 0, magnet: 0, ki: 0, jump: 1, luck: 0, shield: 0 }, false, {});
      r.p.hearts = 9999;
      r.p.maxHearts = 0;
      return r;
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = wrap.clientWidth || window.innerWidth;
      const h = wrap.clientHeight || window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      scale = canvas.height / H;
      W = canvas.width / scale;
      run.W = W;
    }
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();

    function updateMute() {
      muteBtn.textContent = isMuted() ? '🔇' : '🔊';
    }
    updateMute();

    function showBanner(text: string, sub = '') {
      banner.innerHTML = `<b>${text}</b>${sub ? `<small>${sub}</small>` : ''}`;
      banner.classList.remove('show');
      void banner.offsetWidth;
      banner.classList.add('show');
      window.clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => banner.classList.remove('show'), 2200);
    }
    function showHint(h: Hint) {
      hintEl.textContent = HINTS[h];
      hintEl.hidden = false;
      window.clearTimeout(hintTimer);
      hintTimer = window.setTimeout(() => (hintEl.hidden = true), 4500);
    }

    // ---------- screens ----------
    function titleScreen() {
      mode = 'title';
      stopMusic();
      run = makeDemo();
      run.W = W;
      touch.hidden = true;
      pauseBtn.hidden = true;
      hintEl.hidden = true;
      overlay.className = 'kr-overlay kr-title';
      overlay.innerHTML = `
        <div class="kr-logo"><span class="kr-kanji">影</span><h1>KAGE<br>RUSH</h1></div>
        <p class="kr-sub">The endless shadow ninja run</p>
        <div class="kr-rotate">📱↻ Turn your phone sideways to see further ahead!</div>
        <div class="kr-stats"><span>🏆 Best <b>${save.best} m</b></span><span>🪙 <b>${save.coins}</b></span></div>
        <button class="kr-btn kr-go" data-a="play">▶ RUN!</button>
        <div class="kr-row">
          <button class="kr-btn kr-alt" data-a="dojo">⛩ Dojo</button>
          <button class="kr-btn kr-alt" data-a="how">❔ How to play</button>
        </div>`;
    }

    function howScreen() {
      overlay.className = 'kr-overlay kr-panel-wrap';
      overlay.innerHTML = `
        <div class="kr-panel">
          <h2>How to play</h2>
          <table class="kr-keys">
            <tr><td><kbd>Space</kbd> <kbd>↑</kbd> <kbd>W</kbd></td><td>Jump (press again in the air to double jump)</td></tr>
            <tr><td><kbd>↓</kbd> <kbd>S</kbd></td><td>Slide under lasers. In the air: ground slam!</td></tr>
            <tr><td><kbd>Shift</kbd> <kbd>→</kbd> <kbd>D</kbd></td><td>Dash: zoom forward through enemies, crates and gaps</td></tr>
            <tr><td><kbd>J</kbd> <kbd>F</kbd> <kbd>K</kbd></td><td>Katana slash: cut enemies and crates, send shuriken back</td></tr>
            <tr><td><kbd>E</kbd></td><td>Shadow Mode when your Ki bar is full</td></tr>
            <tr><td><kbd>P</kbd> <kbd>Esc</kbd></td><td>Pause</td></tr>
          </table>
          <ul class="kr-tips">
            <li>🧱 Run into a wall and you run right up it.</li>
            <li>🥷 Stomp enemies by landing on their heads.</li>
            <li>🔥 Kills, coins and wall runs fill your Ki. Shadow Mode makes you super fast, you can't get hurt and you run on air.</li>
            <li>🪝 Fall in a gap? Your grappling hook saves you, but it costs a heart.</li>
            <li>👹 Big Oni need 3 slashes. A dash or ground slam is quicker!</li>
            <li>📱 On phones, use the buttons, or swipe: tap to jump, swipe down to slide, swipe right to dash.</li>
          </ul>
          <button class="kr-btn kr-go" data-a="back">Got it!</button>
        </div>`;
    }

    function dojoScreen(tab: 'up' | 'skins' = 'up') {
      overlay.className = 'kr-overlay kr-panel-wrap';
      const items =
        tab === 'up'
          ? UPGRADES.map((u) => {
              const lvl = save.up[u.id];
              const maxed = lvl >= u.costs.length;
              const cost = u.costs[lvl];
              const pips = u.costs.map((_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
              return `<div class="kr-item">
                <div class="kr-icon">${u.icon}</div>
                <div class="kr-info"><b>${u.name}</b><span>${u.desc(lvl)}</span><div class="kr-pips">${pips}</div></div>
                ${maxed ? '<button class="kr-buy" disabled>MAX</button>' : `<button class="kr-buy" data-up="${u.id}" ${save.coins < cost ? 'disabled' : ''}>🪙 ${cost}</button>`}
              </div>`;
            }).join('')
          : SKINS.map((s) => {
              const owned = save.skins.includes(s.id);
              const on = save.skin === s.id;
              const scarf = s.scarf === 'rainbow' ? 'linear-gradient(90deg,#f44,#fd4,#4f6,#4df,#a4f)' : s.scarf;
              return `<div class="kr-item${on ? ' on' : ''}">
                <div class="kr-swatch" style="--b:${s.body};--t:${s.trim};--s:${scarf};--e:${s.eye};--k:${s.skin}"><i></i><u></u><em></em></div>
                <div class="kr-info"><b>${s.name}</b><span>${owned ? (on ? 'Wearing it' : 'Yours') : 'Outfit'}</span></div>
                ${on ? '<button class="kr-buy" disabled>✔</button>' : owned ? `<button class="kr-buy" data-wear="${s.id}">Wear</button>` : `<button class="kr-buy" data-skin="${s.id}" ${save.coins < s.cost ? 'disabled' : ''}>🪙 ${s.cost}</button>`}
              </div>`;
            }).join('');
      overlay.innerHTML = `
        <div class="kr-panel kr-dojo">
          <h2>⛩ The Dojo <span class="kr-coins">🪙 ${save.coins}</span></h2>
          <div class="kr-tabs">
            <button data-tab="up" class="${tab === 'up' ? 'on' : ''}">Upgrades</button>
            <button data-tab="skins" class="${tab === 'skins' ? 'on' : ''}">Outfits</button>
          </div>
          <div class="kr-list">${items}</div>
          <div class="kr-row">
            <button class="kr-btn kr-alt" data-a="back">◀ Back</button>
            <button class="kr-btn kr-go small" data-a="play">▶ RUN!</button>
          </div>
        </div>`;
      overlay.dataset.tab = tab;
    }

    function pauseScreen() {
      mode = 'paused';
      stopMusic();
      overlay.className = 'kr-overlay kr-panel-wrap';
      overlay.innerHTML = `
        <div class="kr-panel kr-small">
          <h2>Paused</h2>
          <p>${run.meters} m · 🪙 ${run.coinsGot}</p>
          <button class="kr-btn kr-go" data-a="resume">▶ Keep running</button>
          <button class="kr-btn kr-alt" data-a="quit">Give up</button>
        </div>`;
    }

    function overScreen() {
      mode = 'over';
      friends.playing(false);
      stopMusic();
      touch.hidden = true;
      pauseBtn.hidden = true;
      const m = run.meters;
      const newBest = m > save.best;
      save.coins += run.coinsGot;
      save.best = Math.max(save.best, m);
      save.runs++;
      writeSave(save);
      recordBest(GAME_ID, 'Best distance (m)', m);
      recordBest(GAME_ID, 'Most kills in a run', run.kills);
      recordStat(GAME_ID, 'Runs');
      recordStat(GAME_ID, 'Coins collected', run.coinsGot);
      overlay.className = 'kr-overlay kr-panel-wrap kr-delay';
      overlay.innerHTML = `
        <div class="kr-panel kr-small">
          <h2>${newBest ? '🏆 NEW BEST!' : 'Run over'}</h2>
          <div class="kr-big">${m} m</div>
          <div class="kr-results">
            <span>🪙 +${run.coinsGot}</span>
            <span>⚔️ ${run.kills} defeated</span>
            <span>Best ${save.best} m</span>
          </div>
          <button class="kr-btn kr-go" data-a="play">▶ Run again</button>
          <div class="kr-row">
            <button class="kr-btn kr-alt" data-a="dojo">⛩ Dojo (🪙 ${save.coins})</button>
            <button class="kr-btn kr-alt" data-a="menu">Menu</button>
          </div>
        </div>`;
    }

    function startRun() {
      unlockAudio();
      setSfx(true);
      mode = 'play';
      if (!friends.others().some((o) => o.playing)) friends.send('go');
      friends.playing(true);
      helped = 0;
      overlay.className = 'kr-overlay';
      overlay.innerHTML = '';
      run = new Run({ ...save.up }, save.runs < 3, {
        onHint: showHint,
        onZone: (name) => showBanner(name, 'New zone!'),
        onOver: () => window.setTimeout(() => mode === 'play' && overScreen(), 1100),
      }, friends.seed());
      run.live = true;
      resetPerks();
      run.p.jumpsLeft = run.maxJumps();
      if (takeBoost('life')) { run.p.maxHearts += 2; run.p.hearts += 2; }
      run.W = W;
      touch.hidden = !isTouch;
      pauseBtn.hidden = false;
      startMusic();
      play('zone');
      showBanner('Neon City', 'GO!');
    }

    // ---------- buttons ----------
    overlay.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest<HTMLElement>('button');
      if (!b) return;
      unlockAudio();
      setSfx(true);
      const a = b.dataset.a;
      if (a) play('click');
      if (a === 'play') startRun();
      else if (a === 'dojo') dojoScreen();
      else if (a === 'how') howScreen();
      else if (a === 'back' || a === 'menu') titleScreen();
      else if (a === 'resume') {
        mode = 'play';
        overlay.className = 'kr-overlay';
        overlay.innerHTML = '';
        startMusic();
      } else if (a === 'quit') {
        run.over = true;
        overScreen();
      } else if (b.dataset.tab) {
        play('click');
        dojoScreen(b.dataset.tab as 'up' | 'skins');
      } else if (b.dataset.up) {
        const u = UPGRADES.find((x) => x.id === b.dataset.up)!;
        const cost = u.costs[save.up[u.id]];
        if (cost !== undefined && save.coins >= cost) {
          save.coins -= cost;
          save.up[u.id]++;
          writeSave(save);
          play('buy');
          dojoScreen('up');
        }
      } else if (b.dataset.skin) {
        const s = SKINS.find((x) => x.id === b.dataset.skin)!;
        if (save.coins >= s.cost) {
          save.coins -= s.cost;
          save.skins.push(s.id);
          save.skin = s.id;
          writeSave(save);
          play('buy');
          dojoScreen('skins');
        }
      } else if (b.dataset.wear) {
        save.skin = b.dataset.wear;
        writeSave(save);
        play('click');
        dojoScreen('skins');
      }
      if (mode === 'title' && overlay.classList.contains('kr-title')) setSfx(false);
    });

    root.querySelector('.kr-top')!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.dataset.b === 'mute') {
        unlockAudio();
        setMuted(!isMuted());
        updateMute();
      } else if (b.dataset.b === 'pause') {
        if (mode === 'play') pauseScreen();
      } else if (b.dataset.b === 'exit') onExit();
    });

    function act(a: string) {
      if (mode !== 'play') return;
      if (a === 'jump') run.jump();
      else if (a === 'slide') run.slide();
      else if (a === 'dash') run.dash();
      else if (a === 'slash') run.slash();
      else if (a === 'fever') run.fever();
    }

    touch.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-t]');
      if (!b) return;
      e.preventDefault();
      unlockAudio();
      b.classList.add('down');
      act(b.dataset.t!);
    });
    const unpress = (e: Event) => (e.target as HTMLElement).closest('[data-t]')?.classList.remove('down');
    touch.addEventListener('pointerup', unpress);
    touch.addEventListener('pointercancel', unpress);
    touch.addEventListener('pointerleave', unpress, true);

    // swipe / tap on the canvas
    let swipe: { x: number; y: number; t: number; id: number } | null = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && !isTouch) {
        isTouch = true;
        if (mode === 'play') touch.hidden = false;
      }
      swipe = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!swipe || swipe.id !== e.pointerId) return;
      const dx = e.clientX - swipe.x;
      const dy = e.clientY - swipe.y;
      swipe = null;
      if (mode !== 'play') return;
      const dist = Math.hypot(dx, dy);
      if (dist < 24) {
        if (e.pointerType === 'mouse') run.slash();
        else run.jump();
      } else if (Math.abs(dy) > Math.abs(dx)) {
        if (dy > 0) run.slide();
        else run.jump();
      } else if (dx > 0) run.dash();
      else run.slash();
    });

    const onKey = (e: KeyboardEvent) => {
      const k = e.key;
      if (mode === 'title' && (k === 'Enter' || k === ' ')) {
        e.preventDefault();
        startRun();
        return;
      }
      if (mode === 'over' && k === 'Enter' && !overlay.classList.contains('kr-delay-on')) {
        startRun();
        return;
      }
      if (mode === 'paused' && (k === 'p' || k === 'P' || k === 'Escape')) {
        e.preventDefault();
        mode = 'play';
        overlay.className = 'kr-overlay';
        overlay.innerHTML = '';
        startMusic();
        return;
      }
      if (mode !== 'play') return;
      if (e.repeat) {
        if (k === 'ArrowDown' || k === 's' || k === 'S') run.slide();
        e.preventDefault();
        return;
      }
      switch (k) {
        case ' ':
        case 'ArrowUp':
        case 'w':
        case 'W':
          run.jump();
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          run.slide();
          break;
        case 'Shift':
        case 'ArrowRight':
        case 'd':
        case 'D':
        case 'l':
        case 'L':
          run.dash();
          break;
        case 'j':
        case 'J':
        case 'f':
        case 'F':
        case 'k':
        case 'K':
          run.slash();
          break;
        case 'e':
        case 'E':
        case 'q':
        case 'Q':
          run.fever();
          break;
        case 'p':
        case 'P':
        case 'Escape':
          pauseScreen();
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);

    const onBlur = () => {
      if (mode === 'play') pauseScreen();
    };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onBlur);

    // ---------- demo autopilot for the title screen ----------
    function autopilot() {
      const p = run.p;
      const ahead = run.speed * 0.32;
      const plats = run.solids.filter((s) => s.kind === 'plat');
      const under = plats.find((s) => s.x <= p.x + 13 && s.x + s.w >= p.x - 13);
      const next = plats.find((s) => s.x > p.x + 13);
      if (p.onGround && under && under.x + under.w - p.x < ahead * 0.6) run.jump();
      if (!p.onGround && !p.wall && p.vy > 100 && next && next.x - p.x < 240 && p.y > next.y - 10) run.jump();
      if (!p.onGround && !under && next && next.x - p.x > 260 && p.vy > 200) run.dash();
      for (const f of run.foes) {
        const dx = f.x - p.x;
        if (dx < 0 || dx > 160) continue;
        if (f.kind === 'laser' && dx < 120 && p.onGround) run.slide();
        else if (f.kind === 'spikes' && dx < 90 && p.onGround) run.jump();
        else if (f.kind !== 'laser' && f.kind !== 'spikes' && dx < 110) run.slash();
      }
      for (const s of run.solids) {
        if (s.kind === 'crate' && !s.broken && s.x - p.x > 0 && s.x - p.x < 100) run.slash();
      }
      p.inv = 1;
    }

    // ---------- loop ----------
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (mode === 'title') {
        autopilot();
        run.update(dt);
        if (run.over) run = makeDemo();
        run.W = W;
      } else if (mode === 'play' || mode === 'over') {
        run.update(dt);
        const canFever = run.p.ki >= 1 && run.p.feverT <= 0;
        if (mode === 'play') {
          const p = run.p;
          friends.score(run.meters);
          if (!run.over) friends.share({ x: Math.round(p.x), y: Math.round(p.y), ph: +p.runPhase.toFixed(1), fl: +p.flip.toFixed(1), vy: Math.round(p.vy), s: save.skin, m: (p.slideT > 0 ? 1 : 0) + (!p.onGround && !p.wall ? 2 : 0) + (p.wall ? 4 : 0) + (p.dashT > 0 ? 8 : 0) + (p.slashT > 0 ? 16 : 0) });
          if (friends.count > 1 && run.kills >= helped + HELP_EVERY) { helped = run.kills; friends.send('ki'); }
        }
        if (feverBtn.hidden === canFever) feverBtn.hidden = !canFever;
      }
      draw(run, { ctx, scale, W, skin: skin(), demo: mode === 'title', friends: mode === 'title' ? undefined : drawFriends });
      if (import.meta.env.DEV) (window as unknown as { __kr?: Run }).__kr = run; // for play-testing
    }
    titleScreen();
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      friends.close();
      stopMusic();
      setSfx(true);
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onBlur);
      window.clearTimeout(hintTimer);
      window.clearTimeout(bannerTimer);
      root.innerHTML = '';
    };
  },
};

export default game;
