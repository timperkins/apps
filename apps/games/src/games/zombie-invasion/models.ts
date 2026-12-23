// Zombie Invasion's 3D models: people built from My Character as chunky toy blocks (the same person characterSvg
// draws, used by many 3D games), the zombies, weapons, turrets, barricades, bombs and the map. All built in code.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Character } from '../../hub/character';
import { DOWN_RAMP, FLOOR_Y, GATE_LEN, GATES, GROUND_Y, HALF, HIGH, PIT, UP_RAMP } from './map';

// ---------- textures (made once, shared) ----------

function noiseCanvas(size: number, base: string, spots: [string, number, number, number][], grain = 26) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d')!;
  c.fillStyle = base;
  c.fillRect(0, 0, size, size);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [color, n, r0, r1] of spots) {
    c.fillStyle = color;
    for (let i = 0; i < n; i++) {
      c.globalAlpha = 0.08 + rnd() * 0.25;
      c.beginPath();
      c.ellipse(rnd() * size, rnd() * size, r0 + rnd() * (r1 - r0), r0 + rnd() * (r1 - r0), rnd() * 3, 0, 7);
      c.fill();
    }
  }
  c.globalAlpha = 1;
  const img = c.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const g = (rnd() - 0.5) * grain;
    img.data[i] += g; img.data[i + 1] += g; img.data[i + 2] += g;
  }
  c.putImageData(img, 0, 0);
  return cv;
}

const texCache = new Map<string, THREE.Texture>();
function tex(key: string, make: () => HTMLCanvasElement, repeat = 1) {
  let t = texCache.get(key);
  if (!t) {
    t = new THREE.CanvasTexture(make());
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    texCache.set(key, t);
  }
  if (repeat !== 1) { const r = t.clone(); r.repeat.set(repeat, repeat); r.needsUpdate = true; return r; }
  return t;
}

const concreteTex = (rep: number) => tex('concrete', () => {
  const cv = noiseCanvas(512, '#8b8d8f', [['#5d6064', 90, 4, 40], ['#a7a39a', 60, 6, 30], ['#3f3a33', 25, 2, 12]], 30);
  const c = cv.getContext('2d')!;
  // slab joints and cracks
  c.strokeStyle = 'rgba(40,40,40,.55)'; c.lineWidth = 3;
  for (let i = 0; i <= 512; i += 128) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 512); c.moveTo(0, i); c.lineTo(512, i); c.stroke(); }
  c.lineWidth = 1.2; c.strokeStyle = 'rgba(30,30,30,.5)';
  for (let k = 0; k < 14; k++) {
    let x = Math.random() * 512, y = Math.random() * 512;
    c.beginPath(); c.moveTo(x, y);
    for (let s = 0; s < 8; s++) { x += (Math.random() - 0.5) * 40; y += (Math.random() - 0.5) * 40; c.lineTo(x, y); }
    c.stroke();
  }
  return cv;
}, rep);

const dirtTex = (rep: number) => tex('dirt', () => noiseCanvas(512, '#3d3427', [['#2a241b', 120, 4, 30], ['#5a4b36', 80, 3, 20], ['#364a26', 50, 3, 16]], 40), rep);

const zombieSkinTex = () => tex('zskin', () => {
  const cv = noiseCanvas(256, '#8a9a76', [['#5f6e4f', 50, 3, 18], ['#56604a', 22, 2, 9], ['#b2b89a', 25, 2, 10], ['#3e4a35', 20, 1, 5]], 22);
  const c = cv.getContext('2d')!;
  c.strokeStyle = 'rgba(50,60,40,.35)'; c.lineWidth = 1;
  for (let k = 0; k < 18; k++) { // veins
    let x = Math.random() * 256, y = Math.random() * 256;
    c.beginPath(); c.moveTo(x, y);
    for (let s = 0; s < 6; s++) { x += (Math.random() - 0.5) * 22; y += Math.random() * 14; c.lineTo(x, y); }
    c.stroke();
  }
  return cv;
});

const ragTex = (color: string) => tex('rag' + color, () => noiseCanvas(256, color, [['#2b2219', 45, 3, 22], ['#3a3226', 14, 2, 10], ['#000000', 20, 1, 6]], 34));
const woodTex = () => tex('wood', () => {
  const cv = noiseCanvas(256, '#7a5534', [['#4f3520', 40, 2, 10]], 20);
  const c = cv.getContext('2d')!;
  c.strokeStyle = 'rgba(50,30,15,.45)';
  for (let y = 0; y < 256; y += 6) { c.lineWidth = Math.random() * 2; c.beginPath(); c.moveTo(0, y + Math.random() * 4); c.bezierCurveTo(80, y + 6, 170, y - 6, 256, y + Math.random() * 4); c.stroke(); }
  return cv;
});

// ---------- materials ----------
// Tim: "make the game cartoon w/ details". Everything uses toon shading (3 flat tones) and gets a dark outline
// (OutlineEffect in render.ts); textures keep the details (cracks, wood grain, ragged clothes).

let gradient: THREE.DataTexture | null = null;
function toonGradient() {
  if (!gradient) {
    gradient = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
    gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
    gradient.needsUpdate = true;
  }
  return gradient;
}

/** A toon material. Roughness and metalness are accepted (and ignored) so the models read like before. */
export function toon(p: THREE.MeshStandardMaterialParameters & { metalness?: number; roughness?: number }) {
  const { roughness, metalness, ...rest } = p;
  void roughness;
  const m = new THREE.MeshToonMaterial({ ...(rest as THREE.MeshToonMaterialParameters), gradientMap: toonGradient() });
  if (metalness && metalness > 0.5) m.color.multiplyScalar(1.15); // shiny things a touch brighter
  return m;
}


const matCache = new Map<string, THREE.Material>();
export function mat(color: string | number, rough = 0.8, metal = 0, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  const key = `${color}|${rough}|${metal}|${JSON.stringify(Object.keys(extra))}${extra.emissive ?? ''}`;
  let m = matCache.get(key);
  if (!m || Object.keys(extra).length) {
    m = toon({ color, roughness: rough, metalness: metal, ...extra });
    if (!Object.keys(extra).length) matCache.set(key, m);
  }
  return m;
}

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 6, 12);

// ---------- people and zombies ----------

export type ZombieKind = 'walker' | 'runner' | 'brute';

export interface Rig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  jaw?: THREE.Object3D;
  arm: [THREE.Group, THREE.Group];
  elbow: [THREE.Group, THREE.Group];
  leg: [THREE.Group, THREE.Group];
  knee: [THREE.Group, THREE.Group];
  hand: [THREE.Group, THREE.Group];
  zombie?: ZombieKind;
  phase: number;
}

interface Look {
  skin: THREE.Material;
  shirt: THREE.Material;
  sleeve: THREE.Material; // forearms
  upper: THREE.Material; // upper arms
  thigh: THREE.Material;
  shin: THREE.Material;
  shoe: THREE.Material;
  skirt?: THREE.Material;
  width: number; // shoulders
  belly?: number;
  thick: number; // limbs
  height: number;
}

const blocks = new Map<string, THREE.BufferGeometry>();
/** A block with soft edges. `top` makes its upper end narrower (under 1) or wider. */
export function blockGeo(w: number, h: number, d: number, r = 0.02, top = 1) {
  const key = [w, h, d, r, top].map((v) => v.toFixed(3)).join();
  let g = blocks.get(key);
  if (!g) {
    g = mergeVertices(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1))) as THREE.BufferGeometry;
    if (top !== 1) {
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) { const k = 1 + (top - 1) * (p.getY(i) / h + 0.5); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * (1 + (k - 1) * 0.6)); }
    }
    blocks.set(key, g);
  }
  return g;
}

