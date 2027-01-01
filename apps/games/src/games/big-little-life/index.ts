// Big Little Life, from Tim's ask: "a game where you go through a character's life, you're not that character, you're
// watching, but you can walk outside, walk anywhere, and it should be like a multiple choice thing". You're a little
// star floating beside someone from their first word to their 90th birthday. Walk them around a 3D town, and at every
// big moment you pick what happens. Story in data.ts, rules in life.ts, the town in world.ts, drawing in render.ts.
import './style.css';
import { recordBest } from '../../hub/account';
import { characterSvg, type Character } from '../../hub/character';
import { onTap } from '../../hub/mods/tap';
import { gameEvent, modOn } from '../../hub/mods/state';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { onBoost } from '../../hub/boosts';
import { together } from '../../net/together';
import type { GameModule } from '../types';
import { closeSound, mumble, sound } from './audio';
import { CHATS, ENDINGS, EVENTS, FUNS, JOBS, PEOPLE, PET_NAMES, STAGES, STATS, type Fun, type Opt, type Stat } from './data';
import { EXTRA_BOXES } from './extras';
import { befriend, canPick, choose, ending, event, lookNow, newLife, personLook, personScale, randomBaby, sub, tryFun, type Change, type Life } from './life';
import { POSE_LEN, View, splitEmoji, type Actor, type Pose } from './render';
import { ITEMS, POND, SPOTS, WATER, groundAt, inside, path, push, setExtra } from './world';

const ID = 'big-little-life', SAVE = 'big-little-life-v1';
interface Saved { life: Life | null; ends: string[]; lives: number }
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

interface Walker { id: string; name: string; look: Character; scale: number; x: number; z: number; yaw: number; speed: number; path: { x: number; z: number }[]; wait: number; haunts: string[]; hold: string; pose: Pose; poseT: number; pitch: number }
const FUN_AT = new Map(ITEMS.filter((i) => i.fun).map((i) => [i.fun![0], { x: i.fun![1], z: i.fun![2], tx: i.x, tz: i.z }]));

