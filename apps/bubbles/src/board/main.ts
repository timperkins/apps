import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, logOut, redirectError, signIn } from './firebase';
import { drawArt } from './art';
import { ART_STYLE } from './prompt';
import { throwParty } from './party';
import { SCENES, type RunningScene, type SceneId, hasSound, isScene, startScene } from './scenes';
import { isMuted, setMuted } from './sounds';
import { ICON_CHOICES, iconFor, loadEmoji, searchEmoji } from './icons';
import {
  type Bubble,
  type Layout,
  type TodoItem,
  LIMITS,
  clamp,
  cloudSvg,
  coverLayout,
  ARRANGEMENTS,
  ARRANGEMENT_NAMES,
  MIN_BUBBLE_SCALE,
  tidyLayout,
  type Placed,
  type Rect,
  headCutout,
  headLayout,
  nextColor,
  PALETTE,
  paletteFromPixels,
  recolor,
  openCount,
  placeBubble,
  sortedItems,
  tailStart,
  toPhoto,
} from './model';
import {
  type SavedPhoto,
  type StoredPhoto,
  deleteBubble,
  deleteSavedPhoto,
  keepPhoto,
  listSavedPhotos,
  prepareJpeg,
  saveBubble,
  saveHead,
  saveScene,
  savePhoto,
  updateBubble,
  watchBubbles,
  watchPhoto,
} from './store';

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <div class="photo-blur" aria-hidden="true"></div>
  <div class="photo" aria-hidden="true"></div>
  <canvas class="scene" aria-hidden="true" hidden></canvas>
  <div class="head-halo" aria-hidden="true" hidden></div>
  <div class="head-cut" aria-hidden="true" hidden></div>

  <section class="gate" hidden>
    <div class="gate-card">
      <div class="gate-cloud" aria-hidden="true">💭</div>
      <h1>Thought Bubbles</h1>
      <p class="gate-text">Sign in to see what's on your mind.</p>
      <button class="gate-signin primary" type="button">Sign in with Google</button>
      <p class="gate-error" role="alert"></p>
    </div>
  </section>

  <section class="board" hidden>
    <div class="tails" aria-hidden="true"></div>
    <div class="bubbles"></div>
    <p class="hint" hidden>Tap + to add something you're thinking about.</p>
    <div class="photo-prompt" hidden>
      <p>Choose a photo of yourself to float your thoughts above.</p>
      <button class="primary choose-photo" type="button">Choose photo</button>
    </div>
    <button class="menu-button" type="button" aria-label="Menu" aria-expanded="false">⋯</button>
    <div class="menu" hidden>
      <label class="menu-size">
        <span>Cloud size</span>
        <input class="cloud-size" type="range" min="0.45" max="1.8" step="0.05" aria-label="Size of all clouds" />
      </label>
      <button type="button" class="choose-scene">Background…</button>
      <button type="button" class="choose-photo">Change photo</button>
      <button type="button" class="mark-head">Move head marker</button>
      <button type="button" class="signout">Sign out</button>
    </div>
    <button class="sound-toggle" type="button" hidden></button>
    <div class="scene-picker" role="dialog" aria-label="Background" hidden>
      <header>
        <h2>Background</h2>
        <button class="scene-close" type="button" aria-label="Close">×</button>
      </header>
      <section class="photo-library">
        <h3>Your photos</h3>
        <div class="photo-grid"></div>
      </section>
      <div class="scene-groups"></div>
    </div>
    <button class="tidy" type="button" aria-label="Spread the bubbles out evenly" hidden><span aria-hidden="true">✦</span> Tidy up</button>
    <button class="add" type="button" aria-label="Add a thought bubble">+</button>
    <button class="todo-toggle" type="button" aria-expanded="false" aria-controls="todo-panel">
      <span aria-hidden="true">✓</span> To-dos <b class="todo-count"></b>
    </button>
    <aside class="todo-panel" id="todo-panel" aria-label="All to-dos" hidden>
      <header>
        <h2>All to-dos</h2>
        <button class="todo-close" type="button" aria-label="Collapse">›</button>
      </header>
      <div class="todo-groups"></div>
    </aside>
  </section>

  <section class="marker" hidden>
    <p>Tap the top of your head</p>
  </section>

  <section class="focus" hidden>
    <div class="focus-backdrop"></div>
    <div class="focus-cloud" role="dialog" aria-modal="true" aria-label="Thought bubble">
      <svg aria-hidden="true"></svg>
      <div class="focus-body">
        <button class="focus-close" type="button" aria-label="Close">×</button>
        <button class="focus-icon" type="button" aria-label="Change picture" aria-expanded="false"></button>
        <div class="icon-picker" hidden>
          <div class="art-frame" hidden>
            <div class="art-frame-preview icon has-art" title="Drag to move the picture"></div>
            <div class="art-frame-controls">
              <label>Size <input class="art-zoom" type="range" min="0.5" max="2.5" step="0.05" aria-label="Picture size" /></label>
              <p class="art-frame-hint">Drag the picture to move it.</p>
              <button type="button" class="art-reset">Reset</button>
            </div>
          </div>
          <div class="icon-picker-top">
            <button type="button" class="icon-auto" data-icon="">🎨 Draw it</button>
            <button type="button" class="icon-redraw">Draw again</button>
          </div>
          <form class="art-describe">
            <input maxlength="200" placeholder="Describe the picture you want…" aria-label="Describe the picture" enterkeyhint="go" />
            <button type="submit">Draw</button>
          </form>
          <input class="icon-search" type="search" placeholder="Or search emoji…" aria-label="Search emoji" />
          <div class="icon-grid"></div>
        </div>
        <input class="focus-title" maxlength="${LIMITS.title}" aria-label="Bubble name" enterkeyhint="done" />
        <p class="focus-count"></p>
        <ul class="focus-items"></ul>
        <form class="focus-add">
          <input maxlength="${LIMITS.item}" placeholder="Add a to-do…" aria-label="New to-do" enterkeyhint="enter" />
          <button type="submit" aria-label="Add to-do">+</button>
        </form>
        <button class="focus-delete link" type="button">Let go of this bubble</button>
      </div>
    </div>
  </section>

  <input class="file" type="file" accept="image/*" hidden />
  <div class="toast" role="status" hidden><span></span><button type="button" hidden>Undo</button></div>
