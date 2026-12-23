// The lifelike pictures: planets, dragons, the workshop stands and the metal the rockets are made of.
// Everything is painted once onto its own canvas and then reused, so the games stay smooth.

import { painting, urlOf } from './icons';
import { blend, cloud, eyeball, fillOf, glow, outline, planet, puff, shadow, solid, tinted, tube, type Material } from './real';

type G = CanvasRenderingContext2D;
type Pt = [number, number];

function sheet(w: number, h: number, draw: (g: G) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  draw(c.getContext('2d')!);
  return c;
}

const kept = new Map<string, HTMLCanvasElement>();
function keep(name: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
  let c = kept.get(name);
  if (!c) kept.set(name, (c = make()));
  return c;
}

/** Painted sheet metal in any color, as a picture address that can sit inside an SVG. */
export function hull(color: string): string {
  return urlOf(
    `hull${color}`,
    () =>
      sheet(200, 200, (g) => {
        g.drawImage(tinted('metal', blend(color, '#ffffff', 0.12)), 0, 0, 200, 200);
        // a coat of paint over the brushed metal, so bright colors stay bright
        g.globalAlpha = 0.55;
        g.fillStyle = color;
        g.fillRect(0, 0, 200, 200);
      }),
    true,
  );
}

// ---------------------------------------------------------------- space

const SURFACE: Record<string, Material> = {
  Mercury: 'moon', Mars: 'sand', 'the Moon': 'moon', Venus: 'mud',
  Io: 'sand', Europa: 'ice', Titan: 'mud', Triton: 'ice', Pluto: 'snow', Eris: 'ice', Ceres: 'rock', 'Planet Emerald': 'grass',
  'Planet Ember': 'lava', 'Planet Frost': 'snow', 'Planet Dune': 'sand', 'Planet Iron': 'metal', 'Planet Violet': 'ice', 'Planet Gold': 'metal',
};

