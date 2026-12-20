// Stylized people built from primitives: adults (staff, parents, the rival's staff) and babies.
// Every baby is generated from its own seed, so each one has its own skin, hair, outfit and face.
import * as THREE from 'three';
import { onesie } from './textures';

const SKIN = ['#ffdbc1', '#f5c7a1', '#e0ac7e', '#c68a5c', '#9a6440', '#6e4428'];
const HAIR = ['#2b1b10', '#4a2c17', '#7a4a22', '#b07a3c', '#e3c27a', '#c2502b', '#1b1b1b', '#d9d2c5'];
const EYES = ['#3b2a1a', '#2e5c8a', '#3f7a4a', '#5a3d1e'];
const OUTFIT = ['#ff8fab', '#8ecae6', '#ffd166', '#95d5b2', '#cdb4db', '#f4a261', '#a2d2ff', '#ffafcc', '#e9edc9', '#bde0fe'];

export function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}
const pickOf = <T>(r: () => number, list: readonly T[]) => list[Math.floor(r() * list.length) % list.length];

const matCache = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: string, rough = 0.75, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  const key = `${color}-${rough}-${JSON.stringify(extra)}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
    matCache.set(key, m);
  }
  return m;
}

const geo = {
  sphere: new THREE.SphereGeometry(1, 24, 18),
  smallSphere: new THREE.SphereGeometry(1, 12, 10),
  capsule: new THREE.CapsuleGeometry(1, 1, 6, 14),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 18),
};

function mesh(g: THREE.BufferGeometry, m: THREE.Material, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m);
  o.scale.set(sx, sy, sz);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
}

const capsules = new Map<string, THREE.CapsuleGeometry>();
// A capsule whose straight part is len long, with rounded ends of radius r.
function capsule(m: THREE.Material, r: number, len: number) {
  const key = `${r}-${len}`;
  let g = capsules.get(key);
  if (!g) {
    g = new THREE.CapsuleGeometry(r, len, 6, 14);
    capsules.set(key, g);
  }
  const o = new THREE.Mesh(g, m);
  o.castShadow = true;
  return o;
}

export interface Face {
  eyes: THREE.Mesh[];
  mouth: THREE.Mesh;
  brows: THREE.Mesh[];
}

function face(head: THREE.Object3D, r: number, eyeColor: string, opts: { lashes?: boolean; baby?: boolean } = {}): Face {
  const white = mat('#ffffff', 0.3);
  const iris = mat(eyeColor, 0.2);
  const eyes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * r * 0.36, r * 0.12, r * 0.86);
    const ew = opts.baby ? 0.26 : 0.2;
    const e = mesh(geo.smallSphere, white, r * ew, r * ew * 1.1, r * 0.12);
    const pupil = mesh(geo.smallSphere, iris, r * ew * 0.62, r * ew * 0.7, r * 0.1, 0, -r * 0.01, r * 0.06);
    const shine = mesh(geo.smallSphere, white, r * 0.05, r * 0.05, r * 0.04, r * 0.05, r * 0.06, r * 0.14);
    eyeGroup.add(e, pupil, shine);
    head.add(eyeGroup);
    eyes.push(eyeGroup as unknown as THREE.Mesh);
  }
  const brows: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const b = mesh(geo.box, mat('#3b2a1a'), r * 0.24, r * 0.05, r * 0.05, side * r * 0.36, r * 0.42, r * 0.88);
    head.add(b);
    brows.push(b);
  }
  const mouth = mesh(geo.smallSphere, mat('#8a2b2b', 0.5), r * 0.22, r * 0.06, r * 0.06, 0, -r * 0.38, r * 0.9);
  head.add(mouth);
  const nose = mesh(
    geo.smallSphere,
    ((head.children[0] as THREE.Mesh)?.material as THREE.Material) ?? white,
    r * 0.1,
    r * 0.09,
    r * 0.1,
    0,
    -r * 0.08,
    r * 0.98,
  );
  head.add(nose);
  return { eyes, mouth, brows };
}

export type Expression = 'neutral' | 'happy' | 'stressed' | 'angry' | 'crying' | 'asleep' | 'smug';

export function setExpression(f: Face, e: Expression, t: number) {
  const open = e === 'asleep' ? 0.12 : e === 'crying' ? 0.25 : e === 'stressed' ? 1.2 : 1;
  for (const eye of f.eyes) eye.scale.y = open;
  const m = f.mouth;
  if (e === 'crying') m.scale.set(0.16, 0.13 + Math.abs(Math.sin(t * 9)) * 0.06, 0.06).multiplyScalar(1);
  else if (e === 'happy' || e === 'smug') m.scale.set(0.24, 0.07, 0.06);
  else if (e === 'stressed') m.scale.set(0.16, 0.1, 0.06);
  else if (e === 'asleep') m.scale.set(0.08, 0.05, 0.05);
  else m.scale.set(0.2, 0.05, 0.06);
  const angle = e === 'angry' ? 0.45 : e === 'stressed' || e === 'crying' ? -0.35 : e === 'smug' ? 0.15 : 0;
  f.brows.forEach((b, i) => (b.rotation.z = (i === 0 ? -1 : 1) * angle));
  // Mouth scale above was written in head-relative units; fix it up to the head size.
  m.scale.multiplyScalar((m.userData.r as number) ?? 1);
}

// ---------------------------------------------------------------- adults

export interface AdultLook {
  skin: string;
  hair: string;
  hairStyle: number;
  shirt: string;
  pants: string;
  eyes: string;
  height: number;
  apron?: string;
  glam?: boolean;
}

export function adultLook(seed: number, shirt?: string): AdultLook {
  const r = rng(seed + 11);
  return {
    skin: pickOf(r, SKIN),
    hair: pickOf(r, HAIR),
    hairStyle: Math.floor(r() * 6),
    shirt: shirt ?? pickOf(r, ['#5b7db1', '#8d5a97', '#c25b56', '#4f8a6b', '#d89c3d', '#3d4f6b', '#e07a5f', '#7a6f62']),
    pants: pickOf(r, ['#2f3a4d', '#4a3b2f', '#5b5b66', '#26303b', '#6b4e3a']),
    eyes: pickOf(r, EYES),
    height: 0.92 + r() * 0.16,
  };
}

export interface Adult {
  root: THREE.Group;
  body: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  head: THREE.Group;
  face: Face;
  hold: THREE.Object3D;
  carry: THREE.Object3D;
}

export function buildAdult(look: AdultLook): Adult {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(look.height * (look.glam ? 1.08 : 1));
  root.add(body);
  const skin = mat(look.skin, 0.6);
  const shirt = mat(look.shirt, 0.8);
  const pants = mat(look.pants, 0.85);
  const hairM = mat(look.hair, 0.55, look.glam ? { metalness: 0.15 } : {});

  const leg = (side: number) => {
    const g = new THREE.Group();
    g.position.set(side * 0.11, 0.86, 0);
    const l = capsule(pants, 0.085, 0.56);
    l.position.y = -0.38;
    const shoe = mesh(geo.box, mat('#2a2522', 0.5), 0.13, 0.08, 0.24, 0, -0.82, 0.04);
    g.add(l, shoe);
    body.add(g);
    return g;
  };
  const legL = leg(-1);
  const legR = leg(1);

  const torso = capsule(shirt, 0.2, 0.42);
  torso.scale.z = 0.72;
  torso.position.y = 1.18;
  body.add(torso);
  const hips = mesh(geo.sphere, pants, 0.2, 0.12, 0.15, 0, 0.9, 0);
  body.add(hips);
  if (look.apron) {
    const apron = mesh(geo.box, mat(look.apron, 0.8), 0.32, 0.5, 0.02, 0, 1.08, 0.155);
    const pocket = mesh(geo.box, mat('#ffffff', 0.8), 0.16, 0.08, 0.025, 0, 0.98, 0.165);
    body.add(apron, pocket);
  }
  if (look.glam) {
    const collar = mesh(geo.box, mat('#d4af37', 0.3, { metalness: 0.7 }), 0.2, 0.04, 0.02, 0, 1.42, 0.15);
    body.add(collar);
  }

  const arm = (side: number) => {
    const g = new THREE.Group();
    g.position.set(side * 0.27, 1.42, 0);
    const a = capsule(shirt, 0.065, 0.3);
    a.position.y = -0.2;
    const fore = capsule(skin, 0.055, 0.22);
    fore.position.y = -0.5;
    const hand = mesh(geo.smallSphere, skin, 0.07, 0.07, 0.07, 0, -0.68, 0);
    g.add(a, fore, hand);
    body.add(g);
    return g;
  };
  const armL = arm(-1);
  const armR = arm(1);

  const neck = capsule(skin, 0.06, 0.05);
  neck.position.y = 1.5;
  body.add(neck);
  const head = new THREE.Group();
  head.position.y = 1.68;
  body.add(head);
  const hr = 0.17;
  head.add(mesh(geo.sphere, skin, hr, hr * 1.08, hr * 0.98));
  for (const side of [-1, 1]) head.add(mesh(geo.smallSphere, skin, 0.035, 0.05, 0.03, side * hr * 0.98, 0, 0));
  const f = face(head, hr, look.eyes, { lashes: look.glam });
  f.mouth.userData.r = hr / 1;
  addAdultHair(head, hr, look.hairStyle, hairM, look.glam);

  // Where a held baby sits, and where a carried bottle or toy goes.
  const hold = new THREE.Object3D();
  hold.position.set(0, 1.12, 0.3);
  body.add(hold);
  const carry = new THREE.Object3D();
  carry.position.set(0.22, 1.02, 0.32);
  body.add(carry);
  root.traverse((o) => (o.castShadow = true));
  return { root, body, armL, armR, legL, legR, head, face: f, hold, carry };
}

function addAdultHair(head: THREE.Group, r: number, style: number, m: THREE.Material, glam?: boolean) {
  const cap = mesh(geo.sphere, m, r * 1.06, r * 0.75, r * 1.04, 0, r * 0.38, -r * 0.08);
  if (style !== 5) head.add(cap);
  if (style === 1) head.add(mesh(geo.sphere, m, r * 0.5, r * 0.5, r * 0.5, 0, r * 0.5, -r * 0.95)); // bun
  if (style === 2) {
    head.add(mesh(geo.sphere, m, r * 1.12, r * 1.05, r * 0.9, 0, -r * 0.1, -r * 0.2)); // long hair
  }
  if (style === 3) head.add(mesh(geo.capsule, m, r * 0.22, r * 0.4, r * 0.22, 0, -r * 0.4, -r * 1.05)); // ponytail
  if (style === 4)
    for (let i = 0; i < 5; i++) head.add(mesh(geo.sphere, m, r * 0.32, r * 0.32, r * 0.32, (i - 2) * r * 0.35, r * 0.78, 0)); // curls
  if (glam) head.add(mesh(geo.sphere, m, r * 0.7, r * 0.35, r * 0.6, r * 0.25, r * 0.85, r * 0.25)); // a perfect swoop
}

export function animateAdult(a: Adult, moving: number, t: number, holding: boolean, mood: Expression) {
  const swing = Math.sin(t * 9) * 0.6 * moving;
  a.legL.rotation.x = swing;
  a.legR.rotation.x = -swing;
  a.body.position.y = Math.abs(Math.sin(t * 9)) * 0.04 * moving;
  if (holding) {
    a.armL.rotation.set(-1.15, 0, 0.25);
    a.armR.rotation.set(-1.15, 0, -0.25);
  } else {
    a.armL.rotation.set(-swing * 0.8, 0, 0.06);
    a.armR.rotation.set(swing * 0.8, 0, -0.06);
  }
  if (mood === 'angry') a.body.rotation.z = Math.sin(t * 30) * 0.02;
  else a.body.rotation.z = 0;
  setExpression(a.face, mood, t);
}

// ---------------------------------------------------------------- babies

export interface Baby3D {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  face: Face;
  arms: THREE.Mesh[];
  legs: THREE.Mesh[];
  tears: THREE.Mesh[];
  flies: THREE.Mesh[];
  diaper: THREE.Mesh;
  paci: THREE.Mesh | null;
}

export function buildBaby(seed: number): Baby3D {
  const r = rng(seed * 7 + 3);
  const skinC = pickOf(r, SKIN);
  const hairC = pickOf(r, HAIR.slice(0, 6));
  const outfitC = pickOf(r, OUTFIT);
  const accent = pickOf(r, ['#ffffff', '#ff5d73', '#3fa7ff', '#ffc53d', '#53d769', '#6d4c41']);
  const pattern = Math.floor(r() * 5);
  const hairStyle = Math.floor(r() * 7);
  const size = (0.9 + r() * 0.22) * 1.35; // chunky so they read on a phone
  const chub = 0.95 + r() * 0.15;
  const skin = mat(skinC, 0.6);
  const cloth = new THREE.MeshStandardMaterial({ map: onesie(outfitC, accent, pattern), roughness: 0.85 });

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(size);
  root.add(body);

  const torso = mesh(geo.sphere, cloth, 0.13 * chub, 0.15, 0.12 * chub, 0, 0.16, 0);
  body.add(torso);
  const diaper = mesh(geo.sphere, mat('#f5f5f5', 0.9), 0.125 * chub, 0.08, 0.115 * chub, 0, 0.07, 0);
  body.add(diaper);
  const arms: THREE.Mesh[] = [];
  const legs: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const arm = mesh(geo.capsule, cloth, 0.04, 0.05, 0.04, side * 0.15, 0.2, 0.03);
    arm.rotation.z = side * 0.6;
    const hand = mesh(geo.smallSphere, skin, 0.035, 0.035, 0.035, 0, -0.09, 0);
    arm.add(hand);
    hand.scale.set(0.035 / 0.04, 0.035 / 0.05, 0.035 / 0.04);
    body.add(arm);
    arms.push(arm);
    const leg = mesh(geo.capsule, cloth, 0.05, 0.05, 0.05, side * 0.07, 0.04, 0.1);
    leg.rotation.x = Math.PI / 2;
    const foot = mesh(geo.smallSphere, skin, 0.045, 0.04, 0.035, 0, 0.1, 0);
    foot.scale.set(0.9, 0.8, 0.7);
    leg.add(foot);
    body.add(leg);
    legs.push(leg);
  }
  const head = new THREE.Group();
  head.position.y = 0.39;
  body.add(head);
  const hr = 0.13;
  head.add(mesh(geo.sphere, skin, hr, hr * 0.98, hr));
  for (const side of [-1, 1]) {
    head.add(
      mesh(
        geo.smallSphere,
        mat('#ff9e9e', 0.7, { transparent: true, opacity: 0.55 }),
        hr * 0.2,
        hr * 0.13,
        hr * 0.06,
        side * hr * 0.55,
        -hr * 0.22,
        hr * 0.84,
      ),
    );
    head.add(mesh(geo.smallSphere, skin, hr * 0.18, hr * 0.24, hr * 0.12, side * hr * 0.98, 0, 0));
  }
  const f = face(head, hr, pickOf(r, EYES), { baby: true });
  f.mouth.userData.r = hr;
  f.brows.forEach((b) => (b.visible = false));

  const hairM = mat(hairC, 0.6);
  if (hairStyle === 1) head.add(mesh(geo.sphere, hairM, hr * 0.25, hr * 0.35, hr * 0.25, 0, hr * 1.0, 0)); // single tuft
  if (hairStyle === 2) head.add(mesh(geo.sphere, hairM, hr * 1.04, hr * 0.6, hr * 1.02, 0, hr * 0.45, -hr * 0.1)); // short hair
  if (hairStyle === 3) {
    head.add(mesh(geo.sphere, hairM, hr * 1.03, hr * 0.55, hr * 1.0, 0, hr * 0.5, -hr * 0.1));
    for (const side of [-1, 1])
      head.add(mesh(geo.sphere, hairM, hr * 0.28, hr * 0.28, hr * 0.28, side * hr * 0.95, hr * 0.55, -hr * 0.1)); // pigtails
  }
  if (hairStyle === 4)
    for (let i = 0; i < 7; i++)
      head.add(
        mesh(
          geo.sphere,
          hairM,
          hr * 0.32,
          hr * 0.32,
          hr * 0.32,
          Math.cos(i) * hr * 0.6,
          hr * 0.75,
          Math.sin(i) * hr * 0.6 - hr * 0.1,
        ),
      ); // curls
  if (hairStyle === 5) {
    const bow = mat(pickOf(r, ['#ff5d73', '#ff99c8', '#ffd166', '#a2d2ff']), 0.5);
    for (const side of [-1, 1])
      head.add(mesh(geo.sphere, bow, hr * 0.28, hr * 0.18, hr * 0.12, side * hr * 0.26 + hr * 0.4, hr * 0.85, hr * 0.2));
  }
  if (hairStyle === 6) {
    const hat = mat(pickOf(r, OUTFIT), 0.9);
    head.add(mesh(geo.sphere, hat, hr * 1.06, hr * 0.7, hr * 1.05, 0, hr * 0.42, -hr * 0.05)); // beanie
    head.add(mesh(geo.sphere, mat('#ffffff', 0.9), hr * 0.25, hr * 0.25, hr * 0.25, 0, hr * 1.1, -hr * 0.05));
  }
  let paci: THREE.Mesh | null = null;
  if (r() < 0.3) {
    paci = mesh(
      geo.cyl,
      mat(pickOf(r, ['#7bdff2', '#f7aef8', '#b2f7ef']), 0.4),
      hr * 0.3,
      hr * 0.06,
      hr * 0.3,
      0,
      -hr * 0.4,
      hr * 1.0,
    );
    paci.rotation.x = Math.PI / 2;
    head.add(paci);
  }

  const tears: THREE.Mesh[] = [];
  const tearM = mat('#7fd3ff', 0.1, { transparent: true, opacity: 0.85 });
  for (let i = 0; i < 4; i++) {
    const t = mesh(geo.smallSphere, tearM, 0.018, 0.026, 0.018);
    t.visible = false;
    root.add(t);
    tears.push(t);
  }
  const flies: THREE.Mesh[] = [];
  const flyM = mat('#1a1a1a', 0.5);
  for (let i = 0; i < 3; i++) {
    const fly = mesh(geo.smallSphere, flyM, 0.014, 0.014, 0.02);
    fly.visible = false;
    root.add(fly);
    flies.push(fly);
  }
  root.traverse((o) => (o.castShadow = true));
  return { root, body, head, face: f, arms, legs, tears, flies, diaper, paci };
}

export type BabyPose = 'sit' | 'crawl' | 'lie' | 'held';

export function animateBaby(b: Baby3D, pose: BabyPose, t: number, crying: number, asleep: boolean, dirty: boolean, seed: number) {
  const ph = seed * 1.7;
  b.body.rotation.set(0, 0, 0);
  b.body.position.set(0, 0, 0);
  if (pose === 'lie') {
    b.body.rotation.x = -Math.PI / 2;
    b.body.position.y = 0.12;
    b.body.position.z = 0.15;
  } else if (pose === 'crawl') {
    b.body.rotation.x = 0.9;
    b.body.position.y = 0.06 + Math.abs(Math.sin(t * 5 + ph)) * 0.02;
  } else if (pose === 'held') {
    b.body.rotation.x = -0.25;
  } else {
    b.body.position.y = Math.sin(t * 2 + ph) * 0.005;
  }
  const kick = asleep ? 0 : crying > 0.3 ? 1.2 : 0.3;
  b.arms.forEach((a, i) => (a.rotation.z = (i ? 1 : -1) * (0.5 + Math.sin(t * (crying > 0.3 ? 14 : 3) + ph + i) * 0.4 * kick)));
  b.legs.forEach((l, i) => (l.rotation.x = Math.PI / 2 + Math.sin(t * (crying > 0.3 ? 12 : 2.5) + i * 2 + ph) * 0.25 * kick));
  b.head.rotation.z = crying > 0.3 ? Math.sin(t * 20 + ph) * 0.12 * crying : Math.sin(t * 1.3 + ph) * 0.06;
  b.head.rotation.x = asleep ? 0.2 : crying > 0.3 ? -0.25 : 0;
  setExpression(b.face, asleep ? 'asleep' : crying > 0.3 ? 'crying' : 'happy', t);
  if (b.paci) b.paci.visible = crying < 0.3;

  b.tears.forEach((tear, i) => {
    tear.visible = crying > 0.35 && pose !== 'lie';
    if (!tear.visible) return;
    const k = (t * 1.6 + i * 0.25) % 1;
    const side = i % 2 ? 1 : -1;
    tear.position.set(side * (0.06 + k * 0.08), 0.42 - k * 0.32, 0.12 + k * 0.05);
  });
  b.flies.forEach((fly, i) => {
    fly.visible = dirty;
    if (!dirty) return;
    const a = t * (3 + i) + i * 2;
    fly.position.set(Math.cos(a) * 0.22, 0.25 + Math.sin(a * 1.7) * 0.1, Math.sin(a) * 0.22);
  });
  b.diaper.material = dirty ? mat('#d9c98a', 0.9) : mat('#f5f5f5', 0.9);
}
