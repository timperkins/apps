import { describe, expect, it } from 'vitest';
import { Game, IDLE, makePerson } from '../src/game';
import { HOUSE_CHANCE, ROAD_BASES, T, buildCity, structureAt, tileAt } from '../src/map';
import { BOOST_HP, HELP_FOR_BOOST } from '../src/data';

const step = (g: Game, sec: number, input = IDLE) => {
  for (let i = 0; i < sec * 60; i++) g.update(1 / 60, input);
};

/** A quiet city: only the people this test puts there. */
function quiet(g: Game) {
  g.city.people = g.city.people.filter((p) => p.onShip);
  g.city.vehicles = g.city.vehicles.filter((v) => v === g.ship);
  g.spawner = () => {};
  g.updateBases = () => {};
}

/** Stand on an open road crossing, away from everything. */
function crossing(g: Game, i = 3) {
  g.player.x = ROAD_BASES[i] + 1;
  g.player.y = ROAD_BASES[i] + 1;
}

describe('the new city', () => {
  it('has 4x less house area, dirt, stealer bases with huts and archer towers, and army bases', () => {
    expect(HOUSE_CHANCE).toBeCloseTo(0.85 / 4);
    const m = buildCity();
    const kinds = (k: string) => (m.structures ?? []).filter((s) => s.kind === k).length;
    expect(m.bases!.length).toBe(8);
    expect(kinds('tower')).toBe(16);
    expect(kinds('hut')).toBe(16);
    expect(kinds('house')).toBeGreaterThan(20);
    let dirt = 0;
    for (const t of m.tiles) if (t === T.Dirt) dirt++;
    expect(dirt).toBeGreaterThan(1000);
    expect([...m.places.values()].filter((p) => p === 'army').length).toBe(2);
  });
});

describe('secret hack', () => {
  it('Shift+H catches the closest stealer instantly', () => {
    const g = new Game(null);
    quiet(g);
    crossing(g);
    const near = makePerson('bully', g.player.x + 2, g.player.y);
    const far = makePerson('bully', g.player.x + 8, g.player.y);
    g.city.people.push(near, far);
    const jailed = g.jailed;
    expect(g.hack(1)).toBe(1);
    expect(near.gone).toBe(true);
    expect(far.gone).toBe(false);
    expect(g.cop.busted).toBe(1);
    expect(g.jailed).toBe(jailed + 1);
  });

  it('Shift+H then 4 catches 4, even if fewer are around', () => {
    const g = new Game(null);
    quiet(g);
    crossing(g);
    g.city.people.push(makePerson('bully', g.player.x + 2, g.player.y));
    expect(g.hack(4)).toBe(4);
    expect(g.cop.busted).toBe(4);
  });
});

describe('breaking buildings', () => {
  it('punching an archer tower knocks it down into dirt and pays', () => {
    const g = new Game(null);
    quiet(g);
    const m = g.city.map;
    const tower = m.structures!.find((s) => s.kind === 'tower')!;
    // stand just below it, facing it
    g.player.x = tower.x0 + 0.5;
    g.player.y = tower.y1 + 1.4;
    g.player.fx = 0;
    g.player.fy = -1;
    expect(g.canWalk(g.player, g.player.x, g.player.y)).toBe(true);
    const money = g.money;
    for (let i = 0; i < 40 && !tower.broken; i++) {
      g.player.attackCd = 0;
      g.punch();
    }
    expect(tower.broken).toBe(true);
    expect(tileAt(m, tower.x0, tower.y0)).toBe(T.Dirt);
    expect(structureAt(m, tower.x0, tower.y0)).toBe(null);
    expect(g.money).toBeGreaterThan(money);
  });

  it('a soldier grenade breaks a stealer hut', () => {
    const g = new Game(null);
    quiet(g);
    const hut = g.city.map.structures!.find((s) => s.kind === 'hut')!;
    for (let i = 0; i < 10 && !hut.broken; i++) g.blast(hut.x0 + 1, hut.y0 + 1, 1.6, 30, 'mine');
    expect(hut.broken).toBe(true);
  });
});

