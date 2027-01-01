// The monsters, bosses and folk of Page's two stories: the Sugar Pages and the Paper Moon.
import * as THREE from 'three';
import { glow, mat, mesh, noOutline, paper, toon, type Monster } from './models';

const sph = (r: number, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const cyl = (a: number, b: number, h: number, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const cone = (r: number, h: number, n = 12) => new THREE.ConeGeometry(r, h, n);

function eyes(g: THREE.Object3D, y: number, z: number, gap: number, r: number, iris = '#14141e', white = '#ffffff') {
  for (const s of [-1, 1]) {
    g.add(mesh(sph(r), mat(white, 0.3), s * gap, y, z));
    g.add(mesh(sph(r * 0.55, 10, 8), mat(iris, 0.3), s * gap, y, z + r * 0.62));
  }
}

function gummy(color: string, size: number): Monster {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const j = toon({ color, transparent: true, opacity: 0.88, emissive: color, emissiveIntensity: 0.25 });
  const s = new THREE.Group();
  s.scale.setScalar(size);
  body.add(s);
  s.add(mesh(sph(0.55, 18, 14).scale(1, 1.1, 0.9), j, 0, 0.65, 0));
  s.add(mesh(sph(0.42, 16, 12), j, 0, 1.35, 0.05));
  s.add(mesh(sph(0.18), j, 0, 1.28, 0.42));
  for (const x of [-1, 1]) {
    s.add(mesh(sph(0.15), j, x * 0.32, 1.7, 0));
    s.add(mesh(sph(0.2).scale(1, 1.3, 1), j, x * 0.52, 0.85, 0.2));
    s.add(mesh(sph(0.22), j, x * 0.3, 0.16, 0.12));
  }
  eyes(s, 1.44, 0.34, 0.16, 0.08);
  return { g, parts: { body } };
}

const stripes = (() => {
  let t: THREE.Texture | null = null;
  return () => {
    if (t) return t;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 64, 64);
    c.strokeStyle = '#e0304a'; c.lineWidth = 14;
    for (let i = -1; i < 3; i++) { c.beginPath(); c.moveTo(i * 32 - 8, 72); c.lineTo(i * 32 + 56, -8); c.stroke(); }
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
})();
export const candyStripes = () => toon({ map: stripes() });

function caneGuard(): Monster {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const red = mat('#c8283a', 0.6), white = mat('#ffffff', 0.5);
  body.add(mesh(cyl(0.34, 0.42, 0.9), red, 0, 1.05, 0));
  body.add(mesh(cyl(0.43, 0.43, 0.1), white, 0, 0.66, 0));
  body.add(mesh(sph(0.32), mat('#ffe0c0', 0.7), 0, 1.75, 0));
  body.add(mesh(cyl(0.3, 0.3, 0.45), candyStripes(), 0, 2.12, 0));
  body.add(mesh(sph(0.12), white, 0, 2.4, 0));
  eyes(body, 1.78, 0.27, 0.11, 0.06);
  for (const s of [-1, 1]) body.add(mesh(cyl(0.12, 0.14, 0.6), mat('#3a2a3a'), s * 0.18, 0.3, 0));
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(s * 0.45, 1.4, 0);
    a.add(mesh(cyl(0.09, 0.09, 0.6), red, 0, -0.28, 0));
    if (s > 0) {
      a.add(mesh(cyl(0.08, 0.08, 1.6), candyStripes(), 0, 0.1, 0.25));
      a.add(mesh(new THREE.TorusGeometry(0.24, 0.08, 8, 16, Math.PI), candyStripes(), 0.24, 0.9, 0.25));
    }
    body.add(a);
    arms.push(a);
  }
  return { g, parts: { body, al: arms[0], ar: arms[1] } };
}

function jelly(): Monster {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const j = toon({ color: '#a88aff', transparent: true, opacity: 0.85, emissive: '#7a5aff', emissiveIntensity: 0.6 });
  body.add(mesh(new THREE.SphereGeometry(0.7, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), j, 0, 1.2, 0));
  body.add(mesh(cyl(0.7, 0.62, 0.14, 20), glow('#d8c8ff', 0.8), 0, 1.18, 0));
  for (let i = 0; i < 6; i++) body.add(mesh(cyl(0.05, 0.02, 0.9, 6), j, Math.sin(i * 1.05) * 0.42, 0.7, Math.cos(i * 1.05) * 0.42));
  eyes(body, 1.45, 0.5, 0.2, 0.1, '#2a1a5a');
  return { g, parts: { body } };
}

export function starShape(r: number, depth: number, color: string, i = 0.5) {
  const sh = new THREE.Shape();
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + Math.PI / 2, q = k % 2 ? r * 0.52 : r; if (k) sh.lineTo(Math.cos(a) * q, Math.sin(a) * q); else sh.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
  return mesh(new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }).translate(0, 0, -depth / 2), toon({ color, emissive: color, emissiveIntensity: i }));
}

