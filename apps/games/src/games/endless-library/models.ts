// The Endless Library's 3D models, in the same cartoon style as Zombie Invasion (toon shading and dark outlines):
// Professor Quill, the monsters and bosses, the story folk, clockwork steeds, and everything standing in the worlds.
// People (you, Sheriff Dot, the knights...) come from My Character through Zombie Invasion's buildPerson.
import * as THREE from 'three';
import { DEFAULT_CHARACTER, type Character } from '../../hub/character';
import { addToTorso, bakeRig, blockGeo, buildPerson, chibify, mat, stout, toon, type Rig } from '../zombie-invasion/models';
import { FLOWERS, SPLASHES, SWORDS } from './data';
import { pageFolk, pageMonster } from './page-models';

export { mat, toon };

export function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}
const sph = (r: number, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const cyl = (a: number, b: number, h: number, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const cone = (r: number, h: number, n = 12) => new THREE.ConeGeometry(r, h, n);
export const glow = (c: string, i = 1.2) => toon({ color: c, emissive: c, emissiveIntensity: i });
export const noOutline = <T extends THREE.Object3D>(o: T): T => { o.traverse((c) => { const m = (c as THREE.Mesh).material as THREE.Material | undefined; if (m) m.userData.outlineParameters = { visible: false }; }); return o; };

/** Big round cartoon eyes, looking forward (+z). */
function eyes(g: THREE.Object3D, y: number, z: number, gap: number, r: number, iris = '#2a1a10', white = '#ffffff') {
  for (const s of [-1, 1]) {
    g.add(mesh(sph(r, 14, 10), mat(white, 0.3), s * gap, y, z));
    g.add(mesh(sph(r * 0.55, 12, 8), mat(iris, 0.3), s * gap, y, z + r * 0.62));
    g.add(mesh(sph(r * 0.18, 8, 6), glow('#ffffff', 0.6), s * gap + r * 0.18, y + r * 0.2, z + r * 0.88));
  }
}

// ---------- textures ----------
export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let paperTex: THREE.Texture | null = null;
export function paper() {
  paperTex ??= canvasTex(128, 128, (c) => {
    c.fillStyle = '#f6f1e2'; c.fillRect(0, 0, 128, 128);
    c.strokeStyle = 'rgba(80,70,60,.28)'; c.lineWidth = 2;
    for (let y = 18; y < 128; y += 14) { c.beginPath(); c.moveTo(12, y); c.lineTo(116 - ((y * 7) % 30), y); c.stroke(); }
  });
  return paperTex;
}

/** The picture on a book portal's pages: a little painting of the world inside. */
export function bookArt(id: string) {
  return canvasTex(512, 320, (c) => {
    const sky: Record<string, [string, string]> = { gulch: ['#4a8ae0', '#ffd8a0'], frost: ['#6a8ac0', '#eef4ff'], jungle: ['#3a9ab8', '#d8f0c0'], candy: ['#ff9ac8', '#fff4d8'], moon: ['#0c0c2a', '#6a5a9a'], unwritten: ['#fff8e0', '#ffe6a0'], margin: ['#1a1a1a', '#3a3a3a'] };
    const [a, b] = sky[id] ?? ['#333', '#999'];
    const gr = c.createLinearGradient(0, 0, 0, 320);
    gr.addColorStop(0, a); gr.addColorStop(1, b);
    c.fillStyle = gr; c.fillRect(0, 0, 512, 320);
    if (id === 'gulch') {
      c.fillStyle = '#c86a3a';
      for (const [x, w, h] of [[30, 90, 120], [150, 60, 170], [380, 110, 140]]) c.fillRect(x, 320 - h - 60, w, h + 60);
      c.fillStyle = '#e8b478'; c.fillRect(0, 250, 512, 70);
      c.fillStyle = '#b8c0c8'; c.beginPath(); c.ellipse(300, 210, 90, 26, -0.2, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#7a4a2a'; c.fillRect(60, 220, 50, 40); c.fillRect(120, 210, 40, 50);
      c.fillStyle = '#3a8a3a'; c.fillRect(450, 200, 14, 60); c.fillRect(440, 220, 34, 10);
      c.fillStyle = '#a03020'; c.beginPath(); c.moveTo(380, 70); c.lineTo(440, 50); c.lineTo(420, 90); c.fill();
    } else if (id === 'frost') {
      c.fillStyle = '#ffffff';
      for (const [x, h] of [[60, 160], [200, 210], [360, 180], [480, 150]]) { c.beginPath(); c.moveTo(x - 90, 260); c.lineTo(x, 260 - h); c.lineTo(x + 90, 260); c.fill(); }
      c.fillStyle = '#b8c8e8';
      for (const x of [220, 250, 280, 310]) c.fillRect(x, 120, 22, 110);
      c.fillStyle = '#6a7ab8'; for (const x of [220, 250, 280, 310]) { c.beginPath(); c.moveTo(x - 4, 120); c.lineTo(x + 11, 80); c.lineTo(x + 26, 120); c.fill(); }
      c.fillStyle = '#eef4ff'; c.fillRect(0, 250, 512, 70);
      c.fillStyle = '#2a6a4a'; for (const x of [40, 90, 420, 470]) { c.beginPath(); c.moveTo(x - 18, 290); c.lineTo(x, 220); c.lineTo(x + 18, 290); c.fill(); }
    } else if (id === 'jungle') {
      c.fillStyle = '#2a6a3a'; c.fillRect(0, 230, 512, 90);
      c.fillStyle = '#5a7a6a'; c.fillRect(200, 90, 110, 150);
      c.fillStyle = '#a8e0ff'; c.fillRect(240, 90, 30, 170);
      c.fillStyle = '#1e5a2a'; for (const [x, r] of [[60, 70], [150, 50], [400, 80], [480, 60]]) { c.beginPath(); c.arc(x, 150, r, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = '#7a5a3a'; for (const x of [60, 400]) c.fillRect(x - 8, 150, 16, 120);
    } else if (id === 'candy') {
      c.fillStyle = '#ffe8d0'; c.fillRect(0, 230, 512, 90);
      for (const [x, y, w, col] of [[150, 200, 220, '#e8b468'], [180, 140, 160, '#ff9ac8'], [210, 90, 100, '#fff8ec']] as const) { c.fillStyle = col; c.fillRect(x, y, w, 60); c.fillStyle = '#ffffff'; c.fillRect(x, y, w, 12); }
      c.fillStyle = '#d8283a'; c.beginPath(); c.arc(260, 76, 16, 0, Math.PI * 2); c.fill();
      for (const [x, col] of [[60, '#5ac8ff'], [430, '#9a6aff'], [100, '#ffd23a']] as const) { c.fillStyle = '#ffffff'; c.fillRect(x - 4, 170, 8, 100); c.fillStyle = col; c.beginPath(); c.arc(x, 160, 32, 0, Math.PI * 2); c.fill(); }
    } else if (id === 'moon') {
      c.fillStyle = '#fff8d8'; for (let i = 0; i < 40; i++) c.fillRect((i * 97) % 512, (i * 53) % 220, 3, 3);
      c.fillStyle = '#d8d4ea'; c.beginPath(); c.arc(256, 420, 260, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#a8a4c4'; for (const [x, y, r] of [[180, 230, 26], [300, 260, 38], [380, 220, 18]]) { c.beginPath(); c.ellipse(x, y, r, r * 0.45, 0, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = '#e8f4ff'; c.fillRect(236, 90, 40, 80); c.fillStyle = '#e0304a'; c.beginPath(); c.moveTo(232, 90); c.lineTo(256, 44); c.lineTo(280, 90); c.fill();
    } else if (id === 'unwritten') {
      c.strokeStyle = 'rgba(120,90,40,.35)'; c.lineWidth = 4;
      for (let y = 60; y < 310; y += 36) { c.beginPath(); c.moveTo(24, y); c.lineTo(488, y); c.stroke(); }
      c.fillStyle = '#c8402a'; c.font = 'italic 700 46px Georgia, serif'; c.textAlign = 'center';
      c.fillText('Once upon', 128, 150); c.fillText('a ______', 384, 150);
    } else {
      c.fillStyle = '#f4f2ec'; c.font = '700 64px Georgia, serif'; c.textAlign = 'center';
      c.fillText('?', 256, 190);
      c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 6;
      for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(0, 40 + i * 50); c.lineTo(512, 60 + i * 50); c.stroke(); }
    }
    c.fillStyle = 'rgba(255,240,200,.18)'; c.fillRect(0, 0, 512, 320);
  });
}

// ---------- heroes ----------
/** A Quill-sword: a giant feather pen, color by tier. */
export function buildSword(tier: number) {
  const w = SWORDS[tier];
  const g = new THREE.Group();
  const vane = new THREE.Shape();
  vane.moveTo(0, 0); vane.quadraticCurveTo(0.14, 0.45, 0.03, 1.05); vane.quadraticCurveTo(-0.1, 0.5, 0, 0);
  const feather = mesh(new THREE.ExtrudeGeometry(vane, { depth: 0.015, bevelEnabled: false }), tier >= 3 ? glow(w.color, 0.5) : mat(w.color, 0.6), 0, 0.18, -0.008);
  g.add(feather);
  g.add(mesh(cyl(0.012, 0.018, 1.2, 6), mat('#e8dcc0'), 0, 0.6, 0));
  g.add(mesh(cone(0.03, 0.18, 8).rotateX(Math.PI), tier >= 2 ? mat('#f2c040', 0.3, 0.8) : mat('#2a2a3a', 0.3, 0.6), 0, -0.08, 0));
  if (tier >= 4) g.add(mesh(sph(0.05), glow('#ffffff', 2), 0, 1.1, 0));
  return g;
}

/** The ink wand you shoot with: a staff with a glowing ink bottle on top. */
export function buildWand(tier: number) {
  const w = SPLASHES[tier];
  const g = new THREE.Group();
  g.add(mesh(cyl(0.02, 0.025, 0.7, 6), mat('#6a4a2a'), 0, 0.2, 0));
  g.add(mesh(sph(0.075, 12, 10), glow(w.color, 0.9), 0, 0.6, 0));
  g.add(mesh(cyl(0.025, 0.03, 0.06, 8), mat('#f2c040', 0.3, 0.8), 0, 0.68, 0));
  return g;
}

/** A satchel, so every Inkwarden looks like they're on an adventure (like the heroes in the concept pictures). */
export function addSatchel(r: Rig) {
  addToTorso(r, mesh(box(0.26, 0.28, 0.12), mat('#7a5232', 0.8), 0, 0.3, -0.16));
  addToTorso(r, mesh(box(0.27, 0.06, 0.13), mat('#5a3a22', 0.8), 0, 0.42, -0.16));
  const strap = mesh(box(0.03, 0.6, 0.02), mat('#5a3a22'), 0, 0.32, 0.11);
  strap.rotation.z = 0.6;
  addToTorso(r, strap);
}

// ---------- Professor Quill ----------
export function buildOwl() {
  const g = new THREE.Group();
  const robe = mat('#3a4a7a', 0.8), feather = mat('#a88a64', 0.7), light = mat('#ecdcc0', 0.7), gold = mat('#f2b544', 0.3, 0.8);
  g.add(mesh(cone(0.75, 1.9, 20), robe, 0, 0.95, 0));
  g.add(mesh(cyl(0.76, 0.78, 0.08, 20), gold, 0, 0.06, 0));
  for (let i = 0; i < 5; i++) g.add(mesh(sph(0.04), gold, Math.sin(i * 1.3) * 0.3, 0.4 + i * 0.25, 0.42 - i * 0.05));
  const head = new THREE.Group();
  head.position.y = 2.05;
  g.add(head);
  head.add(mesh(sph(0.52, 20, 16).scale(1, 0.92, 0.9), feather));
  head.add(mesh(sph(0.42, 18, 14).scale(1, 0.85, 0.5), light, 0, -0.05, 0.25));
  eyes(head, 0.06, 0.38, 0.19, 0.15, '#c8841a');
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.TorusGeometry(0.17, 0.018, 6, 18), gold, s * 0.19, 0.06, 0.47));
    const tuft = mesh(cone(0.1, 0.32, 8), feather, s * 0.32, 0.45, 0);
    tuft.rotation.z = -s * 0.5;
    head.add(tuft);
  }
  head.add(mesh(cone(0.06, 0.16, 8).rotateX(Math.PI / 2 + 0.6), mat('#e8a03a'), 0, -0.1, 0.5));
  const wings: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(s * 0.55, 1.65, 0);
    w.add(mesh(sph(0.3, 12, 10).scale(0.45, 1.3, 0.7), feather, s * 0.08, -0.32, 0));
    g.add(w);
    wings.push(w);
  }
  // his staff with a lantern
  const staff = new THREE.Group();
  staff.position.set(0.75, 0, 0.3);
  staff.add(mesh(cyl(0.035, 0.04, 2.4, 8), mat('#5a3a22'), 0, 1.2, 0));
  staff.add(mesh(box(0.22, 0.26, 0.22), gold, 0, 2.5, 0));
  staff.add(noOutline(mesh(sph(0.1), glow('#ffd88a', 2.5), 0, 2.5, 0)));
  g.add(staff);
  return { g, head, wings };
}

// ---------- monsters ----------
export interface Monster { g: THREE.Group; parts: Record<string, THREE.Object3D>; rig?: Rig }

const INK = () => toon({ color: '#14141e', emissive: '#1a1a40', emissiveIntensity: 0.25 });

function blot(): Monster {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const ink = INK();
  body.add(mesh(sph(0.55, 20, 14).scale(1, 0.8, 1), ink, 0, 0.45, 0));
  for (let i = 0; i < 6; i++) { const a = i * 1.05; body.add(mesh(sph(0.16, 10, 8), ink, Math.sin(a) * 0.48, 0.12, Math.cos(a) * 0.48)); }
  body.add(mesh(sph(0.12, 10, 8).scale(1.4, 0.6, 1), glow('#4a5aff', 0.6), -0.18, 0.78, 0.25));
  eyes(body, 0.55, 0.42, 0.17, 0.12, '#14141e');
  return { g, parts: { body } };
}

function inkling(): Monster {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const ink = INK();
  body.add(mesh(sph(0.32, 16, 12).scale(1, 1.15, 1), ink, 0, 0.6, 0));
  for (const s of [-1, 1]) {
    const h = mesh(cone(0.06, 0.25, 8), mat('#5a3aa0'), s * 0.16, 0.95, 0);
    h.rotation.z = -s * 0.4;
    body.add(h);
    const wing = mesh(new THREE.CircleGeometry(0.32, 3), mat('#3a2a6a', 0.7, 0, { side: THREE.DoubleSide }), s * 0.38, 0.7, -0.1);
    wing.rotation.set(0, s * 0.6, s * 0.4);
    wing.name = s < 0 ? 'wl' : 'wr';
    body.add(wing);
  }
  eyes(body, 0.68, 0.26, 0.11, 0.08, '#ffcc22', '#ffeb80');
  body.add(mesh(cone(0.05, 0.4, 6).rotateX(-2.4), ink, 0, 0.35, -0.3));
  return { g, parts: { body, wl: body.getObjectByName('wl')!, wr: body.getObjectByName('wr')! } };
}

function cactus(scale = 1, boss = false): Monster {
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(scale);
  g.add(body);
  const green = mat('#4aa85a', 0.7), dark = mat('#2a7a3a', 0.7);
  body.add(mesh(new THREE.CapsuleGeometry(0.34, 0.95, 6, 14), green, 0, 0.85, 0));
  for (let i = 0; i < 6; i++) body.add(mesh(box(0.05, 1.1, 0.05), dark, Math.sin(i) * 0.34, 0.85, Math.cos(i) * 0.34));
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(s * 0.33, 0.95, 0);
    a.add(mesh(new THREE.CapsuleGeometry(0.12, 0.3, 4, 10).rotateZ(Math.PI / 2), green, s * 0.2, 0, 0));
    a.add(mesh(new THREE.CapsuleGeometry(0.12, 0.3, 4, 10), green, s * 0.38, 0.22, 0));
    body.add(a);
    arms.push(a);
  }
  // legs and boots
  for (const s of [-1, 1]) body.add(mesh(box(0.16, 0.18, 0.3), mat('#6a3a1a'), s * 0.15, 0.09, 0.05));
  // the cowboy hat
  const hat = new THREE.Group();
  hat.position.y = 1.62;
  hat.add(mesh(cyl(0.48, 0.48, 0.04, 20), mat(boss ? '#2a1a10' : '#7a4a22'), 0, 0, 0));
  hat.add(mesh(cyl(0.22, 0.27, 0.28, 16), mat(boss ? '#2a1a10' : '#7a4a22'), 0, 0.15, 0));
  hat.add(mesh(cyl(0.275, 0.275, 0.06, 16), mat(boss ? '#f2b544' : '#3a2010', 0.4, boss ? 0.8 : 0), 0, 0.05, 0));
  body.add(hat);
  // bandana and mean little eyes
  body.add(mesh(cone(0.3, 0.3, 4).rotateX(Math.PI).rotateY(Math.PI / 4), mat('#c8282a'), 0, 1.05, 0.2));
  body.add(mesh(box(0.3, 0.05, 0.02), mat('#14141e'), 0, 1.42, 0.33));
  eyes(body, 1.32, 0.3, 0.1, 0.06, '#14141e');
  if (boss) {
    body.add(mesh(sph(0.2), mat('#e8d8a0'), 0.45, 0.6, 0.15));
    for (let i = 0; i < 3; i++) body.add(mesh(new THREE.TorusGeometry(0.12, 0.03, 6, 12), mat('#f2b544', 0.3, 0.8), Math.sin(i * 2) * 0.2, 0.55 + i * 0.12, 0.33));
  } else body.add(mesh(sph(0.16).scale(1, 1.2, 1), mat('#d8c08a'), 0.5, 0.6, 0.1));
  return { g, parts: { body, al: arms[0], ar: arms[1] } };
}

