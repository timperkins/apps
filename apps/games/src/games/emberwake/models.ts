// Emberwake's 3D models, made from simple shapes with toon shading: the Umbral Legion, the Umbral King, the Lightbearers'
// weapons, gliders and lanterns, Emberhollow's houses, the Last Wall, shrines, Gloom Hearts and Solenne.
import * as THREE from 'three';
import { mat, toon } from '../zombie-invasion/models';

export { mat, toon };

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = shadow;
  o.receiveShadow = shadow;
  return o;
}
const glow = (color: string, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });

// ---------- the Umbral Legion ----------
export interface ERig { root: THREE.Group; body: THREE.Group; arms: THREE.Group[]; head: THREE.Group; wisps: THREE.Object3D[]; kind: number; phase: number }

const SHADOW = () => toon({ color: '#3a2a52', emissive: '#4a2a7a', emissiveIntensity: 0.55 });
const EYE = glow('#e8b8ff');

export function buildEnemy(kind: number): ERig {
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  root.add(body);
  const dark = SHADOW(), darker = toon({ color: '#1a1424' }), armor = toon({ color: '#3d3550' });
  const arms: THREE.Group[] = [];
  const wisps: THREE.Object3D[] = [];
  const smokeMat = glow('#3a2a55', 0.55);
  if (kind === 0) {
    // Shade: a hunched shadow with long arms and glowing eyes
    body.add(mesh(new THREE.CapsuleGeometry(0.34, 0.6, 6, 12), dark, 0, 0.95, 0));
    body.add(mesh(new THREE.ConeGeometry(0.42, 0.7, 10), dark, 0, 0.35, 0));
    head.position.set(0, 1.55, 0.08);
    head.add(mesh(new THREE.SphereGeometry(0.26, 14, 10), dark));
    head.add(mesh(new THREE.ConeGeometry(0.1, 0.3, 6).rotateZ(0.5), dark, -0.16, 0.22, 0));
    head.add(mesh(new THREE.ConeGeometry(0.1, 0.3, 6).rotateZ(-0.5), dark, 0.16, 0.22, 0));
    for (const s of [-1, 1]) {
      head.add(mesh(new THREE.SphereGeometry(0.055, 8, 6), EYE, s * 0.1, 0.03, 0.22, false));
      const arm = new THREE.Group();
      arm.position.set(s * 0.38, 1.25, 0);
      arm.add(mesh(new THREE.CapsuleGeometry(0.08, 0.7, 4, 8).translate(0, -0.42, 0), dark));
      arm.add(mesh(new THREE.ConeGeometry(0.1, 0.25, 5).rotateX(Math.PI).translate(0, -0.92, 0.04), darker));
      body.add(arm); arms.push(arm);
    }
    body.rotation.x = 0.25;
  } else if (kind === 1) {
    // Wisp Archer: a floating hooded shadow with a bow of dark light
    body.add(mesh(new THREE.ConeGeometry(0.4, 1.3, 12, 1, true), dark, 0, 0.9, 0));
    body.add(mesh(new THREE.SphereGeometry(0.12, 10, 8), glow('#d6a8ff'), 0, 1.1, 0.24, false));
    head.position.set(0, 1.7, 0);
    head.add(mesh(new THREE.ConeGeometry(0.3, 0.55, 12), darker, 0, 0.1, 0));
    for (const s of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), EYE, s * 0.08, -0.02, 0.2, false));
    const arm = new THREE.Group();
    arm.position.set(0.3, 1.3, 0.1);
    const bow = mesh(new THREE.TorusGeometry(0.45, 0.025, 6, 16, Math.PI), glow('#9a6aff'), 0, 0, 0.3, false);
    bow.rotation.set(0, Math.PI / 2, Math.PI / 2);
    arm.add(bow);
    body.add(arm); arms.push(arm);
  } else if (kind === 2) {
    // Gloom Brute: a huge armored shadow with horns and a club
    body.add(mesh(new THREE.CapsuleGeometry(0.55, 0.5, 8, 14).scale(1.2, 1, 0.9), dark, 0, 1.15, 0));
    body.add(mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.35, 12), armor, 0, 1.35, 0));
    body.add(mesh(new THREE.CapsuleGeometry(0.2, 0.5, 4, 8), dark, -0.3, 0.35, 0));
    body.add(mesh(new THREE.CapsuleGeometry(0.2, 0.5, 4, 8), dark, 0.3, 0.35, 0));
    head.position.set(0, 1.95, 0.15);
    head.add(mesh(new THREE.SphereGeometry(0.3, 14, 10), dark));
    for (const s of [-1, 1]) {
      head.add(mesh(new THREE.ConeGeometry(0.09, 0.55, 8).rotateZ(-s * 0.9).translate(s * 0.35, 0.22, 0), toon({ color: '#d8cfe8' })));
      head.add(mesh(new THREE.SphereGeometry(0.06, 8, 6), glow('#ff7ad8'), s * 0.12, 0.02, 0.26, false));
      const arm = new THREE.Group();
      arm.position.set(s * 0.75, 1.55, 0);
      arm.add(mesh(new THREE.CapsuleGeometry(0.18, 0.7, 4, 8).translate(0, -0.45, 0), dark));
      if (s > 0) {
        arm.add(mesh(new THREE.CylinderGeometry(0.08, 0.2, 1.2, 8).translate(0, -1.3, 0.2), armor));
      }
      body.add(arm); arms.push(arm);
    }
  }
  if (kind >= 6) buildMore(kind, body, head, arms, dark, darker);
  body.add(head);
  // smoke drifting off them
  for (let i = 0; i < (kind >= 9 ? 10 : kind === 2 ? 5 : 3); i++) {
    const w = mesh(new THREE.SphereGeometry(0.15 + Math.random() * 0.1, 6, 5), smokeMat, 0, 0, 0, false);
    root.add(w); wisps.push(w);
  }
  return { root, body, arms, head, wisps, kind, phase: Math.random() * 10 };
}

