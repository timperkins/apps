// A small blocky person for the 2D games that draw their own people, the same short and chunky kind as My Character's:
// a big square head with two-tone eyes and thick brows, a block body with cuffs, square fists and big sneakers. Everything is drawn from the feet up, so it can stand anywhere at any size.

import { browOf, cloth, faceOf, getCharacter, randomCharacter, type Character } from './character';

export interface BlockyLook {
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  shoes?: string;
  style?: 'short' | 'long' | 'bun' | 'curly' | 'spiky' | 'bald' | 'none';
  hat?: string;
  /** Hat shape: a cap with a peak, or a helmet or hood that wraps the head. */
  hatKind?: 'cap' | 'helmet' | 'hood' | 'top' | 'beanie' | 'brim' | 'crown' | 'party';
  /** A stripe across the shirt. */
  trim?: string;
  glasses?: boolean | 'sun';
  /** Bare legs under shorts or a skirt. */
  shorts?: boolean;
  /** Sleeves: short unless you say so. */
  sleeves?: 'long' | 'none';
  cape?: string;
  /** happy, cool, grin or calm. Left out, it goes with their hair and skin. */
  face?: string;
}

export interface BlockyPose {
  /** Which way it looks across the screen, -1 left to 1 right. */
  look?: number;
  /** Seen from behind. */
  back?: boolean;
  /** Walk swing, -1 to 1 (0 is standing still). */
  step?: number;
  /** A proper walk, instead of `step`: legs swing from the hip, arms swing the other way. See gait() for an easy way to get one. */
  walk?: Walk;
  /** Arms up, 0 to 1. */
  arms?: number;
  /** Knees bent, 0 to 1 (landing). */
  squash?: number;
  /** Sitting (riding something): the legs fold forward and the seat is at (x, y). */
  sit?: boolean;
  /** Knocked out: X eyes. */
  ko?: boolean;
  /** How far the cape blows out, -1 to 1. */
  wind?: number;
  /** Leave out the shadow on the floor. */
  noShadow?: boolean;
}

export interface Walk {
  /** Where in the stride they are, in radians (a full turn is two steps). */
  at: number;
  /** How much they are walking: 0 standing still, 1 full strides. */
  amount: number;
  /** Which way across the screen: -1 left, 1 right, near 0 when walking up or down it. */
  side: number;
}

export interface Gait extends Walk { x: number; y: number; t: number; vx: number; vy: number; back: boolean }
const gaits = new WeakMap<object, Gait>(), named = new Map<string, Gait>();
/**
 * Works out a walk from how someone really moves across the screen, so the feet keep up with the ground and stop when they do.
 * Call it once a frame with the same `who` (the person, or a name for them if they're a new object every time), where they are, the time in seconds and how tall they are drawn.
 */
export function gait(who: object | string, x: number, y: number, t: number, h: number): Gait {
  let g = typeof who === 'string' ? named.get(who) : gaits.get(who);
  if (!g) {
    g = { at: 0, amount: 0, side: 0, x, y, t, vx: 0, vy: 0, back: false };
    if (typeof who === 'string') named.set(who, g); else gaits.set(who, g);
  }
  const dt = t - g.t;
  if (dt === 0) return g;
  const dx = x - g.x, dy = y - g.y;
  g.x = x; g.y = y; g.t = t;
  // After a pause or a jump to somewhere else, just stand there.
  if (dt < 0 || dt > 0.25 || Math.hypot(dx, dy) > h * 1.5) { g.vx = g.vy = g.amount = 0; g.back = false; return g; }
  const k = 1 - Math.exp(-dt * 16);
  g.vx += (dx / dt - g.vx) * k; g.vy += (dy / dt - g.vy) * k;
  const v = Math.hypot(g.vx, g.vy), going = v > h * 0.12;
  g.amount += ((going ? Math.min(1, 0.45 + v / (h * 1.6)) : 0) - g.amount) * (1 - Math.exp(-dt * 12));
  if (g.amount < 0.02) g.amount = 0;
  // One full turn covers about 0.73 of their height. Fast runners take longer strides instead of blurring their feet.
  if (going) {
    g.at = (g.at + Math.min(v / (h * 0.116), 17) * dt) % (Math.PI * 2);
    g.side += (g.vx / v - g.side) * k;
    g.back = g.vy < 0 && -g.vy > Math.abs(g.vx) * (g.back ? 1.1 : 1.6);
  } else if (g.amount < 0.3) g.back = false;
  return g;
}

