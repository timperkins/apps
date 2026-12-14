// Haunted House drawing: the night, the house (it grows with each upgrade), the spooky items you bought,
// the ticket booth, people walking in and running out screaming, and the Ghost Tour Bus.
import { HOUSES, type State } from './data';

/** The scene is laid out in a 800 × 500 world, scaled to fit the screen. */
export const WW = 800;
export const WH = 500;
export const GROUND = 380;
export const PATH_Y = 440;
export const BOOTH_X = 150;
export const HOUSE_X = 480;
export const ROAD_Y = 478;

interface Look {
  w: number;
  floors: number;
  wall: string;
  roof: string;
  towers: number;
  chimney?: boolean;
  castle?: boolean;
}

const LOOKS: Look[] = [
  { w: 150, floors: 1, wall: '#8c7c6c', roof: '#5a3434', towers: 0 },
  { w: 180, floors: 1, wall: '#776f5e', roof: '#4a2c2c', towers: 0, chimney: true },
  { w: 220, floors: 2, wall: '#7a5646', roof: '#3a2626', towers: 0, chimney: true },
  { w: 250, floors: 2, wall: '#5c5a6c', roof: '#2a2438', towers: 1, chimney: true },
  { w: 290, floors: 3, wall: '#4c4a60', roof: '#221c30', towers: 2 },
  { w: 320, floors: 3, wall: '#5c5c66', roof: '#1a1a24', towers: 2, castle: true },
  { w: 350, floors: 4, wall: '#3e2f5c', roof: '#1d1236', towers: 2 },
];
const FLOOR = 62;

export function houseBox(level: number) {
  const L = LOOKS[Math.min(level, LOOKS.length - 1)];
  const top = GROUND - L.floors * FLOOR;
  return { x0: HOUSE_X - L.w / 2, x1: HOUSE_X + L.w / 2, top, w: L.w, look: L };
}

/** The window light gets spookier as the house gets scarier. */
function windowColor(scare: number, flick: number) {
  const cols = ['#ffd86a', '#ffad4a', '#9dff6a', '#6affd0', '#c58aff', '#ff5a8a'];
  const i = Math.min(cols.length - 1, Math.floor(Math.log10(scare + 1) * 1.1));
  return flick < 0.06 ? '#2a2030' : cols[i];
}

function emoji(c: CanvasRenderingContext2D, e: string, x: number, y: number, size: number, alpha = 1) {
  c.globalAlpha = alpha;
  c.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(e, x, y);
  c.globalAlpha = 1;
}

function web(c: CanvasRenderingContext2D, x: number, y: number, r: number, flipX: number, flipY: number) {
  c.save();
  c.translate(x, y);
  c.scale(flipX, flipY);
  c.strokeStyle = 'rgba(235,235,245,.75)';
  c.lineWidth = 1;
  const spokes = 5;
  for (let i = 0; i <= spokes; i++) {
    const a = (i / spokes) * (Math.PI / 2);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    c.stroke();
  }
  for (let k = 1; k <= 3; k++) {
    const rr = (r * k) / 3.4;
    c.beginPath();
    for (let i = 0; i <= spokes; i++) {
      const a = (i / spokes) * (Math.PI / 2);
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (i === 0) c.moveTo(px, py);
      else {
        const pa = ((i - 0.5) / spokes) * (Math.PI / 2);
        c.quadraticCurveTo(Math.cos(pa) * rr * 0.82, Math.sin(pa) * rr * 0.82, px, py);
      }
    }
    c.stroke();
  }
  c.restore();
}

// Stars and trees stay put between frames.
const STARS = Array.from({ length: 60 }, (_, i) => ({ x: (i * 137.5) % WW, y: ((i * 71.3) % 230) + 4, r: 0.6 + ((i * 7) % 5) * 0.25, p: i }));

