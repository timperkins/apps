# Underwater City

Build a city under the sea for the fish people, alone or with up to 8 friends. Static site on Firebase Hosting at https://underwater-city.trom.dev (Hosting site `trom-underwater-city`, no database), linked from the ROG picker at `rog.trom.dev`. Your city is saved in the browser's localStorage and keeps earning pearls for up to an hour while the game is closed.

## How it plays

The sea floor is a 9 × 12 grid with rocks (5 pearls to clear) and treasure chests (tap for 30 pearls). You start with 60 pearls.

| Building | Cost | Unlocks at | What it does |
| --- | --- | --- | --- |
| 🐚 Shell House | 10 | start | Home for 4. Needs a Bubble Pump within 2 squares. |
| 🌿 Kelp Farm | 15 | start | Feeds 8. |
| 🫧 Bubble Pump | 20 | start | Air for homes within 2 squares. |
| 🦪 Pearl Shop | 30 | 4 fish | 3 workers make 2 pearls a second. |
| 🪸 Coral Garden | 25 | 8 fish | Homes within 2 squares fit 2 more. |
| 🏫 Fish School | 60 | 25 fish | Pearl Shops within 2 squares make double. |
| 🏰 Sea Palace | 300 | 50 fish | Home for 20, tourists bring 5 pearls a second. |

Fish people move in up to the smaller of homes and food, and each pays 0.2 pearls a second. Stars at 10, 25, 50, 100 and 150 fish people. Once 4 live there, a shark swims across every minute or so: tap it for 8 pearls, or it gobbles 20% of your pearls when it gets across. 🧹 Remove gives half the cost back.

## Building with friends

1. One player taps 👥 Build with friends, then Open my city to friends. Their saved city is the one everyone builds in. It shows a 4-letter code (and Share).
2. Friends type the code under "Got a code?" and tap Join, or open the shared link (`?join=CODE`).
3. Everyone builds in the same city and shares one pearl purse. Each player's buildings get their color outline; the chips at the top count them.

The host device runs the city and has to stay open. Devices connect over WebRTC; PeerJS's free public server only sets the connection up (same approach as Hatchlings and Dino Roar). To try it on one computer without that server, open two tabs with `?net=tabs`.

## Code

- `src/game.ts` the rules (pure; used solo and by the host). `src/online.ts` host and join. `src/net.ts` PeerJS rooms (copied from Hatchlings).
- `src/main.ts` screens and canvas drawing. `src/audio.ts` synth sound effects.

```sh
npm install
npm run dev       # local server
npm test          # rules tests
npm run build     # typecheck + production build
```
