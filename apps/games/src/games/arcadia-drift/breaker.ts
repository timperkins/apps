// Heart Breaker: the last cabinet is Milo's own unfinished game, a brick breaker. Everyone gets a paddle
// along the bottom and a ball of their own. Break through the glitch bricks and bounce your balls off the
// Glitch Heart until it cracks open. A lost ball just comes back to your paddle. No clock, nobody is out.
// No DOM here.
import type { Player, State } from './sim';

export const FW = 1400;
export const FH = 900;
export const COLS = 18;
export const ROWS = 7;
export const BRW = 70;
export const BRH = 26;
export const BX0 = (FW - COLS * BRW) / 2;
export const BY0 = 190;
export const PY = 830;
export const PH = 16;
export const HR = 52;
const BR = 9;

export interface Paddle { id: number; x: number; stun: number; wide: number; wait: number; spcCd: number; seenSpc: number; seenUse: number; seenAtk: boolean }
export interface Ball { id: number; owner: number; x: number; y: number; vx: number; vy: number; held: boolean; fire: number; extra: boolean }
export interface Drop { id: number; x: number; y: number; kind: 'tk' | 'wide' | 'multi' }

export interface BreakerState {
  pads: Map<number, Paddle>;
  balls: Ball[];
  bricks: Uint8Array;
  sparks: { id: number; x: number; y: number; vx: number }[];
  drops: Drop[];
  heart: { x: number; hp: number; max: number; hit: number; t: number; cd: number; phase: number };
  done: boolean;
}

export const padWidth = (s: { prog: State['prog'] }, wide: boolean) => (150 + 25 * s.prog.up.walls) * (wide ? 1.6 : 1);
export const HEART_Y = 105;

/** Paddle sliding, shared by the host and a friend's own prediction. */
export function stepPaddle(x: number, mx: number, w: number, dt: number) {
  return Math.max(w / 2, Math.min(FW - w / 2, x + mx * 950 * dt));
}

export function newBreaker(s: State): BreakerState {
  const bricks = new Uint8Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    // a heart-shaped hole in the middle of the wall, and tough bricks on the top two rows
    const mid = Math.abs(c - (COLS - 1) / 2);
    if (r >= 3 && r <= 4 && mid < 1) continue;
    bricks[r * COLS + c] = r < 2 ? 2 : 1;
  }
  const n = Math.max(1, s.players.filter((p) => !p.bot).length);
  const hp = 24 + 10 * n;
  const st: BreakerState = { pads: new Map(), balls: [], bricks, sparks: [], drops: [], heart: { x: FW / 2, hp, max: hp, hit: 0, t: 0, cd: 4, phase: 0 }, done: false };
  s.players.forEach((p, i) => breakerJoin(s, st, p, i));
  return st;
}

export function breakerJoin(s: State, st: BreakerState, p: Player, i = st.pads.size) {
  const x = FW / 2 + ((i % 8) - 3.5) * 150;
  st.pads.set(p.id, { id: p.id, x, stun: 0, wide: 0, wait: 0, spcCd: 0, seenSpc: p.input.spc, seenUse: p.input.use, seenAtk: !!p.input.atk });
  st.balls.push({ id: s.nid++, owner: p.id, x, y: PY - BR - 1, vx: 0, vy: 0, held: true, fire: 0, extra: false });
}

const sfx = (s: State, n: string) => s.events.push({ k: 'sfx', s: n });

