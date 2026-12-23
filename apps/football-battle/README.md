# Football Battle

A ROG game at [football-battle.trom.dev](https://football-battle.trom.dev), from Tim's spoken ideas ("NFL": you own a team, pick which team you are, and fight the other team).

The teams are cartoon teams from the 32 NFL cities, in colors like each city's real team but with their own names and mascots (Kansas City Comets, Green Bay Cheese Heads, ...), not the real team names or logos. If both teams wear similar colors, the away team wears white.

## How it plays

- **Like Retro Bowl College** (Tim asked for that feel; the names, art and look are all our own): run a team through seasons with named star players.
- **Seasons**: 8 games (you pick each opponent from 2). Win 5 to make the playoffs: a semifinal, then the championship against the strongest teams. Season bonus $100 for the playoffs, $300 for a title. Then seniors graduate (walk-on freshmen take their spots) and the others may gain a star.
- **Leagues** (`src/leagues.ts`): win the championship and your team moves up, from the Backyard League through 8 leagues to the Galaxy League. Teams get tougher, prizes get bigger, and there's rain, fog, snow, storms and night games.
- **Challenges**: each game has one ("Kick a field goal", "Win by 7 or more") that pays extra money.
- **Star players** (`src/roster.ts`): QB, RB, 2 WRs, TE, OL, DL, LB, DB and K, each with a made-up name, 1-5 stars and a school year (FR/SO/JR/SR). Stars make a player faster and better at catching, breaking or making tackles; a QB's stars make throws longer and straighter; the kicker's stars widen the field goal window. Other teams get stars too (more for better teams and in the playoffs). Ball carriers' names show on the field.
- **Recruiting**: after every game, new recruits want to join. Signing one costs money (more for more stars) and takes that position's spot. More fans bring better recruits.
- **Quick games** (a checkbox on the home screen): the computer plays your defense in a blink and shows how their drive went, so you only play your own drives.
- **Your team**: pick the team you own. Every game, your fans pay to watch (a dollar each); a win pays $50 more and brings more fans. After a win you choose between 2 teams to play next. Beat all 31 to be champions.
- **Upgrade shop**: better quarterback (throws farther and straighter), faster quarterback, better tackling, slide farther (longer dashes and tackle dives), faster team, stronger blockers. Each goes up 10 times.
- **Each play**: the offense picks a play (Bombs Away, Quick Slants, Sneaky Screen, Power Run, Corner Pockets, Crazy Cross), the defense picks a plan (Blitz, Stick Like Glue, Zone Wall, Safety Net). Tap HIKE (or Space).
- **Throwing**: as the quarterback, drag your finger or mouse to aim and let go to throw. The teammate nearest the spot runs to catch it. Defenders can knock it away or intercept.
- **Running**: hold your finger or mouse down and your player runs toward it (or arrow keys / WASD). 💨 **Dash** (Shift or E) runs fast for a moment and helps break tackles. 💥 **Tackle** (F, or Space on defense) dives at the ball carrier. 🔄 **Switch** (Q) takes over the defender nearest the ball.
- **Field goals**: when you're in range (a kick of 52 yards or less) a **Field Goal** button shows. An arrow swings side to side; tap KICK when it points straight. Longer kicks swing faster with a smaller window. Good = 3 points. On 4th down you can also **Punt**.
- First to 14, 21, 28, 35 or 42 points wins. Touchdowns are 7 (the extra point is automatic), safeties 2.

## Multiplayer

Up to 8 people, each on their own device. **Play with friends → Make a game** shows a code and a QR code (`?join=CODE`). Everyone taps **Join this team** for the side they want; the host picks the two teams and the points to win. Bots play every spot no person has. Each team's first person (the captain) picks the plays, hikes and kicks; the others control receivers or defenders and can grab the ball carrier spot when they catch it.

The host's device runs the game (`src/sim.ts`) and sends snapshots; friends send their taps. Links are WebRTC through PeerJS's free public server (prefix `trom-football-battle-`), so there is no database. For local testing, `?peer=127.0.0.1:9000/myapp` uses your own PeerJS server.

Solo progress (team, money, fans, upgrades, beaten teams) is saved in localStorage (`football-battle-v1`); multiplayer games use the teams' base stats.

## Code

- `src/sim.ts`: rules and player brains, no DOM.
- `src/render.ts`: the field, stands and players on a canvas.
- `src/main.ts`: screens, seasons, recruiting, shop, lobby, play calling, the field goal arrow, controls and networking glue.
- `src/net.ts`: PeerJS rooms. `src/teams.ts`: the 32 teams. `src/audio.ts`: Web Audio sounds.

```
npm run dev     # local dev server (?fbtest adds window.__fb helpers)
npm run build   # typecheck + production build
npm run check   # plays 40 headless games (bots, and pretend people mashing buttons) to check every game ends
```
