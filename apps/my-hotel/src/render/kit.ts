// Small helpers for building models with real-looking surfaces: wood, cloth, metal, plaster and so on.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { icon as paintIcon } from '../icons';
import { tile, type Material } from '../real';

export type Kind = Material | 'plain' | 'skin' | 'chrome' | 'gold' | 'gloss' | 'plaster' | 'marble' | 'slab';

interface Finish {
  detail: Material;
  /** how many world units one copy of the texture covers */
  size: number;
  amount: number;
  bump: number;
  rough: number;
  metal: number;
}

const f = (detail: Material, size: number, amount: number, bump: number, rough: number, metal = 0): Finish => ({ detail, size, amount, bump, rough, metal });
const FINISH: Record<Kind, Finish> = {
  plain: f('concrete', 1.6, 0.22, 0.006, 0.7),
  plaster: f('concrete', 2.4, 0.3, 0.02, 0.92),
  skin: f('leather', 0.5, 0.08, 0, 0.6),
  gloss: f('concrete', 3, 0.05, 0, 0.22),
  marble: f('ice', 1.3, 0.35, 0, 0.18),
  slab: f('rock', 2.6, 0.55, 0.03, 0.9),
  chrome: f('metal', 1.5, 0.25, 0, 0.25, 0.9),
  gold: f('metal', 0.8, 0.3, 0.002, 0.28, 1),
  grass: f('grass', 4.2, 0.8, 0.05, 1),
  dirt: f('dirt', 3, 0.9, 0.08, 1),
  sand: f('sand', 5, 0.8, 0.05, 1),
  snow: f('snow', 6, 0.7, 0.08, 0.8),
  rock: f('rock', 2.4, 0.9, 0.08, 0.95),
  stone: f('stone', 2, 0.8, 0.04, 0.85),
  wood: f('wood', 1.7, 0.95, 0.012, 0.55),
  bark: f('bark', 1.1, 1, 0.06, 1),
  metal: f('metal', 1.6, 0.6, 0.004, 0.42, 0.7),
  asphalt: f('asphalt', 3, 0.9, 0.03, 0.95),
  concrete: f('concrete', 3, 0.8, 0.02, 0.9),
  moon: f('moon', 3, 0.9, 0.05, 1),
  leaves: f('leaves', 1.2, 1, 0.05, 0.8),
  brick: f('brick', 2.2, 0.9, 0.04, 0.9),
  cloth: f('cloth', 0.55, 0.55, 0.008, 0.95),
  ice: f('ice', 3, 0.7, 0.02, 0.2),
  mud: f('mud', 2, 0.9, 0.06, 0.9),
  lava: f('lava', 2, 1, 0, 0.9),
  leather: f('leather', 0.7, 0.6, 0.01, 0.5),
  fur: f('fur', 0.6, 0.9, 0.03, 1),
};

const details = new Map<Material, THREE.CanvasTexture>();
/** The material's light and dark pattern in grey, evened out so it can shade any colour. */
function detailOf(kind: Material) {
  let t = details.get(kind);
  if (t) return t;
  const src = tile(kind);
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const g = c.getContext('2d')!;
  g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += d[i] = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  const k = 127 / (sum / (d.length / 4));
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.min(255, d[i] * k);
  g.putImageData(img, 0, 0);
  t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  details.set(kind, t);
  return t;
}

