# Treasure Island

`treasure-island.trom.dev`, one of the ROG games (linked from `rog.trom.dev`).

Dig for gold with your treasure map, and watch out for pirates. Solo, or up to 8 friends, each on their own phone. Find enough gold and you sail to the next island.

- **Controls:** drag anywhere to walk (a thumbstick appears), DIG button to dig. Keyboard: arrows / WASD and space.
- **Island:** built from a seed (`src/world.ts`), so every device in a game builds the same one: palms and rocks block you, bushes don't. Your ship's dock is the bottom of the island.
- **Treasure:** a few chests are buried at a time (3, plus one per 2 players). The map (the red circles, and the X's on the minimap) shows a circle around each one, not the exact spot. Dig within 30 units of the chest to find 15–40 gold (sometimes a huge one, 60–100). A miss leaves a hole and says hot, warm or cold. A found chest is replaced by a new one somewhere else.
- **Pirates:** start at their camp in the middle (3 + one per 2 players, up to 7) and more land at 1:00 and 1:45. They wander, and chase anyone they see who isn't on the dock. A hit stuns you and spills half the gold in your bag as coins anyone can pick up. They can't step onto the dock.
- **Banking:** walk onto the dock to put your bag's gold on your ship, where pirates can't get it. At the end, bag and ship both count.
- **Islands:** ten of them (`ISLES` in `src/world.ts`), each with its own look, weather, guards and gold goal. Reaching the goal opens the next one. Later ones have quicksand, captains who take the whole bag, and night. Boots, shields and spyglasses wash ashore now and then. The picker, saved progress and weather are in `src/levels.ts`, a copy of `apps/rog/shared/levels.ts`.
- **Playing with friends:** "Play with friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the rules (`src/sim.ts`): pirates, treasure, coins, the clock. Each device moves its own explorer and sends its spot about 15 times a second; the host sends everything back. PeerJS (WebRTC) like Lava Escape, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can play together. `?test` puts the game and (on the host) the rules on `window.game` and `window.sim`.

Checks: `npm run build` (typecheck + build).
