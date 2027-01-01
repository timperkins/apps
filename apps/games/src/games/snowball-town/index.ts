// Snowball Town: roll a tiny snowball through a town and everything you touch sticks to it, roll over anybody smaller,
// and at the end everybody's snowball stands up as a snowman made of what it picked up, and the snowmen fight.
// The rules are in sim.ts, the town in data.ts, the 3D in render.ts and models.ts.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { getCharacter, onCharacterChange, randomCharacter, type Character } from '../../hub/character';
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { takeBoost } from '../../hub/boosts';
import { together, TOGETHER_COLORS } from '../../net/together';
import { makeAudio } from './audio';
import { CYCLE, KINDS, meters, rng, THEMES } from './data';
import { Render, type Look } from './render';
import { Sim, type Ball, type Out, type Tell } from './sim';

const ID = 'snowball-town', MUTE_KEY = 'snowball-town-mute';
/** What a device shares: which town it's in, the clock, and the snowballs it moves (your own, and the computer's if you're the host). */
interface Seen { n: number; T: number; l: Tell[] }

const CARDS: Card[] = [
  { id: 'sticky', icon: '🧲', name: 'Sticky snow', note: 'You grab things from a bit farther away.', max: 4 },
  { id: 'thick', icon: '❄️', name: 'Thick snow', note: 'Everything makes you grow 15% more.' },
  { id: 'slick', icon: '⛸️', name: 'Slick ice', note: 'You roll 8% faster.', max: 4 },
  { id: 'arm', icon: '💪', name: 'Strong arm', note: 'Your snowman throws 20% harder.' },
  { id: 'packed', icon: '🛡️', name: 'Packed tight', note: 'Your snowman has 15% more health.' },
];
const MILESTONES = [1.5, 3, 5];

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
function mix(a: Seen, b: Seen, f: number): Seen {
  if (a.n !== b.n) return b;
  return {
    n: b.n, T: lerp(a.T, b.T, f),
    l: b.l.map((t) => {
      const o = a.l.find((x) => x[0] === t[0]); if (!o || Math.hypot(o[1] - t[1], o[2] - t[2]) > 12) return t;
      const m = [...t] as Tell; let d = (t[4] - o[4]) % 6.2832; if (d > Math.PI) d -= 6.2832; if (d < -Math.PI) d += 6.2832;
      m[1] = lerp(o[1], t[1], f); m[2] = lerp(o[2], t[2], f); m[3] = lerp(o[3], t[3], f); m[4] = o[4] + d * f; return m;
    }),
  };
}

