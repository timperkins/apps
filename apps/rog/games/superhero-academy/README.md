# Superhero Academy

`rog.trom.dev/superhero-academy/`, one of the ROG games (served with the picker, see `../README.md`).

Make your own hero (name, suit color, chest badge), train at the academy and unlock powers.
Solo, or a team mission with up to 8 friends, each on their own phone.

- **Mission:** 5 waves in the training yard. Training Bots, fast Zippies (wave 2+), tough Tank Bots (wave 3+),
  then the boss: Doctor Gloom's Mega Mech, which stomps (red ring warns you first) and calls in more robots.
  5 hearts, 3 lives, back in 4 s after a knockout. The mission ends when the Mech is beaten or every hero is out.
- **Controls:** drag anywhere to move (or arrow keys / WASD). 👊 POW (space) punches everything next to you.
  Other powers have their own buttons (keys 1-5, shift dashes) and cool down.
- **Powers** (`src/academy.ts`): Power Punch (level 1), Laser Eyes (2, automatic), Speed Dash (3), Force Shield (4),
  Ice Blast (5), Thunder Clap (6), Mega Size (8). Stars ⭐ from robots, hits and wins are your score, and your
  score is XP. Level 2 at 100 XP, 3 at 300, 4 at 600, ... The hero is saved in the browser.
- **Team missions:** "Team mission" opens a room with a 4-letter code and a QR code (`?join=CODE`). Each device moves
  its own hero and sends where it is; the host's device runs the robots, hits, stars and score and sends a snapshot
  15 times a second (`src/game.ts`). Everyone brings their own powers. PeerJS (WebRTC), no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs can play together. `?test` puts the mission on
  `window.mission`.

Checks: `npm run build` (typecheck + build).
