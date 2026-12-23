// Glitch Tower: a side-on jump-and-climb cabinet. Everyone climbs the same tower from a seed, no clock:
// jump (and jump again in the air), dash, stomp or bonk glitches, bounce on springs, and reach Milo's
// golden cabinet at the top. Falling only drops you to a lower ledge, and Use jumps you up to the team's
// highest flag. No DOM here.
import { HEROES, TILE } from './data';
import { rng } from './maps';
import type { Input, Player, State } from './sim';

export const TW = 30;
export const TH = 150;
export const TT = { air: 0, solid: 1, plat: 2, spike: 3, spring: 4, flag: 5 } as const;

export interface TowerMap {
  w: number;
  h: number;
  t: Uint8Array;
  /** Checkpoint flags, bottom first. y is the floor the flag stands on. */
  flags: { x: number; y: number }[];
  start: { x: number; y: number };
  goal: { x: number; y: number };
  tickets: { x: number; y: number }[];
  foes: { kind: 'walker' | 'bat'; x: number; y: number; x0: number; x1: number }[];
  /** 0 plain, 1 ice, 2 moon, 3 wind (see TOWER_TWISTS). */
  twist: number;
}

export function towerMap(seed: number): TowerMap {
  const r = rng(seed ^ 0x7a3);
  const w = TW, h = TH;
  const t = new Uint8Array(w * h);
  const set = (x: number, y: number, v: number) => { if (x >= 0 && y >= 0 && x < w && y < h) t[y * w + x] = v; };
  const get = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? t[y * w + x] : TT.solid);
  for (let y = 0; y < h; y++) { set(0, y, TT.solid); set(w - 1, y, TT.solid); }
  for (let x = 0; x < w; x++) { set(x, h - 1, TT.solid); set(x, h - 2, TT.solid); set(x, 0, TT.solid); }
  const flags: TowerMap['flags'] = [];
  const tickets: TowerMap['tickets'] = [];
  const foes: TowerMap['foes'] = [];
  const start = { x: (w / 2) * TILE, y: (h - 2) * TILE };
  flags.push({ x: start.x + 4 * TILE, y: start.y });
  // the main path: one ledge per layer, each one a short hop from the last, plus extras off to the sides
  let px0 = 2, px1 = w - 3, y = h - 2, sinceFlag = 0;
  const free = (x0: number, x1: number, yy: number) => { for (let x = x0 - 1; x <= x1 + 1; x++) for (let k = -2; k <= 2; k++) if (get(x, yy + k) !== TT.air && !(x === 0 || x === w - 1)) return false; return true; };
  while (y > 10) {
    const dy = 2 + (r() < 0.55 ? 1 : 0);
    y -= dy;
    sinceFlag += dy;
    if (sinceFlag >= 20 && y > 12) {
      // a wide resting ledge with a checkpoint flag
      sinceFlag = 0;
      const len = 10, x0 = Math.max(2, Math.min(w - 2 - len, Math.round((px0 + px1) / 2 - len / 2 + (r() - 0.5) * 6)));
      for (let x = x0; x < x0 + len; x++) set(x, y, TT.plat);
      set(x0 + len - 2, y - 1, TT.flag);
      flags.push({ x: (x0 + len - 1.5) * TILE, y: y * TILE });
      for (let i = 0; i < 3; i++) tickets.push({ x: (x0 + 2 + i * 2 + 0.5) * TILE, y: (y - 1.5) * TILE });
      px0 = x0; px1 = x0 + len - 1;
      continue;
    }
    const len = 3 + Math.floor(r() * 4);
    let x0 = Math.round((px0 + px1) / 2 + (r() - 0.5) * 16 - len / 2);
    x0 = Math.max(2, Math.min(w - 2 - len, x0));
    // no more than a 3 tile gap from the last ledge
    if (x0 > px1 + 4) x0 = px1 + 4;
    if (x0 + len - 1 < px0 - 4) x0 = px0 - 4 - len + 1;
    x0 = Math.max(2, Math.min(w - 2 - len, x0));
    const x1 = x0 + len - 1;
    for (let x = x0; x <= x1; x++) set(x, y, TT.plat);
    const roll = r();
    if (len >= 5 && roll < 0.22 && y < h - 8) set(x0 + 2 + Math.floor(r() * (len - 4)), y - 1, TT.spike);
    else if (len >= 4 && roll < 0.5 && y < h - 10) foes.push({ kind: 'walker', x: (x0 + len / 2) * TILE, y: y * TILE, x0: (x0 + 0.4) * TILE, x1: (x1 + 0.6) * TILE });
    if (r() < 0.5) tickets.push({ x: (x0 + Math.floor(len / 2) + 0.5) * TILE, y: (y - 1.6) * TILE });
    // an extra ledge on the other side, sometimes with a spring or a pile of tickets
    if (r() < 0.65) {
      const el = 2 + Math.floor(r() * 3);
      const side = (x0 + x1) / 2 > w / 2 ? -1 : 1;
      const ex0 = side < 0 ? 2 + Math.floor(r() * Math.max(1, x0 - el - 4)) : x1 + 3 + Math.floor(r() * Math.max(1, w - 3 - el - x1 - 3));
      const ey = y + (r() < 0.5 ? 0 : -1);
      if (ex0 >= 2 && ex0 + el <= w - 2 && free(ex0, ex0 + el - 1, ey)) {
        for (let x = ex0; x < ex0 + el; x++) set(x, ey, TT.plat);
        if (r() < 0.3 && ey > 20) set(ex0 + Math.floor(el / 2), ey - 1, TT.spring);
        else for (let x = ex0; x < ex0 + el; x++) tickets.push({ x: (x + 0.5) * TILE, y: (ey - 1.5) * TILE });
      }
    }
    if (r() < 0.16 && y < h - 14) {
      const bx = (3 + r() * (w - 6)) * TILE;
      foes.push({ kind: 'bat', x: bx, y: (y - 1.5) * TILE, x0: Math.max(2 * TILE, bx - 5 * TILE), x1: Math.min((w - 2) * TILE, bx + 5 * TILE) });
    }
    px0 = x0; px1 = x1;
  }
  // the top: a wide floor with Milo's golden cabinet
  const topY = y - 3;
  for (let x = 2; x < w - 2; x++) set(x, topY, TT.plat);
  const goal = { x: (w / 2) * TILE, y: topY * TILE };
  for (let i = 0; i < 8; i++) tickets.push({ x: (4 + i * 3 + 0.5) * TILE, y: (topY - 1.5) * TILE });
  return { w, h, t, flags, start, goal, tickets, foes, twist: seed & 3 };
}

