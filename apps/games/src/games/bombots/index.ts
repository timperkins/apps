// Bombots: Tower Toppler. Fire little robot bots out of a cannon to knock down towers and pop the
// grumpy Grumblins hiding inside. 32 levels over 4 worlds, real physics (planck.js), 5 kinds of bot.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { nameTag, together } from '../../net/together';
import { closeAudio, isMuted, play, setMuted, startMusic, stopMusic, unlockAudio } from './audio';
import { BOT_INFO, LEVELS, WORLDS, type BotKind } from './levels';
import { gameEvent, modOn, offerCards, perk, resetPerks } from '../../hub/mods/state';
import { takeBoost } from '../../hub/boosts';
import { roundOver } from '../../hub/ocoins';
import { CANNON, CARDS, MAX_PULL, launchVelocity, Sim } from './sim';
import { Renderer, type Camera } from './render';

const SAVE_KEY = 'bombots-progress-v1';
const DT = 1 / 60;
const PER_WORLD = 8;

interface Progress {
  stars: number[]; // per level, 0 = not cleared
  best: number[];
  /** Levels you were let past without beating them, after three misses in a row. */
  skipped?: number[];
}
/** What friends see of you: your level and the bot that is flying (`n` counts your shots). */
interface Seen { l: number; n: number; k: string; x: number; y: number; r: number; a: number }

function loadProgress(): Progress {
  try {
    const p = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') as Partial<Progress>;
    return { stars: p.stars ?? [], best: p.best ?? [], skipped: p.skipped ?? [] };
  } catch {
    return { stars: [], best: [] };
  }
}
function saveProgress(p: Progress) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}
const totalStars = (p: Progress) => p.stars.reduce((a, b) => a + (b || 0), 0);
const unlocked = (p: Progress, i: number) => i === 0 || (p.stars[i - 1] ?? 0) > 0 || !!p.skipped?.includes(i - 1);
const SKIP_AFTER = 3;

type Screen = 'title' | 'select' | 'play' | 'won' | 'lost';

