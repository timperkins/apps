// Tanks drawing: yellow-floor arenas with walls and break blocks, the space lobby with its portals, and cartoon
// tanks with googly eyes. All of it is drawn in code on a 2D canvas.
import { LAYERS, layerAt } from './layers';
import { LOBBY, SHAPES, SHOTS, SUPERS, TANK_R, TEAM_COLORS, TEAM_DARK, TS, type GunStyle } from './data';
import { PAINTS, drawHat, drawPattern, treadColors, unpackLook } from './look';
import { LOBBY_RING, blocksNear, type GameMap } from './map';
import { F_BURN, F_CRUSH, F_DEAD, F_GOLD, F_GRIND, F_GUARD, F_ICE, F_NOGUN, F_POISON, F_SHIELD, F_SHOWER, F_SPRINT, F_STUN } from './sim';

export interface RTank { id: number; x: number; y: number; a: number; ta: number; hp: number; maxHp: number; lv: number; team: number; bits: number; count: number; name: string; gun: number; look: number; tier?: number }
export interface RBullet { x: number; y: number; vx: number; vy: number; r: number; team: number; owner: number; look: number }
/** Railgun lasers and lightning zaps, fading out. */
export interface Beam { x: number; y: number; x2: number; y2: number; team: number; owner: number; life: number; max: number; zap: boolean }
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; text?: string }

export interface View {
  map: GameMap; cam: { x: number; y: number }; tanks: RTank[]; bullets: RBullet[]; myId: number; time: number;
  particles: Particle[];
  beams?: Beam[];
  /** Shape Tracker (shop): arrows to the best shapes close by. */
  tracker?: boolean;
  /** How cracked the ground is, 0..1. */
  crack?: number;
  /** Names over the portals: [lobby, ffa, ffaHumans, blue, red, teamHumans]. */
  counts: number[];
}

/** World units across the shorter side of the screen. */
export const VIEW_SIZE = 680;
export const scaleFor = (W: number, H: number) => Math.min(W, H) / VIEW_SIZE;

/** Tim's page: in Team your bullets are your team's color; in 1 Player yours are blue to you and red to everyone else. */
export function colorOf(team: number, owner: number, myId: number) {
  const i = team >= 0 ? team : owner === myId ? 0 : 1;
  return [TEAM_COLORS[i], TEAM_DARK[i]];
}

// ---------- background ----------
const stars = Array.from({ length: 220 }, (_, i) => {
  const r = (n: number) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
  return { x: r(1), y: r(2), s: 0.5 + r(3) * 1.8, tw: r(4) * 6 };
});

function space(ctx: CanvasRenderingContext2D, W: number, H: number, cam: { x: number; y: number }, time: number) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0a0f2c'); g.addColorStop(1, '#1b1046');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (const s of stars) {
    const x = ((s.x * 2000 - cam.x * 0.15) % W + W) % W, y = ((s.y * 1400 - cam.y * 0.15) % H + H) % H;
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 2 + s.tw);
    ctx.fillStyle = '#fff';
    ctx.fillRect(x, y, s.s, s.s);
  }
  ctx.globalAlpha = 1;
  // a ringed planet far away
  const px = W * 0.82 - cam.x * 0.05, py = H * 0.22 - cam.y * 0.05;
  ctx.fillStyle = '#ff9f43';
  ctx.beginPath(); ctx.arc(px, py, 38, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,150,.7)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(px, py, 66, 16, -0.3, 0, Math.PI * 2); ctx.stroke();
}

// ---------- ground (Tim's page: "cooler ground") ----------
/** Tiles per ground chunk. */
const CH = 25;
const GROUND_COLORS = [
  ['#4f9a3f', '#58a646', '#47903a', '#5fae4c'], // meadow
  ['#dcb771', '#e4c07c', '#d4ae68', '#e9c886'], // desert
  ['#e4eef7', '#eef5fb', '#d6e4f0', '#f5f9fc'], // snow
  ['#3a3331', '#3e3634', '#373030', '#403836'], // volcano
  ['#2d2456', '#30275b', '#2a2252', '#33295f'], // crystal
  // under the ground (layers.ts)
  ['#ffa8d2', '#ffb3d9', '#fb9dca', '#ffbee0'], ['#a8ecd8', '#b4f2df', '#9de3cd', '#c0f6e6'], // Candy Cave: pink and mint icing
  ['#4fc05a', '#58ca63', '#46b451', '#61d26c'], ['#8a5bd6', '#9365de', '#8052cc', '#9b6fe4'], // Jelly Floor: lime and grape
  ['#8f95a6', '#989eae', '#868c9d', '#a0a6b5'], ['#5c6276', '#646a7e', '#555b6e', '#6b7185'], // Moon Cellar: dust and shadow
  ['#e8514a', '#ec5c55', '#e24740', '#ef6760'], ['#3f86e0', '#4a90e8', '#367cd6', '#569aee'], // Toy Box: red and blue blocks
  ['#2a1840', '#341f50', '#23123a', '#3c2560'], ['#40204a', '#4a2856', '#371a42', '#542e62'], // Disco Basement
  ['#e2ab2c', '#eab63a', '#d8a020', '#f0c04a'], ['#a86f1a', '#b27822', '#9d6614', '#bc822a'], // Gold Vault: coins and bricks
  ['#0c1430', '#0f1838', '#0a1029', '#121c40'], ['#14204a', '#182654', '#111b41', '#1c2c5e'], // The Glass Nothing
];
/** Plain colors for the minimap. */
const GROUND_MINI = [[86, 160, 70], [224, 190, 120], [228, 238, 247], [70, 58, 56], [56, 42, 104],
  [255, 168, 210], [168, 236, 216], [79, 192, 90], [138, 91, 214], [143, 149, 166], [92, 98, 118], [232, 81, 74], [63, 134, 224], [70, 34, 110], [100, 40, 110], [226, 171, 44], [168, 111, 26], [20, 32, 78], [34, 52, 110]];
