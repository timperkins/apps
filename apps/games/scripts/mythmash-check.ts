// Plays Mythmash Academy's whole Year One headless with bot classmates and checks each story step is reached:
// the first day, the Jade Ruins (guardians, runes, griffin, Colossus), the Grand Tourney and the siege with Vesper.
// Then it plays all 8 lesson games on the Practice Grounds and checks each one ends and gives out House Cup points.
// Run from apps/games: npm run mythmash-check
import { Host } from '../src/games/mythmash/sim';
import { BEAT_LEN, ENEMIES, LESSONS, STEP, STEPS, Z } from '../src/games/mythmash/data';

const host = new Host();
host.botFill = 3;
const me = host.join('Tester', null, { cls: 0, lvl: 5 });
const p = host.players.get(me)!;
let t = 0;
const tick = (secs: number, each?: () => void) => {
  for (let i = 0; i < secs * 30; i++) { host.tick(1 / 30); host.sceneDone(); host.out = []; t += 1 / 30; each?.(); }
};
const at = (x: number, z: number, y = 0) => { p.x = x; p.z = z; p.y = y; };
const use = (id: string) => { const u = host.world.uses.find((q) => q.id === id)!; at(u.x, u.z, u.y); host.handle(me, { t: 'use', id }); };
const fight = () => {
  // walk up to the closest enemy and hit it (keeps the tester alive too)
  let best = null as null | { x: number; z: number; y: number }, bd = 1e9;
  for (const e of host.enemies.values()) { const d = (e.x - p.x) ** 2 + (e.z - p.z) ** 2; if (d < bd) { bd = d; best = e; } }
  p.hp = host.maxHp(p); p.down = 0;
  if (!best) return;
  const r = ENEMIES[[...host.enemies.values()].find((e) => e.x === best!.x)!.k].r;
  at(best.x - (r + 1.2), best.z, best.y);
  host.handle(me, { t: 'atk', yaw: Math.PI / 2, pitch: 0 });
  host.handle(me, { t: 'sp', yaw: Math.PI / 2, pitch: 0 });
};
const expect = (cond: boolean, what: string) => {
  if (!cond) { console.error(`✗ ${what} (step ${STEPS[host.s.step].id}, zone ${host.s.zone}, stage ${host.s.stage}, wave ${host.s.wave}, enemies ${host.enemies.size}, t=${t.toFixed(0)}s)`); process.exit(1); }
  console.log(`✓ ${what}`);
};

host.begin();
expect(host.s.step === STEP.headmaster, 'arrived at the academy');
use('npc:orrin');
expect(host.s.step === STEP.class, 'talked to the headmaster');
use('class:4');
expect(host.s.step === STEP.beast && p.cls === 4, 'picked a class at a tower circle');
host.handle(me, { t: 'beast', b: 0 });
expect(host.s.step === STEP.board && host.pets.has(me), 'got a beast');
use('airship');
expect(host.s.zone === Z.ruins && host.s.step === STEP.guardians, 'flew to the Jade Ruins');
at(0, -24);
tick(2);
expect(host.enemies.size > 0 || host.s.stage === 1, 'the guardians woke up'); // (quick classmates may have beaten them already)
tick(90, fight);
expect(host.s.stage === 1, 'beat the guardians');
for (const i of [0, 1, 2]) { use(`rune:${i}`); tick(1); }
expect(host.s.stage === 2 && !host.world.flags.has('door'), 'lit the 3 runes and opened the door');
tick(4);
for (let i = 0; i < 40 && host.s.stage === 2; i++) { use('griffin'); tick(0.4); }
expect(host.s.stage === 3 && (host.s.unlocked & 8) > 0, 'calmed the griffin (and unlocked it)');
tick(60, fight);
at(0, -76);
tick(3);
expect(host.s.boss >= 0, 'the Jade Colossus appeared');
tick(240, fight);
expect(host.s.stage === 4, 'beat the Jade Colossus');
use('airship');
expect(host.s.zone === Z.academy && host.s.step === STEP.tourney, 'back at the academy, the Tourney is next');
use('arena');
expect(host.s.zone === Z.tourney, 'went to the Grand Tourney');
let botZ = -99;
tick(40, () => { for (const q of host.players.values()) if (q.bot) botZ = Math.max(botZ, q.z); });
expect(botZ > 20, `bots are racing (furthest bot at z=${botZ.toFixed(0)})`);
at(0, 143, 10);
host.handle(me, { t: 'fin' });
tick(45);
expect(host.s.zone === Z.siege, 'the race ended and Vesper attacked');
tick(400, fight);
const doneEarly = host.s.step === STEP.free;
expect(host.s.wave >= 4 || host.s.step >= STEP.vesper, 'held off the 3 shadow waves');
if (!doneEarly) tick(400, fight);
expect(host.s.step === STEP.free && host.s.zone === Z.academy, 'stopped Vesper: Year One is done');

// ---------- the 8 lesson games ----------
const cupSum = () => host.s.cup.reduce((a, b) => a + b, 0);
for (const idle of [false, true]) for (let i = 0; i < LESSONS.length; i++) {
  // second time round the tester just stands there, so the bots have to finish each lesson on their own
  const before = cupSum();
  const u = host.world.uses.find((q) => q.id === `class:${i}`)!;
  at(u.x, u.z, u.y);
  const homeCls = p.cls;
  host.handle(me, { t: 'use', id: `lesson:${i}` });
  if (host.s.zone !== Z.grounds || host.s.lesson !== i || p.cls !== i) expect(false, `started ${LESSONS[i].name}`);
  let secs = 0, sent = false;
  const act = () => {
    p.hp = host.maxHp(p); p.down = 0;
    if (idle) return;
    if (i === 1 || i === 5) {
      // walk into the closest ring or gear
      let best = null as null | { x: number; y: number; z: number }, bd = 1e9;
      for (const e of host.enemies.values()) { if (!ENEMIES[e.k].touch) continue; const d = (e.x - p.x) ** 2 + (e.z - p.z) ** 2; if (d < bd) { bd = d; best = e; } }
      if (best && Math.random() < 0.08) at(best.x, best.z, best.y);
    } else if (i === 4) {
      const q = [...host.players.values()].find((o) => o.house !== p.house && !o.down);
      if (q) { at(q.x - 6, q.z, q.y); host.handle(me, { t: 'atk', yaw: Math.PI / 2, pitch: 0 }); }
    } else if (i === 6) {
      if (!sent && host.now() > host.s.raceAt + BEAT_LEN + 0.5) { sent = true; host.handle(me, { t: 'beat', score: 150 }); }
    } else fight();
  };
  while (host.s.zone === Z.grounds && secs < 400) { tick(1, act); secs++; }
  const won = cupSum() < before; // a house reached the goal and won the House Cup: a new term starts at 0
  expect(host.s.zone === Z.academy && host.s.lesson < 0 && (won || cupSum() > before) && p.cls === homeCls, `${LESSONS[i].name}${idle ? ' (bots only)' : ''} ended in ${secs}s: ${won ? 'a house won the House Cup!' : `+${cupSum() - before} House Cup points`} (cup now ${host.s.cup.join('/')})`);
}
console.log(`Year One and all 8 lessons finished in ${(t / 60).toFixed(1)} minutes of game time.`);
