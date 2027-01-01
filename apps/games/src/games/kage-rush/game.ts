// Kage Rush rules: the run, the ninja's moves, the world builder and collisions. No DOM here.
import { seeded } from '../../net/together';
import { advanced, gameEvent, modOn, offerCards, perk, type Card } from '../../hub/mods/state';
import { play, setMusicMood } from './audio';
import { dashCooldown, feverTime, goldChance, kiGain, magnetTime, ZONE_LEN, ZONES, type UpgradeId } from './data';

export const H = 450; // the view is always 450 world units tall
export const G = 2700; // gravity
const JUMP_V = 940;
const DJUMP_V = 820;
const WALL_V = 640; // wall-run climb speed
const WALL_TIME = 0.75;
const PW = 26; // ninja width
const PH = 54; // standing height
const PH_SLIDE = 26;
const DASH_TIME = 0.26;
const SLASH_TIME = 0.2;
const SLASH_CD = 0.3;
export const PX_PER_M = 40;

export type SolidKind = 'plat' | 'wall' | 'crate';
export interface Solid {
  kind: SolidKind;
  x: number;
  w: number;
  y: number; // top
  h: number; // Infinity for platforms (they go down out of view)
  seed: number;
  broken?: boolean;
}

export type FoeKind = 'ninja' | 'drone' | 'spikes' | 'laser' | 'star' | 'oni';
export interface Foe {
  kind: FoeKind;
  x: number;
  y: number; // feet / center for flyers
  baseY: number;
  vx: number;
  vy: number;
  t: number;
  cd: number;
  hp: number;
  dead: boolean;
  reflected?: boolean;
  /** The Oni King, who jumps in every 1,000 m in Advanced mode. */
  king?: boolean;
  /** Worth a pile of gold (Advanced mode). */
  golden?: boolean;
  w: number;
  h: number;
}

export interface Coin {
  x: number;
  y: number;
  gold: boolean;
  taken: boolean;
  t: number;
}

export type PowerKind = 'magnet' | 'shield' | 'double' | 'heart';
export interface Power {
  kind: PowerKind;
  x: number;
  y: number;
  taken: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  color: string;
  g: number;
  kind: 'dot' | 'spark' | 'ring' | 'smoke' | 'shard' | 'slash';
  rot?: number;
}

export interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  size: number;
}

export interface Ghost {
  x: number;
  y: number;
  pose: number;
  slide: boolean;
  life: number;
  color: string;
}

export interface Player {
  x: number;
  y: number;
  vy: number;
  onGround: boolean;
  coyote: number;
  jumpsLeft: number;
  slideT: number;
  dashT: number;
  dashCd: number;
  airDash: boolean;
  wall: Solid | null;
  wallT: number;
  wallFailed: Solid | null;
  slashT: number;
  slashCd: number;
  slashDir: number;
  inv: number;
  hearts: number;
  maxHearts: number;
  shield: boolean;
  magnetT: number;
  doubleT: number;
  feverT: number;
  ki: number;
  slamming: boolean;
  runPhase: number;
  lastGroundY: number;
  flip: number; // somersault angle on double jump
  scarf: { x: number; y: number; px: number; py: number }[];
}

export type Hint = 'jump' | 'slide' | 'wall' | 'slash' | 'gap' | 'fever';

export interface Events {
  onHint?: (h: Hint) => void;
  onZone?: (name: string) => void;
  onOver?: () => void;
}

