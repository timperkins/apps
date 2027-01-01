// People built to lifelike proportions: guests, staff and the player (the hotel manager).
import * as THREE from 'three';
import { ball, box, canvasTexture, compact, cyl, mat, soft, surface, type Kind } from './kit';

export interface Look {
  outfit: string;
  skin: string;
  hair?: string;
  hat?: 'none' | 'cap' | 'sunhat' | 'beanie' | 'manager' | 'bellhop';
  hatColor?: string;
  bag?: string | null;
  legs?: string;
  bowTie?: string;
  mop?: boolean;
}

export interface Person {
  root: THREE.Group;
  body: THREE.Group; // bobs while walking
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
}

const shade = (color: string, k: number) => `#${new THREE.Color(color).multiplyScalar(k).getHexString()}`;

const limbs = new Map<string, THREE.BufferGeometry>();
/** A tapered limb hanging down from the origin, rounded at both ends. */
function limb(top: number, bottom: number, len: number) {
  const key = `${top},${bottom},${len}`;
  let g = limbs.get(key);
  if (g) return g;
  const pts: THREE.Vector2[] = [];
  for (let k = 0; k <= 5; k++) pts.push(new THREE.Vector2(Math.sin((k / 5) * 1.571) * bottom, -len - Math.cos((k / 5) * 1.571) * bottom * 0.6));
  for (let k = 0; k <= 6; k++) {
    const u = k / 6;
    pts.push(new THREE.Vector2(bottom + (top - bottom) * u + Math.sin(u * Math.PI) * top * 0.1, -len * (1 - u)));
  }
  for (let k = 1; k <= 5; k++) pts.push(new THREE.Vector2(Math.cos((k / 5) * 1.571) * top, Math.sin((k / 5) * 1.571) * top * 0.7));
  g = new THREE.LatheGeometry(pts, 14);
  limbs.set(key, g);
  return g;
}

function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}

const torsoGeo = (() => {
  const line = [[0.02, 0.84], [0.165, 0.86], [0.178, 0.95], [0.16, 1.08], [0.172, 1.2], [0.198, 1.34], [0.2, 1.43], [0.17, 1.5], [0.1, 1.55], [0.055, 1.58]];
  const curve = new THREE.SplineCurve(line.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.LatheGeometry(curve.getPoints(26), 26, Math.PI);
  g.scale(1.08, 1, 0.72);
  g.computeVertexNormals();
  return g;
})();

const skins = new Map<string, THREE.MeshStandardMaterial>();

/** Shirt, jacket or dress uniform, painted flat and wrapped round the chest. The front is the middle. */
function clothes(look: Look) {
  const suit = look.hat === 'manager' || look.hat === 'bellhop';
  const kind = suit ? 'suit' : look.mop || look.hat === 'cap' ? 'polo' : ['shirt', 'stripes', 'plain'][look.outfit.charCodeAt(2) % 3];
  const key = `${look.outfit}${kind}${look.bowTie ?? ''}`;
  let m = skins.get(key);
  if (m) return m;
  const map = canvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = look.outfit;
    g.fillRect(0, 0, w, h);
    // soft folds
    for (let k = 0; k < 26; k++) {
      const x = (k * 83) % w, y = (k * 47) % h;
      const s = g.createLinearGradient(x - 16, 0, x + 16, 0);
      const dark = k % 2 ? '0,0,0' : '255,255,255';
      s.addColorStop(0, `rgba(${dark},0)`);
      s.addColorStop(0.5, `rgba(${dark},0.09)`);
      s.addColorStop(1, `rgba(${dark},0)`);
      g.fillStyle = s;
      g.fillRect(x - 16, y - 30, 32, 90);
    }
    const mid = w / 2;
    if (suit) {
      g.fillStyle = '#f4f1ea';
      g.beginPath();
      g.moveTo(mid - 36, 0);
      g.lineTo(mid + 36, 0);
      g.lineTo(mid, 128);
      g.fill();
      for (const s of [-1, 1]) {
        g.fillStyle = shade(look.outfit, 0.62);
        g.beginPath();
        g.moveTo(mid + s * 34, 0);
        g.lineTo(mid + s * 62, 34);
        g.lineTo(mid + s * 48, 46);
        g.lineTo(mid + s * 54, 58);
        g.lineTo(mid, 132);
        g.fill();
      }
      g.fillStyle = 'rgba(0,0,0,0.4)';
      g.fillRect(mid - 1, 130, 2, h);
      g.fillStyle = '#e4bd62';
      for (const y of [146, 172, 198]) {
        g.beginPath();
        g.arc(mid + 9, y, 4.5, 0, 7);
        g.fill();
      }
      g.fillStyle = shade(look.outfit, 0.7);
      g.fillRect(mid - 82, 176, 44, 6);
      g.fillRect(mid + 38, 176, 44, 6);
      g.fillStyle = '#f4f1ea';
      g.fillRect(mid + 46, 82, 24, 7);
    } else {
      if (kind === 'stripes') {
        g.fillStyle = 'rgba(255,255,255,0.72)';
        for (let y = 70; y < h; y += 34) g.fillRect(0, y, w, 13);
      }
      if (kind !== 'stripes') {
        g.fillStyle = 'rgba(0,0,0,0.28)';
        g.fillRect(mid - 1, 20, 2, kind === 'polo' ? 70 : h);
        g.fillStyle = '#efe9dc';
        for (let y = 34; y < (kind === 'polo' ? 90 : h - 30); y += 27) {
          g.beginPath();
          g.arc(mid + 6, y, 3, 0, 7);
          g.fill();
        }
      }
      g.fillStyle = shade(look.outfit, 0.72);
      g.fillRect(0, 0, w, 22);
      g.fillRect(0, h - 40, w, 4);
    }
    g.fillStyle = '#2c211b';
    g.fillRect(0, h - 26, w, 14);
    g.fillStyle = '#d3b05a';
    g.fillRect(mid - 9, h - 28, 18, 18);
  });
  m = surface(new THREE.MeshStandardMaterial({ map }), 'cloth');
  skins.set(key, m);
  return m;
}

