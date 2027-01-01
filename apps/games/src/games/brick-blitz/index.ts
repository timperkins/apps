// Brick Blitz: a brick breaker (original code and art, drawn in code, sounds made with Web Audio).
// Bounce the ball off your paddle to smash every brick. Catch falling power-ups: Wide, Multi-ball,
// Laser, Slow, Sticky, Fireball and extra lives. Steel bricks never break; TNT blows up its neighbours.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { takeBoost } from '../../hub/boosts';
import { roundOver } from '../../hub/ocoins';
import { nameTag, together } from '../../net/together';

const GAME_ID = 'brick-blitz';
/** Playing with friends, every this many bricks you smash drops a power-up for each of them. */
const GIFT_EVERY = 12;
/** What friends see of you: level, paddle and one ball. */
interface Seen { l: number; x: number; w: number; bx: number; by: number }
const SAVE_KEY = 'brick-blitz-save-v1';
const VW = 480, VH = 680; // virtual playfield
const COLS = 10, BW = 44, BH = 20, BX = (VW - COLS * BW) / 2, BY = 90;

// '.' empty, 1-3 hits, '#' steel, '*' TNT
const LEVELS: { name: string; rows: string[] }[] = [
  { name: 'Warm Up', rows: ['..........', '1111111111', '1111111111', '2222222222', '1111111111', '1111111111'] },
  { name: 'Smiley', rows: ['..222222..', '.21111112.', '2112112112', '2111111112', '2121111212', '2112222112', '.21111112.', '..222222..'] },
  { name: 'Pillars', rows: ['1.1.1.1.1.', '2.2.2.2.2.', '3.3.3.3.3.', '2.2.2.2.2.', '1*1*1*1*1*', '..........', '##......##'] },
  { name: 'Castle', rows: ['3.3.33.3.3', '3333333333', '2222222222', '22#2222#22', '2222**2222', '1111..1111', '1111..1111'] },
  { name: 'Rainbow', rows: ['..........', '3333333333', '.22222222.', '..111111..', '...****...', '..111111..', '.22222222.', '3333333333'] },
  { name: 'Space Bug', rows: ['..1....1..', '...1..1...', '..222222..', '.22*22*22.', '2222222222', '2.222222.2', '2.2....2.2', '...33.33..'] },
  { name: 'Steel Maze', rows: ['3333333333', '#########.', '2222222222', '.#########', '1111111111', '#########.', '**********'] },
  { name: 'Diamond', rows: ['....33....', '...3223...', '..322223..', '.32211223.', '32211*1223', '.32211223.', '..322223..', '...3223...', '....33....'] },
  { name: 'Checkers', rows: ['3.3.3.3.3.', '.2.2.2.2.2', '3.3.3.3.3.', '.2.2.2.2.2', '*.*.*.*.*.', '.1.1.1.1.1', '#.#.#.#.#.'] },
  { name: 'Fortress', rows: ['##########', '#33333333#', '#3******3#', '#3222222.#', '#3211112.#', '#........#', '###....###'] },
  { name: 'Tunnel', rows: ['3333..3333', '2222..2222', '##22..22##', '1111..1111', '*111..111*', '##11..11##', '..........', '...####...'] },
  { name: 'Grand Finale', rows: ['3*3*3*3*3*', '*3*3*3*3*3', '2222222222', '#22####22#', '1111111111', '1**1111**1', '#11#..#11#', '3333333333', '##..##..##'] },
];

type PowerKind = 'wide' | 'multi' | 'laser' | 'slow' | 'sticky' | 'fire' | 'life';
const POWERS: { kind: PowerKind; label: string; color: string; weight: number }[] = [
  { kind: 'wide', label: 'W', color: '#3fa9ff', weight: 5 },
  { kind: 'multi', label: 'M', color: '#ff5fa2', weight: 5 },
  { kind: 'laser', label: 'L', color: '#ff4d4d', weight: 4 },
  { kind: 'slow', label: 'S', color: '#3ddc84', weight: 4 },
  { kind: 'sticky', label: 'C', color: '#ffcf3a', weight: 3 },
  { kind: 'fire', label: 'F', color: '#ff8a1a', weight: 2 },
  { kind: 'life', label: '♥', color: '#ff7ad9', weight: 1 },
];
// Advanced mode: pick one of these after every level
const CARDS: Card[] = [
  { id: 'wide', icon: '📏', name: 'Longer paddle', note: 'Your paddle is a bit longer for good.', max: 4 },
  { id: 'drops', icon: '🎁', name: 'Lucky bricks', note: 'More bricks drop a power-up.', max: 4 },
  { id: 'power', icon: '🔨', name: 'Heavy ball', note: 'Every hit takes one more layer off a brick.', max: 2 },
  { id: 'ball', icon: '⚪', name: 'One more ball', note: 'Start with one more ball.', max: 3 },
  { id: 'magnet', icon: '🧲', name: 'Paddle magnet', note: 'Power-ups drift to your paddle.', max: 2 },
  { id: 'points', icon: '⭐', name: 'Big points', note: 'Bricks are worth half as much again.' },
  { id: 'net', icon: '🥅', name: 'Safety net', note: 'A net saves your ball once more in every level.', max: 3 },
  { id: 'long', icon: '⏳', name: 'Long lasting', note: 'Power-ups last half as long again.', max: 3 },
];
const HP_COLORS = ['', '#5ad1ff', '#b26bff', '#ff5f7a'];

