// Advanced mode's Titans: a giant sea or desert beast that climbs into the city to fight the monsters.
// The host runs `TitanBrain`; everyone (friends too) draws it with `TitanModel`.
import * as THREE from 'three';

export interface TitanKind { id: string; name: string; shell: string; dark: string; glow: string; tail: boolean; arrive: string }
export const TITANS: Record<string, TitanKind> = {
  bay: { id: 'claw', name: 'KING CLAW', shell: '#e8452a', dark: '#8f1f16', glow: '#ffe066', tail: false, arrive: '🦀 KING CLAW CRAWLS OUT OF THE SEA!' },
  mesa: { id: 'sting', name: 'DUNE STINGER', shell: '#c98a2e', dark: '#6b3f14', glow: '#a6ff4a', tail: true, arrive: '🦂 THE DUNE STINGER DIGS ITSELF OUT!' },
  neon: { id: 'void', name: 'VOID CRAWLER', shell: '#5a35c8', dark: '#20104f', glow: '#3af0ff', tail: true, arrive: '👾 THE VOID CRAWLER DROPS FROM SPACE!' },
};

export const TITAN_STATES = ['rise', 'walk', 'windup', 'slam', 'aim', 'charge', 'spit', 'dizzy', 'dead'] as const;
export type TitanState = typeof TITAN_STATES[number];
/** How far the claw slam reaches, and how wide the beast is. */
export const SLAM_R = 17, TITAN_R = 7, TITAN_H = 17;

export class TitanModel {
  root = new THREE.Group();
  private legs: THREE.Group[] = [];
  private claws: THREE.Group[] = [];
  private pincers: THREE.Object3D[] = [];
  private tail: THREE.Group[] = [];
  private mats: THREE.MeshStandardMaterial[] = [];
  private own: { dispose(): void }[] = [];
  private warn: THREE.Mesh;
  private lane: THREE.Mesh;
  private stars = new THREE.Group();

