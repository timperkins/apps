# Your doom

A snowy isometric wood-gathering game at [your-doom.trom.dev](https://your-doom.trom.dev).

- Walk out of the camp through a gate and stand next to a tree to chop it (3 logs per tree; stumps regrow).
- Carry the stack back and stand on the dashed square next to the counter to drop it off.
- Townspeople queue at the counter and buy wood for **10 eeeddd** a log.
- Stand on a yellow pad to spend eeeddd on upgrades:
  - **Wood belt** (150): a second drop-off by the north gate with a conveyor to the counter.
  - **Bigger bag** (40 / 100 / 220 / 450): carry 5 more logs per level.
  - **Sharper axe** (60 / 160 / 380): chop faster.
  - **Hire woodcutter** (80 / 200 / 400): up to 3 helpers who walk out, chop trees and bring the wood to the nearest drop-off (the belt too, once built).

- Tap **Upgrades** (top right) for the full list, including menu-only upgrades: Snow boots (walk faster), Fancy wood (+5 eeeddd per log), Town sign (more customers), Tree fertilizer (faster regrowth) and Giant trees (4 logs per tree). **Start over** at the bottom wipes your save (tap twice to confirm).

Before the game starts you pick one of 8 ways to play (Restart brings the picker back):
1. **Night & blizzards**: day/night cycle; feed the campfire logs or customers leave. Lantern and Firewood box upgrades.
2. **Frozen lake**: buy Ice fishing, fish at the holes on the lake, sell fish at the crate in camp. Then hire up to 3 fishers who fish and sell for you.
3. **Boss wolf**: a giant wolf raids the counter now and then; fight it, buy Spiked gates and guards.
4. **Build the town**: bring logs to three house plots; each house brings more (and richer) customers.
5. **Pets**: a dog that chases wolves off and a reindeer that carries 10 more logs.
6. **Outfits**: buy and wear hats and coats in the Shop.
7. **Daily chest**: a free chest every hour you come back (eeeddd, a free upgrade, golden trees or a jackpot).
8. **Rebirth**: start over on purpose for stars (+25% eeeddd each, and a bit faster).

When an upgrade is maxed out, a new one takes its place (on its pad and in the menu, marked NEW): Turbo belt, Wood sled, Chainsaw, Woodcutter training, Ice skates, Royal wood, Town market, Magic seeds and Mega trees. When those max out they turn into endless Golden upgrades (+5% eeeddd per sale per level).

A third tier follows those from the later lands on: Log cart, Laser saw, Robot helpers, Rocket boots and Diamond wood.

**Eight lands** (`src/lands.ts`): Snowy Woods, Green Forest, Cherry Valley, Palm Beach, Misty Swamp, Volcano Woods, Thunder Hills and Moon Forest. Finish a land's goals and its guardian (a Mad Bull, a Giant Cat, a Ghost Horse...) comes to the camp. Beat it by standing next to it, then tap the goal bar to travel. You keep your eeeddd and upgrades; wood sells for more, trees need more chops, and there's new weather. After the eighth land they start again, harder.

Extra fun:
- **Goals** at the bottom of the screen pay bonus eeeddd when you finish them.
- **Golden trees** appear now and then (the arrow points to them) and burst into 100 eeeddd.
- **Rich customers** wear a crown and pay double.
- A **wolf** roams the woods. If it catches you, you drop half your logs; run back into camp to escape.
- **Restart** (top right) starts a new game after a confirm.

Play together: up to 8 players, each on their own phone or tablet. Tap **👥 Play with friends** in the game and let friends scan the QR code (or type the 4-letter code under "Joining a friend?" on their start screen). Everyone shares the camp, the upgrades and the eeeddd; each player has their own coloured coat, a "P2".."P8" tag and their own stack of logs. The wolf chases whoever is nearest. Playing alone works as before.

Controls: drag anywhere on touch screens, WASD or arrow keys on desktop.
Progress (eeeddd and upgrades) is saved in the host's browser (localStorage).

```
npm run dev        # local dev server
npm run build      # typecheck + production build
```

All drawing is code in `src/game.ts` (canvas 2D, no image assets).

Playing together (`src/net/`): the host's device runs the game and keeps a WebRTC data channel to each device that joined. A joining device walks its own player, sends where it is 20 times a second and sends upgrade purchases; the host sends back `Game.snapshot()` (a few KB) 10 times a second, which the joining device draws with `applySnapshot`. Firestore (`your-doom` / `your-doom-preview` databases) only carries the room code and the WebRTC handshake, and its documents expire after 6 hours. There's no TURN relay, so devices usually need to be on the same Wi-Fi.
