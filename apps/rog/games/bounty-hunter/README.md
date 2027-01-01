# Bounty Hunter

A ROG game from an idea Roger told out loud. Served at `rog.trom.dev/bounty-hunter/`. Solo, on a phone or a computer.

Big Glub, a giant slug on a flying throne, takes your little alien friend Pip. You put on shiny armor and a jetpack and catch his bosses, one on each planet, until you reach him.

It is meant to be really creepy, without blood. Every planet is at night, and the lamp on your helmet is most of the light. The lamp flickers and dies now and then.

- **The Watcher**, tall and smiling, stands still while you look at it and glides closer when you don't. It never hurts you, but if it reaches you its face fills the screen (at most twice per hunt).
- **The Shapeshifter** finds you after the first camp on every planet. It starts as a black ghost and keeps turning into other things: any bad guy, three random bosses, or you.

1. **Hunt**: each planet has three camps with two waves of bad guys: skull-faced robots, pale crawling things, lizards in cloaks, and riders on armored beasts. The second wave claws its way out of the ground. Then the boss walks out of the dark, and gets faster at half health. Tall rocks have a treasure chest on top, for the jetpack.
2. **Treasure**: everyone you beat drops something. Every 10th bad guy (counted across hunts) drops a special gem, a clump of emerald, ruby, gold and silver crystals.
3. **Sell** it all to the trader at camp, then **shop** for better armor, blasters, jetpacks and wrist rockets.
4. A boss you caught can be hunted again: tougher, with more treasure. Each win adds a star to the poster.

Bosses: Rustjaw, Tuskarr, Viss the Sneaky, Captain Cinder, Zik and Zak, and Big Glub with his Iron Bodyguard. A knock-out costs nothing: you get up with two more hearts and the boss stays hurt.

Controls: stick or WASD to walk, SHOOT (Space or click) aims by itself, hold FLY (Shift) to jump over rings on the ground, ROLL (E) through anything, ROCKETS (F). Drag the right side of the screen to look around.

- `src/data.ts`: every name, price, planet and boss. `src/save.ts`: money, treasure and progress, kept in localStorage. Both are free of drawing and covered by `tests/`.
- `src/hunt.ts`: everything on a planet. `src/camp.ts`: home base and the opening story. `src/main.ts`: menus and the order of things.
- `src/models.ts` (people, robots), `src/creatures.ts` (beasts, Glub, Pip), `src/treasure.ts` (the gem and loot), `src/cast.ts` (who looks like what), `src/places.ts` (planets): all made in code, no image files. `src/photo.ts` takes the menu pictures from the same 3D models.
- `src/shifter.ts`: the Shapeshifter and its shapes. `src/dread.ts`: mist, eyes, the Watcher and lightning. How dark a planet is sits in its theme in `src/data.ts`.
- `src/audio.ts`: sounds and music made with Web Audio (a broken music box at camp, a heartbeat on the hunt, war drums for a boss), and spoken lines through the browser's speech.

`npm run dev`, then `?step` exposes `window.game` so a script can move time itself (dev only). Checks: `npm test` and `npm run build`.
