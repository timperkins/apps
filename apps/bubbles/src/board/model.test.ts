import { describe, expect, it } from 'vitest';
import { iconFor } from './icons';
import { type Bubble, ARRANGEMENTS, MAX_ZOOM, fitScale, tidyLayout, PALETTE, cloudShape, coverLayout, headPoint, nextColor, openCount, paletteFromPixels, placeBubble, recolor, sortedItems, tailStart, toPhoto } from './model';

const bubble = (over: Partial<Bubble> = {}): Bubble => ({
  id: 'b', text: 'Work', color: PALETTE[0], x: 0.5, y: 0.2, items: [], createdAt: 0, ...over,
});

describe('model', () => {
  it('never zooms the photo far past fitting it, and keeps the head on screen', () => {
    for (const [w, h] of [[390, 844], [1280, 800], [768, 1024], [2560, 1440]]) {
      const l = coverLayout(w, h);
      const contain = Math.min(w / l.photo.width, h / l.photo.height);
      expect(l.scale).toBeLessThanOrEqual(contain * MAX_ZOOM + 1e-9);
      const pw = l.photo.width * l.scale;
      // Either it fills the width, or it's centred in it.
      if (pw >= w) expect(l.offsetX + pw).toBeGreaterThanOrEqual(w - 0.01);
      else expect(l.offsetX).toBeCloseTo((w - pw) / 2);
      const head = headPoint(l);
      expect(head.x).toBeGreaterThan(0);
      expect(head.x).toBeLessThan(w);
      expect(head.y).toBeGreaterThan(0);
    }
  });

  it('starts tails on the side of the head facing the bubble', () => {
    const l = coverLayout(1280, 800);
    const above = tailStart(l, 600, 0);
    const right = tailStart(l, 1280, 400);
    expect(above.y).toBeLessThan(right.y);
    expect(right.x).toBeGreaterThan(above.x);
  });

  it('places new bubbles away from existing ones', () => {
    const l = coverLayout(1280, 800);
    const first = placeBubble([], { w: 180, h: 95 }, 1280, 800, l);
    const taken = [{ x: first.x * 1280 - 90, y: first.y * 800 - 47, w: 180, h: 95 }];
    const second = placeBubble(taken, { w: 180, h: 95 }, 1280, 800, l);
    const gap = Math.hypot((second.x - first.x) * 1280, (second.y - first.y) * 800);
    expect(gap).toBeGreaterThan(150);
  });

  it('follows the head marker and maps screen points back to the photo', () => {
    const l = coverLayout(1280, 800, { width: 1000, height: 800 }, { x: 0.6, y: 0.3 });
    const head = headPoint(l);
    const back = toPhoto(l, head.x, head.y);
    expect(back.x).toBeCloseTo(0.6);
    expect(back.y).toBeCloseTo(0.3);
  });

  it('gives neighbouring bubbles different colours', () => {
    expect(nextColor([bubble({ color: PALETTE[0] })])).not.toBe(PALETTE[0]);
  });

  it('counts and sorts to-dos', () => {
    const items = [
      { id: '1', text: 'a', done: true },
      { id: '2', text: 'b', done: false },
    ];
    expect(openCount(bubble({ items }))).toBe(1);
    expect(sortedItems(items).map((i) => i.id)).toEqual(['2', '1']);
  });

  it('guesses a picture from the name, unless one was chosen', () => {
    expect(iconFor('Work')).toBe('💼');
    expect(iconFor('Kids')).toBe('🧒');
    expect(iconFor('House projects')).toBe('🏠');
    expect(iconFor('Health & exercise')).toBe('💪');
    expect(iconFor('Money')).toBe('💰');
    expect(iconFor('Friends')).toBe('🧑‍🤝‍🧑');
    expect(iconFor('Zxqv')).toBe('💭');
    expect(iconFor('Work', '🎯')).toBe('🎯');
    expect(iconFor('Work', '')).toBe('💼');
  });

  it('keeps every puff of a cloud inside its box, and the same shape each time', () => {
    for (const [w, h] of [[120, 70], [240, 90], [560, 680], [374, 812]]) {
      const shape = cloudShape(w, h, 'abc');
      expect(shape.puffs.length).toBeGreaterThanOrEqual(4);
      for (const c of shape.puffs) {
        expect(c.r).toBeGreaterThan(0);
        expect(c.cx - c.r).toBeGreaterThanOrEqual(0);
        expect(c.cy - c.r).toBeGreaterThanOrEqual(0);
        expect(c.cx + c.r).toBeLessThanOrEqual(w);
        expect(c.cy + c.r).toBeLessThanOrEqual(h);
      }
      expect(cloudShape(w, h, 'abc')).toEqual(shape);
    }
  });
});

