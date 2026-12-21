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
  eyes: THREE.Object3D[];
  brows: THREE.Mesh[];
  smile: THREE.Mesh;
  open: THREE.Mesh;
  r: number;
}

const smileGeo = new THREE.TorusGeometry(1, 0.22, 8, 16, Math.PI);

function face(
  head: THREE.Object3D,
  r: number,
  eyeColor: string,
  skin: THREE.Material,
  browColor: string,
  opts: { lashes?: boolean; baby?: boolean } = {},
): Face {
  const white = mat('#ffffff', 0.25);
  const iris = mat(eyeColor, 0.2);
  const pupilM = mat('#111111', 0.2);
  const eyes: THREE.Object3D[] = [];
  const ew = opts.baby ? 0.24 : 0.17;
  for (const side of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(side * r * 0.36, r * 0.1, r * 0.84);
    g.add(mesh(geo.smallSphere, white, r * ew, r * ew * 1.08, r * 0.12));
    g.add(mesh(geo.smallSphere, iris, r * ew * 0.66, r * ew * 0.72, r * 0.1, 0, -r * 0.01, r * 0.05));
    g.add(mesh(geo.smallSphere, pupilM, r * ew * 0.34, r * ew * 0.38, r * 0.08, 0, -r * 0.01, r * 0.09));
    g.add(mesh(geo.smallSphere, white, r * 0.045, r * 0.045, r * 0.03, r * 0.05, r * 0.06, r * 0.15));
    // Upper eyelid in skin, so eyes read as almond shapes instead of balls.
    const lid = mesh(geo.smallSphere, skin, r * ew * 1.12, r * ew * 0.55, r * 0.14, 0, r * ew * 0.82, r * 0.01);
    g.add(lid);
    if (opts.lashes) {
      const lash = mesh(geo.box, mat('#1a1a1a', 0.5), r * ew * 2.1, r * 0.03, r * 0.03, side * r * 0.02, r * ew * 0.62, r * 0.12);
      lash.rotation.z = side * 0.15;
      g.add(lash);
    }
    head.add(g);
    eyes.push(g);
  }
  const brows: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const b = mesh(geo.capsule, mat(browColor, 0.7), r * 0.045, r * 0.1, r * 0.04, side * r * 0.36, r * 0.4, r * 0.88);
    b.rotation.z = Math.PI / 2;
    head.add(b);
    brows.push(b);
  }
  // Nose: a soft wedge.
  const nose = mesh(geo.smallSphere, skin, r * 0.1, r * (opts.baby ? 0.08 : 0.16), r * 0.12, 0, -r * 0.08, r * 0.96);
  head.add(nose);
  const lip = mat(opts.baby ? '#d9706d' : '#b5524f', 0.45);
  const smile = new THREE.Mesh(smileGeo, lip);
  smile.position.set(0, -r * 0.4, r * 0.9);
  smile.rotation.z = Math.PI; // the arc's open side faces up: a smile
  smile.scale.setScalar(r * 0.22);
  head.add(smile);
  const open = mesh(geo.smallSphere, mat('#5a1f22', 0.5), r * 0.16, r * 0.12, r * 0.06, 0, -r * 0.42, r * 0.9);
  head.add(open);
  return { eyes, brows, smile, open, r };
}

export type Expression = 'neutral' | 'happy' | 'stressed' | 'angry' | 'crying' | 'asleep' | 'smug' | 'talking';

