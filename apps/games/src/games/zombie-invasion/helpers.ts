// The cure (Tim's pick from the hooks list): once a wave you can cure a zombie. It turns back into the person it used to
// be, and they stay to help: grandma with a bat, a chef, a builder and more. No DOM here, the host runs this.
import type { Character } from '../../hub/character';
import { FLOOR_Y, HALF, PIT, floorAt } from './map';
import { ITEMS, OBJ, ZK, ZOMBIES, maxHp, nextStep, step, toughness, type Body, type Host, type O, type Z } from './sim';

export const JOB = { grandma: 0, chef: 1, builder: 2, farmer: 3, singer: 4, kid: 5, strong: 6, scientist: 7 } as const;
export interface Job { key: string; icon: string; name: string; names: string[]; about: string; thanks: string; lines: string[]; look: Character; size: number; speed: number }
const look = (o: Partial<Character>): Character => ({
  skin: '#f2c9a0', face: 'happy', hair: 'short', hairColor: '#5a3618', shirt: 'tee', shirtColor: '#3c7be0', pants: 'pants', pantsColor: '#3a3f4a', shoes: '#ffffff',
  hat: 'none', hatColor: '#e0443c', necklace: 'none', cape: 'none', capeColor: '#e0443c', glasses: 'none', bg: '#4fc3f7', ...o,
});
export const JOBS: Job[] = [
  { key: 'grandma', icon: '👵', name: 'Grandma', names: ['Grandma Rosa', 'Granny Pat', 'Grandma June', 'Nana Bea'], about: 'chases zombies with her bat', size: 0.92, speed: 4.6,
    thanks: 'Oh my, I was a zombie? Where is my bat?', lines: ['Shoo! Shoo!', 'Get off my lawn!', 'Bonk!', 'In my day we had manners!'],
    look: look({ hair: 'curly', hairColor: '#d8d8d8', glasses: 'round', shirt: 'jacket', shirtColor: '#b58ad8', pants: 'skirt', pantsColor: '#7a4a9a', necklace: 'pearls', shoes: '#ff7eb6' }) },
  { key: 'chef', icon: '👨‍🍳', name: 'Chef', names: ['Chef Marco', 'Chef Lin', 'Chef Dot', 'Chef Gus'], about: 'throws hot pizza to whoever is hurt', size: 1, speed: 3.4,
    thanks: 'I smell like old cheese! Who wants pizza?', lines: ['Order up!', 'Extra cheese!', 'Eat something!', 'Hot hot hot!'],
    look: look({ skin: '#e0a878', hairColor: '#2a1a10', shirt: 'jacket', shirtColor: '#ffffff', pantsColor: '#3a3f4a', necklace: 'scarf', shoes: '#1a1a1a' }) },
  { key: 'builder', icon: '👷', name: 'Builder', names: ['Builder Sam', 'Builder Jo', 'Builder Kit', 'Builder Max'], about: 'fixes your things and puts up a free barricade every wave', size: 1.04, speed: 3.6,
    thanks: 'Whoa. Who broke all of this? I can fix it!', lines: ['Good as new!', 'Measure twice!', 'Who broke this?', 'Tap tap tap!'],
    look: look({ skin: '#9a6440', hairColor: '#2a1a10', shirt: 'tee', shirtColor: '#f08a3a', pants: 'overalls', pantsColor: '#2c3e66', shoes: '#8a5a2b' }) },
  { key: 'farmer', icon: '🧑‍🌾', name: 'Farmer', names: ['Farmer Hank', 'Farmer Lou', 'Farmer Fern', 'Farmer Ty'], about: 'throws splashy tomatoes that slow zombies down', size: 1, speed: 3.2,
    thanks: 'Well howdy! My tomatoes must be ripe by now.', lines: ['Fresh tomatoes!', 'Yeehaw!', 'Splat!', 'Eat your veggies!'],
    look: look({ hairColor: '#e8c66a', hair: 'ponytail', hat: 'cowboy', hatColor: '#e8c66a', shirt: 'stripes', shirtColor: '#e0443c', pants: 'overalls', pantsColor: '#3c7be0', shoes: '#8a5a2b' }) },
  { key: 'singer', icon: '🎤', name: 'Pop Star', names: ['Stella Star', 'DJ Moonbeam', 'Ruby Rock', 'Melody Jet'], about: 'sings so well that zombies stop and dance', size: 1, speed: 3.4,
    thanks: 'My fans! I missed you! One, two, three, four!', lines: ['🎵 La la laaa!', 'Everybody dance!', '🎵 Shake it, zombies!', 'Louder!'],
    look: look({ skin: '#c68a5a', face: 'cool', hair: 'afro', hairColor: '#ff7eb6', glasses: 'sun', shirt: 'suit', shirtColor: '#9a5ae0', pantsColor: '#9a5ae0', necklace: 'gold', cape: 'cape', capeColor: '#f0c43a' }) },
  { key: 'kid', icon: '⚽', name: 'Soccer Kid', names: ['Pip', 'Zuri', 'Leo', 'Nia'], about: 'kicks soccer balls at zombies, super fast', size: 0.78, speed: 5,
    thanks: 'Did we win the game? Kick it to me!', lines: ['GOAL!', 'Pass it!', 'Nothing but net!', 'Again! Again!'],
    look: look({ skin: '#6b4428', face: 'grin', hair: 'spiky', hairColor: '#2a1a10', shirt: 'stripes', shirtColor: '#3cb85a', pants: 'shorts', pantsColor: '#ffffff', shoes: '#e0443c' }) },
  { key: 'strong', icon: '💪', name: 'Strong One', names: ['Big Bo', 'Mighty Mo', 'Tiny', 'Titan Tess'], about: 'picks zombies up and throws them off the platform', size: 1.4, speed: 3.6,
    thanks: 'Tiny feels much better now. Tiny help!', lines: ['Up you go!', 'Bye bye!', 'Too easy!', 'Wheee!'],
    look: look({ hair: 'none', face: 'calm', shirt: 'tank', shirtColor: '#e0443c', pants: 'shorts', pantsColor: '#1a1a1a', necklace: 'medal' }) },
  { key: 'scientist', icon: '🧑‍🔬', name: 'Scientist', names: ['Dr. Beaker', 'Dr. Yun', 'Dr. Quill', 'Dr. Ada'], about: 'mixes you one more cure every wave', size: 1, speed: 3.2,
    thanks: 'Fascinating! Hand me your cure, I can make more!', lines: ['Bubble bubble!', 'For science!', 'Almost ready!', 'Eureka!'],
    look: look({ skin: '#f6d7b8', hair: 'wavy', hairColor: '#ffffff', glasses: 'round', shirt: 'jacket', shirtColor: '#ffffff', pantsColor: '#2fbfb0', necklace: 'bowtie' }) },
];

