// Mine's 3D models, all built in code: the things you hold (pickaxes, swords, the bow, blocks, TNT, apples, the
// soda with its straw, the bag of chips and the TV remote), the lobby's portals, and the knocked-out room's
// furniture (vending machine, computer, TV, couch, coffee table).
import * as THREE from 'three';
import { BLOCKS, ITEMS, B } from './data';
import { HELD } from './sim';

const lam = new Map<string, THREE.MeshLambertMaterial>();
export function mat(color: string, extra: THREE.MeshLambertMaterialParameters = {}) {
  const key = color + JSON.stringify(extra);
  let m = lam.get(key);
  if (!m) { m = new THREE.MeshLambertMaterial({ color, ...extra }); lam.set(key, m); }
  return m;
}
function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z);
  return o;
}
function cyl(rt: number, rb: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 14) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  o.position.set(x, y, z);
  return o;
}
export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, pixel = false) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (pixel) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; }
  return t;
}

const TIER_COLORS = ['#a0703a', '#8b8f96', '#e2e2e2', '#ffd23a', '#5fe8e0', '#e0244a'];
const HANDLE = '#6b4a2a';

// ---------- things you hold (built pointing up +y, with the grip at the origin) ----------
function pickaxe(tier: number) {
  const g = new THREE.Group();
  const c = mat(TIER_COLORS[tier]);
  g.add(box(0.05, 0.62, 0.05, mat(HANDLE), 0, 0.2, 0));
  const head = new THREE.Group();
  head.position.y = 0.5;
  for (const s of [-1, 1]) {
    const arm = box(0.28, 0.07, 0.06, c, s * 0.13, -0.02, 0);
    arm.rotation.z = s * -0.3;
    head.add(arm);
  }
  head.add(box(0.09, 0.1, 0.08, c));
  if (tier === 5) head.add(cyl(0.03, 0.06, 0.2, mat('#ffcf40'), 0, 0.12, 0));
  g.add(head);
  return g;
}
function sword(tier: number) {
  const g = new THREE.Group();
  g.add(box(0.05, 0.18, 0.05, mat(HANDLE), 0, 0.02, 0));
  g.add(box(0.2, 0.04, 0.06, mat('#5a4a3a'), 0, 0.12, 0));
  const blade = box(0.07, 0.6, 0.02, mat(TIER_COLORS[tier], { emissive: tier >= 4 ? TIER_COLORS[tier] : '#000', emissiveIntensity: 0.25 }), 0, 0.44, 0);
  g.add(blade);
  g.add(box(0.045, 0.06, 0.018, mat(TIER_COLORS[tier]), 0, 0.77, 0));
  return g;
}
function bow() {
  const g = new THREE.Group();
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.022, 6, 18, Math.PI * 0.9), mat('#8a5a2a'));
  arc.rotation.z = Math.PI / 2 + Math.PI * 0.05;
  arc.position.x = -0.18;
  g.add(arc);
  const str = box(0.006, 0.74, 0.006, mat('#eeeeee'), -0.18 + 0.03, 0, 0);
  g.add(str);
  g.position.y = 0.2;
  const outer = new THREE.Group();
  outer.add(g);
  return outer;
}
function blockCube(b: number) {
  const g = new THREE.Group();
  const c = BLOCKS[b]?.color ?? '#888';
  g.add(box(0.26, 0.26, 0.26, mat(c), 0, 0.16, 0));
  if (b === B.tnt) g.add(box(0.27, 0.08, 0.27, mat('#f4f0e8'), 0, 0.16, 0));
  return g;
}
function apple(gold = false) {
  const g = new THREE.Group();
  const s = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), mat(gold ? '#ffd23a' : '#d8282c', gold ? { emissive: '#7a5a00', emissiveIntensity: 0.3 } : {}));
  s.position.y = 0.12; s.scale.y = 0.9;
  g.add(s);
  g.add(box(0.015, 0.06, 0.015, mat('#5a3a1a'), 0, 0.25, 0));
  const leaf = box(0.06, 0.012, 0.03, mat('#3f8f2c'), 0.035, 0.25, 0);
  leaf.rotation.z = 0.4;
  g.add(leaf);
  return g;
}

