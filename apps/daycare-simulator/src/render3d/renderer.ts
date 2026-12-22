// Draws the game in 3D: a warm, cozy life-sim look with a camera that follows you around.
// Static scenery comes from world.ts; this file keeps people, babies and clutter in sync with
// each game state, and pins HTML labels over them.
import * as THREE from 'three';
import { entrySpot, isDirty, isHungry, isTired, lineParents } from '../game/actions';
import { CRATE, CRIBS, COLORS, DESK, BOTTLE, GUARD, TABLES, PHONE, RIVAL, ROOM } from '../game/constants';
import { ITEMS, level } from '../game/items';
import type { GameState, Player } from '../game/types';
import { Labels, esc, ring } from './labels';
import {
  adultLook,
  animateAdult,
  animateBaby,
  buildAdult,
  buildBaby,
  mat,
  rng,
  type Adult,
  type Baby3D,
  type BabyPose,
  type Expression,
  type AdultPose,
} from './people';
import { cardboard } from './textures';
import { buildDecor } from './decor';
import type { DecorId } from '../game/decor';
import { buildWorld, cube, m, part, type World } from './world';

const MESS_COLORS = ['#7a4a1f', '#e8cf4a', '#f3efe2', '#f08a2a'];
const sph = new THREE.SphereGeometry(1, 16, 12);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 16);
const disc = new THREE.CircleGeometry(1, 20);

interface Tracked<T> {
  obj: T;
  seen: boolean;
  x: number;
  z: number;
}

