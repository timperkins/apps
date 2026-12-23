// The speeder bike chase: full speed between the trees, after the captains' riders.
import * as THREE from 'three';
import { disposeScene, Fx, glow } from './fx';
import type { Ctx, Mode } from './ground';
import { add, LOOKS, makeSpeeder, mat, neon, Rig, type Look } from './models';
import { boulder, lights, makeProp, rockMat, sky, THEMES, type Prop, type Theme } from './places';
import { surface } from './surfaces';

const V = () => new THREE.Vector3();
const t1 = V();
const clamp = THREE.MathUtils.clamp;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Where each chase goes: a forest, a frozen valley, a red canyon. */
const LANDS: { name: string; theme: Theme }[] = [
  { name: 'The deep forest', theme: { ...THEMES.valley, floor: '#5d6b3e', floor2: '#45522f', skyTop: '#4a6a94', skyLow: '#e8d9a8', fog: '#aebd9a', sun: '#ffe9b8', sunPower: 2.9, props: ['pine', 'pine', 'pine', 'rock'] } },
  { name: 'The frozen valley', theme: { ...THEMES.valley, floor: '#dce8f0', floor2: '#b4cbdc', wall: '#8fa9bf', skyTop: '#3a5f94', skyLow: '#cfe6f5', fog: '#bcd5e6', sun: '#fff4e0', sunPower: 2.1, props: ['pine', 'ice', 'pine', 'rock'], propColor: '#4f7472', ambient: '#a9c6e8', ambientLow: '#6a7f96' } },
  { name: 'The red canyon', theme: { ...THEMES.valley, floor: '#b8794c', floor2: '#96603c', wall: '#a8683c', skyTop: '#4d7fae', skyLow: '#f5d09a', fog: '#e0b682', props: ['spire', 'rock', 'spire', 'rock'], propColor: '#a8603c', ambient: '#a8bada', ambientLow: '#8a5a36' } },
];
const TRUNK = new THREE.CylinderGeometry(0.28, 0.62, 12, 14, 8).translate(0, 5.8, 0);
const HALF = 13;
const FAR = 150;

interface Thing { g: THREE.Object3D; x: number; z: number; r: number; log: boolean; hit: boolean }
interface Foe { g: THREE.Group; rig: Rig; x: number; z: number; hp: number; max: number; vx: number; want: number; gap: number; t: number; cool: number; lead: boolean; down: number }
interface Shot { m: THREE.Mesh; x: number; z: number; vx: number; vz: number; mine: boolean; life: number }

export class Chase implements Mode {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(64, 1, 0.1, 500);
  private fx = new Fx(this.scene);
  private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private ground: THREE.Mesh;
  private tex: THREE.Texture[] = [];
  private bike = new THREE.Group();
  private rig: Rig;
  private things: Thing[] = [];
  private sides: THREE.Object3D[] = [];
  private foes: Foe[] = [];
  private shots: Shot[] = [];
  private x = 0;
  private vx = 0;
  /** How far we have come. The player rides toward -z. */
  private z = 0;
  private y = 0;
  private vy = 0;
  private speed = 24;
  private hp = 7;
  private safe = 0;
  private cool = 0;
  private side = 1;
  private shake = 0;
  private time = 0;
  private over = 0;
  private dead = 0;
  private count: number;
  private beaten = 0;
  private logAt = 90;
  private lines: THREE.LineSegments;
  private bolt = new THREE.CapsuleGeometry(0.06, 1.6, 3, 6).rotateX(Math.PI / 2);
  onDone: () => void = () => {};
  onDead: () => void = () => {};

