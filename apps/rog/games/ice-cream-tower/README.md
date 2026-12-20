# Ice Cream Tower

`ice-cream-tower.trom.dev`, one of the ROG games (linked from `rog.trom.dev`).

Stack scoops on a cone as high as you can. A scoop swings over the tower; tap anywhere (or press space) to drop it.
Solo, or with up to 8 friends, each on their own phone.

- **Scoring:** 1 ⭐ a scoop, +1 for a Perfect (dropped right on the middle, it snaps straight), +2 for a golden scoop. Only scoops still on the tower count.
- **Drops:** you get 3 🍦. A scoop that lands too far off the edge slides off. If the whole tower leans too far (the average offset from the cone), the top 3 scoops tumble and that costs a drop too. The swing speeds up as the tower grows.
- **Seeded:** flavors, golden scoops and where each swing starts come from the round's seed, so everyone in a round gets the same scoops.
- **With friends:** "Play with friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the room. Everyone stacks their own tower and sends their score about 15 times a second; a list in the corner shows everyone's stars. A round ends when everyone has used their drops or after 90 s. PeerJS (WebRTC) like Lava Escape, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can play together. `?test` puts the round on `window.race`.

Checks: `npm run build` (typecheck + build).
