import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { softRect } from '../label';
import type { Theme } from '../types';
import { gradientTexture, roundedBox, seeded, shade } from './util';

// Toy Box: chunky glossy plastic slabs and pills on a candy-coloured backdrop, with bouncy springs
// and floating toy shapes drifting behind.
const decor = new THREE.Group();
const floaters: { mesh: THREE.Mesh; speed: number; spin: THREE.Vector3; baseY: number }[] = [];

const plastic = (color: string) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.15 });

export const toy: Theme = {
  id: 'toy',
  pageBg: '#ffe9d6',
  setup(scene, renderer) {
    scene.background = gradientTexture([
      [0, '#ffd9e8'],
      [0.5, '#ffe9d6'],
      [1, '#d8ecff'],
    ]);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.add(new THREE.HemisphereLight('#ffffff', '#ffd2b0', 1.2));
    const sun = new THREE.DirectionalLight('#ffffff', 1.6);
    sun.position.set(-300, 600, 900);
    scene.add(sun);

    const rand = seeded(7);
    const shapes = [
      new THREE.SphereGeometry(18, 24, 16),
      new THREE.TorusGeometry(16, 7, 16, 32),
      new THREE.BoxGeometry(26, 26, 26),
      new THREE.ConeGeometry(16, 30, 24),
    ];
    const colors = ['#ff7aa2', '#ffc94d', '#6ed3a8', '#7aa8ff', '#b388ff', '#ff9a5c'];
    for (let i = 0; i < 26; i++) {
      const mesh = new THREE.Mesh(shapes[i % shapes.length], plastic(colors[i % colors.length]));
      const baseY = (rand() - 0.5) * 2400;
      mesh.position.set((rand() - 0.5) * 1400, baseY, -500 - rand() * 600);
      mesh.rotation.set(rand() * 6, rand() * 6, rand() * 6);
      decor.add(mesh);
      floaters.push({ mesh, speed: 0.3 + rand() * 0.6, spin: new THREE.Vector3(rand(), rand(), rand()).multiplyScalar(0.6), baseY });
    }
  },
  decor,
  tick(t, dt, cameraY) {
    for (const f of floaters) {
      f.mesh.rotation.x += f.spin.x * dt;
      f.mesh.rotation.y += f.spin.y * dt;
      // Parallax: decorations drift slower than the page and wrap around.
      let y = f.baseY + cameraY * -0.6 + Math.sin(t * f.speed) * 20;
      y = ((((y + 1200) % 2400) + 2400) % 2400) - 1200;
      f.mesh.position.y = y;
    }
  },
  section(w, h, color) {
    const g = new THREE.Group();
    const shadow = softRect(w - 10, h - 10, 22, '#7a3b1f', 0.28);
    shadow.position.set(8, -18, -40);
    g.add(shadow);
    g.add(roundedBox(w, h, 34, 22, plastic(color)));
    return g;
  },
  item(w, h, color, done) {
    const g = new THREE.Group();
    const shadow = softRect(w - 6, h - 6, 8, shade(color, -0.35), 0.45);
    shadow.position.set(4, -6, -15);
    g.add(shadow);
    g.add(roundedBox(w, h, 14, h / 2, plastic(done ? '#ece7e1' : '#ffffff')));
    if (done) g.position.z = -6;
    return g;
  },
  check(size, color, done) {
    const g = new THREE.Group();
    const mat = plastic(done ? '#3ccf6e' : shade(color, 0.32));
    const geo = new THREE.CylinderGeometry(size / 2, size / 2, done ? 6 : 12, 32);
    geo.rotateX(Math.PI / 2);
    const button = new THREE.Mesh(geo, mat);
    button.position.z = done ? 0 : 4;
    g.add(button);
    if (done) {
      const tick = new THREE.Mesh(
        new THREE.TorusGeometry(size * 0.28, 2.4, 8, 16, Math.PI * 0.6),
        new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      );
      tick.rotation.z = Math.PI * 1.05;
      tick.position.set(0, 1, 5);
      g.add(tick);
    }
    return g;
  },
  button(w, h, color, kind) {
    const g = new THREE.Group();
    if (kind === 'signOut') {
      g.add(roundedBox(w, h, 10, h / 2, plastic('#ffffff')));
      return g;
    }
    if (kind === 'addSection') {
      const shadow = softRect(w - 10, h - 6, 14, '#a0603c', 0.22);
      shadow.position.set(6, -10, -24);
      g.add(shadow);
      g.add(roundedBox(w, h, 22, h / 2, plastic('#fff6ee')));
      return g;
    }
    const base = kind === 'add' ? shade(color, -0.1) : shade(color, 0.12);
    g.add(roundedBox(w, h, kind === 'add' ? 8 : 10, h / 2, plastic(base)));
    return g;
  },
  title: () => ({ font: '800 {size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif', size: 22, color: '#ffffff', shadow: 'rgba(0,0,0,0.25)' }),
  header: { font: '800 {size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif', size: 24, color: '#5b3a4a' },
  itemText: { font: '600 {size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif', size: 17, color: '#2d2a32', doneColor: '#9a949c' },
  buttonText: (_color, kind) => ({
    font: '700 {size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif',
    size: kind === 'toggle' || kind === 'signOut' ? 14 : 16,
    color: kind === 'addSection' || kind === 'signOut' ? '#8a6a5c' : '#ffffff',
  }),
  itemZ: 20,
  spring: { k: 260, damping: 11 },
  idle: (kind, index, t) => (kind === 'section' ? { y: Math.sin(t * 1.2 + index) * 2, rz: 0 } : { y: 0, rz: 0 }),
};
