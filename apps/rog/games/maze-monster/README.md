# Maze Monster

`rog.trom.dev/maze-monster/`, one of the ROG games (built into the picker's site; see `../README.md`).

You're lost in a dark maze with a monster. Find 3 keys, unlock the door in the top right corner, and get out before it catches you.
Solo, or play with up to 8 friends, each on their own phone.

- **Controls:** swipe anywhere or tap the arrows (or arrow keys / WASD). Your runner keeps going until a wall, and turns at the next gap.
- **Maze:** 15×15, built from a seed (`src/maze.ts`), so everyone in a round gets the same one. It starts as a perfect maze, then extra walls are knocked out so there are loops to run around the monster. Keys are spread out; two ⚡ give 4 s of speed. You can only see a few cells around you; an arrow at the edge of your light points to the nearest key, then the door.
- **Monsters:** one wakes in the top left corner 5 s after GO, a second comes out of the bottom right at 40 s. A monster that can reach someone within 8 steps chases the nearest one (red eyes); otherwise it wanders. They start slower than you and speed up until they're faster (`monsterSpeed`).
- **Playing together:** "Play with friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the room and the monsters and sends their spots about 15 times a second; each device moves its own runner and checks if it got caught. First out the door wins; everyone else is ranked by keys, then by how long they lasted. PeerJS (WebRTC) like Lava Escape, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can play. `?test` puts the round on `window.race`.

Checks: `npm run build` (typecheck + build) and `npm test`.
