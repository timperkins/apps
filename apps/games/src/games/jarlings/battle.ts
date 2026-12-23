// The turn-based battle screen: Fight, Bag, Jarlings and Run.
import {
  ELEMS, ITEMS, MOVES, SPECIES_BY_ID, makeMon, markCaught, markSeen, stats, typeMult, xpFor,
  type Mon, type SaveData, type Zone,
} from './data';
import type { Npc } from './map';
import { drawCreature, creatureCanvas } from './draw';
import { play } from './audio';

export type BattleResult = 'win' | 'lose' | 'run' | 'caught';

export interface BattleSetup {
  enemies: Mon[];
  npc?: Npc;
  zone: Zone | 'town';
}

interface Anim { dx: number; dy: number; alpha: number; scale: number; flash: number }
interface Side { mon: Mon; atkStage: number; anim: Anim }

const BG: Record<string, [string, string, string]> = {
  meadow: ['#9fe0ff', '#c8f0ff', '#7cc85a'],
  town: ['#9fe0ff', '#c8f0ff', '#8fd46a'],
  forest: ['#5fa070', '#9fd0a0', '#3f8a40'],
  cave: ['#2a2238', '#4a3e60', '#5a4e70'],
  volcano: ['#5a2a2a', '#c0503a', '#6a5a58'],
};

const name = (m: Mon) => SPECIES_BY_ID[m.sp].name;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function hpColor(f: number) {
  return f > 0.5 ? '#3fd16b' : f > 0.2 ? '#ffc93a' : '#ff4a4a';
}

