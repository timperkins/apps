# Tiny Cars

`rog.trom.dev/tiny-cars/`, one of the ROG games (served from the picker's site, see `../README.md`).

Race toy cars around a giant kitchen: 3 laps, first across the line wins.
Solo against three computer cars, or race up to 8 friends, each on their own phone.

- **Controls:** hold GO to drive, ◀ ▶ to steer, ⏪ to brake or back up. Arrow keys / WASD and space work too.
- **Tracks** (`src/track.ts`): Kitchen Floor, Breakfast Table and Countertop Dash. Each is a closed curve through
  fixed waypoints, with puddles, zoom pads and food placed from a fixed seed, so every device builds the same track.
  Milk and water make you slide, syrup and jam slow you down, yellow pads zoom you forward, and you bounce off food.
  Driving the wrong way or far off the track puts you back on it.
- **Racing friends:** "Race friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host picks
  the track and runs the room. Each device drives its own car and sends its spot about 15 times a second; the host
  passes everyone's spots on. Once the first car finishes, everyone else has 20 seconds to cross the line. PeerJS
  (WebRTC) like Lava Escape, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can race. `?test` puts the race on `window.race`.

Checks: `npm run build` (typecheck + build).
