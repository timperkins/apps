// Nova Blitz: the game itself (rules, enemies, bosses and all the drawing).
// Everything happens on a 480 × 800 field that index.ts scales to fit the screen.
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { play, setIntense } from './audio';

/** Advanced mode's cards: one pick in the middle of a sector and one after its boss. */
const CARDS: Card[] = [
  { id: 'dmg', icon: '💪', name: 'Hot Lasers', note: 'All your shots do 25% more damage.' },
  { id: 'rate', icon: '⚡', name: 'Overclock', note: 'You shoot 15% faster.' },
  { id: 'side', icon: '🔱', name: 'Side Cannons', note: 'Two more shots to the sides.', max: 3 },
  { id: 'back', icon: '🔙', name: 'Tail Gun', note: 'Shoots behind you too.', max: 2 },
  { id: 'boom', icon: '💥', name: 'Chain Boom', note: 'Ships you blow up hurt ships next to them.', max: 4 },
  { id: 'regen', icon: '🛡️', name: 'Shield Charger', note: 'Grows a new shield every 25 seconds, faster with more.', max: 3 },
  { id: 'magnet', icon: '🧲', name: 'Gem Magnet', note: 'Gems and power-ups fly to you.', max: 1 },
  { id: 'heart', icon: '❤️', name: 'Extra Heart', note: 'One more heart, and you heal all the way.', max: 3 },
  { id: 'fury', icon: '🔥', name: 'Combo Fury', note: 'The higher your combo, the harder you hit.', max: 3 },
  { id: 'bombs', icon: '💣', name: 'Bomb Bay', note: 'Two bombs now, and one more every sector.', max: 3 },
];
const ELITE_COLORS = ['', '#4aa8ff', '#ffd23a', '#ff4a3a'];

export const W = 480;
export const H = 800;

export type Weapon = 'spread' | 'laser' | 'homing';
export type ShipId = 'viper' | 'titan' | 'phantom';

export const SHIPS: Record<ShipId, { name: string; desc: string; speed: number; hp: number; weapon: Weapon; color: string; color2: string; bombs: number; drones: number }> = {
  viper: { name: 'Viper', desc: 'Super fast. Starts with the Scatter Gun.', speed: 420, hp: 3, weapon: 'spread', color: '#ff4d5e', color2: '#ffd23a', bombs: 2, drones: 0 },
  titan: { name: 'Titan', desc: 'Tough as rock. Starts with the Ion Laser and an extra bomb.', speed: 300, hp: 5, weapon: 'laser', color: '#3aa8ff', color2: '#b8f0ff', bombs: 3, drones: 0 },
  phantom: { name: 'Phantom', desc: 'Sneaky. Starts with Seeker Missiles and a wingman drone.', speed: 360, hp: 4, weapon: 'homing', color: '#3dff8a', color2: '#d4ff6a', bombs: 2, drones: 1 },
};

export const WEAPON_INFO: Record<Weapon, { name: string; color: string }> = {
  spread: { name: 'SCATTER GUN', color: '#ff7a3a' },
  laser: { name: 'ION LASER', color: '#3ad8ff' },
  homing: { name: 'SEEKERS', color: '#5dff6a' },
};
const WEAPONS: Weapon[] = ['spread', 'laser', 'homing'];

const SECTORS = [
  { name: 'Crimson Nebula', hue: 340 },
  { name: 'Frozen Rift', hue: 195 },
  { name: 'Violet Abyss', hue: 275 },
  { name: 'Toxic Expanse', hue: 120 },
  { name: 'Solar Furnace', hue: 25 },
  { name: 'The Void Core', hue: 240 },
];
const BOSS_NAMES = ['DREADCLAW', 'HIVE QUEEN', 'OMEGA EYE'];
const WAVES_PER_SECTOR = 4;

const TAU = Math.PI * 2;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const dist2 = (ax: number, ay: number, bx: number, by: number) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);

// ---------- glowing dot sprites (made once, drawn many times) ----------
const glowCache = new Map<string, HTMLCanvasElement>();
function glow(color: string, r: number): HTMLCanvasElement {
  const key = color + r;
  let c = glowCache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  const s = Math.ceil(r * 4);
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.18, '#ffffff');
  gr.addColorStop(0.3, color);
  gr.addColorStop(0.55, color + '66');
  gr.addColorStop(1, color + '00');
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
  glowCache.set(key, c);
  return c;
}

// ---------- types ----------
export interface Input {
  ax: number; // keyboard -1..1
  ay: number;
  target: { x: number; y: number } | null; // mouse or finger, in field units
  bomb: boolean;
}

interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  r: number;
  kind: 'shot' | 'missile' | 'drone';
  color: string;
  dead?: boolean;
  target?: Enemy | null;
  life: number;
}
interface EShot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  needle?: boolean;
  turn?: number; // curving bullets
  accel?: number;
  life: number;
  dead?: boolean;
}
type EnemyType = 'drone' | 'darter' | 'spinner' | 'tank' | 'kamikaze' | 'rock' | 'sniper';
interface Enemy {
  type: EnemyType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  /** Advanced mode's glowing ships: 1 armor, 2 quick, 3 bursts (0 or missing: a normal ship). */
  elite?: number;
  r: number;
  t: number;
  flash: number;
  score: number;
  fire: number;
  phase: number;
  baseX: number;
  dir: number;
  stopY: number;
  state: number;
  aim: number;
  size: number;
  verts?: number[];
  dead?: boolean;
}
type PickKind = 'weapon' | 'shield' | 'bomb' | 'drone' | 'heart' | 'star' | 'gem';
interface Pickup {
  kind: PickKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  dead?: boolean;
}
interface Part {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: 0 | 1 | 2 | 3 | 4 | 5; // spark, smoke, ring, flash, debris, text
  text?: string;
  rot?: number;
  vr?: number;
}
interface BossPart {
  dx: number;
  dy: number;
  r: number;
  hp: number;
  maxHp: number;
  flash: number;
}
interface Boss {
  type: number;
  name: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  t: number;
  flash: number;
  enter: number;
  pattern: number;
  patT: number;
  fire: number;
  spin: number;
  parts: BossPart[];
  beam: { ang: number; t: number; firing: boolean } | null;
  dying: number;
  phase: number;
}
interface Star {
  x: number;
  y: number;
  z: number;
}

type Stage = 'waves' | 'warning' | 'boss' | 'clear' | 'warp';

export interface Result {
  score: number;
  sector: number;
  bosses: number;
  kills: number;
}

export class Game {
  ship: ShipId;
  // player
  px = W / 2;
  py = H - 120;
  pvx = 0;
  hp: number;
  maxHp: number;
  inv = 2;
  weapon: Weapon;
  level = 1;
  shield = 0;
  bombs: number;
  drones: number;
  overdrive = 0;
  fireCd = 0;
  missileCd = 0;
  droneCd = 0;
  dead = false;
  deadT = 0;
  laserOn = false;
  laserTop = 0;
  // world
  shots: Shot[] = [];
  eshots: EShot[] = [];
  enemies: Enemy[] = [];
  pickups: Pickup[] = [];
  parts: Part[] = [];
  boss: Boss | null = null;
  stars: Star[] = [];
  queue: { t: number; fn: () => void }[] = [];
  // flow
  stage: Stage = 'waves';
  stageT = 0;
  sector = 1;
  wave = 0;
  waveT = 0;
  score = 0;
  shownScore = 0;
  chain = 0;
  chainT = 0;
  mult = 1;
  kills = 0;
  bossesBeaten = 0;
  time = 0;
  shake = 0;
  flashT = 0;
  flashColor = '#fff';
  slow = 0;
  warp = 0;
  banner: { text: string; sub: string; t: number; max: number; color: string } | null = null;
  bombWave: { x: number; y: number; r: number } | null = null;
  nebula: HTMLCanvasElement | null = null;
  nebulaY = 0;
  over = false;
  paused = false;
  lastBomb = false;
  shieldCharge = 0;
  demo = false; // title screen background: only the stars move

  constructor(ship: ShipId) {
    this.ship = ship;
    resetPerks();
    const s = SHIPS[ship];
    this.hp = this.maxHp = s.hp;
    this.weapon = s.weapon;
    this.bombs = s.bombs;
    this.drones = s.drones;
    for (let i = 0; i < 140; i++) this.stars.push({ x: rand(-400, W + 400), y: rand(0, H), z: rand(0.2, 1) });
    this.makeNebula();
    this.startSector();
  }

  get sectorInfo() {
    return SECTORS[(this.sector - 1) % SECTORS.length];
  }
  get diff() {
    return 1 + (this.sector - 1) * 0.35 + this.wave * 0.04;
  }

  result(): Result {
    return { score: this.score, sector: this.sector, bosses: this.bossesBeaten, kills: this.kills };
  }

  // ================= flow =================
  startSector() {
    this.bombs += perk('bombs');
    this.stage = 'waves';
    this.wave = 0;
    this.stageT = 0;
    this.makeNebula();
    this.showBanner(`SECTOR ${this.sector}`, this.sectorInfo.name, `hsl(${this.sectorInfo.hue} 100% 70%)`, 3);
    this.startWave(1.5);
  }

  showBanner(text: string, sub: string, color: string, t: number) {
    this.banner = { text, sub, t, max: t, color };
  }

  startWave(delay = 0.6) {
    this.waveT = 0;
    this.queue = [];
    const patterns = this.wavePatterns();
    let t = delay;
    const count = this.wave === 0 ? 2 : 2 + Math.min(2, Math.floor((this.sector + this.wave) / 3));
    for (let i = 0; i < count; i++) {
      const p = pick(patterns);
      t = p(t) + 0.8;
    }
    if (this.wave === WAVES_PER_SECTOR - 1) {
      // a big one before the boss
      this.addTank(t, rand(100, W - 100));
    }
  }

  at(t: number, fn: () => void) {
    this.queue.push({ t, fn });
  }

  wavePatterns(): ((t: number) => number)[] {
    const s = this.sector;
    const list: ((t: number) => number)[] = [
      // a wiggly column of drones
      (t) => {
        const x = rand(80, W - 80);
        const n = 6 + Math.min(4, s);
        for (let i = 0; i < n; i++) this.at(t + i * 0.28, () => this.spawn('drone', x, -30));
        return t + n * 0.28;
      },
      // a V of drones
      (t) => {
        const cx = rand(140, W - 140);
        for (let i = 0; i < 7; i++) {
          const off = i - 3;
          this.at(t + Math.abs(off) * 0.22, () => this.spawn('drone', cx + off * 40, -30));
        }
        return t + 1.2;
      },
      // darters swooping in from one side
      (t) => {
        const dir = Math.random() < 0.5 ? 1 : -1;
        const n = 6 + Math.min(4, s);
        for (let i = 0; i < n; i++) this.at(t + i * 0.22, () => this.spawn('darter', dir > 0 ? -30 : W + 30, rand(60, 120), dir));
        return t + n * 0.22 + 0.5;
      },
      // darters from both sides
      (t) => {
        for (let i = 0; i < 5; i++) {
          this.at(t + i * 0.3, () => this.spawn('darter', -30, 80, 1));
          this.at(t + i * 0.3 + 0.15, () => this.spawn('darter', W + 30, 80, -1));
        }
        return t + 2;
      },
      // asteroid shower
      (t) => {
        const n = 6 + s;
        for (let i = 0; i < n; i++) this.at(t + i * 0.45, () => this.spawn('rock', rand(30, W - 30), -50, 0, Math.random() < 0.4 ? 2 : 1));
        return t + n * 0.45;
      },
    ];
    if (s >= 1 && this.wave >= 1) {
      list.push((t) => {
        const n = s >= 3 ? 3 : 2;
        for (let i = 0; i < n; i++) this.at(t + i * 0.9, () => this.spawn('spinner', ((i + 1) * W) / (n + 1), -40));
        return t + n * 0.9 + 2;
      });
    }
    if (s >= 2 || this.wave >= 2) {
      list.push((t) => {
        const n = 5 + Math.min(5, s);
        for (let i = 0; i < n; i++) this.at(t + i * 0.35, () => this.spawn('kamikaze', rand(40, W - 40), -30));
        return t + n * 0.35;
      });
    }
    if (s >= 2) {
      list.push((t) => {
        this.at(t, () => this.spawn('sniper', 80, -40));
        this.at(t + 0.5, () => this.spawn('sniper', W - 80, -40));
        if (s >= 3) this.at(t + 1, () => this.spawn('sniper', W / 2, -40));
        return t + 2;
      });
      list.push((t) => {
        this.addTank(t, rand(120, W - 120));
        return t + 3;
      });
    }
    return list;
  }