function hopper(): Monster {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const st = starShape(0.75, 0.3, '#ff9a4a', 0.35);
  st.position.y = 0.95;
  body.add(st);
  eyes(body, 1.05, 0.24, 0.17, 0.1);
  const m = mesh(sph(0.1).scale(1.4, 0.6, 0.5), mat('#5a1a1a'), 0, 0.82, 0.22);
  body.add(m);
  for (const s of [-1, 1]) body.add(mesh(sph(0.16).scale(1, 0.6, 1.4), mat('#c85a2a'), s * 0.4, 0.12, 0.08));
  return { g, parts: { body } };
}

function meringue(): Monster {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const cream = mat('#fff8ec', 0.6), pink = mat('#ff9ac8', 0.6), gold = mat('#f2b544', 0.3, 0.8), sponge = mat('#e8b468', 0.8);
  // a dress of cake, one tier on top of the other
  for (const [r, y, c] of [[2.4, 0.6, sponge], [1.95, 1.65, pink], [1.45, 2.6, sponge]] as const) {
    body.add(mesh(cyl(r * 0.94, r, 1, 28), c, 0, y, 0));
    body.add(mesh(cyl(r, r, 0.22, 28), cream, 0, y + 0.55, 0));
    const n = Math.round(r * 6);
    for (let i = 0; i < n; i++) body.add(mesh(sph(0.2, 8, 6), cream, Math.sin((i / n) * 6.28) * r, y + 0.42, Math.cos((i / n) * 6.28) * r));
  }
  for (let i = 0; i < 7; i++) body.add(mesh(sph(0.24), mat('#d8283a', 0.3), Math.sin(i * 0.9) * 2.1, 1.32, Math.cos(i * 0.9) * 2.1));
  const head = new THREE.Group();
  head.position.set(0, 3.9, 0);
  body.add(head);
  head.add(mesh(sph(0.85, 20, 16), mat('#ffe0c8', 0.7)));
  eyes(head, 0.08, 0.7, 0.3, 0.17, '#8a2a5a');
  head.add(mesh(sph(0.12).scale(1.6, 0.5, 0.5), mat('#c8283a'), 0, -0.32, 0.76));
  for (const s of [-1, 1]) { const b = mesh(cyl(0.05, 0.05, 0.42), mat('#8a4a2a'), s * 0.3, 0.36, 0.72); b.rotation.z = Math.PI / 2 - s * 0.45; head.add(b); }
  for (let i = 0; i < 4; i++) head.add(mesh(sph(0.75 - i * 0.16).scale(1, 0.55, 1), cream, 0, 0.62 + i * 0.32, -0.1));
  head.add(mesh(cyl(0.5, 0.42, 0.3, 10, ), gold, 0, 1.9, -0.1));
  for (let i = 0; i < 5; i++) head.add(mesh(cone(0.1, 0.34, 6), gold, Math.sin(i * 1.257) * 0.44, 2.15, Math.cos(i * 1.257) * 0.44 - 0.1));
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(s * 1.4, 3.0, 0);
    a.add(mesh(cyl(0.2, 0.24, 1.7), pink, 0, -0.75, 0));
    a.add(mesh(sph(0.3), mat('#ffe0c8', 0.7), 0, -1.65, 0));
    if (s > 0) { a.add(mesh(cyl(0.09, 0.09, 2.6), candyStripes(), 0, -1.2, 0.6)); a.add(mesh(cyl(0.6, 0.6, 0.16, 24).rotateX(Math.PI / 2), candyStripes(), 0, 0.3, 0.6)); }
    a.rotation.z = s * 0.45;
    body.add(a);
    arms.push(a);
  }
  return { g, parts: { body, head, al: arms[0], ar: arms[1] } };
}

