# Moon Base

Build a base on the moon and grow space food. Served at `rog.trom.dev/moon-base/` and linked from the ROG picker.

- Tap empty moon to build: **Greenhouse** 🌱, **Solar Panel** ☀️ (power), **Ice Drill** 🧊 (water), and later **Habitat** 🏠 (crops grow faster), **Farm Robot** 🤖 (harvests and replants the greenhouses next to it) and **Rocket Pad** 🚀 (+25% coins per harvest). Each building uses power, so build solar panels too.
- Pick a seed at the top, tap a greenhouse to plant, tap it again when it glows to harvest for moon coins. Seven crops, from Space Potato to Glow Mushroom, open as your level goes up.
- Food you grow raises your level, which opens new crops, buildings and more land (5×5 up to 8×8).
- Tap moon rocks 🪨 to clear them. Meteor showers ☄️ drop crystals 💎 worth bonus coins.
- The base saves in the browser; crops keep growing while it's closed.

## Friends

Up to 8 players, each on their own device. "Play with friends" makes a 4-letter room code; friends type it under "Join a friend" or open `?join=CODE`. Everyone keeps their own base. Together you work on a team mission (grow N food together; everyone gets the reward), meteor showers hit everyone at once, and from 👥 you can peek at a friend's base and send them a supply rocket of water or coins.

Connections use PeerJS (WebRTC) like Cookie Tapper. `?net=tabs` uses a BroadcastChannel instead, for testing in two tabs. No Firestore.

## Code

`src/game.ts` rules and save, `src/main.ts` page, taps and friends, `src/net.ts` rooms.

```
npm install
npm run dev
npm run build   # typecheck + production build
```
