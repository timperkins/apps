// The locations Lenny escapes through. Each covers three levels (the last one
// covers 46-49) and paints its own tiles: levels 1-18 are underground, 19-39
// are rooms of the mansion, 40-49 are outdoors, and level 50 is the front
// courtyard where the mansion goes up in flames.
import { Rng } from './rng';

export const TILE = 32;

export type Zone = 'underground' | 'mansion' | 'outdoors' | 'finale';
/** Music for a location. The files are listed in audio.ts. */
export type Track = 'main' | 'loop' | 'grand' | 'high' | 'kitchen' | 'late' | 'library';

export interface Theme {
  id: string;
  name: string;
  blurb: string;
  zone: Zone;
  track: Track;
  darkness: number; // 0..1 alpha of the darkness overlay
  lightColor: string; // colour of wall lights
  lightKind: 'torch' | 'candle' | 'lamp' | 'moon' | 'none';
  playerLight: number; // radius in tiles of the light around Lenny
  bg: string;
  braid: number; // 0..1, share of dead ends opened into loops
  rooms: number; // open rooms carved into the maze
  floor: (ctx: CanvasRenderingContext2D, rng: Rng, variant: number) => void;
  wallTop: (ctx: CanvasRenderingContext2D, rng: Rng) => void;
  wallFace: (ctx: CanvasRenderingContext2D, rng: Rng, variant: number) => void;
  decor: (ctx: CanvasRenderingContext2D, rng: Rng) => void; // floor scatter, drawn on some floor tiles
  exitLabel: string;
}

const T = TILE;
const FACE_TOP = 9; // the top band of a wall tile shows the top of the wall

// ---------------------------------------------------------------- paint helpers

function noise(ctx: CanvasRenderingContext2D, rng: Rng, colors: string[], n: number, size = 1, x0 = 0, y0 = 0, w = T, h = T) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = rng.pick(colors);
    ctx.fillRect(x0 + Math.floor(rng.next() * (w - size + 1)), y0 + Math.floor(rng.next() * (h - size + 1)), size, size);
  }
}

function fill(ctx: CanvasRenderingContext2D, c: string, x = 0, y = 0, w = T, h = T) {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w, h);
}

/** Brick/block courses for a wall face occupying y0..T. */
function bricks(ctx: CanvasRenderingContext2D, rng: Rng, y0: number, bw: number, bh: number, base: string[], mortar: string, offset: number) {
  fill(ctx, mortar, 0, y0, T, T - y0);
  let row = 0;
  for (let y = y0; y < T; y += bh, row++) {
    const off = row % 2 ? Math.floor(bw / 2) + offset : offset;
    for (let x = -bw; x < T + bw; x += bw) {
      const h = Math.min(bh - 1, T - y - 1);
      ctx.fillStyle = rng.pick(base);
      ctx.fillRect(x + off + 1, y + 1, bw - 1, h);
      // bevel: lit top edge, shadowed bottom edge, the odd chip and speckle
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      ctx.fillRect(x + off + 1, y + 1, bw - 1, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(x + off + 1, y + h, bw - 1, 1);
      ctx.fillRect(x + off + bw - 1, y + 1, 1, h);
      if (rng.chance(0.18)) {
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(x + off + 2 + rng.int(0, bw - 5), y + 2 + rng.int(0, Math.max(0, h - 3)), 2, 1);
      }
      if (rng.chance(0.25)) {
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(x + off + 2 + rng.int(0, bw - 4), y + 2 + rng.int(0, Math.max(0, h - 3)), 1, 1);
      }
    }
  }
}

/** Wooden floorboards running across the tile. */
function planks(ctx: CanvasRenderingContext2D, rng: Rng, colors: string[], gap: string, bh: number, v: number) {
  for (let y = 0, row = 0; y < T; y += bh, row++) {
    ctx.fillStyle = colors[(row + v) % colors.length];
    ctx.fillRect(0, y, T, bh);
    ctx.fillStyle = gap;
    ctx.fillRect(0, y + bh - 1, T, 1);
    const seam = ((row * 13 + v * 7) % 24) + 4;
    ctx.fillRect(seam, y, 1, bh - 1);
    // grain
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < 3; i++) ctx.fillRect(rng.int(0, T - 8), y + rng.int(1, bh - 2), rng.int(4, 9), 1);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, y, T, 1);
    if (rng.chance(0.2)) {
      ctx.fillStyle = gap;
      ctx.fillRect(seam + 3, y + Math.floor(bh / 2), 1, 1); // nail
    }
  }
}

/** Herringbone parquet. */
function parquet(ctx: CanvasRenderingContext2D, rng: Rng, a: string, b: string, gap: string) {
  fill(ctx, gap);
  for (let y = -8; y < T; y += 8)
    for (let x = -8; x < T; x += 16) {
      const o = ((y / 8) & 1) * 8;
      ctx.fillStyle = a;
      ctx.fillRect(x + o, y, 7, 3);
      ctx.fillRect(x + o, y + 4, 3, 7);
      ctx.fillStyle = b;
      ctx.fillRect(x + o + 4, y + 4, 7, 3);
      ctx.fillRect(x + o + 8, y, 3, 3);
    }
  noise(ctx, rng, ['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.1)'], 30, 1);
}

/** Irregular stone flags. */
function flagstones(ctx: CanvasRenderingContext2D, rng: Rng, colors: string[], gap: string, v: number) {
  fill(ctx, gap);
  const layouts = [
    [[0, 0, 15, 12], [16, 0, 16, 18], [0, 13, 15, 19], [16, 19, 16, 13]],
    [[0, 0, 20, 14], [21, 0, 11, 14], [0, 15, 11, 17], [12, 15, 20, 17]],
    [[0, 0, 32, 10], [0, 11, 14, 21], [15, 11, 17, 10], [15, 22, 17, 10]],
  ];
  for (const [x, y, w, h] of layouts[v % 3]) {
    ctx.fillStyle = rng.pick(colors);
    ctx.fillRect(x + 1, y + 1, w - 1, h - 1);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(x + 1, y + 1, w - 1, 1);
    ctx.fillRect(x + 1, y + 1, 1, h - 1);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(x + 1, y + h - 1, w - 1, 1);
    noise(ctx, rng, ['rgba(0,0,0,0.15)', 'rgba(255,255,255,0.06)'], 10, 1, x + 2, y + 2, Math.max(1, w - 3), Math.max(1, h - 3));
  }
}

/** Wainscot: a panelled lower wall with a rail, under a patterned upper wall. */
function wainscot(ctx: CanvasRenderingContext2D, wood: string, dark: string, light: string, rail: string, y0: number) {
  fill(ctx, wood, 0, y0, T, T - y0);
  fill(ctx, rail, 0, y0, T, 2);
  fill(ctx, 'rgba(255,255,255,0.18)', 0, y0, T, 1);
  for (const x of [2, 17]) {
    fill(ctx, dark, x, y0 + 4, 13, T - y0 - 7);
    fill(ctx, light, x, y0 + 4, 13, 1);
    fill(ctx, light, x, y0 + 4, 1, T - y0 - 7);
    fill(ctx, 'rgba(0,0,0,0.3)', x + 12, y0 + 4, 1, T - y0 - 7);
  }
  fill(ctx, 'rgba(0,0,0,0.35)', 0, T - 2, T, 2);
}

/** Damask-ish wallpaper motif tiled over an area. */
function damask(ctx: CanvasRenderingContext2D, base: string, motif: string, y0: number, y1: number, step = 8) {
  fill(ctx, base, 0, y0, T, y1 - y0);
  ctx.fillStyle = motif;
  for (let y = y0 + 1; y < y1 - 2; y += step)
    for (let x = ((y - y0) / step) % 2 ? step / 2 : 0; x < T; x += step) {
      ctx.fillRect(x + 1, y, 1, 3);
      ctx.fillRect(x, y + 1, 3, 1);
      ctx.fillRect(x + 1, y + 1, 1, 1);
    }
}

/** A gilt picture frame with an inner canvas, returns inner rect. */
function frame(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, gilt = '#b08a2a') {
  fill(ctx, '#1a1008', x - 1, y - 1, w + 2, h + 2);
  fill(ctx, gilt, x, y, w, h);
  fill(ctx, '#e8c860', x, y, w, 1);
  fill(ctx, '#e8c860', x, y, 1, h);
  fill(ctx, '#6a4a10', x, y + h - 1, w, 1);
  fill(ctx, '#6a4a10', x + w - 1, y, 1, h);
  return { x: x + 2, y: y + 2, w: w - 4, h: h - 4 };
}

/** A tiny painting of Jeff: bald, pale, unibrow, wide grin, big ears. */
function jeffPortrait(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, robe = false) {
  fill(ctx, '#20202a', x, y, w, h);
  const cx = x + Math.floor(w / 2);
  fill(ctx, robe ? '#6a1028' : '#111', cx - 6, y + h - 4, 12, 4);
  if (robe) fill(ctx, '#d8b040', cx - 1, y + h - 4, 2, 4);
  fill(ctx, '#f7dcd0', cx - 4, y + 2, 8, 9);
  fill(ctx, '#f7dcd0', cx - 3, y + 1, 6, 1);
  fill(ctx, '#ff9a80', cx - 5, y + 5, 1, 3);
  fill(ctx, '#ff9a80', cx + 4, y + 5, 1, 3);
  fill(ctx, '#3a2420', cx - 3, y + 4, 6, 1);
  fill(ctx, '#111', cx - 2, y + 5, 1, 1);
  fill(ctx, '#111', cx + 1, y + 5, 1, 1);
  fill(ctx, '#c8584a', cx - 3, y + 8, 6, 1);
  fill(ctx, '#fff', cx - 2, y + 8, 4, 1);
}