export class Renderer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);
  private world: World;
  private labels: Labels;
  private players = new Map<string, Tracked<Adult> & { moving: number; key: string; bendT: number }>();
  private babies = new Map<number, Tracked<Baby3D>>();
  private parents = new Map<number, Tracked<Adult>>();
  private messes = new Map<number, Tracked<THREE.Object3D>>();
  private things = new Map<number, Tracked<THREE.Object3D>>();
  private carried = new Map<string, THREE.Object3D>();
  private pedestals: THREE.Group[] = [];
  private rivalStaff: Adult[] = [];
  private guard: Adult;
  private decor = buildDecor();
  private decorKey = '-';
  private guardX = 0;
  private rivalBabies: Baby3D[] = [];
  private crate: THREE.Group;
  private roomba: THREE.Group;
  private target = new THREE.Vector3(8, 0, 6);
  private tmp = new THREE.Vector3();
  private night = false;
  private resize: ResizeObserver;
  // Dev-only camera override for screenshots: [x, y, z, lookX, lookY, lookZ].
  debugCam: number[] | null = null;

  constructor(private container: HTMLElement) {
    const low = window.matchMedia('(pointer: coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ antialias: !low, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.className = 'world3d';
    this.labels = new Labels(container);

    this.scene.background = new THREE.Color('#bfe3ff');
    this.scene.fog = new THREE.Fog('#bfe3ff', 30, 70);
    this.world = buildWorld();
    this.scene.add(this.world.root);

    this.crate = new THREE.Group();
    const boxMat = new THREE.MeshStandardMaterial({ map: cardboard(), roughness: 0.9 });
    cube(boxMat, 0.9, 0.7, 0.7, 0, 0.35, 0, this.crate);
    cube(mat('#e8d6a8', 0.6), 0.92, 0.05, 0.2, 0, 0.71, 0, this.crate);
    this.crate.position.set(m(CRATE.x), 0, m(CRATE.y));
    this.scene.add(this.crate);

    this.roomba = new THREE.Group();
    part(cyl, mat('#37474f', 0.4), 0.22, 0.08, 0.22, 0, 0.05, 0, this.roomba);
    part(sph, mat('#00e5ff', 0.2, { emissive: '#00e5ff', emissiveIntensity: 0.8 }), 0.04, 0.02, 0.04, 0, 0.1, 0.1, this.roomba);
    this.scene.add(this.roomba);

    // The rival's perfect staff and perfect babies.
    const glam = [
      { x: 735, y: 340, shirt: '#ffffff', seed: 101 },
      { x: 880, y: 250, shirt: '#ffffff', seed: 202 },
      { x: 660, y: 420, shirt: '#f8bbd0', seed: 303 },
    ];
    for (const g of glam) {
      const look = { ...adultLook(g.seed, g.shirt), glam: true, apron: '#d4af37', height: 1.08 };
      const a = buildAdult(look);
      a.root.position.set(m(g.x), 0, m(g.y));
      a.root.rotation.y = g.y > 400 ? -0.6 : 0.4;
      this.scene.add(a.root);
      this.rivalStaff.push(a);
    }
    for (const g of Object.values(this.decor)) {
      g.visible = false;
      this.scene.add(g);
    }
    // The night guard, out front on guard nights.
    this.guard = buildAdult({ ...adultLook(77, '#2c3e66'), pants: '#1f2a44', uniform: true, build: 1.15, height: 1.06 });
    this.guard.root.visible = false;
    this.scene.add(this.guard.root);
    for (let i = 0; i < 5; i++) {
      const b = buildBaby(900 + i * 13);
      const a = (i / 5) * Math.PI * 2;
      b.root.position.set(m(840) + Math.cos(a) * 1.1, 0, m(220) + Math.sin(a) * 0.9);
      b.root.rotation.y = -a - Math.PI / 2;
      this.scene.add(b.root);
      this.rivalBabies.push(b);
    }

    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(container);
    this.fit();
  }

  private fit() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.resize.disconnect();
    this.labels.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  render(s: GameState, me: string, t: number, dt: number) {
    const heist = s.phase === 'heist';
    this.setNight(heist);
    this.syncPlayers(s, me, t, dt);
    this.syncBabies(s, t, dt);
    this.syncParents(s, t, dt);
    this.syncClutter(s, t);
    this.syncRival(s, t, heist);
    this.syncProps(s, t);
    this.syncDecor(s);
    this.tickHearts(dt);
    this.follow(s, me, dt);
    if (this.debugCam) {
      const [x, y, z, lx, ly, lz] = this.debugCam;
      this.camera.position.set(x, y, z);
      this.camera.lookAt(lx, ly, lz);
    }
    this.camera.updateMatrixWorld();
    this.labels.begin(this.container.clientWidth, this.container.clientHeight);
    this.putLabels(s, me, t);
    this.labels.end();
    this.renderer.render(this.scene, this.camera);
  }

  // A little burst of hearts over a baby whose need was just met.
  private floating: { sprite: THREE.Sprite; age: number; vx: number; vz: number }[] = [];
  private heartMat: THREE.SpriteMaterial | null = null;

  hearts(babyId: number) {
    const b = this.babies.get(babyId);
    if (!b) return;
    if (!this.heartMat) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d')!;
      g.fillStyle = '#ff4f7b';
      g.strokeStyle = '#fff';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(32, 56);
      g.bezierCurveTo(4, 36, 4, 10, 20, 10);
      g.bezierCurveTo(28, 10, 32, 18, 32, 22);
      g.bezierCurveTo(32, 18, 36, 10, 44, 10);
      g.bezierCurveTo(60, 10, 60, 36, 32, 56);
      g.closePath();
      g.stroke();
      g.fill();
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.heartMat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      });
    }
    const at = new THREE.Vector3();
    b.obj.root.getWorldPosition(at);
    for (let i = 0; i < 6; i++) {
      const sprite = new THREE.Sprite(this.heartMat.clone());
      sprite.renderOrder = 10;
      sprite.position.set(
        at.x + (Math.random() - 0.5) * 0.3,
        at.y + 0.55 + Math.random() * 0.2,
        at.z + (Math.random() - 0.5) * 0.3,
      );
      sprite.scale.setScalar(0.01);
      this.scene.add(sprite);
      this.floating.push({ sprite, age: -i * 0.08, vx: (Math.random() - 0.5) * 0.5, vz: (Math.random() - 0.5) * 0.3 });
    }
  }

  private tickHearts(dt: number) {
    const LIFE = 1.4;
    this.floating = this.floating.filter((h) => {
      h.age += dt;
      if (h.age < 0) return true;
      const k = h.age / LIFE;
      if (k >= 1) {
        this.scene.remove(h.sprite);
        h.sprite.material.dispose();
        return false;
      }
      h.sprite.position.x += h.vx * dt;
      h.sprite.position.z += h.vz * dt;
      h.sprite.position.y += 0.9 * dt;
      h.sprite.scale.setScalar(0.45 * Math.min(1, h.age * 6) * (1 - 0.3 * k));
      h.sprite.material.opacity = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      return true;
    });
  }

  // Show the décor the team has picked so far.
  private syncDecor(s: GameState) {
    const key = s.decor.join(',');
    if (key === this.decorKey) return;
    this.decorKey = key;
    const has = (d: DecorId) => s.decor.includes(d);
    for (const [id, g] of Object.entries(this.decor)) g.visible = has(id as DecorId);
    const L = this.world.looks;
    L.floor.map = has('hardwood') ? L.floorTex.walnut : L.floorTex.plain;
    L.rug.map = has('rug') ? L.rugTex.retro : L.rugTex.plain;
    L.walls.forEach((w, i) => (w.map = has('paneling') ? L.wallTex.wood[i] : L.wallTex.paper[i]));
    for (const mtl of [L.floor, L.rug, ...L.walls]) mtl.needsUpdate = true;
  }

  private setNight(night: boolean) {
    if (night === this.night) return;
    this.night = night;
    this.world.dayLights.forEach((l) => (l.visible = !night));
    this.world.nightLights.forEach((l) => (l.visible = night));
    this.world.ourLamps.forEach((l) => (l.intensity = night ? 1.5 : 6));
    const sky = new THREE.Color(night ? '#141a33' : '#bfe3ff');
    this.scene.background = sky;
    (this.scene.fog as THREE.Fog).color = sky;
  }

  private follow(s: GameState, me: string, dt: number) {
    const p = this.players.get(me);
    const fx = p ? p.x : m(ROOM.x0 + (ROOM.x1 - ROOM.x0) / 2);
    const fz = p ? p.z : m(ROOM.y0 + (ROOM.y1 - ROOM.y0) / 2);
    const lobby = s.phase === 'lobby' || s.phase === 'intro' || s.phase === 'review' || s.phase === 'won' || s.phase === 'closed';
    const tx = lobby ? m(420) : Math.max(4, Math.min(m(RIVAL.x1) - 4, fx));
    const tz = lobby ? m(230) : Math.max(3.5, Math.min(9, fz));
    const k = Math.min(1, dt * 3);
    this.target.x += (tx - this.target.x) * k;
    this.target.z += (tz - this.target.z) * k;
    // Portrait screens need the camera further back to see enough of the room.
    const aspect = this.camera.aspect;
    const dist = (lobby ? 1.5 : 1) * (aspect < 1 ? 1.75 : aspect < 1.4 ? 1.3 : 1);
    this.camera.position.set(this.target.x, 8.6 * dist, this.target.z + 7.6 * dist);
    this.camera.lookAt(this.target.x, 0.6, this.target.z + 0.3);
  }

  // ---------------------------------------------------------------- people

  private syncPlayers(s: GameState, me: string, t: number, dt: number) {
    for (const tr of this.players.values()) tr.seen = false;
    for (const p of Object.values(s.players)) {
      let tr = this.players.get(p.id);
      if (!tr) {
        const color = COLORS[p.color % COLORS.length];
        const look = { ...adultLook(p.look + p.color * 31, color), apron: '#ffffff' };
        const a = buildAdult(look);
        if (p.id === me) {
          const halo = new THREE.Mesh(
            new THREE.RingGeometry(0.32, 0.4, 32),
            new THREE.MeshBasicMaterial({ color: '#7cff6b', transparent: true, opacity: 0.85 }),
          );
          halo.rotation.x = -Math.PI / 2;
          halo.position.y = 0.02;
          a.root.add(halo);
        }
        this.scene.add(a.root);
        tr = { obj: a, seen: true, x: m(p.x), z: m(p.y), moving: 0, key: '', bendT: 0 };
        this.players.set(p.id, tr);
      }
      tr.seen = true;
      const tx = m(p.x);
      const tz = m(p.y);
      const dx = tx - tr.x;
      const dz = tz - tr.z;
      const k = Math.min(1, dt * 14);
      tr.x += dx * k;
      tr.z += dz * k;
      const speed = Math.hypot(dx, dz) / Math.max(dt, 0.001);
      tr.moving += (Math.min(1, speed / 2) - tr.moving) * Math.min(1, dt * 10);
      const a = tr.obj;
      a.root.position.set(tr.x, 0, tr.z);
      // Face whatever you're working on; otherwise face where you're going.
      const face = p.act ? { x: m(p.act.x) - tr.x, z: m(p.act.y) - tr.z } : { x: dx, z: dz };
      if (Math.hypot(face.x, face.z) > (p.act ? 0.05 : 0.004)) {
        const want = Math.atan2(face.x, face.z);
        let diff = want - a.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        a.root.rotation.y += diff * Math.min(1, dt * 12);
      }
      const mood: Expression = p.mini
        ? 'stressed'
        : p.holding?.kind === 'baby'
          ? 'stressed'
          : s.phase === 'heist'
            ? 'smug'
            : 'neutral';
      // A quick bend down whenever something is picked up or put down.
      const h = p.holding;
      const key = h ? (h.kind === 'baby' ? `b${h.id}` : h.kind === 'toy' ? `t${h.emoji}${h.second ?? ''}` : h.kind) : '';
      if (key !== tr.key) {
        if (!(h?.kind === 'baby' && tr.key.startsWith('b')) && s.phase !== 'heist') tr.bendT = 0.55;
        tr.key = key;
      }
      tr.bendT = Math.max(0, tr.bendT - dt);
      const bend = tr.bendT > 0 ? Math.sin((1 - tr.bendT / 0.55) * Math.PI) : 0;
      animateAdult(a, { moving: tr.moving, t, mood, pose: playerPose(s, p), bend });
      this.syncCarried(p, a);
    }
    for (const [id, tr] of this.players) {
      if (!tr.seen) {
        this.scene.remove(tr.obj.root);
        this.players.delete(id);
      }
    }
  }

  // Bottles and toys in a player's hands (babies are handled with the babies).
  private syncCarried(p: Player, a: Adult) {
    const h = p.holding;
    const key =
      h?.kind === 'bottle' ? 'bottle' : h?.kind === 'toy' ? `toy${h.emoji}${h.second ?? ''}` : p.stole ? `loot${p.stole}` : '';
    const current = this.carried.get(p.id);
    if (current && current.userData.key === key) return;
    if (current) {
      current.parent?.remove(current);
      this.carried.delete(p.id);
    }
    if (!key) return;
    let obj: THREE.Object3D;
    if (h?.kind === 'toy') {
      obj = new THREE.Group();
      obj.add(toyModel(h.emoji));
      if (h.second) {
        const two = toyModel(h.second);
        two.position.set(-0.12, 0.12, 0.04);
        obj.add(two);
      }
    } else obj = h?.kind === 'bottle' ? bottleModel() : lootModel();
    obj.userData.key = key;
    a.carry.add(obj);
    this.carried.set(p.id, obj);
  }

  private syncBabies(s: GameState, t: number, dt: number) {
    for (const tr of this.babies.values()) tr.seen = false;
    for (const b of s.babies) {
      const show =
        b.at === 'floor' || b.at === 'held' || b.at === 'crib' || b.at === 'table' || b.at === 'outside' || b.at === 'home';
      if (!show) continue;
      let tr = this.babies.get(b.id);
      if (!tr) {
        const obj = buildBaby(b.id * 31 + b.look * 7 + s.day * 101);
        this.scene.add(obj.root);
        tr = { obj, seen: true, x: m(b.x), z: m(b.y) };
        this.babies.set(b.id, tr);
      }
      tr.seen = true;
      const obj = tr.obj;
      let anchor: THREE.Object3D = this.scene;
      let pose: BabyPose = 'sit';
      const local = new THREE.Vector3();
      let rotY = 0;
      if (b.at === 'held' && b.heldBy && this.players.get(b.heldBy)) {
        anchor = this.players.get(b.heldBy)!.obj.hold;
        const k = s.players[b.heldBy]?.act?.kind;
        pose = k === 'feed' ? 'cradle' : k === 'pat' ? 'shoulder' : 'held';
        local.set(0, -0.25, 0);
      } else if (b.at === 'outside' || b.at === 'home') {
        const parent = s.parents.find(
          (q) =>
            q.babyId === b.id &&
            (b.at === 'outside' ? q.kind === 'drop' && q.state === 'queue' : q.kind === 'pick' && q.state === 'leaving'),
        );
        const pt = parent && this.parents.get(parent.id);
        if (!pt) {
          obj.root.visible = false;
          continue;
        }
        anchor = pt.obj.hold;
        pose = 'held';
        local.set(0, -0.25, 0);
      } else if (b.at === 'crib') {
        const c = CRIBS[b.crib];
        local.set(m(c.x) - 0.2, 0.42, m(c.y) - 0.15);
        pose = b.asleep || b.cry < 0.3 ? 'lie' : 'sit';
        if (pose === 'sit') local.set(m(c.x), 0.5, m(c.y));
        rotY = Math.PI / 2;
      } else if (b.at === 'table') {
        const tb = TABLES[b.table];
        local.set(m(tb.x) - 0.25, 0.92, m(tb.y) - 0.2);
        pose = Object.values(s.players).some((p) => p.act?.kind === 'change' && Math.hypot(p.act.x - tb.x, p.act.y - tb.y) < 40)
          ? 'change'
          : 'lie';
        rotY = Math.PI / 2;
      } else {
        const tx = m(b.x);
        const tz = m(b.y);
        const dx = tx - tr.x;
        const dz = tz - tr.z;
        tr.x += dx * Math.min(1, dt * 8);
        tr.z += dz * Math.min(1, dt * 8);
        local.set(tr.x, 0, tr.z);
        const moving = Math.hypot(dx, dz) > 0.002;
        pose = moving && b.cry < 0.5 ? 'crawl' : 'sit';
        rotY = moving ? Math.atan2(dx, dz) : obj.root.rotation.y;
        if (!moving && Math.abs(obj.root.rotation.y) > 0) rotY = obj.root.rotation.y * (1 - dt) + 0.3 * dt;
        const feeder = Object.values(s.players).find(
          (p) =>
            (p.act?.kind === 'feed' || p.act?.kind === 'pat' || p.act?.kind === 'rock') &&
            Math.hypot(p.act.x - b.x, p.act.y - b.y) < 4,
        );
        if (feeder) {
          if (feeder.act?.kind === 'feed') pose = 'fed';
          rotY = Math.atan2(m(feeder.x) - tr.x, m(feeder.y) - tr.z);
        }
      }
      if (obj.root.parent !== anchor) anchor.add(obj.root);
      obj.root.visible = true;
      obj.root.position.copy(local);
      if (anchor === this.scene) obj.root.rotation.set(0, rotY, 0);
      else obj.root.rotation.set(0, 0, 0);
      if (anchor !== this.scene) {
        tr.x = m(b.x);
        tr.z = m(b.y);
      }
      animateBaby(obj, pose, t, b.cry, b.asleep, isDirty(b) && b.dirtySince >= 0 && s.t - b.dirtySince > 6, b.id);
    }
    for (const [id, tr] of this.babies) {
      if (!tr.seen) {
        tr.obj.root.parent?.remove(tr.obj.root);
        this.babies.delete(id);
      }
    }
  }

  private syncParents(s: GameState, t: number, dt: number) {
    for (const tr of this.parents.values()) tr.seen = false;
    for (const q of s.parents) {
      if (q.state === 'waiting' || q.state === 'done') continue;
      let tr = this.parents.get(q.id);
      if (!tr) {
        const a = buildAdult(adultLook(q.look * 13 + q.id));
        this.scene.add(a.root);
        tr = { obj: a, seen: true, x: m(q.x), z: m(q.y) };
        this.parents.set(q.id, tr);
      }
      tr.seen = true;
      const tx = m(q.x);
      const dx = tx - tr.x;
      tr.x += dx * Math.min(1, dt * 8);
      tr.z = m(q.y);
      const a = tr.obj;
      a.root.position.set(tr.x, 0, tr.z);
      const moving = Math.abs(dx) > 0.01 ? 1 : 0;
      a.root.rotation.y = moving ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : Math.PI;
      const holding = (q.kind === 'drop' && q.state === 'queue') || (q.kind === 'pick' && q.state === 'leaving');
      const mood: Expression =
        q.state === 'leaving' ? 'neutral' : q.patience < 0.35 ? 'angry' : q.patience < 0.7 ? 'stressed' : 'neutral';
      animateAdult(a, { moving, t: t + q.id, mood, pose: holding ? 'hold' : 'walk' });
    }
    for (const [id, tr] of this.parents) {
      if (!tr.seen) {
        this.scene.remove(tr.obj.root);
        this.parents.delete(id);
      }
    }
  }

  // ---------------------------------------------------------------- clutter

  private syncClutter(s: GameState, t: number) {
    for (const tr of this.messes.values()) tr.seen = false;
    for (const mess of s.messes) {
      let tr = this.messes.get(mess.id);
      if (!tr) {
        const obj = messModel(mess.kind, mess.id);
        obj.position.set(m(mess.x), 0.012, m(mess.y));
        this.scene.add(obj);
        tr = { obj, seen: true, x: 0, z: 0 };
        this.messes.set(mess.id, tr);
      }
      tr.seen = true;
      tr.obj.scale.setScalar(1 - mess.p * 0.6);
    }
    for (const [id, tr] of this.messes) {
      if (!tr.seen) {
        this.scene.remove(tr.obj);
        this.messes.delete(id);
      }
    }
    for (const tr of this.things.values()) tr.seen = false;
    for (const th of s.things) {
      let tr = this.things.get(th.id);
      if (!tr) {
        const obj = th.kind === 'bottle' ? bottleModel() : toyModel(th.emoji);
        obj.position.set(m(th.x), 0, m(th.y));
        obj.rotation.y = (th.id * 1.3) % 6;
        if (th.kind === 'bottle') obj.rotation.z = Math.PI / 2;
        this.scene.add(obj);
        tr = { obj, seen: true, x: 0, z: 0 };
        this.things.set(th.id, tr);
      }
      tr.seen = true;
    }
    for (const [id, tr] of this.things) {
      if (!tr.seen) {
        this.scene.remove(tr.obj);
        this.things.delete(id);
      }
    }
    void t;
  }

  private syncProps(s: GameState, t: number) {
    const w = this.world;
    w.phoneHandset.position.y = s.phone.ringing ? Math.abs(Math.sin(t * 30)) * 0.03 : 0;
    w.phoneHandset.rotation.z = s.phone.ringing ? Math.sin(t * 40) * 0.08 : 0;
    w.mobiles.forEach((mb, i) => (mb.rotation.y = t * 0.6 + i));
    this.crate.visible = s.phase === 'day' && s.crate.present;
    this.crate.rotation.z = s.crate.present ? Math.sin(t * 20) * 0.01 * Math.min(1, s.crate.age / 20) : 0;
    this.roomba.visible = !!s.roomba && s.phase === 'day';
    if (s.roomba) {
      this.roomba.position.set(m(s.roomba.x), 0, m(s.roomba.y));
      this.roomba.rotation.y = t;
    }
    (w.stoveGlow.material as THREE.MeshStandardMaterial).emissiveIntensity = Object.values(s.players).some(
      (p) => p.mini?.kind === 'bottle',
    )
      ? 1.5 + Math.sin(t * 10) * 0.3
      : 0.2;
    const open = s.phase === 'heist' && s.windowBroken;
    w.rivalWindowGlass.visible = !(open && s.entry === 'side');
    w.shards.visible = open && s.entry === 'side';
    w.frontGlass.visible = !(open && s.entry === 'front');
    w.frontShards.visible = open && s.entry === 'front';
    const doorOpen = open && (s.entry === 'lock' || s.entry === 'guard');
    w.rivalDoor.rotation.y += ((doorOpen ? -1.7 : 0) - w.rivalDoor.rotation.y) * 0.1;
    // The guard blocks the door until someone bribes him, then steps aside to admire his new toy.
    const g = this.guard;
    g.root.visible = s.phase === 'heist' && s.entry === 'guard';
    if (g.root.visible) {
      const want = m(GUARD.x) + (s.windowBroken ? 1.3 : 0);
      const moving = Math.abs(want - this.guardX) > 0.02 ? 1 : 0;
      this.guardX += (want - this.guardX) * 0.06;
      g.root.position.set(this.guardX, 0, m(GUARD.y));
      g.root.rotation.y = moving ? Math.PI / 2 : 0;
      animateAdult(g, { moving, t, mood: s.windowBroken ? 'happy' : 'neutral', pose: s.windowBroken ? 'carry' : 'walk' });
      if (!s.windowBroken) {
        g.armL.rotation.set(-0.3, 0, 0.9);
        g.armR.rotation.set(-0.3, 0, -0.9);
        g.elbowL.rotation.x = -1.6;
        g.elbowR.rotation.x = -1.6; // arms crossed-ish
      }
    } else this.guardX = m(GUARD.x);
    const wf = w.waterfall.material as THREE.MeshStandardMaterial;
    wf.emissiveIntensity = 0.25 + Math.sin(t * 6) * 0.1;
    const pos = w.sparkles.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) + 0.004;
      if (y > 3.2) y = 0.4;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  }

  private syncRival(s: GameState, t: number, heist: boolean) {
    this.rivalStaff.forEach((a, i) => {
      a.root.visible = !heist;
      animateAdult(a, { moving: 0, t: t + i, mood: 'smug', pose: 'walk' });
      a.armR.rotation.set(-0.3 + Math.sin(t * 2 + i) * 0.2, 0, -0.5);
    });
    this.rivalBabies.forEach((b, i) => {
      b.root.visible = !heist;
      animateBaby(b, 'sit', t, 0, false, false, i + 50);
    });
    // Golden pedestals with the loot, only at night.
    while (this.pedestals.length < s.pedestals.length) {
      const g = new THREE.Group();
      const gold = mat('#d4af37', 0.25, { metalness: 0.8 });
      part(cyl, gold, 0.28, 0.9, 0.28, 0, 0.45, 0, g);
      part(cyl, gold, 0.36, 0.06, 0.36, 0, 0.92, 0, g);
      const glow = new THREE.PointLight('#fff1a8', 2.5, 2.5, 2);
      glow.position.y = 1.4;
      g.add(glow);
      const loot = lootModel();
      loot.position.y = 1.1;
      loot.name = 'loot';
      g.add(loot);
      this.scene.add(g);
      this.pedestals.push(g);
    }
    this.pedestals.forEach((g, i) => {
      const ped = s.pedestals[i];
      g.visible = heist && !!ped;
      if (!ped) return;
      g.position.set(m(ped.x), 0, m(ped.y));
      const loot = g.getObjectByName('loot')!;
      loot.visible = !ped.takenBy;
      loot.rotation.y = t * 1.5 + i;
      loot.position.y = 1.15 + Math.sin(t * 2 + i) * 0.05;
    });
  }

  // ---------------------------------------------------------------- labels

  private putLabels(s: GameState, me: string, t: number) {
    const L = this.labels;
    const cam = this.camera;
    const at = (x: number, y: number, z: number) => this.tmp.set(x, y, z);
    const day = s.phase === 'day';

    for (const p of Object.values(s.players)) {
      const tr = this.players.get(p.id);
      if (!tr) continue;
      const color = COLORS[p.color % COLORS.length];
      const status = p.mini ? (p.mini.kind === 'bottle' ? ' 🔥' : ' 🤫') : p.stole ? ` ${ITEMS[p.stole].emoji}` : '';
      L.put(
        `pn${p.id}`,
        at(tr.x, 2.15, tr.z),
        cam,
        `<span style="background:${color}">${esc(p.name)}${status}</span>`,
        `lbl name${p.id === me ? ' me' : ''}`,
      );
      if (p.act) {
        L.put(
          `pa${p.id}`,
          at(m(p.act.x), 1.3, m(p.act.y)),
          cam,
          ring(p.act.p, p.act.waiting ? '#ff9800' : color, p.act.waiting),
          'lbl ring',
          50,
        );
      }
    }

    if (day) {
      for (const b of s.babies) {
        const tr = this.babies.get(b.id);
        if (!tr || !tr.obj.root.visible || b.at === 'outside' || b.at === 'home') continue;
        tr.obj.head.getWorldPosition(this.tmp);
        this.tmp.y += 0.32;
        const icons: string[] = [];
        if (isHungry(b)) icons.push('🍼');
        if (isDirty(b)) icons.push(b.blowout ? '💥' : '💩');
        if (isTired(b)) icons.push('🥱');
        if (b.asleep) icons.push('💤');
        const cry =
          b.cry > 0.3 && !b.asleep ? `<b class="waah" style="font-size:${(11 + b.cry * 9).toFixed(0)}px">WAAH!</b>` : '';
        const urgent = icons.length && b.hungrySince >= 0 && s.t - b.hungrySince > 20 ? ' urgent' : '';
        const html = `${cry}${icons.length ? `<span class="needs${urgent}">${icons.join('')}</span>` : ''}<span class="bname">${esc(b.name)}</span>`;
        L.put(`b${b.id}`, this.tmp, cam, html, 'lbl baby');
      }
    }

    const line = lineParents(s);
    for (const q of s.parents) {
      const tr = this.parents.get(q.id);
      if (!tr) continue;
      const parts: string[] = [];
      const b = s.babies.find((x) => x.id === q.babyId);
      if (q.bubble && s.t < q.bubbleUntil)
        parts.push(`<div class="bubble${q.state === 'leaving' ? ' bad' : ''}">${esc(q.bubble)}</div>`);
      else if (q.state === 'waitBaby') parts.push(`<div class="bubble want">Where's ${esc(b?.name ?? 'my baby')}?!</div>`);
      else if (q.state === 'queue' && line.indexOf(q) < 2)
        parts.push(`<div class="bubble want">Take ${esc(b?.name ?? 'my baby')}!</div>`);
      if (q.state !== 'leaving') {
        const c = q.patience > 0.6 ? '#4caf50' : q.patience > 0.3 ? '#ffb300' : '#e53935';
        parts.push(`<div class="pbar"><i style="width:${Math.round(q.patience * 100)}%;background:${c}"></i></div>`);
      }
      if (parts.length) L.put(`q${q.id}`, at(tr.x, 2.2, tr.z), cam, parts.join(''), 'lbl parent');
    }

    if (day) {
      if (s.phone.ringing) {
        const size = Math.min(26, 13 + s.phone.age * 0.6);
        L.put(
          'ring',
          at(m(PHONE.x), 1.3, m(PHONE.y)),
          cam,
          `<b style="font-size:${size.toFixed(0)}px">☎️ RING!</b>`,
          `lbl alert${Math.floor(t * 6) % 2 ? ' blink' : ''}`,
        );
      }
      L.put('st-bottle', at(m(BOTTLE.x), 1.25, m(BOTTLE.y)), cam, `🍼 ${s.formula} formula`, 'lbl station');
      L.put('st-table', at(m(TABLES[0].x + 37), 1.3, m(TABLES[0].y)), cam, `🧷 ${s.diapers} diapers`, 'lbl station');
      L.put('st-desk', at(m(DESK.x), 1.4, m(DESK.y) + 0.2), cam, 'Front desk', 'lbl station');
      if (s.crate.present)
        L.put(
          'crate',
          at(m(CRATE.x), 1.1, m(CRATE.y)),
          cam,
          Object.keys(s.players).length > 1 && !level(s.items, 'truck')
            ? '📦 Delivery! Needs 2 people'
            : '📦 Delivery! Unpack it',
          'lbl alert',
        );
      if (s.taunt) {
        const staff = this.rivalStaff[2];
        L.put(
          'taunt',
          at(staff.root.position.x, 2.4, staff.root.position.z),
          cam,
          `<div class="bubble rival">${esc(s.taunt.text)}</div>`,
          'lbl parent',
        );
      }
    }
    if (s.phase === 'heist') {
      if (!s.windowBroken) {
        const spot = entrySpot(s);
        const text = {
          side: '🪟 Break in here!',
          front: '🪟 Smash this window!',
          lock: '🔐 Pick the lock',
          guard: '💂 Bring me a toy for my kid',
        }[s.entry];
        const cls = s.entry === 'guard' ? 'lbl parent' : 'lbl alert';
        const html = s.entry === 'guard' ? `<div class="bubble">${text}</div>` : text;
        L.put('win', at(m(spot.x), s.entry === 'guard' ? 2.3 : 1.8, m(spot.y)), cam, html, cls);
      }
      const mine = s.players[me];
      // Only the pedestal you're standing at explains itself.
      let nearest = -1;
      let nd = 70;
      s.pedestals.forEach((ped, i) => {
        const d = mine && !mine.stole && !ped.takenBy ? Math.hypot(mine.x - ped.x, mine.y - ped.y) : Infinity;
        if (d < nd) {
          nd = d;
          nearest = i;
        }
      });
      s.pedestals.forEach((ped, i) => {
        if (ped.takenBy) return;
        const it = ITEMS[ped.item];
        const lvl = level(s.items, ped.item);
        // Walk up to a pedestal to read what the item does before you take it.
        const close = i === nearest;
        L.put(
          `ped${i}`,
          at(m(ped.x), 1.6, m(ped.y)),
          cam,
          `<span class="loot-name">${it.emoji} ${esc(it.name)}${lvl ? ` <small>Lv ${lvl}→${lvl + 1}</small>` : ''}</span>` +
            (close ? `<span class="loot-desc">${esc(it.desc)}</span>` : ''),
          close ? 'lbl loot near' : 'lbl loot',
        );
      });
    }
  }
}

