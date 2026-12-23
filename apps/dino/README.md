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

- Computer: arrow keys or WASD to walk, Space (or click) to chomp, R to roar when the meter is full, F to fly or land, B to open the shop at your base. Shift+click a shop item to buy as many as you can afford.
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

## Movie, music and disasters

- The game opens with a movie (`src/intro.ts`): a calm jungle, footsteps, birds, then a T-rex that roars at the screen. It waits for a tap so sound is allowed, a second tap skips it, and it plays once per browser tab. "Watch the movie" on the title screen plays it again.
- `public/t-rex-approaching.mp3` is the music, made from code (synthesized, no samples). It plays in the movie, which is timed to its booms, and when a boss arrives. Without it the movie uses the sound effects.
- Four lands have a mountain with a surprise about every half minute (`src/wild.ts`): Lava Lounge's volcano throws lava, Cold Ice has avalanches, Dusty Desert has dirt slides, and the crystal on Neon Night picks one of six rainbow surprises at random. All of them knock humans over too, and the base is always safe.
- Giant ROAR: beating humans fills the meter along the bottom. When it's full, ROAR (or R) knocks over everything close by, trees included.
- Eggs lie around the map. Walk over one and it follows you, hatches after 6 seconds, and the baby helps you. It is as big as a helper after 75 seconds and a giant after 4 minutes. Babies are saved with the hunt.
- Pterodactyl: it sits next to the base. Fly (or F) past the fence to three secret islands: coins, a golden egg that grows twice as fast, and a feast with a full ROAR meter. Treasure comes back after 150 seconds.
- Night comes after 100 seconds of day and lasts 40. Raptors sneak in from the dark. Standing in one of the three mud holes hides you from everybody until you bite.

## Dino battles

"Dino battle" on the title screen: up to 8 dinos on a Blue and a Red team, each one a friend or a bot. Tap an arrow to change a dino's team, pick the land and how clever the bots are, and tap Fight. The first team to 10 knockouts wins. Every dino brings two helpers, heals in its team's nest, and can use eggs, the ROAR meter and the land's disaster. A win pays 200 coins into your hunt (a loss 50) and counts toward your rank, from Hatchling to Legend.

Battles run on the same host and guest connection as the hunt. The hunt is saved before a battle and isn't touched while it runs; leaving a battle reloads the page. The numbers are in `BATTLE` in `src/main.ts`.

## Jungle race

`race/` is a second page, served at `dino.trom.dev/race/` and opened from "Jungle race" on the title screen. It used to be its own ROG game, Dino Race. Ride one of four dinos over logs, rocks and rivers to the finish line, over 10 levels, solo or against up to 8 friends (each on their own phone, with a 4-letter code or a QR code). 4 fruit fill the ROAR button. There are no meteors.

- Finishing pays coins into the saved hunt: 50 on level 1 and 25 more for each level after it (`race/src/pay.ts`).
- The track is built from a seed (`race/src/track.ts`), so everyone in a race runs the same course. The host's device runs the room (`race/src/net.ts`).
- Testing: `?net=tabs` lets tabs on one computer race, and `?test` puts the race on `window.race`.

Guesses where the papers didn't say: the second and third morphs also cost 500, morph 2 does 15 damage, meat on the ground disappears after a minute, 12% of humans are extra strong, the barrier breaks after 25 hits, turrets cost 150 coins (up to 8) and their fire gets hotter on harder maps, and strong and gold humans drop extra meat.

With `?debug`, `__dino.wave()` starts the next wave now and `__dino.nextMap()` skips to the next map and `__dino.boss()` calls the boss. `__dino.roar()` fills the meter, `__dino.wild()` starts the land's disaster and `__dino.setClock(100)` makes it night.
