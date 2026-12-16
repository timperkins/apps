// Ship Wars drawing with three.js: the sea, the lobby platform and its pads, blocky ships (one InstancedMesh per
// block type per ship, rebuilt when a block breaks), blocky sailors with their item, boats and planes, and effects.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shade, type Character } from '../../hub/character';
import { B, BLOCK_HP, BLOCK_TYPES, BOAT, ITEMS, PADS, PAD_R, PLANE, PLAT, PLAT_Y, SHIP_COLORS, SINK_AT, unkey, type World } from './sim';

export interface Shown {
  id: number; name: string; team: number; me: boolean;
  x: number; y: number; z: number; yaw: number; pitch: number;
  slot: number; mode: number; hp: number; dead: boolean; swing: number; look: Character;
}

const WOOD = [0x8a5a2b, 0x7d5126, 0x94632f];
const BLOCK_COLOR: Record<number, number> = {
  [B.deck]: 0xb07d45, [B.rail]: 0x6b4423, [B.cabin]: 0xa0703c, [B.roof]: 0x5a3a1e, [B.mast]: 0x5e3b1c,
  [B.sail]: 0xf6f1e3, [B.stone]: 0x9aa3ad, [B.trim]: 0x4a2e14, [B.floor]: 0x6e4a26,
};

/** A block's color (hull and flags take the ship's color). */
export function blockColor(t: number, ship: number) {
  if ((t === B.hull || t === B.flag) && ship >= 0) return SHIP_COLORS[ship].hex;
  if (t === B.spawn && ship >= 0) return new THREE.Color(SHIP_COLORS[ship].hex).lerp(new THREE.Color(0xffffff), 0.45).getHex();
  return BLOCK_COLOR[t] ?? WOOD[0];
}

function railGeo() {
  const parts = [
    new THREE.BoxGeometry(0.16, 1, 0.16).translate(0, 0, 0),
    new THREE.BoxGeometry(1, 0.1, 0.1).translate(0, 0.38, 0),
    new THREE.BoxGeometry(0.1, 0.1, 1).translate(0, 0.38, 0),
    new THREE.BoxGeometry(1, 0.08, 0.08).translate(0, -0.05, 0),
    new THREE.BoxGeometry(0.08, 0.08, 1).translate(0, -0.05, 0),
  ];
  return mergeGeometries(parts)!;
}

interface Fx { obj: THREE.Object3D; life: number; max: number; kind: 'boom' | 'shot' | 'bit' | 'ring'; vx?: number; vy?: number; vz?: number }

