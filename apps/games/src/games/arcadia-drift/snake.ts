// Pixel Serpents: everyone is a long neon serpent. Eat pixels to grow, and wrap your tail around the glitch
// worms: a worm that bumps into any player's body bursts into pixels. Bump your own head into a worm and you
// just lose half your length (nobody is ever out). Clear the waves, then trap the Mega Worm. No clock.
// No DOM here.
import type { Player, State } from './sim';

export const AW = 2000;
export const AH = 1250;
export const SPACING = 11;
const START_LEN = 14;
const MAX_LEN = 90;
const HIT = 13;

export interface Snake { id: number; x: number; y: number; ang: number; segs: number[]; len: number; ghost: number; boost: boolean; /** Seconds of star power: smash worms with your head. */ star: number }
export interface Worm { id: number; x: number; y: number; ang: number; segs: number[]; len: number; boss: boolean; hp: number; t: number; hit: number; want: number; smart: number; /** Hunters (from level 2) chase the closest serpent and zoom. */ hunter: boolean }
export interface Food { id: number; x: number; y: number; c: number; gold: boolean; pow?: 1 | 2 | 3 }

export interface SnakeState {
  snakes: Map<number, Snake>;
  worms: Worm[];
  food: Food[];
  wave: number;
  /** Seconds until the next wave rolls in (only between waves). */
  next: number;
  done: boolean;
  lv: number;
  /** Seconds the worms stay frozen, and until the next power pixel shows up. */
  freeze: number;
  powT: number;
}

const WAVES = [
  { n: 3, len: 9 },
  { n: 5, len: 11 },
  { n: 7, len: 13 },
  { n: 3, len: 12, boss: true },
];
export const WAVE_COUNT = WAVES.length;

export function newSnake(s: State): SnakeState {
  const st: SnakeState = { snakes: new Map(), worms: [], food: [], wave: 0, next: 2.5, done: false, lv: s.prog.lv.snake + 1, freeze: 0, powT: 8 };
  s.players.forEach((p, i) => snakeJoin(st, p, i));
  for (let i = 0; i < 70; i++) addFood(s, st);
  return st;
}

export function snakeJoin(st: SnakeState, p: Player, i = st.snakes.size) {
  const a = (i / 8) * Math.PI * 2;
  const x = AW / 2 + Math.cos(a) * 120, y = AH / 2 + Math.sin(a) * 120;
  const ang = a + Math.PI / 2;
  const segs: number[] = [];
  for (let k = 0; k < START_LEN; k++) segs.push(x - Math.cos(ang) * k * SPACING, y - Math.sin(ang) * k * SPACING);
  st.snakes.set(p.id, { id: p.id, x, y, ang, segs, len: START_LEN, ghost: 1.5, boost: false, star: 0 });
}

function addFood(s: State, st: SnakeState, x = 60 + Math.random() * (AW - 120), y = 60 + Math.random() * (AH - 120), gold = Math.random() < 0.05) {
  st.food.push({ id: s.nid++, x, y, c: Math.floor(Math.random() * 6), gold });
}

/** Moves a head and pulls the body along behind it. */
function slide(o: { x: number; y: number; ang: number; segs: number[]; len: number }, sp: number, dt: number) {
  o.x += Math.cos(o.ang) * sp * dt;
  o.y += Math.sin(o.ang) * sp * dt;
  // bounce off the arena walls
  if (o.x < 16 || o.x > AW - 16) { o.ang = Math.PI - o.ang; o.x = Math.max(16, Math.min(AW - 16, o.x)); }
  if (o.y < 16 || o.y > AH - 16) { o.ang = -o.ang; o.y = Math.max(16, Math.min(AH - 16, o.y)); }
  const g = o.segs;
  g[0] = o.x; g[1] = o.y;
  for (let i = 2; i < g.length; i += 2) {
    const dx = g[i] - g[i - 2], dy = g[i + 1] - g[i - 1], d = Math.hypot(dx, dy);
    if (d > SPACING) { g[i] = g[i - 2] + (dx / d) * SPACING; g[i + 1] = g[i - 1] + (dy / d) * SPACING; }
  }
  while (g.length / 2 < o.len) g.push(g[g.length - 2], g[g.length - 1]);
  if (g.length / 2 > o.len) g.length = Math.max(4, o.len * 2);
}

const turnTo = (ang: number, want: number, max: number) => {
  let d = want - ang;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return ang + Math.max(-max, Math.min(max, d));
};

