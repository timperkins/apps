// Draws a Battle: sky, city, characters and all the flying bits.
import { write } from '../../../shared/icons';
import { bomb, COLOR, drawBot, drawChute, drawHead, drawHeart, drawHero, laserSword, star, type Pose } from './art';
import { type Battle, type Building, CELL, type GameEvent, type Hero, NAME, SLAM_RADIUS, TEAM } from './sim';
import { weather } from '../../../shared/levels';
import { blend, clouds, fillOf, finish, fire, glow, planet, puff, shadow, solid, wallBlock } from '../../../shared/real';

type Ctx = CanvasRenderingContext2D;

interface Theme {
  sky: [string, string, string];
  far: string;
  near: string;
  ground: [string, string];
  road: string;
  walls: [string, string, string][];
  glass: string;
  orbs: { x: number; y: number; r: number; color: string; ring?: string }[];
  window: 'round' | 'tall' | 'wide' | 'port';
  falling?: string;
  rising?: string;
}

const THEMES: Theme[] = [
  {
    sky: ['#2d3b8c', '#e58a6b', '#ffd59a'], far: '#d99a6c', near: '#b97748', ground: ['#e0a865', '#a86f3a'], road: '#8a5a33',
    walls: [['#f3d6a2', '#d3a96b', '#fff0cc'], ['#e9b98a', '#c08655', '#ffdcb8'], ['#d8c3a5', '#ab9270', '#f3e4cd'], ['#f0c27a', '#c48f45', '#ffe0a8']],
    glass: '#4a6fa5', window: 'round',
    orbs: [{ x: 0.7, y: 0.27, r: 44, color: '#fff3c4' }, { x: 0.82, y: 0.38, r: 27, color: '#ffc18a' }],
  },
  {
    sky: ['#0b1c4a', '#2f7fb5', '#c5f1ff'], far: '#8cc6e3', near: '#5fa3cc', ground: ['#f4fbff', '#a9d3ea'], road: '#7fb2d0',
    walls: [['#cdeffc', '#8ec9e6', '#f5fdff'], ['#a9d8f2', '#6ba9d3', '#dff4ff'], ['#d9e3f7', '#9fb0d6', '#ffffff'], ['#b8f0e6', '#79c4ba', '#e6fffa']],
    glass: '#ffd36b', window: 'tall', falling: '#ffffff',
    orbs: [{ x: 0.24, y: 0.24, r: 52, color: '#dff4ff', ring: '#9fd8f5' }],
  },
  {
    sky: ['#0a0620', '#3b1464', '#c23a8f'], far: '#331457', near: '#220c40', ground: ['#4b3a7a', '#231a45'], road: '#17102f',
    walls: [['#4c4f8f', '#31336a', '#7376c4'], ['#6b3f8f', '#472763', '#9a62c4'], ['#33617f', '#1f4059', '#5190b5'], ['#7a3b68', '#532445', '#ad5c96']],
    glass: '#7dfcff', window: 'wide',
    orbs: [{ x: 0.76, y: 0.25, r: 62, color: '#ff8fce', ring: '#ffd1ec' }, { x: 0.2, y: 0.17, r: 20, color: '#8fd6ff' }],
  },
  {
    sky: ['#0d0508', '#5a1410', '#ff6a1f'], far: '#4a1512', near: '#2c0c0c', ground: ['#5b3a38', '#2a1616'], road: '#1c0d0d',
    walls: [['#6f6a78', '#46424f', '#9b95a6'], ['#7d5a55', '#533733', '#a87f78'], ['#5a6478', '#394152', '#8591a8'], ['#786d5a', '#4e4637', '#a59a83']],
    glass: '#ffb02e', window: 'port', rising: '#ff9a3d',
    orbs: [{ x: 0.3, y: 0.24, r: 74, color: '#9c2a1c', ring: '#ff7a3a' }],
  },
  {
    // jungle moon
    sky: ['#1c3f3a', '#5f9a78', '#d6e6b0'], far: '#4f7d5a', near: '#2f5c3c', ground: ['#6f8a4a', '#3f5a2c'], road: '#4d4a34',
    walls: [['#b3a988', '#857b5c', '#d8cfb0'], ['#8fa07e', '#667658', '#b8c8a6'], ['#a08a6a', '#735f45', '#c8b08e'], ['#9aa39a', '#6d766d', '#c3ccc3']],
    glass: '#ffd98a', window: 'tall',
    orbs: [{ x: 0.7, y: 0.22, r: 66, color: '#d8b98a', ring: '#e8d6b0' }],
  },
  {
    // swamp world
    sky: ['#141c1a', '#3f5240', '#a3a878'], far: '#4a5a44', near: '#2c3a2c', ground: ['#5a6040', '#33382a'], road: '#2e3126',
    walls: [['#7f7a66', '#585444', '#a49f8a'], ['#6a7a6a', '#48564a', '#8fa08f'], ['#84705c', '#5c4c3c', '#a8937e'], ['#74787f', '#50545a', '#9a9ea6']],
    glass: '#b8ff8a', window: 'round',
    orbs: [{ x: 0.22, y: 0.26, r: 40, color: '#b8c08a' }],
  },
  {
    // the dark star: a steel moon in black space
    sky: ['#020308', '#0a0f1e', '#1d2a44'], far: '#2a313d', near: '#1b212b', ground: ['#4a515c', '#22272f'], road: '#14171c',
    walls: [['#5a616c', '#3c424b', '#838b97'], ['#6b6f78', '#484c54', '#949aa5'], ['#4c5564', '#323a47', '#717c8e'], ['#625a5a', '#443d3d', '#8a8080']],
    glass: '#ff4a3a', window: 'port',
    orbs: [{ x: 0.72, y: 0.24, r: 90, color: '#3f73b0' }, { x: 0.18, y: 0.18, r: 22, color: '#c9b08a', ring: '#e6d6b8' }],
  },
];

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  spin: number;
  a: number;
  t: number;
  life: number;
  kind: 'chunk' | 'dust' | 'spark' | 'ring' | 'word' | 'alien' | 'roof' | 'butt';
  color: string;
  text?: string;
  building?: number;
}

