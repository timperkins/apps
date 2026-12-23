import {
  CONTEST,
  FLAVORS,
  FROSTINGS,
  INGREDIENTS,
  MAX_LAYERS,
  MAX_TOPPINGS,
  STIRS,
  TIME_LIMIT,
  TOPPINGS,
  doneness,
  drawCake,
  emptyCake,
  ovenFor,
  recipeFor,
  toppingSpot,
  wishFor,
  type Cake,
  type Doneness,
} from './cake';
import { sfx } from './audio';

// Your kitchen: pick a flavor, add the ingredients in order, stir, bake, then decorate and serve.
// Repeat the first four for each layer. The clock runs the whole time.

export type Stage = 'flavor' | 'mix' | 'stir' | 'bake' | 'next' | 'deco' | 'served';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const PANELS: Record<Stage, string> = {
  flavor: 'p-flavor',
  mix: 'p-mix',
  stir: 'p-stir',
  bake: 'p-bake',
  next: 'p-next',
  deco: 'p-deco',
  served: 'p-served',
};

const SAYS: Record<Doneness, string> = {
  perfect: 'Perfect! ✨',
  golden: 'Golden! 👍',
  light: 'A bit pale…',
  dark: 'A bit dark…',
  raw: 'Still gooey! 😬',
  burnt: 'Burnt! 🔥',
};

export interface KitchenOpts {
  seed: number;
  onServe: (cake: Cake) => void;
}

export class Kitchen {
  readonly seed: number;
  cake: Cake = emptyCake();
  stage: Stage = 'flavor';
  private onServe: (c: Cake) => void;
  private t0 = 0;
  private raf = 0;
  private running = false;
  /** the layer being made now */
  private flavor = 0;
  private mistakes = 0;
  private added = 0;
  private stirs = 0;
  private bakeStart = 0;
  private topping = 0;
  private dirty = true;
  private cleanup: (() => void)[] = [];

  constructor(opts: KitchenOpts) {
    this.seed = opts.seed;
    this.onServe = opts.onServe;
  }

