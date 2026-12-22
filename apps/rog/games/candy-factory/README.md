# Candy Factory

A candy factory game at [rog.trom.dev/candy-factory/](https://rog.trom.dev/candy-factory/), linked from the ROG picker. It lives in `apps/rog/games/` and deploys with the picker (see `../README.md`).

- Eight machine spots sit over a conveyor belt that runs to the truck. Machines make candy, the belt carries it to the truck, and the truck sells it for coins.
- **Machines**, built in order: Gumdrop Popper 🍬, Lollipop Spinner 🍭, Chocolate Press 🍫, Donut Fryer 🍩, Cupcake Oven 🧁, Ice Cream Swirler 🍦, Cake Tower 🎂, Rainbow Maker 🌈. Build the next one by tapping its spot or from the list.
- **Upgrades** make a machine 30% faster each level (its gear spins faster too), and every 10th level doubles what its candy sells for. Each upgrade costs 17% more than the last.
- **Tap** a machine to make candy by hand.
- **Sugar Rush:** a ⭐ rides the belt every 40 to 80 seconds. Tap it before it reaches the truck and everything runs 3× faster for 20 seconds.
- The factory saves in the browser, and machines keep running while it's closed (up to 2 hours).

## Friends

Up to 8 players, each on their own device. "Play with friends" makes a 4-letter room code; friends type it under "Join a friend" or open `?join=CODE`. Everyone runs their own factory; the host's device keeps a scoreboard of everyone's coins.

- When anyone catches a ⭐, every factory in the room gets the Sugar Rush.
- The host can start a 3-minute **Candy Race**: whoever earns the most coins in the race wins.

Connections use PeerJS (WebRTC; the free public PeerJS server only sets them up), like Cookie Tapper. `?net=tabs` uses a BroadcastChannel instead, for testing in two tabs; `?raceSecs=10` makes races short. No Firestore.

## Code

- `src/game.ts` machines, prices, save. `src/scene.ts` the factory floor canvas. `src/main.ts` page, shop, friends, races and title screen. `src/net.ts` rooms.

```
npm run dev
npm run build   # typecheck + production build
```