const labelSoda = () => canvasTex(128, 64, (c) => {
  c.fillStyle = '#d61f2c'; c.fillRect(0, 0, 128, 64);
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, 40); c.bezierCurveTo(40, 20, 80, 60, 128, 30); c.lineTo(128, 42); c.bezierCurveTo(80, 70, 40, 32, 0, 52); c.fill();
  c.font = 'bold 22px sans-serif'; c.fillText('FIZZ', 34, 26);
});
const labelChips = () => canvasTex(96, 128, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#ffb21a'); g.addColorStop(1, '#ff7a10');
  c.fillStyle = g; c.fillRect(0, 0, 96, 128);
  c.fillStyle = '#c81a1a'; c.fillRect(0, 22, 96, 30);
  c.fillStyle = '#fff'; c.font = 'bold 22px sans-serif'; c.textAlign = 'center'; c.fillText('CRUNCH', 48, 45);
  c.fillStyle = '#f8d870';
  for (const [x, y] of [[30, 85], [62, 95], [46, 110]]) { c.beginPath(); c.ellipse(x, y, 14, 10, 0.4, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#d0a040'; c.stroke(); }
});
let sodaTex: THREE.Texture | null = null, chipsTex: THREE.Texture | null = null;

export function soda(level = 1) {
  const g = new THREE.Group();
  sodaTex ??= labelSoda();
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.24, 18), [new THREE.MeshLambertMaterial({ map: sodaTex }), mat('#c8ccd0'), mat('#c8ccd0')]);
  can.position.y = 0.12;
  g.add(can);
  const straw = cyl(0.012, 0.012, 0.26, mat('#ffffff'), 0.02, 0.3, 0, 6);
  straw.rotation.z = -0.25;
  g.add(straw);
  const stripe = cyl(0.0125, 0.0125, 0.05, mat('#3c7be0'), 0.035, 0.36, 0, 6);
  stripe.rotation.z = -0.25;
  g.add(stripe);
  g.userData.level = level;
  return g;
}
export function chips() {
  const g = new THREE.Group();
  chipsTex ??= labelChips();
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.07), [mat('#ff8a10'), mat('#ff8a10'), mat('#d8d0c0'), mat('#ff8a10'), new THREE.MeshLambertMaterial({ map: chipsTex }), new THREE.MeshLambertMaterial({ map: chipsTex })]);
  bag.position.y = 0.15;
  g.add(bag);
  g.add(box(0.23, 0.03, 0.04, mat('#d8d0c0'), 0, 0.31, 0));
  return g;
}
export function remote() {
  const g = new THREE.Group();
  g.add(box(0.07, 0.22, 0.03, mat('#1e2126'), 0, 0.11, 0));
  g.add(box(0.025, 0.025, 0.01, mat('#e0443c', { emissive: '#e0443c', emissiveIntensity: 0.4 }), 0, 0.19, 0.018));
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) g.add(box(0.018, 0.014, 0.01, mat('#8a929b'), -0.015 + c * 0.03, 0.13 - r * 0.03, 0.018));
  g.add(box(0.04, 0.02, 0.01, mat('#4f8ff7'), 0, 0.045, 0.018));
  return g;
}

/** What someone holds: an item index from ITEMS, or one of HELD's codes. */
export function heldModel(code: number): THREE.Group | null {
  if (code === HELD.soda) return soda();
  if (code === HELD.chips) return chips();
  if (code === HELD.remote) return remote();
  const it = ITEMS[code];
  if (!it) return null;
  if (it.kind === 'pick') return pickaxe(Number(it.id.slice(4)));
  if (it.kind === 'sword') return sword(Number(it.id.slice(5)));
  if (it.kind === 'bow') return bow();
  if (it.kind === 'food') return apple(it.id === 'gapple');
  if (it.block !== undefined) return blockCube(it.block);
  return null;
}

// ---------- the lobby's portals ----------
export function portalTexture() {
  return canvasTex(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, '#d89aff'); g.addColorStop(0.7, '#7a2ae0'); g.addColorStop(1, '#2a0a5a');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 3;
    for (let i = 0; i < 5; i++) { c.beginPath(); for (let a = 0; a < 6; a += 0.1) { const r = 6 + a * 9; c.lineTo(64 + Math.cos(a + i * 1.25) * r, 64 + Math.sin(a + i * 1.25) * r); } c.stroke(); }
  });
}

export function signSprite(lines: string[], color = '#ffffff', bg = 'rgba(20,10,40,.8)') {
  const t = canvasTex(512, 256, (c) => {
    c.fillStyle = bg; c.beginPath(); c.roundRect(8, 8, 496, 240, 30); c.fill();
    c.strokeStyle = '#b070ff'; c.lineWidth = 6; c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, i) => {
      c.font = i === 0 ? '900 70px system-ui, sans-serif' : '700 46px system-ui, sans-serif';
      c.fillStyle = i === 0 ? color : '#ffe08a';
      c.fillText(l, 256, lines.length === 1 ? 128 : 72 + i * 62);
    });
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true }));
  sp.scale.set(3.2, 1.6, 1);
  return sp;
}

