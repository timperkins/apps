// Prints the bots' star ratings per day, to tune difficulty: BALANCE=1 npx vitest run balance
import { it } from 'vitest';
import { playGame } from './bot';

it.skipIf(!process.env.BALANCE)('balance report', () => {
  for (const skill of [0.6, 0.9]) {
    for (const players of [1, 2, 4, 6]) {
      const s = playGame(players, skill, 42 + players);
      console.log(`skill ${skill} players ${players}: ${s.results.map((r) => r.stars).join(' ')} -> ${s.phase}`);
      if (skill === 0.9 && (players === 4 || players === 1)) {
        for (const r of s.results) {
          console.log('  day', r.day, r.breakdown.map((b) => `${b.label} ${b.score.toFixed(2)}`).join(', '));
          console.log(
            '    ',
            JSON.stringify({
              babySec: Math.round(r.stats.babySec),
              neglect: Math.round(r.stats.neglect),
              cry: Math.round(r.stats.crySec),
              feeds: r.stats.feeds,
              changes: r.stats.changes,
              naps: r.stats.naps,
              burnt: r.stats.burnt,
              woken: r.stats.woken,
              cleaned: r.stats.cleaned,
              messSec: Math.round(r.stats.messSec),
              toysEnd: r.stats.toysEnd,
              parents: r.stats.parentScores.map((x) => +x.toFixed(2)),
            }),
          );
        }
      }
    }
  }
});