`;

const $ = <T extends Element>(sel: string) => app.querySelector<T>(sel)!;
const photoEl = $<HTMLDivElement>('.photo');
const photoBlur = $<HTMLDivElement>('.photo-blur');
const gate = $<HTMLElement>('.gate');
const board = $<HTMLElement>('.board');
const tails = $<HTMLDivElement>('.tails');
const layer = $<HTMLDivElement>('.bubbles');
const hint = $<HTMLParagraphElement>('.hint');
const photoPrompt = $<HTMLDivElement>('.photo-prompt');
const menuButton = $<HTMLButtonElement>('.menu-button');
const menu = $<HTMLDivElement>('.menu');
const fileInput = $<HTMLInputElement>('.file');
const toast = $<HTMLDivElement>('.toast');
const sceneCanvas = $<HTMLCanvasElement>('.scene');
const headCut = $<HTMLDivElement>('.head-cut');
const headHalo = $<HTMLDivElement>('.head-halo');
const soundToggle = $<HTMLButtonElement>('.sound-toggle');
const scenePicker = $<HTMLDivElement>('.scene-picker');

let email = '';
let bubbles: Bubble[] = [];
let photo: StoredPhoto | null | undefined;
let layout: Layout = coverLayout(innerWidth, innerHeight);
const elements = new Map<string, HTMLDivElement>();
let unsubscribe: (() => void)[] = [];
/** The bubble being dragged, whose position the snapshot mustn't overwrite. */
let draggingId: string | null = null;

// ---- Sign-in -----------------------------------------------------------------------------------

function showGate(message: string, error = '') {
  gate.hidden = false;
  board.hidden = true;
  closeFocus(false);
  photoEl.style.backgroundImage = '';
  photoBlur.style.backgroundImage = '';
  $<HTMLParagraphElement>('.gate-text').textContent = message;
  $<HTMLParagraphElement>('.gate-error').textContent = error;
}

$('.gate-signin').addEventListener('click', () => {
  signIn().catch((e: Error) => showGate("Sign in to see what's on your mind.", e.message));
});

redirectError().then((err) => {
  if (err) $<HTMLParagraphElement>('.gate-error').textContent = err;
});

onAuthStateChanged(auth, (user: User | null) => {
  unsubscribe.forEach((u) => u());
  unsubscribe = [];
  for (const el of elements.values()) el.remove();
  elements.clear();
  bubbles = [];
  photo = undefined;
  marker.hidden = true;
  if (!user) return showGate("Sign in to see what's on your mind.");
  if (!user.email) return showGate('This Google account has no email address.');
  email = user.email.toLowerCase();
  gate.hidden = true;
  board.hidden = false;
  unsubscribe.push(
    watchBubbles(
      email,
      (list) => {
        bubbles = list;
        sync();
      },
      (e) => showToast(`Couldn't load your bubbles: ${e.message}`),
    ),
    watchPhoto(email, (p) => {
      photo = p;
      applyPhoto();
    }),
  );
  applyLayout();
});

// ---- Photo and layout --------------------------------------------------------------------------

function applyPhoto() {
  photoEl.style.backgroundImage = photo ? `url("${photo.data}")` : '';
  photoBlur.style.backgroundImage = photoEl.style.backgroundImage;
  headCut.style.backgroundImage = photoEl.style.backgroundImage;
  photoEl.classList.toggle('has-photo', !!photo);
  photoPrompt.hidden = photo !== null;
  updateHint();
  applyLayout();
}

function updateHint() {
  hint.hidden = bubbles.length > 0 || !photo;
}

function applyLayout() {
  const scene = currentScene();
  applyScene(scene);
  if (scene !== 'photo') {
    layout = headLayout(innerWidth, innerHeight, photo ?? undefined, photo?.head);
    const { width, height } = layout.photo;
    headCut.style.backgroundSize = `${width * layout.scale}px ${height * layout.scale}px`;
    headCut.style.backgroundPosition = `${layout.offsetX}px ${layout.offsetY}px`;
    const c = headCutout(layout);
    const mask = `radial-gradient(ellipse ${c.rx}px ${c.ry}px at ${c.x}px ${c.y}px, #000 80%, transparent 100%)`;
    headCut.style.maskImage = mask;
    headCut.style.webkitMaskImage = mask;
    const r = Math.max(c.rx, c.ry) * 1.35;
    Object.assign(headHalo.style, { left: `${c.x}px`, top: `${c.y}px`, width: `${r * 2}px`, height: `${r * 2}px` });
    for (const b of bubbles) positionBubble(b);
    fitBubbles();
    drawTails();
    if (focusId) sizeFocusCloud();
    return;
  }
  layout = coverLayout(innerWidth, innerHeight, photo ?? undefined, photo?.head);
  const { width, height } = layout.photo;
  photoEl.style.backgroundSize = `${width * layout.scale}px ${height * layout.scale}px`;
  photoEl.style.backgroundPosition = `${layout.offsetX}px ${layout.offsetY}px`;
  // Feather the photo's edges into the blurred copy where it doesn't reach the screen's edges.
  const w = width * layout.scale;
  const ox = layout.offsetX;
  const oy = layout.offsetY;
  const solid = 'linear-gradient(#000, #000)';
  const fadeX =
    ox > 0
      ? `linear-gradient(to right, transparent ${ox}px, #000 ${ox + 40}px, #000 ${ox + w - 40}px, transparent ${ox + w}px)`
      : solid;
  const fadeY = oy > 0 ? `linear-gradient(to bottom, transparent ${oy}px, #000 ${oy + 70}px)` : solid;
  const mask = `${fadeX}, ${fadeY}`;
  photoEl.style.maskImage = mask;
  photoEl.style.webkitMaskImage = mask;
  photoEl.style.maskComposite = 'intersect';
  photoEl.style.setProperty('-webkit-mask-composite', 'source-in');
  for (const b of bubbles) positionBubble(b);
  fitBubbles();
  drawTails();
  if (focusId) sizeFocusCloud();
}

for (const el of app.querySelectorAll('.choose-photo')) {
  el.addEventListener('click', () => {
    menu.hidden = true;
    fileInput.click();
  });
}

fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0];
  fileInput.value = '';
  if (!file) return;
  try {
    showToast('Saving your photo…');
    const prepared: StoredPhoto = { ...(await prepareJpeg(file)), id: crypto.randomUUID() };
    prepared.palette = await photoPalette(prepared.data);
    // Keep the old one so it can be chosen again from Background….
    if (photo) await keepPhoto(email, photo);
    await savePhoto(email, photo?.scene ? { ...prepared, scene: photo.scene } : prepared);
    recolorBubbles(prepared.palette);
    scenePicker.hidden = true;
    toast.hidden = true;
    startMarking();
  } catch (e) {
    showToast((e as Error).message);
  }
});

// ---- Marking the top of the head ---------------------------------------------------------------

const marker = $<HTMLElement>('.marker');

function startMarking() {
  menu.hidden = true;
  closeFocus(false);
  marker.hidden = false;
  board.classList.add('marking');
  applyLayout();
}

marker.addEventListener('click', (e) => {
  marker.hidden = true;
  board.classList.remove('marking');
  const head = toPhoto(layout, e.clientX, e.clientY);
  if (photo) photo = { ...photo, head };
  applyLayout();
  write(saveHead(email, head));
});

$('.mark-head').addEventListener('click', () => {
  if (photo) startMarking();
  else showToast('Choose a photo first.');
});

menuButton.addEventListener('click', () => {
  cloudSize.value = String(fitBase.scale);
  menu.hidden = !menu.hidden;
  menuButton.setAttribute('aria-expanded', String(!menu.hidden));
});
$('.signout').addEventListener('click', () => {
  menu.hidden = true;
  logOut();
});
document.addEventListener('pointerdown', (e) => {
  if (!menu.hidden && !(e.target as Element).closest('.menu, .menu-button')) menu.hidden = true;
});

// ---- Backgrounds (scenes.ts) --------------------------------------------------------------------

let running: { id: SceneId; scene: RunningScene } | null = null;

/** The background to show: the photo itself while marking the head, or with no photo yet. */
function currentScene(): SceneId {
  const chosen = photo?.scene;
  if (!photo || !marker.hidden || !isScene(chosen)) return 'photo';
  return chosen;
}

function applyScene(id: SceneId) {
  const onPhoto = id === 'photo';
  photoEl.hidden = !onPhoto;
  photoBlur.hidden = !onPhoto;
  sceneCanvas.hidden = onPhoto;
  headCut.hidden = onPhoto;
  headHalo.hidden = onPhoto;
  board.dataset.scene = id;
  soundToggle.hidden = !hasSound(id);
  updateSoundToggle();
  if (running?.id === id) return;
  running?.scene.stop();
  running = null;
  if (id !== 'photo') running = { id, scene: startScene(id, sceneCanvas, () => hasSound(id)) };
}

function updateSoundToggle() {
  soundToggle.textContent = isMuted() ? '🔇' : '🔊';
  soundToggle.setAttribute('aria-label', isMuted() ? 'Turn sound on' : 'Turn sound off');
}

