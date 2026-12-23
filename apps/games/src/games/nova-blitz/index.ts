// Nova Blitz: a space shooter with power-ups, wingmen, nova bombs and giant bosses.
// This file is the screens and controls; the game itself is in game.ts.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { closeAudio, isMuted, play, setIntense, setMuted, startMusic, stopMusic, unlockAudio } from './audio';
import { Game, H, SHIPS, W, drawShipPreview, type Input, type ShipId } from './game';

const BEST_KEY = 'nova-blitz-best';
const SHIP_KEY = 'nova-blitz-ship';
const GAME_ID = 'nova-blitz';

function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function save(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* private mode */
  }
}

const SHIP_IDS: ShipId[] = ['viper', 'titan', 'phantom'];

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="nb">
      <canvas class="nb-canvas"></canvas>
      <div class="nb-top">
        <button data-b="pause" title="Pause (P)" hidden>❚❚</button>
        <button data-b="mute" title="Sound"></button>
        <button data-b="exit" title="Back to games">✕</button>
      </div>
      <button class="nb-bomb" data-b="bomb" hidden>💥<small>BOMB</small></button>
      <div class="nb-screen"></div>
    </div>`;
    const wrap = root.querySelector<HTMLElement>('.nb')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.nb-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const screen = root.querySelector<HTMLElement>('.nb-screen')!;
    const pauseBtn = root.querySelector<HTMLButtonElement>('[data-b="pause"]')!;
    const muteBtn = root.querySelector<HTMLButtonElement>('[data-b="mute"]')!;
    const bombBtn = root.querySelector<HTMLButtonElement>('[data-b="bomb"]')!;

    let best = Number(load(BEST_KEY)) || 0;
    let ship: ShipId = (SHIP_IDS as string[]).includes(load(SHIP_KEY) ?? '') ? (load(SHIP_KEY) as ShipId) : 'viper';
    let g = new Game(ship);
    g.demo = true;
    let mode: 'title' | 'play' | 'pause' | 'over' = 'title';
    let stopped = false;
    let touchUsed = false;

    // ---------- sizing ----------
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(wrap.clientWidth * dpr);
      canvas.height = Math.round(wrap.clientHeight * dpr);
    };
    resize();
    addEventListener('resize', resize);
    const toField = (clientX: number, clientY: number) => {
      const r = canvas.getBoundingClientRect();
      const cw = canvas.width;
      const ch = canvas.height;
      const s = Math.min(cw / W, ch / H);
      const ox = (cw - W * s) / 2;
      const oy = (ch - H * s) / 2;
      return { x: ((clientX - r.left) * dpr - ox) / s, y: ((clientY - r.top) * dpr - oy) / s, s: s / dpr };
    };

    // ---------- input ----------
    const keys = new Set<string>();
    const input: Input = { ax: 0, ay: 0, target: null, bomb: false };
    let drag: { id: number; sx: number; sy: number; px: number; py: number } | null = null;

    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.type === 'keydown') {
        if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
        if (keys.has(k)) return;
        keys.add(k);
        if (mode === 'play') {
          input.target = null;
          if (k === 'p' || k === 'escape') setPause(true);
        } else if (mode === 'pause' && (k === 'p' || k === 'escape')) setPause(false);
        else if (mode === 'title' && k === 'enter') startGame();
        else if (mode === 'over' && k === 'enter') startGame();
      } else keys.delete(k);
    };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    const onBlur = () => {
      keys.clear();
      if (mode === 'play') setPause(true);
    };
    addEventListener('blur', onBlur);

    canvas.addEventListener('pointerdown', (e) => {
      if (mode !== 'play') return;
      unlockAudio();
      if (e.pointerType === 'mouse') {
        const f = toField(e.clientX, e.clientY);
        input.target = { x: f.x, y: f.y };
        return;
      }
      touchUsed = true;
      bombBtn.hidden = false;
      canvas.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, px: g.px, py: g.py };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (mode !== 'play') return;
      if (e.pointerType === 'mouse') {
        const f = toField(e.clientX, e.clientY);
        input.target = { x: f.x, y: f.y };
        return;
      }
      if (!drag || drag.id !== e.pointerId) return;
      const f = toField(0, 0);
      const k = 1.35 / f.s; // a little faster than the finger so you don't run out of screen
      input.target = { x: drag.px + (e.clientX - drag.sx) * k, y: drag.py + (e.clientY - drag.sy) * k };
    });
    const endDrag = (e: PointerEvent) => {
      if (drag && drag.id === e.pointerId) {
        drag = null;
        input.target = null;
      }
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('dblclick', () => {
      if (mode === 'play') g.useBomb();
    });

    bombBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (mode === 'play') g.useBomb();
    });
    pauseBtn.addEventListener('click', () => setPause(mode === 'play'));
    const showMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
    showMute();
    muteBtn.addEventListener('click', () => {
      unlockAudio();
      setMuted(!isMuted());
      showMute();
    });
    root.querySelector('[data-b="exit"]')!.addEventListener('click', () => onExit());

    // ---------- screens ----------
    function showTitle() {
      mode = 'title';
      pauseBtn.hidden = true;
      bombBtn.hidden = true;
      stopMusic();
      g = new Game(ship);
      g.demo = true;
      screen.hidden = false;
      screen.innerHTML = `
        <div class="nb-title">
          <div class="nb-logo"><span>NOVA</span><span>BLITZ</span></div>
          <p class="nb-tag">Blast through the galaxy. Grab power-ups. Smash the bosses.</p>
          ${best ? `<p class="nb-best">🏆 Best: ${best.toLocaleString()}</p>` : ''}
          <div class="nb-ships">
            ${SHIP_IDS.map(
              (id) => `
              <button class="nb-ship${id === ship ? ' on' : ''}" data-ship="${id}" style="--c:${SHIPS[id].color}">
                <canvas width="90" height="80"></canvas>
                <b>${SHIPS[id].name}</b>
                <span class="nb-stat">Speed <i style="width:${(SHIPS[id].speed / 420) * 100}%"></i></span>
                <span class="nb-stat">Armor <i style="width:${(SHIPS[id].hp / 5) * 100}%"></i></span>
                <small>${SHIPS[id].desc}</small>
              </button>`,
            ).join('')}
          </div>
          <button class="nb-go" data-go>🚀 LAUNCH</button>
          <div class="nb-help">
            <p><b>Move:</b> <span class="for-keys">arrows / WASD, or the mouse.</span><span class="for-touch">drag a finger anywhere.</span> Your guns fire by themselves!</p>
            <p><b>Nova Bomb:</b> <span class="for-keys">Space or double-click.</span><span class="for-touch">the 💥 button.</span> Clears every bullet on screen.</p>
            <p><b>Power-ups:</b> <em style="color:#ff7a3a">S</em> Scatter · <em style="color:#3ad8ff">L</em> Laser · <em style="color:#5dff6a">M</em> Missiles (they change color, wait for the one you want!) · <em style="color:#6ad8ff">◎</em> Shield · <em style="color:#ffe066">W</em> Wingman · <em style="color:#ff5a7a">♥</em> Repair · <em style="color:#ffd23a">B</em> Bomb · ★ Overdrive</p>
            <p>Only the little white dot in the middle of your ship can get hit. Chain kills for up to ×8 points!</p>
          </div>
        </div>`;
      screen.querySelectorAll<HTMLButtonElement>('[data-ship]').forEach((b) =>
        b.addEventListener('click', () => {
          unlockAudio();
          play('blip');
          ship = b.dataset.ship as ShipId;
          save(SHIP_KEY, ship);
          screen.querySelectorAll('.nb-ship').forEach((x) => x.classList.toggle('on', x === b));
        }),
      );
      screen.querySelector('[data-go]')!.addEventListener('click', () => startGame());
    }

    function startGame() {
      unlockAudio();
      play('power');
      g = new Game(ship);
      mode = 'play';
      screen.hidden = true;
      screen.innerHTML = '';
      pauseBtn.hidden = false;
      bombBtn.hidden = !touchUsed && !matchMedia('(pointer: coarse)').matches;
      input.target = null;
      setIntense(false);
      startMusic();
      recordStat(GAME_ID, 'Games played');
    }

    function setPause(on: boolean) {
      if (mode !== 'play' && mode !== 'pause') return;
      if (on) {
        mode = 'pause';
        g.paused = true;
        stopMusic();
        screen.hidden = false;
        screen.innerHTML = `
          <div class="nb-panel">
            <h2>PAUSED</h2>
            <button class="nb-go" data-r>▶ Resume</button>
            <button class="nb-btn" data-q>Quit to title</button>
          </div>`;
        screen.querySelector('[data-r]')!.addEventListener('click', () => setPause(false));
        screen.querySelector('[data-q]')!.addEventListener('click', () => showTitle());
      } else {
        mode = 'play';
        g.paused = false;
        screen.hidden = true;
        screen.innerHTML = '';
        startMusic();
      }
    }

    function gameOver() {
      mode = 'over';
      pauseBtn.hidden = true;
      bombBtn.hidden = true;
      stopMusic();
      const r = g.result();
      const isBest = r.score > best;
      if (isBest) {
        best = r.score;
        save(BEST_KEY, String(best));
      }
      recordBest(GAME_ID, 'Best score', r.score);
      recordBest(GAME_ID, 'Best sector', r.sector);
      if (r.bosses) recordStat(GAME_ID, 'Bosses beaten', r.bosses);
      screen.hidden = false;
      screen.innerHTML = `
        <div class="nb-panel">
          <h2 class="nb-over">GAME OVER</h2>
          ${isBest ? '<p class="nb-newbest">⭐ NEW BEST SCORE! ⭐</p>' : ''}
          <p class="nb-final">${r.score.toLocaleString()}</p>
          <div class="nb-stats">
            <span>Sector<b>${r.sector}</b></span>
            <span>Bosses<b>${r.bosses}</b></span>
            <span>Kills<b>${r.kills}</b></span>
          </div>
          <p class="nb-best">🏆 Best: ${best.toLocaleString()}</p>
          <button class="nb-go" data-a>🚀 Play again</button>
          <button class="nb-btn" data-t>Change ship</button>
        </div>`;
      screen.querySelector('[data-a]')!.addEventListener('click', () => startGame());
      screen.querySelector('[data-t]')!.addEventListener('click', () => showTitle());
    }

    // ---------- loop ----------
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      input.ax = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
      input.ay = (keys.has('arrowdown') || keys.has('s') ? 1 : 0) - (keys.has('arrowup') || keys.has('w') ? 1 : 0);
      input.bomb = keys.has(' ') || keys.has('x') || keys.has('b');
      if (import.meta.env.DEV) (window as unknown as { __nb: Game }).__nb = g; // for play-testing
      g.update(dt, input);
      g.draw(ctx, canvas.width, canvas.height);
      if (mode === 'play' && g.over) gameOver();
      if (mode === 'title') {
        screen.querySelectorAll<HTMLButtonElement>('[data-ship]').forEach((b) => {
          drawShipPreview(b.querySelector('canvas')!, b.dataset.ship as ShipId, now / 1000);
        });
      }
      raf = requestAnimationFrame(frame);
    };
    showTitle();
    raf = requestAnimationFrame(frame);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      removeEventListener('blur', onBlur);
      removeEventListener('resize', resize);
      closeAudio();
      root.innerHTML = '';
    };
  },
};
export default game;
