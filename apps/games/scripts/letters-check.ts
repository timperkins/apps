// Tiny Kingdoms check: the Black King's letters come, every answer changes the attack the way it says, and ignoring him
// makes him grumpy. npm run letters-check
import { Game } from '../src/games/tiny-kingdoms/game';
import { LETTERS, PLANS, hasLetter, type Plan } from '../src/games/tiny-kingdoms/letters';

let bad = 0;
const ok = (good: boolean, m: string) => { console.log(`  ${good ? '✓' : '✗'} ${m}`); if (!good) bad++; };
const BLACK = 4;

/** Plays up to an attack, answering its letter with this plan, and says what marched out. */
function play(plan: Plan | null) {
  const g = new Game(1234, 'normal');
  g.addKingdom(0);
  const army = () => g.units.filter((u) => u.team === BLACK && !u.garrison);
  for (let i = 0; i < 10000 && !g.letters.mail; i++) g.update(0.05);
  const mail = g.letters.mail;
  if (!mail) return null;
  // use a letter that has the answer we want
  const at = plan && plan !== 'ignored' ? LETTERS.findIndex((l) => l.answers.some((a) => a[1] === plan)) : mail[1];
  mail[1] = at;
  const left = g.nextWave, gold = g.kingdoms[0].stock.gold, count = () => g.units.filter((u) => u.kind === 'sheep').length;
  if (plan && plan !== 'ignored') {
    if (g.answerLetter(0, mail[0], LETTERS[at].answers.findIndex((a) => a[1] === plan))) return null;
    if (!g.answerLetter(0, mail[0], 0)) return null; // a second answer must be refused
  }
  const wait = g.nextWave, gift = g.kingdoms[0].stock.gold - gold;
  let sheep = 0;
  for (let i = 0; i < 3000 && g.wave < 1; i++) { sheep = count(); g.update(0.05); }
  const a = army();
  return { g, left, wait, gift, n: a.length, hp: Math.max(0, ...a.map((u) => u.maxHp)), sheep: count() - sheep, msgs: g.msgs.join(' | ') };
}

const base = play('ignored')!;
ok(!!base && base.left <= 38 && base.left > 36, 'the first letter comes about 38 seconds before the attack');
ok(base.msgs.includes(PLANS.ignored.word), 'no answer: he is grumpy');
const r = Object.fromEntries((['furious', 'giggles', 'scared', 'sneaky', 'gift', 'sheep', 'champion'] as Plan[]).map((p) => [p, play(p)!]));
ok(Object.values(r).every(Boolean), 'every answer is taken once');
ok(r.furious.n > r.scared.n && r.furious.hp < r.scared.hp, `furious: more and weaker (${r.furious.n} with ${r.furious.hp} health); scared: fewer and tougher (${r.scared.n} with ${r.scared.hp})`);
ok(r.giggles.wait > r.giggles.left + 20, 'giggles: the attack is late');
ok(r.sneaky.wait <= 5, 'sneaky: the attack is right now');
ok(r.gift.gift === 40, 'gift: gold for you');
ok(r.sheep.sheep >= 5, `sheep: ${r.sheep.sheep} more sheep`);
ok(r.champion.n === 1 && r.champion.hp > 200, `champion: one soldier with ${r.champion.hp} health`);
const g = r.champion.g, champ = g.units.find((u) => u.team === BLACK && !u.garrison)!, before = g.kingdoms[0].stock.gold;
champ.dead = true; champ.hp = 0; g.update(0.05); g.update(0.05);
ok(g.kingdoms[0].stock.gold >= before + 80, 'beating the champion pays 80 gold');
ok([1, 2, 4, 6].every(hasLetter) && ![3, 5, 7].some(hasLetter), 'letters for attacks 1, 2, 4, 6…');
ok(LETTERS.every((l) => l.answers.length === 3 && new Set(l.answers.map((a) => a[1])).size === 3), 'every letter has 3 different answers');
if (bad) { console.log(`${bad} problem(s)`); process.exit(1); }
console.log('Letters ok');
