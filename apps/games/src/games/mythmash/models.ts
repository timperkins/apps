// Mythmash Academy's 3D models: students in school robes with their class gear, the teachers, Vesper and her
// shadows, the stone guardians and the Jade Colossus, the beasts, and every piece of scenery. Built from simple
// shapes with toon shading and dark outlines (the same look as Battle and Zombie Invasion), with painted canvas
// textures for stone, grass, wood and banners.
import * as THREE from 'three';
import type { Character } from '../../hub/character';
import { DEFAULT_CHARACTER } from '../../hub/character';
import { bakeRig, blockGeo, buildPerson, chibify, mat, stout, toon, type Rig } from '../zombie-invasion/models';
import { CLASSES, ROBES, type BeastId } from './data';

export { mat, toon };

export function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}
const glow = (color: string, intensity = 1.4) => toon({ color, emissive: color, emissiveIntensity: intensity });
const basic = (color: string, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });

export const glowMat = glow, basicMat = basic;

// ---------- painted textures ----------
const texCache = new Map<string, THREE.Texture>();
function paint(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, repeat = true) {
  let t = texCache.get(key);
  if (t) return t;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!, w, h);
  t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}
function speckle(c: CanvasRenderingContext2D, w: number, h: number, cols: string[], n: number, s = 3) {
  for (let i = 0; i < n; i++) { c.fillStyle = cols[i % cols.length]; c.globalAlpha = 0.25 + Math.random() * 0.35; c.fillRect(Math.random() * w, Math.random() * h, s * Math.random() + 1, s * Math.random() + 1); }
  c.globalAlpha = 1;
}
function bricks(base: string, line: string, spots: string[], rows = 4, cols = 3) {
  return (c: CanvasRenderingContext2D, w: number, h: number) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    speckle(c, w, h, spots, 900);
    c.strokeStyle = line; c.lineWidth = 3;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      c.beginPath(); c.moveTo(0, r * rh); c.lineTo(w, r * rh); c.stroke();
      const off = r % 2 ? w / cols / 2 : 0;
      for (let k = 0; k <= cols; k++) { c.beginPath(); c.moveTo(off + (k * w) / cols, r * rh); c.lineTo(off + (k * w) / cols, (r + 1) * rh); c.stroke(); }
    }
  };
}
export const TEX = {
  stone: () => paint('stone', 256, 256, bricks('#b8b2a6', 'rgba(70,60,50,.45)', ['#9a948a', '#d0cabe', '#8a857c'])),
  plaza: () => paint('plaza', 256, 256, (c, w, h) => {
    c.fillStyle = '#d8cdb8'; c.fillRect(0, 0, w, h);
    speckle(c, w, h, ['#c4b89f', '#e6dcc8', '#b8ab92'], 1200);
    c.strokeStyle = 'rgba(110,95,70,.35)'; c.lineWidth = 3;
    for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(0, (i * h) / 4); c.lineTo(w, (i * h) / 4); c.stroke(); c.beginPath(); c.moveTo((i * w) / 4, 0); c.lineTo((i * w) / 4, h); c.stroke(); }
  }),
  grass: () => paint('grass', 256, 256, (c, w, h) => {
    c.fillStyle = '#6dbb4a'; c.fillRect(0, 0, w, h);
    speckle(c, w, h, ['#5aa43c', '#86d05a', '#4e9434', '#9ad86a'], 2600, 4);
  }),
  jungle: () => paint('jungle', 256, 256, (c, w, h) => {
    c.fillStyle = '#4f9a3a'; c.fillRect(0, 0, w, h);
    speckle(c, w, h, ['#3c8030', '#6ab84a', '#2f6a28', '#7a9a3a'], 2800, 5);
  }),
  wood: () => paint('wood', 256, 256, (c, w, h) => {
    c.fillStyle = '#a0703f'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#8e6034' : '#a87a48'; c.fillRect(0, (i * h) / 8, w, h / 8 - 2);
      c.fillStyle = 'rgba(60,35,15,.5)'; c.fillRect(0, ((i + 1) * h) / 8 - 2, w, 2);
    }
    speckle(c, w, h, ['#6a4422', '#b88a58'], 500, 6);
  }),
  jade: () => paint('jade', 256, 256, bricks('#5aa89a', 'rgba(20,60,50,.5)', ['#4a9488', '#7ac4b2', '#3a7c70', '#8ab070'], 3, 2)),
  ember: () => paint('ember', 256, 256, (c, w, h) => {
    bricks('#5c5a68', 'rgba(16,12,20,.7)', ['#4c4a58', '#706e7e', '#3e3a48'], 3, 2)(c, w, h);
    // a few cracks still glow
    c.strokeStyle = '#d8642a'; c.lineWidth = 2;
    for (let i = 0; i < 5; i++) { let x = Math.random() * w, y = Math.random() * h; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (Math.random() - 0.5) * 50; y += (Math.random() - 0.5) * 50; c.lineTo(x, y); } c.stroke(); }
  }),
  wall: () => paint('wall', 256, 256, bricks('#e8dcc4', 'rgba(110,90,60,.4)', ['#d6c8ac', '#f2e8d4'], 6, 3)),
  course: () => paint('course', 128, 128, (c, w, h) => {
    c.fillStyle = '#4a8cff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffffff'; for (let i = 0; i < 4; i++) c.fillRect(0, (i * h) / 4, w, 6);
    c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(0, 0, w / 2, h);
  }),
  gold: () => paint('gold', 128, 128, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#ffe27a'); g.addColorStop(0.5, '#f0b030'); g.addColorStop(1, '#ffe27a');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  }),
  rock: () => paint('rock', 256, 256, (c, w, h) => {
    c.fillStyle = '#8a7a6a'; c.fillRect(0, 0, w, h);
    speckle(c, w, h, ['#6e6054', '#a49280', '#5a4e44', '#b8a490'], 2400, 8);
    c.strokeStyle = 'rgba(50,40,30,.35)'; c.lineWidth = 2;
    for (let i = 0; i < 14; i++) { c.beginPath(); const y = Math.random() * h; c.moveTo(0, y); c.bezierCurveTo(w / 3, y + 20 - Math.random() * 40, (w * 2) / 3, y + 20 - Math.random() * 40, w, y); c.stroke(); }
  }),
  water: () => paint('water', 64, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#bfefff'); g.addColorStop(1, '#5ac0f0');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 30; i++) c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 20 + Math.random() * 40);
  }),
};
const texMat = (t: THREE.Texture, color = '#ffffff', extra: THREE.MeshToonMaterialParameters = {}) => toon({ color, map: t, ...extra });
const MATS: Record<string, THREE.Material> = {};
export function kindMat(k: string): THREE.Material {
  if (!MATS[k]) {
    const make: Record<string, () => THREE.Material> = {
      stone: () => texMat(TEX.stone()), plaza: () => texMat(TEX.plaza()), grass: () => texMat(TEX.grass()), jungle: () => texMat(TEX.jungle()),
      wood: () => texMat(TEX.wood()), jade: () => texMat(TEX.jade()), ember: () => texMat(TEX.ember()), wall: () => texMat(TEX.wall()), course: () => texMat(TEX.course()),
      gold: () => texMat(TEX.gold(), '#ffffff', { emissive: '#5a3a00', emissiveIntensity: 0.3 }), rock: () => texMat(TEX.rock()),
      door: () => texMat(TEX.jade(), '#7a9a90'), pad: () => glow('#ff4aa8', 0.8), pillar: () => texMat(TEX.jade()),
    };
    MATS[k] = make[k]?.() ?? texMat(TEX.stone());
  }
  return MATS[k];
}

/** A box with its texture in meters, so big and small boxes look the same. */
export function texBox(w: number, h: number, d: number, m: THREE.Material, scale = 4) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute, pos = geo.attributes.position as THREE.BufferAttribute, nor = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    if (Math.abs(nor.getY(i)) > 0.5) uv.setXY(i, px / scale, pz / scale);
    else if (Math.abs(nor.getX(i)) > 0.5) uv.setXY(i, pz / scale, py / scale);
    else uv.setXY(i, px / scale, py / scale);
  }
  return new THREE.Mesh(geo, m);
}

// ---------- floating islands ----------
/** An island: a flat top (grass, stone or jungle) on a rocky cone that hangs underneath. */
export function buildIsland(r: number, top: string, depth = r * 0.85, seed = 1) {
  const g = new THREE.Group();
  const topGeo = new THREE.CylinderGeometry(r, r * 0.97, 1.2, Math.max(24, Math.round(r * 3)), 1);
  const uv = topGeo.attributes.uv as THREE.BufferAttribute, pos = topGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 6, pos.getZ(i) / 6);
  const sideM = kindMat('rock');
  const topM = kindMat(top);
  const topMesh = new THREE.Mesh(topGeo, [sideM, topM, sideM]);
  topMesh.position.y = -0.6;
  topMesh.receiveShadow = true;
  g.add(topMesh);
  const cone = new THREE.ConeGeometry(r * 0.97, depth, Math.max(16, Math.round(r * 2)), 6).rotateX(Math.PI);
  const cp = cone.attributes.position as THREE.BufferAttribute;
  let s = seed * 9301;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < cp.count; i++) {
    const y = cp.getY(i);
    if (y > depth / 2 - 0.01) continue;
    const k = 1 + (rnd() - 0.5) * 0.35;
    cp.setX(i, cp.getX(i) * k); cp.setZ(i, cp.getZ(i) * k); cp.setY(i, y + (rnd() - 0.5) * depth * 0.08);
  }
  cone.computeVertexNormals();
  const cuv = cone.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < cuv.count; i++) cuv.setXY(i, cuv.getX(i) * r / 3, cuv.getY(i) * depth / 6);
  const under = mesh(cone, sideM, 0, -1.2 - depth / 2, 0);
  g.add(under);
  // a few hanging roots and rocks
  for (let i = 0; i < Math.round(r / 2); i++) {
    const a = rnd() * Math.PI * 2, rr = r * (0.3 + rnd() * 0.6);
    const rock = mesh(new THREE.DodecahedronGeometry(0.6 + rnd() * r * 0.08, 0), sideM, Math.sin(a) * rr, -1.5 - rnd() * depth * 0.5, Math.cos(a) * rr);
    g.add(rock);
  }
  return g;
}

// ---------- people ----------
export interface Student { rig: Rig; gear: THREE.Group; cls: number }

