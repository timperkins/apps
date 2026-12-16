// Battle's 3D models: the weapons you find, chests, ammo boxes, med kits, and the 20 maps, all built in code.
// People come from Zombie Invasion's models (drawn from My Character), so everyone is their own character.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildWeapon as ziWeapon, mat, toon } from '../zombie-invasion/models';
import type { Box, Theme, TreeStyle, World } from './maps';
import { WEAPONS } from './sim';

export { mat, toon };

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

// ---------- textures ----------
function noiseCanvas(size: number, base: string, spots: [string, number, number, number][], grain = 22, seed = 7) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d')!;
  c.fillStyle = base;
  c.fillRect(0, 0, size, size);
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [color, n, r0, r1] of spots) {
    c.fillStyle = color;
    for (let i = 0; i < n; i++) {
      c.globalAlpha = 0.1 + rnd() * 0.25;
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

function canvasTex(cv: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

let crateT: THREE.Texture | null = null;
function crateTex() {
  if (crateT) return crateT;
  const cv = noiseCanvas(128, '#b07a40', [['#7a5228', 30, 2, 8]], 18);
  const c = cv.getContext('2d')!;
  c.strokeStyle = '#5a3a18'; c.lineWidth = 8; c.strokeRect(4, 4, 120, 120);
  c.lineWidth = 6; c.beginPath(); c.moveTo(8, 8); c.lineTo(120, 120); c.stroke();
  c.lineWidth = 2; c.strokeStyle = 'rgba(70,45,20,.6)';
  for (let y = 24; y < 128; y += 24) { c.beginPath(); c.moveTo(8, y); c.lineTo(120, y); c.stroke(); }
  return (crateT = canvasTex(cv));
}

function brickTex(base: string) {
  const cv = noiseCanvas(128, base, [['#000000', 20, 2, 10], ['#ffffff', 14, 2, 8]], 16, 11);
  const c = cv.getContext('2d')!;
  c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = 2;
  for (let y = 0; y < 128; y += 32) {
    c.beginPath(); c.moveTo(0, y); c.lineTo(128, y); c.stroke();
    for (let x = (y / 32) % 2 ? 32 : 0; x < 128; x += 64) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 32); c.stroke(); }
  }
  return canvasTex(cv);
}

// ---------- weapons ----------
export function buildWeapon(wi: number): THREE.Group {
  const id = WEAPONS[wi]?.id ?? 'fists';
  if (id === 'crossbow') return ziWeapon('crossbow');
  if (id === 'bazooka') return ziWeapon('bazooka');
  if (id === 'axe') return ziWeapon('axe');
  const g = new THREE.Group();
  if (id === 'fists') return g;
  const steel = mat('#c4ccd4', 0.3, 0.9), dark = mat('#2a2d31', 0.5, 0.6), black = mat('#18191b'), wood = mat('#7a4e2a');
  if (id === 'sword') {
    g.add(mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.18, 10), mat('#5a2a1a'), 0, 0.05, 0));
    g.add(mesh(new THREE.SphereGeometry(0.035, 10, 8), mat('#e0b040', 0.3, 0.8), 0, -0.05, 0));
    g.add(mesh(new THREE.BoxGeometry(0.26, 0.04, 0.05), mat('#e0b040', 0.3, 0.8), 0, 0.15, 0));
    const blade = new THREE.Shape();
    blade.moveTo(-0.035, 0); blade.lineTo(0.035, 0); blade.lineTo(0.03, 0.78); blade.lineTo(0, 0.88); blade.lineTo(-0.03, 0.78);
    g.add(mesh(new THREE.ExtrudeGeometry(blade, { depth: 0.012, bevelEnabled: false }).translate(0, 0.17, -0.006), toon({ color: '#dfe8f0', emissive: '#6080a0', emissiveIntensity: 0.25 })));
  } else if (id === 'pistol') {
    g.add(mesh(new THREE.BoxGeometry(0.05, 0.07, 0.24), dark, 0, 0.03, 0.08));
    g.add(mesh(new THREE.BoxGeometry(0.045, 0.13, 0.06).rotateX(-0.25), black, 0, -0.05, -0.01));
    g.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.06, 8).rotateX(Math.PI / 2), black, 0, 0.04, 0.22));
  } else if (id === 'gun') {
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.1, 0.5), dark, 0, 0.02, 0.15));
    g.add(mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.3, 8).rotateX(Math.PI / 2), black, 0, 0.04, 0.53));
    g.add(mesh(new THREE.BoxGeometry(0.045, 0.16, 0.07).rotateX(0.2), black, 0, -0.09, 0.18));
    g.add(mesh(new THREE.BoxGeometry(0.045, 0.12, 0.06).rotateX(-0.25), black, 0, -0.06, -0.02));
    g.add(mesh(new THREE.BoxGeometry(0.05, 0.09, 0.2), black, 0, 0.0, -0.16));
    g.add(mesh(new THREE.BoxGeometry(0.03, 0.04, 0.12), mat('#3a6ad0', 0.4, 0.5), 0, 0.09, 0.12));
  } else if (id === 'shotgun') {
    for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.62, 10).rotateX(Math.PI / 2), steel, s * 0.026, 0.04, 0.3));
    g.add(mesh(new THREE.BoxGeometry(0.09, 0.08, 0.16), dark, 0, 0.02, 0.02));
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.1, 0.34).rotateX(0.18), wood, 0, -0.04, -0.2));
    g.add(mesh(new THREE.BoxGeometry(0.07, 0.05, 0.2), wood, 0, 0.0, 0.3));
  } else if (id === 'sniper') {
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.09, 0.5), mat('#3a4a2a', 0.6, 0.3), 0, 0.02, 0.1));
    g.add(mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.7, 8).rotateX(Math.PI / 2), black, 0, 0.04, 0.68));
    g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.28, 12).rotateX(Math.PI / 2), black, 0, 0.12, 0.12));
    g.add(mesh(new THREE.CircleGeometry(0.026, 12), toon({ color: '#6ad0ff', emissive: '#2a90ff', emissiveIntensity: 0.8 }), 0, 0.12, 0.261));
    g.add(mesh(new THREE.BoxGeometry(0.05, 0.12, 0.3).rotateX(0.15), mat('#3a4a2a', 0.6, 0.3), 0, -0.04, -0.25));
  } else if (id === 'flamethrower') {
    g.add(mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.42, 14).rotateX(Math.PI / 2), mat('#c8301c', 0.5, 0.4), 0, -0.1, 0.05));
    g.add(mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.55, 10).rotateX(Math.PI / 2), dark, 0, 0.04, 0.25));
    g.add(mesh(new THREE.CylinderGeometry(0.05, 0.035, 0.1, 10).rotateX(Math.PI / 2), steel, 0, 0.04, 0.55));
    g.add(mesh(new THREE.SphereGeometry(0.02, 8, 6), toon({ color: '#ffb040', emissive: '#ff8020', emissiveIntensity: 3 }), 0, 0.04, 0.62));
    g.add(mesh(new THREE.BoxGeometry(0.04, 0.12, 0.05), black, 0, -0.03, -0.05));
  } else if (id === 'rocket') {
    g.add(mesh(new THREE.BoxGeometry(0.2, 0.2, 0.85), mat('#b8281c', 0.5, 0.3), 0, 0.05, 0.15));
    for (const [x, y] of [[-0.05, 0.0], [0.05, 0.0], [-0.05, 0.1], [0.05, 0.1]]) g.add(mesh(new THREE.CircleGeometry(0.035, 12), black, x, y, 0.576));
    g.add(mesh(new THREE.BoxGeometry(0.04, 0.14, 0.06), black, 0, -0.1, 0.05));
    g.add(mesh(new THREE.BoxGeometry(0.03, 0.06, 0.1), mat('#f0c43a'), 0.12, 0.12, 0.1));
  }
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

