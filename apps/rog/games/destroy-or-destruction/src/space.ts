// Flying: raider ships, Chambu's giant ship, and the ten planets.
import * as THREE from 'three';
import { disposeScene, Fx, glow } from './fx';
import type { Ctx, Mode } from './ground';
import { makeFighter, makeGiant, makePlanet, makePlayerShip, makeRaider, neon } from './models';
import { boulder, rockMat } from './places';
import { count } from './save';
import { BOSS_NAME, PLANETS, RAIDERS, RAIDS } from './story';

export type Trip = { kind: 'title' } | { kind: 'raid'; n: number } | { kind: 'giant'; again?: boolean } | { kind: 'planets' } | { kind: 'boom'; big: boolean };

const V = () => new THREE.Vector3();
const a1 = V();
const a2 = V();
const q1 = new THREE.Quaternion();
const clamp = THREE.MathUtils.clamp;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

interface Target { o: THREE.Object3D; pos: THREE.Vector3; r: number; hp: number; max: number; kind: 'fighter' | 'raider' | 'tower'; cool: number; vel: THREE.Vector3; phase: number; shield?: THREE.Mesh }
interface Shot { m: THREE.Mesh; v: THREE.Vector3; life: number; mine: boolean }

const PLANET_R = [20, 24, 22, 26, 34, 24, 21, 25, 28, 32];
export const planetSpot = (i: number) =>
  V().set(Math.sin(i * 0.95) * (190 + i * 34), Math.sin(i * 1.7) * 32, -Math.cos(i * 0.95) * (190 + i * 34));

