import { describe, expect, it } from 'vitest';
import { playGame as play } from './bot';
import { starsFor } from './rating';
import type { GameState } from './types';

const playGame = (players: number, skill: number, seed: number) => play(players, skill, seed, checkInvariants);

function checkInvariants(s: GameState) {
  for (const b of s.babies) {
    if (b.at === 'held') expect(s.players[b.heldBy!]?.holding).toEqual({ kind: 'baby', id: b.id });
    if (b.at === 'crib') expect(s.cribs[b.crib]).toBe(b.id);
    if (b.at === 'table') expect(s.tables[b.table]).toBe(b.id);
  }
  for (const p of Object.values(s.players)) {
    if (p.holding?.kind === 'baby') {
      const id = p.holding.id;
      expect(s.babies.find((b) => b.id === id)?.heldBy).toBe(p.id);
    }
  }
}

describe('daycare simulation', () => {
  it('plays a whole week with bots without breaking', () => {
    for (const players of [1, 3, 6]) {
      const s = playGame(players, 0.8, players * 7);
      expect(['won', 'closed']).toContain(s.phase);
      expect(s.results.length).toBeGreaterThan(0);
      for (const r of s.results) {
        expect(r.stars).toBeGreaterThanOrEqual(0.5);
        expect(r.stars).toBeLessThanOrEqual(10);
        expect(r.reviews.length).toBeGreaterThan(0);
      }
    }
  });

  it('maps scores to half stars', () => {
    expect(starsFor(0)).toBe(0.5);
    expect(starsFor(0.9)).toBe(10);
    expect(starsFor(0.45)).toBe(5);
  });
});
