// Diamond Mine, from Tim's voice call: a mine with a secret spot full of diamonds that never run out. Sell them without
// looking suspicious, block the curious miners, fight off the angry ones, buy your way out, and build a tiny kingdom
// with walls, townspeople, mines, pipes, refineries, troops and enemy castles.
// Rules are in sim.ts (the mine) and kingdom.ts, drawing in render.ts. This file has the screens and controls.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { together } from '../../net/together';
import { aimAt } from '../../hub/mods/aim';
import { gameEvent, offerCards, resetPerks } from '../../hub/mods/state';
import { onBoost, pile } from '../../hub/boosts';
import { myJumper } from '../boing-up/jumper';
import { close as closeAudio, isMuted, setMuted, sfx, unlock } from './audio';
import { ARMS, BAGS, BOARDS, BUILDINGS, BUYABLE, CARDS, DISGUISE_COST, GOODS, HIRE_COST, KEEP, LOOT, MINE_STEPS, PICKS, PLAIN, RIVALS, SNACK_COST, STORES, STUFF, TICKET, TROOPS, WALL_COST, WEAPONS, type Good, type Kind, type Step, type Stuff, type TroopKind } from './data';
import { CHEST_MAX, KT, type Built, type Make } from './kingdom';
import { View, type Seen } from './render';
import { cleanSave, MAX_LEAKS, newSave, Sim, type Ev, type Input } from './sim';

