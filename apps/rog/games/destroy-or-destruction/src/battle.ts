// Battle: Jedi against bad guys. Friends in other places, or bots, or both.
//
// Every device moves its own fighters and decides what hits them; the host also plays the bots
// and keeps the score. So nobody has to wait for the network to move, block or swing.
import * as THREE from 'three';
import { disposeScene, Fx, glow } from './fx';
import { Trail, type Ctx, type Mode } from './ground';
import { add, box, LOOKS, makeBaton, makeGun, makeRoller, makeSaber, mat, neon, Rig, type Action, type Look } from './models';
import type { Net } from './net';
import { buildPlace, lights, makeProp, sky, THEMES } from './places';
import { bladeColor, CAPTAINS } from './story';

export type Role = 'jedi' | 'golden' | 'shield' | 'general';
export type Team = 'jedi' | 'bad';
export const teamOf = (r: Role): Team => (r === 'jedi' ? 'jedi' : 'bad');
export const ROLES: Record<Role, { name: string; text: string }> = {
  jedi: { name: 'Jedi', text: 'Lightsaber, blocks shots, uses the Force.' },
  golden: { name: 'Golden Guard', text: 'Golden droid. Strong shots and a shock staff.' },
  shield: { name: 'Shield Droid', text: 'Rapid-fire guns, a shield, and it rolls.' },
  general: { name: CAPTAINS[0].name, text: '' },
};

/** Somebody in the battle. No owner means the host plays it as a bot. */
export interface Entry {
  id: number;
  owner: string | null;
  role: Role;
  name: string;
  color: string;
}

/** Points to win. */
export const GOAL = 30;
const W = 30;
const L = 46;
const HALF = W / 2 - 0.8;

const STATS: Record<Role, { hp: number; speed: number; r: number; tall: number }> = {
  jedi: { hp: 5, speed: 5.8, r: 0.42, tall: 1.1 },
  golden: { hp: 5, speed: 5, r: 0.45, tall: 1.15 },
  shield: { hp: 4, speed: 3.6, r: 0.62, tall: 0.95 },
  general: { hp: 14, speed: 4.6, r: 0.6, tall: 1.45 },
};
const ACTS: Action[] = ['none', 'swing', 'block', 'roll', 'stun', 'shoot', 'jump', 'push', 'dead', 'whirl'];

const V = () => new THREE.Vector3();
const t1 = V();
const t2 = V();
const clamp = THREE.MathUtils.clamp;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const num = (v: unknown, a = -999, b = 999) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : 0);

interface Intent { x: number; z: number; fire: boolean; b: boolean; dodge: boolean; jump: boolean; force: boolean }
const IDLE: Intent = { x: 0, z: 0, fire: false, b: false, dodge: false, jump: false, force: false };

interface Bolt { id: string; m: THREE.Group; p: THREE.Vector3; v: THREE.Vector3; team: Team; dmg: number; by: number; life: number }

class Fighter {
  role: Role;
  team: Team;
  pos = V();
  vel = V();
  y = 0;
  vy = 0;
  face = 0;
  hp = 1;
  /** Shield droid's bubble, 0 to 1. Jedi: how much blocking is left. */
  guard = 1;
  broken = false;
  act: Action = 'none';
  at = 0;
  down = false;
  /** Seconds until it comes back. */
  back = 0;
  safe = 2;
  swingT = -1;
  swung = new Set<number>();
  dodgeT = -1;
  dodgeCool = 0;
  dodgeDir = V();
  cool = 0;
  shock = 0;
  forceCool = 0;
  pushT = 0;
  stunT = 0;
  hurtT = 0;
  side = 1;
  speed = 0;
  root = new THREE.Group();
  rig?: Rig;
  roller?: ReturnType<typeof makeRoller>;
  bubble?: THREE.Mesh;
  trails: Trail[] = [];
  tag?: THREE.Sprite;
  // where the network says it is
  goal = V();
  goalFace = 0;
  // bots
  mind = 0;
  turn = 1;
  alert = 0;
  jumpy = 0;

  constructor(public e: Entry, scene: THREE.Scene) {
    this.role = e.role;
    this.team = teamOf(e.role);
    this.hp = STATS[e.role].hp;
    if (e.role === 'shield') {
      this.roller = makeRoller();
      this.root.add(this.roller.group);
      this.bubble = new THREE.Mesh(
        new THREE.SphereGeometry(1.15, 28, 18),
        new THREE.MeshBasicMaterial({ color: '#5ab4ff', transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      this.bubble.position.y = 0.95;
      this.root.add(this.bubble);
    } else {
      const c = CAPTAINS[0];
      this.rig = new Rig((e.role === 'jedi' ? LOOKS.hero : e.role === 'golden' ? LOOKS.golden : c.look) as Look);
      if (e.role === 'jedi') this.rig.hold(makeSaber(bladeColor(e.color), 1.3));
      else if (e.role === 'golden') {
        this.rig.hold(makeBaton('#c86aff'));
        this.rig.handL.add(makeGun('#ff5a3c', true));
      } else {
        this.rig.hold(makeSaber(c.blade, 1.35));
        this.rig.holdMore(c.blades!.map((x) => makeSaber(x, 1.25)));
        this.rig.unfold = 1;
      }
      this.root.add(this.rig.root);
      if (e.role !== 'golden') this.trails = this.rig.blades.map((b) => new Trail(scene, this.rig!, b));
    }
    scene.add(this.root);
  }
  get tall() {
    return STATS[this.role].tall;
  }
  get r() {
    return STATS[this.role].r;
  }
}

/** A name over somebody's head. */
function nameTag(text: string, color: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.font = "700 60px 'Saira Condensed', 'Arial Narrow', sans-serif";
  g.textAlign = 'center';
  g.lineWidth = 12;
  g.lineJoin = 'round';
  g.strokeStyle = '#06080d';
  g.strokeText(text, 256, 68);
  g.fillStyle = color;
  g.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false }));
  s.scale.set(2.7, 0.5, 1);
  return s;
}

