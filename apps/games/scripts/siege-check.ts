// Castle Wars (first called Stack & Siege) check: builds every rival castle, then plays bot-vs-bot battles headless and checks
// each one settles without falling down by itself and ends with a winner. npm run siege-check
import { KINGDOMS, LAND, STARTER, buildBotCastle, canPlace, cleanDesign, designCost } from '../src/games/stack-siege/data';
import { Battle } from '../src/games/stack-siege/sim';

let bad = 0;
const fail = (m: string) => { console.log('  ✗ ' + m); bad++; };

// the starter castle is legal and fits the first land
if (cleanDesign(STARTER, LAND[0].w, LAND[0].h).length !== STARTER.length) fail('starter castle does not fit');

KINGDOMS.forEach((K, level) => {
  const secs: number[] = [];
  let rivalWins = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const d = buildBotCastle(level, seed);
    if (designCost(d) > K.budget) fail(`${K.name} seed ${seed}: over budget ${designCost(d)} > ${K.budget}`);
    if (d.filter((c) => c.k === 'king').length !== 1) fail(`${K.name} seed ${seed}: needs exactly one king`);
    const rebuilt: typeof d = [];
    for (const c of [...d].sort((a, b) => a.y - b.y)) { const e = canPlace(rebuilt, c.x, c.y, c.k, K.w, K.h); if (e) fail(`${K.name}: ${e} at ${c.x},${c.y}`); rebuilt.push(c); }
    // settle check: before anyone can fire, nothing slides or tips over by itself
    const still = new Battle(d, K.w, buildBotCastle(level, seed + 50), K.w, level, seed);
    const start = still.parts.map((q) => ({ x: q.body.getPosition().x, y: q.body.getPosition().y }));
    for (let i = 0; i < 90; i++) still.step(1 / 60);
    const moved = still.parts.filter((q, i) => Math.hypot(q.body.getPosition().x - start[i].x, q.body.getPosition().y - start[i].y) > 0.25 || Math.abs(q.body.getAngle()) > 0.2);
    if (moved.length) fail(`${K.name} seed ${seed}: ${moved.length} parts moved while settling (${moved.map((q) => q.k).join(', ')})`);
    // a full bot-vs-bot battle (left side is the same-level castle played by a good bot)
    const b = new Battle(buildBotCastle(level, seed + 100), K.w, d, K.w, level, seed);
    b.autoBoth = true;
    let t = 0;
    while (!b.over && t < 400) { b.step(1 / 60); t += 1 / 60; }
    if (!b.over) fail(`${K.name} seed ${seed}: no winner after 400s`);
    else { secs.push(Math.round(t)); if (b.winner === 1) rivalWins++; }
  }
  console.log(`${String(level + 1).padStart(2)} ${K.name.padEnd(16)} battles: ${secs.join(', ')}s  rival won ${rivalWins}/6  cost ~${designCost(buildBotCastle(level, 1))}`);
});
console.log(bad ? `${bad} problem(s)` : 'all good');
process.exit(bad ? 1 : 0);
