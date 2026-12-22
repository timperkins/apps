// The first chapter: a young boy learns to defend himself, and earns his lightsaber.
import * as THREE from 'three';
import { Ground, type Ctx, type Enemy } from './ground';
import { glow } from './fx';
import { add, LOOKS, makeSaber, mat, Rig, type Look, type Weapon } from './models';
import { THEMES } from './places';
import { MASTER } from './story';

type Lesson = 'walk' | 'block' | 'perfect' | 'dodge' | 'spar' | 'saber' | 'over';

const NEED = { block: 4, perfect: 3, dodge: 3 };

export class Training extends Ground {
  private lesson: Lesson = 'walk';
  private t = 0;
  private got = 0;
  private misses = 0;
  private skill = 0;
  private shown = 0;
  private coach?: Enemy;
  private master = new Rig(LOOKS.master as Look);
  private saberStand?: THREE.Group;
  private standSaber?: Weapon;
  private rose = 0;
  private touched = false;
  /** Called when the player reaches the lightsaber. */
  onSaber: () => void = () => {};

  constructor(private c: Ctx) {
    super(c, {
      title: 'Learn to defend yourself', sub: 'You are a young boy in a quiet valley', theme: { ...THEMES.dojo, speckRise: 0.2 }, width: 16, tough: 1,
      rooms: [{ len: 20, waves: [] }], end: 'none', goal: '',
    }, { young: true });
    this.safe = true;
    this.master.root.position.set(-3.2, 0, -15.6);
    this.master.root.rotation.y = 0.35;
    this.scene.add(this.master.root);
    // training ring
    for (const [r, c2] of [[5.6, '#5e4a36'], [5.35, '#b89a6e']] as const) {
      const d = add(this.scene, new THREE.CylinderGeometry(r, r, 0.04, 64), mat(c2, 0, 0.95, false, 'ground'), 0, 0.005 + (r < 5.5 ? 0.008 : 0), -10);
      d.castShadow = false;
    }
    this.onBlock = (perfect, bolt) => this.blocked(perfect, bolt);
    this.onHurt = () => {
      this.misses++;
      if (this.misses % 3 === 0) this.hint();
    };
  }

  private say(s: string, secs = 5) {
    this.c.ui.say(MASTER, s, secs);
  }
  private hint() {
    if (this.lesson === 'block') this.say('Hold the BLOCK button and keep holding it.');
    if (this.lesson === 'perfect') this.say('Wait for the white flash. Then press BLOCK.');
    if (this.lesson === 'dodge') this.say('Run out of the red circle, or press DODGE!');
  }

  private go(l: Lesson) {
    this.lesson = l;
    this.t = 0;
    this.got = 0;
    this.misses = 0;
    const { ui, sfx } = this.c;
    if (this.coach && this.coach.state !== 'dead') {
      this.scene.remove(this.coach.root);
      this.enemies = this.enemies.filter((e) => e !== this.coach);
      this.fx.fireball(this.coach.pos.clone().setY(1), 2.5, '#ffd9a0');
    }
    this.coach = undefined;
    const put = (k: 'drone' | 'trainer' | 'brute') => {
      this.coach = this.spawn(k, 0, -13);
      this.coach.idle = true;
      this.coach.hp = this.coach.max = 999;
    };
    if (l !== 'walk') sfx.good();
    if (l === 'block') {
      put('drone');
      this.say('First lesson. Hold BLOCK and stop its shots!');
      ui.glow('b');
    } else if (l === 'perfect') {
      put('trainer');
      this.say('Now the perfect block. Press BLOCK right at the white flash!', 6);
      ui.glow('b');
    } else if (l === 'dodge') {
      put('brute');
      this.say('Some hits are too big to block. Get out of the red circle!', 6);
      ui.glow('c');
    } else if (l === 'spar') {
      this.say('You can defend yourself. Now hit back! Beat all three.', 6);
      ui.glow('a');
      for (const x of [-3, 0, 3]) this.spawn('trainer', x, -14);
    } else if (l === 'saber') {
      ui.glow(null);
      ui.meter(null);
      this.say('You are really good at defending yourself. Take your lightsaber!', 7);
      ui.objective('Take your lightsaber!');
      sfx.fanfare();
      this.raise();
    }
    this.label();
  }
  private label() {
    const { ui } = this.c;
    const left = (a: string, n: number) => ui.objective(`${a} ${Math.min(this.got, n)} of ${n}`);
    if (this.lesson === 'walk') ui.objective('Walk into the ring');
    if (this.lesson === 'block') left('Block the shots:', NEED.block);
    if (this.lesson === 'perfect') left('Perfect blocks:', NEED.perfect);
    if (this.lesson === 'dodge') left('Dodge the slams:', NEED.dodge);
    if (this.lesson === 'spar') ui.objective('Beat the training robots!');
  }