function moth(): Monster {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const fur = mat('#b8a8d8', 0.9), pale = mat('#f0e8ff', 0.9), dark = mat('#5a4a8a', 0.8);
  body.add(mesh(sph(1.0, 18, 14).scale(1, 1.6, 1), fur, 0, 2.6, 0));
  for (let i = 0; i < 4; i++) body.add(mesh(new THREE.TorusGeometry(0.98 - Math.abs(i - 1) * 0.1, 0.12, 8, 24).rotateX(Math.PI / 2), dark, 0, 1.7 + i * 0.5, 0));
  for (let i = 0; i < 10; i++) body.add(mesh(sph(0.42), pale, Math.sin(i * 0.63) * 0.8, 3.75, Math.cos(i * 0.63) * 0.8));
  const head = new THREE.Group();
  head.position.set(0, 4.5, 0.2);
  body.add(head);
  head.add(mesh(sph(0.85, 18, 14), fur));
  eyes(head, 0.08, 0.6, 0.38, 0.32, '#d8a01a', '#fff8d8');
  // tired bags under its eyes
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.TorusGeometry(0.3, 0.06, 6, 14, Math.PI).rotateZ(Math.PI), dark, s * 0.38, 0.0, 0.76));
    const an = mesh(cone(0.12, 1.3, 6), pale, s * 0.45, 1.1, 0);
    an.rotation.z = -s * 0.5;
    head.add(an);
  }
  const wings: THREE.Group[] = [];
  const wm = toon({ color: '#d8d0ff', map: paper(), side: THREE.DoubleSide }), wd = toon({ color: '#9a8ad8', map: paper(), side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(s * 0.7, 3.4, -0.3);
    const up = new THREE.Shape();
    up.moveTo(0, 0); up.quadraticCurveTo(s * 1.4, 2.8, s * 3.8, 2.3); up.quadraticCurveTo(s * 3.6, 0.4, s * 2.2, -0.2); up.lineTo(0, -0.4);
    const lo = new THREE.Shape();
    lo.moveTo(0, -0.2); lo.lineTo(s * 2.2, -0.2); lo.quadraticCurveTo(s * 2.9, -2.2, s * 1.2, -2.4); lo.quadraticCurveTo(s * 0.3, -1.6, 0, -0.8);
    w.add(mesh(new THREE.ShapeGeometry(up), wm), mesh(new THREE.ShapeGeometry(lo), wd));
    w.add(noOutline(mesh(new THREE.CircleGeometry(0.5, 20), new THREE.MeshBasicMaterial({ color: '#ffd23a', side: THREE.DoubleSide }), s * 2.4, 1.3, 0.03)));
    w.add(noOutline(mesh(new THREE.CircleGeometry(0.24, 16), new THREE.MeshBasicMaterial({ color: '#2a1a5a', side: THREE.DoubleSide }), s * 2.4, 1.3, 0.05)));
    body.add(w);
    wings.push(w);
  }
  return { g, parts: { body, head, wl: wings[0], wr: wings[1] } };
}

export function pageMonster(k: number): Monster | null {
  switch (k) {
    case 9: return gummy('#e8405a', 1);
    case 10: return caneGuard();
    case 11: return jelly();
    case 12: return gummy('#5ac84a', 0.55);
    case 13: return hopper();
    case 24: return meringue();
    case 25: return moth();
    default: return null;
  }
}