// ---------------------------------------------------------------- small models

function messModel(kind: number, id: number): THREE.Object3D {
  const g = new THREE.Group();
  const r = rng(id);
  const color = MESS_COLORS[kind % MESS_COLORS.length];
  const shine = new THREE.MeshStandardMaterial({ color, roughness: 0.15, metalness: 0.05, transparent: true, opacity: 0.92 });
  for (let i = 0; i < 4; i++) {
    const d = new THREE.Mesh(disc, shine);
    d.rotation.x = -Math.PI / 2;
    d.scale.set(0.12 + r() * 0.12, 0.08 + r() * 0.12, 1);
    d.position.set((r() - 0.5) * 0.25, i * 0.001, (r() - 0.5) * 0.2);
    d.receiveShadow = true;
    g.add(d);
  }
  if (kind === 0) {
    const brown = mat('#6b3f1d', 0.4);
    for (let i = 0; i < 3; i++) part(sph, brown, 0.07 - i * 0.018, 0.035, 0.07 - i * 0.018, 0, 0.02 + i * 0.04, 0, g);
  }
  return g;
}

function bottleModel(): THREE.Object3D {
  const g = new THREE.Group();
  part(cyl, mat('#f5fbff', 0.15, { transparent: true, opacity: 0.85 }), 0.045, 0.16, 0.045, 0, 0.08, 0, g);
  part(cyl, mat('#fffde7', 0.6), 0.04, 0.1, 0.04, 0, 0.06, 0, g);
  part(cyl, mat('#64b5f6', 0.5), 0.048, 0.03, 0.048, 0, 0.17, 0, g);
  part(sph, mat('#ffcc80', 0.5), 0.025, 0.04, 0.025, 0, 0.2, 0, g);
  return g;
}