/** A limb: one block hanging from its joint. r0 and r1 are how thick it is at the joint and at the end. */
function limb(r0: number, r1: number, len: number, m: THREE.Material) {
  const g = new THREE.Group(), w = (r0 + r1) * 1.16;
  g.add(mesh(blockGeo(w, len + r0, w, 0.016, r0 / r1 > 1.15 ? 1.08 : 1), m, 0, -len / 2 + r0 * 0.15, 0));
  return g;
}

function buildBody(look: Look, zombie?: ZombieKind): Rig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(look.height);
  root.add(body);
  const hips = new THREE.Group();
  hips.position.y = 0.95;
  body.add(hips);
  const t = look.thick, w = look.width;
  // legs: thigh 0.075 to 0.058 at the knee, shin 0.058 to 0.042 at the ankle, so every joint is the same size
  const leg: THREE.Group[] = [], knee: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const l = new THREE.Group();
    l.position.set(0.09 * s * w, -0.02, 0);
    l.add(limb(0.075 * t, 0.058 * t, 0.43, look.thigh));
    const k = new THREE.Group();
    k.position.y = -0.43;
    k.add(limb(0.058 * t, 0.042 * t, 0.43, look.shin));
    const foot = mesh(blockGeo(0.145 * t, 0.1, 0.235, 0.025), look.shoe, 0, -0.445, 0.045);
    k.add(foot);
    l.add(k);
    hips.add(l);
    leg.push(l); knee.push(k);
  }
  if (look.skirt) hips.add(mesh(new THREE.CylinderGeometry(0.17 * w, 0.26 * w, 0.4, 20, 1, true), look.skirt, 0, -0.17, 0));
  // torso: shirt from hips to shoulders (shorts/pants cover the lowest part)
  const torso = new THREE.Group();
  hips.add(torso);
  const belly = look.belly ?? 0;
  torso.add(mesh(blockGeo(0.38 * w, 0.56, 0.21 + belly * 2, 0.035, 0.86), look.shirt, 0, 0.32, 0)); // wider toward the belt
  torso.add(mesh(blockGeo(0.375 * w, 0.13, 0.215 + belly * 2, 0.02), look.thigh, 0, 0.0, 0)); // hips and belt
  torso.add(mesh(blockGeo(0.06, 0.05, 0.02, 0.006), mat('#f0c040', 0.3, 0.8), 0, 0.045, 0.112 + belly)); // buckle
  torso.add(mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 12), look.skin, 0, 0.64, 0));
  const head = new THREE.Group();
  head.position.y = 0.635;
  head.scale.setScalar(1.5); // a big toy head
  torso.add(head);
  // arms: upper 0.052 to 0.044 at the elbow, forearm 0.044 to 0.036 at the wrist
  const arm: THREE.Group[] = [], elbow: THREE.Group[] = [], hand: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(0.215 * s * w, 0.5, 0);
    a.add(limb(0.056 * t, 0.044 * t, 0.29, look.upper));
    const e = new THREE.Group();
    e.position.y = -0.29;
    e.add(limb(0.044 * t, 0.036 * t, 0.26, look.sleeve));
    const h = new THREE.Group();
    h.position.y = -0.3;
    const palm = mesh(blockGeo(0.092 * t, 0.1, 0.092 * t, 0.028), look.skin);
    h.add(mesh(blockGeo(0.035, 0.05, 0.035, 0.012), look.skin, -0.05 * s * t, 0.012, 0.035)); // thumb
    palm.name = 'palm';
    h.add(palm);
    e.add(h);
    a.add(e);
    torso.add(a);
    arm.push(a); elbow.push(e); hand.push(h);
  }
  hips.name = 'hips'; torso.name = 'torso'; head.name = 'head';
  ['L', 'R'].forEach((side, i) => { arm[i].name = 'arm' + side; elbow[i].name = 'elbow' + side; hand[i].name = 'hand' + side; leg[i].name = 'leg' + side; knee[i].name = 'knee' + side; });
  root.traverse((o) => { o.castShadow = true; });
  return {
    root, hips, torso, head,
    arm: arm as [THREE.Group, THREE.Group], elbow: elbow as [THREE.Group, THREE.Group],
    leg: leg as [THREE.Group, THREE.Group], knee: knee as [THREE.Group, THREE.Group], hand: hand as [THREE.Group, THREE.Group],
    zombie, phase: Math.random() * 10,
  };
}

/** A wide block head, with big shiny eyes, rosy cheeks and a smile. */
function face(head: THREE.Group, skin: THREE.Material, eye: THREE.Material, dark: THREE.Material, brow: string) {
  head.add(mesh(blockGeo(0.262, 0.236, 0.22, 0.05), skin, 0, 0.122, 0));
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.025, 12, 10).scale(0.85, 1.25, 0.4), dark, 0.055 * s, 0.135, 0.107));
    head.add(mesh(new THREE.SphereGeometry(0.0085, 8, 6), eye, 0.055 * s + 0.008, 0.149, 0.115));
    head.add(mesh(blockGeo(0.05, 0.012, 0.012, 0.005), mat(brow), 0.056 * s, 0.182, 0.108));
    head.add(mesh(new THREE.SphereGeometry(0.02, 10, 8).scale(1, 0.62, 0.2), mat('#f08a86', 0.8), 0.092 * s, 0.092, 0.106));
  }
  // half a circle, flat side up
  head.add(mesh(new THREE.SphereGeometry(0.03, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.95, 0.35), mat('#7a2f35', 0.8), 0, 0.09, 0.106));
}

