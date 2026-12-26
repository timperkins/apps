// Breezy Isle: a chill tiny island builder. Paint land, plant trees, build houses and watch
// little islanders wander around. There is no way to lose; wishes are gentle optional goals.
import './style.css';
import type { GameModule } from '../types';
import { recordResult } from '../../stats';
import { nameTag, together } from '../../net/together';
import { visits } from '../../net/visit';
import {
  N, TOOLS, WISHES, apply, count, idx, isGround, startIsland, surpriseIsland, walkable, moreWish, type MoreWish,
  type Island, type ToolId, type Tile,
} from './world';
import { drawBlock, drawFoam, drawIslander, drawObj, drawToolIcon, drawWater, groundHeight, inDiamond, tileCenter, type Glow, type View } from './render';
import { chime, isMuted, plop, setMuted, swish } from './audio';

const SAVE = 'breezy-isle-v1';

interface Save { isle: Island; night: boolean; wishes: string[]; tool: ToolId; won?: boolean; more?: MoreWish; extra?: number }

interface Islander {
  fx: number; fy: number; tx: number; ty: number; p: number; wait: number;
  look: number; flip: boolean; walk: number; heart: number;
}
interface Spark { x: number; y: number; vx: number; vy: number; life: number; c: string; r: number }

function load(): Save | null {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE) || 'null') as Save | null;
    if (s && Array.isArray(s.isle) && s.isle.length === N * N) return s;
  } catch { /* ignore */ }
  return null;
}

