// Fingers on phones. An iPhone may give a finger any number, even one below zero, but lots of the games use -1 or
// "below 0" to mean "no finger is on the stick", so the stick showed up and nothing moved. Here every finger gets a
// small number (2, 3, 4...) before the game sees it. It also keeps the page from sliding when you drag in a game.

type W = Window & typeof globalThis;

/** Gives out small numbers and remembers which finger has which. */
class Numbers {
  private small = new Map<number, number>();
  private gone = new Set<number>();
  get(real: number, down: boolean): number {
    if (down) {
      // fingers that left keep their number until the next one lands: a phone still sends events after they go
      for (const r of this.gone) this.small.delete(r);
      this.gone.clear();
    }
    let n = this.small.get(real);
    if (n === undefined) {
      const used = new Set(this.small.values());
      for (n = 2; used.has(n); n++);
      this.small.set(real, n);
    }
    return n;
  }
  leave(real: number) { this.gone.add(real); }
  real(n: number): number | undefined { for (const [r, s] of this.small) if (s === n) return r; return undefined; }
}

const set = (o: object, k: string, v: number) => { try { Object.defineProperty(o, k, { value: v, configurable: true }); } catch { /* read only: leave it */ } };

/** Whether the page could slide under this spot (and nothing there needs it to). */
function wouldSlide(t: Element, w: W) {
  if (t.closest('input, select, textarea, .rules-dim, .hub-dim')) return false;
  for (let el: Element | null = t; el; el = el.parentElement) {
    const s = w.getComputedStyle(el);
    if (s.touchAction === 'none') return false;
    if (/auto|scroll/.test(s.overflowY + s.overflowX) && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)) return false;
  }
  return true;
}

/** Must run before the game adds its own listeners at the window. `on` says whether a game is open. */
export function hookFingers(w: W, on: () => boolean) {
  const pens = new Numbers(), touches = new Numbers();
  const pointer = (e: PointerEvent) => {
    if (!e.isTrusted || e.pointerType !== 'touch') return;
    const real = e.pointerId;
    set(e, 'pointerId', pens.get(real, e.type === 'pointerdown'));
    if (e.type === 'pointerup' || e.type === 'pointercancel') pens.leave(real);
  };
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerover', 'pointerout', 'pointerenter', 'pointerleave', 'gotpointercapture', 'lostpointercapture'] as const)
    w.addEventListener(t, pointer, { capture: true, passive: true });

  let sliding = false;
  const touch = (e: TouchEvent) => {
    if (!e.isTrusted) return;
    const start = e.type === 'touchstart', ended: number[] = [];
    const done = new Set<Touch>();
    for (const list of [e.changedTouches, e.touches, e.targetTouches]) for (const t of Array.from(list)) {
      if (done.has(t)) continue;
      done.add(t);
      // some phones hand over the same object again, already renumbered
      if (Object.prototype.hasOwnProperty.call(t, 'identifier')) continue;
      const real = t.identifier;
      set(t, 'identifier', touches.get(real, start));
      if (list === e.changedTouches && (e.type === 'touchend' || e.type === 'touchcancel')) ended.push(real);
    }
    for (const r of ended) touches.leave(r);
    if (start && e.touches.length === 1) sliding = on() && wouldSlide(e.target as Element, w);
    if (e.type === 'touchmove' && sliding && e.cancelable) e.preventDefault();
  };
  for (const t of ['touchstart', 'touchend', 'touchcancel'] as const) w.addEventListener(t, touch, { capture: true, passive: true });
  w.addEventListener('touchmove', touch, { capture: true, passive: false });

  // the browser itself only knows the finger's real number
  const P = w.Element.prototype;
  for (const k of ['setPointerCapture', 'releasePointerCapture', 'hasPointerCapture'] as const) {
    const real = P[k] as (this: Element, id: number) => unknown;
    (P as unknown as Record<string, unknown>)[k] = function (this: Element, id: number) { return real.call(this, pens.real(id) ?? id); };
  }
}
