import * as THREE from 'three';
import { softRect } from '../label';
import type { Theme } from '../types';
import { seeded, shade } from './util';

// Paper Desk: sections are coloured cardstock pinned to a warm wooden desk with washi tape, items
// are lined notebook strips, and checkboxes are hand-drawn boxes ticked in pen.
const decor = new THREE.Group();
let desk: THREE.Mesh;

function woodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#b07a4f';
  ctx.fillRect(0, 0, 512, 1024);
  const rand = seeded(3);
  for (let i = 0; i < 260; i++) {
    const x = rand() * 512;
    ctx.strokeStyle = `rgba(${rand() < 0.5 ? '90,50,25' : '210,160,110'},${0.08 + rand() * 0.12})`;
    ctx.lineWidth = 1 + rand() * 4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= 1024; y += 32) ctx.lineTo(x + Math.sin(y / 90 + i) * 6 + rand() * 2, y);
    ctx.stroke();
  }
  // Plank seams.
  ctx.fillStyle = 'rgba(60,30,15,0.35)';
  for (const x of [0, 170, 341]) ctx.fillRect(x, 0, 3, 1024);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function paperTexture(color: string, lined: boolean, w: number, h: number): THREE.CanvasTexture {
  const scale = 1.5;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  const rand = seeded(Math.floor(w * 7 + h));
  for (let i = 0; i < (w * h) / 60; i++) {
    ctx.fillStyle = `rgba(0,0,0,${rand() * 0.035})`;
    ctx.fillRect(rand() * w, rand() * h, 1.5, 1.5);
  }
  if (lined) {
    ctx.strokeStyle = 'rgba(80,130,200,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h - 9);
    ctx.lineTo(w, h - 9);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220,80,80,0.45)';
    ctx.beginPath();
    ctx.moveTo(50, 0);
    ctx.lineTo(50, h);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function sheet(w: number, h: number, map: THREE.Texture, depth = 1.5): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, depth);
  geo.translate(w / 2, -h / 2, -depth / 2);
  const side = new THREE.MeshStandardMaterial({ color: '#e9e2d4', roughness: 1 });
  const front = new THREE.MeshStandardMaterial({ map, roughness: 0.95 });
  return new THREE.Mesh(geo, [side, side, side, side, front, side]);
}

function tape(w: number, color: string): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, 26);
  const mat = new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.75, roughness: 0.6 });
  const mesh = new THREE.Mesh(geo, mat);
  return mesh;
}

export const paper: Theme = {
  id: 'paper',
  pageBg: '#a8724a',
  setup(scene) {
    scene.background = new THREE.Color('#8a5a38');
    scene.add(new THREE.AmbientLight('#fff4e6', 1.4));
    const lamp = new THREE.DirectionalLight('#fff1d6', 1.8);
    lamp.position.set(400, 500, 900);
    scene.add(lamp);
    const map = woodTexture();
    map.repeat.set(2, 2);
    desk = new THREE.Mesh(new THREE.PlaneGeometry(3000, 6000), new THREE.MeshStandardMaterial({ map, roughness: 0.8 }));
    desk.position.z = -60;
    decor.add(desk);
  },
  decor,
  tick(_t, _dt, cameraY) {
    // The desk scrolls with the page: shift its texture opposite to the decor following the camera.
    const map = (desk.material as THREE.MeshStandardMaterial).map!;
    map.offset.y = cameraY / 3000;
  },
  section(w, h, color, index) {
    const g = new THREE.Group();
    const shadow = softRect(w, h, 16, '#2a1407', 0.45);
    shadow.position.set(6, -10, -30);
    g.add(shadow);
    g.add(sheet(w, h, paperTexture(shade(color, 0.08), false, w, h), 2));
    const t = tape(110, index % 2 ? '#f6e27a' : '#9fd8e8');
    t.position.set(w / 2, 4, 2);
    t.rotation.z = index % 2 ? 0.05 : -0.06;
    g.add(t);
    return g;
  },
  item(w, h, _color, done) {
    const g = new THREE.Group();
    const shadow = softRect(w, h, 5, '#000', 0.25);
    shadow.position.set(2, -3, -6);
    g.add(shadow);
    g.add(sheet(w, h, paperTexture(done ? '#f1ece0' : '#fffdf6', true, w, h), 1));
    return g;
  },
  check(size, _color, done) {
    const g = new THREE.Group();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.strokeStyle = '#30343b';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(18, 20);
    ctx.lineTo(76, 17);
    ctx.lineTo(79, 77);
    ctx.lineTo(20, 79);
    ctx.closePath();
    ctx.stroke();
    if (done) {
      ctx.strokeStyle = '#1f5fd1';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(22, 50);
      ctx.lineTo(42, 72);
      ctx.lineTo(88, 8);
      ctx.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(size + 4, size + 4),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
    );
    mesh.renderOrder = 11;
    g.add(mesh);
    return g;
  },
  button(w, h, color, kind) {
    const g = new THREE.Group();
    if (kind === 'signOut') {
      g.add(sheet(w, h, paperTexture('#fffdf6', false, w, h), 1));
      return g;
    }
    if (kind === 'addSection') {
      const shadow = softRect(w, h, 10, '#2a1407', 0.35);
      shadow.position.set(4, -6, -20);
      g.add(shadow);
      g.add(sheet(w, h, paperTexture('#f4ead2', false, w, h), 2));
      return g;
    }
    g.add(sheet(w, h, paperTexture(kind === 'add' ? shade(color, 0.22) : shade(color, -0.06), false, w, h), 1));
    return g;
  },
  title: (color) => ({ font: '700 {size}px "Marker Felt", "Chalkboard SE", "Comic Sans MS", cursive', size: 24, color: shade(color, -0.42) }),
  header: { font: '700 {size}px "Marker Felt", "Chalkboard SE", "Comic Sans MS", cursive', size: 26, color: '#fff4e2', shadow: 'rgba(0,0,0,0.35)' },
  itemText: { font: '{size}px "Noteworthy", "Bradley Hand", "Segoe Print", cursive', size: 18, color: '#23272e', doneColor: '#8d8a84' },
  buttonText: (color, kind) => ({
    font: '700 {size}px "Noteworthy", "Bradley Hand", "Segoe Print", cursive',
    size: kind === 'toggle' || kind === 'signOut' ? 14 : 17,
    color: kind === 'addSection' || kind === 'signOut' ? '#6b4a33' : shade(color, -0.45),
  }),
  itemZ: 4,
  spring: { k: 180, damping: 18 },
  sectionTilt: (index) => [-0.012, 0.01, -0.006, 0.014, -0.01][index % 5],
  idle: (kind, index) => (kind === 'item' ? { y: 0, rz: [0.004, -0.005, 0.003, -0.002][index % 4] } : { y: 0, rz: 0 }),
};
