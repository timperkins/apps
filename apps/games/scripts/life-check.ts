// Lives 600 whole lives in Big Little Life with random choices, and checks the story and the town hold together.
import { CHATS, ENDINGS, EVENTS, FUNS, PEOPLE, STAGES } from '../src/games/big-little-life/data';
import { canPick, choose, ending, event, newLife, randomBaby, sub, tryFun, befriend } from '../src/games/big-little-life/life';
import { ITEMS, SPOTS, path, setExtra } from '../src/games/big-little-life/world';
import { EXTRA_BOXES } from '../src/games/big-little-life/extras';

let bad = 0;
const fail = (m: string) => { bad++; console.log('✗', m); };
const ids = new Set<string>();
for (const e of EVENTS) {
  if (ids.has(e.id)) fail(`two events called ${e.id}`); ids.add(e.id);
  if (!SPOTS[e.at]) fail(`${e.id}: no spot ${e.at}`);
  if (e.who && !PEOPLE.some((p) => p.id === e.who)) fail(`${e.id}: no person ${e.who}`);
  if (!e.opts.some((o) => !o.need)) fail(`${e.id}: every choice is locked`);
  for (const o of e.opts) {
    if (!/^([hsbkm][+-]\d+ ?)+$/.test(o.e)) fail(`${e.id}: odd effects "${o.e}"`);
    if (/[{}]/.test(sub(newLife('Bo', randomBaby().look), o.out + e.text + o.t))) fail(`${e.id}: unfilled name`);
  }
}
const start = SPOTS.yard;
for (const boxes of [[], Object.values(EXTRA_BOXES)]) {
  setExtra(boxes);
  for (const [k, s] of Object.entries(SPOTS)) { const p = path(start.x, start.z, s.x, s.z); if (!p) fail(`no way to ${k}`); else { const l = p.at(-1)!; if (Math.hypot(l.x - s.x, l.z - s.z) > 1) fail(`${k} is blocked`); } }
  for (const f of FUNS) { const it = ITEMS.find((i) => i.fun?.[0] === f.at); if (!it) { fail(`no thing for ${f.id}`); continue; } const p = path(start.x, start.z, it.fun![1], it.fun![2]); const l = p?.at(-1); if (!l || Math.hypot(l.x - it.fun![1], l.z - it.fun![2]) > 0.9) fail(`can't reach ${f.id}`); }
}
for (const p of PEOPLE) for (const h of p.haunts) if (!SPOTS[h]) fail(`${p.id} can't go to ${h}`);

const ends = new Map<string, number>(), seen = new Set<string>(); let total = 0; const st = { h: 0, s: 0, b: 0, k: 0 };
for (let n = 0; n < 600; n++) {
  const b = randomBaby(), L = newLife(b.name, b.look);
  for (let i = 0; i < 80 && L.phase === 'story'; i++) {
    if (!L.open.length) { fail(`stuck at ${STAGES[L.stage].name}`); break; }
    const id = L.open[Math.floor(Math.random() * L.open.length)], e = event(id);
    const ok = e.opts.map((_, k) => k).filter((k) => canPick(L, e.opts[k]));
    seen.add(id); total++;
    if (n % 2 && Math.random() < 0.5) { const f = FUNS[Math.floor(Math.random() * FUNS.length)]; tryFun(L, f.id, f.ask?.opts[0]); }
    if (n % 3 === 0) befriend(L, PEOPLE[Math.floor(Math.random() * PEOPLE.length)].id, CHATS[0].plus);
    const before = L.stage;
    choose(L, id, ok[Math.floor(Math.random() * ok.length)]);
    if (L.stage !== before || L.phase !== 'story') for (const m of EVENTS) if (m.stage === before && m.must && !m.if && !L.used.includes(m.id)) fail(`${m.id} never happened`);
  }
  if (L.phase !== 'party') fail('a life never ended');
  for (const k of ['h', 's', 'b', 'k'] as const) st[k] += L.st[k] / 600;
  const e = ending(L, [...ends.keys()]).id; ends.set(e, (ends.get(e) ?? 0) + 1);
}
for (const e of EVENTS) if (!seen.has(e.id)) fail(`${e.id} never comes up`);
console.log(`${EVENTS.length} events, ${EVENTS.reduce((a, e) => a + e.opts.length, 0)} choices, about ${(total / 600).toFixed(1)} a life; stats at 90:`, Object.fromEntries(Object.entries(st).map(([k, v]) => [k, Math.round(v)])));
console.log(`endings seen ${ends.size}/${ENDINGS.length}:`, [...ends].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
for (const e of ENDINGS) if (!ends.has(e.id) && e.id !== 'explorer') fail(`nobody ever got the ending ${e.id}`);
console.log(bad ? `${bad} problems` : '✓ all good');
process.exit(bad ? 1 : 0);