/** A walk for a game that already keeps its own walk timer: `at` in radians, if they're walking, and which way across the screen (-1 to 1). */
export const stride = (at: number, walking: boolean, side: number): Walk | undefined => (walking ? { at, amount: 1, side: Math.max(-1, Math.min(1, side)) } : undefined);

const cache = new Map<string, string>();
/** Lighter (f > 0) or darker (f < 0). Only #rrggbb colours change; anything else comes back as it is. */
function tone(hex: string, f: number): string {
  if (hex.length !== 7 || hex[0] !== '#') return hex;
  const key = hex + f;
  let v = cache.get(key);
  if (!v) {
    const n = parseInt(hex.slice(1), 16);
    const m = (c: number) => Math.round(f < 0 ? c * (1 + f) : c + (255 - c) * f);
    v = `rgb(${m(n >> 16)},${m((n >> 8) & 255)},${m(n & 255)})`;
    if (cache.size > 4000) cache.clear();
    cache.set(key, v);
  }
  return v;
}

const STYLES: Record<string, BlockyLook['style']> = { short: 'short', spiky: 'spiky', long: 'long', ponytail: 'bun', afro: 'curly', wavy: 'curly', curly: 'curly', none: 'none' };
const HATS: Record<string, BlockyLook['hatKind']> = { cap: 'cap', beanie: 'beanie', top: 'top', pirate: 'brim', cowboy: 'brim', crown: 'crown', party: 'party' };

/** Someone from My Character as a small blocky person, for 2D games: drawBlocky(c, x, y, h, lookOf(getCharacter())). */
export function lookOf(c: Character): BlockyLook {
  return {
    skin: c.skin, hair: c.hairColor, shirt: cloth(c.shirtColor), pants: cloth(c.pantsColor), shoes: cloth(c.shoes), style: STYLES[c.hair] ?? 'short',
    hat: c.hat === 'none' ? undefined : c.hat === 'pirate' ? '#26222e' : c.hatColor, hatKind: HATS[c.hat],
    trim: c.shirt === 'stripes' ? '#f7f4ec' : undefined, glasses: c.glasses === 'sun' ? 'sun' : c.glasses === 'round',
    shorts: c.pants === 'shorts' || c.pants === 'skirt', sleeves: c.shirt === 'tank' ? 'none' : c.shirt === 'hoodie' || c.shirt === 'jacket' || c.shirt === 'suit' ? 'long' : undefined,
    cape: c.cape === 'none' ? undefined : c.capeColor, face: c.face,
  };
}

/** Draws a person with its feet at (x, y), `h` tall from feet to the top of the head. */
let mine: BlockyLook | undefined, readAt = -1e9;
/** Your own My Character, ready to draw every frame (read again once a second, in case it changed). */
export function myLook(): BlockyLook {
  if (!mine || performance.now() - readAt > 1000) { mine = lookOf(getCharacter()); readAt = performance.now(); }
  return mine;
}

const made = new Map<number, BlockyLook>();
/** Someone the game made up: the same seed always gives the same hair and face. Spread it and set the colors the game wants. */
export function folk(seed: number): BlockyLook {
  let l = made.get(seed);
  if (!l) {
    let n = (Math.floor(Math.abs(seed)) * 7919 + 101) % 2147483647 || 1;
    const c = randomCharacter(() => { n = (n * 16807) % 2147483647; return n / 2147483647; });
    l = lookOf({ ...c, hat: 'none', cape: 'none' });
    if (made.size > 500) made.clear();
    made.set(seed, l);
  }
  return l;
}
/** A seed for folk() out of any text (their colors, their name), so they stay the same person from frame to frame. */
export const seedOf = (text: string) => { let n = 7; for (const ch of text) n = (n * 31 + ch.charCodeAt(0)) >>> 0; return n % 9973; };