export class Space implements Mode {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.5, 3000);
  private fx: Fx;
  private ship = makePlayerShip();
  private flames: THREE.Object3D[] = [];
  private pos = V();
  private yaw = 0;
  private pitch = 0;
  private yawV = 0;
  private bank = 0;
  private speed = 30;
  hp: number;
  private maxHp: number;
  private safeT = 0;
  private calm = 0;
  private cool = 0;
  private side = 1;
  private power: number;
  private targets: Target[] = [];
  private shots: Shot[] = [];
  private rocks: { p: THREE.Vector3; r: number }[] = [];
  private back = new THREE.Group();
  private planets: { g: THREE.Group; p: THREE.Vector3; r: number; i: number }[] = [];
  private giant?: ReturnType<typeof makeGiant>;
  private raider?: Target;
  /** Fighters guarding the planet: shoot them all to land. */
  private guards = 0;
  private ready = false;
  private tunnel?: THREE.LineSegments;
  private warp = 0;
  private done = false;
  private time = 0;
  private stage = 0;
  private shake = 0;
  private dead = 0;
  private note = 0;
  private fwd = V();
  private camUp = V();
  private boltGeo = new THREE.CapsuleGeometry(0.09, 4.6, 3, 6);
  onArrive: (planet: number) => void = () => {};
  onDead: () => void = () => {};

  constructor(private ctx: Ctx, private trip: Trip) {
    const { save, ui, env } = ctx;
    const s = this.scene;
    s.environment = env;
    s.environmentIntensity = 0.16;
    s.background = new THREE.Color('#010102');
    // one hard sun and very little else, as in real space
    s.add(new THREE.HemisphereLight('#8a9cc8', '#3a342c', 0.9));
    const sun = new THREE.DirectionalLight('#fff2e0', 4);
    sun.position.set(-60, 50, 40);
    s.add(sun);
    this.fx = new Fx(s);
    this.sky();
    this.boltGeo.rotateX(Math.PI / 2);
    this.maxHp = 8 + count(save, 'ship') * 3;
    this.hp = this.maxHp;
    this.power = 1 + count(save, 'ship') * 0.7;
    this.ship.traverse((o) => {
      if (o.name === 'flame') this.flames.push(o);
    });
    s.add(this.ship);

    if (trip.kind !== 'planets') {
      const home = makePlanet(170, '#4f7a4a', '#2f5a8a', '#8ac8ff');
      home.position.set(-260, -190, 330);
      this.back.add(home);
      const far = makePlanet(60, '#c88a5a', '#7a4632', '#ffc890', '#e8c8a0');
      far.position.set(420, 90, -520);
      this.back.add(far);
    }

    if (trip.kind === 'title') {
      // Chambu's ship hangs over the menu
      this.giant = makeGiant();
      this.giant.group.position.set(16, 34, 150);
      this.giant.group.rotation.set(0.06, 2.62, 0.1);
      s.add(this.giant.group);
      this.done = true;
    } else if (trip.kind === 'raid') {
      this.field(60, 260);
      const r = RAIDERS[trip.n];
      const o = makeRaider(trip.n);
      o.position.set(0, 0, -210);
      o.rotation.y = 2.2;
      s.add(o);
      const shield = new THREE.Mesh(
        new THREE.SphereGeometry(19, 32, 20),
        new THREE.MeshBasicMaterial({ color: '#6ac8ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      shield.scale.set(0.9, 0.7, 1.15);
      o.add(shield);
      this.raider = { o, pos: o.position, r: 13 * o.scale.x, hp: r.hp, max: r.hp, kind: 'raider', cool: 2, vel: V(), phase: 0, shield };
      this.targets.push(this.raider);
      for (let i = 0; i < 2 + trip.n; i++) this.fighter(a1.set(rnd(-50, 50), rnd(-15, 15), -170));
      ui.banner(`Raid the ${r.name}!`, `${RAIDS[trip.n].boss!.name} is on board. Shoot down its shield`);
      ui.objective(`Shoot the ${r.name}`);
    } else if (trip.kind === 'giant') {
      this.giant = makeGiant();
      s.add(this.giant.group);
      this.giant.group.updateMatrixWorld(true);
      this.pos.set(30, 26, 330);
      this.giant.towers.forEach((o, i) => {
        const p = o.getWorldPosition(V());
        p.y += 7;
        this.targets.push({ o, pos: p, r: 5.5, hp: 26, max: 26, kind: 'tower', cool: 1 + i * 0.4, vel: V(), phase: i });
      });
      for (let i = 0; i < (trip.again ? 7 : 3); i++) this.fighter(a1.set(rnd(-60, 60), rnd(20, 40), 170));
      ui.banner(trip.again ? 'The dark ship!' : 'The giant ship!', `${BOSS_NAME} is on board. Shoot the 4 red towers`);
      ui.objective('Shoot the towers: 0 of 4');
    } else if (trip.kind === 'planets') {
      PLANETS.forEach((d, i) => {
        const g = makePlanet(PLANET_R[i], ...d.colors, d.ring);
        const p = planetSpot(i);
        g.position.copy(p);
        s.add(g);
        this.planets.push({ g, p, r: PLANET_R[i], i });
      });
      this.field(90, 420);
      const n = save.planets;
      if (n > 0) {
        const from = this.planets[n - 1];
        const goal = this.planets[Math.min(n, 9)];
        a1.copy(goal.p).sub(from.p).setY(0).normalize();
        if (n > 9) a1.set(0, 0, 1);
        this.pos.copy(from.p).addScaledVector(a1, from.r + 32);
        this.yaw = Math.atan2(a1.x, a1.z);
      }
      if (n < 10) {
        const p = PLANETS[n];
        ui.banner(p.name, `Planet ${n + 1} of 10. ${p.boss.name} lives there`);
        ui.objective(`Fly to ${p.name} and land`);
        const g = this.planets[n];
        if (n % 2) {
          this.guards = 4 + (n >> 1);
          ui.banner(`Battle over ${p.name}!`, 'Shoot down the fighters, then land');
          ui.objective(`Shoot the fighters: 0 of ${this.guards}`);
        }
        for (let i = 0; i < (this.guards || 2 + (n >> 1)); i++) this.fighter(a1.copy(g.p).lerp(this.pos, 0.4).add(a2.set(rnd(-30, 30), rnd(-12, 12), rnd(-30, 30))));
      } else {
        ui.banner('You beat all 10 bosses!', 'Land on any planet to fight again');
        ui.objective('Land on any planet');
      }
    } else {
      this.giant = makeGiant();
      this.giant.door.visible = false;
      s.add(this.giant.group);
      this.pos.set(6, 4, 150);
      this.done = true;
    }
    if (trip.kind !== 'planets') this.yaw = trip.kind === 'boom' ? 0.15 : trip.kind === 'title' ? 0 : Math.PI;
    this.aimShip();
    this.place(1);
    ui.buttons('space');
    ui.health(this.hp, this.maxHp);
    ui.meter(null);
    if (trip.kind === 'giant' || trip.kind === 'planets' || trip.kind === 'raid') this.jump();
  }

  private sky() {
    const col = new THREE.Color();
    // thousands of faint stars, fewer bright ones, thicker along one band
    for (const [n, size, lo, hi] of [[4200, 1.1, 0.12, 0.6], [420, 1.9, 0.45, 1], [46, 3, 0.8, 1.2]] as const) {
      const p = new Float32Array(n * 3);
      const c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        a1.randomDirection();
        if (i % 2) a1.y = a1.y * 0.25 + Math.sin(Math.atan2(a1.z, a1.x) * 2) * 0.2;
        a1.setLength(1400);
        p.set([a1.x, a1.y, a1.z], i * 3);
        col.setHSL(Math.random() < 0.6 ? 0.6 : 0.08, 0.35 * Math.random(), 0.8).multiplyScalar(rnd(lo, hi));
        c.set([col.r, col.g, col.b], i * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      this.back.add(new THREE.Points(g, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, depthWrite: false })));
    }
    // the dim band of a galaxy
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      const s = glow(['#3c4a66', '#5a4a44', '#33405c', '#4a4250'][i % 4], rnd(420, 900), rnd(0.07, 0.17));
      s.position.set(Math.cos(a) * 1250, Math.sin(a * 2) * 260 + rnd(-70, 70), Math.sin(a) * 1250);
      this.back.add(s);
    }
    // the sun itself
    a1.set(-60, 50, 40).setLength(1300);
    for (const [size, o, c] of [[150, 1, '#ffffff'], [520, 0.4, '#ffe0b0']] as const) {
      const s = glow(c, size, o);
      s.position.copy(a1);
      this.back.add(s);
    }
    this.scene.add(this.back);
  }

  /** Stars stretch into lines, then the ship drops out next to where it was going. */
  private jump() {
    const n = 620;
    const p = new Float32Array(n * 6);
    const c = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2);
      const r = 4 + 60 * Math.random() ** 1.4;
      const z = rnd(-60, 420);
      const l = rnd(30, 130);
      p.set([Math.cos(a) * r, Math.sin(a) * r, z, Math.cos(a) * r, Math.sin(a) * r, z + l], i * 6);
      const b = rnd(0.35, 1.3);
      c.set([b * 0.35, b * 0.55, b, b * 0.8, b * 0.95, b * 1.2], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.tunnel = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.tunnel.frustumCulled = false;
    this.scene.add(this.tunnel);
    this.warp = 1.5;
    this.hideFar(true);
    this.ctx.sfx.jump();
  }
  private hideFar(on: boolean) {
    // nothing but the ship is there until it arrives
    for (const o of this.scene.children) if (o !== this.ship && o !== this.tunnel && !(o as THREE.Light).isLight) o.visible = !on;
  }
  private warping(dt: number) {
    this.warp -= dt;
    this.place(1);
    const t = this.tunnel!;
    t.position.copy(this.camera.position);
    t.quaternion.setFromUnitVectors(a1.set(0, 0, 1), this.fwd);
    t.scale.z = 0.3 + (1.5 - this.warp) * 0.9;
    t.translateZ(-(1.5 - this.warp) * 190);
    this.shake = 0.25;
    this.camera.position.add(a1.randomDirection().multiplyScalar(0.07));
    for (const f of this.flames) f.scale.setScalar(2 + Math.random() * 0.5);
    if (this.warp > 0) return;
    this.scene.remove(t);
    t.geometry.dispose();
    this.hideFar(false);
    this.fx.fireball(a1.copy(this.pos).addScaledVector(this.fwd, 60), 170, '#a8bce0', 0.35);
    this.ctx.sfx.boom();
  }

  private field(n: number, size: number) {
    const m = new THREE.InstancedMesh(boulder(3), rockMat('#8a7f86'), n);
    const mx = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const p = V().set(rnd(-size, size), rnd(-60, 60), rnd(-size, size));
      const r = rnd(1.2, 6);
      if (p.distanceTo(this.pos) < 30 || this.planets.some((x) => x.p.distanceTo(p) < x.r + 40)) p.y += 90;
      mx.compose(p, q1.random(), a1.set(r, r * rnd(0.6, 1), r));
      m.setMatrixAt(i, mx);
      this.rocks.push({ p, r });
    }
    m.frustumCulled = false;
    this.scene.add(m);
  }

  private fighter(p: THREE.Vector3) {
    const o = makeFighter();
    o.position.copy(p);
    this.scene.add(o);
    const hp = 3 + (this.trip.kind === 'planets' ? this.ctx.save.planets * 0.6 : this.trip.kind === 'giant' ? 2 : 0);
    this.targets.push({ o, pos: o.position, r: 3.4, hp, max: hp, kind: 'fighter', cool: rnd(1, 3), vel: V().set(0, 0, 14), phase: rnd(0, 9) });
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 76 : 62;
    this.camera.updateProjectionMatrix();
  }

  private aimShip() {
    this.ship.position.copy(this.pos);
    this.ship.rotation.set(-this.pitch, this.yaw, this.bank, 'YXZ');
    this.fwd.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
  }
  private place(f: number) {
    a1.copy(this.pos).addScaledVector(this.fwd, -12).add(a2.set(0, 4, 0));
    this.camera.position.lerp(a1, f);
    this.camUp.copy(this.pos).addScaledVector(this.fwd, 22);
    this.camera.lookAt(this.camUp);
    this.back.position.copy(this.camera.position);
  }

  update(dt: number) {
    this.time += dt;
    this.fx.update(dt);
    if (this.trip.kind === 'boom') return this.boom(dt);
    if (this.warp > 0) return this.warping(dt);
    if (this.dead) {
      this.dead += dt;
      if (this.dead > 1.5 && this.dead < 90) {
        this.dead = 99;
        this.onDead();
      }
    } else if (!this.done) this.fly(dt);
    for (const t of this.targets) this.think(t, dt);
    this.targets = this.targets.filter((t) => t.hp > 0 || t.kind === 'raider');
    this.moveShots(dt);
    this.goals();
    this.place(1 - Math.exp(-7 * dt));
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.6);
      this.camera.position.add(a1.randomDirection().multiplyScalar(this.shake * this.shake));
    }
    for (const p of this.planets) p.g.getObjectByName('ball')!.rotation.y += dt * 0.03;
  }

  private fly(dt: number) {
    const { input, sfx, ui } = this.ctx;
    const ax = input.axis();
    const boost = input.held('b');
    this.yawV += (-ax.x * 1.5 - this.yawV) * (1 - Math.exp(-7 * dt));
    this.yaw += this.yawV * dt;
    this.pitch += (ax.y * 0.85 - this.pitch) * (1 - Math.exp(-3.2 * dt));
    this.bank += (-this.yawV * 0.42 - this.bank) * (1 - Math.exp(-6 * dt));
    this.speed += ((boost ? 78 : 33) - this.speed) * (1 - Math.exp(-3 * dt));
    this.aimShip();
    this.pos.addScaledVector(this.fwd, this.speed * dt);
    this.camera.fov += ((innerWidth < innerHeight ? 76 : 62) + (boost ? 9 : 0) - this.camera.fov) * (1 - Math.exp(-5 * dt));
    this.camera.updateProjectionMatrix();
    for (const f of this.flames) f.scale.setScalar((boost ? 2.3 : 1.15) + Math.random() * 0.25);
    sfx.hum(boost ? 0.75 : 0.4, 48 + this.speed * 0.5);

    // stay near the action
    const lim = this.trip.kind === 'planets' ? 760 : 380;
    if (this.pos.length() > lim) {
      this.pos.setLength(lim);
      if (this.time - this.note > 5) {
        this.note = this.time;
        ui.banner('Turn back!', 'Follow the arrow');
      }
    }
    for (const r of this.rocks) this.bump(r.p, r.r + 1.6);
    if (this.raider && !this.ready) this.bump(this.raider.pos, this.raider.r + 2);
    if (this.giant) this.bumpGiant();

    this.safeT -= dt;
    this.calm += dt;
    if (this.calm > 4 && this.hp < this.maxHp) {
      this.calm = 2;
      this.hp++;
      ui.health(this.hp, this.maxHp);
    }
    this.cool -= dt;
    if (input.held('a') || input.pressed('a')) this.fire();
  }

  private bump(p: THREE.Vector3, r: number) {
    const d = this.pos.distanceTo(p);
    if (d >= r) return;
    a1.copy(this.pos).sub(p).setLength(r);
    this.pos.copy(p).add(a1);
    this.speed = Math.min(this.speed, 18);
    if (this.shake < 0.1) this.shake = 0.6;
  }
  private bumpGiant() {
    const { x, y, z } = this.pos;
    if (z > 121 || z < -112) return;
    const half = z < -60 ? 50 : 50 - ((z + 60) / 170) * 37;
    if (Math.abs(x) > half + 2 || Math.abs(y) > 15) return;
    // slide off along the nearest side
    if (15 - Math.abs(y) < half + 2 - Math.abs(x)) this.pos.y = Math.sign(y || 1) * 15;
    else this.pos.x = Math.sign(x || 1) * (half + 2);
    if (this.shake < 0.1) this.shake = 0.5;
  }

  private fire() {
    if (this.cool > 0) return;
    this.cool = 0.13;
    this.side *= -1;
    const from = a2.set(this.side * 3.35, -0.28, 0.8).applyQuaternion(this.ship.quaternion).add(this.pos).clone();
    // help the shot along when the nose is nearly on a target
    let best: Target | undefined;
    let ba = 0.3;
    for (const t of this.targets) {
      if (t.hp <= 0) continue;
      a1.copy(t.pos).sub(this.pos);
      const d = a1.length();
      if (d > 210) continue;
      const a = a1.angleTo(this.fwd) - Math.atan(t.r / d) * 0.6;
      if (a < ba) {
        ba = a;
        best = t;
      }
    }
    const v = V().copy(this.fwd);
    if (best) {
      const lead = this.pos.distanceTo(best.pos) / 190;
      v.copy(best.pos).addScaledVector(best.vel, lead).sub(from).normalize();
    }
    this.shot(from, v.multiplyScalar(190), true);
    this.ctx.sfx.laser();
  }
  private shot(p: THREE.Vector3, v: THREE.Vector3, mine: boolean) {
    const m = new THREE.Mesh(this.boltGeo, neon(mine ? '#5aff7a' : '#ff3a24'));
    m.position.copy(p);
    m.lookAt(a1.copy(p).add(v));
    if (!mine) m.scale.setScalar(1.7);
    this.scene.add(m);
    this.shots.push({ m, v, life: mine ? 1.2 : 4, mine });
  }

  private think(t: Target, dt: number) {
    if (t.shield) {
      const sm = t.shield.material as THREE.MeshBasicMaterial;
      sm.opacity = Math.max(0, sm.opacity - dt * 1.6);
    }
    if (t.hp <= 0) return;
    const d = t.pos.distanceTo(this.pos);
    if (t.kind === 'fighter') {
      // sweep past the player, then come around again
      t.phase += dt;
      const goal = a1.copy(this.pos).addScaledVector(this.fwd, 38);
      goal.x += Math.sin(t.phase * 0.7) * 34;
      goal.y += Math.sin(t.phase * 0.9 + 1) * 13;
      goal.z += Math.cos(t.phase * 0.6) * 34;
      const wake = this.trip.kind !== 'planets' || this.guards > 0 || d < 190;
      if (wake) t.vel.lerp(goal.sub(t.pos).setLength(d > 120 ? 56 : 36), 1 - Math.exp(-1.6 * dt));
      t.pos.addScaledVector(t.vel, dt);
      t.o.lookAt(a2.copy(t.pos).add(t.vel));
    } else if (t.kind === 'raider') {
      t.phase += dt * 0.09;
      a2.set(Math.sin(t.phase) * 65, Math.sin(t.phase * 2) * 10, -210 + Math.cos(t.phase) * 40);
      t.vel.copy(a2).sub(t.pos).divideScalar(Math.max(dt, 0.001));
      t.pos.copy(a2);
      t.o.rotation.y = t.phase + 2.2;
    }
    t.cool -= dt;
    if (t.cool <= 0 && d < (t.kind === 'fighter' ? 95 : 190) && !this.done && !this.dead) {
      const lvl = this.trip.kind === 'raid' ? this.trip.n : 2;
      t.cool = t.kind === 'fighter' ? rnd(2.4, 4) : t.kind === 'raider' ? 1.9 - lvl * 0.2 : rnd(1.6, 2.6);
      const sp = 50;
      const v = V().copy(this.pos).addScaledVector(this.fwd, (this.speed * d) / sp * 0.8).sub(t.pos).normalize();
      v.add(a1.randomDirection().multiplyScalar(0.09)).setLength(sp);
      this.shot(a2.copy(t.pos).addScaledVector(v, (t.r * 0.8) / sp), v, false);
      this.ctx.sfx.laser(true);
    }
  }

  private moveShots(dt: number) {
    for (const s of this.shots) {
      s.life -= dt;
      const p = s.m.position;
      const step = s.v.length() * dt;
      a2.copy(p);
      p.addScaledVector(s.v, dt);
      if (s.mine) {
        for (const t of this.targets) {
          if (t.hp <= 0) continue;
          // closest point of this step to the target, so fast shots don't skip over it
          a1.copy(t.pos).sub(a2);
          const k = clamp(a1.dot(s.v) / s.v.length(), 0, step);
          a1.copy(a2).addScaledVector(s.v, k / s.v.length());
          if (a1.distanceTo(t.pos) > t.r + 0.8) continue;
          s.life = 0;
          this.hit(t, a1.clone());
          break;
        }
      } else if (p.distanceTo(this.pos) < 2.3 && !this.dead && !this.done) {
        s.life = 0;
        this.hurt();
      }
    }
    this.shots = this.shots.filter((s) => {
      if (s.life > 0) return true;
      this.scene.remove(s.m);
      return false;
    });
  }

  private hit(t: Target, p: THREE.Vector3) {
    const { ui, sfx } = this.ctx;
    t.hp -= this.power;
    this.fx.fireball(p, 4, t.shield ? '#8ad4ff' : '#ffb14a', 0.18);
    this.fx.burst(p, '#ffd27a', 4, 14, 0.4, 0.4, 0);
    if (t.shield) (t.shield.material as THREE.MeshBasicMaterial).opacity = 0.3;
    if (t.kind === 'raider') ui.meter(`${RAIDERS[(this.trip as { n: number }).n].name} shield`, t.hp / t.max, true);
    if (t.hp > 0) return;
    if (t.kind === 'raider') {
      this.fx.explode(p, 12);
      sfx.boom(true);
      this.shake = 1;
      t.vel.set(0, 0, 0);
      this.ready = true;
      ui.meter(null);
      ui.banner('Shield down!', 'Fly into the ship to get on board');
      ui.objective('Get on board!');
      this.beacon(t.pos, t.r + 5);
      return;
    }
    this.fx.explode(t.pos, t.kind === 'tower' ? 9 : 5);
    this.fx.burst(t.pos, '#8a8494', 16, 22, 0.9, 1.1, 0);
    sfx.boom(t.kind === 'tower');
    t.o.visible = false;
    if (this.guards && t.kind === 'fighter') {
      const left = this.targets.filter((x) => x.kind === 'fighter' && x.hp > 0).length;
      ui.objective(`Shoot the fighters: ${this.guards - left} of ${this.guards}`);
      if (!left) {
        this.guards = 0;
        const p = PLANETS[this.ctx.save.planets];
        ui.banner('You won the battle!', `Now land on ${p.name}`);
        ui.objective(`Fly to ${p.name} and land`);
      }
    }
    if (t.kind === 'tower') {
      const left = this.targets.filter((x) => x.kind === 'tower' && x.hp > 0).length;
      this.shake = 0.9;
      ui.objective(`Shoot the towers: ${4 - left} of 4`);
      if (!left) {
        this.ready = true;
        this.giant!.door.visible = false;
        ui.banner('The door is open!', 'Fly into the front of the giant ship');
        ui.objective('Fly into the giant ship!');
        this.beacon(this.giant!.hangar.getWorldPosition(V()), 15);
      }
    }
  }
  private beacon(p: THREE.Vector3, r: number) {
    for (const k of [1, 0.8]) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(r * k, 0.35, 8, 48), neon('#ffc247'));
      m.position.copy(p);
      if (this.giant) m.position.z += (1 - k) * 60;
      this.scene.add(m);
    }
  }

  private hurt() {
    if (this.safeT > 0) return;
    this.safeT = 0.7;
    this.calm = 0;
    this.hp--;
    this.shake = 1;
    this.ctx.sfx.hurt();
    this.ctx.ui.health(Math.max(0, this.hp), this.maxHp);
    this.fx.fireball(this.pos, 7, '#ff7a3c', 0.3);
    if (this.hp <= 0) {
      this.dead = 0.001;
      this.ship.visible = false;
      this.fx.explode(this.pos, 6);
      this.ctx.sfx.boom(true);
      this.ctx.sfx.hum(0);
    }
  }

  private arrive(i: number) {
    this.done = true;
    this.ctx.ui.arrow(null);
    this.ctx.sfx.door();
    this.onArrive(i);
  }

  private goals() {
    if (this.dead || this.done) return;
    const { ui, save } = this.ctx;
    if (this.trip.kind === 'raid') {
      const r = this.raider!;
      this.point(r.pos, this.ready ? 'Get on board' : RAIDERS[this.trip.n].name);
      if (this.ready && r.pos.distanceTo(this.pos) < r.r + 7) this.arrive(0);
    } else if (this.trip.kind === 'giant') {
      if (this.ready) {
        const h = this.giant!.hangar.position;
        this.point(h, 'Fly in');
        if (h.distanceTo(this.pos) < 16) this.arrive(0);
      } else {
        const t = this.targets.filter((x) => x.kind === 'tower' && x.hp > 0).sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos))[0];
        if (t) this.point(t.pos, 'Tower');
      }
    } else {
      const all = save.planets >= 10;
      let goal = this.planets[Math.min(save.planets, 9)];
      for (const p of this.planets) {
        const d = p.p.distanceTo(this.pos) - p.r;
        if (all && d < goal.p.distanceTo(this.pos) - goal.r) goal = p;
        if (d > 11) continue;
        if (all || (p.i === save.planets && !this.guards)) return this.arrive(p.i);
        this.bump(p.p, p.r + 11);
        if (this.time - this.note > 3) {
          this.note = this.time;
          const name = PLANETS[p.i].name;
          if (p.i < save.planets) ui.banner(name, 'You already beat this boss');
          else if (p.i === save.planets) ui.banner('Fighters are guarding it', 'Shoot them all down first');
          else ui.banner(`${name} is too dangerous`, `Beat ${PLANETS[save.planets].boss.name} first`);
        }
      }
      const foe = this.guards ? this.targets.filter((x) => x.kind === 'fighter' && x.hp > 0).sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos))[0] : undefined;
      if (foe) this.point(foe.pos, 'Fighter');
      else this.point(goal.p, PLANETS[goal.i].name);
    }
  }

  /** On the target when it's in view, else at the edge of the screen, pointing the way to turn. */
  private point(p: THREE.Vector3, label: string) {
    a1.copy(p).applyMatrix4(this.camera.matrixWorldInverse);
    const behind = a1.z > 0;
    const flat = Math.atan2(a1.x, a1.y);
    a1.copy(p).project(this.camera);
    let x = (a1.x * 0.5 + 0.5) * innerWidth;
    let y = (-a1.y * 0.5 + 0.5) * innerHeight;
    const inside = !behind && x > 40 && x < innerWidth - 40 && y > 130 && y < innerHeight - 130;
    let angle = Math.PI;
    if (inside) y -= 44;
    else {
      angle = flat;
      x = clamp(innerWidth / 2 + Math.sin(flat) * innerWidth, 72, innerWidth - 72);
      y = clamp(innerHeight / 2 - Math.cos(flat) * innerHeight, 170, innerHeight - 240);
    }
    this.ctx.ui.arrow({ x, y, angle }, `${label} ${Math.max(0, Math.round(this.pos.distanceTo(p)))}`);
  }

  /** The giant ship blows up behind you. */
  private boom(dt: number) {
    const big = (this.trip as { big: boolean }).big;
    const g = this.giant!.group;
    const T = this.time;
    this.pos.addScaledVector(this.fwd, 34 * dt);
    this.aimShip();
    for (const f of this.flames) f.scale.setScalar(2.2 + Math.random() * 0.4);
    a1.copy(this.pos).add(a2.set(16, 9, 38));
    this.camera.position.lerp(a1, T < 0.1 ? 1 : 1 - Math.exp(-4 * dt));
    this.camera.lookAt(a2.copy(this.pos).multiplyScalar(0.55));
    this.back.position.copy(this.camera.position);
    const every = big ? 0.13 : 0.3;
    const end = big ? 4.6 : 3;
    if (T < end && Math.floor(T / every) !== Math.floor((T - dt) / every)) {
      this.fx.explode(a1.set(rnd(-35, 35), rnd(-10, 16), rnd(-80, 105)), rnd(7, 15));
      this.ctx.sfx.boom();
      this.shake = 0.4;
    }
    if (T >= end && this.stage === 0) {
      this.stage = 1;
      for (let i = 0; i < 9; i++) this.fx.explode(a1.set(rnd(-30, 30), rnd(-10, 14), -80 + i * 22), rnd(24, 42));
      this.fx.fireball(a1.set(0, 0, 20), 420, '#fff0d0', 1.1);
      this.fx.burst(a1, '#565262', 90, 70, 6, 3, 0);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 80), new THREE.MeshBasicMaterial({ color: '#ffb070', transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.rotation.x = -1.4;
      ring.name = 'shock';
      this.scene.add(ring);
      g.visible = false;
      this.shake = 1.6;
      this.ctx.sfx.boom(true);
    }
    const ring = this.scene.getObjectByName('shock') as THREE.Mesh | undefined;
    if (ring) {
      ring.scale.setScalar(20 + (T - end) * 190);
      (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - (T - end) / 2);
    }
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      this.camera.position.add(a1.randomDirection().multiplyScalar(this.shake * 0.8));
    }
    if (T > end + 2.6 && this.stage === 1) {
      this.stage = 2;
      this.onArrive(0);
    }
  }

  dispose() {
    this.ctx.sfx.hum(0);
    this.ctx.ui.arrow(null);
    this.boltGeo.dispose();
    disposeScene(this.scene);
  }
}
