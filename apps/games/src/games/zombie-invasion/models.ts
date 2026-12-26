// Zombie Invasion's 3D models: people built from My Character as chunky toy blocks (the same person characterSvg
// draws, used by many 3D games), the zombies, weapons, turrets, barricades, bombs and the map. All built in code.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { browOf, cloth, faceOf, shade, type Character } from '../../hub/character';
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

// People are built at their finished size, in the space chibify() leaves them in: `on` divides each piece by the
// squash its joint is about to get, so soft edges stay even and gear that other games fasten on still lines up.
type Joint = 'hips' | 'torso' | 'leg' | 'arm';
type Vec3 = [number, number, number];
/** The squash these pieces were drawn for. CHIBI stretches them a little from there (Tim: "a little taller"). */
const DRAWN = { hips: [1.3, 0.42, 1.3], torso: [1.35, 0.66, 1.6], leg: [1.4, 0.42, 1.4], arm: [1.35, 0.62, 1.35] } as const;

function on(bone: THREE.Group, kind: Joint, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rot?: Vec3) {
  const [kx, ky, kz] = DRAWN[kind];
  const o = mesh(geo, m, x / kx, y / ky, z / kz);
  o.scale.set(1 / kx, 1 / ky, 1 / kz);
  if (rot) o.rotation.set(...rot);
  bone.add(o);
  return o;
}

const inkCache = new Map<string, THREE.Material>();
/** Paint for eyes, brows and other small details: no outline, so faces stay clean from far away. */
function ink(color: string) {
  let m = inkCache.get(color);
  if (!m) {
    m = toon({ color });
    m.userData.outlineParameters = { visible: false };
    inkCache.set(color, m);
  }
  return m;
}

const paint = new Map<string, THREE.BufferGeometry>();
/** A flat painted shape: each corner is [x, y], and `r` is how round they are. */
function paintGeo(pts: [number, number][], r: number) {
  const key = pts.join() + r;
  let g = paint.get(key);
  if (!g) {
    const s = new THREE.Shape(), n = pts.length;
    pts.forEach(([x, y], i) => {
      const to = (q: [number, number]) => { const d = Math.hypot(q[0] - x, q[1] - y), k = Math.min(r, d / 2) / d; return [x + (q[0] - x) * k, y + (q[1] - y) * k] as const; };
      const a = to(pts[(i + n - 1) % n]), b = to(pts[(i + 1) % n]);
      if (i) s.lineTo(...a); else s.moveTo(...a);
      s.quadraticCurveTo(x, y, ...b);
    });
    s.closePath();
    g = new THREE.ShapeGeometry(s, 5);
    paint.set(key, g);
  }
  return g;
}