// ---------- folk ----------
export function pageFolk(who: string): THREE.Group | null {
  const g = new THREE.Group();
  if (who === 'crumbs') {
    const b = mat('#b8743a', 0.85), icing = mat('#fff8ec', 0.6);
    g.add(mesh(sph(0.36).scale(1, 1.15, 0.45), b, 0, 0.62, 0));
    g.add(mesh(sph(0.34).scale(1, 1, 0.5), b, 0, 1.22, 0));
    for (const s of [-1, 1]) {
      const a = mesh(sph(0.17).scale(1.7, 0.8, 0.7), b, s * 0.42, 0.75, 0); a.rotation.z = s * 0.4; g.add(a);
      g.add(mesh(sph(0.17).scale(0.9, 1.5, 0.8), b, s * 0.18, 0.2, 0));
      g.add(mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 14), icing, s * 0.55, 0.8, 0.12));
    }
    eyes(g, 1.3, 0.14, 0.12, 0.05);
    g.add(mesh(new THREE.TorusGeometry(0.12, 0.022, 6, 12, Math.PI).rotateZ(Math.PI), icing, 0, 1.16, 0.18));
    for (let i = 0; i < 2; i++) g.add(mesh(sph(0.05), mat(i ? '#5ac84a' : '#e0304a'), 0, 0.55 + i * 0.2, 0.17));
    return g;
  }
  if (who === 'queenie') {
    const y = mat('#ffd23a', 0.5), k = mat('#2a1a10');
    g.add(mesh(sph(0.42, 16, 12).scale(1, 0.95, 1.25), y, 0, 0.75, 0));
    for (const z of [-0.25, 0.05]) g.add(mesh(new THREE.TorusGeometry(0.4, 0.06, 8, 20), k, 0, 0.75, z));
    g.add(mesh(sph(0.3), y, 0, 1.1, 0.42));
    eyes(g, 1.15, 0.64, 0.12, 0.08);
    for (const s of [-1, 1]) { const w = mesh(sph(0.32).scale(1.2, 0.15, 0.7), toon({ color: '#eaf6ff', transparent: true, opacity: 0.8 }), s * 0.38, 1.25, -0.1); w.rotation.z = s * 0.4; g.add(w); g.add(mesh(cyl(0.015, 0.015, 0.3, 5), k, s * 0.1, 1.5, 0.45)); }
    g.add(mesh(cyl(0.16, 0.13, 0.12, 8), mat('#f2b544', 0.3, 0.8), 0, 1.42, 0.4));
    return g;
  }
  if (who === 'luma') {
    const f = mat('#f4f0ff', 0.8), p = mat('#c8b8ff', 0.7);
    g.add(mesh(sph(0.36).scale(1, 1.15, 0.95), f, 0, 0.55, 0));
    g.add(mesh(sph(0.3), f, 0, 1.15, 0));
    eyes(g, 1.2, 0.24, 0.11, 0.06, '#5a3aa0');
    for (const s of [-1, 1]) { const e = mesh(new THREE.CapsuleGeometry(0.07, 0.45, 4, 8), f, s * 0.13, 1.62, 0); e.rotation.z = -s * 0.2; g.add(e); g.add(mesh(new THREE.CapsuleGeometry(0.035, 0.34, 4, 8), p, s * 0.13, 1.62, 0.05)); }
    const st = starShape(0.14, 0.05, '#ffe66a', 1); st.position.set(0, 0.7, 0.36); g.add(st);
    g.add(mesh(cone(0.42, 0.6, 14), p, 0, 0.5, -0.12));
    return g;
  }
  if (who === 'comet') {
    const f = mat('#9a9aa8', 0.8), suit = mat('#ffffff', 0.5), blue = mat('#5a9ae0', 0.5);
    g.add(mesh(sph(0.32).scale(1, 1.15, 0.9), suit, 0, 0.5, 0));
    g.add(mesh(cyl(0.3, 0.3, 0.08), blue, 0, 0.5, 0));
    g.add(mesh(sph(0.26), f, 0, 1.05, 0));
    g.add(mesh(cone(0.12, 0.24, 10).rotateX(Math.PI / 2), f, 0, 1.0, 0.28));
    g.add(mesh(sph(0.04), mat('#ffb0c0'), 0, 1.0, 0.4));
    eyes(g, 1.12, 0.2, 0.1, 0.055);
    for (const s of [-1, 1]) g.add(mesh(cyl(0.17, 0.17, 0.05, 16).rotateX(Math.PI / 2), f, s * 0.24, 1.3, 0));
    g.add(noOutline(mesh(sph(0.46, 18, 14), new THREE.MeshBasicMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.22, depthWrite: false }), 0, 1.12, 0)));
    g.add(mesh(new THREE.BoxGeometry(0.4, 0.45, 0.2), blue, 0, 0.6, -0.34));
    return g;
  }
  if (who === 'nod') {
    const st = starShape(0.6, 0.25, '#ffe66a', 0.6); st.position.y = 0.85; g.add(st);
    for (const s of [-1, 1]) g.add(mesh(new THREE.TorusGeometry(0.09, 0.022, 6, 12, Math.PI).rotateZ(Math.PI), mat('#5a3a1a'), s * 0.17, 0.95, 0.2));
    const cap = mesh(cone(0.24, 0.6, 12), mat('#5a7ad8', 0.7), 0.14, 1.5, 0); cap.rotation.z = -0.5; g.add(cap);
    g.add(mesh(sph(0.09), mat('#ffffff'), 0.36, 1.72, 0));
    return g;
  }
  return null;
}
