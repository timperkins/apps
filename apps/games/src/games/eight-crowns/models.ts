// Eight Crowns' 3D models, all built in code: the eight heirs (Zombie Invasion's people, dressed as royals with
// their own weapons), Thornlings, Thorn Archers, iron golems, the Thorn Knight and the Hollow King, soldiers,
// wolves, griffins, the eight kinds of buildings, the Crown Altar, the town wall and the Throne of Thorns.
// Cartoon style like Zombie Invasion: toon shading plus dark outlines (render.ts).
import * as THREE from 'three';
import { blockGeo, buildPerson, chibify, mat, stout, toon, type Rig } from '../zombie-invasion/models';
import type { Character } from '../../hub/character';
import { HEIRS, type Role } from './world';

export { mat, toon };

export function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}
const glowMat = (color: string, strength = 1.4) => toon({ color, emissive: color, emissiveIntensity: strength });
const noOutline = (m: THREE.Material) => { m.userData.outlineParameters = { visible: false }; return m; };
export const beamMat = (color: string) => noOutline(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));

// ---------- textures ----------
function noiseCanvas(size: number, base: string, spots: [string, number, number, number][], grain = 22, seed0 = 7) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d')!;
  c.fillStyle = base;
  c.fillRect(0, 0, size, size);
  let seed = seed0;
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
export function tex(key: string, make: () => HTMLCanvasElement, rx = 1, ry = rx) {
  let t = texCache.get(key);
  if (!t) {
    t = new THREE.CanvasTexture(make());
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    texCache.set(key, t);
  }
  if (rx !== 1 || ry !== 1) { const r = t.clone(); r.repeat.set(rx, ry); r.needsUpdate = true; return r; }
  return t;
}
const stoneTex = () => tex('stone', () => {
  const cv = noiseCanvas(256, '#a8a294', [['#7a7468', 60, 3, 18], ['#c8c2b2', 40, 3, 14]], 24);
  const c = cv.getContext('2d')!;
  c.strokeStyle = 'rgba(60,55,48,.6)'; c.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    c.beginPath(); c.moveTo(0, y); c.lineTo(256, y); c.stroke();
    for (let x = (y / 32) % 2 ? 0 : 32; x < 256; x += 64) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 32); c.stroke(); }
  }
  return cv;
});
const plasterTex = () => tex('plaster', () => noiseCanvas(256, '#efe4cc', [['#d8c8a8', 50, 4, 20], ['#fff8e8', 30, 4, 16]], 14));
const roofTex = (color: string) => tex('roof' + color, () => {
  const cv = noiseCanvas(256, color, [['#000000', 30, 3, 12]], 18);
  const c = cv.getContext('2d')!;
  c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 2;
  for (let y = 0; y < 256; y += 21) {
    c.beginPath(); c.moveTo(0, y); c.lineTo(256, y); c.stroke();
    for (let x = (y / 21) % 2 ? 0 : 16; x < 256; x += 32) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 21); c.stroke(); }
  }
  return cv;
});
const woodTex = () => tex('wood', () => {
  const cv = noiseCanvas(256, '#8a6038', [['#5a3a20', 40, 2, 10]], 20);
  const c = cv.getContext('2d')!;
  c.strokeStyle = 'rgba(50,30,15,.45)';
  for (let y = 0; y < 256; y += 6) { c.lineWidth = Math.random() * 2; c.beginPath(); c.moveTo(0, y + Math.random() * 4); c.bezierCurveTo(80, y + 6, 170, y - 6, 256, y + Math.random() * 4); c.stroke(); }
  return cv;
});
const barkTex = () => tex('bark', () => {
  const cv = noiseCanvas(128, '#3a2c3a', [['#1c141c', 40, 2, 8], ['#5a3a5a', 20, 2, 6]], 26);
  const c = cv.getContext('2d')!;
  c.strokeStyle = 'rgba(20,10,20,.6)';
  for (let x = 0; x < 128; x += 7) { c.lineWidth = 1 + Math.random() * 2; c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + 6, 40, x - 6, 90, x + 3, 128); c.stroke(); }
  return cv;
});
const ironTex = () => tex('iron', () => {
  const cv = noiseCanvas(256, '#5a5e66', [['#3a3c42', 50, 3, 20], ['#7a7e86', 30, 2, 10], ['#6a4a30', 18, 2, 12]], 26);
  const c = cv.getContext('2d')!;
  c.fillStyle = 'rgba(30,30,34,.8)';
  for (let i = 0; i < 40; i++) { c.beginPath(); c.arc(Math.random() * 256, Math.random() * 256, 2.5, 0, 7); c.fill(); } // rivets
  c.strokeStyle = 'rgba(20,20,24,.6)'; c.lineWidth = 2;
  for (let y = 0; y < 256; y += 64) { c.beginPath(); c.moveTo(0, y); c.lineTo(256, y); c.stroke(); }
  return cv;
});

// ---------- the heirs ----------
function weapon(role: Role, color: string, glow: string): THREE.Group {
  const g = new THREE.Group();
  const steel = mat('#d8dde4', 0.25, 0.9), gold = mat('#e8c060', 0.3, 0.9), wood = toon({ map: woodTex(), color: '#c89a68' }), leather = mat('#5a3a22', 0.8);
  const gm = glowMat(glow, 1.6);
  switch (role) {
    case 'knight': {
      g.add(mesh(new THREE.BoxGeometry(0.06, 0.9, 0.015), steel, 0, 0.55, 0));
      g.add(mesh(new THREE.ConeGeometry(0.043, 0.12, 4).rotateY(Math.PI / 4).scale(1, 1, 0.35), steel, 0, 1.06, 0));
      g.add(mesh(new THREE.BoxGeometry(0.26, 0.04, 0.05), gold, 0, 0.1, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 8), leather, 0, 0.0, 0));
      g.add(mesh(new THREE.SphereGeometry(0.035, 10, 8), gold, 0, -0.09, 0));
      break;
    }
    case 'mage': case 'healer': {
      const len = role === 'mage' ? 1.4 : 0.9;
      g.add(mesh(new THREE.CylinderGeometry(0.022, 0.028, len, 8), wood, 0, len / 2 - 0.3, 0));
      g.add(mesh(new THREE.TorusGeometry(0.075, 0.015, 6, 16), gold, 0, len - 0.25, 0));
      const orb = mesh(new THREE.IcosahedronGeometry(role === 'mage' ? 0.08 : 0.06, 1), gm, 0, len - 0.25, 0);
      orb.name = 'orb';
      g.add(orb);
      if (role === 'mage') for (let i = 0; i < 3; i++) { const p = mesh(new THREE.ConeGeometry(0.02, 0.12, 5), glowMat('#cfe8ff', 1), Math.cos(i * 2.1) * 0.08, len - 0.12, Math.sin(i * 2.1) * 0.08); g.add(p); }
      break;
    }
    case 'ranger': {
      const bow = new THREE.TorusGeometry(0.55, 0.018, 6, 24, Math.PI * 0.9).rotateZ(Math.PI / 2 - Math.PI * 0.45);
      const b = mesh(bow, wood, 0, 0.3, 0);
      b.rotation.y = Math.PI / 2;
      g.add(b);
      const str = mesh(new THREE.CylinderGeometry(0.004, 0.004, 1.08, 4), mat('#eee'), 0, 0.3, 0.17);
      g.add(str);
      g.add(mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.16, 8), leather, 0, 0.3, 0.0));
      break;
    }
    case 'rogue': {
      for (const s of [0, 1]) {
        const d = new THREE.Group();
        d.add(mesh(new THREE.BoxGeometry(0.04, 0.4, 0.012), mat('#b8b0d8', 0.2, 0.9), 0, 0.27, 0));
        d.add(mesh(new THREE.ConeGeometry(0.028, 0.08, 4).scale(1, 1, 0.3), mat('#b8b0d8', 0.2, 0.9), 0, 0.51, 0));
        d.add(mesh(new THREE.BoxGeometry(0.14, 0.03, 0.04), mat('#3a2050'), 0, 0.06, 0));
        d.add(mesh(new THREE.SphereGeometry(0.02, 8, 6), gm, 0, -0.06, 0));
        d.position.set(s ? 0 : -0.04, 0, s ? 0 : -0.06);
        d.rotation.z = s ? 0 : 0.25;
        g.add(d);
      }
      break;
    }
    case 'bard': {
      const body = mesh(new THREE.SphereGeometry(0.17, 16, 12).scale(1, 1.2, 0.35), wood, 0, 0.12, 0);
      g.add(body);
      g.add(mesh(new THREE.CircleGeometry(0.05, 14), mat('#2a1a10'), 0, 0.14, 0.061));
      g.add(mesh(new THREE.BoxGeometry(0.05, 0.5, 0.04), wood, 0, 0.5, 0));
      g.add(mesh(new THREE.BoxGeometry(0.08, 0.1, 0.05), gold, 0, 0.78, 0));
      break;
    }
    case 'builder': {
      g.add(mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.8, 8), wood, 0, 0.3, 0));
      g.add(mesh(new THREE.BoxGeometry(0.34, 0.16, 0.16), steel, 0, 0.72, 0));
      g.add(mesh(new THREE.BoxGeometry(0.06, 0.17, 0.17), mat(color), 0.0, 0.72, 0));
      break;
    }
    case 'tamer': {
      g.add(mesh(new THREE.CylinderGeometry(0.02, 0.024, 1.6, 8), wood, 0, 0.4, 0));
      g.add(mesh(new THREE.ConeGeometry(0.05, 0.24, 4), steel, 0, 1.32, 0));
      g.add(mesh(new THREE.SphereGeometry(0.06, 8, 6).scale(1, 1.5, 1), mat('#e8e8f0', 0.9), 0, 1.12, 0)); // a fur tuft
      break;
    }
  }
  return g;
}

