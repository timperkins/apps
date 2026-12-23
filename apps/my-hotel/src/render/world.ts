// Builds the parts of the scene that only change when the layout changes:
// ground, outside scenery, floors, walls, furniture, unbuilt plots and land for sale.
import * as THREE from 'three';
import { grid, type Hotel, type Vending } from '../sim/hotel';
import { DESK, ENTRANCE_X, LOT, SOFA, lotKey, lotsForSale, parseLot, roomGeom, worldBounds } from '../sim/layout';
import { nextRandom } from '../sim/rng';
import { facade, tinted, tile } from '../real';
import { ball, box, canvasTexture, compact, cyl, decal, lit, mat, painted, roundRect, soft, UI_FONT, type Kind } from './kit';
import { grow, type Spot } from './nature';
import type { Theme } from './theme';

const OUTER_H = 1.4;
const ROOM_H = 1.1;
const WALL_T = 0.7;
const GROUND: Record<Theme['outside'], Kind> = { beach: 'sand', city: 'concrete', snow: 'snow', garden: 'grass', desert: 'sand', jungle: 'grass' };

export function buildWorld(h: Hotel, T: Theme): THREE.Group {
  const root = new THREE.Group();
  const owned = new Set(h.lots);
  const forSale = lotsForSale(owned);
  const reserved = new Set([...owned, ...forSale.map(([i, j]) => lotKey(i, j))]);
  const b = worldBounds(owned);

  // ground
  const ground = decal(root, 400, 400, mat(T.ground, GROUND[T.outside]), (b.x0 + b.x1) / 2, -0.02, 0);
  ground.receiveShadow = true;
  outside(root, h, T, reserved, b);

  // floors
  const floorMat = painted(floorTexture(T), false, T.floorPattern === 'planks' ? 0.42 : 0.24);
  (floorMat.map as THREE.Texture).wrapS = (floorMat.map as THREE.Texture).wrapT = THREE.RepeatWrapping;
  (floorMat.map as THREE.Texture).repeat.set(2, 2);
  for (const k of owned) {
    const [i, j] = parseLot(k);
    decal(root, LOT, LOT, floorMat, i * LOT + LOT / 2, 0.01, j * LOT + LOT / 2);
    box(root, LOT, 0.25, LOT, T.trim, i * LOT + LOT / 2, -0.3, j * LOT + LOT / 2, 0, 'stone');
  }

  walls(root, h, T);
  lobby(root, T);

  for (const r of h.rooms) {
    const g = roomGeom(r.i, r.j, r.side);
    const cx = (g.rect.x0 + g.rect.x1) / 2, cz = (g.rect.z0 + g.rect.z1) / 2;
    if (!r.built) {
      decal(root, g.rect.x1 - g.rect.x0 - 0.3, g.rect.z1 - g.rect.z0 - 0.3, painted(dashed('rgba(80,70,60,0.18)', '#ffffff')), cx, 0.02, cz);
      continue;
    }
    roomFurniture(root, T, r.id, g, !!r.alarm, r.nice ?? 0);
  }

  for (const m of h.vending) vendingMachine(root, T, m);
  for (const [i, j] of forSale) landForSale(root, T, i, j);
  compact(root);
  return root;
}

function floorTexture(T: Theme) {
  return canvasTexture(1024, 1024, (g, w, h) => {
    if (T.floorPattern === 'terrazzo') {
      // polished stone slabs with chips of marble set in them
      g.fillStyle = T.floorA;
      g.fillRect(0, 0, w, h);
      g.globalAlpha = 0.35;
      g.globalCompositeOperation = 'multiply';
      g.drawImage(tile('concrete'), 0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
      const rng = { seed: 77 };
      for (let i = 0; i < 2600; i++) {
        g.globalAlpha = 0.35 + nextRandom(rng) * 0.4;
        g.fillStyle = [T.floorB, '#b98f74', '#8fa5a0', '#c9b8a6', '#77706a', '#ffffff'][i % 6];
        const x = nextRandom(rng) * w, y = nextRandom(rng) * h, r = 2 + nextRandom(rng) * 6;
        g.beginPath();
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * 6.283 + nextRandom(rng) * 0.8;
          g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8);
        }
        g.fill();
      }
      g.globalAlpha = 1;
      for (let y = 0; y < h; y += 256) {
        for (let x = 0; x < w; x += 256) {
          g.fillStyle = `rgba(${nextRandom(rng) < 0.5 ? '90,70,50' : '255,255,255'},${nextRandom(rng) * 0.09})`;
          g.fillRect(x, y, 256, 256);
          g.fillStyle = 'rgba(110,92,74,0.55)';
          g.fillRect(x, y, 256, 3);
          g.fillRect(x, y, 3, 256);
        }
      }
    } else {
      const rng = { seed: 41 };
      const boards = [tinted('wood', T.floorA), tinted('wood', T.floorB)];
      for (let y = 0, row = 0; y < h; y += 64, row++) {
        // each board takes its own piece of grain, and wraps round so the floor repeats without a seam
        for (let x = 0, k = 0; x < w; x += 512, k++) {
          const at = (x + row * 197) % w;
          const src = boards[(row + k) % 2];
          const sy = Math.floor(nextRandom(rng) * 190);
          const tone = nextRandom(rng);
          for (const ox of [at, at - w]) {
            g.drawImage(src, 0, sy, 256, 60, ox, y, 512, 64);
            g.fillStyle = tone < 0.5 ? `rgba(40,20,8,${(0.5 - tone) * 0.34})` : `rgba(255,236,205,${(tone - 0.5) * 0.22})`;
            g.fillRect(ox, y, 512, 64);
            g.fillStyle = 'rgba(25,12,5,0.6)';
            g.fillRect(ox, y, 512, 2.5);
            g.fillRect(ox, y, 2.5, 64);
            g.fillStyle = 'rgba(255,240,215,0.16)';
            g.fillRect(ox + 3, y + 3, 508, 1.5);
          }
        }
      }
    }
  });
}

/** A woven rug: a border, a repeating pattern, threads you can see, and a fringe at each end. */
function rugTexture(color: string, second: string) {
  return canvasTexture(512, 320, (g, w, h) => {
    const band = (inset: number, c: string) => {
      g.fillStyle = c;
      g.fillRect(16 + inset, inset, w - 32 - inset * 2, h - inset * 2);
    };
    g.strokeStyle = '#e9dfc8';
    g.lineWidth = 2;
    for (let y = 3; y < h; y += 5) {
      g.beginPath();
      g.moveTo(1, y + ((y * 7) % 4));
      g.lineTo(18, y);
      g.moveTo(w - 18, y);
      g.lineTo(w - 1, y + ((y * 5) % 4));
      g.stroke();
    }
    const deep = `#${new THREE.Color(color).multiplyScalar(0.42).getHexString()}`;
    band(0, deep);
    band(14, '#e8dcc0');
    band(20, deep);
    band(34, color);
    for (let x = 80; x < w - 60; x += 58) {
      for (let y = 66, row = 0; y < h - 40; y += 47, row++) {
        const cx = x + (row % 2) * 29;
        if (cx > w - 72) continue;
        for (const [r, c] of [[21, deep], [14, '#e8dcc0'], [8, second]] as const) {
          g.fillStyle = c;
          g.beginPath();
          g.moveTo(cx - r, y);
          g.lineTo(cx, y - r * 0.85);
          g.lineTo(cx + r, y);
          g.lineTo(cx, y + r * 0.85);
          g.fill();
        }
      }
    }
    g.globalCompositeOperation = 'source-atop';
    for (let y = 0; y < h; y += 3) {
      g.fillStyle = `rgba(0,0,0,${0.08 + ((y * 13) % 7) * 0.012})`;
      g.fillRect(0, y, w, 1.4);
    }
    for (let x = 0; x < w; x += 4) {
      g.fillStyle = 'rgba(255,245,225,0.07)';
      g.fillRect(x, 0, 1.6, h);
    }
  });
}
const rug = (color: string, second: string) => painted(rugTexture(color, second), true, 1);