/** Big two-tone eyes under thick brows, a small nose, ears, and the mouth that goes with the person's expression. */
function face(head: THREE.Group, c: Character) {
  const skin = mat(c.skin, 0.55), dark = ink('#231a2b');
  const { mood, iris } = faceOf(c);
  const b = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, r = 0.01, tilt = 0) => {
    const o = mesh(blockGeo(w, h, d, r), m, x, y, z);
    o.rotation.z = tilt;
    head.add(o);
  };
  /** Paint on the front of the face. Corners go counterclockwise; `up` lifts it over the paint below. */
  const p = (pts: [number, number][], r: number, m: THREE.Material, up = 0) => head.add(mesh(paintGeo(pts, r), m, 0, 0, 0.1185 + up * 0.002));
  const rect = (x: number, y: number, w: number, h: number, r: number, m: THREE.Material, up = 0) => p([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], r, m, up);
  b(0.272, 0.246, 0.232, 0, 0.125, 0, skin, 0.042);
  for (const s of [-1, 1]) {
    b(0.03, 0.062, 0.058, 0.142 * s, 0.108, -0.004, skin, 0.013); // ears
    const x = 0.063 * s, y = 0.116;
    // the cool look has its lids halfway down, lower on the inside
    const cool = mood === 'cool', inner = cool ? 0.014 : 0.04, outer = cool ? 0.028 : 0.04, l = s > 0 ? inner : outer, r = s > 0 ? outer : inner;
    p([[x - 0.029, y - 0.04], [x + 0.029, y - 0.04], [x + 0.029, y + r], [x - 0.029, y + l]], cool ? 0.014 : 0.024, dark);
    rect(x, y - 0.017, 0.04, 0.034, 0.016, ink(iris), 1);
    rect(x - 0.01, y + (cool ? 0.002 : 0.018), 0.02, 0.022, 0.009, ink('#ffffff'), 2);
    rect(x + 0.012, y - 0.022, 0.011, 0.011, 0.005, ink('#ffffff'), 2);
    const lift = mood === 'grin' && s > 0 ? 0.012 : 0;
    b(0.068, 0.018, 0.014, x, (cool ? 0.158 : 0.178) + lift, 0.118, ink(browOf(c)), 0.006, s * (cool ? 0.24 : mood === 'happy' ? -0.04 : 0.05));
  }
  b(0.03, 0.02, 0.016, 0, 0.078, 0.119, ink(shade(c.skin, -0.13)), 0.007); // nose
  const line = ink('#5b2430'), teeth = ink('#fffaf0');
  if (mood === 'happy') { p([[-0.044, 0.062], [-0.03, 0.024], [0.03, 0.024], [0.044, 0.062]], 0.018, line); p([[-0.035, 0.058], [-0.03, 0.046], [0.03, 0.046], [0.035, 0.058]], 0.004, teeth, 1); p([[-0.02, 0.028], [0.02, 0.028], [0.017, 0.037], [-0.017, 0.037]], 0.006, ink('#f0707a'), 1); }
  if (mood === 'grin') { p([[-0.054, 0.066], [-0.04, 0.03], [0.036, 0.028], [0.056, 0.07], [0, 0.056]], 0.012, line); p([[-0.043, 0.0595], [-0.034, 0.0375], [0.032, 0.0355], [0.045, 0.062], [0, 0.05]], 0.009, teeth, 1); }
  if (mood === 'cool') p([[-0.026, 0.046], [-0.022, 0.036], [0.03, 0.041], [0.05, 0.064], [0.042, 0.066], [0.024, 0.05]], 0.005, line);
  if (mood === 'calm') p([[-0.036, 0.058], [-0.02, 0.036], [0.02, 0.036], [0.036, 0.058], [0.028, 0.06], [0.015, 0.047], [-0.015, 0.047], [-0.028, 0.06]], 0.006, line);
}

