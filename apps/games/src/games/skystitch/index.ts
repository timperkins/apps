// Skystitch: a calm stargazing puzzle. Join the stars to stitch pictures into the night sky.
// Tap a star then another (or drag from star to star). Right lines glow, wrong ones just fade.
// No timer, no lives. Found pictures are saved in localStorage.
import './style.css';
import type { GameModule } from '../types';
import { SHAPES, edgeKey, shapeSvg, type Shape } from './shapes';
import { chime, finish, isMuted, nope, setMuted, tap, unlockAudio } from './audio';
import { recordResult } from '../../stats';
import { nameTag, together } from '../../net/together';
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';

const SAVE_KEY = 'skystitch-found-v1';

/** Advanced mode's power cards. */
const CARDS: Card[] = [
  { id: 'time', icon: '🌙', name: 'Longer night', note: 'Every sky starts with 8 more seconds.' },
  { id: 'dew', icon: '⏳', name: 'Star time', note: 'Every right line gives you half a second more.' },
  { id: 'thread', icon: '🧵', name: 'Magic thread', note: 'More of your lines stitch another line for free.', max: 3 },
  { id: 'gold', icon: '🌟', name: 'Golden sky', note: 'One more golden star in every sky.', max: 3 },
  { id: 'calm', icon: '🧹', name: 'Clear sky', note: 'Three fewer extra stars in every sky.', max: 4 },
  { id: 'soft', icon: '🩹', name: 'Oops', note: 'A wrong line costs you a second less.', max: 3 },
];

interface Star { x: number; y: number; r: number; phase: number; shape: boolean; gold?: boolean }
interface Fade { a: number; b: number; t: number }
interface Spark { x: number; y: number; vx: number; vy: number; t: number; life: number }

function loadFound(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(SAVE_KEY) || '[]') as string[]); } catch { return new Set(); }
}
function saveFound(s: Set<string>) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify([...s])); } catch { /* ignore */ }
}

