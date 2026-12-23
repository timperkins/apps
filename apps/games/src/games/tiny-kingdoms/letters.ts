// The Black King's letters (Tim's pick from the hooks list): he writes rude letters before his attacks, and what you
// write back changes how he attacks. He remembers what you said, too. No page code here, only what's in the letters
// and what each answer does; game.ts runs the attacks and index.ts shows the paper.

export type Plan = 'furious' | 'giggles' | 'scared' | 'sneaky' | 'gift' | 'sheep' | 'champion' | 'ignored';
export interface PlanInfo {
  /** What he does when he reads your answer. */ reads: string;
  /** What that means for you. */ means: string;
  /** How his next letter starts. */ recalls: string;
  /** How the soldiers are described when they march. */ word: string;
  /** Soldiers and their health, times this. */ men: number; hp: number;
}
export const PLANS: Record<Plan, PlanInfo> = {
  furious: { reads: 'He turned purple and kicked his throne. Ow.', means: 'A much bigger attack is coming, but they ran off without their armor (half health).', recalls: 'My foot still hurts because of YOU.', word: 'FURIOUS', men: 1.6, hp: 0.5 },
  giggles: { reads: 'He laughed so hard that soup came out of his nose.', means: 'The attack is 25 seconds late, and some soldiers are too giggly to come.', recalls: 'I am NOT laughing any more. Hee. Stop it.', word: 'giggling', men: 0.65, hp: 1 },
  scared: { reads: 'He hid under his bed and sent only his bravest.', means: 'Half as many soldiers, but these ones are tough.', recalls: 'I was NOT under the bed. I dropped a sock.', word: 'extra brave', men: 0.5, hp: 1.7 },
  sneaky: { reads: 'He is rubbing his hands together. Uh oh.', means: 'A small attack is coming RIGHT NOW. Surprise!', recalls: 'Did you like my surprise? Heh heh heh.', word: 'sneaky', men: 0.6, hp: 1 },
  gift: { reads: 'Nobody was ever nice to him before. He is wiping his eyes.', means: 'He sent every kingdom 40 gold, 40 wood and 30 meat! He still attacks. Kings have to.', recalls: 'Your last letter is on my fridge. Tell NOBODY.', word: 'slightly sorry', men: 0.9, hp: 1 },
  sheep: { reads: 'He wrote the orders so fast that he spelled "soldiers" wrong.', means: 'Lots of his soldiers are sheep. Free meat for you!', recalls: 'WHO EATS ALL MY SHEEP? Was it you?', word: 'confused', men: 0.45, hp: 1 },
  champion: { reads: 'He called for his champion, Sir Stompsalot.', means: 'One giant-hearted champion comes instead of an army. Beat him and every kingdom gets 80 gold!', recalls: 'Sir Stompsalot says you kick like a duck.', word: '', men: 0, hp: 1 },
  ignored: { reads: '', means: '', recalls: 'You did not even ANSWER my last letter! I waited by the window all day!', word: 'ignored and grumpy', men: 1.25, hp: 1 },
};

