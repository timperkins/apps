import './style.css';
import { realize } from '../shared/icons';
import { runGate } from './gate';

// The ROG game picker. Older games are their own apps in this repo (apps/<id>/), deployed to
// <id>.trom.dev. Newer ones (path: true) live in games/<id>/ and are served at rog.trom.dev/<id>/.

interface Game {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
  color: string;
  /** Served from this site at /<id>/ (games/<id>/) instead of <id>.trom.dev. */
  path?: boolean;
}

const GAMES: Game[] = [
  {
    id: 'dino',
    name: 'Dino Roar',
    emoji: '🦖',
    blurb: "You're a T-rex. Chomp the humans, battle other dinos, or race up to 8 friends through the jungle.",
    color: '#3fa34d',
  },
  {
    id: 'my-hotel',
    name: 'My Hotel',
    emoji: '🏨',
    blurb: 'Run your own little hotel: check guests in, clean rooms, and keep building.',
    color: '#e08a2c',
  },
  {
    id: 'your-doom',
    name: 'Your Doom',
    emoji: '🪓',
    blurb: 'Head out into the snowy woods, chop wood, and sell it to the camp.',
    color: '#4a8fd6',
  },
  {
    id: 'rocket-designer',
    name: 'Rocket Designer',
    emoji: '🚀',
    blurb: 'Design a rocket with your face on it, print it, launch it and fly to the planets.',
    color: '#8a4fd8',
  },
  {
    id: 'football-battle',
    name: 'Football Battle',
    emoji: '🏈',
    blurb: 'Own a football team and beat the other cities. Throw, dash, tackle and kick field goals. Up to 8 players.',
    color: '#2f8f3a',
  },
  {
    id: 'lava-escape',
    name: 'Lava Escape',
    emoji: '🌋',
    blurb: 'The floor is melting! Race up to 8 friends up the tower to the rescue balloon.',
    color: '#e8461a',
  },
  {
    id: 'cookie-tapper',
    name: 'Cookie Tapper',
    emoji: '🍪',
    blurb: 'Tap a giant cookie, double your taps, and hire grandmas, rolling pins and PCs to bake for you.',
    color: '#c9772f',
  },
  {
    id: 'hatchlings',
    name: 'Hatchlings',
    emoji: '🥚',
    blurb: "Hatch a monster from an egg, raise it, and battle your friends' monsters.",
    color: '#d6408f',
  },
  {
    id: 'treasure-island',
    name: 'Treasure Island',
    emoji: '🏝️',
    blurb: 'Dig for gold with your treasure map, and watch out for pirates! Up to 8 players.',
    color: '#d9a21b',
  },
  {
    id: 'motorcycle-run',
    name: 'Motorcycle Run!',
    emoji: '🏍️',
    blurb: 'Ride over blades, sharks and water, through tubes and loop-de-loops, on 50 crazy maps. Blow up the boulder with TNT!',
    color: '#e0a800',
    path: true,
  },
  {
    id: 'destroy-or-destruction',
    name: 'Destroy or Destruction',
    emoji: '⚔️',
    blurb: 'Learn to defend yourself, earn your lightsaber, raid ships in space and beat 11 bosses.',
    color: '#c2362c',
    path: true,
  },
  {
    id: 'bounty-hunter',
    name: 'Bounty Hunter',
    emoji: '💎',
    blurb: 'Shiny armor, a jetpack and a boss on every planet. Sell your treasure and save your friend Pip!',
    color: '#d89a1e',
    path: true,
  },
  {
    id: 'star-wars',
    name: 'Star Wars',
    emoji: '🍑',
    blurb: 'Be Roger, Derek, Kasen or Hendrix. Save the city from the sky, or flatten it with a butt slam!',
    color: '#5b6cf0',
    path: true,
  },
  {
    id: 'ice-cream-tower',
    name: 'Ice Cream Tower',
    emoji: '🍦',
    blurb: 'Stack scoops as high as you can without dropping them. Up to 8 players.',
    color: '#ff7aa8',
    path: true,
  },
  {
    id: 'shark-tank-escape',
    name: 'Shark Tank Escape',
    emoji: '🦈',
    blurb: 'Grab treasure off the reef and get it to the boat before the shark gets you. Up to 8 players.',
    color: '#1f8fc4',
    path: true,
  },
  {
    id: 'candy-factory',
    name: 'Candy Factory',
    emoji: '🍭',
    blurb: 'Build candy machines and make them faster and faster. Race up to 8 friends.',
    color: '#e64980',
    path: true,
  },
  {
    id: 'ninja-rooftops',
    name: 'Ninja Rooftops',
    emoji: '🥷',
    blurb: 'Run and jump across the city rooftops, dodge spikes, saws and lasers, and race up to 8 friends to the gong.',
    color: '#c8203c',
    path: true,
  },
  {
    id: 'dragon-rider',
    name: 'Dragon Rider',
    emoji: '🐉',
    blurb: 'Fly a dragon to the Sky Castle. Grab gems, dodge storms and race up to 8 friends.',
    color: '#2a9d8f',
    path: true,
  },
  {
    id: 'snowball-fort',
    name: 'Snowball Fort',
    emoji: '⛄',
    blurb: 'Build a snow fort with your team, then win the snowball fight. Up to 8 players.',
    color: '#3b8ee8',
    path: true,
  },
  {
    id: 'volcano-island',
    name: 'Volcano Island',
    emoji: '🏝️',
    blurb: 'Chop wood, build a shelter, and sail away on a raft before the volcano blows. Up to 8 players.',
    color: '#1f8fb4',
    path: true,
  },
  {
    id: 'zombie-farm',
    name: 'Zombie Farm',
    emoji: '🧟',
    blurb: 'Grow crops by day and protect your farm from zombies at night. Solo or up to 8 players.',
    color: '#4f9a2f',
    path: true,
  },
  {
    id: 'underwater-city',
    name: 'Underwater City',
    emoji: '🐠',
    blurb: 'Build a city under the sea for the fish people. Pumps for air, kelp for food, and watch out for sharks!',
    color: '#1b8fc4',
    path: true,
  },
  {
    id: 'space-restaurant',
    name: 'Space Restaurant',
    emoji: '🛸',
    blurb: 'Cook weird alien food for hungry space customers. Cook together with up to 8 friends.',
    color: '#6a3fd0',
    path: true,
  },
  {
    id: 'monster-truck-smash',
    name: 'Monster Truck Smash',
    emoji: '🛻',
    blurb: 'Jump ramps, crush cars and do flips, then upgrade your truck. Up to 8 players.',
    color: '#e8a31a',
    path: true,
  },
  {
    id: 'bug-battle',
    name: 'Bug Battle',
    emoji: '🪲',
    blurb: 'Raise ants, beetles and spiders, then battle up to 8 friends on a tree stump.',
    color: '#5a9a2f',
    path: true,
  },
  {
    id: 'skate-park',
    name: 'Skate Park',
    emoji: '🛹',
    blurb: 'Ollie, flip, grab and grind for big combos. Earn coins to unlock new boards. Up to 8 players.',
    color: '#3a7bd5',
    path: true,
  },
  {
    id: 'bake-off',
    name: 'Bake-Off',
    emoji: '🎂',
    blurb: 'Race up to 8 friends to bake the fanciest cake: mix, bake, stack layers and decorate.',
    color: '#e0407e',
    path: true,
  },
  {
    id: 'alien-defense',
    name: 'Alien Invasion Defense',
    emoji: '🛸',
    blurb: 'UFOs are coming! Build laser towers and protect Earth. Team up with up to 8 friends.',
    color: '#2ee6c5',
    path: true,
  },
  {
    id: 'moon-base',
    name: 'Moon Base',
    emoji: '🌙',
    blurb: 'Build a base on the moon, grow space food in greenhouses, and catch meteor crystals. Up to 8 players.',
    color: '#5b63d8',
    path: true,
  },
  {
    id: 'pet-hotel',
    name: 'Pet Hotel',
    emoji: '🐶',
    blurb: 'Feed, wash and play with puppies, kitties and even dragons, and grow your pet hotel. Up to 8 players.',
    color: '#ff7a59',
    path: true,
  },
  {
    id: 'maze-monster',
    name: 'Maze Monster',
    emoji: '👹',
    blurb: 'Find 3 keys and escape the dark maze before the monster catches you. Up to 8 players.',
    color: '#7a2fe0',
    path: true,
  },
  {
    id: 'penguin-slide',
    name: 'Penguin Slide',
    emoji: '🐧',
    blurb: 'Belly-slide down icy hills, grab fish, and race up to 8 friends to the igloo.',
    color: '#2a8fd6',
    path: true,
  },
  {
    id: 'wild-west',
    name: 'Wild West Showdown',
    emoji: '🤠',
    blurb: 'Quick-draw water pistols at the bandit, then grab gold in the gold rush. Up to 8 players.',
    color: '#c7772a',
    path: true,
  },
  {
    id: 'mini-golf',
    name: 'Mini Golf Madness',
    emoji: '⛳',
    blurb: 'Crazy mini golf with loops, lava, windmills and moving walls. Up to 8 players.',
    color: '#2fb84f',
    path: true,
  },
  {
    id: 'superhero-academy',
    name: 'Superhero Academy',
    emoji: '🦸',
    blurb: "Train your hero, unlock super powers, and smash Doctor Gloom's robots with up to 8 friends.",
    color: '#6a3fd0',
    path: true,
  },
  {
    id: 'tiny-cars',
    name: 'Tiny Cars',
    emoji: '🏎️',
    blurb: 'Race toy cars around a giant kitchen. Dodge milk puddles and hit the zoom pads. Up to 8 players.',
    color: '#2f80ed',
    path: true,
  },
  {
    id: 'pizza-rush',
    name: 'Pizza Rush',
    emoji: '🍕',
    blurb: 'Run a pizza shop: make, bake and deliver pizzas, then get a bigger oven and delivery scooters. Up to 8 players.',
    color: '#e0402f',
    path: true,
  },
  {
    id: 'castle-siege',
    name: 'Castle Siege',
    emoji: '🏰',
    blurb: "Build a castle, hide your crown, then fling rocks and bombs at your friends' castles. Up to 8 players.",
    color: '#5b6ee1',
    path: true,
  },
  {
    id: 'jungle-explorer',
    name: 'Jungle Explorer',
    emoji: '🌴',
    blurb: 'Swing on vines over the crocodile river and find the hidden temple. Race up to 8 friends.',
    color: '#2f9a4a',
    path: true,
  },
  {
    id: 'haunted-house',
    name: 'Haunted House',
    emoji: '👻',
    blurb: 'Hide and seek in a spooky house. Hide from the ghosts, or be the ghost and find everyone. Up to 8 players.',
    color: '#7b52e0',
    path: true,
  },
  {
    id: 'robot-arena',
    name: 'Robot Builder Arena',
    emoji: '🤖',
    blurb: 'Build a robot from parts, then battle computer robots or up to 8 friends in the arena.',
    color: '#3a7bd5',
    path: true,
  },
];

function gameUrl(g: Game): string {
  // relative, so it also works on preview channels
  return g.path ? `./${g.id}/` : `https://${g.id}.trom.dev/`;
}

const list = document.querySelector<HTMLUListElement>('#games')!;
for (const g of GAMES) {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.className = 'card';
  a.href = gameUrl(g);
  a.style.setProperty('--accent', g.color);
  a.innerHTML = `
    <span class="icon" aria-hidden="true"></span>
    <span class="text">
      <span class="name"></span>
      <span class="blurb"></span>
    </span>
    <span class="play" aria-hidden="true">▶</span>`;
  a.querySelector('.icon')!.textContent = g.emoji;
  a.querySelector('.name')!.textContent = g.name;
  a.querySelector('.blurb')!.textContent = g.blurb;
  li.append(a);
  list.append(li);
}

runGate(() => {
  document.querySelector<HTMLElement>('#hub')!.hidden = false;
});

realize(list);
