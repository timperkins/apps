import { write } from '../../../shared/icons';
import {
  BOMB_R,
  BOMB_WARN,
  BUSH_REACH,
  CARRY_VINE,
  CARRY_WOOD,
  COUNTDOWN,
  DOCK,
  DOCK_REACH,
  GAME_LEN,
  GEYSER_R,
  ISLE,
  geyserAt,
  GRASS_R,
  ISLAND_R,
  SHELTER_COST,
  SHELTER_R,
  SPAWN,
  TREE_REACH,
  VOLC_R,
  canBuildAt,
  inLava,
  inShelter,
  lavaEdge,
  lavaR,
  rng,
  type Action,
  type IslandState,
  type Layout,
} from './world';
import { sfx } from './audio';
import { weather } from '../../../shared/levels';
import { boulder, crown, fillOf, finish, glow as light, person, puff, shadow } from '../../../shared/real';

// One game on the island: your islander (moved here), everyone else's (as their devices report
// them), and drawing it all.

const R = 16; // islander radius
const SPEED = 210;
const KNOCK_TIME = 2.4;
const CHOP_EVERY = 0.42;

export interface Player {
  id: number;
  name: string;
  color: string;
}

/** 0 on the island, 1 knocked down, 2 on the raft, 3 left. */
export type Status = 0 | 1 | 2 | 3;

interface Other extends Player {
  x: number;
  y: number;
  tx: number;
  ty: number;
  face: number;
  status: Status;
  seen: boolean;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  color: string;
  size: number;
  grav: number;
}

// ---- input ----

const keys = new Set<string>();
const stick = { x: 0, y: 0 };
let actHeld = false;
let actEdge = false;
let buildEdge = false;
addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.code === 'Space' || e.code === 'Enter') {
    if (!keys.has(e.code)) actEdge = true;
    e.preventDefault();
  }
  if (e.code === 'KeyB' && !keys.has(e.code)) buildEdge = true;
  if (e.code.startsWith('Arrow')) e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

/** Hooks up the joystick zone, the action button (hold) and the build button (tap). */
export function bindTouch(zone: HTMLElement, base: HTMLElement, knob: HTMLElement, act: HTMLElement, build: HTMLElement) {
  let pid = -1,
    ox = 0,
    oy = 0;
  const MAXD = 48;
  const place = (x: number, y: number) => {
    base.style.left = x + 'px';
    base.style.top = y + 'px';
  };
  const reset = () => {
    pid = -1;
    stick.x = stick.y = 0;
    knob.style.transform = '';
    base.classList.remove('on');
    base.style.left = base.style.top = '';
  };
  zone.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (pid >= 0) return;
    pid = e.pointerId;
    zone.setPointerCapture?.(e.pointerId);
    ox = e.clientX;
    oy = e.clientY;
    place(ox, oy);
    base.classList.add('on');
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== pid) return;
    let dx = e.clientX - ox,
      dy = e.clientY - oy;
    const d = Math.hypot(dx, dy);
    if (d > MAXD) {
      dx *= MAXD / d;
      dy *= MAXD / d;
    }
    stick.x = dx / MAXD;
    stick.y = dy / MAXD;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    zone.addEventListener(ev, e => {
      if (e.pointerId === pid) reset();
    });
  zone.addEventListener('contextmenu', e => e.preventDefault());

  act.addEventListener('pointerdown', e => {
    e.preventDefault();
    act.setPointerCapture?.(e.pointerId);
    if (!actHeld) actEdge = true;
    actHeld = true;
    act.classList.add('down');
  });
  const off = () => {
    actHeld = false;
    act.classList.remove('down');
  };
  act.addEventListener('pointerup', off);
  act.addEventListener('pointercancel', off);
  act.addEventListener('lostpointercapture', off);
  act.addEventListener('contextmenu', e => e.preventDefault());
  build.addEventListener('pointerdown', e => {
    e.preventDefault();
    buildEdge = true;
  });
}

function moveDir() {
  let x = stick.x,
    y = stick.y;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) x -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) x += 1;
  if (keys.has('ArrowUp') || keys.has('KeyW')) y -= 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) y += 1;
  const d = Math.hypot(x, y);
  return d > 1 ? { x: x / d, y: y / d } : { x, y };
}
const actDown = () => actHeld || keys.has('Space') || keys.has('Enter');

// ---- the game ----

export interface GameOpts {
  canvas: HTMLCanvasElement;
  layout: Layout;
  me: Player;
  others: Player[];
  /** Wood and vines the raft needs. */
  need: { wood: number; vine: number };
  /** Ask for something (chop, build, ...). The host decides and sends back the new state. */
  onAction: (a: Action) => void;
}

/** What the action button would do right now. */
export interface Context {
  icon: string;
  label: string;
  /** false: the button is shown greyed out with a hint. */
  ok: boolean;
  kind: 'chop' | 'pick' | 'give' | 'board' | 'none';
}

export class Game {
  readonly L: Layout;
  readonly me: Player;
  readonly need: { wood: number; vine: number };
  state: IslandState;
  /** Game time: negative during the countdown, GAME_LEN when the volcano blows. */
  t = -COUNTDOWN;
  x = SPAWN.x;
  y = SPAWN.y;
  face = -Math.PI / 2;
  status: Status = 0;
  ending: null | { kind: 'sail' | 'boom'; at: number } = null;

  private ctx: CanvasRenderingContext2D;
  private canvas: HTMLCanvasElement;
  private others = new Map<number, Other>();
  private onAction: (a: Action) => void;
  private raf = 0;
  private last = 0;
  private knockUntil = 0;
  private respawn = false;
  private chopTimer = 0;
  private walk = 0;
  private shake = 0;
  private parts: Particle[] = [];
  private seenBombs = new Set<string>();
  private lastBeep = 99;
  private grass: [number, number][];
  private waves = rng(7);
  private flash = 0;
  private hint = '';
  private hintUntil = 0;
  private dpr = 1;
  private w = 0;
  private h = 0;
  private scale = 1;
  private onResize = () => this.resize();

