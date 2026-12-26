// Tim: "if it's random words, then it will instantly delete the comment. It has to have at least one correct word."
// words.txt is the everyday part (levels 10 to 50) of the SCOWL word list, http://wordlist.aspell.net,
// Copyright 2000-2016 by Kevin Atkinson; its license is in words-license.txt. It's big, so it only loads when needed.

/** Two-letter words. One letter alone never counts, or "a s d f" would pass. */
const SHORT = 'ah am an as at be by do go ha he hi if in is it me my no of oh ok on or ow so to uh um up us we yo';
/** Words people really type about games that aren't in the dictionary. */
const CHAT = `lol omg wow gg ggs wp fav fave pls plz thx ty idk tbh btw app emoji noob noobs newbie op afk lag laggy lags glitchy buggy boss bosses
  multiplayer singleplayer online powerup powerups respawn leaderboard epic lit pog poggers sus goat goated bruh yeet yay woohoo yikes yup nope
  gonna wanna gotta kinda dont cant wont didnt doesnt isnt its im ive thats whats lets youre minecraft roblox fortnite tetris factorio
  tim owen remy`;

export type Words = Set<string>;

/** Builds the dictionary from words.txt, plus the names of our own games. */
export function makeWords(list: string, titles: string[] = []): Words {
  const own = titles.flatMap((t) => pieces(t)).filter((w) => w.length >= 3);
  return new Set([...list.split('\n').filter(Boolean), ...SHORT.split(' '), ...CHAT.split(/\s+/), ...own]);
}

/** The words in a text, small letters only: "Don't STOP!!" gives dont, stop. */
function pieces(text: string): string[] {
  return text.normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().match(/[a-z]+/g) ?? [];
}

/** Whether a comment has at least one correct word. Stretched ones count too: "sooooo coooool". */
export function hasRealWord(text: string, words: Words): boolean {
  return pieces(text).some((w) => {
    if (w.length < 2) return false;
    if (words.has(w)) return true;
    if (!/(.)\1\1/.test(w)) return false;
    return ['$1$1', '$1'].some((to) => {
      const short = w.replace(/(.)\1{2,}/g, to);
      return short.length > 1 && /[aeiouy]/.test(short) && words.has(short); // "gggg" is mashing, not "gg"
    });
  });
}
