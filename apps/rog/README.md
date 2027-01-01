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

Served from this site, in `games/<name>/`:

- Motorcycle Run!: `games/motorcycle-run/`
- Destroy or Destruction: `games/destroy-or-destruction/`
- Bounty Hunter: `games/bounty-hunter/`
- Star Wars: `games/star-wars/`
- Ice Cream Tower: `games/ice-cream-tower/`
- Shark Tank Escape: `games/shark-tank-escape/`
- Candy Factory: `games/candy-factory/`
- Ninja Rooftops: `games/ninja-rooftops/`
- Dragon Rider: `games/dragon-rider/`
- Snowball Fort: `games/snowball-fort/`
- Volcano Island: `games/volcano-island/`
- Zombie Farm: `games/zombie-farm/`
- Underwater City: `games/underwater-city/`
- Space Restaurant: `games/space-restaurant/`
- Monster Truck Smash: `games/monster-truck-smash/`
- Bug Battle: `games/bug-battle/`
- Skate Park: `games/skate-park/`
- Bake-Off: `games/bake-off/`
- Alien Invasion Defense: `games/alien-defense/`
- Moon Base: `games/moon-base/`
- Pet Hotel: `games/pet-hotel/`
- Maze Monster: `games/maze-monster/`
- Penguin Slide: `games/penguin-slide/`
- Wild West Showdown: `games/wild-west/`
- Mini Golf Madness: `games/mini-golf/`
- Superhero Academy: `games/superhero-academy/`
- Tiny Cars: `games/tiny-cars/`
- Pizza Rush: `games/pizza-rush/`
- Castle Siege: `games/castle-siege/`
- Jungle Explorer: `games/jungle-explorer/`
- Haunted House: `games/haunted-house/`
- Robot Builder Arena: `games/robot-arena/`

New games go in `games/<name>/` and are served at `rog.trom.dev/<name>/`, because the Firebase project is out of Hosting sites. See `games/README.md`. Then add an entry to `GAMES` in `src/main.ts` with `path: true`.

A passcode screen (`src/gate.ts`, code `123456789`) comes first. Three wrong tries lock it for 5 minutes; the lock clears by itself. The right code lasts until the tab is closed.
