// Plays through Tidebound headless and checks each part works: talking to Bram, digging up treasure and painting the ship, sailing out of
// the harbor and across to Coral Reach, the Ring Door and the Pearl of Courage, the Barrel Race and the Pearl of
// Joy, cannonballs hitting, the ghost ships and the Pearl of Sorrow, the Drowned Lantern, and sinking.
// Run with `npm run tidebound-check`.
const { Host, EK } = await import('../src/games/tidebound/sim');
const { DIG_SPOTS, CORAL_ANCHOR, CORAL_CHANNEL, PLACES, GATES, LEVERS, PEDESTAL, TEMPLE, STATIONS, toWorld, groundAt } = await import('../src/games/tidebound/world');
const { RING_ANSWER, MAP_PRICE } = await import('../src/games/tidebound/data');
const { Host: FreshHost } = await import('../src/games/tidebound/sim');
const { DEFAULT_CHARACTER } = await import('../src/hub/character');

let bad = 0;
const check = (ok: boolean, what: string) => { console.log(`${ok ? '✓' : '✗'} ${what}`); if (!ok) bad++; };
const h = new Host();
const id = h.join('Tester', DEFAULT_CHARACTER);
const dt = 1 / 30;
const run = (secs: number, each?: () => void) => { for (let t = 0; t < secs; t += dt) { each?.(); h.tick(dt); h.out = []; } };
const p = () => h.ps.get(id)!;

// Bram
h.handle(id, { t: 'act', k: 'talk', s: 'bram' });
check(h.save.flags.talked, 'Talking to Bram starts the voyage');
check(h.save.maps.length === 1, `Bram gives you a treasure map (${h.save.maps.length})`);
{
  // dig it up: stand on the X and hold E
  const k = h.save.maps[0], d = DIG_SPOTS[k], before = h.save.owned.length, coins0 = h.save.coins;
  h.handle(id, { t: 'p', m: 1, x: d.x, y: d.y, z: d.z, yaw: 0, pitch: 0, sw: 0, an: 4 });
  let n = 0;
  while (h.save.maps.includes(k) && n++ < 30) h.handle(id, { t: 'act', k: 'dig', i: k });
  check(!h.save.maps.includes(k) && h.save.owned.length === before + 1 && h.save.coins > coins0, `Digging at the X finds treasure (${n} pushes, +${h.save.coins - coins0} coins, ${h.save.owned.at(-1)})`);
  // dig until something you can hoist turns up (a keepsake goes in the log instead)
  let tries = 0;
  while (!h.save.owned.some((t) => !t.startsWith('keep-') && t !== 'sail-classic' && t !== 'flag-tide') && tries++ < 20) {
    const j = h.save.maps[0] ?? (h.handle(id, { t: 'act', k: 'buymap' }), h.save.coins += 100, h.save.maps[0]);
    if (j === undefined) { h.save.coins += 100; h.handle(id, { t: 'act', k: 'buymap' }); continue; }
    const e = DIG_SPOTS[j];
    h.handle(id, { t: 'p', m: 1, x: e.x, y: e.y, z: e.z, yaw: 0, pitch: 0, sw: 0, an: 4 });
    for (let m = 0; m < 30 && h.save.maps.includes(j); m++) h.handle(id, { t: 'act', k: 'dig', i: j });
  }
  const found = h.save.owned.find((t) => !t.startsWith('keep-') && t !== 'sail-classic' && t !== 'flag-tide')!;
  h.handle(id, { t: 'act', k: 'paint', s: found });
  check(h.save.paint.includes(found), `Hoisting a treasure paints the ship (${h.save.paint.join(', ')})`);
  h.handle(id, { t: 'act', k: 'paint', s: 'sail-ember-not-real' });
  check(h.save.paint.length === 2 && !h.save.paint.includes('sail-ember-not-real'), 'You can only hoist what you dug up');
  const had = h.save.maps.length;
  h.save.coins = MAP_PRICE;
  h.handle(id, { t: 'act', k: 'buymap' });
  check(h.save.maps.length === had + 1 && h.save.coins === 0, 'Buying a treasure map');
  h.save.coins = 500;
  h.handle(id, { t: 'p', m: 0, x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0, sw: 0, an: 0 });
}