/** Rarity colors for the glow under loot. */
export const RARITY = ['#ffffff', '#c8d0d8', '#5ad05a', '#e8ecf0', '#4a9aff', '#4a9aff', '#b060ff', '#5ad05a', '#ff9a30', '#ffc83a', '#ffc83a'];

export function buildChest(): { g: THREE.Group; lid: THREE.Group; glow: THREE.Mesh } {
  const g = new THREE.Group();
  const wood = toon({ color: '#9a5a2a' }), gold = mat('#f0c040', 0.3, 0.9), dark = mat('#4a2a10');
  g.add(mesh(new THREE.BoxGeometry(1.0, 0.55, 0.65), wood, 0, 0.28, 0));
  for (const x of [-0.42, 0.42]) g.add(mesh(new THREE.BoxGeometry(0.07, 0.57, 0.67), gold, x, 0.28, 0));
  g.add(mesh(new THREE.BoxGeometry(1.02, 0.06, 0.67), dark, 0, 0.03, 0));
  const lid = new THREE.Group();
  lid.position.set(0, 0.55, -0.32);
  const top = mesh(new THREE.CylinderGeometry(0.33, 0.33, 1.0, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), wood, 0, 0, 0.32);
  top.scale.set(1, 0.7, 1);
  lid.add(top);
  for (const x of [-0.42, 0.42]) { const b = mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.07, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), gold, x, 0, 0.32); b.scale.set(1, 0.7, 1); lid.add(b); }
  lid.add(mesh(new THREE.BoxGeometry(0.14, 0.16, 0.05), gold, 0, -0.02, 0.66));
  g.add(lid);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.9, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd84a', transparent: true, opacity: 0.35, depthWrite: false }));
  glow.position.y = 0.03;
  g.add(glow);
  return { g, lid, glow };
}