export interface Helper { id: number; job: number; owner: number; lv: number; body: Body; yaw: number; cd: number; act: number; talkAt: number; hx: number; hz: number; /** The builder's free barricade for this wave. */ built: number }
/** One helper in a snapshot: id, job, x, y, z, yaw (x100), busy, level. */
export const HS = 8;
export const MAX_HELPERS = 12;
export const CURE_REACH = 5;
export const helperName = (id: number, job: number) => JOBS[job].names[id % JOBS[job].names.length];

/** Which zombie a cure would hit: the closest one in front of you (or right next to you). The Colossus is too big to cure. */
export function cureTarget<T extends { kind: number; x: number; y: number; z: number }>(list: Iterable<T>, x: number, y: number, z: number, yaw: number): T | null {
  let best: T | null = null, bd = CURE_REACH;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  for (const o of list) {
    if (o.kind === ZK.colossus) continue;
    const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz);
    if (d >= bd || Math.abs(o.y - y) > 2.5 || (d > 1.6 && (dx * fx + dz * fz) / d < 0.4)) continue;
    bd = d; best = o;
  }
  return best;
}

/** Who a zombie used to be. Giants are always the Strong One, and you meet everyone once before anybody comes twice. */
export function jobFor(kind: number, have: Helper[], rnd = Math.random) {
  if (kind === ZK.giant) return JOB.strong;
  const n = (j: number) => have.filter((h) => h.job === j).length;
  if (kind === ZK.runner && !n(JOB.kid)) return JOB.kid;
  if (!have.length) return JOB.grandma;
  const pool = [JOB.grandma, JOB.chef, JOB.builder, JOB.farmer, JOB.singer, JOB.kid, JOB.scientist];
  const low = Math.min(...pool.map(n)), left = pool.filter((j) => n(j) === low);
  // the three from Tim's idea come first
  const first = left.filter((j) => j <= JOB.builder);
  const from = low === 0 && first.length ? first : left;
  return from[Math.floor(rnd() * from.length)];
}

