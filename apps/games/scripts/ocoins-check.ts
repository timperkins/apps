// Checks what games pay in O-coins and that buying and using a boost works: npm run ocoins-check
import { autoUse, setAutoUse, BOOSTS, boostKey, boostsLeft, buyBoost, buyPack, buyUpgrade, dailyPresent, owned, shop, takeBoost, takeDouble, UPGRADES, withUpgrades } from '../src/hub/boosts';
import { addOcoins, getOcoins, payFor } from '../src/hub/ocoins';
import { loadFor } from '../src/hub/mods/state';
import { readFileSync } from 'node:fs';

let bad = 0;
const ok = (what: string, v: boolean) => { if (!v) bad++; console.log(`${v ? 'ok  ' : 'FAIL'} ${what}`); };

ok('nobody has a boost in Node', !takeBoost('ammo'));
const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };

const lost = { won: false }, won = { won: true }, hard = { won: true, level: 2 };
const five = (over: { won?: boolean; level?: number } | null) => payFor({ secs: 300, over });
ok(`winning pays more than losing (${five(won)} > ${five(lost)})`, five(won) > five(lost));
ok(`harder bots pay more (${five(hard)} > ${five(won)})`, five(hard) > five(won));
ok('longer play pays more', payFor({ secs: 900, over: lost }) > five(lost));
ok('every finished game pays something', payFor({ secs: 5, over: lost }) >= 1);
ok('opening and closing a game pays nothing', payFor({ secs: 10, over: null }) === 0);
ok('leaving pays less than finishing', five(null) < five(lost) && five(null) > 0);
ok('losing on purpose, fast, is no quick way to get rich', payFor({ secs: 5, over: lost }) * 12 <= 30);

const ids = new Set([...readFileSync('src/games/registry.ts', 'utf8').matchAll(/^    id: '([^']+)'/gm)].map((m) => m[1]));
for (const [id, list] of Object.entries(BOOSTS)) {
  if (!ids.has(id)) ok(`${id} is a game`, false);
  // the game (or the clicker mods it uses) really asks for each boost it sells
  const src = ['index.ts', 'ui.ts'].map((f) => { try { return readFileSync(`src/games/${id}/${f}`, 'utf8'); } catch { return ''; } }).join('');
  for (const b of list) {
    const asks = src.includes(`takeBoost('${b.id}')`) || src.includes(`onBoost('${b.id}'`) || (b.id === 'cash' && src.includes('clicker({')) || b.id === 'huge' || (src.includes('if (takeBoost(b))') && src.includes(`'${b.id}'`));
    if (!asks) ok(`${id} uses its ${b.id} boost`, false);
    if (b.id !== 'huge' && !!b.now !== (src.includes(`onBoost('${b.id}'`) || src.includes('clicker({'))) ok(`${id} ${b.id} says when it works`, false);
  }
}
ok(`${Object.keys(BOOSTS).length} games have their own boosts`, true);

loadFor('battle');
const ammo = BOOSTS.battle[0];
ok('no O-coins, no boost', !buyBoost('battle', ammo) && !takeBoost('ammo'));
addOcoins(200);
ok('buying takes the O-coins', buyBoost('battle', ammo) && getOcoins() === 200 - ammo.price && boostsLeft(boostKey('battle', 'ammo')) === 1);
loadFor('war');
ok('another game can’t use it', !takeBoost('ammo'));
loadFor('battle');
ok('it works one time', takeBoost('ammo') && !takeBoost('ammo'));
ok('no double without buying it', !takeDouble(true));
ok('a pack is kept and goes on', buyPack('toy', 100) && owned('toy') && shop().pack === 'toy' && !buyPack('toy', 1));
addOcoins(5000);
ok('three boosts cost as much as two', (() => { const a = getOcoins(); return buyBoost('battle', ammo, 3) && a - getOcoins() === ammo.price * 2 && boostsLeft(boostKey('battle', 'ammo')) === 3; })());
ok('no more than nine', buyBoost('battle', ammo, 3) && buyBoost('battle', ammo, 3) && !buyBoost('battle', ammo));
ok('without upgrades nothing changes', withUpgrades(10, true, true, 0).n === 10);
const up = (id: string) => UPGRADES.find((u) => u.id === id)!;
ok('no present without the upgrade', !dailyPresent('Mon'));
ok('the magnet pays more', buyUpgrade(up('magnet')) && withUpgrades(20, false, undefined, 1).n === 22);
ok('the magnet has an end', up('magnet').prices.slice(1).every(() => buyUpgrade(up('magnet'))) && !buyUpgrade(up('magnet')) && withUpgrades(20, false, undefined, 1).n === 30);
ok('lucky triples a finished game only', buyUpgrade(up('lucky')) && withUpgrades(20, true, undefined, 0).n === 90 && withUpgrades(20, false, undefined, 0).n === 30);
buyUpgrade(up('streak'));
const wins = [true, true, true, undefined, true, false, true].map((w) => withUpgrades(20, true, w, 1).n);
ok(`wins in a row pay more, a loss starts over (${wins})`, wins.join() === '30,32,34,30,36,30,30');
ok('one present a day', buyUpgrade(up('present')) && dailyPresent('Mon') && !dailyPresent('Mon') && dailyPresent('Tue'));
ok('auto-use is on until you turn it off, and stays off', autoUse() && (setAutoUse(false), !autoUse()) && (setAutoUse(true), autoUse()));
if (bad) { console.error(`${bad} failed`); process.exit(1); }