/** A face painted on a skin-coloured wrap that goes round the head. */
function faceOf(skin: string, hair: string, id: number) {
  const key = `${skin}${hair}${id}`;
  let m = skins.get(key);
  if (m) return m;
  const map = canvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = skin;
    g.fillRect(0, 0, w, h);
    const x = w * 0.25;
    const soften = (cx: number, cy: number, r: number, c: string) => {
      const s = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      s.addColorStop(0, c);
      s.addColorStop(1, c.replace(/[\d.]+\)$/, '0)'));
      g.fillStyle = s;
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
    };
    for (const s of [-1, 1]) {
      soften(x + s * 33, 156, 24, 'rgba(196,72,52,0.3)');
      soften(x + s * 24, 120, 22, 'rgba(60,25,15,0.38)');
      // the white of the eye, the iris and a catch of light
      g.fillStyle = '#f3eee8';
      g.beginPath();
      g.ellipse(x + s * 24, 123, 12, 7.5, 0, 0, 7);
      g.fill();
      g.fillStyle = ['#4a2f1c', '#3f6076', '#4b5c33'][id % 3];
      g.beginPath();
      g.arc(x + s * 23, 123, 7, 0, 7);
      g.fill();
      g.fillStyle = '#0c0808';
      g.beginPath();
      g.arc(x + s * 23, 123, 3.6, 0, 7);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(x + s * 23 + 2, 120, 1.8, 0, 7);
      g.fill();
      g.strokeStyle = '#1d1310';
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(x + s * 24, 123, 13, 8.5, 0, Math.PI * 1.05, Math.PI * 1.95);
      g.stroke();
      g.strokeStyle = shade(hair, 0.75);
      g.lineWidth = 5.5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x + s * 11, 107);
      g.quadraticCurveTo(x + s * 26, 98, x + s * 39, 108);
      g.stroke();
    }
    soften(x, 152, 13, 'rgba(70,25,15,0.35)');
    g.fillStyle = '#a5483f';
    g.beginPath();
    g.moveTo(x - 18, 168);
    g.quadraticCurveTo(x, 172, x + 18, 168);
    g.quadraticCurveTo(x, 186, x - 18, 168);
    g.fill();
    g.fillStyle = '#f6f0e8';
    g.beginPath();
    g.moveTo(x - 13, 170);
    g.quadraticCurveTo(x, 174, x + 13, 170);
    g.quadraticCurveTo(x, 178, x - 13, 170);
    g.fill();
  });
  m = new THREE.MeshStandardMaterial({ map, roughness: 0.62 });
  m.userData.keep = true;
  skins.set(key, m);
  return m;
}

