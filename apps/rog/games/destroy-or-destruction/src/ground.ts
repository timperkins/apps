// Everything on foot: walking, hitting, blocking, dodging, robots and bosses.
import * as THREE from 'three';
import type { Sfx } from './audio';
import { disposeScene, Fx, glow } from './fx';
import type { Input } from './input';
import { LOOKS, makeBaton, makeCage, makeDrone, makeMaker, makeShield, makeGun, makePlayerShip, makeSaber, makeStick, add, box, mat, neon, Rig, type Action, type Blade, type Look } from './models';
import { buildPlace, lights, sky, Specks, type Gate, type Solid } from './places';
import { count, store, type Save } from './save';
import { arenaWave, bladeColor, COLORS, type BossDef, type Foe, type GroundDef, type Move, type Thing } from './story';
import type { Ui } from './ui';

export interface Ctx {
  input: Input;
  sfx: Sfx;
  ui: Ui;
  save: Save;
  env: THREE.Texture;
  /** What polished metal reflects on board a ship. */
  deckEnv: THREE.Texture;
}

export interface Mode {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update(dt: number): void;
  resize(w: number, h: number): void;
  dispose(): void;
}

const V = () => new THREE.Vector3();
const t1 = V();
const t2 = V();
const clamp = THREE.MathUtils.clamp;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const dist = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);

const FOES: Record<Foe, { hp: number; speed: number; range: number; windup: number; rest: number; r: number }> = {
  trainer: { hp: 4, speed: 2.4, range: 1.9, windup: 0.95, rest: 1.3, r: 0.45 },
  guard: { hp: 6, speed: 3.1, range: 1.95, windup: 0.75, rest: 1.1, r: 0.45 },
  shooter: { hp: 5, speed: 2.6, range: 8, windup: 0.7, rest: 1.5, r: 0.45 },
  drone: { hp: 3, speed: 3.4, range: 6.5, windup: 0.6, rest: 1.4, r: 0.4 },
  brute: { hp: 18, speed: 2.1, range: 2.6, windup: 1.05, rest: 1.5, r: 0.75 },
  shield: { hp: 9, speed: 2.5, range: 1.95, windup: 0.85, rest: 1.2, r: 0.5 },
  bomber: { hp: 7, speed: 2.3, range: 8, windup: 0.85, rest: 2.4, r: 0.5 },
  knight: { hp: 15, speed: 3.7, range: 2.3, windup: 0.6, rest: 1, r: 0.5 },
};

export class Enemy {
  pos = V();
  face = Math.PI / 2;
  hp: number;
  max: number;
  r: number;
  state: 'drop' | 'chase' | 'windup' | 'swing' | 'rest' | 'stun' | 'dead' | 'move' | 'thrown' = 'drop';
  t = 0;
  cool = rnd(0.4, 1.4);
  rig?: Rig;
  drone?: THREE.Group;
  /** Set for things that stand still and get broken. */
  thing?: Thing;
  root: THREE.Object3D;
  /** Seconds left of burning and slowness. */
  burn = 0;
  slow = 0;
  spark = 0;
  struck = false;
  cued = false;
  /** Training robots wait for the lesson to tell them to attack. */
  idle = false;
  // bosses only
  boss?: BossDef;
  move: Move = 'combo';
  last?: Move;
  step = 0;
  target = V();
  from = V();
  drops = 0;
  /** Past half health, and has said so. */
  angry = false;

  constructor(public kind: Foe | Thing | 'boss', tough: number, boss?: BossDef) {
    this.boss = boss;
    if (kind === 'maker' || kind === 'cage') {
      this.thing = kind;
      this.hp = this.max = kind === 'maker' ? Math.round(16 * tough) : Math.round(7 * tough);
      this.r = 0.95;
      this.root = kind === 'maker' ? makeMaker() : makeCage();
      this.state = 'chase';
      return;
    }
    if (kind === 'boss' && boss) {
      this.rig = new Rig(boss.look);
      this.rig.hold(makeSaber(boss.blade, 1.35, boss.double));
      if (boss.blades) this.rig.holdMore(boss.blades.map((c) => makeSaber(c, 1.25)));
      if (boss.pistol) this.rig.handL.add(makeGun(boss.pistol, true));
      if (boss.gun) this.rig.handL.add(makeGun('#ff5a3c', true));
      this.hp = boss.hp;
      this.r = 0.6;
    } else {
      const f = FOES[kind as Foe];
      this.hp = Math.round(f.hp * tough);
      this.r = f.r;
      if (kind === 'drone') this.drone = makeDrone();
      else {
        this.rig = new Rig(LOOKS[kind as Exclude<Foe, 'drone'>] as Look);
        if (kind === 'shooter') this.rig.handL.add(makeGun('#4dffc8', true));
        else if (kind === 'bomber') this.rig.handL.add(makeGun('#ffd24a', true));
        else if (kind === 'knight') this.rig.hold(makeSaber('#ff2a1e', 1.15));
        else if (kind === 'trainer') this.rig.hold(makeStick());
        else this.rig.hold(makeBaton(kind === 'brute' ? '#ffb02e' : kind === 'shield' ? '#6ab8ff' : '#ff5a3c'));
        if (kind === 'shield') {
          const s = makeShield();
          s.position.set(0.12, 0.28, 0.34);
          this.rig.root.add(s);
        }
      }
    }
    this.max = this.hp;
    this.root = this.rig?.root ?? this.drone!;
  }
  get height() {
    return this.drone ? 1.4 : this.thing ? 1.2 : 1.1 * (this.rig?.look.scale ?? 1);
  }
}

interface Bolt { m: THREE.Group; v: THREE.Vector3; mine: boolean; dmg: number; life: number; from?: Enemy; wave?: boolean; hit?: Set<Enemy> }
interface Hazard { kind: 'circle' | 'wave' | 'beam'; pos: THREE.Vector3; r: number; t: number; dur: number; dmg: number; done: boolean; m: THREE.Mesh; fill?: THREE.Mesh; meteor?: THREE.Mesh; by?: Enemy }

/** The streak of light behind a swing. */
export class Trail {
  private n = 12;
  private pts: { a: THREE.Vector3; b: THREE.Vector3 }[] = [];
  private geo = new THREE.BufferGeometry();
  private mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
  constructor(scene: THREE.Scene, private rig: Rig, private blade: Blade) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 6), 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.n * 6), 3));
    const idx: number[] = [];
    for (let i = 0; i < this.n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.geo.setIndex(idx);
    const m = new THREE.Mesh(this.geo, this.mat);
    m.frustumCulled = false;
    scene.add(m);
  }
  update(on: boolean, power: number) {
    if (on) {
      this.rig.root.updateWorldMatrix(true, true);
      this.pts.unshift({ a: this.blade.base.getWorldPosition(V()), b: this.blade.tip.getWorldPosition(V()) });
      if (this.pts.length > this.n) this.pts.pop();
    } else this.pts.splice(-2, 2);
    const p = this.geo.attributes.position as THREE.BufferAttribute;
    const c = this.geo.attributes.color as THREE.BufferAttribute;
    const col = this.blade.weapon.color;
    for (let i = 0; i < this.n; i++) {
      const s = this.pts[Math.min(i, this.pts.length - 1)];
      if (!s) {
        p.setXYZ(i * 2, 0, -9, 0);
        p.setXYZ(i * 2 + 1, 0, -9, 0);
        continue;
      }
      p.setXYZ(i * 2, s.a.x, s.a.y, s.a.z);
      p.setXYZ(i * 2 + 1, s.b.x, s.b.y, s.b.z);
      const f = Math.max(0, 1 - i / Math.max(1, this.pts.length)) * power;
      c.setXYZ(i * 2, col.r * f * 0.25, col.g * f * 0.25, col.b * f * 0.25);
      c.setXYZ(i * 2 + 1, col.r * f, col.g * f, col.b * f);
    }
    p.needsUpdate = c.needsUpdate = true;
  }
}

export class Ground implements Mode {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  fx: Fx;
  private sun: THREE.DirectionalLight;
  private sunAt: THREE.Vector3;
  private specks?: Specks;
  private solids: Solid[];
  private gates: Gate[];
  private starts: number[] = [];
  private total: number;
  private glowLight = new THREE.PointLight('#fff', 0, 8);
  private goalObj?: THREE.Group;
  private sky: THREE.Mesh;

  // player
  rig: Rig;
  pos = V();
  private vel = V();
  private face = Math.PI;
  hp: number;
  maxHp: number;
  private guard = 1;
  private broken = false;
  private guardCost: number;
  private window: number;
  private blockAge = 9;
  private blocking = false;
  private swingT = -1;
  private swingQueued = false;
  private swingHit = new Set<Enemy>();
  private combo = 0;
  private comboT = 0;
  private dodgeT = -1;
  private dodgeCool = 0;
  private dodgeDir = V();
  private hurtT = 0;
  private gunCool = 0;
  private trail: Trail;
  private stickMode: boolean;
  /** Height above the floor, and speed upward. */
  private y = 0;
  private vy = 0;
  /** Climbing through a hatch: how far along, and from where. */
  private vault = -1;
  private vaultFrom = V();
  private vaultTo = 0;
  private pushT = 0;
  private forceCool = 0;
  private stepT = 0;
  private beamT = 3;
  private beamTold = false;
  private crystal?: { g: THREE.Group; id: string; room: number; told: boolean };
  private leakT = 2;
  private n: number;
  hasGun: boolean;
  dmg: number;

  enemies: Enemy[] = [];
  private bolts: Bolt[] = [];
  private hazards: Hazard[] = [];
  private freed: { rig: Rig; t: number }[] = [];
  private captives = new Map<Enemy, Rig>();
  private told = false;
  /** Arena waves beaten. */
  waves = 0;
  onRoom: (room: number) => void = () => {};
  /** Reached an elevator. */
  onLift?: () => void;
  private hearts: { m: THREE.Group; t: number }[] = [];
  private trails = new Map<Enemy, Trail[]>();
  private bossLight = new THREE.PointLight('#fff', 0, 9);
  /** The boss's entrance: seconds since it began, or -1. */
  private intro = -1;
  private star?: Enemy;
  private metered = false;
  private again: boolean;

  room = 0;
  private wave = -1;
  private waveT = 0.6;
  private cleared = false;
  private ending = 0;
  private time = 0;
  private stop = 0;
  private slowmo = 0;
  private shake = 0;
  private dead = 0;
  private camPos = V();
  private camAim = V();
  private wide = 1;
  private ahead = 2.2;

  /** Training: hits don't cost hearts. */
  safe = false;
  onDone: () => void = () => {};
  onDead: () => void = () => {};
  onBlock: (perfect: boolean, bolt: boolean) => void = () => {};
  onHurt: () => void = () => {};
  onKill: () => void = () => {};
  onDodged: () => void = () => {};

