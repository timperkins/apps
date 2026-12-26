// Draws School Life in 3D with three.js, in a cartoon style: toon shading, black outlines, big heads, and lots of
// little details (books on shelves, snacks in the vending machines, mud on your clothes, clocks that show the game time).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { stageOf, type Look } from './data';
import type { Other } from '../../net/together';
import type { Game, Person } from './game';
import { browOf, faceOf } from '../../hub/character';
import { CRACK, DOOR_SIGNS, FRONT_DOORS, H, ROOMS, SECRET, TILE, W, WALL_H, tileX, toTile, type Prop, type School } from './world';

// ---------- materials ----------
function toonRamp() {
  const d = new Uint8Array([90, 170, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat);
  t.minFilter = THREE.NearestFilter; t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}
const RAMP = toonRamp();
const TOON = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: RAMP });
function outlineMat(thick: number) {
  const m = new THREE.MeshBasicMaterial({ color: 0x21182b, side: THREE.BackSide });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normalize(normal) * ${thick.toFixed(3)};`); };
  return m;
}
const OUTLINE = outlineMat(0.022);
const CONE_RAYS = 25;
/** The auditorium stage is the only raised floor. */
const floorY = (x: number, z: number) => (x > 98 && x < 126 && z > 70 && z < 76 ? 0.92 : 0);
const OUTLINE_PROP = outlineMat(0.03);

// ---------- merged-geometry builder ----------
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.SphereGeometry(0.5, 16, 12),
  lowball: new THREE.SphereGeometry(0.5, 8, 6),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
  cone: new THREE.ConeGeometry(0.5, 1, 10),
  cap: new THREE.CapsuleGeometry(0.5, 1, 4, 10),
  block: new RoundedBoxGeometry(1, 1, 1, 2, 0.1),
};
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
class Geo {
  list: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: string | THREE.Color, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) {
    const gg = g.index ? g.toNonIndexed() : g.clone();
    if (gg.getAttribute('uv')) gg.deleteAttribute('uv');
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
    gg.applyMatrix4(_m.compose(_p, _q, _s));
    const n = gg.getAttribute('position').count;
    const c = color instanceof THREE.Color ? color : new THREE.Color(color);
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    gg.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.list.push(gg);
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: string | THREE.Color, rx = 0, ry = 0, rz = 0) { this.add(G.box, c, x, y, z, w, h, d, rx, ry, rz); }
  ball(r: number, x: number, y: number, z: number, c: string | THREE.Color, sx = 1, sy = 1, sz = 1, low = false) { this.add(low ? G.lowball : G.ball, c, x, y, z, r * 2 * sx, r * 2 * sy, r * 2 * sz); }
  cyl(r: number, h: number, x: number, y: number, z: number, c: string | THREE.Color, rx = 0, ry = 0, rz = 0, r2 = r) {
    this.add(G.cyl, c, x, y, z, (r + r2), h, (r + r2), rx, ry, rz);
  }
  cone(r: number, h: number, x: number, y: number, z: number, c: string | THREE.Color, rx = 0, ry = 0, rz = 0) { this.add(G.cone, c, x, y, z, r * 2, h, r * 2, rx, ry, rz); }
  cap(r: number, len: number, x: number, y: number, z: number, c: string | THREE.Color, rx = 0, ry = 0, rz = 0) { this.add(G.cap, c, x, y, z, r * 2, len / 2 + r, r * 2, rx, ry, rz); }
  /** A block arm or leg, the size of the round one `cap` would make. */
  limb(r: number, len: number, x: number, y: number, z: number, c: string | THREE.Color) { this.block(r * 1.9, len + r * 1.2, r * 1.9, x, y, z, c); }
  /** A box with soft edges, so its outline has no gaps at the corners. */
  block(w: number, h: number, d: number, x: number, y: number, z: number, c: string | THREE.Color) { this.add(G.block, c, x, y, z, w, h, d); }
  mesh(outline: THREE.Material | null = OUTLINE): THREE.Object3D {
    const grp = new THREE.Group();
    if (!this.list.length) return grp;
    const geo = mergeGeometries(this.list, false)!;
    for (const g of this.list) g.dispose();
    this.list = [];
    grp.add(new THREE.Mesh(geo, TOON));
    if (outline) { const o = new THREE.Mesh(geo, outline); grp.add(o); }
    return grp;
  }
}

// ---------- canvas textures ----------
function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = false) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
const FONT = '"Fredoka", "Comic Sans MS", system-ui, sans-serif';
function floorTex(kind: string) {
  return canvasTex(256, 256, (c) => {
    const sq = (a: string, b: string, n: number) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { c.fillStyle = (x + y) % 2 ? a : b; c.fillRect(x * 256 / n, y * 256 / n, 256 / n, 256 / n); } };
    const speck = (col: string, n: number) => { c.fillStyle = col; for (let i = 0; i < n; i++) c.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); };
    switch (kind) {
      case 'hall': sq('#f3ead2', '#7cc4b8', 4); speck('rgba(0,0,0,.08)', 300); break;
      case 'class': sq('#e8e6df', '#d8d4ca', 4); speck('rgba(0,0,0,.1)', 400); break;
      case 'tile': c.fillStyle = '#f4f8fb'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#c6d4de'; c.lineWidth = 3; for (let i = 0; i <= 8; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32, 256); c.moveTo(0, i * 32); c.lineTo(256, i * 32); c.stroke(); } break;
      case 'grey': sq('#9a9a9e', '#8c8c90', 4); speck('rgba(0,0,0,.15)', 500); break;
      case 'lobby': sq('#efe6d6', '#b33a3a', 2); c.strokeStyle = 'rgba(0,0,0,.15)'; c.strokeRect(0, 0, 256, 256); break;
      case 'cafe': sq('#f6f0e6', '#e05a4a', 8); speck('rgba(0,0,0,.06)', 200); break;
      case 'carpet': c.fillStyle = '#b8404a'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#d4a23a'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.beginPath(); c.arc(x * 32 + 16, y * 32 + 16, 4, 0, 7); c.fill(); } speck('rgba(0,0,0,.12)', 600); break;
      case 'carpet2': c.fillStyle = '#5a5a9a'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#7a7ab8'; c.lineWidth = 6; for (let i = -256; i < 256; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 256, 256); c.stroke(); } speck('rgba(0,0,0,.12)', 500); break;
      case 'rug': c.fillStyle = '#e0a040'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#a04a30'; c.lineWidth = 14; c.strokeRect(20, 20, 216, 216); c.fillStyle = '#3a7ab8'; c.beginPath(); c.arc(128, 128, 50, 0, 7); c.fill(); break;
      default: { // wood
        for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#d9a35e' : '#cf9852'; c.fillRect(0, i * 16, 256, 16); c.fillStyle = 'rgba(80,40,0,.25)'; c.fillRect(((i * 97) % 200), i * 16, 2, 16); c.fillRect(((i * 53 + 120) % 256), i * 16, 2, 16); }
        c.fillStyle = 'rgba(80,40,0,.3)'; for (let i = 0; i < 16; i++) c.fillRect(0, i * 16, 256, 1);
      }
    }
  }, true);
}
function gymTex() {
  // the whole gym floor: planks, the center line for dodgeball, a circle and the keys under the hoops
  return canvasTex(512, 640, (c) => {
    for (let i = 0; i < 80; i++) { c.fillStyle = i % 2 ? '#e0ae68' : '#d6a35c'; c.fillRect(0, i * 8, 512, 8); }
    c.strokeStyle = '#fff'; c.lineWidth = 6; c.strokeRect(20, 20, 472, 600);
    c.strokeStyle = '#d33'; c.lineWidth = 8; c.beginPath(); c.moveTo(20, 320); c.lineTo(492, 320); c.stroke();
    c.strokeStyle = '#fff'; c.lineWidth = 6; c.beginPath(); c.arc(256, 320, 60, 0, 7); c.stroke();
    c.fillStyle = 'rgba(40,90,200,.5)'; c.fillRect(186, 20, 140, 120); c.fillRect(186, 500, 140, 120);
    c.fillStyle = '#2f5fc8'; c.font = `bold 46px ${FONT}`; c.textAlign = 'center'; c.fillText('PINECREST', 256, 250); c.fillText('PINECREST', 256, 420);
  });
}
function textTex(text: string, bg: string, fg: string, w = 256, h = 96, size = 46) {
  return canvasTex(w, h, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6);
    c.fillStyle = fg; c.font = `bold ${size}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    let s = size;
    while (c.measureText(text).width > w - 20 && s > 12) { s -= 2; c.font = `bold ${s}px ${FONT}`; }
    c.fillText(text, w / 2, h / 2 + 2);
  });
}
function boardTex(room: string) {
  return canvasTex(512, 256, (c) => {
    c.fillStyle = '#2f5a3c'; c.fillRect(0, 0, 512, 256);
    c.fillStyle = 'rgba(255,255,255,.06)'; for (let i = 0; i < 30; i++) c.fillRect(Math.random() * 512, Math.random() * 256, 60, 8);
    c.fillStyle = '#f4f4ee'; c.font = `bold 52px ${FONT}`; c.textAlign = 'center';
    if (room === 'math') { c.fillText('2 + 1 = ?', 256, 100); c.font = `34px ${FONT}`; c.fillText('15 + 3 = ?   7 × 8 = ?', 256, 180); }
    else if (room === 'reading') { c.fillText('The cat sat', 256, 95); c.fillText('on the mat.', 256, 160); c.font = `28px ${FONT}`; c.fillText('Ms. Maple\'s class', 256, 225); }
    else { c.fillText('c - a - t', 256, 100); c.font = `34px ${FONT}`; c.fillText('Spelling test Friday!', 256, 180); }
  });
}
function lockerTex() {
  return canvasTex(64, 128, (c) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 64, 128);
    c.fillStyle = '#d6d6d6'; c.fillRect(0, 0, 3, 128); c.fillRect(61, 0, 3, 128);
    c.fillStyle = '#555'; for (let i = 0; i < 5; i++) c.fillRect(14, 10 + i * 6, 36, 3);
    for (let i = 0; i < 5; i++) c.fillRect(14, 98 + i * 5, 36, 2);
    c.fillStyle = '#888'; c.fillRect(46, 56, 8, 18);
    c.fillStyle = '#333'; c.fillRect(48, 60, 4, 10);
  });
}
function crackTex() {
  return canvasTex(128, 192, (c) => {
    c.clearRect(0, 0, 128, 192);
    c.strokeStyle = '#2a1a10'; c.lineWidth = 4; c.lineCap = 'round';
    const line = (pts: number[]) => { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.stroke(); };
    line([64, 10, 58, 50, 72, 80, 54, 120, 66, 160, 60, 186]);
    line([58, 50, 30, 64, 18, 90]); line([72, 80, 104, 90, 112, 120]); line([54, 120, 26, 140]); line([66, 160, 96, 170]);
    c.fillStyle = 'rgba(60,40,20,.25)'; c.beginPath(); c.ellipse(64, 100, 50, 80, 0, 0, 7); c.fill();
  });
}
function frontDoorTex() {
  return canvasTex(256, 192, (c) => {
    c.fillStyle = '#5a6a7a'; c.fillRect(0, 0, 256, 192);
    for (let i = 0; i < 2; i++) { c.fillStyle = '#bfe6ff'; c.fillRect(14 + i * 122, 14, 106, 170); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(24 + i * 122, 20, 14, 150); }
    c.fillStyle = '#9ed06a'; c.fillRect(14, 150, 228, 34); // grass outside
    c.strokeStyle = '#777'; c.lineWidth = 6; c.beginPath(); c.moveTo(100, 90); c.quadraticCurveTo(128, 120, 156, 90); c.stroke();
    c.fillStyle = '#c33'; c.fillRect(88, 56, 80, 30); c.fillStyle = '#fff'; c.font = `bold 20px ${FONT}`; c.textAlign = 'center'; c.fillText('LOCKED', 128, 78);
  });
}
function ceilingTex() {
  return canvasTex(128, 128, (c) => {
    c.fillStyle = '#ecebe4'; c.fillRect(0, 0, 128, 128);
    c.strokeStyle = '#cfcdc4'; c.lineWidth = 2; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32, 128); c.moveTo(0, i * 32); c.lineTo(128, i * 32); c.stroke(); }
    c.fillStyle = '#fffbe6'; c.fillRect(34, 66, 60, 28); c.strokeStyle = '#d8d2b8'; c.strokeRect(34, 66, 60, 28);
  }, true);
}

