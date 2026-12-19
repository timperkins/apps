// Dragon land: where the black hole takes you. A big grassy place full of
// dragons. Your rocket lands and your pilot hops out: run around (drag, or
// arrow keys) and the pilot blasts the nearest dragon by itself. Strength
// upgrades (bought in the shop) give more hearts and harder blasts. Green
// dragons chase you, blue ice dragons zoom, red fire dragons spit fireballs.
// Beat them all and the Dragon King comes. Beat him and you beat the game.
//
// Playing together (crew.ts), everyone in the land fights the same dragons:
// the host's DragonWorld runs them and sends the others a snapshot many times
// a second. Playing solo, your own DragonWorld runs here.

import { sfx } from './audio';
import { crew, type Member } from './crew';
import { rocketSvg, type Design } from './rocket';

export interface DragonOpts {
  /** Strength upgrade level, 0 to 3: +1 heart and +1 blast power each. */
  strength: number;
  onWin(): void;
  onExit(): void;
}

type Kind = 'green' | 'blue' | 'red' | 'king';
const KIND_LIST: Kind[] = ['green', 'blue', 'red', 'king'];

interface KindInfo {
  name: string;
  hp: number;
  size: number;
  speed: number;
  body: string;
  belly: string;
  wing: string;
}

const KINDS: Record<Kind, KindInfo> = {
  green: { name: 'Green dragon', hp: 4, size: 1, speed: 1.6, body: '#3fa34d', belly: '#b6e388', wing: '#2a7a37' },
  blue: { name: 'Ice dragon', hp: 3, size: 0.9, speed: 3.2, body: '#4aa8e8', belly: '#d4f1ff', wing: '#2c6fb0' },
  red: { name: 'Fire dragon', hp: 6, size: 1.15, speed: 1.2, body: '#e0453a', belly: '#ffc27a', wing: '#9c2a22' },
  king: { name: 'Dragon King', hp: 40, size: 2.4, speed: 1.4, body: '#7a3fd8', belly: '#ffd23f', wing: '#4a1f9a' },
};

/** The dragons in the land, before the Dragon King comes. */
const WAVE: Kind[] = ['green', 'green', 'green', 'blue', 'blue', 'red', 'red'];

const WORLD = 1300; // the land goes from -WORLD to WORLD both ways
/** Where pilots start and come back to, next to the parked rocket. */
const START = { x: 0, y: 120 };

interface Dragon {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  hit: number; // flashes white when hit
  t: number; // own clock, for flapping and shooting
  face: number; // 1 = looking right, -1 = left
}

interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  bad: boolean; // a dragon's fireball
  power: number;
}

export type DragonEvent =
  | { e: 'shot'; id: string }
  | { e: 'hit'; x: number; y: number }
  | { e: 'boom'; x: number; y: number; k: number }
  | { e: 'ouch'; id: string }
  | { e: 'fire' }
  | { e: 'king' }
  | { e: 'win' };

/** The dragon land as sent to guests: numbers only, to keep it small. */
export interface Snapshot {
  /** Dragons: kind index, x, y, vx, vy, hp, face, t, hit. */
  d: number[][];
  /** Shots: x, y, vx, vy, bad (1/0), power. */
  s: number[][];
  /** The Dragon King has come. */
  k: boolean;
}

interface WPlayer {
  id: string;
  x: number;
  y: number;
  strength: number;
  ko: boolean;
  hurt: number;
  shootT: number;
}

const clamp = (v: number, m = WORLD - 120) => Math.max(-m, Math.min(m, v));
const r1 = (v: number) => Math.round(v * 10) / 10;

/** The dragons, the shots and who gets hit. No drawing. */
export class DragonWorld {
  dragons: Dragon[] = [];
  shots: Shot[] = [];
  kingCame = false;
  /** The Dragon King is beaten. */
  over = false;
  private players = new Map<string, WPlayer>();
  private events: DragonEvent[] = [];

  constructor() {
    this.dragons = WAVE.map((k) => this.spawn(k));
  }

  private spawn(kind: Kind, at?: { x: number; y: number }): Dragon {
    let x = at?.x ?? 0;
    let y = at?.y ?? 0;
    if (!at) {
      do {
        x = (Math.random() * 2 - 1) * (WORLD - 150);
        y = (Math.random() * 2 - 1) * (WORLD - 150);
      } while (Math.hypot(x - START.x, y - START.y) < 600);
    }
    return { kind, x, y, vx: 0, vy: 0, hp: KINDS[kind].hp, hit: 0, t: Math.random() * 10, face: 1 };
  }

