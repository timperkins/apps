// Snowball Town: what's in the town, how big each thing is and where it stands. No DOM and no three.js, so
// scripts/snowball-check.ts can play whole rounds in Node.

/** One round, in seconds: roll through the town, fight as snowmen, see who won. Then the next town. */
export const ROLL = 150, INTRO = 6, FIGHT = 61, OVER = 13, CYCLE = ROLL + FIGHT + OVER;
/** A snowball starts this big (radius). 1 is about as wide as a car is tall. */
export const START_R = 0.5;
export const HALF = 91, BLOCK = 36, ARENA = 31;
/** With fewer people than this, computer snowballs fill in. */
export const FILL = 5;

export interface Kind {
  id: string;
  name: string;
  icon: string;
  /** How big your snowball must be (radius) to pick it up. */
  need: number;
  /** How close you can get before you bump into it. */
  c: number;
  /** How much snowball it's worth. */
  vol: number;
}
const K = (id: string, name: string, icon: string, need: number, c: number, vol: number): Kind => ({ id, name, icon, need, c, vol });
export const PEOPLE = 6;
export const KINDS: Kind[] = [
  K('carrot', 'Carrot', '🥕', 0.2, 0.25, 0.022),
  K('mitten', 'Mitten', '🧤', 0.2, 0.25, 0.022),
  K('present', 'Present', '🎁', 0.45, 0.3, 0.05),
  K('cone', 'Traffic cone', '🚧', 0.5, 0.3, 0.06),
  K('hydrant', 'Fire hydrant', '🧯', 0.65, 0.3, 0.12),
  K('mailbox', 'Mailbox', '📬', 0.72, 0.3, 0.16),
  K('bin', 'Trash can', '🗑️', 0.8, 0.4, 0.22),
  K('sled', 'Sled', '🛷', 0.85, 0.55, 0.24),
  K('bush', 'Bush', '🌿', 0.95, 0.6, 0.34),
  K('fence', 'Fence', '🪵', 1, 0.7, 0.26),
  K('bike', 'Bike', '🚲', 1.05, 0.7, 0.36),
  ...Array.from({ length: PEOPLE }, (_, i) => K(`person${i}`, 'Townsperson', '🧍', 1.15, 0.4, 0.42)),
  K('bench', 'Bench', '🪑', 1.25, 0.8, 0.5),
  K('snowkid', 'Little snowman', '⛄', 1.3, 0.6, 0.62),
  K('lamp', 'Street lamp', '💡', 1.5, 0.35, 0.66),
  K('pine', 'Pine tree', '🌲', 1.75, 0.9, 1.1),
  K('stall', 'Cocoa stand', '☕', 2.15, 1.5, 2.4),
  K('car', 'Car', '🚗', 2.35, 1.6, 2.9),
  K('bigpine', 'Tall pine', '🎄', 2.7, 1.3, 3.2),
  K('van', 'Van', '🚚', 2.75, 1.9, 5),
  K('shed', 'Shed', '🛖', 2.9, 2, 7),
  K('bus', 'School bus', '🚌', 3.2, 2.9, 8),
  K('house', 'House', '🏠', 3.6, 3.7, 11),
  K('house2', 'Tall house', '🏡', 3.9, 3.7, 14),
  K('shop', 'Shop', '🏪', 4.2, 4.1, 17),
  K('towntree', 'Town tree', '🎄', 4.8, 2.6, 24),
  K('school', 'School', '🏫', 5.6, 6.2, 42),
  K('clock', 'Clock tower', '🕰️', 6.2, 3.6, 50),
];
export const KIND: Record<string, number> = Object.fromEntries(KINDS.map((k, i) => [k.id, i]));