export function setExpression(f: Face, e: Expression, t: number) {
  // Blink every few seconds.
  const blink = (t * 0.37 + f.r * 13) % 4 < 0.12;
  const open = e === 'asleep' || blink ? 0.12 : e === 'crying' ? 0.3 : e === 'stressed' ? 1.15 : e === 'smug' ? 0.7 : 1;
  for (const eye of f.eyes) eye.scale.y = open;
  const r = f.r;
  const mouthOpen = e === 'crying' || e === 'stressed' || e === 'angry' || e === 'talking';
  f.open.visible = mouthOpen;
  f.smile.visible = !mouthOpen;
  if (mouthOpen) {
    const k =
      e === 'crying' ? 1 + Math.abs(Math.sin(t * 9)) * 0.5 : e === 'talking' ? 0.4 + Math.abs(Math.sin(t * 11)) * 0.6 : 0.7;
    f.open.scale.set(r * (e === 'crying' ? 0.17 : 0.13), r * 0.1 * k, r * 0.06);
  } else {
    const curve = e === 'happy' ? 1 : e === 'smug' ? 0.8 : e === 'asleep' ? 0.4 : 0.55;
    f.smile.scale.set(r * 0.2, r * 0.2 * curve, r * 0.2);
    f.smile.rotation.z = e === 'smug' ? Math.PI + 0.25 : Math.PI;
  }
  const angle = e === 'angry' ? 0.4 : e === 'stressed' || e === 'crying' ? -0.35 : e === 'smug' ? 0.2 : 0;
  f.brows.forEach((b, i) => {
    b.rotation.z = Math.PI / 2 + (i === 0 ? -1 : 1) * angle;
    b.position.y = r * (e === 'stressed' ? 0.46 : 0.4);
  });
}

// ---------------------------------------------------------------- adults

export interface AdultLook {
  skin: string;
  hair: string;
  hairStyle: number;
  shirt: string;
  pants: string;
  shoes: string;
  eyes: string;
  height: number;
  build: number; // 0.9 slim .. 1.15 broad
  beard: number; // 0 none, 1 stubble beard, 2 mustache
  apron?: string;
  glam?: boolean;
  uniform?: boolean;
}

export function adultLook(seed: number, shirt?: string): AdultLook {
  const r = rng(seed + 11);
  const hairStyle = Math.floor(r() * 8);
  return {
    skin: pickOf(r, SKIN),
    hair: pickOf(r, HAIR),
    hairStyle,
    shirt: shirt ?? pickOf(r, ['#5b7db1', '#8d5a97', '#c25b56', '#4f8a6b', '#d89c3d', '#3d4f6b', '#e07a5f', '#7a6f62']),
    pants: pickOf(r, ['#2f3a4d', '#4a3b2f', '#5b5b66', '#26303b', '#6b4e3a', '#7d8fa6']),
    shoes: pickOf(r, ['#2a2522', '#6b4226', '#e8e4dc', '#3a3f4a', '#8b2f2f']),
    eyes: pickOf(r, EYES),
    height: 0.94 + r() * 0.14,
    build: 0.92 + r() * 0.2,
    beard: [0, 6, 7].includes(hairStyle) && r() < 0.5 ? 1 + Math.floor(r() * 2) : 0,
  };
}

export interface Adult {
  root: THREE.Group;
  body: THREE.Group;
  spine: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  elbowL: THREE.Group;
  elbowR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  head: THREE.Group;
  face: Face;
  hold: THREE.Object3D;
  carry: THREE.Object3D;
  props: Record<'mop' | 'wipe' | 'handset', THREE.Object3D>;
}

// A limb segment hanging down from its pivot: total length len, radius r.
function limb(m: THREE.Material, r: number, len: number) {
  const o = capsule(m, r, Math.max(0.01, len - 2 * r));
  o.position.y = -len / 2;
  return o;
}

