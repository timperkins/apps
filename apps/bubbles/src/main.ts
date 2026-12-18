import './style.css';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, logOut, redirectError, signIn } from './firebase';
import { ICON_CHOICES, iconFor } from './icons';
import {
  type Bubble,
  type Layout,
  type TodoItem,
  LIMITS,
  clamp,
  cloudPath,
  coverLayout,
  nextColor,
  openCount,
  placeBubble,
  sortedItems,
  tailStart,
  toPhoto,
} from './model';
import {
  type StoredPhoto,
  deleteBubble,
  prepareJpeg,
  saveBubble,
  saveHead,
  savePhoto,
  updateBubble,
  watchBubbles,
  watchPhoto,
} from './store';

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <div class="photo-blur" aria-hidden="true"></div>
  <div class="photo" aria-hidden="true"></div>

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
      <button type="button" class="choose-photo">Change photo</button>
      <button type="button" class="mark-head">Move head marker</button>
      <button type="button" class="signout">Sign out</button>
    </div>
    <button class="add" type="button" aria-label="Add a thought bubble">+</button>
  </section>

  <section class="marker" hidden>
    <p>Tap the top of your head</p>
  </section>

  <section class="focus" hidden>
    <div class="focus-backdrop"></div>
    <div class="focus-cloud" role="dialog" aria-modal="true" aria-label="Thought bubble">
      <svg aria-hidden="true"><path></path></svg>
      <div class="focus-body">
        <button class="focus-close" type="button" aria-label="Close">×</button>
        <button class="focus-icon" type="button" aria-label="Change picture" aria-expanded="false"></button>
        <div class="icon-picker" hidden>
          <button type="button" class="icon-auto" data-icon="">Auto</button>
          ${ICON_CHOICES.map((i) => `<button type="button" data-icon="${i}">${i}</button>`).join('')}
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
  photoEl.classList.toggle('has-photo', !!photo);
  photoPrompt.hidden = photo !== null;
  updateHint();
  applyLayout();
}

function updateHint() {
  hint.hidden = bubbles.length > 0 || !photo;
}

function applyLayout() {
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
    await savePhoto(email, await prepareJpeg(file));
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
}

marker.addEventListener('click', (e) => {
  marker.hidden = true;
  board.classList.remove('marking');
  const head = toPhoto(layout, e.clientX, e.clientY);
  if (photo) {
    photo = { ...photo, head };
    applyLayout();
  }
  write(saveHead(email, head));
});

$('.mark-head').addEventListener('click', () => {
  if (photo) startMarking();
  else showToast('Choose a photo first.');
});