const hash = (x: number, y: number, s: number) => {
  let n = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(s, 83492791);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const chunks = new Map<string, HTMLCanvasElement>();

function chunk(m: GameMap, cx: number, cy: number) {
  const key = `${m.seed}:${cx}:${cy}`;
  let c = chunks.get(key);
  if (c) { chunks.delete(key); chunks.set(key, c); return c; }
  c = document.createElement('canvas');
  const px = CH * TS;
  c.width = c.height = px;
  const g = c.getContext('2d')!;
  // every time around the layers, the colors shift
  const lap = m.depth > 0 ? Math.floor((m.depth - 1) / LAYERS.length) : 0;
  if (lap) g.filter = `hue-rotate(${(lap * 47) % 360}deg)`;
  const tx0 = cx * CH, ty0 = cy * CH;
  const gAt = (x: number, y: number) => m.ground[Math.max(0, Math.min(m.h - 1, y)) * m.w + Math.max(0, Math.min(m.w - 1, x))];
  // base colors, then soft blobs so the edges between grounds look natural
  for (let y = 0; y < CH; y++) for (let x = 0; x < CH; x++) {
    const tx = tx0 + x, ty = ty0 + y, k = gAt(tx, ty);
    g.fillStyle = GROUND_COLORS[k][Math.floor(hash(tx, ty, 1) * 4)];
    g.fillRect(x * TS, y * TS, TS, TS);
  }
  for (let y = -1; y <= CH; y++) for (let x = -1; x <= CH; x++) {
    const tx = tx0 + x, ty = ty0 + y, k = gAt(tx, ty);
    if (gAt(tx + 1, ty) === k && gAt(tx, ty + 1) === k && gAt(tx - 1, ty) === k && gAt(tx, ty - 1) === k) continue;
    g.fillStyle = GROUND_COLORS[k][Math.floor(hash(tx, ty, 2) * 4)];
    g.beginPath(); g.arc(x * TS + TS / 2 + (hash(tx, ty, 3) - 0.5) * 8, y * TS + TS / 2 + (hash(tx, ty, 4) - 0.5) * 8, TS * 0.78, 0, Math.PI * 2); g.fill();
  }
  // details
  for (let y = 0; y < CH; y++) for (let x = 0; x < CH; x++) {
    const tx = tx0 + x, ty = ty0 + y, k = gAt(tx, ty), r = hash(tx, ty, 5), X = x * TS + hash(tx, ty, 6) * TS, Y = y * TS + hash(tx, ty, 7) * TS;
    if (k === 0) {
      if (r < 0.35) { g.strokeStyle = 'rgba(30,80,25,.55)'; g.lineWidth = 1.5; g.beginPath(); for (let i = -1; i <= 1; i++) { g.moveTo(X + i * 3, Y + 3); g.lineTo(X + i * 4.5, Y - 4); } g.stroke(); }
      else if (r < 0.4) { g.fillStyle = ['#fff', '#ffe066', '#ff8fb1', '#a5d8ff'][Math.floor(r * 400) % 4]; for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.beginPath(); g.arc(X + Math.cos(a) * 2.6, Y + Math.sin(a) * 2.6, 1.8, 0, Math.PI * 2); g.fill(); } g.fillStyle = '#f5b700'; g.beginPath(); g.arc(X, Y, 1.5, 0, Math.PI * 2); g.fill(); }
      else if (r < 0.42) { g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(X + 2, Y + 3, 7, 5, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#8d9298'; g.beginPath(); g.ellipse(X, Y, 7, 5, 0.3, 0, Math.PI * 2); g.fill(); g.fillStyle = '#b0b5ba'; g.beginPath(); g.ellipse(X - 2, Y - 2, 3, 2, 0.3, 0, Math.PI * 2); g.fill(); }
    } else if (k === 1) {
      if (r < 0.3) { g.strokeStyle = 'rgba(160,120,50,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(X, Y + 10, 12, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
      else if (r < 0.36) { g.fillStyle = 'rgba(120,90,40,.5)'; g.beginPath(); g.arc(X, Y, 1.8, 0, Math.PI * 2); g.arc(X + 4, Y + 2, 1.3, 0, Math.PI * 2); g.fill(); }
      else if (r < 0.37) { // a little cactus
        g.fillStyle = 'rgba(0,0,0,.15)'; g.beginPath(); g.ellipse(X + 3, Y + 7, 6, 3, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#3f8f3a'; g.lineCap = 'round'; g.lineWidth = 5; g.beginPath(); g.moveTo(X, Y + 6); g.lineTo(X, Y - 8); g.moveTo(X, Y - 1); g.lineTo(X - 5, Y - 1); g.lineTo(X - 5, Y - 6); g.stroke(); g.lineCap = 'butt';
      }
    } else if (k === 2) {
      if (r < 0.25) { g.fillStyle = 'rgba(130,170,210,.25)'; g.beginPath(); g.ellipse(X, Y, 9, 4, r * 9, 0, Math.PI * 2); g.fill(); }
      else if (r < 0.34) { g.fillStyle = '#ffffff'; g.fillRect(X, Y, 2, 2); g.fillStyle = 'rgba(160,220,255,.9)'; g.fillRect(X + 5, Y + 3, 1.5, 1.5); }
      else if (r < 0.355) { // an ice crystal
        g.fillStyle = 'rgba(160,220,255,.8)'; g.strokeStyle = '#6cb4e4'; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(X, Y - 9); g.lineTo(X + 4, Y); g.lineTo(X, Y + 3); g.lineTo(X - 4, Y); g.closePath(); g.fill(); g.stroke();
      }
    } else if (k === 3) {
      if (r < 0.045) {
        // lava cracks
        let px2 = X, py2 = Y, a = r * 40;
        const pts: [number, number][] = [[px2, py2]];
        for (let i = 0; i < 4; i++) { a += (hash(tx, ty, 10 + i) - 0.5) * 1.6; px2 += Math.cos(a) * 9; py2 += Math.sin(a) * 9; pts.push([px2, py2]); }
        for (const [wd, col] of [[7, 'rgba(255,80,0,.25)'], [3.5, '#ff5a1a'], [1.4, '#ffd36b']] as const) {
          g.strokeStyle = col; g.lineWidth = wd; g.lineJoin = 'round'; g.lineCap = 'round';
          g.beginPath(); pts.forEach(([a1, b1], i) => (i ? g.lineTo(a1, b1) : g.moveTo(a1, b1))); g.stroke();
        }
        g.lineCap = 'butt';
      } else if (r < 0.1) { g.fillStyle = 'rgba(20,16,16,.6)'; g.beginPath(); g.arc(X, Y, 3 + r * 6, 0, Math.PI * 2); g.fill(); }
    } else if (k > 4) deco(g, k, r, X, Y, x * TS, y * TS, tx, ty);
    else {
      if (r < 0.5) { g.strokeStyle = 'rgba(150,120,255,.18)'; g.lineWidth = 1; g.strokeRect(x * TS + 0.5, y * TS + 0.5, TS - 1, TS - 1); }
      if (r < 0.025) {
        // a glowing crystal cluster
        const col = r < 0.0125 ? ['#7df9ff', '#1aa7c2'] : ['#ff7ef5', '#b02aa5'];
        g.fillStyle = `${col[0]}33`; g.beginPath(); g.arc(X, Y, 14, 0, Math.PI * 2); g.fill();
        for (let i = 0; i < 3; i++) {
          const a = -Math.PI / 2 + (i - 1) * 0.55, L = 9 + hash(tx, ty, 20 + i) * 7;
          g.fillStyle = col[0]; g.strokeStyle = col[1]; g.lineWidth = 1.2;
          g.beginPath(); g.moveTo(X + Math.cos(a + 1.4) * 3, Y + Math.sin(a + 1.4) * 3); g.lineTo(X + Math.cos(a) * L, Y + Math.sin(a) * L); g.lineTo(X + Math.cos(a - 1.4) * 3, Y + Math.sin(a - 1.4) * 3); g.closePath(); g.fill(); g.stroke();
        }
      } else if (r < 0.1) { g.fillStyle = 'rgba(200,180,255,.6)'; g.fillRect(X, Y, 1.5, 1.5); }
    }
  }
  chunks.set(key, c);
  while (chunks.size > 24) chunks.delete(chunks.keys().next().value!);
  return c;
}

/** What's lying around on the layers under the ground. */
function deco(g: CanvasRenderingContext2D, k: number, r: number, X: number, Y: number, x0: number, y0: number, tx: number, ty: number) {
  const dot = (x: number, y: number, s: number, col: string) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill(); };
  if (k === 5 || k === 6) { // sprinkles, and a lollipop now and then
    if (r < 0.5) { g.strokeStyle = ['#ff4d6d', '#ffd23f', '#4dabf7', '#fff', '#51cf66'][Math.floor(r * 10)]; g.lineWidth = 3; g.lineCap = 'round'; const a = r * 40; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a) * 6, Y + Math.sin(a) * 6); g.stroke(); g.lineCap = 'butt'; }
    else if (r < 0.515) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + 6, Y + 18); g.stroke(); dot(X, Y, 10, '#ff4d6d'); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 20; i++) g.lineTo(X + Math.cos(i * 0.6) * i * 0.45, Y + Math.sin(i * 0.6) * i * 0.45); g.stroke(); }
  } else if (k === 7 || k === 8) { // bubbles in the jelly
    if (r < 0.3) { dot(X, Y, 3 + r * 14, 'rgba(255,255,255,.16)'); dot(X - 1.5, Y - 1.5, 1 + r * 4, 'rgba(255,255,255,.4)'); }
  } else if (k === 9 || k === 10) { // craters
    if (r < 0.09) { const s = 5 + r * 90; dot(X, Y, s, 'rgba(20,24,40,.35)'); dot(X + 1.5, Y + 1.5, s * 0.8, 'rgba(255,255,255,.08)'); }
    else if (r < 0.2) dot(X, Y, 1.3, 'rgba(255,255,255,.5)');
  } else if (k === 11 || k === 12) { // building bricks with round knobs
    g.fillStyle = 'rgba(0,0,0,.16)'; g.beginPath(); g.arc(x0 + TS / 2 + 1, y0 + TS / 2 + 1.5, 5.5, 0, Math.PI * 2); g.fill();
    dot(x0 + TS / 2, y0 + TS / 2, 5, 'rgba(255,255,255,.2)');
    if (tx % 4 === 0) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x0, y0, 1.5, TS); }
    if (ty % 2 === 0) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x0, y0, TS, 1.5); }
  } else if (k === 13 || k === 14) { // a dance floor
    if (tx % 3 === 0) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x0, y0, 2, TS); }
    if (ty % 3 === 0) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x0, y0, TS, 2); }
  } else if (k === 15) { // coins everywhere
    if (r < 0.55) { dot(X + 1, Y + 2, 6, 'rgba(90,50,0,.35)'); dot(X, Y, 6, '#ffd84a'); g.strokeStyle = '#b8860b'; g.lineWidth = 1.4; g.beginPath(); g.arc(X, Y, 4, 0, Math.PI * 2); g.stroke(); }
    else if (r < 0.57) { g.fillStyle = ['#ff4d6d', '#4dd2ff', '#51e07a'][tx % 3]; g.beginPath(); g.moveTo(X, Y + 7); g.lineTo(X - 7, Y - 2); g.lineTo(X - 4, Y - 6); g.lineTo(X + 4, Y - 6); g.lineTo(X + 7, Y - 2); g.closePath(); g.fill(); }
  } else if (k === 16) { // gold bars
    g.strokeStyle = 'rgba(60,35,0,.35)'; g.lineWidth = 1.5; g.strokeRect(x0 + (ty % 2 ? 0 : TS / 2), y0, TS, TS);
  } else { // glass over the stars
    if (r < 0.25) dot(X, Y, 0.6 + r * 6, `rgba(${r < 0.1 ? '255,240,200' : '190,220,255'},.8)`);
    if (tx % 5 === 0) { g.fillStyle = 'rgba(120,240,255,.16)'; g.fillRect(x0, y0, 1.5, TS); }
    if (ty % 5 === 0) { g.fillStyle = 'rgba(120,240,255,.16)'; g.fillRect(x0, y0, TS, 1.5); }
  }
}

/** Dance floor lights: big squares that change color. */
function disco(ctx: CanvasRenderingContext2D, m: GameMap, x0: number, x1: number, y0: number, y1: number, time: number) {
  const beat = Math.floor(time * 2);
  for (let y = Math.floor(y0 / 3); y <= y1 / 3; y++) for (let x = Math.floor(x0 / 3); x <= x1 / 3; x++) {
    const k = m.ground[Math.min(m.h - 1, y * 3 + 1) * m.w + Math.min(m.w - 1, x * 3 + 1)], h = hash(x, y, 40 + beat);
    if ((k !== 13 && k !== 14) || h > 0.45) continue;
    ctx.fillStyle = `hsla(${Math.floor(h * 800)}, 95%, 60%, ${0.45 * (1 - ((time * 2) % 1) * 0.6)})`;
    ctx.fillRect(x * 3 * TS + 2, y * 3 * TS + 2, TS * 3 - 2, TS * 3 - 2);
  }
}