  constructor(private scene: THREE.Scene, k: TitanKind) {
    const std = (color: string) => { const m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, flatShading: true }); this.mats.push(m); this.own.push(m); return m; };
    const shell = std(k.shell), dark = std(k.dark);
    const glow = new THREE.MeshBasicMaterial({ color: k.glow }), black = new THREE.MeshBasicMaterial({ color: '#111' });
    this.own.push(glow, black);
    const add = (to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      this.own.push(g);
      to.add(o);
      return o;
    };
    // body: a wide shell with spikes and glowing cracks
    const body = add(this.root, new THREE.DodecahedronGeometry(6, 1), shell, 0, 8, 0);
    body.scale.set(1.25, 0.72, 1);
    const belly = add(this.root, new THREE.DodecahedronGeometry(5, 1), dark, 0, 6, 0.6);
    belly.scale.set(1.25, 0.6, 1);
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 2.4;
      add(this.root, new THREE.ConeGeometry(0.8, 2.8, 5), i % 2 ? glow : dark, Math.sin(a) * 5.2, 12.2 - Math.abs(a) * 1.4, -1.5).rotation.z = -a * 0.6;
    }
    // eyes on stalks and a big toothy mouth
    for (const s of [-1, 1]) {
      add(this.root, new THREE.CylinderGeometry(0.35, 0.5, 3.4, 6), shell, s * 2, 13, 4).rotation.x = 0.25;
      add(this.root, new THREE.SphereGeometry(1.15, 10, 8), glow, s * 2, 15, 4.5);
      add(this.root, new THREE.SphereGeometry(0.55, 8, 6), black, s * 1.9, 15.1, 5.4);
    }
    add(this.root, new THREE.BoxGeometry(5, 1.4, 0.6), black, 0, 7.4, 6);
    for (let i = -2; i <= 2; i++) add(this.root, new THREE.ConeGeometry(0.4, 1.1, 4), glow, i * 0.95, 7.7, 6.4).rotation.x = Math.PI;
    // eight legs
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      g.position.set(s * 5.4, 7, 2.6 - i * 2.3);
      g.rotation.y = s * (i - 1.5) * 0.28;
      add(g, new THREE.BoxGeometry(6, 1.2, 1.3), shell, s * 2.6, 1, 0).rotation.z = s * 0.35;
      add(g, new THREE.ConeGeometry(0.9, 9.5, 5), dark, s * 5.6, -2.6, 0).rotation.x = Math.PI;
      this.root.add(g);
      this.legs.push(g);
    }
    // two huge claws
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(s * 6, 8.5, 3.5);
      add(g, new THREE.BoxGeometry(2, 2, 6), dark, s * 1.4, 0, 2.6);
      const fist = add(g, new THREE.DodecahedronGeometry(2.9, 0), shell, s * 1.6, 0.4, 7);
      fist.scale.set(1, 1.1, 1.2);
      add(g, new THREE.ConeGeometry(1.3, 6, 5), shell, s * 2.6, 0.4, 11).rotation.x = Math.PI / 2;
      const p = new THREE.Group();
      p.position.set(s * 0.6, 0.4, 8.6);
      add(p, new THREE.ConeGeometry(1, 5, 5), glow, 0, 0, 2.4).rotation.x = Math.PI / 2;
      g.add(p);
      this.pincers.push(p);
      this.root.add(g);
      this.claws.push(g);
    }
    if (k.tail) {
      let at: THREE.Object3D = this.root;
      for (let i = 0; i < 6; i++) {
        const g = new THREE.Group();
        g.position.set(0, i ? 2.7 : 9, i ? 0 : -5);
        add(g, new THREE.DodecahedronGeometry(1.9 - i * 0.17, 0), i % 2 ? dark : shell, 0, 1.2, 0);
        if (i === 5) add(g, new THREE.ConeGeometry(1, 4, 6), glow, 0, 3.6, 0);
        at.add(g);
        this.tail.push(g);
        at = g;
      }
    }
    // red rings and lanes on the ground show where the next hit lands
    const red = () => { const m = new THREE.MeshBasicMaterial({ color: '#ff2a2a', transparent: true, opacity: 0.3, depthWrite: false }); this.own.push(m); return m; };
    this.warn = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), red());
    this.lane = new THREE.Mesh(new THREE.PlaneGeometry(TITAN_R * 2, 90).rotateX(-Math.PI / 2).translate(0, 0, 45), red());
    this.own.push(this.warn.geometry, this.lane.geometry);
    scene.add(this.warn, this.lane, this.root);
    const starGeo = new THREE.OctahedronGeometry(1);
    this.own.push(starGeo);
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Mesh(starGeo, glow);
      s.position.set(Math.cos(i * 1.257) * 5, 0, Math.sin(i * 1.257) * 5);
      this.stars.add(s);
    }
    this.stars.position.y = 19;
    this.root.add(this.stars);
  }

  pose(t: TitanData, time: number) {
    const st = t.state;
    this.root.position.set(t.x, 0, t.z);
    this.root.rotation.set(0, t.ang, 0);
    if (st === 'rise') this.root.position.y = -20 * (1 - Math.min(1, t.t / 2)) ** 2;
    if (st === 'dead') {
      this.root.rotation.z = Math.min(Math.PI, t.t * 2.2);
      this.root.position.y = t.t < 2.5 ? Math.sin(Math.min(1, t.t / 1.4) * Math.PI) * 8 + Math.min(1, t.t) * 9 : 9 - (t.t - 2.5) * 9;
    }
    if (st === 'dizzy') this.root.rotation.z = Math.sin(time * 5) * 0.09;
    const quick = st === 'charge' ? 3 : 1;
    this.legs.forEach((l, i) => { l.rotation.z = Math.sin(t.walk * quick + i * 1.7) * (st === 'dead' ? 0.6 : 0.16); });
    const up = st === 'windup' ? Math.min(1, t.t / 0.8) : st === 'slam' ? Math.max(0, 1 - t.t / 0.14) : 0;
    this.claws.forEach((c, i) => {
      const s = i ? 1 : -1;
      c.rotation.x = -up * 1.9 + (st === 'slam' ? 0.35 : 0) + Math.sin(time * 1.7 + i) * 0.06;
      c.rotation.y = st === 'charge' ? s * 0.5 : st === 'dizzy' ? s * 0.8 : -s * 0.15;
    });
    this.pincers.forEach((p, i) => { p.rotation.y = (i ? -1 : 1) * (0.35 + Math.sin(time * 6 + i) * 0.2); });
    this.tail.forEach((g, i) => { g.rotation.x = (st === 'spit' ? 0.12 : -0.05) + i * 0.13; g.rotation.z = Math.sin(time * 1.6 + i * 0.5) * 0.09; });
    this.stars.visible = st === 'dizzy';
    this.stars.rotation.y = time * 3;
    const angry = t.hp < t.max * 0.5 && st !== 'dead';
    for (const m of this.mats) m.emissive.setRGB(t.flash > 0 ? 0.7 : angry ? 0.16 + Math.sin(time * 7) * 0.1 : 0, t.flash > 0 ? 0.7 : 0, t.flash > 0 ? 0.7 : 0);
    this.warn.visible = st === 'windup';
    this.warn.position.set(t.x, 0.35, t.z);
    this.warn.scale.setScalar(SLAM_R);
    this.lane.visible = st === 'aim';
    this.lane.position.set(t.x, 0.35, t.z);
    this.lane.rotation.y = t.ang;
    const op = 0.22 + Math.abs(Math.sin(time * 9)) * 0.25;
    (this.warn.material as THREE.MeshBasicMaterial).opacity = op;
    (this.lane.material as THREE.MeshBasicMaterial).opacity = op;
  }

  dispose() {
    this.scene.remove(this.root, this.warn, this.lane);
    for (const o of this.own) o.dispose();
  }
}

export interface TitanData { x: number; z: number; ang: number; hp: number; max: number; state: TitanState; t: number; walk: number; flash: number }