const TOY_COLORS = ['#e53935', '#1e88e5', '#fdd835', '#43a047', '#8e24aa', '#fb8c00'];
function toyModel(emoji: string): THREE.Object3D {
  const g = new THREE.Group();
  const code = [...emoji].reduce((a, c) => a + c.codePointAt(0)!, 0);
  const color = mat(TOY_COLORS[code % TOY_COLORS.length], 0.5);
  const kind = code % 5;
  if (kind === 0) {
    // Building blocks.
    cube(color, 0.14, 0.14, 0.14, 0, 0.07, 0, g);
    cube(mat(TOY_COLORS[(code + 2) % 6], 0.5), 0.12, 0.12, 0.12, 0.05, 0.2, 0.02, g).rotation.y = 0.5;
  } else if (kind === 1) {
    part(sph, color, 0.09, 0.09, 0.09, 0, 0.09, 0, g); // ball
  } else if (kind === 2) {
    // Rubber duck.
    const y = mat('#ffd54f', 0.4);
    part(sph, y, 0.09, 0.07, 0.11, 0, 0.07, 0, g);
    part(sph, y, 0.055, 0.055, 0.055, 0, 0.16, 0.05, g);
    part(sph, mat('#ff7043', 0.4), 0.025, 0.012, 0.03, 0, 0.15, 0.1, g);
  } else if (kind === 3) {
    // Teddy bear.
    const fur = mat('#a1887f', 0.95);
    part(sph, fur, 0.09, 0.1, 0.08, 0, 0.1, 0, g);
    part(sph, fur, 0.07, 0.07, 0.07, 0, 0.24, 0, g);
    for (const s of [-1, 1]) part(sph, fur, 0.03, 0.03, 0.02, s * 0.05, 0.3, 0, g);
  } else {
    // Toy train car.
    cube(color, 0.22, 0.1, 0.12, 0, 0.08, 0, g);
    for (const x of [-0.07, 0.07])
      for (const z of [-0.065, 0.065])
        part(cyl, mat('#212121', 0.6), 0.035, 0.02, 0.035, x, 0.035, z, g).rotation.x = Math.PI / 2;
  }
  return g;
}

function lootModel(): THREE.Object3D {
  const g = new THREE.Group();
  cube(mat('#ffd54f', 0.2, { metalness: 0.6, emissive: '#ffb300', emissiveIntensity: 0.3 }), 0.24, 0.18, 0.18, 0, 0.09, 0, g);
  cube(mat('#e53935', 0.5), 0.26, 0.04, 0.05, 0, 0.18, 0, g);
  return g;
}

// Which animation a staff member plays right now.
function playerPose(s: GameState, p: Player): AdultPose {
  const k = p.act?.kind;
  const held = p.holding?.kind === 'baby';
  if (p.mini?.kind === 'lock') return 'crouch';
  if (p.mini?.kind === 'crib') return 'rock';
  if (k === 'phone') return 'phone';
  if (k === 'mop') return 'mop';
  if (k === 'crate') return 'crate';
  if (k === 'window') return 'smash';
  if (k === 'change') return 'change';
  if (k === 'feed') return 'feed';
  if (k === 'rock') return held ? 'rock' : 'crouch';
  if (k === 'pat') return held ? 'pat' : 'crouch';
  if (held) return 'hold';
  if (p.holding || p.stole) return 'carry';
  void s;
  return 'walk';
}
