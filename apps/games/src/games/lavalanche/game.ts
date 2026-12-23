// Lavalanche rules. No DOM here, so it can be run headless to check the balance.
import {
  BASE_IDLE, COST_GROWTH, ERUPT_MIN, FRENZY_MULT, FRENZY_SECONDS, OBSIDIAN_BONUS, PERKS, STAGES, UPGRADES, UPGRADE_INFO,
  WORKERS, WORKER_IDS, WORKER_INFO, type WorkerId,
} from './data';

export interface SaveData {
  v: 1;
  lava: number;
  /** Lava made in this run (resets on a Mega Eruption). */
  runLava: number;
  /** Lava made ever. */
  allLava: number;
  clicks: number;
  owned: Record<WorkerId, number>;
  ups: string[];
  obsidian: number;
  eruptions: number;
  frenzy: number;
  bombsCaught: number;
  savedAt: number;
}

export type BuyAmount = 1 | 10 | 100 | 'max';

export function newSave(): SaveData {
  return {
    v: 1, lava: 0, runLava: 0, allLava: 0, clicks: 0,
    owned: Object.fromEntries(WORKER_IDS.map((id) => [id, 0])) as Record<WorkerId, number>,
    ups: [], obsidian: 0, eruptions: 0, frenzy: 0, bombsCaught: 0, savedAt: Date.now(),
  };
}

/** Cost of buying `n` more of a worker when you already own `owned`. */
export function costOf(id: WorkerId, owned: number, n: number) {
  const base = WORKER_INFO[id].cost;
  // geometric series: base * g^owned * (g^n - 1) / (g - 1)
  return Math.ceil(base * Math.pow(COST_GROWTH, owned) * (Math.pow(COST_GROWTH, n) - 1) / (COST_GROWTH - 1));
}

/** How many you can afford with `money` (capped so one click can't buy millions). */
export function maxAffordable(id: WorkerId, owned: number, money: number, cap = 1000) {
  const base = WORKER_INFO[id].cost * Math.pow(COST_GROWTH, owned);
  if (money < base) return 0;
  const n = Math.floor(Math.log(money * (COST_GROWTH - 1) / base + 1) / Math.log(COST_GROWTH));
  let k = Math.min(cap, Math.max(0, n));
  while (k > 0 && costOf(id, owned, k) > money) k--;
  return k;
}

export class Game {
  s: SaveData;
  /** Set by the UI to hear about things happening. */
  onEvent: (name: string) => void = () => {};
  /** Mods and power cards (index.ts sets these). */
  income = () => 1;
  tapPower = () => 1;

  constructor(save?: SaveData | null) {
    this.s = save ? { ...newSave(), ...save, owned: { ...newSave().owned, ...save.owned } } : newSave();
  }

  has(id: string) { return this.s.ups.includes(id); }
  perk(id: string) {
    const p = PERKS.find((x) => x.id === id);
    return !!p && this.s.obsidian >= p.need;
  }

  workerMult(id: WorkerId) {
    let m = 1;
    for (const u of this.s.ups) {
      const e = UPGRADE_INFO[u]?.effect;
      if (e?.kind === 'worker' && e.worker === id) m *= e.mult;
    }
    return m;
  }
  globalMult(withFrenzy = true) {
    let m = (1 + this.s.obsidian * OBSIDIAN_BONUS) * this.income();
    for (const u of this.s.ups) {
      const e = UPGRADE_INFO[u]?.effect;
      if (e?.kind === 'all') m *= e.mult;
    }
    if (withFrenzy && this.s.frenzy > 0) m *= FRENZY_MULT;
    return m;
  }
  /** Lava per second from one worker type. */
  workerLps(id: WorkerId, withFrenzy = true) {
    return WORKER_INFO[id].lps * this.s.owned[id] * this.workerMult(id) * this.globalMult(withFrenzy);
  }
  /** Lava per second from your workers. */
  workersLps(withFrenzy = true) {
    let t = 0;
    for (const id of WORKER_IDS) t += this.workerLps(id, withFrenzy);
    return t;
  }
  /** All lava per second: the volcano always drips a little by itself. */
  lps(withFrenzy = true) { return BASE_IDLE * this.globalMult(withFrenzy) + this.workersLps(withFrenzy); }
  clickValue() {
    let m = 1, pct = 0;
    for (const u of this.s.ups) {
      const e = UPGRADE_INFO[u]?.effect;
      if (e?.kind === 'click') m *= e.mult;
      if (e?.kind === 'clickPct') pct += e.pct;
    }
    return (m * (1 + this.s.obsidian * OBSIDIAN_BONUS) * this.income() * (this.s.frenzy > 0 ? FRENZY_MULT : 1) + this.lps() * pct) * this.tapPower();
  }
  stage() {
    const l = this.lps(false);
    let i = 0;
    while (i + 1 < STAGES.length && l >= STAGES[i + 1].lps) i++;
    return i;
  }

  earn(n: number) {
    this.s.lava += n;
    this.s.runLava += n;
    this.s.allLava += n;
  }

  tick(dt: number) {
    if (this.s.frenzy > 0) this.s.frenzy = Math.max(0, this.s.frenzy - dt);
    this.earn(this.lps() * dt);
  }

