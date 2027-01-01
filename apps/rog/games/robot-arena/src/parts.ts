import { blend, fillOf, glow, outline, puff, shadow, solid, tube } from '../../../shared/real';
// The parts a robot is built from, and how to draw a robot from them.

export interface Body {
  id: string;
  name: string;
  emoji: string;
  info: string;
  hp: number;
  /** Heavier robots get pushed less. */
  mass: number;
  speed: number;
  r: number;
  /** Too big for the garage: only champions in the tournament have one. */
  boss?: boolean;
}
export interface Drive {
  id: string;
  name: string;
  emoji: string;
  info: string;
  speed: number;
  accel: number;
  /** Radians per second. */
  turn: number;
  /** How much of a shove gets through (lower is steadier). */
  grip: number;
  hp: number;
}
export interface Weapon {
  id: string;
  name: string;
  emoji: string;
  info: string;
  /** hold: works while the button is held. tap: one hit per cooldown (holding repeats). */
  kind: 'melee' | 'hold' | 'shot';
  dmg: number;
  cd: number;
  range: number;
  knock: number;
  /** Power on the garage bar, 1 to 5. */
  power: number;
}
export interface Gadget {
  id: string;
  name: string;
  emoji: string;
  info: string;
  cd: number;
}

export const BODIES: Body[] = [
  { id: 'scout', name: 'Scout', emoji: '🏎️', info: 'Small and quick, but fragile.', hp: 230, mass: 0.8, speed: 1.15, r: 28 },
  { id: 'brawler', name: 'Brawler', emoji: '🤖', info: 'Good at everything.', hp: 275, mass: 1, speed: 1, r: 32 },
  { id: 'tank', name: 'Tank', emoji: '🛡️', info: 'Huge armor. Slow and hard to push.', hp: 330, mass: 1.45, speed: 0.82, r: 36 },
  { id: 'wedge', name: 'Wedge', emoji: '📐', info: 'Low and sloped: shoves only half work on it.', hp: 245, mass: 1.1, speed: 1, r: 32 },
  { id: 'titan', name: 'Titan', emoji: '👑', info: 'A champion as big as a truck.', hp: 620, mass: 2.6, speed: 0.78, r: 54, boss: true },
];
/** The bodies anyone can build with. */
export const GARAGE_BODIES = BODIES.filter(b => !b.boss);

export const DRIVES: Drive[] = [
  { id: 'wheels', name: 'Wheels', emoji: '🛞', info: 'Fast and simple.', speed: 250, accel: 900, turn: 8, grip: 1, hp: 0 },
  { id: 'treads', name: 'Treads', emoji: '🚜', info: 'Slower, extra armor, hard to shove.', speed: 205, accel: 1100, turn: 6, grip: 0.6, hp: 40 },
  { id: 'hover', name: 'Hover', emoji: '🛸', info: 'Fastest of all, but slides around.', speed: 300, accel: 420, turn: 6, grip: 1.15, hp: 0 },
  { id: 'legs', name: 'Spider legs', emoji: '🕷️', info: 'Turns and stops in a flash.', speed: 230, accel: 2000, turn: 14, grip: 0.9, hp: 15 },
];

export const WEAPONS: Weapon[] = [
  { id: 'saw', name: 'Saw', emoji: '🪚', info: 'Hold to spin. Shreds anything in front.', kind: 'hold', dmg: 32, cd: 0, range: 34, knock: 60, power: 4 },
  { id: 'hammer', name: 'Hammer', emoji: '🔨', info: 'Tap to SMASH. Big hits, slow swing.', kind: 'melee', dmg: 26, cd: 1.0, range: 62, knock: 320, power: 5 },
  { id: 'flipper', name: 'Flipper', emoji: '🥞', info: 'Tap to fling robots into the walls and the pit!', kind: 'melee', dmg: 10, cd: 0.85, range: 50, knock: 950, power: 2 },
  { id: 'blaster', name: 'Blaster', emoji: '🔫', info: 'Hold to fire lasers from far away.', kind: 'shot', dmg: 6, cd: 0.28, range: 620, knock: 70, power: 3 },
  { id: 'rocket', name: 'Rockets', emoji: '🚀', info: 'Slow rockets that go BOOM.', kind: 'shot', dmg: 20, cd: 1.5, range: 700, knock: 420, power: 4 },
  { id: 'flame', name: 'Flamethrower', emoji: '🔥', info: 'Hold for a cone of fire. Short range.', kind: 'hold', dmg: 34, cd: 0, range: 110, knock: 0, power: 3 },
];

