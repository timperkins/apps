// Backgrounds other than the photo: calming, touchable patterns, and zen scenes with soft sounds.
// Each draws on one full-screen canvas behind the board and reacts to taps and drags on empty
// space (main.ts forwards them as poke()).
import { CHIME_NOTES, audio, chime, drip, noiseBed, plop, splash } from './sounds';

export type SceneId = 'photo' | 'ripples' | 'sand' | 'lights' | 'pond' | 'shore' | 'chimes';

export const SCENES: { id: SceneId; name: string; icon: string; group: 'photo' | 'pattern' | 'zen' }[] = [
  { id: 'photo', name: 'My photo', icon: '🖼️', group: 'photo' },
  { id: 'ripples', name: 'Ripples', icon: '🌊', group: 'pattern' },
  { id: 'sand', name: 'Zen sand', icon: '🪨', group: 'pattern' },
  { id: 'lights', name: 'Drifting lights', icon: '✨', group: 'pattern' },
  { id: 'pond', name: 'Rainy pond', icon: '🌧️', group: 'zen' },
  { id: 'shore', name: 'Ocean shore', icon: '🏖️', group: 'zen' },
  { id: 'chimes', name: 'Wind chimes', icon: '🎐', group: 'zen' },
];

export function isScene(value: unknown): value is SceneId {
  return SCENES.some((s) => s.id === value);
}

export function hasSound(id: SceneId): boolean {
  return SCENES.find((s) => s.id === id)?.group === 'zen';
}

interface Painter {
  resize(w: number, h: number): void;
  draw(g: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number): void;
  poke(x: number, y: number, down: boolean, pressed: boolean): void;
  /** Start the sound bed (called again after a gesture if audio wasn't allowed yet). */
  sound?(): void;
  stop?(): void;
}

export interface RunningScene {
  /** A tap (down) or a move, with whether a finger or button is pressed. */
  poke(x: number, y: number, down: boolean, pressed?: boolean): void;
  /** Call from a user gesture: starts or resumes the scene's sounds. */
  wake(): void;
  stop(): void;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// ---- Shared pieces -------------------------------------------------------------------------------

interface Ring {
  x: number;
  y: number;
  age: number;
  life: number;
  size: number;
  rings: number;
}

/** Expanding rings, used by Ripples and the pond. */
function ringLayer(color: string) {
  const rings: Ring[] = [];
  return {
    add(x: number, y: number, size = 1, rings_ = 3, life = 2.6) {
      if (rings.length > 160) rings.shift();
      rings.push({ x, y, age: 0, life, size, rings: rings_ });
    },
    draw(g: CanvasRenderingContext2D, dt: number) {
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.age += dt;
        if (r.age > r.life) {
          rings.splice(i, 1);
          continue;
        }
        const p = r.age / r.life;
        for (let k = 0; k < r.rings; k++) {
          const q = p - k * 0.12;
          if (q <= 0) continue;
          const radius = q * 120 * r.size;
          g.beginPath();
          g.ellipse(r.x, r.y, radius, radius * 0.62, 0, 0, TAU);
          g.strokeStyle = color.replace('A', String(((1 - q) ** 1.6 * 0.55).toFixed(3)));
          g.lineWidth = 2.2 * (1 - q) + 0.6;
          g.stroke();
        }
      }
    },
  };
}

/** Pointer movement turned into evenly spaced points (so fast drags don't skip). */
function trail(spacing: number, onPoint: (x: number, y: number, dx: number, dy: number) => void) {
  let last: { x: number; y: number } | null = null;
  return (x: number, y: number, down: boolean) => {
    if (down || !last) {
      last = { x, y };
      onPoint(x, y, 0, 0);
      return;
    }
    const dx = x - last.x;
    const dy = y - last.y;
    const d = Math.hypot(dx, dy);
    if (d < spacing) return;
    const steps = Math.floor(d / spacing);
    for (let i = 1; i <= steps; i++) {
      onPoint(last.x + (dx * i) / steps, last.y + (dy * i) / steps, dx / d, dy / d);
    }
    last = { x, y };
  };
}