const tileOf = (m: TowerMap, x: number, y: number) => (x < 0 || y < 0 || x >= m.w || y >= m.h ? TT.solid : m.t[y * m.w + x]);

// ---------- moving a climber (shared by the host and a friend's own prediction) ----------

export interface Body {
  x: number;
  /** Feet. */
  y: number;
  vx: number;
  vy: number;
  ground: boolean;
  air: number;
  face: number;
  seenJump: number;
  upHeld: boolean;
  dashT: number;
  dashCd: number;
  seenDash: number;
  dropT: number;
  hurtT: number;
}

export const newBody = (x: number, y: number, inp: Input): Body => ({
  x, y, vx: 0, vy: 0, ground: false, air: 0, face: 1, seenJump: inp.spc, upHeld: inp.my < -0.5, dashT: 0, dashCd: 0, seenDash: inp.roll, dropT: 0, hurtT: 0,
});

const BW = 10, BH = 30, G = 2000;
export const jumpSpeed = (lvl: number) => 700 * (1 + 0.05 * lvl);

/** Returns 'spring' when a spring launched you this step, 'jump' when you jumped. */
export function stepBody(m: TowerMap, b: Body, inp: Input, speed: number, jumpV: number, dt: number): '' | 'jump' | 'spring' {
  let out: '' | 'jump' | 'spring' = '';
  if (b.dashCd > 0) b.dashCd -= dt;
  if (b.dropT > 0) b.dropT -= dt;
  if (b.hurtT > 0) b.hurtT -= dt;
  const up = inp.my < -0.55;
  const press = inp.spc !== b.seenJump || (up && !b.upHeld);
  b.seenJump = inp.spc;
  b.upHeld = up;
  if (inp.roll !== b.seenDash) {
    b.seenDash = inp.roll;
    if (b.dashCd <= 0) { b.dashT = 0.17; b.dashCd = 0.6; if (Math.abs(inp.mx) > 0.2) b.face = Math.sign(inp.mx); }
  }
  if (press && b.hurtT <= 0) {
    if (b.ground || b.air < 0.1) { b.vy = -jumpV; b.air = 0.2; b.ground = false; out = 'jump'; }
    else if (b.air < 99) { b.vy = -jumpV * 0.88; b.air = 99; out = 'jump'; }
  }
  if (inp.my > 0.6 && b.ground) b.dropT = 0.22;
  if (b.dashT > 0) {
    b.dashT -= dt;
    b.vx = b.face * 640;
    b.vy = Math.min(b.vy, 0) * 0.5;
  } else {
    const want = (b.hurtT > 0 ? 0 : inp.mx) * speed;
    b.vx += (want - b.vx) * Math.min(1, dt * (b.ground ? (m.twist === 1 ? 2.6 : 16) : 8));
    if (Math.abs(inp.mx) > 0.2 && b.hurtT <= 0) b.face = Math.sign(inp.mx);
    b.vy = Math.min(m.twist === 2 ? 420 : 900, b.vy + G * (m.twist === 2 ? 0.62 : 1) * dt);
  }
  // across
  // the wind comes and goes with how high you are, so it's the same on every device
  const wind = m.twist === 3 && !b.ground ? Math.sin(b.y / 420) * 85 : 0;
  const nx = b.x + (b.vx + wind) * dt;
  const rows = [Math.floor((b.y - BH) / TILE), Math.floor((b.y - BH / 2) / TILE), Math.floor((b.y - 1) / TILE)];
  const go = b.vx + wind;
  const col = Math.floor((nx + Math.sign(go) * BW) / TILE);
  if (go !== 0 && rows.some((ry) => tileOf(m, col, ry) === TT.solid)) {
    b.x = go > 0 ? col * TILE - BW - 0.01 : (col + 1) * TILE + BW + 0.01;
    b.vx = 0;
  } else b.x = nx;
  // up and down
  const oy = b.y, ny = b.y + b.vy * dt;
  if (!b.ground) b.air += dt;
  b.ground = false;
  if (b.vy >= 0) {
    for (let ry = Math.floor(oy / TILE); ry <= Math.floor(ny / TILE); ry++) {
      const top = ry * TILE;
      if (top < oy - 0.01 || top > ny) continue;
      let land = 0;
      for (const cx of [Math.floor((b.x - BW + 1) / TILE), Math.floor((b.x + BW - 1) / TILE)]) {
        const k = tileOf(m, cx, ry);
        if (k === TT.solid || (k === TT.plat && b.dropT <= 0)) land = land || 1;
        // a spring sits on top of a ledge: land on it and fly
        if (k === TT.spring && Math.abs((cx + 0.5) * TILE - b.x) < 20) land = 2;
      }
      if (land === 2) { b.y = top; b.vy = -jumpV * 1.75; b.air = 99; out = 'spring'; return out; }
      if (land) { b.y = top; b.vy = 0; b.ground = true; b.air = 0; return out; }
    }
    b.y = ny;
  } else {
    const head = ny - BH, ry = Math.floor(head / TILE);
    const hit = [Math.floor((b.x - BW + 1) / TILE), Math.floor((b.x + BW - 1) / TILE)].some((cx) => tileOf(m, cx, ry) === TT.solid);
    if (hit) { b.y = (ry + 1) * TILE + BH; b.vy = 0; } else b.y = ny;
  }
  return out;
}

