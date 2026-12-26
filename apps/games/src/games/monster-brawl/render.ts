// Blocky Monster Brawl: draws the island, the monsters and the effects with three.js.
import * as THREE from 'three';
import type { Fighter, Game, GameEvent, MonsterDef, PowerKind, Theme } from './game';

// the same colours as the hub's co-op players 1 to 4
export const SLOT_COLORS = ['#ffd23f', '#4fc3f7', '#ff6b9d', '#7ddc6a'];

const THEMES: Record<Theme, { top: string; side: string; bottom: string; sky: string; fog: string; voidColor?: string; voidGlow?: boolean }> = {
  meadow: { top: '#6cc04a', side: '#8a5a32', bottom: '#5e3c20', sky: '#8fd3ff', fog: '#bfe6ff' },
  lava: { top: '#9a8a7e', side: '#5a4038', bottom: '#3a2620', sky: '#2a0c0a', fog: '#4a1a10', voidColor: '#ff5a1a', voidGlow: true },
  ice: { top: '#eaf6ff', side: '#86b8dc', bottom: '#5a8ab8', sky: '#a8cdf0', fog: '#cfe6ff', voidColor: '#2a5a9a' },
};

interface Part {
  root: THREE.Group;
  body: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group | null;
  legR: THREE.Group | null;
  wings: THREE.Object3D[];
  mats: THREE.MeshLambertMaterial[];
  ice: THREE.Mesh;
  shadow: THREE.Mesh;
  ring: THREE.Mesh;
  marker: THREE.Mesh | null;
  squash: number;
  wasGround: boolean;
}

interface Particle {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; max: number; size: number; g: number;
  color: THREE.Color;
}

const MAX_PARTICLES = 500;

export class Renderer {
  r: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  private blocks: THREE.InstancedMesh;
  private parts: Part[] = [];
  private shots: THREE.Mesh[] = [];
  private crates = new Map<number, THREE.Group>();
  private particles: Particle[] = [];
  private pMesh: THREE.InstancedMesh;
  private rings: { mesh: THREE.Mesh; t: number; max: number; r: number }[] = [];
  private camPos = new THREE.Vector3(0, 18, 16);
  private camLook = new THREE.Vector3();
  private shake = 0;
  private time = 0;
  private voidMesh: THREE.Mesh | null = null;
  private tmp = new THREE.Object3D();
  private tmpColor = new THREE.Color();
  private disposables: { dispose(): void }[] = [];

  constructor(canvas: HTMLCanvasElement, private game: Game) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const th = THEMES[game.theme];
    this.scene.background = new THREE.Color(th.sky);
    this.scene.fog = new THREE.Fog(th.fog, 30, 70);

    this.scene.add(new THREE.HemisphereLight(0xffffff, game.theme === 'lava' ? 0x6a2a10 : 0x5a6a7a, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(6, 14, 8);
    this.scene.add(sun);
    if (game.theme === 'lava') {
      const glow = new THREE.PointLight(0xff6a2a, 60, 40, 1.4);
      glow.position.set(0, -10, 0);
      this.scene.add(glow);
    }

    // island blocks: one box shape with a coloured top, drawn many times
    const geo = new THREE.BoxGeometry(1, 1.4, 1);
    geo.translate(0, -0.7, 0);
    const cols: number[] = [];
    const top = new THREE.Color(th.top), side = new THREE.Color(th.side), bottom = new THREE.Color(th.bottom);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const face = Math.floor(i / 4); // +x -x +y -y +z -z
      const y = pos.getY(i);
      const c = face === 2 ? top : face === 3 ? bottom : y > -0.1 ? top.clone().lerp(side, 0.35) : y < -1 ? bottom : side;
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.blocks = new THREE.InstancedMesh(geo, mat, game.blocks.length);
    game.blocks.forEach((b, n) => {
      const v = 0.92 + ((b.i * 7 + b.j * 13) % 5) * 0.03 + ((b.i + b.j) & 1) * 0.04;
      this.blocks.setColorAt(n, this.tmpColor.setRGB(v, v, v));
    });
    this.scene.add(this.blocks);
    this.disposables.push(geo, mat);

    // under the island: a few hanging dirt chunks
    const chunkMat = new THREE.MeshLambertMaterial({ color: th.bottom });
    this.disposables.push(chunkMat);
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * 5.5;
      const h = 1 + Math.random() * 3.5 * (1 - d / 7);
      const g = new THREE.BoxGeometry(1, h, 1);
      this.disposables.push(g);
      const m = new THREE.Mesh(g, chunkMat);
      m.position.set(Math.round(Math.cos(a) * d), -1.4 - h / 2, Math.round(Math.sin(a) * d));
      m.userData.cell = m.position.x + ',' + m.position.z;
      m.userData.baseY = m.position.y;
      this.scene.add(m);
    }

    // the void below
    if (th.voidColor) {
      const vg = new THREE.PlaneGeometry(200, 200);
      const vm = th.voidGlow
        ? new THREE.MeshBasicMaterial({ color: th.voidColor })
        : new THREE.MeshLambertMaterial({ color: th.voidColor });
      this.voidMesh = new THREE.Mesh(vg, vm);
      this.voidMesh.rotation.x = -Math.PI / 2;
      this.voidMesh.position.y = -16;
      this.scene.add(this.voidMesh);
      this.disposables.push(vg, vm);
    } else {
      // fluffy clouds far below
      const cg = new THREE.BoxGeometry(1, 1, 1);
      const cm = new THREE.MeshLambertMaterial({ color: 0xffffff });
      this.disposables.push(cg, cm);
      for (let k = 0; k < 18; k++) {
        const c = new THREE.Mesh(cg, cm);
        const a = Math.random() * Math.PI * 2, d = 12 + Math.random() * 30;
        c.position.set(Math.cos(a) * d, -18 - Math.random() * 10, Math.sin(a) * d - 8);
        c.scale.set(3 + Math.random() * 4, 1 + Math.random(), 2 + Math.random() * 2);
        this.scene.add(c);
      }
    }

    // particles
    const pg = new THREE.BoxGeometry(1, 1, 1);
    const pm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.pMesh = new THREE.InstancedMesh(pg, pm, MAX_PARTICLES);
    this.pMesh.count = 0;
    this.pMesh.frustumCulled = false;
    this.pMesh.setColorAt(0, this.tmpColor.set(0xffffff));
    this.scene.add(this.pMesh);
    this.disposables.push(pg, pm);

    for (const f of game.fighters) this.parts.push(this.buildFighter(f));
    this.updateBlocks();
  }

