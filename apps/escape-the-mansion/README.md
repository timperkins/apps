# Escape the Mansion

A top-down pixel-art stealth game. Lenny wakes up in Jeff's dungeon and has to sneak through 50 levels to get out of the mansion.

- **Controls:** move (arrow keys / WASD, or drag anywhere on a phone) and one action button (Space, or the round button) to throw or use what Lenny is holding.
- **Locations:** a new one every 3 levels (`src/themes.ts`). Underground (1-18): Dungeon Cells, Sewer Tunnels, Wine Cellar, Boiler Room, Family Crypt, Servants' Kitchen. The mansion (19-39): Grand Hall, Library, Clock Room, Aviary, Art Gallery, Music Room, Jeff's Master Bedroom. Outdoors (40-49): Hedge Maze, Family Graveyard, Grounds at Night (46-49). Level 50 is the Front Courtyard.
- **Item mazes:** the third level of each location (3, 6, 9 ... 48; level 49 stays a regular level) is a maze with no guards, dogs or traps. One of Lenny's things is hidden in it (`src/keepsakes.ts`): his backpack, comb, toothbrush, gum, snow globe, candy, watch, Rubik's cube, mp3 player and headphones, harmonica, teddy bear, diary, a clean white shirt, funky socks, lucky yo-yo and baseball cap. He has to pick it up before the exit lets him out. The pause screen shows what he has found so far.
- **Hannah (level 4):** locked in a barred cell off the main path. Reaching the gate unlocks it, and she runs for the exit with her two cats (a tuxedo cat and a grumpy grey one). Once she's out she stays out, even if Lenny is caught.
- **Smashing:** from the third location (level 7) Lenny knocks over and smashes the decorations he walks into. Each smash gives XP (more for toppling), quick smashes build a combo, and the bits stay on the floor. The mess winds Jeff up: he rants over the intercom as it piles up, and lots of smashing over the game makes him frazzled sooner.
- **Sledgehammer:** always in level 9 and now and then after that. Face a wall and use it to smash a gap through (not the outer wall). One swing only, and it makes a lot of noise.
- **Music room (34-36):** playing a cobwebbed instrument opens the secret passage marked with its note. The walls close again if Lenny is caught.
- **Hazards:** guards with vision cones, dogs that sniff you out, lasers, spike traps, security cameras (level 14+) and armoured guards with glowing red eyes (level 36+, rocks only stagger them). Getting caught or losing all hearts restarts the level.
- **Items:** rocks (knock out guards and dogs, crack cameras), bottles (loud distraction), meat (distracts dogs), wind-up toys (keep rattling), smoke bombs (a big cloud: nobody can see or catch Lenny inside it), bandages (heal), the rare bathrobe (Jeff's spare: disguises Lenny from everyone for 10 seconds) and the sledgehammer.
- **Levelling:** XP from knockouts, distractions, smashing, finding Lenny's things and finishing levels (bonus for going unseen). Each level-up offers 4 powerups: item-odds boosts or stat boosts.
- **Story:** Jeff taunts Lenny at the start of each area, now and then mid-level and over the intercom; his lines don't repeat until they've all been used (tracked in `localStorage`). Lenny stays terrified (and tiptoes) until level 20, then gets tidier, more confident and more muscular every 5 levels, and walks with more swagger in the second half. Jeff gets more frazzled. On level 50 Jeff chases Lenny the whole way. Lenny has to knock over one of the standing torches to set the mansion on fire, then get to the limo.
- **Bonus:** after level 50, Lenny takes Jeff's limo down the drive while the mansion burns (steer, floor it, honk).
- **Music:** each location has a track (`track` in `src/themes.ts`), so the music changes with the location. "Escape Mansion 3" (`main-theme.mp3`) plays on the title, levels 1-6, 46-50 and the getaway; "Escape Mansion 2" (`mansion-escape-2.mp3`) plays on levels 7-9. The rest rotate through the Grand Hall, High, Kitchen, Late Level and Library loops and Escape Mansion 2.

Static site on Firebase Hosting, no database. Progress is saved in `localStorage`.

## Develop

```sh
npm install
npm run dev        # http://localhost:5173, add ?level=N to jump to a level
npm test           # every level is solvable, simulation smoke tests
npm run build
```

Art is painted in code (`src/sprites.ts`, `src/themes.ts`); `public/lenny.png` is the original Lenny drawing used on the title and dialog screens.
