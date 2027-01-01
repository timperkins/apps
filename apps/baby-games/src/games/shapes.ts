import { playTap } from '../audio';
import type { Game } from '../stage';
import { KINDS, ShapeWorld, type Kind, type Shape } from './shape-world';

const PAPER = '#f4e9d8';
const INK = '#2b2f4a';
const COLORS: Record<Kind, string> = {
  circle: '#e4572e',
  square: '#2a7f9e',
  triangle: '#f2b134',
  star: '#e88fb0',
  heart: '#c93c4f',
  flower: '#6a5fb0',
  moon: '#4f9d69',
};
/** Where the face sits, as a share of the radius. */
const FACE_Y: Partial<Record<Kind, number>> = { triangle: 0.2, heart: -0.12, star: 0.06 };
const FACE_X: Partial<Record<Kind, number>> = { moon: -0.42 };
const TRAIL_LIFE = 0.7;
const QUIET_SPEED = 45;

interface Look {
  /** Eased 0 to 1 while the shape is held. */
  lift: number;
  /** Seconds since the last bump, for the happy squint. */
  sinceBump: number;
  blinkIn: number;
}

export function createShapes(): Game {
  const world = new ShapeWorld();
  const looks = new Map<Shape, Look>();
  const trail: { x: number; y: number; r: number; color: string; age: number }[] = [];
  const ripples: { x: number; y: number; age: number }[] = [];
  const paths = Object.fromEntries(KINDS.map((kind) => [kind, outline(kind)])) as Record<Kind, Path2D>;
  let trailClock = 0;

  const lookOf = (s: Shape) => {
    let look = looks.get(s);
    if (!look) looks.set(s, (look = { lift: 0, sinceBump: 9, blinkIn: 1 + Math.random() * 5 }));
    return look;
  };

  const grab = (id: number, x: number, y: number) => {
    const shape = world.grab(id, x, y);
    if (shape) {
      lookOf(shape).sinceBump = 0;
      playTap(KINDS.indexOf(shape.kind), 0.32);
    }
    return shape;
  };

  return {
    resize: (width, height) => world.resize(width, height),
    down(id, x, y) {
      if (!grab(id, x, y)) ripples.push({ x, y, age: 0 });
    },
    move(id, x, y) {
      // A finger that started on empty paper picks up the first shape it reaches.
      if (world.shapes.some((s) => s.held?.id === id)) world.drag(id, x, y);
      else grab(id, x, y);
    },
    up: (id) => world.release(id),
    update(dt) {
      for (const { shape, other, speed } of world.update(dt)) {
        const look = lookOf(shape);
        if (speed > QUIET_SPEED && look.sinceBump > 0.12) {
          playTap(KINDS.indexOf(shape.kind), Math.min(0.4, 0.08 + speed / 2000));
          look.sinceBump = 0;
          if (other) lookOf(other).sinceBump = 0;
        }
      }
      for (const s of world.shapes) {
        const look = lookOf(s);
        look.lift += ((s.held ? 1 : 0) - look.lift) * (1 - Math.exp(-14 * dt));
        look.sinceBump += dt;
        look.blinkIn -= dt;
        if (look.blinkIn < -0.13) look.blinkIn = 2 + Math.random() * 4;
      }
      trailClock += dt;
      if (trailClock > 0.03) {
        trailClock = 0;
        for (const s of world.shapes) {
          if (Math.hypot(s.vx, s.vy) > 110) {
            trail.push({ x: s.x, y: s.y, r: s.r * 0.62, color: COLORS[s.kind], age: 0 });
          }
        }
      }
      for (const dot of trail) dot.age += dt;
      while (trail.length && trail[0].age > TRAIL_LIFE) trail.shift();
      for (const ripple of ripples) ripple.age += dt;
      while (ripples.length && ripples[0].age > 0.6) ripples.shift();
    },
    draw(ctx) {
      ctx.fillStyle = PAPER;
      ctx.fillRect(0, 0, world.width, world.height);
      for (const dot of trail) {
        const left = 1 - dot.age / TRAIL_LIFE;
        ctx.globalAlpha = left * 0.13;
        ctx.fillStyle = dot.color;
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, dot.r * left, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      for (const ripple of ripples) {
        ctx.globalAlpha = 0.25 * (1 - ripple.age / 0.6);
        ctx.beginPath();
        ctx.arc(ripple.x, ripple.y, 14 + ripple.age * 90, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // Held shapes are drawn last, on top.
      const ordered = [...world.shapes].sort((a, b) => Number(!!a.held) - Number(!!b.held));
      for (const s of ordered) drawShape(ctx, s, lookOf(s), paths[s.kind]);
    },
  };
}

function drawShape(ctx: CanvasRenderingContext2D, s: Shape, look: Look, path: Path2D): void {
  const squash = Math.max(0, 1 - look.sinceBump / 0.35);
  const wobble = Math.sin(look.sinceBump * 32) * 0.05 * squash;
  const size = s.r * (1 + look.lift * 0.08);

  const place = (dx: number, dy: number) => {
    ctx.save();
    ctx.translate(s.x + dx, s.y + dy);
    ctx.rotate(s.angle);
    ctx.scale(size * (1 + wobble), size * (1 - wobble));
  };

  const drop = s.r * (0.05 + look.lift * 0.13);
  place(drop * 0.5, drop);
  ctx.fillStyle = 'rgb(96 66 40 / 0.22)';
  ctx.fill(path);
  ctx.restore();

  place(0, 0);
  ctx.fillStyle = COLORS[s.kind];
  ctx.fill(path);

  ctx.translate(FACE_X[s.kind] ?? 0, FACE_Y[s.kind] ?? 0);
  const glad = look.sinceBump < 0.45 || look.lift > 0.5;
  const blink = look.blinkIn < 0;
  const eye = 0.17;
  ctx.strokeStyle = ctx.fillStyle = INK;
  ctx.lineWidth = 0.055;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    if (glad) {
      ctx.arc(side * eye, 0, 0.075, Math.PI, Math.PI * 2);
      ctx.stroke();
    } else if (blink) {
      ctx.moveTo(side * eye - 0.06, 0);
      ctx.lineTo(side * eye + 0.06, 0);
      ctx.stroke();
    } else {
      ctx.arc(side * eye, 0, 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.beginPath();
  ctx.arc(0, 0.1, glad ? 0.13 : 0.09, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

/** Outlines in a unit circle, so that a shape's radius is its scale. */
export function outline(kind: Kind): Path2D {
  const path = new Path2D();
  const rounded = (points: [number, number][], corner: number) => {
    const last = points[points.length - 1];
    path.moveTo((last[0] + points[0][0]) / 2, (last[1] + points[0][1]) / 2);
    points.forEach((p, i) => {
      const next = points[(i + 1) % points.length];
      path.arcTo(p[0], p[1], next[0], next[1], corner);
    });
    path.closePath();
  };
  const polar = (angle: number, d: number): [number, number] => [Math.cos(angle) * d, Math.sin(angle) * d];

  switch (kind) {
    case 'circle':
      path.arc(0, 0, 0.98, 0, Math.PI * 2);
      break;
    case 'square':
      rounded([[-0.84, -0.84], [0.84, -0.84], [0.84, 0.84], [-0.84, 0.84]], 0.2);
      break;
    case 'triangle':
      rounded([[0, -1.12], [1.1, 0.82], [-1.1, 0.82]], 0.2);
      break;
    case 'star':
      rounded(
        Array.from({ length: 10 }, (_, i) => polar((i * Math.PI) / 5 - Math.PI / 2, i % 2 ? 0.62 : 1.14)),
        0.1,
      );
      break;
    case 'heart':
      path.moveTo(0, 0.95);
      path.bezierCurveTo(-0.55, 0.6, -1.08, 0.15, -1.02, -0.38);
      path.bezierCurveTo(-0.96, -0.95, -0.25, -1.02, 0, -0.5);
      path.bezierCurveTo(0.25, -1.02, 0.96, -0.95, 1.02, -0.38);
      path.bezierCurveTo(1.08, 0.15, 0.55, 0.6, 0, 0.95);
      break;
    case 'flower':
      for (let i = 0; i < 6; i++) {
        const [x, y] = polar((i * Math.PI) / 3, 0.58);
        path.moveTo(x + 0.4, y);
        path.arc(x, y, 0.4, 0, Math.PI * 2);
      }
      path.moveTo(0.6, 0);
      path.arc(0, 0, 0.6, 0, Math.PI * 2);
      break;
    case 'moon':
      path.arc(0, 0, 0.98, 0.28 * Math.PI, 1.72 * Math.PI);
      path.quadraticCurveTo(-0.32, 0, 0.625, 0.755);
      path.closePath();
      break;
  }
  return path;
}
