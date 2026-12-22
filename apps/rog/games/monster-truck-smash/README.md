# Monster Truck Smash

One of the ROG games, served at `rog.trom.dev/monster-truck-smash/` (see `../README.md`).

Jump ramps, crush cars and do flips for 60 seconds, then spend the coins in the garage. Solo, or smash with up to 8 friends, each on their own phone.

- **Controls:** hold GAS / BRAKE (or → ← / D A), 🔥 NITRO (space or ↑). In the air, GAS flips you back and BRAKE flips you forward; with no pedal held the truck slowly levels out. Land on your wheels: if the cab hits the ground you crash and lose a second and a half.
- **Points (= coins):** car 10, van 15, bus 30, more for a combo of quick crushes. Coins in the air 5, a flip 50 (2 flips 200), big air 10 per second. Crushing a car tops up nitro.
- **Garage (`src/main.ts`):** engine, monster tires, nitro tank, smash bumper, 5 levels each. Coins, upgrades and your best round are kept in `localStorage`.
- **Truck (`src/game.ts`):** a small rigid body on two springy wheels, stepped at 240 Hz. Wheels test a circle against the ground and cars, so they climb and squash them.
- **Track (`src/track.ts`):** built from a seed, chunk by chunk, so everyone in a round drives the same track: car rows, curved kicker ramps, hills, big hills and mega ramps. Each player crushes their own copy of the cars.
- **Playing friends:** "Play with friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the room: who's in, the start, and the results. Each device drives its own truck and sends where it is about 15 times a second; others show as see-through trucks, plus a strip at the top showing how far everyone has gone. Most points after 60 seconds wins. PeerJS (WebRTC) like Lava Escape, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can play. `?test` puts the round on `window.round` and pretend pedals on `window.testInput`.

Checks: `npm run build` (typecheck + build).