function rustbot(): Monster {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const rust = mat('#b8683a', 0.6, 0.6), dark = mat('#5a3a2a', 0.6, 0.6);
  body.add(mesh(box(0.95, 0.9, 0.7), rust, 0, 1.15, 0));
  body.add(mesh(box(0.6, 0.5, 0.55), rust, 0, 1.85, 0));
  body.add(noOutline(mesh(sph(0.12), glow('#ff5a2a', 2), 0, 1.88, 0.28)));
  body.add(mesh(cyl(0.02, 0.02, 0.35, 6), dark, 0.18, 2.25, 0));
  body.add(mesh(sph(0.05), glow('#ffcc22'), 0.18, 2.43, 0));
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(s * 0.6, 1.45, 0);
    a.add(mesh(cyl(0.1, 0.1, 0.7, 8), dark, 0, -0.35, 0));
    a.add(mesh(box(0.25, 0.25, 0.25), rust, 0, -0.78, 0));
    body.add(a);
    arms.push(a);
    body.add(mesh(box(0.28, 0.7, 0.35), dark, s * 0.25, 0.35, 0));
  }
  return { g, parts: { body, al: arms[0], ar: arms[1] } };
}

function quadruped(furC: string, bellyC: string, eyeC: string, scale: number, kind: 'wolf' | 'dog'): Monster {
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(scale);
  g.add(body);
  const fur = mat(furC, 0.8), belly = mat(bellyC, 0.8);
  body.add(mesh(new THREE.CapsuleGeometry(0.28, 0.7, 6, 12).rotateX(Math.PI / 2), fur, 0, 0.72, 0));
  body.add(mesh(sph(0.22, 12, 10).scale(1, 0.8, 1.4), belly, 0, 0.62, 0.05));
  const head = new THREE.Group();
  head.position.set(0, 0.95, 0.55);
  head.add(mesh(sph(0.24, 14, 12), fur));
  head.add(mesh(box(0.2, 0.16, 0.3), belly, 0, -0.05, 0.22));
  head.add(mesh(sph(0.05), mat('#1a1a1a'), 0, 0.02, 0.38));
  eyes(head, 0.08, 0.17, 0.1, 0.055, eyeC);
  for (const s of [-1, 1]) { const e = mesh(cone(0.08, 0.2, 6), fur, s * 0.13, 0.25, -0.02); e.rotation.z = -s * 0.25; head.add(e); }
  body.add(head);
  const legs: THREE.Object3D[] = [];
  for (const [x, z] of [[-0.16, 0.35], [0.16, 0.35], [-0.16, -0.35], [0.16, -0.35]]) {
    const l = new THREE.Group();
    l.position.set(x, 0.62, z);
    l.add(mesh(cyl(0.07, 0.06, 0.6, 8), fur, 0, -0.3, 0));
    body.add(l);
    legs.push(l);
  }
  const tail = mesh(cone(0.1, 0.5, 8).rotateX(-2.2), fur, 0, 0.85, -0.55);
  body.add(tail);
  void kind;
  return { g, parts: { body, head, l0: legs[0], l1: legs[1], l2: legs[2], l3: legs[3], tail } };
}