/** Cracks in the ground: more and longer the more it's been shot at, with the light of the next layer shining through. */
function cracks(ctx: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number, crack: number, depth: number, time: number) {
  const G = 6, glow = layerAt(depth + 1)!.glow, path = new Path2D();
  let any = false;
  for (let y = Math.floor(y0 / G) - 1; y <= y1 / G + 1; y++) for (let x = Math.floor(x0 / G) - 1; x <= x1 / G + 1; x++) {
    const born = hash(x, y, 60 + depth) * 0.9;
    if (crack < born) continue;
    any = true;
    const grow = Math.min(1, (crack - born) * 3 + 0.15);
    const X = (x + hash(x, y, 61)) * G * TS, Y = (y + hash(x, y, 62)) * G * TS;
    for (let arm = 0; arm < 3; arm++) {
      let a = hash(x, y, 63) * 6.3 + arm * 2.1, px = X, py = Y;
      path.moveTo(px, py);
      const n = Math.ceil(grow * 7);
      for (let i = 0; i < n; i++) {
        a += (hash(x * 7 + arm, y * 7 + i, 64) - 0.5) * 1.5;
        const L = 11 + hash(x + i, y + arm, 65) * 9;
        px += Math.cos(a) * L; py += Math.sin(a) * L;
        path.lineTo(px, py);
      }
    }
  }
  if (!any) return;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const pulse = 0.55 + Math.sin(time * (3 + crack * 9)) * 0.2;
  ctx.strokeStyle = `rgba(${glow}, ${crack * 0.5 * pulse})`; ctx.lineWidth = 5 + crack * 13; ctx.stroke(path);
  ctx.strokeStyle = 'rgba(12,8,16,.85)'; ctx.lineWidth = 2 + crack * 4; ctx.stroke(path);
  if (crack > 0.35) { ctx.strokeStyle = `rgba(${glow}, ${(crack - 0.35) * 1.4 * pulse + 0.1})`; ctx.lineWidth = 0.8 + crack * 1.8; ctx.stroke(path); }
  ctx.lineCap = 'butt';
}

/** Lava cracks and crystals glow on and off. */
function glowLayer(ctx: CanvasRenderingContext2D, m: GameMap, x0: number, x1: number, y0: number, y1: number, time: number) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = m.ground[y * m.w + x];
    if (k !== 3 && k !== 4) continue;
    const r = hash(x, y, 5);
    if (k === 3 ? r >= 0.045 : r >= 0.025) continue;
    const X = x * TS + hash(x, y, 6) * TS, Y = y * TS + hash(x, y, 7) * TS;
    const a = 0.5 + 0.5 * Math.sin(time * 2.2 + r * 60);
    ctx.fillStyle = k === 3 ? `rgba(255,110,20,${0.18 * a})` : r < 0.0125 ? `rgba(125,249,255,${0.22 * a})` : `rgba(255,126,245,${0.22 * a})`;
    ctx.beginPath(); ctx.arc(X + (k === 3 ? 10 : 0), Y + (k === 3 ? 6 : -4), k === 3 ? 22 : 18, 0, Math.PI * 2); ctx.fill();
  }
}

/** Walls: dark steel blocks with a glowing edge on top. */
function walls(ctx: CanvasRenderingContext2D, m: GameMap, x0: number, x1: number, y0: number, y1: number, time: number) {
  const wallAt = (x: number, y: number) => x >= 0 && y >= 0 && x < m.w && y < m.h && m.walls[y * m.w + x] === 1;
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (wallAt(x, y) && !wallAt(x, y + 1)) ctx.fillRect(x * TS + 3, (y + 1) * TS, TS, 8);
  ctx.fillStyle = '#1a1d25';
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (wallAt(x, y)) ctx.fillRect(x * TS - 2, y * TS - 2, TS + 4, TS + 4);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!wallAt(x, y)) continue;
    ctx.fillStyle = (x + y) % 2 ? '#4a5160' : '#454c5a';
    ctx.fillRect(x * TS, y * TS, TS, TS);
  }
  ctx.fillStyle = '#6b7488';
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (wallAt(x, y) && !wallAt(x, y - 1)) ctx.fillRect(x * TS, y * TS, TS, 4);
  // rivets
  ctx.fillStyle = '#2c313c';
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (wallAt(x, y) && (x + y) % 3 === 0) { ctx.fillRect(x * TS + 4, y * TS + 8, 2.5, 2.5); ctx.fillRect(x * TS + 13, y * TS + 8, 2.5, 2.5); }
  // a glowing strip along the outside edges
  const a = 0.55 + Math.sin(time * 2) * 0.2;
  ctx.strokeStyle = `rgba(${layerAt(m.depth)?.glow ?? '94, 242, 255'}, ${a})`; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!wallAt(x, y)) continue;
    if (!wallAt(x, y - 1)) { ctx.moveTo(x * TS, y * TS + 1); ctx.lineTo(x * TS + TS, y * TS + 1); }
    if (!wallAt(x, y + 1)) { ctx.moveTo(x * TS, y * TS + TS - 1); ctx.lineTo(x * TS + TS, y * TS + TS - 1); }
    if (!wallAt(x - 1, y)) { ctx.moveTo(x * TS + 1, y * TS); ctx.lineTo(x * TS + 1, y * TS + TS); }
    if (!wallAt(x + 1, y)) { ctx.moveTo(x * TS + TS - 1, y * TS); ctx.lineTo(x * TS + TS - 1, y * TS + TS); }
  }
  ctx.stroke();
}