  start() {
    this.running = true;
    this.t0 = performance.now();
    this.buildStatic();
    this.go('flavor');
    const loop = () => {
      if (!this.running) return;
      this.frame();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    const onResize = () => (this.dirty = true);
    addEventListener('resize', onResize);
    this.cleanup.push(() => removeEventListener('resize', onResize));
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    for (const f of this.cleanup.splice(0)) f();
  }

  /** Seconds left on the clock. */
  timeLeft() {
    return Math.max(0, TIME_LIMIT - (performance.now() - this.t0) / 1000);
  }

  // ---- the panels ----

  private buildStatic() {
    const wish = wishFor(this.seed);
    $('wish').innerHTML = '';
    const bits = [
      `${FLAVORS[wish.flavor].emoji} ${FLAVORS[wish.flavor].name} cake`,
      `<i style="background:${FROSTINGS[wish.frost].color}"></i>${FROSTINGS[wish.frost].name} frosting`,
      `${TOPPINGS[wish.top]} on top`,
    ];
    $('wish').innerHTML = CONTEST.secret ? '<b>👩‍🍳 What did the judge want again?</b>' : `<b>👩‍🍳 The judge wants:</b> ${bits.map(b => `<span>${b}</span>`).join('')}`;

    const fl = $('flavors');
    fl.innerHTML = '';
    FLAVORS.forEach((f, i) => {
      const b = document.createElement('button');
      b.className = 'tile';
      b.style.setProperty('--c', f.color);
      b.innerHTML = `<span class="e">${f.emoji}</span><span>${f.name}</span>`;
      b.onclick = () => {
        if (this.stage !== 'flavor') return;
        this.flavor = i;
        sfx.pop();
        this.go('mix');
      };
      fl.append(b);
    });

    const fr = $('frostings');
    fr.innerHTML = '';
    FROSTINGS.forEach((f, i) => {
      const b = document.createElement('button');
      b.className = 'swatch big-swatch';
      b.style.background = f.color;
      b.setAttribute('aria-label', `${f.name} frosting`);
      b.onclick = () => {
        this.cake.frost = this.cake.frost === i ? -1 : i;
        sfx.splat();
        this.paintDeco();
        this.dirty = true;
      };
      fr.append(b);
    });

    const tp = $('toppings');
    tp.innerHTML = '';
    TOPPINGS.forEach((t, i) => {
      const b = document.createElement('button');
      b.className = 'top-btn';
      b.textContent = t;
      b.onclick = () => {
        this.topping = i;
        this.paintDeco();
      };
      tp.append(b);
    });

    $('stir-btn').onclick = () => this.stir();
    $('take-out').onclick = () => this.takeOut();
    $('another').onclick = () => this.go('flavor');
    $('decorate').onclick = () => this.go('deco');
    $('undo').onclick = () => {
      this.cake.tops.pop();
      this.dirty = true;
      this.paintDeco();
    };
    $('serve').onclick = () => this.serve();

    const canvas = $<HTMLCanvasElement>('cake');
    const onTap = (e: PointerEvent) => {
      if (this.stage !== 'deco') return;
      if (this.cake.tops.length >= MAX_TOPPINGS) {
        $('deco-msg').textContent = 'That’s a lot of toppings! Time to serve.';
        return;
      }
      const r = canvas.getBoundingClientRect();
      const spot = toppingSpot(this.cake, e.clientX - r.left, e.clientY - r.top, r.width, r.height);
      if (!spot) {
        $('deco-msg').textContent = 'Tap on the cake!';
        return;
      }
      this.cake.tops.push([this.topping, Math.round(spot[0] * 1000) / 1000, Math.round(spot[1] * 1000) / 1000]);
      sfx.plop();
      this.dirty = true;
      this.paintDeco();
    };
    canvas.addEventListener('pointerdown', onTap);
    this.cleanup.push(() => canvas.removeEventListener('pointerdown', onTap));
  }

  private go(stage: Stage) {
    this.stage = stage;
    for (const [s, id] of Object.entries(PANELS)) $(id).hidden = s !== stage;
    const n = this.cake.layers.length;
    $('layer-max').textContent = `/${MAX_LAYERS}`;
    $('layer-n').textContent = String(Math.min(n + (stage === 'flavor' || stage === 'mix' || stage === 'stir' || stage === 'bake' ? 1 : 0), MAX_LAYERS));
    if (stage === 'flavor') {
      $('flavor-title').textContent = n ? `Layer ${n + 1}: pick a flavor` : 'Pick a flavor for your cake';
    } else if (stage === 'mix') {
      this.mistakes = 0;
      this.added = 0;
      this.paintMix();
    } else if (stage === 'stir') {
      this.stirs = 0;
      this.paintStir();
    } else if (stage === 'bake') {
      this.bakeStart = performance.now();
      const { c, w } = ovenFor(this.seed, n);
      const zone = $('zone');
      zone.style.left = `${(c - w) * 100}%`;
      zone.style.width = `${w * 200}%`;
      const sweet = $('sweet');
      sweet.style.left = `${(c - w * 0.35) * 100}%`;
      sweet.style.width = `${w * 70}%`;
      sfx.oven();
    } else if (stage === 'next') {
      const can = n < MAX_LAYERS && this.timeLeft() > 12;
      $('another').hidden = !can;
      $('next-help').textContent = can ? 'Bigger cakes score more. Add a layer, or start decorating.' : n >= MAX_LAYERS ? `${n} layers, wow! Now make it fancy.` : 'Hurry, time to decorate!';
    } else if (stage === 'deco') {
      $('deco-msg').textContent = 'Pick a frosting, then tap toppings onto the cake.';
      this.paintDeco();
    }
    this.dirty = true;
  }

  private paintMix() {
    const n = this.cake.layers.length;
    const { order, buttons } = recipeFor(this.seed, n);
    const card = $('recipe');
    card.innerHTML = '';
    order.forEach((ing, i) => {
      const s = document.createElement('span');
      s.className = 'step' + (i < this.added ? ' done' : i === this.added ? ' now' : '');
      s.textContent = INGREDIENTS[ing].emoji;
      card.append(s);
    });
    const grid = $('ingredients');
    grid.innerHTML = '';
    for (const ing of buttons) {
      const b = document.createElement('button');
      b.className = 'tile';
      b.innerHTML = `<span class="e">${INGREDIENTS[ing].emoji}</span><span>${INGREDIENTS[ing].name}</span>`;
      b.onclick = () => this.addIngredient(ing, b);
      grid.append(b);
    }
    $('mix-msg').textContent = this.mistakes ? `Oops ×${this.mistakes}` : 'Add them in this order!';
  }

  private addIngredient(ing: number, btn: HTMLElement) {
    if (this.stage !== 'mix') return;
    const { order } = recipeFor(this.seed, this.cake.layers.length);
    if (order[this.added] === ing) {
      this.added++;
      sfx.pop();
      if (this.added >= order.length) {
        this.go('stir');
        return;
      }
      const steps = $('recipe').children;
      for (let i = 0; i < steps.length; i++) steps[i].className = 'step' + (i < this.added ? ' done' : i === this.added ? ' now' : '');
    } else {
      this.mistakes++;
      sfx.oops();
      btn.classList.remove('shake');
      void btn.offsetWidth;
      btn.classList.add('shake');
      $('mix-msg').textContent = `Oops ×${this.mistakes}`;
    }
  }

  private paintStir() {
    $('stir-fill').style.width = `${(this.stirs / STIRS) * 100}%`;
    $('bowl').style.transform = `rotate(${this.stirs * 36}deg)`;
  }

  private stir() {
    if (this.stage !== 'stir') return;
    this.stirs++;
    sfx.stir();
    this.paintStir();
    if (this.stirs >= STIRS) setTimeout(() => this.stage === 'stir' && this.go('bake'), 180);
  }

  private ovenPos() {
    return Math.min(1, (performance.now() - this.bakeStart) / CONTEST.bake);
  }

  private takeOut() {
    if (this.stage !== 'bake') return;
    const b = Math.round(this.ovenPos() * 1000) / 1000;
    const i = this.cake.layers.length;
    this.cake.layers.push({ f: this.flavor, m: this.mistakes, b });
    const d = doneness(this.seed, i, b);
    $('next-title').textContent = SAYS[d];
    if (d === 'perfect' || d === 'golden') sfx.ding();
    else if (d === 'burnt') sfx.burnt();
    else sfx.meh();
    this.go('next');
  }

  private paintDeco() {
    $('frostings')
      .querySelectorAll<HTMLElement>('.swatch')
      .forEach((b, i) => b.classList.toggle('on', i === this.cake.frost));
    $('toppings')
      .querySelectorAll<HTMLElement>('.top-btn')
      .forEach((b, i) => b.classList.toggle('on', i === this.topping));
    $('undo').hidden = !this.cake.tops.length;
    $('top-count').textContent = this.cake.tops.length ? `${this.cake.tops.length} topping${this.cake.tops.length > 1 ? 's' : ''}` : '';
  }

  private serve() {
    if (this.stage === 'served') return;
    this.cake.left = Math.round(this.timeLeft() * 10) / 10;
    this.go('served');
    sfx.serve();
    this.onServe(this.cake);
  }

  /** Time's up: whatever's on the plate gets judged. */
  private timeUp() {
    if (this.stage === 'served') return;
    // an unbaked layer in the oven comes out as it is
    if (this.stage === 'bake') {
      this.cake.layers.push({ f: this.flavor, m: this.mistakes, b: Math.round(this.ovenPos() * 1000) / 1000 });
    }
    this.cake.left = 0;
    this.go('served');
    sfx.buzzer();
    this.onServe(this.cake);
  }

  // ---- every frame ----

  private lastSec = -1;

  private frame() {
    const left = this.timeLeft();
    if (this.stage !== 'served') {
      const sec = Math.ceil(left);
      $('clock').textContent = String(sec);
      $('clock').parentElement!.classList.toggle('hot', left < 15);
      if (sec !== this.lastSec && sec <= 5 && sec > 0) sfx.tick();
      this.lastSec = sec;
      if (left <= 0) this.timeUp();
    }
    if (this.stage === 'bake') {
      const p = this.ovenPos();
      $('needle').style.left = `${p * 100}%`;
      if (p >= 1) this.takeOut();
    }
    if (this.dirty) this.draw();
  }

  private draw() {
    this.dirty = false;
    const canvas = $<HTMLCanvasElement>('cake');
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const making = ['flavor', 'mix', 'stir', 'bake'].includes(this.stage) && this.cake.layers.length < MAX_LAYERS;
    drawCake(ctx, this.cake, this.seed, w, h, { ghost: making ? 1 : 0 });
  }

  /** For the room: which step you're on and how many layers are done. */
  progress(): [Stage, number] {
    return [this.stage, this.cake.layers.length];
  }
}
