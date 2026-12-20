# Skate Park

`skate-park.trom.dev`, one of the ROG games (linked from `rog.trom.dev`).

A 60-second run through a skate park. Do tricks to earn points; every 10 points is a coin, and coins unlock new boards.
Solo, or skate with up to 8 friends, each on their own phone.

- **Controls:** OLLIE to jump (space / up). In the air: 🌀 FLIP (J), ✋ GRAB (K), 🔄 SPIN (L). Pressing a trick on the ground ollies first. You roll forward by yourself.
- **Combos:** every trick and grind in one go adds to a combo; landing banks its points × the number of tricks. Touch down before a trick is (nearly) done and you bail and lose the combo. Land on a rail while coming down to grind it. ⭐ stars are 100 each.
- **Park:** built from a seed (`src/park.ts`) so everyone in a session skates the same park: kickers, a big red mega ramp, gaps over pits, flat rails, fun boxes (some with a rail on top) and ledges with stairs and a handrail.
- **Boards:** `src/boards.ts`. Eight boards from Plain Plank (free) to Hoverboard (12,000 coins). Each pops, spins, floats or scores a little better and some leave a trail. Coins, boards and your best score are saved on the device (`localStorage` `skate-save`).
- **Skating with friends:** "Skate with friends" opens a room with a 4-letter code and a QR code (`?join=CODE`). The host's device runs the room; each device moves its own skater and sends its spot and score about 15 times a second; the host passes everyone's on. Highest score after 60 s wins. PeerJS (WebRTC) like Lava Escape, so no database.
- **Testing:** `?net=tabs` uses a BroadcastChannel so two tabs on one computer can skate together. `?test` puts the run on `window.race`.

Checks: `npm run build` (typecheck + build).
