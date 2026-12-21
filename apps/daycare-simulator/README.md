# Daycare Simulator

A co-op rage game for 1 to 6 players. You're all new hires at Tiny Tots Daycare on the worst first day ever: babies crying, diapers leaking, the phone ringing nonstop, rude parents in a line out the door, and a perfect rival daycare next door laughing at you. Hit a 10-star rating on Yowl by day 7 or the daycare closes forever.

- React + Vite + TypeScript, installable as a PWA. The world is a warm, lit 3D scene drawn with three.js (`src/render3d/`): every baby is built from a seed, with its own skin tone, hair, onesie pattern and size. Names, needs and speech bubbles are DOM labels over the canvas. Every sound is synthesized with the Web Audio API.
- No game server. The host's device runs the simulation (`src/game/sim.ts`) and streams the state to every other player over WebRTC. Firestore (named database `daycare-simulator`, previews use `daycare-simulator-preview`) only holds rooms and the WebRTC handshake. Rooms, players and rtc documents carry `expiresAt` and are deleted by TTL policies.
- **Practice alone** on the start screen runs the same game with no network at all.

## How a game works

1. Name your new hire and survive the job interview with Doreen, the manager. She hires everyone.
2. One player taps **Open the daycare** and shares the 4-letter code or QR code. Up to 5 others join on their own phones or computers, from anywhere. Connections are direct (STUN, no relay server), which works on most home and phone networks; a few strict networks (some cellular carriers, office firewalls) can't connect.
3. Each day runs about 3½ minutes, 7 AM to 6 PM. Parents drop off in the morning and pick up in the afternoon. The day ends when the last baby goes home, or 45 seconds into overtime.
4. Chores:
   - 🍼 Hungry babies: make a bottle at the stove (heat mini-game; too hot and you start over), carry it over and hold Use.
   - 💩 Dirty diapers: put the baby on a changing table and hold Use. 💥 Blowouts need two players holding Use together. Ignored diapers leak messes onto the floor.
   - 🥱 Tired babies: carry and hold Use to rock them to sleep, then Grab at a crib to start the back-patting rhythm game: hands fall down two lanes and you pat (A/D or the two PAT buttons) as each one reaches the line. Overtired babies are faster and forgive fewer misses, and a failed transfer wakes them up screaming.
   - ☎️ The phone, 🧽 messes, 🧸 toys (carry up to two at a time to the bin), 📦 supply deliveries (two players, or one when playing alone).
   - 😴 Nap time: babies get sleepy in the late morning and nap for about a minute once they're in a crib, which is the window for cleaning up before afternoon pickup.
   - ❗ Parents at the front desk: grab their baby at drop-off, or bring theirs at pickup. They get ruder the longer they wait.
   - Hungry babies take longer to calm down, and everything ignored gets louder.
5. Every night you get a star rating and reviews, and the team votes on one cosmetic upgrade for the daycare (wood paneling, an orange retro sofa, a petal chandelier, plants and more), so Tiny Tots ends the week looking like a warm 70s living room. Then everyone sneaks out to the rival. The way in changes each night: smash the side window, pick the front door lock (a timing mini-game), bribe the night guard with a toy, or smash the big front window. Inside, walk up to a golden pedestal to read what its item does and grab one: an item that makes a chore easier for the rest of the week. Items stack up to 3 times.

Controls: WASD or arrows to move, E to grab or drop, hold Space to use. On touch screens, drag on the left side to move and use the GRAB and USE buttons.

## Development

```sh
npm install
npm run dev                  # Practice alone works without Firebase
npm test                     # simulation, rating, room codes
BALANCE=1 npx vitest run balance   # bots play full weeks and print star ratings per day
npm run build
```

Difficulty lives in `src/game/sim.ts` (need timers, day 1 backlog), `src/game/rating.ts` (how stats turn into stars) and `src/game/constants.ts`. The bots in `src/game/bot.ts` are dumb but useful for checking that a change moves the ratings the way you expect.

## Deploy

A static single-page app on Firebase Hosting at https://daycare-simulator.trom.dev, deployed by the `apps` repo's CI: a preview channel for every branch (using `daycare-simulator-preview`), prod on merge to `main`. See `docs/PLAN.md` at the repo root.