const game: GameModule = {
  mount(root, { onExit }) {
    if (!hasWebGL2()) return showNo3D(root, 'Snowball Town', onExit);
    root.innerHTML = `<div class="sb">
      <canvas></canvas><div class="sb-floats"></div>
      <div class="sb-hud" hidden>
        <div class="sb-size"><b></b><div class="sb-next"><i></i><span></span></div></div>
        <div class="sb-clock"></div><ol class="sb-rank"></ol>
        <div class="sb-acts"><button data-a="throw" hidden><i>🎯</i><span>THROW</span></button><button data-a="dash"><i>💨</i><span>DASH</span></button></div>
      </div>
      <div class="sb-btns"><button data-a="mute" title="Sound" aria-label="Sound"></button><button data-a="exit" title="Back to games" aria-label="Back to games">✕</button></div>
      <div class="sb-stick" hidden><i></i></div>
      <div class="sb-over" hidden></div>
      <div class="sb-title"><div><h1>SNOWBALL<br> TOWN</h1><p>Roll up the whole town. Then your snowball gets up and fights!</p></div><div><button class="sb-big" data-a="play">▶ Play</button><div class="sb-row"><button class="sb-big alt" data-a="how">How to play</button></div></div></div>
      <div class="sb-dim" hidden><div class="sb-card">
        <button class="sb-x" data-a="close" aria-label="Close">✕</button><h2>How to play</h2>
        <p>⚪ <b>Roll into things and they stick.</b> Start with carrots and mittens. The bigger you get, the bigger the things you can pick up: bikes, cars, whole houses!</p>
        <p>😱 A snowball that’s <b>bigger</b> than you can roll over you and take your stuff. If you’re bigger, do it to them!</p>
        <p>⛄ After 2 and a half minutes, everybody’s snowball stands up as a <b>giant snowman</b>. Throw your cars and houses at the others. The last snowman standing wins.</p>
        <p class="for-touch"><b>Drag</b> anywhere to roll. <b>💨 Dash</b> gets you away, and <b>🎯 Throw</b> (hold it) is for the fight.</p>
        <p class="for-keys"><b>Arrows or WASD</b> roll. <b>Shift</b> dashes. <b>Space</b> throws in the fight (hold it).</p>
        <div class="sb-row"><button class="sb-big" data-a="close">OK</button></div></div></div>
    </div>`;
    const el = root.querySelector<HTMLElement>('.sb')!, $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('canvas'), floats = $('.sb-floats'), hud = $('.sb-hud'), sizeEl = $('.sb-size b'), nextEl = $('.sb-next'), clockEl = $('.sb-clock'), rankEl = $('.sb-rank'), title = $('.sb-title'), dim = $('.sb-dim'), stick = $('.sb-stick'), over = $('.sb-over'), dashBtn = $('[data-a=dash]'), throwBtn = $('[data-a=throw]');
    let muted = localStorage.getItem(MUTE_KEY) === '1';
    const audio = makeAudio(() => muted), myId = `p${Math.random().toString(36).slice(2, 8)}`;
    const sim = new Sim(Math.floor(Math.random() * 2 ** 31), myId);
    let playing = false, page = false;

    // ---------- friends ----------
    /** Who a snowball belongs to: its color and its person. */
    const looks = new Map<string, Look>();
    const crew = Array.from({ length: 8 }, (_, i): Character => ({ ...randomCharacter(rng(5150 + i * 31)), hat: i % 2 ? 'beanie' : 'cap', cape: 'none' }));
    const lookOf = (b: Ball): Look => {
      if (b.u === myId) return { color: friends.color, char: getCharacter() };
      const l = looks.get(b.u); if (l) return l;
      const i = Number(b.u.slice(1)) || 0; return { color: TOGETHER_COLORS[(7 - i) % 8], char: crew[i % 8] };
    };
    const gfx = new Render(canvas, lookOf);
    const friends = together<Seen>(root, {
      game: ID, mix, compact: true, format: (n) => `${n.toFixed(1)} m`, busy: () => playing && sim.phase !== 'over',
      onChange: () => { if (friends?.isHost && friends.count > 1) { const [k, d] = sim.news(); friends.send(k, d); }; },
      onWorld: (w) => { const s = (w as { s?: unknown } | null)?.s; if (typeof s === 'number') { sim.rebase(s); again(); } },
    });
    friends.setWorld({ s: sim.base });
    /** You came into somebody else's town: come in like a newcomer. */
    function again() { if (sim.me) { sim.leave(); sim.enter(friends.name); } }
    for (const k of ['took', 'hit', 'spill', 'thr', 'ow', 'bonk', 'ko', 'end', 'fresh', 'sync'] as const) friends.listen(k, (_, d) => { const n = sim.n; sim.hear([k, d] as Out); if (k === 'sync' && sim.n !== n) { sim.hear([k, d] as Out); again(); } });

    let lastT = 0, hostGone = 0;
    function net(dt: number) {
      const others = friends.others(), heard = new Set<string>(); let host = false, lower = false;
      for (const o of others) {
        const v = o.view; if (!v || !Array.isArray(v.l)) continue;
        if (o.id === 0) { host = true; if (v.T !== lastT) { lastT = v.T; sim.clock(v.T); } }
        if (o.id < friends.me) lower = true;
        for (const t of v.l) {
          if (!Array.isArray(t) || typeof t[0] !== 'string') continue;
          const bot = t[0][0] === 'b'; heard.add(t[0]);
          if (!bot) looks.set(t[0], { color: o.color, char: o.char });
          if (v.n === sim.n && !(bot && sim.host)) sim.told(t, bot, dt);
        }
      }
      sim.keep(heard, dt);
      // the host's screen is off: the next player looks after the computer snowballs until it's back
      hostGone = friends.isHost || host || sim.phase === 'over' ? 0 : hostGone + dt;
      sim.host = friends.isHost || (hostGone > 4 && !lower);
      const live = sim.phase !== 'over' && (playing || (friends.count > 1 && friends.isHost));
      if (live !== wasLive) { wasLive = live; friends.playing(live); }
    }
    let wasLive = false;

    // ---------- words on the screen ----------
    function float(text: string, b: { x: number; z: number; r: number }, big = false) {
      const p = gfx.screen(b.x, b.r * 2.4, b.z); if (!p || floats.childElementCount > 10) return;
      const s = document.createElement('span'); s.textContent = text; s.className = big ? 'big' : ''; s.style.left = `${p.x + (Math.random() - 0.5) * 70}px`; s.style.top = `${p.y}px`;
      s.addEventListener('animationend', () => s.remove()); floats.appendChild(s);
    }
    let sayT = 0;
    function say(text: string, sub = '', secs = 2.4) {
      el.querySelector('.sb-say')?.remove(); if (!playing) return;
      const s = document.createElement('div'); s.className = 'sb-say'; s.innerHTML = `${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}`; el.insertBefore(s, title); sayT = secs;
    }
    function count(text: string) { const c = document.createElement('div'); c.className = 'sb-count'; c.textContent = text; el.insertBefore(c, title); setTimeout(() => c.remove(), 850); }
    const nameOf = (u: string) => (u === myId ? 'You' : sim.balls.get(u)?.name ?? 'Somebody');

    // ---------- playing ----------
    let found = new Set<string>(), mile = 0;
    function play() {
      const company = friends.others().some((o) => o.view?.l?.some((t) => t[0][0] !== 'b'));
      if (!company) { sim.restart((Math.floor(sim.n / 3) + 1) * 3); friends.send('fresh', { n: sim.n }); }
      playing = true; title.hidden = true; hud.hidden = false; begin(); sim.enter(friends.name); if (sim.me && sim.phase === 'roll' && takeBoost('size')) sim.me.best = sim.me.r *= 1.7; gfx.jump();
      if (sim.phase === 'fight') say('⛄ Snowman fight!', 'You’re in the next town. Watch this one!', 4);
      else if (sim.phase === 'roll') say(`${THEMES[sim.n % 3].icon} ${THEMES[sim.n % 3].name}`, 'Roll into things to pick them up!', 3);
    }
    function stop() { playing = false; sim.leave(); title.hidden = false; hud.hidden = over.hidden = true; el.querySelector('.sb-say')?.remove(); release(); }
    function begin() { found = new Set(); mile = 0; resetPerks(); over.hidden = true; }

    function results() {
      const me = sim.me, rows = sim.rank.map((u) => sim.balls.get(u)).filter((b): b is Ball => !!b), big = [...rows].sort((a, b) => b.best - a.best)[0], won = rows[0]?.u === myId;
      if (rows[0]) gfx.party(rows[0].x, 8, rows[0].z, 16);
      if (!playing || !me) return;
      audio.play(won ? 'win' : 'lose');
      if (won) { recordStat(ID, 'Snowman fights won'); gameEvent('win', 2); }
      recordStat(ID, 'Towns rolled up'); recordBest(ID, 'Biggest snowball (cm)', Math.round(me.best * 200));
      over.innerHTML = `<h2>${won ? '👑 You win!' : rows[0] ? `👑 ${esc(nameOf(rows[0].u))} wins!` : 'Good fight!'}</h2><ol>${rows.slice(0, 8).map((b, i) => `<li class="${b.u === myId ? 'me' : ''}" style="--c:${lookOf(b).color}"><em>${i + 1}</em><b>${esc(nameOf(b.u))}</b>${b === big ? '<u>⚪ Biggest</u>' : ''}${b.kos ? `<u>💥${b.kos}</u>` : ''}<span>${meters(b.best)}</span></li>`).join('')}</ol><div class="sb-row"><button class="sb-big" data-a="next">Next town <small></small></button><button class="sb-big alt" data-a="menu">Menu</button></div>`;
      over.hidden = false;
    }

    function react() {
      const near = (x: number, z: number) => { const a = sim.me; return !a || a.out || Math.hypot(a.x - x, a.z - z) < 26 + a.r * 6; };
      for (const e of sim.events.splice(0)) {
        const mine = 'u' in e && e.u === myId;
        if (e.k === 'pick' && mine && sim.me) {
          const k = KINDS[sim.items[e.item].k], s = Math.cbrt(k.vol), id = k.name; audio.play('pick', s);
          if (!found.has(id)) { found.add(id); if (k.need > 0.6) float(`${k.icon} ${k.name}!`, sim.me, k.vol > 2); }
          if (s > 0.9) { gfx.puff(sim.me.x, sim.me.r, sim.me.z, '#ffffff', 8, 5 + s * 2, 0.2 + s * 0.12); gfx.bump(Math.min(0.7, s * 0.2)); }
          if (k.id.startsWith('house') || k.id === 'shop') recordStat(ID, 'Houses picked up');
          gameEvent(s > 1.3 ? 'score' : 'coin');
        }
        if (e.k === 'bump' && mine) { audio.play('bump'); gfx.bump(e.hard ? 0.4 : 0.2); gfx.puff(e.x, 0.6, e.z, '#ffffff', 6, 4, 0.25); }
        if (e.k === 'dash') { if (mine) audio.play('dash'); const b = sim.balls.get(e.u); if (b) gfx.puff(b.x, 0.4, b.z, '#ffffff', 10, 4 + b.r, 0.25 + b.r * 0.08); }
        if (e.k === 'over') {
          gfx.puff(e.x, 1, e.z, '#ffffff', 22, 7 + e.r, 0.3 + e.r * 0.1); gfx.puff(e.x, 1, e.z, '#ffd23f', 8, 7 + e.r, 0.25 + e.r * 0.06);
          if (e.a === myId) { audio.play('over'); gfx.bump(0.7); say(`You rolled over ${nameOf(e.v)}!`, 'All their stuff is yours'); recordStat(ID, 'Snowballs rolled over'); gameEvent('ko'); }
          if (e.v === myId) { audio.play('squashed'); gfx.bump(1); say(`😵 ${nameOf(e.a)} rolled over you!`, 'You’re safe for 4 seconds. Go!'); }
        }
        if (e.k === 'throw') { const b = sim.balls.get(e.u); if (b && (mine || near(b.x, b.z))) audio.play('throw'); }
        if (e.k === 'ow') {
          gfx.puff(e.x, 5, e.z, '#ffffff', 14, 8, 0.5); gfx.ouch(e.v); audio.play('splat');
          const b = sim.balls.get(e.v); if (b && (e.v === myId || e.by === myId)) { const p = gfx.screen(b.x, 12, b.z); if (p) float(`-${Math.round(e.dmg)}`, { x: b.x, z: b.z, r: 4 }, e.by === myId); }
          if (e.v === myId) gfx.bump(0.6);
        }
        if (e.k === 'ko') { const b = sim.balls.get(e.v); if (b) { gfx.puff(b.x, 4, b.z, '#ffffff', 40, 13, 0.9, 1.3); gfx.bump(0.8); } audio.play('ko'); if (e.v === myId) { say('💥 Your snowman fell apart!', `${nameOf(e.by)} got you. Watch who wins!`, 3); release(); } else if (e.by === myId) { say(`💥 You knocked out ${nameOf(e.v)}!`); gameEvent('ko', 2); } }
        if (e.k === 'phase') {
          if (e.p === 'roll') { begin(); if (playing) { if (!sim.me) sim.enter(friends.name); say(`${THEMES[e.n % 3].icon} ${THEMES[e.n % 3].name}`, 'Roll into things to pick them up!', 3); audio.play('go'); } }
          if (e.p === 'fight' && playing) { audio.play('fight'); say('⛄ Everybody, get up!', 'Throw your stuff. Last snowman standing wins!', 4); }
          if (e.p === 'over') results();
        }
      }
    }

    const onClick = (e: Event) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (e.target === dim) { page = false; dim.hidden = true; return; }
      if (!b) return;
      audio.unlock(); b.blur(); const a = b.dataset.a;
      if (a !== 'mute' && a !== 'dash' && a !== 'throw') audio.play('tap');
      if (a === 'play') play();
      if (a === 'how') { page = true; dim.hidden = false; }
      if (a === 'close') { page = false; dim.hidden = true; }
      if (a === 'menu') stop();
      if (a === 'next' && sim.phase === 'over') { sim.restart(); friends.send('fresh', { n: sim.n }); }
      if (a === 'exit') onExit();
      if (a === 'mute') { muted = !muted; localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); muteBtn(); audio.play('tap'); }
    };
    const muteBtn = () => { $('[data-a=mute]').textContent = muted ? '🔇' : '🔊'; };
    muteBtn(); el.addEventListener('click', onClick);

    // ---------- controls ----------
    const keys = new Set<string>(), DIR: Record<string, [number, number]> = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
    let drag: { id: number; x: number; y: number; dx: number; dy: number } | null = null, holding = false, dashNow = 0;
    function release() { keys.clear(); drag = null; stick.hidden = true; holding = false; }
    const typing = (e: KeyboardEvent) => (e.target as HTMLElement | null)?.matches?.('input, textarea');
    const onKey = (e: KeyboardEvent) => {
      if (typing(e) || e.ctrlKey || e.metaKey) return;
      if (DIR[e.code]) { keys.add(e.code); e.preventDefault(); audio.unlock(); }
      if (playing && e.code === 'Space') { e.preventDefault(); if (sim.phase === 'fight') holding = true; else if (!e.repeat) dashNow = 0.25; }
      if (e.repeat) return;
      if (playing && (e.code === 'ShiftLeft' || e.code === 'ShiftRight')) dashNow = 0.25;
      if (!playing && !page && (e.code === 'Enter' || e.code === 'Space') && !(e.target as HTMLElement).closest?.('button')) { e.preventDefault(); audio.unlock(); play(); }
    };
    const onUp = (e: KeyboardEvent) => { keys.delete(e.code); if (e.code === 'Space') holding = false; };
    const REACH = 46, knob = () => { (stick.firstElementChild as HTMLElement).style.transform = drag ? `translate(${drag.dx * REACH}px, ${drag.dy * REACH}px)` : ''; };
    const put = () => { if (!drag) return; const r = el.getBoundingClientRect(); stick.style.left = `${drag.x - r.left}px`; stick.style.top = `${drag.y - r.top}px`; };
    const onDown = (e: PointerEvent) => {
      audio.unlock(); if (drag || !playing || page) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ }
      put(); stick.hidden = false; knob();
    };
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      let x = (e.clientX - drag.x) / REACH, y = (e.clientY - drag.y) / REACH; const l = Math.hypot(x, y);
      // the stick comes along when your thumb goes farther, so turning around is always quick
      if (l > 1.35) { drag.x += (x - (x / l) * 1.35) * REACH; drag.y += (y - (y / l) * 1.35) * REACH; put(); }
      if (l > 1) { x /= l; y /= l; } drag.dx = x; drag.dy = y; knob();
    };
    const onLift = (e: PointerEvent) => { if (drag?.id === e.pointerId) { drag = null; stick.hidden = true; } };
    const onDash = (e: PointerEvent) => { e.preventDefault(); audio.unlock(); dashNow = 0.25; };
    const onThrow = (e: PointerEvent) => { e.preventDefault(); audio.unlock(); holding = true; try { throwBtn.setPointerCapture(e.pointerId); } catch { /* already gone */ } };
    const offThrow = () => { holding = false; };
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onUp); window.addEventListener('blur', release);
    canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onLift); canvas.addEventListener('pointercancel', onLift);
    dashBtn.addEventListener('pointerdown', onDash); throwBtn.addEventListener('pointerdown', onThrow); throwBtn.addEventListener('pointerup', offThrow); throwBtn.addEventListener('pointercancel', offThrow);
    const noMenu = (e: Event) => e.preventDefault(); el.addEventListener('contextmenu', noMenu);
    const fit = () => gfx.resize(el.clientWidth || 1, el.clientHeight || 1), ro = new ResizeObserver(fit); ro.observe(el); fit();
    const offChar = onCharacterChange(() => gfx.dress());
    const onHide = () => { if (document.hidden) release(); }; document.addEventListener('visibilitychange', onHide);

    // ---------- every frame ----------
    let raf = 0, last = 0, hudT = 0, lastCount = 0;
    function frame(now: number) { raf = requestAnimationFrame(frame); const gap = last ? (now - last) / 1000 : 0; last = now; tick(gap); }
    function tick(gap: number, draw = true) {
      const dt = Math.min(0.1, gap), me = sim.me, b = sim.boost;
      // with friends the clock never waits; alone, the town waits for you
      if (gap > 0.1 && friends.count > 1) sim.T += Math.min(gap - 0.1, CYCLE * 20);
      b.reach = (modOn('magnet') ? 3 : 0) + perk('sticky') * 0.35; b.speed = (modOn('turbo') ? 1.5 : 1) * 1.08 ** perk('slick'); b.grab = modOn('mega') ? 1.8 : 1; b.grow = 1.15 ** perk('thick');
      b.dmg = 1.2 ** perk('arm'); b.hp = 1.15 ** perk('packed'); b.quick = modOn('quick') ? 2.2 : 1; b.god = modOn('god'); sim.tough = advanced();
      net(dt);
      if (me) {
        let x = 0, z = 0; for (const k of keys) { x += DIR[k]?.[0] ?? 0; z += DIR[k]?.[1] ?? 0; } if (drag) { x = drag.dx; z = drag.dy; }
        const l = Math.hypot(x, z); me.in.x = l > 1 ? x / l : x; me.in.z = l > 1 ? z / l : z;
        if (dashNow > 0) { dashNow = sim.dash(me) ? 0 : dashNow - dt; } if (holding) sim.throwAt(me);
      }
      for (let left = dt; left > 0.0001; left -= 1 / 60) sim.step(Math.min(left, 1 / 60));
      for (const m of sim.out.splice(0) as Out[]) friends.send(m[0], m[1]);
      react();
      if (sim.me && sim.phase === 'roll' && mile < MILESTONES.length && sim.me.r >= MILESTONES[mile]) { mile++; offerCards('You got big! Pick a card', CARDS); }
      const list: Tell[] = []; for (const o of sim.balls.values()) if (o.mine) list.push(sim.tell(o));
      friends.share({ n: sim.n, T: sim.T, l: list });
      if (draw) gfx.draw(sim, dt, !playing);
      const v = sim.me ? Math.hypot(sim.me.vx, sim.me.vz) : 0; audio.roll(sim.phase === 'roll' && playing ? Math.min(1, v / 9) : 0, sim.me?.r ?? 1);
      if (playing) showHud(dt);
      if (sayT > 0 && (sayT -= dt) <= 0) el.querySelector('.sb-say')?.remove();
    }
    function showHud(dt: number) {
      const me = sim.me, left = Math.ceil(sim.left), n = sim.phase === 'roll' && left <= 5 ? left : sim.intro > 0 && sim.intro <= 3 ? Math.ceil(sim.intro) : 0;
      if (n !== lastCount) { if (n) { count(`${n}`); audio.play('count'); } else if (sim.phase === 'fight' && lastCount === 1 && !sim.intro) { count('GO!'); audio.play('go'); } lastCount = n; }
      if (me) { dashBtn.style.setProperty('--w', `${Math.max(0, Math.min(1, me.wait / (sim.phase === 'fight' ? 2.2 : 4))) * 100}%`); }
      if ((hudT -= dt) > 0) return; hudT = 0.15;
      hud.dataset.p = sim.phase; throwBtn.hidden = sim.phase !== 'fight' || !me || me.out > 0; dashBtn.hidden = sim.phase === 'over' || !me || me.out > 0;
      clockEl.textContent = sim.phase === 'over' ? '' : `${sim.phase === 'fight' ? '⛄' : '⏱️'} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; clockEl.classList.toggle('hot', sim.phase === 'roll' && left <= 15);
      if (sim.phase === 'over') { const s = over.querySelector('small'); if (s) s.textContent = `(${left})`; }
      if (me) {
        const next = KINDS.find((k) => k.need > me.r && k.need > 0.6), i = next ? KINDS.indexOf(next) : 0, from = next ? Math.max(0.5, KINDS[i - 1].need) : 0;
        if (sim.phase === 'fight') { sizeEl.textContent = `❤️ ${Math.ceil(me.hp)}`; nextEl.lastElementChild!.textContent = me.stuff ? `🎯 ${me.stuff} to throw` : '❄️ Snow only'; (nextEl.firstElementChild as HTMLElement).style.width = `${(me.hp / me.max) * 100}%`; }
        else { sizeEl.textContent = `⚪ ${meters(me.r)}`; nextEl.lastElementChild!.textContent = next ? `Next: ${next.icon} ${next.name}` : 'You can pick up anything!'; (nextEl.firstElementChild as HTMLElement).style.width = `${next ? Math.min(1, Math.max(0.04, (me.r - from) / (next.need - from))) * 100 : 100}%`; }
        friends.score(Math.round(me.best * 20) / 10);
      }
      const l = sim.phase === 'fight' ? sim.standings() : [...sim.balls.values()].sort((a, b) => b.r - a.r);
      const html = l.slice(0, 8).map((b) => `<li class="${b.u === myId ? 'me' : ''}${sim.phase === 'fight' && b.out ? ' out' : ''}" style="--c:${lookOf(b).color}"><b>${esc(nameOf(b.u))}</b> ${sim.phase === 'fight' ? (b.out ? '💥' : `❤️${Math.ceil(b.hp)}`) : meters(b.r)}</li>`).join('');
      if (rankEl.innerHTML !== html) rankEl.innerHTML = html;
    }
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV || location.search.includes('sbtest')) (window as unknown as { __sb: unknown }).__sb = { sim, gfx, play, friends, tick, hold() { cancelAnimationFrame(raf); } };

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onUp); window.removeEventListener('blur', release); document.removeEventListener('visibilitychange', onHide);
      ro.disconnect(); offChar(); friends.close(); audio.close(); gfx.dispose(); root.innerHTML = '';
    };
  },
};
export default game;