  syncPlayers(list: Pick<Member, 'id' | 'x' | 'y' | 'strength' | 'ko'>[]): void {
    const keep = new Set<string>();
    for (const m of list) {
      keep.add(m.id);
      const p = this.players.get(m.id);
      if (p) Object.assign(p, { x: m.x, y: m.y, strength: m.strength, ko: m.ko });
      else this.players.set(m.id, { id: m.id, x: m.x, y: m.y, strength: m.strength, ko: m.ko, hurt: 90, shootT: 0 });
    }
    for (const id of [...this.players.keys()]) if (!keep.has(id)) this.players.delete(id);
  }

  private ouch(p: WPlayer): void {
    if (p.hurt > 0 || p.ko) return;
    p.hurt = 90;
    this.events.push({ e: 'ouch', id: p.id });
  }

  private fireball(d: Dragon, a: number): void {
    const s = KINDS[d.kind].size;
    this.shots.push({ x: d.x + Math.cos(a) * 40 * s, y: d.y + Math.sin(a) * 40 * s, vx: Math.cos(a) * 5, vy: Math.sin(a) * 5, life: 140, bad: true, power: 1 });
    this.events.push({ e: 'fire' });
  }

  private defeat(d: Dragon): void {
    this.dragons = this.dragons.filter((o) => o !== d);
    this.events.push({ e: 'boom', x: d.x, y: d.y, k: KIND_LIST.indexOf(d.kind) });
    if (d.kind === 'king') {
      this.over = true;
      this.events.push({ e: 'win' });
      return;
    }
    if (!this.dragons.length && !this.kingCame) {
      this.kingCame = true;
      // The king lands a little way from the pilots.
      const ps = [...this.players.values()];
      const cx = ps.length ? ps.reduce((s, p) => s + p.x, 0) / ps.length : 0;
      const cy = ps.length ? ps.reduce((s, p) => s + p.y, 0) / ps.length : 0;
      const a = Math.random() * Math.PI * 2;
      this.dragons.push(this.spawn('king', { x: clamp(cx + Math.cos(a) * 650), y: clamp(cy + Math.sin(a) * 650) }));
      this.events.push({ e: 'king' });
    }
  }

  step(dt: number): DragonEvent[] {
    if (this.over) return this.events.splice(0);
    const active = [...this.players.values()].filter((p) => !p.ko);
    for (const p of this.players.values()) if (p.hurt > 0) p.hurt -= dt;

    // Every pilot shoots by itself at the nearest dragon in range.
    for (const p of active) {
      p.shootT -= dt;
      let near: Dragon | null = null;
      let nd = 480;
      for (const d of this.dragons) {
        const dd = Math.hypot(d.x - p.x, d.y - p.y);
        if (dd < nd) {
          nd = dd;
          near = d;
        }
      }
      if (near && p.shootT <= 0) {
        p.shootT = 14;
        const a = Math.atan2(near.y - (p.y - 20), near.x - p.x);
        this.shots.push({ x: p.x, y: p.y - 20, vx: Math.cos(a) * 13, vy: Math.sin(a) * 13, life: 60, bad: false, power: 1 + p.strength });
        this.events.push({ e: 'shot', id: p.id });
      }
    }

    for (const d of this.dragons) {
      const k = KINDS[d.kind];
      d.t += dt / 60;
      if (d.hit > 0) d.hit -= dt;
      // Go after the nearest pilot.
      let tgt: WPlayer | null = null;
      let dist = Infinity;
      for (const p of active) {
        const dd = Math.hypot(p.x - d.x, p.y - d.y);
        if (dd < dist) {
          dist = dd;
          tgt = p;
        }
      }
      const dx = tgt ? tgt.x - d.x : 0;
      const dy = tgt ? tgt.y - d.y : 0;
      dist = tgt ? dist || 1 : Infinity;
      let tx = 0;
      let ty = 0;
      const tick = (every: number) => d.t % every < (dt / 60) * 1.01;
      if (!tgt) {
        tx = Math.cos(d.t * 0.7) * 0.8;
        ty = Math.sin(d.t * 0.9) * 0.8;
      } else if (d.kind === 'red') {
        // Keep away a bit and spit fireballs.
        const want = dist > 360 ? 1 : dist < 260 ? -1 : 0;
        tx = (dx / dist) * want * k.speed + Math.cos(d.t) * 0.8;
        ty = (dy / dist) * want * k.speed + Math.sin(d.t) * 0.8;
        if (dist < 600 && tick(2.2)) this.fireball(d, Math.atan2(dy, dx));
      } else if (d.kind === 'king') {
        const want = dist > 300 ? 1 : 0.2;
        tx = (dx / dist) * want * k.speed;
        ty = (dy / dist) * want * k.speed;
        if (tick(1.8)) {
          const a = Math.atan2(dy, dx);
          const spread = d.hp < KINDS.king.hp / 2 ? [-0.5, -0.25, 0, 0.25, 0.5] : [-0.3, 0, 0.3];
          for (const s of spread) this.fireball(d, a + s);
        }
      } else if (dist < 700) {
        // Chase! Ice dragons zoom in and out.
        const zoom = d.kind === 'blue' ? 0.6 + Math.max(0, Math.sin(d.t * 2)) : 1;
        tx = (dx / dist) * k.speed * zoom;
        ty = (dy / dist) * k.speed * zoom;
      } else {
        tx = Math.cos(d.t * 0.7) * 0.8;
        ty = Math.sin(d.t * 0.9) * 0.8;
      }
      d.vx += (tx - d.vx) * 0.05 * dt;
      d.vy += (ty - d.vy) * 0.05 * dt;
      d.x = clamp(d.x + d.vx * dt);
      d.y = clamp(d.y + d.vy * dt);
      if (Math.abs(d.vx) > 0.2) d.face = d.vx > 0 ? 1 : -1;
      for (const p of active) if (Math.hypot(p.x - d.x, p.y - d.y) < 50 * k.size + 25) this.ouch(p);
    }

    for (const s of this.shots) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.bad) {
        for (const p of active) {
          if (Math.hypot(s.x - p.x, s.y - (p.y - 20)) < 30 && p.hurt <= 0) {
            s.life = 0;
            this.ouch(p);
            break;
          }
        }
        continue;
      }
      for (const d of this.dragons) {
        if (Math.hypot(s.x - d.x, s.y - d.y) < 46 * KINDS[d.kind].size) {
          s.life = 0;
          d.hp -= s.power;
          d.hit = 6;
          this.events.push({ e: 'hit', x: s.x, y: s.y });
          if (d.hp <= 0) this.defeat(d);
          break;
        }
      }
      if (this.over) break;
    }
    this.shots = this.shots.filter((s) => s.life > 0);
    return this.events.splice(0);
  }

  snapshot(): Snapshot {
    return {
      d: this.dragons.map((d) => [KIND_LIST.indexOf(d.kind), r1(d.x), r1(d.y), r1(d.vx), r1(d.vy), d.hp, d.face, r1(d.t), r1(d.hit)]),
      s: this.shots.map((s) => [r1(s.x), r1(s.y), r1(s.vx), r1(s.vy), s.bad ? 1 : 0, s.power]),
      k: this.kingCame,
    };
  }
}