/** An heir: their own clothes, a thin gold circlet, a glowing shard pendant in their color and their weapon. */
export function buildHeir(i: number, extraLook?: Partial<Character>): Rig {
  const h = HEIRS[i];
  const rig = buildPerson({ ...h.look, ...extraLook });
  const gold = mat('#ecc65a', 0.3, 0.9);
  rig.head.add(mesh(blockGeo(0.296, 0.024, 0.262, 0.008), gold, 0, 0.215, -0.004));
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    rig.head.add(mesh(new THREE.ConeGeometry(0.014, 0.05, 4), gold, Math.sin(a) * 0.13, 0.242, 0.128));
  }
  rig.head.add(mesh(new THREE.OctahedronGeometry(0.022), glowMat(h.glow, 1.8), 0, 0.222, 0.135));
  // shoulder pauldrons and a belt, so they look like adventurers
  for (const s of [-1, 1]) rig.torso.add(mesh(new THREE.SphereGeometry(0.085, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.15, 0.8, 1.1), h.role === 'mage' || h.role === 'bard' || h.role === 'healer' ? mat(h.color, 0.7) : mat('#b8bcc4', 0.3, 0.8), 0.2 * s, 0.5, 0));
  rig.torso.add(mesh(blockGeo(0.396, 0.05, 0.228, 0.01), mat('#4a3020', 0.8), 0, 0.04, 0));
  rig.torso.add(mesh(new THREE.BoxGeometry(0.06, 0.05, 0.02), gold, 0, 0.04, 0.115));
  rig.torso.add(mesh(new THREE.OctahedronGeometry(0.035), glowMat(h.glow, 1.6), 0, 0.42, 0.13));
  // a tabard with the house color down the front
  rig.torso.add(mesh(new THREE.PlaneGeometry(0.16, 0.42), mat(h.color, 0.8, 0, { side: THREE.DoubleSide }), 0, 0.2, 0.118));
  if (h.role === 'tamer') rig.torso.add(mesh(new THREE.TorusGeometry(0.15, 0.06, 8, 18).rotateX(Math.PI / 2).scale(1, 1, 0.75), mat('#e8e8ee', 0.95), 0, 0.53, 0));
  const w = weapon(h.role, h.color, h.glow);
  w.rotation.x = Math.PI / 2;
  w.name = 'weapon';
  rig.hand[1].add(w);
  if (h.role === 'knight') {
    const sh = new THREE.Group();
    sh.add(mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 6).rotateX(Math.PI / 2).scale(1, 1.25, 1), mat(h.color, 0.6), 0, 0, 0));
    sh.add(mesh(new THREE.TorusGeometry(0.21, 0.02, 6, 6).scale(1, 1.25, 1), mat('#e8c060', 0.3, 0.9), 0, 0, 0.02));
    sh.add(mesh(new THREE.SphereGeometry(0.05, 10, 8), mat('#e8c060', 0.3, 0.9), 0, 0, 0.03));
    sh.position.set(-0.03, -0.05, 0.05);
    sh.rotation.y = -Math.PI / 2;
    rig.hand[0].add(sh);
  }
  chibify(rig);
  rig.root.scale.setScalar(h.scale);
  return rig;
}

/** A soldier from a barracks: blue tabard, helmet, spear and round shield. */
export function buildSoldier(): Rig {
  const rig = buildPerson({
    skin: '#e8b890', hair: 'short', hairColor: '#3a2010', shirt: 'jacket', shirtColor: '#5a6070', pants: 'pants', pantsColor: '#3a3e48',
    shoes: '#2a1a10', hat: 'none', hatColor: '#000', necklace: 'none', cape: 'none', capeColor: '#000', glasses: 'none', bg: '#000',
  }, { helmet: true });
  const steel = mat('#c0c6d0', 0.3, 0.85);
  rig.head.add(mesh(blockGeo(0.31, 0.12, 0.275, 0.04, 0.88), steel, 0, 0.25, 0));
  rig.head.add(mesh(blockGeo(0.022, 0.1, 0.02, 0.006), steel, 0, 0.165, 0.128));
  rig.torso.add(mesh(new THREE.PlaneGeometry(0.3, 0.5), mat('#2a4aa8', 0.8, 0, { side: THREE.DoubleSide }), 0, 0.22, 0.12));
  rig.torso.add(mesh(new THREE.CircleGeometry(0.06, 5), mat('#ecc65a', 0.3, 0.9), 0, 0.3, 0.123));
  const sp = new THREE.Group();
  sp.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.8, 6), toon({ map: woodTex(), color: '#c89a68' }), 0, 0.5, 0));
  sp.add(mesh(new THREE.ConeGeometry(0.04, 0.2, 4), steel, 0, 1.48, 0));
  sp.rotation.x = Math.PI / 2;
  rig.hand[1].add(sp);
  const sh = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 16).rotateZ(Math.PI / 2), mat('#2a4aa8', 0.6), 0, -0.05, 0.05);
  rig.hand[0].add(sh);
  return chibify(rig);
}

/** A villager at the feast (or walking in town). */
export function buildVillager(seed: number): Rig {
  const pick = <T,>(a: T[]) => a[Math.floor(((seed * 9301 + 49297) % 233280) / 233280 * a.length + a.length) % a.length];
  seed = (seed * 7 + 3) % 1000;
  return chibify(buildPerson({
    skin: pick(['#f6d7b8', '#f2c9a0', '#e0a878', '#c68a5a', '#9a6440', '#6b4428']), hair: pick(['short', 'long', 'ponytail', 'curly', 'none']),
    hairColor: pick(['#2a1a10', '#5a3618', '#a86b2d', '#d8d8d8', '#e8c66a']), shirt: pick(['tee', 'jacket', 'hoodie']),
    shirtColor: pick(['#a86a3a', '#6a8a4a', '#8a5a7a', '#c8b080', '#5a7aa0', '#b04a3a']), pants: pick(['pants', 'skirt', 'overalls']),
    pantsColor: pick(['#4a3a2a', '#3a3a4a', '#5a4a3a']), shoes: '#3a2a1a', hat: pick(['none', 'none', 'beanie', 'cap']), hatColor: pick(['#a04030', '#406040', '#c0a060']),
    necklace: 'none', cape: 'none', capeColor: '#000', glasses: 'none', bg: '#000',
  }));
}

