// Builds every game in games/<name>/ and copies it to dist/<name>/, so it is served at
// rog.trom.dev/<name>/. Runs after the picker's own build (which empties dist/).
// Each game is a self-contained Vite app with its own package.json and package-lock.json,
// built with base './' so it works under a path and on preview channels.
import { execSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const gamesDir = join(root, 'games');
const dist = join(root, 'dist');
const only = process.argv[2];

const games = existsSync(gamesDir)
  ? readdirSync(gamesDir, { withFileTypes: true })
      .filter(d => d.isDirectory() && existsSync(join(gamesDir, d.name, 'package.json')))
      .map(d => d.name)
      .filter(n => !only || n === only)
  : [];

for (const name of games) {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`games/${name}: use lowercase letters, digits and dashes`);
  const dir = join(gamesDir, name);
  console.log(`\n== games/${name} ==`);
  const run = cmd => execSync(cmd, { cwd: dir, stdio: 'inherit', env: process.env });
  run(existsSync(join(dir, 'node_modules')) && !process.env.CI ? 'true' : 'npm ci --no-audit --no-fund');
  run('npm run build');
  const out = join(dist, name);
  rmSync(out, { recursive: true, force: true });
  cpSync(join(dir, 'dist'), out, { recursive: true });
}
console.log(`\nBuilt ${games.length} game(s) into dist/: ${games.join(', ') || 'none'}`);
