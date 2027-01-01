// A hunt on one planet: walking, flying, shooting, bad guys, bosses and treasure.
import * as THREE from 'three';
import type { Sfx } from './audio';
import { bossBody, foeBody, makeHunter, muzzle } from './cast';
import { Slug, Pip, type Body } from './creatures';
import { ARMOR, bossReward, CHEST, DROPS, GUNS, LOOT, lootCount, PACKS, PLANETS, ROCKETS, toughness, type Boss, type FoeKind, type LootId, type Move, type Planet } from './data';
import { Eyes, Mist, Storm, Watcher } from './dread';
import { disposeScene, Fx, glow } from './fx';
import type { Input } from './input';
import { add, ball, makePlayerShip, mat, neon, Rig, type Action } from './models';
import { buildField, FIELD, landHeight, lights, sky, Specks, type Camp, type Chest, type Solid } from './places';
import { Shifter } from './shifter';
import { countKill, store, type Save } from './save';
import { Gem, makeLoot } from './treasure';
import type { Ui } from './ui';

export interface Ctx {
  input: Input;
  sfx: Sfx;
  ui: Ui;
  save: Save;
  env: THREE.Texture;
}
export interface Mode {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** How dark the edges of the picture are, how red, and how broken. */
  mood: [dread: number, hurt: number, jolt: number];
  update(dt: number): void;
  resize(w: number, h: number): void;
  dispose(): void;
}

const V = () => new THREE.Vector3();
const [t1, t2, t3] = [V(), V(), V()];
const clamp = THREE.MathUtils.clamp;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const flat = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);

interface Kind { hp: number; speed: number; keep: number; r: number; h: number; rest: [number, number]; moves: (Move | 'burst')[] }
const KINDS: Record<FoeKind, Kind> = {
  robot: { hp: 7, speed: 2.7, keep: 8, r: 0.55, h: 1.1, rest: [1.1, 2.2], moves: ['burst'] },
  lizard: { hp: 5, speed: 4.4, keep: 7, r: 0.5, h: 1.05, rest: [1.2, 2.4], moves: ['burst', 'vanish'] },
  beast: { hp: 24, speed: 3.6, keep: 9, r: 1.15, h: 1.25, rest: [0.9, 1.6], moves: ['charge'] },
};
const BOSSES: Record<Boss['body'], Omit<Kind, 'hp' | 'moves'>> = {
  rustjaw: { speed: 2.6, keep: 8, r: 1.15, h: 2.25, rest: [1.2, 1.8] },
  tusk: { speed: 4, keep: 10, r: 2.2, h: 2.2, rest: [0.9, 1.4] },
  viss: { speed: 4.6, keep: 8, r: 0.85, h: 1.8, rest: [0.9, 1.5] },
  cinder: { speed: 4, keep: 9, r: 0.8, h: 1.6, rest: [0.9, 1.4] },
  zik: { speed: 3.6, keep: 11, r: 0.85, h: 1.7, rest: [1.3, 2.1] },
  zak: { speed: 3.8, keep: 5, r: 0.9, h: 1.7, rest: [1.2, 2] },
  guard: { speed: 3, keep: 6, r: 1.25, h: 2.35, rest: [1.1, 1.8] },
  glub: { speed: 2.2, keep: 12, r: 2.4, h: 2.8, rest: [1, 1.6] },
};

class Foe {
  pos = V();
  face = 0;
  hp: number;
  max: number;
  state: 'sleep' | 'rise' | 'melt' | 'walk' | 'move' | 'rest' | 'dead' = 'sleep';
  t = 0;
  cool: number;
  move: Move | 'burst' = 'burst';
  turn = 0;
  step = 0;
  shots = 0;
  hidden = false;
  /** Nothing hurts Big Glub while his bodyguard stands. */
  safe = false;
  target = V();
  from = V();
  dir = V();
  strafe = Math.random() < 0.5 ? -1 : 1;
  speed = 0;
  /** A boss gets faster when it's half beaten. */
  rage = false;
  /** Seconds until the Shapeshifter changes again, and into what. */
  change = 0;
  into = 0;
  /** Which camp it came from. */
  camp = -1;
  constructor(public body: Body, public kind: Kind, public type: FoeKind, tough: number, public power: number, public color: string, public boss?: Boss) {
    this.hp = this.max = Math.round(kind.hp * tough);
    this.cool = rnd(...kind.rest);
    body.root.position.copy(this.pos);
  }
  get center() {
    return t3.set(this.pos.x, this.pos.y + this.kind.h, this.pos.z);
  }
}

interface Bolt { m: THREE.Object3D; v: THREE.Vector3; mine: boolean; dmg: number; life: number; splash?: number; chase?: Foe; color: string; r: number }
interface Hazard { kind: 'circle' | 'wave'; pos: THREE.Vector3; r: number; t: number; dur: number; dmg: number; done: boolean; m: THREE.Mesh; fill?: THREE.Mesh; rock?: THREE.Object3D }
interface Drop { id: LootId | 'heart' | 'coin'; m: THREE.Object3D; pos: THREE.Vector3; v: THREE.Vector3; t: number; gem?: Gem; pull: boolean }

const boltGeo = new THREE.CapsuleGeometry(0.055, 0.6, 4, 8).rotateX(Math.PI / 2);
const orbGeo = new THREE.SphereGeometry(0.17, 12, 10);

export class Hunt implements Mode {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(52, 1, 0.1, 600);
  private planet: Planet;
  private fx: Fx;
  private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private specks?: Specks;
  private solids: Solid[];
  private chests: Chest[];
  private camps: Camp[];
  private time = 0;
  mood: Mode['mood'] = [1, 0, 0];
  private hemi: THREE.HemisphereLight;
  private mist: Mist;
  private eyes: Eyes;
  private watcher: Watcher;
  private storm = new Storm();
  /** Follows your eyes around in the dark. */
  private lamp = new THREE.SpotLight('#e4ecff', 1, 38, 0.47, 0.7, 0.35);
  /** 1 is pitch black, for a boss's entrance. */
  private gloom = 0;
  private scare = 4;
  /** Seconds into the lamp dying, or -1. */
  private out = -1;
  private outT = rnd(2.4, 3.4);
  /** What stands there when the light comes back. */
  private caught = false;
  /** Seconds into the Watcher's face filling the screen, or -1. */
  private jump = -1;
  private warned = 0;
  private shifter?: Foe;
  private shape?: Shifter;
  private shiftWait = 2.2;
  /** Seconds into meeting the Shapeshifter, or -1. */
  private meet = -1;
  private ship: THREE.Object3D;
  /** Which side the camera sees a boss from, so no rock is in the way. */
  private side = 0.55;
  private beat = 0;

  // player
  rig: Rig;
  pos = V();
  private vel = V();
  private vy = 0;
  private face = 0;
  hp: number;
  private maxHp: number;
  private fuel: number;
  private maxFuel: number;
  private dry = false;
  private flying = false;
  private gunCool = 0;
  private kick = 0;
  private hand = 0;
  private rocketT: number;
  private rollT = -1;
  private rollCool = 0;
  private rollDir = V();
  private hurtT = 0;
  private dead = 0;
  private lock?: Foe;
  private lockT = 0;
  private flames: THREE.Sprite[] = [];
  private flash = new THREE.PointLight('#fff', 0, 9);

  // camera
  yaw = 0;
  private camPos = V();
  private back = 5.6;
  private shake = 0;
  private stop = 0;
  private slowmo = 0;

  // the hunt
  foes: Foe[] = [];
  private bolts: Bolt[] = [];
  private hazards: Hazard[] = [];
  private drops: Drop[] = [];
  /** Waves already sent out at each camp, or -1 while it still sleeps. */
  private wave = [-1, -1, -1];
  private phase: 'camps' | 'calm' | 'boss' | 'won' = 'camps';
  private phaseT = 0;
  private intro = -1;
  private stars: Foe[] = [];
  private pip?: Pip;
  /** Treasure picked up on this hunt. */
  found: Record<LootId, number> = { eye: 0, pouch: 0, horn: 0, trophy: 0, gem: 0 };
  earned = 0;
  onDone: () => void = () => {};
  onDead: () => void = () => {};

  constructor(private ctx: Ctx, public index: number, public star = 0) {
    const { save, ui } = ctx;
    const p = (this.planet = PLANETS[index]);
    this.scene.environment = ctx.env;
    this.sun = lights(this.scene, p.theme);
    this.hemi = this.scene.children.find((c) => c instanceof THREE.HemisphereLight) as THREE.HemisphereLight;
    this.scene.add(this.lamp, this.lamp.target);
    this.sky = sky(this.scene, p.theme.skyTop, p.theme.skyLow);
    this.fx = new Fx(this.scene);
    const place = buildField(this.scene, p.theme, p.moon, p.moonRing);
    ({ solids: this.solids, chests: this.chests, camps: this.camps } = place);
    if (p.theme.specks) this.specks = new Specks(this.scene, p.theme.specks, p.theme.speckRise ?? 0.2);
    this.mist = new Mist(this.scene, new THREE.Color(p.theme.fog).lerp(new THREE.Color(p.theme.skyLow), 0.45).getStyle());
    this.eyes = new Eyes(this.scene, ['#ff3a14', '#8ae4ff', '#d0ff2a', '#ff5a14', '#ff5ae0', '#ff1e1e'][index]);
    this.watcher = new Watcher(this.scene, this.solids, {
      come: () => {
        this.ctx.sfx.sting();
        this.warn();
      },
      step: (at) => this.ctx.sfx.behind(this.ear(at), clamp(1 - flat(at, this.pos) / 20, 0.15, 1)),
      leave: (at) => {
        this.fx.burst(t1.copy(at).setY(1.4), '#0c0b0f', 34, 2.2, 0.2, 1, 0);
        this.ctx.sfx.giggle(this.ear(at));
      },
      reach: () => {
        this.jump = 0;
        this.ctx.sfx.pounce();
        this.ctx.ui.hud(false);
        this.ctx.ui.hush();
      },
    });
    const ship = (this.ship = makePlayerShip());
    ship.position.set(0, 1.15, -8);
    ship.rotation.y = 0.9;
    ship.traverse((o) => {
      if (o.name === 'flame') o.visible = false;
    });
    for (const s of [-1, 1]) add(ship, new THREE.CylinderGeometry(0.07, 0.1, 0.9, 10), mat('#3c4250', 0.7, 0.4), 0.5 * s, -0.75, -1);
    add(ship, new THREE.CylinderGeometry(0.06, 0.09, 0.9, 10), mat('#3c4250', 0.7, 0.4), 0, -0.75, 2);
    this.scene.add(ship);
    this.solids.push({ x: 0, z: -8, r: 2, h: 2 }, { x: Math.sin(0.9) * 2.6, z: -8 + Math.cos(0.9) * 2.6, r: 0.9, h: 1.6 });

    this.maxHp = this.hp = ARMOR[save.gear.armor].hearts;
    this.maxFuel = this.fuel = PACKS[save.gear.pack].fuel;
    this.rocketT = 99;
    this.rig = makeHunter(save.gear.armor, save.gear.gun);
    this.scene.add(this.rig.root, this.flash);
    for (const s of [-1, 1]) {
      const f = glow('#ffa04a', 0.5, 0.9);
      f.position.set(0.085 * s, -0.08, -0.21);
      f.visible = false;
      this.rig.upper.add(f);
      this.flames.push(f);
    }
    // look toward the first camp
    const c = this.camps[0];
    this.yaw = this.face = Math.atan2(c.x, c.z);
    this.camPos.copy(this.want(t1));
    // make every body now, so nothing stutters in a fight
    for (const k of ['robot', 'lizard', 'beast'] as const) foeBody(k, index);
    this.shape = new Shifter(index, save.gear, BOSSES);
    ui.buttons(save.gear.rocket > 0);
    ui.health(this.hp, this.maxHp);
    ui.meter(null);
    this.tally();
    this.place();
  }

