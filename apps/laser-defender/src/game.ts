import * as THREE from 'three';
import { Sfx } from './audio';
import { Dungeon, makeRng } from './dungeon';
import { Fx } from './fx';
import { Controller, Input } from './input';
import { Rig, arrowMesh, heartMesh, playerRig, skeletonRig, spiderRig, zombieRig } from './models';
import { gameStarted } from './lab';

export type Kind = 'zombie' | 'spider' | 'skeleton' | 'brute';

interface KindDef { hp: number; speed: number; r: number; dmg: number; score: number }
const KINDS: Record<Kind, KindDef> = {
  zombie: { hp: 42, speed: 1.7, r: 0.45, dmg: 12, score: 10 },
  spider: { hp: 20, speed: 3.6, r: 0.5, dmg: 8, score: 15 },
  skeleton: { hp: 30, speed: 2.2, r: 0.38, dmg: 10, score: 20 },
  brute: { hp: 320, speed: 1.35, r: 0.8, dmg: 28, score: 120 },
};

interface Enemy {
  id: number;
  kind: Kind;
  rig: Rig;
  pos: THREE.Vector3;
  kx: number;
  kz: number;
  hp: number;
  maxHp: number;
  r: number;
  speed: number;
  dmg: number;
  score: number;
  cd: number;
  stun: number;
  flash: number;
  rise: number;
  t: number;
  facing: number;
  state: 'walk' | 'draw' | 'crouch' | 'leap';
  stateT: number;
  lx: number;
  lz: number;
  hitDone: boolean;
  wobble: number;
  /** Guest only: where the host last saw it. */
  nx: number;
  nz: number;
  nf: number;
  by: number;
}

interface Arrow { id: number; mesh: THREE.Mesh; x: number; z: number; dx: number; dz: number; life: number; dmg: number }
interface Heart { id: number; mesh: THREE.Group; x: number; z: number; t: number }
interface Pending { kind: Kind; x: number; z: number; t: number }

export interface Stats {
  laserDps: number;
  heatRate: number;
  pierce: number;
  boltDmg: number;
  boltChains: number;
  boltCd: number;
  maxHp: number;
  speed: number;
  dashCd: number;
  staticDash: boolean;
  thunder: boolean;
  leech: number;
}

export interface Upgrade { id: string; name: string; desc: string; icon: string; once?: boolean; apply: (g: Game) => void }

export const UPGRADES: Upgrade[] = [
  { id: 'lens', icon: '🔴', name: 'Focusing lens', desc: 'Laser damage +30%', apply: (g) => (g.stats.laserDps *= 1.3) },
  { id: 'sink', icon: '❄️', name: 'Heat sink', desc: 'Laser heats up 30% slower', apply: (g) => (g.stats.heatRate *= 0.7) },
  { id: 'prism', icon: '🔺', name: 'Splitting prism', desc: 'Laser burns through one more enemy', apply: (g) => g.stats.pierce++ },
  { id: 'coil', icon: '🌀', name: 'Storm coil', desc: 'Lightning jumps to 2 more enemies', apply: (g) => (g.stats.boltChains += 2) },
  { id: 'cap', icon: '🔋', name: 'Quick capacitor', desc: 'Lightning recharges 25% faster', apply: (g) => (g.stats.boltCd *= 0.75) },
  { id: 'volt', icon: '⚡', name: 'High voltage', desc: 'Lightning damage +40%', apply: (g) => (g.stats.boltDmg *= 1.4) },
  { id: 'plate', icon: '🛡️', name: 'Armour plating', desc: '+25 max health and a full heal', apply: (g) => { g.stats.maxHp += 25; for (const p of g.players) p.hp = g.stats.maxHp; } },
  { id: 'boots', icon: '👢', name: 'Servo boots', desc: 'Move 12% faster, dash recharges sooner', apply: (g) => { g.stats.speed *= 1.12; g.stats.dashCd *= 0.8; } },
  { id: 'static', icon: '💨', name: 'Static dash', desc: 'Dashing shocks every enemy around you', once: true, apply: (g) => (g.stats.staticDash = true) },
  { id: 'thunder', icon: '💥', name: 'Thunderclap', desc: 'Lightning also blasts enemies standing near each target', once: true, apply: (g) => (g.stats.thunder = true) },
  { id: 'leech', icon: '❤️', name: 'Life siphon', desc: 'Every kill heals 2 health', apply: (g) => (g.stats.leech += 2) },
];

const baseStats = (): Stats => ({
  laserDps: 46, heatRate: 26, pierce: 0, boltDmg: 55, boltChains: 3, boltCd: 3.2,
  maxHp: 100, speed: 5, dashCd: 1.0, staticDash: false, thunder: false, leech: 0,
});

const PLAYER_R = 0.42;
const MUZZLE_Y = 1.2;
const RISE_T = 0.7;
const CAM_DIST = 13;
const CAM_H = 13.5;

export type State = 'title' | 'play' | 'pick' | 'pause' | 'dead';
const STATES: State[] = ['title', 'play', 'pick', 'pause', 'dead'];
const KIND_LIST: Kind[] = ['zombie', 'spider', 'skeleton', 'brute'];
const ESTATES: Enemy['state'][] = ['walk', 'draw', 'crouch', 'leap'];

/**
 * Online play: the host runs the whole game. Each guest moves its own hero locally (so moving
 * feels instant) and sends where it is and what it's pressing; the host sends back snapshots of
 * everything else plus the effects and sounds to play.
 */
export type NetMode = 'local' | 'host' | 'guest';

/** What a guest tells the host about its hero, many times a second. */
export interface NetIn {
  x: number;
  z: number;
  f: number;
  ax: number;
  az: number;
  px: number | null;
  pz: number | null;
  fire: boolean;
  ml: number;
  dashing: boolean;
  /** Teleport count the guest has seen; positions from before a teleport are ignored. */
  tp: number;
  bolt: boolean;
  dash: boolean;
}

export interface Snapshot {
  t: 's';
  n: number;
  st: number;
  sc: number;
  w: number;
  k: number;
  left: number;
  p: number[][];
  e: number[][];
  a: number[][];
  h: number[][];
  q: number[][];
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const FX_METHODS = ['burst', 'sparks', 'ring', 'bolt'] as const;
const SFX_METHODS = ['zap', 'hit', 'die', 'hurt', 'bow', 'dash', 'pickup', 'overheat', 'spawn', 'wave', 'upgrade', 'gameOver'] as const;

export const PLAYER_COLORS = [0x3ff4ff, 0xffb02e, 0x7dff5a, 0xff5ad8];
export const PLAYER_CSS = ['#3ff4ff', '#ffb02e', '#7dff5a', '#ff5ad8'];

export class Player {
  rig: Rig;
  pos = new THREE.Vector3();
  hp = 100;
  heat = 0;
  overheated = false;
  boltCd = 0;
  dashCd = 0;
  hurtFlash = 0;
  alive = true;
  facing = 0;
  walkT = 0;
  dashT = 0;
  dashX = 0;
  dashZ = 0;
  invuln = 0;
  heatIdle = 0;
  firing = false;
  aimX = 0;
  aimZ = 1;
  aimPoint: THREE.Vector3 | null = null;
  light: THREE.PointLight;
  laserLight: THREE.PointLight;
  beamCore: THREE.Mesh;
  beamGlow: THREE.Mesh;
  beamTip: THREE.Mesh;
  muzzle = new THREE.Vector3();
  /** Host: the latest input from this player's guest device. */
  net: NetIn | null = null;
  /** Counts host-side teleports (new dungeon, revive). */
  tp = 0;
  /** Guest: the host's latest view of this player. */
  nx = 0;
  nz = 0;
  nf = 0;
  dashing = false;