function hairAndHat(head: THREE.Group, c: Character) {
  const hm = mat(c.hairColor, 0.9);
  const b = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material = hm, r = 0.022, top = 1) => { const o = mesh(blockGeo(w, h, d, r, top), m, x, y, z); head.add(o); return o; };
  const covered = c.hat === 'cap' || c.hat === 'beanie';
  /** Hair on top and down the back; side is how far it comes down by the ears. */
  const cap = (side: number, back = 0.15) => {
    if (!covered) b(0.282, 0.06, 0.245, 0, 0.238, -0.004);
    b(0.276, back, 0.05, 0, 0.25 - back / 2, -0.1);
    for (const s of [-1, 1]) b(0.03, side, 0.15, 0.13 * s, 0.25 - side / 2, -0.035);
  };
  if (c.hair === 'short' || c.hair === 'wavy') { cap(0.1); if (!covered) { b(0.16, 0.045, 0.03, 0.03, 0.222, 0.11); if (c.hair === 'wavy') for (let i = 0; i < 4; i++) b(0.075, 0.05, 0.2, -0.105 + i * 0.07, 0.27 + (i % 2) * 0.014, 0); } }
  if (c.hair === 'spiky') {
    cap(0.08);
    if (!covered) for (let i = 0; i < 9; i++) {
      const x = ((i % 3) - 1) * 0.085, z = (Math.floor(i / 3) - 1) * 0.07;
      const sp = mesh(new THREE.ConeGeometry(0.045, 0.11, 4), hm, x, 0.3, z);
      sp.rotation.set(z * 3, 0.78, -x * 3);
      head.add(sp);
    }
  }
  if (c.hair === 'long') { cap(0.24, 0.36); if (!covered) b(0.2, 0.04, 0.03, 0, 0.226, 0.11); }
  if (c.hair === 'ponytail') { cap(0.09); b(0.07, 0.05, 0.06, 0, 0.19, -0.14); b(0.085, 0.2, 0.075, 0, 0.07, -0.17, hm, 0.03, 1.2).rotation.x = 0.25; }
  if (c.hair === 'afro') { b(0.38, 0.2, 0.32, 0, covered ? 0.15 : 0.27, -0.05, hm, 0.08); for (const s of [-1, 1]) b(0.07, 0.18, 0.2, 0.155 * s, 0.16, -0.05, hm, 0.03); }
  if (c.hair === 'curly') {
    cap(0.12);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; head.add(mesh(new THREE.SphereGeometry(0.048, 10, 8), hm, Math.cos(a) * 0.12, covered ? 0.17 : 0.25, Math.sin(a) * 0.1 - 0.015)); }
    if (!covered) for (const [x, z] of [[-0.05, 0.03], [0.05, 0.03], [0, -0.05]]) head.add(mesh(new THREE.SphereGeometry(0.055, 10, 8), hm, x, 0.275, z));
  }
  const h = mat(c.hatColor, 0.7), y = 0.26;
  if (c.hat === 'cap') { b(0.288, 0.09, 0.25, 0, 0.255, 0, h, 0.035, 0.9); b(0.2, 0.016, 0.12, 0, 0.222, 0.16, h, 0.007); head.add(mesh(new THREE.SphereGeometry(0.015, 8, 6), h, 0, 0.303, 0)); }
  if (c.hat === 'beanie') { b(0.285, 0.11, 0.25, 0, 0.27, 0, h, 0.045, 0.86); b(0.296, 0.045, 0.262, 0, 0.215, 0, mat('#f4f0e6', 0.9), 0.02); head.add(mesh(new THREE.SphereGeometry(0.036, 10, 8), mat('#f4f0e6', 0.9), 0, 0.345, 0)); }
  if (c.hat === 'top') { const k = mat('#1d1b22', 0.6); b(0.37, 0.02, 0.33, 0, y, 0, k, 0.009); b(0.23, 0.22, 0.2, 0, y + 0.115, 0, k, 0.018, 1.06); b(0.238, 0.04, 0.208, 0, y + 0.035, 0, h, 0.01); }
  if (c.hat === 'cowboy') { b(0.46, 0.022, 0.32, 0, y, 0, h, 0.01); b(0.23, 0.13, 0.2, 0, y + 0.07, 0, h, 0.04, 0.88); b(0.236, 0.03, 0.206, 0, y + 0.025, 0, mat('#3a2416', 0.8), 0.008); }
  if (c.hat === 'pirate') { const k = mat('#1d1b22', 0.6); b(0.36, 0.1, 0.05, 0, y + 0.045, 0.1, k, 0.02, 0.6); b(0.36, 0.1, 0.05, 0, y + 0.045, -0.1, k, 0.02, 0.6); b(0.28, 0.06, 0.22, 0, y + 0.02, 0, k); b(0.3, 0.018, 0.056, 0, y + 0.002, 0.1, h, 0.006); head.add(mesh(new THREE.SphereGeometry(0.024, 10, 8).scale(1, 1, 0.5), mat('#f4f0e6'), 0, y + 0.045, 0.125)); }
  if (c.hat === 'crown') {
    const g = mat('#f0c43a', 0.3, 0.9);
    for (const s of [-1, 1]) { b(0.26, 0.05, 0.02, 0, y + 0.02, 0.1 * s, g, 0.007); b(0.02, 0.05, 0.22, 0.12 * s, y + 0.02, 0, g, 0.007); }
    for (const x of [-0.115, 0, 0.115]) for (const z of [-0.1, 0.1]) head.add(mesh(new THREE.ConeGeometry(0.026, 0.07, 4), g, x, y + 0.075, z));
    head.add(mesh(new THREE.OctahedronGeometry(0.018), mat('#e0443c', 0.2, 0.6), 0, y + 0.02, 0.114));
  }
  if (c.hat === 'party') { head.add(mesh(new THREE.ConeGeometry(0.09, 0.22, 16), h, 0, y + 0.11, 0)); head.add(mesh(new THREE.SphereGeometry(0.028, 10, 8), mat('#ffe14d'), 0, y + 0.225, 0)); }
  if (c.glasses === 'round') { const g = mat('#222', 0.2, 0.5); for (const s of [-1, 1]) head.add(mesh(new THREE.TorusGeometry(0.038, 0.006, 6, 18), g, 0.055 * s, 0.135, 0.118)); b(0.035, 0.008, 0.008, 0, 0.14, 0.118, g, 0.003); }
  if (c.glasses === 'sun') { const g = mat('#15151a', 0.2, 0.5); for (const s of [-1, 1]) b(0.098, 0.058, 0.016, 0.056 * s, 0.137, 0.12, g, 0.007); b(0.2, 0.012, 0.014, 0, 0.158, 0.119, g, 0.005); }
  if (c.glasses === 'eyepatch') { const g = mat('#15151a'); b(0.075, 0.07, 0.014, 0.055, 0.135, 0.119, g, 0.006); b(0.268, 0.013, 0.228, 0, 0.17, 0, g, 0.005); }
}

/** A person built from My Character, out of chunky toy blocks. */
export function buildPerson(c: Character): Rig {
  const skin = mat(c.skin, 0.55);
  const shirt = mat(c.shirtColor, 0.85);
  const pants = mat(c.pantsColor, 0.9);
  const longSleeves = c.shirt === 'hoodie' || c.shirt === 'jacket' || c.shirt === 'suit';
  const rig = buildBody({
    skin, shirt,
    upper: c.shirt === 'tank' ? skin : shirt,
    sleeve: longSleeves ? shirt : skin,
    thigh: c.pants === 'skirt' ? skin : pants,
    shin: c.pants === 'shorts' || c.pants === 'skirt' ? skin : pants,
    shoe: mat(c.shoes, 0.6),
    skirt: c.pants === 'skirt' ? pants : undefined,
    width: 1, thick: 1, height: 1,
  });
  face(rig.head, skin, mat('#f4f4f0', 0.3), mat('#2b1d12', 0.3), c.hairColor);
  hairAndHat(rig.head, c);
  if (c.shirt === 'stripes') for (let i = 0; i < 4; i++) rig.torso.add(mesh(blockGeo(0.384 - i * 0.008, 0.032, 0.222 - i * 0.003, 0.01), mat('#ffffff', 0.85), 0, 0.16 + i * 0.105, 0));
  if (c.pants === 'overalls') { rig.torso.add(mesh(blockGeo(0.24, 0.28, 0.02, 0.008), pants, 0, 0.2, 0.108)); for (const s of [-1, 1]) rig.torso.add(mesh(blockGeo(0.045, 0.24, 0.02, 0.006), pants, 0.1 * s, 0.45, 0.1)); }
  if (c.shirt === 'suit') rig.torso.add(mesh(blockGeo(0.13, 0.24, 0.012, 0.005, 1.3), mat('#ffffff'), 0, 0.46, 0.101));
  if (c.shirt === 'suit') rig.torso.add(mesh(new THREE.BoxGeometry(0.02, 0.16, 0.01), mat('#c62828'), 0, 0.42, 0.11));
  if (c.cape !== 'none') {
    const len = c.cape === 'long' ? 1.2 : 0.8;
    const cp = mesh(new THREE.PlaneGeometry(0.42, len, 1, 4).translate(0, -len / 2, 0), mat(c.capeColor, 0.8, 0, { side: THREE.DoubleSide }), 0, 0.55, -0.12);
    cp.rotation.x = 0.12;
    rig.torso.add(cp);
  }
  if (c.necklace === 'gold' || c.necklace === 'pearls' || c.necklace === 'medal') {
    rig.torso.add(mesh(new THREE.TorusGeometry(0.075, 0.008, 6, 20).rotateX(Math.PI / 2 - 0.4), mat(c.necklace === 'pearls' ? '#f4efe4' : '#e0b84a', 0.3, 0.8), 0, 0.53, 0.03));
  }
  return rig;
}

const ZOMBIE_CLOTHES = ['#4b5563', '#5b4636', '#3d4b3a', '#6b5a48', '#2f3b52', '#5a3a3a'];

