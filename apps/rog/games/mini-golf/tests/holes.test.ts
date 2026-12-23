import { describe, expect, it } from 'vitest';
import { BALL_R, COURSES, H, HOLES, W, inShape, simulateShot, staticSegs, type Hole, type Pt } from '../src/course';

// Every hole has to be playable: a search for shots finds a way into the cup in a few strokes.

const CELL = 10;
/** Distance to the cup around walls, on a grid, so the search knows which way is closer. */
function distanceMap(h: Hole) {
  const cols = W / CELL,
    rows = H / CELL;
  const segs = staticSegs(h);
  const inside = (x: number, y: number) => {
    let c = false;
    const p = h.outline;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
    return c;
  };
  const open = (x: number, y: number) =>
    inside(x, y) &&
    !(h.blocks ?? []).some(b => inShape(b, x, y)) &&
    !(h.lava ?? []).some(s => inShape(s, x, y)) &&
    !(h.water ?? []).some(s => inShape(s, x, y));
  void segs;
  const dist = new Float64Array(cols * rows).fill(Infinity);
  const q: number[] = [];
  const start = Math.floor(h.cup[1] / CELL) * cols + Math.floor(h.cup[0] / CELL);
  dist[start] = 0;
  q.push(start);
  while (q.length) {
    const i = q.shift()!;
    const cx = i % cols,
      cy = (i / cols) | 0;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = cx + dx,
        ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const j = ny * cols + nx;
      if (dist[j] !== Infinity || !open(nx * CELL + 5, ny * CELL + 5)) continue;
      dist[j] = dist[i] + 1;
      q.push(j);
    }
  }
  // portals and loops are shortcuts the grid can't see; treat their entrances as near the cup's side
  return (p: Pt) => {
    const i = Math.floor(p[1] / CELL) * cols + Math.floor(p[0] / CELL);
    return dist[i] ?? Infinity;
  };
}

function solve(h: Hole, maxShots: number) {
  const dist = distanceMap(h);
  let beam: { at: Pt; shots: number }[] = [{ at: h.tee, shots: 0 }];
  for (let shot = 1; shot <= maxShots; shot++) {
    const next: { at: Pt; score: number }[] = [];
    for (const s of beam) {
      for (let a = 0; a < 360; a += 3) {
        for (let p = 0.15; p <= 1.001; p += 0.085) {
          const { ball, events } = simulateShot(h, s.at, (a * Math.PI) / 180, p, shot * 2.7);
          if (ball.sunk) return shot;
          if (events.includes('lava') || events.includes('water')) continue;
          const at: Pt = [ball.x, ball.y];
          let score = dist(at);
          if (events.includes('warp') || events.includes('loop')) score -= 2;
          next.push({ at, score });
        }
      }
    }
    next.sort((a, b) => a.score - b.score);
    beam = [];
    for (const n of next) {
      if (beam.some(b => Math.hypot(b.at[0] - n.at[0], b.at[1] - n.at[1]) < 25)) continue;
      beam.push({ at: n.at, shots: shot });
      if (beam.length >= 4) break;
    }
  }
  return Infinity;
}

describe('holes', () => {
  for (const h of COURSES.flatMap(c => c.holes)) {
    it(`${h.name} can be finished`, () => {
      const shots = solve(h, h.par + 1);
      expect(shots).toBeLessThanOrEqual(h.par + 1);
    }, 120_000);
  }

  it('tees and cups are on open ground', () => {
    for (const h of COURSES.flatMap(c => c.holes)) {
      for (const p of [h.tee, h.cup]) {
        expect((h.blocks ?? []).some(b => inShape({ ...b, x: b.x - BALL_R, y: b.y - BALL_R, w: b.w + 2 * BALL_R, h: b.h + 2 * BALL_R }, p[0], p[1]))).toBe(false);
        expect((h.lava ?? []).some(s => inShape(s, p[0], p[1]))).toBe(false);
      }
    }
  });
});

describe('ball', () => {
  it('a soft putt straight at the cup goes in', () => {
    const h = HOLES[0];
    const { ball } = simulateShot(h, [200, 180], -Math.PI / 2, 0.3);
    expect(ball.sunk).toBe(true);
  });
  it('lava sends you back to where you hit from', () => {
    const h = HOLES[1];
    const { ball, events } = simulateShot(h, [200, 500], -Math.PI / 2 - 0.5, 0.8);
    expect(events).toContain('lava');
    expect([ball.x, ball.y]).toEqual([200, 500]);
  });
  it('the loop needs speed', () => {
    const h = HOLES[3];
    expect(simulateShot(h, [200, 560], -Math.PI / 2, 0.2).events).not.toContain('loop');
    expect(simulateShot(h, [200, 560], -Math.PI / 2, 0.9).events).toContain('loop');
  });
});