function dashed(fill: string, line: string) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = fill;
    g.fillRect(0, 0, w, h);
    g.setLineDash([22, 14]);
    g.lineWidth = 8;
    g.strokeStyle = line;
    g.strokeRect(6, 6, w - 12, h - 12);
  });
}

/** Merge wall cells into runs so there are few meshes. */
function walls(root: THREE.Group, h: Hotel, T: Theme) {
  const g = grid(h);
  const used = new Set<number>();
  const kindAt = (gx: number, gz: number) => (gx < 0 || gz < 0 || gx >= g.w || gz >= g.h ? undefined : g.walls.get(gz * g.w + gx));
  const emit = (x: number, z: number, w: number, d: number, kind: string) => {
    const height = kind === 'outer' ? OUTER_H : ROOM_H;
    box(root, w, height, d, T.wall, x, 0, z, 0, T.outside === 'snow' ? 'wood' : 'plaster');
    box(root, w + 0.05, 0.16, d + 0.05, T.outside === 'snow' ? T.trim : '#efe8da', x, 0, z, 0, 'wood');
    soft(root, w + 0.1, 0.1, d + 0.1, T.trim, 'wood', x, height, z, 0.03);
  };
  // horizontal runs
  for (let gz = 0; gz < g.h; gz++) {
    for (let gx = 0; gx < g.w; gx++) {
      const kind = kindAt(gx, gz);
      if (!kind || used.has(gz * g.w + gx)) continue;
      let end = gx;
      while (kindAt(end + 1, gz) === kind) end++;
      if (end === gx) continue;
      for (let x = gx; x <= end; x++) used.add(gz * g.w + x);
      emit(g.x0 + (gx + end + 1) / 2, g.z0 + gz + 0.5, end - gx + 1 - (1 - WALL_T), WALL_T, kind);
      gx = end;
    }
  }
  // vertical runs of whatever is left
  for (let gx = 0; gx < g.w; gx++) {
    for (let gz = 0; gz < g.h; gz++) {
      const kind = kindAt(gx, gz);
      if (!kind || used.has(gz * g.w + gx)) continue;
      let end = gz;
      while (kindAt(gx, end + 1) === kind && !used.has((end + 1) * g.w + gx)) end++;
      for (let z = gz; z <= end; z++) used.add(z * g.w + gx);
      emit(g.x0 + gx + 0.5, g.z0 + (gz + end + 1) / 2, WALL_T, end - gz + 1 + (1 - WALL_T), kind);
      gz = end;
    }
  }
}

