// Catch it! (Tim's handwritten page): 7 cities joined by fields and caves. Pets wander the fields
// and caves; touch one to try to catch it. Battle village people with a team of up to 5 pets.
// Original code, pets, places and people.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import {
  AREAS, MAX_SAME, movesFor, RARITY_NAME, rng, SHOP, SPECIES, STARTERS, TYPES, VILLAGER_BEATEN, VILLAGER_HELLO, WILD, wildTable, xpToNext,
} from './data';
import { nameTag, together } from '../../net/together';
import { drawBlocky, lookOf, stride } from '../../hub/blocky';
import { onBoost } from '../../hub/boosts';
import { drawCreature, drawPerson, portrait, type PersonLook } from './art';
import { closeAudio, isMuted, setMuted, sfx } from './audio';
import { maxHp, runBattle, type Bag, type Pet } from './battle';
import { canSpawn, get, getArea, isSolid, T, type Area, type Npc } from './world';

const GAME_ID = 'catch-it';
const SAVE_KEY = 'catch-it-save-v1';

interface Save {
  v: 1;
  area: number;
  x: number;
  y: number;
  dir: number;
  coins: number;
  bag: Bag;
  pets: Pet[];
  team: number[];
  beaten: string[];
  seen: number[];
  caught: number[];
  nextU: number;
  lastCity: number;
  wins: number;
}
interface Wild { sp: number; lv: number; x: number; y: number; fx: number; fy: number; tx: number; ty: number; prog: number; timer: number; face: number }

const DIRS: [number, number][] = [[0, 1], [-1, 0], [1, 0], [0, -1]]; // down left right up
const PLAYER_LOOK: PersonLook = { skin: '#f2c7a5', hair: '#5a3a1e', shirt: '#e53935', pants: '#283593', hat: '#e53935' };

