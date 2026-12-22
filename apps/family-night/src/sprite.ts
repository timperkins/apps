// Archie as pixel art: golden curls, rosy cheeks, a toothy grin and a grey tee. The head is a hand-drawn
// sprite; the body, arms and legs are drawn onto the same pixel grid from the pose, so every frame is
// real pixels rather than a rotated picture.
import type { Mood, Pose, Pt } from './archie';

/** Size of one of Archie's pixels, in stage units. */
export const PX = 6;
const W = 46;
const H = 62;
/** Stage position of the grid's top left corner. */
const X0 = -72;
const Y0 = 474;

const COLORS: Record<string, string> = {
  h: '#e9bd6c', H: '#c48a42', d: '#8a5a2b', // curls
  S: '#f8cda9', s: '#dfa07a', c: '#f2937c', // skin, shade, cheeks
  E: '#33200f', W: '#ffffff', m: '#8c2f27', t: '#e8776a', // eyes, teeth, mouth, tongue
  G: '#cfd0d6', g: '#a4a6b1', l: '#e6e7eb', // heather grey tee
  P: '#009688', p: '#00756a', O: '#ff7043', o: '#fff3e0', // trousers, shoes
  k: '#160c07', // outline
};

const HEAD = [
  '....hhh...hhh..h....',
  '..hhHHHhhhHHHhhHh...',
  '.hHHddHhHHddHhHdHhh.',
  '.hHdHHhhHdHHhhHHhHHh',
  'hHhhHhHHhhHhHHhhHddH',
  'HHddHhHddHhHddHhHdHh',
  'dHdHhhHdHHhHdHhhHHhd',
  'hdHHhSdHHSShHHSdhHHh',
  'HhhdSSShhSSSSdSShhdH',
  'dHHSSSShSSSSSSSSHHHd',
  '.dHSSSSSSSSSSSSSHHd.',
  '.dSSSSSSSSSSSSSSSHd.',
  '.sSSSSSSSSSSSSSSSSs.',
  'sSSSSSSSSSSSSSSSSSSs',
  'ssSccSSSSSssSSSccSss',
  '.sSccSSSSSSSSSSccSs.',
  '..SSSSSSSSSSSSSSSS..',
  '..sSSSSSSSSSSSSSSs..',
  '...sSSSSSSSSSSSSs...',
  '....ssSSSSSSSSss....',
  '......ssssssss......',
];

/** Rows of hair above where the faces below start counting. */
const HAIR = 2;

/** Drawn over the head: [column, row, pixels]. Archie looks a little to the right, at the wheel. */
const GRIN: [number, number, string][] = [[6, 13, 'm......m'], [6, 14, 'mWWWWWWm'], [7, 15, 'mWttWm'], [8, 16, 'mmmm']];
const FACES: Record<Mood | 'blink', [number, number, string][]> = {
  calm: [[5, 9, 'EW'], [5, 10, 'EE'], [5, 11, 'EE'], [13, 9, 'EW'], [13, 10, 'EE'], [13, 11, 'EE'], ...GRIN],
  blink: [[5, 11, 'EE'], [13, 11, 'EE'], ...GRIN],
  // Smiling so hard the eyes close.
  proud: [[5, 9, 'EE'], [4, 10, 'E..E'], [13, 9, 'EE'], [12, 10, 'E..E'], ...GRIN],
  strain: [[4, 9, 'EE'], [6, 10, 'E'], [4, 11, 'EE'], [14, 9, 'EE'], [13, 10, 'E'], [14, 11, 'EE'], [6, 14, 'mmmmmmmm'], [6, 15, 'mWmWWmWm'], [6, 16, 'mmmmmmmm']],
  tired: [[4, 10, 'EEE'], [13, 10, 'EEE'], [8, 14, 'mmmm'], [8, 15, 'mttm'], [9, 16, 'mm']],
};