function lobby(root: THREE.Group, T: Theme) {
  // reception desk
  const dx = (DESK.x0 + DESK.x1) / 2, dz = (DESK.z0 + DESK.z1) / 2;
  const dw = DESK.x1 - DESK.x0, dd = DESK.z1 - DESK.z0;
  box(root, dw - 0.3, 1.05, dd - 0.1, T.trim, dx, 0, dz, 0, 'wood');
  box(root, dw - 0.22, 0.1, dd - 0.02, '#2a211c', dx, 0, dz, 0, 'wood');
  for (let k = 0; k < 4; k++) soft(root, 0.05, 0.68, dd / 4 - 0.2, T.trim, 'wood', dx + dw / 2 - 0.14, 0.22, dz - dd / 2 + ((k + 0.5) * dd) / 4, 0.02);
  soft(root, dw, 0.1, dd + 0.2, '#e4ded4', 'marble', dx, 1.05, dz, 0.035);
  soft(root, dw - 0.06, 0.05, dd + 0.14, T.accent, 'gloss', dx, 1.01, dz, 0.02);
  // computer, keyboard, a brass bell and a vase
  soft(root, 0.05, 0.42, 0.68, '#1e2226', 'gloss', dx - 0.18, 1.3, dz - 1, 0.02);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.36), lit('#9fd4ea', 0.9));
  screen.position.set(dx - 0.21, 1.51, dz - 1);
  screen.rotation.y = -Math.PI / 2;
  root.add(screen);
  box(root, 0.05, 0.18, 0.08, '#9aa0a6', dx - 0.16, 1.15, dz - 1, 0, 'metal');
  soft(root, 0.24, 0.02, 0.3, '#9aa0a6', 'metal', dx - 0.16, 1.15, dz - 1, 0.01);
  soft(root, 0.17, 0.025, 0.46, '#2b2f33', 'plain', dx - 0.42, 1.15, dz - 1, 0.01);
  soft(root, 0.3, 0.02, 0.4, '#f4efe2', 'plain', dx + 0.12, 1.15, dz + 0.1, 0.005);
  cyl(root, 0.15, 0.16, 0.03, '#2a211c', dx + 0.36, 1.15, dz + 1.2, 24, 'gloss');
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.135, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#d9a441', 'gold'));
  bell.position.set(dx + 0.36, 1.18, dz + 1.2);
  bell.castShadow = true;
  root.add(bell);
  cyl(root, 0.022, 0.022, 0.05, '#d9a441', dx + 0.36, 1.31, dz + 1.2, 10, 'gold');
  // the spot behind the desk
  decal(root, 1.9, 3.8, mat(T.accent2), 1, 0.02, dz).material = new THREE.MeshBasicMaterial({ color: T.accent2, transparent: true, opacity: 0.35 });
  // sofa and rug
  const sx = (SOFA.x0 + SOFA.x1) / 2;
  const sz = SOFA.z0;
  soft(root, 3.1, 0.3, 1.1, T.accent, 'cloth', sx, 0.12, sz + 0.6, 0.08);
  for (const s of [-1, 0, 1]) {
    soft(root, 0.9, 0.22, 0.88, T.accent, 'cloth', sx + s * 0.91, 0.4, sz + 0.7, 0.1);
    const back = soft(root, 0.9, 0.56, 0.24, T.accent, 'cloth', sx + s * 0.91, 0.52, sz + 0.24, 0.11);
    back.rotation.x = -0.14;
  }
  soft(root, 3.1, 0.92, 0.24, T.accent, 'cloth', sx, 0.1, sz + 0.06, 0.1);
  for (const s of [-1, 1]) {
    soft(root, 0.3, 0.72, 1.14, T.accent, 'cloth', sx + s * 1.5, 0.1, sz + 0.6, 0.12);
    const pillow = soft(root, 0.46, 0.44, 0.17, s < 0 ? T.accent2 : '#efe6d5', 'cloth', sx + s * 1.08, 0.62, sz + 0.5, 0.085);
    pillow.rotation.set(-0.4, s * -0.35, s * 0.12);
    for (const z of [0.15, 1.05]) cyl(root, 0.035, 0.025, 0.12, '#4a3222', sx + s * 1.45, 0, sz + z, 10, 'wood');
  }
  decal(root, 5, 3, rug(T.rug, T.accent2), sx, 0.025, 3);
  plant(root, T, 11, 10.6, 1.1);
  plant(root, T, 4.2, 10.6, 1);
  // entrance mat and canopy
  decal(root, 2.6, 1.6, mat('#7a5a3c', 'fur'), ENTRANCE_X, 0.03, 10.6);
  for (const s of [-1, 1]) {
    cyl(root, 0.13, 0.15, 2.5, '#d8d2c6', ENTRANCE_X + s * 1.5, 0, 12.1, 24, 'stone');
    soft(root, 0.46, 0.22, 0.46, T.trim, 'stone', ENTRANCE_X + s * 1.5, 0, 12.1, 0.04);
    soft(root, 0.4, 0.14, 0.4, T.trim, 'stone', ENTRANCE_X + s * 1.5, 2.36, 12.1, 0.04);
    ball(root, 0.12, '#ffe7b0', ENTRANCE_X + s * 1.9, 2.32, 12.85).material = lit('#ffdf9e', 1.4);
  }
  soft(root, 4.2, 0.2, 1.8, T.accent, 'cloth', ENTRANCE_X, 2.5, 12.1, 0.06);
  for (let k = 0; k < 7; k += 2) soft(root, 0.6, 0.21, 1.82, '#f3ecdd', 'cloth', ENTRANCE_X - 1.8 + k * 0.6, 2.5, 12.1, 0.06);
  soft(root, 4.3, 0.08, 1.9, T.trim, 'metal', ENTRANCE_X, 2.44, 12.1, 0.03);
  const sign = canvasTexture(512, 128, (g, w, h) => {
    roundRect(g, 4, 4, w - 8, h - 8, 18);
    g.save();
    g.clip();
    g.drawImage(tinted('wood', T.trim), 0, 0, w, w);
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(0, 0, w, h);
    g.restore();
    g.strokeStyle = '#d9b566';
    g.lineWidth = 5;
    roundRect(g, 12, 12, w - 24, h - 24, 12);
    g.stroke();
    g.shadowColor = 'rgba(0,0,0,0.7)';
    g.shadowOffsetY = 4;
    g.shadowBlur = 5;
    g.fillStyle = '#f6e3b4';
    g.font = `bold 80px ${UI_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('My hotel', w / 2, h / 2 + 4);
  });
  const s = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), new THREE.MeshBasicMaterial({ map: sign, transparent: true, toneMapped: false }));
  s.position.set(ENTRANCE_X, 3.25, 12.9);
  s.rotation.x = -0.5;
  root.add(s);
}

function roomFurniture(root: THREE.Group, T: Theme, id: number, g: ReturnType<typeof roomGeom>, alarm: boolean, nice: number) {
  const x0 = g.rect.x0, z0 = g.rect.z0;
  const bx = x0 + 2.6, bz = z0 + 2.5;
  const bedding = nice >= 4 ? ('gold' as const) : ('wood' as const);
  const bed = nice >= 4 ? '#d9a441' : T.trim;
  // bed: frame, headboard, mattress, pillow (blanket is drawn by the live layer)
  soft(root, 2.04, 0.34, 2.8, bed, bedding, bx, 0.1, bz, 0.04);
  for (const s of [-1, 1]) for (const z of [-1.3, 1.3]) cyl(root, 0.06, 0.05, 0.16, '#3a281c', bx + s * 0.92, 0, bz + z, 12, 'wood');
  soft(root, 2.14, 1.2, 0.14, bed, bedding, bx, 0.05, bz - 1.42, 0.05);
  for (const s of [-1, 1]) soft(root, 0.94, 0.5, 0.12, T.accent, 'leather', bx + s * 0.5, 0.68, bz - 1.33, 0.05);
  soft(root, 1.9, 0.32, 2.62, '#f7f4ee', 'cloth', bx, 0.42, bz + 0.05, 0.12);
  for (const s of [-1, 1]) {
    const pillow = soft(root, 0.82, 0.2, 0.52, '#fbf9f4', 'cloth', bx + s * 0.45, 0.7, bz - 0.95, 0.1);
    pillow.rotation.set(0.2, s * 0.05, 0);
  }
  // nightstand with a drawer, and a lamp that glows
  soft(root, 0.54, 0.54, 0.5, T.trim, 'wood', x0 + 1.3, 0.06, z0 + 1.4, 0.03);
  soft(root, 0.44, 0.2, 0.03, T.trim, 'wood', x0 + 1.3, 0.32, z0 + 1.655, 0.01);
  ball(root, 0.03, '#d9a441', x0 + 1.3, 0.42, z0 + 1.69, 'gold');
  cyl(root, 0.1, 0.13, 0.05, '#d9a441', x0 + 1.3, 0.6, z0 + 1.4, 20, 'gold');
  ball(root, 0.1, '#e8e1d2', x0 + 1.3, 0.75, z0 + 1.4, 'gloss');
  cyl(root, 0.02, 0.02, 0.24, '#d9a441', x0 + 1.3, 0.8, z0 + 1.4, 10, 'gold');
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.27, 0.3, 26, 1, true), lit('#ffd79a', 0.75));
  shade.position.set(x0 + 1.3, 1.15, z0 + 1.4);
  root.add(shade);
  ball(root, 0.09, '#fff2cf', x0 + 1.3, 1.16, z0 + 1.4).material = lit('#fff0c8', 2);
  if (alarm) alarmClock(root, x0 + 3.95, z0 + 1.4);
  decal(root, 2.4, 1.5, rug(T.blankets[(id + 2) % T.blankets.length], T.blankets[(id + 1) % T.blankets.length]), x0 + 2.5, 0.025, z0 + 5);
  extras(root, T, id, x0, z0, nice);
  // number plate on the back wall
  const plate = canvasTexture(256, 128, (c, w, h) => {
    const brass = c.createLinearGradient(0, 0, w, h);
    brass.addColorStop(0, '#f0d490');
    brass.addColorStop(0.45, '#b98a3a');
    brass.addColorStop(0.6, '#e8c878');
    brass.addColorStop(1, '#8f6526');
    c.fillStyle = brass;
    roundRect(c, 8, 8, w - 16, h - 16, 18);
    c.fill();
    c.strokeStyle = 'rgba(60,35,8,0.7)';
    c.lineWidth = 4;
    roundRect(c, 18, 18, w - 36, h - 36, 11);
    c.stroke();
    c.fillStyle = '#2c1a08';
    c.font = `bold 76px ${UI_FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(100 + id), w / 2, h / 2 + 4);
  });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshBasicMaterial({ map: plate, transparent: true, toneMapped: false }));
  p.position.set(x0 + 1.0, ROOM_H + 0.45, z0 + 0.5);
  p.rotation.x = -0.6;
  root.add(p);
}