export function makePerson(look: Look, scale = 1): Person {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.scale.setScalar(scale * 1.12);

  const suit = look.hat === 'manager' || look.hat === 'bellhop';
  const id = (parseInt(look.outfit.slice(1), 16) + parseInt(look.skin.slice(1), 16)) % 97;
  const hair = look.hair ?? ['#2b1d16', '#4a3020', '#17120f'][id % 3];
  const shorts = !suit && !look.mop && look.hat === 'sunhat';
  const legs = look.legs ?? (suit ? shade(look.outfit, 0.45) : ['#39465c', '#6b5a45', '#34343a', '#4d5b6e'][id % 4]);
  const skin = mat(look.skin, 'skin');
  const trousers = mat(legs, 'cloth');

  const legL = new THREE.Group();
  const legR = new THREE.Group();
  for (const [leg, s] of [[legL, -1], [legR, 1]] as const) {
    leg.position.set(s * 0.09, 0.92, 0);
    if (shorts) {
      part(leg, limb(0.098, 0.09, 0.4), trousers, 0, 0, 0);
      part(leg, limb(0.066, 0.045, 0.45), skin, 0, -0.38, 0);
    } else part(leg, limb(0.098, 0.066, 0.8), trousers, 0, 0, 0);
    soft(leg, 0.125, 0.1, 0.29, suit ? '#1a1514' : ['#e9e4da', '#6a4630', '#2b2b30'][id % 3], 'leather', 0, -0.92, 0.045, 0.045);
    soft(leg, 0.13, 0.03, 0.3, suit ? '#0d0b0a' : '#cfc8bb', 'plain', 0, -0.925, 0.045, 0.012);
  }
  root.add(legL, legR);

  part(body, torsoGeo, clothes(look), 0, 0, 0);
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  const sleeve = mat(look.outfit, 'cloth');
  const long = suit || id % 3 === 0;
  for (const [arm, s] of [[armL, -1], [armR, 1]] as const) {
    arm.position.set(s * 0.225, 1.455, 0);
    arm.rotation.z = s * 0.1;
    part(arm, limb(0.07, 0.056, 0.27), sleeve, 0, 0, 0);
    const lower = new THREE.Group();
    lower.position.y = -0.29;
    lower.rotation.x = -0.28;
    part(lower, limb(0.05, 0.036, 0.25), long ? sleeve : skin, 0, 0, 0);
    if (suit) cyl(lower, 0.043, 0.043, 0.03, '#f4f1ea', 0, -0.275, 0, 14, 'cloth');
    const hand = ball(lower, 1, look.skin, 0, -0.325, 0.005, 'skin');
    hand.scale.set(0.034, 0.062, 0.046);
    const thumb = ball(lower, 1, look.skin, -s * 0.028, -0.3, 0.03, 'skin');
    thumb.scale.set(0.014, 0.034, 0.016);
    arm.add(lower);
  }
  body.add(armL, armR);

  // neck and head
  cyl(body, 0.055, 0.064, 0.14, look.skin, 0, 1.52, 0, 14, 'skin');
  const head = new THREE.Group();
  head.position.set(0, 1.765, 0.01);
  head.scale.setScalar(1.12); // a touch large, so faces read from the high camera
  body.add(head);
  const skull = ball(head, 1, look.skin, 0, 0, 0);
  skull.material = faceOf(look.skin, hair, id);
  skull.scale.set(0.122, 0.158, 0.138);
  const nose = ball(head, 1, look.skin, 0, -0.018, 0.137, 'skin');
  nose.scale.set(0.017, 0.03, 0.022);
  for (const s of [-1, 1]) {
    const ear = ball(head, 1, look.skin, s * 0.121, -0.012, -0.005, 'skin');
    ear.scale.set(0.014, 0.034, 0.022);
  }
  hairdo(head, hair, id, look.hat !== undefined && look.hat !== 'none');
  hatOn(head, look);

  if (look.bowTie) {
    for (const s of [-1, 1]) {
      const wing = soft(body, 0.075, 0.055, 0.03, look.bowTie, 'cloth', s * 0.04, 1.47, 0.118, 0.014);
      wing.rotation.z = s * 0.18;
    }
    soft(body, 0.026, 0.032, 0.036, shade(look.bowTie, 0.75), 'cloth', 0, 1.482, 0.12, 0.01);
  }
  if (look.bag) suitcase(body, look.bag);
  if (look.mop) {
    cyl(body, 0.018, 0.018, 1.55, '#b98d5c', 0.42, 0.08, 0.24, 10, 'wood');
    for (let k = 0; k < 9; k++) {
      const strand = part(body, limb(0.026, 0.018, 0.2), mat(k % 2 ? '#e8e2d2' : '#cfc7b4', 'cloth'), 0.42, 0.2, 0.24);
      strand.rotation.set(Math.cos(k * 0.7) * 0.75, 0, Math.sin(k * 0.7) * 0.75);
    }
  }
  for (const p of [legL, legR, armL, armR]) compact(p);
  compact(body, [armL, armR]);
  return { root, body, legL, legR, armL, armR };
}

