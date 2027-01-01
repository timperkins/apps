// Checks the deeper half of Mythmash Academy: combo marks, talents, growing beasts, and the Ember Hall (Year Two).
// An honest autopilot (it walks, dodges, gets hurt and can be knocked out) plays from the end of Year One down to
// floor 11, with 3 bots and then on its own. Run from apps/games: npm run mythmash-check
import { Host, type ToFriend } from '../src/games/mythmash/sim';
import { CLASSES, ENEMIES, EN, STEP, Z } from '../src/games/mythmash/data';
import { TALENTS, cleanKit, floorKind, masteryLevel } from '../src/games/mythmash/underhall';
import { step } from '../src/games/mythmash/world';

let bad = 0;
const ok = (c: boolean, what: string) => { console.log(`${c ? '✓' : '✗'} ${what}`); if (!c) bad++; };
const zero = () => ({ m: Array(8).fill(5), t: Array(16).fill(0), b: [2, 2, 2, 2] });

// ---------- small rules ----------
{
  const k = cleanKit({ m: [1, 9, 'x'], t: [2, 2, 1, 1, 1], b: [7] });
  ok(k.m[0] === 1 && k.m[1] === 5 && k.m[2] === 0 && k.t[0] === 2 && k.t[1] === 0 && k.t[4] === 0 && k.b[0] === 2, 'a kit from another device is tidied up (no talents without the stars)');
  ok(cleanKit(undefined).m.length === 8, 'friends on an old version (no kit) still work');
  ok(masteryLevel(0).level === 0 && masteryLevel(60).level === 1 && masteryLevel(99999).level === 5, 'mastery stars come from XP');
  ok(CLASSES.every((c) => TALENTS[c.id].flat().length === 4), 'every class has 4 talents');
}
const arena = (kit = zero()) => {
  const h = new Host({ step: STEP.home, unlocked: 15, deep: 10 });
  h.botFill = 0;
  const id = h.join('Tester', null, { cls: 0, lvl: 5, kit, beast: 0 }), p = h.players.get(id)!;
  h.handle(id, { t: 'board', act: 'under', floor: 6 });
  h.s.stage = 1; h.s.wave = 9; // no waves of its own
  const spawn = (h as unknown as { spawn(k: number, x: number, z: number, w: number): { id: number; hp: number; max: number; stun: number; armor: boolean; x: number; z: number } }).spawn.bind(h);
  p.x = 0; p.z = 3; p.y = 0;
  return { h, id, p, spawn };
};
for (let mark = 0; mark < 8; mark++) {
  const { h, id, p, spawn } = arena();
  const e = spawn(EN.husk, 0, 4.8, 60), other = spawn(EN.shade, 3, 6, 60);
  e.hp = e.max = 5000; other.hp = other.max = 5000;
  const priv = h as unknown as { hitEnemy(e: unknown, d: number, by: unknown, x: number, z: number, p: number, k: number): void };
  p.cls = mark; priv.hitEnemy(e, 1, p, 0, 0, 0, 0);
  p.cls = mark === 4 ? 0 : 4; h.out = [];
  h.handle(id, { t: 'sp', yaw: 0, pitch: 0 });
  const popped = h.out.some(({ m }) => m.t === 'fx' && m.k === 'combo' && m.n === mark);
  if (!popped || e.armor) ok(false, `${CLASSES[mark].name}'s mark did not set off`);
  else if (mark === 7) ok(true, 'all 8 marks set off with another class\'s skill, and crack armor');
}
{
  const { h, id, p, spawn } = arena();
  const e = spawn(EN.shade, 0, 4.8, 60); e.hp = e.max = 5000;
  h.handle(id, { t: 'atk', yaw: 0, pitch: 0 }); h.out = [];
  h.handle(id, { t: 'sp', yaw: 0, pitch: 0 });
  ok(!h.out.some(({ m }) => m.t === 'fx' && m.k === 'combo'), 'your own mark does not combo with your own skill');
  h.handle(id, { t: 'cls', cls: 4 }); h.handle(id, { t: 'sp', yaw: 0, pitch: 0 });
  ok(h.out.some(({ m }) => m.t === 'fx' && m.k === 'combo'), 'attack, switch class, skill: a combo on your own');
  h.handle(id, { t: 'cls', cls: 0 });
  ok(p.spCd > h.now() + 3, 'skills keep cooling down while you play another class');
}
for (let c = 0; c < 8; c++) for (const t of [0, 1, 2]) {
  const kit = zero(); kit.t = Array(16).fill(t);
  const { h, id, p, spawn } = arena(kit);
  h.handle(id, { t: 'cls', cls: c });
  const es = [0, 1, 2, 3].map((i) => { const e = spawn(EN.shade, i - 1.5, 5.4 + (i % 2), 60); e.hp = e.max = 9000; return e; });
  p.hp = 20;
  const hp0 = es.reduce((a, e) => a + e.hp, 0);
  h.handle(id, { t: 'sp2', yaw: 0, pitch: 0 });
  for (let i = 0; i < 90; i++) { h.tick(1 / 30); h.handle(id, { t: 'atk', yaw: 0, pitch: 0 }); if (i === 40) h.handle(id, { t: 'sp', yaw: 0, pitch: 0 }); }
  const dealt = hp0 - es.reduce((a, e) => a + e.hp, 0);
  if (!(dealt > 60) || !Number.isFinite(p.hp)) ok(false, `${CLASSES[c].name} with talents ${t}: dealt ${dealt.toFixed(0)}`);
  else if (c === 7 && t === 2) ok(true, 'every class\'s attack, both skills and all 32 talents run');
}

