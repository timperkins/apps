// Small stand-ins for newer browser features that older iPads, Chromebooks and Firefox don't have.
// Imported first in main.ts, so every game can use them. Each one is only added when it's missing.

type Radii = number | DOMPointInit | (number | DOMPointInit)[];

/** Turns roundRect's radii argument into four corner radii (top-left, top-right, bottom-right, bottom-left). */
function corners(r: Radii | undefined, w: number, h: number): [number, number, number, number] {
  const num = (v: number | DOMPointInit | undefined) => (typeof v === 'number' ? v : (v?.x ?? 0)) || 0;
  const list = Array.isArray(r) ? r.map(num) : [num(r)];
  let c: [number, number, number, number];
  if (list.length >= 4) c = [list[0], list[1], list[2], list[3]];
  else if (list.length === 3) c = [list[0], list[1], list[2], list[1]];
  else if (list.length === 2) c = [list[0], list[1], list[0], list[1]];
  else c = [list[0] ?? 0, list[0] ?? 0, list[0] ?? 0, list[0] ?? 0];
  // Shrink the corners if they don't fit, like the real roundRect does.
  const aw = Math.abs(w), ah = Math.abs(h);
  const f = Math.min(1, aw / (c[0] + c[1] || 1), aw / (c[2] + c[3] || 1), ah / (c[0] + c[3] || 1), ah / (c[1] + c[2] || 1));
  return c.map((v) => Math.max(0, v * f)) as [number, number, number, number];
}

function roundRectPolyfill(this: CanvasRenderingContext2D | Path2D, x: number, y: number, w: number, h: number, radii?: Radii) {
  const [tl, tr, br, bl] = corners(radii, w, h);
  // Works for negative widths and heights too: draw from the real top-left corner.
  if (w < 0) { x += w; w = -w; }
  if (h < 0) { y += h; h = -h; }
  this.moveTo(x + tl, y);
  this.lineTo(x + w - tr, y);
  if (tr) this.arcTo(x + w, y, x + w, y + tr, tr);
  this.lineTo(x + w, y + h - br);
  if (br) this.arcTo(x + w, y + h, x + w - br, y + h, br);
  this.lineTo(x + bl, y + h);
  if (bl) this.arcTo(x, y + h, x, y + h - bl, bl);
  this.lineTo(x, y + tl);
  if (tl) this.arcTo(x, y, x + tl, y, tl);
  this.closePath();
}

export function installCompat() {
  // ctx.roundRect: Safari before 16, Chrome before 99, Firefox before 112.
  for (const proto of [
    typeof CanvasRenderingContext2D !== 'undefined' ? CanvasRenderingContext2D.prototype : null,
    typeof Path2D !== 'undefined' ? Path2D.prototype : null,
    typeof OffscreenCanvasRenderingContext2D !== 'undefined' ? OffscreenCanvasRenderingContext2D.prototype : null,
  ]) {
    if (proto && typeof (proto as { roundRect?: unknown }).roundRect !== 'function') {
      Object.defineProperty(proto, 'roundRect', { value: roundRectPolyfill, configurable: true, writable: true });
    }
  }

  // crypto.randomUUID: Safari before 15.4, and any page not on https.
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.randomUUID !== 'function') {
    Object.defineProperty(c, 'randomUUID', {
      configurable: true,
      writable: true,
      value: () => {
        const b = new Uint8Array(16);
        if (typeof c.getRandomValues === 'function') c.getRandomValues(b);
        else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
        b[6] = (b[6] & 0x0f) | 0x40;
        b[8] = (b[8] & 0x3f) | 0x80;
        const h = [...b].map((v) => v.toString(16).padStart(2, '0')).join('');
        return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
      },
    });
  }

  // Array/String .at: Safari before 15.4.
  const at = function (this: ArrayLike<unknown>, i: number) {
    const n = Math.trunc(i) || 0;
    const k = n < 0 ? this.length + n : n;
    return k >= 0 && k < this.length ? this[k] : undefined;
  };
  for (const proto of [Array.prototype, String.prototype]) {
    if (typeof (proto as { at?: unknown }).at !== 'function') Object.defineProperty(proto, 'at', { value: at, configurable: true, writable: true });
  }
}

installCompat();