function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function loadSave(): Save | null {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') as Save | null;
    if (s && s.v === 1 && Array.isArray(s.pets) && s.pets.length) return s;
  } catch { /* bad save */ }
  return null;
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Catch it!';
    root.innerHTML = `<div class="ci">
      <canvas class="ci-cv"></canvas>
      <div class="ci-hud" hidden>
        <div class="ci-place"></div>
        <div class="ci-stats"></div>
        <div class="ci-btns"><button data-a="pets" title="Pets (P)">🐾<span>Pets</span></button><button data-a="bag" title="Bag (B)">🎒<span>Bag</span></button><button data-a="menu" title="Menu (Esc)">☰</button></div>
      </div>
      <div class="ci-toast" hidden></div>
      <div class="ci-talk" hidden><b></b><p></p><i>▼</i></div>
      <div class="ci-pad" hidden>
        <button data-d="3" class="u">▲</button><button data-d="1" class="l">◀</button><button data-d="2" class="r">▶</button><button data-d="0" class="d">▼</button>
      </div>
      <button class="ci-abtn" hidden>A</button>
      <div class="ci-fade"></div>
      <div class="ci-over" hidden></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.ci')!;
    const cv = el.querySelector<HTMLCanvasElement>('.ci-cv')!;
    const ctx = cv.getContext('2d')!;
    const hud = el.querySelector<HTMLDivElement>('.ci-hud')!;
    const talkBox = el.querySelector<HTMLDivElement>('.ci-talk')!;
    const over = el.querySelector<HTMLDivElement>('.ci-over')!;
    const toastEl = el.querySelector<HTMLDivElement>('.ci-toast')!;
    const fadeEl = el.querySelector<HTMLDivElement>('.ci-fade')!;
    const pad = el.querySelector<HTMLDivElement>('.ci-pad')!;
    const aBtn = el.querySelector<HTMLButtonElement>('.ci-abtn')!;
    const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

    let S: Save = loadSave() ?? freshSave();
    let mode: 'title' | 'walk' | 'talk' | 'menu' | 'battle' | 'fade' = 'title';
    let area: Area = getArea(S.area);
    const player = { x: S.x, y: S.y, fx: S.x, fy: S.y, tx: S.x, ty: S.y, prog: 1, dir: S.dir, step: 0 };
    let wilds: Wild[] = [];
    let spawnTimer = 0;
    let immune = 0;
    let bumpCd = 0;
    let t = 0;
    let last = performance.now();
    let raf = 0;
    let dead = false;
    let ts = 40; // tile size in px
    let layer: HTMLCanvasElement | null = null;
    let layerKey = '';
    let saveTimer = 0;
    let stopBattle: (() => void) | null = null;
    const held: number[] = [];
    let running = false;

    function freshSave(): Save {
      return {
        v: 1, area: 0, x: 16, y: 14, dir: 3, coins: 150, bag: { balls: 10, mega: 1, potions: 3, supers: 0 },
        pets: [], team: [], beaten: [], seen: [], caught: [], nextU: 1, lastCity: 0, wins: 0,
      };
    }
    const save = () => {
      S.area = area.idx;
      S.x = player.x;
      S.y = player.y;
      S.dir = player.dir;
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch { /* full */ }
    };
    const teamPets = () => S.team.map((u) => S.pets.find((p) => p.u === u)).filter((p): p is Pet => !!p);
    const countOf = (sp: number) => S.pets.reduce((n, p) => n + (p.s === sp ? 1 : 0), 0);
    const badges = () => AREAS.reduce((n, a, i) => n + (a.kind === 'city' && S.beaten.includes(`${i}:20`) ? 1 : 0), 0);
    const captainBeaten = (cityIdx: number) => S.beaten.includes(`${cityIdx}:20`);

    // ---------- sizing ----------
    function resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.max(1, Math.floor(el.clientWidth * dpr));
      cv.height = Math.max(1, Math.floor(el.clientHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ts = Math.round(Math.max(30, Math.min(60, Math.min(el.clientWidth / 13, el.clientHeight / 9))));
    }
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    // ---------- HUD ----------
    onBoost('cash', () => { if (mode !== 'walk') return false; S.coins += 150; updateHud(); });
    function updateHud() {
      el.querySelector('.ci-place')!.textContent = area.def.name;
      el.querySelector('.ci-stats')!.innerHTML = `<span>🪙 ${S.coins}</span><span>🔴 ${S.bag.balls}</span><span>🔵 ${S.bag.mega}</span><span>🏅 ${badges()}/7</span><span>📖 ${S.caught.length}/${SPECIES.length}</span>`;
    }
    let toastT = 0;
    function toast(text: string) {
      toastEl.textContent = text;
      toastEl.hidden = false;
      clearTimeout(toastT);
      toastT = window.setTimeout(() => (toastEl.hidden = true), 2400);
    }

    // ---------- talking ----------
    let talkQueue: string[] = [];
    let talkThen: (() => void) | null = null;
    function talk(name: string, lines: string[], then?: () => void) {
      mode = 'talk';
      talkQueue = [...lines];
      talkThen = then ?? null;
      talkBox.querySelector('b')!.textContent = name;
      talkBox.hidden = false;
      nextLine();
    }
    function nextLine() {
      const line = talkQueue.shift();
      if (line === undefined) {
        talkBox.hidden = true;
        mode = 'walk';
        bumpCd = 0.5;
        const th = talkThen;
        talkThen = null;
        th?.();
        return;
      }
      talkBox.querySelector('p')!.textContent = line;
    }
    talkBox.addEventListener('click', () => { if (mode === 'talk') { sfx('select'); nextLine(); } });

    // ---------- fade + area change ----------
    function fadeTo(fn: () => void) {
      mode = 'fade';
      fadeEl.classList.add('on');
      setTimeout(() => {
        if (dead) return;
        fn();
        fadeEl.classList.remove('on');
        setTimeout(() => { if (!dead && mode === 'fade') mode = 'walk'; }, 250);
      }, 300);
    }
    function enterArea(idx: number, from: 'west' | 'east' | 'clinic') {
      area = getArea(idx);
      let pos: [number, number];
      if (from === 'west') pos = area.west!;
      else if (from === 'east') pos = area.east!;
      else {
        const c = area.buildings.find((b) => b.kind === 'clinic')!;
        pos = [c.door[0], c.door[1] + 1];
      }
      player.x = player.tx = pos[0];
      player.y = player.ty = pos[1];
      player.fx = pos[0];
      player.fy = pos[1];
      player.prog = 1;
      if (area.def.kind === 'city') S.lastCity = idx;
      wilds = [];
      if (area.def.wild >= 0) for (let i = 0; i < 8; i++) spawnWild();
      immune = 1;
      layer = null;
      updateHud();
      save();
      toast(area.def.name);
    }

    // ---------- wild pets ----------
    function spawnWild() {
      const w = area.def.wild;
      if (w < 0) return;
      const table = wildTable(w);
      let tot = table.reduce((n, e) => n + e.weight, 0);
      let r = Math.random() * tot;
      let sp = table[0].sp;
      for (const e of table) if ((r -= e.weight) <= 0) { sp = e.sp; break; }
      tot = 0;
      for (let tries = 0; tries < 40; tries++) {
        const x = 1 + Math.floor(Math.random() * (area.w - 2));
        const y = 1 + Math.floor(Math.random() * (area.h - 2));
        if (!canSpawn(area, x, y) || Math.hypot(x - player.x, y - player.y) < 6 || occupied(x, y)) continue;
        const legend = SPECIES[sp].rarity === 'legend';
        const [lo, hi] = legend ? [45, 50] : area.def.lv;
        const lv = caveLv(lo + Math.floor(Math.random() * (hi - lo + 1)));
        wilds.push({ sp, lv, x, y, fx: x, fy: y, tx: x, ty: y, prog: 1, timer: 0.5 + Math.random() * 2, face: Math.random() < 0.5 ? 1 : -1 });
        return;
      }
    }
    /** A cave is the only way to the next city, so nothing in it is far stronger than your best pet. */
    function caveLv(lv: number) {
      return area.def.kind === 'cave' ? Math.min(lv, Math.max(3, ...teamPets().map((p) => p.l)) + 1) : lv;
    }
    const npcAt = (x: number, y: number) => area.npcs.find((n) => n.x === x && n.y === y);
    const occupied = (x: number, y: number) => !!npcAt(x, y) || wilds.some((w) => (w.x === x && w.y === y) || (w.tx === x && w.ty === y));

    function updateWilds(dt: number) {
      if (area.def.wild < 0) return;
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = 2.5;
        if (wilds.length < 11) spawnWild();
      }
      for (const w of wilds) {
        if (w.prog < 1) {
          w.prog = Math.min(1, w.prog + dt * 2.5);
          w.fx = w.x + (w.tx - w.x) * w.prog;
          w.fy = w.y + (w.ty - w.y) * w.prog;
          if (w.prog >= 1) { w.x = w.tx; w.y = w.ty; }
          continue;
        }
        w.timer -= dt;
        if (w.timer > 0) continue;
        w.timer = 0.6 + Math.random() * 1.8;
        const [dx, dy] = DIRS[Math.floor(Math.random() * 4)];
        const nx = w.x + dx, ny = w.y + dy;
        if (!canSpawn(area, nx, ny) || occupied(nx, ny)) continue;
        if (dx) w.face = dx;
        w.tx = nx;
        w.ty = ny;
        w.prog = 0;
      }
      if (immune > 0 || mode !== 'walk') return;
      const hit = wilds.find((w) => Math.abs(w.fx - player.fx) < 0.7 && Math.abs(w.fy - player.fy) < 0.7);
      if (hit) startWild(hit);
    }

    // ---------- battles ----------
    function battleBg() {
      const k = area.def.kind;
      return { sky: k === 'cave' ? area.def.palette.tree2 : '#9fdcff', ground: area.def.palette.ground2 };
    }
    function startWild(w: Wild) {
      wilds.splice(wilds.indexOf(w), 1);
      if (!S.seen.includes(w.sp)) S.seen.push(w.sp);
      const team = teamPets();
      sfx('encounter');
      const foe: Pet = { u: 0, s: w.sp, l: w.lv, x: 0, h: 0 };
      foe.h = maxHp(foe);
      if (!team.some((p) => p.h > 0)) {
        // no pet can fight: you can still try a ball, like Tim's page says (touch it, catch it)
        quickCatch(foe);
        return;
      }
      battle([foe], true);
    }
    function quickCatch(foe: Pet) {
      const sp = SPECIES[foe.s];
      if (!S.bag.balls && !S.bag.mega) {
        talk('', [`A wild ${sp.name}! Your pets are too tired to battle and you have no balls. It ran off.`, 'Heal your pets at a clinic (the red roof) and buy balls at the shop.']);
        immune = 2;
        return;
      }
      battle([foe], true);
    }

    function trainerTeam(n: Npc): Pet[] {
      const r = rng(hashStr(n.id) + 77);
      const ci = area.def.kind === 'city' ? area.def.index : -1;
      let maxW: number;
      if (ci >= 0) maxW = Math.max(0, Math.min(WILD.length - 2, 2 * ci));
      else maxW = Math.min(WILD.length - 1, area.def.wild);
      const pool = SPECIES.filter((s) => s.rarity !== 'legend' && s.rarity !== 'starter' && s.homes.some((h) => h <= maxW) && (n.role === 'captain' || s.rarity !== 'rare' || ci > 2));
      const out: Pet[] = [];
      const size = Math.max(1, n.size);
      for (let i = 0; i < size; i++) {
        let sp = pool[Math.floor(r() * pool.length)];
        if (n.role === 'captain' && i === size - 1) {
          const strong = pool.filter((s) => s.rarity === 'rare' || s.rarity === 'uncommon');
          if (strong.length) sp = strong[Math.floor(r() * strong.length)];
        }
        const [lo, hi] = n.lv;
        const lv = n.role === 'captain' ? Math.round(lo + ((hi - lo) * i) / Math.max(1, size - 1)) : lo + Math.floor(r() * (hi - lo + 1));
        const p: Pet = { u: 0, s: sp.id, l: Math.max(2, n.role === 'battler' ? caveLv(lv) : lv), x: 0, h: 0 };
        p.h = maxHp(p);
        out.push(p);
      }
      return out;
    }

    function battle(foes: Pet[], wild: boolean, npc?: Npc) {
      mode = 'battle';
      hud.hidden = true;
      pad.hidden = true;
      aBtn.hidden = true;
      held.length = 0;
      for (const f of foes) if (!S.seen.includes(f.s)) S.seen.push(f.s);
      const b = runBattle({
        root: el,
        team: teamPets(),
        foes,
        bag: S.bag,
        wild,
        trainer: npc ? { name: npc.name, look: npc.look } : undefined,
        bg: battleBg(),
        countOf,
        onCatch: (p) => {
          const pet: Pet = { u: S.nextU++, s: p.s, l: p.l, x: 0, h: Math.max(1, p.h) };
          S.pets.push(pet);
          if (!S.caught.includes(p.s)) S.caught.push(p.s);
          friends.send('caught', { s: p.s });
          if (S.team.length < 5) S.team.push(pet.u);
          recordStat(GAME_ID, 'Pets caught');
          recordBest(GAME_ID, 'Different pets', S.caught.length);
        },
        onLevel: (p) => recordBest(GAME_ID, 'Highest level', p.l),
      });
      stopBattle = b.stop;
      void b.done.then((res) => {
        stopBattle = null;
        if (dead) return;
        hud.hidden = false;
        pad.hidden = !touch;
        aBtn.hidden = !touch;
        mode = 'walk';
        immune = 1.5;
        if (res === 'caught') {
          const p = S.pets[S.pets.length - 1];
          const inTeam = S.team.includes(p.u);
          toast(inTeam ? `${SPECIES[p.s].name} joined your team!` : `${SPECIES[p.s].name} went to your pets (team is full).`);
        } else if (res === 'win' && wild) {
          const c = Math.max(2, foes[0].l * 2);
          S.coins += c;
          toast(`+${c} coins`);
        } else if (res === 'win' && npc) {
          const reward = Math.round(foes.reduce((n, f) => n + f.l, 0) * (npc.role === 'captain' ? 22 : 10));
          S.coins += reward;
          S.wins++;
          S.beaten.push(npc.id);
          recordStat(GAME_ID, 'Battles won');
          sfx('coin');
          const lines = [`${npc.role === 'captain' ? 'You beat me! You earned the badge of ' + area.def.name + '!' : VILLAGER_BEATEN[hashStr(npc.id) % VILLAGER_BEATEN.length]}`, `You got ${reward} coins!`];
          if (npc.role === 'captain') {
            sfx('win');
            recordBest(GAME_ID, 'Badges', badges());
            lines.push(area.def.index === 6 ? 'You beat all 7 Captains! You are the Catch it! Champion! The gate to Starfall Meadow is open, where the rarest pets live.' : 'The Gate Guard will let you through to the next town now.');
          }
          talk(npc.name, lines);
        } else if (res === 'lose') {
          blackout();
        }
        updateHud();
        save();
      });
    }

    function blackout() {
      const lost = Math.floor(S.coins * 0.1);
      S.coins -= lost;
      fadeTo(() => {
        for (const p of S.pets) p.h = maxHp(p);
        enterArea(S.lastCity, 'clinic');
        player.dir = 0;
        talk('Nurse', [`All your pets were knocked out, so you hurried back to the clinic${lost ? ` (and dropped ${lost} coins)` : ''}.`, 'Your pets are all better now!']);
      });
    }

    // ---------- interacting ----------
    function interact(x: number, y: number) {
      const n = npcAt(x, y);
      if (n) {
        n.dir = player.dir === 0 ? 3 : player.dir === 3 ? 0 : player.dir === 1 ? 2 : 1;
        talkTo(n);
        return true;
      }
      const tile = get(area, x, y);
      if (tile === T.door) {
        const b = area.buildings.find((q) => q.door[0] === x && q.door[1] === y);
        sfx('door');
        if (b?.kind === 'clinic') {
          for (const p of S.pets) p.h = maxHp(p);
          S.lastCity = area.idx;
          sfx('heal');
          talk('Nurse', ['Welcome to the Pet Clinic!', 'All your pets are healed. Come back any time!']);
          save();
        } else if (b?.kind === 'shop') openShop();
        else talk('', [['Nobody is home.', 'You hear a pet snoring inside.', 'The door is locked.', 'Someone inside yells: "Good luck catching!"'][(x + y) % 4]]);
        return true;
      }
      if (tile === T.sign) {
        const s = area.signs.find((q) => q.x === x && q.y === y);
        if (s) talk('Sign', [s.text]);
        return true;
      }
      return false;
    }
    function talkTo(n: Npc) {
      if (n.role === 'elder') {
        talk(n.name, [
          'Welcome to Maplebrook, the first of 7 cities!',
          'Pets live in the fields and caves. Walk into one to try to catch it with a Catch Ball.',
          'Tired pets are easier to catch, so battle them a bit first.',
          'You can have up to 100 of the same pet, and there are 114 different ones!',
          'Put 5 pets on your team in 🐾 Pets. The front one fights first, and when it gets knocked out the next one comes in.',
          'Pets level up slowly, so keep battling. Beat each city’s Captain to get through the gate. Good luck!',
        ]);
        return;
      }
      if (n.role === 'guard') {
        if (captainBeaten(area.idx)) talk(n.name, [`Go ahead! ${AREAS[area.idx + 1].name} is east of here.`]);
        else talk(n.name, [`Sorry, you need ${area.def.name}’s badge to go on.`, `Beat ${area.npcs.find((q) => q.role === 'captain')!.name} in the town square first!`]);
        return;
      }
      if (S.beaten.includes(n.id)) {
        talk(n.name, [n.role === 'captain' ? 'You already have my badge. Keep going east!' : VILLAGER_BEATEN[hashStr(n.id) % VILLAGER_BEATEN.length]]);
        return;
      }
      if (!teamPets().some((p) => p.h > 0)) {
        talk(n.name, ['Your pets look too tired to battle. Go heal them at the clinic!']);
        return;
      }
      const hello = n.role === 'captain' ? [`I'm ${n.name}, the strongest in ${area.def.name}.`, 'Beat me and you get my badge!'] : [VILLAGER_HELLO[hashStr(n.id) % VILLAGER_HELLO.length]];
      talk(n.name, hello, () => battle(trainerTeam(n), false, n));
    }

    // ---------- moving ----------
    function tryMove(dir: number) {
      player.dir = dir;
      const [dx, dy] = DIRS[dir];
      const nx = player.x + dx, ny = player.y + dy;
      // leaving the area
      if (nx < 0 || nx >= area.w) {
        const to = area.idx + (nx < 0 ? -1 : 1);
        if (to >= 0 && to < AREAS.length) fadeTo(() => enterArea(to, nx < 0 ? 'east' : 'west'));
        return;
      }
      if (area.def.kind === 'city' && dx > 0 && nx >= area.w - 2 && !captainBeaten(area.idx) && area.east) {
        if (bumpCd <= 0) talkTo(area.npcs.find((q) => q.role === 'guard')!);
        return;
      }
      if (isSolid(get(area, nx, ny)) || npcAt(nx, ny)) {
        if (bumpCd <= 0) {
          bumpCd = 0.35;
          if (!interact(nx, ny)) sfx('bump');
        }
        return;
      }
      player.tx = nx;
      player.ty = ny;
      player.prog = 0;
    }
    function updatePlayer(dt: number) {
      if (player.prog < 1) {
        player.prog = Math.min(1, player.prog + dt * (running ? 8 : 5.2));
        player.step += dt * (running ? 8 : 5.2);
        player.fx = player.x + (player.tx - player.x) * player.prog;
        player.fy = player.y + (player.ty - player.y) * player.prog;
        if (player.prog >= 1) {
          player.x = player.tx;
          player.y = player.ty;
          if (player.x === 0 || player.x === area.w - 1) tryMove(player.x === 0 ? 1 : 2);
        }
        return;
      }
      const d = held[held.length - 1];
      if (d !== undefined && mode === 'walk') tryMove(d);
      else player.step = 0;
    }
    function aPress() {
      if (mode === 'talk') { sfx('select'); nextLine(); return; }
      if (mode !== 'walk' || player.prog < 1) return;
      const [dx, dy] = DIRS[player.dir];
      interact(player.x + dx, player.y + dy);
    }

    // ---------- drawing ----------
    function buildLayer() {
      const key = `${area.idx}:${ts}`;
      if (layer && layerKey === key) return layer;
      const c = document.createElement('canvas');
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = area.w * ts * dpr;
      c.height = area.h * ts * dpr;
      const g = c.getContext('2d')!;
      g.scale(dpr, dpr);
      for (let y = 0; y < area.h; y++) for (let x = 0; x < area.w; x++) drawTile(g, x, y);
      for (const b of area.buildings) drawBuilding(g, b);
      layer = c;
      layerKey = key;
      return c;
    }
    function drawTile(g: CanvasRenderingContext2D, x: number, y: number) {
      const p = area.def.palette;
      const t0 = get(area, x, y);
      const d = area.deco[y * area.w + x];
      const X = x * ts, Y = y * ts;
      const cave = area.def.kind === 'cave';
      g.fillStyle = cave ? p.ground : (x + y) % 2 ? p.ground : p.ground2;
      g.fillRect(X, Y, ts + 1, ts + 1);
      const tuft = () => {
        if (d % 5) return;
        g.strokeStyle = p.ground2;
        g.lineWidth = Math.max(1, ts * 0.04);
        g.beginPath();
        const ox = X + ((d * 7) % ts), oy = Y + ((d * 13) % ts);
        g.moveTo(ox, oy); g.lineTo(ox - ts * 0.06, oy - ts * 0.14);
        g.moveTo(ox, oy); g.lineTo(ox + ts * 0.06, oy - ts * 0.14);
        g.stroke();
      };
      switch (t0) {
        case T.grass: tuft(); break;
        case T.path:
          g.fillStyle = cave ? p.ground2 : '#e6cf96';
          g.fillRect(X, Y, ts + 1, ts + 1);
          if (d % 4 === 0) { g.fillStyle = 'rgba(120,90,50,.25)'; g.beginPath(); g.arc(X + (d % ts), Y + ((d * 3) % ts), ts * 0.05, 0, 7); g.fill(); }
          break;
        case T.plaza:
          g.fillStyle = '#d9d4c7';
          g.fillRect(X, Y, ts + 1, ts + 1);
          g.strokeStyle = '#bfb8a8';
          g.lineWidth = 1;
          g.strokeRect(X + 0.5, Y + 0.5, ts - 1, ts - 1);
          break;
        case T.flowers: {
          tuft();
          const cols = ['#ff6b8a', '#fff', '#ffd23a', '#b48cff'];
          for (let i = 0; i < 3; i++) {
            const fx = X + ts * (0.2 + ((d >> i) % 6) * 0.11), fy = Y + ts * (0.25 + ((d >> (i + 2)) % 5) * 0.13);
            g.fillStyle = cols[(d + i) % 4];
            for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(fx + Math.cos(k * 1.57) * ts * 0.05, fy + Math.sin(k * 1.57) * ts * 0.05, ts * 0.045, 0, 7); g.fill(); }
            g.fillStyle = '#ffb300';
            g.beginPath(); g.arc(fx, fy, ts * 0.03, 0, 7); g.fill();
          }
          break;
        }
        case T.tall:
          g.fillStyle = p.tree2;
          for (let i = 0; i < 4; i++) {
            const bx = X + ts * (0.12 + i * 0.22);
            g.beginPath();
            g.moveTo(bx, Y + ts * 0.95);
            g.quadraticCurveTo(bx + ts * 0.05, Y + ts * 0.4, bx + ts * 0.1, Y + ts * 0.15);
            g.quadraticCurveTo(bx + ts * 0.12, Y + ts * 0.5, bx + ts * 0.18, Y + ts * 0.95);
            g.fill();
          }
          break;
        case T.tree: {
          g.fillStyle = '#7a4f2a';
          g.fillRect(X + ts * 0.42, Y + ts * 0.55, ts * 0.16, ts * 0.4);
          g.fillStyle = p.tree;
          g.beginPath(); g.arc(X + ts * 0.5, Y + ts * 0.45, ts * 0.42, 0, 7); g.fill();
          g.fillStyle = p.tree2;
          g.beginPath(); g.arc(X + ts * 0.4, Y + ts * 0.35, ts * 0.22, 0, 7); g.fill();
          if (area.def.palette.ground === '#e9f2f7' || area.def.palette.ground === '#eef5f9') { g.fillStyle = '#fff'; g.beginPath(); g.arc(X + ts * 0.5, Y + ts * 0.18, ts * 0.18, Math.PI, 0); g.fill(); }
          break;
        }
        case T.water: {
          g.fillStyle = cave ? '#2f6f8f' : '#4aa8e8';
          g.fillRect(X, Y, ts + 1, ts + 1);
          g.strokeStyle = 'rgba(255,255,255,.5)';
          g.lineWidth = Math.max(1, ts * 0.04);
          g.beginPath();
          const wy = Y + ts * (0.3 + (d % 3) * 0.2);
          g.moveTo(X + ts * 0.15, wy);
          g.quadraticCurveTo(X + ts * 0.3, wy - ts * 0.08, X + ts * 0.45, wy);
          g.stroke();
          break;
        }
        case T.fence:
          tuft();
          g.fillStyle = '#c99a62';
          g.fillRect(X, Y + ts * 0.4, ts + 1, ts * 0.12);
          g.fillRect(X, Y + ts * 0.65, ts + 1, ts * 0.12);
          g.fillStyle = '#a87a45';
          g.fillRect(X + ts * 0.4, Y + ts * 0.25, ts * 0.18, ts * 0.65);
          break;
        case T.sign:
          tuft();
          g.fillStyle = '#7a4f2a';
          g.fillRect(X + ts * 0.45, Y + ts * 0.5, ts * 0.1, ts * 0.45);
          g.fillStyle = '#c99a62';
          g.fillRect(X + ts * 0.15, Y + ts * 0.2, ts * 0.7, ts * 0.38);
          g.strokeStyle = '#6a4220';
          g.lineWidth = Math.max(1, ts * 0.04);
          g.strokeRect(X + ts * 0.15, Y + ts * 0.2, ts * 0.7, ts * 0.38);
          break;
        case T.floor:
          if (d % 6 === 0) { g.fillStyle = p.ground2; g.beginPath(); g.arc(X + (d % ts), Y + ((d * 5) % ts), ts * 0.07, 0, 7); g.fill(); }
          break;
        case T.rock: {
          g.fillStyle = p.tree;
          g.fillRect(X, Y, ts + 1, ts + 1);
          const below = get(area, x, y + 1);
          if (below !== T.rock) { g.fillStyle = p.tree2; g.fillRect(X, Y + ts * 0.6, ts + 1, ts * 0.4); }
          if (d % 7 === 0) { g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(X + ts * 0.2, Y + ts * 0.2, ts * 0.3, ts * 0.15); }
          break;
        }
        case T.boulder:
          g.fillStyle = 'rgba(0,0,0,.2)';
          g.beginPath(); g.ellipse(X + ts * 0.5, Y + ts * 0.85, ts * 0.38, ts * 0.1, 0, 0, 7); g.fill();
          g.fillStyle = '#8e8e8e';
          g.beginPath(); g.ellipse(X + ts * 0.5, Y + ts * 0.55, ts * 0.38, ts * 0.32, 0, 0, 7); g.fill();
          g.fillStyle = '#b0b0b0';
          g.beginPath(); g.ellipse(X + ts * 0.4, Y + ts * 0.45, ts * 0.14, ts * 0.1, 0, 0, 7); g.fill();
          break;
        case T.crystal:
          g.fillStyle = p.accent;
          for (const [ox, h, w] of [[0.35, 0.6, 0.14], [0.55, 0.75, 0.16], [0.7, 0.45, 0.12]]) {
            g.beginPath();
            g.moveTo(X + ts * (ox - w), Y + ts * 0.9);
            g.lineTo(X + ts * ox, Y + ts * (0.9 - h));
            g.lineTo(X + ts * (ox + w), Y + ts * 0.9);
            g.fill();
          }
          g.fillStyle = 'rgba(255,255,255,.5)';
          g.fillRect(X + ts * 0.53, Y + ts * 0.3, ts * 0.04, ts * 0.4);
          break;
      }
    }
    function drawBuilding(g: CanvasRenderingContext2D, b: Area['buildings'][number]) {
      const X = b.x * ts, Y = b.y * ts, W = b.w * ts, H = b.h * ts;
      const roofH = Math.ceil(b.h / 2) * ts;
      g.fillStyle = 'rgba(0,0,0,.18)';
      g.fillRect(X + ts * 0.15, Y + ts * 0.3, W, H);
      g.fillStyle = b.kind === 'house' ? '#f3e6cf' : '#fafafa';
      g.fillRect(X, Y + roofH - ts * 0.1, W, H - roofH + ts * 0.1);
      g.strokeStyle = '#4a3a30';
      g.lineWidth = Math.max(1, ts * 0.05);
      g.strokeRect(X, Y + roofH - ts * 0.1, W, H - roofH + ts * 0.1);
      g.fillStyle = b.roof;
      g.beginPath();
      g.moveTo(X - ts * 0.2, Y + roofH);
      g.lineTo(X + ts * 0.3, Y);
      g.lineTo(X + W - ts * 0.3, Y);
      g.lineTo(X + W + ts * 0.2, Y + roofH);
      g.closePath();
      g.fill();
      g.stroke();
      g.strokeStyle = 'rgba(0,0,0,.15)';
      for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(X, Y + (roofH * i) / 4); g.lineTo(X + W, Y + (roofH * i) / 4); g.stroke(); }
      // windows
      g.fillStyle = '#9fdcff';
      g.strokeStyle = '#4a3a30';
      for (let wx = 0; wx < b.w; wx++) {
        if (wx === Math.floor(b.w / 2)) continue;
        if (wx % 2 === 0 && b.w > 4) continue;
        g.fillRect(X + wx * ts + ts * 0.25, Y + roofH + ts * 0.15, ts * 0.5, ts * 0.45);
        g.strokeRect(X + wx * ts + ts * 0.25, Y + roofH + ts * 0.15, ts * 0.5, ts * 0.45);
      }
      const [dx, dy] = b.door;
      g.fillStyle = b.kind === 'house' ? '#8b5a3c' : '#6a4a3a';
      g.fillRect(dx * ts + ts * 0.18, dy * ts + ts * 0.1, ts * 0.64, ts * 0.9);
      g.fillStyle = '#ffd23a';
      g.beginPath(); g.arc(dx * ts + ts * 0.7, dy * ts + ts * 0.55, ts * 0.05, 0, 7); g.fill();
      if (b.kind !== 'house') {
        const cx = X + W / 2, cy = Y + roofH * 0.5;
        g.fillStyle = '#fff';
        g.beginPath(); g.roundRect(cx - ts * 1.1, cy - ts * 0.35, ts * 2.2, ts * 0.7, ts * 0.15); g.fill(); g.stroke();
        g.fillStyle = b.kind === 'clinic' ? '#e0533d' : '#3d7be0';
        g.font = `900 ${ts * 0.42}px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(b.kind === 'clinic' ? '✚ CLINIC' : 'SHOP', cx, cy + ts * 0.02);
      }
    }

    function draw() {
      const W = el.clientWidth, H = el.clientHeight;
      ctx.fillStyle = area.def.kind === 'cave' ? '#15111a' : area.def.palette.tree;
      ctx.fillRect(0, 0, W, H);
      if (mode === 'title') return;
      const L = buildLayer();
      const mw = area.w * ts, mh = area.h * ts;
      let cx = (player.fx + 0.5) * ts - W / 2;
      let cy = (player.fy + 0.5) * ts - H / 2;
      cx = mw <= W ? (mw - W) / 2 : Math.max(0, Math.min(mw - W, cx));
      cy = mh <= H ? (mh - H) / 2 : Math.max(0, Math.min(mh - H, cy));
      cx = Math.round(cx);
      cy = Math.round(cy);
      ctx.drawImage(L, -cx, -cy, mw, mh);
      // exit labels
      ctx.font = `800 ${Math.max(11, ts * 0.3)}px system-ui, sans-serif`;
      ctx.textBaseline = 'middle';
      for (const [pos, to, side] of [[area.west, area.idx - 1, -1], [area.east, area.idx + 1, 1]] as const) {
        if (!pos || to < 0 || to >= AREAS.length) continue;
        const label = side < 0 ? `◀ ${AREAS[to].name}` : `${AREAS[to].name} ▶`;
        const lx = (side < 0 ? 0.2 : area.w - 0.2) * ts - cx;
        const ly = (pos[1] - 1.6) * ts - cy;
        ctx.textAlign = side < 0 ? 'left' : 'right';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,0,0,.6)';
        ctx.strokeText(label, lx, ly);
        ctx.fillStyle = '#fff';
        ctx.fillText(label, lx, ly);
      }
      // things, back to front
      type D = { y: number; f: () => void };
      const list: D[] = [];
      for (const n of area.npcs) {
        list.push({
          y: n.y,
          f: () => {
            const x = (n.x + 0.5) * ts - cx, y = (n.y + 0.95) * ts - cy;
            drawPerson(ctx, n.look, x, y, ts * 0.95, n.dir, 0);
            if ((n.role === 'battler' || n.role === 'captain') && !S.beaten.includes(n.id)) {
              ctx.font = `900 ${ts * 0.35}px system-ui, sans-serif`;
              ctx.textAlign = 'center';
              ctx.fillStyle = n.role === 'captain' ? '#ffcc33' : '#fff';
              ctx.strokeStyle = '#2b2233';
              ctx.lineWidth = 3;
              const by = y - ts * 1.15 + Math.sin(t * 4) * 2;
              ctx.strokeText(n.role === 'captain' ? '★' : '!', x, by);
              ctx.fillText(n.role === 'captain' ? '★' : '!', x, by);
            }
          },
        });
      }
      for (const w of wilds) {
        list.push({
          y: w.fy,
          f: () => {
            const x = (w.fx + 0.5) * ts - cx, y = (w.fy + 0.92) * ts - cy;
            const hop = w.prog < 1 ? Math.sin(w.prog * Math.PI) * ts * 0.12 : 0;
            drawCreature(ctx, w.sp, x, y - hop, ts * 0.85, t, w.face);
            const r = SPECIES[w.sp].rarity;
            if (r === 'rare' || r === 'legend' || r === 'starter') {
              ctx.fillStyle = r === 'legend' ? '#ffe066' : '#fff';
              const a = t * 3 + w.sp;
              ctx.globalAlpha = 0.6 + Math.sin(a * 2) * 0.4;
              ctx.beginPath();
              ctx.arc(x + Math.cos(a) * ts * 0.4, y - ts * 0.5 + Math.sin(a) * ts * 0.25, ts * 0.05, 0, 7);
              ctx.fill();
              ctx.globalAlpha = 1;
            }
          },
        });
      }
      for (const o of friends.others()) {
        const v = o.view;
        if (!v || v.a !== area.idx) continue;
        list.push({ y: v.y, f: () => {
          const x = (v.x + 0.5) * ts - cx, y = (v.y + 0.95) * ts - cy;
          drawBlocky(ctx, x, y, ts * 1.03, lookOf(o.char), { look: v.dir === 1 ? -1 : v.dir === 2 ? 1 : 0, back: v.dir === 3, walk: stride(t * 11, !!v.mov, v.dir === 1 ? -1 : v.dir === 2 ? 1 : 0) });
          nameTag(ctx, o, x, y - ts * 1.15, Math.max(11, ts * 0.27));
          if (v.fight) { ctx.font = `${ts * 0.4}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('⚔️', x, y - ts * 1.45); }
        } });
      }
      list.push({
        y: player.fy,
        f: () => drawPerson(ctx, PLAYER_LOOK, (player.fx + 0.5) * ts - cx, (player.fy + 0.95) * ts - cy, ts * 0.95, player.dir, player.prog < 1 ? player.step : 0),
      });
      list.sort((a, b) => a.y - b.y).forEach((d) => d.f());
      // trees in front of things are drawn on the layer already; caves get dark around you
      if (area.def.kind === 'cave') {
        const px = (player.fx + 0.5) * ts - cx, py = (player.fy + 0.5) * ts - cy;
        const g = ctx.createRadialGradient(px, py, ts * 2, px, py, ts * 7);
        g.addColorStop(0, 'rgba(10,6,20,0)');
        g.addColorStop(1, 'rgba(10,6,20,.62)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
    }

    // friends walk the same roads and catch their own pets
    interface Seen { x: number; y: number; a: number; dir: number; mov: boolean; fight: boolean }
    const friends = together<Seen>(el, {
      game: 'catch-it', unit: ' pets', onChange: () => { if (mode !== 'title') friends.playing(true); },
      mix: (a, b, f) => (a.a === b.a ? { ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f } : b),
    });
    friends.listen<{ s?: number }>('caught', (from, d) => {
      const sp = SPECIES[Number(d?.s)];
      if (mode === 'title' || !sp) return;
      S.bag.balls++;
      if (mode !== 'battle') updateHud();
      friends.say(`${from.name} caught ${sp.name}! You get a Catch Ball.`);
    });
    let friendsOn = false;
    function withFriends() {
      const on = mode !== 'title';
      if (on !== friendsOn) { friendsOn = on; friends.playing(on); }
      if (!on) return;
      friends.score(S.caught.length);
      friends.share({ x: +player.fx.toFixed(2), y: +player.fy.toFixed(2), a: area.idx, dir: player.dir, mov: player.prog < 1, fight: mode === 'battle' });
    }

    function frame(now: number) {
      if (dead) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      withFriends();
      if (mode === 'walk' || mode === 'talk' || mode === 'fade') {
        if (mode === 'walk') updatePlayer(dt);
        updateWilds(dt);
        immune = Math.max(0, immune - dt);
        bumpCd = Math.max(0, bumpCd - dt);
        saveTimer += dt;
        if (saveTimer > 15) { saveTimer = 0; save(); }
      }
      if (mode !== 'battle') draw();
      raf = requestAnimationFrame(frame);
    }

    // ---------- menus ----------
    function openOver(html: string, cls = '') {
      mode = 'menu';
      held.length = 0;
      over.className = `ci-over ${cls}`;
      over.innerHTML = `<div class="ci-panel">${html}</div>`;
      over.hidden = false;
      return over.querySelector<HTMLDivElement>('.ci-panel')!;
    }
    function closeOver() {
      over.hidden = true;
      over.innerHTML = '';
      if (mode === 'menu') mode = 'walk';
      updateHud();
    }
    over.addEventListener('click', (e) => {
      if (e.target === over && mode === 'menu') closeOver();
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-close]');
      if (a) { sfx('select'); closeOver(); }
    });

    const hpBar = (p: Pet) => {
      const f = Math.max(0, p.h / maxHp(p));
      return `<div class="ci-mini-bar"><i style="width:${f * 100}%;background:${f > 0.5 ? '#43c35a' : f > 0.2 ? '#f4c430' : '#e64a3c'}"></i></div>`;
    };
    const xpBar = (p: Pet) => `<div class="ci-mini-bar xp"><i style="width:${Math.min(100, (p.x / xpToNext(p.l)) * 100)}%"></i></div>`;
    const typeTag = (sp: number) => `<span class="ci-type" style="--c:${TYPES[SPECIES[sp].type].color}">${TYPES[SPECIES[sp].type].icon} ${TYPES[SPECIES[sp].type].name}</span>`;

    let petsTab: 'team' | 'all' | 'book' = 'team';
    let petsSpecies = -1;
    function openPets() {
      const panel = openOver('', 'wide');
      const render = () => {
        const team = teamPets();
        panel.innerHTML = `<div class="ci-ph"><h2>🐾 Pets</h2><button data-close>✕</button></div>
          <div class="ci-tabs"><button data-tab="team" class="${petsTab === 'team' ? 'on' : ''}">Team ${team.length}/5</button><button data-tab="all" class="${petsTab === 'all' ? 'on' : ''}">All pets (${S.pets.length})</button><button data-tab="book" class="${petsTab === 'book' ? 'on' : ''}">Pet Book ${S.caught.length}/${SPECIES.length}</button></div>
          <div class="ci-pbody"></div>`;
        const body = panel.querySelector<HTMLDivElement>('.ci-pbody')!;
        if (petsTab === 'team') {
          body.innerHTML = `<p class="ci-note">The front pet fights first. When it gets knocked out, the next one comes in. Add pets from <b>All pets</b>.</p>` +
            team.map((p, i) => `<div class="ci-row" data-u="${p.u}"><span class="ci-num">${i + 1}</span><span class="ci-port" data-sp="${p.s}"></span>
              <div class="ci-info"><b>${SPECIES[p.s].name}</b> <span>Lv ${p.l}</span> ${typeTag(p.s)}<div class="ci-hpline">HP ${p.h}/${maxHp(p)} ${hpBar(p)}</div><div class="ci-hpline">XP ${p.x}/${xpToNext(p.l)} ${xpBar(p)}</div>
              <div class="ci-moveslist">${movesFor(SPECIES[p.s], p.l).map((m) => `<span style="--c:${TYPES[m.type].color}">${m.name}</span>`).join('')}</div></div>
              <div class="ci-rowbtns"><button data-up="${p.u}" ${i === 0 ? 'disabled' : ''}>▲</button><button data-down="${p.u}" ${i === team.length - 1 ? 'disabled' : ''}>▼</button><button data-rm="${p.u}" ${team.length <= 1 ? 'disabled' : ''}>✕</button></div></div>`).join('');
        } else if (petsTab === 'all') {
          if (petsSpecies >= 0) {
            const mine = S.pets.filter((p) => p.s === petsSpecies).sort((a, b) => b.l - a.l);
            body.innerHTML = `<button class="ci-back" data-sp-back>◀ All pets</button><h3>${SPECIES[petsSpecies].name} ×${mine.length}/${MAX_SAME}</h3>` +
              mine.map((p) => {
                const inT = S.team.includes(p.u);
                return `<div class="ci-row small"><span class="ci-port" data-sp="${p.s}"></span><div class="ci-info"><b>Lv ${p.l}</b> <span>HP ${p.h}/${maxHp(p)}</span>${hpBar(p)}</div>
                  <div class="ci-rowbtns">${inT ? '<em>On team</em>' : `<button data-add="${p.u}" ${S.team.length >= 5 ? 'disabled title="Team is full"' : ''}>+ Team</button><button data-free="${p.u}">Let go</button>`}</div></div>`;
              }).join('');
            if (!mine.length) petsSpecies = -1;
          } else {
            const kinds = [...new Set(S.pets.map((p) => p.s))].sort((a, b) => a - b);
            body.innerHTML = `<div class="ci-grid">${kinds.map((s) => `<button class="ci-cell" data-sp-open="${s}"><span class="ci-port" data-sp="${s}"></span><b>${SPECIES[s].name}</b><span>×${countOf(s)}</span></button>`).join('')}</div>`;
          }
        } else {
          body.innerHTML = `<p class="ci-note">${S.caught.length} caught, ${S.seen.length} seen, ${SPECIES.length} in all.</p><div class="ci-grid">` +
            SPECIES.map((sp) => {
              const seen = S.seen.includes(sp.id) || S.caught.includes(sp.id);
              return `<button class="ci-cell ${S.caught.includes(sp.id) ? 'got' : ''}" data-book="${sp.id}"><span class="ci-port" data-sp="${sp.id}" data-sil="${seen ? 0 : 1}"></span><b>${seen ? sp.name : '???'}</b><span>#${sp.id + 1}</span></button>`;
            }).join('') + '</div><div class="ci-bookinfo"></div>';
        }
        body.querySelectorAll<HTMLElement>('.ci-port').forEach((p) => p.appendChild(portrait(Number(p.dataset.sp), 52, p.dataset.sil === '1')));
      };
      render();
      panel.onclick = (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('button');
        if (!b) return;
        const d = b.dataset;
        if (d.tab) { petsTab = d.tab as typeof petsTab; petsSpecies = -1; sfx('select'); render(); return; }
        const swap = (u: number, k: number) => { const i = S.team.indexOf(u); const j = i + k; [S.team[i], S.team[j]] = [S.team[j], S.team[i]]; };
        if (d.up) swap(Number(d.up), -1);
        else if (d.down) swap(Number(d.down), 1);
        else if (d.rm && S.team.length > 1) S.team = S.team.filter((u) => u !== Number(d.rm));
        else if (d.add && S.team.length < 5) S.team.push(Number(d.add));
        else if (d.free) {
          if (b.dataset.sure) { S.pets = S.pets.filter((p) => p.u !== Number(d.free)); toast('Bye bye! It ran back to the wild.'); }
          else { b.dataset.sure = '1'; b.textContent = 'Sure?'; return; }
        } else if (d.spOpen) petsSpecies = Number(d.spOpen);
        else if (d.spBack !== undefined) petsSpecies = -1;
        else if (d.book) {
          const sp = SPECIES[Number(d.book)];
          const info = panel.querySelector<HTMLDivElement>('.ci-bookinfo')!;
          const seen = S.seen.includes(sp.id) || S.caught.includes(sp.id);
          const where = [...new Set(sp.homes.map((h) => AREAS[WILD[h]].name))].join(', ');
          info.innerHTML = seen
            ? `<b>#${sp.id + 1} ${sp.name}</b> ${typeTag(sp.id)} · ${RARITY_NAME[sp.rarity]}<br>Lives in: ${where}<br>You have ${countOf(sp.id)}.`
            : `<b>#${sp.id + 1} ???</b><br>You haven’t seen this pet yet.${sp.rarity === 'legend' ? ' People say it glows…' : ''}`;
          info.scrollIntoView({ block: 'nearest' });
          return;
        } else return;
        sfx('select');
        save();
        render();
      };
    }

    function openShop() {
      const panel = openOver('');
      const render = () => {
        panel.innerHTML = `<div class="ci-ph"><h2>🛒 Shop</h2><button data-close>✕</button></div><p class="ci-note">You have 🪙 <b>${S.coins}</b> coins.</p>` +
          SHOP.map((it) => `<div class="ci-row small"><span class="ci-icon">${it.icon}</span><div class="ci-info"><b>${it.name}</b> <span>🪙 ${it.price}</span><br><small>${it.info} You have ${S.bag[it.id]}.</small></div>
            <div class="ci-rowbtns"><button data-buy="${it.id}" data-n="1" ${S.coins < it.price ? 'disabled' : ''}>Buy 1</button><button data-buy="${it.id}" data-n="10" ${S.coins < it.price * 10 ? 'disabled' : ''}>Buy 10</button></div></div>`).join('');
      };
      render();
      panel.onclick = (e) => {
        const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-buy]');
        if (!b) return;
        const it = SHOP.find((s) => s.id === b.dataset.buy)!;
        const n = Number(b.dataset.n);
        if (S.coins < it.price * n) return;
        S.coins -= it.price * n;
        S.bag[it.id] += n;
        sfx('coin');
        save();
        render();
      };
    }

    function openBag() {
      const panel = openOver('');
      let use: 'potions' | 'supers' | null = null;
      const render = () => {
        const team = teamPets();
        panel.innerHTML = `<div class="ci-ph"><h2>🎒 Bag</h2><button data-close>✕</button></div>
          <div class="ci-bag"><span>🪙 ${S.coins} coins</span><span>🔴 ${S.bag.balls} Catch Balls</span><span>🔵 ${S.bag.mega} Mega Balls</span><span>🏅 ${badges()}/7 badges</span></div>
          <div class="ci-rowbtns wide"><button data-use="potions" ${S.bag.potions ? '' : 'disabled'}>🧃 Use Potion (${S.bag.potions})</button><button data-use="supers" ${S.bag.supers ? '' : 'disabled'}>🧪 Use Super Potion (${S.bag.supers})</button></div>
          ${use ? `<p class="ci-note">Which pet?</p>${team.map((p) => `<button class="ci-row small pick" data-heal="${p.u}" ${p.h >= maxHp(p) ? 'disabled' : ''}><span class="ci-port" data-sp="${p.s}"></span><div class="ci-info"><b>${SPECIES[p.s].name}</b> Lv ${p.l} · HP ${p.h}/${maxHp(p)}${hpBar(p)}</div></button>`).join('')}` : ''}`;
        panel.querySelectorAll<HTMLElement>('.ci-port').forEach((p) => p.appendChild(portrait(Number(p.dataset.sp), 44)));
      };
      render();
      panel.onclick = (e) => {
        const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
        if (!b || b.disabled) return;
        if (b.dataset.use) { use = b.dataset.use as typeof use; sfx('select'); render(); }
        if (b.dataset.heal && use && S.bag[use] > 0) {
          const p = S.pets.find((q) => q.u === Number(b.dataset.heal))!;
          p.h = use === 'supers' ? maxHp(p) : Math.min(maxHp(p), p.h + 30);
          S.bag[use]--;
          sfx('heal');
          if (!S.bag[use]) use = null;
          save();
          render();
        }
      };
    }

    function openMenu() {
      const panel = openOver(`<div class="ci-ph"><h2>Catch it!</h2><button data-close>✕</button></div>
        <div class="ci-menu">
          <button data-m="save">💾 Save</button>
          <button data-m="sound">${isMuted() ? '🔇 Sound off' : '🔊 Sound on'}</button>
          <button data-m="help">❓ How to play</button>
          <button data-m="exit">🏠 Back to games</button>
        </div>
        <div class="ci-help" hidden>
          <p><b>Move:</b> arrow keys or WASD (hold Shift to run). On phones use the arrows.</p>
          <p><b>Talk / use:</b> walk into people, doors and signs, or press Space / E / A.</p>
          <p><b>Catch:</b> walk into a wild pet in a field or cave. Battle it to make it tired, then throw a ball. Up to ${MAX_SAME} of each pet.</p>
          <p><b>Team:</b> P opens Pets. Pick 5 pets in order. The front one fights first.</p>
          <p><b>Cities:</b> heal at the Clinic, buy balls at the Shop, and beat the Captain (★) to get through the gate. 7 cities, 7 badges.</p>
        </div>`);
      panel.onclick = (e) => {
        const m = (e.target as HTMLElement).closest<HTMLElement>('[data-m]')?.dataset.m;
        if (m === 'save') { save(); toast('Saved!'); sfx('coin'); }
        if (m === 'sound') { setMuted(!isMuted()); openMenu(); }
        if (m === 'help') panel.querySelector<HTMLElement>('.ci-help')!.hidden = false;
        if (m === 'exit') { save(); onExit(); }
      };
    }

    hud.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
      if (mode !== 'walk') return;
      sfx('select');
      if (a === 'pets') openPets();
      if (a === 'bag') openBag();
      if (a === 'menu') openMenu();
    });

    // ---------- title + starter ----------
    function title() {
      mode = 'title';
      const has = !!loadSave();
      const panel = openOver(`<div class="ci-title"><h1>Catch it!</h1><p>7 cities · ${SPECIES.length} pets · caves, fields and village battles</p>
        <div class="ci-tpets"></div>
        ${has ? '<button class="ci-big" data-t="go">▶ Continue</button>' : ''}
        <button class="ci-big ${has ? 'ghost' : ''}" data-t="new">✨ New game</button>
        <button class="ci-link" data-t="exit">← Back to games</button></div>`, 'title');
      mode = 'title';
      const tp = panel.querySelector('.ci-tpets')!;
      for (const s of [STARTERS[0], 40, STARTERS[1], 107, STARTERS[2], 66]) tp.appendChild(portrait(s, 64));
      panel.onclick = (e) => {
        const k = (e.target as HTMLElement).closest<HTMLElement>('[data-t]')?.dataset.t;
        if (k === 'exit') onExit();
        if (k === 'go') { sfx('select'); startPlaying(); }
        if (k === 'new') {
          const b = (e.target as HTMLElement).closest<HTMLElement>('[data-t]')!;
          if (has && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Start over? Your old save goes away. Tap again.'; return; }
          sfx('select');
          S = freshSave();
          chooseStarter();
        }
      };
    }
    function chooseStarter() {
      const panel = openOver(`<div class="ci-title"><h2>Pick your first pet!</h2><div class="ci-starters">${STARTERS.map((s) => `<button data-st="${s}"><span class="ci-port" data-sp="${s}"></span><b>${SPECIES[s].name}</b>${typeTag(s)}</button>`).join('')}</div></div>`, 'title');
      mode = 'title';
      panel.querySelectorAll<HTMLElement>('.ci-port').forEach((p) => p.appendChild(portrait(Number(p.dataset.sp), 110)));
      panel.onclick = (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('[data-st]');
        if (!b) return;
        const s = Number(b.dataset.st);
        const p: Pet = { u: S.nextU++, s, l: 5, x: 0, h: 0 };
        p.h = maxHp(p);
        S.pets.push(p);
        S.team = [p.u];
        S.caught.push(s);
        S.seen.push(s);
        sfx('catch');
        save();
        startPlaying(true);
      };
    }
    function startPlaying(fresh = false) {
      over.hidden = true;
      area = getArea(S.area);
      player.x = player.tx = S.x;
      player.y = player.ty = S.y;
      player.fx = S.x;
      player.fy = S.y;
      player.dir = S.dir;
      player.prog = 1;
      wilds = [];
      if (area.def.wild >= 0) for (let i = 0; i < 8; i++) spawnWild();
      layer = null;
      hud.hidden = false;
      pad.hidden = !touch;
      aBtn.hidden = !touch;
      mode = 'walk';
      updateHud();
      if (fresh) {
        const sp = SPECIES[S.pets[0].s];
        talk('Grandma Hazel', [
          `What a great pick! ${sp.name} looks happy with you.`,
          'Here are 10 Catch Balls, a Mega Ball and 3 Potions to start.',
          'Walk into wild pets in Breezy Meadow (go east) to catch them.',
          'Battle the village people to make your pets stronger. They level up slowly, so keep at it!',
          'When you’re ready, beat Captain of Maplebrook (the one with the ★) to open the gate.',
        ]);
      }
    }

    // ---------- input ----------
    const KEYMAP: Record<string, number> = { ArrowDown: 0, s: 0, S: 0, ArrowLeft: 1, a: 1, A: 1, ArrowRight: 2, d: 2, D: 2, ArrowUp: 3, w: 3, W: 3 };
    const onKey = (e: KeyboardEvent) => {
      if (mode === 'battle') return;
      running = e.shiftKey;
      const d = KEYMAP[e.key];
      if (d !== undefined) {
        e.preventDefault();
        if (!held.includes(d)) held.push(d);
        return;
      }
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'e' || e.key === 'E') { e.preventDefault(); if (mode === 'talk' || mode === 'walk') aPress(); return; }
      if (e.key === 'Escape') {
        if (mode === 'menu') closeOver();
        else if (mode === 'walk') openMenu();
        return;
      }
      if (mode === 'walk' && (e.key === 'p' || e.key === 'P')) openPets();
      if (mode === 'walk' && (e.key === 'b' || e.key === 'B')) openBag();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      running = e.shiftKey;
      const d = KEYMAP[e.key];
      if (d !== undefined) { const i = held.indexOf(d); if (i >= 0) held.splice(i, 1); }
    };
    const onBlur = () => (held.length = 0);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    pad.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-d]');
      if (!b) return;
      e.preventDefault();
      const d = Number(b.dataset.d);
      if (!held.includes(d)) held.push(d);
      b.classList.add('on');
      const up = () => { const i = held.indexOf(d); if (i >= 0) held.splice(i, 1); b.classList.remove('on'); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
    aBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); aPress(); });

    title();
    raf = requestAnimationFrame(frame);

    return () => {
      friends.close();
      dead = true;
      if (mode !== 'title') save();
      stopBattle?.();
      cancelAnimationFrame(raf);
      ro.disconnect();
      clearTimeout(toastT);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      closeAudio();
    };
  },
};

export default game;