// ---------- the main draw ----------
export function draw(ctx: CanvasRenderingContext2D, W: number, H: number, v: View) {
  const m = v.map, S = scaleFor(W, H), lobby = m.zone === LOBBY;
  if (lobby) space(ctx, W, H, v.cam, v.time);
  else { ctx.fillStyle = '#151a24'; ctx.fillRect(0, 0, W, H); }
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(S, S);
  ctx.translate(-v.cam.x, -v.cam.y);
  const hw = W / 2 / S, hh = H / 2 / S;
  const x0 = Math.max(0, Math.floor((v.cam.x - hw) / TS)), x1 = Math.min(m.w - 1, Math.ceil((v.cam.x + hw) / TS));
  const y0 = Math.max(0, Math.floor((v.cam.y - hh) / TS)), y1 = Math.min(m.h - 1, Math.ceil((v.cam.y + hh) / TS));

  // floor
  const wallAt = (x: number, y: number) => m.walls[y * m.w + x] === 1;
  if (lobby) {
    ctx.fillStyle = 'rgba(60, 50, 120, .55)';
    ctx.fillRect(0, 0, m.w * TS, m.h * TS);
    ctx.strokeStyle = 'rgba(160, 140, 255, .12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = x0; x <= x1 + 1; x++) { ctx.moveTo(x * TS, y0 * TS); ctx.lineTo(x * TS, (y1 + 1) * TS); }
    for (let y = y0; y <= y1 + 1; y++) { ctx.moveTo(x0 * TS, y * TS); ctx.lineTo((x1 + 1) * TS, y * TS); }
    ctx.stroke();
    ctx.fillStyle = '#1d1640';
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (wallAt(x, y)) ctx.fillRect(x * TS - 2, y * TS - 2, TS + 4, TS + 4);
    ctx.fillStyle = '#6c5ce7';
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (wallAt(x, y)) ctx.fillRect(x * TS, y * TS, TS, TS);
    ctx.fillStyle = '#a29bfe';
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (wallAt(x, y) && !(y > 0 && wallAt(x, y - 1))) ctx.fillRect(x * TS, y * TS, TS, 5);
  } else {
    // Tim's page: "cooler ground". Painted once per chunk and kept.
    const c0 = Math.floor(x0 / CH), c1 = Math.floor(x1 / CH), r0 = Math.floor(y0 / CH), r1 = Math.floor(y1 / CH);
    for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) ctx.drawImage(chunk(m, cx, cy), cx * CH * TS, cy * CH * TS, CH * TS, CH * TS);
    // glowing lava and crystals pulse
    glowLayer(ctx, m, x0, x1, y0, y1, v.time);
    if (m.depth) disco(ctx, m, x0, x1, y0, y1, v.time);
    if (v.crack) cracks(ctx, x0, x1, y0, y1, v.crack, m.depth, v.time);
    // a faint grid, so you can feel yourself moving
    ctx.strokeStyle = 'rgba(255,255,255,.05)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = Math.ceil(x0 / 5) * 5; x <= x1; x += 5) { ctx.moveTo(x * TS, y0 * TS); ctx.lineTo(x * TS, (y1 + 1) * TS); }
    for (let y = Math.ceil(y0 / 5) * 5; y <= y1; y += 5) { ctx.moveTo(x0 * TS, y * TS); ctx.lineTo((x1 + 1) * TS, y * TS); }
    ctx.stroke();
    walls(ctx, m, x0, x1, y0, y1, v.time);
  }

  // break blocks
  blocksNear(m, v.cam.x, v.cam.y, Math.max(hw, hh) + 60, (i) => {
    const x = m.bx[i], y = m.by[i];
    if (Math.abs(x - v.cam.x) > hw + 30 || Math.abs(y - v.cam.y) > hh + 30) return;
    shape(ctx, x, y, m.bk[i], m.bhp[i], v.time + i);
  });

  if (lobby) ring(ctx);
  if (lobby) for (const p of m.portals) portal(ctx, p.x, p.y, p.r, p.color, p.label, v.time, portalNote(p.k, v.counts));

  // bullets
  for (const b of v.bullets) bullet(ctx, b, v.myId, v.time);
  for (const b of v.beams ?? []) beam(ctx, b, v.myId, v.time);

  // tanks (the dead ones show as a scorch mark)
  for (const t of v.tanks) if (t.bits & F_DEAD) scorch(ctx, t.x, t.y);
  for (const t of v.tanks) if (!(t.bits & F_DEAD)) {
    // in space everyone shows their own paint (Customize); in battles the body keeps the team color
    const lk = unpackLook(t.look), paint = PAINTS[lk.paint];
    const [c, d] = lobby ? [paint.c, paint.d] : colorOf(t.team, t.id, v.myId);
    tank(ctx, t, c, d, v.time);
    label(ctx, t, t.id === v.myId, lobby);
  }

  // particles
  for (const p of v.particles) {
    const a = Math.max(0, p.life / p.max);
    ctx.globalAlpha = a;
    if (p.text) {
      ctx.font = `900 ${p.size}px ui-rounded, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.6)';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  if (v.tracker && !lobby) trackerArrows(ctx, v, hw, hh);
  ctx.restore();
}

/** Shape Tracker: arrows at the edge of the screen pointing to the best shapes near you (more sides first). */
function trackerArrows(ctx: CanvasRenderingContext2D, v: View, hw: number, hh: number) {
  const m = v.map, me = v.tanks.find((t) => t.id === v.myId);
  if (!me) return;
  const found: { i: number; score: number; d: number }[] = [];
  blocksNear(m, me.x, me.y, 1600, (i) => {
    const d = Math.hypot(m.bx[i] - me.x, m.by[i] - me.y);
    if (d > 1600 || (Math.abs(m.bx[i] - v.cam.x) < hw - 20 && Math.abs(m.by[i] - v.cam.y) < hh - 20)) return;
    found.push({ i, d, score: SHAPES[m.bk[i]].xp / (1 + d / 400) });
  });
  found.sort((a, b) => b.score - a.score);
  for (const f of found.slice(0, 3)) {
    const k = SHAPES[m.bk[f.i]], ang = Math.atan2(m.by[f.i] - v.cam.y, m.bx[f.i] - v.cam.x);
    const c = Math.cos(ang), s = Math.sin(ang);
    const t = Math.min((hw - 34) / Math.abs(c || 1e-6), (hh - 34) / Math.abs(s || 1e-6));
    const x = v.cam.x + c * t, y = v.cam.y + s * t;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = k.color; ctx.strokeStyle = k.dark; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-8, -12); ctx.lineTo(-3, 0); ctx.lineTo(-8, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.font = '900 12px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)';
    const label = `${k.sides} · ${Math.round(f.d / TS)}m`;
    ctx.strokeText(label, x - c * 26, y - s * 26 + 4);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, x - c * 26, y - s * 26 + 4);
  }
}

function beam(ctx: CanvasRenderingContext2D, b: Beam, myId: number, time: number) {
  const [c] = colorOf(b.team, b.owner, myId), a = Math.max(0, b.life / b.max);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.lineCap = 'round';
  if (b.zap) {
    // a jagged lightning bolt
    const n = 7, dx = b.x2 - b.x, dy = b.y2 - b.y, len = Math.hypot(dx, dy) || 1, px = -dy / len, py = dx / len;
    const pts: [number, number][] = [[b.x, b.y]];
    for (let i = 1; i < n; i++) { const j = Math.sin(i * 12.9 + time * 40) * 12; pts.push([b.x + (dx * i) / n + px * j, b.y + (dy * i) / n + py * j]); }
    pts.push([b.x2, b.y2]);
    for (const [w, col] of [[7, 'rgba(255,240,120,.5)'], [2.5, '#fffbe0']] as const) {
      ctx.strokeStyle = col; ctx.lineWidth = w;
      ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    }
  } else {
    // Tim's sketch: the railgun's laser, a straight beam from the gun
    for (const [w, col] of [[18 * a + 4, c], [8, '#7ff6ff'], [3, '#ffffff']] as const) {
      ctx.globalAlpha = a * (w > 10 ? 0.35 : 1);
      ctx.strokeStyle = col; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    }
    ctx.globalAlpha = a;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(b.x2, b.y2, 6 + 6 * a, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function portalNote(k: string, c: number[]) {
  if (!c.length) return '';
  if (k === 'ffa') return `${c[1]} tanks · ${c[2]} people`;
  if (k === 'team') return `${c[3] + c[4]} tanks · ${c[5]} people`;
  if (k === 'blue') return `${c[3]} tanks`;
  if (k === 'red') return `${c[4]} tanks`;
  if (k === 'shop') return 'Spend diamonds';
  return '';
}

function portal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, text: string, time: number, note: string) {
  ctx.save();
  ctx.translate(x, y);
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, r * 1.3);
  g.addColorStop(0, '#fff'); g.addColorStop(0.35, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.globalAlpha = 0.8 + Math.sin(time * 3) * 0.1;
  ctx.beginPath(); ctx.arc(0, 0, r * 1.3, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 4;
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = i % 2 ? '#fff' : color;
    ctx.beginPath();
    const s = time * (1.5 + i * 0.7) * (i % 2 ? -1 : 1);
    ctx.arc(0, 0, r * (0.55 + i * 0.2), s, s + Math.PI * 1.2);
    ctx.stroke();
  }
  ctx.font = '900 20px ui-rounded, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,10,40,.85)';
  ctx.strokeText(text, 0, -r - 14);
  ctx.fillStyle = '#fff';
  ctx.fillText(text, 0, -r - 14);
  if (note) {
    ctx.font = '700 12px ui-rounded, system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeText(note, 0, r + 22);
    ctx.fillStyle = '#d6d0ff';
    ctx.fillText(note, 0, r + 22);
  }
  ctx.restore();
}

/** Tim's page: XP comes from triangles, squares, pentagons… up to 20 sides, each its own color. */
export function polygon(ctx: CanvasRenderingContext2D, n: number, r: number, rot: number) {
  ctx.beginPath();
  for (let i = 0; i < n; i++) { const a = rot + (i * Math.PI * 2) / n - Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  ctx.closePath();
}

function shape(ctx: CanvasRenderingContext2D, x: number, y: number, kind: number, hp: number, time: number) {
  const k = SHAPES[kind], r = k.size / 2;
  ctx.save();
  ctx.translate(x, y);
  const rot = time * (0.25 + (kind % 3) * 0.08) * (kind % 2 ? -1 : 1);
  ctx.fillStyle = 'rgba(0,0,0,.15)';
  ctx.save(); ctx.translate(3, 4); polygon(ctx, k.sides, r, rot); ctx.fill(); ctx.restore();
  polygon(ctx, k.sides, r, rot);
  ctx.fillStyle = k.color; ctx.fill();
  ctx.strokeStyle = k.dark; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
  // a shine, and the number of sides on the big ones
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  polygon(ctx, k.sides, r * 0.45, rot); ctx.fill();
  if (k.sides >= 7) {
    ctx.font = `900 ${Math.round(r * 0.7)}px ui-rounded, system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = k.dark;
    ctx.fillText(String(k.sides), 0, 1);
    ctx.textBaseline = 'alphabetic';
  }
  if (hp < k.hp) {
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(-r, r + 5, r * 2, 4);
    ctx.fillStyle = '#7ddc6a'; ctx.fillRect(-r, r + 5, r * 2 * Math.max(0, hp / k.hp), 4);
  }
  ctx.restore();
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke: string) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke();
}

