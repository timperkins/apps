# Bake-Off

`rog.trom.dev/bake-off/`, one of the ROG games. Race up to 8 friends (or bake solo) to make the fanciest cake in 100 seconds.

- **A layer:** pick a flavor, tap the 4 ingredients in the order on the recipe card (wrong taps cost mixing points), stir 10 times, then take it out of the oven when the needle is in the golden zone. Up to 3 layers, each narrower and with a smaller golden zone.
- **Decorate:** pick a frosting, then tap toppings onto the cake. Serve it before the clock runs out; when time's up, whatever's on the plate is judged.
- **The judge** wants a flavor, a frosting color and a topping, shown before the bake starts. Scores (`scoreCake` in `src/cake.ts`): layers, mixing, baking, the judge's wishes, toppings (count and variety) and seconds left.
- **Fair for everyone:** the judge, the recipes and the oven's golden zones all come from the bake-off's seed, so every device in a room gets the same ones and works out the same scores.
- **With friends:** "Bake with friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the room; each device bakes its own cake, sends its step twice a second, and sends the finished cake. PeerJS (WebRTC) like Lava Escape, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can play. `?test` puts the kitchen on `window.kitchen`.

Checks: `npm run build` (typecheck + build).