export function buildAmmo(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.55, 0.32, 0.36), mat('#4a6a2a', 0.6, 0.2), 0, 0.16, 0));
  g.add(mesh(new THREE.BoxGeometry(0.57, 0.06, 0.38), mat('#2a3a1a'), 0, 0.33, 0));
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.12, 0.01), mat('#f0c43a'), 0, 0.18, 0.185));
  for (let i = 0; i < 3; i++) g.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.1, 8), mat('#d8a030', 0.3, 0.9), -0.08 + i * 0.08, 0.4, 0));
  return g;
}

export function buildMed(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.3, 0.36), mat('#f4f4f4'), 0, 0.15, 0));
  const red = mat('#e0302a');
  for (const z of [0.181, -0.181]) { g.add(mesh(new THREE.BoxGeometry(0.2, 0.06, 0.01), red, 0, 0.15, z)); g.add(mesh(new THREE.BoxGeometry(0.06, 0.2, 0.01), red, 0, 0.15, z)); }
  g.add(mesh(new THREE.BoxGeometry(0.16, 0.05, 0.05), mat('#888'), 0, 0.32, 0));
  return g;
}

// ---------- maps ----------
const shadeHex = (hex: string, k: number) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();

function boxGeo(b: Box) {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0;
  const geo = new THREE.BoxGeometry(w, h, d);
  // texture in meters
  const uv = geo.attributes.uv as THREE.BufferAttribute, pos = geo.attributes.position as THREE.BufferAttribute, nor = geo.attributes.normal as THREE.BufferAttribute;
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, cz = (b.z0 + b.z1) / 2;
  for (let i = 0; i < uv.count; i++) {
    const px = pos.getX(i) + cx, py = pos.getY(i) + cy, pz = pos.getZ(i) + cz;
    if (Math.abs(nor.getY(i)) > 0.5) uv.setXY(i, px / 2, pz / 2);
    else if (Math.abs(nor.getX(i)) > 0.5) uv.setXY(i, pz / 2, py / 2);
    else uv.setXY(i, px / 2, py / 2);
  }
  geo.translate(cx, cy, cz);
  return geo.toNonIndexed();
}

class Merger {
  private groups = new Map<string, { m: THREE.Material; geos: THREE.BufferGeometry[]; shadow: boolean }>();
  add(key: string, m: () => THREE.Material, geo: THREE.BufferGeometry, shadow = true) {
    let g = this.groups.get(key);
    if (!g) { g = { m: m(), geos: [], shadow }; this.groups.set(key, g); }
    const ng = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'uv'].includes(k)) ng.deleteAttribute(k);
    if (!ng.attributes.uv) ng.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
    g.geos.push(ng);
  }
  build(into: THREE.Group) {
    for (const g of this.groups.values()) {
      const merged = mergeGeometries(g.geos);
      if (!merged) continue;
      const m = new THREE.Mesh(merged, g.m);
      m.castShadow = g.shadow; m.receiveShadow = true;
      into.add(m);
    }
  }
}