function bullet(ctx: CanvasRenderingContext2D, b: RBullet, myId: number, time: number) {
  const [c, d] = colorOf(b.team, b.owner, myId), r = Math.max(1.3, b.r);
  const look = SHOTS[b.look] ?? 'ball';
  const sp = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / sp, uy = b.vy / sp;
  const ang = Math.atan2(b.vy, b.vx);
  const flick = (k: number) => Math.sin(time * 37 + b.x * 0.13 + k * 2.1);
  ctx.save();
  switch (look) {
    case 'ember': {
      ctx.translate(b.x, b.y);
      const f = 0.7 + flick(1) * 0.3;
      ctx.fillStyle = 'rgba(255,90,20,.35)'; ctx.beginPath(); ctx.arc(0, 0, r * 1.6 * f, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff7a1a'; ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.45 * f, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'fire': case 'meteor': {
      // Tim's sketch: fire is a flame with streaks trailing behind it, not a ball
      ctx.translate(b.x, b.y);
      ctx.rotate(ang);
      ctx.scale(1.3, 1.3);
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const off = (i - 1.5) * r * 0.55, len = r * (3.2 + flick(i) * 0.8);
        ctx.strokeStyle = i % 2 ? 'rgba(255,90,20,.75)' : 'rgba(255,190,40,.8)';
        ctx.lineWidth = r * 0.5;
        ctx.beginPath(); ctx.moveTo(-r * 0.4, off * 0.6); ctx.quadraticCurveTo(-len * 0.5, off + flick(i + 3) * r * 0.4, -len, off * 1.2); ctx.stroke();
      }
      ctx.fillStyle = '#ff4b1a';
      ctx.beginPath(); ctx.moveTo(r * 1.5, 0); ctx.quadraticCurveTo(r * 0.2, -r * 1.3, -r * 1.2, -r * 0.2 * flick(1)); ctx.quadraticCurveTo(r * 0.2, r * 1.3, r * 1.5, 0); ctx.fill();
      ctx.fillStyle = '#ffb21a';
      ctx.beginPath(); ctx.moveTo(r * 1.2, 0); ctx.quadraticCurveTo(r * 0.2, -r * 0.8, -r * 0.6, 0); ctx.quadraticCurveTo(r * 0.2, r * 0.8, r * 1.2, 0); ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath(); ctx.ellipse(r * 0.5, 0, r * 0.45, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      if (look === 'meteor') { ctx.fillStyle = '#5d4037'; ctx.beginPath(); ctx.arc(r * 0.4, 0, r * 0.7, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'ice': {
      // Tim's sketch: an ice shard with a snowflake, and frost trailing behind
      ctx.translate(b.x, b.y);
      ctx.strokeStyle = 'rgba(110,205,255,.65)'; ctx.lineWidth = r * 0.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-ux * r * 4, -uy * r * 4); ctx.stroke();
      for (let i = 1; i <= 3; i++) { ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(-ux * r * i * 1.4 + flick(i) * r * 0.6 - 1, -uy * r * i * 1.4 + flick(i + 2) * r * 0.6 - 1, 2.5, 2.5); }
      ctx.rotate(ang);
      ctx.fillStyle = '#d4f7ff'; ctx.strokeStyle = '#4fc3f7'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(r * 1.8, 0); ctx.lineTo(0, -r * 0.8); ctx.lineTo(-r * 1.1, 0); ctx.lineTo(0, r * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.rotate(time * 3);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; ctx.moveTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9); ctx.lineTo(-Math.cos(a) * r * 0.9, -Math.sin(a) * r * 0.9); }
      ctx.stroke();
      break;
    }
    case 'poison': case 'acid': {
      const g = look === 'poison' ? ['#9cff57', '#3d8c00'] : ['#e6ff3d', '#7a8f00'];
      ctx.translate(b.x, b.y);
      for (let i = 1; i <= 3; i++) { ctx.fillStyle = `rgba(120,220,60,${0.5 - i * 0.12})`; ctx.beginPath(); ctx.arc(-ux * r * i * 1.3, -uy * r * i * 1.3, r * (0.7 - i * 0.12), 0, Math.PI * 2); ctx.fill(); }
      ctx.rotate(ang);
      ctx.fillStyle = g[0]; ctx.strokeStyle = g[1]; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(r * 1.4, 0); ctx.quadraticCurveTo(0, -r * 1.2, -r, 0); ctx.quadraticCurveTo(0, r * 1.2, r * 1.4, 0); ctx.fill(); ctx.stroke();
      break;
    }
    case 'spark': {
      ctx.translate(b.x, b.y);
      ctx.strokeStyle = '#fff36b'; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) { const a = time * 20 + i * 1.3; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 1.8, Math.sin(a) * r * 1.8); }
      ctx.stroke();
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fffbe0'; ctx.beginPath(); ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'rocket': {
      ctx.translate(b.x, b.y); ctx.rotate(ang);
      ctx.fillStyle = `rgba(255,${150 + flick(1) * 60},40,.85)`;
      ctx.beginPath(); ctx.moveTo(-r * 1.2, -r * 0.4); ctx.lineTo(-r * (2.6 + flick(2)), 0); ctx.lineTo(-r * 1.2, r * 0.4); ctx.fill();
      ctx.fillStyle = '#eceff1'; ctx.strokeStyle = d; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(-r * 1.2, -r * 0.5, r * 2, r, r * 0.3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(r * 0.8, -r * 0.5); ctx.lineTo(r * 1.6, 0); ctx.lineTo(r * 0.8, r * 0.5); ctx.fill();
      break;
    }
    case 'bomb': case 'mine': {
      ctx.translate(b.x, b.y);
      ctx.fillStyle = look === 'mine' ? '#30336b' : '#37474f'; ctx.strokeStyle = c; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const blink = Math.sin(time * 10) > 0;
      ctx.fillStyle = blink ? '#ff5252' : '#ffeb3b';
      ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'bubble': {
      ctx.translate(b.x, b.y);
      ctx.fillStyle = 'rgba(160,240,255,.25)'; ctx.strokeStyle = c; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.35, r * 0.22, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'star': case 'saw': {
      ctx.translate(b.x, b.y); ctx.rotate(time * 14);
      const n = look === 'saw' ? 10 : 5;
      ctx.beginPath();
      for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n, rr = i % 2 ? r * 0.55 : r * 1.25; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath();
      ctx.fillStyle = look === 'saw' ? '#cfd8dc' : c; ctx.strokeStyle = d; ctx.lineWidth = 2; ctx.fill(); ctx.stroke();
      break;
    }
    case 'needle': {
      ctx.translate(b.x, b.y); ctx.rotate(ang);
      ctx.strokeStyle = c; ctx.lineWidth = Math.max(2, r); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-r * 4, 0); ctx.lineTo(r * 2, 0); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-r * 2, 0); ctx.lineTo(r * 2, 0); ctx.stroke();
      break;
    }
    case 'plasma': case 'ghost': {
      ctx.translate(b.x, b.y);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.8);
      g.addColorStop(0, '#fff'); g.addColorStop(0.4, look === 'ghost' ? 'rgba(220,230,255,.8)' : '#e056fd'); g.addColorStop(1, 'rgba(190,46,221,0)');
      ctx.globalAlpha = look === 'ghost' ? 0.6 : 1;
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      break;
    }
    case 'leaf': case 'heart': {
      ctx.translate(b.x, b.y); ctx.rotate(ang);
      ctx.fillStyle = look === 'leaf' ? '#4caf50' : '#ff4d6d'; ctx.strokeStyle = c; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(r * 1.4, 0); ctx.quadraticCurveTo(0, -r * 1.3, -r * 1.2, 0); ctx.quadraticCurveTo(0, r * 1.3, r * 1.4, 0); ctx.fill(); ctx.stroke();
      break;
    }
    case 'boomerang': {
      ctx.translate(b.x, b.y); ctx.rotate(time * 16);
      ctx.strokeStyle = '#e67e22'; ctx.lineWidth = r * 0.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-r * 1.4, -r); ctx.lineTo(0, 0); ctx.lineTo(-r * 1.4, r); ctx.stroke();
      break;
    }
    case 'seek': {
      ctx.strokeStyle = c; ctx.globalAlpha = 0.35; ctx.lineWidth = r * 1.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - ux * r * 5, b.y - uy * r * 5); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = c; ctx.strokeStyle = d; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      break;
    }
    default: {
      ctx.fillStyle = c; ctx.strokeStyle = d; ctx.lineWidth = look === 'crush' ? 3 : 2;
      ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (look === 'crush') {
        ctx.fillStyle = d;
        for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.5; ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * r * 0.45, b.y + Math.sin(a) * r * 0.45, r * 0.16, 0, Math.PI * 2); ctx.fill(); }
      } else {
        ctx.fillStyle = 'rgba(255,255,255,.65)';
        ctx.beginPath(); ctx.arc(b.x - r * 0.3, b.y - r * 0.3, r * 0.3, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
}

function scorch(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = 'rgba(40,30,20,.35)';
  ctx.beginPath(); ctx.arc(x, y, TANK_R * 1.1, 0, Math.PI * 2); ctx.fill();
}

const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f))));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
};

/** Tim's page: "your tank should look very epic". An armored hull on big treads with glowing light strips, an
 *  angled turret with a visor, exhaust flames when you sprint, and spinning blades with Grinder. */
export function tank(ctx: CanvasRenderingContext2D, t: RTank, color: string, dark: string, time: number) {
  const R = TANK_R;
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.scale(1.12, 1.12);
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(4, 7, R * 1.3, R * 1.1, 0, 0, Math.PI * 2); ctx.fill();
  const lk = unpackLook(t.look), paint = PAINTS[lk.paint];
  ctx.save();
  ctx.rotate(t.a);
  if (t.bits & F_SPRINT) exhaust(ctx, time, t.id, 1);
  hull(ctx, t, color, dark, time, true);
  ctx.restore();
  if (t.bits & F_GRIND) blades(ctx, time, t.id);
  ctx.save();
  ctx.rotate(t.ta);
  turret(ctx, t, color, dark, time);
  ctx.restore();
  drawHat(ctx, lk.hat, R, paint.c, time + t.id);
  effects(ctx, t, time);
  ctx.restore();
}

