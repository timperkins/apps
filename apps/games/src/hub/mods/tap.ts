// Taps that work while another finger is down. A phone only makes a click when one finger touches the screen, so with
// a thumb on a game's stick, click alone would miss the 🧩 tab and the power cards.

/** Whether this device is mostly used with fingers. */
export const isTouch = () => matchMedia('(pointer: coarse)').matches;

/** Calls f for a click, or for a tap by any finger. A finger that slides (scrolling) doesn't count. */
export function onTap(el: HTMLElement, f: (target: HTMLElement) => void) {
  const downs = new Map<number, { x: number; y: number; t: HTMLElement }>();
  let tapped = -1e9;
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.target as HTMLElement });
  });
  el.addEventListener('pointercancel', (e) => downs.delete(e.pointerId));
  el.addEventListener('pointerup', (e) => {
    const d = downs.get(e.pointerId);
    downs.delete(e.pointerId);
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
    tapped = e.timeStamp;
    f(d.t);
  });
  el.addEventListener('click', (e) => {
    // the click a phone makes after a tap that already counted
    if (e.timeStamp - tapped < 700) { e.preventDefault(); return; }
    f(e.target as HTMLElement);
  });
}
