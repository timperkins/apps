# Volcano Island

`rog.trom.dev/volcano-island/`, one of the ROG games (a card on the `rog.trom.dev` picker). Built with the picker (see `../README.md`).

Gather wood, build a shelter, and sail away on a raft before the volcano blows (3 minutes).
Solo, or a crew of up to 8 friends, each on their own phone, working together.

- **Controls:** drag on the left of the screen to walk (or WASD / arrows). Hold the big button to chop trees 🌳 and pick vines 🌿 (Space). Tap 🏠 to build a shelter for 5 wood (B).
- **Raft:** at the dock on the beach. It needs `10 + 5 × players` wood and `2 + players` vines (`raftNeeds` in `src/world.ts`). You carry up to 6 wood and 3 vines. When it's ready, everyone taps ⛵ to get on; it sails as soon as the whole crew is aboard. Anyone not on it when the clock runs out is left behind.
- **Danger:** lava spreads from the crater after 35 s (`lavaR`, by game time, so the same on every device) and burns trees, bushes and shelters. Walking into it sends you back to the beach. Lava rocks fall more and more often (some aimed at players); a red ring shows where. Getting hit knocks you down and you drop what you carry, unless you're inside a shelter. The beach by the dock is safe from rocks.
- **Playing with friends:** "Play with friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the island (`Island` in `src/world.ts`: trees, shelters, raft, rocks) and sends it to everyone about 15 times a second; each device moves its own islander and asks the host to chop, build, load the raft or board. PeerJS (WebRTC) like Lava Escape, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can play together. `?test` puts the game on `window.game` (and `window.island` on the host).

Checks: `npm run build` (typecheck + build).