soundToggle.addEventListener('click', () => {
  setMuted(!isMuted());
  running?.scene.wake();
  updateSoundToggle();
});

function renderScenePicker() {
  const groups = [
    { key: 'photo', title: 'Photo' },
    { key: 'pattern', title: 'Your head, with a calming pattern' },
    { key: 'zen', title: 'Your head, in a zen place with sound' },
  ] as const;
  const current = photo?.scene && isScene(photo.scene) ? photo.scene : 'photo';
  const wrap = $<HTMLDivElement>('.scene-groups');
  wrap.replaceChildren();
  for (const group of groups) {
    const section = document.createElement('section');
    const h = document.createElement('h3');
    h.textContent = group.title;
    const grid = document.createElement('div');
    grid.className = 'scene-grid';
    for (const sc of SCENES.filter((x) => x.group === group.key)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scene-choice';
      btn.dataset.scene = sc.id;
      btn.setAttribute('aria-pressed', String(sc.id === current));
      btn.innerHTML = `<span class="scene-icon" aria-hidden="true"></span><span class="scene-name"></span>`;
      btn.querySelector('.scene-icon')!.textContent = sc.icon;
      btn.querySelector('.scene-name')!.textContent = sc.name;
      btn.addEventListener('click', () => chooseScene(sc.id));
      grid.append(btn);
    }
    section.append(h, grid);
    wrap.append(section);
  }
}

function chooseScene(id: SceneId) {
  if (!photo) {
    showToast('Choose a photo first.');
    return;
  }
  photo = { ...photo, scene: id };
  applyLayout();
  running?.scene.wake();
  renderScenePicker();
  write(saveScene(email, id));
}

// ---- Earlier photos ----

const photoGrid = $<HTMLDivElement>('.photo-grid');
let savedPhotos: SavedPhoto[] = [];
let photoSwitching = false;

async function renderPhotoLibrary(reload = true) {
  if (reload) {
    try {
      savedPhotos = await listSavedPhotos(email);
    } catch {
      savedPhotos = [];
    }
  }
  photoGrid.replaceChildren();
  const tile = (src: string | null, label: string, pressed: boolean) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'photo-choice';
    btn.setAttribute('aria-pressed', String(pressed));
    btn.setAttribute('aria-label', label);
    if (src) btn.style.backgroundImage = `url("${src}")`;
    return btn;
  };
  if (photo) photoGrid.append(tile(photo.data, 'Current photo', true));
  for (const saved of savedPhotos) {
    const wrap = document.createElement('div');
    wrap.className = 'photo-tile';
    const btn = tile(saved.data, 'Switch to this photo', false);
    btn.addEventListener('click', () => switchToPhoto(saved));
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'photo-delete';
    del.setAttribute('aria-label', 'Delete this photo');
    del.textContent = '×';
    del.addEventListener('click', () => {
      // Ask once more in place, since a deleted photo can't come back.
      if (!del.classList.contains('confirm')) {
        del.classList.add('confirm');
        del.textContent = 'Delete?';
        return;
      }
      savedPhotos = savedPhotos.filter((p) => p.id !== saved.id);
      renderPhotoLibrary(false);
      write(deleteSavedPhoto(email, saved.id));
    });
    wrap.append(btn, del);
    photoGrid.append(wrap);
  }
  const add = tile(null, 'Add a photo', false);
  add.classList.add('photo-add');
  add.innerHTML = '<span aria-hidden="true">+</span><span>Add photo</span>';
  add.addEventListener('click', () => fileInput.click());
  photoGrid.append(add);
}

/** Cloud colours that suit a photo, from a small copy of it. */
async function photoPalette(src: string): Promise<string[]> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, 64, 64);
  return paletteFromPixels(ctx.getImageData(0, 0, 64, 64).data);
}

/** Give every cloud a colour from the new background's palette (undoable). */
function recolorBubbles(palette: string[]) {
  if (!bubbles.length) return;
  remember('changing cloud colours', bubbles.map((b) => b.id));
  const colors = recolor(bubbles, palette);
  for (const b of bubbles) {
    const color = colors.get(b.id);
    if (!color || color === b.color) continue;
    b.color = color;
    write(updateBubble(email, b.id, { color }));
  }
  sync();
}

/** Swap an earlier photo in as the background; the current one is kept in its place. */
async function switchToPhoto(saved: SavedPhoto) {
  if (photoSwitching) return;
  photoSwitching = true;
  try {
    const next: StoredPhoto = { data: saved.data, width: saved.width, height: saved.height, id: saved.id };
    if (saved.head) next.head = saved.head;
    if (photo?.scene) next.scene = photo.scene;
    next.palette = await photoPalette(next.data);
    if (photo) await keepPhoto(email, photo);
    await savePhoto(email, next);
    recolorBubbles(next.palette);
    await deleteSavedPhoto(email, saved.id);
    photo = next;
    applyPhoto();
    await renderPhotoLibrary();
    if (!next.head) {
      scenePicker.hidden = true;
      startMarking();
    }
  } catch (e) {
    showToast(`Couldn't switch photos: ${(e as Error).message}`);
  } finally {
    photoSwitching = false;
  }
}

$('.choose-scene').addEventListener('click', () => {
  menu.hidden = true;
  renderScenePicker();
  void renderPhotoLibrary();
  scenePicker.hidden = false;
});
$('.scene-close').addEventListener('click', () => {
  scenePicker.hidden = true;
});

// Taps and drags on empty space go to the background. The first one also lets sound start.
function onEmpty(e: PointerEvent): boolean {
  const t = e.target as Element;
  return t === board || t === layer || t === tails || t.closest('.tails') !== null;
}
board.addEventListener('pointerdown', (e) => {
  running?.scene.wake();
  if (running && onEmpty(e)) running.scene.poke(e.clientX, e.clientY, true);
});
board.addEventListener('pointermove', (e) => {
  if (!running || !onEmpty(e)) return;
  if (e.pointerType === 'mouse' || e.buttons) running.scene.poke(e.clientX, e.clientY, false, e.buttons > 0);
});

// ---- Keeping bubbles apart ----------------------------------------------------------------------

/**
 * How much the bubbles are shrunk. They're shown full size at the window size they were arranged
 * in (or the size the page opened at), shrink in step when the window gets smaller, and never
 * shrink just because two of them overlap. Tidy up can pick a smaller size when space is tight;
 * that and the window size it was made for are remembered on this device.
 */
let bubbleScale = 1;
const savedFit = (() => {
  try {
    const v = JSON.parse(localStorage.getItem('bubbles:fit') ?? 'null') as { scale: number; w: number; h: number } | null;
    return v && v.scale > 0 && v.w > 0 && v.h > 0 ? v : null;
  } catch {
    return null;
  }
})();
let fitBase = savedFit ?? { scale: 1, w: innerWidth, h: innerHeight };

function placedBubbles(): Placed[] {
  return bubbles.flatMap((b) => {
    const el = elements.get(b.id);
    if (!el || el.classList.contains('popping')) return [];
    return [{ id: b.id, x: b.x * innerWidth, y: b.y * innerHeight, w: el.offsetWidth, h: el.offsetHeight }];
  });
}

/** Shrink every bubble just enough that none overlap where they are (say, after a resize). */
function fitBubbles() {
  const shrink = Math.min(1, innerWidth / fitBase.w, innerHeight / fitBase.h);
  bubbleScale = Math.max(MIN_BUBBLE_SCALE * 0.8, fitBase.scale * shrink);
  layer.style.setProperty('--bubble-scale', bubbleScale.toFixed(3));
  tidyButton.hidden = bubbles.length < 2;
}

