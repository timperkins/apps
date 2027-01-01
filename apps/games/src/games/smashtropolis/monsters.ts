// The five giant monsters: their numbers, their 3D models (all made from simple shapes) and their menu pictures.
import * as THREE from 'three';

export type SpecialKind = 'fire' | 'thunder' | 'slam' | 'quake' | 'frost';

export interface MonsterDef {
  id: string;
  name: string;
  blurb: string;
  special: string;
  specialKind: SpecialKind;
  color: string;
  hp: number;
  speed: number;
  power: number;
}

export const MONSTERS: MonsterDef[] = [
  {
    id: 'grumblor',
    name: 'Grumblor',
    blurb: 'A spiky swamp lizard with a long tail and a very bad temper.',
    special: 'Fire Breath: a huge blast of flames that melts everything in front.',
    specialKind: 'fire',
    color: '#5fbf4a',
    hp: 110,
    speed: 1,
    power: 1,
  },
  {
    id: 'voltra',
    name: 'Voltra',
    blurb: 'A runaway robot bug from space. Fast on its feet and full of sparks.',
    special: 'Thunder Ring: a ring of lightning that zaps everything around it.',
    specialKind: 'thunder',
    color: '#3fa8ff',
    hp: 95,
    speed: 1.25,
    power: 0.9,
  },
  {
    id: 'bonkus',
    name: 'Bonkus',
    blurb: 'A big fuzzy purple brute with giant fists. Slow, but it hits SO hard.',
    special: 'Mega Slam: jumps sky high and lands with a city-shaking BOOM.',
    specialKind: 'slam',
    color: '#9a5ae0',
    hp: 135,
    speed: 0.85,
    power: 1.3,
  },
  {
    id: 'magmox',
    name: 'Magmox',
    blurb: 'A walking volcano made of cracked rock. Very hard to knock over.',
    special: 'Ground Splitter: punches the ground and three eruptions race down the street.',
    specialKind: 'quake',
    color: '#ff6a2a',
    hp: 150,
    speed: 0.8,
    power: 1.1,
  },
  {
    id: 'frostina',
    name: 'Frostina',
    blurb: 'A snowy owl as big as a tower. Quick and sneaky, but not so tough.',
    special: 'Blizzard: a giant ring of ice that hits everything around her and heals her too.',
    specialKind: 'frost',
    color: '#9fe6ff',
    hp: 90,
    speed: 1.3,
    power: 0.95,
  },
];

export interface MonsterModel {
  root: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  head: THREE.Object3D;
  tail: THREE.Object3D | null;
  mats: THREE.MeshStandardMaterial[];
}

function mat(color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.05, flatShading: true, ...extra });
}

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
}

/** A pivot (joint) with a limb hanging off it, so swinging the pivot swings the limb. */
function limb(parent: THREE.Object3D, x: number, y: number, z: number, part: THREE.Object3D) {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  p.add(part);
  parent.add(p);
  return p;
}

