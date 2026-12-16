// Battle's drawing: the map, everyone as their own My Character holding what they picked up, chests, loot,
// rockets and bolts, flames, the storm ring and effects.
import * as THREE from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import type { Character } from '../../hub/character';
import { animate, bakeRig, buildPerson, healthBar, nameTag, type Rig } from '../zombie-invasion/models';
import { RARITY, buildAmmo, buildMap, buildMed, buildWeapon, setupLighting, toon, type MapView } from './models';
import { World } from './maps';
import { LOOT, LS, PR, WEAPONS } from './sim';

export interface ShownP {
  id: number; me: boolean; name: string; look: Character;
  x: number; y: number; z: number; yaw: number; pitch: number; hp: number;
  weapon: number; swing: number; dead: boolean;
}

interface PersonV { rig: Rig; key: string; tag: THREE.Sprite | null; bar: THREE.Sprite | null; barV: number; gun: THREE.Group | null; gunId: number; lastSwing: number; swingT: number; fireT: number; px: number; pz: number; speed: number; pos: THREE.Vector3 }
interface LootV { g: THREE.Group; seen: boolean; y: number; phase: number }
interface Fx { o: THREE.Object3D; life: number; max: number; kind: 'tracer' | 'boom' | 'puff' | 'flash' | 'text' | 'flame' | 'ring'; vx?: number; vy?: number; vz?: number; s?: number }

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(68, 1, 0.1, 500);
  world: World | null = null;
  private mapIndex = -1;
  private mapView: MapView | null = null;
  private lights: THREE.Object3D[] = [];
  private people = new Map<number, PersonV>();
  private loot = new Map<number, LootV>();
  private lootKey = '';
  private projMeshes: THREE.Mesh[] = [];
  private fx: Fx[] = [];
  private time = 0;
  private outline: OutlineEffect;
  private storm: THREE.Mesh;
  private boltGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.7, 5).rotateX(Math.PI / 2);
  private rocketGeo = new THREE.CylinderGeometry(0.07, 0.09, 0.55, 8).rotateX(Math.PI / 2);
  private boltMat = toon({ color: '#d8c090' });
  private rocketMat = toon({ color: '#56623a', emissive: '#ff6020', emissiveIntensity: 0.4 });
  private smallRocketMat = toon({ color: '#c8301c', emissive: '#ff6020', emissiveIntensity: 0.4 });
  private flameGeo = new THREE.SphereGeometry(0.18, 7, 5);
  private puffGeo = new THREE.SphereGeometry(1, 6, 4);
  private shadows: boolean;
  fov = 68;

  constructor(private canvas: HTMLCanvasElement, private phone: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(phone ? 1.5 : 2, devicePixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.shadows = !phone;
    this.renderer.shadowMap.enabled = this.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.add(this.camera);
    this.outline = new OutlineEffect(this.renderer, { defaultThickness: phone ? 0.005 : 0.0038, defaultColor: [0.07, 0.07, 0.09], defaultAlpha: 1 });
    // the storm: a tall purple wall that closes in
    this.storm = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 80, 64, 1, true), new THREE.MeshBasicMaterial({ color: '#9a3aff', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
    this.storm.position.y = 20;
    this.scene.add(this.storm);
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setMap(index: number) {
    if (index === this.mapIndex) return;
    this.mapIndex = index;
    if (this.mapView) {
      this.scene.remove(this.mapView.g);
      this.mapView.g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); });
    }
    for (const l of this.lights) this.scene.remove(l);
    for (const v of this.loot.values()) this.scene.remove(v.g);
    this.loot.clear(); this.lootKey = '';
    this.world = new World(index);
    this.mapView = buildMap(this.world);
    this.scene.add(this.mapView.g);
    this.lights = setupLighting(this.scene, this.world.def.theme, this.world.half, this.shadows);
  }

  // ---------- people ----------
  setPeople(list: ShownP[], dt: number) {
    const seen = new Set<number>();
    for (const s of list) {
      seen.add(s.id);
      const key = JSON.stringify(s.look) + s.name;
      let v = this.people.get(s.id);
      if (v && v.key !== key) { this.scene.remove(v.rig.root); this.people.delete(s.id); v = undefined; }
      if (!v) {
        const rig = bakeRig(buildPerson(s.look));
        const tag = s.me ? null : nameTag(s.name);
        // Battle: walls hide name tags, so they don't give away where people are hiding
        if (tag) { tag.position.y = 2.25; tag.material.depthTest = true; rig.root.add(tag); }
        this.scene.add(rig.root);
        v = { rig, key, tag, bar: null, barV: -1, gun: null, gunId: -1, lastSwing: s.swing, swingT: 1, fireT: 9, px: s.x, pz: s.z, speed: 0, pos: new THREE.Vector3(s.x, s.y, s.z) };
        this.people.set(s.id, v);
      }
      if (v.gunId !== s.weapon) {
        v.gun?.removeFromParent();
        v.gun = buildWeapon(s.weapon);
        v.gun.rotation.x = Math.PI / 2;
        if (WEAPONS[s.weapon]?.id === 'bazooka' || WEAPONS[s.weapon]?.id === 'rocket') v.gun.position.set(0, 0, -0.05);
        v.rig.hand[1].add(v.gun);
        v.gunId = s.weapon;
      }
      // health bar over other people once they've been hit
      if (!s.me) {
        const hp = Math.max(0, Math.round(s.hp));
        if (hp !== v.barV) {
          v.barV = hp;
          if (v.bar) { v.rig.root.remove(v.bar); (v.bar.material as THREE.SpriteMaterial).map?.dispose(); v.bar.material.dispose(); }
          v.bar = healthBar(hp / 100, hp > 50 ? '#5ad05a' : hp > 25 ? '#f0c43a' : '#e0443c');
          v.bar.position.y = 2.0;
          v.bar.material.depthTest = true;
          v.rig.root.add(v.bar);
        }
        v.bar!.visible = !s.dead && s.hp < 100;
      }
      if (s.swing !== v.lastSwing) { v.lastSwing = s.swing; v.swingT = 0; v.fireT = 0; }
      v.swingT = Math.min(1, v.swingT + dt / 0.3);
      v.fireT += dt;
      const moved = Math.hypot(s.x - v.px, s.z - v.pz) / Math.max(dt, 0.001);
      v.speed += (Math.min(8, moved) - v.speed) * Math.min(1, dt * 10);
      v.px = s.x; v.pz = s.z;
      const r = v.rig.root;
      if (s.me) v.pos.set(s.x, s.y, s.z);
      else v.pos.lerp(new THREE.Vector3(s.x, s.y, s.z), Math.min(1, dt * 14));
      r.position.copy(v.pos);
      r.rotation.set(0, s.yaw, 0);
      r.visible = !s.dead;
      const wp = WEAPONS[s.weapon];
      const ranged = wp && wp.kind !== 'melee';
      animate(v.rig, this.time, v.speed, 0, ranged ? { aim: s.pitch } : { swing: v.swingT });
      // flames out of the flamethrower while it's going
      if (wp?.kind === 'flame' && v.fireT < 0.16 && !s.dead) this.flames(v, s.yaw, s.pitch);
    }
    for (const [id, v] of this.people) if (!seen.has(id)) { this.scene.remove(v.rig.root); this.people.delete(id); }
  }

  private flames(v: PersonV, yaw: number, pitch: number) {
    const fx = Math.sin(yaw) * Math.cos(pitch), fy = Math.sin(pitch), fz = Math.cos(yaw) * Math.cos(pitch);
    const o = v.pos.clone().add(new THREE.Vector3(fx * 0.9 - Math.cos(yaw) * 0.2, 1.35 + fy * 0.9, fz * 0.9 + Math.sin(yaw) * 0.2));
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(this.flameGeo, new THREE.MeshBasicMaterial({ color: Math.random() < 0.5 ? '#ffb030' : '#ff5a1a', transparent: true, opacity: 0.9, depthWrite: false }));
      m.position.copy(o);
      this.scene.add(m);
      const sp = 11 + Math.random() * 3, s = 0.09;
      this.fx.push({ o: m, life: 0.5, max: 0.5, kind: 'flame', vx: (fx + (Math.random() - 0.5) * s * 2) * sp, vy: (fy + (Math.random() - 0.5) * s * 2) * sp + 0.6, vz: (fz + (Math.random() - 0.5) * s * 2) * sp });
    }
  }

  /** Where someone's hands are, for shots. */
  handPos(id: number) {
    const v = this.people.get(id);
    if (!v) return null;
    const p = new THREE.Vector3();
    (v.gun ?? v.rig.hand[1]).getWorldPosition(p);
    return p;
  }

  // ---------- loot and chests ----------
  setLoot(ls: number[]) {
    const key = ls.join(',');
    if (key !== this.lootKey) {
      this.lootKey = key;
      for (const v of this.loot.values()) v.seen = false;
      for (let i = 0; i < ls.length; i += LS) {
        const id = ls[i], type = ls[i + 1], wi = ls[i + 2], x = ls[i + 3] / 100, y = ls[i + 4] / 100, z = ls[i + 5] / 100;
        let v = this.loot.get(id);
        if (!v) {
          const g = new THREE.Group();
          let item: THREE.Group;
          if (type === LOOT.weapon) {
            item = buildWeapon(wi);
            const melee = WEAPONS[wi].kind === 'melee';
            if (melee) item.rotation.z = Math.PI / 2.4; else item.position.z = -0.15;
            item.position.y = 0.55;
            item.scale.setScalar(1.25);
          } else item = type === LOOT.ammo ? buildAmmo() : buildMed();
          if (type !== LOOT.weapon) item.position.y = 0.15;
          item.name = 'item';
          g.add(item);
          const color = type === LOOT.weapon ? RARITY[wi] : type === LOOT.ammo ? '#8ad04a' : '#ff6a6a';
          const glow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false }));
          glow.position.y = 0.04;
          g.add(glow);
          const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.25, 2.2, 10, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
          beam.position.y = 1.1;
          if (type === LOOT.weapon && wi >= 6) g.add(beam);
          g.position.set(x, y, z);
          this.scene.add(g);
          v = { g, seen: true, y, phase: Math.random() * 6 };
          this.loot.set(id, v);
        }
        v.seen = true;
      }
      for (const [id, v] of this.loot) if (!v.seen) { this.scene.remove(v.g); this.loot.delete(id); }
    }
    for (const v of this.loot.values()) {
      const it = v.g.getObjectByName('item');
      if (it) { it.rotation.y = this.time * 1.4 + v.phase; it.position.y = (it.position.y > 0.4 ? 0.55 : 0.15) + Math.sin(this.time * 2.5 + v.phase) * 0.06; }
    }
  }

  setChests(open: Set<number>) {
    this.mapView?.chests.forEach((c, i) => {
      const want = open.has(i) ? -1.9 : 0;
      c.lid.rotation.x += (want - c.lid.rotation.x) * 0.2;
      c.glow.visible = !open.has(i);
      if (!open.has(i)) (c.glow.material as THREE.MeshBasicMaterial).opacity = 0.25 + Math.sin(this.time * 3 + i) * 0.12;
    });
  }

  setProjectiles(pr: number[]) {
    const n = pr.length / PR;
    while (this.projMeshes.length < n) { const m = new THREE.Mesh(this.boltGeo, this.boltMat); this.scene.add(m); this.projMeshes.push(m); }
    this.projMeshes.forEach((m, i) => {
      if (i >= n) { m.visible = false; return; }
      const o = i * PR, kind = pr[o];
      m.geometry = kind === 0 ? this.boltGeo : this.rocketGeo;
      m.material = kind === 0 ? this.boltMat : kind === 1 ? this.rocketMat : this.smallRocketMat;
      m.scale.setScalar(kind === 2 ? 0.75 : 1);
      m.visible = true;
      m.position.set(pr[o + 1] / 100, pr[o + 2] / 100, pr[o + 3] / 100);
      m.rotation.set(0, pr[o + 4] / 100, 0);
      if (kind > 0 && Math.random() < 0.6) this.puff(m.position.x, m.position.y, m.position.z, 0xd8d8d8, 0.3, 0.12);
    });
  }

  setStorm(r: number) {
    this.storm.scale.set(r, 1, r);
    this.storm.visible = !!this.world && r < this.world.half * 1.45;
  }

  // ---------- effects ----------
  shot(from: THREE.Vector3 | [number, number, number], ends: number[], color = 0xffe08a) {
    const a = from instanceof THREE.Vector3 ? from : new THREE.Vector3(...from);
    for (let i = 0; i + 2 < ends.length; i += 3) {
      const g = new THREE.BufferGeometry().setFromPoints([a, new THREE.Vector3(ends[i], ends[i + 1], ends[i + 2])]);
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true }));
      this.scene.add(l);
      this.fx.push({ o: l, life: 0.09, max: 0.09, kind: 'tracer' });
      this.puff(ends[i], ends[i + 1], ends[i + 2], 0xcfc8b8, 1, 0.06);
    }
    const flash = new THREE.PointLight(0xffd080, 6, 6);
    flash.position.copy(a);
    this.scene.add(flash);
    this.fx.push({ o: flash, life: 0.06, max: 0.06, kind: 'flash', s: 6 });
  }

  boom(x: number, y: number, z: number, r: number) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true }));
    m.position.set(x, y, z);
    this.scene.add(m);
    this.fx.push({ o: m, life: 0.5, max: 0.5, kind: 'boom', s: r });
    const light = new THREE.PointLight(0xff9040, 80, r * 5);
    light.position.set(x, y + 1, z);
    this.scene.add(light);
    this.fx.push({ o: light, life: 0.35, max: 0.35, kind: 'flash', s: 80 });
    for (let i = 0; i < 14; i++) this.puff(x, y, z, 0x3a3430, 4);
  }

  puff(x: number, y: number, z: number, color: number, spd = 2, size = 0.09) {
    const m = new THREE.Mesh(this.puffGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
    m.scale.setScalar(size * (0.7 + Math.random() * 0.6));
    m.position.set(x, y, z);
    this.scene.add(m);
    const a = Math.random() * Math.PI * 2;
    this.fx.push({ o: m, life: 0.6, max: 0.6, kind: 'puff', vx: Math.cos(a) * spd * Math.random(), vy: 1 + Math.random() * spd, vz: Math.sin(a) * spd * Math.random() });
  }

  sparkle(x: number, y: number, z: number, color = 0xffe066, n = 12) { for (let i = 0; i < n; i++) this.puff(x, y + 0.5, z, color, 2.5, 0.06); }

  text(x: number, y: number, z: number, s: string, color = '#ffdd55') {
    const t = nameTag(s, color);
    t.scale.multiplyScalar(0.55);
    t.position.set(x + (Math.random() - 0.5) * 0.4, y, z);
    this.scene.add(t);
    this.fx.push({ o: t, life: 0.8, max: 0.8, kind: 'text' });
  }

  // ---------- camera ----------
  /** Over the shoulder: behind you, a little up and to the right. Pulled in when a wall is in the way. */
  frame(dt: number, cam: { x: number; y: number; z: number; yaw: number; pitch: number; dist: number }) {
    this.time += dt;
    if (Math.abs(this.camera.fov - this.fov) > 0.1) { this.camera.fov += (this.fov - this.camera.fov) * Math.min(1, dt * 12); this.camera.updateProjectionMatrix(); }
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const eye = new THREE.Vector3(cam.x - fz * 0.7, cam.y + 1.65, cam.z + fx * 0.7);
    const back = new THREE.Vector3(-fx * cp * cam.dist, -sp * cam.dist + 0.35, -fz * cp * cam.dist);
    let dist = back.length();
    const dir = back.clone().normalize();
    if (this.world) dist = Math.min(dist, Math.max(0.4, this.world.ray(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, dist) - 0.25));
    const pos = eye.clone().addScaledVector(dir, dist);
    if (this.world && !this.world.def.void && pos.y < 0.3) pos.y = 0.3;
    this.camera.position.copy(pos);
    this.camera.lookAt(eye.x + fx * cp * 20, eye.y + sp * 20, eye.z + fz * cp * 20);
    for (const lv of this.mapView?.lava ?? []) (lv.material as THREE.MeshBasicMaterial).color.setHSL(0.05 + Math.sin(this.time * 2) * 0.015, 1, 0.55);
    for (const f of this.fx) {
      f.life -= dt;
      const k = Math.max(0, f.life / f.max);
      if (f.kind === 'boom') { f.o.scale.setScalar((f.s ?? 3) * (1 - k * 0.7)); ((f.o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = k; }
      else if (f.kind === 'flash') (f.o as THREE.PointLight).intensity = (f.s ?? 10) * k;
      else if (f.kind === 'tracer') ((f.o as THREE.Line).material as THREE.LineBasicMaterial).opacity = k;
      else if (f.kind === 'puff' || f.kind === 'flame') {
        if (f.kind === 'puff') f.vy! -= 9 * dt; else { f.o.scale.setScalar(1 + (1 - k) * 3); }
        f.o.position.x += f.vx! * dt; f.o.position.y += f.vy! * dt; f.o.position.z += f.vz! * dt;
        ((f.o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = k * 0.9;
      } else if (f.kind === 'text') { f.o.position.y += dt * 1.2; ((f.o as THREE.Sprite).material as THREE.SpriteMaterial).opacity = k; }
      if (f.life <= 0) {
        this.scene.remove(f.o);
        const m = f.o as THREE.Mesh;
        if (f.kind === 'tracer' || f.kind === 'boom' || f.kind === 'text') m.geometry?.dispose?.();
        if (f.kind !== 'flash') (m.material as THREE.Material)?.dispose?.();
      }
    }
    this.fx = this.fx.filter((f) => f.life > 0);
    this.outline.render(this.scene, this.camera);
  }

  /** Where the middle of the screen points: the first person (not me) or wall along the camera's ray. */
  aimPoint(myId: number): THREE.Vector3 {
    const o = this.camera.position.clone();
    const d = new THREE.Vector3();
    this.camera.getWorldDirection(d);
    let best = 200;
    if (this.world) best = this.world.ray(o.x, o.y, o.z, d.x, d.y, d.z, best);
    for (const [id, v] of this.people) {
      if (id === myId || !v.rig.root.visible) continue;
      for (const hy of [0.5, 1.0, 1.5]) {
        const c = new THREE.Vector3(v.pos.x, v.pos.y + hy, v.pos.z);
        const tc = c.clone().sub(o).dot(d);
        if (tc < 0 || tc > best) continue;
        if (o.clone().addScaledVector(d, tc).distanceTo(c) < 0.42) best = tc;
      }
    }
    return o.clone().addScaledVector(d, best);
  }

  dispose() {
    this.renderer.dispose();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); });
  }
}