  start() {
    this.ctx.ui.banner(this.planet.name, this.star ? `Star ${this.star}: tougher bad guys, more treasure` : `Wanted: ${this.planet.boss.name}`);
    this.ctx.ui.say('Radio', this.planet.hello, 6);
  }
  private tally() {
    const s = this.ctx.save;
    this.ctx.ui.tally(s.coins, 10 - (s.kills % 10), s.bag.gem);
  }
  resize(w: number, h: number) {
    const a = w / h;
    this.camera.aspect = a;
    this.camera.fov = a < 0.8 ? 66 : 52;
    this.back = a < 0.8 ? 6.8 : 5.6;
    this.camera.updateProjectionMatrix();
  }
  private screen(p: THREE.Vector3) {
    t2.copy(p).project(this.camera);
    return { x: (t2.x * 0.5 + 0.5) * innerWidth, y: (-t2.y * 0.5 + 0.5) * innerHeight, front: t2.z < 1 };
  }
  private text(p: THREE.Vector3, s: string, cls = '', up = 0) {
    const q = this.screen(t1.copy(p).setY(p.y + up));
    if (q.front) this.ctx.ui.float(q.x + rnd(-46, 46), q.y + rnd(-14, 14), s, cls);
  }
  private ground(x: number, z: number, y: number): number {
    let g = 0;
    for (const s of this.solids) if (s.top && y > s.h - 0.35 && Math.hypot(s.x - x, s.z - z) < s.r) g = Math.max(g, s.h);
    return g;
  }
  /** Slides a round thing out of rocks and back inside the field. */
  private keepOut(p: THREE.Vector3, r: number): boolean {
    let hit = false;
    for (const s of this.solids) {
      if (p.y > s.h - 0.35) continue;
      const dx = p.x - s.x;
      const dz = p.z - s.z;
      const d = Math.hypot(dx, dz);
      if (d < s.r + r && d > 0.001) {
        p.x = s.x + (dx / d) * (s.r + r);
        p.z = s.z + (dz / d) * (s.r + r);
        hit = true;
      }
    }
    const d = Math.hypot(p.x, p.z);
    if (d > FIELD) {
      p.x *= FIELD / d;
      p.z *= FIELD / d;
      hit = true;
    }
    return hit;
  }
  /** Is there something tall between two points? */
  private blocked(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const l = dx * dx + dz * dz;
    for (const s of this.solids) {
      const k = clamp(((s.x - a.x) * dx + (s.z - a.z) * dz) / l, 0, 1);
      if (Math.hypot(a.x + dx * k - s.x, a.z + dz * k - s.z) < s.r * 0.9 && a.y + (b.y - a.y) * k < s.h) return true;
    }
    return false;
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
    for (const c of this.camps) c.flame.scale.setScalar(2.8 + Math.sin(this.time * 11 + c.x) * 0.25 + Math.sin(this.time * 17) * 0.2);
    if (this.intro >= 0) return this.entrance(real);
    if (this.jump >= 0) return this.pounce(real);
    if (this.meet >= 0) return this.meeting(real);
    if (this.dead) {
      this.dead += dt;
      this.rig.pose(dt, 0, 'dead', Math.min(1, this.dead));
      if (this.dead > 1.7 && this.dead < 90) {
        this.dead = 99;
        this.onDead();
      }
    } else this.player(dt);
    for (const f of [...this.foes]) this.foe(f, dt);
    this.foes = this.foes.filter((f) => f.state !== 'dead' || f.t < (f.boss ? 2.6 : f === this.shifter ? 1.1 : 0.7) || (f.body.root.removeFromParent(), false));
    this.moveBolts(dt);
    this.moveHazards(dt);
    this.moveDrops(dt);
    this.director(dt);
    this.fx.update(dt);
    this.specks?.update(dt, this.time, this.pos);
    this.pip?.update(dt);
    this.haunt(dt);
    this.view(dt);
  }

  /** Everything that only wants to scare you. */
  private haunt(dt: number) {
    const { sfx } = this.ctx;
    const won = this.phase === 'won';
    const calm = !this.dead && !won && !this.foes.some((f) => f.state !== 'dead' && f.state !== 'sleep');
    this.mist.update(dt, this.pos, this.camera);
    this.eyes.update(dt, this.pos);
    const quiet = calm && this.phase === 'camps';
    if (this.out < 0) this.watcher.update(dt, this.pos, this.yaw, quiet);
    // your lamp flickers, dies, and comes back
    if (this.out >= 0) {
      const was = this.out;
      this.out += dt;
      const now = (t: number) => was < t && this.out >= t;
      if (now(0.55)) {
        this.watcher.leave(99);
        sfx.breathing();
      }
      if (now(1.9)) {
        // right there, where you were looking
        this.caught = this.phase === 'camps' && calm && this.shiftWait === 2.2 && [4.2, 5.5, 7].some((d) => this.watcher.stand(this.pos, this.yaw, d));
        sfx.flick();
        if (this.caught) sfx.sting(true);
      }
      if (now(2.5) && this.caught) this.watcher.leave(rnd(6, 11));
      if (this.out > 2.7) {
        this.out = -1;
        this.outT = rnd(15, 24);
        if (!this.caught) this.watcher.t = rnd(5, 9);
        this.caught = false;
      }
      // a fight brings the light back at once
      if (!calm && this.out >= 0) {
        this.out = -1;
        this.outT = rnd(12, 20);
        this.watcher.leave(rnd(6, 10));
        this.caught = false;
      }
    } else if (quiet && this.shiftWait === 2.2 && (this.outT -= dt) < 0) this.lampDies();
    sfx.heat(!calm && !won);
    if ((this.scare -= dt) < 0 && !won && !this.dead) {
      this.scare = rnd(5, 10);
      const k = Math.random();
      if (k < 0.34) {
        this.storm.strike();
        sfx.thunder();
      } else if (calm) [() => sfx.whisper(), () => sfx.sing(), () => sfx.giggle(rnd(-1, 1)), () => sfx.creak(), () => sfx.growl(), () => sfx.howl(), () => sfx.breathing()][Math.floor(Math.random() * 7)]();
    }
    // you hear your own heart when you're almost out
    const weak = !this.dead && !won && this.hp <= Math.max(2, this.maxHp * 0.3);
    if (weak && (this.beat -= dt) < 0) {
      this.beat = 0.82;
      sfx.heart();
    }
    const pulse = weak ? 0.45 + 0.35 * Math.max(0, Math.sin((this.beat / 0.82) * Math.PI)) : 0;
    this.mood[1] += (pulse - this.mood[1]) * (1 - Math.exp(-8 * dt));
  }

  /** Which ear something is at: -1 left, 1 right. */
  private ear(p: THREE.Vector3) {
    return -Math.sin(Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - this.yaw);
  }
  private lampDies() {
    this.out = 0;
    this.ctx.sfx.flick();
  }
  /** How bright the lamp is right now. */
  private shine() {
    const t = this.out;
    if (t < 0) return Math.sin(this.time * 2.1) * Math.sin(this.time * 7.7) > 0.93 ? 0.35 : 1;
    if (t < 0.55) return Math.sin(t * 90) > 0 ? 0.9 : 0.08;
    if (t < 1.9) return 0;
    return t < 2.5 ? (Math.sin(t * 70) > -0.5 ? 1.15 : 0.25) : 1;
  }
  private warn() {
    const list = ['Do not turn around.', 'Wait. Who is that behind you?', 'There should be nobody else out there.', 'If it stops moving, it is looking at you.', 'Keep your eyes on it. It only moves when you look away.'];
    if (this.warned > 1) return;
    this.ctx.ui.say('Radio', this.warned ? list[Math.floor(Math.random() * 4)] : list[this.index ? 1 : 4], 4);
    this.warned++;
  }
  /** It got you. It only wants to see your face. */
  private pounce(dt: number) {
    const k = (this.jump += dt / 1.15);
    const up = this.pos.y + 1.65;
    const a = this.yaw + Math.PI;
    this.rig.root.visible = false;
    this.camera.position.set(this.pos.x + rnd(-0.03, 0.03), up + rnd(-0.03, 0.03), this.pos.z + rnd(-0.03, 0.03));
    this.camera.lookAt(this.pos.x + Math.sin(a) * 5, up, this.pos.z + Math.cos(a) * 5);
    this.camera.updateMatrixWorld();
    this.watcher.jump(this.camera, k);
    this.light(this.pos);
    this.sun.intensity = this.hemi.intensity = k < 0.82 ? 0.12 : 0;
    this.lamp.position.copy(this.camera.position).add(t1.set(0, -0.35, 0));
    this.lamp.target.position.copy(this.watcher.root.position).setY(up);
    this.lamp.target.updateMatrixWorld();
    this.lamp.intensity = k < 0.82 ? 2.6 + Math.sin(k * 90) * 1.2 : 0;
    this.ctx.ui.mark(null);
    this.ctx.ui.arrow(null);
    this.mood = [1, 0, k < 0.82 ? 0.75 : 0];
    if (k < 1) return;
    this.jump = -1;
    this.watcher.leave(rnd(22, 32));
    this.rig.root.visible = true;
    this.ctx.ui.hud(true);
    this.outT = Math.max(this.outT, 14);
  }