export function runBattle(root: HTMLElement, setup: BattleSetup, save: SaveData, onDone: (r: BattleResult) => void): () => void {
  const trainer = !!setup.npc;
  const wrap = document.createElement('div');
  wrap.className = 'jb';
  wrap.innerHTML = `
    <div class="jb-field">
      <canvas class="jb-canvas"></canvas>
      <div class="jb-card jb-foe-card"></div>
      <div class="jb-card jb-me-card"></div>
      <div class="jb-balls"></div>
    </div>
    <div class="jb-box">
      <div class="jb-text"></div>
      <div class="jb-actions"></div>
    </div>`;
  root.appendChild(wrap);
  const canvas = wrap.querySelector<HTMLCanvasElement>('.jb-canvas')!;
  const ctx = canvas.getContext('2d')!;
  const textEl = wrap.querySelector<HTMLDivElement>('.jb-text')!;
  const actEl = wrap.querySelector<HTMLDivElement>('.jb-actions')!;
  const foeCard = wrap.querySelector<HTMLDivElement>('.jb-foe-card')!;
  const meCard = wrap.querySelector<HTMLDivElement>('.jb-me-card')!;
  const ballsEl = wrap.querySelector<HTMLDivElement>('.jb-balls')!;

  let alive = true;
  const enemies = setup.enemies;
  let foeIdx = 0;
  const firstUp = save.party.findIndex((m) => m.hp > 0);
  const anim = (): Anim => ({ dx: 0, dy: 0, alpha: 1, scale: 1, flash: 0 });
  const me: Side = { mon: save.party[firstUp], atkStage: 0, anim: anim() };
  const foe: Side = { mon: enemies[0], atkStage: 0, anim: anim() };
  me.anim.dx = -1;
  foe.anim.dx = 1;
  const fought = new Set<Mon>([me.mon]);
  let jar: { x: number; y: number; wobble: number; on: boolean; glow: string } = { x: 0, y: 0, wobble: 0, on: false, glow: '#9ff4ff' };
  let sparkles = 0;

  // ---------- drawing ----------
  let W = 0, H = 0;
  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  function spots() {
    const size = Math.min(W * 0.34, H * 0.44);
    return {
      size,
      foe: { x: W * 0.72 - size / 2, y: H * 0.54 - size },
      me: { x: W * 0.27 - size / 2, y: H * 0.97 - size },
    };
  }

  function drawSide(s: Side, at: { x: number; y: number }, size: number, flip: boolean, t: number) {
    const a = s.anim;
    if (a.alpha <= 0.01 || a.scale <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a.alpha));
    const cx = at.x + size / 2 + a.dx * W * 0.6;
    const cy = at.y + size + a.dy;
    ctx.translate(cx, cy);
    ctx.scale(a.scale, a.scale);
    ctx.translate(-cx, -cy);
    const look = SPECIES_BY_ID[s.mon.sp].look;
    drawCreature(ctx, look, at.x + a.dx * W * 0.6, at.y + a.dy, size, s.mon.hp > 0 ? t : 0, flip);
    if (a.flash > 0) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = `rgba(255,255,255,${a.flash})`;
      ctx.fillRect(at.x - size, at.y - size, size * 3, size * 3);
    }
    ctx.restore();
  }

  function drawJar(x: number, y: number, s: number, wob: number, glow: string) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(wob);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#2a1d33';
    ctx.fillStyle = '#a0703a';
    ctx.fillRect(-s * 0.3, -s * 0.62, s * 0.6, s * 0.16);
    ctx.strokeRect(-s * 0.3, -s * 0.62, s * 0.6, s * 0.16);
    ctx.beginPath();
    ctx.roundRect(-s * 0.4, -s * 0.46, s * 0.8, s * 0.86, s * 0.12);
    ctx.fillStyle = glow;
    ctx.globalAlpha = 0.85;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    ctx.fillRect(-s * 0.28, -s * 0.36, s * 0.1, s * 0.5);
    ctx.restore();
  }

  let raf = 0;
  const t0 = performance.now();
  function frame(now: number) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const t = (now - t0) / 1000;
    const bg = BG[setup.zone] ?? BG.meadow;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, bg[0]);
    g.addColorStop(0.55, bg[1]);
    g.addColorStop(0.56, bg[2]);
    g.addColorStop(1, bg[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const sp = spots();
    // platforms
    ctx.fillStyle = 'rgba(0,0,0,.14)';
    ctx.beginPath(); ctx.ellipse(sp.foe.x + sp.size / 2, sp.foe.y + sp.size * 0.94, sp.size * 0.55, sp.size * 0.13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(sp.me.x + sp.size / 2, sp.me.y + sp.size * 0.94, sp.size * 0.6, sp.size * 0.14, 0, 0, Math.PI * 2); ctx.fill();
    drawSide(foe, sp.foe, sp.size, false, t);
    drawSide(me, sp.me, sp.size, true, t + 1.7);
    if (jar.on) drawJar(jar.x * W, jar.y * H, sp.size * 0.32, jar.wobble, jar.glow);
    if (sparkles > 0) {
      ctx.fillStyle = '#ffe066';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + t * 2;
        const r = sp.size * 0.3 * (1.2 - sparkles);
        ctx.beginPath();
        ctx.arc(jar.x * W + Math.cos(a) * r, jar.y * H + Math.sin(a) * r - sp.size * 0.1, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  raf = requestAnimationFrame(frame);

  function tween(ms: number, f: (p: number) => void) {
    return new Promise<void>((res) => {
      const start = performance.now();
      const step = (now: number) => {
        if (!alive) return res();
        const p = Math.min(1, (now - start) / ms);
        f(p);
        if (p < 1) requestAnimationFrame(step);
        else res();
      };
      requestAnimationFrame(step);
    });
  }

  // ---------- cards ----------
  function card(el: HTMLElement, s: Side, mine: boolean) {
    const st = stats(s.mon);
    const f = Math.max(0, s.mon.hp / st.maxHp);
    const sp = SPECIES_BY_ID[s.mon.sp];
    const caught = save.caught.includes(s.mon.sp);
    const xpF = mine ? Math.min(1, (s.mon.xp - xpFor(s.mon.lvl)) / (xpFor(s.mon.lvl + 1) - xpFor(s.mon.lvl))) : 0;
    el.innerHTML = `
      <div class="jb-card-top"><b>${sp.name}</b>${!mine && !trainer && caught ? '<span class="jb-got" title="You have jarred one">🫙</span>' : ''}<span class="jb-el" style="background:${ELEMS[sp.elem].color}">${ELEMS[sp.elem].icon}</span><span class="jb-lv">Lv${s.mon.lvl}</span></div>
      <div class="jb-hp"><i style="width:${f * 100}%;background:${hpColor(f)}"></i></div>
      ${mine ? `<div class="jb-hpnum">${Math.max(0, Math.ceil(s.mon.hp))} / ${st.maxHp}</div><div class="jb-xp"><i style="width:${xpF * 100}%"></i></div>` : ''}`;
  }
  function cards() {
    card(foeCard, foe, false);
    card(meCard, me, true);
    if (trainer) {
      ballsEl.innerHTML = enemies.map((m, i) => `<span class="${m.hp <= 0 ? 'out' : i === foeIdx ? 'on' : ''}"></span>`).join('');
    }
  }

  // ---------- text and choices ----------
  let advance: (() => void) | null = null;
  function say(text: string, wait = true) {
    textEl.textContent = text;
    actEl.innerHTML = '';
    if (!wait) return Promise.resolve();
    return new Promise<void>((res) => {
      const ms = Math.max(1100, text.length * 38);
      const timer = setTimeout(() => { advance = null; res(); }, ms);
      advance = () => { clearTimeout(timer); advance = null; res(); };
    });
  }
  wrap.querySelector('.jb-box')!.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    advance?.();
  });
  const onKey = (e: KeyboardEvent) => {
    if ((e.key === ' ' || e.key === 'Enter') && advance) { e.preventDefault(); advance(); }
  };
  window.addEventListener('keydown', onKey);

  type Choice = { label: string; sub?: string; cls?: string; style?: string; disabled?: boolean; value: string };
  function choose(prompt: string, list: Choice[], back = false): Promise<string> {
    textEl.textContent = prompt;
    actEl.innerHTML = '';
    actEl.className = `jb-actions${list.length > 4 ? ' many' : ''}`;
    return new Promise((res) => {
      const all = back ? [...list, { label: '◀ Back', value: 'back', cls: 'back' }] : list;
      for (const c of all) {
        const b = document.createElement('button');
        b.className = `jb-btn ${c.cls ?? ''}`;
        if (c.style) b.setAttribute('style', c.style);
        b.disabled = !!c.disabled;
        b.innerHTML = `${c.label}${c.sub ? `<small>${c.sub}</small>` : ''}`;
        b.addEventListener('click', () => { play('tap'); res(c.value); });
        actEl.appendChild(b);
      }
    });
  }

  function partyChoices(filter: (m: Mon, i: number) => boolean, why: (m: Mon) => string = () => ''): Choice[] {
    return save.party.map((m, i) => {
      const st = stats(m);
      return { label: `${name(m)} <em>Lv${m.lvl}</em>`, sub: `${Math.max(0, Math.ceil(m.hp))}/${st.maxHp} HP ${why(m)}`, disabled: !filter(m, i), value: String(i), cls: m.hp <= 0 ? 'fainted' : '' };
    });
  }

  // ---------- battle math ----------
  function damage(att: Side, def: Side, moveId: string) {
    const mv = MOVES[moveId];
    const a = stats(att.mon), d = stats(def.mon);
    const stage = 1 + att.atkStage * 0.5;
    const dSp = SPECIES_BY_ID[def.mon.sp], aSp = SPECIES_BY_ID[att.mon.sp];
    const mult = typeMult(mv.elem, dSp.elem);
    const stab = mv.elem === aSp.elem ? 1.5 : 1;
    const crit = Math.random() < 1 / 16 ? 1.5 : 1;
    const base = (((2 * att.mon.lvl) / 5 + 2) * mv.power * ((a.atk * stage) / d.def)) / 50 + 2;
    const dmg = Math.max(1, Math.floor(base * stab * mult * crit * (0.85 + Math.random() * 0.15)));
    return { dmg, mult, crit: crit > 1 };
  }

  async function animHp(s: Side, to: number) {
    const from = s.mon.hp;
    await tween(450, (p) => {
      s.mon.hp = from + (to - from) * p;
      cards();
    });
    s.mon.hp = Math.round(to);
    cards();
  }

  async function attack(att: Side, def: Side, moveId: string) {
    const mv = MOVES[moveId];
    const mine = att === me;
    await say(`${mine ? '' : trainer ? 'Foe ' : 'Wild '}${name(att.mon)} used ${mv.name}!`);
    const dir = mine ? 1 : -1;
    await tween(160, (p) => { att.anim.dx = dir * 0.06 * Math.sin(p * Math.PI); });
    if (mv.boost) {
      if (att.atkStage >= 3) return say(`${name(att.mon)} can't get any stronger!`);
      att.atkStage++;
      play('levelUp');
      await tween(300, (p) => { att.anim.flash = Math.sin(p * Math.PI) * 0.6; });
      return say(`${name(att.mon)}'s attack went up!`);
    }
    if (Math.random() * 100 >= mv.acc) {
      play('miss');
      return say('It missed!');
    }
    const { dmg, mult, crit } = damage(att, def, moveId);
    play(mult > 1 ? 'superHit' : mult < 1 ? 'weakHit' : 'hit');
    await tween(380, (p) => {
      def.anim.dx = Math.sin(p * Math.PI * 6) * 0.015 * (1 - p);
      def.anim.flash = p < 0.5 ? 0.7 : 0;
    });
    def.anim.dx = 0;
    def.anim.flash = 0;
    await animHp(def, Math.max(0, def.mon.hp - dmg));
    if (crit) await say('A lucky hit!');
    if (mult > 1) await say("It's super strong!");
    else if (mult < 1) await say("It's not very strong...");
    if (mv.drain && att.mon.hp > 0) {
      const max = stats(att.mon).maxHp;
      const heal = Math.min(max - att.mon.hp, Math.ceil(dmg * mv.drain));
      if (heal > 0) {
        await animHp(att, att.mon.hp + heal);
        await say(`${name(att.mon)} sipped back some HP!`);
      }
    }
  }

  function foeMove(): string {
    const f = foe.mon;
    const dEl = SPECIES_BY_ID[me.mon.sp].elem;
    const aEl = SPECIES_BY_ID[f.sp].elem;
    const score = (id: string) => {
      const mv = MOVES[id];
      if (mv.boost) return foe.atkStage < 2 ? 55 : 0;
      return mv.power * typeMult(mv.elem, dEl) * (mv.elem === aEl ? 1.5 : 1) * (mv.acc / 100);
    };
    if (Math.random() < 0.3) return f.moves[Math.floor(Math.random() * f.moves.length)];
    return [...f.moves].sort((a, b) => score(b) - score(a))[0];
  }

  // ---------- leveling ----------
  const toEvolve = new Set<Mon>();
  async function giveXp(m: Mon, amount: number, active: boolean) {
    if (m.lvl >= 50) return;
    m.xp += amount;
    if (active) await say(`${name(m)} got ${amount} XP!`);
    while (m.lvl < 50 && m.xp >= xpFor(m.lvl + 1)) {
      const before = stats(m).maxHp;
      m.lvl++;
      m.hp = Math.min(stats(m).maxHp, m.hp + (stats(m).maxHp - before));
      if (m === me.mon) cards();
      play('levelUp');
      await say(`${name(m)} grew to level ${m.lvl}!`);
      const sp = SPECIES_BY_ID[m.sp];
      for (const [l, mv] of sp.learn) {
        if (l !== m.lvl || m.moves.includes(mv)) continue;
        if (m.moves.length < 4) {
          m.moves.push(mv);
          await say(`${name(m)} learned ${MOVES[mv].name}!`);
        } else {
          const weakest = [...m.moves].sort((a, b) => MOVES[a].power - MOVES[b].power)[0];
          m.moves[m.moves.indexOf(weakest)] = mv;
          await say(`${name(m)} forgot ${MOVES[weakest].name} and learned ${MOVES[mv].name}!`);
        }
      }
      if (sp.evolve && m.lvl >= sp.evolve.at) toEvolve.add(m);
    }
    if (m === me.mon) cards();
  }

  async function foeFainted() {
    play('faint');
    await tween(500, (p) => { foe.anim.dy = p * 40; foe.anim.alpha = 1 - p; });
    await say(`${trainer ? 'Foe' : 'Wild'} ${name(foe.mon)} fainted!`);
    const sp = SPECIES_BY_ID[foe.mon.sp];
    const xp = Math.max(1, Math.floor(((sp.xp * foe.mon.lvl) / 6) * (trainer ? 1.5 : 1)));
    for (const m of save.party) {
      if (m.hp <= 0) continue;
      // fighting something stronger teaches a lot, so catching up takes fewer battles
      const share = Math.ceil((fought.has(m) ? xp : xp / 2) * (m.lvl < foe.mon.lvl ? 1.7 : 1.25));
      await giveXp(m, share, m === me.mon);
    }
    if (save.party.some((m) => m !== me.mon && m.hp > 0)) await say('Your other Jarlings got some XP too!');
    if (!trainer) {
      const coins = 4 + foe.mon.lvl * 2;
      save.coins += coins;
      await say(`You found ${coins} coins!`);
    }
  }

  async function sendOut(s: Side, m: Mon, mine: boolean) {
    s.mon = m;
    s.atkStage = 0;
    s.anim = { dx: mine ? -0.5 : 0.5, dy: 0, alpha: 1, scale: 1, flash: 0 };
    cards();
    await tween(350, (p) => { s.anim.dx = (mine ? -0.5 : 0.5) * (1 - p); });
    s.anim.dx = 0;
  }

  async function chooseSwap(forced: boolean): Promise<boolean> {
    const v = await choose(forced ? 'Who will you send out?' : 'Swap to which Jarling?', partyChoices((m) => m.hp > 0 && m !== me.mon), !forced);
    if (v === 'back') return false;
    const m = save.party[+v];
    if (!forced) {
      await say(`Come back, ${name(me.mon)}!`);
      await tween(250, (p) => { me.anim.dx = -0.5 * p; });
    }
    fought.add(m);
    await sendOut(me, m, true);
    await say(`Go, ${name(m)}!`);
    return true;
  }

  async function useItem(): Promise<'used' | 'back' | 'caught'> {
    const ids = Object.keys(ITEMS).filter((k) => (save.bag[k] ?? 0) > 0);
    if (!ids.length) {
      await say('Your bag is empty! Buy things at the shop in town.');
      return 'back';
    }
    const v = await choose('Use which item?', ids.map((k) => ({
      label: `${ITEMS[k].icon} ${ITEMS[k].name}`, sub: `x${save.bag[k]}`, value: k,
      disabled: ITEMS[k].kind === 'jar' && trainer,
    })), true);
    if (v === 'back') return 'back';
    const it = ITEMS[v];
    if (it.kind === 'jar') return (await throwJar(v)) ? 'caught' : 'used';
    const pick = await choose(it.kind === 'revive' ? 'Wake up which Jarling?' : 'Give it to which Jarling?',
      partyChoices((m) => (it.kind === 'revive' ? m.hp <= 0 : m.hp > 0 && m.hp < stats(m).maxHp)), true);
    if (pick === 'back') return 'back';
    const m = save.party[+pick];
    save.bag[v]--;
    const max = stats(m).maxHp;
    play('heal');
    if (it.kind === 'revive') {
      m.hp = Math.ceil(max * it.amount);
      await say(`${name(m)} woke up!`);
    } else {
      const to = Math.min(max, m.hp + it.amount);
      if (m === me.mon) await animHp(me, to);
      else m.hp = to;
      await say(`${name(m)} feels better!`);
    }
    cards();
    return 'used';
  }

  async function throwJar(id: string): Promise<boolean> {
    save.bag[id]--;
    const it = ITEMS[id];
    const sp = spots();
    await say(`You threw a ${it.name}!`, false);
    play('jar');
    jar = { x: 0.2, y: 0.8, wobble: 0, on: true, glow: id === 'superJar' ? '#ffb0f0' : '#9ff4ff' };
    const tx = (sp.foe.x + sp.size / 2) / W, ty = (sp.foe.y + sp.size * 0.8) / H;
    await tween(550, (p) => {
      jar.x = 0.2 + (tx - 0.2) * p;
      jar.y = 0.8 + (ty - 0.8) * p - Math.sin(p * Math.PI) * 0.3;
      jar.wobble = p * Math.PI * 4;
    });
    jar.wobble = 0;
    await tween(350, (p) => { foe.anim.scale = 1 - p; foe.anim.flash = p; });
    const st = stats(foe.mon);
    const rate = SPECIES_BY_ID[foe.mon.sp].catchRate;
    const a = ((3 * st.maxHp - 2 * foe.mon.hp) * rate * it.amount) / (3 * st.maxHp);
    const chance = Math.min(1, (a / 255) * 1.3 + 0.03);
    const got = Math.random() < chance;
    const wobbles = got ? 3 : Math.floor(Math.random() * 3);
    for (let i = 0; i < wobbles; i++) {
      await sleep(250);
      play('wobble');
      await tween(400, (p) => { jar.wobble = Math.sin(p * Math.PI * 2) * 0.35; });
    }
    await sleep(300);
    if (got) {
      play('caught');
      await tween(700, (p) => { sparkles = p; });
      sparkles = 0;
      markCaught(save, foe.mon.sp);
      await say(`Yay! You jarred ${name(foe.mon)}!`);
      const m = foe.mon;
      m.xp = Math.max(m.xp, xpFor(m.lvl));
      if (save.party.length < 6) {
        save.party.push(m);
        await say(`${name(m)} joined your team!`);
      } else {
        save.den.push(m);
        await say(`Your team is full, so ${name(m)} went to the Den at your house.`);
      }
      jar.on = false;
      return true;
    }
    play('escape');
    jar.on = false;
    await tween(250, (p) => { foe.anim.scale = p; foe.anim.flash = 1 - p; });
    foe.anim.flash = 0;
    await say(['Oh no! It popped out!', 'Argh! So close!', 'It wiggled free!'][wobbles]);
    return false;
  }

  // ---------- the main loop ----------
  async function main(): Promise<BattleResult> {
    markSeen(save, foe.mon.sp);
    cards();
    meCard.style.visibility = 'hidden';
    play('encounter');
    await tween(500, (p) => { foe.anim.dx = 1 - p; });
    if (trainer) {
      await say(`${setup.npc!.name}: ${setup.npc!.hello}`);
      await say(`${setup.npc!.name} sends out ${name(foe.mon)}!`);
    } else {
      await say(`A wild ${name(foe.mon)} jumped out!`);
    }
    meCard.style.visibility = '';
    await sendOut(me, me.mon, true);
    await say(`Go, ${name(me.mon)}!`);

    for (;;) {
      // ----- pick an action -----
      let act = '';
      while (!act) {
        const v = await choose(`What will ${name(me.mon)} do?`, [
          { label: '⚔️ Fight', value: 'fight', cls: 'fight' },
          { label: '🎒 Bag', value: 'bag', cls: 'bag' },
          { label: '🐾 Jarlings', value: 'swap', cls: 'swap' },
          { label: '🏃 Run', value: 'run', cls: 'run' },
        ]);
        if (v === 'fight') {
          const mv = await choose('Pick a move!', me.mon.moves.map((id) => {
            const m = MOVES[id];
            const mult = typeMult(m.elem, SPECIES_BY_ID[foe.mon.sp].elem);
            const hint = m.boost ? 'Power up' : `Power ${m.power}${m.quick ? ' · Quick' : ''}${m.drain ? ' · Heals' : ''}`;
            const tag = m.boost ? '' : mult > 1 ? ' · <b class="good">Super!</b>' : mult < 1 ? ' · <b class="bad">Weak</b>' : '';
            return { label: `${ELEMS[m.elem].icon} ${m.name}`, sub: hint + tag, value: id, style: `--el:${ELEMS[m.elem].color}`, cls: 'move' };
          }), true);
          if (mv !== 'back') act = mv;
        } else if (v === 'bag') {
          const r = await useItem();
          if (r === 'caught') return 'caught';
          if (r === 'used') act = '#item';
        } else if (v === 'swap') {
          if (!save.party.some((m) => m.hp > 0 && m !== me.mon)) await say('There is nobody else who can battle!');
          else if (await chooseSwap(false)) act = '#swap';
        } else if (v === 'run') {
          if (trainer) {
            await say("You can't run from a Ranger battle!");
            continue;
          }
          const ok = stats(me.mon).spd >= stats(foe.mon).spd || Math.random() < 0.6;
          if (ok) {
            play('escape');
            await say('You got away safely!');
            return 'run';
          }
          await say("Couldn't get away!");
          act = '#run';
        }
      }

      // ----- do the turn -----
      const myMove = act.startsWith('#') ? null : act;
      const theirMove = foeMove();
      let meFirst = true;
      if (myMove) {
        const a = MOVES[myMove], b = MOVES[theirMove];
        if (!!a.quick !== !!b.quick) meFirst = !!a.quick;
        else meFirst = stats(me.mon).spd >= stats(foe.mon).spd || (stats(me.mon).spd === stats(foe.mon).spd && Math.random() < 0.5);
      } else meFirst = true;

      const order: [Side, Side, string | null][] = meFirst ? [[me, foe, myMove], [foe, me, theirMove]] : [[foe, me, theirMove], [me, foe, myMove]];
      for (const [att, def, mv] of order) {
        if (!mv || att.mon.hp <= 0 || def.mon.hp <= 0) continue;
        await attack(att, def, mv);
        if (def.mon.hp <= 0) break;
      }

      // ----- faints -----
      if (foe.mon.hp <= 0) {
        await foeFainted();
        foeIdx++;
        if (foeIdx >= enemies.length) return 'win';
        const next = enemies[foeIdx];
        markSeen(save, next.sp);
        cards();
        await say(`${setup.npc!.name} sends out ${name(next)}!`);
        fought.clear();
        fought.add(me.mon);
        await sendOut(foe, next, false);
      }
      if (me.mon.hp <= 0) {
        play('faint');
        await tween(500, (p) => { me.anim.dy = p * 40; me.anim.alpha = 1 - p; });
        await say(`${name(me.mon)} fainted!`);
        if (!save.party.some((m) => m.hp > 0)) return 'lose';
        await chooseSwap(true);
      }
    }
  }

  async function evolveAll() {
    for (const m of toEvolve) {
      const sp = SPECIES_BY_ID[m.sp];
      if (!sp.evolve || m.hp < 0) continue;
      const to = SPECIES_BY_ID[sp.evolve.to];
      const ov = document.createElement('div');
      ov.className = 'jb-evolve';
      ov.innerHTML = `<div class="jb-evo-pic"></div><p>What? ${sp.name} is evolving!</p>`;
      const pic = ov.querySelector<HTMLDivElement>('.jb-evo-pic')!;
      pic.appendChild(creatureCanvas(sp.look, 180));
      wrap.appendChild(ov);
      play('evolve');
      await sleep(1600);
      pic.classList.add('glow');
      await sleep(900);
      const before = stats(m).maxHp;
      m.sp = to.id;
      m.hp += stats(m).maxHp - before;
      markCaught(save, to.id);
      pic.innerHTML = '';
      pic.appendChild(creatureCanvas(to.look, 180));
      pic.classList.remove('glow');
      ov.querySelector('p')!.textContent = `${sp.name} evolved into ${to.name}!`;
      play('levelUp');
      await sleep(2400);
      ov.remove();
    }
  }

  void (async () => {
    let r: BattleResult = await main();
    if (!alive) return;
    if (r === 'win' && trainer) {
      const n = setup.npc!;
      play('win');
      await say(`You beat ${n.name}!`);
      await say(`${n.name}: ${n.after ?? 'Good battle!'}`);
      if (!save.beaten.includes(n.id)) {
        save.coins += n.prize ?? 0;
        await say(`You got ${n.prize ?? 0} coins!`);
      } else {
        const p = Math.floor((n.prize ?? 0) / 4);
        save.coins += p;
        await say(`You got ${p} coins!`);
      }
    }
    if (r === 'lose') {
      play('lose');
      await say('All your Jarlings fainted! You hurry back to the Glow Well...');
    }
    await evolveAll();
    if (!alive) return;
    if (r === 'caught') r = 'win';
    onDone(r);
  })();

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', onKey);
    wrap.remove();
  };
}

/** A fresh trainer team. */
export function trainerTeam(npc: Npc, rematch: boolean): Mon[] {
  return (npc.team ?? []).map(([sp, l]) => makeMon(sp, rematch ? l + 4 : l));
}
