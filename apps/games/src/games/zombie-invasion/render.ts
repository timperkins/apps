// Zombie Invasion's drawing: the map, people from My Character, zombies, turrets, barricades, bombs and effects.
import * as THREE from 'three';
import { onScreen, type AimPoint } from '../../hub/mods/aim';
import { modOn } from '../../hub/mods/state';
import type { Character } from '../../hub/character';
import {
  animate, bakeRig, buildBarricade, buildBomb, buildMap, buildPerson, stout, buildTurret, buildWeapon, buildZombie, cloneRig, healthBar,
  nameTag, setupLighting, toon, type Rig, type ZombieKind,
} from './models';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import { BARRICADE, MELEE, OBJ, OS, PR, RANGED, ZK, ZS } from './sim';
import { floorAt } from './map';
import { CAB, buildTruck, dropTruck, moveTruck, type Truck } from './truck';

export interface ShownP {
  id: number; me: boolean; name: string; look: Character;
  x: number; y: number; z: number; yaw: number; pitch: number; hp: number; max: number;
  held: number; swing: number; dead: boolean; melee: number; ranged: number;
}

interface PersonV { rig: Rig; key: string; tag: THREE.Sprite | null; melee: THREE.Group | null; ranged: THREE.Group | null; weapons: string; lastSwing: number; swingT: number; px: number; pz: number; speed: number; truck?: Truck }
interface ZombieV { rig: Rig; x: number; y: number; z: number; yaw: number; tx: number; ty: number; tz: number; tyaw: number; speed: number; bar: THREE.Sprite; barV: number; atk: number; seen: boolean }
interface ObjV { g: THREE.Group; head?: THREE.Group; light?: THREE.Mesh; type: number; bar: THREE.Sprite; barV: number; seen: boolean }
interface Fx { o: THREE.Object3D; life: number; max: number; kind: 'tracer' | 'boom' | 'puff' | 'flash' | 'text'; vx?: number; vy?: number; vz?: number }

