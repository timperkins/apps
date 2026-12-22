// npm run emberwake-check: plays Emberwake's whole story headless with two pretend Lightbearers who stand where
// they need to and swing at the closest shadow, and checks every step happens: lanterns painting color, Ember Lamps,
// Gloom Hearts, the three shrines, the Umbral King and the ending. It also checks a friend's light map matches the
// host's, and that a saved world loads back the same.
import { Host, type ToFriend } from '../src/games/emberwake/sim';
import { LightMap, landMask } from '../src/games/emberwake/light';
import { EK } from '../src/games/emberwake/data';
import { CHAIN_SPOTS, CRATER, HEARTS, LAMPS, NPCS, SHRINES, SMOTHER_R, VILLAGE, WATER, groundAt } from '../src/games/emberwake/world';

const fail = (why: string) => { console.error('✗', why); process.exit(1); };
const ok = (what: string) => console.log('✓', what);

const h = new Host();
const a = h.join('Ava', {}, { role: 0, lv: 1, xp: 0 });
const b = h.join('Ben', {}, { role: 2, lv: 1, xp: 0 });
// a friend's copy of the light map, built only from what the host sends
const friend = new LightMap();
let ended = false;
const drain = () => {
  for (const { to, m } of h.out.splice(0)) {
    const f = m as ToFriend;
    if (f.t === 'story') ended = true;
    if (to !== -1 && to !== b) continue;
    if (f.t === 'litall') friend.load(f.b64);
    if (f.t === 'lit') for (let i = 0; i < f.ops.length; i += 4) friend.paint(f.ops[i] / 2, f.ops[i + 1] / 2, f.ops[i + 2] / 2, f.ops[i + 3]);
  }
};
const run = (secs: number, each?: () => void) => { for (let i = 0; i < secs * 30; i++) { each?.(); h.tick(1 / 30); drain(); } };
const at = (id: number, x: number, z: number, y?: number) => { h.forcePos(id, x, z, y); h.handle(id, { t: 'p', x, y: y ?? groundAt(x, z), z, yaw: 0, mode: 0 }); };
const land = landMask(groundAt, WATER);
drain();

// fight the closest enemy (not the King): face it and swing / shoot
const fight = (id: number, only?: number) => {
  const d = h.debug();
  const me = d.ps.find((p) => p.id === id)!;
  if (me.down) { (me as { down: boolean }).down = false; (me as { hp: number }).hp = 100; }
  const es = (h as unknown as { es: { x: number; y: number; z: number; k: number; hp: number }[] }).es.filter((e) => e.k !== EK.king && (only === undefined || e.k === only));
  let best = es[0], bd = Infinity;
  for (const e of es) { const dd = Math.hypot(e.x - me.x, e.z - me.z); if (dd < bd) { bd = dd; best = e; } }
  if (!best || bd > 60) return;
  if (bd > 2) { const k = (bd - 1.8) / bd; at(id, me.x + (best.x - me.x) * k, me.z + (best.z - me.z) * k); }
  const yaw = Math.atan2(best.x - me.x, best.z - me.z);
  h.handle(id, { t: 'p', x: me.x, y: me.y, z: me.z, yaw, mode: 0 });
  h.handle(id, { t: 'atk', ox: me.x, oy: me.y + 1.4, oz: me.z, dx: best.x - me.x, dy: best.y + 1.5 - me.y - 1.4, dz: best.z - me.z });
  h.handle(id, { t: 'sp', ox: me.x, oy: me.y + 1.4, oz: me.z, dx: best.x - me.x, dy: 0, dz: best.z - me.z });
};

// 0. the world starts grey, except Emberhollow
const start = h.light.fraction(land);
if (h.light.at(VILLAGE.x, VILLAGE.z) < 200) fail('Emberhollow should start in color');
if (h.light.at(0, 0) > 0) fail('the world should start grey');
if (start > 0.1) fail(`too much color at the start: ${start}`);
ok(`the world starts grey (${(start * 100).toFixed(1)}% color, Emberhollow only), ${LAMPS.length} lamps, ${HEARTS.length} Gloom Hearts`);