// ---------- the cabinet ----------

/** Spitters (from level 2) stand still and spit a slow glitch ball at whoever is near. */
export interface Foe { id: number; kind: 'walker' | 'bat' | 'spitter'; x: number; y: number; x0: number; x1: number; dir: number; t: number; hy: number }
export interface Spit { id: number; x: number; y: number; vx: number; vy: number; life: number }
export interface TShot { id: number; x: number; y: number; vx: number; life: number; owner: number; c: number }

export interface TowerState {
  seed: number;
  map: TowerMap;
  bodies: Map<number, Body>;
  foes: Foe[];
  tickets: { id: number; x: number; y: number }[];
  shots: TShot[];
  spits: Spit[];
  lv: number;
  /** Highest flag anyone has reached. */
  flag: number;
  /** Who reached Milo's cabinet first ('' while nobody has). */
  top: string;
  best: number;
}

export function newTower(s: State): TowerState {
  const map = towerMap(s.seed);
  const st: TowerState = {
    seed: s.seed, map, bodies: new Map(), foes: [], tickets: [], shots: [], spits: [], lv: s.prog.lv.tower + 1, flag: 0, top: '', best: map.h,
  };
  for (const f of map.foes) st.foes.push({ id: s.nid++, kind: f.kind === 'walker' && st.lv > 1 && Math.random() < Math.min(0.6, 0.2 + st.lv * 0.08) ? 'spitter' : f.kind, x: f.x, y: f.y, x0: f.x0, x1: f.x1, dir: Math.random() < 0.5 ? -1 : 1, t: Math.random() * 9, hy: f.y });
  for (const k of map.tickets) st.tickets.push({ id: s.nid++, x: k.x, y: k.y });
  s.players.forEach((p, i) => towerJoin(s, st, p, i));
  return st;
}