  scoop() {
    const v = this.clickValue();
    this.s.clicks++;
    this.earn(v);
    return v;
  }

  /** How many `amount` buys right now (for 'max', what you can afford, at least 1 to show a price). */
  buyCount(id: WorkerId, amount: BuyAmount) {
    if (amount !== 'max') return amount;
    return Math.max(1, maxAffordable(id, this.s.owned[id], this.s.lava));
  }
  buyWorker(id: WorkerId, amount: BuyAmount) {
    const n = amount === 'max' ? maxAffordable(id, this.s.owned[id], this.s.lava) : amount;
    if (n <= 0) return 0;
    const c = costOf(id, this.s.owned[id], n);
    if (c > this.s.lava) return 0;
    this.s.lava -= c;
    this.s.owned[id] += n;
    this.onEvent('buy');
    return n;
  }

  upgradeUnlocked(id: string) {
    const u = UPGRADE_INFO[id];
    if (!u) return false;
    const k = u.unlock;
    if ('worker' in k) return this.s.owned[k.worker] >= k.owned;
    if ('lifetime' in k) return this.s.runLava >= k.lifetime;
    return this.s.clicks >= k.clicks;
  }
  /** Upgrades to show in the shop, cheapest first. */
  shopUpgrades() {
    return UPGRADES.filter((u) => !this.has(u.id) && this.upgradeUnlocked(u.id));
  }
  buyUpgrade(id: string) {
    const u = UPGRADE_INFO[id];
    if (!u || this.has(id) || !this.upgradeUnlocked(id) || this.s.lava < u.cost) return false;
    this.s.lava -= u.cost;
    this.s.ups.push(id);
    this.onEvent('upgrade');
    return true;
  }
  /** Buys every upgrade you can afford, cheapest first. */
  buyAllUpgrades() {
    let n = 0;
    for (const u of this.shopUpgrades()) if (this.s.lava >= u.cost && this.buyUpgrade(u.id)) n++;
    return n;
  }

  /** Total obsidian a player has earned for all the lava they ever made. */
  obsidianFor(allLava: number) { return Math.floor(Math.sqrt(allLava / ERUPT_MIN)); }
  eruptGain() { return Math.max(0, this.obsidianFor(this.s.allLava) - this.s.obsidian); }
  /** How many times faster everything gets if you erupt now. */
  eruptBoost() { return (1 + (this.s.obsidian + this.eruptGain()) * OBSIDIAN_BONUS) / (1 + this.s.obsidian * OBSIDIAN_BONUS); }
  canErupt() { return this.s.runLava >= ERUPT_MIN && this.eruptGain() > 0; }

  /** Mega Eruption: lose workers, upgrades and lava; get obsidian that makes everything faster forever. */
  erupt() {
    if (!this.canErupt()) return 0;
    const gain = this.eruptGain();
    const keep = this.s;
    const fresh = newSave();
    this.s = {
      ...fresh,
      allLava: keep.allLava, clicks: keep.clicks, obsidian: keep.obsidian + gain,
      eruptions: keep.eruptions + 1, bombsCaught: keep.bombsCaught,
    };
    this.applyStartPerks();
    this.onEvent('erupt');
    return gain;
  }
  applyStartPerks() {
    if (this.perk('warm')) {
      this.s.owned.salamander = Math.max(this.s.owned.salamander, 10);
      this.s.owned.bucket = Math.max(this.s.owned.bucket, 5);
    }
    if (this.perk('pump')) this.s.owned.pump = Math.max(this.s.owned.pump, 10);
  }

  /** A caught lava bomb: either a pile of lava or a frenzy. Returns what happened for the UI. */
  catchBomb(rand = Math.random()): { kind: 'lava'; amount: number } | { kind: 'frenzy' } {
    this.s.bombsCaught++;
    if (rand < 0.45 && this.workersLps(false) > 0) {
      this.s.frenzy = FRENZY_SECONDS;
      this.onEvent('frenzy');
      return { kind: 'frenzy' };
    }
    // 15% of what you have, but at most 15 minutes of lava, and never less than 13 scoops' worth
    const amount = Math.max(this.clickValue() * 13, Math.min(this.s.lava * 0.15, this.lps(false) * 900) + 13);
    this.earn(amount);
    this.onEvent('bomb');
    return { kind: 'lava', amount };
  }

  /** Lava made while the game was closed. */
  offline(seconds: number) {
    const full = this.perk('nap');
    const capped = Math.min(seconds, (full ? 24 : 8) * 3600);
    const amount = this.workersLps(false) * capped * (full ? 1 : 0.5);
    if (amount > 0) this.earn(amount);
    return amount;
  }

  totalWorkers() { return WORKERS.reduce((t, w) => t + this.s.owned[w.id], 0); }
}

const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
/** 1234 → "1,234", 1234567 → "1.23M" */
export function fmt(n: number) {
  if (!isFinite(n)) return '∞';
  if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toLocaleString('en-US');
  if (n < 1e6) return Math.floor(n).toLocaleString('en-US');
  const i = Math.min(SUFFIX.length - 1, Math.floor(Math.log10(n) / 3));
  if (i === SUFFIX.length - 1 && n >= 1e36) return n.toExponential(2);
  return (n / Math.pow(1000, i)).toFixed(2) + SUFFIX[i];
}
