# Castle Siege

One of the ROG games, served at `rog.trom.dev/castle-siege/` (built and deployed with the picker; see `../README.md`).

Build a castle, hide your crown, then take turns flinging rocks and bombs with your catapult. When your crown is hit, you're out. Last crown standing wins. Solo against 1 to 3 computer castles, or up to 8 players on their own phones (computer castles can fill empty seats).

## How it plays

1. **Build.** Your plot is 12 × 14 cells and you have 80 🪙. Tap a column to drop a block on top: 🪵 wood (1 🪙, breaks in one hit) or 🧱 stone (2 🪙, cracks on the first hit, breaks on the second). Place your 👑 crown anywhere in the stack; tap a block to take it out (everything above drops down). 🎲 Surprise builds a random castle. Your last castle is remembered. With friends there's a 90 second clock.
2. **Siege.** Turns go round. Pull back anywhere on the screen and let go to fling (dots show the start of the throw). 🪨 rocks never run out, 💣 bombs (2 each) blow up a big hole, ☄️ triple shot (1 each) throws three rocks. With friends each turn has 25 seconds.
3. A blast breaks blocks near where it lands (the middle hits twice, so stone close by breaks too). Blocks above a broken one fall down. A blast that reaches the crown knocks that castle out.

## Playing with friends

Play friends opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the game: it fires every shot with the rules in `src/world.ts` and sends everyone the flight path and the new castles, so all screens match. Players who leave mid-game are taken over by the computer. PeerJS (WebRTC) like Lava Escape, so no database. `?net=tabs` uses a BroadcastChannel so two tabs on one computer can play; `?test` puts the game state on `window`.

## Code

- `src/world.ts` the rules: castles, building, flying balls, blasts, the computer's aim. Tested in `tests/world.test.ts`.
- `src/draw.ts` drawing. `src/main.ts` screens, room and turns. `src/net.ts` rooms (from Lava Escape). `src/audio.ts` synth sounds.

```sh
npm install
npm run dev
npm test
npm run build
```
