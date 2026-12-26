import { describe, expect, it } from 'vitest';
import { BubbleWorld } from './bubble-world';
import { KINDS, ShapeWorld } from './shape-world';
import { SOLFEGGIETTO } from './solfeggietto';

/** A repeatable stand-in for Math.random. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const SCREENS = [
  [320, 568],
  [390, 844],
  [844, 390],
  [1180, 820],
];
const FRAME = 1 / 60;

describe('bubbles', () => {
  it.each(SCREENS)('stay reachable on a %ix%i screen', (width, height) => {
    const world = new BubbleWorld(seeded(7));
    world.resize(width, height);
    for (let i = 0; i < 60 * 120; i++) {
      world.update(FRAME);
      if (i % 40 === 0 && i < 60 * 60) world.popAt(world.bubbles[0].x, world.bubbles[0].y);
    }
    expect(world.bubbles).toHaveLength(world.target());
    for (const b of world.bubbles) {
      expect(b.x).toBeGreaterThan(0);
      expect(b.x).toBeLessThan(width);
      expect(b.y).toBeGreaterThan(0);
      expect(b.y).toBeLessThan(height);
    }
  });

  it('pop on a near miss but not on a far one, and come back', () => {
    const world = new BubbleWorld(seeded(3));
    world.resize(390, 844);
    const [bubble] = world.bubbles;
    world.bubbles = [bubble];
    expect(world.popAt(bubble.x + bubble.r + 60, bubble.y)).toBeNull();
    expect(world.popAt(bubble.x + bubble.r + 10, bubble.y)).toBe(bubble);
    expect(world.bubbles).toHaveLength(0);
    for (let i = 0; i < 120; i++) world.update(FRAME);
    expect(world.bubbles).toHaveLength(1);
  });

  it('stay on screen when the phone turns', () => {
    const world = new BubbleWorld(seeded(5));
    world.resize(390, 844);
    world.resize(844, 390);
    for (const b of world.bubbles) expect(b.y).toBeLessThan(390);
  });
});

describe('shapes', () => {
  it.each(SCREENS)('stay inside a %ix%i screen when flung about', (width, height) => {
    const random = seeded(11);
    const world = new ShapeWorld(random);
    world.resize(width, height);
    expect(world.shapes).toHaveLength(KINDS.length);
    for (let i = 0; i < 60 * 60; i++) {
      if (i % 30 === 0) {
        world.release(1);
        const s = world.shapes[Math.floor(random() * world.shapes.length)];
        world.grab(1, s.x, s.y);
      }
      world.drag(1, random() * width, random() * height);
      world.update(FRAME);
      for (const s of world.shapes) {
        expect(s.x).toBeGreaterThanOrEqual(s.r - 0.01);
        expect(s.x).toBeLessThanOrEqual(width - s.r + 0.01);
        expect(s.y).toBeGreaterThanOrEqual(s.r - 0.01);
        expect(s.y).toBeLessThanOrEqual(height - s.r + 0.01);
      }
    }
  });

  it('follow the finger, then keep gliding after it lifts', () => {
    const world = new ShapeWorld(() => 0.5);
    world.resize(1000, 1000);
    const [s] = world.shapes;
    world.shapes = [s];
    s.x = 200;
    s.y = 500;
    expect(world.grab(1, 200, 500)).toBe(s);
    for (let i = 1; i <= 20; i++) {
      world.drag(1, 200 + i * 12, 500);
      world.update(FRAME);
    }
    const lifted = s.x;
    expect(lifted).toBeGreaterThan(320);
    world.release(1);
    for (let i = 0; i < 30; i++) world.update(FRAME);
    expect(s.x).toBeGreaterThan(lifted + 40);
  });

  it('push each other and report the bump', () => {
    const world = new ShapeWorld(() => 0.5);
    world.resize(1000, 1000);
    const [a, b] = world.shapes;
    world.shapes = [a, b];
    Object.assign(a, { x: 300, y: 500, vx: 600 });
    Object.assign(b, { x: 300 + a.r + b.r + 10, y: 500 });
    const bumps = Array.from({ length: 10 }, () => world.update(FRAME)).flat();
    expect(bumps.length).toBeGreaterThan(0);
    expect(b.vx).toBeGreaterThan(200);
  });

  it('can be held by two fingers at once', () => {
    const world = new ShapeWorld(() => 0.5);
    world.resize(1000, 1000);
    const first = world.grab(1, world.shapes[0].x, world.shapes[0].y);
    const second = world.grab(2, world.shapes[1].x, world.shapes[1].y);
    expect(first).not.toBe(second);
    world.release(1);
    expect(first!.held).toBeNull();
    expect(second!.held).not.toBeNull();
  });
});

describe('Solfeggietto', () => {
  it('opens with the right notes and ends on middle C', () => {
    // Eb C Eb G, C Eb D C, B G B D, G F Eb D
    expect(SOLFEGGIETTO.slice(0, 16)).toEqual([51, 48, 51, 55, 60, 63, 62, 60, 59, 55, 59, 62, 67, 65, 63, 62]);
    expect(SOLFEGGIETTO.at(-1)).toBe(60);
  });

  it('has every note, all within the range of a piano', () => {
    expect(SOLFEGGIETTO).toHaveLength(518);
    for (const note of SOLFEGGIETTO) expect(note >= 21 && note <= 108).toBe(true);
  });
});