// 1. Maren lights everyone's lantern
const maren = NPCS[0];
at(a, maren.x, maren.z + 1); at(b, maren.x + 1, maren.z + 1);
h.handle(a, { t: 'use', what: 'talk', i: 0 });
run(0.5);
if (h.w.quest !== 1) fail(`talking to Maren: quest ${h.w.quest}`);
ok('Maren lights the lanterns');

// 2. walking paints a trail of color
for (let z = 60; z > 20; z -= 1) { at(a, -20, z); run(0.05); }
if (h.light.at(-20, 40) < 150) fail(`no trail behind the lantern (${h.light.at(-20, 40)})`);
if (h.light.at(-60, 40) > 0) fail('the trail spread too far');
ok('your lantern paints color as you walk');

// 3. light 3 lamps (ones no Gloom Heart is smothering)
const free = LAMPS.map((l, i) => ({ l, i })).filter(({ l }) => !HEARTS.some((hh) => Math.hypot(l.x - hh.x, l.z - hh.z) < SMOTHER_R));
for (const { l, i } of free.slice(0, 3)) {
  at(a, l.x + 1, l.z + 1, l.y);
  h.handle(a, { t: 'use', what: 'lamp', i });
  run(0.2);
  if (!h.w.lamps[i]) fail(`lamp ${i} didn't light`);
  if (h.light.at(l.x + 15, l.z) < 200) fail(`lamp ${i} didn't bring the color back around it`);
}
if (h.w.quest !== 2) fail(`after 3 lamps: quest ${h.w.quest}`);
ok('3 Ember Lamps lit, color all around them');

// 4. a smothered lamp won't light until its Gloom Heart is smashed
const hi = 3, heart = HEARTS[hi];
const near = LAMPS.findIndex((l) => Math.hypot(l.x - heart.x, l.z - heart.z) < SMOTHER_R);
const nearLamp = near >= 0 ? LAMPS[near] : null;
if (nearLamp) {
  at(a, nearLamp.x + 1, nearLamp.z, nearLamp.y);
  h.handle(a, { t: 'use', what: 'lamp', i: near });
  run(0.2);
  if (h.w.lamps[near]) fail('a smothered lamp lit');
}
at(a, heart.x + 3, heart.z); at(b, heart.x - 3, heart.z);
run(1);
let tries = 0;
while (h.w.hearts[hi] && tries++ < 900) run(0.25, () => { fight(a, EK.heart); fight(b); });
if (h.w.hearts[hi]) fail(`Gloom Heart ${hi} never broke (${JSON.stringify(h.debug().hearts)})`);
if (h.light.at(heart.x, heart.z) < 200) fail('a smashed Gloom Heart should flood its spot with color');
if (h.w.quest !== 3) fail(`after the Gloom Heart: quest ${h.w.quest}`);
if (nearLamp) {
  at(a, nearLamp.x + 1, nearLamp.z, nearLamp.y);
  h.handle(a, { t: 'use', what: 'lamp', i: near });
  run(0.2);
  if (!h.w.lamps[near]) fail('the lamp near the smashed heart should light now');
}
ok('a Gloom Heart smashed (and its smothered lamp lights after)');

// 5. the three shrines: smash each one's Gloom Heart, then light it
for (let i = 0; i < 3; i++) {
  const s = SHRINES[i];
  at(a, s.x + 2, s.z + 2); at(b, s.x - 2, s.z + 2);
  h.handle(a, { t: 'use', what: 'shrine', i });
  run(0.2);
  if (h.w.shrines & (1 << i)) fail(`shrine ${i} lit with its Gloom Heart still there`);
  tries = 0;
  while (h.w.hearts[i] && tries++ < 900) run(0.25, () => { fight(a, EK.heart); fight(b); });
  if (h.w.hearts[i]) fail(`shrine ${i}'s Gloom Heart never broke`);
  at(a, s.x + 2, s.z + 2);
  h.handle(a, { t: 'use', what: 'shrine', i });
  run(0.3);
  if (!(h.w.shrines & (1 << i))) fail(`shrine ${i} never lit`);
  ok(`shrine ${i + 1} lit`);
}
if (h.w.quest !== 4) fail(`after the shrines: quest ${h.w.quest}`);