/** Old Maren, the royal steward: grey hair, a long blue dress and a shawl, with a walking stick. */
export function buildMaren(): Rig {
  const rig = buildPerson({
    skin: '#e8c0a0', hair: 'ponytail', hairColor: '#d8d8d8', shirt: 'jacket', shirtColor: '#3a4a7a', pants: 'skirt', pantsColor: '#2a3a6a',
    shoes: '#2a1a10', hat: 'none', hatColor: '#000', necklace: 'scarf', cape: 'cape', capeColor: '#8a3a4a', glasses: 'round', bg: '#000',
  });
  const st = new THREE.Group();
  st.add(mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.3, 6), toon({ map: woodTex(), color: '#a07850' }), 0, 0.2, 0));
  st.add(mesh(new THREE.SphereGeometry(0.04, 8, 6), mat('#ecc65a', 0.3, 0.9), 0, 0.86, 0));
  st.rotation.x = Math.PI / 2;
  rig.hand[1].add(st);
  chibify(rig);
  rig.root.scale.setScalar(0.95);
  return rig;
}

/** The Thorn Knight (rank 0) or the Hollow King (rank 1): a big person in black, thorny armor. */
export function buildDarkKnight(rank: 0 | 1): { rig: Rig; helmet: THREE.Material } {
  const rig = buildPerson({
    skin: '#e8c0a0', hair: 'short', hairColor: '#4a2a14', shirt: 'jacket', shirtColor: '#24222a', pants: 'pants', pantsColor: '#1c1a20',
    shoes: '#141218', hat: 'none', hatColor: '#000', necklace: 'none', cape: 'long', capeColor: rank ? '#4a1a2a' : '#2a1a2a', glasses: 'none', bg: '#000',
  }, { helmet: true });
  const armor = toon({ map: ironTex(), color: '#3a3842' });
  const thorn = mat('#1a1418', 0.6, 0.3);
  const helmet = toon({ map: ironTex(), color: '#34323c' });
  const eyes = glowMat(rank ? '#ff3a5a' : '#c040ff', 2.2);
  helmet.userData.helmet = true; eyes.userData.helmet = true;
  rig.head.add(mesh(blockGeo(0.32, 0.31, 0.285, 0.05, 0.92), helmet, 0, 0.145, 0));
  rig.head.add(mesh(new THREE.BoxGeometry(0.16, 0.022, 0.03), eyes, 0, 0.14, 0.15));
  for (let k = 0; k < (rank ? 9 : 5); k++) {
    const a = (k / (rank ? 9 : 5)) * Math.PI * 2;
    const sp = mesh(new THREE.ConeGeometry(0.022, rank ? 0.2 : 0.12, 5), rank ? mat('#2a1a22', 0.5, 0.4) : helmet, Math.sin(a) * 0.12, 0.32, Math.cos(a) * 0.11);
    sp.rotation.set(Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4);
    rig.head.add(sp);
  }
  rig.torso.add(mesh(blockGeo(0.42, 0.54, 0.26, 0.03), armor, 0, 0.3, 0));
  for (const s of [-1, 1]) {
    rig.torso.add(mesh(new THREE.SphereGeometry(0.12, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.2, 0.9, 1.1), armor, 0.23 * s, 0.5, 0));
    for (let k = 0; k < 3; k++) { const c = mesh(new THREE.ConeGeometry(0.025, 0.16, 5), thorn, 0.25 * s + s * k * 0.03, 0.6, -0.03 + k * 0.04); c.rotation.z = -s * 0.6; rig.torso.add(c); }
  }
  // thorny vines wrapped around the armor
  for (let k = 0; k < 10; k++) {
    const a = k * 1.3;
    const c = mesh(new THREE.ConeGeometry(0.02, 0.1, 4), thorn, Math.sin(a) * 0.21, 0.08 + k * 0.045, Math.cos(a) * 0.15);
    c.rotation.set(Math.cos(a) * 1.2, 0, -Math.sin(a) * 1.2);
    rig.torso.add(c);
  }
  const sw = new THREE.Group();
  if (rank) {
    // the little wooden toy sword, still in his hand
    sw.add(mesh(new THREE.BoxGeometry(0.05, 0.5, 0.02), toon({ map: woodTex(), color: '#d8b080' }), 0, 0.33, 0));
    sw.add(mesh(new THREE.BoxGeometry(0.2, 0.035, 0.035), toon({ map: woodTex(), color: '#b08050' }), 0, 0.08, 0));
    // and a great thorn blade in the other
    const big = new THREE.Group();
    big.add(mesh(new THREE.BoxGeometry(0.1, 1.4, 0.025), mat('#2a2230', 0.3, 0.6), 0, 0.8, 0));
    big.add(mesh(new THREE.BoxGeometry(0.03, 1.3, 0.03), glowMat('#ff3a5a', 1.2), 0, 0.8, 0.012));
    big.add(mesh(new THREE.BoxGeometry(0.34, 0.06, 0.06), thorn, 0, 0.1, 0));
    big.rotation.x = Math.PI / 2;
    rig.hand[1].add(big);
    sw.rotation.x = Math.PI / 2;
    rig.hand[0].add(sw);
  } else {
    sw.add(mesh(new THREE.BoxGeometry(0.08, 1.1, 0.02), mat('#4a4650', 0.3, 0.8), 0, 0.65, 0));
    sw.add(mesh(new THREE.BoxGeometry(0.3, 0.05, 0.05), thorn, 0, 0.1, 0));
    sw.rotation.x = Math.PI / 2;
    rig.hand[1].add(sw);
  }
  stout(rig);
  rig.root.scale.setScalar(rank ? 1.75 : 1.35);
  return { rig, helmet };
}

// ---------- monsters (their own simple rigs) ----------
export interface MRig { root: THREE.Group; body: THREE.Group; head: THREE.Group; arms: THREE.Group[]; legs: THREE.Group[]; kind: number; phase: number; core?: THREE.Mesh }

function thornBody(r: number, m: THREE.Material, spikes: number, spikeM: THREE.Material) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(r, 16, 12).scale(1, 1.15, 0.95), m));
  for (let i = 0; i < spikes; i++) {
    const a = i * 2.39996, y = 1 - (i / (spikes - 1)) * 2;
    const rr = Math.sqrt(1 - y * y);
    const dir = new THREE.Vector3(Math.cos(a) * rr, y * 1.1, Math.sin(a) * rr).normalize();
    if (dir.z > 0.6 && Math.abs(dir.y) < 0.4) continue; // keep the face clear
    const sp = mesh(new THREE.ConeGeometry(r * 0.13, r * 0.55, 5), spikeM, dir.x * r, dir.y * r * 1.1, dir.z * r * 0.95);
    sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.add(sp);
  }
  return g;
}

