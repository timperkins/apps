# Star Wars

A ROG game at [rog.trom.dev/star-wars/](https://rog.trom.dev/star-wars/), from a design a kid wrote by hand.

First you pick who to be:

- **Bad guys**, who destroy the buildings: **Roger** (a giant laser sword that also knocks laser shots back) and **Kasen** (throws a spinning laser sword).
- **Good guys**, who stop them: **Derek** (shoots from the sky, plus a homing star rocket) and **Hendrix** (throws bombs, plus a mega bomb). Their weapons never hurt buildings.

The computer plays the other three. The bad guys win when 70% of the blocks are gone; the good guys win when they've knocked the bad guys out enough times ("Bad guys left").

**The upgrade**: smashing blocks earns a bad guy the butt slam: up in the air, then down butt first through a building. More smashing makes the butt, and the slam, bigger (three sizes). Computer bad guys earn it too.

Four planets (Sandy Town, Ice City, Neon City, Lava Base) get harder. Each side unlocks its own planets, saved in localStorage. Robots help the bad guys, and hearts float down to heal the player.

Controls: arrows or WASD to move, Up to jump, Space to attack, E for the big move, P to pause. Touch screens get a thumb stick and buttons.

```
npm run dev        # local dev server
npm run build      # typecheck + production build
```

- `src/sim.ts`: the rules, physics and computer players, with no drawing, so it can run in Node for balancing
- `src/render.ts`, `src/art.ts`: all drawing, on one canvas (no image files)
- `src/audio.ts`: sounds and music made with Web Audio
- `src/input.ts`, `src/main.ts`: controls, menus and the game loop

No database and no server.