  // ---------- player ----------

  private pick() {
    // whoever is closest to where you look, near ones first
    let best: Foe | undefined;
    let score = 99;
    for (const f of this.foes) {
      if (f.state === 'dead' || f.hidden || f.safe) continue;
      const d = flat(f.pos, this.pos);
      if (d > 30) continue;
      const a = Math.abs(wrap(Math.atan2(f.pos.x - this.pos.x, f.pos.z - this.pos.z) - this.yaw));
      let s = d * 0.6 + a * 6 - (f === this.lock ? 2.5 : 0) + (f.state === 'sleep' ? 6 : 0);
      if (this.blocked(t1.set(this.pos.x, this.pos.y + 1.3, this.pos.z), f.center)) s += 14;
      if (s < score) {
        score = s;
        best = f;
      }
    }
    this.lock = best;
  }

  private player(dt: number) {
    const { input, sfx, ui, save } = this.ctx;
    const st = input.axis();
    this.yaw -= input.look() * 4.2;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const mx = fx * st.y - fz * st.x;
    const mz = fz * st.y + fx * st.x;
    const moving = Math.hypot(mx, mz);
    const shooting = input.held('a');

    this.lockT -= dt;
    if (this.lockT <= 0 || (this.lock && (this.lock.state === 'dead' || this.lock.hidden))) {
      this.lockT = 0.15;
      this.pick();
    }
    // turn the camera with you, and toward the fight
    const aim = this.lock ? Math.atan2(this.lock.pos.x - this.pos.x, this.lock.pos.z - this.pos.z) : 0;
    if (this.lock && this.lock.state !== 'sleep' && flat(this.lock.pos, this.pos) < 24) this.yaw += wrap(aim - this.yaw) * (1 - Math.exp(-(shooting ? 3.2 : 1.4) * dt));
    else this.yaw -= st.x * 1.7 * dt * (st.y < -0.3 ? 0.6 : 1);

    // rolling
    this.rollCool = Math.max(0, this.rollCool - dt);
    if (input.pressed('c') && this.rollT < 0 && this.rollCool <= 0) {
      this.rollT = 0;
      this.rollCool = 0.95;
      if (moving > 0.2) this.rollDir.set(mx / moving, 0, mz / moving);
      else this.rollDir.set(-Math.sin(this.face), 0, -Math.cos(this.face));
      sfx.dodge();
    }
    const top = 6.4;
    if (this.rollT >= 0) {
      this.rollT += dt / 0.42;
      this.vel.copy(this.rollDir).multiplyScalar(12.5);
      this.face = Math.atan2(this.rollDir.x, this.rollDir.z);
      if (this.rollT >= 1) this.rollT = -1;
    } else {
      const k = 1 - Math.exp(-11 * dt);
      const s = top * (this.flying ? 1.35 : 1);
      this.vel.x += (mx * s - this.vel.x) * k;
      this.vel.z += (mz * s - this.vel.z) * k;
    }

    // jetpack
    const on = this.pos.y <= this.ground(this.pos.x, this.pos.z, this.pos.y) + 0.02;
    const thrust = input.held('b') && this.fuel > 0 && !this.dry && this.rollT < 0;
    if (thrust) {
      if (!this.flying) this.fx.burst(this.pos, '#d8c0a0', 10, 3, 0.12, 0.5, 2);
      this.fuel = Math.max(0, this.fuel - dt);
      if (this.fuel <= 0) this.dry = true;
      this.vy += (on ? 40 : 26) * dt;
      this.vy = Math.min(this.vy, this.pos.y > 7 ? 0.4 : 6);
      if (Math.random() < dt * 40) this.fx.burst(t1.set(this.pos.x - Math.sin(this.face) * 0.25, this.pos.y + 0.8, this.pos.z - Math.cos(this.face) * 0.25), '#ffb05a', 1, 1.5, 0.09, 0.35, 5);
    } else {
      this.vy -= 17 * dt;
      if (on) this.fuel = Math.min(this.maxFuel, this.fuel + dt * this.maxFuel * 0.75);
      if (this.fuel > this.maxFuel * 0.3 || !input.held('b')) this.dry = false;
    }
    this.flying = thrust || !on;
    sfx.hum(thrust ? 1 : 0, 70 + Math.random() * 12);
    for (const f of this.flames) {
      f.visible = thrust;
      f.scale.setScalar(0.26 + Math.random() * 0.2);
    }
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vy * dt;
    this.keepOut(this.pos, 0.4);
    const g = this.ground(this.pos.x, this.pos.z, this.pos.y);
    if (this.pos.y <= g) {
      if (this.vy < -7) this.fx.burst(this.pos, '#d8c0a0', 8, 2.4, 0.1, 0.4, 2);
      this.pos.y = g;
      this.vy = 0;
    }
    ui.fuel(this.fuel / this.maxFuel, this.dry);

    // guns
    this.gunCool -= dt;
    this.kick = Math.max(0, this.kick - dt * 6);
    this.flash.intensity = Math.max(0, this.flash.intensity - dt * 160);
    const fight = shooting && this.rollT < 0;
    if (fight) {
      const want = this.lock ? aim : this.yaw;
      this.face += wrap(want - this.face) * (1 - Math.exp(-22 * dt));
      if (this.gunCool <= 0 && Math.abs(wrap(want - this.face)) < 0.5) this.shoot();
    } else if (moving > 0.15 && this.rollT < 0) this.face += wrap(Math.atan2(mx, mz) - this.face) * (1 - Math.exp(-12 * dt));

    // wrist rockets
    const rk = ROCKETS[save.gear.rocket];
    this.rocketT += dt;
    ui.ready('d', this.rocketT / 7);
    ui.ready('c', 1 - this.rollCool / 0.95);
    if (rk.count && input.pressed('d') && this.rocketT >= 7) {
      this.rocketT = 0;
      this.rockets(rk.count, rk.dmg);
    }

    this.hurtT = Math.max(0, this.hurtT - dt);
    this.rig.root.visible = this.hurtT <= 0 || Math.floor(this.hurtT * 14) % 2 === 0;
    const act: Action = this.rollT >= 0 ? 'roll' : this.flying ? 'fly' : this.phase === 'won' ? 'cheer' : fight ? 'aim' : 'none';
    // walking backward while shooting swings the legs the other way
    const sp = clamp(Math.hypot(this.vel.x, this.vel.z) / top, 0, 1);
    this.rig.pose(dt, sp, act, act === 'roll' ? this.rollT : act === 'fly' ? (fight ? 1 : 0) : this.kick);
    this.place();
  }
  private place() {
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.face;
  }

  private shoot() {
    const { save, sfx } = this.ctx;
    const kind = save.gear.gun;
    const gun = GUNS[kind];
    this.gunCool = gun.every;
    this.kick = 1;
    sfx.gun(kind);
    this.rig.root.updateWorldMatrix(true, true);
    this.hand = 1 - this.hand;
    const h = gun.hold === 'two' && this.hand ? this.rig.handL : this.rig.handR;
    const at = h.getObjectByName('gun')!.localToWorld(V().set(0, 0.06, kind > 1 ? 0.9 : 0.55));
    const v = V();
    if (this.lock) {
      // lead the target a little
      const c = V().copy(this.lock.center);
      const time = at.distanceTo(c) / gun.speed;
      c.addScaledVector(this.lock.dir, this.lock.speed * time * 0.8);
      v.copy(c).sub(at).normalize();
    } else v.set(Math.sin(this.face), 0, Math.cos(this.face));
    v.x += rnd(-0.012, 0.012);
    v.y += rnd(-0.008, 0.008);
    this.bolt(at, v.multiplyScalar(gun.speed), true, gun.dmg, gun.color, { splash: gun.splash });
    this.flash.color.set(gun.color);
    this.flash.position.copy(at);
    this.flash.intensity = 14;
    this.fx.fireball(at, kind === 3 ? 0.9 : 0.5, gun.color, 0.09);
  }
  private rockets(n: number, dmg: number) {
    this.ctx.sfx.boom();
    const list = this.foes.filter((f) => f.state !== 'dead' && !f.safe && flat(f.pos, this.pos) < 32).sort((a, b) => flat(a.pos, this.pos) - flat(b.pos, this.pos));
    for (let i = 0; i < n; i++) {
      const a = this.face + (i - (n - 1) / 2) * 0.5;
      const at = V().set(this.pos.x, this.pos.y + 1.5, this.pos.z);
      this.bolt(at, V().set(Math.sin(a) * 9, 7 + (i % 2) * 2, Math.cos(a) * 9), true, dmg, '#ffb04a', { splash: 2.2, chase: list[i % Math.max(1, list.length)], life: 3.2 });
    }
  }
  private bolt(at: THREE.Vector3, v: THREE.Vector3, mine: boolean, dmg: number, color: string, o: { splash?: number; chase?: Foe; life?: number } = {}) {
    const m = new THREE.Group();
    const big = !mine || !!o.splash;
    m.add(new THREE.Mesh(big ? orbGeo : boltGeo, neon(color)));
    m.add(glow(color, big ? 0.95 : 0.7, 0.75));
    m.position.copy(at);
    m.lookAt(t1.copy(at).add(v));
    this.scene.add(m);
    this.bolts.push({ m, v, mine, dmg, color, life: o.life ?? (mine ? 1.3 : 5), splash: o.splash, chase: o.chase, r: big ? 0.2 : 0.1 });
  }

  /** A hit on you. Rolling and just having been hit keep you safe. */
  hurt(n: number, from?: THREE.Vector3) {
    if (this.dead || this.hurtT > 0 || this.rollT >= 0 || this.phase === 'won') return;
    this.hp = Math.max(0, this.hp - n);
    this.hurtT = 1;
    this.shake = 0.7;
    this.ctx.sfx.hurt();
    this.ctx.ui.health(this.hp, this.maxHp);
    this.fx.burst(t1.set(this.pos.x, this.pos.y + 1.1, this.pos.z), '#ffd0a0', 10, 4);
    if (from) {
      const d = Math.max(0.1, flat(from, this.pos));
      this.vel.x += ((this.pos.x - from.x) / d) * 8;
      this.vel.z += ((this.pos.z - from.z) / d) * 8;
    }
    if (this.hp <= 0) {
      this.dead = 0.01;
      this.pos.y = this.ground(this.pos.x, this.pos.z, this.pos.y);
      this.rig.root.visible = true;
      this.place();
      this.ctx.sfx.hum(0);
      this.ctx.sfx.lose();
    }
  }
  /** Back on your feet, with everything as you left it. */
  revive() {
    this.dead = 0;
    this.maxHp += 2;
    this.hp = this.maxHp;
    this.hurtT = 2.5;
    this.fuel = this.maxFuel;
    for (const b of this.bolts) b.m.removeFromParent();
    this.bolts = [];
    this.ctx.ui.health(this.hp, this.maxHp);
    this.ctx.sfx.good();
  }