function setFitBase(scale: number) {
  fitBase = { scale, w: innerWidth, h: innerHeight };
  localStorage.setItem('bubbles:fit', JSON.stringify(fitBase));
}

const tidyButton = $<HTMLButtonElement>('.tidy');

// The Cloud size slider in the menu sizes every cloud at once (remembered on this device, like Tidy up's size).
const cloudSize = $<HTMLInputElement>('.cloud-size');
cloudSize.addEventListener('input', () => {
  setFitBase(clamp(Number(cloudSize.value), 0.45, 1.8));
  fitBubbles();
  drawTails();
});

/** Screen areas bubbles keep clear of when tidying: the buttons, and the head cut-out if shown. */
function keepClear(): Rect[] {
  const rects: Rect[] = [];
  for (const sel of ['.menu-button', '.sound-toggle', '.todo-toggle', '.add', '.tidy']) {
    const el = app.querySelector<HTMLElement>(sel);
    if (!el || el.hidden || el.offsetParent === null) continue;
    const r = el.getBoundingClientRect();
    rects.push({ x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 });
  }
  if (currentScene() !== 'photo') {
    const c = headCutout(layout);
    rects.push({ x: c.x - c.rx * 0.8, y: c.y - c.ry * 0.85, w: c.rx * 1.6, h: c.ry * 1.7 });
  }
  return rects;
}

/** Which arrangement the next tap on Tidy up uses; it cycles. */
let nextArrangement = 0;

tidyButton.addEventListener('click', () => {
  const items = placedBubbles();
  if (items.length < 2) return;
  const mode = ARRANGEMENTS[nextArrangement % ARRANGEMENTS.length];
  nextArrangement++;
  remember('tidying up', items.map((b) => b.id));
  const { positions, scale } = tidyLayout(items, innerWidth, innerHeight, layout, keepClear(), mode);
  setFitBase(scale);
  showToast(`Arranged ${ARRANGEMENT_NAMES[mode]}. Tap again for another way.`);
  layer.classList.add('tidying');
  tails.classList.add('tidying');
  for (const b of bubbles) {
    const p = positions.get(b.id);
    if (!p) continue;
    b.x = p.x;
    b.y = p.y;
    positionBubble(b);
    write(updateBubble(email, b.id, { x: p.x, y: p.y }));
  }
  fitBubbles();
  setTimeout(() => {
    layer.classList.remove('tidying');
    drawTails();
    tails.classList.remove('tidying');
  }, 650);
});

// ---- Small bubbles -----------------------------------------------------------------------------

function sync() {
  const ids = new Set(bubbles.map((b) => b.id));
  for (const [id, el] of elements) {
    if (!ids.has(id)) {
      el.remove();
      elements.delete(id);
    }
  }
  for (const b of bubbles) {
    const el = elements.get(b.id) ?? renderBubble(b);
    updateBubbleEl(b, el);
  }
  updateHint();
  fitBubbles();
  drawTails();
  if (focusId) renderFocus();
  renderTodoPanel();
  drawMissingArt();
}

function renderBubble(b: Bubble) {
  const el = document.createElement('div');
  el.className = 'bubble';
  el.dataset.id = b.id;
  // Each cloud bobs at its own gentle pace, so they don't move in lockstep.
  let h = 0;
  for (const ch of b.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  el.style.setProperty('--bob-time', `${(4.2 + (h % 100) / 40).toFixed(2)}s`);
  el.style.setProperty('--bob-delay', `${(-((h >> 8) % 100) / 20).toFixed(2)}s`);
  el.style.setProperty('--bob-height', `${(5 + ((h >> 16) % 4)).toFixed(0)}px`);
  el.innerHTML = `
    <svg aria-hidden="true"></svg>
    <div class="label"><div class="icon" aria-hidden="true"></div><div class="text"></div><div class="count"></div></div>
    <button class="pop" type="button" aria-label="Delete this bubble">×</button>
  `;
  layer.append(el);
  elements.set(b.id, el);
  el.querySelector('.pop')!.addEventListener('click', (e) => {
    e.stopPropagation();
    popBubble(el.dataset.id!);
  });
  new ResizeObserver(() => {
    shapeCloud(el, el.offsetWidth, el.offsetHeight, el.dataset.id!);
    drawTails();
  }).observe(el);
  attachDrag(el);
  return el;
}

function updateBubbleEl(b: Bubble, el: HTMLDivElement) {
  el.querySelector('.text')!.textContent = b.text || 'Untitled';
  renderIcon(el.querySelector<HTMLElement>('.icon')!, b, b.text);
  const open = openCount(b);
  el.querySelector('.count')!.textContent = b.items.length
    ? open
      ? `${open} to do`
      : 'all done ✓'
    : '';
  setCloudColor(el, b.color);
  if (draggingId !== b.id) positionBubble(b);
}

/** Where the picture sits in its circle, as the person framed it. */
function frameArt(target: HTMLElement, b: Bubble) {
  target.style.setProperty('--art-zoom', String(b.artZoom ?? 1));
  target.style.setProperty('--art-x', `${((b.artX ?? 0) * 100).toFixed(1)}%`);
  target.style.setProperty('--art-y', `${((b.artY ?? 0) * 100).toFixed(1)}%`);
}

/** A bubble's picture: its chosen emoji, else its AI drawing, else an emoji guessed from its name. */
function renderIcon(target: HTMLElement, b: Bubble, text: string) {
  const art = !b.icon && b.art && b.artFor === text ? b.art : '';
  const busy = !b.icon && drawing.has(b.id);
  // While the first picture is being painted, a soft dab of paint stands in rather than an emoji.
  const key = art ? `art:${art.length}:${art.slice(-32)}` : busy ? 'paint' : `emoji:${iconFor(text, b.icon)}`;
  target.classList.toggle('drawing', busy);
  target.classList.toggle('has-art', !!art);
  if (art) frameArt(target, b);
  if (target.dataset.key === key) return;
  target.dataset.key = key;
  if (art) {
    const img = document.createElement('img');
    img.src = art;
    img.alt = '';
    img.draggable = false;
    target.replaceChildren(img);
    frameArt(target, b);
  } else if (busy) {
    const dab = document.createElement('span');
    dab.className = 'paint-dab';
    dab.style.setProperty('--dab', b.color.replace(/[\d.]+\)$/, '1)'));
    target.replaceChildren(dab);
  } else {
    target.textContent = iconFor(text, b.icon);
  }
}

// ---- AI drawings -------------------------------------------------------------------------------

/** Bubbles being drawn right now, and names whose drawing failed (not retried until reload). */
const drawing = new Set<string>();
const failed = new Set<string>();
let artErrorShown = false;

/** Draw a picture for every bubble whose name has none yet, two at a time. */
function drawMissingArt() {
  for (const b of bubbles) {
    if (drawing.size >= 2) return;
    const text = b.text.trim();
    if (b.icon || drawing.has(b.id) || !text || text === 'New thought') continue;
    // Only draw a bubble that has no picture for its current name. A picture in an older style is
    // kept (Draw again redraws it), so pictures never change unless the name does or Tim asks.
    if (b.art && b.artFor === text) continue;
    if (failed.has(text) || (focusId === b.id && document.activeElement === focusTitle)) continue;
    drawing.add(b.id);
    refreshIcons(b.id);
    drawArt(text, b.artDesc)
      .then((art) => {
        // Note it locally too, so the next pass doesn't draw it again before the save echoes back.
        const current = bubbles.find((x) => x.id === b.id);
        if (current) Object.assign(current, { art, artFor: text, artStyle: ART_STYLE });
        return updateBubble(email, b.id, { art, artFor: text, artStyle: ART_STYLE });
      })
      .catch((e: Error) => {
        failed.add(text);
        if (!artErrorShown) {
          artErrorShown = true;
          showToast(`Couldn't draw a picture, so it shows an emoji for now: ${e.message}`);
        }
      })
      .finally(() => {
        drawing.delete(b.id);
        refreshIcons(b.id);
        drawMissingArt();
      });
  }
}

