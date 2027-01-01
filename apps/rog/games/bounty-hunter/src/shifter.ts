// The Shapeshifter: a black ghost that turns into anything else in the game, even into you.
import * as THREE from 'three';
import { bossBody, foeBody, makeHunter } from './cast';
import type { Body } from './creatures';
import { PLANETS, type Boss, type Move } from './data';
import { glow } from './fx';
import { add, ball, neon, type Action } from './models';
import { loft } from './shapes';

const smoke = () => new THREE.ShaderMaterial({
  transparent: true, side: THREE.DoubleSide, depthWrite: true,
  uniforms: { t: { value: 0 }, wild: { value: 0 } },
  vertexShader: `uniform float t; uniform float wild; varying vec3 n; varying vec3 p; varying float y; varying float a;
    void main(){
      vec3 q = position; y = q.y; a = atan(q.x, q.z);
      float low = 1. - smoothstep(0., 1.7, y);
      float k = low*.16 + wild*.16 + .012;
      q.x += (sin(y*5.+t*3.1)+sin(y*11.-t*4.7+a*2.)*.6)*k;
      q.z += (cos(y*4.3-t*2.7)+sin(y*9.+t*5.1+a*3.)*.6)*k;
      n = normalize(normalMatrix*normal); vec4 v = modelViewMatrix*vec4(q,1.); p = normalize(-v.xyz); gl_Position = projectionMatrix*v;
    }`,
  fragmentShader: `uniform float t; varying vec3 n; varying vec3 p; varying float y; varying float a;
    void main(){
      float tear = sin(a*7.+t*.7)*.22 + sin(a*17.-t*1.3)*.13 + .42;
      if (y < tear) discard;
      float rim = pow(1.-abs(dot(normalize(n),p)), 3.);
      gl_FragColor = vec4(vec3(.16,.18,.24)*rim, .97);
      #include <colorspace_fragment>
    }`,
});

