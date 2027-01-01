// Home base: your ship, the trader's table, and the menus' backdrop. Also where the story is told.
import * as THREE from 'three';
import { makeHunter } from './cast';
import { Pip, Slug } from './creatures';
import type { LootId } from './data';
import { Eyes, Mist, Storm, watcherBody } from './dread';
import { disposeScene, Fx, glow } from './fx';
import type { Ctx, Mode } from './hunt';
import { add, box, cyl, makePlanet, makePlayerShip, mat, neon, Rig, type Look } from './models';
import { bakeScenery, landHeight, landMat, lights, makeProp, sky, Specks, type Theme } from './places';
import { pipIsFree } from './save';
import { noise3 } from './surfaces';
import { Gem, makeLoot } from './treasure';

const DUSK: Theme = { floor: '#b98a5c', floor2: '#96683f', wall: '#6a4a3e', accent: '#ffb45c', skyTop: '#080914', skyLow: '#5c2420', fog: '#281716', fogNear: 7, fogFar: 46, sun: '#aebcec', sunPower: 1.1, ambient: '#5a6296', ambientLow: '#4a2c24', ambientPower: 1, props: ['deadtree', 'spire', 'rock'], propColor: '#5c4036', specks: '#ffdca8', speckRise: 0.08 };
const TRADER: Look = { kind: 'human', scale: 0.92, main: '#7a2f4a', dark: '#3a2430', trim: '#d8a63a', skin: '#5a9a8a', eye: '#ffd21a', hood: '#8a3a56' };

export type View = 'title' | 'home' | 'sell' | 'shop' | 'map';
/** Where the camera stands and what it looks at. */
const VIEWS: Record<View, [number[], number[]]> = {
  title: [[-2.0, 1.25, 4.6], [-1.25, 1.3, 0]],
  home: [[-1.1, 1.35, 5.2], [0.1, 1.35, 0]],
  sell: [[2.3, 1.75, 3.9], [2.65, 1.2, 0]],
  shop: [[-0.3, 1.3, 3.1], [0, 1.08, 0]],
  map: [[-2, 1.2, 6.4], [-3.2, 3.2, -4]],
};