// ---------- people ----------
/** What a friend at your school sends. dx and dz are the way they face. */
export interface AtSchool { x: number; z: number; dx: number; dz: number; walk: number; mov: boolean; run: boolean; sit: boolean; hid: boolean; g: 'b' | 'g' }
export type Classmate = Other<AtSchool> & { view: AtSchool };

export interface Rig {
  root: THREE.Group; body: THREE.Group; legL: THREE.Group; legR: THREE.Group; armL: THREE.Group; armR: THREE.Group; head: THREE.Group;
  smile: THREE.Object3D; frown: THREE.Object3D; key: string; bat?: THREE.Object3D; shadow: THREE.Mesh; hip: number;
}
const SHADOW_GEO = new THREE.CircleGeometry(0.42, 16).rotateX(-Math.PI / 2);
const SHADOW_MAT = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false });
const darken = (c: string, k: number) => new THREE.Color(c).multiplyScalar(k);
const mix = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);

export interface RigOpts {
  look: Look; kind: Person['kind'] | 'player'; stage: string; dirt: number; scale: number; g: 'b' | 'g'; bat?: boolean; age: number; id?: string;
}
/** Builds a cartoon person. dirt 1 = raggy, torn and muddy; 0 = all cleaned up. */
export function buildRig(o: RigOpts): Rig {
  const L = o.look;
  const zombie = o.kind === 'zombie';
  const adult = o.kind === 'teacher' || o.kind === 'staff';
  const bully = o.kind === 'bully';
  const kidStage = adult ? 'adult' : o.stage;
  const wide = bully ? 1.18 : 1;
  const skin = L.skin;
  // old age (the 900,000,000th year of college...) turns hair gray, then white
  const hairCol = o.age > 0.66 ? '#f2f2f2' : o.age > 0.33 ? '#a8a8ae' : L.hair;
  const shirt = mix(L.shirt, '#7a5a3a', o.dirt * 0.4);
  const pants = mix(L.pants, '#6a4a2a', o.dirt * 0.35);
  const mud = '#6b4a2b';
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  // Short and chunky, like the people in the other games: every piece is drawn in the old, taller numbers and reshaped here.
  const LEG = [1.3, 0.62, 1.3] as const, TORSO = [1.14, 0.88, 1.25] as const, ARM = [1.3, 0.86, 1.3] as const, HEAD = 1.32;
  const hip = 0.86 * LEG[1];
  const headScale = (adult ? 1 : 1 + (1 - o.scale) * 0.4) * HEAD;
  const pivot = (x: number, y: number, z: number) => { const g = new THREE.Group(); g.position.set(x, y, z); body.add(g); return g; };
  // legs
  const legs: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const leg = pivot(s * 0.13 * wide, hip, 0);
    const g = new Geo();
    const shortPants = kidStage === 'kinder' || (kidStage === 'elem' && s === 1 && o.dirt > 0.5);
    if (shortPants && !zombie) { g.limb(0.1, 0.3, 0, -0.18, 0, pants); g.limb(0.075, 0.36, 0, -0.55, 0, skin); }
    else g.limb(0.1 * wide, 0.68, 0, -0.38, 0, pants);
    g.box(0.16, 0.11, 0.28, 0, -0.81, 0.05, L.shoes);
    g.box(0.165, 0.03, 0.29, 0, -0.86, 0.05, '#f4f4f4');
    if (o.dirt > 0.2) { g.ball(0.06, 0.04 * s, -0.3, 0.09, mud, 1, 1, 0.4, true); g.box(0.17, 0.04, 0.2, 0, -0.78, 0.1, mud); }
    if (o.dirt > 0.55) g.ball(0.05, -0.05 * s, -0.55, 0.085, '#3a2a1a', 1.3, 0.7, 0.3, true); // a torn knee
    if (zombie) g.ball(0.05, 0.03, -0.45, 0.09, '#2a3a2a', 1.4, 0.8, 0.3, true);
    const m = g.mesh(); m.scale.set(...LEG); leg.add(m); legs.push(leg);
  }
  // torso
  {
    const g = new Geo();
    const tw = 0.42 * wide;
    g.box(tw * 0.92, 0.16, 0.24, 0, 0.03, 0, pants); // hips
    g.block(tw, 0.56, 0.27 * wide, 0, 0.34, 0, shirt); // a block body
        g.cyl(0.07, 0.1, 0, 0.64, 0, skin); // neck
    g.box(tw * 0.95, 0.05, 0.27, 0, 0.1, 0, '#3a2a1a'); // belt
    if (!adult && !zombie) {
      if (kidStage === 'middle') { // hoodie: hood, pocket, strings
        g.add(new THREE.TorusGeometry(0.13, 0.05, 8, 16, Math.PI), darken(L.shirt, 0.85), 0, 0.62, -0.1, 1, 1, 1, -0.4, 0, 0);
        g.box(0.26, 0.12, 0.02, 0, 0.2, 0.135, darken(L.shirt, 0.85));
        g.cyl(0.008, 0.14, -0.04, 0.5, 0.14, '#fff'); g.cyl(0.008, 0.14, 0.04, 0.5, 0.14, '#fff');
      } else if (kidStage === 'high') { // polo collar and buttons
        g.box(0.1, 0.05, 0.06, -0.06, 0.62, 0.1, '#ffffff', 0, 0, 0.4); g.box(0.1, 0.05, 0.06, 0.06, 0.62, 0.1, '#ffffff', 0, 0, -0.4);
        g.ball(0.012, 0, 0.54, 0.135, '#fff'); g.ball(0.012, 0, 0.48, 0.135, '#fff');
      } else if (kidStage === 'college') { // button shirt with a collar
        g.box(0.1, 0.05, 0.06, -0.06, 0.62, 0.1, darken(L.shirt, 0.8), 0, 0, 0.4); g.box(0.1, 0.05, 0.06, 0.06, 0.62, 0.1, darken(L.shirt, 0.8), 0, 0, -0.4);
        for (let i = 0; i < 4; i++) g.ball(0.012, 0, 0.52 - i * 0.1, 0.135, '#fff');
      } else if (kidStage === 'late') { // suit jacket and tie
        g.box(0.08, 0.38, 0.02, 0, 0.42, 0.13, '#ffffff');
        g.box(0.045, 0.3, 0.02, 0, 0.42, 0.142, '#c23a3a');
        g.box(0.12, 0.34, 0.02, -0.1, 0.4, 0.132, darken(L.shirt, 0.6), 0, 0, 0.12); g.box(0.12, 0.34, 0.02, 0.1, 0.4, 0.132, darken(L.shirt, 0.6), 0, 0, -0.12);
      } else { // t-shirt with a picture
        g.ball(0.05, 0, 0.36, 0.13, mix(L.shirt, '#ffffff', 0.6), 1, 1, 0.25);
        g.ball(0.025, 0, 0.36, 0.142, '#ffd23f', 1, 1, 0.3);
      }
      // a backpack for school kids
      if (kidStage !== 'college' && kidStage !== 'late' && o.kind !== 'player') {
        g.box(0.3, 0.34, 0.14, 0, 0.34, -0.2, darken(L.pants, 1.3)); g.box(0.22, 0.12, 0.05, 0, 0.26, -0.29, darken(L.pants, 1.1));
      }
    }
    if (adult) {
      if (o.g === 'b' && o.id !== 'bruno' && o.id !== 'clerk') { g.box(0.05, 0.32, 0.02, 0, 0.42, 0.135, '#c23a3a'); g.box(0.1, 0.05, 0.06, -0.06, 0.62, 0.1, '#ffffff', 0, 0, 0.4); g.box(0.1, 0.05, 0.06, 0.06, 0.62, 0.1, '#ffffff', 0, 0, -0.4); }
      if (o.g === 'g' && o.id !== 'nurse' && o.id !== 'dumpling') { g.box(0.1, 0.42, 0.02, -0.1, 0.36, 0.132, darken(L.shirt, 0.75)); g.box(0.1, 0.42, 0.02, 0.1, 0.36, 0.132, darken(L.shirt, 0.75)); g.add(new THREE.TorusGeometry(0.08, 0.008, 6, 16), '#f4f0e0', 0, 0.56, 0.1, 1, 1, 1, 1.2, 0, 0); }
      if (o.id === 'bruno') { g.ball(0.03, 0, 0.42, 0.14, '#c0c0c0'); g.add(new THREE.TorusGeometry(0.12, 0.008, 6, 16), '#222', 0, 0.52, 0.06, 1, 1, 1, 1.2, 0, 0); }
      if (o.id === 'nurse') { g.box(0.1, 0.03, 0.02, 0, 0.4, 0.135, '#e33'); g.box(0.03, 0.1, 0.02, 0, 0.4, 0.135, '#e33'); }
      if (o.id === 'dumpling' || o.id === 'clerk') g.box(0.3, 0.45, 0.02, 0, 0.25, 0.132, o.id === 'clerk' ? '#3a9a4a' : '#ffffff');
      if (o.id === 'higgins') { g.box(0.12, 0.42, 0.02, -0.1, 0.36, 0.132, '#1a2448', 0, 0, 0.1); g.box(0.12, 0.42, 0.02, 0.1, 0.36, 0.132, '#1a2448', 0, 0, -0.1); g.box(0.05, 0.3, 0.02, 0, 0.42, 0.14, '#ffd23f'); }
    }
    // Tim's page: you start in raggy, torn, muddy clothes
    if (o.dirt > 0.05 || zombie) {
      const d = zombie ? 0.8 : o.dirt;
      const spots = Math.round(d * 9);
      for (let i = 0; i < spots; i++) {
        const a = (i * 2.4) % (Math.PI * 2), y = 0.12 + ((i * 0.37) % 0.42);
        g.ball(0.045 + (i % 3) * 0.015, Math.sin(a) * tw * 0.52, y, Math.cos(a) * 0.14 * wide, i % 2 ? mud : '#4a3420', 1.2, 0.9, 0.35, true);
      }
      const tears = Math.round(d * 5);
      for (let i = 0; i < tears; i++) {
        const a = (i * 1.7 + 0.6) % (Math.PI * 2);
        g.add(G.box, i % 2 ? '#2a1a10' : skin, Math.sin(a) * tw * 0.53, 0.22 + (i * 0.13) % 0.3, Math.cos(a) * 0.135 * wide, 0.06, 0.03, 0.02, 0, a, 0.7);
      }
      if (d > 0.4) for (let i = 0; i < 10; i++) { // raggy hem
        const a = (i / 10) * Math.PI * 2;
        g.cone(0.035, 0.09, Math.sin(a) * tw * 0.5, 0.04, Math.cos(a) * 0.13 * wide, shirt, Math.PI, 0, 0);
      }
    }
    const m = g.mesh(); m.position.y = hip; m.scale.set(...TORSO); body.add(m);
  }
  // arms
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const arm = pivot(s * 0.325 * wide, hip + 0.53 * TORSO[1], 0);
    const g = new Geo();
    const short = !adult && (kidStage === 'kinder' || kidStage === 'elem' || kidStage === 'high') && !zombie;
    if (short) { g.limb(0.075, 0.12, 0, -0.08, 0, shirt); g.limb(0.06, 0.3, 0, -0.32, 0, skin); }
    else { g.limb(0.075 * wide, 0.44, 0, -0.25, 0, kidStage === 'late' ? darken(L.shirt, 0.6) : shirt); g.box(0.155 * wide, 0.04, 0.155 * wide, 0, -0.48, 0, '#fff'); }
    g.box(0.13, 0.12, 0.13, 0, -0.56, 0, skin);
    if (zombie) g.box(0.03, 0.08, 0.03, 0.03, -0.64, 0.02, skin, 0.3);
    if (o.dirt > 0.3) g.ball(0.04, 0, -0.3, 0.06, mud, 1, 1, 0.4, true);
    const m = g.mesh(); m.scale.set(...ARM); arm.add(m); arms.push(arm);
  }
  // a baseball bat for Apocalypse
  let bat: THREE.Object3D | undefined;
  if (o.bat) {
    const g = new Geo();
    g.cyl(0.022, 0.25, 0, 0.05, 0, '#3a2a1a');
    g.cyl(0.03, 0.55, 0, 0.42, 0, '#c8964e', 0, 0, 0, 0.055);
    g.ball(0.055, 0, 0.7, 0, '#c8964e');
    bat = g.mesh();
    bat.position.set(0, -0.58 * ARM[1], 0.05); bat.rotation.x = Math.PI / 2.4;
    arms[1].add(bat);
  }
  // head
  const head = pivot(0, hip + 0.64 * TORSO[1], 0);
  head.scale.setScalar(headScale);
  {
    const g = new Geo();
    const hr = 0.22;
    g.block(hr * 1.9, hr * 1.95, hr * 1.7, 0, hr * 0.95, 0, skin); // a square block head
    for (const s of [-1, 1]) g.box(0.04, 0.09, 0.07, s * hr * 0.98, hr * 0.92, 0, skin); // ears
    // tall two-tone eyes under thick brows, like My Character's
    const hx = `#${new THREE.Color(hairCol).getHexString()}`;
    const { iris } = faceOf({ skin, hair: String(L.hairStyle), hairColor: hx }), brow = browOf({ skin, hairColor: hx });
    for (const s of [-1, 1]) {
      const x = s * 0.092, z = hr * 0.86;
      g.box(0.078, 0.115, 0.012, x, hr * 1.02, z, zombie ? '#3a0a0a' : '#231a2b');
      g.box(0.054, 0.042, 0.012, x, hr * 0.87, z + 0.005, zombie ? '#d02020' : iris);
      g.box(0.028, 0.032, 0.012, x - 0.013, hr * 1.18, z + 0.006, '#ffffff');
      g.box(0.105, 0.03, 0.02, x, hr * 1.42, z, brow, 0, 0, (bully || zombie ? 1 : -1) * s * (bully || zombie ? 0.25 : 0.06));
    }
    g.box(0.04, 0.03, 0.03, 0, hr * 0.76, hr * 0.86, darken(skin, 0.85)); // nose
    if (!zombie && !bully) { g.ball(0.035, -0.13, hr * 0.72, hr * 0.78, '#ff9a9a', 1, 0.6, 0.3); g.ball(0.035, 0.13, hr * 0.72, hr * 0.78, '#ff9a9a', 1, 0.6, 0.3); }
    if (L.freckles) for (let i = 0; i < 6; i++) g.ball(0.008, (i % 3 - 1) * 0.03 + (i < 3 ? -0.11 : 0.11), hr * 0.78 + (i % 2) * 0.02, hr * 0.86, '#a0603a');
    if (o.dirt > 0.6) g.ball(0.04, 0.12, hr * 0.62, hr * 0.8, mud, 1.2, 0.7, 0.3, true); // mud on your cheek
    if (L.glasses) {
      for (const s of [-1, 1]) g.add(new THREE.TorusGeometry(0.076, 0.007, 6, 18), '#222', s * 0.092, hr * 1.02, hr * 0.98, 1, 1, 1);
      g.box(0.04, 0.012, 0.012, 0, hr * 1.04, hr * 0.99, '#222');
    }
    // hair styles
    const hc = hairCol;
    const hs = zombie ? 2 : L.hairStyle;
    const top = () => { // a slab on top, one down the back and two sideburns
      g.block(hr * 2.02, hr * 0.42, hr * 1.86, 0, hr * 1.92, -0.004, hc);
      g.block(hr * 2.02, hr * 1.3, hr * 0.3, 0, hr * 1.35, -hr * 0.8, hc);
      for (const s of [-1, 1]) g.block(hr * 0.16, hr * 0.7, hr * 0.8, s * hr * 0.97, hr * 1.5, -hr * 0.3, hc);
    };
    if (hs === 0) { top(); g.ball(hr * 0.5, 0, hr * 1.5, hr * 0.55, hc, 1.6, 0.35, 0.6); }
    else if (hs === 1) { top(); for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; g.cone(0.06, 0.16, Math.sin(a) * 0.12, hr * 1.7, Math.cos(a) * 0.1 - 0.02, hc, Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5); } }
    else if (hs === 2) { top(); for (let i = 0; i < 6; i++) g.ball(0.08, Math.sin(i * 1.3) * 0.15, hr * 1.6 + (i % 2) * 0.04, Math.cos(i * 1.3) * 0.12, hc, 1, 0.8, 1, true); }
    else if (hs === 3) { top(); g.ball(0.09, 0, hr * 1.3, -hr * 1.05, hc); g.cap(0.06, 0.22, 0, hr * 0.85, -hr * 1.25, hc, 0.4); g.ball(0.035, 0, hr * 1.35, -hr * 0.98, '#ff6b9a'); }
    else if (hs === 4) { top(); g.ball(0.09, -hr * 1.05, hr * 1.25, -0.02, hc); g.ball(0.09, hr * 1.05, hr * 1.25, -0.02, hc); g.ball(0.03, -hr * 0.95, hr * 1.4, 0.03, '#ffd23f'); g.ball(0.03, hr * 0.95, hr * 1.4, 0.03, '#ffd23f'); }
    else if (hs === 5) { top(); g.box(hr * 1.9, hr * 1.7, 0.1, 0, hr * 0.6, -hr * 0.85, hc); g.ball(hr * 0.5, -0.1, hr * 1.5, hr * 0.5, hc, 1.4, 0.4, 0.7); }
    else if (hs === 6) { // backward cap
      g.block(hr * 2.06, hr * 0.62, hr * 1.9, 0, hr * 1.86, 0, '#2a2a30'); g.box(0.24, 0.03, 0.16, 0, hr * 1.62, -hr * 1.1, '#2a2a30');
      g.ball(0.02, 0, hr * 2.18, 0, '#e33');
    } else if (hs === 7) { // bald on top, hair at the sides
      g.ball(0.08, -hr * 0.92, hr * 1.05, -0.03, hc, 0.8, 1.2, 1.3); g.ball(0.08, hr * 0.92, hr * 1.05, -0.03, hc, 0.8, 1.2, 1.3); g.ball(0.1, 0, hr * 0.95, -hr * 0.92, hc, 1.8, 1, 0.6);
    } else if (hs === 8) { // coach cap
      g.block(hr * 2.06, hr * 0.62, hr * 1.9, 0, hr * 1.9, 0, '#e33b3b'); g.box(0.3, 0.03, 0.18, 0, hr * 1.66, hr * 1.2, '#e33b3b'); g.box(0.1, 0.07, 0.02, 0, hr * 1.92, hr * 0.96, '#fff');
    }
    if (o.dirt > 0.45 && !zombie) for (let i = 0; i < 4; i++) g.cone(0.03, 0.1, (i - 1.5) * 0.08, hr * 1.82, 0.02, hc, (i % 2 ? 0.5 : -0.4), 0, (i - 1.5) * 0.4); // messy tufts
    if (o.id === 'dumpling') g.block(hr * 2.12, hr * 0.6, hr * 1.98, 0, hr * 1.92, 0, '#f0f0ff'); // hairnet
    if (o.kind === 'player' && o.age > 0.66 && o.g === 'b') g.ball(0.12, 0, hr * 0.5, hr * 0.7, '#f2f2f2', 1.4, 1, 0.8); // a long white beard
    const m = g.mesh(); head.add(m);
  }
  // smile / frown, swapped by mood
  const mouth = (up: boolean) => {
    const g = new Geo();
    if (zombie) g.ball(0.05, 0, 0.13, 0.205, '#3a0a0a', 1.2, 0.8, 0.3);
    else g.add(new THREE.TorusGeometry(0.055, 0.013, 6, 12, Math.PI), '#7a1f2a', 0, up ? 0.15 : 0.11, 0.205, 1, 1, 1, 0, 0, up ? Math.PI : 0);
    const mm = g.mesh(null); head.add(mm); return mm;
  };
  const smile = mouth(true), frown = mouth(false);
  root.scale.setScalar(o.scale);
  const shadow = new THREE.Mesh(SHADOW_GEO, SHADOW_MAT);
  shadow.position.y = 0.02;
  root.add(shadow);
  return { root, body, legL: legs[0], legR: legs[1], armL: arms[0], armR: arms[1], head, smile, frown, key: '', bat, shadow, hip };
}