export function towerJoin(s: State, st: TowerState, p: Player, i = s.players.length - 1) {
  const f = st.map.flags[st.flag];
  st.bodies.set(p.id, newBody(f.x - 60 + (i % 8) * 16, f.y, p.input));
}

const say = (s: State, text: string, p?: number) => s.events.push({ k: 'say', who: 'Tokens', text, p });

export function stepTower(s: State, st: TowerState, dt: number) {
  const m = st.map;
  for (const p of s.players) {
    let b = st.bodies.get(p.id);
    if (!b) { towerJoin(s, st, p); b = st.bodies.get(p.id)!; }
    const inp = p.input;
    if (p.inv > 0) p.inv -= dt;
    if (p.atkCd > 0) p.atkCd -= dt;
    if (p.atkAnim > 0) p.atkAnim -= dt;
    const h = HEROES[p.hero];
    const r = stepBody(m, b, inp, 250 * (1 + 0.06 * s.prog.up.speed), jumpSpeed(s.prog.up.board), dt);
    if (r === 'spring') { s.events.push({ k: 'boom', x: b.x, y: b.y, r: 26, c: 4 }); s.events.push({ k: 'sfx', s: 'spring', p: p.id }); }
    else if (r === 'jump') s.events.push({ k: 'sfx', s: 'jump', p: p.id });
    p.x = b.x; p.y = b.y; p.face = b.face > 0 ? 0 : Math.PI;
    // spikes: ouch, bounce
    const tx = Math.floor(b.x / TILE), ty = Math.floor((b.y - 8) / TILE);
    if (p.inv <= 0 && tileOf(m, tx, ty) === TT.spike) hurt(s, p, b, (tx + 0.5) * TILE);
    // Use: up to the team's highest flag (or the top, once someone made it)
    if (inp.use !== p.seenUse) {
      p.seenUse = inp.use;
      if (st.top && Math.abs(b.x - m.goal.x) < 90 && Math.abs(b.y - m.goal.y) < 60) { if (!s.warp) { s.warp = { to: 'hub', t: 1.5, by: p.id }; s.events.push({ k: 'toast', text: 'Heading home to the arcade…' }); } }
      else {
        const f = st.top ? m.goal : m.flags[st.flag];
        if (b.y > f.y + TILE * 2) { b.x = f.x - 40 + Math.random() * 30; b.y = f.y; b.vx = 0; b.vy = 0; s.events.push({ k: 'up', p: p.id }); }
        else s.events.push({ k: 'toast', text: st.top ? 'Press Use at Milo\'s cabinet to go home.' : 'You\'re already at the highest flag. Keep climbing!', p: p.id });
      }
    }
    // attack
    if (inp.atk && p.atkCd <= 0) {
      p.atkCd = Math.max(0.2, h.rate);
      p.atkAnim = 0.2;
      s.events.push({ k: 'sw', p: p.id, hero: p.hero });
      if (h.attack === 'melee') {
        for (const f of [...st.foes]) if ((f.x - b.x) * b.face > -8 && Math.abs(f.x - b.x) < h.reach + 22 && Math.abs(f.y - 14 - (b.y - 16)) < 40) killFoe(s, st, f);
      } else st.shots.push({ id: s.nid++, x: b.x + b.face * 14, y: b.y - 18, vx: b.face * 620, life: 0.7, owner: p.id, c: p.hero });
    }
    // flags and the top
    const row = Math.floor(b.y / TILE);
    if (row < st.best) st.best = row;
    for (let i = st.flag + 1; i < m.flags.length; i++) {
      const f = m.flags[i];
      if (Math.abs(b.y - f.y) < 4 && Math.abs(b.x - f.x) < 6 * TILE) {
        st.flag = i;
        s.events.push({ k: 'toast', text: `${p.name} raised flag ${i}! Use brings anyone up here.` });
        s.events.push({ k: 'boom', x: f.x, y: f.y - 40, r: 40, c: 99 });
        s.prog.tickets += 3;
      }
    }
    if (!st.top && Math.abs(b.y - m.goal.y) < 4 && Math.abs(b.x - m.goal.x) < 70) {
      st.top = p.name;
      s.prog.tickets += 40 + 15 * (st.lv - 1);
      s.prog.lv.tower = Math.max(s.prog.lv.tower, st.lv);
      s.events.push({ k: 'win' });
      if (s.prog.shards === 1) { s.prog.shards = 2; s.events.push({ k: 'scene', id: 'tower_win' }); }
      else say(s, `${p.name} reached the top of level ${st.lv}! +${40 + 15 * (st.lv - 1)} tickets, and level ${st.lv + 1} is waiting. Use takes everyone up here, and Use at the cabinet goes home.`);
    }
  }
  // glitches
  for (const f of st.foes) {
    f.t += dt;
    if (f.kind === 'walker') {
      f.x += f.dir * 60 * dt;
      if (f.x < f.x0) { f.x = f.x0; f.dir = 1; } else if (f.x > f.x1) { f.x = f.x1; f.dir = -1; }
    } else if (f.kind === 'spitter') {
      if (f.t > 2.6) {
        let best: Body | null = null, bd = 380;
        for (const b of st.bodies.values()) { const d = Math.hypot(b.x - f.x, b.y - f.y); if (d < bd) { bd = d; best = b; } }
        if (best) {
          f.t = 0; f.dir = best.x > f.x ? 1 : -1;
          const dy = best.y - 16 - (f.y - 14), dx = best.x - f.x, d = Math.hypot(dx, dy) || 1;
          st.spits.push({ id: s.nid++, x: f.x, y: f.y - 14, vx: (dx / d) * 170, vy: (dy / d) * 170, life: 2.6 });
        }
      }
    } else {
      f.x += f.dir * 90 * dt;
      if (f.x < f.x0) { f.x = f.x0; f.dir = 1; } else if (f.x > f.x1) { f.x = f.x1; f.dir = -1; }
      f.y = f.hy + Math.sin(f.t * 2.4) * 34;
    }
  }
  for (const p of s.players) {
    const b = st.bodies.get(p.id);
    if (!b) continue;
    for (const f of [...st.foes]) {
      const fy = f.kind !== 'bat' ? f.y - 12 : f.y;
      if (Math.abs(f.x - b.x) > 24 || Math.abs(fy - (b.y - 15)) > 26) continue;
      if (b.vy > 60 && b.y < fy + 4) { killFoe(s, st, f); b.vy = -560; b.air = 0.5; }
      else if (b.dashT > 0) killFoe(s, st, f);
      else if (p.inv <= 0) hurt(s, p, b, f.x);
    }
    for (const k of [...st.tickets]) {
      if (Math.abs(k.x - b.x) < 22 && Math.abs(k.y - (b.y - 15)) < 28) {
        st.tickets = st.tickets.filter((x) => x !== k);
        s.prog.tickets += 1;
        s.events.push({ k: 'pick', p: p.id, what: 'ticket' });
      }
    }
  }
  st.spits = st.spits.filter((q) => {
    q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt;
    if (q.life <= 0) return false;
    for (const p of s.players) {
      const b = st.bodies.get(p.id);
      if (!b || Math.abs(b.x - q.x) > 17 || Math.abs(b.y - 15 - q.y) > 22) continue;
      if (b.dashT > 0) return false; // dash right through it
      if (p.inv <= 0) { hurt(s, p, b, q.x); return false; }
    }
    return true;
  });
  const keep: TShot[] = [];
  for (const sh of st.shots) {
    sh.life -= dt;
    sh.x += sh.vx * dt;
    let dead = sh.life <= 0 || tileOf(m, Math.floor(sh.x / TILE), Math.floor(sh.y / TILE)) === TT.solid;
    if (!dead) for (const f of st.foes) {
      const fy = f.kind !== 'bat' ? f.y - 12 : f.y;
      if (Math.abs(f.x - sh.x) < 18 && Math.abs(fy - sh.y) < 22) { killFoe(s, st, f); dead = true; break; }
    }
    if (!dead) keep.push(sh);
  }
  st.shots = keep;
}

