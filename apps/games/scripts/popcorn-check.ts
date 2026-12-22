// npm run popcorn-check: P.C. with bots only, headless. Plays each stage a few times and checks that rounds end
// (cleared or everyone popped), that the next round starts, and that bots clear Butter at least sometimes.
import { Host, MELT_TIME, STAGES } from '../src/games/popcorn/sim';

const DT = 1 / 60;
let bad = 0;
for (let st = 0; st < STAGES.length; st++) {
  let clears = 0, fails = 0, pops = 0;
  const tries = 6;
  for (let i = 0; i < tries; i++) {
    const h = new Host(4);
    h.restart(st);
    let ended: 'clear' | 'fail' | '' = '';
    let survivors = 0;
    h.onRoundEnd = (how, s) => { ended = how; survivors = s.length; };
    const limit = 3 + STAGES[st].time + MELT_TIME + 2;
    let maxShots = 0;
    for (let t = 0; t < limit && !ended; t += DT) { h.step(DT); maxShots = Math.max(maxShots, h.shots.length); }
    if (!ended) { console.log(`stage ${st}: round never ended`); bad++; continue; }
    if (ended === 'clear') clears++; else fails++;
    pops += 4 - survivors;
    const snap = JSON.stringify(h.snapshot()).length;
    if (snap > 12000) { console.log(`stage ${st}: snapshot too big (${snap})`); bad++; }
    // the next round starts
    for (let t = 0; t < 6; t++) h.step(1);
    if (h.phase !== 'ready' && h.phase !== 'play') { console.log(`stage ${st}: next round didn't start (${h.phase})`); bad++; }
    if (i === 0) console.log(`  stage ${STAGES[st].name}: most shots on the pan ${maxShots}, snapshot ${snap} chars`);
  }
  console.log(`${STAGES[st].name}: ${clears} cleared, ${fails} everyone popped, ${pops} of ${tries * 4} bots popped`);
  if (st === 0 && clears === 0) { console.log('bots never clear Butter'); bad++; }
}
if (bad) { console.log(`${bad} problem(s)`); process.exit(1); }
console.log('ok');