/** A zombie: gray-green skin, torn clothes, sleepy eyes and arms out in front. */
export function buildZombie(kind: ZombieKind, seed = Math.random()): Rig {
  const skinT = zombieSkinTex();
  const skin = toon({ color: kind === 'runner' ? '#c4ec98' : kind === 'brute' ? '#a8dc86' : '#bff0a0', map: skinT, roughness: 0.7 });
  const cloth = ZOMBIE_CLOTHES[Math.floor(seed * ZOMBIE_CLOTHES.length)];
  const shirt = toon({ color: '#ffffff', map: ragTex(cloth), roughness: 0.95 });
  const pants = toon({ color: '#ffffff', map: ragTex(ZOMBIE_CLOTHES[Math.floor(seed * 37) % ZOMBIE_CLOTHES.length]), roughness: 0.95 });
  const brute = kind === 'brute', runner = kind === 'runner';
  const rig = buildBody({
    skin, shirt: brute ? skin : shirt, upper: brute || seed > 0.5 ? skin : shirt, sleeve: skin, thigh: pants, shin: seed > 0.3 ? pants : skin,
    shoe: mat(seed > 0.6 ? '#2b2420' : '#8a9a76', 0.9), width: brute ? 1.3 : runner ? 0.9 : 1, thick: brute ? 1.3 : runner ? 0.9 : 1, height: brute ? 1.3 : runner ? 0.98 : 1, belly: brute ? 0.05 : 0,
  }, kind);
  const h = rig.head;
  h.add(mesh(blockGeo(0.25, 0.236, 0.205, 0.045), skin, 0, 0.125, 0));
  // friendly-ish cartoon eyes: no glow, no dark sockets, a little sleepy
  const white = mat('#f4f2e4', 0.4), pupil = mat('#2a2a2a', 0.4), lid = mat('#7e9a62', 0.7);
  for (const sd of [-1, 1]) {
    h.add(mesh(new THREE.SphereGeometry(0.024, 12, 10), white, 0.042 * sd, 0.14, 0.092));
    h.add(mesh(new THREE.SphereGeometry(0.011, 8, 6), pupil, 0.042 * sd + (runner ? 0.004 : -0.004) * sd, 0.135, 0.114));
    h.add(mesh(new THREE.SphereGeometry(0.026, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.42), lid, 0.042 * sd, 0.142, 0.09)); // droopy lids
  }
  // open jaw with teeth
  const jaw = new THREE.Group();
  jaw.position.set(0, 0.06, 0.02);
  jaw.add(mesh(blockGeo(0.17, 0.05, 0.13, 0.018), skin, 0, -0.03, 0.03));
  jaw.rotation.x = 0.15;
  jaw.name = 'jaw';
  h.add(jaw);
  h.add(mesh(blockGeo(0.09, 0.028, 0.02, 0.009), mat('#3a2a26'), 0, 0.07, 0.098)); // small open mouth
  // a few hair strands / bald patches
  if (seed > 0.35) for (let i = 0; i < 5; i++) {
    const st = mesh(new THREE.BoxGeometry(0.012, 0.09, 0.012), mat('#2c2620'), (i - 2) * 0.03, 0.24, -0.02 - (i % 2) * 0.03);
    st.rotation.z = (i - 2) * 0.25;
    h.add(st);
  }
  // torn shirt hem: ragged triangles
  if (!brute) for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const r = mesh(new THREE.ConeGeometry(0.035, 0.09 + ((i * 7) % 3) * 0.04, 3).rotateX(Math.PI), shirt, Math.sin(a) * 0.17, 0.02, Math.cos(a) * 0.11);
    rig.torso.add(r);
  }
  rig.jaw = jaw;
  return rig;
}

const BONES = ['hips', 'torso', 'head', 'jaw', 'armL', 'armR', 'elbowL', 'elbowR', 'handL', 'handR', 'legL', 'legR', 'kneeL', 'kneeR'];

/** Merges each joint's pieces into one mesh per material, so a person is ~30 draw calls instead of ~100. */
export function bakeRig(r: Rig): Rig {
  r.root.updateMatrixWorld(true);
  const isBone = (o: THREE.Object3D) => BONES.includes(o.name);
  r.root.traverse((bone) => {
    if (!isBone(bone)) return;
    const inv = bone.matrixWorld.clone().invert();
    const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const drop: THREE.Object3D[] = [];
    const walk = (o: THREE.Object3D) => {
      for (const c of o.children) {
        if (isBone(c)) continue;
        if (c instanceof THREE.Mesh && !(c.material instanceof Array)) {
          const g = (c.geometry as THREE.BufferGeometry).clone().applyMatrix4(inv.clone().multiply(c.matrixWorld));
          if (!g.index) continue;
          const list = byMat.get(c.material) ?? [];
          list.push(g);
          byMat.set(c.material, list);
          drop.push(c);
        } else if (!(c instanceof THREE.Sprite)) walk(c);
      }
    };
    walk(bone);
    for (const o of drop) o.removeFromParent();
    for (const [m, geos] of byMat) {
      const merged = mergeGeometries(geos.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }));
      if (!merged) continue;
      const mm = new THREE.Mesh(merged, m);
      mm.castShadow = true;
      bone.add(mm);
    }
  });
  // drop the groups that are empty now
  const empties: THREE.Object3D[] = [];
  r.root.traverse((o) => { if (o.type === 'Group' && !isBone(o) && o !== r.root && !o.children.length) empties.push(o); });
  for (const o of empties) o.removeFromParent();
  return r;
}

/** How chibify reshapes each joint's pieces: [x, y, z] scale. */
const CHIBI = {
  leg: [1.4, 0.5, 1.4], // short, chunky legs and feet
  hips: [1.3, 0.5, 1.3], // a skirt shortens with the legs; legs sit a bit wider apart
  torso: [1.35, 0.66, 1.6], // a short, round, deep body
  arm: [1.35, 0.62, 1.35], // stubby arms
  head: 1.3, // on top of the big toy head
  palm: 1.35, // round mitten hands
  size: 0.9, // a bit smaller overall
} as const;
/** How far below the hips the feet are, before and after (see buildBody). */
const FEET = 0.94, CHIBI_FEET = 0.02 + 0.92 * CHIBI.leg[1];

/** Scales the pieces fastened to a joint (not the joints below it, which only move to stay attached). */
function squash(bone: THREE.Object3D, [x, y, z]: readonly number[], bones = BONES) {
  for (const c of bone.children) {
    c.position.set(c.position.x * x, c.position.y * y, c.position.z * z);
    if (!bones.includes(c.name)) c.scale.set(c.scale.x * x, c.scale.y * y, c.scale.z * z);
  }
}

/**
 * Makes a person short, even and round, like a little isometric figure: a big head, a round body and short legs and arms.
 * Call it after adding clothes and gear, and before bakeRig. animate() and any hips.position.y pose still work in the same
 * numbers, because the whole body is lowered instead. The person ends up about 1.3 tall instead of 1.9 (times any root scale).
 */
export function chibify(r: Rig): Rig {
  const body = r.hips.parent!;
  if (body.userData.chibi) return r;
  body.userData.chibi = true;
  squash(r.hips, CHIBI.hips);
  squash(r.torso, CHIBI.torso);
  for (const i of [0, 1] as const) {
    squash(r.leg[i], CHIBI.leg);
    squash(r.knee[i], CHIBI.leg);
    squash(r.arm[i], CHIBI.arm);
    squash(r.elbow[i], CHIBI.arm);
    r.hand[i].getObjectByName('palm')?.scale.multiplyScalar(CHIBI.palm);
  }
  r.head.scale.multiplyScalar(CHIBI.head);
  body.scale.multiplyScalar(CHIBI.size);
  body.position.y -= (FEET - CHIBI_FEET) * body.scale.y;
  return r;
}