function gas(g: G, x: number, y: number, r: number, bands: string[], seed: number, storm?: string): void {
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.clip();
  g.translate(x, y);
  g.rotate(-0.18);
  const n = bands.length * 3;
  for (let i = 0; i < n; i++) {
    const top = -r * 1.1 + (i / n) * r * 2.2;
    const h = (r * 2.2) / n;
    g.fillStyle = blend(bands[i % bands.length], bands[(i * 2 + 1) % bands.length], ((i * 37 + seed) % 10) / 14);
    g.beginPath();
    g.moveTo(-r * 1.2, top + h * 2);
    for (let px = -r * 1.2; px <= r * 1.2; px += r / 24) {
      g.lineTo(px, top + Math.sin(px / (r * 0.13) + i * 2.1 + seed) * h * 0.12 + Math.sin(px / (r * 0.05) + i) * h * 0.06);
    }
    g.lineTo(r * 1.2, top + h * 2);
    g.closePath();
    g.fill();
  }
  // little curls of cloud along the edges of the bands
  for (let i = 0; i < 260; i++) {
    const px = (((i * 73 + seed * 11) % 200) / 100 - 1) * r;
    const py = (((i * 131 + seed * 7) % 200) / 100 - 1) * r;
    g.globalAlpha = 0.12;
    g.fillStyle = i % 2 ? '#fff6e4' : '#3a2010';
    g.beginPath();
    g.ellipse(px, py, r * (0.05 + (i % 7) * 0.02), r * 0.008, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  if (storm) {
    g.save();
    g.translate(r * 0.32, r * 0.34);
    g.scale(1, 0.56);
    puff(g, 0, 0, r * 0.34, '#f4e2c8', 0.8);
    puff(g, 0, 0, r * 0.26, storm, 0.95);
    puff(g, 0, 0, r * 0.2, storm, 0.8);
    puff(g, -r * 0.03, -r * 0.03, r * 0.09, '#e8a888', 0.5);
    g.restore();
  }
  g.restore();
}

function night(g: G, x: number, y: number, r: number, air?: string): void {
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.clip();
  const s = g.createRadialGradient(x - r * 0.45, y - r * 0.45, r * 0.2, x - r * 0.3, y - r * 0.3, r * 1.5);
  s.addColorStop(0, 'rgba(255,250,235,0.28)');
  s.addColorStop(0.42, 'rgba(0,0,0,0)');
  s.addColorStop(0.8, 'rgba(0,0,8,0.66)');
  s.addColorStop(1, 'rgba(0,0,8,0.93)');
  g.fillStyle = s;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  if (air) {
    const a = g.createRadialGradient(x, y, r * 0.8, x, y, r);
    a.addColorStop(0, 'rgba(0,0,0,0)');
    a.addColorStop(1, air);
    g.fillStyle = a;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.restore();
}

function rings(g: G, x: number, y: number, r: number, from: number, to: number): void {
  const n = 26;
  for (let i = 0; i < n; i++) {
    if (i === 16 || i === 17) continue; // the gap
    g.strokeStyle = blend('#e8d3a2', '#5a4630', ((i * 47) % 10) / 11);
    g.globalAlpha = 0.5 + ((i * 31) % 10) / 22;
    g.lineWidth = r * 0.034;
    g.beginPath();
    g.ellipse(x, y, r * (1.3 + i * 0.028), r * (0.34 + i * 0.0085), -0.3, from, to);
    g.stroke();
  }
  g.globalAlpha = 1;
}

function earth(g: G, x: number, y: number, r: number): void {
  const sea = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
  sea.addColorStop(0, '#2f7ab8');
  sea.addColorStop(1, '#0b2c5c');
  g.fillStyle = sea;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.clip();
  const land = (pts: Pt[], c: string) => {
    const p = outline(pts.map(([a, b]) => [x + a * r, y + b * r]));
    g.save();
    g.shadowColor = '#5cc4c0';
    g.shadowBlur = r * 0.09;
    g.fillStyle = c;
    g.fill(p);
    g.restore();
    g.save();
    g.clip(p);
    g.globalAlpha = 0.75;
    g.fillStyle = fillOf(g, 'leaves', x, y, r * 1.2, c);
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.globalAlpha = 1;
    g.restore();
  };
  land([[-0.75, -0.62], [-0.4, -0.78], [-0.05, -0.66], [-0.16, -0.42], [-0.32, -0.3], [-0.38, -0.08], [-0.55, -0.22], [-0.78, -0.35]], '#5e7a3a');
  land([[-0.4, 0.02], [-0.12, 0.06], [0.02, 0.24], [-0.1, 0.5], [-0.22, 0.82], [-0.32, 0.6], [-0.42, 0.3]], '#3f6e34');
  land([[0.32, -0.4], [0.6, -0.5], [0.86, -0.3], [0.9, 0.05], [0.72, 0.3], [0.6, 0.58], [0.44, 0.3], [0.28, 0.02]], '#a08a4c');
  land([[-0.4, -1.02], [0.4, -1.02], [0.24, -0.88], [-0.22, -0.86]], '#eef4f8');
  land([[-0.5, 1.02], [0.5, 1.02], [0.3, 0.87], [-0.3, 0.9]], '#eef4f8');
  for (let i = 0; i < 120; i++) {
    const swirl = i * 0.33;
    const band = ((i * 53) % 100) / 50 - 1;
    puff(g, x + Math.cos(swirl) * r * 0.95 * (((i * 29) % 100) / 100), y + (band * 0.85 + Math.sin(swirl * 2) * 0.07) * r, r * (0.05 + (i % 5) * 0.022), '#ffffff', 0.5);
  }
  g.restore();
}

function sun(g: G, x: number, y: number, r: number): void {
  glow(g, x, y, r * 1.62, '#ff8a1e', 0.9);
  glow(g, x, y, r * 1.35, '#ffc860', 0.8);
  // tongues of fire around the edge
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    const out = 1 + 0.05 * Math.sin(i * 2.7) + 0.035 * Math.sin(i * 5.1);
    puff(g, x + Math.cos(a) * r * out, y + Math.sin(a) * r * out, r * 0.09, i % 3 ? '#ff9a2a' : '#ffd070', 0.5);
  }
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.clip();
  const b = g.createRadialGradient(x, y, 0, x, y, r);
  b.addColorStop(0, '#fff3bc');
  b.addColorStop(0.55, '#ffc53a');
  b.addColorStop(0.9, '#f5821a');
  b.addColorStop(1, '#d9480f');
  g.fillStyle = b;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 0.45;
  g.globalCompositeOperation = 'overlay';
  g.fillStyle = fillOf(g, 'lava', x, y, r * 0.9);
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  for (const [sx, sy, s] of [[-0.3, 0.25, 0.07], [-0.2, 0.32, 0.04], [0.42, -0.18, 0.055], [0.5, -0.1, 0.03]]) {
    puff(g, x + sx * r, y + sy * r, s * r * 1.9, '#a83c08', 0.8);
    puff(g, x + sx * r, y + sy * r, s * r, '#2a0c02', 0.9);
  }
  g.restore();
}

/** A whole world with its light, rings and air. */
export function drawPlanet(g: G, name: string, x: number, y: number, r: number, color: string, dark: string, scale: number): void {
  const pad = name === 'Saturn' ? 2.25 : 1.75;
  const c = keep(`${name}${scale}`, () =>
    sheet(r * pad * 2 * scale, r * pad * 2 * scale, (q) => {
      q.scale(scale, scale);
      const m = r * pad;
      if (name === 'the Sun') sun(q, m, m, r);
      else if (name === 'Earth') {
        glow(q, m, m, r * 1.35, '#5aa8ff', 0.6);
        earth(q, m, m, r);
        night(q, m, m, r, 'rgba(120,190,255,0.65)');
      } else if (name === 'Jupiter') {
        gas(q, m, m, r, ['#d8b48c', '#a8714a', '#efe0c8', '#c08a5c', '#e6cfae'], 5, '#c0502a');
        night(q, m, m, r);
      } else if (name === 'Saturn') {
        rings(q, m, m, r, Math.PI, Math.PI * 2);
        gas(q, m, m, r, ['#e8d3a0', '#cbae74', '#f2e4c0'], 3);
        night(q, m, m, r);
        rings(q, m, m, r, 0, Math.PI);
      } else if (name === 'Uranus' || name === 'Neptune') {
        glow(q, m, m, r * 1.3, color, 0.4);
        gas(q, m, m, r, [color, blend(color, '#ffffff', 0.18), blend(color, dark, 0.35)], name === 'Uranus' ? 2 : 8, name === 'Neptune' ? '#1a2a70' : undefined);
        night(q, m, m, r, 'rgba(190,235,255,0.35)');
      } else planet(q, m, m, r, color, SURFACE[name] ?? 'moon');
    }),
  );
  g.drawImage(c, x - r * pad, y - r * pad, r * pad * 2, r * pad * 2);
}

/** Deep space: a far-off glowing cloud of stars and dust. */
export function drawDeepSpace(g: G, W: number, H: number, ox: number, oy: number): void {
  g.fillStyle = '#03050d';
  g.fillRect(0, 0, W, H);
  const c = keep('nebula', () =>
    sheet(640, 640, (q) => {
      let s = 77;
      const rnd = () => ((s = (s * 16807) % 2147483647) % 10000) / 10000;
      for (let i = 0; i < 150; i++) {
        const t = rnd();
        const px = t * 640;
        const py = 320 + Math.sin(t * Math.PI * 2) * 90 + (rnd() + rnd() - 1) * 170;
        const w = 40 + rnd() * 70;
        const col = ['#3a2a6a', '#1e3a72', '#6a2f5e', '#24506a'][i % 4];
        // drawn again on the other side, so the picture repeats without an edge
        for (const dx of [-640, 0, 640]) for (const dy of [-640, 0, 640]) puff(q, px + dx, py + dy, w, col, 0.13);
      }
      for (let i = 0; i < 700; i++) {
        q.globalAlpha = 0.15 + rnd() * 0.6;
        q.fillStyle = ['#ffffff', '#cfe0ff', '#ffe6c4'][i % 3];
        const k = rnd() * rnd() * 1.7 + 0.3;
        q.fillRect(rnd() * 640, rnd() * 640, k, k);
      }
    }),
  );
  const size = Math.max(900, Math.max(W, H));
  const sx = (((ox % size) + size) % size) - size;
  const sy = (((oy % size) + size) % size) - size;
  for (let px = sx; px < W; px += size) for (let py = sy; py < H; py += size) g.drawImage(c, px, py, size, size);
}

/** The black hole's bright disc of hot gas, without the spin. */
export function holeDisc(): HTMLCanvasElement {
  return keep('disc', () =>
    sheet(560, 560, (q) => {
      q.translate(280, 280);
      for (let i = 0; i < 900; i++) {
        const k = ((i * 0.618034) % 1) ** 1.6;
        const a = i * 2.39996;
        const rr = 112 + k * 160;
        q.strokeStyle = blend(k < 0.3 ? '#fff4d8' : '#ff9a3a', k < 0.3 ? '#ffb45a' : '#5a1f7a', k < 0.3 ? k / 0.3 : (k - 0.3) / 0.7);
        q.globalAlpha = 0.55 * (1 - k * 0.8);
        q.lineWidth = 1 + (i % 4);
        q.beginPath();
        q.arc(0, 0, rr, a, a + 0.5 + (i % 5) * 0.2);
        q.stroke();
      }
    }),
  );
}

// ---------------------------------------------------------------- dragons

export interface DragonLook {
  body: string;
  belly: string;
  wing: string;
  king: boolean;
}

function wing(g: G, root: Pt, up: number, look: DragonLook, far: boolean): void {
  // the arm goes up to the wrist, and four long fingers hold the skin
  const wrist: Pt = [root[0] - 13, root[1] - 30 - up * 6];
  const tips: Pt[] = [
    [root[0] + 8, root[1] - 58 - up * 15],
    [root[0] - 24, root[1] - 60 - up * 16],
    [root[0] - 46, root[1] - 40 - up * 15],
    [root[0] - 48, root[1] - 14 - up * 11],
  ];
  const skin = new Path2D();
  skin.moveTo(...root);
  skin.quadraticCurveTo(root[0] + 8, root[1] - 26, ...tips[0]);
  for (let i = 0; i < 3; i++) {
    const a = tips[i];
    const b = tips[i + 1];
    skin.quadraticCurveTo((a[0] + b[0]) / 2 * 0.72 + wrist[0] * 0.28, (a[1] + b[1]) / 2 * 0.72 + wrist[1] * 0.28, ...b);
  }
  skin.quadraticCurveTo(root[0] - 26, root[1] - 10, root[0] - 12, root[1] + 5);
  skin.closePath();
  const col = far ? blend(look.wing, '#000000', 0.4) : look.wing;
  g.fillStyle = fillOf(g, 'leather', root[0], root[1], 46, col);
  g.fill(skin);
  g.save();
  g.clip(skin);
  const lit = g.createRadialGradient(wrist[0], wrist[1], 4, wrist[0], wrist[1], 50);
  lit.addColorStop(0, 'rgba(0,0,0,0.4)');
  lit.addColorStop(0.7, 'rgba(255,220,170,0.12)');
  lit.addColorStop(1, 'rgba(255,225,180,0.32)');
  g.fillStyle = lit;
  g.fillRect(-90, -120, 180, 160);
  // veins
  g.strokeStyle = 'rgba(30,6,4,0.35)';
  g.lineWidth = 0.6;
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    g.moveTo(...wrist);
    g.quadraticCurveTo(wrist[0] - 16 + i * 3, wrist[1] + 4 - i * 2, root[0] - 50 + i * 7, root[1] - 8 - ((i * 13) % 50) - up * 12);
    g.stroke();
  }
  g.restore();
  for (const t of tips) solid(g, tube([wrist, [(wrist[0] + t[0]) / 2 + 1, (wrist[1] + t[1]) / 2 - 2], t], [3.4, 2.4, 0.7]), blend(col, '#000000', 0.18), 1.4, 0.16);
  solid(g, tube([root, [root[0] - 2, root[1] - 16], wrist], [8, 5.5, 4]), fillOf(g, 'leather', 0, 0, 30, blend(look.body, '#000000', far ? 0.35 : 0.05)), 2.4, 0.14);
  solid(g, tube([wrist, [wrist[0] + 1, wrist[1] - 6]], [2.6, 0.5]), '#d8c9a4', 0.8);
}

function scales(g: G, path: Path2D, color: string): void {
  g.save();
  g.clip(path);
  for (let row = 0; row < 26; row++) {
    for (let i = 0; i < 36; i++) {
      const px = -76 + i * 4.2 + (row % 2) * 2.1;
      const py = -50 + row * 3.4;
      g.strokeStyle = 'rgba(0,0,0,0.3)';
      g.lineWidth = 0.7;
      g.beginPath();
      g.arc(px, py, 2.4, 0.2, Math.PI - 0.2);
      g.stroke();
      if ((i * 7 + row * 5) % 6 === 0) {
        g.fillStyle = blend(color, '#ffffff', 0.4);
        g.globalAlpha = 0.35;
        g.beginPath();
        g.arc(px, py - 0.4, 1.7, 0, Math.PI * 2);
        g.fill();
        g.globalAlpha = 1;
      }
    }
  }
  g.restore();
}

function paintDragon(g: G, look: DragonLook, flap: number, sway: number): void {
  const hide = fillOf(g, 'leather', 0, 0, 40, look.body);
  const shade = fillOf(g, 'leather', 0, 0, 40, blend(look.body, '#000000', 0.4));
  const horn = look.king ? '#e6c25a' : '#d9cdb0';
  wing(g, [2, -8], flap, look, true);
  const leg = (x: number, far: boolean, back: boolean) => {
    const f = far ? shade : hide;
    const k = back ? -4 : 3;
    solid(g, tube([[x, 8], [x + k + 2, 20], [x - k * 0.6, 28], [x + 1, 35]], [back ? 16 : 11, 9, 5.5, 5]), f, 3.4, 0.12);
    solid(g, tube([[x - 1, 35], [x + 7, 36.5]], [6, 4]), f, 1.8, 0.1);
    for (let i = 0; i < 3; i++) solid(g, tube([[x + 4 + i * 2, 36], [x + 9 + i * 1.6, 38.4]], [2, 0.5]), '#e8dfc4', 0.6);
  };
  leg(-12, true, true);
  leg(18, true, false);
  const spine: Pt[] = [[-64, -18 + sway], [-54, 2 + sway * 0.4], [-38, 10], [-20, 6], [0, 2], [16, -2], [27, -14], [38, -27]];
  const thick = [2, 6, 12, 24, 36, 29, 17, 13];
  const back = tube(spine, thick);
  // the leaf-shaped blade at the end of the tail
  const ty = -18 + sway;
  solid(g, outline([[-60, ty + 4], [-70, ty + 3], [-78, ty - 12], [-66, ty - 11], [-59, ty - 6]]), blend(look.wing, '#000000', 0.1), 2.2, 0.16);
  // spikes down the back
  for (let i = 1; i < 23; i++) {
    const t = (i / 23) * 7;
    const a = Math.floor(t);
    const f = t - a;
    const b = Math.min(7, a + 1);
    const px = spine[a][0] + (spine[b][0] - spine[a][0]) * f;
    const w = thick[a] + (thick[b] - thick[a]) * f;
    const slope = Math.atan2(spine[b][1] - spine[a][1], spine[b][0] - spine[a][0]);
    const py = spine[a][1] + (spine[b][1] - spine[a][1]) * f;
    const nx = Math.sin(slope);
    const ny = -Math.cos(slope);
    const s = 4 + Math.sin((i / 23) * Math.PI) * 4;
    const bx = px + nx * (w / 2 - 1);
    const by = py + ny * (w / 2 - 1);
    solid(g, tube([[bx, by], [bx + nx * s - 3, by + ny * s]], [4.4, 0.6]), blend(horn, look.wing, 0.35), 1.2, 0.16);
  }
  solid(g, back, hide, 11, 0.14);
  scales(g, back, look.body);
  // plates along the belly and throat
  g.save();
  g.clip(back);
  const under: Pt[] = [[-30, 19], [-14, 19], [2, 20], [16, 14], [27, 2], [35, -10], [42, -20]];
  for (let i = 0; i < 26; i++) {
    const t = (i / 26) * 6;
    const a = Math.floor(t);
    const f = t - a;
    const b = Math.min(6, a + 1);
    const px = under[a][0] + (under[b][0] - under[a][0]) * f;
    const py = under[a][1] + (under[b][1] - under[a][1]) * f;
    const p = new Path2D();
    p.ellipse(px, py, 4.4, 8 - i * 0.12, Math.atan2(under[b][1] - under[a][1], under[b][0] - under[a][0]) * 0.8, 0, Math.PI * 2);
    solid(g, p, look.belly, 2.2, 0.1);
  }
  g.restore();
  leg(-15, false, true);
  leg(13, false, false);

  // the head: back horns, jaw, muzzle, teeth, eye
  for (const [x, c] of [[33, 0.35], [36, 0]] as const) {
    solid(g, tube([[x, -34], [x - 8, -43], [x - 19, -45], [x - 25, -52]], [6, 5, 3.4, 0.6]), blend(horn, '#000000', c), 1.8, 0.2);
  }
  solid(g, tube([[34, -24], [24, -19]], [5, 0.6]), blend(look.wing, '#000000', 0.2), 1.4);
  const jaw = tube([[40, -21], [52, -17], [63, -16.5]], [10, 6, 3]);
  solid(g, jaw, blend(look.body, '#000000', 0.2), 2.6, 0.1);
  g.fillStyle = '#4a0d0a';
  g.beginPath();
  g.moveTo(44, -22);
  g.lineTo(66, -21);
  g.lineTo(63, -17.5);
  g.lineTo(48, -18);
  g.fill();
  g.fillStyle = '#f3ead2';
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.moveTo(49 + i * 2.8, -17.4);
    g.lineTo(50 + i * 2.8, -20.4);
    g.lineTo(51.4 + i * 2.8, -17.4);
    g.fill();
  }
  const skull = outline([[32, -34], [40, -40], [49, -39], [57, -32], [67, -30], [70, -25], [67, -21], [54, -21.5], [43, -20], [33, -24]]);
  solid(g, skull, hide, 5.4, 0.18);
  scales(g, skull, look.body);
  g.fillStyle = '#f3ead2';
  for (let i = 0; i < 6; i++) {
    const s = i === 5 ? 5 : 3;
    g.beginPath();
    g.moveTo(49.6 + i * 3.1, -22);
    g.lineTo(51 + i * 3.1, -22 + s);
    g.lineTo(52.4 + i * 3.1, -22);
    g.fill();
  }
  g.fillStyle = '#0c0606';
  g.beginPath();
  g.ellipse(66, -27.4, 1.7, 1, 0.5, 0, Math.PI * 2);
  g.fill();
  eyeball(g, 48.5, -31.5, 3.2, look.king ? '#e23a1e' : '#f0b428', true);
  solid(g, tube([[41, -36.5], [48, -35.6], [54, -32.4]], [2.6, 3.6, 1.2]), blend(look.body, '#000000', 0.3), 1.2, 0.2);
  if (look.king) {
    const crown = new Path2D('M33 -38 L30 -54 L36 -47 L40 -58 L45 -47 L52 -54 L51 -37 Q42 -42 33 -38 Z');
    solid(g, crown, '#e0a52c', 3, 0.3);
    g.fillStyle = '#b3122a';
    g.beginPath();
    g.arc(41.5, -44, 2.1, 0, Math.PI * 2);
    g.fill();
  }
  wing(g, [6, -6], -flap, look, false);
}

