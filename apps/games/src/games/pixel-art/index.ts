// Pixel Art (Tim's handwritten page): "a page (the size of your screen) that you can draw on. There should be
// 800x600 tiny squares that when you click or drag across it will go the color you're using. You can use your
// pixel art as your avatar character or background."
// Saved pictures live in localStorage (see store.ts) so other games, like Party, can use them.
import './style.css';
import type { GameModule } from '../types';
import { together } from '../../net/together';
import { visits } from '../../net/visit';
import {
  ART_H, ART_W, avatarId, backgroundId, deleteArt, getArt, listArt, saveArt, setAvatar, setBackground,
} from './store';

type Tool = 'pen' | 'eraser' | 'fill' | 'pick' | 'move';

const COLORS = [
  '#000000', '#5f574f', '#9e9e9e', '#ffffff', '#7e2553', '#ff004d', '#ff77a8', '#ffccaa',
  '#ab5236', '#ff8a00', '#ffa300', '#ffec27', '#008751', '#00e436', '#a8e61d', '#1d2b53',
  '#065ab5', '#29adff', '#83e8ff', '#7a3cff', '#c08cff', '#f1c9a0', '#8a5a32', '#3d2a1e',
];
const SIZES = [1, 2, 4, 8, 16, 32];
const ZOOMS = [1, 2, 4, 8, 16];
const STAR_KEY = 'pixel-art-stars';
const IDEAS = [
  'a sleepy cat', 'a rocket', 'your favorite food', 'a tiny house', 'a dragon', 'a sunset', 'a robot', 'an underwater city', 'a snowman', 'a treehouse', 'a silly monster', 'a birthday cake',
  'a pirate ship', 'yourself', 'a castle at night', 'a jungle', 'a flying whale', 'a race car', 'a flower garden', 'a new flag', 'the moon', 'a haunted tree', 'a penguin on vacation', 'a superhero',
];
const TOOLS: { id: Tool; icon: string; name: string; key: string }[] = [
  { id: 'pen', icon: '✏️', name: 'Pencil', key: 'B' },
  { id: 'eraser', icon: '🧽', name: 'Eraser', key: 'E' },
  { id: 'fill', icon: '🪣', name: 'Fill', key: 'F' },
  { id: 'pick', icon: '💧', name: 'Pick a color', key: 'I' },
  { id: 'move', icon: '✋', name: 'Move around (when zoomed in)', key: 'M' },
];

