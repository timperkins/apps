# Rocket Designer

A ROG game at [rocket-designer.trom.dev](https://rocket-designer.trom.dev), from a design a kid wrote by hand.

You start on a green field with 10 R (coins). Then, over and over:

1. **Design**: wings or no wings (press Enter), a name on the blank line, a color and a type (plain, stripes, stars, spots), then a power rocket (launches with 2 batteries) or an engine rocket (launches with 1 engine). Take a picture of your face with the camera and pick one of five versions of it; that's the pilot, in the rocket's window. No camera? Pick one of five faces.
2. **3D printer**: press Print, wait 10 seconds, and it says Ready.
3. **Shop**: an engine costs 5 R, a battery 2 R. If you ever can't afford what your rocket needs, a button finds coins in the grass.
4. **Launch pad**: put the engine in the hole (or the batteries in the box), go back a little, and press the round button on the remote. 3, 2, 1, big boom and lights, and you get 10 R.
5. **Fly**: steer the rocket around the sky (drag, or arrow keys), press Outer space, then fly to the Sun, the Moon and the planets and land on them. An arrow points to the nearest one you haven't landed on.
   - Every planet (and the Moon and the Sun) has a treasure chest: press E (or the button) to open it for 3 R and a building area there. Press **Build rockets here** and your field moves to that planet: design, print, shop and launch from there.
   - Near the Sun you pick **Dramatic** (crash all the way to Neptune, the farthest planet) or **Land safely**.
   - Press W (or the W button) and confirm "Do you really want to fly back?" to go back to the planet you built on and design another rocket.
6. **Black hole**: land on every planet in one flight and a black hole appears (and stays, on later flights). Fly into it and it sucks you to a grassy land full of dragons. Your pilot hops out and blasts the nearest dragon by itself while you run around (drag or arrow keys). Green dragons chase, blue ice dragons zoom, red fire dragons spit fireballs. Beat all seven and the Dragon King comes; beat him and you beat the game (+50 R).
7. **Upgrades** (in the shop, 3 levels each, 8/15/25 R): ⚡ Faster rocket (30% faster per level) and 💪 Stronger pilot (+1 heart and harder blasts per level in the dragon land).

Coins and parts are saved in the browser's localStorage. No server or database. Parts are used up at lift-off.

```
npm run dev        # local dev server
npm run build      # typecheck + production build
```

All drawing is SVG and canvas made in code (`src/rocket.ts`, `src/flight.ts`); sounds are Web Audio (`src/audio.ts`).