function hairdo(head: THREE.Object3D, color: string, id: number, hat: boolean) {
  const m = mat(color, 'fur');
  const add = (sx: number, sy: number, sz: number, y: number, z: number, x = 0) => {
    const h = ball(head, 1, color, x, y, z, 'fur');
    h.material = m;
    h.scale.set(sx, sy, sz);
    return h;
  };
  add(0.13, 0.13, 0.132, hat ? 0.0 : 0.045, -0.032);
  const style = id % 4;
  if (!hat) {
    add(0.127, 0.075, 0.13, 0.105, -0.004);
    const quiff = add(0.095, 0.035, 0.05, 0.128, 0.078, style % 2 ? 0.022 : -0.022);
    quiff.rotation.z = style % 2 ? -0.2 : 0.2;
  }
  if (style === 1) add(0.128, 0.19, 0.075, -0.09, -0.085);
  if (style === 2 && !hat) add(0.06, 0.06, 0.06, 0.15, -0.11);
  if (style === 3 && hat) add(0.06, 0.12, 0.05, -0.12, -0.13);
}

function hatOn(head: THREE.Object3D, look: Look) {
  const color = look.hatColor ?? '#264653';
  const cloth: Kind = 'cloth';
  switch (look.hat) {
    case 'cap': {
      const dome = ball(head, 1, color, 0, 0.075, -0.012, cloth);
      dome.scale.set(0.137, 0.112, 0.146);
      const brim = cyl(head, 0.112, 0.112, 0.014, color, 0, 0.062, 0.115, 26, cloth);
      brim.scale.z = 1.05;
      brim.rotation.x = 0.16;
      ball(head, 0.012, color, 0, 0.187, -0.012, cloth);
      break;
    }
    case 'sunhat': {
      const straw = '#dcbf85';
      const brim = cyl(head, 0.285, 0.3, 0.012, straw, 0, 0.078, 0, 34, cloth);
      brim.rotation.x = 0.05;
      const top = ball(head, 1, straw, 0, 0.09, 0, cloth);
      top.scale.set(0.142, 0.12, 0.15);
      cyl(head, 0.144, 0.15, 0.035, color, 0, 0.09, 0, 30, cloth);
      break;
    }
    case 'beanie': {
      const dome = ball(head, 1, color, 0, 0.07, -0.014, 'fur');
      dome.scale.set(0.139, 0.13, 0.148);
      cyl(head, 0.139, 0.143, 0.05, shade(color, 0.8), 0, 0.04, -0.01, 26, 'fur');
      ball(head, 0.036, '#ece6da', 0, 0.212, -0.014, 'fur');
      break;
    }
    case 'manager':
      cyl(head, 0.222, 0.222, 0.012, color, 0, 0.07, 0, 34, cloth);
      cyl(head, 0.137, 0.129, 0.19, color, 0, 0.075, 0, 30, cloth);
      cyl(head, 0.133, 0.133, 0.038, '#c9a14a', 0, 0.082, 0, 30, cloth);
      break;
    case 'bellhop':
      cyl(head, 0.118, 0.126, 0.1, color, 0, 0.09, 0, 28, cloth);
      cyl(head, 0.128, 0.128, 0.014, '#c9a14a', 0, 0.093, 0, 28, 'gold');
      ball(head, 0.014, '#c9a14a', 0, 0.196, 0, 'gold');
      break;
  }
}