// ---- Ripples (pattern) ---------------------------------------------------------------------------

function ripples(): Painter {
  const layer = ringLayer('rgba(255,255,255,A)');
  let next = 0;
  const move = trail(55, (x, y) => layer.add(x, y, 0.6, 2, 2));
  return {
    resize() {},
    draw(g, w, h, t, dt) {
      const shift = Math.sin(t / 9) * 0.5 + 0.5;
      const bg = g.createLinearGradient(0, 0, w * 0.3, h);
      bg.addColorStop(0, `hsl(${188 + shift * 14}, 38%, ${80 - shift * 4}%)`);
      bg.addColorStop(0.55, `hsl(${200 + shift * 10}, 34%, 72%)`);
      bg.addColorStop(1, `hsl(${255 - shift * 15}, 28%, 76%)`);
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      // Slow, soft light patches drifting over the water.
      for (let i = 0; i < 5; i++) {
        const x = w * (0.5 + 0.45 * Math.sin(t / (11 + i * 3) + i * 2));
        const y = h * (0.5 + 0.45 * Math.cos(t / (13 + i * 2) + i));
        const r = Math.max(w, h) * 0.35;
        const glow = g.createRadialGradient(x, y, 0, x, y, r);
        glow.addColorStop(0, 'rgba(255,255,255,0.18)');
        glow.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = glow;
        g.fillRect(0, 0, w, h);
      }
      next -= dt;
      if (next <= 0) {
        next = rand(1.6, 3.2);
        layer.add(rand(0, w), rand(0, h), rand(0.6, 1.2), 3, 3.4);
      }
      layer.draw(g, dt);
    },
    poke(x, y, down) {
      if (down) layer.add(x, y, 1.5, 4, 3.2);
      move(x, y, down);
    },
  };
}

// ---- Zen sand (pattern) --------------------------------------------------------------------------