const GAME_ID = 'diamond-mine', SAVE_KEY = 'diamond-mine-save-v1';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const $n = (n: number) => '$' + Math.floor(n).toLocaleString('en-US');
type Panel = null | { k: 'sell' | 'shop' | 'lift' | 'castle' | 'menu' } | { k: 'mine' | 'chest' | 'refinery'; b: Built };

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Diamond Mine';
    root.innerHTML = `<div class="dm">
      <canvas class="dm-cv"></canvas>
      <div class="dm-top">
        <button class="dm-ic" data-a="exit" title="Back to games">←</button>
        <div class="dm-stats">
          <b class="dm-money"></b><span class="dm-bag"></span>
          <div class="dm-people"></div>
        </div>
        <div class="dm-right"><button class="dm-ic" data-a="mute" title="Sound"></button><button class="dm-ic" data-a="menu" title="Menu">☰</button></div>
      </div>
      <div class="dm-goal"></div>
      <div class="dm-side">
        <div class="dm-meter" title="How suspicious the other miners are"><span>👀</span><div><i></i></div><em></em></div>
        <canvas class="dm-map"></canvas>
      </div>
      <div class="dm-notes"></div>
      <div class="dm-banner"></div>
      <div class="dm-ask" hidden></div>
      <div class="dm-low">
        <button class="dm-act" data-a="use" hidden></button>
        <div class="dm-bar" hidden></div>
      </div>
      <div class="dm-stick" hidden><i></i></div>
      <div class="dm-btns" hidden><button data-hold="hit">⛏️</button><button data-a="wall">🧱</button></div>
      <button class="dm-build" data-a="build" hidden>🔨 Build <kbd>B</kbd></button>
      <div class="dm-over"></div>
    </div>`;
    const q = <E extends HTMLElement>(s: string) => root.querySelector<E>(s)!;
    const wrap = q('.dm'), cv = q<HTMLCanvasElement>('.dm-cv'), over = q('.dm-over'), notes = q('.dm-notes'), banner = q('.dm-banner'), askEl = q('.dm-ask'), bar = q('.dm-bar'), act = q('.dm-act'), map = q<HTMLCanvasElement>('.dm-map'), stick = q('.dm-stick');
    const touch = matchMedia('(pointer: coarse)').matches;
    let old = null as ReturnType<typeof cleanSave>;
    try { old = cleanSave(JSON.parse(localStorage.getItem(SAVE_KEY) || 'null')); } catch { /* a broken save: start over */ }
    let sim = new Sim(old ?? newSave());
    const view = new View(cv, myJumper());
    let playing = false, panel: Panel = null, sellN = 0, building: Kind | 'remove' | null = null, palette = false;
    const keys = new Set<string>();
    const inp: Input = { mx: 0, my: 0, ax: 1, ay: 0, hit: false };
    let mouse = { x: 0, y: 0, down: false }, hold = false, stickV = { x: 0, y: 0 }, bannerT = 0;

    // ---------- friends ----------
    // Everyone has their own mine and kingdom, and sees friends who are in the same place. When a friend sells a
    // haul, a tenth of the money is slipped to you (never more than a tenth of what you ever made, plus 50).
    const friends = together<Seen>(root, {
      game: GAME_ID, format: (n) => `$${Math.floor(n).toLocaleString()}`, onChange: () => friends.playing(playing),
      mix: (a, b, f) => (a.p !== b.p || Math.hypot(b.x - a.x, b.y - a.y) > 300 ? b : { ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }),
    });
    let sold = sim.s.earned, soldT = 0;
    friends.listen<number>('sold', (from, n) => {
      const tip = Math.floor(Math.min((Number(n) || 0) / 10, 50 + sim.s.earned / 10));
      if (!playing || !(tip > 0)) return;
      sim.s.money += tip;
      friends.say(`💰 ${from.name} sold a haul and slipped you $${tip.toLocaleString()}!`);
    });
    onBoost('cash', () => { if (!playing) return false; sim.s.money += pile(200, sim.s.earned); });
    function meetFriends(dt: number) {
      friends.score(sim.s.earned);
      view.friends = playing ? friends.others() : [];
      if (!playing) { sold = sim.s.earned; return; }
      const p = sim.p;
      friends.share({ p: sim.place, x: Math.round(p.x), y: Math.round(p.y), f: p.fx < -0.05 ? -1 : 1, s: Math.round(p.step * 100) / 100, w: Math.round(Math.max(0, p.swing) * 100) / 100 });
      if ((soldT += dt) > 4) { soldT = 0; const n = sim.s.earned - sold; sold = sim.s.earned; if (n >= 20) friends.send('sold', Math.round(n)); }
    }

    // ---------- saving ----------
    const save = () => { if (playing || old) try { localStorage.setItem(SAVE_KEY, JSON.stringify(sim.toSave())); } catch { /* full or private */ } };
    const best = () => { recordBest(GAME_ID, 'Most money earned', Math.floor(sim.s.earned)); if (sim.k) recordBest(GAME_ID, 'Biggest kingdom', sim.k.settled().length); };

    // ---------- things that happened ----------
    let soldSent = sim.s.diamonds;
    function events() {
      const list = sim.ev; sim.ev = [];
      for (const e of list) {
        view.event(e);
        if (e.t === 'sfx') { const d = e.x === undefined ? 0 : Math.hypot(e.x - sim.p.x, (e.y ?? 0) - sim.p.y); sfx(e.k, Math.max(0, 1 - d / 700)); }
        else if (e.t === 'note') note(e.s, !!e.bad);
        else if (e.t === 'banner') show(e);
        else if (e.t === 'coin') gameEvent('coin');
        else if (e.t === 'ko') { gameEvent('ko'); recordStat(GAME_ID, 'Bad guys knocked out'); }
        else if (e.t === 'won') { gameEvent('win'); recordStat(GAME_ID, 'Battles won'); }
        else if (e.t === 'cards') offerCards(e.s, CARDS);
        else if (e.t === 'crown') { recordStat(GAME_ID, 'Diamond Palaces built'); gameEvent('win', 3); }
        else if (e.t === 'save') { save(); best(); if (sim.s.diamonds > soldSent) { recordStat(GAME_ID, 'Diamonds sold', sim.s.diamonds - soldSent); soldSent = sim.s.diamonds; } }
      }
    }
    function note(s: string, bad: boolean) {
      if ([...notes.children].some((x) => x.textContent === s)) return;
      const d = document.createElement('div'); d.textContent = s; if (bad) d.className = 'bad'; notes.appendChild(d);
      while (notes.children.length > 3) notes.firstElementChild!.remove();
      setTimeout(() => d.classList.add('out'), 4200); setTimeout(() => d.remove(), 4700);
    }
    function show(e: Extract<Ev, { t: 'banner' }>) { banner.innerHTML = `<b style="color:${e.c}">${esc(e.s)}</b><span>${esc(e.sub)}</span>`; banner.classList.add('on'); bannerT = 3.4; }

    // ---------- panels ----------
    const buyRow = (icon: string, name: string, sub: string, cost: number | null, a: string, off = false) => `<div class="dm-row"><span class="i">${icon}</span><div><b>${name}</b><small>${sub}</small></div>${cost === null ? '<em>Best one!</em>' : `<button data-b="${a}" ${off || sim.s.money < cost ? 'disabled' : ''}>${$n(cost)}</button>`}</div>`;
    const stepRow = (icon: string, list: Step[], lv: number, a: string) => { const n = list[lv + 1]; return n ? buyRow(icon, n.name, n.note, n.cost, a) : buyRow(icon, list[lv].name, 'You have it', null, a); };
    const goods = (s: Partial<Record<Stuff, number>>) => { const l = Object.entries(s).filter(([, v]) => v); return l.length ? `<div class="dm-goods">${l.map(([k, v]) => `<span><i class="${STUFF[k as Stuff].bar ? 'bar' : ''}" style="background:${STUFF[k as Stuff].color}"></i>${v} ${STUFF[k as Stuff].name}</span>`).join('')}</div>` : '<p class="dim">Empty</p>'; };
    const counter = (label: string, n: string, a: string, lo: boolean, hi: boolean) => `<div class="dm-count"><span>${label}</span><button data-b="${a}-" ${lo ? 'disabled' : ''}>−</button><b>${n}</b><button data-b="${a}+" ${hi ? 'disabled' : ''}>+</button></div>`;

    function panelHtml(): string {
      const s = sim.s, k = sim.k;
      if (!panel) return '';
      switch (panel.k) {
        case 'sell': {
          sellN = Math.min(sellN, s.inv.diamond);
          const o = sim.offer(sellN), sus = o.susp >= 25 ? 'VERY suspicious!' : o.susp >= 12 ? 'A bit suspicious' : o.susp > 0 ? 'Nobody will notice' : 'Looks totally normal';
          return `<h2>⚖️ Gus buys everything</h2>
            <div class="dm-goods">${(Object.keys(GOODS) as Good[]).filter((g) => s.inv[g]).map((g) => `<span>${GOODS[g].icon} ${s.inv[g]} ${GOODS[g].name}</span>`).join('') || '<span>Your bag is empty. Go dig!</span>'}</div>
            ${s.inv.diamond ? `<div class="dm-count big"><span>💎 Diamonds to sell</span><button data-b="n-">−</button><b>${sellN}</b><button data-b="n+">+</button><button data-b="nall">All</button></div>` : ''}
            <p class="tip">Selling lots of diamonds makes the miners wonder. <b>Mix in plain ore</b> so it looks normal${s.disguise ? '. 🥸 Your disguise will help with this sale' : ''}.</p>
            <div class="dm-susp ${o.susp >= 25 ? 'hi' : o.susp >= 12 ? 'mid' : ''}">👀 ${o.susp > 0 ? '+' : ''}${o.susp} · ${sus}</div>
            <button class="dm-big" data-b="sell" ${o.cash ? '' : 'disabled'}>Sell for ${$n(o.cash)}</button>`;
        }
        case 'shop': return `<h2>🛒 Dot’s Tools <small>${$n(s.money)}</small></h2><div class="dm-rows">
            ${stepRow('⛏️', PICKS, s.pick, 'pick')}${stepRow('🎒', BAGS, s.bag, 'bag')}${stepRow('🗡️', WEAPONS, s.weapon, 'weapon')}
            ${buyRow('🧱', `Wall <small>you have ${s.walls}</small>`, 'Block the tunnel with it (Q)', WALL_COST, 'walls')}${stepRow('🔩', BOARDS, s.board, 'board')}
            ${buyRow('🥸', `Fake mustache <small>you have ${s.disguise}</small>`, 'Your next diamond sale is much less suspicious', DISGUISE_COST, 'disguise')}
            ${buyRow('🥪', 'Sandwich', 'Heals you all the way', SNACK_COST, 'snack', s.hp >= 100)}</div>`;
        case 'lift': return s.ticket ? '' : `<h2>🛗 The way out</h2><p>A lift ticket costs <b>${$n(TICKET)}</b>. You buy it once, and then you can go up and come back down <b>whenever you want</b>.</p><p>Up there is an empty field, perfect for a <b>tiny kingdom</b>…</p><button class="dm-big" data-b="ticket" ${s.money < TICKET ? 'disabled' : ''}>${s.money < TICKET ? `You need ${$n(TICKET - s.money)} more` : 'Buy the ticket and go!'}</button>`;
        case 'castle': {
          if (!k) return '';
          const lv = k.level(), nx = KEEP[lv], done = k.maxed();
          return `<h2>🏰 ${KEEP[lv - 1].name} <small>${$n(s.money)}</small></h2>
            <div class="dm-prog"><i style="width:${done ? 100 : ((k.layers - KEEP[lv - 1].at) / (nx.at - KEEP[lv - 1].at)) * 100}%"></i><span>${done ? 'As big as it gets!' : `${Math.floor(k.layers)} of ${nx.at} layers for a ${nx.name}`}</span></div>
            ${done ? '' : `<button class="dm-big" data-b="layer" ${s.money < k.layerCost() ? 'disabled' : ''}>Add a layer for ${$n(k.layerCost())}</button><p class="tip">Townspeople who like you add tiny bits for free.</p>`}
            <h3>⚔️ Troops <small>${k.troops.length + k.tunnel} of ${k.troopRoom()}</small></h3><div class="dm-rows">${(Object.keys(TROOPS) as TroopKind[]).map((t) => buyRow(TROOPS[t].icon, `${TROOPS[t].name} <small>you have ${k.troops.filter((x) => x.k === t).length}</small>`, TROOPS[t].note, TROOPS[t].cost, 'hire-' + t, k.troops.length + k.tunnel >= k.troopRoom())).join('')}</div>
            ${counter('💎 Troops guarding your secret spot in the mine', String(k.tunnel), 'tun', k.tunnel < 1, k.tunnel >= 3 || !k.troops.length)}
            <h3>🏴 Other castles</h3><div class="dm-goods">${RIVALS.map((r, i) => `<span><i style="background:${r.color}"></i>${r.name}: ${k.rivals[i] > 0 ? `${k.rivals[i]} more ${k.rivals[i] === 1 ? 'win' : 'wins'} and they give up` : 'gave up ✅'}</span>`).join('')}</div>`;
        }
        case 'mine': {
          if (!k) return '';
          const b = panel.b, w = k.workers(b), lv = k.mineLevel(b), nx = MINE_STEPS[lv];
          return `<h2>⛏️ ${esc(b.name || 'Your mine')}</h2><p>Depth <b>${lv}</b> of ${LOOT.length}. They can find: ${[...new Set(LOOT[lv - 1])].map((x) => `<b style="color:${x === 'coal' ? '#9a9aa8' : STUFF[x].color}">${STUFF[x].name.toLowerCase()}</b>`).join(', ')}.</p>
            <div class="dm-prog"><i style="width:${nx ? ((b.mined - MINE_STEPS[lv - 1]) / (nx - MINE_STEPS[lv - 1])) * 100 : 100}%"></i><span>${nx ? `${b.mined} of ${nx} dug, then better loot` : 'The deepest there is: diamonds!'}</span></div>
            ${b.own ? '<p class="tip">Your townspeople run this one and share their money with you.</p>' : counter(`👷 Miners <small>(${k.free().length} townspeople are free)</small>`, `${w.length} of 4`, 'staff', !w.length, w.length >= 4 || !k.free().length)}
            ${b.buf.length >= 8 ? '<p class="tip warn">It’s full! Put a chest next to it, or a pipe that leads to one.</p>' : ''}
            <button class="dm-big" data-b="bonus" ${b.bonus > 0 || s.money < k.bonusCost(b) || (!w.length && !b.own) ? 'disabled' : ''}>${b.bonus > 0 ? '💛 They’re bonus happy!' : `💸 Send down ${$n(k.bonusCost(b))} to make them bonus happy`}</button>`;
        }
        case 'chest': { if (!k) return ''; const b = panel.b, n = Object.entries(b.stock).reduce((a, [x, v]) => a + STUFF[x as Stuff].price * v!, 0); return `<h2>📦 Chest <small>${k.held(b)} of ${CHEST_MAX}</small></h2>${goods(b.stock)}<p class="tip">Iron bars in here can be made into swords and armor at a Refinery.</p><button class="dm-big" data-b="sellchest" ${n ? '' : 'disabled'}>Sell it all for ${$n(n)}</button>`; }
        case 'refinery': {
          if (!k) return '';
          const b = panel.b, w = k.workers(b), bars = k.stock().ironbar ?? 0, mk = (m: Make, t: string) => `<button data-b="mk-${m}" class="${b.makes === m ? 'on' : ''}">${t}</button>`;
          return `<h2>🏭 Refinery</h2><p>Turns ore from the pipes into bars. The workers make swords and armor out of iron bars.</p>${goods(b.stock)}
            ${counter(`👷 Workers <small>(${$n(HIRE_COST)} to hire, ${k.free().length} townspeople are free)</small>`, `${w.length} of 10`, 'staff', !w.length, w.length >= 10 || !k.free().length || s.money < HIRE_COST)}
            ${counter(`🏷️ Workers’ deal on swords and armor <small>(at least ${k.minOff(b)}% with ${w.length} ${w.length === 1 ? 'worker' : 'workers'})</small>`, `${b.off}% off`, 'off', b.off <= k.minOff(b), b.off >= 50)}
            <div class="dm-seg"><span>Workers make</span>${mk('sword', '🗡️ Swords')}${mk('armor', '🦺 Armor')}${mk('bars', '🧱 Just bars')}</div>
            <h3>You have 🗡️ ${k.swords} · 🦺 ${k.armor} · ${bars} iron bars</h3>
            <div class="dm-two">${(['sword', 'armor'] as const).map((a) => `<button data-b="forge-${a}" ${bars < ARMS[a].bars ? 'disabled' : ''}>Make ${ARMS[a].icon} ${ARMS[a].name} yourself<small>${ARMS[a].bars} iron bars</small></button>`).join('')}</div>
            <p class="tip">Townspeople who want to be warriors ask you for swords. They buy spare ones too.</p>`;
        }
        case 'menu': return `<h2>💎 Diamond Mine</h2><p>${esc(sim.goal())}.</p>${keysHtml()}<button class="dm-big" data-b="close">Keep playing</button><button class="dm-link" data-b="reset">Start over from the beginning</button>`;
      }
    }
    const keysHtml = () => touch ? '<p class="tip">Stick to move. ⛏️ digs and hits. 🧱 puts a wall in front of you. The yellow button does what it says.</p>'
      : '<p class="tip"><kbd>WASD</kbd> move · <kbd>Space</kbd> or click: dig and hit · <kbd>E</kbd> use and talk · <kbd>Q</kbd> put a wall down · <kbd>B</kbd> build in your kingdom</p>';
    let drawn = '';
    function drawPanel(force = false) {
      const h = panelHtml();
      if (!panel) { if (drawn) { over.innerHTML = ''; over.classList.remove('on'); drawn = ''; } return; }
      if (h === drawn && !force) return;
      const y = over.querySelector('.dm-panel')?.scrollTop ?? 0;
      drawn = h; over.innerHTML = `<div class="dm-panel"><button class="dm-x" data-b="close" aria-label="Close">✕</button>${h}</div>`; over.classList.add('on');
      over.querySelector('.dm-panel')!.scrollTop = y;
    }
    function open(p: Panel) { panel = p; keys.clear(); hold = mouse.down = false; if (p?.k === 'sell') sellN = Math.min(sim.s.inv.diamond, Math.max(3, Math.floor(sim.plain() * 1.2))); drawPanel(true); }
    const shut = () => { if (panel) { panel = null; drawPanel(); } };

    function title() {
      const s = sim.s;
      over.classList.add('on');
      over.innerHTML = `<div class="dm-title"><h1><span>💎</span> Diamond Mine</h1><p>Deep in this mine there’s a spot only <b>you</b> know about, and its diamonds <b>never run out</b>. Sell them, don’t look suspicious, and don’t let the other miners in!</p>
        ${old ? `<p class="have">${$n(s.money)}${sim.k ? ` · ${KEEP[sim.k.level() - 1].name} · ${sim.k.settled().length} people` : ''}</p>` : ''}
        <button class="dm-big" data-b="play">${old ? 'Continue' : 'Start digging'}</button>${keysHtml()}</div>`;
    }

    over.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-b]')?.dataset.b;
      if (!b) { if (e.target === over && playing) shut(); return; }
      unlock();
      const k = sim.k, pb = panel && 'b' in panel ? panel.b : null;
      if (b === 'play') { playing = true; friends.playing(true); resetPerks(); recordStat(GAME_ID, 'Games played'); over.innerHTML = ''; over.classList.remove('on'); drawn = ''; view.moved(); wrap.classList.add('go'); return; }
      if (b === 'close') { shut(); return; }
      if (b === 'reset') { if ((e.target as HTMLElement).dataset.sure) { localStorage.removeItem(SAVE_KEY); old = null; sim = new Sim(newSave()); soldSent = 0; view.moved(); building = null; palette = false; shut(); } else { (e.target as HTMLElement).dataset.sure = '1'; (e.target as HTMLElement).textContent = 'Really? You lose everything. Tap again to start over'; } return; }
      if (b === 'n-') sellN = Math.max(0, sellN - (sellN > 20 ? 5 : 1)); else if (b === 'n+') sellN = Math.min(sim.s.inv.diamond, sellN + (sellN >= 20 ? 5 : 1)); else if (b === 'nall') sellN = sim.s.inv.diamond;
      else if (b === 'sell') { sim.sell(sellN); shut(); }
      else if (b === 'ticket') { sim.buy('ticket'); if (sim.s.ticket) { shut(); go(); } }
      else if (['pick', 'bag', 'weapon', 'board', 'walls', 'snack', 'disguise'].includes(b)) sim.buy(b as 'pick');
      else if (k) {
        if (b === 'layer') k.addLayer(); else if (b.startsWith('hire-')) k.hire(b.slice(5) as TroopKind); else if (b === 'tun+') k.guardTunnel(1); else if (b === 'tun-') k.guardTunnel(-1);
        else if (b.startsWith('forge-')) k.forge(b.slice(6) as 'sword');
        else if (pb) { if (b === 'staff+') k.staff(pb, 1); else if (b === 'staff-') k.staff(pb, -1); else if (b === 'bonus') k.sendBonus(pb); else if (b === 'sellchest') k.sellChest(pb); else if (b === 'off+') k.setOff(pb, 5); else if (b === 'off-') k.setOff(pb, -5); else if (b.startsWith('mk-')) pb.makes = b.slice(3) as Make; }
      }
      events(); if (playing) drawPanel(true);
    });

    function go() { building = null; palette = false; sim.travel(); view.moved(); if (sim.place === 'kingdom') show({ t: 'banner', s: 'Your tiny kingdom', sub: 'Build walls, houses and mines. People will come!', c: '#ffe14a' }); }
    function use() {
      if (!playing || panel) return;
      const a = sim.action();
      if (!a) return;
      if (a.k === 'excuse') sim.excuse(a.m!); else if (a.k === 'lift') { if (sim.s.ticket) go(); else open({ k: 'lift' }); } else if (a.k === 'gate') go();
      else if (a.k === 'store') { sim.enterStore(a.b!); building = null; palette = false; view.moved(); } else if (a.k === 'leave') { sim.leaveStore(); view.moved(); } else if (a.k === 'counter') sim.snackHere();
      else if (a.k === 'mine' || a.k === 'chest' || a.k === 'refinery') open({ k: a.k, b: a.b! }); else open({ k: a.k });
    }
    function answer(y: boolean) { if (sim.k?.ask?.near && !panel) { sim.k.answer(y); events(); } }

    // ---------- building ----------
    function toggleBuild() { if (sim.place !== 'kingdom' || panel) return; palette = !palette; building = palette ? 'wall' : null; view.ghost = null; drawBar(true); }
    let barHtml = '';
    function drawBar(force = false) {
      const on = palette && sim.place === 'kingdom' && !!sim.k;
      bar.hidden = !on; wrap.classList.toggle('building', on);
      if (!on) { view.ghost = null; barHtml = ''; return; }
      const k = sim.k!, lv = k.level(), b = building && building !== 'remove' ? BUILDINGS[building] : null;
      const h = `<div class="dm-tip">${building === 'remove' ? '<b>Take down</b> Tap something to take it down and get half back' : b ? `<b>${b.icon} ${b.name}</b> ${b.note}` : ''}<button data-k="done">✓ Done</button></div><div class="dm-kinds">${BUYABLE.map((q) => { const d = BUILDINGS[q], lock = lv < d.level; return `<button data-k="${q}" class="${building === q ? 'on' : ''} ${lock ? 'lock' : ''} ${sim.s.money < k.cost(q) ? 'poor' : ''}"><span>${lock ? '🔒' : d.icon}</span>${d.name}<small>${lock ? KEEP[d.level - 1].name : $n(k.cost(q))}</small></button>`; }).join('')}<button data-k="remove" class="${building === 'remove' ? 'on' : ''}"><span>❌</span>Take down<small>half back</small></button></div>`;
      if (h === barHtml && !force) return;
      const x = bar.querySelector('.dm-kinds')?.scrollLeft ?? 0; barHtml = h; bar.innerHTML = h; bar.querySelector('.dm-kinds')!.scrollLeft = x;
    }
    bar.addEventListener('click', (e) => { const k = (e.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k; if (!k) return; if (k === 'done') { palette = false; building = null; } else building = k as Kind; sfx('pop'); drawBar(true); });
    let lastCell = '';
    function buildAt(first: boolean) {
      if (!building || !sim.k) return;
      const r0 = cv.getBoundingClientRect(), w = view.toWorld(mouse.x - r0.left, mouse.y - r0.top), c = Math.floor(w.x / KT), r = Math.floor(w.y / KT), id = c + ',' + r;
      view.ghost = { k: building, c, r, ok: building === 'remove' || !sim.k.whyNot(building, c, r) };
      if (!mouse.down || (id === lastCell && !first)) return;
      const drag = building === 'wall' || building === 'pipe' || building === 'park' || building === 'farm';
      if (!first && !drag) return;
      lastCell = id;
      if (building === 'remove') sim.k.remove(c, r); else sim.k.build(building, c, r, !first);
      events(); drawBar();
    }

    // ---------- controls ----------
    const CODES: Record<string, [number, number]> = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!playing) { if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) { e.preventDefault(); over.querySelector<HTMLElement>('[data-b="play"]')?.click(); } return; }
      if (e.code === 'Escape') { if (panel) shut(); else if (palette) toggleBuild(); else open({ k: 'menu' }); return; }
      if (panel) { if (e.code === 'KeyE' && !e.repeat) shut(); return; }
      if (CODES[e.code] || e.code === 'Space') e.preventDefault();
      keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'KeyE' || e.code === 'Enter') use(); else if (e.code === 'KeyQ') { sim.board(sim.p.fx, sim.p.fy); events(); } else if (e.code === 'KeyB') toggleBuild(); else if (e.code === 'KeyY') answer(true); else if (e.code === 'KeyN') answer(false);
    };
    const onUp = (e: KeyboardEvent) => keys.delete(e.code);
    const blur = () => { keys.clear(); mouse.down = hold = false; stickV = { x: 0, y: 0 }; };
    cv.addEventListener('pointerdown', (e) => { unlock(); if (!playing || panel) return; mouse = { x: e.clientX, y: e.clientY, down: true }; try { cv.setPointerCapture(e.pointerId); } catch { /* fine */ } if (building) buildAt(true); });
    cv.addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; if (building) buildAt(false); });
    const lift = () => { mouse.down = false; lastCell = ''; };
    cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    const knob = stick.querySelector<HTMLElement>('i')!;
    const moveStick = (e: PointerEvent) => { const r = stick.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stickV = l < 0.18 ? { x: 0, y: 0 } : { x, y }; knob.style.transform = `translate(${x * 38}px,${y * 38}px)`; };
    stick.addEventListener('pointerdown', (e) => { unlock(); e.preventDefault(); stick.setPointerCapture(e.pointerId); moveStick(e); });
    stick.addEventListener('pointermove', (e) => { if (stick.hasPointerCapture(e.pointerId)) moveStick(e); });
    const drop = () => { stickV = { x: 0, y: 0 }; knob.style.transform = ''; };
    stick.addEventListener('pointerup', drop); stick.addEventListener('pointercancel', drop);
    const hb = q('[data-hold="hit"]');
    hb.addEventListener('pointerdown', (e) => { e.preventDefault(); unlock(); hold = true; hb.setPointerCapture(e.pointerId); });
    for (const t of ['pointerup', 'pointercancel']) hb.addEventListener(t, () => { hold = false; });
    wrap.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'), a = el?.dataset.a;
      if (!a) return;
      el!.blur();
      if (a === 'exit') onExit(); else if (a === 'mute') { setMuted(!isMuted()); el!.textContent = isMuted() ? '🔇' : '🔊'; } else if (a === 'use') use(); else if (a === 'wall') { sim.board(sim.p.fx, sim.p.fy); events(); } else if (a === 'build') toggleBuild(); else if (a === 'menu' && playing) { if (panel) shut(); else open({ k: 'menu' }); } else if (a === 'yes') answer(true); else if (a === 'no') answer(false);
    });
    q('[data-a="mute"]').textContent = isMuted() ? '🔇' : '🔊';
    addEventListener('keydown', onKey); addEventListener('keyup', onUp); addEventListener('blur', blur);
    const leave = () => { if (document.hidden) save(); };
    document.addEventListener('visibilitychange', leave); addEventListener('pagehide', save);
    const stopAim = aimAt(() => {
      const r = cv.getBoundingClientRect(), l: { x: number; y: number }[] = sim.place === 'kingdom' ? sim.k!.enemies : sim.place === 'mine' ? sim.miners.filter((m) => m.state === 'attack' || m.state === 'thief') : [];
      return l.map((o) => { const p = view.toScreen(o.x, o.y - 20); return { x: r.left + p.x, y: r.top + p.y }; });
    });

    function read() {
      let x = stickV.x, y = stickV.y;
      for (const k of keys) if (CODES[k]) { x += CODES[k][0]; y += CODES[k][1]; }
      inp.mx = x; inp.my = y;
      const click = mouse.down && !building;
      inp.hit = click || hold || keys.has('Space') || keys.has('KeyF');
      if (click) { const r = cv.getBoundingClientRect(), w = view.toWorld(mouse.x - r.left, mouse.y - r.top); inp.ax = w.x - sim.p.x; inp.ay = w.y - (sim.p.y - 14); if (Math.hypot(inp.ax, inp.ay) < 6) { inp.ax = sim.p.fx; inp.ay = sim.p.fy; } }
      else { inp.ax = sim.p.fx; inp.ay = sim.p.fy; }
    }

    // ---------- the numbers on the screen ----------
    let askHtml = '', hudT = 0;
    const set = (el: HTMLElement, h: string) => { if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; } };
    function hud() {
      const s = sim.s, k = sim.k, up = sim.place !== 'mine';
      set(q('.dm-money'), `${$n(s.money)}${k ? `<small>+${$n(k.income() * 60)} a minute</small>` : ''}`);
      set(q('.dm-bag'), up ? '' : `🎒 ${sim.carried()}/${sim.cap()} · 💎 ${s.inv.diamond} · ${PLAIN.filter((g) => s.inv[g]).length ? `⛏️ ${sim.plain()} plain ore · ` : ''}🧱 ${s.walls}`);
      if (up && k) { const n = k.settled().length, m = Math.round(k.mood()), beds = k.beds(), fd = k.food(); set(q('.dm-people'), `<span class="${n >= k.room() ? 'low' : ''}" title="People, and how many fit in your walls">👥 ${n}/${k.room()}</span><span class="${beds < n ? 'low' : ''}" title="Beds">🛏️ ${beds}</span><span class="${fd < n ? 'low' : ''}" title="Food for this many people">🍎 ${fd}</span><span class="${m < 45 ? 'low' : ''}" title="How much they like you">${m >= 70 ? '😍' : m >= 50 ? '🙂' : '😟'} ${m}%</span><span title="Swords and armor">🗡️ ${k.swords} 🦺 ${k.armor}</span>`); } else set(q('.dm-people'), '');
      set(q('.dm-goal'), playing ? esc(sim.goal()) : '');
      const me = q('.dm-meter'); me.hidden = up; map.hidden = sim.place === 'store';
      if (!up) { const v = Math.round(s.susp); me.querySelector('i')!.style.width = v + '%'; me.classList.toggle('hot', v >= 45); set(me.querySelector('em')!, (v < 20 ? 'Nobody suspects you' : v < 45 ? 'They’re curious' : v < 75 ? 'Very suspicious!' : 'They want in!') + (s.leaks ? ` · secret told ${s.leaks}/${MAX_LEAKS}` : '')); }
      const a = playing && !panel ? sim.action() : null;
      act.hidden = !a; if (a) set(act, `${esc(a.s)}${touch ? '' : ' <kbd>E</kbd>'}`);
      q('.dm-build').hidden = sim.place !== 'kingdom' || palette || !playing;
      const t = touch && playing && !panel; stick.hidden = !t; q('.dm-btns').hidden = !t || palette; q('[data-a="wall"]').hidden = up;
      const w = sim.k?.ask, near = !!w?.near && playing && !panel && sim.place === 'kingdom';
      askEl.hidden = !near;
      if (near && w && k) {
        const no = k.cantYes(), text = w.k === 'refuge' ? `<b>${w.n} people ${k.rivals[w.rival] > 0 ? `are fleeing from ${RIVALS[w.rival].name}` : 'want to move in'}!</b> Let them into your castle?` : w.k === 'store' ? `<b>${esc(w.who!.name)}</b> “Can I open a ${STORES[w.shop].icon} ${STORES[w.shop].name}?”` : w.k === 'mine' ? `<b>${esc(w.who!.name)}</b> “Can we dig our own ⛏️ mine? We’ll share the money!”` : `<b>${esc(w.who!.name)}</b> “${w.n === 1 ? 'I want to be a warrior! Can I have a sword?' : `${w.n} of us want to be warriors! Can we have ${w.n} swords?`}”`;
        const h = `<p>${text}</p>${no ? `<p class="no">${no}</p>` : ''}<div><button data-a="yes" ${no ? 'disabled' : ''}>👍 Yes${touch ? '' : ' <kbd>Y</kbd>'}</button><button data-a="no">👎 No${touch ? '' : ' <kbd>N</kbd>'}</button></div>`;
        if (h !== askHtml) { askHtml = h; askEl.innerHTML = h; }
      }
      drawBar(); view.mini(sim, map);
    }

    // ---------- the loop ----------
    let raf = 0, last = performance.now(), saveT = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (playing && !panel) { read(); let left = dt; while (left > 0) { const d = Math.min(left, 1 / 40); sim.step(d, inp); left -= d; } }
      events();
      meetFriends(dt);
      view.draw(sim, dt);
      if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) banner.classList.remove('on'); }
      hudT -= dt; if (hudT <= 0) { hudT = 0.12; hud(); }
      saveT += dt; if (saveT > 6 && playing) { saveT = 0; save(); best(); }
    };
    title(); raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV || location.search.includes('dmtest')) (window as unknown as { __dm: unknown }).__dm = { sim: () => sim, view, open, inp };

    return () => {
      cancelAnimationFrame(raf); friends.close(); save(); if (playing) best(); stopAim(); closeAudio();
      removeEventListener('keydown', onKey); removeEventListener('keyup', onUp); removeEventListener('blur', blur); removeEventListener('pagehide', save); document.removeEventListener('visibilitychange', leave);
      root.innerHTML = '';
    };
  },
};
export default game;