/** Class gear: what's in each hand (and on the back). */
function buildGear(cls: number, rig: Rig) {
  const g = new THREE.Group();
  const id = CLASSES[cls]?.id ?? 'knight';
  const metal = mat('#d8dde4', 0.3, 0.9), dark = mat('#3a2a1e', 0.8), gold = mat('#f0c040', 0.3, 0.9), col = mat(CLASSES[cls].color, 0.6);
  const right = new THREE.Group(), left = new THREE.Group();
  right.name = 'gearR'; left.name = 'gearL';
  const forward = (o: THREE.Object3D) => { o.rotation.x = Math.PI / 2; return o; };
  if (id === 'knight') {
    const sw = new THREE.Group();
    sw.add(mesh(new THREE.BoxGeometry(0.06, 0.78, 0.018), metal, 0, 0.5, 0));
    sw.add(mesh(new THREE.ConeGeometry(0.035, 0.1, 4).scale(1, 1, 0.3), metal, 0, 0.94, 0));
    sw.add(mesh(new THREE.BoxGeometry(0.22, 0.04, 0.05), gold, 0, 0.1, 0));
    sw.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8), dark, 0, 0.0, 0));
    right.add(forward(sw));
    const sh = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.05, 6).rotateZ(Math.PI / 2), col, -0.08, -0.1, 0);
    sh.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12).rotateZ(Math.PI / 2), gold, -0.02, 0, 0));
    sh.add(mesh(new THREE.TorusGeometry(0.25, 0.018, 6, 6).rotateY(Math.PI / 2).rotateX(Math.PI / 6), gold));
    rig.elbow[0].add(sh);
  } else if (id === 'racer') {
    for (const side of [right, left]) {
      const d = new THREE.Group();
      d.add(mesh(new THREE.BoxGeometry(0.04, 0.32, 0.012), metal, 0, 0.22, 0));
      d.add(mesh(new THREE.BoxGeometry(0.1, 0.03, 0.04), gold, 0, 0.06, 0));
      side.add(forward(d));
    }
    // lightning goggles
    rig.head.add(mesh(blockGeo(0.294, 0.026, 0.258, 0.008), col, 0, 0.2, 0));
  } else if (id === 'tamer') {
    const whip = new THREE.Group();
    whip.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 8), dark, 0, 0.05, 0));
    const coil = mesh(new THREE.TorusGeometry(0.1, 0.012, 6, 16), mat('#8a5a2b', 0.8), 0.05, -0.05, 0);
    coil.rotation.y = Math.PI / 2;
    whip.add(coil);
    right.add(whip);
    // a feather on the hat band
    rig.head.add(mesh(new THREE.ConeGeometry(0.02, 0.18, 6).rotateZ(-0.5), col, 0.1, 0.25, -0.04));
  } else if (id === 'builder') {
    const hm = new THREE.Group();
    hm.add(mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.6, 8), mat('#a0703f', 0.8), 0, 0.3, 0));
    hm.add(mesh(new THREE.BoxGeometry(0.26, 0.13, 0.13), mat('#7a828c', 0.4, 0.8), 0, 0.62, 0));
    hm.add(mesh(new THREE.BoxGeometry(0.06, 0.15, 0.15), gold, 0.13, 0.62, 0));
    right.add(forward(hm));
    // a hard hat
    rig.head.add(mesh(blockGeo(0.31, 0.12, 0.275, 0.04, 0.88), mat('#ffb020', 0.5), 0, 0.25, 0));
  } else if (id === 'mage') {
    const st = new THREE.Group();
    st.add(mesh(new THREE.CylinderGeometry(0.022, 0.028, 1.5, 8), mat('#5a3a22', 0.8), 0, 0.1, 0));
    st.add(mesh(new THREE.TorusGeometry(0.08, 0.014, 6, 14), gold, 0, 0.92, 0));
    const orb = mesh(new THREE.IcosahedronGeometry(0.075, 1), glow('#c08aff', 2), 0, 0.92, 0);
    orb.name = 'orb';
    st.add(orb);
    right.add(st);
    // a pointed hat
    const hat = mesh(new THREE.ConeGeometry(0.14, 0.34, 16), col, 0, 0.36, -0.02);
    hat.rotation.x = -0.15;
    rig.head.add(hat);
    rig.head.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.015, 20), col, 0, 0.21, 0));
  } else if (id === 'inventor') {
    const gun = new THREE.Group();
    gun.add(mesh(new THREE.BoxGeometry(0.09, 0.12, 0.26), mat('#b07a3a', 0.4, 0.7), 0, 0.05, 0.06));
    gun.add(mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.22, 10).rotateX(Math.PI / 2), mat('#8a929c', 0.3, 0.9), 0, 0.08, 0.27));
    gun.add(mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 12), glow('#4ae8e0', 1.6), 0, 0.08, 0.36));
    gun.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10), glow('#4ae8e0', 1.6), 0, 0.14, 0.02));
    right.add(gun);
    // goggles
    for (const s of [-1, 1]) rig.head.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 12).rotateX(Math.PI / 2), mat('#b07a3a', 0.4, 0.7), 0.055 * s, 0.205, 0.142));
  } else if (id === 'bard') {
    const lute = new THREE.Group();
    lute.add(mesh(new THREE.SphereGeometry(0.16, 16, 12).scale(1, 1.2, 0.45), mat('#c8843a', 0.6), 0, 0, 0));
    lute.add(mesh(new THREE.BoxGeometry(0.05, 0.42, 0.03), dark, 0, 0.32, 0));
    lute.add(mesh(new THREE.CircleGeometry(0.04, 12), mat('#2a1a10'), 0, 0.03, 0.075));
    lute.position.set(0.05, 0.3, -0.16);
    lute.rotation.z = 0.6;
    rig.torso.add(lute);
    right.add(mesh(new THREE.OctahedronGeometry(0.05), glow('#ff7ad0', 1.8), 0, 0.02, 0.06));
    // feathered cap
    rig.head.add(mesh(blockGeo(0.31, 0.08, 0.27, 0.03, 0.9), col, 0, 0.265, 0));
    rig.head.add(mesh(new THREE.ConeGeometry(0.018, 0.2, 6).rotateZ(-0.9), mat('#ffffff'), 0.12, 0.26, 0));
  } else if (id === 'ranger') {
    const bow = new THREE.Group();
    const arc = mesh(new THREE.TorusGeometry(0.42, 0.018, 6, 20, Math.PI * 0.9), mat('#7a4a22', 0.7), 0, 0, 0);
    arc.rotation.z = Math.PI / 2 - Math.PI * 0.45;
    bow.add(arc);
    bow.add(mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.84, 4), mat('#f4f0e0'), 0.06, 0, 0));
    bow.rotation.y = Math.PI / 2;
    left.add(bow);
    // quiver and hood
    const q = mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.45, 10), mat('#6a4422', 0.8), 0.08, 0.32, -0.15);
    q.rotation.z = -0.4;
    for (let i = 0; i < 4; i++) q.add(mesh(new THREE.ConeGeometry(0.015, 0.06, 4), mat('#e8e0d0'), (i - 1.5) * 0.02, 0.26, 0));
    rig.torso.add(q);
    rig.head.add(mesh(blockGeo(0.31, 0.27, 0.22, 0.045, 0.92), mat('#3e6a2a', 0.85), 0, 0.155, -0.035));
  }
  rig.hand[1].add(right);
  rig.hand[0].add(left);
  g.add(right, left);
  return g;
}

/** A school robe: a cloak down the back, a mantle in the class color over the shoulders and a gold crest. */
function addRobe(rig: Rig, robe: string, trim: string) {
  const rm = mat(robe, 0.85, 0, { side: THREE.DoubleSide });
  const cloak = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 1.05, 18, 3, true, Math.PI * 0.62, Math.PI * 0.76).translate(0, -0.52, 0), rm);
  cloak.position.set(0, 0.6, -0.02);
  cloak.rotation.x = 0.08;
  cloak.castShadow = true;
  rig.torso.add(cloak);
  const tm = mat(trim, 0.6, 0, { side: THREE.DoubleSide });
  const mantle = mesh(new THREE.CylinderGeometry(0.15, 0.25, 0.17, 20, 1, true).scale(1, 1, 0.72), tm, 0, 0.52, 0);
  rig.torso.add(mantle);
  rig.torso.add(mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 24).rotateX(Math.PI / 2).scale(1.22, 1, 0.72), mat('#f0c040', 0.3, 0.8), 0, 0.44, 0));
  rig.torso.add(mesh(new THREE.CircleGeometry(0.035, 6), mat('#f0c040', 0.3, 0.8), 0.07, 0.4, 0.118));
  // robe panels over the hips so it reads as a robe from the front too
  for (const s of [-1, 1]) {
    const panel = mesh(new THREE.PlaneGeometry(0.15, 0.4).translate(0, -0.2, 0), rm, 0.12 * s, 0.05, 0.08);
    panel.rotation.set(0.1, s * 0.35, 0);
    rig.torso.add(panel);
  }
}

export function buildStudent(look: Character, cls: number, robe: number): Student {
  const rig = buildPerson(look, { helmet: ['builder', 'mage', 'bard', 'ranger'].includes(CLASSES[cls]?.id) }); // these classes wear their own hats
  addRobe(rig, ROBES[robe % ROBES.length], CLASSES[cls]?.color ?? '#4a8cff');
  const gear = buildGear(cls, rig);
  bakeRig(chibify(rig));
  return { rig, gear, cls };
}