/** The later shadows (hound, moth, mender) and the three great beasts (stag, toad, owl). `arms` are what moves: legs or wings. */
function buildMore(kind: number, body: THREE.Group, head: THREE.Group, arms: THREE.Group[], dark: THREE.Material, darker: THREE.Material) {
  const limb = (x: number, y: number, z: number, ...parts: THREE.Mesh[]) => { const g = new THREE.Group(); g.position.set(x, y, z); g.add(...parts); body.add(g); arms.push(g); return g; };
  const eyes = (r: number, x: number, y: number, z: number, m: THREE.Material = EYE) => { for (const s of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(r, 10, 8), m, s * x, y, z, false)); };
  const wing = (s: number, w: number, h: number, m: THREE.Material) => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0); sh.quadraticCurveTo(s * w * 0.5, h * 0.9, s * w, h * 0.45); sh.lineTo(s * w * 0.8, -h * 0.1); sh.lineTo(s * w * 0.62, -h * 0.5); sh.lineTo(s * w * 0.42, -h * 0.3); sh.lineTo(s * w * 0.22, -h * 0.65); sh.lineTo(0, -h * 0.3);
    return mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), m);
  };
  if (kind === 6) {
    // Gloom Hound: low, long and fast
    body.add(mesh(new THREE.CapsuleGeometry(0.26, 0.7, 6, 12).rotateX(Math.PI / 2), dark, 0, 0.68, 0));
    body.add(mesh(new THREE.ConeGeometry(0.1, 0.7, 6).rotateX(-2), dark, 0, 0.85, -0.75));
    for (let i = 0; i < 4; i++) body.add(mesh(new THREE.ConeGeometry(0.07, 0.24, 5), darker, 0, 0.98, 0.3 - i * 0.2));
    head.position.set(0, 0.88, 0.62);
    head.add(mesh(new THREE.SphereGeometry(0.23, 12, 10), dark));
    head.add(mesh(new THREE.BoxGeometry(0.2, 0.16, 0.36), dark, 0, -0.06, 0.24));
    for (const s of [-1, 1]) head.add(mesh(new THREE.ConeGeometry(0.08, 0.28, 5), dark, s * 0.13, 0.24, -0.04));
    eyes(0.05, 0.1, 0.05, 0.19);
    for (const [x, z] of [[-0.18, 0.36], [0.18, 0.36], [-0.18, -0.36], [0.18, -0.36]]) limb(x, 0.55, z, mesh(new THREE.CapsuleGeometry(0.07, 0.4, 4, 8).translate(0, -0.26, 0), dark));
  } else if (kind === 7) {
    // Dusk Moth: soft wings with glowing eye spots
    const w = toon({ color: '#5a3a7a', emissive: '#6a3aa8', emissiveIntensity: 0.5, side: THREE.DoubleSide });
    body.add(mesh(new THREE.CapsuleGeometry(0.16, 0.5, 6, 10).rotateX(1.2), dark, 0, 0.7, 0));
    head.position.set(0, 0.86, 0.34);
    head.add(mesh(new THREE.SphereGeometry(0.17, 12, 10), dark));
    for (const s of [-1, 1]) head.add(mesh(new THREE.ConeGeometry(0.025, 0.45, 4).rotateZ(-s * 0.6).translate(s * 0.14, 0.26, 0.05), darker));
    eyes(0.07, 0.09, 0.02, 0.12, glow('#ffb0e8'));
    for (const s of [-1, 1]) limb(s * 0.1, 0.78, 0, wing(s, 1.15, 0.95, w), mesh(new THREE.CircleGeometry(0.17, 12).rotateX(-Math.PI / 2), glow('#ff9ae0'), s * 0.68, 0.03, -0.1, false));
  } else if (kind === 8) {
    // Mender: a hunched healer with a bell of green light
    body.add(mesh(new THREE.ConeGeometry(0.5, 1.5, 12), dark, 0, 0.75, 0));
    body.add(mesh(new THREE.TorusGeometry(0.36, 0.07, 6, 16).rotateX(Math.PI / 2), toon({ color: '#4a7a5a', emissive: '#3aa86a', emissiveIntensity: 0.6 }), 0, 1.12, 0));
    head.position.set(0, 1.55, 0.12);
    head.add(mesh(new THREE.SphereGeometry(0.27, 14, 10), dark));
    head.add(mesh(new THREE.ConeGeometry(0.36, 0.5, 12), darker, 0, 0.2, -0.04));
    eyes(0.05, 0.1, -0.02, 0.24, glow('#a8ffc0'));
    limb(0.42, 1.25, 0.1, mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.7, 6), darker, 0, -0.1, 0.35), mesh(new THREE.ConeGeometry(0.2, 0.3, 10), glow('#8affb0'), 0, 0.72, 0.35, false));
  } else if (kind === 9) {
    // the Umbral Stag
    const horn = toon({ color: '#d8cfe8', emissive: '#8a5ad8', emissiveIntensity: 0.5 });
    body.add(mesh(new THREE.CapsuleGeometry(0.95, 2.1, 8, 16).rotateX(Math.PI / 2), dark, 0, 2.7, -0.2));
    body.add(mesh(new THREE.SphereGeometry(1.1, 14, 12), dark, 0, 2.95, 0.95));
    body.add(mesh(new THREE.CapsuleGeometry(0.5, 1.3, 6, 12).rotateX(0.55), dark, 0, 3.8, 1.75));
    body.add(mesh(new THREE.ConeGeometry(0.28, 0.9, 6).rotateX(-2.2), darker, 0, 3.2, -1.9));
    for (let i = 0; i < 6; i++) body.add(mesh(new THREE.OctahedronGeometry(0.3, 0).scale(0.7, 1.5, 0.7), toon({ color: '#3a2058', emissive: '#9a4ae8', emissiveIntensity: 0.8 }), (i % 2 ? 0.45 : -0.45), 3.75 - i * 0.04, 0.9 - i * 0.45));
    head.position.set(0, 4.75, 2.25);
    head.add(mesh(new THREE.SphereGeometry(0.5, 14, 12).scale(0.85, 1, 1.05), dark));
    head.add(mesh(new THREE.CapsuleGeometry(0.27, 0.6, 6, 10).rotateX(1.35), dark, 0, -0.2, 0.6));
    eyes(0.11, 0.33, 0.1, 0.3, glow('#ffd0ff'));
    for (const s of [-1, 1]) {
      head.add(mesh(new THREE.ConeGeometry(0.15, 0.6, 6).rotateZ(-s * 1.2), dark, s * 0.62, 0.28, -0.1));
      const tine = (x: number, y: number, l: number, tilt: number, z = 0) => head.add(mesh(new THREE.ConeGeometry(0.1, l, 6).translate(0, l / 2, 0).rotateZ(-s * tilt).rotateX(z), horn, s * x, y, 0));
      tine(0.25, 0.4, 1.5, 0.75); tine(0.95, 1.1, 1.5, 0.15); tine(1.05, 1.15, 1.2, 1.1); tine(0.6, 0.8, 0.9, -0.2, 0.5); tine(1.1, 1.9, 0.8, 0.9);
      for (const z of [1.1, -1.3]) limb(s * 0.55, 2.3, z, mesh(new THREE.CapsuleGeometry(0.22, 1.7, 5, 8).translate(0, -1.05, 0), dark), mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.3, 8), darker, 0, -2.13, 0.03));
    }
  } else if (kind === 10) {
    // the Mire Toad
    const belly = toon({ color: '#5a6a4a', emissive: '#3a5a2a', emissiveIntensity: 0.4 });
    body.add(mesh(new THREE.SphereGeometry(2.1, 20, 16).scale(1.1, 0.85, 1.15), dark, 0, 1.75, -0.2));
    body.add(mesh(new THREE.SphereGeometry(1.75, 18, 14).scale(1.05, 0.75, 1), belly, 0, 1.35, 0.55));
    for (let i = 0; i < 11; i++) { const a = i * 2.4, q = 0.5 + (i % 4) * 0.33; body.add(mesh(new THREE.SphereGeometry(0.22 + (i % 3) * 0.08, 8, 6), i % 3 ? darker : glow('#a8ff7a'), Math.sin(a) * q * 1.3, 3.35 - q * q * 0.42, -0.4 + Math.cos(a) * q * 1.2, false)); }
    head.position.set(0, 2.7, 1.35);
    head.add(mesh(new THREE.SphereGeometry(1.15, 16, 12).scale(1.35, 0.7, 1), dark));
    head.add(mesh(new THREE.TorusGeometry(1.1, 0.08, 6, 20, Math.PI).rotateX(Math.PI / 2 + 0.1).scale(1.25, 1, 0.95), glow('#1a0a24'), 0, -0.15, 0.12, false));
    for (const s of [-1, 1]) {
      head.add(mesh(new THREE.SphereGeometry(0.45, 12, 10), dark, s * 0.85, 0.7, 0.15));
      head.add(mesh(new THREE.SphereGeometry(0.3, 12, 10), glow('#e8ff8a'), s * 0.9, 0.78, 0.38, false));
      head.add(mesh(new THREE.BoxGeometry(0.36, 0.1, 0.1), glow('#1a0a24'), s * 0.92, 0.78, 0.66, false));
      limb(s * 1.7, 1.5, 1, mesh(new THREE.CapsuleGeometry(0.35, 0.9, 6, 8).translate(0, -0.7, 0.2), dark), mesh(new THREE.SphereGeometry(0.5, 10, 8).scale(1.2, 0.4, 1.4), dark, 0, -1.3, 0.55));
      limb(s * 1.9, 1.5, -1.1, mesh(new THREE.SphereGeometry(0.9, 12, 10).scale(0.8, 1, 1.3), dark, 0, -0.2, 0), mesh(new THREE.SphereGeometry(0.6, 10, 8).scale(1.1, 0.35, 1.6), dark, 0.1 * s, -1.3, 0.5));
    }
  } else {
    // the Ash Owl
    const f1 = toon({ color: '#4a4458', emissive: '#5a4a8a', emissiveIntensity: 0.45, side: THREE.DoubleSide }), f2 = toon({ color: '#8a8498', emissive: '#4a3a6a', emissiveIntensity: 0.4 });
    body.add(mesh(new THREE.SphereGeometry(1.35, 18, 14).scale(0.95, 1.25, 0.9), dark, 0, 2, 0));
    for (let i = 0; i < 12; i++) body.add(mesh(new THREE.ConeGeometry(0.2, 0.45, 5).rotateX(Math.PI - 0.35), f2, -0.6 + (i % 4) * 0.4, 2.7 - Math.floor(i / 4) * 0.5, 1.12, false));
    body.add(mesh(new THREE.ConeGeometry(0.7, 1.4, 5).rotateX(-2.3).scale(1.3, 1, 1), f1, 0, 0.9, -1.1));
    head.position.set(0, 3.8, 0.2);
    head.add(mesh(new THREE.SphereGeometry(1.05, 18, 14).scale(1.1, 0.95, 0.95), dark));
    for (const s of [-1, 1]) {
      head.add(mesh(new THREE.CircleGeometry(0.52, 20), f2, s * 0.45, 0.05, 0.98, false));
      head.add(mesh(new THREE.SphereGeometry(0.33, 14, 10).scale(1, 1, 0.45), glow('#ffb84a'), s * 0.45, 0.05, 1.02, false));
      head.add(mesh(new THREE.SphereGeometry(0.14, 10, 8).scale(1, 1, 0.4), glow('#1a0a14'), s * 0.45, 0.05, 1.16, false));
      head.add(mesh(new THREE.ConeGeometry(0.22, 0.9, 5).rotateZ(-s * 0.5), dark, s * 0.75, 0.95, 0));
      limb(s * 1.1, 2.6, 0, wing(s, 4.4, 2.6, f1));
      body.add(mesh(new THREE.ConeGeometry(0.13, 0.5, 5).rotateX(2.6), glow('#ffb84a'), s * 0.45, 0.5, 0.35, false));
    }
    head.add(mesh(new THREE.ConeGeometry(0.16, 0.45, 6).rotateX(2.4), glow('#ffb84a'), 0, -0.25, 1.05, false));
  }
}