const SPARK_COLS: Record<string, string[]> = {
  grass: ['#7be36a', '#b8f59e'], sand: ['#ffe9a8', '#f3d07a'], path: ['#e9c891', '#fff0c8'], water: ['#bdf0ff', '#ffffff'],
  tree: ['#6fd35a', '#ffffff'], pine: ['#4fbf6f', '#ffffff'], palm: ['#7be36a', '#fff3a0'], flowers: ['#ff8fb8', '#ffe066', '#ffffff'],
  bush: ['#6fd35a', '#ff8fb8'], rock: ['#cfd5df', '#ffffff'], house: ['#ffe066', '#ffffff', '#ff8fb8'], windmill: ['#fff', '#ffe066'],
  lighthouse: ['#ff6b81', '#fff'], campfire: ['#ffb347', '#ffe066'], boat: ['#fff', '#bdf0ff'], erase: ['#ffffff', '#e0e0e0'],
};

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Breezy Isle';
    const saved = load();
    let isle: Island = saved?.isle ?? startIsland();
    let night = saved?.night ?? false;
    let wishes = new Set<string>(saved?.wishes ?? []);
    /** The islanders' next wish once the first ones are done, and how many of those came true. */
    let more: MoreWish | undefined = saved?.more;
    let extra = saved?.extra ?? 0;
    let tool: ToolId = saved?.tool ?? 'house';
    let won = saved?.won ?? false;
    const undo: string[] = [];
    let kept: Island | null = null; // your own island while you build on a friend's

    root.innerHTML = `
      <div class="bi">
        <canvas class="bi-cv"></canvas>
        <div class="bi-top">
          <button class="bi-btn" data-b="exit" title="Back to games">✕</button>
          <div class="bi-title">Breezy Isle</div>
          <div class="bi-topr">
            <button class="bi-btn bi-wish" data-b="wishes" title="Wishes">⭐ <span></span></button>
            <button class="bi-btn" data-b="night" title="Day / night">🌙</button>
            <button class="bi-btn" data-b="undo" title="Undo (Ctrl+Z)">↩️</button>
            <button class="bi-btn" data-b="surprise" title="Surprise island">🎲</button>
            <button class="bi-btn" data-b="new" title="Fresh island">🌱</button>
            <button class="bi-btn" data-b="mute" title="Sound">🔊</button>
          </div>
        </div>
        <div class="bi-tools">${TOOLS.map((t) => `
          <button class="bi-tool" data-tool="${t.id}" title="${t.name}"><canvas width="96" height="96"></canvas><span>${t.name}</span></button>`).join('')}
        </div>
        <div class="bi-panel" hidden>
          <h2>⭐ Island wishes</h2>
          <p>Just for fun. Do them in any order, or not at all!</p>
          <ul></ul>
          <button class="bi-big" data-b="close">Okay!</button>
        </div>
        <div class="bi-toast"></div>
        <div class="bi-hint">Pick a thing, then tap or drag on the island ✨</div>
      </div>`;
    const el = root.querySelector<HTMLDivElement>('.bi')!;
    const cv = el.querySelector<HTMLCanvasElement>('.bi-cv')!;
    const ctx = cv.getContext('2d')!;
    const toolsEl = el.querySelector<HTMLDivElement>('.bi-tools')!;
    const panel = el.querySelector<HTMLDivElement>('.bi-panel')!;
    const toastEl = el.querySelector<HTMLDivElement>('.bi-toast')!;
    const hintEl = el.querySelector<HTMLDivElement>('.bi-hint')!;
    const nightBtn = el.querySelector<HTMLButtonElement>('[data-b="night"]')!;
    const muteBtn = el.querySelector<HTMLButtonElement>('[data-b="mute"]')!;
    const wishCount = el.querySelector<HTMLSpanElement>('.bi-wish span')!;

    toolsEl.querySelectorAll<HTMLButtonElement>('.bi-tool').forEach((b) => drawToolIcon(b.querySelector('canvas')!, b.dataset.tool!));

    // ---- state that isn't saved ----
    const born = new Float64Array(N * N).fill(-10); // when each tile's thing popped in
    let islanders: Islander[] = [];
    let sparks: Spark[] = [];
    let nightT = night ? 1 : 0;
    let time = 0;
    let hover = -1;
    let painting = false;
    let strokeSnap: string | null = null; // the island before this stroke, saved for undo on the first change
    let lastTile = -1;
    let noteN = 0;
    let view: View = { u: 40, ox: 0, oy: 0 };
    let W = 0, H = 0, dpr = 1;
    let gulls: { x: number; y: number; v: number; ph: number }[] = [];
    let fish: { i: number; t: number } | null = null;
    const clouds = Array.from({ length: 3 }, (_, i) => ({ x: Math.random(), y: 0.02 + i * 0.035 + Math.random() * 0.02, s: 0.6 + Math.random() * 0.6, v: 0.004 + Math.random() * 0.006 }));
    const stars = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random() * 0.6, p: Math.random() * 6 }));

    function save() {
      try { localStorage.setItem(SAVE, JSON.stringify({ isle: kept ?? isle, night, wishes: [...wishes], tool, won, more, extra } satisfies Save)); } catch { /* ignore */ }
    }

    function selectTool(t: ToolId) {
      tool = t;
      toolsEl.querySelectorAll<HTMLButtonElement>('.bi-tool').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
      save();
    }

    function refreshButtons() {
      nightBtn.textContent = night ? '☀️' : '🌙';
      muteBtn.textContent = isMuted() ? '🔇' : '🔊';
      wishCount.textContent = more ? String(WISHES.length + extra) : `${wishes.size}/${WISHES.length}`;
    }

    let toastTimer = 0;
    function toast(msg: string, ms = 2600) {
      toastEl.textContent = msg;
      toastEl.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), ms);
    }

    function confetti(x: number, y: number, n: number) {
      const cols = ['#ff6b81', '#ffd23f', '#6bd66b', '#4dabf7', '#b197fc', '#fff'];
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 6;
        sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 4, life: 1.4 + Math.random() * 0.6, c: cols[i % cols.length], r: 2 + Math.random() * 3 });
      }
    }

    function checkWishes() {
      if (kept) return; // wishes are for your own island
      const n = count(isle);
      let fresh = '';
      for (const w of WISHES) if (!wishes.has(w.id) && w.done(n, night)) { wishes.add(w.id); fresh = w.text; }
      if (fresh) {
        chime();
        confetti(W / 2, H * 0.4, 70);
        if (wishes.size === WISHES.length && !won) {
          won = true;
          recordResult({ game: 'breezy-isle', outcome: 'win' });
          toast('🏝️ Every wish came true! Your island is perfect!', 4500);
          confetti(W * 0.25, H * 0.4, 60); confetti(W * 0.75, H * 0.4, 60);
        } else toast(`⭐ Wish granted: ${fresh}!`);
      }
      if (wishes.size === WISHES.length) {
        if (more && n(more.k) >= more.need) {
          extra++;
          chime();
          confetti(W / 2, H * 0.4, 50);
          const was = more;
          more = moreWish(n, was.k);
          toast(`⭐ ${was.text}: done! Next wish: ${more.text}`, 4000);
        }
        more ??= moreWish(n);
      }
      refreshButtons();
    }

    function renderWishes() {
      panel.querySelector('ul')!.innerHTML = WISHES.map((w) => `<li class="${wishes.has(w.id) ? 'done' : ''}">${wishes.has(w.id) ? '⭐' : '☆'} ${w.text}</li>`).join('')
        + (more ? `<li>☆ <b>New wish:</b> ${more.text}</li>` : '');
    }

    // ---- islanders: one per house ----
    function syncIslanders() {
      const houses = isle.map((t, i) => (t.o?.k === 'house' ? i : -1)).filter((i) => i >= 0);
      const want = Math.min(houses.length, 24);
      while (islanders.length > want) islanders.pop();
      while (islanders.length < want) {
        const h = houses[islanders.length % houses.length];
        const x = h % N, y = Math.floor(h / N);
        islanders.push({ fx: x, fy: y, tx: x, ty: y, p: 1, wait: Math.random() * 2, look: Math.floor(Math.random() * 400), flip: false, walk: 0, heart: 0 });
      }
    }

    function stepIslanders(dt: number) {
      for (const m of islanders) {
        if (m.heart > 0) m.heart -= dt;
        if (m.p < 1) {
          m.p = Math.min(1, m.p + dt / 1.1);
          m.walk += dt * 2.2;
          continue;
        }
        m.fx = m.tx; m.fy = m.ty;
        if (m.wait > 0) { m.wait -= dt; continue; }
        const here = isle[idx(m.tx, m.ty)];
        if (here.g === 'water') { // the ground went away: hop back to a house
          const houses = isle.map((t, i) => (t.o?.k === 'house' ? i : -1)).filter((i) => i >= 0);
          if (houses.length) { const h = houses[Math.floor(Math.random() * houses.length)]; m.fx = m.tx = h % N; m.fy = m.ty = Math.floor(h / N); }
          continue;
        }
        const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]]
          .map(([dx, dy]) => [m.tx + dx, m.ty + dy])
          .filter(([x, y]) => x >= 0 && y >= 0 && x < N && y < N && walkable(isle[idx(x, y)]));
        if (!opts.length) { m.wait = 1; continue; }
        // islanders like paths
        const paths = opts.filter(([x, y]) => isle[idx(x, y)].g === 'path');
        const pool = paths.length && Math.random() < 0.7 ? paths : opts;
        const [nx, ny] = pool[Math.floor(Math.random() * pool.length)];
        m.tx = nx; m.ty = ny; m.p = 0;
        // facing: screen x grows with (x - y)
        m.flip = (nx - ny) - (m.fx - m.fy) < 0;
        m.wait = Math.random() < 0.3 ? 0.5 + Math.random() * 2.5 : 0;
        if (Math.random() < 0.06) m.heart = 1.6;
      }
    }

    // ---- layout: the camera fits the island plus a 2-tile border of sea, and zooms out as it grows ----
    let goal: View = view;
    function fitGoal() {
      const top = 58, bottom = toolsEl.offsetHeight + 10;
      const availH = H - top - bottom, availW = W - 16;
      let x0 = N, x1 = -1, y0 = N, y1 = -1;
      isle.forEach((t, i) => {
        if (t.g === 'water' && !t.o) return;
        const x = i % N, y = Math.floor(i / N);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      });
      if (x1 < 0) { x0 = y0 = N / 2 - 2; x1 = y1 = N / 2 + 1; }
      const pad = W < 600 ? 1 : 2;
      x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(N - 1, x1 + pad); y1 = Math.min(N - 1, y1 + pad);
      const a0 = x0 - y1, a1 = x1 - y0, b0 = x0 + y0, b1 = x1 + y1;
      const u = Math.max(14, Math.min(120, availW / ((a1 - a0) / 2 + 1), availH / ((b1 - b0) / 4 + 1.75)));
      const usedH = u * ((b1 - b0) / 4 + 1.75);
      goal = { u, ox: W / 2 - ((a0 + a1) / 2) * u / 2, oy: top + (availH - usedH) / 2 + u * 0.95 - b0 * u / 4 };
    }
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = el.clientWidth; H = el.clientHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      fitGoal();
      view = { ...goal };
    }

    // ---- picking ----
    function tileAt(px: number, py: number) {
      for (let s = 2 * N - 2; s >= 0; s--) {
        for (let x = N - 1; x >= 0; x--) {
          const y = s - x; if (y < 0 || y >= N) continue;
          const t = isle[idx(x, y)];
          const { cx, cy } = tileCenter(view, x, y, groundHeight(t.g));
          if (inDiamond(px, py, cx, cy, view.u)) return idx(x, y);
        }
      }
      return -1;
    }

    function paintAt(i: number) {
      if (i < 0 || i === lastTile) return;
      lastTile = i;
      const x = i % N, y = Math.floor(i / N);
      if (!apply(isle, x, y, tool)) return;
      if (strokeSnap && !kept) { undo.push(strokeSnap); strokeSnap = null; }
      const t = isle[i];
      isles.edit([i, { g: t.g, o: t.o }]);
      if (tool !== 'erase' && !isGround(tool)) born[i] = time;
      if (tool === 'erase') swish();
      else plop(TOOLS.findIndex((d) => d.id === tool) + (noteN++ % 3) * 2);
      const { cx, cy } = tileCenter(view, x, y, groundHeight(t.g));
      const cols = SPARK_COLS[tool] ?? ['#fff'];
      for (let k = 0; k < 8; k++) {
        const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 2.5;
        sparks.push({ x: cx, y: cy - view.u * 0.1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - 2, life: 0.6 + Math.random() * 0.3, c: cols[k % cols.length], r: 1.5 + Math.random() * 2 });
      }
      hintEl.classList.add('gone');
      syncIslanders();
      checkWishes();
      save();
    }

    cv.addEventListener('pointerdown', (e) => {
      if (!panel.hidden) return;
      painting = true;
      lastTile = -1;
      strokeSnap = JSON.stringify(isle);
      cv.setPointerCapture(e.pointerId);
      paintAt(tileAt(e.offsetX, e.offsetY));
    });
    cv.addEventListener('pointermove', (e) => {
      const i = tileAt(e.offsetX, e.offsetY);
      hover = e.pointerType === 'mouse' ? i : -1;
      spot = i;
      if (!painting) return;
      paintAt(i);
    });
    const endStroke = () => {
      painting = false; strokeSnap = null;
      fitGoal();
      if (undo.length > 60) undo.splice(0, undo.length - 60);
    };
    cv.addEventListener('pointerup', endStroke);
    cv.addEventListener('pointercancel', endStroke);
    cv.addEventListener('pointerleave', () => { hover = -1; });

    function replaceIsland(next: Island, msg: string) {
      if (notMine()) return;
      undo.push(JSON.stringify(isle));
      isle = next;
      born.fill(-10);
      for (let i = 0; i < N * N; i++) if (isle[i].o) born[i] = time + ((i % N) + Math.floor(i / N)) * 0.03;
      islanders = [];
      syncIslanders();
      swish();
      fitGoal();
      hintEl.classList.add('gone');
      toast(msg);
      checkWishes();
      save();
      isles.push();
    }

    function doUndo() {
      if (notMine()) return;
      const s = undo.pop();
      if (!s) { toast('Nothing to undo'); return; }
      isle = JSON.parse(s) as Island;
      syncIslanders();
      fitGoal();
      swish();
      refreshButtons();
      save();
      isles.push();
    }

    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!b) return;
      if (b.dataset.tool) { selectTool(b.dataset.tool as ToolId); plop(TOOLS.findIndex((d) => d.id === b.dataset.tool)); return; }
      switch (b.dataset.b) {
        case 'exit': return onExit();
        case 'night':
          night = !night; refreshButtons(); checkWishes(); save();
          toast(night ? '🌙 Goodnight, island' : '☀️ Good morning!', 1500);
          return;
        case 'undo': return doUndo();
        case 'surprise': return replaceIsland(surpriseIsland(), '🎲 A surprise island! (↩️ brings yours back)');
        case 'new': return replaceIsland(startIsland(), '🌱 A fresh little island (↩️ brings yours back)');
        case 'mute': setMuted(!isMuted()); refreshButtons(); if (!isMuted()) plop(4); return;
        case 'wishes': renderWishes(); panel.hidden = false; return;
        case 'close': panel.hidden = true; return;
      }
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { if (!panel.hidden) panel.hidden = true; else onExit(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); return; }
      if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey) { nightBtn.click(); return; }
      const n = '1234567890'.indexOf(e.key);
      if (n >= 0 && TOOLS[n]) selectTool(TOOLS[n].id);
    };
    window.addEventListener('keydown', onKey);
    const onResize = () => resize();
    window.addEventListener('resize', onResize);

    // ---- friends: everyone has their own island, and can build on each other's ----
    let spot = -1; // the last tile you pointed at
    const GROUND = ['water', 'sand', 'grass', 'path'];
    const cleanTile = (t: Tile): Tile => ({
      g: GROUND.includes(t?.g) ? t.g : 'water',
      o: t?.o && !GROUND.includes(t.o.k) && TOOLS.some((d) => d.id === t.o!.k && d.group !== 'erase') ? { k: t.o.k, v: Number(t.o.v) || 0 } : null,
    });
    const friends = together<{ b: number; i: number }>(root, {
      game: 'breezy-isle', unit: ' 🏠', mix: (_a, b) => b,
      onChange: () => { friends.playing(true); isles.check(); },
    });
    friends.playing(true);
    const isles = visits<{ b: number; i: number }, Island, [number, Tile]>(friends, {
      icon: '🏝️', what: 'island',
      pack: () => kept ?? isle,
      show: (b) => {
        if (!Array.isArray(b) || b.length !== N * N) return false;
        kept ??= isle;
        swap(b.map(cleanTile));
        return true;
      },
      home: () => { if (kept) swap(kept); kept = null; },
      edit: (e, own) => {
        const i = Number(e?.[0]);
        if (!Array.isArray(e) || !Number.isInteger(i) || i < 0 || i >= N * N) return;
        const on = own && kept ? kept : isle, had = on[i].o?.k;
        on[i] = cleanTile(e[1]);
        if (on === isle) {
          if (on[i].o && on[i].o!.k !== had) { born[i] = time; plop(4); }
          syncIslanders();
          if (!painting) fitGoal();
        }
        if (own) { checkWishes(); save(); }
      },
    });
    function swap(next: Island) {
      isle = next;
      born.fill(-10);
      for (let i = 0; i < N * N; i++) if (isle[i].o) born[i] = time + ((i % N) + Math.floor(i / N)) * 0.02;
      islanders = []; painting = false; strokeSnap = null; spot = -1; hover = -1;
      syncIslanders(); fitGoal(); swish();
      hintEl.classList.add('gone');
    }
    function notMine() {
      if (!kept) return false;
      toast(`This is ${isles.owner}’s island. Tap 🏠 to go back to yours first.`);
      return true;
    }
    function drawFriends() {
      let houses = 0;
      for (const t of kept ?? isle) if (t.o?.k === 'house') houses++;
      friends.score(houses);
      friends.share({ b: isles.board, i: spot });
      for (const f of friends.others()) {
        const v = f.view;
        if (!v || v.b !== isles.board || !isle[v.i]) continue;
        const { cx, cy } = tileCenter(view, v.i % N, Math.floor(v.i / N), groundHeight(isle[v.i].g)), u = view.u;
        ctx.beginPath(); ctx.moveTo(cx, cy - u / 4); ctx.lineTo(cx + u / 2, cy); ctx.lineTo(cx, cy + u / 4); ctx.lineTo(cx - u / 2, cy); ctx.closePath();
        ctx.strokeStyle = f.color; ctx.lineWidth = 3; ctx.stroke();
        nameTag(ctx, f, cx, cy - u * 0.3);
      }
    }

    // ---- drawing ----
    function draw() {
      const u = view.u;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // sea
      const sea = ctx.createLinearGradient(0, 0, 0, H);
      sea.addColorStop(0, '#8fe0f7'); sea.addColorStop(0.5, '#56c6ea'); sea.addColorStop(1, '#3aa9d6');
      ctx.fillStyle = sea; ctx.fillRect(0, 0, W, H);
      // gentle waves on the open sea
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
      for (let i = 0; i < 18; i++) {
        const wx = ((i * 137.5 + time * 8) % (W + 80)) - 40, wy = ((i * 97.3) % H);
        const a = 0.5 + 0.5 * Math.sin(time * 1.4 + i);
        ctx.globalAlpha = a * 0.7;
        ctx.beginPath(); ctx.moveTo(wx - 10, wy); ctx.quadraticCurveTo(wx, wy - 4, wx + 10, wy); ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // pass 1: water tiles and foam
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (isle[idx(x, y)].g === 'water') drawWater(ctx, view, x, y, time);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (isle[idx(x, y)].g !== 'water') drawFoam(ctx, view, x, y, time);

      // fish jumping now and then
      if (fish) {
        const k = (time - fish.t) / 1.0;
        if (k > 1) fish = null;
        else {
          const { cx, cy } = tileCenter(view, fish.i % N, Math.floor(fish.i / N), 0);
          const fx = cx - u * 0.2 + k * u * 0.4, fy = cy - Math.sin(k * Math.PI) * u * 0.4;
          ctx.save(); ctx.translate(fx, fy); ctx.rotate((k - 0.5) * 2);
          ctx.fillStyle = '#ff9f43';
          ctx.beginPath(); ctx.ellipse(0, 0, u * 0.08, u * 0.04, 0, 0, 7); ctx.fill();
          ctx.beginPath(); ctx.moveTo(-u * 0.07, 0); ctx.lineTo(-u * 0.13, -u * 0.04); ctx.lineTo(-u * 0.13, u * 0.04); ctx.fill();
          ctx.restore();
          if (k < 0.15 || k > 0.85) { ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.ellipse(k < 0.5 ? cx - u * 0.2 : cx + u * 0.2, cy, u * 0.08, u * 0.03, 0, 0, 7); ctx.fill(); }
        }
      }

      // pass 2: land, things and islanders from back to front
      const glows: Glow[] = [];
      const byTile = new Map<number, Islander[]>();
      for (const m of islanders) {
        const key = m.fx + m.fy >= m.tx + m.ty ? idx(m.fx, m.fy) : idx(m.tx, m.ty);
        const list = byTile.get(key) ?? []; list.push(m); byTile.set(key, list);
      }
      for (let s = 0; s < 2 * N - 1; s++) for (let x = 0; x < N; x++) {
        const y = s - x; if (y < 0 || y >= N) continue;
        const i = idx(x, y), t = isle[i];
        if (t.g !== 'water') drawBlock(ctx, view, x, y, t.g, i);
        if (i === hover) {
          const { cx, cy } = tileCenter(view, x, y, groundHeight(t.g));
          ctx.beginPath(); ctx.moveTo(cx, cy - u / 4); ctx.lineTo(cx + u / 2, cy); ctx.lineTo(cx, cy + u / 4); ctx.lineTo(cx - u / 2, cy); ctx.closePath();
          ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        }
        if (t.o) {
          const { cx, cy } = tileCenter(view, x, y, groundHeight(t.g));
          const k = Math.min(1, Math.max(0, (time - born[i]) / 0.4));
          if (k > 0) drawObj(ctx, t.o, cx, cy, u, time, backOut(k), night, glows, i * 1.7);
        }
        const ms = byTile.get(i);
        if (ms) for (const m of ms) {
          const e = m.p;
          const ax = tileCenter(view, m.fx, m.fy, groundHeight(isle[idx(m.fx, m.fy)].g));
          const bx = tileCenter(view, m.tx, m.ty, groundHeight(isle[idx(m.tx, m.ty)].g));
          const px = ax.cx + (bx.cx - ax.cx) * e, py = ax.cy + (bx.cy - ax.cy) * e;
          drawIslander(ctx, px, py, u, m.look, m.p < 1 ? m.walk : 0, m.flip);
          if (m.heart > 0) {
            const k = 1 - m.heart / 1.6;
            ctx.globalAlpha = Math.min(1, m.heart * 2);
            ctx.font = `${u * 0.22}px sans-serif`; ctx.textAlign = 'center';
            ctx.fillText('💗', px, py - u * 0.32 - k * u * 0.2);
            ctx.globalAlpha = 1;
          }
        }
      }

      // sparkles
      for (const p of sparks) {
        ctx.globalAlpha = Math.min(1, p.life * 2);
        ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // seagulls and clouds
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      for (const g of gulls) {
        const f = Math.sin(time * 8 + g.ph) * 4;
        ctx.beginPath(); ctx.moveTo(g.x - 9, g.y - f); ctx.quadraticCurveTo(g.x - 4, g.y - 5, g.x, g.y); ctx.quadraticCurveTo(g.x + 4, g.y - 5, g.x + 9, g.y - f); ctx.stroke();
      }
      ctx.lineCap = 'butt';
      for (const c of clouds) {
        const cx = ((c.x + time * c.v) % 1.3 - 0.15) * W, cy = c.y * H + 40, s = c.s * Math.max(30, u * 1.1);
        ctx.fillStyle = 'rgba(255,255,255,.5)';
        ctx.beginPath(); ctx.ellipse(cx, cy, s, s * 0.32, 0, 0, 7); ctx.ellipse(cx - s * 0.35, cy - s * 0.15, s * 0.4, s * 0.28, 0, 0, 7); ctx.ellipse(cx + s * 0.25, cy - s * 0.22, s * 0.45, s * 0.32, 0, 0, 7); ctx.fill();
      }

      // night
      if (nightT > 0.01) {
        ctx.fillStyle = `rgba(16,22,72,${0.55 * nightT})`;
        ctx.fillRect(0, 0, W, H);
        for (const s of stars) {
          ctx.globalAlpha = nightT * (0.4 + 0.6 * Math.abs(Math.sin(time + s.p)));
          ctx.fillStyle = '#fff'; ctx.fillRect(s.x * W, s.y * H * 0.5, 2, 2);
        }
        ctx.globalAlpha = 1;
      }
      ctx.globalCompositeOperation = 'lighter';
      for (const g of glows) {
        if (g.c.startsWith('beam:')) {
          if (nightT < 0.05) continue;
          const a = Number(g.c.slice(5));
          const dx = Math.cos(a), dir = Math.sin(a) * 0.5;
          const len = u * 5;
          const grd = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, len);
          grd.addColorStop(0, `rgba(255,245,170,${0.35 * nightT})`); grd.addColorStop(1, 'rgba(255,245,170,0)');
          ctx.fillStyle = grd;
          ctx.beginPath(); ctx.moveTo(g.x, g.y);
          ctx.lineTo(g.x + (dx - dir * 0.3) * len, g.y + (dir + dx * 0.1) * len * 0.6);
          ctx.lineTo(g.x + (dx + dir * 0.3) * len, g.y + (dir - dx * 0.1) * len * 0.6 + u * 0.4);
          ctx.closePath(); ctx.fill();
          continue;
        }
        const strength = 0.25 + 0.6 * nightT;
        const grd = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.r);
        grd.addColorStop(0, `rgba(${g.c},${0.55 * strength})`); grd.addColorStop(1, `rgba(${g.c},0)`);
        ctx.fillStyle = grd;
        ctx.fillRect(g.x - g.r, g.y - g.r, g.r * 2, g.r * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
      drawFriends();
    }

    function backOut(k: number) {
      const c = 1.9;
      return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2);
    }

    // ---- loop ----
    let raf = 0, last = performance.now();
    function frame(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      time += dt;
      nightT += ((night ? 1 : 0) - nightT) * Math.min(1, dt * 2.5);
      if (!painting) {
        const k = Math.min(1, dt * 4);
        view = { u: view.u + (goal.u - view.u) * k, ox: view.ox + (goal.ox - view.ox) * k, oy: view.oy + (goal.oy - view.oy) * k };
      }
      stepIslanders(dt);
      for (const p of sparks) { p.x += p.vx; p.y += p.vy; p.vy += 0.18; p.vx *= 0.97; p.life -= dt; }
      sparks = sparks.filter((p) => p.life > 0);
      if (Math.random() < dt * 0.08 && gulls.length < 3) gulls.push({ x: -20, y: 70 + Math.random() * H * 0.35, v: 40 + Math.random() * 30, ph: Math.random() * 6 });
      for (const g of gulls) { g.x += g.v * dt; g.y += Math.sin(time + g.ph) * 0.3; }
      gulls = gulls.filter((g) => g.x < W + 30);
      if (!fish && Math.random() < dt * 0.25) {
        const water = isle.map((t, i) => (t.g === 'water' && !t.o ? i : -1)).filter((i) => i >= 0);
        if (water.length) fish = { i: water[Math.floor(Math.random() * water.length)], t: time };
      }
      draw();
      raf = requestAnimationFrame(frame);
    }

    selectTool(tool);
    refreshButtons();
    syncIslanders();
    for (let i = 0; i < N * N; i++) if (isle[i].o) born[i] = 0.2 + ((i % N) + Math.floor(i / N)) * 0.04;
    if (saved) hintEl.classList.add('gone');
    resize();
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      save();
      friends.close();
      clearTimeout(toastTimer);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      root.innerHTML = '';
    };
  },
};

export default game;
