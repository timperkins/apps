// Zombie Invasion's cure: one a wave each, everyone comes back as somebody useful, and they really help.
// npm run zombie-cure-check
import { HS, JOB, JOBS, MAX_HELPERS, addHelper, helperName, jobFor } from '../src/games/zombie-invasion/helpers';
import { FLOOR_Y } from '../src/games/zombie-invasion/map';
import { Host, OBJ, ZK, maxHp, type Z } from '../src/games/zombie-invasion/sim';

let bad = 0;
const ok = (good: boolean, m: string) => { console.log(`  ${good ? '✓' : '✗'} ${m}`); if (!good) bad++; };
const DT = 1 / 30;
/** A host with its own clock, so hours go by in a moment. */
function make() {
  const h = new Host();
  let t = 0;
  h.now = () => t;
  h.endAt = 1;
  h.join('Tester');
  return { h, run(secs: number, each?: () => void) { for (let i = 0; i < secs / DT; i++) { t += DT; h.tick(DT); each?.(); h.out.length = Math.min(h.out.length, 4000); } } };
}
const put = (h: Host, kind: number, x: number, z: number, hp = 40) => {
  const zb = { id: 90000 + h.zombies.size + Math.floor(Math.random() * 9000), kind, x, y: FLOOR_Y, z, yaw: 0, hp, max: hp, elite: 0, slow: 0, body: { x, y: FLOOR_Y, z, vy: 0, ground: true }, cd: 1e9, atk: 0, dmg: 0, stuck: 0, dance: 0 } as Z;
  h.zombies.set(zb.id, zb);
  return zb;
};