  resize(w: number, h: number) {
    this.r.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
      }
    });
    for (const d of this.disposables) d.dispose();
    this.r.dispose();
  }

  // ---------- monsters ----------

  private buildFighter(f: Fighter): Part {
    const d = f.def;
    const mats: THREE.MeshLambertMaterial[] = [];
    const matCache = new Map<string, THREE.MeshLambertMaterial>();
    const mat = (color: string, opts: { emissive?: string; opacity?: number } = {}) => {
      const key = color + (opts.emissive ?? '') + (opts.opacity ?? '');
      let m = matCache.get(key);
      if (!m) {
        m = new THREE.MeshLambertMaterial({ color, transparent: opts.opacity !== undefined, opacity: opts.opacity ?? 1 });
        if (opts.emissive) m.emissive.set(opts.emissive);
        m.userData.baseEmissive = m.emissive.clone();
        matCache.set(key, m);
        mats.push(m);
      }
      return m;
    };
    const box = (parent: THREE.Object3D, w: number, h: number, dd: number, color: string, x: number, y: number, z: number, opts?: { emissive?: string; opacity?: number }) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), mat(color, opts));
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    const limb = (parent: THREE.Object3D, x: number, y: number, z: number) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      parent.add(g);
      return g;
    };

    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    let armL: THREE.Group, armR: THREE.Group;
    let legL: THREE.Group | null = null, legR: THREE.Group | null = null;
    const wings: THREE.Object3D[] = [];
    const C = d.color, A = d.accent;
    const eyes = (head: THREE.Object3D, y: number, z: number, gap: number, size: number, white = '#ffffff', pupil = '#111111') => {
      for (const s of [-1, 1]) {
        box(head, size, size, 0.05, white, s * gap, y, z);
        box(head, size * 0.5, size * 0.55, 0.06, pupil, s * gap + s * size * 0.12, y - size * 0.1, z + 0.01);
      }
    };

    switch (d.id) {
      case 'rocko': {
        legL = limb(body, -0.28, 0.45, 0); legR = limb(body, 0.28, 0.45, 0);
        box(legL, 0.36, 0.45, 0.4, '#6e695f', 0, -0.22, 0); box(legR, 0.36, 0.45, 0.4, '#6e695f', 0, -0.22, 0);
        box(body, 1.05, 0.75, 0.75, C, 0, 0.82, 0);
        box(body, 1.1, 0.14, 0.8, A, 0, 1.24, -0.02);
        const head = new THREE.Group(); head.position.set(0, 1.35, 0.12); body.add(head);
        box(head, 0.62, 0.5, 0.55, '#9a9488', 0, 0.1, 0);
        box(head, 0.66, 0.1, 0.6, A, 0, 0.38, 0);
        box(head, 0.12, 0.08, 0.05, '#c8ff6a', -0.15, 0.13, 0.28, { emissive: '#7aff4a' });
        box(head, 0.12, 0.08, 0.05, '#c8ff6a', 0.15, 0.13, 0.28, { emissive: '#7aff4a' });
        box(head, 0.3, 0.05, 0.05, '#3a3630', 0, -0.06, 0.28);
        armL = limb(body, -0.68, 1.05, 0); armR = limb(body, 0.68, 1.05, 0);
        for (const a of [armL, armR]) { box(a, 0.34, 0.8, 0.38, C, 0, -0.35, 0); box(a, 0.4, 0.3, 0.42, '#6e695f', 0, -0.78, 0); }
        break;
      }
      case 'zip': {
        legL = limb(body, -0.15, 0.3, 0); legR = limb(body, 0.15, 0.3, 0);
        box(legL, 0.1, 0.3, 0.1, '#2a2010', 0, -0.15, 0); box(legR, 0.1, 0.3, 0.1, '#2a2010', 0, -0.15, 0);
        box(body, 0.6, 0.5, 0.7, C, 0, 0.55, -0.05);
        box(body, 0.62, 0.1, 0.72, A, 0, 0.5, -0.05); box(body, 0.62, 0.1, 0.72, A, 0, 0.68, -0.05);
        const head = new THREE.Group(); head.position.set(0, 0.98, 0.1); body.add(head);
        box(head, 0.55, 0.45, 0.5, C, 0, 0, 0);
        eyes(head, 0.03, 0.26, 0.13, 0.17);
        for (const s of [-1, 1]) {
          box(head, 0.05, 0.35, 0.05, A, s * 0.15, 0.38, 0);
          box(head, 0.12, 0.12, 0.12, '#fff7a0', s * 0.15, 0.58, 0, { emissive: '#ffe24a' });
        }
        for (const s of [-1, 1]) {
          const w = new THREE.Group(); w.position.set(s * 0.25, 0.85, -0.25); body.add(w);
          box(w, 0.6, 0.04, 0.4, '#e8f8ff', s * 0.3, 0, 0, { opacity: 0.6 });
          w.userData.side = s;
          wings.push(w);
        }
        armL = limb(body, -0.36, 0.7, 0.05); armR = limb(body, 0.36, 0.7, 0.05);
        for (const a of [armL, armR]) box(a, 0.12, 0.35, 0.12, '#2a2010', 0, -0.15, 0);
        break;
      }
      case 'blaze': {
        legL = limb(body, -0.22, 0.4, 0); legR = limb(body, 0.22, 0.4, 0);
        box(legL, 0.26, 0.4, 0.32, C, 0, -0.2, 0.02); box(legR, 0.26, 0.4, 0.32, C, 0, -0.2, 0.02);
        box(body, 0.75, 0.7, 0.7, C, 0, 0.75, 0);
        box(body, 0.5, 0.55, 0.05, A, 0, 0.72, 0.36);
        const head = new THREE.Group(); head.position.set(0, 1.32, 0.05); body.add(head);
        box(head, 0.6, 0.48, 0.55, C, 0, 0, 0);
        box(head, 0.42, 0.26, 0.32, C, 0, -0.08, 0.4);
        box(head, 0.06, 0.06, 0.05, '#3a0a0a', -0.1, -0.02, 0.57); box(head, 0.06, 0.06, 0.05, '#3a0a0a', 0.1, -0.02, 0.57);
        eyes(head, 0.08, 0.28, 0.17, 0.15, '#fff6b0');
        for (const s of [-1, 1]) {
          const h = box(head, 0.1, 0.25, 0.1, '#f6e0b0', s * 0.2, 0.32, -0.1); h.rotation.x = -0.4;
        }
        for (let k = 0; k < 3; k++) box(body, 0.08, 0.14, 0.12, A, 0, 1.15 - k * 0.22, -0.38);
        for (const s of [-1, 1]) {
          const w = new THREE.Group(); w.position.set(s * 0.3, 1.0, -0.35); body.add(w);
          box(w, 0.7, 0.05, 0.4, A, s * 0.35, 0, -0.1);
          w.userData.side = s;
          wings.push(w);
        }
        const tail = new THREE.Group(); tail.position.set(0, 0.5, -0.35); body.add(tail);
        box(tail, 0.24, 0.22, 0.4, C, 0, 0, -0.2); box(tail, 0.16, 0.16, 0.35, C, 0, -0.05, -0.55);
        box(tail, 0.2, 0.2, 0.15, '#ffd23f', 0, -0.05, -0.78, { emissive: '#ff8a1a' });
        armL = limb(body, -0.47, 0.98, 0.05); armR = limb(body, 0.47, 0.98, 0.05);
        for (const a of [armL, armR]) box(a, 0.2, 0.45, 0.22, C, 0, -0.2, 0);
        break;
      }
      case 'frosty': {
        legL = limb(body, -0.25, 0.42, 0); legR = limb(body, 0.25, 0.42, 0);
        box(legL, 0.34, 0.42, 0.38, C, 0, -0.21, 0); box(legR, 0.34, 0.42, 0.38, C, 0, -0.21, 0);
        box(body, 0.95, 0.85, 0.75, C, 0, 0.85, 0);
        box(body, 1.0, 0.18, 0.8, '#ffffff', 0, 1.2, 0);
        const head = new THREE.Group(); head.position.set(0, 1.5, 0.06); body.add(head);
        box(head, 0.7, 0.6, 0.6, C, 0, 0, 0);
        box(head, 0.5, 0.36, 0.05, '#9cc8ec', 0, -0.04, 0.3);
        eyes(head, 0.03, 0.33, 0.12, 0.12, '#ffffff', '#123a6a');
        box(head, 0.22, 0.05, 0.05, '#123a6a', 0, -0.14, 0.33);
        for (const s of [-1, 1]) { const h = box(head, 0.12, 0.3, 0.12, A, s * 0.3, 0.36, 0); h.rotation.z = -s * 0.4; }
        armL = limb(body, -0.62, 1.1, 0); armR = limb(body, 0.62, 1.1, 0);
        for (const a of [armL, armR]) { box(a, 0.3, 0.75, 0.34, C, 0, -0.33, 0); box(a, 0.32, 0.18, 0.36, '#9cc8ec', 0, -0.75, 0); }
        break;
      }
      case 'chomp': {
        legL = limb(body, -0.28, 0.25, 0); legR = limb(body, 0.28, 0.25, 0);
        box(legL, 0.3, 0.25, 0.34, '#3e9a32', 0, -0.12, 0); box(legR, 0.3, 0.25, 0.34, '#3e9a32', 0, -0.12, 0);
        box(body, 1.0, 0.95, 0.9, C, 0, 0.72, 0);
        box(body, 0.78, 0.32, 0.06, '#5a0a1a', 0, 0.55, 0.46);
        box(body, 0.6, 0.1, 0.07, A, 0, 0.45, 0.47);
        for (let k = -2; k <= 2; k++) {
          box(body, 0.1, 0.12, 0.07, '#ffffff', k * 0.15, 0.66, 0.47);
          if (k !== 0) box(body, 0.1, 0.1, 0.07, '#ffffff', k * 0.15 + 0.07 * Math.sign(k), 0.44, 0.47);
        }
        for (const s of [-1, 1]) {
          box(body, 0.08, 0.3, 0.08, C, s * 0.28, 1.32, 0.15);
          const e = new THREE.Group(); e.position.set(s * 0.28, 1.5, 0.15); body.add(e);
          box(e, 0.26, 0.26, 0.26, '#ffffff', 0, 0, 0);
          box(e, 0.12, 0.14, 0.05, '#111111', 0, -0.02, 0.13);
        }
        box(body, 1.02, 0.12, 0.92, '#7ad86a', 0, 1.15, 0);
        armL = limb(body, -0.56, 0.8, 0.05); armR = limb(body, 0.56, 0.8, 0.05);
        for (const a of [armL, armR]) box(a, 0.18, 0.4, 0.2, C, 0, -0.17, 0);
        break;
      }
      case 'pokey': {
        legL = limb(body, -0.2, 0.3, 0); legR = limb(body, 0.2, 0.3, 0);
        for (const l of [legL, legR]) box(l, 0.28, 0.3, 0.32, '#2c7f40', 0, -0.15, 0);
        box(body, 0.8, 1.25, 0.72, C, 0, 0.92, 0);
        for (const s of [-1, 0, 1]) box(body, 0.06, 1.15, 0.04, '#2c7f40', s * 0.26, 0.92, 0.36);
        for (let k = 0; k < 12; k++) {
          const s = k % 2 ? 1 : -1;
          box(body, 0.14, 0.05, 0.05, '#f4ffe0', s * 0.45, 0.45 + Math.floor(k / 2) * 0.18, ((k * 7) % 5 - 2) * 0.12);
        }
        const head = new THREE.Group(); head.position.set(0, 1.18, 0.1); body.add(head);
        eyes(head, 0.02, 0.3, 0.17, 0.17);
        for (const s of [-1, 1]) { const w = box(head, 0.22, 0.05, 0.05, '#1c5a2c', s * 0.17, 0.15, 0.32); w.rotation.z = s * 0.35; }
        box(head, 0.24, 0.05, 0.05, '#1c5a2c', 0, -0.2, 0.3);
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          box(body, 0.2, 0.12, 0.2, A, Math.sin(a) * 0.17, 1.6, Math.cos(a) * 0.17);
        }
        box(body, 0.16, 0.16, 0.16, '#ffe24a', 0, 1.64, 0);
        armL = limb(body, -0.5, 1, 0); armR = limb(body, 0.5, 1, 0);
        for (const [a, s] of [[armL, -1], [armR, 1]] as const) { box(a, 0.3, 0.24, 0.26, C, s * 0.08, -0.05, 0); box(a, 0.24, 0.5, 0.26, C, s * 0.18, 0.2, 0); }
        break;
      }
      case 'gusty': {
        // no legs: it floats
        box(body, 1.05, 0.6, 0.75, C, 0, 0.95, 0);
        box(body, 0.6, 0.45, 0.65, '#b8d2f6', -0.2, 1.35, 0);
        box(body, 0.45, 0.35, 0.55, '#dcebff', 0.28, 1.3, 0.02);
        for (const s of [-1, 1]) box(body, 0.35, 0.42, 0.6, '#b8d2f6', s * 0.58, 0.92, 0);
        const bolt = limb(body, 0, 0.62, 0);
        box(bolt, 0.18, 0.26, 0.1, A, 0.08, -0.05, 0, { emissive: '#c89a00' });
        box(bolt, 0.18, 0.26, 0.1, A, -0.06, -0.25, 0, { emissive: '#c89a00' });
        const head = new THREE.Group(); head.position.set(0, 1.0, 0.1); body.add(head);
        eyes(head, 0.06, 0.29, 0.2, 0.17);
        box(head, 0.18, 0.16, 0.06, '#3a5a9a', 0, -0.15, 0.29);
        armL = limb(body, -0.72, 0.95, 0.05); armR = limb(body, 0.72, 0.95, 0.05);
        for (const a of [armL, armR]) box(a, 0.24, 0.3, 0.26, '#dcebff', 0, -0.15, 0);
        break;
      }
      default: {
        // boo the ghost: no legs, a wavy hem
        box(body, 0.8, 0.95, 0.7, C, 0, 1.0, 0, { opacity: 0.85 });
        for (let k = -1; k <= 1; k++) box(body, 0.24, 0.24, 0.7, C, k * 0.27, 0.42 + (k === 0 ? -0.06 : 0), 0, { opacity: 0.85 });
        box(body, 0.22, 0.3, 0.05, A, -0.17, 1.15, 0.36);
        box(body, 0.22, 0.3, 0.05, A, 0.17, 1.15, 0.36);
        box(body, 0.08, 0.08, 0.06, '#ffffff', -0.13, 1.23, 0.37, { emissive: '#ffffff' });
        box(body, 0.08, 0.08, 0.06, '#ffffff', 0.21, 1.23, 0.37, { emissive: '#ffffff' });
        box(body, 0.18, 0.18, 0.05, A, 0, 0.82, 0.36);
        box(body, 0.82, 0.08, 0.72, '#d8c8ff', 0, 1.48, 0, { opacity: 0.85 });
        armL = limb(body, -0.45, 1.05, 0.05); armR = limb(body, 0.45, 1.05, 0.05);
        for (const a of [armL, armR]) box(a, 0.16, 0.38, 0.18, C, 0, -0.16, 0, { opacity: 0.85 });
        break;
      }
    }

    const ice = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 1.9, 1.3),
      new THREE.MeshLambertMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.45, emissive: '#3a7aaa' }),
    );
    ice.position.y = 0.9;
    ice.visible = false;
    root.add(ice);
    root.scale.setScalar(d.size);
    this.scene.add(root);

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    this.scene.add(shadow);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.7, 28),
      new THREE.MeshBasicMaterial({ color: SLOT_COLORS[f.color], transparent: true, opacity: 0.85, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    this.scene.add(ring);
    let marker: THREE.Mesh | null = null;
    if (f.human) {
      marker = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.4, 4), new THREE.MeshBasicMaterial({ color: SLOT_COLORS[f.color] }));
      marker.rotation.x = Math.PI;
      this.scene.add(marker);
    }
    return { root, body, armL, armR, legL, legR, wings, mats, ice, shadow, ring, marker, squash: 0, wasGround: true };
  }

  // ---------- per frame ----------

  handle(events: GameEvent[]) {
    for (const e of events) {
      switch (e.type) {
        case 'hit': {
          const n = Math.min(26, 6 + Math.floor(e.power));
          this.burst(e.x, e.y, e.z, n, [e.color, '#ffffff', '#ffe066'], 4 + e.power * 0.3, 0.12);
          this.shake = Math.max(this.shake, Math.min(0.6, e.power * 0.025));
          break;
        }
        case 'ko': {
          const f = this.game.fighters[e.idx];
          this.burst(e.x, -6, e.z, 40, [f.def.color, f.def.accent, '#ffffff'], 12, 0.25, -8);
          this.shake = 0.8;
          break;
        }
        case 'shock':
          this.addRing(e.x, e.z, e.r, '#ffe7a0');
          this.burst(e.x, 0.1, e.z, 24, ['#a89a88', '#7a6a58', '#d8c8a8'], 6, 0.16);
          this.shake = Math.max(this.shake, 0.5);
          break;
        case 'freeze':
          for (let k = 0; k < 30; k++) {
            const a = e.face + (Math.random() - 0.5) * 1.1, s = 4 + Math.random() * 5;
            this.spawn(e.x, 1, e.z, Math.sin(a) * s, Math.random() * 1.5, Math.cos(a) * s, 0.5, 0.13, Math.random() < 0.5 ? '#ffffff' : '#9cd8ff', 0);
          }
          break;
        case 'spikes':
          this.addRing(e.x, e.z, 2.7, '#9cf07a');
          for (let k = 0; k < 36; k++) {
            const a = (k / 36) * Math.PI * 2, s = 8 + Math.random() * 3;
            this.spawn(e.x, e.y + 0.4 + Math.random(), e.z, Math.sin(a) * s, Math.random() * 1.5, Math.cos(a) * s, 0.35, 0.13, k % 3 ? '#e8ffd0' : '#3fae5a', 0);
          }
          break;
        case 'gust':
          for (let k = 0; k < 40; k++) {
            const a = e.face + (Math.random() - 0.5) * 1.2, s = 7 + Math.random() * 7;
            this.spawn(e.x, e.y + 0.4 + Math.random(), e.z, Math.sin(a) * s, Math.random(), Math.cos(a) * s, 0.5, 0.16, Math.random() < 0.6 ? '#ffffff' : '#bcd8ff', 0);
          }
          break;
        case 'blink':
          this.burst(e.fromX, 0.9, e.fromZ, 16, ['#b89cff', '#ffffff'], 3, 0.14, 0);
          this.burst(e.x, 0.9, e.z, 16, ['#b89cff', '#3a1a6a'], 3, 0.14, 0);
          break;
        case 'fireboom':
          this.burst(e.x, e.y, e.z, 12, ['#ff8a2a', '#ffd23f', '#e8533a'], 3, 0.14);
          break;
        case 'land': {
          const p = this.parts[e.idx];
          p.squash = 0.25;
          const f = this.game.fighters[e.idx];
          this.burst(f.x, 0.05, f.z, 5, [THEMES[this.game.theme].top], 1.6, 0.09);
          break;
        }
        case 'jump': {
          const f = this.game.fighters[e.idx];
          if (e.air) this.burst(f.x, f.y, f.z, 8, ['#ffffff'], 2, 0.1, 0);
          break;
        }
        case 'pickup': {
          const f = this.game.fighters[e.idx];
          const c = e.kind === 'giant' ? '#b06aff' : e.kind === 'speed' ? '#3ae0ff' : '#ff7ab0';
          this.burst(f.x, 1, f.z, 24, [c, '#ffffff'], 4, 0.13, -2);
          break;
        }
        case 'respawn': {
          const f = this.game.fighters[e.idx];
          this.burst(f.x, f.y, f.z, 18, ['#ffffff', SLOT_COLORS[f.color]], 3, 0.12, 0);
          break;
        }
        case 'crumble':
          break;
      }
    }
  }

  private burst(x: number, y: number, z: number, n: number, colors: string[], speed: number, size: number, g = -18) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, up = Math.random();
      const s = speed * (0.4 + Math.random() * 0.6);
      this.spawn(x, y, z, Math.cos(a) * s * (1 - up * 0.5), up * s + 1, Math.sin(a) * s * (1 - up * 0.5), 0.4 + Math.random() * 0.4, size, colors[k % colors.length], g);
    }
  }

  private spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: string, g: number) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push({ x, y, z, vx, vy, vz, life, max: life, size, g, color: new THREE.Color(color) });
  }

  private addRing(x: number, z: number, r: number, color: string) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1, 40),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.08, z);
    this.scene.add(mesh);
    this.rings.push({ mesh, t: 0, max: 0.4, r });
  }

  private updateBlocks() {
    const g = this.game;
    g.blocks.forEach((b, n) => {
      const o = this.tmp;
      if (b.state === 3) {
        o.position.set(0, -999, 0);
        o.scale.setScalar(0.001);
      } else {
        const shake = b.state === 1 ? Math.sin(this.time * 50 + b.i * 3 + b.j) * 0.06 * (1 - b.t / 3 + 0.4) : 0;
        o.position.set(b.i + shake, b.y + (b.state === 1 ? Math.abs(shake) * 0.5 : 0), b.j - shake);
        o.scale.setScalar(1);
      }
      o.rotation.set(b.state === 2 ? b.y * 0.03 * b.spin : 0, 0, b.state === 2 ? b.y * 0.02 * b.spin : 0);
      o.updateMatrix();
      this.blocks.setMatrixAt(n, o.matrix);
      if (b.state === 1 && Math.floor(this.time * 8) % 2 === 0) this.blocks.setColorAt(n, this.tmpColor.setRGB(1.25, 0.8, 0.7));
      else if (b.state === 1) this.blocks.setColorAt(n, this.tmpColor.setRGB(1, 1, 1));
    });
    this.blocks.instanceMatrix.needsUpdate = true;
    if (this.blocks.instanceColor) this.blocks.instanceColor.needsUpdate = true;
    // hanging dirt chunks fall with their block
    this.scene.children.forEach((c) => {
      if (!c.userData.cell) return;
      const b = g.grid.get(c.userData.cell as string);
      if (!b) return;
      c.position.y = (c.userData.baseY as number) + b.y;
      c.visible = b.state !== 3;
    });
  }

  render(dt: number) {
    this.time += dt;
    const g = this.game;
    this.updateBlocks();

    g.fighters.forEach((f, i) => this.updateFighter(f, this.parts[i], dt));

    // fireballs
    while (this.shots.length < g.shots.length) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffb02a' }));
      this.scene.add(m);
      this.shots.push(m);
    }
    this.shots.forEach((m, k) => {
      const s = g.shots[k];
      m.visible = !!s;
      if (s) {
        m.position.set(s.x, s.y, s.z);
        m.scale.setScalar(1 + Math.sin(this.time * 30) * 0.12);
        if (Math.random() < 0.8) this.spawn(s.x, s.y, s.z, (Math.random() - 0.5) * 1.5, Math.random() * 1.5, (Math.random() - 0.5) * 1.5, 0.3, 0.12, Math.random() < 0.5 ? '#ff6a1a' : '#ffd23f', 0);
      }
    });

    // power-up crates
    const seen = new Set<number>();
    for (const c of g.crates) {
      seen.add(c.id);
      let m = this.crates.get(c.id);
      if (!m) { m = this.buildCrate(c.kind); this.crates.set(c.id, m); this.scene.add(m); }
      m.position.set(c.x, c.y + 0.45 + (c.landed ? Math.sin(this.time * 4 + c.id) * 0.08 : 0), c.z);
      m.rotation.y += dt * 1.5;
      m.visible = c.life > 3 || Math.floor(this.time * 8) % 2 === 0;
    }
    for (const [id, m] of this.crates) {
      if (seen.has(id)) continue;
      this.scene.remove(m);
      m.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
      this.crates.delete(id);
    }

    // shockwave rings
    for (const r of this.rings) {
      r.t += dt;
      const k = r.t / r.max;
      r.mesh.scale.setScalar(0.3 + k * r.r);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
      if (k >= 1) { this.scene.remove(r.mesh); r.mesh.geometry.dispose(); (r.mesh.material as THREE.Material).dispose(); }
    }
    this.rings = this.rings.filter((r) => r.t < r.max);

    // particles
    let n = 0;
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const s = p.size * Math.min(1, (p.life / p.max) * 2);
      this.tmp.position.set(p.x, p.y, p.z);
      this.tmp.rotation.set(p.life * 5, p.life * 3, 0);
      this.tmp.scale.setScalar(s);
      this.tmp.updateMatrix();
      this.pMesh.setMatrixAt(n, this.tmp.matrix);
      this.pMesh.setColorAt(n, p.color);
      n++;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    this.pMesh.count = n;
    this.pMesh.instanceMatrix.needsUpdate = true;
    if (this.pMesh.instanceColor) this.pMesh.instanceColor.needsUpdate = true;

    if (this.voidMesh && g.theme === 'lava') {
      (this.voidMesh.material as THREE.MeshBasicMaterial).color.setHSL(0.04 + Math.sin(this.time * 1.5) * 0.01, 1, 0.5 + Math.sin(this.time * 2) * 0.04);
    }

    this.updateCamera(dt);
    this.r.render(this.scene, this.camera);
  }

  private buildCrate(kind: PowerKind): THREE.Group {
    const g = new THREE.Group();
    const col = kind === 'giant' ? '#9a5aff' : kind === 'speed' ? '#2ac8e8' : '#ff6aa0';
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: 0.25 }));
    g.add(m);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 0.84), new THREE.MeshLambertMaterial({ color: '#ffffff' }));
    g.add(band);
    const icon = new THREE.Mesh(
      kind === 'heal' ? new THREE.BoxGeometry(0.86, 0.5, 0.14) : kind === 'speed' ? new THREE.ConeGeometry(0.2, 0.5, 4) : new THREE.BoxGeometry(0.4, 0.4, 0.86),
      new THREE.MeshLambertMaterial({ color: '#ffffff' }),
    );
    if (kind === 'speed') { icon.rotation.z = -Math.PI / 2; icon.position.y = 0.55; }
    if (kind === 'heal') icon.rotation.y = Math.PI / 2;
    g.add(icon);
    return g;
  }

  private updateFighter(f: Fighter, p: Part, dt: number) {
    const show = !f.dead && !f.out;
    p.root.visible = show && (f.invuln <= 0 || Math.floor(this.time * 12) % 2 === 0);
    p.shadow.visible = p.ring.visible = show && this.game.solidAt(f.x, f.z) && f.y > -0.5;
    if (p.marker) p.marker.visible = show;
    if (!show) return;

    const sc = this.game.scale(f);
    const cur = p.root.scale.x;
    p.root.scale.setScalar(cur + (sc - cur) * Math.min(1, dt * 8));
    const bob = f.def.id === 'boo' || f.def.id === 'gusty' ? 0.15 + Math.sin(this.time * 4) * 0.08 : 0;
    p.root.position.set(f.x, f.y + bob, f.z);
    // turn smoothly toward the facing direction
    let dr = f.face - p.root.rotation.y;
    while (dr > Math.PI) dr -= Math.PI * 2;
    while (dr < -Math.PI) dr += Math.PI * 2;
    p.root.rotation.y += dr * Math.min(1, dt * 18);

    // squash on landing, stretch while jumping
    p.squash = Math.max(0, p.squash - dt);
    const stretch = f.onGround ? 1 - p.squash * 0.8 : 1 + Math.min(0.12, Math.abs(f.vy) * 0.01);
    p.body.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));

    const moving = f.onGround && Math.hypot(f.vx, f.vz) > 0.8;
    const sw = moving ? Math.sin(f.walk) * 0.7 : 0;
    if (p.legL && p.legR) {
      const tuck = f.onGround ? 0 : -0.5;
      p.legL.rotation.x = sw + tuck;
      p.legR.rotation.x = -sw + tuck;
    }
    // punch with the right arm (and both arms for a chomp or slam)
    const punch = f.attackT > 0 ? Math.sin((1 - f.attackT / 0.26) * Math.PI) : 0;
    p.armR.rotation.x = -sw * 0.6 - punch * 1.7;
    p.armL.rotation.x = sw * 0.6 - (f.slam ? 2.8 : 0) - (f.def.special === 'chomp' && f.specialT > 0 ? punch * 1.2 : 0);
    if (f.slam) p.armR.rotation.x = -2.8;
    if (f.hitstun > 0) { p.armL.rotation.z = 0.9; p.armR.rotation.z = -0.9; }
    else { p.armL.rotation.z = 0; p.armR.rotation.z = 0; }
    for (const w of p.wings) w.rotation.z = (w.userData.side as number) * (Math.sin(this.time * (f.def.id === 'zip' ? 40 : 8)) * 0.5 + 0.2);

    const flash = f.flash > 0 ? 1 : f.specialT > 0 && f.def.special === 'dash' ? 0.6 : 0;
    for (const m of p.mats) {
      if (flash) m.emissive.setRGB(flash, flash, flash * (f.def.special === 'dash' ? 0.4 : 1));
      else if (f.giant > 0) m.emissive.setRGB(0.25 + Math.sin(this.time * 6) * 0.1, 0.05, 0.35);
      else if (f.fast > 0) m.emissive.setRGB(0, 0.2 + Math.sin(this.time * 10) * 0.08, 0.28);
      else m.emissive.copy(m.userData.baseEmissive as THREE.Color);
    }
    p.ice.visible = f.frozen > 0;
    if (f.fast > 0 && moving && Math.random() < 0.5) this.spawn(f.x, 0.3, f.z, 0, 0.5, 0, 0.3, 0.1, '#3ae0ff', 0);
    if (f.specialT > 0 && f.def.special === 'dash') this.spawn(f.x, f.y + 0.5, f.z, (Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2, 0.25, 0.14, '#ffe24a', 0);

    const h = Math.max(0, f.y);
    const ss = sc * Math.max(0.3, 1 - h * 0.08);
    p.shadow.position.set(f.x, 0.02, f.z);
    p.shadow.scale.setScalar(ss);
    p.ring.position.set(f.x, 0.03, f.z);
    p.ring.scale.setScalar(ss);
    if (p.marker) p.marker.position.set(f.x, f.y + bob + 2.1 * sc + Math.sin(this.time * 5) * 0.1, f.z);
  }

  private updateCamera(dt: number) {
    const g = this.game;
    const live = g.fighters.filter((f) => !f.dead && !f.out && f.y > -6);
    let cx = 0, cz = 0;
    for (const f of live) { cx += f.x; cz += f.z; }
    if (live.length) { cx /= live.length; cz /= live.length; }
    cx *= 0.5; cz *= 0.5;
    let spread = 0;
    for (const f of live) spread = Math.max(spread, Math.hypot(f.x - cx, f.z - cz));
    const portrait = this.camera.aspect < 0.9;
    let d = Math.max(13, Math.min(24, 11 + spread * 1.2));
    if (portrait) d *= Math.min(1.6, 0.95 / this.camera.aspect);
    const want = new THREE.Vector3(cx, d * 0.8, cz + d * 0.86);
    const k = Math.min(1, dt * 2.5);
    this.camPos.lerp(want, k);
    this.camLook.lerp(new THREE.Vector3(cx, -0.5, cz + (portrait ? d * 0.12 : 0)), k);
    this.shake = Math.max(0, this.shake - dt * 1.8);
    const s = this.shake;
    this.camera.position.set(this.camPos.x + (Math.random() - 0.5) * s, this.camPos.y + (Math.random() - 0.5) * s, this.camPos.z);
    this.camera.lookAt(this.camLook);
  }
}

