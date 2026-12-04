import * as THREE from 'three';
import { softRect } from '../label';
import type { Theme } from '../types';
import { gradientTexture, roundedBox, seeded, shade } from './util';

// Sky Islands: each section is a floating island (a coloured meadow on a rocky base) bobbing gently
// in a pastel sky, items are wooden plank signs, and clouds drift past at different depths.
const decor = new THREE.Group();
const clouds: { group: THREE.Group; speed: number; baseY: number; depth: number }[] = [];

function cloud(rand: () => number): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0.92 });
  const n = 4 + Math.floor(rand() * 4);
  for (let i = 0; i < n; i++) {
    const r = 30 + rand() * 40;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat);
    puff.position.set(i * 40 - n * 20 + rand() * 20, rand() * 20, rand() * 20);
    puff.scale.y = 0.75;
    g.add(puff);
  }
  return g;
}

function woodTexture(w: number, h: number, done: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = done ? '#cdb89a' : '#f0d3a3';
  ctx.fillRect(0, 0, w, h);
  const rand = seeded(Math.floor(w + h * 3));
  for (let i = 0; i < 14; i++) {
    ctx.strokeStyle = `rgba(140,90,40,${0.08 + rand() * 0.1})`;
    ctx.lineWidth = 1 + rand() * 2;
    const y = rand() * h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(w / 3, y + rand() * 6 - 3, (2 * w) / 3, y + rand() * 6 - 3, w, y);
    ctx.stroke();
  }
  // Nail heads at each end.
  ctx.fillStyle = 'rgba(90,70,50,0.6)';
  for (const x of [w - 10]) {
    ctx.beginPath();
    ctx.arc(x, h / 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export const sky: Theme = {
  id: 'sky',
  pageBg: '#9fd3ff',
  setup(scene) {
    scene.background = gradientTexture([
      [0, '#7cc4ff'],
      [0.6, '#bfe3ff'],
      [1, '#ffe4f1'],
    ]);
    scene.add(new THREE.HemisphereLight('#ffffff', '#b6d9a8', 1.6));
    const sunLight = new THREE.DirectionalLight('#fff3d6', 2.2);
    sunLight.position.set(500, 700, 600);
    scene.add(sunLight);
    const rand = seeded(11);
    for (let i = 0; i < 16; i++) {
      const group = cloud(rand);
      const depth = -300 - rand() * 900;
      const baseY = (rand() - 0.5) * 2600;
      group.position.set((rand() - 0.5) * 1600, baseY, depth);
      const s = 0.6 + rand() * 0.8;
      group.scale.setScalar(s);
      decor.add(group);
      clouds.push({ group, speed: 6 + rand() * 14, baseY, depth });
    }
  },
  decor,
  tick(t, dt, cameraY) {
    for (const c of clouds) {
      // Farther clouds drift and scroll more slowly.
      const factor = 1 - Math.min(0.9, -c.depth / 1400);
      let x = c.group.position.x + c.speed * dt * factor;
      if (x > 900) x = -900;
      c.group.position.x = x;
      let y = c.baseY + cameraY * -factor;
      y = ((((y + 1300) % 2600) + 2600) % 2600) - 1300;
      c.group.position.y = y + Math.sin(t * 0.3 + c.baseY) * 6;
    }
  },
  section(w, h, color) {
    const g = new THREE.Group();
    const shadow = softRect(w * 0.8, 40, 30, '#4a6a8a', 0.25);
    shadow.position.set(w * 0.1, -h - 70, -120);
    g.add(shadow);
    // Meadow top in the section's colour, with a darker earth layer and a rocky underside.
    const meadow = roundedBox(w, h, 26, 26, new THREE.MeshStandardMaterial({ color: shade(color, 0.05), roughness: 0.9 }));
    g.add(meadow);
    const earth = roundedBox(w - 8, 30, 40, 14, new THREE.MeshStandardMaterial({ color: '#8b5e3c', roughness: 1 }));
    earth.position.set(4, -h + 12, -6);
    g.add(earth);
    const rock = new THREE.Mesh(
      new THREE.ConeGeometry(w * 0.42, Math.min(90, h * 0.4), 7, 1),
      new THREE.MeshStandardMaterial({ color: '#b9aea4', roughness: 1, flatShading: true }),
    );
    rock.rotation.x = Math.PI;
    rock.scale.z = 0.25;
    rock.position.set(w / 2, -h - Math.min(90, h * 0.4) / 2 + 6, -24);
    g.add(rock);
    return g;
  },
  item(w, h, _color, done) {
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(w, h, 10);
    geo.translate(w / 2, -h / 2, -5);
    const side = new THREE.MeshStandardMaterial({ color: done ? '#a88d6b' : '#c99a5e', roughness: 0.9 });
    const front = new THREE.MeshStandardMaterial({ map: woodTexture(w, h, done), roughness: 0.85 });
    g.add(new THREE.Mesh(geo, [side, side, side, side, front, side]));
    const shadow = softRect(w, h, 6, '#2c4a1a', 0.3);
    shadow.position.set(3, -5, -12);
    g.add(shadow);
    return g;
  },
  check(size, _color, done) {
    const g = new THREE.Group();
    const stone = new THREE.Mesh(
      new THREE.SphereGeometry(size / 2, 20, 14),
      new THREE.MeshStandardMaterial({ color: done ? '#ffd23f' : '#eee7dc', roughness: done ? 0.3 : 0.9, metalness: done ? 0.4 : 0, flatShading: !done }),
    );
    stone.scale.z = 0.5;
    g.add(stone);
    if (done) {
      const star = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? size * 0.16 : size * 0.36;
        const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
        if (i === 0) star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(star), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      mesh.position.z = size * 0.26;
      g.add(mesh);
    }
    return g;
  },
  button(w, h, color, kind) {
    const g = new THREE.Group();
    if (kind === 'signOut' || kind === 'addSection') {
      g.add(roundedBox(w, h, kind === 'addSection' ? 24 : 10, h / 2, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, transparent: true, opacity: 0.85 })));
      return g;
    }
    g.add(roundedBox(w, h, 8, h / 2, new THREE.MeshStandardMaterial({ color: shade(color, kind === 'add' ? -0.12 : 0.1), roughness: 0.8 })));
    return g;
  },
  title: (color) => ({ font: '800 {size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif', size: 22, color: '#ffffff', shadow: shade(color, -0.3) }),
  header: { font: '800 {size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif', size: 25, color: '#ffffff', shadow: 'rgba(40,90,150,0.45)' },
  itemText: { font: '600 {size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif', size: 17, color: '#4a2f17', doneColor: '#8a7660' },
  buttonText: (_color, kind) => ({
    font: '700 {size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif',
    size: kind === 'toggle' || kind === 'signOut' ? 14 : 16,
    color: kind === 'addSection' || kind === 'signOut' ? '#4a7bb0' : '#ffffff',
  }),
  itemZ: 14,
  layout: { sectionGap: 100 },
  spring: { k: 150, damping: 12 },
  idle: (kind, index, t) =>
    kind === 'section' ? { y: Math.sin(t * 0.9 + index * 2.1) * 5, rz: Math.sin(t * 0.6 + index) * 0.004 } : { y: 0, rz: Math.sin(t * 1.3 + index) * 0.006 },
};
