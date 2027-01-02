// Snatchlings (Tim's handwritten page: "a steal-things game where you join with a QR code or online and you
// can steal things from other people"). Buy silly creatures off the parade, they earn cash on your pedestals,
// and sneak into other bases to snatch theirs. Original game, names and art.
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { autoJoinOn, autoJoinOrHost, hostAsked } from '../../hub/joinmode';
import * as account from '../../hub/account';
import { autoKeep, keepRun, keptNote, keptRun } from '../../hub/keep';
import { COLORS, CREATURES, RARITIES, fmt } from './data';
import { advanced, gameEvent, offerCards, resetPerks } from '../../hub/mods/state';
import { onBoost, pile } from '../../hub/boosts';
import { CARDS, action, addPlayer, fromSnap, income, movePlayer, newState, priceFor, removePlayer, snapshot, step, type GameEvent, type Input, type Snap, type State } from './sim';
import { InputQueue, InputSender, Predictor, SnapBuffer, lerp, type Stamped } from '../../net/smooth';
import { personName } from '../../hub/people';
import { botStep, forgetBot } from './bots';
import { camera, draw, drawCreature, type Camera } from './render';
import { MAX_PLAYERS, hostWorld, joinWorld, listHosts, type FriendSession, type HostInfo, type HostSession } from './net';
import { isMuted, sfx, toggleMute } from './sound';

const ID = 'snatchlings';
/** A game you can come back to: the whole world, and what brings the next power card. */
interface Kept { s: State; nextCard: number }
const NAME_KEY = 'snatchlings-name';
const BOTS_KEY = 'snatchlings-bots';
const JOIN_PARAM = 'snatch';
const STEP = 1 / 60;
const SEND_EVERY = 1 / 20;

type Msg =
  | { t: 'hi'; name: string }
  /** The friend's last few inputs, one per tick, numbered: [mx, my, grab, bonk] with mx and my out of 100. */
  | { t: 'in'; l: Stamped<Packed>[] }
  /** On the fast lane. ack: the number of the friend's last input the host used. */
  | { t: 'snap'; s: Snap; you: number; ack: number }
  /** Things that happened, on the reliable channel so none go missing. */
  | { t: 'ev'; ev: GameEvent[] }
  | { t: 'full' };