const STEPS = 14;
/** A dragon facing right, its body centred on (0, 0) of the current drawing space, `size` times bigger. */
export function drawDragonBody(g: G, name: string, look: DragonLook, t: number, size: number, scale: number, flash: boolean): void {
  const step = Math.floor((((t / (Math.PI * 2)) % 1) + 1) * STEPS) % STEPS;
  const k = Math.min(2.6, size * scale);
  const c = keep(`${name}${step}|${k.toFixed(2)}`, () =>
    sheet(172 * k, 150 * k, (q) => {
      q.scale(k, k);
      q.translate(88, 102);
      const a = ((step + 0.5) / STEPS) * Math.PI * 2;
      paintDragon(q, look, Math.sin(a * 2), Math.sin(a) * 6);
    }),
  );
  g.drawImage(c, -88, -102, 172, 150);
  if (flash) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.75;
    g.drawImage(c, -88, -102, 172, 150);
    g.drawImage(c, -88, -102, 172, 150);
    g.restore();
  }
}

/** A few wild flowers in the grass. */
export function drawFlowers(g: G, x: number, y: number, kind: number, scale: number): void {
  const c = keep(`flower${kind}${scale}`, () =>
    sheet(44 * scale, 44 * scale, (q) => {
      q.scale(scale, scale);
      q.translate(22, 40);
      const col = ['#d8446e', '#e8b52a', '#f4f0e6', '#8a58c8'][kind];
      for (let i = 0; i < 9; i++) {
        q.strokeStyle = i % 2 ? '#3f6a28' : '#5a8636';
        q.lineWidth = 1.2;
        q.beginPath();
        q.moveTo(i - 4, 0);
        q.quadraticCurveTo((i - 4) * 2, -9, (i - 4) * 4, -11 - ((i * 5) % 9));
        q.stroke();
      }
      for (const [hx, hy, r] of [[-9, -20, 4.4], [2, -28, 5.4], [10, -18, 4]]) {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          q.save();
          q.translate(hx, hy);
          q.scale(1, 0.75);
          q.rotate(a);
          const p = new Path2D();
          p.ellipse(r * 0.75, 0, r * 0.7, r * 0.34, 0, 0, Math.PI * 2);
          solid(q, p, blend(col, '#000000', (i % 3) * 0.08), 1.2, 0.12);
          q.restore();
        }
        const m = new Path2D();
        m.ellipse(hx, hy, r * 0.42, r * 0.34, 0, 0, Math.PI * 2);
        solid(q, m, '#a86a14', 1);
      }
    }),
  );
  g.drawImage(c, x - 22, y - 32, 44, 44);
}