/** Is (x, y) on any player's body? Skips the first few pieces behind the head. */
function onPlayerBody(st: SnakeState, x: number, y: number, r: number): Snake | null {
  for (const sn of st.snakes.values()) {
    const g = sn.segs;
    for (let i = 4; i < g.length; i += 2) if ((g[i] - x) ** 2 + (g[i + 1] - y) ** 2 < r * r) return sn;
  }
  return null;
}

export function stepSnake(s: State, st: SnakeState, dt: number) {
  const n = Math.max(1, s.players.filter((p) => !p.bot).length);
  // players
  for (const p of s.players) {
    let sn = st.snakes.get(p.id);
    if (!sn) { snakeJoin(st, p); sn = st.snakes.get(p.id)!; }
    const inp = p.input;
    if (sn.ghost > 0) sn.ghost -= dt;
    if (sn.star > 0) sn.star -= dt;
    const l = Math.hypot(inp.mx, inp.my);
    if (l > 0.3) sn.ang = turnTo(sn.ang, Math.atan2(inp.my, inp.mx), 5.2 * dt);
    sn.boost = !!inp.atk;
    slide(sn, (sn.boost || sn.star > 0 ? 330 : 200) * (1 + 0.05 * s.prog.up.speed), dt);
    p.x = sn.x; p.y = sn.y; p.face = sn.ang;
    if (inp.use !== p.seenUse) {
      p.seenUse = inp.use;
      if (st.done && !s.warp) { s.warp = { to: 'hub', t: 1.5, by: p.id }; s.events.push({ k: 'toast', text: 'Heading home to the arcade…' }); }
    }
    // eat
    for (let i = st.food.length - 1; i >= 0; i--) {
      const f = st.food[i];
      if ((f.x - sn.x) ** 2 + (f.y - sn.y) ** 2 > 20 * 20) continue;
      st.food.splice(i, 1);
      if (f.pow) {
        const what = ['', '⭐ Star power! Smash the worms with your head!', '❄️ Every worm is frozen!', '🎀 Super long tail!'][f.pow];
        if (f.pow === 1) sn.star = 6; else if (f.pow === 2) st.freeze = 6; else sn.len = Math.min(MAX_LEN, sn.len + 25);
        s.events.push({ k: 'toast', text: `${p.name}: ${what}` });
        s.events.push({ k: 'sfx', s: 'key' });
        s.events.push({ k: 'boom', x: sn.x, y: sn.y, r: 60, c: 0 });
        continue;
      }
      sn.len = Math.min(MAX_LEN, sn.len + (f.gold ? 3 : 1));
      if (f.gold) { s.prog.tickets += 3; s.events.push({ k: 'pick', p: p.id, what: 'ticket' }); }
      else s.events.push({ k: 'pick', p: p.id, what: 'cube' });
    }
    // bonk into a worm's body: lose half, never out
    if (sn.ghost <= 0) {
      for (const w of st.worms) {
        const g = w.segs;
        let hit = false;
        for (let i = 2; i < g.length && !hit; i += 2) if ((g[i] - sn.x) ** 2 + (g[i + 1] - sn.y) ** 2 < HIT * HIT) hit = true;
        if (!hit) continue;
        if (sn.star > 0) { if (w.hit <= 0) bump(s, st, w, p); break; }
        const drop = Math.floor(sn.len / 2);
        for (let i = sn.segs.length - 2, k = 0; i > 0 && k < drop; i -= 4, k += 2) addFood(s, st, sn.segs[i], sn.segs[i + 1], false);
        sn.len = Math.max(START_LEN - 4, sn.len - drop);
        sn.ghost = 2;
        sn.ang += Math.PI;
        s.events.push({ k: 'hurt', p: p.id });
        s.events.push({ k: 'boom', x: sn.x, y: sn.y, r: 34, c: 4 });
        break;
      }
    }
  }
  // waves (a short breather between them, never a time limit)
  if (!st.done && !st.worms.length) {
    st.next -= dt;
    if (st.next <= 0 && st.wave < WAVES.length) {
      const wv = WAVES[st.wave++];
      for (let i = 0; i < wv.n + Math.floor((n - 1) / 2) + Math.min(6, st.lv - 1); i++) spawnWorm(s, st, wv.len + Math.floor(Math.random() * 4) + st.lv, false, st.lv > 1 && Math.random() < Math.min(0.6, 0.15 + st.lv * 0.1));
      if (wv.boss) spawnWorm(s, st, 46, true);
      s.events.push({ k: 'wave', n: st.wave });
      if (wv.boss) s.events.push({ k: 'say', who: 'Tokens', text: 'The Mega Worm! It\'s too big to trap once. Get its head to bump your tails again and again!' });
    }
  }
  // a power pixel now and then
  st.powT -= dt;
  if (st.powT <= 0 && !st.done) {
    st.powT = 11 + Math.random() * 6;
    if (st.food.filter((f) => f.pow).length < 2) { addFood(s, st); const f = st.food[st.food.length - 1]; f.gold = false; f.pow = (1 + Math.floor(Math.random() * 3)) as 1 | 2 | 3; }
  }
  if (st.freeze > 0) st.freeze -= dt;
  // worms
  for (const w of [...st.worms]) {
    if (st.freeze > 0) { if (w.hit > 0) w.hit -= dt; continue; }
    w.t += dt;
    if (w.hit > 0) w.hit -= dt;
    // aim: food nearby, or a wander point
    if (Math.floor(w.t * 2) !== Math.floor((w.t - dt) * 2)) {
      let best: Food | null = null, bd = 360 * 360;
      for (const f of st.food) { const d = (f.x - w.x) ** 2 + (f.y - w.y) ** 2; if (d < bd) { bd = d; best = f; } }
      w.want = best ? Math.atan2(best.y - w.y, best.x - w.x) : w.want + (Math.random() - 0.5) * 1.6;
    }
    let want = w.want;
    if (w.hunter) {
      let near: Snake | null = null, nd = 1e9;
      for (const sn of st.snakes.values()) { const d = Math.hypot(sn.x - w.x, sn.y - w.y); if (d < nd) { nd = d; near = sn; } }
      // it cuts in front of you, which is also how you catch it
      if (near) want = Math.atan2(near.y + Math.sin(near.ang) * 90 - w.y, near.x + Math.cos(near.ang) * 90 - w.x);
    }
    // steer away from walls and (mostly) from players' bodies; a worm that's wrapped up has nowhere to go
    const look = (a: number, d: number) => {
      const x = w.x + Math.cos(a) * d, y = w.y + Math.sin(a) * d;
      return (x < 50 || x > AW - 50 || y < 50 || y > AH - 50 ? 2 : 0) + (onPlayerBody(st, x, y, 26) ? 3 : 0);
    };
    if (look(w.ang, 56) > 0 && Math.random() < w.smart) {
      let ba = w.ang, bs = 99;
      for (const da of [0.7, -0.7, 1.4, -1.4, 2.2, -2.2]) { const sc = look(w.ang + da, 56) + look(w.ang + da, 30); if (sc < bs) { bs = sc; ba = w.ang + da; } }
      want = ba;
    }
    w.ang = turnTo(w.ang, want, (w.boss ? 2.4 : 3.2) * dt);
    slide(w, (w.boss ? 175 : w.hunter ? 215 : 150) * Math.min(1.35, 1 + 0.05 * (st.lv - 1)), dt);
    // eat too
    for (let i = st.food.length - 1; i >= 0; i--) {
      const f = st.food[i];
      if ((f.x - w.x) ** 2 + (f.y - w.y) ** 2 < 18 * 18) { st.food.splice(i, 1); if (!w.boss) w.len = Math.min(30, w.len + 1); }
    }
    // its head into a player's body: pop!
    const who = w.hit <= 0 ? onPlayerBody(st, w.x, w.y, HIT) : null;
    if (who) bump(s, st, w, s.players.find((x) => x.id === who.id));
  }
  // keep the arena full of pixels
  const want = 60 + 8 * n;
  if (st.food.length < want && Math.random() < 0.5) addFood(s, st);
  if (st.food.length > 400) st.food.splice(0, st.food.length - 400);
}

