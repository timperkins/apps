# Destroy or Destruction

A ROG game, from a kid's idea told out loud. Served at `rog.trom.dev/destroy-or-destruction/`. Solo, on a phone or a computer.

A new game opens with a story crawl, and every boss has a short entrance.

1. **Training**: you're a young boy with a stick. Master Oro teaches you to block, do a perfect block, dodge and hit back. A full DEFENSE SKILL bar earns your lightsaber (pick its color), and you grow up.
2. **The valley**: fight robots on the way to your spaceship.
3. **Raids**: fly in space, shoot down the shield of three raider ships, board each one, beat its captain, and pick a prize from the chest. The captains are General Greevax (a four-armed machine who brings out two more lightsabers at half health), Rokk Vane (gun and jetpack) and Zarr (double blade). Once beaten, **Raid a ship** on the title screen fights them again, stronger.
4. **The giant ship**: shoot four towers, fly in, and beat Chambu, who has a lightsaber too. You win his gun, and your lightsaber can cut metal and walls. Then choose how the ship blows up: Destroy or Destruction.
5. **Ten planets, ten bosses**, each harder than the last. Every boss gives your lightsaber something new. Before every second planet there's a space battle with the fighters guarding it.
6. **Chambu comes back**: after the tenth planet he returns as a four-armed machine on a second ship, with all three captains. Beating him wins a golden cape and three hearts. After that you can land anywhere and fight again.

The lightsaber beats any robot in one hit. Only bosses take more. The Force throws robots away and sends their shots back.

On ships some doors are hatches high in the wall: jump and cut them, then jump through. Laser beams sweep some rooms, and those need a jump too. The Iron Shark ends in an elevator (`src/lift.ts`): it falls, press up to stop it, cut through the roof, climb out, cut through the shaft wall, and General Greevax is waiting. Between the ships there's a speeder bike chase (`src/chase.ts`), which can be played again from the menu.

Some levels hide a lightsaber crystal, which adds a color. **Lightsaber** on the title screen shows the ones found.

Levels mix waves of robots with two missions: free prisoners from cages, or break machines that keep making robots. Some robots carry a shield (only the gun and the Force need to get around it), throw bombs, or fight with a lightsaber. Leaving in the middle of a level keeps the room you reached.

**Battle** is Jedi against bad guys, first to 30 points, with bots, friends or both. Bad guys are a Golden Guard (strong shots and a shock staff) or a Shield Droid (rapid fire, a shield, and it rolls). One lightsaber hit beats any droid. When the Jedi are ahead, General Greevax joins the bad guys, and he takes many hits. One player makes a room and the others type its 4-digit number, also in the middle of a battle.

**Arena** on the title screen has waves without end, a boss every fifth wave, and saves your record.

Fighting: bosses block most hits from the front. A block right at the white flash is a perfect block, which makes them dizzy and sends shots back. Red circles and rings can't be blocked, so dodge them. Each knock-out in the same level gives one extra heart (up to 4).

- `src/story.ts`: names, levels, bosses, planets and prizes. Change `BOSS_NAME` to respell Chambu; the captains are in `CAPTAINS`.
- `src/ground.ts`: everything on foot. `src/training.ts`: the lessons. `src/space.ts`: flying.
- `src/battle.ts`: the battle itself; every device moves its own fighter, the host plays the bots and keeps score. `src/match.ts`: the lobby and who plays what. `src/net/`: rooms and the direct link between devices (WebRTC, loaded only when needed). Firestore (`rog-rooms`) only introduces the devices to each other; its rules are in `apps/rog/firestore.rules`.
- `src/models.ts`, `src/shapes.ts`, `src/places.ts`, `src/surfaces.ts`: characters, faces, ships, places and their textures, all made in code. `src/post.ts`: glow and color, switched off by itself on slow phones. `src/audio.ts`: sounds, and spoken lines through the browser's speech.
- Progress is saved in localStorage. No database.

`npm run dev`, then `?step` exposes `window.game` so a script can move time itself (dev only).