  constructor(private ctx: Ctx, n: number) {
    const land = LANDS[n % LANDS.length];
    const t = land.theme;
    const { save, ui } = ctx;
    const s = this.scene;
    s.environment = ctx.env;
    s.environmentIntensity = 0.35;
    this.sun = lights(s, t);
    s.fog = new THREE.Fog(t.fog, 30, FAR - 10);
    this.sky = sky(s, t.skyTop, t.skyLow);

    const sf = surface('ground');
    const maps = [sf.map, sf.normalMap, sf.roughnessMap].map((m) => {
      const c = m!.clone();
      c.wrapS = c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(60, 60);
      this.tex.push(c);
      return c;
    });
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ color: new THREE.Color(t.floor).multiplyScalar(1.5), map: maps[0], normalMap: maps[1], roughnessMap: maps[2], roughness: 1 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    s.add(this.ground);

    // the thick woods on both sides, used again and again
    for (let i = 0; i < 54; i++) {
      const o = this.prop(t.props[i % t.props.length], t);
      o.scale.setScalar(rnd(1.1, 1.8));
      const side = i % 2 ? 1 : -1;
      o.position.set(side * rnd(HALF + 2, HALF + 24), -0.1, -(i / 54) * FAR);
      s.add(o);
      this.sides.push(o);
    }
    // and the ones to steer around
    for (let i = 0; i < 13; i++) {
      const kind = t.props[i % t.props.length];
      const g = this.prop(kind, t);
      g.scale.setScalar(kind === 'pine' ? 1.15 : 1.35);
      s.add(g);
      this.things.push({ g, x: 0, z: 0, r: kind === 'pine' ? 0.6 : 1.35, log: false, hit: false });
      this.put(this.things[i], -55 - (i / 13) * FAR);
    }
    const bark = mat('#6b5642', 0, 0.95, false, 'bark');
    const stone = rockMat(t.wall);
    for (let i = 0; i < 2; i++) {
      // a log across the whole way: jump over it
      const g = new THREE.Group();
      const l = add(g, new THREE.CylinderGeometry(0.42, 0.5, HALF * 2 + 4, 14), bark, 0, 0.42, 0);
      l.rotation.z = Math.PI / 2;
      for (const x of [-HALF - 1.5, HALF + 1.5]) add(g, boulder(i, 0.8), stone, x, 0.6, 0).scale.setScalar(1.7);
      g.position.z = 60;
      s.add(g);
      this.things.push({ g, x: 0, z: 60, r: 0.6, log: true, hit: true });
    }

    this.rig = new Rig((save.finale ? LOOKS.champion : LOOKS.hero) as Look);
    this.rig.root.position.set(0, 0.12, -0.35);
    this.bike.add(makeSpeeder(), this.rig.root);
    s.add(this.bike);
    this.count = 10 + Math.min(4, n * 2);
    for (let i = 0; i < 3; i++) this.rider(-15 - i * 7);

    const p = new Float32Array(90 * 6);
    for (let i = 0; i < 90; i++) {
      const x = (Math.random() < 0.5 ? -1 : 1) * rnd(3, 13);
      const y = rnd(0.3, 8);
      const z = -rnd(0, 60);
      p.set([x, y, z, x, y, z - rnd(1.5, 4)], i * 6);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
    this.lines.frustumCulled = false;
    s.add(this.lines);

    ui.buttons('bike');
    ui.health(this.hp, 7);
    ui.meter(null);
    ui.banner('Speeder bike chase!', land.name);
    ui.objective(`Catch the riders: 0 of ${this.count}`);
    this.place(1);
  }

  /** Trees here are old and very tall: bare trunks, with the branches high overhead. */
  private prop(kind: Prop, t: Theme) {
    const g = new THREE.Group();
    const p = makeProp(kind, t);
    if (kind === 'pine') {
      p.scale.setScalar(rnd(2.2, 3));
      p.position.y = 5.5;
      const trunk = add(g, TRUNK, mat('#5a4636', 0, 0.95, false, 'bark'));
      trunk.rotation.y = rnd(0, 6);
    }
    g.add(p);
    g.traverse((o) => ((o as THREE.Mesh).receiveShadow = false));
    return g;
  }
  private put(o: Thing, z: number) {
    o.z = z;
    o.hit = false;
    o.x = o.log ? 0 : rnd(-HALF + 1, HALF - 1);
    o.g.position.set(o.x, o.log ? 0 : -0.05, z);
    if (!o.log) o.g.rotation.y = rnd(0, 6);
  }
  private rider(gap: number) {
    const made = this.foes.length;
    const lead = made === this.count - 1;
    const g = new THREE.Group();
    const rig = new Rig(LOOKS.rider as Look);
    rig.root.position.set(0, 0.12, -0.35);
    g.add(makeSpeeder(lead ? '#7a1c16' : '#5c6066'), rig.root);
    // it rides the same way we do
    g.rotation.y = Math.PI;
    this.scene.add(g);
    const hp = lead ? 32 : 7;
    this.foes.push({ g, rig, x: rnd(-7, 7), z: this.z + gap - (this.time ? 60 : 0), hp, max: hp, vx: 0, want: rnd(-8, 8), gap, t: rnd(0, 5), cool: rnd(2, 4), lead, down: 0 });
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 78 : 64;
    this.camera.updateProjectionMatrix();
  }
  private place(f: number) {
    t1.set(this.x * 0.82, 2.7 + this.y * 0.5, this.z + 6.2);
    this.camera.position.x += (t1.x - this.camera.position.x) * f;
    this.camera.position.y = t1.y;
    this.camera.position.z = t1.z + (this.speed - 40) * 0.03;
    if (this.shake > 0) this.camera.position.add(t1.randomDirection().multiplyScalar(this.shake * 0.16));
    this.camera.lookAt(this.x * 0.9, 1.35, this.z - 9);
    this.camera.rotateZ(-this.vx * 0.006);
  }

  update(dt: number) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 2);
    this.fx.update(dt);
    const { input, sfx, ui } = this.ctx;
    const boost = input.held('b') && !this.over && !this.dead;
    const goal = this.dead ? 0 : this.over ? 62 : boost ? 60 : 44;
    this.speed += (goal - this.speed) * (1 - Math.exp(-(this.dead ? 3 : 1.6) * dt));
    const move = this.speed * dt;
    this.z -= move;
    this.safe -= dt;
    this.cool -= dt;