function animateMore(r: ERig, t: number, p: number, walk: number, atk: number, asleep: boolean, dizzy: boolean) {
  const k = r.kind, wings = k === 7 || k === 11;
  r.head.rotation.set(asleep ? 0.6 : 0, 0, dizzy ? Math.sin(t * 7) * 0.35 : 0);
  r.body.rotation.set(0, 0, 0);
  if (wings) {
    const flap = k === 7 ? Math.sin(t * 16 + r.phase) * 0.8 : asleep || dizzy ? -1 : Math.sin(t * 5) * 0.55;
    r.arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (flap + 0.1); });
    r.body.position.y = asleep || dizzy ? 0 : Math.sin(t * 5) * (k === 7 ? 0.08 : -0.25);
    r.body.rotation.x = atk * 0.7;
  } else if (k === 8) {
    r.body.position.y = 0.1 + Math.sin(t * 2 + r.phase) * 0.06;
    r.arms[0].rotation.x = -atk * 0.7;
  } else {
    const deep = k === 6 ? 0.9 : k === 9 ? 0.6 : 0.25;
    r.arms.forEach((a, i) => { a.rotation.x = Math.sin(p * (k === 6 ? 2.2 : 1.1) + (i === 1 || i === 2 ? Math.PI : 0)) * deep * walk; });
    r.body.position.y = asleep ? (k === 9 ? -1.2 : -0.3) : Math.abs(Math.sin(p * 1.1)) * (k === 6 ? 0.1 : 0.18) * walk;
    if (asleep && k === 9) r.arms.forEach((a) => { a.rotation.x = 1.25; });
    r.body.rotation.x = k === 9 ? walk * 0.12 + atk * 0.2 : k === 6 ? atk * 0.4 : 0;
    r.body.scale.y = k === 10 ? 1 + Math.sin(t * (asleep ? 1.2 : 3)) * 0.03 : 1;
  }
}