// Small seeded random, so each level's extra stars are always in the same places.
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Skystitch';
    root.innerHTML = `
      <div class="sk">
        <canvas class="sk-sky"></canvas>
        <div class="sk-ui"></div>
      </div>`;
    const wrap = root.querySelector<HTMLDivElement>('.sk')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.sk-sky')!;
    const ui = root.querySelector<HTMLDivElement>('.sk-ui')!;
    const g = canvas.getContext('2d')!;

    const found = loadFound();
    let W = 0, H = 0, dpr = 1;
    let bg: HTMLCanvasElement | null = null;
    let dust: { x: number; y: number; r: number; p: number; s: number }[] = [];

    // Level state
    let level: Shape | null = null;
    let levelIdx = 0;
    let stars: Star[] = []; // the shape's stars first, then the decoys
    let done = new Map<string, number>(); // edge key -> time it was drawn
    let fades: Fade[] = [];
    let sparks: Spark[] = [];
    let selected = -1;
    let dragging = false;
    let lastTried = -1;
    let pointer = { x: 0, y: 0 };
    let hint: { a: number; b: number; t: number } | null = null;
    let completeAt = 0;
    let shooting: { x: number; y: number; vx: number; vy: number; t: number } | null = null;
    let nextShoot = 3000;
    // Advanced mode: stitch the picture before the sun comes up
    let night = 0, nightMax = 0, prev = 0;
    let raf = 0;
    let box = { x: 0, y: 0, s: 1 };

    // Friends on the same picture stitch it together: every line one of you finds shows up for all of you.
    const friends = together<{ l: number; x: number; y: number; a: number }>(root, {
      game: 'skystitch', unit: ' ✨',
      mix: (a, b, f) => (a.l !== b.l ? b : { ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }),
      onChange: () => friends.playing(true),
    });
    friends.playing(true);
    friends.listen<number>('here', (_from, l) => {
      if (level && l === levelIdx && !completeAt && done.size) friends.send('lines', { l, k: [...done.keys()] });
    });
    friends.listen<{ l: number; k: string[] }>('lines', (from, d) => {
      if (!level || !d || d.l !== levelIdx || completeAt || !Array.isArray(d.k)) return;
      let fresh = 0;
      for (const [a, b] of level.lines) {
        const k = edgeKey(a, b);
        if (done.has(k) || !d.k.includes(k)) continue;
        done.set(k, performance.now() + fresh++ * 90);
        if (hint && edgeKey(hint.a, hint.b) === k) hint = null;
        for (const i of [a, b]) burst(sx(stars[i].x), sy(stars[i].y), 5);
      }
      if (!fresh) return;
      chime(done.size - 1);
      renderHud();
      if (done.size === level.lines.length) { friends.say(`You and ${from.name} finished it together!`); complete(); }
    });
    /** A friend in the middle of a picture, if there is one. */
    const buddy = () => friends.others().find((f) => f.view && f.view.l >= 0 && SHAPES[f.view.l]);
    let buddyShown = '';
    function buddyButton() {
      const b = ui.querySelector<HTMLButtonElement>('.sk-buddy');
      if (!b) return;
      const f = buddy(), s = f ? `👥 Help ${f.name}` : '';
      if (s !== buddyShown || b.hidden === !!s) { buddyShown = s; b.textContent = s; b.hidden = !s; }
    }

    // ---------- sizing and the painted background ----------
    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = wrap.clientWidth; H = wrap.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
      paintBackground();
      layout();
    }

    function paintBackground() {
      bg = document.createElement('canvas');
      bg.width = canvas.width; bg.height = canvas.height;
      const b = bg.getContext('2d')!;
      b.scale(dpr, dpr);
      const grad = b.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#070a24');
      grad.addColorStop(0.55, '#141a4a');
      grad.addColorStop(1, '#2d2560');
      b.fillStyle = grad;
      b.fillRect(0, 0, W, H);
      // A soft milky way band
      const r = rng(7);
      b.save();
      b.translate(W / 2, H / 2);
      b.rotate(-0.5);
      for (let i = 0; i < 70; i++) {
        const x = (r() - 0.5) * Math.max(W, H) * 1.6;
        const y = (r() - 0.5) * 120;
        const rad = 40 + r() * 90;
        const mg = b.createRadialGradient(x, y, 0, x, y, rad);
        mg.addColorStop(0, `rgba(${150 + r() * 60},${140 + r() * 40},255,0.045)`);
        mg.addColorStop(1, 'rgba(120,120,255,0)');
        b.fillStyle = mg;
        b.beginPath(); b.arc(x, y, rad, 0, Math.PI * 2); b.fill();
      }
      b.restore();
      // Tiny far-away stars that never move
      for (let i = 0; i < (W * H) / 900; i++) {
        b.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.35})`;
        b.fillRect(r() * W, r() * H, 1, 1);
      }
      // Moon
      const mx = 52, my = Math.max(110, H * 0.16);
      const halo = b.createRadialGradient(mx, my, 10, mx, my, 70);
      halo.addColorStop(0, 'rgba(255,244,214,0.25)');
      halo.addColorStop(1, 'rgba(255,244,214,0)');
      b.fillStyle = halo; b.beginPath(); b.arc(mx, my, 70, 0, Math.PI * 2); b.fill();
      b.fillStyle = '#fff3d1'; b.beginPath(); b.arc(mx, my, 20, 0, Math.PI * 2); b.fill();
      b.fillStyle = '#141a4a'; b.beginPath(); b.arc(mx + 9, my - 5, 18, 0, Math.PI * 2); b.fill();
      // Hills and pine trees along the bottom
      const hillY = H - 46;
      b.fillStyle = '#1b1640';
      b.beginPath(); b.moveTo(0, H);
      for (let x = 0; x <= W + 20; x += 20) b.lineTo(x, hillY - 18 - Math.sin(x / 140) * 16 - Math.sin(x / 53) * 5);
      b.lineTo(W, H); b.fill();
      b.fillStyle = '#0e0b26';
      b.beginPath(); b.moveTo(0, H);
      for (let x = 0; x <= W + 20; x += 20) b.lineTo(x, hillY + 8 - Math.sin(x / 90 + 2) * 10);
      b.lineTo(W, H); b.fill();
      for (let i = 0; i < W / 70; i++) {
        const x = r() * W, h = 18 + r() * 26, y = hillY + 10 - Math.sin(x / 90 + 2) * 10;
        b.beginPath(); b.moveTo(x, y - h); b.lineTo(x + h * 0.28, y + 2); b.lineTo(x - h * 0.28, y + 2); b.fill();
      }
      // A little lit window in a cabin on the hill
      const cx = W * 0.78, cy = hillY + 6 - Math.sin(cx / 90 + 2) * 10;
      b.fillStyle = '#0e0b26';
      b.fillRect(cx - 14, cy - 14, 28, 16);
      b.beginPath(); b.moveTo(cx - 18, cy - 13); b.lineTo(cx, cy - 26); b.lineTo(cx + 18, cy - 13); b.fill();
      b.fillStyle = '#ffd27a'; b.fillRect(cx - 5, cy - 9, 7, 6);

      // Twinkling stars drawn each frame
      dust = [];
      for (let i = 0; i < (W * H) / 6000; i++) dust.push({ x: r() * W, y: r() * (H - 60), r: 0.6 + r() * 1.1, p: r() * 6.28, s: 0.6 + r() * 1.6 });
    }

    // Fit the 0–10 grid into the space between the top bar and the bottom buttons.
    function layout() {
      const top = 96, bottom = 96;
      const s = Math.max(120, Math.min(W - 48, H - top - bottom, 620));
      box = { x: (W - s) / 2, y: top + (H - top - bottom - s) / 2, s };
    }
    const sx = (gx: number) => box.x + (gx / 10) * box.s;
    const sy = (gy: number) => box.y + (gy / 10) * box.s;

    // ---------- levels ----------
    function startLevel(i: number) {
      levelIdx = i;
      level = SHAPES[i];
      const r = rng(1000 + i * 77);
      stars = level.stars.map(([x, y]) => ({ x, y, r: 0.9 + r() * 0.35, phase: r() * 6.28, shape: true }));
      // Extra stars that are not part of the picture, kept away from its lines.
      const extra = modOn('clear') ? 0 : Math.max(0, 4 + Math.min(6, Math.floor(i / 2)) + (advanced() ? 4 : 0) - 3 * perk('calm'));
      let tries = 0;
      while (stars.length < level.stars.length + extra && tries++ < 2000) {
        const x = -0.5 + r() * 11, y = -0.5 + r() * 11;
        if (stars.some((s) => Math.hypot(s.x - x, s.y - y) < 1.5)) continue;
        if (level.lines.some(([a, b]) => segDist(x, y, ...level!.stars[a], ...level!.stars[b]) < 0.9)) continue;
        stars.push({ x, y, r: 0.8 + r() * 0.35, phase: r() * 6.28, shape: false });
      }
      if (advanced()) {
        for (let n = 1 + perk('gold'); n > 0; n--) {
          const plain = stars.slice(0, level.stars.length).filter((s) => !s.gold);
          if (plain.length) plain[Math.floor(Math.random() * plain.length)].gold = true;
        }
      }
      nightMax = night = 16 + level.lines.length * 2.6 + 8 * perk('time');
      done = new Map(); fades = []; sparks = []; hint = null;
      selected = -1; dragging = false; completeAt = 0;
      renderHud();
      friends.send('here', i);
    }

    function starAt(px: number, py: number) {
      const reach = Math.max(22, box.s * 0.055);
      let best = -1, bd = reach;
      stars.forEach((s, i) => {
        const d = Math.hypot(sx(s.x) - px, sy(s.y) - py);
        if (d < bd) { bd = d; best = i; }
      });
      return best;
    }

    function isLine(a: number, b: number) {
      return level!.lines.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
    }

    /** Try to join two stars. Returns true for a right line. */
    function attempt(a: number, b: number, loud: boolean) {
      if (!level || a === b) return false;
      if (isLine(a, b)) {
        const k = edgeKey(a, b);
        if (!done.has(k)) {
          done.set(k, performance.now());
          friends.send('lines', { l: levelIdx, k: [k] });
          chime(done.size - 1);
          if (hint && edgeKey(hint.a, hint.b) === k) hint = null;
          for (const i of [a, b]) burst(sx(stars[i].x), sy(stars[i].y), 6);
          gameEvent('score');
          if (advanced()) night = Math.min(nightMax, night + 1 + 0.5 * perk('dew'));
          let free = modOn('chain') ? 1 : 0;
          if (perk('thread') && done.size % (6 - perk('thread')) === 0) free++;
          for (const i of [a, b]) if (stars[i].gold) { stars[i].gold = false; free += 2; burst(sx(stars[i].x), sy(stars[i].y), 26); }
          while (free-- > 0) stitchFree(b);
          renderHud();
          if (done.size === level.lines.length) complete();
        }
        return true;
      }
      if (loud) {
        fades.push({ a, b, t: performance.now() }); nope();
        if (advanced()) night -= Math.max(0, 3 - perk('soft'));
      }
      return false;
    }

    /** Stitches one missing line by itself, near star `at` if there is one. */
    function stitchFree(at: number) {
      const left = level!.lines.filter(([a, b]) => !done.has(edgeKey(a, b)));
      const l = left.find(([a, b]) => a === at || b === at) ?? left[0];
      if (!l) return;
      done.set(edgeKey(l[0], l[1]), performance.now() + 120);
      if (hint && edgeKey(hint.a, hint.b) === edgeKey(l[0], l[1])) hint = null;
      for (const i of l) burst(sx(stars[i].x), sy(stars[i].y), 8);
    }

    /** Advanced mode: the night runs out and this sky starts again. */
    function nightTick(dt: number) {
      if (!level || completeAt || !advanced()) return;
      night -= dt;
      if (night > 0) return;
      nope();
      startLevel(levelIdx);
      const tip = ui.querySelector('.sk-tip');
      if (tip) tip.textContent = '🌅 The sun came up! Try this sky again.';
    }

    function complete() {
      completeAt = performance.now();
      selected = -1; dragging = false; hint = null;
      const first = !found.has(level!.id);
      found.add(level!.id);
      saveFound(found);
      recordResult({ game: 'skystitch', outcome: 'win' });
      setTimeout(finish, 250);
      level!.stars.forEach(([x, y]) => burst(sx(x), sy(y), 14));
      const at = level;
      setTimeout(() => { if (level !== at || !completeAt) return; showDone(first); offerCards(`${at!.name} is stitched!`, CARDS); }, 1400);
    }

    function burst(x: number, y: number, n: number) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = 30 + Math.random() * 90;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: performance.now(), life: 600 + Math.random() * 700 });
      }
    }

    function giveHint() {
      if (!level || completeAt) return;
      const left = level.lines.find(([a, b]) => !done.has(edgeKey(a, b)));
      if (!left) return;
      // Start from the chosen star if it has a missing line
      const fromSel = selected >= 0 ? level.lines.find(([a, b]) => (a === selected || b === selected) && !done.has(edgeKey(a, b))) : undefined;
      const [a, b] = fromSel ?? left;
      hint = { a, b, t: performance.now() };
      tap();
    }

    // ---------- screens ----------
    function menu() {
      level = null;
      stars = []; sparks = [];
      const next = SHAPES.findIndex((s) => !found.has(s.id));
      ui.innerHTML = `
        <button class="sk-round sk-exit" data-b="exit" title="Back to games">✕</button>
        <div class="sk-menu">
          <h1>Skystitch</h1>
          <p class="sk-sub">Join the stars and find the pictures hiding in the night sky.</p>
          <button class="sk-btn sk-play" data-b="play">${found.size === 0 ? '✨ Start stargazing' : next < 0 ? '✨ Play again' : '✨ Keep stargazing'}</button>
          <button class="sk-btn alt sk-buddy" data-b="buddy" hidden></button>
          <p class="sk-count">${found.size} of ${SHAPES.length} pictures found${found.size === SHAPES.length ? ' · the whole sky is stitched! 🌙' : ''}</p>
          <div class="sk-grid">
            ${SHAPES.map((s, i) => `
              <button class="sk-card ${found.has(s.id) ? 'found' : ''}" data-level="${i}">
                ${shapeSvg(s, found.has(s.id) ? 'all' : 'none')}
                <span>${found.has(s.id) ? s.name.replace(/^The /, '') : '?'}</span>
              </button>`).join('')}
          </div>
        </div>`;
    }

    function renderHud() {
      if (!level) return;
      const doneKeys = new Set(done.keys());
      const total = level.lines.length;
      ui.innerHTML = `
        <button class="sk-round sk-exit" data-b="menu" title="All pictures">✕</button>
        <div class="sk-top">
          <div class="sk-title">Picture ${levelIdx + 1} of ${SHAPES.length}</div>
          <div class="sk-lines">${'<i class="on"></i>'.repeat(done.size)}${'<i></i>'.repeat(total - done.size)}</div>
        </div>
        <div class="sk-map" title="Sky map: join the stars like this">${shapeSvg(level, doneKeys)}<small>sky map</small></div>
        <div class="sk-bottom">
          <button class="sk-round" data-b="hint" title="Show me a line">💡</button>
          <button class="sk-round" data-b="mute" title="Sound">${isMuted() ? '🔇' : '🔊'}</button>
        </div>
        <div class="sk-tip">${done.size === 0 && levelIdx === 0 ? 'Tap a star, then tap another star to join them. You can drag too!' : ''}</div>`;
    }

    function showDone(first: boolean) {
      if (!level) return;
      const last = levelIdx === SHAPES.length - 1;
      const panel = document.createElement('div');
      panel.className = 'sk-done';
      panel.innerHTML = `
        <div class="sk-done-card">
          <div class="sk-done-pic">${shapeSvg(level, 'all')}</div>
          <h2>${first ? 'You found' : 'It’s'} ${level.name}!</h2>
          <p>${level.story}</p>
          <div class="sk-done-btns">
            <button class="sk-btn alt" data-b="menu">All pictures</button>
            <button class="sk-btn" data-b="${last ? 'menu' : 'next'}">${last ? '🌙 Done' : 'Next sky ▶'}</button>
          </div>
        </div>`;
      ui.appendChild(panel);
    }

    // ---------- input ----------
    function localPoint(e: PointerEvent) {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    function onDown(e: PointerEvent) {
      unlockAudio();
      if (!level || completeAt) return;
      pointer = localPoint(e);
      const s = starAt(pointer.x, pointer.y);
      if (s < 0) { selected = -1; return; }
      dragging = true;
      lastTried = s;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      if (selected >= 0 && s !== selected) attempt(selected, s, true);
      else tap();
      if (completeAt) { dragging = false; return; }
      selected = s;
      document.querySelector('.sk-tip')?.replaceChildren();
    }

    function onMove(e: PointerEvent) {
      pointer = localPoint(e);
      if (!dragging || selected < 0 || completeAt) return;
      const s = starAt(pointer.x, pointer.y);
      if (s < 0) { lastTried = -1; return; }
      if (s === selected || s === lastTried) return;
      lastTried = s;
      // While dragging, only right lines count, so sliding past a star is never a mistake.
      if (attempt(selected, s, false) && !completeAt) selected = s;
    }

    function onUp() { dragging = false; }

    function onClick(e: MouseEvent) {
      unlockAudio();
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-b],[data-level]');
      if (!t) return;
      const b = t.dataset.b;
      if (t.dataset.level) startLevel(Number(t.dataset.level));
      else if (b === 'exit') onExit();
      else if (b === 'menu') menu();
      else if (b === 'play') { const n = SHAPES.findIndex((s) => !found.has(s.id)); startLevel(n < 0 ? 0 : n); }
      else if (b === 'buddy') { const f = buddy(); if (f) startLevel(Math.round(f.view!.l)); }
      else if (b === 'next') startLevel((levelIdx + 1) % SHAPES.length);
      else if (b === 'hint') giveHint();
      else if (b === 'mute') { setMuted(!isMuted()); t.textContent = isMuted() ? '🔇' : '🔊'; }
    }

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { if (level) menu(); else onExit(); }
      else if (e.key === 'h' || e.key === 'H') giveHint();
    }

    // ---------- drawing ----------
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (bg) g.drawImage(bg, 0, 0, W, H);
      else { g.fillStyle = '#0a0d2c'; g.fillRect(0, 0, W, H); }

      const tsec = now / 1000;
      for (const d of dust) {
        g.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(tsec * d.s + d.p));
        g.fillStyle = '#fff';
        g.beginPath(); g.arc(d.x, d.y, d.r, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
      drawShootingStar(now);

      nightTick(Math.min(0.1, (now - prev) / 1000)); prev = now;
      friends.score(found.size);
      friends.share({ l: level && !completeAt ? levelIdx : -1, x: ((pointer.x - box.x) / box.s) * 10, y: ((pointer.y - box.y) / box.s) * 10, a: selected });
      if (level) drawLevel(now, tsec); else buddyButton();
      if (level && !completeAt) for (const f of friends.others()) {
        const v = f.view;
        if (!v || v.l !== levelIdx) continue;
        const x = sx(v.x), y = sy(v.y), s = stars[v.a];
        if (s) { g.strokeStyle = f.color; g.globalAlpha = 0.6; g.lineWidth = 2; g.setLineDash([4, 6]); g.beginPath(); g.moveTo(sx(s.x), sy(s.y)); g.lineTo(x, y); g.stroke(); g.setLineDash([]); }
        g.globalAlpha = 0.9; g.fillStyle = f.color;
        g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1;
        nameTag(g, f, x, y - 12);
      }
      drawSparks(now);
    }

    function drawShootingStar(now: number) {
      if (!shooting && now > nextShoot) {
        shooting = { x: Math.random() * W * 0.7 + W * 0.2, y: Math.random() * H * 0.3, vx: -(300 + Math.random() * 200), vy: 140 + Math.random() * 80, t: now };
        nextShoot = now + 6000 + Math.random() * 9000;
      }
      if (!shooting) return;
      const age = (now - shooting.t) / 1000;
      if (age > 1.1) { shooting = null; return; }
      const x = shooting.x + shooting.vx * age, y = shooting.y + shooting.vy * age;
      const tail = g.createLinearGradient(x, y, x - shooting.vx * 0.25, y - shooting.vy * 0.25);
      const a = Math.sin((age / 1.1) * Math.PI);
      tail.addColorStop(0, `rgba(255,255,255,${0.9 * a})`);
      tail.addColorStop(1, 'rgba(255,255,255,0)');
      g.strokeStyle = tail; g.lineWidth = 2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - shooting.vx * 0.25, y - shooting.vy * 0.25); g.stroke();
    }

    function drawLevel(now: number, tsec: number) {
      const lv = level!;
      const glow = completeAt ? Math.min(1, (now - completeAt) / 900) : 0;

      // Hint: a faint dotted guide between the two stars
      if (hint) {
        const age = (now - hint.t) / 1000;
        if (age > 3.5) hint = null;
        else {
          const a = stars[hint.a], b = stars[hint.b];
          g.save();
          g.globalAlpha = Math.min(1, age * 3) * Math.min(1, (3.5 - age) * 2) * (0.55 + 0.3 * Math.sin(age * 6));
          g.strokeStyle = '#ffe9a8'; g.lineWidth = 2; g.setLineDash([3, 9]); g.lineCap = 'round';
          g.beginPath(); g.moveTo(sx(a.x), sy(a.y)); g.lineTo(sx(b.x), sy(b.y)); g.stroke();
          g.restore();
        }
      }

      // The sky guide mod always shows the next line
      if (modOn('guide') && !completeAt) {
        const next = lv.lines.find(([a, b]) => (a === selected || b === selected) && !done.has(edgeKey(a, b))) ?? lv.lines.find(([a, b]) => !done.has(edgeKey(a, b)));
        if (next) {
          g.save(); g.globalAlpha = 0.5; g.strokeStyle = '#ffe9a8'; g.lineWidth = 2; g.setLineDash([3, 9]);
          g.beginPath(); g.moveTo(sx(stars[next[0]].x), sy(stars[next[0]].y)); g.lineTo(sx(stars[next[1]].x), sy(stars[next[1]].y)); g.stroke();
          g.restore();
        }
      }
      // Advanced mode: how much night is left, and the sky turning pink as the sun comes up
      if (advanced() && !completeAt) {
        const k = Math.max(0, night / nightMax);
        if (k < 0.35) {
          const dawn = g.createLinearGradient(0, H * 0.4, 0, H);
          dawn.addColorStop(0, 'rgba(255,140,120,0)'); dawn.addColorStop(1, `rgba(255,150,110,${0.55 * (1 - k / 0.35)})`);
          g.fillStyle = dawn; g.fillRect(0, 0, W, H);
        }
        const bw = Math.min(200, W * 0.3), bx = (W - bw) / 2, by = 62;
        g.fillStyle = 'rgba(10,12,40,.6)'; g.fillRect(bx, by, bw, 10);
        g.fillStyle = k < 0.25 ? '#ff9a7a' : '#ffe2a0'; g.fillRect(bx, by, bw * k, 10);
        g.font = '14px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('🌙', bx - 14, by + 10); g.fillText('🌅', bx + bw + 14, by + 10);
      }

      // Wrong lines fade away
      fades = fades.filter((f) => now - f.t < 700);
      for (const f of fades) {
        const k = 1 - (now - f.t) / 700;
        const a = stars[f.a], b = stars[f.b];
        const wob = Math.sin((now - f.t) / 25) * 3 * k;
        g.strokeStyle = `rgba(255,140,170,${0.6 * k})`; g.lineWidth = 2; g.setLineDash([6, 6]);
        g.beginPath(); g.moveTo(sx(a.x), sy(a.y) + wob); g.lineTo(sx(b.x), sy(b.y) - wob); g.stroke();
        g.setLineDash([]);
      }

      // The lines you found, growing out from the first star
      g.lineCap = 'round';
      for (const [a, b] of lv.lines) {
        const at = done.get(edgeKey(a, b));
        if (at === undefined) continue;
        const p = Math.max(0, Math.min(1, (now - at) / 260));
        const x1 = sx(stars[a].x), y1 = sy(stars[a].y);
        const x2 = x1 + (sx(stars[b].x) - x1) * p, y2 = y1 + (sy(stars[b].y) - y1) * p;
        g.strokeStyle = `rgba(255,214,120,${0.18 + glow * 0.2})`; g.lineWidth = 9 + glow * 6;
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
        g.strokeStyle = glow ? `rgba(255,${236 + glow * 19},${190 + glow * 60},1)` : '#ffe2a0'; g.lineWidth = 2.5 + glow;
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      }

      // Rubber band while dragging
      if (dragging && selected >= 0) {
        const s = stars[selected];
        g.strokeStyle = 'rgba(200,220,255,.45)'; g.lineWidth = 2; g.setLineDash([4, 6]);
        g.beginPath(); g.moveTo(sx(s.x), sy(s.y)); g.lineTo(pointer.x, pointer.y); g.stroke();
        g.setLineDash([]);
      }

      // Stars
      const unit = box.s / 100;
      stars.forEach((s, i) => {
        const x = sx(s.x), y = sy(s.y);
        let r = Math.max(3, unit * 1.25) * s.r * (1 + 0.12 * Math.sin(tsec * 2 + s.phase));
        let fade = 1;
        if (completeAt) {
          if (s.shape) r *= 1 + 0.35 * glow;
          else fade = 1 - glow * 0.75;
        }
        const halo = g.createRadialGradient(x, y, 0, x, y, r * 4.5);
        const warm = s.gold || (s.shape && completeAt);
        halo.addColorStop(0, warm ? 'rgba(255,226,150,.55)' : 'rgba(190,210,255,.45)');
        halo.addColorStop(1, 'rgba(190,210,255,0)');
        g.globalAlpha = fade;
        g.fillStyle = halo; g.beginPath(); g.arc(x, y, r * 4.5, 0, Math.PI * 2); g.fill();
        // four-point sparkle
        g.fillStyle = warm ? '#fff3cf' : '#f4f7ff';
        g.beginPath();
        const k = r * 2.4, w = r * 0.45;
        g.moveTo(x, y - k); g.quadraticCurveTo(x + w, y - w, x + k, y); g.quadraticCurveTo(x + w, y + w, x, y + k);
        g.quadraticCurveTo(x - w, y + w, x - k, y); g.quadraticCurveTo(x - w, y - w, x, y - k); g.fill();
        g.beginPath(); g.arc(x, y, r * 0.8, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1;

        const ring = (col: string, rr: number) => {
          g.strokeStyle = col; g.lineWidth = 2;
          g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.stroke();
        };
        if (s.gold && !completeAt) ring(`rgba(255,214,90,${0.5 + 0.4 * Math.sin(tsec * 3 + s.phase)})`, r * 3.6);
        if (modOn('glow') && !completeAt && lv.lines.some(([a, b]) => (a === i || b === i) && !done.has(edgeKey(a, b)))) ring('rgba(140,255,190,.75)', r * 2.6);
        if (i === selected) ring(`rgba(150,230,255,${0.7 + 0.3 * Math.sin(tsec * 6)})`, r * 3 + 2 * Math.sin(tsec * 4));
        if (hint && (i === hint.a || i === hint.b)) {
          const age = (now - hint.t) / 1000;
          ring(`rgba(255,233,168,${Math.max(0, 1 - (age % 1))})`, r * 2.5 + (age % 1) * r * 5);
        }
      });

      // Name in the sky once it is done
      if (completeAt) {
        g.globalAlpha = glow;
        g.fillStyle = '#ffeec2';
        g.font = `800 ${Math.max(18, Math.min(30, box.s / 16))}px ui-rounded, system-ui, sans-serif`;
        g.textAlign = 'center';
        g.shadowColor = 'rgba(255,210,120,.8)'; g.shadowBlur = 16;
        g.fillText(lv.name, W / 2, Math.max(box.y - 14, 84));
        g.shadowBlur = 0; g.globalAlpha = 1;
      }
    }

    function drawSparks(now: number) {
      sparks = sparks.filter((p) => now - p.t < p.life);
      for (const p of sparks) {
        const age = (now - p.t) / 1000;
        const k = 1 - (now - p.t) / p.life;
        const x = p.x + p.vx * age, y = p.y + p.vy * age + 20 * age * age;
        g.fillStyle = `rgba(255,236,180,${k})`;
        g.beginPath(); g.arc(x, y, 1.6 * k + 0.4, 0, Math.PI * 2); g.fill();
      }
    }

    // ---------- go ----------
    resetPerks();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    ui.addEventListener('click', onClick);
    window.addEventListener('keydown', onKey);
    menu();
    raf = requestAnimationFrame(frame);

    return () => {
      friends.close();
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      root.innerHTML = '';
    };
  },
};

export default game;