  addTank(t: number, x: number) {
    this.at(t, () => this.spawn('tank', x, -60));
    for (let i = 0; i < 4; i++) this.at(t + 0.5 + i * 0.25, () => this.spawn('drone', x + (i % 2 ? 60 : -60), -30));
  }

  // ================= spawning =================
  spawn(type: EnemyType, x: number, y: number, dir = 0, size = 1) {
    const d = 1 + (this.sector - 1) * 0.45;
    const base: Record<EnemyType, [number, number, number]> = {
      // hp, radius, score
      drone: [3, 15, 100],
      darter: [4, 15, 150],
      spinner: [26, 24, 500],
      tank: [70, 38, 1500],
      kamikaze: [4, 14, 200],
      rock: [8, 22, 120],
      sniper: [14, 18, 400],
    };
    let [hp, r, score] = base[type];
    if (type === 'rock') {
      hp *= size;
      r = size === 2 ? 34 : size === 1 ? 22 : 13;
      if (size === 0) hp = 3;
    }
    hp = Math.ceil(hp * d);
    const e: Enemy = {
      type,
      x,
      y,
      vx: 0,
      vy: 0,
      hp,
      maxHp: hp,
      r,
      t: 0,
      flash: 0,
      score,
      fire: rand(0.8, 2.2),
      phase: rand(0, TAU),
      baseX: x,
      dir,
      stopY: rand(120, 320),
      state: 0,
      aim: Math.PI / 2,
      size,
    };
    if (type === 'rock') {
      e.vy = rand(70, 130);
      e.vx = rand(-30, 30);
      e.verts = [];
      for (let i = 0; i < 9; i++) e.verts.push(rand(0.75, 1.1));
    }
    if (type === 'darter') {
      e.vx = dir * rand(230, 270);
      e.vy = 30;
    }
    if (type === 'sniper') e.stopY = rand(70, 140);
    if (type === 'tank') e.stopY = rand(140, 220);
    // Advanced: glowing elite ships. 1 has armor, 2 is fast to shoot, 3 bursts into bullets.
    if (advanced() && type !== 'rock' && Math.random() < Math.min(0.4, 0.08 + this.sector * 0.05 + this.wave * 0.02)) {
      e.elite = 1 + Math.floor(Math.random() * 3);
      e.score *= 3;
      if (e.elite === 1) e.hp = e.maxHp = Math.ceil(hp * 2.5);
      if (e.elite === 2) { e.vx *= 1.3; e.vy *= 1.3; e.fire *= 0.4; }
    }
    this.enemies.push(e);
    return e;
  }

  /** A pick of three cards (Advanced mode only). */
  card(title: string) {
    offerCards(title, CARDS, (id) => {
      if (id === 'heart') { this.maxHp++; this.hp = this.maxHp; }
      if (id === 'bombs') this.bombs += 2;
    });
  }

  // ================= update =================
  update(rawDt: number, input: Input) {
    if (this.paused) return;
    let dt = rawDt;
    if (this.slow > 0) {
      this.slow -= rawDt;
      dt *= 0.3;
    }
    this.time += dt;
    this.shake = Math.max(0, this.shake - rawDt * 30);
    this.flashT = Math.max(0, this.flashT - rawDt);
    if (this.banner) {
      this.banner.t -= rawDt;
      if (this.banner.t <= 0) this.banner = null;
    }
    this.shownScore += (this.score - this.shownScore) * Math.min(1, dt * 10);
    if (Math.abs(this.score - this.shownScore) < 1) this.shownScore = this.score;

    // background
    const speed = 1 + this.warp * 14;
    for (const s of this.stars) {
      s.y += s.z * s.z * 160 * speed * dt;
      if (s.y > H + 20) {
        s.y -= H + 40;
        s.x = rand(-400, W + 400);
      }
    }
    this.nebulaY = (this.nebulaY + dt * 18 * speed) % (H * 2);
    if (this.demo) return;

    this.updateFlow(dt);
    this.updatePlayer(dt, input);
    this.updateShots(dt);
    this.updateEnemies(dt);
    if (this.boss) this.updateBoss(dt);
    this.updateEShots(dt);
    this.updatePickups(dt);
    this.updateParts(dt);
    this.collide(dt);

    if (this.chainT > 0) {
      this.chainT -= dt;
      if (this.chainT <= 0) {
        this.chain = 0;
        this.mult = 1;
      }
    }
    if (this.bombWave) {
      this.bombWave.r += 1400 * dt;
      if (this.bombWave.r > 1100) this.bombWave = null;
    }

    this.shots = this.shots.filter((s) => !s.dead);
    this.eshots = this.eshots.filter((s) => !s.dead);
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.pickups = this.pickups.filter((p) => !p.dead);
    this.parts = this.parts.filter((p) => p.life > 0);
    if (this.parts.length > 1400) this.parts.splice(0, this.parts.length - 1400);
  }

  updateFlow(dt: number) {
    this.stageT += dt;
    this.waveT += dt;
    if (this.stage === 'waves') {
      for (const q of this.queue) {
        if (q.t <= this.waveT) {
          q.fn();
          q.t = Infinity;
        }
      }
      this.queue = this.queue.filter((q) => q.t !== Infinity);
      const fighting = this.enemies.some((e) => e.type !== 'rock' && e.y < H);
      if (this.queue.length === 0 && (!fighting || this.waveT > 24)) {
        this.wave++;
        if (this.wave >= WAVES_PER_SECTOR) {
          this.stage = 'warning';
          this.stageT = 0;
          play('warn');
          setIntense(true);
        } else {
          if (this.wave === 2) this.card('Halfway to the boss!');
          this.startWave();
        }
      }
    } else if (this.stage === 'warning') {
      if (this.stageT > 3.2) {
        this.stage = 'boss';
        this.stageT = 0;
        this.spawnBoss();
      }
    } else if (this.stage === 'clear') {
      if (this.stageT > 3.5) {
        this.stage = 'warp';
        this.stageT = 0;
        play('warp');
        this.showBanner('HYPERSPACE', 'jumping to the next sector…', '#9ff4ff', 2.2);
      }
    } else if (this.stage === 'warp') {
      this.warp = Math.min(1, this.stageT < 2 ? this.stageT / 0.8 : 1 - (this.stageT - 2) / 0.8);
      this.warp = Math.max(0, this.warp);
      if (this.stageT > 2.8) {
        this.warp = 0;
        this.sector++;
        this.startSector();
      }
    }
  }

  updatePlayer(dt: number, input: Input) {
    if (this.dead) {
      this.deadT += dt;
      if (this.deadT > 2.4) this.over = true;
      return;
    }
    const sp = SHIPS[this.ship].speed;
    const ox = this.px;
    if (input.ax || input.ay) {
      const len = Math.hypot(input.ax, input.ay) || 1;
      this.px += (input.ax / len) * sp * dt;
      this.py += (input.ay / len) * sp * dt;
    } else if (input.target) {
      const dx = input.target.x - this.px;
      const dy = input.target.y - this.py;
      const d = Math.hypot(dx, dy);
      const max = sp * 2.2 * dt;
      if (d > max) {
        this.px += (dx / d) * max;
        this.py += (dy / d) * max;
      } else {
        this.px = input.target.x;
        this.py = input.target.y;
      }
    }
    this.px = clamp(this.px, 18, W - 18);
    this.py = clamp(this.py, 60, H - 30);
    this.pvx += ((this.px - ox) / Math.max(dt, 0.001) - this.pvx) * Math.min(1, dt * 12);
    this.inv = Math.max(0, this.inv - dt);
    this.overdrive = Math.max(0, this.overdrive - dt);
    if (perk('regen') && this.shield < 3) {
      this.shieldCharge += dt * perk('regen');
      if (this.shieldCharge > 25) { this.shieldCharge = 0; this.shield++; play('shield'); }
    }

    if (input.bomb && !this.lastBomb) this.useBomb();
    this.lastBomb = input.bomb;

    // engine trail
    if (Math.random() < 0.8) this.parts.push({ x: this.px + rand(-4, 4), y: this.py + 22, vx: rand(-20, 20), vy: rand(120, 200), life: 0.3, max: 0.3, size: rand(3, 6), color: SHIPS[this.ship].color2, kind: 0 });

    if (this.stage === 'warp' || this.stage === 'clear') {
      this.laserOn = false;
      return;
    }
    this.fire(dt);
  }

  fire(dt: number) {
    const od = this.overdrive > 0;
    const rate = (od ? 0.5 : 1) * Math.pow(0.85, perk('rate')) * (modOn('quick') ? 0.5 : 1);
    const dmgK = (od ? 1.6 : 1) * this.might();
    const L = this.level;
    this.fireCd -= dt;
    this.missileCd -= dt;
    this.droneCd -= dt;
    const col = od ? `hsl(${(this.time * 600) % 360} 100% 65%)` : WEAPON_INFO[this.weapon].color;
    const x = this.px;
    const y = this.py - 20;
    this.laserOn = this.weapon === 'laser';

    if (this.fireCd <= 0) {
      if (this.weapon === 'spread') {
        this.fireCd = 0.1 * rate;
        const sets: number[][] = [[], [-4, 4], [-10, 0, 10], [-16, -6, 6, 16], [-22, -11, 0, 11, 22], [-30, -18, -7, 7, 18, 30]];
        const angs = sets[L];
        for (const a of angs) {
          const r = (a * Math.PI) / 180;
          this.shots.push({ x: x + a * 0.6, y, vx: Math.sin(r) * 900, vy: -Math.cos(r) * 900, dmg: 1 * dmgK, r: L >= 4 ? 5 : 4, kind: 'shot', color: col, life: 1.2 });
        }
        play('shoot');
      } else if (this.weapon === 'laser') {
        // the beam does the damage; add a pair of small bolts so it never feels empty
        this.fireCd = 0.16 * rate;
        this.shots.push({ x: x - 12, y: y + 8, vx: 0, vy: -950, dmg: 1 * dmgK, r: 3, kind: 'shot', color: col, life: 1 });
        this.shots.push({ x: x + 12, y: y + 8, vx: 0, vy: -950, dmg: 1 * dmgK, r: 3, kind: 'shot', color: col, life: 1 });
        play('laser');
      } else {
        this.fireCd = 0.12 * rate;
        this.shots.push({ x: x - 6, y, vx: 0, vy: -900, dmg: 1 * dmgK, r: 4, kind: 'shot', color: col, life: 1.2 });
        this.shots.push({ x: x + 6, y, vx: 0, vy: -900, dmg: 1 * dmgK, r: 4, kind: 'shot', color: col, life: 1.2 });
        play('shoot');
      }
    }
    // more cannons from cards and mods
    this.sideCd -= dt;
    if (this.sideCd <= 0) {
      this.sideCd = 0.2 * rate;
      const angs: number[] = [];
      for (let i = 1; i <= perk('side') + (modOn('multishot') ? 3 : 0); i++) angs.push(-14 * i, 14 * i);
      for (let i = 0; i < perk('back') + (modOn('multishot') ? 1 : 0); i++) angs.push(180 + (i ? 16 : 0), 180 - (i ? 16 : 0));
      for (const a of angs) {
        const r = (a * Math.PI) / 180;
        this.shots.push({ x, y: Math.abs(a) > 90 ? y + 40 : y, vx: Math.sin(r) * 820, vy: -Math.cos(r) * 820, dmg: 0.9 * dmgK, r: 4, kind: 'shot', color: '#ffb0ff', life: 1.2 });
      }
    }
    if (this.weapon === 'homing' && this.missileCd <= 0) {
      this.missileCd = (0.5 - L * 0.04) * rate;
      for (let i = 0; i < L; i++) {
        const side = i % 2 ? 1 : -1;
        const a = -Math.PI / 2 + side * (0.6 + i * 0.2);
        this.shots.push({ x: x + side * 14, y: y + 14, vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, dmg: 3.2 * dmgK, r: 5, kind: 'missile', color: col, life: 2.5, target: null });
      }
      play('missile');
    }
    if (this.drones > 0 && this.droneCd <= 0) {
      this.droneCd = 0.18 * rate;
      for (let i = 0; i < this.drones; i++) {
        const d = this.dronePos(i);
        this.shots.push({ x: d.x, y: d.y - 8, vx: 0, vy: -800, dmg: 0.8 * dmgK, r: 3, kind: 'drone', color: '#ffe066', life: 1.2 });
      }
    }
  }