/** Makes a full-size person stockier, for the games where people keep their real height (their hit boxes don't change). */
export function stout(r: Rig): Rig {
  const body = r.hips.parent!;
  body.scale.x *= 1.22; body.scale.z *= 1.22;
  return r;
}

/** Adds a piece (a cape, shoulder pads) to a person's torso after chibify (or bakeRig) ran, giving it the same short, round shape. */
export function addToTorso(r: Rig, o: THREE.Object3D) {
  if (r.hips.parent?.userData.chibi) {
    const [x, y, z] = CHIBI.torso;
    o.position.set(o.position.x * x, o.position.y * y, o.position.z * z);
    o.scale.set(o.scale.x * x, o.scale.y * y, o.scale.z * z);
  }
  r.torso.add(o);
  return o;
}

/** A chibify'd person's head scale, for code that sets it (big-head modes). */
export const CHIBI_HEAD = 1.5 * CHIBI.head;

/** How tall a chibify'd person is (feet to the top of the head), before any root scale. */
export const CHIBI_HEIGHT = 1.3;

/** A copy of a rig that shares its shapes and materials. */
export function cloneRig(r: Rig): Rig {
  const root = r.root.clone(true);
  const g = (n: string) => root.getObjectByName(n) as THREE.Group;
  return {
    root, hips: g('hips'), torso: g('torso'), head: g('head'), jaw: root.getObjectByName('jaw') ?? undefined,
    arm: [g('armL'), g('armR')], elbow: [g('elbowL'), g('elbowR')], leg: [g('legL'), g('legR')], knee: [g('kneeL'), g('kneeR')], hand: [g('handL'), g('handR')],
    zombie: r.zombie, phase: Math.random() * 10,
  };
}

/** Poses a person or zombie. speed is how fast they move (0 standing), t is the time in seconds. */
export function animate(r: Rig, t: number, speed: number, attack = 0, pose: { aim?: number; swing?: number } = {}) {
  const p = t * (r.zombie === 'runner' ? 9 : r.zombie ? 4.5 : 8) + r.phase;
  const walk = Math.min(1, speed / 3);
  const sw = Math.sin(p) * 0.6 * walk;
  r.leg[0].rotation.x = sw; r.leg[1].rotation.x = -sw;
  r.knee[0].rotation.x = Math.max(0, -Math.cos(p)) * 0.9 * walk + 0.05;
  r.knee[1].rotation.x = Math.max(0, Math.cos(p)) * 0.9 * walk + 0.05;
  r.hips.position.y = 0.93 - Math.abs(Math.cos(p)) * 0.03 * walk;
  if (r.zombie) {
    // shamble: hunched, arms reaching out, head lolling
    const lurch = Math.sin(p * 0.5) * 0.12;
    r.torso.rotation.set(0.3 + (r.zombie === 'runner' ? 0.25 : 0), lurch * 0.5, lurch);
    r.knee[0].rotation.x += 0.25; r.knee[1].rotation.x += 0.25;
    r.leg[0].rotation.x -= 0.15; r.leg[1].rotation.x -= 0.15;
    r.hips.position.y -= 0.04;
    r.head.rotation.set(-0.25 + Math.sin(t * 1.7 + r.phase) * 0.12, Math.sin(t * 0.9 + r.phase) * 0.3, 0.25 * Math.sin(t * 0.6 + r.phase));
    for (const s of [0, 1]) {
      const off = s ? 0.18 : -0.12;
      r.arm[s].rotation.set(-1.35 + Math.sin(p + s * 2) * 0.15 + off - attack * 0.6, 0, (s ? -1 : 1) * 0.12);
      r.elbow[s].rotation.x = -0.25 - attack * 0.4;
    }
    if (r.jaw) r.jaw.rotation.x = 0.1 + Math.abs(Math.sin(t * 2 + r.phase)) * 0.1;
  } else {
    r.torso.rotation.set(0.05 * walk, 0, 0);
    r.head.rotation.set(0, 0, 0);
    r.arm[0].rotation.set(-sw * 0.8, 0, 0.08);
    r.arm[1].rotation.set(sw * 0.8, 0, -0.08);
    r.elbow[0].rotation.x = r.elbow[1].rotation.x = -0.25;
    if (pose.aim !== undefined) {
      // both hands up on the bow or crossbow, pointing where you aim
      const up = -1.5 - pose.aim;
      r.arm[1].rotation.set(up, 0, 0.1); r.elbow[1].rotation.x = -0.1;
      r.arm[0].rotation.set(up + 0.15, 0, 0.45); r.elbow[0].rotation.x = -0.55;
    } else if (pose.swing !== undefined && pose.swing < 1) {
      // a big swing from up high across the body
      const k = pose.swing;
      const e = k < 0.3 ? k / 0.3 : 1 - (k - 0.3) / 0.7;
      r.arm[1].rotation.set(-0.6 - 1.9 * e, 0.6 * (1 - e), -0.5 * e);
      r.elbow[1].rotation.x = -0.4 - 0.4 * e;
      r.torso.rotation.y = 0.5 * (1 - e) - 0.25;
    } else {
      r.arm[1].rotation.set(-0.35 + sw * 0.3, 0, -0.25); r.elbow[1].rotation.x = -1.3; // weapon up on the shoulder, ready
    }
  }
}

// ---------- weapons ----------

export type WeaponId = 'bat' | 'spikedBat' | 'machete' | 'axe' | 'scythe' | 'crossbow' | 'fastBow' | 'multiBow' | 'repeater' | 'bazooka';