export function animateEnemy(r: ERig, t: number, speed: number, atk: number, asleep = false, dizzy = false) {
  const p = t * 6 + r.phase;
  const walk = Math.min(1, speed / 2);
  if (r.kind >= 6) animateMore(r, t, p, walk, atk, asleep, dizzy);
  else if (r.kind === 1) {
    r.body.position.y = 0.25 + Math.sin(t * 2 + r.phase) * 0.12;
    r.arms[0].rotation.x = -1.3 - atk * 0.3;
  } else {
    r.body.position.y = Math.abs(Math.sin(p)) * 0.06 * walk;
    r.body.rotation.z = Math.sin(p) * 0.08 * walk;
    r.arms.forEach((a, i) => { a.rotation.x = -0.5 + Math.sin(p + i * Math.PI) * 0.6 * walk - atk * 1.6; });
  }
  r.wisps.forEach((w, i) => {
    const k = (t * 0.6 + i / r.wisps.length + r.phase) % 1, big = r.kind >= 9 ? 4 : 1;
    w.position.set(Math.sin(i * 2.4 + r.phase) * 0.35 * big, 0.3 + k * (r.kind >= 9 ? 5 : r.kind >= 6 ? 1.3 : 2.2 * (r.kind === 2 ? 1.2 : 1)), Math.cos(i * 2.4 + r.phase) * 0.35 * big - 0.2);
    w.scale.setScalar((1 - k * 0.8) * (big > 1 ? 2.4 : 1));
  });
}

