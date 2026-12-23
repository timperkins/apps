// The elevator to the captain: it falls, you stop it, and you cut your way out through the roof and the wall.
import * as THREE from 'three';
import { disposeScene, Fx, glow } from './fx';
import { Trail, type Ctx, type Mode } from './ground';
import { add, box, LOOKS, makeGun, makeSaber, mat, neon, Rig, type Action, type Look } from './models';
import { bladeColor } from './story';

const V = () => new THREE.Vector3();
const t1 = V();
const clamp = THREE.MathUtils.clamp;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Inside of the car: half width, half depth, height. */
const W = 2.9;
const D = 2.2;
const H = 3.5;
/** Where you stand on the roof. */
const TOP = H + 0.24;
/** The shaft wall behind the car. */
const BACK = -3.5;
/** Seconds until it hits the bottom. */
const FALL = 24;

export class Lift implements Mode {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  private fx = new Fx(this.scene);
  private stage: 'ride' | 'fall' | 'roof' | 'climb' | 'wall' | 'out' = 'ride';
  private t = 0;
  private time = 0;
  /** How fast it is falling, 0 to 1. */
  private drop = 0;
  private car = new THREE.Group();
  private shaft = new THREE.Group();
  private hatch = new THREE.Group();
  private plate = new THREE.Group();
  private hall = new THREE.Group();
  private cover?: THREE.Object3D;
  private lamp = new THREE.PointLight('#dfe9ff', 14, 12);
  private alarm = new THREE.PointLight('#ff2a1a', 0, 14);
  private blade = new THREE.PointLight('#fff', 7, 8);
  private lamps = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  private rig: Rig;
  private trail: Trail;
  private pos = V().set(0, 0, 0.6);
  private vel = V();
  private vy = 0;
  private floor = 0;
  private face = Math.PI;
  private swingT = -1;
  private cuts = 0;
  private from = V();
  private stepT = 0;
  private stick = 0;
  private shake = 0;
  private fly = 0;
  private dist = 9;
  private cam = V();
  private aim = V();
  onDone: () => void = () => {};
  onDead: () => void = () => {};

