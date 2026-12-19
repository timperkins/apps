// npm run emberwake-check: plays Emberwake's whole story headless with two pretend Lightbearers who stand where
// they need to and swing at the closest shadow, and checks every step happens: the quests, a night siege, the three
// shrines, the Umbral King and the ending.
import { Host, type ToFriend } from '../src/games/emberwake/sim';
import { NPCS, PLOTS, POT, SHRINES, CRATER, CHAIN_SPOTS, groundAt, HEARTH, BUILD_SPOTS, RINGS } from '../src/games/emberwake/world';

const fail = (why: string) => { console.error('✗', why); process.exit(1); };
const ok = (what: string) => console.log('✓', what);

const h = new Host();
const a = h.join('Ava', {}, { role: 0, lv: 1, xp: 0 });
const b = h.join('Ben', {}, { role: 2, lv: 1, xp: 0 });
let ended = false, msgs = 0;
const drain = () => { for (const { m } of h.out.splice(0)) { if ((m as ToFriend).t === 'story') ended = true; if (m.t === 'msg') msgs++; } };
const run = (secs: number, each?: () => void) => { for (let i = 0; i < secs * 30; i++) { each?.(); h.tick(1 / 30); drain(); } };
const at = (id: number, x: number, z: number) => { h.forcePos(id, x, z); h.handle(id, { t: 'p', x, y: groundAt(x, z), z, yaw: 0, mode: 0 }); };

// fight the closest enemy: face it and swing / shoot
const fight = (id: number) => {
  const d = h.debug();
  const me = d.ps.find((p) => p.id === id)!;
  const es = (h as unknown as { es: { x: number; y: number; z: number; k: number; hp: number }[] }).es.filter((e) => e.k !== 3);
  let best = es[0], bd = Infinity;
  for (const e of es) { const dd = Math.hypot(e.x - me.x, e.z - me.z); if (dd < bd) { bd = dd; best = e; } }
  if (!best) return;
  if (bd > 2) { const k = (bd - 1.5) / bd; at(id, me.x + (best.x - me.x) * k, me.z + (best.z - me.z) * k); }
  const yaw = Math.atan2(best.x - me.x, best.z - me.z);
  h.handle(id, { t: 'p', x: me.x, y: me.y, z: me.z, yaw, mode: 0 });
  h.handle(id, { t: 'atk', ox: me.x, oy: me.y + 1.4, oz: me.z, dx: best.x - me.x, dy: best.y + 1 - me.y - 1.4, dz: best.z - me.z });
  h.handle(id, { t: 'sp', ox: me.x, oy: me.y + 1.4, oz: me.z, dx: best.x - me.x, dy: 0, dz: best.z - me.z });
  // nobody stays down in the check
  if (me.down) (me as { down: boolean; hp: number }).down = false, (me as { hp: number }).hp = 100;
};

// 1. Maren gives the Lantern
const maren = NPCS[0];
at(a, maren.x, maren.z + 1); at(b, maren.x + 1, maren.z + 1);
h.handle(a, { t: 'use', what: 'talk', i: 0 });
run(0.5);
if (h.w.quest !== 1 || h.w.carrier !== a) fail(`talking to Maren: quest ${h.w.quest}, carrier ${h.w.carrier}`);
ok('Maren gives Ava the Last Lantern');

// 2. farm three pumpkins
for (let i = 0; i < 3; i++) { at(a, PLOTS[i].x, PLOTS[i].z); h.handle(a, { t: 'use', what: 'plot', i }); }
run(45);
for (let i = 0; i < 3; i++) { at(a, PLOTS[i].x, PLOTS[i].z); h.handle(a, { t: 'use', what: 'plot', i }); }
run(0.5);
if (h.w.quest !== 2 || h.w.pantry !== 3) fail(`farming: quest ${h.w.quest}, pantry ${h.w.pantry}`);
ok('three glowpumpkins harvested');

// 3. cook stew
at(a, POT.x, POT.z + 1);
h.handle(a, { t: 'use', what: 'cook', i: 1 });
run(0.5);
if (h.w.quest !== 3) fail(`cooking: quest ${h.w.quest}`);
ok('Ember Stew cooked, night is coming');

// 4. build a ballista and hold the first night
h.w.embers = 100;
at(b, BUILD_SPOTS[3].x, BUILD_SPOTS[3].z);
h.handle(b, { t: 'use', what: 'build', i: 3 });
run(0.2);
if (h.w.ballistas[3] !== 1) fail('ballista not built');
ok('ballista built');
run(60);
if (h.w.phase !== 'night') fail(`night didn't start (phase ${h.w.phase})`);
let peak = 0;
run(200, () => { peak = Math.max(peak, h.debug().night); if (h.w.phase === 'night') { fight(a); fight(b); } });
if (peak < 5) fail(`the Legion never came (peak ${peak})`);
if (h.w.quest !== 4) fail(`after the night: quest ${h.w.quest}, phase ${h.w.phase}, hearth ${h.w.hearth}`);
ok(`night 1 held (up to ${peak} shadows at once, hearth ${Math.round(h.w.hearth)})`);

// 5. the three shrines: go there, beat the guardians, light it
for (let i = 0; i < 3; i++) {
  const s = SHRINES[i];
  at(a, s.x + 2, s.z + 2); at(b, s.x - 2, s.z + 2);
  let tries = 0;
  run(1);
  while (!(h.w.shrines & (1 << i)) && tries++ < 400) {
    run(0.5, () => { fight(a); fight(b); });
    at(a, s.x + 2, s.z + 2);
    h.handle(a, { t: 'use', what: 'shrine', i });
  }
  if (!(h.w.shrines & (1 << i))) fail(`shrine ${i} never lit (enemies ${h.debug().es})`);
  ok(`shrine ${i + 1} lit`);
}
if (h.w.quest !== 5) fail(`after the shrines: quest ${h.w.quest}`);

// 6. the crater and the Umbral King: break the four chains
at(a, CRATER.x, CRATER.z + 10); at(b, CRATER.x + 2, CRATER.z + 10);
run(1);
if (h.w.quest !== 6 || !h.w.boss.on) fail(`the boss didn't start: quest ${h.w.quest}`);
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
if (h.w.quest !== 7 || !ended) fail(`the ending didn't happen: quest ${h.w.quest}, chains ${h.w.boss.chains}`);
ok('all four chains broken, the ending plays');

// 7. the Lantern Relay
at(a, 25, 141);
if (h.w.phase !== 'day') run(120);
h.handle(a, { t: 'use', what: 'race', i: 0 });
run(6);
if (!h.w.race.on) fail('the race didn\'t start');
for (let i = 0; i < RINGS.length; i++) {
  const [x, y, z] = RINGS[i];
  for (const id of [a, b]) { h.handle(id, { t: 'p', x, y: groundAt(x, z) + y, z, yaw: 0, mode: 2 }); h.handle(id, { t: 'use', what: 'ring', i }); }
  run(0.2);
}
run(0.5);
if (h.w.race.on || h.w.race.done.length !== 2) fail(`race: on ${h.w.race.on}, done ${h.w.race.done.length}`);
ok('Lantern Relay raced');
void HEARTH; void msgs;
console.log(`all good: night ${h.w.night}, embers ${h.w.embers}, levels ${h.debug().ps.map((p) => p.lv).join('/')}`);
