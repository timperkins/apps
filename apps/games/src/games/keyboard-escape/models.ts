// Keyboard Escape's shapes: keycaps of any size built into one mesh per stage, their letters (one picture with all of
// them), words on the ground, and the training room's things.
import * as THREE from 'three';
import { toon } from '../zombie-invasion/models';
import { ball, box, cyl, group, part, solid } from '../squeeze-street/models';

export const paint = toon({ color: '#ffffff', vertexColors: true });
const CELLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '?', '!', '#', '&', '@', '%', '+', '=', '←', '→', '↑', '↓', 'Tab', 'Shift', 'Ctrl', 'Alt', 'Enter', 'Del', 'Home', 'End', 'Fn', 'Esc', '⚡', 'F5', '/', '*', '<', '>'];
export const PLAIN = 48, ESC = CELLS.indexOf('Esc');
/** All the letters, 8 by 8, white on nothing. */
export function letterPicture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const c = cv.getContext('2d')!; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
  CELLS.forEach((t, i) => { c.font = `800 ${t.length > 1 && t !== '⚡' ? (t.length > 3 ? 40 : 52) : 88}px ui-rounded, 'Arial Rounded MT Bold', system-ui, sans-serif`; c.fillText(t, (i % 8) * 128 + 64, Math.floor(i / 8) * 128 + 68); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Puts keycaps together into one shape. Each is an eight-sided ring at the bottom, one near the top, and a smaller top. */
export class Caps {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private lp: number[] = []; private uv: number[] = []; private lc: number[] = [];
  private col = new THREE.Color(); private a = new THREE.Vector3(); private b = new THREE.Vector3(); private e = new THREE.Vector3();
  private tri(x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, k: number) {
    this.a.subVectors(y, x); this.b.subVectors(z, x); this.e.crossVectors(this.a, this.b).normalize();
    for (const v of [x, y, z]) { this.p.push(v.x, v.y, v.z); this.n.push(this.e.x, this.e.y, this.e.z); this.c.push(this.col.r * k, this.col.g * k, this.col.b * k); }
  }
  cap(x: number, y: number, z: number, w: number, l: number, h: number, color: string, label = -1, ink = '#ffffff') {
    this.col.set(color); const gap = 0.06, slope = Math.min(0.24, w * 0.08, l * 0.08);
    const ring = (inset: number, at: number, cut: number) => { const a = w / 2 - inset, b = l / 2 - inset; return [[a, -b + cut], [a, b - cut], [a - cut, b], [-a + cut, b], [-a, b - cut], [-a, -b + cut], [-a + cut, -b], [a - cut, -b]].map(([u, v]) => new THREE.Vector3(x + u, at, z + v)); };
    const r = [ring(gap, y - h, 0.1), ring(gap + slope * 0.7, y - 0.12, 0.22), ring(gap + slope + 0.06, y, 0.26)], shade = [0.72, 0.92];
    for (let s = 0; s < 2; s++) for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; this.tri(r[s][i], r[s + 1][i], r[s + 1][j], shade[s]); this.tri(r[s][i], r[s + 1][j], r[s][j], shade[s]); }
    for (let i = 1; i < 7; i++) this.tri(r[2][0], r[2][i + 1], r[2][i], 1);
    if (label >= 0) this.label(x, y + 0.02, z, Math.min(w, l, 3.4) * 0.62, label, ink);
  }
  label(x: number, y: number, z: number, size: number, i: number, ink: string) {
    const s = size / 2, u = (i % 8) / 8, v = 1 - Math.floor(i / 8) / 8, e = 1 / 8; this.col.set(ink);
    for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, 1], [1, -1], [-1, -1]]) { this.lp.push(x + a * s, y, z + b * s); this.uv.push(u + ((a + 1) / 2) * e, v - ((b + 1) / 2) * e); this.lc.push(this.col.r, this.col.g, this.col.b); }
  }
  build(letters: THREE.Material) {
    const g = new THREE.Group(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    if (this.p.length) { const b = new THREE.BufferGeometry(); b.setAttribute('position', f(this.p, 3)); b.setAttribute('normal', f(this.n, 3)); b.setAttribute('color', f(this.c, 3)); const m = new THREE.Mesh(b, paint); m.castShadow = m.receiveShadow = true; g.add(m); }
    if (this.lp.length) { const b = new THREE.BufferGeometry(); b.setAttribute('position', f(this.lp, 3)); b.setAttribute('uv', f(this.uv, 2)); b.setAttribute('color', f(this.lc, 3)); g.add(new THREE.Mesh(b, letters)); }
    return g;
  }
}

