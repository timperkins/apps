// Tidebound's 3D models, all built in code: the Second Chance and the ghost ships, the islands, the Sunken Temple
// and its Ring Door, the Raft Market, sea creatures, the Drowned Lantern, and the people (from My Character).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Character } from '../../hub/character';
import { bakeRig, blockGeo, buildPerson, chibify, mat, toon, type Rig } from '../zombie-invasion/models';
import { SYMBOLS, RING_NAMES, TREASURES } from './data';
import {
  BOXES, BOW, COLUMNS, DECK_Y, GANGWAY, GATES, GATE_R, LEVERS, NEST_Y, PEDESTAL, QUARTER_Y, RAFTS, STATIONS, STERN, TABLETS, TEMPLE, VENTS,
  deckY, groundAt, hullHalf, noise, PLACES,
} from './world';

export { toon, mat };

// ---------- textures ----------
const texCache = new Map<string, THREE.Texture>();
function canvasTex(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  let t = texCache.get(key);
  if (t) return t;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}
let seed = 11;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export function planks(key: string, base: string, dark: string, lines = 8) {
  return canvasTex(`planks-${key}`, 256, 256, (c) => {
    c.fillStyle = base; c.fillRect(0, 0, 256, 256);
    const h = 256 / lines;
    for (let i = 0; i < lines; i++) {
      c.fillStyle = `rgba(0,0,0,${0.05 + rand() * 0.12})`;
      c.fillRect(0, i * h, 256, h);
      c.fillStyle = dark; c.fillRect(0, i * h, 256, 2);
      const cut = rand() * 256;
      c.fillRect(cut, i * h, 2, h);
      c.strokeStyle = 'rgba(40,20,5,.18)'; c.lineWidth = 1;
      for (let k = 0; k < 4; k++) { c.beginPath(); const y = i * h + 4 + rand() * (h - 8); c.moveTo(0, y); c.bezierCurveTo(80, y + rand() * 4 - 2, 170, y + rand() * 4 - 2, 256, y); c.stroke(); }
    }
  }, [1, 1]);
}
function stoneTex() {
  return canvasTex('stone', 256, 256, (c) => {
    c.fillStyle = '#7d8c86'; c.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 8; r++) for (let k = 0; k < 4; k++) {
      const x = k * 64 + (r % 2) * 32, y = r * 32;
      c.fillStyle = `hsl(${150 + rand() * 30},${10 + rand() * 12}%,${38 + rand() * 14}%)`;
      c.fillRect(x + 2, y + 2, 60, 28);
    }
    c.fillStyle = 'rgba(70,140,90,.35)';
    for (let i = 0; i < 40; i++) { c.beginPath(); c.ellipse(rand() * 256, rand() * 256, 4 + rand() * 14, 3 + rand() * 6, 0, 0, 7); c.fill(); }
  }, [1, 1]);
}
function sailTex(ghost: boolean) {
  return canvasTex(`sail-${ghost}`, 256, 256, (c) => {
    c.fillStyle = ghost ? '#22362e' : '#efe2c4'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9; i++) {
      c.fillStyle = ghost ? `rgba(80,255,170,${0.05 + rand() * 0.1})` : `hsl(${30 + rand() * 20},${30 + rand() * 20}%,${72 + rand() * 12}%)`;
      c.fillRect(rand() * 220, rand() * 220, 30 + rand() * 50, 30 + rand() * 50);
    }
    c.strokeStyle = ghost ? 'rgba(0,0,0,.4)' : 'rgba(120,90,50,.35)'; c.lineWidth = 2;
    for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(0, i * 43); c.lineTo(256, i * 43); c.stroke(); }
    if (ghost) {
      c.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 14; i++) { c.beginPath(); c.ellipse(rand() * 256, 150 + rand() * 106, 8 + rand() * 20, 6 + rand() * 18, rand() * 3, 0, 7); c.fill(); }
      c.globalCompositeOperation = 'source-over';
    } else {
      // Bram's golden compass star
      c.save(); c.translate(128, 120);
      c.strokeStyle = '#e8a030'; c.fillStyle = 'rgba(255,190,70,.85)'; c.lineWidth = 3;
      c.beginPath();
      for (let i = 0; i < 16; i++) { const r = i % 2 ? 16 : i % 4 ? 46 : 70; const a = (i / 16) * Math.PI * 2; c.lineTo(Math.sin(a) * r, -Math.cos(a) * r); }
      c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.arc(0, 0, 30, 0, 7); c.stroke();
      c.restore();
    }
  });
}
function stripes(key: string, a: string, b: string, n = 8) {
  return canvasTex(`stripes-${key}`, 128, 32, (c) => { for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? a : b; c.fillRect((i * 128) / n, 0, 128 / n + 1, 32); } });
}
export function symbolTex(i: number, label?: string, glow = '#7fe8ff') {
  return canvasTex(`sym-${i}-${label ?? ''}`, 128, label ? 160 : 128, (c) => {
    c.fillStyle = label ? '#56665f' : '#c8a24a';
    c.beginPath(); c.roundRect(4, 4, 120, label ? 152 : 120, 18); c.fill();
    c.strokeStyle = label ? glow : '#6a4a10'; c.lineWidth = 5; c.stroke();
    c.font = '76px serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(SYMBOLS[i], 64, 68);
    if (label) { c.font = '700 22px system-ui'; c.fillStyle = glow; c.fillText(label.toUpperCase(), 64, 136); }
  });
}
export function softDot(color = '#ffffff') {
  return canvasTex(`dot-${color}`, 64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, color); g.addColorStop(0.4, color); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  });
}

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = shadow; o.receiveShadow = true;
  return o;
}
export const glow = (color: string, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false });
const noOutline = (m: THREE.Material) => { m.userData.outlineParameters = { visible: false }; return m; };

/** Merges a group's meshes into one mesh per material (far fewer draw calls). */
export function bake(g: THREE.Object3D): THREE.Group {
  g.updateMatrixWorld(true);
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const keep: THREE.Object3D[] = [];
  g.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o.material instanceof Array) && !o.userData.keep) {
      const geo = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld);
      const ng = geo.index ? geo.toNonIndexed() : geo;
      for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) ng.deleteAttribute(k);
      const l = byMat.get(o.material) ?? [];
      l.push(ng); byMat.set(o.material, l);
    } else if (o !== g && (o.userData.keep || o instanceof THREE.Light || o instanceof THREE.Sprite || o instanceof THREE.LineSegments)) keep.push(o);
  });
  const out = new THREE.Group();
  for (const [m, geos] of byMat) {
    // all pieces need the same attributes to merge
    const want = ['position', 'normal', 'uv', 'color'].filter((k) => geos.every((x) => x.attributes[k]));
    for (const x of geos) for (const k of Object.keys(x.attributes)) if (!want.includes(k)) x.deleteAttribute(k);
    const merged = mergeGeometries(geos);
    if (!merged) continue;
    const mm = new THREE.Mesh(merged, m);
    mm.castShadow = true; mm.receiveShadow = true;
    out.add(mm);
  }
  for (const o of keep) { const wp = new THREE.Vector3(), wq = new THREE.Quaternion(), ws = new THREE.Vector3(); o.matrixWorld.decompose(wp, wq, ws); o.removeFromParent(); o.position.copy(wp); o.quaternion.copy(wq); o.scale.copy(ws); out.add(o); }
  return out;
}

// ---------- the ship ----------
export interface ShipModel { g: THREE.Group; wheel: THREE.Group; cannons: THREE.Group[]; sails: THREE.Mesh[]; lamp: THREE.PointLight | null; hullMat: THREE.Material; flag: THREE.Mesh }