function sand(): Painter {
  const paper = document.createElement('canvas');
  const p = paper.getContext('2d')!;
  let stones: { x: number; y: number; r: number; tone: number }[] = [];
  const TINES = 5;
  const GAP = 10;

  function groove(x0: number, y0: number, x1: number, y1: number) {
    p.lineCap = 'round';
    p.strokeStyle = 'rgba(132, 108, 74, 0.32)';
    p.lineWidth = 3.2;
    p.beginPath();
    p.moveTo(x0, y0);
    p.lineTo(x1, y1);
    p.stroke();
    p.strokeStyle = 'rgba(255, 252, 240, 0.55)';
    p.lineWidth = 2;
    p.beginPath();
    p.moveTo(x0 + 1.5, y0 + 2);
    p.lineTo(x1 + 1.5, y1 + 2);
    p.stroke();
  }

  function base(w: number, h: number) {
    paper.width = w;
    paper.height = h;
    p.fillStyle = '#e8dcc4';
    p.fillRect(0, 0, w, h);
    for (let i = 0; i < (w * h) / 40; i++) {
      p.fillStyle = Math.random() < 0.5 ? 'rgba(120,100,70,0.07)' : 'rgba(255,255,255,0.12)';
      p.fillRect(rand(0, w), rand(0, h), 1.4, 1.4);
    }
    stones = [
      { x: w * 0.18, y: h * 0.78, r: Math.min(w, h) * 0.07, tone: 0 },
      { x: w * 0.84, y: h * 0.3, r: Math.min(w, h) * 0.05, tone: 1 },
      { x: w * 0.76, y: h * 0.86, r: Math.min(w, h) * 0.035, tone: 2 },
    ];
    // Gentle raked waves across the garden, and rings around each stone.
    for (let y = -20; y < h + 20; y += GAP) {
      let px = 0;
      let py = y;
      for (let x = 8; x <= w; x += 8) {
        const ny = y + Math.sin(x / 90 + y / 140) * 6;
        if (!stones.some((s) => Math.hypot(x - s.x, ny - s.y) < s.r + 52)) groove(px, py, x, ny);
        px = x;
        py = ny;
      }
    }
    for (const s of stones) {
      p.fillStyle = '#e8dcc4';
      p.beginPath();
      p.arc(s.x, s.y, s.r + 50, 0, TAU);
      p.fill();
      for (let k = 1; k <= 4; k++) {
        const r = s.r + k * GAP + 2;
        let a0 = 0;
        for (let a = 0.08; a <= TAU + 0.01; a += 0.08) {
          groove(s.x + Math.cos(a0) * r, s.y + Math.sin(a0) * r, s.x + Math.cos(a) * r, s.y + Math.sin(a) * r);
          a0 = a;
        }
      }
    }
  }

  let lastTines: { x: number; y: number }[] | null = null;
  let dir = { x: 1, y: 0 };
  const rake = trail(6, (x, y, dx, dy) => {
    if (dx || dy) dir = { x: dir.x * 0.6 + dx * 0.4, y: dir.y * 0.6 + dy * 0.4 };
    const len = Math.hypot(dir.x, dir.y) || 1;
    const nx = -dir.y / len;
    const ny = dir.x / len;
    const tines = Array.from({ length: TINES }, (_, i) => {
      const o = (i - (TINES - 1) / 2) * GAP;
      return { x: x + nx * o, y: y + ny * o };
    });
    // Smooth the old pattern under the rake, then draw fresh grooves.
    p.fillStyle = '#e8dcc4';
    p.beginPath();
    p.arc(x, y, (TINES * GAP) / 2 + 2, 0, TAU);
    p.fill();
    if (lastTines) tines.forEach((tn, i) => groove(lastTines![i].x, lastTines![i].y, tn.x, tn.y));
    lastTines = tines;
  });

  return {
    resize(w, h) {
      base(w, h);
    },
    draw(g, w, h) {
      g.drawImage(paper, 0, 0, w, h);
      for (const s of stones) {
        const shade = g.createRadialGradient(s.x - s.r * 0.35, s.y - s.r * 0.4, s.r * 0.1, s.x, s.y, s.r);
        const tones = [
          ['#9a9a92', '#5f625c'],
          ['#a49a8c', '#6a6156'],
          ['#8e958f', '#555c57'],
        ][s.tone];
        shade.addColorStop(0, tones[0]);
        shade.addColorStop(1, tones[1]);
        g.fillStyle = 'rgba(80, 64, 40, 0.22)';
        g.beginPath();
        g.ellipse(s.x + 4, s.y + 6, s.r, s.r * 0.86, 0, 0, TAU);
        g.fill();
        g.fillStyle = shade;
        g.beginPath();
        g.ellipse(s.x, s.y, s.r, s.r * 0.86, 0.2, 0, TAU);
        g.fill();
      }
    },
    poke(x, y, down, pressed) {
      if (down) lastTines = null;
      if (!down && !pressed) {
        lastTines = null;
        return;
      }
      rake(x, y, down);
    },
  };
}

// ---- Drifting lights (pattern) -------------------------------------------------------------------

interface Mote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  hue: number;
  a: number;
  phase: number;
}

