// Boing Up! From Tim's handwritten page: an endless jumping game (our own, not a copy of another game) where your
// character bounces from platform to platform, always going up. The jumper is drawn in parts from My Character
// (./jumper.ts); until you make your own it's Tim's drawing, a blocky guy with wavy hair and long legs.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { onCharacterChange, saveCharacter, type Character } from '../../hub/character';
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { takeBoost } from '../../hub/boosts';
import { roundOver } from '../../hub/ocoins';
import { nameTag, seeded, together } from '../../net/together';
import { drawJumper, hasOwnCharacter, JUMPER_DEFAULT, myJumper } from './jumper';

const ID = 'boing-up';
const SAVE = 'boing-up-v1';

// ---------- numbers ----------
const W = 400; // the play column is 400 units wide; the screen scales to fit
const GRAVITY = 1650;
const JUMP = -840; // about 214 units high
const JELLY = -1080;
const SPRING = -1400;
const ROCKET_SPEED = -1050;
const ROCKET_TIME = 2.4;
const RUN = 330;
const SIZE = 68; // how tall the jumper is
const HALF = 14; // half the jumper's feet width, for landing

// Advanced mode: pick one of these every 250 m
const CARDS: Card[] = [
  { id: 'jump', icon: '🦘', name: 'Strong legs', note: 'Every bounce goes higher.', max: 3 },
  { id: 'wide', icon: '🟩', name: 'Bigger platforms', note: 'New platforms are wider.', max: 4 },
  { id: 'bubble', icon: '🫧', name: 'Bubble maker', note: 'A bubble shield now, and a new one 12 seconds after it pops.', max: 1 },
  { id: 'springs', icon: '🌀', name: 'Spring cleaning', note: 'More springs on the platforms.', max: 3 },
  { id: 'magnet', icon: '🧲', name: 'Star magnet', note: 'Stars fly to you from farther away.', max: 3 },
  { id: 'save', icon: '🎪', name: 'Trampoline', note: 'Catches you one more time when you fall.', max: 3 },
  { id: 'rocket', icon: '🚀', name: 'Rocket fuel', note: 'Rocket boots now, and they burn longer.', max: 3 },
  { id: 'stars', icon: '⭐', name: 'Shiny stars', note: 'Every star counts for one more.' },
];

type Kind = 'grass' | 'move' | 'jelly' | 'crumble';
interface Plat { x: number; y: number; w: number; kind: Kind; vx: number; min: number; max: number; spring?: number; springT: number; fall: number; vy: number; wob: number }
type ItemKind = 'star' | 'rocket' | 'bubble';
interface Item { x: number; y: number; kind: ItemKind; plat?: Plat; dx: number; got: boolean; gold?: boolean }
interface Bug { x: number; y: number; cx: number; range: number; t: number; speed: number; squished: number }
interface Puff { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; r: number }