  constructor(private ctx: Ctx, public def: GroundDef, opts: { young?: boolean; room?: number; extra?: number } = {}) {
    const { save, env } = ctx;
    const t = def.theme;
    this.scene.environment = t.indoor ? ctx.deckEnv : env;
    this.scene.environmentIntensity = t.indoor ? 0.75 : 0.35;
    this.sun = lights(this.scene, t);
    // lamps in the ceiling, or a low sun
    this.sunAt = t.indoor ? V().set(1.5, 17, 4) : V().set(8, 14, 3);
    this.sky = sky(this.scene, t.skyTop, t.skyLow);
    this.fx = new Fx(this.scene);
    const place = buildPlace(this.scene, t, def.width, def.rooms.map((r) => r.len), def.metal ?? [], !!def.metal);
    this.solids = place.solids;
    this.gates = place.gates;
    this.total = place.total;
    let z = 0;
    for (const r of def.rooms) {
      this.starts.push(z);
      z -= r.len;
    }
    if (t.specks) this.specks = new Specks(this.scene, t.specks, t.speckRise ?? 0.2);

    this.again = !!opts.extra;
    this.stickMode = !!opts.young;
    this.n = save.planets;
    this.hasGun = save.chapter === 'planets';
    this.maxHp = 5 + count(save, 'heart') * 2 + Math.floor(this.n / 3) + (opts.extra ?? 0) + (save.finale ? 3 : 0);
    this.hp = this.maxHp;
    const g = count(save, 'guard');
    this.guardCost = 0.22 / (1 + g * 0.7);
    this.window = 0.3 + g * 0.07;
    this.dmg = opts.young ? 1 : (2 + count(save, 'saber') + (this.hasGun ? 1 : 0) + (this.n > 1 ? 1 : 0) + (this.n > 6 ? 1 : 0)) * (this.n > 9 ? 2 : 1);

    this.rig = new Rig((opts.young ? LOOKS.boy : save.finale ? LOOKS.champion : LOOKS.hero) as Look);
    this.rig.hold(opts.young ? makeStick() : makeSaber(bladeColor(save.color), this.n > 0 ? 1.6 : 1.2, this.n > 6));
    if (this.hasGun) this.rig.handL.add(makeGun('#ff5a3c'));
    // make every body in this level now, so nothing stutters mid-fight
    for (const k of new Set(def.rooms.flatMap((r) => r.waves.flat()))) if (k !== 'drone') new Rig(LOOKS[k] as Look);
    for (const b of [def.boss, ...def.rooms.map((r) => r.boss)]) if (b) new Rig(b.look);
    if (def.endless) for (const k of ['guard', 'shooter', 'shield', 'bomber', 'brute', 'knight'] as const) new Rig(LOOKS[k] as Look);
    if (def.rooms.some((r) => r.things?.kind === 'cage')) new Rig(LOOKS.prisoner as Look);
    if (def.boss?.moves.includes('adds')) for (const k of ['guard', 'shooter'] as const) new Rig(LOOKS[k] as Look);
    this.scene.add(this.rig.root, this.glowLight, this.bossLight);
    this.trail = new Trail(this.scene, this.rig, this.rig.blades[0]);

    this.room = Math.min(opts.room ?? 0, def.rooms.length - 1);
    for (let i = 0; i < this.room; i++) this.openGate(this.gates[i], true);
    this.pos.set(0, 0, this.starts[this.room] - 2.5);
    this.camPos.copy(this.pos);
    this.camAim.copy(this.pos);
    if (def.end !== 'none') this.makeGoal();
    if (def.crystal && !def.endless) this.growCrystal(Math.min(2, def.rooms.length - 2));
    ctx.ui.buttons('ground', this.hasGun, this.saber);
    ctx.ui.force(1);
    ctx.ui.health(this.hp, this.maxHp);
    ctx.ui.meter(null);
  }

  get facing() {
    return this.face;
  }
  get saber() {
    return !this.stickMode;
  }

  /** A lightsaber crystal floating just too high to walk into. */
  private growCrystal(room: number) {
    const id = this.def.crystal!;
    if (this.stickMode || this.crystal || room < this.room || this.ctx.save.crystals.includes(id)) return;
    const g = new THREE.Group();
    const m = new THREE.MeshPhysicalMaterial({ color: id, emissive: id, emissiveIntensity: 0.9, roughness: 0.08, clearcoat: 1, flatShading: true, transparent: true, opacity: 0.92 });
    for (const [x, h, a] of [[0, 0.62, 0], [0.13, 0.36, -0.4], [-0.13, 0.4, 0.45]] as const) {
      const c = add(g, new THREE.CylinderGeometry(0.075, 0.095, h, 6), m, x, 0, 0);
      add(c, new THREE.ConeGeometry(0.075, 0.16, 6), m, 0, h / 2 + 0.08, 0);
      add(c, new THREE.ConeGeometry(0.095, 0.16, 6), m, 0, -h / 2 - 0.08, 0).rotation.x = Math.PI;
      c.rotation.z = a;
    }
    g.add(glow(id, 2.4, 0.55));
    const beam = add(g, new THREE.CylinderGeometry(0.5, 0.7, 2.6, 20, 1, true), new THREE.MeshBasicMaterial({ color: id, transparent: true, opacity: 0.1, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }), 0, -1.3, 0, false);
    beam.renderOrder = 2;
    g.position.set(this.def.endless ? 0 : -this.def.width / 2 + 3.6, 2.6, this.starts[room] - this.def.rooms[room].len * (this.def.endless ? 0.5 : 0.74));
    this.scene.add(g);
    this.crystal = { g, id, room, told: false };
  }
  private sparkle(dt: number) {
    const c = this.crystal;
    if (!c) return;
    c.g.children[0].rotation.y += dt * 1.6;
    c.g.position.y = 2.6 + Math.sin(this.time * 2) * 0.1;
    if (c.room === this.room && !c.told && this.pos.z < this.starts[this.room] - 2) {
      c.told = true;
      this.ctx.ui.banner('A lightsaber crystal!', 'Jump to grab it');
    }
    if (this.y < 0.5 || dist(c.g.position, this.pos) > 1.25) return;
    const { save, sfx, ui } = this.ctx;
    this.crystal = undefined;
    this.scene.remove(c.g);
    save.crystals.push(c.id);
    save.color = c.id;
    store(save);
    this.rig.weapon!.setColor(c.id);
    sfx.crystal();
    this.fx.fireball(c.g.position, 5, c.id, 0.5);
    this.fx.burst(c.g.position, c.id, 26, 6, 0.09, 0.9);
    ui.banner(`${COLORS.find((x) => x.id === c.id)!.label} lightsaber!`, 'You can change the color in the menu');
  }

  private makeGoal() {
    const g = (this.goalObj = new THREE.Group());
    g.position.set(0, 0, -this.total + 4.5);
    if (this.def.end === 'ship') {
      const s = makePlayerShip();
      s.scale.setScalar(0.75);
      s.position.set(0, 0.75, -1.5);
      s.rotation.y = Math.PI;
      s.traverse((o) => {
        if (o.name === 'flame') o.visible = false;
      });
      g.add(s);
      for (const x of [-1, 1]) add(g, box(0.12, 0.8, 0.12), mat('#3c4250', 0.6, 0.45), x, 0.3, -1);
    } else {
      add(g, box(1.5, 0.75, 0.9), mat('#7a4c2a', 0.1, 0.6), 0, 0.38, 0);
      const lid = add(g, box(1.55, 0.3, 0.95), mat('#8c5a32', 0.1, 0.6), 0, 0.9, 0);
      lid.name = 'lid';
      for (const x of [-0.5, 0.5]) add(g, box(0.12, 1.1, 1), mat('#c79a3c', 0.85, 0.3), x, 0.54, 0);
      add(g, box(0.24, 0.26, 0.08), neon('#ffd45a'), 0, 0.75, 0.48, false);
      const gl = glow('#ffc247', 3.4, 0.4);
      gl.position.y = 0.8;
      g.add(gl);
    }
    // the captain guards it
    g.visible = !this.def.boss;
    this.scene.add(g);
  }

  resize(w: number, h: number) {
    const a = w / h;
    this.camera.aspect = a;
    // tall phones see less to the sides, so step back
    this.wide = a < 0.8 ? 1.3 : a < 1.2 ? 1.12 : 1;
    this.camera.updateProjectionMatrix();
  }

  private screen(p: THREE.Vector3) {
    const v = t2.copy(p).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
  }
  text(p: THREE.Vector3, s: string, color = '#fff', up = 1.9) {
    const q = this.screen(t1.copy(p).setY(p.y + up));
    this.ctx.ui.float(q.x, q.y, s, color);
  }

  // ---------- main step ----------

  update(real: number) {
    if (this.stop > 0) {
      this.stop -= real;
      return;
    }
    let dt = real;
    if (this.slowmo > 0) {
      this.slowmo -= real;
      dt *= 0.3;
    }
    this.time += dt;
    if (this.intro >= 0 && this.star) return this.entrance(this.star, real);
    if (this.dead) {
      this.dead += dt;
      this.rig.pose(dt, 0, 'dead', Math.min(1, this.dead));
      if (this.dead > 1.6 && this.dead < 90) {
        this.dead = 99;
        this.onDead();
      }
    } else this.player(dt);
    for (const e of this.enemies) this.enemy(e, dt);
    this.enemies = this.enemies.filter((e) => {
      if (e.state !== 'dead' || e.t < (e.boss ? 2.4 : 0.5)) return true;
      this.scene.remove(e.root);
      return false;
    });
    this.moveBolts(dt);
    this.moveHazards(dt);
    this.pickups(dt);
    this.sparkle(dt);
    if (this.def.theme.indoor) this.damageTo(dt);
    this.director(dt);
    this.fx.update(dt);
    this.specks?.update(dt, this.time, this.pos.z);
    this.view(dt);
    const boss = this.enemies.find((e) => e.boss);
    if (boss) this.ctx.ui.meter(boss.boss!.name, boss.hp / boss.max, true);
    else if (this.metered) this.ctx.ui.meter(null);
    this.metered = !!boss;
    this.free(dt);
  }

  /** This ship has seen some fights: a cable sparks now and then. */
  private damageTo(dt: number) {
    this.leakT -= dt;
    if (this.leakT > 0) return;
    this.leakT = rnd(0.7, 2.6);
    const p = V().set((Math.random() < 0.5 ? -1 : 1) * (this.def.width / 2 - 0.9), rnd(4.2, 5.4), this.pos.z - rnd(1, 15));
    this.fx.burst(p, '#ffd9a0', 9, 3.2, 0.035, 0.8);
    this.fx.fireball(p, 1.5, '#cfe4ff', 0.12);
  }

  /** The boss walks out and lights its blades while the camera moves in close. */
  private entrance(e: Enemy, dt: number) {
    const { input, sfx, ui } = this.ctx;
    const T0 = this.intro;
    if (T0 < 1.2) ui.meter(null);
    const T = (this.intro += dt);
    const rig = e.rig!;
    const h = rig.look.scale;
    const walk = clamp(T / 1.1, 0, 1);
    const shown = rig.blades.slice(0, 2);
    e.pos.z = e.from.z + walk * 2.4;
    e.face = 0;
    e.root.position.copy(e.pos);
    e.root.rotation.y = 0;
    shown.forEach((b, i) => {
      const at = 1.25 + i * 0.4;
      if (T0 < at && T >= at) sfx.ignite();
      b.weapon.setLength(e.boss!.blades || !i ? Math.max(0.001, clamp((T - at) / 0.22, 0, 1) * (i ? 1.25 : 1.35)) : 1.35);
    });
    rig.pose(dt, walk < 1 ? 0.45 : 0, 'none', 0);
    this.rig.root.visible = false;
    this.fx.update(dt);
    this.specks?.update(dt, this.time, this.pos.z);
    const k = 1 - (1 - clamp(T / 2.7, 0, 1)) ** 2;
    const near = this.wide > 1.2 ? 1.35 : 1;
    this.camera.position.set(1.5 - k * 0.9, 0.55 + k * 0.75, e.pos.z + (4.3 - k * 0.5) * near * h);
    this.camera.lookAt(0, h * 1.02, e.pos.z);
    this.sky.position.copy(this.camera.position);
    this.sun.position.set(e.pos.x + this.sunAt.x, this.sunAt.y, e.pos.z + this.sunAt.z);
    this.sun.target.position.copy(e.pos);
    this.shine(e);
    if (T < 2.9 && !(T > 0.7 && (input.pressed('a') || input.pressed('c')))) return;
    rig.blades.forEach((b, i) => b.weapon.setLength(i ? 1.25 : 1.35));
    this.intro = -1;
    this.star = undefined;
    e.state = 'chase';
    e.t = 0;
    e.cool = 1.4;
    ui.cinema(false);
    ui.hud(true);
    ui.banner(e.boss!.name, 'Block at the flash to make an opening, then hit');
    ui.objective(`Defeat ${e.boss!.name}!`);
    this.camPos.set(this.camAim.x * 0.75, 6, this.camAim.z + 8);
  }
  /** The boss's blades light up the floor and walls. */
  private shine(e?: Enemy) {
    const w = e?.rig?.weapon;
    this.bossLight.intensity = w && e!.state !== 'dead' ? 9 * clamp(w.length, 0, 1) : 0;
    if (!w) return;
    e!.rig!.tip.getWorldPosition(this.bossLight.position);
    this.bossLight.color.copy(w.color);
  }

