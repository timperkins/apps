// What you can build, what it costs, and what you need first: the tech tree.
// Building something new opens up more of it, starting from the Construction yard.
import type { BuildingKind } from './sprites';
import { CONCORD, DOMINION, type Side } from './sides';

export type Tab = 'base' | 'defense' | 'inf' | 'veh';

export interface Tech {
  id: string;
  name: string;
  tab: Tab;
  cost: number;
  needs: BuildingKind[]; // every one of these, built and standing
  building?: BuildingKind;
  unit?: string; // a unit kind, made at a `from` building and queued up
  from?: BuildingKind;
  blurb: string;
  side?: Side; // only this side can build it (no side: both can)
  cameo?: string; // its build menu picture, if not public/cameos/<id>.png
  dom?: { name: string; cameo: string; blurb?: string }; // how the Dominion's own version is named and pictured
}

export const TABS: { id: Tab; label: string }[] = [
  { id: 'base', label: 'Base' },
  { id: 'defense', label: 'Defense' },
  { id: 'inf', label: 'Infantry' },
  { id: 'veh', label: 'Vehicles' },
];

export const TECH: Tech[] = [
  { id: 'power', name: 'Power plant', tab: 'base', cost: 300, needs: ['yard'], building: 'power', blurb: 'Power for your base.', dom: { name: 'Tesla reactor', cameo: 'dpower', blurb: 'Power for your base, from two great tesla coils.' } },
  { id: 'barracks', name: 'Barracks', tab: 'base', cost: 300, needs: ['power'], building: 'barracks', blurb: 'Trains infantry.', dom: { name: 'Drill hall', cameo: 'dbarracks' } },
  { id: 'refinery', name: 'Ore refinery', tab: 'base', cost: 1500, needs: ['power'], building: 'refinery', blurb: 'Turns ore into credits.', dom: { name: 'Ore smelter', cameo: 'drefinery' } },
  { id: 'silo', name: 'Ore silo', tab: 'base', cost: 150, needs: ['refinery'], building: 'silo', blurb: 'Stores more credits.' },
  { id: 'factory', name: 'Vehicle works', tab: 'base', cost: 2000, needs: ['refinery'], building: 'factory', blurb: 'Builds vehicles.', dom: { name: 'Tank works', cameo: 'dfactory', blurb: 'Builds tanks and Airships.' } },
  { id: 'radar', name: 'Air command', tab: 'base', cost: 1000, needs: ['refinery'], building: 'radar', blurb: 'Radar, a runway, a hangar and four stands for planes: Swift jets and a Paratrooper plane. Comes with no planes. Opens up artillery.', side: CONCORD },
  { id: 'dradar', name: 'Radar station', tab: 'base', cost: 1000, needs: ['refinery'], building: 'radar', blurb: 'Radar that sees a long way round it. Opens up Shock troopers, the Arc tank and the Scorch tank.', side: DOMINION, cameo: 'dradar' },
  { id: 'helipad', name: 'Helipad', tab: 'base', cost: 1000, needs: ['radar'], building: 'helipad', blurb: 'Builds copters.', side: CONCORD },
  { id: 'lab', name: 'Tech lab', tab: 'base', cost: 1500, needs: ['factory', 'radar'], building: 'lab', blurb: 'Opens up the heaviest arms.' },
  { id: 'depot', name: 'Service depot', tab: 'base', cost: 800, needs: ['factory'], building: 'depot', blurb: 'Repairs vehicles parked on its pad, for credits.' },
  { id: 'navy', name: 'Naval yard', tab: 'base', cost: 1000, needs: ['power'], building: 'navy', blurb: 'Built out on open water next to your base. Makes ships, and mends ships parked in its slip, for credits.' },
  { id: 'wall', name: 'Wall', tab: 'defense', cost: 100, needs: ['yard'], building: 'wall', blurb: 'Brick wall. Put one in line with another of your walls, up to 6 cells away, and it fills the gap. Keep placing to build more; tap Wall again (or Esc) to stop.' },
  { id: 'uplink', name: 'Satellite uplink', tab: 'base', cost: 1500, needs: ['radar', 'lab'], building: 'uplink', blurb: 'Reveals the whole map while it stands.', side: CONCORD },
  { id: 'pillbox', name: 'Pillbox', tab: 'defense', cost: 400, needs: ['barracks'], building: 'pillbox', blurb: 'Concrete bunker with a fast machine gun: the key defense against soldiers. Barely scratches vehicles, and grenades and artillery crack it.', side: CONCORD },
  { id: 'tower', name: 'Turret', tab: 'defense', cost: 600, needs: ['barracks'], building: 'tower', blurb: 'Twin anti-tank cannon: tears into vehicles, but does little to soldiers.', side: CONCORD },
  { id: 'fbunk', name: 'Flame bunker', tab: 'defense', cost: 500, needs: ['barracks'], building: 'fbunk', blurb: 'Steel dome with a flame port on every side: burns soldiers that come near. Weak against tanks.', side: DOMINION },
  { id: 'coil', name: 'Arc coil', tab: 'defense', cost: 1200, needs: ['barracks'], building: 'coil', blurb: 'Tesla coil that throws a huge arc at anything on the ground, tanks and soldiers alike. Needs a lot of power.', side: DOMINION },
  { id: 'aa', name: 'Skyguard battery', tab: 'defense', cost: 1000, needs: ['barracks', 'radar'], building: 'aa', blurb: 'Missile launcher that shoots down aircraft. Can\'t hit anything on the ground.' },
  { id: 'prism', name: 'Lumen tower', tab: 'defense', cost: 1500, needs: ['radar', 'lab'], building: 'prism', blurb: 'Long-range light beam. Lumen towers near one that fires beam their light into it and add to the blow.', side: CONCORD },

  { id: 'inf', name: 'G.I.', tab: 'inf', cost: 100, needs: ['barracks'], unit: 'inf', from: 'barracks', blurb: 'Cheap foot soldier. Deploys behind sandbags to hold ground.', side: CONCORD },
  { id: 'dog', name: 'Attack dog', tab: 'inf', cost: 200, needs: ['barracks'], unit: 'dog', from: 'barracks', blurb: 'Fast and sharp-eyed. Kills a soldier in one bite, but cannot hurt vehicles or buildings.', side: CONCORD },
  { id: 'gren', name: 'Grenadier', tab: 'inf', cost: 160, needs: ['barracks'], unit: 'gren', from: 'barracks', blurb: 'Lobs grenades: good against soldiers and buildings.', side: CONCORD },
  { id: 'flamer', name: 'Flame trooper', tab: 'inf', cost: 300, needs: ['barracks'], unit: 'flamer', from: 'barracks', blurb: 'Short-range flamethrower: burns soldiers in groups and sets buildings alight.', side: DOMINION },
  { id: 'levy', name: 'Conscript', tab: 'inf', cost: 90, needs: ['barracks'], unit: 'levy', from: 'barracks', blurb: 'Cheap rifleman in a greatcoat. Comes in numbers.', side: DOMINION },
  { id: 'flaker', name: 'Flak trooper', tab: 'inf', cost: 300, needs: ['barracks'], unit: 'flaker', from: 'barracks', blurb: 'Shoulder flak cannon: shoots down aircraft, and is good against soldiers too.', side: DOMINION },
  { id: 'shock', name: 'Shock trooper', tab: 'inf', cost: 400, needs: ['barracks', 'radar'], unit: 'shock', from: 'barracks', blurb: 'Armored soldier with an arc gun: short range, but the arc goes through tank armor.', side: DOMINION },
  { id: 'eng', name: 'Engineer', tab: 'inf', cost: 500, needs: ['barracks'], unit: 'eng', from: 'barracks', blurb: 'Unarmed. Repairs a bridge from its blockhouse, or one of your buildings, and is used up doing it.' },
  { id: 'rocket', name: 'Rocketeer', tab: 'inf', cost: 300, needs: ['barracks'], unit: 'rocket', from: 'barracks', blurb: 'Foot soldier with a rocket launcher.', side: CONCORD },
  { id: 'cmdo', name: 'Commando', tab: 'inf', cost: 1000, needs: ['barracks', 'lab'], unit: 'cmdo', from: 'barracks', blurb: 'One at a time. Picks off soldiers from range, swims, and blows up buildings and bridges with timed charges.', side: CONCORD },

  { id: 'buggy', name: 'Scout buggy', tab: 'veh', cost: 400, needs: ['factory'], unit: 'buggy', from: 'factory', blurb: 'Fast and light.', side: CONCORD },
  { id: 'apc', name: 'Mule APC', tab: 'veh', cost: 600, needs: ['factory', 'barracks'], unit: 'apc', from: 'factory', blurb: 'Armored carrier for five foot soldiers.', side: CONCORD },
  { id: 'light', name: 'Lancer tank', tab: 'veh', cost: 700, needs: ['factory'], unit: 'light', from: 'factory', blurb: 'The workhorse tank.', side: CONCORD },
  { id: 'brute', name: 'Brute tank', tab: 'veh', cost: 800, needs: ['factory'], unit: 'brute', from: 'factory', blurb: 'Slow, thick-skinned battle tank with a big gun.', side: DOMINION },
  { id: 'flak', name: 'Flak track', tab: 'veh', cost: 800, needs: ['factory'], unit: 'flak', from: 'factory', blurb: 'Half-track with twin flak guns: shoots down aircraft and mows down soldiers. Light armor.', side: DOMINION },
  { id: 'hauler', name: 'Ore hauler', tab: 'veh', cost: 1400, needs: ['factory', 'refinery'], unit: 'hauler', from: 'factory', blurb: 'Gathers ore for the refinery.' },
  { id: 'scorch', name: 'Scorch tank', tab: 'veh', cost: 900, needs: ['factory', 'radar'], unit: 'scorch', from: 'factory', blurb: 'Twin flame projectors: burns soldiers and buildings at short range.', side: DOMINION },
  { id: 'arty', name: 'Howler artillery', tab: 'veh', cost: 800, needs: ['factory', 'radar'], unit: 'arty', from: 'factory', blurb: 'Long-range gun.', side: CONCORD },
  { id: 'comet', name: 'Comet launcher', tab: 'veh', cost: 1300, needs: ['factory', 'radar'], unit: 'comet', from: 'factory', blurb: 'Slow rocket carrier that fires one huge rocket at a time, from further off than anything else on land, and takes a long while to load the next. Can\'t fire on anything close: keep it guarded.', side: CONCORD },
  { id: 'skyguard', name: 'Skyguard tank', tab: 'veh', cost: 900, needs: ['factory', 'radar'], unit: 'skyguard', from: 'factory', blurb: 'Tank carrying a Skyguard missile launcher: shoots down aircraft and keeps up with your army. Can\'t hit anything on the ground.', side: CONCORD },
  { id: 'heavy', name: 'Bastion tank', tab: 'veh', cost: 1200, needs: ['factory', 'lab'], unit: 'heavy', from: 'factory', blurb: 'Heavy twin-gun tank.', side: CONCORD },
  { id: 'lumen', name: 'Lumen tank', tab: 'veh', cost: 1200, needs: ['factory', 'lab'], unit: 'lumen', from: 'factory', blurb: 'Fires a long-range beam of light that splashes over everything near where it lands.', side: CONCORD },
  { id: 'arctank', name: 'Arc tank', tab: 'veh', cost: 1200, needs: ['factory', 'radar'], unit: 'arctank', from: 'factory', blurb: 'Tank carrying a tesla coil: its arc hits tanks hard and jumps to whatever stands next to them.', side: DOMINION },
  { id: 'jugg', name: 'Juggernaut', tab: 'veh', cost: 1750, needs: ['factory', 'lab'], unit: 'jugg', from: 'factory', blurb: 'Huge twin-gun tank, very tough and slow. Its guns reach aircraft too.', side: DOMINION },
  { id: 'airship', name: 'Airship', tab: 'veh', cost: 2000, needs: ['factory', 'lab'], unit: 'airship', from: 'factory', blurb: 'Huge armored airship. Floats slowly over anything and drops heavy bombs on what is under it. Only anti-air can hurt it.', side: DOMINION },
  { id: 'heli', name: 'Kestrel copter', tab: 'veh', cost: 1200, needs: ['helipad', 'lab'], unit: 'heli', from: 'helipad', blurb: 'Rocket copter.', side: CONCORD },
  { id: 'heron', name: 'Heron transport', tab: 'veh', cost: 1200, needs: ['helipad', 'radar'], unit: 'heron', from: 'helipad', blurb: 'Twin-rotor copter that carries five soldiers over anything. Lands on open ground to let them out. Has a door gun.', side: CONCORD },
  { id: 'jet', name: 'Swift jet', tab: 'veh', cost: 1200, needs: ['radar'], unit: 'jet', from: 'radar', blurb: 'Jump jet with three pairs of missiles. Rolls out of the Air command hangar, and flies home to its stand there to rearm. Four planes to an Air command, or twelve on a Carrier.', side: CONCORD },
  { id: 'plane', name: 'Paratrooper plane', tab: 'veh', cost: 1500, needs: ['radar'], unit: 'plane', from: 'radar', blurb: 'Carries eight paratroopers. Waits on its Air command stand until they are ready, then you call them in from the top of the Defense tab. One at a time: lose it and you need a new one.', side: CONCORD },
  { id: 'otter', name: 'Otter hovercraft', tab: 'veh', cost: 900, needs: ['navy'], unit: 'otter', from: 'navy', blurb: 'Unarmed hovercraft that carries twelve soldiers, or three vehicles, over land and water. Comes ashore to let them out.' },
  { id: 'destroyer', name: 'Destroyer', tab: 'veh', cost: 1000, needs: ['navy'], unit: 'destroyer', from: 'navy', blurb: 'Warship with a long-range gun for ships and the shore. Its sonar finds submarines and its depth charges hit them.', side: CONCORD },
  { id: 'sub', name: 'Submarine', tab: 'veh', cost: 1000, needs: ['navy'], unit: 'sub', from: 'navy', blurb: 'Hidden under the water, where only Destroyers can hit it. It comes up to fire a long torpedo that hits ships and Naval yards hard but is slow to reload, and stays surfaced for 8 seconds after (longer if it is hit), open to anything that can hit a ship.', side: DOMINION },
  { id: 'cruiser', name: 'Skyguard cruiser', tab: 'veh', cost: 1200, needs: ['navy', 'radar'], unit: 'cruiser', from: 'navy', blurb: 'Warship with two Skyguard missile launchers that shoot down aircraft from far off. Can\'t hit anything on the ground or water.', side: CONCORD },
  { id: 'carrier', name: 'Carrier', tab: 'veh', cost: 2000, needs: ['navy', 'lab'], unit: 'carrier', from: 'navy', blurb: 'Carries up to 12 Swift jets, which take off from its runway to fight and land back on it to rearm and be mended. Very tough. Select jets and tap the Carrier to land them. New jets land on a Carrier parked at the Naval yard.', side: CONCORD },
  { id: 'mcv', name: 'MCU', tab: 'veh', cost: 2500, needs: ['factory'], unit: 'mcv', from: 'factory', blurb: 'Deploys into another Construction yard.' },
];