// ---------- the knocked-out room ----------
export interface RoomProps {
  g: THREE.Group;
  /** Things you can click: their userData.act says what. */
  clickables: THREE.Object3D[];
  screen: THREE.Mesh;
  remoteOnTable: THREE.Object3D;
  computerScreen: THREE.Mesh;
  vendLight: THREE.Mesh;
}

export function buildRoom(tv: [number, number, number], couch: [number, number, number], table: [number, number, number], vend: [number, number, number], computer: [number, number, number]): RoomProps {
  const g = new THREE.Group();
  const clickables: THREE.Object3D[] = [];
  const tag = (o: THREE.Object3D, act: string) => { o.traverse((c) => { c.userData.act = act; }); clickables.push(o); return o; };

  // TV on the wall, on a low cabinet
  const tvg = new THREE.Group();
  tvg.position.set(...tv);
  tvg.add(box(4.6, 2.7, 0.14, mat('#15171b')));
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 2.42), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  screen.position.z = 0.075;
  tvg.add(screen);
  tvg.add(box(0.12, 0.05, 0.02, mat('#3cff6a', { emissive: '#3cff6a' }), 2.05, -1.26, 0.08));
  g.add(tag(tvg, 'tv'));
  g.add(box(3.2, 0.7, 0.7, mat('#6b4a2a'), tv[0], 1.35, tv[2] + 0.3));
  g.add(box(3.25, 0.06, 0.75, mat('#8a6438'), tv[0], 1.72, tv[2] + 0.3));

  // the couch, facing the TV
  const cg = new THREE.Group();
  cg.position.set(...couch);
  const fabric = mat('#4a6fa8'), dark = mat('#3a5684');
  cg.add(box(3.4, 0.45, 1.0, dark, 0, 0.25, 0));
  cg.add(box(1.6, 0.18, 0.9, fabric, -0.82, 0.56, -0.02));
  cg.add(box(1.6, 0.18, 0.9, fabric, 0.82, 0.56, -0.02));
  cg.add(box(3.4, 0.8, 0.28, dark, 0, 0.8, 0.42));
  cg.add(box(0.3, 0.65, 1.0, dark, -1.7, 0.55, 0));
  cg.add(box(0.3, 0.65, 1.0, dark, 1.7, 0.55, 0));
  g.add(cg);

  // coffee table with the remote on it
  const tg = new THREE.Group();
  tg.position.set(...table);
  tg.add(box(1.8, 0.08, 0.9, mat('#8a6438'), 0, 0.45, 0));
  for (const [x, z] of [[-0.8, -0.38], [0.8, -0.38], [-0.8, 0.38], [0.8, 0.38]]) tg.add(box(0.07, 0.42, 0.07, mat('#5a3e22'), x, 0.21, z));
  const r = remote();
  r.rotation.x = -Math.PI / 2;
  r.rotation.z = 0.5;
  r.position.set(0.25, 0.5, 0.1);
  r.scale.setScalar(1.6);
  tg.add(r);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 0.6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(0.25, 0.55, 0.1);
  r.add(hit);
  hit.position.set(0, 0.1, 0);
  tag(r, 'remote');
  g.add(tg);

  // the vending machine against the east wall, facing in
  const vg = new THREE.Group();
  vg.position.set(...vend);
  vg.rotation.y = -Math.PI / 2;
  vg.add(box(1.4, 2.3, 0.95, mat('#c8282c'), 0, 1.15, 0));
  vg.add(box(0.92, 1.5, 0.05, new THREE.MeshLambertMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.35 }), -0.18, 1.35, 0.48));
  vg.add(box(0.9, 1.48, 0.02, mat('#1b1e24'), -0.18, 1.35, 0.42));
  const snackColors = ['#d61f2c', '#3c7be0', '#3cb85a', '#ffb21a', '#9a5ae0', '#ff7eb6'];
  for (let row = 0; row < 4; row++) {
    vg.add(box(0.9, 0.025, 0.3, mat('#9aa3ad'), -0.18, 0.72 + row * 0.36, 0.3));
    for (let col = 0; col < 4; col++) {
      const isCan = row < 2;
      const c = snackColors[(row * 4 + col) % snackColors.length];
      const o = isCan ? cyl(0.06, 0.06, 0.2, mat(c), -0.5 + col * 0.21, 0.84 + row * 0.36, 0.3, 10) : box(0.15, 0.22, 0.05, mat(c), -0.5 + col * 0.21, 0.85 + row * 0.36, 0.3);
      vg.add(o);
    }
  }
  // the coin slot and buttons
  vg.add(box(0.34, 1.2, 0.04, mat('#2a2d33'), 0.5, 1.45, 0.48));
  vg.add(box(0.12, 0.05, 0.02, mat('#ffd23a', { emissive: '#ffd23a', emissiveIntensity: 0.5 }), 0.5, 1.8, 0.5));
  for (let i = 0; i < 6; i++) vg.add(box(0.07, 0.05, 0.02, mat('#d8dde2'), 0.44 + (i % 2) * 0.12, 1.6 - Math.floor(i / 2) * 0.1, 0.5));
  vg.add(box(1.0, 0.28, 0.05, mat('#111'), -0.18, 0.3, 0.47));
  const vendLight = box(1.3, 0.3, 0.04, new THREE.MeshBasicMaterial({ map: canvasTex(256, 64, (c) => {
    c.fillStyle = '#ffe08a'; c.fillRect(0, 0, 256, 64);
    c.fillStyle = '#c8282c'; c.font = '900 40px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('SNACKS', 128, 47);
  }) }), 0, 2.15, 0.48);
  vg.add(vendLight);
  g.add(tag(vg, 'vend'));

  // the computer desk against the west wall
  const dg = new THREE.Group();
  dg.position.set(...computer);
  dg.rotation.y = Math.PI / 2;
  dg.add(box(1.8, 0.07, 0.85, mat('#e8e2d6'), 0, 0.85, 0));
  for (const [x, z] of [[-0.85, -0.38], [0.85, -0.38], [-0.85, 0.38], [0.85, 0.38]]) dg.add(box(0.06, 0.84, 0.06, mat('#9aa3ad'), x, 0.42, z));
  dg.add(box(0.95, 0.62, 0.06, mat('#22252b'), 0, 1.36, -0.22));
  dg.add(box(0.08, 0.3, 0.08, mat('#22252b'), 0, 1.0, -0.22));
  const computerScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.54), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  computerScreen.position.set(0, 1.36, -0.187);
  dg.add(computerScreen);
  dg.add(box(0.6, 0.03, 0.2, mat('#d8dde2'), 0, 0.9, 0.12));
  dg.add(box(0.08, 0.03, 0.12, mat('#d8dde2'), 0.45, 0.9, 0.12));
  // chair
  dg.add(box(0.55, 0.08, 0.55, mat('#2c3e66'), 0, 0.5, 0.75));
  dg.add(box(0.55, 0.6, 0.08, mat('#2c3e66'), 0, 0.85, 1.0));
  dg.add(cyl(0.04, 0.04, 0.45, mat('#555'), 0, 0.25, 0.75));
  g.add(tag(dg, 'computer'));

  // a plant in the corner and a rug
  g.add(cyl(0.22, 0.17, 0.4, mat('#b06a32'), 16.2, 1.2, 12.3));
  for (let i = 0; i < 7; i++) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), mat('#3f8f2c'));
    l.position.set(16.2 + Math.cos(i) * 0.18, 1.6 + (i % 3) * 0.15, 12.3 + Math.sin(i) * 0.18);
    l.scale.set(0.8, 1.4, 0.8);
    g.add(l);
  }
  const rug = box(5, 0.02, 4, mat('#e8c66a'), table[0], 1.01, table[2] + 0.8);
  g.add(rug);

  g.traverse((o) => { if (o instanceof THREE.Mesh) o.receiveShadow = true; });
  return { g, clickables, screen, remoteOnTable: r, computerScreen, vendLight };
}

/** The computer's screen: MineOS with who's still in the round. */
export function drawComputer(c: CanvasRenderingContext2D, lines: string[]) {
  c.fillStyle = '#0b2a4a'; c.fillRect(0, 0, 256, 160);
  c.fillStyle = '#1e6fd0'; c.fillRect(0, 0, 256, 20);
  c.fillStyle = '#fff'; c.font = 'bold 13px monospace'; c.fillText('MineOS', 6, 14);
  c.font = '12px monospace';
  lines.slice(0, 9).forEach((l, i) => { c.fillStyle = i === 0 ? '#ffe08a' : '#cfe8ff'; c.fillText(l.slice(0, 34), 8, 38 + i * 14); });
}
