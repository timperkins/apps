# Dino Race

`rog.trom.dev/dino-race/`, one of the ROG games.

Ride a dinosaur through the jungle and race to the finish line, 1200 m away. Solo, or race up to 8 friends, each on their own phone.

- **Dinos:** T-Rex, Raptor, Trike or Stego, in any of 8 colors. They look different but all run the same.
- **Controls:** your dino runs by itself. JUMP (or space / up) hops; hold it to jump higher. ROAR (or R) needs a full fruit meter.
- **Track:** built from a seed (`src/track.ts`), so everyone in a race runs the same course. Logs and rocks trip you up (you slow down for a moment), mud slows you while you're in it, rivers drop you in the water for a second before you climb out on the far bank, and yellow arrows speed you up. 4 fruit fill the ROAR meter; a roar makes you fast for 2 s and smashes through logs and rocks. Each device has its own fruit.
- **Racing friends:** "Race friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the room: who's in, the start, and the results. Each device moves its own dino and sends its spot about 15 times a second; the host passes everyone's spots on. Once the first dino crosses the line, the rest have 20 s to finish, then they're ranked by distance. PeerJS (WebRTC) like Lava Escape, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so tabs on one computer can race. `?test` puts the race on `window.race`.

Checks: `npm run build` (typecheck + build).
