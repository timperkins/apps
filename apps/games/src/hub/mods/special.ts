// Each game's own mods and what its Advanced mode adds. A game reads them with modOn('id') and advanced() from
// ./state. A game with no entry here still gets every mod in list.ts and the Advanced mode in advanced.ts.
import type { Mod } from './list';

type Own = Omit<Mod, 'group'>;
export interface GameExtras {
  mods?: Own[];
  /** What Advanced mode adds in this game, one line each. */
  advanced?: string[];
}

// Mods that mean the same thing in lots of games. `p` marks the ones that make you stronger: they rest while someone
// else is playing with you.
const p = (id: string, icon: string, name: string, note: string): Own => ({ id, icon, name, note, power: true });
const god = p('god', '😇', 'Can’t be hurt', 'Nothing can hurt you.');
const mega = p('mega', '💪', 'Mega strong', 'You hit four times as hard.');
const quick = p('quick', '⚡', 'Super quick', 'You attack more than twice as fast.');
const rich = p('rich', '💰', 'Rich', 'You get five times the money.');
const magnet = p('magnet', '🧲', 'Magnet', 'Everything you can pick up flies to you.');
const moon = p('moon', '🌙', 'Moon jumps', 'Jump much higher and float down.');
const sleepy = (who: string) => p('sleepy', '😴', `Sleepy ${who}`, `The ${who} are half as fast.`);
const bigheads: Own = { id: 'bigheads', icon: '🎈', name: 'Big heads', note: 'Everyone else has a giant head.' };

const tankExtras: GameExtras = {
  mods: [
    god, mega, quick, sleepy('bots'),
    p('multishot', '🔱', 'Bullet fan', 'Shoot four more bullets every time.'),
    p('homing', '🧲', 'Homing bullets', 'Your bullets turn toward enemy tanks.'),
    p('bouncy', '🎾', 'Bouncy bullets', 'Bullets bounce off walls again and again.'),
    p('turbo', '🏎️', 'Turbo', 'Your tank drives much faster.'),
    p('smart', '📚', 'Fast learner', 'You get five times the XP.'),
  ],
  advanced: ['Pick a power card for every 4 tanks you destroy', 'A 👑 TITAN tank rolls in with six times the health'],
};

export const EXTRAS: Record<string, GameExtras> = {
  'zombie-invasion': {
    mods: [
      god, mega, quick, rich, moon, sleepy('zombies'), bigheads,
      p('multishot', '🎯', 'Arrow storm', 'Shoot four more arrows every time.'),
      p('boomshot', '💥', 'Boom arrows', 'Every arrow explodes.'),
    ],
    advanced: ['Pick a power card after every wave', 'Glowing zombies that are tough, fast or go pop'],
  },
  battle: {
    mods: [
      god, mega, quick, moon, sleepy('bots'), bigheads,
      p('ammo', '♾️', 'Endless ammo', 'You never run out.'),
      p('arsenal', '🧰', 'Full bag', 'Start every round with five weapons.'),
    ],
    advanced: ['Pick a power card after every round', 'Bots get better every round and a 👑 Champion shows up', 'Supply drops with strong weapons'],
  },
  'nova-blitz': {
    mods: [
      god, mega, quick, magnet,
      p('multishot', '🔱', 'Cannons everywhere', 'Shoots to the sides and behind you too.'),
      p('bombs', '💣', 'Endless bombs', 'Bombs never run out.'),
    ],
    advanced: ['Pick a power card halfway through and after every boss', 'Glowing elite ships that drop more'],
  },
  'moonlight-mayhem': {
    mods: [god, mega, quick, rich, magnet, sleepy('monsters'), p('smart', '📚', 'Fast learner', 'You level up three times as fast.')],
    advanced: ['Weapons at the top level can turn into SUPER weapons', 'Twice as many big ones, and they shoot'],
  },
  'zomby-defender': {
    mods: [
      god, mega, quick, rich, moon, sleepy('players'),
      p('power', '✨', 'Endless power', 'Your special power is ready again almost right away.'),
    ],
    advanced: ['Pick a power card after every wave', 'Surprise waves, like an archer army or a Big Player parade'],
  },
  tanks: tankExtras,
  tanks2: tankExtras,
};
