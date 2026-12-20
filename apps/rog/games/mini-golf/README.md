# Mini Golf Madness

`rog.trom.dev/mini-golf/`, one of the ROG games (served by the picker site, see `../README.md`).

9 crazy holes, par 25. Solo, or play with up to 8 friends, each on their own phone.

- **Controls:** drag back from anywhere on the screen and let go. The ball goes the other way; pull further to hit harder.
- **Holes** (`src/course.ts`): Warm Up, Lava Bridge, Windmill, Loop-de-Loop, Moving Walls, Ice Corner, Boost Alley, Portal Pit, Volcano.
  Lava and water put the ball back where you hit from, +1 stroke. Sand slows it, ice barely does. Pink bumpers kick it away,
  yellow arrow pads speed it up, a portal moves it, and a loop needs a hard hit (or the ball rolls back). Most strokes on a hole: 8.
- **Playing friends:** "Play with friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the room:
  who's in, the start, and the results. Everyone plays the same holes at their own pace; each device sends its ball and score about 15 times a
  second, and you see friends' balls on your hole. Fewest strokes wins. PeerJS (WebRTC) like Lava Escape, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can play. `?test` puts the round on `window.round`.
  `npm test` checks every hole can be finished (a shot search) and a few ball rules.

Checks: `npm test`, `npm run build`.
