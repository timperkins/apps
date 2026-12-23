// Plays Squeeze Street without a browser: a player who only follows the arrow (and buys upgrades when they're cheap)
// must be able to finish, and saves must come back the same. `npm run squeeze-check`.
import { BUILDS, UPS, fmt } from '../src/games/squeeze-street/data';
import { Sim, type Save } from '../src/games/squeeze-street/sim';

const fail = (m: string) => { console.error('✗ ' + m); process.exitCode = 1; };
let seed = 7;
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

function play(sim: Sim, limit: number, log: boolean) {
  const DT = 1 / 20, start = sim.secs;
  let stuck = 0, lx = 0, lz = 0;
  while (sim.secs - start < limit && !sim.launched) {
    const g = sim.goal(), dx = g.at.x - sim.me.x, dz = g.at.z - sim.me.z, d = Math.hypot(dx, dz);
    const stop = g.text.includes('Pick lemons') ? 1.5 : 0.4;
    sim.input = d > stop ? { x: dx / d, z: dz / d } : { x: 0, z: 0 };
    // walk around things in the way
    if (d > stop && Math.hypot(sim.me.x - lx, sim.me.z - lz) < 0.05) stuck = 14;
    if (stuck > 0) { stuck--; sim.input = { x: -dz / d, z: dx / d }; }
    lx = sim.me.x; lz = sim.me.z;
    sim.step(DT);
    const next = sim.openBuilds().sort((a, b) => sim.left(a) - sim.left(b))[0];
    for (const u of UPS) if (sim.money > sim.upCost(u.id) && (!next || sim.upCost(u.id) < sim.left(next) * 0.35)) sim.buyUp(u.id);
    for (const e of sim.events.splice(0)) if (log && e.k === 'built') console.log(`${((sim.secs - start) / 60).toFixed(1).padStart(6)} min  ${e.id.padEnd(10)} $${fmt(sim.earned)} earned, ${fmt(sim.rate)}/s alone`);
    if (![sim.money, sim.me.x, sim.me.z, sim.silo].every(Number.isFinite) || sim.money < -0.01) { fail('a number went bad'); break; }
  }
  return (sim.secs - start) / 60;
}

const sim = new Sim(rand);
let mins = play(sim, 90 * 60, true);
if (!sim.launched) fail(`the rocket never launched (missing ${BUILDS.filter((b) => !sim.has(b.id)).map((b) => b.id)}), goal: ${sim.goal().text}`);
else console.log(`✓ launched after ${mins.toFixed(1)} min, upgrades ${JSON.stringify(sim.ups)}`);

const back = Sim.load(JSON.parse(JSON.stringify(sim.save())) as Save, rand);
if (back.money !== sim.money || back.owned.size !== sim.owned.size) fail('a save came back different');
sim.nextTown();
if (sim.town !== 1 || sim.owned.size || sim.money) fail('the next town did not start fresh');
mins = play(sim, 90 * 60, false);
if (!sim.launched) fail('town 2 could not be finished'); else console.log(`✓ town 2 took ${mins.toFixed(1)} min`);

// nobody at the stand: it must not sell. Somebody hired: it must.
const idle = new Sim(rand);
idle.me.x = -3; idle.me.z = -5;
for (let i = 0; i < 600; i++) idle.step(0.05);
if (idle.cupsSold) fail('the stand sold with nobody on it');
idle.owned.add('seller0');
for (let i = 0; i < 600; i++) idle.step(0.05);
if (!idle.cupsSold || !idle.stands[0].pile) fail('the hired seller did not sell'); else console.log('✓ stands only sell with somebody on them');