/** Thornlings (kind 0) and Thorn Archers (kind 1): little twisted bramble creatures with big glowing eyes. */
export function buildThornling(archer: boolean): MRig {
  const root = new THREE.Group();
  const bark = toon({ map: barkTex(), color: archer ? '#7a5a8a' : '#6a5a6a' });
  const spike = mat(archer ? '#2a1a30' : '#2a1e24', 0.7);
  const eye = glowMat(archer ? '#ffb040' : '#c060ff', 2);
  const body = new THREE.Group();
  body.position.y = archer ? 0.75 : 0.6;
  body.add(thornBody(archer ? 0.32 : 0.36, bark, 18, spike));
  root.add(body);
  const head = new THREE.Group();
  head.position.set(0, archer ? 0.38 : 0.12, archer ? 0.05 : 0.2);
  if (archer) { head.add(thornBody(0.2, bark, 10, spike)); }
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(archer ? 0.055 : 0.075, 12, 10), eye, 0.09 * s, archer ? 0.03 : 0.06, archer ? 0.16 : 0.14));
    head.add(mesh(new THREE.SphereGeometry(archer ? 0.02 : 0.028, 8, 6), mat('#140a18'), 0.09 * s, archer ? 0.03 : 0.06, archer ? 0.205 : 0.205));
  }
  head.add(mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 12, Math.PI).rotateZ(Math.PI), mat('#140a18'), 0, archer ? -0.06 : -0.05, archer ? 0.17 : 0.2));
  body.add(head);
  const arms: THREE.Group[] = [], legs: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(0.3 * s, 0.05, 0);
    a.add(mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.42, 6), bark, 0, -0.2, 0));
    for (let k = 0; k < 3; k++) { const c = mesh(new THREE.ConeGeometry(0.014, 0.1, 4), spike, (k - 1) * 0.025, -0.44, 0.02); c.rotation.x = Math.PI; a.add(c); }
    body.add(a); arms.push(a);
    const l = new THREE.Group();
    l.position.set(0.14 * s, archer ? 0.45 : 0.32, 0);
    l.add(mesh(new THREE.CylinderGeometry(0.045, 0.03, archer ? 0.45 : 0.32, 6), bark, 0, archer ? -0.22 : -0.16, 0));
    l.add(mesh(new THREE.SphereGeometry(0.06, 8, 6).scale(1, 0.6, 1.5), bark, 0, archer ? -0.44 : -0.31, 0.03));
    root.add(l); legs.push(l);
  }
  if (archer) {
    const bow = mesh(new THREE.TorusGeometry(0.36, 0.018, 5, 18, Math.PI * 0.9).rotateZ(Math.PI / 2 - Math.PI * 0.45), mat('#3a2420', 0.8), 0, -0.3, 0.1);
    bow.rotation.y = Math.PI / 2;
    arms[0].add(bow);
  }
  return { root, body, head, arms, legs, kind: archer ? 1 : 0, phase: Math.random() * 10 };
}

/** An iron golem: huge, blocky, riveted iron with an orange glowing core. */
export function buildGolem(): MRig {
  const root = new THREE.Group();
  const iron = toon({ map: ironTex(), color: '#7a7e88' });
  const dark = toon({ map: ironTex(), color: '#4a4c54' });
  const core = glowMat('#ff8a2a', 2.4);
  const body = new THREE.Group();
  body.position.y = 2.1;
  body.add(mesh(new THREE.BoxGeometry(1.7, 1.5, 1.1), iron, 0, 0.3, 0));
  body.add(mesh(new THREE.BoxGeometry(1.3, 0.6, 0.9), dark, 0, -0.6, 0));
  const c = mesh(new THREE.IcosahedronGeometry(0.28, 1), core, 0, 0.35, 0.5);
  body.add(c);
  body.add(mesh(new THREE.TorusGeometry(0.32, 0.06, 6, 16), dark, 0, 0.35, 0.56));
  for (const s of [-1, 1]) body.add(mesh(new THREE.BoxGeometry(0.6, 0.35, 0.9), dark, 0.95 * s, 0.95, 0)); // shoulders
  for (let k = 0; k < 4; k++) body.add(mesh(new THREE.ConeGeometry(0.08, 0.4, 5), dark, -0.5 + k * 0.33, 1.15, -0.2));
  const head = new THREE.Group();
  head.position.set(0, 1.25, 0.15);
  head.add(mesh(new THREE.BoxGeometry(0.62, 0.5, 0.56), iron, 0, 0, 0));
  for (const s of [-1, 1]) head.add(mesh(new THREE.BoxGeometry(0.14, 0.07, 0.04), core, 0.14 * s, 0.04, 0.29));
  head.add(mesh(new THREE.BoxGeometry(0.7, 0.1, 0.6), dark, 0, 0.27, 0));
  body.add(head);
  root.add(body);
  const arms: THREE.Group[] = [], legs: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(1.05 * s, 0.75, 0);
    a.add(mesh(new THREE.BoxGeometry(0.45, 1.0, 0.45), iron, 0, -0.5, 0));
    a.add(mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62), dark, 0, -1.25, 0.05));
    body.add(a); arms.push(a);
    const l = new THREE.Group();
    l.position.set(0.45 * s, 1.35, 0);
    l.add(mesh(new THREE.BoxGeometry(0.55, 1.25, 0.6), dark, 0, -0.62, 0));
    l.add(mesh(new THREE.BoxGeometry(0.66, 0.2, 0.8), iron, 0, -1.25, 0.08));
    root.add(l); legs.push(l);
  }
  return { root, body, head, arms, legs, kind: 2, phase: Math.random() * 10, core: c };
}

/** A grey wolf (Mira's pack). */
export function buildWolf(): MRig {
  const root = new THREE.Group();
  const fur = mat('#8a8e98', 0.95), light = mat('#d8dae0', 0.95), dark = mat('#3a3c44');
  const body = new THREE.Group();
  body.position.y = 0.62;
  body.add(mesh(new THREE.CapsuleGeometry(0.22, 0.6, 6, 12).rotateX(Math.PI / 2), fur));
  body.add(mesh(new THREE.SphereGeometry(0.2, 12, 10).scale(1, 0.9, 1), light, 0, -0.06, 0.32));
  const tail = mesh(new THREE.ConeGeometry(0.09, 0.5, 8).rotateX(-Math.PI / 2 - 0.5), fur, 0, 0.12, -0.55);
  body.add(tail);
  const head = new THREE.Group();
  head.position.set(0, 0.2, 0.52);
  head.add(mesh(new THREE.SphereGeometry(0.17, 14, 12), fur));
  head.add(mesh(new THREE.ConeGeometry(0.09, 0.26, 10).rotateX(Math.PI / 2), light, 0, -0.04, 0.2));
  head.add(mesh(new THREE.SphereGeometry(0.03, 8, 6), dark, 0, -0.02, 0.33));
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.ConeGeometry(0.06, 0.15, 4), fur, 0.09 * s, 0.17, -0.02));
    head.add(mesh(new THREE.SphereGeometry(0.025, 8, 6), glowMat('#a0d8ff', 1.2), 0.07 * s, 0.05, 0.13));
  }
  body.add(head);
  root.add(body);
  const legs: THREE.Group[] = [];
  for (const [x, z] of [[-0.13, 0.3], [0.13, 0.3], [-0.13, -0.3], [0.13, -0.3]]) {
    const l = new THREE.Group();
    l.position.set(x, 0.55, z);
    l.add(mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.55, 6), fur, 0, -0.27, 0));
    root.add(l); legs.push(l);
  }
  return { root, body, head, arms: [], legs, kind: 11, phase: Math.random() * 10 };
}

/** Bram's ballista: a wooden frame with a giant crossbow on top. */
export function buildBallista(): MRig {
  const root = new THREE.Group();
  const wood = toon({ map: woodTex(), color: '#b88a58' });
  const steel = mat('#a8aeb8', 0.3, 0.8);
  for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) { const leg = mesh(new THREE.BoxGeometry(0.12, 1.1, 0.12), wood, x * 0.8, 0.5, z * 0.8); leg.rotation.set(z * 0.3, 0, -x * 0.3); root.add(leg); }
  const body = new THREE.Group();
  body.position.y = 1.1;
  body.add(mesh(new THREE.BoxGeometry(0.22, 0.18, 1.6), wood, 0, 0, 0));
  const arc = mesh(new THREE.TorusGeometry(0.9, 0.05, 6, 20, Math.PI * 0.8).rotateZ(Math.PI * 0.1), wood, 0, 0, 0.5);
  arc.rotation.x = Math.PI / 2;
  body.add(arc);
  body.add(mesh(new THREE.ConeGeometry(0.05, 0.3, 6).rotateX(Math.PI / 2), steel, 0, 0.1, 0.95));
  body.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.4, 5).rotateX(Math.PI / 2), wood, 0, 0.1, 0.2));
  root.add(body);
  return { root, body, head: body, arms: [], legs: [], kind: 12, phase: 0 };
}

