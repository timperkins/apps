// Shifter's rules: moving as any animal, abilities, hunters, gems, quests and Mixo the rival shifter.
// No DOM, so scripts/shifter-check.ts can run it headless.
import { animal, ANIMALS, HUMAN, type Ability, type Animal, type QuestEvent } from './animals';
import {
  AIR, ARENA, biomeAt, BIOME_NAMES, CRACK, GATE, H, HOME, isPlatform, isSoft, isSolid, makeWorld, STONE, STORM, T, W, type Biome, type World,
} from './world';

export interface Save { gems: string[]; stars: string[]; quests: Record<string, number>; tried: string[]; boss: boolean; peaceful: boolean; muted: boolean; camp: number; recent: string[]; seen: boolean }
export const newSave = (): Save => ({ gems: [], stars: [], quests: {}, tried: [], boss: false, peaceful: false, muted: false, camp: 0, recent: ['fish', 'eagle', 'mouse', 'elephant'], seen: false });

export const GEMS_FOR_GATE = 8;

export interface Input { left: boolean; right: boolean; up: boolean; down: boolean; jump: boolean }
export interface Tuning { god: boolean; dmg: number; quick: number; moon: boolean; magnet: boolean; sleepy: boolean; pairs: boolean; hearts: number; speed: number }
export const tuning = (): Tuning => ({ god: false, dmg: 1, quick: 1, moon: false, magnet: false, sleepy: false, pairs: false, hearts: 0, speed: 1 });

export type Medium = 'land' | 'water' | 'air';
export interface Body { x: number; y: number; w: number; h: number; vx: number; vy: number; ground: boolean }
export interface Player extends Body {
  form: Animal; hp: number; face: number; wet: boolean; flying: boolean; climbing: boolean;
  breath: number; hurtT: number; safe: number; coyote: number; jumpBuf: number; step: number; stepUp: number; angle: number;
  cd: [number, number]; cdMax: [number, number];
  dashT: number; dashVx: number; dashVy: number; dashHit: number; dashSmash: boolean; dashed: Set<object>;
  speedT: number; speedN: number; shieldT: number; shieldHit: number; hideT: number; sonarT: number; digT: number; leapHit: number;
  shiftCd: number; act: number;
}
export interface Hunter extends Body {
  id: string; art: Animal; med: Medium; hp: number; max: number; stun: number; t: number; far: number; rest: number; face: number; step: number; speed: number;
  gone: number; close: boolean; out: 'no' | 'ko' | 'left'; flash: number; angle: number; scared: boolean;
}
export interface Shot { x: number; y: number; vx: number; vy: number; hit: number; stun: number; life: number; color: string; homing: boolean; smash: boolean; mine: boolean; r: number; kind: string }
export interface WildOne extends Body { id: string; art: Animal; hx: number; hy: number; face: number; step: number; t: number; hello: number; med: Medium; angle: number }
export interface Snack { x: number; y: number; k: string; back: number }
export interface Boss extends Body { phase: number; hp: number; max: number; art: Animal; state: string; t: number; face: number; stun: number; flash: number; step: number; on: boolean; angle: number }

export type Fx =
  | { k: 'sound'; id: string }
  | { k: 'puff'; x: number; y: number; n: number; color: string; v: number; up?: number }
  | { k: 'ring'; x: number; y: number; r: number; color: string }
  | { k: 'text'; x: number; y: number; text: string; color: string }
  | { k: 'toast'; text: string; icon?: string; big?: boolean }
  | { k: 'shake'; n: number }
  | { k: 'tile'; x: number; y: number }
  | { k: 'gem'; id: string }
  | { k: 'star'; id: string }
  | { k: 'hunter'; h: Hunter }
  | { k: 'ko' }
  | { k: 'shifted' }
  | { k: 'poofed' }
  | { k: 'bossdown' }
  | { k: 'save' };

const BOSS_FORMS = ['lion', 'eagle', 'rhino', 'dragon'];
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const toward = (v: number, to: number, d: number) => (v < to ? Math.min(v + d, to) : Math.max(v - d, to));
const G = 1700;

export type Sim = ReturnType<typeof createSim>;