const KNIGHT: Character = { ...DEFAULT_CHARACTER, skin: '#d8e4f0', hair: 'none', shirt: 'jacket', shirtColor: '#c8d4e4', pants: 'pants', pantsColor: '#8a9ab0', shoes: '#5a6a80', cape: 'long', capeColor: '#4a7ab8' };
function snowKnight(): Monster {
  const rig = bakeRig(stout(buildPerson(KNIGHT)));
  rig.root.scale.setScalar(1.15);
  const steel = mat('#dce6f2', 0.3, 0.8);
  rig.head.add(mesh(blockGeo(0.31, 0.29, 0.27, 0.05, 0.92), steel, 0, 0.14, 0));
  rig.head.add(mesh(box(0.2, 0.03, 0.04), mat('#1a2a4a'), 0, 0.14, 0.13));
  rig.head.add(noOutline(mesh(box(0.14, 0.02, 0.02), glow('#7ad8ff', 2), 0, 0.14, 0.15)));
  rig.head.add(mesh(cone(0.05, 0.22, 6), mat('#4a7ab8'), 0, 0.38, 0));
  rig.hand[1].add(mesh(box(0.05, 0.9, 0.02), glow('#a8e8ff', 0.4), 0, -0.4, 0.05));
  rig.hand[0].add(mesh(cyl(0.22, 0.22, 0.05, 6).rotateZ(Math.PI / 2), steel, -0.04, -0.05, 0));
  const g = new THREE.Group();
  rig.root.name = 'rigroot';
  g.add(rig.root);
  return { g, parts: {}, rig };
}

