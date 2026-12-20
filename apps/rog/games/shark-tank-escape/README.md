# Shark Tank Escape

`rog.trom.dev/shark-tank-escape/`, one of the ROG games, built and deployed with the picker (see `../README.md`).

Grab treasure off the reef and swim it back to the boat before a shark eats you. Two-minute dives.
Solo, or up to 8 friends, each on their own phone.

- **Controls:** drag anywhere to swim (the stick follows your thumb), DASH for a burst of speed. Arrow keys / WASD and space on a computer.
- **Treasure:** coins 1, pearls 3, chests 10, richer the deeper you go. It sits in your bag 🎒 until you reach the boat ⛵, which banks it 💰. A heavy bag slows you down. Only banked treasure counts.
- **Sharks:** chase the nearest diver they can see, turn slowly (dodge sideways!) and lunge when close. A bite spills your bag onto the reef and sends you back to the boat with 3 s of safety. Kelp 🌿 hides you, and the boat is safe. A second shark comes at 0:40 and a third at 1:20, plus one more per 3 extra players; they speed up as time runs out.
- **Playing together:** "Play with friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the reef (`src/sim.ts`: sharks, treasure, bites, scores) and sends it about 15 times a second; every device moves its own diver and sends where it is. PeerJS (WebRTC) like Lava Escape, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can play. `?test` puts `game` and `sim` on `window`.

Checks: `npm run build` (typecheck + build).
