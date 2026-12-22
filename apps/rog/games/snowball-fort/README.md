# Snowball Fort

`rog.trom.dev/snowball-fort/`, one of the ROG games (built and deployed with the picker in `apps/rog`).

Build a snow fort with your team, then win the snowball fight. Solo (you and two bots against three bots), or up to 8 friends, each on their own phone. Empty spots on either team are filled with snow bots, so teams are always even (3 to 4 a side).

- **Rounds:** 20 s to build, then up to 90 s of fighting. Three hits and you're out. Knock out the whole other team to win the round; if time runs out, the team with more hearts left wins it. First team to 2 rounds wins the match (5 rounds at most).
- **Building:** each kid gets 10 snow blocks to put down anywhere on their own half (tap, or drag to lay a row). In the fight you scoop up a new block every 6 s, up to 3; switch with the 🧊/❄️ button. A block takes 3 hits to break.
- **Throwing:** tap (or hold) where you want the snowball to go. Snowballs sail over walls for their first 1.2 cells, so you can throw from right behind your own wall, but the other team's wall stops them.
- **Controls:** joystick at the bottom left on phones; WASD or arrows, click to throw, B or space to switch, right-click to build on a computer.
- **View:** everyone sees their own fort at the bottom; Red players see the field turned around (`src/render.ts`).
- **Playing together:** "Play with friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the fight (`World` in `src/world.ts`): snowballs, hits, blocks and bots. Each device moves its own kid and sends its spot about 15 times a second; the host sends everyone the state back. Someone who leaves mid-fight is taken over by a bot. PeerJS (WebRTC) like Lava Escape, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can play. `?test` puts the match on `window.sf`.

Checks: `npm run build` (typecheck + build).