export function buildWeapon(id: WeaponId): THREE.Group {
  const g = new THREE.Group();
  const wood = toon({ map: woodTex(), roughness: 0.7 });
  const steel = mat('#b8bec6', 0.3, 0.9);
  const dark = mat('#2a2d31', 0.5, 0.6);
  if (id === 'bat' || id === 'spikedBat') {
    g.add(mesh(new THREE.CylinderGeometry(0.045, 0.018, 0.85, 14), wood, 0, 0.42, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.15, 10), mat('#202020'), 0, 0.04, 0));
    if (id === 'spikedBat') for (let i = 0; i < 10; i++) {
      const a = i * 2.4, y = 0.55 + (i % 5) * 0.06;
      const n = mesh(new THREE.ConeGeometry(0.008, 0.06, 6), steel, Math.cos(a) * 0.05, y, Math.sin(a) * 0.05);
      n.rotation.set(Math.sin(a) * 1.57, 0, -Math.cos(a) * 1.57);
      g.add(n);
    }
  }
  if (id === 'machete') {
    g.add(mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.16, 10), mat('#1d1d1d'), 0, 0.06, 0));
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.55, 0.006).translate(0.01, 0.42, 0), steel));
  }
  if (id === 'axe') {
    g.add(mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.85, 10), wood, 0, 0.42, 0));
    const head = new THREE.Shape();
    head.moveTo(0, -0.06); head.lineTo(0.2, -0.13); head.quadraticCurveTo(0.26, 0, 0.2, 0.13); head.lineTo(0, 0.06); head.lineTo(-0.08, 0.04); head.lineTo(-0.08, -0.04);
    g.add(mesh(new THREE.ExtrudeGeometry(head, { depth: 0.02, bevelEnabled: false }).translate(0, 0, -0.01), steel, 0.02, 0.76, 0));
  }
  if (id === 'scythe') {
    // the Death Scythe: long black handle, dark glowing blade
    g.add(mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.6, 10), mat('#1a1418', 0.5), 0, 0.75, 0));
    const blade = new THREE.Shape();
    blade.moveTo(0, 0); blade.quadraticCurveTo(0.45, 0.2, 0.75, -0.18); blade.quadraticCurveTo(0.42, 0.06, 0, -0.08);
    g.add(mesh(new THREE.ExtrudeGeometry(blade, { depth: 0.012, bevelEnabled: false }).translate(0, 0, -0.006), toon({ color: '#30243a', metalness: 0.8, roughness: 0.25, emissive: '#7a2cff', emissiveIntensity: 0.5 }), 0.02, 1.5, 0));
    g.add(mesh(new THREE.SphereGeometry(0.04, 12, 10), toon({ color: '#b080ff', emissive: '#8a40ff', emissiveIntensity: 2 }), 0, 1.53, 0));
  }
  if (id === 'crossbow' || id === 'repeater') {
    g.add(mesh(new THREE.BoxGeometry(0.05, 0.06, 0.6), wood, 0, 0, 0.1));
    g.add(mesh(new THREE.BoxGeometry(0.035, 0.1, 0.12), wood, 0, -0.07, -0.08));
    const limbs = mesh(new THREE.TorusGeometry(0.28, 0.012, 6, 20, Math.PI * 0.75).rotateZ(Math.PI * 0.125).rotateX(Math.PI / 2), dark, 0, 0.02, 0.28);
    g.add(limbs);
    g.add(mesh(new THREE.BoxGeometry(0.52, 0.004, 0.004), mat('#ddd'), 0, 0.02, 0.18));
    g.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.4, 6).rotateX(Math.PI / 2), mat('#6b4a2a'), 0, 0.045, 0.2));
    if (id === 'repeater') g.add(mesh(new THREE.BoxGeometry(0.08, 0.1, 0.25), dark, 0, 0.09, 0.12));
  }
  if (id === 'fastBow' || id === 'multiBow') {
    const bm = id === 'multiBow' ? mat('#2c4a6a', 0.4, 0.5) : mat('#5a3a20', 0.6);
    // a vertical bow facing +z (forward), its string at the hand and arrows along +z
    g.add(mesh(new THREE.TorusGeometry(0.55, 0.016, 6, 28, Math.PI * 0.6).rotateZ(-Math.PI * 0.3).rotateY(-Math.PI / 2), bm, 0, 0, -0.3));
    g.add(mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.9, 4), mat('#ddd'), 0, 0, -0.02));
    for (const dx of id === 'multiBow' ? [-0.05, 0, 0.05] : [0]) g.add(mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.6, 5).rotateX(Math.PI / 2), mat('#6b4a2a'), dx, 0, 0.25));
  }
  if (id === 'bazooka') {
    g.add(mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.1, 18).rotateX(Math.PI / 2), mat('#4a5a32', 0.6, 0.3), 0, 0, 0.15));
    g.add(mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.12, 18).rotateX(Math.PI / 2), dark, 0, 0, 0.72));
    g.add(mesh(new THREE.BoxGeometry(0.04, 0.14, 0.06), dark, 0, -0.1, 0.05));
    g.add(mesh(new THREE.BoxGeometry(0.03, 0.06, 0.12), dark, 0.07, 0.07, 0.2));
  }
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

// ---------- things you buy ----------

export function buildTurret(): { g: THREE.Group; head: THREE.Group } {
  const g = new THREE.Group();
  const metal = mat('#5d646c', 0.45, 0.7), dark = mat('#25282c', 0.5, 0.6), olive = mat('#4f5a3a', 0.6, 0.3);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 8), metal, Math.cos(a) * 0.22, 0.35, Math.sin(a) * 0.22);
    leg.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45);
    g.add(leg);
  }
  g.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.25, 12), dark, 0, 0.75, 0));
  const head = new THREE.Group();
  head.position.y = 0.95;
  head.add(mesh(new THREE.BoxGeometry(0.34, 0.24, 0.42), olive));
  head.add(mesh(new THREE.BoxGeometry(0.36, 0.05, 0.3), dark, 0, 0.14, -0.04));
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.6, 10).rotateX(Math.PI / 2), dark, 0.08 * s, 0.0, 0.48));
    head.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 10).rotateX(Math.PI / 2), metal, 0.08 * s, 0.0, 0.78));
  }
  head.add(mesh(new THREE.BoxGeometry(0.16, 0.18, 0.2), olive, -0.26, -0.03, -0.05)); // ammo box
  head.add(mesh(new THREE.SphereGeometry(0.03, 8, 8), toon({ color: '#ff3020', emissive: '#ff2010', emissiveIntensity: 2 }), 0.1, 0.1, 0.2));
  g.add(head);
  g.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  return { g, head };
}

export function buildBarricade(): THREE.Group {
  const g = new THREE.Group();
  const wood = toon({ map: woodTex(), roughness: 0.8 });
  const metal = mat('#4d5258', 0.5, 0.7);
  const sand = mat('#a3916a', 0.95);
  // sandbags along the bottom
  for (let row = 0; row < 2; row++) for (let i = 0; i < 6 - row; i++) {
    g.add(mesh(new THREE.CapsuleGeometry(0.16, 0.3, 4, 10).rotateZ(Math.PI / 2).scale(1, 0.62, 1), sand, -1.25 + i * 0.5 + row * 0.25, 0.11 + row * 0.19, 0));
  }
  // posts and planks above
  for (const x of [-1.3, 0, 1.3]) g.add(mesh(new THREE.BoxGeometry(0.1, 1.5, 0.1), metal, x, 0.75, -0.12));
  for (let i = 0; i < 4; i++) {
    const p = mesh(new THREE.BoxGeometry(2.9, 0.18, 0.05), wood, 0, 0.6 + i * 0.24, -0.06);
    p.rotation.z = ((i * 13) % 5 - 2) * 0.02;
    g.add(p);
  }
  // barbed wire on top
  g.add(mesh(new THREE.TorusGeometry(0.12, 0.006, 4, 40, Math.PI * 2).scale(12, 1, 1).rotateX(Math.PI / 2), mat('#777', 0.4, 0.8), 0, 1.55, -0.12));
  g.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  return g;
}

export function buildBomb(): { g: THREE.Group; light: THREE.Mesh } {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 20), mat('#8a2a20', 0.55, 0.4), 0, 0.45, 0));
  for (const y of [0.15, 0.75]) g.add(mesh(new THREE.TorusGeometry(0.325, 0.025, 6, 24).rotateX(Math.PI / 2), mat('#2a2a2a', 0.5, 0.7), 0, y, 0));
  g.add(mesh(new THREE.BoxGeometry(0.4, 0.12, 0.01), mat('#f0c43a', 0.6), 0, 0.5, 0.32)); // hazard stripe
  g.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12), mat('#222'), 0, 0.93, 0));
  const light = mesh(new THREE.SphereGeometry(0.045, 10, 8), toon({ color: '#ff2a1a', emissive: '#ff2010', emissiveIntensity: 3 }), 0, 0.99, 0);
  g.add(light);
  g.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  return { g, light };
}

// ---------- labels ----------

export function nameTag(text: string, color = '#ffffff', sub?: string) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = sub ? 160 : 112;
  const c = cv.getContext('2d')!;
  c.font = '600 54px system-ui, sans-serif';
  const w = Math.min(500, c.measureText(text).width + 50);
  c.fillStyle = 'rgba(10,12,16,.62)';
  c.beginPath(); c.roundRect((512 - w) / 2, 14, w, 84, 26); c.fill();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(text, 256, 58);
  if (sub) { c.font = '600 36px system-ui'; c.fillStyle = '#ffd45a'; c.fillText(sub, 256, 130); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  sp.renderOrder = 10;
  sp.scale.set(1.6, (1.6 * cv.height) / 512, 1);
  return sp;
}