/** A little blocky face for the menus and the HUD. */
export function portrait(d: MonsterDef): string {
  const C = d.color, A = d.accent;
  const eye = (x: number, y: number, s = 8, w = '#fff', p = '#111') =>
    `<rect x="${x}" y="${y}" width="${s}" height="${s}" fill="${w}"/><rect x="${x + s * 0.35}" y="${y + s * 0.3}" width="${s * 0.5}" height="${s * 0.55}" fill="${p}"/>`;
  let inner = '';
  switch (d.id) {
    case 'rocko':
      inner = `<rect x="8" y="12" width="48" height="44" fill="${C}"/><rect x="6" y="8" width="52" height="10" fill="${A}"/>
        <rect x="18" y="28" width="9" height="6" fill="#c8ff6a"/><rect x="37" y="28" width="9" height="6" fill="#c8ff6a"/><rect x="22" y="44" width="20" height="4" fill="#3a3630"/>
        <rect x="12" y="22" width="5" height="4" fill="#6e695f"/><rect x="46" y="50" width="6" height="4" fill="#6e695f"/>`;
      break;
    case 'zip':
      inner = `<rect x="29" y="2" width="3" height="12" fill="${A}"/><rect x="38" y="2" width="3" height="12" fill="${A}"/>
        <rect x="26" y="0" width="8" height="6" fill="#fff7a0"/><rect x="36" y="0" width="8" height="6" fill="#fff7a0"/>
        <rect x="12" y="14" width="40" height="38" fill="${C}"/>${eye(16, 24, 12)}${eye(36, 24, 12)}
        <rect x="12" y="44" width="40" height="4" fill="${A}"/><rect x="26" y="40" width="12" height="3" fill="${A}"/>`;
      break;
    case 'blaze':
      inner = `<rect x="14" y="4" width="6" height="12" fill="#f6e0b0"/><rect x="44" y="4" width="6" height="12" fill="#f6e0b0"/>
        <rect x="10" y="12" width="44" height="34" fill="${C}"/><rect x="18" y="38" width="28" height="18" fill="${C}"/>
        <rect x="24" y="42" width="4" height="4" fill="#3a0a0a"/><rect x="36" y="42" width="4" height="4" fill="#3a0a0a"/>${eye(16, 20, 10, '#fff6b0')}${eye(38, 20, 10, '#fff6b0')}
        <rect x="22" y="52" width="20" height="4" fill="${A}"/>`;
      break;
    case 'frosty':
      inner = `<rect x="6" y="6" width="8" height="14" fill="${A}"/><rect x="50" y="6" width="8" height="14" fill="${A}"/>
        <rect x="8" y="12" width="48" height="44" fill="${C}"/><rect x="16" y="24" width="32" height="24" fill="#9cc8ec"/>
        ${eye(20, 28, 8, '#fff', '#123a6a')}${eye(36, 28, 8, '#fff', '#123a6a')}<rect x="26" y="42" width="12" height="3" fill="#123a6a"/>`;
      break;
    case 'chomp':
      inner = `<rect x="14" y="0" width="12" height="12" fill="#fff"/><rect x="38" y="0" width="12" height="12" fill="#fff"/>
        <rect x="18" y="4" width="5" height="6" fill="#111"/><rect x="42" y="4" width="5" height="6" fill="#111"/>
        <rect x="18" y="12" width="4" height="6" fill="${C}"/><rect x="42" y="12" width="4" height="6" fill="${C}"/>
        <rect x="6" y="16" width="52" height="42" fill="${C}"/><rect x="12" y="32" width="40" height="18" fill="#5a0a1a"/>
        <rect x="16" y="32" width="5" height="6" fill="#fff"/><rect x="25" y="32" width="5" height="6" fill="#fff"/><rect x="34" y="32" width="5" height="6" fill="#fff"/><rect x="43" y="32" width="5" height="6" fill="#fff"/>
        <rect x="20" y="44" width="24" height="5" fill="${A}"/>`;
      break;
    case 'pokey':
      inner = `<rect x="4" y="24" width="8" height="18" fill="${C}"/><rect x="52" y="20" width="8" height="20" fill="${C}"/>
        <rect x="12" y="10" width="40" height="48" fill="${C}"/><rect x="22" y="2" width="20" height="9" fill="${A}"/><rect x="29" y="4" width="6" height="5" fill="#ffe24a"/>
        <rect x="8" y="16" width="5" height="3" fill="#f4ffe0"/><rect x="51" y="46" width="5" height="3" fill="#f4ffe0"/><rect x="8" y="50" width="5" height="3" fill="#f4ffe0"/>
        ${eye(18, 24, 11)}${eye(35, 24, 11)}<rect x="17" y="20" width="12" height="3" fill="#1c5a2c"/><rect x="35" y="20" width="12" height="3" fill="#1c5a2c"/><rect x="24" y="44" width="16" height="4" fill="#1c5a2c"/>`;
      break;
    case 'gusty':
      inner = `<rect x="12" y="8" width="24" height="16" fill="#b8d2f6"/><rect x="34" y="12" width="18" height="12" fill="#dcebff"/>
        <rect x="6" y="20" width="52" height="26" fill="${C}"/><rect x="2" y="26" width="8" height="14" fill="#b8d2f6"/><rect x="54" y="26" width="8" height="14" fill="#b8d2f6"/>
        ${eye(16, 25, 11)}${eye(37, 25, 11)}<rect x="28" y="37" width="8" height="7" fill="#3a5a9a"/>
        <rect x="32" y="46" width="8" height="6" fill="${A}"/><rect x="26" y="51" width="8" height="8" fill="${A}"/>`;
      break;
    default:
      inner = `<rect x="10" y="8" width="44" height="44" fill="${C}" opacity=".9"/><rect x="10" y="50" width="12" height="8" fill="${C}" opacity=".9"/><rect x="26" y="52" width="12" height="6" fill="${C}" opacity=".9"/><rect x="42" y="50" width="12" height="8" fill="${C}" opacity=".9"/>
        <rect x="18" y="20" width="10" height="14" fill="${A}"/><rect x="36" y="20" width="10" height="14" fill="${A}"/><rect x="20" y="22" width="4" height="4" fill="#fff"/><rect x="38" y="22" width="4" height="4" fill="#fff"/>
        <rect x="27" y="38" width="10" height="9" fill="${A}"/>`;
  }
  return `<svg viewBox="0 0 64 60" aria-hidden="true" shape-rendering="crispEdges">${inner}</svg>`;
}