describe('keeping bubbles apart', () => {
  const sizes = (n: number, w = 170, h = 110) =>
    Array.from({ length: n }, (_, i) => ({ id: `b${i}`, x: 100 + (i % 3) * 10, y: 100 + i * 5, w, h }));

  function overlaps(items: { w: number; h: number; id: string }[], pos: Map<string, { x: number; y: number }>, s: number, vw: number, vh: number) {
    const r = items.map((b) => {
      const p = pos.get(b.id)!;
      return { x: p.x * vw - (b.w * s) / 2, y: p.y * vh - (b.h * s) / 2, w: b.w * s, h: b.h * s };
    });
    let count = 0;
    for (let i = 0; i < r.length; i++)
      for (let j = i + 1; j < r.length; j++) {
        const w = Math.min(r[i].x + r[i].w, r[j].x + r[j].w) - Math.max(r[i].x, r[j].x);
        const h = Math.min(r[i].y + r[i].h, r[j].y + r[j].h) - Math.max(r[i].y, r[j].y);
        if (w > 4 && h > 4) count++;
      }
    return count;
  }

  it('spreads bubbles out without overlaps on a phone and a desktop', () => {
    for (const [vw, vh, n] of [
      [390, 844, 5],
      [390, 844, 9],
      [1280, 800, 6],
      [1280, 800, 12],
    ]) {
      const items = sizes(n, vw < 500 ? 140 : 180, vw < 500 ? 95 : 120);
      const layout = coverLayout(vw, vh);
      const { scale, positions } = tidyLayout(items, vw, vh, layout);
      expect(overlaps(items, positions, scale, vw, vh)).toBe(0);
      for (const p of positions.values()) {
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(1);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(1);
      }
    }
  });

  it('every arrangement keeps bubbles apart and on screen', () => {
    for (const mode of ARRANGEMENTS) {
      for (const [vw, vh, n] of [
        [390, 844, 7],
        [1280, 800, 10],
      ]) {
        const items = sizes(n, vw < 500 ? 140 : 180, vw < 500 ? 95 : 120);
        const { scale, positions } = tidyLayout(items, vw, vh, coverLayout(vw, vh), [], mode);
        expect(overlaps(items, positions, scale, vw, vh), `${mode} ${vw}x${vh}`).toBe(0);
        for (const p of positions.values()) {
          expect(p.x).toBeGreaterThan(0);
          expect(p.x).toBeLessThan(1);
          expect(p.y).toBeGreaterThan(0);
          expect(p.y).toBeLessThan(1);
        }
      }
    }
  });

  it('shrinks bubbles just enough to stop them overlapping', () => {
    const a = { id: 'a', x: 100, y: 100, w: 200, h: 100 };
    const b = { id: 'b', x: 260, y: 100, w: 200, h: 100 };
    expect(fitScale([a, { ...b, x: 400 }])).toBe(1);
    const s = fitScale([a, b]);
    expect(s).toBeLessThan(1);
    expect(s * 200).toBeLessThanOrEqual(160);
    // Stacked on purpose: shrinking can't separate them, so they're ignored.
    expect(fitScale([a, { ...b, x: 101 }])).toBe(1);
  });
});

describe('paletteFromPixels', () => {
  const pixels = (colors: [number, number, number, number][]) =>
    colors.flatMap(([r, g, b, n]) => Array.from({ length: n }, () => [r, g, b, 255]).flat());

  it('makes eight soft, distinct colours that follow the photo', () => {
    // Mostly blue sky, some green hills, a red jacket.
    const p = paletteFromPixels(pixels([[70, 130, 200, 600], [60, 140, 70, 300], [200, 40, 40, 60]]));
    expect(p).toHaveLength(8);
    expect(new Set(p).size).toBe(8);
    for (const c of p) expect(c).toMatch(/^rgba\(\d+, \d+, \d+, 0\.82\)$/);
    const [r, g, b] = p[0].match(/\d+/g)!.map(Number);
    expect(b).toBeGreaterThan(r); // the biggest colour, blue, comes first
    expect(b).toBeGreaterThan(g - 10);
  });

  it('still gives enough colours for a nearly grey photo', () => {
    expect(paletteFromPixels(pixels([[120, 120, 120, 500], [130, 128, 125, 500]]))).toHaveLength(8);
  });

  it('recolours bubbles in the order they were made', () => {
    const a = { id: 'a', createdAt: 2 } as Bubble;
    const b = { id: 'b', createdAt: 1 } as Bubble;
    const m = recolor([a, b], ['x', 'y']);
    expect(m.get('b')).toBe('x');
    expect(m.get('a')).toBe('y');
  });
});
