# Destroy or Destruction

A ROG game, from a kid's idea told out loud. Served at `rog.trom.dev/destroy-or-destruction/`. Solo, on a phone or a computer.

A new game opens with a story crawl, and every boss has a short entrance.

1. **Training**: you're a young boy with a stick. Master Oro teaches you to block, do a perfect block, dodge and hit back. A full DEFENSE SKILL bar earns your lightsaber (pick its color), and you grow up.
2. **The valley**: fight robots on the way to your spaceship.
3. **Raids**: fly in space, shoot down the shield of three raider ships, board each one, beat its captain, and pick a prize from the chest. The captains are General Greevax (a four-armed machine who brings out two more lightsabers at half health), Rokk Vane (gun and jetpack) and Zarr (double blade). Once beaten, **Raid a ship** on the title screen fights them again, stronger.
4. **The giant ship**: shoot four towers, fly in, and beat Chambu, who has a lightsaber too. You win his gun, and your lightsaber can cut metal and walls. Then choose how the ship blows up: Destroy or Destruction.
5. **Ten planets, ten bosses**, each harder than the last. Every boss gives your lightsaber something new. After the tenth you can land anywhere and fight again.

Fighting: bosses block most hits from the front. A block right at the white flash is a perfect block, which makes them dizzy and sends shots back. Red circles and rings can't be blocked, so dodge them. Each knock-out in the same level gives one extra heart (up to 4).

- `src/story.ts`: names, levels, bosses, planets and prizes. Change `BOSS_NAME` to respell Chambu; the captains are in `CAPTAINS`.
- `src/ground.ts`: everything on foot. `src/training.ts`: the lessons. `src/space.ts`: flying.
- `src/models.ts`, `src/shapes.ts`, `src/places.ts`, `src/surfaces.ts`: characters, faces, ships, places and their textures, all made in code. `src/post.ts`: glow and color, switched off by itself on slow phones. `src/audio.ts`: sounds, and spoken lines through the browser's speech.
- Progress is saved in localStorage. No database.

`npm run dev`, then `?step` exposes `window.game` so a script can move time itself (dev only).
