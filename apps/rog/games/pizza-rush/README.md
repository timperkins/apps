# Pizza Rush

A pizza shop game at [rog.trom.dev/pizza-rush/](https://rog.trom.dev/pizza-rush/), linked from the ROG picker.

- Customers come in (🚶) or phone in (📞) with an order. Tap an order, tap the toppings it needs, then **Bake**. Wrong toppings? Tap them again to take them off, or 🗑️ to start over.
- Take the pizza out when the oven says **Tap me!**, or it burns. Walk-in customers pay right away; phone orders go out with a driver and pay when they arrive (50% more). Fast service gets a tip.
- Customers who wait too long leave.
- Upgrades (🛒): **Bigger Oven** (up to 6 pizzas at once), **Delivery Scooters** (up to 8 drivers), **Faster Deliveries** (bike, scooter, motorbike, car, helicopter, rocket), **Hotter Oven**, **Pizza Chef** (makes pizzas for you), **Bigger Shop** (more customers, higher prices), **Oven Timer** (pizzas pop out by themselves) and new pizzas for the menu.
- **Pizza Rush** (⏱️): 2 minutes, customers come twice as fast; most pizzas served wins. Solo, it keeps your best.
- The shop saves in the browser.

## Friends

Up to 8 players, each on their own device. "Play with friends" makes a 4-letter room code; friends type it under "Join a friend" or open `?join=CODE`. Everyone runs their own shop; the host shares a scoreboard of money earned and starts a Pizza Rush for the whole room, then shares the results.

Connections use PeerJS (WebRTC; the free public PeerJS server only sets them up), like Cookie Tapper. `?net=tabs` uses a BroadcastChannel instead, for testing in two tabs. No Firestore.

## Code

- `src/game.ts` rules, prices, the kitchen simulation and the save. `src/main.ts` page, upgrades, friends and title screen. `src/net.ts` rooms. `src/art.ts` the pizza drawing. `src/audio.ts` sounds.

```
npm run dev
npm run build   # typecheck + production build
```