// ---------- the Umbral King and his chains ----------
export function buildKing(): { g: THREE.Group; crown: THREE.Group; hands: THREE.Group[] } {
  const g = new THREE.Group();
  const robe = toon({ color: '#1e1830', emissive: '#120a24', emissiveIntensity: 0.7 });
  const moon = toon({ color: '#e8eefc', emissive: '#9ab4ff', emissiveIntensity: 0.5 });
  g.add(mesh(new THREE.ConeGeometry(2.6, 7, 16, 1, true), robe, 0, 3.5, 0));
  g.add(mesh(new THREE.CapsuleGeometry(1.2, 2, 8, 14), robe, 0, 7, 0));
  const head = mesh(new THREE.SphereGeometry(1.1, 20, 14), moon, 0, 9.4, 0.2);
  g.add(head);
  // a sad face on the moon mask
  const ink = glow('#3a3f6a');
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.SphereGeometry(0.14, 10, 8), ink, s * 0.38, 9.55, 1.22, false));
    g.add(mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 10, Math.PI * 0.8).rotateZ(s > 0 ? 0.2 : 2.5), ink, s * 0.4, 9.85, 1.18, false));
  }
  g.add(mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 12, Math.PI).rotateZ(0), ink, 0, 8.95, 1.2, false)); // a frown
  // a tear
  g.add(mesh(new THREE.SphereGeometry(0.08, 8, 6).scale(1, 1.5, 1), glow('#9fd4ff'), 0.42, 9.2, 1.24, false));
  const crown = new THREE.Group();
  crown.position.set(0, 10.5, 0.2);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const s = mesh(new THREE.ConeGeometry(0.18, 1 + (i % 2) * 0.6, 5), glow('#d8e4ff'), Math.sin(a) * 0.85, 0.3, Math.cos(a) * 0.85, false);
    crown.add(s);
  }
  g.add(crown);
  const hands: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 1.4, 7.8, 0);
    arm.add(mesh(new THREE.CapsuleGeometry(0.4, 3, 6, 10).translate(0, -1.8, 0), robe));
    arm.add(mesh(new THREE.SphereGeometry(0.5, 10, 8), moon, 0, -3.6, 0));
    arm.rotation.z = s * 0.5;
    g.add(arm); hands.push(arm);
  }
  // the dark mist around him
  g.add(mesh(new THREE.SphereGeometry(4.5, 16, 12), glow('#2a1a4a', 0.22), 0, 4, 0, false));
  return { g, crown, hands };
}

export function buildChainStone(): { g: THREE.Group; rune: THREE.Mesh } {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(1.8, 2, 1.2, 10), toon({ color: '#5a5a6e' }), 0, 0.6, 0));
  const rune = mesh(new THREE.OctahedronGeometry(0.9, 0), toon({ color: '#cfe0ff', emissive: '#7aa8ff', emissiveIntensity: 1.4 }), 0, 2.4, 0);
  g.add(rune);
  return { g, rune };
}

/** A chain of links from a to b. */
export function buildChain(a: THREE.Vector3, b: THREE.Vector3): THREE.Group {
  const g = new THREE.Group();
  const m = toon({ color: '#b8c4e8', emissive: '#5a78c8', emissiveIntensity: 0.8 });
  const len = a.distanceTo(b), n = Math.floor(len / 0.7);
  const geo = new THREE.TorusGeometry(0.28, 0.08, 6, 10);
  const dir = b.clone().sub(a).normalize();
  for (let i = 0; i < n; i++) {
    const l = mesh(geo, m, 0, 0, 0, false);
    l.position.copy(a).addScaledVector(dir, (i + 0.5) * (len / n));
    l.position.y -= Math.sin((i / n) * Math.PI) * 1.2; // sag
    l.lookAt(l.position.clone().add(dir));
    l.rotateZ(i % 2 ? Math.PI / 2 : 0);
    g.add(l);
  }
  return g;
}

// ---------- Solenne, the sun-dragon ----------
export function buildDragon(bright: boolean, scale = 1): { g: THREE.Group; wings: THREE.Group[]; tail: THREE.Group } {
  const g = new THREE.Group();
  const body = bright
    ? new THREE.MeshBasicMaterial({ color: '#ffb347', fog: false })
    : toon({ color: '#6a3a24', emissive: '#c24a10', emissiveIntensity: 0.5 });
  const belly = bright ? new THREE.MeshBasicMaterial({ color: '#fff0a0', fog: false }) : toon({ color: '#a8603a', emissive: '#ff7a20', emissiveIntensity: 0.4 });
  const wingM = bright ? new THREE.MeshBasicMaterial({ color: '#ff8a2a', fog: false, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }) : toon({ color: '#8a4a2a', side: THREE.DoubleSide, emissive: '#7a2a10', emissiveIntensity: 0.4 });
  g.add(mesh(new THREE.CapsuleGeometry(1.4, 5, 8, 14).rotateX(Math.PI / 2), body, 0, 0, 0, !bright));
  g.add(mesh(new THREE.CapsuleGeometry(1.0, 3.6, 6, 12).rotateX(Math.PI / 2), belly, 0, -0.5, 0.2, !bright));
  // neck and head
  const neck = mesh(new THREE.CapsuleGeometry(0.7, 2.6, 6, 10), body, 0, 1.4, 3.6, !bright);
  neck.rotation.x = 0.9;
  g.add(neck);
  const head = new THREE.Group();
  head.position.set(0, 2.6, 5.4);
  head.add(mesh(new THREE.BoxGeometry(1.4, 1.1, 2.2), body, 0, 0, 0, !bright));
  head.add(mesh(new THREE.BoxGeometry(1.1, 0.5, 1.4), belly, 0, -0.4, 0.8, !bright));
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.ConeGeometry(0.18, 1.4, 6).rotateX(-1.1), belly, s * 0.45, 0.8, -0.7, !bright));
    head.add(mesh(new THREE.SphereGeometry(0.15, 8, 6), bright ? glow('#ffffff') : glow('#5a2a10'), s * 0.55, 0.2, 0.6, false));
  }
  g.add(head);
  // tail
  const tail = new THREE.Group();
  tail.position.set(0, 0, -3.4);
  tail.add(mesh(new THREE.ConeGeometry(1.1, 7, 10).rotateX(-Math.PI / 2).translate(0, 0, -3.5), body, 0, 0, 0, !bright));
  tail.add(mesh(new THREE.ConeGeometry(0.8, 1.6, 4).rotateX(-Math.PI / 2).translate(0, 0, -7.4), belly, 0, 0, 0, !bright));
  g.add(tail);
  const wings: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(s * 1.2, 0.8, 0.8);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(s * 9, 2.5); shape.lineTo(s * 8, -1); shape.lineTo(s * 6, -2.5); shape.lineTo(s * 3.5, -1.6); shape.lineTo(s * 1.5, -3); shape.lineTo(0, -2.2);
    const wm = mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), wingM, 0, 0, 0, !bright);
    w.add(wm);
    g.add(w); wings.push(w);
  }
  g.scale.setScalar(scale);
  return { g, wings, tail };
}