// ---------- the teachers and other folk ----------
const look = (o: Partial<Character>): Character => ({ ...DEFAULT_CHARACTER, ...o });
export const NPC_LOOKS: Record<string, { c: Character; robe: string; trim: string; extra?: (r: Rig) => void; name: string; scale?: number }> = {
  orrin: {
    name: 'Headmaster Orrin', robe: '#3a2a6a', trim: '#f0c040',
    c: look({ skin: '#f2c9a0', hair: 'long', hairColor: '#e8e8e8', shirt: 'suit', shirtColor: '#4a3a8a', pants: 'pants', pantsColor: '#2a2050', shoes: '#2a2050' }),
    extra: (r) => {
      r.head.add(mesh(new THREE.ConeGeometry(0.09, 0.28, 12).rotateX(Math.PI), mat('#ececec', 0.9), 0, -0.04, 0.07)); // beard
      const hat = mesh(new THREE.ConeGeometry(0.15, 0.42, 16), mat('#3a2a6a', 0.7), 0, 0.42, -0.03);
      hat.rotation.x = -0.25;
      r.head.add(hat);
      r.head.add(mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.015, 20), mat('#3a2a6a', 0.7), 0, 0.22, 0));
      for (let i = 0; i < 4; i++) r.head.add(mesh(new THREE.OctahedronGeometry(0.02), glow('#ffe27a', 1.4), Math.sin(i * 1.6) * 0.1, 0.32 + i * 0.05, 0.08 - i * 0.02));
      const st = new THREE.Group();
      st.add(mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.7, 8), mat('#6a4422', 0.8), 0, 0.15, 0));
      st.add(mesh(new THREE.OctahedronGeometry(0.09), glow('#7ad8ff', 1.6), 0, 1.05, 0));
      r.hand[1].add(st);
    },
  },
  hale: {
    name: 'Professor Hale', robe: '#2a3a5a', trim: '#a96bff',
    c: look({ skin: '#e0a878', hair: 'short', hairColor: '#2a1a10', shirt: 'jacket', shirtColor: '#3a4a6a', pants: 'pants', pantsColor: '#2a3040', glasses: 'round' }),
    extra: (r) => { r.hand[0].add(mesh(new THREE.BoxGeometry(0.16, 0.22, 0.05), mat('#6a2a3a', 0.7), 0, 0, 0.04)); },
  },
  wren: {
    name: 'Ms. Wren', robe: '#2f5a32', trim: '#3fcf6a',
    c: look({ skin: '#c68a5a', hair: 'ponytail', hairColor: '#a86b2d', shirt: 'tee', shirtColor: '#7a9a3a', pants: 'overalls', pantsColor: '#5a6a3a', shoes: '#5a3618' }),
    extra: (r) => { r.head.add(mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.015, 20), mat('#c8a060', 0.8), 0, 0.22, 0)); r.head.add(mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.09, 16), mat('#c8a060', 0.8), 0, 0.27, 0)); },
  },
  pim: {
    name: 'Dr. Pim', robe: '#2a4a4a', trim: '#2fd0c8',
    c: look({ skin: '#f6d7b8', hair: 'curly', hairColor: '#e0443c', shirt: 'tee', shirtColor: '#e8e8e8', pants: 'pants', pantsColor: '#3a3f4a' }),
    extra: (r) => { for (const s of [-1, 1]) r.head.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.035, 12).rotateX(Math.PI / 2), glow('#4ae8e0', 0.8), 0.063 * s, 0.116, 0.115)); },
    scale: 0.88,
  },
  // Vesper, back home after Year Two
  vesper: {
    name: 'Vesper', robe: '#4a2a5a', trim: '#ff7ad0',
    c: look({ skin: '#e8d0d8', hair: 'long', hairColor: '#f0f0ff', shirt: 'jacket', shirtColor: '#5a3a6a', pants: 'pants', pantsColor: '#2a2038' }),
    extra: (r) => { r.hand[0].add(mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.09, 12), mat('#f2e8d8', 0.6), 0, 0, 0.05)); },
  },
  bellamy: {
    name: 'Captain Bellamy', robe: '#5a2a1a', trim: '#f0c040',
    c: look({ skin: '#9a6440', hair: 'short', hairColor: '#d8d8d8', shirt: 'jacket', shirtColor: '#8a2a20', pants: 'pants', pantsColor: '#2a2030', hat: 'pirate', hatColor: '#2a2030' }),
  },
  zephyra: {
    name: 'Coach Zephyra', robe: '#5a4a10', trim: '#ffcf3a',
    c: look({ skin: '#6b4428', hair: 'afro', hairColor: '#2a1a10', shirt: 'hoodie', shirtColor: '#ffcf3a', pants: 'shorts', pantsColor: '#2a2a30', shoes: '#ffffff' }),
    extra: (r) => { r.torso.add(mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 12), mat('#c0c0c0', 0.3, 0.9), 0, 0.42, 0.13)); },
  },
};

export function buildNpc(id: string) {
  const d = NPC_LOOKS[id] ?? NPC_LOOKS.orrin;
  const rig = buildPerson(d.c);
  addRobe(rig, d.robe, d.trim);
  d.extra?.(rig);
  bakeRig(chibify(rig));
  if (d.scale) rig.root.scale.setScalar(d.scale);
  return rig;
}

export function buildVesper() {
  const rig = buildPerson(look({ skin: '#e8d0d8', hair: 'long', hairColor: '#f0f0ff', shirt: 'jacket', shirtColor: '#2a1a3a', pants: 'pants', pantsColor: '#1a1024', shoes: '#1a1024', cape: 'long', capeColor: '#4a1a5a' }));
  addRobe(rig, '#2a0f3a', '#ff4ad0');
  for (const s of [-1, 1]) rig.head.add(mesh(new THREE.SphereGeometry(0.02, 8, 8), glow('#ff6ae0', 3), 0.063 * s, 0.116, 0.115));
  const st = new THREE.Group();
  st.add(mesh(new THREE.CylinderGeometry(0.022, 0.03, 1.6, 6), mat('#1a1024', 0.6), 0, 0.15, 0));
  const star = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    if (i === 2) continue; // the broken point
    const p = mesh(new THREE.ConeGeometry(0.04, 0.16, 4), glow('#ff4ad0', 2.2), 0, 0, 0);
    p.position.set(Math.sin((i / 5) * Math.PI * 2) * 0.08, Math.cos((i / 5) * Math.PI * 2) * 0.08, 0);
    p.rotation.z = -(i / 5) * Math.PI * 2;
    star.add(p);
  }
  star.position.y = 1.0;
  star.name = 'star';
  st.add(star);
  rig.hand[1].add(st);
  // a crown of broken shards
  for (let i = 0; i < 5; i++) {
    const sh = mesh(new THREE.ConeGeometry(0.02, 0.09 + (i % 2) * 0.05, 4), glow('#b04aff', 1.6), Math.sin(i * 1.25 - 2.5) * 0.1, 0.25, Math.cos(i * 1.25 - 2.5) * 0.1 - 0.02);
    rig.head.add(sh);
  }
  bakeRig(stout(rig));
  const aura = new THREE.Mesh(new THREE.SphereGeometry(1.1, 18, 12), basic('#8a2aff', 0.14));
  aura.position.y = 1.0;
  aura.name = 'aura';
  rig.root.add(aura);
  rig.root.scale.setScalar(1.12);
  return rig;
}

export function buildShadowKnight() {
  const rig = buildPerson(look({ skin: '#2a2438', hair: 'none', shirt: 'suit', shirtColor: '#1e1a2a', pants: 'pants', pantsColor: '#16121e', shoes: '#0e0c14' }));
  const armor = mat('#2e2840', 0.4, 0.7);
  rig.head.add(mesh(blockGeo(0.31, 0.3, 0.27, 0.05, 0.92), armor, 0, 0.14, 0));
  rig.head.add(mesh(new THREE.BoxGeometry(0.12, 0.02, 0.02), glow('#c050ff', 3), 0, 0.14, 0.138));
  rig.head.add(mesh(new THREE.ConeGeometry(0.03, 0.18, 6), glow('#8a2aff', 1.2), 0, 0.32, -0.02));
  for (const s of [-1, 1]) rig.torso.add(mesh(new THREE.SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, 0, 1.6), armor, 0.2 * s, 0.53, 0));
  rig.torso.add(mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.35, 16).scale(1.2, 1, 0.75), armor, 0, 0.35, 0));
  const sw = new THREE.Group();
  sw.add(mesh(new THREE.BoxGeometry(0.08, 0.95, 0.02), glow('#6a2aaa', 0.8), 0, 0.55, 0));
  sw.add(mesh(new THREE.BoxGeometry(0.26, 0.05, 0.05), armor, 0, 0.08, 0));
  sw.rotation.x = Math.PI / 2;
  rig.hand[1].add(sw);
  bakeRig(stout(rig));
  rig.root.scale.setScalar(1.18);
  return rig;
}

// ---------- monsters (simple jointed groups) ----------
export interface Monster { root: THREE.Group; body: THREE.Group; arms: THREE.Group[]; legs: THREE.Group[]; head: THREE.Group; extra: THREE.Object3D[]; kind: string }

function golem(scale: number, crystal: string, moss: boolean): Monster {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const st = kindMat('jade');
  const rock = mat('#8aa89a', 0.9);
  const eyeM = glow(crystal, 2.4);
  body.position.y = 1.15;
  body.add(mesh(texBox(1.2, 1.1, 0.8, st, 1.5).geometry, st, 0, 0.3, 0));
  body.add(mesh(new THREE.BoxGeometry(1.0, 0.5, 0.7), rock, 0, -0.35, 0));
  // glowing cracks
  body.add(mesh(new THREE.BoxGeometry(0.06, 0.6, 0.02), eyeM, 0.18, 0.35, 0.41));
  body.add(mesh(new THREE.BoxGeometry(0.3, 0.05, 0.02), eyeM, 0.05, 0.62, 0.41));
  const head = new THREE.Group();
  head.position.y = 1.05;
  head.add(mesh(texBox(0.62, 0.55, 0.6, st, 1.5).geometry, st, 0, 0, 0));
  for (const s of [-1, 1]) head.add(mesh(new THREE.BoxGeometry(0.13, 0.08, 0.04), eyeM, 0.15 * s, 0.04, 0.31));
  head.add(mesh(new THREE.BoxGeometry(0.66, 0.1, 0.64), rock, 0, 0.3, 0));
  body.add(head);
  const arms: THREE.Group[] = [], legs: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(0.78 * s, 0.6, 0);
    a.add(mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), st, 0, 0, 0));
    a.add(mesh(new THREE.BoxGeometry(0.36, 0.7, 0.36), rock, 0, -0.5, 0));
    a.add(mesh(new THREE.BoxGeometry(0.5, 0.45, 0.5), st, 0, -1.0, 0.05));
    body.add(a);
    arms.push(a);
    const l = new THREE.Group();
    l.position.set(0.32 * s, -0.6, 0);
    l.add(mesh(new THREE.BoxGeometry(0.42, 0.55, 0.45), st, 0, -0.3, 0));
    body.add(l);
    legs.push(l);
  }
  const extra: THREE.Object3D[] = [];
  if (moss) {
    const mm = mat('#4f9a3a', 0.9);
    body.add(mesh(new THREE.BoxGeometry(1.24, 0.12, 0.84), mm, 0, 0.86, 0));
    for (const s of [-1, 1]) arms[(s + 1) / 2].add(mesh(new THREE.BoxGeometry(0.46, 0.1, 0.46), mm, 0, 0.24, 0));
    // jade crystals on the shoulders and head
    const cm = glow(crystal, 1.2);
    for (let i = 0; i < 5; i++) {
      const c = mesh(new THREE.OctahedronGeometry(0.16 + (i % 2) * 0.08).scale(0.6, 1.6, 0.6), cm, (i - 2) * 0.22, 0.55 + (i % 2) * 0.1, -0.1);
      c.rotation.z = (i - 2) * 0.2;
      head.add(c);
      extra.push(c);
    }
  }
  root.scale.setScalar(scale);
  return { root, body, arms, legs, head, extra, kind: 'golem' };
}