function lights(): Painter {
  let motes: Mote[] = [];
  let pointer: { x: number; y: number; until: number } | null = null;
  let now = 0;
  const mote = (w: number, h: number, y = rand(0, h)): Mote => ({
    x: rand(0, w),
    y,
    r: rand(6, 34),
    vx: rand(-6, 6),
    vy: rand(-22, -6),
    hue: pickHue(),
    a: rand(0.18, 0.5),
    phase: rand(0, TAU),
  });
  const pickHue = () => [35, 45, 320, 280, 190][Math.floor(Math.random() * 5)];
  return {
    resize(w, h) {
      motes = Array.from({ length: Math.round((w * h) / 16000) + 20 }, () => mote(w, h));
    },
    draw(g, w, h, t, dt) {
      now = t;
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#2e3a5c');
      bg.addColorStop(0.6, '#5d5678');
      bg.addColorStop(1, '#b98f9e');
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      for (const m of motes) {
        if (pointer && pointer.until > t) {
          const dx = m.x - pointer.x;
          const dy = m.y - pointer.y;
          const d = Math.hypot(dx, dy);
          if (d < 140 && d > 0.1) {
            m.vx += (dx / d) * (140 - d) * 0.9 * dt * 10;
            m.vy += (dy / d) * (140 - d) * 0.9 * dt * 10;
          }
        }
        m.vx *= 1 - dt * 0.8;
        m.vy = m.vy * (1 - dt * 0.8) + -14 * dt * 0.8;
        m.x += (m.vx + Math.sin(t / 3 + m.phase) * 6) * dt;
        m.y += m.vy * dt;
        if (m.y < -50) Object.assign(m, mote(w, h, h + 40));
        if (m.x < -50) m.x = w + 40;
        if (m.x > w + 50) m.x = -40;
        const twinkle = 0.75 + 0.25 * Math.sin(t * 1.3 + m.phase);
        const glow = g.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r);
        glow.addColorStop(0, `hsla(${m.hue}, 90%, 80%, ${m.a * twinkle})`);
        glow.addColorStop(0.5, `hsla(${m.hue}, 80%, 70%, ${m.a * 0.4 * twinkle})`);
        glow.addColorStop(1, `hsla(${m.hue}, 80%, 70%, 0)`);
        g.fillStyle = glow;
        g.beginPath();
        g.arc(m.x, m.y, m.r, 0, TAU);
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    },
    poke(x, y, down) {
      pointer = { x, y, until: now + 0.25 };
      if (down) {
        for (let i = 0; i < 8; i++) {
          const a = rand(0, TAU);
          const s = rand(30, 90);
          motes.push({ x, y, r: rand(5, 16), vx: Math.cos(a) * s, vy: Math.sin(a) * s, hue: pickHue(), a: 0.6, phase: rand(0, TAU) });
        }
        if (motes.length > 220) motes.splice(0, motes.length - 220);
      }
    },
  };
}

// ---- Rainy pond (zen) ----------------------------------------------------------------------------

