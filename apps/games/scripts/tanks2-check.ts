// Tanks 2 check: shots crack the ground, the map breaks, everyone falls and keeps their level, every layer's rule works,
// and it never runs out of layers. npm run tanks2-check
import { FFA, TANK_R } from '../src/games/tanks2/data';
import { LAYERS, crackOf, extraAt, layerAt, layerName, ruleAt, toughness } from '../src/games/tanks2/layers';
import { hitsWall, makeArena } from '../src/games/tanks2/map';
import { Host } from '../src/games/tanks2/sim';

let bad = 0;
const ok = (good: boolean, m: string) => { console.log(`  ${good ? '✓' : '✗'} ${m}`); if (!good) bad++; };
const DT = 1 / 30;

const h = new Host({ bots: 8 });
const me = h.add('Tester');
h.go(me, FFA);
const drive = () => h.handle(me.id, { t: 'me', x: me.x, y: me.y, a: 0, ta: h.time, f: 1, tp: me.tp });
let secs = 0, falls = 0, quakes = 0, worst = 0, inWall = 0;
for (let i = 0; i < 30 * 400 && falls < 3; i++) {
  if (!me.alive) h.respawn(me);
  me.hp = me.st.maxHp; // stay alive so the level only goes up
  drive();
  const lv = me.level, t0 = performance.now();
  h.tick(DT);
  secs += DT;
  for (const f of h.takeFx()) {
    if (f.k === 'quake') quakes++;
    if (f.k === 'fall') {
      falls++;
      worst = Math.max(worst, performance.now() - t0);
      ok(me.level >= lv, `fall ${falls} after ${secs.toFixed(0)} s: ${layerName(h.depthOf(FFA))}, still level ${me.level}`);
      for (const t of h.tanks.values()) if (t.zone === FFA && t.alive && hitsWall(h.map(FFA), t.x, t.y, TANK_R - 2)) inWall++;
      secs = 0;
    }
  }
}
ok(falls === 3 && quakes >= 3, 'the ground breaks again and again');
ok(inWall === 0, 'nobody lands inside a wall');
ok(worst < 400, `falling takes ${worst.toFixed(0)} ms to work out`);
const s = h.snapFor(me.id);
ok(s.d === 3 && s.seed === h.seedOf(FFA) && s.cr < 0.3, 'friends are told the new depth, map and cracks');
const a = makeArena(FFA, s.seed, s.d), b = h.map(FFA);
ok(a.bn === b.bn && a.walls.every((w, i) => w === b.walls[i]) && a.ground.every((g, i) => g === b.ground[i]), 'friends build the very same map');

ok(new Set(LAYERS.map((l) => l.name)).size === LAYERS.length && LAYERS.every((_, i) => layerAt(i + 1) === LAYERS[i]), `${LAYERS.length} layers in order`);
ok([8, 9, 15, 30, 100, 999].every((d) => layerAt(d) && extraAt(d) && extraAt(d) !== layerAt(d) && Object.values(ruleAt(d)).every(Number.isFinite)), 'deeper layers mix two rules, forever');
ok(ruleAt(0).xp === 1 && ruleAt(3).range > 2 && ruleAt(2).bounce === 3, 'rules are the right size');
ok(crackOf(0.05, false) < crackOf(1, false) && crackOf(0.4, true) < crackOf(0.4, false) && toughness(4, 20) > toughness(1, 8), 'big guns crack more, bots less, and more tanks need more cracks');

h.go(me, 0);
for (let i = 0; i < 90; i++) h.tick(DT);
ok(h.depthOf(FFA) === 0, 'when everyone leaves, the next battle starts on top');
if (bad) { console.log(`${bad} problem(s)`); process.exit(1); }
console.log('Tanks 2 ok');