/** A hard-shell travel case with ribs, wheels and a pull handle. */
function suitcase(body: THREE.Object3D, color: string) {
  const g = new THREE.Group();
  g.position.set(0.47, 0.03, 0.02);
  body.add(g);
  soft(g, 0.24, 0.6, 0.4, color, 'gloss', 0, 0.03, 0, 0.06);
  for (const z of [-0.12, -0.04, 0.04, 0.12]) soft(g, 0.252, 0.5, 0.022, shade(color, 0.8), 'gloss', 0, 0.08, z, 0.01);
  for (const z of [-0.12, 0.12]) {
    cyl(g, 0.01, 0.01, 0.3, '#b9bec4', 0, 0.62, z, 8, 'chrome');
    for (const x of [-0.07, 0.07]) {
      const wheel = cyl(g, 0.03, 0.03, 0.025, '#1c1c1e', x, 0, z, 12);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.y = 0.02;
    }
  }
  soft(g, 0.04, 0.035, 0.3, '#232326', 'leather', 0, 0.91, 0, 0.015);
  box(g, 0.02, 0.05, 0.1, '#d9d2c3', 0.12, 0.45, 0);
}

/** Swing arms and legs while walking; settle when standing. */
export function animatePerson(p: Person, moving: boolean, t: number) {
  const swing = Math.sin(t * 11);
  const target = moving ? swing * 0.62 : 0;
  p.legL.rotation.x += (target - p.legL.rotation.x) * 0.4;
  p.legR.rotation.x += (-target - p.legR.rotation.x) * 0.4;
  p.armL.rotation.x += (-target * 0.75 - p.armL.rotation.x) * 0.4;
  p.armR.rotation.x += (target * 0.75 - p.armR.rotation.x) * 0.4;
  p.body.position.y = moving ? -Math.abs(swing) * 0.035 : Math.sin(t * 1.8) * 0.006;
  p.body.rotation.y = moving ? swing * 0.06 : 0;
  p.body.rotation.x = moving ? 0.05 : 0;
}

/** Turn smoothly towards a heading (radians, 0 = facing +z). */
export function turnTowards(obj: THREE.Object3D, heading: number, k = 0.25) {
  let d = heading - obj.rotation.y;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  obj.rotation.y += d * k;
}

export const PLAYER2_LOOK: Look = { outfit: '#ef6c00', skin: '#a86b4c', hat: 'manager', hatColor: '#ef6c00', bowTie: '#81d4fa' };
export const PLAYER_LOOK: Look = { outfit: '#5e35b1', skin: '#e8b48f', hat: 'manager', hatColor: '#5e35b1', bowTie: '#ffd54f' };

/** One look per player slot (P1..P8), each in its own colour. */
export const PLAYER_LOOKS: Look[] = [
  PLAYER_LOOK,
  PLAYER2_LOOK,
  { outfit: '#2e7d32', skin: '#f1c27d', hat: 'manager', hatColor: '#2e7d32', bowTie: '#ffeb3b' },
  { outfit: '#c2185b', skin: '#8d5524', hat: 'manager', hatColor: '#c2185b', bowTie: '#ffffff' },
  { outfit: '#0277bd', skin: '#e0ac69', hat: 'manager', hatColor: '#0277bd', bowTie: '#ff8a65' },
  { outfit: '#f9a825', skin: '#c68642', hat: 'manager', hatColor: '#f9a825', bowTie: '#5d4037' },
  { outfit: '#00897b', skin: '#ffdbac', hat: 'manager', hatColor: '#00897b', bowTie: '#f48fb1' },
  { outfit: '#d84315', skin: '#e8b48f', hat: 'manager', hatColor: '#424242', bowTie: '#ffd54f' },
];
