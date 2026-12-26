// Taps that work while another finger is down. A phone only makes a click when one finger touches the screen, so with
// a thumb on a game's stick, click alone would miss the 🧩 tab and the power cards.

/** Whether this device is mostly used with fingers. */
export const isTouch = () => matchMedia('(pointer: coarse)').matches;

// After a tap the phone also sends mouse events and a click to whatever is under the finger by then. If the tap just
// opened or closed a page, that would press something on it (or close it again), so they stop here.
let last = { t: -1e9, x: 0, y: 0 };
for (const type of ['mousedown', 'mouseup', 'click'] as const) {
  window.addEventListener(type, (e) => {
    if (e.timeStamp - last.t > 700 || Math.hypot(e.clientX - last.x, e.clientY - last.y) > 25) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
}

/** Calls f for a click, or for a tap by any finger. A finger that slides (scrolling) doesn't count. */
export function onTap(el: HTMLElement, f: (target: HTMLElement) => void) {
  const downs = new Map<number, { x: number; y: number; t: HTMLElement }>();
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.target as HTMLElement });
  });
  el.addEventListener('pointercancel', (e) => downs.delete(e.pointerId));
  el.addEventListener('pointerup', (e) => {
    const d = downs.get(e.pointerId);
    downs.delete(e.pointerId);
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
    if (!d.t.closest('input, label')) last = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    f(d.t);
  });
  el.addEventListener('click', (e) => f(e.target as HTMLElement));
}