/** A griffin: eagle head and wings, lion body. Shown under a hero who is flying. */
export function buildGriffin(color = '#f4ecdc'): THREE.Group & { wings?: THREE.Group[] } {
  const g = new THREE.Group() as THREE.Group & { wings?: THREE.Group[] };
  const feather = mat(color, 0.9), lion = mat('#d8a860', 0.9), beak = mat('#f0b830', 0.4), dark = mat('#2a1a10');
  g.add(mesh(new THREE.CapsuleGeometry(0.42, 1.2, 8, 14).rotateX(Math.PI / 2), lion, 0, 0, -0.1));
  g.add(mesh(new THREE.SphereGeometry(0.5, 14, 12).scale(1, 1, 1.1), feather, 0, 0.1, 0.55));
  const head = new THREE.Group();
  head.position.set(0, 0.55, 1.05);
  head.add(mesh(new THREE.SphereGeometry(0.3, 14, 12), feather));
  head.add(mesh(new THREE.ConeGeometry(0.11, 0.36, 8).rotateX(Math.PI / 2 + 0.4), beak, 0, -0.06, 0.3));
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), dark, 0.15 * s, 0.07, 0.2));
    const tuft = mesh(new THREE.ConeGeometry(0.06, 0.28, 5), feather, 0.13 * s, 0.28, -0.1);
    tuft.rotation.x = -0.6;
    head.add(tuft);
  }
  g.add(head);
  const wings: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(0.35 * s, 0.3, 0.35);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.quadraticCurveTo(1.2, 0.5, 2.4, 0.15); shape.lineTo(2.1, -0.25); shape.lineTo(1.7, -0.15); shape.lineTo(1.4, -0.55); shape.lineTo(1.0, -0.4); shape.lineTo(0.6, -0.8); shape.lineTo(0, -0.6);
    const wm = mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).scale(s, 1, 1), new THREE.MeshToonMaterial({ color, side: THREE.DoubleSide }), 0, 0, 0);
    w.add(wm);
    g.add(w); wings.push(w);
  }
  for (const [x, z] of [[-0.25, 0.6], [0.25, 0.6], [-0.25, -0.6], [0.25, -0.6]]) g.add(mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.5, 6), z > 0 ? beak : lion, x, -0.45, z));
  const tail = mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.8, 6).rotateX(-1.1), lion, 0, 0.1, -0.95);
  g.add(tail);
  g.wings = wings;
  return g;
}

/** Poses a monster. */
/** The later army: battering ram (5), war drummer (6), fog wraith (7), the Briar Witch (8) and the Iron Colossus (9). */
export function buildLater(kind: number): MRig {
  if (kind === 9) {
    // a golem twice over, with a furnace heart, a crown of chimneys and a hammer hand
    const r = buildGolem(), dark = toon({ map: ironTex(), color: '#3a3238' }), hot = glowMat('#ff5a1a', 2.6);
    for (const s of [-1, 1]) {
      r.body.add(mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.9, 8), dark, 0.55 * s, 1.45, -0.35), mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 8), hot, 0.55 * s, 1.92, -0.35));
      r.body.add(mesh(new THREE.ConeGeometry(0.2, 0.7, 6).rotateZ(-s * 0.9), dark, 1.3 * s, 1.35, 0));
    }
    r.body.add(mesh(new THREE.BoxGeometry(1.1, 0.12, 0.06), hot, 0, -0.1, 0.57), mesh(new THREE.BoxGeometry(0.8, 0.1, 0.06), hot, 0, -0.32, 0.57));
    r.arms[0].add(mesh(new THREE.BoxGeometry(1.1, 0.8, 0.8), dark, 0, -1.7, 0.1), mesh(new THREE.BoxGeometry(1.16, 0.14, 0.86), hot, 0, -1.7, 0.1));
    r.root.scale.setScalar(1.5);
    return r;
  }
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), arms: THREE.Group[] = [], legs: THREE.Group[] = [];
  root.add(body);
  const bark = toon({ map: barkTex(), color: '#6a5060' }), spike = mat('#2a1e24', 0.7);
  if (kind === 5) {
    const wood = toon({ map: woodTex(), color: '#7a5636' }), iron = toon({ map: ironTex(), color: '#6a6e78' });
    body.position.y = 1;
    for (const s of [-1, 1]) {
      body.add(mesh(new THREE.BoxGeometry(0.16, 0.2, 3), wood, 0.85 * s, 0, 0), mesh(new THREE.BoxGeometry(0.14, 1.5, 0.14), wood, 0.85 * s, 0.7, 0.9), mesh(new THREE.BoxGeometry(0.14, 1.5, 0.14), wood, 0.85 * s, 0.7, -0.9));
      const roof = mesh(new THREE.BoxGeometry(1.35, 0.1, 2.9), bark, 0.55 * s, 1.65, 0);
      roof.rotation.z = -s * 0.6;
      body.add(roof);
      for (const z of [1, -1]) { const w = new THREE.Group(); w.position.set(1.05 * s, 0.42, z); w.add(mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 14).rotateZ(Math.PI / 2), wood), mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 8).rotateZ(Math.PI / 2), iron)); root.add(w); legs.push(w); }
    }
    head.position.set(0, 0.55, 0);
    head.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 3.4, 12).rotateX(Math.PI / 2), wood, 0, 0, 0.3), mesh(new THREE.ConeGeometry(0.42, 0.8, 8).rotateX(Math.PI / 2), iron, 0, 0, 2.3));
    for (const s of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(0.08, 8, 6), glowMat('#c060ff', 2), 0.2 * s, 0.16, 2.1));
    body.add(head);
  } else if (kind === 7) {
    // a hooded scrap of fog with long sleeves
    const fog = new THREE.MeshToonMaterial({ color: '#8a9ab8', transparent: true, opacity: 0.62, emissive: '#5a6a9a', emissiveIntensity: 0.5 });
    noOutline(fog);
    body.position.y = 0.95;
    body.add(mesh(new THREE.ConeGeometry(0.42, 1.5, 12, 1, true), fog, 0, -0.1, 0));
    head.position.set(0, 0.7, 0.04);
    head.add(mesh(new THREE.SphereGeometry(0.27, 14, 12), fog), mesh(new THREE.ConeGeometry(0.24, 0.5, 10).rotateX(-0.5), fog, 0, 0.24, -0.12));
    for (const s of [-1, 1]) { head.add(mesh(new THREE.SphereGeometry(0.055, 8, 6), glowMat('#9affff', 2.4), 0.1 * s, 0, 0.23)); const a = new THREE.Group(); a.position.set(0.3 * s, 0.35, 0.05); a.add(mesh(new THREE.ConeGeometry(0.12, 0.8, 8), fog, 0, -0.3, 0)); body.add(a); arms.push(a); }
    body.add(head);
  } else {
    const witch = kind === 8, k = witch ? 1 : 0.85, eye = glowMat(witch ? '#7aff6a' : '#ffb040', 2.2);
    const robe = toon({ color: witch ? '#3a2a4a' : '#7a3a3a' });
    body.position.y = 0.95 * k;
    body.add(witch ? mesh(new THREE.ConeGeometry(0.55, 1.5, 14), robe, 0, -0.15, 0) : thornBody(0.4, bark, 14, spike));
    head.position.set(0, witch ? 0.75 : 0.42, 0.06);
    head.add(thornBody(0.27, bark, 10, spike));
    for (const s of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(0.06, 10, 8), eye, 0.11 * s, 0.04, 0.21));
    if (witch) {
      head.add(mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.05, 18), robe, 0, 0.2, 0), mesh(new THREE.ConeGeometry(0.28, 0.8, 12).rotateX(-0.25), robe, 0, 0.58, -0.08), mesh(new THREE.TorusGeometry(0.27, 0.04, 6, 16).rotateX(Math.PI / 2), glowMat('#7aff6a', 1.2), 0, 0.25, 0));
      for (let i = 0; i < 7; i++) body.add(mesh(new THREE.SphereGeometry(0.09, 8, 6), mat(i % 2 ? '#c03a6a' : '#7aff6a', 0.6), Math.sin(i) * 0.4, -0.75 + (i % 3) * 0.12, Math.cos(i) * 0.4));
    } else {
      // a big drum on its belly
      body.add(mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.42, 18).rotateX(1.2), toon({ color: '#b3402a' }), 0, 0, 0.55), mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 18).rotateX(1.2), toon({ color: '#f0e0c0' }), 0, 0.08, 0.76));
    }
    for (const s of [-1, 1]) {
      const a = new THREE.Group();
      a.position.set(0.38 * s, 0.22, 0.05);
      a.add(mesh(new THREE.CylinderGeometry(0.05, 0.035, 0.55, 6), witch ? robe : bark, 0, -0.26, 0));
      if (witch && s > 0) a.add(mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.7, 6).rotateX(Math.PI / 2), bark, 0, -0.5, 0.2), mesh(new THREE.IcosahedronGeometry(0.17, 0), glowMat('#7aff6a', 2.4), 0, -0.5, 1.1));
      if (!witch) a.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6).rotateX(Math.PI / 2), mat('#e0c090'), 0, -0.5, 0.2), mesh(new THREE.SphereGeometry(0.07, 8, 6), mat('#e0c090'), 0, -0.5, 0.46));
      body.add(a); arms.push(a);
      if (!witch) { const l = new THREE.Group(); l.position.set(0.16 * s, 0.4, 0); l.add(mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.4, 6), bark, 0, -0.2, 0)); root.add(l); legs.push(l); }
    }
    body.add(head);
    root.scale.setScalar(witch ? 1.45 : 1.1);
  }
  return { root, body, head, arms, legs, kind, phase: Math.random() * 10 };
}

