// The design lab (/design/): one building at a time, for trying out a new
// look for it (or, with none on the table, seeing it as the game draws it). At the top, the building as the game draws it now beside the
// new design (in your color and the enemy's); below, a corner of a base with
// other buildings and units round it, as the game would show it, once with
// the current look and once with the new one. Everything idles as it does in
// the game: beacons blink, stacks smoke, guns look about.
//
// Designs on the table live in v2/sprites.ts (BUILDING_DESIGNS). Units can be
// added the same way: a design is shown beside the other units.
import { mountTestNav } from './testnav';
import './showcase.css';
import './design.css';
import { ART, RGB, dirIndex, fbm, hash2, hex, shade } from './gfx';
import { BUILDING_DESIGNS, BuildingKind, BuildingStates, DesignArt, DIRS, FACTIONS, NEUTRAL_F, V2BuildingArt, V2FactionArt, factionOf, makeBuildingDesign, makeBuildingGlow, makeBuildingParts, makeBuildingStates, makeDish, makeFactionArt } from './v2/sprites';
import { BIG_BANG, BOOM, BURN_WRECK, Fx, HELI_ALT, UnitKind, isFoot, drawPuff, puffAlpha, razeLead } from './v2/combat';
import { StackSprite, drawSprite, toScreen } from './v2/stack';

mountTestNav();

// Every building, in the order of the units page.
const BUILDINGS: { kind: BuildingKind; name: string }[] = [
  { kind: 'yard', name: 'Construction yard' },
  { kind: 'power', name: 'Power plant' },
  { kind: 'barracks', name: 'Barracks' },
  { kind: 'refinery', name: 'Ore refinery' },
  { kind: 'silo', name: 'Ore silo' },
  { kind: 'factory', name: 'Vehicle works' },
  { kind: 'radar', name: 'Air command' },
  { kind: 'helipad', name: 'Helipad' },
  { kind: 'lab', name: 'Tech lab' },
  { kind: 'uplink', name: 'Satellite uplink' },
  { kind: 'depot', name: 'Service depot' },
  { kind: 'navy', name: 'Naval yard' },
  { kind: 'wall', name: 'Wall' },
  { kind: 'pillbox', name: 'Pillbox' },
  { kind: 'tower', name: 'Turret' },
  { kind: 'aa', name: 'Skyguard battery' },
  { kind: 'prism', name: 'Lumen tower' },
  { kind: 'derrick', name: 'Tech oil derrick' },
];
const nameOf = (k: BuildingKind) => BUILDINGS.find((b) => b.kind === k)?.name ?? k;

// ---------- The ground: plain grass in the game's greens ----------

const GRASS = ['#22391b', '#284320', '#2f4d24', '#365628', '#3d5f2d', '#466833'].map(hex);
const grassCache = new Map<string, HTMLCanvasElement>();
function grass(w: number, h: number, seed: number): HTMLCanvasElement {
  const key = `${w}x${h}:${seed}`;
  const hit = grassCache.get(key);
  if (hit) return hit;
  const W = Math.ceil(w * ART);
  const H = Math.ceil(h * ART);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const img = c.createImageData(W, H);
  const d = img.data;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const px = x / ART;
      const py = y / ART;
      const patch = fbm(px / 36, py / 36, seed + 11, 3);
      const tone = fbm(px / 12, py / 12, seed + 12, 2);
      const rnd = hash2(x, y, seed);
      const cell = (hash2(x >> 1, y >> 1, seed + 2) - 0.5) * 1.3;
      const gi = Math.max(0, Math.min(GRASS.length - 1, Math.floor((patch * 0.7 + tone * 0.3) * 6.4 - 0.2 + cell + (rnd - 0.5) * 1.2)));
      let col: RGB = GRASS[gi];
      if (hash2(x, y, seed + 26) < 0.02) col = shade(col, -0.2);
      const i = (y * W + x) * 4;
      d[i] = col[0];
      d[i + 1] = col[1];
      d[i + 2] = col[2];
      d[i + 3] = 255;
    }
  c.putImageData(img, 0, 0);
  grassCache.set(key, cv);
  return cv;
}

// ---------- Drawing one building on its patch of grass ----------