const SCALE = 2;

export class Renderer {
  private c: Ctx;
  private w = 0;
  private h = 0;
  private s = 1;
  private camX = 0;
  private camY = 0;
  private shake = 0;
  private bits: Bit[] = [];
  private cells: HTMLCanvasElement[][][] = [];
  private theme: Theme;
  private stars = Array.from({ length: 90 }, () => [Math.random(), Math.random(), Math.random()]);
  private flakes = Array.from({ length: 46 }, () => [Math.random(), Math.random(), 0.4 + Math.random() * 0.6]);
  private hills = Array.from({ length: 40 }, () => Math.random());
  private flash = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private battle: Battle,
    private touch: () => boolean,
  ) {
    this.c = canvas.getContext('2d')!;
    this.theme = THEMES[battle.level.look];
    this.makeCells();
    this.resize();
    this.camX = battle.me.x;
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    // Show the whole sky, or enough street on a narrow phone.
    this.s = Math.min(this.h / 800, this.w / 620);
    this.c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** Pre-draws each wall block: 4 colours, 4 looks, whole and cracked. */
  private makeCells(): void {
    const T = this.theme;
    this.cells = T.walls.map(([wall, dark, light]) =>
      [0, 1, 2, 3].map((look) =>
        [false, true].map((cracked) => {
          const cv = document.createElement('canvas');
          cv.width = cv.height = CELL * SCALE;
          const c = cv.getContext('2d')!;
          c.scale(SCALE, SCALE);
          const win =
            T.window === 'round' ? { w: look === 1 ? 13 : 19, h: look === 1 ? 13 : 19, round: 10 }
            : T.window === 'tall' ? { w: look === 1 ? 20 : 13, h: 24, round: 5 }
            : T.window === 'wide' ? { w: 28, h: look === 1 ? 10 : 19, round: 1 }
            : { w: 26, h: look === 1 ? 7 : 15, round: 3 };
          wallBlock(c, CELL, blend(wall, dark, 0.35), look + light.length, win, look === 3 ? null : look === 1 ? blend(T.glass, '#1a2430', 0.65) : T.glass, cracked);
          return cv;
        }),
      ),
    );
  }

  // ---- Turning events into flying bits ----

  private add(b: Partial<Bit> & Pick<Bit, 'kind' | 'x' | 'y'>): void {
    if (this.bits.length > 420 && b.kind !== 'word' && b.kind !== 'ring' && b.kind !== 'butt') return;
    this.bits.push({ vx: 0, vy: 0, r: 5, spin: 0, a: 0, t: 0, life: 1, color: '#fff', ...b });
  }

  word(text: string, x: number, y: number, color: string, size = 44, life = 1.1): void {
    this.add({ kind: 'word', x, y, vy: -45, text, color, r: size, life, a: (Math.random() - 0.5) * 0.25 });
  }

  private spray(kind: 'chunk' | 'dust' | 'spark', n: number, x: number, y: number, color: string, speed: number, r: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      this.add({
        kind, x: x + (Math.random() - 0.5) * 20, y: y + (Math.random() - 0.5) * 20,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - (kind === 'chunk' ? speed * 0.6 : 0),
        r: r * (0.5 + Math.random() * 0.8), spin: (Math.random() - 0.5) * 14, color, life: kind === 'spark' ? 0.35 : 0.7 + Math.random() * 0.6,
      });
    }
  }

  onEvent(e: GameEvent): void {
    const wall = (i: number): string => this.theme.walls[i][Math.random() < 0.5 ? 0 : 1];
    if (e.type === 'block') {
      this.spray('chunk', 5, e.x, e.y, wall(e.color), 260, 9);
      this.spray('dust', 2, e.x, e.y, this.theme.walls[e.color][2], 60, 20);
      // The folks inside hop out with an umbrella and float down, quite safe.
      if (Math.random() < 0.09) this.add({ kind: 'alien', x: e.x, y: e.y - 20, vx: (Math.random() - 0.5) * 70, vy: -120, life: 6, color: ['#7ee081', '#8fc7ff', '#ffb3e0'][Math.floor(Math.random() * 3)] });
    } else if (e.type === 'crack') this.spray('dust', 1, e.x, e.y, '#fff', 40, 9);
    else if (e.type === 'roof') this.add({ kind: 'roof', x: e.x, y: e.y, vx: (Math.random() - 0.5) * 260, vy: -420, spin: 4, life: 2.2, building: e.building });
    else if (e.type === 'spark' || e.type === 'deflect' || e.type === 'slice') {
      this.spray('spark', 6, e.x, e.y, e.type === 'slice' ? '#e29bff' : '#fff2a8', 280, 5);
      if (e.type === 'deflect') this.word('PING!', e.x, e.y, '#fff', 26, 0.6);
    } else if (e.type === 'boom') {
      this.shake = Math.max(this.shake, e.r / 14);
      this.add({ kind: 'ring', x: e.x, y: e.y, r: e.r, life: 0.35, color: '#fff2a8' });
      this.spray('dust', 7, e.x, e.y, '#ffb347', e.r * 2.4, 24);
      this.spray('dust', 5, e.x, e.y, '#ff6a2e', e.r * 1.8, 20);
      if (e.r > 150) {
        this.flash = 0.5;
        this.word('KABOOM!', e.x, e.y - 60, '#35d07f', 62);
      }
    } else if (e.type === 'botDown') {
      this.spray('chunk', 8, e.x, e.y, '#aab1c7', 300, 8);
      this.word('ZAP!', e.x, e.y - 20, '#ffd23e', 30, 0.7);
    } else if (e.type === 'hurt') this.spray('spark', 5, e.x, e.y, COLOR[e.hero], 240, 6);
    else if (e.type === 'ko') {
      this.shake = Math.max(this.shake, 9);
      for (let i = 0; i < 8; i++) this.spray('spark', 2, e.x, e.y, '#ffd23e', 420, 9);
      this.word('BONK!', e.x, e.y - 40, '#ffd23e', 52);
    } else if (e.type === 'boing') {
      this.word('BOING!', e.x, e.y - 70, '#fff', 42);
      this.spray('dust', 8, e.x, e.y, '#fff', 160, 16);
    } else if (e.type === 'slam') {
      this.shake = 14 + e.level * 5;
      this.flash = 0.35;
      this.add({ kind: 'butt', x: e.x, y: 14, r: 15 + e.level * 5, life: 14 });
      this.add({ kind: 'ring', x: e.x, y: 0, r: e.r * 1.5, life: 0.5, color: '#fff' });
      this.add({ kind: 'ring', x: e.x, y: 0, r: e.r, life: 0.6, color: COLOR[e.hero] });
      this.spray('dust', 16, e.x, -10, this.theme.ground[0], 420, 30);
      this.word(['BUTT SLAM!', 'BIG BUTT SLAM!', 'MEGA BUTT SLAM!'][e.level - 1], e.x, -190, '#ff8ae0', 58 + e.level * 5, 1.5);
      this.word('pffft', e.x + 70, -40, '#b6f09c', 30, 1.6);
    } else if (e.type === 'upgrade') {
      this.add({ kind: 'ring', x: e.x, y: e.y, r: 130, life: 0.6, color: '#ff8ae0' });
      this.spray('spark', 22, e.x, e.y, '#ff8ae0', 420, 9);
      this.word('UPGRADE!', e.x, e.y - 60, '#ff8ae0', 46, 1.6);
    } else if (e.type === 'heal') {
      this.spray('spark', 12, e.x, e.y, '#ff4d7a', 260, 8);
      this.word('+HEART', e.x, e.y - 20, '#ff8aa8', 30);
    }
  }

  // ---- One frame ----

  draw(dt: number): void {
    const { c, battle: b, s } = this;
    const me = b.me;
    const viewW = this.w / s;
    const viewH = this.h / s;
    // Leave street below the feet; on a touch screen the buttons sit there.
    const below = Math.max(90, Math.min(viewH - 640, viewH * (this.touch() ? 0.3 : 0.2)));
    const lead = me.ko ? 0 : me.face * 60;
    const tx = viewW >= b.width ? b.width / 2 : Math.max(viewW / 2, Math.min(b.width - viewW / 2, me.x + lead));
    this.camX += (tx - this.camX) * Math.min(1, 5 * dt);
    const highest = me.chute || me.ko ? 0 : Math.max(0, -(me.y - 140) - (viewH - below));
    this.camY += (highest - this.camY) * Math.min(1, 9 * dt);
    this.shake = Math.max(0, this.shake - 40 * dt);
    this.flash = Math.max(0, this.flash - 2 * dt);

    this.drawSky(viewW, below);
    c.save();
    c.scale(s, s);
    const q = this.shake;
    c.translate(viewW / 2 - this.camX + (Math.random() - 0.5) * q, viewH - below + this.camY + (Math.random() - 0.5) * q);
    const left = this.camX - viewW / 2;
    this.drawGround(left, viewW, below + 60);
    for (const bit of this.bits) if (bit.kind === 'butt') this.drawBit(bit, dt);
    for (const bd of b.buildings) {
      if (bd.x + bd.cols.length * CELL > left - 20 && bd.x < left + viewW + 20) this.drawBuilding(bd);
    }
    for (const h of b.hearts) {
      c.save();
      c.translate(h.x + Math.sin(h.t * 2) * 8, h.y);
      if (h.y < -30) {
        c.scale(0.55, 0.55);
        c.translate(0, 68);
        drawChute(c, '#ff8aa8');
        c.translate(0, -68);
        c.scale(1.8, 1.8);
      }
      const k = 1 + Math.sin(h.t * 6) * 0.08;
      c.scale(k, k);
      drawHeart(c, 19);
      c.restore();
    }
    for (const bot of b.bots) {
      c.save();
      c.translate(bot.x, bot.y);
      if (bot.big) c.scale(2.4, 2.4);
      if (bot.y < 0) drawChute(c, '#8e95ad');
      c.scale(bot.face, 1);
      if (bot.hurt > 0) c.globalAlpha = 0.6;
      drawBot(c, b.time, bot.run, bot.hitCd > 1.25);
      c.restore();
    }
    for (const h of b.heroes) if (h.id !== b.player) this.drawPerson(h);
    this.drawPerson(me);
    this.drawShots();
    for (const bit of this.bits) if (bit.kind !== 'butt') this.drawBit(bit, dt);
    this.bits = this.bits.filter((x) => x.t < x.life);
    c.restore();
    this.drawWeather(dt);
    finish(c, this.w, this.h, 'rgba(255,236,205,0.16)', 0.42);
    weather(c, this.w, this.h, b.time, b.level.mood, this.camX * this.s, 0.7);
    this.drawArrows(viewW, viewH, below);
    if (this.flash > 0) {
      c.fillStyle = `rgba(255,255,255,${this.flash})`;
      c.fillRect(0, 0, this.w, this.h);
    }
  }

  private drawSky(viewW: number, below: number): void {
    const { c, w, h, theme: T, s } = this;
    const horizon = h - below * s + this.camY * s;
    const g = c.createLinearGradient(0, 0, 0, horizon);
    g.addColorStop(0, T.sky[0]);
    g.addColorStop(0.6, T.sky[1]);
    g.addColorStop(1, T.sky[2]);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff';
    for (const [x, y, r] of this.stars) {
      c.globalAlpha = (1 - y) * (0.5 + 0.5 * Math.sin(this.battle.time * 2 + r * 40));
      c.fillRect(x * w, y * horizon * 0.65, 1 + r * 2, 1 + r * 2);
    }
    c.globalAlpha = 1;
    for (const o of T.orbs) {
      const x = o.x * w - this.camX * s * 0.04;
      const y = o.y * horizon;
      const r = o.r * s * 1.2;
      planet(c, x, y, r, o.color, T.window === 'port' ? 'lava' : 'moon', o.ring);
    }
    const cl = blend(T.sky[2], '#ffffff', 0.35);
    clouds(c, w, horizon, (this.camX * s * 0.05 + this.battle.time * 4) / w, cl, blend(T.sky[1], '#0a0818', 0.35), 0.55, 6);
    // Two rows of far-off shapes that slide slower than the street.
    for (const [k, color, tall] of [[0.15, T.far, 210], [0.35, T.near, 120]] as const) {
      c.fillStyle = color;
      const step = 130 * s;
      const off = (this.camX - viewW / 2) * k * s;
      const first = Math.floor(off / step) - 1;
      c.beginPath();
      c.moveTo(0, horizon + 2);
      for (let i = first; i <= first + w / step + 3; i++) {
        const v = this.hills[(((i * 7 + (k > 0.2 ? 13 : 0)) % 40) + 40) % 40];
        const x = i * step - off;
        const y = horizon - (0.35 + v * 0.65) * tall * s;
        if (T.window === 'wide') {
          c.lineTo(x, y);
          c.lineTo(x + step * 0.72, y);
          c.lineTo(x + step * 0.72, horizon - 40 * s);
          c.lineTo(x + step, horizon - 40 * s);
        } else if (T.window === 'round') {
          c.lineTo(x - step * 0.5, y + 14 * s);
          c.lineTo(x - step * 0.12, y);
          c.lineTo(x, horizon - 50 * s);
        }
        else {
          c.lineTo(x, y);
          c.lineTo(x + step * 0.5, horizon - 30 * s);
        }
      }
      c.lineTo(w + step, horizon + 2);
      c.fillStyle = fillOf(c, T.window === 'wide' ? 'concrete' : T.window === 'tall' ? 'ice' : 'rock', -off, horizon, 260 * s, color);
      c.fill();
      // haze thickens toward the horizon
      const haze = c.createLinearGradient(0, horizon - tall * s, 0, horizon);
      haze.addColorStop(0, 'rgba(0,0,0,0)');
      haze.addColorStop(1, T.sky[2]);
      c.save();
      c.globalAlpha = k < 0.2 ? 0.75 : 0.45;
      c.fillStyle = haze;
      c.fill();
      c.restore();
    }
  }

  private drawGround(left: number, viewW: number, deep: number): void {
    const { c, theme: T } = this;
    const kind = T.window === 'round' ? 'sand' : T.window === 'tall' ? 'snow' : T.window === 'wide' ? 'concrete' : 'lava';
    c.fillStyle = fillOf(c, kind, 0, 0, 260, kind === 'sand' || kind === 'concrete' ? T.ground[0] : undefined);
    c.fillRect(left - 40, -4, viewW + 80, deep + 100);
    c.fillStyle = fillOf(c, 'asphalt', 0, 0, 200);
    c.fillRect(left - 40, 30, viewW + 80, 46);
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.fillRect(left - 40, 29, viewW + 80, 2);
    c.fillStyle = 'rgba(236,226,200,0.55)';
    for (let x = Math.floor((left - 40) / 90) * 90; x < left + viewW + 40; x += 90) c.fillRect(x, 51, 44, 4);
    const dark = c.createLinearGradient(0, -4, 0, deep + 60);
    dark.addColorStop(0, 'rgba(0,0,0,0.3)');
    dark.addColorStop(0.12, 'rgba(0,0,0,0)');
    dark.addColorStop(1, 'rgba(0,0,0,0.6)');
    c.fillStyle = dark;
    c.fillRect(left - 40, -4, viewW + 80, deep + 100);
  }

  private drawRoof(kind: number, w: number, color: number): void {
    const { c, theme: T } = this;
    const [wall, dark, light] = T.walls[color];
    c.lineWidth = 1.5;
    c.strokeStyle = dark;
    c.fillStyle = fillOf(c, 'metal', 0, 0, 60, wall);
    c.beginPath();
    if (kind === 0) {
      c.ellipse(0, 0, w * 0.4, 34, 0, Math.PI, 0);
      c.fill();
      c.stroke();
      c.fillStyle = light;
      c.beginPath();
      c.ellipse(-w * 0.15, -18, 9, 5, -0.5, 0, 7);
      c.fill();
    } else if (kind === 1) {
      c.rect(-3, -58, 6, 58);
      c.rect(-14, -36, 28, 5);
      c.fill();
      c.fillStyle = Math.sin(this.battle.time * 5) > 0 ? '#ff4545' : '#7a1f1f';
      c.beginPath();
      c.arc(0, -60, 6, 0, 7);
      c.fill();
    } else if (kind === 2) {
      c.rect(-4, -20, 8, 20);
      c.fill();
      c.stroke();
      c.beginPath();
      c.arc(6, -30, 22, 0.7, 3.8);
      c.closePath();
      c.fill();
      c.stroke();
    } else {
      c.moveTo(-w * 0.3, 0);
      c.lineTo(-w * 0.2, -26);
      c.lineTo(w * 0.2, -26);
      c.lineTo(w * 0.3, 0);
      c.fill();
      c.stroke();
      c.fillStyle = T.glass;
      c.fillRect(-w * 0.13, -19, w * 0.26, 9);
    }
  }

  private drawBuilding(b: Building): void {
    const { c } = this;
    c.fillStyle = 'rgba(0,0,0,.25)';
    c.fillRect(b.x - 6, -5, b.cols.length * CELL + 12, 9);
    const wide = b.cols.length * CELL;
    shadow(c, b.x + wide / 2 + 20, 2, wide * 0.75, 14, 0.7);
    b.cols.forEach((col, i) => {
      col.forEach((cell, r) => {
        const img = this.cells[b.color][cell.look][cell.hp < 2 ? 1 : 0];
        c.drawImage(img, b.x + i * CELL, -(r + 1) * CELL - cell.drop, CELL + 0.6, CELL + 0.6);
      });
    });
    // daylight from one side rounds the block
    const top = Math.max(0, ...b.cols.map((col) => col.length));
    const side = c.createLinearGradient(b.x, 0, b.x + wide, 0);
    side.addColorStop(0, 'rgba(255,240,210,0.16)');
    side.addColorStop(0.4, 'rgba(0,0,0,0)');
    side.addColorStop(1, 'rgba(0,0,10,0.5)');
    c.fillStyle = side;
    b.cols.forEach((col, i) => col.length && c.fillRect(b.x + i * CELL, -col.length * CELL, CELL + 0.6, col.length * CELL));
    if (top) {
      const foot = c.createLinearGradient(0, -60, 0, 0);
      foot.addColorStop(0, 'rgba(0,0,0,0)');
      foot.addColorStop(1, 'rgba(0,0,0,0.45)');
      c.fillStyle = foot;
      b.cols.forEach((col, i) => col.length && c.fillRect(b.x + i * CELL, -Math.min(60, col.length * CELL), CELL + 0.6, Math.min(60, col.length * CELL)));
    }
    if (b.roofOn) {
      c.save();
      c.translate(b.x + (b.cols.length * CELL) / 2, -b.rows * CELL);
      this.drawRoof(b.roof, b.cols.length * CELL, b.color);
      c.restore();
    }
  }

  private drawPerson(h: Hero): void {
    const { c, battle: b } = this;
    if (h.ko > 0 && h.ko < 1) return;
    // Where a butt slam is about to land.
    if (h.slam === 'hang' || h.slam === 'up' || h.slam === 'down') {
      const r = SLAM_RADIUS[h.butt];
      c.fillStyle = `rgba(255,60,140,${0.3 + Math.sin(b.time * 25) * 0.15})`;
      c.beginPath();
      c.ellipse(h.x, 8, r, 15, 0, 0, 7);
      c.fill();
    } else if (h.id !== 'derek' && !h.ko) {
      shadow(c, h.x + 6, h.grounded ? h.y + 2 : 3, 34, 8, 0.75);
    }
    c.save();
    c.translate(h.x, h.y);
    if (h.ko > 0) {
      c.translate(0, -35);
      c.rotate(h.ko * 9);
      c.translate(0, 35);
      c.globalAlpha = Math.min(1, h.ko - 1);
    } else if (h.safe > 0 && !h.slam && Math.sin(b.time * 35) > 0.3) c.globalAlpha = 0.45;
    if (h.chute) drawChute(c, COLOR[h.id]);
    if (h.id === 'derek' && !h.ko) c.rotate((h.vx / 400) * 0.2);
    const wins = b.winner === h.team;
    const pose: Pose = {
      t: b.time + h.x * 0.0001,
      run: h.run,
      moving: Math.abs(h.vx) > 30,
      air: !h.grounded && h.id !== 'derek',
      attack: h.attackT > 0 ? 1 - h.attackT / 0.24 : -1,
      slam: h.slam,
      butt: h.butt,
      dizzy: h.stun > 0 || h.ko > 0,
      dance: wins && !h.ko,
      thrown: h.id === 'kasen' && b.shots.some((s) => s.kind === 'blade'),
    };
    const k = h.hurt > 0 ? 1.12 : 1;
    c.scale(h.face * k, k);
    drawHero(c, h.id, pose);
    c.restore();
    if (h.ko || h.slam) return;
    // Name and health.
    const top = h.y - (h.id === 'derek' ? 70 : 122);
    const mine = h.id === b.player;
    const color = mine ? '#ffd23e' : TEAM[h.id] === 'bad' ? '#ff6b6b' : '#6be39b';
    c.font = `${mine ? 19 : 16}px "Lilita One", system-ui, sans-serif`;
    c.textAlign = 'center';
    c.lineWidth = 4;
    c.strokeStyle = 'rgba(15,10,35,.85)';
    write(c, mine ? `▼ ${NAME[h.id]}` : NAME[h.id], h.x, top, undefined, 'stroke');
    c.fillStyle = color;
    write(c, mine ? `▼ ${NAME[h.id]}` : NAME[h.id], h.x, top);
    if (mine) return;
    c.fillStyle = 'rgba(15,10,35,.75)';
    c.beginPath();
    c.roundRect(h.x - 28, top + 5, 56, 9, 4);
    c.fill();
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(h.x - 26, top + 7, Math.max(3, 52 * (h.hp / h.maxHp)), 5, 2);
    c.fill();
  }

  private drawShots(): void {
    const { c, battle: b } = this;
    for (const s of b.shots) {
      c.save();
      c.translate(s.x, s.y);
      if (s.kind === 'laser') {
        c.rotate(Math.atan2(s.vy, s.vx));
        c.fillStyle = s.team === 'good' ? '#4dff88' : '#ff4545';
        c.save();
        c.scale(1, 0.3);
        glow(c, 0, 0, 52, c.fillStyle as string, 1);
        c.restore();
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.ellipse(0, 0, 20, 1.8, 0, 0, 7);
        c.fill();
      } else if (s.kind === 'blob') {
        fire(c, 0, 0, 11, b.time);
      } else if (s.kind === 'blade') {
        c.rotate(b.time * 32);
        c.translate(-26, 0);
        laserSword(c, COLOR.kasen, 58);
      } else if (s.kind === 'missile') {
        c.rotate(Math.atan2(s.vy, s.vx));
        c.fillStyle = '#ffb52e';
        c.beginPath();
        c.ellipse(-24, 0, 13 + Math.random() * 6, 6, 0, 0, 7);
        c.fill();
        star(c, 0, 0, 19, '#ffd23e');
      } else {
        c.rotate(b.time * 9);
        bomb(c, s.kind === 'megabomb' ? 25 : 12, b.time);
      }
      c.restore();
    }
  }

  private drawBit(p: Bit, dt: number): void {
    const { c } = this;
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.a += p.spin * dt;
    const k = Math.max(0, 1 - p.t / p.life);
    c.save();
    c.translate(p.x, p.y);
    if (p.kind === 'chunk') {
      p.vy += 1300 * dt;
      if (p.y > 0 && p.vy > 0) {
        p.y = 0;
        p.vy *= -0.35;
        p.vx *= 0.6;
        p.spin *= 0.5;
      }
      c.rotate(p.a);
      c.globalAlpha = Math.min(1, k * 3);
      const q = p.r;
      solid(c, new Path2D(`M${-q} ${-q * 0.6} L${-q * 0.2} ${-q} L${q} ${-q * 0.5} L${q * 0.8} ${q * 0.7} L${-q * 0.3} ${q} L${-q * 0.9} ${q * 0.4} Z`), fillOf(c, 'concrete', p.x, p.y, 60, p.color), q * 0.4);
    } else if (p.kind === 'dust') {
      p.vx *= Math.exp(-3 * dt);
      p.vy *= Math.exp(-3 * dt);
      const hot = p.color === '#ffb347' || p.color === '#ff6a2e';
      if (hot && k > 0.45) glow(c, 0, 0, p.r * 2.6 * k, p.color, k);
      puff(c, 0, 0, p.r * (3 - k * 1.4), hot && k < 0.6 ? '#3a332f' : p.color, k * 0.75);
    } else if (p.kind === 'spark') {
      glow(c, 0, 0, p.r * 2.6 * k, p.color, 1);
    } else if (p.kind === 'ring') {
      c.globalAlpha = k;
      c.strokeStyle = p.color;
      c.lineWidth = 14 * k;
      c.beginPath();
      c.arc(0, 0, p.r * (1 - k * k), 0, 7);
      c.stroke();
    } else if (p.kind === 'word') {
      const pop = Math.min(1, p.t * 9);
      c.rotate(p.a);
      c.scale(pop, pop);
      c.globalAlpha = Math.min(1, k * 3);
      c.font = `${p.r}px "Lilita One", system-ui, sans-serif`;
      c.textAlign = 'center';
      c.lineJoin = 'round';
      c.lineWidth = p.r * 0.2;
      c.strokeStyle = '#17122b';
      write(c, p.text!, 0, 0, undefined, 'stroke');
      c.fillStyle = p.color;
      write(c, p.text!, 0, 0);
    } else if (p.kind === 'alien') {
      p.vy = Math.min(55, p.vy + 260 * dt);
      if (p.y > -2) {
        // Down on the street: run for it.
        p.y = -2;
        p.vx = (p.vx < 0 ? -1 : 1) * 150;
      }
      c.globalAlpha = Math.min(1, k * 5);
      const wave = Math.sin(p.t * 18) * 5;
      if (p.y < -4) {
        c.strokeStyle = '#17122b';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(0, -18);
        c.lineTo(0, -40);
        c.stroke();
        c.fillStyle = '#ffd23e';
        c.beginPath();
        c.arc(0, -36, 17, Math.PI, 0);
        c.fill();
        c.stroke();
      }
      c.fillStyle = p.color;
      c.strokeStyle = '#17122b';
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(0, -10, 8, 10, 0, 0, 7);
      c.fill();
      c.stroke();
      c.beginPath();
      c.moveTo(-7, -12);
      c.lineTo(-13, -18 + wave);
      c.moveTo(7, -12);
      c.lineTo(13, -18 - wave);
      c.stroke();
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(0, -13, 4.5, 0, 7);
      c.fill();
      c.fillStyle = '#17122b';
      c.beginPath();
      c.arc(1, -13, 2, 0, 7);
      c.fill();
    } else if (p.kind === 'roof') {
      p.vy += 1000 * dt;
      const b = this.battle.buildings[p.building!];
      c.globalAlpha = Math.min(1, k * 3);
      c.rotate(p.a);
      this.drawRoof(b.roof, b.cols.length * CELL, b.color);
    } else {
      // The butt print left in the street.
      c.globalAlpha = Math.min(1, k * 4) * 0.55;
      c.fillStyle = '#000';
      c.beginPath();
      c.ellipse(-p.r * 0.75, 0, p.r * 0.85, p.r * 0.36, 0.1, 0, 7);
      c.ellipse(p.r * 0.75, 0, p.r * 0.85, p.r * 0.36, -0.1, 0, 7);
      c.fill();
    }
    c.restore();
  }

  private drawWeather(dt: number): void {
    const { c, theme: T, w, h } = this;
    const color = T.falling ?? T.rising;
    if (!color) return;
    c.fillStyle = color;
    for (const f of this.flakes) {
      f[1] += (T.falling ? 0.09 : -0.12) * f[2] * dt;
      f[0] += Math.sin(this.battle.time + f[2] * 20) * 0.02 * dt;
      f[1] -= Math.floor(f[1]);
      const x = (((f[0] - (this.camX * 0.5 * this.s * f[2]) / w) % 1) + 1) % 1;
      c.globalAlpha = f[2] * 0.8;
      c.beginPath();
      c.arc(x * w, f[1] * h, f[2] * 2.6, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  /** Little heads at the edges that point to whoever is off the screen. */
  private drawArrows(viewW: number, viewH: number, below: number): void {
    const { c, battle: b, s } = this;
    if (b.winner) return;
    const taken: Record<number, number> = {};
    for (const h of b.heroes) {
      if (h.id === b.player || h.ko) continue;
      const dx = h.x - this.camX;
      if (Math.abs(dx) < viewW / 2 + 10) continue;
      const side = dx > 0 ? 1 : -1;
      taken[side] = (taken[side] ?? 0) + 1;
      const x = side > 0 ? this.w - 40 : 40;
      const y = (viewH - below) * s - 60 - (taken[side] - 1) * 62 - (this.touch() ? 60 : 0);
      c.save();
      c.translate(x, y);
      c.fillStyle = COLOR[h.id];
      c.strokeStyle = '#17122b';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 0, 23, 0, 7);
      c.fill();
      c.stroke();
      c.beginPath();
      c.moveTo(side * 37, 0);
      c.lineTo(side * 24, -10);
      c.lineTo(side * 24, 10);
      c.closePath();
      c.fill();
      c.scale(0.72, 0.72);
      drawHead(c, h.id, b.time);
      c.restore();
    }
  }
}

