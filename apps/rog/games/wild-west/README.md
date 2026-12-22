# Wild West Showdown

`rog.trom.dev/wild-west/`, one of the ROG games (served from the picker's site, see `../README.md`).

Five rounds: Quick Draw, Gold Rush, Quick Draw, Gold Rush, Quick Draw. Most 💰 at the end is the new sheriff.
Solo against three bot outlaws, or up to 8 friends, each on their own phone. Kid-friendly: everyone has a water pistol.

- **Quick Draw:** "Ready… Steady…" then DRAW! and a bandit cut-out pops up. Tap anywhere (or space) to splash it.
  Fastest gets 25, then 15, 10, and 5 for anyone else who drew in time. Tap too soon and you soak yourself (0).
  From the second draw on, a cow sometimes pops up first; splashing the cow counts as too soon. Timing comes from
  `planDraw(seed)` in `src/rules.ts`, and each device times its own reaction, so lag never costs a draw.
- **Gold Rush:** 20 s of nuggets popping up on the creek bed (`goldField(seed)`, the same field on every device).
  Tap them: 1 each, big ✨ ones 3, snakes 🐍 take 2 away.
- **Playing together:** "Play with friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's
  device runs the showdown (rounds, scores); every device sends its draw time and gold count. PeerJS (WebRTC) like
  Lava Escape, so no database. Solo uses the same host code with bots (`BOTS` in `src/rules.ts`).
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can play. `?test` puts state on `window.ww`.

Checks: `npm test` (rules) and `npm run build` (typecheck + build).