  constructor(public idx: number, public ctl: Controller | null, public color: number) {
    this.rig = playerRig(color);
    this.light = new THREE.PointLight(color, 6, 6, 1.4);
    this.laserLight = new THREE.PointLight(0xff3355, 0, 6, 1.4);
    const unit = new THREE.BoxGeometry(1, 1, 1);
    this.beamCore = new THREE.Mesh(unit, new THREE.MeshBasicMaterial({ color: 0xffe0e6, toneMapped: false }));
    this.beamGlow = new THREE.Mesh(unit, new THREE.MeshBasicMaterial({ color: 0xff2448, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.beamTip = new THREE.Mesh(unit, this.beamGlow.material);
    this.hideBeam();
  }

  get objects(): THREE.Object3D[] {
    return [this.rig.root, this.light, this.laserLight, this.beamCore, this.beamGlow, this.beamTip];
  }

  hideBeam() {
    this.beamCore.visible = this.beamGlow.visible = this.beamTip.visible = false;
    this.laserLight.intensity = 0;
  }
}

export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
  sfx = new Sfx();
  fx: Fx;
  dungeon!: Dungeon;
  stats = baseStats();
  seed = 0;

  state: State = 'title';
  players: Player[] = [];
  wave = 0;
  score = 0;
  kills = 0;
  picked: string[] = [];

  onPick: (choices: Upgrade[]) => void = () => {};
  onBanner: (text: string, sub?: string) => void = () => {};
  onGameOver: () => void = () => {};

  mode: NetMode = 'local';
  /** Which player this device controls when online as a guest. */
  me = 0;
  /** Host: effects and sounds since the last flush, for the guests to replay. */
  private events: unknown[][] = [];
  /** Host: true while drawing beams, which every guest draws for itself. */
  private quiet = false;
  /** Guest: presses to send to the host with the next input. */
  private wantBolt = false;
  private wantDash = false;
  private lastSnap = -1;
  private nextId = 1;
  private rawFx: Record<string, (...a: any[]) => void> = {};
  private rawSfx: Record<string, (...a: any[]) => void> = {};

  /** Where the camera looks: the middle of the living players. */
  private center = new THREE.Vector3();
  private spread = 0;
  private zoomMul = 1;

  private enemies: Enemy[] = [];
  private arrows: Arrow[] = [];
  private hearts: Heart[] = [];
  private pending: Pending[] = [];
  private queue: Kind[] = [];
  private spawnTimer = 0;
  private clearT = -1;
  private deadT = 0;

  private camTarget = new THREE.Vector3();
  private camAngle = Math.PI / 4;
  private shake = 0;
  private time = 0;
  private hitSoundT = 0;

  private sun: THREE.DirectionalLight;
  private boltLight: THREE.PointLight;
  private arrowProto = arrowMesh();
  private heartProto = heartMesh();
  private ray = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -MUZZLE_Y);
  private v = new THREE.Vector3();
  private v2 = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, public input: Input) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: dpr < 2, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    const bg = 0x07080e;
    this.scene.background = new THREE.Color(bg);
    this.scene.fog = new THREE.Fog(bg, 20, 40);
    this.scene.add(new THREE.HemisphereLight(0x8aa0d8, 0x3a2a20, 1.3));
    this.sun = new THREE.DirectionalLight(0xc8d4ff, 1.6);
    this.sun.castShadow = true;
    const small = Math.min(innerWidth, innerHeight) < 700;
    this.sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -16;
    sc.right = sc.top = 16;
    sc.near = 1;
    sc.far = 60;
    this.sun.shadow.bias = -0.0015;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);

    this.boltLight = new THREE.PointLight(0xa8dcff, 0, 16, 1.2);
    this.scene.add(this.boltLight);

    this.fx = new Fx(this.scene);
    this.wrapForHost();

