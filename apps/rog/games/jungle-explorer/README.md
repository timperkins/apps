# Jungle Explorer

`rog.trom.dev/jungle-explorer/`, one of the ROG games (served from the picker's site, see `../README.md`).

Swing on vines over the crocodile river and find the hidden temple. Solo, or race up to 8 friends, each on their own phone.

- **Controls:** ◀ ▶ and JUMP on screen, or arrow keys / A D and space. Jump into a vine to grab it, hold ◀ ▶ to pump the swing, tap JUMP to let go and fly.
- **Jungle:** built from a seed (`src/level.ts`), so everyone in a race runs the same course: short hops, one, two or three vines over the river, and branches. Falling in the river puts you back on the last bit of ground after a second. 💎 gems are worth 1; three golden idols 🗿 sit in little treetop shrines up the branches, worth 5 each. The temple door is at 1,100 m.
- **Racing friends:** "Race friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the room. Each device moves its own explorer and sends its spot about 15 times a second. When the first explorer reaches the temple, everyone else gets 30 seconds. Ranked by finish time, then by distance, then by treasure. PeerJS (WebRTC), so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can race. `?test` puts the race on `window.race`.

Checks: `npm run build` (typecheck + build).