  sideCd = 0;
  /** How much harder you hit with your cards and mods. */
  might() {
    return (1 + perk('dmg') * 0.25 + perk('fury') * this.mult * 0.05) * (modOn('mega') ? 4 : 1);
  }

  laserWidth() {
    return 8 + this.level * 4 + (this.overdrive > 0 ? 8 : 0);
  }

  dronePos(i: number) {
    const side = i === 0 ? -1 : 1;
    const a = this.time * 3 + i * Math.PI;
    return { x: this.px + side * 38 + Math.cos(a) * 4, y: this.py + 14 + Math.sin(a) * 6 };
  }

  useBomb() {
    if (this.bombs <= 0 || this.dead) return;
    if (!modOn('bombs')) this.bombs--;
    play('bomb');
    this.bombWave = { x: this.px, y: this.py, r: 10 };
    this.shake = 22;
    this.flash('#bfe8ff', 0.5);
    this.inv = Math.max(this.inv, 1.5);
    for (const b of this.eshots) {
      b.dead = true;
      this.spark(b.x, b.y, '#9ff4ff', 2);
    }
    for (const e of this.enemies) this.damageEnemy(e, 40 + this.sector * 10);
    if (this.boss && this.boss.enter <= 0 && this.boss.dying <= 0) this.damageBoss(-1, 60);
  }

  flash(color: string, t: number) {
    this.flashColor = color;
    this.flashT = t;
  }

  updateShots(dt: number) {
    const seek = modOn('aim');
    for (const s of this.shots) {
      // aim assist: straight shots bend a little toward ships in front of you
      if (seek && s.kind !== 'missile' && s.vy < 0) {
        const e = this.nearestEnemy(s.x, s.y - 60);
        const tx = e && e.y < s.y ? e.x : this.boss && this.boss.y < s.y ? this.boss.x : null;
        if (tx !== null) s.vx += clamp((tx - s.x) * 14 - s.vx, -2600 * dt, 2600 * dt);
      }
      if (s.kind === 'missile') {
        if (!s.target || s.target.dead) s.target = this.nearestEnemy(s.x, s.y);
        let tx: number | null = null;
        let ty = 0;
        if (s.target) {
          tx = s.target.x;
          ty = s.target.y;
        } else if (this.boss && this.boss.enter <= 0 && this.boss.dying <= 0) {
          tx = this.boss.x;
          ty = this.boss.y;
        }
        const sp = Math.min(720, Math.hypot(s.vx, s.vy) + 900 * dt);
        let a = Math.atan2(s.vy, s.vx);
        if (tx !== null) {
          const want = Math.atan2(ty - s.y, tx - s.x);
          let d = want - a;
          while (d > Math.PI) d -= TAU;
          while (d < -Math.PI) d += TAU;
          a += clamp(d, -7 * dt, 7 * dt);
        } else {
          let d = -Math.PI / 2 - a;
          while (d > Math.PI) d -= TAU;
          while (d < -Math.PI) d += TAU;
          a += clamp(d, -3 * dt, 3 * dt);
        }
        s.vx = Math.cos(a) * sp;
        s.vy = Math.sin(a) * sp;
        if (Math.random() < 0.7) this.parts.push({ x: s.x, y: s.y, vx: rand(-15, 15), vy: rand(-15, 15), life: 0.35, max: 0.35, size: rand(3, 5), color: '#aaffaa', kind: 1 });
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0 || s.y < -40 || s.y > H + 40 || s.x < -40 || s.x > W + 40) s.dead = true;
    }
  }

