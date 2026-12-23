# Dino Roar

A T-rex survival game, built from a kid's two-page paper design. You're a T-rex in a base and the humans are coming.

Static site on Firebase Hosting at https://dino.trom.dev (Hosting site `trom-dino`, no database). Progress (coins, meat, morphs, area, helpers, wave timer) is saved in the browser's localStorage.

## Playing with friends

Up to 8 players, each on their own device. Solo is still the default: tap Play.

1. One player taps Play, then the 👥 Friends button. It shows a 4-letter code (and a Share link button).
2. Friends open Dino Roar, tap "Join a friend's game" and type the code, or open the shared link (`?join=CODE`).
3. Everyone plays in the first player's world: the base, coins, helpers, turrets, area, morphs and waves are shared. Each dino has its own health and carries its own meat. Friends' dinos are labeled P2, P3 and so on, and yours says YOU.

The inviting device runs the world, so it has to stay open (screen on) while friends play; a friend's own save is left alone. Devices connect over WebRTC; PeerJS's free public server only sets the connection up (same approach as Scorched). To try it on one computer without that server, open two tabs with `?net=tabs`.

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
- A human drops 3 meat. Sell 1 meat for 2 coins (the coin is a circle with an R). The paper said you can hold 10 meat; there's no limit now, so you can carry 80 or 1,000 and sell it all at once.
- Bigger area: 200 coins (up to 3 times). The world and base grow and more humans come.
- Helper T-rex: 5 coins, as many as you want. It fights and sells any meat it grabs on the spot, so the coins go straight to you. If a helper is knocked out it's gone for good.
- Morph: 500 coins, +50 health each. Damage is 5 with no morph, 10 with the first, 15 with the second. The third keeps 15 damage but turns your chomp into a ROAR that hits every human close by.
- You heal in your base, and humans can't get in while the barrier is up. If you die you respawn at your base and keep your stuff.

## Rules from the second paper

- The base has 1,000,000 health. Each hit from a wave human does 13,555 damage to it (the humans that roam around between waves leave the base alone). If the base is smashed, the waves start over on the same map.
- Humans can break the base barrier. It stays down for 5 seconds: humans walk in and the base isn't safe.
- A huge wave comes every so often (the paper said 5 minutes; you type the time in seconds or minutes on the title screen, 30 seconds to start): 100 humans, then 200, 300, 400, 500. Beat wave 5 and you move to the next map, where humans have 6x the health. The maps go Grassy Hills, Cold Ice (glaciers and snow), Lava Lounge (obsidian and lava), Neon Night (glowing rocks), Dusty Desert, Soggy Swamp, Thunder Jungle, Moon Crater, then Grassy Hills again, much harder.
- Extra strong humans: big, red tank top, 3x health, 2x damage.
- 1% of humans glow gold: 4x health, 3x damage to the base, 2x damage to you.
- Dino turret: a dinosaur head on a stone post on your base wall that breathes fire at humans in range.
- Grassy Hills has bushes, berry bushes, ferns, flowers and trees.

## Added to make the hunt last longer

- Four more maps, and every map ends with its own boss after wave 5. A boss is worth a pile of coins.
- Shop levels: sharper teeth (double damage for you and your helpers each time, without end, so you can keep up with the 6x health), tougher skin, stronger barrier and faster legs. Prices grow with each level.
- 🎯 jobs that pay coins ("Beat 10 humans"). They go round and round, asking for more and paying more. The list is `JOBS` in `src/main.ts`.

Guesses where the papers didn't say: the second and third morphs also cost 500, morph 2 does 15 damage, meat on the ground disappears after a minute, 12% of humans are extra strong, the barrier breaks after 25 hits, turrets cost 150 coins (up to 8) and their fire gets hotter on harder maps, and strong and gold humans drop extra meat.

With `?debug`, `__dino.wave()` starts the next wave now and `__dino.nextMap()` skips to the next map and `__dino.boss()` calls the boss.