  private view(dt: number) {
    const f = 1 - Math.exp(-7 * dt);
    this.camAim.lerp(this.pos, f);
    const boss = this.enemies.find((e) => e.boss && e.state !== 'dead');
    const k = this.wide * (boss ? 1.14 : 1);
    // look between the player and the boss, so both stay in the picture
    const want = boss ? clamp((this.pos.z - boss.pos.z) * 0.5, 0.4, 4.2) : this.wide > 1.2 ? 0.6 : 2.2;
    this.ahead += (want - this.ahead) * (1 - Math.exp(-3 * dt));
    t1.set(this.camAim.x * 0.75, 4.9 * k + this.y * 0.25, this.camAim.z + 7.3 * k);
    this.camPos.lerp(t1, 1 - Math.exp(-6 * dt));
    this.camera.position.copy(this.camPos);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.8);
      const s = this.shake * this.shake * 0.7;
      this.camera.position.x += rnd(-s, s);
      this.camera.position.y += rnd(-s, s);
    }
    this.camera.lookAt(this.camAim.x * 0.85, 1.05, this.camAim.z - this.ahead);
    this.shine(boss);
    this.sky.position.copy(this.camera.position);
    this.sun.position.set(this.pos.x + this.sunAt.x, this.sunAt.y, this.pos.z + this.sunAt.z);
    this.sun.target.position.set(this.pos.x, 0, this.pos.z - 2);
    for (const g of this.gates) {
      // walls between the camera and the player would hide everything
      g.group.visible = this.pos.z > g.z - 0.6;
      if (g.open && g.t < 1) {
        g.t = Math.min(1, g.t + dt * (g.metal ? 1.4 : 1.8));
        g.leaves.forEach((l, i) => {
          const s = i ? 1 : -1;
          if (g.high) {
            // the hatch flies in and drops to the floor
            l.position.set(s * (0.9 + g.t * 0.5), Math.max(0.1, 1.73 + g.t * 0.6 - g.t * g.t * 3.4), -g.t * 4.5);
            l.rotation.x = -g.t * 1.5;
          } else if (g.metal) {
            l.rotation.x = -g.t * g.t * 1.5;
            l.rotation.z = s * -0.12 * g.t;
            l.position.y = 0.1 * g.t;
          } else l.position.x = s * (0.9 + g.t * 1.7);
        });
      }
    }
    if (this.saber) {
      const w = this.rig.weapon!;
      if (this.ctx.save.color === 'rainbow') w.setColor(t3.setHSL((this.time * 0.35) % 1, 1, 0.6));
      this.rig.tip.getWorldPosition(this.glowLight.position);
      this.glowLight.color.copy(w.color);
      this.glowLight.intensity = this.def.theme.indoor ? 8 : 4;
      this.ctx.sfx.hum(this.dead ? 0 : 0.5, this.swingT >= 0 ? 150 : 88 + Math.sin(this.time * 7) * 3);
    }
  }

  // ---------- player ----------

  private nearest(max = 99): Enemy | undefined {
    let best: Enemy | undefined;
    let bd = max;
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.state === 'drop') continue;
      const d = dist(e.pos, this.pos);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }
  /** What a block should turn toward: the soonest thing about to hit. */
  private threat(): THREE.Vector3 | undefined {
    let best: THREE.Vector3 | undefined;
    let bt = 1.6;
    for (const b of this.bolts) {
      if (b.mine) continue;
      const d = dist(b.m.position, this.pos) / Math.max(1, b.v.length());
      if (d < bt && t1.copy(this.pos).sub(b.m.position).dot(b.v) > 0) {
        bt = d;
        best = b.m.position;
      }
    }
    for (const e of this.enemies) {
      if ((e.state === 'windup' || e.state === 'swing' || e.state === 'move') && dist(e.pos, this.pos) < 5 && bt > 0.35) {
        bt = 0.35;
        best = e.pos;
      }
    }
    return best ?? this.nearest(12)?.pos;
  }
  private angleTo(p: THREE.Vector3) {
    return Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
  }

  private player(dt: number) {
    const { input, sfx, ui } = this.ctx;
    const ax = input.axis();
    this.hurtT -= dt;
    this.dodgeCool -= dt;
    this.gunCool -= dt;
    this.comboT -= dt;
    this.blockAge += dt;
    this.pushT -= dt;
    this.forceCool -= dt;
    if (this.saber) ui.force(clamp(1 - this.forceCool / FORCE_WAIT, 0, 1));
    if (this.vault >= 0) return this.climb(dt);
    let action: Action = 'none';
    let at = 0;
    let speed = 0;
    const moving = Math.hypot(ax.x, ax.y);

    // block
    const want = input.held('b') || input.pressed('b');
    if (this.broken && this.guard > 0.4) this.broken = false;
    const canBlock = want && !this.broken && this.dodgeT < 0 && this.swingT < 0;
    if (canBlock && !this.blocking) this.blockAge = 0;
    this.blocking = canBlock;
    this.guard = Math.min(1, this.guard + dt * (this.blocking ? 0.06 : 0.42));
    ui.guard(this.guard, this.broken);

    // dodge
    if (input.pressed('c') && this.dodgeT < 0 && this.dodgeCool <= 0) {
      this.dodgeT = 0;
      this.dodgeCool = 0.62;
      this.swingT = -1;
      if (moving > 0.1) this.dodgeDir.set(ax.x, 0, -ax.y).normalize();
      else this.dodgeDir.set(-Math.sin(this.face), 0, -Math.cos(this.face));
      this.face = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
      sfx.dodge();
      this.fx.burst(t1.copy(this.pos).setY(0.1), '#cbb89a', 6, 2, 0.09, 0.4);
    }

    // hit
    if (input.pressed('a')) {
      if (this.swingT < 0) {
        if (this.dodgeT < 0) this.startSwing();
      } else this.swingQueued = true;
    } else if (input.held('a') && this.swingT < 0 && this.dodgeT < 0 && this.comboT < 0.36 && !want) this.startSwing();

    // jump
    if (this.saber && input.pressed('j') && this.y <= 0 && this.dodgeT < 0) {
      this.vy = 8.6;
      sfx.hop();
      this.fx.burst(t1.copy(this.pos).setY(0.1), '#a8a8b0', 5, 2, 0.06, 0.35);
    }
    if (this.vy || this.y > 0) {
      this.vy -= 20 * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = this.vy = 0;
        sfx.step();
      }
    }

    // the Force
    if (this.saber && input.pressed('f') && this.forceCool <= 0) this.force();

    // gun
    if (this.hasGun && (input.held('d') || input.pressed('d')) && this.gunCool <= 0 && this.dodgeT < 0) this.shoot();

    if (this.dodgeT >= 0) {
      this.dodgeT += dt;
      at = this.dodgeT / 0.42;
      action = 'roll';
      this.vel.copy(this.dodgeDir).multiplyScalar(10.5 * (1 - at * 0.45));
      if (at >= 1) this.dodgeT = -1;
    } else if (this.swingT >= 0) {
      const dur = this.rig.combo === 3 ? 0.42 : 0.3;
      this.swingT += dt;
      at = this.swingT / dur;
      action = 'swing';
      this.vel.multiplyScalar(Math.exp(-9 * dt));
      if (at > 0.18 && at < 0.75) this.swingHits();
      if (at >= 1) {
        this.swingT = -1;
        this.comboT = 0.45;
        if (this.swingQueued) this.startSwing();
      }
    } else {
      const sp = (this.blocking ? 2.3 : 5.6) * moving;
      const f = 1 - Math.exp(-14 * dt);
      this.vel.x += (ax.x / (moving || 1) * sp - this.vel.x) * f;
      this.vel.z += (-ax.y / (moving || 1) * sp - this.vel.z) * f;
      if (this.blocking) {
        action = 'block';
        const th = this.threat();
        if (th) this.turn(this.angleTo(th), 26 * dt);
      } else if (moving > 0.1) this.turn(Math.atan2(ax.x, -ax.y), 13 * dt);
      speed = Math.min(1, this.vel.length() / 5.6);
      if (this.pushT > 0) action = 'push';
      else if (this.y > 0.05 && action === 'none') action = 'jump';
      if (this.y <= 0 && speed > 0.3 && (this.stepT -= dt * speed) <= 0) {
        this.stepT = 0.29;
        sfx.step();
      }
    }
    this.pos.addScaledVector(this.vel, dt);
    this.collide(this.pos, 0.4, true);
    const g = this.gates[this.room];
    if (g?.high && g.open && this.y > 0.35 && this.pos.z - g.z < 1.9 && Math.abs(this.pos.x) < 1.9) {
      this.vault = 0;
      this.vaultFrom.copy(this.pos).setY(this.y);
      this.vaultTo = g.z - 1.9;
      sfx.dodge();
    }
    this.rig.root.position.copy(this.pos).setY(this.y);
    this.rig.root.rotation.y = this.face;
    this.rig.root.visible = this.hurtT <= 0 || Math.floor(this.time * 18) % 2 === 0;
    this.rig.pose(dt, speed, action, at);
    this.trail.update(action === 'swing' && at < 0.75, this.stickMode ? 0.2 : 0.6);
  }
  /** Diving through a hatch, over the wall below it. */
  private climb(dt: number) {
    const k = (this.vault = Math.min(1, this.vault + dt / 0.75));
    const from = this.vaultFrom;
    this.pos.set(from.x * (1 - k), 0, from.z + (this.vaultTo - from.z) * k);
    this.y = from.y * (1 - k) + Math.sin(Math.PI * k) * 1.75;
    this.face = Math.PI;
    this.rig.root.position.copy(this.pos).setY(this.y);
    this.rig.root.rotation.y = this.face;
    this.rig.root.visible = true;
    this.rig.pose(dt, 0, 'jump', k);
    this.trail.update(false, 0);
    if (k < 1) return;
    this.vault = -1;
    this.y = this.vy = 0;
    this.vel.set(0, 0, -3);
    this.ctx.sfx.slam();
    this.fx.burst(t1.copy(this.pos).setY(0.1), '#a8a8b0', 10, 3, 0.08, 0.5);
  }

  /** Throws every robot in front away, and sends their shots back. */
  private force() {
    const { sfx, ui, save } = this.ctx;
    this.forceCool = FORCE_WAIT;
    this.pushT = 0.35;
    this.swingT = -1;
    this.blocking = false;
    const e0 = this.nearest(9);
    if (e0) this.face = this.angleTo(e0.pos);
    sfx.force();
    this.shake = 0.5;
    if (!save.forced) {
      save.forced = true;
      store(save);
      ui.glow(null);
    }
    const d = V().set(Math.sin(this.face), 0, Math.cos(this.face));
    for (let i = 0; i < 3; i++) this.fx.ring(t1.copy(this.pos).addScaledVector(d, 1 + i * 1.6).setY(0.07), 2.2 + i * 1.3, '#a8d8ff', 0.35 + i * 0.12);
    this.fx.burst(t1.copy(this.pos).addScaledVector(d, 1.2).setY(1), '#cfe8ff', 22, 9, 0.05, 0.4, 0);
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.state === 'drop' || e.thing) continue;
      const far = dist(e.pos, this.pos);
      if (far > 9 || (far > 3 && Math.abs(wrap(this.angleTo(e.pos) - this.face)) > 1)) continue;
      const away = V().copy(e.pos).sub(this.pos).setY(0).normalize();
      if (e.boss) {
        // too strong to throw, but it slides back
        if (e.state === 'move' && (e.move === 'slam' || e.move === 'blink')) continue;
        e.pos.addScaledVector(away, 2.4);
        e.state = 'chase';
        e.cool = 0.7;
        e.root.visible = true;
        this.collide(e.pos, e.r, false);
        continue;
      }
      e.state = 'thrown';
      e.t = 0;
      e.struck = false;
      e.from.copy(away).multiplyScalar(e.kind === 'brute' ? 7 : 12);
    }
    for (const b of this.bolts) {
      if (b.mine || dist(b.m.position, this.pos) > 9) continue;
      b.mine = true;
      b.dmg = this.dmg * 1.6;
      b.v.multiplyScalar(-1.6);
      b.m.lookAt(t1.copy(b.m.position).add(b.v));
    }
  }
  private turn(a: number, max: number) {
    this.face += clamp(wrap(a - this.face), -max, max);
  }

  private startSwing() {
    this.combo = this.comboT > 0 || this.swingQueued ? (this.combo + 1) % 3 : 0;
    this.swingQueued = false;
    this.swingT = 0;
    this.blocking = false;
    this.swingHit.clear();
    this.rig.combo = this.combo === 2 && this.n > 3 ? 3 : this.combo;
    const e = this.nearest(4.6);
    if (e) {
      this.face = this.angleTo(e.pos);
      const gap = dist(e.pos, this.pos) - e.r - 1.1;
      t1.set(Math.sin(this.face), 0, Math.cos(this.face));
      this.vel.copy(t1).multiplyScalar(clamp(gap * 7, 0, 11));
    } else {
      const g = this.gates[this.room];
      if (g && !g.open && g.metal && Math.abs(this.pos.z - g.z) < 3) this.face = Math.PI;
      this.vel.multiplyScalar(0.4);
    }
    this.ctx.sfx.swing(this.saber);
    if (this.n > 4 && this.saber) {
      const m = new THREE.Group();
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(0.9, 0.05, 6, 20, 2.2),
        new THREE.MeshBasicMaterial({ color: this.rig.weapon!.color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      arc.rotation.set(-Math.PI / 2, 0, -Math.PI / 2 - 1.1);
      m.add(arc);
      const d = V().set(Math.sin(this.face), 0, Math.cos(this.face));
      m.position.copy(this.pos).addScaledVector(d, 0.8).setY(0.95);
      m.rotation.y = this.face;
      this.scene.add(m);
      this.bolts.push({ m, v: d.multiplyScalar(15), mine: true, dmg: this.dmg * 0.4, life: 0.55, wave: true, hit: new Set() });
    }
  }

  private swingHits() {
    const spin = this.rig.combo === 3 || this.n > 6;
    const reach = (this.stickMode ? 1.75 : this.n > 0 ? 2.5 : 2.05) + 0.1;
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.state === 'drop' || this.swingHit.has(e)) continue;
      const d = dist(e.pos, this.pos) - e.r;
      if (d > reach || (!spin && d > 0.3 && Math.abs(wrap(this.angleTo(e.pos) - this.face)) > 1.25)) continue;
      this.swingHit.add(e);
      const k = this.rig.combo === 3 ? 2 : this.combo === 2 ? 1.5 : 1;
      this.damage(e, this.dmg * k, this.pos, true);
    }
    for (const s of this.solids) {
      if (!s.cut || Math.hypot(s.x - this.pos.x, s.z - this.pos.z) - s.r > reach - 0.4) continue;
      s.cut = false;
      this.scene.remove(s.group);
      this.solids = this.solids.filter((x) => x !== s);
      const p = V().set(s.x, 0.8, s.z);
      this.fx.burst(p, '#ffb14a', 20, 6, 0.09, 0.7);
      this.fx.burst(p, '#7a7f8c', 16, 4, 0.3, 1);
      this.fx.fireball(p, 2.4);
      this.ctx.sfx.boom();
      this.shake = 0.5;
      this.dropHeart(p);
      return;
    }
    const g = this.gates[this.room];
    if (g && g.metal && !g.open && this.cleared && !this.swingHit.size && this.pos.z - g.z < reach + 0.4 && Math.abs(this.pos.x) < 2.6 && this.swingT < 0.12) {
      this.swingT = 0.121;
      if (g.high && this.y < 0.3) {
        // too low: the blade only scratches the wall
        this.ctx.sfx.block();
        this.fx.burst(t1.set(this.pos.x, 1, g.z + 0.5), '#ffd27a', 5, 4, 0.05, 0.3);
        this.text(this.pos, 'JUMP!', '#ffd21f', 2.2);
        this.ctx.ui.glow('j');
        return;
      }
      g.cuts++;
      const top = g.high ? 2.55 : 1.3;
      // a red-hot cut across the metal
      const cut = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.09, 0.06), neon(g.cuts === 2 ? '#ffd27a' : '#ff9a3c'));
      cut.position.set(0, top, 0.3);
      cut.rotation.z = ([0.6, -0.6, 0][g.cuts - 1] ?? 0) * (g.high ? 0.6 : 1);
      const gl = glow('#ff7a2e', 2.6, 0.7);
      gl.position.set(0, top, 0.5);
      g.group.add(cut, gl);
      this.fx.burst(t1.set(this.pos.x, top, g.z + 0.5), '#ffd27a', 24, 6, 0.05, 0.6);
      this.fx.burst(t1, '#ff7a2e', 14, 2, 0.06, 1.1);
      this.ctx.sfx.sizzle();
      this.shake = 0.35;
      if (g.cuts >= 3) {
        g.group.remove(...g.group.children.filter((c) => c instanceof THREE.Sprite || (c as THREE.Mesh).position.z === 0.3));
        this.ctx.sfx.boom(true);
        this.fx.explode(t1.set(0, top, g.z), 1.6);
        this.openGate(g);
        if (g.high) this.ctx.ui.objective('Jump through the hole!');
      }
    }
  }

  private shoot() {
    const e = this.nearest(14);
    this.gunCool = 0.38;
    this.rig.gunUp = 0.3;
    if (e && this.swingT < 0) this.face = this.angleTo(e.pos);
    const d = V().set(Math.sin(this.face), 0, Math.cos(this.face));
    const from = V().copy(this.pos).addScaledVector(d, 0.8).setY(1.15);
    if (e) d.copy(e.pos).setY(e.height).sub(from).normalize();
    this.bolt(from, d.multiplyScalar(24), true, this.dmg * 0.45, '#ff7a4a');
    this.ctx.sfx.laser();
  }

  private bolt(p: THREE.Vector3, v: THREE.Vector3, mine: boolean, dmg: number, color: string, from?: Enemy) {
    const m = new THREE.Group();
    const c = add(m, new THREE.CapsuleGeometry(0.05, 0.42, 3, 8), neon('#fff6e8'), 0, 0, 0, false);
    c.rotation.x = Math.PI / 2;
    const g = glow(color, 0.95, 0.95);
    m.add(g);
    m.position.copy(p);
    m.lookAt(t1.copy(p).add(v));
    this.scene.add(m);
    this.bolts.push({ m, v, mine, dmg, life: 2.6, from });
  }

  /** Something reaches the player. Returns what happened. */
  private strike(src: THREE.Vector3, dmg: number, kind: 'melee' | 'bolt' | 'ground', by?: Enemy): 'miss' | 'block' | 'perfect' | 'hit' {
    if (this.dead || this.dodgeT >= 0 || this.vault >= 0 || (kind === 'ground' && this.y > 0.3) || (kind === 'bolt' && this.y > 1.1)) {
      if (!this.dead) this.onDodged();
      return 'miss';
    }
    if (kind !== 'ground' && this.blocking) {
      const p = t1.set(Math.sin(this.face), 0, Math.cos(this.face)).multiplyScalar(0.6).add(this.pos).setY(1.1).clone();
      const color = this.rig.weapon!.color;
      if (this.blockAge < this.window) {
        this.ctx.sfx.perfect();
        this.fx.burst(p, '#ffffff', 14, 6, 0.06, 0.35);
        this.fx.burst(p, color, 14, 5, 0.08, 0.4);
        this.fx.fireball(p, 2.6, color, 0.22);
        this.text(this.pos, 'PERFECT!', '#ffc247');
        this.guard = Math.min(1, this.guard + 0.25);
        this.slowmo = 0.22;
        if (this.n > 8 && this.hp < this.maxHp) this.heal();
        if (by && kind === 'melee') this.stun(by, by.boss ? 1.9 : 1.6);
        this.onBlock(true, kind === 'bolt');
        // keep the window open for the next hit of a combo
        this.blockAge = Math.min(this.blockAge, 0.1);
        return 'perfect';
      }
      this.guard -= this.guardCost * (dmg > 1 ? 1.4 : 1);
      this.ctx.sfx.block();
      this.fx.burst(p, color, 9, 4, 0.06, 0.3);
      this.fx.fireball(p, 1.2, color, 0.15);
      this.vel.addScaledVector(t1.copy(this.pos).sub(src).setY(0).normalize(), 3);
      if (this.guard <= 0) {
        this.guard = 0;
        this.broken = true;
        this.blocking = false;
        this.text(this.pos, 'GUARD BROKEN', '#ff6a5a');
      } else this.text(this.pos, 'BLOCK', '#9fe0ff');
      this.onBlock(false, kind === 'bolt');
      return 'block';
    }
    if (this.hurtT > 0) return 'miss';
    this.hurtT = 1;
    this.swingT = -1;
    this.shake = 0.7;
    this.stop = 0.06;
    this.ctx.sfx.hurt();
    this.rig.hitFlash();
    this.vel.addScaledVector(t1.copy(this.pos).sub(src).setY(0).normalize(), 7);
    this.onHurt();
    if (!this.safe) {
      this.hp = Math.max(0, this.hp - dmg);
      this.ctx.ui.health(this.hp, this.maxHp);
      this.text(this.pos, 'OUCH', '#ff6a5a');
      if (this.hp <= 0) {
        this.dead = 0.001;
        this.rig.root.visible = true;
        this.ctx.sfx.lose();
        this.ctx.sfx.hum(0);
        this.slowmo = 0.8;
      }
    }
    return 'hit';
  }
  private heal() {
    this.hp = Math.min(this.maxHp, this.hp + 1);
    this.ctx.ui.health(this.hp, this.maxHp);
    this.ctx.sfx.pickup();
    this.text(this.pos, '+1', '#ff7a8a', 2.3);
  }

  // ---------- enemies ----------

  spawn(kind: Foe | Thing | 'boss', x: number, z: number, boss?: BossDef): Enemy {
    const e = new Enemy(kind, this.def.tough, boss);
    e.pos.set(x, 0, z);
    this.scene.add(e.root);
    this.enemies.push(e);
    if (e.rig?.weapon) this.trails.set(e, e.rig.blades.map((b) => new Trail(this.scene, e.rig!, b)));
    this.fx.ring(t1.set(x, 0.06, z), 1.3, boss?.blade ?? '#ff8a5a', 0.6);
    return e;
  }
  /** Machines and cages stand spread over the room. */
  private place(kind: Thing, i: number, n: number) {
    const room = this.def.rooms[this.room];
    const w = this.def.width / 2 - 2.6;
    const x = n === 1 ? 0 : (i % 2 ? 1 : -1) * w * (i > 1 ? 0.75 : 1);
    const z = this.starts[this.room] - room.len * (0.4 + (Math.floor(i / 2) * 0.34 + (i % 2) * 0.12));
    const e = this.spawn(kind, x, z);
    e.cool = 3 + i * 2;
    if (kind === 'cage') {
      const r = new Rig(LOOKS.prisoner as Look);
      r.root.position.set(x, 0.2, z);
      this.scene.add(r.root);
      this.captives.set(e, r);
    }
  }
  private still(e: Enemy, dt: number) {
    e.root.position.copy(e.pos);
    if (e.state === 'dead') {
      e.root.scale.multiplyScalar(Math.exp(-12 * dt));
      return;
    }
    // solid: you can't stand inside it
    const gap = dist(e.pos, this.pos);
    if (gap < e.r + 0.4 && gap > 0.01) {
      this.pos.x = e.pos.x + ((this.pos.x - e.pos.x) / gap) * (e.r + 0.4);
      this.pos.z = e.pos.z + ((this.pos.z - e.pos.z) / gap) * (e.r + 0.4);
    }
    // shakes when it's hit
    e.slow = Math.max(0, e.slow);
    if (e.spark > 0) {
      e.spark -= dt;
      e.root.position.x += Math.sin(this.time * 70) * 0.05;
    }
    const spin = e.root.getObjectByName('spin');
    if (spin) spin.position.y = 2.3 + Math.sin(this.time * 3) * 0.12;
    this.captives.get(e)?.pose(dt, 0, 'none', 0);
    if (e.thing !== 'maker') return;
    e.cool -= dt;
    if (e.cool > 0) return;
    e.cool = 7.5;
    if (this.enemies.filter((o) => !o.thing && o.state !== 'dead').length > 3) return;
    const b = this.spawn(Math.random() < 0.7 ? 'guard' : 'shooter', e.pos.x * 0.7, e.pos.z + 1.7);
    b.hp = b.max = Math.ceil(b.max * 0.7);
    this.fx.fireball(t1.copy(e.pos).setY(2.2), 3, '#ff8a3c', 0.4);
    this.ctx.sfx.door();
  }
  private things() {
    const want = this.def.rooms[this.room].things;
    if (!want) return;
    const left = this.enemies.filter((e) => e.thing && e.state !== 'dead').length;
    this.ctx.ui.objective(left ? `${want.kind === 'cage' ? 'Free the prisoners' : 'Break the robot makers'}: ${want.n - left} of ${want.n}` : 'Beat the robots!');
  }
  /** Prisoners run home. */
  private free(dt: number) {
    this.freed = this.freed.filter((f) => {
      f.t += dt;
      const r = f.rig.root;
      if (f.t > 0.7) {
        r.position.z += 5 * dt;
        r.position.x += (0 - r.position.x) * dt * 0.6;
        r.position.y = 0;
        r.rotation.y = 0;
      }
      f.rig.pose(dt, f.t > 0.7 ? 1 : 0, 'none', 0);
      if (f.t < 4) return true;
      this.scene.remove(r);
      return false;
    });
  }
  private stun(e: Enemy, secs: number) {
    if (e.state === 'dead') return;
    e.state = 'stun';
    e.t = -secs;
    e.cool = 0.8;
  }

  private damage(e: Enemy, d: number, src: THREE.Vector3, melee: boolean) {
    if (e.state === 'dead' || e.state === 'drop') return;
    // nothing but a boss survives a lightsaber
    const slice = melee && this.saber && !e.boss && !e.thing;
    if (slice) d = e.hp + 1;
    const open = e.state === 'stun' || e.state === 'rest';
    const p = t1.copy(e.pos).setY(e.height).clone();
    if (e.thing) e.spark = 0.25;
    if (!slice && e.kind === 'shield' && (e.state === 'chase' || e.state === 'windup') && Math.abs(wrap(Math.atan2(src.x - e.pos.x, src.z - e.pos.z) - e.face)) < 1.15) {
      // hits from the front stop at the shield
      this.ctx.sfx.block();
      this.fx.burst(p, '#bfe4ff', 8, 5, 0.05, 0.3);
      e.cool = Math.min(e.cool, 0.3);
      if (!this.told) {
        this.told = true;
        this.ctx.ui.banner('Shield robot!', 'Your lightsaber cuts right through the shield');
      }
      return;
    }
    if (e.boss) {
      if (e.state === 'move' && (e.move === 'slam' || e.move === 'blink')) return;
      if (!open) {
        // the boss blocks from the front until you make an opening
        d *= 0.3;
        if (melee) {
          this.ctx.sfx.block();
          this.fx.burst(p, e.boss.blade, 8, 5, 0.06, 0.3);
          if (e.state === 'chase') e.cool = Math.min(e.cool, 0.35);
        }
      } else if (e.state === 'stun') d *= 1.4;
    } else if (melee && open === false && !e.thing && e.kind !== 'brute' && e.state !== 'stun') {
      e.pos.addScaledVector(t2.copy(e.pos).sub(src).setY(0).normalize(), 0.35);
      // a hit during the windup knocks the attack out of small robots
      if (e.state === 'windup' && e.t < 0.45) {
        e.state = 'chase';
        e.cool = 0.5;
      }
    }
    e.hp -= d;
    e.rig?.hitFlash();
    if (melee && (!e.boss || open)) {
      this.ctx.sfx.hit();
      this.stop = 0.045;
      this.shake = Math.max(this.shake, 0.3);
      this.fx.burst(p, this.stickMode ? '#ffe0a8' : '#ffd27a', 10, 5, 0.07, 0.4);
      this.fx.fireball(p, 1.3, this.rig.weapon!.color, 0.14);
      if (this.saber) {
        if (this.n > 2 && !e.thing) e.burn = 3;
        if (this.n > 5 && !e.thing) e.slow = 2;
        if (this.n > 7) this.zap(e);
      }
    }
    if (e.boss) {
      const third = Math.floor((1 - e.hp / e.max) * 4);
      if (third > e.drops && e.hp > 0) {
        e.drops = third;
        this.dropHeart(e.pos);
      }
    }
    if (e.hp <= 0) this.kill(e);
  }
  private zap(from: Enemy) {
    let n = 0;
    for (const o of this.enemies) {
      if (o === from || o.state === 'dead' || o.state === 'drop' || dist(o.pos, from.pos) > 6 || n++ > 2) continue;
      const a = V().copy(from.pos).setY(from.height);
      const b = V().copy(o.pos).setY(o.height);
      for (let i = 0; i <= 8; i++) this.fx.fireball(t1.copy(a).lerp(b, i / 8).add(t2.randomDirection().multiplyScalar(0.18)), 0.7, '#a8c8ff', 0.22);
      this.damage(o, this.dmg * 0.5, from.pos, false);
    }
  }
  private kill(e: Enemy) {
    e.state = 'dead';
    e.t = 0;
    const p = V().copy(e.pos).setY(e.height);
    if (e.boss) {
      this.slowmo = 1.3;
      this.shake = 1.1;
      this.ctx.sfx.boom(true);
      this.fx.explode(p, 1.6);
      for (const o of this.enemies) if (o !== e && o.state !== 'dead') this.kill(o);
      this.clearHazards();
    } else {
      const c = new THREE.Color((e.rig?.look.main as string) ?? '#8a8f9b');
      this.fx.burst(p, c, 12, 5, 0.17, 1);
      this.fx.burst(p, '#ffb14a', 12, 6, 0.07, 0.5);
      this.fx.fireball(p, e.kind === 'brute' ? 4 : 2.4);
      this.ctx.sfx.boom();
      if (this.hp < this.maxHp && !this.safe && Math.random() < 0.28) this.dropHeart(e.pos);
    }
    if (e.thing) {
      const r = this.captives.get(e);
      if (r) {
        this.captives.delete(e);
        this.freed.push({ rig: r, t: 0 });
        this.text(e.pos, 'THANK YOU!', '#8affb0', 2.6);
        this.ctx.sfx.good();
        this.dropHeart(e.pos);
      } else this.fx.explode(p, 1.4);
      this.things();
    }
    this.onKill();
  }

  private enemy(e: Enemy, dt0: number) {
    if (e.thing) {
      e.t += dt0;
      return this.still(e, dt0);
    }
    e.slow -= dt0;
    const dt = e.slow > 0 ? dt0 * (e.boss ? 0.78 : 0.5) : dt0;
    e.t += dt;
    if (e.state !== 'dead' && e.burn > 0) {
      e.burn -= dt0;
      e.spark -= dt0;
      if (e.spark <= 0) {
        e.spark = 0.5;
        this.fx.fireball(t1.copy(e.pos).setY(e.height), 1.4, '#ff8a2e', 0.4);
        this.damage(e, this.dmg * 0.25, this.pos, false);
      }
    }
    const d = dist(e.pos, this.pos);
    const to = Math.atan2(this.pos.x - e.pos.x, this.pos.z - e.pos.z);
    let action: Action = 'none';
    let at = 0;
    let speed = 0;
    let lift = 0;
    if (e.state !== 'thrown') e.root.rotation.x = 0;
    const face = (rate: number) => (e.face += clamp(wrap(to - e.face), -rate * dt, rate * dt));

    if (e.state === 'dead') {
      if (e.boss) {
        action = 'dead';
        at = Math.min(1, e.t / 1.2);
      } else {
        e.root.scale.multiplyScalar(Math.exp(-14 * dt));
        action = 'dead';
        at = e.t;
      }
    } else if (e.state === 'drop') {
      const k = Math.min(1, e.t / 0.55);
      lift = (1 - k * k) * 9;
      e.face = to;
      if (k >= 1) {
        e.state = 'chase';
        e.t = 0;
        this.ctx.sfx.slam();
        this.fx.burst(t1.copy(e.pos).setY(0.1), '#b8a88f', 8, 3, 0.1, 0.5);
        if (e.boss) this.shake = 0.9;
      }
    } else if (e.state === 'thrown') {
      const k = Math.min(1, e.t / 0.85);
      action = 'stun';
      lift = Math.sin(Math.PI * k) * (e.kind === 'brute' ? 1.3 : 2.5) + 0.001;
      e.root.rotation.x = -k * Math.PI * 2;
      const x = e.pos.x + e.from.x * dt;
      e.pos.addScaledVector(e.from, dt);
      this.collide(e.pos, e.r, false);
      // into a wall, or into a friend
      if (!e.struck && Math.abs(e.pos.x - x) > 0.05) {
        e.struck = true;
        this.fx.burst(t1.copy(e.pos).setY(lift + 1), '#ffb14a', 10, 5, 0.06, 0.4);
        this.ctx.sfx.hit();
        this.damage(e, this.dmg * 2, this.pos, false);
      }
      for (const o of this.enemies) {
        if (o === e || o.thing || o.state === 'dead' || o.state === 'thrown' || dist(o.pos, e.pos) > o.r + e.r + 0.4) continue;
        this.damage(o, this.dmg * 2, e.pos, false);
        if (!o.boss) this.stun(o, 0.9);
      }
      if (k >= 1 && (e.state as string) === 'thrown') {
        e.root.rotation.x = 0;
        this.ctx.sfx.slam();
        this.fx.burst(t1.copy(e.pos).setY(0.1), '#b8a88f', 10, 4, 0.1, 0.5);
        this.stun(e, 1.1);
        this.damage(e, this.dmg * 2, this.pos, false);
      }
    } else if (e.state === 'stun') {
      action = 'stun';
      if (Math.random() < dt * 9) this.fx.burst(t1.copy(e.pos).setY(e.height * 1.6), '#ffe27a', 1, 1.5, 0.08, 0.5, 0);
      if (e.t >= 0) {
        e.state = 'chase';
        e.t = 0;
      }
    } else if (e.boss) {
      const r = this.bossTurn(e, dt, d, to, face);
      action = r.action;
      at = r.at;
      speed = r.speed;
      lift = r.lift ?? 0;
    } else {
      const f = FOES[e.kind as Foe];
      const w2 = f.windup * 0.35;
      const ranged = e.kind === 'shooter' || e.kind === 'drone' || e.kind === 'bomber';
      if (e.state === 'chase') {
        e.cool -= dt;
        face(7);
        const goal = ranged ? f.range * 0.75 : f.range * 0.8 + e.r;
        let move = 0;
        if (!e.idle) {
          if (d > goal + 0.4) move = 1;
          else if (ranged && d < goal - 2.2) move = -0.7;
          // circle a little while waiting
          const side = Math.sin(this.time * 0.7 + e.max * 3 + e.r * 40) * 0.45;
          const vx = Math.sin(to) * move + Math.cos(to) * side;
          const vz = Math.cos(to) * move - Math.sin(to) * side;
          e.pos.x += vx * f.speed * dt;
          e.pos.z += vz * f.speed * dt;
          speed = Math.min(1, Math.hypot(vx, vz)) * 0.75;
          const busy = this.enemies.filter((o) => o !== e && (o.state === 'windup' || o.state === 'swing')).length;
          if (e.cool <= 0 && d < f.range + e.r + (ranged ? 3 : 0.3) && busy < (this.def.tough > 5 ? 4 : this.def.tough > 2 ? 3 : 2) && !this.dead) this.begin(e);
        }
      } else if (e.state === 'windup') {
        action = ranged ? 'shoot' : e.kind === 'brute' ? 'slam' : 'windup';
        const w = f.windup;
        if (e.t < w * 0.7) face(6);
        if (!e.cued && e.t > w - 0.3) {
          e.cued = true;
          this.cue(e);
        }
        if (e.t >= w) {
          e.t = 0;
          if (e.kind === 'bomber') {
            // a bomb that lands where you're standing, and one where you might run
            this.circle(V().copy(this.pos), 2, 1.15, 1, true, e);
            const p = V().copy(this.pos).add(t2.set(rnd(-3, 3), 0, rnd(-3, 3)));
            this.collide(p, 0.5, false);
            this.circle(p, 1.7, 1.35, 1, true, e);
            e.state = 'rest';
          } else if (ranged) {
            this.fire(e, 0, e.kind === 'drone' ? 8.5 : 10.5);
            e.state = 'rest';
          } else e.state = 'swing';
        }
      } else if (e.state === 'swing') {
        action = 'swing';
        at = e.t / 0.3;
        if (e.kind === 'brute' && e.rig) e.rig.combo = 2;
        if (!e.struck && at > 0.35) {
          e.struck = true;
          if (e.kind !== 'brute' && d < f.range + 0.75 && Math.abs(wrap(to - e.face)) < 1.1) {
            const r = this.strike(e.pos, 1, 'melee', e);
            if (r === 'perfect') return this.show(e, dt, action, at, 0, 0);
          }
        }
        if (at >= 1) {
          e.state = 'rest';
          e.t = 0;
          if (e.kind === 'knight' && e.step++ % 2 === 0) {
            // a quick second cut from the other side
            e.state = 'windup';
            e.t = w2;
            e.struck = e.cued = false;
            if (e.rig) e.rig.combo = e.rig.combo ? 0 : 1;
          }
        }
      } else if (e.state === 'rest') {
        action = ranged ? (e.t < 0.25 ? 'shoot' : 'none') : 'recover';
        if (e.t > (ranged ? 0.4 : 0.7)) {
          e.state = 'chase';
          e.cool = f.rest * rnd(0.6, 1.3);
        }
      }
    }

    // don't stand inside each other
    if (e.state !== 'dead' && lift === 0) {
      for (const o of this.enemies) {
        if (o === e || o.state === 'dead') continue;
        const gap = dist(e.pos, o.pos);
        const min = e.r + o.r + 0.35;
        if (gap < min && gap > 0.01) {
          e.pos.x += ((e.pos.x - o.pos.x) / gap) * (min - gap) * 0.5;
          e.pos.z += ((e.pos.z - o.pos.z) / gap) * (min - gap) * 0.5;
        }
      }
      const gap = dist(e.pos, this.pos);
      const min = e.r + 0.55;
      if (gap < min && gap > 0.01 && this.dodgeT < 0) {
        e.pos.x += ((e.pos.x - this.pos.x) / gap) * (min - gap);
        e.pos.z += ((e.pos.z - this.pos.z) / gap) * (min - gap);
      }
      this.collide(e.pos, e.r, false);
    }
    this.show(e, dt, action, at, speed, lift);
  }

  private show(e: Enemy, dt: number, action: Action, at: number, speed: number, lift: number) {
    e.root.position.copy(e.pos).setY(lift);
    e.root.rotation.y = e.face;
    if (e.drone) {
      e.root.position.y += 1.4 + Math.sin(this.time * 3 + e.max) * 0.15;
      if (action === 'stun') e.root.rotation.z = Math.sin(this.time * 14) * 0.4;
      else e.root.rotation.z = 0;
    }
    e.rig?.pose(dt, speed, action, at);
    const cut = (action === 'swing' && at < 0.8) || action === 'whirl';
    this.trails.get(e)?.forEach((t, i) => t.update(cut && (i < 2 || e.rig!.unfold > 0.9), e.boss ? 0.45 : 0.3));
  }

  /** Start a normal robot's attack. */
  begin(e: Enemy) {
    e.state = 'windup';
    e.t = 0;
    e.struck = e.cued = false;
    if (e.rig) e.rig.combo = Math.random() < 0.5 ? 0 : 1;
    if (e.kind === 'brute') {
      e.target.copy(this.pos).sub(e.pos).setY(0);
      e.target.clampLength(0, 2).add(e.pos);
      this.circle(e.target, 2.5, FOES.brute.windup + 0.12, 1, false, e);
    }
  }
  /** A flash just before a hit lands: block now for a perfect. */
  private cue(e: Enemy) {
    const p = V();
    if (e.rig?.weapon) e.rig.tip.getWorldPosition(p);
    else p.copy(e.pos).setY(e.height);
    this.fx.fireball(p, 1.9, '#ffffff', 0.2);
    this.fx.fireball(p, 2.6, '#ff5a3c', 0.26);
    this.ctx.sfx.warn();
  }
  private fire(e: Enemy, spread: number, speed: number, color = '#ff5a3c') {
    const from = V().copy(e.pos).setY(e.drone ? 1.35 : 1.2 * (e.rig?.look.scale ?? 1));
    const a = Math.atan2(this.pos.x - e.pos.x, this.pos.z - e.pos.z) + spread;
    from.x += Math.sin(a) * 0.7;
    from.z += Math.cos(a) * 0.7;
    const v = V().set(Math.sin(a), 0, Math.cos(a)).multiplyScalar(speed);
    v.y = (1 - from.y) / Math.max(0.3, dist(from, this.pos) / speed);
    this.bolt(from, v, false, 1, color, e);
    this.ctx.sfx.laser(true);
  }

  // ---------- bosses ----------

  private bossTurn(e: Enemy, dt: number, d: number, to: number, face: (r: number) => void): { action: Action; at: number; speed: number; lift?: number } {
    const b = e.boss!;
    const quick = 1 / (1 + b.level * 0.055);
    const rage = e.hp < e.max * 0.5;
    if (rage && !e.angry && e.state === 'chase') {
      // half health: something new
      e.angry = true;
      if (b.rage) {
        this.ctx.ui.say(b.name, b.rage, 4);
        e.state = 'move';
        e.move = 'roar';
        e.t = 0;
      }
    }
    if (e.rig && e.angry && b.blades && e.rig.unfold < 1) e.rig.unfold = Math.min(1, e.rig.unfold + dt * 1.8);
    if (e.state === 'chase') {
      e.cool -= dt;
      face(6);
      const goal = 2.6;
      const m = d > goal + 0.3 ? 1 : d < goal - 0.7 ? -0.5 : 0;
      const side = Math.sin(this.time * 0.8) * 0.4;
      const sp = 3.6 + b.level * 0.12;
      e.pos.x += (Math.sin(to) * m + Math.cos(to) * side) * sp * dt;
      e.pos.z += (Math.cos(to) * m - Math.sin(to) * side) * sp * dt;
      if (e.cool <= 0 && !this.dead) {
        let options = b.moves.filter((x) => x !== e.last || b.moves.length < 3);
        if (this.enemies.length > 2) options = options.filter((x) => x !== 'adds');
        if (d > 5) options = options.filter((x) => x !== 'combo').concat(options.includes('charge') ? 'charge' : []);
        e.move = options[Math.floor(Math.random() * options.length)] ?? 'combo';
        e.last = e.move;
        e.state = 'move';
        e.t = 0;
        e.step = 0;
        e.struck = e.cued = false;
      }
      return { action: m === 0 ? 'block' : 'none', at: 0, speed: Math.abs(m) * 0.8 };
    }
    if (e.state === 'rest') {
      if (e.t > 1.25 * quick + 0.15) {
        e.state = 'chase';
        e.cool = (rage ? 0.35 : 0.85) * quick + Math.random() * 0.3;
      }
      return { action: 'recover', at: 0, speed: 0 };
    }
    const rest = () => {
      e.state = 'rest';
      e.t = 0;
    };
    const next = () => {
      e.step++;
      e.t = 0;
      e.struck = e.cued = false;
    };
    const dmg = b.level >= 8 ? 2 : 1;

    switch (e.move) {
      case 'combo': {
        const hits = rage || b.level > 3 ? 3 : 2;
        const w = (e.step === 0 ? 0.72 : 0.46) * quick;
        if (e.t < w) {
          if (e.rig) e.rig.combo = e.step % 3;
          face(8);
          if (d > 2.4) {
            e.pos.x += Math.sin(e.face) * 6 * dt;
            e.pos.z += Math.cos(e.face) * 6 * dt;
          }
          if (!e.cued && e.t > w - 0.27) {
            e.cued = true;
            this.cue(e);
          }
          return { action: 'windup', at: e.t / w, speed: 0 };
        }
        const at = (e.t - w) / 0.28;
        if (!e.struck && at > 0.3) {
          e.struck = true;
          this.ctx.sfx.swing(true);
          if (d < 3.1 && Math.abs(wrap(to - e.face)) < 1.2) this.strike(e.pos, 1, 'melee', e);
          if (e.state === 'stun') return { action: 'stun', at: 0, speed: 0 };
        }
        if (at >= 1) {
          next();
          if (e.step >= hits) rest();
        }
        return { action: 'swing', at, speed: 0 };
      }
      case 'roar': {
        if (e.t > 0.5 && !e.struck) {
          e.struck = true;
          this.ctx.sfx.ignite();
          this.shake = 0.6;
          this.fx.ring(t1.copy(e.pos).setY(0.08), 4, b.blade, 0.6);
        }
        if (e.t > 1.3) {
          e.state = 'chase';
          e.cool = 0.4;
        }
        return { action: 'whirl', at: 0, speed: 0 };
      }
      case 'whirl': {
        // walks at you behind a wheel of blades: back off, or keep blocking
        const w = 0.8 * quick;
        face(e.t < w ? 8 : 2.4);
        if (!e.cued && e.t > w - 0.3) {
          e.cued = true;
          this.cue(e);
        }
        if (e.t > w) {
          e.pos.x += Math.sin(e.face) * 3.9 * dt;
          e.pos.z += Math.cos(e.face) * 3.9 * dt;
          const beat = Math.floor((e.t - w) / 0.42);
          if (beat >= e.step) {
            e.step = beat + 1;
            this.ctx.sfx.swing(true);
            if (d < 2.7 && Math.abs(wrap(to - e.face)) < 1) this.strike(e.pos, 1, 'melee', e);
            if ((e.state as string) === 'stun') return { action: 'stun', at: 0, speed: 0 };
          }
          if (Math.random() < dt * 30) this.fx.burst(t1.copy(e.pos).addScaledVector(t2.set(Math.sin(e.face), 0, Math.cos(e.face)), 1).setY(0.08), '#ffd27a', 2, 4, 0.045, 0.3);
          if (e.t > w + (rage ? 2.3 : 1.7)) rest();
        }
        return { action: 'whirl', at: 0, speed: e.t > w ? 0.5 : 0 };
      }
      case 'slam': {
        const w = 0.95 * quick;
        if (e.step === 0) {
          e.from.copy(e.pos);
          e.target.copy(this.pos);
          this.collide(e.target, 1, false);
          this.circle(e.target, 2.9 + b.level * 0.06, w, dmg, false, e);
          next();
          this.ctx.sfx.dodge();
        }
        const k = Math.min(1, e.t / w);
        e.pos.lerpVectors(e.from, e.target, k);
        e.pos.y = 0;
        if (k >= 1) {
          this.shake = 0.8;
          if (rage && e.step < 3 && b.level > 1) {
            e.step++;
            e.t = 0;
            e.from.copy(e.pos);
            e.target.copy(this.pos);
            this.collide(e.target, 1, false);
            this.circle(e.target, 2.9 + b.level * 0.06, w, dmg, false, e);
          } else rest();
        }
        return { action: 'leap', at: k, speed: 0, lift: 0.001 };
      }
      case 'fan': {
        const w = 0.65 * quick;
        face(6);
        if (!e.cued && e.t > w - 0.27) {
          e.cued = true;
          this.cue(e);
        }
        if (e.t > w) {
          const n = b.level > 4 ? 2 : 1;
          for (let i = -n; i <= n; i++) this.fire(e, i * 0.24, 11 + b.level * 0.3, b.pistol ?? b.blade);
          next();
          if (e.step >= (rage ? 3 : 2)) rest();
        }
        return { action: 'shoot', at: 0, speed: 0 };
      }
      case 'charge': {
        const w = 0.8 * quick;
        if (e.t < w) {
          face(9);
          if (e.rig) e.rig.combo = 0;
          if (!e.cued && e.t > w - 0.27) {
            e.cued = true;
            this.cue(e);
          }
          return { action: 'windup', at: 0, speed: 0 };
        }
        const k = (e.t - w) / 0.5;
        e.pos.x += Math.sin(e.face) * 19 * dt;
        e.pos.z += Math.cos(e.face) * 19 * dt;
        this.fx.burst(t1.copy(e.pos).setY(0.2), b.blade, 1, 2, 0.1, 0.4, 0);
        if (!e.struck && d < 1.9) {
          e.struck = true;
          this.strike(e.pos, dmg, 'melee', e);
          if ((e.state as string) === 'stun') return { action: 'stun', at: 0, speed: 0 };
        }
        if (k >= 1) {
          next();
          if (e.step >= (rage ? 2 : 1)) rest();
        }
        return { action: 'swing', at: 0.2, speed: 1 };
      }
      case 'adds': {
        if (e.step === 0 && e.t > 0.6) {
          next();
          const n = b.level > 5 ? 3 : 2;
          for (let i = 0; i < n; i++) this.spawnNear(i % 2 ? 'shooter' : 'guard');
          rest();
        }
        return { action: 'slam', at: 0, speed: 0 };
      }
      case 'rings': {
        const w = 0.75 * quick;
        if (e.t > w) {
          this.wavering(e.pos, b.blade, 6.5 + b.level * 0.2, dmg);
          this.ctx.sfx.slam();
          this.shake = 0.6;
          next();
          if (e.step >= (rage ? 3 : 2)) rest();
        }
        return { action: 'slam', at: 0, speed: 0 };
      }
      case 'meteors': {
        const n = 4 + Math.floor(b.level / 2);
        if (e.t > 0.32 * quick) {
          const p = V().copy(this.pos);
          if (e.step % 2) p.add(t1.set(rnd(-4, 4), 0, rnd(-4, 4)));
          this.collide(p, 0.5, false);
          this.circle(p, 1.7, 1.0, dmg, true, e);
          next();
          if (e.step >= n) rest();
        }
        return { action: 'slam', at: 0, speed: 0 };
      }
      default: {
        // blink: vanish, come back behind you, strike
        if (e.step === 0) {
          this.fx.fireball(t1.copy(e.pos).setY(1), 3, b.blade, 0.3);
          this.ctx.sfx.dodge();
          next();
          e.root.visible = false;
        }
        if (e.t < 0.55) return { action: 'none', at: 0, speed: 0, lift: 0.001 };
        const a = this.face + Math.PI + rnd(-0.5, 0.5);
        e.pos.set(this.pos.x + Math.sin(a) * 2.3, 0, this.pos.z + Math.cos(a) * 2.3);
        this.collide(e.pos, e.r, false);
        e.root.visible = true;
        this.fx.fireball(t1.copy(e.pos).setY(1), 3, b.blade, 0.3);
        e.move = 'combo';
        e.step = 0;
        e.t = 0;
        e.struck = e.cued = false;
        return { action: 'windup', at: 0, speed: 0 };
      }
    }
  }

  // ---------- things on the ground ----------

  private circle(p: THREE.Vector3, r: number, dur: number, dmg: number, meteor: boolean, by?: Enemy) {
    const mk = (g: THREE.BufferGeometry, o: number) => {
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ff3a2a', transparent: true, opacity: o, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.copy(p).setY(0.05);
      this.scene.add(m);
      return m;
    };
    const m = mk(new THREE.RingGeometry(r * 0.94, r, 48), 0.9);
    const fill = mk(new THREE.CircleGeometry(r, 48), 0.32);
    let rock: THREE.Mesh | undefined;
    if (meteor) {
      rock = add(this.scene, new THREE.IcosahedronGeometry(0.45, 0), neon('#ffb060'), p.x, 14, p.z, false);
      const g = glow('#ff7a2e', 3, 0.9);
      rock.add(g);
    }
    this.hazards.push({ kind: 'circle', pos: V().copy(p), r, t: 0, dur, dmg, done: false, m, fill, meteor: rock, by });
  }
  private wavering(p: THREE.Vector3, color: string, speed: number, dmg: number) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 }));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(p).setY(0.25);
    this.scene.add(m);
    this.hazards.push({ kind: 'wave', pos: V().copy(p), r: 0.5, t: 0, dur: 16 / speed, dmg, done: false, m });
  }
  /** A low laser beam sweeps through the room toward the player. */
  private beam() {
    const { sfx, ui } = this.ctx;
    const w = this.def.width - 0.6;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, w, 8), neon('#ff3a2a'));
    m.rotation.z = Math.PI / 2;
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.7), new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    halo.rotation.set(-Math.PI / 2, 0, Math.PI / 2, 'ZXY');
    halo.position.x = -0.22;
    m.add(halo);
    const len = this.def.rooms[this.room].len;
    m.position.set(0, 0.32, this.starts[this.room] - len + 0.8);
    this.scene.add(m);
    this.hazards.push({ kind: 'beam', pos: m.position.clone(), r: 7, t: 0, dur: (len - 1.6) / 7, dmg: 1, done: false, m });
    sfx.laser(true);
    if (this.beamTold) return;
    this.beamTold = true;
    ui.banner('Laser beam!', 'Jump over it');
    ui.glow('j');
  }
  private moveHazards(dt: number) {
    for (const h of this.hazards) {
      h.t += dt;
      const d = dist(h.pos, this.pos);
      if (h.kind === 'beam') {
        h.pos.z += h.r * dt;
        h.m.position.z = h.pos.z;
        if (Math.abs(h.pos.z - this.pos.z) < 0.28 && h.dmg && this.strike(h.pos, h.dmg, 'ground') === 'hit') h.dmg = 0;
        if (h.t >= h.dur) h.done = true;
      } else if (h.kind === 'circle') {
        const k = Math.min(1, h.t / h.dur);
        h.fill!.scale.setScalar(Math.max(0.01, k));
        if (h.meteor) h.meteor.position.y = 14 * (1 - k * k);
        if (h.by?.state === 'stun' || h.by?.state === 'dead') h.done = true;
        else if (k >= 1) {
          h.done = true;
          this.ctx.sfx.slam();
          this.shake = Math.max(this.shake, 0.55);
          this.fx.ring(t1.copy(h.pos).setY(0.08), h.r * 1.25, '#ffcf8a', 0.4);
          this.fx.burst(t1.setY(0.2), h.meteor ? '#ff9a4a' : '#b8a88f', 14, 5, 0.14, 0.6);
          if (h.meteor) this.fx.fireball(t1.setY(0.6), h.r * 2.2);
          if (d < h.r + 0.2) this.strike(h.pos, h.dmg, 'ground');
          else this.onDodged();
        }
      } else {
        const was = h.r;
        h.r = 0.5 + 16 * (h.t / h.dur);
        h.m.scale.set(h.r, h.r, 1);
        (h.m.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - (h.t / h.dur) ** 3);
        if (d > was - 0.35 && d < h.r + 0.35 && h.t < h.dur * 0.95) {
          // jumping through it counts, and it can only hit once
          if (this.strike(h.pos, h.dmg, 'ground') === 'hit') h.dmg = 0;
        }
        if (h.t >= h.dur) h.done = true;
      }
      if (h.done) this.dropHazard(h);
    }
    this.hazards = this.hazards.filter((h) => !h.done);
  }
  private dropHazard(h: Hazard) {
    for (const m of [h.m, h.fill, h.meteor]) {
      if (!m) continue;
      this.scene.remove(m);
      m.geometry.dispose();
    }
  }
  private clearHazards() {
    for (const h of this.hazards) this.dropHazard(h);
    this.hazards = [];
    for (const b of this.bolts) this.scene.remove(b.m);
    this.bolts = [];
  }

  private moveBolts(dt: number) {
    for (const b of this.bolts) {
      b.life -= dt;
      const p = b.m.position;
      p.addScaledVector(b.v, dt);
      if (Math.abs(p.x) > this.def.width / 2 + (this.def.theme.indoor ? 0 : 3) || p.y < 0.05) {
        b.life = 0;
        this.fx.burst(p, '#ffb14a', 4, 3, 0.05, 0.25);
      }
      if (b.life <= 0) continue;
      if (b.mine) {
        for (const e of this.enemies) {
          if (e.state === 'dead' || e.state === 'drop' || b.hit?.has(e)) continue;
          if (dist(p, e.pos) < e.r + (b.wave ? 1 : 0.3)) {
            this.damage(e, b.dmg, p, false);
            this.fx.burst(p, '#ffb14a', 6, 4, 0.06, 0.3);
            if (b.wave) b.hit!.add(e);
            else {
              b.life = 0;
              this.ctx.sfx.hit();
              break;
            }
          }
        }
      } else if (dist(p, this.pos) < 0.62) {
        const r = this.strike(t1.copy(p).sub(b.v).clone(), b.dmg, 'bolt', b.from);
        if (r === 'perfect') {
          // straight back at whoever shot it
          b.mine = true;
          b.life = 2;
          b.dmg = Math.max(3, this.dmg * 1.6);
          if (b.from && b.from.state !== 'dead') b.v.copy(b.from.pos).setY(b.from.height).sub(p).normalize().multiplyScalar(22);
          else b.v.multiplyScalar(-1.8);
          b.m.lookAt(t1.copy(p).add(b.v));
        } else if (r === 'block' && this.saber) {
          b.mine = true;
          b.dmg = 0;
          b.life = 0.5;
          b.v.set(rnd(-1, 1), rnd(0.4, 1), rnd(-1, 0.3)).normalize().multiplyScalar(16);
          b.m.lookAt(t1.copy(p).add(b.v));
        } else if (r !== 'miss') b.life = 0;
      }
    }
    this.bolts = this.bolts.filter((b) => {
      if (b.life > 0) return true;
      this.scene.remove(b.m);
      return false;
    });
  }

  private dropHeart(p: THREE.Vector3) {
    const m = new THREE.Group();
    const s = new THREE.Shape();
    s.moveTo(0, -0.5);
    s.bezierCurveTo(-0.9, 0.1, -0.5, 0.75, 0, 0.32);
    s.bezierCurveTo(0.5, 0.75, 0.9, 0.1, 0, -0.5);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
    g.translate(0, 0, -0.09);
    const h = new THREE.Mesh(g, neon('#ff5a6a'));
    h.scale.setScalar(0.55);
    m.add(h, glow('#ff5a6a', 1.6, 0.5));
    m.position.set(clamp(p.x + rnd(-1, 1), -this.def.width / 2 + 1, this.def.width / 2 - 1), 0.6, p.z + rnd(0, 1.2));
    this.scene.add(m);
    this.hearts.push({ m, t: 0 });
  }
  private pickups(dt: number) {
    this.hearts = this.hearts.filter((h) => {
      h.t += dt;
      h.m.rotation.y = h.t * 2.5;
      h.m.position.y = 0.65 + Math.sin(h.t * 3) * 0.1;
      // you can't walk back to the last room, so hearts left there come along
      h.m.position.z = Math.min(h.m.position.z, this.starts[this.room] - 1.5);
      const d = dist(h.m.position, this.pos);
      if (this.hp >= this.maxHp || this.dead) return true;
      if (d < 3 && h.t > 0.4) h.m.position.lerp(t1.copy(this.pos).setY(0.65), 1 - Math.exp(-5 * dt));
      if (d > 0.8 || h.t < 0.4) return true;
      this.heal();
      this.scene.remove(h.m);
      return false;
    });
  }

  private collide(p: THREE.Vector3, r: number, me: boolean) {
    const w = this.def.width / 2 - r - 0.15;
    p.x = clamp(p.x, -w, w);
    const back = this.starts[this.room] - (this.room ? 0.7 : 0.4);
    const g = this.gates[this.room];
    const front = g ? g.z : -this.total;
    if (me && g?.open && !g.high) {
      if (p.z < front + 1 && p.z > front - 1.2) {
        if (Math.abs(p.x) > 1.5) {
          if (this.pos.z > front + 0.7) p.z = Math.max(p.z, front + 1);
          else p.x = clamp(p.x, -1.35, 1.35);
        }
      }
      p.z = Math.min(p.z, back - r);
    } else p.z = clamp(p.z, front + 0.5 + r, back - r);
    for (const s of this.solids) {
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      if (d < s.r + r && d > 0.001) {
        p.x = s.x + ((p.x - s.x) / d) * (s.r + r);
        p.z = s.z + ((p.z - s.z) / d) * (s.r + r);
      }
    }
  }

  // ---------- rooms ----------

  private openGate(g: Gate, now = false) {
    g.open = true;
    (g.light.material as THREE.MeshBasicMaterial).color.set('#5affa0');
    if (now) {
      g.t = 1;
      g.leaves.forEach((l) => (l.visible = false));
    } else this.ctx.sfx.door();
  }
  private spawnNear(kind: Foe) {
    const front = this.starts[this.room] - this.def.rooms[this.room].len;
    const x = rnd(-0.75, 0.75) * (this.def.width / 2 - 1);
    const z = clamp(this.pos.z - rnd(3.5, 8), front + 1.8, this.starts[this.room] - 2);
    const e = this.spawn(kind, x, z);
    this.collide(e.pos, e.r, false);
    return e;
  }

  /** With a blade that beats a robot in one hit, more of them come at once. */
  private crowd(ks: Foe[]): Foe[] {
    return this.saber ? [...ks, ...ks.slice(0, Math.ceil(ks.length * 0.7))].slice(0, 8) : ks;
  }

  /** The next arena wave. */
  private arena() {
    const { ui } = this.ctx;
    this.waves = this.wave;
    if (this.wave === 5 && this.def.crystal) this.growCrystal(0);
    this.def.tough = 1.1 + this.n * 0.45 + this.wave * 0.2 + this.wave ** 2 * 0.012;
    if (this.wave && this.wave % 3 === 0) this.dropHeart(this.pos);
    const next = arenaWave(this.wave);
    if (Array.isArray(next)) {
      for (const k of next) this.spawnNear(k);
      ui.banner(`Wave ${this.wave + 1}`);
    } else {
      const b = this.spawn('boss', 0, this.starts[0] - 8, { ...next, hp: Math.round(next.hp * (1 + this.n * 0.12)) });
      b.cool = 1.5;
      ui.banner(next.name, `Wave ${this.wave + 1}`);
    }
    ui.objective(`Wave ${this.wave + 1}`);
    this.waveT = 0.7;
  }

  /** Runs the waves, the gates and the end of the level. */
  director(dt: number) {
    const { ui } = this.ctx;
    const room = this.def.rooms[this.room];
    const alive = this.enemies.some((e) => e.state !== 'dead');
    const last = this.room === this.def.rooms.length - 1;
    if (this.ending > 0) {
      this.ending += dt;
      if (this.ending > 2.2 && this.ending < 90) {
        this.ending = 99;
        this.ctx.sfx.hum(0);
        this.onDone();
      }
      return;
    }
    if (!this.cleared) {
      if (alive) {
        this.waveT = 0.7;
        if (room.beams && (this.beamT -= dt) <= 0) {
          this.beamT = room.beams;
          this.beam();
        }
        return;
      }
      this.waveT -= dt;
      if (this.waveT > 0) return;
      this.wave++;
      const boss = room.boss ?? (last ? this.def.boss : undefined);
      if (this.def.endless) return this.arena();
      if (this.wave < room.waves.length) {
        for (const k of this.crowd(room.waves[this.wave])) this.spawnNear(k);
        if (this.saber && !this.ctx.save.forced && this.wave === room.waves.length - 1) {
          ui.banner('Use the Force!', 'Press FORCE to throw the robots');
          ui.glow('f');
        }
        if (!this.wave && room.things) {
          for (let i = 0; i < room.things.n; i++) this.place(room.things.kind, i, room.things.n);
          this.things();
        } else ui.objective(room.waves.length > 1 ? `Beat the robots! ${this.wave + 1} of ${room.waves.length}` : 'Beat the robots!');
        this.waveT = 0.7;
      } else if (boss && this.wave === room.waves.length) {
        const b = this.spawn('boss', 0, this.starts[this.room] - room.len + 7, boss);
        b.from.copy(b.pos);
        b.rig!.blades.forEach((x) => x.weapon.setLength(0.001));
        this.star = b;
        // shorter on a second try
        this.intro = this.again ? 1.1 : 0;
        this.vel.set(0, 0, 0);
        this.swingT = this.dodgeT = -1;
        ui.hud(false);
        ui.cinema(true, boss.name);
        ui.say(boss.name, boss.line, 4);
      } else {
        this.cleared = true;
        if (last && this.def.end === 'none') {
          this.ending = 0.01;
          return;
        }
        if (boss && this.goalObj) {
          ui.meter(null);
          this.goalObj.visible = true;
          this.fx.ring(t1.copy(this.goalObj.position).setY(0.08), 3, '#ffc247', 0.8);
        }
        const g = this.gates[this.room];
        if (g?.metal) {
          ui.objective(g.high ? 'Jump and cut the hatch!' : 'Cut through the metal wall!');
          ui.glow(g.high ? 'j' : 'a');
        } else if (g) {
          this.openGate(g);
          ui.objective(this.def.lift === this.room + 1 ? 'Get in the elevator!' : 'The way is open. Go!');
        } else ui.objective(this.def.goal);
      }
      return;
    }
    const g = this.gates[this.room];
    if (g) {
      if (g.open && this.def.lift === this.room + 1 && this.onLift && this.pos.z < g.z - 0.7) {
        this.ending = 99;
        ui.arrow(null);
        return this.onLift();
      }
      if (g.open && this.pos.z < g.z - 1.6) {
        this.room++;
        this.onRoom(this.room);
        this.wave = -1;
        this.waveT = 0.3;
        this.cleared = false;
        ui.glow(null);
        ui.objective('');
        ui.arrow(null);
      } else this.point(t1.set(0, g.high ? 2.6 : 1, g.z));
      if (g.open && !g.high) ui.glow(null);
    } else if (this.goalObj) {
      const p = this.goalObj.position;
      this.point(t1.copy(p).setY(1.4));
      if (dist(p, this.pos) < 2.3) {
        this.ending = 1;
        ui.arrow(null);
        const lid = this.goalObj.getObjectByName('lid');
        if (lid) {
          lid.rotation.x = -1.1;
          lid.position.set(0, 1.15, -0.45);
          this.fx.burst(t1.copy(p).setY(1), '#ffd45a', 30, 5, 0.1, 1);
        }
        this.ctx.sfx.fanfare();
      }
    }
  }
  /** Arrow over a place in the level, or at the edge of the screen toward it. */
  point(p: THREE.Vector3) {
    const v = t2.copy(p).project(this.camera);
    const x = clamp((v.x * 0.5 + 0.5) * innerWidth, 40, innerWidth - 40);
    const y = clamp((-v.y * 0.5 + 0.5) * innerHeight - 40, 150, innerHeight - 220);
    this.ctx.ui.arrow({ x, y: y + Math.sin(this.time * 5) * 6, angle: p.z < this.pos.z - 9 ? 0 : Math.PI });
  }

  start() {
    this.ctx.ui.banner(this.def.title, this.def.sub);
  }
  dispose() {
    this.ctx.sfx.hum(0);
    this.ctx.ui.arrow(null);
    this.ctx.ui.cinema(false);
    disposeScene(this.scene);
  }
}
const t3 = new THREE.Color();
/** Seconds before the Force can be used again. */
const FORCE_WAIT = 5;