// Most of one unit you can have waiting in a queue.
export const QUEUE_MAX = 5;

// Seconds to build something of this cost.
export const buildTime = (cost: number) => Math.max(3, cost / 80);

// Start-up money; after that it comes from ore.
export const START_CREDITS = 5000;

// Power each building makes (+) or uses (-). Short of power, everything
// builds at half speed.
export const POWER: Partial<Record<BuildingKind, number>> = {
  power: 100,
  barracks: -20,
  refinery: -40,
  silo: -10,
  factory: -30,
  radar: -40,
  helipad: -10,
  lab: -75,
  tower: -20,
  pillbox: -15,
  prism: -75,
  aa: -50,
  depot: -25,
  uplink: -100,
  navy: -20,
  coil: -75,
  fbunk: -15,
};

// Credits you can hold: a little of your own, more per refinery and silo.
export const STORE = { base: 3000, refinery: 2000, silo: 3000 };

// Ore: what one clump holds, what a hauler carries, and how fast it digs;
// and how much a field's generator grows back each second.
export const ORE = { node: 600, load: 700, digRate: 70, unloadRate: 350, regrow: 20 };

// Tech oil derricks, out on every map for an Engineer to capture: what one
// pays its new owner at once and then every second, how many strokes a second
// its pumpjack makes, and how far from any start (and either side of the way
// between two) they stand, in screen pixels.
export const DERRICK = { bonus: 1000, rate: 20, strokes: 0.5, clear: 650, off: 420 };

// The Combat test stage: plenty of money, and room to hold it.
export const COMBAT_CREDITS = 50000;
export const COMBAT_STORE = 100000;