// ---------- playing it ----------
function play(bots: number, floors: number, lvl: number) {
  const h = new Host({ step: STEP.free, unlocked: 8 }); // an old save from the end of Year One (no "deep")
  h.botFill = bots;
  const id = h.join('Tester', null, { cls: 0, lvl, beast: 0, kit: cleanKit({ m: Array(8).fill(1), t: Array(16).fill(1), b: [1, 0, 0, 0] }) }), p = h.players.get(id)!;
  const who = bots ? `with ${bots} bots` : 'alone';
  let pick: number[] = [], downs = 0, wasDown = false, resets = 0, combos = 0;
  const read = () => {
    for (const { to, m } of h.out as { to: number; m: ToFriend }[]) {
      if (to !== -1 && to !== id) continue;
      if (m.t === 'boons') pick = m.pick;
      else if (m.t === 'tp') { p.body = { x: m.x, y: m.y, z: m.z, vy: 0, ground: true }; }
      else if (m.t === 'kb') { p.body.vy = m.vy; p.body.ground = false; }
      else if (m.t === 'toast' && m.text.startsWith('Everyone got')) resets++;
      else if (m.t === 'fx' && m.k === 'combo') combos++;
    }
    h.out = [];
  };
  const priv = h as unknown as { dodge(p: unknown): [number, number] | null; steer(p: unknown, x: number, z: number): [number, number]; waveR(w: unknown): number };
  let swapAt = 0;
  const go = (tx: number, tz: number, near: number) => {
    let dx = tx - p.x, dz = tz - p.z; const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    if (l < near) { dx *= l < near - 1 ? -0.5 : 0; dz *= l < near - 1 ? -0.5 : 0; }
    const away = priv.dodge(p);
    if (away) [dx, dz] = away;
    if (dx || dz) [dx, dz] = priv.steer(p, dx, dz);
    const jump = h.waves.some((w) => { const gap = Math.hypot(p.x - w.x, p.z - w.z) - priv.waveR(w); return gap > 0 && gap < 1.6; });
    if (!p.down) { step(h.world, p.body, dx, dz, jump, CLASSES[p.cls].speed * 0.95, 1 / 30); if (p.body.y < -5) p.body = { x: 0, y: 0, z: h.world.spawns[0][2], vy: 0, ground: true }; }
    h.handle(id, { t: 'p', x: p.body.x, y: p.body.y, z: p.body.z, yaw: Math.atan2(tx - p.x, tz - p.z) });
  };
  const frame = () => {
    if (pick.length) { h.handle(id, { t: 'boon', i: pick[0] }); read(); return; }
    let best = null as null | { x: number; z: number; y: number; k: number }, bd = 1e9;
    for (const e of h.enemies.values()) { if (ENEMIES[e.k].touch || e.guard) continue; const d = (e.x - p.x) ** 2 + (e.z - p.z) ** 2; if (d < bd) { bd = d; best = e; } }
    if (best) {
      const yaw = Math.atan2(best.x - p.x, best.z - p.z), c = CLASSES[p.cls], melee = c.atk.kind === 'melee', reach = melee ? c.atk.range + ENEMIES[best.k].r - 0.3 : 9;
      go(best.x, best.z, reach);
      if (Math.sqrt(bd) < reach + 1.5) { h.handle(id, { t: 'atk', yaw, pitch: 0 }); h.handle(id, { t: 'sp', yaw, pitch: 0 }); h.handle(id, { t: 'sp2', yaw, pitch: 0 }); }
      // knight and spellcaster, back and forth, when both skills are used up
      if (h.now() > swapAt && p.spCd > h.now() && p.sp2Cd > h.now()) { swapAt = h.now() + 4; h.handle(id, { t: 'cls', cls: p.cls === 0 ? 4 : 0 }); }
    } else if (h.s.stage === 2) { go(0, h.world.uses.find((u) => u.id === 'down')!.z, 1); h.handle(id, { t: 'use', id: 'down' }); }
    else {
      const f = floorKind(h.s.floor);
      const u = f === 'lamps' ? h.world.uses.find((q) => q.id.startsWith('lamp:') && !(h.s.runes & (1 << Number(q.id.slice(5))))) : f === 'memory' ? h.world.uses.find((q) => q.id === 'memory') : null;
      go(u?.x ?? 0, u?.z ?? 0, 1.4);
      if (u) h.handle(id, { t: 'use', id: u.id });
    }
    h.tick(1 / 30); h.sceneDone(); read();
    if (p.down && !wasDown) downs++;
    wasDown = !!p.down;
  };
  read();
  const at = (u: string) => { const q = h.world.uses.find((x) => x.id === u)!; p.x = q.x; p.z = q.z; p.y = q.y; h.handle(id, { t: 'use', id: u }); };
  at('stairs');
  if (bots) ok(h.s.step === STEP.free, 'the stairs stay locked until you talk to Hale');
  at('npc:hale');
  if (bots) ok(h.s.step === STEP.under, 'Hale tells the truth and Year Two starts');
  h.handle(id, { t: 'board', act: 'under', floor: 1 }); read();
  const times: string[] = [];
  let f = 1, t0 = h.now(), d0 = 0;
  let still = 0, lx = 0, lz = 0;
  while (h.s.floor <= floors && h.now() - t0 < 600) {
    frame();
    // this simple autopilot can wedge itself between a pillar and a lamp (about 1 run in 300): walk it back to the door
    if (Math.hypot(p.x - lx, p.z - lz) > 1.5 || h.enemies.size) { still = h.now(); lx = p.x; lz = p.z; }
    else if (h.now() - still > 20) { p.body = { x: 0, y: 0, z: h.world.spawns[0][2], vy: 0, ground: true }; still = h.now(); }
    if (h.s.floor !== f) { times.push(`${f}:${(h.now() - t0).toFixed(0)}s${downs > d0 ? `/${downs - d0} KO` : ''}`); f = h.s.floor; t0 = h.now(); d0 = downs; }
  }
  console.log(`  ${who}, level ${lvl}: ${times.join('  ')}  (floor restarts ${resets}, combos ${combos})`);
  ok(h.s.floor > floors, `reached floor ${h.s.floor} ${who}`);
  if (h.s.floor <= floors) return;
  ok(h.s.step === STEP.home && h.s.deep >= 10, 'Vesper came home (Year Two is done)');
  ok(combos > 5, `combos happen in normal play (${combos})`);
  p.x = 0; p.z = h.world.uses.find((u) => u.id === 'up')!.z; h.handle(id, { t: 'use', id: 'up' });
  ok(h.s.zone === Z.academy && h.world.uses.some((u) => u.id === 'npc:vesper') && p.boons.every((b) => !b), 'back upstairs: Vesper is in the courtyard, blessings are gone');
  h.handle(id, { t: 'board', act: 'under', floor: 11 });
  ok(h.s.floor === 11 && p.offers === 6, 'you can start again from floor 11, with catch-up blessings');
}
const only = process.argv[2];
if (only !== 'solo') play(3, 10, 8);
if (only !== 'team') play(0, 10, 10);
console.log(bad ? `${bad} problems` : 'All good!');
process.exit(bad ? 1 : 0);
