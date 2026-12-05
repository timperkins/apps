import { describe, expect, it } from 'vitest';
import { Game, IDLE, makePerson } from '../src/game';
import { ROAD_BASES } from '../src/map';
import { COP_GEAR_AT, COP_PAY, COP_TANK_AT } from '../src/data';

const step = (g: Game, sec: number, input = IDLE) => {
  for (let i = 0; i < sec * 60; i++) g.update(1 / 60, input);
};

/** A quiet city: only the people this test puts there. */
function quiet(g: Game) {
  g.city.people = g.city.people.filter((p) => p.onShip);
  g.city.vehicles = g.city.vehicles.filter((v) => v === g.ship);
  g.spawner = () => {};
}

describe('stealers and cops', () => {
  it('a cop who sees a stealer hurt you sends them to jail and you get your money back', () => {
    const g = new Game(null);
    quiet(g);
    g.money = 500;
    const pl = g.player;
    // out in the open, in the middle of a road crossing
    pl.x = ROAD_BASES[3] + 1;
    pl.y = ROAD_BASES[3] + 1;
    const bully = makePerson('bully', pl.x + 0.5, pl.y);
    const cop = makePerson('cop', pl.x + 3, pl.y);
    g.city.people.push(bully, cop);
    const jailed = g.jailed;
    let lowest = g.money;
    for (let i = 0; i < 3 * 60 && !cop.perp; i++) {
      g.update(1 / 60, IDLE);
      lowest = Math.min(lowest, g.money);
    }
    expect(lowest).toBeLessThan(500); // the stealer grabbed some
    expect(cop.perp).toBe(bully); // and the cop saw it
    step(g, 10);
    expect(bully.gone).toBe(true);
    expect(g.jailed).toBe(jailed + 1);
    expect(g.money).toBe(500);
  });

  it('nobody sees it: the stealer runs off with the money', () => {
    const g = new Game(null);
    quiet(g);
    g.money = 500;
    const bully = makePerson('bully', g.player.x + 0.5, g.player.y);
    g.city.people.push(bully);
    step(g, 1.5);
    expect(bully.stolen).toBeGreaterThan(0);
    expect(g.money).toBe(500 - bully.stolen);
  });
});

describe('cop job', () => {
  it('pays for stealers you punch out on duty', () => {
    const g = new Game(null);
    quiet(g);
    g.startShift();
    expect(g.cop.onDuty).toBe(true);
    const start = g.money;
    const bully = makePerson('bully', g.player.x + 0.6, g.player.y);
    bully.hp = 1;
    g.city.people.push(bully);
    g.punch();
    expect(bully.gone).toBe(true);
    expect(g.cop.catches).toBe(1);
    expect(g.money).toBe(start + COP_PAY);
  });

  it('only counts time you are actually working, and gives the rewards on time', () => {
    const g = new Game(null);
    quiet(g);
    g.startShift();
    step(g, 20); // standing still
    expect(g.cop.active).toBeLessThan(4);
    expect(g.copLine()).toBe('Keep working or else!');
    // keep walking back and forth
    for (let t = 0; t < COP_TANK_AT + 5; t += 2) {
      step(g, 1, { ...IDLE, mx: 1, my: 0, mag: 1 });
      step(g, 1, { ...IDLE, mx: -1, my: 0, mag: 1 });
      if (t === COP_GEAR_AT + 10) {
        expect(g.cop.gear).toBe(true);
        expect(g.cop.tank).toBe(false);
        expect(g.copLine()).toBe('Great job, you will be a great cop!');
      }
    }
    expect(g.cop.tank).toBe(true);
    expect(g.smart).toBe(true);
    expect(g.copSmile()).toBe(1);
  });

  it('turning yourself in while the cops chase you gets you the job', () => {
    const g = new Game(null);
    g.crime(3, 'test', true);
    expect(g.wanted).toBeGreaterThan(0);
    g.startShift();
    expect(g.wanted).toBe(0);
    expect(g.cop.onDuty).toBe(true);
  });

  it('saves and loads the cop job', () => {
    const g = new Game(null);
    g.cop.active = 700;
    g.cop.gear = g.cop.tank = true;
    const g2 = new Game(JSON.parse(JSON.stringify(g.save())));
    expect(g2.cop.tank).toBe(true);
    expect(g2.cop.onDuty).toBe(false);
  });
});

describe('jailbreak buddy', () => {
  it('finishing the course breaks someone out, who follows you and the cops chase you', () => {
    const g = new Game(null);
    const m = g.city.map;
    const door = [...m.places].find(([, p]) => p === 'jail')![0];
    g.enterJail(door % m.w, Math.floor(door / m.w));
    const jailed = g.jailed;
    g.cur.course = 34;
    g.winTrophy();
    expect(g.jailed).toBe(jailed - 1);
    g.leaveBank();
    const buddy = g.city.people.find((p) => p.kind === 'buddy');
    expect(buddy).toBeTruthy();
    expect(g.wanted).toBeGreaterThan(0);
  });
});