// ---------- the renderer ----------
export class Renderer {
  r: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  cam: THREE.PerspectiveCamera;
  private game: Game;
  private rigs = new Map<string, Rig>();
  /** Friends playing on other devices, at the same school. */
  classmates: Classmate[] = [];
  private me!: Rig;
  private meKey = '';
  private walls: THREE.Object3D[] = [];
  private cone: THREE.Mesh;
  private balls: THREE.Mesh[] = [];
  private fxSprites: THREE.Sprite[] = [];
  private clockTex: THREE.CanvasTexture;
  private clockMin = -1;
  private fpHands: THREE.Group;
  private finish: THREE.Mesh;
  private bunting: THREE.Group;
  camYaw = Math.PI;
  camPitch = 0.28;
  view: 1 | 3 = 3;
  /** Set during cutscenes: where the camera is and what it looks at. */
  shot: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;

  constructor(host: HTMLElement, game: Game) {
    this.game = game;
    this.r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.r.domElement);
    this.cam = new THREE.PerspectiveCamera(68, 1, 0.05, 260);
    this.scene.background = new THREE.Color('#f6f1e0');
    this.scene.fog = new THREE.Fog('#f6f1e0', 60, 150);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#c8b090', 1.6));
    const sun = new THREE.DirectionalLight('#fff6e0', 1.4);
    sun.position.set(30, 60, 20);
    this.scene.add(sun);
    this.clockTex = canvasTex(128, 128, () => {});
    this.buildStatic();
    this.buildWalls();
    // the teacher's sight cone (Tim's drawing: a teacher with a sight triangle)
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((CONE_RAYS + 1) * 3), 3));
    const idx: number[] = [];
    for (let i = 0; i < CONE_RAYS - 1; i++) idx.push(0, i + 2, i + 1);
    cg.setIndex(idx);
    this.cone = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ color: '#ffe14a', transparent: true, opacity: 0.32, depthWrite: false }));
    this.cone.visible = false;
    this.cone.frustumCulled = false;
    this.scene.add(this.cone);
    // hands you see in first person
    this.fpHands = new THREE.Group();
    this.cam.add(this.fpHands);
    this.scene.add(this.cam);
    // field day bits
    this.finish = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: canvasTex(32, 256, (c) => { for (let y = 0; y < 32; y++) for (let x = 0; x < 4; x++) { c.fillStyle = (x + y) % 2 ? '#111' : '#fff'; c.fillRect(x * 8, y * 8, 8, 8); } }) }));
    this.finish.visible = false;
    this.scene.add(this.finish);
    this.bunting = new THREE.Group();
    {
      const g = new Geo();
      const cols = ['#e33b3b', '#ffd23f', '#2f7df6', '#3fbf6a', '#ff8fb3'];
      for (let row = 0; row < 3; row++) for (let i = 0; i < 30; i++) {
        const x = tileX(48) + i * 1.0, z = tileX(3 + row * 7);
        g.cone(0.22, 0.4, x, WALL_H - 0.55, z, cols[(i + row) % cols.length], Math.PI, 0, 0);
      }
      this.bunting.add(g.mesh(null));
    }
    this.bunting.visible = false;
    this.scene.add(this.bunting);
  }

  resize(w: number, h: number) {
    this.r.setSize(w, h, false);
    this.cam.aspect = w / Math.max(1, h);
    this.cam.updateProjectionMatrix();
  }

  // ---------- the building ----------
  private floorMats = new Map<string, THREE.Material>();
  private buildStatic() {
    const s = this.game.school;
    const addFloor = (r: { x0: number; y0: number; x1: number; y1: number; floor: string; id: string }) => {
      const w = (r.x1 - r.x0 + 1) * TILE, d = (r.y1 - r.y0 + 1) * TILE;
      let mat: THREE.Material;
      if (r.id === 'gym') mat = new THREE.MeshLambertMaterial({ map: gymTex() });
      else {
        let base = this.floorMats.get(r.floor);
        if (!base) { base = new THREE.MeshLambertMaterial({ map: floorTex(r.floor) }); this.floorMats.set(r.floor, base); }
        const m = (base as THREE.MeshLambertMaterial).clone();
        m.map = (base as THREE.MeshLambertMaterial).map!.clone();
        m.map.repeat.set(w / 4, d / 4); m.map.needsUpdate = true;
        mat = m;
      }
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat);
      mesh.position.set(r.x0 * TILE + w / 2, 0, r.y0 * TILE + d / 2);
      this.scene.add(mesh);
      return mesh;
    };
    for (const r of ROOMS) addFloor(r);
    // door floors
    for (const i of s.doors) {
      const x = i % W, y = (i / W) | 0;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(TILE, TILE).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#b8a888' }));
      m.position.set(tileX(x), 0.005, tileX(y)); this.scene.add(m);
    }
    // ceiling (seen from below only, so cutscene shots from above see in)
    const ct = ceilingTex(); ct.repeat.set(W * TILE / 4, H * TILE / 4);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W * TILE, H * TILE).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: ct }));
    ceil.position.set(W * TILE / 2, WALL_H, H * TILE / 2);
    this.scene.add(ceil);
    this.ceiling = ceil;
    // lockers: one instanced mesh, colors by hall
    const lockGeo = new THREE.BoxGeometry(0.94, 1.95, 0.5);
    const plain = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    const front = new THREE.MeshLambertMaterial({ map: lockerTex() });
    const lm = new THREE.InstancedMesh(lockGeo, [plain, plain, plain, plain, front, plain], s.lockers.length);
    const cols = ['#3f7fd6', '#d64545', '#f2b632', '#3fae6a', '#8a5ad6'];
    s.lockers.forEach((l, i) => {
      _e.set(0, l.rot, 0); _q.setFromEuler(_e); _p.set(l.x, 0.98, l.z); _s.set(1, 1, 1);
      lm.setMatrixAt(i, _m.compose(_p, _q, _s));
      const c = cols[Math.floor(l.tx / 9 + l.ty / 9) % cols.length];
      lm.setColorAt(i, new THREE.Color(c));
    });
    lm.instanceMatrix.needsUpdate = true;
    this.scene.add(lm);
    this.lockerMesh = lm;
    // props, all merged
    this.buildProps();
    // signs over doors
    for (const d of DOOR_SIGNS) {
      const room = ROOMS.find((r) => r.id === d.room)!;
      const tx = Math.floor(d.x), ty = d.y;
      // which side is the hall?
      let dx = 0, dz = 0;
      for (const [ax, az] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { if (s.roomAt[(ty + az) * W + tx] === 'hall' && !s.doors.has((ty + az) * W + tx)) { dx = ax; dz = az; } }
      if (d.room === 'lobby' || d.room === 'detention') { dx = d.room === 'lobby' ? 1 : -1; dz = 0; }
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.62), new THREE.MeshBasicMaterial({ map: textTex(room.name, '#2a3a6a', '#ffffff', 320, 90, 40) }));
      sign.position.set(d.x * TILE + TILE / 2 + dx * 1.02, 3.7, ty * TILE + TILE / 2 + dz * 1.02);
      sign.rotation.y = Math.atan2(dx, dz);
      this.scene.add(sign);
    }
    // front doors (locked)
    const fd = new THREE.Mesh(new THREE.PlaneGeometry((FRONT_DOORS.x1 - FRONT_DOORS.x0 + 1) * TILE, 3.4), new THREE.MeshBasicMaterial({ map: frontDoorTex() }));
    fd.position.set((FRONT_DOORS.x0 + FRONT_DOORS.x1 + 1) / 2 * TILE, 1.7, FRONT_DOORS.y * TILE - 0.02);
    fd.rotation.y = Math.PI;
    this.scene.add(fd);
    const welcome = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.9), new THREE.MeshBasicMaterial({ map: textTex('Welcome to Pinecrest School!', '#ffd23f', '#3a2416', 512, 80, 40) }));
    welcome.position.set(fd.position.x, 3.9, FRONT_DOORS.y * TILE - 0.03); welcome.rotation.y = Math.PI;
    this.scene.add(welcome);
  }
  private ceiling!: THREE.Mesh;
  private lockerMesh!: THREE.InstancedMesh;
  private propGroup = new THREE.Group();
  private textured: THREE.Object3D[] = [];

  private buildProps() {
    this.scene.remove(this.propGroup);
    this.propGroup = new THREE.Group();
    for (const t of this.textured) this.scene.remove(t);
    this.textured = [];
    const g = new Geo();
    const s = this.game.school;
    const wood = '#b07a46', dark = '#5a3a22', metal = '#8a96a4';
    const bookCols = ['#d64545', '#3f7fd6', '#3fae6a', '#f2b632', '#8a5ad6', '#ff8a3a', '#2ab0b0', '#e8e0d0'];
    const tex = (map: THREE.Texture, w: number, h: number, x: number, y: number, z: number, rot: number, basic = true) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic ? new THREE.MeshBasicMaterial({ map, transparent: true }) : new THREE.MeshLambertMaterial({ map }));
      m.position.set(x, y, z); m.rotation.y = rot; this.scene.add(m); this.textured.push(m); return m;
    };
    for (const p of s.props) {
      const { x, z, rot } = p;
      const cs = Math.cos(rot), sn = Math.sin(rot);
      // local (lx, lz) → world, so parts can be laid out facing +z
      const P = (lx: number, lz: number): [number, number] => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
      const B = (w: number, h: number, d: number, lx: number, y: number, lz: number, c: string | THREE.Color, rx = 0) => { const [wx, wz] = P(lx, lz); g.box(w, h, d, wx, y, wz, c, rx, rot); };
      const C = (r: number, h: number, lx: number, y: number, lz: number, c: string, r2?: number) => { const [wx, wz] = P(lx, lz); g.cyl(r, h, wx, y, wz, c, 0, 0, 0, r2); };
      const S = (r: number, lx: number, y: number, lz: number, c: string, sx = 1, sy = 1, sz = 1) => { const [wx, wz] = P(lx, lz); g.ball(r, wx, y, wz, c, sx, sy, sz); };
      switch (p.kind) {
        case 'desk': {
          B(1.1, 0.06, 0.62, 0, 0.72, 0, '#d8b07a'); B(1.04, 0.3, 0.5, 0, 0.52, -0.02, '#9aa4b0');
          for (const [a, b] of [[-0.5, -0.26], [0.5, -0.26], [-0.5, 0.26], [0.5, 0.26]]) B(0.04, 0.7, 0.04, a, 0.35, b, metal);
          // chair
          B(0.5, 0.05, 0.46, 0, 0.44, 0.72, '#3f7fd6'); B(0.5, 0.42, 0.05, 0, 0.7, 0.96, '#3f7fd6');
          for (const [a, b] of [[-0.22, 0.52], [0.22, 0.52], [-0.22, 0.92], [0.22, 0.92]]) B(0.035, 0.44, 0.035, a, 0.22, b, metal);
          if ((x * 13 + z) % 3 < 1) { B(0.3, 0.05, 0.22, -0.2, 0.775, 0, bookCols[Math.floor(x + z) % 8]); B(0.18, 0.015, 0.02, 0.25, 0.76, 0.05, '#ffd23f'); }
          break;
        }
        case 'tdesk':
          B(1.9, 0.08, 0.9, 0, 0.78, 0, wood); B(0.5, 0.74, 0.86, -0.68, 0.37, 0, darken(wood, 0.85)); B(0.5, 0.74, 0.86, 0.68, 0.37, 0, darken(wood, 0.85));
          B(0.12, 0.04, 0.04, -0.68, 0.5, 0.44, '#d8c070'); B(0.12, 0.04, 0.04, 0.68, 0.5, 0.44, '#d8c070');
          S(0.08, 0.6, 0.9, 0.1, '#e33b3b'); C(0.01, 0.06, 0.6, 0.99, 0.1, '#4a2a10'); // an apple
          B(0.4, 0.02, 0.3, -0.2, 0.83, 0, '#ffffff'); C(0.06, 0.13, 0.2, 0.88, -0.2, '#3f7fd6');
          break;
        case 'board': {
          const [wx, wz] = P(0, 0.02);
          tex(boardTex(p.data ?? ''), 4.6, 2.1, wx, 2.2, wz, rot, false);
          B(4.8, 2.3, 0.06, 0, 2.2, -0.01, '#8a5a2a'); B(4.6, 0.06, 0.16, 0, 1.12, 0.06, '#8a5a2a');
          B(0.14, 0.04, 0.04, 1.4, 1.17, 0.08, '#ffffff'); B(0.14, 0.04, 0.04, 1.7, 1.17, 0.08, '#ff9ad0');
          break;
        }
        case 'shelf': {
          const w = p.w ?? 2;
          B(w, 2.1, 0.5, 0, 1.05, 0, darken(wood, 0.9));
          for (let r = 0; r < 4; r++) {
            B(w - 0.1, 0.04, 0.46, 0, 0.25 + r * 0.5, 0.03, darken(wood, 1.1));
            let bx = -w / 2 + 0.1;
            let k = Math.floor(x * 7 + z * 3 + r * 11);
            while (bx < w / 2 - 0.15) { const bw = 0.06 + (k % 3) * 0.03, bh = 0.3 + (k % 4) * 0.04; B(bw, bh, 0.32, bx + bw / 2, 0.27 + r * 0.5 + bh / 2, 0.08, bookCols[k % 8]); bx += bw + 0.01; k = (k * 31 + 7) % 97; }
          }
          break;
        }
        case 'table': {
          const w = p.w ?? 2;
          if (p.room === 'cafeteria') {
            B(w * 1.6, 0.07, 1.2, 0, 0.74, 0, '#e8e2d4'); B(0.08, 0.7, 0.9, -w * 0.6, 0.37, 0, metal); B(0.08, 0.7, 0.9, w * 0.6, 0.37, 0, metal);
            B(w * 1.6, 0.06, 0.34, 0, 0.44, 0.9, '#3f7fd6'); B(w * 1.6, 0.06, 0.34, 0, 0.44, -0.9, '#3f7fd6');
            for (let i = 0; i < 3; i++) { B(0.38, 0.03, 0.28, -w * 0.5 + i * w * 0.5, 0.79, 0.25, '#d8d8d8'); S(0.07, -w * 0.5 + i * w * 0.5, 0.83, 0.25, ['#e8b040', '#c84a3a', '#7ac04a'][i], 1, 0.5, 1); }
          } else {
            B(w + 0.4, 0.08, 1.2, 0, 0.76, 0, wood); for (const a of [-1, 1]) for (const b of [-1, 1]) B(0.08, 0.74, 0.08, a * (w / 2), 0.37, b * 0.5, darken(wood, 0.8));
            B(0.4, 0.06, 0.3, -0.3, 0.82, 0, bookCols[3]); C(0.08, 0.3, 0.6, 0.95, 0, '#ffe08a', 0.04);
          }
          break;
        }
        case 'counter': {
          const w = p.w ?? 6;
          B(w * 2, 1.0, 1.0, 0, 0.5, 0, '#c0c8d0'); B(w * 2, 0.06, 1.1, 0, 1.03, 0, '#e8eef2');
          B(w * 2, 0.04, 0.4, 0, 1.55, 0.25, '#bfe6ff'); // sneeze guard
          for (let i = 0; i < 6; i++) { B(1.2, 0.06, 0.6, -w + 1 + i * 2, 1.08, -0.1, '#9aa4b0'); S(0.25, -w + 1 + i * 2, 1.15, -0.1, ['#f2b632', '#c84a3a', '#7ac04a', '#e8d8b0', '#8a5a3a', '#ff8a3a'][i], 1.6, 0.3, 0.9); }
          for (let i = 0; i < 5; i++) B(0.5, 0.03, 0.4, w - 0.5, 1.08 + i * 0.03, 0.3, i % 2 ? '#e05a4a' : '#ffd23f');
          break;
        }
        case 'vending': {
          B(1.5, 2.3, 0.9, 0, 1.15, 0, '#d63a3a'); B(1.0, 1.7, 0.04, -0.15, 1.35, 0.45, '#1a2a3a');
          for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) B(0.16, 0.2, 0.1, -0.5 + c * 0.24, 0.7 + r * 0.31, 0.42, bookCols[(r * 4 + c) % 8]);
          B(0.3, 0.6, 0.06, 0.52, 1.5, 0.46, '#2a2a30'); B(0.1, 0.03, 0.02, 0.52, 1.5, 0.5, '#ffd23f');
          B(0.9, 0.2, 0.06, -0.15, 0.35, 0.46, '#111');
          B(1.3, 0.25, 0.05, 0, 2.15, 0.46, '#ffd23f');
          break;
        }
        case 'storecounter': {
          const w = p.w ?? 3;
          B(w, 1.0, 0.8, 0, 0.5, 0, '#3fae6a'); B(w, 0.06, 0.9, 0, 1.03, 0, '#e8e2d4');
          B(0.5, 0.35, 0.4, 0.8, 1.24, 0, '#555'); B(0.4, 0.2, 0.05, 0.8, 1.5, -0.05, '#7ae07a');
          for (let i = 0; i < 3; i++) { C(0.13, 0.3, -0.8 + i * 0.32, 1.21, 0.1, '#cfefff'); S(0.1, -0.8 + i * 0.32, 1.2, 0.1, bookCols[i + 2], 1, 0.6, 1); }
          S(0.12, 0.2, 1.4, 0, '#9aa4b0'); B(0.04, 0.5, 0.04, 0.2, 1.2, 0, '#5a3a22'); // a pickaxe on display
          B(0.4, 0.06, 0.06, 0.2, 1.48, 0, '#9aa4b0');
          break;
        }
        case 'weights':
          B(0.4, 0.08, 1.3, 0, 0.5, 0, '#2a2a30'); B(0.08, 0.5, 0.08, 0, 0.25, 0.4, metal); B(0.08, 0.5, 0.08, 0, 0.25, -0.4, metal);
          B(0.06, 0.9, 0.06, -0.3, 0.45, -0.55, metal); B(0.06, 0.9, 0.06, 0.3, 0.45, -0.55, metal);
          { const [wx, wz] = P(0, -0.55); g.cyl(0.025, 1.6, wx, 0.92, wz, '#c0c0c0', 0, rot, Math.PI / 2); }
          for (const s2 of [-0.7, 0.7]) { const [wx, wz] = P(s2, -0.55); g.cyl(0.22, 0.08, wx, 0.92, wz, '#2a2a30', 0, rot, Math.PI / 2); }
          break;
        case 'treadmill':
          B(0.8, 0.2, 1.8, 0, 0.1, 0, '#3a3a44'); B(0.7, 0.03, 1.6, 0, 0.21, 0, '#1a1a20');
          B(0.05, 1.1, 0.05, -0.38, 0.6, -0.8, metal); B(0.05, 1.1, 0.05, 0.38, 0.6, -0.8, metal); B(0.8, 0.3, 0.12, 0, 1.2, -0.85, '#555'); B(0.4, 0.15, 0.02, 0, 1.22, -0.78, '#4af');
          break;
        case 'hoop':
          B(0.1, 3.2, 0.1, 0, 1.6, -0.4, metal); B(1.8, 1.1, 0.06, 0, 3.4, 0, '#ffffff'); B(0.6, 0.45, 0.07, 0, 3.25, 0.01, '#e33b3b');
          { const [wx, wz] = P(0, 0.35); g.add(new THREE.TorusGeometry(0.23, 0.02, 6, 16), '#ff6a1a', wx, 3.05, wz, 1, 1, 1, Math.PI / 2); g.cyl(0.22, 0.35, wx, 2.85, wz, '#f4f4f4', 0, 0, 0, 0.14); }
          break;
        case 'bleachers':
          for (let i = 0; i < 4; i++) B(10, 0.4, 0.8, 0, 0.2 + i * 0.4, -i * 0.8, i % 2 ? '#c8964e' : '#b8864a');
          for (let i = 0; i < 4; i++) B(10, i * 0.4 + 0.2, 0.8, 0, (i * 0.4 + 0.2) / 2, -i * 0.8, '#7a8490');
          break;
        case 'bench':
          B(2.2, 0.08, 0.5, 0, 0.46, 0, wood); B(2.2, 0.4, 0.06, 0, 0.75, -0.24, wood); B(0.08, 0.44, 0.4, -0.95, 0.22, 0, metal); B(0.08, 0.44, 0.4, 0.95, 0.22, 0, metal);
          break;
        case 'cot':
          B(0.95, 0.12, 2.0, 0, 0.5, 0, '#ffffff'); B(0.85, 0.12, 0.4, 0, 0.62, -0.7, '#bfe6ff'); for (const a of [-1, 1]) for (const b of [-1, 1]) B(0.05, 0.45, 0.05, a * 0.42, 0.22, b * 0.9, metal);
          B(0.95, 0.08, 0.9, 0, 0.6, 0.45, '#7fb8e0');
          break;
        case 'sink':
          B(0.7, 0.2, 0.5, 0, 0.85, 0, '#f4f4f4'); C(0.03, 0.75, 0, 0.4, -0.05, '#c0c0c0'); B(0.04, 0.2, 0.04, 0, 1.0, -0.15, '#c0c0c0');
          B(0.7, 0.8, 0.03, 0, 1.6, -0.24, '#cfefff');
          break;
        case 'stall':
          B(0.06, 2.0, 1.6, -0.95, 1.05, 0.6, '#7ab0d0'); B(0.06, 2.0, 1.6, 0.95, 1.05, 0.6, '#7ab0d0'); B(1.3, 1.8, 0.06, -0.1, 1.05, 1.4, '#8ac0e0');
          B(0.45, 0.4, 0.55, 0, 0.2, 0.1, '#f4f4f4'); C(0.2, 0.08, 0, 0.44, 0.2, '#ffffff');
          break;
        case 'fountain':
          B(0.6, 0.25, 0.45, 0, 0.9, 0, '#c0c8d0'); B(0.3, 0.75, 0.25, 0, 0.42, -0.08, '#9aa4b0'); C(0.03, 0.08, 0.1, 1.05, 0.05, '#8a96a4');
          break;
        case 'beanbag': S(0.55, 0, 0.32, 0, p.room === 'secret' ? '#e05a8a' : '#3fae6a', 1.1, 0.6, 1.1); S(0.38, 0, 0.6, -0.25, p.room === 'secret' ? '#e05a8a' : '#3fae6a', 1, 0.8, 0.6); break;
        case 'tv':
          B(1.4, 0.4, 0.5, 0, 0.2, 0, '#5a3a22'); B(1.3, 0.8, 0.12, 0, 0.85, 0, '#1a1a20'); B(1.15, 0.65, 0.02, 0, 0.85, 0.07, '#4ac0ff');
          B(0.3, 0.1, 0.15, 0.3, 0.45, 0.15, '#fff'); B(0.3, 0.1, 0.15, -0.3, 0.45, 0.15, '#2a2a30'); // game controllers
          break;
        case 'sofa':
          B(2.2, 0.45, 0.9, 0, 0.3, 0, '#c84a3a'); B(2.2, 0.6, 0.25, 0, 0.75, -0.35, '#b03a2a'); B(0.25, 0.4, 0.9, -1.05, 0.6, 0, '#b03a2a'); B(0.25, 0.4, 0.9, 1.05, 0.6, 0, '#b03a2a');
          S(0.2, -0.6, 0.65, -0.1, '#ffd23f', 1, 1, 0.5);
          break;
        case 'plant': C(0.25, 0.45, 0, 0.22, 0, '#c86a3a', 0.2); for (let i = 0; i < 6; i++) S(0.22, Math.sin(i) * 0.2, 0.65 + (i % 3) * 0.2, Math.cos(i) * 0.2, i % 2 ? '#3fae6a' : '#2f8a4c'); break;
        case 'trophy':
          B(1.6, 2.0, 0.5, 0, 1.0, 0, '#8a5a2a'); B(1.45, 1.6, 0.04, 0, 1.15, 0.24, '#cfefff');
          for (let i = 0; i < 3; i++) { C(0.08, 0.25, -0.45 + i * 0.45, 0.95, 0, '#ffd23f', 0.04); S(0.13, -0.45 + i * 0.45, 1.15, 0, '#ffd23f', 1, 0.9, 1); C(0.12, 0.05, -0.45 + i * 0.45, 0.8, 0, '#5a3a22'); }
          for (let i = 0; i < 2; i++) S(0.16, -0.25 + i * 0.5, 1.65, 0, i ? '#c0c0c0' : '#c87a3a', 1, 0.4, 1);
          break;
        case 'stage':
          B(28, 0.9, 6, 0, 0.45, 0, '#6a3a2a'); B(28, 0.06, 6, 0, 0.92, 0, '#8a5a3a');
          for (const sd of [-1, 1]) for (let i = 0; i < 5; i++) B(0.5, 3.6, 0.3, sd * (12 + i * 0.4), 2.7, -2.6 + i * 0.05, i % 2 ? '#b02a3a' : '#c83a4a');
          B(26, 0.7, 0.3, 0, 4.2, -2.6, '#c83a4a'); C(0.05, 1.0, 0, 1.4, 1, '#2a2a30'); S(0.09, 0, 1.95, 1, '#555'); // a microphone
          break;
        case 'seats': {
          const w = p.w ?? 18;
          for (let i = 0; i < Math.floor(w / 0.9); i++) { const lx = -w / 2 + 0.45 + i * 0.9; B(0.7, 0.1, 0.6, lx, 0.45, 0, '#b02a3a'); B(0.7, 0.7, 0.1, lx, 0.8, 0.3, '#c83a4a'); }
          break;
        }
        case 'piano':
          B(1.8, 0.8, 0.7, 0, 0.75, 0, '#1a1a20'); B(1.8, 1.0, 0.25, 0, 1.4, -0.25, '#1a1a20'); B(1.6, 0.05, 0.25, 0, 1.17, 0.25, '#f8f8f8');
          for (let i = 0; i < 10; i++) B(0.06, 0.04, 0.14, -0.7 + i * 0.16, 1.21, 0.2, '#111');
          B(0.9, 0.08, 0.4, 0, 0.5, 0.8, '#1a1a20');
          break;
        case 'easel':
          B(0.05, 1.7, 0.05, -0.3, 0.85, 0.1, wood, -0.12); B(0.05, 1.7, 0.05, 0.3, 0.85, 0.1, wood, -0.12); B(0.05, 1.6, 0.05, 0, 0.8, -0.3, wood, 0.25);
          B(0.9, 0.7, 0.04, 0, 1.3, 0.16, '#ffffff', -0.12);
          S(0.12, -0.15, 1.4, 0.2, '#e33b3b', 1, 1, 0.2); S(0.1, 0.15, 1.2, 0.2, '#2f7df6', 1, 1, 0.2); S(0.08, 0.05, 1.5, 0.2, '#ffd23f', 1, 1, 0.2);
          break;
        case 'labtable':
          B(3.6, 0.1, 1.2, 0, 0.92, 0, '#1a1a20'); B(3.4, 0.88, 1.0, 0, 0.44, 0, '#e8e2d4');
          for (let i = 0; i < 4; i++) { C(0.08, 0.25, -1.2 + i * 0.8, 1.1, 0, ['#4af0a0', '#ff6ad0', '#6ab0ff', '#ffd23f'][i], 0.1); }
          S(0.12, 1.4, 1.1, 0.3, '#3fae6a');
          break;
        case 'poster': {
          const [wx, wz] = P(0, 0.01);
          const cols: Record<string, [string, string]> = { 'READ!': ['#ffd23f', '#c83a3a'], 'RULES': ['#ffffff', '#2a3a6a'], 'BE KIND': ['#ff8fb3', '#ffffff'], 'FIELD DAY!': ['#3fae6a', '#ffffff'], 'NO RUNNING': ['#e33b3b', '#ffffff'], 'EAT!': ['#ff8a3a', '#ffffff'], 'THINK!': ['#555', '#ffd23f'] };
          const [bg, fg] = cols[p.data ?? ''] ?? ['#3f7fd6', '#ffffff'];
          tex(textTex(p.data ?? '', bg, fg, 200, 260, 44), 1.1, 1.4, wx, 2.0, wz, rot);
          break;
        }
        case 'clock': {
          const [wx, wz] = P(0, 0.02);
          const m = tex(this.clockTex, 0.8, 0.8, wx, 3.4, wz, rot);
          (m.material as THREE.MeshBasicMaterial).transparent = true;
          break;
        }
        case 'coffee': B(0.5, 0.7, 0.5, 0, 1.25, 0, '#2a2a30'); B(0.8, 0.9, 0.6, 0, 0.45, 0, '#8a5a2a'); C(0.06, 0.12, 0.1, 1.0, 0.18, '#fff'); break;
        case 'fridge': B(0.9, 1.9, 0.8, 0, 0.95, 0, p.room === 'secret' ? '#6ac0ff' : '#f4f4f4'); B(0.04, 0.5, 0.04, 0.35, 1.3, 0.42, '#888'); B(0.88, 0.02, 0.02, 0, 1.2, 0.41, '#ccc'); break;
        case 'rug': { const [wx, wz] = P(0, 0); const m = tex(floorTex('rug'), p.room === 'secret' ? 4 : 5, p.room === 'secret' ? 4 : 3, wx, 0.012, wz, 0, false); m.rotation.x = -Math.PI / 2; break; }
        case 'lamp': C(0.2, 0.06, 0, 0.03, 0, '#3a3a44'); C(0.025, 1.6, 0, 0.83, 0, '#3a3a44'); C(0.18, 0.35, 0, 1.75, 0, '#fff4c0', 0.28); break;
        case 'globe': C(0.12, 0.05, 0, 0.82, 0, dark); C(0.02, 0.2, 0, 0.92, 0, '#c0a040'); S(0.2, 0, 1.15, 0, '#3f7fd6'); S(0.1, 0.08, 1.2, 0.1, '#3fae6a', 1, 1, 0.6); S(0.08, -0.1, 1.08, 0.08, '#3fae6a', 1, 1, 0.6); break;
        case 'crack': { const [wx, wz] = P(0, 0.0); tex(crackTex(), 1.6, 2.4, wx, 1.3, wz, rot); break; }
        case 'ballrack': B(1.6, 0.8, 0.5, 0, 0.4, 0, metal); for (let i = 0; i < 6; i++) S(0.2, -0.6 + (i % 3) * 0.6, 0.95 + Math.floor(i / 3) * 0.35, 0, i % 2 ? '#e33b3b' : '#ff6a3a'); break;
      }
    }
    // a door leaf standing open at every door, and a frame over it
    for (const i of s.doors) {
      const x = i % W, y = (i / W) | 0;
      const ns = s.isWall(x, y - 1) && s.isWall(x, y + 1); // a door in a north-south wall? (walls above and below)
      const horiz = !ns; // the doorway runs north-south
      const cx = tileX(x), cz = tileX(y);
      if (horiz) { g.box(2, WALL_H - 3.1, 2, cx, (WALL_H + 3.1) / 2, cz, '#d8ccb0'); g.box(0.08, 3.0, 0.9, cx - 0.92, 1.5, cz - 0.4, '#a0683a', 0, 0, 0); g.box(0.1, 0.1, 0.1, cx - 0.86, 1.4, cz - 0.1, '#ffd23f'); }
      else { g.box(2, WALL_H - 3.1, 2, cx, (WALL_H + 3.1) / 2, cz, '#d8ccb0'); g.box(0.9, 3.0, 0.08, cx - 0.4, 1.5, cz - 0.92, '#a0683a'); g.box(0.1, 0.1, 0.1, cx - 0.1, 1.4, cz - 0.86, '#ffd23f'); }
    }
    // ceiling lights glow strips in halls
    this.propGroup.add(g.mesh(OUTLINE_PROP));
    this.scene.add(this.propGroup);
  }

  /** Walls as panels facing into each room (each room gets its own colors), with a darker lower half and a baseboard. */
  buildWalls() {
    for (const w of this.walls) this.scene.remove(w);
    this.walls = [];
    const s = this.game.school;
    const faces: { x: number; z: number; rot: number; color: string }[] = [];
    const caps: { x: number; z: number }[] = [];
    const wallColor = (tx: number, ty: number) => {
      const id = s.roomAt[ty * W + tx];
      if (id === 'secret') return SECRET.wall;
      return ROOMS.find((r) => r.id === id)?.wall ?? '#f0e3c4';
    };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!s.isWall(x, y)) continue;
      let any = false;
      for (const [dx, dy, rot] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]] as const) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || s.isWall(nx, ny)) continue;
        any = true;
        faces.push({ x: tileX(x) + dx * TILE / 2, z: tileX(y) + dy * TILE / 2, rot, color: wallColor(nx, ny) });
      }
      if (any) caps.push({ x: tileX(x), z: tileX(y) });
    }
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number, shade: number) => {
      const im = new THREE.InstancedMesh(geo, mat, faces.length);
      faces.forEach((f, i) => {
        _e.set(0, f.rot, 0); _q.setFromEuler(_e); _p.set(f.x, y, f.z); _s.set(1, 1, 1);
        im.setMatrixAt(i, _m.compose(_p, _q, _s));
        im.setColorAt(i, new THREE.Color(f.color).multiplyScalar(shade));
      });
      im.instanceMatrix.needsUpdate = true;
      this.scene.add(im); this.walls.push(im);
    };
    const wallMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    mk(new THREE.PlaneGeometry(TILE, WALL_H - 1.2), wallMat, 1.2 + (WALL_H - 1.2) / 2, 1);
    mk(new THREE.PlaneGeometry(TILE, 1.2), wallMat, 0.6, 0.78);
    mk(new THREE.PlaneGeometry(TILE, 0.14).translate(0, 0, 0.02), wallMat, 1.22, 0.55);
    mk(new THREE.PlaneGeometry(TILE, 0.16).translate(0, 0, 0.02), new THREE.MeshLambertMaterial({ color: '#ffffff' }), 0.08, 0.35);
    const cap = new THREE.InstancedMesh(new THREE.PlaneGeometry(TILE, TILE).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#4a3a3a' }), caps.length);
    caps.forEach((c, i) => { _p.set(c.x, WALL_H + 0.01, c.z); _q.identity(); _s.set(1, 1, 1); cap.setMatrixAt(i, _m.compose(_p, _q, _s)); });
    this.scene.add(cap); this.walls.push(cap);
    if (s.dug && !this.secretFloor) {
      const w = (SECRET.x1 - SECRET.x0 + 1) * TILE, d = (SECRET.y1 - SECRET.y0 + 1) * TILE;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#8a6a4a' }));
      m.position.set(SECRET.x0 * TILE + w / 2, 0.001, SECRET.y0 * TILE + d / 2);
      this.scene.add(m);
      this.secretFloor = m;
      const df = new THREE.Mesh(new THREE.PlaneGeometry(TILE, TILE).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#6a5a4a' }));
      df.position.set(tileX(CRACK.x), 0.002, tileX(CRACK.y)); this.scene.add(df);
      this.buildProps();
    }
  }
  private secretFloor: THREE.Mesh | null = null;

  // ---------- people ----------
  private rigKey(p: Pick<Person, 'kind'>) {
    const g = this.game;
    return `${g.grade >= 13 ? stageOf(g.grade) : stageOf(g.grade)}|${g.scale.toFixed(2)}|${g.grade >= 19 ? 1 : 0}${g.grade >= 21 ? 1 : 0}|${p.kind}`;
  }
  private rigFor(p: Pick<Person, 'id' | 'kind' | 'look' | 'g'>): Rig {
    const g = this.game;
    let r = this.rigs.get(p.id);
    const key = this.rigKey(p);
    if (r && r.key === key) return r;
    if (r) this.scene.remove(r.root);
    const kid = p.kind === 'student' || p.kind === 'bully';
    const age = g.grade >= 21 ? 1 : g.grade >= 19 ? 0.5 : 0;
    r = buildRig({
      look: p.look, kind: p.kind, stage: stageOf(g.grade), dirt: 0, g: p.g, id: p.id,
      scale: p.kind === 'zombie' ? 0.95 : kid ? g.scale * (p.kind === 'bully' ? 1.08 : 1) : 1, age: kid ? age : 0,
    });
    r.key = key;
    this.scene.add(r.root);
    this.rigs.set(p.id, r);
    return r;
  }
  private myRig(): Rig {
    const g = this.game;
    const dirt = Math.round((1 - g.clean) * 10) / 10;
    const age = g.grade >= 21 ? 1 : g.grade >= 19 ? 0.5 : 0;
    const key = `${stageOf(g.grade)}|${g.scale.toFixed(2)}|${dirt}|${age}|${g.mode}`;
    if (this.me && this.meKey === key) return this.me;
    if (this.me) this.scene.remove(this.me.root);
    const look: Look = { skin: g.skins[g.skin], hair: g.hairs[g.hair], hairStyle: g.hairStyle, shirt: g.color, pants: '#3a4a7a', shoes: '#c83a3a' };
    this.me = buildRig({ look, kind: 'player', stage: stageOf(g.grade), dirt, scale: g.scale, g: g.gender, bat: g.mode === 'apocalypse', age });
    this.meKey = key;
    this.scene.add(this.me.root);
    // first-person hands (and the bat)
    this.fpHands.clear();
    const hg = new Geo();
    hg.cap(0.06, 0.3, 0.28, -0.3, -0.45, stageOf(g.grade) === 'late' ? '#333' : g.color, -1.2);
    hg.ball(0.07, 0.28, -0.2, -0.62, look.skin);
    if (dirt > 0.3) hg.ball(0.04, 0.3, -0.26, -0.5, '#6b4a2b', 1, 1, 0.5);
    if (g.mode === 'apocalypse') { hg.cyl(0.03, 0.7, 0.3, 0.05, -0.75, '#c8964e', -0.5, 0, 0, 0.06); }
    this.fpHands.add(hg.mesh(null));
    return this.me;
  }
  /** Moves a rig to a person. */
  private pose(r: Rig, o: { x: number; z: number; dir: number; moving: boolean; walk: number; running: boolean; swing: number }, extra: { sit?: boolean; zombie?: boolean; happy?: boolean; hit?: number; y?: number } = {}) {
    r.root.position.set(o.x, extra.y ?? 0, o.z);
    r.root.rotation.y = o.dir;
    const amp = o.moving ? (o.running ? 0.85 : 0.55) : 0;
    const s = Math.sin(o.walk);
    if (extra.sit) {
      r.legL.rotation.x = r.legR.rotation.x = -1.45;
      r.body.position.y = 0.46 - r.hip;
      r.armL.rotation.x = r.armR.rotation.x = -0.5;
    } else {
      r.body.position.y = o.moving ? Math.abs(Math.cos(o.walk)) * 0.05 : 0;
      r.legL.rotation.x = s * amp; r.legR.rotation.x = -s * amp;
      r.armL.rotation.x = -s * amp * 0.9; r.armR.rotation.x = s * amp * 0.9;
    }
    if (extra.zombie) { r.armL.rotation.x = -1.45 + Math.sin(o.walk * 0.7) * 0.15; r.armR.rotation.x = -1.45 - Math.sin(o.walk * 0.7) * 0.15; r.head.rotation.z = Math.sin(o.walk * 0.4) * 0.2; }
    if (o.swing > 0) { const t = o.swing / 0.4; r.armR.rotation.x = -2.4 * Math.sin(t * Math.PI); r.armR.rotation.z = -0.4 * t; } else r.armR.rotation.z = 0;
    if (r.bat && o.swing <= 0) r.armR.rotation.x = Math.min(r.armR.rotation.x, -0.3);
    r.smile.visible = extra.happy !== false; r.frown.visible = extra.happy === false;
    const hit = extra.hit ?? 0;
    r.body.scale.set(1 + hit * 0.4, 1 - hit * 0.3, 1 + hit * 0.4);
  }

  // ---------- each frame ----------
  render(dt: number) {
    const g = this.game;
    const seen = new Set<string>();
    for (const p of [...g.people, ...g.zombies]) {
      const r = this.rigFor(p);
      seen.add(p.id);
      const sit = p.state === 'seated' && !p.moving && (p.seat ? Math.hypot(p.seat.x - p.x, p.seat.z - p.z) < 0.3 : false) && g.school.roomOf(p.x, p.z) !== 'gym' && g.school.roomOf(p.x, p.z) !== 'cafeteria';
      const lunchSit = p.state === 'seated' && g.school.roomOf(p.x, p.z) === 'cafeteria';
      const happy = p.kind === 'zombie' ? true : p.kind === 'student' || p.kind === 'bully' ? p.friend > -20 : true;
      this.pose(r, p, { sit: sit || lunchSit, zombie: p.kind === 'zombie', happy, hit: p.hit > 0 ? p.hit : 0, y: floorY(p.x, p.z) });
      r.root.visible = true;
    }
    for (const f of this.classmates) {
      const v = f.view, c = f.char, id = `friend${f.id}`;
      if (v.hid) continue;
      const style = { none: 0, short: 0, spiky: 1, wavy: 2, curly: 2, afro: 2, ponytail: 3, long: 5 }[c.hair] ?? 0;
      const r = this.rigFor({ id, kind: 'student', g: v.g, look: { skin: c.skin, hair: c.hairColor, hairStyle: style, shirt: c.shirtColor, pants: c.pantsColor, shoes: c.shoes, glasses: c.glasses !== 'none' } });
      seen.add(id);
      this.pose(r, { x: v.x, z: v.z, dir: Math.atan2(v.dx, v.dz), moving: v.mov, walk: v.walk, running: v.run, swing: 0 }, { sit: v.sit, y: floorY(v.x, v.z) });
      r.root.visible = true;
    }
    for (const [id, r] of this.rigs) if (!seen.has(id)) { this.scene.remove(r.root); this.rigs.delete(id); }
    // you
    const me = this.myRig();
    const m = g.me;
    const sitting = !!m.sitting;
    this.pose(me, m, { sit: sitting && m.sitting!.kind !== 'cot', happy: m.mood >= 40, hit: m.hitT > 0 ? m.hitT * 0.6 : 0, y: floorY(m.x, m.z) });
    if (sitting && m.sitting!.kind === 'cot') { me.root.rotation.x = 0; me.body.rotation.x = -Math.PI / 2; me.body.position.y = 0.2; me.body.position.z = -0.3; }
    else { me.body.rotation.x = 0; me.body.position.z = 0; }
    if (g.inClass && g.inClass !== 'pe' && !m.moving) this.pose(me, m, { sit: true, happy: m.mood >= 40 });
    const fp = this.view === 1 && !this.shot;
    me.root.visible = !fp && m.hiding < 0;
    this.fpHands.visible = fp && m.hiding < 0;
    if (fp) {
      const t = m.swing > 0 ? Math.sin((m.swing / 0.4) * Math.PI) : 0;
      this.fpHands.position.set(-t * 0.2, Math.sin(m.walk) * (m.moving ? 0.02 : 0) - t * 0.1, 0);
      this.fpHands.rotation.set(t * 1.0, t * 0.6, 0);
    }
    // the teacher's sight cone
    const se = g.search;
    if (se) {
      const t = g.person(se.who)!;
      this.cone.visible = true;
      // the sight cone stops at walls, like the teacher's eyes
      const pos = this.cone.geometry.getAttribute('position') as THREE.BufferAttribute;
      pos.setXYZ(0, t.x, 0.05, t.z);
      for (let i = 0; i < CONE_RAYS; i++) {
        const a = t.dir - 0.62 + (1.24 * i) / (CONE_RAYS - 1);
        const sx = Math.sin(a), sz = Math.cos(a);
        let d = 0.3;
        while (d < 13 && !g.school.isWall(toTile(t.x + sx * d), toTile(t.z + sz * d))) d += 0.25;
        pos.setXYZ(i + 1, t.x + sx * d, 0.05, t.z + sz * d);
      }
      pos.needsUpdate = true;
      this.cone.geometry.computeBoundingSphere();
      (this.cone.material as THREE.MeshBasicMaterial).color.set(se.chasing ? '#ff4a3a' : '#ffe14a');
    } else this.cone.visible = false;
    // dodgeballs
    while (this.balls.length < g.balls.length) {
      const b = new Geo(); b.ball(0.2, 0, 0, 0, '#e33b3b'); b.add(new THREE.TorusGeometry(0.2, 0.015, 6, 20), '#ffd23f', 0, 0, 0, 1, 1, 1, Math.PI / 2);
      const grp = b.mesh() as THREE.Group;
      this.scene.add(grp); this.balls.push(grp as unknown as THREE.Mesh);
    }
    this.balls.forEach((b, i) => { const d = g.balls[i]; b.visible = !!d; if (d) { b.position.set(d.x, d.y, d.z); b.rotation.x += dt * (Math.hypot(d.vx, d.vz) * 2); } });
    // field day
    const fd = g.sub === 'race' || g.isFieldDayTime() || g.day === 2;
    this.bunting.visible = fd;
    this.finish.visible = g.sub === 'race';
    if (g.sub === 'race') this.finish.position.set(g.raceStart + g.raceLen, 0.02, tileX(8) + 5.5);
    // effects
    this.updateFx();
    // the clocks show the game time
    const mins = Math.floor(g.minutes);
    if (mins !== this.clockMin) { this.clockMin = mins; this.drawClock(mins); }
    this.placeCamera(dt);
    this.r.render(this.scene, this.cam);
  }

  private fxTex = new Map<string, THREE.Texture>();
  private updateFx() {
    const g = this.game;
    const E: Record<string, string> = { poof: '💚', hit: '💥', heart: '💗', dust: '💨', star: '⭐' };
    while (this.fxSprites.length < g.fx.length) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
      this.scene.add(sp); this.fxSprites.push(sp);
    }
    this.fxSprites.forEach((sp, i) => {
      const f = g.fx[i];
      sp.visible = !!f;
      if (!f) return;
      let t = this.fxTex.get(f.kind);
      if (!t) { t = canvasTex(96, 96, (c) => { c.font = '72px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(E[f.kind], 48, 52); }); this.fxTex.set(f.kind, t); }
      const mat = sp.material as THREE.SpriteMaterial;
      if (mat.map !== t) { mat.map = t; mat.needsUpdate = true; }
      mat.opacity = 1 - f.t;
      sp.position.set(f.x, f.y + f.t * 1.2, f.z);
      sp.scale.setScalar(0.6 + f.t * 0.8);
    });
  }
  private drawClock(mins: number) {
    const c = (this.clockTex.image as HTMLCanvasElement).getContext('2d')!;
    c.clearRect(0, 0, 128, 128);
    c.fillStyle = '#fff'; c.strokeStyle = '#2a2a30'; c.lineWidth = 8; c.beginPath(); c.arc(64, 64, 58, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#2a2a30'; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.fillRect(64 + Math.sin(a) * 46 - 2, 64 - Math.cos(a) * 46 - 2, 4, 4); }
    const h = (mins / 60) % 12, mm = mins % 60;
    const hand = (a: number, len: number, w: number, col: string) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.sin(a) * len, 64 - Math.cos(a) * len); c.stroke(); };
    hand((h / 12) * Math.PI * 2, 28, 7, '#2a2a30');
    hand((mm / 60) * Math.PI * 2, 42, 4, '#2a2a30');
    c.fillStyle = '#e33'; c.beginPath(); c.arc(64, 64, 5, 0, 7); c.fill();
    this.clockTex.needsUpdate = true;
  }

  private camPos = new THREE.Vector3();
  private camInit = false;
  private placeCamera(dt: number) {
    const g = this.game, m = g.me;
    const cam = this.cam;
    if (this.shot) {
      cam.position.copy(this.shot.pos);
      cam.lookAt(this.shot.look);
      this.camInit = false;
      return;
    }
    const eye = (1.55 * g.scale + (1 - g.scale) * 0.35) * 1;
    if (m.hiding >= 0) {
      const l = g.school.lockers[m.hiding];
      cam.position.set(l.x + Math.sin(l.rot) * 0.18, 1.5, l.z + Math.cos(l.rot) * 0.18);
      cam.rotation.set(0, 0, 0); cam.rotation.order = 'YXZ'; cam.rotation.y = l.rot + Math.PI; cam.rotation.x = -0.05;
      // the camera faces out of the locker: rot is the way the locker faces; three's camera looks down -z
      cam.rotation.y = l.rot + Math.PI;
      return;
    }
    cam.rotation.order = 'YXZ';
    if (this.view === 1) {
      cam.position.set(m.x, eye + (m.moving ? Math.abs(Math.sin(m.walk)) * 0.04 : 0) - (m.sitting ? 0.4 : 0), m.z);
      cam.rotation.set(-this.camPitch * 0.9, this.camYaw + Math.PI, 0);
      this.camInit = false;
      return;
    }
    // third person: behind and above, pulled in when a wall is in the way
    const dist = 3.2 + g.scale * 1.6;
    const tx = m.x, ty = eye * 0.85 + 0.3, tz = m.z;
    const pitch = Math.max(-0.2, Math.min(1.1, this.camPitch));
    const dx = -Math.sin(this.camYaw) * Math.cos(pitch), dz = -Math.cos(this.camYaw) * Math.cos(pitch), dy = Math.sin(pitch);
    let d = dist;
    // stay out of walls and the lockers in front of them
    const M = 0.8;
    for (let k = 0.1; k <= dist; k += 0.1) {
      const px = tx + dx * k, pz = tz + dz * k;
      if (g.school.isWall(toTile(px + M * Math.sign(dx)), toTile(pz)) || g.school.isWall(toTile(px), toTile(pz + M * Math.sign(dz)))) { d = Math.max(0.05, k - 0.1); break; }
    }
    // squeezed against a wall: look down from higher up instead
    const lift = d < 1.6 ? (1.6 - d) * 1.1 : 0;
    const want = new THREE.Vector3(tx + dx * d, Math.min(WALL_H - 0.3, ty + dy * d + lift), tz + dz * d);
    if (!this.camInit) { this.camPos.copy(want); this.camInit = true; }
    else this.camPos.lerp(want, Math.min(1, dt * 12));
    cam.position.copy(this.camPos);
    cam.lookAt(tx, ty, tz);
  }

  /** Screen position of a point, or null when behind the camera. */
  project(x: number, y: number, z: number, w: number, h: number): { x: number; y: number } | null {
    const v = new THREE.Vector3(x, y, z).project(this.cam);
    if (v.z > 1) return null;
    return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h };
  }
  /** Head height of a person, for speech bubbles. */
  headY(p: Pick<Person, 'kind'>) {
    const g = this.game;
    const kid = p.kind === 'student' || p.kind === 'bully';
    return (kid ? g.scale : 1) * 1.85;
  }

  dispose() {
    this.r.dispose();
    this.r.domElement.remove();
  }
}

export type { Prop };
