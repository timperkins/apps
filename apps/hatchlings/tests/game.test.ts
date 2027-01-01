import { describe, expect, it } from 'vitest';
import { aiMove, canUse, fighterFromCard, playTurn, winner, type Fighter, type Side } from '../src/battle';
import { isBoss, landOf, QUESTS, questMonster } from '../src/quest';
import { BATTLE_LEVEL, cantBattle, cleanCard, elementMult, gainXp, mulberry, newMonster, randomLook, tickCare, toCard, wildMonster, xpToNext } from '../src/monster';

const mon = (level = 3, element: 'ember' | 'leaf' | 'zap' | 'splash' = 'ember') => {
  const r = mulberry(7);
  const m = newMonster(element, randomLook(element, r), 'Test', r, 0);
  m.level = level;
  return m;
};

describe('elements', () => {
  it('go round in a circle', () => {
    expect(elementMult('ember', 'leaf')).toBe(1.5);
    expect(elementMult('leaf', 'zap')).toBe(1.5);
    expect(elementMult('zap', 'splash')).toBe(1.5);
    expect(elementMult('splash', 'ember')).toBe(1.5);
    expect(elementMult('leaf', 'ember')).toBe(0.67);
    expect(elementMult('ember', 'zap')).toBe(1);
  });
});

describe('growing up', () => {
  it('levels up with XP and carries the rest over', () => {
    const m = mon(1);
    const ups = gainXp(m, xpToNext(1) + xpToNext(2) + 5);
    expect(ups).toBe(2);
    expect(m.level).toBe(3);
    expect(m.xp).toBe(5);
  });

  it('can battle from level 3 when fed and rested', () => {
    expect(cantBattle(mon(BATTLE_LEVEL - 1))).toMatch(/level/);
    const m = mon(BATTLE_LEVEL);
    expect(cantBattle(m)).toBeNull();
    m.hunger = 5;
    expect(cantBattle(m)).toMatch(/hungry/);
  });

  it('gets hungry over hours and wakes from naps', () => {
    const m = mon();
    m.hunger = 60;
    m.napUntil = 1000;
    tickCare(m, 3.6e6 * 2);
    expect(m.hunger).toBeCloseTo(48);
    expect(m.napUntil).toBe(0);
    expect(m.energy).toBe(100);
  });
});

describe('battles', () => {
  const pair = (): Record<Side, Fighter> => ({ a: fighterFromCard(toCard(mon(5, 'ember'))), b: fighterFromCard(toCard(mon(5, 'leaf'))) });

  it('end with a winner after enough turns', () => {
    const r = mulberry(1);
    const fs = pair();
    let turns = 0;
    while (!winner(fs) && turns < 100) {
      playTurn(fs, { a: aiMove(fs.a, fs.b, r), b: aiMove(fs.b, fs.a, r) }, r);
      turns++;
    }
    expect(winner(fs)).not.toBeNull();
    expect(turns).toBeGreaterThan(2);
    expect(turns).toBeLessThan(40);
  });

  it('special rests for two turns', () => {
    const r = mulberry(2);
    const fs = pair();
    playTurn(fs, { a: 'special', b: 'guard' }, r);
    expect(canUse(fs.a, 'special')).toBe(false);
    playTurn(fs, { a: 'tackle', b: 'guard' }, r);
    expect(canUse(fs.a, 'special')).toBe(false);
    playTurn(fs, { a: 'tackle', b: 'guard' }, r);
    expect(canUse(fs.a, 'special')).toBe(true);
  });

  it('guard goes first and takes about half damage', () => {
    let plain = 0;
    let guarded = 0;
    for (let i = 0; i < 50; i++) {
      const f1 = pair();
      playTurn(f1, { a: 'tackle', b: 'tackle' }, mulberry(i));
      plain += f1.b.maxHp - f1.b.hp;
      const f2 = pair();
      const ev = playTurn(f2, { a: 'tackle', b: 'guard' }, mulberry(i));
      expect(ev[0].by).toBe('b');
      guarded += f2.b.maxHp - f2.b.hp;
    }
    expect(guarded).toBeLessThan(plain * 0.6);
  });

  it('snack works once', () => {
    const fs = pair();
    fs.a.hp = 5;
    playTurn(fs, { a: 'snack', b: 'guard' }, mulberry(5));
    expect(fs.a.hp).toBeGreaterThan(5);
    expect(canUse(fs.a, 'snack')).toBe(false);
  });

  it('wild monsters are near your level', () => {
    for (let i = 0; i < 20; i++) {
      const w = wildMonster(6, mulberry(i));
      expect(Math.abs(w.level - 6)).toBeLessThanOrEqual(1);
    }
  });
});

describe('cards from other devices', () => {
  it('are cleaned up', () => {
    const c = cleanCard({ name: 'x'.repeat(50), element: 'zap', level: 999, stats: { hp: 1e9, atk: -4, def: 'a', spd: 5 }, look: { hue: 9999 }, ready: true });
    expect(c).not.toBeNull();
    expect(c!.name.length).toBe(14);
    expect(c!.level).toBe(30);
    expect(c!.stats.atk).toBe(1);
    expect(c!.look.hue).toBe(359);
    expect(cleanCard({ element: 'lava' })).toBeNull();
  });
});

describe('the adventure', () => {
  it('has the same monster every time, getting stronger, with a boss at the end of each land', () => {
    for (let n = 0; n < QUESTS; n++) {
      const m = questMonster(n);
      expect(questMonster(n)).toMatchObject({ name: m.name, level: m.level, look: m.look });
      if (n) expect(m.level).toBeGreaterThanOrEqual(questMonster(n - 1).level);
      if (isBoss(n)) expect(m.name).toBe(landOf(n).boss);
    }
  });

  it('new moves need their level, and a slurp heals', () => {
    const fs: Record<Side, Fighter> = { a: fighterFromCard(toCard(mon(15))), b: fighterFromCard(toCard(mon(9))) };
    expect(canUse(fs.b, 'double')).toBe(false);
    fs.a.hp = 20;
    fs.b.atk = 1;
    const ev = playTurn(fs, { a: 'slurp', b: 'guard' }, mulberry(3));
    expect(ev.find((e) => e.move === 'slurp')!.heal).toBeGreaterThan(0);
    expect(canUse(fs.a, 'slurp')).toBe(false);
  });
});
