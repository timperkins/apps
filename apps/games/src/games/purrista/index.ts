// Purrista: a chill cat café. Critter customers come in and think of a drink; tap the drink (or the customer) to serve it.
// Cats wander about: tap them to pet them. Spend coins on new cats, drinks, decorations and helpers.
// Nobody ever leaves grumpy and nothing can be lost, so there's no way to fail. Saves to localStorage.
import './style.css';
import type { GameModule } from '../types';
import { recordBest } from '../../hub/account';
import { nameTag, together } from '../../net/together';
import { drawJumper } from '../boing-up/jumper';
import { CATS, CRITTERS, DECOR, DRINKS, SHIRTS, TABLE_COSTS, UPGRADES, WALLPAPERS, type CatKind, type Drink } from './data';
import { ownMusic } from '../../hub/ownmusic';
import { onBoost, pile } from '../../hub/boosts';
import {
  FLOOR_Y, H, W, coin, drawBubble, drawCat, drawCritter, drawCup, drawGlows, drawRoom, drawStool, drawTable, heart,
  type CatPose, type CritterLook,
} from './draw';

const GAME_ID = 'purrista';
const SAVE_KEY = 'purrista-save-v1';
const MUTE_KEY = 'purrista-muted';
const RUSH = { secs: 25, pays: 2 }, CRITIC_SECS = 7;
const DAY_LEN = 240; // seconds for a whole day and night
const DOOR = { x: 888, y: 350 };
const COUNTER = { x: 120, y: 230 };
const TABLES = [
  { x: 340, y: 440 },
  { x: 590, y: 440 },
  { x: 815, y: 440 },
  { x: 460, y: 560 },
  { x: 720, y: 560 },
];
const SEAT_DX = 64;

interface SaveData {
  v: 1;
  coins: number;
  earned: number;
  served: number;
  pets: number;
  cats: string[];
  drinks: string[];
  decor: string[];
  wps: string[];
  wp: string;
  tables: number;
  ups: string[];
  intro: boolean;
  clock: number;
}

function fresh(): SaveData {
  return {
    v: 1, coins: 0, earned: 0, served: 0, pets: 0, cats: ['mochi'], drinks: ['coffee', 'cocoa'], decor: [], wps: ['cream'],
    wp: 'cream', tables: 2, ups: [], intro: false, clock: 30,
  };
}

function load(): SaveData {
  const s = fresh();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return s;
    const d = JSON.parse(raw) as Partial<SaveData>;
    const num = (v: unknown, def = 0) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : def);
    const ids = (v: unknown, ok: { id: string }[], def: string[]) =>
      Array.isArray(v) ? [...new Set([...def, ...v.filter((x): x is string => typeof x === 'string' && ok.some((o) => o.id === x))])] : def;
    s.coins = Math.floor(num(d.coins));
    s.earned = Math.max(Math.floor(num(d.earned)), s.coins);
    s.served = Math.floor(num(d.served));
    s.pets = Math.floor(num(d.pets));
    s.cats = ids(d.cats, CATS, s.cats);
    s.drinks = ids(d.drinks, DRINKS, s.drinks);
    s.decor = ids(d.decor, DECOR, []);
    s.wps = ids(d.wps, WALLPAPERS, s.wps);
    s.wp = typeof d.wp === 'string' && s.wps.includes(d.wp) ? d.wp : 'cream';
    s.tables = Math.min(TABLES.length, Math.max(2, Math.floor(num(d.tables, 2))));
    s.ups = ids(d.ups, UPGRADES, []);
    s.intro = d.intro === true;
    s.clock = num(d.clock, 30) % DAY_LEN;
  } catch {
    /* start fresh */
  }
  return s;
}

// ---------- sound: soft Web Audio tones, no files ----------
let actx: AudioContext | null = null;
let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === '1';
} catch {
  /* private mode */
}
function unlockAudio() {
  if (!actx) {
    try {
      actx = new AudioContext();
    } catch {
      return;
    }
  }
  if (actx.state === 'suspended') void actx.resume();
}
function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  if (!actx || muted) return;
  const t = actx.currentTime + delay;
  const o = actx.createOscillator();
  const g = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(actx.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}
const sfx = {
  serve: () => { tone(880, 0.18, 'sine', 0.08); tone(1320, 0.3, 'sine', 0.06, 0, 0.08); },
  coin: () => { tone(1568, 0.12, 'triangle', 0.05); tone(2093, 0.18, 'triangle', 0.04, 0, 0.06); },
  bell: () => { tone(1760, 0.6, 'sine', 0.04); tone(2217, 0.6, 'sine', 0.03, 0, 0.12); },
  meow: () => tone(620, 0.45, 'triangle', 0.07, 380),
  hmm: () => tone(330, 0.2, 'sine', 0.05, -60),
  buy: () => { tone(660, 0.12, 'sine', 0.07); tone(880, 0.12, 'sine', 0.07, 0, 0.09); tone(1175, 0.25, 'sine', 0.07, 0, 0.18); },
  purr: () => {
    if (!actx || muted) return;
    const t = actx.currentTime;
    const o = actx.createOscillator();
    const lfo = actx.createOscillator();
    const lg = actx.createGain();
    const g = actx.createGain();
    o.type = 'sawtooth';
    o.frequency.value = 48;
    lfo.frequency.value = 24;
    lg.gain.value = 0.05;
    lfo.connect(lg).connect(g.gain);
    g.gain.setValueAtTime(0.05, t);
    g.gain.linearRampToValueAtTime(0, t + 0.9);
    const f = actx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 300;
    o.connect(f).connect(g).connect(actx.destination);
    o.start(t);
    lfo.start(t);
    o.stop(t + 1);
    lfo.stop(t + 1);
  },
};
const SCALE = [262, 294, 330, 392, 440, 523, 587, 659, 784];