function snapvine(): Monster {
  const g = new THREE.Group();
  const leaf = mat('#3a9a3a', 0.7), stem = mat('#2a7a2a', 0.7);
  for (let i = 0; i < 5; i++) {
    const l = mesh(sph(0.4, 10, 8).scale(1, 0.15, 0.45), leaf, Math.sin(i * 1.26) * 0.5, 0.1, Math.cos(i * 1.26) * 0.5);
    l.rotation.y = i * 1.26;
    g.add(l);
  }
  const stalk = new THREE.Group();
  g.add(stalk);
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.15, 0.8, 0), new THREE.Vector3(-0.1, 1.5, 0.1), new THREE.Vector3(0, 1.9, 0.3)]);
  stalk.add(mesh(new THREE.TubeGeometry(curve, 16, 0.1, 8), stem));
  const head = new THREE.Group();
  head.position.set(0, 1.95, 0.35);
  stalk.add(head);
  const top = mesh(sph(0.42, 16, 10, ).scale(1, 0.55, 1), mat('#c83a6a', 0.6), 0, 0.12, 0);
  head.add(top);
  head.add(mesh(sph(0.36, 14, 10).scale(1, 0.4, 1), mat('#ffd0e0', 0.6), 0, 0.02, 0.02));
  const jaw = new THREE.Group();
  jaw.add(mesh(sph(0.4, 16, 10).scale(1, 0.4, 1), mat('#c83a6a', 0.6), 0, -0.08, 0));
  for (let i = 0; i < 7; i++) jaw.add(mesh(cone(0.04, 0.12, 5), mat('#ffffff'), Math.sin(i * 0.9 - 2.7) * 0.33, 0.02, Math.cos(i * 0.9 - 2.7) * 0.33));
  head.add(jaw);
  eyes(head, 0.34, 0.15, 0.15, 0.08, '#14141e');
  return { g, parts: { stalk, head, jaw } };
}

function raptor(): Monster {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const skin = mat('#6ab83a', 0.7), belly = mat('#e8e0a0', 0.7), leaf = mat('#2a8a3a', 0.7);
  body.add(mesh(sph(0.4, 16, 12).scale(0.8, 0.8, 1.3), skin, 0, 1.0, 0));
  body.add(mesh(sph(0.3, 12, 10).scale(0.8, 0.7, 1.2), belly, 0, 0.92, 0.12));
  const head = new THREE.Group();
  head.position.set(0, 1.45, 0.45);
  head.add(mesh(sph(0.22, 14, 12).scale(0.9, 0.85, 1.3), skin));
  head.add(mesh(box(0.2, 0.08, 0.2), belly, 0, -0.1, 0.18));
  eyes(head, 0.06, 0.15, 0.11, 0.06, '#c8281a', '#ffeb80');
  for (let i = 0; i < 4; i++) { const f = mesh(cone(0.08, 0.3, 4), leaf, 0, 0.18, -0.1 - i * 0.12); f.rotation.x = -0.6; head.add(f); }
  body.add(head);
  body.add(mesh(cone(0.18, 1.0, 10).rotateX(-1.9), skin, 0, 1.0, -0.8));
  const legs: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const l = new THREE.Group();
    l.position.set(s * 0.2, 0.9, 0);
    l.add(mesh(cyl(0.09, 0.06, 0.85, 8), skin, 0, -0.43, 0));
    l.add(mesh(box(0.14, 0.06, 0.25), belly, 0, -0.85, 0.08));
    body.add(l);
    legs.push(l);
  }
  return { g, parts: { body, head, l0: legs[0], l1: legs[1] } };
}

function shade(): Monster {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const pg = toon({ color: '#f4f0e4', map: paper() });
  body.add(mesh(cone(0.55, 1.8, 14, ), pg, 0, 0.9, 0));
  body.add(mesh(sph(0.38, 16, 12), pg, 0, 1.85, 0));
  body.add(mesh(sph(0.3, 16, 12).scale(1, 1.2, 0.4), INK(), 0, 1.85, 0.25));
  eyes(body, 1.9, 0.38, 0.11, 0.06, '#ffffff', '#ffffff');
  for (const s of [-1, 1]) { const arm = mesh(cone(0.12, 0.9, 8), pg, s * 0.55, 1.2, 0.1); arm.rotation.z = s * 2.4; body.add(arm); }
  return { g, parts: { body } };
}

