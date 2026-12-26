// The pictures hidden in the sky. Stars are on a 0–10 grid (x right, y down);
// lines are "a-b" pairs of star numbers. Easiest first.
export interface Shape {
  id: string;
  name: string;
  story: string;
  stars: [number, number][];
  lines: [number, number][];
}

function L(s: string): [number, number][] {
  return s.split(' ').map((p) => p.split('-').map(Number) as [number, number]);
}

export const SHAPES: Shape[] = [
  {
    id: 'house', name: 'The Little House',
    story: 'Sky sprites leave the porch light on for anyone who gets lost on the way home.',
    stars: [[2, 5], [5, 2], [8, 5], [8, 9], [2, 9]],
    lines: L('0-1 1-2 2-3 3-4 4-0 0-2'),
  },
  {
    id: 'kite', name: 'The Kite',
    story: 'Nobody knows who is holding the string. Some say it is the wind itself.',
    stars: [[5, 0.5], [8, 3.5], [5, 7.5], [2, 3.5], [4, 9], [6, 10]],
    lines: L('0-1 1-2 2-3 3-0 0-2 2-4 4-5'),
  },
  {
    id: 'crown', name: 'The Sleepy Crown',
    story: 'It belongs to the Moon, who takes it off every night before bed.',
    stars: [[1, 8], [9, 8], [9, 3], [7, 5.5], [5, 2], [3, 5.5], [1, 3]],
    lines: L('0-1 1-2 2-3 3-4 4-5 5-6 6-0'),
  },
  {
    id: 'fish', name: 'The Wish Fish',
    story: 'Spot it on a clear night and it will swim off with one of your wishes.',
    stars: [[1, 5], [4, 2.5], [7, 5], [4, 7.5], [9.5, 2.5], [9.5, 7.5]],
    lines: L('0-1 1-2 2-3 3-0 2-4 4-5 5-2'),
  },
  {
    id: 'cat', name: 'The Night Cat',
    story: 'It naps all day and only comes out after dark, like every good cat.',
    stars: [[2, 1], [3.5, 3], [6.5, 3], [8, 1], [8.5, 6], [5, 8.5], [1.5, 6]],
    lines: L('0-1 1-2 2-3 3-4 4-5 5-6 6-0'),
  },
  {
    id: 'turtle', name: 'The Slow Turtle',
    story: 'It has been crossing the sky for a thousand years and is in no hurry at all.',
    stars: [[2, 6], [3.5, 3], [6.5, 3], [8, 6], [9.8, 5], [2.5, 8.2], [7.5, 8.2], [0.4, 7]],
    lines: L('0-1 1-2 2-3 3-0 3-4 0-5 3-6 0-7'),
  },
  {
    id: 'rocket', name: 'The Rocket',
    story: 'Someone launched it long ago and it decided the stars were the best place to park.',
    stars: [[5, 0.5], [6.5, 3], [6.5, 7], [3.5, 7], [3.5, 3], [8.2, 9], [1.8, 9], [5, 9.6]],
    lines: L('0-1 1-2 2-3 3-4 4-0 2-5 3-6 3-7 7-2'),
  },
  {
    id: 'teacup', name: 'The Teacup',
    story: 'Filled with warm starlight cocoa. Careful, it is still a bit hot.',
    stars: [[1.5, 3], [7.5, 3], [6.5, 7.5], [2.5, 7.5], [9.6, 3.8], [9.6, 6], [6.83, 6], [0.3, 9], [9, 9]],
    lines: L('0-1 1-6 6-2 2-3 3-0 1-4 4-5 5-6 7-8'),
  },
  {
    id: 'sailboat', name: 'The Sailboat',
    story: 'It sails across the Milky Way, which is a very long river made of stars.',
    stars: [[1, 7], [9, 7], [7.5, 9], [2.5, 9], [5, 7], [5, 1], [8.5, 6], [2, 6]],
    lines: L('0-4 4-1 1-2 2-3 3-0 4-5 5-6 6-4 5-7 7-4'),
  },
  {
    id: 'bunny', name: 'The Moon Bunny',
    story: 'It hops from star to star. You just helped it find its ears.',
    stars: [[3.5, 4.5], [2.4, 0.4], [4.4, 1.2], [6.5, 4.5], [7.6, 0.4], [5.6, 1.2], [8.2, 7], [5, 9.4], [1.8, 7]],
    lines: L('0-1 1-2 2-0 3-4 4-5 5-3 0-3 3-6 6-7 7-8 8-0'),
  },
  {
    id: 'owl', name: 'The Wise Owl',
    story: 'It stays up all night keeping watch, so the other stars can twinkle in peace.',
    stars: [[3, 0.8], [7, 0.8], [8, 4], [7.5, 8], [5, 9.6], [2.5, 8], [2, 4], [5, 2.5], [3.8, 4.6], [6.2, 4.6], [5, 6]],
    lines: L('0-7 7-1 1-2 2-3 3-4 4-5 5-6 6-0 8-10 10-9 9-8'),
  },
  {
    id: 'whale', name: 'The Star Whale',
    story: 'The biggest thing in the night sky. When it sings, new stars are born.',
    stars: [[2, 5], [4, 3], [7.5, 3], [9.6, 5.5], [7.5, 7.8], [4, 7.8], [0.3, 3], [0.3, 7], [6.4, 0.6], [8.6, 0.6]],
    lines: L('0-1 1-2 2-3 3-4 4-5 5-0 0-6 6-7 7-0 2-8 2-9'),
  },
  {
    id: 'mushroom', name: 'The Glow Mushroom',
    story: 'Fireflies meet under it when it rains, even though it never rains up there.',
    stars: [[0.8, 5.5], [2.2, 2.4], [5, 1], [7.8, 2.4], [9.2, 5.5], [6.4, 5.5], [6.8, 9.5], [3.2, 9.5], [3.6, 5.5]],
    lines: L('0-1 1-2 2-3 3-4 4-5 5-6 6-7 7-8 8-0 8-5'),
  },
  {
    id: 'umbrella', name: 'The Lost Umbrella',
    story: 'Somebody left it on a cloud. They are still looking for it.',
    stars: [[0.6, 5.2], [2.4, 2], [5, 0.8], [7.6, 2], [9.4, 5.2], [5, 5.2], [5, 9], [3.5, 9.8], [2.4, 8.4]],
    lines: L('0-1 1-2 2-3 3-4 4-5 5-0 2-5 5-6 6-7 7-8'),
  },
  {
    id: 'butterfly', name: 'The Dusk Butterfly',
    story: 'It only opens its wings at sunset, and the colors fall off as stars.',
    stars: [[5, 3], [5, 7.5], [1.2, 1], [0.6, 4.6], [1.8, 8.8], [8.8, 1], [9.4, 4.6], [8.2, 8.8], [3.6, 0.6], [6.4, 0.6]],
    lines: L('0-1 0-2 2-3 3-1 3-4 4-1 0-5 5-6 6-1 6-7 7-1 0-8 0-9'),
  },
  {
    id: 'snail', name: 'The Snail Express',
    story: 'It has been crossing the sky for a thousand years. It says it is nearly there.',
    stars: [[0.5, 9], [8, 9], [9.5, 5], [8.6, 2.6], [10.2, 3], [7.4, 6.6], [5.4, 3.2], [2.2, 4], [1.4, 7], [4.6, 6]],
    lines: L('0-1 1-2 2-3 2-4 1-5 5-6 6-7 7-8 8-0 5-9 9-7'),
  },
  {
    id: 'castle', name: 'The Cloud Castle',
    story: 'The Sleepy Moon lives here. Please knock quietly.',
    stars: [[1, 9.5], [1, 3], [2.4, 0.6], [3.8, 3], [3.8, 5], [6.2, 5], [6.2, 3], [7.6, 0.6], [9, 3], [9, 9.5], [5, 7]],
    lines: L('0-1 1-2 2-3 3-1 3-4 4-5 5-6 6-7 7-8 8-6 8-9 9-0 0-10 10-9'),
  },
  {
    id: 'robot', name: 'The Rusty Robot',
    story: 'It was built to count the stars. It lost count and is happy to start again.',
    stars: [[2.5, 1.5], [7.5, 1.5], [7.5, 4.5], [2.5, 4.5], [2, 6], [8, 6], [7, 9.8], [3, 9.8], [5, 0], [0.4, 8], [9.6, 8]],
    lines: L('0-8 8-1 0-1 1-2 2-3 3-0 3-4 2-5 4-5 5-6 6-7 7-4 4-9 5-10'),
  },
  {
    id: 'octopus', name: 'The Ink Octopus',
    story: 'All the dark in the night is its ink. It says sorry about that.',
    stars: [[3, 1.6], [7, 1.6], [8, 4.6], [6.4, 6], [3.6, 6], [2, 4.6], [0.4, 8], [2.6, 9.6], [5, 8.8], [7.4, 9.6], [9.6, 8]],
    lines: L('0-1 1-2 2-3 3-4 4-5 5-0 5-6 4-7 4-8 8-3 3-9 2-10'),
  },
  {
    id: 'dragon', name: 'The Last Dragon',
    story: 'You found every picture in the sky, so it wakes up and winks at you.',
    stars: [[0.4, 2.6], [2.4, 0.8], [2.6, 3.4], [4, 5.4], [5.6, 0.6], [9, 1.8], [6.8, 5], [8.4, 7.2], [10, 5.2], [4.2, 8], [3.2, 9.9], [7.2, 9.6]],
    lines: L('0-1 1-2 2-0 2-3 3-4 4-5 5-6 3-6 6-7 7-8 3-9 9-7 9-10 7-11'),
  },
];

/** A small drawing of a shape, for the sky map and the menu. */
export function shapeSvg(s: Shape, done: Set<string> | 'all' | 'none', cls = ''): string {
  const isDone = (a: number, b: number) => done === 'all' || (done !== 'none' && done.has(edgeKey(a, b)));
  const lines = s.lines
    .map(([a, b]) => {
      const [x1, y1] = s.stars[a];
      const [x2, y2] = s.stars[b];
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${isDone(a, b) ? 'on' : ''}"/>`;
    })
    .join('');
  const dots = s.stars.map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".45"/>`).join('');
  return `<svg class="${cls}" viewBox="-1 -1 12 12" aria-hidden="true">${lines}${dots}</svg>`;
}

export const edgeKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