  // ---------- bad guys ----------

  private spawn(type: FoeKind, x: number, z: number, awake: boolean) {
    const f = new Foe(foeBody(type, this.index), KINDS[type], type, toughness(this.index, this.star), 1, type === 'lizard' ? '#b8ff4a' : type === 'robot' ? '#ff4a2a' : '#ffb02e');
    f.pos.set(x, 0, z);
    this.keepOut(f.pos, f.kind.r);
    f.face = awake ? Math.atan2(this.pos.x - x, this.pos.z - z) : Math.random() * 6;
    f.state = awake ? 'rise' : 'sleep';
    if (awake) {
      // claws its way out of the ground
      f.pos.y = -f.kind.h * 2;
      this.fx.ring(t1.set(f.pos.x, 0.06, f.pos.z), 1.8, '#ff3a24', 0.9);
    }
    this.scene.add(f.body.root);
    this.foes.push(f);
    this.show(f);
    return f;
  }
  private show(f: Foe) {
    f.body.root.position.copy(f.pos);
    f.body.root.rotation.y = f.face;
    f.body.root.visible = !f.hidden;
  }

  damage(f: Foe, n: number, at?: THREE.Vector3) {
    if (f.state === 'dead') return;
    if (f.safe) {
      this.ctx.sfx.warn();
      if (at) this.fx.burst(at, '#a080ff', 3, 3, 0.07, 0.3);
      return;
    }
    if (f.state === 'sleep') this.wake(f);
    f.hp -= n;
    f.body.hitFlash();
    this.ctx.sfx.hit();
    if (at) this.fx.burst(at, f.type === 'robot' ? '#ffb05a' : '#ffe0a0', 4, 4, 0.07, 0.35);
    if (f.hp <= 0) this.kill(f);
    else if (f.boss && !f.rage && f.hp < f.max / 2) {
      f.rage = true;
      this.storm.strike();
      this.shake = 1;
      this.ctx.sfx.thunder();
      this.ctx.sfx.scream();
      this.fx.ring(t1.copy(f.pos).setY(0.08), 7, '#ff2a1a', 0.7);
      this.ctx.ui.banner(`${f.boss.name} is furious!`);
    }
  }
  private wake(f: Foe) {
    this.ctx.sfx.shriek();
    for (const o of this.foes) if (o.state === 'sleep' && flat(o.pos, f.pos) < 16) {
      o.state = 'walk';
      o.face = Math.atan2(this.pos.x - o.pos.x, this.pos.z - o.pos.z);
      this.text(o.pos, '!', 'alert', o.kind.h * 2);
    }
  }
  private kill(f: Foe) {
    const { save, sfx, ui } = this.ctx;
    f.state = 'dead';
    f.t = 0;
    f.hidden = false;
    this.show(f);
    if (f === this.shifter) this.fx.burst(f.center, '#060508', 70, 5, 0.2, 1.4, -1);
    else this.fx.explode(t1.copy(f.center), f.boss ? 2.6 : f.kind.r * 1.4);
    sfx.boom(!!f.boss);
    if (f === this.shifter) {
      // it dies as what it really is
      this.shape!.become(0);
      this.slowmo = 1.2;
      sfx.moan();
      sfx.scream();
      ui.meter(null);
      ui.banner('It is gone...', 'for now');
      this.drop('trophy', f.pos);
    }
    this.shake = Math.max(this.shake, f.boss ? 1.3 : 0.35);
    const gem = countKill(save);
    const n = lootCount(this.index, this.star);
    if (f.boss) {
      this.slowmo = 1.5;
      this.stop = 0.12;
      for (let i = 0; i < 1 + this.star; i++) this.drop('trophy', f.pos);
      const pay = Math.round(bossReward(this.index, this.star) / (this.planet.second ? 2 : 1));
      save.coins += pay;
      this.earned += pay;
      this.text(f.pos, `+${pay}`, 'coin', f.kind.h);
      for (const g of this.foes) if (g.boss?.body === 'glub' && f.boss.body === 'guard' && g.state !== 'dead') {
        g.safe = false;
        (g.body as Slug).bubble.visible = false;
        ui.banner('His shield is gone!', 'Now get Big Glub');
        sfx.slug();
      }
    } else {
      for (let i = 0; i < n; i++) this.drop(DROPS[f.type], f.pos);
      if (Math.random() < (this.hp < this.maxHp * 0.4 ? 0.45 : 0.14)) this.drop('heart', f.pos);
    }
    if (gem) {
      this.drop('gem', f.pos);
      this.slowmo = Math.max(this.slowmo, 0.9);
      sfx.gem();
      ui.banner('Special gem!', 'Every 10th bad guy drops one', 'gem');
    }
    store(save);
    this.tally();
  }

  private foe(f: Foe, dt: number) {
    f.t += dt;
    const b = f.body;
    if (f.state === 'dead') {
      b.pose(dt, 0, 'dead', Math.min(1, f.t));
      if (f.boss && Math.random() < dt * 9 && f.t < 2) this.fx.explode(t1.set(f.pos.x + rnd(-1, 1), f.pos.y + rnd(0.4, 3), f.pos.z + rnd(-1, 1)), 0.8);
      f.pos.y = Math.max(0, f.pos.y - dt * 9);
      this.show(f);
      return;
    }
    const d = flat(f.pos, this.pos);
    if (f.state === 'sleep') {
      b.pose(dt, 0, 'none');
      // whichever way you come from, they have their backs to you
      if (!f.boss) f.face = Math.atan2(f.pos.x - this.pos.x, f.pos.z - this.pos.z);
      this.show(f);
      if (d < 12.5 && !this.dead) this.wake(f);
      return;
    }
    const sh = b instanceof Shifter ? b : undefined;
    if (sh && f.state === 'melt') {
      const k = f.t / 1.25;
      sh.melt(Math.min(1, k));
      f.pos.y = 0;
      if (Math.random() < dt * 45) this.fx.burst(t1.set(f.pos.x + rnd(-0.6, 0.6), rnd(0.2, 2.6), f.pos.z + rnd(-0.6, 0.6)), '#060508', 3, 1.8, 0.2, 0.8, -1);
      f.face += wrap(Math.atan2(this.pos.x - f.pos.x, this.pos.z - f.pos.z) - f.face) * (1 - Math.exp(-9 * dt));
      if (k >= 1) this.takeShape(f, sh);
      b.pose(dt, 0, 'windup', 0.5);
      this.show(f);
      return;
    }
    if (sh) {
      f.change -= dt;
      // smoke keeps leaking off it, whatever it looks like
      if (Math.random() < dt * 16) this.fx.burst(t1.set(f.pos.x + rnd(-0.4, 0.4), rnd(0.1, f.kind.h * 1.6), f.pos.z + rnd(-0.4, 0.4)), '#08070b', 1, 0.7, 0.17, 0.9, -1.5);
      if (f.change <= 0 && (f.state === 'walk' || f.state === 'rest')) {
        // back to the ghost for a moment, then something new
        f.into = sh.now ? (Math.random() < 0.25 ? 0 : sh.next()) : sh.next();
        f.state = 'melt';
        f.t = 0;
        this.ctx.sfx.shift();
        this.show(f);
        return;
      }
    }
    if (f.state === 'rise') {
      const k = Math.min(1, f.t / 1.15);
      f.pos.y = -f.kind.h * 2 * (1 - k) ** 1.6;
      if (Math.random() < dt * 30) this.fx.burst(t1.set(f.pos.x + rnd(-0.5, 0.5), 0.1, f.pos.z + rnd(-0.5, 0.5)), '#3a2c26', 3, 3.2, 0.16, 0.6);
      if (k >= 1) {
        f.pos.y = 0;
        f.state = 'walk';
      }
      b.pose(dt, 0, 'windup', k);
      this.show(f);
      return;
    }
    const to = Math.atan2(this.pos.x - f.pos.x, this.pos.z - f.pos.z);
    let act: Action = 'none';
    let at = 0;
    let go = 0;
    if (f.state === 'walk') {
      // come close, then circle around
      f.cool -= dt * (f.rage ? 1.35 : 1);
      const near = d - f.kind.keep;
      let a = to;
      if (near < 1.5) a = to + f.strafe * (near < -2 ? 2.4 : 1.5);
      if (Math.random() < dt * 0.35) f.strafe *= -1;
      go = f.kind.speed * (near > 6 ? 1.5 : near < 1.5 ? 0.75 : 1);
      f.dir.set(Math.sin(a), 0, Math.cos(a));
      f.pos.addScaledVector(f.dir, go * dt);
      if (this.keepOut(f.pos, f.kind.r)) f.strafe = Math.random() < 0.5 ? -1 : 1;
      const look = f.type === 'beast' && !f.boss ? a : to;
      f.face += wrap(look - f.face) * (1 - Math.exp(-7 * dt));
      if (f.cool <= 0 && !this.dead && this.phase !== 'won' && d < (f.boss ? 40 : 19)) this.begin(f);
    } else if (f.state === 'move') {
      [act, at, go] = this.act(f, dt, to, d);
    } else {
      act = 'recover';
      if (f.t > f.cool) {
        f.state = 'walk';
        f.cool = rnd(...f.kind.rest);
      }
    }
    f.speed = go;
    // big ones push you away
    if (d < f.kind.r + 0.4 && this.pos.y < f.pos.y + f.kind.h * 1.6 && !f.hidden) {
      const k = (f.kind.r + 0.4 - d) / Math.max(0.05, d);
      this.pos.x += (this.pos.x - f.pos.x) * k;
      this.pos.z += (this.pos.z - f.pos.z) * k;
    }
    for (const o of this.foes) if (o !== f && o.state !== 'dead') {
      const q = flat(o.pos, f.pos);
      const min = o.kind.r + f.kind.r;
      if (q < min && q > 0.01) {
        f.pos.x += ((f.pos.x - o.pos.x) / q) * (min - q) * 0.5;
        f.pos.z += ((f.pos.z - o.pos.z) / q) * (min - q) * 0.5;
      }
    }
    b.pose(dt, clamp(go / 5, 0, 1.3), act, at);
    this.show(f);
  }