// ---------- bosses ----------
function wyrm(): Monster {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const scale = mat('#8ac8f0', 0.5), belly = mat('#e0f4ff', 0.5), ice = glow('#bff0ff', 0.6);
  body.add(mesh(sph(1.3, 20, 16).scale(1, 0.85, 1.6), scale, 0, 2.2, 0));
  body.add(mesh(sph(1.0, 16, 12).scale(0.9, 0.7, 1.5), belly, 0, 1.95, 0.25));
  for (let i = 0; i < 6; i++) body.add(mesh(cone(0.22, 0.7, 6), ice, 0, 3.15 - i * 0.05, 1.2 - i * 0.55));
  const neck = new THREE.Group();
  neck.position.set(0, 2.8, 1.6);
  body.add(neck);
  neck.add(mesh(cyl(0.45, 0.6, 1.8, 12).rotateX(0.7), scale, 0, 0.6, 0.5));
  const head = new THREE.Group();
  head.position.set(0, 1.4, 1.3);
  neck.add(head);
  head.add(mesh(sph(0.6, 16, 12).scale(0.9, 0.75, 1.3), scale));
  head.add(mesh(box(0.6, 0.3, 0.8), belly, 0, -0.2, 0.55));
  eyes(head, 0.2, 0.55, 0.28, 0.13, '#1a5aa0', '#e8fcff');
  for (const s of [-1, 1]) { const h = mesh(cone(0.12, 0.9, 8), ice, s * 0.35, 0.55, -0.4); h.rotation.x = -0.9; head.add(h); }
  const wings: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(s * 1.0, 2.9, 0.2);
    const sh = new THREE.Shape();
    sh.moveTo(0, 0); sh.lineTo(3.2, 1.4); sh.lineTo(3.4, -0.4); sh.lineTo(2.3, -0.1); sh.lineTo(1.9, -1.1); sh.lineTo(1.0, -0.4); sh.lineTo(0.4, -1.0);
    const wm = mesh(new THREE.ShapeGeometry(sh), mat('#5a9ad8', 0.6, 0, { side: THREE.DoubleSide }));
    wm.scale.x = s;
    wm.rotation.x = -Math.PI / 2 + 0.3;
    w.add(wm);
    body.add(w);
    wings.push(w);
  }
  for (const [x, z] of [[-0.8, 1], [0.8, 1], [-0.8, -1], [0.8, -1]]) body.add(mesh(cyl(0.3, 0.25, 1.2, 10), scale, x, 0.6, z));
  body.add(mesh(cone(0.6, 3.5, 12).rotateX(-1.75), scale, 0, 1.9, -3.2));
  return { g, parts: { body, head, neck, wl: wings[0], wr: wings[1] } };
}

function mossjaw(): Monster {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const skin = mat('#5a7a4a', 0.8), shell = mat('#6a5a3a', 0.9), moss = mat('#4aa83a', 0.9), stone = mat('#8a8a7a', 0.9);
  body.add(mesh(sph(2.2, 20, 14).scale(1.1, 0.6, 1.3), shell, 0, 1.6, -0.3));
  body.add(mesh(sph(2.25, 20, 14, ).scale(1.1, 0.25, 1.32), moss, 0, 2.5, -0.3));
  for (let i = 0; i < 8; i++) body.add(mesh(box(0.6, 0.5, 0.6), stone, Math.sin(i * 0.8) * 1.5, 2.6, Math.cos(i * 0.8) * 1.7 - 0.3));
  for (let i = 0; i < 6; i++) { const f = mesh(cone(0.12, 0.6, 6), mat('#ff6fb4'), Math.sin(i * 1.1) * 1.2, 2.9, Math.cos(i * 1.1) * 1.3 - 0.4); body.add(f); }
  const head = new THREE.Group();
  head.position.set(0, 1.4, 2.4);
  body.add(head);
  head.add(mesh(box(1.4, 0.55, 1.6), skin, 0, 0.2, 0.5));
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.05, -0.2);
  jaw.add(mesh(box(1.3, 0.35, 1.6), skin, 0, -0.15, 0.7));
  for (let i = 0; i < 6; i++) jaw.add(mesh(cone(0.07, 0.2, 5), mat('#fffbe8'), -0.55 + i * 0.22, 0.1, 1.4));
  head.add(jaw);
  eyes(head, 0.62, 0.15, 0.4, 0.17, '#e8a01a', '#fff0a0');
  const legs: THREE.Object3D[] = [];
  for (const [x, z] of [[-1.6, 1.2], [1.6, 1.2], [-1.6, -1.6], [1.6, -1.6]]) { const l = mesh(cyl(0.45, 0.5, 1.4, 10), skin, x, 0.7, z); body.add(l); legs.push(l); }
  const tail = new THREE.Group();
  tail.position.set(0, 1.0, -2.8);
  tail.add(mesh(cone(0.7, 3.4, 10).rotateX(-1.45), skin, 0, 0, -1.6));
  body.add(tail);
  return { g, parts: { body, head, jaw, tail } };
}

/** The Blank: a giant made of pages and dripping ink, with a smooth white mask for a face. */
function blank(): Monster {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const pg = toon({ color: '#f4f0e4', map: paper(), side: THREE.DoubleSide });
  const ink = INK();
  // the body: lots of pages around an inky core
  body.add(mesh(sph(3.2, 20, 16).scale(1, 1.25, 0.8), ink, 0, 7.5, 0));
  for (let i = 0; i < 90; i++) {
    const a = i * 2.4, y = 3.5 + (i % 30) * 0.32 + Math.sin(i) * 0.5;
    const rr = 2.6 + Math.sin(i * 1.7) * 0.6 + (y > 9 ? -0.5 : 0);
    const p = mesh(new THREE.PlaneGeometry(1.3, 1.7), pg, Math.sin(a) * rr, y, Math.cos(a) * rr * 0.8);
    p.rotation.set(Math.sin(i) * 0.6, a, Math.cos(i * 1.3) * 0.5);
    body.add(p);
  }
  // drips
  for (let i = 0; i < 12; i++) { const a = i * 0.52; body.add(mesh(cone(0.25, 1.6, 8).rotateX(Math.PI), ink, Math.sin(a) * 2.6, 3.0 + Math.sin(i) * 0.5, Math.cos(a) * 2)); }
  // the mask
  const head = new THREE.Group();
  head.position.set(0, 12, 0.6);
  body.add(head);
  head.add(mesh(sph(1.6, 20, 16).scale(1, 1.25, 0.9), ink));
  head.add(mesh(sph(1.3, 20, 16).scale(0.85, 1.25, 0.55), toon({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.15 }), 0, -0.1, 0.9));
  const eyeL = noOutline(mesh(sph(0.16), glow('#14141e', 0), -0.35, 0.2, 1.62));
  const eyeR = noOutline(mesh(sph(0.16), glow('#14141e', 0), 0.35, 0.2, 1.62));
  head.add(eyeL, eyeR);
  const hands: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 3.2, 9.5, 0.4);
    arm.add(mesh(cyl(0.7, 0.9, 5, 12), ink, s * 1.4, -1.6, 0.6).rotateZ(s * 0.9));
    const hand = new THREE.Group();
    hand.position.set(s * 3.4, -3.3, 1.6);
    hand.add(mesh(sph(1.0, 14, 10).scale(1.2, 0.8, 1.2), ink));
    for (let f = 0; f < 4; f++) hand.add(mesh(new THREE.CapsuleGeometry(0.22, 1.0, 4, 8), ink, -0.6 + f * 0.4, -0.7, 0.6).rotateX(0.5));
    arm.add(hand);
    body.add(arm);
    hands.push(arm);
  }
  return { g, parts: { body, head, hl: hands[0], hr: hands[1] } };
}