const redder = (hex: string, k: number): string => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${Math.round(r + (240 - r) * k)} ${Math.round(g + (84 - g) * k)} ${Math.round(b + (60 - b) * k)})`;
};

/** One picture: a grid of color letters. */
export function pixels(p: Pose, elbows: [Pt, Pt], knees: [Pt, Pt], shoulders: [Pt, Pt], t: number): string[][] {
  const grid = Array.from({ length: H }, () => Array<string>(W).fill(''));
  const gx = (x: number) => Math.round((x - X0) / PX);
  const gy = (y: number) => Math.round((y - Y0) / PX);
  const put = (x: number, y: number, c: string) => {
    if (x >= 0 && x < W && y >= 0 && y < H) grid[y][x] = c;
  };
  const block = (x: number, y: number, size: number, c: string) => {
    const from = -Math.floor(size / 2);
    for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) put(x + from + i, y + from + j, c);
  };
  const line = (a: Pt, b: Pt, size: number, c: string) => {
    const [ax, ay, bx, by] = [gx(a.x), gy(a.y), gx(b.x), gy(b.y)];
    const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1);
    for (let i = 0; i <= n; i++) block(Math.round(ax + ((bx - ax) * i) / n), Math.round(ay + ((by - ay) * i) / n), size, c);
  };
  const half = (a: Pt, b: Pt, k: number): Pt => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

  const arm = (i: 0 | 1, hand: Pt) => {
    if (i) {
      // A shaded edge, so the near arm shows up against the tee and the face.
      line(shoulders[i], elbows[i], 5, 'g');
      line(elbows[i], hand, 5, 's');
    }
    line(shoulders[i], elbows[i], 3, i ? 'S' : 's');
    line(elbows[i], hand, 3, i ? 'S' : 's');
    line(shoulders[i], half(shoulders[i], elbows[i], 0.55), 4, 'g');
    block(gx(hand.x), gy(hand.y), 4, i ? 'S' : 's');
  };
  const leg = (i: 0 | 1, foot: Pt) => {
    const c = i ? 'P' : 'p';
    const ankle = { x: foot.x, y: foot.y - PX * 3 };
    const top = { x: p.hip.x + (i ? 13 : -13), y: p.hip.y };
    line(top, knees[i], 5, c);
    line(knees[i], ankle, 5, c);
    const [x, y] = [gx(foot.x), gy(foot.y)];
    for (let j = -2; j <= 4; j++) {
      if (j < 4) put(x + j, y - 3, 'O');
      put(x + j, y - 2, 'O');
      put(x + j, y - 1, 'o');
    }
  };

  // Back to front: far arm, legs, tee, head, near arm (which reaches up behind the head to pull).
  const behind = p.mood === 'strain';
  arm(0, p.handL);
  leg(0, p.footL);
  leg(1, p.footR);
  const [top, bottom] = [gy(p.neck.y) - 1, gy(p.hip.y) + 1];
  for (let y = top; y <= bottom; y++) {
    const k = (y - top) / Math.max(1, bottom - top);
    const mid = gx(p.neck.x + (p.hip.x - p.neck.x) * k);
    const wide = k < 0.12 ? 4 : k < 0.4 ? 5 : 6;
    for (let x = -wide; x < wide; x++) {
      const fleck = ((x * 7 + (y - top) * 13) % 11 + 11) % 11 === 0;
      put(mid + x, y, x < -wide + 2 ? 'g' : fleck ? 'l' : 'G');
    }
  }
  if (behind) arm(1, p.handR);
  const hx = gx(p.neck.x + (p.neck.x - p.hip.x) * 0.25) - 10;
  const hy = gy(p.neck.y) - HEAD.length + 1;
  const stamp = (cx: number, cy: number, row: string) => [...row].forEach((c, i) => c !== '.' && put(hx + cx + i, hy + cy, c));
  HEAD.forEach((row, y) => stamp(0, y, row));
  for (const [x, y, row] of FACES[p.mood === 'calm' && t % 3.4 > 3.25 ? 'blink' : p.mood]) stamp(x, y + HAIR, row);
  if (!behind) arm(1, p.handR);

  // A dark edge keeps Archie readable in front of the wheel.
  const filled = grid.map((r) => r.map(Boolean));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (!filled[y][x] && (filled[y - 1]?.[x] || filled[y + 1]?.[x] || filled[y][x - 1] || filled[y][x + 1])) grid[y][x] = 'k';
  return grid;
}

/** The grid as one SVG path per color. */
export function pixelSvg(grid: string[][], effort: number): string {
  const paths: Record<string, string> = {};
  grid.forEach((row, y) => {
    for (let x = 0; x < W; ) {
      const c = row[x];
      let n = 1;
      while (x + n < W && row[x + n] === c) n++;
      if (c) paths[c] = (paths[c] ?? '') + `M${X0 + x * PX} ${Y0 + y * PX}h${n * PX}v${PX}h${-n * PX}z`;
      x += n;
    }
  });
  return Object.entries(paths)
    .map(([c, d]) => `<path fill="${'Ssc'.includes(c) ? redder(COLORS[c], effort * (c === 'c' ? 0.9 : 0.5)) : COLORS[c]}" d="${d}"/>`)
    .join('');
}