{
  const { h, run } = make();
  const p = h.players.get(0)!;
  run(2);
  p.x = 0; p.z = 0; p.yaw = 0;
  put(h, ZK.walker, 0, 2); put(h, ZK.walker, 0.5, 3);
  const before = h.zombies.size;
  h.handle(0, { t: 'cure' });
  ok(h.helpers.length === 1 && h.zombies.size === before - 1 && h.helpers[0].job === JOB.grandma, `the first cure brings ${helperName(h.helpers[0].id, 0)}`);
  h.handle(0, { t: 'cure' });
  ok(h.helpers.length === 1, 'only one cure a wave');
  p.cures = 1; p.yaw = Math.PI;
  for (const z of h.zombies.values()) if (z.z > 0 && z.z < 5) z.z = z.body.z = 4;
  h.handle(0, { t: 'cure' });
  ok(h.helpers.length === 1 && p.cures === 1, 'a zombie behind you is not wasted on');
  const s = h.snapshot();
  ok(s.t === 's' && s.hs.length === HS, 'friends see the helpers');
}
{
  const { h, run } = make();
  run(2);
  h.wave = 3;
  const p = h.players.get(0)!;
  const all: number[] = [];
  for (let i = 0; i < MAX_HELPERS; i++) all.push(addHelper(h, put(h, i === 5 ? ZK.giant : i === 3 ? ZK.runner : ZK.walker, i - 5, 6), 0).helper.job);
  ok(new Set(all).size === JOBS.length, 'you meet all 8 kinds of helper');
  ok(all.slice(0, 3).sort().join() === '0,1,2', 'grandma, the chef and the builder come first');
  ok(jobFor(ZK.giant, h.helpers) === JOB.strong, 'a giant is always the Strong One');
  const extra = addHelper(h, put(h, ZK.walker, 0, 0), 0);
  ok(!extra.fresh && extra.helper.lv === 2 && h.helpers.length === MAX_HELPERS, 'with a full house, a cure levels a helper up');
}
/** One job at a time, with zombies that just stand there. */
function solo(job: number, kind: number = ZK.walker) {
  const m = make();
  m.run(2);
  const { helper } = addHelper(m.h, put(m.h, kind, 0, 6), 0);
  helper.job = job;
  m.h.zombies.clear(); (m.h as unknown as { queue: number[] }).queue = Array(400).fill(ZK.walker);
  (m.h as unknown as { spawnAt: number }).spawnAt = 1e9;
  m.h.phase = 'wave';
  const p = m.h.players.get(0)!;
  p.x = 3; p.z = 3; p.hp = maxHp(0);
  return { ...m, p, o: helper };
}
for (const job of [JOB.grandma, JOB.farmer, JOB.kid, JOB.strong]) {
  const { h, run, p, o } = solo(job);
  const z = put(h, ZK.walker, 9, 9);
  const m0 = p.money;
  run(12, () => { z.cd = 1e9; p.hp = maxHp(0); });
  ok(!h.zombies.has(z.id), `${JOBS[job].name} knocks out a zombie alone (money ${m0} to ${p.money}, stands at ${o.body.x.toFixed(0)},${o.body.z.toFixed(0)})`);
}
{
  const { h, run, p } = solo(JOB.chef);
  put(h, ZK.walker, -29, 29).dance = 1e9;
  p.hp = 20;
  run(14);
  ok(p.hp >= 55, `the chef's pizza heals (20 to ${Math.round(p.hp)})`);
}
{
  const { h, run } = solo(JOB.builder);
  put(h, ZK.walker, -29, 29).dance = 1e9;
  h.addObj({ type: OBJ.turret, x: 8, y: 0, z: 8, rot: 0, hp: 20, max: 160, owner: 0, cd: 1e9, aim: 0 });
  run(20);
  const os = [...h.objs.values()];
  ok(os[0].hp > 140, `the builder fixes a turret (20 to ${Math.round(os[0].hp)})`);
  ok(os.filter((q) => q.type === OBJ.barricade).length === 1, 'and puts up one free barricade');
}
{
  const { h, run } = solo(JOB.singer);
  const z = put(h, ZK.brute, 8, 8, 99999);
  let danced = 0;
  run(25, () => { if (z.dance > h.now()) danced += DT; });
  ok(danced > 4, `zombies danced for ${danced.toFixed(1)} of 25 seconds`);
}
{
  const { h, run, p } = solo(JOB.scientist);
  put(h, ZK.walker, -29, 29).dance = 1e9;
  const c = p.cures;
  run(1);
  ok(p.cures === c + 1, 'the scientist makes one more cure');
}
{
  // walks up from the dirt, and everyone goes home when the game starts over
  const { h, run } = make();
  run(2);
  const o = addHelper(h, { ...put(h, ZK.walker, 0, 45), y: -5 }, 0).helper;
  o.job = JOB.chef; o.body.y = -5;
  h.zombies.clear(); put(h, ZK.walker, -29, 29).dance = 1e9;
  run(25, () => { h.players.get(0)!.hp = 100; });
  ok(o.body.y > -0.1 && Math.hypot(o.body.x - o.hx, o.body.z - o.hz) < 2, `cured on the dirt, walks up to their spot (${o.body.x.toFixed(1)}, ${o.body.z.toFixed(1)})`);
  h.phase = 'over'; h.endAt = h.now();
  run(0.2);
  ok(!h.helpers.length, 'a new game starts with nobody');
}
{
  // MONSTER MODE and the cure together
  const { h, run } = make();
  h.monster = true;
  run(2);
  const p = h.players.get(0)!;
  p.x = 0; p.z = 0; p.yaw = 0;
  h.zombies.clear();
  const boss = put(h, ZK.colossus, 0, 2, 9999);
  h.handle(0, { t: 'cure' });
  ok(h.zombies.has(boss.id) && p.cures === 1 && !h.helpers.length, "the Colossus can't be cured, and the cure isn't used up");
  put(h, ZK.walker, 0, 3);
  h.handle(0, { t: 'cure' });
  ok(h.zombies.has(boss.id) && h.helpers.length === 1, 'a zombie next to the Colossus still can');
  h.handle(0, { t: 'truck' });
  const s = h.snapshot();
  ok(s.t === 's' && s.tr?.length === 2 && s.hs.length === HS, 'friends see the truck and the helpers at once');
  boss.dance = 1e9; boss.slamAt = 0;
  let slams = 0;
  run(3, () => { p.hp = maxHp(0); if (boss.slam) slams++; });
  ok(slams > 0, "the Pop Star can't make the Colossus dance");
}
if (bad) { console.log(`${bad} problem(s)`); process.exit(1); }
console.log('The cure works');
