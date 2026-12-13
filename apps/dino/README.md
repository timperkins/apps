# Dino Roar

A T-rex survival game, built from a kid's two-page paper design. You're a T-rex in a base and the humans are coming.

Static site on Firebase Hosting at https://dino.trom.dev (Hosting site `trom-dino`, no database). Progress (coins, meat, morphs, area, helpers) is saved in the browser's localStorage.

```sh
npm install
npm run dev        # add ?debug to get the game as window.__dino
npm run typecheck
npm run build && npm run preview
```

## Controls

- Computer: arrow keys or WASD to walk, Space (or click) to chomp, B to open the shop at your base. Shift+click a shop item to buy as many as you can afford.
- Phone: drag anywhere to walk, tap CHOMP to bite. Shop and Sell buttons show up in your base.

## Rules from the design

All the numbers are in `RULES` at the top of `src/main.ts`.

- You have 50 health. Each human does 5 damage. Humans have 10 health.
- A human drops 3 meat. You can hold 10 meat. Sell 1 meat for 2 coins (the coin is a circle with an R).
- Bigger area: 200 coins (up to 3 times). The world and base grow and more humans come.
- Helper T-rex: 5 coins, as many as you want. It fights and sells any meat it grabs on the spot, so the coins go straight to you. If a helper is knocked out it's gone for good.
- Morph: 500 coins, +50 health each. Damage is 5 with no morph, 10 with the first, 15 with the second. The third keeps 15 damage but turns your chomp into a ROAR that hits every human close by.
- You heal in your base, and humans can't get in while the barrier is up. If you die you respawn at your base and keep your stuff.

## Rules from the second paper

- The base has 1,000,000 health. Each hit from a wave human does 13,555 damage to it (the humans that roam around between waves leave the base alone). If the base is smashed, the waves start over on the same map.
- Humans can break the base barrier. It stays down for 5 seconds: humans walk in and the base isn't safe.
- Every 5 minutes a huge wave comes: 100 humans, then 200, 300, 400, 500. Beat wave 5 and you move to the next map, where humans have 6x the health. The maps go Grassy Hills, Cold Ice (glaciers and snow), Lava Lounge (obsidian and lava), Neon Night (glowing rocks), then Grassy Hills again, much harder.
- Extra strong humans: big, red tank top, 3x health, 2x damage.
- 1% of humans glow gold: 4x health, 3x damage to the base, 2x damage to you.
- Dino turret: a dinosaur head on a stone post on your base wall that breathes fire at humans in range.
- Grassy Hills has bushes, berry bushes, ferns, flowers and trees.

Guesses where the papers didn't say: the second and third morphs also cost 500, morph 2 does 15 damage, meat on the ground disappears after a minute, 12% of humans are extra strong, the barrier breaks after 25 hits, turrets cost 150 coins (up to 8) and their fire gets hotter on harder maps, and strong and gold humans drop extra meat.

With `?debug`, `__dino.wave()` starts the next wave now and `__dino.nextMap()` skips to the next map.
