# ROG

The ROG game picker at `rog.trom.dev`. It links to the games, each its own app in this repo:

- Dino Roar: `apps/dino/`, `dino.trom.dev`
- My Hotel: `apps/my-hotel/`, `my-hotel.trom.dev`
- Your Doom: `apps/your-doom/`, `your-doom.trom.dev`
- Rocket Designer: `apps/rocket-designer/`, `rocket-designer.trom.dev`
- Football Battle: `apps/football-battle/`, `football-battle.trom.dev`
- Lava Escape: `apps/lava-escape/`, `lava-escape.trom.dev`
- Cookie Tapper: `apps/cookie-tapper/`, `cookie-tapper.trom.dev`
- Hatchlings: `apps/hatchlings/`, `hatchlings.trom.dev`
- Treasure Island: `apps/treasure-island/`, `treasure-island.trom.dev`
- Star Wars: `apps/star-wars/`, `star-wars.trom.dev`

To add a game, add an entry to `GAMES` in `src/main.ts`.

A passcode screen (`src/gate.ts`, code `123`) comes first. Three wrong tries lock it for 5 minutes; the lock clears by itself. The right code lasts until the tab is closed.
