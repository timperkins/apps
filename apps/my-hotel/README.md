# My hotel

A 3D hotel game for the browser at [my-hotel.trom.dev](https://my-hotel.trom.dev). You play the manager and walk around with WASD or the arrow keys (or drag on a touch screen). Play on your own, or with up to 8 players. Pick "2 on one keyboard" on the start screen to share a keyboard with a friend: player 1 uses WASD, player 2 the arrow keys. Or press "📱 Invite friends" in the game and scan the QR code with phones (or type the code on their start screen): up to 7 more players join, each on their own device with their own colour and "P2".."P8" tag. Everyone shares the coins.

- Stand behind the desk to check guests in. Their coins pile up by the desk; walk over the pile to pick them up.
- Guests sleep, then leave a messy room. Walk into it to clean it.
- Stand on a pad to pay for it: new rooms, a desk clerk, a cleaner, or land outside the walls. Each plot of land you buy opens up the next one beyond it.
- A room's pad sells an alarm clock next, then a plant, a picture, a TV, a gold bed and a royal suite. Guests pay 50% more for each.
- From hotel level 3 a tour bus stops by every 2.5 minutes: up to 5 guests at once, and they pay double.
- 🎯 Goals pay coins at the desk. There are 35, then one more bunch of guests forever (`GOAL_LIST` in `src/sim/hotel.ts`).
- Pick a map (Seaside, City, Lodge, Garden, which never gets VIPs, Desert or Jungle) on the start screen. Each map keeps its own save in the browser.

## Code

- `src/sim/` game rules: plain TypeScript, fixed tick, seeded random numbers, no DOM. `layout.ts` is the floor plan (12x12 lots of 1x1 cells), `path.ts` is A*, `hotel.ts` is the game.
- `src/render/` three.js scene: `world.ts` builds what only changes with the layout, `renderer.ts` draws people, pads, coins and bubbles each frame.
- `src/ui/` start screen, HUD and invite card, `src/input.ts` keyboard and touch, `src/save/` browser saves.
- `src/net/` playing on several devices (up to 8 players). The host's device runs the hotel and keeps a WebRTC data channel to each device that joined. Each joining device moves its own player, sends where they are 20 times a second, and gets the whole hotel back (about 3 KB) 10 times a second. Other players live in `hotel.others` (`'local'` is player 2 on the keyboard, any other id is a device). Firestore (`my-hotel` / `my-hotel-preview` databases) only carries the room code and the WebRTC handshake, and its documents expire after 6 hours. There's no TURN relay, so both devices usually need to be on the same Wi-Fi.

```
npm run dev        # local server
npm test           # game-rule tests
npm run build      # typecheck + production build
```