export function healthBar(frac: number, color = '#e0443c') {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 16;
  const c = cv.getContext('2d')!;
  c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, 0, 128, 16);
  c.fillStyle = color; c.fillRect(2, 2, 124 * frac, 12);
  const t = new THREE.CanvasTexture(cv);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  sp.renderOrder = 9;
  sp.scale.set(0.8, 0.1, 1);
  return sp;
}

// ---------- the map ----------

function slab(x0: number, x1: number, z0: number, z1: number, top: number, bottom: number, m: THREE.Material) {
  const w = x1 - x0, d = z1 - z0, h = top - bottom;
  const geo = new THREE.BoxGeometry(w, h, d);
  // texture in meters
  const uv = geo.attributes.uv as THREE.BufferAttribute, pos = geo.attributes.position as THREE.BufferAttribute, nor = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const px = pos.getX(i) + x0 + w / 2, py = pos.getY(i), pz = pos.getZ(i) + z0 + d / 2;
    if (Math.abs(nor.getY(i)) > 0.5) uv.setXY(i, px / 8, pz / 8);
    else if (Math.abs(nor.getX(i)) > 0.5) uv.setXY(i, pz / 8, py / 8);
    else uv.setXY(i, px / 8, py / 8);
  }
  return mesh(geo, m, x0 + w / 2, bottom + h / 2, z0 + d / 2);
}

function ramp(x0: number, x1: number, z0: number, z1: number, yLow: number, yHigh: number, dir: 'n' | 's' | 'e' | 'w', m: THREE.Material, base: number) {
  // a wedge: the high end is toward dir... built as a box sheared in y
  const geo = new THREE.BoxGeometry(x1 - x0, 1, z1 - z0, 1, 1, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + cx, z = pos.getZ(i) + cz;
    const tt = dir === 'n' ? (z1 - z) / (z1 - z0) : dir === 's' ? (z - z0) / (z1 - z0) : dir === 'w' ? (x1 - x) / (x1 - x0) : (x - x0) / (x1 - x0);
    const top = yLow + (yHigh - yLow) * tt;
    pos.setY(i, pos.getY(i) > 0 ? top : base);
    pos.setX(i, x); pos.setZ(i, z);
    uv.setXY(i, x / 8 + z / 16, z / 8 + pos.getY(i) / 8);
  }
  geo.computeVertexNormals();
  return mesh(geo, m);
}

function railing(points: [number, number, number][], m: THREE.Material) {
  const g = new THREE.Group();
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay, az] = points[i], [bx, by, bz] = points[i + 1];
    const len = Math.hypot(bx - ax, by - ay, bz - az);
    const n = Math.max(1, Math.round(len / 2));
    for (let k = 0; k <= n; k++) {
      const f = k / n;
      g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.05, 8), m, ax + (bx - ax) * f, ay + (by - ay) * f + 0.52, az + (bz - az) * f));
    }
    const top = mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 8), m, (ax + bx) / 2, (ay + by) / 2 + 1.05, (az + bz) / 2);
    top.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(bx - ax, by - ay, bz - az).normalize());
    g.add(top);
  }
  return g;
}