function hairAndHat(head: THREE.Group, c: Character, helmet = false) {
  const hm = mat(c.hairColor, 0.9), hi = mat(shade(c.hairColor, 0.09), 0.9), lo = mat(shade(c.hairColor, -0.07), 0.9);
  const b = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material = hm, r = 0.02, top = 1, rot?: Vec3) => {
    const o = mesh(blockGeo(w, h, d, r, top), m, x, y, z);
    if (rot) o.rotation.set(...rot);
    head.add(o);
    return o;
  };
  // hats sit on the hair, so only the sides and back show under one
  const covered = helmet || c.hat === 'cap' || c.hat === 'beanie' || c.hat === 'pirate' || c.hat === 'cowboy' || c.hat === 'top';
  /** Hair around the head: `back` and `side` are how far it comes down. */
  const shell = (side: number, back: number) => {
    if (!covered) b(0.292, 0.07, 0.25, 0, 0.243, -0.004, hm, 0.024);
    b(0.286, back, 0.06, 0, 0.262 - back / 2, -0.104);
    for (const s of [-1, 1]) b(0.03, side, 0.15, 0.134 * s, 0.258 - side / 2, -0.04, hm, 0.012);
  };
  if (c.hair === 'short') {
    shell(0.1, 0.17);
    if (!covered) {
      // swept over to one side in three thick locks
      b(0.13, 0.066, 0.05, -0.068, 0.238, 0.106, hm, 0.018, 1, [0, 0, 0.14]);
      b(0.12, 0.076, 0.056, 0.03, 0.25, 0.106, hi, 0.02, 1, [0, 0, -0.1]);
      b(0.075, 0.07, 0.05, 0.106, 0.24, 0.104, hm, 0.018, 1, [0, 0, -0.32]);
      b(0.2, 0.05, 0.19, 0.012, 0.286, -0.006, hm, 0.022, 0.9);
    }
  }
  if (c.hair === 'wavy') {
    shell(0.13, 0.2);
    if (!covered) for (let i = 0; i < 4; i++) {
      b(0.084, 0.07, 0.22, -0.11 + i * 0.073, 0.275 + (i % 2) * 0.02, -0.01, i % 2 ? hi : hm, 0.028);
      b(0.08, 0.062, 0.05, -0.108 + i * 0.072, 0.234 - (i % 2) * 0.012, 0.108, i % 2 ? hm : hi, 0.022, 1, [0, 0, i % 2 ? 0.25 : -0.2]);
    }
  }
  if (c.hair === 'spiky') {
    shell(0.09, 0.15);
    if (!covered) {
      // chunky wedges that lean back, tallest in the middle
      for (const [x, z, h, lean] of [[-0.098, 0.05, 0.1, 0.4], [0, 0.066, 0.13, 0], [0.098, 0.05, 0.1, -0.4], [-0.06, -0.05, 0.12, 0.25], [0.06, -0.05, 0.12, -0.25]] as const) b(0.1, h, 0.09, x, 0.27 + h * 0.36, z, z > 0.06 ? hi : hm, 0.014, 0.3, [-0.35, 0, lean]);
      for (const [x, t] of [[-0.085, 0.3], [0, -0.12], [0.085, -0.3]] as const) b(0.082, 0.06, 0.04, x, 0.222, 0.11, x ? hm : hi, 0.012, 1.7, [0, 0, t]);
    }
  }
  if (c.hair === 'long') {
    shell(0.2, 0.3);
    b(0.29, 0.13, 0.075, 0, -0.02, -0.11, lo, 0.03);
    for (const s of [-1, 1]) b(0.044, 0.2, 0.075, 0.135 * s, 0.05, 0.03, hm, 0.018, 0.85);
    if (!covered) { b(0.15, 0.066, 0.045, -0.066, 0.236, 0.108, hi, 0.02, 1, [0, 0, 0.18]); b(0.15, 0.066, 0.045, 0.07, 0.236, 0.106, hm, 0.02, 1, [0, 0, -0.18]); }
  }
  if (c.hair === 'ponytail') {
    shell(0.11, 0.17);
    if (!covered) { b(0.19, 0.068, 0.046, -0.044, 0.238, 0.108, hi, 0.02, 1, [0, 0, 0.12]); b(0.09, 0.07, 0.046, 0.094, 0.232, 0.106, hm, 0.02, 1, [0, 0, -0.35]); }
    b(0.08, 0.05, 0.06, 0, 0.215, -0.15, ink('#f4f0e6'), 0.014);
    b(0.12, 0.13, 0.1, 0, 0.17, -0.2, hm, 0.03, 1.1, [0.35, 0, 0]);
    b(0.095, 0.12, 0.08, 0, 0.075, -0.222, lo, 0.03, 1.35, [0.1, 0, 0]);
  }
  if (c.hair === 'afro') {
    // a cloud of big soft blocks
    b(0.37, covered ? 0.13 : 0.2, 0.31, 0, covered ? 0.17 : 0.275, -0.035, hm, 0.075);
    if (!covered) { b(0.24, 0.1, 0.22, 0.01, 0.36, -0.03, hi, 0.045); b(0.27, 0.06, 0.06, 0, 0.236, 0.108, hm, 0.026); }
    for (const s of [-1, 1]) b(0.075, 0.17, 0.21, 0.155 * s, 0.17, -0.045, hm, 0.034);
    b(0.32, 0.2, 0.1, 0, 0.15, -0.13, lo, 0.045);
  }
  if (c.hair === 'curly') {
    shell(0.12, 0.17);
    for (const s of [-1, 1]) for (const [y, z] of [[0.21, 0.05], [0.15, -0.01], [0.22, -0.07]]) b(0.07, 0.07, 0.07, 0.146 * s, y, z, y < 0.2 ? lo : hm, 0.026, 1, [0.3, 0.4 * s, 0.3]);
    if (!covered) {
      for (let i = 0; i < 4; i++) b(0.085, 0.08, 0.075, -0.108 + i * 0.072, 0.246 + (i % 2) * 0.022, 0.1, i % 2 ? hi : hm, 0.03, 1, [0.2, 0, i % 2 ? 0.35 : -0.25]);
      for (let i = 0; i < 6; i++) b(0.105, 0.09, 0.105, ((i % 3) - 1) * 0.088, 0.298 + (i % 2) * 0.018, i < 3 ? 0.03 : -0.07, i % 2 ? hm : hi, 0.034, 1, [0, 0.4, i % 2 ? 0.3 : -0.2]);
    }
  }
  const h = mat(c.hatColor, 0.7), hd = mat(shade(c.hatColor, -0.12), 0.7), y = 0.262, k = mat('#26222e', 0.6);
  if (c.hat === 'cap') {
    b(0.304, 0.12, 0.266, 0, 0.272, -0.004, h, 0.045, 0.88);
    b(0.106, 0.07, 0.012, 0, 0.268, 0.126, ink('#fffaf0'), 0.014, 1, [-0.14, 0, 0]);
    b(0.23, 0.02, 0.13, 0, 0.222, 0.172, hd, 0.009, 1, [0.1, 0, 0]);
    b(0.04, 0.02, 0.04, 0, 0.336, -0.004, hd, 0.008);
  }
  if (c.hat === 'beanie') {
    b(0.3, 0.14, 0.262, 0, 0.29, -0.004, h, 0.055, 0.84);
    b(0.314, 0.062, 0.278, 0, 0.226, -0.002, hd, 0.024);
    b(0.075, 0.07, 0.075, 0, 0.386, -0.004, mat('#f4f0e6', 0.9), 0.03, 1, [0.3, 0.5, 0.2]);
  }
  if (c.hat === 'top') { b(0.38, 0.024, 0.34, 0, y, 0, k, 0.01); b(0.25, 0.2, 0.22, 0, y + 0.105, 0, k, 0.02, 1.1); b(0.258, 0.045, 0.228, 0, y + 0.036, 0, h, 0.012); }
  if (c.hat === 'cowboy') {
    b(0.3, 0.024, 0.34, 0, y, 0, h, 0.011);
    for (const s of [-1, 1]) b(0.12, 0.024, 0.3, 0.185 * s, y + 0.022, 0, h, 0.011, 1, [0, 0, 0.45 * s]);
    b(0.25, 0.13, 0.22, 0, y + 0.07, 0, h, 0.04, 0.84); b(0.258, 0.034, 0.228, 0, y + 0.028, 0, mat('#3a2416', 0.8), 0.01);
  }
  if (c.hat === 'pirate') {
    b(0.3, 0.09, 0.26, 0, y + 0.02, 0, k, 0.035, 0.85);
    for (const s of [-1, 1]) { b(0.4, 0.12, 0.04, 0, y + 0.045, 0.13 * s, k, 0.018, 0.55); b(0.41, 0.022, 0.048, 0, y - 0.008, 0.131 * s, h, 0.008); }
    b(0.056, 0.05, 0.014, 0, y + 0.052, 0.153, ink('#fffaf0'), 0.016);
    for (const s of [-1, 1]) b(0.012, 0.014, 0.008, 0.013 * s, y + 0.054, 0.161, ink('#26222e'), 0.004);
  }
  if (c.hat === 'crown') {
    const g = mat('#f3c13a', 0.3, 0.9);
    const t = y + 0.03;
    for (const s of [-1, 1]) { b(0.28, 0.056, 0.024, 0, t, 0.114 * s, g, 0.008); b(0.024, 0.056, 0.24, 0.13 * s, t, 0, g, 0.008); }
    for (const x of [-0.115, 0, 0.115]) for (const s of [-1, 1]) b(0.056, 0.07, 0.024, x, t + 0.05, 0.114 * s, g, 0.006, 0.35);
    b(0.034, 0.034, 0.014, 0, t, 0.128, ink('#e0443c'), 0.006, 1, [0, 0, 0.78]);
    for (const s of [-1, 1]) b(0.022, 0.022, 0.014, 0.085 * s, t, 0.128, ink('#3c9be0'), 0.005, 1, [0, 0, 0.78]);
  }
  if (c.hat === 'party') {
    head.add(mesh(new THREE.ConeGeometry(0.1, 0.23, 4).rotateY(Math.PI / 4), h, 0, y + 0.125, 0));
    b(0.06, 0.06, 0.06, 0, y + 0.24, 0, mat('#ffe14d'), 0.02, 1, [0.4, 0.5, 0.3]);
  }
  const g = mat('#1b1a22', 0.2, 0.5);
  if (c.glasses === 'round') {
    for (const s of [-1, 1]) { head.add(mesh(new THREE.TorusGeometry(0.047, 0.008, 6, 20), ink('#1b1a22'), 0.064 * s, 0.118, 0.13)); b(0.01, 0.014, 0.13, 0.14 * s, 0.128, 0.065, g, 0.004); }
    b(0.034, 0.012, 0.012, 0, 0.124, 0.13, ink('#1b1a22'), 0.004);
  }
  if (c.glasses === 'sun') {
    for (const s of [-1, 1]) { b(0.112, 0.07, 0.022, 0.064 * s, 0.12, 0.126, g, 0.016); b(0.036, 0.012, 0.008, 0.044 + 0.064 * (s - 1), 0.138, 0.136, ink('#8fb4d8'), 0.004, 1, [0, 0, 0.3]); b(0.012, 0.018, 0.14, 0.142 * s, 0.138, 0.06, g, 0.005); }
    b(0.05, 0.018, 0.02, 0, 0.142, 0.126, g, 0.006);
  }
  if (c.glasses === 'eyepatch') { b(0.084, 0.082, 0.018, 0.064, 0.118, 0.123, g, 0.02); b(0.28, 0.016, 0.24, 0, 0.17, 0, g, 0.006); }
}