// 6. the crater and the Umbral King: break the four chains
at(a, CRATER.x, CRATER.z + 10); at(b, CRATER.x + 2, CRATER.z + 10);
run(1);
if (h.w.quest !== 5 || !h.w.boss.on) fail(`the boss didn't start: quest ${h.w.quest}`);
ok('the Umbral King rises');
let t = 0;
while (h.w.boss.on && t++ < 600) {
  const left = h.w.boss.chains.findIndex((c) => c > 0);
  if (left < 0) break;
  const c = CHAIN_SPOTS[left];
  run(0.5, () => {
    at(a, c.x + 1.5, c.z); at(b, c.x - 1.5, c.z);
    for (const id of [a, b]) {
      const me = h.debug().ps.find((p) => p.id === id)!;
      if (me.down) (me as { down: boolean }).down = false;
      h.handle(id, { t: 'p', x: me.x, y: me.y, z: me.z, yaw: Math.atan2(c.x - me.x, c.z - me.z), mode: 0 });
      h.handle(id, { t: 'atk', ox: me.x, oy: me.y + 1, oz: me.z, dx: c.x - me.x, dy: 0, dz: c.z - me.z });
    }
  });
}
run(0.5);
if (h.w.quest !== 6 || !ended) fail(`the ending didn't happen: quest ${h.w.quest}, chains ${h.w.boss.chains}`);
ok('all four chains broken, the ending plays');

// 7. nobody stays down long, and there's no clock: nothing happens by itself
const pa = h.debug().ps.find((p) => p.id === a)!;
pa.hp = 1;
(h as unknown as { hurtPlayer: (p: unknown, d: number) => void }).hurtPlayer(pa, 50);
if (!pa.down) fail('should be down');
run(5);
if (pa.down) fail('still down after 5 seconds');
ok('downed players are back up in a few seconds');

// 8. the friend's light map matches the host's, and a saved world loads back the same
run(0.5);
for (let i = 0; i < h.light.v.length; i++) if (h.light.v[i] !== friend.v[i]) fail(`friend's light map is different at cell ${i}: ${friend.v[i]} vs ${h.light.v[i]}`);
ok('a friend sees exactly the same color');
const saved = JSON.parse(JSON.stringify(h.worldSave()));
const h2 = new Host(saved);
for (let i = 0; i < h.light.v.length; i++) if (h.light.v[i] !== h2.light.v[i]) fail('the saved light map loads back different');
if (h2.w.quest !== 6 || h2.w.shrines !== 7 || h2.litLamps() !== h.litLamps() || h2.w.hearts.join() !== h.w.hearts.join()) fail('the saved world loads back different');
ok(`saving and loading keep everything (${(JSON.stringify(saved).length / 1024).toFixed(1)} KB)`);


// 9. day and night go round by themselves (day 520 s, night 95 s), and night brings more shadows
const h3 = new Host();
h3.join('Cat', {}, { role: 0, lv: 1, xp: 0 });
h3.forcePos(0, 0, 0);
for (let i = 0; i < 519 * 10; i++) h3.tick(0.1);
if (h3.w.night) fail('night came too early');
for (let i = 0; i < 20; i++) h3.tick(0.1);
if (!h3.w.night) fail('night never came');
for (let i = 0; i < 96 * 10; i++) h3.tick(0.1);
if (h3.w.night || h3.w.nights !== 1) fail(`morning never came (night ${h3.w.night}, nights ${h3.w.nights})`);
ok('a 520 second day, a 95 second night, then morning');
console.log(`all good: ${(h.light.fraction(land) * 100).toFixed(1)}% color, lamps ${h.litLamps()}/${LAMPS.length}, levels ${h.debug().ps.map((p) => p.lv).join('/')}`);