// ---------------------------------------------------------------- the stands in the field

const pic = (name: string, draw: (g: G) => void) => `<img src="${urlOf(name, () => painting(300, draw))}" alt="" draggable="false">`;
const box = (x: number, y: number, w: number, h: number, r = 2) => {
  const p = new Path2D();
  p.roundRect(x, y, w, h, r);
  return p;
};

/** An easel with the plans of a rocket. */
export const easel = () =>
  pic('easel', (g) => {
    shadow(g, 0, 44, 42, 6, 0.5);
    const wood = fillOf(g, 'wood', 0, 0, 60, '#a5713c');
    solid(g, tube([[0, -40], [2, 40]], [4, 4]), fillOf(g, 'wood', 0, 0, 60, '#6d4722'), 1.6);
    solid(g, tube([[-14, -46], [-34, 45]], [5, 5]), wood, 1.8);
    solid(g, tube([[14, -46], [34, 45]], [5, 5]), wood, 1.8);
    solid(g, box(-37, -38, 74, 56, 1), '#1c4c86', 2);
    g.strokeStyle = 'rgba(210,232,255,0.22)';
    g.lineWidth = 0.4;
    g.beginPath();
    for (let i = -34; i <= 34; i += 4) {
      g.moveTo(i, -37);
      g.lineTo(i, 17);
    }
    for (let i = -36; i <= 16; i += 4) {
      g.moveTo(-36, i);
      g.lineTo(36, i);
    }
    g.stroke();
    g.strokeStyle = '#eaf4ff';
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(0, -34);
    g.bezierCurveTo(9, -24, 10, -12, 9, 6);
    g.lineTo(-9, 6);
    g.bezierCurveTo(-10, -12, -9, -24, 0, -34);
    g.moveTo(9, -4);
    g.lineTo(18, 9);
    g.lineTo(9, 6);
    g.moveTo(-9, -4);
    g.lineTo(-18, 9);
    g.lineTo(-9, 6);
    g.moveTo(5, -14);
    g.arc(0, -14, 5, 0, Math.PI * 2);
    g.moveTo(-5, 6);
    g.lineTo(-6, 12);
    g.lineTo(6, 12);
    g.lineTo(5, 6);
    g.moveTo(24, -34);
    g.lineTo(24, 12);
    g.moveTo(22, -34);
    g.lineTo(26, -34);
    g.moveTo(22, 12);
    g.lineTo(26, 12);
    g.stroke();
    solid(g, box(-41, 18, 82, 5, 1), wood, 1.8);
    solid(g, tube([[18, 17], [32, 14]], [2.6, 2.6]), '#e0a020', 1);
  });

