// Everything that can be picked up and sold.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glow } from './fx';
import { add, ball, box, cyl, joinMeshes, mat, neon } from './models';
import { loft } from './shapes';
import type { LootId } from './data';

/** A dark room full of small bright lamps. Reflected in the gem, they flash as it turns. */
export function jewelerLight(): THREE.Scene {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0.1, 0.1, 0.12);
  for (let i = 0; i < 46; i++) {
    const u = 1 - (2 * (i + 0.5)) / 46;
    const a = i * 2.39996;
    const k = Math.sqrt(1 - u * u);
    const p = i % 3 ? 5 : 13;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(i % 3 ? 0.9 : 1.6, i % 3 ? 0.9 : 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(p, p * 0.96, p * 0.88), side: THREE.DoubleSide }));
    m.position.set(Math.cos(a) * k, u, Math.sin(a) * k).multiplyScalar(6);
    m.lookAt(0, 0, 0);
    s.add(m);
  }
  return s;
}
let jewel: THREE.Texture | null = null;
export const setGemLight = (t: THREE.Texture) => (jewel = t);

let gemParts: { g: THREE.BufferGeometry; m: THREE.Material }[] | undefined;

/**
 * The special gem: 30 six-sided crystals in emerald, ruby, gold and silver, growing out of one
 * center in every direction. About 1 across. Same shape and colors as the picture Roger picked.
 */
function crystals() {
  if (gemParts) return gemParts;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lists: THREE.BufferGeometry[][] = [[], [], [], []];
  const up = new THREE.Vector3(0, 1, 0);
  for (let k = 0; k < 30; k++) {
    const y = 1 - (2 * (k + 0.5)) / 30;
    const q = Math.sqrt(1 - y * y);
    const t = k * 2.39996;
    const len = (140 + rnd() * 85) / 450;
    const r = (30 + rnd() * 16) / 450;
    const body = new THREE.CylinderGeometry(r, r * 0.8, len * 0.68, 6, 1, true);
    body.translate(0, len * 0.38, 0);
    const tip = new THREE.ConeGeometry(r, len * 0.28, 6, 1, true);
    tip.translate(0, len * 0.86, 0);
    const g = mergeGeometries([body.toNonIndexed(), tip.toNonIndexed()])!;
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(q * Math.cos(t), y, q * Math.sin(t))));
    lists[k % 4].push(g);
  }
  const stone = (c: string, glowing: string) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.06, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.03, emissive: glowing, emissiveIntensity: 1.1, flatShading: true, envMap: jewel, envMapIntensity: 0.9, fog: false });
  const metal = (c: string, glowing: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.16, metalness: 1, emissive: glowing, emissiveIntensity: 0.6, flatShading: true, envMap: jewel, envMapIntensity: 0.95, fog: false });
  const mats = [
    stone('rgb(10,185,95)', 'rgb(0,70,34)'), stone('rgb(225,20,60)', 'rgb(90,0,18)'),
    metal('rgb(250,185,35)', 'rgb(120,72,0)'), metal('rgb(195,205,220)', 'rgb(40,44,52)'),
  ];
  gemParts = lists.map((l, i) => {
    const g = mergeGeometries(l)!;
    g.computeVertexNormals();
    return { g, m: mats[i] };
  });
  return gemParts;
}