menuButton.addEventListener('click', () => {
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
  drawTails();
  if (focusId) renderFocus();
}

function renderBubble(b: Bubble) {
  const el = document.createElement('div');
  el.className = 'bubble';
  el.dataset.id = b.id;
  el.innerHTML = `
    <svg aria-hidden="true"><path></path></svg>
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
    shapeCloud(el, el.offsetWidth, el.offsetHeight);
    drawTails();
  }).observe(el);
  attachDrag(el);
  return el;
}

function updateBubbleEl(b: Bubble, el: HTMLDivElement) {
  el.querySelector('.text')!.textContent = b.text || 'Untitled';
  el.querySelector('.icon')!.textContent = iconFor(b.text, b.icon);
  const open = openCount(b);
  el.querySelector('.count')!.textContent = b.items.length
    ? open
      ? `${open} to do`
      : 'all done ✓'
    : '';
  el.querySelector('path')!.setAttribute('fill', b.color);
  if (draggingId !== b.id) positionBubble(b);
}

function positionBubble(b: Bubble) {
  const el = elements.get(b.id);
  if (!el) return;
  el.style.left = `${b.x * innerWidth}px`;
  el.style.top = `${b.y * innerHeight}px`;
}

function shapeCloud(container: Element, w: number, h: number) {
  const svg = container.querySelector('svg')!;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.querySelector('path')!.setAttribute('d', cloudPath(w, h));
}

/** The little trail of circles from the head to each bubble. */
function drawTails() {
  const size = clamp(layout.scale * 1.4, 0.7, 1.4);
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
    const rx = el.offsetWidth / 2;
    const ry = el.offsetHeight / 2;
    const ux = dx / dist;
    const uy = dy / dist;
    const edge = 1 / Math.sqrt((ux * ux) / (rx * rx) + (uy * uy) / (ry * ry));
    const span = dist - edge;
    if (span < 30) continue;
    for (const [t, r] of [
      [0.1, 7],
      [0.36, 11],
      [0.66, 16],
    ]) {
      const d = r * size;
      const x = head.x + ux * span * t;
      const y = head.y + uy * span * t;
      parts.push(
        `<span style="left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px;background:${b.color}"></span>`,
      );
    }
  }
  tails.innerHTML = parts.join('');
}

function attachDrag(el: HTMLDivElement) {
  let start: { px: number; py: number; x: number; y: number; id: number } | null = null;
  let dragging = false;
  const bubble = () => bubbles.find((b) => b.id === el.dataset.id);

  el.addEventListener('pointerdown', (e) => {
    const b = bubble();
    if (!b || (e.target as HTMLElement).closest('.pop')) return;
    start = { px: e.clientX, py: e.clientY, x: b.x, y: b.y, id: e.pointerId };
    dragging = false;
  });
  el.addEventListener('pointermove', (e) => {
    const b = bubble();
    if (!start || !b || e.pointerId !== start.id) return;
    const dx = e.clientX - start.px;
    const dy = e.clientY - start.py;
    if (!dragging && Math.hypot(dx, dy) > 6) {
      dragging = true;
      draggingId = b.id;
      el.setPointerCapture(e.pointerId);
      el.classList.add('dragging');
      layer.append(el); // bring to front
    }
    if (dragging) {
      b.x = clamp(start.x + dx / innerWidth, 0.03, 0.97);
      b.y = clamp(start.y + dy / innerHeight, 0.03, 0.97);
      positionBubble(b);
      drawTails();
    }
  });
  const end = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return;
    const wasDrag = dragging;
    start = null;
    dragging = false;
    draggingId = null;
    el.classList.remove('dragging');
    const b = bubble();
    if (!b) return;
    if (wasDrag) write(updateBubble(email, b.id, { x: b.x, y: b.y }));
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
  const spot = placeBubble(taken, { w: isPhone ? 150 : 180, h: isPhone ? 80 : 95 }, innerWidth, innerHeight, layout);
  const b: Bubble = {
    id: crypto.randomUUID(),
    text: 'New thought',
    color: nextColor(bubbles),
    ...spot,
    items: [],
    createdAt: Date.now(),
  };
  bubbles = [...bubbles, b];
  sync();
  write(saveBubble(email, b));
  const el = elements.get(b.id);
  el?.classList.add('appearing');
  el?.addEventListener('animationend', () => el.classList.remove('appearing'), { once: true });
  openFocus(b.id, true);
});

// ---- Deleting with undo ------------------------------------------------------------------------

let lastPopped: Bubble | null = null;
let toastTimer = 0;

function popBubble(id: string) {
  const b = bubbles.find((x) => x.id === id);
  const el = elements.get(id);
  if (!b) return;
  lastPopped = structuredClone(b);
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
    lastPopped = null;
  }, 5000);
}

toast.querySelector('button')!.addEventListener('click', () => {
  if (lastPopped) write(saveBubble(email, lastPopped));
  lastPopped = null;
  toast.hidden = true;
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
  shapeCloud(focusCloud, w, h);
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
  focusCloud.querySelector('path')!.setAttribute('fill', b.color.replace(/[\d.]+\)$/, '0.94)'));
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

function editItems(change: (items: TodoItem[]) => TodoItem[]) {
  const b = focused();
  if (!b) return;
  write(updateBubble(email, b.id, { items: change(b.items).slice(0, LIMITS.items) }));
}

function commitTitle() {
  const b = focused();
  if (!b) return;
  const value = focusTitle.value.replace(/\s+/g, ' ').trim().slice(0, LIMITS.title);
  if (value && value !== b.text) write(updateBubble(email, b.id, { text: value }));
  else focusTitle.value = b.text;
}

focusTitle.addEventListener('change', commitTitle);
focusTitle.addEventListener('input', showFocusIcon);

const focusIcon = $<HTMLButtonElement>('.focus-icon');
const iconPicker = $<HTMLDivElement>('.icon-picker');

/** The opened bubble's picture, following its name as it's typed unless one was chosen. */
function showFocusIcon() {
  const b = focused();
  if (!b) return;
  focusIcon.textContent = iconFor(focusTitle.value, b.icon);
  for (const btn of iconPicker.querySelectorAll<HTMLButtonElement>('button')) {
    btn.classList.toggle('selected', btn.dataset.icon === (b.icon ?? ''));
  }
}

focusIcon.addEventListener('click', () => {
  iconPicker.hidden = !iconPicker.hidden;
  focusIcon.setAttribute('aria-expanded', String(!iconPicker.hidden));
});

iconPicker.addEventListener('click', (e) => {
  const btn = (e.target as Element).closest<HTMLButtonElement>('button');
  const b = focused();
  if (!btn || !b) return;
  const icon = btn.dataset.icon ?? '';
  b.icon = icon;
  showFocusIcon();
  iconPicker.hidden = true;
  focusIcon.setAttribute('aria-expanded', 'false');
  write(updateBubble(email, b.id, { icon }));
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
