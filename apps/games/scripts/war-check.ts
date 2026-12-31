// War, without a screen: tiny dwarfs (speed, space, double damage, mage blasts) and raids. `npm run war-check`
import { ARMY_MAX, ARMY_MAX_TEXT, BANNERS, DRILL_COST, FLAGS, MAX_PLAYERS, UNITS, bannerV, extCost, rankOf, rankXp, squadLimit } from '../src/games/war/data';
import { Host, STEP } from '../src/games/war/sim';

let bad = 0;
const ok = (what: string, pass: boolean, info: unknown = '') => { console.log(`${pass ? 'ok  ' : 'FAIL'} ${what} ${info}`); if (!pass) bad++; };
const K = Object.fromEntries(UNITS.map((d, k) => [d.key, k]));
// the parts of the game that are private outside of tests
type U = { id: number; owner: number; k: number; n: number; x: number; y: number; hp: number; max: number; go: boolean; raid: number; dead: boolean; tgt: unknown };
type Inside = { units: U[]; step(dt: number): void; spawnUnits(p: unknown, k: number, lvl: number, n: number): void; hurt(e: unknown, d: number, by: number, src?: number): void; squadHits(u: U): number; nextEvent: number };
function war(n: number) {
  const h = new Host(), me = h.addHuman('Me');
  const foes = Array.from({ length: n - 1 }, (_, i) => h.addHuman(`Foe ${i + 1}`));
  h.start(); h.tick(3.1);
  const x = h as unknown as Inside;
  x.nextEvent = Infinity; // no meteors or ogres in the middle of a measurement
  for (const p of [me, ...foes]) p.hold = true;
  const run = (s: number) => { for (let i = 0; i < Math.round(s / STEP); i++) x.step(STEP); };
  const count = (id: number, f: (u: U) => boolean = () => true) => x.units.filter((u) => u.owner === id && f(u)).reduce((s, u) => s + x.squadHits(u), 0);
  return { h, x, me, foes, run, count };
}

