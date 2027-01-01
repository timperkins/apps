// Zero to King: start as the least popular villager in the kingdom, with everybody throwing moldy food at you. Catch it,
// help people and put on shows until they love you, then buy your own kingdom, upgrade it and beat the Moldy King.
// The rules are in sim.ts, the drawing in render.ts, and this file has the screens, keys and touch controls.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { nameTag, together } from '../../net/together';
import { gait } from '../../hub/blocky';
import { onBoost } from '../../hub/boosts';
import { drawJumper } from '../boing-up/jumper';
import { makeSounds } from './audio';
import { ASKS, BUY_AT, CASTLES, CASTLE_PEOPLE, KINGDOMS, RANKS, SHOP, kingdom, sizeOf, type ItemId, type KId } from './data';
import { draw, dropPics, lookNow, type Bit, type Cam, type Word } from './render';
import { Game, freshSave, type Save } from './sim';

const ID = 'zero-to-king', KEY = 'zero-to-king-v1';

function load(): Save | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null') as Save | null;
    if (!s || s.v !== 1 || !Array.isArray(s.likes)) return null;
    const f = freshSave();
    return { ...f, ...s, items: { ...f.items, ...s.items }, likes: f.likes.map((l, i) => (typeof s.likes[i] === 'number' ? s.likes[i] : l)) };
  } catch { return null; }
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Zero to King';
    const wrap = document.createElement('div');
    wrap.className = 'zk';
    wrap.innerHTML = `
      <canvas></canvas>
      <div class="zk-top">
        <div class="zk-rank"><div class="zk-rname"></div><div class="zk-bar"><i></i></div><small></small></div>
        <div class="zk-pills"></div><span class="zk-sp"></span>
        <div class="zk-btns"><button data-b="kingdom" title="My kingdom">👑</button><button data-b="map" title="Map">🗺️</button><button data-b="mute" title="Sound">🔊</button><button data-b="exit" title="Back to games">✕</button></div>
      </div>
      <div class="zk-task"></div><div class="zk-boss"><b>👑 The Moldy King</b><div><i></i></div></div>
      <div class="zk-big"><b></b><span></span></div><div class="zk-toast"></div>
      <div class="zk-stick"><i></i></div>
      <button class="zk-use"></button><button class="zk-swing"><b>🧹</b><span>Catch / bonk</span></button>
      <div class="zk-show"><div class="zk-lanes">${['←', '↓', '↑', '→'].map((k, i) => `<button data-l="${i}"><u></u><em>${k}</em></button>`).join('')}</div><b class="zk-hit"></b></div>
      <div class="zk-ov"><div class="zk-panel"></div></div>`;
    root.appendChild(wrap);
    const $ = <T extends HTMLElement>(q: string) => wrap.querySelector<T>(q)!;
    const cv = $<HTMLCanvasElement>('canvas'), c = cv.getContext('2d')!, ov = $('.zk-ov'), panel = $('.zk-panel');
    const top = { name: $('.zk-rname'), bar: $('.zk-bar i'), sub: $('.zk-rank small'), pills: $('.zk-pills') }, task = $('.zk-task'), big = $('.zk-big'), toastEl = $('.zk-toast'), useB = $<HTMLButtonElement>('.zk-use'), swingB = $<HTMLButtonElement>('.zk-swing');
    const stick = $('.zk-stick'), showEl = $('.zk-show'), lanes = [...wrap.querySelectorAll<HTMLElement>('.zk-lanes button')], hitEl = $('.zk-hit'), bossEl = $('.zk-boss');

    let G = new Game(load() ?? freshSave());
    const had = !!load();
    const snd = makeSounds(() => G.s.muted);
    let playing = false, W = 1, H = 1, last = performance.now(), T = 0, raf = 0, dead = false, shake = 0, saveT = 0, toastT = 0, bigT = 0, me = lookNow();
    const cam: Cam = { x: 0, y: 0, s: 1 };
    let bits: Bit[] = [], words: Word[] = [];
    const queue: { s: string; sub: string }[] = [];
    const keys = new Set<string>();
    let drag: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
    let kept = { caught: G.s.caught, favors: G.s.favors };

    // Friends walk around the same village and kingdoms, each on their own way to the crown.
    // A favor one of you does makes everyone nearby more coins.
    const friends = together<{ p: string; x: number; y: number; f: number; r: number }>(root, {
      game: ID, unit: ' 👑', onChange: () => friends.playing(true),
      mix: (a, b, f) => (a.p !== b.p || Math.hypot(b.x - a.x, b.y - a.y) > 300 ? b : { ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }),
    });
    friends.playing(true);
    onBoost('cash', () => { if (!playing) return false; G.s.coins += 40; });
    friends.listen<{ p: string }>('favor', (from, d) => {
      if (!playing || d?.p !== G.place) return;
      G.s.coins += 3;
      friends.say(`🪙 ${from.name} did a favor and shared 3 coins with you!`);
    });
    const crowned = new Set<number>(), walkers = new Map<number, object>();
    let favors = G.s.favors;
    const drawFriends = () => {
      friends.score(Math.round(G.pop));
      friends.share({ p: G.place, x: Math.round(G.p.x), y: Math.round(G.p.y), f: G.p.face, r: G.s.rank });
      if (G.s.favors > favors) friends.send('favor', { p: G.place });
      favors = G.s.favors;
      c.save();
      c.setTransform((cv.width / W) * cam.s, 0, 0, (cv.height / H) * cam.s, (-cam.x * cam.s * cv.width) / W, (-cam.y * cam.s * cv.height) / H);
      for (const o of friends.others()) {
        const v = o.view;
        if (!v) continue;
        const top = v.r >= RANKS.length - 1;
        if (top && !crowned.has(o.id)) { crowned.add(o.id); friends.say(`👑 ${o.name} is a ${RANKS[RANKS.length - 1].name}!`); }
        if (v.p !== G.place) continue;
        c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(v.x, v.y, 15, 5, 0, 0, 7); c.fill();
        let who = walkers.get(o.id);
        if (!who) walkers.set(o.id, (who = {}));
        const g = gait(who, v.x, v.y, T, 54);
        c.save(); c.translate(v.x, v.y); drawJumper(c, o.char, 54, { facing: v.f < 0 ? -1 : 1, t: T, walk: g, back: g.back }); c.restore();
        nameTag(c, o, v.x, v.y - 66, 13);
      }
      c.restore();
    };

    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(G.s)); } catch { /* private mode */ } };
    const stats = () => {
      if (G.s.caught > kept.caught) recordStat(ID, 'Moldy food caught', G.s.caught - kept.caught);
      if (G.s.favors > kept.favors) recordStat(ID, 'Favors done', G.s.favors - kept.favors);
      kept = { caught: G.s.caught, favors: G.s.favors };
      recordBest(ID, 'Best popularity', Math.round(G.pop));
    };
    const resize = () => {
      const d = Math.min(2, devicePixelRatio || 1); W = Math.max(1, wrap.clientWidth); H = Math.max(1, wrap.clientHeight);
      cv.width = Math.round(W * d); cv.height = Math.round(H * d); cam.s = Math.max(0.62, Math.min(2, Math.sqrt((W * H) / 560000)));
    };
    const ro = new ResizeObserver(resize); ro.observe(wrap); resize();

    // ---------- pages ----------
    const isOpen = () => ov.classList.contains('show');
    const open = (html: string, cls = '') => { panel.className = `zk-panel ${cls}`; panel.innerHTML = html; panel.scrollTop = 0; ov.classList.add('show'); keys.clear(); drag = null; stick.classList.remove('show'); };
    const close = () => { ov.classList.remove('show'); G.openAsk = null; };
    const title = () => {
      playing = false; wrap.classList.add('menu');
      open(`<div class="zk-logo"><span>ZERO</span><em>to</em><span class="k">KING</span></div>
        <p>You're number <b>100 out of 100</b>. Everybody throws moldy food at you. Can you get popular enough to buy your own kingdom?</p>
        <div class="zk-row">${had || G.s.t > 5 ? '<button class="zk-go" data-a="play">▶ Continue</button><button class="zk-go alt" data-a="new">New game</button>' : '<button class="zk-go" data-a="play">▶ Play</button>'}<button class="zk-go alt" data-a="how">How to play</button></div>`, 'title');
    };
    const touch = matchMedia('(hover: none)').matches;
    const how = () => open(`<h2>How to play</h2><ul class="zk-how">
        <li>🧹 ${touch ? 'The round button' : '<b>Space</b>'} swings your broom. Swing just before moldy food lands to <b>catch it</b>, and bonk rats and bandits. The red ring shows where it will land.</li>
        <li>❗ Walk up to people with a ❗ and ${touch ? 'tap the yellow button' : 'press <b>E</b>'} to help them. Then they like you more.</li>
        <li>🐷 Feed moldy food to the <b>pigs</b> for coins.</li><li>🫧 Got splatted? <b>Wash</b> in the fountain.</li>
        <li>🎤 Do shows on the <b>stage</b>, put out fires and stop bandits.</li>
        <li>👑 When you're a <b>Superstar</b>, buy a kingdom at the Royal Land Office. Then build it, upgrade it and beat the Moldy King!</li></ul>
        <p>${touch ? '<b>Drag anywhere</b> to walk.' : 'Walk with <b>WASD</b>, the arrows, or by dragging.'}</p><button class="zk-go" data-a="${playing ? 'close' : 'title'}">OK!</button>`);
    const shop = () => open(`<h2>🛍️ Shop</h2><p class="zk-coin">🪙 ${Math.floor(G.s.coins)}</p><div class="zk-list">${SHOP.map((i) => {
      const lv = G.s.items[i.id], max = lv >= i.costs.length;
      return `<div><i>${i.icon}</i><p><b>${max ? i.names[lv] : i.names[lv + 1]}</b><small>${i.note}</small><small class="now">You have: ${i.names[lv]}</small></p><button data-buy="${i.id}" ${max || G.s.coins < i.costs[lv] ? 'disabled' : ''}>${max ? 'Best!' : `${i.costs[lv]} 🪙`}</button></div>`;
    }).join('')}</div><button class="zk-go" data-a="close">Done</button>`);
    const map = (office = false) => open(`<h2>${office ? '📜 Royal Land Office' : '🗺️ Map'}</h2><p class="zk-coin">🪙 ${Math.floor(G.s.coins)}</p>
      ${G.canBuy ? '' : `<p>Only popular people can buy a kingdom. You need to be a <b>${RANKS[5].icon} ${RANKS[5].name}</b> (${BUY_AT}% popular). You're at ${Math.floor(G.pop)}%.</p>`}
      <div class="zk-lands"><div class="zk-land"><i>🏘️</i><b>The Old Village</b><small>Where everybody used to throw food at you.</small>${G.place === 'town' ? '<em>You are here</em>' : '<button data-go="town">Go</button>'}</div>
      ${KINGDOMS.map((k) => { const o = G.s.k[k.id]; return `<div class="zk-land ${o ? 'mine' : ''}" style="--g:${k.ground}"><i>${k.icon}</i><b>${k.name}</b><small>${o ? `${CASTLES[o.b[0]]}, ${Math.floor(o.people)} people${o.king ? ', 👑 King beaten' : ''}` : k.note}</small>${o ? (G.place === k.id ? '<em>You are here</em>' : `<button data-go="${k.id}">Go</button>`) : office ? `<button data-land="${k.id}" ${G.canBuy && G.s.coins >= k.price ? '' : 'disabled'}>Buy ${k.price} 🪙</button>` : `<em>${k.price} 🪙 at the Land Office</em>`}</div>`; }).join('')}</div>
      <button class="zk-go" data-a="close">Close</button>`);
    const mine = () => {
      const k = G.k; if (!k) return map();
      const d = kingdom(G.place as KId), hp = G.happy(), full = k.people > G.fed();
      open(`<h2>${d.icon} ${d.name}</h2><div class="zk-stats"><div><b>${Math.floor(k.people)} / ${G.room()}</b><small>🧍 people / room</small></div><div class="${full ? 'bad' : ''}"><b>${G.fed()}</b><small>🌾 can eat</small></div><div class="${hp < 30 ? 'bad' : ''}"><b>${hp < 30 ? '😡' : hp < 60 ? '😐' : '😄'} ${Math.round(hp)}%</b><small>happy</small></div><div><b>${G.income().toFixed(1)}</b><small>🪙 every second</small></div></div>
      ${full ? '<p>🍽️ People are hungry! Build or upgrade your farm.</p>' : ''}${hp < 30 ? '<p>⚠️ Your people are so grumpy that they\'re throwing moldy food at you!</p>' : ''}
      <h3>Taxes</h3><div class="zk-tax">${['🙂 Low', '😐 Normal', '😠 High'].map((l, i) => `<button data-tax="${i}" class="${k.tax === i ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p>${k.b[0] < 5 ? `Your castle is a <b>${CASTLES[k.b[0]]}</b>. The next one is the <b>${CASTLES[k.b[0] + 1]}</b>. It needs ${CASTLE_PEOPLE[k.b[0]]} people.` : k.king ? 'You\'re the <b>True King</b>!' : 'You have a <b>Royal Palace</b>! Ring its bell to fight the Moldy King.'}</p>
      <div class="zk-row"><button class="zk-go" data-a="shop">🛍️ Shop</button><button class="zk-go alt" data-a="close">Close</button></div>`);
    };
    const ask = () => {
      const a = G.asker; if (!a) return;
      G.openAsk = a.i; const q = ASKS[a.i];
      open(`<div class="zk-who">${q.who}</div><p class="zk-q">"${q.text}"</p><div class="zk-row"><button class="zk-go" data-ans="a">${q.a.label}</button><button class="zk-go" data-ans="b">${q.b.label}</button></div>`);
    };
    const won = () => {
      queue.length = 0; bigT = 0; big.classList.remove('show');
      stats(); recordStat(ID, 'Moldy King beaten');
      open(`<div class="zk-who">👑</div><h2>You're the True King!</h2><p>The Moldy King ran away crying cheese tears. Everyone who once threw moldy food at you is throwing <b>flowers</b>.</p><p>You went from number 100 to <b>number 1</b> in <b>${Math.floor(G.s.t / 60)} minutes</b>, caught <b>${G.s.caught}</b> pieces of moldy food and got splatted <b>${G.s.splats}</b> times.</p><p>Keep ruling, or buy the next kingdom at the Land Office in the old village!</p><button class="zk-go" data-a="close">Long live me!</button>`);
      for (let i = 0; i < 80; i++) bits.push({ x: G.p.x + (Math.random() - 0.5) * 700, y: G.p.y - 300 - Math.random() * 300, vx: 0, vy: 60 + Math.random() * 80, life: 5, max: 5, c: ['#ff6f91', '#ffd23a', '#6cc84a', '#5ac8fa'][i % 4], r: 5 });
    };
    const act = () => {
      if (isOpen() || !playing) return;
      snd.unlock();
      const u = G.press();
      if (u?.open === 'shop') shop(); else if (u?.open === 'office') map(true); else if (u?.open === 'ask') ask();
    };

    wrap.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return;
      snd.unlock();
      const d = b.dataset;
      if (d.b === 'exit') { stop(); onExit(); return; } // the hub leaves cleaning up to the game here
      if (d.b === 'mute') { G.s.muted = !G.s.muted; b.textContent = G.s.muted ? '🔇' : '🔊'; save(); }
      if (d.b === 'map' && playing && !G.show) map();
      if (d.b === 'kingdom' && playing) mine();
      if (d.a === 'play') { playing = true; wrap.classList.remove('menu'); close(); if (G.s.t < 1) how(); }
      if (d.a === 'new') open('<h2>Start over?</h2><p>Your village and your kingdoms will be gone.</p><div class="zk-row"><button class="zk-go bad" data-a="wipe">Start over</button><button class="zk-go alt" data-a="title">Keep my game</button></div>');
      if (d.a === 'wipe') { const m = G.s.muted; G = new Game({ ...freshSave(), muted: m }); kept = { caught: 0, favors: 0 }; bits = []; words = []; queue.length = 0; playing = true; wrap.classList.remove('menu'); save(); how(); }
      if (d.a === 'how') how();
      if (d.a === 'title') title();
      if (d.a === 'close') close();
      if (d.a === 'shop') shop();
      if (d.buy) { G.buy(d.buy as ItemId); shop(); save(); }
      if (d.go) { G.go(d.go as KId | 'town'); snap(); close(); save(); }
      if (d.land) { if (G.buyKingdom(d.land as KId)) { recordStat(ID, 'Kingdoms bought'); snap(); close(); save(); } else map(true); }
      if (d.tax && G.k) { G.k.tax = Number(d.tax); mine(); }
      if (d.ans) { const s = G.answer(d.ans as 'a' | 'b'); open(`<p class="zk-q">${s}</p><button class="zk-go" data-a="close">OK</button>`); }
    });

    // ---------- keys and touch ----------
    const LANE: Record<string, number> = { ArrowLeft: 0, KeyA: 0, ArrowDown: 1, KeyS: 1, ArrowUp: 2, KeyW: 2, ArrowRight: 3, KeyD: 3 };
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isOpen() || !playing) { if ((e.code === 'Enter' || e.code === 'Space') && !(document.activeElement instanceof HTMLButtonElement)) { const b = panel.querySelector<HTMLButtonElement>('.zk-go:not([data-ans])'); if (b && !e.repeat && !panel.querySelector('[data-ans]')) { e.preventDefault(); b.click(); } } return; }
      if (e.code in LANE || e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      if (G.show && e.code in LANE) { G.hitNote(LANE[e.code]); return; }
      keys.add(e.code);
      if (e.code === 'Space') { snd.unlock(); G.swing(); }
      if (e.code === 'KeyE' || e.code === 'Enter') act();
      if (e.code === 'KeyM' && !G.show) map();
    };
    const up = (e: KeyboardEvent) => { keys.delete(e.code); };
    const blur = () => { keys.clear(); drag = null; stick.classList.remove('show'); };
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur);
    cv.addEventListener('pointerdown', (e) => { if (!playing || isOpen() || drag || G.show) return; snd.unlock(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; try { cv.setPointerCapture(e.pointerId); } catch { /* fine */ } const r = wrap.getBoundingClientRect(); stick.style.left = `${e.clientX - r.left}px`; stick.style.top = `${e.clientY - r.top}px`; stick.classList.add('show'); (stick.firstElementChild as HTMLElement).style.transform = ''; });
    cv.addEventListener('pointermove', (e) => { if (!drag || drag.id !== e.pointerId) return; let x = e.clientX - drag.x, y = e.clientY - drag.y; const d = Math.hypot(x, y); if (d > 46) { x *= 46 / d; y *= 46 / d; } drag.dx = d < 7 ? 0 : x / 46; drag.dy = d < 7 ? 0 : y / 46; (stick.firstElementChild as HTMLElement).style.transform = `translate(${x}px,${y}px)`; });
    const lift = (e: PointerEvent) => { if (drag?.id === e.pointerId) { drag = null; stick.classList.remove('show'); } };
    cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
    useB.addEventListener('pointerdown', (e) => { e.preventDefault(); act(); });
    swingB.addEventListener('pointerdown', (e) => { e.preventDefault(); snd.unlock(); if (playing && !isOpen()) G.swing(); });
    lanes.forEach((b, i) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); G.hitNote(i); }));

    // ---------- every frame ----------
    const aim = () => { const z = sizeOf(G.place), vw = W / cam.s, vh = H / cam.s; const y0 = G.show ? G.p.y + 60 : G.p.y - 30; return { x: vw > z.w ? (z.w - vw) / 2 : Math.max(0, Math.min(z.w - vw, G.p.x - vw / 2)), y: vh > z.h ? (z.h - vh) / 2 : Math.max(0, Math.min(z.h - vh, y0 - vh / 2)) }; };
    const snap = () => { const a = aim(); cam.x = a.x; cam.y = a.y; bits = []; words = []; };
    const set = (el: HTMLElement, s: string) => { if (el.textContent !== s) el.textContent = s; };
    const effects = () => {
      for (const f of G.fx) {
        if (f.k === 'snd') snd.play(f.id);
        else if (f.k === 'txt') { if (words.length < 30) words.push({ x: f.x + (Math.random() - 0.5) * 16, y: f.y, t: 0, s: f.s, c: f.c }); }
        else if (f.k === 'puff') for (let i = 0; i < f.n && bits.length < 260; i++) { const a = Math.random() * 6.3, v = 40 + Math.random() * 130, l = 0.35 + Math.random() * 0.4; bits.push({ x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: l, max: l, c: f.c, r: 3 + Math.random() * 5 }); }
        else if (f.k === 'big') queue.push({ s: f.s, sub: f.sub });
        else if (f.k === 'toast') { set(toastEl, f.s); toastEl.classList.add('show'); toastT = 3; }
        else if (f.k === 'shake') shake = f.n;
      }
      G.fx = [];
    };
    const hud = () => {
      const s = G.s, r = RANKS[s.rank], k = G.k, pop = G.pop;
      wrap.classList.toggle('land', !!k);
      if (k) { const d = kingdom(G.place as KId), hp = G.happy(); set(top.name, `${k.king ? '👑' : d.icon} ${d.name}`); top.bar.style.width = `${hp}%`; set(top.sub, `${hp < 30 ? '😡' : hp < 60 ? '😐' : '😄'} ${Math.round(hp)}% happy · 🧍 ${Math.floor(k.people)}/${G.room()}`); } else { set(top.name, `${r.icon} ${r.name}`); top.bar.style.width = `${pop}%`; set(top.sub, `Popularity ${Math.floor(pop)}% · #${G.number} of 100`); }
      set(top.pills, k ? `🪙 ${Math.floor(s.coins)}  +${G.income().toFixed(1)}/s` : `🪙 ${Math.floor(s.coins)}   🧺 ${s.food}/${G.basket}${s.bread ? `   🥖 ${s.bread}` : ''}`);
      set(task, G.show ? 'Hit each arrow when it reaches the line!' : G.task());
      const u = playing && !isOpen() ? G.use() : null;
      useB.classList.toggle('show', !!u); if (u) set(useB, `${u.icon} ${u.label}`);
      const king = G.foes.find((f) => f.kind === 'king'); bossEl.classList.toggle('show', !!king); if (king) (bossEl.querySelector('i') as HTMLElement).style.width = `${(Math.max(0, king.hp) / king.max) * 100}%`;
      showEl.classList.toggle('show', !!G.show);
      if (G.show) {
        const w = G.show; set(hitEl, w.lastT > 0 ? w.last : '');
        lanes.forEach((b, l) => {
          const box = b.firstElementChild!, now = w.notes.filter((n) => n.lane === l && !n.state && n.at - w.t < 1.7);
          while (box.children.length < now.length) box.appendChild(document.createElement('i'));
          while (box.children.length > now.length) box.lastElementChild!.remove();
          now.forEach((n, i) => { const el = box.children[i] as HTMLElement; el.style.top = `${(1 - (n.at - w.t) / 1.7) * 100}%`; if (!el.textContent) el.textContent = ['←', '↓', '↑', '→'][l]; });
        });
      }
    };
    const frame = (now: number) => {
      if (dead) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; T += dt;
      if (playing && !isOpen()) {
        const h = (a: string, b: string) => (keys.has(a) || keys.has(b) ? 1 : 0);
        G.move = drag ? { x: drag.dx, y: drag.dy } : { x: h('ArrowRight', 'KeyD') - h('ArrowLeft', 'KeyA'), y: h('ArrowDown', 'KeyS') - h('ArrowUp', 'KeyW') };
        G.step(dt); if ((saveT += dt) > 6) { saveT = 0; save(); stats(); }
        if (G.ended) { G.ended = false; effects(); save(); won(); }
      }
      effects();
      for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; if (b.max < 4) b.vy += 260 * dt; b.life -= dt; } bits = bits.filter((b) => b.life > 0);
      for (const w of words) w.t += dt; words = words.filter((w) => w.t < 1.3);
      if (toastT > 0 && (toastT -= dt) <= 0) toastEl.classList.remove('show');
      if (bigT > 0) { if ((bigT -= dt) <= 0) big.classList.remove('show'); } else if (queue.length && !isOpen()) { const q = queue.shift()!; big.firstElementChild!.textContent = q.s; big.lastElementChild!.textContent = q.sub; big.classList.add('show'); bigT = queue.length ? 1.6 : 2.6; }
      const a = aim(), f = Math.min(1, dt * 7); cam.x += (a.x - cam.x) * f; cam.y += (a.y - cam.y) * f; shake *= 1 - Math.min(1, dt * 9);
      draw(c, G, { x: cam.x + (Math.random() - 0.5) * shake, y: cam.y + (Math.random() - 0.5) * shake, s: cam.s }, W, H, T, bits, words, me);
      drawFriends();
      hud();
    };
    const leave = () => { if (G.s.t > 1) { save(); stats(); } };
    const hide = () => { if (document.hidden) { leave(); blur(); } else me = lookNow(); };
    addEventListener('pagehide', leave); document.addEventListener('visibilitychange', hide);
    if (G.s.muted) $('[data-b=mute]').textContent = '🔇';
    snap(); title(); raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV || new URLSearchParams(location.search).has('zktest')) (window as unknown as Record<string, unknown>).__zk = { get G() { return G; }, snap, won };
    function stop() {
      if (dead) return;
      dead = true; friends.close(); cancelAnimationFrame(raf); leave(); ro.disconnect(); snd.close(); dropPics();
      removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur); removeEventListener('pagehide', leave); document.removeEventListener('visibilitychange', hide);
      wrap.remove();
    }
    return stop;
  },
};
export default game;
