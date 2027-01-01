// Rides all the maps with the computer rider and fails if one can't be finished.
//   npm test             every map
//   npm test -- 12       one map, with every crash
//   npm test -- --write  also saves the time of each ride to src/times.json (star times come from it)
import { build } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

if (isMainThread) await main();
else {
  const game = await import(workerData.file);
  parentPort.on('message', (i) => parentPort.postMessage(rideMap(game, i)));
}

function rideMap({ MAPS, buildMap, Ride, Pilot, DT }, i) {
  const track = buildMap(i);
  const ride = new Ride(track);
  const pilot = new Pilot(ride);
  const crashes = [];
  let time = 0;
  let coins = 0;
  let finished = false;
  while (ride.st.mode !== 'done' && time < 150 && crashes.length < 40) {
    ride.step(pilot.next());
    time += DT;
    for (const e of ride.events.splice(0)) {
      if (e.type === 'coin') coins++;
      if (e.type === 'finish') finished = true;
      if (e.type === 'crash') { crashes.push(`${e.why}@${ride.st.x.toFixed(0)}`); ride.respawn(); }
    }
  }
  const ok = finished && stuck(Ride, Pilot, DT, track).length === 0;
  if (finished && !ok) crashes.push(`stuck after checkpoint ${stuck(Ride, Pilot, DT, track).join(', ')}`);
  const text = `${ok ? 'ok  ' : 'FAIL'} ${String(i + 1).padStart(2)} ${MAPS[i].name.padEnd(18)} ${time.toFixed(1)}s ${track.length.toFixed(0)}m coins ${coins}/${track.coins.length} crashes ${crashes.length} ${crashes.slice(0, 8).join(' ')}${ok ? '' : ` stopped@${ride.st.x.toFixed(0)}`}`;
  return { i, ok, time: Math.round(time * 10) / 10, text };
}

/** Checkpoints you can't get away from when you start there, standing still. */
function stuck(Ride, Pilot, DT, track) {
  return track.checks.map((_, i) => i).filter((i) => {
    const ride = new Ride(track);
    ride.st.check = i;
    ride.respawn();
    const pilot = new Pilot(ride);
    for (let t = 0; t < 60; t += DT) {
      ride.step(pilot.next());
      if (ride.st.check > i || ride.st.mode === 'done') return false;
      if (ride.st.mode === 'crash') ride.respawn();
    }
    return true;
  });
}

async function main() {
  const root = new URL('..', import.meta.url).pathname;
  const dir = mkdtempSync(join(tmpdir(), 'maps-'));
  const file = join(dir, 'game.mjs');
  await build({
    stdin: { contents: "export * from './src/maps'; export * from './src/ride'; export * from './src/pilot';", resolveDir: root, loader: 'ts' },
    bundle: true, format: 'esm', outfile: file, logLevel: 'error',
  });
  const { MAPS } = await import(file);
  const only = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 0);
  const todo = only ? [only - 1] : MAPS.map((_, i) => i);
  const done = [];
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), todo.length) }, () => new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { file } });
    const next = () => {
      if (todo.length) w.postMessage(todo.shift());
      else void w.terminate().then(resolve);
    };
    w.on('message', (r) => { done[r.i] = r; next(); });
    w.on('error', reject);
    next();
  })));
  rmSync(dir, { recursive: true });
  const list = done.filter(Boolean);
  for (const r of list) console.log(r.text);
  if (process.argv.includes('--write') && !only) writeFileSync(join(root, 'src/times.json'), JSON.stringify(list.map((r) => r.time)) + '\n');
  const bad = list.filter((r) => !r.ok).length;
  if (bad) { console.error(`${bad} map(s) can't be finished`); process.exit(1); }
}