const placed = (geo: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1) => geo.scale(sx, sy, sz).rotateY(ry).translate(x, y, z);

function addTree(mg: Merger, style: TreeStyle, x: number, top: number, z: number, i: number, y0: number) {
  const h = top - y0;
  const leaf = (c: string) => () => toon({ color: c });
  const trunkC = style === 'cactus' ? '#4a8a3a' : style === 'candy' ? '#f4f4f4' : style === 'palm' ? '#a8845a' : style === 'mush' ? '#f0e8d8' : style === 'dead' ? '#4a3a2e' : '#6b4a2a';
  mg.add('trunk' + trunkC, () => toon({ color: trunkC }), placed(new THREE.CylinderGeometry(style === 'cactus' ? 0.32 : 0.2, style === 'cactus' ? 0.32 : 0.3, h, 8), x, y0 + h / 2, z));
  const r = 1 + ((i * 37) % 10) / 20;
  if (style === 'round') mg.add('leafR', leaf('#4a9a3a'), placed(new THREE.IcosahedronGeometry(1.6 * r, 1), x, top + 0.6, z));
  else if (style === 'jungle') {
    mg.add('leafJ', leaf('#2e7a2a'), placed(new THREE.IcosahedronGeometry(2.1 * r, 1), x, top + 0.4, z, 0, 1, 0.6, 1));
    mg.add('leafJ2', leaf('#3e9a34'), placed(new THREE.IcosahedronGeometry(1.2 * r, 1), x + 0.8, top + 1, z - 0.4));
  } else if (style === 'pine') {
    for (let k = 0; k < 3; k++) mg.add('leafP', leaf('#2a6a40'), placed(new THREE.ConeGeometry(1.6 - k * 0.4, 1.8, 9), x, top - 0.6 + k * 1.0, z));
    mg.add('snowP', leaf('#f4f8fc'), placed(new THREE.ConeGeometry(0.5, 0.6, 9), x, top + 1.7, z));
  } else if (style === 'palm') {
    for (let k = 0; k < 6; k++) mg.add('leafPalm', leaf('#3a9a3a'), placed(new THREE.BoxGeometry(0.5, 0.06, 2.2).translate(0, 0, 1.1).rotateX(0.35), x, top, z, (k / 6) * Math.PI * 2 + i));
    mg.add('coco', leaf('#6a4a2a'), placed(new THREE.SphereGeometry(0.18, 8, 6), x + 0.2, top - 0.2, z));
  } else if (style === 'cactus') {
    mg.add('trunk' + trunkC, () => toon({ color: trunkC }), placed(new THREE.CylinderGeometry(0.18, 0.18, 0.9, 8), x + 0.45, y0 + h * 0.6 + 0.3, z));
    mg.add('trunk' + trunkC, () => toon({ color: trunkC }), placed(new THREE.CylinderGeometry(0.18, 0.18, 0.4, 8).rotateZ(Math.PI / 2), x + 0.3, y0 + h * 0.6, z));
  } else if (style === 'mush') {
    mg.add('cap' + (i % 2), leaf(i % 2 ? '#e0443c' : '#ffb040'), placed(new THREE.SphereGeometry(1.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), x, top - 0.1, z, 0, 1, 0.6, 1));
  } else if (style === 'candy') {
    const cols = ['#ff7eb6', '#7ed0ff', '#ffe066', '#9aff9a'];
    mg.add('lolly' + (i % 4), leaf(cols[i % 4]), placed(new THREE.CylinderGeometry(1.1, 1.1, 0.3, 20).rotateX(Math.PI / 2), x, top + 0.9, z, i));
  } else if (style === 'dead') {
    for (let k = 0; k < 3; k++) mg.add('trunk' + trunkC, () => toon({ color: trunkC }), placed(new THREE.CylinderGeometry(0.06, 0.1, 1.4, 6).translate(0, 0.7, 0).rotateZ(0.8), x, top - 0.6 - k * 0.5, z, k * 2.1 + i));
  } else if (style === 'coral') {
    mg.add('leafC', leaf('#ff8a65'), placed(new THREE.IcosahedronGeometry(1, 0), x, top, z));
  }
}