// ---------- the Lightbearers' things ----------
export function buildWeapon(kind: string): THREE.Group {
  const g = new THREE.Group();
  const steel = toon({ color: '#d8dde6' }), wood = toon({ color: '#7a5030' }), gold = toon({ color: '#e8b84a' }), light = glow('#fff2b0');
  switch (kind) {
    case 'sword': {
      g.add(mesh(new THREE.BoxGeometry(0.07, 0.95, 0.02), steel, 0, 0.6, 0));
      g.add(mesh(new THREE.BoxGeometry(0.3, 0.05, 0.06), gold, 0, 0.12, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 6), wood, 0, 0.02, 0));
      break;
    }
    case 'bow': {
      const b = mesh(new THREE.TorusGeometry(0.55, 0.025, 6, 18, Math.PI * 0.9), wood);
      b.rotation.set(0, Math.PI / 2, Math.PI / 2 + 0.15);
      g.add(b);
      g.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 1.06, 3), glow('#f4f0e0'), 0, 0, -0.05, false));
      break;
    }
    case 'staff': case 'thorn': {
      g.add(mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.6, 6), wood, 0, 0.45, 0));
      if (kind === 'staff') g.add(mesh(new THREE.SphereGeometry(0.12, 12, 10), light, 0, 1.3, 0, false));
      else for (let i = 0; i < 4; i++) g.add(mesh(new THREE.ConeGeometry(0.06, 0.22, 4).rotateZ((i - 1.5) * 0.6), toon({ color: '#5ab84a' }), (i - 1.5) * 0.07, 1.25, 0));
      break;
    }
    case 'lute': {
      g.add(mesh(new THREE.SphereGeometry(0.2, 12, 10).scale(1, 1.3, 0.45), toon({ color: '#b8743a' }), 0, 0.1, 0));
      g.add(mesh(new THREE.BoxGeometry(0.06, 0.55, 0.04), wood, 0, 0.5, 0));
      g.add(mesh(new THREE.CircleGeometry(0.06, 10), toon({ color: '#3a2412' }), 0, 0.12, 0.095, false));
      break;
    }
    case 'crossbow': {
      g.add(mesh(new THREE.BoxGeometry(0.06, 0.06, 0.6), wood, 0, 0, 0.15));
      const arc = mesh(new THREE.TorusGeometry(0.3, 0.02, 5, 12, Math.PI), steel);
      arc.position.set(0, 0, 0.4);
      arc.rotation.x = Math.PI / 2;
      g.add(arc);
      g.add(mesh(new THREE.BoxGeometry(0.1, 0.1, 0.12), gold, 0, 0.05, 0.05));
      break;
    }
    case 'claws': {
      for (let i = 0; i < 3; i++) g.add(mesh(new THREE.ConeGeometry(0.025, 0.25, 4).rotateX(Math.PI / 2), steel, (i - 1) * 0.05, 0, 0.15));
      break;
    }
    case 'fists': {
      g.add(mesh(new THREE.SphereGeometry(0.075, 8, 6), toon({ color: '#e8d0a0' })));
      break;
    }
  }
  return g;
}

export function buildShield(color: string): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 16).rotateX(Math.PI / 2), toon({ color })));
  g.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 10).rotateX(Math.PI / 2), toon({ color: '#e8b84a' }), 0, 0, 0.02));
  return g;
}

/** The paraglider wing over a gliding Lightbearer. */
export function buildGlider(color: string): THREE.Group {
  const g = new THREE.Group();
  const cloth = toon({ color, side: THREE.DoubleSide });
  const shape = new THREE.Shape();
  shape.moveTo(-1.2, 0); shape.quadraticCurveTo(0, 0.5, 1.2, 0); shape.lineTo(1.0, -0.55); shape.quadraticCurveTo(0, -0.2, -1.0, -0.55); shape.closePath();
  const w = mesh(new THREE.ShapeGeometry(shape, 10).rotateX(-Math.PI / 2 + 0.25), cloth, 0, 2.35, 0.1);
  g.add(w);
  const rod = toon({ color: '#6a4a2a' });
  for (const s of [-1, 1]) {
    const r = mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.1, 4), rod, s * 0.55, 1.85, 0.05);
    r.rotation.z = s * -0.5;
    g.add(r);
  }
  return g;
}

export function buildLantern(): { g: THREE.Group; flame: THREE.Mesh } {
  const g = new THREE.Group();
  const brass = toon({ color: '#c8963a' });
  g.add(mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.04, 8), brass, 0, 0, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.13, 0.08, 8), brass, 0, 0.32, 0));
  g.add(mesh(new THREE.TorusGeometry(0.06, 0.012, 4, 10), brass, 0, 0.4, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.28, 8, 1, true), glow('#fff3c0', 0.5), 0, 0.16, 0, false));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; g.add(mesh(new THREE.BoxGeometry(0.015, 0.3, 0.015), brass, Math.sin(a) * 0.125, 0.16, Math.cos(a) * 0.125)); }
  const flame = mesh(new THREE.SphereGeometry(0.07, 10, 8).scale(1, 1.6, 1), glow('#ffb030'), 0, 0.15, 0, false);
  g.add(flame);
  return { g, flame };
}

