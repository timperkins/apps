// Body parts: smooth shapes built from cross-sections, and a face.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** One cross-section: height, half width, half depth, and how far it sits forward. */
export type Ring = [y: number, rx: number, rz: number, z?: number];

/** A closed skin over cross-sections, smoothed between them. folds adds cloth creases. */
export function loft(rings: Ring[], seg = 20, o: { folds?: number; count?: number; open?: boolean; power?: number } = {}): THREE.BufferGeometry {
  const sub = 5;
  const pts = rings.map((r) => new THREE.Vector4(r[0], r[1], r[2], r[3] ?? 0));
  const rows: THREE.Vector4[] = [];
  const cr = (a: number, b: number, c: number, d: number, t: number) =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    for (let k = 0; k < sub; k++) {
      const t = k / sub;
      rows.push(new THREE.Vector4(cr(a.x, b.x, c.x, d.x, t), Math.max(0.001, cr(a.y, b.y, c.y, d.y, t)), Math.max(0.001, cr(a.z, b.z, c.z, d.z, t)), cr(a.w, b.w, c.w, d.w, t)));
    }
  }
  rows.push(pts[pts.length - 1]);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const y0 = rows[0].x;
  const y1 = rows[rows.length - 1].x;
  const pw = o.power ?? 1;
  rows.forEach((r) => {
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const down = (y1 - r.x) / (y1 - y0);
      const f = 1 + (o.folds ?? 0) * down * (Math.sin(a * (o.count ?? 9)) * 0.6 + Math.sin(a * ((o.count ?? 9) + 4) + 1.3) * 0.4);
      const c = Math.cos(a);
      const n = Math.sin(a);
      pos.push(Math.sign(c) * Math.abs(c) ** pw * r.y * f, r.x, Math.sign(n) * Math.abs(n) ** pw * r.z * f + r.w);
      uv.push((s / seg) * 2, r.x * 4);
    }
  });
  const w = seg + 1;
  for (let i = 0; i < rows.length - 1; i++) for (let s = 0; s < seg; s++) {
    const p = i * w + s;
    idx.push(p, p + w, p + 1, p + 1, p + w, p + w + 1);
  }
  if (!o.open) for (const [row, flip] of [[0, false], [rows.length - 1, true]] as const) {
    const c = pos.length / 3;
    pos.push(0, rows[row].x, rows[row].w);
    uv.push(0.5, 0.5);
    for (let s = 0; s < seg; s++) {
      const p = row * w + s;
      if (flip) idx.push(p, c, p + 1);
      else idx.push(p, p + 1, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // the seam where the skin closes should not show
  const nm = g.attributes.normal as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const u = new THREE.Vector3();
  for (let i = 0; i < rows.length; i++) {
    v.fromBufferAttribute(nm, i * w).add(u.fromBufferAttribute(nm, i * w + seg)).normalize();
    nm.setXYZ(i * w, v.x, v.y, v.z);
    nm.setXYZ(i * w + seg, v.x, v.y, v.z);
  }
  return g;
}

const bump = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);

export interface Face {
  skin: THREE.ColorRepresentation;
  brow: THREE.ColorRepresentation;
  /** 0 for a boy's soft face, 1 for a grown-up's. */
  age: number;
  /** Color of patterns painted over the whole head. */
  marks?: THREE.ColorRepresentation;
}

/** A head about 24 cm tall, looking along +z, centered on its middle. */
export function headShape(f: Face): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 72, 64);
  const p = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const skin = new THREE.Color(f.skin);
  const lip = skin.clone().lerp(new THREE.Color('#9c3d3a'), 0.42);
  const pink = skin.clone().lerp(new THREE.Color('#c4584a'), 0.25);
  const shade = skin.clone().multiplyScalar(0.62);
  const hair = new THREE.Color(f.brow);
  const c = new THREE.Color();
  const A = f.age;
  const paint = f.marks ? new THREE.Color(f.marks) : null;
  for (let i = 0; i < p.count; i++) {
    const dx = p.getX(i);
    const dy = p.getY(i);
    const dz = p.getZ(i);
    let x = dx * 0.077;
    let y = dy * 0.122;
    let z = dz * (dz > 0 ? 0.09 : 0.103);
    // jaw narrows toward the chin, back of the skull tucks into the neck
    const low = Math.max(0, -dy);
    x *= 1 - low * low * (0.36 - A * 0.06);
    if (dz < 0) z *= 1 - low * 0.42;
    else z *= 1 - low * low * 0.1;
    x *= 1 + Math.max(0, dy) * 0.05;
    if (dz > 0.05) {
      const front = Math.min(1, (dz - 0.05) * 3);
      const X = Math.abs(x);
      // flatter face than a ball
      z += front * 0.013 * (X / 0.07) ** 2 * (dy > -0.6 ? 1 : 0.4);
      const nose = Math.exp(-((x / (0.0085 + 0.007 * THREE.MathUtils.clamp((0.025 - y) / 0.05, 0, 1))) ** 2)) * THREE.MathUtils.smoothstep(0.034 - y, 0, 0.055) * (1 - THREE.MathUtils.smoothstep(-y, 0.019, 0.031));
      z += front * nose * (0.021 + A * 0.006);
      z += front * bump(X, y, 0.0115, -0.02, 0.006, 0.0065) * 0.007;
      z -= front * bump(X, y, 0.031, 0.016, 0.017, 0.0115) * 0.0135;
      z += front * bump(X, y, 0.03, 0.036, 0.024, 0.0075) * (0.002 + A * 0.004);
      z += front * bump(X, y, 0.047, -0.012, 0.018, 0.016) * 0.004;
      const m = Math.exp(-((x / 0.023) ** 4));
      z += front * m * (bump(0, y, 0, -0.0475, 1, 0.0058) * 0.0048 + bump(0, y, 0, -0.0595, 1, 0.0066) * 0.0058 - bump(0, y, 0, -0.0533, 1, 0.0021) * 0.0045);
      z -= front * bump(x, y, 0, -0.073, 0.024, 0.006) * 0.0035;
      z += front * bump(x, y, 0, -0.094, 0.021, 0.014) * (0.005 + A * 0.004);
      c.copy(skin);
      c.lerp(pink, front * (bump(X, y, 0.043, -0.02, 0.02, 0.018) * 0.7 + nose * 0.35));
      c.lerp(shade, front * bump(X, y, 0.031, 0.017, 0.016, 0.01) * 0.5);
      c.lerp(shade, front * bump(X, y, 0.0085, -0.0285, 0.0045, 0.0024) * 0.9);
      const edge = Math.exp(-((x / 0.021) ** 6));
      c.lerp(lip, front * edge * Math.min(1, bump(0, y, 0, -0.0475, 1, 0.005) + bump(0, y, 0, -0.0592, 1, 0.006)));
      c.lerp(shade, front * edge * bump(0, y, 0, -0.0533, 1, 0.0016) * 0.95);
      const arch = 0.0375 + 0.004 * Math.sin(((X - 0.012) / 0.038) * Math.PI);
      c.lerp(hair, front * (X > 0.011 && X < 0.053 ? 1 : 0) * Math.exp(-(((y - arch) / 0.0033) ** 2)) * 0.88);
      if (A > 0.5) c.lerp(shade, front * low * 0.18);
    } else c.copy(skin);
    if (paint) {
      const X = Math.abs(x);
      const line = THREE.MathUtils.smoothstep(Math.sin(X * 118 + Math.abs(y + 0.01) * 74 - 0.4), -0.25, 0.15);
      const eye = dz > 0 ? bump(X, y, 0.032, 0.018, 0.019, 0.017) * 1.5 : 0;
      const mouth = dz > 0.4 ? Math.exp(-((X / 0.028) ** 4)) * bump(0, y, 0, -0.053, 1, 0.016) : 0;
      c.lerp(paint, Math.min(0.94, Math.max(line, eye) * (1 - mouth)));
    }
    p.setXYZ(i, x, y, z);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

let eyeTex: Map<string, THREE.Texture> | undefined;
/** White, iris and pupil, with the iris facing +z. */
export function eyeTexture(color: string): THREE.Texture {
  eyeTex ??= new Map();
  const old = eyeTex.get(color);
  if (old) return old;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e4dcd2';
  g.fillRect(0, 0, 256, 128);
  // where SphereGeometry's texture meets +z
  const cx = 64;
  const r = g.createRadialGradient(cx, 64, 3, cx, 64, 21);
  r.addColorStop(0, '#000');
  r.addColorStop(0.4, '#050505');
  r.addColorStop(0.46, color);
  r.addColorStop(0.85, color);
  r.addColorStop(1, '#141414');
  g.fillStyle = r;
  g.beginPath();
  g.ellipse(cx, 64, 21, 21, 0, 0, 7);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  eyeTex.set(color, t);
  return t;
}

/** Locks of hair over the scalp (or along the jaw, for a beard). */
export function hairShape(beard = false, length = 1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  let s = 5;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const n = beard ? 260 : 1500;
  for (let i = 0; i < n; i++) {
    const dir = new THREE.Vector3();
    if (beard) {
      const a = (R() - 0.5) * 2.5;
      dir.set(Math.sin(a) * 0.8, -0.45 - R() * 0.5, Math.cos(a)).normalize();
    } else {
      // everywhere but the face
      const u = R() * 2 - 1;
      const a = R() * Math.PI * 2;
      const k = Math.sqrt(1 - u * u);
      dir.set(Math.cos(a) * k, u, Math.sin(a) * k);
      if (dir.y < (dir.z > 0.1 ? 0.5 + Math.abs(dir.x) * 0.1 : dir.z > -0.2 ? 0.1 : -0.4)) continue;
    }
    const at = new THREE.Vector3(dir.x * 0.076, dir.y * 0.12, dir.z * (dir.z > 0 ? 0.088 : 0.101));
    const len = (beard ? 0.03 + R() * 0.02 : 0.045 + 0.025 * R()) * length;
    const g = new THREE.CylinderGeometry(0.0008, beard ? 0.0036 : 0.0062, len, 3, 3, true);
    g.translate(0, len / 2, 0);
    // swept back and to the side, with a fringe in front
    const flow = beard ? new THREE.Vector3(dir.x * 0.3, -1, 0.35) : dir.y > 0.55 ? new THREE.Vector3(0.7 + dir.x, -0.1, dir.z * 0.9 - 0.1) : new THREE.Vector3(dir.x * 0.6 + 0.15, -0.75, -0.65);
    flow.x += (R() - 0.5) * 0.5;
    flow.y += (R() - 0.5) * 0.35;
    flow.normalize().addScaledVector(dir, beard ? 0.22 : 0.16 + R() * 0.12).normalize();
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) p.setZ(k, p.getZ(k) * 0.55 + (p.getY(k) / len) ** 2 * len * 0.1);
    q.setFromUnitVectors(up, flow);
    m.compose(at.multiplyScalar(0.99), q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    parts.push(g);
  }
  const g = mergeGeometries(parts)!;
  g.computeVertexNormals();
  return g;
}

/** A closed fist around the weapon, or a relaxed hand. */
export function handShape(k = 1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const palm = new THREE.SphereGeometry(0.04, 14, 10);
  palm.scale(0.62, 1.05, 0.95);
  palm.translate(0, -0.01, 0);
  parts.push(palm);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.TorusGeometry(0.022, 0.0098, 7, 10, 4.1);
    f.rotateY(Math.PI / 2);
    f.rotateX(1.2);
    f.translate(0.004, -0.032 + Math.abs(i - 1.4) * 0.002, 0.027 - i * 0.0185);
    parts.push(f);
  }
  const t = new THREE.CapsuleGeometry(0.0105, 0.035, 4, 8);
  t.rotateX(1.1);
  t.translate(0.02, -0.018, 0.032);
  parts.push(t);
  const g = mergeGeometries(parts.map((x) => x.toNonIndexed()))!;
  g.scale(k, k, k);
  return g;
}

export function bootShape(k = 1): THREE.BufferGeometry {
  const foot = loft([[-0.09, 0.035, 0.025], [-0.07, 0.044, 0.05], [0.0, 0.043, 0.052], [0.07, 0.05, 0.036, -0.01], [0.14, 0.045, 0.026, -0.018], [0.175, 0.024, 0.016, -0.022]], 16, { power: 0.85 });
  foot.rotateX(Math.PI / 2);
  // toes point along +z, sole at the bottom
  const p = foot.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.max(-0.042, p.getY(i)));
  foot.computeVertexNormals();
  foot.scale(k, 1, 1.02);
  return foot;
}
