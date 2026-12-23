# O&D

An isometric cartoon heist game at [od.trom.dev](https://od.trom.dev). Built from a handwritten design page: steal cars, rob the bank, outrun the cops, take over a ship. Realistic-ish, but no blood and no bad words: enemies get knocked out with cartoon stars and wander off.

## Controls

- **Computer:** WASD or arrows to move, **Shift** to punch, **Space** to jump, **F** for the flamethrower, **E** to use, **P** for the phone.
- **Rules:** press **R** and **U** together to open (or close) the phone's Rules tab.
- **Secret hack:** **Shift+H** catches the closest stealer instantly; Shift+H then a number (1, 2, 3, 4...) catches that many.
- **Jumping** is a real jump: you push off, tuck your legs with your arms up, then land with bent knees, a thud and dust. Only the springy pads in the Jail go BOING.
- **Backup:** on duty, tap **S** (or the CALL button) to call cops, or troops if you're in the army. **Q** (or SWAP) changes your army weapon.
- **Phone/tablet:** joystick on the left half of the screen, red **Punch**, green **Jump** and blue **Use** buttons on the right, phone button top right.

## What's in it

- **Big city:** 14 x 14 blocks with 4 banks, 5 shops, 3 car lots, 4 police stations, parks, a beach and a sea with little islands. Roads, traffic (cars and buses that can bonk you), townspeople who say "Hi", "Hello" and "Didn't see you there", and bullies who try to punch you.
- **Steal cars:** walk up to a car and Use to pick the driver up, put them on the ground and drive off.
- **Car lot:** rent a car ($100 for 3 minutes), buy a sports car ($1500, call it from your phone any time) or steal one off the lot.
- **Shop:** screwdriver, wrench, sandwich, a cartoon **flamethrower** ($800, hold F or the orange button), upgrades (fast shoes, boxing gloves, padded vest) and disguises (cap & shades, fake mustache, cowboy hat, clown wig, top hat & suit).
- **Bank heist:** guards chase you if they see you in the back rooms. You need a screwdriver or wrench to open the vent grate (sneak through the ducts to the vault) or the locked door (a guard might see). In the vault room, parkour across the crates: the floor is covered in lasers that zap you and set off the alarm. The vault pays $2500 and refills after 5 minutes.
- **Police** walk the beat calmly and only get angry when one sees you commit a crime or you hit one; robbing a bank or taking the ship always counts.
- **Cops:** wanted stars go up for crimes they see. Knock one out and they drop $50 to $100 (more as cops get tougher). Cops chase on foot and in cars, get tired after chasing too long ("You too fast") and slow down. Every 10 minutes of play they get 25% tougher. Stars cool down when nobody is close, or change your disguise on the phone while no one is looking.
- **Army:** at 4 stars military buses drop off troops: **Greniders** (throw grenades), **Heaters** (flamethrowers) and **Lazors** (laser blasters). At 5 stars, tanks.
- **Jail parkour:** the JAIL by Home has a HUGE course: 34 numbered platforms over a deep pit, with blinking platforms that vanish and springy pads that throw you up high. Fall in and you start over. Reach platform 34 and grab the golden trophy for $1000 (once a minute).
- **Ship:** walk down the dock, beat the captain and his sailors, then take the wheel and sail.
- **Stealer bases:** 8 dirt yards with huts and archer towers. Stealers come out of them and the towers shoot arrows at cops, soldiers and robbers the stealers don't like. Break every hut and tower for $300. Houses break too (a crime if a cop sees). Broken buildings get rebuilt after 3 minutes when nobody is looking. Ordinary blocks have 4x less house area than before; the rest is dirt and grass.
- **Army:** after enough stealers you join at one of the 2 **Army bases**. Pick a weapon on the phone (net blaster, laser, grenades, flamethrower), call troops with S (a truck drops them off), or take a tank that shoots shells to raid the bases.
- **Bad guys:** when the cops are after you, villagers run into their houses.
- **Level up with the cops:** every 10 minutes, if you helped enough (5 stealers caught, buildings raided or minutes on duty), you get more health and harder punches.
- **Phone:** map with your location (zoomed in, or the whole city), outfits, your car and help.
- **2 to 4 players:** tap **Play with friends** and the other phones scan the QR code (or tap **Join a friend's game** and type the 4 number code). You share money, stars and shop stuff; Player 2 wears a red shirt, player 3 green and player 4 yellow. Friends can come and go any time. If a cop sees one of you do something bad, only that one gets chased (their tag says WANTED). You can punch each other, and each player has their own cop job. Going into the bank takes everyone in. Invite later from the phone's Car tab.

Progress (money, items, upgrades, car, play time) is saved in the browser. With friends, the host's phone runs the game and keeps the save; the friends' phones keep their own saves untouched.

## Code

Plain TypeScript + Canvas 2D, no game engine. `src/map.ts` builds the city and bank, `src/game.ts` is the simulation, `src/draw.ts` the isometric renderer, `src/main.ts` input, HUD and menus. `src/net.ts` is playing with friends (up to 4, `MAX_HEROES`): PeerJS (WebRTC) between the phones, with the host sending each friend what is near them about 20 times a second. `npm test` runs a few map and rule checks.