export function buildAdult(look: AdultLook): Adult {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(look.height * (look.glam ? 1.06 : 1));
  root.add(body);
  const skin = mat(look.skin, 0.55);
  const shirt = mat(look.shirt, 0.8);
  const pants = mat(look.pants, 0.85);
  const shoeM = mat(look.shoes, 0.45);
  const hairM = mat(look.hair, 0.5, look.glam ? { metalness: 0.15 } : {});
  const w = look.build;

  // Legs with knees.
  const leg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.1 * w, 0.9, 0);
    hip.add(limb(pants, 0.085 * w, 0.46));
    const knee = new THREE.Group();
    knee.position.y = -0.44;
    knee.add(limb(pants, 0.07 * w, 0.42));
    const shoe = new THREE.Group();
    shoe.position.set(0, -0.42, 0.04);
    shoe.add(mesh(geo.sphere, shoeM, 0.075, 0.05, 0.15, 0, 0, 0.03));
    shoe.add(mesh(geo.box, mat('#f2efe8', 0.6), 0.13, 0.02, 0.27, 0, -0.035, 0.03)); // sole
    knee.add(shoe);
    hip.add(knee);
    body.add(hip);
    return { hip, knee };
  };
  const L = leg(-1);
  const R = leg(1);

  // The upper body pivots at the hips so people can bend, lean and crouch.
  const spine = new THREE.Group();
  spine.position.y = 0.9;
  body.add(spine);
  spine.add(mesh(geo.sphere, pants, 0.19 * w, 0.13, 0.13 * w, 0, 0.04, 0)); // hips
  spine.add(mesh(geo.cyl, mat('#4a3426', 0.5), 0.185 * w, 0.04, 0.125 * w, 0, 0.1, 0)); // belt
  spine.add(mesh(geo.box, mat('#d4af37', 0.3, { metalness: 0.6 }), 0.05, 0.035, 0.02, 0, 0.1, 0.125 * w));
  const torsoGeo = new THREE.CylinderGeometry(0.215 * w, 0.175 * w, 0.46, 20);
  const torso = new THREE.Mesh(torsoGeo, shirt);
  torso.scale.z = 0.66;
  torso.position.y = 0.33;
  torso.castShadow = true;
  spine.add(torso);
  spine.add(mesh(geo.sphere, shirt, 0.25 * w, 0.1, 0.15, 0, 0.55, 0)); // shoulders
  // Collar and buttons.
  for (const side of [-1, 1]) {
    const c = mesh(geo.box, mat(look.uniform ? '#e0e0e0' : '#ffffff', 0.7), 0.09, 0.025, 0.05, side * 0.05, 0.6, 0.1);
    c.rotation.z = side * -0.5;
    spine.add(c);
  }
  for (let i = 0; i < 3; i++)
    spine.add(mesh(geo.smallSphere, mat('#f5f0e6', 0.4), 0.012, 0.012, 0.01, 0, 0.5 - i * 0.12, 0.142 * w));
  if (look.apron) {
    spine.add(mesh(geo.box, mat(look.apron, 0.8), 0.3 * w, 0.44, 0.015, 0, 0.26, 0.128 * w));
    spine.add(mesh(geo.box, mat(look.apron, 0.8), 0.016, 0.22, 0.015, -0.1, 0.56, 0.1)); // straps
    spine.add(mesh(geo.box, mat(look.apron, 0.8), 0.016, 0.22, 0.015, 0.1, 0.56, 0.1));
    spine.add(mesh(geo.box, mat('#ffd6e0', 0.8), 0.15, 0.08, 0.02, 0, 0.16, 0.138 * w)); // pocket
  }
  if (look.glam) spine.add(mesh(geo.box, mat('#d4af37', 0.3, { metalness: 0.7 }), 0.18, 0.035, 0.02, 0, 0.62, 0.11));
  if (look.uniform) {
    spine.add(mesh(geo.box, mat('#ffd54f', 0.3, { metalness: 0.6 }), 0.06, 0.07, 0.02, -0.1, 0.48, 0.13)); // badge
    spine.add(mesh(geo.box, mat('#1a1a1a', 0.5), 0.05, 0.1, 0.02, 0.11, 0.5, 0.13)); // radio
  }

  // Arms with elbows and hands.
  const arm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.255 * w, 0.54, 0);
    shoulder.add(mesh(geo.sphere, shirt, 0.075 * w, 0.075, 0.075 * w));
    shoulder.add(limb(shirt, 0.066 * w, 0.31));
    const elbow = new THREE.Group();
    elbow.position.y = -0.29;
    elbow.add(limb(skin, 0.052, 0.27));
    const hand = new THREE.Group();
    hand.position.y = -0.29;
    hand.add(mesh(geo.sphere, skin, 0.05, 0.065, 0.03, 0, -0.02, 0));
    const thumb = mesh(geo.capsule, skin, 0.016, 0.025, 0.016, -side * 0.035, 0.0, 0.025);
    thumb.rotation.z = side * 0.6;
    hand.add(thumb);
    elbow.add(hand);
    shoulder.add(elbow);
    spine.add(shoulder);
    return { shoulder, elbow, hand };
  };
  const AL = arm(-1);
  const AR = arm(1);

  const neck = capsule(skin, 0.055, 0.08);
  neck.position.y = 0.64;
  spine.add(neck);
  const head = new THREE.Group();
  head.position.y = 0.82;
  spine.add(head);
  const hr = 0.19;
  head.add(mesh(geo.sphere, skin, hr * 0.96, hr * 1.06, hr));
  head.add(mesh(geo.sphere, skin, hr * 0.72, hr * 0.5, hr * 0.8, 0, -hr * 0.5, hr * 0.12)); // jaw
  for (const side of [-1, 1]) head.add(mesh(geo.smallSphere, skin, 0.03, 0.048, 0.03, side * hr * 0.95, 0, 0)); // ears
  for (const side of [-1, 1])
    head.add(
      mesh(
        geo.smallSphere,
        mat('#ff8a80', 0.8, { transparent: true, opacity: 0.25 }),
        hr * 0.16,
        hr * 0.1,
        hr * 0.05,
        side * hr * 0.55,
        -hr * 0.2,
        hr * 0.82,
      ),
    );
  const f = face(head, hr, look.eyes, skin, look.hair, { lashes: look.glam || look.hairStyle === 2 || look.hairStyle === 3 });
  addAdultHair(head, hr, look.hairStyle, hairM, look.glam);
  if (look.beard === 1) head.add(mesh(geo.sphere, mat(look.hair, 0.9), hr * 0.74, hr * 0.5, hr * 0.7, 0, -hr * 0.55, hr * 0.2));
  if (look.beard === 2) {
    const mu = mesh(geo.capsule, hairM, hr * 0.06, hr * 0.18, hr * 0.05, 0, -hr * 0.26, hr * 0.95);
    mu.rotation.z = Math.PI / 2;
    head.add(mu);
  }
  if (look.uniform) {
    head.add(mesh(geo.cyl, mat('#1f2a44', 0.6), hr * 1.05, hr * 0.35, hr * 1.05, 0, hr * 0.78, 0)); // cap
    head.add(mesh(geo.box, mat('#1f2a44', 0.6), hr * 1.3, hr * 0.06, hr * 0.7, 0, hr * 0.62, hr * 0.7)); // brim
  }

  // Where a held baby sits (moves with the upper body), and where a bottle or toy goes (in the right hand).
  const hold = new THREE.Object3D();
  hold.position.set(0, 0.3, 0.3);
  spine.add(hold);
  const carry = new THREE.Object3D();
  carry.position.set(0, -0.08, 0.04);
  AR.hand.add(carry);

  // Chore props, shown only while doing that chore.
  const mop = new THREE.Group();
  mop.add(mesh(geo.cyl, mat('#c9a27a', 0.6), 0.018, 1.3, 0.018, 0, -0.1, 0));
  mop.add(mesh(geo.sphere, mat('#e8e2d0', 0.9), 0.14, 0.06, 0.1, 0, -0.76, 0));
  mop.visible = false;
  AR.hand.add(mop);
  const wipe = mesh(geo.box, mat('#ffffff', 0.9), 0.09, 0.01, 0.07, 0, -0.07, 0.02);
  wipe.visible = false;
  AL.hand.add(wipe);
  const handset = mesh(geo.capsule, mat('#c62828', 0.4), 0.025, 0.12, 0.025, 0, -0.05, 0.03);
  handset.visible = false;
  AR.hand.add(handset);

  root.traverse((o) => (o.castShadow = true));
  return {
    root,
    body,
    spine,
    armL: AL.shoulder,
    armR: AR.shoulder,
    elbowL: AL.elbow,
    elbowR: AR.elbow,
    legL: L.hip,
    legR: R.hip,
    kneeL: L.knee,
    kneeR: R.knee,
    head,
    face: f,
    hold,
    carry,
    props: { mop, wipe, handset },
  };
}

