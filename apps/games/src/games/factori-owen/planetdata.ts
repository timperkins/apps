// The four new planets' recipes and research (Owen's page). Every planet's things are made from
// what you find there: lava and carbon on Magmora, ice on Frostholm, jellyfruit on Jellora and
// thunder debris on Voltaris. Recipes marked planet-* unlock the first time you land there.
import type { ItemId, Recipe, Tech } from './data';

const r = (out: ItemId, count: number, time: number, ing: [ItemId, number][], extra: Partial<Recipe> = {}): Recipe =>
  ({ id: out, out, count, time, ing, hand: true, ...extra });
const m = (id: string, out: ItemId, count: number, time: number, ing: [ItemId, number][], extra: Partial<Recipe> = {}): Recipe =>
  ({ id, out, count, time, ing, hand: false, ...extra });

export const PLANET_RECIPES: Recipe[] = [
  // every rocket silo comes with a landing pad, and you can make more
  r('landing-pad', 1, 5, [['owen-plate', 20], ['stone-brick', 20], ['circuit', 5]], { unlock: 'rocket-silo' }),
  // Magmora: carbon and lava make molten Owen and molten copper in a foundry, then it pours them into plates
  r('foundry', 1, 5, [['owen-plate', 20], ['stone-brick', 20], ['circuit', 10]], { unlock: 'planet-lava' }),
  m('molten-owen', 'molten-owen', 50, 4, [['lava', 100], ['carbon', 1]], { machine: 'foundry', unlock: 'planet-lava' }),
  m('molten-copper', 'molten-copper', 50, 4, [['lava', 100], ['carbon', 1]], { machine: 'foundry', unlock: 'planet-lava' }),
  m('cast-owen', 'owen-plate', 5, 2, [['molten-owen', 20]], { machine: 'foundry', unlock: 'planet-lava' }),
  m('cast-copper', 'copper-plate', 5, 2, [['molten-copper', 20]], { machine: 'foundry', unlock: 'planet-lava' }),
  m('cast-stone', 'stone', 3, 2, [['lava', 50]], { machine: 'foundry', unlock: 'planet-lava' }),
  m('magma-pack', 'magma-pack', 1, 10, [['molten-owen', 40], ['carbon', 2], ['circuit', 1]], { machine: 'foundry', unlock: 'planet-lava' }),
  // Frostholm: melt ice into water, then wash ore in it to get plates
  m('melt-ice', 'water', 40, 1, [['ice', 1]], { unlock: 'planet-ice' }),
  m('wash-owen', 'owen-plate', 3, 2, [['water', 20], ['owen-ore', 2]], { unlock: 'planet-ice' }),
  m('wash-copper', 'copper-plate', 3, 2, [['water', 20], ['copper-ore', 2]], { unlock: 'planet-ice' }),
  m('frost-pack', 'frost-pack', 1, 8, [['water', 40], ['ice', 3], ['circuit', 1]], { unlock: 'planet-ice' }),
  // Jellora: jellyfruit from the jelly trees
  r('jelly-pack', 1, 8, [['jellyfruit', 4], ['owen-plate', 1]], { unlock: 'planet-plant' }),
  r('jelly', 1, 2, [['jellyfruit', 3]], { unlock: 'jelly' }),
  // Voltaris: recyclers turn thunder debris into a ton of things
  r('recycler', 1, 4, [['owen-plate', 10], ['owen-gear', 5], ['circuit', 3]], { unlock: 'planet-thunder' }),
  r('em-plate', 1, 3.2, [['em-ore', 1]], { smelt: true, hand: false, unlock: 'planet-thunder' }),
  r('electro-pack', 1, 10, [['em-plate', 2], ['circuit', 2], ['copper-cable', 4]], { unlock: 'planet-thunder' }),
];

const T = (id: string, name: string, desc: string, packs: ItemId[], units: number, time: number, requires: string[]): Tech =>
  ({ id, name, desc, packs, units, time, requires });

export const PLANET_TECHS: Tech[] = [
  T('heat-drills', 'Heat drills', 'Magma-warmed drills: drills and your hands mine 30% faster.', ['magma-pack'], 100, 20, ['thrusters']),
  T('lava-armor', 'Lava skin', 'You can take 50% more damage before you fall over.', ['magma-pack'], 100, 20, ['thrusters']),
  T('fast-thrusters', 'Frost thrusters', 'Space platform thrusters fly twice as fast and burn half the ice.', ['frost-pack'], 100, 20, ['thrusters']),
  T('stack-grabbers', 'Stack grabbers', 'Every robo arm carries up to 4 items at a time.', ['frost-pack', 'electro-pack'], 150, 20, ['thrusters']),
  T('jelly', 'Jelly', 'Make jelly from jellyfruit. Eat it (J) to heal 5% of your health and run 65% faster for 20 seconds.', ['jelly-pack'], 50, 15, ['thrusters']),
  T('mega-backpack', 'Mega backpack', '40 more inventory slots.', ['jelly-pack', 'magma-pack'], 150, 20, ['thrusters']),
  T('better-recyclers', 'Better recyclers', 'Recyclers work twice as fast and give back 50% more.', ['electro-pack'], 100, 20, ['thrusters']),
  T('super-labs', 'Super labs', 'Labs research twice as fast.', ['magma-pack', 'frost-pack', 'jelly-pack', 'electro-pack'], 200, 25, ['thrusters']),
];

export const PLANET_TECH_ICON: Record<string, ItemId> = {
  'heat-drills': 'magma-pack', 'lava-armor': 'molten-owen', 'fast-thrusters': 'thruster', 'stack-grabbers': 'fast-inserter',
  jelly: 'jelly', 'mega-backpack': 'jellyfruit', 'better-recyclers': 'recycler', 'super-labs': 'electro-pack',
};

/** The science pack each new planet makes, in planet order (Sulvise has none of its own). */
export const PLANET_PACKS: ItemId[] = ['magma-pack', 'frost-pack', 'jelly-pack', 'electro-pack'];