// ---------- the village and the world ----------
export function buildHouse(w: number, d: number, h: number, seed: number): { g: THREE.Group; windows: THREE.Mesh[] } {
  const g = new THREE.Group();
  const walls = ['#e8d8b8', '#d8c8a8', '#f0e0c0', '#c8b898'][seed % 4];
  const roof = ['#a8402a', '#6a4a8a', '#3a6a4a', '#b8602a'][(seed >> 1) % 4];
  const beam = toon({ color: '#5a3a20' });
  g.add(mesh(new THREE.BoxGeometry(w, h * 0.62, d), toon({ color: walls }), 0, h * 0.31, 0));
  // timber frame
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.25, h * 0.62, 0.25), beam, sx * (w / 2 - 0.1), h * 0.31, sz * (d / 2 - 0.1)));
  g.add(mesh(new THREE.BoxGeometry(w + 0.1, 0.22, d + 0.1), beam, 0, h * 0.62, 0));
  // the roof
  const roofGeo = new THREE.CylinderGeometry(0.01, (Math.max(w, d) / 2) * 1.2, h * 0.42, 4, 1);
  roofGeo.rotateY(Math.PI / 4);
  roofGeo.scale(w / Math.max(w, d), 1, d / Math.max(w, d));
  g.add(mesh(roofGeo, toon({ color: roof }), 0, h * 0.62 + h * 0.21, 0));
  // chimney
  g.add(mesh(new THREE.BoxGeometry(0.6, 1.4, 0.6), toon({ color: '#8a8a8a' }), w * 0.25, h * 0.82, d * 0.15));
  // door and windows (they glow at night)
  g.add(mesh(new THREE.BoxGeometry(1.1, 1.9, 0.08), beam, 0, 0.95, d / 2 + 0.02));
  const windows: THREE.Mesh[] = [];
  const winMat = toon({ color: '#ffd890', emissive: '#ffb040', emissiveIntensity: 0 });
  for (const s of [-1, 1]) {
    const win = mesh(new THREE.BoxGeometry(0.8, 0.8, 0.08), winMat, s * w * 0.3, h * 0.38, d / 2 + 0.02, false);
    g.add(win); windows.push(win);
  }
  return { g, windows };
}

export function buildShrine(): { g: THREE.Group; fire: THREE.Group; beam: THREE.Mesh } {
  const g = new THREE.Group();
  const stone = toon({ color: '#b8ae98' }), dark = toon({ color: '#7a7262' });
  g.add(mesh(new THREE.CylinderGeometry(2.6, 3, 0.5, 8), dark, 0, 0.25, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.7, 1, 1.6, 8), stone, 0, 1.3, 0));
  g.add(mesh(new THREE.CylinderGeometry(1.2, 0.7, 0.5, 8), stone, 0, 2.3, 0));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    g.add(mesh(new THREE.BoxGeometry(0.5, 3.2, 0.5), stone, Math.sin(a) * 2.2, 1.6, Math.cos(a) * 2.2));
    g.add(mesh(new THREE.SphereGeometry(0.28, 8, 6), toon({ color: '#ffb347', emissive: '#ff7a1a', emissiveIntensity: 0 }), Math.sin(a) * 2.2, 3.4, Math.cos(a) * 2.2));
  }
  const fire = new THREE.Group();
  fire.position.y = 2.7;
  fire.add(mesh(new THREE.ConeGeometry(0.6, 1.6, 10), glow('#ff8a20'), 0, 0.6, 0, false));
  fire.add(mesh(new THREE.ConeGeometry(0.35, 1.1, 8), glow('#ffe27a'), 0, 0.45, 0, false));
  fire.visible = false;
  g.add(fire);
  const beam = mesh(new THREE.CylinderGeometry(0.8, 1.6, 140, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }), 0, 72, 0, false);
  beam.visible = false;
  g.add(beam);
  return { g, fire, beam };
}

/** A stone tower or chunk of ruined wall. */
export function buildRuinTower(r: number, h: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const stone = toon({ color: seed % 2 ? '#9a9482' : '#a8a290' });
  g.add(mesh(new THREE.CylinderGeometry(r * 0.95, r, h, 12), stone, 0, h / 2, 0));
  // broken battlements on top
  for (let i = 0; i < 8; i++) {
    if ((seed + i) % 3 === 0) continue;
    const a = (i / 8) * Math.PI * 2;
    g.add(mesh(new THREE.BoxGeometry(r * 0.5, 0.9 + ((seed * i) % 3) * 0.3, 0.6), stone, Math.sin(a) * r * 0.85, h + 0.4, Math.cos(a) * r * 0.85).rotateY(a));
  }
  // windows
  for (let k = 1; k < h / 5; k++) {
    const a = k * 1.7 + seed;
    const win = mesh(new THREE.BoxGeometry(0.7, 1.3, 0.3), toon({ color: '#2a2620' }), Math.sin(a) * r * 0.97, k * 5, Math.cos(a) * r * 0.97, false);
    win.rotation.y = a;
    g.add(win);
  }
  // ivy
  const ivy = toon({ color: '#4a7a3a' });
  for (let i = 0; i < 5; i++) {
    const a = seed * 1.3 + i * 1.1;
    g.add(mesh(new THREE.SphereGeometry(0.7 + (i % 2) * 0.4, 6, 5).scale(1, 1.6, 0.5), ivy, Math.sin(a) * r, 0.8 + ((seed + i * 7) % Math.max(1, Math.floor(h - 2))), Math.cos(a) * r, false).rotateY(a));
  }
  return g;
}