function pond(): Painter {
  const layer = ringLayer('rgba(220,240,240,A)');
  let pads: { x: number; y: number; r: number; rot: number; phase: number }[] = [];
  let rain: ReturnType<typeof noiseBed> = null;
  let dripTimer = 0;
  const move = trail(70, (x, y) => layer.add(x, y, 0.5, 2, 1.8));
  return {
    resize(w, h) {
      const m = Math.min(w, h);
      pads = [
        { x: w * 0.15, y: h * 0.7, r: m * 0.09, rot: 0.4, phase: 0 },
        { x: w * 0.27, y: h * 0.83, r: m * 0.06, rot: 2.1, phase: 1 },
        { x: w * 0.86, y: h * 0.22, r: m * 0.08, rot: 4, phase: 2 },
        { x: w * 0.78, y: h * 0.75, r: m * 0.05, rot: 1, phase: 3 },
        { x: w * 0.1, y: h * 0.18, r: m * 0.045, rot: 5.2, phase: 4 },
      ];
    },
    draw(g, w, h, t, dt) {
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#29484d');
      bg.addColorStop(0.5, '#2f5b58');
      bg.addColorStop(1, '#1f3d3f');
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      // Reflections of a grey sky.
      for (let i = 0; i < 3; i++) {
        const x = w * (0.3 + 0.4 * Math.sin(t / 17 + i * 2));
        const y = h * (0.3 + 0.3 * i);
        const glow = g.createRadialGradient(x, y, 0, x, y, Math.max(w, h) * 0.4);
        glow.addColorStop(0, 'rgba(190, 215, 210, 0.12)');
        glow.addColorStop(1, 'rgba(190, 215, 210, 0)');
        g.fillStyle = glow;
        g.fillRect(0, 0, w, h);
      }
      // Rain hitting the surface.
      const drops = Math.round(dt * 14 * Math.max(1, (w * h) / 500000));
      for (let i = 0; i < drops + (Math.random() < (dt * 14) % 1 ? 1 : 0); i++) {
        layer.add(rand(0, w), rand(0, h), rand(0.12, 0.3), 2, rand(1, 1.6));
      }
      layer.draw(g, dt);
      // Lily pads, bobbing a little.
      for (const pad of pads) {
        const bob = Math.sin(t / 2.5 + pad.phase) * 1.5;
        g.save();
        g.translate(pad.x, pad.y + bob);
        g.rotate(pad.rot + Math.sin(t / 6 + pad.phase) * 0.05);
        g.fillStyle = 'rgba(0, 0, 0, 0.18)';
        g.beginPath();
        g.ellipse(4, 6, pad.r, pad.r * 0.8, 0, 0.25, TAU - 0.05);
        g.lineTo(4, 6);
        g.fill();
        g.fillStyle = '#5f8f4e';
        g.beginPath();
        g.ellipse(0, 0, pad.r, pad.r * 0.8, 0, 0.3, TAU);
        g.lineTo(0, 0);
        g.fill();
        g.strokeStyle = 'rgba(170, 210, 140, 0.5)';
        g.lineWidth = 1.2;
        for (let a = 0.8; a < TAU; a += 0.7) {
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(Math.cos(a) * pad.r * 0.85, Math.sin(a) * pad.r * 0.68);
          g.stroke();
        }
        g.restore();
      }
      // Fine rain streaks.
      g.strokeStyle = 'rgba(220, 235, 235, 0.12)';
      g.lineWidth = 1;
      g.beginPath();
      for (let i = 0; i < 40; i++) {
        const x = ((i * 97.3 + t * 160) % (w + 60)) - 30;
        const y = ((i * 211.7 + t * 900) % (h + 80)) - 40;
        g.moveTo(x, y);
        g.lineTo(x - 4, y + 22);
      }
      g.stroke();
      if (rain) {
        dripTimer -= dt;
        if (dripTimer <= 0) {
          dripTimer = rand(0.05, 0.35);
          drip();
        }
      }
    },
    poke(x, y, down) {
      if (down) {
        layer.add(x, y, 1.6, 4, 3);
        plop(rand(0.9, 1.3));
      }
      move(x, y, down);
    },
    sound() {
      rain ??= noiseBed('pink', 'lowpass', 5200, 0.16);
    },
    stop() {
      rain?.stop();
    },
  };
}

// ---- Ocean shore (zen) ---------------------------------------------------------------------------