/** What a room gets each time it's made nicer: a plant, a picture, a TV, a gold bed, then a crown and posts for a king. */
function extras(root: THREE.Group, T: Theme, id: number, x0: number, z0: number, nice: number) {
  if (nice >= 1) {
    const x = x0 + 4.7, z = z0 + 4.6;
    cyl(root, 0.26, 0.19, 0.4, '#a9573a', x, 0, z, 24, 'stone');
    grow(root, 'bush', [{ x, y: 0.32, z, s: 0.95, turn: id }]);
  }
  if (nice >= 2) {
    const art = canvasTexture(256, 160, (c, w, h) => {
      const sky = c.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, ['#7fb4d8', '#f0a860', '#6a5a9a'][id % 3]);
      sky.addColorStop(1, '#f6e6c4');
      c.fillStyle = sky;
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff3cc';
      c.beginPath();
      c.arc(60 + ((id * 41) % 130), 46, 17, 0, 7);
      c.fill();
      for (let k = 0; k < 3; k++) {
        c.fillStyle = ['#7d8f86', '#58705a', '#33492f'][k];
        c.beginPath();
        c.moveTo(0, h);
        for (let x = 0; x <= w; x += 6) c.lineTo(x, 82 + k * 24 + Math.sin(x * 0.03 + id + k * 2) * 13 + Math.sin(x * 0.09 + k) * 4);
        c.lineTo(w, h);
        c.fill();
      }
    });
    soft(root, 1.3, 0.86, 0.07, '#b98a3a', 'gold', x0 + 3.9, 1.35, z0 + 0.47, 0.03).rotation.x = -0.12;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.68), new THREE.MeshStandardMaterial({ map: art, roughness: 0.6 }));
    p.position.set(x0 + 3.9, 1.79, z0 + 0.52);
    p.rotation.x = -0.12;
    root.add(p);
  }
  if (nice >= 3) {
    const x = x0 + 1.05, z = z0 + 4.4;
    soft(root, 0.5, 0.5, 1.2, T.trim, 'wood', x - 0.1, 0.03, z, 0.03);
    const tv = soft(root, 0.07, 0.72, 1.16, '#17181a', 'gloss', x - 0.1, 0.62, z, 0.02);
    tv.rotation.z = -0.06;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.6), lit('#6fb8e8', 0.7));
    screen.rotation.y = Math.PI / 2;
    screen.position.set(x - 0.05, 0.99, z);
    root.add(screen);
  }
  if (nice >= 5) {
    const bx = x0 + 2.6, bz = z0 + 2.5;
    for (const s of [-1, 1]) {
      for (const dz of [-1.4, 1.35]) {
        cyl(root, 0.05, 0.06, 1.75, '#d9a441', bx + s * 1.05, 0, bz + dz, 14, 'gold');
        ball(root, 0.1, '#e8bd5a', bx + s * 1.05, 1.82, bz + dz, 'gold');
      }
      soft(root, 0.1, 1.1, 0.5, T.rug, 'cloth', bx + s * 1.06, 0.62, bz - 1.2, 0.04);
    }
    cyl(root, 0.3, 0.26, 0.2, '#e8bd5a', bx, 1.28, bz - 1.42, 20, 'gold');
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      ball(root, 0.06, ['#c22a3a', '#2a5ac2', '#2a9a5a'][k % 3], bx + Math.cos(a) * 0.29, 1.54, bz - 1.42 + Math.sin(a) * 0.29, 'gloss');
    }
  }
}