/** A 3D printer with a rocket half made. */
export const printer = () =>
  pic('printer', (g) => {
    shadow(g, 0, 45, 46, 6, 0.55);
    const steel = fillOf(g, 'metal', 0, 0, 90, '#c2c8ce');
    solid(g, box(-42, -46, 84, 91, 5), steel, 5, 0.12);
    const inside = g.createLinearGradient(0, -38, 0, 22);
    inside.addColorStop(0, '#0f141a');
    inside.addColorStop(1, '#38434e');
    g.fillStyle = inside;
    g.fill(box(-35, -39, 70, 60, 2));
    glow(g, 0, -30, 34, '#cfe6ff', 0.55);
    solid(g, box(-31, 13, 62, 5, 1), '#59626c', 1.6);
    const p = new Path2D('M-9 13 L-9 -4 Q-9 -9 -8 -11 L8 -11 Q9 -9 9 -4 L9 13 Z');
    solid(g, p, '#c2333c', 5, 0.2);
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = 0.5;
    for (let y = -10; y < 13; y += 1.6) {
      g.beginPath();
      g.moveTo(-9, y);
      g.lineTo(9, y);
      g.stroke();
    }
    solid(g, tube([[-35, -26], [35, -26]], [3, 3]), '#a4acb4', 1.2, 0.3);
    solid(g, box(-7, -31, 14, 11, 1.5), '#2a2f36', 2.4, 0.2);
    solid(g, new Path2D('M-3 -20 L3 -20 L1 -13 L-1 -13 Z'), '#c99a3a', 1);
    glow(g, 1, -12, 6, '#ff9a3a', 0.9);
    g.fillStyle = 'rgba(255,255,255,0.09)';
    g.beginPath();
    g.moveTo(-35, 0);
    g.lineTo(-10, -39);
    g.lineTo(8, -39);
    g.lineTo(-30, 21);
    g.lineTo(-35, 21);
    g.fill();
    g.fillStyle = '#08210f';
    g.fill(box(-33, 27, 34, 11, 1.5));
    g.fillStyle = '#6dff94';
    g.font = '6px ui-monospace, monospace';
    g.fillText('READY 100%', -31, 35);
    for (const [x, c] of [[13, '#2f9a4a'], [24, '#c8322a']] as const) {
      const b = new Path2D();
      b.arc(x, 32.5, 4, 0, Math.PI * 2);
      solid(g, b, c, 1.6, 0.3);
    }
  });