/** The cards Advanced mode offers every 500 m. */
const CARDS: Card[] = [
  { id: 'blade', icon: '🗡️', name: 'Longer sword', note: 'Your slash reaches much farther.', max: 3 },
  { id: 'stars', icon: '✴️', name: 'Throwing stars', note: 'Every slash throws a star too.', max: 3 },
  { id: 'jump', icon: '🪽', name: 'Extra jump', note: 'One more jump in the air.', max: 3 },
  { id: 'gold', icon: '🪙', name: 'Golden touch', note: 'Coins are worth one more each.', max: 4 },
  { id: 'ki', icon: '🔮', name: 'Shadow heart', note: 'Your shadow power fills half as fast again.', max: 4 },
  { id: 'dash', icon: '💨', name: 'Quick feet', note: 'Dash again a third sooner.', max: 3 },
  { id: 'heal', icon: '❤️', name: 'Heart feast', note: 'All your hearts back, and one more.', max: 3 },
  { id: 'bubble', icon: '🛡️', name: 'Shield charm', note: 'A new shield every 12 seconds.', max: 1 },
];
/** While a rooftop is being built this is the run's own dice, so friends with the same seed get the same city. */
let dice: () => number = Math.random;
const rand = (a: number, b: number) => a + dice() * (b - a);
const chance = (p: number) => dice() < p;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class Run {
  p: Player;
  solids: Solid[] = [];
  foes: Foe[] = [];
  coins: Coin[] = [];
  powers: Power[] = [];
  parts: Particle[] = [];
  texts: FloatText[] = [];
  ghosts: Ghost[] = [];
  camX = 0;
  camY = 0;
  W = 800;
  time = 0;
  speed = 430;
  startX = 0;
  genX = 0;
  genY = 330;
  coinsGot = 0;
  kills = 0;
  combo = 0;
  comboT = 0;
  coinStreak = 0;
  coinStreakT = 0;
  shake = 0;
  hitstop = 0;
  flash = 0;
  flashColor = '#fff';
  over = false;
  overT = 0;
  zoneIdx = 0;
  hintsSeen = new Set<Hint>();
  wantHints: boolean;
  lv: Record<UpgradeId, number>;
  ev: Events;
  /** A real run, not the one behind the title. */
  live = false;
  /** One second wind each run: the first knockout leaves you with 1 heart. */
  private windUsed = false;
  private nextCard = 500;
  private nextKing = 1000;
  private bubbleT = 12;
  private ghostT = 0;
  private platCount = 0;

  constructor(lv: Record<UpgradeId, number>, wantHints: boolean, ev: Events, private seed = Math.floor(Math.random() * 2 ** 31)) {
    this.lv = lv;
    this.ev = ev;
    this.wantHints = wantHints;
    const maxHearts = 3 + lv.hearts;
    this.p = {
      x: 120,
      y: 330,
      vy: 0,
      onGround: true,
      coyote: 0,
      jumpsLeft: this.maxJumps(),
      slideT: 0,
      dashT: 0,
      dashCd: 0,
      airDash: true,
      wall: null,
      wallT: 0,
      wallFailed: null,
      slashT: 0,
      slashCd: 0,
      slashDir: 0,
      inv: 0,
      hearts: maxHearts,
      maxHearts,
      shield: lv.shield > 0,
      magnetT: 0,
      doubleT: 0,
      feverT: 0,
      ki: 0,
      slamming: false,
      runPhase: 0,
      lastGroundY: 330,
      flip: 0,
      scarf: Array.from({ length: 9 }, (_, i) => ({ x: -i * 6.5, y: 0, px: -i * 6.5, py: 0 })),
    };
    this.startX = this.p.x;
    // A long safe first rooftop.
    this.solids.push({ kind: 'plat', x: -400, w: 1500, y: 330, h: Infinity, seed: 1 });
    this.genX = 1100;
    this.genY = 330;
    for (let i = 0; i < 6; i++) this.coins.push({ x: 500 + i * 40, y: 300, gold: false, taken: false, t: 0 });
    this.camY = 330 - H * 0.64;
    setMusicMood(ZONES[0].music, false);
  }

  maxJumps() {
    if (this.live && modOn('airjumps')) return 99;
    return (this.lv.jump ? 3 : 2) + (this.live ? perk('jump') : 0);
  }
  get meters() {
    return Math.max(0, Math.floor((this.p.x - this.startX) / PX_PER_M));
  }
  get dashMax() {
    if (this.live && modOn('dashes')) return 0.05;
    return dashCooldown(this.lv.dash) * Math.pow(0.67, this.live ? perk('dash') : 0);
  }
  get playerH() {
    return this.p.slideT > 0 ? PH_SLIDE : PH;
  }

  // ---------- input ----------
  jump() {
    const p = this.p;
    if (this.over) return;
    if (p.wall) {
      // wall kick: a big boost up the wall
      p.vy = -JUMP_V * 1.05;
      p.wallT = Math.max(0, p.wallT - 0.25);
      this.burst(p.x + PW / 2, p.y - 20, 8, '#ffffff', 'spark');
      play('djump');
      return;
    }
    if (p.onGround || p.coyote > 0) {
      p.vy = -JUMP_V;
      p.onGround = false;
      p.coyote = 0;
      p.jumpsLeft = this.maxJumps() - 1;
      p.slideT = 0;
      this.burst(p.x, p.y, 6, 'rgba(255,255,255,.7)', 'smoke');
      play('jump');
    } else if (p.jumpsLeft > 0) {
      p.vy = -DJUMP_V;
      p.jumpsLeft--;
      p.slamming = false;
      p.flip = Math.PI * 2;
      this.ring(p.x, p.y - 10, '#bfefff');
      play('djump');
    }
  }

  slide() {
    const p = this.p;
    if (this.over || p.wall) return;
    if (p.onGround) {
      if (p.slideT <= 0) play('slide');
      p.slideT = 0.6;
    } else if (!p.slamming && p.dashT <= 0) {
      p.slamming = true;
      p.vy = Math.max(p.vy, 1300);
    }
  }

  dash() {
    const p = this.p;
    if (this.over || p.dashCd > 0 || p.wall) return;
    if (!p.onGround && !p.airDash) return;
    p.dashT = DASH_TIME;
    p.dashCd = this.dashMax;
    if (!p.onGround) p.airDash = false;
    p.vy = 0;
    p.slamming = false;
    this.shake = Math.max(this.shake, 5);
    this.ring(p.x, p.y - 26, '#ffffff');
    play('dash');
  }

  slash() {
    const p = this.p;
    if (this.over || p.slashCd > 0) return;
    p.slashT = SLASH_TIME;
    p.slashCd = SLASH_CD;
    p.slashDir = 1 - p.slashDir;
    play('slash');
    // instant hit check so fast taps feel snappy
    this.slashHits();
    const stars = this.live ? perk('stars') + (modOn('stars') ? 2 : 0) : 0;
    for (let i = 0; i < stars; i++) {
      const s = this.foe('star', p.x + 30, p.y - 30 + (i - (stars - 1) / 2) * 16, 16, 16);
      s.reflected = true;
      s.vx = 1300;
      s.vy = (i - (stars - 1) / 2) * 60;
    }
  }

  fever() {
    const p = this.p;
    if (this.over || p.ki < 1 || p.feverT > 0) return;
    p.ki = 0;
    p.feverT = feverTime(this.lv.ki);
    this.flash = 0.6;
    this.flashColor = '#b48cff';
    this.shake = 14;
    this.text(p.x, p.y - 80, 'SHADOW MODE!', '#e0c8ff', 30);
    play('fever');
    setMusicMood(ZONES[this.zoneIdx].music, true);
  }

  // ---------- world building ----------
  private gen() {
    while (this.genX < this.camX + this.W * 2.5) {
      dice = seeded(this.seed, this.platCount);
      this.genPlatform();
      dice = Math.random;
    }
  }

  private genPlatform() {
    const sp = this.speedAt(this.genX);
    const d = clamp((this.genX - this.startX) / PX_PER_M / 2500, 0, 1);
    this.platCount++;
    const gap = sp * rand(0.22, 0.42 + 0.33 * d);
    const x = this.genX + gap;
    const y = clamp(this.genY + rand(-90, 80), 230, 370);
    const w = rand(700, 1300) * (sp / 430) * (1 - d * 0.25);
    const seed = Math.floor(dice() * 1e9);
    this.solids.push({ kind: 'plat', x, w, y, h: Infinity, seed });
    this.genX = x + w;
    this.genY = y;

    // coins over the gap in an arc
    if (gap > 150) {
      const n = Math.floor(gap / 45);
      for (let i = 1; i < n; i++) {
        const f = i / n;
        this.addCoin(x - gap + f * gap, y - 40 - Math.sin(f * Math.PI) * 110);
      }
    }

    // stuff on the rooftop
    let cx = x + 260;
    const spacing = Math.max(300, sp * 0.8);
    let wallDone = false;
    while (cx < x + w - 200) {
      const r = dice();
      if (!wallDone && chance(0.18 + d * 0.1) && cx < x + w - 500) {
        // a tall wall to wall-run up, with coins up its face and a reward on top
        const wh = rand(110, 220);
        const ww = rand(70, 140);
        this.solids.push({ kind: 'wall', x: cx, w: ww, y: y - wh, h: wh, seed: Math.floor(dice() * 1e9) });
        for (let i = 1; i <= 4; i++) this.addCoin(cx - 18, y - (wh * i) / 4 - 10);
        for (let i = 0; i < 3; i++) this.addCoin(cx + 20 + i * 30, y - wh - 34);
        if (chance(0.4)) this.addPower(cx + ww / 2, y - wh - 120);
        wallDone = true;
        cx += ww + spacing;
        continue;
      }
      const weights: [() => number, number][] = [
        [() => this.addCrate(cx, y), 3],
        [() => this.addSpikes(cx, y), 2 + d * 2],
        [() => this.addLaser(cx, y), 1.5 + d * 2],
        [() => this.addNinja(cx, y), 2 + d * 2],
        [() => this.addDrone(cx, y), 1 + d * 2.5],
        [() => this.addOni(cx, y), d > 0.15 ? 0.6 + d : 0],
        [() => this.addCoinLine(cx, y), 2],
      ];
      const total = weights.reduce((s, w2) => s + w2[1], 0);
      let pick = r * total;
      for (const [fn, wgt] of weights) {
        pick -= wgt;
        if (pick <= 0) {
          cx += fn();
          break;
        }
      }
      cx += spacing * rand(0.85, 1.4);
    }
    if (chance(0.2)) this.addPower(x + w * rand(0.3, 0.7), y - 110);
  }

  private speedAt(x: number) {
    const m = Math.max(0, (x - this.startX) / PX_PER_M);
    return 430 + 470 * (1 - Math.exp(-m / 1600));
  }

  private addCoin(x: number, y: number) {
    this.coins.push({ x, y, gold: chance(goldChance(this.lv.luck)), taken: false, t: dice() * 6 });
  }
  private addCoinLine(x: number, y: number) {
    const n = 5 + Math.floor(dice() * 4);
    const wave = chance(0.5);
    for (let i = 0; i < n; i++) this.addCoin(x + i * 38, y - 30 - (wave ? Math.sin((i / (n - 1)) * Math.PI) * 50 : 0));
    return n * 38;
  }
  private addPower(x: number, y: number) {
    const kinds: PowerKind[] = ['magnet', 'shield', 'double', 'magnet', 'shield', 'heart'];
    this.powers.push({ kind: kinds[Math.floor(dice() * kinds.length)], x, y, taken: false });
  }
  private addCrate(x: number, y: number) {
    const stack = chance(0.3);
    this.solids.push({ kind: 'crate', x, w: 46, y: y - 46, h: 46, seed: 0 });
    if (stack) {
      this.solids.push({ kind: 'crate', x: x + 46, w: 46, y: y - 46, h: 46, seed: 1 });
      this.solids.push({ kind: 'crate', x: x + 23, w: 46, y: y - 92, h: 46, seed: 2 });
      for (let i = 0; i < 3; i++) this.addCoin(x + 20 + i * 26, y - 130);
    } else {
      for (let i = 0; i < 3; i++) this.addCoin(x - 20 + i * 40, y - 90 - (i === 1 ? 20 : 0));
    }
    return stack ? 92 : 46;
  }
  private foe(kind: FoeKind, x: number, y: number, w: number, h: number, hp = 1): Foe {
    const f: Foe = { kind, x, y, baseY: y, vx: 0, vy: 0, t: dice() * 6, cd: rand(0.4, 1.2), hp, dead: false, w, h };
    this.foes.push(f);
    return f;
  }
  private addSpikes(x: number, y: number) {
    const w = chance(0.5) ? 60 : 100;
    this.foe('spikes', x, y, w, 20);
    return w;
  }
  private addLaser(x: number, y: number) {
    this.foe('laser', x, y, 18, 0);
    for (let i = 0; i < 4; i++) this.addCoin(x - 50 + i * 40, y - 14);
    return 20;
  }
  private addNinja(x: number, y: number) {
    const f = this.foe('ninja', x, y, 28, 52);
    if (this.live && advanced() && chance(0.14)) f.golden = true;
    return 30;
  }
  private addDrone(x: number, y: number) {
    this.foe('drone', x, y - rand(55, 95), 40, 26);
    return 40;
  }
  private addOni(x: number, y: number) {
    this.foe('oni', x, y, 48, 78, 3);
    return 50;
  }

  // ---------- effects ----------
  burst(x: number, y: number, n: number, color: string, kind: Particle['kind'] = 'dot', power = 260) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = rand(0.3, 1) * power;
      const life = rand(0.3, 0.7);
      this.parts.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - (kind === 'smoke' ? 60 : 0),
        life,
        max: life,
        r: kind === 'smoke' ? rand(6, 12) : kind === 'shard' ? rand(4, 8) : rand(2, 4),
        color,
        g: kind === 'smoke' ? -100 : kind === 'shard' ? 1400 : 300,
        kind,
        rot: Math.random() * 6,
      });
    }
  }
  ring(x: number, y: number, color: string) {
    this.parts.push({ x, y, vx: 0, vy: 0, life: 0.35, max: 0.35, r: 10, color, g: 0, kind: 'ring' });
  }
  text(x: number, y: number, text: string, color: string, size = 18) {
    this.texts.push({ x, y, text, color, life: 1, size });
  }

  // ---------- hits ----------
  private killFoe(f: Foe, how: 'slash' | 'dash' | 'stomp' | 'fever' | 'star' | 'slam') {
    if (f.kind === 'spikes' || f.kind === 'laser') return;
    if (f.kind === 'oni' && ((how !== 'fever' && how !== 'slam') || f.king)) {
      f.hp -= this.live && modOn('mega') ? 9 : 1;
      f.vx = 120;
      if (f.king && f.hp > 0) f.x = Math.max(f.x, this.p.x) + 260; // he jumps back for more
      this.burst(f.x, f.y - 40, 10, '#ffd36b', 'spark');
      this.hitstop = 0.05;
      this.shake = Math.max(this.shake, 6);
      play('kill', 0);
      if (f.hp > 0) return;
    }
    f.dead = true;
    this.kills++;
    if (this.live && f.kind !== 'star') gameEvent('ko', 1);
    if (f.king || f.golden) {
      for (let i = 0; i < (f.king ? 30 : 8); i++) this.coins.push({ x: f.x + rand(-60, 260), y: f.y - rand(20, 160), gold: true, taken: false, t: 0 });
      this.text(f.x, f.y - 120, f.king ? '👑 KING BEATEN!' : 'GOLDEN NINJA!', '#ffd36b', f.king ? 34 : 22);
    }
    this.combo++;
    this.comboT = 2.2;
    const cy = f.kind === 'drone' || f.kind === 'star' ? f.y : f.y - f.h / 2;
    this.burst(f.x, cy, f.kind === 'star' ? 6 : 18, f.kind === 'drone' ? '#3cf2ff' : '#ff4a5a', 'spark', 380);
    this.burst(f.x, cy, 6, 'rgba(40,40,60,.8)', 'smoke');
    if (f.kind !== 'star') {
      this.burst(f.x, cy, 6, f.kind === 'drone' ? '#8a96a8' : '#2a1a24', 'shard', 300);
      this.hitstop = 0.06;
      this.shake = Math.max(this.shake, 8);
      const gain = f.kind === 'oni' ? 0.25 : 0.12;
      this.addKi(gain);
      const label = this.combo > 1 ? `${this.combo}x COMBO!` : how === 'stomp' ? 'STOMP!' : how === 'dash' ? 'DASH KILL!' : 'SLASH!';
      this.text(f.x, cy - 30, label, this.combo > 2 ? '#ffd36b' : '#ffffff', 16 + Math.min(this.combo, 8) * 2);
      // enemies drop coins
      for (let i = 0; i < (f.kind === 'oni' ? 6 : 2); i++) {
        this.coins.push({ x: f.x + rand(-20, 20), y: cy + rand(-20, 10), gold: f.kind === 'oni' && i === 0, taken: false, t: 0 });
      }
    }
    play('kill', this.combo);
  }

  private addKi(n: number) {
    const p = this.p;
    if (p.feverT > 0) return;
    const before = p.ki;
    p.ki = Math.min(1, p.ki + n * kiGain(this.lv.ki) * (this.live ? (1 + perk('ki') * 0.5) * (modOn('ki') ? 6 : 1) : 1));
    if (before < 1 && p.ki >= 1) {
      this.text(p.x, p.y - 90, 'KI FULL! Press E', '#e0c8ff', 20);
      this.hint('fever');
    }
  }

  private hurt(what: string) {
    const p = this.p;
    if (p.inv > 0 || p.dashT > 0 || p.feverT > 0 || this.over || (this.live && modOn('god'))) return false;
    if (p.shield) {
      p.shield = false;
      p.inv = 1;
      this.ring(p.x, p.y - 27, '#7ae8ff');
      this.burst(p.x, p.y - 27, 20, '#7ae8ff', 'spark');
      this.text(p.x, p.y - 70, 'SHIELD!', '#7ae8ff');
      this.shake = 8;
      play('deflect');
      return true;
    }
    p.hearts--;
    p.inv = 1.4;
    this.combo = 0;
    this.shake = 16;
    this.flash = 0.35;
    this.flashColor = '#ff2a3a';
    this.hitstop = 0.1;
    this.burst(p.x, p.y - 27, 14, '#ff4a5a', 'spark');
    this.text(p.x, p.y - 70, what, '#ff8a8a');
    play('hurt');
    if (p.hearts <= 0 && !this.secondWind()) this.die();
    return true;
  }

  private die() {
    this.over = true;
    this.overT = 0;
    this.p.hearts = 0;
    this.burst(this.p.x, this.p.y - 27, 40, '#ff4a5a', 'spark', 500);
    this.burst(this.p.x, this.p.y - 27, 14, 'rgba(30,30,40,.9)', 'smoke', 200);
    play('over');
    this.ev.onOver?.();
  }

  private secondWind() {
    if (!this.live || this.windUsed) return false;
    const p = this.p;
    this.windUsed = true;
    p.hearts = 1;
    p.inv = 2.5;
    this.ring(p.x, p.y - 27, '#7dff8a');
    this.text(p.x, p.y - 100, 'SECOND WIND!', '#7dff8a', 22);
    return true;
  }

  private rescue() {
    const p = this.p;
    if (p.feverT > 0) {
      // Shadow Mode never falls; shouldn't happen, but just in case
    }
    if (!(this.live && modOn('god'))) p.hearts--;
    this.combo = 0;
    if (p.hearts <= 0 && !this.secondWind()) {
      this.die();
      return;
    }
    // the grappling hook pulls you to the next rooftop
    const next = this.solids.find((s) => s.kind === 'plat' && s.x + s.w > p.x + 40);
    if (next) {
      const fromX = p.x;
      const fromY = p.y;
      p.x = Math.max(p.x, next.x + 30);
      p.y = next.y;
      p.vy = 0;
      p.onGround = true;
      p.wall = null;
      p.wallFailed = null;
      for (let i = 0; i < 14; i++) {
        const f = i / 13;
        this.parts.push({ x: fromX + (p.x - fromX) * f, y: fromY + (p.y - 30 - fromY) * f, vx: 0, vy: 0, life: 0.5, max: 0.5, r: 3, color: '#d8c8a8', g: 0, kind: 'dot' });
      }
    }
    p.inv = Math.max(p.inv, 2);
    this.flash = 0.3;
    this.flashColor = '#ffffff';
    this.shake = 10;
    this.text(p.x, p.y - 80, 'GRAPPLE SAVE! -1 ❤', '#ffd36b', 20);
    play('rescue');
  }

  private hint(h: Hint) {
    if (!this.wantHints || this.hintsSeen.has(h)) return;
    this.hintsSeen.add(h);
    this.ev.onHint?.(h);
  }

  private box() {
    const p = this.p;
    const h = this.playerH;
    return { l: p.x - PW / 2, r: p.x + PW / 2, t: p.y - h, b: p.y };
  }

  private slashHits() {
    const p = this.p;
    const l = p.x - 20;
    const r = p.x + 115 + (this.live ? perk('blade') * 45 + (modOn('blade') ? 130 : 0) : 0);
    const t = p.y - this.playerH - 40;
    const b = p.y + 12;
    let hit = false;
    for (const f of this.foes) {
      if (f.dead) continue;
      const fb = this.foeBox(f);
      if (fb.r < l || fb.l > r || fb.b < t || fb.t > b) continue;
      if (f.kind === 'star') {
        if (!f.reflected) {
          f.reflected = true;
          f.vx = 900;
          f.vy = -60;
          this.burst(f.x, f.y, 10, '#ffffff', 'spark');
          this.text(f.x, f.y - 20, 'DEFLECT!', '#bfefff', 16);
          this.addKi(0.05);
          play('deflect');
          hit = true;
        }
      } else if (f.kind !== 'spikes' && f.kind !== 'laser') {
        this.killFoe(f, 'slash');
        hit = true;
      }
    }
    for (const s of this.solids) {
      if (s.kind !== 'crate' || s.broken) continue;
      if (s.x + s.w < l || s.x > r || s.y + s.h < t || s.y > b) continue;
      this.breakCrate(s);
      hit = true;
    }
    if (hit) this.shake = Math.max(this.shake, 4);
  }

  private breakCrate(s: Solid) {
    s.broken = true;
    this.burst(s.x + s.w / 2, s.y + s.h / 2, 10, '#a8743a', 'shard', 340);
    this.burst(s.x + s.w / 2, s.y + s.h / 2, 4, 'rgba(200,180,150,.6)', 'smoke');
    if (chance(0.5)) this.coins.push({ x: s.x + s.w / 2, y: s.y + 10, gold: false, taken: false, t: 0 });
    this.addKi(0.03);
    play('break');
  }

  foeBox(f: Foe) {
    switch (f.kind) {
      case 'drone':
      case 'star':
        return { l: f.x - f.w / 2, r: f.x + f.w / 2, t: f.y - f.h / 2, b: f.y + f.h / 2 };
      case 'laser':
        return { l: f.x - 6, r: f.x + 6, t: f.y - 230, b: f.y - 34 };
      case 'spikes':
        return { l: f.x + 4, r: f.x + f.w - 4, t: f.y - 14, b: f.y };
      default:
        return { l: f.x - f.w / 2, r: f.x + f.w / 2, t: f.y - f.h, b: f.y };
    }
  }

  // ---------- the step ----------
  update(dt: number) {
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      this.updateFx(dt * 0.15);
      return;
    }
    this.time += dt;
    if (this.over) {
      this.overT += dt;
      this.updateFx(dt);
      return;
    }
    const steps = Math.ceil(dt / (1 / 240));
    const sdt = dt / steps;
    for (let i = 0; i < steps && !this.over; i++) this.step(sdt);
    this.updateFx(dt);
    this.gen();
    this.prune();
  }

  private step(dt: number) {
    const p = this.p;
    this.speed = this.speedAt(p.x) * (this.live && modOn('sleepy') ? 0.7 : 1);
    if (this.live && advanced()) this.stepAdvanced(dt);
    const fever = p.feverT > 0;

    // timers
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.slashCd = Math.max(0, p.slashCd - dt);
    p.inv = Math.max(0, p.inv - dt);
    p.magnetT = Math.max(0, p.magnetT - dt);
    p.doubleT = Math.max(0, p.doubleT - dt);
    p.coyote = Math.max(0, p.coyote - dt);
    p.flip = Math.max(0, p.flip - dt * 16);
    if (p.slashT > 0) {
      p.slashT -= dt;
      this.slashHits();
    }
    if (p.slideT > 0) p.slideT -= dt;
    if (p.feverT > 0) {
      p.feverT -= dt;
      if (p.feverT <= 0) {
        setMusicMood(ZONES[this.zoneIdx].music, false);
        p.inv = 1;
        this.text(p.x, p.y - 70, 'Shadow Mode over', '#e0c8ff', 14);
      }
    }
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }
    if (this.coinStreakT > 0) {
      this.coinStreakT -= dt;
      if (this.coinStreakT <= 0) this.coinStreak = 0;
    }

    // horizontal
    const dashing = p.dashT > 0;
    if (dashing) p.dashT -= dt;
    let vx = this.speed * (fever ? 1.45 : 1) * (dashing ? 2.5 : 1);
    if (p.wall) vx = 0;
    const box = this.box();
    let nx = p.x + vx * dt;
    for (const s of this.solids) {
      if (s.broken) continue;
      if (box.b <= s.y + 4 || box.t >= s.y + s.h) continue; // not level with it
      if (box.r <= s.x + 0.01 && nx + PW / 2 > s.x) {
        if (s.kind === 'crate') {
          if (dashing || fever) {
            this.breakCrate(s);
            continue;
          }
          this.breakCrate(s);
          this.hurt('OUCH!');
          continue;
        }
        nx = s.x - PW / 2 - 0.01;
        if (!p.wall && s !== p.wallFailed && !this.over) {
          p.wall = s;
          p.wallT = 0;
          p.vy = -WALL_V;
          p.slideT = 0;
          p.dashT = 0;
          p.slamming = false;
          play('wall');
          this.hint('wall');
        }
      }
    }
    p.x = nx;

    // vertical
    if (p.wall) {
      const s = p.wall;
      p.wallT += dt;
      p.vy = Math.min(p.vy + G * 0.25 * dt, -WALL_V * 0.85);
      p.y += p.vy * dt;
      if (Math.random() < 0.4) this.parts.push({ x: p.x + PW / 2, y: p.y, vx: rand(-30, 30), vy: rand(20, 80), life: 0.3, max: 0.3, r: 2, color: 'rgba(255,255,255,.6)', g: 0, kind: 'dot' });
      if (p.y <= s.y) {
        // over the top!
        p.y = s.y - 0.5;
        p.vy = -380;
        p.wall = null;
        p.x += 2;
        p.jumpsLeft = this.maxJumps() - 1;
        p.airDash = true;
        this.text(p.x, p.y - 60, 'WALL RUN!', '#bfefff', 16);
        this.addKi(0.04);
      } else if (p.wallT > WALL_TIME) {
        p.wallFailed = s;
        p.wall = null;
        p.vy = 0;
      }
    } else {
      if (dashing) p.vy = 0;
      else p.vy += G * dt * (p.vy < 0 ? 1 : 1.15) * (this.live && modOn('moon') ? 0.55 : 1);
      if (p.slamming) p.vy = Math.max(p.vy, 1500);
      const ny = p.y + p.vy * dt;
      let landY = Infinity;
      let landS: Solid | null = null;
      if (p.vy >= 0) {
        for (const s of this.solids) {
          if (s.broken) continue;
          if (p.x + PW / 2 <= s.x || p.x - PW / 2 >= s.x + s.w) continue;
          if (p.y <= s.y + 0.5 && ny >= s.y && s.y < landY) {
            landY = s.y;
            landS = s;
          }
        }
      }
      // Shadow Mode runs on a bridge of shadow across gaps
      if (fever && !landS && ny >= p.lastGroundY && p.y <= p.lastGroundY + 0.5) {
        landY = p.lastGroundY;
      }
      const wasGround = p.onGround;
      if (landY < Infinity) {
        p.y = landY;
        if (!wasGround && p.vy > 500) {
          this.burst(p.x, p.y, 5, 'rgba(255,255,255,.6)', 'smoke', 120);
          play('land');
        }
        if (p.slamming) this.slam();
        p.vy = 0;
        p.onGround = true;
        p.jumpsLeft = this.maxJumps();
        p.airDash = true;
        p.wallFailed = null;
        p.lastGroundY = landY;
      } else {
        if (p.onGround) p.coyote = 0.09;
        p.y = ny;
        p.onGround = false;
      }
    }

    // run animation and scarf
    if (p.onGround) p.runPhase += dt * this.speed * 0.035;
    this.updateScarf(dt, vx);

    // after-images while dashing or in Shadow Mode
    this.ghostT -= dt;
    if ((dashing || fever) && this.ghostT <= 0) {
      this.ghostT = 0.03;
      this.ghosts.push({ x: p.x, y: p.y, pose: p.runPhase, slide: p.slideT > 0, life: 0.3, color: fever ? `hsl(${(this.time * 400) % 360},100%,70%)` : '#9fe8ff' });
    }

    // foes
    this.updateFoes(dt);

    // coins
    const magnet = p.magnetT > 0 || fever || (this.live && modOn('magnet'));
    const pcY = p.y - this.playerH / 2;
    for (const c of this.coins) {
      if (c.taken) continue;
      c.t += dt;
      const dx = p.x - c.x;
      const dy = pcY - c.y;
      const d2 = dx * dx + dy * dy;
      if (magnet && d2 < 260 * 260) {
        const d = Math.sqrt(d2) || 1;
        const pull = 1100 * dt;
        c.x += (dx / d) * Math.min(d, pull) + vx * dt;
        c.y += (dy / d) * Math.min(d, pull);
      }
      if (Math.abs(dx) < 26 && Math.abs(dy) < this.playerH / 2 + 14) {
        c.taken = true;
        const v = ((c.gold ? 5 : 1) + (this.live ? perk('gold') : 0)) * (p.doubleT > 0 ? 2 : 1) * (this.live && modOn('rich') ? 5 : 1);
        if (this.live) gameEvent('coin', v);
        this.coinsGot += v;
        this.coinStreak++;
        this.coinStreakT = 0.6;
        this.addKi(0.008);
        this.parts.push({ x: c.x, y: c.y, vx: 0, vy: -40, life: 0.3, max: 0.3, r: 8, color: c.gold ? '#ffe066' : '#ffd36b', g: 0, kind: 'ring' });
        if (c.gold || p.doubleT > 0) this.text(c.x, c.y - 10, `+${v}`, '#ffe066', 14);
        play('coin', this.coinStreak);
      }
    }

    // power-ups
    for (const pw of this.powers) {
      if (pw.taken) continue;
      const dx = p.x - pw.x;
      const dy = pcY - pw.y;
      if (magnet && dx * dx + dy * dy < 200 * 200) {
        pw.x += dx * 6 * dt;
        pw.y += dy * 6 * dt;
      }
      if (Math.abs(dx) < 32 && Math.abs(dy) < this.playerH / 2 + 20) {
        pw.taken = true;
        this.burst(pw.x, pw.y, 16, '#ffffff', 'spark');
        play('power');
        if (pw.kind === 'magnet') {
          p.magnetT = magnetTime(this.lv.magnet);
          this.text(pw.x, pw.y - 20, 'MAGNET!', '#ff6a8a', 20);
        } else if (pw.kind === 'shield') {
          p.shield = true;
          this.text(pw.x, pw.y - 20, 'SHIELD!', '#7ae8ff', 20);
        } else if (pw.kind === 'double') {
          p.doubleT = 10;
          this.text(pw.x, pw.y - 20, 'DOUBLE COINS!', '#ffe066', 20);
        } else {
          if (p.hearts < p.maxHearts) {
            p.hearts++;
            this.text(pw.x, pw.y - 20, '+1 HEART!', '#ff6a7a', 20);
          } else {
            this.coinsGot += 25;
            this.text(pw.x, pw.y - 20, '+25 coins', '#ffe066', 20);
          }
        }
      }
    }

    // falling off the world
    if (p.y > this.camY + H + 140 || p.y > 900) this.rescue();

    // zones
    const z = Math.floor(this.meters / ZONE_LEN) % ZONES.length;
    if (z !== this.zoneIdx) {
      this.zoneIdx = z;
      setMusicMood(ZONES[z].music, p.feverT > 0);
      this.ev.onZone?.(ZONES[z].name);
      play('zone');
    }

    // camera
    const W = this.W;
    this.camX = p.x - W * 0.28;
    const targetY = p.y - H * 0.64;
    const groundTarget = p.wall ? p.y - H * 0.5 : p.onGround ? p.y - H * 0.64 : Math.min(this.camY, targetY);
    let ty = groundTarget;
    if (p.y - this.camY > H * 0.8) ty = p.y - H * 0.8;
    if (p.y - 60 - this.camY < H * 0.12) ty = p.y - 60 - H * 0.12;
    this.camY += (ty - this.camY) * Math.min(1, dt * 6);
  }

  /** Cards every 500 m, the Oni King every 1,000 m, and the shield charm. */
  private stepAdvanced(dt: number) {
    const p = this.p;
    if (this.meters >= this.nextCard && p.onGround) {
      this.nextCard += 500;
      offerCards(`${this.meters.toLocaleString()} m!`, CARDS, (id) => {
        if (id === 'heal') { p.maxHearts++; p.hearts = p.maxHearts; }
        if (id === 'bubble') p.shield = true;
      });
    }
    if (this.meters >= this.nextKing && p.onGround) {
      const s = this.solids.find((q) => q.kind === 'plat' && p.x + 520 > q.x + 60 && p.x + 520 < q.x + q.w - 420);
      if (s) {
        this.nextKing += 1000;
        const k = this.foe('oni', p.x + 520, s.y, 74, 118, 4 + Math.floor(this.meters / 2000));
        k.king = true;
        this.text(k.x, k.y - 150, '👑 ONI KING!', '#ff6a5a', 34);
        this.shake = 14;
        play('zone');
      }
    }
    if (perk('bubble') && !p.shield) {
      this.bubbleT -= dt;
      if (this.bubbleT <= 0) { this.bubbleT = 12; p.shield = true; this.ring(p.x, p.y - 27, '#7ae8ff'); }
    }
  }

  private slam() {
    const p = this.p;
    p.slamming = false;
    this.shake = 12;
    this.burst(p.x, p.y, 16, 'rgba(255,255,255,.7)', 'smoke', 300);
    this.ring(p.x, p.y, '#ffffff');
    play('slam');
    for (const f of this.foes) {
      if (f.dead || f.kind === 'spikes' || f.kind === 'laser') continue;
      if (Math.abs(f.x - p.x) < 140 && Math.abs(f.y - p.y) < 120) this.killFoe(f, 'slam');
    }
  }

  private updateFoes(dt: number) {
    const p = this.p;
    const pb = this.box();
    const fever = p.feverT > 0;
    const dashing = p.dashT > 0;
    for (const f of this.foes) {
      if (f.dead) continue;
      f.t += dt;
      const sx = f.x - p.x;
      if (f.kind === 'ninja') {
        if (sx < 700 && sx > 160) {
          f.cd -= dt;
          if (f.cd <= 0) {
            f.cd = rand(1.3, 2);
            const high = chance(0.55);
            const st = this.foe('star', f.x - 20, f.y - (high ? 40 : 14), 16, 16);
            st.vx = -360;
            play('click');
          }
        }
        if (sx < 500 && sx > 0) this.hint('slash');
      } else if (f.kind === 'oni') {
        // the big oni stomps toward you
        if (f.king) {
          f.cd -= dt;
          const s = this.solids.find((q) => q.kind === 'plat' && f.x > q.x - 10 && f.x < q.x + q.w + 10);
          f.y += ((s ? s.y : f.baseY) - f.y) * Math.min(1, dt * 10);
          if (s) f.baseY = s.y;
          if (f.cd <= 0 && sx > 160) {
            f.cd = 1.1;
            const st = this.foe('star', f.x - 40, f.y - (chance(0.5) ? 40 : 14), 16, 16);
            st.vx = -300;
            play('click');
          }
        }
        if (sx < 600) f.x -= 60 * dt;
        f.x += f.vx * dt;
        f.vx *= 0.9;
        if (sx < 500 && sx > 0) this.hint('slash');
      } else if (f.kind === 'drone') {
        f.y = f.baseY + Math.sin(f.t * 3) * 22;
        if (sx < 650) f.x -= 90 * dt;
      } else if (f.kind === 'star') {
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.reflected) {
          for (const o of this.foes) {
            if (o === f || o.dead || o.kind === 'star' || o.kind === 'spikes' || o.kind === 'laser') continue;
            const ob = this.foeBox(o);
            if (f.x > ob.l && f.x < ob.r && f.y > ob.t && f.y < ob.b) {
              this.killFoe(o, 'star');
              f.dead = true;
              break;
            }
          }
        }
        if (Math.abs(f.x - p.x) > 1600) f.dead = true;
      } else if (f.kind === 'laser') {
        if (sx < 500 && sx > 0) this.hint('slide');
      } else if (f.kind === 'spikes') {
        if (sx < 450 && sx > 0) this.hint('jump');
      }
      if (f.dead) continue;

      const fb = this.foeBox(f);
      if (pb.r < fb.l || pb.l > fb.r || pb.b < fb.t || pb.t > fb.b) continue;
      // touching!
      if (f.kind === 'laser' || f.kind === 'spikes') {
        if (fever || dashing) continue;
        if (this.hurt(f.kind === 'laser' ? 'ZAP!' : 'SPIKES!')) p.vy = Math.min(p.vy, -500);
        continue;
      }
      if (f.kind === 'star' && f.reflected) continue;
      if (fever || dashing) {
        this.killFoe(f, fever ? 'fever' : 'dash');
        continue;
      }
      // stomp from above
      if (p.vy > 0 && pb.b - fb.t < 22 && f.kind !== 'star') {
        if (f.kind === 'oni') {
          this.killFoe(f, 'stomp');
          p.vy = -760;
        } else {
          this.killFoe(f, 'stomp');
          p.vy = -700;
        }
        p.jumpsLeft = Math.max(p.jumpsLeft, 1);
        continue;
      }
      if (this.hurt(f.kind === 'star' ? 'SHURIKEN!' : 'OOF!')) {
        if (f.kind === 'star' || f.kind === 'drone') f.dead = true;
      }
    }
    // gap hint
    const next = this.solids.find((s) => s.kind === 'plat' && s.x > p.x);
    if (next && next.x - p.x < 380) this.hint('gap');
  }

  private scarfAnchorY = 0;
  private updateScarf(dt: number, vx: number) {
    // Scarf points are kept relative to the knot on the ninja's head, with wind blowing back.
    const p = this.p;
    const h = this.playerH;
    const ay = p.y - h + (p.slideT > 0 ? 8 : 10);
    const dy = ay - this.scarfAnchorY;
    this.scarfAnchorY = ay;
    const pts = p.scarf;
    pts[0].x = 0;
    pts[0].y = 0;
    const wind = -(500 + vx * 1.2);
    for (let i = 1; i < pts.length; i++) {
      const q = pts[i];
      if (Math.abs(dy) < 80) {
        q.y -= dy * 0.7;
        q.py -= dy * 0.7;
      }
      const wave = Math.sin(this.time * 16 - i * 0.8) * 500;
      const nx = q.x + (q.x - q.px) * 0.9 + wind * dt * dt;
      const ny = q.y + (q.y - q.py) * 0.9 + (250 + wave) * dt * dt;
      q.px = q.x;
      q.py = q.y;
      q.x = nx;
      q.y = ny;
    }
    const seg = 6.5;
    for (let k = 0; k < 4; k++) {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const ddx = b.x - a.x;
        const ddy = b.y - a.y;
        const d = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
        const diff = (d - seg) / d;
        if (i === 1) {
          b.x -= ddx * diff;
          b.y -= ddy * diff;
        } else {
          a.x += ddx * diff * 0.5;
          a.y += ddy * diff * 0.5;
          b.x -= ddx * diff * 0.5;
          b.y -= ddy * diff * 0.5;
        }
      }
    }
  }

  private updateFx(dt: number) {
    this.shake = Math.max(0, this.shake - dt * 40);
    this.flash = Math.max(0, this.flash - dt);
    for (const q of this.parts) {
      q.life -= dt;
      q.vx *= 1 - dt * 2;
      q.vy += q.g * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      if (q.kind === 'ring') q.r += dt * 260;
      if (q.rot !== undefined) q.rot += dt * 10;
    }
    this.parts = this.parts.filter((q) => q.life > 0);
    for (const t of this.texts) {
      t.life -= dt * 0.9;
      t.y -= dt * 50;
    }
    this.texts = this.texts.filter((t) => t.life > 0);
    for (const g of this.ghosts) g.life -= dt;
    this.ghosts = this.ghosts.filter((g) => g.life > 0);
  }

  private prune() {
    const cut = this.camX - 400;
    this.solids = this.solids.filter((s) => s.x + s.w > cut);
    this.foes = this.foes.filter((f) => !f.dead && f.x > cut);
    this.coins = this.coins.filter((c) => !c.taken && c.x > cut);
    this.powers = this.powers.filter((p) => !p.taken && p.x > cut);
  }
}