/** Flames out of the exhaust pipes (sprinting). */
function exhaust(ctx: CanvasRenderingContext2D, time: number, seed: number, k: number) {
  const R = TANK_R;
  for (const s of [-1, 1]) {
    const f = Math.sin(time * 40 + s * 3 + seed) * 0.25;
    const len = R * (1.3 + f) * k;
    const g = ctx.createLinearGradient(-R, 0, -R - len, 0);
    g.addColorStop(0, '#fff6c8'); g.addColorStop(0.3, '#ffb21a'); g.addColorStop(0.7, 'rgba(255,70,20,.7)'); g.addColorStop(1, 'rgba(255,40,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-R * 0.95, s * R * 0.38 - R * 0.16); ctx.quadraticCurveTo(-R - len * 0.6, s * R * 0.38 - R * 0.22, -R - len, s * R * 0.38);
    ctx.quadraticCurveTo(-R - len * 0.6, s * R * 0.38 + R * 0.22, -R * 0.95, s * R * 0.38 + R * 0.16); ctx.fill();
  }
}

/** The bottom part: treads, side armor and the hull, pointing right. */
export function hull(ctx: CanvasRenderingContext2D, t: RTank, color: string, dark: string, time: number, pattern: boolean) {
  const R = TANK_R;
  const lk = unpackLook(t.look), paint = PAINTS[lk.paint];
  const tr = treadColors(lk.tread, time);
  const roll = ((t.x + t.y) * 0.5) % 6;
  // treads with wheels
  for (const side of [-1, 1]) {
    const y = side * R * 0.8;
    ctx.fillStyle = tr.d;
    ctx.beginPath(); ctx.roundRect(-R * 1.15, y - R * 0.33, R * 2.3, R * 0.66, R * 0.3); ctx.fill();
    ctx.fillStyle = tr.c;
    ctx.beginPath(); ctx.roundRect(-R * 1.1, y - R * 0.28, R * 2.2, R * 0.56, R * 0.26); ctx.fill();
    ctx.strokeStyle = tr.l; ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let x = -R * 1.02 + roll; x < R * 1.02; x += 6) { ctx.moveTo(x, y - R * 0.27); ctx.lineTo(x, y + R * 0.27); }
    ctx.stroke();
    ctx.fillStyle = '#23252b'; ctx.strokeStyle = '#6b707a'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-R * 0.72 + i * R * 0.48, y, R * 0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  }
  // the hull: angled armor plates
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(R * 1.08, -R * 0.42); ctx.lineTo(R * 0.78, -R * 0.66); ctx.lineTo(-R * 0.88, -R * 0.66); ctx.lineTo(-R * 1.02, -R * 0.5);
    ctx.lineTo(-R * 1.02, R * 0.5); ctx.lineTo(-R * 0.88, R * 0.66); ctx.lineTo(R * 0.78, R * 0.66); ctx.lineTo(R * 1.08, R * 0.42);
    ctx.closePath();
  };
  const g = ctx.createLinearGradient(0, -R * 0.66, 0, R * 0.66);
  g.addColorStop(0, shade(color, 0.35)); g.addColorStop(0.45, color); g.addColorStop(1, shade(color, -0.35));
  ctx.fillStyle = g; body(); ctx.fill();
  if (pattern && lk.pattern) {
    const same = paint.c.toLowerCase() === color.toLowerCase();
    ctx.save(); body(); ctx.clip();
    ctx.globalAlpha = 0.75;
    drawPattern(ctx, lk.pattern, R, same ? shade(color, 0.45) : paint.c, same ? shade(color, -0.3) : paint.d, t.id);
    ctx.restore();
  }
  ctx.strokeStyle = shade(dark, -0.35); ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; body(); ctx.stroke();
  // front armor and engine deck
  ctx.fillStyle = shade(color, 0.18);
  ctx.beginPath(); ctx.moveTo(R * 1.08, -R * 0.42); ctx.lineTo(R * 0.6, -R * 0.42); ctx.lineTo(R * 0.6, R * 0.42); ctx.lineTo(R * 1.08, R * 0.42); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = 'rgba(10,12,18,.55)';
  ctx.beginPath(); ctx.roundRect(-R * 0.95, -R * 0.36, R * 0.38, R * 0.72, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 1;
  ctx.beginPath(); for (let i = 0; i < 4; i++) { const y = -R * 0.28 + i * R * 0.19; ctx.moveTo(-R * 0.9, y); ctx.lineTo(-R * 0.62, y); } ctx.stroke();
  // exhaust pipes
  const hot = t.bits & F_SPRINT;
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#2a2c33'; ctx.beginPath(); ctx.arc(-R * 1.0, s * R * 0.38, R * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hot ? '#ffcf4a' : '#5a3a2a'; ctx.beginPath(); ctx.arc(-R * 1.0, s * R * 0.38, R * 0.07, 0, Math.PI * 2); ctx.fill();
  }
  // glowing light strips
  const glow = shade(color, 0.6);
  for (const s of [-1, 1]) {
    ctx.strokeStyle = glow; ctx.globalAlpha = 0.35; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-R * 0.5, s * R * 0.56); ctx.lineTo(R * 0.7, s * R * 0.56); ctx.stroke();
    ctx.globalAlpha = 1; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-R * 0.5, s * R * 0.56); ctx.lineTo(R * 0.7, s * R * 0.56); ctx.stroke();
  }
  // headlights
  ctx.fillStyle = '#fffbe0';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(R * 0.98, s * R * 0.3, R * 0.07, 0, Math.PI * 2); ctx.fill(); }
  // rivets
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  for (const [x, y] of [[-0.45, -0.5], [0.1, -0.5], [-0.45, 0.5], [0.1, 0.5]]) { ctx.beginPath(); ctx.arc(R * x, R * y, 1.3, 0, Math.PI * 2); ctx.fill(); }
  if (t.bits & F_GOLD) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; body(); ctx.stroke(); }
}

/** Grinder: a ring of spinning saw teeth around the tank. */
function blades(ctx: CanvasRenderingContext2D, time: number, seed: number) {
  const R = TANK_R;
  ctx.save();
  ctx.rotate(time * 9 + seed);
  const n = 14;
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n, rr = i % 2 ? R * 1.18 : R * 1.5; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath();
  ctx.arc(0, 0, R * 1.08, 0, Math.PI * 2, true);
  ctx.fillStyle = '#c9d1d9'; ctx.fill('evenodd');
  ctx.strokeStyle = '#4b535c'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, 0, R * 1.25, 0.2, 1.2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, R * 1.25, 2.3, 3.3); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, R * 1.25, 4.4, 5.4); ctx.stroke();
  ctx.restore();
}

/** The top part: the guns, then the turret with its glowing visor, pointing right. */
export function turret(ctx: CanvasRenderingContext2D, t: RTank, color: string, dark: string, time: number) {
  const R = TANK_R;
  const sup = t.gun ? SUPERS[t.gun - 1] : undefined;
  const style: GunStyle = sup?.gun ?? (t.bits & F_SHOWER ? 'sprinkler' : t.bits & F_CRUSH ? 'stubby' : 'basic');
  const tier = Math.min(5, t.tier ?? 0);
  if (!(t.bits & F_NOGUN)) {
    const n = Math.min(5, Math.max(1, t.count));
    const grow = 1 + tier * 0.06;
    for (let i = 0; i < n; i++) {
      ctx.save();
      ctx.rotate((i - (n - 1) / 2) * 0.3);
      ctx.scale(grow, 1 + tier * 0.03);
      gun(ctx, style, sup?.color ?? '#6d727c', time, t.id);
      ctx.restore();
    }
  }
  // turret: an angled octagon
  const oct = (r: number) => { ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = (i + 0.5) * (Math.PI / 4); ctx.lineTo(Math.cos(a) * r * (i === 0 || i === 7 ? 1.12 : 1), Math.sin(a) * r); } ctx.closePath(); };
  const g = ctx.createRadialGradient(-R * 0.15, -R * 0.2, R * 0.1, 0, 0, R * 0.7);
  g.addColorStop(0, shade(color, 0.3)); g.addColorStop(1, shade(color, -0.3));
  ctx.fillStyle = g; oct(R * 0.62); ctx.fill();
  ctx.strokeStyle = shade(dark, -0.35); ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1.2; oct(R * 0.44); ctx.stroke();
  if (t.bits & F_NOGUN) {
    // Grinder with the gun ripped off: a spiky crown instead
    ctx.fillStyle = '#c9d1d9'; ctx.strokeStyle = '#4b535c'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 + time * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a - 0.25) * R * 0.5, Math.sin(a - 0.25) * R * 0.5); ctx.lineTo(Math.cos(a) * R * 0.85, Math.sin(a) * R * 0.85); ctx.lineTo(Math.cos(a + 0.25) * R * 0.5, Math.sin(a + 0.25) * R * 0.5); ctx.fill(); ctx.stroke(); }
  }
  // hatch
  ctx.fillStyle = shade(color, -0.15); ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(-R * 0.18, 0, R * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-R * 0.32, 0); ctx.lineTo(-R * 0.04, 0); ctx.stroke();
  // the visor: a glowing slit at the front
  const pulse = 0.75 + Math.sin(time * 4 + t.id) * 0.25;
  ctx.strokeStyle = `rgba(120, 240, 255, ${0.35 * pulse})`; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, R * 0.46, -0.55, 0.55); ctx.stroke();
  ctx.strokeStyle = '#d8fbff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, R * 0.46, -0.5, 0.5); ctx.stroke();
  ctx.lineCap = 'butt';
  // antenna with a blinking light
  ctx.strokeStyle = '#2a2c33'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-R * 0.35, R * 0.32); ctx.lineTo(-R * 0.95, R * 0.55); ctx.stroke();
  if (Math.sin(time * 5 + t.id) > 0) { ctx.fillStyle = '#ff4d4d'; ctx.beginPath(); ctx.arc(-R * 0.95, R * 0.55, 2.2, 0, Math.PI * 2); ctx.fill(); }
  // Normal mode: a gold chevron for every power-up
  if (tier) {
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1.8;
    for (let i = 0; i < tier; i++) { const x = -R * 0.42 - i * 3.2; ctx.beginPath(); ctx.moveTo(x - 2, -R * 0.18); ctx.lineTo(x + 1, 0); ctx.lineTo(x - 2, R * 0.18); ctx.stroke(); }
  }
}