function hullGeometry(ghost: boolean) {
  const zs: number[] = [];
  for (let z = STERN; z <= BOW + 0.001; z += 0.5) zs.push(z);
  for (const z of [GANGWAY.z0 - 0.05, GANGWAY.z0 + 0.05, GANGWAY.z1 - 0.05, GANGWAY.z1 + 0.05]) zs.push(z);
  zs.sort((a, b) => a - b);
  const N = 14;
  const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
  const cTop = new THREE.Color(ghost ? '#2e4a40' : '#c8902a'), cBand = new THREE.Color(ghost ? '#1d3a33' : '#2a6f8a'), cHull = new THREE.Color(ghost ? '#16231f' : '#6b4226'), cBottom = new THREE.Color(ghost ? '#0e1a17' : '#3a2416');
  for (const z of zs) {
    const w = Math.max(0.02, hullHalf(z) + 0.18);
    const inGap = z > GANGWAY.z0 && z < GANGWAY.z1;
    const top = inGap ? DECK_Y + 0.08 : deckY(z) + 0.95;
    const keel = -1.7 + 0.9 * Math.max(0, (z - 6) / 6) ** 2 + (z < -7 ? (-7 - z) * 0.12 : 0);
    for (let s = -1; s <= 1; s += 2) {
      for (let i = 0; i <= N; i++) {
        const th = (i / N) * (Math.PI / 2);
        const x = s * w * Math.pow(Math.cos(th), 0.45) * (1 - 0.05 * Math.sin(th));
        const y = keel + (top - keel) * (1 - Math.sin(th));
        pos.push(x, y, z);
        const c = y > top - 0.22 ? cTop : y > DECK_Y - 0.6 && y < DECK_Y - 0.2 ? cBand : y > -0.2 ? cHull : cBottom;
        col.push(c.r, c.g, c.b);
        uv.push(z / 3, y / 1.2);
      }
    }
  }
  const per = (N + 1) * 2;
  for (let k = 0; k < zs.length - 1; k++) {
    for (let s = 0; s < 2; s++) for (let i = 0; i < N; i++) {
      const a = k * per + s * (N + 1) + i, b = a + 1, c = a + per, d = b + per;
      if (s === 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
  }
  // the flat stern (transom)
  const base = 0;
  for (let i = 0; i < N; i++) { const a = base + i, b = base + i + 1, c = base + (N + 1) + i, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function deckGeometry(z0: number, z1: number, y: number) {
  const shape = new THREE.Shape();
  const pts: [number, number][] = [];
  for (let z = z0; z <= z1 + 0.001; z += 0.5) pts.push([hullHalf(Math.min(z, BOW - 0.05)) + 0.02, z]);
  shape.moveTo(-pts[0][0], pts[0][1]);
  for (const [x, z] of pts) shape.lineTo(-x, z);
  for (let i = pts.length - 1; i >= 0; i--) shape.lineTo(pts[i][0], pts[i][1]);
  const g = new THREE.ShapeGeometry(shape);
  // the shape is drawn in x, y: lay it flat so y becomes z
  const p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getY(i);
    p.setXYZ(i, x, y, z);
    uv.setXY(i, x / 2, z / 2);
    n.setXYZ(i, 0, 1, 0);
  }
  // laying x,y onto x,z mirrors the shape, so flip the triangles to face up
  const ix = g.index!;
  for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
  return g;
}

export function buildShip(ghost = false): ShipModel {
  const g = new THREE.Group();
  const hullMat = toon({ vertexColors: true, map: planks(ghost ? 'ghosthull' : 'hull', '#ffffff', '#b8a890', 6), side: THREE.DoubleSide, ...(ghost ? { emissive: '#0d3a2a', transparent: true, opacity: 0.88 } : {}) });
  g.add(mesh(hullGeometry(ghost), hullMat));
  const deckMat = toon({ map: planks(ghost ? 'ghostdeck' : 'deck', ghost ? '#34463e' : '#b7854f', ghost ? '#1a2620' : '#6a4426', 8), side: THREE.DoubleSide, ...(ghost ? { emissive: '#08261c' } : {}) });
  g.add(mesh(deckGeometry(-6.2, BOW - 0.2, DECK_Y), deckMat));
  g.add(mesh(deckGeometry(STERN, -6.2, QUARTER_Y), deckMat));
  // stairs up to the quarterdeck
  const wood = mat(ghost ? '#2a3a33' : '#7a4f2c');
  const dark = mat(ghost ? '#1a2620' : '#4a2e18');
  for (let i = 0; i < 6; i++) {
    const z = -4.6 - (i + 0.5) * (1.6 / 6), y = DECK_Y + (QUARTER_Y - DECK_Y) * ((i + 1) / 6);
    g.add(mesh(new THREE.BoxGeometry(6.6, y - DECK_Y, 1.6 / 6), deckMat, 0, DECK_Y + (y - DECK_Y) / 2, z));
  }
  // rail caps
  const railM = mat(ghost ? '#3a5a4a' : '#d4a050');
  for (let z = STERN + 0.25; z < BOW - 0.6; z += 0.5) {
    if (z > GANGWAY.z0 && z < GANGWAY.z1) continue;
    const w = hullHalf(z) + 0.18, w2 = hullHalf(z + 0.5) + 0.18, y = deckY(z) + 0.98;
    for (const s of [-1, 1]) {
      const seg = mesh(new THREE.BoxGeometry(0.22, 0.1, 0.56), railM, s * (w + w2) / 2, y, z + 0.25);
      seg.rotation.y = Math.atan2((w2 - w) * s, 0.5);
      g.add(seg);
    }
  }
  g.add(mesh(new THREE.BoxGeometry(7.2, 0.12, 0.22), railM, 0, QUARTER_Y + 0.98, STERN + 0.1));
  // masts, yards and sails
  const sails: THREE.Mesh[] = [];
  const sm = toon({ map: sailTex(ghost), side: THREE.DoubleSide, transparent: ghost, alphaTest: ghost ? 0.3 : 0, ...(ghost ? { emissive: '#0a4a30' } : { emissive: '#3a2a10', emissiveIntensity: 0.25 }) });
  for (const [mz, h, sw, sh] of [[2.2, 17, 8.6, 7], [-3.6, 13.5, 7, 5.5]] as const) {
    g.add(mesh(new THREE.CylinderGeometry(0.16, 0.26, h, 10), wood, 0, DECK_Y + h / 2, mz));
    const yTop = DECK_Y + h - 3.2;
    g.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, sw + 1, 8).rotateZ(Math.PI / 2), wood, 0, yTop, mz + 0.25));
    g.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, sw * 0.9, 8).rotateZ(Math.PI / 2), wood, 0, yTop - sh, mz + 0.25));
    const sg = new THREE.PlaneGeometry(sw, sh, 10, 6);
    const p = sg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, 0.9 * Math.cos((x / sw) * Math.PI) * Math.cos((y / sh) * Math.PI * 0.8)); }
    sg.computeVertexNormals();
    const sail = mesh(sg, sm, 0, yTop - sh / 2, mz + 0.4, !ghost);
    sails.push(sail);
    g.add(sail);
  }
  // crow's nest
  g.add(mesh(new THREE.CylinderGeometry(1.2, 1.0, 0.9, 16, 1, true), toon({ map: planks('nest', '#9a6a3a', '#5a3a1a', 4), side: THREE.DoubleSide }), 0, NEST_Y + 0.45, 2.2));
  g.add(mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.12, 16), wood, 0, NEST_Y - 0.06, 2.2));
  // flag
  const flagMat = toon({ color: ghost ? '#123' : '#2a6f8a', side: THREE.DoubleSide, ...(ghost ? { emissive: '#0a5a3a' } : {}) });
  const flag = mesh(new THREE.PlaneGeometry(2.2, 1.2, 8, 1).translate(1.1, 0, 0), flagMat, 0, DECK_Y + 17.4, 2.2, false);
  g.add(flag);
  // bowsprit
  const bs = mesh(new THREE.CylinderGeometry(0.08, 0.16, 7, 8), wood, 0, DECK_Y + 1.8, BOW + 1.6);
  bs.rotation.x = Math.PI / 2 - 0.35;
  g.add(bs);
  // the ship's wheel
  const wheel = new THREE.Group();
  wheel.position.set(0, QUARTER_Y + 1.15, -7.6);
  const wm = mat(ghost ? '#3a5a4a' : '#8a5a2c');
  wheel.add(mesh(new THREE.TorusGeometry(0.55, 0.05, 8, 24), wm));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sp = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6), wm);
    sp.rotation.z = a;
    wheel.add(sp);
  }
  wheel.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 12).rotateX(Math.PI / 2), mat('#c8a24a', 0.3, 0.9)));
  g.add(mesh(new THREE.BoxGeometry(0.3, 1.1, 0.3), dark, 0, QUARTER_Y + 0.55, -7.85));
  g.add(wheel);
  // cannons
  const cannons: THREE.Group[] = [];
  const iron = mat(ghost ? '#2a4a3a' : '#2b2e33', 0.4, 0.8);
  for (const st of STATIONS) {
    if (!st.side) continue;
    const piv = new THREE.Group();
    piv.position.set(st.x + st.side * 0.2, DECK_Y + 0.62, st.z);
    const c = new THREE.Group();
    c.add(mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.9, 14).rotateZ(Math.PI / 2).translate(st.side * 0.6, 0, 0), iron));
    c.add(mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 12).rotateY(Math.PI / 2).translate(st.side * 1.5, 0, 0), iron));
    c.add(mesh(new THREE.SphereGeometry(0.26, 12, 10).translate(-st.side * 0.35, 0, 0), iron));
    piv.add(c);
    g.add(mesh(new THREE.BoxGeometry(1.2, 0.45, 0.9), wood, st.x, DECK_Y + 0.22, st.z));
    for (const dz of [-0.4, 0.4]) for (const dx of [-0.4, 0.4]) g.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 10).rotateZ(Math.PI / 2), dark, st.x + dx, DECK_Y + 0.16, st.z + dz));
    cannons.push(piv);
    g.add(piv);
  }
  // barrels, crates and lanterns
  const barrelM = toon({ map: planks('barrel', '#a0703c', '#5a3a1a', 10) });
  for (const [x, z] of [[2.2, 8.5], [2.5, 7.6], [-2.4, 8.2], [2.6, -9.2], [-2.6, -9.2], [-2.5, 6.9]] as const) {
    g.add(mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.95, 12), barrelM, x, deckY(z) + 0.48, z));
    g.add(mesh(new THREE.TorusGeometry(0.43, 0.03, 4, 16).rotateX(Math.PI / 2), iron, x, deckY(z) + 0.75, z));
  }
  g.add(mesh(new THREE.BoxGeometry(1, 0.8, 1), toon({ map: planks('crate', '#b08850', '#6a4a26', 4) }), -1.6, DECK_Y + 0.4, -1.7));
  const lampM = glow(ghost ? '#5affb0' : '#ffc468', 1.4);
  for (const [x, z] of [[3.1, -4.5], [-3.1, -4.5], [0, BOW - 1.5], [2.9, -9.6], [-2.9, -9.6]] as const) {
    g.add(mesh(new THREE.BoxGeometry(0.28, 0.4, 0.28), lampM, x, deckY(z) + 1.35, z, false));
    g.add(mesh(new THREE.ConeGeometry(0.22, 0.18, 4).rotateY(Math.PI / 4), dark, x, deckY(z) + 1.63, z));
  }
  // rigging ropes
  const rope: number[] = [];
  for (const [mz, h] of [[2.2, 17], [-3.6, 13.5]] as const) {
    for (const [x, z] of [[3.3, mz - 2], [-3.3, mz - 2], [3.3, mz + 2], [-3.3, mz + 2]]) rope.push(0, DECK_Y + h - 0.5, mz, x, DECK_Y + 1, z);
  }
  rope.push(0, DECK_Y + 16.5, 2.2, 0, DECK_Y + 3.0, BOW + 4.5, 0, DECK_Y + 13, -3.6, 0, DECK_Y + 16, 2.2);
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rope, 3));
  g.add(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: ghost ? '#3a6a5a' : '#3a2a1a' })));
  let lamp: THREE.PointLight | null = null;
  if (!ghost) {
    lamp = new THREE.PointLight('#ffc070', 0, 26, 1.6);
    lamp.position.set(0, 4.5, -2);
    g.add(lamp);
  }
  return { g, wheel, cannons, sails, lamp, hullMat, flag };
}

// ---------- people ----------
export const BRAM_LOOK: Character = { skin: '#e0a878', hair: 'short', hairColor: '#e8e4dc', shirt: 'jacket', shirtColor: '#2c3e66', pants: 'pants', pantsColor: '#3a3f4a', shoes: '#1a1a1a', hat: 'pirate', hatColor: '#1a1a1a', necklace: 'none', cape: 'none', capeColor: '#e0443c', glasses: 'none', bg: '#4fc3f7' };
export const WREN_LOOK: Character = { skin: '#c68a5a', hair: 'ponytail', hairColor: '#a86b2d', shirt: 'tee', shirtColor: '#f0c43a', pants: 'overalls', pantsColor: '#3c7be0', shoes: '#8a5a2b', hat: 'cap', hatColor: '#e0443c', necklace: 'scarf', cape: 'none', capeColor: '#e0443c', glasses: 'none', bg: '#4fc3f7' };
export const PIP_LOOK: Character = { skin: '#f2c9a0', hair: 'curly', hairColor: '#e0443c', shirt: 'suit', shirtColor: '#9a5ae0', pants: 'pants', pantsColor: '#2c3e66', shoes: '#1a1a1a', hat: 'top', hatColor: '#5a2a8a', necklace: 'bowtie', cape: 'long', capeColor: '#f0c43a', glasses: 'round', bg: '#4fc3f7' };
export const CORALIE_LOOK: Character = { skin: '#9a6440', hair: 'long', hairColor: '#2a1a10', shirt: 'stripes', shirtColor: '#2fbfb0', pants: 'skirt', pantsColor: '#e0443c', shoes: '#8a5a2b', hat: 'none', hatColor: '#e0443c', necklace: 'pearls', cape: 'none', capeColor: '#e0443c', glasses: 'none', bg: '#4fc3f7' };