export function stepBreaker(s: State, st: BreakerState, dt: number) {
  const hz = st.heart;
  const speed = 560 + hz.phase * 50;
  // paddles
  for (const p of s.players) {
    let pd = st.pads.get(p.id);
    if (!pd) { breakerJoin(s, st, p); pd = st.pads.get(p.id)!; }
    const inp = p.input;
    if (pd.stun > 0) pd.stun -= dt;
    if (pd.wide > 0) pd.wide -= dt;
    if (pd.spcCd > 0) pd.spcCd -= dt;
    const w = padWidth(s, pd.wide > 0);
    if (pd.stun <= 0) pd.x = stepPaddle(pd.x, inp.mx, w, dt);
    p.x = pd.x; p.y = PY; p.face = -Math.PI / 2;
    const launch = (inp.atk && !pd.seenAtk) || inp.spc !== pd.seenSpc || inp.use !== pd.seenUse;
    const power = inp.spc !== pd.seenSpc;
    const use = inp.use !== pd.seenUse;
    pd.seenAtk = !!inp.atk; pd.seenSpc = inp.spc; pd.seenUse = inp.use;
    if (use && st.done && !s.warp) { s.warp = { to: 'hub', t: 1.5, by: p.id }; s.events.push({ k: 'toast', text: 'Heading home to the arcade…' }); }
    if (power && pd.spcCd <= 0 && !st.done) {
      pd.spcCd = 10;
      for (const b of st.balls) if (b.owner === p.id) b.fire = 4;
      s.events.push({ k: 'spc', p: p.id, hero: p.hero });
    }
    if (pd.wait > 0) {
      pd.wait -= dt;
      if (pd.wait <= 0) st.balls.push({ id: s.nid++, owner: p.id, x: pd.x, y: PY - BR - 1, vx: 0, vy: 0, held: true, fire: 0, extra: false });
    }
    for (const b of st.balls) {
      if (!b.held || b.owner !== p.id) continue;
      b.x = pd.x; b.y = PY - BR - 1;
      if (launch && !st.done) {
        const a = -Math.PI / 2 + Math.max(-0.5, Math.min(0.5, inp.mx * 0.5 + (Math.random() - 0.5) * 0.3));
        b.vx = Math.cos(a) * speed; b.vy = Math.sin(a) * speed; b.held = false;
        sfx(s, 'launch');
      }
    }
  }
  for (const id of [...st.pads.keys()]) if (!s.players.some((p) => p.id === id)) { st.pads.delete(id); st.balls = st.balls.filter((b) => b.owner !== id); }
  // balls
  const keep: Ball[] = [];
  for (const b of st.balls) {
    if (b.held) { keep.push(b); continue; }
    if (b.fire > 0) b.fire -= dt;
    // keep the speed steady (and never too flat)
    const v = Math.hypot(b.vx, b.vy) || 1;
    b.vx = (b.vx / v) * speed; b.vy = (b.vy / v) * speed;
    if (Math.abs(b.vy) < speed * 0.25) { b.vy = Math.sign(b.vy || -1) * speed * 0.25; b.vx = Math.sign(b.vx) * Math.sqrt(speed * speed - b.vy * b.vy); }
    const n = Math.ceil((speed * dt) / 6);
    let lost = false;
    for (let k = 0; k < n && !lost; k++) {
      const h = dt / n;
      const ox = b.x, oy = b.y;
      b.x += b.vx * h; b.y += b.vy * h;
      if (b.x < BR) { b.x = BR; b.vx = Math.abs(b.vx); }
      if (b.x > FW - BR) { b.x = FW - BR; b.vx = -Math.abs(b.vx); }
      if (b.y < BR) { b.y = BR; b.vy = Math.abs(b.vy); }
      if (b.y > FH + 30) { lost = true; break; }
      // paddles
      if (b.vy > 0 && b.y + BR >= PY && oy + BR <= PY + 8) {
        for (const pd of st.pads.values()) {
          const w = padWidth(s, pd.wide > 0);
          if (b.x < pd.x - w / 2 - BR || b.x > pd.x + w / 2 + BR) continue;
          const off = Math.max(-1, Math.min(1, (b.x - pd.x) / (w / 2)));
          const a = -Math.PI / 2 + off * 1.05;
          b.vx = Math.cos(a) * speed; b.vy = Math.sin(a) * speed; b.y = PY - BR;
          sfx(s, 'paddle');
          break;
        }
      }
      // bricks
      const c0 = Math.floor((b.x - BR - BX0) / BRW), c1 = Math.floor((b.x + BR - BX0) / BRW);
      const r0 = Math.floor((b.y - BR - BY0) / BRH), r1 = Math.floor((b.y + BR - BY0) / BRH);
      let hitOne = false;
      for (let r = Math.max(0, r0); r <= Math.min(ROWS - 1, r1) && !hitOne; r++) for (let c = Math.max(0, c0); c <= Math.min(COLS - 1, c1) && !hitOne; c++) {
        const i = r * COLS + c;
        if (!st.bricks[i]) continue;
        hitOne = true;
        hitBrick(s, st, c, r, b.fire > 0 ? 9 : 1);
        if (b.fire <= 0) {
          const bx0 = BX0 + c * BRW, bx1 = bx0 + BRW, by0 = BY0 + r * BRH, by1 = by0 + BRH;
          if (ox + BR <= bx0 || ox - BR >= bx1) { b.vx = -b.vx; b.x = ox; } else { b.vy = -b.vy; b.y = oy; }
        }
      }
      // the Heart
      const dx = b.x - hz.x, dy = b.y - HEART_Y, d = Math.hypot(dx, dy);
      if (!st.done && d < HR + BR && d > 0.01) {
        const nx = dx / d, ny = dy / d, dot = b.vx * nx + b.vy * ny;
        if (dot < 0) { b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; }
        b.x = hz.x + nx * (HR + BR + 1); b.y = HEART_Y + ny * (HR + BR + 1);
        hurtHeart(s, st, b.fire > 0 ? 3 : 1, b.owner);
      }
    }
    if (lost) {
      if (!b.extra) { const pd = st.pads.get(b.owner); if (pd) pd.wait = 0.7; }
      sfx(s, 'lost');
      continue;
    }
    keep.push(b);
  }
  st.balls = keep;
  // the Heart moves and drops sparks
  hz.t += dt;
  if (hz.hit > 0) hz.hit -= dt;
  if (!st.done) {
    hz.x = FW / 2 + Math.sin(hz.t * 0.45) * 430;
    hz.cd -= dt;
    if (hz.cd <= 0 && st.pads.size) {
      hz.cd = 3.4 - hz.phase * 0.6;
      const pads = [...st.pads.values()];
      const tgt = pads[Math.floor(Math.random() * pads.length)];
      const time = (PY - HEART_Y) / 240;
      st.sparks.push({ id: s.nid++, x: hz.x, y: HEART_Y + HR, vx: (tgt.x - hz.x) / time });
    }
  }
  const sk: BreakerState['sparks'] = [];
  for (const sp of st.sparks) {
    sp.x += sp.vx * dt; sp.y += 240 * dt;
    let gone = sp.y > FH + 20;
    if (!gone && sp.y > PY - 8 && sp.y < PY + PH) {
      for (const pd of st.pads.values()) {
        if (Math.abs(sp.x - pd.x) < padWidth(s, pd.wide > 0) / 2 + 8) { pd.stun = 1.2; gone = true; s.events.push({ k: 'hurt', p: pd.id }); s.events.push({ k: 'boom', x: sp.x, y: PY, r: 30, c: 1 }); break; }
      }
    }
    if (!gone) sk.push(sp);
  }
  st.sparks = sk;
  // falling prizes
  const dk: Drop[] = [];
  for (const d of st.drops) {
    d.y += 200 * dt;
    let gone = d.y > FH + 20;
    if (!gone && d.y > PY - 10 && d.y < PY + PH + 6) {
      for (const pd of st.pads.values()) {
        if (Math.abs(d.x - pd.x) > padWidth(s, pd.wide > 0) / 2 + 10) continue;
        gone = true;
        if (d.kind === 'tk') { s.prog.tickets += 3; s.events.push({ k: 'pick', p: pd.id, what: 'ticket' }); }
        else if (d.kind === 'wide') { pd.wide = 12; s.events.push({ k: 'pick', p: pd.id, what: 'heart' }); }
        else {
          const mine = st.balls.find((b) => b.owner === pd.id && !b.held) ?? { x: pd.x, y: PY - 40 };
          for (const a of [-0.5, 0.5]) st.balls.push({ id: s.nid++, owner: pd.id, x: mine.x, y: mine.y, vx: Math.cos(-Math.PI / 2 + a) * speed, vy: Math.sin(-Math.PI / 2 + a) * speed, held: false, fire: 0, extra: true });
          s.events.push({ k: 'pick', p: pd.id, what: 'cube' });
        }
        break;
      }
    }
    if (!gone) dk.push(d);
  }
  st.drops = dk;
}

