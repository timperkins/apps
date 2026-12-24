// Sliding, bumping shapes, without any drawing or sound. Every shape collides as a circle.

export const KINDS = ['circle', 'square', 'triangle', 'star', 'heart', 'flower', 'moon'] as const;
export type Kind = (typeof KINDS)[number];

export interface Shape {
  kind: Kind;
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  /** The pointer holding this shape, and where it wants the shape to be. */
  held: { id: number; x: number; y: number; dx: number; dy: number } | null;
}

export interface Bump {
  shape: Shape;
  other: Shape | null;
  speed: number;
}

/** Touches this far outside a shape still grab it. */
const REACH = 1.45;
const MAX_SPEED = 1500;
const GLIDE = 1.1;
const IDLE_SECONDS = 5;

export class ShapeWorld {
  shapes: Shape[] = [];
  width = 0;
  height = 0;
  private idle = 0;

  constructor(private random: () => number = Math.random) {}

  resize(width: number, height: number): void {
    // Sized so that all the shapes together cover about a third of the screen.
    const r = Math.min(
      110,
      Math.min(width, height) * 0.17,
      Math.sqrt((width * height * 0.32) / KINDS.length / Math.PI),
    );
    if (!this.shapes.length) {
      const columns = width > height ? 4 : 2;
      const rows = Math.ceil(KINDS.length / columns);
      this.shapes = KINDS.map((kind, i) => {
        const row = Math.floor(i / columns);
        const inRow = row === rows - 1 ? KINDS.length - row * columns : columns;
        return {
          kind,
          x: ((i % columns) + 0.5) * (width / inRow) + (this.random() - 0.5) * r * 0.3,
          y: (row + 0.5) * (height / rows) + (this.random() - 0.5) * r * 0.3,
          r,
          vx: 0,
          vy: 0,
          angle: 0,
          spin: 0,
          held: null,
        };
      });
    } else {
      for (const s of this.shapes) {
        s.x *= width / this.width;
        s.y *= height / this.height;
        s.r = r;
      }
    }
    this.width = width;
    this.height = height;
  }

  grab(id: number, x: number, y: number): Shape | null {
    let best: Shape | null = null;
    let bestDistance = Infinity;
    for (const s of this.shapes) {
      const distance = Math.hypot(s.x - x, s.y - y);
      if (!s.held && distance < s.r * REACH && distance < bestDistance) {
        best = s;
        bestDistance = distance;
      }
    }
    if (best) best.held = { id, x, y, dx: best.x - x, dy: best.y - y };
    return best;
  }

  drag(id: number, x: number, y: number): void {
    for (const s of this.shapes) {
      if (s.held?.id === id) {
        s.held.x = x;
        s.held.y = y;
      }
    }
  }

  release(id: number): void {
    for (const s of this.shapes) if (s.held?.id === id) s.held = null;
  }

  update(dt: number): Bump[] {
    const bumps: Bump[] = [];
    this.nudgeWhenIdle(dt);

    // Short steps, so a fast shape cannot pass through another one.
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let i = 0; i < steps; i++) this.step(dt / steps, bumps);
    return bumps;
  }

  /** After a quiet moment one shape drifts off by itself, to catch the eye again. */
  private nudgeWhenIdle(dt: number): void {
    this.idle = this.shapes.some((s) => s.held) ? 0 : this.idle + dt;
    if (this.idle < IDLE_SECONDS || !this.shapes.length) return;
    this.idle = IDLE_SECONDS - 2.5;
    const s = this.shapes[Math.floor(this.random() * this.shapes.length)];
    const angle = this.random() * Math.PI * 2;
    s.vx += Math.cos(angle) * 150;
    s.vy += Math.sin(angle) * 150;
  }

  private step(dt: number, bumps: Bump[]): void {
    for (const s of this.shapes) {
      if (s.held) {
        // The shape chases the finger, and its offset from the finger closes as it goes.
        s.held.dx *= Math.exp(-4 * dt);
        s.held.dy *= Math.exp(-4 * dt);
        const follow = 1 - Math.exp(-30 * dt);
        s.vx += ((s.held.x + s.held.dx - s.x) * 18 - s.vx) * follow;
        s.vy += ((s.held.y + s.held.dy - s.y) * 18 - s.vy) * follow;
      } else {
        const glide = Math.exp(-GLIDE * dt);
        s.vx *= glide;
        s.vy *= glide;
      }
      const speed = Math.hypot(s.vx, s.vy);
      if (speed > MAX_SPEED) {
        s.vx *= MAX_SPEED / speed;
        s.vy *= MAX_SPEED / speed;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      // Shapes tip as they slide, then settle upright so their faces stay readable.
      s.spin += (s.vx * 0.012 - s.angle * 14 - s.spin * 3) * dt;
      s.angle += s.spin * dt;
    }

    for (let i = 0; i < this.shapes.length; i++) {
      for (let j = i + 1; j < this.shapes.length; j++) this.collide(this.shapes[i], this.shapes[j], bumps);
    }
    for (const s of this.shapes) this.keepInside(s, bumps);
  }

  private collide(a: Shape, b: Shape, bumps: Bump[]): void {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy) || 0.01;
    const overlap = a.r + b.r - distance;
    if (overlap <= 0) return;
    const nx = dx / distance;
    const ny = dy / distance;
    // A held shape is heavy: it pushes the others along instead of being knocked away.
    const wa = a.held && !b.held ? 0.05 : 1;
    const wb = b.held && !a.held ? 0.05 : 1;
    const total = wa + wb;
    a.x -= (nx * overlap * wa) / total;
    a.y -= (ny * overlap * wa) / total;
    b.x += (nx * overlap * wb) / total;
    b.y += (ny * overlap * wb) / total;
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closing <= 0) return;
    const impulse = (closing * 1.75) / total;
    a.vx -= nx * impulse * wa;
    a.vy -= ny * impulse * wa;
    b.vx += nx * impulse * wb;
    b.vy += ny * impulse * wb;
    bumps.push({ shape: a, other: b, speed: closing });
  }

  private keepInside(s: Shape, bumps: Bump[]): void {
    const x = Math.min(Math.max(s.x, s.r), this.width - s.r);
    const y = Math.min(Math.max(s.y, s.r), this.height - s.r);
    if (x !== s.x) {
      if ((s.x - x) * s.vx > 0) {
        if (!s.held) bumps.push({ shape: s, other: null, speed: Math.abs(s.vx) });
        s.vx *= -0.75;
      }
      s.x = x;
    }
    if (y !== s.y) {
      if ((s.y - y) * s.vy > 0) {
        if (!s.held) bumps.push({ shape: s, other: null, speed: Math.abs(s.vy) });
        s.vy *= -0.75;
      }
      s.y = y;
    }
  }
}