/** Height of a round sailor's chest and the top of their head (for swimming, tags and the camera). */
export const SAILOR_CHEST = 0.63, SAILOR_TOP = 1.35;

/** A person from My Character, holding a cutlass. Bram gets a big white beard. */
export function buildSailor(c: Character, opts: { beard?: string; cutlass?: boolean } = {}): Rig & { cutlass?: THREE.Object3D } {
  const rig = buildPerson(c);
  if (opts.beard) {
    const bm = mat(opts.beard, 0.9);
    rig.head.add(mesh(blockGeo(0.24, 0.13, 0.1, 0.03, 1.1), bm, 0, 0.005, 0.082));
    rig.head.add(mesh(blockGeo(0.13, 0.025, 0.03, 0.01), bm, 0, 0.1, 0.112));
  }
  chibify(rig);
  const baked = bakeRig(rig) as Rig & { cutlass?: THREE.Object3D };
  if (opts.cutlass !== false) {
    const cut = new THREE.Group();
    cut.add(mesh(new THREE.BoxGeometry(0.035, 0.7, 0.07).translate(0, -0.45, 0), mat('#dfe6ee', 0.2, 0.9)));
    cut.add(mesh(new THREE.BoxGeometry(0.16, 0.03, 0.1).translate(0, -0.1, 0), mat('#c8a24a', 0.3, 0.9)));
    cut.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 6).translate(0, -0.02, 0), mat('#4a2e18')));
    cut.rotation.x = Math.PI / 2;
    baked.hand[1].add(cut);
    baked.cutlass = cut;
  }
  return baked;
}

export function bubbleHelmet() {
  const m = new THREE.MeshPhysicalMaterial({ color: '#cfefff', transparent: true, opacity: 0.25, roughness: 0.05, transmission: 0, depthWrite: false });
  noOutline(m);
  // goes on the head bone (scaled about 1.8 times), so this is about 0.36 m across the face
  const s = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), m);
  s.position.y = 0.13;
  return s;
}

export function fishingRod() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.012, 0.025, 2.1, 6).translate(0, 1.05, 0), mat('#5a3a1a')));
  g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 8).rotateZ(Math.PI / 2).translate(0, 0.25, 0.04), mat('#c8a24a')));
  g.rotation.x = 0.9;
  return g;
}

export function barrelBoat() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.55, 0.5, 1.0, 14, 1, true), toon({ map: planks('barrel', '#a0703c', '#5a3a1a', 10), side: THREE.DoubleSide }), 0, 0.2, 0));
  g.add(mesh(new THREE.CircleGeometry(0.5, 14).rotateX(-Math.PI / 2), mat('#5a3a1a'), 0, -0.25, 0));
  for (const y of [-0.1, 0.55]) g.add(mesh(new THREE.TorusGeometry(0.55, 0.035, 4, 16).rotateX(Math.PI / 2), mat('#2b2e33', 0.4, 0.8), 0, y, 0));
  const oar = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 6).rotateZ(Math.PI / 2), mat('#8a5a2c'), 0, 0.75, 0.25);
  oar.name = 'oar';
  g.add(oar);
  return g;
}

// ---------- creatures ----------
export function buildEel(): THREE.Group {
  const g = new THREE.Group();
  const body = toon({ color: '#3a5a6a' }), belly = toon({ color: '#d8e0a0' });
  for (let i = 0; i < 9; i++) {
    const r = 0.22 * (1 - i / 12);
    const s = mesh(new THREE.SphereGeometry(r, 10, 8).scale(1, 1, 1.8), body, 0, 0, -i * 0.38);
    s.name = `seg${i}`;
    if (i === 0) {
      for (const sx of [-1, 1]) {
        s.add(mesh(new THREE.SphereGeometry(0.06, 8, 6), mat('#ffe680'), sx * 0.12, 0.08, 0.18));
        s.add(mesh(new THREE.SphereGeometry(0.03, 6, 6), mat('#111'), sx * 0.14, 0.09, 0.22));
      }
      s.add(mesh(new THREE.SphereGeometry(0.15, 8, 6).scale(1, 0.4, 1.3), belly, 0, -0.08, 0.05));
    }
    g.add(s);
  }
  return g;
}

export function buildCrab(): THREE.Group {
  const g = new THREE.Group();
  const shell = toon({ color: '#e0603a' }), dark = toon({ color: '#a83a20' });
  g.add(mesh(new THREE.SphereGeometry(0.45, 14, 10).scale(1.2, 0.55, 1), shell, 0, 0.35, 0));
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.25, 6), dark, s * 0.15, 0.6, 0.25));
    g.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), mat('#fff'), s * 0.15, 0.75, 0.27));
    g.add(mesh(new THREE.SphereGeometry(0.035, 6, 6), mat('#111'), s * 0.15, 0.76, 0.33));
    const claw = new THREE.Group();
    claw.position.set(s * 0.55, 0.35, 0.35);
    claw.add(mesh(new THREE.SphereGeometry(0.2, 10, 8).scale(1, 0.7, 1.3), shell, 0, 0, 0.15));
    claw.add(mesh(new THREE.ConeGeometry(0.08, 0.3, 6).rotateX(Math.PI / 2), dark, s * 0.05, 0.06, 0.42));
    claw.name = s < 0 ? 'clawL' : 'clawR';
    g.add(claw);
    for (let i = 0; i < 3; i++) {
      const leg = mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.55, 5), dark, s * 0.55, 0.2, -0.2 + i * 0.2);
      leg.rotation.z = s * 0.9;
      g.add(leg);
    }
  }
  return g;
}

export function buildTurtle(): THREE.Group {
  const g = new THREE.Group();
  const shell = toon({ map: canvasTex('turtle', 128, 128, (c) => {
    c.fillStyle = '#4a7a3a'; c.fillRect(0, 0, 128, 128);
    c.strokeStyle = '#2a4a20'; c.lineWidth = 4;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; c.lineTo(16 + x * 32 + Math.cos(a) * 14, 16 + y * 32 + (x % 2) * 16 + Math.sin(a) * 14); } c.closePath(); c.stroke(); }
  }) });
  const skin = toon({ color: '#8ab070' });
  g.add(mesh(new THREE.SphereGeometry(1.6, 20, 14).scale(1, 0.45, 1.25), shell, 0, 0.2, 0));
  g.add(mesh(new THREE.SphereGeometry(1.5, 16, 10).scale(1, 0.2, 1.2), toon({ color: '#d8c890' }), 0, -0.05, 0));
  const head = mesh(new THREE.SphereGeometry(0.5, 14, 12).scale(0.9, 0.8, 1.2), skin, 0, 0.25, 2.2);
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.12, 10, 8), mat('#fff'), s * 0.3, 0.15, 0.3));
    head.add(mesh(new THREE.SphereGeometry(0.06, 8, 6), mat('#222'), s * 0.33, 0.16, 0.38));
  }
  g.add(head);
  for (const [s, z, big] of [[-1, 0.8, 1], [1, 0.8, 1], [-1, -1.1, 0.6], [1, -1.1, 0.6]] as const) {
    const f = mesh(new THREE.SphereGeometry(0.6 * big, 10, 6).scale(1.6, 0.18, 0.6), skin, s * 1.5, 0, z);
    f.name = `flip${s}${z > 0 ? 'f' : 'b'}`;
    g.add(f);
  }
  return g;
}

export function buildTentacle(): THREE.Group {
  const g = new THREE.Group();
  const m = toon({ color: '#2a5a5a', emissive: '#0a2a20' }), sucker = toon({ color: '#9ad0b0' });
  let parent: THREE.Object3D = g;
  for (let i = 0; i < 10; i++) {
    const r = 1.1 * (1 - i / 11) + 0.15;
    const seg = new THREE.Group();
    seg.position.y = i === 0 ? 0 : 1.3;
    seg.name = `t${i}`;
    seg.add(mesh(new THREE.CylinderGeometry(r * 0.85, r, 1.4, 12).translate(0, 0.7, 0), m));
    seg.add(mesh(new THREE.SphereGeometry(r * 0.3, 8, 6), sucker, 0, 0.7, r * 0.85));
    parent.add(seg);
    parent = seg;
  }
  return g;
}