/** The empty joints of a person, in the same places as a zombie's, so animate() moves both. */
function personJoints(): Rig {
  const group = (name: string, parent: THREE.Object3D, x: number, y: number, z = 0) => { const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); parent.add(g); return g; };
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const hips = group('hips', body, 0, 0.95), torso = group('torso', hips, 0, 0), head = group('head', torso, 0, 0.635);
  head.scale.setScalar(1.5);
  const two = (name: string, parent: (i: 0 | 1) => THREE.Object3D, x: number, y: number) => ([0, 1] as const).map((i) => group(name + 'LR'[i], parent(i), x * (i ? 1 : -1), y)) as [THREE.Group, THREE.Group];
  const leg = two('leg', () => hips, 0.09, -0.02), knee = two('knee', (i) => leg[i], 0, -0.43);
  const arm = two('arm', () => torso, 0.215, 0.5), elbow = two('elbow', (i) => arm[i], 0, -0.29), hand = two('hand', (i) => elbow[i], 0, -0.3);
  return { root, hips, torso, head, arm, elbow, leg, knee, hand, phase: Math.random() * 10 };
}

/**
 * A person built from My Character: short and chunky, with a big expressive head, layered hair, loose clothes with real
 * collars, cuffs and pockets, square fists and big sneakers. Call chibify() or stout() on it before bakeRig.
 * `helmet` flattens the hair, for people who get a helmet put on.
 */
