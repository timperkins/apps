# Hatchlings

Hatch a pet monster from an egg, raise it, and battle your friends' monsters. Static site on Firebase Hosting at https://hatchlings.trom.dev (Hosting site `trom-hatchlings`, no database), linked from the ROG picker at `rog.trom.dev`. Your monster and coins are saved in the browser's localStorage.

## How it plays

1. Pick one of four eggs (🔥 Ember, 🌿 Leaf, ⚡ Zap, 💧 Splash) and tap it 14 times to hatch it. Every monster's look (color, body, eyes, ears or horns, pattern, tail, wings) is rolled at the egg, so friends' monsters look different.
2. Look after it. Full, Happy and Energy go down slowly over real hours (never fast enough to be mean).
   - Feed: berries are free; treats cost coins and add a stat point (up to `2 + 2 × level` above normal).
   - Play: pop the floating treats for 20 seconds. Makes it happy, earns XP and coins.
   - Train: tap when the marker is in the green, 5 tries. Raises Power, Shell, Speed or Health.
   - Nap: 20 seconds to fill Energy.
3. It grows from Baby to Kid at level 5 and to Grown-up at level 10, and gets bigger each time.
4. From level 3 it can battle. Battle starts a fight with a wild monster near its level.

## The adventure

Battle → Adventure is a map of 8 lands with 5 battles each (`src/quest.ts`). The last one in each land is its boss, and beating it opens the next land. Each battle has the same monster every time, from level 3 up to 30. The first win pays the most coins.

You can look after up to 8 monsters: ⚙️ → My monsters buys another egg or swaps the one you're with.

## Battles

Both sides pick a move, then the turn plays out. Faster monsters go first; Curl Up and Snack always go first.

- 👊 Bonk: a sure hit.
- Element move (Flame Puff, Vine Whip, Zap Zing, Bubble Blast): stronger, then rests 2 turns. Elements go round in a circle, 🔥 → 🌿 → ⚡ → 💧 → 🔥: 1.5x damage against the one it beats, 0.67x against the one that beats it.
- 🛡️ Curl Up: half damage this turn and heal a little.
- 💥 Mega Stomp (level 5): big damage, misses 30% of the time.
- 💫 Double Whack (level 10): two smaller hits, each lands 90% of the time.
- 🥤 Big Slurp (level 15): hits and heals you for 60% of it, then rests 2 turns like the element move.
- 🍪 Snack: heal 35%, once per battle.

Winning gives XP and coins; losing still gives a little.

## Playing with friends

Up to 8 players, each with their own monster on their own device. Solo is the default.

1. One player taps 👥 Friends, then Open a park. It shows a 4-letter code (and a Share link button where the phone supports it).
2. Friends tap 👥 Friends, type the code under "Got a code?" and tap Join, or open the shared link (`?join=CODE`).
3. Everyone's monsters walk around the park. Tap ⚔️ Battle next to a friend to challenge them; they get a Let's go / Not now popup. Several pairs can battle at the same time. Each turn has 25 seconds; anyone who doesn't pick does a Bonk.

The device that opened the park runs every battle, so it has to stay open (screen on). Each device keeps its own monster and save; the park only sees each monster's card (name, look, level and battle stats). Devices connect over WebRTC; PeerJS's free public server only sets the connection up (same approach as Dino Roar and Scorched). To try it on one computer without that server, open two tabs with `?net=tabs`.

## Code

- `src/monster.ts` monsters, growing up, hunger and the cards friends see. `src/battle.ts` battle rules (pure functions, used by solo battles and the park host).
- `src/art.ts` draws monsters and eggs on a canvas. `src/audio.ts` synth sound effects.
- `src/online.ts` the park (host runs battles, up to 8 players), `src/net.ts` PeerJS rooms (copied from Dino Roar).
- `src/main.ts` the screens. `src/save.ts` the browser save.

```sh
npm install
npm run dev       # local server
npm test          # rules tests
npm run build     # typecheck + production build
```
