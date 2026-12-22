# Robot Builder Arena

`rog.trom.dev/robot-arena/`, one of the ROG games. It deploys with the picker (see `../README.md`).

Build a robot from parts in the garage, then battle computer robots or up to 8 friends, each on their own phone.

- **Parts** (`src/parts.ts`): body (Scout, Brawler, Tank, Wedge), drive (Wheels, Treads, Hover, Spider legs), weapon (Saw, Hammer, Flipper, Blaster, Rockets, Flamethrower), gadget (Turbo, Shield, Repair, Mines) and paint. Each part changes armor, speed, weight or grip. The build is saved on the device.
- **Fight** (`src/sim.ts`): a top-down arena with spiky walls (bashing into them hurts) and a pit hatch in the middle that opens at 15 s and grows from 40 s, so every fight ends. Last robot standing wins; the time limit is 150 s, then the most armor left wins. Computer robots hit 25% softer than people.
- **Controls:** drag on the left of the screen to drive, ATTACK for the weapon, the round button for the gadget. Keys: arrows or WASD, space, shift.
- **Friends:** "Battle friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the whole fight; guests send their stick and buttons 20 times a second and draw the host's snapshots. The host can add computer robots to fill the room. PeerJS (WebRTC) like Lava Escape, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so tabs on one computer can share a room. `?test` puts the fight on `window.arena`.

Checks: `npm run build` (typecheck + build).
