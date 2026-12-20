# Dragon Rider

`rog.trom.dev/dragon-rider/`, one of the ROG games (built and deployed with the picker in `apps/rog`).

Fly your dragon up through the sky to the Sky Castle at 720 m. Grab gems on the way and dodge the storms.
Solo, or race up to 8 friends, each on their own phone.

- **Controls:** ◀ ▶ to steer and 🔥 to breathe fire, on screen, or arrow keys / A D and space. Your dragon flies up by itself.
- **Sky:** built from a seed (`src/level.ts`), so everyone in a race flies the same sky. 💎 gems are worth 1, big 💜 gems 5. ⭕ golden rings give a speed boost. Grumpy storm clouds zap you if you touch them: you drop 3 gems and slow down for a second. Some clouds glow and then throw lightning straight down; the lightning timing is a function of race time, so it's the same on every device. A fireball pops a storm cloud for +1 gem (popped clouds are only gone on your own device). There's always a gap of at least 150 between two clouds in a row.
- **Winning:** everyone reaches the castle; most gems wins, and the faster flight breaks a tie.
- **Racing friends:** "Race friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the room: who's in, the start, and the results. Each device flies its own dragon and sends its spot and gem count about 15 times a second; the host passes everyone's on. PeerJS (WebRTC) like Lava Escape, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can race. `?test` puts the race on `window.race`.

Checks: `npm run build` (typecheck + build).
