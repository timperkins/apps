# Baby Games

A small collection of gentle games for babies, at https://baby.trom.dev.

- **Bubble Pop**: bubbles drift around the screen. Tapping one, or swiping across it, pops it into droplets and stars, hearts or tiny bubbles. New ones float in from below. Each pop plays the next note of C. P. E. Bach's Solfeggietto, all 518 of them, and then it starts again.
- **Sliding Shapes**: seven smiling shapes to drag and fling. They glide, bump each other and play soft notes.

There are no scores, no losing and no ads, and nothing is stored online. Every finger counts at once. Leaving a game takes a one-second press on the home button, so a baby's taps don't end it. The screen stays awake during a game.

## Development

```sh
npm install
npm run dev -- --host   # open the network URL on a phone or tablet
npm test
npm run build           # typecheck + production build into dist/
```

## Layout

- `src/main.ts`: the menu, the list of games, and the home button
- `src/stage.ts`: the full-screen canvas, frame loop and multi-touch input every game uses
- `src/games/*-world.ts`: movement and rules, with no drawing or sound, so they can be tested
- `src/games/bubbles.ts`, `src/games/shapes.ts`: drawing, effects and sound for each game
- `src/games/solfeggietto.ts`: the notes the bubbles play
- `src/audio.ts`: music and sound effects

To add a game, make it in `src/games/`, add its music in `src/audio.ts`, and list it in `GAMES` in `src/main.ts`.

## Sound

The melody notes are synthesized in `audio.ts`, so they are always in tune. The bubble music is in C minor to sit under them; keep that key if you replace it.

All clips were made with ElevenLabs (Music v2.5 and Sound Effects v3), then trimmed. The two music files are cut to loop: each has 0.2 seconds of overlap on both ends, which `audio.ts` skips with `loopStart` and `loopEnd`. Keep that margin if you replace one.

## Deploying

A static site on Firebase Hosting, deployed by this repo's CI: a preview for every branch, prod on merge to `main` (see `docs/PLAN.md`).