export function drawBlocky(c: CanvasRenderingContext2D, x: number, y: number, h: number, l: BlockyLook, p: BlockyPose = {}) {
  const u = h / 40; // drawn on a 40-high grid
  const step = p.step ?? 0;
  const look = Math.max(-1, Math.min(1, p.look ?? 0));
  const back = !!p.back;
  const arms = p.arms ?? 0;
  const style = l.style ?? 'short';
  c.save();
  c.translate(x, y);
  c.scale(u, u);
  const box = (bx: number, by: number, w: number, hh: number, col: string, r = 1) => {
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(bx, by, w, hh, r);
    c.fill();
  };
  // A block: a flat front with a light top edge and a dark side, so it looks solid.
  const block = (bx: number, by: number, w: number, hh: number, col: string, r = 1) => {
    box(bx, by, w, hh, col, r);
    box(bx + w - Math.min(1.6, w * 0.25), by + 0.4, Math.min(1.6, w * 0.25), hh - 0.8, tone(col, -0.22), 0.5);
    box(bx + 0.6, by, w - 1.2, 0.9, tone(col, 0.28), 0.4);
  };
  if (!p.noShadow) {
    c.fillStyle = 'rgba(0,0,0,.25)';
    c.beginPath();
    c.ellipse(0, 0, 11, 3.6, 0, 0, Math.PI * 2);
    c.fill();
  }
  const squash = Math.max(0, Math.min(1, p.squash ?? 0)) * 6;
  const w = !p.sit && p.walk && p.walk.amount > 0 ? p.walk : null;
  const across = w ? Math.min(1, Math.abs(w.side) * w.amount * 1.15) : 0, dir = w && w.side < 0 ? -1 : 1, swing = w ? Math.sin(w.at) * w.amount : 0;
  // Walking, the hips are lowest when the feet are furthest apart.
  const dip = w ? (1 - Math.cos(swing * 0.62)) * 8 * across - Math.abs(Math.cos(w.at)) * 0.7 * w.amount : 0;
  const bob = -Math.abs(step) * 0.8 + squash + dip + (p.sit ? 11 : 0);
  const shoes = l.shoes ?? '#2b2530', sole = '#f4f1ea';
  if (l.cape && !back) {
    const blow = (p.wind ?? 0) * 6, y = bob - 1.4;
    c.fillStyle = tone(l.cape, -0.12);
    c.beginPath(); c.moveTo(-7, y - 23); c.lineTo(7, y - 23); c.lineTo(9.5 + blow, y - 6); c.lineTo(-9.5 + blow, y - 6); c.fill();
  }
  // legs: loose trousers with a cuff, and big sneakers
  if (p.sit) for (const s of [-1, 1]) {
    const x = s * 3.4 + look * 3;
    block(x - 3, -2.4, 6, 4.6, l.pants, 1.2);
    if (l.shorts) box(x - 2.2, 1.6, 4.4, 2.4, l.skin, 0.5);
    box(x - 3.4 + look, 3, 6.8, 3.6, shoes, 1.4);
    box(x - 3.6 + look, 5.6, 7.2, 1.4, sole, 0.6);
  }
  else if (w) for (const s of [dir, -dir]) {
    // Each leg swings from the hip: back while it's on the ground, then lifted and brought forward. The far one is a little darker.
    const shade = s === dir ? -0.16 * across : 0;
    const lift = Math.max(0, Math.cos(w.at) * s) * w.amount * (3.6 - across * 1.4);
    const turn = -swing * s * 0.62 * w.side, foot = across * dir * 0.9;
    const hipY = -12.6 + dip + squash, len = Math.max(3, (-hipY - 3.2 - lift) / Math.cos(turn));
    c.save();
    c.translate(s * (3.5 - across * 2.9), hipY);
    c.rotate(turn);
    block(-3.2, -0.6, 6.4, len + 0.8, tone(l.shorts ? l.skin : l.pants, shade), 0.7);
    if (l.shorts) block(-3.2, -0.6, 6.4, 4.8, tone(l.pants, shade), 0.7);
    box(-3.5, l.shorts ? 3.6 : len - 1.8, 7, 1.6, tone(l.pants, -0.22 + shade), 0.6);
    c.translate(0, len);
    c.rotate(-turn * 0.65);
    box(-3.8 + foot, -0.8, 7.4, 3.2, tone(shoes, shade), 1.4);
    box(-4.1 + foot, 1.6, 8, 1.6, tone(sole, shade), 0.6);
    c.restore();
  }
  else for (const s of [-1, 1]) {
    const up = Math.max(0, step * s) * 2.6, x = s < 0 ? -6.7 : 0.3;
    const legH = Math.max(3, 10 - up - squash), cuff = l.shorts ? -8.6 + squash * 0.7 : -4.9;
    block(x, -3 - up - legH, 6.4, legH, l.shorts ? l.skin : l.pants, 0.7);
    if (l.shorts) block(x, -13 + squash, 6.4, Math.max(1.5, 5 - squash * 0.4), l.pants, 0.7);
    box(x - 0.3, cuff - up, 7, 1.6, tone(l.pants, -0.22), 0.6);
    box(x - 0.6, -3.9 - up, 7.4, 3.2, shoes, 1.4);
    box(x - 0.9, -1.4 - up, 8, 1.6, sole, 0.6);
  }
  c.translate(0, bob - 1.4);
  // arms, on their shoulders
  const arm = (s: number) => {
    c.save();
    // Walking, each arm swings against the leg on its side: across the screen, or up and down when they come toward you.
    const sway = w && arms < 0.3 ? swing * s : 0;
    c.translate(s * (9.2 - reach * (s === dir ? 3.4 : 5)), -22.4 - Math.max(0, sway) * (1 - across) * 1.6);
    c.rotate(-s * (0.1 + arms * 2.6) + (arms ? 0 : step * 0.35) + sway * 0.62 * (w?.side ?? 0));
    box(-2.1, 4, 4.2, 5, l.skin, 1);
    if (l.sleeves !== 'none') {
      const cuff = l.sleeves === 'long' ? 7.4 : 4.9;
      block(-2.7, 0, 5.4, cuff + 0.9, l.shirt, 1.5);
      box(-2.9, cuff, 5.8, 1.5, tone(l.shirt, -0.22), 0.6);
    } else block(-2.3, 0, 4.6, 7, l.skin, 1.5);
    block(-2.6, 7.6, 5.2, 4.6, l.skin, 1.4);
    c.restore();
  };
  // Walking across the screen they turn a little: the far arm goes behind the body and the near one in front of it.
  const reach = arms < 0.3 ? across : 0, turned = reach > 0.4;
  arm(dir);
  if (!turned) arm(-dir);
  // body
  if (style === 'long' && !back) box(-8.7, -34, 17.4, 15, tone(l.hair, -0.18), 2.2);
  c.save();
  c.scale(1 - reach * 0.16, 1);
  block(-7.3, -23.6, 14.6, 12.6, l.shirt, 1.5);
  if (l.trim) box(-7.3, -17.4, 14.6, 2.2, l.trim, 0);
  box(-7.4, -12.4, 14.8, 1.7, tone(l.shirt, -0.22), 0.6);
  if (!back) box(-3.6, -24.2, 7.2, 1.7, tone(l.shirt, -0.22), 0.7);
  c.restore();
  if (turned) arm(-dir);
  // head, with ears
  c.translate(0, -24); c.scale(0.91, 0.91); c.translate(0, 24);
  const hc = l.hair;
  for (const s of [-1, 1]) if (s * look < 0.5) box(s * 8.7 - 1.2, -33.2, 2.4, 3.8, tone(l.skin, s > 0 ? -0.18 : -0.06), 1);
  block(-8.6, -39.4, 17.2, 15.4, l.skin, 2.8);
  if (!back) {
    const { mood, iris } = faceOf({ skin: l.skin, hair: style, hairColor: hc, face: l.face });
    const e = look * 2.6, cool = mood === 'cool';
    for (const s of [-1, 1]) {
      const ex = e + s * 3.8, top = cool ? -32.6 : -33.8;
      if (p.ko) {
        c.strokeStyle = '#231a2b'; c.lineWidth = 1.2; c.lineCap = 'round';
        c.beginPath(); c.moveTo(ex - 1.6, -33); c.lineTo(ex + 1.6, -29.8); c.moveTo(ex + 1.6, -33); c.lineTo(ex - 1.6, -29.8); c.stroke();
        continue;
      }
      box(ex - 1.7, top, 3.4, -28.8 - top, '#231a2b', 1.3);
      box(ex - 1.1, -31.1, 2.2, 1.8, iris, 0.8);
      box(ex - 1.1, top + 0.5, 1.2, 1.3, '#ffffff', 0.5);
      c.save();
      c.translate(ex, (cool ? -33.4 : -35) - (mood === 'grin' && s > 0 ? 0.6 : 0));
      c.rotate(s * (cool ? -0.24 : 0));
      box(-2.1, -0.6, 4.2, 1.2, browOf({ skin: l.skin, hairColor: hc }), 0.4);
      c.restore();
    }
    box(e - 0.9, -29.3, 1.8, 1.1, tone(l.skin, -0.2), 0.5);
    c.lineWidth = 0.9;
    c.lineCap = 'round';
    c.strokeStyle = c.fillStyle = '#5b2430';
    c.beginPath();
    if (mood === 'happy' || mood === 'grin') {
      const w = mood === 'grin' ? 3 : 2.3;
      c.moveTo(e - w, -27.7);
      c.lineTo(e + w, -27.7);
      c.quadraticCurveTo(e + w, -25, e, -25);
      c.quadraticCurveTo(e - w, -25, e - w, -27.7);
      c.fill();
      box(e - w + 0.5, -27.4, w * 2 - 1, mood === 'grin' ? 1.2 : 0.8, '#fffaf0', 0.3);
    } else if (cool) {
      c.moveTo(e - 1.4, -26.4); c.lineTo(e + 1.2, -26.5); c.lineTo(e + 2.6, -27.6);
      c.stroke();
    } else {
      c.moveTo(e - 1.8, -27.2); c.quadraticCurveTo(e, -25.6, e + 1.8, -27.2);
      c.stroke();
    }
    if (l.glasses === 'sun') { for (const s of [-1, 1]) box(e + s * 3.8 - 3.2, -34, 6.4, 4.6, '#1b1a22', 1.5); box(e - 1.5, -33.6, 3, 1.4, '#1b1a22', 0); }
    else if (l.glasses) {
      c.strokeStyle = '#16141a';
      for (const s of [-1, 1]) { c.beginPath(); c.roundRect(e + s * 3.8 - 2.9, -34.2, 5.8, 5.9, 2); c.stroke(); }
      c.beginPath(); c.moveTo(e - 0.9, -31.6); c.lineTo(e + 0.9, -31.6); c.stroke();
    }
  }
  // hair: thick overlapping blocks
  if (style !== 'none' && style !== 'bald') {
    const hi = tone(hc, 0.14), lo = tone(hc, -0.15);
    if (back) box(-9.3, -40.8, 18.6, style === 'long' ? 21 : 12.5, hc, 2.6);
    else {
      box(-9.3, -40.8, 18.6, 5.4, hc, 2.2);
      box(-9.3, -38.6, 2.2, 5.6, hc, 0.8);
      box(7.1, -38.6, 2.2, 5.6, lo, 0.8);
      if (style === 'long') { box(-9.7, -38, 2.8, 17, hc, 1.2); box(6.9, -38, 2.8, 17, lo, 1.2); }
      if (style !== 'curly') { // a fringe swept to one side
        const lock = (x: number, w: number, turn: number, col: string) => { c.save(); c.translate(x, -37.2); c.rotate(turn); box(-w / 2, -2.2, w, 4.2, col, 1.4); c.restore(); };
        lock(5.8, 6, 0.28, hc);
        lock(-4.2, 8.6, -0.1, hc);
        lock(1.6, 7, 0.08, hi);
      }
    }
    if (style === 'short') box(-5.6, -42.6, 11.6, 3.4, back ? hi : hc, 1.4);
    if (style === 'bun') { box(-3.8, -45.8, 7.6, 6.2, hc, 2); box(-2.6, -45.4, 3.6, 1, hi, 0.5); }
    if (style === 'curly') for (let k = 0; k < 2; k++) for (let i = 0; i < 5; i++) box(-10.2 + i * 4 + k * 0.4, (k ? -39.6 : -43.4) + (i % 2) * 1.2, 5, 4.8, (i + k) % 2 ? hi : hc, 1.8);
    if (style === 'spiky') {
      for (const [x, tx, ty, col] of [[-5.6, -8.6, -45, hc], [5.6, 8.6, -45, lo], [0, 0, -46.4, hi]] as const) {
        c.fillStyle = col;
        c.beginPath(); c.moveTo(x - 3.8, -39.4); c.lineTo(tx - 0.7, ty); c.lineTo(tx + 0.7, ty); c.lineTo(x + 3.8, -39.4); c.fill();
      }
    }
  } else if (style === 'bald' && !back) {
    box(-5.6, -26.6, 11.2, 4, hc, 1.4); // a beard instead
  }
  // hats
  if (l.hat) {
    const k = l.hatKind ?? 'cap';
    if (k === 'cap') {
      block(-9.6, -43.4, 19.2, 7, l.hat, 2.6);
      if (!back) box(-7 + look * 5, -37.6, 14, 2, tone(l.hat, -0.25), 0.8);
    } else if (k === 'helmet') {
      block(-9.8, -43.4, 19.6, 8.2, l.hat, 3);
      box(-10.6, -36.6, 21.2, 1.8, tone(l.hat, -0.2), 0.6);
    } else if (k === 'hood') {
      if (back) block(-9.9, -42, 19.8, 19, l.hat, 3);
      else { block(-9.9, -42, 19.8, 6.2, l.hat, 2.8); box(-9.9, -38, 2.6, 14.5, l.hat, 1); box(7.3, -38, 2.6, 14.5, tone(l.hat, -0.2), 0.8); }
    } else if (k === 'beanie') {
      block(-9, -43.6, 18, 7, l.hat, 3);
      box(-9.8, -38.4, 19.6, 3, tone(l.hat, -0.2), 1.3);
      box(-2, -46, 4, 3.6, '#f4f0e6', 1.6);
    } else if (k === 'brim') {
      block(-7.2, -45.4, 14.4, 7.6, l.hat, 2.4);
      box(-12.4, -39.2, 24.8, 2.2, tone(l.hat, -0.2), 1);
    } else if (k === 'crown') {
      c.fillStyle = '#ffd23f';
      c.beginPath(); c.moveTo(-8.6, -38.6); c.lineTo(-8.6, -45); c.lineTo(-4.6, -42); c.lineTo(0, -46.4); c.lineTo(4.6, -42); c.lineTo(8.6, -45); c.lineTo(8.6, -38.6); c.fill();
      box(-1.2, -41.4, 2.4, 2.4, '#e0443c', 0.6);
    } else if (k === 'party') {
      c.fillStyle = l.hat;
      c.beginPath(); c.moveTo(-5.4, -39.4); c.lineTo(0, -49.6); c.lineTo(5.4, -39.4); c.fill();
      box(-1.8, -51, 3.6, 3.4, '#ffd23f', 1.4);
    } else {
      block(-6.6, -49, 13.2, 10, l.hat, 1);
      box(-11, -40.4, 22, 2, tone(l.hat, -0.25), 0.8);
    }
  }
  c.restore();
}