export const GADGETS: Gadget[] = [
  { id: 'boost', name: 'Turbo', emoji: '💨', info: 'Zoom forward and ram!', cd: 4 },
  { id: 'shield', name: 'Shield', emoji: '🫧', info: 'Nothing can hurt you for 2 seconds.', cd: 9 },
  { id: 'repair', name: 'Repair', emoji: '🔧', info: 'Fix a fifth of your armor.', cd: 14 },
  { id: 'mine', name: 'Mines', emoji: '💣', info: 'Drop a mine behind you.', cd: 4 },
];

export const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#7ae15a', '#c77dff', '#ff9f1c', '#ff6fb5', '#2ee6c5'];

export interface Build {
  name: string;
  color: string;
  body: string;
  drive: string;
  weapon: string;
  gadget: string;
}

export const body = (b: Build) => BODIES.find(p => p.id === b.body) ?? BODIES[1];
export const drive = (b: Build) => DRIVES.find(p => p.id === b.drive) ?? DRIVES[0];
export const weapon = (b: Build) => WEAPONS.find(p => p.id === b.weapon) ?? WEAPONS[0];
export const gadget = (b: Build) => GADGETS.find(p => p.id === b.gadget) ?? GADGETS[0];

/** A build from anyone (the network, storage), made safe. */
export function cleanBuild(raw: unknown, fallbackName = 'Robot', bodies = GARAGE_BODIES): Build {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Partial<Build>;
  const pick = <T extends { id: string }>(list: T[], id: unknown, i = 0) => (list.some(p => p.id === id) ? (id as string) : list[i].id);
  return {
    name: String(b.name || fallbackName).slice(0, 12),
    color: COLORS.includes(b.color as string) ? (b.color as string) : COLORS[0],
    body: pick(bodies, b.body, 1),
    drive: pick(DRIVES, b.drive),
    weapon: pick(WEAPONS, b.weapon),
    gadget: pick(GADGETS, b.gadget),
  };
}

export const maxHp = (b: Build) => body(b).hp + drive(b).hp;
export const topSpeed = (b: Build) => drive(b).speed * body(b).speed;

/** Garage bars, 0 to 1. */
export function stats(b: Build) {
  return {
    armor: maxHp(b) / 410,
    speed: topSpeed(b) / 345,
    power: weapon(b).power / 5,
  };
}

export function randomBuild(name: string, color: string): Build {
  const r = <T extends { id: string }>(l: T[]) => l[Math.floor(Math.random() * l.length)].id;
  return { name, color, body: r(GARAGE_BODIES), drive: r(DRIVES), weapon: r(WEAPONS), gadget: r(GADGETS) };
}

// ---- drawing ----

export interface Pose {
  /** Seconds, for spinning saws and wiggling legs. */
  t: number;
  /** 0..1 through the attack animation (0 = resting). */
  swing: number;
  /** Is the weapon going (saw spinning, flame on)? */
  firing: boolean;
  moving: boolean;
  shield: boolean;
  boost: boolean;
  hurt: number;
  /** Knocked out: burnt, with its lights off. */
  wreck?: boolean;
}

type Ctx = CanvasRenderingContext2D;
const STEEL = '#8b929b';
const IRON = '#3d4249';

