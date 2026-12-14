// Tim's page: "press r and u to see the rules in any game". One entry per game id in registry.ts.
// Shown by src/hub/rules.ts. **double stars** make a word bold.

export interface GameRules {
  /** One line: how you win, or what the game is about. */
  goal: string;
  /** The main rules, a few short lines. */
  rules: string[];
  /** Keyboard and phone controls. */
  keys?: string[];
}

export const RULES: Record<string, GameRules> = {
  'ship-wars': {
    goal: 'Sink the other ships! Break **60%** of a ship and it sinks. The last ship afloat wins.',
    rules: [
      'You start on the **platform**. Step on a pad for a **2, 4 or 6 ship** match: a **30 second countdown** starts. Fewer ships means bigger ships.',
      'During the countdown, **pick your ship** (its color). Empty spots get **bots**. You play as **your own character** from **My Character**.',
      'Everyone has a 🏏 **bat** (breaks blocks, bonks sailors) and a 🛶 **tiny boat**: hold it (2) in the water to zoom to other ships. Walk into a ship from the water, or hold Space against a wall, to **climb**.',
      '🫧 In the water **without your boat** for **3.5 seconds** and you **drown**. You have **100 health** and come back **5 seconds** after you\'re knocked out.',
      '📍 Each ship has **12 spawn points** (4 rows of 3) on its deck. You come back at one of yours. **Break the other ships\' spawn points**: when a ship has none left, its sailors are out until the round ends.',
      'The meters on the right show how close each ship is to sinking and how many spawn points it has left. A round lasts up to **10 minutes**; then the least broken ship wins.',
      'Earn 💵 **Ship Bucks**: **5** for every **1%** of a ship you break, **30** a knockout, **60** when a ship sinks, **250** for winning. They stay between rounds; items last one round.',
      '🛒 **Shop**: ✈️ plane (**500**, and it **replaces one item you choose**; fast travel, crash into a sailor for **95** damage), 🔫 gun, 🎯 sniper, 🔨 hammer, 🌟 golden hammer, 🗡️ sword (doesn\'t break ships, big damage to sailors and bots), 💣 bombs and 🚀 bazooka. Bought items equip by themselves.',
      'Opening Ship Wars **joins a game by itself**. If nobody is hosting, you host and bots fill in. Friends join with 📱 Invite.',
    ],
    keys: ['Click the game to aim with the mouse', 'WASD or arrow keys move, Space jump / climb', 'Click or F: use your item (hold to keep swinging)', '1-9 and 0 pick items, mouse wheel too', 'B shop, V first or third person', 'Phones: drag on the left to move, drag on the right to look, 💥 use'],
  },
  'being-santa': {
    goal: 'Be Santa: deliver presents and coal to as many houses as you can, eat the cookies, and never get caught.',
    rules: [
      'At the **North Pole**, spend 🍪 cookies to upgrade **Santa** (fast boots, quiet steps), the **workshop** (makes 🎁 toys) and the **mines** (digs 🪨 coal). Then hop in the 🛷 **sleigh**.',
      'In a house, **click the Christmas tree** to leave a 🎁 present for each 😇 nice kid and 🪨 coal for each 😈 naughty one. A toy for a naughty kid makes them wake up faster. Without enough toys and coal, kids wake easier and leave fewer cookies.',
      'Kids can **wake up**. Stay out of their flashlights! If one **sees** you, you have **3 seconds** to get out of sight. Hide in the **closet**, the **pantry**, **behind the couch** or **behind the curtains**.',
      'Let out a 🔧 **wind-up Santa** (3 per house): it looks just like you and zigzags to the tree or the cookies to fool the kids.',
      'The 🍪 **cookies** are in the kitchen. 🥛 **Milk** doubles them. Then go back **up the chimney** to the next house or the North Pole. On real **Christmas** every cookie counts **10x**.',
      'Caught? You lose **75%** of your toys and coal, but the next house gives **1.25x** cookies.',
      '**With friends:** one Santa and up to 5 kids. Kids see only their flashlight. Tap **Space 30 times** (or hold it 20 seconds) to wake up, then touch Santa to catch him for 🧸 toys. Kids are **1.10x** faster than Santa. While Santa is away, kids buy upgrades and 🔔 jingle or 🍯 sticky **traps**.',
    ],
    keys: ['Arrow keys or WASD walk', 'Click the tree: leave gifts', 'E hide / eat cookies / go up the chimney (kids: look in hiding spots)', 'Q wind-up Santa', 'Kids: Space wakes up, mouse aims the flashlight, T sets a trap, B shop', 'Phones: drag on the left to walk, buttons on the right'],
  },
  'moonlight-mayhem': {
    goal: 'Survive the night until **10:00**, then beat the boss. Unlock every hero, place and forever upgrade.',
    rules: [
      'You just walk: your **weapons fire by themselves**. Monsters come from every side, more and more of them.',
      'Grab the glowing **gems** to fill the XP bar. Each **level up** lets you pick a new weapon or power (up to 5 of each), or make one stronger.',
      'Big glowing monsters drop **treasure chests** with a free prize. 🍗 heals you, 💣 clears the screen, 🪙 is gold.',
      'At **10:00** the boss comes. Beat it to win and open the next place: **Moonlit Meadow**, **Spooky Swamp**, **Crystal Caves**.',
      'Spend gold at camp on **forever upgrades** and **new heroes** (each starts with a different weapon). **Quests** give big gold and unlock new weapons.',
    ],
    keys: ['WASD / arrow keys walk', '1, 2, 3 pick a power', 'P pause', 'Phones: drag anywhere to walk'],
  },
  'hamster-hurl': {
    goal: 'Fling Nibbles the hamster as far and high as you can, and reach the **Cheese Moon** (2,500 m up).',
    rules: [
      'Tap once to pick the **angle**, and again to pick the **power**.',
      'Bounce on 🍄 **mushrooms** and orange **ramps**, pop 🎈 **balloons** to go up, and ride **fans**. Cactuses, mud and birds slow you down.',
      'Grab 🌻 **seeds** in the air. Every throw pays seeds for distance, height, seeds and balloons.',
      'Spend seeds on a bigger **slingshot**, a **bouncy ball**, a **rocket**, **wings** and more. Finish **missions** for bonus seeds.',
      'Pass five lands: Sunny Meadow, Sandy Dunes, Snowy Hills (slippery!), Candy Land and the Cloud Kingdom. ⭐ stars in the sky refill your rocket.',
    ],
    keys: ['Space or tap: angle, then power', 'Hold Space / hold your finger: rocket', '↑ rocket straight up, → rocket forward', '↓ dive (wings fold)', 'W stops the hamster and ends the throw'],
  },
  'bubble-brew': {
    goal: 'Discover all **32 potion recipes**, earn **7 stars** and brew the legendary **Potion of Everything**.',
    rules: [
      'Put **2 ingredients** in the cauldron and **stir**. If it\'s a recipe, you get a potion and it goes in your 📖 **Recipe Book**. If not, sludge!',
      'Critter **customers** come and say what they need. Read their clues, brew it, then tap **Give!** before they get tired of waiting.',
      'Buy ingredients at the 🧺 **Market**, or plant them in your 🌱 **Garden** (they keep growing while you\'re away).',
      'Happy customers give **stars**. More stars unlock rarer ingredients and upgrades, like a **bigger cauldron** for 3- and 4-ingredient recipes and a **shop cat** who serves for you.',
      'Sludge tells you when you were **close**. The Recipe Book has a **hint** for every potion you haven\'t found.',
    ],
    keys: ['Tap ingredients to add them, tap the cauldron slots to take them out', 'Space stirs', 'Tap the customer (or Give!) to serve'],
  },
  'satchel-of-spells': {
    goal: 'Cross **Whisperwood**, the **Sunken Caves** and the **Sky Castle**, and beat **King Grimble**.',
    rules: [
      'Each turn you get **3 energy** and **5 cards**. Cards cost energy (the yellow number). Attacks hurt monsters, **Block** stops damage this turn.',
      'Monsters show what they will do next above their heads: ⚔️ attack, 🛡️ block, 💪 get stronger, 🌀 a curse, 💚 heal.',
      '**Poison** hurts at the start of each turn. **Weak** hits 25% softer. **Dizzy** takes 50% more damage. **Thorns** hurt attackers. **Strength** adds to every hit.',
      'Pick your path: ⚔️ fights give a new card, 💀 elites give a **charm**, 🛒 shops, 🔥 camps (heal or upgrade a card), ❓ mysteries, 🎁 treasure.',
      'Every adventure gives **hero XP**, even if you lose. Level up to unlock new cards, charms and heroes (Mossy the Toad Witch, Pip the Squirrel Rogue). Win to unlock **🌶️ spice levels**.',
    ],
    keys: ['Click a card to play it (then click a monster if it needs a target)', '1-9 play a card, then 1-3 pick a monster', 'E or Enter ends your turn', 'Click a monster to see what it will do'],
  },
  'trade-winds': {
    goal: 'Trade your way from a dinghy to a fleet captain, sink **Pirate Queen Morwenna**, and buy the **Golden Lighthouse**.',
    rules: [
      'Sail to a port and **dock**. Buy goods where they\'re 🏷️ **cheap** and sell them where they\'re ⭐ **wanted**. Prices change every day.',
      'Take **jobs** at the tavern: bring goods to another port for big pay. A yellow arrow points the way.',
      '**Pirates** 🏴‍☠️ chase you and fire cannons from their sides. Fire back (your cannons shoot out of both sides too) and grab their treasure. They get tougher far from Pebble Harbor.',
      'If your ship sinks you lose your cargo and some gold. **Repair** at the shipyard and buy **upgrades** and **bigger ships**.',
      'Earn gold to go up in rank. At **Commodore** the Pirate Queen appears near Skull Reef. The **Golden Lighthouse** costs 🪙 50,000 in Pebble Harbor.',
    ],
    keys: ['↑ raise sails, ↓ lower sails', '← → steer', 'Space fire cannons', 'E dock', 'Phones: tap the sea to sail there, or use the buttons'],
  },
  'school-life': {
    goal: 'Live through school from **kindergarten** to the **9,004,000,000th year of college**, and finish each grade\'s goal.',
    rules: [
      'Goals: **Kindergarten** see the teacher\'s rules and explore the school. **1st-5th** survive and make 3 friends. **6th to college** get a girlfriend or boyfriend. **Late college** marry someone.',
      'Every **8 seconds is 30 minutes** of school. Each year is 3 days, and day 3 is **Field Day** (win 2 of 3 events for **$500**).',
      'When class starts, pick **Attend** (a quiz or dodgeball, gives **S.P.**) or **Skip**. Skip and a teacher searches with a **sight cone**: run, or hide in a **locker**. Caught? Say **"Sorry"** (−12 health, 35% detention), **"I had a dentist appointment"** (don\'t use it too much!) or run.',
      '**Detention** makes all teachers like you less and friends a little less.',
      'Always on screen: **S.P., popularity, hunger, mood**. Low food lowers mood and health. Low mood lowers S.P. and makes class answers "I hate class" (detention!). Too many classes, no rest or too much exercise lower mood.',
      'Talk, joke, share snacks and say **yes / no / skip** to make friends (or enemies). **Bullies punch you** if they don\'t like you.',
      'Lockers can have **first aid kits** and **money**. Buy food at the **cafeteria** or **vending machines**. Exercise in the **gym** to get strong and fast. With **$1000** buy a **pickaxe** and dig a tiny room behind the cracked cafeteria wall.',
      'Your clothes start **raggy, torn and muddy** and get cleaner every year. **Apocalypse** mode: zombies attack, bonk them with your bat!',
    ],
    keys: ['WASD / arrows walk, Shift run', 'Shift + arrow keys turn the camera, or drag the mouse; V 1st / 3rd person', 'Right click or E: talk / use / search a locker', 'Q hide in a locker', 'Left click or F: punch (bat in Apocalypse)', 'H first aid kit, M meters', 'Space throw (dodgeball) / run (race)', 'Phones: joystick and buttons'],
  },
  'my-character': {
    goal: 'Make a character that looks like **you**. It\'s your character in the games.',
    rules: [
      'Pick a **background color**, **skin**, **hair**, **shirt**, **pants** and **shoes**, each in any color (🌈 picks any color at all).',
      'Add **accessories**: a hat, a necklace, a cape or glasses.',
      '🎲 **Random** makes a surprise character; ↺ **Start over** goes back to the plain one.',
      'It saves by itself, and with a profile it follows you to every device. **Ship Wars** already uses it; more games can too.',
    ],
  },
  'pixel-art': {
    goal: 'Draw anything you like on a page of **800 × 600 tiny squares**, then use it as your avatar or background.',
    rules: [
      'Click or drag across the page and the squares turn the **color** you picked. Pick from the colors, or 🌈 for **any color**.',
      'Tools: ✏️ **pencil**, 🧽 **eraser**, 🪣 **fill** (paints a whole area), 💧 **pick a color** from your picture, ✋ **move** around when zoomed in.',
      'Pick a **brush size** from 1 to 32 squares. ➕ **Zoom in** to paint single squares, and ▦ shows the squares.',
      '💾 **Save** your picture with a name. 🖼️ **My art** shows everything you saved on this device.',
      'In My art, press 🧍 **Avatar** to make a picture your character, or 🏞️ **Background** to make it your background, in games that use them, like **Party**.',
    ],
    keys: ['Click or drag to paint', 'B pencil, E eraser, F fill, I pick a color, M move', '[ and ] brush size, + and - zoom, G show squares', 'Ctrl+Z undo, Ctrl+Y redo, Ctrl+S save', 'Ctrl + mouse wheel zoom', 'Esc back to games'],
  },
  'deep-sneak': {
    goal: 'Crew: finish every task or vote out every Sneak. Sneaks: ink the crew until there are as many Sneaks as crew, or flood the sub.',
    rules: [
      'Up to **6 players**: host a game and friends join with the **QR code**, the **code** or the **online list**. **Bots** fill the empty seats.',
      'When the sub dives, 1 or 2 players are secretly **Sneaks** (the host picks). Everyone else is **crew**.',
      'Crew: walk to your glowing panels and do your **tasks** (wires, pumps, codes, feeding the fish…). The bar at the top fills for the whole crew.',
      'Sneaks: walk up to a crewmate and **ink** them (then wait to ink again), crawl through **hatches**, and **sabotage**: 💡 lights out, or 🌊 a flood that needs **both valves** shut in 45 seconds.',
      'Inked critters become **ghosts**: they float through walls, finish their tasks, and only chat with other ghosts.',
      'Find a splat and **report** it, or ring the **bell** on the bridge (once a game) to call a **meeting**. Talk it over, then **vote**: the critter with the most votes is launched out the torpedo tube. Ties and skips launch nobody.',
    ],
    keys: ['WASD / arrows walk', 'E or Space use (tasks, bell, hatches, fixing)', 'Q report a splat', 'F ink, X sabotage (Sneaks)', 'In a hatch: 1-3 go to another hatch, E climb out', 'Phones: drag to walk, tap the round buttons'],
  },
  'escape-the-room': {
    goal: 'Escape all 6 levels and stop Doctor Silas Crowe\'s evil plan in each one.',
    rules: [
      'Pick one of **6 levels**. Each one has something evil to **stop** (the shredder, the gas main, the telegraph…), then the **escape hatch** opens.',
      'Search **drawers**, pull **levers**, hold down **floor buttons** (stand on them or put a crate there), press timed **buttons**, unscrew vents with a **screwdriver** and find **secret compartments**.',
      '**Blank paper** has hidden ink: burn it at a **candle** or fire (E) to see the code, then type it into the **keypad**. **Pneumatic tubes** send items: levitate an item into one, or pull the lever that sends it.',
      'Watch out for **gas vents**, **fire** (use a 🧯 fire extinguisher), **tripwires** and Crowe\'s **assassins**. Fight back with the 🏹 **crossbow**, the 🛡️ **shield**, or a 💣 **grenade** (pull the pin and throw it near them).',
      '**Telekinesis:** **I** pulls a thing in, **A** pushes it far away, **T** throws it, **L** levitates it. Crates in pits make bridges. Cracked walls break with a grenade.',
      'If anyone **dies**, the level **starts over**. Up to **6 agents**: friends join with the **QR code**, the **code** or the **online list**, and the host can add helper **bots**.',
    ],
    keys: ['Arrow keys walk', 'E use / open / search', 'I pull · A push · T throw · L levitate', 'Space crossbow · hold Shift shield · G grenade', 'Esc pause (restart level)', 'Phones: drag on the left to walk, buttons on the right'],
  },
  party: {
    goal: 'Not really a game: get everyone together once, then play other games together without any more codes.',
    rules: [
      'Up to **6 players**. One person presses **Start a Party**; everyone else scans the **QR code** or types the **code**. You only do this once.',
      'Pick your **name**, then make your **avatar**: a snowman, a jack-o-lantern, a person, monster, enemy or boss from the games, or your **Pixel Art** drawing. Pick its **color** (or the default color) and a **background**.',
      'When everyone is in, the leader 👑 presses **Choose**. Everyone goes to the games list and stays connected.',
      'When someone opens a game, everyone else gets **"Join <name> in <game>"**: **Yes** joins right away (no QR code, no code), **No** says no thanks, **Next round** asks you again when their round is over.',
      'Games with their own multiplayer (H&S, Stick Man Wars, Cook, Smashtropolis, Deep Sneak) host and join by themselves.',
      'Every other game, even **one-player games**, becomes a **Party Race**: everyone plays their own game at the same time, sees the others\' screens live in little windows, and races on the scoreboard for **5-minute rounds**.',
      'The 🎉 button in the bottom corner shows who is in the Party and where, sends emojis, and takes you back to the Party to change your avatar.',
    ],
    keys: ['Invites: **Y** yes, **N** no, **X** next round (or tap)', 'Tap 🎉 for the Party panel', 'Tap the race timer to fold the race panel away'],
  },
  cook: {
    goal: 'Run the best bakery in town: be the first to reach the emerald goal the host picked.',
    rules: [
      'Up to **6 bakers**: play with **bots**, or host a game and friends join with the **QR code**, the **code**, or the **online list**.',
      'Build your bakery on your **9 × 9 patch of gray wool** with any blocks, as tall as you like, with a real **door**. Dig down under it for a storage room.',
      '**Craft** an 🔥 oven, a 📋 menu board, a 💰 cash register and 📦 storage chests. Bake crops in the oven (1 to 3 seconds): the food goes **straight into your storage chest**, and stand by your register so villagers can order and **pay emeralds**.',
      'Villagers with a 📜 **diploma** can be hired as a **farmer** (a crop straight into your storage chest every 30 seconds at 3 stars), **chef**, **cashier** or **boss**: up to 5 per job and 1 boss. Pay them every 5 minutes or they quit.',
      'Make farmland with a **hoe** on the grass behind your patch. The 🛒 **shop** (B) delivers an open sign (more customers), flowers (8% more each), crops and blocks anywhere.',
      'The 🛒 **Town Shop** in the middle of the street sells **furniture** (desks, tables, cake display cases, plants, paintings: 5% more customers each), **upgrades** (faster shoes, ovens and register, super soil, a billboard, quiet socks) and **weapons**. Bonk a protector with a 🥖 baguette bat, 🪵 rolling pin or 🥧 pie launcher and they see stars for a few seconds. Bonk a baker carrying stolen emeralds and half of them are yours.',
      'Sneak down the ladders of the **stone, iron, gold, diamond and dragon bakeries** to grab emeralds from their chests. Get back to your lot before a **protector** catches you, or the emeralds go back.',
      'You can **break the rival bakeries** (even iron, gold, diamond, obsidian and dragon scale, they just take longer) to make your own way in. Only their emerald chests can\'t be broken. Broken blocks **fix themselves after 1 to 2 minutes**.',
    ],
    keys: ['WASD walk, mouse look, Space jump', 'Walk into a ladder to climb, Shift to climb down', 'Left click break (or swing a weapon), right click or E use / place', '1-9 pick a block, C craft, B shop, J staff, I bag', 'Phones: stick to walk, drag to look, ⛏ break, ✋ use / place'],
  },
  'stick-man-wars': {
    goal: 'Be the last stick man standing: knock everyone else out of lives.',
    rules: [
      'Play **bots**, or host a game and friends join with the **QR code**, the **code**, or the **online list**. Up to **6 players**.',
      'You get knocked out when your health runs out or you **fall off** the map. Everyone has the same number of lives (the host picks).',
      'The more hurt you are, the **further hits send you flying**.',
      'Crates fall from the sky: weapons, ❤️ health, 🎒 jetpacks and 🛡️ shields. Walk over a weapon with empty hands, or press pick up.',
      'Earn 💵 **Stick Bucks** (25 per knockout, 20 per match, 100 more for a win) and buy a better starting weapon in the **shop**.',
    ],
    keys: ['A/D or arrows run', 'W, ↑ or Space jump (twice to double jump)', 'J or click attack', 'S/↓ drop through a platform', 'E pick up', 'Esc pause', 'Phones: ◀ ▶ ⤒ 👊 ▼ ✋ buttons'],
  },
  ctf: {
    goal: 'Grab the other team\'s **flag** and bring it back to your flag to score. First team to the target wins.',
    rules: [
      'Two teams, **Red** and **Blue**. Pick your team and a character in the lobby. Join with the host\'s **QR code**, the **code**, or the **online list**.',
      'Your **bat** only works on enemies who are **on your side** of the middle line. Bonk them until their hearts run out and they go to **jail**.',
      'Run into **your jail** (on the other side) to break your teammates out, or wait 25 seconds.',
      'Get bonked into jail while carrying a flag and you **drop** it. Touch your own dropped flag to send it home.',
      'Hide in **bushes**: the other team can\'t see you unless they\'re right next to you.',
      'Specials (every 30 seconds): **Ghostly** goes 75% invisible, **Zip** zips forward, **Blocker** is invincible for 2 seconds (but 10% slower).',
      'Items drop from the sky: ⚡ **speed**, 🐌 **slow the enemies**, 🛡️ **shield**, ❤️ **heal**.',
    ],
    keys: ['Arrow keys / WASD move', 'Space or click swing the bat', 'E or Shift special', 'Esc pause', 'Phones: drag on the left to walk, 🏏 and ✨ buttons'],
  },
  tanks: {
    goal: 'Level up your tank by shooting **shapes**, then destroy other tanks for some of their XP and **💎 diamonds** (their level × 10).',
    rules: [
      'Before you start, pick a mode: **Good** (you choose just **1 super upgrade**, and it changes how your gun looks) or **Messed up** (pick super upgrades again and again). Pick how many **bots** (0 to 100).',
      'You start in **space**. Drive into a portal: **1 Player** (everyone for themselves), **Team** (then pick **Blue** or **Red**), or the **Shop**.',
      'Up to **10 players**: join with the host\'s **QR code**, **code** or the **online list**.',
      '**Shapes** give XP: triangles, squares, pentagons… up to **20 sides**. The more sides, the more health and XP. Shapes with 8 sides or more also give a few diamonds.',
      'Every level gives an upgrade point for **normal upgrades**: damage, speed, shooting speed, bullet speed, health, regeneration, bullet size and bullet range.',
      'Every **6 levels** pick a **super upgrade**, like 🔥 Fire, ❄️ Ice, ⚡ **Railgun** (a laser the instant you click) and more. Destroying a tank gives you **8 to 20%** of its XP.',
      'The **Shop** sells items (🛡️ Shield, 📡 **Shape Tracker**…), **forever upgrades** (every normal upgrade but bullet range) and **40 more super upgrades**. Diamonds are saved on your device.',
      'In Team your bullets are your **team\'s color**. In 1 Player yours look **blue** to you and **red** to everyone else.',
      '🎨 **Customize your tank** on the start screen: paint color, pattern (stripes, camo, flames, stars…), tread color and a hat. Everyone sees it. In space your whole tank is your paint; in battles the body keeps its team color with your pattern on top.',
    ],
    keys: ['Arrow keys / WASD drive', 'Mouse aims', 'Space bar or click shoots (hold it down)', '1 to 8 spend upgrade points', 'Esc menu', 'Phones: left thumb drives, right thumb aims and shoots'],
  },
  'hide-and-seek': {
    goal: 'Hiders: stay hidden until the time runs out. Seekers: find and bonk every hider.',
    rules: [
      'Join with the host\'s **QR code**, the **code**, or the **online list**. Step on a pad in the lobby to pick your character.',
      'The host picks how many **seekers** (picked at random) and how long a round is.',
      'Hiders get **20 seconds** to hide while the seekers\' screens are dark.',
      'Hiders have **2 hearts**; a seeker\'s bat does 1. Seekers are a bit faster. A caught hider becomes a seeker.',
      'You only see what\'s in your line of sight: walls, trees and tall blocks block it.',
      'Powers: **Spook** goes invisible, **Moss Monster** turns into a block, **Zoomer** gets super speed, **Echo** sends out a fake copy.',
    ],
    keys: ['WASD / arrows move', 'Space or click swing', 'E or Shift use your power', 'Esc pause', 'Phones: drag on the left to walk, 🏏 and ✨ buttons'],
  },
  citys: {
    goal: 'Live a happy town life: farm, make friends, upgrade your house, marry and start a family.',
    rules: [
      'Buy seeds at **Sprout & Sell**, use the hoe to make farm ground, plant, and harvest. Crops wither when the season changes.',
      'Pick up **trash** and **shake bushes** (once a day each). Sell anything at Sprout & Sell.',
      '1 real second = 1 game minute. Sleep in your bed to start a new day. Still awake at **12:00 AM**? You faint and lose 2 items and half your money.',
      'Talk to townspeople and give gifts for **hearts**. 3 hearts = friends, 6 = best friends, 10 = you can marry.',
      'Upgrade your house at **Plank & Nail Carpentry**. Once married you can have or adopt up to 3 kids.',
    ],
  },
  'tower-defence': {
    goal: 'Survive 30 waves without losing all 100 orbs in your vault.',
    rules: [
      'Thieves walk the path to your vault, grab **5 orbs** and walk them back to their cave.',
      'Pop a thief on the way back and its orbs roll home. If all 100 are gone, you lose.',
      'Build towers next to the path with coins. Click a tower to **upgrade** (3 levels) or **sell** (70% back).',
      'Ghosts can only be hit by Tesla and Sniper. Trolls have armor. Slimes split. Shamans heal.',
      'Calling a wave early gives 10 coins.',
    ],
    keys: ['1–9 pick a tower (Shift-click keeps placing)', 'Space next wave', 'U upgrade, Delete sell', 'F speed, P pause, Esc cancel', 'Phones: tap a tile once to see range, again to build'],
  },
  'booty-man': {
    goal: 'Walk 250 tiles, beat the Dark Wizard and get the Booty Man\'s magic boot back.',
    rules: [
      'Play as Owen or Remy, or both on one keyboard.',
      'Every named place is a **checkpoint**. Get knocked out and you go back to the last one. Help up a knocked-out partner.',
      'Four mini-bosses on the way. Watch for the **warning shapes** before their attacks.',
      'Monsters drop **MP**. At 30 MP press Shift for a **special wizard**, and the Booty Man kicks monsters while it\'s out.',
      'Find the 8 hidden **red buttons** for better gear. Spend **Boot Sparkles** in the buff shop.',
      'Grab **buffs on the ground**: speed, double damage, rapid fire, bubbles, MP and hearts.',
      'Rock walls block the valley: take the long **detour** path, or bonk the cracked boulders for a **shortcut**.',
      'Somewhere there is a secret **blue button**...',
    ],
    keys: ['Left click bonk, right click shoot (aim with the mouse)', 'Shift special wizard', 'Controls can be changed in the menu', 'Phones: stick and buttons'],
  },
  'bauk-bauk': {
    goal: 'Grow the biggest chicken farm you can.',
    rules: [
      'Chickens lay eggs onto the **belt**, which carries them to the chest.',
      'Take the eggs, **sell** them at the market stand, and **buy** more chickens.',
      '**Merge** two chickens of the same kind into a better one.',
      'When the belt is too full, it switches to **rainbow eggs**, each worth lots of eggs.',
    ],
    keys: ['Arrows / WASD walk, or tap the ground', 'E or Space use what you\'re next to', 'B buy (Shift for more), M merge all', 'Esc menu'],
  },
  lavalanche: {
    goal: 'Make as much lava as you can and grow the volcano to Lavalanche!',
    rules: [
      'Click the volcano to **scoop lava**.',
      'Spend lava on **workers** that make lava for you. Each one costs 15% more than the last.',
      'Buy **upgrades** to double workers and your scoop.',
      'Catch flying **lava bombs** for a pile of lava or a ×7 Lava Frenzy.',
      '**Mega Eruption** (from 100M lava): start over for obsidian, +2% to everything forever.',
    ],
    keys: ['Click, tap or Space scoop', 'Shift-click buys as many as you can afford'],
  },
  'factori-owen': {
    goal: 'Build a giant automated factory and finish the Great Owen Monument.',
    rules: [
      'Mine Owen ore by hand, then automate with **drills, belts, robo arms, furnaces and assemblers**.',
      'Power things with **coal generators** and power poles.',
      'Research in labs with science packs to unlock new things.',
      'Pollution makes the **bugs** angry and they attack. Defend with your pistol, turrets and walls.',
      'Press Esc and **Open to join** so friends can play with you.',
    ],
  },
  'space-defender': {
    goal: 'Survive on a platform in space and grow it into a big base.',
    rules: [
      'Shoot **asteroids** before they hit your platform. Catchers grab the little ones.',
      'Their stone goes into your chest. Use it to craft, build factories and research.',
      'Add platform tiles to grow your base.',
      'Play together with a code, up to 8 players.',
    ],
  },
  'north-pole': {
    goal: 'Build a village at the North Pole and keep the polar bears out.',
    rules: [
      'Chop trees for wood. 30 trees chopped gives you a **base**.',
      '**Fences** cost 1 wood. Bears can\'t get through them, but you can.',
      'Two minutes after the base, bears come in waves. They only hurt you, and only with no fence in between.',
      'Shoot bears with the crossbow for **meat**, sell it to villagers for gold, and buy towers, belts, grabbers and villagers.',
      'Knocked out? A villager carries you home and you\'re healed.',
    ],
    keys: ['L load a tower', 'Phones: joystick and buttons', '👥 to play with friends'],
  },
  hoardfire: {
    goal: 'Gather 1 trillion gold and become Dragon Emperor.',
    rules: [
      'Tap the hoard to grab gold.',
      'Hatch **9 kinds of dragons** that gather gold every second. Each costs 15% more than the last.',
      'Buy **upgrades** to double dragons and your taps.',
      'Tap flying **treasure chests** for gold or a 7× Dragon Fury.',
      '**New mountain**: start over for Ancient Scales, +5% gold each forever.',
    ],
    keys: ['Tap or Space grab gold', '1–9 hatch dragons, Shift for max'],
  },
  jobville: {
    goal: 'Earn money at jobs, build your own shop, and buy the $10,000 Golden Trophy.',
    rules: [
      'Pick a job at the **job board** in the town square. More jobs unlock as you earn more.',
      'Spend money in the **shop** on better shoes, bags, tools, pets and more.',
      'Build your **own shop** on the lot west of town. Customers pay into your money box.',
      'Hire **workers**, cook dishes for customers, and beat the rival stores.',
      'The yellow arrow always points to your next task.',
    ],
    keys: ['Arrows / WASD walk', 'E or Space act', 'B build your shop', 'M map, Esc menu', 'Phones: drag on the left, big button to act'],
  },
  survivle: {
    goal: 'Beat the Dark Beast in the castle in the middle of the map before 4 hours run out.',
    rules: [
      'You start with **3 hearts**. Win challenge fights at glowing blue rocks for more.',
      'Open **chests** for better swords and bows. Trade with the trader.',
      'Beat the **4 mini bosses** in the corners for a heart each. Warp pads at camp take you there.',
      'Climbing and swimming use **stamina**. Big falls hurt.',
      'Build walls and campfires. You wake up at your campfire if knocked out.',
    ],
    keys: ['Arrows / WASD walk', 'Space sword, Shift bow, Q ice arrows', 'Z jump, E use, B wall, C campfire', 'H eat, I gear, Esc pause'],
  },
  robopoculeps: {
    goal: 'Build robots that mine for you and buy the $50,000 Golden Robot King.',
    rules: [
      'Mine rocks, then sell stone and ore at the **shop** in the wall.',
      'Buy **robots** that fly to rocks, mine them and drop the ore in crates.',
      'Build belts, grabbers, payers and crates to sell things by themselves.',
      'Blow up the boulders with **dynamite** to open the next cave and its robots.',
      'An **infa grabber** grabs everything behind it at once and holds a nearly endless pile.',
      'The **auto buyer** buys robots, upgrades and dynamite for you. Switch it on or off in the shop.',
    ],
    keys: ['Hold E or Space to mine', '1–4 pick a machine, 6 the infa grabber, R turns it', '5 or right click removes it', 'Phones: joystick, ⛏️ and tap to build'],
  },
  'survivle-long': {
    goal: 'Beat the Dark Beast (3× tougher than Survivle) before 4 hours run out.',
    rules: [
      'Everything from Survivle, plus raider camps and 25 more things to find.',
      'The **Sword of Light** is south-east of camp (follow the gold arrow). You need **10 full hearts** to pull it out.',
      'Raiders have swords, bows, spears and shields. Hold block to use your own shield.',
      'Find shrines, watchtowers, horses, a glider and more.',
    ],
    keys: ['Arrows / WASD walk', 'Space or click attack, Shift change weapon', 'F or right mouse block', 'X sprint, G bomb, M map, E use'],
  },
  emberwild: {
    goal: 'Relight the four Ember Beacons, then build the Sky Engine.',
    rules: [
      'Hold click to **mine and chop**. Place blocks to build.',
      'Craft tools, machines and more in your bag.',
      'Automate with **drills, belts, furnaces and assemblers**.',
      'Each beacon is guarded by **Rustguards** and needs a load of goods.',
      'Gloomlings come out at night but stay away from lamps and fires.',
    ],
    keys: ['Hold click to mine', 'Tab bag, R turns machines', 'M map'],
  },
  md: {
    goal: 'Clear five dungeons and beat the Hollow Crown.',
    rules: [
      'Buy gear from the four **traders** at camp, then pick a dungeon at the mission table.',
      'Beat the **guardian** in the last room to open the portal home and unlock the next dungeon.',
      'Your gear and your hero **level up** as you beat monsters. Spend hero levels on **enchantments**.',
      'Fire beats ice monsters, ice beats fire monsters. Lava sets you on fire.',
      'Higher **difficulties** (I–VIII) have tougher monsters and better loot.',
    ],
    keys: ['WASD walk, Space melee', 'Click or Shift bow, V or right click roll', 'Z / X / C artifacts, Alt potion, B bomb', 'E use, I inventory, M map, Esc menu'],
  },
  explorer: {
    goal: 'Explore a round 3D earth, build factories and launch a rocket to space.',
    rules: [
      'Mine trees, rocks and ore. **Craft** in the inventory (Shift).',
      'Build **factories**: drills, belts, grabbers, assemblers and power.',
      'Visit **villages** to buy and sell, eat, rent a car, buy a house or a pet. Hitting people in town gets a fine.',
      'Watch out for **alien bugs** around purple nests, and animals at night.',
      'Put 10 space units in a **rocket silo** and ride to space.',
    ],
    keys: ['Shift inventory and crafting', 'E drive a car / use', 'M map, T research', 'Ctrl place a ghost, B blueprint, R turn', 'Esc menu'],
  },
  'thunder-drift': {
    goal: 'Win the race: finish 3 laps ahead of 5 rivals.',
    rules: [
      'Hold **drift** while turning. Sparks go blue → orange → purple; let go for a mini-turbo.',
      'Drifting and coins fill your **nitro** bar.',
      'Hit **boost pads** and fly off jumps.',
      'Press gas just before **GO** for a rocket start.',
    ],
    keys: ['Arrows / WASD drive', 'Space drift', 'Shift nitro', 'Phones: on-screen buttons'],
  },
  'mob-delvers': {
    goal: 'Beat all 8 missions and the final bosses, on harder and harder difficulties.',
    rules: [
      'Beat the **Ruined Village** first, then play the rest in any order.',
      'Beating difficulty 1 on a map opens all 10 difficulties there.',
      'Your **power** is the average level of your sword, bow and armor. Drops get better as power goes up.',
      'Mobs drop **souls** for soul artifacts. Spend hero levels on **enchantments**.',
      'Up to 4 players: Esc → Open to join.',
    ],
    keys: ['WASD walk, Space melee', 'Click or F bow, V or right click roll', 'Z / X / C artifacts, Q potion', 'E use, Shift inventory, M map, Esc menu'],
  },
  'tiny-kingdoms': {
    goal: 'Knock down the Black castle in the middle before it knocks down yours.',
    rules: [
      'Pawns chop trees, mine gold and catch sheep for you.',
      'Build walls, houses, farms and barracks, then train an army.',
      'The Black kingdom sends bigger and bigger attacks.',
      'Army orders: **Follow me**, **Guard castle** or **Attack!**',
      'You lose when every player\'s castle falls.',
    ],
    keys: ['WASD move, Space or click swing', 'Shift block, 1 eat', 'B build, E use or sell, Q army orders', 'Esc menu'],
  },
  snatchlings: {
    goal: 'Get the most cash per second by buying and stealing creatures.',
    rules: [
      'Buy creatures off the **parade** in the middle. They earn cash every second on your pedestals.',
      '**Steal**: sneak into another base, grab a creature and carry it home.',
      '**Bonk** stuns people nearby. A bonked thief drops the creature and it flies home.',
      '**Lock** puts a laser across your door for 40 seconds.',
      'Grab one of your own creatures twice to sell it for half price.',
    ],
    keys: ['WASD / arrows move', 'E or Space grab', 'F or Shift bonk', 'Phones: drag on the left, buttons on the right'],
  },
  steal: {
    goal: 'Be the last player with hearts.',
    rules: [
      'Everyone starts with **3 hearts**. Beating a player steals one of theirs.',
      'Run out of hearts and you\'re out (you fly around and watch).',
      'Mine, craft and tame wolves in a huge blocky world.',
      'One random player secretly does **double damage**.',
      'Up to 6 players; bots fill in.',
    ],
  },
  blocks: {
    goal: 'Survive 5 nights together. Nobody fights: the monsters are the danger.',
    rules: [
      'The same huge blocky world as **Steal!**: mine, craft, smelt, build and tame wolves.',
      'You **can\'t hurt other players**. Monsters come out at night and get braver every night.',
      'Get destroyed and you come back right away at **full speed**, but you **drop 1 thing** (one slot) from your bag where you fell.',
      'When the sun comes up after **night 5**, everyone wins. The best survivor got destroyed the fewest times.',
      'Up to **6 players**: friends join with the **QR code**, the **code** or the **online list**. Bots fill in and help fight monsters.',
    ],
    keys: ['WASD walk, mouse look, Space jump', 'Left click mine or hit monsters, right click place or eat', 'C craft, ; bag, E eat, N map, T shout', 'Phones: drag on the left, buttons on the right'],
  },
  shadowpaw: {
    goal: 'Sneak in, grab the treasure and get back to the van without getting caught.',
    rules: [
      'Guards have **flashlight cones**. Their "?" meter fills while they see you; full means a chase.',
      'Running is fast but **noisy**. Crates and plants hide you.',
      'Cameras and lasers ring the alarm. Keycards open colored doors.',
      'Gadgets: **Smoke Bomb**, **Squeaky Duck** and **Zapper**.',
      '3 stars per heist: escape, all gems, never spotted.',
    ],
    keys: ['WASD / arrows move, Shift run', 'Space use gadget', 'Q / E or 1–3 pick a gadget', 'Esc pause'],
  },
  '2p-games': {
    goal: 'Party mini games for up to 8 players. Each game has its own way to win.',
    rules: [
      '**Host a game** and friends pick it under **Join a game**, scan the **QR code** or type the **code**. The host presses Start.',
      '**Factory**: open crates for makers that make gold. First to buy the 100,000 gold Golden Trophy wins.',
      '**Knight Battle**: blue team vs red team. Break the other team\'s hearts or knock out all their heroes.',
      '**Bed Wars**: protect your team\'s bed. Break the others\' beds and knock them out.',
      '**Steal!**: everyone has 3 hearts. Steal hearts; the last one with hearts wins.',
      '**Blocks**: Steal!\'s world, but nobody fights. Survive 5 nights together.',
    ],
  },
  musitions: {
    goal: 'Draw a track that makes the sled play a real-sounding song, for big points.',
    rules: [
      'Drag to **draw lines** (left to right). The higher the line, the higher the note.',
      'The sled plays a note each time it crosses a **beat line**. In the air it\'s quiet.',
      'Steep climbs get a **spring**. Falling off the bottom ends the ride.',
      'Smooth steps, ending on C and a tune that comes back score the most. 1–5 stars.',
    ],
  },
  archenimys: {
    goal: 'Climb all 50 stages of the tower and beat the Archenemy.',
    rules: [
      'Beat every monster on a stage and the **stairs** open.',
      'A **boss** every 5 stages. Loot and health chests before each boss.',
      'Level up to pick 1 of **3 upgrade cards**.',
      'Your **shield** blocks most damage, but you move slower and can\'t attack.',
      'With friends, players can be archers or monsters.',
    ],
    keys: ['Mouse aims, click shoots', 'Q bow / sword', 'Right click, Shift or E shield', 'X zoom in'],
  },
  antpoculeps: {
    goal: 'Evolve from an egg all the way up to the Cosmic Ant.',
    rules: [
      'Roll over **food** to fill your food bar. When it\'s full, **evolve** into a bigger ant.',
      '**Bite** other ants. Beaten ants drop meat.',
      'Wild ants only chase you if you hurt them or get too close.',
      'New **ability** every 5 levels. Dying drops you 3 levels.',
      'At level 20, fill the bar again to **rebirth** with more power.',
    ],
    keys: ['Arrows walk (or hold right mouse)', 'Space or click bite', 'Enter evolve', 'Q dash, W magnet, E jump slam, R super slam'],
  },
  'a-new-island': {
    goal: 'Help the villagers, pull the Master Sword and beat the Gloom Dragon to sail home.',
    rules: [
      'Do the villagers\' **10 quests**.',
      'Fight **Dragon Knights** and other enemies.',
      'Pull the **Master Sword** from the stone.',
      'Beat the **Gloom Dragon** to get the Power Ore.',
    ],
    keys: ['WASD / arrows walk', 'Space swing', 'E talk / use, Q switch item, H eat', 'M map, I inventory, Esc menu'],
  },
  'a-new-island-2': {
    goal: 'Do 5 quests, then beat Gloomando in the giant coliseum.',
    rules: [
      'Samuel lives in your **Master Sword** now. With the Power Stone, it hits much harder here.',
      'Every enemy on this island has **3× health**.',
      'Each of the **5 quests** gives +1 heart.',
      'After all 5, the gloom wall at the coliseum gate fades. Beat **Gloomando**!',
    ],
    keys: ['WASD / arrows walk', 'Space swing', 'E talk / use, Q switch item, H eat', 'M map, I inventory, Esc menu'],
  },
  'tic-tac-toe': {
    goal: 'Get three in a row before the other player does.',
    rules: [
      'Take turns putting your mark in an empty square.',
      'Three in a row (across, down or corner to corner) wins.',
      'All squares full and no three in a row: it\'s a tie.',
      'Play the bot (easy, medium or hard) or a friend on the same device.',
    ],
  },
  'lava-leap': {
    goal: 'Keep the stick man out of the lava for as many rocks as you can.',
    rules: [
      'Each rock gives you **one quick challenge**. Finish it before the timer runs out.',
      'The rock sinks as the timer runs down. Wrong answers cost a second.',
      'Finish and he jumps to the next rock.',
      'Every rock is harder: less time, longer lists, bigger numbers.',
    ],
  },
  'sprout-hollow': {
    goal: 'Grow a pretty garden. There\'s no rush and nothing can go wrong.',
    rules: [
      'Tap grass to dig, then **plant** seeds (free).',
      '**Water** plants. Dry plants just wait; nothing dies.',
      'Tap a sparkling bloom to **pick** it for petals.',
      'Spend petals on new plants and **decorations**.',
    ],
    keys: ['1–4 pick tools'],
  },
  'monster-brawl': {
    goal: 'Be the last monster standing on the floating island.',
    rules: [
      'Pick one of 6 blocky monsters.',
      '**Knock** the others off the island. Fall off and you\'re out.',
      'The floor **crumbles** as the fight goes on.',
      'Each monster has its own **special**.',
    ],
    keys: ['WASD / arrows move', 'Space jump', 'J hit, K special', 'P pause', 'Phones: left thumb moves, buttons to jump, hit and special'],
  },
  'cookies-cookies': {
    goal: 'Bake as many cookies as you can.',
    rules: [
      'Click the **big cookie** for cookies.',
      'Buy **producers** (fingers, grandmas, cows…) that bake cookies every second.',
      'Each one you buy makes the next cost 5% more.',
      'Buy **upgrades** to make producers and clicks better.',
    ],
    keys: ['Click, Space or Enter bake'],
  },
  dictanary: {
    goal: 'Look up any word and laugh at the totally wrong meaning.',
    rules: [
      'Type a word and search.',
      'You get a silly, usually opposite meaning (fire: "a cold solid").',
      'There\'s no winning or losing. Just try lots of words!',
    ],
  },
  jarlings: {
    goal: 'Climb Ember Peak and become the Jarling Champion.',
    rules: [
      'Pick your **first Jarling**.',
      'Walk in tall grass to find wild ones. Tire them out, then catch them in a **Glow Jar**.',
      'Battle **Rangers** turn by turn. Your first Jarling goes out first.',
      '🍃 Leaf beats 💧 Splash, 💧 Splash beats 🔥 Ember, 🔥 Ember beats 🍃 Leaf.',
      'Buy jars and berries at the shop.',
    ],
    keys: ['Arrows / WASD walk', 'Space, Enter or E talk / next', 'Esc menu'],
  },
  skystitch: {
    goal: 'Join the stars to find all 12 pictures hiding in the sky.',
    rules: [
      'Tap a star, then another, to join them (or drag).',
      'Right lines glow gold. Wrong lines just fade.',
      'The sky map in the corner shows the shape to copy. 💡 shows one missing line.',
      'No timer, no lives.',
    ],
  },
  'breezy-isle': {
    goal: 'Build a cozy little island. There\'s no way to lose.',
    rules: [
      'Pick a tool and tap or drag to paint land, trees, houses and more.',
      'Every **house** adds an islander.',
      'Finish the optional ⭐ **wishes** for confetti.',
      '🌙 / ☀️ day and night, 🎲 surprise island, ↩️ undo.',
    ],
    keys: ['Ctrl+Z undo'],
  },
  puttpocalypse: {
    goal: 'Get the ball in the cup in as few putts as you can on all 18 holes.',
    rules: [
      '**Drag back** from anywhere and let go to putt. Pull farther for a harder putt.',
      'Watch out for portals, windmills, bumpers, black holes and lava.',
      'Fewer putts is better.',
    ],
    keys: ['M sound', 'Esc menu'],
  },
  'nova-blitz': {
    goal: 'Blast through the galaxy and beat the giant bosses.',
    rules: [
      'Your guns **fire by themselves**. Just dodge and aim.',
      'Only the **white dot** in the middle of your ship can be hit.',
      'Weapon power-ups change every few seconds. Grab the same one again to level it up.',
      '4 waves, then a **boss** with 3 phases.',
      '**Nova Bombs** clear every bullet on screen.',
    ],
    keys: ['Arrows / WASD move (or the mouse)', 'Space, X or B bomb', 'P or Esc pause', 'Phones: drag to fly, 💥 bomb'],
  },
  smashtropolis: {
    goal: 'Monsters: smash the city to win it. Army: stop the monsters until the clock runs out.',
    rules: [
      'Up to **6 players**: be a **monster** (Grumblor, Voltra, Bonkus) or drive a **tank**, **helicopter** or **jet**. Bots fill empty places.',
      'Play with friends: **Host a game** and they join with the **QR code**, the **code**, or the **online list**.',
      'Smashing earns points. At set points your monster **grows**. Small buildings get squashed just by walking into them.',
      'Smashed buildings **grow back** after a while, and they count again when you smash them.',
      'Monsters have lots of health. Anyone knocked out is **back in 10 seconds**. 🍩 donuts heal monsters.',
      'The **AI army** grows as the alert stars go up. With army players in the game, the army wins if the city is still standing after **7 minutes**.',
      'Fill the bar to use your **special**. Neon Night also needs the **MEGA MECH** beaten.',
    ],
    keys: ['WASD / arrows move', 'J or click punch / fire', 'K or Space stomp / boost', 'L, Shift or right click special', 'Q / E turn camera, P pause'],
  },
  starpoculeps: {
    goal: 'Mine your way through 7 sectors and build the Golden Asteroid.',
    rules: [
      'Tap the asteroid for $.',
      'Buy **machines** that mine for you. Each costs 15% more than the last.',
      'Upgrades double machines and taps.',
      'Tap golden **comets** for bonuses.',
      '**Warp** starts over for Stardust, +10% forever each.',
    ],
    keys: ['Tap or Space mine', 'Shift-click buys as many as you can afford'],
  },
  'leviathan-lure': {
    goal: 'Upgrade your boat until you can catch the Leviathan at 975 m.',
    rules: [
      'Cast off and your hook sinks. **Steer** it to touch fish on the way down and up.',
      'Dodge **jellies**! A zap makes you drop a fish.',
      'Touch a **sea monster** to fight it: hold to reel, and keep the needle in the green. Too much and the line snaps!',
      'Sell your catch and **upgrade** your boat, line and lamp.',
    ],
    keys: ['Mouse, finger or ← → steer', 'Space or ↑ reel'],
  },
  'kage-rush': {
    goal: 'Run as far as you can over the rooftops.',
    rules: [
      'Jump, slide, dash and slash past crates, spikes, lasers and enemy ninjas.',
      'Run into a wall to run up it. Land on an enemy\'s head to stomp it.',
      'You have **3 hearts**. Fall in a gap and a hook pulls you back for 1 heart.',
      'Fill your **Ki** bar for Shadow Mode: fast, safe and a coin magnet.',
      'Spend coins in the **Dojo** on upgrades and outfits.',
    ],
    keys: ['Space / ↑ / W jump', '↓ / S slide', 'Shift / → / D dash', 'J / F / K slash', 'E Shadow Mode, P pause'],
  },
  purrista: {
    goal: 'Run a cozy cat café. Nobody leaves grumpy, and you can\'t fail.',
    rules: [
      'Customers sit down and think of a drink. Tap that drink to serve it.',
      'Faster service and a cat nearby mean **bigger tips**.',
      'Tap a cat to **pet** it.',
      'Spend coins on new cats, drinks, decorations and tables.',
    ],
    keys: ['1–7 serve drinks'],
  },
  'fold-and-float': {
    goal: 'Float your paper boat down the river and scoop up glimmers.',
    rules: [
      'Collect ✨ glimmers, 🌸 lily flowers and golden paper cranes.',
      'Ride the white arrows for a speed boost.',
      'Nothing sinks you: bumping a rock spills a few glimmers.',
      'End the trip any time with 🏁. Glimmers unlock boat colors.',
    ],
    keys: ['← → / A D steer, or hold and drag'],
  },
  slimepoculeps: {
    goal: 'Grow a giant slime farm and launch the Slime Rocket.',
    rules: [
      'Tap slimes to squish out goo.',
      'Buy more **slimes**. Each pen holds 10, so buy pens too.',
      'Machines and upgrades make more goo.',
      'Tap the **golden goo** drop for a minute of goo.',
      'After 1M goo, launch the **Slime Rocket** for Star Jelly (+10% forever).',
    ],
    keys: ['Tap or Space squish', 'Shift-click buys as many as you can afford'],
  },
  sweetotron: {
    goal: 'Make enough money to launch the $750M Candy Moon.',
    rules: [
      'Click a machine to **crank** out a candy.',
      'Buy **machines** that make candy by themselves. Each costs 15% more.',
      'Hire **workers**: Crank Gnomes, Taste Testers and Candy Bots.',
      'Click **golden candy** for a Sugar Rush.',
    ],
    keys: ['Click or Space crank', 'Shift-click or Shift+1–6 buys as many as you can afford'],
  },
  bombots: {
    goal: 'Pop every Grumblin in each level using as few bots as you can.',
    rules: [
      '**Drag back** from the cannon to aim, and let go to fire.',
      'Tap while a bot flies to use its **power** (split, rocket, explode, grow).',
      'Ice breaks easily, stone is tough, **TNT** blows up.',
      'Fewer bots used = more stars (up to 3).',
    ],
    keys: ['Space bot power', 'R restart', 'Esc levels'],
  },
  'zap-dash': {
    goal: 'Run through 4 worlds, find hidden stars and stomp King Glorp.',
    rules: [
      'Jump (hold for higher), **wall jump** and **ZAP DASH** in 8 directions.',
      'One dash per jump. It refills on the ground, on springs and when you zap something.',
      'Stomp or zap enemies. Spikebacks can only be beaten with a dash.',
      'Each level has **3 hidden stars**.',
      'No game over: lose all hearts and you go back to the last checkpoint.',
    ],
    keys: ['Arrows / WASD move', 'Space / ↑ jump', 'X or Shift dash', 'Phones: ◀ ▶ ⚡ ▲ buttons'],
  },
  doomvault: {
    goal: 'Fight down 12 dungeon floors and beat the 3 bosses.',
    rules: [
      'Rooms lock until every monster is beaten.',
      'Open chests (some are **mimics**!), smash pots and shop at Grizzle\'s.',
      'Level up and pick **powers** to stack.',
      'Bosses on floors 4, 8 and 12. Watch for the **warning shapes**.',
    ],
    keys: ['WASD move, mouse aim', 'Click / hold attack', 'Space dash', 'Right click or Q special', 'F potion, E use, P pause'],
  },
  'coin-flip': {
    goal: 'Flip the coin. Heads or tails?',
    rules: [
      'Click the coin to flip it.',
      'It counts how many heads and tails you get.',
    ],
    keys: ['Click or Space flip'],
  },
  'o-and-d': {
    goal: 'A cartoon city heist: steal cars, rob the bank and outrun the cops. Or be a cop.',
    rules: [
      'Click the game and press **R and U** there to see all of O&D\'s rules.',
      'Cops only chase you if they see a crime. Wanted stars go up for crimes they see.',
      'Rob the **bank** with a screwdriver or wrench from the shop.',
      'Get a **cop job** at the Police Station and catch stealers.',
    ],
    keys: ['WASD / arrows move', 'Shift punch, Space jump', 'E use, F flamethrower', 'P phone'],
  },
  'catch-it': {
    goal: 'Catch pets, win all 7 city badges and find the rarest pets.',
    rules: [
      '**Touch** a wild pet to battle it. Tire it out, then throw a **Catch Ball**.',
      'Your **team of 5** fights in order. Pets level up slowly.',
      'Each pet type is strong against some types and weak against others.',
      'Beat each city\'s **Captain** (★) for its badge, then go through the cave to the next city.',
      'Clinics heal your pets. Shops sell balls and potions.',
    ],
    keys: ['Arrows / WASD walk, Shift run', 'Space or E talk', 'P pets, B bag, Esc menu', '1–4 pick moves in battle'],
  },
  'gem-grotto': {
    goal: 'Beat all 24 cave levels before you run out of moves.',
    rules: [
      'Swap two gems next to each other to line up **3 or more**.',
      '4 in a line makes a **Blaster**, L or T shapes make a **Bomb**, 5 in a row makes a **Prism**.',
      'Each level has a goal: score, crack the ice, or collect gems.',
      '1–3 stars per level.',
    ],
  },
  'beat-bop': {
    goal: 'Hit the notes on the beat and get the best grade.',
    rules: [
      'Notes fall down 4 lanes. Hit each one as it lands on the line.',
      'Better timing: **Perfect**, **Great** or **Good**. Keep a combo going.',
      'Missing too many empties the groove meter (you can\'t fail on Easy).',
      'Grades from S to D.',
    ],
    keys: ['D F J K or the arrow keys', 'Phones: tap the lanes'],
  },
  'brick-blitz': {
    goal: 'Smash every brick in all 12 levels.',
    rules: [
      'Bounce the ball off your **paddle**. Don\'t let it fall past you!',
      'Some bricks take more hits. Steel bricks can\'t break.',
      'Catch **power-ups**: Wide, Multi-ball, Laser, Slow, Sticky, Fireball, extra lives.',
      '**TNT** bricks blow up the bricks around them.',
    ],
    keys: ['Mouse, finger or ← → move the paddle', 'Click, tap or Space launch'],
  },
  'box-bunny': {
    goal: 'Push every carrot crate onto a basket.',
    rules: [
      'You can **push** crates, but never pull them.',
      'Don\'t push a crate into a corner: it gets stuck.',
      'Fewer moves is better. **Par** is the fewest moves possible.',
    ],
    keys: ['Arrows / WASD move', 'Z undo, R restart', 'Phones: swipe or d-pad'],
  },
  'waddle-road': {
    goal: 'Help the duckling hop as far as it can.',
    rules: [
      'Hop across roads, rivers and train tracks.',
      'Ride logs and lily pads across rivers. Don\'t fall in the water!',
      'Keep moving: a **hawk** takes ducks that fall behind.',
      'Collect bread crumbs to buy hats.',
    ],
    keys: ['Arrow keys hop', 'Phones: tap or swipe'],
  },
};
