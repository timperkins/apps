# Zombie Farm

`rog.trom.dev/zombie-farm/`, one of the ROG games (linked from the picker at `rog.trom.dev`).

Grow crops by day and protect the farm at night. Solo, or with up to 8 friends, each on their own phone, all on the same farm.

- **Controls:** drag anywhere on the farm to walk (or arrow keys / WASD). The big button does what fits where you stand: 🌱 plant (2 🪙), 💧 water, 🧺 harvest (+5 🪙), or 🪓 whack a zombie (space or E). 🪵 fence (4 🪙, key F) and 🎃 pumpkin cannon (20 🪙, key C) go on the square you're facing.
- **Day and night:** the first day is 60 s, then 45 s days and 40 s nights. Crops grow from seed to sprout to ripe, twice as fast when watered, and slower at night. Coins are shared by the whole team.
- **Zombies:** they come in from the woods at night, go for crops, the farmhouse, or a farmer close by. They chew through fences and cannons in their way. Big purple brutes show up from night 3. Three bites and you're dizzy for 4 s, then you're back at the front door. At sunrise any zombies left burn up, and the farmhouse gets patched up a little.
- **Winning:** survive 7 nights. If the farmhouse (30 ❤) falls, it's game over.
- **Playing together:** "Play with friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the farm (crops, zombies, coins) and sends everyone a snapshot about 12 times a second; each device walks its own farmer and sends its spot and button presses. PeerJS (WebRTC) like Lava Escape, so no database.
- **Rules** are in `src/world.ts` (no DOM, so they run headless); drawing in `src/draw.ts`; screens and the room in `src/main.ts`.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can play together. `?test` puts the game on `window.zf`.

Checks: `npm run build` (typecheck + build).