// The painted part of a sprite, in map pixels from the left and top of its picture.
function boundsOf(spr: StackSprite): { x0: number; y0: number; x1: number; y1: number } {
  const { width: W, height: H } = spr.img;
  const d = spr.img.getContext('2d')!.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (d[(y * W + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < x0 ? { x0: 0, y0: 0, x1: spr.w, y1: spr.h } : { x0: x0 / ART, y0: y0 / ART, x1: (x1 + 1) / ART, y1: (y1 + 1) / ART };
}

interface Extras {
  arts: V2FactionArt[];
  dish: StackSprite[];
}

// ---------- Stages: a canvas of grass with things on it, kept moving ----------

// Puffs of smoke and soot and sparks, in map pixels on the stage.
interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  kind: 'smoke' | 'soot' | 'spark';
  size: number;
  v: number;
}

type Draw = (s: Stage, t: number, dt: number) => void;

class Stage {
  c: CanvasRenderingContext2D;
  t = Math.random() * 10;
  puffs: Puff[] = [];
  seen = false;
  // the game's own fire and smoke (for the damage and explosion stages),
  // and whether the speed picker slows this stage down
  fx: Fx | null = null;
  slow = false;
  draws: Draw[] = [];
  constructor(
    public cv: HTMLCanvasElement,
    public ground: HTMLCanvasElement,
    public ox: number,
    public oy: number,
  ) {
    this.c = cv.getContext('2d')!;
  }
  blit(spr: StackSprite, u: number, v: number, z = 0): void {
    const [sx, sy] = toScreen(u, v, z);
    drawSprite(this.c, spr.img, spr, this.ox + sx, this.oy + sy);
  }
  at(u: number, v: number, z: number): [number, number] {
    const [sx, sy] = toScreen(u, v, z);
    return [this.ox + sx, this.oy + sy];
  }
  puff(kind: Puff['kind'], x: number, y: number, o: Partial<Puff> = {}): void {
    this.puffs.push({ x, y, vx: 0, vy: 0, life: 0, max: 1, kind, size: 1.5, v: (Math.random() * 64) | 0, ...o });
  }
  paint(dt: number): void {
    if (this.slow) dt *= speed;
    this.t += dt;
    const c = this.c;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingEnabled = false;
    c.drawImage(this.ground, 0, 0);
    c.setTransform(ART, 0, 0, ART, 0, 0);
    for (const d of this.draws) d(this, this.t, dt);
    for (const p of this.puffs) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'spark') p.vy += 60 * dt;
      else p.size += dt * 1.8;
    }
    this.puffs = this.puffs.filter((p) => p.life < p.max);
    for (const p of this.puffs) {
      const k = p.life / p.max;
      if (p.kind === 'spark') {
        c.fillStyle = p.life < 0.2 ? '#fff6c8' : '#ffb347';
        c.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      } else drawPuff(c, p.kind, p.x, p.y, p.size * 1.8, (p.kind === 'smoke' ? 0.65 : 0.6) * puffAlpha(k), k * 0.6, p.v);
    }
    if (this.fx) {
      this.fx.step(dt);
      this.fx.drawBelow(c);
      this.fx.drawAbove(c);
    }
  }
}