/** A snapshot from the host, moved on by how old it is. */
function fromSnapshot(s: Snapshot, frames: number): { dragons: Dragon[]; shots: Shot[]; kingCame: boolean } {
  const f = Math.min(frames, 12);
  return {
    dragons: s.d.map(([k, x, y, vx, vy, hp, face, t, hit]) => ({
      kind: KIND_LIST[k] ?? 'green',
      x: x + vx * f,
      y: y + vy * f,
      vx,
      vy,
      hp,
      face,
      t: t + f / 60,
      hit: hit - f,
    })),
    shots: s.s.map(([x, y, vx, vy, bad, power]) => ({ x: x + vx * f, y: y + vy * f, vx, vy, life: 1, bad: !!bad, power })),
    kingCame: s.k,
  };
}

function svgImage(svg: string): HTMLImageElement {
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  return img;
}

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export function startDragons(root: HTMLElement, design: Design, opts: DragonOpts): () => void {
  root.innerHTML = `
    <canvas class="fly" id="land"></canvas>
    <div class="fly-top"><div class="hearts" id="hearts"></div></div>
    <p class="bubble fly-say" id="landSay">Whoa! The black hole sent you to a grassy land full of DRAGONS! 🐉 Run near them and you blast them by yourself.</p>
    <div class="fly-btns">
      <button class="wbtn" id="wbtn"><b>W</b> Go home</button>
      <div class="dragons-left" id="left"></div>
    </div>
    <div class="ask" id="ask" hidden><div class="ask-card">
      <p>Do you really want to fly home? The dragons will still be here.</p>
      <div class="row"><button class="go no" id="askNo">No</button><button class="go" id="askYes">Yes, fly!</button></div>
    </div></div>
    <div class="ask" id="over" hidden><div class="ask-card">
      <p id="overText"></p>
      <div class="row" id="overRow"></div>
    </div></div>`;
  const canvas = root.querySelector<HTMLCanvasElement>('#land')!;
  const g = canvas.getContext('2d')!;
  const say = root.querySelector<HTMLElement>('#landSay')!;
  const heartsEl = root.querySelector<HTMLElement>('#hearts')!;
  const leftEl = root.querySelector<HTMLElement>('#left')!;
  const ask = root.querySelector<HTMLElement>('#ask')!;
  const over = root.querySelector<HTMLElement>('#over')!;
  const btn = (id: string) => root.querySelector<HTMLButtonElement>(`#${id}`)!;

  const HEARTS = 5 + opts.strength;
  const parked = svgImage(rocketSvg(design, { engineIn: true, batteries: 2 }));
  const faceImg = design.face
    ? (() => {
        const i = new Image();
        i.src = design.face;
        return i;
      })()
    : null;

  // Grass decorations, made once.
  const deco = Array.from({ length: 260 }, () => ({
    x: (Math.random() * 2 - 1) * (WORLD + 200),
    y: (Math.random() * 2 - 1) * (WORLD + 200),
    k: Math.random(),
    s: 0.7 + Math.random() * 0.6,
  }));

  let x = START.x;
  let y = START.y;
  let vx = 0;
  let vy = 0;
  let walk = 0;
  let faceDir = 1;
  let hearts = HEARTS;
  let hurt = 90;
  let ko = 0; // frames left knocked out (playing together)
  let puffs: Puff[] = [];
  let state: 'play' | 'lost' | 'won' = 'play';
  let shake = 0;
  let lastLeft = '';
  // A guest's last look at the land might be from an earlier visit.
  if (crew.mode === 'guest') crew.remote = null;
  /** Your own dragon land, when playing solo. */
  let local: DragonWorld | null = crew.mode === 'solo' ? new DragonWorld() : null;

  function reset(): void {
    x = START.x;
    y = START.y;
    vx = vy = 0;
    hearts = HEARTS;
    hurt = 60;
    puffs = [];
    state = 'play';
    if (crew.mode === 'host') crew.world = null;
    else local = new DragonWorld();
    drawHearts();
  }

  // Controls: drag like a joystick, or arrow keys.
  const stick = { x: 0, y: 0, on: false };
  let dragFrom: { x: number; y: number } | null = null;
  const keys = new Set<string>();
  const onDown = (e: PointerEvent) => {
    dragFrom = { x: e.clientX, y: e.clientY };
  };
  const onMove = (e: PointerEvent) => {
    if (!dragFrom) return;
    const dx = e.clientX - dragFrom.x;
    const dy = e.clientY - dragFrom.y;
    const len = Math.hypot(dx, dy);
    if (len < 8) return;
    const k = Math.min(1, len / 70);
    stick.x = (dx / len) * k;
    stick.y = (dy / len) * k;
    stick.on = true;
  };
  const onUp = () => {
    dragFrom = null;
    stick.on = false;
  };
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);

  const onKey = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (e.type === 'keydown' && !ask.hidden) {
      if (k === 'escape' || k === 'n') ask.hidden = true;
      if (k === 'enter' || k === 'y') exit();
      return;
    }
    if (e.type === 'keydown' && k === 'w' && state === 'play') {
      sfx.tap();
      ask.hidden = false;
      return;
    }
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      e.preventDefault();
      if (e.type === 'keydown') keys.add(k);
      else keys.delete(k);
    }
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);

  function input(): { x: number; y: number; on: boolean } {
    let kx = 0;
    let ky = 0;
    if (keys.has('arrowleft')) kx -= 1;
    if (keys.has('arrowright')) kx += 1;
    if (keys.has('arrowup')) ky -= 1;
    if (keys.has('arrowdown')) ky += 1;
    if (kx || ky) {
      const l = Math.hypot(kx, ky);
      return { x: kx / l, y: ky / l, on: true };
    }
    return stick;
  }

  btn('wbtn').addEventListener('click', () => {
    if (state !== 'play') return;
    sfx.tap();
    ask.hidden = false;
  });
  btn('askNo').addEventListener('click', () => {
    sfx.tap();
    ask.hidden = true;
  });
  btn('askYes').addEventListener('click', () => exit());

  let gone = false;
  function exit(): void {
    if (gone) return;
    sfx.tap();
    stop();
    opts.onExit();
  }

  function drawHearts(): void {
    heartsEl.innerHTML = Array.from({ length: HEARTS }, (_, i) => `<i class="${i < hearts ? 'on' : ''}">❤️</i>`).join('');
  }

  function drawLeft(dragons: Dragon[], kingCame: boolean): void {
    const n = dragons.length;
    const friends = [...crew.others.values()].filter((o) => o.where === 'dragons').length;
    const team = friends ? ` · 👥 ${friends + 1}` : '';
    const text = kingCame ? (n ? `👑 Beat the Dragon King!${team}` : '') : `🐉 <b>${n}</b> dragon${n === 1 ? '' : 's'} left${team}`;
    if (text !== lastLeft) leftEl.innerHTML = lastLeft = text;
  }

  function poof(px: number, py: number, color: string, n: number, speed = 4): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = Math.random() * speed;
      puffs.push({ x: px, y: py, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color });
    }
  }

  function onEvent(ev: DragonEvent): void {
    if (gone) return;
    switch (ev.e) {
      case 'shot':
        if (ev.id === crew.id) sfx.click();
        break;
      case 'fire':
        sfx.whir();
        break;
      case 'hit':
        sfx.plug();
        poof(ev.x, ev.y, '#fff6a0', 5, 3);
        break;
      case 'boom': {
        const k = KINDS[KIND_LIST[ev.k] ?? 'green'];
        sfx.boom();
        shake = 10;
        poof(ev.x, ev.y, k.body, 40, 7);
        poof(ev.x, ev.y, '#ffd23f', 20, 5);
        if (ev.k !== 3) say.textContent = `${crew.together ? 'Your team beat' : 'You beat'} a ${k.name.toLowerCase()}! 💥`;
        break;
      }
      case 'king':
        sfx.boom();
        shake = 30;
        say.textContent = '👑 RAAAWR! The DRAGON KING is here! Beat him to win the game!';
        break;
      case 'ouch':
        if (ev.id === crew.id) ouch();
        break;
      case 'win':
        if (state === 'won') break;
        state = 'won';
        over.hidden = true;
        say.textContent = '👑 You beat the Dragon King! YOU BEAT THE GAME! 🏆';
        window.setTimeout(() => {
          if (gone) return;
          stop();
          opts.onWin();
        }, 1800);
        break;
    }
  }
  const offEvents = crew.onDragon(onEvent);

  function ouch(): void {
    if (state !== 'play' || ko > 0) return;
    hearts--;
    hurt = 90;
    shake = 14;
    sfx.sad();
    poof(x, y, '#ff6b4a', 14);
    drawHearts();
    if (hearts > 0) return;
    if (crew.together) {
      // With friends you come back after a moment, next to your rocket.
      ko = 180;
      say.textContent = 'Ouch! You got knocked out! 😵 Back in 3 seconds…';
      return;
    }
    state = 'lost';
    say.textContent = 'Oh no! The dragons got you! 😵';
    showOver('Oh no! The dragons got you. Try again?', [
      ['Go home', 'no', () => exit()],
      [
        'Try again!',
        '',
        () => {
          over.hidden = true;
          sfx.ready();
          reset();
          say.textContent = 'Here we go again! Beat those dragons! 🐉';
        },
      ],
    ]);
  }

  function showOver(text: string, buttons: [string, string, () => void][]): void {
    btn('overText').textContent = text;
    const row = btn('overRow');
    row.innerHTML = '';
    for (const [label, cls, fn] of buttons) {
      const b = document.createElement('button');
      b.className = `go ${cls}`;
      b.textContent = label;
      b.addEventListener('click', fn);
      row.append(b);
    }
    over.hidden = false;
  }

  let raf = 0;
  let last = performance.now();

  function frame(now: number): void {
    const dt = Math.min(2.5, (now - last) / 16.67);
    last = now;
    const dpr = devicePixelRatio || 1;
    const W = innerWidth;
    const H = innerHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (ko > 0) {
      ko -= dt;
      if (ko <= 0) {
        hearts = HEARTS;
        hurt = 120;
        x = START.x;
        y = START.y;
        drawHearts();
        sfx.ready();
        say.textContent = 'You’re back! Go help your team! 💪';
      }
    }
    const playing = state === 'play' && ask.hidden && ko <= 0;
    const inp = playing ? input() : { x: 0, y: 0, on: false };

    // The pilot.
    const max = 6;
    vx += ((inp.on ? inp.x * max : vx * 0.9) - vx) * 0.08 * dt;
    vy += ((inp.on ? inp.y * max : vy * 0.9) - vy) * 0.08 * dt;
    x = clamp(x + vx * dt, WORLD - 40);
    y = clamp(y + vy * dt, WORLD - 40);
    const sp = Math.hypot(vx, vy);
    if (sp > 0.4) walk += sp * 0.03 * dt;
    if (Math.abs(vx) > 0.3) faceDir = vx > 0 ? 1 : -1;
    if (hurt > 0) hurt -= dt;
    crew.set({ where: 'dragons', x, y, a: faceDir, strength: opts.strength, ko: ko > 0 || state !== 'play' });
    crew.ease(dt);

    // Which dragon land: yours (solo), the host's (on the host), or the host's snapshot (a guest).
    if (crew.mode === 'solo' && !local) local = new DragonWorld();
    if (crew.mode !== 'solo') local = null;
    if (local && state === 'play') {
      local.syncPlayers([crew.me]);
      for (const e of local.step(dt)) onEvent(e);
    }
    const view =
      local ??
      (crew.mode === 'host'
        ? crew.world
        : crew.remote
          ? fromSnapshot(crew.remote.s, (now - crew.remote.at) / 16.67)
          : null) ?? { dragons: [], shots: [], kingCame: false };
    drawLeft(view.dragons, view.kingCame);

    // Aim the blaster at the nearest dragon.
    let nd = 480;
    for (const d of view.dragons) {
      const dd = Math.hypot(d.x - x, d.y - y);
      if (dd < nd) {
        nd = dd;
        faceDir = d.x >= x ? 1 : -1;
      }
    }

    for (const p of puffs) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= 0.025 * dt;
    }
    puffs = puffs.filter((p) => p.life > 0);

    // Draw.
    let sx = 0;
    let sy = 0;
    if (shake > 0) {
      shake -= dt;
      sx = (Math.random() - 0.5) * shake;
      sy = (Math.random() - 0.5) * shake;
    }
    const cx = W / 2 - x + sx;
    const cy = H / 2 - y + sy;
    drawGround(cx, cy, W, H);
    for (const s of view.shots) {
      g.fillStyle = s.bad ? '#ff7b1c' : '#fff36b';
      g.strokeStyle = s.bad ? '#c42a1a' : '#f0a020';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(s.x + cx, s.y + cy, s.bad ? 12 : 6 + s.power, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    if (parked.complete && parked.naturalWidth) g.drawImage(parked, cx - 32, cy - 150, 64, 150);
    for (const o of crew.others.values()) {
      if (o.where !== 'dragons') continue;
      drawPilot(o.rx + cx, o.ry + cy, {
        moving: Math.hypot(o.x - o.rx, o.y - o.ry) > 2,
        color: o.look.color,
        face: null,
        strength: o.strength,
        dir: o.a >= 0 ? 1 : -1,
        name: o.look.name.trim() || 'Friend',
        ko: o.ko,
      });
    }
    for (const d of view.dragons) drawDragon(d, d.x + cx, d.y + cy);
    for (const p of puffs) {
      g.globalAlpha = Math.max(0, p.life);
      g.fillStyle = p.color;
      g.beginPath();
      g.arc(p.x + cx, p.y + cy, 4 + (1 - p.life) * 6, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;

    // You (blinking after getting hit).
    if (!(hurt > 0 && Math.floor(hurt / 5) % 2))
      drawPilot(W / 2 + sx, H / 2 + sy, {
        moving: sp > 0.4,
        color: design.color,
        face: faceImg,
        strength: opts.strength,
        dir: faceDir,
        ko: ko > 0,
      });

    if (state === 'play') drawArrow(view.dragons, cx, cy, W, H);

    raf = requestAnimationFrame(frame);
  }

  interface PilotLook {
    moving: boolean;
    color: string;
    face: HTMLImageElement | null;
    strength: number;
    dir: number;
    name?: string;
    ko: boolean;
  }

  function drawPilot(px: number, py: number, p: PilotLook): void {
    const step = p.moving ? Math.sin(walk * 6) * 8 : 0;
    g.save();
    g.translate(px, py);
    if (p.ko) {
      g.globalAlpha = 0.45;
      g.rotate(Math.PI / 2);
    }
    g.fillStyle = 'rgba(0,0,0,0.2)';
    g.beginPath();
    g.ellipse(0, 30, 22, 7, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#1d2228';
    g.lineWidth = 3;
    // Legs.
    g.fillStyle = '#2c3038';
    g.beginPath();
    g.roundRect(-11, 8 + step * 0.3, 9, 22 - step * 0.3, 3);
    g.roundRect(2, 8 - step * 0.3, 9, 22 + step * 0.3, 3);
    g.fill();
    // Body (space suit in the rocket's color), bigger when stronger.
    const bulk = 1 + p.strength * 0.08;
    g.fillStyle = p.color;
    g.beginPath();
    g.roundRect(-15 * bulk, -14, 30 * bulk, 26, 8);
    g.fill();
    g.stroke();
    // Arm with a blaster, pointing the way you face.
    g.beginPath();
    g.roundRect(p.dir > 0 ? 10 : -26, -8, 16, 8, 4);
    g.fill();
    g.stroke();
    g.fillStyle = '#5b3fd8';
    g.beginPath();
    g.roundRect(p.dir > 0 ? 24 : -36, -12, 12, 10, 3);
    g.fill();
    g.stroke();
    // Helmet with the face.
    g.fillStyle = '#e9edf2';
    g.beginPath();
    g.arc(0, -30, 20, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.save();
    g.beginPath();
    g.arc(0, -30, 15, 0, Math.PI * 2);
    g.clip();
    if (p.face && p.face.complete && p.face.naturalWidth) {
      g.drawImage(p.face, -15, -45, 30, 30);
    } else {
      g.fillStyle = '#ffd7a8';
      g.fillRect(-15, -45, 30, 30);
      g.fillStyle = '#1d2228';
      g.beginPath();
      g.arc(-5, -33, 2.2, 0, Math.PI * 2);
      g.arc(5, -33, 2.2, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(0, -28, 6, 0.2, Math.PI - 0.2);
      g.stroke();
    }
    g.restore();
    g.restore();
    g.textAlign = 'center';
    if (p.strength > 0) {
      g.font = '12px sans-serif';
      g.fillText('💪'.repeat(p.strength), px, py - 54);
    }
    if (p.name) {
      g.font = "16px 'Lilita One', system-ui, sans-serif";
      g.lineWidth = 4;
      g.strokeStyle = '#1d2228';
      g.strokeText(p.name, px, py + 50);
      g.fillStyle = '#fff';
      g.fillText(p.name, px, py + 50);
    }
  }

  function drawGround(cx: number, cy: number, W: number, H: number): void {
    g.fillStyle = '#2f6b2a';
    g.fillRect(0, 0, W, H);
    // The grassy land, with a darker edge of trees around it.
    g.fillStyle = '#5cc250';
    g.fillRect(-WORLD + cx, -WORLD + cy, WORLD * 2, WORLD * 2);
    // Stripes, like a lawn.
    g.fillStyle = '#54b848';
    for (let i = -WORLD; i < WORLD; i += 160) g.fillRect(-WORLD + cx, i + cy, WORLD * 2, 80);
    for (const o of deco) {
      const px = o.x + cx;
      const py = o.y + cy;
      if (px < -60 || px > W + 60 || py < -60 || py > H + 60) continue;
      const out = Math.abs(o.x) > WORLD || Math.abs(o.y) > WORLD;
      if (out || o.k < 0.18) tree(px, py, o.s);
      else if (o.k < 0.55) flower(px, py, o.k);
      else if (o.k < 0.62) rock(px, py, o.s);
      else tuft(px, py, o.s);
    }
  }

  function tree(px: number, py: number, s: number): void {
    g.fillStyle = '#7a4a22';
    g.fillRect(px - 6 * s, py, 12 * s, 26 * s);
    g.fillStyle = '#2a8a34';
    g.beginPath();
    g.arc(px, py - 8 * s, 30 * s, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#3aa344';
    g.beginPath();
    g.arc(px - 8 * s, py - 16 * s, 16 * s, 0, Math.PI * 2);
    g.fill();
  }
  function flower(px: number, py: number, k: number): void {
    const c = ['#ff5d8f', '#ffd23f', '#ffffff', '#b06bff'][Math.floor(k * 40) % 4];
    g.fillStyle = c;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.beginPath();
      g.arc(px + Math.cos(a) * 5, py + Math.sin(a) * 5, 4, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#ffb020';
    g.beginPath();
    g.arc(px, py, 3, 0, Math.PI * 2);
    g.fill();
  }
  function rock(px: number, py: number, s: number): void {
    g.fillStyle = '#9aa0a6';
    g.beginPath();
    g.ellipse(px, py, 18 * s, 12 * s, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#b8bec4';
    g.beginPath();
    g.ellipse(px - 4 * s, py - 4 * s, 8 * s, 5 * s, 0, 0, Math.PI * 2);
    g.fill();
  }
  function tuft(px: number, py: number, s: number): void {
    g.strokeStyle = '#3e9a36';
    g.lineWidth = 3;
    g.beginPath();
    for (const dx of [-6, 0, 6]) {
      g.moveTo(px + dx * s, py);
      g.lineTo(px + dx * 1.6 * s, py - 12 * s);
    }
    g.stroke();
  }

  function drawDragon(d: Dragon, px: number, py: number): void {
    const k = KINDS[d.kind];
    const s = k.size;
    const flash = d.hit > 0;
    const flap = Math.sin(d.t * (d.kind === 'blue' ? 16 : 10));
    g.save();
    g.translate(px, py);
    // Shadow.
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.beginPath();
    g.ellipse(0, 40 * s, 44 * s, 12 * s, 0, 0, Math.PI * 2);
    g.fill();
    g.scale(d.face * s, s);
    const body = flash ? '#ffffff' : k.body;
    g.lineWidth = 3 / s;
    g.strokeStyle = '#1d2228';
    // Back wing.
    g.fillStyle = flash ? '#eee' : k.wing;
    g.beginPath();
    g.moveTo(-6, -10);
    g.lineTo(-30, -48 - flap * 14);
    g.lineTo(-4, -36 - flap * 8);
    g.lineTo(10, -44 - flap * 14);
    g.closePath();
    g.fill();
    g.stroke();
    // Tail.
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(-24, 4);
    g.quadraticCurveTo(-56, 0, -62, -18 + Math.sin(d.t * 5) * 6);
    g.lineTo(-52, 10);
    g.quadraticCurveTo(-40, 18, -20, 14);
    g.closePath();
    g.fill();
    g.stroke();
    // Tail spike.
    g.fillStyle = flash ? '#fff' : k.belly;
    g.beginPath();
    const ty = -18 + Math.sin(d.t * 5) * 6;
    g.moveTo(-62, ty);
    g.lineTo(-72, ty - 6);
    g.lineTo(-66, ty + 8);
    g.closePath();
    g.fill();
    g.stroke();
    // Legs.
    g.fillStyle = body;
    for (const lx of [-12, 12]) {
      g.beginPath();
      g.roundRect(lx - 6, 14, 12, 22, 4);
      g.fill();
      g.stroke();
    }
    // Body.
    g.fillStyle = body;
    g.beginPath();
    g.ellipse(0, 4, 32, 22, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = flash ? '#fff' : k.belly;
    g.beginPath();
    g.ellipse(6, 10, 18, 11, 0, 0, Math.PI * 2);
    g.fill();
    // Neck and head.
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(16, -8);
    g.lineTo(30, -26);
    g.lineTo(40, -20);
    g.lineTo(28, 2);
    g.closePath();
    g.fill();
    g.beginPath();
    g.ellipse(42, -28, 18, 13, 0.1, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    // Snout.
    g.beginPath();
    g.ellipse(56, -24, 11, 8, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#1d2228';
    g.beginPath();
    g.arc(60, -27, 1.8, 0, Math.PI * 2);
    g.fill();
    // Horns.
    g.fillStyle = flash ? '#fff' : k.belly;
    g.beginPath();
    g.moveTo(34, -38);
    g.lineTo(28, -54);
    g.lineTo(40, -40);
    g.closePath();
    g.fill();
    g.stroke();
    // Angry eye.
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(44, -31, 5.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = d.kind === 'king' ? '#e0453a' : '#1d2228';
    g.beginPath();
    g.arc(46, -31, 3, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#1d2228';
    g.lineWidth = 3 / s;
    g.beginPath();
    g.moveTo(37, -40);
    g.lineTo(50, -35);
    g.stroke();
    // Front wing.
    g.fillStyle = flash ? '#eee' : k.wing;
    g.beginPath();
    g.moveTo(-2, -6);
    g.lineTo(-20, -56 + flap * 16);
    g.lineTo(4, -42 + flap * 10);
    g.lineTo(20, -50 + flap * 16);
    g.lineTo(14, -6);
    g.closePath();
    g.fill();
    g.stroke();
    // A crown for the king.
    if (d.kind === 'king') {
      g.fillStyle = '#ffd23f';
      g.beginPath();
      g.moveTo(32, -40);
      g.lineTo(32, -54);
      g.lineTo(38, -46);
      g.lineTo(43, -58);
      g.lineTo(48, -46);
      g.lineTo(54, -54);
      g.lineTo(54, -40);
      g.closePath();
      g.fill();
      g.stroke();
    }
    // Ice dragons breathe little snowflakes, fire dragons smoke.
    if (d.kind === 'red' || d.kind === 'king') {
      g.fillStyle = 'rgba(255,140,40,0.7)';
      g.beginPath();
      g.arc(70 + Math.sin(d.t * 9) * 3, -24, 4 + Math.sin(d.t * 7) * 2, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();

    // Health bar.
    const bw = 70 * s;
    const bx = px - bw / 2;
    const by = py - 70 * s;
    g.fillStyle = '#1d2228';
    g.fillRect(bx - 2, by - 2, bw + 4, 12);
    g.fillStyle = '#e63946';
    g.fillRect(bx, by, bw, 8);
    g.fillStyle = '#3fd35a';
    g.fillRect(bx, by, (bw * Math.max(0, d.hp)) / k.hp, 8);
  }

  // An arrow at the edge pointing to the nearest dragon when none are on screen.
  function drawArrow(dragons: Dragon[], cx: number, cy: number, W: number, H: number): void {
    let best: Dragon | null = null;
    let bd = Infinity;
    for (const d of dragons) {
      const dd = Math.hypot(d.x - x, d.y - y);
      if (dd < bd) {
        bd = dd;
        best = d;
      }
    }
    if (!best) return;
    const px = best.x + cx;
    const py = best.y + cy;
    if (px > 0 && px < W && py > 0 && py < H) return;
    const a = Math.atan2(py - H / 2, px - W / 2);
    const rx = W / 2 - 50;
    const ry = H / 2 - 110;
    const t = Math.min(rx / Math.abs(Math.cos(a) || 1e-6), ry / Math.abs(Math.sin(a) || 1e-6));
    const ax = W / 2 + Math.cos(a) * t;
    const ay = H / 2 + Math.sin(a) * t;
    g.save();
    g.translate(ax, ay);
    g.rotate(a);
    g.fillStyle = '#ff5d3a';
    g.strokeStyle = '#1d2228';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(22, 0);
    g.lineTo(-10, -16);
    g.lineTo(-10, 16);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
    g.font = '22px sans-serif';
    g.textAlign = 'center';
    g.fillText(best.kind === 'king' ? '👑' : '🐉', ax - Math.cos(a) * 34, ay - Math.sin(a) * 34 + 8);
  }

  function stop(): void {
    if (gone) return;
    gone = true;
    cancelAnimationFrame(raf);
    offEvents();
    canvas.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
  }

  if (crew.together) say.textContent = 'The black hole sent you to the dragon land! 🐉 Fight the dragons with your team!';
  drawHearts();
  sfx.ready();
  raf = requestAnimationFrame(frame);
  return stop;
}