/** A worm ran into a tail (or got smashed by star power). */
function bump(s: State, st: SnakeState, w: Worm, p: Player | undefined) {
  if (!w.boss) { burst(s, st, w, p); return; }
  w.hp--;
  w.hit = 1.2;
  w.ang += Math.PI;
  const cut = Math.min(w.len - 8, 9);
  w.len -= cut;
  for (let i = w.segs.length - 2, k = 0; k < cut; i -= 2, k++) if (i > 0) addFood(s, st, w.segs[i], w.segs[i + 1], k % 3 === 0);
  s.events.push({ k: 'hit', x: w.x, y: w.y - 20, d: 1 });
  s.events.push({ k: 'boom', x: w.x, y: w.y, r: 60, c: 1 });
  if (w.hp <= 0) burst(s, st, w, p);
  else s.events.push({ k: 'say', who: 'Mega Worm', text: ['Why won\'t… anyone… play WITH me?', 'I just… wanted… to be long… like you…', 'Stop… wrapping… me… up…!'][(w.hp + 2) % 3] });
}

function spawnWorm(s: State, st: SnakeState, len: number, boss: boolean, hunter = false) {
  // from an edge, away from everyone
  let x = 0, y = 0;
  for (let k = 0; k < 12; k++) {
    const e = Math.floor(Math.random() * 4);
    x = e === 0 ? 70 : e === 1 ? AW - 70 : 100 + Math.random() * (AW - 200);
    y = e === 2 ? 70 : e === 3 ? AH - 70 : 100 + Math.random() * (AH - 200);
    if ([...st.snakes.values()].every((sn) => Math.hypot(sn.x - x, sn.y - y) > 400)) break;
  }
  const ang = Math.atan2(AH / 2 - y, AW / 2 - x);
  const segs: number[] = [];
  for (let k = 0; k < len; k++) segs.push(x, y);
  const players = Math.max(1, s.players.filter((p) => !p.bot).length);
  st.worms.push({ id: s.nid++, x, y, ang, segs, len, boss, hp: boss ? 3 + Math.ceil(players / 2) + Math.min(5, st.lv - 1) : 1, t: Math.random(), hit: 0.5, want: ang, smart: boss ? 0.9 : hunter ? 0.35 : 0.75 + Math.random() * 0.15, hunter });
}

