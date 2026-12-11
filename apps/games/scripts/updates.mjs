// Tim's handwritten page: by each game, when it first came out, its latest update, and a More button with every update.
// This reads the git history of each game's folder and writes src/games/updates.json, which the launcher shows.
// Run it from apps/games with the whole history fetched: `npm run updates` (CI checkouts are shallow, so the file is committed).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 << 20 });
if (git('rev-parse', '--is-shallow-repository').trim() === 'true') {
  console.error('This clone is shallow. Fetch the history first, e.g. `git fetch --unshallow origin` or `git fetch --depth=5000 origin main`.');
  process.exit(1);
}

const ids = [...readFileSync('src/games/registry.ts', 'utf8').matchAll(/^\s{4}id: '([^']+)'/gm)].map((m) => m[1]);
// Games that also live somewhere else in the repo (O&D's real game is its own app, shown in a frame).
const extra = { 'o-and-d': ['../od'] };
// A commit that touches this many games at once is a sweep (a shared fix), not news for each game.
const SWEEP = 12;
// Tim's page: "you should not be able to go on instructions to see cheats", so updates about cheats stay off the list.
const HIDDEN = /cheat|\bJ ?\+ ?K\b|\bJ and K\b/i;

const day = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }); // YYYY-MM-DD

function clean(subject) {
  let s = subject.trim();
  const pr = s.match(/\(#(\d+)\)\s*$/);
  s = s.replace(/\s*\(#\d+\)\s*$/, '');
  s = s.replace(/^[a-z0-9-]+(\/[a-z0-9-]+)?:\s+/i, ''); // "games: " or "cook: " prefixes
  s = s.charAt(0).toUpperCase() + s.slice(1);
  return { text: s, pr: pr ? Number(pr[1]) : undefined };
}

// How many game folders each commit touched, to spot sweeps.
const touched = new Map();
let cur = null;
for (const line of git('log', '--no-merges', '--format=@%H', '--name-only', '--', 'src/games').split('\n')) {
  if (line.startsWith('@')) { cur = line.slice(1); touched.set(cur, new Set()); continue; }
  const m = line.match(/^apps\/games\/src\/games\/([^/]+)\//);
  if (m && cur) touched.get(cur).add(m[1]);
}

const out = {};
for (const id of ids) {
  const paths = [`src/games/${id}`, ...(extra[id] ?? [])];
  const log = git('log', '--no-merges', '--format=%H%x09%aI%x09%s', '--', ...paths).trim();
  if (!log) continue;
  const rows = log.split('\n').map((l) => { const [hash, date, ...rest] = l.split('\t'); return { hash, date, subject: rest.join('\t') }; });
  const first = rows[rows.length - 1];
  const list = [];
  const seen = new Set();
  for (const r of rows) {
    if (r !== first && (touched.get(r.hash)?.size ?? 0) >= SWEEP) continue;
    const { text, pr } = clean(r.subject);
    if (HIDDEN.test(text)) continue;
    const d = day(r.date);
    if (seen.has(d + text)) continue;
    seen.add(d + text);
    list.push(pr ? { d, t: text, pr } : { d, t: text });
  }
  out[id] = { out: day(first.date), updates: list };
}

writeFileSync('src/games/updates.json', JSON.stringify(out, null, 1) + '\n');
console.log(`Wrote src/games/updates.json for ${Object.keys(out).length} of ${ids.length} games.`);