/** A paper cocoon with someone stuck inside. */
function cocoon(): Monster {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const pg = toon({ color: '#f4f0e4', map: paper(), side: THREE.DoubleSide });
  body.add(mesh(sph(0.75, 18, 14).scale(1, 1.6, 1), pg, 0, 1.2, 0));
  for (let i = 0; i < 14; i++) {
    const p = mesh(new THREE.PlaneGeometry(0.7, 0.5), pg, Math.sin(i * 2.2) * 0.72, 0.4 + i * 0.12, Math.cos(i * 2.2) * 0.72);
    p.rotation.set(0.3, i * 2.2, Math.sin(i) * 0.4);
    body.add(p);
  }
  for (let i = 0; i < 4; i++) body.add(mesh(new THREE.TorusGeometry(0.72 - Math.abs(i - 1.5) * 0.12, 0.05, 6, 20).rotateX(Math.PI / 2), INK(), 0, 0.6 + i * 0.4, 0));
  const shield = noOutline(mesh(sph(1.6, 20, 14), toon({ color: '#14141e', transparent: true, opacity: 0.35, emissive: '#3a2a8a', emissiveIntensity: 0.6, depthWrite: false }), 0, 1.2, 0));
  shield.castShadow = false;
  g.add(shield);
  return { g, parts: { body, shield } };
}

export function buildMonster(k: number): Monster {
  const m = monster(k);
  for (const [n, o] of Object.entries(m.parts)) o.name = n;
  return m;
}

function monster(k: number): Monster {
  switch (k) {
    case 0: return blot();
    case 1: return inkling();
    case 2: return cactus();
    case 3: return rustbot();
    case 4: return quadruped('#eef4ff', '#c8dcf0', '#3a8ae8', 1.15, 'wolf');
    case 5: return snowKnight();
    case 6: return snapvine();
    case 7: return raptor();
    case 8: return shade();
    case 20: return cactus(2.6, true);
    case 21: return wyrm();
    case 22: return mossjaw();
    case 23: return blank();
    case 30: return cocoon();
    default: return pageMonster(k) ?? blot();
  }
}

// ---------- story folk ----------
const PEOPLE: Record<string, Character> = {
  dot: { ...DEFAULT_CHARACTER, skin: '#f2c9a0', hair: 'long', hairColor: '#a86b2d', shirt: 'jacket', shirtColor: '#c8743a', pants: 'pants', pantsColor: '#3a4a7a', shoes: '#5a3618', hat: 'cowboy', hatColor: '#8a5a2b', necklace: 'scarf' },
  aldous: { ...DEFAULT_CHARACTER, skin: '#f6d7b8', hair: 'short', hairColor: '#d8d8d8', shirt: 'suit', shirtColor: '#b8c0d0', pants: 'pants', pantsColor: '#9aa3ad', shoes: '#3a3f4a', cape: 'long', capeColor: '#c62828' },
  wren: { ...DEFAULT_CHARACTER, skin: '#c68a5a', hair: 'curly', hairColor: '#2a1a10', shirt: 'suit', shirtColor: '#8ac0f0', pants: 'skirt', pantsColor: '#3c7be0', shoes: '#ffffff', hat: 'crown', hatColor: '#f0c43a', cape: 'long', capeColor: '#ffffff', necklace: 'pearls' },
  juniper: { ...DEFAULT_CHARACTER, skin: '#f2c9a0', hair: 'wavy', hairColor: '#2a1a10', shirt: 'hoodie', shirtColor: '#8a5ad8', pants: 'skirt', pantsColor: '#3a2a5a', shoes: '#3a2a5a', necklace: 'medal' },
  tilly: { ...DEFAULT_CHARACTER, skin: '#f6d7b8', hair: 'curly', hairColor: '#ff6fb4', shirt: 'tee', shirtColor: '#ffffff', pants: 'overalls', pantsColor: '#ff6fb4', shoes: '#c8283a', necklace: 'scarf' },
  gus: { ...DEFAULT_CHARACTER, skin: '#e0a878', hair: 'afro', hairColor: '#5a3618', shirt: 'tank', shirtColor: '#6a8a4a', pants: 'overalls', pantsColor: '#8a5a2b', shoes: '#3a3f4a' },
  page: { ...DEFAULT_CHARACTER, skin: '#f4f0e4', hair: 'spiky', hairColor: '#e4e0d6', shirt: 'tee', shirtColor: '#ffffff', pants: 'shorts', pantsColor: '#e4e0d6', shoes: '#14141e', necklace: 'scarf' },
};

function robotFriend() {
  const g = new THREE.Group();
  const white = mat('#eef0f4', 0.4, 0.5), gold = mat('#f2b544', 0.3, 0.8);
  g.add(mesh(sph(0.42, 18, 14).scale(1, 1.1, 0.9), white, 0, 0.8, 0));
  g.add(mesh(sph(0.36, 18, 14), white, 0, 1.45, 0));
  g.add(mesh(sph(0.27, 16, 12).scale(1.1, 0.7, 0.5), mat('#1a2a3a', 0.2), 0, 1.45, 0.2));
  for (const s of [-1, 1]) {
    g.add(noOutline(mesh(sph(0.06), glow('#5ad8ff', 2), s * 0.1, 1.48, 0.33)));
    g.add(mesh(cyl(0.08, 0.08, 0.4, 8), gold, s * 0.42, 0.85, 0));
    g.add(mesh(cyl(0.1, 0.12, 0.35, 8), gold, s * 0.18, 0.2, 0));
  }
  // a watering can
  g.add(mesh(cyl(0.16, 0.18, 0.3, 12), mat('#4a8a5a', 0.4, 0.6), 0.55, 0.65, 0.15));
  g.add(mesh(cyl(0.03, 0.03, 0.35, 6).rotateZ(-1.0), mat('#4a8a5a', 0.4, 0.6), 0.75, 0.72, 0.15));
  return g;
}