export class CampScene implements Mode {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 1, 0.1, 600);
  private hunter!: Rig;
  private trader = new Rig(TRADER);
  private pip = new Pip();
  private glub?: Slug;
  private fx: Fx;
  private specks: Specks;
  private sky: THREE.Mesh;
  mood: Mode['mood'] = [0.85, 0, 0];
  /** It stands behind you, and every flash of lightning brings it closer. */
  private ghost = watcherBody();
  private near = 0;
  private mist: Mist;
  private eyes: Eyes;
  private storm = new Storm();
  private bolt = 5;
  private sun: THREE.DirectionalLight;
  private gem = new Gem(0.95, 9);
  private pile = new THREE.Group();
  private fire = glow('#ff8a3a', 1.6, 0.8);
  private light = new THREE.PointLight('#ff8a4a', 26, 13, 1.7);
  private view: View = 'home';
  private at = new THREE.Vector3();
  private aim = new THREE.Vector3();
  private t = 0;
  private turn = 0;
  private spin = 0;
  private tall = false;
  /** Seconds into the opening story, or -1. */
  private story = -1;
  private told = 0;
  private done?: () => void;

  constructor(private ctx: Ctx) {
    const s = this.scene;
    s.environment = ctx.env;
    s.environmentIntensity = 0.5;
    const sun = (this.sun = lights(s, DUSK));
    sun.position.set(-7, 9, 9);
    this.sky = sky(s, DUSK.skyTop, DUSK.skyLow);
    this.fx = new Fx(s);
    this.ground();
    const ship = makePlayerShip();
    ship.position.set(-7.2, 1.5, -8);
    ship.rotation.y = 0.95;
    ship.scale.setScalar(1.25);
    ship.traverse((o) => {
      if (o.name === 'flame') o.visible = false;
    });
    s.add(ship);
    for (let i = 0; i < 34; i++) {
      const a = Math.PI + ((i + Math.random()) / 34 - 0.5) * 4.6;
      const d = 15 + Math.random() * 26;
      const p = makeProp(DUSK.props[i % 3], DUSK);
      p.position.set(Math.sin(a) * d, -0.05, Math.cos(a) * d);
      p.scale.setScalar(1 + Math.random() * 0.8);
      s.add(p);
    }
    this.stall();
    bakeScenery(s);
    const moon = makePlanet(34, '#c98a7a', '#6a4a7a', '#ffc0a0', '#ffd8b0');
    moon.position.set(-62, 72, -210);
    moon.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material & { fog?: boolean };
      if (m) m.fog = false;
    });
    s.add(moon);
    this.specks = new Specks(s, DUSK.specks!, 0.08);
    this.mist = new Mist(s, '#4a2c2a', 9);
    // something watches from behind the rocks
    this.eyes = new Eyes(s, '#ff3a1e', 9, 5, () => {
      const a = Math.PI + (Math.random() - 0.5) * 1.7;
      const d = 12 + Math.random() * 9;
      return [Math.sin(a) * d, Math.cos(a) * d];
    });

    this.trader.root.position.set(4.1, 0, -1.0);
    this.gem.root.position.set(1.7, 1.6, 0.35);
    this.fire.position.set(-1.9, 0.45, 0.9);
    this.light.position.set(-1.9, 0.9, 1.0);
    s.add(this.ghost.root, this.trader.root, this.gem.root, this.pile, this.fire, this.light, this.pip.root);
    this.dress();
    this.restock();
    this.camera.position.set(...(VIEWS.home[0] as [number, number, number]));
    this.at.copy(this.camera.position);
    this.aim.set(...(VIEWS.home[1] as [number, number, number]));
  }

  private ground() {
    const g = new THREE.PlaneGeometry(260, 260, 90, 90);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const col = new Float32Array(p.count * 3);
    const [a, b, c] = [new THREE.Color('#e6b27c'), new THREE.Color('#b87c50'), new THREE.Color()];
    for (let i = 0; i < p.count; i++) {
      c.copy(a).lerp(b, Math.min(1, Math.max(0, noise3(p.getX(i) * 0.09, 2, p.getZ(i) * 0.09) * 2.4 - 0.7)));
      col.set([c.r, c.g, c.b], i * 3);
      p.setY(i, landHeight(p.getX(i), p.getZ(i)));
      uv.setXY(i, p.getX(i) / 4, p.getZ(i) / 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, landMat());
    m.receiveShadow = true;
    this.scene.add(m);
  }
  /** The trader's table under a striped awning, with a stand for the special gem. */
  private stall() {
    const g = new THREE.Group();
    const wood = mat('#6a452a', 0, 0.8, false, 'wood');
    const cloth = mat('#8a2f3a', 0, 0.95);
    add(g, box(2.3, 0.09, 1), wood, 3.6, 0.92, 0.15);
    add(g, box(2.34, 0.4, 0.03), cloth, 3.6, 0.74, 0.67);
    add(g, box(2.34, 0.03, 0.4), cloth, 3.6, 0.975, 0.46);
    for (const x of [2.55, 4.65]) for (const z of [-0.25, 0.55]) add(g, box(0.09, 0.9, 0.09), wood, x, 0.45, z);
    for (const x of [2.2, 5.5]) add(g, cyl(0.04, 0.05, 2.9, 10), wood, x, 1.45, -1.7);
    for (const x of [2.2, 5.5]) add(g, cyl(0.04, 0.05, 2.5, 10), wood, x, 1.25, 0.9);
    for (let i = 0; i < 8; i++) {
      const a = add(g, box(0.45, 0.03, 2.9), i % 2 ? cloth : mat('#d8b27a', 0, 0.95), 2.3 + i * 0.445, 2.72, -0.4);
      a.rotation.x = 0.15;
    }
    // stand for the gem
    add(g, cyl(0.24, 0.32, 0.9, 20), mat('#3a2c2a', 0.3, 0.6, false, 'rock'), 1.7, 0.45, 0.35);
    add(g, new THREE.TorusGeometry(0.25, 0.03, 10, 30), mat('#d8a63a', 0.95, 0.22), 1.7, 0.92, 0.35).rotation.x = Math.PI / 2;
    // crates and lamps
    for (const [x, y, z, w] of [[2.4, 0.35, -1.5, 0.7], [2.5, 0.95, -1.55, 0.5], [5.4, 0.4, -1.3, 0.8]] as const) add(g, box(w, w, w), mat('#6a6258', 0.5, 0.55, false, 'panel'), x, y, z).rotation.y = x;
    for (const x of [2.3, 5.4]) {
      add(g, new THREE.SphereGeometry(0.09, 14, 10), neon('#ffb45c'), x, 2.35, 0.9, false);
      const l = glow('#ffb45c', 1.1, 0.6);
      l.position.set(x, 2.35, 0.9);
      this.scene.add(l);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const st = add(g, new THREE.SphereGeometry(0.15, 9, 7), mat('#7a6a60', 0, 0.95, false, 'rock'), -1.9 + Math.cos(a) * 0.42, 0.06, 0.9 + Math.sin(a) * 0.42);
      st.scale.y = 0.7;
    }
    for (let i = 0; i < 4; i++) add(g, cyl(0.045, 0.05, 0.62, 8), wood, -1.9, 0.14, 0.9).rotation.set(1.25, i * 1.57, 0, 'YXZ');
    this.scene.add(g);
  }

  /** Puts on whatever was bought last. */
  dress(show = false) {
    const { gear } = this.ctx.save;
    this.hunter?.root.removeFromParent();
    this.hunter = makeHunter(gear.armor, gear.gun);
    this.scene.add(this.hunter.root);
    if (!show) return;
    this.spin = Math.PI * 2;
    this.fx.burst(new THREE.Vector3(0, 1.1, 0), '#ffe6a0', 40, 4, 0.05, 0.8, 3);
    this.fx.ring(new THREE.Vector3(0, 0.05, 0), 1.6, '#ffe6a0', 0.6);
  }
  /** Lays your treasure out on the trader's table. */
  restock() {
    const { bag } = this.ctx.save;
    this.pile.clear();
    const rows: [LootId, number][] = [['eye', 2.7], ['pouch', 3.15], ['horn', 3.6], ['trophy', 4.1]];
    for (const [id, x] of rows) for (let i = 0; i < Math.min(5, bag[id]); i++) {
      const m = makeLoot(id);
      m.scale.setScalar(0.62);
      m.position.set(x + (i % 2) * 0.1 - 0.05, 1.09 + Math.floor(i / 3) * 0.17, 0.42 - (i % 3) * 0.25);
      m.rotation.set(id === 'trophy' ? -0.35 : 0, Math.random() - 0.5, 0);
      this.pile.add(m);
    }
    this.gem.root.visible = bag.gem > 0;
  }
  /** Coins jump off the table. */
  paid(gem: boolean) {
    this.fx.burst(new THREE.Vector3(gem ? 1.7 : 3.4, 1.4, 0.35), '#ffd23a', gem ? 60 : 26, 3.4, 0.06, 0.9, 9);
  }
  look(v: View) {
    this.view = v;
    if (v === 'shop') this.turn = 0.35;
  }

  /** Big Glub floats in and takes Pip. */
  playStory(): Promise<void> {
    this.story = 0;
    this.told = 0;
    this.glub = new Slug(0.9);
    this.scene.add(this.glub.root);
    return new Promise((r) => (this.done = r));
  }
  skip() {
    if (this.story >= 0) this.story = 99;
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.tall = w / h < 0.8;
    this.camera.fov = this.tall ? 56 : 42;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number) {
    this.t += dt;
    const T = this.t;
    if (this.spin > 0) this.spin = Math.max(0, this.spin - dt * 7);
    const h = this.hunter;
    h.pose(dt, 0, this.story > 9.4 || this.spin > 0 ? 'cheer' : this.story > 5 && this.story < 9.4 ? 'aim' : 'none');
    h.root.rotation.y = (this.story >= 0 ? (this.story > 9.4 ? 0.5 : this.story > 2.4 ? 2.6 : 0.15) : this.view === 'shop' ? this.turn + Math.sin(T * 0.5) * 0.5 : 0.12) + this.spin;
    this.trader.pose(dt, 0, 'none');
    this.trader.root.rotation.y = -0.1 + Math.sin(T * 0.7) * 0.12;
    this.gem.update(dt, this.camera);
    this.fire.scale.setScalar(1.5 + Math.sin(T * 13) * 0.14 + Math.sin(T * 21) * 0.1);
    this.light.intensity = 26 + Math.sin(T * 13) * 4 + Math.sin(T * 31) * 2;
    if (Math.random() < dt * 9) this.fx.burst(new THREE.Vector3(-1.9, 0.3, 0.9), '#ff9a3a', 1, 0.5, 0.03, 1, -2);
    this.fx.update(dt);
    this.specks.update(dt, T, h.root.position);
    this.pip.update(dt);
    this.eyes.update(dt, h.root.position);
    if ((this.bolt -= dt) < 0) {
      this.bolt = 6 + Math.random() * 5;
      this.strike();
    }
    const k = this.storm.update(dt);
    this.sun.intensity = 0.75 + k * 3;
    const g = this.ghost.root;
    g.visible = this.near > 0 && this.story < 0 && (this.view === 'title' || this.view === 'home');
    const [gx, gz] = [[0, 0], [1.5, -11], [1.15, -6.5], [0.95, -3.2], [0.62, -1.05]][this.near];
    g.position.set(gx, 0, gz);
    g.rotation.y = Math.atan2(this.at.x - gx, this.at.z - gz);
    this.ghost.head.rotation.z = this.near > 2 ? Math.sin(T * 0.6) * 0.45 : 0;
    (this.sky.material as THREE.ShaderMaterial).uniforms.flash.value = k;
    if (this.story >= 0) this.tell(dt);
    else {
      this.pip.root.visible = pipIsFree(this.ctx.save);
      this.pip.happy = 1;
      this.pip.root.position.set(-0.95, 0, 0.75);
      this.pip.root.rotation.y = 0.1;
    }
    const [p, a] = this.story >= 0 ? this.shot() : VIEWS[this.view];
    const to = new THREE.Vector3(...(p as [number, number, number]));
    const look = new THREE.Vector3(...(a as [number, number, number]));
    if (this.story < 0) {
      if (this.tall) {
        // on a tall phone the menu covers the bottom half, so look lower and stand back
        const away = to.clone().sub(look).multiplyScalar(this.view === 'sell' ? 1.45 : 1.25);
        to.copy(look).add(away);
        look.y -= this.view === 'map' ? 0 : 0.75;
      } else if (this.view !== 'home' && this.view !== 'title') {
        // the menu sits on the right
        const side = new THREE.Vector3().subVectors(look, to).cross(new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(to.distanceTo(look) * 0.3);
        to.add(side);
        look.add(side);
      }
      to.x += Math.sin(T * 0.25) * 0.15;
      to.y += Math.sin(T * 0.33) * 0.05;
    }
    const f = 1 - Math.exp(-3.4 * dt);
    this.at.lerp(to, f);
    this.aim.lerp(look, f);
    this.camera.position.copy(this.at);
    this.camera.lookAt(this.aim);
    this.sky.position.copy(this.camera.position);
    this.mist.update(dt, h.root.position, this.camera);
  }
  private strike() {
    this.storm.strike();
    this.near = (this.near + 1) % 5;
    if (this.near === 4) this.ctx.sfx.sting();
    this.ctx.sfx.thunder();
  }

  private shot(): [number[], number[]] {
    const s = this.story;
    if (s < 2.6) return [[-2.2, 0.9, 3.3], [-0.7, 0.75, 0.4]];
    if (s < 5.2) return [[-1.4, 0.95, 6], [0.5, 1.75, -1.5]];
    if (s < 8.4) return [[-1.8, 1.2, 5.2], [0.6, 2.2, -1]];
    return [[-0.6, 1.25, 2.9], [0.05, 1.35, 0]];
  }
  private tell(dt: number) {
    const { ui, sfx } = this.ctx;
    const s = (this.story += dt);
    const say = (n: number, at: number, who: string, text: string, secs: number) => {
      if (this.told !== n || s < at || s > 90) return;
      this.told++;
      ui.say(who, text, secs);
    };
    say(0, 0.4, 'You', 'This is Pip, my best friend!', 2.6);
    if (this.told === 1 && s > 2.7 && s < 90) {
      sfx.slug();
      this.strike();
    }
    say(1, 2.7, 'Big Glub', 'The little one comes with me. Into the dark.', 3.4);
    say(2, 6.4, 'Pip', 'Help! Help me!', 2);
    say(3, 9.2, 'You', "I'll catch every one of your bosses, Glub. I'm coming, Pip!", 4.4);
    const g = this.glub!;
    const k = THREE.MathUtils.smoothstep(s, 2.2, 4.4);
    const away = THREE.MathUtils.smoothstep(s, 6.2, 9.2);
    g.root.position.set(12 - k * 11 + away * 26, (1 - k) * 6 + away * 15, -8 + k * 3.8 - away * 22);
    g.root.rotation.y = -0.4 + away * 1.8;
    g.pose(dt, away, s > 2.7 && s < 5.6 ? 'cheer' : 'none');
    // Pip is pulled up into a bubble of light
    const up = THREE.MathUtils.smoothstep(s, 4.6, 6.2);
    this.pip.happy = s < 2.4 ? 1 : 0;
    this.pip.root.visible = true;
    const hold = g.root.localToWorld(new THREE.Vector3(0, 1.6, 2.2));
    this.pip.root.position.set(-0.95, 0, 0.75).lerp(hold, up);
    this.pip.root.rotation.y = up * 1.4 + (up > 0 ? Math.sin(s * 9) * 0.3 : 0.2);
    if (up > 0 && up < 1) this.fx.burst(this.pip.root.position, '#c08aff', 2, 1.4, 0.05, 0.5, 0);
    if (s < 13.8) return;
    g.root.removeFromParent();
    this.glub = undefined;
    this.story = -1;
    ui.hush();
    this.done?.();
  }

  dispose() {
    disposeScene(this.scene);
  }
}
