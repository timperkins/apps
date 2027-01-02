// Squeeze Street: a lemonade stand that only sells while somebody stands on its circle. That's you, until you can hire
// a helper. Then it's more stands, lemon pickers, a whole factory and a rocket. The rules are in sim.ts, prices and
// places in data.ts, the 3D in render.ts and models.ts.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { onCharacterChange } from '../../hub/character';
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { giftBox } from '../../net/gifts';
import { onBoost, pile } from '../../hub/boosts';
import { together } from '../../net/together';
import { makeAudio } from './audio';
import { BUILD, BUILDS, CREW, fmt, STANDS, TOWNS, UPS, type BuildId, type UpId } from './data';
import { Render, type Guest } from './render';
import { padPos, Sim, type PadKey, type Save } from './sim';

const ID = 'squeeze-street', SAVE_KEY = 'squeeze-street-save-v1', MUTE_KEY = 'squeeze-street-mute';
/** What friends see of each other: where, facing, walking, lemons, town. */
interface Seen { x: number; z: number; d: number; m: number; c: number; t: number }

// Advanced mode: pick one after every other thing you build
const CARDS: Card[] = [
  { id: 'tips', icon: '💵', name: 'Big tips', note: 'You make 15% more money.' },
  { id: 'fast', icon: '👟', name: 'Zoomies', note: 'You walk 12% faster.', max: 4 },
  { id: 'busy', icon: '👐', name: 'Busy hands', note: 'You work 25% faster.', max: 4 },
];

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const game: GameModule = {
  mount(root, { onExit }) {
    if (!hasWebGL2()) return showNo3D(root, 'Squeeze Street', onExit);
    root.innerHTML = `<div class="sq">
      <canvas></canvas><div class="sq-floats"></div>
      <div class="sq-hud" hidden>
        <div class="sq-goal"></div>
        ${STANDS.map(() => '<div class="sq-tag" hidden></div>').join('')}
      </div>
      <div class="sq-top"><div class="sq-money" hidden><span></span><small></small></div><i></i><div class="sq-btns">
        <button data-a="ups" title="Upgrades (U)" hidden>⬆️<span> Upgrades</span></button><button data-a="mute" title="Sound" aria-label="Sound"></button><button data-a="exit" title="Back to games" aria-label="Back to games">✕</button></div></div>
      <div class="sq-stick" hidden><i></i></div>
      <div class="sq-title"><div><h1>SQUEEZE<br> STREET</h1><p></p></div><div><button class="sq-big" data-a="play">▶ Play</button><div class="sq-row"><button class="sq-big alt" data-a="how">How to play</button><button class="sq-big alt" data-a="fresh" hidden>Start over</button></div></div></div>
      <div class="sq-dim" hidden><div class="sq-card"></div></div>
    </div>`;
    const el = root.querySelector<HTMLElement>('.sq')!, $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('canvas'), floats = $('.sq-floats'), hud = $('.sq-hud'), goalEl = $('.sq-goal'), moneyEl = $('.sq-money'), title = $('.sq-title'), dim = $('.sq-dim'), cardEl = $('.sq-card'), stick = $('.sq-stick'), upsBtn = $('[data-a=ups]'), tags = [...el.querySelectorAll<HTMLElement>('.sq-tag')];
    let muted = localStorage.getItem(MUTE_KEY) === '1';
    const audio = makeAudio(() => muted), gfx = new Render(canvas);
    let sim = new Sim(), playing = false, awayPay = 0;
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as Save | null;
      if (s?.v === 1) { sim = Sim.load(s); awayPay = sim.away((Date.now() - (s.at || Date.now())) / 1000); }
    } catch { /* a broken save: start over */ }
    const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(sim.save())); } catch { /* full or private */ } };
    resetPerks();

    // ---------- friends ----------
    let startEarned = sim.earned, myCups = 0;
    onBoost('cash', () => { if (!playing) return false; sim.money += pile(50, sim.earned); });
    const friends = together<Seen>(root, { game: ID, unit: '', format: (n) => `$${fmt(n)}`, onChange: () => { if (playing) friends.playing(true); } }); // a new room: say again that you're playing, on its course
    friends.listen<number>('crowd', (from) => { sim.crowd(4); friends.say(`🥤 ${from.name} sent you 4 customers!`); });
    friends.listen<string>('built', (from, id) => { const b = BUILD[id as BuildId]; if (b) friends.say(`${b.icon} ${from.name} got: ${b.name}!`); });
    const stopGifts = giftBox(friends, root, {
      money: 'dollars', fmt: (n) => `$${fmt(n)}`, have: () => sim.money, addMoney: (n) => { sim.money = Math.max(0, sim.money + n); }, perSec: () => sim.rate,
      things: [
        { id: 'lemons', name: 'Lemons', icon: '🍋', own: () => Math.floor(sim.me.carry), add: (n) => { sim.me.carry = Math.max(0, sim.me.carry + n); }, full: (n) => (sim.me.carry + n > sim.bag ? 'has a full basket' : '') },
        ...BUILDS.map((b) => ({ id: b.id as string, name: CREW[b.id] ? `${CREW[b.id]} (${b.name.replace('Hire a ', '')})` : b.name, icon: b.icon, own: () => (sim.has(b.id) ? 1 : 0), add: () => {}, fixed: true })),
      ],
      upgrades: UPS, hasUpgrade: (id) => sim.up(id as UpId),
      facts: () => { const T = TOWNS[sim.town % TOWNS.length]; return [['🚀 Town', `${sim.town + 1}: ${T.icon} ${T.name}`], ['🥤 Cups sold', fmt(sim.cupsSold)], ['📦 Crates sold', fmt(sim.crates)], ['Money made ever', `$${fmt(sim.earned)}`]]; },
      changed: () => { if (page === 'ups') drawPage(); save(); },
      closed: () => (playing ? '' : 'Press Play first.'),
    });
    const helpers = new Map<string, number>();
    function guests(): Guest[] {
      helpers.clear();
      const out: Guest[] = [];
      for (const o of friends.others()) {
        const v = o.view;
        if (!v || !Number.isFinite(v.x) || !Number.isFinite(v.z)) continue;
        out.push({ id: o.id, name: o.name, color: o.color, char: o.char, x: v.x, z: v.z, dir: v.d, moving: v.m > 0.5, carry: Math.round(v.c) });
        for (const k of ['s0', 's1', 's2', 'm0', 'm1', 'm2'] as PadKey[]) { const p = padPos(k); if (Math.hypot(p.x - v.x, p.z - v.z) < 1.3) helpers.set(k, (helpers.get(k) ?? 0) + 1); }
      }
      return out;
    }

    // ---------- words on the screen ----------
    function float(text: string, x: number, y: number, z: number, big = false) {
      const p = gfx.screen(x, y, z);
      if (!p || floats.childElementCount > 14) return;
      const s = document.createElement('span');
      s.textContent = text; s.className = big ? 'big' : ''; s.style.left = `${p.x + (Math.random() - 0.5) * 24}px`; s.style.top = `${p.y}px`;
      s.addEventListener('animationend', () => s.remove());
      floats.appendChild(s);
    }
    let sayT = 0;
    function say(text: string, sub = '', secs = 2.6) {
      el.querySelector('.sq-say')?.remove();
      const s = document.createElement('div'); s.className = 'sq-say'; s.innerHTML = `${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}`;
      el.insertBefore(s, title); sayT = secs;
    }
    function count(text: string) { const c = document.createElement('div'); c.className = 'sq-count'; c.textContent = text; el.appendChild(c); setTimeout(() => c.remove(), 850); }

    // ---------- pages ----------
    let page: 'ups' | 'how' | 'win' | 'fresh' | null = null;
    function open(p: typeof page) {
      page = p; dim.hidden = !p; release();
      if (p) { drawPage(); cardEl.scrollTop = 0; }
    }
    const X = '<button class="sq-x" data-a="close" aria-label="Close">✕</button>';
    function drawPage() {
      if (page === 'ups') cardEl.innerHTML = `${X}<h2>⬆️ Upgrades · $${fmt(sim.money)}</h2>${UPS.filter((u) => !u.needs || sim.has(u.needs)).map((u) => {
        const l = sim.up(u.id), max = l >= u.max, c = sim.upCost(u.id);
        return `<button class="sq-up${!max && sim.money >= c ? ' can' : ''}" data-up="${u.id}"><i>${u.icon}</i><div><b>${u.name} <small>level ${l}</small></b><small>${u.note}</small></div><em>${max ? 'MAX' : `$${fmt(c)}`}</em></button>`;
      }).join('')}`;
      if (page === 'how') cardEl.innerHTML = `${X}<h2>How to play</h2>
        <p>🍋 <b>Stand on the SELL circle.</b> The stand only sells while somebody stands on it!</p>
        <p>🌳 Walk up to a lemon tree to pick lemons, and bring them to the stand to make more cups.</p>
        <p>⭕ Stand on a circle with a price to buy what’s on it.</p>
        <p>🙋 Hire a seller, and they stand there for you. Pick up the money they make.</p>
        <p>🏭 Keep growing: more stands, pickers, a whole factory and a surprise at the end.</p>
        <p>👥 Friends who stand on a circle with you make it go faster.</p>
        <p><b>Move:</b> arrows or WASD, or drag anywhere. <b>U:</b> upgrades.</p>
        <div class="sq-row"><button class="sq-big" data-a="close">OK</button></div>`;
      if (page === 'win') {
        const n = TOWNS[(sim.town + 1) % TOWNS.length];
        cardEl.innerHTML = `<h2>🚀 Lemonade on the moon!</h2><p>You went from one little stand to a factory with a rocket.</p>
          <p><b>${sim.cupsSold.toLocaleString()}</b> cups and <b>${sim.crates.toLocaleString()}</b> crates sold in <b>${Math.max(1, Math.round(sim.secs / 60))}</b> minutes.</p>
          <p>Next stop: <b>${n.icon} ${n.name}</b>. You start with one stand again, but everything there pays more than twice as much!</p>
          <div class="sq-row"><button class="sq-big" data-a="town">Go to ${n.name}</button><button class="sq-big alt" data-a="close">Stay here</button></div>`;
      }
      if (page === 'fresh') cardEl.innerHTML = `<h2>Start over?</h2><p>This takes away your street, your money and your upgrades.</p><div class="sq-row"><button class="sq-big" data-a="close">Keep my street</button><button class="sq-big alt" data-a="wipe">Start over</button></div>`;
    }
    function drawTitle() {
      const started = sim.earned > 5, T = TOWNS[sim.town % TOWNS.length];
      title.querySelector('p')!.textContent = started ? `${T.icon} ${T.name} · $${fmt(sim.money)}` : 'From one lemonade stand to a whole factory!';
      $('[data-a=play]').textContent = started ? '▶ Continue' : '▶ Play';
      $('[data-a=fresh]').hidden = !started;
    }
    function play() {
      playing = true; title.hidden = true; gfx.jump(); hud.hidden = moneyEl.hidden = upsBtn.hidden = false; friends.playing(true);
      const T = TOWNS[sim.town % TOWNS.length];
      if (awayPay > 0) { say(`+$${fmt(awayPay)}`, 'Your helpers worked while you were away!', 3.5); awayPay = 0; audio.play('collect'); } else say(`${T.icon} ${T.name}`);
      if (sim.launched) townBtn();
    }
    function townBtn() { if (!el.querySelector('[data-a=win]')) upsBtn.insertAdjacentHTML('beforebegin', '<button data-a="win" class="can">🚚<span> Next town</span></button>'); }
    function buy(id: UpId) { if (!sim.buyUp(id)) audio.play('nope'); drawPage(); }

    const onClick = (e: Event) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (e.target === dim && page !== 'win') { open(null); return; }
      if (!b) return;
      audio.unlock(); b.blur();
      if (b.dataset.up) { buy(b.dataset.up as UpId); return; }
      const a = b.dataset.a;
      if (a !== 'mute') audio.play('tap');
      if (a === 'play') play();
      if (a === 'ups') open(page === 'ups' ? null : 'ups');
      if (a === 'how' || a === 'fresh' || a === 'win') open(a);
      if (a === 'close') open(null);
      if (a === 'exit') onExit();
      if (a === 'mute') { muted = !muted; localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); muteBtn(); audio.play('tap'); }
      if (a === 'wipe') { sim = new Sim(); startEarned = 0; resetPerks(); el.querySelector('[data-a=win]')?.remove(); gfx.jump(); save(); open(null); drawTitle(); }
      if (a === 'town') { sim.nextTown(); resetPerks(); el.querySelector('[data-a=win]')?.remove(); gfx.jump(); save(); open(null); say(`${TOWNS[sim.town % 4].icon} ${TOWNS[sim.town % 4].name}`, 'Everything pays more here!', 3.5); recordStat(ID, 'Towns moved to'); }
    };
    const muteBtn = () => { $('[data-a=mute]').textContent = muted ? '🔇' : '🔊'; };
    muteBtn(); drawTitle();
    el.addEventListener('click', onClick);

    // ---------- moving ----------
    const keys = new Set<string>(), DIR: Record<string, [number, number]> = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
    let drag: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
    function release() { keys.clear(); drag = null; stick.hidden = true; }
    const typing = (e: KeyboardEvent) => (e.target as HTMLElement | null)?.matches?.('input, textarea');
    const onKey = (e: KeyboardEvent) => {
      if (typing(e) || e.ctrlKey || e.metaKey) return;
      if (DIR[e.code]) { keys.add(e.code); e.preventDefault(); audio.unlock(); }
      if (e.repeat) return;
      if (e.code === 'KeyU' && playing && (page === null || page === 'ups')) open(page ? null : 'ups');
      if (!playing && !page && (e.code === 'Enter' || e.code === 'Space') && !(e.target as HTMLElement).closest?.('button')) { e.preventDefault(); audio.unlock(); play(); }
    };
    const onUp = (e: KeyboardEvent) => keys.delete(e.code);
    const onDown = (e: PointerEvent) => {
      audio.unlock();
      if (drag || !playing || page) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ }
      const r = el.getBoundingClientRect(); stick.style.left = `${e.clientX - r.left}px`; stick.style.top = `${e.clientY - r.top}px`; stick.hidden = false; knob();
    };
    const knob = () => { (stick.firstElementChild as HTMLElement).style.transform = drag ? `translate(${drag.dx * 44}px, ${drag.dy * 44}px)` : ''; };
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const x = (e.clientX - drag.x) / 44, y = (e.clientY - drag.y) / 44, l = Math.max(1, Math.hypot(x, y));
      drag.dx = x / l; drag.dy = y / l; knob();
    };
    const onLift = (e: PointerEvent) => { if (drag?.id === e.pointerId) { drag = null; stick.hidden = true; } };
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onUp); window.addEventListener('blur', release);
    canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onLift); canvas.addEventListener('pointercancel', onLift);
    const fit = () => gfx.resize(el.clientWidth || 1, el.clientHeight || 1);
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    const offChar = onCharacterChange(() => gfx.dress());
    const onHide = () => { if (document.hidden) { save(); release(); } };
    document.addEventListener('visibilitychange', onHide); window.addEventListener('pagehide', save);

    // ---------- what just happened ----------
    function react() {
      for (const e of sim.events.splice(0)) {
        if (e.k === 'pick') { gfx.flyLemon(e, true); audio.play('pick'); }
        if (e.k === 'drop') { gfx.flyLemon(e, false); audio.play('drop'); }
        if (e.k === 'cash') {
          gfx.flyCash(e, e.vip ? 5 : 1); audio.play('cash'); float(`+$${fmt(e.n)}`, e.x, 2.2, e.z, e.vip);
          if (++myCups % 40 === 0 && friends.count > 1) friends.send('crowd', 4);
          if (myCups % 20 === 0) recordStat(ID, 'Cups sold by hand', 20);
          gameEvent('coin');
        }
        if (e.k === 'collect') { gfx.flyCash(e, 8); audio.play('collect'); float(`+$${fmt(e.n)}`, e.x, 1.6, e.z, true); gameEvent('coin', 3); }
        if (e.k === 'pay') { if (Math.random() < 0.35) gfx.flyPay(e); audio.play('pay'); }
        if (e.k === 'built') {
          const b = BUILD[e.id];
          gfx.party(b.x, b.z, e.id === 'factory' ? 40 : 14); gfx.bump(e.id === 'factory' ? 0.7 : 0.25); audio.play('built');
          say(`${b.icon} ${b.name}!`, b.note, 3.2); friends.send('built', e.id); recordStat(ID, 'Things built'); gameEvent('win'); save();
          if (e.id === 'factory') recordStat(ID, 'Factories');
          if (sim.owned.size % 2 === 0) offerCards(`${b.name}! Pick a card`, CARDS);
        }
        if (e.k === 'work' && sim.onPad(`m${e.m}` as PadKey)) audio.play('work');
        if (e.k === 'truck') { audio.play('truck'); float(`+$${fmt(e.n)}`, Math.min(22, sim.me.x + 4), 2.5, sim.me.z - 1, true); gameEvent('coin', 5); }
        if (e.k === 'bus') { audio.play('bus'); say('🚌 A bus full of thirsty people!', '', 2); }
        if (e.k === 'up') { audio.play('up'); gfx.puff(sim.me.x, 1, sim.me.z, '#ffe14a', 14); }
        if (e.k === 'count') { count(`${e.n}`); audio.play('count'); }
        if (e.k === 'launch') { count('GO!'); audio.play('launch'); gfx.bump(1); }
        if (e.k === 'moon') { audio.play('moon'); recordStat(ID, 'Rockets launched'); recordBest(ID, 'Farthest town', sim.town + 1); gameEvent('win', 3); save(); townBtn(); open('win'); }
        if (e.k === 'raccoon') { audio.play(e.got ? 'collect' : 'raccoon'); say(e.got ? '🦝 Got it! You get double back!' : '🦝 It got away with the money!', '', 2); }
      }
    }

    // ---------- every frame ----------
    let raf = 0, last = 0, saveT = 0, hudT = 0;
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const gap = last ? (now - last) / 1000 : 0; last = now;
      if (gap > 60 && playing) { const n = sim.away(gap); if (n) say(`+$${fmt(n)}`, 'Your helpers worked while you were away!', 3.5); }
      const dt = Math.min(0.1, gap);
      const pals = guests(), b = sim.boost;
      b.money = (modOn('rich') ? 5 : 1) * 1.15 ** perk('tips'); b.speed = (modOn('turbo') ? 1.7 : 1) * 1.12 ** perk('fast'); b.work = (modOn('mega') ? 4 : 1) * 1.25 ** perk('busy');
      b.magnet = modOn('magnet'); b.raccoons = advanced(); b.helpers = helpers;
      let x = 0, z = 0;
      if (playing && !page) {
        for (const k of keys) { x += DIR[k]?.[0] ?? 0; z += DIR[k]?.[1] ?? 0; }
        if (drag) { x = drag.dx; z = drag.dy; }
      }
      sim.input = { x, z };
      if (playing) for (let left = dt; left > 0.0001; left -= 1 / 30) sim.step(Math.min(left, 1 / 30));
      react();
      const goal = sim.goal();
      gfx.draw(sim, dt, pals, goal, !playing);
      if (playing) {
        friends.share({ x: +sim.me.x.toFixed(2), z: +sim.me.z.toFixed(2), d: +sim.me.dir.toFixed(2), m: sim.me.moving ? 1 : 0, c: sim.me.carry, t: sim.town });
        moneyEl.firstElementChild!.textContent = `$${fmt(sim.money)}`;
        STANDS.forEach((s, i) => {
          const p = sim.standOpen(i) ? gfx.screen(s.x + 1.1, 2.2, 2.7) : null, n = Math.floor(sim.stands[i].cups);
          tags[i].hidden = !p;
          if (!p) return;
          const text = n ? `🥤 ${n}` : '🍋 Needs lemons!';
          if (tags[i].textContent !== text) { tags[i].textContent = text; tags[i].classList.toggle('low', !n); }
          tags[i].style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
        });
        if ((hudT -= dt) < 0) {
          hudT = 0.25;
          if (goalEl.textContent !== goal.text) goalEl.textContent = goal.text;
          moneyEl.lastElementChild!.textContent = sim.me.carry ? `🍋 ${sim.me.carry} / ${sim.bag}` : `${sim.owned.size} / ${BUILDS.length} built`;
          upsBtn.classList.toggle('can', UPS.some((u) => (!u.needs || sim.has(u.needs)) && sim.up(u.id) < u.max && sim.money >= sim.upCost(u.id)));
          friends.score(Math.floor(sim.earned - startEarned));
        }
        if ((saveT += dt) > 5) { saveT = 0; save(); }
      }
      if (sayT > 0 && (sayT -= dt) <= 0) el.querySelector('.sq-say')?.remove();
    }
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV || location.search.includes('sqtest')) (window as unknown as { __sq: unknown }).__sq = { get sim() { return sim; }, gfx, play };

    return () => {
      cancelAnimationFrame(raf);
      stopGifts();
      if (sim.earned > 5) save();
      window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onUp); window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', save);
      ro.disconnect(); offChar(); friends.close(); audio.close(); gfx.dispose();
      root.innerHTML = '';
    };
  },
};
export default game;