function cobblestones(ctx: CanvasRenderingContext2D, rng: Rng, colors: string[], gap: string) {
  fill(ctx, gap);
  for (let y = 0, row = 0; y < T; y += 6, row++)
    for (let x = row % 2 ? -3 : 0; x < T; x += 7) {
      ctx.fillStyle = rng.pick(colors);
      ctx.fillRect(x + 1, y + 1, 5, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(x + 1, y + 1, 4, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(x + 1, y + 4, 5, 1);
    }
}

function leaves(ctx: CanvasRenderingContext2D, rng: Rng, x0: number, y0: number, w: number, h: number, dark: string, mid: string, light: string, n = 70) {
  for (let i = 0; i < n; i++) {
    const x = x0 + rng.int(0, w - 3);
    const y = y0 + rng.int(0, h - 3);
    const c = rng.next() < 0.45 ? dark : rng.next() < 0.75 ? mid : light;
    ctx.fillStyle = c;
    ctx.fillRect(x, y, 3, 2);
    ctx.fillRect(x + 1, y - 1, 1, 1);
  }
}

function moss(ctx: CanvasRenderingContext2D, rng: Rng, x: number, y: number, w: number) {
  noise(ctx, rng, ['#3e5a2e', '#4e6e34', '#2e4a24'], w * 2, 1, x, y, w, 4);
}

function drip(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, c: string) {
  fill(ctx, c, x, y, 1, len);
  fill(ctx, c, x - 1, y + len, 3, 2);
}

// ---------------------------------------------------------------- locations

const DUNGEON: Theme = {
  id: 'dungeon',
  name: 'The Dungeon Cells',
  blurb: 'Torch-lit cinderblock cells deep under the mansion.',
  zone: 'underground',
  track: 'main',
  darkness: 0.86,
  lightColor: '255,150,60',
  lightKind: 'torch',
  playerLight: 2.6,
  bg: '#0b0a0c',
  braid: 0.35,
  rooms: 1,
  floor(ctx, rng, v) {
    flagstones(ctx, rng, ['#2c2c31', '#28282d', '#313137', '#2a2a2e'], '#18181b', v);
    if (v === 2) {
      noise(ctx, rng, ['#3b3a35', '#4a4436'], 6, 2);
      fill(ctx, 'rgba(80,60,30,0.25)', 6, 20, 10, 4); // old stain
    }
  },
  wallTop(ctx, rng) {
    fill(ctx, '#3a3a40');
    noise(ctx, rng, ['#34343a', '#404047', '#2e2e33'], 40, 2);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#3a3a40', 0, 0, T, FACE_TOP);
    bricks(ctx, rng, FACE_TOP, 16, 8, ['#6b6b70', '#636368', '#707075', '#5e5e63'], '#3e3e44', v * 3);
    noise(ctx, rng, ['#55555a', '#7a7a80'], 25, 1, 0, FACE_TOP, T, T - FACE_TOP);
    if (v === 1) {
      moss(ctx, rng, 2, T - 5, 12);
      drip(ctx, 22, FACE_TOP + 2, 9, 'rgba(70,90,60,0.7)');
    } else if (v === 2) {
      // barred cell window
      fill(ctx, '#0c0c0e', 8, FACE_TOP + 3, 16, 12);
      fill(ctx, '#1c1c22', 8, FACE_TOP + 3, 16, 2);
      for (let x = 9; x < 24; x += 4) {
        fill(ctx, '#55555c', x, FACE_TOP + 3, 2, 12);
        fill(ctx, '#8a8a92', x, FACE_TOP + 3, 1, 12);
      }
      fill(ctx, '#45454c', 8, FACE_TOP + 8, 16, 1);
      fill(ctx, '#4a2e18', 8, FACE_TOP + 15, 16, 1);
    }
  },
  decor(ctx, rng) {
    const k = rng.int(0, 4);
    if (k === 0) {
      // straw
      noise(ctx, rng, ['#8a7a3a', '#a08f45', '#6e6030'], 18, 1, 6, 10, 18, 12);
      ctx.fillStyle = '#b09c50';
      for (let i = 0; i < 8; i++) ctx.fillRect(6 + rng.int(0, 16), 12 + rng.int(0, 8), rng.int(3, 6), 1);
    } else if (k === 1) {
      // bones
      ctx.fillStyle = '#d8d2c0';
      ctx.fillRect(10, 18, 10, 2);
      ctx.fillRect(9, 17, 2, 4);
      ctx.fillRect(19, 17, 2, 4);
      ctx.fillStyle = '#a8a290';
      ctx.fillRect(10, 19, 10, 1);
    } else if (k === 2) {
      // puddle
      ctx.fillStyle = '#1e2730';
      ctx.fillRect(8, 14, 14, 6);
      ctx.fillRect(10, 13, 9, 8);
      ctx.fillStyle = '#2f3d4a';
      ctx.fillRect(11, 15, 3, 1);
      ctx.fillRect(16, 17, 2, 1);
    } else if (k === 3) {
      // chains
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = '#56565c';
        ctx.fillRect(7 + i * 3, 20 + (i % 2), 2, 2);
        ctx.fillStyle = '#8a8a90';
        ctx.fillRect(7 + i * 3, 20 + (i % 2), 1, 1);
      }
    } else {
      // tally marks scratched into the floor
      ctx.fillStyle = 'rgba(200,200,190,0.35)';
      for (let i = 0; i < 4; i++) ctx.fillRect(9 + i * 3, 12, 1, 7);
      ctx.fillRect(8, 15, 12, 1);
    }
  },
  exitLabel: 'stairs up',
};

const SEWERS: Theme = {
  id: 'sewers',
  name: 'The Sewer Tunnels',
  blurb: 'Slime, echoes and rats the size of cats.',
  zone: 'underground',
  track: 'main',
  darkness: 0.85,
  lightColor: '200,230,130',
  lightKind: 'torch',
  playerLight: 2.6,
  bg: '#070a07',
  braid: 0.4,
  rooms: 1,
  floor(ctx, rng, v) {
    bricksFloor(ctx, rng, ['#34382e', '#2e3229', '#3a3f33'], '#1c1f19');
    if (v === 1) {
      // slime channel
      fill(ctx, '#2a4a1e', 0, 12, T, 8);
      fill(ctx, '#3e6a26', 0, 13, T, 2);
      noise(ctx, rng, ['#5a8a34', '#7aaa3a'], 8, 1, 0, 14, T, 5);
      fill(ctx, 'rgba(0,0,0,0.3)', 0, 19, T, 1);
    } else if (v === 2) noise(ctx, rng, ['#3a5a26', '#2e4a1e'], 14, 2);
  },
  wallTop(ctx, rng) {
    fill(ctx, '#2c3027');
    noise(ctx, rng, ['#262a22', '#33382d'], 40, 2);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#2c3027', 0, 0, T, FACE_TOP);
    bricks(ctx, rng, FACE_TOP, 8, 5, ['#4e5240', '#585c48', '#464a3a'], '#2a2c22', v);
    // tide line of grime
    fill(ctx, 'rgba(60,80,30,0.45)', 0, T - 9, T, 9);
    noise(ctx, rng, ['#4e6e2a', '#3a5a22'], 14, 1, 0, T - 10, T, 4);
    if (v === 1) {
      // outflow pipe dripping slime
      fill(ctx, '#1a1c16', 9, FACE_TOP + 4, 14, 10);
      fill(ctx, '#6a6e5a', 8, FACE_TOP + 3, 16, 2);
      fill(ctx, '#6a6e5a', 8, FACE_TOP + 3, 2, 12);
      fill(ctx, '#6a6e5a', 22, FACE_TOP + 3, 2, 12);
      fill(ctx, '#6a6e5a', 8, FACE_TOP + 13, 16, 2);
      fill(ctx, '#9aa088', 8, FACE_TOP + 3, 16, 1);
      fill(ctx, '#5a9a2a', 12, FACE_TOP + 11, 8, 3);
      drip(ctx, 15, FACE_TOP + 14, 6, '#6aaa30');
    } else if (v === 2) {
      // grate
      fill(ctx, '#121410', 6, FACE_TOP + 6, 20, 10);
      for (let x = 7; x < 26; x += 3) fill(ctx, '#55594a', x, FACE_TOP + 6, 1, 10);
      fill(ctx, '#55594a', 6, FACE_TOP + 6, 20, 1);
      fill(ctx, '#ffd84a', 12, FACE_TOP + 10, 1, 1); // eyes in the dark
      fill(ctx, '#ffd84a', 15, FACE_TOP + 10, 1, 1);
    }
  },
  decor(ctx, rng) {
    const k = rng.int(0, 2);
    if (k === 0) {
      // green puddle
      fill(ctx, '#2a4a1e', 8, 13, 15, 7);
      fill(ctx, '#2a4a1e', 10, 12, 10, 9);
      fill(ctx, '#5a8a34', 11, 14, 3, 1);
    } else if (k === 1) {
      // rat
      fill(ctx, '#4a3e3a', 11, 17, 8, 4);
      fill(ctx, '#4a3e3a', 18, 16, 3, 3);
      fill(ctx, '#ff8a8a', 21, 17, 1, 1);
      fill(ctx, '#111', 19, 16, 1, 1);
      fill(ctx, '#c08080', 6, 19, 5, 1);
    } else {
      noise(ctx, rng, ['#5a5e4a', '#3e4236'], 8, 2, 6, 6, 20, 20);
    }
  },
  exitLabel: 'ladder up',
};

function bricksFloor(ctx: CanvasRenderingContext2D, rng: Rng, colors: string[], gap: string) {
  fill(ctx, gap);
  for (let y = 0, row = 0; y < T; y += 8, row++)
    for (let x = row % 2 ? -8 : 0; x < T; x += 16) {
      ctx.fillStyle = rng.pick(colors);
      ctx.fillRect(x + 1, y + 1, 15, 7);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(x + 1, y + 1, 15, 1);
    }
  noise(ctx, rng, ['rgba(0,0,0,0.15)'], 20, 1);
}

const CELLAR: Theme = {
  id: 'cellar',
  name: 'The Wine Cellar',
  blurb: 'Dusty racks and barrels. Something drips in the dark.',
  zone: 'underground',
  track: 'loop',
  darkness: 0.82,
  lightColor: '255,160,70',
  lightKind: 'torch',
  playerLight: 2.6,
  bg: '#0e0907',
  braid: 0.4,
  rooms: 2,
  floor(ctx, rng, v) {
    fill(ctx, '#3a2c22');
    noise(ctx, rng, ['#35281f', '#433327', '#2f241c', '#4a382a'], 110, 2);
    if (v === 2) fill(ctx, 'rgba(90,10,30,0.4)', 9, 12, 12, 7); // spilt wine
  },
  wallTop(ctx, rng) {
    fill(ctx, '#3b2420');
    noise(ctx, rng, ['#35201c', '#432a25'], 30, 2);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#3b2420', 0, 0, T, FACE_TOP);
    if (v === 1) {
      // wine rack
      fill(ctx, '#3a2516', 0, FACE_TOP, T, T - FACE_TOP);
      for (let y = FACE_TOP + 2; y < T - 2; y += 6)
        for (let x = 2; x < T - 2; x += 6) {
          fill(ctx, '#24160c', x - 1, y - 1, 6, 6);
          ctx.fillStyle = rng.pick(['#4a1020', '#2a3a1a', '#5a1a28', '#1a2a12']);
          ctx.fillRect(x, y, 4, 4);
          fill(ctx, '#0e0806', x + 1, y + 1, 2, 2);
          fill(ctx, 'rgba(255,255,255,0.25)', x, y, 1, 1);
        }
      fill(ctx, '#5a3a20', 0, FACE_TOP, T, 1);
    } else if (v === 2) {
      // barrel ends stacked in an alcove
      fill(ctx, '#1e120a', 0, FACE_TOP, T, T - FACE_TOP);
      for (const [cx, cy] of [
        [9, FACE_TOP + 15],
        [23, FACE_TOP + 15],
        [16, FACE_TOP + 6],
      ]) {
        ctx.fillStyle = '#6a4224';
        ctx.beginPath();
        ctx.arc(cx, cy, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#2a1a10';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        fill(ctx, '#4a2e18', cx - 6, cy - 1, 12, 1);
        fill(ctx, '#8a5a30', cx - 3, cy - 5, 4, 1);
        fill(ctx, '#2a1a10', cx - 1, cy + 2, 2, 2);
      }
    } else {
      bricks(ctx, rng, FACE_TOP, 12, 6, ['#7a3a2e', '#6e3428', '#84412f'], '#3a2420', 0);
      noise(ctx, rng, ['#5e2e24'], 20, 1, 0, FACE_TOP, T, T - FACE_TOP);
    }
  },
  decor(ctx, rng) {
    if (rng.chance(0.5)) {
      // corks and a broken bottle
      fill(ctx, '#a07a4a', 9, 18, 3, 2);
      fill(ctx, '#a07a4a', 17, 14, 3, 2);
      fill(ctx, '#2a4a1a', 12, 12, 4, 3);
      fill(ctx, '#3e6a2a', 12, 12, 1, 1);
    } else {
      fill(ctx, '#5a0f1e', 9, 16, 12, 5);
      fill(ctx, '#5a0f1e', 12, 14, 6, 9);
      fill(ctx, '#7a1a2e', 11, 16, 3, 1);
    }
  },
  exitLabel: 'cellar door',
};

const BOILER: Theme = {
  id: 'boiler',
  name: 'The Boiler Room',
  blurb: 'Hissing pipes, rattling gauges and a furnace that never sleeps.',
  zone: 'underground',
  track: 'high',
  darkness: 0.8,
  lightColor: '255,130,50',
  lightKind: 'lamp',
  playerLight: 2.7,
  bg: '#0c0806',
  braid: 0.45,
  rooms: 2,
  floor(ctx, rng, v) {
    // riveted iron plates
    fill(ctx, '#3a3634');
    for (const [x, y] of [
      [0, 0],
      [16, 0],
      [0, 16],
      [16, 16],
    ]) {
      fill(ctx, (x + y + v * 16) % 32 ? '#403b38' : '#36322f', x + 1, y + 1, 14, 14);
      fill(ctx, 'rgba(255,255,255,0.08)', x + 1, y + 1, 14, 1);
      for (const [rx, ry] of [
        [2, 2],
        [13, 2],
        [2, 13],
        [13, 13],
      ])
        fill(ctx, '#6a625a', x + rx, y + ry, 1, 1);
    }
    if (v === 2) {
      // floor grate with a glow beneath
      fill(ctx, '#1a0e08', 6, 6, 20, 20);
      fill(ctx, 'rgba(255,110,30,0.35)', 8, 8, 16, 16);
      for (let x = 7; x < 26; x += 3) fill(ctx, '#2a2420', x, 6, 1, 20);
    }
    noise(ctx, rng, ['rgba(80,40,20,0.25)', 'rgba(0,0,0,0.2)'], 18, 2);
  },
  wallTop(ctx, rng) {
    fill(ctx, '#2a2422');
    noise(ctx, rng, ['#241e1c', '#322a27'], 40, 2);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#2a2422', 0, 0, T, FACE_TOP);
    bricks(ctx, rng, FACE_TOP, 10, 6, ['#5a3a2e', '#4e3226', '#644234'], '#2a1e18', v * 2);
    if (v === 1) {
      // furnace mouth
      fill(ctx, '#1a1614', 5, FACE_TOP + 3, 22, T - FACE_TOP - 3);
      fill(ctx, '#4a4440', 4, FACE_TOP + 2, 24, 2);
      fill(ctx, '#ff6a1a', 9, FACE_TOP + 9, 14, 11);
      fill(ctx, '#ffb52e', 11, FACE_TOP + 13, 10, 7);
      fill(ctx, '#fff2a8', 14, FACE_TOP + 16, 4, 4);
      for (let x = 9; x < 23; x += 3) fill(ctx, '#2a2420', x, FACE_TOP + 9, 1, 11);
    } else {
      // pipes, a valve and a pressure gauge
      fill(ctx, '#6a5040', 0, FACE_TOP + 3, T, 4);
      fill(ctx, '#9a7a5a', 0, FACE_TOP + 3, T, 1);
      fill(ctx, '#3a2a20', 0, FACE_TOP + 6, T, 1);
      fill(ctx, '#7a5a40', 22, FACE_TOP + 3, 4, T - FACE_TOP - 3);
      fill(ctx, '#aa8a60', 22, FACE_TOP + 3, 1, T - FACE_TOP - 3);
      fill(ctx, '#8a6a40', 21, FACE_TOP + 1, 6, 2);
      if (v === 2) {
        ctx.fillStyle = '#d8d0c0';
        ctx.beginPath();
        ctx.arc(10, FACE_TOP + 14, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#3a2a20';
        ctx.lineWidth = 1;
        ctx.stroke();
        fill(ctx, '#b3201c', 10, FACE_TOP + 11, 1, 3);
        fill(ctx, '#b3201c', 11, FACE_TOP + 11, 1, 1);
      } else {
        fill(ctx, '#b3201c', 6, FACE_TOP + 9, 7, 2); // valve wheel
        fill(ctx, '#b3201c', 8, FACE_TOP + 7, 3, 6);
        fill(ctx, '#ff5a4a', 6, FACE_TOP + 9, 7, 1);
      }
    }
  },
  decor(ctx, rng) {
    if (rng.chance(0.5)) {
      // coal
      noise(ctx, rng, ['#141414', '#222', '#2e2e2e'], 18, 2, 8, 12, 16, 10);
    } else {
      // oil stain and a spanner
      fill(ctx, 'rgba(10,10,20,0.45)', 8, 12, 14, 8);
      fill(ctx, '#8a8a90', 12, 16, 8, 2);
      fill(ctx, '#8a8a90', 19, 14, 2, 6);
    }
  },
  exitLabel: 'service hatch',
};

const CRYPT: Theme = {
  id: 'crypt',
  name: 'The Family Crypt',
  blurb: "Generations of Jeff's ancestors, all smiling in their sleep.",
  zone: 'underground',
  track: 'late',
  darkness: 0.84,
  lightColor: '190,210,255',
  lightKind: 'candle',
  playerLight: 2.6,
  bg: '#07070a',
  braid: 0.45,
  rooms: 2,
  floor(ctx, rng, v) {
    flagstones(ctx, rng, ['#3a3a42', '#34343c', '#40404a'], '#1a1a20', v);
    if (v === 1) {
      // engraved slab
      fill(ctx, 'rgba(0,0,0,0.3)', 10, 8, 12, 1);
      fill(ctx, 'rgba(0,0,0,0.3)', 15, 5, 2, 9);
      fill(ctx, 'rgba(0,0,0,0.25)', 9, 18, 14, 1);
      fill(ctx, 'rgba(0,0,0,0.25)', 9, 21, 10, 1);
    }
  },
  wallTop(ctx, rng) {
    fill(ctx, '#2a2a32');
    noise(ctx, rng, ['#24242c', '#30303a'], 40, 2);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#2a2a32', 0, 0, T, FACE_TOP);
    bricks(ctx, rng, FACE_TOP, 16, 7, ['#56566a', '#4e4e60', '#5c5c70'], '#2a2a34', v * 5);
    if (v === 1) {
      // ossuary niches full of skulls
      for (const x of [3, 18]) {
        fill(ctx, '#121218', x, FACE_TOP + 4, 11, 14);
        ctx.fillStyle = '#121218';
        ctx.beginPath();
        ctx.arc(x + 5.5, FACE_TOP + 4, 5.5, Math.PI, 0);
        ctx.fill();
        fill(ctx, '#d8d2c0', x + 2, FACE_TOP + 9, 7, 6);
        fill(ctx, '#b8b2a0', x + 7, FACE_TOP + 9, 2, 6);
        fill(ctx, '#111', x + 3, FACE_TOP + 11, 2, 2);
        fill(ctx, '#111', x + 6, FACE_TOP + 11, 2, 2);
        fill(ctx, '#111', x + 5, FACE_TOP + 13, 1, 1);
      }
    } else if (v === 2) {
      // memorial plaque
      fill(ctx, '#8a7a4a', 6, FACE_TOP + 4, 20, 12);
      fill(ctx, '#c8b070', 6, FACE_TOP + 4, 20, 1);
      fill(ctx, '#5a4a2a', 8, FACE_TOP + 8, 16, 1);
      fill(ctx, '#5a4a2a', 9, FACE_TOP + 11, 14, 1);
      fill(ctx, '#5a4a2a', 10, FACE_TOP + 13, 12, 1);
    }
    noise(ctx, rng, ['rgba(200,200,220,0.08)'], 10, 1, 0, FACE_TOP, T, T - FACE_TOP);
  },
  decor(ctx, rng) {
    if (rng.chance(0.4)) {
      // melted candle stub
      fill(ctx, '#e8e0c8', 14, 14, 3, 6);
      fill(ctx, '#d8d0b8', 12, 19, 7, 2);
      fill(ctx, '#ffcf5a', 15, 12, 1, 2);
    } else if (rng.chance(0.5)) {
      // dust and a dropped rose
      fill(ctx, '#2a5a2a', 9, 18, 10, 1);
      fill(ctx, '#8a1020', 18, 16, 4, 3);
    } else noise(ctx, rng, ['#5a5a66', '#4a4a56'], 10, 2, 6, 6, 20, 20);
  },
  exitLabel: 'crypt stairs',
};

const KITCHEN: Theme = {
  id: 'kitchen',
  name: "The Servants' Kitchen",
  blurb: 'Cold ovens, hanging pots and cleavers. Down here the staff never sleep.',
  zone: 'underground',
  track: 'kitchen',
  darkness: 0.7,
  lightColor: '255,190,110',
  lightKind: 'lamp',
  playerLight: 2.8,
  bg: '#0d0d0b',
  braid: 0.5,
  rooms: 3,
  floor(ctx, rng, v) {
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        fill(ctx, (x + y + v) % 2 ? '#77705f' : '#34322e', x * 8, y * 8, 8, 8);
        fill(ctx, 'rgba(255,255,255,0.07)', x * 8, y * 8, 8, 1);
      }
    noise(ctx, rng, ['rgba(60,50,30,0.35)', 'rgba(0,0,0,0.2)'], 40, 2);
    if (v === 2) fill(ctx, 'rgba(200,200,180,0.35)', 10, 12, 8, 5); // flour
  },
  wallTop(ctx, rng) {
    fill(ctx, '#3c463e');
    noise(ctx, rng, ['#36403a', '#435047'], 20, 2);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#3c463e', 0, 0, T, FACE_TOP);
    fill(ctx, '#7e9484', 0, FACE_TOP, T, T - FACE_TOP);
    ctx.fillStyle = '#5f7464';
    for (let y = FACE_TOP; y < T; y += 6) ctx.fillRect(0, y, T, 1);
    for (let y = FACE_TOP, r = 0; y < T; y += 6, r++) for (let x = r % 2 ? 4 : 0; x < T; x += 8) ctx.fillRect(x, y, 1, 6);
    fill(ctx, 'rgba(255,255,255,0.12)', 0, FACE_TOP + 1, T, 1);
    noise(ctx, rng, ['#6a7a5e', '#8a7a5a'], 14, 2, 0, FACE_TOP, T, T - FACE_TOP);
    if (v === 1) {
      // rack of hanging pans
      fill(ctx, '#2a2a2a', 2, FACE_TOP + 1, 28, 1);
      for (const [x, r] of [
        [8, 5],
        [22, 4],
      ]) {
        fill(ctx, '#2a2a2a', x - 1, FACE_TOP + 1, 2, 5);
        ctx.fillStyle = '#3a3a3a';
        ctx.beginPath();
        ctx.arc(x, FACE_TOP + 7 + r, r, 0, Math.PI * 2);
        ctx.fill();
        fill(ctx, '#6a6a6a', x - r + 1, FACE_TOP + 6 + r, 2, 2);
      }
      fill(ctx, '#c08040', 14, FACE_TOP + 2, 3, 9); // ladle
      fill(ctx, '#c08040', 13, FACE_TOP + 10, 5, 3);
    } else if (v === 2) {
      // shelf of jars
      fill(ctx, '#5a3a20', 1, FACE_TOP + 12, 30, 2);
      for (let x = 3; x < 29; x += 6) {
        const c = rng.pick(['#a05a2a', '#5a8a3a', '#c8a040', '#8a2a2a']);
        fill(ctx, '#ccd', x, FACE_TOP + 4, 5, 8);
        fill(ctx, c, x + 1, FACE_TOP + 6, 3, 6);
        fill(ctx, '#6a4a2a', x, FACE_TOP + 3, 5, 1);
      }
    }
  },
  decor(ctx, rng) {
    if (rng.chance(0.5)) {
      fill(ctx, 'rgba(120,20,20,0.55)', 10, 12, 9, 7);
      fill(ctx, 'rgba(120,20,20,0.55)', 13, 10, 5, 11);
    } else if (rng.chance(0.5)) {
      // dropped cleaver
      fill(ctx, '#ddd', 9, 17, 9, 5);
      fill(ctx, '#fff', 9, 17, 9, 1);
      fill(ctx, '#5a3a20', 18, 18, 6, 3);
    } else {
      // potato peelings
      noise(ctx, rng, ['#a08050', '#c8a870'], 10, 2, 8, 10, 16, 12);
    }
  },
  exitLabel: 'service stairs',
};

const GRAND_HALL: Theme = {
  id: 'hall',
  name: 'The Grand Hall',
  blurb: 'Red carpet, candelabras and a hundred watching eyes.',
  zone: 'mansion',
  track: 'grand',
  darkness: 0.62,
  lightColor: '255,200,120',
  lightKind: 'candle',
  playerLight: 3,
  bg: '#0d0606',
  braid: 0.55,
  rooms: 4,
  floor(ctx, rng, v) {
    fill(ctx, '#5a1418');
    noise(ctx, rng, ['#51121a', '#621a1e', '#4a1014'], 70, 2);
    // carpet pattern: gold lattice with rosettes
    ctx.fillStyle = '#8a6a24';
    ctx.fillRect(0, 0, T, 1);
    ctx.fillRect(0, 0, 1, T);
    ctx.fillStyle = '#b08a3a';
    ctx.fillRect(15, 13, 2, 6);
    ctx.fillRect(13, 15, 6, 2);
    ctx.fillStyle = '#3a080c';
    ctx.fillRect(15, 15, 2, 2);
    ctx.fillStyle = '#6e1e24';
    for (const [x, y] of [
      [7, 7],
      [24, 7],
      [7, 24],
      [24, 24],
    ])
      ctx.fillRect(x, y, 2, 2);
    if (v === 2) fill(ctx, 'rgba(255,220,150,0.06)', 0, 0, T, T);
  },
  wallTop(ctx, rng) {
    fill(ctx, '#2a1810');
    noise(ctx, rng, ['#24140c', '#30201a'], 20, 2);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#2a1810', 0, 0, T, FACE_TOP);
    damask(ctx, '#5a1a1e', '#6e2a2a', FACE_TOP, FACE_TOP + 10);
    wainscot(ctx, '#4a2c18', '#3a2010', '#6c4828', '#8a6a2a', FACE_TOP + 10);
    if (v === 1) {
      const r = frame(ctx, 7, FACE_TOP + 1, 18, 16);
      jeffPortrait(ctx, r.x, r.y, r.w, r.h);
    } else if (v === 2) {
      // tapestry
      fill(ctx, '#2a3a5a', 9, FACE_TOP, 14, 20);
      fill(ctx, '#c8a040', 9, FACE_TOP, 14, 1);
      fill(ctx, '#c8a040', 10, FACE_TOP + 5, 12, 1);
      fill(ctx, '#8a2a2a', 13, FACE_TOP + 8, 6, 6);
      fill(ctx, '#c8a040', 15, FACE_TOP + 10, 2, 2);
      for (let x = 9; x < 23; x += 2) fill(ctx, '#c8a040', x, FACE_TOP + 20, 1, 2);
    }
    noise(ctx, rng, ['#40261a'], 6, 1, 0, FACE_TOP + 12, T, T - FACE_TOP - 12);
  },
  decor(ctx, rng) {
    if (rng.chance(0.6)) {
      fill(ctx, '#7a5a20', 6, 6, 20, 20);
      fill(ctx, '#4a0c10', 8, 8, 16, 16);
      fill(ctx, '#9a7a2a', 15, 10, 2, 12);
      fill(ctx, '#9a7a2a', 10, 15, 12, 2);
    } else {
      // spilled champagne glass
      fill(ctx, '#d8e0f0', 13, 15, 2, 5);
      fill(ctx, '#d8e0f0', 11, 20, 6, 1);
      fill(ctx, 'rgba(230,210,120,0.4)', 15, 17, 8, 4);
    }
  },
  exitLabel: 'grand staircase',
};

const LIBRARY: Theme = {
  id: 'library',
  name: 'The Library',
  blurb: 'Towering shelves. The books whisper your name.',
  zone: 'mansion',
  track: 'library',
  darkness: 0.7,
  lightColor: '255,190,100',
  lightKind: 'candle',
  playerLight: 2.8,
  bg: '#0a0806',
  braid: 0.45,
  rooms: 3,
  floor(ctx, rng, v) {
    planks(ctx, rng, ['#4a3220', '#46301e', '#503624'], '#2a1a10', 8, v);
    if (v === 2) {
      // rug edge
      fill(ctx, '#3a1a3a', 4, 4, 24, 24);
      fill(ctx, '#6a4a1a', 5, 5, 22, 1);
      fill(ctx, '#6a4a1a', 5, 26, 22, 1);
      fill(ctx, '#5a2a5a', 8, 8, 16, 16);
      fill(ctx, '#8a6a2a', 15, 10, 2, 12);
    }
  },
  wallTop(ctx, rng) {
    fill(ctx, '#2c1c10');
    noise(ctx, rng, ['#26180c', '#342418'], 20, 2);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#2c1c10', 0, 0, T, FACE_TOP);
    fill(ctx, '#3a2414', 0, FACE_TOP, T, T - FACE_TOP);
    for (let shelf = 0; shelf < 2; shelf++) {
      const y0 = FACE_TOP + 1 + shelf * 11;
      let x = 1;
      while (x < T - 2) {
        const w = rng.int(2, 4);
        const h = rng.int(6, 9);
        const lean = rng.chance(0.08);
        const col = rng.pick(['#6a1a1a', '#1a3a5a', '#2a5a2a', '#6a5a1a', '#4a2a5a', '#7a4a2a', '#2a2a2a', '#8a7a5a']);
        fill(ctx, col, x, y0 + 9 - h, w, h);
        fill(ctx, 'rgba(255,255,255,0.18)', x, y0 + 9 - h, 1, h);
        if (h > 6) fill(ctx, '#d8b850', x, y0 + 10 - h + 1, w, 1); // gilt band
        if (lean) fill(ctx, col, x + w, y0 + 9 - h + 2, 1, h - 2);
        x += w + (rng.chance(0.15) ? 1 : 0);
      }
      fill(ctx, '#5a3a20', 0, y0 + 9, T, 2);
      fill(ctx, '#7a5a30', 0, y0 + 9, T, 1);
    }
    fill(ctx, '#24140a', 0, FACE_TOP, 1, T - FACE_TOP);
    fill(ctx, '#24140a', T - 1, FACE_TOP, 1, T - FACE_TOP);
    if (v === 2) {
      // rolling ladder
      fill(ctx, '#8a6a3a', 9, FACE_TOP - 2, 2, T - FACE_TOP + 2);
      fill(ctx, '#8a6a3a', 20, FACE_TOP - 2, 2, T - FACE_TOP + 2);
      for (let y = FACE_TOP + 1; y < T; y += 5) fill(ctx, '#a0804a', 9, y, 13, 1);
    }
  },
  decor(ctx, rng) {
    const c = rng.pick(['#6a1a1a', '#1a3a5a', '#6a5a1a']);
    if (rng.chance(0.5)) {
      fill(ctx, c, 10, 14, 10, 7);
      fill(ctx, '#e8e0c8', 11, 15, 8, 1);
      fill(ctx, '#e8e0c8', 11, 19, 8, 1);
    } else {
      // open book with loose pages
      fill(ctx, '#e8e0c8', 9, 14, 6, 8);
      fill(ctx, '#d8d0b8', 15, 14, 6, 8);
      fill(ctx, '#8a8070', 11, 16, 3, 1);
      fill(ctx, '#8a8070', 17, 17, 3, 1);
      fill(ctx, '#e8e0c8', 22, 20, 4, 3);
    }
  },
  exitLabel: 'secret bookcase',
};

const CLOCKS: Theme = {
  id: 'clocks',
  name: 'The Clock Room',
  blurb: 'Hundreds of clocks, all ticking slightly out of time.',
  zone: 'mansion',
  track: 'loop',
  darkness: 0.68,
  lightColor: '255,210,140',
  lightKind: 'candle',
  playerLight: 2.9,
  bg: '#0a0806',
  braid: 0.5,
  rooms: 3,
  floor(ctx, rng, v) {
    parquet(ctx, rng, '#5a3a22', '#4a2e1a', '#2a1a0e');
    if (v === 2) {
      // inlaid brass star
      fill(ctx, '#a08030', 15, 11, 2, 10);
      fill(ctx, '#a08030', 11, 15, 10, 2);
      fill(ctx, '#c8a040', 15, 15, 2, 2);
    }
  },
  wallTop(ctx, rng) {
    fill(ctx, '#241a14');
    noise(ctx, rng, ['#1e1610', '#2c2018'], 20, 2);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#241a14', 0, 0, T, FACE_TOP);
    fill(ctx, '#2e3a3a', 0, FACE_TOP, T, T - FACE_TOP);
    // gear-pattern wallpaper
    ctx.fillStyle = '#3a4a48';
    for (let y = FACE_TOP + 3; y < T; y += 9)
      for (let x = (y % 2) * 5; x < T; x += 10) {
        ctx.fillRect(x + 1, y, 3, 3);
        ctx.fillRect(x + 2, y - 1, 1, 5);
        ctx.fillRect(x, y + 1, 5, 1);
      }
    fill(ctx, '#8a6a2a', 0, FACE_TOP, T, 1);
    if (v === 1) {
      // wall clock with pendulum
      fill(ctx, '#4a2a14', 9, FACE_TOP + 1, 14, T - FACE_TOP - 1);
      fill(ctx, '#6a4224', 9, FACE_TOP + 1, 14, 1);
      ctx.fillStyle = '#efe6cc';
      ctx.beginPath();
      ctx.arc(16, FACE_TOP + 7, 5, 0, Math.PI * 2);
      ctx.fill();
      fill(ctx, '#111', 16, FACE_TOP + 4, 1, 3);
      fill(ctx, '#111', 16, FACE_TOP + 7, 3, 1);
      fill(ctx, '#1a0e06', 12, FACE_TOP + 13, 8, 9);
      fill(ctx, '#c8a040', 15, FACE_TOP + 13, 1, 6);
      fill(ctx, '#e8c860', 14, FACE_TOP + 18, 3, 3);
    } else if (v === 2) {
      // a row of small clocks
      for (const [x, y] of [
        [6, FACE_TOP + 5],
        [16, FACE_TOP + 11],
        [26, FACE_TOP + 6],
      ]) {
        ctx.fillStyle = '#c8a040';
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#efe6cc';
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
        fill(ctx, '#111', x, y - 2, 1, 2);
        fill(ctx, '#111', x, y, rng.int(1, 2), 1);
      }
    }
  },
  decor(ctx, rng) {
    // loose cogs and springs
    for (let i = 0; i < 2; i++) {
      const x = rng.int(7, 22);
      const y = rng.int(9, 22);
      fill(ctx, '#b08a3a', x, y, 4, 4);
      fill(ctx, '#6a4a1a', x + 1, y + 1, 2, 2);
      fill(ctx, '#b08a3a', x + 1, y - 1, 2, 1);
      fill(ctx, '#b08a3a', x + 1, y + 4, 2, 1);
    }
  },
  exitLabel: 'hidden clock door',
};

const AVIARY: Theme = {
  id: 'aviary',
  name: 'The Aviary',
  blurb: "Rare birds in gilded cages. They've seen things. They'll tell.",
  zone: 'mansion',
  track: 'high',
  darkness: 0.64,
  lightColor: '220,240,200',
  lightKind: 'lamp',
  playerLight: 3,
  bg: '#060a08',
  braid: 0.5,
  rooms: 4,
  floor(ctx, rng, v) {
    // terracotta tiles with small teal diamonds at the corners
    fill(ctx, '#4a2a1a');
    for (let y = 0; y < T; y += 8)
      for (let x = 0; x < T; x += 8) {
        ctx.fillStyle = rng.pick(['#8a4a2a', '#7e4426', '#94522e']);
        ctx.fillRect(x + 1, y + 1, 7, 7);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(x + 1, y + 1, 7, 1);
      }
    for (const [x, y] of [
      [0, 0],
      [16, 16],
      [16, 0],
      [0, 16],
    ]) {
      fill(ctx, '#2a6a62', x - 1, y, 3, 1);
      fill(ctx, '#2a6a62', x, y - 1, 1, 3);
    }
    fill(ctx, 'rgba(0,0,0,0.2)', 0, 0, T, T);
    if (v >= 1) {
      // seeds and a feather
      noise(ctx, rng, ['#d8c890', '#a08050'], 8, 1, 4, 4, 24, 24);
      if (v === 2) {
        fill(ctx, rng.pick(['#3ac8e0', '#e04a3a', '#40c060']), 10, 18, 9, 2);
        fill(ctx, '#fff', 10, 19, 9, 1);
      }
    }
  },
  wallTop(ctx, rng) {
    fill(ctx, '#1e2a20');
    noise(ctx, rng, ['#1a241c', '#243226'], 20, 2);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#1e2a20', 0, 0, T, FACE_TOP);
    damask(ctx, '#2e4a3a', '#3e6048', FACE_TOP, T, 7);
    fill(ctx, '#b08a3a', 0, FACE_TOP, T, 1);
    fill(ctx, 'rgba(0,0,0,0.3)', 0, T - 3, T, 3);
    if (v === 1) {
      // hanging birdcage with a parrot
      fill(ctx, '#c8a040', 15, FACE_TOP - 2, 2, 4);
      ctx.strokeStyle = '#d8b050';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(16, FACE_TOP + 9, 7, Math.PI, 0);
      ctx.stroke();
      for (let x = 9; x <= 23; x += 2) fill(ctx, '#d8b050', x, FACE_TOP + 9, 1, 10);
      fill(ctx, '#c8a040', 8, FACE_TOP + 19, 17, 2);
      const col = rng.pick(['#e04a3a', '#3ac8e0', '#40c060', '#e0c030']);
      fill(ctx, col, 14, FACE_TOP + 11, 5, 6);
      fill(ctx, col, 15, FACE_TOP + 9, 3, 3);
      fill(ctx, '#111', 17, FACE_TOP + 10, 1, 1);
      fill(ctx, '#f0d040', 18, FACE_TOP + 11, 2, 1);
      fill(ctx, '#3a6ae0', 14, FACE_TOP + 14, 2, 4);
    } else if (v === 2) {
      // arched window with moonlit vines
      fill(ctx, '#1a2a3a', 8, FACE_TOP + 5, 16, 15);
      ctx.fillStyle = '#1a2a3a';
      ctx.beginPath();
      ctx.arc(16, FACE_TOP + 5, 8, Math.PI, 0);
      ctx.fill();
      fill(ctx, '#e8eeff', 19, FACE_TOP + 1, 3, 3);
      fill(ctx, '#5a4a30', 15, FACE_TOP - 2, 2, 22);
      fill(ctx, '#5a4a30', 8, FACE_TOP + 10, 16, 1);
      leaves(ctx, rng, 4, FACE_TOP + 2, 8, 18, '#1e4a1e', '#2e6a2a', '#4a8a3a', 14);
    }
  },
  decor(ctx, rng) {
    noise(ctx, rng, ['#d8c890', '#a08050', '#e8e0d0'], 8, 1, 6, 6, 20, 20);
    if (rng.chance(0.4)) {
      fill(ctx, rng.pick(['#e04a3a', '#3ac8e0', '#e0c030']), 12, 16, 7, 2);
      fill(ctx, '#fff', 12, 17, 7, 1);
    }
  },
  exitLabel: 'aviary doors',
};

const GALLERY: Theme = {
  id: 'gallery',
  name: 'The Art Gallery',
  blurb: 'Priceless paintings. Every third one is of Jeff.',
  zone: 'mansion',
  track: 'kitchen',
  darkness: 0.62,
  lightColor: '235,215,255',
  lightKind: 'candle',
  playerLight: 2.9,
  bg: '#09070c',
  braid: 0.5,
  rooms: 4,
  floor(ctx, rng, v) {
    // polished marble checker with veins
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++) {
        const light = (x + y + v) % 2 === 0;
        fill(ctx, light ? '#8e8880' : '#2e2a34', x * 16, y * 16, 16, 16);
        ctx.fillStyle = light ? 'rgba(120,110,110,0.35)' : 'rgba(200,190,220,0.15)';
        let vx = x * 16 + rng.int(0, 15);
        for (let yy = y * 16; yy < y * 16 + 16; yy++) {
          vx += rng.int(-1, 1);
          ctx.fillRect(Math.max(x * 16, Math.min(x * 16 + 15, vx)), yy, 1, 1);
        }
      }
    fill(ctx, 'rgba(255,255,255,0.08)', 0, 0, T, 1);
    fill(ctx, 'rgba(0,0,0,0.25)', 0, 0, T, T);
  },
  wallTop(ctx, rng) {
    fill(ctx, '#241a2c');
    noise(ctx, rng, ['#1e1626', '#2c2036'], 20, 2);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#241a2c', 0, 0, T, FACE_TOP);
    fill(ctx, '#5a1a24', 0, FACE_TOP, T, T - FACE_TOP);
    fill(ctx, '#c8a040', 0, FACE_TOP, T, 1);
    fill(ctx, '#3a0e16', 0, T - 4, T, 4);
    fill(ctx, '#c8a040', 0, T - 4, T, 1);
    if (v === 1) {
      // landscape painting
      const r = frame(ctx, 4, FACE_TOP + 2, 24, 15);
      fill(ctx, '#3a5a8a', r.x, r.y, r.w, 5);
      fill(ctx, '#e8a060', r.x, r.y + 4, r.w, 2);
      fill(ctx, '#2a5a2a', r.x, r.y + 6, r.w, r.h - 6);
      fill(ctx, '#3a7a3a', r.x + 3, r.y + 5, 6, 3);
      fill(ctx, '#ffe8a0', r.x + 14, r.y + 1, 2, 2);
    } else if (v === 2) {
      const r = frame(ctx, 8, FACE_TOP + 1, 16, 18);
      jeffPortrait(ctx, r.x, r.y, r.w, r.h, rng.chance(0.5));
    } else if (rng.chance(0.4)) {
      // abstract piece
      const r = frame(ctx, 10, FACE_TOP + 4, 12, 10, '#8a8a90');
      fill(ctx, '#e8e0d8', r.x, r.y, r.w, r.h);
      fill(ctx, '#b3201c', r.x + 1, r.y + 1, 4, 3);
      fill(ctx, '#2a4ab0', r.x + 4, r.y + 3, 3, 3);
      fill(ctx, '#111', r.x, r.y + 2, r.w, 1);
    }
  },
  decor(ctx, rng) {
    if (rng.chance(0.5)) {
      // velvet rope stanchion post
      fill(ctx, '#c8a040', 14, 8, 3, 14);
      fill(ctx, '#e8c860', 14, 8, 1, 14);
      fill(ctx, '#8a6a2a', 11, 21, 9, 2);
      fill(ctx, '#8a1a2a', 17, 12, 10, 2);
    } else {
      fill(ctx, '#3a1a2a', 4, 10, 24, 12);
      fill(ctx, '#c8a040', 6, 12, 20, 1);
      fill(ctx, '#c8a040', 6, 19, 20, 1);
    }
  },
  exitLabel: 'gallery doors',
};

const MUSIC_ROOM: Theme = {
  id: 'music',
  name: 'The Music Room',
  blurb: 'Dusty instruments under cobwebs. Play one and the walls answer.',
  zone: 'mansion',
  track: 'grand',
  darkness: 0.66,
  lightColor: '255,215,150',
  lightKind: 'candle',
  playerLight: 2.9,
  bg: '#0a0806',
  braid: 0.4,
  rooms: 3,
  floor(ctx, rng, v) {
    parquet(ctx, rng, '#6a4a2a', '#5a3c22', '#2e1e10');
    if (v === 2) {
      // dropped sheet music
      fill(ctx, '#e8e0c8', 9, 11, 9, 11);
      for (let y = 13; y < 21; y += 3) fill(ctx, '#6a6050', 10, y, 7, 1);
      fill(ctx, '#111', 12, 13, 1, 2);
      fill(ctx, '#111', 15, 16, 1, 2);
    }
  },
  wallTop(ctx, rng) {
    fill(ctx, '#2a2018');
    noise(ctx, rng, ['#241a12', '#30261c'], 20, 2);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#2a2018', 0, 0, T, FACE_TOP);
    fill(ctx, '#d8c8a0', 0, FACE_TOP, T, 12);
    // staves and notes wallpaper
    for (let y = FACE_TOP + 2; y < FACE_TOP + 11; y += 2) fill(ctx, 'rgba(120,90,40,0.35)', 0, y, T, 1);
    for (let x = 3; x < T; x += 7) fill(ctx, 'rgba(60,40,20,0.6)', x, FACE_TOP + 3 + ((x * 3) % 6), 2, 2);
    wainscot(ctx, '#5a3a20', '#4a2e18', '#7a5a34', '#c8a040', FACE_TOP + 12);
    if (v === 1) {
      // violin on a hook
      fill(ctx, '#3a2414', 15, FACE_TOP, 2, 3);
      fill(ctx, '#a0501a', 12, FACE_TOP + 6, 8, 5);
      fill(ctx, '#a0501a', 13, FACE_TOP + 11, 6, 2);
      fill(ctx, '#a0501a', 11, FACE_TOP + 13, 10, 5);
      fill(ctx, '#c8702a', 12, FACE_TOP + 6, 2, 12);
      fill(ctx, '#2a1a10', 15, FACE_TOP + 2, 2, 14);
      fill(ctx, '#111', 13, FACE_TOP + 12, 1, 2);
      fill(ctx, '#111', 18, FACE_TOP + 12, 1, 2);
      fill(ctx, 'rgba(230,230,240,0.35)', 10, FACE_TOP + 4, 4, 1); // cobweb strand
    } else if (v === 2) {
      // framed composer silhouette
      const r = frame(ctx, 9, FACE_TOP + 1, 14, 10);
      fill(ctx, '#e8e0c8', r.x, r.y, r.w, r.h);
      fill(ctx, '#2a2a2a', r.x + 3, r.y + 1, 4, 5);
      fill(ctx, '#e8e0c8', r.x + 2, r.y + 1, 1, 2);
    }
  },
  decor(ctx, rng) {
    if (rng.chance(0.5)) {
      // a fallen music stand
      fill(ctx, '#2a2a2a', 8, 18, 16, 1);
      fill(ctx, '#2a2a2a', 10, 12, 10, 6);
      fill(ctx, '#3a3a3a', 10, 12, 10, 1);
    } else {
      noise(ctx, rng, ['rgba(220,220,230,0.25)'], 12, 1, 6, 6, 20, 20); // dust
      fill(ctx, '#111', 14, 14, 2, 4);
      fill(ctx, '#111', 13, 17, 2, 2);
    }
  },
  exitLabel: 'conductor\'s door',
};

const BEDROOM: Theme = {
  id: 'bedroom',
  name: "Jeff's Master Bedroom",
  blurb: 'A bed the size of a boat, and a closet full of identical bathrobes.',
  zone: 'mansion',
  track: 'late',
  darkness: 0.72,
  lightColor: '255,170,130',
  lightKind: 'lamp',
  playerLight: 2.7,
  bg: '#0a060a',
  braid: 0.5,
  rooms: 4,
  floor(ctx, rng, v) {
    fill(ctx, '#3a1e3e');
    noise(ctx, rng, ['#341a38', '#422446', '#2e1632'], 110, 1);
    // plush carpet with gold diamonds
    ctx.fillStyle = '#5a3a5e';
    for (const [x, y] of [
      [8, 8],
      [24, 24],
    ]) {
      ctx.fillRect(x - 1, y - 3, 2, 6);
      ctx.fillRect(x - 3, y - 1, 6, 2);
    }
    ctx.fillStyle = '#a0803a';
    ctx.fillRect(7, 7, 2, 2);
    ctx.fillRect(23, 23, 2, 2);
    if (v === 2) {
      // a discarded slipper
      fill(ctx, '#6a1028', 12, 16, 8, 4);
      fill(ctx, '#e8e0d8', 12, 16, 3, 4);
    }
  },
  wallTop(ctx, rng) {
    fill(ctx, '#1e1420');
    noise(ctx, rng, ['#1a101c', '#261a28'], 20, 2);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#1e1420', 0, 0, T, FACE_TOP);
    damask(ctx, '#2e4a3e', '#4a6e58', FACE_TOP, T);
    fill(ctx, '#c8a040', 0, FACE_TOP, T, 1);
    fill(ctx, 'rgba(0,0,0,0.3)', 0, T - 3, T, 3);
    if (v === 1) {
      // wardrobe with a bathrobe sleeve sticking out
      fill(ctx, '#3a2214', 4, FACE_TOP, 24, T - FACE_TOP);
      fill(ctx, '#5a3a24', 4, FACE_TOP, 24, 1);
      fill(ctx, '#24140a', 15, FACE_TOP, 2, T - FACE_TOP);
      fill(ctx, '#2e1a0e', 6, FACE_TOP + 3, 8, 16);
      fill(ctx, '#2e1a0e', 18, FACE_TOP + 3, 8, 16);
      fill(ctx, '#c0a040', 13, FACE_TOP + 10, 1, 2);
      fill(ctx, '#c0a040', 18, FACE_TOP + 10, 1, 2);
      fill(ctx, '#6a1028', 15, FACE_TOP + 14, 4, 7);
      fill(ctx, '#d8b040', 15, FACE_TOP + 20, 4, 1);
    } else if (v === 2) {
      // Jeff in his bathrobe, painted heroically
      const r = frame(ctx, 6, FACE_TOP + 1, 20, 19);
      jeffPortrait(ctx, r.x, r.y, r.w, r.h, true);
    }
  },
  decor(ctx, rng) {
    if (rng.chance(0.5)) {
      // pillow
      fill(ctx, '#d0c8c0', 6, 10, 14, 10);
      fill(ctx, '#b0a8a0', 6, 18, 14, 2);
      fill(ctx, '#c8a040', 6, 10, 1, 1);
    } else {
      // monogrammed handkerchief
      fill(ctx, '#e8e0d8', 10, 14, 9, 7);
      fill(ctx, '#6a1028', 13, 16, 3, 3);
    }
  },
  exitLabel: 'secret robe closet',
};

const HEDGES: Theme = {
  id: 'hedges',
  name: 'The Hedge Maze',
  blurb: 'Out at last, under the moon. The hedges go on forever.',
  zone: 'outdoors',
  track: 'library',
  darkness: 0.7,
  lightColor: '190,210,255',
  lightKind: 'moon',
  playerLight: 3.2,
  bg: '#040804',
  braid: 0.25,
  rooms: 1,
  floor(ctx, rng, v) {
    // gravel path with grass at the edges
    fill(ctx, '#4a4a40');
    noise(ctx, rng, ['#5a5a4e', '#3e3e36', '#66665a', '#525246'], 160, 1);
    if (v === 1) {
      fill(ctx, '#24361e', 0, 0, 4, T);
      noise(ctx, rng, ['#2a3e22', '#30462a'], 20, 1, 0, 0, 5, T);
    } else if (v === 2) {
      fill(ctx, '#3a3a32', 10, 12, 4, 3); // stepping stone
      fill(ctx, '#3a3a32', 18, 20, 4, 3);
    }
  },
  wallTop(ctx, rng) {
    fill(ctx, '#183a16');
    leaves(ctx, rng, 0, 0, T, T, '#123012', '#1e4a1c', '#2e6a28', 110);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#183a16');
    leaves(ctx, rng, 0, 0, T, FACE_TOP + 4, '#1e4a1c', '#2a5e26', '#3e7e34', 50);
    fill(ctx, '#123012', 0, FACE_TOP + 4, T, T - FACE_TOP - 4);
    leaves(ctx, rng, 0, FACE_TOP + 4, T, T - FACE_TOP - 6, '#0c240c', '#163a14', '#1e4a1c', 90);
    fill(ctx, 'rgba(0,0,0,0.35)', 0, T - 3, T, 3);
    if (v === 1) {
      // white roses
      for (let i = 0; i < 4; i++) {
        const x = rng.int(3, 26);
        const y = rng.int(FACE_TOP + 2, T - 7);
        fill(ctx, '#e8eeff', x, y, 3, 3);
        fill(ctx, '#c8d0f0', x + 1, y + 1, 1, 1);
      }
    } else if (v === 2) {
      // stone bench niche
      fill(ctx, '#0a1a0a', 6, FACE_TOP + 4, 20, T - FACE_TOP - 4);
      fill(ctx, '#7a7a74', 7, T - 9, 18, 3);
      fill(ctx, '#9a9a94', 7, T - 9, 18, 1);
      fill(ctx, '#5a5a54', 8, T - 6, 2, 5);
      fill(ctx, '#5a5a54', 22, T - 6, 2, 5);
    }
  },
  decor(ctx, rng) {
    for (let i = 0; i < 5; i++) {
      const x = rng.int(4, 26);
      const y = rng.int(4, 26);
      fill(ctx, '#d8e0ff', x, y, 2, 2);
      fill(ctx, '#e8d84a', x, y, 1, 1);
    }
  },
  exitLabel: 'hedge gap',
};

const GRAVEYARD: Theme = {
  id: 'graveyard',
  name: 'The Family Graveyard',
  blurb: 'Crooked headstones and mist. Every stone says "Jeff".',
  zone: 'outdoors',
  track: 'loop',
  darkness: 0.76,
  lightColor: '190,210,255',
  lightKind: 'moon',
  playerLight: 3.1,
  bg: '#030506',
  braid: 0.55,
  rooms: 3,
  floor(ctx, rng, v) {
    fill(ctx, '#1e2a1a');
    noise(ctx, rng, ['#243020', '#18221a', '#2a3824', '#202c1c'], 110, 1);
    ctx.fillStyle = '#34442c';
    for (let i = 0; i < 10; i++) ctx.fillRect(rng.int(0, T - 1), rng.int(0, T - 3), 1, 2);
    if (v === 1) {
      // freshly dug dirt
      fill(ctx, '#3a2a1a', 6, 8, 20, 16);
      noise(ctx, rng, ['#4a3a2a', '#2a1e12'], 30, 1, 6, 8, 20, 16);
    } else if (v === 2) fill(ctx, 'rgba(200,210,230,0.08)', 0, 0, T, T); // mist
  },
  wallTop(ctx, rng) {
    fill(ctx, '#141814');
    noise(ctx, rng, ['#1a201a', '#0e120e'], 40, 3);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#1e2a1a');
    noise(ctx, rng, ['#243020', '#18221a'], 40, 1);
    if (v === 1) {
      // gravestone
      fill(ctx, '#1a1a1e', 7, 7, 18, 24);
      fill(ctx, '#6a6a6e', 8, 8, 16, 22);
      ctx.fillStyle = '#6a6a6e';
      ctx.beginPath();
      ctx.arc(16, 9, 8, Math.PI, 0);
      ctx.fill();
      fill(ctx, '#8a8a8e', 8, 8, 2, 22);
      fill(ctx, '#4a4a4e', 12, 12, 8, 1);
      fill(ctx, '#4a4a4e', 11, 16, 10, 1);
      fill(ctx, '#4a4a4e', 12, 19, 8, 1);
      moss(ctx, rng, 8, 26, 16);
    } else if (v === 2) {
      // mausoleum front
      fill(ctx, '#5a5a60', 2, 6, 28, 26);
      fill(ctx, '#7a7a80', 0, 4, T, 3);
      fill(ctx, '#1a1a20', 11, 14, 10, 18);
      fill(ctx, '#3a3a40', 15, 14, 1, 18);
      fill(ctx, '#8a8a90', 4, 9, 3, 23);
      fill(ctx, '#8a8a90', 25, 9, 3, 23);
      fill(ctx, '#c8a040', 13, 22, 1, 2);
    } else {
      // iron fence
      fill(ctx, '#111', 0, 8, T, 2);
      fill(ctx, '#111', 0, T - 8, T, 2);
      for (let x = 2; x < T; x += 6) {
        fill(ctx, '#111', x, 4, 2, T - 6);
        fill(ctx, '#3a3a40', x, 2, 2, 2);
        fill(ctx, '#3a3a40', x - 1, 3, 4, 1);
      }
    }
  },
  decor(ctx, rng) {
    if (rng.chance(0.5)) {
      // wilted flowers
      fill(ctx, '#3a4a2a', 13, 14, 1, 7);
      fill(ctx, '#3a4a2a', 17, 15, 1, 6);
      fill(ctx, '#6a3a5a', 12, 13, 3, 2);
      fill(ctx, '#6a3a5a', 16, 14, 3, 2);
    } else noise(ctx, rng, ['#3a2a1a', '#4a3a2a'], 6, 2, 4, 4, 24, 24);
  },
  exitLabel: 'cemetery gate',
};

const GROUNDS: Theme = {
  id: 'grounds',
  name: 'The Grounds at Night',
  blurb: 'Gnarled trees, ivy walls and the long drive. Freedom is close.',
  zone: 'outdoors',
  track: 'main',
  darkness: 0.76,
  lightColor: '200,220,255',
  lightKind: 'moon',
  playerLight: 3.2,
  bg: '#030506',
  braid: 0.6,
  rooms: 5,
  floor(ctx, rng, v) {
    if (v === 0) cobblestones(ctx, rng, ['#5a564c', '#4a463e', '#625e54'], '#2a2822');
    else {
      fill(ctx, '#1e2a1a');
      noise(ctx, rng, ['#243020', '#18221a', '#2a3824'], 110, 1);
      if (v === 2) {
        fill(ctx, '#8a3a1a', 10, 12, 3, 2); // fallen leaves
        fill(ctx, '#a05a1a', 19, 20, 3, 2);
      }
    }
  },
  wallTop(ctx, rng) {
    fill(ctx, '#2a2a26');
    noise(ctx, rng, ['#323230', '#22221e'], 40, 2);
    leaves(ctx, rng, 0, 0, T, T, '#142a12', '#1e3a1a', '#2a4a22', 30);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#2a2a26', 0, 0, T, FACE_TOP);
    if (v === 2) {
      // gnarled dead tree against the sky
      fill(ctx, '#0e1418', 0, FACE_TOP, T, T - FACE_TOP);
      fill(ctx, '#2a1e16', 13, 4, 6, 28);
      fill(ctx, '#3a2a1e', 13, 4, 2, 28);
      fill(ctx, '#2a1e16', 6, 8, 8, 2);
      fill(ctx, '#2a1e16', 18, 4, 9, 2);
      fill(ctx, '#2a1e16', 5, 4, 2, 5);
      fill(ctx, '#2a1e16', 25, 1, 2, 4);
      fill(ctx, '#111', 15, 16, 2, 3); // knot hole
    } else {
      bricks(ctx, rng, FACE_TOP, 14, 7, ['#5a5a52', '#4e4e48', '#64645a'], '#2e2e2a', v * 4);
      leaves(ctx, rng, 0, FACE_TOP, T, v === 1 ? 20 : 10, '#142a12', '#1e3a1a', '#2e5226', v === 1 ? 70 : 30);
    }
  },
  decor(ctx, rng) {
    noise(ctx, rng, ['#3a2a1a', '#4a3a2a', '#8a3a1a'], 6, 2, 4, 4, 24, 24);
    fill(ctx, '#5a5a50', rng.int(6, 20), rng.int(6, 20), 3, 2);
  },
  exitLabel: 'garage',
};

const COURTYARD: Theme = {
  id: 'courtyard',
  name: 'The Front Courtyard',
  blurb: "Jeff's limo is waiting by the fountain. So is Jeff.",
  zone: 'finale',
  track: 'main',
  darkness: 0.66,
  lightColor: '255,160,70',
  lightKind: 'torch',
  playerLight: 3.2,
  bg: '#050404',
  braid: 0.7,
  rooms: 3,
  floor(ctx, rng, v) {
    cobblestones(ctx, rng, ['#4e4a44', '#47433d', '#55514a'], '#2a2722');
    if (v === 2) fill(ctx, 'rgba(255,140,40,0.06)', 0, 0, T, T);
  },
  wallTop(ctx, rng) {
    fill(ctx, '#2e2a2a');
    noise(ctx, rng, ['#26221f', '#363030'], 40, 2);
  },
  wallFace(ctx, rng, v) {
    fill(ctx, '#2e2a2a', 0, 0, T, FACE_TOP);
    bricks(ctx, rng, FACE_TOP, 16, 8, ['#6a5a52', '#5e5048', '#74645a'], '#2e2622', v * 3);
    if (v === 1) {
      // lit mansion window
      fill(ctx, '#1a1008', 9, FACE_TOP + 2, 14, 18);
      fill(ctx, '#ffc860', 10, FACE_TOP + 3, 12, 16);
      fill(ctx, '#ffe8a0', 11, FACE_TOP + 4, 4, 6);
      fill(ctx, '#1a1008', 15, FACE_TOP + 3, 2, 16);
      fill(ctx, '#1a1008', 10, FACE_TOP + 10, 12, 1);
      fill(ctx, '#8a7a6a', 8, FACE_TOP + 20, 16, 2);
    } else if (v === 2) {
      leaves(ctx, rng, 0, FACE_TOP, T, T - FACE_TOP, '#142a12', '#1e3a1a', '#2e5226', 70);
    }
  },
  decor(ctx, rng) {
    if (rng.chance(0.5)) fill(ctx, '#2a2a2a', 10, 14, 10, 4); // tyre mark
    else noise(ctx, rng, ['#8a3a1a', '#5a4a3a'], 6, 2, 4, 4, 24, 24);
  },
  exitLabel: 'limo',
};

/** Locations in order: one every three levels, the grounds cover 46-49, then the finale. */
export const THEMES: Theme[] = [
  DUNGEON, // 1-3
  SEWERS, // 4-6
  CELLAR, // 7-9
  BOILER, // 10-12
  CRYPT, // 13-15
  KITCHEN, // 16-18
  GRAND_HALL, // 19-21
  LIBRARY, // 22-24
  CLOCKS, // 25-27
  AVIARY, // 28-30
  GALLERY, // 31-33
  MUSIC_ROOM, // 34-36
  BEDROOM, // 37-39
  HEDGES, // 40-42
  GRAVEYARD, // 43-45
  GROUNDS, // 46-49
  COURTYARD, // 50
];

export function locationIndex(level: number): number {
  if (level >= 50) return THEMES.length - 1;
  return Math.min(THEMES.length - 2, Math.floor((level - 1) / 3));
}

export const themeFor = (level: number) => THEMES[locationIndex(level)];

/** True on the first level of a location. */
export const isLocationStart = (level: number) => level === 1 || locationIndex(level) !== locationIndex(level - 1);