function hurt(s: State, p: Player, b: Body, fromX: number) {
  p.inv = 1.2;
  b.hurtT = 0.35;
  b.vx = (b.x >= fromX ? 1 : -1) * 380;
  b.vy = -420;
  b.air = 99;
  s.events.push({ k: 'hurt', p: p.id });
}

function killFoe(s: State, st: TowerState, f: Foe) {
  st.foes = st.foes.filter((x) => x !== f);
  s.events.push({ k: 'die', x: f.x, y: f.kind !== 'bat' ? f.y : f.y + 12, e: f.kind === 'bat' ? 'bat' : f.kind === 'spitter' ? 'crawler' : 'glitchling' });
  s.prog.tickets += f.kind === 'spitter' ? 4 : 2;
}

// ---------- what friends get ----------

export interface TowerView {
  foes: [id: number, kind: number, x: number, y: number, dir: number][];
  tk: [id: number, x: number, y: number][];
  sh: [id: number, x: number, y: number, vx: number, c: number][];
  sp: [id: number, x: number, y: number][];
  lv: number;
  flag: number;
  top: string;
  /** Per player: in the air, dashing. */
  pl: [id: number, air: number, dash: number][];
}

export function towerView(st: TowerState): TowerView {
  return {
    foes: st.foes.map((f) => [f.id, f.kind === 'bat' ? 1 : f.kind === 'spitter' ? 2 : 0, Math.round(f.x), Math.round(f.y), f.dir]),
    tk: st.tickets.map((k) => [k.id, Math.round(k.x), Math.round(k.y)]),
    sh: st.shots.map((h) => [h.id, Math.round(h.x), Math.round(h.y), Math.sign(h.vx), h.c]),
    sp: st.spits.map((q) => [q.id, Math.round(q.x), Math.round(q.y)]),
    lv: st.lv,
    flag: st.flag,
    top: st.top,
    pl: [...st.bodies.entries()].map(([id, b]) => [id, b.ground ? 0 : 1, b.dashT > 0 ? 1 : 0]),
  };
}