function hitBrick(s: State, st: BreakerState, c: number, r: number, dmg: number) {
  const i = r * COLS + c;
  const x = BX0 + (c + 0.5) * BRW, y = BY0 + (r + 0.5) * BRH;
  st.bricks[i] = Math.max(0, st.bricks[i] - dmg);
  if (st.bricks[i]) { sfx(s, 'brick'); return; }
  s.events.push({ k: 'boom', x, y, r: 18, c: r < 2 ? 3 : r % 2 ? 4 : 1 });
  const roll = Math.random();
  if (roll < 0.1) st.drops.push({ id: s.nid++, x, y, kind: 'tk' });
  else if (roll < 0.15) st.drops.push({ id: s.nid++, x, y, kind: 'wide' });
  else if (roll < 0.2) st.drops.push({ id: s.nid++, x, y, kind: 'multi' });
}

function hurtHeart(s: State, st: BreakerState, dmg: number, owner: number) {
  const hz = st.heart;
  hz.hp -= dmg;
  hz.hit = 0.15;
  s.events.push({ k: 'hit', x: hz.x, y: HEART_Y - HR, d: dmg });
  const f = hz.hp / hz.max;
  if ((hz.phase === 0 && f < 0.66) || (hz.phase === 1 && f < 0.33)) {
    hz.phase++;
    // the wall grows back a little
    let grown = 0;
    for (let k = 0; k < 200 && grown < 14; k++) {
      const i = Math.floor(Math.random() * COLS * ROWS);
      if (!st.bricks[i]) { st.bricks[i] = 1; grown++; }
    }
    s.events.push({ k: 'say', who: 'Glitch Heart', text: hz.phase === 1 ? 'Why… does everyone… leave?' : 'I just… wanted… someone… to PLAY with me!' });
  }
  if (hz.hp <= 0 && !st.done) {
    hz.hp = 0;
    st.done = true;
    st.bricks.fill(0);
    st.sparks = [];
    for (const b of st.balls) { b.held = true; b.vx = 0; b.vy = 0; }
    st.balls = st.balls.filter((b) => !b.extra);
    s.events.push({ k: 'die', x: hz.x, y: HEART_Y + 40, e: 'heart' });
    s.events.push({ k: 'win' });
    s.prog.tickets += 80;
    const who = s.players.find((p) => p.id === owner);
    if (!s.prog.finale) { s.prog.finale = true; s.events.push({ k: 'scene', id: 'heart_win' }); }
    else s.events.push({ k: 'say', who: 'Tokens', text: `${who?.name ?? 'Someone'} landed the last hit! +80 tickets. Press Use to go home.` });
  }
}