/** With this many bricks left, lightning hits one of them every few seconds. */
const LAST_FEW = 3, ZAP_EVERY = 9;
interface Brick { /** Where it sits when the wall is not swaying. */ hx: number; gold?: boolean; x: number; y: number; hp: number; kind: 'n' | 'steel' | 'tnt'; hit: number }
interface Ball { x: number; y: number; vx: number; vy: number; stuck: boolean; stuckOff: number; trail: { x: number; y: number }[] }
interface Drop { x: number; y: number; kind: PowerKind }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; color: string }

function makeSfx() {
  let ac: AudioContext | null = null;
  let muted = localStorage.getItem('brick-blitz-muted') === '1';
  const tone = (f: number, d: number, type: OscillatorType = 'square', v = 0.08, slide = 0) => {
    if (muted) return;
    try {
      ac ??= new AudioContext();
      if (ac.state === 'suspended') void ac.resume();
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02);
    } catch { /* no audio */ }
  };
  return {
    get muted() { return muted; },
    toggle() { muted = !muted; localStorage.setItem('brick-blitz-muted', muted ? '1' : '0'); return muted; },
    paddle: () => tone(330, 0.07, 'square', 0.07),
    wall: () => tone(220, 0.04, 'triangle', 0.05),
    brick: (n: number) => tone(500 + Math.min(n, 15) * 45, 0.08, 'square', 0.06),
    steel: () => tone(1400, 0.05, 'triangle', 0.05),
    boom: () => { tone(100, 0.35, 'sawtooth', 0.12, -60); tone(60, 0.4, 'sine', 0.2, -20); },
    power: () => { tone(600, 0.1, 'triangle', 0.1, 400); setTimeout(() => tone(900, 0.12, 'triangle', 0.1, 500), 80); },
    laser: () => tone(1200, 0.08, 'sawtooth', 0.04, -800),
    lose: () => tone(300, 0.6, 'sawtooth', 0.1, -240),
    win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.12), i * 110)),
    close() { void ac?.close(); },
  };
}