/** Something in the town. `path` things move: where they are depends only on the clock, so it's the same for everyone. */
export interface Item {
  i: number; k: number; x: number; z: number; rot: number;
  path?: { kind: 'loop'; x: number; z: number; w: number; h: number; at: number; v: number } | { kind: 'walk'; x: number; z: number; dx: number; dz: number; at: number; v: number };
  /** '' in the town, a snowball's id when it's stuck to it, '#' when it's gone. */
  o: string;
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const mixSeed = (base: number, n: number) => (Math.imul(base ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(n + 1, 0xc2b2ae35)) >>> 0;

export const THEMES = [
  { name: 'Morning Town', icon: '☀️' },
  { name: 'Sunset Town', icon: '🌇' },
  { name: 'Moonlight Town', icon: '🌙' },
] as const;

/** Eight places to start, on the ring road around the square. */
export const START = Array.from({ length: 8 }, (_, i) => {
  const p = [[-54, -54], [54, 54], [54, -54], [-54, 54], [0, -54], [0, 54], [-54, 0], [54, 0]][i];
  // the roads run at 18, 54 and 90, so every start is in the middle of one
  return { x: p[0], z: p[1] };
});

type BlockKind = 'square' | 'homes' | 'park' | 'shops' | 'school' | 'parking' | 'market' | 'woods';

export function makeTown(seed: number): Item[] {
  const rnd = rng(seed), items: Item[] = [];
  const put = (id: string, x: number, z: number, rot = 0, path?: Item['path']) => { items.push({ i: items.length, k: KIND[id], x, z, rot, path, o: '' }); };
  const pick = <T>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
  const person = (x: number, z: number, walk = 0) => {
    const a = rnd() * 6.283;
    put(`person${Math.floor(rnd() * PEOPLE)}`, x, z, a, walk ? { kind: 'walk', x, z, dx: Math.sin(a) * walk, dz: Math.cos(a) * walk, at: rnd() * 40, v: 1.1 + rnd() * 0.7 } : undefined);
  };
  /** A line of little things to roll along, like coins. */
  const trail = (x: number, z: number, a: number, n: number, id: string, gap = 1.5) => { for (let i = 0; i < n; i++) put(id, x + Math.cos(a) * i * gap, z + Math.sin(a) * i * gap, rnd() * 6.283); };

  // which block goes where: the square is always in the middle, one school, the rest shuffled
  const deck: BlockKind[] = ['school', 'parking', 'parking', 'market', 'market', 'park', 'park', 'park', 'woods', 'woods', 'shops', 'shops', 'shops', 'shops', ...Array.from({ length: 10 }, () => 'homes' as const)];
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }

  for (let gz = -2; gz <= 2; gz++) for (let gx = -2; gx <= 2; gx++) {
    const X = gx * BLOCK, Z = gz * BLOCK, kind: BlockKind = gx === 0 && gz === 0 ? 'square' : deck.pop()!;
    // around every block: lamps on the corners, mailboxes, hydrants and people on the sidewalk
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put('lamp', X + sx * 13.2, Z + sz * 13.2, Math.atan2(sx, sz));
    put('hydrant', X + (rnd() < 0.5 ? -13 : 13), Z - 4 + rnd() * 8);
    put('mailbox', X - 6 + rnd() * 12, Z + 13, 0);
    put('bin', X + 13, Z - 9 + rnd() * 4); put('bin', X - 13, Z + 5 + rnd() * 4);
    person(X - 8 + rnd() * 16, Z + (rnd() < 0.5 ? -13 : 13)); 

    if (kind === 'square') {
      put('towntree', X, Z); put('clock', X + 7.5, Z - 8.5);
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.5; put('bench', X + Math.sin(a) * 6.5, Z + Math.cos(a) * 6.5, a); }
      for (let i = 0; i < 10; i++) { const a = i * 0.628; put('present', X + Math.sin(a) * 3.6, Z + Math.cos(a) * 3.6, rnd() * 6); }
      for (let i = 0; i < 5; i++) person(X - 9 + rnd() * 18, Z + 3 + rnd() * 7, 3);
      put('stall', X - 8.5, Z - 8.5, 0.78); put('stall', X - 8.5, Z + 8.5, 2.36); put('snowkid', X + 9, Z + 8);
    }
    if (kind === 'homes') {
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        if (rnd() < 0.1) { put('bigpine', X + sx * 6.5, Z + sz * 6.5); trail(X + sx * 6.5 - 3, Z + sz * 9.5, 0, 4, 'present'); continue; }
        const hx = X + sx * 6.6, hz = Z + sz * 6.2, face = sz > 0 ? 0 : Math.PI;
        put(rnd() < 0.62 ? 'house' : 'house2', hx, hz, face);
        put('mailbox', hx + sx * 4.4, Z + sz * 11.6, face);
        for (let f = 0; f < 3; f++) put('fence', hx - 3 + f * 1.9, Z + sz * 11.8, face);
        put(pick(['snowkid', 'sled', 'bush', 'bike', 'bush']), hx + sx * 5, hz + (rnd() - 0.5) * 5, rnd() * 6);
        if (rnd() < 0.5) put('bush', hx - sx * 4.6, hz + sz * 3);
      }
      put('pine', X, Z - 8 + rnd() * 3); put('pine', X, Z + 5 + rnd() * 3); if (rnd() < 0.5) put('shed', X, Z);
      trail(X - 1, Z - 3, Math.PI / 2, 4, 'carrot');
    }
    if (kind === 'park' || kind === 'woods') {
      const n = kind === 'woods' ? 15 : 6;
      for (let i = 0; i < n; i++) put(rnd() < (kind === 'woods' ? 0.4 : 0.25) ? 'bigpine' : 'pine', X - 10.5 + (i % 4) * 7 + rnd() * 2, Z - 10.5 + (Math.floor(i / 4) * 5.4 + rnd() * 2) % 21, rnd() * 6);
      for (let i = 0; i < 3; i++) put('bush', X - 10 + rnd() * 20, Z - 10 + rnd() * 20);
      if (kind === 'park') {
        for (let i = 0; i < 4; i++) put('bench', X - 9 + i * 6, Z + 2, 0);
        for (let i = 0; i < 3; i++) { put('snowkid', X - 8 + rnd() * 16, Z + 5 + rnd() * 5); put('sled', X - 9 + rnd() * 18, Z + 4 + rnd() * 7, rnd() * 6); person(X - 8 + rnd() * 16, Z + 6 + rnd() * 4, 3); }
      } else put('shed', X + 8, Z + 8.5, 0.4);
      trail(X - 6, Z - 1, 0.3, 8, 'carrot');
    }
    if (kind === 'shops') {
      put('shop', X - 7, Z - 6, 0); put('shop', X + 5.5, Z - 6, 0); put(rnd() < 0.5 ? 'shop' : 'house2', X - 6, Z + 7.5, Math.PI);
      put('stall', X + 6, Z + 7, 0.3); put('van', X + 11, Z + 1.2, 0);
      for (let i = 0; i < 4; i++) put(pick(['bin', 'bike', 'bench', 'cone']), X - 10 + i * 5.5, Z + 0.6, rnd() * 0.4);
      person(X - 4, Z + 1.8, 4); person(X + 4, Z + 2, 4);
      trail(X - 9, Z + 2.4, 0, 7, 'present', 1.7);
    }
    if (kind === 'school') {
      put('school', X, Z - 5, 0); put('bus', X - 4, Z + 7.6, Math.PI / 2); put('bus', X + 6.5, Z + 7.6, Math.PI / 2);
      for (let i = 0; i < 6; i++) put('bike', X - 9 + i * 1.7, Z + 3.6, 0.2);
      for (let i = 0; i < 5; i++) person(X - 8 + rnd() * 16, Z + 10.5 + rnd(), 2);
      put('bigpine', X - 11, Z - 10); put('bigpine', X + 11, Z - 10);
    }
    if (kind === 'parking') {
      for (let i = 0; i < 8; i++) if (rnd() < 0.85) put(rnd() < 0.75 ? 'car' : 'van', X - 9 + (i % 4) * 6, Z + (i < 4 ? -6.5 : 6.5), i < 4 ? 0 : Math.PI);
      for (let i = 0; i < 9; i++) put('cone', X - 10 + i * 2.5, Z + (rnd() - 0.5) * 2);
      put('shed', X - 10.5, Z); put('bush', X + 11, Z);
    }
    if (kind === 'market') {
      for (let i = 0; i < 6; i++) put('stall', X - 8 + (i % 3) * 8, Z + (i < 3 ? -6.5 : 6.5), i < 3 ? 0 : Math.PI);
      for (let i = 0; i < 3; i++) trail(X - 9, Z - 2.2 + i * 2.2, 0, 11, i === 1 ? 'present' : i ? 'carrot' : 'mitten', 1.8);
      for (let i = 0; i < 4; i++) person(X - 8 + rnd() * 16, Z - 3.6 + rnd() * 7, 3);
    }
  }
  // little things all over the roads, so a tiny snowball always finds some
  for (let i = 0; i < 74; i++) {
    const road = [-54, -18, 18, 54][Math.floor(rnd() * 4)], along = -84 + rnd() * 158, off = (rnd() - 0.5) * 4, up = rnd() < 0.5;
    trail(up ? road + off : along, up ? along : road + off, up ? Math.PI / 2 : 0, 5 + Math.floor(rnd() * 4), pick(['carrot', 'mitten', 'carrot', 'present', 'cone']));
  }
  // a starter pile next to every start
  for (const s of START) { trail(s.x + 1.8, s.z, 0, 6, 'carrot'); trail(s.x - 1.8, s.z, Math.PI, 6, 'mitten'); trail(s.x, s.z + 1.8, Math.PI / 2, 6, 'mitten'); trail(s.x, s.z - 1.8, -Math.PI / 2, 6, 'carrot'); }
  // parked cars, and cars that drive around the blocks
  for (let i = 0; i < 14; i++) { const road = pick([-54, -18, 18, 54]), along = pick([-72, -36, 0, 36, 72]) - 6 + rnd() * 12, up = rnd() < 0.5; put('car', up ? road + 3.3 : along, up ? along : road + 3.3, up ? 0 : Math.PI / 2); }
  for (let i = 0; i < 9; i++) {
    const a = i % 3, w = [36, 108, 180][a], h = [108, 36, 180][a], x = [36 * (i % 2 ? 1 : -1), 0, 0][a], z = [0, 36 * (i % 2 ? 1 : -1), 0][a];
    put(i % 4 === 3 ? 'van' : 'car', 0, 0, 0, { kind: 'loop', x, z, w: w - 3, h: h - 3, at: rnd() * 400, v: 6 + rnd() * 2.5 });
  }
  return items;
}