export function addHelper(h: Host, z: Z, owner: number): { helper: Helper; fresh: boolean } {
  const job = jobFor(z.kind, h.helpers);
  if (h.helpers.length >= MAX_HELPERS) {
    // a full house: the newest cure makes one of your helpers better at their job
    const helper = [...h.helpers].sort((a, b) => a.lv - b.lv)[0];
    helper.lv++;
    return { helper, fresh: false };
  }
  // they stay near the middle, each in their own spot
  const n = h.helpers.length, a = n * 2.4, r = 5 + (n % 3) * 2.5;
  // cured on a zombie ramp: they walk up by themselves
  const helper: Helper = { id: h.nextHelper++, job, owner, lv: 1, body: { x: z.x, y: z.y, z: z.z, vy: 0, ground: true }, yaw: z.yaw, cd: h.now() + 1.5, act: 0, talkAt: h.now() + 9 + Math.random() * 9, hx: Math.cos(a) * r, hz: 6 + Math.sin(a) * r, built: 0 };
  h.helpers.push(helper);
  return { helper, fresh: true };
}

const up = (z: Z) => z.y > PIT.y - 1.2;

export function helperTick(h: Host, t: number, dt: number) {
  for (const o of h.helpers) {
    const J = JOBS[o.job], b = o.body, k = (1 + 0.35 * (o.lv - 1)) * toughness(Math.max(1, h.wave));
    /** The closest zombie on the platform, up to `max` away. */
    const near = (max: number) => {
      let best: Z | null = null, bd = max;
      for (const z of h.zombies.values()) { const d = Math.hypot(z.x - b.x, z.z - b.z) + Math.abs(z.y - b.y) * 1.5; if (d < bd && up(z)) { bd = d; best = z; } }
      return best;
    };
    const say = (chance = 0.25) => { if (t > o.talkAt && Math.random() < chance) { o.talkAt = t + 9 + Math.random() * 12; h.fx({ k: 'say', x: b.x, y: b.y + 2.3 * J.size, z: b.z, s: J.lines[Math.floor(Math.random() * J.lines.length)] }); } };
    const toss = (x: number, y: number, z: number, item: string) => { o.act = t + 0.45; o.yaw = Math.atan2(x - b.x, z - b.z); h.fx({ k: 'toss', x: b.x, y: b.y + 1.2 * J.size, z: b.z, a: [x, y, z], s: item }); };
    let tx = o.hx, ty = FLOOR_Y, tz = o.hz, stop = 0.6, run = 1;

    if (o.job === JOB.grandma || o.job === JOB.strong) {
      const z = near(26);
      if (z) {
        tx = z.x; ty = z.y; tz = z.z; stop = 1; run = 1;
        const d = Math.hypot(z.x - b.x, z.z - b.z);
        if (d < 1.5 + ZOMBIES[z.kind].r && Math.abs(z.y - b.y) < 1.6 && t >= o.cd) {
          o.yaw = Math.atan2(z.x - b.x, z.z - b.z);
          o.act = t + 0.4;
          if (o.job === JOB.grandma) {
            o.cd = t + 0.8;
            h.fx({ k: 'swing', x: b.x, y: b.y, z: b.z, c: -1 });
            z.body.x += Math.sin(o.yaw) * 0.5; z.body.z += Math.cos(o.yaw) * 0.5;
            h.hurt(z, 24 * k, o.owner, 0.5);
          } else {
            o.cd = t + 2.4;
            // whee! over the edge
            const away = Math.abs(b.x) > Math.abs(b.z) ? [Math.sign(b.x) * (HALF + 8), b.z] : [b.x, Math.sign(b.z || 1) * (HALF + 8)];
            h.fx({ k: 'toss', x: z.x, y: z.y + 1.5, z: z.z, a: [away[0], -4, away[1]], s: '🧟' });
            h.hurt(z, 190 * k, o.owner, 0.5);
          }
          say();
        }
      }
    } else if (o.job === JOB.chef) {
      if (t >= o.cd) {
        const p = [...h.players.values()].filter((q) => !q.dead && q.hp < maxHp(q.hpLv) * 0.9 && Math.hypot(q.x - b.x, q.z - b.z) < 32).sort((q, r) => q.hp / maxHp(q.hpLv) - r.hp / maxHp(r.hpLv))[0];
        if (p) {
          o.cd = t + 5;
          p.hp = Math.min(maxHp(p.hpLv), p.hp + 12 + maxHp(p.hpLv) * 0.08 * (1 + 0.35 * (o.lv - 1)));
          toss(p.x, p.y + 1.2, p.z, '🍕');
          say(0.4);
        }
      }
    } else if (o.job === JOB.builder) {
      if (h.phase === 'wave' && o.built !== h.wave && t >= o.cd) { o.built = h.wave; barricadeFor(h, o); }
      let broken: { o: O; d: number } | null = null;
      for (const q of h.objs.values()) if (q.type !== OBJ.bomb && q.hp < q.max * 0.95) { const d = Math.hypot(q.x - b.x, q.z - b.z); if (!broken || d < broken.d) broken = { o: q, d }; }
      if (broken) {
        const q = broken.o;
        tx = q.x; ty = q.y; tz = q.z; stop = 1.9;
        if (broken.d < 2.4) {
          o.act = t + 0.2; o.yaw = Math.atan2(q.x - b.x, q.z - b.z);
          q.hp = Math.min(q.max, q.hp + q.max * 0.09 * (1 + 0.35 * (o.lv - 1)) * dt);
          if (t >= o.cd) { o.cd = t + 0.7; h.fx({ k: 'tap', x: q.x, y: q.y + 1, z: q.z }); say(0.12); }
        }
      }
    } else if (o.job === JOB.singer) {
      const z = near(20);
      if (z && t >= o.cd - 2) { tx = z.x; ty = z.y; tz = z.z; stop = 5; }
      if (z && t >= o.cd && Math.hypot(z.x - b.x, z.z - b.z) < 7) {
        o.cd = t + 11; o.act = t + 3.2;
        for (const q of h.zombies.values()) if (Math.hypot(q.x - b.x, q.z - b.z) < 9 && Math.abs(q.y - b.y) < 3) q.dance = t + 3 + 0.4 * (o.lv - 1);
        h.fx({ k: 'sing', x: b.x, y: b.y + 1.6, z: b.z, r: 9 });
        say(1);
      }
    } else if (o.job === JOB.scientist) {
      if (h.phase === 'wave' && o.built !== h.wave) {
        o.built = h.wave;
        const p = h.players.get(o.owner) ?? [...h.players.values()][0];
        if (p) { p.cures += 1; h.touchMe(p.id); toss(p.x, p.y + 1.2, p.z, '🧪'); }
        say(1);
      }
    } else if (t >= o.cd) {
      // the farmer and the kid throw (or kick) things from where they stand
      const kid = o.job === JOB.kid, z = near(kid ? 20 : 17);
      if (z) {
        o.cd = t + (kid ? 1.1 : 1.9);
        toss(z.x, z.y + 1, z.z, kid ? '⚽' : '🍅');
        if (kid) h.hurt(z, 20 * k, o.owner, 0.5);
        else for (const q of [...h.zombies.values()]) if (Math.hypot(q.x - z.x, q.z - z.z) < 2.6) { q.slow = t + 3; h.hurt(q, 13 * k, o.owner, 0.5); }
        say(0.12);
      }
    }

    const [wx, wz] = nextStep(b.x, b.y, b.z, tx, ty, tz);
    let mx = wx - b.x, mz = wz - b.z;
    const far = Math.hypot(tx - b.x, tz - b.z), ml = Math.hypot(mx, mz);
    const go = far > stop && ml > 0.2;
    if (ml > 0.01) { mx /= ml; mz /= ml; }
    if (go && o.act < t) o.yaw = Math.atan2(mx, mz);
    // out on the dirt they walk like anybody; once they're up on the platform they stay on it
    const onTop = b.y > FLOOR_Y - 2;
    step(b, go ? mx : 0, go ? mz : 0, false, J.speed * run, dt, onTop);
  }
}

/** The builder's present: a free barricade at the top of a zombie ramp. */
function barricadeFor(h: Host, o: Helper) {
  const item = ITEMS[OBJ.barricade], taken = (x: number, z: number) => [...h.objs.values()].some((q) => Math.hypot(q.x - x, q.z - z) < 1.9);
  if ([...h.objs.values()].filter((q) => q.type === OBJ.barricade && q.owner < 0).length >= 8) return;
  const spots: [number, number, number][] = [];
  for (const off of [-2.1, 2.1, 0]) spots.push([off, HALF - 3, 0], [12 + off, -HALF + 3, 0], [HALF - 3, 6 + off, Math.PI / 2]);
  const spot = spots.find(([x, z]) => !taken(x, z));
  if (!spot) return;
  const [x, z, rot] = spot;
  h.addObj({ type: item.type, x, y: floorAt(x, z), z, rot, hp: item.hp, max: item.hp, owner: -1, cd: 0, aim: rot });
  h.fx({ k: 'tap', x, y: 1, z });
  h.toast(`👷 ${helperName(o.id, o.job)} put up a free barricade!`);
}
