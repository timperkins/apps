# Alien Invasion Defense

`rog.trom.dev/alien-defense/`, one of the ROG games.

UFOs fly down at the city. Everyone defends the same city together: solo, or with up to 8 friends on their own phones.

- **Controls:** slide a finger (or arrow keys / A D) to move your laser cannon. It fires by itself at whatever is straight above it, bombs too.
- **Shop:** 🗼 builds a laser tower where your cannon stands (or upgrades the tower there, up to level 3), ⚡ makes your cannon stronger, 🛠 fixes the city. Keys 1, 2, 3 work too. Coins come from zapping UFOs, plus a bonus for every wave beaten.
- **UFOs:** green scouts wobble down, purple zigzaggers bounce side to side, orange bombers hover and drop bombs, red tanks are tough, and every 5th wave a blue mothership comes. More players means more UFOs.
- **Playing together:** "Play with friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the whole battle (`src/game.ts`) and sends a snapshot 15 times a second; other devices send where their cannon is and what they buy, and draw the snapshots (`src/view.ts`). Friends can join mid-battle. PeerJS (WebRTC), so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can play. `?test` puts `battle` and `view` on `window`.

Checks: `npm run build` (typecheck + build).
