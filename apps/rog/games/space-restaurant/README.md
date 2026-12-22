# Space Restaurant

Cook weird alien food for hungry space customers, at [rog.trom.dev/space-restaurant/](https://rog.trom.dev/space-restaurant/), linked from the ROG picker.

- Aliens land at the counter and order a dish. Their speech bubble shows the dish and its recipe (ingredients → station).
- Tap ingredients to put them on your tray (up to 3), then tap a station: 🔥 Laser Grill, 🫕 Bubble Pot or ❄️ Freeze Ray. When it dings, tap it to put the food on your plate, then tap the alien. Leave it too long and it burns.
- Happier (faster served) aliens tip more. The wrong dish makes them grumpy.
- Each day is a 2-minute shift with a coin goal. Reach it to unlock the next day and new dishes (11 dishes over 5 days), plus two odd specials: Mystery Goop (any mix that isn't a recipe) and Burnt Blob.
- Coins you earn buy upgrades between shifts: Turbo Stations, Burn Shield and Tip Jar. Progress saves in the browser.

## Friends

Up to 8 chefs, each on their own device. "Play with friends" makes a 4-letter room code; friends type it under "Join a friend" or open `?join=CODE`. The host's device runs the customers; everyone cooks in their own kitchen, serves the same aliens and works toward one team goal. More chefs means more seats, more aliens and a bigger goal.

Connections use PeerJS (WebRTC), like Cookie Tapper. `?net=tabs` uses a BroadcastChannel instead, for testing in two tabs. No Firestore.

## Code

- `src/game.ts` dishes, days, upgrades and the shift rules (run by the host). `src/main.ts` page, kitchen, friends and title screen. `src/net.ts` rooms. `src/art.ts` the aliens. `src/audio.ts` sounds.

```
npm run dev
npm run build   # typecheck + production build
```
