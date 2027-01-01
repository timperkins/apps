# Motorcycle Run!

A ROG game, from a kid's idea told out loud. Served at `rog.trom.dev/motorcycle-run/`. Solo, on a phone or a computer.

Ride a motorcycle over 50 crazy maps in 10 worlds: jump the water and the blades, ride through tubes and loop-de-loops, and don't get eaten. Sharks, orcas, crocodiles and lava serpents leap out of the gaps; worms, crocs and snapping plants come up through the road. On some maps a boulder chases you: pick up TNT and throw it behind you to blow the boulder up, which opens the gate.

Big stunts, in the spirit of classic browser stunt-bike games: barrels that blow you into the sky, cannons that shoot you over the sea, crates to smash, bridges that fall down behind you, cliffs, bowls and triple jumps.

More than jumps: glass tubes dive under the sea, where you float over sharks and corals, and climb into the sky, where you bounce from cloud to cloud, ride a rainbow and dive back down. There's a rocket you steer between mines (hold go to rise, let go to sink), elevators, ziplines and stompers.

- **Controls:** phone: GO, STOP (hold it to back up), JUMP, two flip buttons, and TNT when you have some. Computer: right arrow or D to go, left arrow or A to stop and to backflip in the air, down arrow to front flip, space to jump, T for TNT, P to pause. Shift is a cheat that gives 100 coins. Holding up to go and leaning with left and right works too. After a crash, any button gets you back right away.
- **Stars** are for time. Stunts take time off: each flip you land 0.5 seconds (and a boost), a close call with a blade 0.3, a ring 0.2. Stunts in a row make a combo, which pays coins. **Coins** buy bikes in the garage.
- After 8 crashes on a new map, the pause screen offers to skip it.

Code:

- `src/track.ts`: how a map is drawn (road, gaps, loops, tubes, blades, creatures, sea and sky zones, elevators, rockets). `src/maps.ts`: the pieces and the 50 maps. To add or change a map, edit its line in `MAPS`.
- `src/ride.ts`: how the bike moves and what it can hit. No drawing, fixed time steps.
- `src/pilot.ts`: a computer rider. It rides behind the title screen, and `npm test` uses it to finish every map and to leave every checkpoint from a standstill. After changing maps or riding, run `npm test -- --write` to save its times to `src/times.json`; the star times come from them.
- `src/bike.ts`, `src/things.ts`, `src/world.ts`, `src/themes.ts`: bikes and rider, moving things, scenery, and the look of each world, all made in code. `src/surfaces.ts` and `src/post.ts` started as copies from Destroy or Destruction.
- `src/audio.ts`: sounds and the music, made in code.
- Slow phones and laptops get fewer pixels, then no glow, then no shadows (`LEVELS` in `src/main.ts`). The bike goes at full speed at any frame rate.
- Progress is in localStorage. No database.

`npm run dev`, then `?step` puts `window.game` on the page so a script can move time itself (dev only).
