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
}

function shade(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

/** Draws a robot at the origin facing +x, at radius r units. */
export function drawRobot(ctx: CanvasRenderingContext2D, b: Build, pose: Pose) {
  const bd = body(b),
    dr = drive(b),
    wp = weapon(b);
  const r = bd.r;
  const col = b.color;

  // ---- drive (under the body) ----
  ctx.save();
  if (dr.id === 'wheels') {
    ctx.fillStyle = '#1b1d22';
    for (const sx of [-0.55, 0.55])
      for (const sy of [-1, 1]) {
        ctx.fillRect(sx * r - r * 0.28, sy * r * 0.95 - r * 0.18, r * 0.56, r * 0.36);
      }
    ctx.fillStyle = '#555a66';
    const roll = pose.moving ? (pose.t * 30) % (r * 0.56) : 0;
    for (const sx of [-0.55, 0.55])
      for (const sy of [-1, 1]) ctx.fillRect(sx * r - r * 0.28 + roll, sy * r * 0.95 - r * 0.18, 2, r * 0.36);
  } else if (dr.id === 'treads') {
    ctx.fillStyle = '#25272d';
    for (const sy of [-1, 1]) ctx.fillRect(-r * 1.05, sy * r * 0.9 - r * 0.24, r * 2.1, r * 0.48);
    ctx.fillStyle = '#4c505b';
    const step = r * 0.3,
      off = pose.moving ? (pose.t * 120) % step : 0;
    for (const sy of [-1, 1])
      for (let x = -r * 1.05 + off; x < r * 1.05; x += step) ctx.fillRect(x, sy * r * 0.9 - r * 0.24, 3, r * 0.48);
  } else if (dr.id === 'hover') {
    const g = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 1.35);
    g.addColorStop(0, 'rgba(120,240,255,0.7)');
    g.addColorStop(1, 'rgba(120,240,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * (1.3 + Math.sin(pose.t * 12) * 0.05), 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#2b2d33';
    ctx.lineWidth = r * 0.14;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++)
      for (const sy of [-1, 1]) {
        const wig = pose.moving ? Math.sin(pose.t * 18 + i * 2 + (sy > 0 ? 1 : 0)) * 0.25 : 0;
        const a = sy * (Math.PI / 2) + (i - 1) * 0.6 * sy + wig;
        const kx = Math.cos(a) * r * 1.0,
          ky = Math.sin(a) * r * 1.0;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(kx, ky);
        ctx.lineTo(kx * 1.35 + (i - 1) * r * 0.2, ky * 1.35);
        ctx.stroke();
      }
  }
  ctx.restore();

  // ---- weapon (in front) ----
  drawWeapon(ctx, wp.id, r, pose);

  // ---- body ----
  ctx.save();
  ctx.beginPath();
  if (bd.id === 'scout') roundRect(ctx, -r * 0.9, -r * 0.75, r * 1.8, r * 1.5, r * 0.45);
  else if (bd.id === 'brawler') roundRect(ctx, -r * 0.9, -r * 0.85, r * 1.8, r * 1.7, r * 0.22);
  else if (bd.id === 'tank' || bd.id === 'titan') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
  } else {
    ctx.moveTo(r * 1.05, -r * 0.4);
    ctx.lineTo(r * 1.05, r * 0.4);
    ctx.lineTo(-r * 0.85, r * 0.9);
    ctx.lineTo(-r * 0.85, -r * 0.9);
    ctx.closePath();
  }
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, shade(col, 0.35));
  g.addColorStop(1, shade(col, -0.3));
  ctx.fillStyle = pose.hurt > 0 ? '#fff' : g;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = shade(col, -0.55);
  ctx.stroke();
  // rivets and a panel
  ctx.fillStyle = shade(col, -0.45);
  for (const [x, y] of [
    [-0.55, -0.5],
    [-0.55, 0.5],
  ])
    ctx.beginPath(), ctx.arc(x * r, y * r, r * 0.07, 0, Math.PI * 2), ctx.fill();
  if (bd.id === 'tank' || bd.id === 'titan') {
    ctx.strokeStyle = shade(col, -0.4);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.stroke();
  }
  // eyes looking forward
  const ex = bd.id === 'wedge' ? r * 0.15 : r * 0.38;
  for (const sy of [-1, 1]) {
    ctx.fillStyle = '#10131a';
    ctx.beginPath();
    ctx.arc(ex, sy * r * 0.3, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pose.hurt > 0 ? '#ff3b3b' : '#7ff6ff';
    ctx.beginPath();
    ctx.arc(ex + r * 0.06, sy * r * 0.3, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (pose.boost) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,170,40,0.8)';
    for (const sy of [-0.4, 0.4]) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, sy * r - r * 0.15);
      ctx.lineTo(-r * (1.6 + Math.random() * 0.5), sy * r);
      ctx.lineTo(-r * 0.9, sy * r + r * 0.15);
      ctx.fill();
    }
    ctx.restore();
  }
  if (pose.shield) {
    ctx.save();
    ctx.strokeStyle = 'rgba(140,220,255,0.9)';
    ctx.fillStyle = 'rgba(140,220,255,0.18)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.55 + Math.sin(pose.t * 10) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawWeapon(ctx: CanvasRenderingContext2D, id: string, r: number, pose: Pose) {
  ctx.save();
  ctx.translate(r * 0.8, 0);
  if (id === 'saw') {
    ctx.fillStyle = '#6a6f7a';
    ctx.fillRect(0, -r * 0.12, r * 0.4, r * 0.24);
    ctx.translate(r * 0.55, 0);
    ctx.rotate(pose.firing ? pose.t * 40 : 0);
    const R = r * 0.55;
    ctx.fillStyle = '#c9ced8';
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const rr = i % 2 ? R : R * 0.8;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4a4f5a';
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.3, 0, Math.PI * 2);
    ctx.fill();
    if (pose.firing) {
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.65, 0, Math.PI * 1.2);
      ctx.stroke();
    }
  } else if (id === 'hammer') {
    // swings down from above: swing 0..0.5 raising, 0.5..1 slamming
    const s = pose.swing;
    const lift = s <= 0 ? 0 : s < 0.5 ? s * 2 : 1 - (s - 0.5) * 2;
    const len = r * (0.9 - lift * 0.5);
    ctx.fillStyle = '#7a5a3a';
    ctx.fillRect(0, -r * 0.09, len, r * 0.18);
    ctx.fillStyle = '#5b606c';
    const hs = r * (0.55 + lift * 0.25);
    ctx.fillRect(len - hs * 0.3, -hs * 0.7, hs * 0.7, hs * 1.4);
    ctx.fillStyle = '#8d93a0';
    ctx.fillRect(len - hs * 0.3, -hs * 0.7, hs * 0.2, hs * 1.4);
  } else if (id === 'flipper') {
    const s = pose.swing;
    const up = s > 0 ? Math.sin(Math.min(1, s) * Math.PI) : 0;
    ctx.fillStyle = '#9aa0ad';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.8);
    ctx.lineTo(r * (0.6 + up * 0.5), -r * (0.7 + up * 0.3));
    ctx.lineTo(r * (0.6 + up * 0.5), r * (0.7 + up * 0.3));
    ctx.lineTo(0, r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#555a66';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (up > 0.3) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(r * (0.5 + up * 0.5), -r * 0.8, 3, r * 1.6);
    }
  } else if (id === 'blaster') {
    const kick = pose.swing > 0 ? (1 - pose.swing) * r * 0.15 : 0;
    ctx.fillStyle = '#3a3f4a';
    ctx.fillRect(-kick, -r * 0.42, r * 0.85, r * 0.22);
    ctx.fillRect(-kick, r * 0.2, r * 0.85, r * 0.22);
    ctx.fillStyle = '#ff4fd8';
    ctx.fillRect(r * 0.75 - kick, -r * 0.42, r * 0.1, r * 0.22);
    ctx.fillRect(r * 0.75 - kick, r * 0.2, r * 0.1, r * 0.22);
  } else if (id === 'rocket') {
    ctx.fillStyle = '#3a3f4a';
    roundRect(ctx, -r * 0.2, -r * 0.55, r * 0.75, r * 1.1, r * 0.15);
    ctx.fill();
    const ready = pose.swing <= 0 || pose.swing > 0.9;
    for (const sy of [-0.27, 0.27]) {
      ctx.fillStyle = ready ? '#ff6a3a' : '#555';
      ctx.beginPath();
      ctx.arc(r * 0.5, sy * r, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === 'flame') {
    ctx.fillStyle = '#4a4f5a';
    ctx.fillRect(0, -r * 0.15, r * 0.6, r * 0.3);
    ctx.fillStyle = '#d46a2a';
    ctx.fillRect(r * 0.5, -r * 0.2, r * 0.15, r * 0.4);
    if (pose.firing) {
      for (let i = 0; i < 10; i++) {
        const d = r * 0.7 + Math.random() * r * 2.8;
        const spread = (d / (r * 3.5)) * r * 1.1;
        ctx.fillStyle = `rgba(255,${120 + Math.floor(Math.random() * 120)},30,${0.7 - d / (r * 6)})`;
        ctx.beginPath();
        ctx.arc(d, (Math.random() - 0.5) * spread * 2, r * (0.15 + d / (r * 10)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rad: number) {
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
