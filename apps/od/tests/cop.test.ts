import { describe, expect, it } from 'vitest';
import { Game, IDLE, makePerson } from '../src/game';
import { ROAD_BASES } from '../src/map';
import { COP_PAY, RANK_ARMY, RANK_LIKED, RANK_SHIRT, RANK_SPY, RANK_SUIT, VAULT_CASH } from '../src/data';
import { COURSE, COURSE2, SPY_BANK, T, buildBank } from '../src/map';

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

  it('only counts time you are actually working', () => {
    const g = new Game(null);
    quiet(g);
    g.startShift();
    step(g, 20); // standing still
    expect(g.cop.active).toBeLessThan(4);
    expect(g.copLine()).toBe('Keep working or else!');
    for (let t = 0; t < 30; t += 2) {
      step(g, 1, { ...IDLE, mx: 1, my: 0, mag: 1 });
      step(g, 1, { ...IDLE, mx: -1, my: 0, mag: 1 });
    }
    expect(g.cop.active).toBeGreaterThan(25);
  });

  it('ranks up by stealers taken down: liked, t-shirt, cop suit, army, spy', () => {
    const g = new Game(null);
    quiet(g);
    const takeDown = (n: number) => {
      for (let i = 0; i < n; i++) {
        const b = makePerson('bully', g.player.x + 0.6, g.player.y);
        b.hp = 1;
        g.city.people.push(b);
        g.player.attackCd = 0;
        g.punch();
        expect(b.ko > 0 || b.gone).toBe(true);
      }
    };
    // off duty counts too
    takeDown(RANK_LIKED - 1);
    expect(g.cop.liked).toBe(false);
    takeDown(1);
    expect(g.cop.liked).toBe(true);
    expect(g.cop.gear).toBe(false);
    g.startShift();
    takeDown(RANK_SHIRT - RANK_LIKED);
    expect(g.cop.gear).toBe(true);
    expect(g.cop.suit).toBe(false);
    takeDown(RANK_SUIT - RANK_SHIRT);
    expect(g.cop.suit).toBe(true);
    expect(g.cop.tank).toBe(false);
    takeDown(RANK_ARMY - RANK_SUIT);
    expect(g.cop.tank).toBe(true);
    expect(g.smart).toBe(true);
    expect(g.copSmile()).toBe(1);
    expect(g.cop.spy).toBe(false);
    takeDown(RANK_SPY - RANK_ARMY);
    expect(g.cop.spy).toBe(true);
    expect(g.cop.busted).toBe(RANK_SPY);
    expect(g.nextRank()).toBe(null);
  });

  it('once liked, stealers leave you alone and rob towns people instead', () => {
    const g = new Game(null);
    quiet(g);
    g.cop.busted = RANK_LIKED;
    g.checkRanks();
    g.money = 500;
    const pl = g.player;
    // out in the open, in the middle of a road crossing
    pl.x = ROAD_BASES[3] + 1;
    pl.y = ROAD_BASES[3] + 1;
    const bully = makePerson('bully', pl.x + 0.5, pl.y);
    const ped = makePerson('ped', pl.x + 3, pl.y);
    ped.speed = 0;
    g.city.people.push(bully, ped);
    let robbed = false;
    for (let i = 0; i < 6 * 60 && !robbed; i++) {
      g.update(1 / 60, IDLE);
      robbed = bully.townLoot > 0;
    }
    expect(robbed).toBe(true);
    expect(g.money).toBe(500);
    expect(bully.stolen).toBe(0);
    // catch them and the money goes back
    bully.x = pl.x + 0.6;
    bully.y = pl.y;
    bully.hp = 1;
    pl.attackCd = 0;
    g.punch();
    expect(bully.townLoot).toBe(0);
  });

  it('a spy robs the bank without the alarm, in a bank with twice the parkour', () => {
    const normal = buildBank();
    const spyBank = buildBank(true);
    const count = (m: ReturnType<typeof buildBank>, t: number) => m.tiles.filter((x) => x === t).length;
    expect(count(spyBank, T.Crate)).toBeGreaterThanOrEqual(2 * count(normal, T.Crate));
    expect(count(spyBank, T.Laser)).toBeGreaterThanOrEqual(2 * count(normal, T.Laser) - count(spyBank, T.Crate));
    expect(SPY_BANK.every((row) => row.length === SPY_BANK[0].length)).toBe(true);

    const g = new Game(null);
    g.cop.spy = true;
    const m = g.city.map;
    const door = [...m.places].find(([, p]) => p === 'bank')![0];
    g.enterBank(door % m.w, Math.floor(door / m.w));
    expect(g.bank.map.w).toBe(spyBank.w);
    const money = g.money;
    g.robVault();
    expect(g.money).toBe(money + VAULT_CASH);
    expect(g.alarm).toBe(false);
    expect(g.wanted).toBe(0);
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
    g.cop.busted = RANK_SUIT;
    g.cop.gear = g.cop.suit = g.cop.tank = true;
    const g2 = new Game(JSON.parse(JSON.stringify(g.save())));
    expect(g2.cop.tank).toBe(true);
    expect(g2.cop.suit).toBe(true);
    expect(g2.cop.busted).toBe(RANK_SUIT);
    expect(g2.cop.onDuty).toBe(false);
  });
});