export class Battle implements Mode {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(46, 1, 0.1, 500);
  private fx = new Fx(this.scene);
  private sun: THREE.DirectionalLight;
  private sky: THREE.Object3D;
  private solids: { x: number; z: number; r: number }[] = [];
  private fighters = new Map<number, Fighter>();
  private bolts = new Map<string, Bolt>();
  private me?: Fighter;
  private host: boolean;
  private uid: string;
  private score: Record<Team, number> = { jedi: 0, bad: 0 };
  private shots = 0;
  private sendT = 0;
  private time = 0;
  private over = 0;
  private winner?: Team;
  private shake = 0;
  private stepT = 0;
  private wide = 1;
  private cam = V();
  private aim = V();
  private lights: THREE.PointLight[] = [];
  onOver: (won: boolean, winner: Team, score: Record<Team, number>) => void = () => {};

  constructor(private ctx: Ctx, entries: Entry[], private net?: Net, score?: Record<Team, number>) {
    if (score) this.score = { ...score };
    this.host = !net || net.host;
    this.uid = net?.uid ?? 'me';
    const t = THEMES.giant;
    const s = this.scene;
    s.environment = ctx.deckEnv;
    s.environmentIntensity = 0.75;
    this.sun = lights(s, t);
    this.sky = sky(s, t.skyTop, t.skyLow);
    buildPlace(s, t, W, [L], []);
    this.cover();
    for (let i = 0; i < 4; i++) {
      const l = new THREE.PointLight('#fff', 0, 8);
      this.lights.push(l);
      s.add(l);
    }
    this.roster(entries);
    ctx.ui.meter(null);
    this.showScore();
    this.cam.copy(this.me?.pos ?? V());
    this.view(1);
  }

  /** Crates to hide behind, the same on both sides and on every device. */
  private cover() {
    for (const [x, z] of [[-8, -12], [8, -12], [0, -17], [-10.5, -23], [10.5, -23], [-4.5, -23], [4.5, -23], [0, -29], [-8, -34], [8, -34]] as const) {
      const p = makeProp('crate', THEMES.giant);
      p.position.set(x, 0, z);
      p.scale.setScalar(1.15);
      this.scene.add(p);
      this.solids.push({ x, z, r: 1.3 });
    }
    // each side's corner of the room
    for (const [z, c] of [[-3.5, '#46a0ff'], [-L + 3.5, '#ff4a2e']] as const) {
      add(this.scene, box(W - 5, 0.03, 0.12), neon(c), 0, 0.02, z, false);
      const m = add(this.scene, new THREE.PlaneGeometry(W - 5, 3), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0.025, z + (z > -9 ? 1.5 : -1.5), false);
      m.rotation.x = -Math.PI / 2;
    }
    add(this.scene, box(W - 8, 0.02, 0.06), mat('#8d9199', 0.8, 0.4), 0, 0.01, -L / 2, false);
  }

  /** Who is playing, whenever somebody joins, leaves or changes sides. */
  roster(entries: Entry[]) {
    const seen = new Set<number>();
    for (const e of entries) {
      seen.add(e.id);
      const old = this.fighters.get(e.id);
      if (old && old.role === e.role) {
        old.e = e;
        this.tag(old);
        continue;
      }
      if (old) this.remove(old);
      const f = new Fighter(e, this.scene);
      this.fighters.set(e.id, f);
      this.place(f);
      this.tag(f);
    }
    for (const f of [...this.fighters.values()]) if (!seen.has(f.e.id)) this.remove(f);
    const mine = [...this.fighters.values()].find((f) => f.e.owner === this.uid);
    if (mine === this.me) return;
    this.me = mine;
    if (!mine) return;
    this.ctx.ui.battle(mine.role);
    this.ctx.ui.health(mine.hp, STATS[mine.role].hp);
  }
  private tag(f: Fighter) {
    if (f.tag) f.root.remove(f.tag);
    f.tag = undefined;
    if (!f.e.owner && f.role !== 'general') return;
    f.tag = nameTag(f.e.owner === this.uid ? 'You' : f.e.name, f.team === 'jedi' ? '#9fd4ff' : '#ffb09a');
    f.tag.position.y = f.role === 'general' ? 3 : 2.45;
    f.root.add(f.tag);
  }
  private remove(f: Fighter) {
    this.scene.remove(f.root);
    this.fighters.delete(f.e.id);
    if (this.me === f) this.me = undefined;
  }
  private mine(f: Fighter) {
    return f.e.owner ? f.e.owner === this.uid : this.host;
  }

  /** Back to its own side of the room. */
  private place(f: Fighter) {
    f.pos.set(((f.e.id * 5.3) % (W - 8)) - (W - 8) / 2, 0, f.team === 'jedi' ? -2.2 : -L + 2.4);
    f.goal.copy(f.pos);
    f.face = f.goalFace = f.team === 'jedi' ? Math.PI : 0;
    f.vel.set(0, 0, 0);
    f.y = f.vy = 0;
    f.hp = STATS[f.role].hp;
    f.guard = 1;
    f.broken = f.down = false;
    f.back = 0;
    f.safe = 2;
    f.swingT = f.dodgeT = -1;
    f.stunT = 0;
    f.root.visible = true;
    f.root.scale.setScalar(1);
  }

