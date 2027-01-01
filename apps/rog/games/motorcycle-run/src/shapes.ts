// Small helpers for building smooth things out of code.
import * as THREE from 'three';
import { surface, type Kind } from './surfaces';

/** One slice of a smooth body: where it is along x, its middle height, half height, half width, and how boxy it is. */
export type Slice = [x: number, y: number, h: number, w: number, box?: number];

/** Skins a row of slices into one smooth shape. */
export function loft(slices: Slice[], around = 20, between = 5): THREE.BufferGeometry {
  const rows: Slice[] = [];
  const at = (i: number) => slices[Math.max(0, Math.min(slices.length - 1, i))];
  for (let i = 0; i < slices.length - 1; i++) for (let j = 0; j < between; j++) {
    const u = j / between;
    const mix = (k: number) => {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)].map((s) => s[k] ?? 2);
      return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
    };
    rows.push([mix(0), mix(1), Math.max(0.001, mix(2)), Math.max(0.001, mix(3)), Math.max(1.6, mix(4))]);
  }
  rows.push(slices[slices.length - 1]);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  rows.forEach(([x, y, h, w, box = 2], r) => {
    for (let a = 0; a <= around; a++) {
      const t = (a / around) * Math.PI * 2;
      const c = Math.cos(t);
      const s = Math.sin(t);
      pos.push(x, y + Math.sign(s) * Math.abs(s) ** (2 / box) * h, Math.sign(c) * Math.abs(c) ** (2 / box) * w);
      uv.push(r / rows.length * 2, a / around * 2);
      if (r && a < around) {
        const i = r * (around + 1) + a;
        const p = i - around - 1;
        idx.push(p, i, p + 1, i, i + 1, p + 1);
      }
    }
  });
  const n = rows.length;
  for (const [row, flip] of [[0, true], [n - 1, false]] as const) {
    const c = pos.length / 3;
    pos.push(rows[row][0], rows[row][1], 0);
    uv.push(0, 0);
    for (let a = 0; a < around; a++) {
      const i = row * (around + 1) + a;
      idx.push(...(flip ? [c, i, i + 1] : [c, i + 1, i]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A flat outline (side view) given some thickness, with rounded edges. */
export function plate(points: [number, number][], thick: number, bevel = 0.02, curve = true): THREE.BufferGeometry {
  const v = points.map(([x, y]) => new THREE.Vector2(x, y));
  const s = new THREE.Shape();
  s.moveTo(v[0].x, v[0].y);
  if (curve) s.splineThru([...v.slice(1), v[0]]);
  else v.slice(1).forEach((p) => s.lineTo(p.x, p.y));
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -thick / 2);
  return g;
}

export type V3 = [number, number, number];
/** A round bar through some points. */
export function pipe(points: V3[], r: number, seg = 24, sides = 10): THREE.BufferGeometry {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), seg, r, sides);
}
/** A straight bar from a to b. */
export function bar(a: V3, b: V3, r: number, r2 = r, sides = 12): THREE.BufferGeometry {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const g = new THREE.CylinderGeometry(r2, r, A.distanceTo(B), sides);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  const m = A.add(B).multiplyScalar(0.5);
  return g.translate(m.x, m.y, m.z);
}

export function mat(color: THREE.ColorRepresentation, kind: Kind | null, o: Partial<THREE.MeshPhysicalMaterialParameters> = {}, repeat = 1): THREE.MeshPhysicalMaterial {
  const p: THREE.MeshPhysicalMaterialParameters = { color, roughness: 0.6, ...o };
  if (kind) {
    const s = surface(kind);
    const t = (x: THREE.Texture) => {
      if (repeat === 1) return x;
      const c = x.clone();
      c.repeat.setScalar(repeat);
      return c;
    };
    p.map = t(s.map);
    p.normalMap = t(s.normalMap);
    p.roughnessMap = t(s.roughnessMap);
    p.roughness = o.roughness ?? 1;
  }
  return new THREE.MeshPhysicalMaterial(p);
}
export function mesh(g: THREE.BufferGeometry, m: THREE.Material, at?: V3, shadow = true): THREE.Mesh {
  const o = new THREE.Mesh(g, m);
  if (at) o.position.set(...at);
  o.castShadow = shadow;
  o.receiveShadow = shadow;
  return o;
}
/** Frees what a finished map used. Shared textures stay, because the next map uses them again. */
export function dispose(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    for (const x of ([] as THREE.Material[]).concat(m.material ?? [])) x.dispose();
  });
}
/** Plain paint for very slow computers: no shine and no bumps, but several times less work to draw. */
export function plain(root: THREE.Object3D) {
  const made = new Map<THREE.Material, THREE.Material>();
  const swap = (m: THREE.Material) => {
    if (!(m instanceof THREE.MeshStandardMaterial)) return m;
    let p = made.get(m);
    if (!p) {
      p = new THREE.MeshLambertMaterial({ color: m.color, map: m.map, vertexColors: m.vertexColors, side: m.side, transparent: m.transparent, opacity: m.opacity, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity, alphaTest: m.alphaTest });
      made.set(m, p);
      m.dispose();
    }
    return p;
  };
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
  });
}