/** Builds the whole map: platform, the lowered part and ramps, the tall platform, zombie ramps, lamps and scenery. */
export function buildMap(): { g: THREE.Group; lamps: THREE.Vector3[] } {
  const g = new THREE.Group();
  const conc = toon({ map: concreteTex(1), roughness: 0.92, color: '#c8c8c4' });
  const concDark = toon({ map: concreteTex(1), roughness: 0.95, color: '#8a8a86' });
  const dirt = toon({ map: dirtTex(1), roughness: 1 });
  const rail = mat('#c9a227', 0.5, 0.6);
  const B = GROUND_Y - 0.2;
  // the ground
  const groundGeo = new THREE.PlaneGeometry(400, 400, 80, 80).rotateX(-Math.PI / 2);
  const gp = groundGeo.attributes.position as THREE.BufferAttribute, guv = groundGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), z = gp.getZ(i);
    const far = Math.max(0, Math.hypot(x, z) - 60);
    gp.setY(i, Math.sin(x * 0.07) * Math.cos(z * 0.05) * 0.6 + far * 0.04 * (1 + Math.sin(x * 0.03 + z * 0.02)));
    guv.setXY(i, x / 10, z / 10);
  }
  groundGeo.computeVertexNormals();
  dirt.userData.outlineParameters = { visible: false };
  const ground = mesh(groundGeo, dirt, 0, GROUND_Y, 0);
  ground.castShadow = false;
  g.add(ground);
  // main platform, made of pieces around the top left corner
  g.add(slab(-HALF, HALF, PIT.z1, HALF, FLOOR_Y, B, conc)); // everything south of the pit
  g.add(slab(PIT.x1, HALF, -HALF, PIT.z1, FLOOR_Y, B, conc)); // east of the pit
  // the lowered part (pit) floor and the walls around it
  g.add(slab(PIT.x0, PIT.x1, PIT.z0, PIT.z1, PIT.y, B, concDark));
  // down ramp cut into the main floor
  g.add(ramp(DOWN_RAMP.x0, DOWN_RAMP.x1, DOWN_RAMP.z0, DOWN_RAMP.z1, PIT.y, FLOOR_Y + 0.01, 's', conc, B));
  // tall platform and the ramp up to it
  g.add(slab(HIGH.x0, HIGH.x1, HIGH.z0, HIGH.z1, HIGH.y, B, conc));
  g.add(ramp(UP_RAMP.x0, UP_RAMP.x1, UP_RAMP.z0, UP_RAMP.z1, PIT.y, HIGH.y, 'w', conc, PIT.y - 0.1));
  // support pillars under the tall platform's edge
  for (const [x, z] of [[HIGH.x1 - 0.4, HIGH.z1 - 0.4], [HIGH.x1 - 0.4, HIGH.z0 + 0.4]]) g.add(mesh(new THREE.BoxGeometry(0.8, HIGH.y - PIT.y, 0.8), concDark, x, (HIGH.y + PIT.y) / 2, z));
  // railings: around the tall platform (open at the ramp) and along the ramp's open side
  g.add(railing([[HIGH.x1, HIGH.y, UP_RAMP.z0], [HIGH.x1, HIGH.y, HIGH.z0 + 0.1]], rail));
  g.add(railing([[HIGH.x1, HIGH.y, UP_RAMP.z1], [HIGH.x1, HIGH.y, HIGH.z1], [HIGH.x0 + 0.1, HIGH.y, HIGH.z1]], rail));
  g.add(railing([[UP_RAMP.x1, PIT.y, UP_RAMP.z1], [UP_RAMP.x0, HIGH.y, UP_RAMP.z1]], rail));
  g.add(railing([[UP_RAMP.x1, PIT.y, UP_RAMP.z0], [UP_RAMP.x0, HIGH.y, UP_RAMP.z0]], rail));
  // yellow-black edge stripes where the main floor drops into the pit
  const stripeTex = tex('stripe', () => {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 32;
    const c = cv.getContext('2d')!; c.fillStyle = '#e8b81c'; c.fillRect(0, 0, 256, 32); c.fillStyle = '#1a1a1a';
    for (let x = -32; x < 256; x += 32) { c.beginPath(); c.moveTo(x, 32); c.lineTo(x + 16, 0); c.lineTo(x + 32, 0); c.lineTo(x + 16, 32); c.fill(); }
    return cv;
  });
  const stripe = (x0: number, x1: number, z0: number, z1: number) => {
    const t2 = stripeTex.clone(); t2.repeat.set(Math.max(x1 - x0, z1 - z0) / 2, 1); t2.needsUpdate = true;
    const s = mesh(new THREE.PlaneGeometry(x1 - x0 || 0.3, z1 - z0 || 0.3).rotateX(-Math.PI / 2), toon({ map: t2, roughness: 0.8 }), (x0 + x1) / 2, FLOOR_Y + 0.012, (z0 + z1) / 2);
    if (x1 - x0 < z1 - z0) (s.material as THREE.MeshStandardMaterial).map!.rotation = Math.PI / 2;
    g.add(s);
  };
  stripe(PIT.x0, DOWN_RAMP.x0, PIT.z1, PIT.z1 + 0.3);
  stripe(DOWN_RAMP.x1, PIT.x1, PIT.z1, PIT.z1 + 0.3);
  stripe(PIT.x1, PIT.x1 + 0.3, PIT.z0, PIT.z1);
  // zombie ramps from the ground up to the platform
  for (const gt of GATES) {
    const w2 = gt.w / 2;
    if (gt.dz) {
      const z0 = gt.dz > 0 ? HALF : -HALF - GATE_LEN, z1 = gt.dz > 0 ? HALF + GATE_LEN : -HALF;
      g.add(ramp(gt.x - w2, gt.x + w2, z0, z1, GROUND_Y, FLOOR_Y, gt.dz > 0 ? 'n' : 's', concDark, B));
    } else {
      const x0 = gt.dx > 0 ? HALF : -HALF - GATE_LEN, x1 = gt.dx > 0 ? HALF + GATE_LEN : -HALF;
      g.add(ramp(x0, x1, gt.z - w2, gt.z + w2, GROUND_Y, FLOOR_Y, gt.dx > 0 ? 'w' : 'e', concDark, B));
    }
  }
  // low walls along the platform edge, with gaps at the zombie ramps
  const wallM = concDark;
  const edge = (x0: number, x1: number, z0: number, z1: number) => g.add(slab(x0, x1, z0, z1, FLOOR_Y + 0.5, FLOOR_Y, wallM));
  const gS = GATES[0], gE = GATES[1], gN = GATES[2];
  edge(-HALF, gS.x - gS.w / 2, HALF - 0.3, HALF); edge(gS.x + gS.w / 2, HALF, HALF - 0.3, HALF);
  edge(HALF - 0.3, HALF, PIT.z1 - 18, gE.z - gE.w / 2); edge(HALF - 0.3, HALF, gE.z + gE.w / 2, HALF);
  edge(PIT.x1, gN.x - gN.w / 2, -HALF, -HALF + 0.3); edge(gN.x + gN.w / 2, HALF, -HALF, -HALF + 0.3);
  edge(-HALF, -HALF + 0.3, PIT.z1, HALF);
  // lamp posts
  const lamps: THREE.Vector3[] = [];
  const pole = mat('#2d3136', 0.5, 0.7);
  const bulb = toon({ color: '#fff2c8', emissive: '#ffd890', emissiveIntensity: 3 });
  for (const [x, y, z] of [[-26, HIGH.y, -26], [24, 0, -24], [24, 0, 24], [-24, 0, 24], [0, 0, 0], [-14, PIT.y, -16]] as [number, number, number][]) {
    g.add(mesh(new THREE.CylinderGeometry(0.08, 0.12, 6, 10), pole, x, y + 3, z));
    g.add(mesh(new THREE.BoxGeometry(0.9, 0.12, 0.3), pole, x + 0.4, y + 6, z));
    g.add(mesh(new THREE.BoxGeometry(0.4, 0.06, 0.25), bulb, x + 0.7, y + 5.92, z));
    lamps.push(new THREE.Vector3(x + 0.7, y + 5.7, z));
  }
  // scenery: dead trees, wrecked cars and ruined buildings in the fog
  const bark = mat('#2a221c', 1);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + Math.sin(i * 7) * 0.2, r = 55 + ((i * 37) % 50);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const tree = new THREE.Group();
    tree.add(mesh(new THREE.CylinderGeometry(0.15, 0.35, 7, 7), bark, 0, 3.5, 0));
    for (let b = 0; b < 5; b++) {
      const br = mesh(new THREE.CylinderGeometry(0.04, 0.12, 3, 5), bark, 0, 4 + b * 0.6, 0);
      br.rotation.set(Math.sin(b * 2.1 + i) * 0.9, b * 1.3, Math.cos(b * 1.7 + i) * 0.9);
      br.position.x += Math.sin(br.rotation.z) * -1.2;
      tree.add(br);
    }
    tree.position.set(x, GROUND_Y + 0.4, z);
    g.add(tree);
  }
  const bld = mat('#3a3d42', 0.95);
  const win = toon({ color: '#1a1a14', emissive: '#ffb050', emissiveIntensity: 0.25 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.3, r = 110 + ((i * 53) % 40);
    const h = 10 + ((i * 29) % 22), w = 10 + ((i * 17) % 10);
    const b = mesh(new THREE.BoxGeometry(w, h, w), bld, Math.cos(a) * r, GROUND_Y + h / 2, Math.sin(a) * r);
    b.rotation.y = -a;
    g.add(b);
    if (i % 3 === 0) { const wn = mesh(new THREE.PlaneGeometry(1.2, 1.6), win, Math.cos(a) * (r - w / 2 - 0.05), GROUND_Y + h * 0.6, Math.sin(a) * (r - w / 2 - 0.05)); wn.lookAt(0, GROUND_Y + h * 0.6, 0); g.add(wn); }
  }
  const carM = [mat('#5a2a24', 0.5, 0.4), mat('#2a3a4a', 0.5, 0.4), mat('#4a4a40', 0.5, 0.4)];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.1 + 0.5, r = 42 + i * 3;
    const car = new THREE.Group();
    car.add(mesh(new THREE.BoxGeometry(4.2, 0.9, 1.8), carM[i % 3], 0, 0.75, 0));
    car.add(mesh(new THREE.BoxGeometry(2.2, 0.7, 1.6), carM[i % 3], -0.2, 1.5, 0));
    for (const [wx, wz] of [[-1.4, 0.9], [1.4, 0.9], [-1.4, -0.9], [1.4, -0.9]]) car.add(mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.25, 12).rotateX(Math.PI / 2), mat('#151515'), wx, 0.38, wz));
    car.position.set(Math.cos(a) * r, GROUND_Y + 0.2, Math.sin(a) * r);
    car.rotation.set(0, a * 2, i % 2 ? 0.15 : -0.05);
    g.add(car);
  }
  return { g, lamps };
}

/** Night sky, fog, moonlight and the lamp lights. */
export function setupLighting(scene: THREE.Scene, lamps: THREE.Vector3[], renderer: THREE.WebGLRenderer, lampLights = 6) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const sky = new THREE.Color('#5a6a8a');
  scene.background = skyTexture();
  scene.fog = new THREE.FogExp2(sky, 0.0075);
  scene.add(new THREE.HemisphereLight('#c8d4ff', '#4a4030', 2.0));
  const moon = new THREE.DirectionalLight('#d0dcff', 2.8);
  moon.position.set(-40, 70, 30);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  const sc = moon.shadow.camera;
  sc.left = sc.bottom = -45; sc.right = sc.top = 45; sc.near = 10; sc.far = 200;
  moon.shadow.bias = -0.0005;
  scene.add(moon);
  for (const p of lamps.slice(0, lampLights)) {
    const l = new THREE.PointLight('#ffcf8a', 30, 22, 1.6);
    l.position.copy(p);
    scene.add(l);
  }
}

function skyTexture() {
  const cv = document.createElement('canvas');
  cv.width = 16; cv.height = 256;
  const c = cv.getContext('2d')!;
  const gr = c.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#2a2a6a'); gr.addColorStop(0.45, '#6a4a9a'); gr.addColorStop(0.6, '#e08a6a'); gr.addColorStop(1, '#5a6a8a');
  c.fillStyle = gr; c.fillRect(0, 0, 16, 256);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