/** Wrap a material in a texture that keeps its true size on any shape, with matching bumps. */
export function surface<M extends THREE.MeshStandardMaterial>(m: M, kind: Kind): M {
  const k = FINISH[kind];
  m.roughness = k.rough;
  m.metalness = k.metal;
  m.userData.keep = true;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uDetail: { value: detailOf(k.detail) },
      uGrain: { value: new THREE.Vector3(1 / k.size, k.amount, k.bump) },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;\nvarying vec3 vFace;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        mat4 toWorld = modelMatrix;
        #ifdef USE_INSTANCING
          toWorld = modelMatrix * instanceMatrix;
        #endif
        vec3 grow = vec3(length(toWorld[0].xyz), length(toWorld[1].xyz), length(toWorld[2].xyz));
        vAt = position * grow;
        vFace = normal / max(grow, vec3(1e-4));`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vAt;
        varying vec3 vFace;
        uniform sampler2D uDetail;
        uniform vec3 uGrain;
        float grainAt(float k) {
          vec3 w = abs(vFace);
          vec2 p = w.y >= w.x && w.y >= w.z ? vAt.xz : w.x >= w.z ? vAt.zy : vAt.xy;
          return texture2D(uDetail, p * k).r;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float grain = grainAt(uGrain.x);
        float broad = grainAt(uGrain.x * 0.137);
        diffuseColor.rgb *= mix(1.0, grain * 2.0 * (0.7 + 0.6 * broad), uGrain.y);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (uGrain.z > 0.0) {
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float area = dot(sx, r1);
          vec3 slope = sign(area) * (dFdx(grain) * r1 + dFdy(grain) * r2) * uGrain.z * 3.0;
          normal = normalize(abs(area) * normal - slope);
        }`,
      );
  };
  m.customProgramCacheKey = () => 'grain';
  return m;
}

const mats = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: string, kind: Kind = 'plain'): THREE.MeshStandardMaterial {
  const key = color + kind;
  let m = mats.get(key);
  if (!m) {
    m = surface(new THREE.MeshStandardMaterial({ color }), kind);
    m.userData.kind = kind;
    mats.set(key, m);
  }
  return m;
}

const shared = new Map<string, THREE.MeshStandardMaterial>();

/**
 * Join everything still in a group into one shape per kind of surface, so the phone has far fewer
 * things to draw. Colours move from the materials into the shapes. `leave` lists parts that move.
 */
export function compact(root: THREE.Object3D, leave: THREE.Object3D[] = []) {
  root.updateMatrixWorld(true);
  const back = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const piles = new Map<THREE.Material, { mesh: THREE.Mesh; tint: THREE.Color }[]>();
  const visit = (o: THREE.Object3D) => {
    if (leave.includes(o)) return;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !(o as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(mesh.material) && mesh.material.userData.keep) {
      let m = mesh.material as THREE.MeshStandardMaterial;
      const tint = m.userData.kind ? m.color : WHITE;
      if (m.userData.kind) {
        const key = `${m.userData.kind}${m.side}`;
        let s = shared.get(key);
        if (!s) {
          s = surface(new THREE.MeshStandardMaterial({ vertexColors: true, side: m.side }), m.userData.kind);
          shared.set(key, s);
        }
        m = s;
      }
      if (!piles.has(m)) piles.set(m, []);
      piles.get(m)!.push({ mesh, tint });
    }
    o.children.forEach(visit);
  };
  visit(root);
  const at = new THREE.Matrix4(), turn = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const [material, list] of piles) {
    let verts = 0, corners = 0;
    for (const { mesh } of list) {
      verts += mesh.geometry.attributes.position.count;
      corners += mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count;
    }
    const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), col = new Float32Array(verts * 3), uv = new Float32Array(verts * 2);
    const idx = new Uint32Array(corners);
    let p = 0, c = 0;
    for (const { mesh, tint } of list) {
      const g = mesh.geometry;
      at.multiplyMatrices(back, mesh.matrixWorld);
      turn.getNormalMatrix(at);
      const { position, normal, uv: map } = g.attributes;
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i).applyMatrix4(at).toArray(pos, (p + i) * 3);
        v.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize().toArray(nor, (p + i) * 3);
        tint.toArray(col, (p + i) * 3);
        uv[(p + i) * 2] = map.getX(i);
        uv[(p + i) * 2 + 1] = map.getY(i);
      }
      const n = g.index?.count ?? position.count;
      for (let i = 0; i < n; i++) idx[c + i] = p + (g.index ? g.index.getX(i) : i);
      p += position.count;
      c += n;
      mesh.removeFromParent();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.userData.joined = true;
    const m = new THREE.Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
  }
}
const WHITE = new THREE.Color('#ffffff');