export function buildPerson(c: Character, opts: { helmet?: boolean } = {}): Rig {
  const rig = personJoints(), { hips, torso } = rig;
  const skin = mat(c.skin, 0.55);
  const top = cloth(c.shirtColor), low = cloth(c.pantsColor);
  const shirt = mat(top), shirtLo = mat(shade(top, -0.1)), shirtHi = mat(shade(top, 0.12));
  const pants = mat(low), pantsLo = mat(shade(low, -0.09));
  const shoe = mat(cloth(c.shoes)), sole = mat(c.shoes === '#ffffff' ? '#c9ced8' : '#f4f1ea');
  const white = mat('#f7f4ec');
  const longSleeves = c.shirt === 'hoodie' || c.shirt === 'jacket' || c.shirt === 'suit';
  const bare = c.pants === 'shorts' || c.pants === 'skirt';

  for (const i of [0, 1] as const) {
    const s = i ? 1 : -1, l = rig.leg[i], k = rig.knee[i];
    // legs: loose trousers that get wider toward a turned-up cuff
    on(l, 'leg', blockGeo(0.206, 0.22, 0.232, 0.03, 0.97), c.pants === 'skirt' ? skin : pants, 0, -0.08, 0);
    if (bare) {
      if (c.pants === 'shorts') on(l, 'leg', blockGeo(0.224, 0.046, 0.252, 0.018), pantsLo, 0, -0.166, 0);
      on(k, 'leg', blockGeo(0.158, 0.15, 0.172, 0.028), skin, 0, -0.02, 0);
      on(k, 'leg', blockGeo(0.176, 0.045, 0.192, 0.016), white, 0, -0.072, 0); // socks
    } else {
      on(k, 'leg', blockGeo(0.21, 0.12, 0.236, 0.028, 0.97), pants, 0, -0.015, 0);
      on(k, 'leg', blockGeo(0.226, 0.046, 0.254, 0.018), pantsLo, 0, -0.06, 0);
    }
    // big sneakers: a light sole, a toe cap and a strap
    on(k, 'leg', blockGeo(0.23, 0.044, 0.36, 0.016), sole, 0, -0.186, 0.05);
    on(k, 'leg', blockGeo(0.214, 0.115, 0.236, 0.04, 0.94), shoe, 0, -0.118, 0);
    on(k, 'leg', blockGeo(0.214, 0.08, 0.175, 0.034, 0.9), shoe, 0, -0.13, 0.128);
    on(k, 'leg', blockGeo(0.15, 0.022, 0.05, 0.008), sole, 0, -0.082, 0.114, [0.5, 0, 0]);

    // arms: a sleeve with a cuff, a forearm and a square fist
    const a = rig.arm[i], e = rig.elbow[i], x = 0.03 * s;
    if (c.shirt === 'tank') on(a, 'arm', blockGeo(0.14, 0.24, 0.155, 0.036), skin, x, -0.075, 0);
    else {
      on(a, 'arm', blockGeo(0.168, 0.23, 0.19, 0.045, 0.94), shirt, x, -0.055, 0);
      if (!longSleeves) on(a, 'arm', blockGeo(0.182, 0.045, 0.204, 0.016), c.shirt === 'stripes' ? white : shirtLo, x, -0.155, 0);
    }
    if (longSleeves) {
      on(e, 'arm', blockGeo(0.172, 0.17, 0.192, 0.04), shirt, x, -0.05, 0);
      on(e, 'arm', blockGeo(0.156, 0.045, 0.174, 0.014), c.shirt === 'suit' ? white : shirtLo, x, -0.132, 0);
    } else on(e, 'arm', blockGeo(0.13, 0.2, 0.142, 0.034), skin, x, -0.06, 0);
    // the fist, made at its finished size like the rest (chibify grows a palm by CHIBI.palm)
    const palm = mesh(blockGeo(0.158, 0.146, 0.17, 0.042), skin, x, 0.005, 0.005);
    palm.scale.setScalar(1 / CHIBI.palm);
    palm.name = 'palm';
    rig.hand[i].add(palm, mesh(blockGeo(0.05, 0.07, 0.066, 0.02), skin, x - 0.062 * s, 0.03, 0.07));
  }

  // hips and body: broad shoulders, a loose hem
  on(torso, 'torso', blockGeo(0.446, 0.12, 0.3, 0.035), pants, 0, 0.012, 0);
  if (c.pants === 'skirt') { on(hips, 'hips', blockGeo(0.56, 0.17, 0.42, 0.03, 0.78), pants, 0, -0.04, 0); on(hips, 'hips', blockGeo(0.575, 0.03, 0.435, 0.012), pantsLo, 0, -0.115, 0); }
  on(torso, 'torso', blockGeo(0.456, 0.36, 0.304, 0.05, 1.07), shirt, 0, 0.228, 0);
  if (c.pants !== 'overalls') on(torso, 'torso', blockGeo(0.468, 0.045, 0.316, 0.018), c.shirt === 'suit' ? shirt : shirtLo, 0, 0.066, 0);
  on(torso, 'torso', blockGeo(0.2, 0.08, 0.19, 0.03), skin, 0, 0.41, 0); // neck

  const front = 0.153;
  if (c.shirt === 'tee' || c.shirt === 'stripes') {
    on(torso, 'torso', blockGeo(0.25, 0.034, 0.236, 0.014), c.shirt === 'stripes' ? white : shirtLo, 0, 0.408, 0.006);
    // a badge on the chest: two bars that make a bolt
    if (c.shirt === 'tee' && c.pants !== 'overalls') { on(torso, 'torso', blockGeo(0.044, 0.1, 0.012, 0.005), ink(shade(c.shirtColor, c.shirtColor === '#ffffff' ? -0.3 : 0.28)), -0.012, 0.268, front, [0, 0, -0.42]); on(torso, 'torso', blockGeo(0.044, 0.1, 0.012, 0.005), ink(shade(c.shirtColor, c.shirtColor === '#ffffff' ? -0.3 : 0.28)), 0.012, 0.2, front, [0, 0, -0.42]); }
  }
  if (c.shirt === 'stripes') for (const y of [0.15, 0.24, 0.33]) on(torso, 'torso', blockGeo(0.466 + (y - 0.15) * 0.09, 0.042, 0.314, 0.014), white, 0, y, 0);
  if (c.shirt === 'tank') {
    on(torso, 'torso', blockGeo(0.24, 0.1, 0.012, 0.01), skin, 0, 0.372, front - 0.004);
    on(torso, 'torso', blockGeo(0.07, 0.31, 0.012, 0.005), ink(shade(c.shirtColor, 0.24)), -0.12, 0.23, front - 0.001);
  }
  if (c.shirt === 'hoodie') {
    on(torso, 'torso', blockGeo(0.36, 0.17, 0.13, 0.05), shirtLo, 0, 0.36, -0.165, [0.25, 0, 0]); // the hood, down
    for (const s of [-1, 1]) {
      on(torso, 'torso', blockGeo(0.15, 0.06, 0.06, 0.024), shirtLo, 0.088 * s, 0.385, 0.128, [0, 0, 0.35 * s]);
      on(torso, 'torso', blockGeo(0.016, 0.09, 0.014, 0.005), white, 0.045 * s, 0.315, front + 0.004);
    }
    on(torso, 'torso', blockGeo(0.26, 0.1, 0.03, 0.013, 0.72), shirtLo, 0, 0.135, front);
  }
  if (c.shirt === 'jacket') {
    // open at the front over a light shirt
    on(torso, 'torso', blockGeo(0.13, 0.35, 0.012, 0.005), white, 0, 0.228, front - 0.002);
    for (const s of [-1, 1]) {
      on(torso, 'torso', blockGeo(0.034, 0.35, 0.03, 0.01), shirtLo, 0.078 * s, 0.224, front);
      on(torso, 'torso', blockGeo(0.12, 0.066, 0.05, 0.018), shirtHi, 0.1 * s, 0.382, 0.134, [0, 0, 0.45 * s]);
      on(torso, 'torso', blockGeo(0.09, 0.02, 0.02, 0.007), shirtLo, 0.158 * s, 0.158, front, [0, 0, 0.25 * s]);
    }
    on(torso, 'torso', blockGeo(0.26, 0.07, 0.06, 0.022), shirtHi, 0, 0.394, -0.13);
  }
  if (c.shirt === 'suit') {
    on(torso, 'torso', blockGeo(0.12, 0.2, 0.012, 0.005, 1.5), white, 0, 0.305, front);
    on(torso, 'torso', blockGeo(0.05, 0.036, 0.024, 0.01), ink('#d8343c'), 0, 0.372, front + 0.012);
    on(torso, 'torso', blockGeo(0.042, 0.14, 0.014, 0.006, 0.7), ink('#c62830'), 0, 0.288, front + 0.007);
    for (const s of [-1, 1]) on(torso, 'torso', blockGeo(0.066, 0.21, 0.024, 0.01), shirtHi, 0.09 * s, 0.306, front, [0, 0, -0.32 * s]);
    on(torso, 'torso', blockGeo(0.02, 0.02, 0.014, 0.006), ink('#f3c13a'), 0, 0.15, front + 0.004);
  }
  if (c.pants === 'overalls') {
    on(torso, 'torso', blockGeo(0.468, 0.13, 0.318, 0.03), pants, 0, 0.085, 0);
    on(torso, 'torso', blockGeo(0.3, 0.19, 0.022, 0.009), pants, 0, 0.222, front + 0.003);
    on(torso, 'torso', blockGeo(0.13, 0.08, 0.014, 0.006), pantsLo, 0, 0.2, front + 0.014);
    for (const s of [-1, 1]) {
      on(torso, 'torso', blockGeo(0.054, 0.13, 0.022, 0.008), pants, 0.13 * s, 0.35, front + 0.004);
      on(torso, 'torso', blockGeo(0.054, 0.022, 0.31, 0.008), pants, 0.13 * s, 0.412, 0);
      on(torso, 'torso', blockGeo(0.054, 0.34, 0.022, 0.008), pants, 0.13 * s, 0.25, -front);
      on(torso, 'torso', blockGeo(0.036, 0.036, 0.012, 0.012), ink('#f3c13a'), 0.13 * s, 0.298, front + 0.018);
    }
  }

  face(rig.head, c);
  hairAndHat(rig.head, c, opts.helmet);

  if (c.cape !== 'none') {
    const cape = mat(c.capeColor), capeLo = mat(shade(c.capeColor, -0.1)), long = c.cape === 'long';
    const len = long ? 0.74 : 0.5;
    on(torso, 'torso', blockGeo(0.56, len, 0.03, 0.012, 0.8), cape, 0, 0.39 - len / 2, -0.235, [0.14, 0, 0]);
    for (const s of [-1, 1]) on(torso, 'torso', blockGeo(0.09, 0.05, 0.36, 0.02), capeLo, 0.18 * s, 0.412, -0.02);
    on(torso, 'torso', blockGeo(0.44, 0.06, 0.05, 0.02), capeLo, 0, 0.405, -0.185);
  }
  const gold = mat('#f3c13a', 0.3, 0.8);
  if (c.necklace === 'gold' || c.necklace === 'pearls') for (let i = 0; i < 7; i++) {
    const a = (i / 6 - 0.5) * 2, y = 0.386 - (1 - a * a) * 0.066;
    on(torso, 'torso', blockGeo(0.04, 0.034, 0.03, c.necklace === 'pearls' ? 0.014 : 0.008), c.necklace === 'pearls' ? white : gold, a * 0.125, y, front + 0.01, [0, 0, a * 0.8]);
  }
  if (c.necklace === 'medal') {
    for (const s of [-1, 1]) on(torso, 'torso', blockGeo(0.034, 0.15, 0.014, 0.005), ink('#3c7be0'), 0.045 * s, 0.335, front + 0.008, [0, 0, -0.55 * s]);
    on(torso, 'torso', blockGeo(0.092, 0.092, 0.03, 0.03), gold, 0, 0.245, front + 0.014);
  }
  if (c.necklace === 'bowtie') { for (const s of [-1, 1]) on(torso, 'torso', blockGeo(0.076, 0.07, 0.036, 0.014), mat('#e0443c'), 0.044 * s, 0.375, front + 0.014, [0, 0, 0.2 * s]); on(torso, 'torso', blockGeo(0.032, 0.04, 0.046, 0.01), mat('#a52a2a'), 0, 0.375, front + 0.016); }
  if (c.necklace === 'scarf') { const m = mat('#e0443c'); on(torso, 'torso', blockGeo(0.37, 0.085, 0.35, 0.035), m, 0, 0.4, 0); on(torso, 'torso', blockGeo(0.1, 0.2, 0.04, 0.016), m, 0.1, 0.29, front + 0.02, [0, 0, 0.08]); on(torso, 'torso', blockGeo(0.106, 0.03, 0.044, 0.01), white, 0.108, 0.2, front + 0.02, [0, 0, 0.08]); }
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
  leg: [1.4, 0.51, 1.4], // short, chunky legs and feet
  hips: [1.3, 0.51, 1.3], // a skirt shortens with the legs; legs sit a bit wider apart
  torso: [1.35, 0.73, 1.6], // a short, round, deep body
  arm: [1.35, 0.68, 1.35], // stubby arms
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
 * numbers, because the whole body is lowered instead. The person ends up about 1.35 tall instead of 1.9 (times any root scale).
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

/**
 * The same short, chunky person, scaled up for the games where people keep their real height (their hit boxes don't
 * change). What they hold keeps its size.
 */
export function stout(r: Rig): Rig {
  const body = chibify(r).hips.parent!;
  body.scale.multiplyScalar(STOUT);
  body.position.y *= STOUT;
  for (const h of r.hand) { h.scale.multiplyScalar(1 / STOUT); for (const c of h.children) { c.scale.multiplyScalar(STOUT); c.position.multiplyScalar(STOUT); } }
  return r;
}
const STOUT = 1.24;

/** A real-height person standing straight with their arms down, for games that swing the arms and legs themselves. */
export function buildStanding(c: Character, band?: string): Rig {
  const rig = buildPerson(c);
  if (band) for (const i of [0, 1] as const) on(rig.arm[i], 'arm', blockGeo(0.186, 0.05, 0.208, 0.016), mat(band), 0.03 * (i ? 1 : -1), -0.02, 0);
  bakeRig(stout(rig));
  animate(rig, 0, 0);
  for (const j of [...rig.arm, ...rig.elbow, ...rig.leg, ...rig.knee]) j.rotation.set(0, 0, 0);
  return rig;
}

export interface BlockAvatar {
  /** Everything, facing -z with the feet at 0. About 1.77 tall. */
  inner: THREE.Group;
  head: THREE.Group; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group;
  /** What they hold goes in here, in real sizes, with -z forward. */
  handL: THREE.Group; handR: THREE.Group;
  /** Hats go in here: a head half a block wide (0.54 with hair) sitting on y 0, with its hair up to 0.56 and -z forward. */
  crown: THREE.Group;
}

/** A person for the block-world games (Bed Wars, Steal!, Cook): they face -z, and the game swings their arms and legs itself. */
export function buildBlockAvatar(c: Character, band?: string): BlockAvatar {
  const rig = buildStanding(c, band);
  const inner = new THREE.Group();
  rig.root.rotation.y = Math.PI;
  inner.add(rig.root);
  const turned = (parent: THREE.Object3D, size: number) => {
    const g = new THREE.Group();
    g.rotation.y = Math.PI;
    g.scale.setScalar(size / parent.getWorldScale(new THREE.Vector3()).y);
    parent.add(g);
    return g;
  };
  rig.root.updateMatrixWorld(true);
  const crown = turned(rig.head, 1.24);
  crown.position.y = -0.045; // hats sit down over the hair
  return {
    inner, head: rig.head, armR: rig.arm[0], armL: rig.arm[1], legR: rig.leg[0], legL: rig.leg[1],
    handR: turned(rig.hand[0], 1), handL: turned(rig.hand[1], 1), crown,
  };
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
export const CHIBI_HEIGHT = 1.35;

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