/** Where a thing is at time `t` (and which way it looks). */
export function place(it: Item, t: number, out: { x: number; z: number; rot: number }) {
  const p = it.path;
  if (!p) { out.x = it.x; out.z = it.z; out.rot = it.rot; return out; }
  if (p.kind === 'walk') {
    const len = Math.hypot(p.dx, p.dz), s = ((p.at + t * p.v) % (len * 2) + len * 2) % (len * 2), f = (s < len ? s : len * 2 - s) / len - 0.5;
    out.x = p.x + p.dx * f; out.z = p.z + p.dz * f; out.rot = Math.atan2(p.dx, p.dz) + (s < len ? 0 : Math.PI);
    return out;
  }
  const round = (p.w + p.h) * 2; let s = (((p.at + t * p.v) % round) + round) % round;
  const L = p.x - p.w / 2, T = p.z - p.h / 2;
  if (s < p.w) { out.x = L + s; out.z = T; out.rot = Math.PI / 2; }
  else if ((s -= p.w) < p.h) { out.x = L + p.w; out.z = T + s; out.rot = 0; }
  else if ((s -= p.h) < p.w) { out.x = L + p.w - s; out.z = T + p.h; out.rot = -Math.PI / 2; }
  else { s -= p.w; out.x = L; out.z = T + p.h - s; out.rot = Math.PI; }
  return out;
}

/** What a thing does to a snowman when it's thrown. */
export const hurt = (k: number) => (k < 0 ? 5 : 6 + Math.min(14, Math.cbrt(KINDS[k].vol) * 4.4));
/** How big a snowman gets from a snowball: a big one is bigger and tougher, but a small one still has a chance. */
export const manSize = (r: number) => 2 + Math.min(12, r) * 0.42;
export const manHp = (r: number) => Math.round(90 + Math.min(12, r) * 11);
/** Shown to players: how wide the snowball is. */
export const meters = (r: number) => `${(r * 2).toFixed(1)} m`;

export const BOTS = ['Waffles', 'Pickle', 'Nugget', 'Biscuit', 'Turnip', 'Noodle', 'Muffin', 'Pancake'];
