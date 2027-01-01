// Sprout Hollow: a calm garden. Plant seeds, water them, pick the flowers for petals,
// and spend petals on new seeds and decorations. Nothing ever dies and there is no rush.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { nameTag, together } from '../../net/together';
import { visits } from '../../net/visit';
import { gait } from '../../hub/blocky';
import { onBoost, pile } from '../../hub/boosts';
import { drawJumper } from '../boing-up/jumper';
import { isMusicOff, isSoundOff, play, setMusicOff, setNight, setSoundOff, stopAudio, unlockAudio } from './audio';
import { COLS, DAY_LENGTH, DECOR, PLANTS, ROWS, decorById, plantById, type DecorDef, type PlantDef } from './data';
import { drawDecor, drawPlant, drawGlow, type Scene } from './render';

const SAVE_KEY = 'sprout-hollow-v1';
const GAME_ID = 'sprout-hollow';

export interface Plant {
  id: string;
  stage: number; // 0 seed, 1 sprout, 2 bud, 3 bloom
  t: number; // seconds grown in this stage
  seed: number; // for sway and small differences
  pop: number; // grows a little bounce when it changes stage
}
export interface Tile {
  soil: boolean;
  wet: number; // 0..1, plants grow while above 0
  plant: Plant | null;
  decor: string | null;
}
interface SaveData {
  v: 1;
  tiles: Tile[];
  petals: number;
  unlocked: string[];
  picked: Record<string, number>;
  tips: string[];
  clock: number;
  name: string;
  at: number;
  /** A visitor who'd love some flowers. They wait as long as it takes. */
  guest?: Guest;
}
interface Guest { who: string; plant: string; need: number; got: number; gift: number }
const GUESTS = ['🐰 Bunny', '🦔 Hedgehog', '🐿️ Squirrel', '🐸 Frog', '🦊 Fox', '🐭 Mouse', '🐻 Bear'];
interface Bit {
  x: number; // in tile units
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  color: string;
  kind: 'dot' | 'drop' | 'petal' | 'spark';
  spin?: number;
}
interface Float {
  x: number;
  y: number;
  text: string;
  life: number;
}
interface Critter {
  kind: 'butterfly' | 'bee' | 'firefly';
  x: number;
  y: number;
  tx: number;
  ty: number;
  t: number;
  color: string;
  rest: number;
}

type Tool = 'seed' | 'water' | 'decor' | 'dig';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function freshTiles(): Tile[] {
  const tiles: Tile[] = [];
  for (let i = 0; i < COLS * ROWS; i++) tiles.push({ soil: false, wet: 0, plant: null, decor: null });
  // a small starter patch with daisies already sprouting
  for (const [c, r] of [[3, 4], [4, 4], [5, 4], [3, 5], [4, 5], [5, 5]]) {
    const t = tiles[r * COLS + c];
    t.soil = true;
    t.wet = 1;
  }
  for (const [c, r, st] of [[3, 4, 2], [4, 4, 1], [5, 4, 2]]) {
    tiles[r * COLS + c].plant = { id: 'daisy', stage: st, t: 2, seed: Math.random(), pop: 0 };
  }
  for (const c of [2, 3, 4, 5, 6]) tiles[7 * COLS + c].decor = 'path';
  return tiles;
}

