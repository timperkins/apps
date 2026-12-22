# Pet Hotel

`rog.trom.dev/pet-hotel/`, one of the ROG games (a card on the `rog.trom.dev` picker).

Pets arrive at the front desk. Tap one to give it a room, then pick a tool at the bottom (🍖 food,
🛁 bath, 🎾 play, 💤 nap) and tap the pets whose bubble wants it. When a pet has everything it needs it
pays (more if it's still happy) and leaves a messy room to 🧹 clean. Pets that wait too long leave grumpy.

- **Growing the hotel:** tap the dashed tile to add a room (up to 8). The 🛒 shop sells comfy beds
  (pets wait longer), yummy treats (pets pay more), a helper (does a job every few seconds) and a fancy
  sign (piggies, turtles and parrots, then pandas and foxes, then unicorns and dragons, who pay the most).
- **Solo:** each day is 2½ minutes. Your hotel (coins, rooms, upgrades) is saved between days, and each
  day gets a little busier. "Start a new hotel" on the title screen wipes the save.
- **With friends:** "Play with friends" opens a room with a 4-letter code and a QR code (`?join=CODE`),
  up to 8 players. Everyone starts a fresh hotel with the same guests (shared seed, `src/game.ts`) and
  the most coins earned in the day wins; a live scoreboard runs along the top. The host's device runs
  the room; PeerJS (WebRTC), no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can play together.
  `?test` puts the hotel on `window.hotel`.

Checks: `npm run build` (typecheck + build).