const game: GameModule = {
  mount(root, { onExit }) {
    if (!hasWebGL2()) return showNo3D(root, 'Big Little Life', onExit);
    const phone = matchMedia('(pointer: coarse)').matches;
    root.innerHTML = `<div class="bll"><canvas class="bll-canvas" tabindex="0" aria-label="The town"></canvas><div class="bll-bars"></div><div class="bll-ui"></div></div>`;
    const el = root.querySelector<HTMLElement>('.bll')!, canvas = root.querySelector<HTMLCanvasElement>('.bll-canvas')!, ui = root.querySelector<HTMLElement>('.bll-ui')!, bars = root.querySelector<HTMLElement>('.bll-bars')!;
    const view = new View(canvas, phone);

    let save: Saved = { life: null, ends: [], lives: 0 };
    try { const s = JSON.parse(localStorage.getItem(SAVE) ?? 'null') as Saved | null; if (s) save = { life: s.life?.v === 1 ? s.life : null, ends: s.ends ?? [], lives: s.lives ?? 0 }; } catch { /* a broken save: start over */ }
    const store = () => {
      if (L) { L.x = hero.x; L.z = hero.z; }
      save.life = L ?? save.life;
      try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { // out of room: let go of the oldest photos
        for (const m of save.life?.log.slice(0, 12) ?? []) delete m.photo;
        try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* no room at all */ }
      }
    };

    type Mode = 'title' | 'play' | 'talk' | 'scene' | 'card';
    let mode: Mode = 'title', L: Life | null = null;
    const hero = { x: SPOTS.yard.x, z: SPOTS.yard.z, y: 0, vy: 0, vx: 0, vz: 0, yaw: 0, speed: 0, pose: 'none' as Pose, poseT: 0, emoji: [] as string[], air: 0 };
    let walk: { x: number; z: number }[] = [], goal: { kind: 'event' | 'fun' | 'npc' | 'spot'; id: string } | null = null;
    let watch = false, riding = false, autoWait = 1.5;
    const pan = { x: 0, z: 0 };
    let people: Walker[] = [], petPos = { x: 0, z: 0, yaw: 0, sp: 0 }, botPos = { x: 0, z: 0, yaw: 0, sp: 0 }, coons: { x: number; z: number; yaw: number; sp: number }[] = [];
    let chatted = new Set<string>(), left = '', nextTimer = 0, dead = false;
    const timers = new Set<number>();
    const later = (f: () => void, ms: number) => { const t = window.setTimeout(() => { timers.delete(t); if (!dead) f(); }, ms); timers.add(t); return t; };
    const cam = { yaw: 0, pitch: 0.62, dist: 12, close: 0, tx: 0, tz: 0 };
    const S = () => STAGES[L!.stage];

    // ---------- the page ----------

    ui.innerHTML = `
      <div class="bll-hud" hidden><div class="bll-who"><b></b><span></span><div class="bll-line"><i></i></div><div class="bll-stats"></div></div><div class="bll-next"></div></div>
      <div class="bll-map" role="img" aria-label="Map" hidden></div><div class="bll-arrows"></div>
      <button class="bll-act" hidden></button>
      <div class="bll-btns" hidden><button data-a="watch"></button><button data-a="ride" hidden></button>${phone ? '<button class="round" data-a="jump" aria-label="Jump">⤴️</button>' : ''}</div>
      <div class="bll-tips" hidden><kbd>W A S D</kbd>walk, or click where to go<br><kbd>Shift</kbd>run <kbd style="margin-left:8px">Space</kbd>jump<br>Drag to look around, scroll to zoom</div>
      <div class="bll-stick" hidden><i></i></div><div class="bll-pop"></div>`;
    const $ = <T extends HTMLElement = HTMLElement>(q: string) => ui.querySelector<T>(q)!;
    const hud = $('.bll-hud'), mapEl = $('.bll-map'), arrows = $('.bll-arrows'), act = $<HTMLButtonElement>('.bll-act'), btns = $('.bll-btns'), tips = $('.bll-tips'), stickEl = $('.bll-stick'), pop = $('.bll-pop');
    mapEl.append(view.map);
    const dots = document.createElement('div'); mapEl.append(dots);
    const face = (c: Character) => `<div class="bll-face">${characterSvg(c, { bg: false })}</div>`;

    let toastEl: HTMLElement | null = null;
    const toast = (t: string, ms = 2600) => { toastEl?.remove(); const e = document.createElement('div'); e.className = 'bll-toast'; e.textContent = t; ui.append(e); toastEl = e; later(() => { e.remove(); if (toastEl === e) toastEl = null; }, ms); };

    const drawHud = () => {
      const on = !!L && (mode === 'play' || mode === 'scene');
      hud.hidden = !L || mode === 'title' || mode === 'card' || mode === 'talk'; mapEl.hidden = hud.hidden; btns.hidden = !on || mode !== 'play';
      tips.hidden = phone || mode !== 'play' || !L || L.log.length > 2;
      if (!L) return;
      const s = S();
      hud.querySelector('b')!.textContent = L.name;
      hud.querySelector('.bll-who > span')!.textContent = `${L.phase === 'over' ? 90 : Math.floor(L.age)} · ${s.icon} ${s.name}`;
      hud.querySelector<HTMLElement>('.bll-line i')!.style.width = `${Math.min(100, (L.age / 90) * 100)}%`;
      hud.querySelector('.bll-stats')!.innerHTML = (Object.keys(STATS) as Stat[]).map((k) => `<span title="${STATS[k].name}">${STATS[k].icon} ${Math.round(L!.st[k])}</span>`).join('') + `<span title="Coins">🪙 ${L.money}</span>`;
      const list = targets();
      hud.querySelector('.bll-next')!.innerHTML = list.map((t) => `<button data-go="${t.id}" class="${goal?.kind === 'event' && goal.id === t.id ? 'on' : ''}">${t.icon} ${esc(t.title)} <small>${esc(SPOTS[t.at].name)}</small></button>`).join('');
      btns.querySelector<HTMLElement>('[data-a="watch"]')!.innerHTML = `${watch ? '🎮 Take over' : '👀 Just watch'}`; btns.querySelector('[data-a="watch"]')!.classList.toggle('on', watch);
      const r = btns.querySelector<HTMLElement>('[data-a="ride"]')!; r.hidden = !L.ride; r.classList.toggle('on', riding); r.textContent = { board: '🛹', bike: '🚲', rocket: '🚀', kart: '🏎️' }[L.ride] + (riding ? ' Hop off' : ' Ride');
    };
    /** What's waiting on the map. */
    function targets(): { id: string; at: string; icon: string; title: string }[] {
      if (!L) return [];
      if (L.phase === 'party') return [{ id: 'party', at: 'plaza', icon: '🎂', title: 'Everybody’s waiting!' }];
      if (L.phase === 'over') return [];
      return L.open.map((id) => { const e = event(id); return { id, at: e.at, icon: SPOTS[e.at].icon, title: sub(L!, e.title) }; });
    }

    // ---------- people ----------

    function gather() {
      if (!L) return;
      const old = new Map(people.map((p) => [p.id, p]));
      const older = L.stage >= 3;
      people = PEOPLE.map((p) => {
        const w = old.get(p.id), home = SPOTS[p.haunts[0]];
        const haunts = L!.partner === p.id ? ['living', 'kitchen', 'yard', 'hill', 'cafe'] : (p.id === 'mom' || p.id === 'dad') && older ? ['beach', 'pier', 'cafe', 'yard'] : p.haunts;
        const n: Walker = w ?? { id: p.id, name: p.name, look: personLook(L!, p.id), scale: 1, x: home.x + Math.random() * 3 - 1.5, z: home.z + Math.random() * 2, yaw: 0, speed: 0, path: [], wait: Math.random() * 9, haunts, hold: '', pose: 'none', poseT: 0, pitch: 180 + ((p.name.length * 73 + p.name.charCodeAt(0) * 17) % 260) };
        n.look = personLook(L!, p.id); n.scale = personScale(L!, p.id); n.haunts = haunts; n.hold = '';
        if (w && haunts !== p.haunts && !haunts.some((h) => Math.hypot(SPOTS[h].x - w.x, SPOTS[h].z - w.z) < 12)) n.wait = 0;
        return n;
      });
      L.kids.forEach((k, i) => { const id = `kid${i}`, w = old.get(id); people.push({ id, name: k.name, look: { ...k.look, pants: L!.stage < 5 ? 'shorts' : 'pants' }, scale: L!.stage < 5 ? 0.78 : 1.2, x: w?.x ?? SPOTS.yard.x + i, z: w?.z ?? SPOTS.yard.z, yaw: 0, speed: 0, path: [], wait: i * 2, haunts: ['yard', 'living', 'playground', 'school', 'park'], hold: '', pose: 'none', poseT: 0, pitch: 520 + i * 60 }); });
      // whoever is part of what's next goes and waits there
      for (const t of targets()) { const who = t.id === 'party' ? undefined : event(t.id).who, w = people.find((p) => p.id === who), s = SPOTS[t.at]; if (!w || w.hold) continue; w.hold = t.at; if (Math.hypot(w.x - hero.x, w.z - hero.z) > 26 && Math.hypot(s.x - hero.x, s.z - hero.z) > 26) { w.x = s.x + 1.3; w.z = s.z - 0.5; w.path = []; w.wait = 1; } else { w.path = path(w.x, w.z, s.x + 1.3, s.z - 0.5) ?? []; } }
      if (L.phase !== 'story') people.forEach((p, i) => { const a = (i / people.length) * Math.PI * 2 + 0.5, r = 6.6 + (i % 2) * 1.5; p.x = Math.cos(a) * r; p.z = Math.sin(a) * r; if (Math.hypot(p.x, p.z - 6.6) < 2.2) p.z -= 3; push(p, 0.4); p.path = []; p.wait = 1e9; p.hold = 'party'; });
    }
    const tagOf = (w: Walker) => { const n = L?.pals[w.id] ?? 0; return n ? `${w.name} ${'❤'.repeat(Math.min(5, n))}` : w.name; };

    function movePeople(dt: number) {
      let looked = false;
      for (const p of people) {
        if (p.pose !== 'none' && (p.poseT += dt) > POSE_LEN[p.pose]) p.pose = 'none';
        const near = Math.hypot(p.x - hero.x, p.z - hero.z);
        if (p.path.length && mode !== 'talk' && p.pose === 'none') {
          const t = p.path[0], dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz), v = (p.hold ? 4.2 : 2) * (p.scale < 0.9 ? 1.25 : 1);
          if (d < 0.25) p.path.shift();
          else if (near < 1 && !p.hold) { p.speed = 0; p.wait = 1.5; p.path = p.path.slice(); p.yaw = turn(p.yaw, Math.atan2(hero.x - p.x, hero.z - p.z), dt * 6); }
          else { p.x += (dx / d) * Math.min(d, v * dt); p.z += (dz / d) * Math.min(d, v * dt); p.speed = v; p.yaw = turn(p.yaw, Math.atan2(dx, dz), dt * 8); }
        } else {
          p.speed = 0; p.wait -= dt;
          if (near < 5 && mode === 'play') p.yaw = turn(p.yaw, Math.atan2(hero.x - p.x, hero.z - p.z), dt * 5);
          if (p.wait <= 0 && !looked && !p.hold && mode !== 'talk') { looked = true; p.wait = 5 + Math.random() * 14; const s = SPOTS[pick(p.haunts)]; p.path = path(p.x, p.z, s.x + Math.random() * 4 - 2, s.z + Math.random() * 3 - 1.5) ?? []; }
        }
      }
    }
    const turn = (a: number, b: number, k: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * Math.min(1, k); };

    // ---------- starting and going on ----------

    function refresh(first = false) {
      if (!L) return;
      view.setSeason(S().season); view.town(L.flags, L.age);
      setExtra(Object.entries(EXTRA_BOXES).filter(([k]) => L!.flags[k]).map(([, b]) => b));
      push(hero, 0.35);
      gather(); marks();
      if (first) { petPos = { x: hero.x - 1, z: hero.z + 1, yaw: 0, sp: 0 }; botPos = { x: hero.x + 1.4, z: hero.z + 1, yaw: 0, sp: 0 }; }
      drawHud();
    }
    const marks = () => { view.setMarkers(targets()); view.setFuns(FUNS.map((f) => ({ id: f.id, icon: f.icon, x: FUN_AT.get(f.at)!.tx, z: FUN_AT.get(f.at)!.tz, done: !!L?.funs.includes(f.id) }))); };

    onBoost('cash', () => { if (!L || mode !== 'play') return false; L.money += 60; refresh(); });
    function play(life: Life) {
      L = life; hero.x = L.x; hero.z = L.z; hero.y = groundAt(hero.x, hero.z); hero.pose = 'none'; walk = []; goal = null; watch = false; riding = false; pan.x = pan.z = 0; chatted = new Set(); left = '';
      people = []; coons = []; view.dropPet('pet'); view.dropPet('bot'); for (let i = 0; i < 5; i++) view.dropPet(`c${i}`);
      mode = 'play'; pop.innerHTML = ''; view.nightWant = 0; cam.yaw = 0; cam.pitch = 0.62; cam.dist = 12;
      refresh(true); store(); canvas.focus({ preventScroll: true });
    }

    function title() {
      mode = 'title'; L = null; view.setMarkers([]); drawHud(); marksOff(); act.hidden = true; people = []; arrows.innerHTML = ''; bars.classList.remove('on');
      const s = save.life, going = s && s.phase !== 'over';
      if (s) { view.setSeason(STAGES[s.stage].season); view.town(s.flags, s.age); }
      pop.innerHTML = `<div class="bll-screen bll-title"><h1>Big<br><i>Little</i><br>Life</h1><p>You’re a little star. Watch over someone’s whole life, and pick what happens.</p>
        <div class="bll-menu">${going ? `<button class="bll-go" data-a="on">Keep watching ${esc(s.name)}, ${Math.floor(s.age)}</button>` : ''}<button class="${going ? 'bll-soft' : 'bll-go'}" data-a="new">New life</button>
        <button class="bll-soft" data-a="ends">Lives so far (${save.ends.length} of ${ENDINGS.length} endings)</button></div></div>`;
    }
    const marksOff = () => view.setFuns([]);

    let babies: { name: string; look: Character }[] = [], chosen = 0, from: Life | undefined;
    function pickBaby(parent?: Life) {
      from = parent; mode = 'card';
      if (parent?.kids.length) babies = parent.kids.map((k) => ({ ...k })); else { babies = []; while (babies.length < 3) { const b = randomBaby(); if (!babies.some((x) => x.name === b.name)) babies.push(b); } }
      chosen = 0; drawBabies();
    }
    const drawBabies = () => {
      const b = babies[chosen];
      pop.innerHTML = `<div class="bll-screen bll-dim"><div class="bll-card"><h2>${from ? 'Whose life is next?' : 'Who do you want to watch over?'}</h2><p>${from ? 'They grow up in the town their parent changed.' : 'Pick one. You’ll be there for all of it.'}</p>
        <div class="bll-babies" style="grid-template-columns:repeat(${Math.max(2, babies.length)},1fr)">${babies.map((x, i) => `<button data-baby="${i}" class="${i === chosen ? 'on' : ''}">${characterSvg(x.look, { bg: false })}${esc(x.name)}</button>`).join('')}</div>
        <label class="bll-name">Name <input maxlength="12" value="${esc(b.name)}" autocomplete="off" spellcheck="false"></label>
        <div class="bll-row">${from ? '<button class="bll-soft" data-a="title">Back</button>' : '<button class="bll-soft" data-a="shuffle">🎲 Others</button>'}<button class="bll-go" data-a="born">Hello, world!</button></div></div></div>`;
      const i = pop.querySelector('input')!;
      i.oninput = () => { babies[chosen].name = i.value; };
      i.onkeydown = i.onkeyup = (e) => { e.stopPropagation(); if (e.type === 'keydown' && e.key === 'Enter') born(); };
    };
    function born() { const b = babies[chosen]; sound('new'); play(newLife(b.name.trim().slice(0, 12) || 'Bo', b.look, from)); toast('A new life! Follow the gold lights, or just walk around.', 5200); }

    // ---------- a choice ----------

    let opts: { t: string; op: Opt | null; off?: string; note?: string }[] = [], onPick: ((i: number) => void) | null = null, typing: { p: HTMLElement; text: string; n: number; t: number; pitch: number } | null = null, asked = 0;
    function ask(o: { face: Character; title: string; who?: string; text: string; list: typeof opts; pitch: number; then: (i: number) => void }) {
      mode = 'talk'; toastEl?.remove(); toastEl = null; walk = []; goal = null; hero.vx = hero.vz = 0; opts = o.list; onPick = o.then; asked = performance.now(); act.hidden = true; arrows.innerHTML = ''; stickOff();
      pop.innerHTML = `<div class="bll-talk"><div class="bll-say">${face(o.face)}<div><h2>${esc(o.title)}${o.who ? `<small>${esc(o.who)}</small>` : ''}</h2><p></p></div></div>
        <div class="bll-opts">${o.list.map((x, i) => `<button data-opt="${i}" ${x.off ? 'disabled' : ''}>${phone ? '' : `<kbd>${i + 1}</kbd>`}<span>${esc(x.t)}${x.off ? `<small>${esc(x.off)}</small>` : x.note ? `<small>${esc(x.note)}</small>` : ''}</span></button>`).join('')}</div></div>`;
      const p = pop.querySelector<HTMLElement>('.bll-say p')!; p.setAttribute('aria-label', o.text);
      typing = { p, text: o.text, n: 0, t: 0, pitch: o.pitch }; bars.classList.add('on'); sound('open'); drawHud();
    }
    function take(i: number) {
      if (mode !== 'talk' || !onPick || !opts[i] || opts[i].off || performance.now() - asked < 250) return;
      const f = onPick; onPick = null; typing = null; sound('pick'); f(i);
    }
    const chips = (ch: Change[]) => ch.map((c) => `<span class="${c.n < 0 ? 'down' : ''}">${c.k === 'm' ? '🪙' : STATS[c.k].icon} ${c.n > 0 ? '+' : ''}${c.n}</span>`).join('');

    /** Shows what came of it: they act it out, emoji fly, and it can be tapped away. */
    let after: (() => void) | null = null, afterAt = 0;
    function outcome(text: string, fx: string, changes: Change[], extra: string, then: () => void, ms = 5200) {
      const [pose, em = ''] = fx.split(' ') as [Pose, string];
      mode = 'scene'; bars.classList.remove('on'); act.hidden = true; doPose(pose, splitEmoji(em));
      pop.innerHTML = `<button class="bll-out">${esc(text)}${changes.length || extra ? `<div>${extra}${chips(changes)}</div>` : ''}<small>${phone ? 'Tap' : 'Space'} to go on</small></button>`;
      after = then; afterAt = performance.now(); clearTimeout(nextTimer); nextTimer = later(goOn, watch ? ms : ms + 6000); drawHud();
    }
    function goOn() { if (!after || performance.now() - afterAt < 500) return; const f = after; after = null; clearTimeout(nextTimer); pop.innerHTML = ''; hero.pose = 'none'; view.ufoAt = null; f(); }
    function doPose(p: Pose, em: string[]) {
      hero.pose = p; hero.poseT = 0; hero.emoji = em; hero.speed = 0; sound(p);
      const h = heroH();
      view.burst(em, hero.x, hero.y + h * 0.9, hero.z, p === 'boom' ? 22 : 14, p === 'boom' || p === 'splash' ? 'out' : p === 'cheer' && em.length > 1 ? 'rain' : 'up');
      if (p === 'boom') view.jolt(0.7); if (p === 'grow') view.jolt(0.2);
      if (p === 'fireworks') for (let i = 0; i < 7; i++) later(() => view.burst(['✨', '⭐', '🎆', ...em], hero.x + (Math.random() - 0.5) * 9, hero.y + 5 + Math.random() * 3, hero.z - 3 + (Math.random() - 0.5) * 6, 16, 'out'), 250 + i * 430);
      for (const w of people) if (w.pose === 'none' && !w.path.length && Math.hypot(w.x - hero.x, w.z - hero.z) < 7 && (p === 'dance' || p === 'cheer' || p === 'fireworks')) { w.pose = p === 'fireworks' ? 'cheer' : p; w.poseT = Math.random() * 0.3; }
    }

    /** Puts whoever is talking next to them, both half turned to the camera, and moves everyone else out of the way. */
    function stand(w?: Walker) {
      const c = Math.cos(cam.yaw), n = Math.sin(cam.yaw);
      for (const p of people) { const rx = p.x - hero.x, rz = p.z - hero.z, front = rx * n + rz * c; if (p !== w && p.hold !== 'party' && Math.hypot(rx, rz) < 3.2 && front > -0.9) { p.path = []; p.speed = 0; p.wait = Math.max(p.wait, 4); const side = rx * c - rz * n > 0 ? 1.1 : -1.1; p.x = hero.x + c * side - n * 1.7; p.z = hero.z - n * side - c * 1.7; push(p, 0.35); } }
      if (!w) { hero.yaw = cam.yaw + 0.25; return; }
      const side = (w.x - hero.x) * c - (w.z - hero.z) * n >= 0 ? 1 : -1;
      for (const s of [side, -side]) { w.x = hero.x + c * 1.35 * s; w.z = hero.z - n * 1.35 * s; const x = w.x, z = w.z; push(w, 0.35); if (Math.hypot(w.x - x, w.z - z) < 0.5) break; }
      const to = Math.atan2(w.x - hero.x, w.z - hero.z);
      hero.yaw = turn(to, cam.yaw, 0.5); w.yaw = turn(to + Math.PI, cam.yaw, 0.5);
    }
    function openEvent(id: string) {
      if (!L) return;
      if (id === 'party') return party();
      const e = event(id), s = SPOTS[e.at], w = people.find((p) => p.id === e.who);
      if (w) { w.path = []; w.speed = 0; w.hold = e.at; }
      stand(w);
      riding = false; view.nightWant = e.night ? 1 : 0; pan.x = pan.z = 0;
      cam.tx = w ? (w.x - hero.x) / 2 : 0; cam.tz = w ? (w.z - hero.z) / 2 : 0;
      ask({
        face: w ? w.look : lookNow(L), title: sub(L, e.title), who: w ? w.name : undefined, text: sub(L, e.text), pitch: w?.pitch ?? 420,
        list: e.opts.map((o) => { const ok = canPick(L!, o), k = o.need?.[0]; return { t: sub(L!, o.t), op: o, off: ok ? undefined : k === 'm' ? `Needs 🪙 ${o.need!.slice(1)}` : `Needs ${STATS[k as Stat].icon} ${o.need!.slice(1)}`, note: o.risk ? `🎲 Might go wrong. ${STATS[o.risk.stat].icon} helps.` : undefined }; }),
        then: (i) => {
          const stage = L!.stage, r = choose(L!, id, i, { lucky: modOn('lucky'), rich: modOn('rich'), kind: modOn('kind') });
          const mem = L!.log[L!.log.length - 1];
          for (const c of r.changes) gameEvent(c.k === 'm' ? 'coin' : 'score', Math.max(1, c.n)); if (r.won) gameEvent('win');
          view.town(L!.flags, L!.age); if (stage === L!.stage) setExtra(Object.entries(EXTRA_BOXES).filter(([k]) => L!.flags[k]).map(([, b]) => b));
          marks(); chatted.clear();
          outcome(mem.out, r.out.fx, r.changes, r.won === true ? '<span>🎲 It worked!</span>' : r.won === false ? '<span class="down">🎲 Oops!</span>' : '', () => {
            view.nightWant = 0; left = e.at; mode = 'play'; hero.pose = 'none';
            if (r.done) lastBirthday(); else if (r.stageUp) growUp(); else { gather(); drawHud(); autoWait = 2.5; }
            store();
          });
          later(() => { mem.photo = view.photo(); sound('photo'); store(); }, 850);
        },
      });
    }

    function growUp() {
      const s = S(), pics = L!.log.filter((m) => m.photo).slice(-4);
      mode = 'card'; sound('birthday'); drawHud(); act.hidden = true; riding = false;
      pop.innerHTML = `<div class="bll-screen bll-dim"><div class="bll-card bll-stage"><div class="big">🎂</div><h2>${esc(L!.name)} is ${s.from}!</h2><div class="bll-strip">${pics.map((m) => `<img src="${m.photo}" alt="${esc(m.title)}">`).join('')}</div><p><b>${s.icon} ${s.name}.</b> ${esc(s.intro)}</p>${L!.stage === 4 && !L!.ride ? '' : ''}<button class="bll-go" data-a="grow">On we go</button></div></div>`;
      store();
    }
    function lastBirthday() {
      mode = 'card'; sound('birthday'); drawHud(); act.hidden = true;
      pop.innerHTML = `<div class="bll-screen bll-dim"><div class="bll-card bll-stage"><div class="big">🎂</div><h2>${esc(L!.name)} is 90!</h2><p>There’s a noise coming from the plaza. It sounds like everybody you’ve ever met, trying to be quiet.</p><button class="bll-go" data-a="grow">Let’s go see</button></div></div>`;
      store();
    }

    function party() {
      const life = L!, best = life.log.filter((m) => m.photo).sort(() => Math.random() - 0.5).slice(0, 4), list = (best.length ? best : life.log.slice(-4));
      riding = false; hero.yaw = cam.yaw; pan.x = pan.z = 0; view.nightWant = 1;
      // everybody lines up behind them, two rows, like a school photo
      const c = Math.cos(cam.yaw), n = Math.sin(cam.yaw), front = Math.ceil(people.length / 2);
      [...people].sort((a, b) => a.scale - b.scale).forEach((p, i) => {
        const back = i >= front, k = back ? i - front : i, side = (back ? 0.6 + Math.floor(k / 2) * 1.15 : 1.15 + Math.floor(k / 2) * 1.15) * (k % 2 ? 1 : -1), far = back ? 1.7 : 0.5;
        p.x = hero.x + c * side - n * far; p.z = hero.z - n * side - c * far; push(p, 0.3); p.path = []; p.speed = 0; p.hold = 'party'; p.wait = 1e9; p.yaw = cam.yaw - side * 0.08; p.pose = 'cheer'; p.poseT = Math.random() * 0.5;
      });
      for (let i = 0; i < 6; i++) later(() => view.burst(['🎈', '🎉', '✨'], (Math.random() - 0.5) * 12, 5 + Math.random() * 3, (Math.random() - 0.5) * 10, 14, 'out'), i * 350);
      cam.tx = cam.tz = 0;
      ask({
        face: lookNow(life), title: 'The whole town is here', who: life.name, pitch: 340,
        text: `“Look at all of you,” says ${life.name}. Then they look up, past the lights, right at your star. “Ninety years. What was the best bit?”`,
        list: list.map((m) => ({ t: `${m.title}: ${m.choice}`, op: null })),
        then: (i) => {
          life.best = life.log.indexOf(list[i]); life.phase = 'over';
          const e = ending(life, save.ends); if (!save.ends.includes(e.id)) save.ends.push(e.id); save.lives++;
          recordBest(ID, 'Lives watched', save.lives); recordBest(ID, 'Endings found', save.ends.length); gameEvent('win', 5); store();
          outcome(`“Mine too,” says ${life.name}. And everybody dances until the sun comes up.`, 'fireworks 🎆🎉💛', [], '', () => book(life, e.id));
          marks();
        },
      });
    }

    function book(life: Life, endId?: string) {
      mode = 'card'; view.nightWant = 0; drawHud(); act.hidden = true;
      const e = ENDINGS.find((x) => x.id === endId) ?? ending(life);
      const pals = Object.entries(life.pals).filter(([, v]) => v >= 3).map(([k]) => PEOPLE.find((p) => p.id === k)?.name).filter(Boolean);
      const facts = [life.job ? `${JOBS[life.job].icon} ${JOBS[life.job].name}` : '', life.partner ? '💍 Married Robin' : '', life.kids.length ? `👶 ${life.kids.map((k) => k.name).join(', ')}` : '', life.pet ? `🐾 ${PET_NAMES[life.pet]}` : '', pals.length ? `❤ ${pals.join(', ')}` : '', `🔎 ${life.funs.length} of ${FUNS.length} little things tried`].filter(Boolean);
      pop.innerHTML = `<div class="bll-screen bll-dim"><div class="bll-card bll-book"><header><div class="big">${e.icon}</div><h1>${esc(life.name)}: ${esc(e.name)}</h1><p>${esc(e.text)}</p><p>${facts.map(esc).join(' &nbsp; ')}</p></header>
        <div class="bll-pics">${life.log.map((m, i) => `<figure class="${i === life.best ? 'best' : ''}">${m.photo ? `<img src="${m.photo}" alt="">` : '<div class="none">⭐</div>'}<figcaption><b>${m.age}: ${esc(m.title)}${i === life.best ? ' ⭐' : ''}</b>${esc(m.choice)}</figcaption></figure>`).join('')}</div>
        <div class="bll-foot"><button class="bll-go" data-a="next">${life.kids.length ? `Watch ${life.kids.length > 1 ? 'one of the kids' : esc(life.kids[0].name)} grow up` : 'Watch somebody new in this town'}</button><button class="bll-soft" data-a="stay">Stay and walk around</button><button class="bll-soft" data-a="title">New life or menu</button></div></div></div>`;
    }
    function ends() {
      mode = 'card';
      pop.innerHTML = `<div class="bll-screen bll-dim"><div class="bll-card" style="width:min(96vw,760px)"><h2>Lives so far: ${save.lives}</h2><p>Every life ends with a title. Here’s the shelf.</p><div class="bll-ends">${ENDINGS.map((e) => (save.ends.includes(e.id) ? `<div><span>${e.icon}</span>${esc(e.name)}</div>` : `<div class="no"><span>❔</span>${esc(e.hint)}</div>`)).join('')}</div>
        <div class="bll-foot">${save.life?.phase === 'over' ? `<button class="bll-soft" data-a="lastbook">${esc(save.life.name)}’s scrapbook</button>` : ''}<button class="bll-go" data-a="title">Back</button></div></div></div>`;
    }

    // ---------- little things and small talk ----------

    function useFun(f: Fun) {
      if (!L) return;
      const at = FUN_AT.get(f.at)!; hero.yaw = Math.atan2(at.tx - hero.x, at.tz - hero.z); riding = false; walk = []; goal = null; cam.tx = cam.tz = 0;
      const done = (op?: Opt) => {
        const r = tryFun(L!, f.id, op, { rich: modOn('rich'), kind: modOn('kind') });
        if (r.fresh) sound('new');
        outcome(sub(L!, r.text), r.fx, r.changes, r.fresh ? `<span>🔎 New! ${L!.funs.length} of ${FUNS.length}</span>` : '', () => { mode = 'play'; marks(); drawHud(); autoWait = 2; store(); }, 2600);
      };
      if (!f.ask) return done();
      if (watch) return done(pick(f.ask.opts));
      ask({ face: lookNow(L), title: `${f.icon} ${f.name}`, text: f.ask.text, pitch: 420, list: f.ask.opts.map((o) => ({ t: o.t, op: o })), then: (i) => done(f.ask!.opts[i]) });
    }
    function chat(w: Walker) {
      if (!L) return;
      const p = PEOPLE.find((q) => q.id === w.id), line = pick(p?.lines ?? ['Can we get a goat? Please? A small one.', 'Watch this! ... Did you see? Watch again!', 'I lost a tooth! Then I found it. Then I lost it again.']);
      w.path = []; w.wait = 5; walk = []; goal = null; riding = false; stand(w); cam.tx = (w.x - hero.x) / 2; cam.tz = (w.z - hero.z) / 2;
      ask({
        face: w.look, title: w.name, who: p?.what ?? 'your kid', text: `“${line}”`, pitch: w.pitch, list: CHATS.map((c) => ({ t: c.t, op: null })),
        then: (i) => {
          const c = CHATS[i], first = !chatted.has(w.id), was = L!.pals[w.id] ?? 0; if (first && p) { chatted.add(w.id); befriend(L!, w.id, c.plus); L!.st.k = Math.min(100, L!.st.k + 1); }
          const now = L!.pals[w.id] ?? 0; w.pose = 'cheer'; w.poseT = 0;
          outcome(c.back ? `“${c.back}”` : `${w.name} waves back with both hands.`, c.fx, [], first && now > was ? `<span>❤ ${now} of 5 with ${esc(w.name)}</span>` : now >= 5 ? '<span>❤ Best friends</span>' : '', () => { mode = 'play'; drawHud(); autoWait = 2; if (was < 3 && now >= 3) toast(`${w.name} is a good friend now. They’ll come to the party.`, 3600); }, 2400);
        },
      });
    }

    // ---------- walking ----------

    const keys = new Set<string>(); let stick = { x: 0, z: 0 };
    const ALL_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift']);
    const go = (x: number, z: number, g: typeof goal = null) => { const p = path(hero.x, hero.z, x, z); if (!p) { if (!watch) toast('Can’t get there from here.'); return false; } walk = p; goal = g; drawHud(); return true; };
    const goTo = (id: string) => { const t = targets().find((q) => q.id === id); if (!t) return; sound('pop'); left = ''; const s = SPOTS[t.at]; if (Math.hypot(hero.x - s.x, hero.z - s.z) < 1.8) openEvent(id); else go(s.x, s.z, { kind: 'event', id }); };
    const heroScale = () => { const s = S(), n = STAGES[Math.min(5, L!.stage + 1)]; return L!.stage === 0 || L!.stage === 1 ? s.scale + (n.scale - s.scale) * 0.55 * (L!.beat / s.beats) : s.scale; };
    const heroH = () => heroScale() * 1.3;
    const crawling = () => L!.stage === 0 && !L!.used.includes('steps');
    const jump = () => { if (mode !== 'play' || !L || hero.y > groundAt(hero.x, hero.z) + 0.06) return; hero.vy = (modOn('moon') ? 11.5 : 6.2) * (L.stage === 0 ? 0.6 : 1); hero.air = 0.1; hero.y += 0.02; sound('jump'); };

    function moveHero(dt: number) {
      if (!L) return;
      let ix = 0, iz = 0;
      if (mode === 'play') {
        if (keys.has('w') || keys.has('arrowup')) iz -= 1; if (keys.has('s') || keys.has('arrowdown')) iz += 1; if (keys.has('a') || keys.has('arrowleft')) ix -= 1; if (keys.has('d') || keys.has('arrowright')) ix += 1;
        ix += stick.x; iz += stick.z;
      }
      const n = Math.hypot(ix, iz); let wx = 0, wz = 0;
      if (n > 0.12) { const k = Math.min(1, n) / n, c = Math.cos(cam.yaw), s = Math.sin(cam.yaw); wx = (ix * c + iz * s) * k; wz = (-ix * s + iz * c) * k; }
      const swim = groundAt(hero.x, hero.z) < WATER - 0.35, indoors = inside(hero.x, hero.z) >= 0, wheels = riding && !swim && !indoors;
      let top = S().speed * (crawling() ? 0.75 : 1) * (keys.has('shift') || walk.length > 0 && wheels ? 1.5 : 1) * (wheels ? 1.75 : 1) * (swim ? 0.55 : 1) * (modOn('turbo') ? 1.8 : 1);
      if (watch) { // the camera moves instead, and they do as they like
        pan.x += wx * dt * 16; pan.z += wz * dt * 16; const d = Math.hypot(hero.x + pan.x, hero.z + pan.z); if (d > 95) { pan.x -= (hero.x + pan.x) * (1 - 95 / d); pan.z -= (hero.z + pan.z) * (1 - 95 / d); } wx = wz = 0; top *= 0.85;
      } else if (n > 0.12 && walk.length) { walk = []; goal = null; drawHud(); }
      if (mode === 'play' && walk.length) {
        const t = walk[0], dx = t.x - hero.x, dz = t.z - hero.z, d = Math.hypot(dx, dz);
        if (d < 0.35 + (walk.length > 1 ? hero.speed * 0.02 : 0)) { walk.shift(); if (!walk.length) arrived(); }
        else { wx = dx / d; wz = dz / d; if (walk.length === 1 && d < 1.2) { wx *= Math.max(0.3, d / 1.2); wz *= Math.max(0.3, d / 1.2); } }
      }
      const g = Math.min(1, dt * (wheels ? 4.5 : 11));
      hero.vx += (wx * top - hero.vx) * g; hero.vz += (wz * top - hero.vz) * g;
      const ox = hero.x, oz = hero.z;
      hero.x += hero.vx * dt; hero.z += hero.vz * dt; push(hero, 0.33);
      hero.speed = Math.hypot(hero.vx, hero.vz);
      if (hero.speed > 0.4) hero.yaw = turn(hero.yaw, Math.atan2(hero.vx, hero.vz), dt * 11);
      // stuck on something while finding the way: look for it again
      if (walk.length && Math.hypot(hero.x - ox, hero.z - oz) < top * dt * 0.15) { stuck += dt; if (stuck > 0.7) { stuck = 0; const e = walk[walk.length - 1], p = path(hero.x, hero.z, e.x, e.z); if (p) walk = p; else { walk = []; goal = null; } } } else stuck = 0;
      const ground = Math.max(groundAt(hero.x, hero.z), WATER - 0.62 * heroScale());
      hero.vy -= (modOn('moon') ? 9 : 17) * dt; hero.y += hero.vy * dt;
      if (hero.y <= ground) { hero.y = ground; if (hero.vy < -5) sound('step'); hero.vy = 0; hero.air = 0;
        if (L.flags.trampoline && Math.hypot(hero.x + 39, hero.z + 3.8) < 1.4 && mode === 'play') { hero.vy = 10.5; hero.y += 0.5; sound('boing'); } }
      else if (hero.y > ground + 0.25) hero.air = 1; else if (hero.vy <= 0) hero.y = Math.max(ground, hero.y - dt * 3);
      if (swim !== swam) { swam = swim; if (swim) { sound('splash'); view.burst(['💧'], hero.x, WATER, hero.z, 10, 'out'); } }
      if (hero.speed > 1 && !swim && !hero.air && !wheels) { steps += hero.speed * dt; if (steps > 1.7) { steps = 0; sound('step'); } }
      if (wheels && L.ride === 'rocket' && hero.speed > 4 && Math.random() < dt * 9) view.burst(['🔥'], hero.x - Math.sin(hero.yaw), hero.y + 0.5, hero.z - Math.cos(hero.yaw), 1);
    }
    let stuck = 0, swam = false, steps = 0;

    function arrived() {
      const g = goal; goal = null;
      if (g?.kind === 'event') openEvent(g.id);
      else if (g?.kind === 'fun') useFun(FUNS.find((f) => f.id === g.id)!);
      else if (g?.kind === 'npc') { const w = people.find((p) => p.id === g.id); if (w && Math.hypot(w.x - hero.x, w.z - hero.z) < 3) chat(w); }
      else if (watch) autoWait = 1 + Math.random() * 2;
      drawHud();
    }

    /** When you're only watching, they get on with it by themselves. The big choices are still yours. */
    function live(dt: number) {
      if (!watch || mode !== 'play' || walk.length || !L) return;
      if ((autoWait -= dt) > 0) return;
      autoWait = 2;
      const t = targets(), near = FUNS.map((f) => ({ f, d: Math.hypot(FUN_AT.get(f.at)!.x - hero.x, FUN_AT.get(f.at)!.z - hero.z) })).filter((q) => q.d < 30 && q.d > 1);
      if (near.length && !didFun && Math.random() < 0.6) { didFun = true; const fresh = near.filter((q) => !L!.funs.includes(q.f.id)), f = pick(fresh.length ? fresh : near).f, a = FUN_AT.get(f.at)!; go(a.x, a.z, { kind: 'fun', id: f.id }); }
      else if (t.length) { didFun = false; const e = pick(t), s = SPOTS[e.at]; if (L.ride && Math.hypot(s.x - hero.x, s.z - hero.z) > 25) riding = true; go(s.x, s.z, { kind: 'event', id: e.id }); }
      else { didFun = false; const s = SPOTS[pick(Object.keys(SPOTS))]; go(s.x, s.z); }
    }
    let didFun = false;

    // ---------- what's next to them ----------

    let near: { kind: 'fun' | 'npc'; id: string; label: string } | null = null;
    function lookAround() {
      if (!L || mode !== 'play') { near = null; act.hidden = true; return; }
      // stepping into a gold light starts it; leave and come back to see it again
      for (const t of targets()) { const s = SPOTS[t.at], d = Math.hypot(hero.x - s.x, hero.z - s.z); if (d < 1.25 && left !== t.at && (!goal || goal.id === t.id) && !hero.air) { walk = []; goal = null; openEvent(t.id); return; } }
      if (left && Math.hypot(hero.x - SPOTS[left].x, hero.z - SPOTS[left].z) > 2.6) left = '';
      let best = 1.9, hit: typeof near = null;
      for (const f of FUNS) { const a = FUN_AT.get(f.at)!, d = Math.hypot(a.x - hero.x, a.z - hero.z); if (d < best) { best = d; hit = { kind: 'fun', id: f.id, label: `${f.icon} ${f.use ?? f.name}` }; } }
      for (const p of people) { const d = Math.hypot(p.x - hero.x, p.z - hero.z); if (d < best) { best = d; hit = { kind: 'npc', id: p.id, label: `💬 Talk to ${p.name}` }; } }
      if (hit?.label !== near?.label || act.hidden === !!hit) { near = hit; act.hidden = !hit || watch; if (hit) act.innerHTML = `${phone ? '' : '<kbd>E</kbd>'}${esc(hit.label)}`; }
    }
    const use = () => { if (mode !== 'play' || !near) return; if (near.kind === 'fun') useFun(FUNS.find((f) => f.id === near!.id)!); else { const w = people.find((p) => p.id === near!.id); if (w) chat(w); } };
    const setWatch = (v: boolean) => { watch = v; walk = []; goal = null; pan.x = pan.z = 0; autoWait = 0.6; if (v) toast(`${L!.name} does their own thing now. Move the camera, and pick when it matters.`, 4200); drawHud(); };
    const setRide = () => { if (!L?.ride) return; riding = !riding; sound('pop'); if (riding && inside(hero.x, hero.z) >= 0) toast('Not in the house! It’ll wait outside.'); drawHud(); };

    // ---------- balls ----------

    function rollBalls(dt: number) {
      for (const b of view.balls) {
        const dx = b.x - hero.x, dz = b.z - hero.z, d = Math.hypot(dx, dz), r = b.r + 0.4;
        if (L && d < r && b.y < hero.y + 1.2) { const k = 3.5 + hero.speed * 1.5; b.vx = (dx / (d || 1)) * k; b.vz = (dz / (d || 1)) * k; b.vy = 2 + hero.speed * 0.32; b.x = hero.x + (dx / (d || 1)) * r; b.z = hero.z + (dz / (d || 1)) * r; sound('kick'); }
        b.vy -= 14 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        const ox = b.x, oz = b.z; push(b, b.r); if (b.x !== ox) b.vx *= -0.6; if (b.z !== oz) b.vz *= -0.6;
        const g = Math.max(groundAt(b.x, b.z), WATER) + b.r; if (b.y < g) { b.y = g; b.vy = b.vy < -1.5 ? -b.vy * 0.55 : 0; const f = Math.exp(-dt * 1.3); b.vx *= f; b.vz *= f; }
        b.m.rotation.x += b.vz * dt / b.r; b.m.rotation.z -= b.vx * dt / b.r;
        if (b === view.balls[0]) {
          if (L && (b.x < 21.2 || b.x > 40.8) && b.x > 19.6 && b.x < 42.4 && Math.abs(b.z - 10.5) < 2.3 && b.y < 2) { sound('goal'); toast('⚽ GOOOOAL!'); view.burst(['🎉', '⚽', '⭐'], b.x, 1.5, b.z, 24, 'out'); L.st.h = Math.min(100, L.st.h + 1); gameEvent('score', 5); b.x = 31; b.z = 10.5; b.vx = b.vz = b.vy = 0; for (const w of people) if (Math.hypot(w.x - 31, w.z - 10) < 22) { w.pose = 'cheer'; w.poseT = 0; } drawHud(); }
        }
        if (Math.hypot(b.x, b.z) > 92 || Math.hypot(b.x - POND.x, b.z - POND.z) < 3) { b.vx -= b.x * dt * 0.02; }
      }
    }
    const follow = (o: { x: number; z: number; yaw: number; sp: number }, tx: number, tz: number, gap: number, dt: number) => {
      const dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz);
      if (d > 30) { o.x = tx - 1; o.z = tz - 1; } const want = d > gap ? Math.min(12, (d - gap) * 4) : 0; o.sp += (want - o.sp) * Math.min(1, dt * 8);
      if (d > 0.01 && o.sp > 0.05) { o.x += (dx / d) * o.sp * dt; o.z += (dz / d) * o.sp * dt; push(o, 0.22); o.yaw = turn(o.yaw, Math.atan2(dx, dz), dt * 9); }
    };

    // ---------- friends on other devices ----------
    // everyone watches over their own life, in the same town
    interface Seen { x: number; y: number; z: number; sx: number; sz: number; sp: number; sc: number; cr: boolean; ride: string; who: string }
    const friends = together<Seen>(el, { game: 'big-little-life', unit: ' 🎂', onChange: () => { if (L) friends.playing(true); } });
    friends.listen<{ s?: string }>('grew', (from, d) => {
      if (!L) return;
      L.st.h = Math.min(100, L.st.h + 3);
      drawHud();
      view.burst(['🎈', '💛'], hero.x, hero.y + 1, hero.z, 8, 'out');
      friends.say(`${from.name}’s person is now ${String(d?.s ?? 'older').slice(0, 30)}! That makes yours a bit happier.`);
    });
    let friendsOn = false, stageWas = -1;
    function withFriends(): Actor[] {
      if (!!L !== friendsOn) { friendsOn = !!L; friends.playing(friendsOn); stageWas = L?.stage ?? -1; }
      if (!L) return [];
      if (L.stage === stageWas + 1) friends.send('grew', { s: S().name });
      stageWas = L.stage;
      const r = (n: number) => +n.toFixed(2);
      friends.score(L.phase === 'over' ? 90 : L.age);
      friends.share({ x: r(hero.x), y: r(hero.y), z: r(hero.z), sx: r(Math.sin(hero.yaw)), sz: r(Math.cos(hero.yaw)), sp: r(hero.speed), sc: r(heroScale()), cr: crawling() && mode !== 'scene', ride: riding && inside(hero.x, hero.z) < 0 ? L.ride ?? '' : '', who: L.name });
      const out: Actor[] = [];
      for (const o of friends.others()) {
        const v = o.view;
        if (v) out.push({ id: `friend${o.id}`, name: o.name, look: o.char, scale: v.sc, x: v.x, y: v.y, z: v.z, yaw: Math.atan2(v.sx, v.sz), speed: v.sp, crawl: v.cr, ride: v.ride, pose: 'none', poseT: 0, tag: `👥 ${o.name}` });
      }
      return out;
    }

    // ---------- every frame ----------

    let prev = performance.now(), raf = 0, saveT = 0, tick = 0;
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      step(dt);
    }
    function step(dt: number) {
      if (typing) { typing.t += dt; const n = Math.min(typing.text.length, Math.floor(typing.t * 52)); if (n !== typing.n) { typing.p.textContent = typing.text.slice(0, n); if (Math.floor(n / 4) !== Math.floor(typing.n / 4)) mumble(typing.pitch); typing.n = n; } }
      const pals = withFriends();
      if (!L) { // the title: drift over the town
        const t = view.time * 0.05; view.yaw = t; view.pitch = 0.42; view.dist = 40; view.focus.set(-6, 4, 2);
        view.actors([], dt); rollBalls(dt); view.frame(dt, { x: -6, y: 9, z: 4, h: 1, big: true }, { x: 999, z: 999 }); return;
      }
      if (mode === 'play') { live(dt); moveHero(dt); lookAround(); if ((saveT += dt) > 12) { saveT = 0; store(); } }
      else { hero.speed = 0; const g = Math.max(groundAt(hero.x, hero.z), WATER - 0.62 * heroScale()); hero.y = Math.max(g, hero.y - dt * 6); hero.air = 0; }
      if (hero.pose !== 'none') { hero.poseT += dt; if (hero.pose === 'ufo') view.ufoAt = { x: hero.x, y: hero.y, z: hero.z, k: Math.min(1, hero.poseT / POSE_LEN.ufo) }; if (hero.poseT > POSE_LEN[hero.pose]) { hero.pose = mode === 'scene' && ['sit', 'sleep', 'dance', 'think'].includes(hero.pose) ? hero.pose : 'none'; hero.poseT = 0.4; view.ufoAt = null; } }
      movePeople(dt); rollBalls(dt);
      // friends that follow
      if (L.pet) { follow(petPos, hero.x, hero.z, 1.3, dt); view.pet('pet', L.pet, petPos.x, petPos.z, petPos.yaw, petPos.sp); }
      if (L.flags.robot) { follow(botPos, hero.x, hero.z, 2.1, dt); view.pet('bot', 'robot', botPos.x, botPos.z, botPos.yaw, botPos.sp); }
      if (L.flags.raccoongang || L.flags.raccoonking || L.flags.animals) { if (!coons.length) coons = [0, 1, 2, 3, 4].map((i) => ({ x: 2 + i, z: -31, yaw: 0, sp: 0 })); const a = view.time * 0.3, an = L.flags.animals && !L.flags.raccoonking && !L.flags.raccoongang, c = an ? { x: -37, z: -6.5 } : { x: 2, z: -30 }; coons.forEach((q, i) => { const k = i ? coons[i - 1] : { x: c.x + Math.cos(a) * (an ? 2 : 5), z: c.z + Math.sin(a) * (an ? 1.6 : 2.4) }; follow(q, k.x, k.z, i ? 0.9 : 0.1, dt); view.pet(`c${i}`, an ? (i === 4 ? 'goat' : 'cat') : 'raccoon', q.x, q.z, q.yaw, q.sp); }); }
      // who to draw
      const wheels = riding && inside(hero.x, hero.z) < 0 && !swam;
      const list: Actor[] = [{ id: 'me', name: L.name, look: lookNow(L), scale: heroScale(), x: hero.x, y: hero.y, z: hero.z, yaw: hero.yaw, speed: hero.speed, crawl: crawling() && mode !== 'scene', ride: wheels ? L.ride : '', air: hero.air, pose: hero.pose, poseT: hero.poseT, swim: swam, tag: watch ? L.name : undefined }];
      for (const p of people) list.push({ id: p.id, name: p.name, look: p.look, scale: p.scale, x: p.x, y: Math.max(groundAt(p.x, p.z), WATER - 0.6), z: p.z, yaw: p.yaw, speed: p.speed, pose: p.pose, poseT: p.poseT, tag: tagOf(p) });
      list.push(...pals);
      view.actors(list, dt);
      // the camera
      const talk = mode === 'talk', want = talk || mode === 'scene' ? 1 : 0; cam.close += (want - cam.close) * Math.min(1, dt * 4); const k = cam.close, h = heroH();
      const wide = view.camera.aspect < 0.8 ? 1.12 : 1, room = inside(hero.x, hero.z) >= 0 && !watch ? 0.86 : 1;
      view.yaw = cam.yaw; view.pitch = cam.pitch * (1 - k) + (inside(hero.x, hero.z) >= 0 ? 0.74 : talk ? 0.4 : 0.44) * k; view.dist = (cam.dist * (1 - k) * room + (L.phase !== 'story' ? 9.5 : talk ? 6.8 : 7.8) * k) * wide;
      const f = view.focus, e = Math.min(1, dt * 7), drop = talk ? h * 0.12 : 0; // look a bit low while the card covers the bottom
      const gx = hero.x + (watch ? pan.x : 0) + (mode !== 'play' ? cam.tx * k : 0), gz = hero.z + (watch ? pan.z : 0) + (mode !== 'play' ? cam.tz * k : 0);
      if (Math.hypot(gx - f.x, gz - f.z) > 45) f.set(gx, hero.y + h * 0.7, gz);
      f.x += (gx - f.x) * e; f.z += (gz - f.z) * e; f.y += (hero.y + h * 0.7 - drop - (talk ? 0.75 : 0) - f.y) * e;
      view.frame(dt, { x: hero.x, y: hero.y, z: hero.z, h, big: mode === 'play' }, { x: f.x, z: f.z });
      if (++tick % 3 === 0) around();
    }

    const arrowEls = new Map<string, HTMLButtonElement>();
    function around() {
      const list = mode === 'play' ? targets() : [];
      const keep = new Set<string>();
      for (const t of list) {
        const s = SPOTS[t.at], p = view.onScreen(s.x, groundAt(s.x, s.z) + 1.5, s.z), out = !p.front || p.x < 0.03 || p.x > 0.97 || p.y < 0.03 || p.y > 0.97;
        if (!out) continue;
        keep.add(t.id); let b = arrowEls.get(t.id); if (!b) { b = document.createElement('button'); b.className = 'bll-arrow'; b.dataset.go = t.id; b.textContent = t.icon; b.setAttribute('aria-label', `Go to ${t.title}`); arrows.append(b); arrowEls.set(t.id, b); }
        let dx = p.x - 0.5, dy = p.y - 0.5; if (!p.front) { dx = -dx; dy = -dy; } const w = el.clientWidth, H = el.clientHeight, ax = dx * w, ay = dy * H, m = Math.min((w / 2 - 40) / Math.max(1, Math.abs(ax)), (H / 2 - 44) / Math.max(1, Math.abs(ay)));
        b.style.left = `${w / 2 + ax * m}px`; b.style.top = `${H / 2 + ay * m}px`; b.style.setProperty('--a', `${Math.atan2(ay, ax)}rad`);
      }
      for (const [id, b] of arrowEls) if (!keep.has(id)) { b.remove(); arrowEls.delete(id); }
      if (!mapEl.hidden && L) { const pos = (x: number, z: number) => { const [a, b] = View.mapPos(x, z); return `left:${50 + (a - 50) * 0.98}%;top:${50 + (b - 50) * 0.98}%`; }; dots.innerHTML = targets().map((t) => `<em style="${pos(SPOTS[t.at].x, SPOTS[t.at].z)}">${t.icon}</em>`).join('') + `<em class="me" style="${pos(hero.x, hero.z)}"></em>`; }
    }

    // ---------- keys, mouse and fingers ----------

    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).tagName === 'INPUT') return;
      if (ALL_KEYS.has(k)) { keys.add(k); if (k !== 'shift') e.preventDefault(); return; }
      if (e.repeat) return;
      if (mode === 'talk') { const n = Number(k); if (n >= 1 && n <= 4) { e.preventDefault(); take(n - 1); } else if ((k === ' ' || k === 'e') && typing) { typing.t = 99; e.preventDefault(); } return; }
      if (mode === 'scene') { if (k === ' ' || k === 'e' || k === 'enter') { e.preventDefault(); goOn(); } return; }
      if (mode !== 'play') return;
      if (k === ' ') { e.preventDefault(); jump(); } else if (k === 'e') use(); else if (k === 'v') setWatch(!watch); else if (k === 'f') setRide();
    };
    const onUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    const blur = () => { keys.clear(); stickOff(); };
    addEventListener('keydown', onKey); addEventListener('keyup', onUp); addEventListener('blur', blur);

    const downs = new Map<number, { x: number; y: number; x0: number; y0: number; t: number; stick: boolean; moved: boolean }>(); let pinch = 0;
    function stickOff() { stick = { x: 0, z: 0 }; stickEl.hidden = true; for (const [id, d] of downs) if (d.stick) downs.delete(id); }
    canvas.addEventListener('pointerdown', (e) => {
      canvas.focus({ preventScroll: true });
      if (mode === 'scene') { goOn(); return; } if (mode === 'talk') { if (typing) typing.t = 99; return; }
      try { canvas.setPointerCapture(e.pointerId); } catch { /* gone already */ }
      const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      downs.set(e.pointerId, { x, y, x0: x, y0: y, t: performance.now(), stick: e.pointerType !== 'mouse' && x < r.width * 0.45 && y > r.height * 0.35 && ![...downs.values()].some((d) => d.stick), moved: false });
    });
    canvas.addEventListener('pointermove', (e) => {
      const d = downs.get(e.pointerId); if (!d) return;
      const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, dx = x - d.x, dy = y - d.y; d.x = x; d.y = y;
      if (Math.hypot(x - d.x0, y - d.y0) > 9) d.moved = true;
      if (!d.moved) return;
      if (d.stick) { const vx = x - d.x0, vy = y - d.y0, l = Math.hypot(vx, vy), m = Math.min(1, l / 48) / (l || 1); stick = { x: vx * m, z: vy * m }; stickEl.hidden = false; stickEl.style.left = `${d.x0}px`; stickEl.style.top = `${d.y0}px`; (stickEl.firstElementChild as HTMLElement).style.translate = `${vx * m * 42}px ${vy * m * 42}px`; return; }
      const turners = [...downs.values()].filter((q) => !q.stick);
      if (turners.length === 2) { const g = Math.hypot(turners[0].x - turners[1].x, turners[0].y - turners[1].y); if (pinch) cam.dist = Math.max(5, Math.min(34, cam.dist * (pinch / g))); pinch = g; return; }
      cam.yaw -= dx * 0.0065; cam.pitch = Math.max(0.16, Math.min(1.35, cam.pitch + dy * 0.005));
    });
    const lift = (e: PointerEvent) => {
      const d = downs.get(e.pointerId); downs.delete(e.pointerId); pinch = 0; if (!d) return;
      if (d.stick) { stick = { x: 0, z: 0 }; stickEl.hidden = true; }
      if (d.moved || e.type === 'pointercancel' || performance.now() - d.t > 450 || mode !== 'play' || watch) return;
      const r = canvas.getBoundingClientRect(), px = d.x / r.width, py = d.y / r.height;
      // a tap on someone goes and talks to them, on a thing uses it, on the ground walks there
      let hit: { kind: 'npc' | 'fun'; id: string; x: number; z: number } | null = null, best = 34;
      const test = (x: number, y: number, z: number, o: typeof hit) => { const s = view.onScreen(x, y, z); if (!s.front) return; const q = Math.hypot((s.x - px) * r.width, (s.y - py) * r.height); if (q < best) { best = q; hit = o; } };
      for (const p of people) if (Math.hypot(p.x - hero.x, p.z - hero.z) < 26) test(p.x, groundAt(p.x, p.z) + p.scale * 0.8, p.z, { kind: 'npc', id: p.id, x: p.x, z: p.z });
      for (const f of FUNS) { const a = FUN_AT.get(f.at)!; if (Math.hypot(a.x - hero.x, a.z - hero.z) < 18) test(a.tx, groundAt(a.tx, a.tz) + 1.6, a.tz, { kind: 'fun', id: f.id, x: a.x, z: a.z }); }
      const h = hit as { kind: 'npc' | 'fun'; id: string; x: number; z: number } | null;
      if (h) { sound('pop'); if (h.kind === 'npc') { const w = people.find((p) => p.id === h.id)!; w.path = []; w.wait = 9; if (Math.hypot(w.x - hero.x, w.z - hero.z) < 2.2) { chat(w); return; } const a = Math.atan2(hero.x - h.x, hero.z - h.z); go(h.x + Math.sin(a) * 1.2, h.z + Math.cos(a) * 1.2, { kind: 'npc', id: h.id }); } else go(h.x, h.z, { kind: 'fun', id: h.id }); return; }
      const g = view.pick(px, py); if (g) { view.burst(['✨'], g.x, Math.max(groundAt(g.x, g.z), WATER) + 0.1, g.z, 3); go(g.x, g.z); }
    };
    canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
    const wheel = (e: WheelEvent) => { e.preventDefault(); if (mode === 'play') cam.dist = Math.max(5, Math.min(34, cam.dist * Math.exp(e.deltaY * 0.0011))); };
    canvas.addEventListener('wheel', wheel, { passive: false });

    onTap(ui, (t) => {
      const b = t.closest<HTMLElement>('button, .bll-map'); if (!b || (b as HTMLButtonElement).disabled) return;
      if (b.dataset.go) { if (watch) setWatch(false); goTo(b.dataset.go); b.blur(); return; }
      if (b.dataset.opt) { take(Number(b.dataset.opt)); return; }
      if (b.dataset.baby) { chosen = Number(b.dataset.baby); sound('pop'); drawBabies(); return; }
      if (b.classList.contains('bll-out')) { goOn(); return; }
      if (b === act) { use(); b.blur(); return; }
      b.blur();
      switch (b.dataset.a) {
        case 'on': sound('open'); play(save.life!); if (L!.phase === 'party') lastBirthday(); break;
        case 'new': sound('pop'); pickBaby(); break;
        case 'shuffle': sound('spin'); pickBaby(); break;
        case 'born': born(); break;
        case 'ends': sound('pop'); ends(); break;
        case 'title': store(); title(); break;
        case 'lastbook': book(save.life!); break;
        case 'next': { const p = save.life!; pickBaby(p); break; }
        case 'stay': if (!L) play(save.life!); mode = 'play'; pop.innerHTML = ''; refresh(); toast('No more big choices. Just a nice walk.'); break;
        case 'grow': { mode = 'play'; pop.innerHTML = ''; hero.pose = 'cheer'; hero.poseT = 0; view.burst(['🎉', '🎈', '✨'], hero.x, hero.y + 1, hero.z, 26, 'out'); sound('cheer'); refresh(); toast(`${S().icon} ${L!.phase === 'party' ? 'Follow the noise to the plaza' : S().name}`); break; }
        case 'watch': setWatch(!watch); break;
        case 'ride': setRide(); break;
        case 'jump': jump(); break;
      }
    });

    const hide = () => { if (L) store(); };
    addEventListener('pagehide', hide);
    if (import.meta.env.DEV || new URLSearchParams(location.search).has('blltest')) (window as unknown as Record<string, unknown>).__bll = { L: () => L, hero, view, cam, step, goTo, take, goOn, openEvent, play, newLife, randomBaby, mode: () => mode, warp: (x: number, z: number) => { hero.x = x; hero.z = z; hero.y = groundAt(x, z); view.focus.set(x, 1, z); }, stop: () => cancelAnimationFrame(raf), refresh, EVENTS, setWatch, people: () => people, near: () => near, use, book: () => book(L!), left: () => { left = ''; } };
    title();
    raf = requestAnimationFrame(frame);

    return () => {
      dead = true; friends.close(); hide(); cancelAnimationFrame(raf); for (const t of timers) clearTimeout(t);
      removeEventListener('keydown', onKey); removeEventListener('keyup', onUp); removeEventListener('blur', blur); removeEventListener('pagehide', hide);
      closeSound(); view.dispose(); root.innerHTML = '';
    };
  },
};
export default game;