function load(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const d = JSON.parse(raw) as SaveData;
      if (d && d.v === 1 && Array.isArray(d.tiles) && d.tiles.length === COLS * ROWS) {
        d.tiles = d.tiles.map((t) => ({
          soil: !!t.soil,
          wet: Number(t.wet) || 0,
          plant: t.plant ? { id: t.plant.id, stage: t.plant.stage, t: t.plant.t, seed: t.plant.seed ?? Math.random(), pop: 0 } : null,
          decor: t.decor ?? null,
        }));
        d.unlocked ??= ['daisy', 'path'];
        d.picked ??= {};
        d.tips ??= [];
        d.name ||= 'Sprout Hollow';
        return d;
      }
    }
  } catch {
    /* start fresh */
  }
  return {
    v: 1,
    tiles: freshTiles(),
    petals: 0,
    unlocked: ['daisy', 'path'],
    picked: {},
    tips: [],
    clock: DAY_LENGTH * 0.05,
    name: 'Sprout Hollow',
    at: Date.now(),
  };
}

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="sh">
      <canvas class="sh-canvas"></canvas>
      <div class="sh-top">
        <div class="sh-petals" title="Petals"><span>🌸</span><b>0</b></div>
        <div class="sh-btns">
          <button data-b="calm" title="Hide buttons (tap anywhere to bring them back)">🍃</button>
          <button data-b="music" title="Music"></button>
          <button data-b="sound" title="Sound effects"></button>
          <button data-b="exit" title="Back to games">✕</button>
        </div>
      </div>
      <div class="sh-guest" hidden></div>
      <div class="sh-toast" hidden></div>
      <div class="sh-bottom">
        <div class="sh-info" hidden></div>
        <div class="sh-tray" hidden></div>
        <div class="sh-tools">
          <button data-t="seed"><i>🌱</i><span>Seeds</span></button>
          <button data-t="water"><i>💧</i><span>Water</span></button>
          <button data-t="decor"><i>🏡</i><span>Decor</span></button>
          <button data-t="dig"><i>🧺</i><span>Tidy</span></button>
        </div>
      </div>
      <div class="sh-title">
        <div class="sh-card">
          <div class="sh-logo">🌷 Sprout Hollow 🌿</div>
          <p>Plant seeds, water them and pick the flowers.<br>Spend petals on new seeds and pretty things.<br>Nothing can go wrong here. Take your time.</p>
          <button class="sh-go">Start gardening</button>
        </div>
      </div>
    </div>`;
    const wrap = root.querySelector<HTMLElement>('.sh')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.sh-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const petalsEl = root.querySelector<HTMLElement>('.sh-petals b')!;
    const petalsBox = root.querySelector<HTMLElement>('.sh-petals')!;
    const toastEl = root.querySelector<HTMLElement>('.sh-toast')!;
    const trayEl = root.querySelector<HTMLElement>('.sh-tray')!;
    const infoEl = root.querySelector<HTMLElement>('.sh-info')!;
    const titleEl = root.querySelector<HTMLElement>('.sh-title')!;
    const musicBtn = root.querySelector<HTMLButtonElement>('[data-b="music"]')!;
    const soundBtn = root.querySelector<HTMLButtonElement>('[data-b="sound"]')!;
    const toolBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-t]')];

    const S = load();
    let tool: Tool = 'seed';
    let selSeed = 'daisy';
    let selDecor = 'path';
    let trayOpen = false;
    let started = false;
    let calm = false;
    let stopped = false;

    // view
    let W = 0;
    let H = 0;
    let T = 40; // tile size in px
    let x0 = 0;
    let y0 = 0;
    let meadow: { x: number; y: number; k: number; s: number }[] = [];

    // effects
    const bits: Bit[] = [];
    const floats: Float[] = [];
    const critters: Critter[] = [];
    let rain = 0; // seconds of rain left
    let rainFade = 0;
    let nextRain = rand(150, 260);
    let sprinkleT = 0;
    let chimeT = rand(4, 9);
    let saveT = 0;
    let hover = -1;
    let hoverT = 0;
    let toastT = 0;
    let time = 0;

    const tileAt = (c: number, r: number) => (c >= 0 && r >= 0 && c < COLS && r < ROWS ? S.tiles[r * COLS + c] : null);

    // ---------- the garden rules ----------
    function grow(dt: number, quiet: boolean) {
      S.clock = (S.clock + dt) % DAY_LENGTH;
      if (!quiet) stepGuest(dt);
      for (let i = 0; i < S.tiles.length; i++) {
        const t = S.tiles[i];
        const p = t.plant;
        if (!t.soil) continue;
        if (p && p.stage < 3) {
          if (t.wet > 0) {
            const def = plantById(p.id);
            p.t += dt;
            // one watering lasts about two stages
            t.wet = Math.max(0, t.wet - dt / (def.grow * 2.2));
            if (p.t >= def.grow) {
              p.t = 0;
              p.stage++;
              p.pop = 1;
              if (!quiet) {
                const c = i % COLS;
                const r = Math.floor(i / COLS);
                burst(c + 0.5, r + 0.4, p.stage === 3 ? 10 : 4, p.stage === 3 ? def.color : '#b6f28a', 'spark');
                if (p.stage === 3) play('grow');
              }
            }
          }
        } else if (!p) {
          // bare soil dries slowly
          t.wet = Math.max(0, t.wet - dt / 90);
        }
      }
      // sprinklers and fountains
      sprinkleT -= dt;
      if (sprinkleT <= 0) {
        sprinkleT = 1;
        for (let i = 0; i < S.tiles.length; i++) {
          const d = S.tiles[i].decor;
          if (!d) continue;
          const def = decorById(d);
          if (!def.waters) continue;
          const c = i % COLS;
          const r = Math.floor(i / COLS);
          for (let dr = -def.waters; dr <= def.waters; dr++)
            for (let dc = -def.waters; dc <= def.waters; dc++) {
              const n = tileAt(c + dc, r + dr);
              if (n && n.soil && n.wet < 0.6) n.wet = 1;
            }
        }
      }
      // rain waters everything
      if (rain > 0) {
        rain -= dt;
        for (const t of S.tiles) if (t.soil) t.wet = 1;
      } else if (!quiet) {
        nextRain -= dt;
        if (nextRain <= 0) {
          rain = rand(20, 32);
          nextRain = rand(200, 320);
          toast('🌧️ A gentle rain is watering your garden.');
        }
      }
    }

    function nightAmount() {
      // 0 = bright day, 1 = deep night. Most of the cycle is day.
      const a = (S.clock / DAY_LENGTH) * Math.PI * 2;
      const v = Math.cos(a); // 1 at start (noon), -1 halfway (midnight)
      return clamp((0.25 - v) / 1.05, 0, 1);
    }

    // ---------- friends: everyone has their own garden, and can visit and help in each other's ----------
    let kept: Tile[] | null = null; // your own garden while you visit
    let leftAt = 0;
    let spot = Math.floor(ROWS / 2) * COLS + Math.floor(COLS / 2); // the last tile you touched: you stand there
    const cleanTile = (t: Tile): Tile => {
      const p = t?.plant, ok = p && PLANTS.some((d) => d.id === p.id);
      return {
        soil: !!t?.soil, wet: clamp(Number(t?.wet) || 0, 0, 1),
        plant: ok ? { id: p.id, stage: clamp(Math.floor(Number(p.stage)) || 0, 0, 3), t: Math.max(0, Number(p.t) || 0), seed: Number(p.seed) || 0, pop: Number(p.pop) || 0 } : null,
        decor: DECOR.some((d) => d.id === t?.decor) ? t.decor : null,
      };
    };
    const friends = together<{ b: number; x: number; y: number }>(root, {
      game: GAME_ID, unit: ' 🌸', mix: (a, b, f) => (a.b !== b.b ? b : { b: b.b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }),
      onChange: () => { friends.playing(true); plots.check(); },
    });
    friends.playing(true);
    const plots = visits<{ b: number; x: number; y: number }, Tile[], [number, Tile][]>(friends, {
      icon: '🌷', what: 'garden',
      pack: () => kept ?? S.tiles,
      show: (b) => {
        if (!Array.isArray(b) || b.length !== COLS * ROWS) return false;
        if (!kept) { kept = S.tiles; leftAt = Date.now(); }
        S.tiles = b.map(cleanTile);
        return true;
      },
      home: () => {
        if (!kept) return;
        S.tiles = kept; kept = null;
        for (let k = clamp((Date.now() - leftAt) / 1000, 0, 1200); k > 0; k--) grow(1, true);
      },
      edit: (list, own) => {
        const on = own && kept ? kept : S.tiles;
        if (Array.isArray(list)) for (const [i, t] of list.slice(0, 9)) if (Number.isInteger(i) && i >= 0 && i < on.length) on[i] = cleanTile(t);
      },
    });
    onBoost('cash', () => { S.petals += pile(50, S.petals * 5); updatePetals(true); });
    friends.listen<{ o: number; n: number }>('picked', (from, d) => {
      const n = clamp(Math.round(Number(d?.n) || 0), 0, 500);
      if (d?.o !== friends.me || !n) return;
      S.petals += n;
      updatePetals(true);
      friends.say(`🌸 ${from.name} picked a flower in your garden: +${n} for you too!`);
    });
    const spots = new Map<number, { x: number; y: number }>();
    /** Does what your tool does, and tells everyone in this garden which tiles changed. */
    function doAct(i: number, first: boolean) {
      const c = i % COLS, r = Math.floor(i / COLS), near: number[] = [];
      for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) if (tileAt(x, y)) near.push(y * COLS + x);
      const was = near.map((n) => JSON.stringify(S.tiles[n]));
      const had = S.petals;
      act(i, first);
      spot = i;
      const now = near.filter((n, k) => JSON.stringify(S.tiles[n]) !== was[k]);
      if (now.length) plots.edit(now.map((n) => [n, S.tiles[n]]));
      if (kept && S.petals > had) friends.send('picked', { o: plots.board, n: S.petals - had });
    }
    let syncT = 0;
    function drawFriends(dt: number) {
      // plants grow by themselves in every copy, so the owner's garden is sent again now and then
      if ((syncT += dt) > 20) { syncT = 0; plots.push(); }
      friends.score(S.petals);
      friends.share({ b: plots.board, x: spot % COLS, y: Math.floor(spot / COLS) });
      for (const o of friends.others()) {
        const v = o.view;
        if (!v || v.b !== plots.board) { spots.delete(o.id); continue; }
        const p = spots.get(o.id) ?? { x: v.x, y: v.y };
        const dx = v.x - p.x, dy = v.y - p.y, d = Math.hypot(dx, dy), go = Math.min(d, dt * 4);
        if (d > 0.02) { p.x += (dx / d) * go; p.y += (dy / d) * go; }
        spots.set(o.id, p);
        const x = x0 + (p.x + 0.5) * T, y = y0 + (p.y + 0.95) * T;
        ctx.save(); ctx.translate(x, y);
        drawJumper(ctx, o.char, T * 1.15, { facing: dx < 0 ? -1 : 1, t: time, walk: gait('sprout' + o.id, p.x, p.y, time, 1.15) });
        ctx.restore();
        nameTag(ctx, o, x, y - T * 1.3, Math.max(11, T * 0.24));
      }
    }

    // ---------- actions ----------
    let lastActed = -1;
    function act(i: number, first: boolean) {
      if (i === lastActed && !first) return;
      lastActed = i;
      const t = S.tiles[i];
      const c = i % COLS;
      const r = Math.floor(i / COLS);
      // a flower in bloom is picked whatever tool you hold
      if (t.plant && t.plant.stage === 3) {
        harvest(i);
        return;
      }
      if (tool === 'seed') {
        if (t.plant) return;
        if (t.decor) {
          if (first) toast('Something is already here. Use 🧺 Tidy to move it.');
          return;
        }
        if (!t.soil) {
          t.soil = true;
          t.wet = 0;
          burst(c + 0.5, r + 0.6, 5, '#8a5a35', 'dot');
        }
        t.plant = { id: selSeed, stage: 0, t: 0, seed: Math.random(), pop: 1 };
        play('plant');
        if (!S.tips.includes('dry') && t.wet <= 0) tipOnce('dry', '💧 New seeds need water. Tap Water, then tap or drag over your seeds.');
      } else if (tool === 'water') {
        let any = false;
        for (let dr = -1; dr <= 1; dr++)
          for (let dc = -1; dc <= 1; dc++) {
            const n = tileAt(c + dc, r + dr);
            if (n && n.soil) {
              n.wet = 1;
              any = true;
            }
          }
        for (let k = 0; k < 12; k++) {
          bits.push({ x: c + 0.5 + rand(-0.9, 0.9), y: r + 0.5 + rand(-1.2, 0.2), vx: 0, vy: rand(2, 4), life: 0, max: rand(0.25, 0.45), r: rand(1.5, 2.5), color: '#7cc8ff', kind: 'drop' });
        }
        if (first || any) play('water');
      } else if (tool === 'decor') {
        if (t.plant || t.decor) {
          if (first) toast('That spot is taken. Use 🧺 Tidy to clear it first.');
          return;
        }
        t.soil = false;
        t.wet = 0;
        t.decor = selDecor;
        burst(c + 0.5, r + 0.6, 6, '#e8e0c8', 'dot');
        play('place');
      } else if (tool === 'dig') {
        if (t.plant) {
          t.plant = null;
          burst(c + 0.5, r + 0.6, 6, '#8a5a35', 'dot');
          play('dig');
        } else if (t.decor) {
          t.decor = null;
          burst(c + 0.5, r + 0.6, 6, '#cfc6b0', 'dot');
          play('dig');
        } else if (t.soil) {
          t.soil = false;
          t.wet = 0;
          burst(c + 0.5, r + 0.6, 6, '#6fbf4f', 'dot');
          play('dig');
        }
      }
    }

    // ---------- visitors: they ask for a few flowers and give extra petals ----------
    const guestEl = root.querySelector<HTMLElement>('.sh-guest')!;
    let guestT = 20;
    function showGuest() {
      const g = S.guest;
      guestEl.hidden = !g;
      if (g) guestEl.textContent = `${g.who} would love ${g.need} ${plantById(g.plant).icon} (${g.got}/${g.need})`;
    }
    function stepGuest(dt: number) {
      if (S.guest || !Object.keys(S.picked).length) return; // nobody comes before your first flower
      guestT -= dt;
      if (guestT > 0) return;
      const open = PLANTS.filter((p) => S.unlocked.includes(p.id)).slice(-4);
      const plant = open[Math.floor(Math.random() * open.length)];
      const need = 2 + Math.floor(Math.random() * 4);
      S.guest = { who: GUESTS[Math.floor(Math.random() * GUESTS.length)], plant: plant.id, need, got: 0, gift: 5 + plant.reward * need };
      showGuest();
      toast(`${S.guest.who} came to visit! Pick ${need} ${plant.icon} ${plant.name} for a gift. No rush!`);
    }
    function giveGuest(id: string) {
      const g = S.guest;
      if (!g || g.plant !== id) return;
      if (++g.got >= g.need) {
        S.petals += g.gift;
        S.guest = undefined;
        guestT = 25 + Math.random() * 25;
        play('lucky');
        toast(`${g.who} says thank you! +${g.gift} 🌸`);
      }
      showGuest();
    }
    showGuest();

    function harvest(i: number) {
      const t = S.tiles[i];
      const p = t.plant!;
      const def = plantById(p.id);
      const c = i % COLS;
      const r = Math.floor(i / COLS);
      const lucky = Math.random() < 0.12;
      const got = def.reward * (lucky ? 2 : 1);
      S.petals += got;
      S.picked[def.id] = (S.picked[def.id] ?? 0) + 1;
      giveGuest(def.id);
      floats.push({ x: c + 0.5, y: r - 0.2, text: `${lucky ? '✨ ' : ''}+${got} 🌸`, life: 0 });
      burst(c + 0.5, r + 0.1, lucky ? 22 : 12, def.look === 'rainbow' ? `hsl(${Math.random() * 360} 90% 70%)` : def.color, 'petal');
      play(lucky ? 'lucky' : 'pick');
      if (def.regrows) {
        p.stage = 2;
        p.t = 0;
        p.pop = 1;
      } else {
        t.plant = null;
      }
      recordStat(GAME_ID, 'Flowers picked');
      const total = Object.values(S.picked).reduce((a, b) => a + b, 0);
      recordBest(GAME_ID, 'Most petals', S.petals);
      if (total === 1) tipOnce('picked', '🌸 You got petals! Tap the grass with 🌱 Seeds to plant more.');
      updatePetals(true);
      if (trayOpen) buildTray();
      const cheapest = [...PLANTS, ...DECOR].filter((x) => !S.unlocked.includes(x.id)).sort((a, b) => a.cost - b.cost)[0];
      if (cheapest && S.petals >= cheapest.cost) tipOnce('afford', `🔓 You can unlock the ${cheapest.name} now! Open 🌱 Seeds or 🏡 Decor.`);
    }

    function unlock(item: PlantDef | DecorDef) {
      if (S.unlocked.includes(item.id)) return true;
      if (S.petals < item.cost) {
        toast(`${item.icon} ${item.name} needs ${item.cost} 🌸. Pick a few more flowers!`);
        play('tap');
        return false;
      }
      S.petals -= item.cost;
      S.unlocked.push(item.id);
      updatePetals(false);
      play('unlock');
      toast(`🎉 You unlocked the ${item.name}!`);
      recordStat(GAME_ID, 'Things unlocked');
      return true;
    }

    // ---------- effects ----------
    function burst(x: number, y: number, n: number, color: string, kind: Bit['kind']) {
      for (let k = 0; k < n; k++) {
        const a = rand(0, Math.PI * 2);
        const sp = kind === 'petal' ? rand(1, 2.6) : rand(0.6, 1.8);
        bits.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (kind === 'petal' ? 1.5 : 1), life: 0, max: rand(0.6, 1.2), r: kind === 'petal' ? rand(2.5, 4) : rand(1.2, 2.4), color, kind, spin: rand(-6, 6) });
      }
    }

    function updateCritters(dt: number, night: number) {
      const blooms: number[] = [];
      S.tiles.forEach((t, i) => {
        if (t.plant && t.plant.stage >= 2) blooms.push(i);
      });
      const wantB = night > 0.6 ? 0 : Math.min(4, Math.ceil(blooms.length / 3));
      const wantBee = night > 0.6 ? 0 : Math.min(3, Math.floor(blooms.length / 4));
      const wantF = Math.round(night * 14);
      const count = (k: Critter['kind']) => critters.filter((c) => c.kind === k).length;
      const spawn = (kind: Critter['kind']) => {
        const side = Math.random() < 0.5 ? -1.5 : COLS + 1.5;
        const color = kind === 'butterfly' ? pick(['#ffb3d9', '#ffe066', '#9fd8ff', '#c9a6ff', '#ffffff']) : kind === 'bee' ? '#ffcc33' : '#eaff7a';
        const x = kind === 'firefly' ? rand(0, COLS) : side;
        const y = kind === 'firefly' ? rand(0, ROWS) : rand(0, ROWS);
        critters.push({ kind, x, y, tx: rand(0, COLS), ty: rand(0, ROWS), t: rand(0, 10), color, rest: 0 });
      };
      if (count('butterfly') < wantB && Math.random() < dt * 0.4) spawn('butterfly');
      if (count('bee') < wantBee && Math.random() < dt * 0.4) spawn('bee');
      if (count('firefly') < wantF && Math.random() < dt * 3) spawn('firefly');
      for (let i = critters.length - 1; i >= 0; i--) {
        const k = critters[i];
        k.t += dt;
        const over = (k.kind === 'firefly' && night < 0.3) || (k.kind !== 'firefly' && night > 0.7);
        if (over) {
          // fly away
          k.tx = k.x < COLS / 2 ? -3 : COLS + 3;
          if (k.kind === 'firefly') {
            k.rest = 0;
            if (Math.random() < dt * 0.5) critters.splice(i, 1);
            continue;
          }
        }
        if (k.rest > 0) {
          k.rest -= dt;
          continue;
        }
        const dx = k.tx - k.x;
        const dy = k.ty - k.y;
        const d = Math.hypot(dx, dy);
        const sp = k.kind === 'bee' ? 1.8 : k.kind === 'butterfly' ? 1.1 : 0.4;
        if (d < 0.1) {
          if (k.x < -2.5 || k.x > COLS + 2.5) {
            critters.splice(i, 1);
            continue;
          }
          if (k.kind !== 'firefly' && blooms.length && Math.random() < 0.7) {
            const b = pick(blooms);
            k.tx = (b % COLS) + 0.5;
            k.ty = Math.floor(b / COLS) - 0.05;
            k.rest = d < 0.1 && Math.random() < 0.5 ? rand(1, 3) : 0;
          } else {
            k.tx = clamp(k.x + rand(-2.5, 2.5), -0.5, COLS + 0.5);
            k.ty = clamp(k.y + rand(-2.5, 2.5), -0.5, ROWS);
          }
        } else {
          const m = Math.min(d, sp * dt);
          k.x += (dx / d) * m + Math.sin(k.t * (k.kind === 'bee' ? 9 : 3)) * dt * 0.3;
          k.y += (dy / d) * m + Math.cos(k.t * (k.kind === 'bee' ? 11 : 4)) * dt * 0.3;
        }
      }
    }

    // ---------- layout ----------
    function resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = wrap.clientWidth;
      H = wrap.clientHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const top = 58;
      const bottom = H > 700 ? 215 : H > 560 ? 165 : 120;
      const availH = H - top - bottom;
      T = Math.floor(Math.max(18, Math.min((W - 20) / COLS, (availH - 24) / ROWS, 92)));
      x0 = Math.round((W - COLS * T) / 2);
      y0 = Math.round(top + 20 + (availH - 20 - ROWS * T) / 2);
      // decorations in the meadow around the garden
      meadow = [];
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const n = Math.round((W * H) / 2200);
      for (let k = 0; k < n; k++) {
        const x = rnd() * W;
        const y = rnd() * H;
        if (x > x0 - 6 && x < x0 + COLS * T + 6 && y > y0 - 10 && y < y0 + ROWS * T + 6) continue;
        meadow.push({ x, y, k: Math.floor(rnd() * 10), s: 0.7 + rnd() * 0.6 });
      }
      meadow.sort((a, b) => a.y - b.y);
      canvas.dataset.grid = `${x0},${y0},${T}`;
    }

    // ---------- drawing ----------
    function draw() {
      const night = nightAmount();
      const scene: Scene = { ctx, T, time, night, tileAt };
      // sky-tinted grass
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#9ed96b');
      g.addColorStop(1, '#6fbd4c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      // meadow tufts, flowers and trees around the garden
      for (const m of meadow) drawMeadow(m.x, m.y, m.k, m.s);

      // garden bed edge
      ctx.fillStyle = 'rgba(60,110,40,.35)';
      roundRect(x0 - 8, y0 - 6, COLS * T + 16, ROWS * T + 14, 16);
      ctx.fill();
      ctx.fillStyle = '#8fd463';
      roundRect(x0 - 6, y0 - 6, COLS * T + 12, ROWS * T + 12, 14);
      ctx.fill();

      // ground tiles
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) {
          const t = S.tiles[r * COLS + c];
          const x = x0 + c * T;
          const y = y0 + r * T;
          if ((c + r) % 2 === 0) {
            ctx.fillStyle = 'rgba(255,255,255,.07)';
            ctx.fillRect(x, y, T, T);
          }
          if (t.soil) {
            const wet = t.wet;
            ctx.fillStyle = wet > 0 ? mix('#a8754a', '#6b4528', Math.min(1, wet * 1.4)) : '#b8875a';
            roundRect(x + T * 0.06, y + T * 0.08, T * 0.88, T * 0.86, T * 0.18);
            ctx.fill();
            ctx.strokeStyle = 'rgba(0,0,0,.12)';
            ctx.lineWidth = Math.max(1, T / 30);
            ctx.beginPath();
            for (const f of [0.35, 0.6, 0.82]) {
              ctx.moveTo(x + T * 0.2, y + T * f);
              ctx.lineTo(x + T * 0.8, y + T * f);
            }
            ctx.stroke();
            if (wet > 0.05) {
              ctx.fillStyle = `rgba(160,210,255,${0.18 * Math.min(1, wet * 2)})`;
              ctx.beginPath();
              ctx.ellipse(x + T * 0.66, y + T * 0.32, T * 0.12, T * 0.05, 0, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

      // hover outline (mouse only)
      if (hover >= 0 && hoverT > 0 && started && !calm) {
        const c = hover % COLS;
        const r = Math.floor(hover / COLS);
        ctx.strokeStyle = 'rgba(255,255,255,.75)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        roundRect(x0 + c * T + 2, y0 + r * T + 2, T - 4, T - 4, T * 0.2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // plants and decorations, back to front
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) {
          const t = S.tiles[r * COLS + c];
          const bx = x0 + c * T + T / 2;
          const by = y0 + r * T + T * 0.74;
          if (t.decor) drawDecor(scene, t.decor, bx, by, c, r);
          if (t.plant) {
            drawPlant(scene, t.plant, bx, by);
            if (t.plant.stage < 3 && t.wet <= 0) drawThirsty(bx, by - T * (0.75 + Math.sin(time * 3 + c) * 0.04));
            if (t.plant.stage === 3) drawReady(bx, by, t.plant.seed);
          }
        }

      // little bits
      for (const b of bits) {
        const x = x0 + b.x * T;
        const y = y0 + b.y * T;
        const a = 1 - b.life / b.max;
        ctx.globalAlpha = Math.max(0, a);
        ctx.fillStyle = b.color;
        if (b.kind === 'drop') {
          ctx.fillRect(x - 1, y - b.r * 2, 2, b.r * 3);
        } else if (b.kind === 'petal') {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate((b.spin ?? 0) * b.life);
          ctx.beginPath();
          ctx.ellipse(0, 0, b.r, b.r * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (b.kind === 'spark') {
          star(x, y, b.r * 1.6 * (0.5 + a * 0.5));
        } else {
          ctx.beginPath();
          ctx.arc(x, y, b.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // butterflies and bees
      for (const k of critters) if (k.kind !== 'firefly') drawCritter(k);

      // night and rain shading
      if (night > 0.01) {
        ctx.fillStyle = `rgba(24,30,82,${night * 0.5})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (rainFade > 0.01) {
        ctx.fillStyle = `rgba(70,90,120,${rainFade * 0.22})`;
        ctx.fillRect(0, 0, W, H);
      }
      // dusk warmth
      const dusk = Math.max(0, 1 - Math.abs(night - 0.35) / 0.3) * 0.18;
      if (dusk > 0.01) {
        ctx.fillStyle = `rgba(255,140,80,${dusk})`;
        ctx.fillRect(0, 0, W, H);
      }

      // glows at night
      if (night > 0.05) {
        ctx.globalCompositeOperation = 'lighter';
        for (let r = 0; r < ROWS; r++)
          for (let c = 0; c < COLS; c++) {
            const t = S.tiles[r * COLS + c];
            drawGlow(scene, t, x0 + c * T + T / 2, y0 + r * T + T * 0.74);
          }
        for (const k of critters) {
          if (k.kind !== 'firefly') continue;
          const x = x0 + k.x * T;
          const y = y0 + k.y * T;
          const tw = 0.5 + 0.5 * Math.sin(k.t * 2.3 + k.tx * 3);
          const gr = ctx.createRadialGradient(x, y, 0, x, y, T * 0.3);
          gr.addColorStop(0, `rgba(230,255,120,${0.9 * tw * night})`);
          gr.addColorStop(1, 'rgba(230,255,120,0)');
          ctx.fillStyle = gr;
          ctx.fillRect(x - T * 0.3, y - T * 0.3, T * 0.6, T * 0.6);
        }
        ctx.globalCompositeOperation = 'source-over';
      }

      // rain drops
      if (rainFade > 0.01) {
        ctx.strokeStyle = `rgba(200,225,255,${0.55 * rainFade})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        const n = Math.round(90 * rainFade);
        for (let k = 0; k < n; k++) {
          const sx = (k * 97.3 + time * 40) % (W + 40);
          const sy = (k * 53.7 + time * (520 + (k % 5) * 40)) % (H + 40);
          ctx.moveTo(sx - 20, sy - 20);
          ctx.lineTo(sx - 25, sy - 6);
        }
        ctx.stroke();
      }

      // floating petal counts
      ctx.textAlign = 'center';
      ctx.font = `800 ${Math.max(14, T * 0.34)}px ui-rounded, system-ui, sans-serif`;
      for (const f of floats) {
        const a = 1 - f.life / 1.4;
        ctx.globalAlpha = Math.max(0, a);
        const x = x0 + f.x * T;
        const y = y0 + (f.y - f.life * 0.7) * T;
        ctx.shadowColor = 'rgba(80,30,60,.9)';
        ctx.shadowBlur = 6;
        ctx.fillStyle = '#fff';
        ctx.fillText(f.text, x, y);
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
    }

    function drawMeadow(x: number, y: number, k: number, s: number) {
      const sz = Math.max(10, T * 0.5) * s;
      if (k < 5) {
        // grass tuft
        ctx.strokeStyle = k % 2 ? '#5ea83e' : '#7cc653';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (const dx of [-0.25, 0, 0.25]) {
          ctx.moveTo(x + dx * sz, y);
          ctx.quadraticCurveTo(x + dx * sz * 1.4, y - sz * 0.3, x + dx * sz * 2 + Math.sin(time + x) * 1.5, y - sz * 0.5);
        }
        ctx.stroke();
      } else if (k < 8) {
        // tiny wildflower
        ctx.fillStyle = ['#fff', '#ffe066', '#ffb3d1'][k - 5];
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(x + Math.cos(a) * sz * 0.1, y + Math.sin(a) * sz * 0.1, sz * 0.07, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#f5b041';
        ctx.beginPath();
        ctx.arc(x, y, sz * 0.05, 0, Math.PI * 2);
        ctx.fill();
      } else if (k === 8) {
        // a soft round tree
        const ts = sz * 2.2;
        ctx.fillStyle = 'rgba(40,80,30,.25)';
        ctx.beginPath();
        ctx.ellipse(x, y, ts * 0.45, ts * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7a5232';
        ctx.fillRect(x - ts * 0.06, y - ts * 0.45, ts * 0.12, ts * 0.45);
        ctx.fillStyle = '#4f9a3c';
        ctx.beginPath();
        ctx.arc(x, y - ts * 0.6, ts * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#62b04a';
        ctx.beginPath();
        ctx.arc(x - ts * 0.1, y - ts * 0.7, ts * 0.22, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // pebble
        ctx.fillStyle = '#b9b3a6';
        ctx.beginPath();
        ctx.ellipse(x, y, sz * 0.16, sz * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawThirsty(x: number, y: number) {
      const s = T / 60;
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.beginPath();
      ctx.arc(x, y, 9 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4aa8ff';
      ctx.beginPath();
      ctx.moveTo(x, y - 6 * s);
      ctx.quadraticCurveTo(x + 5 * s, y + 1 * s, x, y + 5 * s);
      ctx.quadraticCurveTo(x - 5 * s, y + 1 * s, x, y - 6 * s);
      ctx.fill();
    }

    function drawReady(x: number, y: number, seed: number) {
      const a = time * 2 + seed * 10;
      ctx.fillStyle = `rgba(255,255,210,${0.6 + 0.4 * Math.sin(a * 2)})`;
      star(x + Math.cos(a) * T * 0.36, y - T * 0.9 + Math.sin(a) * T * 0.15, T * 0.06);
    }

    function drawCritter(k: Critter) {
      const x = x0 + k.x * T;
      const y = y0 + k.y * T;
      const s = T / 60;
      if (k.kind === 'butterfly') {
        const flap = k.rest > 0 ? 0.5 + 0.2 * Math.sin(k.t * 2) : Math.abs(Math.sin(k.t * 12));
        ctx.fillStyle = k.color;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(x + side * 5 * s * flap, y - 2 * s, 5 * s * flap + 0.5, 4.5 * s, side * 0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(x + side * 3.5 * s * flap, y + 3 * s, 3.5 * s * flap + 0.5, 3 * s, -side * 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#4a3550';
        ctx.fillRect(x - 0.8 * s, y - 5 * s, 1.6 * s, 10 * s);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,.7)';
        const flap = Math.sin(k.t * 40) * 2 * s;
        ctx.beginPath();
        ctx.ellipse(x - 2 * s, y - 4 * s - flap * 0.3, 3 * s, 2 * s, -0.5, 0, Math.PI * 2);
        ctx.ellipse(x + 2 * s, y - 4 * s + flap * 0.3, 3 * s, 2 * s, 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffcc33';
        ctx.beginPath();
        ctx.ellipse(x, y, 4.5 * s, 3.2 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3a2a1a';
        ctx.fillRect(x - 1.5 * s, y - 3 * s, 1.4 * s, 6 * s);
        ctx.fillRect(x + 1 * s, y - 3 * s, 1.4 * s, 6 * s);
      }
    }

    function star(x: number, y: number, r: number) {
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const rr = k % 2 ? r * 0.4 : r;
        const a = (k / 8) * Math.PI * 2 - Math.PI / 2;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    }

    function roundRect(x: number, y: number, w: number, h: number, r: number) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
    }

    // ---------- UI ----------
    let shownPetals = S.petals;
    function updatePetals(bump: boolean) {
      shownPetals = S.petals;
      petalsEl.textContent = String(shownPetals);
      if (bump) {
        petalsBox.classList.remove('bump');
        void petalsBox.offsetWidth;
        petalsBox.classList.add('bump');
      }
    }

    function toast(msg: string) {
      toastEl.textContent = msg;
      toastEl.hidden = false;
      toastT = 4.5;
    }
    function tipOnce(id: string, msg: string) {
      if (S.tips.includes(id)) return;
      S.tips.push(id);
      toast(msg);
      toastT = 6.5;
    }

    function setTool(t: Tool) {
      const same = tool === t;
      tool = t;
      if (t === 'seed' || t === 'decor') trayOpen = same ? !trayOpen : true;
      else trayOpen = false;
      for (const b of toolBtns) b.classList.toggle('on', b.dataset.t === tool);
      buildTray();
      if (t === 'water') showInfo('💧 Tap or drag over soil. Each tap waters a 3 × 3 patch.');
      else if (t === 'dig') showInfo('🧺 Tap to clear a plant, a decoration or a dirt patch.');
    }

    function showInfo(text: string) {
      infoEl.textContent = text;
      infoEl.hidden = !text;
    }

    function buildTray() {
      trayEl.hidden = !trayOpen;
      if (!trayOpen) return;
      const items: (PlantDef | DecorDef)[] = tool === 'seed' ? PLANTS : DECOR;
      const sel = tool === 'seed' ? selSeed : selDecor;
      trayEl.innerHTML = '';
      for (const it of items) {
        const open = S.unlocked.includes(it.id);
        const b = document.createElement('button');
        b.className = `sh-item${it.id === sel ? ' on' : ''}${open ? '' : ' locked'}${!open && S.petals >= it.cost ? ' can' : ''}`;
        b.innerHTML = `<i>${it.icon}</i><span>${it.name}</span>${open ? '' : `<em>🔒 ${it.cost}🌸</em>`}`;
        b.addEventListener('click', () => {
          unlockAudio();
          if (!unlock(it)) return;
          if (tool === 'seed') selSeed = it.id;
          else selDecor = it.id;
          play('tap');
          buildTray();
        });
        trayEl.appendChild(b);
      }
      const cur = items.find((x) => x.id === sel)!;
      if ('reward' in cur) {
        const n = S.picked[cur.id] ?? 0;
        showInfo(`${cur.icon} ${cur.name}: ${cur.about} Worth ${cur.reward} 🌸.${n ? ` Picked ${n}.` : ''}`);
      } else showInfo(`${cur.icon} ${cur.name}: ${cur.about}`);
      // keep the chosen item in view
      const on = trayEl.querySelector<HTMLElement>('.on');
      if (on) trayEl.scrollLeft = Math.max(0, on.offsetLeft - trayEl.clientWidth / 2 + on.clientWidth / 2);
    }

    const showButtons = () => {
      musicBtn.textContent = isMusicOff() ? '🔕' : '🎵';
      soundBtn.textContent = isSoundOff() ? '🔇' : '🔊';
    };
    showButtons();

    root.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((b) =>
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const k = b.dataset.b;
        unlockAudio();
        if (k === 'exit') onExit();
        else if (k === 'music') setMusicOff(!isMusicOff());
        else if (k === 'sound') setSoundOff(!isSoundOff());
        else if (k === 'calm') {
          calm = true;
          wrap.classList.add('calm');
          toast('🍃 Relax mode. Tap anywhere to bring the buttons back.');
        }
        showButtons();
      }),
    );
    for (const b of toolBtns)
      b.addEventListener('click', () => {
        unlockAudio();
        play('tap');
        setTool(b.dataset.t as Tool);
      });

    root.querySelector('.sh-go')!.addEventListener('click', () => {
      unlockAudio();
      started = true;
      titleEl.classList.add('gone');
      setTimeout(() => (titleEl.hidden = true), 600);
      play('unlock');
      tipOnce('start', '🌼 Your daisies are growing! When one sparkles, tap it to pick it.');
    });

    // ---------- input ----------
    function tileFromEvent(e: PointerEvent) {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const c = Math.floor((px - x0) / T);
      const r = Math.floor((py - y0) / T);
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return -1;
      return r * COLS + c;
    }
    let dragging = false;
    canvas.addEventListener('pointerdown', (e) => {
      if (!started) return;
      unlockAudio();
      if (calm) {
        calm = false;
        wrap.classList.remove('calm');
        return;
      }
      const i = tileFromEvent(e);
      if (i < 0) return;
      dragging = true;
      canvas.setPointerCapture(e.pointerId);
      doAct(i, true);
    });
    canvas.addEventListener('pointermove', (e) => {
      const i = tileFromEvent(e);
      if (e.pointerType === 'mouse') {
        hover = i;
        hoverT = 1;
      }
      if (dragging && i >= 0) doAct(i, false);
    });
    const end = () => {
      dragging = false;
      lastActed = -1;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', () => (hover = -1));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    const onKey = (e: KeyboardEvent) => {
      if (!started) return;
      const map: Record<string, Tool> = { '1': 'seed', '2': 'water', '3': 'decor', '4': 'dig' };
      if (map[e.key]) setTool(map[e.key]);
      else if (e.key === 'Escape') {
        trayOpen = false;
        buildTray();
      }
    };
    addEventListener('keydown', onKey);
    addEventListener('resize', resize);

    // ---------- save ----------
    function save() {
      try {
        const data: SaveData = { ...S, tiles: kept ?? S.tiles, at: Date.now() };
        localStorage.setItem(SAVE_KEY, JSON.stringify(data, (k, v) => (k === 'pop' ? undefined : v)));
      } catch {
        /* storage full or private mode */
      }
    }

    // the garden keeps growing while you're away (up to 20 minutes)
    const away = clamp((Date.now() - (S.at || Date.now())) / 1000, 0, 1200);
    for (let k = 0; k < away; k++) grow(1, true);

    // ---------- loop ----------
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      time += dt;
      grow(dt, false);
      const night = nightAmount();
      setNight(night);
      rainFade += ((rain > 0 ? 1 : 0) - rainFade) * Math.min(1, dt * 0.8);
      for (const t of S.tiles) if (t.plant && t.plant.pop > 0) t.plant.pop = Math.max(0, t.plant.pop - dt * 2.5);
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.life += dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.kind === 'petal') {
          b.vy += 2.2 * dt;
          b.vx *= 1 - dt * 1.5;
        } else if (b.kind !== 'drop') b.vy += 3 * dt;
        if (b.life >= b.max) bits.splice(i, 1);
      }
      for (let i = floats.length - 1; i >= 0; i--) {
        floats[i].life += dt;
        if (floats[i].life > 1.4) floats.splice(i, 1);
      }
      // sprinkler spray
      if (Math.random() < dt * 6) {
        S.tiles.forEach((t, i) => {
          if (t.decor !== 'sprinkler' && t.decor !== 'fountain') return;
          const c = i % COLS;
          const r = Math.floor(i / COLS);
          const a = time * 3 + i;
          const reach = t.decor === 'fountain' ? 0.6 : 0.9;
          bits.push({ x: c + 0.5, y: r + 0.5, vx: Math.cos(a) * reach * 2, vy: Math.sin(a) * reach - 1.2, life: 0, max: 0.6, r: 1.4, color: '#a8dcff', kind: 'dot' });
        });
      }
      // wind chimes
      chimeT -= dt;
      if (chimeT <= 0) {
        chimeT = rand(3, 8);
        if (S.tiles.some((t) => t.decor === 'chime')) play('chime');
      }
      updateCritters(dt, night);
      if (hoverT > 0) hoverT -= dt * 0.2;
      if (toastT > 0) {
        toastT -= dt;
        if (toastT <= 0) toastEl.hidden = true;
      }
      saveT += dt;
      if (saveT > 5) {
        saveT = 0;
        save();
      }
      draw();
      drawFriends(dt);
      raf = requestAnimationFrame(frame);
    };

    resize();
    updatePetals(false);
    setTool('seed');
    trayOpen = false;
    buildTray();
    showInfo('');
    raf = requestAnimationFrame(frame);

    return () => {
      stopped = true;
      save();
      friends.close();
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onKey);
      removeEventListener('resize', resize);
      stopAudio();
      root.innerHTML = '';
    };
  },
};
export default game;

function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