describe('backup and the army', () => {
  it('S only works on duty; a cop calls 3 cops who catch stealers', () => {
    const g = new Game(null);
    quiet(g);
    crossing(g);
    expect(g.callBackup()).toBe(false);
    g.startShift();
    expect(g.callBackup()).toBe(true);
    const allies = g.city.people.filter((p) => p.ally);
    expect(allies.length).toBeGreaterThan(0);
    expect(allies.every((p) => p.kind === 'cop')).toBe(true);
    expect(g.callBackup()).toBe(false); // cooling down
    const a = allies[0];
    const b = makePerson('bully', a.x, a.y);
    for (const [dx, dy] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [0.5, 0]]) {
      if (g.canWalk(b, a.x + dx, a.y + dy)) {
        b.x = a.x + dx;
        b.y = a.y + dy;
        break;
      }
    }
    g.city.people.push(b);
    step(g, 12);
    expect(b.gone).toBe(true);
  });

  it('a soldier calls a truck of troops and can pick a weapon', () => {
    const g = new Game(null);
    quiet(g);
    crossing(g);
    g.cop.tank = true;
    g.cop.ride = 'army';
    g.startShift();
    expect(g.inArmy).toBe(true);
    g.setWeapon('laser');
    expect(g.cur.weapon).toBe('laser');
    expect(g.cop.weapon).toBe('laser');
    g.cycleWeapon();
    expect(g.cur.weapon).toBe('grenade');
    g.callBackup();
    expect(g.city.vehicles.some((v) => v.driver === 'ally')).toBe(true);
    step(g, 20);
    expect(g.city.people.some((p) => p.ally && p.kind !== 'cop')).toBe(true);
  });
});

describe('2 players', () => {
  it('only the one a cop saw doing something bad gets chased', () => {
    const g = new Game(null);
    quiet(g);
    crossing(g);
    const p2 = g.addHero();
    p2.player.x = g.player.x + 8;
    p2.player.y = g.player.y;
    const cop = makePerson('cop', p2.player.x + 3, p2.player.y);
    g.city.people.push(cop);
    const ped = makePerson('ped', p2.player.x + 0.6, p2.player.y);
    g.city.people.push(ped);
    p2.player.fx = 1;
    g.as(p2, () => g.punch());
    expect(g.wanted).toBeGreaterThan(0);
    expect(p2.bad).toBe(true);
    expect(g.heroes[0].bad).toBe(false);
    // put the cop right between them, a bit closer to player 1: it still goes for player 2
    cop.x = g.player.x + 3;
    cop.y = g.player.y;
    const before = Math.hypot(cop.x - p2.player.x, cop.y - p2.player.y);
    step(g, 1);
    expect(Math.hypot(cop.x - p2.player.x, cop.y - p2.player.y)).toBeLessThan(before - 1);
  });

  it('you can hurt player 2', () => {
    const g = new Game(null);
    quiet(g);
    crossing(g);
    const p2 = g.addHero();
    p2.player.x = g.player.x + 0.7;
    p2.player.y = g.player.y;
    const hp = p2.player.hp;
    g.punch();
    expect(p2.player.hp).toBeLessThan(hp);
  });
});

describe('bad guys and leveling up', () => {
  it('villagers run home when a bad guy is near', () => {
    const g = new Game(null);
    quiet(g);
    // a villager on an open tile two steps below a house
    const probe = makePerson('ped', 0, 0);
    const house = g.city.map.structures!.find((s) => s.kind === 'house' && g.canWalk(probe, s.x0 + 0.5, s.y1 + 1.5) && g.canWalk(probe, s.x0 + 0.5, s.y1 + 2.5))!;
    const ped = makePerson('ped', house.x0 + 0.5, house.y1 + 2.5);
    g.city.people.push(ped);
    g.player.x = ped.x + 3;
    g.player.y = ped.y;
    g.wanted = 2;
    g.cur.bad = true;
    step(g, 6);
    expect(ped.gone).toBe(true);
  });

  it('helping enough makes you stronger and tougher when the cops level up', () => {
    const g = new Game(null);
    quiet(g);
    const hp = g.player.maxHp;
    const dmg = g.punchDmg;
    g.cop.help = HELP_FOR_BOOST;
    g.time = 599.9;
    step(g, 0.2);
    expect(g.cop.boost).toBe(1);
    expect(g.player.maxHp).toBe(hp + BOOST_HP);
    expect(g.punchDmg).toBeGreaterThan(dmg);
    expect(g.cop.help).toBe(0);
  });

  it('not helping enough: no boost', () => {
    const g = new Game(null);
    quiet(g);
    g.time = 599.9;
    step(g, 0.2);
    expect(g.cop.boost).toBe(0);
  });
});