function refreshIcons(id: string) {
  const b = bubbles.find((x) => x.id === id);
  const el = elements.get(id);
  if (b && el) renderIcon(el.querySelector<HTMLElement>('.icon')!, b, b.text);
  if (b && focusId === id) showFocusIcon();
}

function positionBubble(b: Bubble) {
  const el = elements.get(b.id);
  if (!el) return;
  el.style.left = `${b.x * innerWidth}px`;
  el.style.top = `${b.y * innerHeight}px`;
}

function shapeCloud(container: Element, w: number, h: number, seed: string) {
  if (w < 20 || h < 20) return; // Not laid out yet.
  const svg = container.querySelector('svg')!;
  const key = `${w}x${h}:${seed}`;
  if (svg.dataset.key === key) return;
  svg.dataset.key = key;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.innerHTML = cloudSvg(w, h, seed, w > 300 ? 2.5 : 1.5);
}

/**
 * Colour a cloud. The puffs are drawn solid and the whole cloud is made see-through at once, so
 * overlapping puffs don't show darker.
 */
function setCloudColor(container: HTMLElement, rgba: string, opacity?: number) {
  const m = rgba.match(/rgba\(([^)]+),\s*([\d.]+)\)/);
  container.style.setProperty('--cloud', m ? `rgb(${m[1]})` : rgba);
  container.style.setProperty('--cloud-opacity', String(opacity ?? (m ? Number(m[2]) : 1)));
}

/**
 * A bubble's unscaled size. Remembered while a bubble is being dragged, so moving it doesn't
 * force the browser to lay the page out again on every frame.
 */
const sizes = new WeakMap<HTMLElement, { w: number; h: number }>();
function sizeOf(el: HTMLElement): { w: number; h: number } {
  const known = draggingId ? sizes.get(el) : undefined;
  if (known) return known;
  const size = { w: el.offsetWidth, h: el.offsetHeight };
  sizes.set(el, size);
  return size;
}

/** The little trail of circles from the head to each bubble. */
function drawTails() {
  const size = clamp(layout.scale * 1.4, 1, 1.5);
  const parts: string[] = [];
  for (const b of bubbles) {
    const el = elements.get(b.id);
    if (!el || el.classList.contains('popping')) continue;
    const bx = b.x * innerWidth;
    const by = b.y * innerHeight;
    const head = tailStart(layout, bx, by);
    const dx = bx - head.x;
    const dy = by - head.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    // Distance from the bubble's centre to its edge along the line to the head.
    const { w, h } = sizeOf(el);
    const rx = (w / 2) * bubbleScale;
    const ry = (h / 2) * bubbleScale;
    const ux = dx / dist;
    const uy = dy / dist;
    const edge = 1 / Math.sqrt((ux * ux) / (rx * rx) + (uy * uy) / (ry * ry));
    const span = dist - edge;
    if (span < 30) continue;
    // A trail of circles, about one every 20px, growing from the head toward the bubble along a
    // gentle arc that bows upward. Solid colour with a white rim so they stand out on the photo.
    const count = clamp(Math.round(span / 20), 5, 36);
    const solid = b.color.replace(/[\d.]+\)$/, '1)');
    const sx = head.x + ux * span * 0.03;
    const sy = head.y + uy * span * 0.03;
    const ex = head.x + ux * span * 0.88;
    const ey = head.y + uy * span * 0.88;
    // Bend sideways from the straight line, toward the top of the screen (or outward, for a
    // bubble straight above the head).
    let px = -uy;
    let py = ux;
    if (py > 0.01 || (Math.abs(py) <= 0.01 && px * dx < 0)) {
      px = -px;
      py = -py;
    }
    const bend = Math.min(span * 0.16, 70);
    const cx = (sx + ex) / 2 + px * bend;
    const cy = (sy + ey) / 2 + py * bend;
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1);
      const d = (5 + f * 10) * size;
      const x = (1 - f) ** 2 * sx + 2 * (1 - f) * f * cx + f * f * ex;
      const y = (1 - f) ** 2 * sy + 2 * (1 - f) * f * cy + f * f * ey;
      parts.push(
        `<span style="left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px;background:${solid}"></span>`,
      );
    }
  }
  tails.innerHTML = parts.join('');
}

function attachDrag(el: HTMLDivElement) {
  let start: { px: number; py: number; x: number; y: number; id: number } | null = null;
  let dragging = false;
  const bubble = () => bubbles.find((b) => b.id === el.dataset.id);

  let frame = 0;
  let last = { x: 0, y: 0 };
  el.addEventListener('pointerdown', (e) => {
    const b = bubble();
    if (!b || (e.target as HTMLElement).closest('.pop')) return;
    start = { px: e.clientX, py: e.clientY, x: b.x, y: b.y, id: e.pointerId };
    dragging = false;
    // Hold on to the pointer from the start, so a quick flick can't slip off the bubble.
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // The pointer may already be gone.
    }
  });
  /** Move the bubble and its trail at most once per frame, however fast the pointer reports. */
  const moveTo = () => {
    frame = 0;
    const b = bubble();
    if (!b || !dragging) return;
    b.x = last.x;
    b.y = last.y;
    positionBubble(b);
    drawTails();
  };
  el.addEventListener('pointermove', (e) => {
    const b = bubble();
    if (!start || !b || e.pointerId !== start.id) return;
    const dx = e.clientX - start.px;
    const dy = e.clientY - start.py;
    if (!dragging && Math.hypot(dx, dy) > 6) {
      dragging = true;
      for (const other of elements.values()) sizeOf(other);
      draggingId = b.id;
      el.classList.add('dragging');
      layer.append(el); // bring to front
    }
    if (dragging) {
      last = { x: clamp(start.x + dx / innerWidth, 0.03, 0.97), y: clamp(start.y + dy / innerHeight, 0.03, 0.97) };
      frame ||= requestAnimationFrame(moveTo);
    }
  });
  const end = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return;
    const wasDrag = dragging;
    if (frame) {
      cancelAnimationFrame(frame);
      moveTo();
    }
    const { x: startX, y: startY } = start;
    start = null;
    dragging = false;
    draggingId = null;
    el.classList.remove('dragging');
    const b = bubble();
    if (!b) return;
    if (wasDrag) {
      remember('moving a bubble', [b.id], { [b.id]: { x: startX, y: startY } });
      drawTails();
      write(updateBubble(email, b.id, { x: b.x, y: b.y }));
    }
    else if (e.type === 'pointerup') openFocus(b.id);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

$('.add').addEventListener('click', () => {
  const taken = [...elements.values()].map((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  });
  const isPhone = innerWidth <= 500;
  const spot = placeBubble(taken, { w: isPhone ? 150 : 190, h: isPhone ? 105 : 125 }, innerWidth, innerHeight, layout);
  const b: Bubble = {
    id: crypto.randomUUID(),
    text: 'New thought',
    color: nextColor(bubbles, photo?.palette?.length ? photo.palette : PALETTE),
    ...spot,
    items: [],
    createdAt: Date.now(),
  };
  remember('adding a bubble', [b.id]);
  bubbles = [...bubbles, b];
  sync();
  write(saveBubble(email, b));
  const el = elements.get(b.id);
  el?.classList.add('appearing');
  el?.addEventListener('animationend', () => el.classList.remove('appearing'), { once: true });
  openFocus(b.id, true);
});

// ---- Deleting with undo ------------------------------------------------------------------------