interface Saved { best: number; stars: number; games: number }
function load(): Saved {
  try { return { best: 0, stars: 0, games: 0, ...(JSON.parse(localStorage.getItem(SAVE) ?? '{}') as Partial<Saved>) }; } catch { return { best: 0, stars: 0, games: 0 }; }
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Boing Up!';
    root.innerHTML = `<div class="bu">
      <canvas></canvas>
      <div class="bu-hud" hidden>
        <div class="bu-score"><b data-v="height">0</b> m</div>
        <div class="bu-stars">⭐ <b data-v="stars">0</b></div>
        <button class="bu-pause" data-a="pause" aria-label="Pause">⏸</button>
      </div>
      <div class="bu-panel" data-p="start">
        <h1>Boing Up!</h1>
        <div class="bu-me"><canvas width="200" height="230"></canvas></div>
        <p class="bu-best"></p>
        <button class="bu-big" data-a="play">▶ Play</button>
        <button data-a="char">🎨 My Character</button>
        <p class="bu-tip">← → or A / D to move. On a phone, hold the left or right side.<br>Bounce up as high as you can!</p>
        <button class="bu-back" data-a="exit">← Games</button>
      </div>
      <div class="bu-panel" data-p="over" hidden>
        <h2>You fell!</h2>
        <p class="bu-result"></p>
        <button class="bu-big" data-a="play">↻ Play again</button>
        <button data-a="char">🎨 My Character</button>
        <button data-a="exit">← Games</button>
      </div>
      <div class="bu-panel" data-p="pause" hidden>
        <h2>Paused</h2>
        <button class="bu-big" data-a="resume">▶ Keep going</button>
        <button data-a="quit">Stop this run</button>
      </div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.bu')!;
    const canvas = el.querySelector<HTMLCanvasElement>(':scope > canvas')!;
    const ctx = canvas.getContext('2d')!;
    const meCanvas = el.querySelector<HTMLCanvasElement>('.bu-me canvas')!;
    const meCtx = meCanvas.getContext('2d')!;
    const hud = el.querySelector<HTMLDivElement>('.bu-hud')!;
    const panels = Object.fromEntries([...el.querySelectorAll<HTMLElement>('[data-p]')].map((p) => [p.dataset.p!, p]));
    const hv = (k: string) => el.querySelector<HTMLElement>(`[data-v="${k}"]`)!;

    let saved = load();
    let me: Character = myJumper();
    const offChar = onCharacterChange(() => { me = myJumper(); });

    // ---------- the run ----------
    type Mode = 'start' | 'play' | 'pause' | 'over';
    let mode: Mode = 'start';
    const player = { x: W / 2, y: 0, vx: 0, vy: JUMP, facing: 1, squash: 0, rocket: 0, bubble: false, dead: false, spin: 0 };
    let plats: Plat[] = [];
    let items: Item[] = [];
    let bugs: Bug[] = [];
    let puffs: Puff[] = [];
    let camY = 0; // world y at the top of the screen
    let top = 0; // the highest platform made so far (most negative y)
    let highest = 0; // the player's highest point (most negative y)
    let stars = 0;
    let bopped = 0;
    let time = 0;
    let viewH = 700;
    let nextCard = 250, saves = 0, bubbleIn = 0;
    let flash = '';
    let flashT = 0;

    const height = () => Math.max(0, Math.floor(-highest / 10));
    const difficulty = () => Math.min(1, -top / 9000);

    // Everyone playing together climbs the same tower: each step up is made from the round's seed.
    let seed = 0, rowNo = 0;
    let rng: () => number = Math.random;
    interface Seen { x: number; y: number; vy: number; f: number; r: number; b: number; d: number }
    const friends = together<Seen>(root, {
      game: ID, unit: ' m',
      mix: (a, b, f) => ({ ...b, x: Math.abs(a.x - b.x) > W / 2 ? b.x : a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, vy: a.vy + (b.vy - a.vy) * f }),
    });
    friends.listen('boing', (from) => { if (mode === 'play') { player.squash = 1; say(`${from.name} bounced on you!`); boing(300, 0.15); } });

    function addPlat(y: number, kind: Kind): Plat {
      const d = difficulty();
      const w = 78 - d * 18 + perk('wide') * 12 + (modOn('wide') ? 60 : 0);
      const x = 8 + rng() * (W - w - 16);
      const p: Plat = { x, y, w, kind, vx: 0, min: 0, max: W - w, springT: 0, fall: 0, vy: 0, wob: 0 };
      if (kind === 'move') {
        p.vx = (rng() < 0.5 ? -1 : 1) * (50 + d * 90 + rng() * 40);
        const span = 90 + rng() * 140;
        p.min = Math.max(0, x - span / 2);
        p.max = Math.min(W - w, x + span / 2);
      }
      plats.push(p);
      return p;
    }

    function build() {
      // Main platforms always come close enough to reach; crumbly ones are extras in between.
      while (top > camY - viewH * 1.2) {
        rng = seeded(seed, rowNo++);
        const d = difficulty();
        const gap = 46 + rng() * (26 + d * 104);
        const y = top - gap;
        const r = rng();
        const kind: Kind = r < 0.12 + d * 0.28 ? 'move' : r < 0.2 + d * 0.3 ? 'jelly' : 'grass';
        const p = addPlat(y, kind);
        top = y;
        const roll = rng();
        if (kind !== 'jelly' && roll < 0.07 + perk('springs') * 0.06 + (modOn('springs') ? 0.9 : 0)) p.spring = 10 + rng() * (p.w - 30);
        else if (roll < 0.09 && -y > 800) items.push({ x: p.x + p.w / 2, y: p.y - 18, kind: 'rocket', plat: p, dx: p.w / 2, got: false });
        else if (roll < 0.11 && -y > 1500) items.push({ x: p.x + p.w / 2, y: p.y - 18, kind: 'bubble', plat: p, dx: p.w / 2, got: false });
        if (rng() < 0.28) items.push({ x: 20 + rng() * (W - 40), y: y - 40 - rng() * 50, kind: 'star', dx: 0, got: false, gold: advanced() && rng() < 0.15 });
        if (gap > 80 && rng() < 0.25) addPlat(y + gap / 2, 'crumble');
        if (!modOn('nobugs') && -y > (advanced() ? 500 : 1200) && rng() < (0.035 + d * 0.07) * (advanced() ? 1.7 : 1)) {
          const range = 30 + rng() * 90;
          const cx = range + 20 + rng() * (W - 2 * range - 40);
          bugs.push({ x: cx, y: y - gap * 0.5, cx, range, t: rng() * 6, speed: (1 + rng() * 1.5) * (advanced() ? 1.3 : 1), squished: 0 });
        }
      }
      const bottom = camY + viewH + 200;
      plats = plats.filter((p) => p.y < bottom && p.fall < 3);
      items = items.filter((i) => i.y < bottom && !i.got);
      bugs = bugs.filter((b) => b.y < bottom && b.squished < 1);
    }

    function start() {
      me = myJumper();
      plats = []; items = []; bugs = []; puffs = [];
      resetPerks(); nextCard = 250; saves = 0; bubbleIn = 0;
      stars = 0; bopped = 0; time = 0; flash = ''; flashT = 0;
      Object.assign(player, { x: W / 2, y: 0, vx: 0, vy: JUMP, facing: 1, squash: 0, rocket: 0, bubble: false, dead: false, spin: 0 });
      // a wide starting floor, so the first bounce is free
      plats.push({ x: 0, y: 0, w: W, kind: 'grass', vx: 0, min: 0, max: 0, springT: 0, fall: 0, vy: 0, wob: 0 });
      top = 0; highest = 0;
      camY = -viewH * 0.62;
      seed = friends.seed(); rowNo = 0;
      build();
      if (modOn('rocketstart') || takeBoost('rocket')) player.rocket = ROCKET_TIME * 3;
      mode = 'play';
      friends.playing(true);
      recordStat(ID, 'Games played');
      show();
      boing(330, 0.18);
    }

    function gameOver() {
      roundOver();
      mode = 'over';
      friends.playing(false);
      const h = height();
      const isBest = h > saved.best;
      saved = { best: Math.max(saved.best, h), stars: saved.stars + stars, games: saved.games + 1 };
      try { localStorage.setItem(SAVE, JSON.stringify(saved)); } catch { /* full */ }
      recordBest(ID, 'Best height (m)', h);
      if (stars) recordStat(ID, 'Stars collected', stars);
      if (bopped) recordStat(ID, 'Bugs bopped', bopped);
      el.querySelector('.bu-result')!.innerHTML = `${isBest && h > 0 ? '<b class="bu-new">🏆 New best!</b><br>' : ''}You bounced <b>${h.toLocaleString()} m</b> high and got <b>${stars}</b> ⭐<br>Best: ${saved.best.toLocaleString()} m`;
      show();
    }

    function show() {
      for (const [k, p] of Object.entries(panels)) p.hidden = k !== mode;
      hud.hidden = mode === 'start';
      if (mode === 'start') {
        el.querySelector('.bu-best')!.innerHTML = saved.best ? `Best: <b>${saved.best.toLocaleString()} m</b> · ⭐ ${saved.stars.toLocaleString()} stars in all` : 'Your character, ready to bounce!';
      }
    }

    // ---------- sound ----------
    let audio: AudioContext | null = null;
    function boing(freq: number, len: number, type: OscillatorType = 'sine', up = 2.2) {
      try {
        audio ??= new AudioContext();
        const t0 = audio.currentTime;
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t0);
        o.frequency.exponentialRampToValueAtTime(freq * up, t0 + len);
        g.gain.setValueAtTime(0.12, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + len);
        o.connect(g).connect(audio.destination);
        o.start(); o.stop(t0 + len);
      } catch { /* no sound */ }
    }

    function puff(x: number, y: number, n: number, color: string, speed = 90, r = 4) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.8);
        const life = 0.35 + Math.random() * 0.35;
        puffs.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, life, max: life, color, r: r * (0.6 + Math.random() * 0.8) });
      }
    }

    function say(text: string) { flash = text; flashT = 1.4; }

    // ---------- input ----------
    const keys = new Set<string>();
    let touchDir = 0;
    const onKey = (e: KeyboardEvent) => {
      const down = e.type === 'keydown';
      const k = e.code;
      if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(k)) { if (down) keys.add(k); else keys.delete(k); e.preventDefault(); }
      if (!down) return;
      if ((k === 'Space' || k === 'Enter') && (mode === 'start' || mode === 'over')) { e.preventDefault(); start(); }
      else if (k === 'KeyP' && mode === 'play') { mode = 'pause'; show(); }
      else if ((k === 'KeyP' || k === 'Space') && mode === 'pause') { e.preventDefault(); mode = 'play'; last = performance.now(); show(); }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    const pointers = new Map<number, number>();
    const touchFrom = () => { let d = 0; for (const x of pointers.values()) d = x < canvas.clientWidth / 2 ? -1 : 1; touchDir = pointers.size ? d : 0; };
    canvas.addEventListener('pointerdown', (e) => { pointers.set(e.pointerId, e.clientX - canvas.getBoundingClientRect().left); touchFrom(); });
    canvas.addEventListener('pointermove', (e) => { if (pointers.has(e.pointerId)) { pointers.set(e.pointerId, e.clientX - canvas.getBoundingClientRect().left); touchFrom(); } });
    const up = (e: PointerEvent) => { pointers.delete(e.pointerId); touchFrom(); };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    const onHide = () => { if (document.hidden && mode === 'play') { mode = 'pause'; show(); } };
    document.addEventListener('visibilitychange', onHide);

    el.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
      if (a === 'play') start();
      else if (a === 'exit') onExit();
      else if (a === 'pause' && mode === 'play') { mode = 'pause'; show(); }
      else if (a === 'resume') { mode = 'play'; last = performance.now(); show(); }
      else if (a === 'quit') gameOver();
      else if (a === 'char') {
        // My Character starts from the jumper you see here, so make Tim's wavy-haired guy yours before going there.
        if (!hasOwnCharacter()) saveCharacter({ ...JUMPER_DEFAULT });
        location.hash = 'my-character';
      }
    });

    // ---------- the game step ----------
    function step(dt: number) {
      time += dt;
      const dir = (keys.has('ArrowLeft') || keys.has('KeyA') ? -1 : 0) + (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) || touchDir;
      const p = player;
      if (!p.dead) {
        const want = dir * RUN;
        p.vx += (want - p.vx) * Math.min(1, dt * (dir ? 9 : 6));
        if (dir) p.facing = dir;
      }
      if (p.rocket > 0) {
        p.rocket -= dt;
        p.vy = ROCKET_SPEED;
        if (Math.random() < 0.8) puff(p.x - p.facing * 4, p.y + 4, 1, Math.random() < 0.5 ? '#ffb02e' : '#ff5a2e', 60, 5);
        if (p.rocket <= 0) p.vy = -400;
      } else {
        p.vy += GRAVITY * dt * (modOn('moon') ? 0.6 : 1);
      }
      const prevY = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < -12) p.x += W + 24;
      if (p.x > W + 12) p.x -= W + 24;
      p.squash = Math.max(0, p.squash - dt * 5);
      if (p.dead) p.spin += dt * 9;

      // platforms move, crumble and fall
      for (const pl of plats) {
        if (pl.kind === 'move') {
          pl.x += pl.vx * dt;
          if (pl.x < pl.min) { pl.x = pl.min; pl.vx = Math.abs(pl.vx); }
          if (pl.x > pl.max) { pl.x = pl.max; pl.vx = -Math.abs(pl.vx); }
        }
        if (pl.fall > 0) { pl.fall += dt; pl.vy += GRAVITY * 0.7 * dt; pl.y += pl.vy * dt; }
        pl.springT = Math.max(0, pl.springT - dt * 4);
        pl.wob = Math.max(0, pl.wob - dt * 3);
      }
      for (const it of items) if (it.plat) { it.x = it.plat.x + it.dx; it.y = it.plat.y - 18; }

      // landing: only while falling, and only if the feet were above the platform a moment ago
      if (!p.dead && p.vy > 0 && p.rocket <= 0) {
        for (const pl of plats) {
          if (pl.fall > 0) continue;
          if (prevY <= pl.y + 2 && p.y >= pl.y && p.x + HALF > pl.x && p.x - HALF < pl.x + pl.w) {
            p.y = pl.y;
            p.squash = 1;
            const power = 1 + perk('jump') * 0.06;
            const onSpring = pl.spring !== undefined && Math.abs(p.x - (pl.x + pl.spring + 10)) < 20;
            if (onSpring) { p.vy = SPRING * power; pl.springT = 1; boing(260, 0.45, 'square', 3); say('BOING!'); }
            else if (pl.kind === 'jelly') { p.vy = JELLY * power; pl.wob = 1; boing(220, 0.3, 'sine', 2.8); }
            else { p.vy = JUMP * power; boing(330, 0.16); }
            if (pl.kind === 'crumble') { pl.fall = 0.001; pl.vy = 0; puff(pl.x + pl.w / 2, pl.y + 6, 10, '#b98a55', 110, 5); boing(140, 0.2, 'sawtooth', 0.5); }
            else puff(p.x, p.y, 5, 'rgba(255,255,255,.9)', 60, 4);
            break;
          }
        }
      }

      // a friend's head is as good as a spring
      if (!p.dead && p.vy > 200 && p.rocket <= 0) {
        for (const o of friends.others()) {
          const v = o.view;
          if (!v || v.d || Math.abs(v.x - p.x) > 26) continue;
          const head = v.y - SIZE;
          if (prevY <= head + 6 && p.y >= head) {
            p.y = head; p.vy = JELLY; p.squash = 1;
            boing(300, 0.3, 'square', 2.6); say(`Boing off ${o.name}!`); puff(p.x, p.y, 8, o.color, 110, 4);
            friends.send('boing');
            break;
          }
        }
      }

      // items
      const pull = modOn('magnet') ? 260 : perk('magnet') * 70;
      for (const it of items) {
        if (it.got || p.dead) continue;
        if (pull && it.kind === 'star') {
          const dx = p.x - it.x, dy = p.y - SIZE / 2 - it.y, d = Math.hypot(dx, dy);
          if (d < pull && d > 1) { const s = Math.min(d, 900 * dt); it.x += (dx / d) * s; it.y += (dy / d) * s; }
        }
        if (Math.abs(it.x - p.x) < 24 && it.y > p.y - SIZE - 10 && it.y < p.y + 12) {
          it.got = true;
          if (it.kind === 'star') { const n = (it.gold ? 5 : 1) * (1 + perk('stars')) * (modOn('rich') ? 5 : 1); stars += n; gameEvent('coin', n); boing(it.gold ? 1100 : 880, 0.12, 'triangle', 1.6); puff(it.x, it.y, 8, '#ffe14a', 120, 3); }
          if (it.kind === 'rocket') { p.rocket = ROCKET_TIME * (1 + perk('rocket') * 0.4); boing(180, 0.9, 'sawtooth', 4); say('🚀 Rocket boots!'); }
          if (it.kind === 'bubble') { p.bubble = true; boing(500, 0.3, 'sine', 1.5); say('🫧 Bubble shield!'); }
        }
      }

      // bugs: bop them from above, anything else knocks you out (unless the bubble pops instead)
      for (const b of bugs) {
        if (b.squished) { b.squished += dt * 2; continue; }
        b.t += dt * b.speed;
        b.x = b.cx + Math.sin(b.t) * b.range;
        if (p.dead) continue;
        const dx = Math.abs(b.x - p.x), feetOn = p.vy > 0 && prevY <= b.y - 10 && p.y >= b.y - 18;
        if (dx < 28 && feetOn) {
          b.squished = 0.01; bopped++; p.vy = JELLY; p.squash = 1;
          boing(160, 0.25, 'square', 0.4); puff(b.x, b.y, 12, '#9a5ae0', 140, 5); say('Bop!');
        } else if (dx < 24 && p.y > b.y - 14 && p.y - SIZE < b.y + 14) {
          if (p.rocket > 0 || p.bubble || modOn('god')) {
            b.squished = 0.01; bopped++;
            if (p.rocket <= 0 && p.bubble) { p.bubble = false; bubbleIn = 12; say('Pop!'); }
            boing(600, 0.2, 'triangle', 0.5); puff(b.x, b.y, 12, '#bfe8ff', 140, 5);
          } else {
            p.dead = true; p.vy = -380; p.vx *= 0.3;
            boing(400, 0.7, 'sawtooth', 0.25);
          }
        }
      }

      for (const f of puffs) { f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 200 * dt; }
      puffs = puffs.filter((f) => f.life > 0);
      flashT = Math.max(0, flashT - dt);

      // camera follows you up, never down
      if (!p.dead) highest = Math.min(highest, p.y);
      camY = Math.min(camY, p.y - viewH * 0.45);
      if (perk('bubble') && !p.bubble && !p.dead) { bubbleIn -= dt; if (bubbleIn <= 0) p.bubble = true; }
      // a trampoline at the bottom of the screen: one free catch each climb, plus any from cards
      if (!p.dead && p.vy > 0 && p.y > camY + viewH - 4 && (modOn('god') || saves < 1 + perk('save'))) {
        if (!modOn('god')) saves++;
        p.y = camY + viewH - 4; p.vy = SPRING; p.squash = 1;
        say('🎪 Saved!'); boing(200, 0.5, 'square', 3); puff(p.x, p.y, 16, '#ff6fb5', 160, 5);
      }
      if (!p.dead && height() >= nextCard) {
        nextCard += 250;
        offerCards(`${height()} m up!`, CARDS, (id) => {
          if (id === 'rocket') p.rocket = ROCKET_TIME * (1 + perk('rocket') * 0.4);
          if (id === 'bubble') p.bubble = true;
        });
      }
      build();
      if (p.y - SIZE > camY + viewH + 30) gameOver();
    }

    // ---------- drawing ----------
    let scale = 1, offX = 0, cssW = 0, cssH = 0;
    function resize() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cssW = r.width; cssH = r.height;
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
      scale = Math.min(r.width / W, r.height / 640) * dpr;
      viewH = canvas.height / scale;
      offX = (canvas.width / scale - W) / 2;
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // sky colors by height: day, sunset, night, space
    const SKY: [number, string, string][] = [
      [0, '#6ec8ff', '#d6f1ff'], [3000, '#ff9a6a', '#ffd8a8'], [6500, '#2b2a6b', '#7a4fa0'], [11000, '#0a0b26', '#1c1f4f'], [20000, '#000000', '#0c0c22'],
    ];
    const mix = (a: string, b: string, t: number) => {
      const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
      const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
      return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
    };
    function sky(h: number): [string, string] {
      for (let i = 0; i < SKY.length - 1; i++) {
        const [h0, t0, b0] = SKY[i], [h1, t1, b1] = SKY[i + 1];
        if (h < h1) { const t = Math.max(0, (h - h0) / (h1 - h0)); return [mix(t0, t1, t), mix(b0, b1, t)]; }
      }
      return [SKY[SKY.length - 1][1], SKY[SKY.length - 1][2]];
    }
    // fixed random stars and clouds
    const STARS = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.4 }));
    const CLOUDS = Array.from({ length: 9 }, (_, i) => ({ x: Math.random(), y: i * 260 + Math.random() * 120, s: 0.6 + Math.random() * 0.8 }));

    function drawPlat(pl: Plat) {
      const x = pl.x, y = pl.y, w = pl.w;
      ctx.save();
      if (pl.fall > 0) { ctx.globalAlpha = Math.max(0, 1 - pl.fall / 1.5); ctx.translate(x + w / 2, y); ctx.rotate(pl.fall * 0.8); ctx.translate(-(x + w / 2), -y); }
      if (pl.kind === 'grass') {
        ctx.fillStyle = '#8a5a2b'; ctx.beginPath(); ctx.roundRect(x, y, w, 14, 6); ctx.fill();
        ctx.fillStyle = '#5ec44a'; ctx.beginPath(); ctx.roundRect(x, y - 2, w, 8, 4); ctx.fill();
        ctx.fillStyle = '#7ee060'; ctx.fillRect(x + 4, y - 1, w - 8, 2);
      } else if (pl.kind === 'move') {
        ctx.fillStyle = '#2f6fd0'; ctx.beginPath(); ctx.roundRect(x, y - 2, w, 14, 7); ctx.fill();
        ctx.fillStyle = '#8fc4ff'; ctx.fillRect(x + 6, y, w - 12, 3);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('◀ ▶', x + w / 2, y + 10);
      } else if (pl.kind === 'jelly') {
        const sq = Math.sin(time * 30) * pl.wob * 3;
        ctx.fillStyle = '#ff6fb5'; ctx.beginPath(); ctx.ellipse(x + w / 2, y + 5 + sq * 0.3, w / 2 + sq, 9 - sq, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(x + w / 2 - 10, y + 1, w / 5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#c9a06a'; ctx.beginPath(); ctx.roundRect(x, y - 2, w, 12, 3); ctx.fill();
        ctx.strokeStyle = '#7a5530'; ctx.lineWidth = 1.5; ctx.beginPath();
        ctx.moveTo(x + w * 0.3, y - 2); ctx.lineTo(x + w * 0.36, y + 4); ctx.lineTo(x + w * 0.3, y + 10);
        ctx.moveTo(x + w * 0.68, y - 2); ctx.lineTo(x + w * 0.62, y + 5); ctx.lineTo(x + w * 0.7, y + 10);
        ctx.stroke();
      }
      if (pl.spring !== undefined) {
        const sx = x + pl.spring, h = 14 + pl.springT * 12;
        ctx.strokeStyle = '#c9ced6'; ctx.lineWidth = 2.5; ctx.beginPath();
        for (let i = 0; i <= 4; i++) { const yy = y - 2 - (h * i) / 4; ctx.lineTo(sx + (i % 2 ? 16 : 4), yy); }
        ctx.stroke();
        ctx.fillStyle = '#e0443c'; ctx.beginPath(); ctx.roundRect(sx, y - 6 - h, 20, 5, 2); ctx.fill();
      }
      ctx.restore();
    }

    function drawItem(it: Item) {
      const bob = Math.sin(time * 4 + it.x) * 3;
      ctx.save(); ctx.translate(it.x, it.y + bob);
      if (it.kind === 'star') {
        ctx.rotate(Math.sin(time * 3 + it.x) * 0.3);
        if (it.gold) { ctx.scale(1.5, 1.5); ctx.shadowColor = '#ffb02e'; ctx.shadowBlur = 16; }
        ctx.beginPath();
        for (let i = 0; i < 10; i++) { const r = i % 2 ? 5 : 11, a = (i / 10) * Math.PI * 2 - Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        ctx.closePath(); ctx.fillStyle = '#ffe14a'; ctx.fill(); ctx.strokeStyle = '#c9971a'; ctx.lineWidth = 1.5; ctx.stroke();
      } else if (it.kind === 'rocket') {
        ctx.fillStyle = '#e0443c'; ctx.beginPath(); ctx.roundRect(-11, -12, 9, 20, 3); ctx.roundRect(2, -12, 9, 20, 3); ctx.fill();
        ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(-10, 8); ctx.lineTo(-6.5, 15 + Math.sin(time * 30) * 2); ctx.lineTo(-3, 8); ctx.moveTo(3, 8); ctx.lineTo(6.5, 15 + Math.cos(time * 30) * 2); ctx.lineTo(10, 8); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(-9, -8, 5, 3); ctx.fillRect(4, -8, 5, 3);
      } else {
        ctx.fillStyle = 'rgba(160,220,255,.35)'; ctx.strokeStyle = '#9fdcff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-4, -4, 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    function drawBug(b: Bug) {
      ctx.save(); ctx.translate(b.x, b.y);
      if (b.squished) { ctx.globalAlpha = Math.max(0, 1 - b.squished); ctx.scale(1.4, 0.35); }
      const flap = Math.sin(time * 40) * 0.5;
      ctx.fillStyle = 'rgba(230,245,255,.85)';
      ctx.beginPath(); ctx.ellipse(-12, -14, 10, 6, -0.5 + flap, 0, Math.PI * 2); ctx.ellipse(12, -14, 10, 6, 0.5 - flap, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7b45c9'; ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9a6ae6'; ctx.beginPath(); ctx.arc(-4, -5, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-6, -1, 5, 0, Math.PI * 2); ctx.arc(6, -1, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(-5, 0, 2.4, 0, Math.PI * 2); ctx.arc(5, 0, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2a1450'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-11, -8); ctx.lineTo(-2, -5); ctx.moveTo(11, -8); ctx.lineTo(2, -5); ctx.moveTo(-4, 9); ctx.quadraticCurveTo(0, 6, 4, 9); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-5, -15); ctx.lineTo(-8, -24); ctx.moveTo(5, -15); ctx.lineTo(8, -24); ctx.stroke();
      ctx.restore();
    }

    function draw() {
      const p = player;
      const viewW = canvas.width / scale;
      const h = -camY / 10;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const [t0, b0] = sky(h);
      const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
      grad.addColorStop(0, t0); grad.addColorStop(1, b0);
      ctx.fillStyle = grad; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);

      // stars come out at night
      const night = Math.max(0, Math.min(1, (h - 4500) / 3000));
      if (night > 0) {
        ctx.fillStyle = `rgba(255,255,255,${night * 0.9})`;
        for (const s of STARS) {
          const yy = ((s.y * viewH * 1.4 - camY * 0.05) % (viewH * 1.4)) - viewH * 0.2;
          ctx.beginPath(); ctx.arc(s.x * viewW, yy, s.r, 0, Math.PI * 2); ctx.fill();
        }
      }
      // clouds drift past slower than the platforms
      const cloudA = Math.max(0, 1 - night) * 0.85;
      if (cloudA > 0) {
        ctx.fillStyle = `rgba(255,255,255,${cloudA})`;
        const span = 9 * 260;
        for (const c of CLOUDS) {
          let yy = (c.y - camY * 0.35) % span; if (yy < 0) yy += span; yy -= 200;
          const xx = ((c.x * viewW + time * 8 * c.s) % (viewW + 200)) - 100;
          ctx.beginPath();
          ctx.arc(xx, yy, 26 * c.s, 0, Math.PI * 2); ctx.arc(xx + 28 * c.s, yy - 10 * c.s, 32 * c.s, 0, Math.PI * 2); ctx.arc(xx + 58 * c.s, yy, 24 * c.s, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // the play column (on wide screens, faint edges show where you wrap around)
      ctx.translate(offX, -camY);
      if (offX > 2) {
        ctx.fillStyle = 'rgba(255,255,255,.08)';
        ctx.fillRect(-4, camY, 4, viewH); ctx.fillRect(W, camY, 4, viewH);
      }
      for (const pl of plats) drawPlat(pl);
      for (const it of items) if (!it.got) drawItem(it);
      for (const b of bugs) drawBug(b);

      // friends, and arrows for the ones off the screen
      if (mode !== 'start') {
        for (const o of friends.others()) {
          const v = o.view;
          if (!v) continue;
          const m = Math.max(0, Math.round(-v.y / 10));
          if (v.y < camY + 6) nameTag(ctx, { name: `▲ ${o.name} ${m} m`, color: o.color }, Math.max(50, Math.min(W - 50, v.x)), camY + 74, 13);
          else if (v.y - SIZE > camY + viewH) nameTag(ctx, { name: `▼ ${o.name} ${m} m`, color: o.color }, Math.max(50, Math.min(W - 50, v.x)), camY + viewH - 10, 13);
          else {
            ctx.save(); ctx.translate(v.x, v.y); ctx.globalAlpha = 0.85;
            if (v.d) { ctx.translate(0, -SIZE / 2); ctx.rotate(time * 9); ctx.translate(0, SIZE / 2); }
            drawJumper(ctx, o.char, SIZE, { squash: 0, arms: v.r ? 1 : v.vy < -150 ? Math.min(1, -v.vy / 900) : 0.1, facing: v.f, t: time, ko: !!v.d });
            if (v.r) { ctx.fillStyle = '#e0443c'; ctx.fillRect(-12, -7, 10, 7); ctx.fillRect(2, -7, 10, 7); }
            if (v.b) { ctx.strokeStyle = 'rgba(160,220,255,.9)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, -SIZE / 2, SIZE * 0.62, 0, Math.PI * 2); ctx.stroke(); }
            ctx.restore();
            nameTag(ctx, o, v.x, v.y - SIZE - 8, 12);
          }
        }
      }

      // the jumper (drawn twice near an edge so wrapping looks smooth)
      const drawMe = (x: number) => {
        ctx.save();
        ctx.translate(x, p.y);
        if (p.dead) { ctx.translate(0, -SIZE / 2); ctx.rotate(p.spin); ctx.translate(0, SIZE / 2); }
        const rising = p.vy < -150;
        drawJumper(ctx, me, SIZE, { squash: p.squash, arms: p.rocket > 0 ? 1 : rising ? Math.min(1, -p.vy / 900) : 0.1, facing: p.facing, t: time, ko: p.dead });
        if (p.rocket > 0) {
          ctx.fillStyle = '#e0443c';
          ctx.fillRect(-12, -7, 10, 7); ctx.fillRect(2, -7, 10, 7);
        }
        if (p.bubble) {
          ctx.strokeStyle = 'rgba(160,220,255,.9)'; ctx.fillStyle = 'rgba(160,220,255,.18)'; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(0, -SIZE / 2, SIZE * 0.62 + Math.sin(time * 6) * 1.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        ctx.restore();
      };
      if (mode !== 'start') drawMe(p.x);
      if (mode !== 'start' && offX < 30) { if (p.x < 30) drawMe(p.x + W + 24); if (p.x > W - 30) drawMe(p.x - W - 24); }

      for (const f of puffs) {
        ctx.globalAlpha = Math.max(0, f.life / f.max);
        ctx.fillStyle = f.color; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // height markers every 100 m
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.translate(offX, -camY);
      ctx.font = 'bold 12px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'left';
      for (let m = Math.ceil(-(camY + viewH) / 1000) * 100; m * 10 <= -camY; m += 100) {
        if (m <= 0) continue;
        const yy = -m * 10;
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(0, yy, 14, 2);
        ctx.fillText(`${m} m`, 4, yy - 4);
      }
      if (saved.best > 0) {
        const yy = -saved.best * 10;
        if (yy > camY && yy < camY + viewH) {
          ctx.setLineDash([8, 6]); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = '#ffd23f'; ctx.textAlign = 'right'; ctx.fillText('🏆 best', W - 4, yy - 5);
        }
      }

      if (flashT > 0) {
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.globalAlpha = Math.min(1, flashT * 2);
        ctx.font = '900 28px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.lineWidth = 5; ctx.strokeStyle = '#2a1a40'; ctx.strokeText(flash, offX + W / 2, viewH * 0.3);
        ctx.fillStyle = '#fff'; ctx.fillText(flash, offX + W / 2, viewH * 0.3);
        ctx.globalAlpha = 1;
      }
    }

    // the character on the start screen, bouncing in place
    function drawMeCard() {
      const t = time;
      meCtx.setTransform(1, 0, 0, 1, 0, 0);
      meCtx.clearRect(0, 0, meCanvas.width, meCanvas.height);
      const hop = Math.abs(Math.sin(t * 3.2));
      meCtx.fillStyle = 'rgba(0,0,0,.18)';
      meCtx.beginPath(); meCtx.ellipse(100, 214, 40 - hop * 12, 7, 0, 0, Math.PI * 2); meCtx.fill();
      meCtx.translate(100, 212 - hop * 40);
      drawJumper(meCtx, me, 170, { squash: hop < 0.15 ? 1 - hop / 0.15 : 0, arms: hop, t, facing: 1 });
    }

    // ---------- loop ----------
    let last = performance.now();
    let acc = 0;
    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (mode === 'play') {
        acc += dt;
        while (acc >= 1 / 120) { step(1 / 120); acc -= 1 / 120; if (mode !== 'play') break; }
        friends.score(height());
        friends.share({ x: Math.round(player.x), y: Math.round(player.y), vy: Math.round(player.vy), f: player.facing, r: player.rocket > 0 ? 1 : 0, b: player.bubble ? 1 : 0, d: player.dead ? 1 : 0 });
        hv('height').textContent = height().toLocaleString();
        hv('stars').textContent = String(stars);
      } else {
        time += dt;
        acc = 0;
      }
      if (mode === 'start') {
        // a gentle demo behind the menu: platforms and sky, no jumper
        camY = -viewH * 0.62;
        if (!plats.length) { plats.push({ x: 0, y: 0, w: W, kind: 'grass', vx: 0, min: 0, max: 0, springT: 0, fall: 0, vy: 0, wob: 0 }); top = 0; build(); }
        drawMeCard();
      }
      draw();
    };
    raf = requestAnimationFrame(frame);
    show();

    // dev hook for testing
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__boing = { player, friends, get mode() { return mode; }, start, plats: () => plats };

    return () => {
      cancelAnimationFrame(raf);
      friends.close();
      ro.disconnect();
      offChar();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      document.removeEventListener('visibilitychange', onHide);
      void audio?.close();
      root.innerHTML = '';
    };
  },
};

export default game;