/** A word as a picture, for the ground and for signs. Kept, so the same word is only drawn once. */
const words = new Map<string, { mat: THREE.MeshBasicMaterial; ratio: number }>();
export function word(text: string, color = '#ffffff', edge = '#2a1d5c') {
  const key = text + color + edge, old = words.get(key); if (old) { words.delete(key); words.set(key, old); return old; }
  const cv = document.createElement('canvas'), c = cv.getContext('2d')!, lines = text.split('\n'), font = (i: number) => `900 ${i ? 58 : 104}px ui-rounded, 'Arial Rounded MT Bold', system-ui, sans-serif`;
  let w = 0; lines.forEach((t, i) => { c.font = font(i); w = Math.max(w, c.measureText(t).width); });
  cv.width = Math.ceil(w + 48); cv.height = 140 + (lines.length - 1) * 76; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = edge; c.fillStyle = color;
  lines.forEach((t, i) => { c.font = font(i); c.lineWidth = i ? 14 : 20; const y = i ? 148 + (i - 1) * 76 : 72; c.strokeText(t, cv.width / 2, y); c.fillText(t, cv.width / 2, y); });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const made = { mat: new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }), ratio: cv.height / cv.width };
  words.set(key, made);
  return made;
}
/** Throws away words nobody has looked at for a while (each stage has its own number). */
export function forget(keep = 90) { for (const [k, w] of words) { if (words.size <= keep) return; w.mat.map?.dispose(); w.mat.dispose(); words.delete(k); } }
const FLAT = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), UPRIGHT = new THREE.PlaneGeometry(1, 1);
export function groundWord(text: string, w: number, color?: string, edge?: string) { const t = word(text, color, edge), m = new THREE.Mesh(FLAT, t.mat); m.scale.set(w, 1, w * t.ratio * 1.5); m.renderOrder = 2; return m; }
export function signWord(text: string, w: number, color?: string, edge?: string) { const t = word(text, color, edge), m = new THREE.Mesh(UPRIGHT, t.mat); m.scale.set(w, w * t.ratio, 1); return m; }
export const shared = new Set<THREE.BufferGeometry>([FLAT, UPRIGHT]);