function addAdultHair(head: THREE.Group, r: number, style: number, m: THREE.Material, glam?: boolean) {
  const add = (sx: number, sy: number, sz: number, x: number, y: number, z: number) =>
    head.add(mesh(geo.sphere, m, r * sx, r * sy, r * sz, r * x, r * y, r * z));
  if (style === 7) {
    add(1.0, 0.62, 1.0, 0, 0.42, -0.06); // buzz cut
    return;
  }
  add(1.05, 0.78, 1.04, 0, 0.36, -0.08); // cap
  // Fringe over the forehead, swept to one side.
  if (style !== 6) {
    const fr = mesh(geo.sphere, m, r * 0.8, r * 0.32, r * 0.4, r * 0.18, r * 0.62, r * 0.66);
    fr.rotation.z = -0.25;
    head.add(fr);
  }
  if (style === 1) add(0.48, 0.48, 0.48, 0, 0.72, -0.85); // bun
  if (style === 2) {
    add(1.12, 1.05, 0.92, 0, -0.12, -0.22); // long hair
    for (const side of [-1, 1]) add(0.32, 0.8, 0.35, side * 0.88, -0.35, 0.1);
  }
  if (style === 3) {
    const tail = mesh(geo.capsule, m, r * 0.2, r * 0.5, r * 0.2, 0, -r * 0.35, -r * 1.05);
    tail.rotation.x = 0.35;
    head.add(tail); // ponytail
  }
  if (style === 4)
    for (let i = 0; i < 9; i++)
      add(0.36, 0.36, 0.36, Math.cos(i * 0.8) * 0.75, 0.7 + Math.sin(i * 1.7) * 0.12, Math.sin(i * 0.8) * 0.6 - 0.15); // curls
  if (style === 5) {
    add(1.12, 0.9, 1.1, 0, 0.25, -0.12); // bob
    for (const side of [-1, 1]) add(0.3, 0.6, 0.5, side * 0.9, -0.15, 0.05);
  }
  if (style === 6) {
    add(1.25, 1.2, 1.2, 0, 0.55, -0.1); // big afro
  }
  if (glam) add(0.75, 0.35, 0.6, 0.25, 0.92, 0.25); // a perfect swoop
}