interface Save { reached: number; best: number }
function loadSave(): Save { try { return { reached: 1, best: 0, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }; } catch { return { reached: 1, best: 0 }; } }

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Brick Blitz';
    root.innerHTML = `<div class="bk">
      <div class="bk-top">
        <button class="bk-btn" data-a="exit" title="Back to games">←</button>
        <div class="bk-hud"><span>Level <b data-h="level">1</b></span><span>Score <b data-h="score">0</b></span><span data-h="lives"></span></div>
        <button class="bk-btn" data-a="mute" title="Sound"></button>
        <button class="bk-btn" data-a="pause" title="Pause">❚❚</button>
      </div>
      <canvas class="bk-canvas"></canvas>
      <div class="bk-overlay"></div>
    </div>`;
    const wrap = root.querySelector<HTMLElement>('.bk')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.bk-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const overlay = root.querySelector<HTMLElement>('.bk-overlay')!;
    const h = (k: string) => root.querySelector<HTMLElement>(`[data-h="${k}"]`)!;
    const muteBtn = root.querySelector<HTMLElement>('[data-a="mute"]')!;
    const sfx = makeSfx();
    muteBtn.textContent = sfx.muted ? '🔇' : '🔊';
    const save = loadSave();

    let state: 'menu' | 'play' | 'paused' | 'over' = 'menu';
    let levelIdx = 0, score = 0, lives = 3, streak = 0;
    let bricks: Brick[] = [];
    let balls: Ball[] = [];
    let drops: Drop[] = [];
    let lasers: { x: number; y: number }[] = [];
    let sparks: Spark[] = [];
    let popups: { x: number; y: number; text: string; life: number }[] = [];
    let paddle = { x: VW / 2, w: 80, target: VW / 2 };
    const PY = VH - 50;
    const timers: Record<'wide' | 'laser' | 'slow' | 'sticky' | 'fire', number> = { wide: 0, laser: 0, slow: 0, sticky: 0, fire: 0 };
    let nets = 0, sway = 0;
    let ufo: { x: number; dir: number; hp: number; hit: number } | null = null, ufoIn = 14;
    let zapIn = ZAP_EVERY, bolt: { x: number; y: number; life: number } | null = null;
    let laserCool = 0, baseSpeed = 360, shake = 0, msg: { text: string; life: number } | null = null;
    const keys = { left: false, right: false };

    // friends' paddles and balls glow behind yours while they are on the same level
    let smashed = 0;
    const friends = together<Seen>(root, {
      game: GAME_ID,
      mix: (a, b, f) => (a.l !== b.l || Math.hypot(b.bx - a.bx, b.by - a.by) > 200 ? b : { l: b.l, w: b.w, x: a.x + (b.x - a.x) * f, bx: a.bx + (b.bx - a.bx) * f, by: a.by + (b.by - a.by) * f }),
    });
    friends.listen('gift', (from) => {
      if (state !== 'play') return;
      const x = 40 + Math.random() * (VW - 80);
      dropPower(x, 60);
      popups.push({ x, y: 60, text: `🎁 ${from.name}`, life: 1.4 });
    });

    // scale virtual playfield into the canvas
    let scale = 1, offX = 0, offY = 0, dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth, hh = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = hh * dpr;
      scale = Math.min(w / VW, hh / VH);
      offX = (w - VW * scale) / 2; offY = (hh - VH * scale) / 2;
    };
    const ro = new ResizeObserver(resize); ro.observe(canvas);

    function loadLevel(i: number) {
      levelIdx = i;
      const L = LEVELS[i];
      bricks = [];
      L.rows.forEach((row, r) => [...row].forEach((ch, c) => {
        if (ch === '.') return;
        const kind = ch === '#' ? 'steel' : ch === '*' ? 'tnt' : 'n';
        bricks.push({ hx: BX + c * BW, gold: advanced() && kind === 'n' && Math.random() < 0.08, x: BX + c * BW, y: BY + r * BH, hp: kind === 'n' ? (modOn('mega') ? 1 : Number(ch)) : 1, kind, hit: 0 });
      }));
      baseSpeed = (340 + i * 12) * (advanced() ? 1.08 : 1);
      zapIn = ZAP_EVERY; bolt = null;
      nets = perk('net'); sway = 0; ufo = null; ufoIn = 14;
      resetBall();
      drops = []; lasers = [];
      for (const k of Object.keys(timers) as (keyof typeof timers)[]) timers[k] = 0;
      msg = { text: `Level ${i + 1}: ${L.name}`, life: 2 };
      updateHud();
    }

    function resetBall() {
      paddle.w = 80;
      const n = 1 + perk('ball') + (modOn('balls') ? 3 : 0);
      balls = Array.from({ length: n }, (_, i) => ({ x: paddle.x, y: PY - 10, vx: 0, vy: 0, stuck: true, stuckOff: (i - (n - 1) / 2) * Math.min(16, 64 / n), trail: [] }));
    }

    function launch() {
      for (const b of balls) if (b.stuck) {
        b.stuck = false;
        const a = (-90 + (b.stuckOff / (paddle.w / 2)) * 45 + (Math.random() - 0.5) * 10) * (Math.PI / 180);
        b.vx = Math.cos(a) * baseSpeed; b.vy = Math.sin(a) * baseSpeed;
      }
    }

    function newGame(level: number) {
      score = 0; lives = takeBoost('life') ? 5 : 3; streak = 0;
      resetPerks();
      paddle.x = paddle.target = VW / 2;
      loadLevel(level);
      state = 'play';
      friends.playing(true);
      overlay.classList.remove('show');
    }

    function updateHud() {
      h('level').textContent = String(levelIdx + 1);
      h('score').textContent = score.toLocaleString();
      h('lives').textContent = '❤️'.repeat(Math.max(0, Math.min(lives, 6)));
    }

    function burst(x: number, y: number, color: string, n = 10) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, sp = 50 + Math.random() * 200;
        sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.4 + Math.random() * 0.4, color });
      }
    }

    function damage(b: Brick, viaFire = false) {
      if (b.hp <= 0) return;
      if (b.kind === 'steel') { b.hit = 0.2; sfx.steel(); if (!viaFire) return; return; }
      b.hp -= viaFire ? 3 : 1 + perk('power');
      b.hit = 0.15;
      if (b.hp > 0) { sfx.brick(streak); return; }
      streak++;
      if (friends.count > 1 && ++smashed % GIFT_EVERY === 0) friends.send('gift');
      const pts = (b.kind === 'tnt' ? 50 : 20) * Math.min(5, 1 + Math.floor(streak / 5)) * (b.gold ? 3 : 1) * (1 + perk('points') * 0.5);
      score += pts;
      gameEvent('score', pts);
      popups.push({ x: b.x + BW / 2, y: b.y, text: `+${pts}`, life: 0.7 });
      burst(b.x + BW / 2, b.y + BH / 2, b.kind === 'tnt' ? '#ff8a1a' : HP_COLORS[1], 12);
      sfx.brick(streak);
      if (b.gold || Math.random() < 0.16 + perk('drops') * 0.06 + (modOn('drops') ? 0.35 : 0)) dropPower(b.x + BW / 2, b.y + BH / 2);
      if (b.kind === 'tnt') {
        sfx.boom(); shake = 0.3;
        burst(b.x + BW / 2, b.y + BH / 2, '#ffdc5e', 24);
        for (const o of bricks) if (o !== b && o.hp > 0 && Math.abs(o.x - b.x) <= BW && Math.abs(o.y - b.y) <= BH) damage(o, true);
      }
      updateHud();
    }

    function dropPower(x: number, y: number) {
      const total = POWERS.reduce((a, p) => a + p.weight, 0);
      let r = Math.random() * total;
      drops.push({ x, y, kind: (POWERS.find((pp) => (r -= pp.weight) < 0) ?? POWERS[0]).kind });
    }

    /** Advanced mode: a saucer flies over the bricks. Three hits and it drops three power-ups. */
    function stepUfo(dt: number) {
      if (!advanced()) return;
      if (!ufo) {
        ufoIn -= dt;
        if (ufoIn <= 0) { const dir = Math.random() < 0.5 ? 1 : -1; ufo = { x: dir > 0 ? -30 : VW + 30, dir, hp: 3, hit: 0 }; ufoIn = 18; }
        return;
      }
      const u = ufo;
      u.x += u.dir * 55 * dt;
      u.hit = Math.max(0, u.hit - dt);
      const bonk = () => {
        if (u.hit > 0) return;
        u.hp -= 1 + perk('power'); u.hit = 0.25; sfx.steel();
        if (u.hp > 0) return;
        const pts = 500 * (1 + perk('points') * 0.5);
        score += pts;
        popups.push({ x: u.x, y: 70, text: `+${pts}`, life: 1.2 });
        burst(u.x, 68, '#9dff7a', 34); sfx.boom(); shake = 0.3;
        for (const dx of [-24, 0, 24]) dropPower(u.x + dx, 74);
        ufo = null;
        updateHud();
      };
      for (const b of balls) if (ufo && !b.stuck && Math.abs(b.x - u.x) < 34 && Math.abs(b.y - 68) < 20) { b.vy = b.y > 68 ? Math.abs(b.vy) : -Math.abs(b.vy); bonk(); }
      for (const l of lasers) if (ufo && Math.abs(l.x - u.x) < 28 && Math.abs(l.y - 68) < 14) { l.y = -100; bonk(); }
      if (ufo && (u.x < -40 || u.x > VW + 40)) ufo = null;
    }

    function applyPower(kind: PowerKind) {
      sfx.power();
      const label: Record<PowerKind, string> = { wide: 'Wide paddle!', multi: 'Multi-ball!', laser: 'Lasers!', slow: 'Slow-mo', sticky: 'Sticky paddle', fire: 'FIREBALL!', life: 'Extra life!' };
      msg = { text: label[kind], life: 1.2 };
      recordStat(GAME_ID, 'Power-ups caught');
      if (kind === 'life') { lives++; updateHud(); return; }
      if (kind === 'multi') {
        const extra: Ball[] = [];
        for (const b of balls.slice(0, 4)) {
          if (b.stuck) continue;
          for (const da of [-0.4, 0.4]) {
            const a = Math.atan2(b.vy, b.vx) + da, sp = Math.hypot(b.vx, b.vy);
            extra.push({ x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, stuck: false, stuckOff: 0, trail: [] });
          }
        }
        if (!extra.length) launch();
        balls.push(...extra);
        return;
      }
      timers[kind] = (kind === 'fire' ? 8 : 15) * (1 + perk('long') * 0.5);
    }

    function loseBall() {
      lives--;
      streak = 0;
      sfx.lose(); shake = 0.4;
      updateHud();
      if (lives <= 0) { gameOver(); return; }
      resetBall();
      for (const k of Object.keys(timers) as (keyof typeof timers)[]) timers[k] = 0;
    }

    function gameOver() {
      roundOver(false);
      state = 'over';
      friends.playing(false);
      const newBest = score > save.best;
      save.best = Math.max(save.best, score);
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
      recordBest(GAME_ID, 'Best score', score);
      recordStat(GAME_ID, 'Games played');
      panel(`<h2>Game over</h2><p class="bk-big-score">${score.toLocaleString()}</p>${newBest ? '<p class="bk-new">New best score!</p>' : `<p>Best: ${save.best.toLocaleString()}</p>`}
        <p>You got to level ${levelIdx + 1}: ${LEVELS[levelIdx].name}.</p>
        <div class="bk-row"><button class="bk-big alt" data-a="menu">Menu</button><button class="bk-big" data-a="retry">Try this level again</button></div>`);
    }

    function levelDone() {
      roundOver(true);
      sfx.win();
      gameEvent('win');
      score += lives * 100;
      save.reached = Math.max(save.reached, Math.min(LEVELS.length, levelIdx + 2));
      save.best = Math.max(save.best, score);
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
      recordBest(GAME_ID, 'Levels cleared', levelIdx + 1);
      recordBest(GAME_ID, 'Best score', score);
      if (levelIdx === LEVELS.length - 1) {
        state = 'over';
        friends.playing(false);
        recordStat(GAME_ID, 'Wins');
        panel(`<h2>You beat Brick Blitz! 🏆</h2><p class="bk-big-score">${score.toLocaleString()}</p><p>All ${LEVELS.length} levels smashed.</p>
          <div class="bk-row"><button class="bk-big" data-a="menu">Menu</button></div>`);
        return;
      }
      const next = levelIdx + 1;
      loadLevel(next);
      offerCards(`Level ${next} done!`, CARDS, () => { nets = perk('net'); resetBall(); });
    }

    function panel(html: string) { overlay.innerHTML = `<div class="bk-panel">${html}</div>`; overlay.classList.add('show'); }

    function menu() {
      state = 'menu';
      friends.playing(false);
      panel(`<h1>Brick<br>Blitz</h1>
        <p><span class="for-keys">Move with the mouse or ← →. Click or press Space to launch.</span><span class="for-touch">Slide a finger to move. Tap to launch.</span></p>
        <div class="bk-powers">${POWERS.map((p) => `<span><i style="background:${p.color}">${p.label}</i>${{ wide: 'Wide', multi: 'Multi-ball', laser: 'Laser', slow: 'Slow', sticky: 'Sticky', fire: 'Fireball', life: 'Life' }[p.kind]}</span>`).join('')}</div>
        <p>Best score: <b>${save.best.toLocaleString()}</b></p>
        <div class="bk-levels">${LEVELS.map((L, i) => `<button data-lv="${i}" ${i + 1 > save.reached ? 'disabled' : ''} title="${L.name}">${i + 1 > save.reached ? '🔒' : i + 1}</button>`).join('')}</div>`);
    }

    function pause() {
      if (state !== 'play') return;
      state = 'paused';
      panel(`<h2>Paused</h2><div class="bk-row"><button class="bk-big alt" data-a="menu">Quit</button><button class="bk-big" data-a="resume">Keep going</button></div>`);
    }

    // ---------- physics ----------
    function step(dt: number) {
      // paddle
      if (modOn('wide')) timers.wide = Math.max(timers.wide, 1);
      if (modOn('lasers')) timers.laser = Math.max(timers.laser, 1);
      if (modOn('fire')) timers.fire = Math.max(timers.fire, 1);
      if (modOn('sleepy')) timers.slow = Math.max(timers.slow, 1);
      if (advanced() && levelIdx > 0) {
        // from level 2 the whole wall sways from side to side
        sway += dt;
        const off = Math.sin(sway * 0.8) * 16;
        for (const b of bricks) b.x = b.hx + off;
      }
      stepUfo(dt);
      const targetW = (timers.wide > 0 ? 130 : 80) + perk('wide') * 14;
      paddle.w += (targetW - paddle.w) * Math.min(1, dt * 8);
      if (keys.left) paddle.target -= 520 * dt;
      if (keys.right) paddle.target += 520 * dt;
      paddle.target = Math.max(paddle.w / 2, Math.min(VW - paddle.w / 2, paddle.target));
      paddle.x += (paddle.target - paddle.x) * Math.min(1, dt * 25);
      for (const k of Object.keys(timers) as (keyof typeof timers)[]) timers[k] = Math.max(0, timers[k] - dt);
      const speedMul = timers.slow > 0 ? 0.65 : 1;

      // lasers
      if (timers.laser > 0) {
        laserCool -= dt;
        if (laserCool <= 0) { laserCool = 0.35; lasers.push({ x: paddle.x - paddle.w / 2 + 6, y: PY - 8 }, { x: paddle.x + paddle.w / 2 - 6, y: PY - 8 }); sfx.laser(); }
      }
      for (const l of lasers) {
        l.y -= 700 * dt;
        for (const b of bricks) if (b.hp > 0 && l.x > b.x && l.x < b.x + BW && l.y > b.y && l.y < b.y + BH) { damage(b); l.y = -100; break; }
      }
      lasers = lasers.filter((l) => l.y > 0);

      // balls, in small sub-steps so fast balls never skip a brick
      for (const ball of balls) {
        if (ball.stuck) { ball.x = paddle.x + ball.stuckOff; ball.y = PY - 10; continue; }
        const sp = Math.hypot(ball.vx, ball.vy);
        const want = baseSpeed * speedMul * (1 + Math.min(0.35, streak * 0.004));
        ball.vx *= want / sp; ball.vy *= want / sp;
        const n = Math.ceil((want * dt) / 4);
        for (let s = 0; s < n; s++) {
          ball.x += (ball.vx * dt) / n; ball.y += (ball.vy * dt) / n;
          const r = 7;
          if (ball.x < r) { ball.x = r; ball.vx = Math.abs(ball.vx); sfx.wall(); }
          if (ball.x > VW - r) { ball.x = VW - r; ball.vx = -Math.abs(ball.vx); sfx.wall(); }
          if (ball.y < r + 40) { ball.y = r + 40; ball.vy = Math.abs(ball.vy); sfx.wall(); }
          // paddle
          if (ball.vy > 0 && ball.y + r > PY - 7 && ball.y < PY + 8 && Math.abs(ball.x - paddle.x) < paddle.w / 2 + r) {
            const off = Math.max(-1, Math.min(1, (ball.x - paddle.x) / (paddle.w / 2)));
            const a = (-90 + off * 60) * (Math.PI / 180);
            ball.vx = Math.cos(a) * want; ball.vy = Math.sin(a) * want;
            ball.y = PY - 7 - r;
            streak = 0;
            sfx.paddle();
            if (timers.sticky > 0) { ball.stuck = true; ball.stuckOff = ball.x - paddle.x; break; }
          }
          // bricks
          for (const b of bricks) {
            if (b.hp <= 0) continue;
            const cx = Math.max(b.x, Math.min(ball.x, b.x + BW)), cy = Math.max(b.y, Math.min(ball.y, b.y + BH));
            const dx = ball.x - cx, dy = ball.y - cy;
            if (dx * dx + dy * dy > r * r) continue;
            const fire = timers.fire > 0 && b.kind !== 'steel';
            damage(b, fire);
            if (fire) continue; // fireballs go straight through
            const ox = Math.min(ball.x + r - b.x, b.x + BW - (ball.x - r));
            const oy = Math.min(ball.y + r - b.y, b.y + BH - (ball.y - r));
            if (ox < oy) { ball.vx = ball.x < b.x + BW / 2 ? -Math.abs(ball.vx) : Math.abs(ball.vx); ball.x += Math.sign(ball.vx) * ox; }
            else { ball.vy = ball.y < b.y + BH / 2 ? -Math.abs(ball.vy) : Math.abs(ball.vy); ball.y += Math.sign(ball.vy) * oy; }
            // never get stuck going almost sideways
            if (Math.abs(ball.vy) < want * 0.25) ball.vy = Math.sign(ball.vy || 1) * want * 0.25;
            break;
          }
        }
        ball.trail.push({ x: ball.x, y: ball.y });
        if (ball.trail.length > 8) ball.trail.shift();
      }
      for (const b of balls) if (b.y > VH - 12 && b.vy > 0 && (modOn('god') || nets > 0)) {
        if (!modOn('god')) { nets--; msg = { text: 'Saved by the net!', life: 1 }; }
        b.y = VH - 12; b.vy = -Math.abs(b.vy); sfx.wall();
      }
      const before = balls.length;
      balls = balls.filter((b) => b.y < VH + 20);
      if (before && !balls.length) loseBall();

      // drops
      for (const d of drops) {
        d.y += 150 * dt;
        const pull = modOn('magnet') ? 420 : perk('magnet') * 110;
        if (pull) d.x += Math.max(-pull * dt, Math.min(pull * dt, paddle.x - d.x));
        if (d.y > PY - 10 && d.y < PY + 12 && Math.abs(d.x - paddle.x) < paddle.w / 2 + 12) { applyPower(d.kind); d.y = VH + 100; }
      }
      drops = drops.filter((d) => d.y < VH + 20);
      bricks = bricks.filter((b) => b.hp > 0 || b.hit > 0);
      for (const b of bricks) b.hit = Math.max(0, b.hit - dt);
      const left = bricks.filter((b) => b.hp > 0 && b.kind !== 'steel');
      // the last few bricks are hard to hit, so lightning helps out if they take too long
      if (left.length && left.length <= LAST_FEW && balls.some((b) => !b.stuck)) {
        zapIn -= dt;
        if (zapIn <= 0) {
          zapIn = ZAP_EVERY;
          const b = left[Math.floor(Math.random() * left.length)];
          bolt = { x: b.x + BW / 2, y: b.y + BH / 2, life: 0.35 };
          msg = { text: '⚡ Zap!', life: 0.8 };
          damage(b);
        }
      } else zapIn = ZAP_EVERY;
      if (bolt && (bolt.life -= dt) <= 0) bolt = null;
      if (!bricks.some((b) => b.hp > 0 && b.kind !== 'steel')) levelDone();
    }

    // ---------- drawing ----------
    function draw(time: number) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#0b0820'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.translate(offX + (shake > 0 ? (Math.random() - 0.5) * shake * 18 : 0), offY + (shake > 0 ? (Math.random() - 0.5) * shake * 18 : 0));
      ctx.scale(scale, scale);
      ctx.beginPath(); ctx.rect(0, 0, VW, VH); ctx.clip();
      const bg = ctx.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#24135a'); bg.addColorStop(1, '#0e2a4a');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, VW, VH);
      // moving grid floor
      ctx.strokeStyle = 'rgba(120,200,255,.08)'; ctx.lineWidth = 1;
      for (let y = (time * 20) % 40; y < VH; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VW, y); ctx.stroke(); }
      for (let x = 0; x < VW; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, VH); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(0, 0, VW, 40);
      // bricks
      for (const b of bricks) {
        const g = 2;
        ctx.save();
        if (b.hp <= 0) { ctx.globalAlpha = b.hit / 0.15; }
        let fill = b.kind === 'steel' ? '#9aa6b8' : b.kind === 'tnt' ? '#ff4d4d' : HP_COLORS[Math.max(1, Math.min(3, b.hp))];
        if (b.hit > 0) fill = '#ffffff';
        ctx.fillStyle = fill;
        ctx.beginPath(); ctx.roundRect(b.x + g, b.y + g, BW - g * 2, BH - g * 2, 4); ctx.fill();
        if (b.gold) { ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = 2.5; ctx.shadowColor = '#ffe14a'; ctx.shadowBlur = 8 + Math.sin(time * 6) * 5; ctx.stroke(); ctx.shadowBlur = 0; }
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(b.x + g + 3, b.y + g + 2, BW - g * 2 - 6, 3);
        ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(b.x + g, b.y + BH - g - 4, BW - g * 2, 4);
        if (b.kind === 'steel') { ctx.fillStyle = '#5d6879'; for (const dx of [7, BW - 9]) { ctx.beginPath(); ctx.arc(b.x + dx, b.y + BH / 2, 2, 0, Math.PI * 2); ctx.fill(); } }
        if (b.kind === 'tnt') { ctx.fillStyle = '#fff'; ctx.font = '900 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('TNT', b.x + BW / 2, b.y + BH / 2 + 1); }
        if (b.kind === 'n' && b.hp >= 2) { ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.5; ctx.strokeRect(b.x + 6, b.y + 6, BW - 12, BH - 12); }
        ctx.restore();
      }
      if (ufo) {
        const x = ufo.x, y = 68 + Math.sin(time * 5) * 3;
        ctx.fillStyle = ufo.hit > 0 ? '#fff' : '#8fe8ff'; ctx.beginPath(); ctx.arc(x, y - 4, 12, Math.PI, 0); ctx.fill();
        ctx.fillStyle = ufo.hit > 0 ? '#fff' : '#9aa6b8'; ctx.beginPath(); ctx.ellipse(x, y, 28, 9, 0, 0, Math.PI * 2); ctx.fill();
        for (let i = -1; i <= 1; i++) { ctx.fillStyle = Math.floor(time * 6 + i) % 2 ? '#9dff7a' : '#ff5f7a'; ctx.beginPath(); ctx.arc(x + i * 14, y + 2, 3, 0, Math.PI * 2); ctx.fill(); }
      }
      if (nets > 0 || modOn('god')) { ctx.fillStyle = 'rgba(125,255,138,.8)'; for (let x = 4; x < VW; x += 16) ctx.fillRect(x, VH - 6, 10, 4); }
      // drops
      for (const d of drops) {
        const p = POWERS.find((pp) => pp.kind === d.kind)!;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.roundRect(d.x - 14, d.y - 9, 28, 18, 9); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = '900 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(p.label, d.x, d.y + 1);
      }
      if (bolt) {
        ctx.globalAlpha = Math.min(1, bolt.life * 4);
        ctx.strokeStyle = '#fff27a'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(bolt.x, 0);
        for (let y = 24; y < bolt.y; y += 24) ctx.lineTo(bolt.x + (y % 48 ? 9 : -9), y);
        ctx.lineTo(bolt.x, bolt.y); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // lasers
      ctx.fillStyle = '#ff6b6b';
      for (const l of lasers) ctx.fillRect(l.x - 1.5, l.y - 10, 3, 14);
      if (state === 'play') for (const o of friends.others()) {
        const v = o.view;
        if (!v || v.l !== levelIdx) continue;
        ctx.globalAlpha = 0.35; ctx.fillStyle = o.color;
        ctx.beginPath(); ctx.roundRect(v.x - v.w / 2, PY + 10, v.w, 8, 4); ctx.fill();
        if (v.by > 0) { ctx.beginPath(); ctx.arc(v.bx, v.by, 6, 0, Math.PI * 2); ctx.fill(); }
        ctx.globalAlpha = 0.8;
        nameTag(ctx, o, v.x, PY + 32, 11);
        ctx.globalAlpha = 1;
      }
      // paddle
      const px = paddle.x - paddle.w / 2;
      const pg = ctx.createLinearGradient(0, PY - 7, 0, PY + 7);
      pg.addColorStop(0, timers.sticky > 0 ? '#fff3a0' : '#e8f4ff'); pg.addColorStop(1, timers.sticky > 0 ? '#e0a820' : '#5a8fd0');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.roundRect(px, PY - 7, paddle.w, 14, 7); ctx.fill();
      if (timers.laser > 0) { ctx.fillStyle = '#ff4d4d'; ctx.fillRect(px + 3, PY - 12, 6, 8); ctx.fillRect(px + paddle.w - 9, PY - 12, 6, 8); }
      // balls
      for (const b of balls) {
        const fire = timers.fire > 0;
        b.trail.forEach((t, i) => {
          ctx.globalAlpha = (i / b.trail.length) * 0.4;
          ctx.fillStyle = fire ? '#ff8a1a' : '#9fe8ff';
          ctx.beginPath(); ctx.arc(t.x, t.y, 7 * (i / b.trail.length), 0, Math.PI * 2); ctx.fill();
        });
        ctx.globalAlpha = 1;
        ctx.shadowColor = fire ? '#ff8a1a' : '#9fe8ff'; ctx.shadowBlur = 14;
        ctx.fillStyle = fire ? '#ffdc5e' : '#fff';
        ctx.beginPath(); ctx.arc(b.x, b.y, 7, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
      }
      // sparks + popups
      for (const s of sparks) { ctx.globalAlpha = Math.min(1, s.life * 2); ctx.fillStyle = s.color; ctx.fillRect(s.x - 2, s.y - 2, 4, 4); }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const p of popups) { ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillStyle = '#fff6b0'; ctx.font = '900 14px sans-serif'; ctx.fillText(p.text, p.x, p.y); }
      ctx.globalAlpha = 1;
      // active power timers
      let tx = 10;
      for (const k of Object.keys(timers) as (keyof typeof timers)[]) {
        if (timers[k] <= 0) continue;
        const p = POWERS.find((pp) => pp.kind === k)!;
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.roundRect(tx, 10, 40, 20, 10); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = '900 12px sans-serif';
        ctx.fillText(`${p.label} ${Math.ceil(timers[k])}`, tx + 20, 21);
        tx += 46;
      }
      if (msg) {
        ctx.globalAlpha = Math.min(1, msg.life * 2);
        ctx.font = '900 28px ui-rounded, system-ui, sans-serif';
        ctx.lineWidth = 6; ctx.strokeStyle = '#1a0b3a'; ctx.strokeText(msg.text, VW / 2, VH * 0.6);
        ctx.fillStyle = '#ffe16a'; ctx.fillText(msg.text, VW / 2, VH * 0.6);
        ctx.globalAlpha = 1;
      }
      if (state === 'play' && balls.some((b) => b.stuck) && !msg) {
        ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = '700 16px ui-rounded, system-ui, sans-serif';
        ctx.fillText(matchMedia('(pointer: coarse)').matches ? 'Tap to launch' : 'Click or press Space to launch', VW / 2, VH * 0.66);
      }
      ctx.restore();
    }

    let raf = 0, last = performance.now(), time = 0;
    function frame(now: number) {
      const dt = Math.min(0.033, (now - last) / 1000); last = now; time += dt;
      if (state === 'play') step(dt);
      for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 300 * dt; s.life -= dt; }
      sparks = sparks.filter((s) => s.life > 0);
      for (const p of popups) { p.y -= 30 * dt; p.life -= dt; }
      popups = popups.filter((p) => p.life > 0);
      if (msg && state === 'play') { msg.life -= dt; if (msg.life <= 0) msg = null; }
      shake = Math.max(0, shake - dt);
      if (state === 'play') {
        const b = balls[0];
        friends.score(score);
        friends.share({ l: levelIdx, x: Math.round(paddle.x), w: Math.round(paddle.w), bx: Math.round(b?.x ?? 0), by: Math.round(b?.y ?? -1) });
      }
      draw(time);
      raf = requestAnimationFrame(frame);
    }

    // ---------- input ----------
    const toVirtualX = (clientX: number) => (clientX - canvas.getBoundingClientRect().left - offX) / scale;
    canvas.addEventListener('pointermove', (e) => { if (state === 'play') paddle.target = toVirtualX(e.clientX); });
    canvas.addEventListener('pointerdown', (e) => { if (state === 'play') { paddle.target = toVirtualX(e.clientX); launch(); } });
    const onKey = (e: KeyboardEvent, down: boolean) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = down;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = down;
      if (!down) return;
      if (e.code === 'Space') { e.preventDefault(); if (state === 'play') launch(); else if (state === 'paused') { state = 'play'; overlay.classList.remove('show'); } }
      if (e.code === 'KeyP') { if (state === 'play') pause(); else if (state === 'paused') { state = 'play'; overlay.classList.remove('show'); } }
      if (e.code === 'Escape') { if (state === 'play') pause(); else if (state === 'menu') onExit(); }
    };
    const kd = (e: KeyboardEvent) => onKey(e, true), ku = (e: KeyboardEvent) => onKey(e, false);
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    const onBlur = () => pause();
    window.addEventListener('blur', onBlur);
    wrap.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      const lv = el.closest<HTMLElement>('[data-lv]');
      if (lv) { newGame(Number(lv.dataset.lv)); return; }
      const a = el.closest<HTMLElement>('[data-a]')?.dataset.a;
      if (a === 'exit') onExit();
      else if (a === 'mute') muteBtn.textContent = sfx.toggle() ? '🔇' : '🔊';
      else if (a === 'pause') pause();
      else if (a === 'resume') { state = 'play'; overlay.classList.remove('show'); }
      else if (a === 'menu') menu();
      else if (a === 'retry') { const lvl = levelIdx; newGame(lvl); }
    });

    resize();
    loadLevel(0);
    menu();
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV) (window as unknown as { __bk?: unknown }).__bk = { get bricks() { return bricks; }, get state() { return state; }, newGame, applyPower };

    return () => {
      cancelAnimationFrame(raf);
      friends.close();
      ro.disconnect();
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', onBlur);
      sfx.close();
    };
  },
};

export default game;
