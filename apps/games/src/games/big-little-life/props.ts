// The shapes of Big Little Life: buildings, furniture, everything around town, pets, rides and the things that show up
// because of a choice. Still things go through `Shapes`, which melts many colored pieces into one mesh.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon } from '../zombie-invasion/models';
import { BUILDINGS, DOOR, LOW, WALLS, type Building, type Item } from './world';

export const paint = toon({ color: '#ffffff', vertexColors: true, side: THREE.DoubleSide });
/** Windows and lamps: they light up at night. */
export const glass = new THREE.MeshBasicMaterial({ color: '#bfe6f5' });
export const lampMat = new THREE.MeshBasicMaterial({ color: '#fff6d8' });
/** Glowing things that always shine. */
export const glow = (c: string, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o >= 1 });

const cache = new Map<string, THREE.BufferGeometry>();
const geo = (k: string, f: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) { g = f(); g = g.index ? g.toNonIndexed() : g; cache.set(k, g); } return g; };
const tmpC = new THREE.Color(), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);

export class Shapes {
  private parts: THREE.BufferGeometry[] = [];
  private shine: THREE.BufferGeometry[] = [];
  private lamps: THREE.BufferGeometry[] = [];
  private base = new THREE.Matrix4();
  /** Everything added next is placed around here, turned by r. */
  at(x: number, y: number, z: number, r = 0, s = 1) { this.base.makeRotationY(r).scale(new THREE.Vector3(s, s, s)).setPosition(x, y, z); return this; }
  put(g: THREE.BufferGeometry, c: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, to: 'paint' | 'glass' | 'lamp' = 'paint') {
    const n = new THREE.BufferGeometry();
    n.setAttribute('position', g.getAttribute('position').clone()); n.setAttribute('normal', g.getAttribute('normal').clone());
    tmpM.compose(new THREE.Vector3(x, y, z), tmpQ.setFromEuler(tmpE.set(rx, ry, rz)), ONE).premultiply(this.base);
    n.applyMatrix4(tmpM);
    if (to !== 'paint') { (to === 'glass' ? this.shine : this.lamps).push(n); return this; }
    tmpC.set(c);
    const k = n.getAttribute('position').count, a = new Float32Array(k * 3);
    for (let i = 0; i < k; i++) { a[i * 3] = tmpC.r; a[i * 3 + 1] = tmpC.g; a[i * 3 + 2] = tmpC.b; }
    n.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.parts.push(n);
    return this;
  }
  box(w: number, h: number, d: number, c: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { return this.put(geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), c, x, y, z, rx, ry, rz); }
  /** A box with soft edges. */
  soft(w: number, h: number, d: number, c: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, r = 0.08) { return this.put(geo(`s${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1))), c, x, y, z, rx, ry, rz); }
  cyl(r0: number, r1: number, h: number, c: string, x: number, y: number, z: number, n = 14, rx = 0, ry = 0, rz = 0) { return this.put(geo(`c${r0},${r1},${h},${n}`, () => new THREE.CylinderGeometry(r0, r1, h, n)), c, x, y, z, rx, ry, rz); }
  ball(r: number, c: string, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) { return this.put(geo(`o${r},${sx},${sy},${sz}`, () => new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz)), c, x, y, z); }
  ring(r: number, t: number, c: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { return this.put(geo(`t${r},${t}`, () => new THREE.TorusGeometry(r, t, 8, 24)), c, x, y, z, rx, ry, rz); }
  cone(r: number, h: number, c: string, x: number, y: number, z: number, n = 14, rx = 0, ry = 0, rz = 0) { return this.cyl(0, r, h, c, x, y, z, n, rx, ry, rz); }
  pane(w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) { return this.put(geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), '', x, y, z, 0, ry, 0, 'glass'); }
  lamp(r: number, x: number, y: number, z: number) { return this.put(geo(`o${r},1,1,1`, () => new THREE.SphereGeometry(r, 14, 10)), '', x, y, z, 0, 0, 0, 'lamp'); }
  /** A roof: a triangle all the way along x. */
  roof(w: number, h: number, d: number, c: string, x: number, y: number, z: number) {
    return this.put(geo(`r${w},${h},${d}`, () => { const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]); return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2); }), c, x, y, z);
  }
  done(shadow = true): THREE.Group {
    const g = new THREE.Group();
    const add = (l: THREE.BufferGeometry[], m: THREE.Material, sh: boolean) => { if (!l.length) return; const o = new THREE.Mesh(mergeGeometries(l)!, m); o.castShadow = sh; o.receiveShadow = sh; g.add(o); for (const p of l) p.dispose(); };
    add(this.parts, paint, shadow); add(this.shine, glass, false); add(this.lamps, lampMat, false);
    return g;
  }
}

export function textTexture(text: string, o: { w?: number; h?: number; bg?: string; fg?: string; size?: number } = {}) {
  const cv = document.createElement('canvas'); cv.width = o.w ?? 512; cv.height = o.h ?? 112;
  const c = cv.getContext('2d')!;
  if (o.bg) { c.fillStyle = o.bg; c.beginPath(); c.roundRect(4, 4, cv.width - 8, cv.height - 8, 26); c.fill(); }
  c.fillStyle = o.fg ?? '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  let s = o.size ?? 62; do { c.font = `800 ${s}px "Trebuchet MS", system-ui, sans-serif`; s -= 3; } while (c.measureText(text).width > cv.width - 50 && s > 16);
  c.fillText(text, cv.width / 2, cv.height / 2 + 4);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------- buildings ----------

export interface HouseLook { wall?: string; roof?: string; castle?: boolean; rainbow?: boolean; garden?: boolean }
const RAINBOW = ['#e0443c', '#f08a3a', '#f0c43a', '#3cb85a', '#3c7be0', '#9a5ae0'];
export const heightOf = (b: Building) => b.tall ?? 2.9;

/** `low` is what always shows (floor and knee-high walls); `up` is lifted off when you look inside. */
export function buildHouse(i: number, look: HouseLook = {}): { low: THREE.Group; up: THREE.Group } {
  const b = BUILDINGS[i], H = heightOf(b), wall = look.wall ?? b.wall, roof = look.roof ?? b.roof;
  const lo = new Shapes(), up = new Shapes();
  lo.box(b.w, 0.08, b.d, b.floor, b.x, 0, b.z);
  // floor boards
  const dark = '#' + tmpC.set(b.floor).multiplyScalar(0.86).getHexString();
  for (let z = -b.d / 2 + 1; z < b.d / 2; z += 1) lo.box(b.w, 0.01, 0.05, dark, b.x, 0.042, b.z + z);
  lo.box(DOOR + 0.6, 0.06, 1, '#b9b2a6', b.x + b.door, 0.01, b.z + b.d / 2 + 0.55);
  let n = 0;
  for (const w of WALLS) if (w.b === i) {
    const wx = w.x1 - w.x0, wz = w.z1 - w.z0, x = (w.x0 + w.x1) / 2, z = (w.z0 + w.z1) / 2;
    const c = look.rainbow && !w.inner ? RAINBOW[n++ % 6] : w.inner ? '#fbf3e4' : wall;
    lo.box(wx, LOW, wz, c, x, LOW / 2, z);
    lo.box(wx + 0.06, 0.07, wz + 0.06, '#ffffff', x, LOW, z);
    if (look.rainbow && !w.inner) for (let k = 0; k < 4; k++) up.box(wx, (H - LOW) / 4, wz, RAINBOW[(n + k) % 6], x, LOW + (H - LOW) * (k + 0.5) / 4, z);
    else up.box(wx, H - LOW, wz, c, x, (H + LOW) / 2, z);
    if (!w.inner) {
      const long = Math.max(wx, wz), along = wx > wz, count = Math.max(1, Math.floor(long / 3.4));
      for (let k = 0; k < count; k++) {
        const o = ((k + 0.5) / count - 0.5) * long, px = along ? x + o : x, pz = along ? z : z + o;
        const g = (W: number, h: number, t: number, col: string, y: number) => up.box(along ? W : t, h, along ? t : W, col, px, y, pz);
        g(1.5, 1.2, 0.34, '#ffffff', 1.75);
        up.pane(along ? 1.26 : 0.4, 0.96, along ? 0.4 : 1.26, px, 1.75, pz);
        g(0.07, 0.96, 0.44, '#ffffff', 1.75); g(1.26, 0.07, 0.44, '#ffffff', 1.75);
        g(1.7, 0.12, 0.6, '#ffffff', 1.1);
      }
    }
  }
  const dz = b.z + b.d / 2, dx = b.x + b.door;
  up.box(DOOR, H - 2.15, 0.25, look.rainbow ? RAINBOW[2] : wall, dx, (H + 2.15) / 2, dz);
  for (const s of [-1, 1]) { up.box(0.16, 1.3, 0.36, '#ffffff', dx + s * DOOR / 2, 1.55, dz); lo.box(0.16, LOW, 0.36, '#ffffff', dx + s * DOOR / 2, LOW / 2, dz); }
  up.box(DOOR + 0.3, 0.16, 0.4, '#ffffff', dx, 2.2, dz);
  // the door stands open
  lo.box(0.1, LOW, 1.1, '#7a4a2b', dx - DOOR / 2 - 0.02, LOW / 2, dz + 0.62); up.box(0.1, 1.15, 1.1, '#7a4a2b', dx - DOOR / 2 - 0.02, LOW + 0.575, dz + 0.62);
  if (look.castle) {
    up.box(b.w + 0.5, 0.3, b.d + 0.5, '#b7bcc6', b.x, H + 0.1, b.z);
    for (let x = -b.w / 2; x <= b.w / 2 + 0.1; x += 1.5) for (const s of [-1, 1]) up.box(0.75, 0.6, 0.4, '#c9ced6', b.x + x, H + 0.5, b.z + s * b.d / 2);
    for (let z = -b.d / 2; z <= b.d / 2 + 0.1; z += 1.5) for (const s of [-1, 1]) up.box(0.4, 0.6, 0.75, '#c9ced6', b.x + s * b.w / 2, H + 0.5, b.z + z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = b.x + sx * b.w / 2, z = b.z + sz * b.d / 2;
      lo.cyl(1.05, 1.15, LOW, '#b7bcc6', x, LOW / 2, z); up.cyl(1.05, 1.05, 3.8, '#c9ced6', x, LOW + 1.9, z).cone(1.4, 2, RAINBOW[sx > 0 ? 0 : 4], x, LOW + 4.8, z).cyl(0.04, 0.04, 1.2, '#6b4a30', x, LOW + 6.2, z).box(0.8, 0.45, 0.04, '#f0c43a', x + 0.42, LOW + 6.5, z);
    }
  } else {
    const rh = b.d * 0.3;
    if (look.rainbow) for (let k = 0; k < 6; k++) up.roof((b.w + 1.4) / 6, rh, b.d + 1.4, RAINBOW[k], b.x + (k - 2.5) * (b.w + 1.4) / 6, H, b.z);
    else { up.roof(b.w + 1.4, rh, b.d + 1.4, roof, b.x, H, b.z); up.roof(b.w + 0.1, rh * 0.86, b.d + 0.1, wall, b.x, H + 0.01, b.z); }
    up.box(b.w + 1.5, 0.14, 0.3, '#ffffff', b.x, H, b.z + b.d / 2 + 0.7);
    if (b.id === 'home') up.box(1, 2, 1, '#a8553d', b.x + 4.6, H + 2.2, b.z - 2.4).box(1.2, 0.25, 1.2, '#f4ead8', b.x + 4.6, H + 3.2, b.z - 2.4);
  }
  if (look.garden) for (let k = 0; k < 46; k++) {
    const s = k % 2 ? 1 : -1, x = b.x + ((k * 0.37) % 1 - 0.5) * (b.w + 1), z = s > 0 ? b.z + b.d / 2 + 0.5 : b.z + ((k * 0.61) % 1 - 0.5) * b.d, col = ['#ff7eb6', '#f0c43a', '#ffffff', '#e0443c', '#b48aff'][k % 5];
    if (s > 0) { if (Math.abs(x - dx) > 1.8) { lo.cyl(0.03, 0.03, 0.5, '#3c8a3a', x, 0.25, z, 5); lo.ball(0.17, col, x, 0.55, z); } up.ball(0.24, col, b.x + ((k * 0.53) % 1 - 0.5) * (b.w + 1.2), H + 0.25, b.z + b.d / 2 + 0.7); }
    else { const px = b.x + (k % 4 ? 1 : -1) * (b.w / 2 + 0.4); lo.cyl(0.03, 0.03, 0.5, '#3c8a3a', px, 0.25, z, 5); lo.ball(0.17, col, px, 0.55, z); up.ball(0.3, '#5aa84a', px, 1.1 + ((k * 0.7) % 1) * 1.6, z); }
  }
  if (b.id === 'townhall') {
    up.box(3, 3.4, 3, '#f6ead2', b.x, H + 3.4, b.z).cone(2.5, 2.4, b.roof, b.x, H + 6.3, b.z, 4, 0, Math.PI / 4);
    up.cyl(1, 1, 0.12, '#ffffff', b.x, H + 3.8, b.z + 1.52, 24, Math.PI / 2).box(0.08, 0.7, 0.05, '#2c2c34', b.x, H + 4.1, b.z + 1.62).box(0.5, 0.08, 0.05, '#2c2c34', b.x + 0.22, H + 3.8, b.z + 1.62);
    for (const x of [-4.8, -2.4, 2.4, 4.8]) { up.cyl(0.24, 0.26, H - LOW, '#ffffff', b.x + x, (H + LOW) / 2, dz + 0.7); lo.cyl(0.28, 0.3, LOW, '#ffffff', b.x + x, LOW / 2, dz + 0.7); }
  }
  if (b.id === 'hospital') up.box(1.8, 0.5, 0.12, '#e0443c', b.x + 3.8, H - 0.5, dz + 0.2).box(0.5, 1.8, 0.12, '#e0443c', b.x + 3.8, H - 0.5, dz + 0.2);
  const upG = up.done();
  if (b.id !== 'home' && b.id !== 'friend') {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.96), new THREE.MeshBasicMaterial({ map: textTexture(`${b.icon} ${b.name}`, { bg: '#2f3a4a' }), transparent: true }));
    s.position.set(dx, H - 0.24, dz + (b.id === 'townhall' ? 1.05 : 0.3)); upG.add(s);
  }
  return { low: lo.done(), up: upG };
}

// ---------- things ----------

export function item(s: Shapes, i: Item, y: number) {
  const r = i.r ?? 0, c = i.c ?? '#a8693c';
  s.at(i.x, y, i.z, r);
  const legs = (w: number, d: number, h: number, col: string) => { for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(0.1, h, 0.1, col, a * w / 2, h / 2, b * d / 2); };
  switch (i.k) {
    case 'sofa': s.soft(2.7, 0.45, 1.1, c, 0, 0.3, 0).soft(2.7, 0.7, 0.35, c, 0, 0.7, -0.42).soft(0.35, 0.65, 1.1, c, -1.25, 0.45, 0).soft(0.35, 0.65, 1.1, c, 1.25, 0.45, 0).soft(0.5, 0.45, 0.2, '#f0c43a', -0.7, 0.72, -0.1, -0.25).soft(0.5, 0.45, 0.2, '#ff8a6a', 0.7, 0.72, -0.1, -0.25); break;
    case 'tv': s.box(1.6, 0.4, 0.5, '#8a5a3a', 0, 0.2, 0).soft(1.4, 0.9, 0.12, '#23262e', 0, 0.95, 0).box(1.24, 0.74, 0.02, '#6fd0f0', 0, 0.95, 0.07).ball(0.16, '#f0c43a', -0.3, 0.98, 0.08, 1, 1, 0.2).box(1.24, 0.2, 0.02, '#6ac06a', 0, 0.68, 0.075); break;
    case 'rug': s.cyl(1.7, 1.7, 0.03, c, 0, 0.05, 0, 28).cyl(1.25, 1.25, 0.035, '#fff4e0', 0, 0.055, 0, 28).cyl(0.85, 0.85, 0.04, c, 0, 0.06, 0, 28); break;
    case 'plant': s.cyl(0.26, 0.2, 0.4, '#d97a4a', 0, 0.2, 0); for (let k = 0; k < 6; k++) s.ball(0.24, k % 2 ? '#4aa850' : '#5cbf5e', Math.cos(k) * 0.2, 0.6 + (k % 3) * 0.18, Math.sin(k * 2) * 0.2, 1, 1.2, 1); break;
    case 'fridge': s.soft(0.95, 1.9, 0.9, '#f4f7fa', 0, 0.95, 0).box(0.96, 0.03, 0.92, '#b9c3cc', 0, 1.2, 0).box(0.05, 0.4, 0.06, '#9aa6b0', -0.35, 1.5, 0.48).box(0.05, 0.5, 0.06, '#9aa6b0', -0.35, 0.85, 0.48).box(0.2, 0.2, 0.02, '#f0c43a', 0.15, 1.5, 0.46).box(0.16, 0.16, 0.02, '#ff7eb6', 0.25, 0.9, 0.46); break;
    case 'counter': s.box(3.6, 0.8, 0.85, '#e8eef0', 0, 0.4, 0).box(3.7, 0.08, 0.95, '#7a5238', 0, 0.84, 0).box(0.9, 0.03, 0.6, '#3a3f4a', -0.9, 0.89, 0); for (const [a, b] of [[-1.1, -0.15], [-0.7, 0.15]]) s.ring(0.13, 0.02, '#e0605a', a, 0.92, b, Math.PI / 2); s.cyl(0.2, 0.18, 0.2, '#d0463c', -1.1, 1, -0.15).ball(0.13, '#e0443c', 0.6, 0.98, 0).ball(0.13, '#8ac04a', 0.82, 0.98, 0.12).cyl(0.14, 0.12, 0.36, '#e8c66a', 1.35, 1.05, -0.1); break;
    case 'table': s.soft(i.w, 0.1, i.d, c, 0, 0.72, 0); legs(i.w - 0.3, i.d - 0.25, 0.7, c); s.cyl(0.2, 0.2, 0.03, '#ffffff', -0.35, 0.79, 0).cyl(0.2, 0.2, 0.03, '#ffffff', 0.35, 0.79, 0).cyl(0.08, 0.06, 0.16, '#3c8fb0', 0, 0.85, 0.2); break;
    case 'roundtable': s.cyl(0.6, 0.6, 0.08, '#ffffff', 0, 0.74, 0, 20).cyl(0.07, 0.07, 0.7, '#5a4036', 0, 0.36, 0).cyl(0.35, 0.35, 0.05, '#5a4036', 0, 0.03, 0).cyl(0.09, 0.07, 0.16, '#e07a5a', 0.15, 0.86, 0).cyl(0.09, 0.07, 0.16, '#5a9ae0', -0.2, 0.86, 0.1); for (const a of [0, 2.1, 4.2]) s.cyl(0.24, 0.24, 0.07, '#e0605a', Math.cos(a) * 1, 0.45, Math.sin(a) * 1).cyl(0.04, 0.04, 0.45, '#5a4036', Math.cos(a) * 1, 0.22, Math.sin(a) * 1); break;
    case 'bed': s.soft(1.7, 0.4, 2.7, '#8a5a3a', 0, 0.25, 0).soft(1.6, 0.28, 2.6, '#ffffff', 0, 0.5, 0).soft(1.66, 0.3, 1.8, c, 0, 0.53, 0.42).soft(1.1, 0.2, 0.5, '#fff4e0', 0, 0.72, -0.95).soft(1.7, 1.1, 0.16, '#8a5a3a', 0, 0.55, -1.36); for (const [a, b] of [[-0.4, 0.1], [0.3, 0.6], [-0.2, 1]]) s.ball(0.1, '#f0c43a', a, 0.68, b, 1, 0.2, 1); break;
    case 'wardrobe': s.soft(1.8, 2, 0.75, '#c08a55', 0, 1, 0).box(0.04, 1.7, 0.02, '#7a5238', 0, 1.02, 0.38).box(0.6, 1.4, 0.02, '#cfeaf5', -0.44, 1.05, 0.385).ball(0.05, '#f0c43a', 0.1, 1, 0.4); break;
    case 'tub': s.soft(2.3, 0.7, 1.05, '#ffffff', 0, 0.4, 0, 0, 0, 0, 0.25).soft(2, 0.1, 0.78, '#8fd8f0', 0, 0.72, 0); for (let k = 0; k < 9; k++) s.ball(0.13, '#ffffff', -0.8 + k * 0.2, 0.8, Math.sin(k * 3) * 0.2); s.ball(0.12, '#ffd23f', 0.5, 0.88, 0.05).ball(0.08, '#ffd23f', 0.58, 1, 0.05).cyl(0.04, 0.04, 0.5, '#b9c3cc', -1, 0.95, 0); break;
    case 'toilet': s.cyl(0.32, 0.22, 0.42, '#ffffff', 0, 0.25, 0.1).cyl(0.34, 0.34, 0.06, '#f0f4f7', 0, 0.48, 0.1).cyl(0.2, 0.2, 0.065, '#8fd8f0', 0, 0.485, 0.12).soft(0.6, 0.6, 0.22, '#ffffff', 0, 0.75, -0.3); break;
    case 'sink': s.cyl(0.12, 0.16, 0.7, '#ffffff', 0, 0.35, 0).soft(0.7, 0.18, 0.9, '#ffffff', 0, 0.76, 0).box(0.45, 0.02, 0.6, '#8fd8f0', -0.05, 0.86, 0); break;
    case 'mailbox': s.box(0.12, 0.8, 0.12, '#8a5a3a', 0, 0.4, 0).soft(0.4, 0.36, 0.6, '#3c7be0', 0, 0.95, 0).box(0.04, 0.3, 0.16, '#e0443c', 0.23, 1.1, 0.1); break;
    case 'desk': s.soft(i.w, 0.1, i.d, c, 0, 0.8, 0).box(i.w - 0.2, 0.75, 0.08, c, 0, 0.4, i.d / 2 - 0.12).box(0.5, 0.05, 0.36, '#ffffff', -0.5, 0.87, 0).cyl(0.07, 0.06, 0.18, '#e0443c', 0.5, 0.93, 0); break;
    case 'schooldesk': s.soft(1.2, 0.08, 0.7, '#e8c07a', 0, 0.62, 0); legs(1, 0.5, 0.6, '#8a93a0'); s.soft(0.5, 0.06, 0.45, '#3c8fb0', 0, 0.4, 0.75).soft(0.5, 0.45, 0.06, '#3c8fb0', 0, 0.68, 0.98).box(0.3, 0.04, 0.22, ['#e0443c', '#3cb85a', '#f0c43a'][Math.abs(Math.round(i.x)) % 3], 0.15, 0.68, 0); break;
    case 'board': s.box(5, 1.7, 0.1, '#8a5a3a', 0, 1.3, 0).box(4.7, 1.45, 0.04, '#2f6a50', 0, 1.3, 0.06).box(1.4, 0.05, 0.02, '#ffffff', -1.2, 1.6, 0.09).box(0.9, 0.05, 0.02, '#ffe08a', -1.4, 1.35, 0.09).ring(0.3, 0.025, '#ffffff', 1.2, 1.3, 0.09).box(0.5, 0.05, 0.02, '#ff9a9a', 1.2, 0.85, 0.09); break;
    case 'bell': s.box(0.1, 1.9, 0.1, '#7a5238', 0, 0.95, 0).box(0.6, 0.1, 0.1, '#7a5238', -0.2, 1.9, 0).cyl(0.12, 0.28, 0.38, '#f0c43a', -0.42, 1.62, 0).ball(0.07, '#b08a20', -0.42, 1.4, 0); break;
    case 'exam': s.soft(1, 0.5, 2.3, '#8fc7d6', 0, 0.35, 0).soft(0.9, 0.12, 2.2, '#ffffff', 0, 0.65, 0).soft(0.7, 0.16, 0.4, '#d6eef5', 0, 0.75, -0.8); break;
    case 'bench': s.soft(4, 0.14, 1, '#9a6a3a', 0, 0.82, 0); legs(3.6, 0.8, 0.8, '#6b4a2a'); s.soft(0.5, 0.3, 0.35, '#e0443c', -1.3, 1.05, 0).box(0.1, 0.5, 0.1, '#8a5a3a', 0.2, 1, 0, 0, 0, 1.3).box(0.3, 0.14, 0.14, '#8a93a0', 0.45, 0.98, 0).ring(0.22, 0.06, '#f0c43a', 1.2, 0.95, 0, Math.PI / 2).box(3.6, 1, 0.06, '#c9a06a', 0, 1.7, -0.45).box(0.08, 0.6, 0.05, '#8a93a0', -1, 1.7, -0.4).box(0.08, 0.7, 0.05, '#e0443c', -0.4, 1.7, -0.4, 0, 0, 0.3).ring(0.18, 0.04, '#8a93a0', 0.4, 1.7, -0.4); break;
    case 'gears': s.soft(1.5, 1.3, 0.8, '#5c7a8a', 0, 0.65, 0).ring(0.3, 0.09, '#f0c43a', -0.3, 0.8, 0.44).ring(0.2, 0.07, '#e07a3a', 0.25, 0.6, 0.44).ball(0.09, '#5aff8a', 0.5, 1, 0.42).cyl(0.1, 0.12, 0.7, '#8a93a0', 0.5, 1.6, 0); break;
    case 'car': s.soft(1.6, 0.5, 2.8, '#e0443c', 0, 0.5, 0, 0, 0, 0, 0.2).soft(1.4, 0.5, 1.3, '#bfe6f5', 0, 0.95, -0.1, 0, 0, 0, 0.2).soft(1.42, 0.12, 1.2, '#e0443c', 0, 1.22, -0.1); for (const a of [-1, 1]) for (const b of [-0.9, 0.9]) s.cyl(0.32, 0.32, 0.22, '#23262e', a * 0.75, 0.32, b, 16, 0, 0, Math.PI / 2).cyl(0.15, 0.15, 0.24, '#d8dee4', a * 0.75, 0.32, b, 12, 0, 0, Math.PI / 2); break;
    case 'counter2': s.soft(4.4, 0.9, 0.85, '#c08a55', 0, 0.45, 0).soft(4.6, 0.1, 1, '#fff4e0', 0, 0.94, 0).soft(0.6, 0.45, 0.45, '#5c6470', 1.4, 1.2, 0).cyl(0.16, 0.16, 0.4, '#bfe6f5', -1.4, 1.2, 0).ball(0.12, '#ff7eb6', -1.4, 1.2, 0).cyl(0.3, 0.3, 0.05, '#ffffff', -0.4, 1.02, 0).cyl(0.22, 0.24, 0.2, '#8a4a2b', -0.4, 1.12, 0).ball(0.06, '#e0443c', -0.4, 1.26, 0); break;
    case 'shelf': {
      const w = Math.max(i.w, i.d); s.box(w, 1.9, 0.5, c, 0, 0.95, -0.12);
      for (const y2 of [0.25, 0.8, 1.35]) for (let k = 0; k < w * 3 - 1; k++) { const h = 0.28 + ((k * 7) % 5) * 0.035; s.box(0.24, h, 0.34, ['#e0443c', '#3c7be0', '#f0c43a', '#3cb85a', '#9a5ae0', '#ff7eb6', '#ffffff'][(k * 3 + Math.round(y2 * 4)) % 7], -w / 2 + 0.34 + k * 0.32, y2 + h / 2 - 0.06, 0.1); }
      break;
    }
    case 'jukebox': s.soft(1, 1.5, 0.7, '#b03a7a', 0, 0.75, 0, 0, 0, 0, 0.3).soft(0.8, 0.5, 0.1, '#ffe08a', 0, 1.05, 0.34).ring(0.42, 0.05, '#5adfff', 0, 1, 0.35).box(0.7, 0.3, 0.06, '#3a2036', 0, 0.45, 0.36); break;
    case 'bigbook': s.box(0.14, 0.8, 0.14, '#7a5238', 0, 0.4, 0).soft(1.3, 0.12, 0.95, '#7a3a8a', 0, 0.86, 0, 0.35).soft(0.58, 0.12, 0.85, '#fff8e6', -0.3, 0.95, 0.02, 0.35, 0, 0.08).soft(0.58, 0.12, 0.85, '#fff8e6', 0.3, 0.95, 0.02, 0.35, 0, -0.08); break;
    case 'hay': s.soft(1.9, 0.9, 1.4, '#e8c45a', 0, 0.45, 0).box(0.1, 0.92, 1.44, '#b08a30', -0.45, 0.45, 0).box(0.1, 0.92, 1.44, '#b08a30', 0.45, 0.45, 0).soft(1.4, 0.7, 1.2, '#f0d070', 0.1, 1.2, 0, 0, 0.3); break;
    case 'fountain': s.cyl(2.5, 2.6, 0.6, '#d8d2c8', 0, 0.3, 0, 28).cyl(2.2, 2.2, 0.06, '#7fcdf0', 0, 0.6, 0, 28).ring(2.4, 0.14, '#efe9df', 0, 0.62, 0, Math.PI / 2).cyl(0.3, 0.45, 1.5, '#d8d2c8', 0, 1, 0).cyl(1.1, 0.5, 0.3, '#efe9df', 0, 1.7, 0, 20).cyl(0.95, 0.95, 0.05, '#7fcdf0', 0, 1.84, 0, 20).cyl(0.14, 0.2, 0.8, '#d8d2c8', 0, 2.1, 0).ball(0.26, '#f0c43a', 0, 2.6, 0); break;
    case 'cart': s.soft(1.7, 0.8, 1, '#ff9ac0', 0, 0.75, 0).soft(1.8, 0.1, 1.1, '#ffffff', 0, 1.18, 0); for (const a of [-1, 1]) s.cyl(0.32, 0.32, 0.1, '#5a4036', a * 0.6, 0.32, 0.52, 16, Math.PI / 2).cyl(0.04, 0.04, 1.2, '#ffffff', a * 0.75, 1.75, 0); for (let k = 0; k < 6; k++) s.soft(0.33, 0.12, 1.4, k % 2 ? '#ffffff' : '#e0443c', -0.83 + k * 0.33, 2.36, 0); s.cone(0.16, 0.4, '#e0a85a', 0, 1.42, 0, 12, Math.PI).ball(0.17, '#fff0d8', 0, 1.68, 0).ball(0.14, '#ff7eb6', 0, 1.86, 0); break;
    case 'parkbench': s.soft(2, 0.1, 0.55, '#c08a55', 0, 0.48, 0).soft(2, 0.45, 0.1, '#c08a55', 0, 0.85, -0.28); for (const a of [-0.8, 0.8]) s.box(0.1, 0.5, 0.5, '#4a525c', a, 0.24, 0); break;
    case 'lamp': s.cyl(0.07, 0.1, 2.8, '#3f4854', 0, 1.4, 0, 8).cyl(0.2, 0.24, 0.2, '#3f4854', 0, 0.1, 0, 8).lamp(0.26, 0, 2.95, 0).cone(0.32, 0.22, '#3f4854', 0, 3.25, 0, 8); break;
    case 'swing': for (const a of [-1.9, 1.9]) for (const b of [-0.7, 0.7]) s.cyl(0.07, 0.07, 2.7, '#e07a3a', a, 1.3, b * 0.55, 8, b * 0.42); s.cyl(0.07, 0.07, 3.9, '#e07a3a', 0, 2.55, 0, 8, 0, 0, Math.PI / 2); for (const a of [-0.85, 0.85]) { for (const b of [-0.28, 0.28]) s.box(0.03, 2, 0.03, '#9aa3ad', a + b, 1.55, 0); s.soft(0.7, 0.08, 0.32, '#3c7be0', a, 0.55, 0); } break;
    case 'slide': s.box(1.1, 0.08, 1, '#f0c43a', 0, 1.7, -1.6); for (const a of [-0.5, 0.5]) for (const b of [-2.05, -1.15]) s.box(0.1, 1.7, 0.1, '#3c7be0', a, 0.85, b); s.box(1, 0.08, 3.3, '#e0443c', 0, 0.92, 0.4, 0.5).box(0.08, 0.3, 3.3, '#ff7a6a', 0.5, 1.02, 0.4, 0.5).box(0.08, 0.3, 3.3, '#ff7a6a', -0.5, 1.02, 0.4, 0.5); for (let k = 0; k < 5; k++) s.box(0.9, 0.06, 0.08, '#ffffff', 0, 0.3 + k * 0.32, -2.1); s.cone(0.9, 0.7, '#3cb85a', 0, 3.1, -1.6, 4, 0, Math.PI / 4); for (const a of [-0.5, 0.5]) s.box(0.08, 1.1, 0.08, '#3c7be0', a, 2.25, -2.05).box(0.08, 1.1, 0.08, '#3c7be0', a, 2.25, -1.15); break;
    case 'sandbox': s.box(3.4, 0.1, 3.4, '#f2dea4', 0, 0.06, 0); for (const a of [-1.7, 1.7]) s.box(0.2, 0.3, 3.6, '#c08a55', a, 0.14, 0).box(3.6, 0.3, 0.2, '#c08a55', 0, 0.14, a); s.cone(0.4, 0.5, '#e8cf8a', 0.7, 0.35, 0.4).cyl(0.18, 0.13, 0.3, '#e0443c', -0.6, 0.26, 0.6).cyl(0.18, 0.13, 0.3, '#3c7be0', -0.9, 0.26, -0.5); break;
    case 'seesaw': s.cone(0.35, 0.6, '#3c7be0', 0, 0.3, 0, 4).soft(3.4, 0.1, 0.4, '#f0c43a', 0, 0.64, 0, 0, 0, 0.16).box(0.06, 0.35, 0.3, '#e0443c', -1.2, 0.65, 0).box(0.06, 0.35, 0.3, '#e0443c', 1.2, 1.02, 0); break;
    case 'goal': for (const a of [-2.4, 2.4]) s.cyl(0.07, 0.07, 1.9, '#ffffff', a, 0.95, 0.2, 8).cyl(0.05, 0.05, 2, '#ffffff', a, 0.9, -0.25, 8, 0.5); s.cyl(0.07, 0.07, 4.9, '#ffffff', 0, 1.9, 0.2, 8, 0, 0, Math.PI / 2); for (let k = 0; k < 11; k++) s.box(0.025, 2, 0.025, '#e8eef2', -2.4 + k * 0.48, 0.95, -0.25, 0.5); for (let k = 0; k < 4; k++) s.box(4.8, 0.025, 0.025, '#e8eef2', 0, 0.3 + k * 0.45, -0.55 + k * 0.22); break;
    case 'scope': for (const a of [0, 2.1, 4.2]) s.cyl(0.05, 0.05, 1.3, '#7a5238', Math.cos(a) * 0.28, 0.6, Math.sin(a) * 0.28, 6, Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); s.cyl(0.24, 0.16, 1.5, '#3c5ab0', 0, 1.5, 0, 14, -0.9).cyl(0.27, 0.27, 0.16, '#f0c43a', 0, 1.94, -0.57, 14, -0.9); break;
    case 'tractor': s.soft(1, 0.8, 1.7, '#3cb85a', 0, 1, 0.55, 0, 0, 0, 0.15).soft(1.3, 0.3, 1.2, '#3cb85a', 0, 0.8, -0.7).soft(0.7, 0.14, 0.5, '#23262e', 0, 1.05, -0.7).cyl(0.06, 0.06, 0.9, '#4a525c', 0.3, 1.8, 0.8); for (const a of [-1, 1]) s.cyl(0.75, 0.75, 0.4, '#23262e', a * 0.85, 0.75, -0.7, 20, 0, 0, Math.PI / 2).cyl(0.38, 0.38, 0.44, '#f0c43a', a * 0.85, 0.75, -0.7, 16, 0, 0, Math.PI / 2).cyl(0.42, 0.42, 0.3, '#23262e', a * 0.7, 0.42, 1, 16, 0, 0, Math.PI / 2).cyl(0.2, 0.2, 0.34, '#f0c43a', a * 0.7, 0.42, 1, 12, 0, 0, Math.PI / 2); for (const a of [-0.55, 0.55]) s.box(0.07, 1.3, 0.07, '#2a7a40', a, 1.5, -1.15).box(0.07, 1.3, 0.07, '#2a7a40', a, 1.5, -0.25); s.soft(1.4, 0.1, 1.2, '#2a9a4a', 0, 2.18, -0.7); break;
    case 'scarecrow': s.box(0.1, 1.7, 0.1, '#7a5238', 0, 0.85, 0).box(1.5, 0.1, 0.1, '#7a5238', 0, 1.25, 0).soft(0.55, 0.65, 0.3, '#3c7be0', 0, 1.15, 0).ball(0.25, '#f0d8a0', 0, 1.75, 0).cone(0.4, 0.4, '#c08a40', 0, 2.05, 0); break;
    case 'stump': s.cyl(0.42, 0.52, 0.45, '#8a5a3a', 0, 0.22, 0).cyl(0.38, 0.38, 0.03, '#e8c48a', 0, 0.46, 0).ring(0.2, 0.015, '#b08a5a', 0, 0.475, 0, Math.PI / 2); break;
    case 'umbrella': s.cyl(0.05, 0.05, 2.4, '#ffffff', 0, 1.2, 0, 8); for (let k = 0; k < 8; k++) s.put(geo(`u${k}`, () => new THREE.ConeGeometry(1.6, 0.7, 3, 1, true, (k * Math.PI) / 4, Math.PI / 4)), k % 2 ? '#ffffff' : c, 0, 2.3, 0); break;
    case 'towel': s.box(1, 0.04, 2, c, 0, 0.04, 0).box(1, 0.045, 0.2, '#ffffff', 0, 0.042, 0.6).box(1, 0.045, 0.2, '#ffffff', 0, 0.042, -0.6); break;
    case 'chair': for (const a of [-0.55, 0.55]) for (const b of [-0.55, 0.55]) s.box(0.1, 1.9, 0.1, '#ffffff', a, 0.95, b); s.soft(1.3, 0.12, 1.3, '#e0443c', 0, 1.9, 0).soft(1.3, 0.8, 0.12, '#e0443c', -0.6, 2.35, 0, 0, Math.PI / 2); break;
    case 'rod': s.cyl(0.03, 0.05, 2.4, '#8a5a3a', -0.7, 1.15, 0, 6, 0, 0, 0.9).cyl(0.2, 0.16, 0.35, '#5c7a8a', 0.35, 0.18, 0.4); break;
    case 'mic': s.cyl(0.25, 0.28, 0.06, '#23262e', 0, 0.36, 0).cyl(0.03, 0.03, 1.2, '#8a93a0', 0, 0.95, 0, 8).ball(0.11, '#23262e', 0, 1.6, 0.05); break;
    case 'speaker': s.soft(1.2, 2.2, 1, '#23262e', 0, 1.4, 0).ring(0.38, 0.08, '#6b7480', 0, 1, -0.5).ball(0.3, '#4a525c', 0, 1, -0.45, 1, 1, 0.3).ring(0.24, 0.06, '#6b7480', 0, 1.9, -0.5); break;
    case 'campfire': for (let k = 0; k < 9; k++) s.ball(0.17, '#8a8f98', Math.cos(k * 0.7) * 0.6, 0.08, Math.sin(k * 0.7) * 0.6); for (let k = 0; k < 4; k++) s.cyl(0.08, 0.08, 0.9, '#7a4a2b', 0, 0.2, 0, 7, 1.2, k * 0.8); break;
    case 'tent': s.put(geo('tent', () => new THREE.ConeGeometry(2, 2.2, 4)), c, 0, 1.1, 0, 0, Math.PI / 4).box(0.7, 1.1, 0.06, '#3a2a2a', 0, 0.5, -1.16, 0.55); break;
    case 'log': s.cyl(0.26, 0.26, Math.max(i.w, i.d), '#8a5a3a', 0, 0.26, 0, 10, i.d > i.w ? Math.PI / 2 : 0, 0, i.d > i.w ? 0 : Math.PI / 2); break;
    case 'ramp': for (let k = 0; k < 8; k++) { const h = 0.05 + (k / 7) ** 2 * 1.5; s.box(4, h, 0.36, k % 2 ? '#b9c3cc' : '#a9b4be', 0, h / 2, -0.3 - k * 0.35); } s.box(4, 0.08, 0.5, '#e0443c', 0, 1.6, -3); break;
    case 'rail': s.cyl(0.05, 0.05, 3, '#e0443c', 0, 0.5, 0, 8, 0, 0, Math.PI / 2).box(0.08, 0.5, 0.08, '#8a93a0', -1.2, 0.25, 0).box(0.08, 0.5, 0.08, '#8a93a0', 1.2, 0.25, 0); break;
    case 'tower': for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) s.box(0.12, 8, 0.12, '#e0443c', a, 4, b); for (let k = 0; k < 8; k++) s.box(1.1, 0.08, 1.1, '#ff8a7a', 0, 0.8 + k, 0, 0, 0, 0); s.box(2.4, 0.16, 0.6, '#e0443c', -1.4, 6, 0); break;
    case 'rocket': rocket(s); break;
    default: break; // ducks and the cow move, so they're made in render.ts
  }
  s.at(0, 0, 0);
}
export function rocket(s: Shapes) {
  s.cyl(1.05, 1.2, 4.6, '#ffffff', 0, 3.2, 0, 20).cone(1.05, 2.2, '#e0443c', 0, 6.6, 0, 20).cyl(1.1, 1.13, 0.4, '#e0443c', 0, 4.8, 0, 20).ring(0.42, 0.1, '#f0c43a', 0, 3.8, 1.08).ball(0.38, '#8fd8f0', 0, 3.8, 1.0, 1, 1, 0.4).cyl(0.7, 1, 0.6, '#4a525c', 0, 0.65, 0, 18);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; s.box(0.18, 1.9, 1.3, '#e0443c', Math.sin(a) * 1.45, 1.2, Math.cos(a) * 1.45, 0, a, 0); }
}

// ---------- animals, friends that follow, and rides ----------

export interface Critter { g: THREE.Group; legs: THREE.Object3D[]; head?: THREE.Object3D; hop?: boolean }
const solo = (f: (s: Shapes) => void) => { const s = new Shapes(); f(s); return s.done(); };
function quad(o: { body: string; dark: string; w: number; h: number; l: number; leg: number; head: (s: Shapes) => void; extra?: (s: Shapes) => void }): Critter {
  const g = new THREE.Group(), legs: THREE.Object3D[] = [];
  g.add(solo((s) => { s.soft(o.w, o.h, o.l, o.body, 0, o.leg + o.h / 2, 0, 0, 0, 0, o.h * 0.35); o.extra?.(s); }));
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const l = solo((s) => s.soft(o.w * 0.3, o.leg + 0.1, o.w * 0.3, o.dark, 0, -o.leg / 2, 0)); l.position.set(a * o.w * 0.3, o.leg, b * o.l * 0.34); g.add(l); legs.push(l); }
  const head = solo(o.head); head.position.set(0, o.leg + o.h, o.l / 2); g.add(head);
  return { g, legs, head };
}
const eyes = (s: Shapes, x: number, y: number, z: number, r = 0.035) => { for (const a of [-1, 1]) s.ball(r, '#1d1a20', a * x, y, z); };
export function critter(kind: string, hat = false): Critter {
  switch (kind) {
    case 'dog': return quad({ body: '#d9a05a', dark: '#c08a48', w: 0.36, h: 0.34, l: 0.62, leg: 0.24, extra: (s) => s.cyl(0.03, 0.06, 0.34, '#d9a05a', 0, 0.68, -0.34, 8, -0.7).ring(0.15, 0.035, '#e0443c', 0, 0.56, 0.27, 0.4), head: (s) => { s.soft(0.36, 0.32, 0.3, '#d9a05a', 0, 0.14, 0.06).soft(0.2, 0.15, 0.2, '#f4e0c0', 0, 0.07, 0.26).ball(0.05, '#1d1a20', 0, 0.13, 0.36); for (const a of [-1, 1]) s.soft(0.1, 0.26, 0.12, '#8a5a30', a * 0.2, 0.14, 0.04, 0, 0, a * 0.2); eyes(s, 0.09, 0.2, 0.21); s.box(0.07, 0.1, 0.02, '#ff7a8a', 0, -0.02, 0.33); } });
    case 'cat': return quad({ body: '#6b7280', dark: '#5a606c', w: 0.28, h: 0.26, l: 0.52, leg: 0.22, extra: (s) => s.cyl(0.03, 0.05, 0.5, '#6b7280', 0, 0.66, -0.3, 8, -0.2).box(0.29, 0.05, 0.08, '#4a505c', 0, 0.48, 0).box(0.29, 0.05, 0.08, '#4a505c', 0, 0.48, -0.16), head: (s) => { s.soft(0.34, 0.28, 0.26, '#6b7280', 0, 0.12, 0.04).ball(0.03, '#ff9ac0', 0, 0.1, 0.18); for (const a of [-1, 1]) s.cone(0.08, 0.16, '#6b7280', a * 0.11, 0.3, 0.03, 4).ball(0.05, '#e8f06a', a * 0.08, 0.16, 0.155, 1, 1, 0.5).ball(0.025, '#1d1a20', a * 0.08, 0.16, 0.18).box(0.12, 0.03, 0.02, '#4a505c', a * 0.09, 0.235, 0.17, 0, 0, a * -0.35); } });
    case 'frog': { const c: Critter = { g: solo((s) => { s.ball(0.3, '#5cc04a', 0, 0.26, 0, 1.1, 0.8, 1.1).ball(0.24, '#d8f0a0', 0, 0.2, 0.12, 1, 0.7, 1); for (const a of [-1, 1]) s.ball(0.1, '#5cc04a', a * 0.15, 0.5, 0.12).ball(0.07, '#ffffff', a * 0.15, 0.52, 0.18).ball(0.035, '#1d1a20', a * 0.15, 0.52, 0.24).ball(0.14, '#4aa83a', a * 0.3, 0.12, -0.05, 0.7, 0.8, 1.3); s.box(0.24, 0.02, 0.02, '#2a6a2a', 0, 0.3, 0.33); }), legs: [], hop: true }; return c; }
    case 'chicken': case 'hen': { const c: Critter = { g: solo((s) => { const w = kind === 'hen' ? '#e8b07a' : '#ffffff'; s.ball(0.24, w, 0, 0.36, 0, 1, 1, 1.2).ball(0.15, w, 0, 0.62, 0.16).cone(0.05, 0.12, '#f08a3a', 0, 0.6, 0.34, 6, Math.PI / 2).ball(0.05, '#e0443c', 0, 0.78, 0.15, 0.6, 1, 1.4).ball(0.04, '#e0443c', 0, 0.52, 0.3); for (const a of [-1, 1]) s.box(0.03, 0.18, 0.03, '#f08a3a', a * 0.09, 0.08, 0).ball(0.14, w, a * 0.2, 0.36, -0.03, 0.5, 0.9, 1.2); s.cone(0.14, 0.26, w, 0, 0.5, -0.28, 8, -0.7); if (kind === 'chicken') s.box(0.26, 0.08, 0.03, '#15151a', 0, 0.65, 0.29); else eyes(s, 0.08, 0.65, 0.27, 0.025); }), legs: [], hop: true }; return c; }
    case 'duck': return { g: solo((s) => { s.ball(0.26, '#f4f0e0', 0, 0.2, 0, 1, 0.7, 1.4).ball(0.16, '#3a8a5a', 0, 0.46, 0.26).soft(0.12, 0.05, 0.16, '#f0a03a', 0, 0.43, 0.42).cone(0.12, 0.2, '#f4f0e0', 0, 0.3, -0.36, 6, -1.1); eyes(s, 0.08, 0.5, 0.38, 0.022); for (const a of [-1, 1]) s.ball(0.18, '#c9b89a', a * 0.18, 0.24, -0.04, 0.5, 0.7, 1.4); }), legs: [] };
    case 'raccoon': return quad({ body: '#8a8f98', dark: '#4a4e58', w: 0.36, h: 0.32, l: 0.5, leg: 0.18, extra: (s) => { for (let k = 0; k < 4; k++) s.ball(0.12, k % 2 ? '#4a4e58' : '#a9aeb8', 0, 0.42 + k * 0.05, -0.32 - k * 0.12); }, head: (s) => { s.soft(0.38, 0.28, 0.26, '#a9aeb8', 0, 0.12, 0.04).box(0.36, 0.1, 0.03, '#3a3e48', 0, 0.15, 0.17).ball(0.09, '#f4f4f4', 0, 0.05, 0.19, 1, 0.8, 1).ball(0.03, '#1d1a20', 0, 0.08, 0.28); for (const a of [-1, 1]) s.ball(0.07, '#4a4e58', a * 0.14, 0.28, 0.02).ball(0.035, '#ffffff', a * 0.09, 0.16, 0.19).ball(0.02, '#1d1a20', a * 0.09, 0.16, 0.22); } });
    case 'goat': return quad({ body: '#f4f0e6', dark: '#d8d0c0', w: 0.38, h: 0.38, l: 0.64, leg: 0.32, head: (s) => { s.soft(0.26, 0.34, 0.3, '#f4f0e6', 0, 0.16, 0.06); eyes(s, 0.09, 0.2, 0.21); for (const a of [-1, 1]) s.cone(0.05, 0.24, '#a08a6a', a * 0.08, 0.42, -0.02, 6, -0.4).soft(0.18, 0.06, 0.08, '#e0d8c8', a * 0.2, 0.22, 0); s.cone(0.06, 0.18, '#d8d0c0', 0, -0.06, 0.18, 6, Math.PI); } });
    case 'cow': return quad({ body: '#ffffff', dark: '#f0ece4', w: 0.95, h: 0.85, l: 1.6, leg: 0.6, extra: (s) => { s.soft(0.97, 0.45, 0.5, '#4a3a36', 0, 1.2, -0.3).soft(0.97, 0.3, 0.35, '#4a3a36', 0, 1.0, 0.5).ball(0.2, '#ffb0c0', 0, 0.62, -0.4).cyl(0.03, 0.03, 0.8, '#ffffff', 0, 1.1, -0.86, 6, 0.2).ball(0.08, '#4a3a36', 0, 0.7, -0.94); }, head: (s) => { s.soft(0.55, 0.55, 0.55, '#ffffff', 0, 0.12, 0.2).soft(0.5, 0.26, 0.22, '#ffb0c0', 0, 0, 0.48).soft(0.2, 0.4, 0.5, '#4a3a36', 0.19, 0.22, 0.2); eyes(s, 0.17, 0.22, 0.47, 0.05); for (const a of [-1, 1]) s.cone(0.07, 0.22, '#e8dcc0', a * 0.2, 0.48, 0.15, 8).soft(0.24, 0.12, 0.08, '#f0d8d8', a * 0.38, 0.28, 0.1).ball(0.03, '#8a5a60', a * 0.1, 0.02, 0.6); if (hat) s.cyl(0.42, 0.42, 0.04, '#3a2a5a', 0, 0.42, 0.18, 18).cyl(0.26, 0.24, 0.42, '#3a2a5a', 0, 0.64, 0.18, 18).cyl(0.265, 0.265, 0.1, '#f0c43a', 0, 0.5, 0.18, 18); } });
    case 'robot': { const g = new THREE.Group(), legs: THREE.Object3D[] = []; g.add(solo((s) => { s.soft(0.6, 0.6, 0.45, '#8fc7d6', 0, 0.6, 0).ball(0.09, '#ff6a6a', 0, 0.68, 0.23, 1, 1, 0.4).soft(0.56, 0.42, 0.42, '#d8eef4', 0, 1.14, 0).box(0.4, 0.2, 0.02, '#23303a', 0, 1.16, 0.22).cyl(0.02, 0.02, 0.25, '#8a93a0', 0, 1.45, 0, 6).ball(0.06, '#ffd23f', 0, 1.6, 0); for (const a of [-1, 1]) s.box(0.07, 0.1, 0.02, '#5affc0', a * 0.1, 1.17, 0.235).cyl(0.06, 0.06, 0.45, '#8a93a0', a * 0.38, 0.6, 0, 8, 0, 0, a * 0.25).ball(0.09, '#f0c43a', a * 0.44, 0.38, 0); })); for (const a of [-1, 1]) { const l = solo((s) => s.soft(0.2, 0.32, 0.26, '#5c7a8a', 0, -0.12, 0)); l.position.set(a * 0.16, 0.28, 0); g.add(l); legs.push(l); } return { g, legs }; }
    default: return { g: new THREE.Group(), legs: [] };
  }
}

/** What you ride. `h` is how high you stand, `sit` if you sit down. */
export function ride(kind: string): { g: THREE.Group; h: number; sit: boolean } {
  const wheel = (s: Shapes, r: number, x: number, z: number, c = '#23262e') => s.cyl(r, r, 0.1, c, x, r, z, 16, 0, 0, Math.PI / 2);
  if (kind === 'board') return { g: solo((s) => { s.soft(0.4, 0.07, 1.2, '#ff7a3a', 0, 0.2, 0).soft(0.4, 0.07, 0.25, '#ff7a3a', 0, 0.26, 0.66, -0.45).soft(0.4, 0.07, 0.25, '#ff7a3a', 0, 0.26, -0.66, 0.45); for (const a of [-0.15, 0.15]) for (const b of [-0.4, 0.4]) wheel(s, 0.08, a, b, '#f0c43a'); }), h: 0.24, sit: false };
  if (kind === 'bike') return { g: solo((s) => { for (const z of [-0.6, 0.6]) s.ring(0.34, 0.05, '#23262e', 0, 0.38, z, 0, Math.PI / 2).cyl(0.06, 0.06, 0.12, '#d8dee4', 0, 0.38, z, 10, 0, 0, Math.PI / 2); s.cyl(0.04, 0.04, 0.8, '#e0443c', 0, 0.6, 0.05, 8, 1.1).cyl(0.04, 0.04, 0.6, '#e0443c', 0, 0.55, -0.2, 8, -0.3).cyl(0.035, 0.035, 0.7, '#e0443c', 0, 0.7, 0.55, 8, -0.25).cyl(0.03, 0.03, 0.6, '#d8dee4', 0, 1.05, 0.46, 8, 0, 0, Math.PI / 2).soft(0.22, 0.08, 0.34, '#23262e', 0, 0.86, -0.28).ball(0.05, '#f0c43a', 0.18, 1.1, 0.46); }), h: 0.42, sit: true };
  if (kind === 'rocket') return { g: solo((s) => { s.soft(0.36, 0.1, 1.1, '#3c7be0', 0, 0.2, 0).cyl(0.04, 0.04, 1, '#d8dee4', 0, 0.7, 0.5, 8, -0.15).cyl(0.03, 0.03, 0.5, '#23262e', 0, 1.2, 0.42, 8, 0, 0, Math.PI / 2).cyl(0.16, 0.2, 0.6, '#e0443c', 0, 0.42, -0.5, 14, Math.PI / 2).cone(0.16, 0.26, '#f0c43a', 0, 0.42, -0.08, 14, Math.PI / 2); wheel(s, 0.12, 0, 0.55); wheel(s, 0.12, 0, -0.45); }), h: 0.26, sit: false };
  return { g: solo((s) => { s.soft(0.9, 0.24, 1.7, '#f0c43a', 0, 0.36, 0).soft(0.7, 0.3, 0.5, '#e07a3a', 0, 0.55, 0.65, 0.3).soft(0.6, 0.55, 0.12, '#e0443c', 0, 0.7, -0.5).ring(0.16, 0.03, '#23262e', 0, 0.82, 0.32, 0.6).cyl(0.07, 0.07, 0.14, '#ffffff', 0.36, 0.55, -0.1); for (const a of [-0.52, 0.52]) { wheel(s, 0.24, a, 0.6); wheel(s, 0.28, a, -0.6); } }), h: 0.34, sit: true };
}

// ---------- what choices leave behind ----------

export const WHERE: Record<string, [number, number]> = { sapling: [-38.5, -8.5], treehouse: [-39.5, -13.5], trampoline: [-39, -3.8] };
/** Builds one changed thing. `grow` is 0 when it's new and 1 at the end of life (for the tree). */
export function extraThing(f: string, grow: number, candy: boolean): THREE.Group | null {
  const s = new Shapes();
  const bigTree = (x: number, z: number, h: number) => { s.cyl(0.32, 0.5, h, '#8a5a3a', x, h / 2, z, 10); for (let k = 0; k < 6; k++) s.ball(1.25, k % 2 ? '#5aa84a' : '#6cc058', x + Math.cos(k * 1.05) * 1.1, h + 0.3 + (k % 3) * 0.6, z + Math.sin(k * 1.05) * 1.1); s.ball(1.4, '#78cc62', x, h + 1.6, z); };
  switch (f) {
    case 'sapling': {
      const k = 0.35 + grow * 1.3; s.at(-38.5, 0, -8.5, 0, k);
      s.cyl(0.16, 0.3, 2.2, '#8a5a3a', 0, 1.1, 0, 9);
      const L = candy ? ['#ff9ac0', '#ffd23f', '#8fd8f0', '#b48aff'] : ['#6cc058', '#5aa84a', '#78cc62', '#66b852'];
      for (let i = 0; i < 6; i++) s.ball(0.8, L[i % 4], Math.cos(i * 1.05) * 0.8, 2.3 + (i % 3) * 0.4, Math.sin(i * 1.05) * 0.8); s.ball(0.9, L[0], 0, 3.1, 0);
      if (grow > 0.15) for (let i = 0; i < 12; i++) s.ball(0.14, candy ? '#ffffff' : '#e0443c', Math.cos(i * 2.4) * 1.35, 2 + (i % 5) * 0.32, Math.sin(i * 2.4) * 1.35);
      break;
    }
    case 'secondtree': s.at(-41, 0, -5.6, 0, 0.4).cyl(0.1, 0.16, 1.4, '#8a5a3a', 0, 0.7, 0).ball(0.5, '#8ade6a', 0, 1.6, 0).ball(0.35, '#a0ee80', 0.3, 1.4, 0.1); break;
    case 'treehouse': bigTree(-39.5, -13.5, 4.2); s.at(-39.5, 0, -13.5, 0.2).box(3.2, 0.16, 3.2, '#c08a55', 0, 2.5, 0).box(2.2, 1.4, 2.2, '#d9a066', 0, 3.25, 0).box(0.7, 1, 0.1, '#5a3a24', 0, 3.05, 1.1).roof(2.8, 0.9, 2.8, '#e0443c', 0, 3.95, 0); for (let k = 0; k < 6; k++) s.box(0.7, 0.07, 0.07, '#8a5a3a', 0, 0.35 + k * 0.38, 1.62); s.box(0.07, 2.5, 0.07, '#8a5a3a', -0.32, 1.25, 1.62).box(0.07, 2.5, 0.07, '#8a5a3a', 0.32, 1.25, 1.62).box(0.5, 0.35, 0.03, '#f0c43a', 1.1, 4.9, 0).cyl(0.03, 0.03, 1, '#6b4a30', 0.85, 4.6, 0); break;
    case 'trampoline': s.at(-39, 0, -3.8).ring(1.5, 0.12, '#3c7be0', 0, 0.55, 0, Math.PI / 2).cyl(1.45, 1.45, 0.05, '#23262e', 0, 0.54, 0, 28); for (let k = 0; k < 6; k++) s.box(0.09, 0.55, 0.09, '#8a93a0', Math.cos(k * 1.05) * 1.45, 0.27, Math.sin(k * 1.05) * 1.45); break;
    case 'lemonade': s.at(-14.8, 0, 3.8).soft(2.2, 0.9, 0.8, '#ffe14d', 0, 0.45, 0).box(0.08, 1.6, 0.08, '#ffffff', -1, 1.5, 0).box(0.08, 1.6, 0.08, '#ffffff', 1, 1.5, 0); for (let k = 0; k < 6; k++) s.soft(0.38, 0.1, 1.2, k % 2 ? '#ffffff' : '#8ade6a', -0.95 + k * 0.38, 2.3, 0, 0.12); s.cyl(0.18, 0.15, 0.4, '#fff6b0', -0.4, 1.1, 0).ball(0.13, '#ffd23f', 0.3, 1, 0.1).ball(0.13, '#ffd23f', 0.55, 1, -0.05).ball(0.13, '#ffd23f', 0.45, 1.16, 0.04); break;
    case 'wooddino': s.at(-31, 0, -5.6, 0.5).soft(0.6, 0.8, 1.3, '#c08a55', 0, 1, 0, -0.2).soft(0.5, 0.5, 0.8, '#c08a55', 0, 1.85, 0.75).box(0.36, 0.08, 0.5, '#ffffff', 0, 1.62, 0.95).cone(0.25, 1.4, '#b07a45', 0, 0.9, -1.1, 8, -1.8); for (const a of [-1, 1]) s.soft(0.25, 0.7, 0.35, '#a8703c', a * 0.25, 0.35, 0).box(0.09, 0.09, 0.35, '#a8703c', a * 0.25, 1.15, 0.75).ball(0.05, '#1d1a20', a * 0.24, 1.98, 0.95); break;
    case 'sandcastle': { s.at(-73.6, -0.1, 1.8); s.box(2.4, 0.8, 2.4, '#ecd08a', 0, 0.4, 0); for (const a of [-1.1, 1.1]) for (const b of [-1.1, 1.1]) s.cyl(0.42, 0.5, 1.6, '#f2dc9c', a, 0.8, b).cone(0.5, 0.6, '#e2c078', a, 1.9, b); s.cyl(0.5, 0.6, 1.4, '#f2dc9c', 0, 1.4, 0).cone(0.62, 0.8, '#e2c078', 0, 2.5, 0).box(0.5, 0.3, 0.03, '#e0443c', 0.26, 3.2, 0).cyl(0.02, 0.02, 0.7, '#6b4a30', 0, 3.1, 0, 6).box(0.5, 0.5, 0.1, '#a8854a', 0, 0.25, 1.2); break; }
    case 'cowstatue': { s.at(-6.6, 0, 6.4).box(2.2, 0.7, 1.5, '#b9b2a6', 0, 0.35, 0); const c = '#a9aeb6'; s.soft(1.5, 0.8, 0.85, c, 0, 1.75, 0).soft(0.5, 0.5, 0.5, c, 0.95, 2.2, 0).cone(0.07, 0.24, c, 0.95, 2.55, 0.15).cone(0.07, 0.24, c, 0.95, 2.55, -0.15).soft(0.25, 0.25, 0.42, c, 1.2, 2.08, 0); for (const a of [-0.5, 0.5]) for (const b of [-0.25, 0.25]) s.box(0.22, 0.75, 0.22, c, a, 1.07, b); s.box(1, 0.3, 0.05, '#f0c43a', 0, 0.38, 0.77); break; }
    case 'pumpkin': s.at(38, 0, -36.6); for (let k = 0; k < 9; k++) s.ball(1.1, k % 2 ? '#f08a2a' : '#e87a1e', Math.cos(k * 0.7) * 0.85, 1.25, Math.sin(k * 0.7) * 0.85, 1, 1.25, 1); s.cyl(0.12, 0.25, 0.8, '#5a8a3a', 0, 2.8, 0, 8, 0.2).ball(0.5, '#6cb84a', 0.5, 2.6, 0.2, 1.3, 0.2, 1); break;
    case 'dino': { const c = '#f4ecd8'; s.at(47.6, 0, 28.6, -0.9, 1.1); s.cyl(0.1, 0.1, 1.5, c, 0, 1.3, 0, 8, 1.3); for (let k = 0; k < 5; k++) s.ring(0.3 - k * 0.025, 0.04, c, 0, 1.1 + k * 0.05, -0.4 + k * 0.24, 0.2); s.soft(0.36, 0.36, 0.62, c, 0, 1.95, 1).box(0.3, 0.08, 0.5, c, 0, 1.68, 1.1, 0.2).cyl(0.08, 0.08, 0.7, c, 0, 1.65, 0.7, 8, 0.6).cone(0.09, 1.2, c, 0, 0.9, -1.1, 8, -1.9); for (const a of [-1, 1]) s.cyl(0.06, 0.08, 1, c, a * 0.2, 0.5, -0.2, 8).box(0.16, 0.07, 0.34, c, a * 0.2, 0.05, -0.1).ball(0.07, '#3a2a2a', a * 0.16, 2.02, 1.1); break; }
    case 'lighthouse': s.at(-77.6, -0.6, 32); for (let k = 0; k < 5; k++) s.cyl(1.25 - k * 0.1, 1.35 - k * 0.1, 1.7, k % 2 ? '#e0443c' : '#ffffff', 0, 0.85 + k * 1.7, 0, 20); s.cyl(1.2, 1.2, 0.2, '#3f4854', 0, 8.6, 0, 20).lamp(0.6, 0, 9.3, 0).cone(1.05, 1, '#e0443c', 0, 10.4, 0, 20); for (let k = 0; k < 4; k++) s.cyl(0.05, 0.05, 1.3, '#3f4854', Math.cos(k * 1.57) * 0.8, 9.3, Math.sin(k * 1.57) * 0.8, 6); break;
    case 'hallslide': s.at(8.6, 0, -13).box(1.2, 0.1, 6.4, '#f0c43a', 0, 1.85, 0, 0.62).box(0.1, 0.4, 6.4, '#e0443c', 0.6, 1.98, 0, 0.62).box(0.1, 0.4, 6.4, '#e0443c', -0.6, 1.98, 0, 0.62).box(1.2, 0.1, 1.4, '#f0c43a', 0, 3.7, -3.2); for (const a of [-0.5, 0.5]) s.box(0.12, 3.7, 0.12, '#3c7be0', a, 1.85, -3.6); break;
    case 'moonflag': case 'chocofountain': case 'pinkpond': case 'cropcircle': case 'raccoongang': case 'cowhat': case 'mural': return null; // these are drawn by render.ts itself
    default: return null;
  }
  return s.done();
}

/** The mural on the side of the shop: a rainbow whale. */
export function muralTexture() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 300;
  const c = cv.getContext('2d')!;
  const sky = c.createLinearGradient(0, 0, 0, 300); sky.addColorStop(0, '#ffd08a'); sky.addColorStop(1, '#ff9ac0'); c.fillStyle = sky; c.fillRect(0, 0, 1024, 300);
  const g = c.createLinearGradient(200, 0, 850, 0); RAINBOW.forEach((k, i) => g.addColorStop(i / 5, k));
  c.fillStyle = g; c.beginPath(); c.ellipse(500, 170, 290, 95, 0, 0, 7); c.fill();
  c.beginPath(); c.moveTo(760, 160); c.quadraticCurveTo(860, 130, 900, 40); c.quadraticCurveTo(830, 60, 800, 90); c.quadraticCurveTo(790, 40, 740, 30); c.quadraticCurveTo(740, 110, 730, 150); c.fill();
  c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.ellipse(430, 220, 190, 40, 0.06, 0, 7); c.fill();
  c.fillStyle = '#1d1a20'; c.beginPath(); c.arc(300, 150, 13, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(304, 146, 5, 0, 7); c.fill();
  c.strokeStyle = '#1d1a20'; c.lineWidth = 6; c.beginPath(); c.arc(270, 175, 34, 0.2, 1.7); c.stroke();
  c.fillStyle = '#fff'; for (let i = 0; i < 26; i++) { c.beginPath(); c.arc(420 + Math.sin(i * 5) * 70, 70 - (i % 7) * 9, 7, 0, 7); c.fill(); }
  c.strokeStyle = '#fff'; c.lineWidth = 9; for (let k = 0; k < 3; k++) { c.beginPath(); for (let x = 0; x <= 1024; x += 16) c.lineTo(x, 262 + k * 16 + Math.sin(x / 40 + k) * 7); c.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