  start() {
    const jedi = !this.me || this.me.team === 'jedi';
    this.ctx.ui.banner(jedi ? 'Beat the bad guys!' : 'Beat the Jedi!', `First to ${GOAL} points wins`);
    this.ctx.sfx.ignite();
  }
  private showScore() {
    this.ctx.ui.objective(`Jedi ${this.score.jedi} : ${this.score.bad} Bad guys`);
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.wide = w < h ? 1.3 : 1;
    this.camera.updateProjectionMatrix();
    this.view(1);
  }
  private view(f: number) {
    const p = this.me?.pos ?? t2.set(0, 0, -L / 2);
    // look a little toward the nearest enemy
    const foe = this.me && !this.me.down ? this.nearest(this.me, 17) : undefined;
    t1.set(p.x * 0.85, 0, p.z - 1.2);
    if (foe) t1.lerp(t2.copy(foe.pos), 0.28);
    this.aim.lerp(t1, f);
    // under the ceiling, and inside its sloping sides
    this.camera.position.set(clamp(this.aim.x * 0.88, -W / 2 + 4, W / 2 - 4), this.wide > 1 ? 6.9 : 6.2, this.aim.z + (this.wide > 1 ? 10.6 : 8.6));
    this.sky.position.copy(this.camera.position);
    if (this.shake > 0) this.camera.position.add(t1.randomDirection().multiplyScalar(this.shake * this.shake * 0.5));
    this.camera.lookAt(this.aim.x, 0.8, this.aim.z);
    this.sun.position.set(this.aim.x + 1.5, 17, this.aim.z + 4);
    this.sun.target.position.set(this.aim.x, 0, this.aim.z);
  }

  // ---------- one step ----------