/** The Drowned Lantern: a vast ghostly leviathan with the lost lighthouse glowing inside its mouth. */
export function buildLeviathan(): { g: THREE.Group; jaw: THREE.Group; lamp: THREE.PointLight; eye: THREE.Mesh; lampMat: THREE.MeshBasicMaterial } {
  const g = new THREE.Group();
  const skin = toon({ color: '#1f4a4c', emissive: '#06241c', map: canvasTex('lev', 256, 256, (c) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${20 + rand() * 40},${60 + rand() * 60},${60 + rand() * 40},.35)`; c.beginPath(); c.ellipse(rand() * 256, rand() * 256, 6 + rand() * 20, 4 + rand() * 12, rand() * 3, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(90,255,180,.35)'; c.lineWidth = 2;
    for (let i = 0; i < 20; i++) { c.beginPath(); let x = rand() * 256, y = rand() * 256; c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += rand() * 30 - 15; y += rand() * 30 - 15; c.lineTo(x, y); } c.stroke(); }
  }) });
  const pale = toon({ color: '#c8d8c0' });
  // the body rising out of the sea, and the upper head
  g.add(mesh(new THREE.SphereGeometry(16, 28, 20).scale(1.1, 1.2, 1.3), skin, 0, -4, -6));
  const head = mesh(new THREE.SphereGeometry(10, 24, 16).scale(1.15, 0.75, 1.35), skin, 0, 20, 4);
  g.add(head);
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5) * 2.2;
    const t = mesh(new THREE.ConeGeometry(0.9, 3.4, 8).rotateX(Math.PI), pale, Math.sin(a) * 9.5, 15.2, 4 + Math.cos(a) * 11.5);
    g.add(t);
  }
  // spines down the back
  for (let i = 0; i < 7; i++) g.add(mesh(new THREE.ConeGeometry(1.4 - i * 0.12, 5 - i * 0.4, 8), skin, 0, 25 - i * 3.2, -2 - i * 3.5));
  // the jaw
  const jaw = new THREE.Group();
  jaw.position.set(0, 9, -2);
  jaw.add(mesh(new THREE.SphereGeometry(9, 22, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1.1, 0.5, 1.45), skin, 0, 0, 6));
  for (let i = 0; i < 8; i++) {
    const a = (i / 7 - 0.5) * 2.1;
    jaw.add(mesh(new THREE.ConeGeometry(0.7, 2.6, 8), pale, Math.sin(a) * 8.6, 1.2, 6 + Math.cos(a) * 11.5));
  }
  g.add(jaw);
  // the lighthouse inside the mouth
  const lhouse = new THREE.Group();
  lhouse.position.set(0, 9.5, 8);
  lhouse.rotation.x = -0.25;
  for (let i = 0; i < 4; i++) lhouse.add(mesh(new THREE.CylinderGeometry(1.5 - i * 0.12, 1.6 - i * 0.12, 1.3, 16), mat(i % 2 ? '#e8e8e0' : '#b83a30'), 0, i * 1.3, 0));
  const lampMat = glow('#5affb0', 1.6);
  lhouse.add(mesh(new THREE.CylinderGeometry(1.0, 1.1, 1.5, 12), lampMat, 0, 5.9, 0, false));
  lhouse.add(mesh(new THREE.ConeGeometry(1.4, 1.2, 12), mat('#2a2a2a'), 0, 7.2, 0));
  const lamp = new THREE.PointLight('#5affb0', 600, 120, 1.6);
  lamp.position.set(0, 6, 0);
  lhouse.add(lamp);
  g.add(lhouse);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot('#8affd0'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
  halo.scale.set(16, 16, 1);
  halo.position.set(0, 15, 9);
  g.add(halo);
  // eyes
  const eye = mesh(new THREE.SphereGeometry(1.8, 16, 12), glow('#5affb0', 1.8), 7.5, 22, 12, false);
  g.add(eye);
  g.add(mesh(new THREE.SphereGeometry(1.3, 16, 12), glow('#5affb0', 1.2), -7.5, 22, 12, false));
  // decorative tentacles curling out of the water around her
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4, r = 26;
    const pts = [];
    for (let k = 0; k <= 10; k++) { const u = k / 10; pts.push(new THREE.Vector3(Math.cos(a) * (r + u * 10), -2 + Math.sin(u * Math.PI) * 18, Math.sin(a) * (r + u * 10) + Math.cos(u * 5) * 3)); }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tg = new THREE.TubeGeometry(curve, 30, 2, 10);
    const pos = tg.attributes.position as THREE.BufferAttribute;
    void pos;
    g.add(mesh(tg, skin));
  }
  return { g, jaw, lamp, eye, lampMat };
}

// ---------- the three great sea monsters ----------
/** Thunderfin: a shark as long as three ships, with lightning stripes. */
export function buildThunderfin(): THREE.Group {
  const g = new THREE.Group();
  const skin = toon({ map: canvasTex('fin', 256, 256, (c) => {
    c.fillStyle = '#34507a'; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#ffe25a'; c.lineWidth = 6; c.lineJoin = 'miter';
    for (let k = 0; k < 7; k++) { c.beginPath(); let y = 20; const x = 18 + k * 36; c.moveTo(x, y); for (let n = 0; n < 5; n++) { y += 26; c.lineTo(x + (n % 2 ? 0 : 16), y); } c.stroke(); }
  }) }), belly = toon({ color: '#e6eef2' }), dark = toon({ color: '#243a5c' });
  g.add(mesh(new THREE.SphereGeometry(5, 28, 20).scale(0.85, 0.72, 2.9), skin, 0, 0, 0));
  g.add(mesh(new THREE.SphereGeometry(4.7, 24, 14).scale(0.8, 0.6, 2.7), belly, 0, -1, 0.6));
  // the tall fin everyone sees first
  const fin = new THREE.Shape(); fin.moveTo(-3.6, 0); fin.quadraticCurveTo(-1, 6, -3.4, 8.6); fin.quadraticCurveTo(1.6, 6.4, 3.4, 0); fin.closePath();
  const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.7, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.15, bevelSegments: 1 }).translate(0, 0, -0.35).rotateY(-Math.PI / 2);
  g.add(mesh(fg, dark, 0, 2.9, 0));
  const tail = new THREE.Group(); tail.name = 'tail'; tail.position.set(0, 0, -12);
  tail.add(mesh(new THREE.ConeGeometry(2.6, 9, 14).rotateX(-Math.PI / 2), skin, 0, 0, -3));
  tail.add(mesh(fg.clone().scale(0.8, 0.8, 0.8), dark, 0, 0, -7), mesh(fg.clone().scale(0.6, -0.6, 0.6), dark, 0, 0, -7));
  g.add(tail);
  for (const s of [-1, 1]) {
    const f = mesh(new THREE.SphereGeometry(2.4, 12, 8).scale(1.8, 0.16, 0.8), dark, s * 5.4, -1, 2.5); f.rotation.y = s * 0.5; f.rotation.z = -s * 0.25; g.add(f);
    g.add(mesh(new THREE.SphereGeometry(0.75, 12, 10), mat('#ffffff'), s * 2.9, 1.2, 10), mesh(new THREE.SphereGeometry(0.42, 10, 8), mat('#101820'), s * 3.3, 1.25, 10.5));
    for (let k = 0; k < 3; k++) g.add(mesh(new THREE.BoxGeometry(0.12, 2, 0.35), dark, s * 3.95, -0.2, 5.6 - k * 0.9));
  }
  for (let k = 0; k < 9; k++) { const a = (k / 8 - 0.5) * 1.9; g.add(mesh(new THREE.ConeGeometry(0.42, 1.2, 4).rotateX(Math.PI), mat('#ffffff'), Math.sin(a) * 2.7, -0.9, 9.4 + Math.cos(a) * 3.6)); }
  // little stars that spin over her head when she misses
  const dizzy = new THREE.Group(); dizzy.name = 'dizzy'; dizzy.position.set(0, 6.4, 9);
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; dizzy.add(mesh(new THREE.OctahedronGeometry(0.7), glow('#ffe25a', 1.5), Math.cos(a) * 3, 0, Math.sin(a) * 3, false)); }
  g.add(dizzy);
  return g;
}

/** Old Barnacle: a turtle so old that an island grew on him. The crystals on his back half are the weak spot. */
export function buildBarnacle(): THREE.Group {
  const g = new THREE.Group();
  const rock = toon({ map: stoneTex(), color: '#9aa08a' }), skin = toon({ color: '#6f8f5e' }), grass = toon({ color: '#5aa04a' }), plate = toon({ map: stoneTex(), color: '#6a6e78' }), wood = toon({ color: '#7a5636' });
  g.add(mesh(new THREE.SphereGeometry(15, 28, 16).scale(1, 0.52, 1.15), rock, 0, 0, 0));
  g.add(mesh(new THREE.SphereGeometry(11, 22, 12).scale(1, 0.4, 1), grass, 0, 4.6, 1.5));
  for (const [x, z, h] of [[-4, 4, 5], [3, 6, 6.5], [5, 1, 5]]) {
    const t = new THREE.Group(); t.position.set(x, 7.8, z); t.rotation.z = x * 0.03;
    t.add(mesh(new THREE.CylinderGeometry(0.28, 0.45, h, 7), wood, 0, h / 2, 0));
    for (let k = 0; k < 6; k++) { const l = mesh(new THREE.SphereGeometry(1.7, 8, 5).scale(1.2, 0.12, 0.34), grass, Math.cos(k * 1.05) * 1.6, h - 0.2, Math.sin(k * 1.05) * 1.6); l.rotation.y = -k * 1.05; l.rotation.z = -0.25; t.add(l); }
    g.add(t);
  }
  const head = new THREE.Group(); head.name = 'head'; head.position.set(0, 2.4, 17);
  head.add(mesh(new THREE.CylinderGeometry(3, 4, 9, 14).rotateX(Math.PI / 2), skin, 0, -1, -3), mesh(new THREE.SphereGeometry(5, 20, 14).scale(1, 0.85, 1.2), skin, 0, 1, 2.5), mesh(new THREE.SphereGeometry(5.3, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(1, 0.95, 1.2), plate, 0, 1.1, 2.6));
  head.add(mesh(new THREE.ConeGeometry(1.6, 3, 8).rotateX(Math.PI / 2 + 0.5), plate, 0, 0, 9));
  for (const s of [-1, 1]) { head.add(mesh(new THREE.SphereGeometry(0.95, 12, 10), mat('#ffe9a0'), s * 3.7, 1.7, 5.3), mesh(new THREE.SphereGeometry(0.5, 10, 8), mat('#1a1a10'), s * 4.2, 1.7, 5.9)); const br = mesh(new THREE.BoxGeometry(2.4, 0.7, 1), plate, s * 3.6, 3, 5.7); br.rotation.z = s * 0.35; head.add(br); }
  g.add(head);
  for (const [s, z] of [[-1, 9], [1, 9], [-1, -10], [1, -10]]) { const f = mesh(new THREE.SphereGeometry(5, 12, 8).scale(1.7, 0.18, 0.8), skin, s * 15, -0.6, z); f.name = 'flip'; f.rotation.y = s * (z > 0 ? 0.4 : -0.3); g.add(f); }
  // barnacles on the front, bright crystals on the back
  for (let k = 0; k < 14; k++) { const a = rand() * 6.28, q = 6 + rand() * 7; g.add(mesh(new THREE.ConeGeometry(0.7, 1, 8), plate, Math.cos(a) * q, 6.6 - q * 0.28, Math.abs(Math.sin(a)) * q)); }
  for (let k = 0; k < 9; k++) { const a = Math.PI + (k / 8) * Math.PI, q = k % 2 ? 9 : 12.5; const c = mesh(new THREE.OctahedronGeometry(1.7).scale(0.7, 1.9, 0.7), glow(k % 2 ? '#ff9a5a' : '#ffd36a', 1.35), Math.cos(a) * q, k % 2 ? 7 : 5, Math.sin(a) * q, false); c.rotation.z = -Math.cos(a) * 0.5; c.rotation.x = Math.sin(a) * 0.5; g.add(c); }
  const l = new THREE.PointLight('#ffb060', 220, 50, 1.6); l.position.set(0, 9, -14); g.add(l);
  return g;
}

/** The Maw: a whirlpool with teeth around the rim and one huge eye that opens and shuts. */
export function buildMaw(): THREE.Group {
  const g = new THREE.Group();
  const swirl = canvasTex('maw', 512, 512, (c) => {
    c.clearRect(0, 0, 512, 512); c.translate(256, 256);
    for (let k = 0; k < 9; k++) for (let n = 0; n < 60; n++) { const u = n / 60, a = (k / 9) * Math.PI * 2 + u * 5, q = 250 * (1 - u * 0.86); c.fillStyle = `rgba(${200 + u * 40},245,255,${0.5 * Math.sin(u * Math.PI)})`; c.beginPath(); c.arc(Math.cos(a) * q, Math.sin(a) * q, 9 - u * 6, 0, 7); c.fill(); }
    c.setTransform(1, 0, 0, 1, 0, 0);
  });
  for (const [i, q] of [80, 46, 24].entries()) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(q, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: swirl, transparent: true, depthWrite: false, opacity: 0.85 }));
    m.position.y = 0.9 + i * 0.14; m.name = `swirl${i}`; m.renderOrder = 3 + i; g.add(m);
  }
  const hide = toon({ color: '#5a2a5a' }), tooth = toon({ color: '#f4ead0' });
  g.add(mesh(new THREE.TorusGeometry(11.5, 2.4, 12, 40).rotateX(Math.PI / 2), hide, 0, 0.6, 0));
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; const t = mesh(new THREE.ConeGeometry(1.1, 5, 7), tooth, Math.cos(a) * 11.5, 3.6, Math.sin(a) * 11.5); t.rotation.set(-Math.sin(a) * 0.45, 0, Math.cos(a) * 0.45); g.add(t); }
  const eye = new THREE.Group(); eye.name = 'eye'; eye.position.y = 4.5;
  eye.add(mesh(new THREE.SphereGeometry(6.4, 26, 18), mat('#fff6e0'), 0, 0, 0), mesh(new THREE.SphereGeometry(3.6, 20, 14).scale(1, 1, 0.5), glow('#ff7ad8', 1.4), 0, 0.6, 5, false), mesh(new THREE.SphereGeometry(1.7, 16, 12).scale(0.6, 1.3, 0.5), mat('#1a0a1a'), 0, 0.6, 6.5));
  const lid = new THREE.Group(); lid.name = 'lid';
  lid.add(mesh(new THREE.SphereGeometry(6.9, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), hide));
  const lid2 = new THREE.Group(); lid2.name = 'lid2'; lid2.add(mesh(new THREE.SphereGeometry(6.85, 26, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), hide));
  eye.add(lid, lid2); g.add(eye);
  return g;
}

// ---------- floating things ----------
export function buildFloat(kind: number): THREE.Group {
  const g = new THREE.Group();
  if (kind === 0) {
    const wood = toon({ map: planks('crate', '#b98a52', '#7a5630', 5) }), band = toon({ color: '#5a3a20' });
    g.add(mesh(new THREE.BoxGeometry(2.4, 2.4, 2.4), wood));
    for (const y of [-0.95, 0.95]) g.add(mesh(new THREE.BoxGeometry(2.55, 0.35, 2.55), band, 0, y, 0));
  } else if (kind === 1) {
    const b = toon({ color: '#6ac8a0', emissive: '#1a5a40' });
    g.add(mesh(new THREE.CylinderGeometry(0.8, 0.8, 2.4, 14), b), mesh(new THREE.CylinderGeometry(0.3, 0.75, 0.9, 12), b, 0, 1.6, 0), mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 10), mat('#b98a52'), 0, 2.2, 0));
    g.children.forEach((c) => { c.rotation.z = 0; }); g.rotation.z = 1.1;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot('#ffe08a'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 })); s.scale.setScalar(7); g.add(s);
  } else {
    // a stream of wind: arrows sliding over the waves
    const m = new THREE.MeshBasicMaterial({ color: '#a0fff0', toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
    const v = new THREE.Shape(); v.moveTo(0, 3); v.lineTo(6, -2); v.lineTo(6, -4.4); v.lineTo(0, 0.4); v.lineTo(-6, -4.4); v.lineTo(-6, -2); v.closePath();
    const geo = new THREE.ShapeGeometry(v).rotateX(Math.PI / 2).scale(1.3, 1, 1.3);
    for (let k = 0; k < 5; k++) { const a = new THREE.Mesh(geo, m.clone()); a.position.set(0, 1.3, (k - 2) * 7); a.name = `w${k}`; a.renderOrder = 4; g.add(a); }
  }
  return g;
}

// ---------- props ----------
export function buildChest(): { g: THREE.Group; lid: THREE.Group } {
  const g = new THREE.Group();
  const wood = toon({ map: planks('chest', '#8a5a2c', '#4a2e18', 4) }), gold = mat('#e8b84a', 0.3, 0.9);
  g.add(mesh(new THREE.BoxGeometry(1.1, 0.6, 0.7), wood, 0, 0.3, 0));
  const lid = new THREE.Group();
  lid.position.set(0, 0.6, -0.35);
  lid.add(mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.1, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 0, 0.35), wood));
  lid.add(mesh(new THREE.BoxGeometry(0.16, 0.16, 0.06), gold, 0, 0.05, 0.72));
  g.add(lid);
  for (const x of [-0.45, 0.45]) g.add(mesh(new THREE.BoxGeometry(0.08, 0.62, 0.72), gold, x, 0.31, 0));
  return { g, lid };
}

export function buildPearl(color: string) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(0.45, 20, 16), glow(color, 1.3), 0, 0, 0, false));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(3, 3, 1);
  g.add(halo);
  const l = new THREE.PointLight(color, 30, 14, 1.6);
  g.add(l);
  return g;
}

export function buildBuoy(color = '#e0443c') {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.9, 1.6, 12), mat(color), 0, 0.4, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.3, 12), mat('#ffffff'), 0, -0.1, 0));
  g.add(mesh(new THREE.SphereGeometry(0.16, 8, 6), glow('#ffe080', 1.5), 0, 1.35, 0, false));
  return g;
}

function palm(x: number, y: number, z: number, s = 1) {
  const g = new THREE.Group();
  const trunk = toon({ color: '#9a7448' }), leaf = toon({ color: '#3fa04a', side: THREE.DoubleSide });
  const lean = rand() * 0.5, dir = rand() * 6.28;
  let px = 0, py = 0, pz = 0;
  for (let i = 0; i < 7; i++) {
    const seg = mesh(new THREE.CylinderGeometry(0.16 - i * 0.012, 0.2 - i * 0.012, 1.1, 7), trunk, px, py + 0.55, pz);
    seg.rotation.set(Math.sin(dir) * lean * (i / 7), 0, Math.cos(dir) * lean * (i / 7));
    g.add(seg);
    px += Math.cos(dir) * lean * 0.18 * (i / 3); pz -= Math.sin(dir) * lean * 0.18 * (i / 3); py += 1.05;
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const lf = mesh(new THREE.PlaneGeometry(0.8, 3.2, 1, 4).translate(0, 1.6, 0), leaf, px, py, pz);
    const p = lf.geometry.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) { const yy = p.getY(k); p.setZ(k, -0.12 * yy * yy); p.setX(k, p.getX(k) * (1 - Math.abs(yy - 1.6) / 2.2)); }
    lf.geometry.computeVertexNormals();
    lf.rotation.set(1.1, a, 0, 'YXZ');
    g.add(lf);
  }
  for (let i = 0; i < 3; i++) g.add(mesh(new THREE.SphereGeometry(0.16, 8, 6), mat('#6a4a2a'), px + Math.cos(i * 2) * 0.2, py - 0.15, pz + Math.sin(i * 2) * 0.2));
  g.position.set(x, y, z);
  g.scale.setScalar(s);
  return g;
}

function cottage(x: number, z: number, roof: string, rot: number) {
  const g = new THREE.Group();
  const y = groundAt(x, z) - 0.2;
  const wall = toon({ color: '#f2ead8' }), wood = mat('#6a4426');
  g.add(mesh(new THREE.BoxGeometry(4.6, 3.2, 4.2), wall, 0, 1.6, 0));
  g.add(mesh(new THREE.BoxGeometry(4.8, 0.6, 4.4), mat('#8a8a82'), 0, 0.3, 0));
  const r = mesh(new THREE.CylinderGeometry(0.01, 3.4, 2.2, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.95), mat(roof), 0, 4.3, 0);
  g.add(r);
  g.add(mesh(new THREE.BoxGeometry(0.6, 1.4, 0.6), mat('#8a5a4a'), 1.2, 5, 0.8));
  g.add(mesh(new THREE.BoxGeometry(1, 1.8, 0.1), wood, 0, 0.9, 2.12));
  const win = glow('#ffd890', 1.1);
  for (const sx of [-1.5, 1.5]) g.add(mesh(new THREE.BoxGeometry(0.8, 0.7, 0.1), win, sx, 1.9, 2.12, false));
  for (const sz of [-1]) g.add(mesh(new THREE.BoxGeometry(0.1, 0.7, 0.8), win, 2.32, 1.9, sz, false));
  g.position.set(x, y, z);
  g.rotation.y = rot;
  return g;
}

/** Haven Rock's broken lighthouse; `rings` lit rings rise once the Drowned Lantern is beaten. */
export function buildLighthouse(rings: number): THREE.Group {
  const g = new THREE.Group();
  const stone = toon({ map: stoneTex() });
  g.add(mesh(new THREE.CylinderGeometry(4.2, 5, 5, 20), stone, 0, 2.5, 0));
  // jagged broken top
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.add(mesh(new THREE.BoxGeometry(1.6, 0.8 + rand() * 2.4, 1.2), stone, Math.cos(a) * 3.8, 5.4, Math.sin(a) * 3.8)); }
  for (let i = 0; i < rings; i++) {
    for (let k = 0; k < 3; k++) g.add(mesh(new THREE.CylinderGeometry(3.6 - (i * 3 + k) * 0.12, 3.7 - (i * 3 + k) * 0.12, 2.2, 20), mat(k % 2 ? '#e8e8e0' : '#c03a30'), 0, 6.1 + (i * 3 + k) * 2.2, 0));
  }
  if (rings) {
    const top = 5 + rings * 6.6;
    g.add(mesh(new THREE.CylinderGeometry(2.4, 2.6, 2.6, 16), glow('#ffd070', 1.6), 0, top + 1.3, 0, false));
    g.add(mesh(new THREE.ConeGeometry(3, 2, 16), mat('#2a2a2a'), 0, top + 3.6, 0));
    const l = new THREE.PointLight('#ffd070', 900, 160, 1.4);
    l.position.y = top + 1.3;
    g.add(l);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot('#ffe0a0'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.set(18, 18, 1); halo.position.y = top + 1.3;
    g.add(halo);
  }
  return g;
}

// ---------- terrain ----------
function terrain(cx: number, cz: number, size: number, step: number, look: 'green' | 'grey' | 'sand') {
  const n = Math.round(size / step);
  const geo = new THREE.PlaneGeometry(size, size, n, n).rotateX(-Math.PI / 2);
  const p = geo.attributes.position as THREE.BufferAttribute;
  const col: number[] = [];
  const sand = new THREE.Color('#ecd9a2'), wet = new THREE.Color('#c8b07a'), deep = new THREE.Color('#5a7a74'), grass = new THREE.Color('#68b84a'), grass2 = new THREE.Color('#4a9a3c'), rock = new THREE.Color('#8a8378'), grey = new THREE.Color('#6d737a'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + cx, z = p.getZ(i) + cz, y = groundAt(x, z);
    p.setX(i, x); p.setZ(i, z); p.setY(i, y);
    const slope = Math.abs(groundAt(x + 1.5, z) - y) + Math.abs(groundAt(x, z + 1.5) - y);
    const nz = noise(x * 0.08, z * 0.08);
    if (look === 'grey') c.copy(y > 0.8 ? grey : y > -0.5 ? wet : deep).lerp(rock, slope > 1.2 ? 0.6 : 0.2 * nz);
    else if (y < -1.5) c.copy(wet).lerp(deep, Math.min(1, -y / 18));
    else if (y < 1.3 || look === 'sand') c.copy(sand).lerp(wet, y < 0.4 ? 0.6 : 0);
    else c.copy(grass).lerp(grass2, nz).lerp(rock, Math.min(1, Math.max(0, slope - 1.4)));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const m = mesh(geo, toon({ vertexColors: true }), 0, 0, 0, false);
  m.receiveShadow = true;
  return m;
}

function rocks(g: THREE.Group, n: number, cx: number, cz: number, r0: number, r1: number, color = '#8a8378') {
  const m = toon({ color });
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.28, r = r0 + rand() * (r1 - r0), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    const s = 0.6 + rand() * 1.6;
    const rk = mesh(new THREE.DodecahedronGeometry(s, 0).scale(1, 0.7, 1.1), m, x, groundAt(x, z) + s * 0.25, z);
    rk.rotation.set(rand(), rand() * 6, rand());
    g.add(rk);
  }
}

/** Fence posts, flowers, a few crates: little things that make the islands feel lived in. */
function flowers(g: THREE.Group, cx: number, cz: number, r: number, n: number) {
  const cols = ['#ff7eb6', '#ffd23f', '#ffffff', '#ff8a65', '#b39ddb'].map((c) => mat(c));
  const stem = mat('#3a8a3a');
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.28, d = rand() * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, y = groundAt(x, z);
    if (y < 1.5) continue;
    g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 4), stem, x, y + 0.2, z, false));
    g.add(mesh(new THREE.SphereGeometry(0.1, 6, 5), cols[i % cols.length], x, y + 0.42, z, false));
  }
}

export interface WorldModel {
  g: THREE.Group;
  lighthouse: THREE.Group;
  door: THREE.Group;
  rings: THREE.Group[];
  levers: THREE.Group[];
  pedestalPearl: THREE.Group;
  chests: { g: THREE.Group; lid: THREE.Group }[];
  turtle: THREE.Group;
  gates: THREE.Group[];
  logs: THREE.Mesh[];
  vents: THREE.Points[];
  fish: THREE.InstancedMesh;
  jellies: THREE.Group;
  npcSpots: Record<string, [number, number, number, number]>;
  villagers: [number, number, number, number][];
  fireworksAt: [number, number, number];
  seaweed: THREE.Mesh[];
}

export function buildWorld(chests: { x: number; y: number; z: number }[]): WorldModel {
  seed = 11;
  const g = new THREE.Group();
  const deco = new THREE.Group();
  // Haven Rock
  g.add(terrain(0, 0, 210, 2, 'green'));
  for (let i = 0; i < 40; i++) {
    const a = rand() * 6.28, r = 26 + rand() * 18, x = Math.cos(a) * r, z = Math.sin(a) * r, y = groundAt(x, z);
    if (y > 0.6 && y < 4 && Math.hypot(x - 4, z - 46) > 16) deco.add(palm(x, y, z, 0.9 + rand() * 0.5));
  }
  for (const [x, z, roof, rot] of [[10, 8, '#c84a3a', 0.4], [-14, 6, '#3a6aa8', -0.6], [16, -10, '#e8a030', 1.2], [-4, 20, '#4a9a6a', 3.0], [-20, -12, '#9a5ae0', 0.9], [4, -16, '#c84a3a', 2.4]] as const) deco.add(cottage(x, z, roof, rot));
  rocks(deco, 18, 0, 0, 34, 48);
  flowers(deco, 0, 0, 26, 120);
  const lighthouse = new THREE.Group();
  lighthouse.position.set(-2, groundAt(-2, -30) - 0.5, -30);
  g.add(lighthouse);
  // Wren's shipyard by the dock
  {
    const sx = 10, sz = 36, y = groundAt(sx, sz);
    deco.add(mesh(new THREE.BoxGeometry(6, 0.3, 4), toon({ map: planks('yard', '#a8784a', '#5a3a1a', 6) }), sx, y + 0.15, sz));
    for (const [px, pz] of [[-2.8, -1.8], [2.8, -1.8], [-2.8, 1.8], [2.8, 1.8]]) deco.add(mesh(new THREE.BoxGeometry(0.25, 3, 0.25), mat('#5a3a1a'), sx + px, y + 1.5, sz + pz));
    deco.add(mesh(new THREE.BoxGeometry(6.6, 0.2, 4.6), toon({ map: stripes('wren', '#e0443c', '#ffffff') }), sx, y + 3.1, sz));
    for (let i = 0; i < 5; i++) deco.add(mesh(new THREE.BoxGeometry(3, 0.2, 0.4), mat('#c8945a'), sx + 1, y + 0.4 + i * 0.22, sz + 1.2));
  }
  // harbor buoys
  for (let i = 0; i < 7; i++) {
    const a = Math.PI / 2 + (i - 3) * 0.32, b = buildBuoy(i % 2 ? '#ffffff' : '#e0443c');
    b.position.set(Math.cos(a) * 100, 0, Math.sin(a) * 100);
    b.userData.buoy = true;
    g.add(b);
  }
  // docks and rafts: every walkable box
  const dockM = toon({ map: planks('dockp', '#b08050', '#5a3a1a', 6) });
  const post = mat('#5a3a1a');
  for (const b of BOXES) {
    if (b.tag !== 'dock' && b.tag !== 'raft') continue;
    const w = b.x1 - b.x0, d = b.z1 - b.z0;
    const box = mesh(new THREE.BoxGeometry(w, 0.4, d), dockM, (b.x0 + b.x1) / 2, b.y1 - 0.2, (b.z0 + b.z1) / 2);
    const uv = box.geometry.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 3, uv.getY(i) * d / 3);
    deco.add(box);
    if (b.tag === 'dock') for (let x = b.x0 + 0.3; x < b.x1; x += 3.5) for (const z of [b.z0 + 0.2, b.z1 - 0.2]) deco.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 6, 6), post, x, b.y1 - 3, z));
    if (b.tag === 'dock' && w < d) for (let z = b.z0 + 0.3; z < b.z1; z += 3.5) for (const x of [b.x0 + 0.2, b.x1 - 0.2]) deco.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 6, 6), post, x, b.y1 - 3, z));
  }
  // Coral Reach
  g.add(terrain(PLACES.coral.x, PLACES.coral.z, 200, 2, 'sand'));
  for (let i = 0; i < 46; i++) {
    const a = rand() * 6.28, r = 44 + rand() * 6, x = PLACES.coral.x + Math.cos(a) * r, z = PLACES.coral.z + Math.sin(a) * r, y = groundAt(x, z);
    if (y > 0.8) deco.add(palm(x, y, z, 0.8 + rand() * 0.5));
  }
  rocks(deco, 14, PLACES.coral.x, PLACES.coral.z, 40, 54, '#b8a888');
  // coral and seaweed in the lagoon
  const coralCols = ['#ff6f91', '#ffa94d', '#c77dff', '#4cc9f0', '#ff8fab', '#f9c74f'];
  for (let i = 0; i < 160; i++) {
    const a = rand() * 6.28, r = 12 + rand() * 26, x = TEMPLE.x + Math.cos(a) * r, z = TEMPLE.z + Math.sin(a) * r, y = groundAt(x, z);
    if (Math.abs(x - TEMPLE.x) < 18 && Math.abs(z - TEMPLE.z) < 30) continue;
    const m = toon({ color: coralCols[i % coralCols.length], emissive: coralCols[i % coralCols.length], emissiveIntensity: 0.15 });
    if (i % 3 === 0) deco.add(mesh(new THREE.SphereGeometry(0.5 + rand() * 0.7, 8, 6).scale(1, 0.7, 1), m, x, y + 0.3, z));
    else for (let k = 0; k < 4; k++) { const c = mesh(new THREE.ConeGeometry(0.15, 1 + rand() * 1.4, 6), m, x + (rand() - 0.5) * 0.8, y + 0.6, z + (rand() - 0.5) * 0.8); c.rotation.set(rand() * 0.6 - 0.3, 0, rand() * 0.6 - 0.3); deco.add(c); }
  }
  const seaweed: THREE.Mesh[] = [];
  const weedM = toon({ color: '#2f8a4a', side: THREE.DoubleSide });
  for (let i = 0; i < 40; i++) {
    const a = rand() * 6.28, r = 10 + rand() * 30, x = TEMPLE.x + Math.cos(a) * r, z = TEMPLE.z + Math.sin(a) * r, y = groundAt(x, z);
    const h = 2 + rand() * 3;
    const w = mesh(new THREE.PlaneGeometry(0.5, h, 1, 5).translate(0, h / 2, 0), weedM, x, y, z, false);
    w.rotation.y = rand() * 6;
    seaweed.push(w);
    g.add(w);
  }
  // the Sunken Temple
  const stoneM = toon({ map: stoneTex() });
  for (const b of BOXES) {
    if (b.tag !== 'temple' && b.tag !== 'wall' && b.tag !== 'plinth') continue;
    const w = b.x1 - b.x0, h = b.y1 - b.y0 + (b.tag === 'temple' ? 1.5 : 0), d = b.z1 - b.z0;
    const box = mesh(new THREE.BoxGeometry(w, h, d), stoneM, (b.x0 + b.x1) / 2, b.y1 - h / 2, (b.z0 + b.z1) / 2);
    const uv = box.geometry.attributes.uv as THREE.BufferAttribute, nn = box.geometry.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      const big = Math.abs(nn.getY(i)) > 0.5 ? [w, d] : Math.abs(nn.getX(i)) > 0.5 ? [d, h] : [w, h];
      uv.setXY(i, uv.getX(i) * big[0] / 4, uv.getY(i) * big[1] / 4);
    }
    deco.add(box);
  }
  for (const [x, z, h] of COLUMNS) {
    deco.add(mesh(new THREE.CylinderGeometry(0.75, 0.85, h, 12), stoneM, x, TEMPLE.floor + h / 2, z));
    deco.add(mesh(new THREE.BoxGeometry(2, 0.5, 2), stoneM, x, TEMPLE.floor + h + 0.25, z));
  }
  // statues of the sea king by the door
  for (const sx of [-9.25, 9.25]) {
    const st = new THREE.Group();
    const sm = toon({ color: '#8a9a90', map: stoneTex() });
    st.add(mesh(new THREE.CylinderGeometry(0.9, 1.3, 3.2, 12), sm, 0, 1.6, 0));
    st.add(mesh(new THREE.SphereGeometry(0.8, 14, 10).scale(1, 1.1, 1), sm, 0, 3.8, 0));
    st.add(mesh(new THREE.ConeGeometry(0.6, 1.4, 10).rotateX(Math.PI), sm, 0, 3.0, 0.5));
    st.add(mesh(new THREE.CylinderGeometry(0.75, 0.6, 0.5, 8, 1, true), mat('#c8a24a', 0.3, 0.9), 0, 4.6, 0));
    st.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 6, 6), mat('#c8a24a', 0.3, 0.9), -sx * 0.12, 3, 0.4));
    for (const k of [-0.35, 0, 0.35]) st.add(mesh(new THREE.ConeGeometry(0.08, 0.6, 5), mat('#c8a24a', 0.3, 0.9), -sx * 0.12 + k, 6.2, 0.4));
    st.position.set(TEMPLE.x + sx, TEMPLE.floor + 2.2, TEMPLE.z - 12);
    deco.add(st);
  }
  // the Ring Door
  const door = new THREE.Group();
  door.position.set(TEMPLE.x, TEMPLE.floor + 4.6, TEMPLE.z - 13.7);
  door.add(mesh(new THREE.BoxGeometry(8, 9.2, 0.6), toon({ color: '#5a6a64', map: stoneTex() }), 0, 0, -0.4));
  const rings: THREE.Group[] = [];
  const ringCols = ['#3a6a7a', '#4a7a6a', '#6a7a4a'];
  for (let i = 0; i < 3; i++) {
    const R = [3.3, 2.25, 1.2][i];
    const rg = new THREE.Group();
    rg.add(mesh(new THREE.TorusGeometry(R, 0.42, 8, 40), toon({ color: ringCols[i], emissive: '#0a3a4a', emissiveIntensity: 0.4 })));
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const plate = mesh(new THREE.PlaneGeometry(0.75, 0.75), toon({ map: symbolTex(k), transparent: true }), Math.sin(a) * R, Math.cos(a) * R, 0.45, false);
      plate.rotation.z = -a;
      rg.add(plate);
    }
    rg.position.z = 0.05 + i * 0.05;
    rings.push(rg);
    door.add(rg);
  }
  door.add(mesh(new THREE.ConeGeometry(0.35, 0.6, 3).rotateZ(Math.PI), glow('#ffd070', 1.4), 0, 4.15, 0.4, false));
  g.add(door);
  // levers
  const levers: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const L = LEVERS[i];
    const base = mesh(new THREE.CylinderGeometry(0.5, 0.6, 1, 10), stoneM, L.x, L.y + 0.5, L.z);
    deco.add(base);
    const lv = new THREE.Group();
    lv.position.set(L.x, L.y + 1, L.z);
    lv.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 6).translate(0, 0.6, 0), mat('#c8a24a', 0.3, 0.9)));
    lv.add(mesh(new THREE.SphereGeometry(0.16, 10, 8).translate(0, 1.2, 0), glow(ringCols[i], 2)));
    lv.rotation.x = -0.4;
    levers.push(lv);
    g.add(lv);
    const label = mesh(new THREE.PlaneGeometry(1, 0.3), toon({ map: canvasTex(`lv${i}`, 128, 40, (c) => { c.fillStyle = '#2a3a34'; c.fillRect(0, 0, 128, 40); c.fillStyle = '#9ff'; c.font = '700 24px system-ui'; c.textAlign = 'center'; c.fillText(RING_NAMES[i].toUpperCase(), 64, 28); }) }), L.x, L.y + 0.75, L.z + 0.62, false);
    deco.add(label);
  }
  // tablets
  for (const t of TABLETS) {
    const tb = new THREE.Group();
    tb.add(mesh(new THREE.BoxGeometry(1.8, 2.6, 0.4), stoneM, 0, 1.3, 0));
    tb.add(mesh(new THREE.PlaneGeometry(1.4, 1.75), toon({ map: symbolTex(0, '', '#9ff'), emissive: '#0a3030' }), 0, 1.45, 0.21, false));
    tb.position.set(t.x, t.y, t.z);
    tb.rotation.y = Math.atan2(TEMPLE.x - t.x, TEMPLE.z + 4 - t.z);
    tb.userData.tablet = t.ring;
    g.add(tb);
  }
  // the pedestal
  deco.add(mesh(new THREE.CylinderGeometry(0.7, 0.9, 1.2, 12), stoneM, PEDESTAL.x, PEDESTAL.y + 0.6, PEDESTAL.z));
  const pedestalPearl = buildPearl('#7fe8ff');
  pedestalPearl.position.set(PEDESTAL.x, PEDESTAL.y + 1.7, PEDESTAL.z);
  g.add(pedestalPearl);
  // bubble vents
  const vents: THREE.Points[] = [];
  for (const v of VENTS) {
    const n = 40, pos = new Float32Array(n * 3);
    const y0 = groundAt(v.x, v.z);
    for (let i = 0; i < n; i++) { pos[i * 3] = v.x + (rand() - 0.5); pos[i * 3 + 1] = y0 + rand() * -y0; pos[i * 3 + 2] = v.z + (rand() - 0.5); }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.35, map: softDot('#e8fbff'), transparent: true, depthWrite: false }));
    pts.userData = { x: v.x, z: v.z, y0 };
    vents.push(pts);
    g.add(pts);
    deco.add(mesh(new THREE.TorusGeometry(0.7, 0.25, 6, 12).rotateX(Math.PI / 2), stoneM, v.x, y0 + 0.1, v.z));
  }
  // fish schools and jellyfish
  const fishGeo = new THREE.ConeGeometry(0.12, 0.5, 5).rotateX(Math.PI / 2);
  const fish = new THREE.InstancedMesh(fishGeo, toon({ color: '#ffd23f' }), 90);
  const fc = new THREE.Color();
  for (let i = 0; i < 90; i++) fish.setColorAt(i, fc.set(['#ffd23f', '#4cc9f0', '#ff8fab', '#ffffff'][i % 4]));
  g.add(fish);
  const jellies = new THREE.Group();
  for (let i = 0; i < 10; i++) {
    const j = new THREE.Group();
    const jm = new THREE.MeshBasicMaterial({ color: '#c8a8ff', transparent: true, opacity: 0.55, toneMapped: false });
    noOutline(jm);
    j.add(new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), jm));
    for (let k = 0; k < 5; k++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 3), jm); t.position.set(Math.cos(k) * 0.3, -0.8, Math.sin(k) * 0.3); j.add(t); }
    const a = rand() * 6.28, r = 8 + rand() * 28;
    j.position.set(TEMPLE.x + Math.cos(a) * r, TEMPLE.floor + 4 + rand() * 10, TEMPLE.z + Math.sin(a) * r);
    j.userData.phase = rand() * 6;
    jellies.add(j);
  }
  g.add(jellies);
  const turtle = buildTurtle();
  g.add(turtle);
  // the Grey Shallows
  g.add(terrain(-440, 150, 240, 2.5, 'grey'));
  {
    const wreck = new THREE.Group();
    const wm = toon({ map: planks('wreck', '#4a4a44', '#2a2a26', 6) });
    for (let i = 0; i < 9; i++) {
      const p = mesh(new THREE.BoxGeometry(0.4, 3 + rand() * 3, 0.3), wm, Math.cos(i * 0.4) * 3, 0.5, -6 + i * 1.4);
      p.rotation.z = Math.sin(i) * 0.4; wreck.add(p);
    }
    const ms = mesh(new THREE.CylinderGeometry(0.2, 0.3, 11, 8), wm, 1, 3, 0); ms.rotation.z = 0.7; wreck.add(ms);
    wreck.position.set(-418, groundAt(-418, 128) + 0.5, 128);
    wreck.rotation.y = 0.6;
    deco.add(wreck);
  }
  // the Raft Market
  g.add(terrain(PLACES.market.x, PLACES.market.z, 200, 5, 'sand'));
  const awnings = [['#e0443c', '#fff'], ['#3c7be0', '#fff'], ['#f0c43a', '#e0443c'], ['#3cb85a', '#fff'], ['#9a5ae0', '#ffd23f'], ['#ff7eb6', '#fff']];
  const villagers: [number, number, number, number][] = [];
  RAFTS.forEach((r, i) => {
    // barrel floats under each raft
    for (const [dx, dz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) deco.add(mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.4, 10).rotateX(Math.PI / 2), mat('#8a5a2c'), r.x + dx * r.w, 0.1, r.z + dz * r.d));
    if (i === 0) return;
    const [a, b] = awnings[(i - 1) % awnings.length];
    const st = new THREE.Group();
    for (const [px, pz] of [[-2.2, -1.6], [2.2, -1.6], [-2.2, 1.6], [2.2, 1.6]]) st.add(mesh(new THREE.BoxGeometry(0.2, 3, 0.2), mat('#6a4426'), px, 1.5, pz));
    const aw = mesh(new THREE.PlaneGeometry(5, 4, 1, 1).rotateX(-Math.PI / 2 + 0.25), toon({ map: stripes(`a${i}`, a, b), side: THREE.DoubleSide }), 0, 3.2, 0);
    st.add(aw);
    st.add(mesh(new THREE.BoxGeometry(4, 1, 1), toon({ map: planks('counter', '#a0703c', '#5a3a1a', 3) }), 0, 0.5, 1.2));
    for (let k = 0; k < 6; k++) st.add(mesh(new THREE.SphereGeometry(0.16, 8, 6), mat(['#ffd23f', '#e0443c', '#3cb85a', '#ff8a65'][k % 4]), -1.5 + k * 0.6, 1.1, 1.2));
    st.position.set(r.x, 0.9, r.z);
    st.rotation.y = Math.atan2(PLACES.market.x - r.x, PLACES.market.z - r.z);
    deco.add(st);
    for (let k = 0; k < 2; k++) { const aa = rand() * 6.28; villagers.push([r.x + Math.cos(aa) * 3.4, 0.9, r.z + Math.sin(aa) * 3.4, rand() * 6.28]); }
  });
  {
    const { x, z } = PLACES.market;
    // the stage and the festival pole
    deco.add(mesh(new THREE.BoxGeometry(8, 0.6, 5), toon({ map: planks('stage', '#c8945a', '#6a4426', 6) }), x, 1.2, z - 7));
    deco.add(mesh(new THREE.CylinderGeometry(0.2, 0.25, 12, 8), mat('#6a4426'), x, 6.9, z));
    deco.add(mesh(new THREE.SphereGeometry(0.7, 12, 10), glow('#ffc468', 1.4), x, 13, z, false));
    // bunting and string lights from the pole to the stalls
    const bulbs: THREE.Vector3[] = [];
    const flags: number[] = [];
    for (const r of RAFTS.slice(1)) {
      const a = new THREE.Vector3(x, 12, z), b = new THREE.Vector3(r.x, 4, r.z);
      for (let k = 1; k < 14; k++) {
        const t = k / 14, p = a.clone().lerp(b, t);
        p.y -= Math.sin(t * Math.PI) * 2;
        if (k % 2) bulbs.push(p); else flags.push(p.x, p.y, p.z);
      }
    }
    const bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 6, 5), glow('#ffe08a', 1.6), bulbs.length);
    bulbs.forEach((p, i) => bulbMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
    bulbMesh.userData.keep = true;
    g.add(bulbMesh);
    const flagCols = ['#e0443c', '#ffd23f', '#3c7be0', '#3cb85a', '#ff7eb6'];
    for (let i = 0; i < flags.length; i += 3) {
      const f = mesh(new THREE.ConeGeometry(0.3, 0.6, 3).rotateX(Math.PI), mat(flagCols[(i / 3) % 5], 0.8, 0, { side: THREE.DoubleSide }), flags[i], flags[i + 1] - 0.3, flags[i + 2], false);
      deco.add(f);
    }
    for (let k = 0; k < 8; k++) { const aa = (k / 8) * 6.28; villagers.push([x + Math.cos(aa) * 7, 0.9, z + Math.sin(aa) * 7, aa + Math.PI]); }
  }
  // race gates
  const gates: THREE.Group[] = [];
  GATES.forEach((gt, i) => {
    const gg = new THREE.Group();
    const px = Math.cos(gt.a), pz = -Math.sin(gt.a);
    for (const s of [-1, 1]) { const b = buildBuoy(i === 0 ? '#ffd23f' : s < 0 ? '#e0443c' : '#3cb85a'); b.position.set(px * GATE_R * s, 0, pz * GATE_R * s); gg.add(b); }
    const arch = mesh(new THREE.PlaneGeometry(GATE_R * 2, 1.4), toon({ map: canvasTex(`gate${i}`, 512, 64, (c) => {
      c.fillStyle = i === 0 ? '#e0443c' : '#2a6f8a'; c.fillRect(0, 0, 512, 64);
      c.fillStyle = '#fff'; c.font = '800 40px system-ui'; c.textAlign = 'center'; c.fillText(i === 0 ? '★ START · FINISH ★' : `GATE ${i}`, 256, 46);
    }), side: THREE.DoubleSide }), 0, 4.5, 0, false);
    arch.rotation.y = Math.atan2(px, pz) + Math.PI / 2;
    gg.add(arch);
    for (const s of [-1, 1]) gg.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 4.5, 6), mat('#eee'), px * GATE_R * s, 2.25, pz * GATE_R * s));
    gg.position.set(gt.x, 0, gt.z);
    gates.push(gg);
    g.add(gg);
  });
  const logs: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const l = mesh(new THREE.CylinderGeometry(0.7, 0.7, 7, 10).rotateX(Math.PI / 2), toon({ map: planks('log', '#7a5530', '#4a3018', 3) }), 0, 0, 0);
    logs.push(l);
    g.add(l);
  }
  // treasure chests
  const chestModels = chests.map((c) => { const m = buildChest(); m.g.position.set(c.x, c.y, c.z); m.g.rotation.y = rand() * 6; g.add(m.g); return m; });
  g.add(bake(deco));
  const npcSpots: Record<string, [number, number, number, number]> = {
    wren: [11, groundAt(11, 38) + 0.3, 38.6, Math.PI],
    pip: [PLACES.market.x, 1.5, PLACES.market.z - 7, 0],
    coralie: [RAFTS[1].x, 0.9, RAFTS[1].z, Math.atan2(PLACES.market.x - RAFTS[1].x, PLACES.market.z - RAFTS[1].z)],
  };
  return { g, lighthouse, door, rings, levers, pedestalPearl, chests: chestModels, turtle, gates, logs, vents, fish, jellies, npcSpots, villagers, fireworksAt: [PLACES.market.x, 30, PLACES.market.z], seaweed };
}

// ---------- the crew's paint ----------
/** The sail picture for a sail you dug up (Bram's compass sails are the classic ones). */
export function paintedSailTex(id: string) {
  const t = TREASURES.find((x) => x.id === id);
  if (!t || id === 'sail-classic') return sailTex(false);
  return canvasTex(`psail-${id}`, 256, 256, (c) => {
    c.fillStyle = t.a; c.fillRect(0, 0, 256, 256);
    c.fillStyle = t.b; c.strokeStyle = t.b;
    if (id === 'sail-sunset') for (let i = 0; i < 5; i++) { c.globalAlpha = 0.35 + i * 0.13; c.fillRect(0, 150 + i * 22, 256, 14); }
    else if (id === 'sail-midnight') { for (let i = 0; i < 40; i++) { c.globalAlpha = 0.5 + rand() * 0.5; c.beginPath(); c.arc(rand() * 256, rand() * 256, 1 + rand() * 2.5, 0, 7); c.fill(); } c.globalAlpha = 1; c.beginPath(); c.arc(150, 100, 34, 0, 7); c.fill(); c.fillStyle = t.a; c.beginPath(); c.arc(166, 90, 30, 0, 7); c.fill(); }
    else if (id === 'sail-seafoam') { c.lineWidth = 10; for (let r = 0; r < 4; r++) { c.beginPath(); for (let x = 0; x <= 256; x += 8) c.lineTo(x, 70 + r * 50 + Math.sin(x / 20) * 10); c.stroke(); } }
    else if (id === 'sail-royal') { c.beginPath(); c.moveTo(78, 160); c.lineTo(70, 90); c.lineTo(100, 120); c.lineTo(128, 76); c.lineTo(156, 120); c.lineTo(186, 90); c.lineTo(178, 160); c.closePath(); c.fill(); }
    else if (id === 'sail-candy') for (let x = 0; x < 256; x += 64) c.fillRect(x, 0, 32, 256);
    else if (id === 'sail-ember') { for (let i = 0; i < 9; i++) { const x = i * 32 + 16; c.beginPath(); c.moveTo(x - 18, 256); c.quadraticCurveTo(x - 20, 170, x, 120 + (i % 3) * 25); c.quadraticCurveTo(x + 20, 170, x + 18, 256); c.fill(); } }
    c.globalAlpha = 1;
    c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 2;
    for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(0, i * 43); c.lineTo(256, i * 43); c.stroke(); }
  });
}
/** A flag: its color with its picture in the middle. */
export function flagTex(id: string) {
  const t = TREASURES.find((x) => x.id === id) ?? TREASURES.find((x) => x.id === 'flag-tide')!;
  return canvasTex(`flag-${t.id}`, 256, 140, (c) => {
    if (t.id === 'flag-rainbow') { ['#e0443c', '#ff9a2a', '#ffd23f', '#3cb85a', '#3c7be0', '#8a4ad0'].forEach((col, i) => { c.fillStyle = col; c.fillRect(0, i * 24, 256, 24); }); return; }
    c.fillStyle = t.a; c.fillRect(0, 0, 256, 140);
    if (t.id === 'flag-tide') { c.fillStyle = t.b; c.beginPath(); for (let x = 0; x <= 256; x += 8) c.lineTo(x, 92 + Math.sin(x / 18) * 8); c.lineTo(256, 140); c.lineTo(0, 140); c.fill(); return; }
    c.font = '96px serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(t.e, 128, 76);
  });
}

/** The ❌ on the sand for a treasure map, with a faint beam so you can spot it from the sea. */
export function buildDigMark() {
  const g = new THREE.Group();
  const red = toon({ color: '#e02a2a', emissive: '#801010', emissiveIntensity: 0.6 });
  for (const a of [Math.PI / 4, -Math.PI / 4]) { const b = mesh(new THREE.BoxGeometry(1.8, 0.08, 0.32), red, 0, 0.05, 0, false); b.rotation.y = a; g.add(b); }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 26, 12, 1, true).translate(0, 13, 0), new THREE.MeshBasicMaterial({ color: '#ffd36a', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.name = 'beam';
  g.add(beam);
  const mound = mesh(new THREE.SphereGeometry(0.55, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1), mat('#a87a4a', 0.95), 0, 0, 0, false);
  mound.name = 'mound';
  mound.scale.setScalar(0.01);
  g.add(mound);
  return g;
}

export function shovel() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 6).translate(0, 0.35, 0), mat('#7a4f2c')));
  g.add(mesh(new THREE.BoxGeometry(0.22, 0.28, 0.03).translate(0, -0.25, 0), mat('#b8c0c8', 0.3, 0.8)));
  g.rotation.x = Math.PI / 2;
  return g;
}
