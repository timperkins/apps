// Bubble movement and popping, without any drawing or sound.

export interface Bubble {
  x: number;
  y: number;
  r: number;
  /** 0 for the smallest bubbles, 1 for the biggest. */
  size: number;
  vx: number;
  vy: number;
  phase: number;
  age: number;
  hue: number;
}

/** Little fingers miss, so a tap counts this far outside the bubble. */
const REACH = 22;
const HUES = 6;
const RESPAWN_SECONDS = [0.4, 1.4];

const between = (min: number, max: number, random: () => number) => min + random() * (max - min);

export class BubbleWorld {
  bubbles: Bubble[] = [];
  width = 0;
  height = 0;
  private due: number[] = [];
  private lastHue = 0;

  constructor(private random: () => number = Math.random) {}

  resize(width: number, height: number): void {
    const first = this.width === 0;
    const sx = first ? 1 : width / this.width;
    const sy = first ? 1 : height / this.height;
    this.width = width;
    this.height = height;
    for (const b of this.bubbles) {
      b.x *= sx;
      b.y *= sy;
    }
    while (this.bubbles.length + this.due.length < this.target()) {
      if (first) this.spawn(between(0.1, 0.9, this.random) * height);
      else this.due.push(this.random());
    }
  }

  /** How many bubbles suit this screen. */
  target(): number {
    return Math.round(Math.min(16, Math.max(8, (this.width * this.height) / 38000)));
  }

  private spawn(y?: number): void {
    const size = this.random();
    const base = Math.min(this.width, this.height, 900);
    const r = Math.max(34, base * (0.085 + size * 0.06));
    this.lastHue = (this.lastHue + 1 + Math.floor(this.random() * (HUES - 1))) % HUES;
    this.bubbles.push({
      x: between(r, this.width - r, this.random),
      y: y ?? this.height + r,
      r,
      size,
      vx: between(-14, 14, this.random),
      vy: y === undefined ? -90 : between(-20, 10, this.random),
      phase: this.random() * Math.PI * 2,
      age: 0,
      hue: this.lastHue,
    });
  }

  update(dt: number): void {
    this.due = this.due.map((t) => t - dt);
    const arriving = this.due.filter((t) => t <= 0).length;
    this.due = this.due.filter((t) => t > 0);
    for (let i = 0; i < arriving && this.bubbles.length < this.target(); i++) this.spawn();

    for (const b of this.bubbles) {
      b.age += dt;
      // A slow wandering breeze, different for each bubble.
      b.vx += Math.sin(b.age * 0.5 + b.phase) * 14 * dt;
      b.vy += Math.cos(b.age * 0.37 + b.phase * 2) * 12 * dt;
      // Soft walls: the push grows as a bubble crosses the edge.
      b.vx += (Math.max(0, b.r - b.x) - Math.max(0, b.x + b.r - this.width)) * 5 * dt;
      b.vy += (Math.max(0, b.r - b.y) - Math.max(0, b.y + b.r - this.height)) * 5 * dt;
      const speed = Math.hypot(b.vx, b.vy);
      if (speed > 34) {
        const slow = Math.max(34 / speed, 1 - 0.9 * dt);
        b.vx *= slow;
        b.vy *= slow;
      }
    }

    // Bubbles nudge each other apart, so they don't pile up.
    for (let i = 0; i < this.bubbles.length; i++) {
      for (let j = i + 1; j < this.bubbles.length; j++) {
        const a = this.bubbles[i];
        const b = this.bubbles[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.hypot(dx, dy) || 1;
        const overlap = a.r + b.r - distance;
        if (overlap <= 0) continue;
        const push = (overlap * 2.5 * dt) / distance;
        a.vx -= dx * push;
        a.vy -= dy * push;
        b.vx += dx * push;
        b.vy += dy * push;
      }
    }

    for (const b of this.bubbles) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
  }

  /** Pops the bubble under a touch and returns it, or null for a miss. */
  popAt(x: number, y: number): Bubble | null {
    let best = -1;
    let bestDistance = Infinity;
    this.bubbles.forEach((b, i) => {
      const distance = Math.hypot(b.x - x, b.y - y) - b.r;
      if (distance <= REACH && distance < bestDistance) {
        best = i;
        bestDistance = distance;
      }
    });
    if (best < 0) return null;
    const [popped] = this.bubbles.splice(best, 1);
    this.due.push(between(RESPAWN_SECONDS[0], RESPAWN_SECONDS[1], this.random));
    return popped;
  }
}