    // steering and jumping
    const ax = this.over || this.dead ? 0 : input.axis().x;
    this.vx += (ax * 17 - this.vx) * (1 - Math.exp(-6 * dt));
    this.x = clamp(this.x + this.vx * dt, -HALF, HALF);
    if (input.pressed('j') && this.y <= 0 && !this.dead) {
      this.vy = 9.5;
      sfx.hop();
    }
    if (this.vy || this.y > 0) {
      this.vy -= 19 * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = this.vy = 0;
        this.fx.burst(t1.set(this.x, 0.2, this.z), '#b8a88f', 8, 4, 0.12, 0.5);
        sfx.step();
      }
    }
    this.bike.position.set(this.x, this.y + Math.sin(this.time * 9) * 0.03, this.z);
    this.bike.rotation.set(-this.vy * 0.03, Math.PI - this.vx * 0.022, this.vx * 0.032, 'YXZ');
    this.bike.visible = !this.dead && (this.safe <= 0 || Math.floor(this.time * 18) % 2 === 0);
    this.rig.pose(dt, 0, 'ride', 0);
    if ((input.held('a') || input.pressed('a')) && this.cool <= 0 && !this.dead && !this.over) this.fire();
    if (Math.random() < dt * 24 && this.y < 0.4) this.fx.burst(t1.set(this.x + rnd(-0.4, 0.4), 0.1, this.z + 1), '#b8a88f', 1, 2, 0.12, 0.5, 3);

    this.world(dt);
    for (const f of this.foes) this.ride(f, dt);
    this.fly(dt);
    sfx.hum(this.dead ? 0 : 0.6, 60 + this.speed * 1.2 + Math.abs(this.vx) * 1.5);

    this.lines.position.set(this.x * 0.8, 0, this.camera.position.z);
    (this.lines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = false;
    this.lines.position.z -= 30 - ((this.time * this.speed) % 30);
    (this.lines.material as THREE.LineBasicMaterial).opacity = clamp((this.speed - 46) / 40, 0, 0.35);
    this.place(1 - Math.exp(-9 * dt));

    if (this.dead) {
      this.dead += dt;
      if (this.dead > 1.6 && this.dead < 90) {
        this.dead = 99;
        this.onDead();
      }
    }
    if (this.over) {
      this.over += dt;
      if (this.over > 2.6 && this.over < 90) {
        this.over = 99;
        sfx.hum(0);
        this.onDone();
      }
    }
    const next = this.foes.filter((f) => !f.down).sort((a, b) => b.z - a.z)[0];
    if (next && !this.dead) {
      t1.set(next.x, 2.7, next.z).project(this.camera);
      ui.arrow({ x: clamp((t1.x * 0.5 + 0.5) * innerWidth, 40, innerWidth - 40), y: clamp((-t1.y * 0.5 + 0.5) * innerHeight, 130, innerHeight - 200), angle: Math.PI });
    } else ui.arrow(null);
  }

  /** Trees that fall behind come back at the front. */
  private world(dt: number) {
    this.ground.position.set(0, 0, this.z);
    for (const t of this.tex) t.offset.y = -((this.z / 5) % 1) * -1;
    this.sky.position.copy(this.camera.position);
    this.sun.position.set(this.x + 8, 14, this.z + 3);
    this.sun.target.position.set(this.x, 0, this.z - 6);
    for (const o of this.sides) if (o.position.z > this.z + 12) o.position.z -= FAR + 6;
    this.logAt -= this.speed * dt;
    for (const o of this.things) {
      if (!o.log && o.z > this.z + 10 && !this.over) this.put(o, this.z - FAR + rnd(-12, 12));
      if (o.log && this.logAt <= 0 && o.z > this.z + 10 && !this.over) {
        this.logAt = rnd(170, 260);
        this.put(o, this.z - FAR);
        this.ctx.sfx.warn();
      }
      if (o.log && o.z < this.z && o.z + this.speed * 1.5 > this.z && !o.g.userData.told) {
        o.g.userData.told = true;
        this.ctx.ui.banner('Jump!');
        this.ctx.ui.glow('j');
      }
      if (o.log && o.z > this.z + 2) {
        o.g.userData.told = false;
        if (o.z < this.z + 6) this.ctx.ui.glow(null);
      }
      if (o.hit || this.dead || this.over) continue;
      const dz = o.z - this.z;
      if (Math.abs(dz) > o.r + 0.9) continue;
      const touch = o.log ? this.y < 0.75 : Math.abs(o.x - this.x) < o.r + 0.4;
      if (!touch) {
        if (!o.log && Math.abs(o.x - this.x) < o.r + 1.4 && Math.abs(dz) < 0.4) this.ctx.sfx.dodge();
        continue;
      }
      o.hit = true;
      this.hurt();
      this.speed *= 0.45;
      if (o.log) this.vy = 7;
      else this.vx = Math.sign(this.x - o.x || 1) * 15;
    }
  }

  private ride(f: Foe, dt: number) {
    if (f.down) {
      // spins off and blows up
      f.down += dt;
      f.z -= this.speed * dt * Math.max(0, 0.9 - f.down * 0.6);
      f.g.position.set((f.x += f.vx * dt), Math.max(0, Math.sin(Math.min(1, f.down * 1.3) * Math.PI) * 2.2), f.z);
      f.g.rotation.z += dt * 9;
      if (f.down > 0.75 && f.g.visible) {
        f.g.visible = false;
        this.fx.explode(f.g.position, 3);
        this.fx.burst(f.g.position, '#5b5470', 14, 9, 0.25, 1);
        this.ctx.sfx.boom(f.lead);
      }
      return;
    }
    f.t += dt;
    // they get slower when we fall behind, so nobody loses them
    const gap = f.gap + Math.sin(f.t * 0.6) * 6;
    f.z += (this.z + gap - f.z) * (1 - Math.exp(-1.7 * dt)) - this.speed * dt * 0.9;
    f.z = Math.min(f.z, this.z - 8);
    if (Math.random() < dt * 0.6) f.want = rnd(-9, 9);
    let want = f.want;
    for (const o of this.things) if (!o.log && o.z < f.z && o.z > f.z - 20 && Math.abs(o.x - f.x) < o.r + 1.4) want = o.x + (f.x > o.x ? 5 : -5);
    f.vx += (clamp((want - f.x) * 2, -11, 11) - f.vx) * (1 - Math.exp(-4 * dt));
    f.x = clamp(f.x + f.vx * dt, -HALF, HALF);
    const log = this.things.find((o) => o.log && Math.abs(o.z - f.z) < 7);
    const up = log ? Math.cos(((log.z - f.z) / 7) * (Math.PI / 2)) * 1.7 : 0;
    f.g.position.set(f.x, up + Math.sin(f.t * 8) * 0.04, f.z);
    f.g.rotation.set(0, Math.PI - f.vx * 0.02, f.vx * 0.035, 'YXZ');
    f.rig.pose(dt, 0, 'ride', 0);
    f.cool -= dt;
    if (f.cool > 0 || this.dead || this.over) return;
    f.cool = f.lead ? 1.5 : rnd(2.6, 4.4);
    // shoots back over the shoulder
    this.shot(f.x, f.z + 1.4, (this.x - f.x) / Math.max(0.6, (this.z - f.z) / 26), -this.speed + 26, false);
    this.ctx.sfx.laser(true);
  }

  private fire() {
    this.cool = 0.17;
    this.side *= -1;
    let vx = this.vx * 0.2;
    let best = 5;
    for (const f of this.foes) {
      const off = Math.abs(f.x - this.x);
      if (f.down || off > best) continue;
      best = off;
      vx = (f.x + f.vx * 0.15 - this.x) / Math.max(0.1, (this.z - f.z) / 85);
    }
    this.shot(this.x + this.side * 0.3, this.z - 2.4, vx, -this.speed - 85, true);
    this.ctx.sfx.laser();
  }
  private shot(x: number, z: number, vx: number, vz: number, mine: boolean) {
    const m = new THREE.Mesh(this.bolt, neon(mine ? '#5aff7a' : '#ff3a24'));
    m.position.set(x, 0.75 + (mine ? this.y : 0), z);
    m.rotation.y = Math.atan2(vx, vz + this.speed);
    m.add(glow(mine ? '#5aff7a' : '#ff3a24', 1.1, 0.6));
    this.scene.add(m);
    this.shots.push({ m, x, z, vx, vz, mine, life: mine ? 0.9 : 3 });
  }
  private fly(dt: number) {
    for (const s of this.shots) {
      s.life -= dt;
      const was = s.z;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.m.position.x = s.x;
      s.m.position.z = s.z;
      if (s.mine) {
        const f = this.foes.find((o) => !o.down && Math.abs(o.x - s.x) < 1.1 && o.z < was + 1.3 && o.z > s.z - 1.3);
        if (f) {
          s.life = 0;
          this.hit(f);
        }
      } else if (Math.abs(s.x - this.x) < 0.75 && Math.abs(s.z - this.z) < 1.2 && this.y < 0.9) {
        s.life = 0;
        this.hurt();
      }
      const o = this.things.find((q) => !q.log && Math.abs(q.x - s.x) < q.r && Math.abs(q.z - s.z) < q.r + 0.8);
      if (o && s.life > 0) {
        s.life = 0;
        this.fx.burst(s.m.position, '#ffb14a', 6, 5, 0.07, 0.3);
      }
    }
    this.shots = this.shots.filter((s) => {
      if (s.life > 0) return true;
      this.scene.remove(s.m);
      return false;
    });
  }
  private hit(f: Foe) {
    const { ui, sfx } = this.ctx;
    f.hp--;
    f.rig.hitFlash();
    this.fx.burst(t1.set(f.x, 0.9, f.z), '#ffd27a', 7, 6, 0.07, 0.35);
    this.fx.fireball(t1, 1.6, '#ffb14a', 0.18);
    sfx.hit();
    if (f.lead) ui.meter('RIDER CAPTAIN', f.hp / f.max, true);
    if (f.hp > 0) return;
    f.down = 0.01;
    this.beaten++;
    ui.objective(`Catch the riders: ${this.beaten} of ${this.count}`);
    if (this.foes.length < this.count) {
      this.rider(-18 - rnd(0, 12));
      if (this.foes.length === this.count) ui.banner('The rider captain!', 'Shoot down the red bike');
    }
    if (this.beaten < this.count) return;
    this.over = 0.01;
    ui.meter(null);
    ui.banner('You caught them all!');
    sfx.fanfare();
  }
  private hurt() {
    if (this.safe > 0 || this.dead || this.over) return;
    this.safe = 1.3;
    this.hp--;
    this.shake = 1.4;
    this.ctx.sfx.hurt();
    this.ctx.ui.health(this.hp, 7);
    this.fx.fireball(t1.set(this.x, 1, this.z), 4, '#ff7a3c', 0.3);
    if (this.hp > 0) return;
    this.dead = 0.01;
    this.fx.explode(t1, 4);
    this.ctx.sfx.boom(true);
  }

  dispose() {
    this.ctx.sfx.hum(0);
    this.ctx.ui.arrow(null);
    this.bolt.dispose();
    for (const t of this.tex) t.dispose();
    disposeScene(this.scene);
  }
}