/** What a better building gets on top: gold trim, banners and lanterns, and its crest on a flagpole. */
export function dressBuilding(g: THREE.Group, lv: number, crest: string) {
  const gold = toon({ color: '#ffd050', emissive: '#8a5a10', emissiveIntensity: 0.4 });
  g.scale.multiplyScalar(lv === 0 ? 1 : lv === 1 ? 1.1 : 1.2);
  if (!lv) return;
  for (let i = 0; i < (lv > 1 ? 8 : 4); i++) {
    const a = (i / (lv > 1 ? 8 : 4)) * Math.PI * 2 + 0.4;
    g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), gold, Math.cos(a) * 2.9, 0.55, Math.sin(a) * 2.9), mesh(new THREE.SphereGeometry(0.17, 10, 8), glowMat('#ffd880', 1.8), Math.cos(a) * 2.9, 1.2, Math.sin(a) * 2.9));
  }
  if (lv < 2) return;
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 7, 6), gold, 2.4, 3.5, 2.2));
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#3a1a5a'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#ffd050'; x.lineWidth = 10; x.strokeRect(5, 5, 118, 118);
  x.font = '76px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(crest, 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  g.add(mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }), 3.3, 6.1, 2.2));
}

export function animateM(r: MRig, t: number, speed: number, attack: number) {
  const p = t * (r.kind === 2 ? 3.2 : r.kind === 11 ? 12 : 9) + r.phase;
  const walk = Math.min(1, speed / 2.5);
  if (r.kind >= 5 && r.kind <= 8) {
    const hit = attack > 0 ? Math.sin(attack * Math.PI) : 0;
    if (r.kind === 5) { r.legs.forEach((w) => { w.rotation.x = t * speed * 1.6; }); r.head.position.z = hit * 1.3 - Math.sin(t * 2) * 0.1; return; }
    r.body.position.y = (r.kind === 6 ? 0.8 : 0.95) + Math.sin(t * (r.kind === 7 ? 2.4 : 4) + r.phase) * (r.kind === 7 ? 0.14 : 0.04);
    r.body.rotation.x = walk * 0.15;
    if (r.legs.length) { const q = Math.sin(p) * 0.6 * walk; r.legs[0].rotation.x = q; r.legs[1].rotation.x = -q; }
    if (r.kind === 6) { r.arms[0].rotation.x = -0.9 - Math.max(0, Math.sin(t * 8)) * 0.8; r.arms[1].rotation.x = -0.9 - Math.max(0, -Math.sin(t * 8)) * 0.8; }
    else r.arms.forEach((a, i) => { a.rotation.x = -0.6 - hit * 1.4 + Math.sin(t * 2 + i) * 0.1; });
    return;
  }
  const sw = Math.sin(p) * 0.6 * walk;
  if (r.kind === 11) {
    r.legs[0].rotation.x = sw; r.legs[1].rotation.x = -sw; r.legs[2].rotation.x = -sw; r.legs[3].rotation.x = sw;
    r.body.position.y = 0.62 + Math.abs(Math.sin(p)) * 0.05 * walk;
    r.head.rotation.x = attack * 0.4 - 0.1;
    return;
  }
  if (r.kind === 12) { r.body.rotation.x = -attack * 0.1; return; }
  if (r.legs.length) { r.legs[0].rotation.x = sw; r.legs[1].rotation.x = -sw; }
  const base = r.kind === 2 ? 2.1 : r.kind === 1 ? 0.75 : 0.6;
  r.body.position.y = base + Math.abs(Math.cos(p)) * (r.kind === 2 ? 0.08 : 0.05) * walk + Math.sin(t * 2 + r.phase) * 0.02;
  r.body.rotation.z = Math.sin(p * 0.5) * 0.06 * walk;
  if (r.kind === 2) {
    const lift = attack > 0 ? Math.sin(attack * Math.PI) : 0;
    r.arms[0].rotation.x = -sw * 0.6 - lift * 2.4; r.arms[1].rotation.x = sw * 0.6 - lift * 2.4;
    r.body.rotation.x = lift * 0.3;
    if (r.core) r.core.rotation.y = t * 2;
  } else if (r.kind === 1) {
    r.arms[0].rotation.set(-1.4 - attack * 0.2, 0, -0.2); r.arms[1].rotation.set(-1.3 + attack * 0.6, 0, 0.3);
  } else {
    const k = attack > 0 ? Math.sin(attack * Math.PI) : 0;
    r.arms[0].rotation.x = -sw - k * 1.8; r.arms[1].rotation.x = sw - k * 1.8;
    r.body.rotation.x = 0.15 + k * 0.3;
  }
}

// ---------- buildings ----------
const BANNER_GEO = new THREE.PlaneGeometry(0.9, 1.8, 1, 6);
export function banner(color: string, sigil?: string) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 5, 6), mat('#5a3a22'), 0, 2.5, 0));
  g.add(mesh(new THREE.SphereGeometry(0.1, 8, 6), mat('#ecc65a', 0.3, 0.9), 0, 5.05, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5).rotateZ(Math.PI / 2), mat('#5a3a22'), 0.5, 4.7, 0));
  let m: THREE.Material = mat(color, 0.85, 0, { side: THREE.DoubleSide });
  if (sigil) {
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 128;
    const c = cv.getContext('2d')!;
    c.fillStyle = color; c.fillRect(0, 0, 64, 128);
    c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, 0, 64, 10);
    c.strokeStyle = '#ecc65a'; c.lineWidth = 4; c.strokeRect(4, 4, 56, 112);
    c.font = '38px serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(sigil, 32, 58);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    m = toon({ map: t, side: THREE.DoubleSide });
  }
  const flag = mesh(BANNER_GEO, m, 0.5, 3.75, 0.02);
  flag.name = 'flag';
  g.add(flag);
  return g;
}

