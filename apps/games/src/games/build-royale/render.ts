// Build Royale's drawing: the island, everyone as their own My Character, loot, chests, the big wave, shots,
// blasts and the tsunami. It works like Battle's drawing: effects and lights are reused so shots never cause a hitch,
// and the picture gets simpler by itself if frames come slowly.
import * as THREE from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import type { Character } from '../../hub/character';
import { animate, bakeRig, buildPerson, chibify, healthBar, nameTag, type Rig } from '../zombie-invasion/models';
import { buildAmmo, buildBoard, buildChute, buildCloud, buildCrown, buildDrop, buildIsland, buildPiece, buildTsunami, buildWave, buildWeapon, skyTexture, toon, type ChestV } from './models';
import { BASE_RANGE, KIND, PIECE_HP, TILE, cells, partsOf, topOf, type Piece, type Spec } from './builds';
import { LOOT, LS, PR, RARITY, TEAM, WEAPONS, maxHp } from './sim';
import { LOW, MODE, isLow, island, surfAt, waveY, type Surf, type World } from './world';

export interface ShownP {
  id: number; me: boolean; name: string; look: Character;
  x: number; y: number; z: number; yaw: number; pitch: number; hp: number; shield: number;
  weapon: number; swing: number; dead: boolean; mode: number; low: number;
  /** Out, and flying around on a cloud. */
  ghost: boolean;
  /** 9 vs 1: which team, and whether it's yours. */
  team: number; mate: boolean;
  /** Their gun is clogged. */
  clogged: boolean;
}
interface PersonV { rig: Rig; key: string; tag: THREE.Sprite; bar: THREE.Sprite | null; barV: number; gun: THREE.Group | null; gunId: number; lastSwing: number; swingT: number; fireT: number; px: number; pz: number; speed: number; pos: THREE.Vector3; chute: THREE.Mesh | null; board: THREE.Mesh | null; flip: number; fresh: boolean; low: number; lean: number; cloud: THREE.Mesh | null; ghost: boolean; mate: boolean; crown: THREE.Mesh | null }
interface LootV { x: number; y: number; z: number; type: number; w: number; r: number; g: THREE.Group | null }
interface Fx { o: THREE.Object3D; life: number; max: number; kind: 'tracer' | 'boom' | 'puff' | 'flash' | 'text' | 'flame' | 'drop'; vx?: number; vy?: number; vz?: number; s?: number }

