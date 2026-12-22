// The nightly décor picks, built once and shown as the team unlocks them. The target look is a warm,
// 70s-modern living room: wood, orange, teal, brass and big plants.
import * as THREE from 'three';
import type { DecorId } from '../game/decor';
import { mat } from './people';
import { painting } from './textures';
import { cube, part } from './world';

const cyl = new THREE.CylinderGeometry(1, 1, 1, 20);
const sph = new THREE.SphereGeometry(1, 20, 14);
const cone = new THREE.ConeGeometry(1, 1, 20, 1, true);

const ORANGE = '#e8741e';
const TEAL = '#1f6f78';
const BRASS = mat('#c9a040', 0.3, { metalness: 0.7 });

export function buildDecor(): Record<Exclude<DecorId, 'paneling' | 'hardwood' | 'rug'>, THREE.Group> {
  return { sofa: sofa(), chandelier: chandelier(), plants: plants(), art: art(), lamps: lamps(), shelves: shelves() };
}

function sofa() {
  const g = new THREE.Group();
  const fabric = mat(ORANGE, 0.85);
  // Along the left wall, facing into the room.
  const x = 1.0;
  const z = 5.4;
  cube(fabric, 0.75, 0.32, 2.2, x, 0.3, z, g); // seat
  cube(fabric, 0.22, 0.55, 2.2, x - 0.3, 0.6, z, g); // back
  for (const s of [-1, 1]) cube(fabric, 0.75, 0.42, 0.18, x, 0.38, z + s * 1.12, g); // arms
  for (const s of [-0.55, 0.55]) cube(mat('#f7a04a', 0.9), 0.5, 0.1, 1.0, x + 0.05, 0.5, z + s, g); // cushions
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) part(cyl, mat('#4a2c17', 0.5), 0.03, 0.14, 0.03, x + sx * 0.3, 0.07, z + sz * 1.0, g);
  // Pillows and a teal ottoman.
  cube(mat('#f2b134', 0.9), 0.12, 0.3, 0.32, x - 0.15, 0.6, z - 0.7, g).rotation.x = 0.2;
  cube(mat(TEAL, 0.9), 0.12, 0.3, 0.32, x - 0.15, 0.6, z + 0.75, g).rotation.x = -0.2;
  cube(mat(TEAL, 0.7), 0.55, 0.4, 0.55, 2.15, 0.2, z + 1.6, g);
  return g;
}

function chandelier() {
  const g = new THREE.Group();
  const x = 2.6;
  const z = 5.0;
  part(cyl, BRASS, 0.015, 0.6, 0.015, x, 2.4, z, g);
  const glow = new THREE.MeshStandardMaterial({
    color: '#ffd36b',
    emissive: '#ffb02e',
    emissiveIntensity: 1.2,
    side: THREE.DoubleSide,
    roughness: 0.4,
  });
  const rim = new THREE.MeshStandardMaterial({
    color: ORANGE,
    emissive: '#e8741e',
    emissiveIntensity: 0.6,
    side: THREE.DoubleSide,
  });
  // Three tiers of petals, like a big glowing flower.
  [0, 1, 2].forEach((tier) => {
    const y = 2.1 - tier * 0.22;
    const r = 0.42 - tier * 0.08;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + tier * 0.4;
      const petal = part(
        sph,
        tier === 0 ? rim : glow,
        0.16,
        0.05,
        r * 0.55,
        x + Math.cos(a) * r * 0.6,
        y,
        z + Math.sin(a) * r * 0.6,
        g,
      );
      petal.rotation.y = -a + Math.PI / 2;
      petal.rotation.z = 0.5;
      petal.castShadow = false;
    }
  });
  const bulb = part(sph, glow, 0.12, 0.14, 0.12, x, 1.75, z, g);
  bulb.castShadow = false;
  const light = new THREE.PointLight('#ffb347', 9, 8, 1.6);
  light.position.set(x, 1.6, z);
  g.add(light);
  return g;
}

function plant(g: THREE.Group, x: number, z: number, potColor: string, scale = 1) {
  part(cyl, mat(potColor, 0.6), 0.24 * scale, 0.42 * scale, 0.24 * scale, x, 0.21 * scale, z, g);
  part(cyl, mat('#3b2a1a', 1), 0.22 * scale, 0.02, 0.22 * scale, x, 0.42 * scale, z, g);
  const leaf = mat('#3f9b3a', 0.7);
  const leaf2 = mat('#6cc04a', 0.7);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const tilt = 0.5 + (i % 3) * 0.25;
    const len = (0.55 + (i % 4) * 0.12) * scale;
    const stem = new THREE.Group();
    stem.position.set(x, 0.42 * scale, z);
    stem.rotation.set(Math.sin(a) * tilt, a, Math.cos(a) * tilt);
    part(cyl, mat('#2e6b2a', 0.8), 0.012, len, 0.012, 0, len / 2, 0, stem);
    const l = part(sph, i % 2 ? leaf : leaf2, 0.13 * scale, 0.02, 0.32 * scale, 0, len, 0.12 * scale, stem);
    l.rotation.x = -0.5;
    g.add(stem);
  }
}