// ---------- game things ----------
type CustState = 'in' | 'wait' | 'coming' | 'sip' | 'out';
interface Customer {
  look: CritterLook;
  seat: number;
  x: number;
  y: number;
  state: CustState;
  want: Drink;
  wait: number;
  t: number;
  /** A food critic tips a lot if you're quick; 'any' is happy with any drink. */
  kind?: 'critic' | 'any';
  /** How long they waited for their drink. */
  took?: number;
}
interface Flying { d: Drink; c: Customer; p: number; x0: number; y0: number }
interface Floater { x: number; y: number; vy: number; life: number; kind: 'text' | 'heart' | 'coin' | 'z'; text?: string }
type CatMode = 'walk' | 'rest' | 'hop';
interface Spot { id: string; floor: { x: number; y: number }; at: { x: number; y: number }; pose: CatPose; dir?: number }
interface Cat {
  k: CatKind;
  x: number;
  y: number;
  tx: number;
  ty: number;
  dir: number;
  mode: CatMode;
  pose: CatPose;
  timer: number;
  spot: Spot | null;
  up: boolean; // sitting on a high spot
  hop: { x0: number; y0: number; x1: number; y1: number; p: number; then: 'rest' | 'walk' } | null;
  petT: number;
  petCd: number;
  anim: number;
  zT: number;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

function seatPos(i: number) {
  const tb = TABLES[i >> 1];
  const side = i & 1 ? 1 : -1;
  return { x: tb.x + side * SEAT_DX, y: tb.y + 2, dir: -side };
}

function newCat(k: CatKind, x: number, y: number): Cat {
  return { k, x, y, tx: x, ty: y, dir: -1, mode: 'rest', pose: 'sit', timer: rnd(0.5, 2), spot: null, up: false, hop: null, petT: 0, petCd: 0, anim: 0, zT: 0 };
}

/** A small canvas picture for buttons and the shop. */
function portrait(draw: (ctx: CanvasRenderingContext2D) => void, w: number, h: number) {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, devicePixelRatio || 1);
  c.width = w * dpr;
  c.height = h * dpr;
  c.style.width = `${w}px`;
  c.style.height = `${h}px`;
  const ctx = c.getContext('2d')!;
  ctx.scale(dpr, dpr);
  draw(ctx);
  return c;
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Purrista';
    root.innerHTML = `
    <div class="pc">
      <div class="pc-stage">
        <canvas class="pc-canvas"></canvas>
        <div class="pc-hud">
          <div class="pc-coins"><span class="pc-coin"></span><b>0</b></div>
          <div class="pc-btns">
            <button data-b="shop" class="pc-shopbtn">🛍️ Shop<i class="pc-dot" hidden></i></button>
            <button data-b="mute" title="Sound"></button>
            <button data-b="exit" title="Back to games">✕</button>
          </div>
        </div>
        <div class="pc-toast" hidden></div>
      </div>
      <div class="pc-bar"></div>
      <div class="pc-sheet" hidden></div>
    </div>`;
    const el = root.querySelector('.pc') as HTMLElement;
    const stage = el.querySelector('.pc-stage') as HTMLElement;
    const canvas = el.querySelector('.pc-canvas') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const coinsEl = el.querySelector('.pc-coins b') as HTMLElement;
    const bar = el.querySelector('.pc-bar') as HTMLElement;
    const sheet = el.querySelector('.pc-sheet') as HTMLElement;
    const toastEl = el.querySelector('.pc-toast') as HTMLElement;
    const dot = el.querySelector('.pc-dot') as HTMLElement;
    const muteBtn = el.querySelector('[data-b="mute"]') as HTMLButtonElement;
    (el.querySelector('.pc-coin') as HTMLElement).appendChild(portrait((c) => coin(c, 12, 12, 1.15), 24, 24));

