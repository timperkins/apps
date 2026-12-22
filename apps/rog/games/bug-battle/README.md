# Bug Battle

One of the ROG games, served at `rog.trom.dev/bug-battle/` (from `apps/rog/games/bug-battle/`, built with the picker). Static site, no database. Your bugs and sugar are saved in the browser's localStorage.

## How it plays

1. You start with an Ant. **Find food** (tap crumbs on a picnic blanket for 20 seconds) to earn 🍬 sugar.
2. **Feed** your bug (8 🍬 for 25 XP) to level it up, up to level 10. Each level adds health, power, speed and a little size.
3. Buy **bug eggs** for the other kinds: Rhino Beetle, Ladybug, Spider, Scorpion and Bumble Bee. Tap the one you want to battle with.
4. **Battle** on a tree stump: every bug for itself, last bug standing wins. Move with the stick on the left (or arrow keys / WASD), hold **BITE** (space) and tap your **⭐ special** (E). After 45 seconds red sap closes in from the edge and hurts bugs outside the ring, so rounds always end.
   - 🐜 Ant, Swarm: 3 little ants chase and bite for 5 seconds.
   - 🪲 Rhino Beetle, Horn Charge: dashes forward, big hit, knocks bugs back and dizzies them.
   - 🐞 Ladybug, Shell Up: no damage for 2 seconds and heals 25%.
   - 🕷️ Spider, Web Shot: slows the bug it hits for 3 seconds.
   - 🦂 Scorpion, Poison Sting: long-reach tail sting that keeps hurting for 4 seconds.
   - 🐝 Bumble Bee, Stinger Storm: fires 3 stingers in a fan.
5. Placing gives sugar and XP (more for winning and for each knockout).

**Solo:** you against 3 wild bugs near your level. They get a little sharper with each win.

**Friends:** up to 8 players, each on their own phone. One taps 👥 Battle friends → Open an arena and shares the 4-letter code (or the `?join=CODE` link); the others type it. The host can add wild bugs and starts each round. The host's device runs the fight (30 steps a second) and sends everyone snapshots 15 times a second; each phone sends its stick and buttons. Devices connect over WebRTC with PeerJS (same as Hatchlings and Dino Roar), so there is no server. `?net=tabs` lets two tabs on one computer play together for testing.

## Code

- `src/bugs.ts` kinds of bug, levels, stats, prizes and the save.
- `src/sim.ts` the arena fight and the bots (pure, used by solo and by the host).
- `src/online.ts` the arena host and sessions (solo is the same host with no room). `src/net.ts` PeerJS rooms (copied from Hatchlings).
- `src/draw.ts` draws the bugs from shapes, the stump and hit effects. `src/audio.ts` synth sounds.
- `src/main.ts` the screens.

```sh
npm install
npm run dev
npm test        # rules tests
npm run build   # typecheck + build
```