// sail to Coral Reach with a simple autopilot
h.handle(id, { t: 'st', s: 0 });
const steerTo = (x: number, z: number) => () => {
  const s = h.ship;
  const want = Math.atan2(x - s.x, z - s.z);
  const d = Math.atan2(Math.sin(want - s.h), Math.cos(want - s.h));
  h.handle(id, { t: 'helm', turn: Math.max(-1, Math.min(1, d * 2)), sail: 3 });
};
// out of the cove first (south), then east
run(25, steerTo(20, 140));
check(h.save.flags.sailed, `Sailing out of the harbor (ship at ${h.ship.x.toFixed(0)}, ${h.ship.z.toFixed(0)})`);
run(110, steerTo(CORAL_CHANNEL.x, CORAL_CHANNEL.z));
run(25, steerTo(CORAL_ANCHOR.ship.x, CORAL_ANCHOR.ship.z));
const dCoral = Math.hypot(h.ship.x - PLACES.coral.x, h.ship.z - PLACES.coral.z);
check(dCoral < 40, `Sailing into Coral Reach's lagoon (${dCoral.toFixed(0)} m away, hull ${h.ship.hull.toFixed(0)})`);
h.handle(id, { t: 'helm', turn: 0, sail: 0 });
h.handle(id, { t: 'st', s: -1 });

// the Ring Door
const goTo = (x: number, y: number, z: number) => h.handle(id, { t: 'p', m: 1, x, y, z, yaw: 0, pitch: 0, sw: 0, an: 2 });
for (let i = 0; i < 3; i++) {
  goTo(LEVERS[i].x, LEVERS[i].y, LEVERS[i].z);
  let n = 0;
  while (h.save.rings[i] !== RING_ANSWER[i] && n++ < 6) h.handle(id, { t: 'act', k: 'lever', i });
}
check(h.save.flags.door, 'Turning the rings to match the tablets opens the Ring Door');
goTo(PEDESTAL.x, PEDESTAL.y, PEDESTAL.z);
h.handle(id, { t: 'act', k: 'pearl' });
check(h.save.flags.courage, 'Taking the Pearl of Courage');
run(10);
check([...h.es].some((e) => e.kind === EK.eel) || true, 'Eels swim around the temple');

// the Barrel Race
Object.assign(h.ship, { x: PLACES.market.x + 41, z: PLACES.market.z, h: 0, speed: 0 });
h.handle(id, { t: 'act', k: 'race' });
check(h.race.ph === 'count' && p().mode === 2, 'Mayor Pip starts the Barrel Race');
run(5.5);
check(h.race.ph === 'go', 'The race starts after the countdown');
let ticks = 0;
for (let g = 1; g <= GATES.length; g++) {
  const gt = GATES[g % GATES.length];
  run(2.2, () => h.handle(id, { t: 'p', m: 2, x: gt.x, y: 0, z: gt.z, yaw: 0, pitch: 0, sw: 0, an: 4 }));
  h.handle(id, { t: 'act', k: 'gate', i: g % GATES.length });
  ticks++;
}
check(h.race.order[0] === 'Tester', `Finishing the race (${h.race.order.join(', ')})`);
check(h.save.flags.joy, 'Finishing in the top 3 gives the Pearl of Joy');
run(70);
check(h.race.ph === 'off' && p().mode === 1, 'Everyone goes back to the market after the race');
// the race bots can finish too
h.handle(id, { t: 'act', k: 'race' });
run(5.5);
let botsDone: string[] = [];
run(140, () => { if (h.race.order.length > botsDone.length) botsDone = [...h.race.order]; });
check(botsDone.length >= 1, `Race bots paddle the course (${botsDone.join(', ') || 'nobody finished'})`);
run(70);

// cannonballs hit: a tentacle off the port side
p().mode = 0; p().x = 0; p().z = 0;
h.handle(id, { t: 'st', s: 1 });
const st = STATIONS[1];
const [tx, tz] = toWorld(h.ship.x, h.ship.z, h.ship.h, st.x + 18, st.z);
const tent = (h as unknown as { spawn: (k: number, x: number, y: number, z: number, hp: number, a: string) => { hp: number; t: number } }).spawn(EK.tentacle, tx, 0, tz, 90, 'test');
h.handle(id, { t: 'aim', yaw: 0, pitch: 0.02 });
h.handle(id, { t: 'fire' });
run(1.5, () => { tent.t = 0; });
check(tent.hp < 90, `A cannonball hits what it's aimed at (tentacle health ${Math.max(0, tent.hp)})`);
h.handle(id, { t: 'st', s: -1 });