  private takeShape(f: Foe, sh: Shifter) {
    const first = !sh.now;
    sh.become(f.into);
    const m = sh.form;
    f.kind = { ...f.kind, speed: m.speed, keep: m.keep, r: m.r, h: m.h, rest: m.rest, moves: m.moves };
    f.color = m.color;
    f.turn = 0;
    f.state = 'walk';
    f.cool = 0.7;
    f.change = f.into ? rnd(5, 7.5) : rnd(2, 3);
    this.fx.ring(t1.copy(f.pos).setY(0.08), 3.4, '#8a90b0', 0.5);
    this.shake = Math.max(this.shake, 0.5);
    this.ctx.sfx.shriek();
    if (m.you) this.ctx.sfx.speak('I am you now.', true);
    else if (first && Math.random() < 0.5) this.ctx.sfx.speak(['Do you like this face?', 'I can be anything.', 'Which one scares you the most?'][Math.floor(Math.random() * 3)], true);
  }
  /** Out of the dark, where your lamp was pointing. */
  private shifterComes() {
    const sh = this.shape!;
    const f = new Foe(sh, { ...KINDS.robot, ...sh.form, hp: 48 }, 'robot', toughness(this.index, this.star), this.index > 3 ? 2 : 1, sh.form.color);
    const d = [9, 7, 11].find((k) => {
      t1.set(this.pos.x + Math.sin(this.yaw) * k, 0, this.pos.z + Math.cos(this.yaw) * k);
      return !this.keepOut(t2.copy(t1), 1);
    }) ?? 9;
    f.pos.set(this.pos.x + Math.sin(this.yaw) * d, 0, this.pos.z + Math.cos(this.yaw) * d);
    this.keepOut(f.pos, 1);
    f.face = this.yaw + Math.PI;
    f.state = 'walk';
    f.cool = 4;
    f.change = 2.6;
    this.shifter = f;
    this.scene.add(sh.root);
    this.foes.push(f);
    this.show(f);
    const { ui, sfx } = this.ctx;
    this.out = -1;
    this.outT = 12;
    this.meet = 0;
    sfx.hum(0);
    sfx.heat(false);
    sfx.moan();
    ui.hush();
    ui.hud(false);
    ui.mark(null);
    ui.arrow(null);
    ui.objective('');
    ui.cinema(true, 'The Shapeshifter', 'I can be anyone.');
  }
  /** Up close: a black ghost hangs there, comes at you, and then it isn't a ghost any more. */
  private meeting(dt: number) {
    const { input, sfx, ui } = this.ctx;
    const f = this.shifter!;
    const sh = this.shape!;
    const T0 = this.meet;
    const T = (this.meet += dt);
    const now = (t: number) => T0 < t && T >= t;
    if (now(1.9)) {
      f.into = sh.next();
      sfx.shift();
      this.storm.strike();
    }
    if (T > 1.9 && T < 3.3) sh.melt((T - 1.9) / 1.4);
    if (now(3.3)) this.takeShape(f, sh);
    sh.pose(dt, 0, T < 1 ? 'none' : T < 4.1 ? 'cheer' : 'none', 0.5);
    if (Math.random() < dt * 40) this.fx.burst(t1.set(f.pos.x + rnd(-0.7, 0.7), rnd(0, 2.6), f.pos.z + rnd(-0.7, 0.7)), '#050407', 2, 1, 0.08, 1, -1);
    this.show(f);
    this.fx.update(dt);
    this.rig.root.visible = false;
    // its face first, then all of it
    const back = THREE.MathUtils.smoothstep(T, 1.7, 3.4);
    const far = (1.75 - Math.min(1, T / 1.7) * 0.55 + back * Math.max(2.4, f.kind.h * 2.4 + f.kind.r - 1.2)) * (this.camera.aspect < 0.8 ? 1.35 : 1);
    const a = f.face + 0.22 - back * 0.3;
    const eye = 2.3 - back * 0.9;
    this.camera.position.set(f.pos.x + Math.sin(a) * far, eye, f.pos.z + Math.cos(a) * far);
    if (T > 1.9 && T < 3.4) this.camera.position.add(t1.set(rnd(-0.04, 0.04), rnd(-0.04, 0.04), rnd(-0.04, 0.04)));
    this.camera.lookAt(f.pos.x, 2.42 - back * (2.42 - f.kind.h * 1.05), f.pos.z);
    this.camera.updateMatrixWorld();
    this.light(f.pos);
    this.lamp.position.copy(this.camera.position).add(t1.set(0, 0.5, 0));
    this.lamp.target.position.copy(f.pos).setY(1.3);
    this.lamp.target.updateMatrixWorld();
    this.lamp.intensity = T > 1.9 && T < 3.3 ? (Math.random() < 0.4 ? 2 : 24) : 20;
    this.mood[2] = T > 1.9 && T < 3.3 ? 0.55 : 0.12;
    if (T < 4.8 && !(T > 1.2 && (input.pressed('a') || input.pressed('c')))) return;
    this.meet = -1;
    if (f.state === 'melt' || !sh.now) {
      f.into = f.into || sh.next();
      this.takeShape(f, sh);
    }
    this.rig.root.visible = true;
    f.cool = 0.9;
    this.camPos.copy(this.want(t1));
    ui.cinema(false);
    ui.hud(true);
  }

  private begin(f: Foe) {
    const list = f.boss?.moves ?? f.kind.moves;
    let m = list[f.turn++ % list.length];
    if (m === 'adds' && this.foes.filter((o) => !o.boss && o.state !== 'dead').length > 2) m = 'volley';
    if (m === 'burst' && this.blocked(t1.set(f.pos.x, 1.3, f.pos.z), t2.set(this.pos.x, this.pos.y + 1, this.pos.z))) {
      f.cool = 0.5;
      return;
    }
    // not everyone at once
    if (!f.boss && this.foes.filter((o) => !o.boss && o.state === 'move').length > 1) {
      f.cool = rnd(0.3, 0.8);
      return;
    }
    f.move = m;
    f.state = 'move';
    f.t = 0;
    f.step = 0;
    f.shots = 0;
    f.from.copy(f.pos);
    if (m !== 'vanish' && f.boss) this.ctx.sfx.warn();
  }
  private rest(f: Foe, secs: number) {
    f.state = 'rest';
    f.t = 0;
    f.cool = secs;
  }
  /** One bolt from the gun toward you, turned by an angle. */
  private fire(f: Foe, turn = 0, speed = 10.5, up?: number) {
    f.body.root.updateWorldMatrix(true, true);
    const at = muzzle(f.body instanceof Shifter ? f.body.form.body : f.body, V());
    const v = V();
    if (up !== undefined) v.set(Math.sin(turn), up, Math.cos(turn));
    else {
      v.set(this.pos.x, this.pos.y + 1, this.pos.z).sub(at).normalize();
      v.applyAxisAngle(t2.set(0, 1, 0), turn);
    }
    this.bolt(at, v.normalize().multiplyScalar(speed + this.index * 0.5), false, f.power, f.color);
    this.ctx.sfx.laser();
  }
  /** Does whatever move this one is in the middle of. Returns the pose, how far along, and the speed. */
  private act(f: Foe, dt: number, to: number, d: number): [Action, number, number] {
    const T = f.t;
    const { sfx } = this.ctx;
    const turn = (k = 9) => (f.face += wrap(to - f.face) * (1 - Math.exp(-k * dt)));
    switch (f.move) {
      case 'burst': {
        turn();
        const wind = 0.65;
        if (T < wind) {
          if (!f.step) {
            f.step = 1;
            muzzle(f.body instanceof Shifter ? f.body.form.body : f.body, t1);
            this.fx.fireball(t1, 0.9, f.color, wind);
          }
          return ['aim', 0, 0];
        }
        const n = f.type === 'lizard' ? 1 : this.index > 2 ? 3 : 2;
        if (T > wind + f.shots * 0.22) {
          if (f.type === 'lizard') for (const a of [-0.16, 0, 0.16]) this.fire(f, a, 9.5);
          else this.fire(f);
          f.shots++;
        }
        if (f.shots >= n) this.rest(f, 0.35);
        return ['aim', 0.6, 0];
      }
      case 'volley': {
        turn(5);
        if (T < 0.6) return ['aim', 0, 0];
        const n = 4 + Math.min(2, this.index >> 1);
        if (T > 0.6 + f.shots * 0.26) {
          const wide = f.shots % 2 ? [-0.11, 0.11] : [-0.24, 0, 0.24];
          for (const a of wide) this.fire(f, a);
          f.shots++;
        }
        if (f.shots >= n) this.rest(f, 1.1);
        return ['aim', 0.6, 0];
      }
      case 'spin': {
        if (T < 0.7) return ['windup', T / 0.7, 0];
        const arms = f.boss?.body === 'glub' ? 4 : 3;
        while (f.shots < (T - 0.7) / 0.13) {
          for (let i = 0; i < arms; i++) this.fire(f, f.shots * 0.23 + (i / arms) * Math.PI * 2, 7.5, f.boss?.body === 'glub' ? -0.16 : -0.06);
          f.shots++;
        }
        f.face += dt * 3.4;
        if (T > 3.1) this.rest(f, 1.5);
        return ['aim', 0.5, 0];
      }
      case 'slam': {
        if (!f.step) {
          turn();
          if (T > 0.5) {
            f.step = 1;
            f.t = 0;
            f.from.copy(f.pos);
            f.target.copy(this.pos).setY(0);
            this.keepOut(f.target, f.kind.r);
            this.circle(f.target, f.kind.r + 2.3, 1.0, f.power + 1);
            sfx.roar();
          }
          return ['windup', T / 0.5, 0];
        }
        const k = Math.min(1, T / 1.0);
        f.pos.lerpVectors(f.from, f.target, k);
        f.pos.y = Math.sin(k * Math.PI) * 5.5;
        if (k >= 1) {
          f.pos.y = 0;
          this.ring(f.pos, 13, 1.3);
          this.shake = 0.9;
          sfx.slam();
          this.fx.burst(t1.copy(f.pos).setY(0.2), '#cbb090', 22, 7, 0.2, 0.7);
          this.rest(f, 1.6);
          return ['slam', 1, 0];
        }
        return ['leap', k, 0];
      }
      case 'charge': {
        const wind = f.boss ? 0.8 : 0.95;
        if (!f.step) {
          turn(8);
          if (!f.shots) {
            f.shots = 1;
            sfx.roar();
          }
          if (Math.random() < dt * 14) this.fx.burst(t1.set(f.pos.x, 0.1, f.pos.z), '#cbb090', 3, 3, 0.12, 0.5);
          if (T > wind) {
            f.step = 1;
            f.t = 0;
            f.dir.set(Math.sin(f.face), 0, Math.cos(f.face));
          }
          return ['windup', T / wind, 0];
        }
        const sp = f.boss ? 18 : 14;
        // bends toward you a little, so standing still never works but a side step does
        const bend = clamp(wrap(to - Math.atan2(f.dir.x, f.dir.z)), -1, 1) * dt * 0.7;
        f.dir.applyAxisAngle(t2.set(0, 1, 0), bend);
        f.face = Math.atan2(f.dir.x, f.dir.z);
        f.pos.addScaledVector(f.dir, sp * dt);
        const hit = this.keepOut(f.pos, f.kind.r * 0.8);
        if (Math.random() < dt * 40) this.fx.burst(t1.set(f.pos.x, 0.15, f.pos.z), '#cbb090', 2, 2.5, 0.16, 0.5);
        if (d < f.kind.r + 0.9 && this.pos.y < f.kind.h * 1.3) this.hurt(f.power + (f.boss ? 1 : 0), f.pos);
        if (hit || T > (f.boss ? 1.5 : 1.25)) {
          if (hit) {
            this.shake = 0.6;
            sfx.slam();
          }
          this.rest(f, hit ? 2.1 : 1.1);
        }
        return ['none', 0, 7];
      }
      case 'wave': {
        turn(4);
        if (T < 0.7) return ['windup', T / 0.7, 0];
        if (T > 0.7 + f.shots * 0.85) {
          f.shots++;
          this.ring(f.pos, 17, 1.9);
          sfx.slam();
          this.shake = 0.6;
        }
        if (f.shots >= 3) this.rest(f, 1.3);
        return [(T - 0.7) % 0.85 < 0.3 ? 'slam' : 'windup', 0, 0];
      }
      case 'rockets': {
        turn(4);
        if (T < 0.5) return ['cheer', 0, 0];
        const n = 5 + this.index;
        if (T > 0.5 + f.shots * 0.24) {
          const near = f.shots % 2 === 0;
          t1.copy(this.pos).setY(0);
          if (near) t1.addScaledVector(this.vel, 0.5);
          else t1.add(t2.set(rnd(-6, 6), 0, rnd(-6, 6)));
          this.circle(t1, 2.3, 1.15, f.power, true);
          f.shots++;
        }
        if (f.shots >= n) this.rest(f, 1.6);
        return ['cheer', 0, 0];
      }
      case 'vanish': {
        if (!f.step) {
          f.step = 1;
          f.hidden = true;
          this.fx.fireball(t1.copy(f.center), 2.4, f.color, 0.35);
          sfx.dodge();
          const a = this.yaw + rnd(1.2, 2.4) * (Math.random() < 0.5 ? -1 : 1);
          f.target.set(this.pos.x + Math.sin(a) * 6.5, 0, this.pos.z + Math.cos(a) * 6.5);
          this.keepOut(f.target, f.kind.r);
        }
        if (f.step === 1) {
          const k = Math.min(1, T / 1.5);
          f.pos.lerpVectors(f.from, f.target, k * k * (3 - 2 * k));
          this.keepOut(f.pos, f.kind.r);
          // sparkles give the sneaky one away
          if (Math.random() < dt * 34) this.fx.burst(t1.set(f.pos.x, rnd(0.2, 1.8), f.pos.z), f.color, 1, 0.8, 0.07, 0.6, 0);
          if (k >= 1) {
            f.step = 2;
            f.t = 0;
            f.hidden = false;
            f.face = to;
            this.fx.fireball(t1.copy(f.center), 2.4, f.color, 0.35);
          }
          return ['none', 0, 5];
        }
        turn();
        if (T > 0.55) {
          const n = f.boss ? 4 : 1;
          for (let i = -n; i <= n; i++) this.fire(f, i * 0.17, 10);
          this.rest(f, f.boss ? 1.2 : 0.5);
        }
        return ['aim', 0, 0];
      }
      default: {
        if (!f.step) {
          f.step = 1;
          sfx.roar();
          this.text(f.pos, 'Help me!', 'alert', f.kind.h * 2);
          for (let i = 0; i < 2 + (this.star ? 1 : 0); i++) {
            const a = to + rnd(-1.4, 1.4);
            this.spawn(f.boss?.adds ?? 'robot', f.pos.x + Math.sin(a) * 5, f.pos.z + Math.cos(a) * 5, true);
          }
        }
        if (T > 1) this.rest(f, 0.5);
        return ['cheer', 0, 0];
      }
    }
  }