function shore(): Painter {
  let sea: ReturnType<typeof noiseBed> = null;
  const PERIOD = 9;
  let foam: { x: number; y: number; r: number; age: number; life: number }[] = [];
  let shells: { x: number; y: number; r: number; rot: number; hue: number }[] = [];
  let width = 0;
  let height = 0;
  const waterline = (x: number, t: number, h: number) => {
    const phase = (t % PERIOD) / PERIOD;
    // Washes up quickly, drains back slowly.
    const reach = phase < 0.35 ? Math.sin((phase / 0.35) * (Math.PI / 2)) : Math.cos(((phase - 0.35) / 0.65) * (Math.PI / 2));
    return h * (0.38 + reach * 0.2) + Math.sin(x / 70 + t * 0.6) * 9 + Math.sin(x / 31 - t) * 4;
  };
  return {
    resize(w, h) {
      width = w;
      height = h;
      shells = Array.from({ length: 6 }, () => ({ x: rand(0, w), y: rand(h * 0.65, h * 0.97), r: rand(5, 10), rot: rand(0, TAU), hue: rand(10, 40) }));
    },
    draw(g, w, h, t, dt) {
      // Dry and wet sand.
      const sandBg = g.createLinearGradient(0, h * 0.3, 0, h);
      sandBg.addColorStop(0, '#d9c3a0');
      sandBg.addColorStop(1, '#ecdcbf');
      g.fillStyle = sandBg;
      g.fillRect(0, 0, w, h);
      for (const s of shells) {
        g.save();
        g.translate(s.x, s.y);
        g.rotate(s.rot);
        g.fillStyle = `hsl(${s.hue}, 55%, 86%)`;
        g.beginPath();
        g.ellipse(0, 0, s.r, s.r * 0.8, 0, 0, TAU);
        g.fill();
        g.strokeStyle = `hsla(${s.hue}, 40%, 60%, 0.6)`;
        for (let k = -2; k <= 2; k++) {
          g.beginPath();
          g.moveTo(0, s.r * 0.7);
          g.lineTo(k * s.r * 0.35, -s.r * 0.7);
          g.stroke();
        }
        g.restore();
      }
      const phase = (t % PERIOD) / PERIOD;
      // The darker wet band the last wave left.
      g.fillStyle = 'rgba(150, 120, 85, 0.22)';
      g.beginPath();
      g.moveTo(0, 0);
      for (let x = 0; x <= w + 10; x += 10) g.lineTo(x, h * 0.6 + Math.sin(x / 70) * 9);
      g.lineTo(w, 0);
      g.fill();
      // The sea.
      const seaBg = g.createLinearGradient(0, 0, 0, h * 0.6);
      seaBg.addColorStop(0, '#2f6f86');
      seaBg.addColorStop(0.7, '#4f9eab');
      seaBg.addColorStop(1, 'rgba(120, 196, 196, 0.85)');
      g.fillStyle = seaBg;
      g.beginPath();
      g.moveTo(0, 0);
      for (let x = 0; x <= w + 10; x += 10) g.lineTo(x, waterline(x, t, h));
      g.lineTo(w, 0);
      g.fill();
      // Swell lines out at sea.
      g.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      g.lineWidth = 2;
      for (let k = 0; k < 5; k++) {
        const y = ((k / 5 + t / (PERIOD * 1.2)) % 1) * h * 0.35;
        g.beginPath();
        for (let x = 0; x <= w; x += 12) g.lineTo(x, y + Math.sin(x / 60 + k + t) * 4);
        g.stroke();
      }
      // Foam on the edge.
      g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      g.lineWidth = 4;
      g.beginPath();
      for (let x = 0; x <= w + 10; x += 10) g.lineTo(x, waterline(x, t, h));
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.6)';
      for (let x = 0; x < w; x += 14) {
        const y = waterline(x, t, h) - 4 - Math.abs(Math.sin(x * 7.3)) * 10;
        g.beginPath();
        g.arc(x + Math.sin(x) * 5, y, 1.5 + Math.abs(Math.sin(x * 3.1)) * 2.5, 0, TAU);
        g.fill();
      }
      for (let i = foam.length - 1; i >= 0; i--) {
        const f = foam[i];
        f.age += dt;
        if (f.age > f.life) {
          foam.splice(i, 1);
          continue;
        }
        const q = f.age / f.life;
        g.fillStyle = `rgba(255,255,255,${(1 - q) * 0.8})`;
        g.beginPath();
        g.arc(f.x, f.y - q * 12, f.r * (1 + q), 0, TAU);
        g.fill();
      }
      if (sea) {
        const reach = phase < 0.35 ? phase / 0.35 : 1 - (phase - 0.35) / 0.65;
        sea.gain.gain.setTargetAtTime(0.05 + reach * 0.22, sea.ctx.currentTime, 0.4);
        sea.filter.frequency.setTargetAtTime(400 + reach * 1300, sea.ctx.currentTime, 0.4);
      }
    },
    poke(x, y, down) {
      if (down) {
        for (let i = 0; i < 14; i++) foam.push({ x: x + rand(-30, 30), y: y + rand(-14, 14), r: rand(2, 6), age: 0, life: rand(0.8, 1.6) });
        splash();
      } else if (Math.random() < 0.4) {
        foam.push({ x, y, r: rand(1.5, 4), age: 0, life: 1 });
      }
      if (foam.length > 300) foam = foam.slice(-300);
      void width;
      void height;
    },
    sound() {
      sea ??= noiseBed('brown', 'lowpass', 700, 0.12);
    },
    stop() {
      sea?.stop();
    },
  };
}