function burst(s: State, st: SnakeState, w: Worm, p: Player | undefined) {
  st.worms = st.worms.filter((x) => x !== w);
  for (let i = 0; i < w.segs.length; i += 4) addFood(s, st, w.segs[i], w.segs[i + 1], i % 16 === 0);
  s.events.push({ k: 'die', x: w.x, y: w.y, e: w.boss ? 'golem' : 'glitchling' });
  if (w.boss) s.events.push({ k: 'boom', x: w.x, y: w.y, r: 160, c: 1 });
  const tk = w.boss ? 50 + 15 * (st.lv - 1) : w.hunter ? 6 : 3;
  s.prog.tickets += tk;
  if (p) s.events.push({ k: 'toast', text: w.boss ? `${p.name} trapped the Mega Worm!` : `${p.name} trapped a worm! +${tk} 🎟` });
  if (!st.worms.length) {
    if (st.wave >= WAVES.length) {
      st.done = true;
      s.prog.lv.snake = Math.max(s.prog.lv.snake, st.lv);
      s.events.push({ k: 'win' });
      if (s.prog.shards === 2) { s.prog.shards = 3; s.events.push({ k: 'scene', id: 'snake_win' }); }
      else s.events.push({ k: 'say', who: 'Tokens', text: `Level ${st.lv} clear! All the worms are pixels again. Level ${st.lv + 1} has more of them. Press Use whenever you want to go home.` });
    } else {
      st.next = 3;
      s.events.push({ k: 'toast', text: `Wave ${st.wave} cleared! Eat up, the next one is coming.` });
    }
  }
}

// ---------- what friends get ----------

const half = (g: number[]) => { const o: number[] = []; for (let i = 0; i < g.length; i += 4) o.push(Math.round(g[i]), Math.round(g[i + 1])); return o; };

export interface SnakeView {
  sn: [id: number, ghost: number, boost: number, len: number, segs: number[]][];
  wm: [id: number, boss: number, hit: number, hp: number, segs: number[]][];
  fd: [id: number, x: number, y: number, c: number][];
  wave: number;
  left: number;
  done: boolean;
  lv: number;
  fz: number;
}

export function snakeView(st: SnakeState): SnakeView {
  return {
    sn: [...st.snakes.values()].map((sn) => [sn.id, sn.ghost > 0 ? 1 : 0, sn.star > 0 ? 2 : sn.boost ? 1 : 0, sn.len, half(sn.segs)]),
    wm: st.worms.map((w) => [w.id, w.boss ? 1 : w.hunter ? 2 : 0, w.hit > 0 ? 1 : 0, w.hp, half(w.segs)]),
    fd: st.food.map((f) => [f.id, Math.round(f.x), Math.round(f.y), f.pow ? 9 + f.pow : f.gold ? 9 : f.c]),
    wave: st.wave,
    left: st.worms.length,
    done: st.done,
    lv: st.lv,
    fz: st.freeze > 0 ? 1 : 0,
  };
}