/** A big arch made of keys to run through. */
export function arch(w: number, colors: string[]) {
  const g = new THREE.Group(), top = Math.round(w / 2);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const k = group(box(1.5, 1.24, 1.5, colors[i % colors.length], 0, 0.62 + i * 1.3, 0, 0.2)); k.position.x = s * (w / 2 + 0.75); g.add(k); }
  for (let i = 0; i < top; i++) g.add(box(w / top + 0.28, 1.3, 1.5, colors[(i + 1) % colors.length], (i - (top - 1) / 2) * ((w + 3) / top), 5.86, 0, 0.2));
  return solid(g);
}
/** The treadmill. Its belt is a separate mesh that slides. */
export function treadmill() {
  const g = solid(group(box(3.6, 0.3, 6, '#3a3560', 0, 0.02, 0, 0.1), box(0.35, 0.34, 6, '#ffcb3d', -1.75, 0.14, 0, 0.1), box(0.35, 0.34, 6, '#ffcb3d', 1.75, 0.14, 0, 0.1),
    box(0.24, 2.3, 0.24, '#ececf6', -1.7, 1.2, -2.7), box(0.24, 2.3, 0.24, '#ececf6', 1.7, 1.2, -2.7), box(3.7, 0.95, 0.35, '#3a3560', 0, 2.3, -2.8, 0.14), box(3.2, 0.65, 0.1, '#47e0ff', 0, 2.3, -2.6, 0.04),
    box(0.16, 0.16, 1.9, '#ff5f9e', -1.7, 1.45, -1.9), box(0.16, 0.16, 1.9, '#ff5f9e', 1.7, 1.45, -1.9)));
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; const c = cv.getContext('2d')!; c.fillStyle = '#57528a'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#6f6aa8'; c.fillRect(0, 0, 64, 20); c.fillStyle = '#ffcb3d'; c.beginPath(); c.moveTo(20, 52); c.lineTo(32, 36); c.lineTo(44, 52); c.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 4);
  const belt = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 5.7).rotateX(-Math.PI / 2), toon({ map: t })); belt.position.y = 0.19; belt.receiveShadow = true;
  const all = group(g, belt); return { all, belt: t };
}
/** The shop: a stand with a keyboard key roof. */
export function shop() {
  const g = group(box(4.6, 1.2, 1.3, '#8a5cf0', 0, 0.6, 0, 0.12), box(4.9, 0.2, 1.6, '#fff3d6', 0, 1.25, 0, 0.06), box(0.24, 2.4, 0.24, '#ececf6', -2.1, 2.3, -0.4), box(0.24, 2.4, 0.24, '#ececf6', 2.1, 2.3, -0.4));
  for (let i = 0; i < 6; i++) g.add(box(0.86, 0.5, 2.3, i % 2 ? '#ffffff' : '#ff5f9e', -2.15 + i * 0.86, 3.6, 0.1, 0.12));
  // little things for sale: a tiny treadmill, a bolt, a jar of sticky slime
  g.add(box(0.8, 0.14, 1, '#3a3560', -1.4, 1.45, 0.1), box(0.8, 0.5, 0.1, '#47e0ff', -1.4, 1.75, -0.35), cyl(0.3, 0.3, 0.6, '#7df08a', 1.3, 1.65, 0.1), cyl(0.33, 0.33, 0.12, '#ffffff', 1.3, 2, 0.1));
  const bolt = part(new THREE.ExtrudeGeometry(boltShape(), { depth: 0.16, bevelEnabled: false }), '#ffd23f', 0, 1.9, 0.1); g.add(bolt);
  return solid(g);
}
function boltShape() { const s = new THREE.Shape(); ([[0.1, 0.6], [-0.35, -0.08], [-0.05, -0.08], [-0.15, -0.6], [0.35, 0.12], [0.05, 0.12]] as const).forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return s; }
/** A desk with four sliders, one for each custom speed. */
export function desk() {
  const g = group(box(3.4, 1, 1.4, '#2fa58c', 0, 0.5, 0, 0.12), box(3.6, 0.2, 1.7, '#ffffff', 0, 1.1, 0, 0.06));
  for (let i = 0; i < 4; i++) g.add(box(0.14, 0.06, 1.2, '#3a3560', -1.2 + i * 0.8, 1.23, 0), box(0.5, 0.24, 0.26, ['#ff5f9e', '#ffd23f', '#47e0ff', '#7df08a'][i], -1.2 + i * 0.8, 1.33, 0.4 - i * 0.27, 0.06));
  return solid(g);
}
/** A gold coin to pick up, standing up. */
export function coin() { return solid(group(part(new THREE.CylinderGeometry(0.46, 0.46, 0.16, 24), '#ffb21e', 0, 0, 0, Math.PI / 2), part(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 24), '#ffe98a', 0, 0, 0, Math.PI / 2), box(0.12, 0.34, 0.25, '#f09a10', 0, 0, 0, 0.03)), false).geometry; }
/** A rough, round boulder, radius 1, with cracks and moss. */
export function boulder() {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.getAttribute('position'), v = new THREE.Vector3(), c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = Math.sin(v.x * 5 + 1) * Math.sin(v.y * 6) * Math.sin(v.z * 5 + 2), m = Math.sin(v.x * 9 + v.z * 7) * Math.sin(v.y * 8 + 1); v.multiplyScalar(1 + n * 0.09 + m * 0.035); p.setXYZ(i, v.x, v.y, v.z); col.set(m > 0.45 ? '#6f8a5a' : n < -0.25 ? '#6d6577' : '#9a92a6').toArray(c, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}
export const spinner = (r: number) => solid(group(cyl(0.45, 0.55, 1.1, '#3a3560', 0, 0.55, 0), ball(0.42, '#ffcb3d', 0, 1.15, 0), ...Array.from({ length: 8 }, (_, i) => box(r / 4, 0.42, 0.42, i % 2 ? '#ffffff' : '#ff4d5e', -r + r / 8 + (i * r) / 4, 0.42, 0, 0.08))));
/** A trampoline: a frame with springs, and the mat on its own so it can stretch. */
export function trampoline(w: number, l: number) {
  const g = new THREE.Group(), t = 0.5, hole = (s: number) => [-w / 2 + t / 2, w / 2 - t / 2].map((x) => box(t, 0.4, l, '#ff5f9e', x, -0.16, 0, 0.12)).concat([-l / 2 + t / 2, l / 2 - t / 2].map((z) => box(w, 0.4, t, '#ff5f9e', 0, -0.16 - s, z, 0.12)));
  g.add(...hole(0.004)); for (const x of [-w / 2 + 0.4, w / 2 - 0.4]) for (const z of [-l / 2 + 0.4, l / 2 - 0.4]) for (let i = 0; i < 4; i++) g.add(part(new THREE.TorusGeometry(0.26, 0.07, 6, 14), '#dfe3f2', x, -0.5 - i * 0.24, z, Math.PI / 2));
  const mat = solid(group(box(w - t * 2 + 0.1, 0.1, l - t * 2 + 0.1, '#3b2a86', 0, -0.08, 0, 0.03), ...[0, 1].map((i) => { const a = part(new THREE.ConeGeometry(0.75, 0.05, 3), '#ffe14a', 0, 0, 0.5 - i * 1); a.rotation.y = Math.PI; a.scale.set(1, 1, 0.8); return a; })));
  return { frame: solid(g), mat };
}
/** Half a row of spikes, standing on y = 0. */
export function spikes(w: number, l: number) { const g = new THREE.Group(), nx = 5, nz = 2; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) g.add(part(new THREE.ConeGeometry(0.42, 1.15, 8), '#ff4d5e', ((i + 0.5) / nx - 0.5) * w, 0.57, ((j + 0.5) / nz - 0.5) * l)); return solid(g); }
