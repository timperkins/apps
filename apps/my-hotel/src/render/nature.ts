// Trees, bushes, grass and flowers. Leaves are cut-out cards, and each kind of plant is drawn in one
// go however many there are, so a whole forest stays fast on a phone.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture, mat } from './kit';

export type PlantKind = 'tree' | 'pine' | 'palm' | 'bush' | 'grass' | 'flower';

/** Where one plant stands: x, height above ground, z, size, turn and (for flowers) a colour. */
export interface Spot {
  x: number;
  y?: number;
  z: number;
  s: number;
  turn: number;
  tint?: string;
}

const rand = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

type G2 = CanvasRenderingContext2D;

function leafShape(g: G2, x: number, y: number, len: number, wide: number, turn: number, light: number, hue: number) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  const c = g.createLinearGradient(0, -wide, 0, wide);
  c.addColorStop(0, `hsl(${hue} 44% ${light + 8}%)`);
  c.addColorStop(1, `hsl(${hue + 8} 48% ${light - 7}%)`);
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.45, -wide, len, 0);
  g.quadraticCurveTo(len * 0.45, wide, 0, 0);
  g.fill();
  g.strokeStyle = `hsl(${hue} 40% ${light + 14}% / 0.7)`;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(len, 0);
  g.stroke();
  g.restore();
}

const pictures: Record<PlantKind | 'snowpine', (g: G2, w: number, h: number) => void> = {
  tree(g, w, h) {
    const r = rand(5);
    for (let k = 0; k < 95; k++) {
      const a = r() * 6.3, d = Math.sqrt(r()) * w * 0.36;
      leafShape(g, w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, 34 + r() * 14, 12, a + (r() - 0.5) * 2, 20 + (k / 95) * 16 + r() * 6, 88 + r() * 22);
    }
  },
  bush: (g, w, h) => pictures.tree(g, w, h),
  pine(g, w, h) {
    needles(g, w, h, false);
  },
  snowpine(g, w, h) {
    needles(g, w, h, true);
  },
  palm(g, w, h) {
    // the stem runs along the top to bottom of the picture
    for (let y = 6; y < h - 4; y += 4.5) {
      const u = y / h;
      const len = w * 0.5 * Math.sin(Math.min(1, u * 5 + 0.2) * 1.571) * (1 - u ** 4 * 0.85);
      for (const s of [-1, 1]) leafShape(g, w / 2, y, len, 4.6, s > 0 ? 0.42 : Math.PI - 0.42, 24 + ((y * 7) % 13), 82 + ((y * 3) % 17));
    }
    g.strokeStyle = '#a9a556';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(w / 2, 0);
    g.lineTo(w / 2, h);
    g.stroke();
  },
  grass(g, w, h) {
    const r = rand(9);
    for (let k = 0; k < 44; k++) {
      const x = w * (0.12 + r() * 0.76), tip = x + (r() - 0.5) * w * 0.4, top = h * (0.05 + r() * 0.5);
      g.fillStyle = `hsl(${78 + r() * 26} 42% ${24 + r() * 22}%)`;
      g.beginPath();
      g.moveTo(x - 3.5, h);
      g.quadraticCurveTo(x - 1, h * 0.6, tip, top);
      g.quadraticCurveTo(x + 4, h * 0.6, x + 3.5, h);
      g.fill();
    }
  },
  flower(g, w, h) {
    g.translate(w / 2, h / 2);
    for (const [n, len, off] of [[9, 0.46, 0], [8, 0.33, 0.3]]) {
      for (let k = 0; k < n; k++) {
        g.save();
        g.rotate((k / n) * Math.PI * 2 + off);
        const c = g.createLinearGradient(0, 0, w * len, 0);
        c.addColorStop(0, '#a89a90');
        c.addColorStop(0.6, '#f1ece8');
        c.addColorStop(1, '#ffffff');
        g.fillStyle = c;
        g.beginPath();
        g.ellipse(w * len * 0.55, 0, w * len * 0.45, w * 0.085, 0, 0, 7);
        g.fill();
        g.strokeStyle = 'rgba(90,60,60,0.3)';
        g.stroke();
        g.restore();
      }
    }
    g.fillStyle = '#8f6a1c';
    g.beginPath();
    g.arc(0, 0, w * 0.1, 0, 7);
    g.fill();
  },
};

function needles(g: G2, w: number, h: number, snowy: boolean) {
  // a branch that grows from the top edge down, with twigs on each side
  const r = rand(3);
  const twig = (x0: number, y0: number, x1: number, y1: number, len: number) => {
    const n = Math.hypot(x1 - x0, y1 - y0) / 2.2;
    const a = Math.atan2(y1 - y0, x1 - x0);
    for (let k = 0; k < n; k++) {
      const x = x0 + ((x1 - x0) * k) / n, y = y0 + ((y1 - y0) * k) / n;
      for (const s of [-1, 1]) {
        const t = a + s * (0.6 + r() * 0.35);
        const white = snowy && r() < 0.22;
        g.strokeStyle = white ? `hsl(208 40% ${84 + r() * 14}%)` : `hsl(${118 + r() * 30} 32% ${15 + r() * 17}%)`;
        g.lineWidth = white ? 3.6 : 2.3;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(t) * len, y + Math.sin(t) * len);
        g.stroke();
      }
    }
  };
  for (let y = h * 0.08; y < h * 0.86; y += h * 0.085) {
    const reach = w * 0.4 * (1 - (y / h) * 0.72);
    for (const s of [-1, 1]) twig(w / 2, y, w / 2 + s * reach, y + reach * 0.75, 15);
  }
  twig(w / 2, 0, w / 2, h * 0.95, 17);
}

