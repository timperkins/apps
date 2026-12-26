# Motorcycle Run!

A ROG game, from a kid's idea told out loud. Served at `rog.trom.dev/motorcycle-run/`. Solo, on a phone or a computer.

Ride a motorcycle over 50 crazy maps in 10 worlds: jump the water and the blades, ride through tubes and loop-de-loops, and don't get eaten. Sharks, orcas, crocodiles and lava serpents leap out of the gaps; worms, crocs and snapping plants come up through the road. On some maps a boulder chases you: pick up TNT and throw it behind you to blow the boulder up, which opens the gate.

- **Controls:** phone: GO, STOP (hold it to back up), JUMP, two flip buttons, and TNT when you have some. Computer: right arrow or D to go, left arrow or A to stop and to backflip in the air, down arrow to front flip, space to jump, T for TNT, P to pause.
- **Stars** are for time. Each flip you land takes half a second off and gives a boost. **Coins** buy bikes in the garage.
- After 8 crashes on a new map, the pause screen offers to skip it.

Code:

- `src/track.ts`: how a map is drawn (road, gaps, loops, tubes, blades, creatures). `src/maps.ts`: the pieces and the 50 maps. To add or change a map, edit its line in `MAPS`.
- `src/ride.ts`: how the bike moves and what it can hit. No drawing, fixed time steps.
- `src/pilot.ts`: a computer rider. It rides behind the title screen, and `npm test` uses it to finish every map and to leave every checkpoint from a standstill. After changing maps or riding, run `npm test -- --write` to save its times to `src/times.json`; the star times come from them.
- `src/bike.ts`, `src/things.ts`, `src/world.ts`, `src/themes.ts`: bikes and rider, moving things, scenery, and the look of each world, all made in code. `src/surfaces.ts` and `src/post.ts` started as copies from Destroy or Destruction.
- Slow phones get fewer pixels, then no glow, then no shadows (`tune` in `src/main.ts`).
- Progress is in localStorage. No database.

`npm run dev`, then `?step` puts `window.game` on the page so a script can move time itself (dev only).