// ---- Wind chimes (zen) ---------------------------------------------------------------------------

function chimes(): Painter {
  let wind: ReturnType<typeof noiseBed> = null;
  let petals: { x: number; y: number; vx: number; vy: number; rot: number; spin: number; r: number }[] = [];
  let glows: { x: number; y: number; age: number; hue: number }[] = [];
  let next = 3;
  let lastChime = 0;
  let now = 0;
  let w0 = 1;
  let blades: { x: number; h: number; lean: number; phase: number }[] = [];
  const ring = (x: number, y: number, level = 0.09) => {
    const note = CHIME_NOTES[Math.max(0, Math.min(CHIME_NOTES.length - 1, Math.floor((x / w0) * CHIME_NOTES.length)))];
    chime(note, level);
    glows.push({ x, y, age: 0, hue: 30 + (x / w0) * 280 });
  };
  const brush = trail(46, (x, y) => {
    if (now - lastChime > 0.09) {
      lastChime = now;
      ring(x, y, 0.06);
    }
  });
  return {
    resize(w, h) {
      w0 = w;
      petals = Array.from({ length: 26 }, () => ({ x: rand(0, w), y: rand(0, h), vx: rand(8, 22), vy: rand(6, 16), rot: rand(0, TAU), spin: rand(-1.5, 1.5), r: rand(4, 8) }));
      blades = Array.from({ length: Math.round(w / 7) }, (_, i) => ({ x: i * 7 + rand(-3, 3), h: rand(30, 90), lean: rand(-0.2, 0.2), phase: rand(0, TAU) }));
    },
    draw(g, w, h, t, dt) {
      now = t;
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#f3c9a8');
      sky.addColorStop(0.45, '#e9b2b4');
      sky.addColorStop(1, '#a99bc4');
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h);
      const sun = g.createRadialGradient(w * 0.72, h * 0.3, 0, w * 0.72, h * 0.3, Math.min(w, h) * 0.3);
      sun.addColorStop(0, 'rgba(255, 245, 220, 0.9)');
      sun.addColorStop(0.3, 'rgba(255, 230, 200, 0.5)');
      sun.addColorStop(1, 'rgba(255, 230, 200, 0)');
      g.fillStyle = sun;
      g.fillRect(0, 0, w, h);
      // Layered hills.
      const hills = ['rgba(150, 130, 170, 0.55)', 'rgba(120, 110, 150, 0.6)', 'rgba(92, 96, 128, 0.7)'];
      hills.forEach((c, k) => {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(0, h);
        for (let x = 0; x <= w + 10; x += 10) {
          g.lineTo(x, h * (0.68 + k * 0.08) + Math.sin(x / (180 - k * 40) + k * 2) * (26 - k * 6) + Math.sin(x / 47 + k) * 6);
        }
        g.lineTo(w, h);
        g.fill();
      });
      // Grass along the bottom, swaying in the breeze.
      g.strokeStyle = 'rgba(60, 70, 90, 0.75)';
      g.lineWidth = 2;
      g.beginPath();
      for (const b of blades) {
        const sway = Math.sin(t * 1.2 + b.phase + b.x / 120) * 0.18 + b.lean;
        g.moveTo(b.x, h);
        g.quadraticCurveTo(b.x + sway * b.h * 0.5, h - b.h * 0.6, b.x + sway * b.h, h - b.h);
      }
      g.stroke();
      // Petals drifting across.
      for (const p of petals) {
        p.x += (p.vx + Math.sin(t / 2 + p.r) * 10) * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
        if (p.x > w + 20) p.x = -20;
        if (p.y > h + 20) {
          p.y = -20;
          p.x = rand(-20, w);
        }
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.fillStyle = 'rgba(255, 220, 230, 0.85)';
        g.beginPath();
        g.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, TAU);
        g.fill();
        g.restore();
      }
      for (let i = glows.length - 1; i >= 0; i--) {
        const gl = glows[i];
        gl.age += dt;
        if (gl.age > 2.2) {
          glows.splice(i, 1);
          continue;
        }
        const q = gl.age / 2.2;
        g.strokeStyle = `hsla(${gl.hue}, 70%, 92%, ${(1 - q) * 0.8})`;
        g.lineWidth = 2;
        g.beginPath();
        g.arc(gl.x, gl.y, 10 + q * 70, 0, TAU);
        g.stroke();
        const dot = g.createRadialGradient(gl.x, gl.y, 0, gl.x, gl.y, 24);
        dot.addColorStop(0, `hsla(${gl.hue}, 80%, 95%, ${(1 - q) * 0.9})`);
        dot.addColorStop(1, `hsla(${gl.hue}, 80%, 95%, 0)`);
        g.fillStyle = dot;
        g.fillRect(gl.x - 24, gl.y - 24, 48, 48);
      }
      next -= dt;
      if (next <= 0 && wind) {
        next = rand(3, 8);
        const n = Math.random() < 0.4 ? 2 : 1;
        for (let i = 0; i < n; i++) setTimeout(() => chime(CHIME_NOTES[Math.floor(rand(0, CHIME_NOTES.length))], 0.04), i * rand(150, 400));
      }
      if (wind) {
        wind.filter.frequency.setTargetAtTime(350 + (Math.sin(t / 5) * 0.5 + 0.5) * 500, wind.ctx.currentTime, 1);
      }
    },
    poke(x, y, down, pressed) {
      if (down) {
        lastChime = now;
        ring(x, y);
        for (const p of petals) {
          const d = Math.hypot(p.x - x, p.y - y);
          if (d < 120) {
            p.vx += ((p.x - x) / (d || 1)) * 40;
            p.vy += ((p.y - y) / (d || 1)) * 20;
          }
        }
      }
      if (down || pressed) brush(x, y, down);
    },
    sound() {
      wind ??= noiseBed('brown', 'lowpass', 500, 0.08);
    },
    stop() {
      wind?.stop();
    },
  };
}

const PAINTERS: Record<Exclude<SceneId, 'photo'>, () => Painter> = { ripples, sand, lights, pond, shore, chimes };

/** Runs a scene on the canvas until stop(). */
export function startScene(id: Exclude<SceneId, 'photo'>, canvas: HTMLCanvasElement, withSound: () => boolean): RunningScene {
  const painter = PAINTERS[id]();
  const g = canvas.getContext('2d')!;
  let raf = 0;
  let last = performance.now();
  let w = 0;
  let h = 0;

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 1.75);
    w = innerWidth;
    h = innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    painter.resize(w, h);
  }

  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    painter.draw(g, w, h, now / 1000, dt);
    raf = requestAnimationFrame(frame);
  }

  resize();
  addEventListener('resize', resize);
  raf = requestAnimationFrame(frame);
  if (withSound()) painter.sound?.();

  return {
    poke: (x, y, down, pressed = down) => painter.poke(x, y, down, pressed),
    wake() {
      if (!withSound()) return;
      audio();
      painter.sound?.();
    },
    stop() {
      cancelAnimationFrame(raf);
      removeEventListener('resize', resize);
      painter.stop?.();
    },
  };
}
