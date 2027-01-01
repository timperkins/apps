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
6. **Black hole**: land on every planet in one flight and a black hole appears (and stays, on later flights). Fly into it and it sucks you to a grassy land full of dragons. Your pilot hops out and blasts the nearest dragon by itself while you run around (drag or arrow keys). Green dragons chase, blue ice dragons zoom, red fire dragons spit fireballs. Beat every wave and the Dragon King comes. Beat him (+50 R) and the black hole goes on to the next of **eight dragon lands** (`LANDS` in `src/dragons.ts`), each with its own ground, weather, waves and king: kings that throw rings of fire, charge at you or call baby dragons. Storm dragons circle and throw bolts, stone dragons are slow and very tough, baby dragons come in crowds. After the eighth land they come round again, much tougher.
   - Every king you beat shows two more **far places** in space (`FAR` in `src/flight.ts`): moons, dwarf planets and planets around other stars, with bigger treasure chests and their own ground to build on.
   - Star coins float in space: fly through them for 1 R each.
7. **Upgrades** (in the shop, 8 levels each, 8 to 150 R): ⚡ Faster rocket, 💪 Stronger pilot (+1 heart and harder blasts), ❤️ More hearts (+2) and 👟 Space boots.
8. **Missions**: one at a time on the field (`MISSIONS` in `src/main.ts`), from the first launch to the last dragon land, each paying coins.

**Playing together** (👥 button, top right): up to 8 players, each on their own device. One player hosts and gets a code and a QR code; friends scan it or type the code. Everyone keeps their own rockets, coins and upgrades. In space you see each other's rockets (a colored dot at the edge points to friends off screen), and in the dragon lands everyone fights the same dragons, in the land the host has got to: the host's device runs them (`DragonWorld` in `src/dragons.ts`) and sends a snapshot 15 times a second. Knocked out with friends around, you come back after 3 seconds. Solo is the default. Networking is PeerJS (`src/net.ts`, the same as Ground Defender): the free PeerJS server only brokers the WebRTC handshake. For a local test server, add `?peer=localhost:9000/myapp`.

Coins and parts are saved in the browser's localStorage. No database. Parts are used up at lift-off.

```
npm run dev        # local dev server
npm run build      # typecheck + production build
```

All drawing is SVG and canvas made in code (`src/rocket.ts`, `src/flight.ts`); sounds are Web Audio (`src/audio.ts`).