  update(dt: number) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 1.8);
    for (const f of this.fighters.values()) {
      if (this.mine(f)) this.simulate(f, this.over ? IDLE : f === this.me ? this.input() : this.think(f, dt), dt);
      else this.follow(f, dt);
      this.show(f, dt);
    }
    this.fly(dt);
    this.fx.update(dt);
    this.shine();
    this.view(1 - Math.exp(-6 * dt));
    this.sendT -= dt;
    if (this.net && this.sendT <= 0) {
      this.sendT = 0.05;
      const list = [...this.fighters.values()].filter((f) => this.mine(f)).map((f) => [
        f.e.id, +f.pos.x.toFixed(2), +f.pos.z.toFixed(2), +f.y.toFixed(2), +f.face.toFixed(2), ACTS.indexOf(f.act), +f.at.toFixed(2),
        f.hp, +f.guard.toFixed(2), f.down ? 1 : 0, +f.vel.x.toFixed(1), +f.vel.z.toFixed(1), f.rig?.combo ?? 0,
      ]);
      if (list.length) this.net.send({ t: 's', f: list }, true);
    }
    const { ui } = this.ctx;
    if (this.me) {
      const m = this.me;
      ui.health(Math.max(0, Math.ceil(m.hp)), STATS[m.role].hp);
      ui.guard(m.guard, m.broken);
      ui.force(m.role === 'jedi' ? clamp(1 - m.forceCool / 5, 0, 1) : 1);
      this.ctx.sfx.hum(m.role === 'jedi' && !m.down ? 0.45 : 0, m.swingT >= 0 ? 150 : 90);
    }
    const boss = [...this.fighters.values()].find((f) => f.role === 'general');
    ui.meter(boss && !boss.down ? boss.e.name : null, boss ? boss.hp / STATS.general.hp : 0, true);
    if (this.over) {
      this.over += dt;
      if (this.over > 3.2 && this.over < 90) {
        this.over = 99;
        this.ctx.sfx.hum(0);
        this.onOver(this.me?.team === this.winner, this.winner!, this.score);
      }
    }
  }

  private input(): Intent {
    const { input } = this.ctx;
    const a = input.axis();
    return {
      x: a.x, z: -a.y, fire: input.held('a') || input.pressed('a'), b: input.held('b') || input.pressed('b'),
      dodge: input.pressed('c'), jump: input.pressed('j'), force: input.pressed('f'),
    };
  }

  private nearest(f: Fighter, max = 99): Fighter | undefined {
    let best: Fighter | undefined;
    let bd = max;
    for (const o of this.fighters.values()) {
      if (o.team === f.team || o.down) continue;
      const d = o.pos.distanceTo(f.pos);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    return best;
  }
  private angle(f: Fighter, p: THREE.Vector3) {
    return Math.atan2(p.x - f.pos.x, p.z - f.pos.z);
  }

  private simulate(f: Fighter, i: Intent, dt: number) {
    const { sfx } = this.ctx;
    const st = STATS[f.role];
    const me = f === this.me;
    f.act = 'none';
    f.at = 0;
    if (f.down) {
      f.act = 'dead';
      f.back -= dt;
      f.at = clamp(1 - f.back / 3, 0, 1) * 3;
      if (f.back <= 0 && f.role !== 'general' && !this.over) this.place(f);
      return;
    }
    f.safe -= dt;
    f.hurtT -= dt;
    f.cool -= dt;
    f.shock -= dt;
    f.dodgeCool -= dt;
    f.forceCool -= dt;
    f.pushT -= dt;
    f.stunT -= dt;
    let moving = Math.min(1, Math.hypot(i.x, i.z));
    if (f.stunT > 0) {
      i = IDLE;
      moving = 0;
    }
    const jedi = f.role === 'jedi';
    const blocking = jedi && i.b && !f.broken && f.swingT < 0 && f.dodgeT < 0;
    const rolling = f.role === 'shield' && i.b && moving > 0.1;
    if (f.role === 'shield') f.guard = Math.min(1, f.guard + dt * (f.hurtT > -2.5 ? 0 : 0.3));
    else {
      if (f.broken && f.guard > 0.4) f.broken = false;
      f.guard = Math.min(1, f.guard + dt * (blocking ? 0.05 : 0.4));
    }

    if (i.dodge && f.dodgeT < 0 && f.dodgeCool <= 0 && f.role !== 'shield') {
      f.dodgeT = 0;
      f.dodgeCool = 0.8;
      f.swingT = -1;
      if (moving > 0.1) f.dodgeDir.set(i.x, 0, i.z).normalize();
      else f.dodgeDir.set(-Math.sin(f.face), 0, -Math.cos(f.face));
      f.face = Math.atan2(f.dodgeDir.x, f.dodgeDir.z);
      if (me) sfx.dodge();
    }
    if (i.jump && f.y <= 0) {
      f.vy = 8.6;
      if (me) sfx.hop();
    }
    if (f.vy || f.y > 0) {
      f.vy -= 20 * dt;
      f.y = Math.max(0, f.y + f.vy * dt);
      if (!f.y) f.vy = 0;
    }
    if (jedi && i.force && f.forceCool <= 0) this.push(f);
    if (i.fire && f.dodgeT < 0 && !blocking && !rolling && f.pushT <= 0) this.attack(f, me);
    if (f.role === 'golden' && i.b && f.shock <= 0 && f.dodgeT < 0) this.zap(f);

    if (f.dodgeT >= 0) {
      f.dodgeT += dt;
      f.act = 'roll';
      f.at = f.dodgeT / 0.42;
      f.vel.copy(f.dodgeDir).multiplyScalar(10.5 * (1 - f.at * 0.45));
      if (f.at >= 1) f.dodgeT = -1;
    } else {
      const sp = st.speed * moving * (blocking ? 0.45 : rolling ? 2.5 : 1) * (f.swingT >= 0 && f.role !== 'general' ? 0.5 : 1);
      const k = 1 - Math.exp(-(f.stunT > 0 ? 3 : 13) * dt);
      const m = moving || 1;
      f.vel.x += ((i.x / m) * sp - f.vel.x) * k;
      f.vel.z += ((i.z / m) * sp - f.vel.z) * k;
      const foe = this.nearest(f, 17);
      if (f.swingT >= 0) {
        f.swingT += dt;
        f.act = 'swing';
        f.at = f.swingT / 0.32;
        if (f.at > 0.15 && f.at < 0.8) this.cuts(f);
        if (f.at >= 1) f.swingT = -1;
      } else if (blocking) {
        f.act = 'block';
        const b = this.incoming(f);
        if (b || foe) f.face += clamp(wrap(this.angle(f, b?.p ?? foe!.pos) - f.face), -24 * dt, 24 * dt);
      } else if ((i.fire || f.shock > 1.2) && !jedi && foe) f.face += clamp(wrap(this.angle(f, foe.pos) - f.face), -15 * dt, 15 * dt);
      else if (moving > 0.1) f.face += clamp(wrap(Math.atan2(i.x, i.z) - f.face), -13 * dt, 13 * dt);
      if (f.stunT > 0) f.act = 'stun';
      else if (f.pushT > 0) f.act = 'push';
      else if (f.act === 'none' && rolling) {
        f.act = 'roll';
        f.at = (this.time * 1.6) % 1;
      } else if (f.act === 'none' && f.y > 0.05) f.act = 'jump';
      else if (f.act === 'none' && i.fire && !jedi) f.act = 'shoot';
    }
    f.pos.addScaledVector(f.vel, dt);
    this.collide(f.pos, f.r);
    // don't stand inside anybody
    for (const o of this.fighters.values()) {
      if (o === f || o.down || f.dodgeT >= 0) continue;
      const d = Math.hypot(f.pos.x - o.pos.x, f.pos.z - o.pos.z);
      const min = f.r + o.r + 0.12;
      if (d >= min || d < 0.01) continue;
      f.pos.x += ((f.pos.x - o.pos.x) / d) * (min - d) * 0.5;
      f.pos.z += ((f.pos.z - o.pos.z) / d) * (min - d) * 0.5;
    }
    if (me && f.y <= 0 && f.vel.length() > 2 && (this.stepT -= dt) <= 0) {
      this.stepT = 0.29;
      sfx.step();
    }
  }
  private collide(p: THREE.Vector3, r: number) {
    p.x = clamp(p.x, -HALF + r, HALF - r);
    p.z = clamp(p.z, -L + 1 + r, -0.4 - r);
    for (const s of this.solids) {
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      if (d < s.r + r && d > 0.001) {
        p.x = s.x + ((p.x - s.x) / d) * (s.r + r);
        p.z = s.z + ((p.z - s.z) / d) * (s.r + r);
      }
    }
  }

  /** Swing or shoot, whichever this one does. */
  private attack(f: Fighter, me: boolean) {
    const { sfx } = this.ctx;
    if (f.role === 'jedi' || f.role === 'general') {
      if (f.swingT >= 0 || f.cool > 0) return;
      f.swingT = 0;
      f.cool = f.role === 'general' ? 0.75 : 0.34;
      f.swung.clear();
      f.rig!.combo = (f.rig!.combo + 1) % 3;
      const foe = this.nearest(f, 4.4);
      if (foe) {
        f.face = this.angle(f, foe.pos);
        // a step in, so the blade reaches
        const gap = f.pos.distanceTo(foe.pos) - foe.r - 1.2;
        f.vel.set(Math.sin(f.face), 0, Math.cos(f.face)).multiplyScalar(clamp(gap * 7, 0, 11));
      }
      if (me || this.near(f)) sfx.swing(true);
      return;
    }
    if (f.cool > 0) return;
    const rapid = f.role === 'shield';
    f.cool = rapid ? 0.12 : 0.5;
    f.side *= -1;
    const foe = this.nearest(f, 20);
    if (foe) f.face += clamp(wrap(this.angle(f, foe.pos) - f.face), -0.5, 0.5);
    const a = f.face + (rapid ? rnd(-0.09, 0.09) : f === this.me ? 0 : rnd(-0.06, 0.06));
    const from = V().set(f.pos.x + Math.sin(a) * 0.9 + Math.cos(a) * 0.36 * f.side, 1.05 + f.y, f.pos.z + Math.cos(a) * 0.9 - Math.sin(a) * 0.36 * f.side);
    const v = V().set(Math.sin(a), 0, Math.cos(a)).multiplyScalar(rapid ? 17 : 21);
    this.shoot(from, v, f.team, rapid ? 0.34 : 1, f.e.id);
    if (f.rig) f.rig.gunUp = 0.35;
  }
  private near(f: Fighter) {
    return !this.me || f.pos.distanceTo(this.me.pos) < 13;
  }
  private shoot(p: THREE.Vector3, v: THREE.Vector3, team: Team, dmg: number, by: number) {
    const id = `${this.uid.slice(0, 6)}${this.shots++}`;
    this.bolt(id, p, v, team, dmg, by);
    this.net?.send({ t: 'shot', id, p: [p.x, p.y, p.z].map((n) => +n.toFixed(2)), v: [v.x, v.z].map((n) => +n.toFixed(2)), team, dmg, by });
  }
  private bolt(id: string, p: THREE.Vector3, v: THREE.Vector3, team: Team, dmg: number, by: number) {
    const m = new THREE.Group();
    const color = team === 'jedi' ? '#6ad0ff' : dmg < 0.5 ? '#ffb03c' : '#ff4a2e';
    const c = add(m, new THREE.CapsuleGeometry(0.05, dmg < 0.5 ? 0.3 : 0.5, 3, 8), neon('#fff6e8'), 0, 0, 0, false);
    c.rotation.x = Math.PI / 2;
    m.add(glow(color, dmg < 0.5 ? 0.75 : 1.05, 0.95));
    m.position.copy(p);
    m.rotation.y = Math.atan2(v.x, v.z);
    this.scene.add(m);
    this.bolts.set(id, { id, m, p: m.position, v: v.clone(), team, dmg, by, life: 2 });
    if (!this.me || p.distanceTo(this.me.pos) < 16) this.ctx.sfx.laser(team === 'bad');
  }
  private drop(b: Bolt) {
    this.scene.remove(b.m);
    this.bolts.delete(b.id);
  }

  private fly(dt: number) {
    for (const b of [...this.bolts.values()]) {
      b.life -= dt;
      b.p.addScaledVector(b.v, dt);
      const wall = Math.abs(b.p.x) > W / 2 - 0.3 || b.p.z > 0 || b.p.z < -L + 0.4;
      if (b.life <= 0 || wall || (b.p.y < 1.9 && this.solids.some((s) => Math.hypot(b.p.x - s.x, b.p.z - s.z) < s.r - 0.15))) {
        this.fx.burst(b.p, '#ffb14a', 4, 3, 0.05, 0.25);
        this.drop(b);
        continue;
      }
      for (const f of this.fighters.values()) {
        if (f.team === b.team || f.down || !this.mine(f)) continue;
        if (Math.hypot(b.p.x - f.pos.x, b.p.z - f.pos.z) > f.r + (f.role === 'shield' && f.guard > 0 ? 0.5 : 0.2)) continue;
        if (b.p.y > f.y + f.tall * 1.9 || b.p.y < f.y - 0.1) continue;
        this.struck(f, b);
        break;
      }
    }
  }
  /** A shot reaches one of ours. */
  private struck(f: Fighter, b: Bolt) {
    if (f.dodgeT >= 0) return;
    this.drop(b);
    this.net?.send({ t: 'gone', id: b.id });
    const front = Math.abs(wrap(Math.atan2(-b.v.x, -b.v.z) - f.face)) < 1.3;
    if ((f.act === 'block' && front) || (f.role === 'general' && f.act !== 'swing' && Math.random() < 0.5)) {
      // straight back at whoever fired
      f.guard -= 0.17 * Math.min(1, b.dmg + 0.15);
      if (f.guard <= 0) {
        f.guard = 0;
        f.broken = true;
      }
      const o = this.fighters.get(b.by);
      const v = o && !o.down ? V().copy(o.pos).sub(f.pos).setY(0).normalize() : V().copy(b.v).negate().normalize();
      this.ctx.sfx.block();
      this.fx.burst(b.p, '#cfe8ff', 8, 4, 0.05, 0.3);
      this.shoot(V().copy(b.p).addScaledVector(v, 0.6), v.multiplyScalar(22), f.team, Math.max(0.5, b.dmg), f.e.id);
      return;
    }
    if (f.role === 'shield' && f.guard > 0) {
      f.guard -= b.dmg * 0.24;
      f.hurtT = 0;
      this.ctx.sfx.block();
      this.fx.burst(b.p, '#8ad0ff', 8, 4, 0.05, 0.3);
      return;
    }
    this.hurt(f, b.dmg, b.by, b.p);
  }

  private hurt(f: Fighter, dmg: number, by: number, p: THREE.Vector3) {
    if (f.down || f.safe > 0) return;
    f.hp -= dmg;
    f.hurtT = 0;
    f.rig?.hitFlash();
    this.fx.burst(t1.copy(p).setY(f.y + 1), '#ffd27a', 8, 5, 0.06, 0.35);
    if (f === this.me) {
      this.shake = Math.max(this.shake, 0.4 + Math.min(1, dmg * 0.3));
      this.ctx.sfx.hurt();
    } else if (this.near(f)) this.ctx.sfx.hit();
    if (f.hp > 0.01) return;
    this.fall(f, by);
    this.net?.send({ t: 'ko', id: f.e.id, by });
  }
  private fall(f: Fighter, by: number) {
    f.down = true;
    f.back = 3;
    f.hp = 0;
    const p = t1.copy(f.pos).setY(f.tall);
    this.ctx.sfx.boom(f.role === 'general');
    if (f.team === 'bad') {
      this.fx.explode(p, f.role === 'general' ? 3 : 1.3);
      this.fx.burst(p, f.role === 'golden' ? '#c9a03c' : '#8a6a4a', 14, 5, 0.17, 1);
    } else this.fx.fireball(p, 3, f.e.color === 'rainbow' ? '#ffffff' : f.e.color, 0.5);
    if (f === this.me) {
      const k = this.fighters.get(by);
      this.ctx.ui.banner('Knocked out!', k ? `${k.e.owner ? k.e.name : ROLES[k.role].name} got you. Back in 3 seconds` : 'Back in 3 seconds');
      this.ctx.sfx.lose();
    } else if (by === this.me?.e.id) {
      this.float(f.pos, f.role === 'general' ? '+3' : '+1', '#ffd21f');
      this.ctx.sfx.pickup();
    }
    if (this.host) this.point(f);
  }
  private float(p: THREE.Vector3, s: string, color: string) {
    const v = t2.copy(p).setY(2).project(this.camera);
    this.ctx.ui.float((v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight, s, color);
  }

  // ---------- up close ----------

  /** A lightsaber beats any droid at once. Only the General takes more. */
  private cuts(f: Fighter) {
    const reach = f.role === 'general' ? 2.6 : 2.3;
    for (const o of this.fighters.values()) {
      if (o.team === f.team || o.down || f.swung.has(o.e.id)) continue;
      const d = f.pos.distanceTo(o.pos) - o.r;
      if (d > reach || Math.abs(f.y - o.y) > 1.6 || (d > 0.3 && Math.abs(wrap(this.angle(f, o.pos) - f.face)) > 1.25)) continue;
      f.swung.add(o.e.id);
      this.fx.fireball(t1.copy(o.pos).setY(1.1), 1.4, f.rig!.weapon!.color, 0.16);
      this.tell({ t: 'cut', to: o.e.id, by: f.e.id });
    }
  }
  /** A hit on somebody: handled here when it's ours, or sent to whoever plays it. */
  private tell(msg: { t: 'cut' | 'zap'; to: number; by: number }) {
    const o = this.fighters.get(msg.to);
    if (!o) return;
    if (this.mine(o)) this.touched(o, msg.t, msg.by);
    else this.net?.send(msg);
  }
  private touched(f: Fighter, how: 'cut' | 'zap', by: number) {
    const k = this.fighters.get(by);
    if (!k || f.down || f.dodgeT >= 0 || k.team === f.team || k.pos.distanceTo(f.pos) > 6) return;
    const front = Math.abs(wrap(this.angle(f, k.pos) - f.face)) < 1.4;
    if (f.act === 'block' && front) {
      f.guard -= how === 'cut' ? 0.3 : 0.2;
      if (f.guard <= 0) {
        f.guard = 0;
        f.broken = true;
      }
      this.ctx.sfx.perfect();
      this.fx.burst(t1.copy(f.pos).setY(1.2), '#ffffff', 12, 5, 0.06, 0.35);
      return;
    }
    f.vel.addScaledVector(t2.copy(f.pos).sub(k.pos).setY(0).normalize(), 7);
    if (how === 'zap') f.stunT = 0.6;
    this.hurt(f, how === 'zap' ? 1.5 : f.role === 'general' ? 1 : f.role === 'jedi' ? 2 : 99, by, f.pos);
  }
  /** The Golden Guard's staff. */
  private zap(f: Fighter) {
    f.shock = 1.6;
    f.swingT = 0;
    f.rig!.combo = 2;
    this.ctx.sfx.sizzle();
    this.fx.ring(t1.copy(f.pos).setY(0.08), 2.6, '#c86aff', 0.35);
    for (const o of this.fighters.values()) {
      if (o.team === f.team || o.down || f.pos.distanceTo(o.pos) > 2.9) continue;
      this.tell({ t: 'zap', to: o.e.id, by: f.e.id });
    }
  }
  private push(f: Fighter) {
    f.forceCool = 5;
    f.pushT = 0.35;
    f.swingT = -1;
    const foe = this.nearest(f, 9);
    if (foe) f.face = this.angle(f, foe.pos);
    this.net?.send({ t: 'push', by: f.e.id, face: +f.face.toFixed(2) });
    this.pushed(f, f.face);
  }
  /** Everybody works out what the Force does to their own fighters. */
  private pushed(f: Fighter, face: number) {
    if (this.near(f)) {
      this.ctx.sfx.force();
      this.shake = Math.max(this.shake, 0.35);
    }
    const d = t2.set(Math.sin(face), 0, Math.cos(face));
    for (let i = 0; i < 3; i++) this.fx.ring(t1.copy(f.pos).addScaledVector(d, 1 + i * 1.6).setY(0.07), 2.2 + i * 1.3, '#a8d8ff', 0.35 + i * 0.12);
    for (const o of this.fighters.values()) {
      if (o.team === f.team || o.down || o.dodgeT >= 0 || !this.mine(o)) continue;
      const far = o.pos.distanceTo(f.pos);
      if (far > 8.5 || (far > 3 && Math.abs(wrap(this.angle(f, o.pos) - face)) > 1)) continue;
      const big = o.role === 'general';
      o.vel.copy(o.pos).sub(f.pos).setY(0).normalize().multiplyScalar(big ? 7 : 15);
      if (!big) o.vy = 7;
      if (!big) o.y = Math.max(o.y, 0.02);
      o.stunT = big ? 0.3 : 1.1;
      o.swingT = -1;
      this.hurt(o, 1, f.e.id, o.pos);
    }
  }

  // ---------- bots ----------

  private incoming(f: Fighter): Bolt | undefined {
    let best: Bolt | undefined;
    let bd = 6;
    for (const b of this.bolts.values()) {
      if (b.team === f.team) continue;
      const d = Math.hypot(b.p.x - f.pos.x, b.p.z - f.pos.z);
      if (d < bd && t1.copy(f.pos).sub(b.p).dot(b.v) > 0) {
        bd = d;
        best = b;
      }
    }
    return best;
  }
  private think(f: Fighter, dt: number): Intent {
    const i: Intent = { ...IDLE };
    const foe = this.nearest(f);
    if (!foe || f.down) return i;
    f.mind -= dt;
    if (f.mind <= 0) {
      f.mind = rnd(0.5, 1.3);
      f.turn = Math.random() < 0.5 ? -1 : 1;
      f.alert = Math.random();
      f.jumpy = Math.random();
    }
    const d = f.pos.distanceTo(foe.pos);
    const a = this.angle(f, foe.pos);
    const fx = Math.sin(a);
    const fz = Math.cos(a);
    const melee = f.role === 'jedi' || f.role === 'general';
    let on = 1;
    let side = 0.35 * f.turn;
    if (!melee) {
      const want = f.role === 'shield' ? 8 : 10;
      on = d > want + 1.5 ? 1 : d < want - 3 ? -0.9 : 0;
      side = 0.75 * f.turn;
      // bursts, with a pause to get close in
      i.fire = d < 15 && f.alert > 0.3 && this.clear(f, foe);
      if (f.role === 'golden') {
        i.b = d < 2.7 && f.alert > 0.4;
        i.dodge = d < 3.4 && f.alert > 0.86;
      } else i.b = d < 4 && f.alert > 0.5;
    } else {
      const shot = this.incoming(f);
      if (f.role === 'jedi') i.b = !!shot && f.alert > 0.38 && d > 2.6;
      if (shot && f.alert < 0.1) i.dodge = true;
      i.fire = d < (f.role === 'general' ? 3.4 : 3) && f.alert > 0.25;
      i.force = d < 7 && d > 2.5 && f.alert > 0.85;
      if (d < 2) on = 0;
    }
    i.jump = f.jumpy > 0.93 && f.mind < 0.3 && f.y <= 0;
    i.x = fx * on + fz * side;
    i.z = fz * on - fx * side;
    // around the crates
    for (const s of this.solids) {
      const dx = f.pos.x - s.x;
      const dz = f.pos.z - s.z;
      const l = Math.hypot(dx, dz);
      if (l > s.r + 1.4) continue;
      i.x += (dx / l) * 0.6 + (dz / l) * 0.9 * f.turn;
      i.z += (dz / l) * 0.6 - (dx / l) * 0.9 * f.turn;
    }
    const l = Math.hypot(i.x, i.z);
    if (l > 1) {
      i.x /= l;
      i.z /= l;
    }
    // a little slower than people
    i.x *= 0.82;
    i.z *= 0.82;
    return i;
  }
  private clear(a: Fighter, b: Fighter) {
    const dx = b.pos.x - a.pos.x;
    const dz = b.pos.z - a.pos.z;
    const l2 = dx * dx + dz * dz || 1;
    return !this.solids.some((s) => {
      const k = clamp(((s.x - a.pos.x) * dx + (s.z - a.pos.z) * dz) / l2, 0, 1);
      return Math.hypot(a.pos.x + dx * k - s.x, a.pos.z + dz * k - s.z) < s.r - 0.2;
    });
  }

  // ---------- on screen ----------

  /** Somebody else's fighter: glide to where they say it is. */
  private follow(f: Fighter, dt: number) {
    f.goal.addScaledVector(f.vel, dt);
    const far = f.pos.distanceTo(f.goal);
    f.pos.lerp(f.goal, far > 6 ? 1 : 1 - Math.exp(-14 * dt));
    f.face += wrap(f.goalFace - f.face) * (1 - Math.exp(-16 * dt));
    if (f.act === 'swing') f.at = Math.min(1, f.at + dt / 0.32);
    if (f.act === 'roll') f.at = (f.at + dt / 0.42) % 1;
    if (f.act === 'dead') f.at += dt;
  }
  private show(f: Fighter, dt: number) {
    f.root.position.set(f.pos.x, f.y, f.pos.z);
    const speed = Math.min(1, f.vel.length() / STATS[f.role].speed);
    if (f.rig) {
      f.rig.root.rotation.y = f.face;
      f.rig.pose(dt, f.act === 'swing' || f.act === 'roll' ? 0 : speed, f.act, Math.min(1, f.at));
    }
    if (f.roller) {
      f.roller.group.rotation.y = f.face;
      f.roller.pose(this.time + f.e.id, speed, f.act === 'roll', f.act === 'shoot');
      f.bubble!.visible = !f.down && f.guard > 0 && f.act !== 'roll';
      (f.bubble!.material as THREE.MeshBasicMaterial).opacity = 0.02 + f.guard * 0.06;
    }
    f.trails.forEach((t) => t.update(f.act === 'swing' && f.at < 0.8, 0.5));
    if (f.rig?.weapon && f.e.color === 'rainbow' && f.role === 'jedi') f.rig.weapon.setColor(new THREE.Color().setHSL((this.time * 0.35) % 1, 1, 0.6));
    f.root.visible = f.down ? f.team === 'jedi' && f.at < 1 : f.safe <= 0 || !this.mine(f) || Math.floor(this.time * 12) % 2 === 0;
    if (f.tag) f.tag.visible = !f.down;
  }
  /** Lightsabers near the middle of the picture light up the floor. */
  private shine() {
    const near = [...this.fighters.values()].filter((f) => f.rig && f.role !== 'golden' && !f.down).sort((a, b) => a.pos.distanceTo(this.aim) - b.pos.distanceTo(this.aim));
    this.lights.forEach((l, i) => {
      const f = near[i];
      l.intensity = f ? 7 : 0;
      if (!f) return;
      f.rig!.tip.getWorldPosition(l.position);
      l.color.copy(f.rig!.weapon!.color);
    });
  }

  // ---------- score and messages ----------

  /** Host only. */
  private point(f: Fighter) {
    if (this.over) return;
    const team: Team = f.team === 'jedi' ? 'bad' : 'jedi';
    this.score[team] = Math.min(GOAL, this.score[team] + (f.role === 'general' ? 3 : 1));
    this.net?.send({ t: 'score', s: this.score });
    this.scored();
  }
  private scored() {
    this.showScore();
    const win = (['jedi', 'bad'] as const).find((t) => this.score[t] >= GOAL);
    if (win) this.finish(win);
    else if (this.host && this.score.jedi >= 10 && ![...this.fighters.values()].some((f) => f.role === 'general')) this.onGeneral();
  }
  /** Host: the Jedi are winning, so the General comes to help. */
  onGeneral: () => void = () => {};
  general() {
    this.ctx.ui.banner(CAPTAINS[0].name, 'He is worth 3 points');
    this.ctx.ui.say(CAPTAINS[0].name, CAPTAINS[0].line, 4);
  }
  private finish(win: Team) {
    if (this.over) return;
    this.over = 0.01;
    this.winner = win;
    this.ctx.ui.banner(win === 'jedi' ? 'The Jedi win!' : 'The bad guys win!', `${this.score.jedi} to ${this.score.bad}`);
    if (!this.me || this.me.team === win) this.ctx.sfx.fanfare();
    else this.ctx.sfx.lose();
  }
  get scores() {
    return this.score;
  }

  /** From another device. Nothing in here is trusted to be the right shape. */
  receive(from: string, m: Record<string, unknown>) {
    const at = (v: unknown) => (typeof v === 'number' ? this.fighters.get(v) : undefined);
    const arr = (v: unknown) => (Array.isArray(v) ? (v as unknown[]) : []);
    if (m.t === 's') {
      for (const row of arr(m.f).slice(0, 16)) {
        const a = arr(row);
        const f = at(a[0]);
        if (!f || this.mine(f) || (this.host && f.e.owner !== from)) continue;
        f.goal.set(num(a[1], -W, W), 0, num(a[2], -L, 0));
        f.y = num(a[3], 0, 6);
        f.goalFace = num(a[4]);
        const act = ACTS[Math.round(num(a[5], 0, ACTS.length - 1))] ?? 'none';
        if (act !== f.act || act !== 'swing') f.at = num(a[6], 0, 3);
        f.act = act;
        f.hp = num(a[7], 0, 20);
        f.guard = num(a[8], 0, 1);
        const was = f.down;
        f.down = a[9] === 1;
        f.vel.set(num(a[10], -20, 20), 0, num(a[11], -20, 20));
        if (f.rig) f.rig.combo = num(a[12], 0, 3);
        if (was && !f.down) f.pos.copy(f.goal);
      }
    } else if (m.t === 'shot') {
      const p = arr(m.p);
      const v = arr(m.v);
      if (typeof m.id !== 'string' || this.bolts.has(m.id) || this.bolts.size > 200) return;
      this.bolt(m.id, V().set(num(p[0], -W, W), num(p[1], 0, 6), num(p[2], -L, 0)), V().set(num(v[0], -30, 30), 0, num(v[1], -30, 30)), m.team === 'jedi' ? 'jedi' : 'bad', num(m.dmg, 0, 2), num(m.by));
    } else if (m.t === 'gone') {
      const b = this.bolts.get(String(m.id));
      if (b) {
        this.fx.burst(b.p, '#ffd27a', 6, 4, 0.05, 0.3);
        this.drop(b);
      }
    } else if (m.t === 'cut' || m.t === 'zap') {
      const f = at(m.to);
      if (f && this.mine(f)) this.touched(f, m.t, num(m.by));
    } else if (m.t === 'push') {
      const f = at(m.by);
      if (f) this.pushed(f, num(m.face));
    } else if (m.t === 'ko') {
      const f = at(m.id);
      if (f && !this.mine(f) && (!this.host || f.e.owner === from) && !(f.down && f.back > 2.5)) this.fall(f, num(m.by));
    } else if (m.t === 'score' && !this.host && m.s && typeof m.s === 'object') {
      const s = m.s as Record<string, unknown>;
      this.score = { jedi: num(s.jedi, 0, GOAL), bad: num(s.bad, 0, GOAL) };
      this.scored();
    }
  }

  dispose() {
    this.ctx.sfx.hum(0);
    this.ctx.ui.arrow(null);
    this.ctx.ui.meter(null);
    disposeScene(this.scene);
  }
}
