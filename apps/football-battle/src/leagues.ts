// Leagues: win the championship and your team moves up to the next one, with tougher teams,
// bigger prizes and new weather. And the challenge each game has for some extra money.
import type { Mood } from './levels';
import type { Match, Side } from './sim';
import type { Stats } from './teams';

export interface League {
  name: string;
  emoji: string;
  /** Added to every stat of the other teams. */
  boost: number;
  /** Extra stars for their players. */
  stars: number;
  /** Win and ticket money are times this. */
  pay: number;
  /** The weather games are played in, one after the other. */
  weather: Mood[];
}

export const LEAGUES: League[] = [
  { name: 'Backyard League', emoji: '🌾', boost: 0, stars: 0, pay: 1, weather: ['day', 'day', 'dusk'] },
  { name: 'City League', emoji: '🏙️', boost: 0.5, stars: 0.3, pay: 1.4, weather: ['day', 'rain', 'dusk'] },
  { name: 'State League', emoji: '🏟️', boost: 1, stars: 0.6, pay: 1.8, weather: ['dusk', 'day', 'fog', 'rain'] },
  { name: 'Snow League', emoji: '❄️', boost: 1.5, stars: 0.9, pay: 2.3, weather: ['snow', 'dawn', 'blizzard', 'night'] },
  { name: 'Pro League', emoji: '🏆', boost: 2.1, stars: 1.2, pay: 3, weather: ['day', 'night', 'storm', 'snow'] },
  { name: 'Champions League', emoji: '🌟', boost: 2.7, stars: 1.6, pay: 4, weather: ['night', 'rain', 'dusk', 'blizzard'] },
  { name: 'Legends League', emoji: '👑', boost: 3.4, stars: 2, pay: 5, weather: ['night', 'storm', 'embers', 'fog'] },
  { name: 'Galaxy League', emoji: '🪐', boost: 4.2, stars: 2.6, pay: 7, weather: ['night', 'toxic', 'embers', 'dusk'] },
];

export const leagueAt = (n: number): League => LEAGUES[Math.min(n, LEAGUES.length - 1)];

export function boosted(s: Stats, l: League): Stats {
  return { ...s, speed: s.speed + l.boost * 0.6, power: s.power + l.boost, passing: s.passing + l.boost, defense: s.defense + l.boost, qbSpeed: s.qbSpeed + l.boost * 0.5, slide: s.slide + l.boost * 0.5 };
}

/** What happened to one side in a game that the match itself doesn't count. */
export interface Tally {
  kicks: number;
  picks: number;
  punts: number;
}
export interface Challenge {
  text: string;
  pay: number;
  done: (m: Match, side: Side, t: Tally) => boolean;
}
export const CHALLENGES: Challenge[] = [
  { text: 'Score 2 touchdowns', pay: 25, done: (m, s) => m.tds[s] >= 2 },
  { text: 'Kick a field goal', pay: 30, done: (_m, _s, t) => t.kicks >= 1 },
  { text: 'Win by 7 points or more', pay: 35, done: (m, s) => m.winner === s && m.score[s] - m.score[1 - s] >= 7 },
  { text: 'Gain 150 yards', pay: 30, done: (m, s) => m.yards[s] >= 150 },
  { text: 'Keep them under 14 points', pay: 40, done: (m, s) => m.score[1 - s] < 14 },
  { text: 'Catch one of their throws', pay: 40, done: (_m, _s, t) => t.picks >= 1 },
  { text: 'Win without punting', pay: 35, done: (m, s, t) => m.winner === s && t.punts === 0 },
  { text: "Don't let them score a touchdown", pay: 60, done: (m, s) => m.tds[1 - s] === 0 },
  { text: 'Score 4 touchdowns', pay: 60, done: (m, s) => m.tds[s] >= 4 },
];