let toastTimer = 0;

function popBubble(id: string) {
  const b = bubbles.find((x) => x.id === id);
  const el = elements.get(id);
  if (!b) return;
  remember(`letting go of "${truncate(b.text, 28)}"`, [id]);
  if (el) {
    el.classList.add('popping');
    elements.delete(id);
    setTimeout(() => el.remove(), 260);
  }
  if (focusId === id) closeFocus();
  write(deleteBubble(email, id));
  showToast(`Let go of "${truncate(b.text, 28)}"`, true);
}

function showToast(message: string, undo = false) {
  toast.querySelector('span')!.textContent = message;
  toast.querySelector('button')!.hidden = !undo;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.hidden = true;
  }, 5000);
}

toast.querySelector('button')!.addEventListener('click', () => {
  toast.hidden = true;
  undo();
});

// ---- Undo (Ctrl+Z / ⌘Z, and the toast's Undo button) --------------------------------------------

interface Step {
  label: string;
  /** Each bubble as it was before, or null if it didn't exist yet. */
  before: Map<string, Bubble | null>;
  /** Steps with the same key close together (typing) count as one. */
  key?: string;
  at: number;
}
const history: Step[] = [];

/**
 * Note the bubbles a change is about to touch, so undo() can put them back. `override` gives
 * fields that have already changed locally (a drag moves the bubble before it's saved).
 */
function remember(label: string, ids: string[], override: Record<string, Partial<Bubble>> = {}, key?: string) {
  const now = Date.now();
  const last = history[history.length - 1];
  if (key && last?.key === key && now - last.at < 2000) {
    last.at = now;
    return;
  }
  const before = new Map<string, Bubble | null>();
  for (const id of ids) {
    const b = bubbles.find((x) => x.id === id);
    before.set(id, b ? { ...structuredClone(b), ...override[id] } : null);
  }
  history.push({ label, before, key, at: now });
  if (history.length > 60) history.shift();
}

function undo() {
  const step = history.pop();
  if (!step) {
    showToast('Nothing to undo.');
    return;
  }
  for (const [id, prev] of step.before) {
    if (prev) {
      const existing = bubbles.find((x) => x.id === id);
      if (existing) Object.assign(existing, prev);
      else bubbles = [...bubbles, prev];
      write(saveBubble(email, prev));
    } else {
      bubbles = bubbles.filter((x) => x.id !== id);
      if (focusId === id) closeFocus(false);
      write(deleteBubble(email, id));
    }
  }
  layer.classList.add('tidying');
  sync();
  for (const b of bubbles) positionBubble(b);
  setTimeout(() => {
    layer.classList.remove('tidying');
    drawTails();
  }, 650);
  showToast(`Undid ${step.label}.`);
}

addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return;
  // Inside a text box with something typed, leave the browser's own undo alone.
  const t = e.target as HTMLElement;
  const field = t.closest('input, textarea, [contenteditable="true"]') as HTMLInputElement | HTMLTextAreaElement | null;
  if (field && field.value !== '') return;
  e.preventDefault();
  undo();
});

function write(p: Promise<void>) {
  p.catch((e: Error) => showToast(`Couldn't save: ${e.message}`));
}

function truncate(s: string, n: number) {
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

// ---- The opened bubble: its to-do list ---------------------------------------------------------

const focus = $<HTMLElement>('.focus');
const focusCloud = $<HTMLDivElement>('.focus-cloud');
const focusTitle = $<HTMLInputElement>('.focus-title');
const focusCount = $<HTMLParagraphElement>('.focus-count');
const focusList = $<HTMLUListElement>('.focus-items');
const focusAdd = $<HTMLFormElement>('.focus-add');
const focusAddInput = focusAdd.querySelector('input')!;
let focusId: string | null = null;

const focused = () => bubbles.find((b) => b.id === focusId);

function sizeFocusCloud() {
  const w = Math.min(560, innerWidth - 16);
  const h = Math.min(680, innerHeight - 32);
  focusCloud.style.width = `${w}px`;
  focusCloud.style.height = `${h}px`;
  shapeCloud(focusCloud, w, h, focusId ?? '');
}

function openFocus(id: string, isNew = false) {
  const b = bubbles.find((x) => x.id === id);
  if (!b) return;
  menu.hidden = true;
  focusId = id;
  focus.hidden = false;
  sizeFocusCloud();
  focusList.innerHTML = '';
  focusTitle.value = b.text;
  iconPicker.hidden = true;
  renderFocus();
  // Grow out of the small bubble.
  const from = elements.get(id)?.getBoundingClientRect();
  const to = focusCloud.getBoundingClientRect();
  if (from) {
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    const s = Math.max(from.width / to.width, 0.15);
    focusCloud.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0.4 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 320, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.1)' },
    );
    focus.querySelector('.focus-backdrop')!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250 });
  }
  if (isNew) {
    focusTitle.focus();
    focusTitle.select();
  } else {
    // Ready to type a to-do straight away.
    focusAddInput.focus({ preventScroll: true });
  }
}

function closeFocus(animate = true) {
  if (!focusId) return;
  commitTitle();
  const id = focusId;
  focusId = null;
  const to = elements.get(id)?.getBoundingClientRect();
  const from = focusCloud.getBoundingClientRect();
  if (!animate || !to) {
    focus.hidden = true;
    return;
  }
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const s = Math.max(to.width / from.width, 0.15);
  focus.querySelector('.focus-backdrop')!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220 });
  focusCloud
    .animate(
      [
        { transform: 'none', opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0.3 },
      ],
      { duration: 240, easing: 'ease-in' },
    )
    .finished.then(() => {
      if (!focusId) focus.hidden = true;
    });
}

function renderFocus() {
  const b = focused();
  if (!b) {
    if (focusId) closeFocus(false);
    return;
  }
  setCloudColor(focusCloud, b.color, 0.94);
  if (document.activeElement !== focusTitle) focusTitle.value = b.text;
  showFocusIcon();
  const open = openCount(b);
  focusCount.textContent = b.items.length
    ? open
      ? `${open} of ${b.items.length} to do`
      : `All ${b.items.length} done`
    : 'Nothing to do yet.';

  const items = sortedItems(b.items);
  const rows = new Map([...focusList.children].map((li) => [(li as HTMLElement).dataset.id!, li as HTMLLIElement]));
  for (const [id, li] of rows) {
    if (!items.some((i) => i.id === id)) li.remove();
  }
  const listHasFocus = focusList.contains(document.activeElement);
  items.forEach((item, index) => {
    let li = rows.get(item.id);
    if (!li) li = renderItem(item);
    li.classList.toggle('done', item.done);
    li.querySelector<HTMLInputElement>('input[type=checkbox]')!.checked = item.done;
    const text = li.querySelector<HTMLTextAreaElement>('textarea')!;
    if (document.activeElement !== text) text.value = item.text;
    if (focusList.children[index] !== li && !(listHasFocus && li.contains(document.activeElement))) {
      focusList.insertBefore(li, focusList.children[index] ?? null);
    }
  });
  for (const t of focusList.querySelectorAll('textarea')) if (t !== document.activeElement) fitText(t);
}