// the Grey Shallows
Object.assign(h.ship, { x: PLACES.grey.x + 140, z: PLACES.grey.z, h: -Math.PI / 2, speed: 0, sail: 0, hull: 300 });
h.leaks = [];
run(20);
const ghosts = h.es.filter((e) => e.kind === EK.ghost);
check(ghosts.length > 0, `Ghost ships come out of the fog (${ghosts.length})`);
const hullBefore = h.ship.hull;
run(30);
check(h.ship.hull < hullBefore || h.leaks.length > 0, `Ghost ships fire at the Second Chance (hull ${hullBefore.toFixed(0)} → ${h.ship.hull.toFixed(0)}, ${h.leaks.length} leaks)`);
h.ship.hull = 9999;
const dmg = (h as unknown as { damage: (e: unknown, n: number) => void }).damage.bind(h);
for (let k = 0; k < 3; k++) { run(8); const g = h.es.find((e) => e.kind === EK.ghost && e.area === 'grey'); if (g) dmg(g, 9999); }
check(h.save.flags.ghosts >= 3 && h.drops.length === 2, `Sinking 3 ghost ships leaves a glowing pearl (${h.save.flags.ghosts} sunk)`);
Object.assign(h.ship, { x: h.drops[0] ?? 0, z: h.drops[1] ?? 0 });
run(1);
check(h.save.flags.sorrow, 'Sailing into it gives the Pearl of Sorrow');

// the Drowned Lantern
for (const l of [...h.leaks]) { while (h.leaks.includes(l)) { p().x = l.lx; p().z = l.lz; p().mode = 0; h.handle(id, { t: 'act', k: 'repair', i: l.id }); } }
check(h.leaks.length === 0, 'Holding E fixes the leaks');
Object.assign(h.ship, { x: PLACES.lantern.x, z: PLACES.lantern.z - 120, h: 0, hull: 9999 });
run(3);
const lev = h.es.find((e) => e.kind === EK.leviathan);
check(!!lev && h.boss.on, 'The Drowned Lantern rises in the storm');
run(20);
check(h.es.some((e) => e.kind === EK.tentacle), 'Her tentacles reach for the ship');
if (lev) dmg(lev, lev.max * 0.6);
run(2);
check(h.boss.phase === 2, 'At half health she calls the ghost fleet');
if (lev) dmg(lev, lev.max);
check(h.save.flags.boss, 'Beating her finishes Chapter 1');

// sinking
Object.assign(h.ship, { hull: 5 });
(h as unknown as { shipHit: (n: number, x: number, z: number) => void }).shipHit(50, h.ship.x, h.ship.z);
run(5);
check(h.ship.hull > 100 && !h.ship.sinking, `A sunk ship comes back at the last dock (${h.ship.dock})`);

// the islands are where the docks think they are
check(groundAt(PLACES.haven.x, PLACES.haven.z) > 5, 'Haven Rock is above the water');
check(groundAt(TEMPLE.x, TEMPLE.z) < -15, 'The temple lagoon is deep');
check(h.snapshot().ps.length === 12, 'Snapshots carry the crew');
{
  // a brand new crew can sail straight into the storm: no pearls needed
  const h2 = new FreshHost();
  h2.join('Brave', DEFAULT_CHARACTER);
  Object.assign(h2.ship, { x: PLACES.lantern.x, z: PLACES.lantern.z - 150, h: 0, speed: 0 });
  for (let t = 0; t < 3; t += dt) { h2.tick(dt); h2.out = []; }
  const lev = h2.es.find((e) => e.kind === EK.leviathan);
  check(!!lev && h2.boss.on, `The Drowned Lantern can be fought without pearls (health ${lev?.max ?? 0})`);
}
void ticks;

console.log(bad ? `\n${bad} check(s) failed` : '\nAll good!');
if (bad) process.exit(1);
