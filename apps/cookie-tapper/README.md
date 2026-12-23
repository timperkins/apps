# Cookie Tapper

A cookie tapping game at [cookie-tapper.trom.dev](https://cookie-tapper.trom.dev), linked from the ROG picker.

- Tap (or click, or press space on) the giant cookie for cookies. Every finger counts.
- **Double Tap** doubles cookies per tap: 1, 2, 4, 8...
- **Helpers** bake cookies every second: Grandma, Rolling Pin, PC, Robot Chef, Cookie Truck, Cookie Factory, Cookie Rocket, Cookie Planet, Time Oven, and on to the Rainbow Bakery. Every 10, 25, 50, 100... of one kind makes that kind bake twice as fast. Each one costs 15% more than the last. The next helper shows as "???" until you get close.
- **Towns**: bake enough and you can open a new shop in the next of 10 towns. The shop starts over there, but baking counts 3× more for good.
- **Golden cookies** float by every minute or two. Catch one for a pile of cookies or 25 seconds of 7× baking.
- **Goals** (36 of them): each makes everything bake 5% faster, for good.
- The bakery saves in the browser and helpers keep baking while it's closed (up to 2 hours).
- Secret: name your bakery **Roger** (tap the name at the top, or on the title screen) to pick a 10×, 100× or 1,000× boost for taps and helpers. Renaming it turns the boost off.

## Friends

Up to 8 players, each on their own device. "Play with friends" makes a 4-letter room code; friends type it under "Join a friend" or open `?join=CODE`. Everyone keeps their own bakery; the host's device shares a scoreboard of everyone's total cookies baked about once a second.

Connections use PeerJS (WebRTC; the free public PeerJS server only sets them up), like Dino Roar. `?net=tabs` uses a BroadcastChannel instead, for testing in two tabs. No Firestore.

## Code

- `src/game.ts` rules, prices, save. `src/main.ts` page, shop, friends and title screen. `src/net.ts` rooms. `src/art.ts` the cookie and rolling pin drawings.

```
npm run dev
npm run build   # typecheck + production build
```