function renderItem(item: TodoItem): HTMLLIElement {
  const li = document.createElement('li');
  li.dataset.id = item.id;
  li.innerHTML = `
    <label class="check"><input type="checkbox" aria-label="Done" /><span></span></label>
    <textarea rows="1" maxlength="${LIMITS.item}" aria-label="To-do" enterkeyhint="done"></textarea>
    <button type="button" class="item-delete" aria-label="Delete to-do">×</button>
  `;
  li.querySelector<HTMLInputElement>('input[type=checkbox]')!.addEventListener('change', (e) => {
    const done = (e.target as HTMLInputElement).checked;
    const b = focused();
    if (done && b) {
      celebrate(li.querySelector<HTMLElement>('.check span')!, b.color);
      throwParty(b.color);
    }
    editItems((items) => items.map((i) => (i.id === item.id ? { ...i, done } : i)));
  });
  const text = li.querySelector<HTMLTextAreaElement>('textarea')!;
  text.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      text.blur();
    }
  });
  text.addEventListener('input', () => fitText(text));
  text.addEventListener('change', () => {
    const value = text.value.trim();
    editItems((items) =>
      value ? items.map((i) => (i.id === item.id ? { ...i, text: value } : i)) : items.filter((i) => i.id !== item.id),
    );
  });
  li.querySelector('.item-delete')!.addEventListener('click', () => {
    editItems((items) => items.filter((i) => i.id !== item.id));
  });
  return li;
}

/** Grow a to-do's text box to fit what's in it. */
function fitText(t: HTMLTextAreaElement) {
  t.style.height = 'auto';
  t.style.height = `${t.scrollHeight}px`;
}

function editItems(change: (items: TodoItem[]) => TodoItem[], key?: string) {
  const b = focused();
  if (!b) return;
  remember(`changing "${truncate(b.text, 28)}"`, [b.id], {}, key);
  write(updateBubble(email, b.id, { items: change(b.items).slice(0, LIMITS.items) }));
}

function commitTitle() {
  const b = focused();
  if (!b) return;
  const value = focusTitle.value.replace(/\s+/g, ' ').trim().slice(0, LIMITS.title);
  if (value && value !== b.text) {
    remember('renaming a bubble', [b.id]);
    write(updateBubble(email, b.id, { text: value }));
  }
  else focusTitle.value = b.text;
}

focusTitle.addEventListener('change', commitTitle);
focusTitle.addEventListener('input', showFocusIcon);
focusTitle.addEventListener('blur', () => setTimeout(drawMissingArt, 0));

const focusIcon = $<HTMLButtonElement>('.focus-icon');
const iconPicker = $<HTMLDivElement>('.icon-picker');

const iconGrid = $<HTMLDivElement>('.icon-grid');
const iconSearch = $<HTMLInputElement>('.icon-search');

/** The opened bubble's picture, following its name as it's typed unless one was chosen. */
function showFocusIcon() {
  const b = focused();
  if (!b) return;
  renderIcon(focusIcon, b, focusTitle.value.trim() || b.text);
  for (const btn of iconPicker.querySelectorAll<HTMLButtonElement>('button[data-icon]')) {
    btn.classList.toggle('selected', btn.dataset.icon === (b.icon ?? ''));
  }
}

function fillIconGrid() {
  const query = iconSearch.value.trim();
  const list = query ? searchEmoji(query, 80) : ICON_CHOICES;
  iconGrid.innerHTML = list.length
    ? list.map((i) => `<button type="button" data-icon="${i}">${i}</button>`).join('')
    : '<p>No emoji match that.</p>';
  showFocusIcon();
}

iconSearch.addEventListener('input', fillIconGrid);
iconSearch.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') e.preventDefault();
});

const describeForm = $<HTMLFormElement>('.art-describe');
const describeInput = describeForm.querySelector('input')!;

/** Redraw the opened bubble's picture, from a description if one is given. */
function redraw(description?: string) {
  const b = focused();
  if (!b) return;
  failed.delete(b.text.trim());
  artErrorShown = false;
  const artDesc = description ?? b.artDesc ?? '';
  remember('changing a picture', [b.id]);
  Object.assign(b, { icon: '', artFor: '', artDesc });
  iconPicker.hidden = true;
  focusIcon.setAttribute('aria-expanded', 'false');
  write(updateBubble(email, b.id, { icon: '', artFor: '', artDesc }));
  drawMissingArt();
}

describeForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = describeInput.value.trim();
  if (text) redraw(text);
});

$('.icon-redraw').addEventListener('click', () => redraw());

$('.icon-auto').addEventListener('click', () => {
  const b = focused();
  // Back to a drawing of the name itself.
  if (b?.artDesc) redraw('');
});

// ---- Framing the picture in its circle ----

const artFrame = $<HTMLDivElement>('.art-frame');
const framePreview = $<HTMLDivElement>('.art-frame-preview');
const zoomInput = $<HTMLInputElement>('.art-zoom');
let frameSave = 0;

function showFraming() {
  const b = focused();
  const hasArt = !!(b && !b.icon && b.art && b.artFor === b.text.trim());
  artFrame.hidden = !hasArt;
  if (!b || !hasArt) return;
  renderIcon(framePreview, b, b.text.trim());
  zoomInput.value = String(b.artZoom ?? 1);
}

/** Apply a framing change everywhere it shows, and save it once the fiddling stops. */
function setFraming(change: Partial<Pick<Bubble, 'artZoom' | 'artX' | 'artY'>>) {
  const b = focused();
  if (!b) return;
  remember('adjusting a picture', [b.id], {}, `frame:${b.id}`);
  Object.assign(b, change);
  b.artZoom = clamp(b.artZoom ?? 1, 0.5, 2.5);
  b.artX = clamp(b.artX ?? 0, -0.6, 0.6);
  b.artY = clamp(b.artY ?? 0, -0.6, 0.6);
  for (const el of [framePreview, focusIcon, elements.get(b.id)?.querySelector<HTMLElement>('.icon')]) {
    if (el) frameArt(el, b);
  }
  clearTimeout(frameSave);
  const { id, artZoom, artX, artY } = b;
  frameSave = window.setTimeout(() => write(updateBubble(email, id, { artZoom, artX, artY })), 400);
}

zoomInput.addEventListener('input', () => setFraming({ artZoom: Number(zoomInput.value) }));
$('.art-reset').addEventListener('click', () => {
  setFraming({ artZoom: 1, artX: 0, artY: 0 });
  zoomInput.value = '1';
});

let frameDrag: { px: number; py: number; x: number; y: number; id: number } | null = null;
framePreview.addEventListener('pointerdown', (e) => {
  const b = focused();
  if (!b) return;
  frameDrag = { px: e.clientX, py: e.clientY, x: b.artX ?? 0, y: b.artY ?? 0, id: e.pointerId };
  framePreview.setPointerCapture(e.pointerId);
  e.preventDefault();
});
framePreview.addEventListener('pointermove', (e) => {
  if (!frameDrag || e.pointerId !== frameDrag.id) return;
  const size = framePreview.offsetWidth || 1;
  setFraming({ artX: frameDrag.x + (e.clientX - frameDrag.px) / size, artY: frameDrag.y + (e.clientY - frameDrag.py) / size });
});
const endFrameDrag = () => {
  frameDrag = null;
};
framePreview.addEventListener('pointerup', endFrameDrag);
framePreview.addEventListener('pointercancel', endFrameDrag);
framePreview.addEventListener('wheel', (e) => {
  e.preventDefault();
  const b = focused();
  setFraming({ artZoom: (b?.artZoom ?? 1) * (e.deltaY < 0 ? 1.06 : 1 / 1.06) });
  zoomInput.value = String(focused()?.artZoom ?? 1);
}, { passive: false });

focusIcon.addEventListener('click', () => {
  if (iconPicker.hidden) {
    iconSearch.value = '';
    describeInput.value = focused()?.artDesc ?? '';
    fillIconGrid();
    showFraming();
  }
  iconPicker.hidden = !iconPicker.hidden;
  focusIcon.setAttribute('aria-expanded', String(!iconPicker.hidden));
});