// ---------- what friends get ----------

export interface BreakerView {
  bk: string;
  hz: [x: number, hp: number, max: number, hit: number];
  bl: [id: number, x: number, y: number, owner: number, fire: number, held: number][];
  spk: [id: number, x: number, y: number][];
  dr: [id: number, x: number, y: number, kind: number][];
  pd: [id: number, wide: number, stun: number, spc: number][];
  done: boolean;
}

export function breakerView(st: BreakerState): BreakerView {
  return {
    bk: Array.from(st.bricks).join(''),
    hz: [Math.round(st.heart.x), st.heart.hp, st.heart.max, st.heart.hit > 0 ? 1 : 0],
    bl: st.balls.map((b) => [b.id, Math.round(b.x), Math.round(b.y), b.owner, b.fire > 0 ? 1 : 0, b.held ? 1 : 0]),
    spk: st.sparks.map((p) => [p.id, Math.round(p.x), Math.round(p.y)]),
    dr: st.drops.map((d) => [d.id, Math.round(d.x), Math.round(d.y), d.kind === 'tk' ? 0 : d.kind === 'wide' ? 1 : 2]),
    pd: [...st.pads.values()].map((p) => [p.id, p.wide > 0 ? 1 : 0, p.stun > 0 ? 1 : 0, Math.round(Math.max(0, p.spcCd) * 10) / 10]),
    done: st.done,
  };
}