export function buildGuardian() { return golem(1, '#7affd0', false); }
export function buildColossus() { return golem(2.9, '#5affc0', true); }

export function buildThornling(): Monster {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.5;
  root.add(body);
  const g = mat('#5aa83a', 0.8);
  body.add(mesh(new THREE.SphereGeometry(0.42, 16, 12), g));
  const spike = mat('#8a6a2a', 0.7);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, b = (i % 3) * 0.5 - 0.3;
    const c = mesh(new THREE.ConeGeometry(0.06, 0.26, 6), spike, Math.cos(a) * Math.cos(b) * 0.4, Math.sin(b) * 0.4 + 0.05, Math.sin(a) * Math.cos(b) * 0.4);
    c.lookAt(c.position.clone().multiplyScalar(3));
    c.rotateX(Math.PI / 2);
    body.add(c);
  }
  const head = new THREE.Group();
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.1, 10, 8), mat('#ffffff', 0.3), 0.14 * s, 0.1, 0.34));
    head.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), mat('#1a1a1a', 0.3), 0.14 * s, 0.1, 0.43));
  }
  head.add(mesh(new THREE.TorusGeometry(0.07, 0.015, 6, 10, Math.PI), mat('#2a1a10'), 0, -0.04, 0.4));
  body.add(head);
  const legs: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const l = new THREE.Group();
    l.position.set(0.18 * s, -0.3, 0);
    l.add(mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.25, 6), mat('#3a7a28'), 0, -0.1, 0));
    body.add(l);
    legs.push(l);
  }
  return { root, body, arms: [], legs, head, extra: [], kind: 'thornling' };
}

export function buildShade(): Monster {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.2;
  root.add(body);
  const cloak = toon({ color: '#2a1a3e', transparent: true, opacity: 0.92 });
  const c = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.5, 16, 4, true), cloak);
  c.position.y = 0.85;
  const pos = c.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) < -0.6) pos.setY(i, pos.getY(i) - Math.random() * 0.35); // ragged hem
  c.geometry.computeVertexNormals();
  body.add(c);
  const head = new THREE.Group();
  head.position.y = 1.65;
  head.add(mesh(new THREE.SphereGeometry(0.28, 16, 12).scale(1, 1.1, 1), cloak));
  head.add(mesh(new THREE.SphereGeometry(0.22, 14, 10).scale(1, 1.05, 0.6), basic('#06040a'), 0, -0.02, 0.12));
  for (const s of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(0.045, 8, 6).scale(1.3, 0.8, 1), glow('#d060ff', 3), 0.09 * s, 0.0, 0.25));
  body.add(head);
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(0.36 * s, 1.3, 0.05);
    const sl = mesh(new THREE.ConeGeometry(0.12, 0.6, 8, 1, true), cloak, 0, -0.25, 0);
    a.add(sl);
    a.add(mesh(new THREE.SphereGeometry(0.06, 8, 6), glow('#8a3aff', 1.2), 0, -0.55, 0));
    body.add(a);
    arms.push(a);
  }
  const wisp = mesh(new THREE.SphereGeometry(0.5, 12, 8).scale(1, 0.3, 1), basic('#5a2a8a', 0.35), 0, 0.15, 0);
  body.add(wisp);
  return { root, body, arms, legs: [], head, extra: [wisp], kind: 'shade' };
}

// ---------- beasts ----------
export interface BeastModel { root: THREE.Group; body: THREE.Group; legs: THREE.Group[]; wings: THREE.Group[]; tail: THREE.Object3D | null; head: THREE.Group }

export function buildBeast(id: BeastId): BeastModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const legs: THREE.Group[] = [], wings: THREE.Group[] = [];
  let tail: THREE.Object3D | null = null;
  const head = new THREE.Group();
  const eyes = (h: THREE.Group, x: number, y: number, z: number, r = 0.05) => {
    for (const s of [-1, 1]) {
      h.add(mesh(new THREE.SphereGeometry(r, 10, 8), mat('#ffffff', 0.3), x * s, y, z));
      h.add(mesh(new THREE.SphereGeometry(r * 0.55, 8, 6), mat('#1a1208', 0.2), x * s, y, z + r * 0.6));
    }
  };
  const leg4 = (m: THREE.Material, w: number, l: number, h: number, r: number) => {
    for (const [x, z] of [[-w, l], [w, l], [-w, -l], [w, -l]]) {
      const g = new THREE.Group();
      g.position.set(x, h, z);
      g.add(mesh(new THREE.CylinderGeometry(r, r * 0.8, h, 8), m, 0, -h / 2, 0));
      body.add(g);
      legs.push(g);
    }
  };
  if (id === 'fox') {
    const fur = mat('#f0782a', 0.8), white = mat('#fff4e8', 0.8);
    body.add(mesh(new THREE.CapsuleGeometry(0.2, 0.42, 6, 12).rotateX(Math.PI / 2), fur, 0, 0.42, 0));
    body.add(mesh(new THREE.SphereGeometry(0.16, 10, 8).scale(1, 0.8, 1.2), white, 0, 0.36, 0.2));
    head.position.set(0, 0.62, 0.38);
    head.add(mesh(new THREE.SphereGeometry(0.17, 14, 12), fur));
    head.add(mesh(new THREE.ConeGeometry(0.09, 0.2, 10).rotateX(Math.PI / 2), white, 0, -0.03, 0.18));
    head.add(mesh(new THREE.SphereGeometry(0.03, 8, 6), mat('#1a1208'), 0, -0.02, 0.28));
    for (const s of [-1, 1]) head.add(mesh(new THREE.ConeGeometry(0.06, 0.16, 4), fur, 0.09 * s, 0.17, -0.02));
    eyes(head, 0.07, 0.04, 0.13, 0.035);
    leg4(mat('#3a2014', 0.8), 0.11, 0.2, 0.3, 0.045);
    const t = new THREE.Group();
    t.position.set(0, 0.48, -0.32);
    t.add(mesh(new THREE.CapsuleGeometry(0.11, 0.35, 6, 10).rotateX(-Math.PI / 3), fur, 0, 0.1, -0.15));
    t.add(mesh(new THREE.ConeGeometry(0.1, 0.25, 10).rotateX(-Math.PI / 3), glow('#ffd040', 2), 0, 0.28, -0.32));
    body.add(t);
    tail = t;
  } else if (id === 'turtle') {
    const skin = mat('#7ac46a', 0.8);
    body.add(mesh(new THREE.SphereGeometry(0.42, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1.15), mat('#4a7a3a', 0.8), 0, 0.22, 0));
    body.add(mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.08, 18).scale(1, 1, 1.15), mat('#c8b070', 0.8), 0, 0.22, 0));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; body.add(mesh(new THREE.CircleGeometry(0.09, 6).rotateX(-Math.PI / 2 + 0.6), mat('#6a9a4a', 0.8), Math.sin(a) * 0.22, 0.47, Math.cos(a) * 0.26)); }
    // a tiny garden on its shell
    body.add(mesh(new THREE.ConeGeometry(0.06, 0.2, 6), mat('#3a8a2a'), 0.05, 0.62, 0));
    body.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), glow('#ff7ab0', 0.8), -0.08, 0.57, 0.08));
    head.position.set(0, 0.3, 0.5);
    head.add(mesh(new THREE.SphereGeometry(0.15, 12, 10).scale(1, 0.9, 1.15), skin));
    eyes(head, 0.07, 0.05, 0.12, 0.035);
    leg4(skin, 0.28, 0.28, 0.18, 0.08);
  } else if (id === 'owl') {
    const f = mat('#6a5aa8', 0.8), belly = mat('#d8ccf0', 0.8);
    body.add(mesh(new THREE.SphereGeometry(0.24, 14, 12).scale(1, 1.15, 0.95), f, 0, 0.3, 0));
    body.add(mesh(new THREE.SphereGeometry(0.18, 12, 10).scale(1, 1.1, 0.6), belly, 0, 0.27, 0.1));
    head.position.set(0, 0.6, 0.02);
    head.add(mesh(new THREE.SphereGeometry(0.19, 14, 12), f));
    for (const s of [-1, 1]) {
      head.add(mesh(new THREE.CircleGeometry(0.075, 14), belly, 0.075 * s, 0.02, 0.17));
      head.add(mesh(new THREE.SphereGeometry(0.04, 8, 6), glow('#ffd040', 1.2), 0.075 * s, 0.02, 0.18));
      head.add(mesh(new THREE.ConeGeometry(0.04, 0.12, 4), f, 0.12 * s, 0.18, 0));
    }
    head.add(mesh(new THREE.ConeGeometry(0.03, 0.07, 6).rotateX(Math.PI / 2 + 0.4), mat('#f0b040'), 0, -0.04, 0.2));
    for (let i = 0; i < 5; i++) head.add(mesh(new THREE.OctahedronGeometry(0.018), glow('#ffffff', 2), Math.sin(i * 2.5) * 0.15, 0.05 + Math.cos(i * 2.5) * 0.1, -0.12));
    for (const s of [-1, 1]) {
      const wg = new THREE.Group();
      wg.position.set(0.22 * s, 0.4, 0);
      wg.add(mesh(new THREE.SphereGeometry(0.2, 10, 8).scale(0.25, 1, 0.7), f, 0.04 * s, -0.12, 0));
      body.add(wg);
      wings.push(wg);
    }
  } else {
    // the Skyclaw Griffin: eagle front, lion back, big blue-white wings
    const wF = mat('#f4f0ea', 0.8), bF = mat('#3a6ac8', 0.7), lion = mat('#d8b070', 0.8);
    body.add(mesh(new THREE.CapsuleGeometry(0.32, 0.7, 6, 14).rotateX(Math.PI / 2), lion, 0, 0.75, -0.1));
    body.add(mesh(new THREE.SphereGeometry(0.38, 14, 12).scale(1, 1.05, 1.1), wF, 0, 0.88, 0.32));
    head.position.set(0, 1.28, 0.62);
    head.add(mesh(new THREE.SphereGeometry(0.25, 14, 12).scale(0.9, 1, 1.1), wF));
    head.add(mesh(new THREE.ConeGeometry(0.09, 0.28, 10).rotateX(Math.PI / 2 + 0.5), mat('#f0b030', 0.5), 0, -0.06, 0.28));
    for (const s of [-1, 1]) head.add(mesh(new THREE.ConeGeometry(0.05, 0.22, 4).rotateX(-0.8), bF, 0.1 * s, 0.18, -0.12));
    eyes(head, 0.1, 0.06, 0.16, 0.045);
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      g.position.set(i % 2 ? 0.2 : -0.2, 0.55, i < 2 ? 0.42 : -0.5);
      g.add(mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.55, 8), i < 2 ? wF : lion, 0, -0.27, 0));
      g.add(mesh(new THREE.SphereGeometry(0.08, 8, 6), i < 2 ? mat('#f0b030') : lion, 0, -0.55, 0.04));
      body.add(g);
      legs.push(g);
    }
    for (const s of [-1, 1]) {
      const wg = new THREE.Group();
      wg.position.set(0.3 * s, 1.05, 0.15);
      const wing = new THREE.Group();
      for (let i = 0; i < 4; i++) wing.add(mesh(new THREE.BoxGeometry(0.9 - i * 0.12, 0.04, 0.32).translate((0.45 - i * 0.06) * s, 0, -i * 0.22), i % 2 ? bF : wF, 0, -i * 0.02, 0));
      wing.rotation.z = s * 0.25;
      wg.add(wing);
      body.add(wg);
      wings.push(wg);
    }
    const t = mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.7, 6).rotateX(-1), lion, 0, 0.9, -0.85);
    t.add(mesh(new THREE.SphereGeometry(0.08, 8, 6), bF, 0, 0.36, 0));
    body.add(t);
    tail = t;
  }
  body.add(head);
  return { root, body, legs, wings, tail, head };
}

