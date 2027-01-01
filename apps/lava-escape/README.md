# Lava Escape

`lava-escape.trom.dev`, one of the ROG games (linked from `rog.trom.dev`).

The floor is melting. Climb the tower to the rescue balloon before the lava catches you.
Solo, or race up to 8 friends, each on their own phone.

- **Controls:** ◀ ▶ and JUMP on screen, or arrow keys / A D and space. Hold jump to jump higher.
- **Tower:** built from a seed (`src/level.ts`), so everyone in a race climbs the same tower. Grey ledges stay, cracked ones fall half a second after you stand on them, blue ones slide, pink pads bounce you high, 🪶 feathers give one jump in the air. The first ledge of each row is always in reach of the one below, so every tower can be finished.
- **Lava:** `lavaAt(t)` waits 4 s after GO, then rises faster and faster (each tower has its own speeds). It's a function of race time, so it's the same on every device.
- **Towers:** ten of them (`TOWERS` in `src/level.ts`), from 420 m to 900 m, with falling rocks, lava bombs, ice, wind and darkness. Reaching the balloon opens the next one. The picker, saved progress and weather are in `src/levels.ts`, a copy of `apps/rog/shared/levels.ts`.
- **Racing friends:** "Race friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the room: who's in, the start, and the results. Each device moves its own climber and sends its spot about 15 times a second; the host passes everyone's spots on. First to the balloon wins; everyone else is ranked by height. Out of the race, you watch the leader. PeerJS (WebRTC) like Rocket Designer and Dino, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can race. `?test` puts the race on `window.race`.

Checks: `npm run build` (typecheck + build).