function house(w: number, d: number, h: number, roof: string, wall = plasterTex()) {
  const g = new THREE.Group();
  const stone = toon({ map: stoneTex(), color: '#b8b0a0' });
  const plaster = toon({ map: wall, color: '#ffffff' });
  const beam = toon({ map: woodTex(), color: '#6a4a2a' });
  g.add(mesh(new THREE.BoxGeometry(w + 0.3, 0.6, d + 0.3), stone, 0, 0.3, 0));
  g.add(mesh(new THREE.BoxGeometry(w, h, d), plaster, 0, 0.6 + h / 2, 0));
  // timber frame
  for (const s of [-1, 1]) {
    for (const s2 of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.16, h, 0.16), beam, (w / 2) * s, 0.6 + h / 2, (d / 2) * s2));
    g.add(mesh(new THREE.BoxGeometry(w + 0.1, 0.14, 0.16), beam, 0, 0.6 + h * 0.55, (d / 2 + 0.01) * s));
    const x1 = mesh(new THREE.BoxGeometry(0.12, h * 0.62, 0.1), beam, w * 0.25 * s, 0.6 + h * 0.28, d / 2 + 0.03);
    x1.rotation.z = 0.5 * s;
    g.add(x1);
  }
  // pitched roof
  const roofM = toon({ map: roofTex(roof), color: '#ffffff' });
  const rh = h * 0.7;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 - 0.4, 0); shape.lineTo(0, rh); shape.lineTo(w / 2 + 0.4, 0); shape.lineTo(-w / 2 - 0.4, 0);
  const rg = new THREE.ExtrudeGeometry(shape, { depth: d + 0.6, bevelEnabled: false });
  rg.translate(0, 0, -(d + 0.6) / 2);
  g.add(mesh(rg, roofM, 0, 0.6 + h, 0));
  // door and windows
  g.add(mesh(new THREE.BoxGeometry(0.9, 1.5, 0.08), toon({ map: woodTex(), color: '#8a5a30' }), 0, 0.6 + 0.75, d / 2 + 0.05));
  const glass = toon({ color: '#ffd890', emissive: '#ffb050', emissiveIntensity: 0.5 });
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.6, 0.6, 0.06), glass, w * 0.3 * s, 0.6 + h * 0.75, d / 2 + 0.04));
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.6, 0.1), beam, w * 0.3 * s, 0.6 + h * 0.75, d / 2 + 0.07));
  }
  return g;
}

/** Each building kind, built facing +z (its door). */
export function buildBuilding(kind: number): THREE.Group & { spin?: THREE.Object3D } {
  let g: THREE.Group & { spin?: THREE.Object3D };
  const stone = toon({ map: stoneTex(), color: '#c0b8a8' });
  const wood = toon({ map: woodTex(), color: '#b08050' });
  switch (kind) {
    case 0: { // cottage
      g = house(4, 3.4, 2.6, '#b8583a');
      g.add(mesh(new THREE.BoxGeometry(0.6, 1.8, 0.6), stone, 1.2, 4.3, -0.6));
      for (let i = 0; i < 6; i++) g.add(mesh(new THREE.SphereGeometry(0.22, 8, 6), mat(['#ff7eb6', '#ffd23f', '#e0443c'][i % 3], 0.9), -1.6 + i * 0.6, 0.75, 2.05));
      break;
    }
    case 1: { // bakery
      g = house(4.6, 3.6, 2.8, '#c06a3a');
      g.add(mesh(new THREE.BoxGeometry(0.8, 2.6, 0.8), stone, -1.4, 4.4, -0.4));
      const sign = new THREE.Group();
      sign.add(mesh(new THREE.BoxGeometry(1.2, 0.7, 0.08), wood));
      sign.add(mesh(new THREE.CapsuleGeometry(0.17, 0.5, 4, 8).rotateZ(Math.PI / 2), mat('#d89040', 0.8), 0, 0, 0.08));
      sign.position.set(1.4, 2.6, 2.2);
      g.add(sign);
      g.add(mesh(new THREE.BoxGeometry(1.4, 0.9, 0.3), glowMat('#ff8a30', 0.9), -1.2, 1.1, 1.85)); // the oven's glow
      break;
    }
    case 2: { // windmill
      g = new THREE.Group();
      g.add(mesh(new THREE.CylinderGeometry(1.4, 2.0, 6, 10), stone, 0, 3, 0));
      g.add(mesh(new THREE.ConeGeometry(1.75, 1.8, 10), toon({ map: roofTex('#7a4a2a') }), 0, 6.9, 0));
      g.add(mesh(new THREE.BoxGeometry(0.9, 1.5, 0.1), toon({ map: woodTex(), color: '#8a5a30' }), 0, 0.75, 1.9));
      const spin = new THREE.Group();
      spin.position.set(0, 5.4, 1.75);
      spin.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 8).rotateX(Math.PI / 2), wood));
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group();
        arm.rotation.z = (i * Math.PI) / 2;
        arm.add(mesh(new THREE.BoxGeometry(0.12, 4, 0.08), wood, 0, 2, 0.2));
        arm.add(mesh(new THREE.BoxGeometry(0.9, 3.2, 0.04), mat('#f4ecd8', 0.9, 0, { side: THREE.DoubleSide }), 0.5, 2.3, 0.22));
        spin.add(arm);
      }
      g.add(spin);
      g.spin = spin;
      break;
    }
    case 3: { // market
      g = new THREE.Group();
      const colors = ['#e0443c', '#3c7be0', '#f0c43a', '#3cb85a'];
      for (let i = 0; i < 3; i++) {
        const stall = new THREE.Group();
        stall.position.set((i - 1) * 2.4, 0, i === 1 ? -0.6 : 0.4);
        for (const [x, z] of [[-0.9, -0.7], [0.9, -0.7], [-0.9, 0.7], [0.9, 0.7]]) stall.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), wood, x, 1.2, z));
        stall.add(mesh(new THREE.BoxGeometry(2, 0.8, 1.2), wood, 0, 0.6, 0.1));
        for (let s = 0; s < 6; s++) stall.add(mesh(new THREE.BoxGeometry(0.34, 0.05, 1.8), mat(s % 2 ? '#ffffff' : colors[i], 0.8), -0.85 + s * 0.34, 2.5 - Math.abs(s - 2.5) * 0.06, 0));
        for (let f = 0; f < 5; f++) stall.add(mesh(new THREE.SphereGeometry(0.13, 8, 6), mat(['#e04030', '#f0a020', '#60c040', '#d0c040', '#a04080'][(f + i) % 5]), -0.6 + f * 0.3, 1.1, 0.4));
        g.add(stall);
      }
      break;
    }
    case 4: { // barracks
      g = new THREE.Group();
      g.add(mesh(new THREE.BoxGeometry(5.2, 3.2, 4), stone, 0, 1.6, 0));
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.5, 0.6, 0.5), stone, -2.4 + i * 0.8, 3.5, 1.75 * s));
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.5, 0.6, 0.5), stone, 2.35 * s, 3.5, -1.6 + i * 0.8));
      g.add(mesh(new THREE.BoxGeometry(1.4, 2, 0.1), toon({ map: woodTex(), color: '#6a4020' }), 0, 1, 2.02));
      g.add(mesh(new THREE.PlaneGeometry(1.2, 2.2), mat('#2a4aa8', 0.8, 0, { side: THREE.DoubleSide }), 1.9, 2, 2.03));
      g.add(mesh(new THREE.PlaneGeometry(1.2, 2.2), mat('#2a4aa8', 0.8, 0, { side: THREE.DoubleSide }), -1.9, 2, 2.03));
      for (let i = 0; i < 4; i++) { const sp = mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 5), wood, 2.8, 1.1, -1.2 + i * 0.4); sp.rotation.z = -0.25; g.add(sp); }
      break;
    }
    case 5: { // watchtower
      g = new THREE.Group();
      g.add(mesh(new THREE.CylinderGeometry(1.2, 1.5, 7, 8), stone, 0, 3.5, 0));
      g.add(mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.4, 8), stone, 0, 7.2, 0));
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.add(mesh(new THREE.BoxGeometry(0.5, 0.7, 0.4), stone, Math.cos(a) * 1.55, 7.7, Math.sin(a) * 1.55)); }
      g.add(mesh(new THREE.ConeGeometry(1.5, 2.2, 8), toon({ map: roofTex('#3a5a9a') }), 0, 9.6, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 5), wood, 0, 11.3, 0));
      g.add(mesh(new THREE.PlaneGeometry(0.8, 0.5), mat('#e0443c', 0.8, 0, { side: THREE.DoubleSide }), 0.4, 11.7, 0));
      g.add(mesh(new THREE.BoxGeometry(0.7, 1.4, 0.1), toon({ map: woodTex(), color: '#6a4020' }), 0, 0.7, 1.45));
      break;
    }
    case 6: { // forge
      g = house(4.4, 3.4, 2.4, '#5a5a62', tex('soot', () => noiseCanvas(256, '#c8b8a0', [['#6a5a4a', 50, 4, 20]], 16)));
      g.add(mesh(new THREE.BoxGeometry(1.1, 3.2, 1.1), stone, 1.3, 4.0, -0.5));
      g.add(mesh(new THREE.BoxGeometry(1.6, 0.9, 0.9), glowMat('#ff6a20', 1.4), -0.8, 0.9, 2.2));
      g.add(mesh(new THREE.BoxGeometry(0.8, 0.35, 0.4), mat('#3a3a40', 0.3, 0.8), 1.3, 1.1, 2.5)); // anvil
      g.add(mesh(new THREE.BoxGeometry(0.3, 0.5, 0.3), mat('#3a3a40', 0.3, 0.8), 1.3, 0.75, 2.5));
      break;
    }
    default: { // griffin roost
      g = new THREE.Group();
      g.add(mesh(new THREE.CylinderGeometry(2.6, 3, 1.2, 12), stone, 0, 0.6, 0));
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.add(mesh(new THREE.CylinderGeometry(0.2, 0.25, 4.5, 8), stone, Math.cos(a) * 2.3, 3.4, Math.sin(a) * 2.3)); }
      g.add(mesh(new THREE.ConeGeometry(3.3, 2.2, 12, 1, true), toon({ map: roofTex('#6a3a8a'), side: THREE.DoubleSide }), 0, 6.6, 0));
      g.add(mesh(new THREE.TorusGeometry(1.4, 0.35, 8, 18).rotateX(Math.PI / 2), mat('#a08050', 1), 0, 1.4, 0)); // the nest
      const gr = buildGriffin();
      gr.scale.setScalar(0.9);
      gr.position.set(0, 2.1, 0);
      gr.rotation.y = 0.5;
      g.add(gr);
      break;
    }
  }
  return g;
}