type Packed = [mx: number, my: number, grab: number, bonk: number];
const pack = (i: Input): Packed => [Math.round(i.mx * 100), Math.round(i.my * 100), i.grab, i.bonk];
const unpack = (p: Packed): Input => ({ mx: clamp(Number(p?.[0]) / 100), my: clamp(Number(p?.[1]) / 100), grab: Number(p?.[2]) | 0, bonk: Number(p?.[3]) | 0 });

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Snatchlings';
    root.innerHTML = `<div class="sn"></div>`;
    const el = root.querySelector<HTMLDivElement>('.sn')!;
    let stop: (() => void) | null = null;
    let listTimer = 0;
    let dead = false;

    const joinId = new URLSearchParams(location.search).get(JOIN_PARAM);
    if (joinId) {
      // tidy the address bar so a reload doesn't join again
      const u = new URL(location.href);
      u.searchParams.delete(JOIN_PARAM);
      history.replaceState(null, '', u.toString());
    }

    // a different default name on each device, so two guests don't both show up as the same name
    if (!localStorage.getItem(NAME_KEY) && !account.playerName()) localStorage.setItem(NAME_KEY, `Snatcher ${10 + Math.floor(Math.random() * 90)}`);
    const myName = () => (localStorage.getItem(NAME_KEY) || account.playerName() || 'Snatcher').slice(0, 14);

    function menu(msg = '') {
      stop?.();
      stop = null;
      const bots = Number(localStorage.getItem(BOTS_KEY) ?? 3);
      const kept = keptNote(ID);
      el.innerHTML = `<div class="sn-menu">
        <button class="sn-back" data-a="exit">← Games</button>
        <canvas class="sn-hero" width="560" height="150"></canvas>
        <h1>Snatchlings</h1>
        <p class="sn-tag">Buy goofy creatures off the parade. They earn you cash. Then sneak into your friends' bases and snatch theirs!</p>
        ${msg ? `<p class="sn-msg">${esc(msg)}</p>` : ''}
        <label class="sn-row">Your name <input class="sn-name" maxlength="14" value="${esc(myName())}"></label>
        <div class="sn-card">
          <h2>Host a game</h2>
          <label class="sn-row">Computer snatchers
            <select class="sn-bots">${[0, 1, 2, 3, 4, 5].map((n) => `<option ${n === bots ? 'selected' : ''}>${n}</option>`).join('')}</select>
          </label>
          ${kept ? `<button class="sn-btn big" data-a="keep">Keep playing<br><small>${esc(kept)}</small></button>` : ''}
          <button class="sn-btn big${kept ? ' ghost' : ''}" data-a="host">${kept ? 'Start a new game' : 'Host game'}</button>
          <p class="sn-small">Friends join by scanning your QR code, or from "Join online" on their own device.</p>
        </div>
        <div class="sn-card">
          <h2>Join online</h2>
          <div class="sn-list"><p class="sn-small">Looking for games…</p></div>
        </div>
        <details class="sn-how"><summary>How to play</summary>
          <ul>
            <li><b>Move:</b> WASD or arrow keys. On a phone, drag on the left side.</li>
            <li><b>Grab</b> (E or Space): buy a creature walking on the parade, steal one from someone else's base, or press your 🔓 button to lock your door for 40 seconds.</li>
            <li><b>Bonk</b> (F or Shift): bop someone nearby. A bonked thief drops what they stole and it flies home.</li>
            <li>Carry a stolen creature into your base and it's yours. Carrying is slow, so run!</li>
            <li>Every creature on your pedestals earns cash every second. Rarer ones earn way more: ${Object.values(RARITIES).map((r) => `<span style="color:${r.color}">${r.label}</span>`).join(', ')}.</li>
            <li>Base full? Press Grab twice on one of your own creatures to sell it for half price.</li>
          </ul>
        </details>
      </div>`;
      const hero = el.querySelector<HTMLCanvasElement>('.sn-hero')!;
      const hctx = hero.getContext('2d')!;
      const heroIds = [5, 9, 13, 16, 18, 14, 11];
      let raf = 0;
      const anim = (ms: number) => {
        const t = ms / 1000;
        hctx.clearRect(0, 0, hero.width, hero.height);
        heroIds.forEach((cid, i) => drawCreature(hctx, cid, 50 + i * 77, 80 + Math.sin(t * 2 + i) * 4, 1, t, i, true));
        raf = requestAnimationFrame(anim);
      };
      raf = requestAnimationFrame(anim);
      const nameInput = el.querySelector<HTMLInputElement>('.sn-name')!;
      nameInput.oninput = () => localStorage.setItem(NAME_KEY, nameInput.value.trim());
      el.querySelector<HTMLSelectElement>('.sn-bots')!.onchange = (e) => localStorage.setItem(BOTS_KEY, (e.target as HTMLSelectElement).value);
      el.querySelector<HTMLButtonElement>('[data-a="host"]')!.onclick = () => {
        cancelAnimationFrame(raf);
        clearInterval(listTimer);
        void startHost(Number(el.querySelector<HTMLSelectElement>('.sn-bots')!.value));
      };
      const keepBtn = el.querySelector<HTMLButtonElement>('[data-a="keep"]');
      if (keepBtn) keepBtn.onclick = () => {
        const k = keptRun<Kept>(ID);
        if (!k) return menu();
        cancelAnimationFrame(raf);
        clearInterval(listTimer);
        void startHost(0, k);
      };
      const listEl = el.querySelector<HTMLDivElement>('.sn-list')!;
      const refresh = async () => {
        try {
          const hosts = await listHosts();
          if (dead || !listEl.isConnected) return;
          listEl.innerHTML = hosts.length
            ? hosts.map((h) => `<div class="sn-host"><span><b>${esc(h.name)}</b> · ${h.players} ${h.players === 1 ? 'player' : 'players'}</span><button class="sn-btn" data-join="${esc(h.id)}">Join</button></div>`).join('')
            : `<p class="sn-small">No games right now. Host one and invite a friend!</p>`;
          listEl.querySelectorAll<HTMLButtonElement>('[data-join]').forEach((b) => {
            b.onclick = () => {
              const h = hosts.find((x) => x.id === b.dataset.join)!;
              cancelAnimationFrame(raf);
              clearInterval(listTimer);
              void startGuest(h);
            };
          });
        } catch {
          if (listEl.isConnected) listEl.innerHTML = `<p class="sn-small">Can't reach the online list right now.</p>`;
        }
      };
      void refresh();
      clearInterval(listTimer);
      listTimer = window.setInterval(() => void refresh(), 5000);
      stop = () => { cancelAnimationFrame(raf); clearInterval(listTimer); };
    }

    // ---------- the play screen, shared by host and guest ----------

    function playScreen(isHost: boolean) {
      el.innerHTML = `<div class="sn-play">
        <canvas class="sn-canvas"></canvas>
        <div class="sn-hud">
          <div class="sn-cash"><b>$0</b><span>+$0/s</span></div>
          <div class="sn-top">
            ${isHost ? `<button class="sn-btn" data-a="invite">📱 Invite</button>` : ''}
            <button class="sn-btn ghost" data-a="mute">${isMuted() ? '🔇' : '🔊'}</button>
            <button class="sn-btn ghost" data-a="leave">✕</button>
          </div>
          <ol class="sn-board"></ol>
          <div class="sn-toasts"></div>
          <div class="sn-hint"></div>
          <div class="sn-stick"><div class="sn-knob"></div></div>
          <div class="sn-buttons">
            <button class="sn-act bonk" data-a="bonk">BONK</button>
            <button class="sn-act grab" data-a="grab">GRAB</button>
          </div>
        </div>
        <div class="sn-modal" hidden></div>
      </div>`;
      const canvas = el.querySelector<HTMLCanvasElement>('.sn-canvas')!;
      const ctx = canvas.getContext('2d')!;
      const resize = () => {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(canvas.clientWidth * dpr);
        canvas.height = Math.round(canvas.clientHeight * dpr);
      };
      resize();
      window.addEventListener('resize', resize);

      // input
      const input: Input = { mx: 0, my: 0, grab: 0, bonk: 0 };
      const keys = new Set<string>();
      let stick = { id: -1, ox: 0, oy: 0, x: 0, y: 0 };
      const onKey = (e: KeyboardEvent) => {
        if ((e.target as HTMLElement).tagName === 'INPUT') return;
        const down = e.type === 'keydown';
        const k = e.code;
        if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k)) e.preventDefault();
        if (down && !e.repeat && (k === 'KeyE' || k === 'Space' || k === 'Enter')) input.grab++;
        if (down && !e.repeat && (k === 'KeyF' || k === 'ShiftLeft' || k === 'ShiftRight')) input.bonk++;
        if (down) keys.add(k); else keys.delete(k);
      };
      window.addEventListener('keydown', onKey);
      window.addEventListener('keyup', onKey);
      const knob = el.querySelector<HTMLDivElement>('.sn-knob')!;
      const stickEl = el.querySelector<HTMLDivElement>('.sn-stick')!;
      const hud = el.querySelector<HTMLDivElement>('.sn-hud')!;
      hud.addEventListener('pointerdown', (e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        if (e.clientX > window.innerWidth * 0.55 || stick.id >= 0) return;
        stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
        stickEl.style.left = `${e.clientX - 60}px`;
        stickEl.style.top = `${e.clientY - 60}px`;
        stickEl.classList.add('on');
      });
      const onMove = (e: PointerEvent) => { if (e.pointerId === stick.id) { stick.x = e.clientX; stick.y = e.clientY; } };
      const onUp = (e: PointerEvent) => { if (e.pointerId === stick.id) { stick.id = -1; stickEl.classList.remove('on'); } };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      const press = (which: 'grab' | 'bonk') => (e: Event) => { e.preventDefault(); input[which]++; };
      el.querySelector<HTMLButtonElement>('[data-a="grab"]')!.addEventListener('pointerdown', press('grab'));
      el.querySelector<HTMLButtonElement>('[data-a="bonk"]')!.addEventListener('pointerdown', press('bonk'));
      el.querySelector<HTMLButtonElement>('[data-a="mute"]')!.onclick = (e) => { (e.target as HTMLElement).textContent = toggleMute() ? '🔇' : '🔊'; };

      const readInput = () => {
        let mx = 0, my = 0;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
        if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
        if (stick.id >= 0) {
          const dx = stick.x - stick.ox, dy = stick.y - stick.oy, len = Math.hypot(dx, dy);
          const m = Math.min(1, len / 50);
          if (len > 6) { mx = (dx / len) * m; my = (dy / len) * m; }
          const kl = Math.min(len, 50);
          knob.style.transform = `translate(${len ? (dx / len) * kl : 0}px, ${len ? (dy / len) * kl : 0}px)`;
        }
        input.mx = mx;
        input.my = my;
        return input;
      };

      // HUD
      const cashEl = el.querySelector<HTMLDivElement>('.sn-cash')!;
      const boardEl = el.querySelector<HTMLOListElement>('.sn-board')!;
      const hintEl = el.querySelector<HTMLDivElement>('.sn-hint')!;
      const grabBtn = el.querySelector<HTMLButtonElement>('[data-a="grab"]')!;
      const bonkBtn = el.querySelector<HTMLButtonElement>('[data-a="bonk"]')!;
      const toastsEl = el.querySelector<HTMLDivElement>('.sn-toasts')!;
      let lastHud = 0;
      const toast = (text: string, kind = '') => {
        const d = document.createElement('div');
        d.className = `sn-toast ${kind}`;
        d.textContent = text;
        toastsEl.prepend(d);
        while (toastsEl.children.length > 4) toastsEl.lastElementChild!.remove();
        setTimeout(() => d.remove(), 4000);
      };
      const hudUpdate = (s: State, meId: number) => {
        const me = s.players.find((p) => p.id === meId);
        if (!me) return;
        const now = performance.now();
        // the button label every frame, the rest a few times a second
        const a = action(s, me);
        const label = a.kind === 'buy' ? `${a.ok ? 'BUY' : 'NEED'} ${fmt(priceFor(me, a.walker.cid))}`
          : a.kind === 'steal' ? 'STEAL!' : a.kind === 'sell' ? (a.armed ? 'SURE? SELL' : `SELL ${fmt(priceFor(me, s.bases[me.base].peds[a.ped]) / 2)}`)
            : a.kind === 'lock' ? 'LOCK 🔒' : 'GRAB';
        if (grabBtn.textContent !== label) grabBtn.textContent = label;
        grabBtn.classList.toggle('lit', a.kind !== 'none' && !(a.kind === 'buy' && !a.ok) && !(a.kind === 'sell' && !a.armed));
        bonkBtn.classList.toggle('cool', me.bonkAt > s.t);
        if (now - lastHud < 200) return;
        lastHud = now;
        cashEl.innerHTML = `<b>${fmt(me.cash)}</b><span>+${fmt(income(s, me.base))}/s</span>`;
        const hint = a.kind === 'none' ? a.hint
          : a.kind === 'buy' ? `${CREATURES[a.walker.cid].name} · ${RARITIES[CREATURES[a.walker.cid].rarity].label} · +${fmt(CREATURES[a.walker.cid].income)}/s`
            : a.kind === 'steal' ? `Snatch ${CREATURES[s.bases[a.base].peds[a.ped]].name}!` : a.kind === 'sell' ? (a.armed ? 'Press again to sell' : CREATURES[s.bases[me.base].peds[a.ped]].name)
              : 'Lock your door for 40 seconds';
        hintEl.textContent = hint;
        hintEl.hidden = !hint;
        const rows = s.players.map((p) => ({ p, v: income(s, p.base) })).sort((x, y) => y.v - x.v);
        boardEl.innerHTML = rows.map(({ p, v }) => `<li class="${p.id === meId ? 'me' : ''}"><i style="background:${p.color}"></i>${esc(p.name)}<b>${fmt(v)}/s</b></li>`).join('');
      };

      const nameOf = (s: State, id: number) => s.players.find((p) => p.id === id)?.name ?? 'Someone';
      const onEvents = (s: State, evs: GameEvent[], meId: number) => {
        for (const e of evs) {
          const c = 'cid' in e ? CREATURES[e.cid] : null;
          if (e.k === 'buy') { if (e.p === meId) { sfx.buy(); gameEvent('coin'); toast(`You got ${c!.name}!`, 'good'); } }
          else if (e.k === 'steal') {
            if (e.victim === meId) { sfx.alarm(); toast(`🚨 ${nameOf(s, e.p)} is stealing your ${c!.name}! Bonk them!`, 'bad'); }
            else if (e.p === meId) { sfx.steal(); toast('Got it! Run home!', 'good'); }
          } else if (e.k === 'stolen') {
            if (e.p === meId) { sfx.stolen(); toast(`You snatched ${c!.name}! 😎`, 'good'); gameEvent('win'); account.recordStat(ID, 'Steals'); }
            else if (e.victim === meId) { sfx.sad(); toast(`${nameOf(s, e.p)} snatched your ${c!.name} 😭 You got ${fmt(e.cash)} back`, 'bad'); }
            else toast(`${nameOf(s, e.p)} snatched ${c!.name} from ${nameOf(s, e.victim)}`);
          } else if (e.k === 'bonk') {
            if (e.p === meId || e.target === meId) sfx.bonk();
            if (e.target === meId) toast(`${nameOf(s, e.p)} bonked you!`, 'bad');
          } else if (e.k === 'save') {
            if (e.p === meId) { toast(`Bonk! ${c!.name} flew back home`, 'good'); gameEvent('ko'); account.recordStat(ID, 'Thieves bonked'); }
            else if (e.thief === meId) toast(`You dropped ${c!.name}!`, 'bad');
          } else if (e.k === 'lock') { if (e.p === meId) { sfx.lock(); toast('Door locked for 40 seconds 🔒', 'good'); } }
          else if (e.k === 'sell') { if (e.p === meId) { sfx.sell(); toast(`Sold ${c!.name} for ${fmt(e.cash)}`); } }
          else if (e.k === 'spawn') { sfx.rare(); toast(`✨ A ${RARITIES[c!.rarity].label} ${c!.name} is on the parade!`, 'rare'); }
          else if (e.k === 'rush') { sfx.rare(); toast('🌟 GOLDEN RUSH! Rare snatchlings are coming!', 'rare'); }
          else if (e.k === 'king') { if (e.p === meId) { sfx.sell(); toast(`👑 You bonked the Snatch King! +${fmt(e.cash)}`, 'good'); gameEvent('ko'); } }
          else if (e.k === 'full') { if (e.p === meId) { sfx.nope(); toast('Your base is full! Sell one first (press Grab twice on it)', 'bad'); } }
          else if (e.k === 'poor') { if (e.p === meId) { sfx.nope(); toast('Not enough cash yet', 'bad'); } }
        }
      };

      const modal = el.querySelector<HTMLDivElement>('.sn-modal')!;
      const cleanup = () => {
        window.removeEventListener('resize', resize);
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('keyup', onKey);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };
      return { canvas, ctx, readInput, hudUpdate, onEvents, toast, modal, cleanup };
    }

    // ---------- host ----------

    async function startHost(botCount: number, kept?: Kept) {
      const name = myName();
      const s = kept?.s ?? newState();
      if (kept) {
        // friends from last time come back by joining again
        for (const p of s.players.filter((x) => !x.bot && x.id !== 0)) removePlayer(s, p.id);
        for (const p of s.players) if (p.id === 0) { p.name = name; p.input = { mx: 0, my: 0, grab: 0, bonk: 0 }; p.seen = { grab: 0, bonk: 0 }; }
        s.events = [];
      } else addPlayer(s, 0, name, COLORS[0], false);
      for (let i = 0; i < botCount; i++) addPlayer(s, 100 + i, personName(s.players.map((p) => p.name)), COLORS[(i + 1) % COLORS.length], true);
      if (!kept) resetPerks();
      onBoost('cash', () => { const p = s.players.find((x) => x.id === 0); if (!p || !alive) return false; p.cash += pile(200, p.cash * 5); });
      if (advanced() && botCount) {
        s.king = 100;
        s.players.find((p) => p.id === 100)!.name = '👑 Snatch King';
      }
      let nextCard = kept?.nextCard ?? 8; // cash per second that brings the next power card
      const ui = playScreen(true);
      let session: HostSession | null = null;
      let alive = true;
      let cam: Camera | undefined;
      const inputs = new Map<number, InputQueue<Input>>();
      const usedColor = (id: number) => COLORS.find((c) => !s.players.some((p) => p.color === c && p.id !== id)) ?? COLORS[id % COLORS.length];

      hostWorld(name, 'Snatchlings').then((h) => {
        if (!alive) return h.close();
        session = h;
        h.onMessage((slot, raw) => {
          const m = raw as Msg;
          if (m?.t === 'hi' && !s.players.some((p) => p.id === slot)) {
            const ok = addPlayer(s, slot, String(m.name || 'Friend').slice(0, 14), usedColor(slot), false);
            if (!ok) h.send(slot, { t: 'full' } satisfies Msg);
            else ui.toast(`${String(m.name || 'A friend').slice(0, 14)} joined!`, 'good');
          } else if (m?.t === 'in' && Array.isArray(m.l)) {
            let q = inputs.get(slot);
            if (!q) inputs.set(slot, (q = new InputQueue<Input>({ mx: 0, my: 0, grab: 0, bonk: 0 }, (i) => ({ ...i, mx: 0, my: 0 }))));
            q.receive(m.l.filter(Array.isArray).map(([seq, p]) => [seq, unpack(p)] as Stamped<Input>));
          }
        });
        h.onLeave((slot) => {
          const p = s.players.find((x) => x.id === slot);
          if (p) ui.toast(`${p.name} left`);
          removePlayer(s, slot);
          inputs.delete(slot);
        });
      }).catch((err) => {
        console.warn('[snatchlings] could not open the game online', err);
        ui.toast('Online joining is not working right now. You can still play against the computer.', 'bad');
      });

      const inviteBtn = el.querySelector<HTMLButtonElement>('[data-a="invite"]')!;
      inviteBtn.onclick = async () => {
        if (!session) { ui.toast('Still getting the game online… try again in a moment'); return; }
        const uid = session.uid;
        const url = `${location.origin}${location.pathname}?${JOIN_PARAM}=${encodeURIComponent(uid)}#${ID}`;
        ui.modal.hidden = false;
        ui.modal.innerHTML = `<div class="sn-sheet"><h2>Join my game!</h2><canvas class="sn-qr"></canvas>
          <p>Scan with a phone camera, or open <b>Snatchlings → Join online</b> and pick <b>${esc(name)}</b>.</p>
          <input class="sn-link" readonly value="${esc(url)}"><div class="sn-row2"><button class="sn-btn" data-a="copy">Copy link</button><button class="sn-btn ghost" data-a="close">Close</button></div></div>`;
        await QRCode.toCanvas(ui.modal.querySelector<HTMLCanvasElement>('.sn-qr')!, url, { width: 240, margin: 1 });
        ui.modal.querySelector<HTMLButtonElement>('[data-a="copy"]')!.onclick = () => void navigator.clipboard?.writeText(url).then(() => ui.toast('Link copied'));
        ui.modal.querySelector<HTMLButtonElement>('[data-a="close"]')!.onclick = () => { ui.modal.hidden = true; };
      };

      let acc = 0, sendAcc = 0, last = performance.now(), raf = 0, bestIncome = 0;
      // the world runs on a timer so it keeps going for friends even when this tab's drawing slows down
      const tick = () => {
        const now = performance.now();
        acc += Math.min(0.25, (now - last) / 1000);
        last = now;
        const me = s.players.find((p) => p.id === 0);
        if (me) me.input = { ...ui.readInput() };
        while (acc >= STEP) {
          // each friend's inputs are used one per tick, in the order they pressed them
          for (const [slot, q] of inputs) { const p = s.players.find((x) => x.id === slot); if (p) p.input = q.next(); }
          for (const p of s.players) if (p.bot) botStep(s, p, STEP);
          step(s, STEP);
          acc -= STEP;
          sendAcc += STEP;
        }
        if (sendAcc >= SEND_EVERY) {
          sendAcc = 0;
          const snap = snapshot(s);
          snap.ev = [];
          if (session) {
            for (const slot of session.friends()) {
              session.sendFast(slot, { t: 'snap', s: snap, you: slot, ack: inputs.get(slot)?.ack ?? 0 } satisfies Msg);
              if (s.events.length) session.send(slot, { t: 'ev', ev: s.events } satisfies Msg);
            }
          }
          ui.onEvents(s, s.events, 0);
          s.events = [];
          const inc = income(s, 0);
          if (inc > bestIncome) bestIncome = inc;
          if (inc >= nextCard) {
            while (nextCard <= inc) nextCard *= 3;
            offerCards(`${fmt(inc)} every second!`, CARDS);
          }
        }
      };
      const timer = window.setInterval(tick, 1000 / 60);
      const stopKeep = autoKeep(() => keepRun(ID, `${fmt(s.players.find((p) => p.id === 0)?.cash ?? 0)}, +${fmt(income(s, s.players.find((p) => p.id === 0)?.base ?? 0))} a second`, { s, nextCard } satisfies Kept));
      const frame = () => {
        cam = camera(s, 0, ui.canvas.width, ui.canvas.height, cam);
        draw(ui.ctx, s, 0, cam, performance.now() / 1000);
        ui.hudUpdate(s, 0);
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
      stop = () => {
        stopKeep();
        alive = false;
        clearInterval(timer);
        cancelAnimationFrame(raf);
        ui.cleanup();
        session?.close();
        if (bestIncome > 0) account.recordBest(ID, 'Best cash per second', Math.floor(bestIncome));
        s.players.forEach((p) => p.bot && forgetBot(p.id));
      };
      el.querySelector<HTMLButtonElement>('[data-a="leave"]')!.onclick = () => menu();
    }

    // ---------- guest ----------

    async function startGuest(info: HostInfo, quiet = false) {
      if (!quiet) el.innerHTML = `<div class="sn-menu"><h1>Snatchlings</h1><p class="sn-tag">Joining ${esc(info.name)}…</p></div>`;
      let session: FriendSession;
      try {
        session = await joinWorld(info);
      } catch (err) {
        if (quiet) throw err;
        menu(err instanceof Error ? err.message : 'Could not join that game.');
        return;
      }
      if (dead) { session.close(); return; }
      const ui = playScreen(false);
      session.send({ t: 'hi', name: myName() } satisfies Msg);
      // Others are drawn a moment in the past, between two snapshots. You move the moment you press:
      // your own player is walked here with the game's own code and nudged to agree with the host.
      const snaps = new SnapBuffer<Snap>();
      const sender = new InputSender<Packed>();
      const predictor = new Predictor();
      let latest: Snap | null = null, ack = 0, fresh = false;
      let me: { x: number; y: number } | null = null;
      let meId = session.slot, alive = true, cam: Camera | undefined, raf = 0, bestIncome = 0;
      session.onMessage((raw) => {
        const m = raw as Msg;
        if (m?.t === 'snap') {
          if (!snaps.push(m.s.t, m.s)) return;
          latest = m.s;
          meId = m.you;
          ack = Number(m.ack) || 0;
          fresh = true;
        } else if (m?.t === 'ev') {
          if (latest && Array.isArray(m.ev)) ui.onEvents(fromSnap(latest), m.ev, meId);
        } else if (m?.t === 'full') {
          menu('That game is full.');
        }
      });
      session.onClose(() => { if (alive) menu('The host closed the game.'); });
      let acc = 0, last = performance.now(), ticks = 0;
      const tick = () => {
        const now = performance.now();
        acc += Math.min(0.25, (now - last) / 1000);
        last = now;
        if (!latest) { acc = 0; return; }
        const s = fromSnap(latest);
        const p = s.players.find((x) => x.id === meId);
        if (!p) { me = null; predictor.reset(); acc = 0; return; }
        if (!me) me = { x: p.x, y: p.y };
        if (fresh) {
          fresh = false;
          me = predictor.reconcile(ack, p.x, p.y, me.x, me.y);
        }
        while (acc >= STEP) {
          acc -= STEP;
          const input = ui.readInput();
          const seq = sender.push(pack(input));
          p.x = me.x;
          p.y = me.y;
          p.input = unpack(pack(input));
          movePlayer(s, p, STEP);
          me = { x: p.x, y: p.y };
          predictor.record(seq, p.x, p.y);
          // two ticks per packet, each carrying the last few inputs
          if (++ticks % 2 === 0) session.sendFast({ t: 'in', l: sender.packet() } satisfies Msg);
        }
      };
      const sendTimer = window.setInterval(tick, 1000 / 60);
      let lastFrame = performance.now();
      const frame = () => {
        raf = requestAnimationFrame(frame);
        const smp = snaps.sample();
        if (!smp || !latest) return;
        const nowMs = performance.now();
        predictor.ease((nowMs - lastFrame) / 1000);
        lastFrame = nowMs;
        // scores, bases and buttons from the newest snapshot; everyone's position from the moment being drawn
        const s = fromSnap(latest);
        const A = new Map(smp.a.pl.map((p) => [p[0], p])), B = new Map(smp.b.pl.map((p) => [p[0], p]));
        for (const p of s.players) {
          if (p.id === meId && me) {
            p.x = me.x + predictor.ox;
            p.y = me.y + predictor.oy;
            continue;
          }
          const a = A.get(p.id), b = B.get(p.id);
          if (a && b) { p.x = lerp(a[3], b[3], smp.f); p.y = lerp(a[4], b[4], smp.f); p.face = b[11]; }
          else if (b) { p.x = b[3]; p.y = b[4]; }
        }
        const oldW = new Map(smp.a.pa.map((w) => [w[0], w[2]]));
        s.parade = smp.b.pa.map(([uid, cid, x]) => {
          const ox = oldW.get(uid);
          return { uid, cid, x: ox === undefined ? x : lerp(ox, x, smp.f) };
        });
        cam = camera(s, meId, ui.canvas.width, ui.canvas.height, cam);
        draw(ui.ctx, s, meId, cam, performance.now() / 1000);
        ui.hudUpdate(s, meId);
        const inc = s.players.some((p) => p.id === meId) ? income(s, s.players.find((p) => p.id === meId)!.base) : 0;
        if (inc > bestIncome) bestIncome = inc;
      };
      raf = requestAnimationFrame(frame);
      stop = () => {
        alive = false;
        clearInterval(sendTimer);
        cancelAnimationFrame(raf);
        ui.cleanup();
        session.close();
        if (bestIncome > 0) account.recordBest(ID, 'Best cash per second', Math.floor(bestIncome));
      };
      el.querySelector<HTMLButtonElement>('[data-a="leave"]')!.onclick = () => menu();
    }

    el.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-a="exit"]')) onExit();
    });

    if (joinId) void startGuest({ id: joinId, name: 'your friend', world: '', players: 1, updated: 0 });
    else {
      menu();
      if (autoJoinOn() && (hostAsked(ID) || !keptNote(ID))) void autoStart(); // a kept game waits for you in the menu
    }

    /** Tim's setting on the game picker: join an online game by itself, or host one with computer snatchers. */
    async function autoStart() {
      const status = document.createElement('p');
      status.className = 'sn-msg';
      el.querySelector('.sn-tag')?.after(status);
      const found = new Map<string, HostInfo>();
      const r = await autoJoinOrHost({
        list: async () => (await listHosts()).map((h) => { found.set(h.id, h); return { code: h.id, name: `${h.name}’s game`, players: h.players }; }),
        max: MAX_PLAYERS,
        join: async (id) => { stop?.(); stop = null; await startGuest(found.get(id)!, true); },
        host: async () => { stop?.(); stop = null; await startHost(Number(localStorage.getItem(BOTS_KEY) ?? 3)); },
        say: (t) => { status.textContent = t; },
        cancelled: () => dead || !status.isConnected,
      });
      if (r === 'failed') status.textContent = 'Couldn’t find a game online. Pick an option here instead.';
    }

    return () => {
      dead = true;
      stop?.();
      clearInterval(listTimer);
      root.innerHTML = '';
    };
  },
};

const clamp = (v: unknown) => Math.max(-1, Math.min(1, Number(v) || 0));

export default game;