/** A soda machine: red cabinet, glowing window with cans, and a slot at the bottom. */
function vendingMachine(root: THREE.Group, T: Theme, v: Vending) {
  const g = new THREE.Group();
  g.position.set(v.cell[0] + 0.5, 0, v.cell[1] + 0.5);
  g.rotation.y = v.face;
  soft(g, 0.97, 1.94, 0.8, '#b3231f', 'gloss', 0, 0.04, 0, 0.05);
  soft(g, 1.0, 0.1, 0.84, '#2a2c30', 'metal', 0, 1.94, 0, 0.03);
  box(g, 0.9, 0.08, 0.74, '#17181a', 0, 0, 0);
  soft(g, 0.66, 1.1, 0.05, '#c9ced3', 'chrome', -0.12, 0.6, 0.39, 0.02);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 1.0), lit('#dcefff', 0.55));
  glass.position.set(-0.12, 1.15, 0.418);
  g.add(glass);
  const cans = ['#ffca28', '#43a047', '#1e88e5', '#8e24aa'];
  for (let row = 0; row < 3; row++) {
    for (let k = 0; k < 3; k++) {
      const x = -0.3 + k * 0.18, y = 0.75 + row * 0.32;
      cyl(g, 0.062, 0.062, 0.19, cans[(row + k) % cans.length], x, y, 0.42, 16, 'gloss');
      cyl(g, 0.052, 0.062, 0.02, '#d5dade', x, y + 0.19, 0.42, 16, 'chrome');
    }
  }
  soft(g, 0.18, 0.6, 0.04, '#33363b', 'metal', 0.33, 1.0, 0.4, 0.015);
  for (let k = 0; k < 6; k++) soft(g, 0.045, 0.045, 0.02, '#d8dce0', 'chrome', 0.3 + (k % 2) * 0.06, 1.16 + Math.floor(k / 2) * 0.09, 0.42, 0.01);
  soft(g, 0.64, 0.22, 0.04, '#9da3a9', 'chrome', 0, 0.23, 0.4, 0.02);
  box(g, 0.56, 0.15, 0.03, '#0d0e10', 0, 0.265, 0.415);
  const sign = canvasTexture(256, 96, (c, w, h) => {
    c.fillStyle = '#ffffff';
    c.font = `bold 66px ${UI_FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('SODA', w / 2, h / 2 + 4);
  });
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.3), new THREE.MeshBasicMaterial({ map: sign, transparent: true, toneMapped: false }));
  s.position.set(0, 1.8, 0.415);
  g.add(s);
  void T;
  root.add(g);
}

/** A little red twin-bell alarm clock on its own nightstand. */
function alarmClock(root: THREE.Group, x: number, z: number) {
  soft(root, 0.5, 0.6, 0.5, '#8d6e63', 'wood', x, 0, z, 0.03);
  const face = cyl(root, 0.24, 0.24, 0.14, '#b3231f', x, 0.85, z, 30, 'gloss');
  face.rotation.x = Math.PI / 2;
  const dial = cyl(root, 0.18, 0.18, 0.02, '#ffffff', x, 0.85, z + 0.07, 18);
  dial.rotation.x = Math.PI / 2;
  ball(root, 0.09, '#d9a441', x - 0.16, 1.1, z, 'gold');
  ball(root, 0.09, '#d9a441', x + 0.16, 1.1, z, 'gold');
  box(root, 0.04, 0.12, 0.02, '#212121', x, 0.85, z + 0.09);
  box(root, 0.1, 0.03, 0.02, '#212121', x + 0.04, 0.85, z + 0.09);
  cyl(root, 0.04, 0.04, 0.15, '#212121', x - 0.14, 0.6, z, 6);
  cyl(root, 0.04, 0.04, 0.15, '#212121', x + 0.14, 0.6, z, 6);
}

function landForSale(root: THREE.Group, T: Theme, i: number, j: number) {
  const x0 = i * LOT, z0 = j * LOT;
  decal(root, LOT - 0.6, LOT - 0.6, painted(dashed('rgba(255,255,255,0.16)', 'rgba(255,255,255,0.95)')), x0 + LOT / 2, 0.012, z0 + LOT / 2);
  for (const [x, z] of [[x0 + 0.4, z0 + 0.4], [x0 + LOT - 0.4, z0 + 0.4], [x0 + 0.4, z0 + LOT - 0.4], [x0 + LOT - 0.4, z0 + LOT - 0.4]]) {
    cyl(root, 0.05, 0.065, 1.2, '#8a6a4c', x, 0, z, 10, 'wood');
    soft(root, 0.5, 0.32, 0.03, T.accent2, 'cloth', x + 0.26, 0.84, z, 0.01);
  }
}

function plant(root: THREE.Object3D, T: Theme, x: number, z: number, k = 1) {
  cyl(root, 0.33 * k, 0.23 * k, 0.5 * k, T.outside === 'garden' ? '#efe7d8' : '#a9573a', x, 0, z, 28, 'stone');
  cyl(root, 0.37 * k, 0.36 * k, 0.09 * k, T.outside === 'garden' ? '#efe7d8' : '#a9573a', x, 0.45 * k, z, 28, 'stone');
  cyl(root, 0.32 * k, 0.32 * k, 0.02, '#3b2a1d', x, 0.53 * k, z, 24, 'dirt');
  const spots = [0, 1].map((n) => ({ x: x + (n - 0.5) * 0.12, y: (0.42 + n * 0.42) * k, z, s: (1 - n * 0.2) * k, turn: n * 2 }));
  grow(root, 'bush', spots);
}

/** The path from the road: worn stone slabs, each a little different. */
function path(root: THREE.Object3D, color: string, front: number) {
  for (let k = 0; k < 5; k++) {
    for (const s of [-1, 1]) {
      const m = soft(root, 1.14, 0.08, 1.2, color, 'slab', ENTRANCE_X + s * 0.61, -0.035, front + 1 + k * 1.45, 0.03);
      m.rotation.y = Math.sin(k * 5 + s) * 0.03;
    }
  }
}

let ripples: THREE.CanvasTexture | null = null;
let sea: THREE.MeshStandardMaterial | null = null;
/** Moving water. Call flow() each frame. */
function waterMat() {
  if (sea) return sea;
  const N = 256;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  // slopes of a few crossing waves that repeat at the edges
  const waves = [[1, 3, 1], [-2, 5, 0.8], [4, 4, 0.6], [7, -3, 0.45], [-5, 9, 0.35], [11, 6, 0.25], [3, -14, 0.2]];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let dx = 0, dy = 0;
      for (const [a, b, h] of waves) {
        const s = Math.cos(((a * x + b * y) / N) * Math.PI * 2 + a * 1.7 + Math.sin(((b * x - a * y) / N) * Math.PI * 2) * 0.7) * h;
        dx += (s * a) / 7;
        dy += (s * b) / 7;
      }
      const i = (y * N + x) * 4;
      img.data[i] = 128 + dx * 60;
      img.data[i + 1] = 128 + dy * 60;
      img.data[i + 2] = 230;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  ripples = new THREE.CanvasTexture(c);
  ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
  sea = new THREE.MeshStandardMaterial({ color: '#1f6f80', roughness: 0.12, metalness: 0.1, normalMap: ripples, normalScale: new THREE.Vector2(0.5, 0.5), envMapIntensity: 1.6 });
  sea.userData.keep = true;
  return sea;
}
export function flow(t: number) {
  ripples?.offset.set(t * 0.012, -t * 0.02);
}

/** Where the sea meets the sand: wet sand, shallow water and lacy foam. */
function shore() {
  const tex = canvasTexture(1024, 256, (g, w, h) => {
    const edge = (x: number, k: number) => Math.sin((x / w) * Math.PI * 4 + k) * 12 + Math.sin((x / w) * Math.PI * 10 + k * 3) * 6;
    const wet = g.createLinearGradient(0, 20, 0, 120);
    wet.addColorStop(0, 'rgba(112,84,48,0)');
    wet.addColorStop(0.5, 'rgba(112,84,48,0.5)');
    wet.addColorStop(1, 'rgba(90,110,100,0.55)');
    g.fillStyle = wet;
    g.fillRect(0, 0, w, 110);
    const shallow = g.createLinearGradient(0, 90, 0, h);
    shallow.addColorStop(0, 'rgba(120,196,190,0.75)');
    shallow.addColorStop(1, 'rgba(50,140,155,0)');
    g.fillStyle = shallow;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, 100 + edge(x, 0));
    g.lineTo(w, h);
    g.fill();
    const rng = { seed: 8 };
    for (const [y, n, k, a] of [[100, 1500, 0, 0.85], [160, 700, 2, 0.5], [205, 400, 4, 0.35]]) {
      for (let i = 0; i < n; i++) {
        const x = nextRandom(rng) * w;
        const d = nextRandom(rng) ** 2 * 26;
        g.strokeStyle = g.fillStyle = `rgba(255,255,255,${a * (1 - d / 34)})`;
        g.beginPath();
        g.arc(x, y + edge(x, k) + d, 1 + nextRandom(rng) * 3.6, 0, 7);
        if (i % 3) g.fill();
        else g.stroke();
      }
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(26, 1);
  return painted(tex, true, 0.5);
}

// ---------- outside ----------

function outside(root: THREE.Group, h: Hotel, T: Theme, reserved: Set<string>, b: ReturnType<typeof worldBounds>) {
  const rng = { seed: 1234 };
  const free = (x: number, z: number, pad = 2) => {
    for (const [dx, dz] of [[0, 0], [pad, 0], [-pad, 0], [0, pad], [0, -pad]]) {
      const i = Math.floor((x + dx) / LOT), j = Math.floor((z + dz) / LOT);
      if (reserved.has(lotKey(i, j))) return false;
    }
    if (Math.abs(x - ENTRANCE_X) < 3 && z > 10 && z < 24) return false; // the front path
    return true;
  };
  const scatter = (n: number, fn: (x: number, z: number, s: number) => void, zMax = 11) => {
    const x0 = b.x0 - 24, x1 = b.x1 + 24, z0 = b.z0 - 20;
    for (let k = 0; k < n; k++) {
      const x = x0 + nextRandom(rng) * (x1 - x0);
      const z = z0 + nextRandom(rng) * (zMax - z0);
      if (free(x, z)) fn(x, z, 0.8 + nextRandom(rng) * 0.5);
    }
  };
  const front = LOT; // z where the street row starts
  const spots = (n: number, zMax?: number) => {
    const list: Spot[] = [];
    scatter(n, (x, z, s) => list.push({ x, z, s, turn: x * 7 + z }), zMax);
    return list;
  };

  if (T.outside === 'beach') {
    decal(root, 400, 60, waterMat(), 0, -0.005, front + 40).geometry = seaGeo();
    decal(root, 400, 5, shore(), 0, 0.004, front + 11);
    path(root, '#94836c', front);
    grow(root, 'palm', spots(60));
    grow(root, 'grass', spots(120, front + 7).map((p) => ({ ...p, tint: '#e2d9a0' })));
    for (let x = b.x0 - 20; x < b.x1 + 20; x += 9) {
      if (Math.abs(x - ENTRANCE_X) < 4) continue;
      const c = T.blankets[Math.abs(Math.round(x)) % T.blankets.length];
      cyl(root, 0.04, 0.04, 2.6, '#e9e2d2', x, 0, front + 7, 12, 'wood');
      parasol(root, x, front + 7, c);
      lounger(root, x + 1.3, front + 7.2, c);
    }
  } else if (T.outside === 'city') {
    decal(root, 400, 7, mat('#4b4d50', 'asphalt'), 0, 0, front + 7.5);
    for (let x = Math.floor(b.x0 / 4) * 4 - 40; x < b.x1 + 40; x += 4) decal(root, 2, 0.16, mat('#e6e2d6', 'asphalt'), x, 0.01, front + 7.5);
    for (let k = 0; k < 7; k++) decal(root, 0.5, 5.6, mat('#e6e2d6', 'asphalt'), ENTRANCE_X - 2.4 + k * 0.8, 0.011, front + 7.5);
    soft(root, 400, 0.12, 0.26, '#b9b6ae', 'stone', 0, -0.02, front + 3.9, 0.04);
    decal(root, 400, 3.5, slabs(), 0, 0.005, front + 1.95);
    for (let x = b.x0 - 20; x < b.x1 + 20; x += 10) {
      if (Math.abs(x - ENTRANCE_X) < 3) continue;
      streetLamp(root, x, front + 3.2);
    }
    const carColors = ['#c98a1c', '#9c2b1f', '#24505a', '#d9dadb'];
    for (let x = b.x0 - 16, k = 0; x < b.x1 + 16; x += 13, k++) car(root, x, front + 6, carColors[k % carColors.length]);
    scatter(40, (x, z, s) => tower(root, x, z, 6 * s, 3 + nextRandom(rng) * 8, Math.floor(nextRandom(rng) * 3)), -2);
    grow(root, 'tree', spots(40));
  } else if (T.outside === 'garden') {
    path(root, '#cfc4b2', front);
    // a pond with lily pads off to one side of the path, and a picket fence along the front
    const pondX = ENTRANCE_X + 12;
    const pond = new THREE.Mesh(new THREE.CircleGeometry(4.2, 40), waterMat());
    pond.rotation.x = -Math.PI / 2;
    pond.position.set(pondX, 0.01, front + 6);
    pond.receiveShadow = true;
    root.add(pond);
    for (let k = 0; k < 30; k++) {
      const a = (k / 30) * Math.PI * 2, s = 0.32 + ((k * 7) % 5) * 0.06;
      const stone = ball(root, 1, ['#8d8a82', '#77756e', '#a09a8e'][k % 3], pondX + Math.cos(a) * 4.25, 0.04, front + 6 + Math.sin(a) * 4.25, 'rock');
      stone.scale.set(s * 1.2, s * 0.6, s);
      stone.rotation.y = k * 1.7;
    }
    for (const [dx, dz, s] of [[-1.5, -1, 0.5], [1.2, 0.8, 0.55], [0.2, -2.2, 0.42], [-0.7, -0.6, 0.35], [1.9, 0.2, 0.36]]) {
      const pad = new THREE.Mesh(new THREE.CircleGeometry(s, 22, 0.25, 5.8), mat('#3f7a35', 'leaves'));
      pad.rotation.x = -Math.PI / 2;
      pad.rotation.z = dx * 3;
      pad.position.set(pondX + dx, 0.03, front + 6 + dz);
      pad.receiveShadow = true;
      root.add(pad);
    }
    grow(root, 'flower', [{ x: pondX - 1.4, y: -0.36, z: front + 5, s: 1.1, turn: 0, tint: '#ffd0e4' }, { x: pondX + 1.2, y: -0.36, z: front + 6.8, s: 1.1, turn: 1, tint: '#fff4fa' }]);
    const pickets: number[] = [];
    for (let x = b.x0 - 20; x < b.x1 + 20; x += 0.4) if (Math.abs(x - ENTRANCE_X) >= 2.2) pickets.push(x);
    fence(root, pickets, front + 10);
    const petals = ['#ec6f9a', '#ffc93a', '#ffffff', '#a86bd0', '#ff7a4a', '#d8323f'];
    grow(root, 'tree', spots(45));
    grow(root, 'grass', spots(420, front + 9));
    grow(root, 'bush', spots(26, front + 9));
    grow(root, 'flower', spots(260, front + 9).map((p) => ({ ...p, tint: petals[Math.floor(nextRandom(rng) * petals.length)] })));
  } else if (T.outside === 'desert') {
    path(root, '#a9875a', front);
    // an oasis beside the path
    const poolX = ENTRANCE_X + 12;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(4.4, 40), waterMat());
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(poolX, 0.01, front + 6.5);
    pool.receiveShadow = true;
    root.add(pool);
    const rim: Spot[] = [];
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * Math.PI * 2;
      const at = { x: poolX + Math.cos(a) * 4.6, z: front + 6.5 + Math.sin(a) * 4.6 };
      rim.push({ ...at, s: 1.1 + (k % 3) * 0.2, turn: k, tint: '#b8c878' });
      if (k % 4 === 0) {
        const stone = ball(root, 1, '#b98a5a', at.x, 0.05, at.z, 'rock');
        stone.scale.set(0.5, 0.28, 0.42);
        stone.rotation.y = k;
      }
    }
    grow(root, 'grass', rim);
    grow(root, 'palm', [{ x: poolX - 4.8, z: front + 3.8, s: 1.1, turn: 0.4 }, { x: poolX + 5, z: front + 5, s: 0.95, turn: 2.6 }, { x: poolX + 1, z: front + 1.6, s: 1, turn: 4 }, ...spots(16)]);
    for (const p of spots(34, front + 9)) {
      const s = p.s * 0.55;
      const rock = ball(root, 1, ['#b47a48', '#c48d58', '#9c663c'][Math.floor(p.s * 30) % 3], p.x, 0.08, p.z, 'rock');
      rock.scale.set(s * 1.5, s * 0.85, s * 1.1);
      rock.rotation.y = p.turn;
    }
    for (const p of spots(42, front + 9)) cactus(root, p.x, p.z, p.s, p.turn);
    grow(root, 'grass', spots(90, front + 9).map((p) => ({ ...p, tint: '#e0c890' })));
  } else if (T.outside === 'jungle') {
    path(root, '#7d6a4a', front);
    const river = decal(root, 400, 60, waterMat(), 0, 0.01, front + 13);
    river.geometry = seaGeo();
    river.scale.y = 0.1;
    for (let x = b.x0 - 20; x < b.x1 + 20; x += 1.7) {
      const stone = ball(root, 1, ['#6f7468', '#5c6156', '#82877a'][Math.abs(Math.round(x)) % 3], x, 0.02, front + 10 + Math.sin(x) * 0.25, 'rock');
      stone.scale.set(0.7, 0.32, 0.45);
      stone.rotation.y = x * 2;
    }
    const flowers = ['#ff6a4a', '#ffb52a', '#c86ae0', '#ff5f8f'];
    grow(root, 'tree', spots(80).map((p) => ({ ...p, s: p.s * 1.35 })));
    grow(root, 'palm', spots(50));
    grow(root, 'bush', spots(110, front + 9));
    grow(root, 'grass', spots(420, front + 9));
    grow(root, 'flower', spots(120, front + 9).map((p) => ({ ...p, tint: flowers[Math.floor(nextRandom(rng) * flowers.length)] })));
  } else {
    path(root, '#8f949b', front);
    grow(root, 'pine', spots(95, front + 12), true);
    for (const p of spots(26, front + 12)) {
      const s = p.s * 0.5;
      const rock = ball(root, 1, '#7d7f84', p.x, 0.1, p.z, 'rock');
      rock.scale.set(s * 1.3, s * 0.8, s);
      const cap = ball(root, 1, '#f6f9fd', p.x, 0.1 + s * 0.32, p.z, 'snow');
      cap.scale.set(s * 1.15, s * 0.6, s * 0.9);
      rock.rotation.y = cap.rotation.y = p.turn;
    }
    snowman(root, ENTRANCE_X + 5, front + 4);
  }
  void h;
}

function cactus(root: THREE.Object3D, x: number, z: number, s: number, turn: number) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = turn;
  g.scale.setScalar(s);
  root.add(g);
  const green = '#5c7f45';
  cyl(g, 0.2, 0.23, 1.6, green, 0, 0, 0, 14, 'leather');
  ball(g, 0.2, green, 0, 1.6, 0, 'leather');
  for (const [side, y, h] of [[-1, 0.7, 0.6], [1, 0.95, 0.45]]) {
    const arm = cyl(g, 0.11, 0.11, 0.42, green, side * 0.32, y, 0, 12, 'leather');
    arm.rotation.z = Math.PI / 2;
    ball(g, 0.115, green, side * 0.52, y + 0.21, 0, 'leather');
    cyl(g, 0.1, 0.115, h, green, side * 0.52, y + 0.21, 0, 12, 'leather');
    ball(g, 0.1, green, side * 0.52, y + 0.21 + h, 0, 'leather');
  }
}

function seaGeo() {
  const g = new THREE.PlaneGeometry(400, 60);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 60, uv.getY(i) * 9);
  return g;
}

function parasol(root: THREE.Object3D, x: number, z: number, color: string) {
  for (let k = 0; k < 10; k++) {
    const wedge = new THREE.Mesh(new THREE.SphereGeometry(1.75, 4, 6, (k / 10) * Math.PI * 2, Math.PI / 5, 0, 0.95), mat(k % 2 ? color : '#f3ecdd', 'cloth'));
    (wedge.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    wedge.position.set(x, 0.95, z);
    wedge.castShadow = true;
    root.add(wedge);
  }
  ball(root, 0.06, '#e9e2d2', x, 2.74, z);
}

function lounger(root: THREE.Object3D, x: number, z: number, color: string) {
  const seat = soft(root, 0.76, 0.09, 1.35, color, 'cloth', x, 0.36, z + 0.35, 0.04);
  seat.receiveShadow = true;
  const back = soft(root, 0.76, 0.09, 0.8, color, 'cloth', x, 0.58, z - 0.6, 0.04);
  back.rotation.x = 0.62;
  soft(root, 0.5, 0.12, 0.22, '#f3ecdd', 'cloth', x, 0.82, z - 0.76, 0.05).rotation.x = 0.62;
  for (const s of [-1, 1]) {
    soft(root, 0.06, 0.07, 1.9, '#a67c52', 'wood', x + s * 0.4, 0.3, z + 0.05, 0.02);
    for (const dz of [-0.7, 0.9]) box(root, 0.06, 0.3, 0.06, '#a67c52', x + s * 0.4, 0, z + dz, 0, 'wood');
  }
}

function slabs() {
  const tex = canvasTexture(512, 512, (g, w, h) => {
    g.drawImage(tinted('concrete', '#b9b7b1'), 0, 0, w, h);
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        g.fillStyle = (x + y) % 2 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.07)';
        g.fillRect(x * 256, y * 256, 256, 256);
        g.strokeStyle = 'rgba(40,38,34,0.55)';
        g.lineWidth = 4;
        g.strokeRect(x * 256, y * 256, 256, 256);
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(200, 1.75);
  return painted(tex, false, 0.9);
}

function streetLamp(root: THREE.Object3D, x: number, z: number) {
  const iron = '#2a2e31';
  cyl(root, 0.13, 0.17, 0.4, iron, x, 0, z, 16, 'metal');
  cyl(root, 0.05, 0.075, 3, iron, x, 0.4, z, 14, 'metal');
  cyl(root, 0.16, 0.07, 0.16, iron, x, 3.35, z, 16, 'metal');
  ball(root, 0.24, '#fff', x, 3.7, z).material = lit('#ffeebd', 1.1);
  cyl(root, 0.03, 0.2, 0.14, iron, x, 3.9, z, 16, 'metal');
}

const fronts: THREE.MeshStandardMaterial[] = [];
/** A city block: windows on every side, and a flat roof with a rim, vents and a water tank. */
function tower(root: THREE.Object3D, x: number, z: number, w: number, h: number, style: number) {
  if (!fronts[style]) {
    const map = canvasTexture(512, 512, (g, cw, ch) => {
      facade(g, 0, 0, cw, ch, style * 13 + 5, false, 60);
    });
    fronts[style] = new THREE.MeshStandardMaterial({ map, roughness: 0.75 });
    fronts[style].userData.keep = true;
  }
  const geo = new THREE.BoxGeometry(w, h, w);
  // keep the windows the same size however tall the block is
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), 1 - (1 - uv.getY(i)) * Math.min(1, h / 8));
  const roof = mat(['#7d7a75', '#8b8379', '#6d7176'][style], 'concrete');
  const m = new THREE.Mesh(geo, [fronts[style], fronts[style], roof, roof, fronts[style], fronts[style]]);
  m.position.set(x, h / 2, z);
  m.castShadow = m.receiveShadow = true;
  root.add(m);
  for (const s of [-1, 1]) {
    box(root, w + 0.1, 0.3, 0.16, '#a29c92', x, h - 0.05, z + (s * w) / 2, 0, 'concrete');
    box(root, 0.16, 0.3, w + 0.1, '#a29c92', x + (s * w) / 2, h - 0.05, z, 0, 'concrete');
  }
  soft(root, w * 0.22, 0.5, w * 0.16, '#a9adb0', 'metal', x - w * 0.2, h, z + w * 0.15, 0.04);
  cyl(root, 0.14, 0.14, 0.06, '#2a2c2e', x - w * 0.2, h + 0.5, z + w * 0.15, 18, 'metal');
  if (style === 1) {
    cyl(root, w * 0.13, w * 0.13, 0.9, '#7a5638', x + w * 0.22, h + 0.35, z - w * 0.18, 20, 'wood');
    cyl(root, 0.03, w * 0.15, 0.35, '#5b5f63', x + w * 0.22, h + 1.25, z - w * 0.18, 20, 'metal');
  }
}

/** A white wooden fence, all its boards drawn together. */
function fence(root: THREE.Object3D, xs: number[], z: number) {
  const shape = new THREE.Shape([[-0.075, 0], [0.075, 0], [0.075, 0.74], [0, 0.86], [-0.075, 0.74]].map(([x, y]) => new THREE.Vector2(x, y)));
  const boards = new THREE.InstancedMesh(new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 }), mat('#f1ede3', 'wood'), xs.length);
  xs.forEach((x, i) => boards.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, z)));
  boards.castShadow = boards.receiveShadow = true;
  boards.frustumCulled = false;
  root.add(boards);
  const cut = xs.findIndex((x, i) => i > 0 && x - xs[i - 1] > 1);
  const runs = cut < 0 ? [xs] : [xs.slice(0, cut), xs.slice(cut)];
  for (const run of runs) {
    const a = run[0], b = run[run.length - 1];
    for (const y of [0.22, 0.56]) box(root, b - a, 0.08, 0.04, '#f1ede3', (a + b) / 2, y, z - 0.02, 0, 'wood');
  }
}

const bodies = new Map<string, THREE.MeshPhysicalMaterial>();
function car(root: THREE.Object3D, x: number, z: number, color: string) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  root.add(g);
  let coat = bodies.get(color);
  if (!coat) {
    coat = new THREE.MeshPhysicalMaterial({ color, metalness: 0.35, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.08 });
    coat.userData.keep = true;
    bodies.set(color, coat);
  }
  // the side view, pushed out to the car's width with rounded edges
  const side = (line: [number, number][], wide: number, m: THREE.Material, r: number) => {
    const s = new THREE.Shape(new THREE.SplineCurve([...line, line[0]].map(([a, b]) => new THREE.Vector2(a, b))).getPoints(70));
    const geo = new THREE.ExtrudeGeometry(s, { depth: wide - r * 2, bevelSize: r, bevelThickness: r, bevelSegments: 4, curveSegments: 20 });
    geo.translate(0, 0, -(wide - r * 2) / 2);
    const o = new THREE.Mesh(geo, m);
    o.castShadow = o.receiveShadow = true;
    g.add(o);
  };
  side([[-1.9, 0.38], [-1.95, 0.7], [-1.86, 0.92], [-1.3, 0.98], [0, 0.98], [0.9, 0.96], [1.65, 0.86], [1.92, 0.66], [1.92, 0.4], [1.2, 0.32], [0, 0.3], [-1.2, 0.32]], 1.84, coat, 0.1);
  side([[-1.45, 0.96], [-1.05, 1.36], [-0.6, 1.47], [0.1, 1.45], [0.5, 1.3], [0.98, 0.96], [0, 0.93]], 1.58, mat('#161c22', 'gloss'), 0.1);
  side([[-1.02, 1.42], [-0.6, 1.5], [0.05, 1.49], [0.28, 1.42], [-0.4, 1.41]], 1.4, coat, 0.05);
  for (const s of [-1, 1]) {
    for (const dx of [-1.2, 1.2]) {
      const tyre = cyl(g, 0.36, 0.36, 0.24, '#17181a', dx, 0, s * 0.84, 28, 'leather');
      const rim = cyl(g, 0.23, 0.23, 0.02, '#c3c8cd', dx, 0, s * 0.965, 20, 'chrome');
      const hub = cyl(g, 0.07, 0.07, 0.03, '#3a3d41', dx, 0, s * 0.975, 12, 'metal');
      for (const w of [tyre, rim, hub]) {
        w.rotation.x = Math.PI / 2;
        w.position.y = 0.36;
      }
    }
    ball(g, 1, '#fff', 1.9, 0.68, s * 0.62).scale.set(0.07, 0.09, 0.17);
    (g.children[g.children.length - 1] as THREE.Mesh).material = lit('#fff6dc', 0.6);
    ball(g, 1, '#a01818', -1.93, 0.76, s * 0.64).scale.set(0.06, 0.08, 0.17);
    (g.children[g.children.length - 1] as THREE.Mesh).material = lit('#c21d1d', 0.5);
    soft(g, 0.12, 0.09, 0.14, '#1a1c1e', 'gloss', 0.62, 0.98, s * 0.95, 0.03);
  }
}

function snowman(root: THREE.Object3D, x: number, z: number) {
  ball(root, 0.8, '#f7fafd', x, 0.62, z, 'snow').scale.y = 0.72;
  ball(root, 0.55, '#f7fafd', x, 1.5, z, 'snow').scale.y = 0.5;
  ball(root, 0.36, '#f7fafd', x, 2.18, z, 'snow');
  for (const y of [1.3, 1.52, 1.74]) ball(root, 0.045, '#17181a', x, y, z + 0.54, 'rock');
  for (const s of [-1, 1]) {
    ball(root, 0.042, '#17181a', x + s * 0.12, 2.27, z + 0.33, 'rock');
    const arm = cyl(root, 0.018, 0.035, 0.95, '#5a4030', x + s * 0.88, 1.35, z, 8, 'bark');
    arm.rotation.z = s * -1.05;
    for (const k of [-1, 1]) {
      const twig = cyl(root, 0.01, 0.016, 0.26, '#5a4030', x + s * 1.32, 1.98, z, 6, 'bark');
      twig.rotation.z = s * -1.05 + k * 0.6;
    }
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.42, 14), mat('#d9691f', 'bark'));
  nose.rotation.x = Math.PI / 2 + 0.1;
  nose.position.set(x, 2.17, z + 0.52);
  nose.castShadow = true;
  root.add(nose);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.085, 12, 30), mat('#a5281f', 'cloth'));
  scarf.rotation.x = Math.PI / 2;
  scarf.position.set(x, 1.92, z);
  scarf.castShadow = true;
  root.add(scarf);
  soft(root, 0.17, 0.58, 0.06, '#a5281f', 'cloth', x + 0.18, 1.35, z + 0.44, 0.03).rotation.x = -0.12;
  cyl(root, 0.42, 0.42, 0.03, '#1b1b1e', x, 2.44, z, 28, 'cloth');
  cyl(root, 0.27, 0.25, 0.4, '#1b1b1e', x, 2.46, z, 28, 'cloth');
  cyl(root, 0.262, 0.262, 0.08, '#a5281f', x, 2.48, z, 28, 'cloth');
}