// ---------- scenery ----------
export function bannerTex(color: string, icon: string) {
  return paint(`banner-${color}-${icon}`, 128, 256, (c, w, h) => {
    c.fillStyle = color; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, 0, 10, h); c.fillRect(w - 10, 0, 10, h);
    c.fillStyle = '#f0c040'; c.fillRect(0, 0, w, 12); c.fillRect(0, h - 40, w, 6);
    c.beginPath(); c.moveTo(0, h - 30); c.lineTo(w / 2, h); c.lineTo(w, h - 30); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    c.font = '64px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(icon, w / 2, h * 0.42);
  }, false);
}

export function buildTower(cls: number) {
  const g = new THREE.Group();
  const c = CLASSES[cls];
  const st = kindMat('wall');
  const body = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.7, 16, 28, 1), st);
  const uv = body.geometry.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 7, uv.getY(i) * 4);
  body.position.y = 8;
  body.castShadow = body.receiveShadow = true;
  g.add(body);
  // battlements and roof in the class color
  g.add(mesh(new THREE.CylinderGeometry(4.9, 4.9, 1, 28), st, 0, 16.4, 0));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.add(mesh(new THREE.BoxGeometry(1, 0.9, 0.7), st, Math.sin(a) * 4.6, 17.3, Math.cos(a) * 4.6)); }
  const roofM = mat(c.color, 0.6);
  g.add(mesh(new THREE.ConeGeometry(4.4, 8, 28), roofM, 0, 21, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), mat('#f0c040', 0.3, 0.9), 0, 26, 0));
  g.add(mesh(new THREE.OctahedronGeometry(0.45), glow(c.color, 1.8), 0, 27.5, 0));
  // a little turret on the side
  g.add(mesh(new THREE.CylinderGeometry(1.2, 1.2, 5, 16), st, 3.6, 14, -1.5));
  g.add(mesh(new THREE.ConeGeometry(1.5, 3, 16), roofM, 3.6, 18, -1.5));
  // glowing windows, a door facing the courtyard, and a banner
  const win = glow('#ffd88a', 0.9);
  for (let k = 0; k < 3; k++) for (let i = -1; i <= 1; i++) {
    const a = Math.PI + i * 0.9;
    const w = mesh(new THREE.PlaneGeometry(0.7, 1.3), win, Math.sin(a) * 4.42, 6 + k * 3.6, Math.cos(a) * 4.42);
    w.rotation.y = a;
    w.position.multiplyScalar(1);
    g.add(w);
  }
  const door = new THREE.Group();
  door.add(mesh(new THREE.BoxGeometry(2.2, 3.2, 0.4), mat('#6a4422', 0.8), 0, 1.6, 0));
  door.add(mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.42, 16, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), mat('#6a4422', 0.8), 0, 3.2, 0));
  door.add(mesh(new THREE.TorusGeometry(1.25, 0.18, 8, 16, Math.PI), st, 0, 3.2, 0.1));
  door.position.set(0, 0, -4.55);
  door.rotation.y = Math.PI;
  g.add(door);
  const ban = new THREE.Mesh(new THREE.PlaneGeometry(2, 4), new THREE.MeshToonMaterial({ map: bannerTex(c.color, c.icon), side: THREE.DoubleSide }));
  ban.position.set(0, 10, -4.62);
  ban.rotation.y = Math.PI;
  ban.name = 'banner';
  g.add(ban);
  // the tower's own touch
  if (c.id === 'mage') { const ring = mesh(new THREE.TorusGeometry(3.2, 0.12, 8, 40), mat('#f0c040', 0.3, 0.9), 0, 26, 0); ring.rotation.x = 1.2; ring.name = 'spin'; g.add(ring); }
  if (c.id === 'builder') { g.add(mesh(new THREE.CylinderGeometry(0.6, 0.8, 5, 10), kindMat('stone'), -3, 19, 1.5)); const sm = mesh(new THREE.SphereGeometry(0.9, 10, 8), basic('#b0b0b0', 0.5), -3, 22.4, 1.5); sm.name = 'smoke'; g.add(sm); }
  if (c.id === 'inventor') { const gear = mesh(new THREE.TorusGeometry(1.4, 0.35, 6, 12), mat('#b07a3a', 0.4, 0.8), 0, 12, -4.8); gear.name = 'spin'; g.add(gear); }
  if (c.id === 'tamer') for (let i = 0; i < 5; i++) g.add(mesh(new THREE.SphereGeometry(1.4, 10, 8), mat('#5aa83a', 0.9), Math.sin(i * 1.3) * 4.2, 15.5 + (i % 2), Math.cos(i * 1.3) * 4.2));
  if (c.id === 'racer') { const r = mesh(new THREE.TorusGeometry(5.6, 0.2, 6, 40), glow('#ffcf3a', 1), 0, 8, 0); r.rotation.x = Math.PI / 2; r.name = 'spin'; g.add(r); }
  if (c.id === 'bard') for (let i = 0; i < 3; i++) { const n = mesh(new THREE.OctahedronGeometry(0.4), glow('#ff6fb0', 1.5), Math.sin(i * 2.1) * 6, 18 + i * 1.5, Math.cos(i * 2.1) * 6); n.name = 'bob'; g.add(n); }
  if (c.id === 'ranger') for (let i = 0; i < 4; i++) g.add(mesh(new THREE.ConeGeometry(1.2, 3.5, 8), mat('#3e7a2a', 0.9), Math.sin(i * 1.6 + 0.4) * 6.2, 1.7, Math.cos(i * 1.6 + 0.4) * 6.2));
  if (c.id === 'knight') for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.6, 3.5, 0.6), st, 2 * s, 1.75, -5.3));
  return g;
}

export function buildCircle(cls: number) {
  const g = new THREE.Group();
  const c = CLASSES[cls];
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.9, 40).rotateX(-Math.PI / 2), basic(c.color, 0.85));
  ring.position.y = 0.05;
  g.add(ring);
  const inner = new THREE.Mesh(new THREE.CircleGeometry(1.5, 40).rotateX(-Math.PI / 2), basic(c.color, 0.22));
  inner.position.y = 0.04;
  g.add(inner);
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex(c.icon), transparent: true, depthWrite: false }));
  sign.position.y = 2.4;
  sign.scale.set(1.1, 1.1, 1);
  sign.name = 'bob';
  g.add(sign);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 3, 24, 1, true), basic(c.color, 0.12));
  beam.position.y = 1.5;
  (beam.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
  g.add(beam);
  return g;
}

export function iconTex(icon: string, bg = 'rgba(20,16,40,.75)') {
  return paint(`icon-${icon}-${bg}`, 128, 128, (c, w, h) => {
    c.fillStyle = bg; c.beginPath(); c.arc(w / 2, h / 2, 60, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#f0c040'; c.lineWidth = 5; c.stroke();
    c.font = '70px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(icon, w / 2, h / 2 + 4);
  }, false);
}

export function buildHeartstone() {
  const g = new THREE.Group();
  const crystal = mesh(new THREE.OctahedronGeometry(1, 0).scale(0.75, 1.4, 0.75), toon({ color: '#7ae8ff', emissive: '#3ac8ff', emissiveIntensity: 1.2, transparent: true, opacity: 0.92 }), 0, 2.4, 0);
  crystal.name = 'crystal';
  g.add(crystal);
  for (let i = 0; i < 3; i++) {
    const r = mesh(new THREE.TorusGeometry(1.5 + i * 0.35, 0.05, 6, 40), glow('#f0c040', 0.9), 0, 2.4, 0);
    r.rotation.x = Math.PI / 2 + i * 0.5;
    r.name = 'ring';
    g.add(r);
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('#7ae8ff'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(6, 6, 1);
  halo.position.y = 2.4;
  halo.name = 'halo';
  g.add(halo);
  const plinth = kindMat('stone');
  g.add(mesh(new THREE.CylinderGeometry(1.9, 2.2, 1.1, 16), plinth, 0, -0.55 + 0, 0));
  g.add(mesh(new THREE.CylinderGeometry(1.2, 1.5, 0.4, 16), mat('#f0c040', 0.3, 0.8), 0, 0.2, 0));
  return g;
}

export function glowTex(color: string) {
  return paint(`glow-${color}`, 128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, color); g.addColorStop(0.4, color + '88'); g.addColorStop(1, color + '00');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  }, false);
}

export function buildTree(style: number, scale: number, jungle = false) {
  const g = new THREE.Group();
  const trunk = mat(jungle ? '#6a4a2a' : '#7a5230', 0.9);
  if (jungle) {
    g.add(mesh(new THREE.CylinderGeometry(0.25, 0.45, 7, 8), trunk, 0, 3.5, 0));
    const leaf = mat(['#3c8a2c', '#4a9a34', '#2f7a2a'][style % 3], 0.9);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const l = mesh(new THREE.SphereGeometry(1.7, 10, 6).scale(1.4, 0.35, 0.8), leaf, Math.sin(a) * 1.4, 7.1 - (i % 2) * 0.3, Math.cos(a) * 1.4);
      l.rotation.y = a;
      g.add(l);
    }
    g.add(mesh(new THREE.SphereGeometry(1.6, 10, 8), leaf, 0, 7.6, 0));
    for (let i = 0; i < 3; i++) g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 3 + i, 4), mat('#3a7a28'), Math.sin(i * 2) * 1.6, 5.5 - i * 0.4, Math.cos(i * 2) * 1.6));
  } else if (style === 1) {
    g.add(mesh(new THREE.CylinderGeometry(0.2, 0.3, 2, 8), trunk, 0, 1, 0));
    const leaf = mat('#3a7a3a', 0.9);
    for (let i = 0; i < 3; i++) g.add(mesh(new THREE.ConeGeometry(1.8 - i * 0.45, 2.2, 10), leaf, 0, 2.4 + i * 1.3, 0));
  } else {
    g.add(mesh(new THREE.CylinderGeometry(0.22, 0.32, 2.4, 8), trunk, 0, 1.2, 0));
    const leaf = mat(style === 2 ? '#f4a6c8' : '#5ab84a', 0.9);
    for (const [x, y, z, r] of [[0, 3.4, 0, 1.6], [0.9, 2.9, 0.3, 1.1], [-0.8, 3, -0.4, 1.15], [0.2, 4.3, -0.2, 1.1]]) g.add(mesh(new THREE.IcosahedronGeometry(r, 1), leaf, x, y, z));
  }
  g.scale.setScalar(scale);
  return g;
}

