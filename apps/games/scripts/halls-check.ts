// Checks the lobby table (src/hub/halls/choices.ts) against the list of games: npm run halls-check
import { readFileSync } from 'node:fs';
import { HALLS, NO_LOBBY, OWN_LOBBY } from '../src/hub/halls/choices';
import { FIGHTS, toyFor } from '../src/hub/halls/toys';

const ids = [...readFileSync('src/games/registry.ts', 'utf8').matchAll(/^ {4}id: '([^']+)'/gm)].map((m) => m[1]);
const bad: string[] = [];
for (const id of ids) {
  const own = OWN_LOBBY.has(id) || NO_LOBBY.has(id), h = HALLS[id];
  if (own === !!h) bad.push(own ? `${id} has its own lobby and a hall` : `${id} has no lobby: add it to HALLS`);
  if (!h) continue;
  const toy = toyFor(id);
  if (!(toy.shot || toy.how === 'swing') || !toy.held || toy.word.length > 9) bad.push(`${id}: nothing good to fight with or throw`);
  const labels = h.choices.map((c) => c.label);
  if (!h.choices.some((c) => !c.kept)) bad.push(`${id}: every portal needs a kept game`);
  if (new Set(labels).size !== labels.length) bad.push(`${id}: two portals with the same name`);
  for (const c of h.choices) {
    if (c.label.length > 18) bad.push(`${id}: "${c.label}" is too long for its portal`);
    if (c.steps?.some((s) => !s.trim())) bad.push(`${id}: ${c.label} has an empty step`);
  }
}
for (const id of Object.keys(HALLS)) if (!ids.includes(id)) bad.push(`${id} isn't a game`);
for (const id of Object.keys(FIGHTS)) if (!HALLS[id]) bad.push(`${id} fights, but has no lobby`);
if (ids.length < 100) bad.push('could not read the list of games');
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log(`ok: ${Object.keys(HALLS).length} lobbies, ${Object.values(HALLS).reduce((n, h) => n + h.choices.length, 0)} portals, ${OWN_LOBBY.size} games with their own, you fight in ${Object.keys(FIGHTS).length} and play catch in the rest`);