iconPicker.addEventListener('click', (e) => {
  const btn = (e.target as Element).closest<HTMLButtonElement>('button[data-icon]');
  const b = focused();
  if (!btn || !b) return;
  const icon = btn.dataset.icon ?? '';
  remember('changing a picture', [b.id]);
  b.icon = icon;
  showFocusIcon();
  iconPicker.hidden = true;
  focusIcon.setAttribute('aria-expanded', 'false');
  write(updateBubble(email, b.id, { icon }));
  drawMissingArt();
});
focusTitle.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    closeFocus();
  }
});

focusAdd.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = focusAddInput.value.trim();
  if (!text) return;
  focusAddInput.value = '';
  editItems((items) => [...items, { id: crypto.randomUUID(), text, done: false }]);
});

$('.focus-close').addEventListener('click', () => closeFocus());
$('.focus-backdrop').addEventListener('click', () => closeFocus());
$('.focus-delete').addEventListener('click', () => focusId && popBubble(focusId));
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && focusId) closeFocus();
});

addEventListener('resize', applyLayout);
applyLayout();
loadEmoji().then(sync, () => {});

// ---- Sidebar with every to-do ------------------------------------------------------------------

const todoPanel = $<HTMLElement>('.todo-panel');
const todoToggle = $<HTMLButtonElement>('.todo-toggle');
const todoGroups = $<HTMLDivElement>('.todo-groups');
const todoCount = $<HTMLElement>('.todo-count');
/** Items mid-celebration: kept on screen until their animation ends, then saved as done. */
const celebrating = new Set<string>();

function setPanelOpen(open: boolean) {
  todoPanel.hidden = !open;
  board.classList.toggle('panel-open', open);
  todoToggle.setAttribute('aria-expanded', String(open));
  localStorage.setItem('bubbles:panel', open ? 'open' : 'closed');
  if (open) renderTodoPanel();
}

todoToggle.addEventListener('click', () => setPanelOpen(todoPanel.hidden));
$('.todo-close').addEventListener('click', () => setPanelOpen(false));
setPanelOpen(localStorage.getItem('bubbles:panel') === 'open');

function renderTodoPanel() {
  const open = bubbles.reduce((n, b) => n + openCount(b), 0);
  todoCount.textContent = open ? String(open) : '';
  if (todoPanel.hidden) return;
  const groups = bubbles
    .map((b) => ({ b, items: b.items.filter((i) => !i.done || celebrating.has(i.id)) }))
    .filter((g) => g.items.length);
  if (!groups.length) {
    todoGroups.innerHTML = `<p class="todo-empty">${
      bubbles.some((b) => b.items.length) ? 'All done! 🎉' : 'Open a bubble to add to-dos.'
    }</p>`;
    return;
  }
  // Rebuild, but leave rows that are mid-animation alone.
  const keep = new Map<string, HTMLElement>();
  for (const row of todoGroups.querySelectorAll<HTMLElement>('.todo-row.celebrating')) keep.set(row.dataset.id!, row);
  todoGroups.replaceChildren(
    ...groups.map(({ b, items }) => {
      const section = document.createElement('section');
      section.className = 'todo-group';
      section.style.setProperty('--group', b.color);
      const head = document.createElement('button');
      head.type = 'button';
      head.className = 'todo-group-head';
      head.innerHTML = `<span class="icon" aria-hidden="true"></span><span class="name"></span>`;
      renderIcon(head.querySelector<HTMLElement>('.icon')!, b, b.text);
      head.querySelector('.name')!.textContent = b.text;
      head.addEventListener('click', () => openFocus(b.id));
      section.append(head);
      for (const item of items) section.append(keep.get(item.id) ?? todoRow(b, item));
      return section;
    }),
  );
}

function todoRow(b: Bubble, item: TodoItem): HTMLElement {
  const row = document.createElement('label');
  row.className = 'todo-row';
  row.dataset.id = item.id;
  row.innerHTML = `<input type="checkbox" /><span class="box" aria-hidden="true"></span><span class="text"></span>`;
  row.querySelector('.text')!.textContent = item.text;
  const box = row.querySelector<HTMLInputElement>('input')!;
  box.addEventListener('change', () => {
    if (!box.checked || celebrating.has(item.id)) return;
    remember('checking off a to-do', [b.id]);
    celebrating.add(item.id);
    row.classList.add('celebrating');
    celebrate(row.querySelector<HTMLElement>('.box')!, b.color);
    throwParty(b.color);
    elements.get(b.id)?.animate(
      [
        { transform: 'translate(-50%, -50%) scale(1)' },
        { transform: 'translate(-50%, -50%) scale(1.15) rotate(-4deg)' },
        { transform: 'translate(-50%, -50%) scale(0.95) rotate(3deg)' },
        { transform: 'translate(-50%, -50%) scale(1)' },
      ],
      { duration: 600, easing: 'ease-out', delay: 250 },
    );
    row
      .animate(
        [
          { transform: 'none', opacity: 1, offset: 0 },
          { transform: 'scale(1.04)', opacity: 1, offset: 0.35 },
          { transform: 'translateX(40px)', opacity: 0, offset: 1 },
        ],
        { duration: 900, delay: 350, easing: 'ease-in', fill: 'forwards' },
      )
      .finished.then(() =>
        row.animate([{ height: `${row.offsetHeight}px` }, { height: '0px', paddingTop: '0px', paddingBottom: '0px' }], {
          duration: 200,
          fill: 'forwards',
        }).finished,
      )
      .then(() => {
        const current = bubbles.find((x) => x.id === b.id);
        if (current) {
          write(
            updateBubble(email, b.id, {
              items: current.items.map((i) => (i.id === item.id ? { ...i, done: true } : i)),
            }),
          );
        }
      })
      .finally(() => {
        celebrating.delete(item.id);
        renderTodoPanel();
      });
  });
  return row;
}

/** A burst of confetti and sparkles from a checkbox. */
function celebrate(from: HTMLElement, color: string) {
  const r = from.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const solid = color.replace(/[\d.]+\)$/, '1)');
  const colors = [solid, '#f2c14e', '#e07a5f', '#81b29a', '#9fb4c0', '#b8b0c8', '#ffffff'];
  const bits = ['✨', '⭐', '🎉', '💫'];
  for (let i = 0; i < 48; i++) {
    const p = document.createElement('span');
    p.className = 'confetti';
    const isEmoji = i % 6 === 0;
    if (isEmoji) {
      p.textContent = bits[(i / 6) % bits.length | 0];
      p.classList.add('emoji');
    } else {
      p.style.background = colors[i % colors.length];
      p.style.borderRadius = i % 3 ? '2px' : '50%';
    }
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    document.body.append(p);
    const angle = Math.random() * Math.PI * 2;
    const speed = 70 + Math.random() * 150;
    const dx = Math.cos(angle) * speed;
    const dy = Math.sin(angle) * speed - 40;
    const spin = (Math.random() - 0.5) * 720;
    p.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.4) rotate(0deg)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(calc(-50% + ${dx * 1.3}px), calc(-50% + ${dy + 120}px)) scale(0.8) rotate(${spin}deg)`, opacity: 0 },
      ],
      { duration: 1000 + Math.random() * 500, easing: 'cubic-bezier(0.2, 0.8, 0.4, 1)' },
    ).finished.then(() => p.remove());
  }
  // A ring that pops out from the checkbox.
  const ring = document.createElement('span');
  ring.className = 'confetti-ring';
  ring.style.left = `${x}px`;
  ring.style.top = `${y}px`;
  ring.style.borderColor = solid;
  document.body.append(ring);
  ring
    .animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.3)', opacity: 1 },
        { transform: 'translate(-50%, -50%) scale(2.6)', opacity: 0 },
      ],
      { duration: 600, easing: 'ease-out' },
    )
    .finished.then(() => ring.remove());
}