  // ---------- bolts, rings and falling rocks ----------

  private moveBolts(dt: number) {
    const p = this.pos;
    this.bolts = this.bolts.filter((b) => {
      b.life -= dt;
      const at = b.m.position;
      if (b.chase || (b.splash && b.life > 2.5)) {
        if (b.chase && b.chase.state !== 'dead' && b.life < 2.85) {
          t1.copy(b.chase.center).sub(at).normalize().multiplyScalar(21);
          b.v.lerp(t1, 1 - Math.exp(-7 * dt));
        }
        if (Math.random() < dt * 30) this.fx.burst(at, '#ffcf9a', 1, 0.6, 0.08, 0.35, 0);
      }
      const steps = Math.ceil((b.v.length() * dt) / 0.45);
      let gone = b.life <= 0;
      for (let i = 0; i < steps && !gone; i++) {
        at.addScaledVector(b.v, dt / steps);
        if (at.y < 0.05) gone = true;
        for (const s of this.solids) if (at.y < s.h && Math.hypot(at.x - s.x, at.z - s.z) < s.r * 0.92) gone = true;
        if (b.mine) {
          for (const f of this.foes) {
            if (f.state === 'dead' || f.hidden) continue;
            const c = f.center;
            const dy = Math.abs(at.y - c.y) / Math.max(1, f.kind.h / f.kind.r);
            if (Math.hypot(at.x - c.x, at.z - c.z, dy) > f.kind.r + b.r + 0.12) continue;
            gone = true;
            if (!b.splash) this.damage(f, b.dmg, at);
            break;
          }
        } else if (!this.dead && Math.hypot(at.x - p.x, (at.y - p.y - 0.95) * 0.55, at.z - p.z) < 0.52) {
          this.hurt(b.dmg, at);
          gone = this.rollT < 0;
        }
      }
      if (!gone) return true;
      if (b.splash) {
        this.fx.explode(at, b.splash * 0.42);
        this.ctx.sfx.boom();
        for (const f of [...this.foes]) if (f.state !== 'dead' && !f.hidden && f.center.distanceTo(at) < b.splash + f.kind.r) this.damage(f, b.dmg, at);
      } else if (b.life > 0) this.fx.burst(at, b.color, 5, 3.5, 0.06, 0.3);
      b.m.removeFromParent();
      return false;
    });
  }

