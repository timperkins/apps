// Battles for Catch it!: your front pet against a wild pet or a village person's team.
// When your front pet is knocked out the next one in your order comes in.
import { CATCH_RATE, MAX_LEVEL, MAX_SAME, movesFor, RARITY_NAME, SPECIES, statsFor, TYPES, typeMult, xpToNext, type Move } from './data';
import { drawBall, drawCreature, drawPerson, type PersonLook } from './art';
import { sfx } from './audio';

export interface Pet { u: number; s: number; l: number; x: number; h: number }
export interface Bag { balls: number; mega: number; potions: number; supers: number }
export type Result = 'win' | 'lose' | 'caught' | 'ran';

export interface BattleOpts {
  root: HTMLElement;
  team: Pet[]; // in order; changed in place (hp, xp, level)
  foes: Pet[];
  bag: Bag;
  wild: boolean;
  trainer?: { name: string; look: PersonLook };
  bg: { sky: string; ground: string };
  countOf: (sp: number) => number;
  onCatch: (p: Pet) => void;
  onLevel: (p: Pet) => void;
}

export const maxHp = (p: Pet) => statsFor(SPECIES[p.s], p.l).hp;

interface Side { pet: Pet | null; lunge: number; flash: number; fade: number; shake: number; enter: number }
interface Bit { x: number; y: number; vx: number; vy: number; life: number; color: string; r: number }