const KINDS: ZombieKind[] = ['walker', 'runner', 'brute', 'brute', 'brute'];
const VARIANTS = 4;

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(65, 1, 0.1, 400);
  private people = new Map<number, PersonV>();
  private zombies = new Map<number, ZombieV>();
  private objs = new Map<number, ObjV>();
  private templates = new Map<string, Rig>();
  private projMeshes: THREE.Object3D[] = [];
  private fx: Fx[] = [];
  private time = 0;
  private outline: OutlineEffect;
  private arrowGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.7, 5).rotateX(Math.PI / 2);
  private rocketGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.5, 8).rotateX(Math.PI / 2);
  private arrowMat = toon({ color: '#d8c090', roughness: 0.6 });
  private rocketMat = toon({ color: '#56623a', emissive: '#ff6020', emissiveIntensity: 0.4 });

  constructor(private canvas: HTMLCanvasElement, phone: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(phone ? 1.5 : 2, devicePixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const { g, lamps } = buildMap();
    this.scene.add(g);
    setupLighting(this.scene, lamps, this.renderer, phone ? 3 : 6);
    if (phone) this.renderer.shadowMap.enabled = false;
    this.scene.add(this.camera);
    // cartoon look: dark outlines around everything
    this.outline = new OutlineEffect(this.renderer, { defaultThickness: phone ? 0.005 : 0.0038, defaultColor: [0.07, 0.07, 0.09], defaultAlpha: 1 });
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- people ----------
  setPeople(list: ShownP[], dt: number) {
    const seen = new Set<number>();
    for (const s of list) {
      seen.add(s.id);
      const key = JSON.stringify(s.look) + s.name;
      let v = this.people.get(s.id);
      if (v && v.key !== key) { if (v.truck) dropTruck(v.truck); this.scene.remove(v.rig.root); this.people.delete(s.id); v = undefined; }
      if (!v) {
        const rig = bakeRig(stout(buildPerson(s.look)));
        const tag = s.me ? null : nameTag(s.name);
        if (tag) { tag.position.y = 2.15; rig.root.add(tag); }
        this.scene.add(rig.root);
        v = { rig, key, tag, melee: null, ranged: null, weapons: '', lastSwing: s.swing, swingT: 1, px: s.x, pz: s.z, speed: 0 };
        this.people.set(s.id, v);
      }
      const wkey = `${s.melee}/${s.ranged}`;
      if (v.weapons !== wkey) {
        v.melee?.removeFromParent(); v.ranged?.removeFromParent();
        v.melee = buildWeapon(MELEE[s.melee].id); v.melee.rotation.x = Math.PI / 2;
        v.ranged = buildWeapon(RANGED[s.ranged].id); v.ranged.rotation.x = Math.PI / 2;
        if (RANGED[s.ranged].id === 'bazooka') v.ranged.position.set(0, 0.0, -0.05);
        v.rig.hand[1].add(v.melee, v.ranged);
        v.weapons = wkey;
      }
      v.melee!.visible = !s.held; v.ranged!.visible = !!s.held;
      if (s.swing !== v.lastSwing) { v.lastSwing = s.swing; v.swingT = 0; }
      v.swingT = Math.min(1, v.swingT + dt / 0.32);
      const moved = Math.hypot(s.x - v.px, s.z - v.pz) / Math.max(dt, 0.001);
      v.speed += (Math.min(8, moved) - v.speed) * Math.min(1, dt * 10);
      v.px = s.x; v.pz = s.z;
      const r = v.rig.root;
      if (s.me) r.position.set(s.x, s.y, s.z);
      else r.position.lerp(new THREE.Vector3(s.x, s.y, s.z), Math.min(1, dt * 14));
      r.rotation.set(0, s.yaw, 0);
      const driving = !s.dead && this.trucks.has(s.id);
      if (driving) {
        if (!v.truck) { v.truck = buildTruck(s.id); v.truck.px = r.position.x; v.truck.pz = r.position.z; this.scene.add(v.truck.g); }
        moveTruck(v.truck, r.position.x, r.position.y, r.position.z, s.yaw, this.time, dt);
        if (v.speed > 5 && Math.random() < 0.5) this.puff(r.position.x - Math.sin(s.yaw) * 2, r.position.y + 0.3, r.position.z - Math.cos(s.yaw) * 2, 0xc8b89a, 2);
        r.position.y += CAB;
      } else if (v.truck) { dropTruck(v.truck); v.truck = undefined; }
      if (s.dead) { r.rotation.x = -Math.PI / 2; r.position.y = s.y + 0.15; }
      animate(v.rig, this.time, s.dead || driving ? 0 : v.speed, 0, s.held ? { aim: s.pitch } : { swing: v.swingT });
      if (v.tag) v.tag.visible = !s.dead;
    }
    for (const [id, v] of this.people) if (!seen.has(id)) { if (v.truck) dropTruck(v.truck); this.scene.remove(v.rig.root); this.people.delete(id); }
  }

  // ---------- MONSTER MODE ----------
  private trucks = new Set<number>();
  setTrucks(tr: number[]) { this.trucks.clear(); for (let i = 0; i < tr.length; i += 2) this.trucks.add(tr[i]); }

  private flung: { o: THREE.Object3D; vx: number; vy: number; vz: number; life: number; spin: number }[] = [];
  /** A zombie hit by a truck goes flying. */
  fling(id: number, vx: number, vz: number) {
    const v = this.zombies.get(id);
    if (!v) return;
    this.zombies.delete(id);
    v.bar.visible = false;
    this.flung.push({ o: v.rig.root, vx: vx * 0.9, vy: 9 + Math.random() * 5, vz: vz * 0.9, life: 1.6, spin: (Math.random() - 0.5) * 16 });
  }
  private warns: { m: THREE.Mesh; at: number; secs: number }[] = [];
  /** The red circle where the Colossus's fists will land. */
  warn(x: number, y: number, z: number, r: number, secs: number) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.3, depthWrite: false }));
    const rim = new THREE.Mesh(new THREE.RingGeometry(r * 0.94, r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff5040, transparent: true, opacity: 0.95, depthWrite: false }));
    m.position.set(x, y + 0.08, z); rim.position.y = 0.02;
    m.add(rim);
    this.scene.add(m);
    this.warns.push({ m, at: this.time, secs });
  }
  private monsterFrame(dt: number) {
    for (const f of this.flung) {
      f.life -= dt; f.vy -= 22 * dt;
      f.o.position.x += f.vx * dt; f.o.position.y += f.vy * dt; f.o.position.z += f.vz * dt;
      f.o.rotation.x += f.spin * dt; f.o.rotation.z += f.spin * 0.6 * dt;
      if (f.life <= 0) this.scene.remove(f.o);
    }
    this.flung = this.flung.filter((f) => f.life > 0);
    for (const w of this.warns) {
      const k = (this.time - w.at) / w.secs;
      (w.m.material as THREE.MeshBasicMaterial).opacity = 0.2 + 0.45 * k + 0.1 * Math.sin(this.time * 24);
      if (k >= 1) { this.scene.remove(w.m); w.m.traverse((o) => { const q = o as THREE.Mesh; q.geometry.dispose(); (q.material as THREE.Material).dispose(); }); }
    }
    this.warns = this.warns.filter((w) => this.time - w.at < w.secs);
  }

  // ---------- zombies ----------
  /** Where to aim: chest high on every zombie (aim assist). */
  aimPoints() {
    const out: AimPoint[] = [];
    for (const v of this.zombies.values()) {
      const p = onScreen({ x: v.x, y: v.y + 1.1, z: v.z }, this.camera, this.canvas);
      if (p) out.push(p);
    }
    return out;
  }

  private zombieRig(kind: number, id: number) {
    const key = `${kind}-${id % VARIANTS}`;
    let t = this.templates.get(key);
    if (!t) { t = bakeRig(buildZombie(KINDS[kind], ((id % VARIANTS) + 0.5) / VARIANTS)); this.templates.set(key, t); }
    const r = cloneRig(t);
    if (kind === ZK.giant) r.root.scale.setScalar(1.7);
    if (kind === ZK.colossus) r.root.scale.setScalar(3.4);
    if (modOn('bigheads')) r.head.scale.multiplyScalar(1.8);
    return r;
  }

  setZombies(zs: number[], dt: number) {
    for (const v of this.zombies.values()) v.seen = false;
    for (let i = 0; i < zs.length; i += ZS) {
      const id = zs[i], kind = zs[i + 1] % 10, elite = Math.floor(zs[i + 1] / 10);
      const x = zs[i + 2] / 100, y = zs[i + 3] / 100, z = zs[i + 4] / 100, yaw = zs[i + 5] / 100, hp = zs[i + 6], atk = zs[i + 7];
      let v = this.zombies.get(id);
      if (!v) {
        const rig = this.zombieRig(kind, id);
        rig.root.position.set(x, y, z);
        const bar = healthBar(1);
        bar.position.y = kind >= ZK.giant ? 2.05 : kind === ZK.brute ? 2.8 : 2.05;
        if (kind === ZK.giant) bar.scale.set(0.8 / 1.7 * 2, 0.1 / 1.7 * 2, 1);
        rig.root.add(bar);
        if (elite) {
          // a glowing ring at their feet and a spinning crystal over their head
          const col = [0, 0x4aa8ff, 0xffd23a, 0xff4a3a][elite];
          const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.62, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
          ring.position.y = 0.06;
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshBasicMaterial({ color: col }));
          gem.position.y = (kind === ZK.brute ? 2.8 : 2.05) + 0.25;
          rig.root.add(ring, gem);
          if (elite === 1) rig.root.scale.multiplyScalar(1.18);
        }
        this.scene.add(rig.root);
        v = { rig, x, y, z, yaw, tx: x, ty: y, tz: z, tyaw: yaw, speed: 0, bar, barV: 100, atk: 0, seen: true };
        this.zombies.set(id, v);
      }
      v.seen = true;
      v.tx = x; v.ty = y; v.tz = z; v.tyaw = yaw; v.atk = atk;
      if (hp !== v.barV) {
        v.barV = hp;
        const nb = healthBar(Math.max(0, hp / 100));
        nb.position.copy(v.bar.position); nb.scale.copy(v.bar.scale);
        (v.bar.material as THREE.SpriteMaterial).map?.dispose(); v.bar.material.dispose();
        v.rig.root.remove(v.bar); v.rig.root.add(nb); v.bar = nb;
      }
      v.bar.visible = hp < 100 && kind !== ZK.colossus; // the Colossus has a big one at the top of the screen
    }
    for (const [id, v] of this.zombies) {
      if (!v.seen) { this.scene.remove(v.rig.root); this.zombies.delete(id); continue; }
      const k = Math.min(1, dt * 8);
      const px = v.x, pz = v.z;
      v.x += (v.tx - v.x) * k; v.y += (v.ty - v.y) * k; v.z += (v.tz - v.z) * k;
      let dy = v.tyaw - v.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      v.yaw += dy * Math.min(1, dt * 8);
      const sp = Math.hypot(v.x - px, v.z - pz) / Math.max(dt, 0.001);
      v.speed += (sp - v.speed) * Math.min(1, dt * 6);
      v.rig.root.position.set(v.x, v.y, v.z);
      v.rig.root.rotation.y = v.yaw;
      animate(v.rig, this.time, v.speed * 1.6 + 0.4, v.atk ? 0.5 + 0.5 * Math.sin(this.time * 14) : 0);
    }
  }

  // ---------- turrets, barricades, bombs ----------
  setObjects(os: number[]) {
    for (const v of this.objs.values()) v.seen = false;
    for (let i = 0; i < os.length; i += OS) {
      const id = os[i], type = os[i + 1], x = os[i + 2] / 100, z = os[i + 3] / 100, rot = os[i + 4] / 100, hp = os[i + 5], aim = os[i + 6] / 100;
      let v = this.objs.get(id);
      if (!v) {
        let g: THREE.Group, head: THREE.Group | undefined, light: THREE.Mesh | undefined;
        if (type === OBJ.turret) { const t = buildTurret(); g = t.g; head = t.head; }
        else if (type === OBJ.bomb) { const b = buildBomb(); g = b.g; light = b.light; g.scale.setScalar(0.85); }
        else { g = buildBarricade(); g.scale.set((BARRICADE.hl * 2) / 2.9, 1, 1.3); }
        g.position.set(x, floorAt(x, z), z);
        g.rotation.y = rot;
        const bar = healthBar(1, '#5ad05a');
        bar.position.y = type === OBJ.barricade ? 2 : 1.5;
        if (type === OBJ.barricade) bar.scale.set(1.6 / g.scale.x, 0.14, 1);
        g.add(bar);
        this.scene.add(g);
        v = { g, head, light, type, bar, barV: 100, seen: true };
        this.objs.set(id, v);
      }
      v.seen = true;
      if (v.head) {
        let d = aim - v.g.rotation.y - v.head.rotation.y;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        v.head.rotation.y += d * 0.3;
      }
      if (hp !== v.barV) {
        v.barV = hp;
        const nb = healthBar(Math.max(0, hp / 100), '#5ad05a');
        nb.position.copy(v.bar.position); nb.scale.copy(v.bar.scale);
        v.g.remove(v.bar); v.bar.material.dispose(); v.g.add(nb); v.bar = nb;
      }
      v.bar.visible = hp < 100;
      if (v.light) v.light.visible = Math.sin(this.time * 8) > 0;
    }
    for (const [id, v] of this.objs) if (!v.seen) { this.scene.remove(v.g); this.objs.delete(id); }
  }

  setProjectiles(pr: number[]) {
    const n = pr.length / PR;
    while (this.projMeshes.length < n) { const m = new THREE.Mesh(this.arrowGeo, this.arrowMat); this.scene.add(m); this.projMeshes.push(m); }
    this.projMeshes.forEach((m, i) => {
      if (i >= n) { m.visible = false; return; }
      const o = i * PR, rocket = pr[o] === 1;
      const mesh = m as THREE.Mesh;
      mesh.geometry = rocket ? this.rocketGeo : this.arrowGeo;
      mesh.material = rocket ? this.rocketMat : this.arrowMat;
      m.visible = true;
      m.position.set(pr[o + 1] / 100, pr[o + 2] / 100, pr[o + 3] / 100);
      m.rotation.set(-pr[o + 5] / 100, pr[o + 4] / 100, 0, 'YXZ');
    });
  }

  // ---------- effects ----------
  tracer(a: [number, number, number], b: number[], color = 0xffd070) {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(b[0], b[1], b[2])]);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true }));
    this.scene.add(l);
    this.fx.push({ o: l, life: 0.08, max: 0.08, kind: 'tracer' });
  }

  boom(x: number, y: number, z: number, r: number) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true }));
    m.position.set(x, y, z);
    this.scene.add(m);
    this.fx.push({ o: m, life: 0.5, max: 0.5, kind: 'boom', vx: r });
    const light = new THREE.PointLight(0xff9040, 80, r * 5);
    light.position.set(x, y + 1, z);
    this.scene.add(light);
    this.fx.push({ o: light, life: 0.35, max: 0.35, kind: 'flash' });
    for (let i = 0; i < 14; i++) this.puff(x, y, z, 0x3a3430, 4);
  }

  puff(x: number, y: number, z: number, color: number, spd = 2) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.06 + Math.random() * 0.06, 6, 4), new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.position.set(x, y, z);
    this.scene.add(m);
    const a = Math.random() * Math.PI * 2;
    this.fx.push({ o: m, life: 0.6, max: 0.6, kind: 'puff', vx: Math.cos(a) * spd * Math.random(), vy: 1 + Math.random() * spd, vz: Math.sin(a) * spd * Math.random() });
  }

  splat(x: number, y: number, z: number, n = 5) { for (let i = 0; i < n; i++) this.puff(x, y, z, i % 2 ? 0x6a7458 : 0x9a9c8a, 2.2); }

  text(x: number, y: number, z: number, s: string, color = '#ffdd55') {
    const t = nameTag(s, color);
    t.scale.multiplyScalar(0.55);
    t.position.set(x + (Math.random() - 0.5) * 0.4, y, z);
    this.scene.add(t);
    this.fx.push({ o: t, life: 0.8, max: 0.8, kind: 'text' });
  }

  // ---------- camera ----------
  /** Over the shoulder: behind you, a little up and to the right. */
  frame(dt: number, cam: { x: number; y: number; z: number; yaw: number; pitch: number; dist: number }) {
    this.time += dt;
    this.monsterFrame(dt);
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const eye = new THREE.Vector3(cam.x - fz * 0.85, cam.y + 1.6, cam.z + fx * 0.85);
    const back = new THREE.Vector3(-fx * cp * cam.dist, -sp * cam.dist + 0.35, -fz * cp * cam.dist);
    const pos = eye.clone().add(back);
    const minY = floorAt(pos.x, pos.z) + 0.3;
    if (pos.y < minY) pos.y = minY;
    this.camera.position.copy(pos);
    this.camera.lookAt(eye.x + fx * cp * 20, eye.y + sp * 20, eye.z + fz * cp * 20);
    for (const f of this.fx) {
      f.life -= dt;
      const k = Math.max(0, f.life / f.max);
      if (f.kind === 'boom') { f.o.scale.setScalar((f.vx ?? 3) * (1 - k * 0.7)); ((f.o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = k; }
      else if (f.kind === 'flash') (f.o as THREE.PointLight).intensity = 80 * k;
      else if (f.kind === 'tracer') ((f.o as THREE.Line).material as THREE.LineBasicMaterial).opacity = k;
      else if (f.kind === 'puff') { f.vy! -= 9 * dt; f.o.position.x += f.vx! * dt; f.o.position.y += f.vy! * dt; f.o.position.z += f.vz! * dt; ((f.o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = k; }
      else if (f.kind === 'text') { f.o.position.y += dt * 1.2; ((f.o as THREE.Sprite).material as THREE.SpriteMaterial).opacity = k; }
      if (f.life <= 0) {
        this.scene.remove(f.o);
        const m = f.o as THREE.Mesh;
        if (f.kind !== 'flash') { m.geometry?.dispose?.(); (m.material as THREE.Material)?.dispose?.(); }
      }
    }
    this.fx = this.fx.filter((f) => f.life > 0);
    this.outline.render(this.scene, this.camera);
  }

  /** A ray from the camera through the middle of the screen. */
  aimRay() {
    const o = this.camera.position.clone();
    const d = new THREE.Vector3();
    this.camera.getWorldDirection(d);
    return { o, d };
  }

  /** Where the middle of the screen points: the first zombie or the floor along the camera's ray. */
  aimPoint(zs: number[]): THREE.Vector3 {
    const { o, d } = this.aimRay();
    let best = 60;
    for (const v of this.zombies.values()) {
      const c = new THREE.Vector3(v.x, v.y + 1.1 * v.rig.root.scale.y, v.z);
      const tc = c.clone().sub(o).dot(d);
      if (tc < 0 || tc > best) continue;
      const miss = o.clone().addScaledVector(d, tc).distanceTo(c);
      if (miss < 0.5 * v.rig.root.scale.y + 0.2) best = tc;
    }
    void zs;
    for (let t = 1; t < best; t += 0.5) {
      const p = o.clone().addScaledVector(d, t);
      if (p.y < floorAt(p.x, p.z)) { best = t; break; }
    }
    return o.clone().addScaledVector(d, best);
  }

  dispose() {
    this.renderer.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
    });
  }
}