interface Avatar {
  g: THREE.Group; body: THREE.Mesh; arm: THREE.Group; held: THREE.Group; heldSlot: number;
  boat: THREE.Group; plane: THREE.Group; tag: THREE.Sprite; tagKey: string; team: number;
  swing: number; swingT: number; pos: THREE.Vector3; yaw: number;
}

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(70, 1, 0.1, 600);
  private shipGroups = new Map<number, { g: THREE.Group; v: number; sinking: number }>();
  private platGroup: THREE.Group | null = null;
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private avatars = new Map<number, Avatar>();
  private fx: Fx[] = [];
  private projMeshes: THREE.Mesh[] = [];
  private pads: THREE.Mesh[] = [];
  private water: THREE.Mesh;
  private boxGeo = new THREE.BoxGeometry(1, 1, 1);
  private bitGeo = new THREE.BoxGeometry(0.25, 0.25, 0.25);
  private time = 0;
  private lastWorldMode = -1;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.scene.background = new THREE.Color(0x8fd3ff);
    this.scene.fog = new THREE.Fog(0x8fd3ff, 70, 220);
    this.scene.add(new THREE.HemisphereLight(0xdff3ff, 0x3a6b8a, 1.5));
    const sun = new THREE.DirectionalLight(0xfff4dc, 1.6);
    sun.position.set(40, 80, 25);
    this.scene.add(sun);
    // the sea
    const wg = new THREE.PlaneGeometry(700, 700, 70, 70).rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(wg, this.mat(new THREE.MeshLambertMaterial({ color: 0x2a8fd0, transparent: true, opacity: 0.82 })));
    this.water.position.y = -0.05;
    this.scene.add(this.water);
    this.geos.push(wg);
    // a deep floor so the sea doesn't look see-through
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), this.mat(new THREE.MeshBasicMaterial({ color: 0x0d3f66 })));
    floor.position.y = -6;
    this.scene.add(floor);
    this.buildPlatformDecor();
    this.resize();
  }

  private mat<T extends THREE.Material>(m: T) { this.mats.push(m); return m; }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private label(text: string, color: string, w = 256, h = 64, font = 'bold 40px system-ui', keep = true) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d')!;
    c.font = font;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 8;
    c.strokeStyle = 'rgba(0,0,0,.75)';
    c.strokeText(text, w / 2, h / 2);
    c.fillStyle = color;
    c.fillText(text, w / 2, h / 2);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sm = new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true });
    if (keep) { this.mat(sm); this.textures.push(tex); }
    const sp = new THREE.Sprite(sm);
    sp.scale.set(w / 64, h / 64, 1);
    return sp;
  }

  private buildPlatformDecor() {
    const g = new THREE.Group();
    const pillar = new THREE.CylinderGeometry(0.6, 0.8, 8, 10);
    this.geos.push(pillar);
    const pm = this.mat(new THREE.MeshLambertMaterial({ color: 0x7c858f }));
    for (const [x, z] of [[-PLAT, -PLAT], [PLAT, -PLAT], [-PLAT, PLAT], [PLAT, PLAT], [0, 0]]) {
      const m = new THREE.Mesh(pillar, pm);
      m.position.set(x + 0.5, PLAT_Y - 5, z + 0.5);
      g.add(m);
    }
    const disc = new THREE.CylinderGeometry(PAD_R, PAD_R, 0.12, 28);
    this.geos.push(disc);
    for (const pad of PADS) {
      const m = new THREE.Mesh(disc, this.mat(new THREE.MeshLambertMaterial({ color: 0xffd23f, emissive: 0x332200 })));
      m.position.set(pad.x, PLAT_Y + 0.06, pad.z);
      g.add(m);
      this.pads.push(m);
      const l = this.label(`${pad.mode} SHIPS`, '#ffe066');
      l.position.set(pad.x, PLAT_Y + 1.6, pad.z);
      l.scale.multiplyScalar(0.55);
      g.add(l);
    }
    const sign = this.label('SHIP WARS', '#ffffff', 512, 96, '900 72px system-ui');
    sign.position.set(0, PLAT_Y + 4.2, -PLAT + 0.5);
    sign.scale.multiplyScalar(0.7);
    g.add(sign);
    this.scene.add(g);
  }

  /** Pads glow when a countdown for their mode is running. */
  setPads(mode: number, counting: boolean, lobby: boolean) {
    this.pads.forEach((m, i) => {
      const mat = m.material as THREE.MeshLambertMaterial;
      const on = counting && PADS[i].mode === mode;
      mat.color.setHex(on ? 0x6dff8a : lobby ? 0xffd23f : 0x999999);
      mat.emissive.setHex(on ? 0x114411 : lobby ? 0x332200 : 0x000000);
    });
  }

  // ---------- blocks ----------
  private buildGroup(world: World, ship: number) {
    const lists: number[][] = Array.from({ length: BLOCK_TYPES }, () => []);
    const keys = ship >= 0 ? world.ships[ship].keys : [...world.blocks.keys()].filter((k) => world.blocks.get(k)!.s < 0);
    for (const k of keys) {
      const b = world.blocks.get(k);
      if (b) lists[b.t].push(k);
    }
    const g = new THREE.Group();
    const along = ship >= 0 ? world.ships[ship].alongX : true;
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    for (let t = 1; t < BLOCK_TYPES; t++) {
      const ks = lists[t];
      if (!ks.length) continue;
      let geo: THREE.BufferGeometry = this.boxGeo;
      if (t === B.rail) geo = this.cached('rail', railGeo);
      else if (t === B.spawn) geo = this.cached('spawn', () => new THREE.BoxGeometry(0.85, 0.16, 0.85).translate(0, -0.42, 0));
      else if (t === B.mast) geo = this.cached('mast', () => new THREE.BoxGeometry(0.45, 1, 0.45));
      else if (t === B.sail || t === B.flag) geo = this.cached(along ? 'sailx' : 'sailz', () => (along ? new THREE.BoxGeometry(0.12, 1, 1) : new THREE.BoxGeometry(1, 1, 0.12)));
      const mat = this.cachedMat(t);
      const im = new THREE.InstancedMesh(geo, mat, ks.length);
      ks.forEach((k, i) => {
        const [x, y, z] = unkey(k);
        const b = world.blocks.get(k)!;
        m4.makeTranslation(x + 0.5, y + 0.5, z + 0.5);
        im.setMatrixAt(i, m4);
        col.setHex(blockColor(t, ship));
        if (t === B.deck) col.offsetHSL(0, 0, ((x * 7 + z * 13) % 5) * 0.012 - 0.024);
        const max = BLOCK_HP[t];
        if (max && b.hp < max) col.multiplyScalar(0.45 + 0.55 * (b.hp / max));
        im.setColorAt(i, col);
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      g.add(im);
    }
    return g;
  }

  private geoCache = new Map<string, THREE.BufferGeometry>();
  private cached(name: string, make: () => THREE.BufferGeometry) {
    let g = this.geoCache.get(name);
    if (!g) { g = make(); this.geoCache.set(name, g); this.geos.push(g); }
    return g;
  }
  private matCache = new Map<number, THREE.Material>();
  private cachedMat(t: number) {
    let m = this.matCache.get(t);
    if (!m) {
      m = this.mat(new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: t === B.sail, opacity: t === B.sail ? 0.95 : 1, side: t === B.sail ? THREE.DoubleSide : THREE.FrontSide }));
      this.matCache.set(t, m);
    }
    return m;
  }

  private dropGroup(g: THREE.Group) {
    this.scene.remove(g);
    g.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
  }

  /** Rebuilds the ships whose blocks changed. A ship past 60% sinks instead. */
  syncWorld(world: World) {
    if (!this.platGroup) {
      this.platGroup = this.buildGroup(world, -1);
      this.scene.add(this.platGroup);
    }
    if (world.mode !== this.lastWorldMode) {
      // a new round (or back to the lobby): old ships go away, except ones still sinking
      for (const [i, s] of this.shipGroups) if (!s.sinking) { this.dropGroup(s.g); this.shipGroups.delete(i); }
      // (a copy of the list: moving entries while looping over the map itself visits them again forever, which froze
      // the game after every round that ended with a sunk ship)
      for (const [i, s] of [...this.shipGroups]) { this.shipGroups.delete(i); this.shipGroups.set(-100 - i - Math.random(), s); }
      this.lastWorldMode = world.mode;
    }
    world.ships.forEach((ship, i) => {
      const cur = this.shipGroups.get(i);
      const v = world.shipVersion[i];
      if (cur && cur.sinking) return;
      if (ship.sunk || ship.broken / ship.total >= SINK_AT) {
        if (cur) cur.sinking = 0.0001;
        else { const g = this.buildGroup(world, i); this.scene.add(g); this.shipGroups.set(i, { g, v, sinking: 0.0001 }); }
        return;
      }
      if (cur && cur.v === v) return;
      if (cur) this.dropGroup(cur.g);
      const g = this.buildGroup(world, i);
      this.scene.add(g);
      this.shipGroups.set(i, { g, v, sinking: 0 });
    });
  }

  /** Bits of a broken block fly off. */
  private bitMats = new Map<number, THREE.Material>();
  debris(x: number, y: number, z: number, color: number) {
    let m = this.bitMats.get(color);
    if (!m) { m = this.mat(new THREE.MeshLambertMaterial({ color })); this.bitMats.set(color, m); }
    for (let i = 0; i < 5; i++) {
      const b = new THREE.Mesh(this.bitGeo, m);
      b.position.set(x + 0.5 + (Math.random() - 0.5) * 0.6, y + 0.5 + (Math.random() - 0.5) * 0.6, z + 0.5 + (Math.random() - 0.5) * 0.6);
      this.scene.add(b);
      this.fx.push({ obj: b, life: 1, max: 1, kind: 'bit', vx: (Math.random() - 0.5) * 6, vy: 3 + Math.random() * 4, vz: (Math.random() - 0.5) * 6 });
    }
  }

  boom(x: number, y: number, z: number, r: number) {
    const m = new THREE.Mesh(this.cached('ball', () => new THREE.SphereGeometry(1, 16, 12)), new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0.9 }));
    m.position.set(x, y, z);
    m.scale.setScalar(r * 0.3);
    m.userData.r = r;
    this.scene.add(m);
    this.fx.push({ obj: m, life: 0.5, max: 0.5, kind: 'boom' });
  }

  ring(x: number, y: number, z: number, color: number) {
    const m = new THREE.Mesh(this.cached('ring', () => new THREE.TorusGeometry(0.6, 0.08, 6, 20).rotateX(Math.PI / 2)), new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.position.set(x, y, z);
    this.scene.add(m);
    this.fx.push({ obj: m, life: 0.5, max: 0.5, kind: 'ring' });
  }

  shot(a: number[], b: number[]) {
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(b[0], b[1], b[2])]);
    const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xfff3a0, transparent: true }));
    this.scene.add(l);
    this.fx.push({ obj: l, life: 0.15, max: 0.15, kind: 'shot' });
  }

  // ---------- sailors ----------
  private heldMesh(slot: number) {
    const g = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, metal = false) => {
      const m = new THREE.Mesh(geo, metal ? new THREE.MeshPhongMaterial({ color, shininess: 80 }) : new THREE.MeshLambertMaterial({ color }));
      m.position.set(x, y, z);
      g.add(m);
    };
    const id = ITEMS[slot]?.id;
    if (id === 'bat') add(new THREE.CylinderGeometry(0.07, 0.04, 0.9, 8).rotateX(Math.PI / 2), 0xc08a4a, 0, 0, 0.45);
    else if (id === 'hammer' || id === 'golden') {
      const c = id === 'golden' ? 0xffd23f : 0x8a8f98;
      add(new THREE.BoxGeometry(0.07, 0.07, 0.8), 0x6b4423, 0, 0, 0.4);
      add(new THREE.BoxGeometry(id === 'golden' ? 0.5 : 0.36, 0.22, 0.22), c, 0, 0, 0.8, true);
    } else if (id === 'sword') {
      add(new THREE.BoxGeometry(0.06, 0.12, 0.9), 0xdfe6ee, 0, 0, 0.55, true);
      add(new THREE.BoxGeometry(0.3, 0.06, 0.06), 0x8a6a2a, 0, 0, 0.1);
    } else if (id === 'gun') add(new THREE.BoxGeometry(0.12, 0.16, 0.5), 0x2a2d33, 0, 0, 0.25);
    else if (id === 'sniper') add(new THREE.BoxGeometry(0.1, 0.12, 1.1), 0x3b4a2a, 0, 0, 0.5);
    else if (id === 'bomb') add(new THREE.SphereGeometry(0.2, 10, 8), 0x1a1a1a, 0, 0, 0.2);
    else if (id === 'bazooka') add(new THREE.CylinderGeometry(0.13, 0.13, 1.1, 10).rotateX(Math.PI / 2), 0x4a6b3a, 0, 0.1, 0.3);
    else if (id === 'boat') add(new THREE.BoxGeometry(0.05, 0.05, 0.7), 0xc08a4a, 0, 0, 0.3); // a paddle
    return g;
  }

  private makeAvatar(s: Shown): Avatar {
    const g = new THREE.Group();
    const color = s.team >= 0 ? SHIP_COLORS[s.team].hex : 0xdddddd;
    const box = (w: number, h: number, d: number, c: number, x: number, y: number, z: number, parent: THREE.Object3D = g) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c }));
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    // Tim's second page: your own character (from My Character), with a band on each arm in your ship's color
    const c = s.look;
    const hex = (h: string) => parseInt(h.slice(1), 16);
    const sk = hex(c.skin), shirt = hex(c.shirtColor), pants = hex(c.pantsColor), hair = hex(c.hairColor), hat = hex(c.hatColor);
    const shortLegs = c.pants === 'shorts' || c.pants === 'skirt';
    for (const x of [-0.13, 0.13]) {
      box(0.22, 0.7, 0.25, shortLegs ? sk : pants, x, 0.35, 0);
      if (shortLegs) box(0.23, 0.3, 0.26, pants, x, 0.56, 0);
      box(0.24, 0.12, 0.32, hex(c.shoes), x, 0.06, 0.03);
    }
    if (c.pants === 'skirt') box(0.6, 0.3, 0.38, pants, 0, 0.62, 0);
    const body = box(0.55, 0.6, 0.32, shirt, 0, 1.0, 0);
    if (c.shirt === 'stripes') for (const y of [0.82, 1.0, 1.18]) box(0.56, 0.06, 0.33, hex(shade(c.shirtColor, 0.35)), 0, y, 0);
    if (c.shirt === 'jacket' || c.shirt === 'suit') box(0.06, 0.6, 0.33, c.shirt === 'suit' ? 0xffffff : hex(shade(c.shirtColor, -0.3)), 0, 1.0, 0.005);
    if (c.shirt === 'hoodie') box(0.4, 0.18, 0.1, hex(shade(c.shirtColor, -0.12)), 0, 1.12, -0.2);
    if (c.pants === 'overalls') { box(0.5, 0.3, 0.33, pants, 0, 0.85, 0); box(0.08, 0.3, 0.33, pants, -0.17, 1.12, 0); box(0.08, 0.3, 0.33, pants, 0.17, 1.12, 0); }
    box(0.5, 0.45, 0.45, sk, 0, 1.55, 0);
    box(0.08, 0.08, 0.02, 0x222222, -0.11, 1.6, 0.23);
    box(0.08, 0.08, 0.02, 0x222222, 0.11, 1.6, 0.23);
    if ((c.hair === 'short' || c.hair === 'wavy') || c.hair === 'ponytail') box(0.52, 0.12, 0.47, hair, 0, 1.8, 0);
    if ((c.hair === 'short' || c.hair === 'wavy') || c.hair === 'ponytail' || c.hair === 'long') box(0.52, 0.3, 0.12, hair, 0, 1.64, -0.19);
    if (c.hair === 'spiky') for (const x of [-0.16, 0, 0.16]) box(0.12, 0.2, 0.3, hair, x, 1.86, 0);
    if (c.hair === 'long') { box(0.54, 0.12, 0.49, hair, 0, 1.8, 0); box(0.54, 0.6, 0.12, hair, 0, 1.45, -0.2); }
    if (c.hair === 'ponytail') box(0.14, 0.4, 0.14, hair, 0, 1.5, -0.3);
    if ((c.hair === 'afro' || c.hair === 'curly')) box(0.66, 0.4, 0.6, hair, 0, 1.82, -0.04);
    if (c.glasses === 'sun') box(0.42, 0.1, 0.03, 0x111111, 0, 1.6, 0.235);
    if (c.glasses === 'round') { box(0.14, 0.14, 0.02, 0x333333, -0.11, 1.6, 0.235); box(0.14, 0.14, 0.02, 0x333333, 0.11, 1.6, 0.235); }
    if (c.glasses === 'eyepatch') box(0.14, 0.14, 0.03, 0x111111, -0.11, 1.6, 0.235);
    const top = (c.hair === 'afro' || c.hair === 'curly') ? 2.02 : 1.86;
    if (c.hat === 'cap') { box(0.54, 0.12, 0.49, hat, 0, top, 0); box(0.4, 0.04, 0.22, hat, 0, top - 0.05, 0.3); }
    if (c.hat === 'beanie') box(0.54, 0.18, 0.49, hat, 0, top + 0.02, 0);
    if (c.hat === 'top') { box(0.36, 0.4, 0.36, 0x1a1a1a, 0, top + 0.18, 0); box(0.37, 0.07, 0.37, hat, 0, top + 0.03, 0); box(0.6, 0.04, 0.6, 0x1a1a1a, 0, top - 0.04, 0); }
    if (c.hat === 'pirate') { box(0.7, 0.18, 0.4, 0x1a1a1a, 0, top + 0.04, 0); box(0.1, 0.1, 0.02, 0xffffff, 0, top + 0.06, 0.21); }
    if (c.hat === 'cowboy') { box(0.4, 0.22, 0.4, hat, 0, top + 0.08, 0); box(0.8, 0.04, 0.8, hat, 0, top - 0.04, 0); }
    if (c.hat === 'crown') for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2], [0, 0.2], [0, -0.2], [-0.2, 0], [0.2, 0]]) box(0.1, 0.18, 0.1, 0xffd23f, x, top + 0.04, z);
    if (c.hat === 'party') { box(0.26, 0.26, 0.26, hat, 0, top + 0.08, 0); box(0.14, 0.2, 0.14, hat, 0, top + 0.28, 0); }
    if (c.necklace === 'gold') box(0.4, 0.05, 0.36, 0xffd23f, 0, 1.28, 0.02);
    if (c.necklace === 'pearls') box(0.4, 0.06, 0.36, 0xf8f4ee, 0, 1.28, 0.02);
    if (c.necklace === 'medal') { box(0.3, 0.05, 0.34, 0x3c7be0, 0, 1.28, 0.01); box(0.12, 0.12, 0.03, 0xffd23f, 0, 1.12, 0.17); }
    if (c.necklace === 'bowtie') box(0.22, 0.1, 0.04, 0xe0443c, 0, 1.24, 0.17);
    if (c.necklace === 'scarf') { box(0.58, 0.1, 0.36, 0xe0443c, 0, 1.3, 0); box(0.1, 0.3, 0.04, 0xe0443c, 0.12, 1.12, 0.17); }
    if (c.cape !== 'none') {
      const h = c.cape === 'long' ? 1.15 : 0.8;
      box(0.6, h, 0.04, hex(c.capeColor), 0, 1.3 - h / 2, -0.2);
    }
    const sleeve = c.shirt === 'tank' ? sk : shirt;
    box(0.16, 0.55, 0.18, sleeve, -0.36, 1.0, 0);
    box(0.17, 0.08, 0.19, color, -0.36, 1.12, 0);
    const arm = new THREE.Group();
    arm.position.set(0.36, 1.25, 0);
    box(0.16, 0.55, 0.18, sleeve, 0, -0.25, 0, arm);
    box(0.17, 0.08, 0.19, color, 0, -0.13, 0, arm);
    box(0.15, 0.1, 0.17, sk, 0, -0.5, 0, arm);
    const held = new THREE.Group();
    held.position.set(0, -0.5, 0.05);
    arm.add(held);
    g.add(arm);
    // the tiny boat
    const boat = new THREE.Group();
    box(1.1, 0.3, 1.9, 0x8a5a2b, 0, 0.15, 0, boat);
    box(1.1, 0.25, 0.12, 0x6b4423, 0, 0.42, 0.9, boat);
    box(1.1, 0.25, 0.12, 0x6b4423, 0, 0.42, -0.9, boat);
    box(0.12, 0.25, 1.9, 0x6b4423, 0.5, 0.42, 0, boat);
    box(0.12, 0.25, 1.9, 0x6b4423, -0.5, 0.42, 0, boat);
    box(0.5, 0.3, 0.5, 0x6b4423, 0, 0.15, 1.1, boat);
    boat.position.y = 0.1;
    boat.visible = false;
    g.add(boat);
    // the plane
    const plane = new THREE.Group();
    box(0.6, 0.6, 2.6, color, 0, 0.6, 0, plane);
    box(4, 0.1, 0.8, 0xeeeeee, 0, 0.7, 0.2, plane);
    box(1.6, 0.08, 0.5, 0xeeeeee, 0, 0.75, -1.1, plane);
    box(0.08, 0.6, 0.5, color, 0, 1.0, -1.1, plane);
    box(0.9, 0.08, 0.08, 0x333333, 0, 0.6, 1.33, plane);
    plane.visible = false;
    g.add(plane);
    const tag = this.label(s.name, s.team >= 0 ? SHIP_COLORS[s.team].css : '#ffffff', 256, 64, 'bold 40px system-ui', false);
    tag.position.y = 2.35;
    tag.scale.multiplyScalar(0.4);
    g.add(tag);
    this.scene.add(g);
    return { g, body, arm, held, heldSlot: -1, boat, plane, tag, tagKey: avatarKey(s), team: s.team, swing: s.swing, swingT: -1, pos: new THREE.Vector3(s.x, s.y, s.z), yaw: s.yaw };
  }

  private textures: THREE.Texture[] = [];
  private static free(o: THREE.Object3D) {
    o.traverse((c) => {
      if (c instanceof THREE.Mesh || c instanceof THREE.Sprite) {
        if (!(c instanceof THREE.Sprite)) c.geometry.dispose();
        const m = c.material as THREE.Material & { map?: THREE.Texture | null };
        m.map?.dispose();
        m.dispose();
      }
    });
  }
  private dropAvatar(a: Avatar) {
    this.scene.remove(a.g);
    View.free(a.g);
  }

  setPlayers(list: Shown[], dt: number) {
    const seen = new Set<number>();
    for (const s of list) {
      seen.add(s.id);
      let a = this.avatars.get(s.id);
      if (a && a.tagKey !== avatarKey(s)) { this.dropAvatar(a); a = undefined; }
      if (!a) { a = this.makeAvatar(s); this.avatars.set(s.id, a); }
      a.g.visible = !s.dead && !(s.me && this.firstPerson);
      if (s.me) a.pos.set(s.x, s.y, s.z);
      else {
        const f = 1 - Math.exp(-14 * dt);
        if (a.pos.distanceTo(new THREE.Vector3(s.x, s.y, s.z)) > 8) a.pos.set(s.x, s.y, s.z);
        else a.pos.lerp(new THREE.Vector3(s.x, s.y, s.z), f);
      }
      let dy = s.yaw - a.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      a.yaw += s.me ? dy : dy * Math.min(1, dt * 14);
      a.g.position.copy(a.pos);
      a.g.rotation.y = a.yaw;
      const inBoat = s.mode === BOAT && s.y < -0.3;
      const flying = s.mode === PLANE;
      a.boat.visible = inBoat;
      a.plane.visible = flying;
      if (inBoat) a.boat.position.y = -s.y - 0.25 + Math.sin(this.time * 3 + s.id) * 0.05;
      a.plane.rotation.x = flying ? -s.pitch * 0.6 : 0;
      a.tag.visible = !s.me;
      if (a.heldSlot !== s.slot) {
        View.free(a.held);
        a.held.clear();
        a.held.add(this.heldMesh(s.slot));
        a.heldSlot = s.slot;
      }
      if (s.swing !== a.swing) { a.swing = s.swing; a.swingT = 0; }
      if (a.swingT >= 0) {
        a.swingT += dt;
        const k = a.swingT / 0.3;
        a.arm.rotation.x = k < 1 ? -2.4 + Math.sin(k * Math.PI) * 0.6 + k * 1.6 : -Math.PI / 2.2;
        if (k >= 1) a.swingT = -1;
      } else a.arm.rotation.x = -Math.PI / 2.2 + (s.mode === WALK_MODE ? Math.sin(this.time * 6) * 0.05 : 0);
    }
    for (const [id, a] of this.avatars) if (!seen.has(id)) { this.dropAvatar(a); this.avatars.delete(id); }
  }

  firstPerson = false;

  setProjectiles(pr: number[]) {
    const n = pr.length / 4;
    while (this.projMeshes.length < n) {
      const m = new THREE.Mesh(this.cached('ball', () => new THREE.SphereGeometry(1, 16, 12)), this.mat(new THREE.MeshLambertMaterial({ color: 0x1a1a1a })));
      this.scene.add(m);
      this.projMeshes.push(m);
    }
    this.projMeshes.forEach((m, i) => {
      m.visible = i < n;
      if (i >= n) return;
      const kind = pr[i * 4];
      m.position.set(pr[i * 4 + 1] / 10, pr[i * 4 + 2] / 10, pr[i * 4 + 3] / 10);
      m.scale.setScalar(kind === 0 ? 0.25 : 0.18);
      (m.material as THREE.MeshLambertMaterial).color.setHex(kind === 0 ? 0x1a1a1a : 0xff6a2a);
    });
  }

  frame(dt: number, cam: { x: number; y: number; z: number; yaw: number; pitch: number; dist: number }) {
    this.time += dt;
    // gently moving sea
    const pos = this.water.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, Math.sin(x * 0.15 + this.time * 1.2) * 0.08 + Math.cos(z * 0.12 + this.time) * 0.08);
    }
    pos.needsUpdate = true;
    // sinking ships tip and go down
    for (const [i, s] of this.shipGroups) {
      if (!s.sinking) continue;
      s.sinking += dt;
      s.g.position.y = -s.sinking * s.sinking * 0.9;
      s.g.rotation.z = Math.min(0.25, s.sinking * 0.05);
      if (s.sinking > 6) { this.dropGroup(s.g); this.shipGroups.delete(i); }
    }
    for (const f of this.fx) {
      f.life -= dt;
      const k = 1 - f.life / f.max;
      if (f.kind === 'bit') {
        f.vy! -= 20 * dt;
        f.obj.position.x += f.vx! * dt; f.obj.position.y += f.vy! * dt; f.obj.position.z += f.vz! * dt;
        f.obj.rotation.x += dt * 8;
      } else if (f.kind === 'boom') {
        f.obj.scale.setScalar((f.obj.userData.r as number) * (0.3 + k * 0.9));
        ((f.obj as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
      } else if (f.kind === 'ring') {
        f.obj.scale.setScalar(1 + k * 2);
        ((f.obj as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k;
      } else if (f.kind === 'shot') {
        ((f.obj as THREE.Line).material as THREE.LineBasicMaterial).opacity = 1 - k;
      }
      if (f.life <= 0) {
        this.scene.remove(f.obj);
        if (f.kind !== 'bit') ((f.obj as THREE.Mesh).material as THREE.Material).dispose();
        if (f.kind === 'shot') (f.obj as THREE.Line).geometry.dispose();
      }
    }
    this.fx = this.fx.filter((f) => f.life > 0);
    // third-person camera behind and above the sailor
    const fx = Math.sin(cam.yaw) * Math.cos(cam.pitch), fy = Math.sin(cam.pitch), fz = Math.cos(cam.yaw) * Math.cos(cam.pitch);
    const ex = cam.x, ey = cam.y + 1.5, ez = cam.z;
    if (this.firstPerson) {
      this.camera.position.set(ex, ey + 0.1, ez);
    } else {
      this.camera.position.set(ex - fx * cam.dist + Math.cos(cam.yaw) * -0.6, Math.max(0.6, ey - fy * cam.dist + 0.6), ez - fz * cam.dist - Math.sin(cam.yaw) * -0.6);
    }
    this.camera.lookAt(this.camera.position.x + fx, this.camera.position.y + fy, this.camera.position.z + fz);
    this.renderer.render(this.scene, this.camera);
  }

  /** Where the middle of the screen points: the direction the camera looks. */
  /** Tim's third page: you attack where your mouse is. The ray from the camera through a point on the screen. */
  rayAt(clientX: number, clientY: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector3(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1, 0.5).unproject(this.camera);
    const o = this.camera.position.clone();
    return { o, d: v.sub(o).normalize() };
  }

  aimRay() {
    const d = new THREE.Vector3();
    this.camera.getWorldDirection(d);
    return { o: this.camera.position.clone(), d };
  }

  dispose() {
    for (const s of this.shipGroups.values()) this.dropGroup(s.g);
    if (this.platGroup) this.dropGroup(this.platGroup);
    for (const a of this.avatars.values()) this.dropAvatar(a);
    for (const t of this.textures) t.dispose();
    for (const g of this.geos) g.dispose();
    this.boxGeo.dispose();
    this.bitGeo.dispose();
    for (const m of this.mats) m.dispose();
    this.renderer.dispose();
  }
}

const WALK_MODE = 0;
const avatarKey = (s: Shown) => `${s.name}|${s.team}|${JSON.stringify(s.look)}`;