const wait = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function runBattle(o: BattleOpts): { done: Promise<Result>; stop: () => void } {
  let dead = false;
  const el = document.createElement('div');
  el.className = 'ci-bt';
  el.innerHTML = `
    <canvas class="ci-bt-cv"></canvas>
    <div class="ci-hpbox foe"><div class="ci-hp-name"></div><div class="ci-hp-bar"><i></i></div><div class="ci-hp-dots"></div></div>
    <div class="ci-hpbox me"><div class="ci-hp-name"></div><div class="ci-hp-bar"><i></i></div><div class="ci-hp-num"></div><div class="ci-xp-bar"><i></i></div><div class="ci-hp-dots"></div></div>
    <div class="ci-bt-panel">
      <div class="ci-bt-msg"></div>
      <div class="ci-bt-menu" hidden>
        <div class="ci-moves"></div>
        <div class="ci-acts"></div>
      </div>
      <div class="ci-bt-pick" hidden></div>
    </div>`;
  o.root.appendChild(el);
  const cv = el.querySelector<HTMLCanvasElement>('.ci-bt-cv')!;
  const ctx = cv.getContext('2d')!;
  const msg = el.querySelector<HTMLDivElement>('.ci-bt-msg')!;
  const menu = el.querySelector<HTMLDivElement>('.ci-bt-menu')!;
  const pick = el.querySelector<HTMLDivElement>('.ci-bt-pick')!;
  const me: Side = { pet: null, lunge: 0, flash: 0, fade: 0, shake: 0, enter: 0 };
  const foe: Side = { pet: null, lunge: 0, flash: 0, fade: 0, shake: 0, enter: 0 };
  const bits: Bit[] = [];
  let ball: { x: number; y: number; rot: number; mega: boolean; show: boolean; open: number } | null = null;
  let trainerX = o.trainer ? 1 : -1; // 1 shown, slides out to 0
  let t = 0;
  let last = performance.now();
  let raf = 0;
  let skip: (() => void) | null = null;

  function size() {
    const r = cv.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(1, r.width * dpr);
    cv.height = Math.max(1, r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    el.style.setProperty('--panel', `${el.querySelector<HTMLElement>('.ci-bt-panel')!.offsetHeight}px`);
  }
  const ro = new ResizeObserver(size);
  ro.observe(cv);

  function pos() {
    const W = cv.clientWidth, H = cv.clientHeight;
    const s = Math.min(W * 0.32, H * 0.42);
    return { W, H, s, fx: W * 0.7, fy: H * 0.5, mx: W * 0.28, my: H * 0.95 };
  }

  function frame(now: number) {
    if (dead) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    const { W, H, s, fx, fy, mx, my } = pos();
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, o.bg.sky);
    g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = o.bg.ground;
    ctx.beginPath();
    ctx.ellipse(fx, fy, s * 0.75, s * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(mx, my - s * 0.02, s * 0.85, s * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [side, x, y, sc, face] of [[foe, fx, fy, s * 0.85, -1], [me, mx, my, s, 1]] as const) {
      side.lunge = Math.max(0, side.lunge - dt * 3);
      side.flash = Math.max(0, side.flash - dt * 2.5);
      side.shake = Math.max(0, side.shake - dt * 2);
      side.enter = Math.min(1, side.enter + dt * 3);
      if (!side.pet || side.fade >= 1) continue;
      const lx = Math.sin(side.lunge * Math.PI) * s * 0.25 * face;
      const sx = Math.sin(t * 60) * side.shake * s * 0.05;
      ctx.save();
      ctx.globalAlpha = (1 - side.fade) * (side.flash > 0 && Math.floor(side.flash * 12) % 2 ? 0.25 : 1);
      const sink = side.fade * s * 0.3;
      const pop = side.enter < 1 ? 0.3 + side.enter * 0.7 : 1;
      ctx.translate(x + lx + sx, y + sink);
      ctx.scale(pop, pop);
      drawCreature(ctx, side.pet.s, 0, 0, sc, t, face);
      ctx.restore();
    }
    if (o.trainer && trainerX > 0) {
      ctx.save();
      ctx.globalAlpha = trainerX;
      drawPerson(ctx, o.trainer.look, fx + s * 0.6 + (1 - trainerX) * s, fy - s * 0.05, s * 0.8, 0, 0);
      ctx.restore();
    }
    if (ball?.show) drawBall(ctx, ball.x, ball.y, s * 0.09, ball.mega, ball.rot);
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.life -= dt;
      if (b.life <= 0) { bits.splice(i, 1); continue; }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 300 * dt;
      ctx.globalAlpha = Math.min(1, b.life * 2);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  function burst(side: Side, color: string, n = 18) {
    const { s, fx, fy, mx, my } = pos();
    const [x, y] = side === foe ? [fx, fy - s * 0.4] : [mx, my - s * 0.45];
    for (let i = 0; i < n; i++) bits.push({ x, y, vx: rand(-220, 220), vy: rand(-320, 40), life: rand(0.4, 0.9), color, r: rand(2, 5) });
  }

  function hpBox(which: 'foe' | 'me') {
    const side = which === 'foe' ? foe : me;
    const box = el.querySelector<HTMLDivElement>(`.ci-hpbox.${which}`)!;
    const p = side.pet;
    box.hidden = !p;
    if (!p) return;
    const sp = SPECIES[p.s];
    const max = maxHp(p);
    const frac = Math.max(0, p.h / max);
    box.querySelector('.ci-hp-name')!.innerHTML = `${TYPES[sp.type].icon} <b>${sp.name}</b> <span>Lv ${p.l}</span>${which === 'foe' && o.wild ? ` <em>${o.countOf(p.s) ? '🔴' : ''}</em>` : ''}`;
    const bar = box.querySelector<HTMLElement>('.ci-hp-bar i')!;
    bar.style.width = `${frac * 100}%`;
    bar.style.background = frac > 0.5 ? '#43c35a' : frac > 0.2 ? '#f4c430' : '#e64a3c';
    if (which === 'me') {
      box.querySelector('.ci-hp-num')!.textContent = `${Math.max(0, p.h)} / ${max}`;
      box.querySelector<HTMLElement>('.ci-xp-bar i')!.style.width = `${Math.min(100, (p.x / xpToNext(p.l)) * 100)}%`;
    }
    const list = which === 'foe' ? o.foes : o.team;
    box.querySelector('.ci-hp-dots')!.innerHTML = list.length > 1 ? list.map((q) => `<i class="${q.h > 0 ? '' : 'out'}"></i>`).join('') : '';
  }
  const refresh = () => { hpBox('foe'); hpBox('me'); };

  function say(text: string, ms = 1300) {
    if (dead) return Promise.resolve();
    msg.textContent = text;
    msg.hidden = false;
    menu.hidden = true;
    pick.hidden = true;
    return new Promise<void>((res) => {
      const done = () => { clearTimeout(tm); skip = null; res(); };
      const tm = setTimeout(done, ms);
      skip = done;
    });
  }
  el.querySelector('.ci-bt-panel')!.addEventListener('click', () => { if (skip && !msg.hidden && menu.hidden && pick.hidden) skip(); });

  type Choice = { k: 'move'; m: Move } | { k: 'ball'; mega: boolean } | { k: 'potion'; sup: boolean } | { k: 'switch'; p: Pet } | { k: 'run' };

  function choose(): Promise<Choice> {
    const p = me.pet!;
    const moves = movesFor(SPECIES[p.s], p.l);
    msg.hidden = true;
    pick.hidden = true;
    menu.hidden = false;
    const mv = menu.querySelector<HTMLDivElement>('.ci-moves')!;
    mv.innerHTML = moves
      .map((m, i) => {
        const eff = m.power ? typeMult(m.type, SPECIES[foe.pet!.s].type) : 1;
        return `<button class="ci-move" data-i="${i}" style="--c:${TYPES[m.type].color}"><b>${m.name}</b><span>${TYPES[m.type].icon} ${m.power ? `Power ${m.power}` : 'Heals'}${eff > 1 ? ' · Super!' : eff < 1 ? ' · Weak' : ''}</span><kbd>${i + 1}</kbd></button>`;
      })
      .join('');
    const acts = menu.querySelector<HTMLDivElement>('.ci-acts')!;
    const others = o.team.filter((q) => q !== p && q.h > 0);
    acts.innerHTML = `
      ${o.wild ? `<button data-a="ball" ${o.bag.balls ? '' : 'disabled'}>🔴 Ball ×${o.bag.balls}</button><button data-a="mega" ${o.bag.mega ? '' : 'disabled'}>🔵 Mega ×${o.bag.mega}</button>` : ''}
      <button data-a="potion" ${o.bag.potions ? '' : 'disabled'}>🧃 ×${o.bag.potions}</button>
      <button data-a="super" ${o.bag.supers ? '' : 'disabled'}>🧪 ×${o.bag.supers}</button>
      <button data-a="switch" ${others.length ? '' : 'disabled'}>🔁 Switch</button>
      ${o.wild ? '<button data-a="run">🏃 Run</button>' : ''}`;
    return new Promise((res) => {
      const finish = (c: Choice) => { window.removeEventListener('keydown', onKey); menu.onclick = null; sfx('select'); res(c); };
      const onKey = (e: KeyboardEvent) => {
        const n = Number(e.key);
        if (n >= 1 && n <= moves.length) finish({ k: 'move', m: moves[n - 1] });
        if (e.key.toLowerCase() === 'b' && o.wild && o.bag.balls) finish({ k: 'ball', mega: false });
        if (e.key.toLowerCase() === 'r' && o.wild) finish({ k: 'run' });
      };
      window.addEventListener('keydown', onKey);
      menu.onclick = (e) => {
        const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
        if (!b || b.disabled) return;
        if (b.dataset.i) return finish({ k: 'move', m: moves[Number(b.dataset.i)] });
        const a = b.dataset.a;
        if (a === 'ball' || a === 'mega') finish({ k: 'ball', mega: a === 'mega' });
        else if (a === 'potion' || a === 'super') finish({ k: 'potion', sup: a === 'super' });
        else if (a === 'run') finish({ k: 'run' });
        else if (a === 'switch') {
          window.removeEventListener('keydown', onKey);
          menu.hidden = true;
          pick.hidden = false;
          pick.innerHTML = `<p>Who should go in?</p>${others
            .map((q) => `<button data-u="${q.u}">${SPECIES[q.s].name} <span>Lv ${q.l} · ${q.h}/${maxHp(q)} HP</span></button>`)
            .join('')}<button data-u="-1">Back</button>`;
          pick.onclick = (ev) => {
            const pb = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
            if (!pb) return;
            pick.onclick = null;
            const u = Number(pb.dataset.u);
            if (u < 0) { void choose().then(res); return; }
            sfx('select');
            res({ k: 'switch', p: others.find((q) => q.u === u)! });
          };
        }
      };
    });
  }

  async function attack(from: Side, to: Side, m: Move) {
    const a = from.pet!, d = to.pet!;
    const asp = SPECIES[a.s], dsp = SPECIES[d.s];
    const who = from === me ? asp.name : `${o.wild ? 'Wild ' : ''}${asp.name}`;
    await say(`${who} used ${m.name}!`, 900);
    from.lunge = 1;
    await wait(250);
    if (m.power === 0) {
      const heal = Math.ceil(maxHp(a) * 0.4);
      a.h = Math.min(maxHp(a), a.h + heal);
      burst(from, '#8effa0');
      sfx('heal');
      refresh();
      await say(`${asp.name} feels better!`, 900);
      return;
    }
    if (Math.random() * 100 > m.acc) {
      await say('It missed!', 900);
      return;
    }
    const as = statsFor(asp, a.l), ds = statsFor(dsp, d.l);
    const mult = typeMult(m.type, dsp.type);
    const same = m.type === asp.type ? 1.25 : 1;
    const crit = Math.random() < 1 / 16 ? 1.5 : 1;
    const dmg = Math.max(1, Math.floor(((((2 * a.l) / 5 + 2) * m.power * as.atk) / ds.def / 50 + 2) * mult * same * crit * rand(0.85, 1)));
    d.h = Math.max(0, d.h - dmg);
    to.flash = 1;
    to.shake = 1;
    burst(to, TYPES[m.type].color, mult > 1 ? 30 : 16);
    sfx(mult > 1 ? 'super' : mult < 1 ? 'weak' : 'hit');
    refresh();
    await wait(400);
    if (crit > 1) await say('A big hit!', 800);
    if (mult > 1) await say('It’s super strong!', 900);
    else if (mult < 1) await say('It’s not very strong…', 900);
  }

  function foeMove(): Move {
    const p = foe.pet!;
    const moves = movesFor(SPECIES[p.s], p.l);
    const tgt = SPECIES[me.pet!.s].type;
    const w = moves.map((m) => (m.power === 0 ? (p.h < maxHp(p) * 0.4 ? 45 : 3) : m.power * typeMult(m.type, tgt)));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < moves.length; i++) if ((r -= w[i]) <= 0) return moves[i];
    return moves[0];
  }

  async function sendOut(side: Side, p: Pet, text?: string) {
    side.pet = p;
    side.fade = 0;
    side.enter = 0;
    refresh();
    if (text) await say(text, 1000);
  }

  async function gainXp(p: Pet, beaten: Pet) {
    if (p.l >= MAX_LEVEL) return;
    const sp = SPECIES[beaten.s];
    const gain = Math.max(1, Math.round(beaten.l * (o.wild ? 4 : 6) * (sp.rarity === 'legend' ? 2 : sp.rarity === 'rare' ? 1.3 : 1)));
    p.x += gain;
    refresh();
    await say(`${SPECIES[p.s].name} got ${gain} XP.`, 1000);
    while (p.l < MAX_LEVEL && p.x >= xpToNext(p.l)) {
      p.x -= xpToNext(p.l);
      const before = movesFor(SPECIES[p.s], p.l).map((m) => m.name);
      const oldMax = maxHp(p);
      p.l++;
      p.h += maxHp(p) - oldMax;
      o.onLevel(p);
      sfx('level');
      refresh();
      await say(`${SPECIES[p.s].name} grew to level ${p.l}!`, 1500);
      for (const m of movesFor(SPECIES[p.s], p.l)) if (!before.includes(m.name)) await say(`${SPECIES[p.s].name} learned ${m.name}!`, 1400);
    }
  }

  async function throwBall(mega: boolean): Promise<boolean> {
    const p = foe.pet!;
    const sp = SPECIES[p.s];
    if (mega) o.bag.mega--;
    else o.bag.balls--;
    await say(`You threw a ${mega ? 'Mega Ball' : 'Catch Ball'}!`, 600);
    const { s, fx, fy, mx, my } = pos();
    ball = { x: mx, y: my - s * 0.5, rot: 0, mega, show: true, open: 0 };
    sfx('throw');
    const sx = mx, sy = my - s * 0.5, ex = fx, ey = fy - s * 0.35;
    for (let i = 0; i <= 20; i++) {
      const k = i / 20;
      ball.x = sx + (ex - sx) * k;
      ball.y = sy + (ey - sy) * k - Math.sin(k * Math.PI) * s * 0.6;
      ball.rot = k * 12;
      await wait(22);
    }
    burst(foe, '#ffffff', 20);
    foe.fade = 1;
    for (let i = 0; i <= 10; i++) { ball.y = ey + (fy - s * 0.1 - ey) * (i / 10); await wait(20); }
    const frac = p.h / maxHp(p);
    const rate = CATCH_RATE[sp.rarity];
    const tries = (mega ? 1.9 : 1) * (1 + 2.2 * (1 - frac));
    const chance = Math.min(0.97, 1 - Math.pow(1 - rate, tries));
    const caught = Math.random() < chance;
    const shakes = caught ? 3 : Math.floor(Math.random() * 3);
    for (let i = 0; i < shakes; i++) {
      await wait(350);
      sfx('wobble');
      for (let k = 0; k <= 8; k++) { ball.rot = Math.sin((k / 8) * Math.PI * 2) * 0.5; await wait(25); }
      ball.rot = 0;
    }
    await wait(350);
    if (caught) {
      sfx('catch');
      burst(foe, '#ffe066', 30);
      await say(`Yes! You caught ${sp.name}!`, 1600);
      if (sp.rarity === 'rare' || sp.rarity === 'legend' || sp.rarity === 'starter') await say(`That one is ${RARITY_NAME[sp.rarity]}!`, 1300);
      return true;
    }
    ball.show = false;
    foe.fade = 0;
    foe.enter = 0;
    sfx('fail');
    await say(['Oh no! It broke free!', 'So close!', 'Almost had it!'][shakes] ?? 'It broke free!', 1100);
    return false;
  }

  async function play(): Promise<Result> {
    size();
    refresh();
    let fi = 0;
    if (o.trainer) {
      await say(`${o.trainer.name} wants to battle!`, 1400);
      trainerX = 1;
      for (let i = 0; i < 10; i++) { trainerX -= 0.1; await wait(25); }
      await sendOut(foe, o.foes[0], `${o.trainer.name} sent out ${SPECIES[o.foes[0].s].name}!`);
    } else {
      await sendOut(foe, o.foes[0]);
      const sp = SPECIES[o.foes[0].s];
      await say(`A wild ${sp.name} appeared!${sp.rarity === 'legend' ? ' It glows…' : ''}`, 1400);
    }
    const first = o.team.find((p) => p.h > 0);
    if (!first) return 'lose';
    await sendOut(me, first, `Go, ${SPECIES[first.s].name}!`);
    while (!dead) {
      const c = await choose();
      if (dead) break;
      let foeActs = true;
      if (c.k === 'run') {
        await say('You got away!', 900);
        return 'ran';
      } else if (c.k === 'ball') {
        if (o.countOf(foe.pet!.s) >= MAX_SAME) {
          await say(`You already have ${MAX_SAME} ${SPECIES[foe.pet!.s].name}! That’s the most you can have.`, 2000);
          continue;
        }
        if (await throwBall(c.mega)) {
          o.onCatch(foe.pet!);
          return 'caught';
        }
        if (Math.random() < (SPECIES[foe.pet!.s].rarity === 'legend' ? 0.2 : 0.08)) {
          foe.fade = 1;
          await say(`The wild ${SPECIES[foe.pet!.s].name} ran away!`, 1300);
          return 'ran';
        }
      } else if (c.k === 'potion') {
        const p = me.pet!;
        if (c.sup) o.bag.supers--;
        else o.bag.potions--;
        p.h = c.sup ? maxHp(p) : Math.min(maxHp(p), p.h + 30);
        burst(me, '#8effa0');
        sfx('heal');
        refresh();
        await say(`${SPECIES[p.s].name} feels better!`, 1000);
      } else if (c.k === 'switch') {
        await say(`Come back, ${SPECIES[me.pet!.s].name}!`, 700);
        await sendOut(me, c.p, `Go, ${SPECIES[c.p.s].name}!`);
      } else {
        const mySpd = statsFor(SPECIES[me.pet!.s], me.pet!.l).spd;
        const foeSpd = statsFor(SPECIES[foe.pet!.s], foe.pet!.l).spd;
        const meFirst = mySpd >= foeSpd || Math.random() < 0.1;
        if (meFirst) {
          await attack(me, foe, c.m);
        } else {
          await attack(foe, me, foeMove());
          foeActs = false;
          if (me.pet!.h > 0) await attack(me, foe, c.m);
        }
      }
      // foe knocked out?
      if (foe.pet!.h <= 0) {
        sfx('faint');
        for (let i = 0; i < 10; i++) { foe.fade += 0.1; await wait(30); }
        await say(`${o.wild ? 'The wild ' : ''}${SPECIES[foe.pet!.s].name} was knocked out!`, 1100);
        if (me.pet!.h > 0) await gainXp(me.pet!, foe.pet!);
        fi++;
        if (fi >= o.foes.length) return 'win';
        await sendOut(foe, o.foes[fi], `${o.trainer!.name} sent out ${SPECIES[o.foes[fi].s].name}!`);
        continue;
      }
      if (foeActs && me.pet!.h > 0) await attack(foe, me, foeMove());
      if (me.pet!.h <= 0) {
        sfx('faint');
        for (let i = 0; i < 10; i++) { me.fade += 0.1; await wait(30); }
        await say(`${SPECIES[me.pet!.s].name} was knocked out!`, 1100);
        const next = o.team.find((p) => p.h > 0);
        if (!next) return 'lose';
        await sendOut(me, next, `Go, ${SPECIES[next.s].name}!`);
      }
    }
    return 'ran';
  }

  const stop = () => {
    if (dead) return;
    dead = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    skip?.();
    el.remove();
  };
  const done = play().then((r) => { stop(); return r; });
  return { done, stop };
}