{ // one every 0.1 seconds, ten to a space
  const { h, x, me, run, count } = war(2);
  me.gold = 1e6; h.act(me.id, 'line', K.tiny);
  run(10);
  const n = count(me.id);
  ok('10 seconds makes about 100 tiny dwarfs', n >= 98 && n <= 102, n);
  ok('they take a tenth of a space each', Math.abs(h.army(me) - n / 10) < 1e-6, h.army(me));
  ok('and walk in packs of ten', x.units.length <= 12, x.units.length);
  for (let i = 0; i < 4; i++) h.act(me.id, 'lineup', 0);
  for (let i = 0; i < 5; i++) h.act(me.id, 'barracks');
  const a = count(me.id); run(5);
  ok('a maxed line really is faster than the game ticks', count(me.id) - a > 180, count(me.id) - a);
}
{ // damage
  const { x, me, foes: [foe] } = war(2);
  const hit = (k: number, src: number) => {
    x.units = []; x.spawnUnits(foe, k, 1, 1);
    const u = x.units[0], hp = u.hp;
    x.hurt(u, 1, me.id, src);
    return hp - u.hp;
  };
  for (const k of ['giant', 'mage']) ok(`double damage to a ${k}`, Math.abs(hit(K[k], K.tiny) - 2) < 1e-9);
  for (const k of ['dwarf', 'warrior', 'dragon']) ok(`normal damage to a ${k}`, Math.abs(hit(K[k], K.tiny) - 1) < 1e-9);
  ok('a mage blast barely gets through', Math.abs(hit(K.tiny, K.mage) - 0.025) < 1e-9);
  x.units = []; x.spawnUnits(foe, K.tiny, 1, 1);
  x.hurt(x.units[0], UNITS[K.mage].dmg, me.id, K.mage);
  ok('even one alone survives a mage blast', !x.units[0].dead);
  x.hurt(x.units[0], UNITS[K.warrior].dmg, me.id, K.warrior);
  ok('but not a warrior', x.units[0].dead);
}
{ // clumps get hurt one by one, except by explosions
  const { x, me, foes: [foe] } = war(2);
  const area = (x as unknown as { area(x: number, y: number, r: number, d: number, o: number, air: boolean, b: boolean, src?: number, n?: number): void; buildGrid(): void });
  const clump = (k: number, n: number) => { x.units = []; x.spawnUnits(foe, k, 1, 1); const u = x.units[0], per = u.hp; u.n = n; u.hp = u.max = per * n; u.x = u.y = 0; return u; };
  const left = (u: U) => (u.dead ? 0 : x.squadHits(u));
  let u = clump(K.tiny, 10); x.hurt(u, 60, me.id);
  ok('one big hit beats one tiny dwarf, not the pack', left(u) === 9, left(u));
  u = clump(K.warrior, 1000); x.hurt(u, 5000, me.id);
  ok('or one warrior in a big squad', left(u) === 999, left(u));
  x.hurt(u, 60, me.id); x.hurt(u, 60, me.id);
  ok('two half hits on the same one beat them', left(u) === 998, left(u));
  (x.hurt as (e: U, d: number, by: number, s: number, n: number) => void)(u, 60, me.id, K.warrior, 21);
  ok('21 hits, two each: ten beaten and one hurt', left(u) === 988, left(u));
  u = clump(K.tiny, 10); area.buildGrid(); area.area(0, 0, 55, 60, me.id, true, true);
  ok('a cannonball blows up the whole pack', u.dead);
  u = clump(K.warrior, 1000); area.buildGrid(); area.area(0, 0, 55, 500, me.id, true, true);
  ok('and ten out of a big squad', left(u) === 990, left(u));
  u = clump(K.tiny, 10); area.buildGrid(); for (let i = 0; i < 3; i++) area.area(0, 0, 45, 18, me.id, true, true, K.mage);
  ok('a pack of tiny dwarfs shrugs off three mage blasts', left(u) >= 5, left(u));
  u = clump(K.archer, 5); area.buildGrid(); for (let i = 0; i < 5; i++) area.area(0, 0, 45, 18, me.id, true, true, K.mage);
  ok('mages still beat a group of archers', left(u) <= 1, left(u));
}
{ // a big army takes less room, but isn't one dot
  const { x, me, run } = war(2);
  for (let i = 0; i < 120; i++) x.spawnUnits(me, K.warrior, 1, 1);
  run(25);
  const cx = x.units.reduce((s, u) => s + u.x, 0) / x.units.length, cy = x.units.reduce((s, u) => s + u.y, 0) / x.units.length;
  const spread = Math.sqrt(x.units.reduce((s, u) => s + (u.x - cx) ** 2 + (u.y - cy) ** 2, 0) / x.units.length);
  const gap = x.units.reduce((s, u) => s + Math.min(...x.units.filter((o) => o !== u).map((o) => Math.hypot(o.x - u.x, o.y - u.y))), 0) / x.units.length;
  ok('120 warriors stand close but apart', gap > 5 && gap < 14, `spread ${spread.toFixed(0)}, ${gap.toFixed(1)} between neighbours`);
}
{ // every troop has a mini, 25 times faster
  const big = UNITS.filter((d) => !d.pack), mini = (k: string) => UNITS.find((d) => d.mini === k) ?? UNITS[K.tiny];
  ok('every troop has a mini', big.length === 9 && UNITS.length === 18 && big.every((d) => d.key === 'dwarf' || mini(d.key).mini === d.key), UNITS.length);
  ok('25 times faster, ten to a space', big.every((d) => Math.abs(mini(d.key).every * 25 - d.every) < 1e-9 && mini(d.key).space === 0.1));
  const { h, me, run, count, x } = war(2);
  me.gold = 1e6; me.castle.lvl = 5;
  h.act(me.id, 'line', K['mini-giant']); run(16);
  ok('a mini giant line makes 25 in the time of one giant', Math.abs(count(me.id) - 25) <= 1, count(me.id));
  x.units = []; h.act(me.id, 'reinforce');
  ok('reinforcements are still six full-size giants', x.units.length === 6 && x.units.every((u) => u.k === K.giant));
}
{ // extractors go up 1% each, and 20 drills start at 25 gold and double
  const { h, me } = war(2);
  ok('extractors start at 75 gold and each costs 1% more', extCost(0) === 75 && extCost(100) === Math.round(75 * 1.01 ** 100), extCost(100));
  me.gold = 1e9; h.act(me.id, 'ext', 10); h.act(me.id, 'ext');
  ok('buy one or ten', me.ext === 11, me.ext);
  let n = 0; while (!h.act(me.id, 'drill')) n++;
  ok('20 drills, 25 gold and doubling', n === 20 && DRILL_COST[0] === 25 && DRILL_COST[19] === 25 * 2 ** 19, DRILL_COST[19]);
}
{ // eight rows of banners, each better and harder to get
  const rows = Array.from({ length: 8 }, (_, r) => BANNERS.map((b, i) => ({ ...b, i })).filter((b) => b.row === r + 1));
  ok('8 rows of 7', BANNERS.length === 57 && rows.every((r) => r.length === 7));
  ok('each row is the same, but better and harder to get', rows.every((r, j) => !j || r.every((b, k) => b.icon === rows[j - 1][k].icon && b.rank > rows[j - 1][k].rank && bannerV(b.i, b.kind) > bannerV(rows[j - 1][k].i, b.kind))));
  ok('the last one can be reached', rankOf(rankXp(56)) === 56, rankXp(56));
  const h = new Host(), a = h.addHuman('A', 8), b = h.addHuman('B', 54); h.start();
  ok('merchant 2 starts with 500 more gold', a.gold === 750, a.gold);
  ok('rider 8 starts on a griffin with armor', b.heroLv[2] === 5 && b.heroLv[1] === 3, b.heroLv);
}
{ // menders
  type P = U & { sick?: number };
  for (const [key, n] of [['mender', 1], ['mini-mender', 25]] as const) {
    const { x, me, foes: [foe], run } = war(2);
    const put = (p: unknown, k: number, m: number, at: number) => { const from = x.units.length; for (let i = 0; i < m; i++) x.spawnUnits(p, k, 1, 1); const us = x.units.slice(from) as P[]; for (const u of us) { u.x = at; u.y = 0; u.go = true; } return us; };
    for (const p of [me, foe]) (p.hero as { x: number }).x = 9999;
    const [friend] = put(me, K.warrior, 1, 0), menders = put(me, K[key], n, 20);
    friend.hp = 40;
    const hold = (s: number) => { for (let i = 0; i < s * 20; i++) { friend.x = 0; friend.y = 0; for (const m of menders) { m.x = 20; m.y = 0; } run(STEP); } };
    hold(5.2);
    ok(`${key}: heals a hurt friend`, friend.hp > 40 + 20 && friend.hp <= friend.max, friend.hp.toFixed(0));
    hold(20); ok(`${key}: up to full and no further`, Math.abs(friend.hp - friend.max) < 1e-6, friend.hp);
    const [e] = put(foe, K.giant, 1, 0) as P[], max = e.max;
    (e as unknown as { base: number }).base = max;
    x.units = x.units.filter((u) => u !== friend); run(1.1);
    ok(`${key}: poisons an enemy`, (e.sick ?? 0) > 0);
    x.units = [e]; e.x = e.y = 0;
    const was = e.max; run(8);
    ok(`${key}: 1% of max health a second for 5 seconds, for good`, Math.abs((was - e.max) / max - 0.05) < 0.0101 && Math.abs(e.hp - e.max) < 1e-6, [was, e.max]);
  }
  const { x, me, run } = war(2);
  me.castle.hp = 1000; for (let i = 0; i < 40; i++) x.spawnUnits(me, K.mender, 1, 1);
  run(10);
  ok('menders patch up the castle slowly, however many', me.castle.hp > 1000 && me.castle.hp <= 1000 + 3000 * 0.002 * 11, me.castle.hp);
}
{ // the same gold's worth of time: they beat mages, but lose to warriors for their price
  const fight = (mine: [string, number], theirs: [string, number], menders = 0) => {
    let won = 0, lost = 0;
    for (let g = 0; g < 5; g++) {
      const { x, me, foes: [foe], run, count } = war(2);
      for (const [p, [key, n], at] of [[me, mine, -60], [foe, theirs, 60]] as const) {
        const from = x.units.length;
        for (let i = 0; i < n; i++) x.spawnUnits(p, K[key], 1, 1);
        if (p === me && menders) for (let i = 0; i < menders; i++) x.spawnUnits(p, K.mender, 1, 1);
        for (const u of x.units.slice(from)) { u.x = u.k === K.mender ? at - 40 : at; u.y = (u.id % 9) * 14 - 60; u.go = true; }
      }
      for (const p of [me, foe]) p.hero.x = 9999;
      for (let t = 0; t < 60 && count(me.id) && count(foe.id); t++) run(1);
      if (!count(foe.id)) won++; else if (!count(me.id)) lost++;
    }
    return `${won} won, ${lost} lost`;
  };
  // [what 24 seconds of a tiny dwarf line makes, against 24 seconds of the other line]
  console.log('     tiny dwarfs vs mages:', fight(['tiny', 240], ['mage', 3]));
  console.log('     tiny dwarfs vs warriors:', fight(['tiny', 240], ['warrior', 5]));
  // one minute of a normal line against one minute of its own mini
  for (const d of UNITS.filter((u) => u.mini && !u.heal)) console.log(`     ${d.name} vs ${d.mini}:`, fight([d.key, Math.round(60 / d.every)], [d.mini!, Math.round(60 / d.every / 25)]));
  console.log('     5 warriors + 3 menders vs 8 warriors:', fight(['warrior', 5], ['warrior', 8], 3), '| 12 + 3 vs 15:', fight(['warrior', 12], ['warrior', 15], 3));
  console.log('     10 tiny dwarfs vs 1 warrior:', fight(['tiny', 10], ['warrior', 1]));
}
{ // raids
  const { h, x, me, foes, run, count } = war(4);
  const far = foes[1];
  for (let i = 0; i < 40; i++) x.spawnUnits(me, K.tiny, 1, 1);
  for (let i = 0; i < 12; i++) x.spawnUnits(me, K.warrior, 1, 1);
  for (let i = 0; i < 5; i++) x.spawnUnits(me, K.archer, 1, 1);
  const counts = UNITS.map(() => 0); counts[K.tiny] = 25; counts[K.warrior] = 4;
  ok('no raid on yourself', h.raid(me.id, me.id, counts) !== '');
  ok('no empty raid', h.raid(me.id, far.id, UNITS.map(() => 0)) !== '' && h.raid(me.id, far.id, [-5, NaN]) !== '');
  me.hold = false;
  ok('a raid goes out', h.raid(me.id, far.id, counts) === '');
  const out = (k: number) => count(me.id, (u) => u.k === k && u.raid === far.id), home = (k: number) => count(me.id, (u) => u.k === k && u.raid < 0 && !u.go);
  ok('exactly the ones you picked', out(K.tiny) === 25 && out(K.warrior) === 4 && out(K.archer) === 0, [out(K.tiny), out(K.warrior)]);
  ok('the rest are home, nobody lost', home(K.tiny) === 15 && home(K.warrior) === 8 && home(K.archer) === 5 && me.hold);
  const d = (u: U) => Math.hypot(u.x - far.castle.x, u.y - far.castle.y);
  const raiders = x.units.filter((u) => u.raid === far.id), was = Math.min(...raiders.map(d));
  for (const f of foes) { f.castle.hp = f.castle.max = 1e9; }
  run(12);
  const now = Math.min(...raiders.filter((u) => !u.dead).map(d));
  ok('they walk to that castle', now < was - 200, [was, now].map(Math.round));
  ok('the rest stay home for longer than a charge', (run(20), home(K.archer) === 5));
  for (let i = 0; i < 10; i++) x.spawnUnits(me, K.tiny, 1, 1);
  counts.fill(0); counts[K.tiny] = 10; h.raid(me.id, far.id, counts);
  far.castle.hp = 0.001; x.hurt(far.castle, 1, me.id);
  run(0.1);
  ok('raiders head home when it falls', !x.units.some((u) => u.raid >= 0), h.phase);
  h.raid(me.id, foes[0].id, counts);
  ok('you can call a raid back', h.act(me.id, 'recall') === '' && !x.units.some((u) => u.raid >= 0) && h.act(me.id, 'recall') !== '');
}
{ // big squads split too, and lots of little raids can't flood the map
  const { h, x, me, foes, run, count } = war(2);
  me.gold = 1e6;
  for (let i = 0; i < 6; i++) h.act(me.id, 'line', K.tiny);
  run(60);
  const n = count(me.id), c = UNITS.map(() => 0); c[K.tiny] = 1;
  let sent = 0; while (sent < 5000 && !h.raid(me.id, foes[0].id, c)) sent++;
  ok('thousands of raids of one are stopped', sent < 300 && x.units.length < squadLimit(2) * 1.6, [sent, x.units.length]);
  ok('and nobody goes missing', count(me.id) === n, n);
}
{ // room for everyone: numbers past 32 bits still count right
  const { h, x, me, run, count } = war(2);
  x.spawnUnits(me, K.warrior, 1, 5e12);
  run(1);
  const n = count(me.id), U = h.snapshot().U;
  let shown = 0; for (let i = 0; i < U.length; i += 7) shown += Math.floor(U[i + 6] / FLAGS);
  ok('five trillion warriors fit', n === 5e12 && shown === n && x.units.length <= squadLimit(2), [n, x.units.length]);
  ok('and there is room for more', ARMY_MAX === 1000000000000009000000000000 && BigInt(ARMY_MAX_TEXT.replace(/,/g, '')) === 1000000000000009000000000000n);
}
{ // when every person is out, bots can't keep the host waiting
  const h = new Host(), me = h.addHuman('Me'); h.addBot(); h.addBot(); h.addBot(); h.start(); h.tick(3.1);
  const x = h as unknown as Inside, until = (s: number) => { for (let i = 0; i < s / STEP && h.phase === 'war'; i++) x.step(STEP); };
  for (const b of h.players.values()) b.castle.hp = b.castle.max = 1e9;
  until(100); ok('bots fight on while a person is in', h.phase === 'war');
  x.hurt(me.castle, 1e12, h.bots()[0].id); until(50);
  ok('and get a minute after that', h.phase === 'war');
  until(15); ok('then the strongest one wins', h.phase === 'end' && h.bots().filter((b) => b.alive).length === 1 && h.winner === h.bots().find((b) => b.alive)!.id && me.place === 4, h.phase);
}
{ // castles only start to crack after 12 hours
  const { h, x, me, run } = war(2);
  h.clock = 12 * 3600 - 5; run(4);
  ok('no cracks just before 12 hours', me.castle.hp === me.castle.max);
  run(3);
  ok('cracks after 12 hours', me.castle.hp < me.castle.max);
}
{ // a long war with a thousand lines each stays quick
  const { h, x, me, foes: [foe], run } = war(2);
  for (const p of [me, foe]) {
    p.castle.hp = p.castle.max = 1e15; p.hold = false; p.gold = 1e12; p.barracks = 5; p.castle.lvl = 5;
    for (let i = 0; i < 1000; i++) p.lines.push({ k: i % UNITS.length, lvl: 5, t: 0 });
  }
  run(120);
  const t = performance.now(); run(15);
  const ms = (performance.now() - t) / 300;
  ok('a thousand lines each stay quick', ms < 10, `${ms.toFixed(2)} ms a step, ${x.units.length} squads, ${Math.round(h.army(me) + h.army(foe))} spaces`);
}
{ // speed: five players with ten maxed tiny dwarf lines each, all fighting in the middle
  const { h, x, me, foes, run } = war(MAX_PLAYERS);
  for (const p of [me, ...foes]) {
    p.castle.hp = p.castle.max = 1e9; p.gold = 1e9; p.hold = false;
    for (let i = 0; i < 10; i++) h.act(p.id, 'line', K.tiny);
    for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) h.act(p.id, 'lineup', i);
    for (let i = 0; i < 5; i++) h.act(p.id, 'barracks');
  }
  run(30);
  const t = performance.now(); let worst = 0;
  for (let i = 0; i < 300; i++) { const a = performance.now(); x.step(STEP); worst = Math.max(worst, performance.now() - a); }
  const ms = (performance.now() - t) / 300;
  ok('a step stays quick with a huge army', ms < 10, `${ms.toFixed(2)} ms on average, ${worst.toFixed(1)} worst, ${x.units.length} squads, ${Math.round([me, ...foes].reduce((s, p) => s + h.army(p), 0) * 10)} tiny dwarfs`);
}
process.exit(bad ? 1 : 0);