const SHARPNESS = [2, 1.5, 1.25, 1, 0.8, 0.65];
const PEOPLE_FAR = 190, LOOT_FAR = 62;
/** The people are 1.3 m chibis; this makes them fill the game's 1.75 m. */
const SIZE = 1.32;

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1100);
  world: World = island();
  fov = 70;
  private chests: ChestV[] = [];
  /** The islands drawn so far: the normal one, and the big one once someone hunts. */
  private islands = new Map<World, ReturnType<typeof buildIsland>>();
  private people = new Map<number, PersonV>();
  private loot = new Map<number, LootV>();
  private pools = new Map<string, THREE.Group[]>();
  private projMeshes: THREE.Mesh[] = [];
  private fx: Fx[] = [];
  private time = 0;
  private outline: OutlineEffect;
  private tsunami: ReturnType<typeof buildTsunami>;
  private wave = buildWave();
  /** The big wave this frame, so the camera can stay out of it. */
  private surf: { s: Surf; at: ReturnType<typeof surfAt> } | null = null;
  private next: THREE.Mesh;
  private sun = new THREE.DirectionalLight('#fff3d8', 2.7);
  private spare: THREE.Mesh[] = [];
  private spareLines: THREE.Mesh[] = [];
  private flashes: { l: THREE.PointLight; until: number }[] = [];
  private puffGeo = new THREE.SphereGeometry(1, 6, 4);
  private boomGeo = new THREE.SphereGeometry(1, 20, 14);
  private lineGeo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  private projKinds = [
    { g: new THREE.CylinderGeometry(0.025, 0.025, 0.8, 5).rotateX(Math.PI / 2), m: toon({ color: '#f0d9a0' }) },
    { g: new THREE.CapsuleGeometry(0.12, 0.45, 4, 10).rotateX(Math.PI / 2), m: toon({ color: '#e8432f', emissive: '#ff6020', emissiveIntensity: 0.4 }) },
    { g: new THREE.SphereGeometry(0.19, 12, 8), m: toon({ color: '#2f3340' }) },
    { g: new THREE.SphereGeometry(0.17, 12, 8), m: toon({ color: '#d8ff3a', emissive: '#90c010', emissiveIntensity: 0.5 }) },
  ];
  private glowGeo = new THREE.CircleGeometry(0.6, 20).rotateX(-Math.PI / 2);
  private beamGeo = new THREE.CylinderGeometry(0.06, 0.3, 3.4, 10, 1, true).translate(0, 1.7, 0);
  private glowMats = [...RARITY.map((r) => r.color), '#b6e36a'].map((color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false }));
  private beamMats = RARITY.map((r) => new THREE.MeshBasicMaterial({ color: r.color, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide }));
  private pieces = new Map<number, { m: THREE.Mesh; rev: number; shake: number; hp: number }>();
  private piecesAt = -1;
  private rings = new Map<string, THREE.Mesh>();
  private ringMats = ['#d8ffe2', '#ff6a5a'].map((color) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }); m.userData.outlineParameters = { visible: false }; return m; });
  /** New, chipped and nearly broken. */
  private pieceMats = ['#ffffff', '#d9b9a0', '#b98d78'].map((color) => toon({ vertexColors: true, color }));
  /** Where fallen allies can be revived. */
  private hearts = new Map<number, { g: THREE.Group; tag: THREE.Sprite; name: string }>();
  private heartGlow = new THREE.MeshBasicMaterial({ color: '#ff5c86', transparent: true, opacity: 0.55, depthWrite: false });
  private heartBeam = new THREE.MeshBasicMaterial({ color: '#ff8fae', transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
  private ghost = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.42, depthWrite: false }));
  private squares: THREE.Mesh[] = [];
  private gridOf = '';
  private preview = { id: -1, m: 0 };
  /** The edit grid's tiles: one that stays, one that's cut out, and each again with the crosshair on it. */
  private tiles = [['rgba(40, 150, 255, .5)', '#d9f1ff', 7], ['rgba(95, 200, 255, .72)', '#ffffff', 13], ['rgba(10, 24, 50, .12)', 'rgba(255, 255, 255, .75)', 5], ['rgba(255, 255, 255, .28)', '#ffffff', 13]].map(([fill, line, w]) => {
    const cv = document.createElement('canvas'), c = cv.getContext('2d')!;
    cv.width = cv.height = 128;
    c.beginPath(); c.roundRect(8, 8, 112, 112, 14);
    c.fillStyle = fill as string; c.fill();
    c.lineWidth = w as number; c.strokeStyle = line as string; c.stroke();
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  });
  private shadows: boolean;
  private quality = 0;
  private slowT = 0;
  private useOutline = true;

  constructor(private canvas: HTMLCanvasElement, private phone: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
    this.quality = SHARPNESS.findIndex((r) => r <= Math.min(phone ? 1.25 : 1.5, devicePixelRatio));
    if (this.quality < 0) this.quality = SHARPNESS.length - 1;
    this.renderer.setPixelRatio(Math.min(SHARPNESS[this.quality], devicePixelRatio));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.shadows = !phone;
    this.renderer.shadowMap.enabled = this.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = skyTexture();
    this.scene.fog = new THREE.FogExp2('#c4e8f8', 0.0031);
    this.scene.add(this.camera, new THREE.HemisphereLight('#e4f4ff', '#7a6a48', 1.4), this.sun, this.sun.target);
    this.sun.castShadow = this.shadows;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -48; sc.right = sc.top = 48; sc.near = 10; sc.far = 220;
    this.sun.shadow.bias = -0.001; this.sun.shadow.normalBias = 0.07;
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffd080, 0, 6); this.scene.add(l); this.flashes.push({ l, until: 0 }); }
    this.scene.add(this.wave.m);
    this.setWorld(this.world);
    this.outline = new OutlineEffect(this.renderer, { defaultThickness: phone ? 0.0045 : 0.003, defaultColor: [0.08, 0.08, 0.13], defaultAlpha: 1 });
    this.tsunami = buildTsunami(this.world);
    this.next = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 14, 80, 1, true).translate(0, 3, 0), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    this.ghost.visible = false; this.ghost.frustumCulled = false; this.ghost.scale.setScalar(1.004);
    (this.ghost.material as THREE.Material).userData.outlineParameters = { visible: false };
    this.scene.add(this.tsunami.m, this.next, this.ghost);
    this.resize();
  }

  /** Builds an island's models ahead of time, so switching to it doesn't take a moment. */
  prepare(w: World) { let i = this.islands.get(w); if (!i) this.islands.set(w, (i = buildIsland(w))); return i; }
  /** Shows another island. */
  setWorld(w: World) {
    for (const [o, i] of this.islands) if (o !== w) i.g.removeFromParent();
    const isl = this.prepare(w);
    this.world = w; this.chests = isl.chests;
    this.scene.add(isl.g);
    this.piecesAt = -1;
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- people ----------
  setPeople(list: ShownP[], dt: number) {
    const seen = new Set<number>(), cam = this.camera.position;
    for (const s of list) {
      seen.add(s.id);
      let v = this.people.get(s.id);
      const key = v && v.rig.root.userData.look === s.look && v.rig.root.userData.name === s.name && v.rig.root.userData.team === s.team * 2 + +s.mate ? v.key : `${JSON.stringify(s.look)}${s.name}${s.team}${s.mate}`;
      if (v && v.key !== key) { this.scene.remove(v.rig.root); this.people.delete(s.id); v = undefined; }
      if (!v) {
        const rig = bakeRig(chibify(buildPerson(s.look)));
        rig.root.scale.setScalar(SIZE);
        rig.root.rotation.order = 'YXZ';
        const boss = s.team === TEAM.boss, tag = nameTag(boss ? `👑 ${s.name}` : s.name, boss ? '#ffcf3a' : s.mate ? '#8dff9a' : undefined);
        // walls hide name tags, so they don't give away where people are hiding
        tag.position.y = 1.72; tag.material.depthTest = true;
        rig.root.add(tag);
        this.scene.add(rig.root);
        v = { rig, key, tag, bar: null, barV: -1, gun: null, gunId: -1, lastSwing: s.swing, swingT: 1, fireT: 9, px: s.x, pz: s.z, speed: 0, pos: new THREE.Vector3(s.x, s.y, s.z), chute: null, board: null, flip: 0, fresh: true, low: 0, lean: 0, cloud: null, ghost: false, mate: false, crown: null };
        if (boss) { v.crown = buildCrown(); v.crown.position.y = 1.36; rig.root.add(v.crown); }
        this.people.set(s.id, v);
      }
      v.rig.root.userData.look = s.look; v.rig.root.userData.name = s.name; v.rig.root.userData.team = s.team * 2 + +s.mate; v.mate = s.mate;
      if (v.gunId !== s.weapon) {
        v.gun?.removeFromParent();
        v.gun = buildWeapon(s.weapon);
        const k = WEAPONS[s.weapon].kind;
        if (k !== 'melee') v.gun.rotation.x = Math.PI / 2;
        v.gun.scale.setScalar(k === 'heal' || k === 'throw' ? 1 : 1.12);
        v.rig.hand[1].add(v.gun);
        v.gunId = s.weapon;
      }
      const far = Math.hypot(s.x - cam.x, s.z - cam.z);
      if (!s.me) {
        const max = maxHp(s.team), hp = Math.max(0, Math.round((s.hp + s.shield) / 4) * 4);
        if (hp !== v.barV && far < 60) {
          v.barV = hp;
          const fresh = healthBar(Math.min(1, s.hp / max), s.shield > 0 ? '#4ab8ff' : s.hp > max * 0.5 ? '#5ad05a' : s.hp > max * 0.25 ? '#f0c43a' : '#e0443c');
          if (v.bar) {
            v.bar.material.map?.dispose();
            v.bar.material.map = fresh.material.map;
            fresh.material.dispose();
          } else { v.bar = fresh; v.bar.position.y = 1.52; v.bar.material.depthTest = true; v.rig.root.add(v.bar); }
        }
        if (v.bar) v.bar.visible = !s.ghost && far < 45 && s.hp + s.shield < max;
      }
      v.tag.visible = !s.me && far < 45;
      if (s.swing !== v.lastSwing) { v.lastSwing = s.swing; v.swingT = 0; v.fireT = 0; }
      v.swingT = Math.min(1, v.swingT + dt / 0.3);
      v.fireT += dt;
      const moved = Math.hypot(s.x - v.px, s.z - v.pz) / Math.max(dt, 0.001);
      v.speed += (Math.min(8, moved) - v.speed) * Math.min(1, dt * 10);
      v.px = s.x; v.pz = s.z;
      if (s.me || v.fresh || Math.hypot(s.x - v.pos.x, s.y - v.pos.y, s.z - v.pos.z) > (s.mode === MODE.fling ? 40 : 14)) { v.pos.set(s.x, s.y, s.z); v.fresh = false; }
      else v.pos.lerp(new THREE.Vector3(s.x, s.y, s.z), Math.min(1, dt * 14));
      const r = v.rig.root;
      r.position.copy(v.pos);
      v.ghost = s.ghost;
      if (s.ghost && !v.cloud) { v.cloud = buildCloud(); v.cloud.position.y = -0.3; r.add(v.cloud); }
      if (v.cloud) v.cloud.visible = s.ghost;
      r.visible = (!s.dead || s.ghost) && far < PEOPLE_FAR;
      if (!r.visible) continue;
      const wp = WEAPONS[s.weapon], air = s.mode !== MODE.foot;
      if (v.gun) v.gun.visible = !air;
      if (s.clogged && !air && Math.random() < 0.35) { const a = s.yaw - 0.35; this.puff(v.pos.x + Math.sin(a) * 0.8, v.pos.y + 1.1, v.pos.z + Math.cos(a) * 0.8, Math.random() < 0.5 ? 0x35b3a4 : 0x8fe0d6, 1.1, 0.12); }
      const surfing = s.mode === MODE.surf, flung = s.mode === MODE.fling;
      animate(v.rig, this.time, air || s.ghost ? 0 : v.speed, 0, wp.kind !== 'melee' && !air ? { aim: s.pitch } : { swing: v.swingT });
      r.rotation.set(s.mode === MODE.dive ? 1.15 : 0, s.yaw, 0);
      // crouching tucks people down; sliding leans them back, feet first
      const ease = Math.min(1, dt * 16);
      v.low += ((isLow(s.low) ? 1 : 0) - v.low) * ease; v.lean += ((s.low === LOW.slide ? 1 : 0) - v.lean) * ease;
      r.scale.set(SIZE * (1 + v.low * 0.07), SIZE * (1 - v.low * (1 - v.lean) * 0.32), SIZE * (1 + v.low * 0.07));
      if (v.lean > 0.02) { r.rotation.x = -0.95 * v.lean; r.position.x += Math.sin(s.yaw) * 0.3 * v.lean; r.position.z += Math.cos(s.yaw) * 0.3 * v.lean; r.position.y += 0.12 * v.lean; if (s.low === LOW.slide && Math.random() < 0.5) this.puff(v.pos.x, v.pos.y + 0.1, v.pos.z, 0xe8dcc0, 1.2, 0.1); }
      if (s.low === LOW.climb) { r.rotation.x = 0.22; v.rig.arm[0].rotation.set(-2.7, 0, 0.12); v.rig.arm[1].rotation.set(-2.7, 0, -0.12); }
      if (s.mode === MODE.dive) { v.rig.arm[0].rotation.set(-0.4, 0, 1.4); v.rig.arm[1].rotation.set(-0.4, 0, -1.4); }
      if (s.mode === MODE.glide) {
        v.rig.arm[0].rotation.set(-2.9, 0, 0.15); v.rig.arm[1].rotation.set(-2.9, 0, -0.15);
        if (!v.chute) { v.chute = buildChute(s.id); v.chute.position.y = -0.35; r.add(v.chute); }
        r.rotation.z = Math.sin(this.time * 2 + s.id) * 0.1;
      }
      if (v.chute) v.chute.visible = s.mode === MODE.glide;
      if (surfing || flung) {
        // side-on with your arms out, leaning into turns; then tumbling through the air, board and all
        if (!v.board) { v.board = buildBoard(s.id); r.add(v.board); }
        const sway = Math.sin(this.time * 3 + s.id);
        v.rig.arm[0].rotation.set(0, 0, 1.35 + sway * 0.2); v.rig.arm[1].rotation.set(0, 0, -1.35 + sway * 0.2);
        if (surfing) { v.board.rotation.y = -1.2; r.rotation.set(-0.12 + sway * 0.05, s.yaw + 1.2, sway * 0.07); }
        else { v.flip += dt * 7; r.rotation.set(-v.flip, s.yaw, 0); v.board.rotation.y = 0; }
        if (Math.random() < 0.4) this.puff(v.pos.x, v.pos.y + 0.1, v.pos.z, 0xffffff, 1.6, 0.12);
      } else v.flip = 0;
      if (v.board) v.board.visible = surfing || flung;
      if (wp.kind === 'flame' && v.fireT < 0.16) this.flames(v, s.yaw, s.pitch);
    }
    for (const [id, v] of this.people) if (!seen.has(id)) { this.scene.remove(v.rig.root); this.people.delete(id); }
  }

  private flames(v: PersonV, yaw: number, pitch: number) {
    const fx = Math.sin(yaw) * Math.cos(pitch), fy = Math.sin(pitch), fz = Math.cos(yaw) * Math.cos(pitch);
    for (let i = 0; i < 2; i++) {
      const m = this.grab(this.puffGeo, Math.random() < 0.5 ? 0xffb030 : 0xff5a1a, 0.9);
      m.position.set(v.pos.x + fx * 1.1 - Math.cos(yaw) * 0.25, v.pos.y + 1.15 + fy, v.pos.z + fz * 1.1 + Math.sin(yaw) * 0.25);
      const sp = 13 + Math.random() * 4, j = () => (Math.random() - 0.5) * 0.2;
      this.fx.push({ o: m, life: 0.55, max: 0.55, kind: 'flame', s: 0.16, vx: (fx + j()) * sp, vy: (fy + j()) * sp + 0.6, vz: (fz + j()) * sp });
    }
  }

  /** Where someone's gun ends, for tracers. */
  muzzle(id: number) {
    const v = this.people.get(id);
    if (!v?.gun || !v.rig.root.visible) return null;
    return v.gun.localToWorld(new THREE.Vector3(0, 0.05, 0.6));
  }

  // ---------- loot and chests ----------
  clearLoot() { for (const v of this.loot.values()) this.putAway(v); this.loot.clear(); }
  addLoot(ls: number[]) {
    for (let i = 0; i < ls.length; i += LS) this.loot.set(ls[i], { type: ls[i + 1], w: ls[i + 2], r: ls[i + 3], x: ls[i + 5] / 100, y: ls[i + 6] / 100, z: ls[i + 7] / 100, g: null });
  }
  dropLoot(ids: number[]) { for (const id of ids) { const v = this.loot.get(id); if (v) { this.putAway(v); this.loot.delete(id); } } }
  private putAway(v: LootV) {
    if (!v.g) return;
    v.g.visible = false;
    const k = `${v.type},${v.w},${v.r}`, l = this.pools.get(k);
    if (l) l.push(v.g); else this.pools.set(k, [v.g]);
    v.g = null;
  }

  /** Only things near the camera get drawn. */
  private lootTick() {
    const c = this.camera.position;
    for (const [id, v] of this.loot) {
      const near = Math.abs(v.x - c.x) < LOOT_FAR && Math.abs(v.z - c.z) < LOOT_FAR && c.y < 70;
      if (!near) { this.putAway(v); continue; }
      if (!v.g) {
        v.g = this.pools.get(`${v.type},${v.w},${v.r}`)?.pop() ?? this.lootModel(v);
        v.g.visible = true;
        v.g.position.set(v.x, v.y, v.z);
      }
      const it = v.g.children[0];
      it.rotation.y = this.time * 1.4 + id;
      it.position.y = (v.type === LOOT.weapon ? 0.6 : 0.2) + Math.sin(this.time * 2.5 + id) * 0.07;
    }
  }
  private lootModel(v: LootV) {
    const g = new THREE.Group(), gun = v.type === LOOT.weapon, item = new THREE.Group();
    const m = gun ? buildWeapon(v.w) : buildAmmo();
    if (gun) { const k = WEAPONS[v.w].kind; if (k === 'melee') { m.rotation.z = Math.PI / 2.6; m.position.x = 0.4; } else if (k !== 'heal' && k !== 'throw') m.position.z = -0.25; m.scale.setScalar(1.35); }
    item.add(m);
    g.add(item);
    const glow = new THREE.Mesh(this.glowGeo, this.glowMats[gun ? v.r : 5]);
    glow.position.y = 0.06;
    g.add(glow);
    if (gun && v.r >= 3) g.add(new THREE.Mesh(this.beamGeo, this.beamMats[v.r]));
    this.scene.add(g);
    return g;
  }

  setChests(open: Set<number>) {
    const c = this.camera.position;
    this.chests.forEach((v, i) => {
      v.g.visible = Math.hypot(v.g.position.x - c.x, v.g.position.z - c.z) < 130;
      if (!v.g.visible) return;
      const o = open.has(i);
      v.lid.rotation.x += ((o ? -1.9 : 0) - v.lid.rotation.x) * 0.2;
      v.glow.visible = !o;
    });
  }

  // ---------- what people build ----------
  /** Brings the drawn pieces in line with the world's, when anything changed. */
  setBuilds(dt: number) {
    const b = this.world.builds;
    if (b.version !== this.piecesAt) {
      this.piecesAt = b.version;
      for (const [id, v] of this.pieces) if (!b.all.has(id)) { this.scene.remove(v.m); this.pieces.delete(id); }
      for (const p of b.all.values()) {
        let v = this.pieces.get(p.id);
        if (v?.rev === p.rev) continue;
        if (!v) {
          v = { m: new THREE.Mesh(undefined, this.pieceMats[0]), rev: 0, shake: 0, hp: p.hp };
          v.m.castShadow = v.m.receiveShadow = true;
          v.m.position.set(p.ix * TILE, p.y, p.iz * TILE);
          this.scene.add(v.m);
          this.pieces.set(p.id, v);
        }
        if (p.hp < v.hp) v.shake = 0.15;
        v.rev = p.rev; v.hp = p.hp;
        v.m.geometry = this.shape(p);
        v.m.material = this.pieceMats[p.hp > PIECE_HP * 0.67 ? 0 : p.hp > PIECE_HP * 0.34 ? 1 : 2];
      }
    }
    for (const v of this.pieces.values()) if (v.shake > 0) { v.shake = Math.max(0, v.shake - dt); v.m.rotation.z = v.shake ? Math.sin(v.shake * 90) * 0.012 : 0; }
  }

  /** Rings on the ground that show how far healing bases reach: pale green if it heals you, red if not. */
  setBases(list: { x: number; y: number; z: number; mine: boolean }[]) {
    const want = new Set<string>(), w = this.world;
    for (const b of list) {
      const key = `${b.x},${b.y},${b.z}`;
      want.add(key);
      let m = this.rings.get(key);
      if (!m) {
        const N = 72, pos: number[] = [], idx: number[] = [];
        for (let i = 0; i <= N; i++) for (const r of [BASE_RANGE - 0.3, BASE_RANGE]) {
          const a = (i / N) * Math.PI * 2, x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r, h = w.height(x, z);
          pos.push(x, (Math.abs(h - b.y) < 5 ? Math.max(0, h) : b.y) + 0.12, z);
          if (i < N && r < BASE_RANGE) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        m = new THREE.Mesh(g, this.ringMats[0]);
        this.scene.add(m);
        this.rings.set(key, m);
      }
      m.material = this.ringMats[b.mine ? 0 : 1];
    }
    for (const [key, m] of this.rings) if (!want.has(key)) { this.scene.remove(m); m.geometry.dispose(); this.rings.delete(key); }
  }

  /** The see-through piece you're about to put up. */
  setGhost(s: Spec | null, ok = true, m = 0) {
    this.ghost.visible = !!s;
    if (!s) return;
    this.ghost.geometry = buildPiece(s.k, s.d, m);
    this.ghost.position.set(s.ix * TILE, s.y, s.iz * TILE);
    (this.ghost.material as THREE.MeshBasicMaterial).color.set(ok ? '#6fe3ff' : '#ff6a5a');
  }

  /** While you edit a piece it's drawn the way it will end up (m: the holes, or a ramp's new direction). */
  setPreview(id: number, m = 0) {
    if (id === this.preview.id && m === this.preview.m) return;
    const was = this.preview.id;
    this.preview = { id, m };
    for (const i of new Set([was, id])) { const p = this.world.builds.all.get(i), v = this.pieces.get(i); if (p && v) v.m.geometry = this.shape(p); }
  }
  private shape(p: Piece) {
    const m = p.id === this.preview.id ? this.preview.m : -1;
    return m < 0 ? buildPiece(p.k, p.d, p.m) : p.k === KIND.ramp ? buildPiece(p.k, m, 0) : buildPiece(p.k, p.d, m);
  }

  /** The grid you edit on: a blue tile for every square that stays, an empty outline for one that's cut out. It shows through you. */
  setSquares(p: Piece | null, m = 0, over = -1) {
    const n = p ? cells(p.k) ** 2 : 0;
    while (this.squares.length < n) {
      const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
      mat.userData.outlineParameters = { visible: false };
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Array(12).fill(0), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      const q = new THREE.Mesh(g, mat);
      q.frustumCulled = false; q.renderOrder = 5;
      this.scene.add(q); this.squares.push(q);
    }
    const key = p ? `${p.id},${p.y}` : '';
    if (p && key !== this.gridOf) {
      for (const c of partsOf(p)) {
        const q = this.squares[c.cell], a = q.geometry.attributes.position, e = 0.05;
        const x0 = c.x0 + e, x1 = c.x1 - e, z0 = c.z0 + e, z1 = c.z1 - e;
        const at = p.k !== KIND.wall ? [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => [x, topOf(c, x, z) + 0.03, z])
          : p.d === 0 ? [[x0, c.y0 + e, p.iz * TILE], [x1, c.y0 + e, p.iz * TILE], [x1, c.y1 - e, p.iz * TILE], [x0, c.y1 - e, p.iz * TILE]]
          : [[p.ix * TILE, c.y0 + e, z0], [p.ix * TILE, c.y0 + e, z1], [p.ix * TILE, c.y1 - e, z1], [p.ix * TILE, c.y1 - e, z0]];
        at.forEach(([x, y, z], i) => a.setXYZ(i, x, y, z));
        a.needsUpdate = true;
        // a cone's side folds along the line from its corner to the tip
        q.geometry.setIndex(c.cell === 1 || c.cell === 2 ? [0, 1, 3, 1, 2, 3] : [0, 1, 2, 0, 2, 3]);
      }
    }
    this.gridOf = key;
    this.squares.forEach((q, i) => {
      q.visible = i < n;
      if (i < n) (q.material as THREE.MeshBasicMaterial).map = this.tiles[(m & (1 << i) ? 2 : 0) + (i === over ? 1 : 0)];
    });
  }

  /** The middle of the screen as a ray, starting past your own body. */
  lookRay(skip: number) {
    const d = this.camera.getWorldDirection(new THREE.Vector3());
    return { o: this.camera.position.clone().addScaledVector(d, skip), d };
  }

  setProjectiles(pr: number[]) {
    const n = pr.length / PR;
    while (this.projMeshes.length < n) { const m = new THREE.Mesh(this.puffGeo, this.projKinds[0].m); this.scene.add(m); this.projMeshes.push(m); }
    this.projMeshes.forEach((m, i) => {
      m.visible = i < n;
      if (i >= n) return;
      const o = i * PR, k = this.projKinds[pr[o]];
      m.geometry = k.g; m.material = k.m;
      m.position.set(pr[o + 1] / 100, pr[o + 2] / 100, pr[o + 3] / 100);
      m.rotation.set(-pr[o + 5] / 100, pr[o + 4] / 100, 0, 'YXZ');
      if (pr[o] > 0 && Math.random() < 0.6) this.puff(m.position.x, m.position.y, m.position.z, pr[o] === 1 ? 0xe8e8e8 : pr[o] === 2 ? 0xffb040 : 0xd8ff6a, 0.3, 0.1);
    });
  }

  /** The tsunami and the next dry circle. rise: 0 to 1, how far it has come up out of the sea. */
  setTsunami(s: { x: number; z: number; r: number; nx: number; nz: number; nr: number }, rise: number, next: boolean) {
    this.tsunami.m.visible = rise > 0; this.next.visible = next;
    this.next.position.set(s.nx, 0, s.nz); this.next.scale.set(s.nr, 1, s.nr);
    if (rise <= 0) return;
    this.tsunami.shape(s.x, s.z, s.r, rise, this.time);
    // spray where it's close to you
    const c = this.camera.position, a = Math.atan2(c.z - s.z, c.x - s.x);
    if (Math.abs(Math.hypot(c.x - s.x, c.z - s.z) - s.r) < 45) for (let i = 0; i < 2; i++) {
      const b = a + (Math.random() - 0.5) * Math.min(6, 60 / Math.max(6, s.r)), x = s.x + Math.cos(b) * s.r, z = s.z + Math.sin(b) * s.r;
      this.puff(x, Math.max(0, this.world.height(x, z)) + 0.3, z, 0xffffff, 3, 0.25);
    }
  }

  /** The big wave at the start of a round, or null when there isn't one. */
  setWave(s: Surf | null, t: number) {
    const at = s && surfAt(s, t);
    this.surf = s && at && at.h > 0.1 ? { s, at } : null;
    this.wave.m.visible = !!this.surf;
    if (!this.surf || !s || !at) return;
    this.wave.shape(at.h, this.time);
    this.wave.m.position.set(s[0] + s[2] * at.crest, 0, s[1] + s[3] * at.crest);
    this.wave.m.rotation.y = at.yaw;
  }
  private waveAt(x: number, z: number) {
    if (!this.surf) return 0;
    const { s, at } = this.surf, dx = x - s[0], dz = z - s[1];
    return waveY(at.h, dx * s[2] + dz * s[3] - at.crest, dz * s[2] - dx * s[3]);
  }

  /** Fallen allies: a glowing spot with their name on it, that you can find from far away. */
  setFallen(list: { id: number; name: string; x: number; y: number; z: number; busy: boolean }[]) {
    for (const [id, h] of this.hearts) {
      const f = list.find((q) => q.id === id);
      if (f && f.name === h.name) continue;
      this.scene.remove(h.g); h.tag.material.map?.dispose(); h.tag.material.dispose(); this.hearts.delete(id);
    }
    for (const f of list) {
      let h = this.hearts.get(f.id);
      if (!h) {
        const g = new THREE.Group(), glow = new THREE.Mesh(this.glowGeo, this.heartGlow), beam = new THREE.Mesh(this.beamGeo, this.heartBeam), tag = nameTag(`❤️ ${f.name}`, '#ffb3c6');
        glow.position.y = 0.06; glow.scale.setScalar(1.7); beam.scale.set(2.4, 1.8, 2.4);
        for (const m of [glow, beam]) m.material.userData.outlineParameters = { visible: false };
        g.add(glow, beam, tag);
        this.scene.add(g);
        this.hearts.set(f.id, (h = { g, tag, name: f.name }));
      }
      h.g.position.set(f.x, f.y, f.z);
      const beat = 1 + Math.sin(this.time * (f.busy ? 12 : 4)) * 0.12;
      h.g.children[0].scale.setScalar(1.7 * beat);
      // about as big on the screen from anywhere
      const far = Math.max(1.6, this.camera.position.distanceTo(h.g.position) * 0.2);
      h.tag.scale.set(far, (far * 112) / 512, 1);
      h.tag.position.y = 1.3 + far * 0.12;
    }
  }

  // ---------- effects ----------
  shot(from: THREE.Vector3, ends: number[], w: number) {
    const id = WEAPONS[w].id, beam = id === 'laser' || id === 'freeze';
    const color = id === 'laser' ? 0xff3b5c : id === 'freeze' ? 0x9beaff : id === 'clogger' ? 0x4fe0cc : id === 'zap' ? 0xfff27a : id === 'sniper' || id === 'scout' ? 0xc8f0ff : 0xffe08a;
    for (let i = 0; i + 2 < ends.length; i += 3) {
      const l = this.spareLines.pop() ?? this.newLine();
      const to = new THREE.Vector3(ends[i], ends[i + 1], ends[i + 2]), len = Math.max(0.1, from.distanceTo(to)), t = beam ? 0.045 : id === 'sniper' ? 0.035 : 0.018;
      l.position.copy(from); l.lookAt(to); l.scale.set(t, t, len);
      (l.material as THREE.MeshBasicMaterial).color.set(color);
      l.visible = true;
      this.fx.push({ o: l, life: 0.09, max: 0.09, kind: 'tracer' });
      this.puff(to.x, to.y, to.z, beam ? color : 0xd8d0c0, 1.2, 0.07);
    }
    this.flash(from.x, from.y, from.z, color, 6, 6, 0.06);
  }
  private newLine() {
    const l = new THREE.Mesh(this.lineGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
    l.frustumCulled = false; l.userData.pooled = true;
    this.scene.add(l);
    return l;
  }

  boom(x: number, y: number, z: number, r: number) {
    const m = this.grab(this.boomGeo, 0xffa040, 1);
    m.position.set(x, y, z);
    this.fx.push({ o: m, life: 0.45, max: 0.45, kind: 'boom', s: r });
    this.flash(x, y + 1, z, 0xff9040, 80, r * 5, 0.35);
    for (let i = 0; i < 16; i++) this.puff(x, y, z, i % 3 ? 0x4a4440 : 0xffc04a, 6, 0.2);
  }

  /** A balloon crate coming down for a while, with a light you can see from far away. */
  crate(x: number, y: number, z: number, secs: number) {
    const g = buildDrop();
    g.position.set(x, y + 70, z);
    this.scene.add(g);
    this.fx.push({ o: g, life: secs, max: secs, kind: 'drop', s: y });
  }

  puff(x: number, y: number, z: number, color: number, spd = 2, size = 0.09) {
    if (this.fx.length > 260) return;
    const m = this.grab(this.puffGeo, color, 1);
    m.scale.setScalar(size * (0.7 + Math.random() * 0.6));
    m.position.set(x, y, z);
    const a = Math.random() * Math.PI * 2;
    this.fx.push({ o: m, life: 0.6, max: 0.6, kind: 'puff', vx: Math.cos(a) * spd * Math.random(), vy: 1 + Math.random() * spd, vz: Math.sin(a) * spd * Math.random() });
  }

  private grab(geo: THREE.BufferGeometry, color: number, opacity: number) {
    let m = this.spare.pop();
    if (!m) { m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); m.userData.pooled = true; this.scene.add(m); }
    m.geometry = geo;
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.color.set(color); mat.opacity = opacity;
    m.scale.setScalar(1); m.visible = true;
    return m;
  }

  private flash(x: number, y: number, z: number, color: number, pow: number, dist: number, life: number) {
    let f = this.flashes[0];
    for (const c of this.flashes) if (c.until < f.until) f = c;
    f.l.position.set(x, y, z); f.l.color.set(color); f.l.distance = dist; f.l.intensity = pow;
    f.until = this.time + life;
    this.fx = this.fx.filter((e) => e.o !== f.l);
    this.fx.push({ o: f.l, life, max: life, kind: 'flash', s: pow });
  }

  sparkle(x: number, y: number, z: number, color = 0xffe066, n = 12) { for (let i = 0; i < n; i++) this.puff(x, y + 0.5, z, color, 2.5, 0.07); }

  /** A number (or a few words) that pops up over someone, as big on the screen near or far. */
  text(x: number, y: number, z: number, s: string, color: string, big = false) {
    const cv = document.createElement('canvas'), c = cv.getContext('2d')!, font = "italic 900 88px system-ui, -apple-system, 'Segoe UI', sans-serif";
    c.font = font;
    cv.width = Math.ceil(c.measureText(s).width) + 44; cv.height = 120;
    c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = 20; c.strokeStyle = '#0b1530'; c.strokeText(s, cv.width / 2, 62);
    c.fillStyle = color; c.fillText(s, cv.width / 2, 62);
    const map = new THREE.CanvasTexture(cv);
    map.colorSpace = THREE.SRGBColorSpace;
    const t = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    t.renderOrder = 10;
    const far = Math.max(3, this.camera.position.distanceTo(new THREE.Vector3(x, y, z))), h = far * (big ? 0.105 : 0.08) * Math.tan((this.fov / 2) * (Math.PI / 180)) / Math.tan(35 * (Math.PI / 180));
    t.scale.set((h * cv.width) / cv.height, h, 1);
    t.position.set(x + (Math.random() - 0.5) * 0.7, y + h * 0.7, z);
    this.scene.add(t);
    this.fx.push({ o: t, life: 0.9, max: 0.9, kind: 'text' });
  }

  private fxTick(dt: number) {
    for (const f of this.fx) {
      f.life -= dt;
      const k = Math.max(0, f.life / f.max), o = f.o, m = o as THREE.Mesh, mat = m.material as THREE.MeshBasicMaterial;
      if (f.kind === 'boom') { o.scale.setScalar((f.s ?? 3) * (1 - k * 0.7)); mat.opacity = k * 0.9; }
      else if (f.kind === 'flash') (o as THREE.PointLight).intensity = (f.s ?? 10) * k;
      else if (f.kind === 'tracer') mat.opacity = k;
      else if (f.kind === 'drop') { o.position.y = (f.s ?? 0) + 70 * k; o.rotation.z = Math.sin(this.time * 1.5) * 0.08 * Math.min(1, k * 8); }
      else if (f.kind === 'text') { o.position.y += dt * 1.3; mat.opacity = Math.min(1, k * 2); }
      else {
        if (f.kind === 'puff') f.vy! -= 9 * dt; else o.scale.setScalar(f.s! * (1 + (1 - k) * 3));
        o.position.x += f.vx! * dt; o.position.y += f.vy! * dt; o.position.z += f.vz! * dt;
        mat.opacity = k * 0.9;
      }
      if (f.life > 0) continue;
      if (f.kind === 'flash') { if (this.time >= (this.flashes.find((c) => c.l === o)?.until ?? 0) - 1e-6) (o as THREE.PointLight).intensity = 0; }
      else if (o.userData.pooled) { o.visible = false; (f.kind === 'tracer' ? this.spareLines : this.spare).push(m); }
      else { this.scene.remove(o); if (f.kind === 'text') { mat.map?.dispose(); mat.dispose(); } else this.sparkle(o.position.x, o.position.y, o.position.z, 0xffb02e, 24); }
    }
    this.fx = this.fx.filter((f) => f.life > 0);
  }

  // ---------- camera ----------
  /** Over the shoulder, pulled in when something is in the way. */
  frame(dt: number, cam: { x: number; y: number; z: number; yaw: number; pitch: number; dist: number; side?: number; up?: number; wave?: boolean }) {
    this.time += dt;
    if (Math.abs(this.camera.fov - this.fov) > 0.1) { this.camera.fov += (this.fov - this.camera.fov) * Math.min(1, dt * 12); this.camera.updateProjectionMatrix(); }
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), side = cam.side ?? 0.75;
    const eye = new THREE.Vector3(cam.x, cam.y + (cam.up ?? 1.6), cam.z);
    // step out to the side only as far as there's room
    const room = side ? Math.min(side, this.world.ray(eye.x, eye.y, eye.z, -fz, 0, fx, side + 0.3) - 0.3) : 0;
    eye.x -= fz * Math.max(0, room); eye.z += fx * Math.max(0, room);
    const back = new THREE.Vector3(-fx * cp * cam.dist, -sp * cam.dist + 0.3, -fz * cp * cam.dist);
    let dist = back.length();
    const dir = back.normalize();
    dist = Math.min(dist, Math.max(0.3, this.world.ray(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, dist) - 0.25));
    this.camera.position.copy(eye).addScaledVector(dir, dist);
    const ground = this.world.height(this.camera.position.x, this.camera.position.z);
    this.camera.position.y = Math.max(this.camera.position.y, ground + 0.25, 0.2);
    let far = 30;
    if (cam.wave && this.surf) {
      // stay out of the wave, and from behind it look over the top and down its face
      const c = this.camera.position, { s, at } = this.surf, on = (c.x - s[0]) * s[2] + (c.z - s[1]) * s[3] - at.crest;
      c.y = Math.max(c.y, on < 3 ? at.h + 3.5 : this.waveAt(c.x, c.z) + 1.2);
      far = 9;
    }
    this.camera.lookAt(eye.x + fx * cp * far, eye.y + sp * far, eye.z + fz * cp * far);
    const me = [...this.people.values()].length ? cam : null;
    if (me) { const sx = Math.round(cam.x / 2) * 2, sz = Math.round(cam.z / 2) * 2, sy = Math.max(0, ground); this.sun.target.position.set(sx, sy, sz); this.sun.position.set(sx - 45, sy + 90, sz + 38); }
    const see = this.phone ? 330 : 480;
    for (const c of this.islands.get(this.world)!.far) c.m.visible = Math.hypot(c.x - this.camera.position.x, c.z - this.camera.position.z) < see;
    this.lootTick();
    this.fxTick(dt);
    if (this.useOutline) this.outline.render(this.scene, this.camera); else this.renderer.render(this.scene, this.camera);
    this.adapt(dt);
  }

  /** If frames keep coming slowly, draw a less sharp picture (then no outlines, then no shadows) until it's smooth. */
  private adapt(dt: number) {
    this.slowT = dt > 1 / 42 ? this.slowT + dt : Math.max(0, this.slowT - dt * 0.5);
    if (this.slowT < 1.5) return;
    this.slowT = 0;
    if (this.quality < 3) { this.quality++; this.renderer.setPixelRatio(Math.min(SHARPNESS[this.quality], devicePixelRatio)); this.resize(); }
    else if (this.useOutline) this.useOutline = false;
    else if (this.shadows) { this.shadows = false; this.sun.castShadow = false; }
    else if (this.quality < SHARPNESS.length - 1) { this.quality++; this.renderer.setPixelRatio(Math.min(SHARPNESS[this.quality], devicePixelRatio)); this.resize(); }
  }

  /** Where the middle of the screen points: the first person (not me) or wall along the camera's ray. */
  aimPoint(myId: number, help = 0.42, skip = 0): THREE.Vector3 {
    const o = this.camera.position.clone(), d = this.camera.getWorldDirection(new THREE.Vector3());
    // start past my own body, so a wall behind me never catches the shot
    o.addScaledVector(d, skip);
    let best = this.world.ray(o.x, o.y, o.z, d.x, d.y, d.z, 260), hit: THREE.Vector3 | null = null;
    const c = new THREE.Vector3();
    for (const [id, v] of this.people) {
      if (id === myId || v.ghost || v.mate || !v.rig.root.visible) continue;
      for (const hy of v.low > 0.5 ? [0.3, 0.6, 0.95] : [0.4, 0.85, 1.35]) {
        c.set(v.pos.x, v.pos.y + hy, v.pos.z);
        const tc = c.clone().sub(o).dot(d);
        if (tc < 0 || tc > best) continue;
        const near = o.clone().addScaledVector(d, tc), off = near.distanceTo(c);
        // a bit more help the farther away they are
        if (off < help + tc * 0.02) { best = tc; hit = off < 0.42 ? near : c.clone(); }
      }
    }
    return hit ?? o.addScaledVector(d, best);
  }

  dispose() {
    for (const o of [this.scene, ...[...this.islands.values()].map((i) => i.g)]) o.traverse((q) => { const g = (q as THREE.Mesh).geometry; if (g && !g.userData.keep) g.dispose(); });
    this.renderer.dispose();
  }
}