  private circle(at: THREE.Vector3, r: number, dur: number, dmg: number, rock = false) {
    const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.94, r, 48), new THREE.MeshBasicMaterial({ color: '#ff3a24', transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }));
    const fill = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: '#ff3a24', transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(at.x, 0.07, at.z);
    m.add(fill);
    this.scene.add(m);
    let bomb: THREE.Object3D | undefined;
    if (rock) {
      bomb = new THREE.Group();
      add(bomb, ball(0.28), neon('#ff9a3a'), 0, 0, 0, false);
      bomb.add(glow('#ff7a2a', 2.2, 0.9));
      this.scene.add(bomb);
    }
    this.hazards.push({ kind: 'circle', pos: m.position.clone(), r, t: 0, dur, dmg, done: false, m, fill, rock: bomb });
  }
  /** A ring that runs along the ground. Fly over it, or roll through. */
  private ring(at: THREE.Vector3, r: number, dur: number) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.055, 8, 64).rotateX(Math.PI / 2), neon('#ff7a3a'));
    m.position.set(at.x, 0.25, at.z);
    this.scene.add(m);
    this.hazards.push({ kind: 'wave', pos: m.position.clone(), r, t: 0, dur, dmg: 1, done: false, m });
  }
  private moveHazards(dt: number) {
    this.hazards = this.hazards.filter((h) => {
      h.t += dt / h.dur;
      const d = Math.hypot(this.pos.x - h.pos.x, this.pos.z - h.pos.z);
      if (h.kind === 'circle') {
        h.fill!.scale.setScalar(Math.max(0.01, Math.min(1, h.t)));
        h.rock?.position.set(h.pos.x, (1 - h.t) * 22 + 0.2, h.pos.z);
      } else {
        const r = Math.max(0.01, h.t * h.r);
        h.m.scale.set(r, 1 + 4 * (1 - h.t), r);
        if (!h.done && Math.abs(d - r) < 0.55 && this.pos.y < 0.7) {
          h.done = true;
          this.hurt(h.dmg, h.pos);
        }
      }
      if (h.t < 1) return true;
      if (h.kind === 'circle') {
        if (d < h.r && this.pos.y < 1.7) this.hurt(h.dmg, h.pos);
        if (h.rock) {
          this.fx.explode(t1.copy(h.pos).setY(0.5), h.r * 0.55);
          this.ctx.sfx.boom();
          this.shake = Math.max(this.shake, 0.35);
          h.rock.removeFromParent();
        }
      }
      h.m.removeFromParent();
      if (h.kind === 'wave') h.m.geometry.dispose();
      return false;
    });
  }

  // ---------- treasure ----------

  drop(id: Drop['id'], from: THREE.Vector3, up = 1) {
    let m: THREE.Object3D;
    let gem: Gem | undefined;
    if (id === 'gem') {
      gem = new Gem(1.5);
      m = gem.root;
    } else if (id === 'heart') {
      m = new THREE.Group();
      const s = new THREE.Shape();
      s.moveTo(0, -0.2);
      s.bezierCurveTo(-0.34, 0.04, -0.2, 0.3, 0, 0.13);
      s.bezierCurveTo(0.2, 0.3, 0.34, 0.04, 0, -0.2);
      add(m, new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelSize: 0.04, bevelThickness: 0.04 }), mat('#ff2a3a', 0.3, 0.2), 0, 0, -0.04);
      m.add(glow('#ff4a5a', 1.2, 0.5));
    } else {
      m = makeLoot(id);
      m.add(glow('#ffd070', 1, 0.35));
      if (id === 'trophy') m.scale.setScalar(1.6);
    }
    const a = Math.random() * Math.PI * 2;
    const k = id === 'gem' ? 1.2 : rnd(1.5, 3.5);
    const pos = V().set(from.x, from.y + up, from.z);
    m.position.copy(pos);
    this.scene.add(m);
    this.drops.push({ id, m, pos, v: V().set(Math.sin(a) * k, rnd(5, 7), Math.cos(a) * k), t: 0, gem, pull: false });
  }
  private moveDrops(dt: number) {
    const { save, sfx } = this.ctx;
    const quiet = !this.foes.some((f) => f.state !== 'dead' && f.state !== 'sleep');
    this.drops = this.drops.filter((d) => {
      d.t += dt;
      const heart = d.id === 'heart';
      const lift = d.id === 'gem' ? 1.15 : 0.55;
      const far = d.pos.distanceTo(t1.set(this.pos.x, this.pos.y + 1, this.pos.z));
      if (!d.pull && d.t > (d.id === 'gem' ? 1.6 : 0.7) && !this.dead && (far < 5 || (quiet && d.t > (d.id === 'gem' ? 2.4 : 1.1))) && !(heart && this.hp >= this.maxHp)) d.pull = true;
      if (d.pull) {
        d.pos.lerp(t1, 1 - Math.exp(-dt * (5 + d.t * 1.5)));
        d.pos.addScaledVector(t2.copy(t1).sub(d.pos).normalize(), Math.min(far, 7 * dt));
      } else {
        d.v.y -= 15 * dt;
        d.pos.addScaledVector(d.v, dt);
        const g = this.ground(d.pos.x, d.pos.z, d.pos.y) + lift;
        if (d.pos.y < g) {
          d.pos.y = g;
          d.v.set(d.v.x * 0.4, Math.abs(d.v.y) > 2 ? -d.v.y * 0.35 : 0, d.v.z * 0.4);
        }
      }
      d.m.position.copy(d.pos);
      if (d.gem) d.gem.update(dt, this.camera);
      else {
        d.m.rotation.y += dt * 2.4;
        if (!d.pull) d.m.position.y += Math.sin(this.time * 3 + d.v.x) * 0.06;
      }
      if (heart && d.t > 14) {
        d.m.removeFromParent();
        return false;
      }
      if (!d.pull || far > 0.75) return true;
      d.m.removeFromParent();
      const id = d.id;
      if (id === 'heart') {
        this.hp = Math.min(this.maxHp, this.hp + 2);
        this.ctx.ui.health(this.hp, this.maxHp);
        sfx.good();
      } else if (id === 'coin') {
        save.coins += CHEST / 4;
        this.earned += CHEST / 4;
        sfx.coin(Math.floor(Math.random() * 5));
        this.text(this.pos, `+${CHEST / 4}`, 'coin', 2.1);
      } else {
        save.bag[id]++;
        this.found[id]++;
        if (id === 'gem') sfx.gem();
        else sfx.coin(Math.floor(Math.random() * 5));
        this.text(this.pos, LOOT[id].name, id === 'gem' ? 'gem' : 'coin', 2.1);
        this.fx.burst(t1, id === 'gem' ? '#fff2b0' : '#ffd070', id === 'gem' ? 30 : 5, 4, 0.07, 0.5, 2);
      }
      store(save);
      this.tally();
      return false;
    });
    for (const c of this.chests) {
      if (!c.open && !this.dead && flat(c.pos, this.pos) < 1.9 && this.pos.y > c.pos.y - 0.4) {
        c.open = 0.001;
        sfx.fanfare();
        this.ctx.ui.banner('Treasure!', '', 'gem');
        for (let i = 0; i < 4 + this.index; i++) this.drop('coin', c.pos);
        if (this.hp < this.maxHp) this.drop('heart', c.pos);
      }
      if (c.open && c.open < 1) {
        c.open = Math.min(1, c.open + dt * 2);
        c.group.getObjectByName('lid')!.rotation.x = -1.9 * (1 - (1 - c.open) ** 3);
        if (c.open >= 1) c.group.getObjectByName('shine')?.removeFromParent();
      }
    }
  }

  // ---------- what happens next ----------

  private director(dt: number) {
    const { ui, sfx } = this.ctx;
    this.phaseT += dt;
    const alive = this.foes.filter((f) => f.state !== 'dead');
    if (this.phase === 'camps') {
      let best = -1;
      let bd = 1e9;
      this.camps.forEach((c, i) => {
        const waves = this.planet.camps[i];
        const d = Math.hypot(c.x - this.pos.x, c.z - this.pos.z);
        const here = alive.filter((f) => f.camp === i);
        if (this.wave[i] < 0) {
          if (d < 24) this.send(i, false);
        } else if (this.wave[i] < waves.length && !here.length) {
          if (this.wave[i] + 1 < waves.length) this.send(i, true);
          else {
            this.wave[i] = waves.length;
            sfx.good();
            const left = this.wave.filter((w, j) => w < this.planet.camps[j].length).length;
            ui.banner('Camp cleared!', left ? `${left} to go` : '');
          }
        }
        const done = this.wave[i] >= waves.length;
        const u = (c.beam.material as THREE.ShaderMaterial).uniforms.a;
        u.value = Math.max(0, u.value - (done ? dt : 0));
        if (!done && d < bd) {
          bd = d;
          best = i;
        }
      });
      // after the first camp, something else finds you
      const s = this.shifter;
      if (!s && this.wave.some((w, i) => w >= this.planet.camps[i].length) && !alive.some((f) => f.state !== 'sleep')) {
        this.shiftWait -= dt;
        if (this.shiftWait < 1.9 && this.shiftWait + dt >= 1.9) {
          this.watcher.leave(20);
          this.lampDies();
        } else if (this.shiftWait <= 0) return this.shifterComes();
      } else if (!s && this.shiftWait < 1.9) this.shiftWait = 2.2;
      if (s && s.state !== 'dead') ui.meter('The Shapeshifter', Math.max(0, s.hp / s.max));
      const cleared = this.wave.filter((w, i) => w >= this.planet.camps[i].length).length;
      ui.objective(`Camps ${cleared} / 3`);
      if (best < 0 && s?.state === 'dead') {
        this.phase = 'calm';
        this.phaseT = 0;
        this.watcher.leave(99);
        this.lampDies();
      }
      const c = this.camps[best];
      const fighting = alive.some((f) => f.state !== 'sleep' && flat(f.pos, this.pos) < 24);
      this.point(c && !fighting && bd > 9 ? t1.set(c.x, 2, c.z) : null, 'Camp');
      sfx.music('hunt');
    } else if (this.phase === 'calm') {
      ui.objective('');
      this.point(null);
      if (this.phaseT > 2.6 && !this.drops.some((d) => d.pull)) this.bossTime();
    } else if (this.phase === 'boss') {
      const b = alive.filter((f) => f.boss);
      const [a, c] = this.stars;
      if (c) ui.meter(a.boss!.name, Math.max(0, a.hp / a.max), c.boss!.name, Math.max(0, c.hp / c.max));
      else ui.meter(a.boss!.name, Math.max(0, a.hp / a.max));
      const t = b.sort((x, y) => flat(x.pos, this.pos) - flat(y.pos, this.pos))[0];
      this.point(t && !t.hidden ? t.center : null, t?.boss?.name, true);
      if (!b.length) {
        this.phase = 'won';
        this.phaseT = 0;
        ui.meter(null);
        ui.objective('');
        this.point(null);
        sfx.music('off');
        for (const f of this.foes) if (!f.boss) {
          f.hp = 0;
          if (f.state !== 'dead') this.kill(f);
        }
        for (const x of this.bolts) x.m.removeFromParent();
        this.bolts = [];
        if (this.planet.boss.body === 'glub') {
          this.pip = new Pip();
          this.pip.happy = 1;
          this.pip.root.position.set(this.stars[0].pos.x, 0, this.stars[0].pos.z);
          this.pip.root.scale.setScalar(1.3);
          this.scene.add(this.pip.root);
        }
      }
    } else {
      if (this.phaseT > 1.2 && this.phaseT - dt <= 1.2) {
        sfx.fanfare();
        ui.banner(this.pip ? 'Pip is free!' : 'Bounty caught!', this.pip ? '' : `You caught ${this.planet.second?.body === 'zak' ? 'Zik and Zak' : this.planet.boss.name}`, 'gem');
        if (this.pip) ui.say('Pip', 'You came back for me! Yippee!', 5);
      }
      if (this.pip) {
        // runs to you, hopping
        const d = flat(this.pip.root.position, this.pos);
        const a = Math.atan2(this.pos.x - this.pip.root.position.x, this.pos.z - this.pip.root.position.z);
        this.pip.root.rotation.y = a;
        if (d > 1.3) this.pip.root.position.add(t1.set(Math.sin(a), 0, Math.cos(a)).multiplyScalar(Math.min(d - 1.2, 6 * dt)));
      }
      if (this.phaseT > (this.pip ? 8 : 5.5) && !this.drops.some((d) => d.id !== 'heart') && this.phaseT < 90) {
        this.phaseT = 99;
        this.onDone();
      }
    }
  }
  private send(i: number, awake: boolean) {
    const c = this.camps[i];
    const list = this.planet.camps[i][++this.wave[i]];
    list.forEach((k, j) => {
      const a = (j / list.length) * Math.PI * 2 + 0.6;
      const r = awake ? 5.5 : 3.2;
      this.spawn(k, c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, awake).camp = i;
    });
    if (awake) {
      this.ctx.ui.banner('They rise from the ground!');
      this.ctx.sfx.growl();
      this.ctx.sfx.shriek();
    }
  }
  /** An arrow at the edge of the screen toward something you can't see, or above it when you can. */
  private point(at: THREE.Vector3 | null, label = '', onlyOff = false) {
    if (!at) return this.ctx.ui.arrow(null);
    const v = t2.copy(at).project(this.camera);
    const off = v.z > 1 || Math.abs(v.x) > 0.92 || Math.abs(v.y) > 0.85;
    if (!off) {
      if (onlyOff) return this.ctx.ui.arrow(null);
      return this.ctx.ui.arrow({ x: (v.x * 0.5 + 0.5) * innerWidth, y: clamp((-v.y * 0.5 + 0.5) * innerHeight - 40, 150, innerHeight - 200), angle: Math.PI }, label);
    }
    const a = wrap(Math.atan2(at.x - this.pos.x, at.z - this.pos.z) - this.yaw);
    const [w, h] = [innerWidth / 2 - 44, innerHeight / 2 - Math.min(150, innerHeight * 0.25)];
    // positive angles are to the left on the screen
    const [sx, sy] = [-Math.sin(a), -Math.cos(a)];
    const k = Math.min(w / Math.max(0.01, Math.abs(sx)), h / Math.max(0.01, Math.abs(sy)));
    this.ctx.ui.arrow({ x: innerWidth / 2 + sx * k, y: innerHeight / 2 + sy * k, angle: Math.atan2(sx, -sy) }, label);
  }

  // ---------- the boss ----------

  private bossTime() {
    const { ui, sfx } = this.ctx;
    const defs = [this.planet.boss, ...(this.planet.second ? [this.planet.second] : [])];
    // toward the middle of the field, a good distance from you
    const d = Math.hypot(this.pos.x, this.pos.z);
    const a = d > 6 ? Math.atan2(-this.pos.x, -this.pos.z) : this.yaw;
    defs.forEach((b, i) => {
      const f = new Foe(bossBody(b), { ...BOSSES[b.body], hp: b.hp, moves: b.moves }, b.body === 'tusk' ? 'beast' : b.body === 'viss' ? 'lizard' : 'robot', 1 + this.star * 0.6, this.index > 3 ? 2 : 1, b.color, b);
      const off = defs.length > 1 ? (i ? 1 : -1) * (b.body === 'glub' || defs[0].body === 'glub' ? 2.6 : 1.5) : 0;
      f.pos.set(this.pos.x + Math.sin(a) * 14 + Math.cos(a) * off, 0, this.pos.z + Math.cos(a) * 14 - Math.sin(a) * off);
      this.keepOut(f.pos, f.kind.r);
      f.from.copy(f.pos);
      f.face = a + Math.PI;
      f.state = 'sleep';
      if (b.body === 'glub') {
        f.safe = true;
        (f.body as Slug).bubble.visible = true;
      }
      this.scene.add(f.body.root);
      this.foes.push(f);
      this.stars.push(f);
      this.show(f);
    });
    this.yaw = a;
    const lead = this.stars[0];
    const clear = (s: number) => [1, 0.6, 0.3].every((k) => !this.solids.some((o) => o.h > 1 && !(o.z === -8 && !o.x) && Math.hypot(lead.pos.x + Math.sin(lead.face + s) * 9 * k - o.x, lead.pos.z + Math.cos(lead.face + s) * 9 * k - o.z) < o.r + 0.6));
    this.side = [0.55, -0.55, 0.95, -0.95, 0.15, 1.4, -1.4].find(clear) ?? 0.55;
    this.ship.visible = false;
    this.intro = 0;
    this.phase = 'boss';
    ui.hud(false);
    ui.cinema(true, defs.map((b) => b.name).filter((n) => n !== 'Iron Bodyguard').join(' and '), this.planet.boss.taunt);
    sfx.hum(0);
    sfx.music('off');
  }
  /** Pitch black, heavy steps, two glowing eyes. Then lightning shows you what it is. */
  private entrance(dt: number) {
    const { input, sfx, ui } = this.ctx;
    const T0 = this.intro;
    const T = (this.intro += dt);
    const lead = this.stars[0];
    const slug = lead.body instanceof Slug;
    const show = 1.9;
    const now = (t: number) => T0 < t && T >= t;
    this.gloom = T < show ? 0.96 : Math.max(0.15, 0.96 - (T - show) * 1.1);
    const walk = clamp(T / 1.5, 0, 1);
    for (const f of this.stars) {
      // walks out of the dark, toward you
      const back = (1 - walk) * 4.5;
      f.pos.set(f.from.x - Math.sin(f.face) * back, 0, f.from.z - Math.cos(f.face) * back);
      f.body.pose(dt, walk < 1 ? 0.45 : 0, T > show && T < show + 1.5 ? 'cheer' : 'none', 0.4);
      this.show(f);
    }
    if (now(0.25) || now(0.85) || now(1.45)) {
      sfx.step();
      this.shake = 0.5;
    }
    if (now(show)) {
      this.storm.strike();
      sfx.thunder(true);
      slug ? sfx.slug() : sfx.scream();
      this.shake = 1.2;
      for (const f of this.stars) this.fx.burst(t1.copy(f.pos).setY(0.2), '#4a3c36', 24, 5, 0.1, 0.8);
    }
    if (now(show + 0.9)) sfx.speak(this.planet.boss.taunt, true);
    this.fx.update(dt);
    this.specks?.update(dt, this.time, lead.pos);
    this.rig.root.visible = false;
    const mid = t1.set(0, 0, 0);
    for (const f of this.stars) mid.addScaledVector(f.pos, 1 / this.stars.length);
    const h = lead.kind.h;
    const k = 1 - (1 - clamp(T / 4.4, 0, 1)) ** 2;
    const a = lead.face + this.side * (1 - k * 0.5);
    const far = (h * 2.5 + (this.stars.length > 1 ? 2 : 0) + (lead.boss!.body === 'tusk' ? 4.2 : 0) - k * 0.6) * (this.camera.aspect < 0.8 ? 1.55 : 1);
    this.camera.position.set(mid.x + Math.sin(a) * far, 0.45 + k * h * 0.28, mid.z + Math.cos(a) * far);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.8);
      this.camera.position.y += rnd(-1, 1) * this.shake * 0.12;
    }
    this.camera.lookAt(mid.x, h * 1.02, mid.z);
    // the first thing lightning shows you is its face, far too close
    if (T > show && T < show + 0.75 && lead.body instanceof Rig) {
      const s = lead.body.look.scale;
      const y = 1.62 * s;
      const near = s * (0.95 - (T - show) * 0.25) * (this.camera.aspect < 0.8 ? 1.4 : 1);
      this.camera.position.set(lead.pos.x + Math.sin(lead.face) * near + rnd(-0.02, 0.02), y - 0.12 * s, lead.pos.z + Math.cos(lead.face) * near);
      this.camera.lookAt(lead.pos.x, y + 0.06 * s, lead.pos.z);
      this.mood[2] = 0.5;
    }
    this.lamp.intensity = 0;
    this.mist.update(dt, mid, this.camera);
    this.light(mid);
    if (T < 5 && !(T > 2.4 && (input.pressed('a') || input.pressed('c')))) return;
    this.intro = -1;
    this.gloom = 0;
    this.ship.visible = true;
    this.rig.root.visible = true;
    for (const f of this.stars) {
      f.pos.copy(f.from);
      f.state = 'walk';
      f.cool = 1.2 + this.stars.indexOf(f);
    }
    ui.cinema(false);
    ui.hud(true);
    ui.objective(slug ? 'Beat the bodyguard, then Big Glub' : `Catch ${this.stars.map((f) => f.boss!.name).join(' and ')}`);
    sfx.music('boss');
    this.hurtT = 0;
    this.camPos.copy(this.want(t1));
  }

  // ---------- camera ----------

  private want(out: THREE.Vector3): THREE.Vector3 {
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    let back = this.back + (this.phase === 'boss' ? 1.2 : 0);
    const up = 2.35 + this.pos.y * 0.1;
    // step closer rather than ending up inside a rock
    for (let i = 0; i < 6; i++) {
      const x = this.pos.x - fx * back;
      const z = this.pos.z - fz * back;
      if (!this.solids.some((s) => s.h > this.pos.y + up - 0.3 && Math.hypot(s.x - x, s.z - z) < s.r + 0.5)) break;
      back -= 1;
    }
    out.set(this.pos.x - fx * back - fz * 0.75, this.pos.y + up, this.pos.z - fz * back + fx * 0.75);
    out.y = Math.max(out.y, landHeight(out.x, out.z) + 0.8);
    return out;
  }
  private litAt = 0;
  private light(at: THREE.Vector3) {
    this.sky.position.copy(this.camera.position);
    const lit = (1 - this.gloom) * (this.out > 0.55 && this.out < 1.9 ? 0.12 : 1);
    const bolt = this.storm.update(Math.min(0.05, this.time - this.litAt));
    this.litAt = this.time;
    const t = this.planet.theme;
    this.sun.intensity = t.sunPower * 1.25 * lit + bolt * 3.4;
    this.hemi.intensity = t.ambientPower * (0.06 + 0.94 * lit) + bolt * 1.5;
    this.scene.environmentIntensity = 0.24 * (0.05 + 0.95 * lit) + bolt * 0.3;
    const u = (this.sky.material as THREE.ShaderMaterial).uniforms;
    u.flash.value = bolt;
    this.mood[0] = 1 - bolt * 0.5;
    const w = this.watcher;
    const close = w.state === 'here' ? clamp(1 - flat(w.root.position, this.pos) / 11, 0, 1) * 0.5 : 0;
    this.mood[2] += (close - this.mood[2]) * 0.2;
    // the light comes from where the moon is painted, but higher
    this.sun.position.set(at.x + 15, at.y + 26, at.z - 24);
    this.sun.target.position.copy(at);
  }
  private view(dt: number) {
    this.camPos.lerp(this.want(t1), 1 - Math.exp(-13 * dt));
    this.camera.position.copy(this.camPos);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.8);
      const s = this.shake * this.shake * 0.35;
      this.camera.position.x += rnd(-s, s);
      this.camera.position.y += rnd(-s, s);
    }
    this.camera.lookAt(this.pos.x + Math.sin(this.yaw) * 5 - Math.cos(this.yaw) * 0.55, this.pos.y + 1.35, this.pos.z + Math.cos(this.yaw) * 5 + Math.sin(this.yaw) * 0.55);
    this.camera.updateMatrixWorld();
    this.light(t1.set(this.pos.x + Math.sin(this.yaw) * 7, 0, this.pos.z + Math.cos(this.yaw) * 7));
    // the lamp on your helmet points where you look
    const h = this.pos.y + 1.75;
    this.lamp.position.set(this.pos.x + Math.sin(this.yaw) * 0.5, h, this.pos.z + Math.cos(this.yaw) * 0.5);
    this.lamp.target.position.set(this.pos.x + Math.sin(this.yaw) * 11, h - 1.1, this.pos.z + Math.cos(this.yaw) * 11);
    this.lamp.intensity = 40 * this.shine();
    const l = this.lock;
    if (l && l.state !== 'dead' && l.state !== 'sleep' && !this.dead) {
      const c = this.screen(l.center);
      const far = this.camera.position.distanceTo(l.center);
      this.ctx.ui.mark(c.front ? { x: c.x, y: c.y, size: clamp((l.kind.h * 2.3 * innerHeight) / far / (2 * Math.tan((this.camera.fov * Math.PI) / 360)), 26, 260) } : null);
    } else this.ctx.ui.mark(null);
  }

  dispose() {
    this.ctx.sfx.hum(0);
    this.ctx.sfx.heat(false);
    if (this.shape) this.scene.add(this.shape.root);
    disposeScene(this.scene);
  }
}