export interface MapView { g: THREE.Group; chests: { g: THREE.Group; lid: THREE.Group; glow: THREE.Mesh }[]; lava: THREE.Mesh[] }

export function buildMap(w: World): MapView {
  const g = new THREE.Group();
  const th = w.def.theme;
  const mg = new Merger();
  // the ground
  if (!w.def.void) {
    const size = w.half * 2 + 120;
    const gt = canvasTex(noiseCanvas(256, th.ground, [[th.ground2, 70, 6, 34], [shadeHex(th.ground, 0.8), 40, 3, 14]], 18, 3));
    gt.repeat.set(size / 12, size / 12);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), toon({ map: gt }));
    ground.receiveShadow = true;
    g.add(ground);
    // the edge of the map: a low wall all the way round
    const H = w.half;
    for (const [x, z, ww, dd] of [[0, -H - 0.3, H * 2 + 1.2, 0.6], [0, H + 0.3, H * 2 + 1.2, 0.6], [-H - 0.3, 0, 0.6, H * 2], [H + 0.3, 0, 0.6, H * 2]]) {
      mg.add('edge', () => toon({ color: shadeHex(th.wall, 0.8) }), new THREE.BoxGeometry(ww, 1.2, dd).translate(x, 0.6, z));
    }
  } else {
    // clouds far below the islands
    for (let i = 0; i < 40; i++) {
      const a = i * 2.4, r = 10 + (i * 7) % 80;
      mg.add('cloud', () => toon({ color: '#ffffff' }), placed(new THREE.IcosahedronGeometry(3 + (i % 4), 1), Math.cos(a) * r, -18 - (i % 5) * 3, Math.sin(a) * r, 0, 1.8, 0.6, 1.2), false);
    }
  }
  const brick = new Map<string, THREE.Texture>();
  const brickOf = (c: string) => { let t = brick.get(c); if (!t) { t = brickTex(c); brick.set(c, t); } return t; };
  const crate = crateTex();
  let car = 0;
  for (const b of w.boxes) {
    const geo = boxGeo(b);
    switch (b.k) {
      case 'crate': mg.add('crate', () => toon({ map: crate }), geo); break;
      case 'wall': { const c = b.c ?? th.wall; mg.add('wall' + c, () => toon({ map: brickOf(c) }), geo); break; }
      case 'stone': { const c = b.c ?? '#9a948a'; mg.add('stone' + c, () => toon({ map: brickOf(c) }), geo); break; }
      case 'slab': { const c = b.c ?? shadeHex(th.wall, 0.75); mg.add('slab' + c, () => toon({ color: c }), geo); break; }
      case 'stair': mg.add('stair', () => toon({ color: shadeHex(th.wall, 0.9) }), geo); break;
      case 'rock': {
        const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, h = b.y1 - b.y0;
        mg.add('rock', () => toon({ color: th.rock }), placed(new THREE.DodecahedronGeometry(0.5, 0), cx, b.y0 + h / 2, cz, cx, (b.x1 - b.x0) * 1.15, h * 1.1, (b.z1 - b.z0) * 1.15));
        break;
      }
      case 'trunk': {
        // tree trunks are drawn with the trees; mushroom stems and posts are drawn here
        const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, h = b.y1 - b.y0;
        if (b.c || b.x1 - b.x0 < 0.55) mg.add('post' + (b.c ?? ''), () => toon({ color: b.c ?? '#6b4a2a' }), new THREE.CylinderGeometry((b.x1 - b.x0) / 2, (b.x1 - b.x0) / 2, h, 10).translate(cx, b.y0 + h / 2, cz));
        break;
      }
      case 'glow': { const c = b.c ?? th.accent; mg.add('glow' + c, () => toon({ color: c, emissive: c, emissiveIntensity: 0.8 }), geo); break; }
      case 'hay': mg.add('hay', () => toon({ color: '#e8c860' }), geo); break;
      case 'ice': mg.add('ice', () => toon({ color: '#cdeeff', transparent: true, opacity: 0.85 }), geo); break;
      case 'candy': { const c = b.c ?? th.wall; mg.add('candy' + c, () => toon({ color: c }), geo); break; }
      case 'car': {
        const cols = ['#c8402a', '#2a6ad0', '#e0b030', '#4a4a4a', '#3aa04a'];
        const c = cols[car++ % cols.length];
        mg.add('car' + c, () => toon({ color: c }), geo);
        const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, along = b.x1 - b.x0 > b.z1 - b.z0;
        if (b.y0 < 0.1) for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const wx = cx + (along ? u * 1.4 : v * 0.96), wz = cz + (along ? v * 0.96 : u * 1.4);
          mg.add('wheel', () => toon({ color: '#151515' }), new THREE.CylinderGeometry(0.38, 0.38, 0.22, 12).rotateX(Math.PI / 2).rotateY(along ? 0 : Math.PI / 2).translate(wx, 0.38, wz));
        }
        break;
      }
      default: mg.add('other', () => toon({ color: th.wall }), geo);
    }
  }
  w.trees.forEach(([x, top, z], i) => {
    const trunk = w.boxes.find((b) => b.k === 'trunk' && Math.abs((b.x0 + b.x1) / 2 - x) < 0.01 && Math.abs((b.z0 + b.z1) / 2 - z) < 0.01);
    addTree(mg, th.tree, x, top, z, i, trunk?.y0 ?? 0);
  });
  // lava and water
  const lava: THREE.Mesh[] = [];
  for (const zn of w.zones) {
    if (zn.kind === 'water') {
      const m = new THREE.Mesh(new THREE.CircleGeometry(zn.r, 32).rotateX(-Math.PI / 2), new THREE.MeshToonMaterial({ color: '#3a8ad8', transparent: true, opacity: 0.78 }));
      m.position.set(zn.x, 0.04, zn.z);
      m.receiveShadow = true;
      g.add(m);
    } else {
      const m = new THREE.Mesh(new THREE.CircleGeometry(zn.r, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff6a1a' }));
      m.position.set(zn.x, 0.05, zn.z);
      g.add(m);
      const rim = new THREE.Mesh(new THREE.RingGeometry(zn.r, zn.r + 0.5, 32).rotateX(-Math.PI / 2), toon({ color: '#2a1a14' }));
      rim.position.set(zn.x, 0.06, zn.z);
      g.add(rim);
      lava.push(m);
    }
  }
  mg.build(g);
  const chests = w.chests.map(([x, y, z], i) => {
    const c = buildChest();
    c.g.position.set(x, y, z);
    c.g.rotation.y = (i * 1.3) % (Math.PI * 2);
    g.add(c.g);
    return c;
  });
  return { g, chests, lava };
}

function skyTexture(th: Theme) {
  const cv = document.createElement('canvas');
  cv.width = 16; cv.height = 256;
  const c = cv.getContext('2d')!;
  const gr = c.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, th.skyTop); gr.addColorStop(0.7, th.skyBottom); gr.addColorStop(1, th.skyBottom);
  c.fillStyle = gr; c.fillRect(0, 0, 16, 256);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Sky, fog and sunlight for a map. Returns the lights so they can be swapped with the map. */
export function setupLighting(scene: THREE.Scene, th: Theme, half: number, shadows: boolean): THREE.Object3D[] {
  scene.background = skyTexture(th);
  scene.fog = new THREE.FogExp2(th.fog, th.fogDensity);
  const hemi = new THREE.HemisphereLight(th.hemiSky, th.hemiGround, th.hemiI);
  const sun = new THREE.DirectionalLight(th.sun, th.sunI);
  sun.position.set(-30, 60, 25);
  sun.castShadow = shadows;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -half - 6; sc.right = sc.top = half + 6; sc.near = 10; sc.far = 160;
  sun.shadow.bias = -0.0006;
  scene.add(hemi, sun);
  const out: THREE.Object3D[] = [hemi, sun];
  if (th.night) {
    // stars on a big dome
    const pts: number[] = [];
    for (let i = 0; i < 900; i++) {
      const u = Math.random() * Math.PI * 2, v = Math.random() * 0.45 + 0.08;
      pts.push(Math.cos(u) * Math.cos(v) * 300, Math.sin(v) * 300, Math.sin(u) * Math.cos(v) * 300);
    }
    const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), new THREE.PointsMaterial({ color: '#ffffff', size: 1.4, sizeAttenuation: false, fog: false }));
    scene.add(stars);
    out.push(stars);
  }
  return out;
}