const game: GameModule = {
  mount(root, { onExit }) {
    resetPerks();
    root.innerHTML = `
    <div class="bb">
      <canvas class="bb-canvas"></canvas>
      <div class="bb-hud" hidden>
        <div class="bb-level"><b></b><span></span></div>
        <div class="bb-score">0</div>
      </div>
      <div class="bb-top">
        <button data-b="restart" title="Restart (R)" hidden>↻</button>
        <button data-b="menu" title="Levels (Esc)" hidden>☰</button>
        <button data-b="mute" title="Sound"></button>
        <button data-b="exit" title="Back to games">✕</button>
      </div>
      <div class="bb-queue" hidden></div>
      <div class="bb-hint" hidden></div>
      <div class="bb-tip" hidden></div>
      <div class="bb-screen"></div>
    </div>`;
    const canvas = root.querySelector<HTMLCanvasElement>('.bb-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const hud = root.querySelector<HTMLElement>('.bb-hud')!;
    const levelEl = hud.querySelector<HTMLElement>('.bb-level b')!;
    const levelName = hud.querySelector<HTMLElement>('.bb-level span')!;
    const scoreEl = hud.querySelector<HTMLElement>('.bb-score')!;
    const queueEl = root.querySelector<HTMLElement>('.bb-queue')!;
    const hintEl = root.querySelector<HTMLElement>('.bb-hint')!;
    const tipEl = root.querySelector<HTMLElement>('.bb-tip')!;
    const screenEl = root.querySelector<HTMLElement>('.bb-screen')!;
    const btn = (b: string) => root.querySelector<HTMLButtonElement>(`[data-b="${b}"]`)!;
    const muteBtn = btn('mute');
    const restartBtn = btn('restart');
    const menuBtn = btn('menu');

    const R = new Renderer(ctx);
    let progress = loadProgress();
    let screen: Screen = 'title';
    let levelIdx = 0;
    let sim: Sim | null = null;
    let demo = false; // title screen attract mode
    let demoTimer = 0;
    let selWorld = 0;
    let cam: Camera = { x: -2, s: 30, W: 800, H: 600, groundY: 500 };
    let camTarget = -2;
    let camMode: 'home' | 'follow' | 'free' | 'intro' = 'home';
    let introT = 0;
    let aiming: { id: number; dx: number; dy: number; power: number; dots: { x: number; y: number }[] } | null = null;
    let panning: { id: number; sx: number; camX: number } | null = null;
    let endTimer = 0;
    let shownScore = 0;
    let slowmo = 0;
    let shotEndT = 0;
    let stopped = false;
    let raf = 0;
    let lastT = performance.now();
    let acc = 0;
    let lastStretch = 0;

    const showMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
    showMute();

    // ---------- friends ----------
    // Everybody topples their own tower. Friends' bots fly across your screen while they are on the same level, and
    // clearing a level sends a spare bot to every friend who is still busy with one.
    let banked = 0;
    const friends = together<Seen>(root, {
      game: 'bombots',
      mix: (a, b, f) => (a.l !== b.l || a.n !== b.n ? b : { ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }),
    });
    friends.listen<{ l: number }>('won', (from, d) => {
      if (screen === 'play' && sim && !demo && sim.goosLeft() > 0) {
        const kinds = sim.level.bots;
        sim.queue.push(kinds[Math.floor(Math.random() * kinds.length)]);
        renderQueue();
        friends.say(`${from.name} beat level ${(Number(d?.l) || 0) + 1} and sent you a spare bot! 🤖`);
      } else friends.say(`${from.name} beat level ${(Number(d?.l) || 0) + 1}! 💥`);
    });
    function shareBot() {
      if (!sim || demo || screen !== 'play') return;
      const b = sim.bots[sim.bots.length - 1], p = b?.body.getPosition();
      friends.score(banked + sim.score);
      friends.share({ l: levelIdx, n: sim.shotsFired, k: b?.bot ?? '', x: p ? +p.x.toFixed(2) : 0, y: p ? +p.y.toFixed(2) : 0, r: b ? +b.r.toFixed(2) : 0, a: b ? +b.body.getAngle().toFixed(2) : 0 });
    }
    function drawFriends() {
      if (screen !== 'play' || demo) return;
      for (const o of friends.others()) {
        const v = o.view;
        if (!v || v.l !== levelIdx || !(v.k in BOT_INFO)) continue;
        const x = (v.x - cam.x) * cam.s, y = cam.groundY - v.y * cam.s;
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.translate(x, y);
        ctx.rotate(-v.a);
        R.drawBot(v.k as BotKind, v.r * cam.s, v.a, false, false);
        ctx.restore();
        nameTag(ctx, o, x, y - v.r * cam.s - 6, 12);
      }
    }

    // ---------- sizing ----------
    let dpr = 1;
    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = root.clientWidth || window.innerWidth;
      const H = root.clientHeight || window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      const width = sim ? sim.level.width : 40;
      // fit the whole level across when we can; on tall phones zoom in and pan instead
      const s = Math.max(Math.min(W / Math.min(width + 3, 34), H / 13), Math.min(H / 26, W / 20));
      cam = { ...cam, W, H, s, groundY: H * 0.86 };
      clampCam();
    }
    const viewW = () => cam.W / cam.s;
    const minCam = () => -2.5;
    const maxCam = () => Math.max(minCam(), (sim ? sim.level.width : 40) + 1 - viewW());
    function clampCam() {
      cam.x = Math.max(minCam(), Math.min(maxCam(), cam.x));
    }
    const ro = new ResizeObserver(resize);
    ro.observe(root);
    resize();

    // ---------- screens ----------
    function setScreen(s: Screen) {
      screen = s;
      if (s === 'title' || s === 'select') friends.playing(false);
      const playing = s === 'play' || s === 'won' || s === 'lost';
      hud.hidden = !playing;
      queueEl.hidden = !playing;
      restartBtn.hidden = !playing;
      menuBtn.hidden = !playing;
      if (s !== 'play') {
        hintEl.hidden = true;
        tipEl.hidden = true;
      }
    }

    function showTitle() {
      setScreen('title');
      startDemo();
      const stars = totalStars(progress);
      screenEl.innerHTML = `
        <div class="bb-title">
          <div class="bb-logo"><span>B</span><span>O</span><span>M</span><span>B</span><span>O</span><span>T</span><span>S</span></div>
          <div class="bb-sub">TOWER TOPPLER</div>
          <button class="bb-play" data-a="play">▶ PLAY</button>
          <div class="bb-stars-total">⭐ ${stars} / ${LEVELS.length * 3}</div>
          <div class="bb-how">Drag back from the cannon, let go to fire. Tap while a bot flies to use its power!</div>
        </div>`;
    }

    function showSelect() {
      stopDemo();
      setScreen('select');
      sim = null;
      R.reset();
      const stars = totalStars(progress);
      const tabs = WORLDS.map(
        (w, i) => `<button class="bb-tab ${i === selWorld ? 'on' : ''}" data-w="${i}" style="--c:${w.sky[0]}">${w.name}</button>`,
      ).join('');
      let cells = '';
      for (let k = 0; k < PER_WORLD; k++) {
        const i = selWorld * PER_WORLD + k;
        const lv = LEVELS[i];
        if (!lv) break;
        const open = unlocked(progress, i);
        const st = progress.stars[i] ?? 0;
        cells += `<button class="bb-cell ${open ? '' : 'locked'}" data-l="${i}" ${open ? '' : 'disabled'}>
          <b>${open ? i + 1 : '🔒'}</b>
          <span class="bb-cell-name">${open ? lv.name : '???'}</span>
          <span class="bb-cell-stars">${[0, 1, 2].map((n) => `<i class="${n < st ? 'on' : ''}">★</i>`).join('')}</span>
        </button>`;
      }
      const w = WORLDS[selWorld];
      screenEl.innerHTML = `
        <div class="bb-select" style="--sky1:${w.sky[0]};--sky2:${w.sky[1]}">
          <div class="bb-select-head">
            <button class="bb-back" data-a="title">‹</button>
            <h2>Pick a level</h2>
            <div class="bb-stars-total">⭐ ${stars} / ${LEVELS.length * 3}</div>
          </div>
          <div class="bb-tabs">${tabs}</div>
          ${w.gravity ? '<div class="bb-note">🌙 Low gravity on the moon!</div>' : ''}
          <div class="bb-grid">${cells}</div>
        </div>`;
    }

    function starsFor(used: number, par: number) {
      return used <= par ? 3 : used <= par + 1 ? 2 : 1;
    }

    function showWon() {
      if (!sim) return;
      roundOver(true);
      setScreen('won');
      const used = sim.shotsFired;
      const left = sim.queue.length;
      const bonus = left * 10000;
      sim.score += bonus;
      banked += sim.score;
      friends.score(banked);
      friends.send('won', { l: levelIdx });
      sim.scoring = false;
      const stars = starsFor(used, sim.level.par);
      const firstClear = !(progress.stars[levelIdx] > 0);
      const prevStars = progress.stars[levelIdx] ?? 0;
      const isBest = sim.score > (progress.best[levelIdx] ?? 0);
      progress.stars[levelIdx] = Math.max(prevStars, stars);
      progress.best[levelIdx] = Math.max(progress.best[levelIdx] ?? 0, sim.score);
      saveProgress(progress);
      recordBest('bombots', 'Total stars', totalStars(progress));
      recordBest('bombots', 'Highest level', levelIdx + 1);
      if (firstClear) recordStat('bombots', 'Levels cleared');
      play('win');
      const hasNext = levelIdx + 1 < LEVELS.length;
      if (hasNext) setTimeout(() => { if (!stopped && screen === 'won') offerCards('Level clear!', CARDS); }, 1500);
      screenEl.innerHTML = `
        <div class="bb-panel bb-win">
          <h2>${levelIdx + 1 === LEVELS.length ? 'YOU BEAT BOMBOTS!' : 'LEVEL CLEAR!'}</h2>
          <div class="bb-big-stars">${[0, 1, 2].map((n) => `<i data-s="${n}">★</i>`).join('')}</div>
          <div class="bb-result">
            <div>Score <b>${sim.score.toLocaleString()}</b>${isBest ? ' <em>NEW BEST!</em>' : ''}</div>
            ${bonus ? `<div class="bb-bonus">+${bonus.toLocaleString()} for ${left} bot${left > 1 ? 's' : ''} left</div>` : ''}
            <div class="bb-par">${stars < 3 ? `Win with ${sim.level.par} bot${sim.level.par > 1 ? 's' : ''} or fewer for 3 stars` : 'PERFECT!'}</div>
          </div>
          <div class="bb-row">
            <button data-a="select" class="bb-btn alt">☰</button>
            <button data-a="retry" class="bb-btn alt">↻</button>
            ${hasNext ? '<button data-a="next" class="bb-btn">NEXT ▶</button>' : '<button data-a="select" class="bb-btn">LEVELS</button>'}
          </div>
        </div>`;
      // stars pop in one by one
      for (let n = 0; n < stars; n++) {
        setTimeout(() => {
          if (stopped || screen !== 'won') return;
          screenEl.querySelector(`[data-s="${n}"]`)?.classList.add('on');
          play('star', 1 + n * 0.25);
        }, 450 + n * 380);
      }
    }

    let misses = 0, missedOn = -1;
    function showLost() {
      roundOver(false);
      if (missedOn !== levelIdx) { missedOn = levelIdx; misses = 0; }
      misses++;
      const canSkip = misses >= SKIP_AFTER && levelIdx + 1 < LEVELS.length && !unlocked(progress, levelIdx + 1);
      setScreen('lost');
      if (sim) sim.scoring = false;
      play('lose');
      const left = sim?.goosLeft() ?? 0;
      screenEl.innerHTML = `
        <div class="bb-panel bb-lose">
          <h2>OUT OF BOTS!</h2>
          <div class="bb-sad">${left} Grumblin${left > 1 ? 's' : ''} still giggling at you 😤</div>
          <div class="bb-row">
            <button data-a="select" class="bb-btn alt">☰</button>
            <button data-a="retry" class="bb-btn">TRY AGAIN ↻</button>
          </div>
          ${canSkip ? '<div class="bb-row"><button data-a="skip" class="bb-btn alt">SKIP THIS ONE ⏭</button></div>' : ''}
        </div>`;
    }

    // ---------- levels ----------
    function startLevel(i: number) {
      stopDemo();
      levelIdx = i;
      friends.playing(true);
      const lv = LEVELS[i];
      sim = new Sim(lv, true);
      if (takeBoost('ammo')) sim.queue.push(sim.queue[0], sim.queue[sim.queue.length - 1]);
      R.reset();
      setScreen('play');
      screenEl.innerHTML = '';
      resize();
      levelEl.textContent = `${i + 1}`;
      levelName.textContent = lv.name;
      shownScore = 0;
      endTimer = 0;
      slowmo = 0;
      aiming = null;
      panning = null;
      // fly over the tower first, then come back to the cannon
      if (maxCam() > minCam() + 1) {
        cam.x = maxCam();
        camMode = 'intro';
        introT = 0;
      } else {
        cam.x = minCam();
        camMode = 'home';
      }
      renderQueue();
      if (lv.tip) {
        tipEl.textContent = lv.tip;
        tipEl.hidden = false;
        tipEl.classList.remove('fade');
        void tipEl.offsetWidth;
        tipEl.classList.add('fade');
      } else tipEl.hidden = true;
      hintEl.hidden = true;
    }

    function renderQueue() {
      if (!sim) return;
      queueEl.innerHTML = '';
      sim.queue.forEach((k, n) => {
        const c = document.createElement('canvas');
        const size = n === 0 ? 46 : 32;
        c.width = size * 2;
        c.height = size * 2;
        c.style.width = c.style.height = `${size}px`;
        const cx = c.getContext('2d')!;
        cx.translate(size, size + size * 0.12);
        R.drawBot(k, size * 0.55, 0, false, false, cx);
        c.title = `${BOT_INFO[k].name}: ${BOT_INFO[k].power}`;
        queueEl.appendChild(c);
      });
      if (sim.queue.length) {
        const k = sim.queue[0];
        const label = document.createElement('div');
        label.className = 'bb-qlabel';
        label.innerHTML = `<b style="color:${BOT_INFO[k].color}">${BOT_INFO[k].name}</b> ${BOT_INFO[k].power}`;
        queueEl.appendChild(label);
      }
    }

    // ---------- title-screen demo: the cannon fires by itself ----------
    function startDemo() {
      demo = true;
      sim = new Sim(LEVELS[(Math.random() * 8) | 0]);
      sim.queue = Array(40).fill(0).map((_, i) => (['bonk', 'trio', 'kaboom', 'zoom', 'chonk'] as BotKind[])[i % 5]);
      R.reset();
      resize();
      cam.x = minCam();
      camMode = 'home';
      demoTimer = 1.5;
    }
    function stopDemo() {
      demo = false;
    }
    function demoTick(dt: number) {
      if (!sim) return;
      demoTimer -= dt;
      if (demoTimer <= 0 && sim.canFire()) {
        const ang = 0.25 + Math.random() * 0.35;
        const sp = 20 + Math.random() * 6;
        sim.fire(Math.cos(ang) * sp, Math.sin(ang) * sp);
        demoTimer = 2.6;
        setTimeout(() => {
          if (demo && sim) sim.ability();
        }, 700 + Math.random() * 300);
      }
      if (sim.goosLeft() === 0 && !sim.busy()) startDemo();
    }

    // ---------- input ----------
    function toWorld(e: PointerEvent) {
      const r = canvas.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      return { x: cam.x + px / cam.s, y: (cam.groundY - py) / cam.s, px };
    }

    function updateAim(e: PointerEvent) {
      if (!aiming || !sim) return;
      const w = toWorld(e);
      let dx = w.x - CANNON.x;
      let dy = w.y - CANNON.y;
      const len = Math.hypot(dx, dy);
      if (len > MAX_PULL) {
        dx = (dx / len) * MAX_PULL;
        dy = (dy / len) * MAX_PULL;
      }
      const v = launchVelocity(dx, dy, sim.level.gravity);
      aiming.dx = dx;
      aiming.dy = dy;
      aiming.power = v.power;
      // trajectory preview: the first part of the arc
      const g = sim.level.gravity ?? -10;
      aiming.dots = [];
      const far = modOn('scope') ? 3.2 : 1 + 0.35 * perk('scope');
      const span = (g > -6 ? 2.0 : 1.1) * far, dots = Math.round(26 * far);
      for (let i = 1; i <= dots; i++) {
        const t = (i / dots) * span;
        const x = CANNON.x + v.vx * t;
        const y = CANNON.y + v.vy * t + 0.5 * g * t * t;
        if (y < 0) break;
        aiming.dots.push({ x, y });
      }
      const now = performance.now();
      if (now - lastStretch > 60 && v.power > 0.05) {
        lastStretch = now;
        play('stretch', v.power);
      }
    }

    function onDown(e: PointerEvent) {
      unlockAudio();
      if (screen === 'title' || screen === 'select') return;
      if (screen !== 'play' || !sim) return;
      e.preventDefault();
      // a bot in the air with a power? tap anywhere to use it
      if (sim.activeBot && !sim.activeBot.used) {
        if (sim.ability()) {
          onAbility();
          return;
        }
      }
      const w = toWorld(e);
      const nearCannon = Math.hypot(w.x - CANNON.x, w.y - CANNON.y) < 3.2 || w.x < CANNON.x + 1.5;
      if (nearCannon && sim.canFire()) {
        aiming = { id: e.pointerId, dx: 0, dy: 0, power: 0, dots: [] };
        camMode = 'home';
        hintEl.hidden = true;
        tipEl.hidden = true;
        canvas.setPointerCapture(e.pointerId);
        updateAim(e);
      } else {
        panning = { id: e.pointerId, sx: e.clientX, camX: cam.x };
        canvas.setPointerCapture(e.pointerId);
      }
    }
    function onMove(e: PointerEvent) {
      if (aiming && e.pointerId === aiming.id) updateAim(e);
      else if (panning && e.pointerId === panning.id) {
        cam.x = panning.camX - (e.clientX - panning.sx) / cam.s;
        clampCam();
        camMode = 'free';
      }
    }
    function onUp(e: PointerEvent) {
      if (aiming && e.pointerId === aiming.id) {
        const a = aiming;
        aiming = null;
        if (sim && a.power > 0.12) {
          const v = launchVelocity(a.dx, a.dy, sim.level.gravity);
          sim.fire(v.vx, v.vy);
          play('launch', v.power);
          camMode = 'follow';
          renderQueue();
        }
      }
      if (panning && e.pointerId === panning.id) panning = null;
    }
    function onAbility() {
      const kind = sim?.bots[sim.bots.length - 1]?.bot;
      if (kind === 'trio') play('split');
      else if (kind === 'zoom') play('zoom');
      else if (kind === 'chonk') play('grow');
    }
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    const onContext = (e: Event) => e.preventDefault();
    canvas.addEventListener('contextmenu', onContext);

    function onKey(e: KeyboardEvent) {
      if (e.key === ' ' && screen === 'play' && sim) {
        e.preventDefault();
        if (sim.ability()) onAbility();
      } else if ((e.key === 'r' || e.key === 'R') && (screen === 'play' || screen === 'won' || screen === 'lost')) {
        startLevel(levelIdx);
      } else if (e.key === 'Escape') {
        if (screen === 'play' || screen === 'won' || screen === 'lost') showSelect();
        else if (screen === 'select') showTitle();
      } else if (e.key === 'Enter') {
        if (screen === 'title') {
          unlockAudio();
          startMusic();
          showSelect();
        } else if (screen === 'won' && levelIdx + 1 < LEVELS.length) startLevel(levelIdx + 1);
        else if (screen === 'lost') startLevel(levelIdx);
      }
    }
    window.addEventListener('keydown', onKey);
    if (import.meta.env.DEV) (window as unknown as { __bombots?: unknown }).__bombots = { startLevel, showLost }; // for play-testing

    root.addEventListener('click', onClick);
    function onClick(e: MouseEvent) {
      const t = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!t) return;
      unlockAudio();
      const a = t.dataset.a;
      const b = t.dataset.b;
      if (b === 'exit') return onExit();
      if (b === 'mute') {
        setMuted(!isMuted());
        showMute();
        if (!isMuted()) startMusic();
        return;
      }
      play('click');
      if (b === 'restart') return startLevel(levelIdx);
      if (b === 'menu') return showSelect();
      if (a === 'play') {
        startMusic();
        // jump to the world with the next level to beat
        const next = progress.stars.findIndex((s, i) => !s && unlocked(progress, i));
        const firstOpen = next >= 0 ? next : Math.min(LEVELS.length - 1, progress.stars.filter((s) => s > 0).length);
        selWorld = Math.floor(firstOpen / PER_WORLD);
        return showSelect();
      }
      if (a === 'title') return showTitle();
      if (a === 'select') return showSelect();
      if (a === 'retry') return startLevel(levelIdx);
      if (a === 'next') return startLevel(levelIdx + 1);
      if (a === 'skip') {
        progress.skipped = [...(progress.skipped ?? []), levelIdx];
        saveProgress(progress);
        return startLevel(levelIdx + 1);
      }
      if (t.dataset.w) {
        selWorld = Number(t.dataset.w);
        return showSelect();
      }
      if (t.dataset.l) return startLevel(Number(t.dataset.l));
    }

    // ---------- main loop ----------
    function tick(now: number) {
      if (stopped) return;
      raf = requestAnimationFrame(tick);
      let frame = Math.min(0.1, (now - lastT) / 1000);
      lastT = now;
      if (slowmo > 0) {
        slowmo -= frame;
        frame *= 0.3;
      }
      acc += frame;
      let steps = 0;
      while (acc >= DT && steps < 5) {
        acc -= DT;
        steps++;
        if (sim) {
          const goosBefore = sim.goosLeft();
          sim.step(DT);
          if (demo) demoTick(DT);
          for (const ev of sim.events) {
            R.handle(ev);
            if (demo) continue;
            if (ev.t === 'pop') gameEvent('ko');
            if (ev.t === 'break') play(ev.mat === 'tnt' ? 'boom' : ev.mat === 'ice' ? 'ice' : ev.mat === 'stone' ? 'stone' : 'wood', 0.7);
            else if (ev.t === 'pop') play('pop');
            else if (ev.t === 'boom') play('boom');
            else if (ev.t === 'hit') play('thud', ev.power / 20);
          }
          sim.events.length = 0;
          if (!demo && screen === 'play' && goosBefore > 0 && sim.goosLeft() === 0) slowmo = 0.9;
        }
      }
      if (acc > DT * 5) acc = 0;
      if (sim && screen === 'play' && !demo) gameLogic(frame);
      updateCamera(frame);
      R.update(frame, sim, sim?.level.gravity ?? -10);
      if (screen === 'play' || screen === 'won' || screen === 'lost') {
        if (sim) shownScore += (sim.score - shownScore) * Math.min(1, frame * 8);
        scoreEl.textContent = Math.round(shownScore).toLocaleString();
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const theme = WORLDS[sim ? sim.level.world : selWorld];
      const next = sim && screen === 'play' && sim.canFire() ? sim.queue[0] : demo && sim ? sim.queue[0] : null;
      R.draw(cam, sim, theme, aiming, next ?? null, sim?.level.width ?? 40);
      shareBot();
      drawFriends();
    }

    function gameLogic(dt: number) {
      if (!sim) return;
      // the "drag from the cannon" hint if the player hasn't fired yet
      if (sim.shotsFired === 0 && !aiming && camMode === 'home' && levelIdx === 0) {
        hintEl.hidden = false;
        hintEl.style.left = `${(CANNON.x - cam.x) * cam.s}px`;
        hintEl.style.top = `${cam.groundY - CANNON.y * cam.s}px`;
      }
      // the queue updates when bots get used
      if (sim.goosLeft() === 0) {
        endTimer += dt;
        if (endTimer > 1.6) showWon();
        return;
      }
      if (sim.queue.length === 0 && !sim.botsFlying() && !sim.busy()) {
        endTimer += dt;
        if (endTimer > 1.2) showLost();
      } else endTimer = 0;
    }

    function updateCamera(dt: number) {
      const k = Math.min(1, dt * 3);
      if (camMode === 'intro') {
        introT += dt;
        if (introT > 1.4) {
          camTarget = minCam();
          cam.x += (camTarget - cam.x) * Math.min(1, dt * 1.8);
          if (Math.abs(cam.x - camTarget) < 0.05) camMode = 'home';
        }
      } else if (camMode === 'follow' && sim) {
        const b = sim.bots[sim.bots.length - 1];
        if (b) {
          shotEndT = 0;
          camTarget = b.body.getPosition().x - viewW() * 0.4;
        } else {
          shotEndT += dt;
          // after a shot, look at the mess for a bit, then come home
          if (shotEndT > 2.2 && sim.canFire()) camMode = 'home';
        }
        cam.x += (camTarget - cam.x) * k;
      } else if (camMode === 'home') {
        cam.x += (minCam() - cam.x) * k;
      }
      clampCam();
    }

    showTitle();
    raf = requestAnimationFrame(tick);

    return () => {
      stopped = true;
      friends.close();
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      root.removeEventListener('click', onClick);
      canvas.removeEventListener('contextmenu', onContext);
      stopMusic();
      closeAudio();
      root.innerHTML = '';
    };
  },
};

export default game;