export function buildStoneBox(w: number, h: number, d: number, color = '#a8a290'): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  return mesh(geo, toon({ color }), 0, h / 2, 0);
}

export function buildNpc(kind: number): THREE.Group {
  // simple robed villagers so they look different from the players
  const g = new THREE.Group();
  const robes = ['#6a4a8a', '#e8e0d0', '#e0443c', '#5a6a7a'][kind];
  const skin = toon({ color: ['#f2c9a0', '#e0a878', '#c68a5a', '#f6d7b8'][kind] });
  g.add(mesh(new THREE.ConeGeometry(0.45, 1.3, 12), toon({ color: robes }), 0, 0.65, 0));
  g.add(mesh(new THREE.CapsuleGeometry(0.2, 0.3, 4, 10), toon({ color: robes }), 0, 1.35, 0));
  g.add(mesh(new THREE.SphereGeometry(0.21, 14, 10), skin, 0, 1.78, 0));
  const hair = toon({ color: ['#e8e8e8', '#5a3618', '#2a1a10', '#b8b8b8'][kind] });
  if (kind === 0) {
    g.add(mesh(new THREE.SphereGeometry(0.23, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hair, 0, 1.82, -0.02));
    g.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.8, 5), toon({ color: '#6a4a2a' }), 0.4, 0.9, 0.1)); // walking stick
    g.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), glow('#ffd27a'), 0.4, 1.85, 0.1, false));
  } else if (kind === 1) {
    g.add(mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.32, 12), toon({ color: '#ffffff' }), 0, 2.05, 0)); // a chef's hat
    g.add(mesh(new THREE.SphereGeometry(0.24, 12, 8), toon({ color: '#ffffff' }), 0, 2.26, 0));
  } else if (kind === 2) {
    g.add(mesh(new THREE.SphereGeometry(0.23, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hair, 0, 1.82, -0.02));
    g.add(mesh(new THREE.TorusGeometry(0.2, 0.04, 6, 14).rotateX(Math.PI / 2), toon({ color: '#ffd23f' }), 0, 1.95, 0)); // flower crown
  } else {
    g.add(mesh(new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon({ color: '#7a7a86' }), 0, 1.83, 0)); // helmet
    g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.4, 5), toon({ color: '#6a4a2a' }), 0.38, 1.2, 0));
    g.add(mesh(new THREE.ConeGeometry(0.06, 0.3, 4), toon({ color: '#c8c8d0' }), 0.38, 2.5, 0)); // spear
  }
  for (const s of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(0.03, 6, 5), glow('#2a1a10'), s * 0.08, 1.8, 0.19, false));
  return g;
}

/** A Gloom Heart: a big floating dark crystal on a nest of black thorns, inside a faint purple dome (where nothing
 *  can be lit). */
export function buildHeart(domeR: number): { g: THREE.Group; crystal: THREE.Group } {
  const g = new THREE.Group();
  const crystal = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0).scale(1, 1.6, 1), toon({ color: '#2a1840', emissive: '#6a2aa8', emissiveIntensity: 0.7 }));
  crystal.add(outer);
  const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0).scale(1, 1.6, 1), new THREE.MeshBasicMaterial({ color: '#d08aff' }));
  crystal.add(inner);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0).scale(1, 2, 1), toon({ color: '#3a2058', emissive: '#7a3ac8', emissiveIntensity: 0.6 }));
    shard.position.set(Math.sin(a) * 2.1, Math.sin(i * 2) * 0.6, Math.cos(a) * 2.1);
    shard.rotation.z = Math.sin(a) * 0.4;
    crystal.add(shard);
  }
  crystal.position.y = 2.2;
  g.add(crystal);
  const thorn = toon({ color: '#1a1424' });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.22, 2.2, 5), thorn);
    t.position.set(Math.sin(a) * 1.4, 0.7, Math.cos(a) * 1.4);
    t.rotation.set(Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6);
    g.add(t);
  }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(domeR, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#5a2a8a', transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
  dome.scale.y = 0.45;
  g.add(dome);
  return { g, crystal };
}

/** A fallen star, a lost little light, and one wind ring. */
export function buildStar(): THREE.Group {
  const g = new THREE.Group(), gold = glow('#fff0a0');
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, q = i % 2 ? 0.55 : 1.25; if (i) shape.lineTo(Math.sin(a) * q, Math.cos(a) * q); else shape.moveTo(0, q); }
  g.add(mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 }).translate(0, 0, -0.18), gold, 0, 0, 0, false));
  g.add(mesh(new THREE.SphereGeometry(1.9, 14, 10), glow('#ffd060', 0.22), 0, 0, 0, false));
  return g;
}
export function buildLostLight(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(0.22, 14, 10), glow('#fff8d0'), 0, 0, 0, false));
  g.add(mesh(new THREE.SphereGeometry(0.55, 14, 10), glow('#ffd77a', 0.3), 0, 0, 0, false));
  for (const s of [-1, 1]) { g.add(mesh(new THREE.SphereGeometry(0.035, 6, 6), glow('#3a2010'), s * 0.08, 0.03, 0.2, false)); g.add(mesh(new THREE.CircleGeometry(0.2, 10).scale(0.6, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }), s * 0.28, 0.12, -0.05, false)); }
  return g;
}
export function buildRing(r: number): THREE.Mesh {
  return mesh(new THREE.TorusGeometry(r, 0.16, 8, 36), new THREE.MeshBasicMaterial({ color: '#8ae8ff', transparent: true, opacity: 0.85 }), 0, 0, 0, false);
}
