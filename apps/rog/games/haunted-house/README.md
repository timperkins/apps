# Haunted House Hide and Seek

`rog.trom.dev/haunted-house/`, one of the ROG games.

Hide and seek in a spooky old house. Solo against robots, or up to 8 friends, each on their own phone.

- **Roles:** hiders and ghosts. Solo, pick 🧒 Hide (you and 3 robot hiders against a robot ghost) or 👻 Be the ghost (find 5 robot hiders). In a room, the host taps a name to pick the ghost, or it's random (two ghosts with 6+ players). Robot hiders fill in so there are always at least 3 hiders.
- **Rounds:** 15 s to hide while the ghosts count in the dark, then 2 minutes to seek. Anyone caught becomes a ghost too. Hiders win if anyone is still hiding at the end.
- **Hiding:** walk up to a wardrobe, bed, chest, barrel or curtain and tap HIDE. Air runs out after 15 s, so hiders have to move, grab 🍬 and find a new spot. Ghosts tap SEARCH next to furniture (0.7 s) or touch a hider in the open.
- **Seeing:** it's dark. You see a small circle of light; hiders see ghosts glowing a little further away, with a heartbeat and red edges when one is close. Lightning lights the whole house now and then.
- **Points:** 🍬 1 each, 5 per catch, 10 for a hider who stays safe.
- **The house:** `src/map.ts`, an ASCII plan with 8 rooms and 43 hiding spots. The seed only places the candy.
- **Multiplayer:** PeerJS (WebRTC) like Lava Escape. The host's device referees: the clock, the robots, candy and catches. Each device moves its own player and sends where it is; the host sends snapshots about 15 times a second.
- **Testing:** `?net=tabs` uses a BroadcastChannel so tabs on one computer can play together. `?test` puts the game on `window.game`.

Checks: `npm run build` (typecheck + build).