  private blocked(perfect: boolean, bolt: boolean) {
    if (this.lesson === 'block' && bolt) this.score(NEED.block);
    else if (this.lesson === 'perfect') {
      if (perfect) this.score(NEED.perfect);
      else if (++this.misses % 2 === 0) {
        // nearly there: a few ordinary blocks in a row count too, so nobody gets stuck
        if (this.misses >= 6) this.score(NEED.perfect);
        else this.say('Good, but too early. Let go, then press at the flash.', 4);
      }
    }
  }
  private score(need: number) {
    this.got++;
    this.skill += 0.25 / need;
    this.label();
    this.c.sfx.pickup();
    if (this.got >= need) this.t = -1.1;
  }

  private raise() {
    const g = (this.saberStand = new THREE.Group());
    add(g, new THREE.CylinderGeometry(0.5, 0.7, 1, 8), mat('#6e5a45', 0, 0.9, true), 0, 0.5, 0);
    const s = (this.standSaber = makeSaber('#ffffff', 0.9));
    s.group.rotation.x = -Math.PI / 2;
    s.group.position.y = 1.35;
    g.add(s.group);
    const gl = glow('#cfefff', 4, 0.45);
    gl.position.y = 1.8;
    g.add(gl);
    g.position.set(0, -2.6, -12);
    this.scene.add(g);
  }

  override director(dt: number) {
    this.t += dt;
    const { ui } = this.c;
    this.shown += (this.skill - this.shown) * (1 - Math.exp(-5 * dt));
    if (this.lesson !== 'saber' && this.lesson !== 'over') ui.meter('DEFENSE SKILL', this.shown);
    const away = this.master.root.position;
    this.master.root.rotation.y = Math.atan2(this.pos.x - away.x, this.pos.z - away.z);
    this.master.pose(dt, 0, 'none', 0);
    const c = this.coach;

    if (this.lesson === 'walk') {
      this.point(new THREE.Vector3(0, 0.6, -9));
      if (this.t > 0.8 && this.t - dt <= 0.8) {
        this.label();
        this.say('Come into the ring, young one.');
      }
      if (Math.hypot(this.pos.x, this.pos.z + 9) < 2.8) {
        ui.arrow(null);
        this.go('block');
      }
    } else if (this.lesson === 'block' || this.lesson === 'perfect' || this.lesson === 'dodge') {
      const need = NEED[this.lesson];
      if (this.got >= need) {
        if (this.t >= 0) this.go(this.lesson === 'block' ? 'perfect' : this.lesson === 'perfect' ? 'dodge' : 'spar');
        return;
      }
      if (!c || c.state !== 'chase') {
        // one slam is over: count it if it missed
        if (this.lesson === 'dodge' && c?.state === 'rest' && !this.touched) {
          this.touched = true;
          if (this.misses === this.missesAt) this.score(need);
        }
        return;
      }
      // keep the robot in reach
      const d = Math.hypot(c.pos.x - this.pos.x, c.pos.z - this.pos.z);
      const want = this.lesson === 'block' ? 5.5 : 1.8;
      if (d > want) {
        c.pos.x += ((this.pos.x - c.pos.x) / d) * 3 * dt;
        c.pos.z += ((this.pos.z - c.pos.z) / d) * 3 * dt;
      } else if (this.t > (this.lesson === 'block' ? 2.2 : 2.4)) {
        this.t = 0;
        this.touched = false;
        this.missesAt = this.misses;
        this.begin(c);
      }
    } else if (this.lesson === 'spar') {
      const left = this.enemies.filter((e) => e.state !== 'dead').length;
      this.skill = 0.75 + (3 - left) / 12;
      if (!left && this.t > 1.5) this.go('saber');
    } else if (this.lesson === 'saber' && this.saberStand) {
      this.rose = Math.min(1, this.rose + dt * 0.7);
      this.saberStand.position.y = -2.6 * (1 - this.rose) ** 2;
      this.standSaber!.group.rotation.z = this.t;
      this.point(new THREE.Vector3(0, 2.4, -12));
      if (this.rose >= 1 && Math.hypot(this.pos.x, this.pos.z + 12) < 1.7) {
        this.lesson = 'over';
        ui.arrow(null);
        this.onSaber();
      }
    }
  }
  private missesAt = 0;

  override dispose() {
    this.c.ui.glow(null);
    super.dispose();
  }
}