/** Builds a monster about 8 units tall at scale 1, facing +Z. */
export function buildMonster(def: MonsterDef): MonsterModel {
  const root = new THREE.Group();
  const mats: THREE.MeshStandardMaterial[] = [];
  const M = (c: string, e: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
    const m = mat(c, e);
    mats.push(m);
    return m;
  };
  const eyeWhite = new THREE.MeshBasicMaterial({ color: '#fff8d0' });
  const pupil = new THREE.MeshBasicMaterial({ color: '#111' });
  let tail: THREE.Object3D | null = null;

  if (def.id === 'grumblor') {
    const skin = M('#5fbf4a'), belly = M('#e8e07a'), spike = M('#ff8a2a'), dark = M('#3d8a30');
    const body = mesh(new THREE.SphereGeometry(2.3, 10, 8), skin, 0, 4.3, 0);
    body.scale.set(1, 1.35, 0.95);
    root.add(body);
    const tum = mesh(new THREE.SphereGeometry(1.8, 10, 8), belly, 0, 4.1, 0.75);
    tum.scale.set(0.9, 1.25, 0.7);
    root.add(tum);
    const head = new THREE.Group();
    head.position.set(0, 7.1, 0.5);
    head.add(mesh(new THREE.SphereGeometry(1.35, 10, 8), skin));
    const snout = mesh(new THREE.BoxGeometry(1.7, 0.9, 1.6), skin, 0, -0.35, 1.2);
    head.add(snout);
    head.add(mesh(new THREE.BoxGeometry(1.5, 0.25, 1.4), dark, 0, -0.85, 1.15));
    for (const s of [-1, 1]) {
      head.add(mesh(new THREE.SphereGeometry(0.36, 8, 6), eyeWhite, s * 0.6, 0.45, 0.95));
      head.add(mesh(new THREE.SphereGeometry(0.18, 6, 5), pupil, s * 0.6, 0.48, 1.25));
      head.add(mesh(new THREE.ConeGeometry(0.15, 0.4, 5), new THREE.MeshBasicMaterial({ color: '#fff' }), s * 0.45, -0.95, 1.8).rotateX(Math.PI));
    }
    root.add(head);
    for (let i = 0; i < 6; i++) {
      const c = mesh(new THREE.ConeGeometry(0.5 - i * 0.04, 1.3 - i * 0.08, 5), spike, 0, 7.6 - i * 0.9, -1.2 - Math.sin(i / 5 * Math.PI) * 1.0);
      c.rotation.x = -0.6 - i * 0.12;
      root.add(c);
    }
    tail = limb(root, 0, 2.6, -1.6, new THREE.Group());
    const tg = tail.children[0];
    for (let i = 0; i < 5; i++) {
      const seg = mesh(new THREE.SphereGeometry(0.95 - i * 0.16, 8, 6), skin, 0, -i * 0.25, -i * 1.05);
      tg.add(seg);
      if (i < 4) tg.add(mesh(new THREE.ConeGeometry(0.3, 0.7, 4), spike, 0, 0.8 - i * 0.4, -i * 1.05));
    }
    const legL = limb(root, -1.2, 2.4, 0, mesh(new THREE.CylinderGeometry(0.75, 0.9, 2.4, 8), skin, 0, -1.2, 0));
    const legR = limb(root, 1.2, 2.4, 0, mesh(new THREE.CylinderGeometry(0.75, 0.9, 2.4, 8), skin, 0, -1.2, 0));
    for (const l of [legL, legR]) l.add(mesh(new THREE.BoxGeometry(1.6, 0.5, 2.0), dark, 0, -2.25, 0.35));
    const armL = limb(root, -2.1, 5.4, 0.3, mesh(new THREE.CylinderGeometry(0.45, 0.55, 2.2, 7), skin, 0, -1, 0.3));
    const armR = limb(root, 2.1, 5.4, 0.3, mesh(new THREE.CylinderGeometry(0.45, 0.55, 2.2, 7), skin, 0, -1, 0.3));
    for (const a of [armL, armR]) a.add(mesh(new THREE.SphereGeometry(0.6, 7, 6), dark, 0, -2.2, 0.4));
    return { root, legL, legR, armL, armR, head, tail, mats };
  }

  if (def.id === 'voltra') {
    const shell = M('#3fa8ff', { metalness: 0.5, roughness: 0.35 }), dark = M('#1d3c6e', { metalness: 0.6, roughness: 0.4 });
    const glow = new THREE.MeshBasicMaterial({ color: '#7ff6ff' });
    const body = mesh(new THREE.BoxGeometry(3.6, 3.8, 2.8), shell, 0, 4.4, 0);
    root.add(body);
    root.add(mesh(new THREE.BoxGeometry(2.2, 2.2, 0.3), dark, 0, 4.4, 1.45));
    root.add(mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.35, 10), glow, 0, 4.4, 1.62).rotateX(Math.PI / 2));
    // back shell halves like beetle wings
    for (const s of [-1, 1]) {
      const w = mesh(new THREE.SphereGeometry(1.7, 8, 6, 0, Math.PI), shell, s * 0.95, 4.8, -1.3);
      w.scale.set(0.6, 1.4, 0.7);
      w.rotation.y = Math.PI;
      root.add(w);
    }
    const head = new THREE.Group();
    head.position.set(0, 7.1, 0.2);
    head.add(mesh(new THREE.BoxGeometry(2.6, 1.7, 2.2), shell));
    head.add(mesh(new THREE.BoxGeometry(2.2, 0.55, 0.3), glow, 0, 0.15, 1.15));
    head.add(mesh(new THREE.BoxGeometry(1.8, 0.35, 0.4), dark, 0, -0.6, 1.1));
    for (const s of [-1, 1]) {
      const ant = new THREE.Group();
      ant.position.set(s * 0.8, 0.8, 0);
      ant.rotation.z = -s * 0.35;
      ant.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.8, 5), dark, 0, 0.9, 0));
      ant.add(mesh(new THREE.SphereGeometry(0.28, 8, 6), glow, 0, 1.9, 0));
      head.add(ant);
    }
    root.add(head);
    const legL = limb(root, -1.1, 2.6, 0, mesh(new THREE.BoxGeometry(1.2, 2.6, 1.3), dark, 0, -1.3, 0));
    const legR = limb(root, 1.1, 2.6, 0, mesh(new THREE.BoxGeometry(1.2, 2.6, 1.3), dark, 0, -1.3, 0));
    for (const l of [legL, legR]) l.add(mesh(new THREE.BoxGeometry(1.6, 0.5, 2.1), shell, 0, -2.4, 0.3));
    const claw = () => {
      const g = new THREE.Group();
      g.add(mesh(new THREE.BoxGeometry(0.8, 2.2, 0.8), dark, 0, -1, 0.2));
      g.add(mesh(new THREE.ConeGeometry(0.4, 1.1, 4), shell, -0.3, -2.5, 0.4).rotateX(Math.PI));
      g.add(mesh(new THREE.ConeGeometry(0.4, 1.1, 4), shell, 0.3, -2.5, 0.4).rotateX(Math.PI));
      return g;
    };
    const armL = limb(root, -2.2, 5.6, 0.2, claw());
    const armR = limb(root, 2.2, 5.6, 0.2, claw());
    return { root, legL, legR, armL, armR, head, tail, mats };
  }

  if (def.id === 'magmox') {
    const rock = M('#5a4a48'), dark = M('#3a2e2e');
    const lava = new THREE.MeshBasicMaterial({ color: '#ff7a1a' }), hot = new THREE.MeshBasicMaterial({ color: '#ffd23a' });
    const body = mesh(new THREE.CylinderGeometry(1.7, 2.9, 4.6, 8), rock, 0, 4.5, 0);
    root.add(body);
    root.add(mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.3, 8), lava, 0, 6.85, -0.2));
    // glowing cracks down the front
    for (const [x, y, r, l] of [[-0.7, 5.2, 0.5, 1.8], [0.5, 4.6, -0.4, 2.2], [-0.2, 3.4, 0.9, 1.6]]) {
      const c = mesh(new THREE.BoxGeometry(0.22, l, 0.2), lava, x, y, 2.45 - (y - 3) * 0.24);
      c.rotation.z = r;
      root.add(c);
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      root.add(mesh(new THREE.DodecahedronGeometry(0.75, 0), dark, Math.cos(a) * 2.5, 3 + (i % 3) * 0.9, Math.sin(a) * 2.2 - 0.3));
    }
    const head = new THREE.Group();
    head.position.set(0, 7.3, 0.9);
    head.add(mesh(new THREE.DodecahedronGeometry(1.35, 0), rock));
    head.add(mesh(new THREE.BoxGeometry(1.5, 0.4, 0.4), lava, 0, -0.5, 1.05));
    for (const s of [-1, 1]) {
      head.add(mesh(new THREE.SphereGeometry(0.3, 8, 6), hot, s * 0.5, 0.25, 1.1));
      const brow = mesh(new THREE.BoxGeometry(0.9, 0.25, 0.5), dark, s * 0.5, 0.62, 1.1);
      brow.rotation.z = s * 0.35;
      head.add(brow);
    }
    // a little flame on top
    head.add(mesh(new THREE.ConeGeometry(0.6, 1.5, 6), lava, 0, 1.7, -0.1));
    head.add(mesh(new THREE.ConeGeometry(0.32, 0.9, 6), hot, 0, 1.6, 0.25));
    root.add(head);
    const legL = limb(root, -1.4, 2.4, 0, mesh(new THREE.CylinderGeometry(0.95, 1.15, 2.4, 6), dark, 0, -1.2, 0));
    const legR = limb(root, 1.4, 2.4, 0, mesh(new THREE.CylinderGeometry(0.95, 1.15, 2.4, 6), dark, 0, -1.2, 0));
    const arm = () => {
      const g = new THREE.Group();
      g.add(mesh(new THREE.CylinderGeometry(0.6, 0.8, 2.6, 6), rock, 0, -1.2, 0.2));
      g.add(mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.3, 6), lava, 0, -2.4, 0.2));
      g.add(mesh(new THREE.DodecahedronGeometry(1.05, 0), dark, 0, -3.2, 0.3));
      return g;
    };
    const armL = limb(root, -2.7, 6.0, 0.2, arm());
    const armR = limb(root, 2.7, 6.0, 0.2, arm());
    return { root, legL, legR, armL, armR, head, tail, mats };
  }

  if (def.id === 'frostina') {
    const snow = M('#eef8ff'), blue = M('#8fcdf0'), beak = M('#ffb02a'), ice = M('#9fe6ff', { metalness: 0.3, roughness: 0.2 });
    const body = mesh(new THREE.SphereGeometry(2.5, 12, 9), snow, 0, 4.2, 0);
    body.scale.set(1, 1.3, 0.95);
    root.add(body);
    // rows of blue tummy feathers
    for (let r = 0; r < 3; r++) for (let i = -1; i <= 1; i++) {
      const f = mesh(new THREE.ConeGeometry(0.35, 0.8, 4), blue, i * 0.85, 5.2 - r * 0.95, 2.05 + (r === 1 ? 0.25 : 0.05) - Math.abs(i) * 0.25);
      f.rotation.x = Math.PI;
      root.add(f);
    }
    const head = new THREE.Group();
    head.position.set(0, 7.5, 0.3);
    const ball = mesh(new THREE.SphereGeometry(1.8, 12, 9), snow);
    ball.scale.set(1.15, 0.95, 1);
    head.add(ball);
    for (const s of [-1, 1]) {
      const ring = mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.3, 14), blue, s * 0.8, 0.1, 1.5);
      ring.rotation.x = Math.PI / 2;
      head.add(ring);
      const eye = mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.3, 14), new THREE.MeshBasicMaterial({ color: '#ffe36a' }), s * 0.8, 0.1, 1.62);
      eye.rotation.x = Math.PI / 2;
      head.add(eye);
      head.add(mesh(new THREE.SphereGeometry(0.32, 8, 6), pupil, s * 0.76, 0.1, 1.72));
      const ear = mesh(new THREE.ConeGeometry(0.4, 1.3, 5), blue, s * 1.2, 1.7, 0);
      ear.rotation.z = -s * 0.4;
      head.add(ear);
    }
    head.add(mesh(new THREE.ConeGeometry(0.35, 0.9, 5), beak, 0, -0.45, 1.85).rotateX(Math.PI * 0.8));
    // an icicle crown
    for (let i = -2; i <= 2; i++) head.add(mesh(new THREE.ConeGeometry(0.2, 1.3 - Math.abs(i) * 0.3, 5), ice, i * 0.38, 2.05 - Math.abs(i) * 0.12, 0.3));
    root.add(head);
    tail = limb(root, 0, 2.4, -1.9, new THREE.Group());
    for (let i = -1; i <= 1; i++) {
      const f = mesh(new THREE.BoxGeometry(0.8, 0.25, 2.2), i ? blue : snow, i * 0.7, -0.4, -0.8);
      f.rotation.set(-0.45, -i * 0.3, 0);
      tail.children[0].add(f);
    }
    const legL = limb(root, -1.0, 1.7, 0.2, mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.6, 6), beak, 0, -0.8, 0));
    const legR = limb(root, 1.0, 1.7, 0.2, mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.6, 6), beak, 0, -0.8, 0));
    for (const l of [legL, legR]) for (let i = -1; i <= 1; i++) l.add(mesh(new THREE.BoxGeometry(0.35, 0.3, 1.3), beak, i * 0.42, -1.5, 0.5));
    const wing = (s: number) => {
      const g = new THREE.Group();
      const w = mesh(new THREE.SphereGeometry(1.5, 8, 6), snow, 0, -1.7, 0);
      w.scale.set(0.35, 1.5, 0.95);
      g.add(w);
      for (let i = 0; i < 3; i++) g.add(mesh(new THREE.ConeGeometry(0.4, 1.5, 4), blue, s * 0.1, -3.4 + i * 0.25, 0.6 - i * 0.6).rotateX(Math.PI));
      return g;
    };
    const armL = limb(root, -2.4, 6.0, 0, wing(-1));
    const armR = limb(root, 2.4, 6.0, 0, wing(1));
    return { root, legL, legR, armL, armR, head, tail, mats };
  }

  // bonkus
  const fur = M('#9a5ae0'), furDark = M('#6a34a8'), horn = M('#f2e6c8'), mouth = M('#3a1030');
  const body = mesh(new THREE.DodecahedronGeometry(2.7, 1), fur, 0, 4.6, 0);
  body.scale.set(1.15, 1.05, 0.95);
  root.add(body);
  const tum = mesh(new THREE.DodecahedronGeometry(1.8, 1), furDark, 0, 4.2, 1.2);
  tum.scale.set(1, 1, 0.5);
  root.add(tum);
  const head = new THREE.Group();
  head.position.set(0, 7.4, 0.6);
  head.add(mesh(new THREE.DodecahedronGeometry(1.45, 1), fur));
  head.add(mesh(new THREE.BoxGeometry(1.6, 0.55, 0.4), mouth, 0, -0.45, 1.25));
  for (let i = -2; i <= 2; i++) head.add(mesh(new THREE.ConeGeometry(0.12, 0.3, 4), horn, i * 0.3, -0.25, 1.42).rotateX(Math.PI));
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.34, 8, 6), eyeWhite, s * 0.55, 0.35, 1.15));
    head.add(mesh(new THREE.SphereGeometry(0.17, 6, 5), pupil, s * 0.55, 0.35, 1.45));
    const h = mesh(new THREE.ConeGeometry(0.35, 1.4, 6), horn, s * 1.0, 1.1, 0);
    h.rotation.z = -s * 0.6;
    head.add(h);
  }
  root.add(head);
  const legL = limb(root, -1.2, 2.2, 0, mesh(new THREE.CylinderGeometry(0.85, 0.95, 2.2, 7), furDark, 0, -1.1, 0));
  const legR = limb(root, 1.2, 2.2, 0, mesh(new THREE.CylinderGeometry(0.85, 0.95, 2.2, 7), furDark, 0, -1.1, 0));
  const arm = () => {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.75, 0.9, 3.2, 7), fur, 0, -1.5, 0.2));
    g.add(mesh(new THREE.DodecahedronGeometry(1.15, 0), furDark, 0, -3.4, 0.4));
    return g;
  };
  const armL = limb(root, -2.9, 6.0, 0.2, arm());
  const armR = limb(root, 2.9, 6.0, 0.2, arm());
  return { root, legL, legR, armL, armR, head, tail, mats };
}

