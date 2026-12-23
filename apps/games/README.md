# Games

A cosy cabin launcher at `games.trom.dev` for picking a game. Each game lives in `src/games/<id>/` and is listed in `src/games/registry.ts`; adding one is a folder plus a registry entry (see `src/games/types.ts`).

**Update history** (Tim's handwritten page): each card shows when the game first came out and its latest update, and **More** lists every update with its date. The list is `src/games/updates.json`, made from each game's git history by `npm run updates` (`scripts/updates.mjs`; needs the full history, since CI checkouts are shallow). Run it and commit the file whenever you change or add a game.

## Playing together (every game fits at least 4)

Tim: "Pretty much all games should be at least 4 player. Even clicker games." Games with their own multiplayer keep it. Games that were one-player plug into `src/net/together.ts`: up to 8 players in a room, each running their own copy on their own device, shown to each other live. Your own player never waits for the network, so friends who join get no lag.

- In a game: `const friends = together(root, { game: ID })`, then `playing()`, `seed()` (same course for everyone this round, use it with `seeded()`), `share()` and `others()` every frame, `score()`, `send()` / `listen()` for things friends do to each other, `world` / `setWorld()` for one value the host keeps, and `close()` when it unmounts. The top of the file explains each one. Add the id to `PARTY_WIRED` in `src/party/link.ts`.
- The 👥 button on the right edge shows who is playing with their scores, the QR code (`games.trom.dev/?with=CODE#<game>`), join by code, find players online, or play alone.
- Follows ⚙️ Settings: **Auto-join** joins an open room or hosts one quietly; **Lobby** waits until 👥 is pressed. Players with mods or Advanced mode on are never auto-joined, since strong mods rest while others play. Shift+click hosts.
- When everybody's run is over, the next round has a new course. If the host leaves, the player who has been there longest opens the same room and the others come back to it.
- Online rooms are in Firestore's `hosts` as `t-<game>` (`src/net/online.ts`). To test without the internet: run a PeerJS server and add `?peer=localhost:9000/t`.
- **Boing Up**: same tower for all; bounce off a friend's head. **Waddle Road**: same road; Q quacks. **Lava Leap**: every 5 rocks you send the others a heat wave (1 second off). **Coin Flip**: guess heads or tails, then everybody watches the same coin. **Tic Tac Toe**: a 6 × 6 board for 4 marks (`big.ts`), online with bots in the empty spots or on one device.
- **Clicker games** (`src/net/clickteam.ts`, used by the shared `clicker()`, so a new clicker built on that gets it for free): everyone keeps their own game and save. Friends' taps pop up in their colors and give you a quarter of one of your taps, everyone's taps fill a team meter that pays all of you a minute of work, and the scoreboard counts what you made since you came in. Cookies! Cookies!, Lavalanche, Hoardfire, Slimepoculeps, Sweetotron, Starpoculeps and Haunted House.
- **Squeeze Street**: friends walk around your street. One who stands on a stand's or machine's circle works it for you too (half speed each), and every 40 cups somebody sells by hand sends the others 4 customers.
- **Bauk, bauk!** and **Miners Go**: friends walk around your farm or mine. When one sells eggs you get a tip; when one blows up TNT, a small blast shakes rocks loose in your mine too.
- **Same course, own player**: Box Bunny (same level, see-through bunnies), Hamster Hurl (same hills, bumping speeds both up), Fold & Float (same river, cranes give friends 5 glimmers), Kage Rush (same roofs, every 6 kills charge friends' ki), Zap Dash (bounce off heads), Puttpocalypse (balls knock friends' balls; a splash after that is free). Kage Rush, Nova Blitz and Moonlight Mayhem send `go` when nobody is playing yet, so one start starts everyone.
- **Own board, helping each other**: Brick Blitz (12 bricks send a power-up), Gem Grotto (a 3-chain sends a Blaster), Beat Bop (25 combo fills friends' groove), Bubble & Brew (tips and recipe hints), Bombots (clearing a level sends a spare bot), Nova Blitz (20 kills send a power-up), Moonlight Mayhem (40 kills send a present, side by side hits 25% harder, a late start puts you next to a friend).
- **Visit each other** (`src/net/visit.ts`): Breezy Isle, Pixel Art and Sprout Hollow. Everyone keeps their own board; the owner holds the real one and is the only one who saves it. A visitor gets a copy, and every change goes to everyone looking at that board. While away, your own board is kept aside (`kept`) and friends can still change it.
- **Same place, own adventure**: Leviathan Lure (sea monsters pay everyone), Musitions (friends' songs glide by, `farNote`), Trade Winds (side by side is faster, pirate gold is shared), Greatest Hits (friends zap monsters near them), Shadowpaw (a stolen treasure gives friends a gadget), Zero to King (favors pay friends nearby), Shifter (gems and stars heal friends), Diamond Mine (a tenth of a haul as a tip), Satchel of Spells (won fights heal friends 3), Purrista (every fifth drink serves a friend's customer), Tower Defence (a cleared wave sends coins).
- **Skystitch**: friends on the same picture stitch it together. **Dictanary**: friends' words as chips. **Castle Wars**: attack a copy of a friend's castle; it pays gold but doesn't unlock kingdoms.
- **Thunder Drift**: a real race. Friends' cars (`Car.remote`) take the places of computer cars and are driven on their own device; if someone leaves, the computer drives on. Pausing doesn't stop a race with friends.

## Mods, settings and Advanced mode (every game)

From Tim's message: "make all games with better graphics and funner and settings with (at least) 30 mods and 1 can be aim assistant", then "add a mode for each game to be advanced". Code in `src/hub/mods/`. The 🧩 tab on the left edge of any game (or Esc → Mods) opens it. `gameOpened()` / `gameClosed()` in `index.ts` are called by `main.ts`.

**Blocky people**: Tim asked for all characters to look like blocky toy people. 3D games use My Character (`src/hub/`), 2D games use `drawJumper()` (your own character) or `drawBlocky()` in `src/hub/blocky.ts` (anyone: skin, hair style, shirt, hat, which way they look). They are our own design with faces and hair, not a copy of another game's avatar.

- **Settings** (per game, per device, `hub.mods.<id>`): graphics (Basic, Pretty, Ultra glow), brightness, colors, game sound.
- **Mods** (`list.ts`): 40 that work in every game without the game knowing. `clock.ts` replaces `requestAnimationFrame`, `performance.now` and short `setInterval`s (speed mods, Esc pause), `input.ts` changes mouse and key events on their way in (aim assist, rapid fire, mirror...), `effects.ts` draws looks and the layer on top. Games in a same-site frame are hooked too; another site's page (O&D) only gets the looks.
- **A game's own mods** go in `special.ts`; the game reads them with `modOn('id')` from `mods/state.ts` (safe in rules that run in Node).
- **Aim assist**: a game calls `aimAt(() => [{ x, y }])` with its targets in page pixels (`onScreen()` turns a three.js spot into one) and stops it on exit. Without targets it helps with near-miss taps.
- **Fingers** (`fingers.ts`): an iPhone can number a finger below zero, which many games read as "no finger on the stick", so every finger is renumbered before a game sees it. It also stops the page sliding under a drag.
- **Lobby** (`lobby.ts`): the 🧩 tab hides while you play and comes back when the game shows a menu button (Play, Host, Resume...). In games with no such button it stays, but gets slim after a few seconds. If a new game's menu isn't noticed, add its button's words to `MENU`.
- **Fair play**: mods marked `power` rest while a WebRTC friend is connected.
- **Advanced mode** (`advanced.ts`): levels, missions and surprise events. Missions listen to `gameEvent()` and to the profile stats games already report. A game can change its own rules with `advanced()`; list what it adds in `special.ts`.
- **Power cards** (`cards.ts`): in Advanced mode a game calls `offerCards(title, cards)` after a wave, round or boss and the player picks 1 of 3. `perk('id')` says how many of a card they have. Call `resetPerks()` when a run starts. Cards rest while friends are playing, like the strong mods, and only help the host's own player.
- **Titan Mode** (Smashtropolis's Advanced mode; Tim: "only the most played games have a couple ways to be really advanced that almost anyone would want to play instantly"): its own button on the menu turns Advanced on and starts. Grab cars, tanks, helicopters and any building no taller than you, and throw them (F or G, or the GRAB button). At 16% smashed a Titan comes (`src/games/smashtropolis/titan.ts`, one per city); a direct hit makes it dizzy, and beating it gives every monster 30 seconds of ULTRA FORM. The host runs it all and friends see it through the snapshots (`ti`, `th`).

## Small things every game can use

- **Words for keys or fingers**: put help text in `<span class="for-keys">` and `<span class="for-touch">`; `hub.css` shows the right one. A game in its own frame needs the same two rules in its own CSS.
- **Keep a game in progress** (`src/hub/keep.ts`): `keepRun(id, 'wave 7', data)`, `keptNote(id)` for the Continue button, `keptRun(id)` to load it, `dropRun(id)` when it's over, and `autoKeep(save)` to save every few seconds and on the way out. Used by Tower Defence, Doomvault (per floor), Archenimys, Moonlight Mayhem, Snatchlings and Tiny Kingdoms. A game with a kept run doesn't auto-join online.
- **🔊 button** (`src/hub/soundbutton.ts`): on the left edge, for the games in its list that have no sound button of their own. `src/hub/tapsounds.ts` gives the games without any sounds a soft pop per tap.

## Second chances

Tim asked for the things that might ruin a game, then "fix all of them in any way you can". These came from that list. Rules that came from a family page (Being Santa's 75%, North Pole's 30 trees, Citys' midnight, Survivle's 4 hours) were left alone.

- **Doomvault** and **Archenimys**: once per run, try the floor or stage you were knocked out on again. **Kage Rush**: one second wind per run. **Boing Up!**: one free trampoline per climb.
- **Zap Dash**: after 5 knockouts since the last checkpoint, each try gets one lucky bounce out of pits and lava. **Bombots**: skip a level after 3 misses in a row. **Gem Grotto**: +2 moves for each loss on the same level, up to 8.
- **Brick Blitz**: with 3 bricks or fewer left, lightning hits one every 9 seconds. **Satchel of Spells**: swap your first hand once per fight.
- **Beat Bop**: a timing setting for Bluetooth sound (`beat-bop-late`). **Nova Blitz**: the spot where you can be hit is bigger and pulses. **Dictanary** says its meanings are wrong on purpose.

## Blocky people

Tim: "all characters should look like this", with a picture of a blocky toy person. Ours is an original design: a wide block head with big shiny eyes and rosy cheeks, a body that widens to a gold buckle, mitten hands and boots. `characterSvg()` in `src/hub/character.ts` draws it flat and `buildPerson()` in `src/games/zombie-invasion/models.ts` builds it in 3D.

## Profiles, play counts, ratings and search (Tim's handwritten page)

- **Passwords** for new profiles are a number from 1 to 100,000,000, and no two profiles share one: making a profile with a number someone already has says "already taken". Taken numbers are marked in `passwords/{sha256}` (nothing else stored, no listing), so "taken" never says whose it is. Profiles live in Firebase, so you can make one on any device and log in on any other. Older profiles keep their old passwords; a number password gets marked as taken the next time it logs in.
- **Game count**: tiny white number under the search bar, counting the mini games inside 2p Games (`subGames` in the registry) that aren't also listed on their own. Over 100 it's rounded down to steps of 25: "100+ games", then "125+ games" once there are more than 125, and so on.
- **Plays**: each card shows how many times the game has been played by everyone, and how many times today (Pacific time). A play counts when the game opens. Stored in `gamestats/{gameId}`.
- **5-star rating** on each card, twice a day per game on each device, no matter who is logged in or playing as a guest (kept in `localStorage`). The second rating replaces the first, so a rating somebody else gave on your device can be fixed.
- **Comments** (Tim: "infinite every day. But if it's random words, then it will instantly delete the comment ... at least one correct word"): 💬 Comments on each card, and in the Esc menu, opens a game's comments (`src/hub/comments/`). Anyone can post, guests too, as often as they like. A comment with no correct word shows for a moment and is deleted without being sent (`realwords.ts`, checked against `words.txt`, plus gamer words and our game names; `npm run comments-check`). Stored in `comments/{gameId}/list/{id}`. Leaving a game asks "Was there anything you'd change?" (easy to skip): pick 🐞 Flaw, 🔧 Change or 💡 New game idea, and the answer becomes a comment on that game with its kind. Code **424** in the search box shows every comment, its kind and which game it's from.
- **Search suggestions** drop down under the search bar (arrow keys and Enter work), including 2p Games' mini games.
- **Esc menu** (Tim's later page: "on all games press Esc to see rules and save, quit etc."): Esc in any game opens the hub's menu (`src/hub/escmenu.ts`, hooked in `src/hub/rules.ts`): Keep playing, Rules, Save (lets the game save, then uploads a profile's saves right away), **Game's own menu** (passes the Esc on to the game, for games that had their own Esc pause) and Quit to games. While it's open, `requestAnimationFrame` is held so the game stands still.
- **Music** (Tim's handwritten page, then "play one, then go in a transition to the other, then repeat"): `src/hub/music.ts` plays two tracks that take turns forever, each fading into the next, from `src/hub/music/`. There's one pair for the game picker (real quiet) and one each for the War, Auto clicker, Peace and Party & quick rows (Clicker shares Auto clicker's); a game gets its row's pair (`musicFor`). Adventure, Run & race and Puzzle have none yet. The blend takes half a second. A game with its own music calls `ownMusic(true/false)` (`src/hub/ownmusic.ts`) when that starts and stops, and the row's music fills in the rest of the time (its menus); `NO_MUSIC` games never get any. ⚙️ Settings and the Esc menu turn it off, kept per device (`hub.music`). It stops while the page is hidden. The tracks were made with ElevenLabs.
- **Idle income in every clicker** (Tim): every game in the Clicker row pays a little by itself from the first second, before you buy anything (`BASE_IDLE` in each game's data). It doesn't count toward what you make while the game is closed. In the Auto clicker row, Miners Go's museum visitors always buy a ticket, a farmhand in Bauk, bauk! slowly sells eggs from the chest, and Robopoculeps' shopkeeper pays $1 every 4 seconds. A new clicker game needs idle income too.
- **No cheats in instructions** (same page): help text and the updates list never mention cheats; `scripts/updates.mjs` drops commit subjects about them.
- **Rules (R + U)**: hold R and U together in any game to see its goal, rules and controls (`src/games/rules.ts`, one entry per game; shown by `src/hub/rules.ts`). R + U again, Esc or ✕ closes it. O&D runs in a frame from another site, so it has its own R + U (its phone's Rules tab).
- **Multiplayer: auto-join or lobby** (Tim's setting, chosen before picking a game): ⚙️ **Settings** on the game picker (`src/hub/settings.ts`) picks how multiplayer games start, kept per device (`hub.joinMode`). **Auto-join** (the default) joins the first online game with room, and hosts one when there isn't any (with bots where the game has them); **Lobby** shows the game's own lobby like before. Every game with an online list uses the shared helper in `src/hub/joinmode.ts` (`autoJoinOn()`, `autoJoinOrHost()`), once when the game first opens. Codes, QR links and Party tickets still win. Survivle, Survivle (Long Edition) and Space Defender join by code only (no online list), so they always show their own screen.
- **Your name for all games** (Tim's page: "you can enter a name at the top for all games, that being your name"): the ✏️ **Your name** box at the top of the game picker (`src/hub/name.ts`, kept per device in `hub.name`). Typing in it copies the name into every game's own saved name (`GAME_NAME_KEYS`; add a new game's key there), again each time a game opens, and `playerName()` returns it before the profile's username. A Party name still wins inside a Party.
- **Secret code 32123** (same page: "enter the code 32123 in a place to see how many devices are playing/looking at games"): type 32123 in the search box to see how many devices have games.trom.dev open right now, split into logged in and guests, and how many are in each game. Every open tab checks in to `presence/{deviceId}` every 45 seconds while it's showing (`src/hub/presence.ts`); a device counts if it checked in within 2 minutes. TTL (`expiresAt`) clears them after a day.
- **Messages from the 32123 list** (Tim's later page: "if you click on a player you can send a message that pops up (pauses their game) in big bubble letters and they have 2 min to send a message back"): the 32123 panel lists every device that's on by name (the name box, else the profile's username) and what it's playing. Click one to type a message (120 characters). It lands in `messages/{id}` addressed to that device id; every open tab listens for its own (`src/hub/messages.ts`) and pops it up over everything in big bubble letters, holding the game still like the Esc menu (`holdGame('msg')` in `escmenu.ts`, and `rules.ts` keeps keys from the game). They get 2 minutes to type a message back, which pops up the same way on the sender's screen; ▶ Keep playing closes it early. TTL clears messages after a day.
- **Coin Flip** (`src/games/coin-flip/`): click the coin (or press Space) to flip it; counts heads and tails. Every flip pays a penny, pennies also roll in by themselves, and they buy penny jars (more per second) and polish (more per flip). The bank is saved. **Streaks** (Tim's pick from the hooks list; `streak.ts`, particles in `fx.ts`): the same side 3 times in a row turns the coin to ice (flips pay 3×), 5 sets it on fire (10×), and at 10 the coin turns out to be an egg: a penny chick hatches, stays for good and digs up 2 pennies a second. Special coins flip faster. The lucky magnet (up to 10, +2% each) makes the same side come up more, except with friends, where it's always 50/50. The host sends the streak with each flip, so everyone sees the same coin. Profiles get "Longest streak". The coin is a shiny gold 1964 penny: heads is Tim's photo, tails is drawn to match (`art/`).

## Diamond Mine

From Tim's voice call: a mine with a secret spot where the diamonds never run out; you sell them without seeming suspicious, block miners who come to look and defend yourself from the ones who attack; then the money starts a tiny kingdom (castle, walls and gates, houses, townspeople fleeing from other castles, troops, mine frames, pipes, split pipes, chests, a refinery with up to 10 workers, stores, warriors). Not the same game as **Mine** (`src/games/mine/`). Code in `src/games/diamond-mine/`: prices, buildings and lines in `data.ts`; the mine's map and path finding in `world.ts`; the mine's rules in `sim.ts`; the kingdom's in `kingdom.ts` (no DOM in any of these); drawing in `render.ts`; screens and controls in `index.ts`.

- **Suspicion** (0 to 100) goes up with the square root of how many diamonds you sell at once, less when plain ore is mixed in (up to 70% off) or with a fake mustache. From 20 up, curious miners come: stand in the tunnel, put a wall there, or tell an excuse. From 45 up some attack. 4 who get away with diamonds start a **diamond rush**.
- **Ticket**: $5,000 once, then the lift goes both ways. While you're in the mine, the kingdom keeps working but nobody attacks it.
- **Room** is `4 + ground inside the walls / 3.2`; beds only count inside the walls. Liking (0 to 100 for each person) comes from beds, food, parks, fountains, stores, bonus pay and what you answer.
- **The keep** grows by layers: free townspeople add tiny bits, or you pay. 6, 16, 30 and 50 layers make the next castle.
- **Pipes** send each thing to the nearest place that takes it (ore: chest or refinery; the rest: chest). A split pipe takes turns between its ways out.
- **Refinery**: up to 10 hired workers; their deal on swords and armor is at least 10%, plus 2% for each worker after the first.
- **Losing** a fight costs some money and walls, never the kingdom; townspeople rebuild broken walls. You can't attack other castles; beat one 3 to 5 times and it gives up.
- Saved on this device (`diamond-mine-save-v1`). `npm run diamond-mine-check` plays the mine and a whole kingdom with bots. In dev, or with `?dmtest`, `window.__dm` has `sim()`.

## Squeeze Street

From Tim's voice call: "make a lemonade stand game where you start with a lemonade stand and you have to stand on it to sell lemonade, but then you can get someone to sell it from you for you. Then you can do more, like build a whole factory". 3D. Code in `src/games/squeeze-street/`: prices, places, upgrades and towns in `data.ts`; all the rules in `sim.ts` (no DOM, so it runs headless); people and buildings in `models.ts`; drawing in `render.ts`; synth sounds in `audio.ts`; screens and controls in `index.ts`. Saved on this device (`squeeze-street-save-v1`).

- **The one rule**: a stand or a factory machine only works while somebody stands on its circle: you, then a helper you hire (`works()` in the sim).
- **Building**: stand on a priced circle to pay for it, a part at a time if you like. `BUILDS` says what each one costs and `needs`. A robot player that only follows the yellow arrow launches the rocket after about 20 minutes, so people take longer.
- **Factory**: lemons, Squeezer, Bottler, Packer, crates, truck. The **lemon rocket** at the end opens the next town (4 looks, then around again), where prices are 1.7 times higher and pay is 2.4 times higher.
- **Money by itself**: a tip jar pays a little from the first second, and hired helpers earn 30% of their usual pace while the game is closed (up to 3 hours).
- **Advanced mode**: power cards, and raccoons that take the money next to a stand.
- **Quick to draw**: `merged()` paints colors into the shapes and makes one mesh per moving part, so a full street is about 120 draw calls.
- `npm run squeeze-check` plays two whole towns. In dev, or with `?sqtest`, `window.__sq` has `sim` and `gfx`.

## Shifter

Tim's ask: "you are a character and you have a magic wand that can shift into any animal. And you go see what they can do and you get abilities and sometimes other things will attack. Like if you're a fish, sharks might attack, and you have to use your ability of like swim fast." Code in `src/games/shifter/`: the animals, their abilities, quests and looks in `animals.ts`; the map (420 by 130 blocks) in `world.ts`; all the rules in `sim.ts` (no DOM, so it runs headless); drawing in `draw.ts` (animals) and `render.ts` (everything else); synth sounds and music in `audio.ts`; screens and controls in `index.ts`. Saved on this device (`shifter-save-v1`).

- **Animals**: everything is open from the start except the secret Dragon. Each has a first ability, and a second one that its quest unlocks (that also earns its star). To add one, add a line to `ANIMALS`: abilities are built from kinds (`dash`, `speed`, `leap`, `burst`, `shield`, `hide`, `heal`, `shoot`, `sonar`, `dig`).
- **Hunters**: `foe` says who hunts an animal on land, in water and in the air. One comes every 20 to 35 seconds away from campfires. It gives up when you get far enough, hide, get much bigger than it, or after 17 seconds. "Peaceful" on the title screen turns them off.
- **World**: Frosty Sea, Coral Sea, beach, Home Meadow, Tangle Jungle, Golden Savanna, Cloudtop Mountains, Mixo's Castle, caves and a stormy sky. 12 gems each need a certain kind of animal; the gem book has hints and can point the way.
- **Mixo** opens with 8 gems and fights as a lion, an eagle, a rhino and a dragon. If you're knocked out he keeps the shape you got him to.
- `npm run shifter-check` checks that every gem can be reached, every animal can move and use its abilities, hunters come and can be escaped, and Mixo can be beaten (`-- --map` prints the map). In dev, or with `?shtest`, `window.__sf` has `sim` and `shiftTo(id)`.

## Darkness Rising

Tim's kid's handwritten pages (notes and a map): a 3D open-world hero adventure with four bosses, Zaptrose (desert, south-east), Frostbeak (south-west), Heat Blast (lava, north-west) and Windor (north-east), and a final boss, the Darkness, in the castle in the middle: big, six arms (a sword, an ancient hand and more), dark and medium red with a little purple gloom. You start with nothing and find swords, spears and bats; places to rest; cliffs and mountains; abilities like freezing time; shadows and sun reflections. The map draws ice in the north-east where Windor lives, so Frostbeak got snowy peaks in the south-west and Windor's corner is frozen, windy fields. One page of its own, `public/darkness-rising.html` (three.js 0.150.1 from jsDelivr, everything else inline), shown in a frame by `src/games/darkness-rising/index.ts` like Pet Simulator. Saved on this device at each rest (`darkness-rising-save-v1`).

- **World**: a height map from the drawing (lava pools and a volcano, ice crystals, desert dunes, the western mountain range, the spiral peak, lakes, a sword-shaped lake with a temple, the moated castle) with instanced forests, grass that sways and bends around the hero, real-time shadows, water with sun glints and a day and night cycle.
- **Look**: realistic proportions (about 7.5 heads tall) with bending elbows and knees, a detailed face (eyes, brows, nose, ears) and cloth and leather textures. An original wanderer: spiky black hair, a red headband with two tails, a sand vest (it takes the armor's color) over a crimson shirt, leather bracers, a satchel and a plum half-cape. Tim asked for a well-known Nintendo hero's look; that character isn't ours to copy, so he got his own.
- **Hero**: walk, sprint, climb any steep slope or wall (stamina), glide (the Sailcloth on the old tower), swim. Weapons break; up to 6 carried.
- **Chopping** (Tim's later ask): hitting a leafy, pine or dead tree chops it. Hits needed are `ceil(14 / damage)` for swords (Rusty Sword 4, Knight Blade 2, Dawnblade 1) and 1.5 times that for bats and spears, 10 bare-handed; each chop costs durability. A felled tree tips over and drops 1 or 2 Tree Branches, and leafy trees sometimes apples. Trees grow back when you rest.
- **Apple bag**: picked-up apples go into a bag (up to 30); H (or Eat on phones) eats one for ½ heart.
- **Monster loot**: every monster carries one thing you can see (`rollLoot` in the game: a weapon, armor or a shield, better on big ones and biome weapons now and then) and you get it when it's beaten. Armor (Murk Hide Vest, Brute Plate, Crimson Mail) cuts damage 15% per point; a shield (Pot Lid, Wooden, Iron) blocks a hit from the front while you aren't swinging and loses 1 durability per block. Better armor or a fresher shield replaces yours; a weapon goes in your bag, or on the ground if you carry 6.
- **Powers**: Stillstone (freeze in time, hits store force) from the shrine by the start; each guardian gives one more: Blast Orb, Rime Pillar (ice from water, stone over lava), Lodestone (lift metal crates), Updraft. Each also drops a heart.
- **The Darkness** has 600 health, 20% less for each freed guardian. It kneels every third attack, which is when its core can be hit; Blast Orbs and thrown crates or boulders hurt it any time.
- With the page open alone (not in the hub), `window.__game` has test hooks (`set(x, z)`, `frame(dt)`, `BOSSES`).

## Zero to King

Tim's ask: "you start as a villager in the kingdom, and people throw moldy food at you and other stuff, and you go from being least popular to popular, and when you're popular, you can buy your own kingdom, and upgrade it. And it should be called Zero to King." Code in `src/games/zero-to-king/`: people, shop, kingdoms, costs and the castle questions in `data.ts`; all the rules in `sim.ts` (no DOM, so it runs headless); drawing in `render.ts`; sounds in `audio.ts`; screens, keys and touch in `index.ts`. Saved on this device (`zero-to-king-v1`).

- **Popularity**: each of the 20 villagers has their own opinion of you (-100 to 100, the face over their head). Popularity is the average as a percent, and your number out of 100 comes from it. People below -12 throw moldy food; fans above 45 toss flowers and coins.
- **Village**: favors (chicken, pie, rats, garden, fence, ring), stage shows, bread, fires and bandits. Caught food feeds the pigs for coins. 5 splats and you must wash.
- **Kingdoms**: at 70% (Superstar) the Royal Land Office sells Soggybottom, Sunnyhill and Frostcrown. Each has a castle and 8 plots with 5 levels; no building can be higher than the castle, and castles also need people. Happiness changes income, and below 30% your people throw food at you again.
- **Raids**: the Moldy Army splats buildings, which stop working until cleaned. Caught food flies back at whoever threw it. A level 5 castle can call the Moldy King.
- `npm run zero-check` plays whole games with a bot (`GAMES`, `SKILL`, `KID`), from the first splat to the Moldy King. In dev, or with `?zktest`, `window.__zk` has the running game.

## Pet Simulator

Tim's ask: a game called Pet Simulator where you're a wizard who starts in a house, goes through the Leaf, Ice, Fire, Water and Electric maps to each keystone for its crystal, rescues pets and battles with them, and brings the crystals together to fight the final dark wizard. Later: "your wizard can battle too. You don't get your first pet until you rescue it, and there shouldn't be a boss until you actually touch the keystone ... your wizard, 1 pet, and 1 more pet. And they'll all battle at once, going in a circle in an order. But you have to refill magic by doing things like connecting power, like Among Us tasks." One page of its own, `public/pet-simulator.html` (canvas 2D, no libraries), shown in a frame by `src/games/pet-simulator/index.ts` like Football. Saved on this device (`pet-simulator-v1`).

- **World**: your house (bed heals), Wizard Town (Wand Shop, Armor Shop, Pet Center for healing and items, the Crystal Altar and five portals), the five lands (carved from a seed: a winding path from the portal pad to the keystone, wild pets on the way, two treasure chests and three ⚡ power boxes) and the Dark Tower, which opens above the altar once all five crystals are placed. A land's guardians (Malvor in the Dark Tower) only appear when you touch its keystone.
- **No starter pet**: the wizard goes out alone, and Leafy Woods sends one weak wild pet at a time until you've rescued your first.
- **Battles**: your wizard plus up to 2 pets against up to 3 wild pets, all on the field at once. Each round every fighter takes a turn, fastest first (`runBattle`). Tap an enemy (or ← →) to aim. The wizard's moves are Wand Bonk (free), the equipped wand's two spells and Heal Charm; spells cost magic 🔮 (`S.mp`, up to 10 plus 1 per wizard level). Lose when the whole team is down.
- **Power tasks** (`openTask`): the only way to refill magic. Each ⚡ power box works once per visit: connect the four wires, tap the runes 1 to 10 in order, or hold to charge the crystal and let go in the green.
- **Pets** come in families (Tim: "characters should be in different elements ... one could look about the same but fire"): 11 families (`FAMILIES`), each the same creature in 4 to 7 elements with its own name, colors (`ELOOK`) and moves (`MSET`), 55 pets plus Malvor in all (`SP`). For example the tail fox is Frostail (ice), Blazetail (fire), Stormtail (electric), Tidetail, Leaftail, Startail and Shadetail. A pet's page shows its family, with ??? for ones you haven't met. Each pet has 4 moves learned at levels 1, 3, 6 and 10. Older saves get their pets' new names (`OLD_IDS`). Most moves (`MOVES`) have an effect (`FX`): burn and poison for 3 turns, freeze, stun, shock, soak, curse, shield, power up, heal, drain, recoil, and Big Burst moves that hit huge 2 rounds later.
- **Elements** (`STRONG`, Tim's chart plus water beats fire and astral/dark beat each other): super effective ×1.6, not very effective ×0.7.
- **After a win**: coins and ⭐ battle stars that level up the wizard and the pets still standing, a chance at armor or an item, and a rescue list: commons are often free, the rest cost coins. Coins buy wands, armor (for the whole team), items and pet upgrades (🐾 Pets, up to 8 each).
- With `window.__fast = 1`, battles skip their pauses; `window.__bot` is called whenever it's your turn; `window.__ps` has test hooks (`enterMap`, `startBattle`, `choose`, `openTask`, `give(coins)`).

## Nest Raiders

An egg stealing game first made on its own page (Dec 18) and moved into the hub when Tim asked for every game he makes to be here. You're the blue bird against three computer birds (Easy, Normal, Hard): carry eggs from the middle pile to your nest, raid rival nests, and dash into a carrier to knock its egg loose. Golden eggs are worth 2; first to 8 points wins, or the most after 3 minutes. One page of its own, `public/nest-raiders.html` (canvas 2D, no libraries), shown in a frame by `src/games/nest-raiders/index.ts` like Football. `window.__nr` has test hooks (`start()`, `step(dt)`, `G`).

## Greatest Hits

Tim's ask: "make a high quality game using things from the best games". The best games are the hub's most-played ones (from `gamestats` on Dec 19: Smashtropolis, Tanks, Starpoculeps, Battle, Cookies! Cookies!, War, Zombie Invasion, Hoardfire), so this mixes their best bits into one single-player game. Code in `src/games/greatest-hits/`: upgrades, weapons, enemies, bosses and the shop in `data.ts`; the whole world and its rules in `sim.ts` (no DOM, so it runs headless); drawing on one 2D canvas in `render.ts`; synth sounds in `audio.ts`; screens, the shop, level-ups and keyboard, mouse and two-stick touch controls in `index.ts`.

- **Tanks**: drive a tank (your character's shirt color, your face in the hatch), break crates, rocks and crystals for XP, level up and pick 1 of 3 super upgrades (Multi-shot, Rapid Fire, Big Shells, Fire, Ice, Ricochet, Piercing, Grinder saws from Tanks 2, Armor, Turbo Treads, Magnet, Rail Shot, Treasure Sense).
- **Tanks 2 Never-Ending Destruction**: every shot cracks the ground (`layers.ts`). When the Ground bar is full the whole map breaks and everybody falls to a crazier map below, keeping levels and upgrades: Candy Cave, Jelly Floor, Moon Cellar, Toy Box, Disco Basement, Gold Vault, The Glass Nothing, then around again with two rules at once. The host keeps the depth and cracks per arena and sends them in every snapshot; friends rebuild the map from seed and depth. Check it with `npm run tanks2-check`.
- **Zombie Invasion**: day and night. Each night zombies (walkers, runners, spitters, brutes, boomers) follow the roads to the Power Core in the middle (a flow field in `sim.ts`); they chew through crates and barricades in their way. Shop: auto turrets, barricades, bombs, core repair.
- **Battle**: gold-trimmed chests drop a shotgun, flamethrower, bazooka, laser or minigun with its own ammo; when it runs out you're back to the cannon.
- **Smashtropolis**: every 5th night a giant monster (Rexzilla, Kong Krusher, Inkopus, The Monster King on night 20) stomps through buildings. Knock-outs fill 🦖 Mega Mode: 12 seconds as a giant monster that smashes buildings for gold.
- **War**: knights and archers, and towers that upgrade from crossbow to cannon to rail gun.
- **Cookies! Cookies! / Starpoculeps / Hoardfire**: shoot or tap the Gold Mine; diggers, golden pickaxes and hoard dragons (which also breathe fire on zombies) make gold for you.
- Saved on this device every morning (`greatest-hits-v1`), so Continue and "Try Day N again" start from the last dawn. Profiles get "Games played", "Most nights survived", "Best level", "Zombies knocked out", "Giant monsters beaten" and "Monster King beaten". After night 20 you can keep going in Endless Mode.
- `npm run hits-check` plays whole games with a bot (`GAMES`, `SKILL`, `SHOPS=0` for a bot that never buys) and checks nothing gets stuck, the bosses can be beaten and a save loads back. In dev, or with `?ghtest`, `window.__gh` has `sim()` and `start()`.
## Castle Wars

First called Stack & Siege; Tim renamed it Castle Wars. The id, the `#stack-siege` link, the folder and the save key (`stack-siege-save-v1`) keep the old name so saves, play counts and ratings carry over. Tim's ask: "make a new game where you make a castle big then fight others". Code in `src/games/stack-siege/`: the pieces, the 12 rival kingdoms, land sizes, rewards, the building rules and the bot castle builder in `data.ts`; the battle physics (planck.js boxes, shots, damage by how hard things hit, bombs, the bots' aiming) in `sim.ts` (no DOM, so it runs headless); drawing in `render.ts`; sounds in `audio.ts`; screens, building and aiming in `index.ts`.

- **Build:** your land is a grid (9×7 to start, up to 24×18 with 📏 Bigger land). Pieces stack on the ground or on blocks (wood, stone, iron), and taking one away takes everything on top too and refunds all the gold. You need the 👑 King and one weapon to fight. Catapults unlock after 1 win, iron after 3, fire mortars after 5.
- **Battle:** no clock. Drag anywhere and let go to fire the picked weapon (tap a weapon or press 1-9 to pick). Shots pass through your own castle. Damage comes from how hard things hit, only when they're actually moving into each other, so resting weight never hurts. A weapon lying on its side for 3 seconds breaks. You lose when your king falls or every weapon you have is broken; 🏳️ gives up.
- **Gold:** every battle pays (more for a win, plus a bit per smashed enemy piece). Beating the next kingdom unlocks the one after it. Save: `stack-siege-save-v1`.
- `npm run siege-check` builds every rival castle (budget, one king, legal stacking), checks nothing breaks while the castles settle, and plays bot-vs-bot battles on every kingdom to check each ends with a winner. With `?sstest`, `window.__ss` has test helpers (`gold(n)`, `beat(n)`, `win()`, `go('map')`).

## Arcadia Drift

From the six mash-up ideas Tim approved, then reworked after "make them all different, less time limits": every cabinet in the arcade is a different kind of game, and none has a clock. Code in `src/games/arcadia-drift/`: heroes, enemies, prizes, upgrades and the story in `data.ts`, the arcade and the cave maker in `maps.ts`, the arcade and Blockdeep (top-down moving, fighting, enemy brains, the shop) and the snapshot packing in `sim.ts`, the three other cabinets in `tower.ts`, `snake.ts` and `breaker.ts` (no DOM in any of these, so they run headless), heroes, Tokens and enemies in `art.ts`, the arcade and caves in `render.ts`, the other cabinets in `drawmodes.ts`, chiptune music and sounds in `audio.ts`, the online list in `net.ts` (Firestore `hosts` with `game: 'arcadia-drift'`), screens, touch controls and joining in `index.ts`. Concept art in `img/`.

- **Story**: forgotten games drift to Arcadia, a hidden arcade, and the Glitch is eating them. Tokens, an old cabinet robot, has kept one screen on for thirty years for a kid named Milo who promised to come back. Each of the first three cabinets returns a Memory Shard that shows more of Milo; the fourth is Milo's own unfinished game, where the Glitch Heart is hiding.
- **Hub**: the arcade. Walk up to a cabinet and press Use to jump everyone in, talk to Tokens, spend tickets at the Prize Counter (prizes show up in the arcade), craft team upgrades at the Workbench.
- **Blockdeep Caverns** (top-down digging): a cave made from a seed. Dig ore, find 3 keys, open the gate, beat the Warden. 8 heroes with their own specials.
- **Power cartridges** (`carts.ts`, Tim: "make those a little more advanced ... they should be fun"): 14 of them, for Blockdeep. You pick one of three at the start of a floor and from every chest; they stack, and 6 pairs make a **link** with an extra power. They last until everyone goes home. Alone, the caves wait while you pick; with friends you can't be hurt while picking (and it picks for you after 14 seconds). Hits marked `quiet` (fire, zaps, cubes, blasts) don't set off more cartridges, so nothing loops.
- **Deeper floors**: after a boss, take the portal home or the stairs down. Bosses take turns (`FLOOR_BOSS`): the Cube Warden, the **Prism Queen** (blinks around, paints spirals of light) and **Rust Rex** (charges; he gets dizzy and takes double damage when he hits a wall). Deeper floors add Fuse Bugs, Split Blobs and Mirror Guards (their shield stops hits from the front), golden 👑 elites that drop a chest, and tougher enemies. From floor 2 the team shares 3 lives; running out just sends everyone home with their loot. `prog.deep` keeps the record.
- **Cabinet levels** (`prog.lv`): beating the Tower, the Serpents or Heart Breaker opens the next level. Towers get a twist (ice, moon gravity, wind; the twist is the seed's last two bits so friends build the same tower) and spitters. Serpents get orange hunter worms and more of everything. Heart Breaker gets new walls, bomb and gift bricks, and shards around the Heart. Every level has power pixels (star, freeze, long tail) in Serpents and laser and net prizes in Heart Breaker.
- **Glitch Tower** (side-on jump and climb): a 150-tile tower made from a seed, one-way ledges, double jump, dash, stomping, springs, spikes that only bounce you. Falling drops you to a lower ledge; Use zips you up to the team's highest flag. Reaching Milo's golden cabinet wins the shard.
- **Pixel Serpents** (snakes): everyone steers a serpent; a glitch worm pops when its head bumps into anybody's tail, and bumping a worm only costs half your tail. 3 waves and the Mega Worm, with a short breather between waves.
- **Heart Breaker** (brick breaker, the finale): a paddle and a ball each, drawn like Milo's notebook. Lost balls come back, sparks only stun your paddle for a moment, Special makes a fireball.
- **Multiplayer**: up to 8. Auto-join or Lobby mode like the other games, the Join online list, and 📱 Invite QR (`games.trom.dev/?arcadia=CODE#arcadia-drift`). The host runs the game; friends predict their own walking, climbing and paddle.
- Progress is saved on the host's device (`arcadia-drift-save-v1`). `npm run arcadia-check` checks 300 caves and 200 towers can be finished, every cabinet runs with 8 players, the serpent waves and the Heart can be beaten, and snapshots stay small. In dev, or with `?adtest`, `window.__ad` has test helpers (`__ad.go('tower')`).

## Plaque Invader

Tim's ask: "one person is a toothbrush brushing someone's tooth, and the other people are plaque trying to break the teeth and give it cavities. The toothbrush has to try to click on the right spots on plaque to damage them. Once they die, they respawn after 10 seconds. And if a part of the tooth gets brushed, it has a shield making it so it takes 90% less damage for 10 seconds." Code in `src/games/plaque-invader/`: the rules and both kinds of bots in `sim.ts` (no DOM), screens, links, input and drawing in `index.ts`. `npm run plaque-check` plays bot against bot to check the balance.

- **Toothbrush**: every plaque has 3 glowing weak spots that move every 2.4 seconds. A click on one takes 1 of its 3 hearts; at 0 it's scrubbed off and respawns at an edge 10 seconds later. Holding and moving over one of the tooth's 8 parts fills a ring; when it's full, that part gets a 10 second shield (90% less damage).
- **Plaque**: chews the part it sits on (7 damage a second with 3 plaque; more plaque each chew less, so 3 to 6 is still fair). A part at 0 is a cavity. 4 cavities and the plaque win; the toothbrush wins if the tooth lasts 2½ minutes. Space or Shift dashes (every 4 seconds).
- **Playing**: solo against bots on either side (Easy, Normal, Hard set the bot toothbrush's skill), or host a room (PeerJS prefix `trom-plaque-`, code or QR link `?pi=CODE`). The host picks the toothbrush (or a bot) in the lobby; bots fill the plaque team up to 3. Friends who join mid-round take over a plaque bot. There's no online list, so it always shows its own menu. Party wired.
- A friend's toothbrush checks clicks against the plaque where it sees them and tells the host which spot it hit, so moving plaque isn't missed because of lag.
- Profiles get "Games played", "Wins as toothbrush" and "Wins as plaque".

## Emberwake

From Tim's game-ideas page ("a tiny bit of every game ... adventure, peace, war, party ... 8-player ... QR code or internet to connect if you're on lobby setting, or just auto join"), idea 1: "The sun is a dragon, and she is dying." Tim's later ask: "make the new games all different ... funner, less time limits", so Emberwake became a painting adventure with no clock. Code in `src/games/emberwake/`: the eight roles, the Legion, the quests, the story slides and the talking in `data.ts`; the light map (how much color each spot has, painted the same way on every device) in `light.ts`; the ground, the solid things, where everything is (78 Ember Lamps on a loose grid, 9 Gloom Hearts) and how a Lightbearer moves (walk, sprint, climb, glide, swim, updrafts) in `world.ts`; the host (painting, lamps, Gloom Hearts, shadows, shrines, the Umbral King) in `sim.ts` (no DOM, so `Host` runs headless); models in `models.ts` (people come from Zombie Invasion's `models.ts`); drawing in `render.ts`; links and the online list in `net.ts` (Firestore `hosts` with `game: 'emberwake'`, PeerJS prefix `trom-emberwake-`); sounds in `audio.ts`; screens, the HUD and controls in `index.ts`. The story pictures are the idea page's concept art (`img/e1-e4.jpg`).

- **The grey**: the whole world starts grey except Emberhollow. `render.ts` copies the light map into a 128×128 texture, and every world material (patched copies, so shared materials elsewhere don't change) shows grey where it's dark and full color where it's lit. People, shadows, fire and the sky keep their colors.
- **Painting**: every lantern paints a soft circle as you walk (wider while gliding). Lighting an **Ember Lamp** (E) floods 32 m with color; smashing a **Gloom Heart** floods 36 m; a shrine 44 m. Nothing can be lit within 30 m of a standing Gloom Heart (a faint purple dome), and the crater's mist blocks it until the shrines are lit. The host sends each paint as 4 numbers and friends replay them, so everyone's map matches; someone joining gets the whole map at once. The 🎨 % at the top counts land cells with color.
- **Shadows** only appear in the grey, and burn in bright color or near anyone's lantern. Gloom Hearts keep sending a few out while someone is near.
- **Story**: an intro (4 painted slides) the first time. Quests: talk to Elder Maren (she lights everyone's lantern), light 3 lamps, smash a Gloom Heart, light the three **Ember Shrines** (each guarded by its own Gloom Heart), then go into **Solenne's Crater** and break the Umbral King's 4 **Moon Chains** for the ending. After that: paint the whole world.
- **No time limits**: no day clock, no night siege, no timed race. Downed players are back up at the nearest lit lamp after 4 seconds (or right away with a friend's help).
- **Roles**: Knight, Ranger, Mage, Bard, Tinker, Monk, Druid, Beastkin, each with a basic attack and a special (Q / right-click). XP from lamps, hearts, shrines and shadows; levels add health and damage. Role, level and XP are saved on this device (`emberwake-v1`). The host's world, color and all, is saved too (`emberwake-world-v2`, about 22 KB); ☰ can start over.
- **Multiplayer** (Tim's ⚙️ Settings rule): auto-join the first online world with room, or host one; **Lobby** mode shows a lobby with the online list and room codes. 📱 Invite shows a QR code (`games.trom.dev/?emberwake=CODE#emberwake`). Party tickets work (`PARTY_WIRED`). Shift+click hosts. Up to 8 players; the Legion grows with the team.
- Profiles get "Best level", "Lamps lit", "Gloom Hearts smashed", "Shrines lit", "Most color" and "Story finished".
- **Deeper** (Tim: "make those a little more advanced ... they should be fun"): `skills.ts` has the **Flame Tree** (a spark per level, 12 talents, two paths per role that change its special) and the beasts' gifts, turned into movement numbers by `movesFor`. `cleanTree` makes any saved or sent tree legal for its level, so old saves just get their sparks. **Dragonfire** (R) fills from painting and fighting. New shadows (hounds, moths, menders) and special ones (`ELITES`) come in as the quests go on. Three **great beasts** (`BEASTS`, `LAIRS`) each have their own fight in `beastTick` and give everyone a lasting gift. One **thing to find** at a time (star, lost light, wind rings) waits in the world with no timer. The King gets two more attacks as chains break. **New Dawn** (`dawn`) restarts the story stronger. The world save only gained optional fields (`beasts`, `gifts`, `dawn`).
- `npm run emberwake-check` plays the whole story headless with two pretend players (painting, lamps, a smothered lamp, Gloom Hearts, the shrines, the King, the ending), checks a friend's light map matches the host's, that a saved world loads back the same, all 16 role paths, each beast's fight, each thing to find (it really glides the rings) and New Dawn. In dev, `window.__ew` has test helpers (`tp(x, z)`, `host()`, `look(yaw, pitch)`).

## P.C. (Popcorn)

From Tim's handwritten page ("make a game called P.C. (pop corn) where you are a kernel with one ability: shield, throw, and heal ... 2 hearts ... 4 stages butter, salt, fire, microwave (easy, hard, super hard, nightmare) ... once 1 min is past the butter melts sending dense waves of projectiles") and his next message ("the butter is in the middle of a pan, shooting projectiles everywhere on the pan, and you play with real people too that will join, or you can also play with bots to fill in"). Code in `src/games/popcorn/`: the rules, the stages and the bots in `sim.ts` (no DOM, so `Host` runs headless), links and the online list in `net.ts` (Firestore `hosts` with `game: 'popcorn'`, PeerJS prefix `trom-popcorn-`), screens, drawing and controls in `index.ts`.

- **The pan**: round, with the stage's thing in the middle (a stick of butter, a salt shaker, a flame, a microwave's magnetron) shooting outward everywhere. Some shots come in from the rim, Fire has warning-striped jets across the pan, and Microwave has rings with 2 or 3 gaps and spirals.
- **Everyone on one pan**: the host runs it; up to 8 kernels. Bots fill up to the host's bot setting (☰, 3 by default). If anyone is unpopped when the meltdown ends, the pan moves on to the next stage (Butter → Salt → Fire → Microwave → Butter); if everyone pops, the stage starts over. Popped kernels, and people who join mid-round, watch until the next round. The host can start over on any stage in ☰.
- **Powers** (pick on the start screen or in ☰, Space to use, 5 second cool down): **Shield** blocks everything for 2 seconds. **Throw** grabs the closest projectile and Space again throws it toward the mouse (or the way you're moving on phones); it knocks out projectiles in its way, and hitting the middle stuns it for 3 seconds. **Heal** eats every projectile within reach and heals ½ heart.
- **Hearts**: 2. Each hit takes 1 heart; at 0 the kernel pops into popcorn.
- **Stages**: Butter (Easy, 1:00), Salt (Hard, 1:30), Fire (Super Hard, 2:00), Microwave (Nightmare, 2:30). Then the **meltdown**: 15 seconds of dense rings, alternately out of the middle and in from the rim, each with one gap that moves a little each time.
- **Bots** look 0.8 seconds ahead (13 ways to move) and head for the gap of a ring or meltdown wave before it gets to them. They use their power when they can't get out of the way.
- **Multiplayer**: auto-join or Lobby mode like the other games, 📱 Invite QR code (`games.trom.dev/?popcorn=CODE#popcorn`), Party tickets (`PARTY_WIRED`), Shift+click hosts. Friends move their own kernel and send where it is; the host decides hits.
- Profiles get "Stages cleared", "Best stage cleared", "Times popped" and "Rounds played". `npm run popcorn-check` plays bots-only rounds on every stage headless. In dev, `window.__pc` has test helpers.

## Mine

From Tim's handwritten page. Code in `src/games/mine/`: blocks, ores, the shop and round timing in `data.ts`, the block worlds (the 300 × 300 × 100 arena made from a seed one 16 × 16 column at a time, the lobby, the knocked-out room), walking and pointing at blocks in `world.ts`, the rounds, fighting, TNT, arrows, the shrinking border, the remote and the bots in `sim.ts` (no DOM, so `Host` runs headless), block textures, block drawing and the TV in `render.ts`, models (held items, soda, chips, remote, vending machine, computer, TV, couch) in `models.ts`, links and the online list in `net.ts` (Firestore `hosts` with `game: 'mine'`, PeerJS prefix `trom-mine-`), sounds (sipping, slurping, crunching) in `audio.ts`, screens and controls in `index.ts`.

- **Lobby**: 3 portal pads. Standing on one starts a 10 second countdown; the round starts with everyone on the pad, and bots fill up to the host's bot setting (☰, 4 by default). Stepping onto a pad whose round is still going takes you to its room to watch.
- **The map**: 300 × 300 blocks, 100 high: grass, dirt and stone with caves, trees, and ore veins (coal, copper, iron, gold, ruby, diamond; the best ones deepest). Everyone builds the same map from the round's seed; only dug and placed blocks go over the network.
- **Shop** (B): sell ore for coins; buy pickaxes (faster, and needed for harder ore), swords, a bow and arrows, armor, TNT, blocks and food. Knocking someone out gives you their ore and half their coins.
- **Shrinking**: the border (red wall, hurts outside it) shrinks 25 blocks every 5 minutes, and right away once only 2 are left.
- **Knocked out**: you go to a room with a vending machine (fake coin, never runs out: soda with 30 sips and a sipping / slurping sound, or chips with 15 in the bag, a crunch, and crumbs that land on the edges of your screen), a computer (who's left, back to the lobby) and a TV showing the round. Click the remote to pick it up and move the TV view (arrows, Q / E, + / -); Shift steals it, and the person who had it isn't told who.
- **Multiplayer**: auto-join or Lobby mode like the other games, 📱 Invite QR code (`games.trom.dev/?mine=CODE#mine`), Party tickets, Shift+click hosts. Up to 12 people.
- `npm run mine-check` plays bots-only rounds headless and checks each one starts, ends with a winner and goes back to the lobby. In dev, `window.__mine` has test helpers.

## Miners Go

From Tim's handwritten page. Code in `src/games/miners-go/`: every number (ores, stations, TNT, upgrades, mines, museum, the goal) in `data.ts`, the game, drawing and screens in `index.ts`. Single player, saved on this device (`miners-go-v1`, synced to profiles like every save).

- **TNT**: the TNT Maker makes 1 TNT every 4 seconds (up to its storage). Tap a crack in the mine wall to place TNT; you then hold its **string**, which trails behind you. More TNT can go on the same string. Walk to the **STARTER** and the string catches fire; the fire runs back along the path you walked and each TNT explodes when it gets there. Standing too close knocks you over.
- **Ores**: stone, iron, copper, gold, diamond, ruby, topaz, uranium (each worth more than the last). You only find an ore after buying its **processing line** (until then it comes out as stone). Lines are bought in order.
- **Lines**: put rocks in their own line's hopper; they ride the belt through the machines and land in the crate. Every line starts with a crusher; upgrades add a washer, smelter (gem cutter for gems), refiner and, last, a **polisher**. Raw rocks sell too, but processed ore is worth more.
- **Museum**: 10 polished ores of one kind, or 1 polished of each kind (rainbow statue), build a statue. A visitor comes every 2 seconds and pays for every statue. Better ores make better statues (Tim's second page): a statue pays $10 × its ore's raw price (stone $10, uranium $30,000), a rainbow statue pays for all 8 ores, all times the mine bonus where it was built. Polished ores aren't sold while "keep for the museum" is on.
- **Helper TNT** (Tim's second page): the first helper brings a **tiny TNT maker** (15 mini TNT a minute, +5 for every other helper, holds 10). When there are no rocks to carry, helpers grab mini TNT, place it on a free crack (not one right next to you), light it and run. Their TNT is one kind below yours, and a mini blast gives 2 rocks fewer than that kind. **Helper TNT** in the Gear tab upgrades all helpers' TNT one kind at a time (not yours), so it can end up better than yours.
- **Shop**: better TNT (more rocks a blast), faster TNT maker, TNT storage, backpack, boots, helper miners (blast mini TNT and carry rocks to the right line), helper TNT, and 20 **mines**, each making every ore worth 100,000× more.
- **Goal**: a 1 with 100 zeros (a googol) of money. The bar under the money counts the zeros.
- Testing on a computer: `npm run dev`, then `window.__mg` in the console is the game state (only in dev).

## Build Royale

Tim's ask: "make a game on games.trom.dev like battle all the guns and weapons but you can't build like in Fortnite and make it so you can click on the keyboard slot you want to switch to, for example 1 2 3 4 and 5." A battle royale on one big island with no building at all; the island, names, characters and weapons are our own. Code in `src/games/build-royale/`: the island (height map, ten named places, houses, trees, chests, loot spots) and moving, surfing, falling and floating in `world.ts`; weapons, slots, loot, the tsunami, rounds and bots in `sim.ts` (no DOM in either, so `Host` runs headless); models in `models.ts` (people come from Zombie Invasion's `models.ts`, made short and round); drawing in `render.ts`; links and the online list in `net.ts` (Firestore `hosts` with `game: 'build-royale'`, PeerJS prefix `trom-royale-`); sounds in `audio.ts`; screens, the map and controls in `index.ts`.

- **A round** (about 3 to 6 minutes): everyone starts **surfing** (Tim's ask, instead of the first version's flying whale). A and D slide along the wave, Space hops, and after 9 seconds the **huge wave** jumps up and throws everyone into the air at once. You float down slowly under a **parachute** you can steer to anywhere on the island, and Space lets go of it to **drop**, then opens it again (it opens by itself near the ground). `Surf`, `surfAt` and `waveY` in `world.ts` say where the wave is, for the host and every screen.
- **The tsunami** (instead of a storm): a curling wall of water slowly comes in from every side, with the flood behind it. Five dry circles (`RINGS`), each inside the last, with only short rests between. Last one standing wins, then the next round starts by itself.
- **Five slots**: 1 to 5 (number row or number pad), the mouse wheel, Q, or a click or tap on the slot. The mouse is locked while you play, so **Tab** lets go of it to click slots; dragging one onto another swaps them.
- **Weapons** (`WEAPONS`): 18 to find (sword, Bonk Hammer, pistol, Thunder Revolver, Buzz Blaster, Rumble Rifle, Triple Tapper, two shotguns, Scout Rifle, Eagle Sniper, Mega Minigun, crossbow, flamethrower, laser, freeze ray, Bounce Launcher, Rocket Launcher), plus Boom Bombs, Shield Juice and Med Kits. Five rarities: each step up is 7% more damage and a 7% quicker reload. Guns have a magazine and reload from one shared 📦 ammo pool, like Battle's.
- **Shields** soak up damage before health, except from the tsunami. Head hits do more.
- **Balloon crates** with top loot float into the next circle as circles 2 to 4 begin.
- **Bots** fill up to 24 (the host picks 2 to 32, and Easy, Normal or Tough, in ☰). They only pick close fights at first, so the start is for looting.
- **Multiplayer** (Tim's ⚙️ Settings rule): auto-join, or a lobby in Lobby mode; up to 12 people. Someone who joins mid-round takes over a bot. 📱 Invite shows a QR code (`games.trom.dev/?royale=CODE#build-royale`). Party tickets work.
- The island never changes, so nothing about it goes over the network. It's drawn in merged 54 m chunks, and loot and people are only drawn when they're near.
- Profiles get "Wins", "Knockouts", "Rounds played" and "Most knockouts in a round".
- `npm run royale-check` checks every place has loot, plays bots-only rounds to a winner, and tests the slots, reloading, healing and dropping. In dev, or with `?ritest`, `window.__ri` has test helpers.

## Battle

From Tim's handwritten page: "make a new game called Battle where you have 20 maps and you join a player to fight. You have nothing but you can pick up items (on the ground or in scattered chests) like sword, bazooka, flamethrower, crossbow etc. For gun types you pick up ammo (all the same): 1 ammo could be 6 shots for bazooka/rocket launcher but 60 shots for gun." Code in `src/games/battle/`: the 20 maps (boxes you can't walk through but can stand on, chests, loot spots, spawns, lava and water) and moving around in them in `maps.ts`, the weapons, ammo, loot, chests, rounds, the storm and the bots in `sim.ts` (no DOM, so `Host` runs headless), weapon, chest and map models in `models.ts` (people come from Zombie Invasion's `models.ts`), drawing in `render.ts`, links and the online list in `net.ts` (Firestore `hosts` with `game: 'battle'`, PeerJS prefix `trom-battle-`), sounds in `audio.ts`, screens and controls in `index.ts`.

- **Rounds**: everyone starts on a new map with **nothing** (fists). Last one standing wins, then the next map (random, or the host picks it in ☰). After 75 seconds a 🌪️ **storm** ring closes in over 100 seconds, so every round ends. Knocked out: everything you had drops, and you watch someone else until the next round. People who join late watch until the next round.
- **Loot**: walk over things to pick them up (5 weapon slots). **Chests** (E, or ✋ on phones) pop out a better weapon, ammo and sometimes a med kit. With full hands, E swaps the weapon you're holding for the one at your feet; G drops it.
- **Weapons**: Sword, Battle Axe, Pistol, Gun, Shotgun, Sniper, Crossbow, Flamethrower, Bazooka, Rocket Launcher.
- **Ammo is one pool** counted in boxes (📦, up to 5). One box is 600 units and a shot costs 600 ÷ (shots a box): 6 for the Bazooka and Rocket Launcher, 10 Sniper, 12 Shotgun, 20 Crossbow, 40 Pistol, 60 Gun, 120 Flamethrower puffs. Picking up a weapon you already have gives half a box.
- **The 20 maps**: Meadow, Desert Ruins, Snowy Peaks, Lava Lands (lava hurts), City Block, Castle Courtyard, Jungle, Beach, Moon Base (low gravity), Candy Land, Pirate Cove, Farm, Frozen Lake, Neon Arena, Pyramid, Swamp (water slows you), Junkyard, Sky Islands (fall off and you're out), Maze and Mushroom Forest. Each is built from its number with a fixed seed, so only the number goes over the network.
- **Bots** fill up to 6 fighters (the host can change it in ☰, 0 to 11). They go for weapons, ammo and chests, fight whoever they see or whoever hits them, strafe, and run from the storm.
- **Multiplayer** (Tim's ⚙️ Settings rule): auto-join the first online battle with room, or host one; **Lobby** mode shows a lobby. 📱 Invite shows a QR code (`games.trom.dev/?battle=CODE#battle`). Party tickets work (`PARTY_WIRED`). Shift+click hosts. Up to 12 people.
- Profiles get "Wins", "Knockouts", "Rounds played" and "Most knockouts in a round".
- **MEGA BATTLE** (on with Advanced, or its button; `Host.mega`, the same for everyone in the game): you skydive in and steer while you fall, 🪝 (R) shoots a grapple at whatever you look at and pulls you there, and hitting people fills a meter that calls a 🤖 giant robot (X, `robot.ts` has its model): 450 health of its own, two machine guns, a volley of rockets, 25 seconds. The driver is safe until it breaks. Bots call them too, two at most at a time.
- `npm run battle-check` plays a bots-only round on every map headless and checks each one ends with a winner.

## Eight Crowns

From Tim's message ("6 mash-up game ideas, 8-player, ... adventure, peace, war and party"), the Eight Crowns idea. Code in `src/games/eight-crowns/`: the land (`heightAt`, the town wall and gates, plots, shards, trees and rocks, walking and the gate paths) in `world.ts`, the chapters, Old Maren's lines, council decrees and the cutscenes in `story.ts`, the rules (heirs, monsters, waves, building, feasts, votes, the boss) in `sim.ts` (no DOM, so `Host` runs headless: `npm run crowns-check` plays the whole story to both endings), the 3D models in `models.ts` (people reuse Zombie Invasion's), drawing in `render.ts`, links and the online list in `net.ts` (Firestore `hosts` with `game: 'eight-crowns'`, PeerJS prefix `trom-eight-crowns-`), sounds and music in `audio.ts`, screens and controls in `index.ts`. The cutscene pictures in `art/` are the idea page's concept art.

- **The story**: the Crown of Aldermere broke into 8 pieces. Each player is one of the 8 royal heirs (Aric the knight, Lyra the frost mage, Finn the ranger, Pip the healer and youngest, Tobin the rogue, Seren the bard, Bram the builder who gathers twice as fast, Mira the wolf tamer), each with their own attack and special (Q). The Hollow King is Prince Cael, the oldest, who put on the cursed crown to save the others; Old Maren tells his story a bit at a time, and he still holds the toy wooden sword he carved for Pip.
- **Chapters** (14, then endless seasons): find shards (beams of light, each guarded by a Thornling camp) → a **peace season** (gather wood, stone and gold, build on your 3 plots: cottage, bakery, windmill, market, barracks, tower, forge, griffin roost) → a **war season** (waves of Thornlings, archers and iron golems march through the gates at the crown altar; towers and barracks soldiers help) → a **feast** (Crown Catch or King of the Hill, with 3 villager guests) → a **council vote** (decrees that change the rules) → more shards, another peace and a harder war with the Thorn Knight → the march on the Keep → the **Hollow King** fight. At low health his helmet falls away, and everyone votes: **defeat him** or **give up the crown pieces to heal him**. Each choice has its own ending, then the kingdom keeps going with endless seasons.
- **Top-down dungeon crawler** (Tim: "make the new games all different, and funner, less time limits"): the camera looks down from above like a dungeon crawler, so it plays differently from the other new 3D adventures. W is always up the screen, the heir faces the mouse (the ground ring), click attacks toward it, and Space is a **dodge roll** (nothing can hurt you mid-roll). The mouse wheel zooms. Trees between the camera and you lose their leaves for a moment. Phones: the stick moves, ⚔️ auto-aims at the closest enemy, 🌀 rolls, drag up and down on the right to zoom.
- **Loot** (`loot.ts`): enemies drop treasure chests (golems, the Thorn Knight and cleared shard camps drop the good ones, feast winners get a prize). Walking over one gives a **weapon** (more damage), **armor** (more health, less damage taken) or **charm** (faster special), Common, Rare, Unique or Legendary, with a power that grows with your level and the shards found. A better piece is worn right away. Your gear is saved with your heir and shown under your health.
- **A deeper kingdom** (Tim: "make those a little more advanced ... they should be fun"), data in `kingdom.ts`:
  - **Upgrades**: use a finished building in a peace season to improve it (`Kingdom.lv` per plot: 0, 1, then 2 or 3 for its two **crests**, picked once). Every building has its own pair in `GROW`. Old saves without `lv` load as level 0.
  - **War table**: before each wave the scouts show what is coming and from which gate (`LANES`: north, east, west), and gold buys up to three **orders** (`ORDERS`: cauldrons, mercenaries, caltrops, a bounty and more) that last until the war ends.
  - **New enemies**: battering rams that break buildings (stand by one and use it to fix it), war drummers that speed up everyone near them, fog wraiths that blink past the walls, and two warlords, the **Briar Witch** and the **Iron Colossus**.
  - **Crown Powers** (R or 👑): each heir's own shard unlocks a big power (`POWERS`), charged by fighting.
  - **Legendary loot**: a fourth rarity with an effect of its own (`LEGENDS` in `loot.ts`; its number is saved with the gear as `fx`).
  - **Omens**: each endless season's war has one of five twists (`OMENS`).
- **No clocks**: peace seasons last until someone rings the 🔔 **war bell** by the altar (once the season's buildings are built), every war wave waits for the bell, feasts are first to 15 gems or 30 ring points, and council votes end when every heir has voted (the host can count early).
- **Griffins**: once a roost is built, press G (or 🦅) to fly.
- **Saving**: your heir, level and XP on this device (`eight-crowns-me`); the host's kingdom (buildings, shards, chapter, decrees) in `eight-crowns-v1`, every 10 seconds and on Save. The host can restart the story from the ☰ menu.
- **Multiplayer** (Tim's ⚙️ Settings rule): auto-join the first online kingdom with room, or host one; **Lobby** mode shows the heir picker. 📱 Invite shows a QR code (`games.trom.dev/?crowns=CODE#eight-crowns`). Party tickets work (`PARTY_WIRED`). Shift+click hosts. Up to 8 players; two people can pick the same heir.
- Controls: WASD move (W is always up the screen), the mouse aims, click or F attack, Q or right-click special, Space roll, Shift run, E gather, build (on your plots), talk or ring the bell, G griffin, Tab story log, 1/2 vote, Enter next line, mouse wheel zoom. Phones: stick on the left, ⚔️ auto-aims, 🌀 rolls, drag on the right to zoom.
- Profiles get "Shards found", "Buildings built", "Wars won", "Feasts won", "Enemies defeated", "Highest level" and which ending you reached.

## Tidebound

One of the six mash-up ideas Tim approved ("Start building all of them. Make them really good"). Code in `src/games/tidebound/`: the sea, islands, temple and ship deck layout in `world.ts`, story, quests, fish, upgrades and enemy numbers in `data.ts`, the host-authoritative rules (ship sailing, cannons, leaks, ghost ships, crabs, eels, the barrel race, the Drowned Lantern boss) in `sim.ts` (no DOM, so `Host` runs headless: `npm run tidebound-check` plays the whole voyage with bots), 3D models in `models.ts`, drawing (toon water and sky shaders, day and night, storm and fog) in `render.ts`, sounds and the shanty in `audio.ts`, links and the online list in `net.ts` (Firestore `hosts` with `game: 'tidebound'`, PeerJS prefix `trom-tidebound-`), screens and controls in `index.ts`. Story pictures are `public/tidebound/t1-t4.jpg` (the concept art).

- **What makes it different** (Tim: "make the new games all different ... and funner, less time limits"): Tidebound is a **treasure-hunting sandbox** with no locked path. `DIG_SPOTS` in `world.ts` are flat spots on Haven Rock and Coral Reach. A **treasure map** marks one with a ❌ and a golden beam; Bram gives the first, Wren and Coralie sell them (40 coins), chests, sunk ghost ships and the Drowned Lantern drop them, and every third treasure has another map (the crew carries up to 3). Hold E on the ❌ to dig (everyone digging adds up; the ⛏️ Golden shovel upgrade digs faster). Each chest has coins and one of `TREASURES` in `data.ts`: 7 sails and 7 flags that paint the Second Chance (🎒 → Paint the ship) and 8 keepsakes for the Treasure Log. The save keeps `maps`, `owned`, `paint` and `dug`.
- **Legends** (any order): the Ring Door and Pearl of Courage in the Sunken Temple, the Barrel Race for the Pearl of Joy, three ghost ships in the Grey Shallows for the Pearl of Sorrow, and the **Drowned Lantern** in the southern storm. The storm no longer pushes you back: she can be fought any time (and again a minute after she sinks), with 1.6x health and 0.2x less per pearl. The ending story plays the first time.
- **A deeper voyage** (Tim: "make those a little more advanced ... they should be fun"), data in `voyage.ts`:
  - **Sea monsters** (`BEASTS`), each in its own corner of the open sea and each a different ship fight: **Thunderfin** (a shark that charges in a line and is dizzy when she misses), **Old Barnacle** (a turtle with an armored face: shoot the crystals behind him) and **The Maw** (a whirlpool that pulls you in, with an eye that opens and shuts). Each guards a pearl and a relic. The check script beats all three with one sailor on autopilot.
  - **All seven pearls**: the monsters have Hope, Wisdom and Wonder, and Bram gives the Pearl of Home to a Captain. Bringing seven to Haven Rock raises the lighthouse and plays the real ending (`STORIES.home`).
  - **Relics** (`RELICS`): the keepsakes from the Treasure Log now have a power each. How many hang on the mast depends on your **captain rank** (`RANKS`), which grows with renown.
  - **Bounties** (`newJob`): three small jobs at a time, eight kinds, no clocks, paid the moment they are done. 📌 or L opens the captain's log.
  - **Shot**: chain (slows) and fire (burns) join round shot as you rank up (1/2/3). At the wheel, the crew aims the broadside at the nearest enemy on that side.
  - **On the way**: crates, map bottles and wind streams float ahead of a moving ship, and ghost galleons and fire ships join the roaming ghosts.
  - Voyages saved before this load as before and start with renown for the legends they finished.
- **Fewer time limits**: no air timer underwater (the bubble helmet never runs out), a 3 second knockout instead of 5, and 90 seconds instead of 45 for the rest of the racers after the first finishes.
- **Story**: the Great Lighthouse sank in a storm and became the **Drowned Lantern**, a ghost leviathan pulling islands under. The sad part: the leviathan is **Marisol**, Bram's daughter, who kept the light burning through the storm.
- **Peace**: fish (F, timing minigame, rare fish), sell fish and buy upgrades (hull, sails, cannons, cutlass, golden shovel), turtle Shellby gives hints.
- **War**: 4 cannons (port and starboard, aim with the mouse), broadside from the wheel, ghost ships roam once you have the Pearl of Sorrow. Hits make leaks: hold E to fix them. If the ship sinks you start again at the last dock and lose 15% of your coins.
- **Party**: the Raft Market Festival barrel race around 10 gates with floating logs and NPC racers.
- **Crew**: up to 8. Stations: the wheel (W/S sails, A/D steer), 4 cannons, the crow's nest. Saves on this device (`tidebound-v1`).
- **Multiplayer**: auto-join or host (Tim's ⚙️ Settings rule), Shift+click to host, 📱 Invite QR (`games.trom.dev/?tide=CODE#tidebound`), party tickets (`PARTY_WIRED`).

## Lifetime

Tim's life sim, one page of its own: `public/lifetime.html`, framed by `src/games/lifetime/index.ts`. You're a ghost watching over one guy.

- **He starts to notice** (Tim's pick from the hooks list): ghost tricks under the house (flicker the lights, slide a cup, creak the door, TV, piano, float a snack, tuck him in, wave) fill `S.gh.n` from 0 to 100. The same trick again counts less, and so does every trick later in the same day, so it takes about a week of his life. Steps (`STAGES`): the wind, suspicious, knows you're real (he asks questions, you blink once for yes or twice for no), friends (he names you and puts out a cup), and then one day he waves back. The more he notices, the less see-through you are. Little kids see you right away. When a kid takes over the house, they know you a bit already, and their parent floats next to you.

## Zombie Invasion

From Tim's message. Code in `src/games/zombie-invasion/`: the map's shape (`floorAt`) in `map.ts`, the rules, waves, zombies, turrets, bombs, barricades and upgrades in `sim.ts` (no DOM, so `Host` runs headless), the 3D models (people from My Character with real proportions, zombies, weapons, the map) in `models.ts`, drawing in `render.ts`, links and the online list in `net.ts` (Firestore `hosts` with `game: 'zombie-invasion'`, PeerJS prefix `trom-zombie-invasion-`), sounds in `audio.ts`, screens and controls in `index.ts`.

- **The map**: a concrete platform at night. In the **top left corner** a ramp goes **down** into a lowered area, and a second ramp goes **up**, higher than the main floor, to a tall platform with railings. Zombies walk up **ramps** on the south, east and north edges (they find their way down and up the corner ramps too).
- **Waves**: 6 zombies, then 4 more each wave. Every **2 waves** they get tougher (+22% health, +10% damage, a bit more money). **Walkers**, **Runners** (wave 3+, fast, red eyes), **Brutes** (wave 4+, big and tough) and a **Giant** every 5th wave. 15 seconds before the first wave, 20 between (the host can press Start now). Clearing a wave gives $25 × the wave and full health. If everyone is knocked out at once, it starts over (you come back 6 seconds after a knockout).
- **MONSTER MODE** (on with Advanced, or its button; `Host.monster`, the same for everyone in the game): 🚙 (T) calls a **monster truck** when its fuel is full (it starts full, refills by itself and with every knockout). `truck.ts` has the driving and the model. It hits harder the faster it goes, takes the damage for you (500 health), lasts 25 seconds and ends with a bang. On waves 3, 7, 11… the **Colossus** comes, as tall as a house: a red circle shows where its fists will land, so run.
- **The cure** (`helpers.ts`, Tim's pick from the hooks list): once a wave each player can cure the zombie in front of them (G, or 💉). It turns back into a person who stays until the game starts over: Grandma (bat), Chef (healing pizza), Builder (repairs, a free barricade each wave), Farmer (slowing tomatoes), Pop Star (zombies dance), Soccer Kid (the first Runner), Strong One (Giants) and Scientist (one more cure each wave). Up to 12 helpers, after that a cure levels one up. Zombies leave them alone. `npm run zombie-cure-check` plays it headless.
- **Money**: $10 a Walker, $15 a Runner, $40 a Brute, $300 a Giant. **Turrets** earn their owner **half** (Tim's rule).
- **Put down** (keys 3, 4, 5, or the shop): 🔫 **Auto Turret** $400 (shoots the closest zombie within 18 m; zombies go after turrets too), 🧱 **Barricade** $250 (700 health, blocks zombies so they have to break it), 💣 **Bomb** $300 (when it breaks, or you hit or shoot it, it blows up every zombie within 5.5 m).
- **Leveling up** (🛒 / B): ❤️ **Health** starts at 100, +25 a level up to **1,000**. **Melee**: Bat → Spiked Bat → Machete → Battle Axe → **Death Scythe** (hits everything around you). **Ranged**: Crossbow → Fast Bow → Multi-shot Bow (3 arrows) → Repeater → **Bazooka** (explodes). Money and upgrades are saved on this device (`zombie-invasion-v1`, also on the Esc menu's Save) and brought into any game you join.
- **Your character**: everyone is drawn from their My Character (sent in `hi`), built with smooth limbs and even joints, cartoon style (toon shading, dark outlines from `OutlineEffect`, slightly bigger heads) with detailed textures. No blood, and the zombies are goofy rather than creepy (sleepy eyes, no teeth). Other players have **name tags**.
- **Multiplayer** (Tim's ⚙️ Settings rule): auto-join the first online game with room, or host one; **Lobby** mode shows a lobby. 📱 Invite shows a QR code (`games.trom.dev/?zombies=CODE#zombie-invasion`). Party tickets work (`PARTY_WIRED`). Up to 8 players.
- **Shift+click to host** (Tim's message: "if you hold Shift and then click on the game, you will automatically be one of the servers"): Shift+click on any game card marks it in `sessionStorage` (`markForceHost` in `src/hub/joinmode.ts`) instead of opening a new window. Zombie Invasion checks `takeForceHost()` and hosts right away; every game that uses `autoJoinOrHost()` hosts too.
- Controls: click to look around (pointer lock), WASD, Space jump, Shift run, click or F attack, 1/2, Q, right-click or the wheel switch weapons, 3/4/5 put things down, B shop. Phones: stick on the left, drag on the right to look, 💥, 🔁 and ⤒.
- Profiles get "Best wave", "Zombies knocked out" and "Games played".

## War

From Tim's message: you and 1 to 4 opponents across from each other, extractors for money, lines of soldiers that keep spawning, a castle that grows, crossbow towers that turn into cannons and rail guns, and a hero you upgrade (a horse, armor, damage, speed). Code in `src/games/war/`: every number in `data.ts`, the battle and the bots in `sim.ts` (no DOM, so `Host` runs headless), canvas drawing in `render.ts`, links and the online list in `net.ts` (Firestore `hosts` with `game: 'war'`, PeerJS prefix `trom-war-`), screens and controls in `index.ts`.

- **Soldiers look different** (Tim: "differant looking guys"): each type is drawn in `render.ts` (`SOLDIERS`) in its team color: a bearded dwarf with an axe, a warrior with helmet, sword and shield, a hooded archer with a bow, a mage in a pointy hat with a glowing staff, a knight on a horse with a lance, a masked assassin with two daggers, a grey giant with a club, and a flying dragon.
- **Blue and red** (Tim: "your base will be blue, but everyone else's will be red, at least to your perspective"): every screen turns the round map so its own castle is at the bottom, in blue. Enemies are shades of red with their own animal emblem.
- **Gold:** ⛏️ extractors, as many as you like (each 12% dearer), and better drills (5 levels). Kills, towers, heroes and castles pay bounties.
- **Soldier lines:** buying a line makes it send out a soldier forever: 🧔 dwarf every 2.5s, ⚔️ warrior 5s (Tim's "every around 5 seconds"), 🏹 archer, 🧙 mage, 🏇 knight, 🥷 assassin (hunts heroes and archers), 🗿 giant 16s (only hits buildings) and 🐉 dragon (flies; swords can't reach it). Lines upgrade to 5 stars (faster and stronger). Soldiers wait at your flag and **charge** together every 22 seconds (⚔️ charges now, 🛡️ Hold keeps them home). The ⚒️ blacksmith (weapons and armor, no level limit), barracks (lines train up to 60% faster) and 📣 reinforcements turn extra gold into a stronger army. **Army size** (Tim: "you can have 1000000 people not 50"): up to 1,000,000 soldiers each. To keep it smooth on phones and online, only 60 to 150 soldiers per player (fewer with more players) walk around on their own; past that, new soldiers join a squad of the same kind at the flag (shown as ×12), which hits and takes hits like that many soldiers.
- **Castle:** 5 levels (Keep to Citadel): more health, one more tower spot each, and new soldiers. Towers: crossbow → ballista → cannon → tesla coil → rail gun, each step needing a bigger castle. Repair every 25 seconds.
- **Hero:** walk with WASD/arrows or tap the ground; fights whatever is near. Sword, armor, training and mount (pony, horse, warhorse, armored warhorse, griffin that flies), 5 levels each. 📯 War cry (Q) makes nearby soldiers stronger.
- **Events** every minute and a half or so: 💰 gold rush, 🎁 treasure chest in the middle, ☄️ meteors, 👹 Ogre King. **Overtime** at 11 minutes: no repairs, soldiers hit harder each minute and castles crumble, so every war ends.
- **Bots** have a style (saver, rusher, builder, mixed) and a difficulty (Easy, Normal, Hard, set in the lobby). Even bots tend to hold each other off until Overtime; whoever builds a better army breaks through.
- **Multiplayer** (Tim's ⚙️ Settings rule): auto-join the first online war with room, or host one with 2 bots; **Lobby** mode shows the menu. The host picks bots, difficulty and map in the lobby. A friend who joins takes a bot's seat (in the middle of a war, a bot's castle); someone who leaves is replaced by a bot. 📱 Invite shows a QR code (`games.trom.dev/?war=CODE#war`). Party tickets work (`PARTY_WIRED`).
- **Replaying:** wars give XP toward 11 **War Ranks** (Recruit to Legend). Ranks unlock **banners**, small boosts picked on the menu (more starting gold, cheaper extractors, a tougher castle, stronger soldiers, a pony, longer tower range, faster mages). 16 **medals**. Maps change look each war (meadow, desert, snow, volcano, swamp) and seats are shuffled. Saved on this device (`war-v1`). Profiles get "Wars played", "Wars won", "Soldiers defeated" and "Castles destroyed".
- Testing on a computer: `npm run dev`, then `window.__war.host()` in the console is the running war (only in dev).

## Zomby Defender Calvin's Edition

From Calvin's handwritten page ("call it actually Zomby Defender Calvin's Edition"). Code in `src/games/zomby-defender/`: the island, mobs, players, waves, mining, upgrades and bots in `sim.ts` (no DOM, so `Host` runs headless), three.js drawing in `render.ts`, links and the online list in `net.ts` (Firestore `hosts` with `game: 'zomby-defender'`, PeerJS prefix `trom-zomby-defender-`), sounds in `audio.ts`, screens and controls in `index.ts`.

- **You are the mob**, the bad guys are **players**. The mobs are our own, not copies (his page says "not exactly"): 🧟 Groaner (tough zomby, Rally Groan heal), 💀 Rattlebones (bone slingshot, Bone Storm), 🧨 Fizzlump (fizzing blob, KABOOM that breaks blocks and never hurts itself), 🧪 Brewbeak (beaked potion maker, poison potions and Healing Brew), 👁️ Blinkstalk (the tall teleporting one, Blink to where you look) and 🗿 Rumblor (stone brute, Ground Slam).
- **The Mob Heart** sits on the den in the middle of a 64 x 64 blocky island. Waves of players walk in from the edges (3 + 2 per wave, archers from wave 2, **big players** from wave 3) and dig through anything in their way. Every **5th wave** has a **boss with 100x health** (4,000): the **Giant Head** of a player (flies, laser eyes, Chomp) or a pair of **Stompy Shoes** (stomps, Mega Stomp breaks blocks). 20 seconds between waves; the heart heals 15% after each one. If it breaks, a new island starts.
- **Mining** (right-click / E / ⛏️): wood and leaves drop 🍎 apples (H to eat, +35 health), gem ore gives 💎 gems, power ore gives a 20 to 25 second power-up: ⚡ speed, 💪 strength (also digs faster), 🛡️ shield, or a 🔫 blaster (Calvin's "guns?"). Some ore sits on top of the ground so it's easy to find.
- **Upgrades** (🛒 / B) for gems, 5 levels each: damage, health, speed, special recharge, digging, and Heart Armor (+200 for the whole team). Gems also come from knockouts, beating waves and boss kills.
- **Multiplayer** (Tim's ⚙️ Settings rule): auto-join the first online game with room, or host one; **Lobby** mode shows a lobby. 📱 Invite shows a QR code (`games.trom.dev/?zomby=CODE#zomby-defender`). Party tickets work (`PARTY_WIRED`). Up to 10 people; bots fill the mob team up to 4. 🎭 (or C) switches between mobs and players, so friends can be the bad guys, a Big Player, or a boss (one human boss at a time).
- Players are drawn from My Character looks (people use their own; wave players get random ones from their id, so they cost nothing to send).
- Profiles get "Best wave", "Knockouts" and "Games played".

## Ship Wars

From Tim's handwritten page. Code in `src/games/ship-wars/`: the block world, ships, physics, items, rounds and bots in `sim.ts` (no DOM, so `Host` runs headless), three.js drawing in `render.ts`, links and the online list in `net.ts` (Firestore `hosts` with `game: 'ship-wars'`, PeerJS prefix `trom-ship-wars-`), sounds in `audio.ts`, screens and controls in `index.ts`.

- **Auto-join** (Tim's rule on the same page, now the ⚙️ Settings default; with **Lobby** picked, Ship Wars opens a lobby with Host a game, Join any game, join by code and the online list: "when you choose a game, if it's multiplayer you will auto join a host; if there's no host you will host and bots will fill in"): opening Ship Wars hosts right away (Tim's third page: "auto join should instantly make you host when there are no current hosts"), and meanwhile looks at the online list; if there's an open game and nobody has joined yours yet, it moves over to it (when two players host at once, only the one with the later code moves). The ☰ menu can still host your own, look for another game or join by code; 📱 Invite shows a QR code (`games.trom.dev/?ships=CODE#ship-wars`). If the host leaves, friends look for another game the same way. Party tickets work too (`PARTY_WIRED`).
- **The platform** floats in the middle of the sea with three pads: **2, 4 or 6 ships**. Stepping on one starts a **30 second countdown** (the host can press Start now). During it everyone picks a ship color; empty spots get **bots** (crews of 4, 3 or 2). Fewer ships means bigger ships.
- **Ships** are blocks (hull in the ship's color, deck, fence-style railings, a cabin, two masts with sails and flags). Third page: each ship has floors, the top deck (cabin, masts, spawn points) and a 2nd floor below it (`B.floor`, unbreakable, like the deck trim) with stairs up through a gap in the deck and a two-block door in the side at the water to get in from your boat (`Ship.door`). Break **60%** of a ship's blocks and it sinks; the last ship afloat wins. A round is at most 10 minutes (then the least broken ship wins); with bots alone a round takes about 6 minutes. The meters on the right count down from 100% to sinking.
- **Items**, keys 1-9 and 0: 🏏 bat and 🛶 tiny boat (everyone), then the shop in the order on Tim's page: ✈️ plane (fast flying, crash into a sailor for 95 damage), 🔫 gun, 🎯 sniper, 🔨 hammer, 🌟 golden hammer, 🗡️ sword (no ship damage, 40 to sailors and bots), 💣 bombs (3 a buy) and 🚀 bazooka. Bought items equip by themselves. Tim: "you should not lose your weapon", so items, bombs left and upgrade levels stay between rounds and save in `ship-wars-kit` (synced to profiles), sent to the host in `hi` and checked by `cleanKit`. Third page: everything but the sword is mostly for breaking ships (low sailor damage), the hotbar only shows items you have, and the shop's **Upgrades** take any item you have to level 3 (`levelStats`, `upgradeCost`: more block and sailor damage, quicker, hammers hit more blocks, a faster boat).
- **Ship Bucks**: 5 for every block you break (Tim's reply "5 bucks per block"; the second page had 5 for every 1% of a ship), 30 a knockout, 60 when an enemy ship sinks, 250 for the winning crew. They save: the game keeps them in `ship-wars-bucks` (synced to your profile) and sends them to the host in `hi`, so you keep them in any game you join.
- **Plane** (second page): 500 Ship Bucks, and it replaces one other item you choose (the shop asks which; with no other items it's just bought).
- **Boat** (third page): once your boat (2) is in the water you stay in it whatever item you hold, until you're out of the water.
- **Drowning** (second page): 3.5 seconds in the water without your boat and you drown (third page: you sink as soon as you're in, in every phase but the end of a round) (the screen counts down; bots always use their boat). You have 100 health and respawn 5 seconds later.
- **Spawn points** (second page): 12 breakable pads on each deck, 4 rows of 3 (block type `B.spawn`). You respawn on a random one of your ship's. With none left you go back to the platform until the round ends (third page: "once defeated you go back to the platform"), and a ship with no spawn points and its whole crew out counts as sunk. During a round, S on the platform (or the button on a phone) takes you back to your ship. Bots go after spawn points some of the time.
- **Your character**: each sailor is drawn from their My Character (sent in `hi`, cleaned by `cleanCharacter`, in the roster), with a band on each arm in the ship's color. Bots get random characters.
- **Moving**: walk, jump, swim; walk into a ship from the water (or hold Space against a wall) to climb. Falling into a hold through a hole: swim under the hole and jump.
- Controls (third page: "you attack where your mouse is"): no pointer lock; click or F attacks at the mouse (`View.rayAt`; melee aims at that block first), right-drag, Q/E or arrows turn, WASD, Space, B shop, V first person. Sailors can hit each other on the platform while ships are picked. Phones: stick on the left, drag on the right to look, 💥 to use.
- Profiles get "Blocks broken", "Sailors knocked out", "Rounds won", "Rounds played" and "Most blocks in a round".

## Boing Up!

From Tim's handwritten page: a new endless jumping game (our own, not a copy) where your character bounces up forever. Code in `src/games/boing-up/`: the game, platforms, items, bugs and screens in `index.ts`, the jumper in `jumper.ts`.

- **The jumper is made in parts** (Tim: "it should all be made in parts: head, hair, body and legs", with "little more legs"): `drawJumper()` draws My Character on a canvas with the same layout as its picture but longer legs, and each part moves: legs squash when you land, arms go up while you fly, the cape and wavy hair flap.
- **Default character** (Tim's drawing): a blocky guy with **wavy** hair (`JUMPER_DEFAULT`), used until you've made your own My Character. 🎨 **My Character** on the start and game-over screens opens the maker, starting from that wavy-haired guy.
- **Platforms**: grass, moving (blue), jelly (pink, bounces higher) and crumbly (falls after one bounce; always extras, so there's always a way up). Some have **springs**. Gaps grow and platforms shrink as you climb (`difficulty()`, full at 900 m).
- **Items**: ⭐ stars, 🚀 rocket boots (fly up for 2.4 seconds), 🫧 bubble shield (survives one bug). **Grumbugs** (from 120 m) buzz side to side: land on top to bop them; touching one otherwise knocks you out.
- The sky goes from day to sunset to night to space as you climb. A dashed line shows your best. Wrap around the sides.
- Controls: ← → or A/D, P pause; phones hold the left or right side. Saves best height and total stars on this device (`boing-up-v1`). Profiles get "Best height (m)", "Games played", "Stars collected" and "Bugs bopped".

## My Character

Tim's second Ship Wars page: "add an avatar (custom) thing. It starts with [a plain blocky person] but you can add things like a color background or different shirt/pants/etc types and colors. Also you can add accessories like a necklace, hat, cape, etc. It is your character in ALL games."

- The maker is a hub page (`src/games/my-character/`, `#my-character`), also opened by the **My Character** button next to the search bar, which shows your character. Background color, skin, hair style (including **Wavy** and **Curly**, from Tim's Boing Up page) and color, shirt (T-shirt, tank top, stripes, hoodie, jacket, suit), pants (pants, shorts, skirt, overalls), shoes, hats, necklaces, capes and glasses, each color from swatches or any color. 🎲 Random and ↺ Start over.
- The data and the flat drawing live in `src/hub/character.ts`: `getCharacter()`, `saveCharacter()`, `onCharacterChange()`, `characterSvg(c)` and `cleanCharacter(x)` for characters from the network. It's saved in localStorage (`character-v1`), so profiles carry it to every device with the other cloud saves.
- **Games using it:** Ship Wars (3D), Boing Up! (2D, in parts). Other games still draw their own characters; to use it in one, read `getCharacter()` and draw from its fields.

## Haunted House

From Tim's handwritten page. Code in `src/games/haunted-house/`: the numbers (items, houses, ads, prices, how many people come) in `data.ts` (no DOM), the night scene, the house, the items on it, the people and the tour bus in `render.ts`, the shop and the game loop in `index.ts`.

- **g.coins** (ghost coins, a gold coin with a little ghost on it like on Tim's page) buy **spooky things**: spider webs, jack-o'-lanterns, creaky doors, bats, skeletons, coffins, witch's cauldrons, ghosts, zombies, vampires, haunted mirrors and the phantom organ. Each one adds **scare**, costs 15% more than the last, and shows up on the house.
- **The scarier the house, the more people come**, and the more a ticket is worth (the **fair price**). People pay at the ticket booth, walk in, and run out screaming.
- **You pick the ticket price** (− / +, or **Fair price** to follow the fair price). A little cheaper brings a few more people; too much and they slow right down (1 ÷ (price ÷ fair)³).
- **Bigger houses** (Little House, Old Cottage, Creepy Farmhouse, Spooky Manor, Haunted Mansion, Dark Castle, Ghost Palace) fit more people a minute, multiply every item's scare and unlock new items. When the house is full, raising the price earns more.
- **Ads** for bonus customers: posters, signs, flyers, billboard, radio, TV and a spooky blimp, 5 levels each.
- Tap the scene to **BOO!** for a tip; click the 🚌 **Ghost Tour Bus** when it drives by for 45 seconds of tickets at once. While you're away it keeps earning at half speed for up to 2 hours.
- **Goal: 10,000,000,000 g.coins** (about an hour of good play). Then you can keep going.
- Saves on this device (`haunted-house-v1`). Profiles get "Most g.coins made", "People scared", "Spooky items bought", "Biggest house" and "Games won".

## Being Santa

From Tim's handwritten page. Code in `src/games/being-santa/`: numbers in `data.ts`, the house layout (bedroom and kitchen on top, the chimney's living room and the tree room below, built from a seed), walking, sight lines and paths in `house.ts`, the rules and the bot kids in `sim.ts` (no DOM), drawing in `render.ts`, links in `net.ts`, screens in `index.ts`.

- **North Pole:** spend 🍪 cookies on Santa (fast boots, quiet steps), the workshop (🎁 toys a minute) and the mines (🪨 coal a minute), or make toys and dig coal by hand (5 clicks each). Then the 🛷 sleigh flies to a house.
- **A house:** Santa lands at the fireplace. Click the tree to leave a present for each 😇 nice kid and coal for each 😈 naughty one (a toy for a naughty kid makes them wake faster). Without enough toys and coal, kids wake easier and leave fewer cookies. The 🍪 plate is in the kitchen; 🥛 milk (35% of houses) doubles it. Up the chimney: next house or the North Pole.
- **Kids wake up** and walk around with flashlights. Seen: 3 seconds to get out of sight. Caught: lose 75% of toys and coal, and the next house gives 1.25x cookies. Hiding spots: closet, pantry, behind the couch, behind the curtains (E). 3 🔧 wind-up Santas a house (Q) look just like Santa and zigzag to the tree or the cookies. On December 25th every cookie counts 10x.
- **Multiplayer:** one Santa and up to 5 kids (host picks Santa in the lobby). Join by QR code (`games.trom.dev/?santa=CODE#being-santa`), the code, or the online list (Firestore `hosts` with `game: 'being-santa'`, PeerJS prefix `trom-being-santa-`). Kids see only flashlights, tap Space 30 times or hold it 20 seconds to wake (after a 3-second grace), are 1.10x Santa's base speed, catch Santa by touching him (or E on his hiding spot) for 🧸 toys, and spend them on upgrades and 🔔 jingle / 🍯 sticky traps while Santa is away (T sets one). Each device moves its own Santa or kid; the host decides everything else.
- **Every house is a bit different** (Tim's later page): mirrored or not, one of 4 color themes, and 2 to 4 stray 🍪 cookies lying around to pick up on the way (2 + house/2 each, times the house's multipliers).
- **Kids' strategies:** bot kids each get one: 🚶 wanders the house, 🎄 guards the tree, 🍪 guards the cookies, or 💡 sets light bombs (from house 2 on; one is set before bed). A 💡 **light bomb** bursts into light when Santa steps on it: everyone sees where he is for 10 seconds, and bot kids chase him or check his hiding spot. Player kids buy light bombs in the shop and pick which trap T sets from the chips at the top.
- Santa's progress saves on this device (`being-santa-v1`) when you're Santa on your own device.

## School Life

A cartoon 3D school life game from Tim's 3 handwritten pages. Code in `src/games/school-life/`: names, classes, schedule, foods, store and goals in `data.ts`, the school map (rooms, doors, lockers, seats, the secret crack) in `world.ts`, the rules and everyone's AI in `game.ts` (no DOM), quiz questions in `questions.ts`, three.js drawing (toon shading, outlines, cartoon people who age and get cleaner) in `render.ts`, synthesized sounds in `audio.ts`, and the screens in `index.ts`.

- **Name your character** (boy or girl, skin, hair, style, favorite color) and start in **kindergarten** with raggy, torn, muddy clothes. Clothes get cleaner every year, up to a suit in college. College goes on to the **9,004,000,000th year**.
- **8 seconds = 30 minutes** of game time. Each day has before school, 2 classes, recess, lunch, 2 more classes and after school; 3 days a year, and the last one is **Field Day** (win 2 of 3 events: race, tug-of-war, big throw, for **$500**).
- **Goals** per grade: K: see the teacher's rules and explore the school; 1st to 5th: survive and make friends; 6th to college: get a girlfriend/boyfriend; late college: marry someone.
- **Classes** (reading, math, spelling, P.E. with dodgeball, plus art, music, science extra classes) pop up **Attend / Skip**. Classes give **S.P.** (smart points); questions get harder with grade and easier when S.P. is low. Skipping makes the teacher **search** with a sight cone. Caught: "Sorry" (−12 health, 35% detention), "I had a dentist appointment" (overused: −60 health, 95% detention) or run. Detention makes every teacher like you less and friends a little less.
- **Meters**: S.P., popularity, hunger and mood always on screen; **M** shows strength, speed, health, and each friend's friendship (later love) and dislike. Low food lowers mood and a little health; low mood lowers S.P. and turns class answers into "I hate class".
- **Choices** (Yes / No / Skip) from other kids and bullies; bullies punch you if they don't like you. **Lockers** can have first aid kits or money, and you can hide in them. Food from the cafeteria or vending machines; the school store sells a **pickaxe** ($1000) to dig a tiny secret room for you and friends. Weights and treadmill make you buff for Field Day.
- **Apocalypse** mode: zombies attack the school; you carry a bat (F) to knock them down.
- **V** switches 1st and 3rd person. Saves on this device (`school-life-v1`).

## Tanks: customize your tank

From Tim's page: "in tanks add a thing so you can customize your tank's look". 🎨 **Customize your tank** on the Tanks start screen (`src/games/tanks/look.ts`): 12 paints, 10 patterns, 7 tread colors (one is rainbow) and 12 hats, saved on this device (`tanks-look`). The look goes to the host in `hello` and to everyone in the roster as one packed number, so friends see it; bots get random looks. In space the whole tank is your paint; in battles the body keeps its team (or blue/red) color so you can tell friends from enemies, with your pattern painted on in your color.

## Pixel Art

A drawing page from Tim's handwritten page: "a page (the size of your screen) that you can draw on. There should be 800x600 tiny squares that when you click or drag across it will go the color you're using. You can use your pixel art as your avatar character or background." Code in `src/games/pixel-art/`.

- **The page** is an 800 × 600 canvas, one canvas pixel per square, scaled to fit the screen (zoom 1× to 16×, with a square grid from 4 screen pixels per square up).
- **Tools:** pencil, eraser, fill, pick a color, move (pan when zoomed in); 24 colors plus any color; brush sizes 1 to 32 squares; undo and redo (30 steps).
- **Saving:** 💾 Save names the picture and keeps it on this device in localStorage (`pixel-art-v1`). 🖼️ My art lists saved pictures to open, delete, or pick as **avatar** or **background**.
- **For other games** (`store.ts`): `getAvatarArt()?.sprite` is the avatar's drawn part, cropped; `getBackgroundArt()?.png` is the whole 800 × 600 picture; `onPixelArtChange(fn)` fires when either changes. Party reads two small copies kept in step: `party.pixelAvatar` (drawn part, fit in 64 × 64) and `party.pixelBg` (400 × 300, unpainted squares white). Each is removed when nothing is picked.

## Escape the Room

Six locked-room missions from Tim's handwritten page (original story, characters, rooms and art, all drawn in code). Code in `src/games/escape-the-room/`: the levels (ASCII maps), story and numbers in `data.ts`, the rules, assassins, Crowe and bots in `sim.ts` (no DOM, so it runs headless), drawing in `render.ts`, links in `net.ts`. `npm run escape-check` checks every level can be finished and runs each one headless.

- **The story:** one villain, Doctor Silas Crowe (Tim's page says "protagonist"; he's the one trying to stop you), is trying to put out the Great Lantern of Lanternport. Each level has something evil of his to **stop** before the escape hatch opens: the Blueprint Shredder, the Sleeping Gas Main, the Order Telegraph, the Grenade Stash, the Doom Bell and the Gloom Rocket. Story cards before and after each level (Agent Marigold on the radio, Crowe on the loudspeaker), plus a taunt partway through.
- **6 levels to choose from** in the lobby (Agency HQ): The Locked Study, The Gas Works, The Mail Room, The Armory, The Clock Tower and The Crow's Nest. Escaped levels get a ✓ (localStorage `escape-the-room-v1`).
- **Puzzles:** keys and locked doors, levers, floor buttons (a person or a crate holds them down), timed buttons, drawers, secret compartments (behind paintings), a hidden door, vents you open with a **screwdriver**, keypads, **blank paper with hidden ink** you burn at a candle or fire to read the code, **pneumatic tubes** (levitate an item into one and press E, or a lever sends a capsule) and people-sized tubes you ride.
- **Traps and fighting:** gas vents that puff on and off, gas-trap floor plates, fire (a **fire extinguisher** puts it out), tripwires that drop a grenade, cracked walls (a grenade breaks them), pits (push or set a crate in to make a bridge). Assassins with blades, crossbows or grenades; fight them with the **crossbow**, block with the **shield**, or pull a **grenade**'s pin and throw it near them (G then T). The last level is a fight with Crowe himself: break his three force-field generators first.
- **Telekinesis** (Tim's keys): **I** pulls a thing in, **A** pushes it far away, **T** throws it, **L** levitates it (L again puts it down). It works on crates, items, grenades and assassins (push them into walls or pits), and uses a recharging bar.
- **Die and the level starts over** (for the whole team). The host can also restart a level from the ☰ menu.
- **Up to 6 agents:** host a game and friends join by **QR code** (`games.trom.dev/?etr=CODE#escape-the-room`), the **code**, or the **online list** (Firestore `hosts` with `game: 'escape-the-room'`); a friend joining a full game takes a bot's place. The team shares one bag. Helper **bots** (optional) follow you and shoot assassins with their own crossbows. Codes go through PeerJS (prefix `trom-escape-room-`); friends send numbered inputs on the fast lane, move their own agent right away and draw everyone else a moment in the past (`src/net/smooth.ts`).
- Controls: arrow keys walk, E use, I / A / T / L telekinesis, Space crossbow, hold Shift shield, G grenade, Esc pause. Phones: drag on the left to walk, buttons on the right. Hold R + U for the rules card.
- **Party:** opened from a Party it hosts or joins by itself and reports the end of each level (`PARTY_WIRED`).
- Profiles get "Levels escaped", "Times caught" and "Crowe defeated".

## Party

Tim's handwritten page: "not really a game". Code in `src/party/` (the connection, invites, the 🎉 bar and the race panel in `core.ts`, avatars and backgrounds in `avatars.ts`, the tiny piece games import in `link.ts`) and the Party screen in `src/games/party/`.

- **Up to 6 players join once.** Someone presses Start a Party; everyone else scans the **QR code** (`games.trom.dev/?party=CODE#party`) or types the **code**. It's a PeerJS room (prefix `trom-party-`) run by the leader's device. It lives outside the games, so it stays connected while you browse and play, and a reload rejoins by itself (`party.session` in localStorage, for 6 hours).
- **Name and avatar:** a snowman, a jack-o-lantern, people from the games (Owen, Remy, a stick man, a baker), monsters and enemies (slime, Spook, Moss Monster, an alien bug, a goblin) or bosses (Dark Wizard, Ember, Big Bonk, Grumble), all drawn in SVG, in their default color or any color, on one of 11 backgrounds or one color. A **Pixel Art** drawing can be the avatar or background: Pixel Art saves the picked ones as PNG data URLs in `party.pixelAvatar` / `party.pixelBg`.
- **Choose:** the leader's start button says Choose. Everyone goes to the games list, still connected. When someone opens a game, everyone else gets **"Join <name> in <game>"**: **Yes** (join right away, no QR code or code), **No**, or **Next round** (asked again when that round is over). Keys Y / N / X.
- **Games that host and join by themselves** (`PARTY_WIRED` in `link.ts`): H&S, Stick Man Wars, Cook, Smashtropolis, Escape the Room and CTF. When opened from a Party, the game asks `partyTicket(id)`: `host` means host right away and report the code with `partyHosted(id, code)`; `join` means join that code right away. They call `partyRoundOver(id)` when a round ends, and use the Party name. To wire another game, do the same three things and add it to `PARTY_WIRED`.
- **Party Race** for every other game, one-player games included: everyone plays their own copy at the same time. A panel on the right shows a 5-minute round timer, everyone's live screen in a little window (the game's biggest canvas, sent about every 1.5 s as a small JPEG over the Party), and a scoreboard from the game's `recordStat` / `recordBest` calls (`games:stat` events, guests too). When a round ends, the podium shows, the next round starts, and people who picked Next round get asked again. `?partyrace=20` makes rounds 20 seconds for testing.
- The **🎉 button** (bottom left, on every screen) shows who's in the Party and where, sends emojis, and goes back to the Party screen.

## Cook

A blocky bakery game from Tim's handwritten pages, in the Steal! look (original code, names and art, all drawn in code). Code in `src/games/cook/`: the town and walking in `world.ts`, items, crafting, the shop, oven recipes, jobs and rival bakeries in `data.ts`, the rules, villagers, workers, protectors and bots in `sim.ts` (no DOM, so it runs headless), drawing in `render.ts`, links in `net.ts`.

- **Up to 6 bakers.** Play with bots (Easy, Normal, Hard or Super), or host a game and friends join three ways: scan the **QR code** (opens `games.trom.dev/?cook=CODE#cook`), type the **code**, or pick it from the **online list** (Firestore `hosts` with `game: 'cook'`). A friend joining a full town takes a bot's lot. The host picks the emerald goal (200, 500, 1000 or none) and adds or removes bots in the lobby, where everyone can already walk around.
- **Your lot:** a 9 × 9 patch of **gray wool** where you build your bakery with any blocks, as tall as you like, with doors that open and close (villagers open and close them too). You can dig under the patch for a storage room (ladders to get down), and use a **hoe** on the grass strip behind it to make farmland, where crops (carrot, wheat, melon, pumpkin) sprout by themselves.
- **Crafting** (C): planks, oven, menu board, cash register, storage chest, door, ladders, hoe, stone bricks, lamps. Logs come from trees (which grow back), cobblestone from digging. **Shop** (B): open sign (twice the customers; tap it to open or close), flowers (+8% customers each, up to 12), crops and building blocks.
- **Baking:** right click an oven and pick a recipe; 1 to 3 seconds later the food goes straight into a storage chest in your lot (into your bag if you have no chest). Villagers walk from their houses to bakeries with a register and a menu board, order something on your menu, and pay emeralds when someone checks them out: you standing near the register or a cashier. They give up after 50 seconds. The menu board picks what you sell.
- **Jobs:** villagers with a 📜 near the plaza have diplomas showing their name, how good they are (1 to 5 stars), their wage per 5 minutes and what they used to be. Hire them as a **farmer** (a crop every 90 ÷ stars seconds, so every 30 at 3 stars, straight into a storage chest, or to you if you pick that), **chef** (takes the recipe's ingredients from your chests, cooks at a free oven, and the food goes straight into a chest), **cashier** (stands at the register) or **boss** (walks around checking on everyone; all workers 25% faster). Up to 5 per job and 1 boss. Workers walk everywhere (A* paths, doors, ladders) and, if there's no way, squeeze straight there so they never just stand around. Wages come out every 5 minutes; if you can't pay, they quit. 👷 Staff (J) shows each worker's diploma, what they're doing right now, and lets you change a farmer's crop drop-off, a chef's recipe, or let them go.
- **Rival bakeries:** Stone, Iron, Gold, Diamond and the Dragon Bakery, each with a storage room down a ladder full of chests of emeralds (more in the richer ones; they fill back up slowly). Grab them and get back to your lot to keep them. Protectors (1 to 2, faster in the richer bakeries, plus Ember the dragon who flies) chase anyone inside; if they catch you, you're thrown out and the emeralds go back. Anyone can break the rival bakeries' blocks (iron, gold, diamond, obsidian and dragon scale take 1 to 2 seconds), except their emerald chests; you get nothing for them, and the host puts every broken block (doors too) back 1 to 2 minutes later, waiting if someone is standing there.
- **Town Shop:** a brick shop with a striped roof in the middle of the street, with a shopkeeper behind the counter. Walk in and press E (or tap ✋) on the shopkeeper or the counter. The 🛒 shop panel has four tabs: **Supplies** (delivered anywhere, as before), and, only while you're at the Town Shop, **Furniture** (desk, table, cake display case, potted plant, painting: each one in your lot brings 5% more customers, up to 10), **Upgrades** (3 levels each: Speedy Shoes +15% walking, Hot Ovens +30% baking, Quick Register +30% checkout, Super Soil +50% crop sprouting and +20% farmers, Big Billboard +15% customers, Quiet Socks: protectors spot you 3 blocks later and chase 8% slower) and **Weapons** (🥖 baguette bat, 🪵 rolling pin, 🥧 pie launcher with a 12-block throw). Hold a weapon and click (⛏ on phones): a protector you hit sees stars for 3 to 5 seconds (the dragon for less), and a baker you hit is knocked back and, if they're carrying stolen emeralds, drops half of them to you. The host checks every hit (aim, reach, walls, cooldown).
- **Bots** build a bakery block by block, furnish it, hoe farmland, hire workers, bake, sell at the register, buy flowers and upgrades, and go on heists.
- Controls: WASD, mouse, Space jump, walk into a ladder to climb and Shift to climb down, left click break, right click or E use or place, 1-9 / wheel pick a hotbar slot, C craft, B shop, J staff, I bag. Phones: stick, drag to look, ⛏ ✋ ⬆ ⬇ 🛠️ 🛒 👷 🎒 buttons. Codes go through PeerJS (prefix `trom-cook-`); friends move their own baker and send their position on the fast lane, and draw everyone else a moment in the past (`src/net/smooth.ts`).
- Profiles get "Food sold", "Emeralds stolen", "Workers hired", "Protectors bonked" and "Games won".

## CTF (capture the flag)

Capture the flag for up to 10 players, from Tim's handwritten page (original code, characters and art, all drawn in code). Code in `src/games/ctf/`: the field in `map.ts`, rules, characters, items and bots in `sim.ts` (no DOM, so it runs headless), drawing in `render.ts`, links in `net.ts`.

- **Teams:** Red (left) and Blue (right). Pick a team and a character in the lobby, where everyone can already walk around. The host picks flags to win (1, 3 or 5) and the time (3 to 10 minutes), and adds or removes bots. A friend joining a full game takes a bot's place.
- **Flags:** run to the other side, touch their flag to grab it, and bring it back to your own flag to score. Most flags when time runs out also wins.
- **The flags are alive** (Tim's pick from the hooks list; `living.ts`). A flag starts asleep, and nobody tells the other team it was taken: they get no message and only see a "?" at its base on the minimap. Running with it (over 2.6 tiles a second for about 2 seconds) wakes it up and it **screams** in a speech bubble ("HELP! I'm being stolen!"). While it screams the carrier shows even in bushes or as Ghostly, everyone sees them on the minimap, and bots come running. **Tiptoeing** (2.1 tiles a second) keeps it asleep or calms it down. The host works out each carrier's real speed (`Speedo`), so it's fair for friends too. A bar next to your hearts shows how awake it is. Getting home without one scream counts as a "Sneaky capture". Bots run until it stirs, tiptoe until it settles, and just run when someone is right behind them. `npm run ctf-check` tests it.
- **The bat** only works on enemies **on your side** of the middle line (Tim's page). Each hit takes a heart; out of hearts means **jail** on your side. Hearts come back slowly on your own side. You stay in jail until a teammate runs into it (on the other side) and breaks everyone out; bots drop what they're doing to rush there (everyone but the flag carrier, and defenders chasing someone with your flag), using their special on the way. If nobody does it in 15 seconds you're freed anyway. Either way you go back to your base (Tim's later message). A flag carrier who gets jailed drops the flag; its team touches it to send it home, or it goes home by itself after 15 seconds.
- **Bushes** on each side: the other team can't see you in one unless they're right next to you (bushes are drawn on top of players).
- **Characters** (Tim's page, with his stats chart of speed (offence), defence and special, shown in the lobby and the menu). Specials are every 30 seconds:
  - **Ghostly**: goes 75% invisible for 6 seconds (and fully hidden in a bush). 2 hearts.
  - **Zip**: the fastest; zips forward 7 tiles. 1 heart.
  - **Blocker**: invincible ("blocked") for 2 seconds, 4 hearts, and 10% slower.
- **Items drop from the sky** on parachutes every few seconds (up to 4 at once): ⚡ speed, 🐌 slow the other team, 🛡️ shield (blocks one hit) and ❤️ heal.
- **Bots** split into attackers (grab the flag, use their special to get away) and defenders (chase intruders, return the flag).
- Join three ways like H&S: the **QR code** (`games.trom.dev/?ctf=CODE#ctf`), the **code**, or the **online list** (Firestore `hosts` with `game: 'ctf'`), or **Play with bots** alone. Codes go through PeerJS (prefix `trom-ctf-`); friends move their own player and send their position on the fast lane, and draw everyone else a moment in the past (`src/net/smooth.ts`).
- **Party:** opened from a Party it hosts or joins by itself and reports the end of each game (`PARTY_WIRED`).
- Keys: arrow keys or WASD move, Space or click swing, E or Shift special, Shift or C to tiptoe while you carry a flag, Esc pause. Phones: drag on the left to walk (a small push tiptoes), 🏏, ✨ and 🤫 (tiptoe) buttons. Hold R + U for the rules card.
- Profiles get "Games played", "Games won", "Flags captured", "Sneaky captures", "Enemies jailed", "Jailbreaks" and "Times jailed".

## H&S (hide and seek)

Hide and seek for up to 24 players, from Tim's handwritten page (original code and art). Code in `src/games/hide-and-seek/`: maps in `map.ts`, rules and bots in `sim.ts` (no DOM), drawing in `render.ts`, links in `net.ts`.

- **Lobby:** everyone walks around a courtyard while people join. Join three ways: scan the host's **QR code** (it opens `games.trom.dev/?hs=CODE#hide-and-seek` and joins), type the **letter/number code**, or pick the game from the **online list** (hosts in Firestore `hosts` with `game: 'hide-and-seek'` and the code as `world`; the host can turn that off).
- **Characters:** step on a pad in the lobby. **Spook the Ghost** turns invisible for 5 seconds every 30 seconds. **Moss Monster** turns into a block near it (crate, hay, barrel, stone, bush, pumpkin or log) for 20 seconds every 30 seconds, and takes 2× damage as a block. Two more of our own: **Zoomer the Squirrel** (super speed for 4 s every 25 s) and **Echo the Parrot** (sends out a fake copy of itself for 10 s every 30 s).
- **Rounds:** the host picks how many seekers (1 to 10, always leaving at least one hider) and the round length; the seekers are picked at random. Hiders get 20 seconds to hide while the seekers' screens are dark. Hiders have 2 hearts, the seeker's bat does 1, and seekers are 1.25× as fast. A caught hider becomes a seeker. Anyone still hiding when time runs out wins it for the hiders.
- **Map:** a village (72 × 72 tiles, made smaller from 92 × 92 by Tim's handwritten page) made from a seed each round: roads, houses, farms, parks, ponds and about 550 randomly placed blocks. You only see what's in your line of sight; walls, trees and tall blocks block it.
- **Prop Hunt** (on with Advanced, a switch in the lobby, or the PROP HUNT button that starts right away with bots; `props.ts`, `Host.prop`): hiders walk up to any block, tree or animal and press 🎭 (R) to become it. They can still walk, slowly, and a bat hit knocks them out of it. 26 cows, sheep, pigs and chickens wander the village to blend in with. Seekers get 👣: a stomp that makes every fake within 5.5 tiles jump, every 12 seconds.
- **Bots:** the host can add bots (hiders find spots and run, seekers hunt by sight), so you can play with only two people or alone if making a code fails.
- Keys: WASD/arrows, Space or click to swing, E/Shift for your power, Esc to pause. Phones: drag on the left to walk, 🏏 and ✨ buttons. Codes go through PeerJS (prefix `trom-hide-seek-`), and the host's game runs the rules.
- Profiles get "Rounds played", "Rounds won" and "Times never found".

## Stick Man Wars

Stick men battle in an arena, from Tim's message (original code and art, all drawn in code). Code in `src/games/stick-man-wars/`: rules, weapons, maps and bots in `sim.ts` (no DOM, so it can run headless), drawing in `render.ts`, links in `net.ts`.

- **Up to 6 players.** Play bots ("Play bots" is you against 3), or host a game and friends join three ways like H&S: scan the **QR code** (opens `games.trom.dev/?smw=CODE#stick-man-wars`), type the **code**, or pick it from the **online list** (Firestore `hosts` with `game: 'stick-man-wars'`). The host can add or remove bots, and picks the map and lives.
- **Fighting:** health runs out or you fall off the map and you're knocked out; everyone has the same number of lives (1 to 9) and the last stick man standing wins. Hits send you further the more hurt you are. Double jump, drop through thin platforms.
- **4 maps:** Rooftops (gaps between buildings), Lava Island, Sky Islands and Treehouse.
- **Crates** fall from the sky: Sword, Hammer, Blaster, Boom Tube (exploding rockets), Spears, plus health, a jetpack (hold jump to fly) and a shield.
- **Stick Bucks** (Tim's message: "you get money and use it for better weapons"): 25 per knockout, 20 per match and 100 more for a win, kept in localStorage (`stick-man-wars-v1`). The shop sells a starting weapon you get every life, including three shop-only ones: Laser Sword, Mega Blaster and Thunder Hammer.
- Keys: A/D or arrows run, W/↑/Space jump, J or click attack, S/↓ drop, E pick up, Esc pause. Phones get ◀ ▶ ⤒ 👊 ▼ ✋ buttons. Codes go through PeerJS (prefix `trom-stick-wars-`); the host's game runs the fight and friends send only the buttons they hold.
- Profiles get "Matches played", "Matches won", "Knockouts" and "Weapons bought".

## Citys

A town life game from Tim's handwritten page (original code, art, characters and stories). Code in `src/games/citys/`; items, crops, townspeople and backstories are in `data.ts`, the town layout and rooms in `map.ts`.

- **Cutscene:** you start lost in the desert and find the town of Mirage Springs. Then you get a little hut next to a field.
- **Farming:** buy seeds at Sprout & Sell, pick the hoe and tap ground to make your farm zone, then plant. Crops grow each day in their seasons and wither when the season changes.
- **Pick up trash** (new trash blows in every day) and **shake bushes** (once a day each). In winter the bushes have holly on them.
- **Sell** anything at Sprout & Sell (the seed store).
- **Time:** 1 real second = 1 minute. Days start at 6:00 AM. Tap your bed to sleep and go to the next day. Still awake at 12:00 AM? You faint, lose 2 random items and half your money, and wake up at home. The clock stops while a menu or conversation is open.
- **Weather:** every day has a 15% chance of rain, 40% in spring. In winter the town is snowy and rain days are snow days.
- **House:** upgrade at Plank & Nail Carpentry (Little Hut, Cozy Cottage, Family House, Sunstone Villa).
- **Friends:** 6 townspeople (Rosa, Milo, Juniper, Barnaby, Zuri, Theo). Talking gives 10 XP (once every 6 in-game hours per person); gifts give 80 XP if loved, 40 if liked, 10 otherwise. Hearts cost 1000 XP, then 1200, 1400 and so on (+20% of 1000 each time). 3 hearts = friends (their house unlocks), 6 = best friends, 10 = you can marry. Visiting a friend's house uncovers their happy and sad backstory (3 parts each, at 3, 6 and 9 hearts). The 📖 Friends book shows hearts, gifts you've learned they like, and lets you reread stories.
- **Family:** once married, your spouse lives with you. Choose "Talk about a family", then have a baby or adopt; the child arrives 8 days later and you name them (up to 3 kids).
- Saves in localStorage (`citys-save-v1`); profiles get stats (days lived, crops harvested, trash picked up, hearts earned and more).

## Tower Defence

An orb-guarding tower defence game from Tim's handwritten note (original code and art, all drawn in code). Code in `src/games/tower-defence/`; the numbers are in `data.ts`, the rules in `sim.ts` (no DOM, so it can be run headless to check balance) and the drawing in `render.ts`.

- **Orbs:** you start with 100 in the vault at the end of the path. Each thief that reaches the vault grabs 1/20 of them (5) and walks back to its cave carrying them. Pop it on the way and the orbs drop and roll home along the path (another thief can grab them on the way in). Thieves that make it back keep the orbs; lose all 100 and the game is over.
- **6 thieves:** Sneaky Goblin, Zippy Imp (fast), Boulder Troll (slow, rock armor), Giggle Ghost (fades so only Tesla and Sniper can aim at it), Splat Slime (splits in two) and Mushroom Shaman (heals the thieves near it).
- **9 towers, 3 levels each:** Turret, Inferno (beam that heats up and ignores armor), Laser (pierces a whole line), Comet Launcher (splash and burn), Meteorite (huge strike on the biggest crowd), Tesla (chain lightning), plus Frost (slows), Sniper (long range, armor-piercing) and Orb Magnet (pulls stolen orbs out of thieves' hands). Click a tower to upgrade or sell it (70% back).
- **3 maps:** Snaky Glacier (easy), Zigzag Canyon (medium), Meadow Loop (hard). 30 waves to win, then endless if you like. Calling a wave early gives 10 coins; "auto" starts the next wave by itself.
- Keys: 1–9 pick a tower (Shift-click keeps placing), Space next wave, U upgrade, Delete sell, F speed (1×/2×/3×), P pause, Esc cancel. On phones, tap a tile once to see the range and again to build.
- Best wave per map in localStorage (`tower-defence-best-<map>`, `tower-defence-won-<map>`); profiles get "Best wave", "Games played" and "Wins".

## Booty Man

An isometric wand adventure from Tim's handwritten page (original code and art). Code in `src/games/booty-man/`.

- **Owen and Remy**, 1 player (pick one) or 2 players on one keyboard. Owen is a bit shorter with curly hair and shorts; Remy is tall with black glasses and straight hair. Both start with wands: left click bonks, right click shoots (P1 aims with the mouse).
- **The trip**: a winding valley of named places (Pebble Village, Buttercup Fields, Mushroom Hollow, Whisper Woods, Sunbaked Dunes, Frosty Peaks, Lava Lands, Shadow Gate). Each named place is a checkpoint. After 250 tiles you reach the Dark Wizard's Tower and fight the Dark Wizard. `world.ts` works every tile out from its position, so the valley costs no memory.
- **Monsters** change with the land (slimes, bats, shrooms, goblins, crabs, cacti, snow bunnies, wisps, fire imps, shades), plus four mini-bosses with warning shapes before each attack: Big Bonk the Bridge Troll, Queen Scuttle the Giant Crab, Grumble the Ice Golem and Ember the Fire Drake. Bosses have 3× the health they first had (Tim's later page), but attacks stay gentle on purpose (other games' bosses were reported too hard): hearts come back when you rest, a knocked-out partner can be helped up, and getting knocked out only sends you back to the last checkpoint.
- **The Booty Man** (Tim's later page): the story is now about finding the Booty Man's magical boot, which the Dark Wizard stole. The Booty Man (a round old adventurer with a white beard, an explorer hat and one stripy sock) follows the heroes everywhere but never attacks, unless someone uses their ultimate: while a special wizard is out, his sock glows gold and he runs at the nearest monster or boss and kicks it. He gets his boot back in the ending.
- **Special wizard**: monsters drop MP. At 30 MP (shown in each hero's meter) press Shift: a pixel wizard pops up and blasts a beam from its wand for 10 seconds, then keeps shooting while its pixels vanish for 8 more seconds until it's gone.
- **Secret buttons**: 8 red buttons hidden in pockets off the path, each with Owen or Remy gear (better wands, Turbo Shorts, Laser Specs, Hero Capes).
- **Cutscenes with dialog** at the start, before and after every boss, and at the end.
- **Changeable controls** for both players (keys or mouse buttons), saved in `booty-man-controls-v1`. Touch stick and buttons on phones.
- **Boot Sparkles** are Booty Man's own currency, dropped by monsters and bosses (Tim's later page: O-coins should not come from Booty Man, so it no longer gives any). Spend them on special buffs in the buff shop (more hearts, power, speed, MP magnet, luck, bubble shield, longer wizard, faster healing). They are kept in localStorage (`booty-man-sparkles`, read and written through `sparkles.ts`), so they work for guests and ride along with a profile's cloud saves. The O-coins counter on the hub stays, but nothing in Booty Man adds to it.
- **Buffs on the ground** (Tim's later page): glowing pickups along the path that anyone can grab, and they come back a minute later: Zoom Juice (run fast, 20 s), Mighty Mushroom (double damage, 20 s), Rapid Fire (shoot twice as fast, 20 s), Bubble (blocks the next hit), Magic Potion (MP full) and Golden Apple (all hearts back). Timed ones show under your panel with the seconds left. Spots are in `BUFF_SPOTS` (`world.ts`).
- **Detours and shortcuts**: four rock walls right across the valley (tiles 29, 50, 112 and 243, `DETOURS` in `data.ts`). Go the long way round on a winding side path (always a buff in the middle), or bonk or shoot the cracked boulders on the other side of the road (4 hits each, 2 with the chest weapons) to make a shortcut. Boulders come back on a new run.
- **The secret blue button**: at the end of a dead-end branch off the tile 112 detour path. Stand on it and you're flung up into the sky onto a plateau on a cloud, where the **Destruction Dozen** live: 12 bosses (Smashjaw, Cinderfist, Frostfang, Voltrix, Gloomcap, Thornback, Tidecrusher, Rustbolt, Boomfuse, Nightwing, Hollowhowl and Grimslab), 3 at a time over 4 waves. Each has 10 hearts; a normal hit does half a heart (Mighty Mushroom and the Power Wand buff do more, the wizard's beam chips away, the Booty Man's kick does half a heart). Get knocked out up there and that wave starts again on the cloud. A blue button on the cloud takes you back down. Waves beaten are saved in `dozen` in the save.
- **The mech suit**: beat all 12 and a cutscene only you get to see plays on the cloud: the Dark Wizard appears, climbs into his Dark Mech suit and blasts off. In the final battle he wears it (rockets instead of dark bolts) with 1.5× health, and the ending changes a little.
- **The sky chest**: then a treasure chest appears on the cloud with **Magical Scythes for Owen** (bonks spin all the way round him, a full heart per hit on the Dozen) and a **Magical Sword for Remy** (a long slash plus a magic wave that flies ahead). Gear is shared by the save, so if only one hero is playing, the other's weapon is kept for them for next time.
- Progress saves in `booty-man-save-v1`. Profiles get stats (bosses beaten, secrets found, farthest tile, blue button, Destruction Dozen, sky chest).

## Shadowpaw

A top-down heist and sneaking game (original code, art and sounds). Code in `src/games/shadowpaw/`; the six heists are ASCII maps in `levels.ts`.

- **Pip the raccoon** sneaks through The Sleepy Museum, Gemstone Gallery, Bank of Bigbucks, Pyramid of Pharaoh Fluff, Midnight Mansion and Sky Tower Vault, grabs each level's treasure and gets back to the van.
- **Guards** walk patrol routes with flashlight cones. Their "?" meter fills while they can see you; full means "!" and a chase. Running is fast but noisy, so guards nearby come to check. Getting caught sends you back to the start (or to the treasure spot once you have it).
- **Security**: sweeping cameras, blinking and sliding lasers (both ring the alarm), red and blue keycard doors, and a switch that turns off the tomb laser. Crates and plants hide you.
- **Gadgets**: Smoke Bomb (dazes guards and hides you), Squeaky Duck (thrown, guards go check it) and Zapper (turns off nearby cameras and lasers for a few seconds).
- 3 stars per heist: escape, all gems, never spotted. Stars and best times save in `shadowpaw-save-v1`; profiles get "Heists cracked", "Stars", "Heists done" and "Times busted".
- Keys: WASD / arrows, Shift to run, Space to use a gadget, Q / E or 1-3 to pick one, Esc to pause. Phones: drag anywhere to move (drag far to run), tap a gadget to use it.

## Factori-owen

A factory-building game in the automation genre, with Owen in place of iron (Owen ore, Owen plates, Owen gear wheels…). Original code, art and sounds.

- Mine by hand, then automate with drills, conveyor belts, robo arms, furnaces, assemblers, power poles and coal generators.
- Research in labs with red and green science packs, up to rail guns and the Great Owen Monument (the win).
- Bugs named Calvin, Archie, Mom, Dad and Roger live in nests, get angry from pollution and attack. Fight back with your pistol, gun turrets, walls, the rail gun and rail gun turrets.
- Title screen with scenes from the game, save slots, a character customizer, and multiplayer: press Esc and "Open to join", then friends pick your game under "Join a game".

Multiplayer uses Firestore (`games` / `games-preview` databases) only to list hosts and exchange WebRTC connection details; the game itself runs peer to peer, with the host's game as the real one. Documents carry `expiresAt` and are cleaned up by TTL policies.

Saves stay in the browser (localStorage).

## Explorer

A 3D open-world game designed by Tim on two handwritten pages (original code, models and sounds). Code in `src/games/explorer/`; it's the only hub game that uses three.js (lazy-loaded with the game).

- **The world** is a round earth 1,000,000 tiles each way: go straight for a million tiles and you're back where you started (`world.ts` wraps every noise layer exactly). It's made from a seed in 32 × 32 chunks as you go: grassland, forests, deserts, snowy land, mountains with terraced cliffs, beaches, oceans, lakes, and the North Pole ice sheet a few thousand tiles north of the start (a striped pole marks the very top). Trees, cacti, palms, rocks, flowers, iron/copper/coal/stone ore patches, oil puddles, cave entrances and mine shafts are everywhere; a pond, an oil spot and one patch of each ore are always close to the start.
- **Caves and mine shafts** are their own little underground maps with walls full of ore and crystals that you dig out, plus bats, cave spiders and bugs.
- **Animals**: chill ones (pandas, deer, rabbits, cows, camels, penguins, goats, dolphins) and hostile ones (lions, polar bears, sharks). At night wolves, bears, snow wolves, scorpions and snakes come out depending on the biome. Alien bugs live around purple nests: they hurt you and come for factories near them; wolves and other hunters attack bugs, and bugs fight back at whatever hurts them. No blood: things vanish in a puff.
- **Villages** (one right next to the start) have roads, street lamps, villagers and cops, a General Store (buy and sell), a Restaurant (food heals), Car Rental & Sales (rent for a 30-day game month or buy: buggy, hatchback, pickup, sports car; press E to drive), Houses for Sale big to little (you wake up there and it has storage), a Pet Shop (cat, dog, parrot, tiger, robot dog follow and protect you) and a Police Station. Hitting people in town gets a fine.
- **Crafting** in the Factori-owen style: Shift opens the inventory and the crafting list, no research needed, and parts (gears, circuits, pipes…) are made along the way. Everything on Tim's list is there: roads, houses, roundabouts, stop lights, steam engine, rocket silo (1000 stone + 1000 iron), space starter, oil refinery, pipes, underground pipes and belts, space platform, turrets, ammo (1 iron → 1 ammo), advanced ammo, grabbers (long and bulk too), grenades, sniper, flamethrower, rocket launcher and rockets (10 stone + 1 iron), power poles, big power poles, substations, water pumps, pumpjacks, furnaces, miners and steel furnaces (iron → steel), plus chests, belts, assembling machines, walls, campfires and torches.
- **Factories**: drills run on electricity or coal; grabbers, assemblers, pumpjacks and refineries need electricity (water pump → pipes → steam engine with coal → power poles). Pumpjacks send oil through pipes to refineries for fuel and plastic; ice in a refinery makes 96 water.
- **Space**: put 10 space units (10 iron + 1 copper each) in a rocket silo, carry a space starter and ride up (a rocket holds 100 items or 1 you). In space you grow the ship with platform tiles; asteroid grabbers catch little asteroids for crushers (rusty → copper ore 96% / iron ore 80%, carbon → carbon 98% + stone, cryser → ice + crystals 80%); turrets shoot medium, big and huge asteroids, which split into two of the next size down; medium and bigger ones only show up while flying. Thrusters burn thruster fuel (1 crystal + 100 water): pick a destination (Moon, Mars, the asteroid belt, Jupiter) and press Start. Fly back to Earth orbit to drop down again.
- Sound effects for everything (Web Audio, `audio.ts`), day and night, a map (M), touch controls on phones.
- **Ghosts, robots and blueprints** (Tim's page 3): hold Ctrl while placing to put down a ghost (a see-through plan that uses nothing and does nothing; building the real thing on it replaces it, X removes it). Roboports (2 × 2, need power) send flying robots to build ghosts within 25 tiles, taking the buildings from the roboport itself and chests, or off belts too if you switch that on. Hold B over one corner and let go over the other to copy a blueprint, then click to paste it as ghosts (R turns it, Esc drops it).
- **Bug damage**: when alien bugs destroy a building it explodes (rocket silos and steam engines 4× bigger) and an alert shows above the hotbar.
- **Bug spawners** (the old nests, `World.nestsNear`) send out a new bug every 9–16 seconds while you're within 110 tiles, up to 5 each. Bugs are armored with pincers and six jointed legs (an original design).
- **Time**: 10 real seconds is 1 game hour, so a day is 4 minutes (`DAY_LEN = 240`).
- **2D or 3D**: the start screen (and the Esc menu) switches between the 3D chase camera and a 2D isometric view (orthographic camera at 35°, turns in quarter steps with Z/C). Remembered in `explorer-view`.
- **Research** (`TECHS` in `data.ts`): only new things are researched, nothing from Tim's pages. Labs (2×2, power) use red/green/blue science packs to unlock fast/express belts, fast grabbers, steel chests, solar panels (power by daylight), electric furnaces, laser turrets, plus quick hands, long arms, faster robots and super roboports. Press T for the research list.
- **Items** have drawn SVG icons (`icons.ts`) for materials, parts and packs, and shaped 3D models on belts (`itemModel` in `models.ts`).
- **Parts**: gear, copper cable, iron stick, circuit (iron + 3 cable), electric motor, engine, battery, advanced circuit. Crafting by hand takes 1.6× the recipe time (at least 0.6 s).
- **Menu (Esc)**: Save & quit, Save, Load, Quit without saving, Join game, Host world.
- Play together with up to 4 players, hosted the Factori-owen way (`explorer/net.ts`, a copy of the M.D. one): Host world lists your world in the `hosts` collection with `game: 'explorer'`; friends pick it from the Join game list and connect over WebRTC. The host's game runs the world; friends' things live in the host's game while they play.
- Saves in localStorage under `explorer-save-v1` (autosaves every minute).

## Thunder Drift

An original arcade 3D racer (three.js, lazy-loaded; all cars, tracks and sounds made in code). Code in `src/games/thunder-drift/`: the numbers are in `data.ts`, the track maths in `track.ts`, the race (handling, drifting, rivals, laps) in `sim.ts` (no DOM, so it can run headless) and the drawing in `render.ts`.

- **Drift** (Space, or DRIFT on phones) while turning: the sparks go blue → orange → purple, and letting go gives a mini-turbo. **Nitro** (Shift / 🔥) burns a bar you fill by drifting and grabbing coins. Boost pads, jump ramps, and a rocket start for pressing gas just before GO.
- **4 tracks**: Sunny Speedway, Canyon Blaze (sunset desert, two jumps), Neon Night City and Frostbite Peaks (icy grip, mountain climb). 3 laps against 5 rivals (Chill / Fast / THUNDER), who ease off or push to keep the race close.
- **4 cars** (Bolt, Viper, Gecko, Rhino) with different speed, acceleration, turning and weight, and 8 paints.
- Phones get on-screen buttons and the car speeds up by itself. `?tdauto` in the URL makes the computer drive your car (for testing).
- Best times, best laps and trophies per track in localStorage (`thunder-drift-v1`); profiles get "Races" and "Wins".

## Space Defender

The Space game from Ground Defender (as of its play-together branch) on its own: a platform floating among the stars, a big chest in the middle, asteroids to shoot, catchers that grab the little ones, platform tiles to grow it, and the whole crafting, factory and research system, plus playing together with a code for up to 8 players (PeerJS, prefix `trom-space-defender-`). There's no Ground choice; everything else plays the same.

It is its own page, `space-defender.html` (code in `src/games/space-defender/`), which the hub runs in a frame, so Ground Defender's page-wide styles and key handlers stay out of the launcher. "Back to games" on its start screen returns to the hub. Saves, settings and blueprints are kept under `spacedef.` in localStorage. It's a copy, so later Ground Defender changes don't show up here by themselves.

## North Pole Village

Build a village at the North Pole and keep the polar bears out. Code in `src/games/north-pole/`.

- Chop trees for wood; 30 trees chopped gives you a base. Fences cost 1 wood: bears can't get through them, but you can.
- Two minutes after the base, polar bears come in waves. They don't hurt fences, only you, and only when no fence is between you. If you get knocked out, the nearest villager walks out, carries you back to base and you're healed.
- Shoot bears with the crossbow for meat, sell meat to villagers for gold coins, and buy crossbow towers (load them with L), conveyor belts, grabbers and new villagers (10,000 gold; they chop trees for you).
- A stick pile in the back never runs out; the arrow machine turns each stick into two arrows. Grabbers take from behind and put in front, so sticks → machine → towers can run by itself.
- Touch controls on phones (joystick, Use, Shoot/Place, Load, Turn, Pick up). Saves in localStorage under `north-pole-save-v1`.
- Co-op for up to 4 players, each on their own phone or computer: tap 👥 while playing to get a code; friends tap Join a friend on the start screen. Wood, sticks, arrows, meat and gold are shared. Each bear goes after the nearest player who is still up, and a villager carries whoever gets knocked out back to base. Friends wear their own coat colors and have a number over their head. The host's game runs the village (using the shared module in `src/games/coop/`) and only the host saves.

## Jobville

A huge village (180 × 180 tiles, about 200 numbered houses, villagers walking the streets). Original code and art; items and icons are emoji.

- **Job board** in the town square: pick a job, switch any time. Street Sweeper and Farmer are open from the start; Fisher, Mail Carrier, Lumberjack, Pizza Delivery and Miner unlock as your total earnings grow.
- **Jobs:** pick up trash, harvest crops on the farms, fish off the dock (press when the ! shows), carry letters from the Post Office to houses, chop trees in the forest, deliver pizzas before they go cold (tips for speed), break rocks in the quarry (sometimes a gem).
- **Shop:** walk inside and up to a podium to buy. 10 podiums, several with tiers: shoes → skates → bike, bags, tools, hats (earn more), magnet, fishing rods, Magic Watch, pets (puppy, dragon), hoverboard (fly over water) and the $10,000 Golden Trophy, which puts a golden statue of you in the square.
- **Your own shop:** a fenced lot west of town. Press 🔨 (or B), name your shop and type any kind of job for it. Buy bricks for walls, then place things in front of you: 145 items in 10 groups (walls, floors, kitchen, food, shop, furniture, work, fun, decor, nature). Customers walk in (they need a way in) and pay into the 💰 money box, which you walk up to and collect; the amount stays hidden until you do.
- **Workers:** with a money box down, job seekers turn up at your gate with a diploma that says their job, skill and the pay they want. Hire them, promote them (more pay, more work), change their job to any listed one or anything you type, or fire them. Each job works twice as well next to its tool (a Baker by an oven). Wages come out every minute.
- **Rivals:** 12 rival workers sweep trash, harvest crops, chop trees and mine rocks too, so they take things before you. Walk up and prank them with a banana peel to stop them for 25 seconds (sometimes they catch you and you pay a $10 fine).
- **Menu and cooking:** pick up to 8 dishes for your menu (20 recipes). Customers sit at your tables and chairs and order from it. Gather the ingredients (harvest wheat, carrots and pumpkins, go fishing, pick apples, collect milk and eggs at the barn), cook each dish on the right machine (Cooked Fish goes in the oven), then carry it to the customer before they lose patience. Chefs and waiters can cook and serve for you.
- **Rival stores:** Rex's Diner, Bea's Bakery and Gus's Fish Fry build their own shops brick by brick on lots near yours and steal customers. Sneak up and throw a stink bomb to scare their customers away.
- **More fun:** day and night with street lamps, rain and snow, daily quests, 23 achievements, player levels with gifts, customer star reviews, Shop of the Week prize, treasure chests, golden trash, festivals, sales and parades, a car, a pet that digs up coins, your own house with a bed, a fishing reel meter, robbers and pranksters (hire a guard), worker moods, neon and gold shop signs, the mayor election at Town Hall, background music and a photo mode.
- A yellow arrow and the minimap always point to your next task; M or the map button shows the whole village.
- Keyboard (arrows/WASD, E or Space, M, Esc) and touch (drag on the left to walk, big button to act).
- Saves in localStorage under `jobville-save-v1`.
- Play together with up to 4 players, each on their own phone or computer: ⏸ menu → 👥 Play with friends, then Host (you get a code) or type a friend's code to join. You all walk the same village and see each other, with a tag showing each player's number, job and money (and 🏆 once they have the trophy). Everyone keeps their own job, money, shop and save. G waves; next to a friend, G gives them $10. When someone buys the Golden Trophy, everyone hears about it.

## Survivle

An open-world adventure designed by Tim (original code and art). Name your hero, then defeat the Dark Beast in the castle at the middle of the map before 4 hours of play run out, or the world goes black.

- The land is 10,000 × 10,000 tiles, generated from a seed one 32 × 32 chunk at a time as you explore (`src/games/survivle/world.ts`), with forests, lakes, snowy plateaus and cliffs. A road with a narrow bridge runs from the starting camp to the castle.
- Isometric view. Arrows/WASD walk, Space swings your sword in a wide arc, hitting up to 10 things at once (Murks, bosses, and trees for wood and an acorn each), Shift shoots your bow at the mouse, Q switches to ice arrows (the trader sells 10 for 20 coins; they freeze a Murk for 10 seconds but do a tenth of the damage), Z jumps, E opens chests, trades, uses job boards and starts challenges, B builds a wooden wall in front of you (5 wood, 12 hearts; you can walk through your own walls but friends and Murks can't, Murks chew through them, and your sword takes yours down), C builds a campfire (heals, and you wake up there if knocked out), H eats (acorn ¼ heart, apple or bread 1 heart), I opens gear and clothes, Esc pauses (Save, Load, Save and quit, narrator voice).
- Walk into a cliff to climb, and walk into water to swim. Both drain 12% of the stamina ring per second. Run out climbing and you fall; run out swimming and you wash back to shore. Falls of more than 4 levels hurt, more the higher you fall.
- 3 hearts to start. Glowing blue-patterned rocks start a challenge fight (like two greens or a bunch of oranges); winning adds a permanent ¼ heart, up to 20 hearts. There are 10 rocks at a time around you; a beaten rock goes away and a new one appears somewhere else, each a little harder (one more Murk and tougher Murks per win).
- Murks: 95% orange (¼ heart, 10 health), 4% blue (½ heart, 25), 1% green (¾ heart, 35). They only come after you within 30 tiles or once you hurt them.
- 25 chests at a time hide on cliff tops and in deep forest near you. Each holds a sword or bow at most 5 damage better than your best; the best sword (Starfall Blade) does 15.
- A trader follows you around. Trade wood for coins, and buy arrows, apples and outfits. You start in green: green shirt, green pants, dark green hood.
- Two villages next to the starting camp (Willowby and Stonebrook), plus one more for each friend in a co-op game, have job boards with 8 jobs: farmer (plant and harvest the village farm), lumberjack, guard, fisher, miner, baker, courier and grocery store. The grocer farms, mines ore, chops wood and gets meat from Murks, stocks the shelves at the village store stall (E), and villagers walk over, take things and pay (veggies 4, ore 5, wood 3, meat 6 coins).
- A narrator calls out chests, enemies, challenges, villages and the time left, with subtitles. It uses the browser's speech voices; pick the voice and pitch (or words only, or off) on the title screen or the pause menu.
- Four mini bosses guard lairs in the corners of the map, each with its own look and attacks: the Frost Golem (stomps and ice shards), the Ember Toad (jumps on you, then spits fireballs), the Thorn King (roots from the ground and little helpers) and the Storm Eye (teleports, lightning lines and spark spirals). Beating one gives a permanent heart and 60 coins. Run away and it heals up. Four warp pads at the starting camp take you straight to each lair, and a pad in each lair brings you back.
- The Dark Beast (500 health) gives off black and purple gas and locks the doors when you enter its room, which is 61 × 61 tiles with low stone barricades to hide behind (they stop its orbs). Its normal attack does 1 heart; its heavy attack takes 4× as long to charge and does 1½. Beating it gives 50 coins. It also has a gloom nova (a ring of orbs in every direction), a shadow dash (a red warning line, then a rush), and at 350 and 150 health it splits into three for 40 seconds (hit any of them; they share one health bar).
- Co-op for up to 8 heroes, on computers or phones (phones get a joystick and touch buttons, and the bow shoots the way you face) (`src/games/survivle/coop.ts`). The host presses Esc, then Play with friends, and gets a code; friends pick Join a friend on the title screen. The host's game runs the world (enemies, bosses, chests, challenges and the clock) and sends it out about 12 times a second over PeerJS, and each friend's hits and arrows go to the host. Multiplayer is for fighting each other: swords and arrows hit other players for the weapon's damage in quarter hearts (a 4-damage sword takes 1 heart), while Murk and boss hits only do ¼ heart. Beating a mini boss or a challenge rewards everyone. The game keeps running while a menu is open, and friends can't save (their hero lives in the host's world).

Saves and narrator settings stay in the browser (localStorage, `survivle-` keys).

## Robopoculeps

A mining game designed by Tim (original code and art). You're in a mine: dig stone, trade it to the shopkeeper in the shop in the wall, and build flying robots that mine for you. Code in `src/games/robopoculeps/`.

- Hold E or Space (⛏️ on phones) next to a rock to mine it. Walk up to the shop and the shopkeeper says "Stars and the moon, sun in the sky, hey baby hey, what do you want?" (with the browser's speech voice, and in a bubble), then the shop opens.
- The shop buys stone ($5), coal ($12), iron ($30), gold ($80) and diamond ($300), and sells robots: a stone-mining robot costs $50, then coal $300, iron $1,000, gold $3,500, diamond $12,000.
- Robots fly to the nearest rock of their ore, mine it, and drop what they carry in the nearest crate (or bring it to you if you have no crates). E by a crate takes what's in it.
- Machines: belts ($5, drag to lay a line), grabbers ($20, pick up from the crate or belt behind them and drop in front), payers ($40, pay the store price for every thing they get) and crates ($30). 1–4 picks one, R turns it, 5 or right-click removes it (you get it back).
- **Infa grabbers** ($750, key 6, Tim's idea): a rainbow grabber that grabs *everything* in the crate (or on the belt) behind it at once, about 7 times a second, and dumps it all in front: into a crate, another infa grabber, a payer (paid in one go) or a belt (one at a time). It holds up to Tim's number, a 1 with hundreds and hundreds of zeros; that's more than JavaScript numbers go up to (about 1.8 × 10^308), so the cap is `Infinity` (`INFA_CAP` in `data.ts`). Big piles show short (1.2K, 3.4M, 5.6B… then 1e40) on infa grabbers and crates.
- **Auto buyer** ($1,500, in the shop's Big stuff, Tim's idea): buys things for you every half second: the priciest robot, upgrade or dynamite you can afford (never the Golden Robot King, and no more robots past 250 so the game stays fast). After you buy it, its shop row is an ON / OFF switch. Saved with the game and shared in co-op.
- Five caves in a row (Stone Hollow, Coal Cavern, Iron Depths, Gold Grotto, Diamond Deep), each blocked by boulders. Dynamite from the shop ($150, $600, $2,000, $6,000) blasts them open and unlocks that cave's robots. Rocks never break, and any number of robots can mine the same rock at once.
- Upgrades: turbo propellers (faster robots) and bigger robot bags. The $50,000 Golden Robot King mines every ore 3× faster and wins the game.
- 💾 saves (localStorage, `robopoculeps-save-v1`); Continue on the title screen loads it. Phones get a joystick, a mine button, and tap-to-build.
- Co-op for up to 4 miners, each on their own phone or computer: the host picks 👥 Play with friends in the menu and gets a code; friends pick Join a friend on the title screen. Money, the bag, machines and robots are shared. Each miner has a colored helmet and a number. The host's game runs the mine and sends it out about 12 times a second; friends walk on their own screen and send their spot, mining, building and shop buttons to the host. Only the host saves.

## Lavalanche

A volcano lava factory idle game (original code and art, drawn in code). Code in `src/games/lavalanche/`; the numbers are in `data.ts`, the rules in `game.ts` (no DOM, so it can be run headless to check the pace) and the drawing in `render.ts`.

- Click (or tap, or press Space) the volcano to scoop lava. Spend lava on 10 workers that make lava for you: Scoop Salamander, Bucket Brigade, Magma Pump, Lava Pipeline, Fire Golem, Obsidian Forge, Lava Dragon, Eruption Engine, Core Drill and Sun Furnace. Each one costs 15% more than the last.
- Buy ×1, ×10, ×100 or Max; Shift-click always buys as many as you can afford.
- Upgrades: every worker doubles at 1, 10, 25, 50 and 100 owned, plus scoop upgrades (Oven Mitts, Hot Hands…) and "everything" boosts. "Buy every upgrade I can afford" in one click.
- Lava bombs fly across now and then: catch one for a pile of lava or a 30 second ×7 Lava Frenzy.
- The volcano grows through 8 stages (Warm Hill to Lavalanche!) with more lava rivers and a darker sky.
- Mega Eruption (from 100M lava in a run): start over with obsidian, each one +2% to everything forever. Perks unlock at 3, 8, 20, 50 and 120 obsidian (Warm Start, Bomb Magnet, Lava Fingers, Never Cools, Mega Pumps).
- Saves in localStorage (`lavalanche-save-v1`) every 10 seconds and on exit; lava made while away (half speed, up to 8 hours) on return. Profiles get "Most lava per second", "Obsidian", "Mega eruptions" and "Lava bombs caught".

## Survivle (Long Edition)

A separate copy of Survivle (`src/games/survivle-long/`, hub id `survivle-long`) with the second half of Tim's handwritten note added. Its saves use `survivle-long-` keys and its co-op codes use their own PeerJS prefix, so it never mixes with the first Survivle.

- The Dark Beast is 3× harder: 1,500 health (was 500), hits harder, attacks faster, and splits three times.
- The Sword of Light (T.S.O.L.) stands in a ring of trees south-east of the camp (a gold arrow points to it). It does 30 damage, and double to bosses (the Dark Beast and the mini bosses). You need 10 full hearts to pull it out.
- Shift changes weapons: sword, bow, spear, and the Sword of Light. Space (or click) uses the one in your hand.
- Raider camps (`world.ts` sites, `long.ts`): a fire with 4 spears with apples on them, tents and a flag. Press E by a spear to take it and its apple. Raiders carry swords, bows and spears, some have armor and shields, big camps have a captain. Their shields break, and so does yours (hold F, right mouse, or 🛡 to block). Armor from the blacksmith, captains and camp loot chests soaks up part of each hit.
- 25 open-world extras (listed in `LONG_FEATURES` in `data.ts` and on the title screen): shrines with spirit orbs and fast travel, watchtowers that fill in the big map (M), a glider, sprint (X), horses, day and night, rain, bombs (G), fire arrows, mushrooms, cooking at any fire, camp loot chests, captains, camp alarms, sleeping raiders (sneak attacks ×3), weapon and shield drops, blacksmiths, healing springs, cold in the snow, ore rocks with gems, falling stars, village elder quests and wolf packs.
- In co-op, the host runs camps and raiders; friends see the raiders and fight them, but camp spears and loot are tracked on each player's own game.

## Tiny Kingdoms

A small real-time castle battle made with the [Tiny Swords](https://pixelfrog-assets.itch.io/tiny-swords) free asset pack by Pixel Frog (the art; code, rules and sounds are original). Code in `src/games/tiny-kingdoms/`, art in its `assets/` folder.

- You are the hero of a little kingdom in a corner of a generated island (110 × 72 tiles). The Black kingdom sits in the middle and sends bigger and bigger attacks (Easy, Normal, Hard). Knock down the Black castle to win; lose when every player's castle falls.
- Pawns chop trees, mine gold and catch sheep by themselves (more go to whatever has the fewest workers). The hero can chop, mine and catch sheep with the sword too.
- Build anywhere there's open grass (B or 🔨, pick a building; it goes right behind your hero, shown green when it fits and red when it doesn't; E, Space or a click puts it down): walls (6 wood a block; placing keeps going so you can lay a long wall; your own units walk through your walls like gates, enemies have to break them), houses (+5 room), mansions (+15 room), sheep farms (2 meat; a sheep every second, up to 12 around it, for pawns to herd; upgrade one for 30 gold and 30 wood into a Super Sheep Farm that makes a sheep "every 0.0001 seconds", which in practice fills its 30 sheep straight away; at most 300 sheep on the map), tiny houses (they "hold 1,000,000,000,000,000 tiny warriors" and train a crowd of 1,000,000 for 1 wood, meat or gold; each crowd is one small warrior on the map with 14 hp and 1 damage, takes no room, and for speed the map fits 30 crowds per tiny house and 90 in all), barracks (fighters, warriors, lancers, giants: 140,000 hp, 1000 times a warrior, but 0.015 damage, 0.1% of a warrior, 40 gold and 40 meat, 3 room; a fighter costs just 1 wood, meat or gold, whichever you have most of, but is small and weak), archery range (archers), towers (shoot arrows), double arrow towers (two towers, two arrows at once, longer range) and a monastery (monks heal). Mansions and double towers are drawn from the pack's houses and towers; walls are drawn in code in the castle colors. The map keeps open ground around each castle. Walk up to a building and press E to train. The castle trains pawns and shoots arrows too.
- Selling: walk up to any of your buildings (not the castle) and press E to sell it, or to sell one of the units it trains (the castle sells pawns, the barracks warriors and lancers, and so on), for half the price back.
- Press 1 (🍖 on phones) to eat: 5 meat heals the hero by 80.
- Playing together, heroes can hit each other's heroes and buildings, castles too (60% of a normal swing); armies and pawns stay friends.
- Computer kingdoms and the Black castle: the title screen has two settings (remembered on the device). **Black castle** On is the usual game, players together against it; Off leaves it out, and then it's everyone for themselves: armies, towers and castles fight other players too, the HUD shows how many kingdoms are left, and the last kingdom standing wins (`Game.foes`). **Computer kingdoms** (0 to 3) take the empty corners, from the last one back (`Game.addBot`). One has no hero: every 1.2 to 3 seconds by difficulty it trains pawns, builds from a plan on its castle's building spots (barracks, houses, archery range, towers, mansions, a monastery), trains warriors, archers, lancers and monks, and once its army is big enough (and not before the Black castle's head start would run out) sends it at the nearest castle of a kingdom it fights, coming home when it's worn down (`Game.botTick`). Computer kingdoms fight everyone, even with the Black castle on, but leave the Black castle itself to the players. In the game's menu the host can add a computer kingdom in a free corner or take one out (its castle, buildings and army go). A friend who joins takes over the computer kingdom in their corner, with its stock and army.
- Hero levels, battle cry and surprises: knocking enemies and their buildings down (your hero counts double, your army's kills count too) gives your kingdom experience; the hero levels up to 10, each level adding 12% health and damage and healing it fully (`Game.giveXp`). `R` (📣 on phones) is a **battle cry**: for 10 seconds the hero and whole army do double damage and run 40% faster, then it recharges for 45 seconds (`Game.cry`); computer kingdoms use it once their attack reaches you. Every 50 to 85 seconds (first after 75) a **surprise** happens (`Game.eventTick`): a treasure chest somewhere away from the castles (shown on the minimap and by an arrow at the screen edge; the first hero to reach it gets resources, 5 soldiers, a level, or a full heal and a ready battle cry), a 30-second **gold rush** (pawns' loads count double), or a big herd of wild sheep. With `?debug`, `__tk.startEvent('chest' | 'rush' | 'herd')` starts one now.
- **The Black King's letters** (Tim's pick from the hooks list; `letters.ts`): 38 seconds before the first two attacks, and then before every other one, he sends a rude letter (T, or tap the paper; alone, the game waits while you read). Each has three answers, and the answer picks how he attacks (`Game.answerLetter`): furious (60% more soldiers, half health), giggles (25 seconds later, fewer), scared (half as many, tougher), sneaky (a small attack right now), gift (supplies for every kingdom), sheep (sheep instead of half the soldiers) or champion (Sir Stompsalot alone; 80 gold for beating him). No answer makes him grumpy: 25% more. His next letter starts with what he remembers. With friends the first answer counts. `npm run letters-check` plays each plan.
- Army orders (Q or the button): Follow me, Guard castle, Attack! (march on the Black castle).
- Keyboard (WASD, Space or click to swing, Shift to block, 1 to eat, B, E, Q, Esc) and touch (stick plus Swing, Use, Block, Army, Build, Eat buttons).
- Play together with up to 4 players, each with their own kingdom and color in a corner: Esc → Play with friends gives a code, friends pick Join a friend on the title screen. The host's game runs the island (`game.ts`) and sends snapshots about 12 times a second through the shared `src/games/coop/` module (PeerJS prefix `trom-tiny-kingdoms-`); friends send their stick and buttons and draw the snapshots smoothed (`render.ts`). Attacks get bigger with more players.
- No saves (a game is 15–25 minutes); best winning times per difficulty are kept in localStorage (`tiny-kingdoms-best-<difficulty>`).
- Asset license: free for personal and commercial use, credit welcome (shown on the title and help screens). The pack may not be redistributed or resold on its own, so only the pictures the game uses are here, not the whole pack.

## 2p Games

A little collection of party games designed by Tim on a handwritten page (code in `src/games/2p-games/`). Up to 8 players, hosted the Factori-owen way (`2p-games/net.ts`, a copy of the Explorer one with 8 slots): **Host a game** lists it in the `hosts` collection with `game: '2p-games'` and the mini game's name in `world`; friends pick it under **Join a game**, wait in the lobby, and the host presses Start. In games with bots the host picks how good they are in the lobby: Really easy, Easy (the default), Mid or Hard (`BOT_SKILL` in `knights/sim.ts` and `bedwars/sim.ts`: damage, swing speed, reach, how far they notice you, walk speed, how long before they attack, and what they buy). The choice is remembered on that device. People who join a Knight Battle or Bed Wars after it started watch.

- **Factory** (`factory.ts`): makers make gold (a banana 1 gold every 2 seconds, an apple 2 every 3, a cat, a dragon…, 19 in five rarities). Buy a Wooden, Silver, Golden or Diamond crate, open it and pick 1 of 3 makers. Each maker upgrades 8 times. 12 slots; sell a maker to make room. First to buy the 100,000-gold Golden Trophy wins. Everyone runs their own factory; the host keeps the scoreboard and calls the winner.
- **Knight Battle** (`knights/`): blue team at the bottom against red team at the top (red players see the field flipped, so their own heart is always at the bottom of the screen). Every hero has 6000 health and one life: when you're knocked out you're out, and a team loses when all its heroes are out (or all its big hearts, 1000 health each, are broken). You're a knight (72 damage, knockback) like the Tiny Kingdoms hero, and use its Tiny Swords art. At your castle, pay 10 gold to switch class (knight, archer, monk, lancer), buy armor (stone 15% less damage, iron 40%, gold 55%, diamond 70%) and meat. Build on your side: walls, the Infinite Gold Block (10 gold, never breaks unless you sell it, everyone walks through it, stops enemy arrows), houses, barracks, archery range, monastery and towers. No sheep farm here: hit wild sheep in the middle for meat, and eat it to heal. Warriors attack, guard your heart or follow you. Every 5 minutes a mystery box falls in the middle and gives a random weapon enchantment (freezing, burning, zapping or poisoning) until you're knocked out. T taunts. Knocked out, you become a ghost who watches. Bots can fill empty spots. The host runs `knights/sim.ts` and sends snapshots 20 times a second.
- **Bed Wars** (`bedwars/`): a 3D blocky game drawn with three.js, from two of Tim's pages. Everyone starts on a round glass waiting platform with a coloured pad for each team; walk to a colour and press F (or click) to join (Red, Blue, Green, Yellow, Purple, Orange, 2 players each). You can change your name there or from the menu. Bots and anyone who didn't pick fill the emptiest teams when the host presses Start (Enter). Six base islands sit round the middle, a diamond island between each pair (a diamond every 20 seconds) and an emerald island in the middle (one every 40 seconds). Each base has a shelter with an iron & gold spawner (1 iron a second, 1 gold every 5 seconds) and the two shopkeepers inside, a bed in front, and a golden apple chest behind it that never runs out, unless another team opens it, then it's empty for the rest of the battle. Iron & Gold Shop: wood ×2 6 iron, wool ×8 2 iron, axe 8 iron, wood sword 5 iron (4 damage), stone sword 12 iron (6), bow 3 gold (5, about 1 block of knockback), arrows ×6 2 gold, TNT 5 gold, golden apple 3 gold (heals 4 hearts), flint & steel 5 gold. Diamond & Emerald Shop: diamond armor 20 diamonds (40% less damage), diamond sword 5 diamonds (8.5), obsidian 4 diamonds, team upgrades Protection 6 emeralds (20% less damage), Sharpness 12 (50% more damage), Knockback 8 (70% more), a shield 20 emeralds (hold M to block attacks from the front, walking slower), a spawner capturer 25 emeralds (click a diamond or emerald spawner with it so only your team can pick up from it) and a canceller 10 emeralds (frees it again). 10 hearts each; a punch does half a heart. Beating someone gives you their resources and one random thing from their inventory. While your bed stands you respawn after 5 seconds; once it's broken it's sudden death. Players who are out are ghosts for 3 seconds, then go to a battle arena high in a corner, where they can fight each other, and the never-ending parkour course that leaves from it (`parkour.ts`: jumps, ladders, cobwebs, pressure plates that pop out a glass bridge, and pistons that go up and down; each player's course is built on their own computer). Leather armor (10 iron, Iron & Gold Shop) comes in any of 10 colours, team colours too, so you can blend in: your clothes and name tag take that colour, and you take 20% less damage. Night comes every 6 minutes (a "day") for a minute and a half: the sky goes dark and wild phantoms (flying creatures with green eyes, `Phantom` in `sim.ts`) swoop at anyone who isn't inside their own shelter, half a heart a bite; hit them or shoot them. Press F next to a wild one to jump on and fly it where you look (W faster, S slower, F to jump off); fly it onto your own bed and it falls asleep, the next night it wakes up tamed (hearts) and circles your base, swooping at enemies within 16 blocks (a heart a bite). It has 20 health; beaten, it rests in your bed for 3 minutes (if the bed is broken, resting and sleeping phantoms leave). Two grown-up tamed phantoms have a baby after a day and another every 6 days; a baby practises dives for a day, then fights. Bow hits knock you back about 1 block. Bots give up on someone they've chased for a few seconds (longer on harder levels), sometimes head to a diamond island, and most go home at night. Only blocks players placed (and beds) can be broken. Controls from Tim's pages: left click places a block or hits (and places at the edge in front of you when you point at nothing), right click breaks (hold) or shoots the bow (hold and let go), Z or Space jumps, B crouches (slower, can't fall off), E eats, T taunts (only enemies see it), M holds up the shield, ; opens the 30-slot inventory, 1–0 or Shift picks the hotbar slot, F trades or opens a chest. Phones get a stick, look-by-dragging and buttons. The host runs `bedwars/sim.ts` (rules and bots) and sends snapshots 20 times a second plus the blocks that changed; each player walks their own body on their own computer and sends where they are.
- **Steal!** (code in `src/games/steal/`, run as a 2p Games mode with its own card in the hub at `#steal`, from one of Tim's pages): a Bed Wars-looking survival game in a 300 × 300 × 300 block world for up to 6 players (bots fill in, same four bot levels). Everyone starts with 3 hearts 💖; beating another player steals one (+1 for you, −1 for them), and running out puts you out (you fly around and watch). The last one with hearts wins. One random player secretly does double damage, revealed on the end screen. Dying without being out: you come back at your spot after 4 seconds, everything you carried is left on the ground, you're slower for 5 minutes (85%, then 15% slower for each extra death in that time, down to 35%) and a beam of light in your colour shows where you are to everyone (bots too) for 5 seconds. The world (`world.ts`) is made 16 × 16 columns at a time, the first time something looks at them, from the seed, so every computer makes the same world and the host sends only changed blocks: hills, snowy mountains, water lakes, lava lakes rimmed with obsidian, caves (lava at the bottom), coal, iron, gold and diamond ores at Minecraft-like depths, trees, sugar cane by the water and 4 villages (houses, a smithy with a furnace and crafting table, a well, chests with loot, villagers). The renderer builds 16-block cubes near the camera only. Mining gives you what you mined (Minecraft-style tool tiers and break times, `items.ts`); crafting uses Minecraft amounts (planks, sticks, crafting table, wood/stone/iron/diamond tools and swords, furnace, bow, arrows, shield, iron and diamond chestplates, golden apple, and the map: 5 sugar cane, 1 feather, 2 stone) from a recipe list (C); smelting at a furnace with coal or wood as fuel (ores, sand to glass, meat). Chickens (feathers, chicken), cows (leather, beef) and pigs (pork) roam in the day; zombies, skeletons (shoot arrows) and spiders come out at night and live in caves; zombies and skeletons burn in the sun. Feed a wolf meat or a bone to tame it: it follows you, teleports to you if left behind, and fights whoever you fight or whoever hurts you. A day and night is 8 minutes. Health comes back slowly, faster with food (E). Controls are Bed Wars' except the mouse buttons are the Minecraft way round, so you never place a block you just mined by accident: left click hits, or mines while held; right click places (hold to keep building), eats, feeds a wolf, opens a crafting table or furnace, or shoots the bow. Plus C craft, N map, Q drop, I inventory. Swimming up against the shore hops you out of the water. Auto jump (off by default, saved on the device) hops you up one-block steps as you walk into them: turn it on with J or the button in the menu (☰ on phones).

## Musitions

A music-making sled game designed by Tim on a handwritten page (original code, art and sounds). Code in `src/games/musitions/`.

- Draw lines by dragging, or tap to put down dots that join into a line (🧲 snap, on by default, puts taps right on a note and a beat). Lines only run left to right.
- A kid on a sled rides the lines at a steady speed. Each time the sled crosses a beat line while riding, it plays the note it's on: 15 colored note lines labeled C D E F G A B, from middle C up two octaves. In the air it's quiet, so jumps and gaps are rests.
- A line that climbs steeply (steeper than 2.4 up per 1 across, or straight up) gets a spring: it jumps the sled up onto the high part. Steep drops are cliffs the sled falls off. Falling off the bottom ends the ride.
- Score: "the more like a normal song, the more points". Each note scores against the one before (steps +10, skips +8, leaps +5, repeats +4 but three-plus in a row −3, huge jumps −5, a short rest +5), plus end bonuses: ending on C, a tune shape that comes back (even higher or lower), using 5+ notes, mostly smooth steps, and length. 1–5 stars from Noisy to Hit song!
- Tools: Draw, Move (or two fingers, mouse wheel, arrow keys), Erase, Undo, Clear, four instruments (bells, piano, flute, robot, all Web Audio), three speeds, and 🎼 to load the starter song.
- The song and settings are kept in localStorage (`musitions-song-v1`, `musitions-settings-v1`), with the best score in `musitions-best`.

## Archenimys

An archer tower climb designed by Tim on two handwritten pages (original code, art and sounds). Code in `src/games/archenimys/`.

- Climb 50 stages of a tower. Beat every monster on a stage and the stairs at the top open; walk onto them to go up (with friends, a 5-second countdown starts once one archer is on the stairs). Stages get harder faster as you climb (`hpScale`, `dmgScale` in `data.ts`).
- Monsters: **Boom Pot** (a fast teapot with a fuse that blows up for 33 damage at first when it gets near you, or when it gets destroyed), **Sharp Cactus** (a fan of thorns), **Acid Stew** (a mostly black, a little gray pot of bubbling green goo; its spit leaves a splotch for 5 seconds), **Snapping Crab** (dash and pinch), **Sharp Crab** (green; shoots thorns all in a line, aimed where you're heading) and the **Enchanter** (enchants the monster nearest it with Protection, Sharp Attacks, Speed or Regrowth; walk near it and it says what it did).
- A boss every 5 stages: the Crab King and Teapot Titan (both fast), Thornlord (dense fans and double rings of thorns) and the Witch Cauldron take turns. Stage 50 has all four at once, then the Archenemy with all their moves. Beating it opens **World 2**: 50 more stages on a new map with twice the monsters, much tougher monsters and bosses, bosses that call twice as many of their kind all over the floor, and upgrades worth 1.6× with better odds.
- Chests: before each boss a loot chest (a lucky pick, never Common) and a health chest (Heal to full, or +½ full health and +25 max health); every 10 stages a **Mythical chest** (3 Mythical cards).
- Levelling up shows 3 cards whose quality word counts up Common → Uncommon → Rare → Epic → Legendary → Mythical. 26 permanent upgrades (`UPGRADES` in `data.ts`): Mythical only rolls its own 7 (Phoenix Feather, Arrow Rain, Thunder Bow, Giant Slayer, Splitting Arrows, Golden Quiver, Burning Aura), and every other quality has at least 8. Tasty Bone (from Common) adds a wolf that bites monsters. Picking one again stacks. You can't be hurt while choosing; alone, the tower waits.
- Aiming: zoomed out, the mouse locks onto the reachable enemy closest to the cursor (in range, no pillar in the way; marked with a yellow ring), and touch aims at the closest reachable one. X zooms in: the camera follows you and you shoot straight out where the mouse points. On phones the top-right button is a pause button (it pauses when playing alone) with Zoom in / Zoom out.
- Archers switch between bow and sword (Q); the sword swings a wide arc for more damage. A shield (hold right click, Shift or E) blocks 95% of damage while its bar lasts, but you move slower and can't attack.
- 2 to 4 players, each an archer or a monster (any of the six). Monster players attack with click or Space, switch with Q or 1–6, and when knocked out come back 5 seconds later as a different monster. Archers who go down come back on the next stage if another archer makes it.
- Hosting works like M.D. (`archenimys/net.ts` is a copy with `game: 'archenimys'`): Host a game (or Shift+Esc, from the title or during a game) lists you in the `hosts` collection; Join a game searches that list every 3 seconds and connects over WebRTC. The host's game runs the tower and sends it out about 15 times a second; each player moves their own body.
- Keyboard and mouse or touch (stick on the left; shoot, shield and bow/sword buttons on the right; attacks aim at the closest monster).
- Best climb is kept in localStorage (`archenimys-best`, counted across both worlds).

## Antpoculeps

An ant evolution game designed by Tim on a handwritten page (original code and art, all drawn in code). Code in `src/games/antpoculeps/`.

- You start as an egg in a big back yard (4,200 × 4,200, made from a seed in `world.ts`): big trees whose canopies go see-through when you walk under them, plants, little beaches around water puddles, big leaves, flowers and grass. Tree trunks block you; water slows you down (bigger ants wade better).
- Roll over food (crumbs, seeds, berries, sugar cubes, cookies, apple slices) to fill your food bar. The egg hatches by itself into a Baby Ant; after that a glowing Evolve button (or Enter) upgrades you through 20 ants: Baby, Worker, Black, Red, Fire, Sugar, Carpenter, Leafcutter, Weaver, Bullet, Army, Soldier, Bulldog, Trap-Jaw, Crystal, Thunder, Lava, Shadow, Galaxy and the huge Cosmic Ant at level 20 (`STAGES` in `data.ts`). Each is bigger, tougher and bites harder, with its own look (flames, a leaf, crystal, lightning, glowing lava, stars).
- Walk with the arrow keys (or hold the right mouse button to walk toward the pointer, or the stick on phones). Bite any ant at any stage (Space, click, or the BITE button on phones). Destroyed ants drop meat, more for bigger ants. Wild ants wander and eat, and only chase you if you hurt them or get way too close; they give up after 20 seconds (`CHASE_TIME`) and stay calm for a few seconds after.
- An ability every 5 levels (Tim's page 3, `ABILITIES` in `data.ts`, buttons at the bottom right): 💨 Dash with Q (level 5), 🧲 Big Magnet with W for 10 seconds (level 10: food from far away flies to you), 💥 Jump Slam with E (level 15: hurts and knocks back every ant around you) and ☄️ Super Slam with R (level 20: a much bigger, harder slam). Each has a cooldown. Enter evolves (and rebirths at level 20), since E and R are abilities now. You heal a little every second. Dying drops you 3 levels.
- Cheat: hold J and K together to level up instantly (once per press, up to the Cosmic Ant). In someone else's yard it asks the host's game, like Evolve does.
- At level 20, fill the food bar once more to rebirth: back to an egg with 1.25x power, then 1.5x, 1.75x and so on forever (gold stars circle reborn ants).
- Up to 6 players, hosted the Factori-owen way (`net.ts`, a copy of Explorer's with `game: 'antpoculeps'`): Host a game on the title screen (or Esc → Open to join) lists your yard in the `hosts` collection; friends pick it under Join a game and connect over WebRTC. The host's game runs the yard and sends it out 15 times a second; friends move their own ant and send where it is. Each player keeps their own progress.
- Progress (level, food, rebirths) is saved in localStorage under `antpoculeps-save-v1`, solo or in someone else's yard.

## Starpoculeps

A space asteroid-mining idle game in the incremental genre, a space cousin of Robopoculeps (original code and art, all drawn in code). Code in `src/games/starpoculeps/`: numbers in `data.ts`, rules in `game.ts` (no DOM), drawing in `render.ts`.

**Blast Run** (`run.ts`, no DOM besides its two draw helpers): the BLAST RUN button flies your own ship through a 50 second shooter that ends with the Space Dragon. Drag, mouse or arrow keys move, it shoots by itself, and Nova clears the screen. The crew you hired flies next to you. Winning builds one of five ship parts one tier up, and each level adds 10% to everything you earn (`PART_BONUS`).

- Tap the asteroid for $ (Space works too); 15 taps crunch it for a bonus and a new one floats in.
- 11 machines that mine for you, from the Pebble Drone to the Galaxy Harvester. Each one costs 15% more than the last. ×1 / ×10 / ×100 / MAX buttons, and Shift-click buys as many as you can afford. Small ships orbit the asteroid firing beams; big machines hang around the edges.
- 88 machine upgrades (each doubles a machine, unlocked at 1, 10, 25… owned) and 8 tap upgrades. "Buy all" buys every one you can afford.
- 7 sectors (Home Belt, Red Rubble, Ice Rings, Gold Nebula, Crystal Cloud, Plasma Storm, Void Edge), each doubling everything, then build the Golden Asteroid to win (about 2 hours of good play).
- Golden comets fly past every minute or two: tap one for a pile of $, a ×7 frenzy or ×25 mega taps.
- Warp (after $10 Million in one trip) starts over for Stardust: +10% to everything per Stardust, forever.
- Your fleet mines at half speed while the game is closed, up to 8 hours.
- Saves in localStorage under `starpoculeps-save-v1` every 5 seconds. Profiles get "Most $ mined", "Farthest sector" and "Stardust".

## The hub: profiles, O-Bucks, stats (`src/hub/`)

Owen's design (pages 2 and 3 of his notes).

- **First page**: Create profile, Log in, or Play as guest (guest doesn't save). A profile is a made-up username (3–16 letters, numbers or _, like pizzalover) and a made-up password (at least 4 characters, not the username, not something like 1111 or 1234). No email. A taken username is refused. Passwords are deliberately not checked against other players' (saying "taken" would hand out a working password, and checking would mean storing passwords in a comparable form). Behind the scenes it's a Firebase Auth email/password account with a made-up address `<username>@players.games.trom.dev` and the password prefixed (so Firebase's 6-character minimum never bites); Firebase stores it hashed. Needs the Email/Password provider switched on in the Firebase console.
- **Cloud saves** (`sync.ts`): games keep saving to localStorage as before; a signed-in profile mirrors every localStorage key (except `hub.*`) to `profiles/{uid}/saves` in Firestore (chunked at 200k characters), every 30 s, on leaving a game and when the page hides. Logging in on another device copies them back. A new profile adopts whatever is on the device (including guest play and saves from before profiles existed); logging out empties the device; guest play starts fresh.
- **O-Bucks**: the special currency for all games. Owen gives them out on the profile page with his code (1423513) and an amount (up to 1000 at a time). Spend them on profile items (faces, name colours, badges: `items.ts`), or in Robopoculeps' shop for $ (1 O-Buck = $500).
- **Stats** show on the profile page under each game.
- **Picker**: two big cards to a row going down the page (Tim: "rows of 2 games, going down"), on phones too, grouped by kind and shuffled inside each group every visit, with search, a Credits button, and sometimes rain or snow (`weather.ts`). The 🎨 button in the corner switches the background between the cabin and plain gray (kept per device in `hub.bg`).
- **Card scenes** (`src/launcher/scenes/<game id>.webp`, 960 × 640; `scenes.ts`): the big picture on a card tells the game's story and doesn't have to be a real moment from it (Bauk, bauk! is your farmer holding a basket of eggs). Adding the file is all it takes; a game without one shows its small `art` from the registry. People in them are our blocky people, with no words in the picture. Made with ElevenLabs' image maker.
- **Games you like and Played before** (these two rows scroll sideways, two cards at a time) (`src/launcher/mylists.ts`, Tim's ask): 🤍 on any card puts that game in the top row, and every game you've opened goes in the second row, newest first (a liked game is only in the top one). ✕ takes a game out of both, and it stays out until you like it again. The games stay in their own rows below too, and those are the ones search looks through. Saved in `games-picker-v1`, so it goes with a profile. Games played before this existed count if the profile has stats for them or the device has their save.

For games (`import ... from '../../hub/account'`; all do nothing for guests):

```ts
recordStat('tic-tac-toe', 'Wins');            // adds 1 (or recordStat(id, label, n))
recordBest('archenimys', 'Highest stage', 23); // keeps the highest
getStats('tic-tac-toe');                       // { Wins: 12, ... }
getCoins(); await spendCoins(5);               // O-Bucks
playerName();                                  // username, or null for guests
```

Games that call `recordResult()` from `src/stats.ts` (Tic Tac Toe) get Wins / Losses / Draws on the profile automatically: the hub listens for its `games:result` event.

Rules: `profiles/{uid}` and its saves are readable and writable only by that profile (signed in with a password, not anonymously).

## Develop

```
npm install
npm run dev
npm run build
```


### Playing together (`src/games/coop/`)

Shared by the games that got co-op later (Robopoculeps first): `net.ts` is the PeerJS link (each game passes its own code prefix, up to 4 players), `session.ts` gives each player a slot (0 is the host) and turns away a fifth player, and `ui.ts` has the Play with friends panel and the badge with the code and the players' colored numbers. To try it on one computer, run a PeerJS server (`npx peerjs --port 9000 --path /myapp`) and open the game with `?peer=localhost:9000/myapp`.
## Emberwild

An open-world adventure with block mining and building and factory automation. Original code, art and sounds. Code in `src/games/emberwild/`.

- A 340 × 340 tile land generated from a seed: meadows, deep forest, snowy peaks in the north, desert in the south, lakes and rocky highlands. Fog of war, a minimap and a full map (M).
- Mine and chop by holding click (or tap and hold): trees, rocks, coal, copper, iron and sky crystal seams. Mining a seam uncovers its vein. Place blocks (planks, stone bricks, glass, cobblestone); cobblestone fills shallow water to make paths.
- Craft in your bag (Tab): pickaxes and swords in three tiers, a bow and arrows, campfires, lamps, furnaces, belts, drills, assemblers and chests. Cook roasts and stew at a campfire.
- Automation: drills on a vein dig forever and push ore out of their arrow side; belts carry things (and you); furnaces take ore and fuel from belts; assemblers make any picked recipe; chests collect. R turns machines.
- The goal: four Ember Beacons (meadows, deep forest, desert, snowy peaks) each guarded by three Rustguards and each asking for a load of goods. Relighting one gives a heart, an Ember core, a map reveal and a travel point. With all four lit, craft and place the Sky Engine to win.
- Explore: 9 waystones to wake and travel between, 48 treasure chests (hearts, gear and relics: Swift boots, Otter fins, Ember lantern, Wind kite), stamina for sprinting and swimming, day and night. Bramblebacks roam; gloomlings come out at night but keep away from lamps, fires and lit beacons. Knocked out, you wake at your last campfire or waystone.
- Keyboard and mouse, or touch (stick, buttons, tap to mine and build). Saves in localStorage under `emberwild-save-v1` (autosave every 45 seconds).
- Co-op for up to 4 explorers, each on their own phone or computer: the host picks 👥 Play with friends in the menu and gets a code; friends pick Join a friend on the title screen. The world, machines, beacons, chests and creatures are shared; each explorer has their own bag, hotbar, hearts, relics and campfire to wake at, and wears their own color with a number overhead. Creatures go after whoever is closest. The host's game runs everything (it swaps each friend's hero into the game to mine, fight, craft and use machines for them) and sends the world out about 12 times a second, with tile changes as they happen and machines 4 times a second. Friends walk on their own screen. Only the host saves, and friends' heroes start fresh each time.

## M.D. (Monster Dungeons)

A blocky action dungeon crawler. Original code, art, monsters and sounds. Code in `src/games/md/`.

- **Camp (Hearthstead):** four traders. Bram the Weaponsmith sells melee weapons and bows, Tilda the Armorer sells armor, Old Pip the Peddler sells plain, fire, frost and boom arrows, Fizz Bombs and Mystery Crates (a random piece of gear you don't own), and Mira the Mystic sells artifacts. The mission table by the fire opens the mission map.
- **Mission map:** five dungeons on a parchment map, each unlocked by clearing the one before: Mossy Crypt, Shroom Hollow, Frostdeep Halls, Cinder Forge and the Obsidian Throne. Each shows its monsters, its guardian and the reward.
- **Dungeons:** generated fresh each run from rooms and corridors, with torches, pillars, pools of water, ice or lava, crates and barrels to smash, and chests with coins, supplies, special arrows and sometimes new gear. The last room holds the guardian; beating it opens a portal home. M shows the dungeon map and a minimap sits in the corner.
- **Monsters:** Mosslings, Lantern Monks, Sporecaps, Rustknights, Gloomwings, Frost Wisps and Cinder Hounds. Guardians: Old Boulderback, Queen Puffshroom, the Frozen Warden, Magmajaw, and the final boss, the Hollow Crown.
- **Melee weapons:** Rusty Sword, Twin Daggers, Sickle, Long Spear, Battle Axe, Scythe, Frost Glaive, Thunder Hammer, Obsidian Cleaver, Ember Blade and Dragonfang. With nothing equipped you punch.
- **Bows:** Shortbow, Heavy Crossbow, Fan Bow, Thornspike Bow, Starlight Bow, Dragonbone Longbow, and two auto-fire bows (Rapid Repeater, Storm Bow) that shoot by themselves when an enemy is close.
- **Armor:** Traveler's Tunic, Scout's Cloak, Leather Jerkin, Chainmail, Shadowweave, Mossguard Plate, Knight's Plate, Obsidian Plate and Dragonscale Armor (lavaproof).
- **Gold and diamond:** every new item (bought, from a chest or a Mystery Crate) has a 0.5% chance to be Golden and a 0.05% chance to be Diamond. They glow and recolor (gold or diamond blades, bows, helmets and trims) and have much better stats.
- **Artifacts** (keys 1–3): Healing Totem, Gust Horn, Thunder Charm, Ghost Boots, Ironhide Charm and Firework Crown.
- **Controls:** WASD walk (you turn the way you walk), mouse aims the bow, Space melee attack (the weapon is held and swung from the right hand), click or hold Shift to fire the bow, click a monster to lock on and . (period) to stop, Z/X/C the 3 artifacts, right click or V dodge roll, Tab switch arrows, Option/Alt drink the Healing Draught, B bomb, E use, Ctrl or I inventory, M map, Esc menu. The HUD has only the 3-artifact row at the bottom. Settings pick where bows aim (mouse, in front, nearest enemy) and turn auto-fire on or off. Phones get a stick and buttons, with auto-aim.
- **Fire and ice:** fire weapons and arrows (Ember Blade, Dragonfang, Dragonbone Longbow, fire arrows) burn and do +60% damage to ice monsters (Frost Wisps). Ice ones (Frost Glaive, Rimeblade, Glacier Bow, frost arrows) slow enemies for 3 seconds and do +60% to fire monsters (Cinder Hounds, Lantern Monks).
- **The set levels:** the equipped weapon, bow and armor each level from 1 to 100, and only from beating mobs (1 xp, guardians 20) and opening chests (5 xp). Each level adds damage and speed (up to ×3 damage and 35% faster at Lv 100), a bit of melee reach (+20%) and barely any bow range (+6%). Armor gets more block and healing.
- **Difficulties:** I to VIII on the mission map. Each one unlocks per dungeon after beating the one before it there. Higher numbers mean more monster health, damage and numbers, and better loot: more coins and reward, more gear in chests, found gear starting at a higher level (up to Lv 28 on VIII), and more xp.
- **Hero level and enchanting:** the same xp also levels your hero (up to 100). Each hero level is an enchant point. In the inventory, every item has ✨ Enchant: up to 3 enchantments per item, each with tiers I–III (1, 2 and 3 points). Melee: Keen Edge, Swift Strikes, Wide Sweep, Wildfire, Chilling, Lifesteal. Bows: Power Draw, Quick Nock, Piercing, Flame Tips, Frost Tips. Armor: Toughness, Quickstep, Mending, Nimble. Taking enchantments off gives the points back.
- **Story:** an original storyline (`story.ts`): a prologue about the Hollow Crown and its four shards, a scene before and after each dungeon told by the camp traders, and an epilogue after the final boss. Scenes play once (Space/Enter next, Esc skip) and can be replayed from Esc → Story so far. Trader greetings change as the story moves on.
- **Length and speed:** dungeons have 16 to 20 areas (about 5–10 minutes each). The world is drawn at half resolution with hard pixel edges for a blocky look and far less work per frame; the minimap is its own small canvas redrawn a few times a second.
- **Outdoors and indoors:** every dungeon starts outside and mixes outdoor areas (grass, snow or ash in each dungeon's colors, hedges, trees, flowers and daylight) with indoor stone rooms. The guardian's room is always indoors.
- **Lava:** stepping on lava sets you on fire. You burn for a few seconds (damage over time, no knockback) instead of taking one big hit. Dragonscale armor still makes you lavaproof.
- **Reviving:** on a team, a fallen player stays down until their teammate stands next to them and holds E for 1.5 seconds (or 30 seconds pass).
- **Weapons:** 27 melee weapons and 15 bows and crossbows, including the 20 added later: Bone Club, Coral Cutlass, Spiked Mace, Shadow Katana, Moon Sickle, Frostbite Daggers, Cinder Claws, Venom Spear, Thunder Pike, Blizzard Axe, Magma Axe, Soul Scythe, Crystal Greatsword, Volcano Hammer, Hunter's Longbow, Twinstring Bow, Ember Crossbow, Frost Repeater, Thunderclap Crossbow and Phoenix Bow.
- **Healing Draught:** you carry at most 1, and a new one brews every 20 seconds after you drink it. Traders don't sell them.
- **Saves:** Esc → Save, Load or Save & quit, with 3 save slots that keep coins, all owned gear, artifacts, arrows and cleared dungeons. The game also autosaves for Continue.
- **Team play (up to 4 players):** built like Factori-owen. Esc → Open to join lists your game in the shared `hosts` collection (tagged `game: 'md'`); a friend picks Join a friend on the title screen. WebRTC carries the game, and the host's game runs monsters, loot and the level. Each player keeps their own gear and coins. Monsters chase the closest player; a fallen player is revived by any teammate (hold E next to them), and if everyone falls the host picks what's next.
- Saves in localStorage under `md-save-v1` (settings under `md-settings`). Falling in a dungeon sends you back to camp with everything you found.

## Mob Delvers

An action dungeon crawler made from Tim's kid's notes. Original code, names, monsters, bosses, art and sounds. Code in `src/games/mob-delvers/` (started from a copy of M.D.).

- **Camp and mission map:** you start at camp with a campfire, tents and the mission table. The mission map has camp in the middle and 8 missions around it: Ruined Village, Pumpkin Trail, Canyon of Doom, Ember Mines, Great Halls, Deep Caves, Fizzler Creek and The Void Realm. Beat the Ruined Village first, then play the rest in any order.
- **Difficulties 1–10:** every map starts on difficulty 1. Beating difficulty 1 on a map opens all 10 difficulties on that map.
- **Harder and longer at higher difficulties:** on top of the higher monster level, D10 monsters have about 5.6× the health and 3.3× the damage of D1, there are more of them per room, more come enchanted, and missions get up to 6 more areas. Every mission is 20–26 areas long.
- **Surprise mini-bosses:** any mission can have a Void Stalker, Ember Golem or Hex Lord waiting on the way (35% on D1 up to 89% on D10, with a chance of a second one from D7). The mission map shows the odds.
- **Half outside:** the first half of every level is outdoors, then you go into the dungeon for the second half and the boss.
- **Modes:** Easy and Normal from the start, Hard after beating The Void Realm, Nightmare after beating it on Hard. Higher modes and difficulties have tougher mobs (Hard and Nightmare add enchanted mobs) and better drops.
- **Power and drops:** gear never levels up. Your power is (sword level + bow level + armor level) ÷ 3, and each drop's level is rolled from your power, the mode and the difficulty, using the formulas and max-level tables from the notes (`dropRange` in `data.ts`). The mission map shows the drop range before you start. Drops are at least level 3 from difficulty 3 and at least level 6 from difficulty 6. Beating a mission always drops gear, and sometimes an artifact. In co-op each player gets their own drop, rolled from their own power.
- **Inventory (Shift):** 6 slots (bow, sword, armor and 3 artifacts) plus all your items. Shows your power, each item's level and how it compares with what you have on. Salvage gives back enchanting points.
- **Enchanting:** one point per hero level. Every item has 3 random enchantments to pick from, each with tiers I–III (1, 2 and 3 points). Every enchantment has its own picture (`enchart.ts`). Besides the stat ones there are 10 effect enchantments you can see happen: bows get Boom Shot (every 4th arrow sticks in and explodes 3 seconds later), Chain Zap, Seeker and Bounce Shot; swords get Thunder Strike (every 5th hit), Whirlwind (every 3rd swing spins), Frost Bite (freezes) and Shockwave (every 4th swing); armor gets Frost Nova and Blast Back (when you get hit).
- **Souls:** beaten mobs drop souls (up to 100). Soul artifacts use them: Soul Beacon (beam), Soul Mender (heals near you) and Soul Quiver (3 bouncing soul arrows).
- **Artifacts:** Soul Beacon, Healing Totem, Hay Bundle (a llama ally), Old Bone (a wolf ally), Soul Mender, Firework Arrow, Charm Medallion (5 mobs fight for you for 10 s), Soul Quiver, Fire Quiver, Poison Quiver, Gust Horn, Thunder Charm, Ghost Boots and Ironhide Charm. Artifacts have levels too.
- **Weapons:** 26 melee weapons, 15 bows and crossbows, and a set of armors.
- **Mobs:** shamblers, rattlers, gloops (split in two), fizzlers (hiss, then explode), bog riders, marauders, armored shamblers and rattlers, hexers (enchant other mobs) and the loot hog (chase it for gear). Mini-bosses: the Void Stalker (blinks behind you), the Ember Golem and the Hex Lord. Final bosses: the Gloomguard in the Deep Caves and Nyxwing, the Void Wyrm, in The Void Realm.
- **HUD:** a big 100 HP heart (armor adds more), soul bar, power and hero level, the artifact bar with soul costs, and damage numbers over everything you hit.
- **Controls:** WASD walk, Space melee, click or F bow, Z/X/C or 1/2/3 artifacts, Q or Alt potion, V or right click roll, E use, Shift inventory, M map, Esc menu. Phones get a stick and buttons.
- **Team play (up to 4 players):** built like Factori-owen. Esc → Open to join lists your game in the `hosts` collection (tagged `game: 'mob-delvers'`); friends pick it from Join a friend. The host's game runs the level over WebRTC; each player keeps their own gear.
- Saves in localStorage under `dv-save-v1`, with 3 save slots.

## A New Island 2

Tim's handwritten sequel to A New Island (`src/games/a-new-island-2/`, a copy of the first game's engine, look and controls).

- **Opening cutscene**: you sail away from the first island with the Master Sword; gloom rises out of the sea and throws itself at you, you strike it, but the ship is damaged and sinks just as you reach the Power Island.
- **30 seconds** of free play, then Gloomando the Gloom Dragon forms, swings its claw, gets struck and falls into a puddle of gloom. **10 seconds** later: the white speck on your right hand ("It's… not… coming… off!"), and Samuel, protector of the Lost Islands 700 years ago and now stuck in the Master Sword, tells his story. You pick up the Power Stone from the puddle and put it on the sword: on the Power Island every enemy has 3x health and the Master Sword does 3.15x damage (63).
- **5 quests** (rescue Orrin, clear Gravel Camp, 6 sunpetals, seal 3 gloom vents, the Knight Captain), each +1 heart from 15. Then the gloom wall at the coliseum gate fades.
- **The coliseum** in the middle has 5x the floor of the first game's arena. Gloomando (2970 health, angry at half) bites, tail-whips, claws, breathes gloom fire, spits gloom puddles, drops gloom pools, charges and summons little Dragon Knights.
- **The Red Gloom** (Tim's handwritten page, "make it dramatic"): 75 seconds of free play after Samuel's story, and then every 2.5 to 3.5 minutes, the ground shakes for 4 seconds, then gloom comes out of the ground everywhere for about half a minute. The water turns hot pink and red, everything is tinted about 90% red and 10% pink with a pulsing dark red edge, thunder rumbles and Samuel warns you. Cracks glow and then burst into columns of gloom (a quarter heart, or half for the big ones, if you're standing in one), leaving bubbling red puddles. Never during the dragon fight (it fades away if the fight starts). Code: `updateSurge` in `game.ts`, `drawGeyser` and the tint in `render.ts`.
- Voices use the browser's speech (deep for Gloomando, a whisper for Samuel). Saves in localStorage under `anewisland2-slot-1..3`.

## Lava Leap

A stick man game from Owen's page: the stick man stands on a rock that sinks into the lava, and if you don't finish the challenge in time he falls in. Code in `src/games/lava-leap/`.

- Each rock gives one quick challenge, picked at random (never the same kind twice in a row): press the arrows in order, pick the right math answer, tap fast to build a bridge, stop the arrow in the green, pop the gems (tap or press their letters), or find the odd emoji out.
- The timer bar shows how long you have; the rock sinks as it runs down. Wrong answers cost a second. Finish and he jumps to the next rock.
- It gets harder with every rock: less time, longer arrow lists, bigger numbers, more gems and bigger emoji grids.
- Works with touch or keyboard (arrows/WASD, 1–4 or 1–9, Space, letters). Best score saved in localStorage under `lava-leap-best`.

## Sprout Hollow

A calm garden game (original code, art and music, all made in code). Code in `src/games/sprout-hollow/`; seeds and decorations are in `data.ts`, drawing in `render.ts`, the made-up music in `audio.ts`.

- Plant seeds on the 9 × 9 garden (tapping grass digs a dirt patch), water them (each tap waters a 3 × 3 patch; drag to do lots), and tap a sparkling bloom to pick it for petals. Planting is free. Nothing ever wilts or dies: dry plants just wait, with a little water-drop bubble.
- 10 plants to unlock with petals, from Daisy to Rainbow Rose. Berry Bush, Lavender and Star Tree grow back after picking. 12 decorations, including a Sprinkler and a Fountain that water for you.
- A slow day and night (5 minutes), rain showers that water everything, butterflies and bees by day, fireflies, glowing lanterns and Moonblooms at night, wind chimes, a frog and a bird. 🍃 hides the buttons to just watch.
- Gentle generative music and sounds, each with its own on/off button. Keys 1–4 pick tools.
- Saves in localStorage (`sprout-hollow-v1`) and keeps growing for up to 20 minutes while you're away. Profiles get "Flowers picked", "Things unlocked" and "Most petals".

## Older devices

- `src/hub/compat.ts` (imported first in `main.ts`) adds `roundRect`, `crypto.randomUUID` and `.at()` on browsers that don't have them yet (Safari before 16, older Chromebooks, Firefox before 112), so games can keep using them.
- The 3D games (Explorer, Bed Wars, Steal!, Blocky Monster Brawl) check `hasWebGL2()` from `src/hub/webgl.ts` first and show a friendly "needs 3D graphics" card with a Back button instead of a stuck screen.
- If a game's code can't load (no internet, or a new version went live while the page was open) or crashes while starting, the hub reloads once for the new version, then shows a "Try again / Back to games" card instead of "Loading…" forever.

## Cookies! Cookies!

An isometric, cartoon cookie clicker from Tim's handwritten page (original code and art). Code in `src/games/cookies-cookies/`.

- **You are not a person.** The view is nine tiny isometric boxes on a platform, one per thing you can buy, with what you bought inside them (up to 9 shown; the label counts the rest). Each box puffs out what it made every second. Boxes stay "?" until you've baked enough to get near their price.
- **The big cookie** gives 1 cookie per click (Space or Enter works too). A cartoon pointer finger pokes it, like the game's icon. Every cookie looks real (Tim's later page: "WAY more realistic"): `real-cookie.ts` paints a lumpy, browned chocolate chunk cookie with cracks, dough bumps, sugar glints and glossy chunks once into offscreen canvases, then stamps it. Clicks throw broken crumbs, and the big cookie sits on a glazed white plate.
- **Producers** (cookies per second / first cost, from the page): C. Finger 1 / 5, C. Grandma 5 / 25, C. Cow 20 / 100, C. Mine 105 / 705, C. Farm 300 / 1,095, C. Planet 700 / 3,560, C. Rocket 1,400 / 9,900, C. Time Machine 7,600 / 11,400, C. A.I. 9,810 / 15,665. Every one you buy makes the next one cost 5% more, compounding. Buy ×1, ×10 or ×100.
- **64 upgrades** (the page asked for 100 or fewer, at least 3 levels of each): 6 per producer (Finger ones make all clicks and fingers give 3x cookies; the others double that producer), unlocked at 1, 5, 15, 30, 50 and 80 owned; 5 click upgrades (clicks also give a % of cookies per second), unlocked by clicking; and 5 recipes (everything makes 10–30% more), unlocked by cookies baked. Each line shows its next level only after the one before is bought.
- Saves in localStorage under `cookies-cookies-save-v1` every 5 seconds. Profiles get the stat "Most cookies baked". ☰ shows stats and Start over.

## Skystitch

A calm stargazing puzzle (original code and art, all drawn in code). Code in `src/games/skystitch/`; the pictures are in `shapes.ts`.

- Tap a star and then another to join them, or drag from star to star. Right lines glow gold and chime a little higher each time; wrong lines just wobble and fade. No timer, no lives.
- 12 pictures from easy to harder (house, kite, crown, fish, cat, turtle, rocket, teacup, sailboat, bunny, owl, whale), each with a few extra stars that aren't part of it. The sky map in the corner shows the shape to copy; 💡 shows one missing line.
- Found pictures are saved in `skystitch-found-v1`; each finished picture is counted as a win in `src/stats.ts`.

## Breezy Isle

A chill tiny island builder (original code and art, all drawn in code). Code in `src/games/breezy-isle/`; the rules and wishes are in `world.ts`, the drawing in `render.ts`.

- Pick a tool at the bottom and tap or drag on the island: grass, sand, path and water tiles, trees, pines, palms, flowers, bushes, rocks, houses, windmills, lighthouses, campfires and boats (boats go on water; anything else placed in the sea makes land first). 🧹 clears.
- Every house adds an islander who wanders around (they like paths) and sometimes shows a heart. Seagulls, jumping fish, a windmill that turns, chimney smoke and bobbing boats keep it lively.
- 🌙/☀️ switches day and night (lit windows, a lighthouse beam, glowing campfires). 🎲 makes a surprise island, 🌱 a fresh one, ↩️ undoes (also Ctrl+Z). The camera zooms out as the island grows.
- No way to lose. 10 optional "wishes" (⭐) give a chime and confetti; finishing all of them records a win in `src/stats.ts`.
- Saves in localStorage (`breezy-isle-v1`). Keys: 1–0 pick tools, N day/night, Esc back.

## Nova Blitz

An original vertical space shooter (code, art, music and sounds all made in code). Code in `src/games/nova-blitz/`: the rules and drawing in `game.ts` on a 480 × 800 field, the screens and controls in `index.ts`, Web Audio sounds and a synth music loop in `audio.ts`.

- **3 starfighters:** Viper (fast, Scatter Gun), Titan (5 hearts, Ion Laser, extra bomb) and Phantom (Seeker Missiles and a wingman drone).
- **Guns fire by themselves.** Weapon power-ups cycle Scatter (S) → Ion Laser (L) → Seekers (M) every couple of seconds, so you can wait for the one you want; the same one again levels it up to 5. Getting hit drops a level. Also shields (up to 3), wingman drones (up to 2), repairs, Nova Bombs (clear every bullet and hit everything) and the ★ Overdrive (8 s of rainbow double-speed fire).
- **7 enemy types:** drones, swooping darters, spinners that fire rings, armored tanks, kamikazes, splitting asteroids and snipers with a warning laser sight.
- **Sectors:** 4 waves, a WARNING, then a boss with 3 phases (DREADCLAW with breakable claws, HIVE QUEEN who hatches minions and fires curving flowers, OMEGA EYE with orbiting pods and a giant aimed beam), a slow-motion explosion, then a hyperspace jump to the next sector. Endless: bosses come back as MK II and so on, tougher each time.
- Chain kills for up to ×8 points; gems fly to you. Only the white dot in the middle of the ship can be hit.
- Keys: arrows/WASD move, Space/X/B bomb, P or Esc pause. Mouse: the ship follows it, double-click bombs. Phones: drag anywhere to fly, 💥 button bombs.
- Best score in localStorage (`nova-blitz-best`); profiles get "Best score", "Best sector", "Bosses beaten" and "Games played".

## Hoardfire

A dragon hoard idle game in the style of Robopoculeps' "buy things that earn for you" loop (original code and art, all drawn in code). Code in `src/games/hoardfire/`; the numbers are in `data.ts`, the dragons are drawn in `art.ts`.

- **Tap the hoard** (or press Space) to grab gold. The pile in the cave grows as your gold does.
- **9 dragons** that gather gold every second (gold/sec and first price): Hatchling 0.5 / 15, Cave Drake 4 / 120, Ember Wyvern 25 / 1,100, Frost Wyrm 140 / 12,000, Storm Dragon 800 / 130,000, Crystal Dragon 4,500 / 1.4M, Shadow Dragon 26,000 / 20M, Sun Dragon 160,000 / 330M, Elder Dragon 1M / 5.1B. Each one makes the next of that kind cost 15% more. Buy ×1, ×10, ×100 or Max; **Shift-click buys as many as you can afford** (keys 1–9 hatch, Shift for max). The ones you own fly around the cave and drop coins on the pile.
- **58 upgrades**: 5 per dragon (2× at 1, 10, 25, 50 and 100 owned), 6 claw upgrades unlocked by tapping (2× taps, then taps also grab a % of gold per second), 6 hoard upgrades (+10–40% for all dragons) and a Treasure Map (chests twice as often). "Buy every upgrade you can" buys cheapest first.
- **Flying treasure chests** cross the cave every minute or two. Tap one for 90 seconds of gold, or Dragon Fury: 7× everything for 20 seconds.
- **New mountain** (⛰️ tab): start over for Ancient Scales, `floor(sqrt(all gold ever / 1M))` in all. Each one gives +5% gold forever.
- While you're away your dragons keep gathering at half speed, up to 8 hours. Gathering 1 trillion gold in all makes you Dragon Emperor (the win); you can keep going.
- Saves in localStorage under `hoardfire-save-v1` every 5 seconds. Profiles get "Most gold gathered" and "Ancient Scales".


## Smashtropolis

A giant monster city smash game (original code and art, all drawn in code with three.js). Code in `src/games/smashtropolis/`: menus, HUD and controls in `index.ts`, the city, army and boss in `game.ts`, the monsters in `monsters.ts`, the pooled effects (chunks, dust, fire, rings, lightning) in `fx.ts` and the made-up sounds in `audio.ts`.

- **3 monsters:** Grumblor (spiky lizard, Fire Breath), Voltra (robot bug, fast, Thunder Ring) and Bonkus (furry brute, strong, Mega Slam). Punch, stomp, and use the special when the rage bar is full.
- **Grow:** smashing earns points; at set totals the monster grows (5 sizes). Buildings shorter than about half the monster get squashed just by walking into them.
- **3 cities:** Sunny Bay, Dusty Mesa (sunset) and Neon Night (glowing windows). Flatten 60% to win and unlock the next one. Neon Night also needs the MEGA MECH beaten (it shows up at 35% and fires a laser with a warning line).
- **The army** grows with the alert stars: tanks follow the roads, then helicopters, then jets dropping bombs. Their misses hit the city too. 🍩 donuts from rubble heal.
- Keys: WASD/arrows move, J or click punch, K or Space stomp, L/Shift or right-click special, Q/E turn the camera, P pause. Touch: stick, three buttons, drag to turn.
- Saves in `smashtropolis-save-v1` (unlocked cities, best score per city); profiles get "Best score", "Buildings flattened", "Army smashed" and "Cities smashed".

## Kage Rush

An endless ninja runner over the rooftops (original code, art and sounds, all drawn in code). Code in `src/games/kage-rush/`: the rules in `game.ts` (no DOM), the drawing in `render.ts`, zones, upgrades and outfits in `data.ts`.

- **Moves:** jump and double jump (Space/↑/W), slide under laser gates or ground-slam from the air (↓/S), dash through enemies, crates and gaps (Shift/→/D, recharges), katana slash that also sends shuriken back (J/F/K), Shadow Mode when the Ki bar is full (E). Run into a wall to run straight up it. P or Esc pauses.
- **Dangers:** crates, spikes, laser gates, enemy ninjas throwing shuriken high or low, drones, and big Oni that take 3 slashes (a dash or ground slam beats them at once). Landing on an enemy's head stomps it.
- **Hearts:** 3 to start. Falling in a gap doesn't end the run: a grappling hook pulls you to the next rooftop for 1 heart.
- **Ki and Shadow Mode:** kills, combos, coins, wall runs and broken crates fill Ki. Shadow Mode is a few seconds of extra speed, rainbow after-images, a coin magnet, nothing can hurt you and you run on a bridge of shadow across gaps.
- **Power-ups:** magnet, shield bubble, double coins, heart.
- **Zones** every 600 m: Neon City, Bamboo Dusk, Frost Temple, Volcano Fortress and Starlight Peaks, then around again, each with its own skyline, weather and beat. Speed climbs as you go.
- **The Dojo:** spend coins on 7 upgrades (dash recharge, more hearts, magnet time, Ki gain, gold coins, triple jump, starting shield) and 7 outfits (the last one has a rainbow scarf).
- Phones get Slide, Dash, Slash and Jump buttons (plus 🔥 when Ki is full); swipes work too. Tips pop up the first few runs.
- Saves in localStorage under `kage-rush-save-v1`; profiles get "Best distance (m)", "Most kills in a run", "Runs" and "Coins collected".

## Purrista

A chill cat café (original code, art and sounds, all drawn in code). Code in `src/games/purrista/`: the prices in `data.ts`, the drawing in `draw.ts`, the café in `index.ts`.

- Critter customers (bunnies, bears, foxes, frogs, pandas, owls, pigs, mice) sit down and think of a drink. Tap that drink in the bar at the bottom (or keys 1–7), or tap the customer. Faster service and a cat sitting nearby mean bigger tips.
- Nobody ever leaves grumpy and nothing can be lost, so there's no way to fail.
- Tap a cat to pet it (hearts, purring, a coin now and then). Cats wander, nap, groom, visit customers, and use the cat tree, window cushion, beds, yarn basket, fish tank and record player once you buy them.
- Shop: 8 cats to adopt, 7 drinks, 13 decorations, up to 5 tables, a Tip Jar, a Barista Cat who serves by itself (and a Speedy Whisk upgrade), and 5 wallpapers. A slow day and night cycle runs in the window; lamps and lights glow at night.
- Saves in `purrista-save-v1`; profiles get "Coins earned" and "Cats adopted".

## Fold & Float

A chill paper boat game (original code, art and sounds). Code in `src/games/fold-and-float/`.

- Drift down an endless winding river. Steer with ← → / A D, or hold and drag. Glimmers within reach float to the boat, so near misses still count.
- Collect ✨ glimmers (1), 🌸 lily flowers (3) and golden paper cranes (10). Ride the white arrows for a speed boost.
- Nothing can sink you: bumping a rock or log spins the boat and spills up to 3 glimmers, which float ahead so you can catch them again. End the trip whenever you like with 🏁.
- Five places loop forever, each about 30 seconds: Willow Meadow, Maple Woods (falling leaves), Blossom Canyon (petals), Firefly Night and Snowy Pines. Ducks paddle away, frogs hop off their lily pads and fish jump.
- Glimmers saved across trips unlock 8 boat colors and 3 passengers. Saved in `fold-and-float-v1`; profiles get "Farthest trip (m)", "Glimmers collected" and "Trips".
## Slimepoculeps

A slime farm idle game (original code and art, all drawn in code). Code in `src/games/slimepoculeps/`; the numbers are in `data.ts`, the farm drawing in `render.ts`.

- Tap slimes (or press Space) to squish out goo. 10 slimes, from Green Blob to King Slime, each make goo by themselves; every one you buy costs 15% more.
- **Mixing** (Tim's pick from the hooks list; `mix.ts`): drag a slime onto another and they squish into a new one with both colors, both slimes' extras (crown, crystals, stars...) and something silly like horns, antennae or a third eye. All 55 pairs of the 10 slimes have their own name, and two of the same make a Mega one. A mixed slime makes 3× what its two slimes made and takes one spot; it can't be mixed again. Each new kind pays 30 seconds of goo and +2% goo forever, and the Mixes tab is the book of them (it survives the rocket). Slimes inside a mix still count for the price of the next one and for upgrades.
- Slimes need room: each pen holds 10 (Bigger Pens upgrades add 5 per pen), and pens cost more each time.
- Machines: Goo Vacuum (squishes for you), Breeding Hut (free baby slimes), Jelly Press (squishes give a share of goo/s) and Snack Feeder (+5% goo each).
- Upgrades: ×2 for each slime at 10, 25, 50 and 100 owned, gloves (×2 squish) and bigger pens.
- Shift-click (or the Max button, for phones) buys as many as you can afford; shift-click an upgrade buys every one you can afford.
- A golden goo drop shows up now and then: tap it for a minute of goo.
- The Slime Rocket: after 1M goo, launch your slimes for Star Jelly (+10% goo each, forever) and start the farm over.
- Saves in localStorage (`slimepoculeps-save-v1`) every 15 seconds; goo is made at half speed for up to 8 hours while you're away. Profiles get "Most goo", "Star Jelly" and "Rocket launches".

## Sweetotron

A candy factory idle game (original code and art). Code in `src/games/sweetotron/`; all the numbers and the money maths are in `data.ts`.

- **Crank:** click a machine (or press Space) to crank out a candy by hand. Crank upgrades double it and add 2% of your $ per second.
- **6 machines**, each with its own lane, conveyor belt and crate: Gumdrop Dropper ($15, $1/s), Lolly Spinner ($150, $7/s), Stripe Twister ($1,600, $40/s), Choco Waterfall ($18,000, $220/s), Rainbow Blaster ($200,000, $1,300/s) and Star Furnace ($2.5M, $8,000/s). Each one costs 15% more than the last. Buy ×1, ×10 or Max; Shift-click (or Shift+1–6) buys as many as you can afford, up to 500.
- **Workers:** Crank Gnomes pull the crank once a second, Taste Testers make every candy sell for 5% more, Candy Bots add 10% to every machine.
- **35 upgrades:** 5 per machine (2x each, at 10, 25, 50, 100 and 150 owned) and 5 crank upgrades.
- **Golden candy** floats across every minute or two: click it for a 20-second ×5 Sugar Rush or a bag of 90 seconds' worth of $.
- **Goal:** launch the $750M Candy Moon (about 40–60 minutes). You can keep playing after.
- Saves in localStorage (`sweetotron-save-v1`) every 5 seconds; the factory keeps making half its money while you're away (up to 2 hours). Profiles get "Most $ made" and "Candy Moons launched".

## Bombots

A physics tower-toppler (original code and art, all drawn in code). Fire little robot bots out of a cannon to knock down towers and pop the grumpy Grumblins hiding inside. Code in `src/games/bombots/`: physics and rules in `sim.ts` (planck.js, no DOM, so levels can be checked headless), levels in `levels.ts`, drawing in `render.ts`.

- **5 bots:** Bonk (heavy), Trio (tap to split into 3), Zoom (tap to rocket forward), Kaboom (tap to explode, or it blows up after landing) and Chonk (tap to grow huge and heavy).
- **Blocks:** wood, slippery ice that smashes easily, tough stone, and TNT crates that blow up and set each other off.
- **32 levels in 4 worlds:** Sunny Hills, Frosty Peaks, Lava Fortress and Moon Base (low gravity). Two boss levels with Lord Grumblor. Up to 3 stars per level for using few bots; every level was beaten by a solver bot during development.
- Drag back from the cannon to aim (with a trajectory preview), tap while a bot flies to use its power. Drag anywhere else to look around. Keys: Space power, R restart, Esc levels.
- Progress (stars and best scores) in localStorage `bombots-progress-v1`; profiles get "Total stars", "Highest level" and "Levels cleared".



## Zap Dash

An original platformer (code, art, sounds and music all made in code). Code in `src/games/zap-dash/`: levels in `levels.ts` (hand-made chunks glued together, see the legend at the top), the game in `index.ts`, sounds and the chiptune loops in `audio.ts`.

- **Zip**, a little spark, runs, jumps (hold for higher), wall jumps and ZAP DASHES (Z, with X, Shift, J and L as spare keys, 8 directions, one per jump; it refills on the ground, on springs and when you zap something). The antenna tips glow when the dash is ready. Coyote time and jump buffering keep the controls forgiving.
- **4 worlds, 8 levels**: Sunpop Hills, Glimmer Caves, Magma Works and Stormcloud Keep, ending with the King Glorp boss fight (stomp his head 3 times, jump his shockwaves). Each world has its own look, background layers and music.
- **Enemies**: Gloop (walks), Buzz (flies), Hopper (jumps at you), Turret (shoots) and Spikeback (only a dash beats it). Stomp or zap them; chains of stomps count up.
- **Stuff**: bolts and bonus blocks, 3 hidden stars per level (24 in all), hearts, springs, one-way and moving platforms, crumbling blocks, spikes, lava, checkpoints and tip signs. No game over: losing all hearts sends you back to the last checkpoint.
- Juice: screen shake, hit-stop, squash and stretch, dash trails, particles, fireworks at the flag.
- Touch buttons on phones (◀ ▶ ⚡ ▲). Progress (unlocked levels, stars, best times) in `zap-dash-save-v1`; profiles get "Levels beaten", "Stars found", "Stars collected", "Bolts collected" and "King Glorp beaten".



## Doomvault

An original action roguelike (code, monsters, bosses, art and sounds all made for this hub). Code in `src/games/doomvault/`: numbers in `data.ts`, the random floors in `dungeon.ts`, the game and drawing in `game.ts`, menus and controls in `index.ts`.

- **3 heroes:** Sir Brakka the Iron Knight (sword slash, Whirlwind), Vex the Shadow Ranger (piercing arrows, Arrow Storm) and Zorbo the Storm Wizard (seeking bolts, Meteor).
- **12 random floors** in 3 lands (Mossy Crypt, Bone Catacombs, Molten Core). Rooms lock with magic bars until every monster is beaten. Treasure rooms, chests (some are mimics!), breakable pots, spike traps, healing fountains and Grizzle's shop on floors 2, 6 and 10.
- **13 monsters** plus golden Champions that drop chests, and 3 bosses with warning shapes and an angry second half: King Gloop (floor 4), Rattlebones (floor 8) and Infernox the Ember Wyrm (floor 12). After winning you can keep going in endless mode.
- **26 powers** (common to legendary) from level-ups, chests and the shop: Orbiting Blades, Thunder Ring, Boom Belt, Pet Dragon, Phoenix Feather and more.
- Keys: WASD move, mouse aim, click/hold attack, Space dash, right click or Q special, F potion, E use, P pause. On phones: drag on the left to move, hold ⚔️ to attack (it aims by itself), plus dash, special, potion and USE buttons.
- Deepest floor in localStorage (`doomvault-best`); profiles get "Deepest floor", "Runs", "Wins", "Bosses beaten" and "Monsters beaten".


## O&D

O&D is its own app (`apps/od`, at od.trom.dev, with its own 2-player mode and saves). The hub's O&D card (`src/games/o-and-d/`) shows it full screen in a frame with a ✕ button back to the games.

## Snatchlings

A steal-things party game from Tim's handwritten page ("join with a QR code or online and you can steal things from other people"). Original game, names and art (creatures are drawn in code). Code in `src/games/snatchlings/`: creatures and the map in `data.ts`, rules in `sim.ts` (no DOM), computer players in `bots.ts`, drawing in `render.ts`, networking in `net.ts` (the Explorer host list + WebRTC, with `game: 'snatchlings'`).

- **Parade:** goofy creatures walk along the carpet in the middle with a price tag. Walk up and press Grab to buy one; it goes on one of your 8 pedestals and earns cash every second. 19 creatures in 6 rarities (Common, Rare, Epic, Legendary, Mythic, Cosmic); Legendary and rarer ones are announced when they appear.
- **Stealing:** walk into someone else's base, press Grab next to a creature and carry it home (you're slower while carrying). Get it inside your base and it's yours.
- **Bonk** (F/Shift or the red button) stuns anyone nearby; a bonked thief drops the creature and it flies back home.
- **Lock:** the 🔓 button in your base puts a laser across your door for 40 seconds (others can't get in or out), then it needs 20 seconds to recharge.
- **Selling:** press Grab twice on one of your own creatures to sell it for half price (to make room).
- **Joining:** Host game, then 📱 Invite shows a QR code (a link with `?snatch=<host id>`). Anyone anywhere can also join from Join online. Up to 6 bases: people plus 0-5 computer snatchers; a person joining a full game takes a computer player's base. The host's device runs the game.
- Controls: WASD/arrows + E/Space (grab) + F/Shift (bonk); on phones, drag on the left half to move and use the buttons on the right.
- Profiles get "Steals", "Thieves bonked" and "Best cash per second".

## Catch it!

A pet-catching adventure from Tim's handwritten page (original code, pets, places and people; every pet is drawn in code). Code in `src/games/catch-it/`: pets, moves, types and places in `data.ts`, pet and people drawing in `art.ts`, maps in `world.ts`, battles in `battle.ts`.

- **7 cities** (Maplebrook, Pebbleton, Rivermouth, Sparkridge, Frostvale, Duskhollow, Sunspire), joined by a field and then a **cave you have to go through** to reach the next city. After the last city is Starfall Meadow, where the rarest pets live.
- **114 different pets** in 10 types (Leaf, Flame, Splash, Zap, Stone, Frost, Gust, Shadow, Glow, Fuzz), from common to 7 legendary ones. Pets wander the fields and caves; **touch one** to start catching it. Battle it to tire it out, then throw a Catch Ball or Mega Ball (tired pets are easier). You can have **up to 100 of the same pet**.
- **Battles**: each pet has **4 moves** (better ones come as it levels up), with type strengths. Pets **level up slowly** (XP to the next level is 6 × level² + 24).
- **Team of 5 in order** (🐾 Pets): the front pet fights first, and when it's knocked out the next one comes in. You can also switch during a battle.
- **Village people** in every city, field and cave want to battle. Each city has a Captain (★); beat them for the city's badge, and the Gate Guard lets you go on. Clinics heal, shops sell balls and potions.
- The Pet Book shows every pet you've seen and caught and where it lives.
- Keys: arrows/WASD (Shift runs), Space/E to talk, P pets, B bag, Esc menu; 1–4 pick moves in battle. Phones get arrows and an A button.
- Saves in localStorage (`catch-it-save-v1`); profiles get "Pets caught", "Different pets", "Battles won", "Badges" and "Highest level".

## Five more games (Tim's handwritten page: "make 5 more games, not like cookie clicker")

Five new genres the hub didn't have yet. All original code and art, drawn in code, with sounds made by Web Audio. Each saves to localStorage and records profile stats.

- **Gem Grotto** (`src/games/gem-grotto/`): match-3. Swap gems to line up 3 or more. Lines of 4 make Blasters (clear a row or column), L and T shapes make Bombs, 5 in a row makes a Prism (clears a whole colour). 24 levels with move limits, score goals, ice to crack and gems to collect; 1–3 stars per level. Save: `gem-grotto-save-v1`.
- **Beat Bop** (`src/games/beat-bop/`): 4-lane rhythm game. Hit D F J K, the arrow keys or tap the lanes as notes land. 5 songs are composed live with Web Audio, and the notes come from each song's melody so they always fit the music. Easy, Normal and Hard; Perfect/Great/Good timing, combos, a groove meter (you can't fail on Easy) and S–D grades. Best scores: `beat-bop-best-v1`.
- **Brick Blitz** (`src/games/brick-blitz/`): brick breaker. 12 levels with tough bricks, steel bricks and TNT. Power-ups: Wide, Multi-ball, Laser, Slow, Sticky, Fireball and extra lives. Save: `brick-blitz-save-v1`.
- **Box Bunny** (`src/games/box-bunny/`): box-pushing puzzle. Push every carrot crate onto a basket; you can push but never pull. 15 levels (in `levels.ts`), each checked with a solver, and `par` is the fewest moves possible. Undo (Z), restart (R), swipe or a d-pad on phones. Save: `box-bunny-save-v1`.
- **Waddle Road** (`src/games/waddle-road/`): endless lane-crossing hopper. A duckling hops across roads, rivers (logs and lily pads) and train tracks. The camera slowly creeps forward and a hawk takes ducks that fall behind. Bread crumbs buy 6 hats. Save: `waddle-road-save-v1`.

## Tanks

A tank battle game from Tim's handwritten pages (original art, all drawn in code). Code in `src/games/tanks/`: numbers, shapes, super upgrades and the shop in `data.ts`, maps in `map.ts`, the rules and bots in `sim.ts` (no DOM, so it runs headless), drawing in `render.ts`, links in `net.ts` (the same PeerJS rooms and Firestore online list as CTF, `game: 'tanks'`).

- **Before you start** (second page): pick a mode, **Good** (choose only 1 super upgrade per life; it changes how your gun looks) or **Messed up** (the first version: pick super upgrades again and again, +1 bullet each time), and how many **bots** (0 to 100; 1 Player gets that many, Team splits them to even the sides). The host's choice is used for everyone.
- **Space lobby**: everyone in the room starts in space and can see each other. Portals: **Shop**, **1 Player** (everyone for themselves) and **Team**, which leads to a room with **Blue** and **Red** portals.
- **Arenas**: 250 × 250 tiles of yellow floor (a tile is 20 units; the second page made it "4x smaller") with about 120 big thick walls (bars, L and 7 shapes, plus signs, big blocks) and about 1,900 **shapes** that come back 40 to 80 seconds after they break. Everyone makes the same map from the host's seed; only shape changes go over the network.
- **Shapes** (second page): triangles, squares, pentagons… up to 20 sides, each its own color. More sides = more health and XP (a triangle has 23 health and gives 8 XP, a 20-sided one 1,074 and 477), and 8 sides and up give a few diamonds. Lots of triangles, very few 20-sided ones.
- **XP and levels**: destroying a tank gives **8 to 20%** of its XP and **its level × 10 diamonds** (kept in localStorage `tanks-v1`). Each level gives a point for the 8 **normal upgrades**; keys 1 to 8 spend them.
- **Super upgrades** every 6 levels: 7 free ones (Multi-shot, Fire, Ice, Seeker, Shower, Crusher and the **Railgun**, a laser that hits everything in a line the instant you click) and **40 more** bought in the shop (Poison, Lightning, Rockets, Grenades, Cluster, Sniper, Shotgun, Bouncer, Ghost Shots, Boomerang, Mines, Vampire, Star Burst, Snowball, Black Hole…). Each has its own **gun look** (the first one you pick shows on your tank: Fire is a ring barrel with a flame, per Tim's sketch) and bullet look. **Fire and ice** bullets are a flame with a trail and an ice shard with a snowflake, not balls.
- **Shop** (diamonds), in three tabs: items (📡 **Shape Tracker**: arrows to the best shapes near you and big shapes on the map; Shield, Turbo Treads, Heavy Armor, XP Magnet, Head Start, Gold Paint, and expensive ones from Owen's page: Nitro Engine 2,000, Titan Armor 2,500, Rapid Loader 3,000, Mega Cannon 4,000, XP Galaxy 5,000, Diamond Drill 6,000 (double diamonds), Super Head Start 8,000 (level 12) and Legend Core 20,000), **forever upgrades** (every normal upgrade except the last one, bullet range, up to +5 each, 80 💎 doubling) and the 40 super upgrades.
- **Colors** (Tim's page): in Team, tanks and bullets are the team's color. In 1 Player your own tank and bullets are blue on your screen and red on everyone else's.
- Getting destroyed starts you over at level 1 in the same battle (or go back to space); diamonds and shop things are never lost.
- Controls: arrow keys or WASD drive, the mouse aims (otherwise the turret follows the way you drive), Space bar or click shoots. Phones: left thumb drives, right thumb aims and shoots.
- Cheat names (Owen's page; never shown in help or the updates list), checked by `nameCode()` in `data.ts`: **COOPER** or **OWEN** (all capitals) start every life with Ghost Shots and Minigun (free, so the normal super upgrade picks still come), 4× health and 3× XP, and their bullets bounce off walls 3 times and stop on the 4th, going straight through tanks and shapes (hurting each once) until then (bullet range upgrades make them fly longer). **cooper** or **Cooper** shows "Wrong name, it's "COOPER" in all caps. Also this is Owen (I did it). Train, get good." for 30 seconds. **Remy** takes 1 damage a second.

## Mythmash Academy

From Tim's "tiny bit of every game" idea list: a floating school in the sky where every tower teaches a different kind of game, with a story (and a sad backstory for Vesper) and up to 8 players. Code in `src/games/mythmash/`: classes, beasts, robes, enemies, story steps, dialogue and the quiz in `data.ts`, the three places (the Academy island, the Jade Ruins and the Grand Tourney) and moving around in them in `world.ts`, enemies, bosses, beasts, turrets, bots and the story in `sim.ts` (no DOM, so `Host` runs headless), models in `models.ts` (people come from Zombie Invasion's `models.ts`), drawing in `render.ts`, links and the online list in `net.ts` (Firestore `hosts` with `game: 'mythmash'`, PeerJS prefix `trom-mythmash-`), sounds and music in `audio.ts`, screens, dialogue and controls in `index.ts`.

- **Year One story**: arrive by airship, meet Headmaster Orrin, pick a class at one of the 8 tower circles, get a beast at the stables, then fly to the Jade Ruins (guardians, 3 runes, calm the griffin, beat the Jade Colossus), race in the Grand Tourney, and defend the Heartstone from Vesper's shadow siege. Vesper is a former student whose sister was lost when the old Heartstone failed; the ending is about forgiving, not winning.
- **8 classes** (switch any time at a tower circle, or C): Knight, Racer, Beast Tamer, Builder (turrets), Mage, Inventor, Bard (heals) and Ranger, each with an attack and a special (Q / right-click).
- **Beasts** follow you and fight: fox, turtle, owl, and the griffin once you calm it. Robes in the wardrobe, a library quiz for XP, levels up to 30.
- **Multiplayer** (Tim's ⚙️ Settings rule): auto-join an online academy with room, or host one; **Lobby** mode shows a lobby. 📱 Invite shows a QR code (`games.trom.dev/?mythmash=CODE#mythmash`). Party tickets work (`PARTY_WIRED`). Up to 8 players; bots fill empty seats (☰, default 3).
- **Lessons** (Tim: "make them different, funner, less time limits"): every tower runs a lesson game on the Practice Grounds, any time after you pick a class (E at a tower circle). Everyone plays it as that tower's class: Golem Smash (Knight), Ring Rush (Racer), Critter Catch (Tamer), Egg Guard (Builder, turrets around the Golden Egg), Spell Ball (Mage, house against house bonks), Gear Hunt (Inventor, bounce pads to the high platforms), Beat Keeper (Bard, a D F J K rhythm game) and Target Pop (Ranger). No clocks: a lesson ends when its job is done, or someone walks out the exit arch.
- **House Cup**: everyone is sorted into Ember, Tide, Grove or Storm. Lesson points go to your house, the lesson's top house gets a bonus, and the first house to 300 wins the Cup (then a new term starts). The host's device keeps the Cup in its save.
- Fewer timers: knocked out for 3 seconds (was 7), the Tourney has no clock (it ends when every person finishes), no wait between library quizzes, turrets last 40 seconds.
- Progress (class, level, robe, beasts, story step, House Cup) is saved in `localStorage` `mythmash-v1`.
- `npm run mythmash-check` plays Year One headless, from arriving to stopping Vesper, then every lesson twice (once with the tester playing, once bots only) and checks each ends and gives out House Cup points.

## Big Little Life

Tim: "Make a game where you go through a character's life, you're not that character, you're watching, but it should be where you're in a house, but you can walk outside, walk anywhere, and it should be like a multiple choice thing." You're a little star. You watch over somebody from their first word to their 90th birthday, walk them anywhere in a 3D town, and pick what happens. No timers, and no way to lose.

- `src/games/big-little-life/data.ts` is all the words: the six stages, the big moments (`EVENTS`, two to four choices each), the people, the little things to try (`FUNS`), jobs and endings. A choice's `d` changes the numbers (`h` happy, `s` smart, `b` brave, `k` kind, `m` money), `fx` picks the pose and the emoji, `f` sets flags that later moments (`if`) and the town look at, and `do` handles pets, rides, jobs and so on.
- `life.ts` is the rules with no drawing. Every stage picks its own mix, so two lives are never the same. The ending goes to one you haven't found yet when several fit. Things that changed the town stay for the next person.
- `world.ts` has the buildings, walls, spots, hills and pond, plus `path()`, the walking route behind tap to walk and "Just watch". `extras.ts` has walls for things that choices build.
- `props.ts` and `render.ts` draw it (people come from the shared `buildPerson`). Buildings open up when somebody is inside, and trees shrink out of the way of the camera.
- `index.ts` ties it together: walking, talking, photos for the scrapbook, and "Just watch", where they walk around and choose by themselves.
- `npm run life-check` lives 600 random lives and checks that every moment, spot and little thing can be reached. `window.__bll` (dev, or `?blltest`) has hooks for browser tests.