/** Free the shapes made by compact() when their owner leaves. */
export function release(root: THREE.Object3D) {
  root.traverse((o) => {
    const g = (o as THREE.Mesh).geometry;
    if (g?.userData.joined) g.dispose();
  });
}

/** A surface that gives off light: lamp shades, screens, glowing windows. */
export function lit(color: string, power = 1): THREE.MeshStandardMaterial {
  const key = `${color}lit${power}`;
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: power, roughness: 0.6 });
    m.userData.keep = true;
    mats.set(key, m);
  }
  return m;
}

export function painted(tex: THREE.Texture, transparent = true, rough = 0.8) {
  return new THREE.MeshStandardMaterial({ map: tex, transparent, roughness: rough });
}

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const sphereGeo = new THREE.SphereGeometry(1, 28, 20);

/** A box sitting on y (its bottom), centred on x/z. */
export function box(parent: THREE.Object3D, w: number, h: number, d: number, color: string, x: number, y: number, z: number, ry = 0, kind: Kind = 'plain') {
  const m = new THREE.Mesh(boxGeo, mat(color, kind));
  m.scale.set(w, h, d);
  m.position.set(x, y + h / 2, z);
  m.rotation.y = ry;
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function cyl(parent: THREE.Object3D, rt: number, rb: number, h: number, color: string, x: number, y: number, z: number, seg = 20, kind: Kind = 'plain') {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color, kind));
  m.position.set(x, y + h / 2, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function ball(parent: THREE.Object3D, r: number, color: string, x: number, y: number, z: number, kind: Kind = 'plain') {
  const m = new THREE.Mesh(sphereGeo, mat(color, kind));
  m.scale.setScalar(r);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

const softGeos = new Map<string, RoundedBoxGeometry>();
/** A box with rounded edges, for cushions, mattresses and furniture. */
export function soft(parent: THREE.Object3D, w: number, h: number, d: number, color: string, kind: Kind, x: number, y: number, z: number, r = 0.08) {
  const key = [w, h, d, r].map((v) => v.toFixed(3)).join();
  let geo = softGeos.get(key);
  if (!geo) softGeos.set(key, (geo = new RoundedBoxGeometry(w, h, d, r < 0.05 ? 1 : 2, Math.min(r, w / 2, h / 2, d / 2))));
  const m = new THREE.Mesh(geo, mat(color, kind));
  m.position.set(x, y + h / 2, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** A cheap repeatable wobble for folds in cloth. */
const wobble = (x: number, y: number, k: number) =>
  Math.sin(x * 4.1 + k + Math.sin(y * 3.3 + k) * 1.4) * 0.5 + Math.sin(y * 7.3 - x * 3.7 + k * 2.1) * 0.3 + Math.sin(x * 13 + y * 9 + k) * 0.14;

/** A blanket laid over a bed: flat on top, hanging at the sides, with soft folds. */
export function drape(parent: THREE.Object3D, color: string, x: number, z: number, someoneIn = false) {
  const W = 2.5, D = 2.2;
  const g = new THREE.PlaneGeometry(W, D, 48, 40);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let px = p.getX(i), pz = p.getZ(i);
    const fold = wobble(px * 1.3, pz * 1.3, 2);
    let y = 0.785 + fold * 0.018;
    const over = Math.abs(px) - 0.96, foot = pz - 0.92;
    if (someoneIn) y += 0.24 * Math.exp(-((px / 0.3) ** 4)) * Math.min(1, Math.max(0, (1.1 - pz) * 3)) + (Math.exp(-(((pz - 0.62) / 0.16) ** 2)) * Math.exp(-((px / 0.25) ** 4))) * 0.08;
    const hang = Math.max(0, over, foot);
    if (hang > 0) {
      y -= hang * 1.25;
      const out = 0.04 + Math.sin((over > foot ? pz : px) * 15) * 0.025 * Math.min(1, hang * 6);
      if (over > 0) px = Math.sign(px) * (0.96 + out);
      if (foot > 0) pz = 0.92 + out;
    }
    p.setXYZ(i, px, y, pz);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat(color, 'cloth'));
  (m.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  m.position.set(x, 0, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
}

/** Something soft dropped in a crumpled heap. */
export function heap(parent: THREE.Object3D, r: number, h: number, color: string, x: number, y: number, z: number, k: number) {
  const g = new THREE.SphereGeometry(1, 40, 26);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i), b = p.getY(i), c = p.getZ(i);
    const ridge = 1 - Math.abs(wobble(a * 1.8 + b, c * 1.8 - b, k)) * 0.75;
    const s = 0.72 + ridge * 0.36;
    p.setXYZ(i, a * s * r, Math.max(-0.1, b) * s * h, c * s * r * 0.85);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat(color, 'cloth'));
  m.position.set(x, y, z);
  m.rotation.y = k;
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
}

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A flat textured plane lying on the ground. */
export function decal(parent: THREE.Object3D, w: number, d: number, material: THREE.Material, x: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export const UI_FONT = 'Fredoka, "Trebuchet MS", sans-serif';

/** A camera-facing label drawn on a canvas; call redraw() to change it. */
export class Label {
  readonly sprite: THREE.Sprite;
  private canvas: HTMLCanvasElement;
  private tex: THREE.CanvasTexture;
  private key = '';
  constructor(w: number, h: number, scale: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = w;
    this.canvas.height = h;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, depthTest: false, transparent: true, toneMapped: false }));
    this.sprite.scale.set((scale * w) / h, scale, 1);
    this.sprite.renderOrder = 10;
  }
  draw(key: string, fn: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
    if (key === this.key) return;
    this.key = key;
    const g = this.canvas.getContext('2d')!;
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    fn(g, this.canvas.width, this.canvas.height);
    this.tex.needsUpdate = true;
  }
  dispose() {
    this.tex.dispose();
    (this.sprite.material as THREE.SpriteMaterial).dispose();
  }
}

/** Speech bubble with an emoji and an optional ring (0..1) in the corner. */
export function drawBubble(g: CanvasRenderingContext2D, icon: string, ring: number | null, ringColor: string) {
  g.fillStyle = 'rgba(0,0,0,0.18)';
  roundRect(g, 26, 30, 204, 170, 50);
  g.fill();
  const card = g.createLinearGradient(0, 20, 0, 236);
  card.addColorStop(0, '#fffdf8');
  card.addColorStop(1, '#ddd6c8');
  g.fillStyle = card;
  roundRect(g, 20, 20, 204, 170, 50);
  g.fill();
  g.beginPath();
  g.moveTo(100, 186);
  g.lineTo(122, 236);
  g.lineTo(146, 186);
  g.fill();
  paintIcon(g, icon, 122, 106, 124);
  if (ring !== null) {
    g.lineWidth = 14;
    g.strokeStyle = '#eee';
    g.beginPath();
    g.arc(212, 40, 26, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = ringColor;
    g.beginPath();
    g.arc(212, 40, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ring);
    g.stroke();
  }
}

/** Round progress ring with an emoji in the middle. */
export function drawRing(g: CanvasRenderingContext2D, icon: string, progress: number, color: string) {
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.beginPath();
  g.arc(128, 128, 104, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 22;
  g.strokeStyle = '#e0e0e0';
  g.beginPath();
  g.arc(128, 128, 88, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(128, 128, 88, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, progress));
  g.stroke();
  paintIcon(g, icon, 128, 128, 112);
}
