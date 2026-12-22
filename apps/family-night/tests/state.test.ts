import { expect, test } from 'vitest';
import { JOBS, MYSTERY, MYSTERY_JOBS, PEOPLE } from '../src/jobs';
import { canRespin, jobOf, mysteryPerson, personWith, respin, START, turn, undo } from '../src/state';
import { archieAt, DURATION, TURN, wheelAt } from '../src/archie';

test('every week each job has one person, and everyone moves to a new job', () => {
  for (let w = 0; w < 12; w++) {
    expect(new Set(PEOPLE.map((_, p) => jobOf(p, w))).size).toBe(JOBS.length);
    PEOPLE.forEach((_, p) => {
      expect(jobOf(p, w + 1)).not.toBe(jobOf(p, w));
      expect(personWith(jobOf(p, w), w)).toBe(p);
    });
    expect(jobOf(mysteryPerson(w), w)).toBe(MYSTERY);
  }
});

test('all 50 mystery jobs come up before any repeats', () => {
  expect(MYSTERY_JOBS).toHaveLength(50);
  expect(new Set(MYSTERY_JOBS.map(([t]) => t)).size).toBe(50);
  let s = START;
  const seen: number[] = [];
  for (let i = 0; i < 50; i++) seen.push((s = turn(s, i + 1)).mystery);
  expect(new Set(seen).size).toBe(50);
  const again = turn(s, 99, () => 0.999);
  expect(again.mystery).not.toBe(s.mystery);
  expect(again.used).toEqual([again.mystery]);
});

test('one respin a week, and the job turned down goes back in the pile', () => {
  const one = turn(START, 1);
  const two = respin(one);
  expect(two.mystery).not.toBe(one.mystery);
  expect(two.used).toEqual([two.mystery]);
  expect(two.turns).toBe(one.turns);
  expect(respin(two)).toBe(two);
  expect(canRespin(turn(two, 2))).toBe(true);
  expect(canRespin(START)).toBe(false);
  // Even when every job has been used.
  const all = { ...one, used: MYSTERY_JOBS.map((_, i) => i) };
  expect(respin(all).mystery).not.toBe(all.mystery);
});

test('undo puts back last week, once', () => {
  const one = turn(START, 1);
  const two = turn(one, 2);
  const back = undo(two);
  expect(back).toEqual({ ...one, respun: true, prev: null });
  expect(undo(back)).toBe(back);
});

test('the wheel goes from rest to exactly one job over, and Archie never jumps', () => {
  expect(wheelAt(0)).toBe(0);
  expect(wheelAt(DURATION)).toBe(TURN);
  let last = archieAt(0);
  for (let t = 1 / 120; t <= DURATION; t += 1 / 120) {
    const p = archieAt(t);
    for (const k of ['hip', 'neck', 'handL', 'handR', 'footL', 'footR'] as const) {
      const d = Math.hypot(p[k].x - last[k].x, p[k].y - last[k].y);
      expect(d, `${k} at ${t.toFixed(2)}s`).toBeLessThan(18);
    }
    last = p;
  }
});
