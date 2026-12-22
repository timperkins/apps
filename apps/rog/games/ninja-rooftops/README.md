# Ninja Rooftops

`rog.trom.dev/ninja-rooftops/`, one of the ROG games (a card on the `rog.trom.dev` picker).

Run and jump across the city rooftops at night, dodge the traps, and hit the gong at the end (720 m).
Solo, or race up to 8 friends, each on their own phone.

- **Controls:** ◀ ▶ and JUMP on screen, or arrow keys / A D and space. Hold jump to jump higher, jump again in the air for a double jump, and jump off a wall to kick back up. In races with friends, ★ (or F) throws a star that makes whoever it hits dizzy for a moment.
- **Course:** built from a seed (`src/level.ts`), so everyone in a race runs the same city. Every gap and step up fits in one jump. Traps sit in the middle of roofs, with room to land and take off: spikes, spinning saws (side to side, or up and down) and lasers that blink before they switch on. A trap or a fall into the street sends you back to the last torii gate (a checkpoint every 5 roofs), with a moment of safety after.
- **Time:** 150 s. Anyone not at the gong by then is ranked by how far they got.
- **Racing friends:** "Race friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the room: who's in, the start, and the results. Each device moves its own ninja and sends its spot about 15 times a second; the host passes everyone's spots and stars on. Each device decides for itself whether a star hit its own ninja. PeerJS (WebRTC) like Lava Escape, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can race. `?test` puts the race on `window.race`.

Checks: `npm run build` (typecheck + build).