    const S = load();
    const has = (id: string) => S.decor.includes(id) || S.ups.includes(id);
    const save = () => {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(S));
      } catch {
        /* full or private */
      }
    };

    // ---- world state ----
    const customers: Customer[] = [];
    const flying: Flying[] = [];
    const floaters: Floater[] = [];
    const cats: Cat[] = S.cats.map((id, i) => newCat(CATS.find((c) => c.id === id)!, 300 + ((i * 97) % 520), 380 + ((i * 53) % 180)));
    let spawnT = 1.5;
    let helperT = 0;
    let helperPaw = 0;
    let musicT = 0;
    let noteI = 4;
    let time = 0;

    const seatsTaken = () => new Set(customers.map((c) => c.seat));
    const cozy = () => S.decor.length + S.cats.length;

    // Not every customer is the same: critics tip a lot if you're quick, some want a surprise, and now and then it's rush hour.
    let rushT = 0, rushIn = 75;
    function stepRush(dt: number) {
      if (rushT > 0) { rushT -= dt; return; }
      rushIn -= dt;
      if (rushIn > 0) return;
      rushIn = 100 + Math.random() * 40;
      rushT = RUSH.secs;
      spawnT = 0;
      toast(`☕ Rush hour! ${RUSH.secs} seconds, and everyone pays double.`);
    }
    function spawnCustomer() {
      const taken = seatsTaken();
      const free: number[] = [];
      for (let i = 0; i < S.tables * 2; i++) if (!taken.has(i)) free.push(i);
      if (!free.length) return;
      const cr = pick(CRITTERS);
      const menu = DRINKS.filter((d) => S.drinks.includes(d.id));
      const roll = Math.random();
      customers.push({
        look: { kind: cr.kind, color: pick(cr.colors), shirt: pick(SHIRTS) },
        seat: pick(free), x: DOOR.x, y: DOOR.y, state: 'in', want: pick(menu), wait: 0, t: Math.random() * 10,
        kind: S.served < 5 ? undefined : roll < 0.12 ? 'critic' : roll < 0.3 ? 'any' : undefined,
      });
      sfx.bell();
    }

    // Friends hang out in your café while they run their own. They hop when they serve somebody, and every fifth
    // drink a friend serves is on the house: it goes to your customer who has waited longest.
    const friends = together<{ c: number }>(root, { game: GAME_ID, unit: ' ☕', mix: (_a, b) => b, onChange: () => friends.playing(true) });
    friends.playing(true);
    const hops = new Map<number, number>();
    let helped = 0;
    friends.listen<string>('served', (from) => { hops.set(from.id, 1); });
    friends.listen('help', (from) => {
      hops.set(from.id, 1);
      const c = customers.filter((x) => x.state === 'wait').sort((a, b) => b.wait - a.wait)[0];
      if (c) { serve(c); friends.say(`☕ ${from.name} served a customer for you!`); } else { addCoins(5); friends.say(`🪙 ${from.name} left you a 5 coin tip!`); }
    });
    const FRIEND_SPOTS = [230, 285, 700, 755, 645, 340, 810];
    function friendItems(items: { y: number; f: () => void }[]) {
      friends.score(S.served);
      friends.share({ c: S.cats.length });
      friends.others().forEach((o, i) => {
        if (!o.view) return;
        const hop = hops.get(o.id) ?? 0, x = FRIEND_SPOTS[i % 7], y = 338;
        items.push({ y, f: () => {
          ctx.save(); ctx.translate(x, y - Math.abs(Math.sin(hop * Math.PI * 2)) * 16);
          drawJumper(ctx, o.char, 74, { facing: x < 480 ? 1 : -1, arms: hop > 0 ? 0.9 : 0.1, t: time });
          ctx.restore();
          nameTag(ctx, o, x, y - 88, 15);
        } });
      });
    }

    function serve(c: Customer) {
      if (c.state !== 'wait') return;
      c.state = 'coming';
      c.took = c.wait;
      flying.push({ d: c.want, c, p: 0, x0: COUNTER.x, y0: COUNTER.y });
      sfx.serve();
      refreshBar();
    }

    function serveDrink(id: string, btn?: HTMLElement) {
      unlockAudio();
      const waiting = customers.filter((c) => c.state === 'wait' && c.want.id === id && c.kind !== 'any').sort((a, b) => b.wait - a.wait);
      // nobody asked for it? Then it's a surprise for someone who wants one
      const any = customers.find((c) => c.state === 'wait' && c.kind === 'any');
      if (waiting.length) serve(waiting[0]);
      else if (any) { any.want = DRINKS.find((d) => d.id === id)!; serve(any); }
      else {
        sfx.hmm();
        if (btn) {
          btn.classList.remove('pc-nope');
          void btn.offsetWidth;
          btn.classList.add('pc-nope');
        }
      }
    }

    function pay(c: Customer) {
      let n = c.want.price;
      n += c.wait < 6 ? 3 : c.wait < 12 ? 2 : c.wait < 20 ? 1 : 0;
      const sp = seatPos(c.seat);
      const catNear = cats.some((k) => Math.hypot(k.x - sp.x, k.y - sp.y) < 110);
      if (catNear) n += 2;
      if (has('tipjar')) n += 2;
      if (c.kind === 'any') n += 4;
      if (c.kind === 'critic') {
        const quick = (c.took ?? 99) <= CRITIC_SECS;
        if (quick) n *= 4;
        toast(quick ? '⭐ The food critic LOVED it! Four times the coins.' : '⭐ The food critic liked it, but it took a while.');
      }
      if (rushT > 0) n *= RUSH.pays;
      addCoins(n);
      S.served++;
      friends.send(++helped % 5 ? 'served' : 'help');
      floaters.push({ x: sp.x, y: sp.y - 100, vy: -30, life: 1.6, kind: 'text', text: `+${n}${catNear ? ' 🐾' : ''}` });
      floaters.push({ x: sp.x, y: sp.y - 80, vy: -40, life: 1.2, kind: 'coin' });
      sfx.coin();
    }

    onBoost('cash', () => addCoins(pile(60, S.earned)));
    function addCoins(n: number) {
      S.coins += n;
      S.earned += n;
      refreshCoins();
    }

    // ---- cats ----
    function spots(): Spot[] {
      const out: Spot[] = [];
      if (has('cattree')) {
        out.push({ id: 'tree-top', floor: { x: 262, y: 384 }, at: { x: 262, y: 222 }, pose: 'sleep' });
        out.push({ id: 'tree-mid', floor: { x: 236, y: 386 }, at: { x: 236, y: 296 }, pose: 'sit' });
      }
      if (has('cushion')) out.push({ id: 'cushion', floor: { x: 480, y: 380 }, at: { x: 482, y: 206 }, pose: 'sleep' });
      if (has('beds')) {
        out.push({ id: 'bed1', floor: { x: 380, y: 378 }, at: { x: 380, y: 376 }, pose: 'sleep' });
        out.push({ id: 'bed2', floor: { x: 760, y: 378 }, at: { x: 760, y: 376 }, pose: 'sleep' });
      }
      if (has('yarn')) out.push({ id: 'yarn', floor: { x: 520, y: 386 }, at: { x: 520, y: 386 }, pose: 'play', dir: -1 });
      if (has('fishtank')) out.push({ id: 'fish', floor: { x: 700, y: 384 }, at: { x: 700, y: 384 }, pose: 'sit' });
      if (has('record')) out.push({ id: 'record', floor: { x: 620, y: 382 }, at: { x: 620, y: 382 }, pose: 'sleep' });
      return out;
    }

    function chooseNext(cat: Cat) {
      cat.spot = null;
      const r = Math.random();
      const free = spots().filter((s) => !cats.some((o) => o !== cat && o.spot?.id === s.id));
      const guests = customers.filter((c) => c.state === 'wait' || c.state === 'sip');
      if (r < 0.32 && free.length) {
        cat.spot = pick(free);
        walkTo(cat, cat.spot.floor.x, cat.spot.floor.y);
      } else if (r < 0.55 && guests.length) {
        const g = pick(guests);
        const sp = seatPos(g.seat);
        const id = `guest-${g.seat}`;
        if (!cats.some((o) => o !== cat && o.spot?.id === id)) {
          const x = sp.x - sp.dir * 34;
          cat.spot = { id, floor: { x, y: sp.y + 16 }, at: { x, y: sp.y + 16 }, pose: Math.random() < 0.5 ? 'sit' : 'groom', dir: sp.dir };
          walkTo(cat, x, sp.y + 16);
        } else wander(cat);
      } else if (r < 0.75) {
        cat.mode = 'rest';
        cat.pose = pick<CatPose>(['sit', 'sit', 'groom', 'sleep']);
        cat.timer = cat.pose === 'sleep' ? rnd(6, 12) : rnd(2.5, 6);
      } else wander(cat);
    }

    function wander(cat: Cat) {
      walkTo(cat, rnd(230, 900), rnd(FLOOR_Y + 48, H - 18));
    }
    function walkTo(cat: Cat, x: number, y: number) {
      cat.mode = 'walk';
      cat.pose = 'walk';
      cat.tx = x;
      cat.ty = y;
    }

    function updateCat(cat: Cat, dt: number) {
      cat.anim += dt;
      cat.petCd = Math.max(0, cat.petCd - dt);
      if (cat.petT > 0) {
        cat.petT -= dt;
        if (Math.random() < dt * 4) floaters.push({ x: cat.x + rnd(-12, 12), y: cat.y - 56, vy: -34, life: 1.1, kind: 'heart' });
        if (cat.petT <= 0 && cat.mode === 'walk') cat.pose = 'walk';
        return;
      }
      if (cat.mode === 'walk') {
        const dx = cat.tx - cat.x;
        const dy = cat.ty - cat.y;
        const d = Math.hypot(dx, dy);
        const sp = 46 * dt;
        if (d <= sp) {
          cat.x = cat.tx;
          cat.y = cat.ty;
          const s = cat.spot;
          if (s) {
            if (Math.abs(s.at.y - s.floor.y) > 8) {
              cat.mode = 'hop';
              cat.hop = { x0: cat.x, y0: cat.y, x1: s.at.x, y1: s.at.y, p: 0, then: 'rest' };
            } else {
              cat.mode = 'rest';
              cat.pose = s.pose;
              if (s.dir) cat.dir = s.dir;
              cat.timer = s.pose === 'sleep' ? rnd(10, 18) : rnd(5, 9);
            }
          } else {
            cat.mode = 'rest';
            cat.pose = 'sit';
            cat.timer = rnd(0.8, 2.5);
          }
        } else {
          cat.x += (dx / d) * sp;
          cat.y += (dy / d) * sp;
          if (Math.abs(dx) > 2) cat.dir = dx > 0 ? 1 : -1;
        }
      } else if (cat.mode === 'hop' && cat.hop) {
        const h = cat.hop;
        h.p = Math.min(1, h.p + dt / 0.5);
        cat.x = h.x0 + (h.x1 - h.x0) * h.p;
        cat.y = h.y0 + (h.y1 - h.y0) * h.p - Math.sin(h.p * Math.PI) * 40;
        cat.pose = 'walk';
        if (h.p >= 1) {
          cat.hop = null;
          if (h.then === 'rest' && cat.spot) {
            cat.up = true;
            cat.mode = 'rest';
            cat.pose = cat.spot.pose;
            cat.timer = cat.spot.pose === 'sleep' ? rnd(12, 22) : rnd(6, 10);
          } else {
            cat.up = false;
            chooseNext(cat);
          }
        }
      } else {
        cat.timer -= dt;
        // guests who leave take their cat-friend's spot with them
        if (cat.spot?.id.startsWith('guest-')) {
          const seat = Number(cat.spot.id.slice(6));
          if (!customers.some((c) => c.seat === seat && (c.state === 'wait' || c.state === 'sip' || c.state === 'coming'))) cat.timer = Math.min(cat.timer, 0.3);
        }
        if (cat.pose === 'sleep') {
          cat.zT -= dt;
          if (cat.zT <= 0) {
            cat.zT = 1.4;
            floaters.push({ x: cat.x + cat.dir * 14, y: cat.y - 30, vy: -18, life: 1.6, kind: 'z' });
          }
        }
        if (cat.timer <= 0) {
          if (cat.up && cat.spot) {
            cat.mode = 'hop';
            cat.hop = { x0: cat.x, y0: cat.y, x1: cat.spot.floor.x + rnd(-20, 20), y1: cat.spot.floor.y + rnd(0, 20), p: 0, then: 'walk' };
          } else chooseNext(cat);
        }
      }
    }

    function petCat(cat: Cat) {
      unlockAudio();
      cat.petT = 1.8;
      cat.pose = 'purr';
      sfx.purr();
      S.pets++;
      if (cat.petCd <= 0) {
        cat.petCd = 5;
        addCoins(1);
        floaters.push({ x: cat.x, y: cat.y - 70, vy: -30, life: 1.2, kind: 'text', text: '+1' });
      }
      for (let i = 0; i < 3; i++) floaters.push({ x: cat.x + rnd(-14, 14), y: cat.y - 50 - i * 6, vy: -40 - i * 8, life: 1.2, kind: 'heart' });
    }

    // ---- update ----
    function update(dt: number) {
      time += dt;
      S.clock = (S.clock + dt) % DAY_LEN;
      stepRush(dt);
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnCustomer();
        spawnT = Math.max(2.6, 5.5 - cozy() * 0.15) * rnd(0.8, 1.25) * (rushT > 0 ? 0.35 : 1);
      }
      for (const c of customers) {
        c.t += dt;
        if (c.state === 'in' || c.state === 'out') {
          const tgt = c.state === 'in' ? seatPos(c.seat) : DOOR;
          const dx = tgt.x - c.x;
          const dy = tgt.y - c.y;
          const d = Math.hypot(dx, dy);
          const sp = 120 * dt;
          if (d <= sp) {
            c.x = tgt.x;
            c.y = tgt.y;
            if (c.state === 'in') {
              c.state = 'wait';
              refreshBar();
            } else c.state = 'out';
          } else {
            c.x += (dx / d) * sp;
            c.y += (dy / d) * sp;
          }
        } else if (c.state === 'wait') c.wait += dt;
        else if (c.state === 'sip') {
          c.wait -= dt;
          if (c.wait <= 0) {
            pay(c);
            c.state = 'out';
            c.x = seatPos(c.seat).x;
            c.wait = -1; // walking out
          }
        }
      }
      // customers who reached the door leave
      for (let i = customers.length - 1; i >= 0; i--) {
        const c = customers[i];
        if (c.state === 'out' && c.wait === -1 && Math.hypot(c.x - DOOR.x, c.y - DOOR.y) < 2) customers.splice(i, 1);
      }
      for (let i = flying.length - 1; i >= 0; i--) {
        const f = flying[i];
        f.p += dt / 0.55;
        if (f.p >= 1) {
          flying.splice(i, 1);
          f.c.state = 'sip';
          f.c.wait = 3.5;
        }
      }
      for (const cat of cats) updateCat(cat, dt);
      // the Barista Cat helps
      if (has('helper')) {
        helperT += dt;
        helperPaw = Math.max(0, helperPaw - dt);
        if (helperT >= (has('helper2') ? 4 : 8)) {
          const w = customers.filter((c) => c.state === 'wait').sort((a, b) => b.wait - a.wait)[0];
          if (w) {
            helperT = 0;
            helperPaw = 0.6;
            serve(w);
          } else helperT -= 0.5;
        }
      }
      for (let i = floaters.length - 1; i >= 0; i--) {
        const f = floaters[i];
        f.y += f.vy * dt;
        f.life -= dt;
        if (f.life <= 0) floaters.splice(i, 1);
      }
      // soft music from the record player
      ownMusic(has('record'));
      if (has('record') && !muted && actx) {
        musicT -= dt;
        if (musicT <= 0) {
          musicT = 0.55;
          if (Math.random() < 0.75) {
            noteI = Math.max(0, Math.min(SCALE.length - 1, noteI + pick([-2, -1, -1, 1, 1, 2])));
            tone(SCALE[noteI], 1.3, 'sine', 0.11);
          }
          if (Math.round(time / 0.55) % 4 === 0) tone(SCALE[pick([0, 3, 4])] / 2, 2, 'sine', 0.09);
        }
      }
    }

    // ---- drawing ----
    let scale = 1;
    let ox = 0;
    let oy = 0;
    let dpr = 1;
    function resize() {
      const r = stage.getBoundingClientRect();
      dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
      // tall phones may crop a little off the sides (the counter edge and the door) so everything is bigger
      scale = Math.min(r.width / (W * (r.height > r.width ? 0.86 : 1)), r.height / H);
      ox = (r.width - W * scale) / 2;
      oy = (r.height - H * scale) / 2;
    }
    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    resize();

    function skyNow(): { sky: [string, string]; night: number } {
      const p = S.clock / DAY_LEN;
      const keys: [number, string, string, number][] = [
        [0, '#8fd8ff', '#d8f4ff', 0],
        [0.45, '#8fd8ff', '#d8f4ff', 0],
        [0.55, '#ff9a8b', '#ffd36b', 0.35],
        [0.63, '#2a2a6a', '#5a4a8a', 0.9],
        [0.88, '#1d2350', '#3a3a7a', 1],
        [0.96, '#ffb3c8', '#ffe0b0', 0.3],
        [1, '#8fd8ff', '#d8f4ff', 0],
      ];
      let i = 0;
      while (i < keys.length - 2 && p > keys[i + 1][0]) i++;
      const a = keys[i];
      const b = keys[i + 1];
      const f = (p - a[0]) / (b[0] - a[0] || 1);
      const mix = (c1: string, c2: string) => {
        const n1 = parseInt(c1.slice(1), 16);
        const n2 = parseInt(c2.slice(1), 16);
        const ch = (s: number) => Math.round(((n1 >> s) & 255) * (1 - f) + ((n2 >> s) & 255) * f);
        return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
      };
      return { sky: [mix(a[1], b[1]), mix(a[2], b[2])], night: a[3] + (b[3] - a[3]) * f };
    }

    const wpNow = () => WALLPAPERS.find((w) => w.id === S.wp) ?? WALLPAPERS[0];

    function draw() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#3b2a26';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
      ctx.save();
      const { sky, night } = skyNow();
      drawRoom(ctx, { wp: wpNow(), has, sky, night, t: time });

      // things on the floor, back to front
      const items: { y: number; f: () => void }[] = [];
      for (let i = 0; i < S.tables; i++) {
        const tb = TABLES[i];
        items.push({ y: tb.y, f: () => drawTable(ctx, tb.x, tb.y, '#c98a5a') });
        for (const side of [-1, 1]) {
          const seat = i * 2 + (side > 0 ? 1 : 0);
          const sp = seatPos(seat);
          items.push({ y: sp.y - 0.5, f: () => drawStool(ctx, sp.x, sp.y, '#ff9ab0') });
        }
      }
      for (const c of customers) {
        const seated = c.state === 'wait' || c.state === 'coming' || c.state === 'sip';
        const sp = seatPos(c.seat);
        if (seated) {
          items.push({
            y: sp.y,
            f: () => drawCritter(ctx, c.look, sp.x, sp.y - 17, c.state === 'sip' ? 'sip' : 'want', true, c.t, c.want, sp.dir),
          });
        } else {
          const happy = c.state === 'out';
          items.push({ y: c.y, f: () => drawCritter(ctx, c.look, c.x, c.y, happy ? 'happy' : 'walk', false, c.t) });
        }
      }
      for (const cat of cats) {
        if (cat.up) continue;
        const pose: CatPose = cat.petT > 0 ? 'purr' : cat.pose;
        items.push({ y: cat.y + 0.2, f: () => drawCat(ctx, cat.k, cat.x, cat.y, cat.dir, pose, cat.anim) });
      }
      friendItems(items);
      items.sort((a, b) => a.y - b.y);
      for (const it of items) it.f();
      // cats up high are drawn over everything else
      for (const cat of cats) if (cat.up) drawCat(ctx, cat.k, cat.x, cat.y, cat.dir, cat.petT > 0 ? 'purr' : cat.pose, cat.anim);
      // the Barista Cat on the counter
      if (has('helper')) drawCat(ctx, CATS[1], 186, 244, -1, helperPaw > 0 ? 'play' : 'sit', time, true);

      // night tint and lamp glow
      if (night > 0.01) {
        ctx.fillStyle = `rgba(30,20,70,${0.3 * night})`;
        ctx.fillRect(-2000, -2000, W + 4000, H + 4000);
        drawGlows(ctx, has, night, time);
      }

      // bubbles, flying drinks, floaters
      for (const c of customers) {
        if (c.state !== 'wait') continue;
        const sp = seatPos(c.seat);
        drawBubble(ctx, sp.x + sp.dir * 18, sp.y - 128, c.want, time, c.kind, c.kind === 'critic' ? 1 - c.wait / CRITIC_SECS : 0);
      }
      for (const f of flying) {
        const sp = seatPos(f.c.seat);
        const x = f.x0 + (sp.x - f.x0) * f.p;
        const y = f.y0 + (sp.y - 60 - f.y0) * f.p - Math.sin(f.p * Math.PI) * 90;
        drawCup(ctx, x, y, 0.8, f.d, time);
      }
      for (const f of floaters) {
        ctx.globalAlpha = Math.min(1, f.life * 2);
        if (f.kind === 'heart') heart(ctx, f.x, f.y, 0.9);
        else if (f.kind === 'coin') coin(ctx, f.x, f.y, 1.3);
        else if (f.kind === 'z') {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#4a2e2a';
          ctx.lineWidth = 3;
          ctx.font = '900 18px ui-rounded, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.strokeText('z', f.x, f.y);
          ctx.fillText('z', f.x, f.y);
        } else {
          ctx.font = '900 24px ui-rounded, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.lineWidth = 5;
          ctx.strokeStyle = '#4a2e2a';
          ctx.fillStyle = '#ffd23a';
          ctx.strokeText(f.text!, f.x, f.y);
          ctx.fillText(f.text!, f.x, f.y);
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    // ---- UI ----
    function refreshCoins() {
      coinsEl.textContent = String(S.coins);
      dot.hidden = !cheapestAffordable();
    }
    function cheapestAffordable() {
      const costs: number[] = [];
      for (const c of CATS) if (!S.cats.includes(c.id)) costs.push(c.cost);
      for (const d of DRINKS) if (!S.drinks.includes(d.id)) costs.push(d.cost);
      for (const d of DECOR) if (!S.decor.includes(d.id)) costs.push(d.cost);
      for (const u of UPGRADES) if (!S.ups.includes(u.id) && (!u.needs || S.ups.includes(u.needs))) costs.push(u.cost);
      if (S.tables < TABLES.length) costs.push(TABLE_COSTS[S.tables - 2]);
      return costs.some((c) => c <= S.coins);
    }

    let barKey = '';
    function refreshBar() {
      const menu = DRINKS.filter((d) => S.drinks.includes(d.id));
      const key = menu.map((d) => d.id).join(',');
      if (key !== barKey) {
        barKey = key;
        bar.innerHTML = '';
        menu.forEach((d, i) => {
          const b = document.createElement('button');
          b.className = 'pc-drink';
          b.dataset.d = d.id;
          b.appendChild(portrait((c) => drawCup(c, 26, 28, 0.95, d, 0, false), 52, 52));
          const lab = document.createElement('span');
          lab.textContent = d.name;
          b.appendChild(lab);
          const badge = document.createElement('i');
          badge.className = 'pc-badge';
          badge.hidden = true;
          b.appendChild(badge);
          b.title = `${d.name} (key ${i + 1})`;
          b.addEventListener('click', () => serveDrink(d.id, b));
          bar.appendChild(b);
        });
        if (menu.length < DRINKS.length) {
          const b = document.createElement('button');
          b.className = 'pc-drink pc-more';
          b.innerHTML = '<b>+</b><span>New drink</span>';
          b.addEventListener('click', () => openShop('drinks'));
          bar.appendChild(b);
        }
      }
      for (const b of bar.querySelectorAll<HTMLElement>('.pc-drink[data-d]')) {
        const n = customers.filter((c) => c.state === 'wait' && c.want.id === b.dataset.d && c.kind !== 'any').length;
        const badge = b.querySelector('.pc-badge') as HTMLElement;
        badge.hidden = n === 0;
        badge.textContent = String(n);
        b.classList.toggle('pc-want', n > 0);
      }
    }

    let toastTimer = 0;
    function toast(msg: string) {
      toastEl.textContent = msg;
      toastEl.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => (toastEl.hidden = true), 2600);
    }

    function setMute() {
      muteBtn.textContent = muted ? '🔇' : '🔊';
    }
    setMute();

    // ---- shop ----
    type Tab = 'cats' | 'drinks' | 'decor' | 'cafe';
    let tab: Tab = 'cats';
    function openShop(t?: Tab) {
      if (t) tab = t;
      sheet.hidden = false;
      renderShop();
    }
    function closeShop() {
      sheet.hidden = true;
    }
    function buy(cost: number, done: () => void) {
      if (S.coins < cost) {
        sfx.hmm();
        return;
      }
      S.coins -= cost;
      done();
      sfx.buy();
      save();
      refreshCoins();
      renderShop();
    }
    function card(icon: HTMLElement | string, name: string, blurb: string, state: { cost?: number; owned?: boolean; label?: string; onBuy?: () => void; locked?: string }) {
      const d = document.createElement('div');
      d.className = 'pc-card' + (state.owned ? ' pc-owned' : '');
      const ic = document.createElement('div');
      ic.className = 'pc-icon';
      if (typeof icon === 'string') ic.textContent = icon;
      else ic.appendChild(icon);
      d.appendChild(ic);
      const tx = document.createElement('div');
      tx.className = 'pc-txt';
      tx.innerHTML = `<b></b><small></small>`;
      (tx.querySelector('b') as HTMLElement).textContent = name;
      (tx.querySelector('small') as HTMLElement).textContent = state.locked ?? blurb;
      d.appendChild(tx);
      const b = document.createElement('button');
      if (state.owned) {
        b.textContent = state.label ?? '✓';
        b.className = 'pc-have';
        if (state.onBuy) b.addEventListener('click', state.onBuy);
        else b.disabled = true;
      } else if (state.locked) {
        b.textContent = '🔒';
        b.disabled = true;
      } else {
        b.innerHTML = `<span class="pc-c"></span>${state.cost}`;
        b.querySelector('.pc-c')!.appendChild(portrait((c) => coin(c, 9, 9, 0.85), 18, 18));
        b.className = S.coins >= (state.cost ?? 0) ? 'pc-buy' : 'pc-buy pc-poor';
        b.addEventListener('click', () => state.onBuy?.());
      }
      d.appendChild(b);
      return d;
    }
    function renderShop() {
      sheet.innerHTML = `
        <div class="pc-panel">
          <div class="pc-head"><b>Shop</b><span class="pc-have-coins"></span><button data-x="close">✕</button></div>
          <div class="pc-tabs">
            <button data-t="cats">🐱 Cats</button><button data-t="drinks">☕ Drinks</button><button data-t="decor">🪴 Decor</button><button data-t="cafe">🏠 Café</button>
          </div>
          <div class="pc-list"></div>
        </div>`;
      (sheet.querySelector('.pc-have-coins') as HTMLElement).append(portrait((c) => coin(c, 10, 10, 0.95), 20, 20), ` ${S.coins}`);
      for (const b of sheet.querySelectorAll<HTMLElement>('[data-t]')) b.classList.toggle('on', b.dataset.t === tab);
      const list = sheet.querySelector('.pc-list') as HTMLElement;
      if (tab === 'cats') {
        for (const k of CATS) {
          const owned = S.cats.includes(k.id);
          const pic = portrait((c) => drawCat(c, k, 30, 52, 1, 'sit', 0), 60, 58);
          list.appendChild(card(pic, k.name, k.blurb, {
            owned, label: '♥', cost: k.cost,
            onBuy: owned ? undefined : () => buy(k.cost, () => {
              S.cats.push(k.id);
              const cat = newCat(k, DOOR.x - 10, DOOR.y + 10);
              cats.push(cat);
              wander(cat);
              sfx.meow();
              toast(`${k.name} joined the café! 🐾`);
            }),
          }));
        }
      } else if (tab === 'drinks') {
        for (const d of DRINKS) {
          const owned = S.drinks.includes(d.id);
          const pic = portrait((c) => drawCup(c, 30, 30, 1.05, d, 0, false), 60, 58);
          list.appendChild(card(pic, d.name, `Customers pay ${d.price} coins.`, {
            owned, cost: d.cost,
            onBuy: owned ? undefined : () => buy(d.cost, () => {
              S.drinks.push(d.id);
              refreshBar();
              toast(`${d.name} is on the menu!`);
            }),
          }));
        }
      } else if (tab === 'decor') {
        for (const d of DECOR) {
          const owned = S.decor.includes(d.id);
          list.appendChild(card(d.icon, d.name, d.blurb, {
            owned, cost: d.cost,
            onBuy: owned ? undefined : () => buy(d.cost, () => {
              S.decor.push(d.id);
              toast(`${d.name} added. So cozy!`);
            }),
          }));
        }
      } else {
        if (S.tables < TABLES.length) {
          const cost = TABLE_COSTS[S.tables - 2];
          list.appendChild(card('🪑', 'Another Table', `Room for 2 more customers (you have ${S.tables}).`, {
            cost, onBuy: () => buy(cost, () => { S.tables++; toast('A new table! More friends can visit.'); }),
          }));
        } else list.appendChild(card('🪑', 'Tables', 'Your café is full of tables!', { owned: true }));
        for (const u of UPGRADES) {
          const owned = S.ups.includes(u.id);
          const locked = u.needs && !S.ups.includes(u.needs) ? `Get the ${UPGRADES.find((x) => x.id === u.needs)!.name} first.` : undefined;
          list.appendChild(card(u.icon, u.name, u.blurb, {
            owned, cost: u.cost, locked: owned ? undefined : locked,
            onBuy: owned ? undefined : () => buy(u.cost, () => { S.ups.push(u.id); toast(`${u.name}: done!`); }),
          }));
        }
        const h = document.createElement('h4');
        h.textContent = 'Wallpaper';
        list.appendChild(h);
        for (const w of WALLPAPERS) {
          const owned = S.wps.includes(w.id);
          const sw = document.createElement('span');
          sw.className = 'pc-swatch';
          sw.style.background = `repeating-linear-gradient(90deg, ${w.wall} 0 10px, ${w.stripe} 10px 20px)`;
          sw.style.borderBottom = `10px solid ${w.trim}`;
          list.appendChild(card(sw, w.name, owned ? (S.wp === w.id ? 'On the walls now.' : 'Tap Use to put it up.') : 'New walls for the café.', {
            owned, cost: w.cost, label: S.wp === w.id ? '✓' : 'Use',
            onBuy: owned
              ? S.wp === w.id ? undefined : () => { S.wp = w.id; save(); renderShop(); }
              : () => buy(w.cost, () => { S.wps.push(w.id); S.wp = w.id; }),
          }));
        }
        const st = document.createElement('p');
        st.className = 'pc-stats';
        st.textContent = `Drinks served: ${S.served} · Cat pets: ${S.pets} · Coins earned: ${S.earned}`;
        list.appendChild(st);
      }
    }
    sheet.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t === sheet || t.closest('[data-x="close"]')) closeShop();
      const tb = t.closest<HTMLElement>('[data-t]');
      if (tb) {
        tab = tb.dataset.t as Tab;
        renderShop();
      }
    });

    function intro() {
      sheet.hidden = false;
      sheet.innerHTML = `
        <div class="pc-panel pc-intro">
          <div class="pc-introcat"></div>
          <h2>Welcome to Purrista!</h2>
          <p>You run a little cat café. 🐾</p>
          <ul>
            <li>☕ When a customer thinks of a drink, tap that drink at the bottom (or tap the customer).</li>
            <li>🐱 Tap a cat to pet it. Cats sitting near customers get you bigger tips.</li>
            <li>🛍️ Spend coins in the shop on new cats, drinks and cozy things.</li>
          </ul>
          <p class="pc-hint">Nobody's in a hurry here. Take your time!</p>
          <button class="pc-go">Open the café</button>
        </div>`;
      (sheet.querySelector('.pc-introcat') as HTMLElement).appendChild(portrait((c) => drawCat(c, CATS[0], 50, 76, 1, 'purr', 0), 100, 80));
      (sheet.querySelector('.pc-go') as HTMLElement).addEventListener('click', (e) => {
        e.stopPropagation();
        unlockAudio();
        S.intro = true;
        save();
        closeShop();
        sfx.meow();
      });
    }

    // ---- input ----
    function onPointer(e: PointerEvent) {
      unlockAudio();
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left - ox) / scale;
      const y = (e.clientY - r.top - oy) / scale;
      // cats first
      let best: Cat | null = null;
      let bd = 40;
      for (const cat of cats) {
        const d = Math.hypot(cat.x - x, cat.y - 22 - y);
        if (d < bd) {
          bd = d;
          best = cat;
        }
      }
      if (best) return petCat(best);
      // then a waiting customer or their bubble
      for (const c of customers) {
        if (c.state !== 'wait') continue;
        const sp = seatPos(c.seat);
        const onBody = Math.abs(x - sp.x) < 26 && y > sp.y - 100 && y < sp.y;
        const onBubble = Math.hypot(x - (sp.x + sp.dir * 18), y - (sp.y - 128)) < 30;
        if (onBody || onBubble) return serve(c);
      }
    }
    canvas.addEventListener('pointerdown', onPointer);

    el.querySelector('.pc-hud')!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-b]')?.dataset.b;
      unlockAudio();
      if (b === 'shop') openShop();
      else if (b === 'exit') onExit();
      else if (b === 'mute') {
        muted = !muted;
        try {
          localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
        } catch {
          /* ignore */
        }
        setMute();
      }
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!sheet.hidden && S.intro) closeShop();
        return;
      }
      if (!sheet.hidden) return;
      const n = Number(e.key);
      const menu = DRINKS.filter((d) => S.drinks.includes(d.id));
      if (n >= 1 && n <= menu.length) serveDrink(menu[n - 1].id, bar.querySelector<HTMLElement>(`[data-d="${menu[n - 1].id}"]`) ?? undefined);
    };
    addEventListener('keydown', onKey);
    const onHide = () => {
      if (document.hidden) save();
    };
    document.addEventListener('visibilitychange', onHide);

    // ---- loop ----
    let raf = 0;
    let last = performance.now();
    let saveT = 0;
    let bestT = 0;
    let stopped = false;
    const frame = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (sheet.hidden || S.intro) update(dt);
      saveT += dt;
      if (saveT > 5) {
        saveT = 0;
        save();
      }
      bestT += dt;
      if (bestT > 60) {
        bestT = 0;
        recordBest(GAME_ID, 'Coins earned', S.earned);
      }
      draw();
      raf = requestAnimationFrame(frame);
    };
    refreshCoins();
    refreshBar();
    if (!S.intro) intro();
    raf = requestAnimationFrame(frame);

    return () => {
      stopped = true;
      friends.close();
      cancelAnimationFrame(raf);
      save();
      recordBest(GAME_ID, 'Coins earned', S.earned);
      recordBest(GAME_ID, 'Cats adopted', S.cats.length);
      removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
      clearTimeout(toastTimer);
      ro.disconnect();
      root.innerHTML = '';
    };
  },
};
export default game;
