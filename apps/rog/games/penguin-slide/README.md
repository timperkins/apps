# Penguin Slide

`rog.trom.dev/penguin-slide/`, one of the ROG games (served from the picker's site, see `../README.md`).

Belly-slide down an icy hill, grab fish, and be first to the igloo.
Solo, or race up to 8 friends, each on their own phone.

- **Controls:** hold ▶ to push faster, ◀ to slow down, JUMP to hop. Arrow keys / A D and space work too.
- **Hill:** built from a seed (`src/level.ts`), so everyone in a race slides the same hill: steep runs, rolling bumps, ramps that throw you into the air, rocks and snowmen (bonk: you slow right down), and icy water holes (splash: you hop out a bit back up the hill). Every hole comes after a downhill run and can be cleared with a jump.
- **Fish:** each 🐟 gives a little speed; a golden fish is worth 5 and gives super speed for a few seconds. Fish don't change the ranking (first to the igloo wins) but the results call out who grabbed the most.
- **Racing friends:** "Race friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the room; each device moves its own penguin and sends its spot about 15 times a second. PeerJS (WebRTC) like Lava Escape, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can race. `?test` puts the race on `window.race`.

Checks: `npm run build` (typecheck + build).