let starTex: THREE.Texture | undefined;
/** An eight-pointed white star. */
function starTexture() {
  if (starTex) return starTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const r = x.createRadialGradient(64, 64, 0, 64, 64, 30);
  r.addColorStop(0, 'rgba(255,255,255,.9)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = r;
  x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#fff';
  x.beginPath();
  for (let i = 0; i < 16; i++) {
    const d = i % 2 ? 5 : i % 4 ? 26 : 62;
    x.lineTo(64 + Math.cos((i * Math.PI) / 8) * d, 64 + Math.sin((i * Math.PI) / 8) * d);
  }
  x.fill();
  starTex = new THREE.CanvasTexture(c);
  return starTex;
}

export class Gem {
  root = new THREE.Group();
  private spin = new THREE.Group();
  private stars: { s: THREE.Sprite; at: number; from: number }[] = [];
  private halo: THREE.Sprite;
  constructor(size = 1, stars = 7) {
    this.root.add(this.spin);
    this.spin.rotation.x = 0.35;
    for (const { g, m } of crystals()) {
      const o = new THREE.Mesh(g, m);
      o.castShadow = true;
      this.spin.add(o);
    }
    this.halo = glow('#ffd878', 1.9, 0.5);
    this.halo.position.z = -0.6;
    this.root.add(this.halo);
    for (let i = 0; i < stars; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture(), transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      this.root.add(s);
      this.stars.push({ s, at: i / stars, from: i });
      this.place(i);
    }
    this.root.scale.setScalar(size);
  }
  private place(i: number) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.18 + Math.random() * 0.26;
    this.stars[i].s.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
  }
  update(dt: number, camera?: THREE.Camera) {
    // the glow stays behind the crystals
    if (camera) this.halo.position.copy(camera.position).sub(this.root.position).normalize().multiplyScalar(-0.6);
    this.spin.rotation.y += dt * 0.9;
    this.stars.forEach((s, i) => {
      s.at += dt * 0.85;
      if (s.at > 1) {
        s.at = 0;
        this.place(i);
        // sparkles sit on the side you can see
        if (camera) s.s.position.applyQuaternion(camera.quaternion);
      }
      s.s.scale.setScalar(Math.max(0.001, Math.sin(s.at * Math.PI)) * (0.24 + (i % 3) * 0.09));
      s.s.material.rotation = s.at * 0.8;
    });
  }
}