function plants() {
  const g = new THREE.Group();
  plant(g, 1.0, 8.6, '#c4421a', 1.3);
  plant(g, 12.35, 9.3, '#f2b134', 1.1);
  plant(g, 12.3, 1.0, TEAL, 1.2);
  return g;
}

function art() {
  const g = new THREE.Group();
  const x = 8.4;
  const z = 0.5;
  cube(mat('#2b1b10', 0.5), 1.5, 1.1, 0.06, x, 1.95, z, g); // frame
  const canvas = new THREE.Mesh(
    new THREE.PlaneGeometry(1.36, 0.96),
    new THREE.MeshStandardMaterial({ map: painting(), roughness: 0.8 }),
  );
  canvas.position.set(x, 1.95, z + 0.04);
  g.add(canvas);
  // Brass wall sconces with glowing tulip shades.
  for (const sx of [x - 1.0, x + 1.0]) {
    cube(BRASS, 0.08, 0.16, 0.04, sx, 1.85, z, g);
    const shade = part(
      cone,
      new THREE.MeshStandardMaterial({ color: '#fff2c2', emissive: '#ffcf6b', emissiveIntensity: 1, side: THREE.DoubleSide }),
      0.1,
      0.14,
      0.1,
      sx,
      1.95,
      z + 0.14,
      g,
    );
    shade.rotation.x = Math.PI;
    const l = new THREE.PointLight('#ffcf6b', 2.5, 3, 2);
    l.position.set(sx, 1.9, z + 0.3);
    g.add(l);
  }
  return g;
}

function lamps() {
  const g = new THREE.Group();
  // Red zig-zag floor lamps with stacked glowing shades.
  for (const [x, z] of [
    [12.3, 5.0],
    [5.6, 9.5],
  ]) {
    part(cyl, mat('#2b1b10', 0.5), 0.18, 0.04, 0.18, x, 0.02, z, g);
    const red = mat('#c62828', 0.4);
    cube(red, 0.05, 0.6, 0.05, x, 0.32, z, g);
    const z1 = cube(red, 0.05, 0.4, 0.05, x + 0.1, 0.72, z, g);
    z1.rotation.z = -0.5;
    cube(red, 0.05, 0.6, 0.05, x + 0.2, 1.1, z, g);
    const glow = new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: '#ffd27a', emissiveIntensity: 1.3 });
    for (let i = 0; i < 3; i++)
      part(cyl, glow, 0.07, 0.2, 0.07, x + 0.2 + (i % 2 ? 0.08 : -0.04), 1.45 + i * 0.24, z, g).castShadow = false;
    const l = new THREE.PointLight('#ffc46b', 6, 6, 1.6);
    l.position.set(x + 0.2, 1.6, z);
    g.add(l);
  }
  return g;
}

function shelves() {
  const g = new THREE.Group();
  const wood = mat('#8a5a33', 0.6);
  const x = 0.62;
  const z = 7.9;
  cube(wood, 0.36, 2.2, 1.5, x, 1.1, z, g);
  const books = ['#c4421a', '#1f6f78', '#f2b134', '#5a3a22', '#e8741e', '#9ccc65', '#f3e3c3'];
  for (let shelf = 0; shelf < 4; shelf++) {
    cube(mat('#6d4428', 0.6), 0.38, 0.04, 1.5, x + 0.02, 0.3 + shelf * 0.5, z, g);
    for (let i = 0; i < 7; i++) {
      if ((i + shelf) % 5 === 4) continue;
      const h = 0.26 + ((i * 7 + shelf) % 4) * 0.04;
      cube(
        mat(books[(i + shelf * 2) % books.length], 0.8),
        0.22,
        h,
        0.1,
        x + 0.1,
        0.32 + shelf * 0.5 + h / 2,
        z - 0.6 + i * 0.19,
        g,
      );
    }
  }
  // A trophy and a goldfish bowl, like the reference room.
  part(cyl, BRASS, 0.05, 0.18, 0.05, x + 0.12, 2.15, z - 0.4, g);
  part(sph, BRASS, 0.08, 0.06, 0.08, x + 0.12, 2.28, z - 0.4, g);
  const bowl = part(
    sph,
    new THREE.MeshStandardMaterial({ color: '#bfe9ff', transparent: true, opacity: 0.45, roughness: 0.05 }),
    0.13,
    0.12,
    0.13,
    x + 0.12,
    1.92,
    z + 0.45,
    g,
  );
  bowl.castShadow = false;
  part(sph, mat('#ff8f00', 0.4), 0.04, 0.025, 0.02, x + 0.12, 1.9, z + 0.45, g);
  return g;
}