/** A change to a picture, sent to friends: a stroke (size, color or null for the eraser, points) or a fill. */
type Mark = { s: number; c: string | null; p: number[] } | { f: string; x: number; y: number };

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Pixel Art';
    root.innerHTML = `<div class="pa">
      <div class="pa-bar">
        <button class="pa-btn pa-back" data-a="exit" title="Back to games">← Games</button>
        <span class="pa-title">🎨 Pixel Art</span>
        <span class="pa-group pa-tools">${TOOLS.map((t) => `<button class="pa-btn pa-tool" data-tool="${t.id}" title="${t.name} (${t.key})">${t.icon}</button>`).join('')}</span>
        <span class="pa-group pa-sizes" title="Brush size ([ and ])">${SIZES.map((s) => `<button class="pa-btn pa-size" data-size="${s}"><i style="width:${Math.min(4 + s, 20)}px;height:${Math.min(4 + s, 20)}px"></i></button>`).join('')}</span>
        <span class="pa-group pa-colors">${COLORS.map((c) => `<button class="pa-swatch" data-color="${c}" style="background:${c}" title="${c}"></button>`).join('')}
          <label class="pa-swatch pa-custom" title="Any color"><input type="color" value="#ff004d"></label></span>
        <span class="pa-group">
          <button class="pa-btn" data-a="undo" title="Undo (Ctrl+Z)">↶</button>
          <button class="pa-btn" data-a="redo" title="Redo (Ctrl+Y)">↷</button>
          <button class="pa-btn" data-a="zoomout" title="Zoom out (-)">➖</button>
          <span class="pa-zoom">1×</span>
          <button class="pa-btn" data-a="zoomin" title="Zoom in (+)">➕</button>
          <button class="pa-btn" data-a="grid" title="Show the squares (G)">▦</button>
        </span>
        <span class="pa-group">
          <button class="pa-btn" data-a="new" title="New picture">📄 New</button>
          <button class="pa-btn pa-save" data-a="save" title="Save (Ctrl+S)">💾 Save</button>
          <button class="pa-btn" data-a="gallery" title="Your saved pictures">🖼️ My art</button>
          <button class="pa-btn" data-a="idea" title="Give me something to draw">🎯 Idea</button>
          <button class="pa-btn" data-a="copy" title="Copy the picture so you can paste it somewhere else (Ctrl+C)">📋 Copy</button>
        </span>
      </div>
      <div class="pa-stage"><div class="pa-paper"><canvas class="pa-canvas" width="${ART_W}" height="${ART_H}"></canvas><div class="pa-grid"></div></div></div>
      <div class="pa-status"><span class="pa-name"></span><span class="pa-pos"></span></div>
      <div class="pa-idea" hidden></div>
      <canvas class="pa-loupe" width="132" height="132" hidden></canvas>
      <div class="pa-toast" aria-live="polite"></div>
    </div>`;

    const el = root.querySelector<HTMLDivElement>('.pa')!;
    const stage = el.querySelector<HTMLDivElement>('.pa-stage')!;
    const paper = el.querySelector<HTMLDivElement>('.pa-paper')!;
    const grid = el.querySelector<HTMLDivElement>('.pa-grid')!;
    const canvas = el.querySelector<HTMLCanvasElement>('.pa-canvas')!;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const picker = el.querySelector<HTMLInputElement>('.pa-custom input')!;
    const nameEl = el.querySelector<HTMLSpanElement>('.pa-name')!;
    const posEl = el.querySelector<HTMLSpanElement>('.pa-pos')!;
    const toastEl = el.querySelector<HTMLDivElement>('.pa-toast')!;

    let tool: Tool = 'pen';
    let color = '#000000';
    let size = 4;
    let zoomIdx = 0;
    let showGrid = false;
    let artId: string | null = null;
    let artName = '';
    let dirty = false;
    const undo: ImageData[] = [];
    const redo: ImageData[] = [];
    let modal: HTMLElement | null = null;
    let toastTimer = 0;
    let kept: HTMLCanvasElement | null = null; // your own picture while you draw on a friend's

    // ---------- toolbar state ----------
    function refreshBar() {
      el.querySelectorAll<HTMLElement>('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === tool));
      el.querySelectorAll<HTMLElement>('[data-size]').forEach((b) => b.classList.toggle('on', Number(b.dataset.size) === size));
      el.querySelectorAll<HTMLElement>('[data-color]').forEach((b) => b.classList.toggle('on', b.dataset.color === color));
      const custom = !COLORS.includes(color);
      picker.parentElement!.classList.toggle('on', custom);
      if (custom) picker.parentElement!.style.background = color;
      el.querySelector('.pa-zoom')!.textContent = `${ZOOMS[zoomIdx]}×`;
      el.querySelector('[data-a="grid"]')!.classList.toggle('on', showGrid);
      el.querySelector('[data-a="undo"]')!.toggleAttribute('disabled', !undo.length);
      el.querySelector('[data-a="redo"]')!.toggleAttribute('disabled', !redo.length);
      stage.dataset.tool = tool;
      nameEl.textContent = kept ? `${pics.owner}’s picture` : `${artName || 'Untitled'}${dirty ? ' •' : ''}`;
    }

    function toast(msg: string) {
      toastEl.textContent = msg;
      toastEl.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2200);
    }

    // ---------- sizing: the page fits the screen, zoom makes it bigger ----------
    function layout(keepCenter = true) {
      const cx = keepCenter ? (stage.scrollLeft + stage.clientWidth / 2) / Math.max(1, paper.offsetWidth) : 0.5;
      const cy = keepCenter ? (stage.scrollTop + stage.clientHeight / 2) / Math.max(1, paper.offsetHeight) : 0.5;
      const fit = Math.min((stage.clientWidth - 16) / ART_W, (stage.clientHeight - 16) / ART_H);
      const scale = Math.max(0.1, fit) * ZOOMS[zoomIdx];
      paper.style.width = `${Math.round(ART_W * scale)}px`;
      paper.style.height = `${Math.round(ART_H * scale)}px`;
      grid.style.backgroundSize = `${scale}px ${scale}px`;
      grid.hidden = !showGrid || scale < 4;
      stage.scrollLeft = cx * paper.offsetWidth - stage.clientWidth / 2;
      stage.scrollTop = cy * paper.offsetHeight - stage.clientHeight / 2;
    }
    function zoomTo(i: number) {
      zoomIdx = Math.max(0, Math.min(ZOOMS.length - 1, i));
      layout();
      refreshBar();
    }
    const ro = new ResizeObserver(() => layout());
    ro.observe(stage);

    // ---------- painting ----------
    function snapshot() {
      if (kept) return; // undo is only for your own picture
      undo.push(ctx.getImageData(0, 0, ART_W, ART_H));
      if (undo.length > 30) undo.shift();
      redo.length = 0;
    }
    function stamp(on: CanvasRenderingContext2D, erase: boolean, w: number, x: number, y: number) {
      const h = Math.floor(w / 2);
      if (erase) on.clearRect(x - h, y - h, w, w);
      else on.fillRect(x - h, y - h, w, w);
    }
    function line(on: CanvasRenderingContext2D, erase: boolean, w: number, x0: number, y0: number, x1: number, y1: number) {
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let err = dx + dy;
      for (;;) {
        stamp(on, erase, w, x0, y0);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
      }
    }
    function hexToRgba(hex: string): [number, number, number, number] {
      const n = parseInt(hex.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
    }
    function fill(on: CanvasRenderingContext2D, x: number, y: number, hex: string) {
      const img = on.getImageData(0, 0, ART_W, ART_H);
      const d = img.data;
      const i0 = (y * ART_W + x) * 4;
      const from = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]];
      const to = hexToRgba(hex);
      if (from.every((v, k) => v === to[k])) return false;
      const same = (i: number) => (from[3] === 0 ? d[i + 3] === 0 : d[i] === from[0] && d[i + 1] === from[1] && d[i + 2] === from[2] && d[i + 3] === from[3]);
      const stack = [x, y];
      while (stack.length) {
        const py = stack.pop()!, px0 = stack.pop()!;
        let px = px0;
        while (px >= 0 && same((py * ART_W + px) * 4)) px--;
        px++;
        let up = false, down = false;
        while (px < ART_W && same((py * ART_W + px) * 4)) {
          const i = (py * ART_W + px) * 4;
          d[i] = to[0]; d[i + 1] = to[1]; d[i + 2] = to[2]; d[i + 3] = 255;
          if (py > 0) {
            const u = same(((py - 1) * ART_W + px) * 4);
            if (u && !up) stack.push(px, py - 1);
            up = u;
          }
          if (py < ART_H - 1) {
            const w = same(((py + 1) * ART_W + px) * 4);
            if (w && !down) stack.push(px, py + 1);
            down = w;
          }
          px++;
        }
      }
      on.putImageData(img, 0, 0);
      return true;
    }
    function pickAt(x: number, y: number) {
      const [r, g, b, a] = ctx.getImageData(x, y, 1, 1).data;
      if (!a) { toast('That square is empty'); return; }
      setColor(`#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`);
      tool = 'pen';
      refreshBar();
    }
    function setColor(c: string) {
      color = c.toLowerCase();
      ctx.fillStyle = color;
      if (!COLORS.includes(color)) picker.value = color;
      if (tool === 'eraser' || tool === 'pick' || tool === 'move') tool = 'pen';
      refreshBar();
    }

    function squareAt(e: PointerEvent): [number, number] {
      const r = canvas.getBoundingClientRect();
      return [
        Math.max(0, Math.min(ART_W - 1, Math.floor(((e.clientX - r.left) / r.width) * ART_W))),
        Math.max(0, Math.min(ART_H - 1, Math.floor(((e.clientY - r.top) / r.height) * ART_H))),
      ];
    }

    // ---------- a magnifier for fingers: they cover the squares they draw on ----------
    const loupe = el.querySelector<HTMLCanvasElement>('.pa-loupe')!;
    const lctx = loupe.getContext('2d')!;
    function showLoupe(e: PointerEvent) {
      const r = canvas.getBoundingClientRect();
      if (e.pointerType !== 'touch' || r.width / ART_W > 14) return;
      const [x, y] = squareAt(e), n = 11, px = 132 / n;
      lctx.imageSmoothingEnabled = false;
      lctx.fillStyle = '#fff'; lctx.fillRect(0, 0, 132, 132);
      lctx.drawImage(canvas, x - 5, y - 5, n, n, 0, 0, 132, 132);
      const s = Math.min(n, size), o = Math.floor(s / 2);
      lctx.lineWidth = 2; lctx.strokeStyle = '#ff3b6b'; lctx.strokeRect((5 - o) * px, (5 - o) * px, s * px, s * px);
      const box = el.getBoundingClientRect(), above = e.clientY - box.top > 190;
      loupe.style.left = `${Math.max(6, Math.min(box.width - 138, e.clientX - box.left - 66))}px`;
      loupe.style.top = `${above ? e.clientY - box.top - 186 : e.clientY - box.top + 60}px`;
      loupe.hidden = false;
    }

    // ---------- ideas: something to draw, and a star for each one you save ----------
    const ideaEl = el.querySelector<HTMLDivElement>('.pa-idea')!;
    let idea = '';
    const stars = () => Number(localStorage.getItem(STAR_KEY)) || 0;
    function newIdea() {
      let next = idea;
      while (next === idea) next = IDEAS[Math.floor(Math.random() * IDEAS.length)];
      idea = next;
      ideaEl.hidden = false;
      ideaEl.textContent = `🎯 Draw ${idea}, then save it for a ⭐ (you have ${stars()})`;
    }
    function ideaDone() {
      if (!idea) return;
      localStorage.setItem(STAR_KEY, String(stars() + 1));
      toast(`⭐ You drew ${idea}! That's ${stars()} star${stars() === 1 ? '' : 's'}.`);
      idea = ''; ideaEl.hidden = true;
    }

    let drawing = false;
    let panning: { x: number; y: number; sl: number; st: number } | null = null;
    let last: [number, number] = [0, 0];
    const insideCanvas = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom;
    };

    stage.addEventListener('pointerdown', (e) => {
      if (modal) return;
      if (tool === 'move' || e.button === 1) {
        panning = { x: e.clientX, y: e.clientY, sl: stage.scrollLeft, st: stage.scrollTop };
        stage.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }
      if (e.button !== 0 || !insideCanvas(e)) return;
      e.preventDefault();
      const [x, y] = squareAt(e);
      if (tool === 'pick') { pickAt(x, y); return; }
      snapshot();
      if (tool === 'fill') {
        if (fill(ctx, x, y, color)) { if (!kept) dirty = true; pics.edit({ f: color, x, y }); } else if (!kept) undo.pop();
        refreshBar();
        return;
      }
      drawing = true;
      last = [x, y];
      ctx.fillStyle = color;
      stamp(ctx, tool === 'eraser', size, x, y);
      sendStroke();
      stroke = { s: size, c: tool === 'eraser' ? null : color, p: [x, y] };
      if (!kept) dirty = true;
      stage.setPointerCapture(e.pointerId);
      showLoupe(e);
      refreshBar();
    });
    stage.addEventListener('pointermove', (e) => {
      if (panning) {
        stage.scrollLeft = panning.sl - (e.clientX - panning.x);
        stage.scrollTop = panning.st - (e.clientY - panning.y);
        return;
      }
      const [x, y] = squareAt(e);
      posEl.textContent = insideCanvas(e) ? `${x + 1}, ${y + 1}` : '';
      spot = [x, y];
      if (!drawing) return;
      // Coalesced events give smooth lines on fast drags.
      const evs = e.getCoalescedEvents?.() ?? [e];
      for (const ev of evs.length ? evs : [e]) {
        const p = squareAt(ev);
        line(ctx, tool === 'eraser', size, last[0], last[1], p[0], p[1]);
        if (p[0] !== last[0] || p[1] !== last[1]) stroke?.p.push(p[0], p[1]);
        last = p;
      }
      showLoupe(e);
    });
    const stop = () => { loupe.hidden = true; sendStroke(); stroke = null; drawing = false; panning = null; };
    stage.addEventListener('pointerup', stop);
    stage.addEventListener('pointercancel', stop);
    stage.addEventListener('pointerleave', () => { posEl.textContent = ''; });
    stage.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey && !e.altKey) return; // plain wheel scrolls
      e.preventDefault();
      zoomTo(zoomIdx + (e.deltaY < 0 ? 1 : -1));
    }, { passive: false });
    stage.addEventListener('contextmenu', (e) => e.preventDefault());

    function doUndo() {
      if (notMine()) return;
      const img = undo.pop();
      if (!img) return;
      redo.push(ctx.getImageData(0, 0, ART_W, ART_H));
      ctx.putImageData(img, 0, 0);
      dirty = true;
      refreshBar();
      pics.push();
    }
    function doRedo() {
      if (notMine()) return;
      const img = redo.pop();
      if (!img) return;
      undo.push(ctx.getImageData(0, 0, ART_W, ART_H));
      ctx.putImageData(img, 0, 0);
      dirty = true;
      refreshBar();
      pics.push();
    }

    // ---------- modals: name, confirm, gallery ----------
    function closeModal() { modal?.remove(); modal = null; }
    function openModal(html: string): HTMLElement {
      closeModal();
      modal = document.createElement('div');
      modal.className = 'pa-dim';
      modal.innerHTML = `<div class="pa-modal">${html}</div>`;
      modal.addEventListener('pointerdown', (e) => { if (e.target === modal) closeModal(); });
      el.appendChild(modal);
      return modal;
    }
    function confirmBox(msg: string, yes: string, onYes: () => void) {
      const m = openModal(`<p>${esc(msg)}</p><div class="pa-row"><button class="pa-btn" data-m="no">Cancel</button><button class="pa-btn pa-danger" data-m="yes">${esc(yes)}</button></div>`);
      m.querySelector('[data-m="no"]')!.addEventListener('click', closeModal);
      m.querySelector('[data-m="yes"]')!.addEventListener('click', () => { closeModal(); onYes(); });
    }
    function saveAs(then?: () => void) {
      const m = openModal(`<h2>💾 Save your picture</h2>
        <input class="pa-input" maxlength="30" placeholder="Name it" value="${esc(artName)}">
        <div class="pa-row"><button class="pa-btn" data-m="no">Cancel</button><button class="pa-btn pa-save" data-m="yes">Save</button></div>`);
      const input = m.querySelector<HTMLInputElement>('input')!;
      input.focus();
      input.select();
      const go = () => {
        artName = input.value.trim() || 'My picture';
        closeModal();
        save();
        then?.();
      };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); if (e.key === 'Escape') closeModal(); e.stopPropagation(); });
      m.querySelector('[data-m="no"]')!.addEventListener('click', closeModal);
      m.querySelector('[data-m="yes"]')!.addEventListener('click', go);
    }
    function save() {
      if (notMine()) return;
      if (!artName) { saveAs(); return; }
      try {
        artId = saveArt(artId, artName, canvas);
        dirty = false;
        toast(`Saved "${artName}"`);
        ideaDone();
      } catch {
        toast('Out of room on this device. Delete some pictures in My art.');
      }
      refreshBar();
    }
    function startNew() {
      ctx.clearRect(0, 0, ART_W, ART_H);
      undo.length = redo.length = 0;
      artId = null;
      artName = '';
      dirty = false;
      refreshBar();
      pics.push();
    }
    function open(id: string) {
      const art = getArt(id);
      if (!art) return;
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, ART_W, ART_H);
        ctx.drawImage(img, 0, 0);
        undo.length = redo.length = 0;
        artId = art.id;
        artName = art.name;
        dirty = false;
        refreshBar();
        pics.push();
      };
      img.src = art.png;
    }
    // ---------- copy: put the picture on the clipboard so it can be pasted into a chat or message ----------
    function pictureBlob(): Promise<Blob> {
      // Empty squares are see-through on the canvas but look white on the page, so copy them as white.
      const out = document.createElement('canvas');
      out.width = ART_W;
      out.height = ART_H;
      const o = out.getContext('2d')!;
      o.fillStyle = '#ffffff';
      o.fillRect(0, 0, ART_W, ART_H);
      o.drawImage(canvas, 0, 0);
      return new Promise((resolve, reject) => out.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'));
    }
    async function copyPicture() {
      const name = artName || 'Pixel art';
      // Safari only allows the clipboard write if it starts right away, so hand it the image as a promise.
      const blob = pictureBlob();
      try {
        if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('no clipboard');
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        toast('Copied! Paste it anywhere with Ctrl+V');
        return;
      } catch { /* try sharing or saving instead */ }
      const file = new File([await blob], `${name.replace(/[^\w -]+/g, '').trim() || 'pixel-art'}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: name }); return; } catch (e) {
          if ((e as Error).name === 'AbortError') return;
        }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast('Couldn\'t copy here, so it was downloaded instead');
    }

    function unsavedThen(fn: () => void) {
      if (!dirty) { fn(); return; }
      confirmBox('Your picture has changes that aren\'t saved. Throw them away?', 'Throw away', fn);
    }

    function gallery() {
      const arts = listArt();
      const av = avatarId(), bg = backgroundId();
      const m = openModal(`<button class="pa-x" data-m="close" aria-label="Close">✕</button>
        <h2>🖼️ My art</h2>
        <p class="pa-hint">Pick one as your <b>avatar</b> (your character) or <b>background</b> for games that use them, like Party.</p>
        ${arts.length ? `<div class="pa-list">${arts.map((a) => `<div class="pa-card${a.id === artId ? ' cur' : ''}" data-id="${a.id}">
          <img src="${a.png}" alt="">
          <div class="pa-card-name">${esc(a.name)}</div>
          <div class="pa-badges">${a.id === av ? '<span>🧍 Avatar</span>' : ''}${a.id === bg ? '<span>🏞️ Background</span>' : ''}</div>
          <div class="pa-card-btns">
            <button class="pa-btn" data-g="open">Open</button>
            <button class="pa-btn${a.id === av ? ' on' : ''}" data-g="avatar">🧍 ${a.id === av ? 'Avatar ✓' : 'Avatar'}</button>
            <button class="pa-btn${a.id === bg ? ' on' : ''}" data-g="background">🏞️ ${a.id === bg ? 'Background ✓' : 'Background'}</button>
            <button class="pa-btn pa-danger" data-g="delete" title="Delete">🗑️</button>
          </div></div>`).join('')}</div>`
          : '<p class="pa-empty">No saved pictures yet. Draw something and press 💾 Save!</p>'}`);
      m.querySelector('[data-m="close"]')!.addEventListener('click', closeModal);
      m.querySelectorAll<HTMLElement>('[data-g]').forEach((b) => b.addEventListener('click', () => {
        const id = b.closest<HTMLElement>('[data-id]')!.dataset.id!;
        const what = b.dataset.g;
        if (what === 'open') { closeModal(); if (!notMine()) unsavedThen(() => open(id)); }
        if (what === 'avatar') { setAvatar(avatarId() === id ? null : id); gallery(); }
        if (what === 'background') { setBackground(backgroundId() === id ? null : id); gallery(); }
        if (what === 'delete') {
          const name = getArt(id)?.name ?? 'this picture';
          confirmBox(`Delete "${name}"? This can't be undone.`, 'Delete', () => {
            deleteArt(id);
            if (artId === id) { artId = null; dirty = true; }
            gallery();
            refreshBar();
          });
        }
      }));
    }

    // ---------- toolbar clicks and keys ----------
    el.querySelector('.pa-bar')!.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-tool],[data-size],[data-color],[data-a]');
      if (!t) return;
      if (t.dataset.tool) { tool = t.dataset.tool as Tool; refreshBar(); }
      else if (t.dataset.size) { size = Number(t.dataset.size); if (tool !== 'pen' && tool !== 'eraser') tool = 'pen'; refreshBar(); }
      else if (t.dataset.color) setColor(t.dataset.color);
      else act(t.dataset.a!);
    });
    picker.addEventListener('input', () => setColor(picker.value));

    function act(a: string) {
      if (a === 'exit') unsavedThen(onExit);
      if (a === 'undo') doUndo();
      if (a === 'redo') doRedo();
      if (a === 'zoomin') zoomTo(zoomIdx + 1);
      if (a === 'zoomout') zoomTo(zoomIdx - 1);
      if (a === 'grid') { showGrid = !showGrid; layout(); refreshBar(); }
      if (a === 'new' && !notMine()) unsavedThen(startNew);
      if (a === 'save') save();
      if (a === 'gallery') gallery();
      if (a === 'idea') newIdea();
      if (a === 'copy') void copyPicture();
    }

    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.tagName === 'INPUT';
      if (e.key === 'Escape') { if (modal) closeModal(); else act('exit'); return; }
      if (modal || typing) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) doRedo(); else doUndo(); return; }
      if (mod && k === 'y') { e.preventDefault(); doRedo(); return; }
      if (mod && k === 's') { e.preventDefault(); save(); return; }
      if (mod && k === 'c' && !window.getSelection()?.toString()) { e.preventDefault(); void copyPicture(); return; }
      if (mod || e.altKey) return;
      const arrow = ARROWS[e.key];
      if (arrow) {
        // Arrow keys move the page around (Shift moves farther).
        e.preventDefault();
        const step = e.shiftKey ? 0.5 : 0.15;
        const canMove = stage.scrollWidth > stage.clientWidth + 1 || stage.scrollHeight > stage.clientHeight + 1;
        if (!canMove) { if (!e.repeat) toast('Zoom in (➕) to move around with the arrow keys'); return; }
        stage.scrollBy({ left: arrow[0] * stage.clientWidth * step, top: arrow[1] * stage.clientHeight * step, behavior: e.repeat ? 'auto' : 'smooth' });
        return;
      }
      const t = TOOLS.find((x) => x.key.toLowerCase() === k);
      if (t) { tool = t.id; refreshBar(); return; }
      if (k === '[') { size = SIZES[Math.max(0, SIZES.indexOf(size) - 1)]; refreshBar(); }
      if (k === ']') { size = SIZES[Math.min(SIZES.length - 1, SIZES.indexOf(size) + 1)]; refreshBar(); }
      if (k === '+' || k === '=') zoomTo(zoomIdx + 1);
      if (k === '-') zoomTo(zoomIdx - 1);
      if (k === 'g') act('grid');
    };
    window.addEventListener('keydown', onKey);
    const onBeforeUnload = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', onBeforeUnload);

    // ---------- friends: everyone has their own picture, and can draw on each other's ----------
    let spot: [number, number] = [-1, -1];
    let stroke: { s: number; c: string | null; p: number[]; sent?: boolean } | null = null;
    /** Sends what you drew since the last time, and keeps its end so the line goes on from there. */
    function sendStroke() {
      if (!stroke || (stroke.sent && stroke.p.length < 4)) return;
      pics.edit({ s: stroke.s, c: stroke.c, p: stroke.p });
      stroke = { ...stroke, p: stroke.p.slice(-2), sent: true };
    }
    const friends = together<{ b: number; x: number; y: number }>(root, {
      game: 'pixel-art', unit: ' 🎨', mix: (a, b, f) => ({ b: b.b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }),
      onChange: () => { friends.playing(true); pics.check(); friends.score(listArt().length); },
    });
    friends.playing(true);
    const pics = visits<{ b: number; x: number; y: number }, string, Mark>(friends, {
      icon: '🎨', what: 'picture',
      pack: () => (kept ?? canvas).toDataURL('image/png'),
      show: async (png) => {
        if (typeof png !== 'string' || !png.startsWith('data:image/png;base64,') || png.length > 4e6) return false;
        const img = new Image();
        img.src = png;
        try { await img.decode(); } catch { return false; }
        if (!kept) {
          kept = document.createElement('canvas');
          kept.width = ART_W; kept.height = ART_H;
          kept.getContext('2d', { willReadFrequently: true })!.drawImage(canvas, 0, 0);
        }
        closeModal();
        stroke = null; drawing = false;
        ctx.clearRect(0, 0, ART_W, ART_H);
        ctx.drawImage(img, 0, 0, ART_W, ART_H);
        queueMicrotask(refreshBar);
        return true;
      },
      home: () => {
        if (!kept) return;
        ctx.clearRect(0, 0, ART_W, ART_H);
        ctx.drawImage(kept, 0, 0);
        kept = null; stroke = null; drawing = false;
        refreshBar();
      },
      edit: (e, own) => {
        const on = own && kept ? kept.getContext('2d', { willReadFrequently: true })! : ctx;
        const ok = (n: unknown, max: number): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < max;
        const hex = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/.test(c);
        if (!e) return;
        if ('f' in e) { if (hex(e.f) && ok(e.x, ART_W) && ok(e.y, ART_H)) fill(on, e.x, e.y, e.f); }
        else if (Array.isArray(e.p) && SIZES.includes(e.s) && (e.c === null || hex(e.c))) {
          const mine = on.fillStyle;
          if (e.c) on.fillStyle = e.c;
          for (let i = 0; i + 1 < e.p.length && i < 4000; i += 2) {
            const x = e.p[i], y = e.p[i + 1];
            if (!ok(x, ART_W) || !ok(y, ART_H)) break;
            if (i) line(on, e.c === null, e.s, e.p[i - 2], e.p[i - 1], x, y); else stamp(on, e.c === null, e.s, x, y);
          }
          on.fillStyle = mine;
        }
        if (own && !dirty) { dirty = true; refreshBar(); }
      },
    });
    function notMine() {
      if (!kept) return false;
      toast(`This is ${pics.owner}’s picture. Tap 🏠 to go back to yours first.`);
      return true;
    }
    const marks = new Map<number, HTMLElement>();
    const friendTimer = setInterval(() => {
      sendStroke();
      friends.share({ b: pics.board, x: spot[0], y: spot[1] });
      const seen = new Set<number>();
      for (const f of friends.others()) {
        if (!f.view || f.view.b !== pics.board || f.view.x < 0) continue;
        seen.add(f.id);
        let m = marks.get(f.id);
        if (!m) { m = document.createElement('div'); m.className = 'pa-friend'; m.textContent = f.name; m.style.setProperty('--c', f.color); paper.appendChild(m); marks.set(f.id, m); }
        m.style.left = `${(f.view.x / ART_W) * 100}%`; m.style.top = `${(f.view.y / ART_H) * 100}%`;
      }
      for (const [id, m] of marks) if (!seen.has(id)) { m.remove(); marks.delete(id); }
    }, 50);

    ctx.fillStyle = color;
    refreshBar();
    layout(false);

    return () => {
      clearTimeout(toastTimer);
      clearInterval(friendTimer);
      friends.close();
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  },
};

export default game;