/** Little SVG portraits for the menu cards. */
export function portrait(id: string): string {
  if (id === 'grumblor') {
    return `<svg viewBox="0 0 100 100"><g stroke="#1a2a12" stroke-width="2.5" stroke-linejoin="round">
      <path d="M30 30l6-14 6 12 6-15 6 14 6-12 4 15" fill="#ff8a2a"/>
      <ellipse cx="50" cy="66" rx="26" ry="28" fill="#5fbf4a"/><ellipse cx="50" cy="72" rx="16" ry="18" fill="#e8e07a"/>
      <ellipse cx="50" cy="36" rx="20" ry="16" fill="#5fbf4a"/><rect x="34" y="38" width="32" height="14" rx="6" fill="#5fbf4a"/>
      <circle cx="42" cy="32" r="5" fill="#fff8d0"/><circle cx="58" cy="32" r="5" fill="#fff8d0"/>
      <circle cx="43" cy="33" r="2.4" fill="#111"/><circle cx="59" cy="33" r="2.4" fill="#111"/>
      <path d="M38 50h24" /><path d="M42 50l2 4 2-4M54 50l2 4 2-4" fill="#fff"/></g></svg>`;
  }
  if (id === 'voltra') {
    return `<svg viewBox="0 0 100 100"><g stroke="#0a1a33" stroke-width="2.5" stroke-linejoin="round">
      <path d="M38 22L30 6M62 22L70 6" fill="none"/><circle cx="30" cy="6" r="4" fill="#7ff6ff"/><circle cx="70" cy="6" r="4" fill="#7ff6ff"/>
      <rect x="24" y="48" width="52" height="44" rx="6" fill="#3fa8ff"/><rect x="38" y="58" width="24" height="24" rx="3" fill="#1d3c6e"/><circle cx="50" cy="70" r="7" fill="#7ff6ff"/>
      <rect x="28" y="20" width="44" height="28" rx="5" fill="#3fa8ff"/><rect x="33" y="28" width="34" height="8" rx="3" fill="#7ff6ff"/>
      <rect x="38" y="40" width="24" height="4" fill="#1d3c6e"/></g></svg>`;
  }
  if (id === 'magmox') {
    return `<svg viewBox="0 0 100 100"><g stroke="#241614" stroke-width="2.5" stroke-linejoin="round">
      <circle cx="15" cy="78" r="12" fill="#3a2e2e"/><circle cx="85" cy="78" r="12" fill="#3a2e2e"/>
      <path d="M34 46h32l14 48H20z" fill="#5a4a48"/>
      <path d="M50 2c4 8 10 10 8 20H42c-2-8 6-10 8-20z" fill="#ff7a1a"/>
      <path d="M34 26l10-8h12l10 8 2 16-8 10H40l-8-10z" fill="#5a4a48"/>
      <circle cx="42" cy="33" r="4.5" fill="#ffd23a"/><circle cx="58" cy="33" r="4.5" fill="#ffd23a"/>
      <path d="M34 25l13 5M66 25l-13 5" stroke-width="4"/><rect x="39" y="42" width="22" height="5" rx="2" fill="#ff7a1a"/></g>
      <path d="M42 56l6 9-5 8 8 14M62 60l-6 8 6 9" fill="none" stroke="#ff7a1a" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  }
  if (id === 'frostina') {
    return `<svg viewBox="0 0 100 100"><g stroke="#23445c" stroke-width="2.5" stroke-linejoin="round">
      <path d="M22 56c-14 10-14 26-8 36l16-12zM78 56c14 10 14 26 8 36L70 80z" fill="#8fcdf0"/>
      <ellipse cx="50" cy="70" rx="26" ry="26" fill="#eef8ff"/>
      <path d="M36 66l5 8 5-8M54 66l5 8 5-8M45 77l5 8 5-8" fill="#8fcdf0"/>
      <path d="M24 26L20 8l16 8M76 26L80 8l-16 8" fill="#8fcdf0"/>
      <path d="M38 18l3-10 4 8 5-14 5 14 4-8 3 10z" fill="#9fe6ff"/>
      <ellipse cx="50" cy="35" rx="28" ry="20" fill="#eef8ff"/>
      <circle cx="38" cy="35" r="10" fill="#ffe36a"/><circle cx="62" cy="35" r="10" fill="#ffe36a"/>
      <circle cx="39" cy="35" r="5" fill="#111"/><circle cx="61" cy="35" r="5" fill="#111"/>
      <path d="M45 42h10l-5 10z" fill="#ffb02a"/></g></svg>`;
  }
  return `<svg viewBox="0 0 100 100"><g stroke="#24103a" stroke-width="2.5" stroke-linejoin="round">
    <path d="M30 26L18 10L34 20M70 26L82 10L66 20" fill="#f2e6c8"/>
    <circle cx="16" cy="78" r="12" fill="#6a34a8"/><circle cx="84" cy="78" r="12" fill="#6a34a8"/>
    <ellipse cx="50" cy="68" rx="30" ry="26" fill="#9a5ae0"/><ellipse cx="50" cy="72" rx="18" ry="14" fill="#6a34a8"/>
    <circle cx="50" cy="34" r="19" fill="#9a5ae0"/>
    <circle cx="43" cy="30" r="4.5" fill="#fff8d0"/><circle cx="57" cy="30" r="4.5" fill="#fff8d0"/>
    <circle cx="43" cy="31" r="2.2" fill="#111"/><circle cx="57" cy="31" r="2.2" fill="#111"/>
    <rect x="39" y="40" width="22" height="7" rx="2" fill="#3a1030"/><path d="M42 40l2 3 2-3M48 40l2 3 2-3M54 40l2 3 2-3" fill="#f2e6c8"/></g></svg>`;
}