function effects(ctx: CanvasRenderingContext2D, t: RTank, time: number) {
  const R = TANK_R;
  if (t.bits & F_ICE) {
    ctx.fillStyle = 'rgba(150, 225, 255, .35)'; ctx.strokeStyle = 'rgba(220, 250, 255, .9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, R * 1.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if (t.bits & F_POISON) {
    for (let i = 0; i < 4; i++) {
      const a = time * 2 + i * 1.7, k = (time * 30 + i * 9) % 16;
      ctx.fillStyle = 'rgba(130,230,60,.75)';
      ctx.beginPath(); ctx.arc(Math.cos(a) * R * 0.6, Math.sin(a * 1.3) * R * 0.5 - k, 5 - k / 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (t.bits & F_STUN) {
    ctx.fillStyle = '#fff200'; ctx.font = '900 14px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) { const a = time * 5 + (i * Math.PI * 2) / 3; ctx.fillText('★', Math.cos(a) * R * 0.9, -R * 0.9 + Math.sin(a) * R * 0.3); }
  }
  if (t.bits & F_GUARD) {
    ctx.strokeStyle = 'rgba(72, 219, 251, .5)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(0, 0, R * 1.5, time, time + Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  if (t.bits & F_BURN) {
    for (let i = 0; i < 4; i++) {
      const a = time * 3 + i * 1.7, fx = Math.cos(a) * R * 0.6, fy = Math.sin(a * 1.3) * R * 0.5 - ((time * 40 + i * 9) % 16);
      ctx.fillStyle = i % 2 ? 'rgba(255,170,30,.85)' : 'rgba(255,80,20,.8)';
      ctx.beginPath(); ctx.arc(fx, fy, 5 - ((time * 40 + i * 9) % 16) / 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (t.bits & F_SHIELD) {
    ctx.strokeStyle = 'rgba(120, 220, 255, .55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, R * 1.35, 0, Math.PI * 2); ctx.stroke();
  }
}

/** One barrel, drawn pointing right from the middle of the tank. */
function gun(ctx: CanvasRenderingContext2D, style: GunStyle, accent: string, time: number, seed: number) {
  const R = TANK_R;
  const body = '#9aa0aa', line = '#3d4048';
  ctx.lineWidth = 2.5; ctx.strokeStyle = line; ctx.fillStyle = body;
  const barrel = (w: number, l: number, fill = body) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(0, -w / 2, l, w, 3); ctx.fill(); ctx.stroke(); };
  const tip = (w: number, l: number) => { ctx.fillStyle = accent; ctx.beginPath(); ctx.roundRect(l - 6, -w / 2 - 1.5, 7, w + 3, 2); ctx.fill(); ctx.stroke(); };
  switch (style) {
    case 'flame': {
      // Tim's sketch: a barrel made of rings with a flame burst at the end
      for (let i = 0; i < 3; i++) { ctx.fillStyle = i % 2 ? '#b0b5bd' : '#8a9099'; ctx.beginPath(); ctx.ellipse(R * (0.55 + i * 0.32), 0, R * 0.2, R * 0.27, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      const f = Math.sin(time * 25 + seed) * 0.15;
      ctx.fillStyle = '#ff5a1a';
      ctx.beginPath(); ctx.moveTo(R * 1.35, -R * 0.35);
      for (let i = 0; i <= 6; i++) { const a = -0.9 + (i / 6) * 1.8; const rr = R * (i % 2 ? 0.45 : 0.75 + f); ctx.lineTo(R * 1.35 + Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(R * 1.5, 0, R * 0.2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'ice': {
      barrel(R * 0.46, R * 1.4, '#cdefff');
      ctx.fillStyle = '#e6fbff'; ctx.strokeStyle = '#4fc3f7'; ctx.lineWidth = 2;
      for (const [x, s] of [[0.6, -1], [0.95, 1], [1.25, -1]] as const) { ctx.beginPath(); ctx.moveTo(R * x - 4, s * R * 0.2); ctx.lineTo(R * x, s * R * 0.55); ctx.lineTo(R * x + 4, s * R * 0.2); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(R * 1.4, -R * 0.3); ctx.lineTo(R * 1.8, 0); ctx.lineTo(R * 1.4, R * 0.3); ctx.fill(); ctx.stroke();
      break;
    }
    case 'radar': {
      barrel(R * 0.4, R * 1.3); tip(R * 0.4, R * 1.3);
      ctx.strokeStyle = accent; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(R * 1.55, 0, R * 0.45, Math.PI * 0.6, Math.PI * 1.4); ctx.stroke();
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(R * 1.3, 0, 3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'sprinkler': {
      barrel(R * 0.3, R * 1.4);
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(R * 1.45, 0, R * 0.28, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(R * 1.6, i * R * 0.13, 1.6, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'stubby': barrel(R * 0.72, R * 1.25); tip(R * 0.72, R * 1.25); break;
    case 'rail': {
      // two long rails with a glowing core between them
      for (const s of [-1, 1]) { ctx.fillStyle = '#5f6670'; ctx.beginPath(); ctx.roundRect(R * 0.2, s * R * 0.22 - R * 0.08, R * 1.75, R * 0.16, 2); ctx.fill(); ctx.stroke(); }
      const g = 0.6 + Math.sin(time * 8 + seed) * 0.4;
      ctx.strokeStyle = `rgba(0,229,255,${g})`; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(R * 0.3, 0); ctx.lineTo(R * 1.9, 0); ctx.stroke();
      ctx.fillStyle = accent;
      for (let i = 0; i < 3; i++) { ctx.fillRect(R * (0.5 + i * 0.45), -R * 0.34, 4, R * 0.68); }
      break;
    }
    case 'long': barrel(R * 0.34, R * 2.0); tip(R * 0.34, R * 2.0); break;
    case 'launcher': {
      barrel(R * 0.62, R * 1.35, '#7c8a5c'); 
      ctx.fillStyle = accent; ctx.beginPath(); ctx.roundRect(R * 0.4, -R * 0.36, R * 0.22, R * 0.72, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2b2b2b'; ctx.beginPath(); ctx.ellipse(R * 1.35, 0, R * 0.1, R * 0.26, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'tube': {
      barrel(R * 0.5, R * 1.45, '#b8c1c9');
      ctx.fillStyle = accent; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.roundRect(R * 0.35, -R * 0.15, R * 0.95, R * 0.3, 3); ctx.fill(); ctx.globalAlpha = 1;
      break;
    }
    case 'saw': {
      barrel(R * 0.36, R * 1.1);
      ctx.save(); ctx.translate(R * 1.35, 0); ctx.rotate(time * 12);
      ctx.beginPath();
      for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, rr = i % 2 ? R * 0.28 : R * 0.42; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fillStyle = '#cfd8dc'; ctx.fill(); ctx.stroke(); ctx.restore();
      break;
    }
    case 'fork': {
      barrel(R * 0.36, R * 1.0);
      for (const s of [-1, 1]) { ctx.fillStyle = body; ctx.beginPath(); ctx.roundRect(R * 0.9, s * R * 0.22 - R * 0.09, R * 0.7, R * 0.18, 2); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = accent; ctx.fillRect(R * 0.85, -R * 0.32, 5, R * 0.64);
      break;
    }
    case 'orb': {
      barrel(R * 0.3, R * 1.1);
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(R * 1.35, 0, R * 0.36, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(R * 1.25, -R * 0.12, R * 0.1, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'spike': {
      barrel(R * 0.4, R * 1.4); tip(R * 0.4, R * 1.4);
      ctx.fillStyle = accent;
      for (const x of [0.55, 0.9]) for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(R * x - 3, s * R * 0.2); ctx.lineTo(R * x, s * R * 0.48); ctx.lineTo(R * x + 3, s * R * 0.2); ctx.fill(); }
      break;
    }
    case 'needle': {
      barrel(R * 0.26, R * 1.5);
      ctx.fillStyle = accent; ctx.beginPath(); ctx.moveTo(R * 1.5, -R * 0.13); ctx.lineTo(R * 2.0, 0); ctx.lineTo(R * 1.5, R * 0.13); ctx.fill(); ctx.stroke();
      break;
    }
    case 'drum': {
      barrel(R * 0.5, R * 1.5); tip(R * 0.5, R * 1.5);
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(R * 0.6, 0, R * 0.34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = line; for (let i = 0; i < 6; i++) { const a = time * 6 + (i * Math.PI) / 3; ctx.beginPath(); ctx.arc(R * 0.6 + Math.cos(a) * R * 0.2, Math.sin(a) * R * 0.2, 2, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'leaf': {
      barrel(R * 0.4, R * 1.3, '#a5d6a7');
      ctx.fillStyle = accent; ctx.beginPath(); ctx.moveTo(R * 1.2, 0); ctx.quadraticCurveTo(R * 1.6, -R * 0.5, R * 1.9, 0); ctx.quadraticCurveTo(R * 1.6, R * 0.5, R * 1.2, 0); ctx.fill(); ctx.stroke();
      break;
    }
    case 'vent': {
      barrel(R * 0.46, R * 1.5); tip(R * 0.46, R * 1.5);
      ctx.strokeStyle = accent; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(R * (0.5 + i * 0.22), -R * 0.18); ctx.lineTo(R * (0.5 + i * 0.22), R * 0.18); ctx.stroke(); }
      break;
    }
    case 'nub': {
      // Grinder: a teeny-tiny gun for teeny-tiny bullets
      barrel(R * 0.14, R * 0.85); tip(R * 0.14, R * 0.85);
      break;
    }
    case 'coil': {
      // Tesla Coil: a copper coil with a crackling ball on top
      barrel(R * 0.3, R * 1.2);
      ctx.strokeStyle = '#d4884a'; ctx.lineWidth = 2.5;
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(R * (0.5 + i * 0.16), 0, R * 0.08, R * 0.3, 0, 0, Math.PI * 2); ctx.stroke(); }
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(R * 1.35, 0, R * 0.26, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = line; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.beginPath();
      for (let i = 0; i < 3; i++) { const a = time * 23 + i * 2.1 + seed; ctx.moveTo(R * 1.35, 0); ctx.lineTo(R * 1.35 + Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5); }
      ctx.stroke();
      break;
    }
    case 'magnet': {
      // Magnet: a big horseshoe magnet
      barrel(R * 0.34, R * 0.9);
      ctx.lineWidth = R * 0.24; ctx.strokeStyle = accent; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.arc(R * 1.1, 0, R * 0.36, Math.PI * 0.5, Math.PI * 1.5, true); ctx.stroke();
      ctx.strokeStyle = '#eceff1';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(R * 1.1, s * R * 0.36); ctx.lineTo(R * 1.45, s * R * 0.36); ctx.stroke(); }
      break;
    }
    case 'twin': {
      // Echo: two barrels, one behind the other
      for (const s of [-1, 1]) { ctx.save(); ctx.translate(0, s * R * 0.16); barrel(R * 0.26, R * (s < 0 ? 1.55 : 1.25)); tip(R * 0.26, R * (s < 0 ? 1.55 : 1.25)); ctx.restore(); }
      break;
    }
    default: barrel(R * 0.46, R * 1.5); tip(R * 0.46, R * 1.5);
  }
}

/** The practice ring on the floor of space. */
function ring(ctx: CanvasRenderingContext2D) {
  const { x, y, r } = LOBBY_RING;
  ctx.fillStyle = 'rgba(255, 120, 90, .13)'; ctx.strokeStyle = '#ff8a6a'; ctx.lineWidth = 5; ctx.setLineDash([22, 14]);
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
  ctx.font = '900 20px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffc9b8';
  ctx.fillText('⚔️ PRACTICE RING', x, y - r + 30);
}

function label(ctx: CanvasRenderingContext2D, t: RTank, mine: boolean, lobby: boolean) {
  const R = TANK_R;
  ctx.textAlign = 'center';
  ctx.font = `800 ${mine ? 13 : 12}px ui-rounded, system-ui, sans-serif`;
  const text = lobby ? t.name : `${t.name} · Lv ${t.lv}`;
  // a hat (Customize) sits on top of the tank, so lift the name above it
  const ly = t.y - R * (unpackLook(t.look).hat ? 2 : 1.45);
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.55)';
  ctx.strokeText(text, t.x, ly);
  ctx.fillStyle = '#fff';
  ctx.fillText(text, t.x, ly);
  if (t.hp >= t.maxHp) return;
  const w = R * 2.2;
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath(); ctx.roundRect(t.x - w / 2, t.y + R * 1.35, w, 6, 3); ctx.fill();
  const f = Math.max(0, t.hp / t.maxHp);
  ctx.fillStyle = f > 0.5 ? '#5ee05a' : f > 0.25 ? '#ffc93c' : '#ff5a4a';
  ctx.beginPath(); ctx.roundRect(t.x - w / 2, t.y + R * 1.35, w * f, 6, 3); ctx.fill();
}

// ---------- minimap ----------
const wallImages = new WeakMap<GameMap, HTMLCanvasElement>();
function wallImage(m: GameMap) {
  let c = wallImages.get(m);
  if (c) return c;
  const N = Math.min(250, m.w), step = m.w / N;
  c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d')!;
  const img = x.createImageData(N, N);
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    let solid = 0;
    for (let k = 0; k < 4; k++) if (m.walls[Math.min(m.h - 1, Math.floor((py + (k >> 1) * 0.5) * step)) * m.w + Math.min(m.w - 1, Math.floor((px + (k & 1) * 0.5) * step))]) solid++;
    const o = (py * N + px) * 4;
    if (solid) { img.data[o] = 20; img.data[o + 1] = 24; img.data[o + 2] = 32; img.data[o + 3] = 200 + solid * 12; }
    else {
      const gc = GROUND_MINI[m.ground[Math.min(m.h - 1, Math.floor(py * step)) * m.w + Math.min(m.w - 1, Math.floor(px * step))]] ?? GROUND_MINI[0];
      img.data[o] = gc[0]; img.data[o + 1] = gc[1]; img.data[o + 2] = gc[2]; img.data[o + 3] = 170;
    }
  }
  x.putImageData(img, 0, 0);
  wallImages.set(m, c);
  return c;
}

export function minimap(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, v: View, me: { x: number; y: number }, myTeam: number) {
  const m = v.map;
  if (m.zone === LOBBY) return;
  ctx.save();
  ctx.fillStyle = 'rgba(20, 16, 8, .55)';
  ctx.beginPath(); ctx.roundRect(x - 4, y - 4, size + 8, size + 8, 8); ctx.fill();
  ctx.drawImage(wallImage(m), x, y, size, size);
  const k = size / (m.w * TS);
  if (v.tracker) {
    // Shape Tracker: the shapes worth the most show on the map too
    for (let i = 0; i < m.bn; i++) {
      if (m.bhp[i] <= 0 || m.bk[i] < 4) continue;
      ctx.fillStyle = SHAPES[m.bk[i]].color;
      ctx.fillRect(x + m.bx[i] * k - 1.5, y + m.by[i] * k - 1.5, 3, 3);
    }
  }
  for (const t of v.tanks) {
    if (t.bits & F_DEAD || t.id === v.myId) continue;
    const friend = myTeam >= 0 && t.team === myTeam;
    ctx.fillStyle = friend ? TEAM_COLORS[myTeam] : myTeam >= 0 ? TEAM_COLORS[1 - myTeam] : TEAM_COLORS[1];
    ctx.beginPath(); ctx.arc(x + t.x * k, y + t.y * k, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x + me.x * k, y + me.y * k, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// ---------- shop pictures ----------
/** Tim's page: in the shop, each super upgrade shows "what your tank would look like if you have that super upgrade alone",
 *  "grayish, blackish, whitish" (the canvas gets a grayscale filter in CSS), "slowly rotating so you can see it all".
 *  It's a little 3D turntable: the hull and the turret are stacked in layers and squashed, like looking from the side. */
const layers = { hull: document.createElement('canvas'), top: document.createElement('canvas'), dark: document.createElement('canvas') };
export function previewTank(cv: HTMLCanvasElement, superIdx: number, time: number) {
  const W = cv.width, H = cv.height, c = cv.getContext('2d');
  if (!c) return;
  const sd = SUPERS[superIdx];
  const S = Math.round(W * 1.1);
  for (const l of Object.values(layers)) if (l.width !== S) { l.width = S; l.height = S; }
  const fake: RTank = {
    id: superIdx * 7 + 1, x: 0, y: 0, a: 0, ta: 0, hp: 1, maxHp: 1, lv: 1, team: -1, name: '', look: 0, tier: 0,
    bits: sd?.mod.grind ? F_GRIND : 0, count: Math.min(5, 1 + (sd?.mod.count ?? 0)), gun: sd ? superIdx + 1 : 0,
  };
  const k = S / (TANK_R * 4.2), ang = time * 0.6 + superIdx * 0.7;
  const paint = (l: HTMLCanvasElement, f: (g: CanvasRenderingContext2D) => void) => {
    const g = l.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S);
    g.translate(S / 2, S / 2); g.scale(k, k); g.rotate(ang);
    f(g);
  };
  const body = '#a9afb8', edge = '#4c525b';
  paint(layers.hull, (g) => { hull(g, fake, body, edge, time, false); if (fake.bits & F_GRIND) blades(g, time, fake.id); });
  paint(layers.top, (g) => turret(g, fake, body, edge, time));
  const darken = (src: HTMLCanvasElement) => {
    const g = layers.dark.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, S, S);
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'source-over';
    return layers.dark;
  };
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, W, H);
  const squash = 0.58, cx = W / 2, cy = H * 0.6, lift = W * 0.014;
  const put = (img: HTMLCanvasElement, h: number) => c.drawImage(img, cx - S / 2, cy - (S * squash) / 2 - h * lift, S, S * squash);
  c.fillStyle = 'rgba(0,0,0,.25)';
  c.beginPath(); c.ellipse(cx, cy + lift, W * 0.36, W * 0.36 * squash, 0, 0, Math.PI * 2); c.fill();
  const hd = darken(layers.hull);
  for (let i = 0; i < 6; i++) put(hd, i);
  put(layers.hull, 6);
  const td = darken(layers.top);
  for (let i = 7; i < 10; i++) put(td, i);
  put(layers.top, 10);
}