export function buildLamp() {
  const g = new THREE.Group();
  const iron = mat('#2a2a34', 0.4, 0.7);
  g.add(mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.2, 8), iron, 0, 1.6, 0));
  g.add(mesh(new THREE.BoxGeometry(0.4, 0.5, 0.4), glow('#ffd88a', 1.6), 0, 3.4, 0));
  g.add(mesh(new THREE.ConeGeometry(0.36, 0.3, 4).rotateY(Math.PI / 4), iron, 0, 3.8, 0));
  return g;
}

export function buildBench() {
  const g = new THREE.Group();
  const w = kindMat('wood');
  g.add(mesh(new THREE.BoxGeometry(2.2, 0.1, 0.6), w, 0, 0.5, 0));
  g.add(mesh(new THREE.BoxGeometry(2.2, 0.5, 0.08), w, 0, 0.8, -0.28));
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.1, 0.5, 0.55), mat('#3a3a44', 0.4, 0.7), s, 0.25, 0));
  return g;
}

export function buildAirship() {
  const g = new THREE.Group();
  const wood = kindMat('wood');
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(2.2, 1.6, 6.5), wood);
  hull.castShadow = true;
  g.add(hull);
  g.add(mesh(new THREE.BoxGeometry(4.2, 0.2, 12), wood, 0, 0, 0));
  g.add(mesh(new THREE.TorusGeometry(2.25, 0.1, 6, 30).scale(1, 2.95, 1).rotateX(Math.PI / 2), mat('#f0c040', 0.3, 0.9), 0, 0.15, 0));
  // cabin and mast
  g.add(mesh(new THREE.BoxGeometry(2.4, 1.6, 3), mat('#6a2a20', 0.7), 0, 0.9, -3));
  g.add(mesh(new THREE.BoxGeometry(2.8, 0.2, 3.4), mat('#3a2a6a', 0.7), 0, 1.8, -3));
  // the balloon
  const bal = mesh(new THREE.SphereGeometry(1, 28, 16).scale(3.6, 3, 8.5), mat('#3a2a6a', 0.7), 0, 7, 0);
  g.add(bal);
  for (let i = 0; i < 6; i++) { const r = mesh(new THREE.TorusGeometry(1, 0.03, 4, 30).scale(3.62, 3.02, 1), mat('#f0c040', 0.3, 0.9), 0, 7, -6 + i * 2.4); g.add(r); }
  for (const [x, z] of [[-1.8, -4], [1.8, -4], [-1.8, 4], [1.8, 4]]) {
    const rope = mesh(new THREE.CylinderGeometry(0.03, 0.03, 4.6, 4), mat('#c8b080'), x * 0.9, 2.8, z);
    rope.rotation.z = -x * 0.05;
    g.add(rope);
  }
  const prop = new THREE.Group();
  for (let i = 0; i < 3; i++) prop.add(mesh(new THREE.BoxGeometry(0.25, 2.2, 0.06).translate(0, 1.1, 0).rotateZ((i / 3) * Math.PI * 2), mat('#d8d0c0', 0.6)));
  prop.position.set(0, 0.6, -6.6);
  prop.name = 'prop';
  g.add(prop);
  const flag = mesh(new THREE.PlaneGeometry(1.4, 0.8), mat('#a96bff', 0.7, 0, { side: THREE.DoubleSide }), 0, 11.2, 4);
  g.add(flag);
  for (let i = 0; i < 4; i++) g.add(mesh(new THREE.SphereGeometry(0.22, 10, 8), glow('#ffd88a', 1.4), (i % 2 ? 1 : -1) * 2.15, 0.4, -3 + i * 2));
  return g;
}

export function buildStables() {
  const g = new THREE.Group();
  const w = kindMat('wood');
  for (const [x, z] of [[-3.5, -7], [3.5, -7], [-3.5, 7], [3.5, 7], [3.5, 0]]) g.add(mesh(new THREE.BoxGeometry(0.5, 5, 0.5), w, x, 2.5, z));
  g.add(mesh(texBox(0.5, 5, 14, w, 2).geometry, w, 3.5, 2.5, 0));
  for (const s of [-1, 1]) g.add(mesh(texBox(7, 5, 0.4, w, 2).geometry, w, 0, 2.5, 7 * s));
  for (const s of [-1, 1]) {
    const roof = mesh(new THREE.BoxGeometry(4.6, 0.25, 15.5), mat('#a8402a', 0.7), s * 2.0, 6.0, 0);
    roof.rotation.z = -s * 0.5;
    g.add(roof);
  }
  for (let i = 0; i < 3; i++) g.add(mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.2, 12).rotateZ(Math.PI / 2), mat('#e8c860', 0.9), 1.5, 0.6, -4 + i * 1.6));
  g.add(mesh(new THREE.BoxGeometry(1, 0.6, 2.4), w, 1.8, 0.3, 4));
  g.add(mesh(new THREE.BoxGeometry(0.8, 0.1, 2.2), mat('#5ac0f0', 0.2), 1.8, 0.6, 4));
  const sign = mesh(new THREE.PlaneGeometry(3, 1), new THREE.MeshToonMaterial({ map: textTex('🐾 STABLES', '#6a4422', '#ffe8b0'), side: THREE.DoubleSide }), -3.8, 5.6, 0);
  sign.rotation.y = -Math.PI / 2;
  g.add(sign);
  return g;
}

export function buildPen() {
  const g = new THREE.Group();
  const w = kindMat('wood');
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.add(mesh(new THREE.BoxGeometry(0.15, 1, 0.15), w, Math.sin(a) * 3, 0.5, Math.cos(a) * 3));
    const rail = mesh(new THREE.BoxGeometry(2.3, 0.1, 0.08), w, Math.sin(a + Math.PI / 8) * 2.8, 0.8, Math.cos(a + Math.PI / 8) * 2.8);
    rail.rotation.y = a + Math.PI / 8 + Math.PI / 2;
    g.add(rail);
  }
  return g;
}

export function textTex(text: string, bg: string, fg: string) {
  return paint(`text-${text}-${bg}`, 512, 160, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.strokeStyle = fg; c.lineWidth = 8; c.strokeRect(8, 8, w - 16, h - 16);
    c.fillStyle = fg; c.font = 'bold 70px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 4);
  }, false);
}

export function buildArenaGate() {
  const g = new THREE.Group();
  const st = kindMat('stone');
  for (const s of [-1, 1]) {
    g.add(mesh(texBox(3, 9, 1.6, st, 3).geometry, st, 0, 4.5, 4.2 * s));
    g.add(mesh(new THREE.ConeGeometry(1.4, 2.5, 4).rotateY(Math.PI / 4), mat('#ffcf3a', 0.6), 0, 10.2, 4.2 * s));
    const ban = mesh(new THREE.PlaneGeometry(1.6, 3.4), new THREE.MeshToonMaterial({ map: bannerTex('#ff4a6a', '🏆'), side: THREE.DoubleSide }), 1.55, 5.5, 4.2 * s);
    ban.rotation.y = Math.PI / 2;
    g.add(ban);
  }
  g.add(mesh(texBox(3, 1.6, 10, st, 3).geometry, st, 0, 9.8, 0));
  const sign = mesh(new THREE.PlaneGeometry(6, 1.6), new THREE.MeshToonMaterial({ map: textTex('GRAND TOURNEY', '#7a1a2a', '#ffd040'), side: THREE.DoubleSide }), 1.6, 9.8, 0);
  sign.rotation.y = Math.PI / 2;
  g.add(sign);
  const portal = mesh(new THREE.PlaneGeometry(6.8, 8.8), new THREE.MeshBasicMaterial({ color: '#ffd040', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }), 0, 4.5, 0);
  portal.rotation.y = Math.PI / 2;
  portal.name = 'portal';
  g.add(portal);
  return g;
}