export type AdultPose =
  | 'walk'
  | 'hold' // a baby in both arms
  | 'carry' // a bottle, toy or loot in one hand
  | 'feed'
  | 'rock'
  | 'pat'
  | 'change'
  | 'phone'
  | 'mop'
  | 'crate'
  | 'smash'
  | 'crouch'; // working on something at floor level (lock, feeding or patting a baby on the floor)

export interface AdultMotion {
  moving: number;
  t: number;
  mood: Expression;
  pose: AdultPose;
  bend?: number; // 0..1, reaching down to pick something up
}

export function animateAdult(a: Adult, o: AdultMotion) {
  const { moving, t, pose } = o;
  const bend = o.bend ?? 0;
  const step = Math.sin(t * 9);
  const swing = step * 0.6 * moving;
  // Legs: hips swing, knees bend on the back swing.
  a.legL.rotation.set(swing, 0, 0);
  a.legR.rotation.set(-swing, 0, 0);
  a.kneeL.rotation.x = Math.max(0, -step) * 0.7 * moving;
  a.kneeR.rotation.x = Math.max(0, step) * 0.7 * moving;
  a.body.position.y = Math.abs(step) * 0.035 * moving;
  a.body.rotation.z = o.mood === 'angry' ? Math.sin(t * 30) * 0.02 : 0;
  a.spine.rotation.set(0.04 * moving, 0, 0);
  a.head.rotation.set(0, 0, 0);
  for (const p of Object.values(a.props)) p.visible = false;

  // Arm angles: shoulder (x forward-up is negative), elbow bend (negative x folds the forearm forward).
  let sl = { x: -swing * 0.8, z: 0.08 };
  let sr = { x: swing * 0.8, z: -0.08 };
  let el = -0.15 - Math.max(0, swing) * 0.3;
  let er = -0.15 - Math.max(0, -swing) * 0.3;
  let mood = o.mood;
  const cradle = () => {
    sl = { x: -0.75, z: 0.35 };
    sr = { x: -0.75, z: -0.35 };
    el = -1.35;
    er = -1.35;
  };
  switch (pose) {
    case 'hold':
      cradle();
      break;
    case 'carry':
      sr = { x: -0.55, z: -0.1 };
      er = -0.9;
      break;
    case 'feed': {
      // Kneeling by the baby, bottle tipped to their mouth, other hand supporting their head.
      a.spine.rotation.x = 0.35;
      a.legL.rotation.x = -1.0;
      a.legR.rotation.x = -0.4;
      a.kneeL.rotation.x = 1.9;
      a.kneeR.rotation.x = 1.6;
      a.body.position.y = -0.38;
      sr = { x: -1.0 + Math.sin(t * 3) * 0.05, z: -0.05 };
      er = -0.7;
      sl = { x: -0.9, z: 0.15 };
      el = -0.9;
      a.head.rotation.set(0.35, 0, 0);
      mood = 'happy';
      break;
    }
    case 'rock': {
      cradle();
      const sway = Math.sin(t * 2.6);
      a.spine.rotation.z = sway * 0.12;
      a.body.position.y = Math.abs(Math.sin(t * 5.2)) * 0.03;
      a.head.rotation.set(0.3, 0, -sway * 0.15);
      a.legL.rotation.z = -0.05;
      a.legR.rotation.z = 0.05;
      mood = 'happy';
      break;
    }
    case 'pat': {
      // Baby upright on the right shoulder, left hand patting their back.
      sr = { x: -1.0, z: -0.15 };
      er = -1.9;
      const tap = Math.max(0, Math.sin(t * 8));
      sl = { x: -1.25 - tap * 0.15, z: 0.55 };
      el = -1.5 + tap * 0.3;
      a.head.rotation.set(0.1, -0.35, 0);
      a.body.position.y = Math.abs(Math.sin(t * 4)) * 0.02;
      mood = 'happy';
      break;
    }
    case 'change': {
      // Leaning over the changing table, hands busy, wipe in hand.
      const busy = Math.sin(t * 7);
      a.spine.rotation.x = 0.45;
      a.head.rotation.x = 0.35;
      sl = { x: -1.0 + busy * 0.15, z: 0.25 };
      sr = { x: -1.0 - busy * 0.15, z: -0.25 };
      el = -0.5 - busy * 0.2;
      er = -0.5 + busy * 0.2;
      a.props.wipe.visible = true;
      mood = 'stressed';
      break;
    }
    case 'phone':
      sr = { x: -0.4, z: -0.35 };
      er = -2.5;
      sl = { x: 0.1, z: 0.45 };
      el = -1.6; // hand on hip
      a.head.rotation.set(0, 0, -0.18);
      a.props.handset.visible = true;
      mood = 'talking';
      break;
    case 'mop': {
      const sweep = Math.sin(t * 6);
      a.spine.rotation.set(0.25, sweep * 0.25, 0);
      sr = { x: -0.55, z: -0.15 + sweep * 0.2 };
      er = -0.35;
      sl = { x: -0.75, z: 0.35 + sweep * 0.2 };
      el = -0.6;
      a.props.mop.visible = true;
      break;
    }
    case 'crate': {
      const lift = (Math.sin(t * 4) + 1) / 2;
      a.spine.rotation.x = 0.35 + lift * 0.35;
      a.legL.rotation.x = -0.6 * lift;
      a.legR.rotation.x = -0.6 * lift;
      a.kneeL.rotation.x = 1.1 * lift;
      a.kneeR.rotation.x = 1.1 * lift;
      a.body.position.y = -0.15 * lift;
      sl = { x: -0.9, z: 0.2 };
      sr = { x: -0.9, z: -0.2 };
      el = -0.3;
      er = -0.3;
      mood = 'stressed';
      break;
    }
    case 'smash': {
      const hit = (t * 2.2) % 1;
      const k = hit < 0.7 ? hit / 0.7 : 1 - (hit - 0.7) / 0.3;
      sr = { x: -2.8 + (1 - k) * 2.2, z: -0.2 };
      er = -0.4;
      sl = { x: -0.5, z: 0.3 };
      el = -0.8;
      a.spine.rotation.x = 0.1 + (1 - k) * 0.25;
      mood = 'angry';
      break;
    }
    case 'crouch': {
      a.spine.rotation.x = 0.55;
      a.legL.rotation.x = -1.0;
      a.legR.rotation.x = -0.6;
      a.kneeL.rotation.x = 1.9;
      a.kneeR.rotation.x = 1.5;
      a.body.position.y = -0.36;
      const fiddle = Math.sin(t * 9);
      sl = { x: -1.1 + fiddle * 0.1, z: 0.2 };
      sr = { x: -1.1 - fiddle * 0.1, z: -0.2 };
      el = -0.6;
      er = -0.6;
      break;
    }
  }
  // Reaching down to pick something up: knees bend and the back tips forward, arms reach.
  if (bend > 0) {
    a.spine.rotation.x += 0.85 * bend;
    a.legL.rotation.x -= 0.5 * bend;
    a.legR.rotation.x -= 0.5 * bend;
    a.kneeL.rotation.x += 1.0 * bend;
    a.kneeR.rotation.x += 1.0 * bend;
    a.body.position.y -= 0.2 * bend;
    sl.x = sl.x * (1 - bend) - 0.6 * bend;
    sr.x = sr.x * (1 - bend) - 0.6 * bend;
    el *= 1 - bend * 0.8;
    er *= 1 - bend * 0.8;
  }
  a.carry.rotation.set(pose === 'feed' ? -1.4 : 0, 0, 0);
  a.armL.rotation.set(sl.x, 0, sl.z);
  a.armR.rotation.set(sr.x, 0, sr.z);
  a.elbowL.rotation.x = el;
  a.elbowR.rotation.x = er;
  // Hold anchor follows the pose: cradled low, on the shoulder for patting.
  if (pose === 'pat') {
    a.hold.position.set(0.12, 0.62, 0.12);
    a.hold.rotation.set(0, Math.PI, 0);
  } else {
    a.hold.position.set(0, 0.3, 0.3);
    a.hold.rotation.set(0, 0, 0);
  }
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
  const f = face(head, hr, pickOf(r, EYES), skin, hairC, { baby: true });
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

export type BabyPose = 'sit' | 'crawl' | 'lie' | 'held' | 'cradle' | 'shoulder' | 'change' | 'fed';

export function animateBaby(b: Baby3D, pose: BabyPose, t: number, crying: number, asleep: boolean, dirty: boolean, seed: number) {
  const ph = seed * 1.7;
  b.body.rotation.set(0, 0, 0);
  b.body.position.set(0, 0, 0);
  if (pose === 'lie' || pose === 'change') {
    b.body.rotation.x = -Math.PI / 2;
    b.body.position.y = 0.12;
    b.body.position.z = 0.15;
  } else if (pose === 'cradle') {
    // Reclined in an arm for a bottle.
    b.body.rotation.set(-1.1, 0, 0);
    b.body.position.set(0, -0.05, 0.05);
  } else if (pose === 'fed') {
    // Sitting reclined on the floor, drinking from a bottle.
    b.body.rotation.set(-0.55, 0, 0);
    b.body.position.set(0, 0.06, -0.04);
  } else if (pose === 'shoulder') {
    // Upright against a shoulder, facing behind, ready for back pats.
    b.body.rotation.set(0.15, 0, 0);
    b.body.position.set(0, -0.2, 0);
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
  if (pose === 'change') b.legs.forEach((l, i) => (l.rotation.x = Math.PI * 0.95 + Math.sin(t * 5 + i) * 0.15)); // feet up for the diaper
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