export interface Letter { text: string; answers: [string, Plan][] }
export const LETTERS: Letter[] = [
  { text: 'Your castle looks like a potato. A SAD potato. I shall now squash it.', answers: [['Your castle smells like feet!', 'furious'], ['Potatoes are delicious. Want some fries?', 'giggles'], ['Come and try. I know where you sleep.', 'scared']] },
  { text: 'I have counted your army on my fingers. I still had fingers left. HA!', answers: [['Wow, you can count? Did your mom help?', 'furious'], ['Send your best fighter, if you dare!', 'champion'], ['You write lovely letters, King.', 'gift']] },
  { text: 'My cat wrote a better plan than yours, and my cat is asleep.', answers: [['What is your cat called? I love cats!', 'gift'], ['Then I will fight your cat!', 'giggles'], ['HURRY UP, slowpoke!', 'sneaky']] },
  { text: 'Give me all your gold, your wood and your second-best hat.', answers: [['You can have this nice rock.', 'giggles'], ['Never! Your hat looks like a bucket!', 'furious'], ['Quick, write your orders down, King!', 'sheep']] },
  { text: 'I am the biggest, baddest king in the whole middle of this island.', answers: [['Behind you! A ghost!', 'scared'], ['Prove it. One against one!', 'champion'], ['You are also the best-dressed.', 'gift']] },
  { text: 'I practiced my evil laugh all night. MWA HA HA. Did you hear it?', answers: [['It sounded like a goose with a cold.', 'furious'], ['Mine is better. MWEEEE HEE HEE!', 'giggles'], ['I was too busy sharpening my sword.', 'scared']] },
  { text: 'Soon your flag will be my hanky. I have a very drippy nose.', answers: [['Get well soon! Here is some soup.', 'gift'], ['Ew! EW! Catch me first!', 'sneaky'], ['Do not sneeze on your orders!', 'sheep']] },
  { text: 'I asked my mirror who the best king is. It said me. (I drew a face on it.)', answers: [['Your mirror asked me for help.', 'scared'], ['Can your mirror fight? No? Send somebody!', 'champion'], ['Is it a face like this? >:P', 'furious']] },
  { text: 'Knock knock. Who is there? ME. Me who? ME WITH A HUGE ARMY.', answers: [['Ha! OK, that was a good one.', 'giggles'], ['Knock knock. Who is there? Baa. Baa who?', 'sheep'], ['Nobody is home. Come in, it is open!', 'sneaky']] },
  { text: 'I dreamed about you. You were very small and I stepped on you.', answers: [['I dreamed you were crying for your teddy.', 'furious'], ['I dreamed we were friends.', 'gift'], ['I dreamed about sheep. So many sheep.', 'sheep']] },
];

/** Seconds before an attack that its letter comes. */
export const LETTER_LEAD = 38;
/** The first two attacks each have a letter, then every other one. */
export const hasLetter = (wave: number) => wave <= 2 || wave % 2 === 0;

/** What friends need to know to show the paper: which letter (a number that goes up), its text, and what he remembers. */
export type Mail = [serial: number, letter: number, recall: number];
const PLAN_KEYS = Object.keys(PLANS) as Plan[];
export const recallText = (m: Mail) => (m[2] < 0 ? '' : PLANS[PLAN_KEYS[m[2]]]?.recalls ?? '');

export class Letters {
  mail: Mail | null = null;
  /** What he'll do at the next attack, once somebody has answered. */
  plan: Plan | null = null;
  private serial = 0;
  private last: Plan | null = null;
  private left: number[] = [];
  private forWave = 0;

  /** Is it time for the letter about this attack? */
  due(wave: number, secs: number, roll: () => number) {
    if (this.forWave === wave || secs > LETTER_LEAD || !hasLetter(wave)) return false;
    this.forWave = wave;
    if (!this.left.length) this.left = LETTERS.map((_, i) => i);
    const pick = this.left.splice(Math.floor(roll() * this.left.length), 1)[0];
    this.mail = [++this.serial, pick, this.last ? PLAN_KEYS.indexOf(this.last) : -1];
    return true;
  }

  /** Somebody answered. The first answer counts; gives back the plan, or null if it's too late. */
  answer(serial: number, i: number): Plan | null {
    if (!this.mail || this.mail[0] !== serial) return null;
    const a = LETTERS[this.mail[1]].answers[i];
    if (!a) return null;
    this.mail = null;
    this.plan = this.last = a[1];
    return a[1];
  }

  /** The attack starts: how does he do it? A letter nobody answered makes him grumpy. */
  take(): Plan | null {
    let p = this.plan;
    if (this.mail) { p = this.last = 'ignored'; this.mail = null; }
    this.plan = null;
    return p;
  }
}
