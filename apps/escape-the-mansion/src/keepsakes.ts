// Lenny's things. Jeff has been hoarding them, and the third level of each location
// (except the last one before the finale) is a guard-free maze with one of them hidden in it.

export type Keepsake =
  | 'backpack'
  | 'comb'
  | 'toothbrush'
  | 'gum'
  | 'snowglobe'
  | 'candy'
  | 'watch'
  | 'cube'
  | 'mp3'
  | 'harmonica'
  | 'teddy'
  | 'diary'
  | 'shirt'
  | 'socks'
  | 'yoyo'
  | 'cap';

export interface KeepsakeInfo {
  id: Keepsake;
  name: string; // "his comb"
  icon: string;
  line: string; // what Lenny says when he finds it
}

/** Maze level -> what's hidden in it. */
export const KEEPSAKES: Record<number, KeepsakeInfo> = {
  3: { id: 'backpack', name: 'his backpack', icon: '🎒', line: "My BACKPACK?! He had it the whole time! ...Good. Somewhere to put my stuff." },
  6: { id: 'comb', name: 'his comb', icon: '🪮', line: 'Is that... my comb? Why does Jeff have my COMB? ...Why is it warm?' },
  9: { id: 'toothbrush', name: 'his toothbrush', icon: '🪥', line: "My toothbrush! Please tell me he didn't use it. ...It's damp. It's DAMP." },
  12: { id: 'gum', name: 'a pack of gum', icon: '🍬', line: 'My gum! Spearmint! Still sealed! Today is a GOOD day.' },
  15: { id: 'snowglobe', name: 'his snow globe', icon: '🔮', line: 'My snow globe! From Grandma! Jeff, you absolute magpie.' },
  18: { id: 'candy', name: 'a pack of candy', icon: '🍭', line: "Candy! MY candy! He ate the red ones. He ALWAYS eats the red ones." },
  21: { id: 'watch', name: 'his watch', icon: '⌚', line: "My watch! Still ticking. Hey Jeff, it's time to go." },
  24: { id: 'cube', name: "his Rubik's cube", icon: '🧊', line: "My Rubik's cube! He messed it up. I had it SOLVED, Jeff!" },
  27: { id: 'mp3', name: 'his mp3 player and headphones', icon: '🎧', line: "My mp3 player! And my headphones! He's been listening to my playlists, hasn't he." },
  30: { id: 'harmonica', name: 'his harmonica', icon: '🎵', line: 'My harmonica! Hold on. *wheeeeze* Yep. Still got it.' },
  33: { id: 'teddy', name: 'his teddy bear', icon: '🧸', line: "Mr. Buttons?! I thought I'd lost you forever! Who's a brave bear? You are." },
  36: { id: 'diary', name: 'his diary', icon: '📔', line: 'My diary! He read it. There are NOTES in the margins!' },
  39: { id: 'shirt', name: 'a new clean white shirt', icon: '👕', line: "A clean white shirt. Ironed. In my size. ...I'm not going to ask." },
  42: { id: 'socks', name: 'his favourite funky socks', icon: '🧦', line: 'My funky socks! The ones with the tacos! Oh, I have MISSED you.' },
  45: { id: 'yoyo', name: 'his lucky yo-yo', icon: '🪀', line: "My lucky yo-yo! No wonder I've had such a weird week." },
  48: { id: 'cap', name: 'his old baseball cap', icon: '🧢', line: "My cap! Okay. NOW I'm ready to leave." },
};

/** True for the guard-free item mazes: the third level of each location, but not 49. */
export const isItemMaze = (level: number) => level in KEEPSAKES;

export const ALL_KEEPSAKES = Object.values(KEEPSAKES);