let stages: Stage[] = [];
const io = new IntersectionObserver(
  (es) => {
    for (const e of es) {
      const s = stages.find((x) => x.cv === e.target);
      if (s) s.seen = e.isIntersecting;
    }
  },
  { rootMargin: '120px' },
);
function addStage(s: Stage): void {
  stages.push(s);
  io.observe(s.cv);
  s.paint(0);
}
function clearStage(cv: HTMLCanvasElement | null): void {
  const i = stages.findIndex((s) => s.cv === cv);
  if (i < 0) return;
  io.unobserve(stages[i].cv);
  stages.splice(i, 1);
}
function clearStages(): void {
  for (const s of stages) io.unobserve(s.cv);
  stages = [];
}
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  for (const s of stages) if (s.seen) s.paint(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- Idle: what each building does while it stands there ----------

const labGlow: (StackSprite | null)[] = [];
const cssOf = (c: RGB) => `rgb(${c[0]},${c[1]},${c[2]})`;

// A building at (u, v) on a stage, with its moving parts: the beacon on a
// mast blinking, smoke from its stacks, a dish turning, a gun looking about,
// a flag waving, a lab's glass glowing.
const CRANE_HOLD = 5; // seconds a crane waits between turns
const CRANE_SPEED = 0.18; // radians a second while it turns

function building(kind: BuildingKind, b: DesignArt, fi: number, u: number, v: number): Draw {
  // a crane drawn on its own turns a little, waits, and turns again
  const cr = b.crane;
  let ci = cr ? cr.angles.findIndex((a) => Math.abs(a - cr.at.base) < 1e-6) : 0;
  let goal = ci;
  let hold = Math.random() * CRANE_HOLD;
  const stepCrane = (dt: number) => {
    if (!cr) return;
    const n = cr.angles.length;
    if (ci === goal) {
      hold -= dt;
      if (hold > 0) return;
      // somewhere else in its swing, a few steps at least from where it is
      do goal = Math.floor(Math.random() * n);
      while (Math.abs(goal - ci) < 3);
    }
    const rate = CRANE_SPEED / (cr.angles[1] - cr.angles[0]); // steps a second
    const d = goal - ci;
    const mv = Math.sign(d) * Math.min(Math.abs(d), rate * dt);
    ci += mv;
    if (Math.abs(goal - ci) < 1e-3) {
      ci = goal;
      hold = CRANE_HOLD;
    }
  };
  const grab = (): [number, number, number] | null => {
    if (!cr) return null;
    const a = cr.angles[Math.round(ci)];
    return [u + cr.at.pivot[0] + Math.cos(a) * cr.at.reach, v + cr.at.pivot[1] + Math.sin(a) * cr.at.reach, cr.at.grabZ];
  };
  const f = factionOf(fi);
  const art = ex.arts[Math.max(0, fi)];
  const gun = kind === 'tower' ? art.towerGun : kind === 'aa' ? art.aaGun : null;
  const phase = Math.random() * 6;
  const fx = (i: number) => b.fx[i] && ([u + b.fx[i].x, v + b.fx[i].y, b.fx[i].z] as const);
  const emit = (s: Stage, dt: number, i: number, kind: 'smoke' | 'soot', rate: number) => {
    const p = fx(i);
    if (!p || Math.random() > dt * rate) return;
    const [x, y] = s.at(p[0], p[1], p[2]);
    s.puff(kind, x + (Math.random() - 0.5) * 6, y, { vx: 3 + Math.random() * 3, vy: -7 - Math.random() * 4, max: 2.6 + Math.random() });
  };
  return (s, t, dt) => {
    const c = s.c;
    const p0 = fx(0);
    if (kind === 'radar' && p0) s.blit(ex.dish[Math.floor(((t * 0.5) % 1) * 16)], p0[0], p0[1], p0[2] - 3);
    s.blit(b.spr, u, v);
    if (cr) {
      stepCrane(dt);
      s.blit(cr.frames[Math.round(ci)], u + cr.at.pivot[0], v + cr.at.pivot[1]);
    }
    if (gun && p0) s.blit(gun[dirIndex(Math.PI * 0.6 + Math.sin(t * 0.45 + phase) * 1.3, DIRS)], p0[0], p0[1], p0[2]);
    switch (kind) {
      case 'yard': {
        // the beacon on the mast or tower blinking, and sparks off the hook or claw
        if (p0 && Math.floor((t + phase) * 1.2) % 2 === 0) {
          const [x, y] = s.at(p0[0], p0[1], p0[2]).map(Math.round);
          c.fillStyle = 'rgba(255,90,60,0.35)';
          c.fillRect(x - 1, y - 1, 3, 3);
          c.fillStyle = '#ff7a5c';
          c.fillRect(x, y, 1, 1);
        }
        const p1 = grab() ?? fx(1);
        if (p1 && Math.random() < dt * 1.5) {
          const [x, y] = s.at(p1[0], p1[1], p1[2] - 1);
          for (let i = 0; i < 3; i++) s.puff('spark', x, y, { vx: (Math.random() - 0.5) * 30, vy: -10 - Math.random() * 15, max: 0.5 });
        }
        break;
      }
      case 'power':
        emit(s, dt, 0, 'smoke', 3);
        emit(s, dt, 1, 'smoke', 3);
        break;
      case 'refinery':
        emit(s, dt, 0, 'soot', 2);
        break;
      case 'factory':
        emit(s, dt, 0, 'smoke', 0.8);
        emit(s, dt, 1, 'smoke', 0.8);
        break;
      case 'lab': {
        const glow = (labGlow[fi] ??= makeBuildingGlow('lab', f));
        if (!glow) break;
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 0.18 + 0.14 * Math.sin(t * 2.4);
        s.blit(glow, u, v);
        c.restore();
        break;
      }
      case 'barracks':
      case 'derrick': {
        const p = kind === 'barracks' ? p0 : fx(1);
        if (!p) break;
        const [x, y] = s.at(p[0], p[1], p[2]).map(Math.round);
        const wave = Math.floor(t * 5) % 4;
        for (let i = 0; i < 7; i++) {
          const dy = Math.round(Math.sin(i * 0.9 - wave * 1.6) * 0.8);
          c.fillStyle = cssOf(i < 2 ? f.light : i === 6 ? f.dark : f.main);
          c.fillRect(x - 1 - i, y + dy, 1, 4);
        }
        break;
      }
    }
  };
}

const PAD = 6;
const SMOKE_ROOM = 14; // room above a building for its smoke to rise into

// A building on its own patch of grass, doing what it does while it stands there.
function figure(kind: BuildingKind, b: DesignArt, fi: number, label: string, seed: number, scale: number): HTMLElement {
  const bb = boundsOf(b.spr);
  const w = Math.ceil(bb.x1 - bb.x0 + PAD * 2);
  const h = Math.ceil(bb.y1 - bb.y0 + PAD * 2 + SMOKE_ROOM);
  const cv = document.createElement('canvas');
  cv.width = w * ART;
  cv.height = h * ART;
  cv.style.width = `${w * scale}px`;
  // the ground origin, so the painted part sits PAD in from the edges (and the smoke has room)
  const st = new Stage(cv, grass(w, h, seed), PAD + b.spr.cx - bb.x0, PAD + SMOKE_ROOM + b.spr.cy - bb.y0);
  st.draws.push(building(kind, b, fi, 0, 0));
  addStage(st);
  const fig = document.createElement('figure');
  fig.append(cv);
  const cap = document.createElement('figcaption');
  cap.textContent = label;
  fig.append(cap);
  return fig;
}

// ---------- A base, as it stands in the game ----------

// Where things stand in the base scene, in world units round the picked
// building, which is always in the middle. Buildings first, then units.
const BASE: { kind: BuildingKind; u: number; v: number }[] = [
  { kind: 'power', u: -34, v: -62 },
  { kind: 'silo', u: -66, v: -28 },
  { kind: 'refinery', u: 44, v: -60 },
  { kind: 'factory', u: -78, v: 28 },
  { kind: 'barracks', u: 66, v: 6 },
  { kind: 'tower', u: 46, v: 66 },
  { kind: 'pillbox', u: -22, v: 70 },
];
type UnitPick = (a: V2FactionArt) => StackSprite[][] | StackSprite[];
const UNITS: { pick: UnitPick; top?: (a: V2FactionArt) => StackSprite[]; u: number; v: number; a: number; dirs?: number }[] = [
  { pick: (a) => a.lightTank, top: (a) => a.lightTurret, u: 30, v: 32, a: Math.PI * 0.6 },
  { pick: (a) => a.lightTank, top: (a) => a.lightTurret, u: 46, v: 40, a: Math.PI * 0.55 },
  { pick: (a) => a.heavyTank, top: (a) => a.heavyTurret, u: 8, v: 44, a: Math.PI * 0.5 },
  { pick: (a) => a.haulerLoad[2], u: 74, v: -30, a: Math.PI * 0.85 },
  { pick: (a) => a.buggy, u: -36, v: 34, a: Math.PI * 0.2 },
  { pick: (a) => a.infantry[0], u: 84, v: 30, a: Math.PI * 0.7, dirs: 16 },
  { pick: (a) => a.infantry[0], u: 79, v: 34, a: Math.PI * 0.7, dirs: 16 },
  { pick: (a) => a.rocket[0], u: 88, v: 36, a: Math.PI * 0.7, dirs: 16 },
  { pick: (a) => a.infantry[0], u: 82, v: 41, a: Math.PI * 0.7, dirs: 16 },
];
const SCENE_W = 300;
const SCENE_H = 178;
const [SCENE_OX, SCENE_OY] = [156, 94]; // where the picked building's middle is drawn

function baseScene(kind: BuildingKind, picked: DesignArt, label: string): HTMLElement {
  const cv = document.createElement('canvas');
  cv.width = SCENE_W * ART;
  cv.height = SCENE_H * ART;
  cv.className = 'scene';
  const st = new Stage(cv, grass(SCENE_W, SCENE_H, 13), SCENE_OX, SCENE_OY);
  const art = ex.arts[0];
  const items: { k: number; draw: Draw }[] = [];
  items.push({ k: 0, draw: building(kind, picked, 0, 0, 0) });
  for (const o of BASE) if (o.kind !== kind) items.push({ k: o.u + o.v, draw: building(o.kind, currentOf(o.kind), 0, o.u, o.v) });
  for (const o of UNITS) {
    const set = o.pick(art) as StackSprite[];
    const n = o.dirs ?? DIRS;
    const phase = Math.random() * 6;
    items.push({
      k: o.u + o.v,
      draw: (s, t) => {
        s.blit(set[dirIndex(o.a, n)], o.u, o.v);
        // a tank's turret looks about while it waits
        if (o.top) s.blit(o.top(art)[dirIndex(o.a + Math.sin(t * 0.4 + phase) * 0.7, DIRS)], o.u - Math.cos(o.a) * 1.2, o.v - Math.sin(o.a) * 1.2);
      },
    });
  }
  // back to front, as the game draws them
  items.sort((a, b) => a.k - b.k);
  st.draws = items.map((it) => it.draw);
  addStage(st);
  const fig = document.createElement('figure');
  fig.append(cv);
  const cap = document.createElement('figcaption');
  cap.textContent = label;
  fig.append(cap);
  return fig;
}

// ---------- Damage and explosions ----------
// The picked building hurt (lightly, badly, burning) and blowing up, and a
// tank blowing up, drawn with the game's own fire and smoke (v2/combat.ts),
// so what shows here is what the game shows. A speed picker slows them down.

let speed = 1;
type Hurt = 'light' | 'damaged' | 'burning' | 'destroyed';
const HURT_HP: Record<Exclude<Hurt, 'destroyed'>, number> = { light: 0.65, damaged: 0.45, burning: 0.15 };
const DESTROY_LOOP = 12; // seconds: burning, the blasts, then the ruin burning
const DESTROY_AT = 2; // when in the loop it goes

function damageFigure(kind: BuildingKind, b: DesignArt, st: BuildingStates, hurt: Hurt, label: string, scale: number): HTMLElement {
  const bb = boundsOf(b.spr);
  const big = hurt === 'destroyed';
  const side = big ? 76 : PAD + 6;
  const room = big ? 170 : 70;
  const w = Math.ceil(bb.x1 - bb.x0 + side * 2);
  const h = Math.ceil(bb.y1 - bb.y0 + room + (big ? 18 : PAD));
  const cv = document.createElement('canvas');
  cv.width = w * ART;
  cv.height = h * ART;
  cv.style.width = `${w * scale}px`;
  const s = new Stage(cv, grass(w, h, 7), side + b.spr.cx - bb.x0, room + b.spr.cy - bb.y0);
  s.slow = true;
  s.t = 0;
  const fx = (s.fx = new Fx());
  const spots = () => st.damaged.fx.map((p) => s.at(p.x, p.y, p.z));
  const power = kind === 'power';
  const ruin = st.ruin;
  let last = 0;
  s.draws.push((s, t, dt) => {
    if (hurt !== 'destroyed') {
      const hp = HURT_HP[hurt];
      s.blit(hp <= 0.5 ? st.damaged.spr : b.spr, 0, 0);
      fx.buildingDamage(hp, spots(), dt);
      return;
    }
    const k = t % DESTROY_LOOP;
    if (k < last) fx.clear();
    const was = last;
    last = k;
    if (k < DESTROY_AT + BIG_BANG) {
      // burning, then the blasts going off across it
      s.blit(st.damaged.spr, 0, 0);
      if (k < DESTROY_AT) fx.buildingDamage(0.15, spots(), dt);
      else if (was < DESTROY_AT) razeLead(fx, (u, v, z) => s.at(u, v, z), b.rx, b.ry, power);
      return;
    }
    if (was < DESTROY_AT + BIG_BANG) {
      // the big bang
      const [sx, sy] = s.at(0, 0, 0);
      const [ox, oy] = s.at(0, 0, 10);
      fx.collapse(st.damaged.spr, sx, sy, ox, oy, b.rx + b.ry, (b.rx + b.ry) * 0.5, power ? 2.2 : 1);
    }
    s.blit(ruin.spr, 0, 0);
    for (const p of ruin.fx)
      if (Math.random() < dt * 3.5) {
        const [x, y] = s.at(p.x, p.y, p.z + 1);
        fx.smoke(x, y, true, 2.6 + Math.random());
      }
  });
  addStage(s);
  return captioned(cv, label);
}

// A vehicle, hurt and then blowing up, over and over: it smokes and throws
// off the odd ember, goes up (sized to it, as in the game), and its wreck
// smokes where it stood.
const TANK_LOOP = 8;
const TANK_AT = 2;
type Veh = { kind: UnitKind; name: string; z: number; alt?: number; parts: (art: V2FactionArt, a: number) => [StackSprite, number, number, number][] };
const tankParts = (hull: (a: V2FactionArt) => StackSprite[], top: (a: V2FactionArt) => StackSprite[]) => (art: V2FactionArt, a: number): [StackSprite, number, number, number][] => [
  [hull(art)[dirIndex(a, DIRS)], 0, 0, 0],
  [top(art)[dirIndex(a, DIRS)], -Math.cos(a) * 1.2, -Math.sin(a) * 1.2, 0],
];
const one = (pick: (a: V2FactionArt) => StackSprite[], z = 0) => (art: V2FactionArt, a: number): [StackSprite, number, number, number][] => [[pick(art)[dirIndex(a, DIRS)], 0, 0, z]];
const VEHICLES: Veh[] = [
  { kind: 'heavy', name: 'Heavy tank', z: 9, parts: tankParts((a) => a.heavyTank, (a) => a.heavyTurret) },
  { kind: 'light', name: 'Light tank', z: 7, parts: tankParts((a) => a.lightTank, (a) => a.lightTurret) },
  { kind: 'buggy', name: 'Buggy', z: 5, parts: one((a) => a.buggy) },
  { kind: 'apc', name: 'APC', z: 7, parts: one((a) => a.apc) },
  { kind: 'hauler', name: 'Ore hauler', z: 9, parts: one((a) => a.hauler) },
  { kind: 'mcv', name: 'MCV', z: 12, parts: one((a) => a.mcv) },
  { kind: 'heli', name: 'Helicopter', z: 4, alt: HELI_ALT, parts: one((a) => a.heli, HELI_ALT) },
  { kind: 'inf', name: 'Rifleman', z: 4, parts: (art, a) => [[art.infantry[0][dirIndex(a, 16)], 0, 0, 0]] },
];
let vehPick = 0;
function tankFigure(veh: Veh, label: string, scale: number): HTMLElement {
  const w = 150;
  const h = 130;
  const cv = document.createElement('canvas');
  cv.width = w * ART;
  cv.height = h * ART;
  cv.style.width = `${w * scale}px`;
  const s = new Stage(cv, grass(w, h, 9), 75, 98);
  s.slow = true;
  s.t = 0;
  const fx = (s.fx = new Fx());
  const art = ex.arts[0];
  const a = Math.PI * 0.6;
  const r = BOOM[veh.kind] ?? 6;
  const alt = veh.alt ?? 0;
  // where the wreck smoulders, as the game spreads it (x, y, height, how long)
  const fw = 1.5 + r * 0.3;
  const flames: [number, number, number, number][] = [];
  for (let i = 0, n = 2 + Math.round(r / 4); i < n; i++) {
    const an = Math.random() * Math.PI * 2;
    const d = i ? Math.sqrt(Math.random()) * fw : 0;
    flames.push([Math.cos(an) * d, Math.sin(an) * d, (i ? 3 + Math.random() * 2 : 5) + r * 0.12, BURN_WRECK * (i ? 0.5 + Math.random() * 0.5 : 1)]);
  }
  flames.sort((p, q) => p[0] + p[1] - q[0] - q[1]);
  let last = 0;
  s.draws.push((s, t, dt) => {
    const k = t % TANK_LOOP;
    if (k < last) fx.clear();
    const was = last;
    last = k;
    const c = s.c;
    if (k < TANK_AT) {
      for (const [spr, u, v, z] of veh.parts(art, a)) s.blit(spr, u, v, z);
      const [x, y] = s.at(0, 0, alt + veh.z);
      if (!isFoot(veh.kind)) fx.damageSmoke(0.2, x, y, dt);
      return;
    }
    if (was < TANK_AT) {
      const [x, y] = s.at(0, 0, alt + veh.z * 0.5);
      fx.wreck(veh.kind, veh.parts(art, a).map(([spr, u, v, z]) => [spr, ...s.at(u, v, z)]), x, y, s.at(0, 0, 0)[1]);
    }
    // (a soldier leaves no wreck: it just falls over)
    if (isFoot(veh.kind)) return;
    const since = k - TANK_AT;
    const [gx, gy] = s.at(0, 0, 0);
    c.fillStyle = 'rgba(20,16,12,0.45)';
    c.beginPath();
    c.ellipse(gx, gy, fw * 1.7 + 1.5, fw * 0.85 + 0.8, 0, 0, Math.PI * 2);
    c.fill();
    for (const [dx, dy, fh, end] of flames) {
      const q = 1 - since / end;
      if (q <= 0) continue;
      // (the wreck only smokes, as in the game)
      if (Math.random() < dt * 3 * q) {
        const [sx, sy] = s.at(dx, dy, fh * 0.4);
        fx.smoke(sx, sy, true, 1.2 + fh * 0.3 * q);
      }
    }
  });
  addStage(s);
  return captioned(cv, label);
}

function captioned(cv: HTMLCanvasElement, label: string): HTMLElement {
  const fig = document.createElement('figure');
  fig.append(cv);
  const cap = document.createElement('figcaption');
  cap.textContent = label;
  fig.append(cap);
  return fig;
}

function damageRow(kind: BuildingKind, b: DesignArt, scale: number): HTMLElement[] {
  const st = makeBuildingStates(kind, factionOf(kind === 'derrick' ? NEUTRAL_F : 0));
  const head = document.createElement('div');
  head.className = 'head';
  const p = document.createElement('p');
  p.textContent = 'Hurt: smoke and rising embers from three quarters health, thick smoke and showers of embers from half. Destroyed: one massive fireball swallows it, with embers arcing out and landing round it, small black fragments and a column of smoke. Vehicles go up the same way, sized to each, and every building does too; soldiers fall over flat and fade out.';
  const sp = document.createElement('label');
  sp.className = 'pick';
  sp.textContent = 'Speed ';
  const sel = document.createElement('select');
  for (const [v, t] of [
    [1, 'Normal'],
    [0.5, 'Half'],
    [0.25, 'Quarter'],
    [0.1, 'Tenth'],
  ] as const) {
    const o = document.createElement('option');
    o.value = String(v);
    o.textContent = t;
    sel.append(o);
  }
  sel.value = String(speed);
  sel.addEventListener('change', () => {
    speed = Number(sel.value);
    // start them all over, to watch from the beginning
    for (const s of stages)
      if (s.slow) {
        s.t = 0;
        s.fx?.clear();
      }
  });
  sp.append(sel);
  head.append(p, sp);
  const strip = document.createElement('div');
  strip.className = 'strip';
  strip.append(
    damageFigure(kind, b, st, 'light', 'Light damage', scale),
    damageFigure(kind, b, st, 'damaged', 'Damaged', scale),
    damageFigure(kind, b, st, 'burning', 'Burning', scale),
  );
  const strip2 = document.createElement('div');
  strip2.className = 'strip';
  strip2.append(damageFigure(kind, b, st, 'destroyed', 'Destroyed (loops)', scale), tankFigure(VEHICLES[vehPick], 'Unit destroyed (loops)', scale));
  // which vehicle blows up
  const vp = document.createElement('label');
  vp.className = 'pick';
  vp.textContent = ' Unit ';
  const vs = document.createElement('select');
  VEHICLES.forEach((v, i) => {
    const o = document.createElement('option');
    o.value = String(i);
    o.textContent = v.name;
    vs.append(o);
  });
  vs.value = String(vehPick);
  vs.addEventListener('change', () => {
    vehPick = Number(vs.value);
    const old = strip2.lastElementChild!;
    const cv = old.querySelector('canvas');
    clearStage(cv);
    old.replaceWith(tankFigure(VEHICLES[vehPick], 'Unit destroyed (loops)', scale));
  });
  vp.append(vs);
  head.append(vp);
  return [head, strip, strip2];
}

// ---------- The page ----------

const status = document.querySelector<HTMLParagraphElement>('#status')!;
const pick = document.querySelector<HTMLSelectElement>('#pick')!;
const focus = document.querySelector<HTMLElement>('#focus')!;
const damage = document.querySelector<HTMLElement>('#damage')!;
const sceneOld = document.querySelector<HTMLElement>('#sceneOld')!;
const sceneNew = document.querySelector<HTMLElement>('#sceneNew')!;
const later = () => new Promise<void>((r) => setTimeout(r, 0));
const big = () => (window.matchMedia('(min-width: 900px)').matches ? 3 : 2);

let ex: Extras;
// each building as the game draws it now, in your color (the derrick nobody's)
const current = new Map<string, DesignArt>();
const currentOf = (kind: BuildingKind, fi = kind === 'derrick' ? NEUTRAL_F : 0) => {
  const key = `${kind}:${fi}`;
  let b = current.get(key);
  if (!b) current.set(key, (b = makeBuildingParts(kind, factionOf(fi))));
  return b;
};
const designOf = (kind: BuildingKind) => BUILDING_DESIGNS.find((d) => d.kind === kind);

// One building: beside a new design for it and in a base twice (now, and
// with the design) when there is one; otherwise as it is now, in your color
// and the enemy's, and in a base.
async function show(kind: BuildingKind): Promise<void> {
  const d = designOf(kind);
  status.hidden = false;
  status.textContent = 'Drawing…';
  clearStages();
  focus.replaceChildren();
  damage.replaceChildren();
  sceneOld.replaceChildren();
  sceneNew.replaceChildren();
  await later();
  const head = document.createElement('div');
  head.className = 'head';
  const h3 = document.createElement('h3');
  h3.textContent = d ? `${nameOf(kind)}: ${d.name}` : nameOf(kind);
  const p = document.createElement('p');
  p.textContent = d ? d.note : 'No new design on the table for this one: this is how the game draws it now.';
  head.append(h3, p);
  const strip = document.createElement('div');
  strip.className = 'strip';
  const neu = d ? makeBuildingDesign(d, FACTIONS[0]) : null;
  if (d && neu)
    strip.append(
      figure(kind, currentOf(kind), 0, 'Current', 5, big()),
      figure(kind, neu, 0, 'New', 5, big()),
      figure(kind, makeBuildingDesign(d, FACTIONS[1]), 1, 'New, enemy', 5, big()),
    );
  else if (kind === 'derrick') strip.append(figure(kind, currentOf(kind), NEUTRAL_F, 'Nobody’s', 5, big()), figure(kind, currentOf(kind, 1), 1, 'Captured', 5, big()));
  else strip.append(figure(kind, currentOf(kind), 0, 'Yours', 5, big()), figure(kind, currentOf(kind, 1), 1, 'Enemy', 5, big()));
  focus.append(head, strip);
  // hurt and blowing up (as the game draws it now)
  await later();
  damage.append(...damageRow(kind, currentOf(kind), big()));
  // and in a base, as it would stand in the game
  sceneOld.replaceChildren(baseScene(kind, currentOf(kind, 0), neu ? 'Current' : 'In a base'));
  if (neu) {
    await later();
    sceneNew.replaceChildren(baseScene(kind, neu, 'New design'));
  }
  status.hidden = true;
}

async function main(): Promise<void> {
  await later(); // let "Drawing…" show first
  ex = { arts: FACTIONS.slice(0, 2).map(makeFactionArt), dish: makeDish() };
  // every building, the ones with a new design on the table first
  const order = [...BUILDINGS].sort((a, b) => Number(!designOf(a.kind)) - Number(!designOf(b.kind)));
  for (const b of order) {
    const o = document.createElement('option');
    o.value = b.kind;
    o.textContent = designOf(b.kind) ? `${b.name} (new design)` : b.name;
    pick.append(o);
  }
  const want = new URLSearchParams(location.search).get('b');
  const first = (order.find((b) => b.kind === want) ?? order[0]).kind;
  pick.value = first;
  pick.addEventListener('change', () => {
    const kind = pick.value as BuildingKind;
    history.replaceState(null, '', `?b=${kind}`);
    void show(kind);
  });
  await show(first);
}

main();