/** What the beast needs to know about, and can do to, the city. */
export interface TitanWorld {
  target(x: number, z: number): { x: number; z: number; radius: number } | null;
  /** Everything within r of (x, z) gets hit; returns true if a tall building was in the way. */
  smash(x: number, z: number, r: number, dmg: number, push: number): boolean;
  spit(x: number, z: number, tx: number, tz: number): void;
  sound(s: 'warn' | 'slam' | 'stomp' | 'roar' | 'missile'): void;
  shake(x: number, z: number, amt: number): void;
  ring(x: number, z: number, r: number, color: string): void;
  limit: number;
}

/** The beast's own thinking (host only). */
export class TitanBrain {
  private cd = 2;
  private last = '';
  private shots = 0;
  private wall = false;
  constructor(private w: TitanWorld) {}

  private go(t: TitanData, s: TitanState) { t.state = s; t.t = 0; }

  dizzy(t: TitanData) {
    if (t.state !== 'dead' && t.state !== 'rise') this.go(t, 'dizzy');
  }

  step(t: TitanData, dt: number) {
    const w = this.w, before = t.t;
    t.t += dt;
    t.flash -= dt;
    const hit = (at: number) => before < at && t.t >= at;
    const angry = t.hp < t.max * 0.5 ? 1.35 : 1;
    if (t.state === 'dead') return;
    if (t.state === 'rise') {
      if (hit(0.2)) w.shake(t.x, t.z, 2);
      if (t.t > 2.2) { w.sound('roar'); this.go(t, 'walk'); }
      return;
    }
    if (t.state === 'dizzy') { if (t.t > 3) { this.cd = 0.8; this.go(t, 'walk'); } return; }
    const m = w.target(t.x, t.z);
    if (!m) { this.go(t, 'walk'); return; }
    const dx = m.x - t.x, dz = m.z - t.z, d = Math.hypot(dx, dz) || 1;
    const face = (k: number) => {
      let a = Math.atan2(dx, dz) - t.ang;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      t.ang += a * Math.min(1, dt * k);
    };
    if (t.state === 'walk') {
      face(3);
      this.cd -= dt * angry;
      const near = d < SLAM_R * 0.75 + m.radius * 0.5;
      if (!near) {
        const sp = 9 * angry * dt, step = Math.floor(t.walk / Math.PI);
        t.x += (dx / d) * sp; t.z += (dz / d) * sp;
        t.walk += dt * 6 * angry;
        w.smash(t.x, t.z, TITAN_R * 0.8, 160 * dt, 0);
        if (Math.floor(t.walk / Math.PI) !== step) { w.sound('stomp'); w.shake(t.x, t.z, 0.25); }
      }
      if (this.cd <= 0) {
        w.sound('warn');
        if (near && this.last !== 'slam2') { this.last = this.last === 'slam' ? 'slam2' : 'slam'; this.go(t, 'windup'); }
        else if (this.last !== 'charge') { this.last = 'charge'; this.go(t, 'aim'); }
        else { this.last = 'spit'; this.shots = angry > 1 ? 6 : 4; this.go(t, 'spit'); }
      }
    } else if (t.state === 'windup') {
      if (t.t > 0.95 / angry) {
        w.smash(t.x, t.z, SLAM_R, 26, 9);
        w.sound('slam'); w.shake(t.x, t.z, 1.6); w.ring(t.x, t.z, SLAM_R * 1.3, '#ffb050');
        this.go(t, 'slam');
      }
    } else if (t.state === 'slam') {
      if (t.t > 0.7) { this.cd = 1.8; this.go(t, 'walk'); }
    } else if (t.state === 'aim') {
      if (t.t < 0.7) face(6);
      if (t.t > 1.1) { w.sound('roar'); this.wall = false; this.go(t, 'charge'); }
    } else if (t.state === 'charge') {
      const sp = 62 * dt;
      t.x += Math.sin(t.ang) * sp; t.z += Math.cos(t.ang) * sp;
      t.walk += dt * 8;
      if (w.smash(t.x + Math.sin(t.ang) * 3, t.z + Math.cos(t.ang) * 3, TITAN_R, 34 * dt * 8, 16 * dt * 5)) this.wall = true;
      w.shake(t.x, t.z, 0.4);
      const edge = Math.abs(t.x) > w.limit || Math.abs(t.z) > w.limit;
      t.x = Math.max(-w.limit, Math.min(w.limit, t.x)); t.z = Math.max(-w.limit, Math.min(w.limit, t.z));
      if (t.t > 1.35 || edge) {
        this.cd = 1.5;
        // running into a big building knocks it silly: the best time to hit it
        this.go(t, this.wall || edge ? 'dizzy' : 'walk');
      }
    } else if (t.state === 'spit') {
      face(5);
      if (t.t > 0.35 / angry) {
        t.t = 0;
        const a = Math.random() * 6.28, r = Math.random() * 9;
        w.spit(t.x, t.z, m.x + Math.cos(a) * r, m.z + Math.sin(a) * r);
        w.sound('missile');
        if (--this.shots <= 0) { this.cd = 2; this.go(t, 'walk'); }
      }
    }
  }
}