export function buildHall(kind: 'dorm' | 'library') {
  const g = new THREE.Group();
  const wl = kindMat('wall');
  const h = kind === 'dorm' ? 7 : 8;
  g.add(mesh(texBox(12, h, 8, wl, 3).geometry, wl, 0, h / 2, 0));
  const roofM = mat(kind === 'dorm' ? '#3a4a8a' : '#7a2a3a', 0.7);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 6.6, 4, 4, 1).rotateY(Math.PI / 4).scale(1.35, 1, 0.9), roofM);
  roof.position.y = h + 2;
  roof.castShadow = true;
  g.add(roof);
  const win = glow('#ffd88a', 0.9);
  for (let i = -2; i <= 2; i++) for (let k = 0; k < 2; k++) { if (k === 0 && i === 0) continue; g.add(mesh(new THREE.PlaneGeometry(1, 1.4), win, i * 2.2, 2 + k * 2.8, 4.01)); }
  g.add(mesh(new THREE.BoxGeometry(2, 3, 0.2), mat('#6a4422', 0.8), 0, 1.5, 4.05));
  const sign = mesh(new THREE.PlaneGeometry(4.6, 1.2), new THREE.MeshToonMaterial({ map: textTex(kind === 'dorm' ? '🛏️ DORMS' : '📚 LIBRARY', '#2a2050', '#ffd040') }), 0, 3.9, 4.06);
  g.add(sign);
  if (kind === 'library') {
    const rose = mesh(new THREE.CircleGeometry(1.1, 24), glow('#7ac0ff', 0.9), 0, h - 1.6, 4.02);
    g.add(rose);
    g.add(mesh(new THREE.CylinderGeometry(1.4, 1.4, 6, 16), wl, 6, 3, -2));
    g.add(mesh(new THREE.ConeGeometry(1.8, 4, 16), roofM, 6, 8, -2));
  } else {
    for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(1.2, 1.6, 1.2), wl, s * 3.5, h + 1.4, 1));
  }
  return g;
}

export function buildBoard() {
  const g = new THREE.Group();
  const w = kindMat('wood');
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.2, 2.6, 0.2), w, s * 1.3, 1.3, 0));
  g.add(mesh(new THREE.BoxGeometry(2.8, 1.8, 0.12), mat('#8a5a2b', 0.8), 0, 1.7, 0));
  g.add(mesh(new THREE.BoxGeometry(3.1, 0.25, 0.5), mat('#a8402a', 0.7), 0, 2.75, 0));
  for (let i = 0; i < 5; i++) {
    const p = mesh(new THREE.PlaneGeometry(0.6, 0.75), mat(['#fff4d8', '#f4f0e8', '#ffe8c8'][i % 3], 0.9), -1 + i * 0.5, 1.6 + (i % 2) * 0.2, 0.07);
    p.rotation.z = (i - 2) * 0.08;
    g.add(p);
  }
  return g;
}

export function buildDock() {
  const g = new THREE.Group();
  const w = kindMat('wood');
  g.add(mesh(texBox(6, 0.4, 13, w, 2).geometry, w, 0, -0.2, 0));
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.6, 8), w, s * 2.9, 0.4, -5 + i * 3.4));
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.12, 0.12, 13), w, s * 2.9, 1.1, 0));
  for (const s of [-1, 1]) { const l = buildLamp(); l.position.set(s * 2.9, 0, 6.2); g.add(l); }
  return g;
}

export function buildIslet(s: number, kind: number) {
  const g = buildIsland(s, kind === 1 ? 'jungle' : 'grass', s * 1.3, Math.round(s * 7));
  if (kind === 0) { const t = buildTree(0, s / 4); g.add(t); }
  else if (kind === 2) {
    // a far-off spire like in the concept picture
    const sp = new THREE.Group();
    sp.add(mesh(new THREE.CylinderGeometry(s * 0.25, s * 0.3, s * 2.2, 12), kindMat('wall'), 0, s * 1.1, 0));
    sp.add(mesh(new THREE.ConeGeometry(s * 0.35, s * 1.1, 12), mat('#3a5aa8', 0.6), 0, s * 2.7, 0));
    g.add(sp);
  } else { const t = buildTree(0, s / 5, true); g.add(t); }
  return g;
}

export function buildWaterfall(h = 26) {
  const t = TEX.water().clone();
  t.needsUpdate = true;
  t.repeat.set(1, 2);
  const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
  const g = new THREE.Group();
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(4, h), m);
  fall.position.y = -h / 2;
  fall.name = 'fall';
  g.add(fall);
  const mist = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 8), basic('#ffffff', 0.25));
  mist.position.y = -h;
  g.add(mist);
  return g;
}

export function buildRunePillar(i: number) {
  const g = new THREE.Group();
  const j = kindMat('jade');
  g.add(mesh(texBox(1.6, 3.4, 1.6, j, 1.6).geometry, j, 0, 1.7, 0));
  g.add(mesh(new THREE.BoxGeometry(2, 0.4, 2), mat('#3a7c70', 0.8), 0, 3.5, 0));
  const runeM = toon({ color: '#2a5a50', emissive: '#40ffc0', emissiveIntensity: 0 });
  for (let k = 0; k < 4; k++) {
    const r = mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: runeTex(i), transparent: true, color: '#1a4a40' }), 0, 2, 0);
    const a = (k / 4) * Math.PI * 2;
    r.position.set(Math.sin(a) * 0.81, 2, Math.cos(a) * 0.81);
    r.rotation.y = a;
    r.name = 'rune';
    g.add(r);
  }
  const orb = mesh(new THREE.IcosahedronGeometry(0.35, 1), runeM, 0, 4.2, 0);
  orb.name = 'orb';
  g.add(orb);
  return g;
}

function runeTex(i: number) {
  return paint(`rune-${i}`, 128, 128, (c, w, h) => {
    c.strokeStyle = '#ffffff'; c.lineWidth = 10; c.lineCap = 'round';
    c.beginPath();
    if (i === 0) { c.moveTo(30, 100); c.lineTo(64, 24); c.lineTo(98, 100); c.moveTo(42, 72); c.lineTo(86, 72); }
    else if (i === 1) { c.arc(64, 64, 34, 0, Math.PI * 1.6); c.moveTo(64, 30); c.lineTo(64, 98); }
    else { c.moveTo(28, 40); c.lineTo(100, 40); c.lineTo(28, 96); c.lineTo(100, 96); }
    c.stroke();
    void w; void h;
  }, false);
}

export function buildRuinBlock(s: number) {
  const g = new THREE.Group();
  const j = kindMat('jade');
  g.add(mesh(texBox(s * 1.6, s * 1.1, s * 1.4, j, 1.5).geometry, j, 0, s * 0.55, 0));
  g.add(mesh(new THREE.BoxGeometry(s * 1.64, s * 0.15, s * 1.44), mat('#4f9a3a', 0.9), 0, s * 1.12, 0));
  return g;
}

export function buildGate() {
  const g = new THREE.Group();
  const j = kindMat('jade');
  for (const s of [-1, 1]) {
    g.add(mesh(texBox(6, 6, 2, j, 2).geometry, j, 8 * s, 3, 0));
    g.add(mesh(new THREE.BoxGeometry(2.4, 7.5, 2.4), j, 5 * s, 3.75, 0));
  }
  const top = mesh(texBox(12, 1.4, 2.4, j, 2).geometry, j, 0, 8.2, 0);
  top.rotation.z = 0.06;
  g.add(top);
  for (let i = 0; i < 6; i++) g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 2 + (i % 3), 4), mat('#3a8a2a'), -5 + i * 2, 6.5, 1.2));
  return g;
}

export function buildTempleWall() {
  const g = new THREE.Group();
  const j = kindMat('jade');
  for (const s of [-1, 1]) g.add(mesh(texBox(22, 9, 3, j, 3).geometry, j, 17 * s, 4.5, 0));
  g.add(mesh(texBox(12, 3, 3, j, 3).geometry, j, 0, 10.5, 0));
  for (const s of [-1, 1]) {
    // big carved faces either side of the door
    const face = new THREE.Group();
    face.add(mesh(new THREE.BoxGeometry(3.4, 4, 0.6), mat('#4a9488', 0.8), 0, 0, 0));
    for (const e of [-1, 1]) face.add(mesh(new THREE.BoxGeometry(0.6, 0.35, 0.2), glow('#5affc0', 1), e * 0.75, 0.6, 0.35));
    face.add(mesh(new THREE.BoxGeometry(1.6, 0.3, 0.2), mat('#2a5a50'), 0, -0.9, 0.35));
    face.position.set(9 * s, 5, 1.7);
    g.add(face);
  }
  const door = new THREE.Group();
  door.name = 'door';
  for (const s of [-1, 1]) {
    const half = mesh(texBox(6, 9, 1.2, kindMat('door'), 2).geometry, kindMat('door'), 3 * s, 4.5, 0);
    half.name = s < 0 ? 'doorL' : 'doorR';
    half.add(mesh(new THREE.CircleGeometry(1.4, 24), glow('#40ffc0', 0.6), -3 * s + 0.0 * s, 0.6, 0.62));
    door.add(half);
  }
  g.add(door);
  return g;
}

export function buildColumn() {
  const g = new THREE.Group();
  const j = kindMat('jade');
  g.add(mesh(new THREE.CylinderGeometry(0.9, 1.05, 7, 12), j, 0, 3.5, 0));
  g.add(mesh(new THREE.BoxGeometry(2.4, 0.6, 2.4), mat('#3a7c70', 0.8), 0, 7.3, 0));
  g.add(mesh(new THREE.TorusGeometry(1, 0.08, 4, 12).rotateX(Math.PI / 2), glow('#5affc0', 0.6), 0, 5, 0));
  return g;
}

export function buildTempleBack() {
  const g = new THREE.Group();
  const j = kindMat('jade');
  for (let i = 0; i < 5; i++) g.add(mesh(texBox(26 - i * 4.4, 3, 10 - i * 1.2, j, 3).geometry, j, 0, 1.5 + i * 3, 0));
  g.add(mesh(new THREE.OctahedronGeometry(1.6).scale(0.7, 1.4, 0.7), glow('#5affc0', 1.4), 0, 18, 0));
  return g;
}

// ---------- the Tourney ----------
export function buildSweeper(len: number) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.35, 0.45, 1.6, 12), mat('#ffcf3a', 0.5), 0, 0.8, 0));
  const arm = new THREE.Group();
  arm.name = 'arm';
  arm.position.y = 0.75;
  arm.add(mesh(new THREE.BoxGeometry(0.3, 0.3, len * 2), mat('#ff4a6a', 0.5), 0, 0, 0));
  for (const s of [-1, 1]) {
    const head = mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 14).rotateZ(Math.PI / 2), mat('#e8e8f0', 0.4, 0.6), 0, 0, len * s);
    arm.add(head);
  }
  for (let i = -3; i <= 3; i++) if (i) arm.add(mesh(new THREE.BoxGeometry(0.32, 0.32, 0.25), mat('#ffffff', 0.5), 0, 0, (i / 3.4) * len));
  g.add(arm);
  return g;
}