const cards = new Map<string, THREE.MeshStandardMaterial>();
function cardMat(kind: keyof typeof pictures) {
  let m = cards.get(kind);
  if (m) return m;
  const map = canvasTexture(256, 256, pictures[kind]);
  m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85 });
  // leaves are lit by the way the whole crown faces, on both sides of each card
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => 'leaf';
  m.userData.keep = true;
  cards.set(kind, m);
  return m;
}

/** Collects flat cards into one shape. */
class Cards {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private idx: number[] = [];
  /** A card given by its corner, two edges and the way it should catch the light. */
  add(o: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, n: THREE.Vector3, v0 = 0, v1 = 1) {
    const at = this.pos.length / 3;
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      this.pos.push(o.x + u.x * a + v.x * b, o.y + u.y * a + v.y * b, o.z + u.z * a + v.z * b);
      this.nor.push(n.x, n.y, n.z);
      this.uv.push(a, v0 + (v1 - v0) * b);
    }
    this.idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    return g;
  }
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function trunk(points: THREE.Vector3[], r0: number, r1: number) {
  const curve = new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(curve, 10, 1, 9);
  const p = g.attributes.position;
  // taper it towards the top
  for (let ring = 0; ring <= 10; ring++) {
    const c = curve.getPointAt(ring / 10);
    const r = r0 + (r1 - r0) * (ring / 10) + (ring === 0 ? r0 * 0.4 : 0);
    for (let k = 0; k <= 9; k++) {
      const i = ring * 10 + k;
      p.setXYZ(i, c.x + (p.getX(i) - c.x) * r, c.y + (p.getY(i) - c.y) * r, c.z + (p.getZ(i) - c.z) * r);
    }
  }
  return g;
}

function crownCards(lobes: [number, number, number, number][], n: number, size: number, seed: number) {
  const r = rand(seed);
  const c = new Cards();
  const mid = V(0, lobes.reduce((a, l) => a + l[1], 0) / lobes.length - 0.35, 0);
  for (const [x, y, z, R] of lobes) {
    for (let k = 0; k < n; k++) {
      const h = 1 - (2 * (k + 0.5)) / n, a = k * 2.4 + r();
      const out = V(Math.cos(a) * Math.sqrt(1 - h * h), h, Math.sin(a) * Math.sqrt(1 - h * h));
      const at = V(x, y, z).addScaledVector(out, R * (0.62 + r() * 0.36));
      const face = out.clone().add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.1)).normalize();
      const u = V(r() - 0.5, r() - 0.5, r() - 0.5).cross(face).normalize().multiplyScalar(size * (0.8 + r() * 0.5));
      const v = u.clone().cross(face).normalize().multiplyScalar(u.length());
      const n2 = at.clone().sub(mid).normalize().lerp(V(0, 1, 0), 0.25).normalize();
      c.add(at.clone().addScaledVector(u, -0.5).addScaledVector(v, -0.5), u, v, n2);
    }
  }
  return c.build();
}

interface Model {
  wood?: { geo: THREE.BufferGeometry; mat: THREE.Material };
  leaf: { geo: THREE.BufferGeometry; mat: THREE.Material };
}