/** A shape cut from metal: worn paint or bare steel, rounded by the light. */
function plate(ctx: Ctx, path: Path2D, color: string, depth: number, gloss = 0.2, kind: 'metal' | 'leather' = 'metal') {
  solid(ctx, path, fillOf(ctx, kind, 0, 0, 90, color), depth, gloss);
}
function rect(x: number, y: number, w: number, h: number, rad = 0) {
  const p = new Path2D();
  p.roundRect(x, y, w, h, rad);
  return p;
}
function disc(x: number, y: number, r: number) {
  const p = new Path2D();
  p.arc(x, y, r, 0, Math.PI * 2);
  return p;
}
function poly(...pts: [number, number][]) {
  const p = new Path2D();
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
}
function bolt(ctx: Ctx, x: number, y: number, s: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.arc(x + s * 0.25, y + s * 0.25, s * 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a9b0b8';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) ctx.lineTo(x + Math.cos(i * 1.047) * s, y + Math.sin(i * 1.047) * s);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(x - s * 0.5, y - s * 0.55, s * 0.6, s * 0.35);
}

/** Draws a robot at the origin facing +x, at radius r units. */
export function drawRobot(ctx: Ctx, b: Build, pose: Pose) {
  const bd = body(b),
    dr = drive(b),
    wp = weapon(b);
  const r = bd.r;
  // workshop paint, a little dulled; a wreck is burnt black
  const col = pose.wreck ? '#3a3633' : blend(b.color, '#4a4644', 0.24);
  const dark = blend(col, '#14120f', 0.5);

  // ---- drive (under the body) ----
  ctx.save();
  if (dr.id === 'wheels') {
    for (const sx of [-0.55, 0.55]) plate(ctx, rect(sx * r - r * 0.07, -r * 0.95, r * 0.14, r * 1.9), IRON, r * 0.06);
    for (const sx of [-0.55, 0.55])
      for (const sy of [-1, 1]) {
        const x = sx * r - r * 0.31,
          y = sy * r * 0.98 - r * 0.2,
          w = r * 0.62,
          h = r * 0.4;
        const tyre = rect(x, y, w, h, r * 0.1);
        plate(ctx, tyre, '#26272a', r * 0.13, 0.12, 'leather');
        // tread blocks that roll by
        ctx.save();
        ctx.clip(tyre);
        ctx.strokeStyle = 'rgba(0,0,0,0.75)';
        ctx.lineWidth = r * 0.035;
        const step = r * 0.11,
          roll = pose.moving ? (pose.t * 60) % step : 0;
        ctx.beginPath();
        for (let q = x - step + roll; q < x + w + step; q += step) {
          ctx.moveTo(q, y);
          ctx.lineTo(q + r * 0.06, y + h / 2);
          ctx.lineTo(q, y + h);
        }
        ctx.stroke();
        ctx.restore();
        plate(ctx, rect(sx * r - r * 0.09, sy * r * 1.18 - r * 0.035, r * 0.18, r * 0.07, r * 0.03), STEEL, r * 0.03, 0.3);
      }
  } else if (dr.id === 'treads') {
    for (const sy of [-1, 1]) {
      const y = sy * r * 0.92 - r * 0.25,
        track = rect(-r * 1.08, y, r * 2.16, r * 0.5, r * 0.18);
      plate(ctx, track, '#33353a', r * 0.14);
      ctx.save();
      ctx.clip(track);
      const step = r * 0.2,
        off = pose.moving ? (pose.t * 120) % step : 0;
      for (let x = -r * 1.2 + off; x < r * 1.1; x += step) {
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(x, y, r * 0.05, r * 0.5);
        ctx.fillStyle = 'rgba(210,216,224,0.28)';
        ctx.fillRect(x + r * 0.06, y + r * 0.05, r * 0.03, r * 0.4);
        ctx.fillStyle = 'rgba(120,126,134,0.5)';
        ctx.fillRect(x + r * 0.09, y + r * 0.2, r * 0.08, r * 0.1);
      }
      ctx.restore();
    }
  } else if (dr.id === 'hover') {
    glow(ctx, 0, 0, r * (1.5 + Math.sin(pose.t * 12) * 0.05), '#7fdcff', 0.75);
    plate(ctx, disc(0, 0, r * 1.1), '#2b2e33', r * 0.24, 0.12, 'leather');
    for (const sx of [-0.62, 0.62])
      for (const sy of [-0.82, 0.82]) {
        plate(ctx, disc(sx * r, sy * r, r * 0.27), STEEL, r * 0.09, 0.25);
        ctx.fillStyle = '#0b0d10';
        ctx.fill(disc(sx * r, sy * r, r * 0.2));
        ctx.save();
        ctx.translate(sx * r, sy * r);
        ctx.rotate(pose.t * 26 * sy);
        ctx.fillStyle = 'rgba(170,190,205,0.7)';
        for (let i = 0; i < 5; i++) {
          ctx.rotate(Math.PI * 0.4);
          ctx.beginPath();
          ctx.ellipse(r * 0.1, 0, r * 0.09, r * 0.03, 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
  } else {
    for (let i = 0; i < 3; i++)
      for (const sy of [-1, 1]) {
        const wig = pose.moving ? Math.sin(pose.t * 18 + i * 2 + (sy > 0 ? 1 : 0)) * 0.25 : 0;
        const a = sy * (Math.PI / 2) + (i - 1) * 0.6 * sy + wig;
        const kx = Math.cos(a) * r,
          ky = Math.sin(a) * r;
        const fx = kx * 1.35 + (i - 1) * r * 0.2,
          fy = ky * 1.38;
        plate(ctx, tube([[kx * 0.3, ky * 0.3], [kx, ky]], [r * 0.2, r * 0.15]), IRON, r * 0.06);
        plate(ctx, tube([[kx, ky], [fx, fy]], [r * 0.14, r * 0.05]), STEEL, r * 0.05, 0.3);
        plate(ctx, disc(kx, ky, r * 0.12), dark, r * 0.05, 0.3);
      }
  }
  ctx.restore();

  drawWeapon(ctx, wp.id, r, pose);

  // ---- body ----
  ctx.save();
  let hull: Path2D;
  if (bd.id === 'scout') hull = outline([[r * 1.05, -r * 0.25], [r * 1.05, r * 0.25], [r * 0.5, r * 0.78], [-r * 0.5, r * 0.84], [-r * 1.02, r * 0.62], [-r * 1.02, -r * 0.62], [-r * 0.5, -r * 0.84], [r * 0.5, -r * 0.78]]);
  else if (bd.id === 'brawler') hull = poly([r * 0.72, -r * 0.85], [r * 0.92, -r * 0.62], [r * 0.92, r * 0.62], [r * 0.72, r * 0.85], [-r * 0.74, r * 0.85], [-r * 0.92, r * 0.66], [-r * 0.92, -r * 0.66], [-r * 0.74, -r * 0.85]);
  else if (bd.id === 'tank' || bd.id === 'titan') hull = poly(...Array.from({ length: 8 }, (_, i): [number, number] => [Math.cos((i / 8) * Math.PI * 2 + Math.PI / 8) * r * 1.02, Math.sin((i / 8) * Math.PI * 2 + Math.PI / 8) * r * 1.02]));
  else hull = poly([r * 1.08, -r * 0.42], [r * 1.08, r * 0.42], [-r * 0.85, r * 0.92], [-r * 0.85, -r * 0.92]);
  plate(ctx, hull, col, r * 0.26, 0.26);
  ctx.save();
  ctx.clip(hull);
  // seams, a hazard stripe, scratches down to bare metal
  ctx.lineWidth = r * 0.03;
  for (const [o, c] of [[0, 'rgba(0,0,0,0.6)'], [r * 0.03, 'rgba(255,255,255,0.2)']] as const) {
    ctx.strokeStyle = c;
    ctx.beginPath();
    ctx.moveTo(-r * 0.34 + o, -r);
    ctx.lineTo(-r * 0.34 + o, r);
    ctx.moveTo(-r, o);
    ctx.lineTo(-r * 0.34, o);
    ctx.stroke();
  }
  if (bd.id === 'wedge' || bd.id === 'brawler') {
    const at = bd.id === 'wedge' ? r * 0.86 : r * 0.68;
    ctx.fillStyle = '#c2992f';
    ctx.fillRect(at, -r, r * 0.16, r * 2);
    ctx.fillStyle = '#1c1a18';
    for (let y = -r; y < r; y += r * 0.26) ctx.fill(poly([at, y], [at + r * 0.16, y + r * 0.13], [at + r * 0.16, y + r * 0.26], [at, y + r * 0.13]));
  }
  ctx.strokeStyle = 'rgba(205,210,216,0.5)';
  ctx.lineWidth = r * 0.018;
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const x = (((i * 47) % 19) / 9.5 - 1) * r,
      y = (((i * 31) % 17) / 8.5 - 1) * r;
    ctx.moveTo(x, y);
    ctx.lineTo(x + r * (0.1 + (i % 3) * 0.09), y + r * 0.07 * ((i % 4) - 1.5));
  }
  ctx.stroke();
  ctx.restore();
  // engine vents at the back
  for (const y of [-0.42, 0.42]) {
    ctx.fillStyle = '#0c0d0f';
    ctx.fill(rect(-r * 0.78, y * r - r * 0.17, r * 0.34, r * 0.34, r * 0.04));
    for (let i = 0; i < 4; i++) plate(ctx, rect(-r * 0.77 + i * r * 0.085, y * r - r * 0.16, r * 0.045, r * 0.32), STEEL, r * 0.02, 0.2);
  }
  for (const [x, y] of [[-0.26, -0.68], [-0.26, 0.68], [0.52, -0.56], [0.52, 0.56]]) bolt(ctx, x * r * (bd.id === 'wedge' ? 0.8 : 1), y * r * (bd.id === 'wedge' ? 0.8 : 0.95), r * 0.055);
  if (bd.id === 'tank' || bd.id === 'titan') {
    plate(ctx, disc(0, 0, r * 0.64), blend(col, '#1c1a18', 0.18), r * 0.16, 0.28);
    for (let i = 0; i < 8; i++) bolt(ctx, Math.cos(i * 0.785) * r * 0.55, Math.sin(i * 0.785) * r * 0.55, r * 0.04);
  }
  // an aerial with a red tip
  ctx.strokeStyle = '#1b1c1f';
  ctx.lineWidth = r * 0.035;
  ctx.beginPath();
  ctx.moveTo(-r * 0.18, r * 0.4);
  ctx.quadraticCurveTo(-r * 0.5, r * 0.62, -r * 0.92, r * 0.58 + Math.sin(pose.t * 9) * r * 0.03);
  ctx.stroke();
  ctx.fillStyle = '#b3281e';
  ctx.fill(disc(-r * 0.92, r * 0.58, r * 0.05));
  // twin camera lenses looking forward, in a sensor housing
  const ex = bd.id === 'wedge' ? r * 0.15 : r * 0.32;
  plate(ctx, rect(ex - r * 0.22, -r * 0.56, r * 0.46, r * 1.12, r * 0.18), '#2a2d32', r * 0.12, 0.2);
  for (const sy of [-1, 1]) {
    const y = sy * r * 0.29,
      x = ex + r * 0.03;
    plate(ctx, disc(x, y, r * 0.2), STEEL, r * 0.06, 0.35);
    const lens = ctx.createRadialGradient(x + r * 0.03, y, 0, x, y, r * 0.15);
    const hot = pose.hurt > 0 ? ['#ffd0b8', '#e0301c', '#2a0504'] : ['#dffaff', '#2b9fc0', '#04161e'];
    lens.addColorStop(0, pose.wreck ? '#22262a' : hot[0]);
    lens.addColorStop(0.35, pose.wreck ? '#14171a' : hot[1]);
    lens.addColorStop(1, pose.wreck ? '#08090a' : hot[2]);
    ctx.fillStyle = lens;
    ctx.fill(disc(x, y, r * 0.15));
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.05, y - r * 0.07, r * 0.045, r * 0.025, -0.6, 0, Math.PI * 2);
    ctx.fill();
    if (!pose.wreck) glow(ctx, x + r * 0.05, y, r * 0.3, pose.hurt > 0 ? '#ff4a30' : '#6fe0ff', 0.45);
  }
  if (pose.hurt > 0) {
    ctx.fillStyle = 'rgba(255,240,220,0.5)';
    ctx.fill(hull);
  }
  ctx.restore();

  if (pose.boost) for (const sy of [-0.4, 0.4]) flameJet(ctx, -r * 0.9, sy * r, -1, r * (0.9 + Math.random() * 0.4), r * 0.2);
  if (pose.shield) {
    const R = r * 1.55 + Math.sin(pose.t * 10) * 2;
    const g = ctx.createRadialGradient(-R * 0.2, -R * 0.2, R * 0.3, 0, 0, R);
    g.addColorStop(0, 'rgba(150,215,255,0.04)');
    g.addColorStop(0.8, 'rgba(130,205,255,0.2)');
    g.addColorStop(0.97, 'rgba(220,245,255,0.75)');
    g.addColorStop(1, 'rgba(160,220,255,0)');
    ctx.fillStyle = g;
    ctx.fill(disc(0, 0, R));
  }
}

/** Burning gas shooting out one way. */
function flameJet(ctx: Ctx, x: number, y: number, dir: number, len: number, wide: number) {
  for (let i = 0; i < 6; i++) {
    const u = i / 6;
    glow(ctx, x + dir * len * u, y + (Math.random() - 0.5) * wide * u, wide * (1.6 - u), ['#cfe6ff', '#fff0b8', '#ffc04a', '#ff8a20', '#e0480c', '#8a2408'][i], 0.9);
  }
}

function drawWeapon(ctx: Ctx, id: string, r: number, pose: Pose) {
  ctx.save();
  ctx.translate(r * 0.8, 0);
  if (id === 'saw') {
    const R = r * 0.55;
    for (const y of [-0.17, 0.17]) plate(ctx, rect(0, y * r - r * 0.06, r * 0.6, r * 0.12, r * 0.03), IRON, r * 0.05);
    ctx.translate(r * 0.55, 0);
    ctx.save();
    ctx.rotate(pose.firing ? pose.t * 40 : 0);
    const blade = new Path2D();
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      blade.lineTo(Math.cos(a) * R * 0.83, Math.sin(a) * R * 0.83);
      blade.lineTo(Math.cos(a + 0.24) * R, Math.sin(a + 0.24) * R);
    }
    blade.closePath();
    ctx.fillStyle = fillOf(ctx, 'metal', 0, 0, 40, '#c3c9d0');
    ctx.fill(blade);
    ctx.strokeStyle = 'rgba(20,22,26,0.7)';
    ctx.lineWidth = 0.8;
    ctx.stroke(blade);
    ctx.fillStyle = '#17191c';
    for (let i = 0; i < 5; i++) ctx.fill(disc(Math.cos(i * 1.257) * R * 0.55, Math.sin(i * 1.257) * R * 0.55, R * 0.08));
    ctx.restore();
    // light sliding over the disc stays still while it spins
    const sheen = ctx.createConicGradient(0.6, 0, 0);
    [0, 0.13, 0.25, 0.5, 0.63, 0.75, 1].forEach((s, i) => sheen.addColorStop(s, i % 3 === 1 ? 'rgba(255,255,255,0.65)' : 'rgba(20,24,30,0.22)'));
    ctx.fillStyle = sheen;
    ctx.fill(disc(0, 0, R * 0.84));
    plate(ctx, disc(0, 0, R * 0.26), IRON, R * 0.12, 0.35);
    if (pose.firing) glow(ctx, R, 0, r * 0.5, '#ffc878', 0.6);
  } else if (id === 'hammer') {
    // swings down from above: swing 0..0.5 raising, 0.5..1 slamming
    const s = pose.swing;
    const lift = s <= 0 ? 0 : s < 0.5 ? s * 2 : 1 - (s - 0.5) * 2;
    const len = r * (0.9 - lift * 0.5);
    const hs = r * (0.55 + lift * 0.25);
    if (lift > 0.05) shadow(ctx, len + r * 0.2 + lift * 8, lift * 12, hs, hs, 0.6);
    solid(ctx, rect(-r * 0.1, -r * 0.09, len + r * 0.1, r * 0.18, r * 0.05), fillOf(ctx, 'wood', 0, 0, 60, '#8a6238'), r * 0.08);
    plate(ctx, rect(len - hs * 0.32, -hs * 0.72, hs * 0.72, hs * 1.44, hs * 0.1), '#6f757e', hs * 0.18, 0.3);
    for (const y of [-0.72, 0.58]) plate(ctx, rect(len - hs * 0.36, y * hs, hs * 0.8, hs * 0.14, hs * 0.04), STEEL, hs * 0.05, 0.4);
  } else if (id === 'flipper') {
    const s = pose.swing;
    const up = s > 0 ? Math.sin(Math.min(1, s) * Math.PI) : 0;
    const L = r * (0.6 + up * 0.5),
      W = r * (0.7 + up * 0.3);
    for (const y of [-0.4, 0.4]) plate(ctx, rect(-r * 0.1, y * r - r * 0.06, L * 0.7, r * 0.12, r * 0.05), '#b9bfc6', r * 0.05, 0.4);
    if (up > 0.1) shadow(ctx, L * 0.7 + up * 8, up * 10, L * 0.8, W, 0.5);
    const blade = poly([0, -r * 0.8], [L, -W], [L + r * 0.08, 0], [L, W], [0, r * 0.8]);
    plate(ctx, blade, '#9aa2ac', r * 0.14, 0.32);
    ctx.fillStyle = 'rgba(245,250,255,0.8)';
    ctx.fill(poly([L - r * 0.05, -W], [L, -W], [L + r * 0.08, 0], [L, W], [L - r * 0.05, W], [L + r * 0.02, 0]));
    for (const y of [-0.5, 0, 0.5]) bolt(ctx, r * 0.18, y * r, r * 0.05);
  } else if (id === 'blaster') {
    const kick = pose.swing > 0 ? (1 - pose.swing) * r * 0.15 : 0;
    for (const y of [-0.31, 0.31]) {
      plate(ctx, rect(-kick - r * 0.05, y * r - r * 0.14, r * 0.5, r * 0.28, r * 0.06), IRON, r * 0.1, 0.25);
      plate(ctx, rect(r * 0.4 - kick, y * r - r * 0.075, r * 0.48, r * 0.15, r * 0.03), STEEL, r * 0.06, 0.35);
      ctx.fillStyle = '#17181b';
      for (let i = 0; i < 4; i++) ctx.fillRect(r * (0.45 + i * 0.09) - kick, y * r - r * 0.05, r * 0.04, r * 0.1);
      glow(ctx, r * 0.9 - kick, y * r, r * (pose.firing ? 0.4 : 0.2), '#ff62dc', pose.firing ? 0.95 : 0.6);
    }
  } else if (id === 'rocket') {
    plate(ctx, rect(-r * 0.2, -r * 0.55, r * 0.75, r * 1.1, r * 0.1), '#565d4c', r * 0.14, 0.22);
    const ready = pose.swing <= 0 || pose.swing > 0.9;
    for (const sy of [-0.27, 0.27]) {
      plate(ctx, rect(-r * 0.1, sy * r - r * 0.2, r * 0.7, r * 0.4, r * 0.18), '#474d40', r * 0.12, 0.25);
      ctx.fillStyle = '#0b0c0d';
      ctx.fill(rect(r * 0.44, sy * r - r * 0.15, r * 0.18, r * 0.3, r * 0.07));
      if (ready) plate(ctx, tube([[r * 0.3, sy * r], [r * 0.56, sy * r], [r * 0.76, sy * r]], [r * 0.24, r * 0.22, r * 0.03]), '#b03a24', r * 0.08, 0.35);
    }
  } else if (id === 'flame') {
    plate(ctx, disc(-r * 0.02, 0, r * 0.24), '#a5482a', r * 0.12, 0.35);
    plate(ctx, rect(0, -r * 0.11, r * 0.6, r * 0.22, r * 0.05), IRON, r * 0.08, 0.3);
    plate(ctx, rect(r * 0.48, -r * 0.19, r * 0.2, r * 0.38, r * 0.05), '#a8743c', r * 0.09, 0.35);
    glow(ctx, r * 0.72, 0, r * 0.18, '#6fb0ff', 0.9);
    if (pose.firing) {
      for (let i = 0; i < 16; i++) {
        const u = Math.random(),
          d = r * (0.7 + u * 2.8);
        const spread = (d / (r * 3.5)) * r * 1.1;
        const y = (Math.random() - 0.5) * spread * 1.6;
        if (u > 0.75) puff(ctx, d, y, r * 0.55, '#1a1614', 0.35);
        glow(ctx, d, y, r * (0.25 + u * 0.75), u < 0.25 ? '#fff2c0' : u < 0.55 ? '#ffb63c' : '#ea5a10', 0.85 - u * 0.45);
      }
    }
  }
  ctx.restore();
}