describe('jailbreak buddy', () => {
  it('finishing the course breaks someone out; the cops chase them, not you', () => {
    const g = new Game(null);
    const m = g.city.map;
    const door = [...m.places].find(([, p]) => p === 'jail')![0];
    g.enterJail(door % m.w, Math.floor(door / m.w));
    const jailed = g.jailed;
    g.cur.course = COURSE.length;
    g.winTrophy();
    expect(g.jailed).toBe(jailed - 1);
    g.leaveBank();
    const buddy = g.city.people.find((p) => p.kind === 'buddy');
    expect(buddy).toBeTruthy();
    expect(g.wanted).toBe(0);
    const chasers = g.city.people.filter((p) => p.kind === 'cop' && p.perp === buddy);
    expect(chasers.length).toBeGreaterThan(0);
    expect(chasers.every((c) => !c.hostile)).toBe(true);
  });

  it('a cop who catches your friend puts them in the 2nd jail, and 4 platforms breaks them out', () => {
    const g = new Game(null);
    quiet(g);
    const pl = g.player;
    pl.x = ROAD_BASES[3] + 1;
    pl.y = ROAD_BASES[3] + 1;
    const buddy = makePerson('buddy', pl.x + 2, pl.y);
    buddy.name = 'Lefty';
    const cop = makePerson('cop', pl.x + 2.5, pl.y);
    g.city.people.push(buddy, cop);
    g.copsChaseBuddy(buddy);
    expect(cop.perp).toBe(buddy);
    step(g, 3);
    expect(buddy.gone).toBe(true);
    expect(g.jailed2).toBe(1);
    expect(g.wanted).toBe(0);
    // saved
    expect(new Game(JSON.parse(JSON.stringify(g.save()))).jailed2).toBe(1);

    // break them out of the 2nd jail
    const m = g.city.map;
    const door = [...m.places].find(([, p]) => p === 'jail2')![0];
    g.enterJail(door % m.w, Math.floor(door / m.w), 2);
    expect(g.course).toBe(COURSE2);
    expect(COURSE2.length).toBe(4);
    const jailed = g.jailed;
    g.cur.course = COURSE2.length;
    g.winTrophy();
    expect(g.jailed2).toBe(0);
    expect(g.jailed).toBe(jailed); // the big jail is untouched
    g.leaveBank();
    const back = g.city.people.find((p) => p.kind === 'buddy' && !p.gone);
    expect(back?.name).toBe('Lefty');
    expect(g.wanted).toBe(0);
  });
});