export function drawSky(c: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, t: number, scare: number) {
  const g = c.createLinearGradient(0, y0, 0, GROUND);
  const deep = Math.min(1, Math.log10(scare + 1) / 6);
  g.addColorStop(0, '#070818');
  g.addColorStop(1, deep > 0.6 ? '#3a1d4a' : '#1d2a4a');
  c.fillStyle = g;
  c.fillRect(x0, y0, w, GROUND - y0 + 1);
  c.fillStyle = '#fff';
  for (const s of STARS) {
    c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + s.p);
    c.beginPath();
    c.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  // the moon
  const mg = c.createRadialGradient(110, 80, 10, 110, 80, 80);
  mg.addColorStop(0, 'rgba(255,250,210,.35)');
  mg.addColorStop(1, 'rgba(255,250,210,0)');
  c.fillStyle = mg;
  c.fillRect(30, 0, 160, 160);
  c.fillStyle = '#fff8d0';
  c.beginPath();
  c.arc(110, 80, 32, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#ebe0a8';
  c.beginPath();
  c.arc(100, 72, 6, 0, Math.PI * 2);
  c.arc(122, 92, 8, 0, Math.PI * 2);
  c.fill();
  // ground
  c.fillStyle = '#20301f';
  c.fillRect(x0, GROUND, w, y0 + h - GROUND);
  c.fillStyle = '#2b3d28';
  c.beginPath();
  c.moveTo(x0, GROUND + 8);
  for (let x = x0; x <= x0 + w; x += 40) c.quadraticCurveTo(x + 20, GROUND - 6, x + 40, GROUND + 6);
  c.lineTo(x0 + w, GROUND + 30);
  c.lineTo(x0, GROUND + 30);
  c.fill();
  // the path in and out
  c.fillStyle = '#5a4b3c';
  c.fillRect(x0, PATH_Y - 9, w, 22);
  c.fillRect(HOUSE_X - 16, GROUND - 2, 32, PATH_Y - GROUND + 4);
  c.fillStyle = '#4a3d31';
  for (let x = Math.floor(x0 / 30) * 30; x < x0 + w; x += 30) c.fillRect(x + 6, PATH_Y - 2, 12, 4);
  // road for the tour bus
  c.fillStyle = '#26262e';
  c.fillRect(x0, ROAD_Y - 10, w, 34);
  c.fillStyle = '#d8c25a';
  for (let x = Math.floor(x0 / 50) * 50; x < x0 + w; x += 50) c.fillRect(x + 10, ROAD_Y + 6, 24, 3);
}

function deadTree(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.strokeStyle = '#140f14';
  c.lineCap = 'round';
  const branch = (x1: number, y1: number, a: number, len: number, wid: number, depth: number) => {
    const x2 = x1 + Math.cos(a) * len, y2 = y1 + Math.sin(a) * len;
    c.lineWidth = wid;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
    if (depth > 0) {
      branch(x2, y2, a - 0.5, len * 0.68, wid * 0.62, depth - 1);
      branch(x2, y2, a + 0.42, len * 0.62, wid * 0.62, depth - 1);
    }
  };
  branch(x, y, -Math.PI / 2, 52 * s, 9 * s, 4);
}

export function drawHouse(c: CanvasRenderingContext2D, s: State, scare: number, t: number) {
  const { x0, x1, top, w, look: L } = houseBox(s.house);
  const n = (id: string) => s.items[id] ?? 0;
  deadTree(c, 40, GROUND + 4, 1.1);
  deadTree(c, 770, GROUND + 4, 0.9);
  if (s.house >= 2) deadTree(c, x0 - 40, GROUND + 2, 0.7);

  // gravestones once you have skeletons
  const graves = Math.min(5, Math.ceil(n('skeleton') / 2));
  for (let i = 0; i < graves; i++) {
    const gx = x1 + 40 + i * 24, gy = GROUND + 18 + (i % 2) * 6;
    if (gx > 790) break;
    c.fillStyle = '#7a7a86';
    c.beginPath();
    c.roundRect(gx - 8, gy - 20, 16, 22, [8, 8, 0, 0]);
    c.fill();
    c.fillStyle = '#55555e';
    c.fillRect(gx - 4, gy - 13, 8, 2);
    c.fillRect(gx - 1, gy - 16, 2, 8);
  }

  // towers behind the house
  const towerW = 46;
  const towerXs: number[] = [];
  if (L.towers >= 1) towerXs.push(x1 - towerW / 2 + 6);
  if (L.towers >= 2) towerXs.push(x0 + towerW / 2 - 6);
  for (const tx of towerXs) {
    const tt = top - 70;
    c.fillStyle = L.wall;
    c.fillRect(tx - towerW / 2, tt, towerW, GROUND - tt);
    c.strokeStyle = 'rgba(0,0,0,.35)';
    c.lineWidth = 2;
    c.strokeRect(tx - towerW / 2, tt, towerW, GROUND - tt);
    if (L.castle) {
      c.fillStyle = L.wall;
      for (let k = 0; k < 4; k++) c.fillRect(tx - towerW / 2 + k * 13, tt - 10, 8, 10);
    } else {
      c.fillStyle = L.roof;
      c.beginPath();
      c.moveTo(tx - towerW / 2 - 6, tt);
      c.lineTo(tx, tt - 60);
      c.lineTo(tx + towerW / 2 + 6, tt);
      c.fill();
    }
    c.fillStyle = windowColor(scare, Math.abs(Math.sin(t * 3.1 + tx)));
    c.beginPath();
    c.roundRect(tx - 8, tt + 16, 16, 22, [8, 8, 0, 0]);
    c.fill();
  }
  if (L.chimney) {
    c.fillStyle = '#4a3630';
    c.fillRect(x1 - 50, top - 52, 18, 40);
    c.fillStyle = 'rgba(200,200,210,.18)';
    for (let k = 0; k < 3; k++) {
      const p = (t * 0.4 + k / 3) % 1;
      c.beginPath();
      c.arc(x1 - 41 + Math.sin(p * 6) * 6, top - 56 - p * 50, 6 + p * 10, 0, Math.PI * 2);
      c.fill();
    }
  }

  // walls
  c.fillStyle = L.wall;
  c.fillRect(x0, top, w, GROUND - top);
  c.strokeStyle = 'rgba(0,0,0,.4)';
  c.lineWidth = 3;
  c.strokeRect(x0, top, w, GROUND - top);
  // boards / stones
  c.strokeStyle = 'rgba(0,0,0,.14)';
  c.lineWidth = 1;
  for (let y = top + 12; y < GROUND; y += 12) {
    c.beginPath();
    c.moveTo(x0, y);
    c.lineTo(x1, y);
    c.stroke();
  }
  // floors
  for (let f = 1; f < L.floors; f++) {
    c.fillStyle = 'rgba(0,0,0,.25)';
    c.fillRect(x0, GROUND - f * FLOOR - 3, w, 5);
  }
  // roof
  if (L.castle) {
    c.fillStyle = L.wall;
    for (let x = x0; x < x1 - 4; x += 22) c.fillRect(x, top - 14, 13, 14);
  } else {
    c.fillStyle = L.roof;
    c.beginPath();
    c.moveTo(x0 - 16, top + 2);
    c.lineTo(HOUSE_X - w * 0.12, top - 70);
    c.lineTo(HOUSE_X + w * 0.12, top - 74);
    c.lineTo(x1 + 16, top + 2);
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,.4)';
    c.lineWidth = 2;
    c.stroke();
    // a round attic window
    c.fillStyle = windowColor(scare, Math.abs(Math.sin(t * 2.3)));
    c.beginPath();
    c.arc(HOUSE_X, top - 30, 11, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#1a1018';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(HOUSE_X - 11, top - 30);
    c.lineTo(HOUSE_X + 11, top - 30);
    c.moveTo(HOUSE_X, top - 41);
    c.lineTo(HOUSE_X, top - 19);
    c.stroke();
    if (n('vampire') > 0) emoji(c, '🧛', HOUSE_X, top - 30, 17);
  }

  // windows: one row per floor
  const perRow = Math.max(2, Math.floor(w / 62));
  const wins: { x: number; y: number }[] = [];
  for (let f = 0; f < L.floors; f++) {
    const y = GROUND - (f + 1) * FLOOR + 14;
    for (let k = 0; k < perRow; k++) {
      const x = x0 + ((k + 0.5) * w) / perRow;
      if (f === 0 && Math.abs(x - HOUSE_X) < 30) continue;
      wins.push({ x, y });
    }
  }
  wins.forEach((wn, i) => {
    c.fillStyle = windowColor(scare, Math.abs(Math.sin(t * (1.3 + i * 0.37) + i * 2)));
    c.fillRect(wn.x - 13, wn.y, 26, 30);
    c.fillStyle = '#1a1018';
    c.fillRect(wn.x - 1, wn.y, 2, 30);
    c.fillRect(wn.x - 13, wn.y + 14, 26, 2);
    c.strokeStyle = '#1a1018';
    c.lineWidth = 3;
    c.strokeRect(wn.x - 13, wn.y, 26, 30);
  });
  // who's in the windows
  let wi = 0;
  const inWindow = (e: string, count: number, max: number) => {
    for (let k = 0; k < Math.min(count, max) && wi < wins.length; k++, wi++) {
      const wn = wins[(wi * 3) % wins.length];
      emoji(c, e, wn.x, wn.y + 17 + Math.sin(t * 2 + wi) * 1.5, 20);
    }
  };
  inWindow('💀', n('skeleton'), 3);
  inWindow('🪞', n('mirror'), 2);
  inWindow('🎹', n('organ'), 1);

  // door
  const dw = 30, dh = 46;
  c.fillStyle = '#2a1712';
  c.fillRect(HOUSE_X - dw / 2 - 3, GROUND - dh - 3, dw + 6, dh + 3);
  const ajar = n('door') > 0 ? 0.35 + 0.25 * Math.sin(t * 1.4) : 0;
  c.fillStyle = '#05030a';
  c.fillRect(HOUSE_X - dw / 2, GROUND - dh, dw, dh);
  c.fillStyle = n('door') > 0 ? '#4a2a1c' : '#6a4428';
  c.fillRect(HOUSE_X - dw / 2, GROUND - dh, dw * (1 - ajar), dh);
  c.fillStyle = '#e0b84a';
  c.beginPath();
  c.arc(HOUSE_X - dw / 2 + dw * (1 - ajar) - 5, GROUND - dh / 2, 2, 0, Math.PI * 2);
  c.fill();
  if (n('door') > 0) {
    c.strokeStyle = 'rgba(0,0,0,.5)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(HOUSE_X - 10, GROUND - dh + 6);
    c.lineTo(HOUSE_X - 4, GROUND - dh + 16);
    c.lineTo(HOUSE_X - 9, GROUND - dh + 24);
    c.stroke();
  }

  // spider webs in the corners
  const webs = Math.min(n('web'), 8);
  const corners: [number, number, number, number, number][] = [
    [x0, top, 30, 1, 1], [x1, top, 30, -1, 1], [HOUSE_X - dw / 2, GROUND - dh, 14, 1, 1], [HOUSE_X + dw / 2, GROUND - dh, 14, -1, 1],
    [x0, GROUND, 24, 1, -1], [x1, GROUND, 24, -1, -1], [x0 + w * 0.33, top, 20, 1, 1], [x1 - w * 0.33, top, 20, -1, 1],
  ];
  for (let k = 0; k < webs; k++) web(c, ...corners[k]);
  if (n('web') >= 3) {
    // a little spider going up and down
    const sy = top + 20 + (Math.sin(t * 0.8) + 1) * 30;
    c.strokeStyle = 'rgba(235,235,245,.6)';
    c.beginPath();
    c.moveTo(x0 + 18, top);
    c.lineTo(x0 + 18, sy);
    c.stroke();
    emoji(c, '🕷️', x0 + 18, sy + 5, 14);
  }

  // yard things
  for (let k = 0; k < Math.min(n('pumpkin'), 6); k++) {
    const side = k % 2 ? 1 : -1;
    const step = Math.floor(k / 2);
    emoji(c, '🎃', HOUSE_X + side * (34 + step * 24), GROUND + 12 - (k > 3 ? 4 : 0), 22);
  }
  for (let k = 0; k < Math.min(n('cauldron'), 2); k++) {
    const cx = x0 - 30 - k * 44, cy = GROUND + 18;
    c.fillStyle = '#7a3a10';
    c.fillRect(cx - 12, cy + 6, 6, 6);
    c.fillRect(cx + 6, cy + 6, 6, 6);
    c.fillStyle = '#ffb030';
    c.beginPath();
    c.arc(cx, cy + 12, 6, Math.PI, 0);
    c.fill();
    c.fillStyle = '#1a1a1e';
    c.beginPath();
    c.arc(cx, cy - 4, 14, 0, Math.PI);
    c.fill();
    c.fillRect(cx - 16, cy - 8, 32, 5);
    c.fillStyle = '#6aff5a';
    c.beginPath();
    c.ellipse(cx, cy - 8, 13, 3, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(120,255,120,.7)';
    for (let b = 0; b < 3; b++) {
      const p = (t * 0.7 + b / 3 + k * 0.2) % 1;
      c.beginPath();
      c.arc(cx + Math.sin(p * 9 + b) * 6, cy - 16 - p * 26, 3 * (1 - p) + 1, 0, Math.PI * 2);
      c.fill();
    }
  }
  for (let k = 0; k < Math.min(n('coffin'), 3); k++) {
    const cx = x1 + 22 + k * 30;
    const knock = Math.sin(t * 6 + k * 2) > 0.92 ? -2 : 0;
    emoji(c, '⚰️', cx, GROUND + 8 + knock, 28);
  }
  for (let k = 0; k < Math.min(n('zombie'), 3); k++) {
    const range = 60;
    const zx = x1 + 60 + k * 50 + Math.sin(t * 0.25 + k * 2) * range * 0.5;
    if (zx < 790) emoji(c, '🧟', zx, GROUND + 18 + Math.abs(Math.sin(t * 3 + k)) * -2, 28);
  }

  // things in the air
  for (let k = 0; k < Math.min(n('bats'), 8); k++) {
    const a = t * (0.9 + k * 0.13) + k * 1.7;
    const bx = HOUSE_X + Math.cos(a) * (w * 0.55 + k * 6);
    const by = top - 60 + Math.sin(a * 1.6) * 30 - k * 4;
    emoji(c, '🦇', bx, by, 16 + Math.sin(t * 12 + k) * 2);
  }
  for (let k = 0; k < Math.min(n('ghost'), 5); k++) {
    const a = t * (0.35 + k * 0.07) + k * 2.4;
    const gx = HOUSE_X + Math.sin(a) * (w * 0.6);
    const gy = top + 20 + Math.sin(a * 2.3) * 40;
    emoji(c, '👻', gx, gy, 26, 0.45 + 0.35 * Math.sin(t * 1.5 + k));
  }
  if (n('vampire') > 0 && L.castle) emoji(c, '🧛', HOUSE_X, top - 28, 22);
  for (let k = 0; k < Math.min(n('organ') * 3, 6); k++) {
    const p = (t * 0.25 + k / 6) % 1;
    c.globalAlpha = 1 - p;
    c.fillStyle = '#e8c6ff';
    c.font = 'bold 18px sans-serif';
    c.fillText(k % 2 ? '♪' : '♫', HOUSE_X - 40 + k * 16 + Math.sin(p * 8) * 8, top - 20 - p * 90);
    c.globalAlpha = 1;
  }

  // fog once it gets really scary
  const fog = Math.min(0.5, Math.max(0, (Math.log10(scare + 1) - 2) * 0.12));
  if (fog > 0) {
    for (let k = 0; k < 7; k++) {
      const fx = ((t * 12 + k * 140) % 960) - 80;
      const fg = c.createRadialGradient(fx, GROUND + 6, 4, fx, GROUND + 6, 90);
      fg.addColorStop(0, `rgba(200,210,230,${fog})`);
      fg.addColorStop(1, 'rgba(200,210,230,0)');
      c.fillStyle = fg;
      c.fillRect(fx - 90, GROUND - 40, 180, 80);
    }
  }

  // the house's name on a little sign
  c.fillStyle = '#3a2618';
  c.fillRect(x0 - 64, GROUND - 2, 4, 26);
  c.fillStyle = '#6a4628';
  c.beginPath();
  c.roundRect(x0 - 112, GROUND - 22, 100, 22, 4);
  c.fill();
  c.fillStyle = '#ffe8b0';
  c.font = 'bold 11px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(HOUSES[s.house].name, x0 - 62, GROUND - 11);
}

export function drawBooth(c: CanvasRenderingContext2D, price: string, t: number) {
  const x = BOOTH_X, y = PATH_Y - 14;
  c.fillStyle = '#4a2a3a';
  c.fillRect(x - 26, y - 46, 52, 46);
  c.fillStyle = '#1a0f18';
  c.fillRect(x - 18, y - 38, 36, 20);
  emoji(c, '🧙', x, y - 26, 16);
  // striped roof
  for (let k = 0; k < 6; k++) {
    c.fillStyle = k % 2 ? '#2a1a3a' : '#ff8a2a';
    c.beginPath();
    c.moveTo(x - 32 + k * 11, y - 46);
    c.lineTo(x - 32 + (k + 1) * 11, y - 46);
    c.lineTo(x - 26 + (k + 1) * 9, y - 62);
    c.lineTo(x - 26 + k * 9, y - 62);
    c.fill();
  }
  c.fillStyle = '#ffe9a8';
  c.font = 'bold 12px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const bob = Math.sin(t * 2) * 1;
  c.fillStyle = '#1a0f18';
  c.beginPath();
  c.roundRect(x - 34, y - 84 + bob, 68, 18, 5);
  c.fill();
  c.fillStyle = '#ffe9a8';
  c.fillText(`🎟️ ${price}`, x, y - 75 + bob);
}

export function drawCoin(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.fillStyle = '#7a5a10';
  c.beginPath();
  c.ellipse(x, y, r * 0.82, r, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#ffd23a';
  c.beginPath();
  c.ellipse(x, y - r * 0.06, r * 0.7, r * 0.88, 0, 0, Math.PI * 2);
  c.fill();
  // a tiny ghost on the coin, like on Tim's page
  c.fillStyle = '#fff';
  c.beginPath();
  c.arc(x, y - r * 0.2, r * 0.36, Math.PI, 0);
  c.lineTo(x + r * 0.36, y + r * 0.4);
  c.lineTo(x + r * 0.12, y + r * 0.26);
  c.lineTo(x - r * 0.12, y + r * 0.4);
  c.lineTo(x - r * 0.36, y + r * 0.26);
  c.closePath();
  c.fill();
  c.fillStyle = '#222';
  c.beginPath();
  c.arc(x - r * 0.13, y - r * 0.2, r * 0.07, 0, Math.PI * 2);
  c.arc(x + r * 0.13, y - r * 0.2, r * 0.07, 0, Math.PI * 2);
  c.fill();
}

export interface Walker {
  x: number;
  y: number;
  phase: 'in' | 'inside' | 'out';
  wp: number;
  wait: number;
  n: number;
  paid: boolean;
  skin: string;
  shirt: string;
  hair: string;
  kid: boolean;
  jump: number;
}

export function drawWalker(c: CanvasRenderingContext2D, p: Walker, t: number) {
  if (p.phase === 'inside') return;
  const s = p.kid ? 0.8 : 1;
  const run = p.phase === 'out';
  const step = Math.sin(t * (run ? 22 : 10) + p.x * 0.1);
  const y = p.y - Math.max(0, p.jump) * 30;
  c.save();
  c.translate(p.x, y);
  c.scale(s, s);
  c.fillStyle = 'rgba(0,0,0,.25)';
  c.beginPath();
  c.ellipse(0, 2, 8, 3, 0, 0, Math.PI * 2);
  c.fill();
  // legs
  c.strokeStyle = '#2a2a3a';
  c.lineWidth = 3;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-2, -10);
  c.lineTo(-2 + step * 4, 0);
  c.moveTo(2, -10);
  c.lineTo(2 - step * 4, 0);
  c.stroke();
  // body
  c.fillStyle = p.shirt;
  c.beginPath();
  c.roundRect(-6, -24, 12, 15, 4);
  c.fill();
  // arms (up when running away screaming)
  c.strokeStyle = p.skin;
  c.beginPath();
  if (run) {
    c.moveTo(-5, -21);
    c.lineTo(-10, -32 + step * 2);
    c.moveTo(5, -21);
    c.lineTo(10, -32 - step * 2);
  } else {
    c.moveTo(-5, -21);
    c.lineTo(-7, -12 - step * 2);
    c.moveTo(5, -21);
    c.lineTo(7, -12 + step * 2);
  }
  c.stroke();
  // head
  c.fillStyle = p.skin;
  c.beginPath();
  c.arc(0, -30, 7, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = p.hair;
  c.beginPath();
  c.arc(0, -31, 7.2, Math.PI * 1.05, Math.PI * 1.95);
  c.fill();
  c.fillStyle = '#111';
  if (run) {
    c.beginPath();
    c.arc(-2.5, -31, 1.6, 0, Math.PI * 2);
    c.arc(2.5, -31, 1.6, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(0, -26, 2, 2.6, 0, 0, Math.PI * 2);
    c.fill();
  } else {
    c.fillRect(-3, -31, 1.6, 1.6);
    c.fillRect(1.6, -31, 1.6, 1.6);
  }
  c.restore();
  if (p.n > 1) {
    c.fillStyle = 'rgba(0,0,0,.55)';
    c.beginPath();
    c.roundRect(p.x - 14, y + 4, 28, 12, 6);
    c.fill();
    c.fillStyle = '#fff';
    c.font = 'bold 9px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(`×${p.n > 999 ? '999+' : p.n}`, p.x, y + 10);
  }
}

export function drawBus(c: CanvasRenderingContext2D, x: number, t: number) {
  const y = ROAD_Y - 2;
  const bob = Math.sin(t * 8) * 1;
  c.save();
  c.translate(x, y + bob);
  c.fillStyle = '#5a2a7a';
  c.beginPath();
  c.roundRect(-46, -40, 92, 36, 8);
  c.fill();
  c.fillStyle = '#c8f0ff';
  for (let k = 0; k < 4; k++) c.fillRect(-38 + k * 20, -34, 14, 12);
  for (let k = 0; k < 4; k++) emoji(c, '😀', -31 + k * 20, -28, 9);
  c.fillStyle = '#ffd23a';
  c.font = 'bold 9px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('GHOST TOURS', 0, -14);
  c.fillStyle = '#111';
  c.beginPath();
  c.arc(-28, -4, 8, 0, Math.PI * 2);
  c.arc(28, -4, 8, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#888';
  c.beginPath();
  c.arc(-28, -4, 3, 0, Math.PI * 2);
  c.arc(28, -4, 3, 0, Math.PI * 2);
  c.fill();
  c.restore();
  // "click me" bubble
  const a = 0.6 + 0.4 * Math.sin(t * 6);
  c.globalAlpha = a;
  c.fillStyle = '#fff';
  c.beginPath();
  c.roundRect(x - 30, y - 70, 60, 18, 8);
  c.fill();
  c.fillStyle = '#5a2a7a';
  c.font = 'bold 11px sans-serif';
  c.fillText('Click me!', x, y - 61);
  c.globalAlpha = 1;
}