  nearestEnemy(x: number, y: number): Enemy | null {
    let best: Enemy | null = null;
    let bd = Infinity;
    for (const e of this.enemies) {
      if (e.dead || e.y < -10 || e.y > H) continue;
      const d = dist2(x, y, e.x, e.y);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  aimAt(x: number, y: number) {
    return Math.atan2(this.py - y, this.px - x);
  }

  eshot(x: number, y: number, ang: number, speed: number, r = 6, color = '#ff4fd8', extra: Partial<EShot> = {}) {
    const k = Math.min(1.6, 1 + (this.sector - 1) * 0.08);
    this.eshots.push({ x, y, vx: Math.cos(ang) * speed * k, vy: Math.sin(ang) * speed * k, r, color, life: 8, ...extra });
  }

  updateEnemies(dt: number) {
    const fireK = Math.min(2.2, 1 + (this.sector - 1) * 0.3);
    for (const e of this.enemies) {
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt);
      e.fire -= dt * fireK;
      switch (e.type) {
        case 'drone':
          e.y += (110 + this.sector * 8) * dt;
          e.x = e.baseX + Math.sin(e.t * 2.4 + e.phase) * 50;
          if (e.fire <= 0 && e.y > 40 && e.y < H * 0.6 && this.sector + this.wave >= 2) {
            e.fire = rand(2.5, 4.5);
            this.eshot(e.x, e.y + 10, this.aimAt(e.x, e.y), 190, 5, '#ff6a3a');
          }
          break;
        case 'darter':
          e.vy += 110 * dt;
          e.vx *= 1 - 0.5 * dt;
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          e.aim = Math.atan2(e.vy, e.vx);
          if (e.state === 0 && e.t > 0.8) {
            e.state = 1;
            this.eshot(e.x, e.y, this.aimAt(e.x, e.y), 230, 5, '#ffb03a');
          }
          break;
        case 'spinner':
          if (e.state === 0) {
            e.y += (e.stopY - e.y) * Math.min(1, dt * 2);
            if (Math.abs(e.y - e.stopY) < 4) {
              e.state = 1;
              e.t = 0;
            }
          } else if (e.state === 1) {
            if (e.fire <= 0) {
              e.fire = 1.5;
              const n = 10 + Math.min(10, this.sector * 2);
              const off = e.t * 0.7;
              for (let i = 0; i < n; i++) this.eshot(e.x, e.y, off + (i / n) * TAU, 140, 6, '#c86bff');
            }
            if (e.t > 7) e.state = 2;
          } else e.y += 120 * dt;
          e.phase += dt * (e.state === 1 ? 6 : 2);
          break;
        case 'tank':
          if (e.y < e.stopY) e.y += 50 * dt;
          else e.x += Math.sin(e.t * 0.7) * 60 * dt;
          if (e.t > 16) e.y += 60 * dt;
          e.aim = this.aimAt(e.x, e.y);
          if (e.fire <= 0 && e.y > 30) {
            e.fire = 1.7;
            const n = this.sector >= 3 ? 5 : 3;
            for (let i = 0; i < n; i++) this.eshot(e.x + Math.cos(e.aim) * 30, e.y + Math.sin(e.aim) * 30, e.aim + (i - (n - 1) / 2) * 0.18, 210, 7, '#ff3a5a');
          }
          break;
        case 'kamikaze':
          if (e.state === 0) {
            e.y += (110 - e.y) * Math.min(1, dt * 3) + 20 * dt;
            if (e.t > 0.9) {
              e.state = 1;
              const a = this.aimAt(e.x, e.y);
              e.aim = a;
              e.vx = Math.cos(a) * (430 + this.sector * 20);
              e.vy = Math.sin(a) * (430 + this.sector * 20);
              play('blip');
            }
          } else {
            e.x += e.vx * dt;
            e.y += e.vy * dt;
            if (Math.random() < 0.8) this.parts.push({ x: e.x, y: e.y, vx: -e.vx * 0.2 + rand(-20, 20), vy: -e.vy * 0.2 + rand(-20, 20), life: 0.3, max: 0.3, size: rand(3, 6), color: '#ff5a2a', kind: 0 });
          }
          break;
        case 'rock':
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          e.phase += dt * 0.8;
          break;
        case 'sniper':
          if (e.state === 0) {
            e.y += (e.stopY - e.y) * Math.min(1, dt * 2.5);
            if (e.t > 1.2) {
              e.state = 1;
              e.t = 0;
            }
            e.aim = this.aimAt(e.x, e.y);
          } else if (e.state === 1) {
            if (e.t < 1.1) e.aim = this.aimAt(e.x, e.y); // lock on
            if (e.t > 1.5) {
              for (let i = 0; i < 3; i++) this.eshot(e.x, e.y, e.aim, 420 + i * 60, 5, '#ff2a6a', { needle: true });
              e.t = -1.5;
            }
            if (e.fire < -8) e.state = 2;
          } else e.y -= 120 * dt;
          break;
      }
      if (e.y > H + 60 || e.y < -200 || e.x < -120 || e.x > W + 120) {
        if (e.t > 1) e.dead = true;
      }
    }
  }

  damageEnemy(e: Enemy, dmg: number) {
    if (e.dead) return;
    e.hp -= dmg;
    e.flash = 0.06;
    if (e.hp <= 0) this.killEnemy(e);
  }

  killEnemy(e: Enemy) {
    e.dead = true;
    gameEvent('ko');
    if (perk('boom')) {
      const r = 60 + perk('boom') * 15;
      this.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.3, max: 0.3, size: r, color: '#ffb04a', kind: 2 });
      for (const o of this.enemies) if (!o.dead && dist2(o.x, o.y, e.x, e.y) < (r + o.r) ** 2) this.damageEnemy(o, perk('boom') * 4 * this.diff);
    }
    if (e.elite === 3 && e.y > 0) this.elitePop(e);
    if (e.elite) this.drop(Math.random() < 0.35 ? this.randomPickup() : 'gem', e.x, e.y);
    this.kills++;
    this.chain++;
    this.chainT = 2;
    this.mult = Math.min(8, 1 + Math.floor(this.chain / 6));
    const pts = e.score * this.mult;
    this.score += pts;
    const big = e.type === 'tank' || e.type === 'spinner';
    const col = e.type === 'rock' ? '#c9a37a' : e.type === 'tank' ? '#ff5a3a' : e.type === 'spinner' ? '#c86bff' : e.type === 'kamikaze' ? '#ff7a2a' : e.type === 'sniper' ? '#ff4f8a' : '#ffb84a';
    this.explode(e.x, e.y, big ? 2.2 : e.type === 'rock' ? 0.9 + e.size * 0.4 : 1, col);
    if (big || pts >= 400) this.text(e.x, e.y - 10, `${pts}`, '#fff');
    play(big ? 'bigboom' : 'boom');
    this.shake = Math.max(this.shake, big ? 12 : 3);
    if (e.type === 'rock' && e.size > 0) {
      for (let i = 0; i < 2; i++) {
        const r = this.spawn('rock', e.x + (i ? 10 : -10), e.y, 0, e.size - 1);
        r.vx = (i ? 1 : -1) * rand(60, 110);
        r.vy = e.vy * 0.8;
        r.t = 2;
      }
    }
    // drops
    const gems = big ? 8 : e.type === 'sniper' ? 3 : 1;
    for (let i = 0; i < gems; i++) this.drop('gem', e.x, e.y);
    const chance = big ? 1 : e.type === 'sniper' ? 0.3 : 0.07;
    if (Math.random() < chance) this.drop(this.randomPickup(), e.x, e.y);
  }

  /** A red elite bursts into a ring of slow bullets. */
  elitePop(e: Enemy) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      this.eshots.push({ x: e.x, y: e.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, r: 6, color: '#ff6a4a', life: 6 });
    }
  }

  randomPickup(): PickKind {
    const r = Math.random();
    if (r < 0.5) return 'weapon';
    if (r < 0.62) return 'shield';
    if (r < 0.72) return 'bomb';
    if (r < 0.8) return this.drones < 2 ? 'drone' : 'weapon';
    if (r < 0.9) return this.hp < this.maxHp ? 'heart' : 'shield';
    return 'star';
  }

  drop(kind: PickKind, x: number, y: number) {
    const gem = kind === 'gem';
    this.pickups.push({ kind, x, y, vx: gem ? rand(-120, 120) : rand(-40, 40), vy: gem ? rand(-220, -60) : -80, t: gem ? 0 : rand(0, 3) });
  }

  // ================= bosses =================
  spawnBoss() {
    const type = (this.sector - 1) % 3;
    const loop = Math.floor((this.sector - 1) / 3);
    const hp = Math.round(1500 * (1 + (this.sector - 1) * 0.6));
    const b: Boss = {
      type,
      name: BOSS_NAMES[type] + (loop ? ` MK ${['I', 'II', 'III', 'IV', 'V', 'VI'][Math.min(5, loop)]}` : ''),
      x: W / 2,
      y: -160,
      hp,
      maxHp: hp,
      t: 0,
      flash: 0,
      enter: 2.6,
      pattern: 0,
      patT: 0,
      fire: 1,
      spin: 0,
      parts: [],
      beam: null,
      dying: 0,
      phase: 0,
    };
    if (type === 0) {
      const php = Math.round(hp * 0.18);
      b.parts.push({ dx: -88, dy: 30, r: 30, hp: php, maxHp: php, flash: 0 }, { dx: 88, dy: 30, r: 30, hp: php, maxHp: php, flash: 0 });
    }
    if (type === 2) {
      const php = Math.round(hp * 0.1);
      for (let i = 0; i < 4; i++) b.parts.push({ dx: 0, dy: 0, r: 20, hp: php, maxHp: php, flash: 0 });
    }
    this.boss = b;
    this.showBanner(b.name, 'BOSS APPROACHING', '#ff3a5a', 2.6);
  }

  bossCircles(b: Boss): { x: number; y: number; r: number; part: number }[] {
    const out: { x: number; y: number; r: number; part: number }[] = [];
    b.parts.forEach((p, i) => {
      if (p.hp > 0) {
        const pos = this.partPos(b, i);
        out.push({ x: pos.x, y: pos.y, r: p.r, part: i });
      }
    });
    out.push({ x: b.x, y: b.y, r: b.type === 1 ? 62 : b.type === 2 ? 56 : 58, part: -1 });
    return out;
  }

  partPos(b: Boss, i: number) {
    const p = b.parts[i];
    if (b.type === 2) {
      const a = b.spin * 0.6 + (i / 4) * TAU;
      return { x: b.x + Math.cos(a) * 100, y: b.y + Math.sin(a) * 100 * 0.55 };
    }
    return { x: b.x + p.dx + Math.sin(b.t * 2 + i) * 4, y: b.y + p.dy + Math.cos(b.t * 2.4 + i) * 6 };
  }

  damageBoss(part: number, dmg: number) {
    const b = this.boss;
    if (!b || b.dying > 0 || b.enter > 0) return;
    if (part >= 0) {
      const p = b.parts[part];
      p.hp -= dmg;
      p.flash = 0.06;
      if (p.hp <= 0) {
        const pos = this.partPos(b, part);
        this.explode(pos.x, pos.y, 2.4, '#ffb03a');
        play('bigboom');
        this.shake = 16;
        this.score += 5000 * this.mult;
        this.text(pos.x, pos.y, `${5000 * this.mult}`, '#ffe066');
        this.drop(this.randomPickup(), pos.x, pos.y);
        for (let i = 0; i < 6; i++) this.drop('gem', pos.x, pos.y);
        b.hp -= b.maxHp * 0.08;
      }
      return;
    }
    b.hp -= dmg;
    b.flash = 0.05;
    const frac = b.hp / b.maxHp;
    const ph = frac < 0.33 ? 2 : frac < 0.66 ? 1 : 0;
    if (ph > b.phase) {
      b.phase = ph;
      b.patT = 99;
      this.shake = 14;
      this.explode(b.x + rand(-40, 40), b.y + rand(-20, 20), 2, '#ff8a3a');
      play('bigboom');
      for (const s of this.eshots) {
        s.dead = true;
        this.spark(s.x, s.y, s.color, 1);
      }
      this.showBanner(ph === 1 ? 'IT\'S ANGRY!' : 'FINAL FORM!', '', '#ff5a3a', 1.6);
      this.drop(this.randomPickup(), b.x, b.y);
    }
    if (b.hp <= 0) {
      b.hp = 0;
      b.dying = 0.001;
      b.beam = null;
      this.slow = 1.6;
      this.eshots.forEach((s) => (s.dead = true));
      setIntense(false);
      play('bigboom');
    }
  }

  updateBoss(dt: number) {
    const b = this.boss!;
    b.t += dt;
    b.flash = Math.max(0, b.flash - dt);
    for (const p of b.parts) p.flash = Math.max(0, p.flash - dt);
    b.spin += dt * (1 + b.phase * 0.5);
    if (b.dying > 0) {
      b.dying += dt;
      b.y += 14 * dt;
      if (Math.random() < 0.5) {
        this.explode(b.x + rand(-90, 90), b.y + rand(-60, 60), rand(0.8, 1.8), pick(['#ff8a3a', '#ffe066', '#ff4f6a', '#ffffff']));
        this.shake = Math.max(this.shake, 8);
        play('boom');
      }
      if (b.dying > 2.6) {
        for (let i = 0; i < 5; i++) this.explode(b.x + rand(-60, 60), b.y + rand(-50, 50), 3, '#ffffff');
        this.parts.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 1, max: 1, size: 500, color: '#ffffff', kind: 2 });
        play('bigboom');
        this.flash('#ffffff', 0.8);
        this.shake = 30;
        const bonus = 25000 * this.sector;
        this.score += bonus;
        this.bossesBeaten++;
        for (let i = 0; i < 30; i++) this.drop('gem', b.x + rand(-60, 60), b.y + rand(-40, 40));
        this.drop('weapon', b.x - 40, b.y);
        this.drop(this.hp < this.maxHp ? 'heart' : 'star', b.x + 40, b.y);
        this.drop('bomb', b.x, b.y + 30);
        gameEvent('win');
        this.card(`Sector ${this.sector} clear!`);
        this.showBanner('SECTOR CLEAR!', `+${bonus.toLocaleString()} boss bonus`, '#ffe066', 3.4);
        this.boss = null;
        this.stage = 'clear';
        this.stageT = 0;
      }
      return;
    }
    if (b.enter > 0) {
      b.enter -= dt;
      b.y += (150 - b.y) * Math.min(1, dt * 1.6);
      return;
    }
    const swayK = b.type === 2 ? 0.5 : 0.7;
    b.x = W / 2 + Math.sin(b.t * swayK) * (W / 2 - 120);
    b.y = 150 + Math.sin(b.t * 1.1) * 18;
    b.patT += dt;
    b.fire -= dt;
    const pats = b.type === 0 ? [0, 1, 2, 3] : b.type === 1 ? [0, 1, 2, 3] : [0, 1, 2, 3];
    const nPat = Math.min(pats.length, 2 + b.phase);
    if (b.patT > 5.5 - b.phase * 0.5) {
      b.patT = 0;
      b.pattern = (b.pattern + 1) % nPat;
      b.fire = 0.5;
      b.beam = null;
    }
    const fk = 1 + b.phase * 0.35;
    if (b.type === 0) this.bossDreadclaw(b, dt, fk);
    else if (b.type === 1) this.bossHive(b, dt, fk);
    else this.bossEye(b, dt, fk);
  }

  bossDreadclaw(b: Boss, _dt: number, fk: number) {
    if (b.fire > 0) return;
    switch (b.pattern) {
      case 0: {
        // aimed fans from the core
        b.fire = 0.75 / fk;
        const n = 5 + b.phase * 2;
        const a = this.aimAt(b.x, b.y + 40);
        for (let i = 0; i < n; i++) this.eshot(b.x, b.y + 40, a + (i - (n - 1) / 2) * 0.16, 220, 7, '#ff3a5a');
        break;
      }
      case 1: {
        // claws spit fast streams
        b.fire = 0.12 / fk;
        let any = false;
        b.parts.forEach((p, i) => {
          if (p.hp <= 0) return;
          any = true;
          const pos = this.partPos(b, i);
          this.eshot(pos.x, pos.y + 20, this.aimAt(pos.x, pos.y) + rand(-0.12, 0.12), 300, 5, '#ffb03a', { needle: true });
        });
        if (!any) {
          b.fire = 0.5;
          for (let i = 0; i < 12; i++) this.eshot(b.x, b.y, (i / 12) * TAU + b.t, 200, 6, '#ffb03a');
        }
        break;
      }
      case 2: {
        // double spiral
        b.fire = 0.07 / fk;
        for (let k = 0; k < 2; k++) this.eshot(b.x, b.y + 20, b.t * 2.6 + k * Math.PI, 180, 6, '#ff5ad8');
        break;
      }
      case 3: {
        // rain of needles + rings
        b.fire = 0.1 / fk;
        this.eshot(rand(20, W - 20), -10, Math.PI / 2 + rand(-0.1, 0.1), 260, 5, '#ff7a3a', { needle: true });
        if (Math.random() < 0.08) for (let i = 0; i < 16; i++) this.eshot(b.x, b.y, (i / 16) * TAU, 160, 6, '#ff3a5a');
        break;
      }
    }
  }

  bossHive(b: Boss, _dt: number, fk: number) {
    if (b.fire > 0) return;
    switch (b.pattern) {
      case 0: {
        // rings that alternate
        b.fire = 0.9 / fk;
        const n = 18 + b.phase * 6;
        const off = (b.t * 1.3) % TAU;
        for (let i = 0; i < n; i++) this.eshot(b.x, b.y, off + (i / n) * TAU, 150, 7, '#c86bff');
        break;
      }
      case 1: {
        // hatch minions
        b.fire = 2.2 / fk;
        for (let i = 0; i < 3 + b.phase; i++) {
          const e = this.spawn(Math.random() < 0.5 ? 'kamikaze' : 'drone', b.x + rand(-60, 60), b.y + 40);
          e.baseX = e.x;
          e.score = 50;
        }
        for (let i = 0; i < 10; i++) this.eshot(b.x, b.y, (i / 10) * TAU, 120, 6, '#9a5aff');
        break;
      }
      case 2: {
        // curving flower
        b.fire = 0.16 / fk;
        const arms = 5;
        for (let i = 0; i < arms; i++) this.eshot(b.x, b.y, b.spin * 1.2 + (i / arms) * TAU, 150, 6, '#ff6ad8', { turn: 0.6 });
        break;
      }
      case 3: {
        // slow bubbles that speed up toward you
        b.fire = 0.35 / fk;
        const a = this.aimAt(b.x, b.y) + rand(-0.6, 0.6);
        this.eshot(b.x, b.y + 30, a, 40, 10, '#ff4fd8', { accel: 260 });
        break;
      }
    }
  }

  bossEye(b: Boss, dt: number, fk: number) {
    // the big beam
    if (b.pattern === 0) {
      if (!b.beam && b.fire <= 0) {
        b.beam = { ang: this.aimAt(b.x, b.y), t: 0, firing: false };
      }
      if (b.beam) {
        b.beam.t += dt;
        if (!b.beam.firing && b.beam.t < 0.8) b.beam.ang = this.aimAt(b.x, b.y);
        if (!b.beam.firing && b.beam.t > 1.1) {
          b.beam.firing = true;
          play('beam');
          this.shake = 10;
        }
        if (b.beam.firing && b.beam.t > 2.0) {
          b.beam = null;
          b.fire = 0.6 / fk;
        }
      }
      // while charging, little shots from the orbiting pods
      if (Math.random() < 0.06 * fk) {
        b.parts.forEach((p, i) => {
          if (p.hp <= 0) return;
          const pos = this.partPos(b, i);
          this.eshot(pos.x, pos.y, this.aimAt(pos.x, pos.y), 200, 5, '#3ad8ff');
        });
      }
      return;
    }
    if (b.fire > 0) return;
    switch (b.pattern) {
      case 1: {
        // walls with a gap
        b.fire = 1.3 / fk;
        const gap = rand(70, W - 70);
        for (let x = 12; x < W; x += 24) {
          if (Math.abs(x - gap) < 50) continue;
          this.eshot(x, b.y + 50, Math.PI / 2, 150, 6, '#ffd23a');
        }
        break;
      }
      case 2: {
        // four arm spiral
        b.fire = 0.09 / fk;
        for (let k = 0; k < 4; k++) this.eshot(b.x, b.y, -b.t * 2 + (k * TAU) / 4, 190, 6, '#3ad8ff');
        break;
      }
      case 3: {
        // pods fire bursts
        b.fire = 0.5 / fk;
        b.parts.forEach((p, i) => {
          if (p.hp <= 0) return;
          const pos = this.partPos(b, i);
          for (let k = -1; k <= 1; k++) this.eshot(pos.x, pos.y, this.aimAt(pos.x, pos.y) + k * 0.2, 230, 5, '#ff4fd8', { needle: true });
        });
        this.eshot(b.x, b.y, this.aimAt(b.x, b.y), 300, 9, '#ffffff');
        break;
      }
    }
  }

  beamHits(b: Boss): boolean {
    if (!b.beam || !b.beam.firing) return false;
    const dx = Math.cos(b.beam.ang);
    const dy = Math.sin(b.beam.ang);
    const rx = this.px - b.x;
    const ry = this.py - b.y;
    const along = rx * dx + ry * dy;
    if (along < 0) return false;
    const perp = Math.abs(rx * dy - ry * dx);
    return perp < 26;
  }

  // ================= enemy bullets, pickups, particles =================
  updateEShots(dt: number) {
    for (const s of this.eshots) {
      if (s.turn) {
        const a = Math.atan2(s.vy, s.vx) + s.turn * dt;
        const sp = Math.hypot(s.vx, s.vy);
        s.vx = Math.cos(a) * sp;
        s.vy = Math.sin(a) * sp;
      }
      if (s.accel) {
        const sp = Math.hypot(s.vx, s.vy);
        const ns = Math.min(380, sp + s.accel * dt);
        s.vx *= ns / sp;
        s.vy *= ns / sp;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0 || s.x < -30 || s.x > W + 30 || s.y < -40 || s.y > H + 30) s.dead = true;
    }
  }

  updatePickups(dt: number) {
    for (const p of this.pickups) {
      p.t += dt;
      const d = Math.hypot(this.px - p.x, this.py - p.y);
      if (p.kind === 'gem') {
        p.vy += 300 * dt;
        p.vx *= 1 - 2 * dt;
        if ((p.t > 0.5 || d < 120) && !this.dead) {
          const k = Math.min(1, p.t) * 1400;
          p.vx += ((this.px - p.x) / d) * k * dt;
          p.vy += ((this.py - p.y) / d) * k * dt;
          p.vx *= 1 - 3 * dt;
          p.vy *= 1 - 3 * dt;
        }
      } else {
        p.vy = Math.min(90, p.vy + 120 * dt);
        p.vx = Math.sin(p.t * 1.5) * 50;
        if ((d < 90 || perk('magnet') || modOn('magnet')) && !this.dead) {
          p.x += ((this.px - p.x) / d) * 260 * dt;
          p.y += ((this.py - p.y) / d) * 260 * dt;
        }
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind !== 'gem') p.x = clamp(p.x, 20, W - 20);
      if (p.y > H + 30) p.dead = true;
      if (!this.dead && d < 30) {
        p.dead = true;
        this.collect(p);
      }
    }
  }

  pickupWeapon(p: Pickup): Weapon {
    return WEAPONS[Math.floor(p.t / 2.2) % 3];
  }

  collect(p: Pickup) {
    switch (p.kind) {
      case 'gem':
        this.score += 50 * this.mult;
        play('coin');
        return;
      case 'weapon': {
        const w = this.pickupWeapon(p);
        if (w === this.weapon) {
          if (this.level < 5) this.level++;
          else this.score += 5000;
        } else {
          this.weapon = w;
          this.level = Math.max(1, this.level);
        }
        this.text(this.px, this.py - 40, this.level >= 5 && w === this.weapon ? `${WEAPON_INFO[w].name} MAX!` : `${WEAPON_INFO[w].name} LV${this.level}`, WEAPON_INFO[w].color);
        play('power');
        break;
      }
      case 'shield':
        this.shield = Math.min(3, this.shield + 1);
        this.text(this.px, this.py - 40, 'SHIELD!', '#6ad8ff');
        play('shield');
        break;
      case 'bomb':
        this.bombs = Math.min(6, this.bombs + 1);
        this.text(this.px, this.py - 40, '+1 NOVA BOMB', '#ffd23a');
        play('power');
        break;
      case 'drone':
        if (this.drones < 2) this.drones++;
        else this.score += 3000;
        this.text(this.px, this.py - 40, 'WINGMAN!', '#ffe066');
        play('power');
        break;
      case 'heart':
        this.hp = Math.min(this.maxHp, this.hp + 1);
        this.text(this.px, this.py - 40, 'REPAIRED!', '#ff6a8a');
        play('shield');
        break;
      case 'star':
        this.overdrive = 8;
        this.text(this.px, this.py - 40, 'OVERDRIVE!!', '#ffffff');
        this.flash('#ffe066', 0.25);
        play('power');
        break;
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      this.parts.push({ x: this.px, y: this.py, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, life: 0.4, max: 0.4, size: 4, color: '#ffffff', kind: 0 });
    }
  }

  updateParts(dt: number) {
    for (const p of this.parts) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 0 || p.kind === 4) {
        p.vx *= 1 - 2.5 * dt;
        p.vy *= 1 - 2.5 * dt;
      }
      if (p.kind === 1) {
        p.vx *= 1 - 1.5 * dt;
        p.vy *= 1 - 1.5 * dt;
      }
      if (p.kind === 5) p.vy *= 1 - 3 * dt;
      if (p.rot !== undefined) p.rot += (p.vr ?? 0) * dt;
    }
  }

  spark(x: number, y: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const s = rand(60, 220);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.15, 0.35), max: 0.35, size: rand(2, 4), color, kind: 0 });
    }
  }

  text(x: number, y: number, text: string, color: string) {
    this.parts.push({ x, y, vx: 0, vy: -70, life: 1.1, max: 1.1, size: 16, color, kind: 5, text });
  }

  explode(x: number, y: number, size: number, color: string) {
    const n = Math.round(18 * size);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const s = rand(80, 420) * Math.sqrt(size);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.3, 0.7), max: 0.7, size: rand(2, 5), color: Math.random() < 0.3 ? '#ffffff' : color, kind: 0 });
    }
    for (let i = 0; i < Math.round(6 * size); i++) {
      const a = rand(0, TAU);
      const s = rand(20, 90) * size;
      this.parts.push({ x: x + rand(-8, 8) * size, y: y + rand(-8, 8) * size, vx: Math.cos(a) * s, vy: Math.sin(a) * s + 30, life: rand(0.6, 1.2), max: 1.2, size: rand(10, 22) * Math.sqrt(size), color: '#3a3040', kind: 1 });
    }
    for (let i = 0; i < Math.round(4 * size); i++) {
      const a = rand(0, TAU);
      const s = rand(100, 300);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.6, 1.1), max: 1.1, size: rand(3, 7), color, kind: 4, rot: rand(0, TAU), vr: rand(-12, 12) });
    }
    this.parts.push({ x, y, vx: 0, vy: 0, life: 0.45, max: 0.45, size: 40 * size, color, kind: 2 });
    this.parts.push({ x, y, vx: 0, vy: 0, life: 0.18, max: 0.18, size: 34 * size, color: '#ffffff', kind: 3 });
  }

  // ================= collisions =================
  collide(dt: number) {
    // player shots vs enemies and boss
    const b = this.boss && this.boss.enter <= 0 && this.boss.dying <= 0 ? this.boss : null;
    const circles = b ? this.bossCircles(b) : [];
    for (const s of this.shots) {
      if (s.dead) continue;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const rr = e.r + s.r;
        if (dist2(s.x, s.y, e.x, e.y) < rr * rr) {
          s.dead = true;
          this.damageEnemy(e, s.dmg);
          this.spark(s.x, s.y, s.color, s.kind === 'missile' ? 6 : 2);
          if (s.kind === 'missile') this.parts.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.25, max: 0.25, size: 26, color: '#aaffaa', kind: 2 });
          play('hit');
          break;
        }
      }
      if (s.dead || !b) continue;
      for (const c of circles) {
        const rr = c.r + s.r;
        if (dist2(s.x, s.y, c.x, c.y) < rr * rr) {
          s.dead = true;
          this.damageBoss(c.part, s.dmg);
          this.spark(s.x, s.y, s.color, s.kind === 'missile' ? 5 : 1);
          play('hit');
          break;
        }
      }
    }
    // the laser beam
    this.laserTop = -20;
    if (this.laserOn && !this.dead) {
      const w = this.laserWidth() / 2;
      const dps = (12 + this.level * 6) * (this.overdrive > 0 ? 1.6 : 1) * this.might();
      for (const e of this.enemies) {
        if (e.dead || e.y > this.py || e.y < -e.r) continue;
        if (Math.abs(e.x - this.px) < w + e.r) {
          this.damageEnemy(e, dps * dt);
          if (Math.random() < 0.4) this.spark(this.px + rand(-w, w), e.y + e.r * 0.5, '#9ff4ff', 1);
        }
      }
      if (b) {
        // the beam stops at the boss
        let hitY = -20;
        let hitPart = -2;
        for (const c of circles) {
          if (c.y < this.py && Math.abs(c.x - this.px) < w + c.r * 0.8) {
            const top = c.y + c.r * 0.6;
            if (top > hitY) {
              hitY = top;
              hitPart = c.part;
            }
          }
        }
        if (hitPart > -2) {
          this.damageBoss(hitPart, dps * dt);
          this.laserTop = hitY;
          if (Math.random() < 0.6) this.spark(this.px + rand(-w, w), hitY, '#9ff4ff', 2);
          play('hit');
        }
      }
    }
    if (this.dead) return;
    // enemy bullets vs player (small hitbox!)
    const hitR = 6;
    for (const s of this.eshots) {
      const rr = s.r * 0.75 + hitR;
      if (dist2(s.x, s.y, this.px, this.py) < rr * rr) {
        s.dead = true;
        this.hurt();
      }
    }
    for (const e of this.enemies) {
      if (e.dead) continue;
      const rr = e.r * 0.8 + 10;
      if (dist2(e.x, e.y, this.px, this.py) < rr * rr) {
        if (this.inv <= 0) this.damageEnemy(e, e.type === 'tank' || e.type === 'spinner' ? 10 : 999);
        this.hurt();
      }
    }
    if (this.boss && this.boss.dying <= 0 && this.boss.enter <= 0) {
      if (this.beamHits(this.boss)) this.hurt();
      for (const c of circles) {
        const rr = c.r * 0.8 + 10;
        if (dist2(c.x, c.y, this.px, this.py) < rr * rr) this.hurt();
      }
    }
  }

  hurt() {
    if (this.inv > 0 || this.dead || modOn('god')) return;
    if (this.shield > 0) {
      this.shield--;
      this.inv = 1.2;
      play('shield');
      this.parts.push({ x: this.px, y: this.py, vx: 0, vy: 0, life: 0.4, max: 0.4, size: 70, color: '#6ad8ff', kind: 2 });
      this.clearNear(140);
      return;
    }
    this.hp--;
    this.inv = 2.2;
    this.shake = 16;
    this.flash('#ff2a3a', 0.3);
    this.level = Math.max(1, this.level - 1);
    play('hurt');
    this.explode(this.px, this.py, 0.8, SHIPS[this.ship].color);
    this.clearNear(160);
    if (this.hp <= 0) {
      this.dead = true;
      this.deadT = 0;
      this.explode(this.px, this.py, 3, SHIPS[this.ship].color);
      this.explode(this.px, this.py, 2, '#ffffff');
      play('bigboom');
      play('over');
      this.shake = 30;
      this.laserOn = false;
      setIntense(false);
    }
  }

  clearNear(r: number) {
    for (const s of this.eshots) {
      if (dist2(s.x, s.y, this.px, this.py) < r * r) {
        s.dead = true;
        this.spark(s.x, s.y, s.color, 1);
      }
    }
  }

  // ================= drawing =================
  makeNebula() {
    const c = document.createElement('canvas');
    c.width = W + 800;
    c.height = H * 2;
    const g = c.getContext('2d')!;
    const hue = this.sectorInfo.hue;
    for (let i = 0; i < 16; i++) {
      const x = rand(0, c.width);
      const y = rand(0, H * 2 - 200) + 100;
      const r = rand(120, 320);
      const h = hue + rand(-40, 40);
      for (const dy of [0, -H * 2, H * 2]) {
        const gr = g.createRadialGradient(x, y + dy, 0, x, y + dy, r);
        gr.addColorStop(0, `hsla(${h} 80% 45% / .22)`);
        gr.addColorStop(0.5, `hsla(${h + 20} 80% 30% / .1)`);
        gr.addColorStop(1, `hsla(${h} 80% 20% / 0)`);
        g.fillStyle = gr;
        g.fillRect(x - r, y + dy - r, r * 2, r * 2);
      }
    }
    // a far planet
    const px = rand(100, c.width - 100);
    const py = rand(200, H * 2 - 200);
    const pr = rand(40, 80);
    const pg = g.createRadialGradient(px - pr * 0.4, py - pr * 0.4, pr * 0.1, px, py, pr);
    pg.addColorStop(0, `hsl(${hue + 180} 50% 60%)`);
    pg.addColorStop(1, `hsl(${hue + 200} 60% 12%)`);
    g.fillStyle = pg;
    g.beginPath();
    g.arc(px, py, pr, 0, TAU);
    g.fill();
    g.strokeStyle = `hsla(${hue + 160} 60% 70% / .35)`;
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(px, py, pr * 1.7, pr * 0.35, -0.3, 0, TAU);
    g.stroke();
    this.nebula = c;
  }

  draw(ctx: CanvasRenderingContext2D, cw: number, ch: number) {
    const s = Math.min(cw / W, ch / H);
    const ox = (cw - W * s) / 2;
    const oy = (ch - H * s) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#03020a';
    ctx.fillRect(0, 0, cw, ch);
    const sx = this.shake ? rand(-this.shake, this.shake) * 0.5 : 0;
    const sy = this.shake ? rand(-this.shake, this.shake) * 0.5 : 0;
    ctx.setTransform(s, 0, 0, s, ox + sx * s, oy + sy * s);
    const left = -ox / s - 20;
    const right = (cw - ox) / s + 20;

    // nebula
    if (this.nebula) {
      ctx.globalAlpha = 0.9;
      const ny = this.nebulaY;
      ctx.drawImage(this.nebula, -400, ny - H * 2);
      ctx.drawImage(this.nebula, -400, ny);
      ctx.globalAlpha = 1;
    }
    // stars
    ctx.globalCompositeOperation = 'lighter';
    for (const st of this.stars) {
      if (st.x < left || st.x > right) continue;
      const a = 0.3 + st.z * 0.7;
      ctx.fillStyle = `rgba(220,230,255,${a})`;
      if (this.warp > 0.05) {
        const len = 6 + this.warp * 120 * st.z;
        ctx.fillRect(st.x, st.y - len, st.z * 2, len);
      } else {
        const sz = st.z * 2.2;
        ctx.fillRect(st.x, st.y, sz, sz);
      }
    }
    ctx.globalCompositeOperation = 'source-over';

    // pickups
    for (const p of this.pickups) this.drawPickup(ctx, p);
    // enemies
    for (const e of this.enemies) this.drawEnemy(ctx, e);
    if (this.boss) this.drawBoss(ctx, this.boss);
    // player shots
    ctx.globalCompositeOperation = 'lighter';
    for (const sh of this.shots) {
      if (sh.kind === 'missile') {
        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(Math.atan2(sh.vy, sh.vx));
        ctx.fillStyle = '#d4ffd4';
        ctx.fillRect(-7, -2.5, 14, 5);
        ctx.restore();
        const gs = glow(sh.color.startsWith('hsl') ? '#ffffff' : '#5dff6a', 7);
        ctx.drawImage(gs, sh.x - 14, sh.y - 14);
      } else {
        const color = sh.color.startsWith('hsl') ? pick(['#ff5a5a', '#ffe066', '#5aff8a', '#5ad8ff', '#d05aff']) : sh.color;
        const gs = glow(color, sh.r * 1.6);
        ctx.drawImage(gs, sh.x - sh.r * 3.2, sh.y - sh.r * 3.2 - 4, sh.r * 6.4, sh.r * 6.4 + 8);
      }
    }
    if (this.laserOn && !this.dead) this.drawLaser(ctx);
    ctx.globalCompositeOperation = 'source-over';
    // player
    if (!this.dead && !this.demo) this.drawPlayer(ctx);
    // particles
    this.drawParts(ctx);
    // enemy bullets on top so they're always easy to see
    ctx.globalCompositeOperation = 'lighter';
    for (const b of this.eshots) {
      if (b.needle) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(Math.atan2(b.vy, b.vx));
        ctx.fillStyle = b.color;
        ctx.globalAlpha = 0.5;
        ctx.fillRect(-12, -4, 24, 8);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#fff';
        ctx.fillRect(-10, -1.8, 20, 3.6);
        ctx.restore();
      } else {
        ctx.drawImage(glow(b.color, b.r), b.x - b.r * 2, b.y - b.r * 2);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    if (this.bombWave) {
      const bw = this.bombWave;
      ctx.strokeStyle = `rgba(160,230,255,${Math.max(0, 1 - bw.r / 1100)})`;
      ctx.lineWidth = 30;
      ctx.beginPath();
      ctx.arc(bw.x, bw.y, bw.r, 0, TAU);
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.strokeStyle = `rgba(255,255,255,${Math.max(0, 1 - bw.r / 1100)})`;
      ctx.stroke();
    }

    // dim the space outside the field
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (ox > 1) {
      ctx.fillStyle = 'rgba(3,2,10,.62)';
      ctx.fillRect(0, 0, ox, ch);
      ctx.fillRect(ox + W * s, 0, cw - ox - W * s, ch);
      ctx.fillStyle = `hsla(${this.sectorInfo.hue} 90% 60% / .5)`;
      ctx.fillRect(ox - 2, 0, 2, ch);
      ctx.fillRect(ox + W * s, 0, 2, ch);
    }
    if (this.flashT > 0) {
      ctx.globalAlpha = Math.min(0.75, this.flashT * 1.5);
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, cw, ch);
      ctx.globalAlpha = 1;
    }
    if (this.overdrive > 0) {
      ctx.strokeStyle = `hsla(${(this.time * 300) % 360} 100% 60% / .5)`;
      ctx.lineWidth = 8;
      ctx.strokeRect(ox + 4, oy + 4, W * s - 8, H * s - 8);
    }
    ctx.setTransform(s, 0, 0, s, ox, oy);
    if (!this.demo) this.drawHud(ctx);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  drawLaser(ctx: CanvasRenderingContext2D) {
    const w = this.laserWidth();
    const top = this.laserTop;
    const y0 = this.py - 24;
    const flick = 0.85 + Math.random() * 0.3;
    const od = this.overdrive > 0;
    const col = od ? `hsla(${(this.time * 600) % 360} 100% 60% / .5)` : 'rgba(58,216,255,.45)';
    ctx.fillStyle = col;
    ctx.fillRect(this.px - w * flick, top, w * 2 * flick, y0 - top);
    ctx.fillStyle = 'rgba(140,240,255,.7)';
    ctx.fillRect(this.px - w * 0.5 * flick, top, w * flick, y0 - top);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(this.px - w * 0.18, top, w * 0.36, y0 - top);
    ctx.drawImage(glow('#3ad8ff', w), this.px - w * 2, y0 - w * 2);
    if (top > 0) ctx.drawImage(glow('#9ff4ff', w * 1.2), this.px - w * 2.4, top - w * 2.4);
  }

  drawPlayer(ctx: CanvasRenderingContext2D) {
    if (this.inv > 0 && Math.floor(this.time * 20) % 2 === 0) return;
    const info = SHIPS[this.ship];
    const x = this.px;
    const y = this.py;
    // drones
    for (let i = 0; i < this.drones; i++) {
      const d = this.dronePos(i);
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4);
      ctx.fillStyle = '#ffe066';
      ctx.strokeStyle = '#7a5a10';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU;
        ctx.lineTo(Math.cos(a) * 9, Math.sin(a) * 9);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    // engine flame
    ctx.globalCompositeOperation = 'lighter';
    const fl = 16 + Math.random() * 10;
    const fg = ctx.createLinearGradient(0, y + 14, 0, y + 14 + fl);
    fg.addColorStop(0, '#ffffff');
    fg.addColorStop(0.3, info.color2);
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(x - 7, y + 14);
    ctx.lineTo(x + 7, y + 14);
    ctx.lineTo(x, y + 14 + fl);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.translate(x, y);
    const bank = clamp(this.pvx / 600, -0.45, 0.45);
    ctx.scale(1 - Math.abs(bank) * 0.5, 1);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0b0a18';
    ctx.lineWidth = 2.5;
    if (this.ship === 'viper') {
      ctx.fillStyle = info.color;
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(8, -6);
      ctx.lineTo(24, 10);
      ctx.lineTo(22, 18);
      ctx.lineTo(8, 12);
      ctx.lineTo(0, 16);
      ctx.lineTo(-8, 12);
      ctx.lineTo(-22, 18);
      ctx.lineTo(-24, 10);
      ctx.lineTo(-8, -6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd23a';
      ctx.fillRect(-23, 8, 4, 8);
      ctx.fillRect(19, 8, 4, 8);
    } else if (this.ship === 'titan') {
      ctx.fillStyle = info.color;
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.lineTo(12, -16);
      ctx.lineTo(14, -2);
      ctx.lineTo(28, 4);
      ctx.lineTo(28, 18);
      ctx.lineTo(12, 18);
      ctx.lineTo(8, 14);
      ctx.lineTo(-8, 14);
      ctx.lineTo(-12, 18);
      ctx.lineTo(-28, 18);
      ctx.lineTo(-28, 4);
      ctx.lineTo(-14, -2);
      ctx.lineTo(-12, -16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1d4f86';
      ctx.fillRect(-26, 6, 10, 10);
      ctx.fillRect(16, 6, 10, 10);
    } else {
      ctx.fillStyle = info.color;
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.quadraticCurveTo(10, -10, 26, -4);
      ctx.lineTo(14, 4);
      ctx.lineTo(20, 18);
      ctx.lineTo(4, 10);
      ctx.lineTo(0, 16);
      ctx.lineTo(-4, 10);
      ctx.lineTo(-20, 18);
      ctx.lineTo(-14, 4);
      ctx.lineTo(-26, -4);
      ctx.quadraticCurveTo(-10, -10, 0, -28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // cockpit
    const cg = ctx.createLinearGradient(0, -16, 0, 2);
    cg.addColorStop(0, '#ffffff');
    cg.addColorStop(1, '#4ab8ff');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(0, -6, 4.5, 9, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // shield bubble
    if (this.shield > 0) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.shield; i++) {
        ctx.strokeStyle = `rgba(106,216,255,${0.5 - i * 0.12})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 34 + i * 6 + Math.sin(this.time * 6 + i) * 2, 0, TAU);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    // the dot is the only spot where you can be hit. A slow pulse makes it easy to find among the shots
    ctx.strokeStyle = `rgba(255,70,120,${0.55 + Math.sin(this.time * 5) * 0.3})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 9 + Math.sin(this.time * 5) * 1.5, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#ff2a6a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }

  drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy) {
    const fl = e.flash > 0;
    const c = (col: string) => (fl ? '#ffffff' : col);
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#120a1a';
    if (e.elite) {
      ctx.globalAlpha = 0.35 + Math.sin(this.time * 8) * 0.15;
      ctx.fillStyle = ELITE_COLORS[e.elite];
      ctx.beginPath(); ctx.arc(0, 0, e.r + 9, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 3; ctx.strokeStyle = ELITE_COLORS[e.elite];
      ctx.beginPath(); ctx.arc(0, 0, e.r + 9, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#120a1a';
    }
    ctx.lineWidth = 2;
    switch (e.type) {
      case 'drone': {
        ctx.fillStyle = c('#ff9a3a');
        ctx.beginPath();
        ctx.ellipse(0, 2, 16, 8, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = c('#ffd27a');
        ctx.beginPath();
        ctx.ellipse(0, -2, 8, 7, 0, Math.PI, 0);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ff2a2a';
        ctx.beginPath();
        ctx.arc(0, 3, 3, 0, TAU);
        ctx.fill();
        const blink = Math.sin(e.t * 10) > 0;
        ctx.fillStyle = blink ? '#fff' : '#ff6a3a';
        ctx.fillRect(-13, 2, 3, 3);
        ctx.fillRect(10, 2, 3, 3);
        break;
      }
      case 'darter': {
        ctx.rotate(e.aim - Math.PI / 2);
        ctx.fillStyle = c('#ffb03a');
        ctx.beginPath();
        ctx.moveTo(0, 18);
        ctx.lineTo(14, -12);
        ctx.lineTo(0, -5);
        ctx.lineTo(-14, -12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = c('#8a3a10');
        ctx.beginPath();
        ctx.moveTo(0, 12);
        ctx.lineTo(4, 0);
        ctx.lineTo(-4, 0);
        ctx.fill();
        break;
      }
      case 'spinner': {
        ctx.rotate(e.phase);
        ctx.fillStyle = c('#a04aff');
        for (let i = 0; i < 4; i++) {
          ctx.rotate(TAU / 4);
          ctx.beginPath();
          ctx.moveTo(0, -6);
          ctx.quadraticCurveTo(22, -12, 26, 4);
          ctx.lineTo(6, 4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = c('#e0b0ff');
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ff3ad8';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, TAU);
        ctx.fill();
        break;
      }
      case 'tank': {
        ctx.fillStyle = c('#7a2a3a');
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU + Math.PI / 8;
          ctx.lineTo(Math.cos(a) * 40, Math.sin(a) * 34);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = c('#b84a4a');
        ctx.fillRect(-30, -8, 60, 16);
        ctx.strokeRect(-30, -8, 60, 16);
        ctx.fillStyle = c('#ff8a5a');
        for (const sx of [-34, 34]) {
          ctx.beginPath();
          ctx.arc(sx, 0, 8, 0, TAU);
          ctx.fill();
          ctx.stroke();
        }
        ctx.save();
        ctx.rotate(e.aim - Math.PI / 2);
        ctx.fillStyle = c('#4a1a2a');
        ctx.fillRect(-5, 0, 10, 32);
        ctx.strokeRect(-5, 0, 10, 32);
        ctx.restore();
        ctx.fillStyle = c('#d05a5a');
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(0, 0, 5 + Math.sin(e.t * 6) * 1.5, 0, TAU);
        ctx.fill();
        break;
      }
      case 'kamikaze': {
        ctx.rotate(e.state === 1 ? e.aim - Math.PI / 2 : Math.PI * 0 + Math.sin(e.t * 20) * 0.15 * (e.t > 0.4 ? 1 : 0));
        if (e.state === 0 && e.t > 0.4) ctx.drawImage(glow('#ff2a2a', 18), -36, -36);
        ctx.fillStyle = c('#ff5a2a');
        ctx.beginPath();
        ctx.moveTo(0, 18);
        ctx.lineTo(10, -2);
        ctx.lineTo(16, -14);
        ctx.lineTo(4, -8);
        ctx.lineTo(0, -16);
        ctx.lineTo(-4, -8);
        ctx.lineTo(-16, -14);
        ctx.lineTo(-10, -2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(0, 2, 4, 0, TAU);
        ctx.fill();
        break;
      }
      case 'rock': {
        ctx.rotate(e.phase);
        ctx.fillStyle = c('#7a6450');
        ctx.beginPath();
        const v = e.verts!;
        for (let i = 0; i < v.length; i++) {
          const a = (i / v.length) * TAU;
          ctx.lineTo(Math.cos(a) * e.r * v[i], Math.sin(a) * e.r * v[i]);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = c('#5a4838');
        ctx.beginPath();
        ctx.arc(-e.r * 0.3, -e.r * 0.2, e.r * 0.22, 0, TAU);
        ctx.arc(e.r * 0.35, e.r * 0.3, e.r * 0.15, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,230,200,.18)';
        ctx.beginPath();
        ctx.arc(-e.r * 0.25, -e.r * 0.35, e.r * 0.45, 0, TAU);
        ctx.fill();
        break;
      }
      case 'sniper': {
        if (e.state === 1 && e.t > 0 && e.t < 1.5) {
          ctx.save();
          ctx.rotate(e.aim);
          ctx.strokeStyle = e.t > 1.1 ? 'rgba(255,60,100,.9)' : 'rgba(255,60,100,.35)';
          ctx.lineWidth = e.t > 1.1 ? 3 : 1.5;
          ctx.setLineDash([10, 8]);
          ctx.beginPath();
          ctx.moveTo(20, 0);
          ctx.lineTo(1000, 0);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
        ctx.fillStyle = c('#c8325a');
        ctx.beginPath();
        ctx.moveTo(0, 22);
        ctx.lineTo(8, 4);
        ctx.lineTo(20, -10);
        ctx.lineTo(6, -16);
        ctx.lineTo(-6, -16);
        ctx.lineTo(-20, -10);
        ctx.lineTo(-8, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ff4f8a';
        ctx.beginPath();
        ctx.arc(0, -4, 5, 0, TAU);
        ctx.fill();
        break;
      }
    }
    ctx.restore();
    if ((e.type === 'tank' || e.type === 'spinner' || e.type === 'sniper') && e.hp < e.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(e.x - 22, e.y - e.r - 12, 44, 5);
      ctx.fillStyle = '#ff4f6a';
      ctx.fillRect(e.x - 22, e.y - e.r - 12, 44 * (e.hp / e.maxHp), 5);
    }
  }

  drawBoss(ctx: CanvasRenderingContext2D, b: Boss) {
    const fl = b.flash > 0;
    const c = (col: string) => (fl ? '#ffffff' : col);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0d0815';
    ctx.lineWidth = 3;
    if (b.type === 0) {
      // Dreadclaw: armored warship with two claws
      b.parts.forEach((p, i) => {
        const pos = this.partPos(b, i);
        ctx.save();
        ctx.translate(pos.x, pos.y);
        const side = i === 0 ? -1 : 1;
        // arm
        ctx.strokeStyle = '#3a2a3a';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(-side * 30, -20);
        ctx.lineTo(0, 0);
        ctx.stroke();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#0d0815';
        if (p.hp > 0) {
          const pf = p.flash > 0;
          const open = Math.sin(b.t * 4 + i) * 0.25 + 0.3;
          ctx.fillStyle = pf ? '#fff' : '#c2563a';
          for (const k of [-1, 1]) {
            ctx.save();
            ctx.rotate(k * open);
            ctx.beginPath();
            ctx.moveTo(0, -10);
            ctx.quadraticCurveTo(k * 34, 0, k * 10, 40);
            ctx.lineTo(k * 4, 14);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
          ctx.fillStyle = pf ? '#fff' : '#7a3a3a';
          ctx.beginPath();
          ctx.arc(0, 0, 18, 0, TAU);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffb03a';
          ctx.beginPath();
          ctx.arc(0, 4, 6, 0, TAU);
          ctx.fill();
        } else {
          ctx.fillStyle = '#2a1a22';
          ctx.beginPath();
          ctx.arc(0, 0, 14, 0, TAU);
          ctx.fill();
          if (Math.random() < 0.3) this.parts.push({ x: pos.x, y: pos.y, vx: rand(-20, 20), vy: rand(20, 60), life: 0.7, max: 0.7, size: rand(6, 12), color: '#3a3040', kind: 1 });
        }
        ctx.restore();
      });
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.fillStyle = c('#5a4658');
      ctx.beginPath();
      ctx.moveTo(0, 70);
      ctx.lineTo(40, 50);
      ctx.lineTo(70, 10);
      ctx.lineTo(60, -40);
      ctx.lineTo(24, -60);
      ctx.lineTo(-24, -60);
      ctx.lineTo(-60, -40);
      ctx.lineTo(-70, 10);
      ctx.lineTo(-40, 50);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c('#8a6a7a');
      ctx.beginPath();
      ctx.moveTo(0, 50);
      ctx.lineTo(30, 30);
      ctx.lineTo(44, -20);
      ctx.lineTo(0, -44);
      ctx.lineTo(-44, -20);
      ctx.lineTo(-30, 30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1a0d1a';
      ctx.fillRect(-50, -10, 14, 30);
      ctx.fillRect(36, -10, 14, 30);
      const pulse = 0.6 + Math.sin(b.t * 6) * 0.4;
      ctx.drawImage(glow('#ff3a5a', 26 + pulse * 6), -52 - pulse * 12, -52 - pulse * 12 + 10, 104 + pulse * 24, 104 + pulse * 24);
      ctx.fillStyle = fl ? '#fff' : '#ff3a5a';
      ctx.beginPath();
      ctx.arc(0, 10, 14, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else if (b.type === 1) {
      // Hive Queen: a pulsing alien blob with tentacles
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.strokeStyle = fl ? '#fff' : '#6a2a8a';
      ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const a = Math.PI * 0.15 + (i / 7) * Math.PI * 0.7;
        ctx.lineWidth = 10 - Math.abs(i - 3.5);
        ctx.beginPath();
        let x = Math.cos(a) * 50;
        let y = Math.sin(a) * 40;
        ctx.moveTo(x, y);
        for (let k = 1; k < 7; k++) {
          x += Math.cos(a) * 12 + Math.sin(b.t * 3 + i + k * 0.7) * 6;
          y += Math.sin(a) * 12;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
      ctx.strokeStyle = '#0d0815';
      ctx.lineWidth = 3;
      const pr = 64 + Math.sin(b.t * 3) * 4;
      const bg = ctx.createRadialGradient(-20, -20, 10, 0, 0, pr);
      bg.addColorStop(0, fl ? '#fff' : '#e08aff');
      bg.addColorStop(1, fl ? '#fff' : '#6a1a9a');
      ctx.fillStyle = bg;
      ctx.beginPath();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU;
        const r = pr + Math.sin(a * 5 + b.t * 4) * 5;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.85);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // eyes
      for (const [ex, ey, er] of [
        [-26, -10, 9],
        [26, -10, 9],
        [0, 6, 13],
        [-14, 24, 6],
        [14, 24, 6],
      ]) {
        ctx.fillStyle = '#ffe9ff';
        ctx.beginPath();
        ctx.arc(ex, ey, er, 0, TAU);
        ctx.fill();
        const la = this.aimAt(b.x + ex, b.y + ey);
        ctx.fillStyle = '#ff2ad8';
        ctx.beginPath();
        ctx.arc(ex + Math.cos(la) * er * 0.4, ey + Math.sin(la) * er * 0.4, er * 0.5, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    } else {
      // Omega Eye
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.spin * 0.3);
      ctx.strokeStyle = c('#ffd23a');
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 78, 0, TAU);
      ctx.stroke();
      for (let i = 0; i < 12; i++) {
        ctx.rotate(TAU / 12);
        ctx.fillStyle = c('#c8a020');
        ctx.beginPath();
        ctx.moveTo(-6, -74);
        ctx.lineTo(0, -94);
        ctx.lineTo(6, -74);
        ctx.fill();
      }
      ctx.restore();
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.strokeStyle = '#0d0815';
      ctx.lineWidth = 3;
      ctx.fillStyle = c('#2a3a6a');
      ctx.beginPath();
      ctx.arc(0, 0, 60, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = fl ? '#fff' : '#f2f6ff';
      ctx.beginPath();
      ctx.ellipse(0, 0, 50, 34, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      const la = b.beam ? b.beam.ang : this.aimAt(b.x, b.y);
      const ix = Math.cos(la) * 18;
      const iy = Math.sin(la) * 10;
      const ig = ctx.createRadialGradient(ix, iy, 2, ix, iy, 24);
      ig.addColorStop(0, '#9ff4ff');
      ig.addColorStop(0.6, '#1a8aff');
      ig.addColorStop(1, '#0a2a6a');
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.arc(ix, iy, 24, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#05060f';
      const charge = b.beam && !b.beam.firing ? b.beam.t / 1.1 : 0;
      ctx.beginPath();
      ctx.arc(ix, iy, 9 + charge * 6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(ix - 7, iy - 7, 4, 0, TAU);
      ctx.fill();
      // lids
      ctx.fillStyle = c('#2a3a6a');
      const lid = b.phase >= 2 ? 0.35 : 0.15;
      ctx.beginPath();
      ctx.ellipse(0, -34 + lid * 20, 52, 18, 0, Math.PI, 0);
      ctx.fill();
      ctx.restore();
      // pods
      b.parts.forEach((p, i) => {
        if (p.hp <= 0) return;
        const pos = this.partPos(b, i);
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.rotate(b.t * 3);
        ctx.fillStyle = p.flash > 0 ? '#fff' : '#3a8aff';
        ctx.strokeStyle = '#0d0815';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * TAU;
          ctx.lineTo(Math.cos(a) * 20, Math.sin(a) * 20);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#9ff4ff';
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, TAU);
        ctx.fill();
        ctx.restore();
      });
      // beam
      if (b.beam) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.beam.ang);
        if (!b.beam.firing) {
          ctx.strokeStyle = `rgba(255,80,120,${0.3 + Math.sin(b.beam.t * 30) * 0.3})`;
          ctx.lineWidth = 2 + b.beam.t * 4;
          ctx.setLineDash([16, 10]);
          ctx.beginPath();
          ctx.moveTo(40, 0);
          ctx.lineTo(1200, 0);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.drawImage(glow('#ff4f8a', 10 + b.beam.t * 14), 30 - (10 + b.beam.t * 14) * 2, -(10 + b.beam.t * 14) * 2);
        } else {
          ctx.globalCompositeOperation = 'lighter';
          const wob = 26 + Math.random() * 8;
          ctx.fillStyle = 'rgba(255,60,120,.45)';
          ctx.fillRect(30, -wob, 1200, wob * 2);
          ctx.fillStyle = 'rgba(255,170,200,.7)';
          ctx.fillRect(30, -wob * 0.55, 1200, wob * 1.1);
          ctx.fillStyle = '#fff';
          ctx.fillRect(30, -wob * 0.22, 1200, wob * 0.44);
          ctx.drawImage(glow('#ff4f8a', 40), 30 - 80, -80);
          ctx.globalCompositeOperation = 'source-over';
        }
        ctx.restore();
      }
    }
  }

  drawPickup(ctx: CanvasRenderingContext2D, p: Pickup) {
    if (p.kind === 'gem') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.t * 5);
      ctx.fillStyle = '#5affd8';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(5, 0);
      ctx.lineTo(0, 6);
      ctx.lineTo(-5, 0);
      ctx.fill();
      ctx.fillStyle = '#e0fff8';
      ctx.fillRect(-1.5, -3, 3, 3);
      ctx.restore();
      return;
    }
    const pulse = 1 + Math.sin(p.t * 8) * 0.08;
    let col = '#fff';
    let label = '';
    switch (p.kind) {
      case 'weapon': {
        const w = this.pickupWeapon(p);
        col = WEAPON_INFO[w].color;
        label = w === 'spread' ? 'S' : w === 'laser' ? 'L' : 'M';
        break;
      }
      case 'shield':
        col = '#6ad8ff';
        label = '◎';
        break;
      case 'bomb':
        col = '#ffd23a';
        label = 'B';
        break;
      case 'drone':
        col = '#ffe066';
        label = 'W';
        break;
      case 'heart':
        col = '#ff5a7a';
        label = '♥';
        break;
      case 'star':
        col = `hsl(${(p.t * 400) % 360} 100% 60%)`;
        label = '★';
        break;
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(glow(p.kind === 'star' ? '#ffe066' : col, 14), p.x - 28, p.y - 28);
    ctx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(10,8,24,.85)';
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + Math.PI / 6;
      ctx.lineTo(Math.cos(a) * 15, Math.sin(a) * 15);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 1);
    ctx.restore();
  }

  drawParts(ctx: CanvasRenderingContext2D) {
    // smoke first (normal blend), then glowing stuff
    for (const p of this.parts) {
      if (p.kind !== 1) continue;
      const k = p.life / p.max;
      ctx.globalAlpha = k * 0.55;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - k * 0.6), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.parts) {
      const k = Math.max(0, p.life / p.max);
      if (p.kind === 0) {
        ctx.globalAlpha = k;
        ctx.fillStyle = p.color;
        const sz = p.size * (0.5 + k * 0.5);
        ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
      } else if (p.kind === 2) {
        ctx.globalAlpha = k * 0.8;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2 + k * 8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - k * k) + 4, 0, TAU);
        ctx.stroke();
      } else if (p.kind === 3) {
        ctx.globalAlpha = k;
        const r = p.size * (1.4 - k * 0.4);
        ctx.drawImage(glow('#ffd27a', r / 2), p.x - r, p.y - r, r * 2, r * 2);
      } else if (p.kind === 4) {
        ctx.globalAlpha = k;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot ?? 0);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -p.size / 3, p.size * 2, (p.size * 2) / 3);
        ctx.restore();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const p of this.parts) {
      if (p.kind !== 5) continue;
      const k = p.life / p.max;
      ctx.globalAlpha = Math.min(1, k * 2.5);
      ctx.font = `900 ${p.size}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#0a0614';
      ctx.strokeText(p.text!, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text!, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  drawHud(ctx: CanvasRenderingContext2D) {
    ctx.textBaseline = 'alphabetic';
    // score
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#0a0614';
    const sc = Math.round(this.shownScore).toLocaleString();
    ctx.strokeText(sc, 14, 36);
    ctx.fillStyle = '#fff';
    ctx.fillText(sc, 14, 36);
    if (this.mult > 1) {
      ctx.font = '900 18px system-ui, sans-serif';
      const mx = 18 + ctx.measureText(sc).width * (26 / 18) + 6;
      ctx.fillStyle = `hsl(${40 + this.mult * 30} 100% 60%)`;
      ctx.strokeText(`×${this.mult}`, mx, 34);
      ctx.fillText(`×${this.mult}`, mx, 34);
      // chain timer
      ctx.fillStyle = 'rgba(255,255,255,.25)';
      ctx.fillRect(14, 42, 90, 3);
      ctx.fillStyle = '#ffe066';
      ctx.fillRect(14, 42, 90 * (this.chainT / 2), 3);
    }
    // hearts
    for (let i = 0; i < this.maxHp; i++) {
      const x = 22 + i * 24;
      const y = H - 26;
      ctx.fillStyle = i < this.hp ? '#ff4f6a' : 'rgba(255,255,255,.18)';
      ctx.beginPath();
      ctx.moveTo(x, y + 7);
      ctx.bezierCurveTo(x - 14, y - 3, x - 6, y - 12, x, y - 5);
      ctx.bezierCurveTo(x + 6, y - 12, x + 14, y - 3, x, y + 7);
      ctx.fill();
    }
    // bombs
    ctx.textAlign = 'right';
    ctx.font = '900 16px system-ui, sans-serif';
    for (let i = 0; i < this.bombs; i++) {
      const x = W - 20 - i * 22;
      const y = H - 28;
      ctx.drawImage(glow('#ffd23a', 6), x - 12, y - 12);
      ctx.fillStyle = '#ffd23a';
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, TAU);
      ctx.fill();
    }
    // weapon
    const wi = WEAPON_INFO[this.weapon];
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = wi.color;
    ctx.fillText(`${wi.name}`, W - 14, 24);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i < this.level ? wi.color : 'rgba(255,255,255,.2)';
      ctx.fillRect(W - 14 - (5 - i) * 14, 32, 11, 6);
    }
    if (this.overdrive > 0) {
      ctx.fillStyle = `hsl(${(this.time * 500) % 360} 100% 65%)`;
      ctx.fillText(`OVERDRIVE ${Math.ceil(this.overdrive)}`, W - 14, 56);
    }
    // sector / wave
    ctx.textAlign = 'center';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    const waveTxt = this.stage === 'waves' ? `WAVE ${this.wave + 1}/${WAVES_PER_SECTOR}` : this.stage === 'boss' || this.stage === 'warning' ? 'BOSS' : '';
    ctx.fillText(`SECTOR ${this.sector}  ${waveTxt}`, W / 2, H - 14);
    // boss bar
    const b = this.boss;
    if (b && b.dying <= 0) {
      const k = b.enter > 0 ? 1 - b.enter / 2.6 : b.hp / b.maxHp;
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(60, 64, W - 120, 12);
      const bg = ctx.createLinearGradient(60, 0, W - 60, 0);
      bg.addColorStop(0, '#ff2a5a');
      bg.addColorStop(1, '#ffb03a');
      ctx.fillStyle = bg;
      ctx.fillRect(62, 66, (W - 124) * Math.max(0, k), 8);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(60, 64, W - 120, 12);
      for (const f of [1 / 3, 2 / 3]) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(60 + (W - 120) * f, 62, 2, 16);
      }
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(b.name, W / 2, 58);
    }
    // warning
    if (this.stage === 'warning') {
      const on = Math.floor(this.stageT * 4) % 2 === 0;
      ctx.fillStyle = `rgba(255,30,60,${on ? 0.25 : 0.1})`;
      ctx.fillRect(0, H / 2 - 60, W, 120);
      ctx.fillStyle = '#ff3a5a';
      for (let x = -40 + ((this.stageT * 120) % 40); x < W + 40; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, H / 2 - 60);
        ctx.lineTo(x + 20, H / 2 - 60);
        ctx.lineTo(x + 10, H / 2 - 50);
        ctx.lineTo(x - 10, H / 2 - 50);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x, H / 2 + 50);
        ctx.lineTo(x + 20, H / 2 + 50);
        ctx.lineTo(x + 10, H / 2 + 60);
        ctx.lineTo(x - 10, H / 2 + 60);
        ctx.fill();
      }
      if (on) {
        ctx.font = '900 54px system-ui, sans-serif';
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#2a0008';
        ctx.strokeText('WARNING', W / 2, H / 2 + 18);
        ctx.fillStyle = '#ff3a5a';
        ctx.fillText('WARNING', W / 2, H / 2 + 18);
      }
    }
    // banner
    if (this.banner) {
      const bn = this.banner;
      const age = bn.max - bn.t;
      const a = Math.min(1, age * 4, bn.t * 2.5);
      const sc2 = 1 + Math.max(0, 0.4 - age) * 1.5;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(W / 2, H * 0.36);
      ctx.scale(sc2, sc2);
      ctx.font = '900 44px system-ui, sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#0a0614';
      ctx.strokeText(bn.text, 0, 0);
      ctx.fillStyle = bn.color;
      ctx.fillText(bn.text, 0, 0);
      if (bn.sub) {
        ctx.font = '700 18px system-ui, sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeText(bn.sub, 0, 32);
        ctx.fillStyle = '#fff';
        ctx.fillText(bn.sub, 0, 32);
      }
      ctx.restore();
    }
  }
}

/** Draws a ship by itself, for the ship picker. */
const previewGames = new Map<ShipId, Game>();
export function drawShipPreview(canvas: HTMLCanvasElement, ship: ShipId, t: number) {
  let g = previewGames.get(ship);
  if (!g) {
    g = new Game(ship);
    previewGames.set(ship, g);
  }
  g.px = canvas.width / 2;
  g.py = canvas.height / 2 - 6;
  g.time = t;
  g.inv = 0;
  g.drones = 0;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  g.drawPlayer(ctx);
}