const models = new Map<string, Model>();
function modelOf(kind: PlantKind, snowy: boolean): Model {
  const key = kind + (snowy ? 'snow' : '');
  let m = models.get(key);
  if (m) return m;
  if (kind === 'tree') {
    const wood = mergeGeometries([
      trunk([V(0, 0, 0), V(0.04, 0.7, 0.02), V(-0.03, 1.5, 0)], 0.17, 0.09),
      trunk([V(0, 0.95, 0), V(0.3, 1.45, 0.1), V(0.6, 1.95, 0.2)], 0.08, 0.03),
      trunk([V(0, 1.05, 0), V(-0.3, 1.6, -0.12), V(-0.55, 2.1, -0.1)], 0.08, 0.03),
    ]);
    m = {
      wood: { geo: wood, mat: mat('#6b5140', 'bark') },
      leaf: { geo: crownCards([[0, 2.35, 0, 0.85], [0.6, 2, 0.25, 0.62], [-0.6, 2.05, -0.1, 0.65], [0.1, 1.95, -0.6, 0.58], [-0.1, 1.95, 0.62, 0.58]], 34, 0.62, 11), mat: cardMat('tree') },
    };
  } else if (kind === 'bush') {
    m = { leaf: { geo: crownCards([[0, 0.45, 0, 0.45], [0.3, 0.32, 0.1, 0.3]], 26, 0.4, 7), mat: cardMat('bush') } };
  } else if (kind === 'pine') {
    const c = new Cards();
    const r = rand(21);
    const tiers = 11;
    for (let t = 0; t < tiers; t++) {
      const u = t / (tiers - 1);
      const y = 0.75 + u * 3.05, reach = 1.5 * (1 - u) ** 0.85 + 0.2, n = Math.round(11 - u * 5);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + t * 0.9 + r() * 0.3;
        const out = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a));
        const wide = reach * 0.86 + 0.12;
        const end = out.clone().multiplyScalar(reach).add(V(0, -reach * 0.42 - 0.05, 0));
        c.add(V(0, y, 0).addScaledVector(side, -wide / 2).add(end), side.clone().multiplyScalar(wide), end.clone().multiplyScalar(-1), out.clone().multiplyScalar(0.75).add(V(0, 0.8, 0)).normalize());
      }
    }
    const top = V(0, 3.55, 0);
    for (const s of [V(0.45, 0, 0), V(0, 0, 0.45)]) c.add(top.clone().addScaledVector(s, -0.5), s, V(0, 0.75, 0), V(0, 1, 0));
    m = {
      wood: { geo: trunk([V(), V(0, 1.6, 0), V(0, 3.6, 0)], 0.2, 0.03), mat: mat('#5a4334', 'bark') },
      leaf: { geo: c.build(), mat: cardMat(snowy ? 'snowpine' : 'pine') },
    };
  } else if (kind === 'palm') {
    const c = new Cards();
    const r = rand(4);
    const top = V(0.55, 4.15, 0);
    for (let k = 0; k < 17; k++) {
      const a = k * 2.4 + r() * 0.3, lift = 0.95 - (k / 17) * 1.35, len = 2.1 + r() * 0.35;
      const side = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.92);
      let at = top.clone(), rise = lift;
      const seg = 6;
      for (let i = 0; i < seg; i++) {
        const step = V(Math.cos(a) * Math.cos(rise), Math.sin(rise), Math.sin(a) * Math.cos(rise)).multiplyScalar(len / seg);
        const n = side.clone().cross(step).normalize();
        if (n.y < 0) n.negate();
        n.lerp(V(0, 1, 0), 0.35).normalize();
        // the picture's stem starts at its top edge
        c.add(at.clone().addScaledVector(side, -0.5), side, step, n, 1 - i / seg, 1 - (i + 1) / seg);
        at = at.clone().add(step);
        rise -= 0.34;
      }
    }
    const nuts = [0, 2.1, 4.2].map((a) => new THREE.SphereGeometry(0.13, 10, 8).translate(0.55 + Math.cos(a) * 0.15, 3.98, Math.sin(a) * 0.15));
    m = {
      wood: { geo: mergeGeometries([trunk([V(), V(0.12, 1.3, 0), V(0.32, 2.8, 0), V(0.55, 4.15, 0)], 0.2, 0.11), ...nuts]), mat: mat('#8d745a', 'bark') },
      leaf: { geo: c.build(), mat: cardMat('palm') },
    };
  } else if (kind === 'grass') {
    const c = new Cards();
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI;
      const side = V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.75);
      c.add(side.clone().multiplyScalar(-0.5), side, V(0, 0.42, 0), V(0, 1, 0));
    }
    m = { leaf: { geo: c.build(), mat: cardMat('grass') } };
  } else {
    const c = new Cards();
    c.add(V(-0.17, 0.42, 0.15), V(0.34, 0, 0), V(0, 0.06, -0.34), V(0, 1, 0.1).normalize());
    m = {
      wood: { geo: mergeGeometries([trunk([V(), V(0.01, 0.2, 0), V(0, 0.44, 0)], 0.012, 0.01), new THREE.SphereGeometry(0.09, 6, 4).scale(1.4, 0.35, 0.5).translate(0.06, 0.16, 0)]), mat: mat('#4c7a34') },
      leaf: { geo: c.build(), mat: cardMat('flower') },
    };
  }
  models.set(key, m);
  return m;
}

/** Put many plants of one kind in the scene. */
export function grow(root: THREE.Object3D, kind: PlantKind, spots: Spot[], snowy = false) {
  if (!spots.length) return;
  const m = modelOf(kind, snowy);
  const q = new THREE.Quaternion(), up = V(0, 1, 0), M = new THREE.Matrix4();
  for (const p of [m.wood, m.leaf]) {
    if (!p) continue;
    const mesh = new THREE.InstancedMesh(p.geo, p.mat, spots.length);
    spots.forEach((s, i) => {
      M.compose(V(s.x, s.y ?? 0, s.z), q.setFromAxisAngle(up, s.turn), V(s.s, s.s, s.s));
      mesh.setMatrixAt(i, M);
      if (p === m.leaf) mesh.setColorAt(i, new THREE.Color(s.tint ?? '#ffffff').multiplyScalar(s.tint ? 1 : 1.05 + ((i * 37) % 40) / 100));
    });
    mesh.castShadow = kind !== 'grass';
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
  }
}