    this.setPlayers([null]);
    this.newDungeon();
    this.resize();
  }

  private newDungeon(seed = (Math.random() * 1e9) | 0) {
    if (this.dungeon) this.scene.remove(this.dungeon.group);
    this.seed = seed;
    this.dungeon = new Dungeon(makeRng(seed));
    this.scene.add(this.dungeon.group);
    const s = this.dungeon.rooms[0];
    this.players.forEach((p, i) => {
      const a = (i / this.players.length) * Math.PI * 2 + Math.PI / 4;
      const r = this.players.length > 1 ? 1.1 : 0;
      p.pos.set(s.cx + 0.5 + Math.sin(a) * r, 0, s.cz + 0.5 + Math.cos(a) * r);
      this.dungeon.collide(p.pos, PLAYER_R);
      p.tp++;
      p.nx = p.pos.x;
      p.nz = p.pos.z;
    });
    this.updateCenter();
    this.camTarget.copy(this.center);
    this.dungeon.updateFlow(this.living.map((p) => p.pos));
  }

  /** Replace the players. One entry per player: its controller (null for the title-screen hero). */
  setPlayers(ctls: (Controller | null)[]) {
    for (const p of this.players) this.scene.remove(...p.objects);
    this.players = ctls.map((c, i) => new Player(i, c, PLAYER_COLORS[i]));
    for (const p of this.players) this.scene.add(...p.objects);
  }

  get living() {
    return this.players.filter((p) => p.alive);
  }

  get solo() {
    return this.players.length === 1;
  }

  private updateCenter() {
    const live = this.living.length ? this.living : this.players;
    this.center.set(0, 0, 0);
    for (const p of live) this.center.add(p.pos);
    this.center.divideScalar(live.length);
    let spread = 0;
    for (const p of live) spread = Math.max(spread, Math.hypot(p.pos.x - this.center.x, p.pos.z - this.center.z));
    this.spread = spread;
  }

  /** The living player nearest a point. */
  private nearest(x: number, z: number): Player | null {
    let best: Player | null = null, bd = Infinity;
    for (const p of this.players) {
      if (!p.alive) continue;
      const d = (p.pos.x - x) ** 2 + (p.pos.z - z) ** 2;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------------- run lifecycle ----------------

  start(ctls?: (Controller | null)[], seed?: number) {
    gameStarted();
    if (ctls) this.setPlayers(ctls);
    for (const e of this.enemies) this.removeEnemy(e);
    this.enemies = [];
    for (const a of this.arrows) this.scene.remove(a.mesh);
    this.arrows = [];
    for (const h of this.hearts) this.scene.remove(h.mesh);
    this.hearts = [];
    this.pending = [];
    this.queue = [];
    this.newDungeon(seed);
    this.stats = baseStats();
    this.picked = [];
    for (const p of this.players) {
      p.hp = this.stats.maxHp;
      p.alive = true;
      p.heat = 0;
      p.overheated = false;
      p.boltCd = p.dashCd = p.invuln = p.dashT = 0;
      p.hurtFlash = 0;
      p.rig.root.visible = true;
      p.light.intensity = 6;
    }
    this.wave = 0;
    this.score = 0;
    this.kills = 0;
    this.camAngle = Math.PI / 4;
    this.input.reset();
    this.state = 'play';
    this.lastSnap = -1;
    if (this.mode !== 'guest') this.nextWave();
  }

  private nextWave() {
    this.wave++;
    const n = this.wave;
    const q: Kind[] = [];
    // More players, more dead.
    const crowd = 1 + (this.players.length - 1) * 0.55;
    const zombies = Math.round((4 + n * 2) * crowd);
    const spiders = n >= 2 ? Math.round((2 + (n - 2) * 2) * crowd) : 0;
    const skels = n >= 3 ? Math.round((1 + Math.floor((n - 3) * 1.5)) * crowd) : 0;
    for (let i = 0; i < zombies; i++) q.push('zombie');
    for (let i = 0; i < spiders; i++) q.push('spider');
    for (let i = 0; i < skels; i++) q.push('skeleton');
    for (let i = q.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [q[i], q[j]] = [q[j], q[i]];
    }
    if (n % 5 === 0) for (let i = 0; i < (n / 5) * Math.ceil(this.players.length / 2); i++) q.push('brute');
    this.queue = q;
    this.spawnTimer = 1.6;
    this.clearT = -1;
    this.onBanner(`Wave ${n}`, n % 5 === 0 ? 'A brute is coming' : n === 2 ? 'Spiders!' : n === 3 ? 'Skeleton archers' : undefined);
    this.sfx.wave();
  }

  choose(u: Upgrade) {
    u.apply(this);
    this.picked.push(u.id);
    const anchor = this.living[0];
    for (const p of this.players) {
      if (p.alive) {
        p.hp = Math.min(this.stats.maxHp, p.hp + this.stats.maxHp * 0.25);
      } else if (anchor) {
        // Fallen players come back for the next wave.
        p.alive = true;
        p.hp = this.stats.maxHp * 0.5;
        p.heat = 0;
        p.overheated = false;
        p.invuln = 1.5;
        p.pos.set(anchor.pos.x + 0.6, 0, anchor.pos.z + 0.6);
        this.dungeon.collide(p.pos, PLAYER_R);
        p.tp++;
        p.rig.root.visible = true;
        p.light.intensity = 6;
        this.fx.ring(p.pos.x, p.pos.z, p.color, 1.6, 0.6);
      }
    }
    this.sfx.upgrade();
    this.state = 'play';
    this.nextWave();
  }

  private rollUpgrades(): Upgrade[] {
    const pool = UPGRADES.filter((u) => !(u.once && this.picked.includes(u.id)));
    const out: Upgrade[] = [];
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return out;
  }

  get remaining() {
    if (this.mode === 'guest') return this.guestLeft;
    return this.queue.length + this.pending.length + this.enemies.length;
  }


  // ---------------- frame ----------------

  frame(dt: number) {
    dt = Math.min(dt, 1 / 20);
    this.time += dt;
    if (this.mode === 'guest' && this.state !== 'title') this.guestUpdate(dt);
    else if (this.state === 'play') this.update(dt);
    else if (this.state === 'dead') {
      this.deadT += dt;
      this.updateEnemies(dt);
      this.fx.update(dt);
      if (this.deadT > 1.8 && this.deadT - dt <= 1.8) this.onGameOver();
    } else if (this.state === 'title') {
      this.camAngle += dt * 0.12;
      for (const p of this.players) this.animatePlayer(p, dt, 0, false);
      this.fx.update(dt);
    }
    this.dungeon.animate(this.time);
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }

  private camVectors() {
    const a = this.camAngle;
    return { fx: -Math.sin(a), fz: -Math.cos(a), rx: Math.cos(a), rz: -Math.sin(a) };
  }

  private update(dt: number) {
    const { fx, fz, rx, rz } = this.camVectors();

    for (const p of this.players) {
      if (p.alive) this.updatePlayer(p, dt, fx, fz, rx, rz);
      else p.hideBeam();
    }
    this.leash();
    this.dungeon.updateFlow(this.living.map((p) => p.pos));

    let anyFiring = false, heat = 0;
    for (const p of this.players) {
      if (!p.alive) continue;
      this.updateLaser(p, dt);
      if (p.firing) { anyFiring = true; heat = Math.max(heat, p.heat); }
    }
    this.sfx.laser(anyFiring, heat);

    // ---- world
    this.updateSpawns(dt);
    this.updateEnemies(dt);
    this.updateArrows(dt);
    this.updateHearts(dt);
    this.fx.update(dt);

    for (const p of this.players) {
      p.invuln -= dt;
      p.hurtFlash = Math.max(0, p.hurtFlash - dt * 2.5);
      p.rig.mat.emissive.setRGB(p.invuln > 0 && p.dashT <= 0 && Math.sin(this.time * 40) > 0 ? 0.5 : 0, 0, 0);
    }

    const bl = this.boltLight;
    bl.intensity = Math.max(0, bl.intensity - dt * 120);

    // ---- wave clear
    if (this.remaining === 0 && this.state === 'play') {
      if (this.clearT < 0) {
        this.clearT = 0;
        this.onBanner(`Wave ${this.wave} cleared`, this.players.some((p) => !p.alive) ? 'Fallen players return next wave' : undefined);
      }
      this.clearT += dt;
      if (this.clearT > 1.6) {
        this.state = 'pick';
        for (const p of this.players) {
          p.firing = false;
          p.hideBeam();
        }
        this.sfx.laser(false);
        this.onPick(this.rollUpgrades());
      }
    }
  }

  private updatePlayer(p: Player, dt: number, fx: number, fz: number, rx: number, rz: number) {
    if (p.net) return this.updateRemote(p, p.net, dt);
    const ctl = p.ctl;
    if (!ctl) return;

    // ---- movement
    const m = ctl.move();
    let mx = rx * m.x - fx * m.y;
    let mz = rz * m.x - fz * m.y;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }

    if (ctl.takeDash() && p.dashCd <= 0) {
      let dx = mx, dz = mz;
      if (Math.hypot(dx, dz) < 0.1) { dx = Math.sin(p.facing); dz = Math.cos(p.facing); }
      const l = Math.hypot(dx, dz);
      p.dashX = dx / l;
      p.dashZ = dz / l;
      p.dashT = 0.18;
      p.dashCd = this.stats.dashCd;
      p.invuln = Math.max(p.invuln, 0.3);
      this.sfx.dash();
      if (this.mode === 'guest') this.wantDash = true;
      else if (this.stats.staticDash) this.staticShock(p);
    }
    p.dashCd -= dt;
    if (p.dashT > 0) {
      p.dashT -= dt;
      p.pos.x += p.dashX * 15 * dt;
      p.pos.z += p.dashZ * 15 * dt;
      this.fx.glows.spawn(p.pos.x, 0.6 + Math.random() * 0.8, p.pos.z, 0, 0, 0, 0.3, 0.18, p.color);
    } else {
      const sp = this.stats.speed * (p.firing ? 0.8 : 1);
      p.pos.x += mx * sp * dt;
      p.pos.z += mz * sp * dt;
    }
    this.dungeon.collide(p.pos, PLAYER_R);

    // ---- aim
    p.aimPoint = null;
    const stick = ctl.stickAim();
    if (stick) {
      const ax = rx * stick.x - fx * stick.y;
      const az = rz * stick.x - fz * stick.y;
      const l = Math.hypot(ax, az);
      p.aimX = ax / l;
      p.aimZ = az / l;
    } else if (ctl.mouseAim()) {
      const inp = this.input;
      const ndc = new THREE.Vector2((inp.mouseX / innerWidth) * 2 - 1, -(inp.mouseY / innerHeight) * 2 + 1);
      this.ray.setFromCamera(ndc, this.camera);
      const hit = this.ray.ray.intersectPlane(this.plane, this.v);
      if (hit) {
        const dx = hit.x - p.pos.x, dz = hit.z - p.pos.z;
        const l = Math.hypot(dx, dz);
        if (l > 0.05) { p.aimX = dx / l; p.aimZ = dz / l; }
        p.aimPoint = hit.clone();
      }
    } else if (ml > 0.1) {
      p.aimX = mx / ml;
      p.aimZ = mz / ml;
    } else if (!p.firing) {
      p.aimX = Math.sin(p.facing);
      p.aimZ = Math.cos(p.facing);
    }
    const assist = ctl.assist();
    if (assist > 0 && !p.aimPoint) this.assistAim(p, assist);

    p.firing = ctl.firing() && !p.overheated;
    // Face where you're walking; turn to the aim only while the laser is firing.
    const wantFace = p.firing ? Math.atan2(p.aimX, p.aimZ) : ml > 0.1 ? Math.atan2(mx, mz) : p.facing;
    p.facing = turn(p.facing, wantFace, dt * (p.firing ? 30 : 14));

    this.animatePlayer(p, dt, p.dashT > 0 ? 1.6 : ml, p.firing);

    // ---- lightning
    p.boltCd -= dt;
    if (ctl.takeBolt()) {
      if (this.mode !== 'guest') this.castBolt(p);
      else if (p.boltCd <= 0) this.wantBolt = true;
    }
  }

  /** Host: a guest's hero. The guest moved it; the host applies its presses. */
  private updateRemote(p: Player, n: NetIn, dt: number) {
    if (n.tp === p.tp) {
      p.pos.x = n.x;
      p.pos.z = n.z;
      this.dungeon.collide(p.pos, PLAYER_R);
    }
    p.facing = n.f;
    p.aimX = n.ax;
    p.aimZ = n.az;
    p.aimPoint = n.px !== null && n.pz !== null ? new THREE.Vector3(n.px, MUZZLE_Y, n.pz) : null;
    p.dashCd -= dt;
    if (n.dash) {
      n.dash = false;
      p.dashCd = this.stats.dashCd;
      p.invuln = Math.max(p.invuln, 0.3);
      if (this.stats.staticDash) this.staticShock(p);
    }
    p.dashing = n.dashing;
    if (n.dashing) this.fx.glows.spawn(p.pos.x, 0.6 + Math.random() * 0.8, p.pos.z, 0, 0, 0, 0.3, 0.18, p.color);
    p.firing = n.fire && !p.overheated;
    this.animatePlayer(p, dt, n.dashing ? 1.6 : n.ml, p.firing);
    p.boltCd -= dt;
    if (n.bolt) {
      n.bolt = false;
      this.castBolt(p);
    }
  }

  /** Keep everyone on screen: nobody can wander too far from the group. */
  private leash() {
    this.updateCenter();
    const live = this.living;
    if (live.length < 2) return;
    const MAX = 9;
    for (const p of live) {
      // Guests leash their own hero (see guestUpdate).
      if (p.net || (this.mode === 'guest' && p.idx !== this.me)) continue;
      const dx = p.pos.x - this.center.x, dz = p.pos.z - this.center.z;
      const d = Math.hypot(dx, dz);
      if (d > MAX) {
        p.pos.x = this.center.x + (dx / d) * MAX;
        p.pos.z = this.center.z + (dz / d) * MAX;
        this.dungeon.collide(p.pos, PLAYER_R);
      }
    }
    this.updateCenter();
  }

  private assistAim(p: Player, cone: number) {
    // Nudge stick aim onto an enemy that's nearly in line.
    let best: Enemy | null = null, bestA = cone;
    for (const e of this.enemies) {
      if (e.rise > 0.3) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 14 || d < 0.3) continue;
      const a = Math.acos(Math.max(-1, Math.min(1, (dx * p.aimX + dz * p.aimZ) / d)));
      if (a < bestA && this.dungeon.los(p.pos.x, p.pos.z, e.pos.x, e.pos.z)) { bestA = a; best = e; }
    }
    if (best) {
      const dx = best.pos.x - p.pos.x, dz = best.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      p.aimX = dx / d;
      p.aimZ = dz / d;
    }
  }

  private animatePlayer(p: Player, dt: number, speed: number, firing: boolean) {
    const r = p.rig;
    r.root.position.copy(p.pos);
    r.root.rotation.y = p.facing;
    if (speed > 0.05) p.walkT += dt * (6 + speed * 6);
    const sw = Math.sin(p.walkT) * 0.7 * Math.min(1, speed);
    r.legL!.rotation.x = sw;
    r.legR!.rotation.x = -sw;
    r.armL!.rotation.x = -sw * 0.8;
    r.body.position.y = Math.abs(Math.cos(p.walkT)) * 0.06 * Math.min(1, speed);
    const armTarget = firing ? -Math.PI / 2 : sw * 0.8;
    r.armR!.rotation.x += (armTarget - r.armR!.rotation.x) * Math.min(1, dt * 25);
    r.head!.rotation.y = Math.sin(this.time * 0.7 + p.idx) * 0.08;
    p.light.position.set(p.pos.x, 1.6, p.pos.z);
  }

  private updateLaser(p: Player, dt: number) {
    this.updateHeat(p, dt);
    this.quiet = true;
    this.drawBeam(p, dt, true);
    this.quiet = false;
  }

  private updateHeat(p: Player, dt: number) {
    const s = this.stats;
    if (p.firing) {
      p.heat += s.heatRate * dt;
      p.heatIdle = 0;
      if (p.heat >= 100) {
        p.heat = 100;
        p.overheated = true;
        p.firing = false;
        this.sfx.overheat();
        this.fx.sparks(p.pos.x, 1.2, p.pos.z, 0xffffff, 14, 3);
      }
    } else {
      p.heatIdle += dt;
      if (p.heatIdle > 0.25 || p.overheated) p.heat = Math.max(0, p.heat - (p.overheated ? 45 : 38) * dt);
      if (p.overheated && p.heat <= 20) p.overheated = false;
    }
  }

  /** Draw a player's beam. Only the host (or a local game) deals its damage. */
  private drawBeam(p: Player, dt: number, harm: boolean) {
    const s = this.stats;
    if (!p.firing) {
      p.hideBeam();
      return;
    }

    p.rig.root.updateMatrixWorld(true);
    p.rig.muzzle!.getWorldPosition(p.muzzle);
    const ox = p.muzzle.x, oz = p.muzzle.z;
    let dx = p.aimX, dz = p.aimZ;
    if (p.aimPoint) {
      const ax = p.aimPoint.x - ox, az = p.aimPoint.z - oz;
      const al = Math.hypot(ax, az);
      if (al > 1.2) { dx = ax / al; dz = az / al; }
    }
    // Don't start the beam inside a wall when hugging one.
    const startBlocked = this.dungeon.solidAt(ox, oz);
    const wall = startBlocked ? 0 : this.dungeon.raycast(ox, oz, dx, dz, 22);
    const hits: { e: Enemy; t: number }[] = [];
    for (const e of this.enemies) {
      if (e.rise > RISE_T * 0.6) continue;
      const cx = e.pos.x - ox, cz = e.pos.z - oz;
      const t = cx * dx + cz * dz;
      if (t < -e.r) continue;
      const p2 = cx * cx + cz * cz - t * t;
      const rr = e.r * 1.15;
      if (p2 > rr * rr) continue;
      const th = Math.max(0, t - Math.sqrt(rr * rr - p2));
      if (th < wall) hits.push({ e, t: th });
    }
    hits.sort((a, b) => a.t - b.t);
    let end = wall;
    const n = Math.min(hits.length, 1 + s.pierce);
    for (let i = 0; i < n; i++) {
      const { e, t } = hits[i];
      if (harm) this.damage(e, s.laserDps * dt, dx * 0.8, dz * 0.8, p);
      if (Math.random() < dt * 20) this.fx.sparks(ox + dx * t, MUZZLE_Y, oz + dz * t, 0xff5a70, 2, 4);
      if (i === n - 1 && n === 1 + s.pierce) end = t;
    }
    if (hits.length && (this.hitSoundT -= dt) <= 0) {
      this.sfx.hit();
      this.hitSoundT = 0.09;
    }
    const ex = ox + dx * end, ez = oz + dz * end;
    const y = p.muzzle.y;
    const flick = 0.85 + Math.random() * 0.3;
    for (const [mesh, w] of [[p.beamCore, 0.06], [p.beamGlow, 0.2 * flick]] as const) {
      mesh.visible = true;
      mesh.position.set((ox + ex) / 2, y, (oz + ez) / 2);
      mesh.lookAt(ex, y, ez);
      mesh.scale.set(w, w, Math.max(0.01, end));
    }
    p.beamTip.visible = true;
    p.beamTip.position.set(ex, y, ez);
    p.beamTip.rotation.set(this.time * 9, this.time * 7, 0);
    p.beamTip.scale.setScalar(0.35 * flick);
    p.laserLight.position.set(ex - dx * 0.4, y, ez - dz * 0.4);
    p.laserLight.intensity = 10 * flick;
    if (Math.random() < dt * 30) this.fx.sparks(ex, y, ez, 0xff8090, 1, 3);
  }

  private castBolt(p: Player) {
    if (p.boltCd > 0) return;
    const s = this.stats;
    p.rig.root.updateMatrixWorld(true);
    p.rig.muzzle!.getWorldPosition(p.muzzle);
    const origin = p.muzzle.clone();
    const range = 10;
    let first: Enemy | null = null, bestScore = Infinity;
    for (const e of this.enemies) {
      if (e.rise > RISE_T * 0.6) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > range) continue;
      const a = Math.acos(Math.max(-1, Math.min(1, (dx * p.aimX + dz * p.aimZ) / Math.max(d, 0.01))));
      const score = d * (1 + a * 1.6) + (a > 1.1 ? 8 : 0);
      if (score < bestScore && this.dungeon.los(p.pos.x, p.pos.z, e.pos.x, e.pos.z)) { bestScore = score; first = e; }
    }
    this.sfx.zap();
    this.addShake(0.18);
    if (!first) {
      // Nothing to hit: crack the floor ahead, short cooldown.
      const d = this.dungeon.raycast(p.pos.x, p.pos.z, p.aimX, p.aimZ, 6);
      const pt = new THREE.Vector3(p.pos.x + p.aimX * d, 0.05, p.pos.z + p.aimZ * d);
      this.fx.bolt(origin, pt);
      this.fx.bolt(pt.clone().add(new THREE.Vector3(0.3, 9, -0.2)), pt, 0x9ad8ff, 0.09);
      this.fx.sparks(pt.x, 0.2, pt.z, 0xbfe6ff, 16, 5);
      this.fx.ring(pt.x, pt.z, 0x9ad8ff, 1.5);
      this.flashBolt(pt);
      p.boltCd = 0.6;
      return;
    }
    const chain: Enemy[] = [first];
    let cur = first;
    for (let i = 0; i < s.boltChains; i++) {
      let next: Enemy | null = null, bd = 5.5;
      for (const e of this.enemies) {
        if (chain.includes(e) || e.rise > RISE_T * 0.6) continue;
        const d = e.pos.distanceTo(cur.pos);
        if (d < bd && this.dungeon.los(cur.pos.x, cur.pos.z, e.pos.x, e.pos.z)) { bd = d; next = e; }
      }
      if (!next) break;
      chain.push(next);
      cur = next;
    }
    let from = origin;
    const top = new THREE.Vector3(first.pos.x + 0.4, 10, first.pos.z - 0.3);
    const firstHit = new THREE.Vector3(first.pos.x, 0.9, first.pos.z);
    this.fx.bolt(top, firstHit, 0xb8e4ff, 0.1, 0.3);
    chain.forEach((e, i) => {
      const to = new THREE.Vector3(e.pos.x, 0.8 + (e.kind === 'spider' ? -0.3 : 0.2), e.pos.z);
      this.fx.bolt(from, to, 0x9ad8ff, i === 0 ? 0.08 : 0.06);
      this.fx.sparks(to.x, to.y, to.z, 0xcfeeff, 10, 5);
      this.fx.ring(to.x, to.z, 0x9ad8ff, 1.2);
      const dmg = s.boltDmg * (i === 0 ? 1 : 0.85);
      const kd = Math.hypot(e.pos.x - from.x, e.pos.z - from.z) || 1;
      e.stun = Math.max(e.stun, 0.7);
      this.damage(e, dmg, ((e.pos.x - from.x) / kd) * 4, ((e.pos.z - from.z) / kd) * 4, p);
      if (s.thunder) {
        this.fx.ring(to.x, to.z, 0xffffff, 2.2, 0.35);
        for (const o of this.enemies) {
          if (o === e || chain.includes(o)) continue;
          const d = o.pos.distanceTo(e.pos);
          if (d < 2.2) this.damage(o, dmg * 0.5, ((o.pos.x - e.pos.x) / d) * 5, ((o.pos.z - e.pos.z) / d) * 5, p);
        }
      }
      from = to;
    });
    this.flashBolt(firstHit);
    p.boltCd = s.boltCd;
  }

  private staticShock(p: Player) {
    let any = false;
    for (const e of this.enemies) {
      if (e.rise > RISE_T * 0.6) continue;
      const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
      if (d > 3) continue;
      any = true;
      this.fx.bolt(new THREE.Vector3(p.pos.x, 1, p.pos.z), new THREE.Vector3(e.pos.x, 0.8, e.pos.z), p.color, 0.05, 0.18);
      e.stun = Math.max(e.stun, 0.4);
      this.damage(e, 22, ((e.pos.x - p.pos.x) / (d || 1)) * 5, ((e.pos.z - p.pos.z) / (d || 1)) * 5, p);
    }
    if (any) {
      this.fx.ring(p.pos.x, p.pos.z, p.color, 3, 0.35);
      this.sfx.zap();
    }
  }

  private flashBolt(p: THREE.Vector3) {
    this.boltLight.position.set(p.x, 2.5, p.z);
    this.boltLight.intensity = 40;
    this.record(['l', r2(p.x), r2(p.z)]);
  }

  private addShake(v: number) {
    this.shake = Math.max(this.shake, v);
    this.record(['k', v]);
  }

  // ---------------- enemies ----------------

  private updateSpawns(dt: number) {
    this.spawnTimer -= dt;
    const maxAlive = Math.min(40 + (this.players.length - 1) * 8, Math.round((10 + this.wave * 2) * (1 + (this.players.length - 1) * 0.4)));
    if (this.spawnTimer <= 0 && this.queue.length && this.enemies.length + this.pending.length < maxAlive) {
      const group = Math.min(this.queue.length, 1 + Math.floor(Math.random() * Math.min(4, 1 + this.wave / 2)));
      const p = this.dungeon.spawnPoint(11, 26);
      if (p) {
        for (let i = 0; i < group; i++) {
          const kind = this.queue.shift()!;
          let x = p.x + (Math.random() - 0.5) * 1.6, z = p.z + (Math.random() - 0.5) * 1.6;
          if (this.dungeon.solidAt(x, z)) { x = p.x; z = p.z; }
          this.pending.push({ kind, x, z, t: 0.9 });
          this.fx.ring(x, z, kind === 'brute' ? 0xff4422 : 0x9b5cff, kind === 'brute' ? 2 : 1, 0.9);
        }
        this.sfx.spawn();
      }
      this.spawnTimer = Math.max(0.35, 1.5 - this.wave * 0.08);
    }
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      p.t -= dt;
      if (Math.random() < dt * 25) this.fx.glows.spawn(p.x + (Math.random() - 0.5), 0.1, p.z + (Math.random() - 0.5), 0, 1.5, 0, 0.6, 0.1, 0xa070ff);
      if (p.t <= 0) {
        this.pending.splice(i, 1);
        this.spawnEnemy(p.kind, p.x, p.z);
      }
    }
  }

  private spawnEnemy(kind: Kind, x: number, z: number) {
    const def = KINDS[kind];
    const rig = kind === 'spider' ? spiderRig() : kind === 'skeleton' ? skeletonRig() : zombieRig(kind === 'brute');
    const hpScale = (1 + (this.wave - 1) * 0.09) * (1 + (this.players.length - 1) * 0.15);
    const e: Enemy = {
      id: this.nextId++, nx: x, nz: z, nf: 0, by: 0,
      kind, rig, pos: rig.root.position, kx: 0, kz: 0,
      hp: def.hp * hpScale, maxHp: def.hp * hpScale, r: def.r,
      speed: def.speed * (0.9 + Math.random() * 0.2) * (1 + Math.min(0.3, this.wave * 0.02)),
      dmg: def.dmg, score: def.score, cd: 0.5 + Math.random(), stun: 0, flash: 0, rise: RISE_T,
      t: Math.random() * 10, facing: Math.atan2(this.center.x - x, this.center.z - z), state: 'walk', stateT: 0,
      lx: 0, lz: 0, hitDone: false, wobble: Math.random() * 10,
    };
    e.pos.set(x, -1.6, z);
    rig.root.rotation.y = e.facing;
    this.scene.add(rig.root);
    this.enemies.push(e);
    this.fx.burst(x, 0, z, [0x3b3a3e, 0x55555c], 8, 2, 0.1);
  }

  private removeEnemy(e: Enemy) {
    this.scene.remove(e.rig.root);
    e.rig.root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    e.rig.mat.dispose();
  }

  private damage(e: Enemy, amount: number, kx: number, kz: number, by: Player) {
    if (e.hp <= 0) return;
    e.hp -= amount;
    e.flash = 1;
    const heavy = e.kind === 'brute' ? 0.15 : 1;
    e.kx += kx * heavy;
    e.kz += kz * heavy;
    if (e.hp <= 0) this.kill(e, by);
  }

  private kill(e: Enemy, by: Player) {
    const big = e.kind === 'brute';
    this.fx.burst(e.pos.x, big ? 0.6 : 0.2, e.pos.z, e.rig.palette, big ? 60 : e.kind === 'spider' ? 18 : 24, big ? 6 : 4, big ? 0.24 : 0.14);
    this.fx.sparks(e.pos.x, 0.8, e.pos.z, 0xffffff, 6, 4);
    this.sfx.die(big);
    this.kills++;
    this.score += Math.round(e.score * (1 + (this.wave - 1) * 0.1));
    if (this.stats.leech && by.alive) by.hp = Math.min(this.stats.maxHp, by.hp + this.stats.leech);
    if (big || Math.random() < 0.09) this.dropHeart(e.pos.x, e.pos.z);
    if (big) this.addShake(0.4);
    this.removeEnemy(e);
    this.enemies.splice(this.enemies.indexOf(e), 1);
  }

  private updateEnemies(dt: number) {
    const alive = this.state === 'play';
    const step = this.v2;
    for (const e of this.enemies) {
      e.t += dt;
      const rig = e.rig;
      if (e.flash > 0) {
        e.flash = Math.max(0, e.flash - dt * 8);
        rig.mat.emissive.setRGB(e.flash, e.flash * (e.stun > 0 ? 1 : 0.8), e.flash * (e.stun > 0 ? 1.2 : 0.8));
      }
      if (e.rise > 0) {
        e.rise -= dt;
        e.pos.y = -1.6 * Math.max(0, e.rise / RISE_T) ** 2 * (e.kind === 'spider' ? 0.7 : 1);
        if (Math.random() < dt * 20) this.fx.chunks.spawn(e.pos.x, 0.05, e.pos.z, (Math.random() - 0.5) * 3, 3, (Math.random() - 0.5) * 3, 0.6, 0.08, 0x4d4d55);
        continue;
      }
      // Go for the nearest living player.
      const target = this.nearest(e.pos.x, e.pos.z) ?? this.players[0];
      const px = target.pos.x, pz = target.pos.z;
      const dx = px - e.pos.x, dz = pz - e.pos.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      let vx = 0, vz = 0;
      let face = Math.atan2(dx, dz);
      let moving = 0;

      if (e.stun > 0) {
        e.stun -= dt;
        rig.root.rotation.z = Math.sin(e.t * 50) * 0.06;
        if (Math.random() < dt * 8) this.fx.sparks(e.pos.x, 0.9, e.pos.z, 0x9ad8ff, 1, 2);
      } else if (alive) {
        rig.root.rotation.z = 0;
        const seen = dist < 12 && this.dungeon.los(e.pos.x, e.pos.z, px, pz);
        // Path direction: straight at the player when visible, otherwise follow the flow field.
        let tx = dx / dist, tz = dz / dist;
        if (!seen && this.dungeon.nextStep(e.pos.x, e.pos.z, step)) {
          const sx = step.x - e.pos.x, sz = step.z - e.pos.z;
          const sl = Math.hypot(sx, sz) || 1;
          tx = sx / sl;
          tz = sz / sl;
        }
        e.cd -= dt;
        if (e.kind === 'zombie' || e.kind === 'brute') {
          vx = tx * e.speed;
          vz = tz * e.speed;
          moving = 1;
          if (dist < e.r + PLAYER_R + 0.3 && e.cd <= 0) {
            e.cd = e.kind === 'brute' ? 1.5 : 1.1;
            e.stateT = 0.25;
            this.hurt(target, e.dmg, dx / dist, dz / dist);
          }
          if (e.stateT > 0) {
            e.stateT -= dt;
            vx *= 0.2; vz *= 0.2;
          }
          if (!seen) face = Math.atan2(tx, tz);
        } else if (e.kind === 'spider') {
          if (e.state === 'walk') {
            const zig = Math.sin(e.t * 3 + e.wobble) * 0.6;
            vx = (tx - tz * zig) * e.speed;
            vz = (tz + tx * zig) * e.speed;
            moving = 1;
            face = Math.atan2(vx, vz);
            if (seen && dist < 4.5 && e.cd <= 0) {
              e.state = 'crouch';
              e.stateT = 0.3;
            }
          } else if (e.state === 'crouch') {
            e.stateT -= dt;
            rig.body.position.y = -0.08;
            if (e.stateT <= 0) {
              e.state = 'leap';
              e.stateT = 0.38;
              e.lx = dx / dist;
              e.lz = dz / dist;
              e.hitDone = false;
            }
          } else {
            e.stateT -= dt;
            vx = e.lx * 10;
            vz = e.lz * 10;
            face = Math.atan2(e.lx, e.lz);
            rig.body.position.y = Math.sin((1 - e.stateT / 0.38) * Math.PI) * 0.8;
            if (!e.hitDone && dist < e.r + PLAYER_R + 0.2) {
              e.hitDone = true;
              this.hurt(target, e.dmg, e.lx, e.lz);
            }
            if (e.stateT <= 0) {
              e.state = 'walk';
              rig.body.position.y = 0;
              e.cd = 1.8 + Math.random() * 1.2;
            }
          }
          if (e.state === 'walk' && dist < e.r + PLAYER_R + 0.2 && e.cd <= 0.8) {
            e.cd = 1.3;
            this.hurt(target, e.dmg * 0.6, dx / dist, dz / dist);
          }
        } else {
          // Skeleton archer: keep distance, draw, loose.
          if (e.state === 'draw') {
            e.stateT -= dt;
            if (e.stateT <= 0) {
              e.state = 'walk';
              e.cd = 2.2 + Math.random() * 0.9;
              if (seen) this.shootArrow(e, dx / dist, dz / dist);
            }
          } else if (seen && dist < 11) {
            const strafe = Math.sin(e.t * 0.9 + e.wobble) > 0 ? 1 : -1;
            const away = dist < 4.5 ? -1 : dist > 8 ? 1 : 0;
            vx = (tx * away - tz * strafe * 0.6) * e.speed;
            vz = (tz * away + tx * strafe * 0.6) * e.speed;
            moving = 1;
            if (e.cd <= 0) {
              e.state = 'draw';
              e.stateT = 0.6;
            }
          } else {
            vx = tx * e.speed;
            vz = tz * e.speed;
            moving = 1;
            face = Math.atan2(tx, tz);
          }
        }
      }

      e.pos.x += (vx + e.kx) * dt;
      e.pos.z += (vz + e.kz) * dt;
      const decay = Math.pow(0.002, dt);
      e.kx *= decay;
      e.kz *= decay;
      e.pos.y = 0;
      e.facing = turn(e.facing, face, dt * 8);
      rig.root.rotation.y = e.facing;

      this.animateEnemy(e, dt, moving ? Math.hypot(vx, vz) : 0);
    }

    // Separation, then walls.
    const es = this.enemies;
    for (let i = 0; i < es.length; i++) {
      const a = es[i];
      if (a.rise > 0) continue;
      for (let j = i + 1; j < es.length; j++) {
        const b = es[j];
        if (b.rise > 0) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const min = a.r + b.r;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const push = (min - d) * 0.5;
          const wa = a.kind === 'brute' ? 0.1 : 1, wb = b.kind === 'brute' ? 0.1 : 1;
          a.pos.x -= (dx / d) * push * wa; a.pos.z -= (dz / d) * push * wa;
          b.pos.x += (dx / d) * push * wb; b.pos.z += (dz / d) * push * wb;
        }
      }
      // Don't stand inside a player.
      if (alive) {
        for (const p of this.players) {
          if (!p.alive) continue;
          const dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z;
          const min = a.r + PLAYER_R;
          const d = Math.hypot(dx, dz);
          if (d < min && d > 1e-4) {
            a.pos.x = p.pos.x + (dx / d) * min;
            a.pos.z = p.pos.z + (dz / d) * min;
          }
        }
      }
      this.dungeon.collide(a.pos, a.r);
    }
  }

  private animateEnemy(e: Enemy, dt: number, sp: number) {
    const rig = e.rig;
    if (rig.legs) {
      const k = e.t * (8 + sp * 3);
      rig.legs.forEach((l, i) => {
        const ph = k + (i % 2 ? Math.PI : 0) + (i >= 4 ? Math.PI / 2 : 0);
        l.rotation.y = (l.userData.baseY as number) + Math.sin(ph) * 0.35 * Math.min(1, sp);
        l.rotation.z = Math.max(0, Math.cos(ph)) * 0.25 * Math.min(1, sp) * (i < 4 ? 1 : -1);
      });
    } else {
      const k = e.t * (3 + sp * 2.6);
      const sw = Math.sin(k) * 0.6 * Math.min(1, sp);
      rig.legL!.rotation.x = sw;
      rig.legR!.rotation.x = -sw;
      if (e.kind === 'skeleton') {
        const drawing = e.state === 'draw';
        rig.armL!.rotation.x = drawing ? -Math.PI / 2 : -1.2 + sw * 0.3;
        rig.armR!.rotation.x = drawing ? -Math.PI / 2 + 0.2 : -sw * 0.8;
        rig.armR!.rotation.z = drawing ? -0.5 : 0;
        rig.head!.rotation.z = Math.sin(e.t * 7) * 0.05;
      } else {
        const lunge = e.stateT > 0 ? -0.5 : 0;
        rig.armL!.rotation.x = -1.35 + Math.sin(k * 0.5) * 0.12 + lunge;
        rig.armR!.rotation.x = -1.35 - Math.sin(k * 0.5) * 0.12 + lunge;
        rig.head!.rotation.z = Math.sin(e.t * 1.3 + e.wobble) * 0.12;
      }
      rig.body.position.y = Math.abs(Math.cos(k)) * 0.04 * Math.min(1, sp);
    }
  }

  private shootArrow(e: Enemy, dx: number, dz: number) {
    const mesh = this.arrowProto.clone();
    const x = e.pos.x + dx * 0.5, z = e.pos.z + dz * 0.5;
    mesh.position.set(x, 1.05, z);
    mesh.lookAt(x + dx, 1.05, z + dz);
    this.scene.add(mesh);
    this.arrows.push({ id: this.nextId++, mesh, x, z, dx, dz, life: 3, dmg: e.dmg });
    this.sfx.bow();
  }

  private updateArrows(dt: number) {
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.x += a.dx * 12 * dt;
      a.z += a.dz * 12 * dt;
      a.life -= dt;
      a.mesh.position.set(a.x, 1.05, a.z);
      let gone = a.life <= 0;
      if (this.dungeon.solidAt(a.x, a.z)) {
        this.fx.sparks(a.x, 1, a.z, 0xd8c8a0, 4, 2);
        gone = true;
      } else {
        for (const p of this.players) {
          if (!p.alive || p.invuln > 0) continue;
          if (Math.hypot(a.x - p.pos.x, a.z - p.pos.z) < PLAYER_R + 0.15) {
            this.hurt(p, a.dmg, a.dx, a.dz);
            gone = true;
            break;
          }
        }
      }
      if (gone) {
        this.scene.remove(a.mesh);
        this.arrows.splice(i, 1);
      }
    }
  }

  private dropHeart(x: number, z: number) {
    const mesh = this.heartProto.clone();
    mesh.position.set(x, 0.6, z);
    this.scene.add(mesh);
    this.hearts.push({ id: this.nextId++, mesh, x, z, t: 0 });
  }

  private updateHearts(dt: number) {
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const h = this.hearts[i];
      h.t += dt;
      // Float toward the nearest hurt player.
      let p: Player | null = null, d = Infinity;
      for (const q of this.players) {
        if (!q.alive || q.hp >= this.stats.maxHp) continue;
        const qd = Math.hypot(q.pos.x - h.x, q.pos.z - h.z);
        if (qd < d) { d = qd; p = q; }
      }
      const dx = p ? p.pos.x - h.x : 0, dz = p ? p.pos.z - h.z : 0;
      if (p && d < 2.5) {
        h.x += (dx / d) * dt * 7;
        h.z += (dz / d) * dt * 7;
      }
      h.mesh.position.set(h.x, 0.6 + Math.sin(h.t * 3) * 0.12, h.z);
      h.mesh.rotation.y = h.t * 2;
      h.mesh.visible = h.t < 15 || Math.sin(h.t * 20) > 0;
      if (p && d < 0.6) {
        p.hp = Math.min(this.stats.maxHp, p.hp + 20);
        this.sfx.pickup();
        this.fx.sparks(h.x, 0.8, h.z, 0xff6070, 12, 3);
        this.scene.remove(h.mesh);
        this.hearts.splice(i, 1);
      } else if (h.t > 18) {
        this.scene.remove(h.mesh);
        this.hearts.splice(i, 1);
      }
    }
  }

  private hurt(p: Player, dmg: number, dx: number, dz: number) {
    if (p.invuln > 0 || !p.alive || this.state !== 'play') return;
    p.hp -= dmg;
    p.invuln = 0.55;
    p.hurtFlash = 1;
    this.addShake(0.3);
    if (!p.net) {
      p.pos.x += dx * 0.35;
      p.pos.z += dz * 0.35;
    }
    this.sfx.hurt();
    this.fx.sparks(p.pos.x, 1, p.pos.z, 0xff3040, 8, 3);
    if (p.hp > 0) return;
    p.hp = 0;
    p.alive = false;
    p.firing = false;
    p.dashT = 0;
    p.hideBeam();
    p.rig.root.visible = false;
    p.light.intensity = 0;
    this.fx.burst(p.pos.x, 0.4, p.pos.z, p.rig.palette, 40, 5, 0.16);
    if (this.living.length) {
      this.onBanner(`P${p.idx + 1} is down`, 'Back next wave');
      this.sfx.overheat();
      return;
    }
    this.state = 'dead';
    this.deadT = 0;
    this.sfx.laser(false);
    this.sfx.gameOver();
    const best = Number(localStorage.getItem('ld-best') || 0);
    if (this.score > best) localStorage.setItem('ld-best', String(this.score));
  }

  private updateCamera(dt: number) {
    if (this.state !== 'dead') this.updateCenter();
    this.camTarget.lerp(this.center, 1 - Math.pow(0.0005, dt));
    const portrait = this.camera.aspect < 1;
    // Pull back as the group spreads out so everyone stays in view.
    const want = this.solo ? 1 : Math.min(1.75, 1 + Math.max(0, this.spread - 3) / 8);
    this.zoomMul += (want - this.zoomMul) * Math.min(1, dt * 2.5);
    const zoom = (portrait ? Math.min(2.1, 1 / Math.pow(this.camera.aspect, 0.8)) : 1) * this.zoomMul;
    const sc = this.sun.shadow.camera;
    const ext = 16 * this.zoomMul;
    if (sc.right !== ext) {
      sc.left = sc.bottom = -ext;
      sc.right = sc.top = ext;
      sc.updateProjectionMatrix();
    }
    const fog = this.scene.fog as THREE.Fog;
    fog.near = 20 * zoom;
    fog.far = 40 * zoom;
    const a = this.camAngle;
    const t = this.camTarget;
    this.camera.position.set(t.x + Math.sin(a) * CAM_DIST * zoom * 0.7071, t.y + CAM_H * zoom, t.z + Math.cos(a) * CAM_DIST * zoom * 0.7071);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.6);
      const s = this.shake * this.shake;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.position.z += (Math.random() - 0.5) * s;
    }
    this.camera.lookAt(t.x, t.y + 0.5, t.z);
    this.sun.position.set(t.x + 5, 18, t.z + 9);
    this.sun.target.position.copy(t);
  }

  // ---------------- online play ----------------

  /** Host: copy every effect and sound into the event list so guests can replay them. */
  private wrapForHost() {
    const fx = this.fx as unknown as Record<string, (...a: any[]) => void>;
    for (const k of FX_METHODS) {
      const raw = fx[k].bind(this.fx);
      this.rawFx[k] = raw;
      fx[k] = (...a: any[]) => {
        this.record(['f', k, ...a.map((v) => (v instanceof THREE.Vector3 ? [r2(v.x), r2(v.y), r2(v.z)] : typeof v === 'number' ? r2(v) : v))]);
        raw(...a);
      };
    }
    const sfx = this.sfx as unknown as Record<string, (...a: any[]) => void>;
    for (const k of SFX_METHODS) {
      const raw = sfx[k].bind(this.sfx);
      this.rawSfx[k] = raw;
      sfx[k] = (...a: any[]) => {
        this.record(['s', k, ...a]);
        raw(...a);
      };
    }
  }

  private record(ev: unknown[]) {
    if (this.mode === 'host' && !this.quiet && this.state !== 'title') this.events.push(ev);
  }

  /** Host: effects and sounds since the last call. */
  takeEvents() {
    const ev = this.events;
    this.events = [];
    return ev;
  }

  /** Guest: replay the host's effects and sounds. */
  applyEvents(list: unknown[][]) {
    for (const ev of list) {
      const [type, name, ...args] = ev as [string, ...any[]];
      if (type === 'f') {
        if (name === 'bolt') {
          args[0] = new THREE.Vector3(...(args[0] as [number, number, number]));
          args[1] = new THREE.Vector3(...(args[1] as [number, number, number]));
        }
        this.rawFx[name]?.(...args);
      } else if (type === 's') {
        this.rawSfx[name]?.(...args);
      } else if (type === 'k') {
        this.shake = Math.max(this.shake, name as number);
      } else if (type === 'l') {
        this.boltLight.position.set(name as number, 2.5, args[0] as number);
        this.boltLight.intensity = 40;
      }
    }
  }

  /** Host: the state of the world for guests. */
  snapshot(n: number): Snapshot {
    return {
      t: 's', n,
      st: STATES.indexOf(this.state), sc: this.score, w: this.wave, k: this.kills, left: this.remaining,
      p: this.players.map((p) => [
        r2(p.pos.x), r2(p.pos.z), r2(p.facing), r2(p.hp), Math.round(p.heat), +p.overheated, +p.alive, +p.firing,
        r2(p.aimX), r2(p.aimZ), r2(p.boltCd), +(p.dashT > 0 || p.dashing), p.tp,
      ]),
      e: this.enemies.map((e) => [
        e.id, KIND_LIST.indexOf(e.kind), r2(e.pos.x), r2(e.pos.z), r2(e.facing), r2(e.rise),
        ESTATES.indexOf(e.state) + (e.stateT > 0 ? 10 : 0), r2(e.flash), +(e.stun > 0), r2(e.rig.body.position.y),
      ]),
      a: this.arrows.map((a) => [a.id, r2(a.x), r2(a.z), r2(a.dx), r2(a.dz)]),
      h: this.hearts.map((h) => [h.id, r2(h.x), r2(h.z)]),
      q: this.pending.map((q) => [r2(q.x), r2(q.z)]),
    };
  }

  /** Guest: take in a snapshot from the host. */
  applySnapshot(s: Snapshot) {
    if (s.n <= this.lastSnap || this.state === 'title') return;
    const first = this.lastSnap < 0;
    this.lastSnap = s.n;
    this.state = STATES[s.st] ?? 'play';
    this.score = s.sc;
    this.wave = s.w;
    this.kills = s.k;
    this.guestLeft = s.left;
    s.p.forEach((d, i) => {
      const p = this.players[i];
      if (!p) return;
      const [x, z, f, hp, heat, ov, alive, fire, ax, az, boltCd, dashing, tp] = d;
      if (hp < p.hp - 0.5) p.hurtFlash = 1;
      p.hp = hp;
      p.heat = heat;
      p.overheated = !!ov;
      if (!!alive !== p.alive) {
        p.alive = !!alive;
        p.rig.root.visible = p.alive;
        p.light.intensity = p.alive ? 6 : 0;
        if (!p.alive) p.hideBeam();
      }
      p.nx = x;
      p.nz = z;
      p.nf = f;
      p.dashing = !!dashing;
      if (i === this.me) {
        if (tp !== p.tp || first) {
          p.tp = tp;
          p.pos.set(x, 0, z);
        }
        p.boltCd = boltCd;
      } else {
        if (first || tp !== p.tp) p.pos.set(x, 0, z);
        p.tp = tp;
        p.firing = !!fire && p.alive;
        p.aimX = ax;
        p.aimZ = az;
        p.boltCd = boltCd;
      }
    });

    const seen = new Set<number>();
    const byId = new Map(this.enemies.map((e) => [e.id, e]));
    for (const d of s.e) {
      const [id, kind, x, z, f, rise, st, flash, stun, by] = d;
      seen.add(id);
      let e = byId.get(id);
      if (!e) {
        e = this.puppet(id, KIND_LIST[kind], x, z, f);
        this.enemies.push(e);
      }
      e.nx = x;
      e.nz = z;
      e.nf = f;
      e.rise = rise;
      e.state = ESTATES[st % 10];
      e.stateT = st >= 10 ? 0.1 : 0;
      if (flash > e.flash) e.flash = flash;
      e.stun = stun ? 0.2 : 0;
      e.by = by;
    }
    this.enemies = this.enemies.filter((e) => {
      if (seen.has(e.id)) return true;
      this.removeEnemy(e);
      return false;
    });

    const arrows = new Map(this.arrows.map((a) => [a.id, a]));
    const aSeen = new Set<number>();
    for (const [id, x, z, dx, dz] of s.a) {
      aSeen.add(id);
      let a = arrows.get(id);
      if (!a) {
        const mesh = this.arrowProto.clone();
        mesh.position.set(x, 1.05, z);
        mesh.lookAt(x + dx, 1.05, z + dz);
        this.scene.add(mesh);
        a = { id, mesh, x, z, dx, dz, life: 3, dmg: 0 };
        this.arrows.push(a);
      }
      a.x = x;
      a.z = z;
    }
    this.arrows = this.arrows.filter((a) => {
      if (aSeen.has(a.id)) return true;
      this.scene.remove(a.mesh);
      return false;
    });

    const hearts = new Map(this.hearts.map((h) => [h.id, h]));
    const hSeen = new Set<number>();
    for (const [id, x, z] of s.h) {
      hSeen.add(id);
      let h = hearts.get(id);
      if (!h) {
        const mesh = this.heartProto.clone();
        this.scene.add(mesh);
        h = { id, mesh, x, z, t: 0 };
        this.hearts.push(h);
      }
      h.x = x;
      h.z = z;
    }
    this.hearts = this.hearts.filter((h) => {
      if (hSeen.has(h.id)) return true;
      this.scene.remove(h.mesh);
      return false;
    });

    this.pending = s.q.map(([x, z]) => ({ kind: 'zombie', x, z, t: 1 }));
  }

  private guestLeft = 0;

  private puppet(id: number, kind: Kind, x: number, z: number, f: number): Enemy {
    const def = KINDS[kind];
    const rig = kind === 'spider' ? spiderRig() : kind === 'skeleton' ? skeletonRig() : zombieRig(kind === 'brute');
    const e: Enemy = {
      id, nx: x, nz: z, nf: f, by: 0, kind, rig, pos: rig.root.position, kx: 0, kz: 0,
      hp: 1, maxHp: 1, r: def.r, speed: def.speed, dmg: 0, score: 0, cd: 0, stun: 0, flash: 0, rise: 0,
      t: Math.random() * 10, facing: f, state: 'walk', stateT: 0, lx: 0, lz: 0, hitDone: false, wobble: Math.random() * 10,
    };
    e.pos.set(x, 0, z);
    rig.root.rotation.y = f;
    this.scene.add(rig.root);
    return e;
  }

  /** Guest: begin a run the host started. */
  startGuest(players: number, me: number, seed: number) {
    gameStarted();
    this.mode = 'guest';
    this.me = me;
    const ctls: (Controller | null)[] = [];
    for (let i = 0; i < players; i++) ctls.push(i === me ? this.guestCtl : null);
    this.start(ctls, seed);
  }

  /** The controller a guest plays with (set by main). */
  guestCtl: Controller | null = null;

  /** Guest: what to tell the host about this device's hero. */
  netInput(): NetIn | null {
    const p = this.players[this.me];
    if (!p || this.mode !== 'guest' || this.state === 'title') return null;
    const n: NetIn = {
      x: r2(p.pos.x), z: r2(p.pos.z), f: r2(p.facing), ax: r2(p.aimX), az: r2(p.aimZ),
      px: p.aimPoint ? r2(p.aimPoint.x) : null, pz: p.aimPoint ? r2(p.aimPoint.z) : null,
      fire: p.firing, ml: r2(this.guestMove), dashing: p.dashT > 0, tp: p.tp, bolt: this.wantBolt, dash: this.wantDash,
    };
    this.wantBolt = this.wantDash = false;
    return n;
  }

  private guestMove = 0;

  private guestUpdate(dt: number) {
    const k = 1 - Math.pow(0.0001, dt);
    const playing = this.state === 'play';
    const { fx, fz, rx, rz } = this.camVectors();
    const me = this.players[this.me];
    let anyFiring = false, heat = 0;

    for (const p of this.players) {
      if (p === me) {
        if (playing && p.alive) {
          const bx = p.pos.x, bz = p.pos.z;
          this.updatePlayer(p, dt, fx, fz, rx, rz);
          this.guestMove = Math.min(1.6, Math.hypot(p.pos.x - bx, p.pos.z - bz) / Math.max(dt, 1e-3) / this.stats.speed);
        } else {
          p.firing = false;
          p.dashT = 0;
          this.animatePlayer(p, dt, 0, false);
        }
        continue;
      }
      // Everyone else glides toward where the host last saw them.
      const bx = p.pos.x, bz = p.pos.z;
      p.pos.x += (p.nx - p.pos.x) * k;
      p.pos.z += (p.nz - p.pos.z) * k;
      p.facing = turn(p.facing, p.nf, k);
      const sp = Math.hypot(p.pos.x - bx, p.pos.z - bz) / Math.max(dt, 1e-3) / this.stats.speed;
      if (p.dashing && p.alive) this.fx.glows.spawn(p.pos.x, 0.6 + Math.random() * 0.8, p.pos.z, 0, 0, 0, 0.3, 0.18, p.color);
      this.animatePlayer(p, dt, Math.min(1.6, sp), p.firing && playing);
    }
    // Keep this device's hero near the group, like the host does for local players.
    this.updateCenter();
    if (me?.alive && this.living.length > 1) {
      const dx = me.pos.x - this.center.x, dz = me.pos.z - this.center.z;
      const d = Math.hypot(dx, dz);
      if (d > 9) {
        me.pos.x = this.center.x + (dx / d) * 9;
        me.pos.z = this.center.z + (dz / d) * 9;
        this.dungeon.collide(me.pos, PLAYER_R);
      }
    }
    for (const p of this.players) {
      if (!p.alive || !playing) {
        p.hideBeam();
        continue;
      }
      this.drawBeam(p, dt, false);
      if (p.firing) { anyFiring = true; heat = Math.max(heat, p.heat); }
    }
    this.sfx.laser(anyFiring, heat);

    for (const e of this.enemies) {
      e.t += dt;
      const rig = e.rig;
      if (e.flash > 0) {
        e.flash = Math.max(0, e.flash - dt * 8);
        rig.mat.emissive.setRGB(e.flash, e.flash * (e.stun > 0 ? 1 : 0.8), e.flash * (e.stun > 0 ? 1.2 : 0.8));
      }
      const bx = e.pos.x, bz = e.pos.z;
      e.pos.x += (e.nx - e.pos.x) * k;
      e.pos.z += (e.nz - e.pos.z) * k;
      if (e.rise > 0) {
        e.pos.y = -1.6 * Math.max(0, e.rise / RISE_T) ** 2 * (e.kind === 'spider' ? 0.7 : 1);
        if (Math.random() < dt * 20) this.fx.chunks.spawn(e.pos.x, 0.05, e.pos.z, (Math.random() - 0.5) * 3, 3, (Math.random() - 0.5) * 3, 0.6, 0.08, 0x4d4d55);
        continue;
      }
      e.pos.y = 0;
      e.facing = turn(e.facing, e.nf, k);
      rig.root.rotation.y = e.facing;
      if (e.stun > 0) {
        rig.root.rotation.z = Math.sin(e.t * 50) * 0.06;
        if (Math.random() < dt * 8) this.fx.sparks(e.pos.x, 0.9, e.pos.z, 0x9ad8ff, 1, 2);
      } else rig.root.rotation.z = 0;
      const sp = Math.hypot(e.pos.x - bx, e.pos.z - bz) / Math.max(dt, 1e-3);
      this.animateEnemy(e, dt, e.stun > 0 ? 0 : sp);
      if (e.kind === 'spider') rig.body.position.y = e.by;
    }
    for (const a of this.arrows) {
      a.mesh.position.x += (a.x - a.mesh.position.x) * k;
      a.mesh.position.z += (a.z - a.mesh.position.z) * k;
    }
    for (const h of this.hearts) {
      h.t += dt;
      h.mesh.position.set(h.x, 0.6 + Math.sin(h.t * 3) * 0.12, h.z);
      h.mesh.rotation.y = h.t * 2;
    }
    for (const q of this.pending) {
      if (Math.random() < dt * 25) this.fx.glows.spawn(q.x + (Math.random() - 0.5), 0.1, q.z + (Math.random() - 0.5), 0, 1.5, 0, 0.6, 0.1, 0xa070ff);
    }
    this.fx.update(dt);
    for (const p of this.players) {
      p.invuln -= dt;
      p.hurtFlash = Math.max(0, p.hurtFlash - dt * 2.5);
    }
    this.boltLight.intensity = Math.max(0, this.boltLight.intensity - dt * 120);
  }

  /** Guest: match the host's upgrades. */
  setPicked(ids: string[]) {
    this.stats = baseStats();
    this.picked = [];
    for (const id of ids) {
      const u = UPGRADES.find((x) => x.id === id);
      if (u) { u.apply(this); this.picked.push(id); }
    }
  }

  /** Leave online play and go back to a plain local game. */
  goLocal() {
    this.mode = 'local';
    this.me = 0;
    this.events = [];
    this.lastSnap = -1;
  }

  togglePause() {
    if (this.state === 'play') {
      this.state = 'pause';
      this.sfx.laser(false);
      for (const p of this.players) p.hideBeam();
    } else if (this.state === 'pause') {
      this.state = 'play';
      this.input.reset();
    }
  }
}

function turn(from: number, to: number, k: number) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return from + d * Math.min(1, k);
}