/** Blacker than the night, with empty white eyes and a mouth that hangs far too low. */
class Ghost implements Body {
  root = new THREE.Group();
  private hang = new THREE.Group();
  private head = new THREE.Group();
  private arms: THREE.Group[] = [];
  private mouth: THREE.Group;
  private m = smoke();
  private t = Math.random() * 9;
  private hit = 0;
  constructor() {
    this.root.add(this.hang);
    const h = this.hang;
    add(h, loft([[0, 0.75, 0.62], [0.6, 0.5, 0.42], [1.3, 0.34, 0.27], [1.9, 0.38, 0.25], [2.15, 0.26, 0.18], [2.3, 0.12, 0.12]], 48, { folds: 0.14, count: 9 }), this.m, 0, 0, 0, false);
    h.add(this.head);
    this.head.position.set(0, 2.25, 0.08);
    add(this.head, loft([[-0.25, 0.05, 0.06, 0.05], [-0.1, 0.13, 0.14, 0.03], [0.12, 0.17, 0.18], [0.3, 0.16, 0.17, -0.02], [0.42, 0.08, 0.09, -0.05], [0.46, 0.01, 0.01, -0.05]], 28), new THREE.MeshBasicMaterial({ color: '#020203' }), 0, 0, 0, false);
    for (const s of [-1, 1]) {
      // the eyes run down its face
      const e = add(this.head, loft([[-0.13, 0.002, 0.004], [-0.05, 0.007, 0.01], [0, 0.03, 0.014], [0.045, 0.034, 0.014], [0.08, 0.008, 0.006]], 16), new THREE.MeshBasicMaterial({ color: '#e8ecf8' }), 0.072 * s, 0.17, 0.158, false);
      e.rotation.set(-0.06, 0.35 * s, 0.22 * s);
      const g = glow('#aab8ff', 0.2, 0.35);
      g.position.set(0.075 * s, 0.18, 0.2);
      this.head.add(g);
      const arm = new THREE.Group();
      arm.position.set(0.3 * s, 1.98, 0.03);
      h.add(arm);
      this.arms.push(arm);
      const c = new THREE.CatmullRomCurve3([[0, 0, 0], [0.1 * s, -0.5, 0.02], [0.05 * s, -1, 0.05], [0.07 * s, -1.25, 0.06]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      const black = new THREE.MeshBasicMaterial({ color: '#030305' });
      add(arm, new THREE.TubeGeometry(c, 16, 0.045, 7), black, 0, 0, 0, false);
      for (let i = 0; i < 5; i++) {
        const f = new THREE.CatmullRomCurve3([[0.07 * s, -1.22, 0.06], [(0.07 + (i - 2) * 0.07) * s, -1.45, 0.1], [(0.07 + (i - 2) * 0.1) * s, -1.75, 0.02]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
        add(arm, new THREE.TubeGeometry(f, 8, 0.014, 5), black, 0, 0, 0, false);
      }
    }
    // the mouth: a long hole, lit from somewhere inside
    this.mouth = new THREE.Group();
    this.mouth.position.set(0, -0.02, 0.15);
    this.head.add(this.mouth);
    add(this.mouth, ball(1), new THREE.MeshBasicMaterial({ color: '#4a0408' }), 0, -0.06, 0, false).scale.set(0.062, 0.1, 0.03);
    add(this.mouth, ball(1), new THREE.MeshBasicMaterial({ color: '#050002' }), 0, -0.06, 0.008, false).scale.set(0.048, 0.085, 0.03);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const q = add(this.mouth, new THREE.ConeGeometry(0.0075, 0.05, 5), new THREE.MeshBasicMaterial({ color: '#b8b4a4' }), Math.sin(a) * 0.045, -0.06 + Math.cos(a) * 0.078, 0.032, false);
      q.rotation.z = Math.PI - a;
    }
  }
  hitFlash() {
    this.hit = 0.15;
  }
  pose(dt: number, speed: number, action: Action, at = 0) {
    this.t += dt;
    this.hit = Math.max(0, this.hit - dt);
    const T = this.t;
    const f = 1 - Math.exp(-9 * dt);
    const reach = action === 'aim' || action === 'windup' || action === 'cheer' || action === 'leap';
    this.m.uniforms.t.value = T;
    this.m.uniforms.wild.value += ((this.hit ? 1 : action === 'dead' ? 2 + at * 3 : 0) - this.m.uniforms.wild.value) * f;
    this.hang.position.y = 0.2 + Math.sin(T * 1.4) * 0.14;
    this.hang.rotation.x += (speed * 0.3 - this.hang.rotation.x) * f;
    this.head.rotation.z = Math.sin(T * 0.9) * 0.3 + (Math.sin(T * 23) > 0.9 ? 0.4 : 0);
    const open = reach || action === 'dead' ? 2.1 : 1 + Math.sin(T * 1.9) * 0.18;
    this.mouth.scale.y += (open - this.mouth.scale.y) * f;
    this.arms.forEach((a, i) => {
      const s = i ? 1 : -1;
      a.rotation.x += ((reach ? -1.65 : -0.35 - speed * 0.4) + Math.sin(T * 1.7 + i) * 0.1 - a.rotation.x) * f;
      a.rotation.z = s * (reach ? 0.12 : 0.18) + Math.sin(T * 1.1 + i * 2) * 0.05;
    });
    if (action === 'dead') this.hang.scale.set(1 - at * 0.7, 1 + at * 0.9, 1 - at * 0.7);
  }
}

export interface Form { body: Body; speed: number; keep: number; r: number; h: number; rest: [number, number]; moves: (Move | 'burst')[]; you?: boolean; color: string }
type Size = Record<Boss['body'], Omit<Form, 'body' | 'moves' | 'color'>>;

const BLACK = new THREE.MeshBasicMaterial({ color: '#020204' });

export class Shifter implements Body {
  root = new THREE.Group();
  forms: Form[] = [];
  /** Which shape it has now. 0 is the ghost. */
  now = 0;
  private bag: number[] = [];
  private skins: { m: THREE.Mesh; own: THREE.Material | THREE.Material[] }[][] = [];
  private glows: THREE.Object3D[][] = [];
  private inner = new THREE.Group();
  private show = -1;
  private melting = false;

  constructor(planet: number, gear: { armor: number; gun: number }, sizes: Size) {
    this.root.add(this.inner);
    this.forms.push(
      { body: new Ghost(), speed: 3.2, keep: 4, r: 0.75, h: 1.5, rest: [0.8, 1.3], moves: ['vanish'], color: '#c8d0ff' },
      { body: foeBody('robot', planet), speed: 3.6, keep: 7, r: 0.55, h: 1.1, rest: [0.7, 1.2], moves: ['burst'], color: '#ff4a2a' },
      { body: foeBody('lizard', planet), speed: 5.4, keep: 5, r: 0.55, h: 1.05, rest: [0.7, 1.2], moves: ['burst', 'vanish'], color: '#b8ff4a' },
      { body: foeBody('beast', planet), speed: 4, keep: 9, r: 1.15, h: 1.25, rest: [0.6, 1], moves: ['charge'], color: '#ffb02e' },
      { body: makeHunter(gear.armor, gear.gun), speed: 5, keep: 7, r: 0.55, h: 1.1, rest: [0.6, 1], moves: ['volley'], you: true, color: '#ff2a3a' },
    );
    // and three of the bosses, different ones every time
    const all = PLANETS.flatMap((p) => (p.second ? [p.boss, p.second] : [p.boss]));
    for (let i = 0; i < 3; i++) {
      const b = all.splice(Math.floor(Math.random() * all.length), 1)[0];
      this.forms.push({ ...sizes[b.body], body: bossBody(b), moves: b.moves.filter((m) => m !== 'adds'), color: b.color });
    }
    for (const f of this.forms) {
      const list: { m: THREE.Mesh; own: THREE.Material | THREE.Material[] }[] = [];
      const lights: THREE.Object3D[] = [];
      f.body.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) list.push({ m, own: m.material });
        else if ((o as THREE.Sprite).isSprite) lights.push(o);
      });
      this.skins.push(list);
      this.glows.push(lights);
      f.body.root.visible = false;
      this.inner.add(f.body.root);
    }
    this.look(0, false);
  }
  get form() {
    return this.forms[this.now];
  }
  private look(i: number, black: boolean) {
    if (this.show >= 0) {
      this.forms[this.show].body.root.visible = false;
      this.paint(this.show, false);
    }
    this.show = i;
    this.forms[i].body.root.visible = true;
    if (black) this.paint(i, true);
  }
  private paint(i: number, black: boolean) {
    for (const s of this.skins[i]) s.m.material = black ? BLACK : s.own;
    for (const g of this.glows[i]) g.visible = !black;
  }
  /** A shape it hasn't used for a while. It goes through all of them before it starts again. */
  next(): number {
    if (!this.bag.length) this.bag = this.forms.map((_, i) => i).slice(1).sort(() => Math.random() - 0.5);
    return this.bag.pop()!;
  }
  /** Halfway between shapes: black flickers of everything it could be, stretched and bent. */
  melt(k: number) {
    this.melting = true;
    const i = Math.floor(k * 13) % 3 === 0 ? 0 : 1 + Math.floor(Math.random() * (this.forms.length - 1));
    if (Math.random() < 0.45 || this.show < 0) this.look(i, i > 0);
    const s = Math.sin(k * Math.PI);
    this.inner.scale.set(1 + (Math.random() - 0.7) * 0.7 * s, 1 + Math.random() * 0.75 * s, 1 + (Math.random() - 0.7) * 0.7 * s);
    this.inner.rotation.set((Math.random() - 0.5) * 0.3 * s, (Math.random() - 0.5) * 1.6 * s, (Math.random() - 0.5) * 0.5 * s);
  }
  become(i: number) {
    this.melting = false;
    this.now = i;
    this.inner.scale.setScalar(1);
    this.inner.rotation.set(0, 0, 0);
    this.look(i, false);
  }
  hitFlash() {
    if (!this.melting) this.form.body.hitFlash();
  }
  pose(dt: number, speed: number, action: Action, at = 0) {
    this.forms[this.show].body.pose(dt, speed, action, at);
  }
}
