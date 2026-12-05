# Dino Roar

A T-rex survival game, built from a kid's two-page paper design. You're a T-rex in a base and the humans are coming.

Static site on Firebase Hosting at https://dino.trom.dev (Hosting site `trom-dino`, no database). Progress (coins, meat, morphs, area, helpers) is saved in the browser's localStorage.

```sh
npm install
npm run dev        # add ?debug to get the game as window.__dino
npm run typecheck
npm run build && npm run preview
```

## Controls

- Computer: arrow keys or WASD to walk, Space (or click) to chomp, B to open the shop at your base.
- Phone: drag anywhere to walk, tap CHOMP to bite. Shop and Sell buttons show up in your base.

## Rules from the design

All the numbers are in `RULES` at the top of `src/main.ts`.

- You have 50 health. Each human does 5 damage. Humans have 10 health.
- A human drops 3 meat. You can hold 10 meat. Sell 1 meat for 2 coins (the coin is a circle with an R).
- Bigger area: 200 coins (up to 3 times). The world and base grow and more humans come.
- Helper T-rex: 5 coins (up to 8). It fights, picks up meat, holds 5, then walks back to the base and gives it to you.
- Morph: 500 coins, +50 health each. Damage is 5 with no morph, 10 with the first, 15 with the second. The third keeps 15 damage but turns your chomp into a ROAR that hits every human close by.
- You heal in your base, and humans can't get in. If you die you respawn at your base and keep your stuff.

Guesses where the paper didn't say: the second and third morphs also cost 500, morph 2 does 15 damage, helpers rest at the base for 5 seconds if the humans knock them out, and meat on the ground disappears after a minute.