export function createSim(save: Save, tune: Tuning = tuning(), rand: () => number = Math.random) {
  const world: World = makeWorld();
  const { tiles, water } = world;
  const fx: Fx[] = [];
  const emit = (f: Fx) => { fx.push(f); };
  const sound = (id: string) => emit({ k: 'sound', id });

  const tile = (x: number, y: number) => (x < 0 || x >= W || y >= H ? STONE : y < 0 ? AIR : tiles[y * W + x]);
  const wetAt = (px: number, py: number) => { const x = Math.floor(px / T), y = Math.floor(py / T); return x >= 0 && y >= 0 && x < W && y < H && water[y * W + x] === 1; };
  const solidAt = (px: number, py: number) => isSolid(tile(Math.floor(px / T), Math.floor(py / T)));
  /** Is any solid block inside this box? x is the middle, y is the feet. */
  function blocked(x: number, y: number, w: number, h: number) {
    const x0 = Math.floor((x - w / 2) / T), x1 = Math.floor((x + w / 2 - 0.01) / T), y0 = Math.floor((y - h) / T), y1 = Math.floor((y - 0.01) / T);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (isSolid(tile(tx, ty))) return true;
    return false;
  }
  function setTile(x: number, y: number, t: number) { tiles[y * W + x] = t; emit({ k: 'tile', x, y }); }

  if (save.boss || save.gems.length >= GEMS_FOR_GATE) openGate(false);
  function openGate(show: boolean) {
    for (let y = ARENA.y1 - 3; y <= ARENA.y1; y++) if (tile(ARENA.door, y) === GATE) setTile(ARENA.door, y, AIR);
    if (show) { emit({ k: 'toast', icon: '🏰', text: 'You have 8 gems! The gate of Mixo’s Castle is open, far to the east.', big: true }); sound('gate'); }
  }

  // ---------- moving things ----------
  /** Moves a body through the blocks. Walks up one-block steps. Returns what it bumped into. */
  function move(b: Body, dt: number, o: { step: boolean; drop: boolean; soft: boolean }) {
    let dx = b.vx * dt, dy = b.vy * dt;
    const out = { wall: 0, roof: false, up: 0 };
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 12));
    dx /= n; dy /= n;
    b.ground = false;
    for (let i = 0; i < n; i++) {
      if (dx) {
        if (!blocked(b.x + dx, b.y, b.w, b.h)) b.x += dx;
        else {
          const lift = b.y - (Math.floor((b.y - 1) / T) * T);
          if (o.step && lift <= T + 0.5 && !blocked(b.x + dx, b.y - lift, b.w, b.h) && !blocked(b.x, b.y - lift, b.w, b.h)) { b.y -= lift; b.x += dx; out.up += lift; }
          else { out.wall = Math.sign(dx); dx = 0; }
        }
      }
      if (dy) {
        const ny = b.y + dy;
        let hitFloor = false;
        if (dy > 0 && !o.drop) {
          const row = Math.floor((ny - 0.01) / T);
          if (row * T >= b.y - 0.02) for (let tx = Math.floor((b.x - b.w / 2) / T); tx <= Math.floor((b.x + b.w / 2 - 0.01) / T); tx++) if (isPlatform(tile(tx, row))) hitFloor = true;
        }
        if (hitFloor || blocked(b.x, ny, b.w, b.h)) {
          if (dy > 0) { b.y = Math.floor((ny - 0.01) / T) * T; if (blocked(b.x, b.y, b.w, b.h)) b.y -= T; b.ground = true; } else out.roof = true;
          dy = 0;
        } else b.y = ny;
      }
    }
    if (out.wall) b.vx = 0;
    if (b.ground || out.roof) b.vy = 0;
    if (!b.ground && b.vy >= 0) {
      // standing still on something counts as ground too
      const row = Math.floor((b.y + 1) / T);
      if (Math.abs(b.y - row * T) < 0.6) for (let tx = Math.floor((b.x - b.w / 2) / T); tx <= Math.floor((b.x + b.w / 2 - 0.01) / T); tx++) { const t = tile(tx, row); if (isSolid(t) || (isPlatform(t) && !o.drop)) b.ground = true; }
    }
    b.x = clamp(b.x, b.w / 2 + 2, W * T - b.w / 2 - 2);
    if (b.y < b.h + 4) { b.y = b.h + 4; b.vy = Math.max(0, b.vy); }
    return out;
  }

  // ---------- the player ----------
  const camp0 = world.camps[clamp(save.camp, 0, world.camps.length - 1)];
  const p: Player = {
    x: camp0.x + 40, y: camp0.y - 4, w: HUMAN.w, h: HUMAN.h, vx: 0, vy: 0, ground: false, form: HUMAN, hp: HUMAN.hp, face: 1, wet: false, flying: false, climbing: false,
    breath: 1, hurtT: 0, safe: 0, coyote: 0, jumpBuf: 0, step: 0, stepUp: 0, angle: 0, cd: [0, 0], cdMax: [1, 1],
    dashT: 0, dashVx: 0, dashVy: 0, dashHit: 0, dashSmash: false, dashed: new Set(), speedT: 0, speedN: 1, shieldT: 0, shieldHit: 0, hideT: 0, sonarT: 0, digT: 0, leapHit: 0, shiftCd: 0, act: 0,
  };
  const maxHp = (a: Animal = p.form) => a.hp + tune.hearts;
  for (let k = 0; k < 4 && blocked(p.x, p.y, p.w, p.h); k++) p.y -= T;
  p.hp = maxHp();
  const input: Input = { left: false, right: false, up: false, down: false, jump: false };
  const hunters: Hunter[] = [];
  const shots: Shot[] = [];
  const snacks: Snack[] = world.snacks.map((s) => ({ ...s, back: 0 }));
  const state = { t: 0, calm: 40, biome: '' as Biome | '', view: { w: 1200, h: 700 }, shifts: 0, over: false, hint: '' };
  const wild: WildOne[] = world.wild.map((w) => {
    const a = animal(w.id);
    let y = w.y;
    for (let k = 0; k < 4 && blocked(w.x, y, a.w, a.h); k++) y -= T;
    return { id: w.id, art: a, x: w.x, y, hx: w.x, hy: y, w: a.w, h: a.h, vx: 0, vy: 0, ground: false, face: rand() < 0.5 ? -1 : 1, step: 0, t: rand() * 3, hello: 0, angle: 0, med: a.group === 'water' && w.id !== 'penguin' ? 'water' : a.fly ? 'air' : 'land' };
  });
  const boss: Boss = { x: 408 * T, y: 56 * T, w: 62, h: 48, vx: 0, vy: 0, ground: true, phase: 0, hp: 14, max: 14, art: animal(BOSS_FORMS[0]), state: 'wait', t: 0, face: -1, stun: 0, flash: 0, step: 0, on: false, angle: 0 };

  function quest(ev: QuestEvent, n = 1) {
    const a = p.form;
    if (a === HUMAN || save.stars.includes(a.id)) return;
    const need = questOf(a);
    if (need.ev !== ev) return;
    const had = save.quests[a.id] ?? 0;
    const now = Math.min(need.n, had + n);
    save.quests[a.id] = now;
    if (now >= need.n) {
      save.stars.push(a.id);
      emit({ k: 'star', id: a.id }); sound('star'); emit({ k: 'save' });
      emit({ k: 'ring', x: p.x, y: p.y - p.h / 2, r: 140, color: '#ffe66a' });
    } else if (Math.floor(now) !== Math.floor(had) && (need.n <= 10)) emit({ k: 'text', x: p.x, y: p.y - p.h - 14, text: `${Math.floor(now)} of ${need.n}`, color: '#ffe66a' });
  }
  /** With hunters turned off, quests about hunters turn into eating snacks. */
  function questOf(a: Animal) {
    if (save.peaceful && (a.quest.ev === 'escape' || a.quest.ev === 'ko' || a.quest.ev === 'dodge')) return { ev: 'eat' as QuestEvent, n: 5, text: 'Eat 5 snacks' };
    return a.quest;
  }

  const locked = (a: Animal) => !!a.secret && !save.boss;

  function shift(id: string): boolean {
    const a = animal(id);
    if (p.shiftCd > 0 || locked(a) || a === p.form) return false;
    // find room for the new body near the old one
    let spot: [number, number] | null = null;
    const mid = p.wet || p.flying ? (a.h - p.h) / 2 : 0;
    search: for (const dy of [mid, 0, -8, -16, -32, -48, -64, 16, 32]) for (const dx of [0, 10, -10, 22, -22, 36, -36, 56, -56]) {
      if (!blocked(p.x + dx, p.y + dy, a.w, a.h)) { spot = [p.x + dx, p.y + dy]; break search; }
    }
    if (!spot) { emit({ k: 'toast', icon: a.icon, text: `No room for a ${a.name.toLowerCase()} here! Go somewhere bigger.` }); sound('nope'); return false; }
    const frac = p.hp / maxHp();
    emit({ k: 'puff', x: p.x, y: p.y - p.h / 2, n: 26, color: '#c79bff', v: 190 });
    p.x = spot[0]; p.y = spot[1]; p.form = a; p.w = a.w; p.h = a.h;
    p.hp = Math.max(1, Math.ceil(frac * maxHp(a)));
    p.breath = Math.max(p.breath, 0.6);
    p.cd = [0, 0]; p.cdMax = [1, 1]; p.dashT = p.speedT = p.shieldT = p.hideT = p.sonarT = p.digT = 0; p.leapHit = 0; p.shiftCd = 0.45; p.flying = false; p.climbing = false; p.angle = 0;
    p.safe = Math.max(p.safe, 0.8);
    if (a !== HUMAN) {
      if (!save.tried.includes(a.id)) save.tried.push(a.id);
      save.recent = [a.id, ...save.recent.filter((x) => x !== a.id)].slice(0, 5);
    }
    state.shifts++;
    emit({ k: 'puff', x: p.x, y: p.y - p.h / 2, n: 22, color: '#ffe66a', v: 260 });
    emit({ k: 'ring', x: p.x, y: p.y - p.h / 2, r: Math.max(60, a.h), color: '#d8b8ff' });
    sound('shift'); emit({ k: 'shifted' }); emit({ k: 'save' });
    return true;
  }

  /** The wild animal close enough to copy. */
  function nearWild(r = 110): WildOne | null {
    let best: WildOne | null = null, bd = r;
    for (const w of wild) { const d = Math.hypot(w.x - p.x, w.y - w.h / 2 - (p.y - p.h / 2)) - w.w / 2; if (d < bd) { bd = d; best = w; } }
    return best;
  }
  const hasSecond = (a: Animal = p.form) => a === HUMAN || save.stars.includes(a.id);

  function nearestFoe(r: number): (Hunter | Boss) | null {
    let best: Hunter | Boss | null = null, bd = r;
    const c = p.y - p.h / 2;
    for (const h of hunters) if (h.out === 'no') { const d = Math.hypot(h.x - p.x, h.y - h.h / 2 - c); if (d < bd) { bd = d; best = h; } }
    if (boss.on) { const d = Math.hypot(boss.x - p.x, boss.y - boss.h / 2 - c); if (d < bd) best = boss; }
    return best;
  }

  function hurtFoe(f: Hunter | Boss, dmg: number, stun: number, fromX: number) {
    const real = dmg * tune.dmg;
    if (f === boss) {
      if (boss.flash > 0.12 || boss.state === 'change') return;
      // a plain wand zap only tickles him: this is a job for animals
      const d = real * (boss.stun > 0 ? 2 : 1) * (p.form === HUMAN ? 0.5 : 1);
      boss.hp -= d; boss.flash = 0.25; sound('hit');
      emit({ k: 'puff', x: boss.x, y: boss.y - boss.h / 2, n: 10, color: '#ffb0e0', v: 200 });
      emit({ k: 'text', x: boss.x, y: boss.y - boss.h - 6, text: boss.stun > 0 ? `-${d} WOW!` : `-${d}`, color: '#fff' });
      if (boss.hp <= 0) nextBossForm();
      return;
    }
    const h = f as Hunter;
    if (h.out !== 'no') return;
    h.hp -= real; h.stun = Math.max(h.stun, stun); h.flash = 0.2;
    const d = Math.sign(h.x - fromX) || 1;
    h.vx = d * 260; h.vy = h.med === 'land' ? -200 : h.vy * 0.4;
    if (real > 0) { sound('hit'); emit({ k: 'puff', x: h.x, y: h.y - h.h / 2, n: 8, color: '#fff', v: 170 }); }
    if (h.hp <= 0) {
      h.out = 'ko'; h.gone = 0.8; h.vy = -260;
      sound('ko'); emit({ k: 'ko' }); emit({ k: 'text', x: h.x, y: h.y - h.h - 8, text: 'Beaten!', color: '#8dffb0' });
      quest('ko'); state.calm = Math.max(state.calm, 20);
      for (let i = 0; i < 2; i++) snacks.push({ x: h.x + (i ? 18 : -18), y: h.y - 16, k: 'heart', back: -1 });
    }
  }

  function smashAt(px: number, py: number, r: number): boolean {
    let any = false;
    const x0 = Math.floor((px - r) / T), x1 = Math.floor((px + r) / T), y0 = Math.floor((py - r) / T), y1 = Math.floor((py + r) / T);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (tile(x, y) === CRACK) { any = true; crumble(x, y); }
    return any;
  }
  /** One crack breaks the whole cracked bit it belongs to. */
  function crumble(x: number, y: number) {
    const todo: [number, number][] = [[x, y]];
    let n = 0;
    while (todo.length) {
      const [a, b] = todo.pop()!;
      if (tile(a, b) !== CRACK) continue;
      setTile(a, b, AIR); n++;
      if ([wetAt(a * T - 5, b * T + 5), wetAt(a * T + T + 5, b * T + 5), wetAt(a * T + 5, b * T - 5), wetAt(a * T + 5, b * T + T + 5)].some(Boolean)) water[b * W + a] = 1;
      emit({ k: 'puff', x: (a + 0.5) * T, y: (b + 0.5) * T, n: 7, color: '#b8b0a4', v: 220, up: 80 });
      todo.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]);
    }
    if (n) { sound('smash'); emit({ k: 'shake', n: 7 }); quest('smash'); }
  }

  function ability(i: 0 | 1): boolean {
    const a = p.form;
    if (p.cd[i] > 0 || p.hurtT > 0.25) return false;
    if (i === 1 && !hasSecond()) { emit({ k: 'toast', icon: '🔒', text: `To unlock ${a.a[1].name}: ${questOf(a).text}` }); sound('nope'); return false; }
    const ab: Ability = a.a[i];
    const cx = p.x, cy = p.y - p.h / 2;
    let ix = (input.right ? 1 : 0) - (input.left ? 1 : 0), iy = (input.down ? 1 : 0) - (input.up || input.jump ? 1 : 0);
    switch (ab.kind) {
      case 'copy': {
        const w = nearWild();
        if (!w) { emit({ k: 'toast', icon: '🪄', text: 'Walk up to a wild animal first, then copy it!' }); sound('nope'); return false; }
        shift(w.id);
        return true;
      }
      case 'dash': {
        const free = p.wet || (p.flying && !!a.fly) || !!a.fly;
        if (!free || (!ix && !iy)) { if (!ix) ix = p.face; if (!free) iy = a.dig ? iy : 0; }
        const l = Math.hypot(ix, iy) || 1;
        p.dashVx = (ix / l) * ab.v!; p.dashVy = (iy / l) * ab.v!; p.dashT = ab.t!; p.dashHit = ab.hit ?? 0; p.dashSmash = !!ab.smash; p.dashed.clear();
        if (ix) p.face = Math.sign(ix);
        if (a.fly && !p.wet) p.flying = true;
        p.safe = Math.max(p.safe, ab.t! + 0.25); // too fast to bite
        sound('dash'); emit({ k: 'puff', x: cx, y: cy, n: 12, color: p.wet ? '#c8f0ff' : '#ffffff', v: 130 });
        break;
      }
      case 'speed': p.speedT = ab.t!; p.speedN = ab.n!; sound('speed'); emit({ k: 'ring', x: cx, y: cy, r: 70, color: '#aef4ff' }); break;
      case 'leap':
        p.vy = -ab.v! * (p.wet ? 0.7 : 1); p.vx = (ix || p.face) * Math.max(ab.vx!, Math.abs(p.vx)); p.safe = Math.max(p.safe, 0.6); p.leapHit = ab.hit ?? 0; p.ground = false; p.climbing = false; p.coyote = 0; p.dashed.clear();
        sound('leap'); emit({ k: 'puff', x: cx, y: p.y, n: 12, color: '#e8ffd0', v: 140 });
        break;
      case 'burst': {
        const r = ab.r!;
        emit({ k: 'ring', x: cx, y: cy, r, color: ab.color ?? '#ffe0a0' }); emit({ k: 'shake', n: ab.smash ? 9 : 4 });
        if (ab.color) emit({ k: 'puff', x: cx, y: cy, n: 30, color: ab.color, v: r * 1.4 });
        sound(ab.smash ? 'stomp' : ab.color === '#fff04a' ? 'zap' : 'roar');
        for (const h of hunters) if (Math.hypot(h.x - cx, h.y - h.h / 2 - cy) < r + h.w / 2) hurtFoe(h, ab.hit!, ab.stun ?? 0, cx);
        if (boss.on && Math.hypot(boss.x - cx, boss.y - boss.h / 2 - cy) < r + boss.w / 2) hurtFoe(boss, ab.hit!, 0, cx);
        if (ab.smash) smashAt(cx, cy, Math.min(r, 170));
        break;
      }
      case 'shield': p.shieldT = ab.t!; p.shieldHit = ab.hit ?? 0; sound('shield'); break;
      case 'hide':
        p.hideT = ab.t!; sound('hide'); emit({ k: 'puff', x: cx, y: cy, n: 26, color: a.group === 'water' ? '#3a2a5a' : '#a8e08a', v: 120 });
        break;
      case 'heal':
        if (p.hp >= maxHp()) { emit({ k: 'toast', icon: ab.icon, text: 'Your hearts are already full.' }); return false; }
        p.hp = Math.min(maxHp(), p.hp + ab.n!); sound('heal'); emit({ k: 'text', x: cx, y: cy - p.h, text: `+${ab.n} ❤️`, color: '#ff9ab0' });
        break;
      case 'sonar': p.sonarT = ab.t!; sound('sonar'); emit({ k: 'ring', x: cx, y: cy, r: 700, color: '#8af0ff' }); emit({ k: 'ring', x: cx, y: cy, r: 420, color: '#8af0ff' }); break;
      case 'dig': p.digT = ab.t!; sound('dig'); break;
      case 'shoot': {
        const foe = nearestFoe(620);
        const n = ab.n!;
        let dir = p.face > 0 ? 0 : Math.PI;
        if (foe) dir = Math.atan2(foe.y - foe.h / 2 - cy, foe.x - cx);
        else if (iy && (p.wet || p.flying)) dir = Math.atan2(iy, ix);
        for (let k = 0; k < n; k++) {
          const an = dir + (k - (n - 1) / 2) * (ab.homing ? 0.5 : 0.17);
          shots.push({ x: cx + Math.cos(dir) * p.w * 0.4, y: cy + Math.sin(dir) * p.h * 0.3 - (a.id === 'giraffe' ? 30 : 0), vx: Math.cos(an) * ab.v!, vy: Math.sin(an) * ab.v!, hit: ab.hit!, stun: ab.stun ?? 0.25, life: 1.3, color: ab.color!, homing: !!ab.homing, smash: !!ab.smash, mine: true, r: a.id === 'elephant' || a.id === 'dragon' ? 11 : 7, kind: `${a.id}${i}` });
        }
        if (foe) p.face = Math.sign(foe.x - p.x) || p.face;
        sound(a === HUMAN ? 'wand' : a.id === 'dragon' ? 'fire' : 'shoot');
        break;
      }
    }
    p.cd[i] = p.cdMax[i] = ab.cd / tune.quick;
    p.act = 0.3;
    if (i === 0) quest('use');
    return true;
  }

  function hurtMe(n: number, fromX: number, by: Hunter | Boss | null) {
    if (p.safe > 0 || state.over) return;
    if (p.shieldT > 0) {
      p.safe = 0.7; sound('block'); emit({ k: 'text', x: p.x, y: p.y - p.h - 10, text: 'Blocked!', color: '#aef4ff' });
      quest('dodge');
      if (by && p.shieldHit) hurtFoe(by, p.shieldHit, 0.8, p.x);
      return;
    }
    if (tune.god) { p.safe = 1; return; }
    p.hp -= n; p.safe = 1.5; p.hurtT = 0.35;
    if (by) { p.vx = (Math.sign(p.x - fromX) || 1) * 260; p.vy = p.wet || p.flying ? p.vy : -230; }
    p.dashT = 0;
    sound('hurt'); emit({ k: 'shake', n: 6 }); emit({ k: 'puff', x: p.x, y: p.y - p.h / 2, n: 10, color: '#ff7a8a', v: 170 });
    if (p.hp <= 0) poof();
  }

  /** Out of hearts: poof back to yourself at the last campfire. Nothing is lost. */
  function poof() {
    emit({ k: 'puff', x: p.x, y: p.y - p.h / 2, n: 40, color: '#c79bff', v: 260 });
    if (boss.on) tired++;
    goCamp(save.camp);
    emit({ k: 'poofed' }); sound('poof');
    emit({ k: 'toast', icon: '💫', text: 'Poof! The wand turned you back and took you to the campfire.' });
  }
  function goCamp(i: number) {
    const c = world.camps[clamp(i, 0, world.camps.length - 1)];
    p.form = HUMAN; p.w = HUMAN.w; p.h = HUMAN.h; p.x = c.x + 40; p.y = c.y - 2;
    if (blocked(p.x, p.y, p.w, p.h)) p.x = c.x;
    for (let k = 0; k < 6 && blocked(p.x, p.y, p.w, p.h); k++) p.y -= T;
    p.vx = p.vy = 0; p.hp = maxHp(HUMAN); p.breath = 1; p.safe = 2; p.cd = [0, 0];
    p.dashT = p.speedT = p.shieldT = p.hideT = p.sonarT = p.digT = 0; p.flying = false; p.climbing = false; p.angle = 0;
    hunters.length = 0; shots.length = 0; state.calm = 18;
    resetBoss();
  }

  function digToward(dx: number, dy: number, dt: number): boolean {
    let any = false;
    const reach = 7;
    const x0 = Math.floor((p.x - p.w / 2 + Math.min(0, dx) * reach) / T), x1 = Math.floor((p.x + p.w / 2 - 0.01 + Math.max(0, dx) * reach) / T);
    const y0 = Math.floor((p.y - p.h + Math.min(0, dy) * reach) / T), y1 = Math.floor((p.y - 0.01 + Math.max(0, dy) * reach) / T);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (isSoft(tile(x, y))) {
      setTile(x, y, AIR); any = true;
      emit({ k: 'puff', x: (x + 0.5) * T, y: (y + 0.5) * T, n: 5, color: '#a87848', v: 110, up: 40 });
      quest('dig');
      if ([wetAt(x * T - 5, y * T + 5), wetAt(x * T + T + 5, y * T + 5), wetAt(x * T + 5, y * T - 5)].some(Boolean)) water[y * W + x] = 1;
    }
    if (any) { sound('dig'); p.vx *= 1 - Math.min(0.5, dt * 6); }
    return any;
  }

  let wasRun = 0;
  function stepPlayer(dt: number) {
    const a = p.form;
    const ix = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const upHeld = input.up || input.jump;
    const iy = (input.down ? 1 : 0) - (upHeld ? 1 : 0);
    for (const k of [0, 1] as const) p.cd[k] = Math.max(0, p.cd[k] - dt);
    for (const k of ['hurtT', 'safe', 'coyote', 'jumpBuf', 'dashT', 'speedT', 'shieldT', 'hideT', 'sonarT', 'digT', 'shiftCd', 'act'] as const) p[k] = Math.max(0, p[k] - dt);
    p.stepUp *= Math.pow(0.0005, dt * 1.6);
    const wasWet = p.wet;
    p.wet = wetAt(p.x, p.y - p.h * 0.55);
    if (p.wet !== wasWet) { emit({ k: 'puff', x: p.x, y: p.y - p.h * 0.5, n: 14, color: '#c8f0ff', v: 190, up: 130 }); sound('splash'); }
    const boost = (p.speedT > 0 ? p.speedN : 1) * tune.speed;
    const x0 = p.x, y0 = p.y;
    if (ix && p.dashT <= 0) p.face = ix;
    const canDig = a.dig || p.digT > 0;
    const swimmer = a.breath === 0;
    const was = p.climbing;
    p.climbing = false;

    if (p.dashT > 0) {
      p.vx = p.dashVx; p.vy = p.dashVy || (p.wet || p.flying ? 0 : Math.min(p.vy + G * 0.35 * dt, 200));
      if (p.dashSmash) smashAt(p.x + Math.sign(p.dashVx) * p.w * 0.6, p.y - p.h / 2 + Math.sign(p.dashVy) * p.h * 0.6, 26);
    } else if (p.wet) {
      p.flying = false;
      const sp = a.swim * boost;
      if (swimmer) {
        const l = Math.hypot(ix, iy) || 1;
        p.vx = toward(p.vx, (ix / l) * sp, sp * 5 * dt); p.vy = toward(p.vy, (iy / l) * sp, sp * 5 * dt);
        // a good push through the surface becomes a jump
        if (upHeld && !wetAt(p.x, p.y - p.h - 6) && p.vy < 0) p.vy = -Math.max(sp, a.jump * 0.95);
      } else {
        p.vx = toward(p.vx, ix * sp, 500 * dt);
        const head = wetAt(p.x, p.y - p.h - 2);
        p.vy = toward(p.vy, iy > 0 ? sp : iy < 0 ? -sp * 1.3 : head ? -46 : 0, 700 * dt);
        if (upHeld && !head) p.vy = -a.jump * 0.85;
      }
    } else {
      const landlubber = a.dry > 0; // sea animals flop on land
      const sp = (p.flying && a.fly ? a.fly : a.run) * boost;
      p.vx = toward(p.vx, ix * sp, (p.ground ? 2200 : p.flying ? 1300 : 1500) * dt);
      if (p.ground) { p.coyote = 0.1; if (p.flying) p.flying = false; p.leapHit = 0; }
      const wall = (d: number) => blocked(p.x + d * 5, p.y - 3, p.w, p.h - 6);
      const side = ix || (a.dig || a.id === 'mouse' || a.id === 'spider' ? (wall(1) ? 1 : wall(-1) ? -1 : 0) : 0);
      if (p.jumpBuf > 0 && p.coyote > 0) {
        p.jumpBuf = 0; p.coyote = 0;
        if (a.fly) { p.flying = true; p.vy = -a.fly * 0.8; sound('flap'); }
        else { p.vy = -a.jump * (landlubber ? 1 : 1); sound('jump'); emit({ k: 'puff', x: p.x, y: p.y, n: 5, color: '#fff', v: 70 }); }
        p.ground = false;
      } else if (a.fly && p.jumpBuf > 0 && !p.flying) { p.flying = true; p.jumpBuf = 0; }
      if (p.flying && a.fly) {
        const f = a.fly * boost;
        p.vy = toward(p.vy, iy ? iy * f : 26, f * 4.5 * dt);
        // the storm pushes everyone but the strongest back down
        const row = (p.y - p.h / 2) / T;
        if (!a.storm && row < STORM.y1 && row > STORM.y0 - 6) { p.vy = 380; p.vx += Math.sin(state.t * 9) * 60; if (state.hint !== 'storm') { state.hint = 'storm'; emit({ k: 'toast', icon: '🌩️', text: 'The storm blows you back! You need a stronger flyer.' }); } }
      } else if (a.climb && side && wall(side) && (upHeld || (ix && !p.ground && (was || !blocked(p.x, p.y - 28, p.w, p.h))) || a.dig)) { // no grabbing on right under a ceiling, so small ones can run down steps
        p.climbing = true;
        p.vy = upHeld ? -a.run * 0.85 : input.down ? a.run * 0.8 : ix ? -a.run * 0.4 : 0;
        if (p.vy < 0) quest('climb', (-p.vy * dt) / T);
      } else {
        const low = tune.moon ? 0.55 : 1;
        p.vy = Math.min(p.vy + G * low * (p.vy < 0 && upHeld ? 0.82 : p.vy < 0 ? 1.35 : 1) * dt, 900);
      }
    }

    if (canDig && !p.wet) {
      if (ix) digToward(ix, 0, dt);
      if (iy) digToward(0, iy, dt);
      if (p.dashT > 0) digToward(Math.sign(p.dashVx), Math.sign(p.dashVy), dt);
    }
    if (a.smash && p.wet && p.dashT > 0) smashAt(p.x, p.y - p.h / 2 - (p.dashVy < 0 ? p.h / 2 : 0), 50);

    const grounded = p.ground;
    const m = move(p, dt, { step: grounded || p.wet || p.climbing, drop: input.down || p.flying || p.wet, soft: false });
    p.stepUp += m.up;
    if (m.wall && p.dashT > 0 && p.dashVx && !p.dashVy) p.dashT = Math.min(p.dashT, 0.05);
    // climb over the lip of a wall
    if (p.climbing && upHeld && p.vy < 0 && !blocked(p.x + p.face * 7, p.y - 6, p.w, p.h - 6)) p.vx = p.face * 140;

    // hits while dashing or crashing down
    const dmg = p.dashT > 0 ? p.dashHit : p.leapHit && p.vy > 0 ? p.leapHit : 0;
    if (dmg) for (const f of [...hunters, ...(boss.on ? [boss] : [])]) if (!p.dashed.has(f) && touching(f, 14)) {
      p.dashed.add(f); p.safe = Math.max(p.safe, 0.6); hurtFoe(f, dmg, 0.8, p.x);
      if (p.leapHit && p.dashT <= 0) { p.vy = -380; }
    }

    // breath
    const airNow = !wetAt(p.x, p.y - p.h * 0.8);
    const limit = p.wet && !airNow ? a.breath : !p.wet ? a.dry : 0;
    if (limit > 0) {
      const before = p.breath;
      p.breath -= dt / limit;
      if (before > 0.4 && p.breath <= 0.4) { emit({ k: 'toast', icon: p.wet ? '🫧' : '💧', text: p.wet ? 'Running out of air! Swim up, or shift into something with gills.' : `A ${a.name.toLowerCase()} can’t stay on land for long! Find water or shift.` }); sound('warn'); }
      if (p.breath <= 0) { p.breath = 0.18; p.safe = 0; const s = p.shieldT; p.shieldT = 0; hurtMe(1, p.x, null); p.shieldT = s; p.safe = Math.min(p.safe, 0.5); }
    } else p.breath = Math.min(1, p.breath + dt * 0.9);

    // how far did we go
    const dist = Math.hypot(p.x - x0, p.y - y0);
    p.step += dist * (p.ground ? 1 : 0.7);
    if (dist < T * 2) {
      if (p.wet) quest('swim', dist / T); else if (p.flying) quest('fly', dist / T); else if (p.ground) quest('run', Math.abs(p.x - x0) / T);
      wasRun += dist;
    }
    if (p.y / T < STORM.y0) quest('high');
    if (p.wet && p.y / T > 113) quest('deep');
    const want = p.wet && swimmer && (Math.abs(p.vx) > 30 || Math.abs(p.vy) > 30) ? Math.atan2(p.vy, Math.abs(p.vx) + 40) : p.flying ? clamp(p.vy / 900, -0.5, 0.6) : 0;
    p.angle += (want - p.angle) * Math.min(1, dt * 9);
  }

  const touching = (o: Body, grow = 0) => Math.abs(o.x - p.x) < (o.w * 0.42 + p.w * 0.45 + grow) && Math.abs(o.y - o.h / 2 - (p.y - p.h / 2)) < (o.h * 0.42 + p.h * 0.45 + grow);

  // ---------- hunters ----------
  const mediumNow = (): Medium => (p.wet ? 'water' : p.flying ? 'air' : 'land');

  function callHunter(id?: string, side?: number): Hunter | null {
    const med0 = mediumNow();
    const a = p.form;
    let med: Medium = med0;
    let who = id ?? a.foe[med];
    if (!who && med === 'air') who = a.foe.air ?? 'eagle';
    if (!who) return null;
    if (med === 'water' && who === 'shark' && p.x > 140 * T) who = a.id === 'croc' ? undefined : 'croc'; // sharks don't live in rivers
    if (!who) return null;
    const art = animal(who);
    if (art.fly && med === 'land') med = 'air';
    if (med === 'air' && !art.fly) med = 'land';
    if (med === 'land' && a.foe.air && rand() < 0.3 && p.y / T < world.top[clamp(Math.floor(p.x / T), 0, W - 1)] + 1) { who = a.foe.air; med = 'air'; }
    const A = animal(who);
    const vw = state.view.w / 2, vh = state.view.h / 2;
    for (let k = 0; k < 24; k++) {
      const s = side ?? (rand() < 0.5 ? -1 : 1) * (k % 2 ? -1 : 1);
      let x = p.x + s * (vw + 60 + rand() * 120 - k * (vw / 30)), y = p.y;
      x = clamp(x, 100, W * T - 100);
      if (med === 'water') y = p.y + (rand() - 0.5) * vh * 0.9;
      else if (med === 'air') y = p.y - vh * (0.3 + rand() * 0.6);
      else {
        // stand on the ground nearest to the player's height
        let row = Math.floor(p.y / T) - 5;
        const tx = Math.floor(x / T);
        while (row < H - 2 && !(isSolid(tile(tx, row + 1)) && !isSolid(tile(tx, row)))) row++;
        y = (row + 1) * T;
        if (Math.abs(y - p.y) > 12 * T) continue;
      }
      if (blocked(x, y, A.w, A.h)) continue;
      if (med === 'water' ? !wetAt(x, y - A.h * 0.9) || !wetAt(x, y) : wetAt(x, y - A.h / 2)) continue;
      const base = med === 'water' ? a.swim : med === 'air' ? (a.fly ?? a.run) : a.run;
      const speed = clamp(base * 1.1 + 12, 150, 345) * (tune.sleepy ? 0.5 : 1);
      const hp = clamp(2 + Math.round(A.hp / 4), 2, 5);
      const h: Hunter = { id: who, art: A, med, x, y, w: A.w, h: A.h, vx: 0, vy: 0, ground: false, hp, max: hp, stun: 0, t: 0, far: 0, rest: 0, face: -s, step: 0, speed, gone: 0, close: false, out: 'no', flash: 0, angle: 0, scared: false };
      hunters.push(h);
      emit({ k: 'hunter', h }); sound('danger');
      return h;
    }
    return null;
  }

  function lost(h: Hunter, why: string) {
    if (h.out !== 'no') return;
    h.out = 'left'; h.gone = 1.6;
    emit({ k: 'text', x: p.x, y: p.y - p.h - 18, text: why, color: '#8dffb0' }); sound('escape');
    quest('escape'); state.calm = Math.max(state.calm, 18 + rand() * 14);
  }

  function stepHunter(h: Hunter, dt: number) {
    h.t += dt; h.flash = Math.max(0, h.flash - dt); h.rest = Math.max(0, h.rest - dt);
    if (h.out !== 'no') {
      h.gone -= dt;
      if (h.out === 'ko') { h.vy += G * 0.5 * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.angle += dt * 9; return; }
      h.face = Math.sign(h.x - p.x) || 1; h.vx = h.face * h.speed * 1.2;
      if (h.med === 'land') h.vy += G * dt; else h.vy = h.med === 'air' ? -120 : 0;
      moveHunter(h, dt);
      return;
    }
    const dx = p.x - h.x, dy = p.y - p.h / 2 - (h.y - h.h / 2);
    const d = Math.hypot(dx, dy);
    if (d < 330) h.close = true;
    // big shapes scare small hunters
    const big = p.w * p.h > h.w * h.h * 2.4 && p.form !== HUMAN;
    if (big && d < 420) { h.scared = true; return lost(h, 'You scared it away!'); }
    if (p.hideT > 0) { h.far += dt; if (h.far > 1.4) return lost(h, 'It can’t find you!'); }
    else if (d > 460 && (h.close || h.t > 9)) { h.far += dt; if (h.far > 1.6) return lost(h, 'You got away!'); }
    else h.far = Math.max(0, h.far - dt * 0.5);
    if (h.t > 17) return lost(h, 'It got tired!');
    if (h.stun > 0) {
      h.stun -= dt; h.vx *= Math.pow(0.05, dt); if (h.med === 'land') h.vy += G * dt; else h.vy *= Math.pow(0.05, dt);
      moveHunter(h, dt); return;
    }
    const back = h.rest > 0 || p.hideT > 0;
    const sp = h.speed * (back ? 0.45 : !h.close ? 1.7 : 1);
    const gx = back ? (p.hideT > 0 ? Math.sin(h.t * 2) : -Math.sign(dx)) : dx / (d || 1), gy = back ? -0.2 : dy / (d || 1);
    if (h.med === 'land') {
      const dir = Math.abs(dx) < 10 ? 0 : Math.sign(gx);
      // stop at the water's edge
      const edge = wetAt(h.x + dir * (h.w / 2 + 20), h.y + 12) || wetAt(h.x + dir * (h.w / 2 + 20), h.y - 6);
      h.vx = toward(h.vx, edge ? 0 : dir * sp, 1100 * dt);
      if (edge && p.wet) h.far += dt;
      h.vy = Math.min(h.vy + G * dt, 900);
      if (h.ground && !back && ((dy < -60 && Math.abs(dx) < 190 && rand() < dt * 3.5) || (Math.abs(dx) < 150 && Math.abs(dy) < 60 && rand() < dt * 1.1))) { h.vy = -clamp(420 - dy * 1.6, 380, 760); sound('growl'); }
      if (Math.abs(dy) > 260) h.far += dt * 0.7;
    } else {
      const wantsIn = h.med === 'air' && p.wet;
      h.vx = toward(h.vx, gx * sp, h.speed * 2.6 * dt); h.vy = toward(h.vy, (wantsIn ? -0.5 : gy) * sp, h.speed * 2.6 * dt);
      if (h.med === 'water' && !p.wet) h.far += dt;
      if (wantsIn) h.far += dt;
    }
    if (Math.abs(h.vx) > 8) h.face = Math.sign(h.vx);
    const bumped = moveHunter(h, dt);
    if (bumped && h.med === 'land' && h.ground && !back) h.vy = -620;
    if (h.rest <= 0 && p.hideT <= 0 && touching(h)) { h.rest = 1.1; if (p.safe <= 0) { sound('bite'); hurtMe(1, h.x, h); } }
  }
  function moveHunter(h: Hunter, dt: number): number {
    const x = h.x, y = h.y;
    const m = move(h, dt, { step: true, drop: h.med !== 'land', soft: false });
    if (h.med === 'water') { if (!wetAt(h.x, h.y - h.h * 0.85)) { h.y = Math.max(y, h.y); h.vy = Math.max(h.vy, 30); } if (!wetAt(h.x, h.y - h.h / 2)) { h.x = x; h.y = y + (h.y > y ? h.y - y : 0); h.vx *= -0.3; } }
    if (h.med === 'air' && wetAt(h.x, h.y)) { h.y = y; h.vy = -80; }
    h.step += Math.hypot(h.x - x, h.y - y);
    const want = h.med === 'land' ? 0 : Math.atan2(h.vy, Math.abs(h.vx) + 60) * 0.8;
    h.angle += (want - h.angle) * Math.min(1, dt * 7);
    return m.wall;
  }

  // ---------- Mixo, the rival shifter ----------
  /** How often he has knocked you out: he gets more tired each time, so everyone can win in the end. */
  let tired = 0;
  const inArena = () => p.x > (ARENA.x0 + 1.2) * T && p.x < (ARENA.x1 + 1) * T && p.y > ARENA.y0 * T && p.y <= (ARENA.y1 + 1) * T + 2;
  /** Mixo keeps the shape you got him to, with all his health back, so you don't start over. */
  function resetBoss() {
    const was = boss.on;
    boss.on = false; setBossForm(was ? boss.phase : 0); boss.x = 408 * T; boss.y = 56 * T; boss.vx = boss.vy = 0; boss.state = 'wait'; boss.t = 0; boss.stun = 0;
  }
  function setBossForm(i: number) {
    const a = animal(BOSS_FORMS[i]);
    boss.phase = i; boss.art = a; boss.w = a.w * 1.35; boss.h = a.h * 1.35; boss.max = boss.hp = Math.max(4, [8, 8, 9, 12][i] - tired * 2);
    boss.y = Math.min(boss.y, 56 * T); boss.angle = 0;
    boss.x = clamp(boss.x, ARENA.x0 * T + boss.w, (ARENA.x1 + 1) * T - boss.w);
  }
  function nextBossForm() {
    emit({ k: 'puff', x: boss.x, y: boss.y - boss.h / 2, n: 50, color: '#ff6ad0', v: 320 }); emit({ k: 'shake', n: 12 });
    for (let i = shots.length - 1; i >= 0; i--) if (!shots[i].mine) shots.splice(i, 1);
    if (boss.phase === BOSS_FORMS.length - 1) {
      boss.on = false; boss.state = 'beaten'; boss.t = 0;
      const first = !save.boss;
      save.boss = true; emit({ k: 'bossdown' }); emit({ k: 'save' }); sound('win');
      if (first) emit({ k: 'toast', icon: '🐉', text: 'You beat Mixo! Your wand learned a secret shape: the Dragon!', big: true });
      return;
    }
    boss.state = 'change'; boss.t = 1.6; boss.stun = 0; sound('bossshift');
    for (let i = 0; i < 3; i++) snacks.push({ x: (394 + i * 8) * T, y: 55.4 * T, k: 'heart', back: -1 });
  }
  function bossShot(vx: number, vy: number) { shots.push({ x: boss.x + boss.face * boss.w * 0.45, y: boss.y - boss.h * 0.6, vx, vy, hit: 1, stun: 0, life: 4, color: '#ff5ac8', homing: false, smash: false, mine: false, r: 12, kind: 'boss' }); }
  function stepBoss(dt: number) {
    boss.t -= dt; boss.flash = Math.max(0, boss.flash - dt);
    if (!boss.on) {
      if (boss.state === 'wait' && inArena()) {
        boss.on = true; boss.state = 'idle'; boss.t = 1.6; hunters.length = 0;
        emit({ k: 'toast', icon: '😈', text: 'Mixo: “I’m the only shifter around here! Can you beat ALL my shapes?”', big: true }); sound('bossshift');
      }
      if (boss.state === 'beaten' && !inArena() && boss.t < -4) resetBoss();
      return;
    }
    if (!inArena() && p.x < ARENA.x0 * T - 60) { resetBoss(); emit({ k: 'toast', icon: '😈', text: 'Mixo: “Ha! Come back when you’re ready.”' }); return; }
    if (boss.stun > 0) { boss.stun -= dt; boss.vx *= Math.pow(0.02, dt); boss.vy += G * dt; move(boss, dt, { step: false, drop: false, soft: false }); return; }
    const dx = p.x - boss.x, dy = p.y - p.h / 2 - (boss.y - boss.h / 2);
    const form = BOSS_FORMS[boss.phase];
    const flying = form === 'eagle' || form === 'dragon';
    const slow = tune.sleepy ? 0.6 : 1;
    const hiding = p.hideT > 0;
    if (boss.state === 'change') {
      boss.vx = 0; boss.vy = 0;
      if (boss.t <= 0) { setBossForm(boss.phase + 1); boss.state = 'idle'; boss.t = 1.1; emit({ k: 'puff', x: boss.x, y: boss.y - boss.h / 2, n: 40, color: '#ff6ad0', v: 280 }); emit({ k: 'toast', icon: boss.art.icon, text: `Mixo shifted into a giant ${boss.art.name.toLowerCase()}!` }); sound('roar'); }
      return;
    }
    if (boss.state === 'idle') {
      if (!hiding) boss.face = Math.sign(dx) || 1;
      if (flying) { const ty = ARENA.y0 * T + 190 + Math.sin(state.t * 1.6) * 40, tx = clamp(p.x - boss.face * 300, (ARENA.x0 + 3) * T, (ARENA.x1 - 2) * T); boss.vx = toward(boss.vx, clamp(tx - boss.x, -170, 170) * slow, 500 * dt); boss.vy = toward(boss.vy, clamp((ty - boss.y) * 2, -190, 190), 700 * dt); }
      else { boss.vx = toward(boss.vx, hiding ? 0 : boss.face * 80 * slow, 600 * dt); boss.vy += G * dt; }
      if (boss.t <= 0 && !hiding) { boss.state = 'ready'; boss.t = form === 'rhino' ? 0.75 : 0.6; sound('growl'); }
    } else if (boss.state === 'ready') {
      boss.vx = -boss.face * 30; if (flying) boss.vy = -20; else boss.vy += G * dt;
      if (boss.t <= 0) {
        boss.face = Math.sign(dx) || 1;
        if (form === 'lion') { boss.vx = clamp(dx * 1.15, -520, 520) * slow; boss.vy = -720; boss.state = 'leap'; boss.t = 3; sound('leap'); }
        else if (form === 'rhino') { boss.vx = boss.face * 620 * slow; boss.state = 'charge'; boss.t = 2.4; sound('dash'); }
        else if (form === 'dragon' && rand() < 0.55) { boss.state = 'fire'; boss.t = 1.15; }
        else { const d = Math.hypot(dx, dy) || 1; boss.vx = (dx / d) * 560 * slow; boss.vy = (dy / d) * 560 * slow; boss.state = 'swoop'; boss.t = 1; sound('dash'); }
      }
    } else if (boss.state === 'leap') {
      boss.vy += G * 0.9 * dt;
      if (boss.ground && boss.vy >= 0 && boss.t < 2.8) {
        emit({ k: 'shake', n: 8 }); sound('stomp'); emit({ k: 'puff', x: boss.x, y: boss.y, n: 20, color: '#d8c8b0', v: 240, up: 60 });
        for (const s of [-1, 1]) shots.push({ x: boss.x + s * 40, y: boss.y - 12, vx: s * 330, vy: 0, hit: 1, stun: 0, life: 1, color: '#ffc0e8', homing: false, smash: false, mine: false, r: 12, kind: 'wave' });
        boss.state = 'idle'; boss.t = 1.3; boss.vx = 0;
      }
    } else if (boss.state === 'charge') {
      boss.vx = boss.face * 620 * slow; boss.vy += G * dt;
    } else if (boss.state === 'swoop') {
      if (boss.t <= 0 || boss.ground) { boss.state = 'idle'; boss.t = 1.2; boss.vy = -200; if (boss.ground && form === 'eagle') { boss.stun = 0.9; } }
    } else if (boss.state === 'fire') {
      boss.vx *= 0.95; boss.vy *= 0.95; boss.face = Math.sign(dx) || 1;
      const k = Math.floor((boss.t + dt) / 0.36);
      if (k !== Math.floor(boss.t / 0.36)) { const d = Math.hypot(dx, dy) || 1; bossShot((dx / d) * 330 * slow, (dy / d) * 330 * slow); sound('fire'); }
      if (boss.t <= 0) { boss.state = 'idle'; boss.t = 1.3; }
    }
    const bx = boss.x;
    const m = move(boss, dt, { step: false, drop: flying, soft: false });
    boss.x = clamp(boss.x, ARENA.x0 * T + boss.w / 2 + 2, (ARENA.x1 + 1) * T - boss.w / 2 - 2);
    const atWall = m.wall !== 0 || boss.x < ARENA.x0 * T + boss.w / 2 + 6 || boss.x > (ARENA.x1 + 1) * T - boss.w / 2 - 6;
    if (boss.state === 'charge' && (atWall || boss.t <= 0)) {
      boss.state = 'idle'; boss.t = 1.2;
      if (atWall) { boss.stun = 1.8; emit({ k: 'shake', n: 12 }); sound('smash'); emit({ k: 'text', x: boss.x, y: boss.y - boss.h - 20, text: 'Dizzy! Hit him now!', color: '#ffe66a' }); }
    }
    boss.step += Math.abs(boss.x - bx);
    if (!hiding && touching(boss) && p.safe <= 0 && p.dashT <= 0) hurtMe(1, boss.x, boss);
  }

  // ---------- everything ----------
  function stepWild(w: WildOne, dt: number) {
    w.t -= dt; w.hello = Math.max(0, w.hello - dt);
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (w.t <= 0) { w.t = 1 + rand() * 3; const go = rand() < 0.6; const s = w.art.run * 0.28 + 20; const back = Math.sign(w.hx - w.x); const dir = Math.abs(w.x - w.hx) > 130 ? back : rand() < 0.5 ? -1 : 1; w.vx = go || w.med !== 'land' ? dir * s : 0; if (w.med !== 'land') w.vy = clamp((w.hy - w.y) * 0.4, -40, 40) + (rand() - 0.5) * 30; }
    if (d < 150 && w.id === p.form.id) { w.face = Math.sign(p.x - w.x) || 1; w.vx *= 0.9; if (w.hello <= 0) { w.hello = 6; emit({ k: 'text', x: w.x, y: w.y - w.h - 12, text: ['Hi, friend!', 'You look just like me!', 'Want to play?'][Math.floor(rand() * 3)], color: '#ffe0f0' }); quest('friend'); } }
    else if (Math.abs(w.vx) > 4) w.face = Math.sign(w.vx);
    if (w.med === 'land') {
      const dir = Math.sign(w.vx);
      if (dir && (wetAt(w.x + dir * (w.w / 2 + 14), w.y + 10) || !solidNear(w.x + dir * (w.w / 2 + 8), w.y))) w.vx = -w.vx;
      w.vy = Math.min(w.vy + G * dt, 800);
    } else if (w.med === 'air' && wetAt(w.x, w.y + 20)) w.vy = -40;
    const x = w.x, y = w.y;
    const m = move(w, dt, { step: true, drop: w.med !== 'land', soft: false });
    if (w.med === 'water' && !wetAt(w.x, w.y - w.h)) { w.y = y; w.x = x; w.vy = 24; }
    if (m.wall) w.vx = -m.wall * 40;
    w.step += Math.hypot(w.x - x, w.y - y) * 1.2;
  }
  const solidNear = (x: number, y: number) => { for (let k = 0; k < 3; k++) if (solidAt(x, y + 4 + k * T)) return true; return false; };

  function stepShots(dt: number) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      if (!s) continue; // a poof or Mixo's shift cleared them
      s.life -= dt;
      if (s.homing && s.mine) {
        const f = nearestFoe(700);
        if (f) { const d = Math.atan2(f.y - f.h / 2 - s.y, f.x - s.x), v = Math.hypot(s.vx, s.vy); s.vx += (Math.cos(d) * v - s.vx) * Math.min(1, dt * 9); s.vy += (Math.sin(d) * v - s.vy) * Math.min(1, dt * 9); }
      }
      s.x += s.vx * dt; s.y += s.vy * dt;
      let dead = s.life <= 0;
      const tx = Math.floor(s.x / T), ty = Math.floor(s.y / T);
      if (isSolid(tile(tx, ty))) { if (s.smash && tile(tx, ty) === CRACK) crumble(tx, ty); dead = true; }
      if (!dead && s.mine) {
        for (const f of [...hunters, ...(boss.on ? [boss] : [])]) if ((f === boss || (f as Hunter).out === 'no') && Math.abs(f.x - s.x) < f.w / 2 + s.r && Math.abs(f.y - f.h / 2 - s.y) < f.h / 2 + s.r) { hurtFoe(f, s.hit, s.stun, s.x - s.vx); dead = true; break; }
      } else if (!dead && Math.abs(p.x - s.x) < p.w * 0.42 + s.r * 0.7 && Math.abs(p.y - p.h / 2 - s.y) < p.h * 0.42 + s.r * 0.7) { hurtMe(s.hit, s.x, null); dead = true; }
      if (dead) { emit({ k: 'puff', x: s.x, y: s.y, n: 5, color: s.color, v: 90 }); const at = shots.indexOf(s); if (at >= 0) shots.splice(at, 1); }
    }
  }

  function pickups(dt: number) {
    const cy = p.y - p.h / 2;
    const pull = tune.magnet ? 230 : 0;
    for (let i = snacks.length - 1; i >= 0; i--) {
      const s = snacks[i];
      if (s.back > 0) { s.back -= dt; continue; }
      const dx = p.x - s.x, dy = cy - s.y;
      if (Math.abs(dx) > 260 || Math.abs(dy) > 260) continue;
      if (pull && Math.hypot(dx, dy) < pull) { s.x += dx * dt * 4; s.y += dy * dt * 4; }
      if (Math.abs(dx) < p.w / 2 + 14 && Math.abs(dy) < p.h / 2 + 14) {
        if (p.hp < maxHp()) { p.hp++; emit({ k: 'text', x: s.x, y: s.y - 10, text: '+1 ❤️', color: '#ff9ab0' }); } else emit({ k: 'text', x: s.x, y: s.y - 10, text: 'Yum!', color: '#fff' });
        sound('eat'); emit({ k: 'puff', x: s.x, y: s.y, n: 6, color: '#ffd0a0', v: 80 });
        if (s.back < 0) snacks.splice(i, 1); else s.back = 40;
        quest('eat');
      }
    }
    for (const g of world.gems) {
      if (save.gems.includes(g.id) || (g.ghost && p.sonarT <= 0)) continue;
      if (Math.abs(p.x - g.x) < p.w / 2 + 20 && Math.abs(cy - g.y) < p.h / 2 + 20) {
        save.gems.push(g.id);
        emit({ k: 'gem', id: g.id }); sound('gem'); emit({ k: 'puff', x: g.x, y: g.y, n: 40, color: '#8af0ff', v: 280 }); emit({ k: 'ring', x: g.x, y: g.y, r: 200, color: '#fff' });
        p.hp = maxHp();
        if (save.gems.length >= GEMS_FOR_GATE && tile(ARENA.door, ARENA.y1) === GATE) openGate(true);
        emit({ k: 'save' });
      }
    }
    world.camps.forEach((c, i) => {
      if (i !== save.camp && Math.abs(p.x - c.x) < 46 && Math.abs(p.y - c.y) < 60) { save.camp = i; p.hp = maxHp(); sound('camp'); emit({ k: 'toast', icon: '🔥', text: `Campfire lit: ${c.name}. You’ll come back here.` }); emit({ k: 'save' }); }
    });
  }

  function step(dt: number) {
    state.t += dt;
    stepPlayer(dt);
    pickups(dt);
    for (let i = hunters.length - 1; i >= 0; i--) { stepHunter(hunters[i], dt); if (hunters[i] && hunters[i].out !== 'no' && hunters[i].gone <= 0) hunters.splice(i, 1); }
    stepShots(dt);
    stepBoss(dt);
    for (const w of wild) if (Math.abs(w.x - p.x) < 1500 && Math.abs(w.y - p.y) < 1100) stepWild(w, dt);
    // now and then, something comes hunting
    const human = p.form === HUMAN;
    if (!save.peaceful && !boss.on && !hunters.length && p.x < 386 * T) {
      const near = world.camps.some((c) => Math.abs(c.x - p.x) < 190 && Math.abs(c.y - p.y) < 160);
      if (!near && !p.hideT) state.calm -= dt * (human ? 0.5 : 1);
      if (state.calm <= 0) {
        const h = callHunter();
        // time to look around between hunts (Advanced mode keeps them coming)
        state.calm = h ? (tune.pairs ? 20 + rand() * 16 : 45 + rand() * 30) : 3;
        if (h && tune.pairs) callHunter(h.id, Math.sign(p.x - h.x) || 1);
      }
    }
    const b = biomeAt(Math.floor(p.x / T));
    if (b !== state.biome) { state.biome = b; state.hint = ''; }
  }

  /** The jump key went down. */
  function pressJump() { p.jumpBuf = 0.13; }

  return {
    world, save, fx, state, input, player: p, hunters, shots, wild, snacks, boss, tune,
    step, shift, ability, pressJump, callHunter, nearWild, questOf, locked, hasSecond, maxHp, goCamp, tile, wetAt, blocked, inArena, home: HOME, biomeName: () => (state.biome ? BIOME_NAMES[state.biome] : ''),
    count: () => ANIMALS.length,
  };
}
