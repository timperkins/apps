import * as THREE from 'three';
import { softRect } from '../label';
import type { Theme } from '../types';
import { roundedBox, roundedPlane, shade } from './util';

// Neon Night: dark glass panels with glowing edges floating over a moving synthwave grid, with a
// sunset sun on the horizon. Glows are additive soft planes, so no post-processing is needed.
const decor = new THREE.Group();
let grid: THREE.GridHelper;
let sun: THREE.Mesh;

function glowEdge(w: number, h: number, color: string, r: number, width = 2.5): THREE.Group {
  const g = new THREE.Group();
  const outer = roundedPlane(w, h, r, new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  const inner = roundedPlane(w - width * 2, h - width * 2, Math.max(1, r - width), new THREE.MeshBasicMaterial({ color: '#0b0920' }));
  inner.position.set(width, -width, 0.3);
  g.add(outer, inner);
  return g;
}

export const neon: Theme = {
  id: 'neon',
  pageBg: '#0b0920',
  setup(scene) {
    scene.background = new THREE.Color('#0b0920');
    scene.add(new THREE.AmbientLight('#8a7dff', 0.6));
    const key = new THREE.PointLight('#ff4fd8', 2, 0, 0);
    key.position.set(-300, 200, 600);
    decor.add(key);

    grid = new THREE.GridHelper(4000, 80, '#ff2fd0', '#5a2bff');
    grid.rotation.x = Math.PI / 2.6;
    grid.position.set(0, -500, -900);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.55;
    decor.add(grid);

    const sunCanvas = document.createElement('canvas');
    sunCanvas.width = sunCanvas.height = 256;
    const ctx = sunCanvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#ffe066');
    grad.addColorStop(1, '#ff3fa4');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(128, 128, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 7; i++) ctx.fillRect(0, 150 + i * 15, 256, 3 + i * 1.2);
    const tex = new THREE.CanvasTexture(sunCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    sun = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
    sun.position.set(0, 120, -1500);
    decor.add(sun);
    const haze = softRect(900, 300, 90, '#ff3fa4', 0.35, true);
    haze.position.set(-450, -120, -1450);
    decor.add(haze);
  },
  decor,
  tick(t, _dt, cameraY) {
    // The grid rolls towards you; the sun sinks a little as you scroll down.
    grid.position.z = -900 + ((t * 40) % 50);
    sun.position.y = 120 + Math.max(-260, cameraY * 0.05);
  },
  section(w, h, color) {
    const g = new THREE.Group();
    const glow = softRect(w, h, 26, color, 0.55, true);
    glow.position.z = -20;
    g.add(glow);
    const edge = glowEdge(w, h, color, 18, 3);
    g.add(edge);
    const glass = roundedBox(w - 6, h - 6, 4, 15, new THREE.MeshPhysicalMaterial({ color: '#16123a', roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.55 }));
    glass.position.set(3, -3, 1);
    g.add(glass);
    return g;
  },
  item(w, h, color, done) {
    const g = new THREE.Group();
    const c = done ? '#4a4670' : shade(color, 0.15);
    g.add(glowEdge(w, h, c, h / 2, 1.8));
    if (!done) {
      const glow = softRect(w, h, 10, color, 0.25, true);
      glow.position.z = -4;
      g.add(glow);
    }
    return g;
  },
  check(size, color, done) {
    const g = new THREE.Group();
    const c = done ? '#39ff9c' : shade(color, 0.2);
    const ring = new THREE.Mesh(new THREE.RingGeometry(size / 2 - 2.5, size / 2, 32), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
    g.add(ring);
    if (done) {
      const dot = new THREE.Mesh(new THREE.CircleGeometry(size / 2 - 6, 32), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
      g.add(dot);
      const glow = softRect(size, size, 8, c, 0.8, true);
      glow.position.set(-size / 2, size / 2, -1);
      g.add(glow);
    }
    return g;
  },
  button(w, h, color, kind) {
    const g = new THREE.Group();
    const c = kind === 'addSection' || kind === 'signOut' ? '#8f7bff' : shade(color, kind === 'add' ? -0.05 : 0.1);
    g.add(glowEdge(w, h, c, h / 2, kind === 'add' ? 1.5 : 2));
    return g;
  },
  title: (color) => ({ font: '800 {size}px "Avenir Next", "Futura", system-ui, sans-serif', size: 22, color: shade(color, 0.25), shadow: color }),
  header: { font: '800 {size}px "Avenir Next", "Futura", system-ui, sans-serif', size: 24, color: '#ffd1f4', shadow: '#ff2fd0' },
  itemText: { font: '600 {size}px "Avenir Next", system-ui, sans-serif', size: 17, color: '#f2efff', doneColor: '#77739b' },
  buttonText: (color, kind) => ({
    font: '700 {size}px "Avenir Next", system-ui, sans-serif',
    size: kind === 'toggle' || kind === 'signOut' ? 14 : 16,
    color: kind === 'addSection' || kind === 'signOut' ? '#c9bfff' : shade(color, 0.3),
  }),
  itemZ: 10,
  spring: { k: 220, damping: 16 },
  idle: (kind, index, t) => (kind === 'section' ? { y: Math.sin(t * 0.8 + index * 1.7) * 3, rz: 0 } : { y: 0, rz: 0 }),
};