  constructor(private ctx: Ctx) {
    const { save, ui } = ctx;
    const s = this.scene;
    s.environment = ctx.deckEnv;
    s.environmentIntensity = 0.55;
    s.background = new THREE.Color('#050608');
    s.fog = new THREE.Fog('#050608', 14, 34);
    s.add(new THREE.HemisphereLight('#8a9cb0', '#1c2026', 0.9));
    const key = new THREE.DirectionalLight('#e8f2ff', 1.5);
    key.position.set(3, 12, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.03;
    s.add(key, this.car, this.shaft, this.hall, this.alarm, this.blade);
    this.makeCar();
    this.makeShaft();
    this.makeWall();

    this.rig = new Rig((save.finale ? LOOKS.champion : LOOKS.hero) as Look);
    this.rig.hold(makeSaber(bladeColor(save.color), save.planets > 0 ? 1.6 : 1.2, save.planets > 6));
    if (save.chapter === 'planets') this.rig.handL.add(makeGun('#ff5a3c'));
    s.add(this.rig.root);
    this.trail = new Trail(s, this.rig, this.rig.blades[0]);
    ui.buttons('lift');
    ui.meter(null);
    this.look(1);
  }

  private makeCar() {
    const g = this.car;
    const wall = mat('#5b636d', 0.5, 0.55, false, 'panel');
    const dark = mat('#1f2227', 0.6, 0.5, false, 'panel');
    const steel = mat('#8d9199', 0.9, 0.35);
    add(g, box(W * 2 + 0.3, 0.24, D * 2 + 0.3), dark, 0, -0.12, 0);
    add(g, box(W * 2, 0.02, D * 2), mat('#3a4047', 0.6, 0.5, false, 'plates'), 0, 0.005, 0);
    add(g, box(W * 2 + 0.3, H, 0.14), wall, 0, H / 2, -D - 0.07);
    for (const s of [-1, 1]) {
      add(g, box(0.14, H, D * 2), wall, s * (W + 0.07), H / 2, 0);
      add(g, box(0.2, H + 0.2, 0.2), dark, s * (W + 0.05), H / 2, D);
      add(g, box(0.07, 0.07, D * 1.7), steel, s * (W - 0.14), 1.05, 0);
      add(g, box(0.06, 2.4, 0.12), this.lamps, s * (W - 0.03), 1.9, -D + 0.35, false);
      add(g, box(0.06, 2.4, 0.12), this.lamps, s * (W - 0.03), 1.9, D - 0.5, false);
      // wheels that run on the rails
      for (const y of [0.3, H - 0.2]) add(g, new THREE.CylinderGeometry(0.17, 0.17, 0.14, 18), steel, s * (W + 0.3), y, 0).rotation.x = Math.PI / 2;
    }
    for (const x of [-1.9, 0, 1.9]) add(g, box(1.7, 2.5, 0.05), dark, x, 1.75, -D + 0.02);
    for (const x of [-0.95, 0.95]) add(g, box(0.05, 2.5, 0.03), this.lamps, x, 1.75, -D + 0.05, false);
    // the ceiling, with a square hole for the hatch
    const h = 0.95;
    for (const s of [-1, 1]) {
      add(g, box(W * 2 + 0.3, 0.24, D - h + 0.15), dark, 0, H + 0.12, s * (h + (D - h + 0.15) / 2));
      add(g, box(W - h + 0.15, 0.24, h * 2), dark, s * (h + (W - h + 0.15) / 2), H + 0.12, 0);
      add(g, box(h * 2 + 0.2, 0.08, 0.08), neon('#ffb02e'), 0, H - 0.02, s * (h + 0.03), false);
      add(g, box(0.08, 0.08, h * 2 + 0.2), neon('#ffb02e'), s * (h + 0.03), H - 0.02, 0, false);
      add(g, box(0.4, 0.3, 1.2), steel, s * 2.2, TOP + 0.15, 0.7);
    }
    this.hatch.position.y = H + 0.1;
    add(this.hatch, box(h * 2, 0.12, h * 2), mat('#a2a7b2', 0.85, 0.42, false, 'plates'));
    for (const x of [-0.5, 0.5]) add(this.hatch, box(0.12, 0.2, h * 2), mat('#4b4f5a', 0.8, 0.45), x, 0, 0);
    g.add(this.hatch);
    // cables
    for (const x of [-1.7, 1.7]) {
      add(g, box(0.5, 0.22, 0.5), steel, x, TOP + 0.1, -0.9);
      for (const k of [-0.1, 0.1]) add(g, new THREE.CylinderGeometry(0.03, 0.03, 30, 8), dark, x + k, TOP + 15, -0.9);
    }
    this.lamp.position.set(0, H - 0.6, 0.8);
    g.add(this.lamp);
  }

  /** Beams, pipes and lamps every four meters, so you can see how fast it falls. */
  private makeShaft() {
    const g = this.shaft;
    const wall = mat('#31353c', 0.5, 0.6, false, 'panel');
    const dark = mat('#15171b', 0.6, 0.5, false, 'panel');
    const steel = mat('#6d727b', 0.9, 0.4);
    for (let y = -20; y < 28; y += 4) {
      add(g, box(12, 0.5, 0.5), dark, 0, y, BACK - 0.1);
      const full = add(g, box(12, 3.6, 0.3), wall, 0, y + 2, BACK - 0.35);
      // behind the roof there is a way out, but only once it has stopped
      if (y === 4) this.cover = full;
      if (y === 4) for (const s of [-1, 1]) add(g, box(4.7, 3.6, 0.3), wall, s * 3.65, y + 2, BACK - 0.35);
      for (const s of [-1, 1]) {
        add(g, box(0.3, 4, 5), wall, s * 4.9, y + 2, -1.2);
        add(g, box(0.5, 0.5, 5), dark, s * 4.7, y, -1.2);
        add(g, box(0.1, 1.1, 0.12), neon('#ffb45c'), s * 4.68, y + 2, -2.6, false);
        add(g, box(0.16, 4, 0.16), steel, s * (W + 0.62), y + 2, 0);
        add(g, new THREE.CylinderGeometry(0.09, 0.09, 4, 10), steel, s * 4.2, y + 2, BACK + 0.15);
        add(g, new THREE.CylinderGeometry(0.05, 0.05, 4, 8), dark, s * 3.95, y + 2, BACK + 0.1);
      }
    }
  }

  /** The metal plate in the shaft wall, and the bright corridor behind it. */
  private makeWall() {
    const p = this.plate;
    p.position.set(0, TOP, BACK - 0.05);
    add(p, box(2.6, 2.9, 0.16), mat('#a2a7b2', 0.85, 0.42, false, 'plates'), 0, 1.45, 0);
    for (const y of [0.3, 1.45, 2.6]) add(p, box(2.62, 0.1, 0.24), mat('#4b4f5a', 0.8, 0.45), 0, y, 0);
    p.visible = false;
    this.scene.add(p);
    const g = this.hall;
    const wall = mat('#5b636d', 0.45, 0.6, false, 'panel');
    add(g, box(2.7, 0.2, 7), mat('#3a4047', 0.6, 0.45, false, 'panel'), 0, TOP - 0.1, BACK - 3.4);
    add(g, box(2.7, 0.2, 7), wall, 0, TOP + 3.1, BACK - 3.4);
    for (const s of [-1, 1]) {
      add(g, box(0.2, 3.2, 7), wall, s * 1.45, TOP + 1.5, BACK - 3.4);
      for (let i = 0; i < 3; i++) add(g, box(0.05, 2.4, 0.2), neon('#cfe6ff'), s * 1.33, TOP + 1.6, BACK - 1.2 - i * 2, false);
    }
    add(g, box(2.7, 3.2, 0.2), neon('#dfeeff'), 0, TOP + 1.5, BACK - 6.9, false);
    const l = new THREE.PointLight('#dfeeff', 18, 11);
    l.position.set(0, TOP + 2, BACK - 1.8);
    g.add(l);
    g.visible = false;
  }

  start() {
    this.ctx.ui.banner('Going up...', 'The captain is at the top');
    this.ctx.ui.objective('');
    this.ctx.sfx.door();
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    // far enough back to see the whole car, on a tall phone too
    this.dist = Math.max(8.2, 3.3 / (Math.tan(Math.PI / 8) * (w / h)));
    this.camera.updateProjectionMatrix();
    this.look(1);
  }
  private look(f: number) {
    const up = this.stage === 'wall' || this.stage === 'out' || (this.stage === 'climb' && this.t > 0.3);
    const want = up ? t1.set(this.pos.x * 0.3, TOP + 3.1, this.dist * 0.92 - 0.6) : t1.set(this.pos.x * 0.15, 2.5, this.dist + 0.8);
    this.cam.lerp(want, f);
    this.aim.lerp(up ? t1.set(this.pos.x * 0.3, TOP + 1.1, -1.8) : t1.set(0, 1.85, 0), f);
    this.camera.position.copy(this.cam);
    if (this.shake > 0) this.camera.position.add(t1.set(rnd(-1, 1), rnd(-1, 1), 0).multiplyScalar(this.shake * 0.14));
    this.camera.lookAt(this.aim);
  }

  update(dt: number) {
    const { ui, sfx } = this.ctx;
    this.time += dt;
    this.t += dt;
    this.shake = Math.max(0, this.shake - dt * 2);
    const going = this.stage;
    if (going === 'ride') {
      this.shaft.position.y = -((this.time * 5) % 4);
      this.lamp.intensity = 14;
      if (this.t > 2.4) {
        this.set('fall');
        this.drop = 0.75;
        this.shake = 1.4;
        sfx.boom(true);
        for (const x of [-1.7, 1.7]) this.fx.explode(t1.set(x, H + 0.1, -0.9), 0.9);
        ui.banner("It's falling!", 'Press UP again and again to stop it');
        ui.objective('Press UP! UP! UP!');
        ui.upButton(true);
        ui.glow('u');
      }
    } else if (going === 'fall') this.falling(dt);
    else if (going === 'climb') this.climbing(dt);
    else if (going === 'out') this.leaving(dt);

    if (this.stage !== 'climb' && this.stage !== 'out') this.player(dt);
    // the hatch drops into the car, the plate into the corridor
    for (const o of [this.hatch, this.plate]) {
      const v = o.userData.v as number | undefined;
      if (v === undefined) continue;
      o.userData.v = v + 14 * dt;
      const low = o === this.hatch ? 0.12 : TOP + 0.1;
      o.position.y = Math.max(low, o.position.y - v * dt);
      if (o === this.plate) {
        o.rotation.x = Math.max(-1.5, o.rotation.x - 3.4 * dt);
        o.position.z = Math.max(BACK - 0.4, o.position.z - dt);
      } else if (o.position.y > low) {
        o.rotation.z += dt * 1.1;
        o.position.x += dt * 1.6;
        if (o.position.y < 0.3) sfx.slam();
      } else o.rotation.z = 0;
    }
    this.rig.tip.getWorldPosition(this.blade.position);
    const w = this.rig.weapon!;
    if (this.ctx.save.color === 'rainbow') w.setColor(new THREE.Color().setHSL((this.time * 0.35) % 1, 1, 0.6));
    this.blade.color.copy(w.color);
    sfx.hum(0.5, this.swingT >= 0 ? 150 : 88);
    const red = this.stage !== 'ride';
    this.alarm.intensity = red ? 16 + Math.sin(this.time * 7) * 14 : 0;
    this.alarm.position.set(0, this.floor + 3, 2);
    this.lamps.color.set(red ? (Math.sin(this.time * 7) > 0 ? '#ff3a24' : '#5a1008') : '#dff0ff');
    if (red) this.lamp.intensity = this.stage === 'fall' ? (Math.random() < 0.3 ? 2 : 8) : 5;
    this.fx.update(dt);
    this.look(1 - Math.exp(-4 * dt));
  }
  private set(s: Lift['stage']) {
    this.stage = s;
    this.t = 0;
  }

  private falling(dt: number) {
    const { ui, sfx, input } = this.ctx;
    // the shaft races upward past the car
    this.shaft.position.y = (this.shaft.position.y + this.drop * 34 * dt) % 4;
    this.car.position.y = Math.sin(this.time * 47) * 0.02 * this.drop;
    this.shake = Math.max(this.shake, this.drop * 0.55);
    this.drop = Math.min(1, this.drop + 0.06 * dt);
    // every press counts, and so does holding the stick or the key up
    let push = input.pressed('u');
    const up = input.axis().y > 0.5 || input.held('u');
    this.stick = up ? this.stick - dt : 0;
    if (up && this.stick <= 0) {
      this.stick = 0.4;
      push = true;
    }
    if (push) {
      this.drop -= 0.085;
      this.stick = 0.4;
      sfx.brake();
    }
    if (push || Math.random() < dt * 8) {
      for (const s of [-1, 1]) this.fx.burst(t1.set(s * (W + 0.45), rnd(0.2, H), 0.3), '#ffc86a', push ? 9 : 2, 5, 0.045, 0.5, -6);
    }
    ui.meter('SPEED', this.drop, true);
    if (this.drop <= 0) {
      this.drop = 0;
      this.shaft.position.y = 0;
      this.car.position.y = 0;
      this.set('roof');
      this.plate.visible = true;
      this.cover!.visible = false;
      this.shake = 1.5;
      sfx.slam();
      sfx.good();
      ui.upButton(false);
      ui.meter(null);
      ui.banner('It stopped!', 'But you are stuck');
      ui.objective('Jump and cut a hole in the roof!');
      ui.glow('j');
    } else if (this.t > FALL) {
      this.t = -999;
      this.shake = 2;
      sfx.boom(true);
      sfx.lose();
      this.fx.explode(t1.set(0, 0.5, 1), 4);
      this.onDead();
    }
  }

  private player(dt: number) {
    const { input, sfx, ui } = this.ctx;
    const ax = input.axis();
    const free = this.stage !== 'fall';
    const moving = free ? Math.hypot(ax.x, ax.y) : 0;
    let action: Action = 'none';
    let at = 0;
    const f = 1 - Math.exp(-14 * dt);
    this.vel.x += ((moving ? ax.x * 4.6 : 0) - this.vel.x) * f;
    this.vel.z += ((moving ? -ax.y * 4.6 : 0) - this.vel.z) * f;
    if (moving > 0.1 && this.swingT < 0) this.turn(Math.atan2(ax.x, -ax.y), dt);
    if (input.pressed('j') && free && this.fly <= 0) {
      this.vy = 8.6;
      sfx.hop();
    }
    if (this.vy || this.fly > 0) {
      this.vy -= 20 * dt;
      this.fly += this.vy * dt;
      if (this.fly <= 0) {
        this.fly = this.vy = 0;
        sfx.step();
      }
    }
    if ((input.pressed('a') || (input.held('a') && this.fly > 0.4)) && this.swingT < 0 && free) {
      this.swingT = 0;
      this.rig.combo = this.stage === 'roof' ? 2 : (this.rig.combo + 1) % 2;
      sfx.swing(true);
      this.cut();
    }
    if (this.swingT >= 0) {
      this.swingT += dt;
      at = this.swingT / 0.3;
      action = 'swing';
      if (at >= 1) this.swingT = -1;
    } else if (this.fly > 0.05) action = 'jump';
    else if (this.stage === 'fall') action = 'stun';
    this.pos.addScaledVector(this.vel, dt);
    this.pos.x = clamp(this.pos.x, -W + 0.45, W - 0.45);
    const wall = this.stage === 'wall';
    this.pos.z = clamp(this.pos.z, wall ? BACK + 0.75 : -D + 0.5, D - 0.4);
    if (wall && this.fly < 0.2) {
      // don't fall back down the hole
      const d = Math.max(Math.abs(this.pos.x), Math.abs(this.pos.z));
      if (d < 1.15) {
        if (Math.abs(this.pos.x) > Math.abs(this.pos.z)) this.pos.x = Math.sign(this.pos.x) * 1.15;
        else this.pos.z = (Math.sign(this.pos.z) || -1) * 1.15;
      }
    }
    const speed = Math.min(1, this.vel.length() / 5);
    if (this.fly <= 0 && speed > 0.3 && (this.stepT -= dt * speed) <= 0) {
      this.stepT = 0.29;
      sfx.step();
    }
    this.show(dt, speed, action, at);
    if (this.stage === 'roof' && this.cuts >= 3 && this.fly > 0.4 && Math.abs(this.pos.x) < 1.3 && Math.abs(this.pos.z) < 1.3) {
      this.set('climb');
      this.from.copy(this.pos).setY(this.fly);
      sfx.dodge();
      ui.glow(null);
    }
    if (wall && this.cuts >= 4 && this.pos.z < BACK + 0.95 && Math.abs(this.pos.x) < 1.2) {
      this.set('out');
      ui.objective('');
      ui.arrow(null);
      sfx.jump();
    }
    if (this.stage === 'roof') this.point(t1.set(0, this.cuts < 3 ? H : H + 0.6, 0));
    else if (wall) this.point(t1.set(0, TOP + 2.4, BACK));
  }
  private show(dt: number, speed: number, action: Action, at: number) {
    this.rig.root.position.set(this.pos.x, this.floor + this.fly, this.pos.z);
    this.rig.root.rotation.y = this.face;
    this.rig.pose(dt, speed, action, at);
    this.trail.update(action === 'swing' && at < 0.75, 0.6);
  }
  private turn(a: number, dt: number) {
    const d = Math.atan2(Math.sin(a - this.face), Math.cos(a - this.face));
    this.face += clamp(d, -13 * dt, 13 * dt);
  }

  /** A red-hot line across whatever has to be cut next. */
  private cut() {
    const { ui, sfx } = this.ctx;
    const line = (to: THREE.Object3D, x: number, y: number, z: number, len: number, flat: boolean, a: number) => {
      const m = add(to, new THREE.BoxGeometry(len, 0.07, 0.07), neon(this.cuts % 2 ? '#ffd27a' : '#ff8a3c'), x, y, z, false);
      m.rotation.set(0, flat ? a : 0, flat ? 0 : a);
      const g = glow('#ff7a2e', 1.8, 0.7);
      g.position.set(x, y, z);
      to.add(g);
    };
    if (this.stage === 'roof' && this.cuts < 3 && Math.abs(this.pos.x) < 1.5 && Math.abs(this.pos.z) < 1.5) {
      if (this.fly < 0.35) {
        ui.glow('j');
        ui.banner('Too high!', 'Jump first, then hit');
        return;
      }
      line(this.hatch, 0, -0.08, 0, 2, true, [0.7, -0.7, 0][this.cuts]);
      this.cuts++;
      sfx.sizzle();
      this.shake = 0.5;
      this.fx.burst(t1.set(0, H, 0), '#ffd27a', 26, 5, 0.05, 0.8);
      this.fx.burst(t1, '#ff7a2e', 14, 2, 0.06, 1.1);
      if (this.cuts < 3) return;
      this.hatch.userData.v = 1;
      sfx.boom();
      this.fx.fireball(t1, 4, '#ffb14a', 0.4);
      ui.objective('Jump up through the hole!');
      ui.glow('j');
    } else if (this.stage === 'wall' && this.cuts < 4 && this.pos.z < BACK + 2.1 && Math.abs(this.pos.x) < 1.9) {
      this.face = Math.PI;
      const [x, y, len, a] = ([[-1.1, 1.45, 2.5, Math.PI / 2], [0, 2.6, 2.2, 0], [1.1, 1.45, 2.5, Math.PI / 2], [0, 0.3, 2.2, 0]] as const)[this.cuts];
      line(this.plate, x, y, 0.13, len, false, a);
      this.cuts++;
      sfx.sizzle();
      this.shake = 0.4;
      this.fx.burst(t1.set(x, TOP + y, BACK + 0.2), '#ffd27a', 24, 5, 0.05, 0.7);
      this.fx.burst(t1, '#ff7a2e', 12, 2, 0.06, 1.1);
      if (this.cuts < 4) return;
      this.plate.userData.v = 0;
      this.hall.visible = true;
      sfx.boom(true);
      this.fx.explode(t1.set(0, TOP + 1.4, BACK), 1.3);
      ui.objective('Escape through the hole!');
      ui.glow(null);
    }
  }

  /** Up through the hole in the roof. */
  private climbing(dt: number) {
    const k = Math.min(1, this.t / 0.9);
    this.pos.x = this.from.x * (1 - k);
    this.pos.z = this.from.z * (1 - k) - 1.35 * Math.max(0, k * 2 - 1);
    this.fly = this.from.y + (TOP - this.from.y) * k + Math.sin(k * Math.PI) * 0.9;
    this.show(dt, 0, 'jump', k);
    if (k < 1) return;
    const { ui, sfx } = this.ctx;
    this.floor = TOP;
    this.fly = this.vy = 0;
    this.vel.set(0, 0, 0);
    this.cuts = 0;
    this.shake = 0.9;
    this.set('wall');
    sfx.slam();
    sfx.brake();
    for (const s of [-1, 1]) this.fx.burst(t1.set(s * (W + 0.4), TOP, 0.2), '#ffc86a', 12, 4, 0.05, 0.7);
    ui.banner('On the roof!', 'The cables are breaking. Hurry!');
    ui.objective('Cut a hole in the wall!');
    ui.glow('a');
  }

  /** Into the corridor, just before the car drops away. */
  private leaving(dt: number) {
    this.pos.z -= 5 * dt;
    this.pos.x *= Math.exp(-5 * dt);
    this.face = Math.PI;
    this.show(dt, 1, 'none', 0);
    if (this.t > 0.35) {
      this.car.position.y -= (this.t - 0.35) ** 2 * 60 * dt * 2 + dt;
      if (this.t - dt <= 0.35) {
        this.ctx.sfx.boom(true);
        this.shake = 1.3;
        for (const x of [-1.7, 1.7]) this.fx.explode(t1.set(x, TOP + 0.4, -0.9), 0.8);
      }
    }
    if (this.t > 1.25 && this.t < 90) {
      this.t = 99;
      this.ctx.sfx.hum(0);
      this.onDone();
    }
  }

  private point(p: THREE.Vector3) {
    p.project(this.camera);
    this.ctx.ui.arrow({ x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight - 24 + Math.sin(this.time * 5) * 6, angle: Math.PI });
  }

  dispose() {
    this.ctx.sfx.hum(0);
    this.ctx.ui.arrow(null);
    this.ctx.ui.upButton(false);
    disposeScene(this.scene);
  }
}
