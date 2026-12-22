// Turns a day's stats into a star rating out of 10 and a page of brutal "Yowl" reviews.
import { RIVAL_REVIEWS } from './content';
import type { DayResult, DayStats, Review } from './types';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function scoreDay(stats: DayStats, dayLength: number) {
  const babyTime = Math.max(1, stats.babySec);
  const care = clamp01(1 - (stats.neglect / babyTime) * 0.8 - (stats.crySec / babyTime) * 0.3);
  const clean = clamp01(1 - stats.messSec / dayLength / 9 - stats.toysEnd * 0.012 - stats.messesEnd * 0.01);
  const phone = stats.calls ? clamp01(stats.answered / stats.calls) : 1;
  const parents = stats.parentScores.length ? stats.parentScores.reduce((a, b) => a + b, 0) / stats.parentScores.length : 1;
  const incidents = stats.burnt * 0.012 + stats.woken * 0.02 + stats.overtime / 400;
  const total = clamp01(0.35 * care + 0.15 * clean + 0.1 * phone + 0.4 * parents - incidents);
  return { care, clean, phone, parents, incidents, total };
}

// A total of 0.9 or better is a perfect 10.
export function starsFor(total: number): number {
  return Math.max(0.5, Math.min(10, Math.round((total / 0.9) * 10 * 2) / 2));
}

const pick = <T>(rand: () => number, list: readonly T[]): T => list[Math.floor(rand() * list.length)];

const NAMES = [
  'Brenda K.',
  'Chad M.',
  'Tiffani W.',
  'Greg P.',
  'Madison R.',
  'Doug F.',
  'Skyler J.',
  'Pam T.',
  'Trevor L.',
  'Ashleigh B.',
];

export function rateDay(day: number, stats: DayStats, dayLength: number, rand: () => number): DayResult {
  const s = scoreDay(stats, dayLength);
  const stars = starsFor(s.total);
  const reviews: Review[] = [];
  const names = [...NAMES].sort(() => rand() - 0.5);
  const add = (score: number, text: string) =>
    reviews.push({ who: names[reviews.length % names.length], stars: Math.max(1, Math.round(score * 10)), text });

  if (s.care < 0.6) {
    add(
      s.care,
      pick(rand, [
        'Picked up my son and he was crying so hard he got hiccups. The hiccups were also crying.',
        'My daughter came home hungry, tired, and with a diaper that could be seen from space.',
        `I counted ${Math.round(stats.crySec)} seconds of screaming on the baby cam. I stopped counting. I started screaming.`,
      ]),
    );
  } else if (s.care < 0.85) {
    add(
      s.care,
      pick(rand, [
        'Baby was mostly fed. Mostly changed. Mostly. That word is doing a lot of work.',
        'Only cried for part of the day, which is a new record for this place.',
      ]),
    );
  } else {
    add(
      s.care,
      pick(rand, [
        'Baby came home clean, fed AND napped. Suspicious. Checking for hidden cameras.',
        'My kid was happy. I am confused and a little threatened.',
      ]),
    );
  }
  if (s.clean < 0.8) {
    add(
      s.clean,
      pick(rand, [
        `Stepped in ${stats.messesEnd || 'several'} mystery puddles at pickup. One of them was warm.`,
        `There were ${stats.toysEnd} toys on the floor. I tripped on a train. The train won.`,
        'The smell. THE SMELL. I can still smell it. I am smelling it right now.',
      ]),
    );
  }
  if (stats.answered < stats.calls) {
    add(
      s.phone,
      `Called ${stats.calls - stats.answered + 2} times. Nobody answered. I could hear the phone ringing from the parking lot.`,
    );
  } else if (stats.calls > 0) {
    add(Math.min(1, s.phone), 'They actually answered the phone! A baby was screaming in the background but still.');
  }
  if (stats.stormed > 0) {
    add(
      0.1,
      `Waited forever at drop-off and gave up. ${stats.stormed > 1 ? `${stats.stormed} of us` : 'I'} went next door instead. They gave me a mimosa.`,
    );
  }
  if (stats.badPickups.length) add(Math.min(0.4, s.parents), `${pick(rand, stats.badPickups)} That's a direct quote. From me.`);
  if (stats.burnt > 1) add(0.3, `Smelled burnt formula from my car. ${stats.burnt} times. I don't know how I know the number.`);
  if (stats.woken > 1) add(0.3, 'Watched a new hire try to put a sleeping baby in a crib. It woke up. It woke up ANGRY.');
  if (s.parents > 0.8)
    add(
      s.parents,
      pick(rand, [
        'The staff were weirdly polite. Almost like they were trying.',
        'Line moved fast. Someone even said sorry. 10/10 on the apology.',
      ]),
    );
  if (stars < 6) reviews.push({ who: 'Totally Real Parent', stars: 1, text: pick(rand, RIVAL_REVIEWS) });
  if (stars >= 10)
    reviews.unshift({ who: 'Doreen (Manager)', stars: 10, text: "Fine. FINE. You did good. Don't let it go to your head." });

  return {
    day,
    stars,
    reviews: reviews.slice(0, 5),
    breakdown: [
      { label: 'Baby care', score: s.care },
      { label: 'Parents', score: s.parents },
      { label: 'Cleanliness', score: s.clean },
      { label: 'Phone', score: s.phone },
    ],
    stats,
  };
}