/** Small treasures, each about half a meter across. */
export function makeLoot(id: LootId | 'coin'): THREE.Group {
  const g = new THREE.Group();
  if (id === 'eye') {
    // a robot's red eye with torn wires
    add(g, ball(0.19), mat('#6b5648', 0.85, 0.4));
    add(g, new THREE.TorusGeometry(0.15, 0.03, 10, 26), mat('#a9adb5', 0.95, 0.25), 0, 0, 0.1);
    add(g, ball(0.125), neon('#ff2a1a'), 0, 0, 0.09, false);
    add(g, ball(0.04), neon('#ffd0b0'), 0.03, 0.03, 0.195, false);
    for (const [c, x, y] of [['#c4402a', -0.06, 0.05], ['#3a78c4', 0.05, 0.07], ['#d8b03a', 0, -0.06]] as const) {
      const w = new THREE.CatmullRomCurve3([new THREE.Vector3(x, y, -0.15), new THREE.Vector3(x * 2, y * 1.4, -0.28), new THREE.Vector3(x * 3.4, y * 1.2 - 0.06, -0.36)]);
      add(g, new THREE.TubeGeometry(w, 12, 0.014, 6), mat(c, 0, 0.5));
    }
  } else if (id === 'pouch') {
    // a smuggler's purse, coins spilling out
    add(g, loft([[-0.2, 0.1, 0.1], [-0.16, 0.2, 0.18], [0, 0.23, 0.2], [0.12, 0.12, 0.11], [0.15, 0.07, 0.065], [0.2, 0.12, 0.11], [0.24, 0.14, 0.13]], 26, { folds: 0.12, count: 8, open: true }), mat('#7a4a26', 0, 0.65, false, 'leather'));
    add(g, new THREE.TorusGeometry(0.075, 0.017, 8, 20), mat('#c9a24a', 0.9, 0.3), 0, 0.15, 0).rotation.x = Math.PI / 2;
    const gold = mat('#ffc83a', 1, 0.2);
    for (const [x, y, z, a] of [[0.02, 0.2, 0.02, 0.3], [-0.05, 0.22, -0.02, 0.9], [0.24, -0.18, 0.1, 0.1], [0.16, -0.18, 0.22, 0.25], [-0.22, -0.18, 0.14, 0]] as const) add(g, cyl(0.065, 0.065, 0.02, 20), gold, x, y, z).rotation.x = a;
  } else if (id === 'horn') {
    // a curled beast horn with silver rings
    const c = new THREE.CatmullRomCurve3([[-0.24, -0.14], [-0.04, -0.2], [0.18, -0.06], [0.2, 0.14], [0.08, 0.27]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    const t = new THREE.TubeGeometry(c, 30, 0.1, 14);
    const p = t.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let a = 0; a <= 30; a++) {
      const m = c.getPointAt(a / 30);
      for (let k = 0; k <= 14; k++) {
        v.fromBufferAttribute(p, a * 15 + k).sub(m).multiplyScalar(Math.max(0.04, (1 - a / 30) ** 0.8) * (1 + Math.sin(a * 2) * 0.05)).add(m);
        p.setXYZ(a * 15 + k, v.x, v.y, v.z);
      }
    }
    t.computeVertexNormals();
    add(g, t, mat('#d9c8a0', 0.02, 0.35, false, 'wood'));
    for (const a of [0.02, 0.22]) {
      const m = c.getPointAt(a);
      const r = add(g, new THREE.TorusGeometry(0.1 - a * 0.1, 0.022, 10, 26), mat('#cfd4dc', 1, 0.18), m.x, m.y, 0);
      r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), c.getTangentAt(a));
    }
  } else if (id === 'trophy') {
    // a boss's golden medal
    const gold = mat('#ffc23a', 1, 0.18);
    add(g, cyl(0.24, 0.24, 0.05, 36), gold).rotation.x = Math.PI / 2;
    add(g, new THREE.TorusGeometry(0.24, 0.03, 10, 40), gold);
    const st = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.075 : 0.18;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      if (i) st.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else st.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    for (const s of [-1, 1]) {
      const e = add(g, new THREE.ExtrudeGeometry(st, { depth: 0.02, bevelSize: 0.01, bevelThickness: 0.012 }), mat('#d4203a', 0.6, 0.2), 0, 0, 0.02 * s);
      if (s < 0) e.rotation.y = Math.PI;
      add(g, box(0.09, 0.26, 0.02), mat('#b3202e', 0, 0.8), 0.05 * s, 0.33, -0.01).rotation.z = -0.25 * s;
    }
  } else {
    const gold = mat('#ffc83a', 1, 0.2);
    add(g, cyl(0.17, 0.17, 0.035, 30), gold).rotation.x = Math.PI / 2;
    add(g, new THREE.TorusGeometry(0.165, 0.018, 8, 34), gold);
    add(g, box(0.045, 0.17, 0.05), mat('#c98a1e', 1, 0.3));
  }
  joinMeshes(g);
  return g;
}

/** Wooden chest with gold bands. The lid is named so it can swing open. */
export function makeChest(): THREE.Group {
  const g = new THREE.Group();
  const wood = mat('#7a4c2a', 0.05, 0.6, false, 'wood');
  const gold = mat('#e0ac3e', 0.95, 0.22);
  add(g, box(1.1, 0.5, 0.7), wood, 0, 0.25, 0);
  const lid = new THREE.Group();
  lid.name = 'lid';
  lid.position.set(0, 0.5, -0.35);
  g.add(lid);
  const top = new THREE.CylinderGeometry(0.35, 0.35, 1.1, 20, 1, false, 0, Math.PI);
  top.rotateZ(Math.PI / 2);
  top.scale(1, 0.75, 1);
  add(lid, top, wood, 0, 0, 0.35);
  for (const x of [-0.42, 0, 0.42]) {
    add(g, box(0.09, 0.52, 0.74), gold, x, 0.25, 0);
    const b = new THREE.CylinderGeometry(0.365, 0.365, 0.09, 20, 1, false, 0, Math.PI);
    b.rotateZ(Math.PI / 2);
    b.scale(1, 0.75, 1);
    add(lid, b, gold, x, 0, 0.35);
  }
  add(g, box(0.16, 0.18, 0.05), gold, 0, 0.46, 0.37);
  add(g, box(1.0, 0.04, 0.6), neon('#ffcf5a'), 0, 0.49, 0, false);
  joinMeshes(g);
  joinMeshes(lid);
  return g;
}