function bunny() {
  const g = new THREE.Group();
  const fur = mat('#e8d0b0', 0.8), pink = mat('#ffb0c0', 0.8), white = mat('#ffffff', 0.7);
  g.add(mesh(sph(0.36, 16, 12).scale(1, 1.15, 0.95), fur, 0, 0.55, 0));
  g.add(mesh(sph(0.3, 14, 10).scale(1, 1.2, 0.5), white, 0, 0.5, 0.14));
  g.add(mesh(sph(0.3, 16, 12), fur, 0, 1.15, 0));
  eyes(g, 1.2, 0.24, 0.11, 0.06, '#3a2010');
  g.add(mesh(sph(0.045), pink, 0, 1.1, 0.29));
  for (const s of [-1, 1]) {
    const e = new THREE.Group();
    e.position.set(s * 0.12, 1.38, 0);
    e.rotation.z = -s * 0.15;
    e.add(mesh(new THREE.CapsuleGeometry(0.07, 0.38, 4, 8), fur, 0, 0.22, 0));
    e.add(mesh(new THREE.CapsuleGeometry(0.035, 0.3, 4, 8), pink, 0, 0.22, 0.04));
    g.add(e);
  }
  // chef's hat and apron
  g.add(mesh(cyl(0.18, 0.16, 0.22, 14), white, 0, 1.5, -0.08));
  g.add(mesh(sph(0.22, 14, 10).scale(1, 0.7, 1), white, 0, 1.66, -0.08));
  g.add(mesh(cyl(0.08, 0.08, 0.5, 8), mat('#8a5a2b'), 0.35, 0.65, 0.2));
  return g;
}

function mermaid() {
  const g = new THREE.Group();
  const look = { ...DEFAULT_CHARACTER, skin: '#f2c9a0', hair: 'long', hairColor: '#2fbfb0', shirt: 'tank', shirtColor: '#9a5ae0', pants: 'shorts', pantsColor: '#2fbfb0', shoes: '#2fbfb0' } as Character;
  const rig = bakeRig(chibify(buildPerson(look)));
  rig.leg[0].visible = rig.leg[1].visible = false;
  g.add(rig.root);
  const tail = new THREE.Group();
  tail.position.y = 0.42; // at her (short, round) hips
  tail.scale.set(1.3, 0.5, 1.3);
  const scale = mat('#2fbfb0', 0.4), fin = mat('#5ae8d8', 0.4, 0, { side: THREE.DoubleSide });
  tail.add(mesh(cone(0.2, 1.0, 14).rotateX(Math.PI), scale, 0, -0.45, 0));
  const f = mesh(new THREE.CircleGeometry(0.35, 3), fin, 0, -1.0, 0.0);
  f.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  tail.add(f);
  g.add(tail);
  return g;
}

function dragonPup() {
  const g = new THREE.Group();
  const red = mat('#e8603a', 0.6), belly = mat('#ffd08a', 0.6);
  g.add(mesh(sph(0.3, 14, 12).scale(1, 0.9, 1.2), red, 0, 0.45, 0));
  g.add(mesh(sph(0.2, 12, 10).scale(1, 0.9, 1), belly, 0, 0.4, 0.15));
  g.add(mesh(sph(0.24, 14, 12), red, 0, 0.82, 0.22));
  eyes(g, 0.88, 0.4, 0.09, 0.06, '#3a1a0a');
  for (const s of [-1, 1]) {
    const w = mesh(new THREE.CircleGeometry(0.28, 3), mat('#ff8a5a', 0.6, 0, { side: THREE.DoubleSide }), s * 0.3, 0.65, -0.05);
    w.rotation.set(0, s * 0.8, s * 0.6);
    g.add(w);
    g.add(mesh(cone(0.04, 0.14, 6), belly, s * 0.1, 1.05, 0.15));
  }
  g.add(mesh(cone(0.1, 0.5, 8).rotateX(-2), red, 0, 0.35, -0.45));
  return g;
}

/** Someone who lives in Hearthpage (or is stuck in a cocoon). */
export function buildFolk(who: string): THREE.Group {
  if (who === 'bolt') return robotFriend();
  if (who === 'brindle') return bunny();
  if (who === 'marina') return mermaid();
  if (who === 'cinder') return dragonPup();
  const page = pageFolk(who);
  if (page) return page;
  const look = PEOPLE[who] ?? DEFAULT_CHARACTER;
  const rig = bakeRig(chibify(buildPerson(look)));
  const g = new THREE.Group();
  g.add(rig.root);
  if (who === 'juniper') {
    rig.head.add(mesh(cyl(0.26, 0.26, 0.02, 18), mat('#3a2a5a'), 0, 0.22, 0));
    const tip = mesh(cone(0.13, 0.42, 14), mat('#3a2a5a'), 0, 0.43, -0.03);
    tip.rotation.x = -0.25;
    rig.head.add(tip);
    rig.hand[0].add(mesh(box(0.3, 0.12, 0.06), mat('#a8743a'), 0.1, -0.05, 0.1));
  }
  if (who === 'aldous') {
    const dog = quadruped('#c8843a', '#ffffff', '#3a2010', 0.6, 'dog');
    dog.g.position.set(0.8, 0, 0.3);
    g.add(dog.g);
    rig.hand[1].add(mesh(box(0.04, 0.8, 0.02), mat('#dce6f2', 0.3, 0.8), 0, -0.4, 0.03));
  }
  if (who === 'gus') rig.root.scale.setScalar(2.6);
  if (who === 'page') rig.root.scale.setScalar(0.7);
  return g;
}