/** An empty plot: stones around a dirt square with a little sign. */
export function buildPlot(color: string) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(3.1, 3.1, 0.12, 24), mat('#8a7458', 1), 0, 0.06, 0));
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; g.add(mesh(new THREE.DodecahedronGeometry(0.28), mat('#a8a294', 0.9), Math.cos(a) * 3.1, 0.15, Math.sin(a) * 3.1)); }
  const post = new THREE.Group();
  post.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 5), mat('#6a4a2a'), 0, 0.6, 0));
  post.add(mesh(new THREE.BoxGeometry(0.8, 0.5, 0.06), mat(color, 0.8), 0, 1.15, 0));
  post.position.set(0, 0, 2.6);
  g.add(post);
  const ring = mesh(new THREE.RingGeometry(2.6, 2.85, 32).rotateX(-Math.PI / 2), noOutline(new THREE.MeshBasicMaterial({ color: '#fff2a0', transparent: true, opacity: 0.5 })), 0, 0.14, 0);
  ring.name = 'ring';
  g.add(ring);
  return g;
}

// ---------- the Crown Altar ----------
export function buildAltar(): { g: THREE.Group; shards: THREE.Mesh[]; crown: THREE.Group } {
  const g = new THREE.Group();
  const marble = toon({ map: tex('marble', () => noiseCanvas(256, '#e8e2d8', [['#c8c0b0', 40, 4, 30], ['#ffffff', 30, 4, 20]], 10)), color: '#ffffff' });
  const gold = mat('#ecc65a', 0.3, 0.9);
  // a round mosaic floor with a gold star
  g.add(mesh(new THREE.CylinderGeometry(9, 9.3, 0.12, 48), marble, 0, 0.06, 0));
  const star = new THREE.Shape();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 2.2 : 6.5; if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r); else star.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.add(mesh(new THREE.ShapeGeometry(star).rotateX(-Math.PI / 2), gold, 0, 0.13, 0));
  g.add(mesh(new THREE.TorusGeometry(8.3, 0.06, 6, 64).rotateX(Math.PI / 2), gold, 0, 0.13, 0));
  // steps and pedestal
  g.add(mesh(new THREE.CylinderGeometry(2.8, 3.2, 0.5, 8), marble, 0, 0.55, 0));
  g.add(mesh(new THREE.CylinderGeometry(1.1, 1.5, 1.6, 8), marble, 0, 1.6, 0));
  g.add(mesh(new THREE.CylinderGeometry(1.6, 1.2, 0.3, 8), marble, 0, 2.5, 0));
  // the floating, broken crown: 8 pieces in a circle; each lights up when its shard comes home
  const crown = new THREE.Group();
  crown.position.y = 4.4;
  const shards: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const piece = new THREE.Group();
    piece.position.set(Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0);
    piece.rotation.y = -a;
    piece.add(mesh(new THREE.BoxGeometry(0.12, 0.45, 0.7), gold, 0, 0, 0));
    piece.add(mesh(new THREE.ConeGeometry(0.12, 0.45, 4), gold, 0, 0.42, 0));
    const gem = mesh(new THREE.OctahedronGeometry(0.17), toon({ color: '#555', emissive: '#000' }), 0.09, 0.02, 0);
    piece.add(gem);
    shards.push(gem);
    crown.add(piece);
  }
  g.add(crown);
  return { g, shards, crown };
}

// ---------- scenery ----------
export function pineParts() {
  const trunk = new THREE.CylinderGeometry(0.2, 0.3, 2.2, 7).translate(0, 1.1, 0);
  const leaves = [new THREE.ConeGeometry(2, 3.2, 9).translate(0, 3.2, 0), new THREE.ConeGeometry(1.6, 2.8, 9).translate(0, 4.6, 0), new THREE.ConeGeometry(1.1, 2.4, 9).translate(0, 5.9, 0)];
  return { trunk, leaves };
}
export function oakParts() {
  const trunk = new THREE.CylinderGeometry(0.28, 0.42, 2.6, 7).translate(0, 1.3, 0);
  const leaves = [new THREE.IcosahedronGeometry(1.9, 1).translate(0, 3.6, 0), new THREE.IcosahedronGeometry(1.4, 1).translate(1.2, 3.0, 0.3), new THREE.IcosahedronGeometry(1.3, 1).translate(-1.0, 3.2, -0.5), new THREE.IcosahedronGeometry(1.2, 1).translate(0.2, 4.6, 0.4)];
  return { trunk, leaves };
}
export { stoneTex, woodTex, barkTex, plasterTex, roofTex, noiseCanvas, glowMat, noOutline };