/** A little wooden shop with a striped awning. */
export const stall = () =>
  pic('stall', (g) => {
    shadow(g, 0, 45, 46, 6, 0.55);
    solid(g, box(-37, -20, 74, 65, 1), fillOf(g, 'wood', 0, 0, 80, '#7a5230'), 4);
    const dim = g.createLinearGradient(0, -20, 0, 14);
    dim.addColorStop(0, '#120b06');
    dim.addColorStop(1, '#4a2f18');
    g.fillStyle = dim;
    g.fillRect(-32, -18, 64, 32);
    glow(g, 0, -8, 26, '#ffc46a', 0.6);
    // things for sale: an engine bell and two batteries
    solid(g, new Path2D('M-20 -8 L-10 -8 L-8 0 L-4 12 L-26 12 L-22 0 Z'), fillOf(g, 'metal', 0, 0, 40, '#aab2ba'), 3.4, 0.24);
    for (const x of [6, 17]) {
      solid(g, box(x, -5, 8, 17, 1.4), '#2f8a48', 2.4, 0.26);
      solid(g, box(x, 6, 8, 6, 1), '#1a1c1f', 1.8, 0.2);
      solid(g, box(x + 2, -7.4, 4, 3, 0.6), '#c8ccd0', 1);
    }
    solid(g, box(-41, 13, 82, 6, 1), fillOf(g, 'wood', 0, 0, 60, '#a8743e'), 2);
    for (let i = 0; i < 7; i++) {
      const a = -34 + i * 9.7;
      const b = -45 + i * 12.86;
      const p = new Path2D();
      p.moveTo(a, -45);
      p.lineTo(a + 9.8, -45);
      p.lineTo(b + 12.9, -20);
      p.arc(b + 6.43, -20, 6.43, 0, Math.PI);
      p.closePath();
      solid(g, p, fillOf(g, 'cloth', 0, 0, 40, i % 2 ? '#e9e0cc' : '#a82a2e'), 2.6, 0.08);
    }
  });

/** The sky behind the field: soft real clouds, as one wide picture. */
export const skyPicture = () =>
  urlOf('sky', () =>
    sheet(1000, 300, (g) => {
      for (const [x, y, w, s] of [[150, 150, 260, 1], [420, 90, 190, 2], [640, 190, 300, 3], [880, 110, 220, 4]]) cloud(g, x, y, w, '#ffffff', '#a9bacb', s, 0.95);
    }),
  );