  constructor(o: GameOpts) {
    this.canvas = o.canvas;
    this.ctx = o.canvas.getContext('2d')!;
    this.L = o.layout;
    this.me = o.me;
    this.need = o.need;
    this.onAction = o.onAction;
    this.state = {
      trees: o.layout.trees.map(() => 4),
      bushes: o.layout.bushes.map(() => 2),
      shelters: [],
      raftWood: 0,
      raftVine: 0,
      carry: {},
      gave: {},
      aboard: [],
      bombs: [],
    };
    // everyone starts in a row on the beach, in the same order on every device
    const ids = [o.me.id, ...o.others.map(p => p.id)].sort((a, b) => a - b);
    const spawnX = (id: number) => SPAWN.x + (ids.indexOf(id) - (ids.length - 1) / 2) * 44;
    for (const p of o.others)
      this.others.set(p.id, { ...p, x: spawnX(p.id), y: SPAWN.y, tx: spawnX(p.id), ty: SPAWN.y, face: -Math.PI / 2, status: 0, seen: false });
    this.x = spawnX(o.me.id);
    const gr = rng(o.layout.seed ^ 0x5eed);
    const ph = [gr() * 6.28, gr() * 6.28];
    this.grass = Array.from({ length: 96 }, (_, i) => {
      const a = (i / 96) * Math.PI * 2;
      const r = GRASS_R + 18 * Math.sin(5 * a + ph[0]) + 10 * Math.sin(13 * a + ph[1]);
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
  }

  get carry(): [number, number] {
    return this.state.carry[this.me.id] ?? [0, 0];
  }
  get raftDone() {
    return this.state.raftWood >= this.need.wood && this.state.raftVine >= this.need.vine;
  }

  start() {
    addEventListener('resize', this.onResize);
    this.resize();
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.update(dt);
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    removeEventListener('resize', this.onResize);
  }

  private resize() {
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.w = innerWidth;
    this.h = innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    // about 640 world units across the short side of the screen
    this.scale = Math.min(this.w, this.h) / 640;
  }

  // ---- from the network ----

  setState(s: IslandState) {
    const before = this.state;
    this.state = s;
    // new rocks: start their whistle
    for (const b of s.bombs) {
      const k = b.join(',');
      if (!this.seenBombs.has(k)) {
        this.seenBombs.add(k);
        if (Math.hypot(b[0] - this.x, b[1] - this.y) < 500) sfx.whistle();
      }
    }
    if (this.seenBombs.size > 400) this.seenBombs = new Set(s.bombs.map(b => b.join(',')));
    // feedback for what I asked for
    const was = before.carry[this.me.id] ?? [0, 0],
      now = this.carry;
    if (now[0] > was[0] || now[1] > was[1]) this.popText(now[0] > was[0] ? `+1 🪵` : `+1 🌿`);
    if (s.shelters.length > before.shelters.length) sfx.build();
    if (s.raftWood + s.raftVine > before.raftWood + before.raftVine) sfx.give();
    if (!this.raftDone || before.raftWood >= this.need.wood && before.raftVine >= this.need.vine) return;
    sfx.done();
    this.say('The raft is ready! Get on board! 🛶', 4);
  }

  /** Host's clock wins if ours has drifted. */
  syncTime(t: number) {
    if (Math.abs(t - this.t) > 0.25) this.t = t;
  }

  setOther(id: number, x: number, y: number, face: number, status: Status) {
    const o = this.others.get(id);
    if (!o) return;
    o.tx = x;
    o.ty = y;
    o.face = face;
    if (!o.seen) {
      o.x = x;
      o.y = y;
      o.seen = true;
    }
    if (o.status !== 1 && status === 1) this.burst(x, y, '#ffb347', 10);
    o.status = status;
  }

  dropOther(id: number) {
    const o = this.others.get(id);
    if (o) o.status = 3;
  }

  snapshot(): [number, number, number, Status] {
    return [Math.round(this.x), Math.round(this.y), Math.round(this.face * 100) / 100, this.status];
  }

  where(id: number): { x: number; y: number } | null {
    if (id === this.me.id) return this.status === 0 ? { x: this.x, y: this.y } : null;
    const o = this.others.get(id);
    return o && o.status === 0 ? { x: o.tx, y: o.ty } : null;
  }

  endWith(kind: 'sail' | 'boom') {
    if (this.ending) return;
    this.ending = { kind, at: this.t };
    if (kind === 'boom') {
      sfx.boom();
      this.flash = 1;
      this.shake = 30;
    } else sfx.sail();
  }

  say(text: string, secs = 2.5) {
    this.hint = text;
    this.hintUntil = this.t + secs;
  }

  // ---- what the button does ----

  private nearest(spots: { x: number; y: number }[], left: number[], reach: number) {
    let best = -1,
      bd = reach;
    spots.forEach((p, i) => {
      if (left[i] <= 0 || inLava(this.L, p.x, p.y, this.t)) return;
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best;
  }

  context(): Context {
    if (this.status !== 0 || this.t < 0 || this.ending) return { icon: '✋', label: '', ok: false, kind: 'none' };
    const [wood, vine] = this.carry;
    if (Math.hypot(this.x - DOCK.x, this.y - DOCK.y) < DOCK_REACH) {
      if (this.raftDone) return { icon: '⛵', label: 'Get on!', ok: true, kind: 'board' };
      if (wood || vine) return { icon: '🛶', label: 'Add to raft', ok: true, kind: 'give' };
      return { icon: '🛶', label: 'Bring 🪵 🌿', ok: false, kind: 'none' };
    }
    const tree = this.nearest(this.L.trees, this.state.trees, TREE_REACH);
    if (tree >= 0) return wood >= CARRY_WOOD ? { icon: '🪵', label: 'Arms full!', ok: false, kind: 'none' } : { icon: '🪓', label: 'Chop', ok: true, kind: 'chop' };
    const bush = this.nearest(this.L.bushes, this.state.bushes, BUSH_REACH);
    if (bush >= 0) return vine >= CARRY_VINE ? { icon: '🌿', label: 'Arms full!', ok: false, kind: 'none' } : { icon: '🌿', label: 'Pick vine', ok: true, kind: 'pick' };
    return { icon: '✋', label: '', ok: false, kind: 'none' };
  }

  canBuild() {
    return (
      this.status === 0 &&
      this.t >= 0 &&
      !this.ending &&
      this.carry[0] >= SHELTER_COST &&
      canBuildAt(this.L, this.state.shelters, this.x, this.y, this.t)
    );
  }

  // ---- update ----

  private update(dt: number) {
    const prevT = this.t;
    if (!this.ending || this.t < this.ending.at + 6) this.t += dt;
    const t = this.t;
    // countdown beeps
    if (t < 0 && Math.ceil(t) !== Math.ceil(prevT)) sfx.beep(false);
    if (prevT < 0 && t >= 0) {
      sfx.beep(true);
      this.say('Chop trees 🌳 and bring wood to the raft 🛶!', 4);
    }
    // the last 10 seconds
    const left = GAME_LEN - t;
    if (!this.ending && left <= 10 && left > 0 && Math.ceil(left) !== this.lastBeep) {
      this.lastBeep = Math.ceil(left);
      sfx.rumble();
      this.shake = Math.max(this.shake, 6);
    }
    if (!this.ending && [60, 30].some(s => prevT < GAME_LEN - s && t >= GAME_LEN - s)) {
      sfx.rumble();
      this.shake = 12;
      this.say(left > 45 ? 'One minute until the volcano blows! 🌋' : '30 seconds! Get to the raft! 🌋', 3);
    }

    const busy = t < 0 || !!this.ending;
    if (this.status === 1 && t >= this.knockUntil) {
      this.status = 0;
      if (this.respawn) {
        this.x = SPAWN.x + (Math.random() - 0.5) * 80;
        this.y = SPAWN.y;
        this.respawn = false;
      }
    }
    if (this.state.aboard.includes(this.me.id) && this.status !== 2) {
      this.status = 2;
      sfx.give();
    }

    if (this.status === 0 && !busy) {
      const d = moveDir();
      const mag = Math.hypot(d.x, d.y);
      if (mag > 0.1) {
        this.face = Math.atan2(d.y, d.x);
        this.walk += dt * 10 * mag;
      }
      this.x += d.x * SPEED * dt;
      this.y += d.y * SPEED * dt;
      // bump around tree trunks and rocks
      for (const p of [...this.L.trees, ...this.L.rocks]) {
        const dx = this.x - p.x,
          dy = this.y - p.y,
          dd = Math.hypot(dx, dy),
          min = R + 14 * p.s;
        if (dd < min && dd > 0.01) {
          this.x = p.x + (dx / dd) * min;
          this.y = p.y + (dy / dd) * min;
        }
      }
      // stay on the island (you can stand on the dock)
      const r = Math.hypot(this.x, this.y);
      const onDock = Math.abs(this.x - DOCK.x) < 34 && this.y > DOCK.y - 40 && this.y < DOCK.y + 70;
      if (!onDock && r > ISLAND_R - R) {
        this.x *= (ISLAND_R - R) / r;
        this.y *= (ISLAND_R - R) / r;
      }
      if (onDock) this.y = Math.min(this.y, DOCK.y + 70);
      // lava!
      if (inLava(this.L, this.x, this.y, t)) {
        this.knock(true);
        this.say('Too hot! 🔥 You ran back to the beach.', 2.5);
      }
    }
    // geysers
    if (this.status === 0 && !busy)
      for (const [i, g] of this.L.geysers.entries()) {
        const k = geyserAt(i, t);
        if (k === null || k < 0 || Math.hypot(g.x - this.x, g.y - this.y) > GEYSER_R || inLava(this.L, g.x, g.y, t)) continue;
        this.knock(false);
        this.say('Hot steam! 💨 Watch for the bubbles.', 2.5);
        break;
      }
    // rocks landing
    for (const b of this.state.bombs) {
      const k = 'hit' + b.join(',');
      if (t >= b[2] && t < b[2] + 0.5 && !this.seenBombs.has(k)) {
        this.seenBombs.add(k);
        const d = Math.hypot(b[0] - this.x, b[1] - this.y);
        this.burst(b[0], b[1], '#ff7a1a', 18);
        this.burst(b[0], b[1], '#4a3a35', 10);
        if (d < 600) {
          sfx.thud(Math.max(0.15, 1 - d / 600));
          this.shake = Math.max(this.shake, 10 * (1 - d / 600));
        }
        if (this.status === 0 && !busy && d < BOMB_R + R * 0.5) {
          if (this.liveShelter(this.x, this.y)) this.say('Your shelter kept you safe! 🏠', 2);
          else {
            this.knock(false);
            this.say(this.carry[0] || this.carry[1] ? 'Bonk! A lava rock! You dropped what you had.' : 'Bonk! A lava rock!', 2.5);
          }
        }
      }
    }
    // the action button
    const ctx = this.context();
    if (actEdge && ctx.ok && (ctx.kind === 'give' || ctx.kind === 'board')) this.onAction({ a: ctx.kind });
    if (actDown() && ctx.ok && (ctx.kind === 'chop' || ctx.kind === 'pick')) {
      this.chopTimer -= dt;
      if (actEdge || this.chopTimer <= 0) {
        this.chopTimer = CHOP_EVERY;
        if (ctx.kind === 'chop') {
          const i = this.nearest(this.L.trees, this.state.trees, TREE_REACH);
          this.onAction({ a: 'chop', i });
          sfx.chop();
          const p = this.L.trees[i];
          this.burst(p.x, p.y, '#c8955a', 5);
        } else {
          const i = this.nearest(this.L.bushes, this.state.bushes, BUSH_REACH);
          this.onAction({ a: 'pick', i });
          sfx.pick();
          const p = this.L.bushes[i];
          this.burst(p.x, p.y, '#6ad04a', 5);
        }
      }
    } else this.chopTimer = 0;
    actEdge = false;
    if (buildEdge) {
      if (this.canBuild()) this.onAction({ a: 'build', x: this.x, y: this.y });
      else if (this.status === 0 && !busy)
        this.say(this.carry[0] < SHELTER_COST ? `A shelter takes ${SHELTER_COST} 🪵` : 'Can’t build here. Try a clear spot on the grass.', 2);
    }
    buildEdge = false;

    // everyone else glides to where they were last seen
    for (const o of this.others.values()) {
      const k = Math.min(1, dt * 12);
      const moved = Math.hypot(o.tx - o.x, o.ty - o.y);
      o.x += (o.tx - o.x) * k;
      o.y += (o.ty - o.y) * k;
      if (moved > 2) (o as Other & { walk?: number }).walk = ((o as Other & { walk?: number }).walk ?? 0) + dt * 10;
    }
    // smoke from the crater, ash near the end
    const hot = Math.max(0, t / GAME_LEN);
    if (Math.random() < dt * (6 + hot * 20)) {
      this.parts.push({
        x: (Math.random() - 0.5) * 40,
        y: (Math.random() - 0.5) * 40,
        z: 40,
        vx: 15 + Math.random() * 20,
        vy: -10 + Math.random() * 10,
        vz: 40 + Math.random() * 30,
        life: 0,
        max: 4 + Math.random() * 2,
        color: 'smoke',
        size: 22 + Math.random() * 18,
        grav: 0,
      });
    }
    if (hot > 0.4 && Math.random() < dt * hot * 30) {
      const a = Math.random() * 6.28;
      this.parts.push({
        x: Math.cos(a) * 30,
        y: Math.sin(a) * 30,
        z: 60,
        vx: Math.cos(a) * (80 + Math.random() * 120),
        vy: Math.sin(a) * (80 + Math.random() * 120),
        vz: 260 + Math.random() * 200,
        life: 0,
        max: 2,
        color: Math.random() < 0.5 ? '#ffb030' : '#ff4a10',
        size: 5 + Math.random() * 5,
        grav: 500,
      });
    }
    for (const p of this.parts) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vz -= p.grav * dt;
      p.z = Math.max(0, p.z + p.vz * dt);
    }
    this.parts = this.parts.filter(p => p.life < p.max);
    if (this.parts.length > 500) this.parts.splice(0, this.parts.length - 500);
    this.shake = Math.max(0, this.shake - dt * 25);
    this.flash = Math.max(0, this.flash - dt * 0.6);
  }

  private liveShelter(x: number, y: number) {
    return inShelter(
      this.state.shelters.filter(([sx, sy]) => !inLava(this.L, sx, sy, this.t)),
      x,
      y,
    );
  }

  private knock(toBeach: boolean) {
    this.status = 1;
    this.knockUntil = this.t + KNOCK_TIME;
    this.respawn = toBeach;
    this.shake = Math.max(this.shake, 12);
    sfx.ouch();
    this.burst(this.x, this.y, '#ffd23f', 8);
    this.onAction({ a: 'hit' });
  }

  private popText(text: string) {
    this.parts.push({ x: this.x, y: this.y - 30, z: 0, vx: 0, vy: -40, vz: 0, life: 0, max: 0.9, color: 'text:' + text, size: 18, grav: 0 });
  }

  private burst(x: number, y: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28,
        s = 40 + Math.random() * 120;
      this.parts.push({
        x,
        y,
        z: 5,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        vz: 120 + Math.random() * 160,
        life: 0,
        max: 0.6 + Math.random() * 0.5,
        color,
        size: 3 + Math.random() * 4,
        grav: 600,
      });
    }
  }

  // ---- drawing ----

  /** Where the camera looks: you, or the raft once you're on it. */
  private camera() {
    if (this.status === 2) {
      const r = this.raftPos();
      return { x: r.x, y: r.y - 120 };
    }
    return { x: this.x, y: this.y };
  }

  private raftPos() {
    let y = DOCK.y + 110;
    if (this.ending && this.state.aboard.length) {
      const k = Math.max(0, this.t - this.ending.at);
      y += k * k * 40;
    }
    return { x: DOCK.x + 70, y };
  }

  private draw() {
    const c = this.ctx,
      t = this.t;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const cam = this.camera();
    const sh = this.shake;
    const sx = (Math.random() - 0.5) * sh,
      sy = (Math.random() - 0.5) * sh;
    c.save();
    c.translate(this.w / 2 + sx, this.h / 2 + sy);
    c.scale(this.scale, this.scale);
    c.translate(-cam.x, -cam.y);
    const now = performance.now() / 1000;

    // sea
    c.fillStyle = '#123f52';
    const vw = this.w / this.scale / 2 + 40,
      vh = this.h / this.scale / 2 + 40;
    c.fillRect(cam.x - vw, cam.y - vh, vw * 2, vh * 2);
    // shallow water and waves
    const shoal = c.createRadialGradient(0, 0, ISLAND_R - 20, 0, 0, ISLAND_R + 420);
    shoal.addColorStop(0, '#9ac9b8');
    shoal.addColorStop(0.12, '#4e9c9c');
    shoal.addColorStop(0.4, '#23657a');
    shoal.addColorStop(1, 'rgba(18,63,82,0)');
    c.fillStyle = shoal;
    c.fillRect(cam.x - vw, cam.y - vh, vw * 2, vh * 2);
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(0, 0, ISLAND_R + 14 + Math.sin(now * 1.7) * 7, 0, Math.PI * 2);
    c.stroke();
    // a few wave dashes out at sea
    this.waves = rng(7);
    c.strokeStyle = 'rgba(255,255,255,0.25)';
    c.lineWidth = 3;
    for (let i = 0; i < 90; i++) {
      const a = this.waves() * 6.28,
        d = ISLAND_R + 120 + this.waves() * 900;
      const x = Math.cos(a) * d + Math.sin(now + i) * 10,
        y = Math.sin(a) * d;
      if (Math.abs(x - cam.x) > vw || Math.abs(y - cam.y) > vh) continue;
      c.beginPath();
      c.moveTo(x - 14, y);
      c.quadraticCurveTo(x, y - 7, x + 14, y);
      c.stroke();
    }
    // sand
    c.fillStyle = fillOf(c, 'sand', 0, 0, 200);
    c.beginPath();
    c.arc(0, 0, ISLAND_R, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(92,66,36,0.35)';
    c.lineWidth = 26 + Math.sin(now * 1.7) * 6;
    c.beginPath();
    c.arc(0, 0, ISLAND_R - 12, 0, Math.PI * 2);
    c.stroke();
    // grass
    c.fillStyle = fillOf(c, 'grass', 0, 0, 150);
    c.beginPath();
    this.grass.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(150,140,80,0.35)';
    c.lineWidth = 22;
    c.stroke();
    const jungle = c.createRadialGradient(0, 0, 260, 0, 0, 620);
    jungle.addColorStop(0, 'rgba(14,28,8,0.6)');
    jungle.addColorStop(1, 'rgba(14,28,8,0)');
    c.fillStyle = jungle;
    c.beginPath();
    c.arc(0, 0, 620, 0, Math.PI * 2);
    c.fill();
    // volcano slopes
    const slope = c.createRadialGradient(0, 0, 40, 0, 0, 300);
    slope.addColorStop(0, 'rgba(255,120,40,0.35)');
    slope.addColorStop(0.4, 'rgba(20,12,8,0.35)');
    slope.addColorStop(1, 'rgba(20,12,8,0)');
    c.fillStyle = fillOf(c, 'rock', 0, 0, 190, '#8a6a58');
    c.beginPath();
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      const d = 252 + Math.sin(a * 7) * 14 + Math.sin(a * 17 + 2) * 10 + Math.sin(a * 31) * 5;
      c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    c.fill();
    c.fillStyle = slope;
    c.beginPath();
    c.arc(0, 0, 300, 0, Math.PI * 2);
    c.fill();

    // rocks
    for (const r of this.L.rocks) {
      boulder(c, r.x, r.y, 21 * r.s, 17 * r.s, r.x + r.y);
    }

    // lava flowing out
    this.drawLava(now);

    // the crater
    c.fillStyle = fillOf(c, 'lava', 0, 0, 120);
    c.beginPath();
    c.arc(0, 0, VOLC_R - 30, 0, Math.PI * 2);
    c.fill();
    const glow = c.createRadialGradient(0, 0, 5, 0, 0, 70);
    glow.addColorStop(0, '#fff2a0');
    glow.addColorStop(0.4, '#ff8a1a');
    glow.addColorStop(1, '#c02a08');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(0, 0, 58 + Math.sin(now * 3) * 4, 0, Math.PI * 2);
    c.fill();

    light(c, 0, 0, 190 + Math.sin(now * 3) * 12, '#ff6a1a', 0.7);
    for (let i = 0; i < 7; i++) {
      const k = (now * 0.12 + i / 7) % 1;
      puff(c, k * 160 + Math.sin(i * 5) * 20, -k * 260, 40 + k * 110, '#2c2826', 0.55 * (1 - k));
    }

    // dock and raft
    this.drawDock();

    // shelters
    for (const [x, y] of this.state.shelters) this.drawShelter(x, y, inLava(this.L, x, y, t));
    // bushes
    this.L.bushes.forEach((b, i) => this.drawBush(b.x, b.y, b.s, this.state.bushes[i], inLava(this.L, b.x, b.y, t)));

    // geysers: a cracked, wet hole that bubbles before it blows
    for (const [i, g] of this.L.geysers.entries()) {
      if (inLava(this.L, g.x, g.y, t)) continue;
      const k = geyserAt(i, t);
      puff(c, g.x, g.y, GEYSER_R * 1.3, '#c9bda2', 0.75);
      puff(c, g.x, g.y, GEYSER_R * 0.8, '#4b7f86', 0.8);
      c.fillStyle = '#0d1a1d';
      c.beginPath();
      c.ellipse(g.x, g.y, 15, 11, 0, 0, Math.PI * 2);
      c.fill();
      if (k === null) continue;
      if (k < 0) {
        for (let b = 0; b < 5; b++) {
          c.fillStyle = 'rgba(225,245,248,0.8)';
          c.beginPath();
          c.arc(g.x + Math.sin(now * 9 + b * 2) * 11, g.y + Math.cos(now * 7 + b * 3) * 8, 2.5 + (b % 3), 0, Math.PI * 2);
          c.fill();
        }
        c.strokeStyle = `rgba(255,255,255,${0.35 + 0.35 * Math.sin(now * 14)})`;
        c.lineWidth = 3;
        c.beginPath();
        c.arc(g.x, g.y, GEYSER_R, 0, Math.PI * 2);
        c.stroke();
      }
    }

    // rock shadows
    for (const b of this.state.bombs) {
      const left = b[2] - t;
      if (left < 0) continue;
      const k = 1 - left / BOMB_WARN;
      c.fillStyle = `rgba(0,0,0,${0.15 + 0.35 * k})`;
      c.beginPath();
      c.arc(b[0], b[1], BOMB_R * (0.4 + 0.6 * k), 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = `rgba(255,60,20,${0.5 + 0.5 * Math.sin(now * 20)})`;
      c.lineWidth = 4;
      c.beginPath();
      c.arc(b[0], b[1], BOMB_R, 0, Math.PI * 2);
      c.stroke();
    }
    // scorch marks
    for (const b of this.state.bombs) {
      const since = t - b[2];
      if (since < 0 || since > 1.2) continue;
      c.fillStyle = `rgba(255,120,20,${0.8 * (1 - since / 1.2)})`;
      c.beginPath();
      c.arc(b[0], b[1], BOMB_R * (0.6 + since), 0, Math.PI * 2);
      c.fill();
    }

    // players (sorted by y so lower ones draw on top), and trees
    type D = { y: number; draw: () => void };
    const ds: D[] = [];
    this.L.trees.forEach((p, i) => {
      const left = this.state.trees[i];
      const burnt = inLava(this.L, p.x, p.y, t);
      ds.push({ y: p.y, draw: () => this.drawTree(p.x, p.y, p.s, left, burnt, now + i) });
    });
    const raft = this.raftPos();
    const seat = (id: number) => {
      const i = this.state.aboard.indexOf(id);
      return { x: raft.x - 45 + (i % 4) * 30, y: raft.y - 12 + Math.floor(i / 4) * 26 };
    };
    for (const o of this.others.values()) {
      if (o.status === 3 || !o.seen) continue;
      const aboard = this.state.aboard.includes(o.id);
      const p = aboard ? seat(o.id) : o;
      ds.push({
        y: p.y,
        draw: () => this.drawGuy(p.x, p.y, o.color, o.name, aboard ? Math.PI / 2 : o.face, o.status, (o as Other & { walk?: number }).walk ?? 0, aboard ? undefined : this.state.carry[o.id], false),
      });
    }
    {
      const aboard = this.status === 2;
      const p = aboard ? seat(this.me.id) : this;
      ds.push({
        y: p.y,
        draw: () => this.drawGuy(p.x, p.y, this.me.color, this.me.name, aboard ? Math.PI / 2 : this.face, this.status, this.walk, aboard ? undefined : this.carry, true),
      });
    }
    ds.sort((a, b) => a.y - b.y);
    for (const d of ds) d.draw();

    for (const [i, g] of this.L.geysers.entries()) {
      const k = geyserAt(i, t);
      if (k === null || k < 0 || inLava(this.L, g.x, g.y, t)) continue;
      const tall = Math.sin(Math.min(1, k * 1.15) * Math.PI) * 170;
      for (let q = 0; q < 9; q++) puff(c, g.x + Math.sin(now * 12 + q * 1.7) * (4 + q * 2.4), g.y - (tall * q) / 8, 20 + q * 5, '#f3fbfd', 0.75 - q * 0.05);
    }

    // falling rocks
    for (const b of this.state.bombs) {
      const left = b[2] - t;
      if (left < 0 || left > BOMB_WARN) continue;
      const h = left * 380;
      c.fillStyle = '#3a2a25';
      c.beginPath();
      c.arc(b[0] + left * 120, b[1] - h, 17, 0, Math.PI * 2);
      c.fill();
      boulder(c, b[0] + left * 120, b[1] - h, 18, 18, b[0], 'lava');
      light(c, b[0] + left * 120, b[1] - h, 60, '#ff7a1a', 0.9);
      c.strokeStyle = 'rgba(255,140,40,0.5)';
      c.lineWidth = 8;
      c.beginPath();
      c.moveTo(b[0] + left * 120, b[1] - h);
      c.lineTo(b[0] + left * 120 + 40, b[1] - h - 60);
      c.stroke();
    }

    // particles
    for (const p of this.parts) {
      const a = 1 - p.life / p.max;
      if (p.color === 'smoke') {
        puff(c, p.x, p.y - p.z, p.size * 2.2 * (1 + p.life * 0.6), '#2f2b2a', 0.7 * a);
      } else if (p.color.startsWith('text:')) {
        c.globalAlpha = a;
        c.font = `bold ${p.size}px system-ui`;
        c.textAlign = 'center';
        c.fillStyle = '#fff';
        c.strokeStyle = 'rgba(0,0,0,0.6)';
        c.lineWidth = 4;
        write(c, p.color.slice(5), p.x, p.y, undefined, 'stroke');
        write(c, p.color.slice(5), p.x, p.y);
        c.globalAlpha = 1;
      } else {
        c.globalAlpha = Math.min(1, a * 1.5);
        c.fillStyle = p.color;
        c.fillRect(p.x - p.size / 2, p.y - p.z - p.size / 2, p.size, p.size);
        c.globalAlpha = 1;
      }
    }

    // the big eruption: lava over everything
    if (this.ending?.kind === 'boom') {
      const k = Math.min(1, (t - this.ending.at) / 2.5);
      c.fillStyle = `rgba(255,70,10,${0.75 * k})`;
      c.beginPath();
      c.arc(0, 0, VOLC_R + (ISLAND_R + 40 - VOLC_R) * k, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();

    finish(c, this.w, this.h, 'rgba(255,196,130,0.18)');
    weather(c, this.w, this.h, now, ISLE.mood, cam.x * this.scale, 0.7);
    // screen-space: arrows, hints, countdown
    this.drawArrows(cam);
    if (this.status === 1) {
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(0, 0, this.w, this.h);
    }
    if (t < 0) this.bigText(String(Math.ceil(-t)), 120);
    else if (t < 0.8) this.bigText('GO!', 110);
    else if (!this.ending && GAME_LEN - t <= 10) this.bigText(String(Math.ceil(GAME_LEN - t)), 90, '#ff5a1a');
    if (this.hint && t < this.hintUntil) this.banner(this.hint);
    if (this.flash > 0) {
      c.fillStyle = `rgba(255,240,200,${this.flash})`;
      c.fillRect(0, 0, this.w, this.h);
    }
  }

  private drawLava(now: number) {
    const c = this.ctx,
      t = this.t;
    if (lavaR(t) <= VOLC_R + 1) return;
    const pts: [number, number][] = [];
    for (let i = 0; i < 140; i++) {
      const a = (i / 140) * Math.PI * 2;
      const r = lavaEdge(this.L, a, t) + Math.sin(a * 23 + now * 2) * 4;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    c.save();
    c.shadowColor = '#ff6a00';
    c.shadowBlur = 25;
    c.fillStyle = '#ff5a12';
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fill();
    c.restore();
    // a darker crust inside with bright cracks
    const R0 = lavaR(t);
    const g = c.createRadialGradient(0, 0, VOLC_R, 0, 0, R0);
    g.addColorStop(0, '#ffcf40');
    g.addColorStop(0.6, '#ff7a12');
    g.addColorStop(1, '#e8400a');
    c.fillStyle = g;
    c.beginPath();
    pts.forEach(([x, y], i) => {
      const k = 0.94;
      if (i) c.lineTo(x * k, y * k);
      else c.moveTo(x * k, y * k);
    });
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(34,14,10,0.82)';
    const cr = rng(this.L.seed ^ 99);
    for (let i = 0; i < 40; i++) {
      const a = cr() * 6.28,
        d = VOLC_R + cr() * (R0 - VOLC_R);
      if (d > lavaEdge(this.L, a, t) - 20) continue;
      c.beginPath();
      c.ellipse(Math.cos(a) * d, Math.sin(a) * d, 18 + cr() * 14, 10 + cr() * 8, a, 0, Math.PI * 2);
      c.fill();
    }
  }

  private drawDock() {
    const c = this.ctx;
    // planks from the sand out over the water
    shadow(c, DOCK.x + 10, DOCK.y + 30, 48, 74, 0.6);
    c.fillStyle = fillOf(c, 'wood', DOCK.x, DOCK.y, 70, '#b09a80');
    c.fillRect(DOCK.x - 30, DOCK.y - 40, 60, 115);
    c.strokeStyle = '#5e3b1f';
    c.lineWidth = 2;
    for (let y = DOCK.y - 40; y < DOCK.y + 75; y += 14) {
      c.beginPath();
      c.moveTo(DOCK.x - 30, y);
      c.lineTo(DOCK.x + 30, y);
      c.stroke();
    }
    // the raft, built up log by log
    const r = this.raftPos();
    const logs = Math.min(10, Math.ceil((this.state.raftWood / this.need.wood) * 10));
    const ready = this.raftDone;
    c.save();
    c.translate(r.x, r.y);
    c.rotate(Math.sin(performance.now() / 700) * 0.03);
    c.strokeStyle = 'rgba(255,255,255,0.5)';
    c.setLineDash([8, 8]);
    c.lineWidth = 2;
    c.strokeRect(-66, -32, 132, 64);
    c.setLineDash([]);
    for (let i = 0; i < logs; i++) {
      const x = -60 + i * 12.4;
      c.fillStyle = fillOf(c, 'bark', x, i * 30, 60);
      c.beginPath();
      c.roundRect(x, -30, 11, 60, 5);
      c.fill();
      const rg = c.createLinearGradient(x, 0, x + 11, 0);
      rg.addColorStop(0, 'rgba(255,220,170,0.35)');
      rg.addColorStop(1, 'rgba(0,0,0,0.6)');
      c.fillStyle = rg;
      c.fill();
    }
    // vine lashings
    const ties = Math.min(this.state.raftVine, this.need.vine);
    c.strokeStyle = '#3f9a2a';
    c.lineWidth = 4;
    for (let i = 0; i < Math.min(2, ties); i++) {
      const y = i ? 18 : -18;
      c.beginPath();
      c.moveTo(-62, y);
      c.lineTo(-62 + 124 * Math.min(1, ties / this.need.vine), y);
      c.stroke();
    }
    if (ready) {
      // mast and sail
      c.fillStyle = '#6b4423';
      c.fillRect(-3, -70, 6, 70);
      c.fillStyle = '#f4efe2';
      c.beginPath();
      c.moveTo(4, -66);
      c.lineTo(48, -30);
      c.lineTo(4, -24);
      c.closePath();
      c.fill();
    }
    c.restore();
    // label
    if (!ready && !this.ending) {
      c.font = 'bold 16px system-ui';
      c.textAlign = 'center';
      c.fillStyle = '#fff';
      c.strokeStyle = 'rgba(0,0,0,0.55)';
      c.lineWidth = 4;
      const s = `RAFT 🪵 ${this.state.raftWood}/${this.need.wood}  🌿 ${this.state.raftVine}/${this.need.vine}`;
      write(c, s, r.x, r.y + 56, undefined, 'stroke');
      write(c, s, r.x, r.y + 56);
    }
  }

  private drawShelter(x: number, y: number, burnt: boolean) {
    const c = this.ctx;
    const mine = !burnt && Math.hypot(this.x - x, this.y - y) < SHELTER_R;
    c.fillStyle = mine ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.12)';
    c.beginPath();
    c.arc(x, y, SHELTER_R, 0, Math.PI * 2);
    c.fill();
    shadow(c, x + 12, y + 20, 48, 16, 0.8);
    c.fillStyle = burnt ? '#2b2220' : fillOf(c, 'grass', x, y, 60, '#b08a50');
    c.beginPath();
    c.moveTo(x - 36, y + 20);
    c.lineTo(x, y - 34);
    c.lineTo(x + 36, y + 20);
    c.closePath();
    c.fill();
    if (!burnt) {
      c.strokeStyle = '#6b4423';
      c.lineWidth = 3;
      for (let i = -2; i <= 2; i++) {
        c.beginPath();
        c.moveTo(x + i * 12, y + 20);
        c.lineTo(x + i * 2, y - 30);
        c.stroke();
      }
      c.fillStyle = '#3b2416';
      c.beginPath();
      c.moveTo(x - 9, y + 20);
      c.lineTo(x, y + 2);
      c.lineTo(x + 9, y + 20);
      c.fill();
    }
  }

  private drawBush(x: number, y: number, s: number, left: number, burnt: boolean) {
    const c = this.ctx;
    if (burnt) {
      c.fillStyle = '#2b2220';
      c.beginPath();
      c.arc(x, y, 12 * s, 0, Math.PI * 2);
      c.fill();
      return;
    }
    crown(c, x, y, 25 * s, x, 82);
    // hanging vines (what you can pick)
    c.strokeStyle = '#9fb45a';
    c.lineWidth = 3;
    for (let i = 0; i < left; i++) {
      c.beginPath();
      c.moveTo(x + (i ? 8 : -8) * s, y - 4);
      c.bezierCurveTo(x + (i ? 18 : -18) * s, y + 6, x + (i ? 4 : -4) * s, y + 12, x + (i ? 14 : -14) * s, y + 20);
      c.stroke();
    }
  }

  private drawTree(x: number, y: number, s: number, left: number, burnt: boolean, seed: number) {
    const c = this.ctx;
    // shadow
    shadow(c, x + 8, y + 8, 26 * s, 14 * s, 0.6);
    if (burnt || left <= 0) {
      c.fillStyle = burnt ? '#1f1a18' : '#8a5a32';
      c.beginPath();
      c.arc(x, y, 12 * s, 0, Math.PI * 2);
      c.fill();
      if (!burnt) {
        c.strokeStyle = '#c8955a';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(x, y, 6 * s, 0, Math.PI * 2);
        c.stroke();
      } else if (Math.sin(seed * 5) > 0) {
        c.fillStyle = '#ff8a1a';
        c.beginPath();
        c.arc(x, y - 8, 5 + Math.sin(seed * 9) * 2, 0, Math.PI * 2);
        c.fill();
      }
      return;
    }
    c.fillStyle = fillOf(c, 'bark', x, y, 50);
    c.fillRect(x - 5 * s, y - 14 * s, 10 * s, 16 * s);
    const big = (0.6 + 0.4 * (left / 4)) * s;
    const sway = Math.sin(seed * 1.3) * 2;
    crown(c, x + sway, y - 30 * s, 34 * big, x);
  }

  private lastWalk = new Map<string, number>();
  private drawGuy(x: number, y: number, color: string, name: string, face: number, status: Status, walk: number, carry: [number, number] | undefined, me: boolean) {
    const c = this.ctx;
    const bob = status === 0 ? Math.abs(Math.sin(walk)) * 3 : 0;
    shadow(c, x + 5, y + R - 2, R * 1.3, R * 0.6, 0.7);
    if (me && status === 0) {
      c.strokeStyle = 'rgba(255,255,255,0.8)';
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(x, y + R - 2, R + 5, R * 0.55 + 3, 0, 0, Math.PI * 2);
      c.stroke();
    }
    const by = y - bob;
    // logs on your back
    if (carry && (carry[0] || carry[1])) {
      for (let i = 0; i < Math.min(CARRY_WOOD, carry[0]); i++) {
        c.fillStyle = i % 2 ? '#a0682f' : '#b5773a';
        c.fillRect(x - 14 + (i % 3) * 9, by - R - 12 - Math.floor(i / 3) * 8, 8, 7);
      }
      for (let i = 0; i < Math.min(CARRY_VINE, carry[1]); i++) {
        c.fillStyle = '#7ccf3a';
        c.beginPath();
        c.arc(x + 16, by - 6 - i * 7, 4, 0, Math.PI * 2);
        c.fill();
      }
    }
    const fx = Math.cos(face);
    const gone = this.lastWalk.get(name) !== walk;
    this.lastWalk.set(name, walk);
    person(
      c,
      x,
      y + R,
      R * 3.5,
      { shirt: color, pants: '#6d5c40', hat: 'safari', head: 1.45 },
      { face: Math.abs(fx) > 0.35 ? Math.sign(fx) : 0, walk, stride: status === 0 && gone ? 0.85 : 0, lean: status === 1 ? Math.sin(performance.now() / 150) * 0.2 : 0 },
    );
    if (status === 1) {
      // dizzy
      c.font = '14px system-ui';
      c.textAlign = 'center';
      const a = performance.now() / 200;
      for (let i = 0; i < 3; i++) write(c, '⭐', x + Math.cos(a + i * 2.1) * 18, by - 20 + Math.sin(a + i * 2.1) * 6);
    }
    c.font = 'bold 13px system-ui';
    c.textAlign = 'center';
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(0,0,0,0.6)';
    c.fillStyle = '#fff';
    const label = me ? name + ' (you)' : name;
    const ly = by - R - 24 - (carry && carry[0] > 3 ? 30 : carry && carry[0] ? 22 : 8);
    write(c, label, x, ly, undefined, 'stroke');
    write(c, label, x, ly);
  }

  /** An arrow at the screen edge pointing to the raft when you're carrying things. */
  private drawArrows(cam: { x: number; y: number }) {
    if (this.status !== 0 || this.ending || this.t < 0) return;
    const [wood, vine] = this.carry;
    const goRaft = wood + vine > 0 && (wood >= CARRY_WOOD || vine >= CARRY_VINE || GAME_LEN - this.t < 40 || this.raftDone) || this.raftDone;
    if (!goRaft) return;
    const dx = (DOCK.x - cam.x) * this.scale,
      dy = (DOCK.y - cam.y) * this.scale;
    const hw = this.w / 2 - 40,
      hh = this.h / 2 - 110;
    if (Math.abs(dx) < hw && Math.abs(dy) < hh) return;
    const k = Math.min(hw / Math.abs(dx || 1), hh / Math.abs(dy || 1));
    const x = this.w / 2 + dx * k,
      y = this.h / 2 + dy * k;
    const a = Math.atan2(dy, dx);
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,0.5)';
    c.beginPath();
    c.arc(0, 0, 26, 0, Math.PI * 2);
    c.fill();
    c.font = '22px system-ui';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    write(c, '🛶', 0, 1);
    c.rotate(a);
    c.fillStyle = '#ffe066';
    c.beginPath();
    c.moveTo(36, 0);
    c.lineTo(26, -8);
    c.lineTo(26, 8);
    c.fill();
    c.restore();
  }

  private bigText(s: string, size: number, color = '#fff') {
    const c = this.ctx;
    c.font = `900 ${size}px system-ui`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 8;
    c.strokeStyle = 'rgba(0,0,0,0.5)';
    c.fillStyle = color;
    write(c, s, this.w / 2, this.h * 0.35, undefined, 'stroke');
    write(c, s, this.w / 2, this.h * 0.35);
    c.textBaseline = 'alphabetic';
  }

  private banner(s: string) {
    const c = this.ctx;
    c.font = 'bold 17px system-ui';
    c.textAlign = 'center';
    const w = Math.min(this.w - 20, c.measureText(s).width + 30);
    const y = 92;
    c.fillStyle = 'rgba(0,0,0,0.6)';
    c.beginPath();
    c.roundRect(this.w / 2 - w / 2, y - 22, w, 34, 17);
    c.fill();
    c.fillStyle = '#fff';
    write(c, s, this.w / 2, y + 1, this.w - 40);
  }
}