export function buildTrophy() {
  const g = new THREE.Group();
  const gold = toon({ color: '#ffd040', emissive: '#8a5a00', emissiveIntensity: 0.6 });
  const cup = new THREE.Mesh(new THREE.LatheGeometry([[0.1, 0], [0.45, 0.05], [0.12, 0.25], [0.1, 0.65], [0.3, 0.8], [0.55, 1.4], [0.6, 1.9], [0.5, 1.9]].map(([x, y]) => new THREE.Vector2(x, y)), 24), gold);
  cup.castShadow = true;
  g.add(cup);
  for (const s of [-1, 1]) g.add(mesh(new THREE.TorusGeometry(0.28, 0.06, 8, 16, Math.PI * 1.3).rotateZ(s > 0 ? -Math.PI * 0.6 : Math.PI * 1.6 - Math.PI * 0.7 + Math.PI * 0.6), gold, s * 0.62, 1.45, 0));
  g.add(mesh(new THREE.OctahedronGeometry(0.2), glow('#ff4ad0', 1.4), 0, 2.2, 0));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('#ffd040'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(5, 5, 1);
  halo.position.y = 1.2;
  g.add(halo);
  g.name = 'trophy';
  return g;
}

export function buildArch(text: string, color: string) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.45, 0.5, 6, 12), mat(color, 0.5), s * 7, 3, 0));
  g.add(mesh(new THREE.BoxGeometry(15, 1.6, 0.6), mat(color, 0.5), 0, 6.4, 0));
  const sign = mesh(new THREE.PlaneGeometry(9, 1.4), new THREE.MeshToonMaterial({ map: textTex(text, '#1a1440', '#ffd040'), side: THREE.DoubleSide }), 0, 6.4, 0.32);
  g.add(sign);
  const back = sign.clone();
  back.position.z = -0.32;
  back.rotation.y = Math.PI;
  g.add(back);
  return g;
}

const CROWD = ['#e0443c', '#3c7be0', '#f0c43a', '#3cb85a', '#9a5ae0', '#ff7eb6', '#2fbfb0', '#f08a3a'];
export function buildStand() {
  const g = new THREE.Group();
  const st = kindMat('stone');
  for (let r = 0; r < 4; r++) g.add(mesh(texBox(3, 0.8, 18, st, 3).geometry, st, r * 1.4, r * 0.8 + 0.4, 0));
  const people = new THREE.Group();
  people.name = 'crowd';
  for (let r = 0; r < 4; r++) for (let i = 0; i < 12; i++) {
    if ((r * 7 + i * 3) % 5 === 0) continue;
    const p = new THREE.Group();
    p.add(mesh(new THREE.CapsuleGeometry(0.22, 0.4, 4, 8), mat(CROWD[(r * 5 + i) % CROWD.length], 0.8), 0, 0.45, 0));
    p.add(mesh(new THREE.SphereGeometry(0.18, 10, 8), mat(['#f2c9a0', '#c68a5a', '#e0a878', '#6b4428'][(i + r) % 4], 0.6), 0, 0.95, 0));
    p.position.set(r * 1.4, r * 0.8 + 0.8, -8 + i * 1.45);
    p.userData.phase = Math.random() * 6;
    people.add(p);
  }
  g.add(people);
  return g;
}

export function buildFlag(color: string) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 4, 6), mat('#e8e8f0', 0.4, 0.6), 0, 2, 0));
  const f = mesh(new THREE.PlaneGeometry(1.4, 0.8, 6, 1), mat(color, 0.7, 0, { side: THREE.DoubleSide }), 0.7, 3.5, 0);
  f.name = 'cloth';
  g.add(f);
  return g;
}

export function buildPad() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(1.3, 1.4, 0.25, 20), mat('#3a3a50', 0.5), 0, 0.12, 0));
  const top = mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.1, 20), glow('#ff4aa8', 1.2), 0, 0.28, 0);
  top.name = 'padtop';
  g.add(top);
  const arrow = mesh(new THREE.ConeGeometry(0.4, 0.8, 4), basic('#ffffff', 0.8), 0, 1.2, 0);
  arrow.name = 'bob';
  g.add(arrow);
  return g;
}

export function buildFire(s: number) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const f = mesh(new THREE.ConeGeometry(0.5 * s - i * 0.1, 1.6 * s - i * 0.3, 8), basic(['#ff5a1a', '#ffa020', '#ffe060'][i], 0.9), 0, (0.8 * s - i * 0.15), 0);
    f.name = 'flame';
    g.add(f);
  }
  g.add(mesh(new THREE.DodecahedronGeometry(0.5 * s), mat('#3a3030'), 0, 0, 0));
  return g;
}

/** A sea of clouds far below, and a few big clouds drifting at eye height. */
export function buildClouds(seed: number, color = '#ffffff') {
  const g = new THREE.Group();
  const m = toon({ color, transparent: true, opacity: 0.95 });
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const n = 220;
  const inst = new THREE.InstancedMesh(geo, m, n);
  let s = seed;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const tmp = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, d = 20 + rnd() * 190;
    const low = i < 170;
    tmp.position.set(Math.sin(a) * d, low ? -34 - rnd() * 8 : -6 + rnd() * 30, Math.cos(a) * d);
    const sc = low ? 9 + rnd() * 14 : 3 + rnd() * 5;
    tmp.scale.set(sc * (1.2 + rnd()), sc * 0.45, sc);
    tmp.rotation.y = rnd() * 3;
    if (!low && d < 60) tmp.position.multiplyScalar(1.6);
    tmp.updateMatrix();
    inst.setMatrixAt(i, tmp.matrix);
  }
  g.add(inst);
  return g;
}

export function skyTexture(top: string, mid: string, bottom: string) {
  return paint(`sky-${top}-${mid}-${bottom}`, 16, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, top); gr.addColorStop(0.5, mid); gr.addColorStop(1, bottom);
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  }, false);
}

export function buildTurret() {
  const g = new THREE.Group();
  const w = kindMat('wood');
  for (let i = 0; i < 3; i++) { const l = mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.1, 6), w, Math.sin(i * 2.1) * 0.3, 0.5, Math.cos(i * 2.1) * 0.3); l.rotation.set(Math.cos(i * 2.1) * 0.35, 0, -Math.sin(i * 2.1) * 0.35); g.add(l); }
  const head = new THREE.Group();
  head.name = 'head';
  head.position.y = 1.1;
  head.add(mesh(new THREE.BoxGeometry(0.3, 0.2, 0.8), w, 0, 0, 0.1));
  const bow = mesh(new THREE.TorusGeometry(0.45, 0.03, 6, 16, Math.PI), mat('#ff8a3a', 0.6), 0, 0, 0.4);
  bow.rotation.set(Math.PI / 2, 0, 0);
  head.add(bow);
  head.add(mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), glow('#ff8a3a', 1.5), 0, 0.15, -0.2));
  g.add(head);
  return g;
}

// ---------- lesson things (Practice Grounds) ----------
export function buildDummy(): Monster {
  const m = golem(0.72, '#ffb03a', false);
  // a straw-yellow practice target painted on its chest
  const face = new THREE.Group();
  face.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 20).rotateX(Math.PI / 2), mat('#ffffff', 0.7), 0, 0, 0));
  face.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 20).rotateX(Math.PI / 2), mat('#e04a3a', 0.7), 0, 0, 0.005));
  face.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 16).rotateX(Math.PI / 2), mat('#ffffff', 0.7), 0, 0, 0.01));
  face.position.set(0, 0.25, 0.45);
  m.body.add(face);
  return m;
}

export function buildCritter(v: number): Monster {
  const ids: BeastId[] = ['fox', 'turtle', 'owl'];
  const b = buildBeast(ids[((v % 3) + 3) % 3]);
  b.root.scale.setScalar(0.75);
  const root = new THREE.Group();
  root.add(b.root);
  return { root, body: b.body, arms: b.wings, legs: b.legs, head: b.head, extra: b.tail ? [b.tail] : [], kind: 'critter' };
}

export function buildTargetProp(): Monster {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.4, 8), mat('#8a5a32', 0.9), 0, 0.7, -0.05));
  const board = new THREE.Group();
  const cols = ['#ffffff', '#e04a3a', '#ffffff', '#e04a3a', '#ffd23a'];
  cols.forEach((c, i) => board.add(mesh(new THREE.CylinderGeometry(0.7 - i * 0.14, 0.7 - i * 0.14, 0.08 + i * 0.012, 28).rotateX(Math.PI / 2), mat(c, 0.6), 0, 0, i * 0.012)));
  board.position.y = 1.6;
  body.add(board);
  return { root, body, arms: [], legs: [], head: board, extra: [], kind: 'target' };
}

export function buildRingProp(): Monster {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const ring = mesh(new THREE.TorusGeometry(1.25, 0.16, 10, 36), glow('#ffd23a', 1.6), 0, 1.5, 0);
  body.add(ring);
  const inner = mesh(new THREE.TorusGeometry(0.95, 0.05, 6, 30), glow('#fff4c0', 2), 0, 1.5, 0);
  body.add(inner);
  // a light beam so you can see it from anywhere
  const beam = mesh(new THREE.CylinderGeometry(0.35, 0.35, 30, 10, 1, true), toon({ color: '#ffe680', transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }), 0, 15, 0);
  body.add(beam);
  return { root, body, arms: [], legs: [], head: body, extra: [ring, inner], kind: 'ring' };
}

export function buildGearProp(): Monster {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const gear = new THREE.Group();
  const brass = toon({ color: '#e0a83a', emissive: '#6a4410', emissiveIntensity: 0.5 });
  gear.add(mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.14, 16).rotateX(Math.PI / 2), brass, 0, 0, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const t = mesh(new THREE.BoxGeometry(0.14, 0.16, 0.14), brass, Math.sin(a) * 0.44, Math.cos(a) * 0.44, 0);
    t.rotation.z = -a;
    gear.add(t);
  }
  gear.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.18, 10).rotateX(Math.PI / 2), mat('#5a3a1a', 0.8), 0, 0, 0));
  gear.position.y = 0.8;
  body.add(gear);
  return { root, body, arms: [], legs: [], head: gear, extra: [gear], kind: 'gear' };
}

export function buildEgg() {
  const g = new THREE.Group();
  const egg = mesh(new THREE.SphereGeometry(0.9, 24, 18).scale(1, 1.3, 1), toon({ color: '#ffd23a', emissive: '#a06a10', emissiveIntensity: 0.55 }), 0, 1.1, 0);
  egg.name = 'egg';
  g.add(egg);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.add(mesh(new THREE.OctahedronGeometry(0.12), glow('#fff4a0', 1.8), Math.sin(a) * 0.92, 1.1 + Math.cos(i * 2) * 0.4, Math.cos(a) * 0.92));
  }
  return g;
}
