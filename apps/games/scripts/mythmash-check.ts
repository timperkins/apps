// Plays Mythmash Academy's whole Year One headless with bot classmates and checks each story step is reached:
// the first day, the Jade Ruins (guardians, runes, griffin, Colossus), the Grand Tourney and the siege with Vesper.
// Run from apps/games: npm run mythmash-check
import { Host } from '../src/games/mythmash/sim';
import { ENEMIES, STEP, STEPS, Z } from '../src/games/mythmash/data';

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
expect(host.enemies.size > 0, 'the guardians woke up');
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
tick(30);
const botZ = Math.max(...[...host.players.values()].filter((q) => q.bot).map((q) => q.z));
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
console.log(`Year One finished in ${(t / 60).toFixed(1)} minutes of game time.`);