// ---------- the clockwork steed ----------
export function buildSteed(kind: 'horse' | 'duck' | 'dragon' = 'horse') {
  const g = new THREE.Group();
  const legs: THREE.Group[] = [];
  const head = new THREE.Group();
  if (kind === 'duck') {
    // a giant rubber duck that waddles
    const yel = mat('#ffd23a', 0.3), orange = mat('#ff8a1a', 0.4);
    g.add(mesh(sph(0.62, 18, 14).scale(1, 0.78, 1.25), yel, 0, 1.0, 0));
    g.add(mesh(cone(0.3, 0.45, 10).rotateX(-2.2), yel, 0, 1.25, -0.8));
    for (const s of [-1, 1]) g.add(mesh(sph(0.3, 12, 10).scale(0.4, 0.7, 1.1), yel, s * 0.58, 1.05, -0.05));
    head.position.set(0, 1.62, 0.55);
    head.add(mesh(sph(0.36, 16, 12), yel, 0, 0.12, 0));
    head.add(mesh(box(0.36, 0.1, 0.34).translate(0, 0, 0.12), orange, 0, 0.04, 0.3));
    for (const s of [-1, 1]) head.add(noOutline(mesh(sph(0.06), mat('#1a1a2a'), s * 0.17, 0.24, 0.28)));
    g.add(head);
    for (const x of [-0.25, 0.25]) {
      for (const z of [0.15, -0.15]) {
        const l = new THREE.Group();
        l.position.set(x, 0.6, z);
        l.add(mesh(cyl(0.06, 0.06, 0.5, 6), orange, 0, -0.3, 0));
        l.add(mesh(box(0.26, 0.05, 0.3), orange, 0, -0.56, 0.06));
        g.add(l);
        legs.push(l);
      }
    }
    return { g, legs, head };
  }
  if (kind === 'dragon') {
    // a baby dragon with flappy wings
    const grn = mat('#4ac86a', 0.4), belly = mat('#ffe08a', 0.4), horn = mat('#fff4d8', 0.3);
    g.add(mesh(new THREE.CapsuleGeometry(0.42, 1.0, 6, 14).rotateX(Math.PI / 2), grn, 0, 1.05, 0));
    g.add(mesh(sph(0.36, 14, 10).scale(0.9, 0.7, 1.4), belly, 0, 0.88, 0.05));
    g.add(mesh(cone(0.22, 1.3, 10).rotateX(-1.9), grn, 0, 1.0, -1.1));
    for (const z of [-0.3, 0.1, 0.5]) g.add(mesh(cone(0.08, 0.22, 6), mat('#ff7a4a'), 0, 1.5, z));
    for (const s of [-1, 1]) {
      const w = new THREE.Group();
      w.position.set(s * 0.35, 1.35, 0);
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.lineTo(s * 1.1, 0.4); sh.lineTo(s * 0.9, -0.1); sh.lineTo(s * 0.6, 0.05); sh.lineTo(s * 0.4, -0.2); sh.lineTo(0, -0.1);
      w.add(mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), toon({ color: '#3aa85a', side: THREE.DoubleSide })));
      w.name = 'wing';
      g.add(w);
    }
    head.position.set(0, 1.55, 0.8);
    head.add(mesh(cyl(0.2, 0.26, 0.5, 10).rotateX(0.6), grn, 0, -0.05, -0.1));
    head.add(mesh(box(0.38, 0.32, 0.55), grn, 0, 0.25, 0.2));
    head.add(mesh(box(0.3, 0.14, 0.3), belly, 0, 0.12, 0.42));
    for (const s of [-1, 1]) { head.add(noOutline(mesh(sph(0.06), mat('#1a1a2a'), s * 0.15, 0.36, 0.42))); head.add(mesh(cone(0.06, 0.26, 6).rotateX(-0.5), horn, s * 0.12, 0.5, 0.0)); }
    g.add(head);
    for (const [x, z] of [[-0.24, 0.45], [0.24, 0.45], [-0.24, -0.45], [0.24, -0.45]]) {
      const l = new THREE.Group();
      l.position.set(x, 0.9, z);
      l.add(mesh(cyl(0.12, 0.1, 0.8, 8), grn, 0, -0.4, 0));
      l.add(mesh(box(0.22, 0.1, 0.28), belly, 0, -0.85, 0.05));
      g.add(l);
      legs.push(l);
    }
    return { g, legs, head };
  }
  const white = mat('#eef0f4', 0.35, 0.6), dark = mat('#3a3f4a', 0.4, 0.6), blue = glow('#4ad8ff', 1.8);
  g.add(mesh(new THREE.CapsuleGeometry(0.36, 1.0, 6, 14).rotateX(Math.PI / 2), white, 0, 1.05, 0));
  g.add(noOutline(mesh(cyl(0.1, 0.1, 0.72, 12).rotateZ(Math.PI / 2), blue, 0, 1.05, 0)));
  head.position.set(0, 1.5, 0.75);
  head.add(mesh(cyl(0.16, 0.22, 0.6, 10).rotateX(0.6), white, 0, 0, 0));
  head.add(mesh(box(0.24, 0.24, 0.55), white, 0, 0.28, 0.25));
  for (const s of [-1, 1]) { head.add(noOutline(mesh(sph(0.05), blue, s * 0.13, 0.33, 0.35))); head.add(mesh(cone(0.05, 0.16, 6), white, s * 0.08, 0.48, 0.05)); }
  head.add(mesh(box(0.06, 0.12, 0.5), dark, 0, 0.42, -0.05));
  g.add(head);
  for (const [x, z] of [[-0.2, 0.5], [0.2, 0.5], [-0.2, -0.5], [0.2, -0.5]]) {
    const l = new THREE.Group();
    l.position.set(x, 0.95, z);
    l.add(mesh(cyl(0.08, 0.07, 0.5, 8), white, 0, -0.25, 0));
    l.add(mesh(sph(0.08), dark, 0, -0.5, 0));
    l.add(mesh(cyl(0.06, 0.08, 0.42, 8), white, 0, -0.72, 0));
    l.add(mesh(cyl(0.1, 0.1, 0.08, 8), dark, 0, -0.93, 0));
    g.add(l);
    legs.push(l);
  }
  g.add(mesh(cone(0.08, 0.5, 8).rotateX(-2.4), dark, 0, 1.15, -0.75));
  g.add(mesh(box(0.5, 0.06, 0.5), mat('#8a3a2a'), 0, 1.42, -0.05));
  return { g, legs, head };
}

// ---------- pickups ----------
export function buildPickup(k: number) {
  const g = new THREE.Group();
  if (k === 0) {
    g.add(noOutline(mesh(sph(0.18, 12, 10).scale(1, 1.2, 1), glow('#4a7aff', 1.4))));
    g.add(noOutline(mesh(cone(0.12, 0.2, 10), glow('#4a7aff', 1.4), 0, 0.22, 0)));
  } else if (k === 1) {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.25); sh.bezierCurveTo(-0.4, 0, -0.25, 0.3, 0, 0.12); sh.bezierCurveTo(0.25, 0.3, 0.4, 0, 0, -0.25);
    g.add(noOutline(mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false }).translate(0, 0, -0.04), glow('#ff4a6a', 1))));
  } else {
    const gold = k === 3;
    g.add(noOutline(mesh(new THREE.PlaneGeometry(0.55, 0.72), toon({ color: gold ? '#ffd23a' : '#ffffff', map: paper(), emissive: gold ? '#ffb020' : '#fff4c0', emissiveIntensity: gold ? 1 : 0.6, side: THREE.DoubleSide }))));
  }
  return g;
}

// ---------- garden plots ----------
export function buildPlot() {
  const g = new THREE.Group();
  g.add(mesh(box(2.2, 0.25, 2.2), mat('#7a5232'), 0, 0.12, 0));
  g.add(mesh(box(1.9, 0.06, 1.9), mat('#4a2e1a'), 0, 0.26, 0));
  return g;
}
export function buildFlower(color: string, stage: number) {
  const g = new THREE.Group();
  const s = [0.35, 0.7, 1][stage] ?? 1;
  for (let i = 0; i < 5; i++) {
    const f = new THREE.Group();
    f.position.set(Math.sin(i * 1.3) * 0.55, 0.28, Math.cos(i * 1.3) * 0.55);
    f.add(mesh(cyl(0.02, 0.025, 0.5 * s, 6), mat('#3a8a3a'), 0, 0.25 * s, 0));
    if (stage >= 1) f.add(mesh(sph(0.1, 8, 6).scale(1, 0.3, 1.6), mat('#4aa83a'), 0.08, 0.2 * s, 0));
    if (stage >= 2) {
      for (let p = 0; p < 5; p++) f.add(mesh(sph(0.08, 8, 6), mat(color, 0.6), Math.sin(p * 1.26) * 0.09, 0.52, Math.cos(p * 1.26) * 0.09));
      f.add(mesh(sph(0.06, 8, 6), mat('#ffd23a'), 0, 0.54, 0));
    }
    g.add(f);
  }
  return g;
}
export const FLOWER_COLORS = FLOWERS;
