import { describe, expect, it } from 'vitest';
import { Game, IDLE } from '../src/game';
import { BLINK_CYCLE, COURSE, COURSE2, T, buildCity, buildJail, idx, tileAt } from '../src/map';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Where on rect r is closest to point p, pulled `inset` tiles inside the edge. */
function closest(r: (typeof COURSE)[number], p: { x: number; y: number }, inset: number) {
  const [x, y, w, d] = r;
  return { x: clamp(p.x, x + inset, x + w - inset), y: clamp(p.y, y + inset, y + d - inset) };
}

function enterJail(g: Game, no: 1 | 2 = 1) {
  const m = g.city.map;
  const door = [...m.places].find(([, p]) => p === (no === 2 ? 'jail2' : 'jail'))![0];
  g.enterJail(door % m.w, Math.floor(door / m.w), no);
}

describe('jail parkour', () => {
  it('has a jail door and a jail 2 door in the city', () => {
    const m = buildCity();
    expect([...m.places.values()]).toContain('jail');
    expect([...m.places.values()]).toContain('jail2');
  });

  it('jail 2 has 4 platforms and the trophy after the last one', () => {
    const m = buildJail(COURSE2);
    expect(m.courseLabels!.size).toBe(4);
    const ti = m.tiles.indexOf(T.Trophy);
    const [x, y, w, d] = COURSE2[3];
    const tx = ti % m.w;
    const ty = Math.floor(ti / m.w);
    expect(tx === x + w && ty >= y && ty < y + d).toBe(true);
  });

  it('has 10 numbered platforms over a pit', () => {
    const m = buildJail();
    expect(COURSE.length).toBe(10);
    const nums = new Set(m.course);
    for (let n = 1; n <= 10; n++) expect(nums.has(n)).toBe(true);
    expect(m.courseLabels!.size).toBe(10);
    // the trophy is only next to the last platform
    const ti = m.tiles.indexOf(T.Trophy);
    expect(ti).toBeGreaterThan(0);
    const [x, y, w, d] = COURSE[COURSE.length - 1];
    const tx = ti % m.w;
    const ty = Math.floor(ti / m.w);
    expect(tx === x + w && ty >= y && ty < y + d).toBe(true);
  });

  it('sends you back to the start when you fall', () => {
    const g = new Game(null);
    enterJail(g);
    const [x, y, , , h] = COURSE[1];
    g.player.x = x + 0.5;
    g.player.y = y + 0.5;
    g.player.z = h;
    g.cur.course = 2;
    // walk off the edge into the pit
    for (let i = 0; i < 60; i++) g.update(1 / 60, { ...IDLE, mx: 0, my: -1, mag: 1 });
    expect(g.cur.course).toBe(0);
    const s = g.jail.map.spawns.start[0];
    expect(Math.hypot(g.player.x - s.x, g.player.y - s.y)).toBeLessThan(1.5);
  });

  it.each([
    [1, COURSE],
    [2, COURSE2],
  ] as const)('every jump on jail %i can be made', (no, course) => {
    for (let k = 0; k < course.length; k++) {
      const g = new Game(null);
      enterJail(g, no);
      const m = g.jail.map;
      const from: (typeof COURSE)[number] = k === 0 ? [1, 24, 8, 5, 0, 'b'] : course[k - 1];
      const to = course[k];
      // keep blinking platforms switched on for the jump
      const blink = m.blinks!.find((b) => b.tiles.includes(idx(m, to[0], to[1]))) ?? m.blinks!.find((b) => b.tiles.includes(idx(m, from[0], from[1])));
      if (blink) g.jailClock = (BLINK_CYCLE - blink.phase + 10 * BLINK_CYCLE) % BLINK_CYCLE;
      const toC = { x: to[0] + to[2] / 2, y: to[1] + to[3] / 2 };
      const start = closest(from, toC, 0.3);
      g.player.x = start.x;
      g.player.y = start.y;
      g.player.z = from[4];
      g.cur.course = k;
      let ok = false;
      for (let i = 0; i < 240 && !ok; i++) {
        const aim = closest(to, g.player, 0.45);
        const dx = aim.x - g.player.x;
        const dy = aim.y - g.player.y;
        const len = Math.hypot(dx, dy) || 1;
        g.update(1 / 60, { ...IDLE, mx: dx / len, my: dy / len, mag: len > 0.05 ? 1 : 0, jump: i === 0 && from[5] !== 's' });
        if (g.cur.course === k + 1) ok = true;
        if (g.cur.course === 0 && k > 0) break;
      }
      expect(ok, `jump to platform ${k + 1}`).toBe(true);
      expect(tileAt(m, g.player.x, g.player.y)).not.toBe(T.Wall);
    }
  });
});
